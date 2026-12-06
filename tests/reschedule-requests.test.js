// Customer reschedule requests that staff approve or decline.
//
// The real server runs as a child process on a free port (never 4000) against throwaway DB_PATH, UPLOAD_DIR and
// RECEIPT_DIR folders (tests/helpers/server.js); never data/studio.db. Mail goes to a fake SMTP server on 127.0.0.1
// (tests/helpers/smtp.js). Every test uses its own days, at least 4 days ahead, so the 48 hour cutoff never gets in the
// way unless a test wants it to.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { testEnv, PHONE, manilaToday, addDays, withDb } from './helpers/server.js';
import { startFakeSmtp, waitFor, sleep } from './helpers/smtp.js';

const STUDIO = 'studio@example.test'; // SMTP_USER: the default staff inbox
const DOT = '·';
const DASH = '–';

const env = testEnv('dmg-resched-');
const smtpServers = [];
let srv;
let smtp;

const mailEnv = (box) => ({
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: String(box.port),
  SMTP_USER: STUDIO,
  SMTP_PASS: 'fake-pass-not-real',
  MAIL_FROM: '',
  PUBLIC_SITE_URL: '',
});

before(async () => {
  smtp = await startFakeSmtp();
  smtpServers.push(smtp);
  srv = await env.startServer('main', { env: mailEnv(smtp) });
});

after(async () => {
  await env.cleanup();
  await Promise.all(smtpServers.map((x) => x.close().catch(() => {})));
});

// ---------- helpers ----------

let dayCounter = 4;
const freshDay = () => addDays(manilaToday(), dayCounter++);
const ROOM_A = 1;
const ROOM_B = 2;
let emailCounter = 0;
const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), crypto.randomBytes(40)]);

async function book(date, startHour, extra = {}, s = srv) {
  const r = await s.api('POST', '/bookings', {
    roomId: ROOM_A, date, startHour, paidHours: 1, name: 'Rhea Request', phone: PHONE,
    email: `customer${++emailCounter}@example.test`, headcount: 2, ...extra,
  });
  assert.equal(r.status, 201, r.text);
  return r.body.booking;
}
const gcash = (date, startHour, extra = {}) => book(date, startHour, { paymentMethod: 'gcash', paymentPlan: 'half', ...extra });
async function walkIn(date, startHour, extra = {}) {
  const r = await srv.admin('POST', '/bookings', { roomId: ROOM_A, date, startHour, paidHours: 1, name: 'Walk In', ...extra });
  assert.equal(r.status, 201, r.text);
  return r.body.booking;
}
const creds = (b) => ({ code: b.code, phone: PHONE });
const ask = (b, date, startHour, startMinute, s = srv) =>
  s.api('POST', '/bookings/reschedule', { ...creds(b), date, startHour, ...(startMinute === undefined ? {} : { startMinute }) });
const withdraw = (b, s = srv) => s.api('POST', '/bookings/reschedule/withdraw', creds(b));
const lookup = async (b) => (await srv.api('POST', '/bookings/lookup', creds(b))).body.booking;
async function idOf(b) {
  const r = await srv.admin('GET', `/bookings?q=${b.code}&limit=200`);
  return r.body.bookings.find((x) => x.code === b.code).id;
}
async function adminRow(b) {
  return (await srv.admin('GET', `/bookings/${await idOf(b)}`)).body.booking;
}
async function requestIdOf(b) {
  const row = await adminRow(b);
  assert.ok(row.rescheduleRequest, `no pending request on ${b.code}`);
  return row.rescheduleRequest.id;
}
const approve = async (b, body = {}) => srv.admin('POST', `/reschedule-requests/${await requestIdOf(b)}/approve`, body);
const decline = async (b, body = {}) => srv.admin('POST', `/reschedule-requests/${await requestIdOf(b)}/decline`, body);
const roomBusy = async (date, roomId = ROOM_A) =>
  (await srv.api('GET', `/availability?date=${date}`)).body.rooms.find((r) => r.id === roomId).busy;
const monthFree = async (date) =>
  (await srv.api('GET', `/availability/month?month=${date.slice(0, 7)}`)).body.days.find((x) => x.date === date).freeHours;
const dbRow = (code) => withDb(srv.dbPath, (d) => d.prepare('SELECT * FROM bookings WHERE code = ?').get(code));
const requestRows = (code) =>
  withDb(srv.dbPath, (d) =>
    d.prepare('SELECT q.* FROM reschedule_requests q JOIN bookings b ON b.id = q.booking_id WHERE b.code = ? ORDER BY q.id').all(code)
  );
const actions = (code) =>
  withDb(srv.dbPath, (d) =>
    d.prepare('SELECT e.action FROM payment_events e JOIN bookings b ON b.id = e.booking_id WHERE b.code = ? ORDER BY e.id').all(code).map((x) => x.action)
  );
async function putSettings(body, s = srv) {
  const r = await s.admin('PUT', '/settings', body);
  assert.equal(r.status, 200, r.text);
}
/** The slot as the public availability API shows a 1 hour booking with the 30 minute cleaning gap. */
const busyHour = (start, minute = 0) => ({ start: start + minute / 60, end: start + 1 + minute / 60, kind: 'booking', bufferEnd: start + 1.5 + minute / 60 });

function staffWhen(date, startHour, startMinute, endHour) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
      .formatToParts(new Date(`${date}T12:00:00Z`))
      .map((x) => [x.type, x.value])
  );
  const mm = String(startMinute).padStart(2, '0');
  const clock = (h) => `${((h + 11) % 12) + 1}:${mm}`;
  const half = (h) => (h % 24 < 12 ? 'AM' : 'PM');
  const range =
    half(startHour) === half(endHour)
      ? `${clock(startHour)}${DASH}${clock(endHour)} ${half(endHour)}`
      : `${clock(startHour)} ${half(startHour)}${DASH}${clock(endHour)} ${half(endHour)}`;
  return `${p.weekday} ${p.day} ${p.month} ${range}`;
}
const mailTo = (to, re) => smtp.messages(to).filter((m) => re.test(m.subject));

// ---------- sending a request ----------

test('a request leaves the booking unchanged and shows up as pending', async () => {
  const d = freshDay();
  const d2 = freshDay();
  const b = await book(d, 10);
  const r = await ask(b, d2, 15, 30);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(Object.keys(r.body).sort(), ['booking', 'freeNote', 'serverTime']);
  const got = r.body.booking;
  assert.equal(got.date, d);
  assert.equal(got.startHour, 10);
  assert.equal(got.endHour, 11);
  assert.equal(got.canReschedule, false, 'no second request while one is pending');
  assert.equal(got.canWithdrawRequest, true);
  const rq = got.rescheduleRequest;
  assert.deepEqual(Object.keys(rq).sort(), ['date', 'decidedAt', 'endHour', 'expiresAt', 'freeHours', 'staffNote', 'startHour', 'startMinute', 'status']);
  assert.equal(rq.status, 'pending');
  assert.equal(rq.date, d2);
  assert.equal(rq.startHour, 15);
  assert.equal(rq.startMinute, 30);
  assert.equal(rq.endHour, 16);
  assert.equal(rq.freeHours, 0);
  assert.equal(rq.staffNote, '');
  assert.equal(rq.decidedAt, null);
  // the default hold is 24 hours (well before either start, which are days away)
  const holdMs = Date.parse(rq.expiresAt) - Date.now();
  assert.ok(holdMs > 23.9 * 3_600_000 && holdMs <= 24 * 3_600_000 + 2000, `hold ${holdMs}`);

  // nothing moved in the database
  const row = dbRow(b.code);
  assert.equal(row.date, d);
  assert.equal(row.start_hour, 10);
  assert.equal(row.end_hour, 11);
  assert.ok(actions(b.code).includes('reschedule_requested'), 'logged for a pay-at-studio booking too');

  // lookup shows the same, and the admin booking carries the pending request
  const seen = await lookup(b);
  assert.equal(seen.rescheduleRequest.status, 'pending');
  assert.equal(seen.date, d);
  const admin = await adminRow(b);
  assert.equal(admin.rescheduleRequest.status, 'pending');
  assert.equal(admin.rescheduleRequest.date, d2);
  assert.ok(Number.isInteger(admin.rescheduleRequest.id));

  // the admin list and the overview
  const list = await srv.admin('GET', '/reschedule-requests?status=pending');
  assert.equal(list.status, 200);
  const item = list.body.requests.find((x) => x.code === b.code);
  assert.ok(item);
  for (const k of ['id', 'bookingId', 'code', 'name', 'phone', 'paymentStage', 'room', 'current', 'requested', 'status', 'expiresAt', 'createdAt']) {
    assert.ok(k in item, `item has ${k}`);
  }
  assert.deepEqual(item.room, { id: ROOM_A, name: 'Studio A' });
  assert.deepEqual(item.current, { date: d, startHour: 10, startMinute: 0, endHour: 11 });
  assert.deepEqual(item.requested, { date: d2, startHour: 15, startMinute: 30, endHour: 16, freeHours: 0 });
  assert.equal(item.paymentStage, '');
  assert.equal(item.status, 'pending');
  const ov = await srv.admin('GET', '/overview');
  assert.ok(ov.body.rescheduleCount >= 1);
  assert.ok(ov.body.rescheduleRequests.some((x) => x.code === b.code));
  assert.equal((await srv.admin('GET', '/reschedule-requests?status=nope')).status, 400);
  await withdraw(b);
});

test('the original and the requested slot are both busy (day and month, with the cleaning gap)', async () => {
  const d = freshDay();
  await srv.admin('POST', '/blocks', { roomId: ROOM_B, date: d, startHour: 10, endHour: 22 });
  const b = await book(d, 10);
  assert.equal(await monthFree(d), 12 - 1.5);
  assert.equal((await ask(b, d, 14)).status, 200);
  assert.deepEqual(await roomBusy(d), [busyHour(10), busyHour(14)]);
  assert.equal(await monthFree(d), 12 - 1.5 - 1.5);
  // the public availability never says whose hold it is
  const raw = await srv.api('GET', `/availability?date=${d}`);
  assert.ok(!/request|BK-/.test(raw.text));
  await withdraw(b);
  assert.deepEqual(await roomBusy(d), [busyHour(10)]);
  assert.equal(await monthFree(d), 12 - 1.5);
});

test('another customer, a walk-in, a block or a staff move cannot take the held slot', async () => {
  const d = freshDay();
  const b = await book(d, 10);
  assert.equal((await ask(b, d, 14)).status, 200);

  const other = await srv.api('POST', '/bookings', {
    roomId: ROOM_A, date: d, startHour: 14, paidHours: 1, name: 'Other', phone: '09181234567', email: 'o@example.test', headcount: 1,
  });
  assert.equal(other.status, 409);
  assert.ok(!('requestId' in other.body) && !/BK-/.test(other.body.error), 'customers are not told whose hold it is');
  const gap = await srv.api('POST', '/bookings', {
    roomId: ROOM_A, date: d, startHour: 15, paidHours: 1, name: 'Other', phone: '09181234567', email: 'o@example.test', headcount: 1,
  });
  assert.equal(gap.status, 409, 'the cleaning gap after the held slot counts too');
  assert.equal(gap.body.code, 'buffer');

  const walk = await srv.admin('POST', '/bookings', { roomId: ROOM_A, date: d, startHour: 14, paidHours: 1, name: 'Walk' });
  assert.equal(walk.status, 409);
  assert.equal(walk.body.code, 'reschedule_hold');
  assert.ok(walk.body.error.includes(b.code), walk.body.error);
  assert.match(walk.body.error, /decline/i);

  const block = await srv.admin('POST', '/blocks', { roomId: ROOM_A, date: d, startHour: 14, endHour: 15 });
  assert.equal(block.status, 409);
  assert.equal(block.body.code, 'reschedule_hold');
  const allRooms = await srv.admin('POST', '/blocks', { date: d, startHour: 14, endHour: 15 });
  assert.equal(allRooms.status, 409);

  const x = await walkIn(d, 18);
  const move = await srv.admin('PATCH', `/bookings/${x.id}`, { startHour: 14 });
  assert.equal(move.status, 409);
  assert.equal(move.body.code, 'reschedule_hold');
  assert.ok(move.body.error.includes(b.code));
  assert.equal(move.body.requestId, await requestIdOf(b));

  const third = await book(d, 20, { phone: '09191234567' });
  const r = await srv.api('POST', '/bookings/reschedule', { code: third.code, phone: '09191234567', date: d, startHour: 14 });
  assert.equal(r.status, 409, 'another customer cannot request a held slot either');

  // once declined the slot is free for everyone
  assert.equal((await decline(b)).status, 200);
  assert.equal((await srv.admin('PATCH', `/bookings/${x.id}`, { startHour: 14 })).status, 200);
});

test('two requests for the same slot at the same time: exactly one wins', async () => {
  const d = freshDay();
  const a = await book(d, 10);
  const c = await book(d, 12, { roomId: ROOM_A, phone: '09181234567' });
  const [r1, r2] = await Promise.all([
    ask(a, d, 17),
    srv.api('POST', '/bookings/reschedule', { code: c.code, phone: '09181234567', date: d, startHour: 17 }),
  ]);
  assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);
  const pending = withDb(srv.dbPath, (db) => db.prepare("SELECT COUNT(*) AS n FROM reschedule_requests WHERE date = ? AND status = 'pending'").get(d).n);
  assert.equal(pending, 1);
});

test('a second request on the same booking is a 409 until the first is withdrawn', async () => {
  const d = freshDay();
  const b = await book(d, 10);
  assert.equal((await ask(b, d, 14)).status, 200);
  const again = await ask(b, d, 16);
  assert.equal(again.status, 409);
  assert.equal(again.body.error, 'Withdraw your current request first.');
  assert.equal((await withdraw(b)).status, 200);
  assert.equal((await ask(b, d, 16)).status, 200);
  assert.equal(requestRows(b.code).length, 2, 'rows are kept, never deleted');
});

test('the hold ends at the requested start when that comes before the hold setting', async () => {
  await putSettings({ reschedule_hold_hours: 72 });
  try {
    const tomorrow = addDays(manilaToday(), 1);
    const b = await book(freshDay(), 10);
    const r = await ask(b, tomorrow, 21);
    assert.equal(r.status, 200, r.text);
    assert.equal(Date.parse(r.body.booking.rescheduleRequest.expiresAt), Date.parse(`${tomorrow}T21:00:00+08:00`));
    await withdraw(b);
    await putSettings({ reschedule_hold_hours: 2 });
    const r2 = await ask(b, freshDay(), 12);
    const holdMs = Date.parse(r2.body.booking.rescheduleRequest.expiresAt) - Date.now();
    assert.ok(holdMs > 1.9 * 3_600_000 && holdMs <= 2 * 3_600_000 + 2000, `hold ${holdMs}`);
    await withdraw(b);
  } finally {
    await putSettings({ reschedule_hold_hours: 24 });
  }
});

test('reschedule_hold_hours: 1 to 72 whole hours, admin only', async () => {
  for (const bad of [0, 73, 1.5, 'abc', -1]) {
    assert.equal((await srv.admin('PUT', '/settings', { reschedule_hold_hours: bad })).status, 400, String(bad));
  }
  assert.equal((await srv.admin('GET', '/settings')).body.settings.reschedule_hold_hours, 24);
  await putSettings({ reschedule_hold_hours: 1 });
  await putSettings({ reschedule_hold_hours: 72 });
  await putSettings({ reschedule_hold_hours: 24 });
  const site = await srv.api('GET', '/site');
  assert.ok(!('reschedule_hold_hours' in site.body.settings));
});

// ---------- approve, decline, withdraw ----------

test('approve moves the booking, recalculates the free hour and keeps every payment field', async () => {
  const d = freshDay();
  const d2 = freshDay();
  const b = await gcash(d, 10, { paidHours: 2 }); // 10-12 + 1 free hour
  assert.equal(b.freeHours, 1);
  assert.equal((await srv.upload(b.code, PHONE, png())).status, 201);
  const id = await idOf(b);
  assert.equal((await srv.admin('POST', `/payments/${id}/confirm`, {})).status, 200);
  const before = dbRow(b.code);
  assert.equal(before.payment_status, 'received');

  const r = await ask(b, d2, 20); // 20-22: the free hour would pass closing
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.booking.rescheduleRequest.freeHours, 0);
  assert.ok(r.body.freeNote);
  smtp.clear();

  const ok = await approve(b, { staffName: 'Mara', note: 'See you then' });
  assert.equal(ok.status, 200, ok.text);
  assert.deepEqual(Object.keys(ok.body).sort(), ['booking', 'request']);
  assert.equal(ok.body.request.status, 'approved');
  assert.equal(ok.body.request.decidedBy, 'Mara');
  assert.equal(ok.body.booking.date, d2);
  assert.equal(ok.body.booking.startHour, 20);
  assert.equal(ok.body.booking.endHour, 22);
  assert.equal(ok.body.booking.freeHours, 0);
  assert.equal(ok.body.booking.rescheduleRequest, null);

  const after1 = dbRow(b.code);
  for (const k of ['total', 'hourly_rate', 'paid_amount', 'payment_status', 'refund_status', 'paid_hours', 'status', 'amount_due', 'balance_paid']) {
    assert.equal(after1[k], before[k], k);
  }
  assert.deepEqual(
    actions(b.code).filter((a) => a.startsWith('reschedule_')),
    ['reschedule_requested', 'reschedule_approved']
  );
  // the old slot is free, the new one is the booking's own
  assert.deepEqual(await roomBusy(d), []);
  assert.deepEqual(await roomBusy(d2), [{ start: 20, end: 22, kind: 'booking', bufferEnd: 22.5 }]);
  // the customer sees it, and can ask again
  const seen = await lookup(b);
  assert.equal(seen.rescheduleRequest.status, 'approved');
  assert.equal(seen.rescheduleRequest.staffNote, 'See you then');
  assert.ok(seen.rescheduleRequest.decidedAt);
  assert.equal(seen.canReschedule, true);
  assert.equal(seen.canWithdrawRequest, false);
  // customer email
  await waitFor(() => mailTo(b.email, /was moved/).length === 1);
  const mail = mailTo(b.email, /was moved/)[0];
  assert.ok(mail, 'approved email sent');
  assert.match(mail.text, /Was: /);
  // a decided request cannot be decided again
  const again = await srv.admin('POST', `/reschedule-requests/${ok.body.request.id}/decline`, {});
  assert.equal(again.status, 409);
});

test('approve recalculates the free hour upwards too', async () => {
  const d = freshDay();
  const b = await book(d, 20, { paidHours: 2 }); // 20-22, no room for the free hour
  assert.equal(b.freeHours, 0);
  assert.equal((await ask(b, d, 12)).status, 200);
  const ok = await approve(b);
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.body.booking.startHour, 12);
  assert.equal(ok.body.booking.freeHours, 1);
  assert.equal(ok.body.booking.endHour, 15);
  assert.equal(ok.body.booking.total, b.total);
});

test('decline keeps the booking, frees the slot and keeps the note; the customer is emailed', async () => {
  const d = freshDay();
  const b = await book(d, 10);
  assert.equal((await ask(b, d, 14)).status, 200);
  smtp.clear();
  const long = await decline(b, { note: 'x'.repeat(301) });
  assert.equal(long.status, 400);
  const bad = await decline(b, { note: { html: true } });
  assert.equal(bad.status, 400);
  const r = await decline(b, { staffName: 'Jo', note: 'Fully booked that night,\nsorry' });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.request.status, 'declined');
  assert.equal(r.body.request.staffNote, 'Fully booked that night, sorry');
  assert.equal(r.body.booking.startHour, 10);
  assert.deepEqual(await roomBusy(d), [busyHour(10)]);
  const seen = await lookup(b);
  assert.equal(seen.rescheduleRequest.status, 'declined');
  assert.equal(seen.rescheduleRequest.staffNote, 'Fully booked that night, sorry');
  assert.equal(seen.canReschedule, true);
  assert.ok(actions(b.code).includes('reschedule_declined'));
  await waitFor(() => mailTo(b.email, /not approved/).length === 1);
  const mail = mailTo(b.email, /not approved/)[0];
  assert.ok(mail, 'declined email sent');
  assert.ok(mail.text.includes('Note from the studio: Fully booked that night, sorry'), mail.text);
  // the declined list
  const list = await srv.admin('GET', '/reschedule-requests?status=declined');
  assert.ok(list.body.requests.some((x) => x.code === b.code && x.staffNote === 'Fully booked that night, sorry'));
});

test('withdraw frees the slot; nothing to withdraw is a 409', async () => {
  const d = freshDay();
  const b = await book(d, 10);
  assert.equal((await withdraw(b)).status, 409);
  assert.equal((await ask(b, d, 14)).status, 200);
  const r = await withdraw(b);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(Object.keys(r.body).sort(), ['booking', 'serverTime']);
  assert.equal(r.body.booking.rescheduleRequest.status, 'withdrawn');
  assert.equal(r.body.booking.canWithdrawRequest, false);
  assert.equal(r.body.booking.canReschedule, true);
  assert.deepEqual(await roomBusy(d), [busyHour(10)]);
  assert.equal((await withdraw(b)).status, 409);
  assert.ok(actions(b.code).includes('reschedule_withdrawn'));
});

// ---------- expiry ----------

test('an expired hold frees the slot before any sweep; the sweep marks it expired; a late approve is a 409', async () => {
  const d = freshDay();
  const b = await book(d, 10);
  assert.equal((await ask(b, d, 14)).status, 200);
  const rid = await requestIdOf(b);
  withDb(srv.dbPath, (db) => db.prepare('UPDATE reschedule_requests SET expires_at = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), rid));

  // public availability and booking do not sweep requests: the slot is free anyway
  assert.deepEqual(await roomBusy(d), [busyHour(10)]);
  const other = await srv.api('POST', '/bookings', {
    roomId: ROOM_A, date: d, startHour: 14, paidHours: 1, name: 'Other', phone: '09181234567', email: 'o2@example.test', headcount: 1,
  });
  assert.equal(other.status, 201, other.text);
  assert.equal(requestRows(b.code)[0].status, 'pending', 'no sweep has run yet');

  smtp.clear();
  // any admin request sweeps
  const late = await srv.admin('POST', `/reschedule-requests/${rid}/approve`, {});
  assert.equal(late.status, 409);
  assert.equal(requestRows(b.code)[0].status, 'expired');
  assert.ok(requestRows(b.code)[0].decided_at);
  assert.ok(actions(b.code).includes('reschedule_expired'));
  assert.equal(dbRow(b.code).start_hour, 10);
  const seen = await lookup(b);
  assert.equal(seen.rescheduleRequest.status, 'expired');
  assert.equal(seen.canReschedule, true);
  await waitFor(() => mailTo(b.email, /ran out/).length === 1);
  assert.equal(mailTo(b.email, /ran out/).length, 1, 'expired email sent once');
});

test('a pending request past its hold reads as expired and does not block a new request', async () => {
  const d = freshDay();
  const b = await book(d, 10);
  assert.equal((await ask(b, d, 14)).status, 200);
  const rid = await requestIdOf(b);
  withDb(srv.dbPath, (db) => db.prepare('UPDATE reschedule_requests SET expires_at = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), rid));
  const r = await ask(b, d, 16);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(requestRows(b.code).map((x) => x.status), ['expired', 'pending']);
  await withdraw(b);
});

// ---------- cutoff and payment ----------

test('the cutoff applies to sending; staff may approve after it', async () => {
  const soon = await book(addDays(manilaToday(), 1), 21); // at most 45 hours away
  const r = await ask(soon, freshDay(), 12);
  assert.equal(r.status, 409);
  assert.match(r.body.error, /48 hours/);
  assert.equal((await lookup(soon)).canReschedule, false);

  const d = freshDay();
  const b = await book(d, 10);
  assert.equal((await ask(b, d, 14)).status, 200);
  await putSettings({ cancel_cutoff_hours: 24 * 59 }); // now every booking is inside the cutoff
  try {
    assert.equal((await lookup(b)).canReschedule, false);
    const ok = await approve(b);
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.body.booking.startHour, 14);
  } finally {
    await putSettings({ cancel_cutoff_hours: 48 });
  }
});

test('GCash: awaiting the first receipt is a 409; proof_submitted, not_received and paid can request', async () => {
  const d = freshDay();
  const b = await gcash(d, 10);
  assert.equal(b.canReschedule, false);
  const r = await ask(b, d, 14);
  assert.equal(r.status, 409);
  assert.equal(r.body.error, 'Finish paying first, or cancel and book again.');

  assert.equal((await srv.upload(b.code, PHONE, png())).status, 201);
  assert.equal((await lookup(b)).canReschedule, true);
  const p1 = await ask(b, d, 14);
  assert.equal(p1.status, 200, p1.text);
  const list = await srv.admin('GET', '/reschedule-requests');
  assert.equal(list.body.requests.find((x) => x.code === b.code).paymentStage, 'proof_submitted');
  assert.equal((await withdraw(b)).status, 200);

  const id = await idOf(b);
  assert.equal((await srv.admin('POST', `/payments/${id}/not-received`, {})).status, 200);
  assert.equal((await ask(b, d, 14)).status, 200);
  assert.equal((await withdraw(b)).status, 200);

  assert.equal((await srv.upload(b.code, PHONE, png())).status, 201);
  assert.equal((await srv.admin('POST', `/payments/${id}/confirm`, {})).status, 200);
  assert.equal((await ask(b, d, 14)).status, 200);
  assert.equal((await withdraw(b)).status, 200);
});

// ---------- cancels and staff edits ----------

test('a customer cancel closes the request as withdrawn and frees both slots', async () => {
  const d = freshDay();
  const b = await book(d, 10);
  assert.equal((await ask(b, d, 14)).status, 200);
  const r = await srv.api('POST', '/bookings/cancel', creds(b));
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.booking.rescheduleRequest.status, 'withdrawn');
  assert.equal(r.body.booking.canWithdrawRequest, false);
  assert.deepEqual(await roomBusy(d), []);
  assert.ok(actions(b.code).includes('reschedule_withdrawn'));
});

test('a staff cancel, no-show or completed closes the request as superseded', async () => {
  for (const status of ['cancelled', 'no_show', 'completed']) {
    const d = freshDay();
    const b = await book(d, 10);
    assert.equal((await ask(b, d, 14)).status, 200);
    const r = await srv.admin('PATCH', `/bookings/${await idOf(b)}`, { status, staffName: 'Lee' });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.body.booking.rescheduleRequest, null);
    assert.equal(requestRows(b.code)[0].status, 'superseded', status);
    assert.equal(requestRows(b.code)[0].decided_by, 'Lee');
    assert.ok(actions(b.code).includes('reschedule_superseded'));
    assert.ok(!(await roomBusy(d)).some((x) => x.start === 14), `${status}: the held slot is free`);
  }
});

test('a staff move stays instant and supersedes the pending request; editing notes does not', async () => {
  const d = freshDay();
  const b = await book(d, 10);
  assert.equal((await ask(b, d, 14)).status, 200);
  const id = await idOf(b);
  const notes = await srv.admin('PATCH', `/bookings/${id}`, { adminNotes: 'called them', roomId: ROOM_A, date: d, startHour: 10 });
  assert.equal(notes.status, 200, notes.text);
  assert.equal(notes.body.booking.rescheduleRequest.status, 'pending', 'unchanged slot keeps the request');

  const move = await srv.admin('PATCH', `/bookings/${id}`, { startHour: 18 });
  assert.equal(move.status, 200, move.text);
  assert.equal(move.body.booking.startHour, 18, 'moved at once, no approval step');
  assert.equal(move.body.booking.rescheduleRequest, null);
  assert.equal(requestRows(b.code)[0].status, 'superseded');
  assert.deepEqual(await roomBusy(d), [busyHour(18)]);
  // staff may also move a booking into its OWN held slot
  assert.equal((await ask(b, d, 12)).status, 200);
  const own = await srv.admin('PATCH', `/bookings/${id}`, { startHour: 12 });
  assert.equal(own.status, 200, own.text);
  assert.equal(requestRows(b.code)[1].status, 'superseded');
});

// ---------- access ----------

test('every new admin route is 401 without a token', async () => {
  const d = freshDay();
  const b = await book(d, 10);
  assert.equal((await ask(b, d, 14)).status, 200);
  const rid = await requestIdOf(b);
  for (const [method, url] of [
    ['GET', '/admin/reschedule-requests'],
    ['GET', '/admin/reschedule-requests?status=pending'],
    ['POST', `/admin/reschedule-requests/${rid}/approve`],
    ['POST', `/admin/reschedule-requests/${rid}/decline`],
  ]) {
    const r = await srv.api(method, url, method === 'POST' ? {} : undefined);
    assert.equal(r.status, 401, `${method} ${url}`);
  }
  assert.equal(requestRows(b.code)[0].status, 'pending', 'nothing was decided');
  assert.equal((await srv.admin('POST', '/reschedule-requests/999999/approve', {})).status, 404);
  await withdraw(b);
});

test('withdraw with the wrong phone is a 404 and counts toward the lookup throttle', async () => {
  const t = await env.startServer('throttle', { env: { LOOKUP_FAIL_LIMIT: '3' } });
  const d = freshDay();
  const b = await book(d, 10, {}, t);
  assert.equal((await ask(b, d, 14, undefined, t)).status, 200);
  for (let i = 0; i < 3; i++) {
    const r = await t.api('POST', '/bookings/reschedule/withdraw', { code: b.code, phone: '09170000000' });
    assert.equal(r.status, 404);
  }
  const blocked = await withdraw(b, t);
  assert.equal(blocked.status, 429, 'blocked even with the right phone');
  await t.stop();
});

// ---------- staff email ----------

test('staff emails for a request and a withdraw, and notify_customer_changes switches them off', async () => {
  const d = freshDay();
  const d2 = freshDay();
  const b = await book(d, 10, { startMinute: 30 });
  smtp.clear();
  assert.equal((await ask(b, d2, 18)).status, 200);
  await waitFor(() => mailTo(STUDIO, /^Reschedule request/).length === 1);
  const [m] = mailTo(STUDIO, /^Reschedule request/);
  assert.ok(m, 'request email sent');
  const now = staffWhen(d, 10, 30, 11);
  const wants = staffWhen(d2, 18, 0, 19);
  assert.equal(m.subject, `Reschedule request ${b.code} ${DOT} wants ${wants}`);
  const lines = m.text.split('\n');
  assert.ok(lines.includes(`Now: ${now}`), m.text);
  assert.ok(lines.includes(`Wants: ${wants}`), m.text);

  assert.equal((await withdraw(b)).status, 200);
  await waitFor(() => mailTo(STUDIO, /withdrawn by customer$/).length === 1);
  const [w] = mailTo(STUDIO, /withdrawn by customer$/);
  assert.equal(w.subject, `Reschedule request ${b.code} withdrawn by customer`);
  assert.ok(w.text.split('\n').includes(`Had asked for: ${wants}`));

  await putSettings({ notify_customer_changes: false });
  try {
    smtp.clear();
    assert.equal((await ask(b, d2, 18)).status, 200);
    assert.equal((await withdraw(b)).status, 200);
    await sleep(600);
    assert.deepEqual(smtp.messages(STUDIO).map((x) => x.subject), [], 'no staff email while switched off');
  } finally {
    await putSettings({ notify_customer_changes: true });
  }
});
