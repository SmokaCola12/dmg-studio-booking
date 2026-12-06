// Customer reschedule requests that staff approve or decline.
//
// A customer asks to move a booking (same room, same paid hours). The booking keeps its own slot unchanged, and the
// requested slot is held while the request is pending and expires_at is in the future (see requestHoldWhere and
// busyForDate in scheduling.js). expires_at is the earliest of: reschedule_hold_hours after the request, the booking's
// original start, and the requested start. Approving moves the booking into the held slot; every other ending
// (decline, withdraw, cancel, staff edit, expiry) just frees it. Rows are never deleted. Closing and the expiry sweep
// live in payments.js (closePendingRequest, sweepExpiredRequests) because the hold sweep and cancels need them too.
import { db, getSettings } from '../db.js';
import { studioInstant, hoursUntil } from './time.js';
import { planBooking, planErrorBody, canCustomerChange, awaitingFirstPayment, nowIso } from './scheduling.js';
import { logEvent, closePendingRequest, sweepExpiredRequests, requestSlotText, stageOf } from './payments.js';
import { cleanText } from './validate.js';

export const REQUEST_STATUSES = ['pending', 'approved', 'declined', 'withdrawn', 'expired', 'superseded'];
export const NOTE_MAX = 300;
/** A decided request stays visible to the customer this long. */
const RECENT_DAYS = 7;

export const PENDING_ALREADY = 'Withdraw your current request first.';
export const FINISH_PAYING = 'Finish paying first, or cancel and book again.';

const fail = (status, error, extra = {}) => ({ ok: false, status, body: { error, ...extra } });
const getRow = (id) => db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
const getRequest = (id) => db.prepare('SELECT * FROM reschedule_requests WHERE id = ?').get(id);

/** The pending request of a booking whose hold is still running, or null. */
export function livePendingRequest(bookingId) {
  return (
    db
      .prepare("SELECT * FROM reschedule_requests WHERE booking_id = ? AND status = 'pending' AND expires_at > ?")
      .get(bookingId, nowIso()) || null
  );
}

/** The latest request of a booking when it is pending or was decided in the last 7 days, else null. */
export function latestRequest(bookingId) {
  const r = db.prepare('SELECT * FROM reschedule_requests WHERE booking_id = ? ORDER BY id DESC LIMIT 1').get(bookingId);
  if (!r) return null;
  if (r.status === 'pending') return r;
  const since = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString();
  return (r.decided_at || r.created_at) >= since ? r : null;
}

/** A pending request whose hold ran out reads as expired even before the sweep marks it. */
const liveStatus = (r) => (r.status === 'pending' && r.expires_at <= nowIso() ? 'expired' : r.status);

/** `rescheduleRequest` on the public booking object. Never contains the staff name. */
export function requestView(r) {
  if (!r) return null;
  return {
    status: liveStatus(r),
    date: r.date,
    startHour: r.start_hour,
    startMinute: r.start_minute || 0,
    endHour: r.end_hour,
    freeHours: r.free_hours,
    expiresAt: r.expires_at,
    staffNote: r.staff_note,
    decidedAt: r.decided_at || null,
  };
}

/** `rescheduleRequest` on the admin booking object: the public view plus id and createdAt. */
export function adminRequestView(r) {
  return r ? { id: r.id, ...requestView(r), createdAt: r.created_at } : null;
}

/** Live pending requests for a list of booking ids, as a Map of booking id to request row. */
export function pendingRequestsFor(ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 400) {
    const part = ids.slice(i, i + 400);
    if (!part.length) continue;
    const rows = db
      .prepare(
        `SELECT * FROM reschedule_requests WHERE status = 'pending' AND expires_at > ? AND booking_id IN (${part.map(() => '?').join(',')})`
      )
      .all(nowIso(), ...part);
    for (const r of rows) out.set(r.booking_id, r);
  }
  return out;
}

/**
 * Why this booking cannot send a reschedule request right now, as a failed result, or null when it can. The same rule
 * as canRequestReschedule (scheduling.js), with the message for each reason.
 */
export function requestBlocker(b) {
  if (!canCustomerChange(b)) {
    const s = getSettings();
    return fail(
      409,
      `This booking can no longer be changed online. Bookings can be moved up to ${s.cancel_cutoff_hours} hours before the start time — message the studio instead.`
    );
  }
  if (awaitingFirstPayment(b)) return fail(409, FINISH_PAYING);
  if (livePendingRequest(b.id)) return fail(409, PENDING_ALREADY);
  return null;
}

/** When a new request's hold ends (UTC ISO): the earliest of the hold setting, the original start and the new start. */
function holdUntil(b, date, startHour, startMinute) {
  const ms = Math.min(
    Date.now() + getSettings().reschedule_hold_hours * 3_600_000,
    studioInstant(b.date, b.start_hour, b.start_minute || 0),
    studioInstant(date, startHour, startMinute)
  );
  return new Date(ms).toISOString();
}

/**
 * Customer: asks to move a booking to { date, startHour, startMinute }. Checks everything again inside one immediate
 * transaction (cutoff, payment, one pending request, the slot with lead time and cleaning gap) and inserts the request.
 * Returns { ok, request, freeNote, expired } or a failed result; `expired` are requests the inner sweep ran out (email them).
 */
export function createRequest(bookingId, { date, startHour, startMinute }) {
  let expired = [];
  const run = db.transaction(() => {
    expired = sweepExpiredRequests();
    const b = getRow(bookingId);
    if (!b) return fail(404, 'No booking matches that code and mobile number.');
    const blocked = requestBlocker(b);
    if (blocked) return blocked;
    const plan = planBooking({ roomId: b.room_id, date, startHour, startMinute, paidHours: b.paid_hours, excludeBookingId: b.id });
    if (!plan.ok) return { ok: false, status: 409, body: planErrorBody(plan) };
    const expiresAt = holdUntil(b, date, plan.startHour, plan.startMinute);
    if (expiresAt <= new Date(Date.now() + 60_000).toISOString()) return fail(409, 'That start time is no longer available.');
    const info = db
      .prepare(
        `INSERT INTO reschedule_requests (booking_id, room_id, date, start_hour, start_minute, paid_hours, free_hours, end_hour,
           status, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(b.id, b.room_id, date, plan.startHour, plan.startMinute, b.paid_hours, plan.freeHours, plan.endHour, expiresAt, nowIso());
    const request = getRequest(info.lastInsertRowid);
    logEvent(b.id, { actor: 'customer', action: 'reschedule_requested', note: `${requestSlotText(b)} to ${requestSlotText(request)}` });
    return { ok: true, request, freeNote: plan.freeNote };
  });
  try {
    return { ...run.immediate(), expired };
  } catch (err) {
    // The partial unique index: another request for this booking got in first.
    if (err?.code === 'SQLITE_CONSTRAINT_UNIQUE') return { ...fail(409, PENDING_ALREADY), expired: [] };
    throw err;
  }
}

/** Customer: takes back the pending request. Returns { ok, request } (the row as it was) or a failed result. */
export function withdrawRequest(bookingId) {
  return db.transaction(() => {
    const r = livePendingRequest(bookingId);
    if (!r) return fail(409, 'There is no reschedule request to withdraw.');
    closePendingRequest(bookingId, 'withdrawn', { actor: 'customer' });
    return { ok: true, request: r };
  }).immediate();
}

/** Staff note on a decision: plain text, up to NOTE_MAX characters. Returns { value } or { error }. */
export function noteInput(v) {
  if (v === undefined || v === null) return { value: '' };
  if (typeof v !== 'string') return { error: 'The note has to be plain text.' };
  const value = v.replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
  if (value.length > NOTE_MAX) return { error: `Keep the note under ${NOTE_MAX} characters.` };
  return { value };
}

/** Shared start of approve and decline: sweeps, then finds a request that is still pending. */
function pendingForDecision(id) {
  const expired = sweepExpiredRequests();
  const r = getRequest(id);
  if (!r) return { expired, failed: fail(404, 'Request not found.') };
  if (r.status !== 'pending') {
    return { expired, failed: fail(409, `This request is no longer pending (it was ${r.status}).`, { code: 'not_pending', status: r.status }) };
  }
  return { expired, r };
}

/**
 * Staff: moves the booking into the requested slot. One immediate transaction re-checks that the request is still
 * pending and unexpired and that the slot is still free (ignoring this booking and its own hold). Only date, start,
 * free hours and end change: total, rate, payments and refunds are never touched. Works after the customer cutoff.
 * Returns { ok, request, was, expired } or a failed result (with `expired`).
 */
export function approveRequest(id, { staffName = '', note = '' } = {}) {
  let expired = [];
  const result = db.transaction(() => {
    const found = pendingForDecision(id);
    expired = found.expired;
    if (found.failed) return found.failed;
    const { r } = found;
    const b = getRow(r.booking_id);
    if (!['pending', 'confirmed'].includes(b.status)) return fail(409, 'This booking is no longer active. Decline instead.');
    if (hoursUntil(r.date, r.start_hour + (r.start_minute || 0) / 60) <= 0) {
      return fail(409, 'That time has already started. Decline instead.', { code: 'slot_taken' });
    }
    const plan = planBooking({
      roomId: b.room_id,
      date: r.date,
      startHour: r.start_hour,
      startMinute: r.start_minute || 0,
      paidHours: b.paid_hours,
      excludeBookingId: b.id,
      ignoreLeadTime: true,
    });
    if (!plan.ok) return fail(409, 'That time is no longer free. Decline instead.', { code: 'slot_taken' });

    db.prepare(
      `UPDATE bookings SET date = ?, start_hour = ?, start_minute = ?, free_hours = ?, end_hour = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(r.date, plan.startHour, plan.startMinute, plan.freeHours, plan.endHour, b.id);
    db.prepare(
      `UPDATE reschedule_requests SET status = 'approved', free_hours = ?, end_hour = ?, staff_note = ?, decided_by = ?, decided_at = ?
       WHERE id = ?`
    ).run(plan.freeHours, plan.endHour, note, cleanText(staffName, 40), nowIso(), r.id);
    logEvent(b.id, {
      actor: 'staff',
      staffName,
      action: 'reschedule_approved',
      note: [`${requestSlotText(b)} to ${requestSlotText(r)}`, note].filter(Boolean).join(', '),
    });
    return { ok: true, was: b };
  }).immediate();
  return { ...result, request: getRequest(id), expired };
}

/** Staff: says no. The booking stays where it is and the held slot is free again. Same result shape as approve. */
export function declineRequest(id, { staffName = '', note = '' } = {}) {
  let expired = [];
  const result = db.transaction(() => {
    const found = pendingForDecision(id);
    expired = found.expired;
    if (found.failed) return found.failed;
    const { r } = found;
    db.prepare(
      "UPDATE reschedule_requests SET status = 'declined', staff_note = ?, decided_by = ?, decided_at = ? WHERE id = ?"
    ).run(note, cleanText(staffName, 40), nowIso(), r.id);
    logEvent(r.booking_id, { actor: 'staff', staffName, action: 'reschedule_declined', note: [requestSlotText(r), note].filter(Boolean).join(', ') });
    return { ok: true };
  }).immediate();
  return { ...result, request: getRequest(id), expired };
}

// ---------- Admin list ----------

const ITEM_SELECT = `
  SELECT q.*, b.code, b.customer_name, b.phone, b.payment_plan, b.payment_status, b.status AS booking_status,
    b.refund_status, b.paid_amount, b.balance_paid, b.total,
    b.date AS b_date, b.start_hour AS b_start_hour, b.start_minute AS b_start_minute, b.end_hour AS b_end_hour,
    r.name AS room_name
  FROM reschedule_requests q JOIN bookings b ON b.id = q.booking_id JOIN rooms r ON r.id = q.room_id`;

/** One request as the admin pages show it. */
function requestItemFromRow(q) {
  const booking = {
    payment_plan: q.payment_plan,
    payment_status: q.payment_status,
    status: q.booking_status,
    refund_status: q.refund_status,
    paid_amount: q.paid_amount,
    balance_paid: q.balance_paid,
    total: q.total,
  };
  return {
    id: q.id,
    bookingId: q.booking_id,
    code: q.code,
    name: q.customer_name,
    phone: q.phone,
    paymentStage: stageOf(booking),
    room: { id: q.room_id, name: q.room_name },
    current: { date: q.b_date, startHour: q.b_start_hour, startMinute: q.b_start_minute || 0, endHour: q.b_end_hour },
    requested: { date: q.date, startHour: q.start_hour, startMinute: q.start_minute || 0, endHour: q.end_hour, freeHours: q.free_hours },
    status: liveStatus(q),
    expiresAt: q.expires_at,
    createdAt: q.created_at,
    staffNote: q.staff_note,
    decidedBy: q.decided_by,
    decidedAt: q.decided_at || null,
  };
}

export function requestItem(id) {
  const q = db.prepare(`${ITEM_SELECT} WHERE q.id = ?`).get(id);
  return q ? requestItemFromRow(q) : null;
}

/**
 * Requests for the admin pages. status 'pending' (the default) lists live pending requests, the one whose hold ends
 * first at the top; any other status lists the most recently decided first. 'all' lists every status.
 */
export function listRequests({ status = 'pending', limit = 100 } = {}) {
  if (status === 'pending') {
    return db
      .prepare(`${ITEM_SELECT} WHERE q.status = 'pending' AND q.expires_at > ? ORDER BY q.expires_at, q.id LIMIT ?`)
      .all(nowIso(), limit)
      .map(requestItemFromRow);
  }
  const where = status === 'all' ? '' : 'WHERE q.status = ?';
  const params = status === 'all' ? [] : [status];
  return db
    .prepare(`${ITEM_SELECT} ${where} ORDER BY COALESCE(q.decided_at, q.created_at) DESC, q.id DESC LIMIT ?`)
    .all(...params, limit)
    .map(requestItemFromRow);
}

export function pendingRequestCount() {
  return db.prepare("SELECT COUNT(*) AS n FROM reschedule_requests WHERE status = 'pending' AND expires_at > ?").get(nowIso()).n;
}
