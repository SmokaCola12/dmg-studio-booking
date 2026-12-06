// Emails around customer reschedule requests: the studio inbox hears about every request, the customer hears the
// outcome (approved / declined / ran out). Same safety setup as tests/reschedule-requests.test.js: child server on a free
// port (never 4000), throwaway DB and folders, mail only to a fake SMTP on 127.0.0.1.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { testEnv, PHONE, manilaToday, addDays, withDb } from './helpers/server.js';
import { startFakeSmtp, waitFor, sleep } from './helpers/smtp.js';

const STUDIO = 'studio@example.test';
const env = testEnv('dmg-resched-mail-');
const smtpServers = [];
let srv; // with SMTP
let smtp;
let bare; // no SMTP credentials at all
let bad; // SMTP that refuses every recipient
let badSmtp;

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
  badSmtp = await startFakeSmtp();
  badSmtp.mode = 'reject-rcpt';
  smtpServers.push(smtp, badSmtp);
  srv = await env.startServer('main', { env: mailEnv(smtp) });
  bare = await env.startServer('bare');
  bad = await env.startServer('bad', { env: mailEnv(badSmtp) });
});

after(async () => {
  await env.cleanup();
  await Promise.all(smtpServers.map((x) => x.close().catch(() => {})));
});

let dayCounter = 4;
let n = 0;
const freshDay = () => addDays(manilaToday(), dayCounter++);
const mailTo = (to, re) => smtp.messages(to).filter((m) => re.test(m.subject));

async function book(s, extra = {}) {
  const date = freshDay();
  const r = await s.api('POST', '/bookings', {
    roomId: 1, date, startHour: 10, paidHours: 1, name: 'Rhea Request', phone: PHONE,
    email: `cust${++n}@example.test`, headcount: 2, ...extra,
  });
  assert.equal(r.status, 201, r.text);
  return { ...r.body.booking, date };
}
const ask = (s, b, date, startHour) => s.api('POST', '/bookings/reschedule', { code: b.code, phone: PHONE, date, startHour });
async function requestId(s, b) {
  const list = await s.admin('GET', '/reschedule-requests?status=pending');
  return list.body.requests.find((x) => x.code === b.code).id;
}
const decide = async (s, b, kind, body = {}) => s.admin('POST', `/reschedule-requests/${await requestId(s, b)}/${kind}`, body);
const events = (s, code) =>
  withDb(s.dbPath, (d) =>
    d.prepare('SELECT e.action, e.note FROM payment_events e JOIN bookings b ON b.id = e.booking_id WHERE b.code = ? ORDER BY e.id').all(code)
  );
const hasEvent = (s, code, action, note) => events(s, code).some((e) => e.action === action && (note === undefined || e.note === note));
const expire = (s, rid) =>
  withDb(s.dbPath, (d) => d.prepare('UPDATE reschedule_requests SET expires_at = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), rid));
const clearEmail = (s, code) => withDb(s.dbPath, (d) => d.prepare("UPDATE bookings SET email = '' WHERE code = ?").run(code));

test('(1) the studio inbox gets one email per request, and it names only that booking', async () => {
  const b = await book(srv);
  smtp.clear();
  assert.equal((await ask(srv, b, freshDay(), 15)).status, 200);
  await waitFor(() => mailTo(STUDIO, /^Reschedule request/).length === 1);
  const m = mailTo(STUDIO, /^Reschedule request/);
  assert.equal(m.length, 1);
  assert.ok(m[0].subject.includes(b.code));
  assert.deepEqual(m[0].to, [STUDIO]);
  assert.deepEqual(smtp.messages(b.email), [], 'the customer is not emailed on sending (only the studio is)');
  await srv.api('POST', '/bookings/reschedule/withdraw', { code: b.code, phone: PHONE });
});

test('(2) decline: customer gets the "was not approved" email with one-line note and wanted time, and no one else data', async () => {
  const other = await book(srv, { name: 'Zed Bystander', phone: '09189998888', email: 'bystander@example.test' });
  const b = await book(srv);
  const wantDate = freshDay();
  assert.equal((await ask(srv, b, wantDate, 15)).status, 200);
  smtp.clear();
  const r = await decide(srv, b, 'decline', { staffName: 'Jo', note: 'Fully booked,\r\nsorry\n\nnext week?' });
  assert.equal(r.status, 200, r.text);
  await waitFor(() => mailTo(b.email, /not approved/).length === 1);
  const [m] = mailTo(b.email, /not approved/);
  assert.ok(m);
  assert.equal(m.subject, `DMG Studio: your reschedule request for ${b.code} was not approved`);
  assert.deepEqual(m.to, [b.email]);
  const lines = m.text.split('\n');
  assert.ok(lines.includes('Note from the studio: Fully booked, sorry next week?'), m.text);
  const wanted = new Date(`${wantDate}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  assert.ok(m.text.includes(`${wanted}, 3:00 PM to 4:00 PM`), m.text);
  assert.ok(m.text.includes(`Booking code: ${b.code}`));
  for (const secret of [other.code, 'Zed', 'Bystander', '09189998888', 'bystander@example.test', 'Jo']) {
    assert.ok(!m.text.includes(secret) && !m.raw.includes(secret), `leaked ${secret}`);
  }
  assert.ok(hasEvent(srv, b.code, 'email_sent', 'rescheduleDeclined'));
  assert.deepEqual(smtp.messages('bystander@example.test'), []);
  assert.equal(mailTo(STUDIO, /not approved/).length, 0, 'the decline email goes to the customer only');
});

test('(3) approve: customer email is in the audit trail as email_sent', async () => {
  const b = await book(srv);
  assert.equal((await ask(srv, b, freshDay(), 14)).status, 200);
  smtp.clear();
  assert.equal((await decide(srv, b, 'approve', {})).status, 200);
  await waitFor(() => mailTo(b.email, /was moved/).length === 1);
  assert.ok(hasEvent(srv, b.code, 'email_sent', 'rescheduleApproved'));
});

test('(4) expiry sweep: customer gets the "ran out" email once, logged as email_sent', async () => {
  const b = await book(srv);
  const wantDate = freshDay();
  assert.equal((await ask(srv, b, wantDate, 17)).status, 200);
  const rid = await requestId(srv, b);
  expire(srv, rid);
  smtp.clear();
  // any admin call sweeps; this late approve is refused
  assert.equal((await srv.admin('POST', `/reschedule-requests/${rid}/approve`, {})).status, 409);
  await waitFor(() => mailTo(b.email, /ran out/).length >= 1);
  await sleep(500);
  const mails = mailTo(b.email, /ran out/);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].subject, `DMG Studio: your reschedule request for ${b.code} ran out`);
  assert.ok(mails[0].text.includes('5:00 PM to 6:00 PM'), mails[0].text);
  assert.ok(hasEvent(srv, b.code, 'email_sent', 'rescheduleExpired'));
  assert.ok(hasEvent(srv, b.code, 'reschedule_expired'));
  // a second sweep does not email again
  await srv.admin('GET', '/reschedule-requests');
  await sleep(500);
  assert.equal(mailTo(b.email, /ran out/).length, 1);
});

test('(5) no email on the booking: approve and decline succeed, nothing is sent, no crash', async () => {
  const a = await book(srv);
  const d = await book(srv);
  const x = await book(srv);
  for (const b of [a, d, x]) assert.equal((await ask(srv, b, freshDay(), 15)).status, 200);
  for (const b of [a, d, x]) clearEmail(srv, b.code);
  const xr = await requestId(srv, x);
  expire(srv, xr);
  smtp.clear();
  assert.equal((await decide(srv, a, 'approve', {})).status, 200);
  assert.equal((await decide(srv, d, 'decline', { note: 'no' })).status, 200);
  assert.equal((await srv.admin('POST', `/reschedule-requests/${xr}/approve`, {})).status, 409); // sweeps x
  await sleep(700);
  assert.deepEqual(smtp.messages().filter((m) => /your (booking|reschedule)/.test(m.subject)), []);
  for (const b of [a, d, x]) {
    assert.ok(!events(srv, b.code).some((e) => e.action.startsWith('email_')), 'no email event without an address');
  }
  assert.ok(hasEvent(srv, a.code, 'reschedule_approved'));
  assert.ok(hasEvent(srv, d.code, 'reschedule_declined'));
  assert.ok(hasEvent(srv, x.code, 'reschedule_expired'));
  assert.equal((await srv.api('GET', '/site')).status, 200, 'server still up');
});

test('(6) SMTP not configured: request, approve, decline and expiry all work; no email events', async () => {
  const a = await book(bare);
  const d = await book(bare);
  const x = await book(bare);
  for (const b of [a, d, x]) assert.equal((await ask(bare, b, freshDay(), 15)).status, 200, 'request works without mail');
  const xr = await requestId(bare, x);
  expire(bare, xr);
  assert.equal((await decide(bare, a, 'approve', {})).status, 200);
  assert.equal((await decide(bare, d, 'decline', { note: 'sorry' })).status, 200);
  assert.equal((await bare.admin('POST', `/reschedule-requests/${xr}/approve`, {})).status, 409);
  await sleep(500);
  for (const b of [a, d, x]) assert.ok(!events(bare, b.code).some((e) => e.action.startsWith('email_')), b.code);
  assert.ok(hasEvent(bare, a.code, 'reschedule_approved'));
  assert.ok(hasEvent(bare, d.code, 'reschedule_declined'));
  assert.ok(hasEvent(bare, x.code, 'reschedule_expired'));
  assert.equal((await bare.api('GET', '/site')).status, 200);
});

test('(7) SMTP refuses the recipient: decisions still succeed and email_failed is logged', async () => {
  const a = await book(bad);
  const d = await book(bad);
  const x = await book(bad);
  for (const b of [a, d, x]) assert.equal((await ask(bad, b, freshDay(), 15)).status, 200);
  const xr = await requestId(bad, x);
  expire(bad, xr);
  assert.equal((await decide(bad, a, 'approve', {})).status, 200);
  assert.equal((await decide(bad, d, 'decline', { note: 'sorry' })).status, 200);
  assert.equal((await bad.admin('POST', `/reschedule-requests/${xr}/approve`, {})).status, 409);
  await waitFor(() => hasEvent(bad, a.code, 'email_failed') && hasEvent(bad, d.code, 'email_failed') && hasEvent(bad, x.code, 'email_failed'));
  assert.ok(hasEvent(bad, a.code, 'email_failed', 'rescheduleApproved'));
  assert.ok(hasEvent(bad, d.code, 'email_failed', 'rescheduleDeclined'));
  assert.ok(hasEvent(bad, x.code, 'email_failed', 'rescheduleExpired'));
  assert.ok(!events(bad, a.code).some((e) => e.action === 'email_sent'));
  assert.ok(hasEvent(bad, a.code, 'reschedule_approved'));
  assert.equal(badSmtp.messages().length, 0);
});

test('(8) header injection: notes and names with CR/LF cannot add headers, recipients or subject text', async () => {
  const evil = 'x\r\nBcc: a@b.c\r\nSubject: pwned';
  const b = await book(srv);
  assert.equal((await ask(srv, b, freshDay(), 15)).status, 200);
  smtp.clear();
  const r = await decide(srv, b, 'decline', { note: evil });
  assert.equal(r.status, 200, r.text);
  await waitFor(() => mailTo(b.email, /not approved/).length === 1);
  await sleep(300);
  const all = smtp.messages().filter((x) => !/^(New booking|Reschedule request)/.test(x.subject)); // staff mail from setup may land late
  assert.equal(all.length, 1, 'exactly one customer email');
  const [m] = all;
  assert.deepEqual(m.to, [b.email]);
  assert.equal(m.subject, `DMG Studio: your reschedule request for ${b.code} was not approved`);
  assert.ok(!('bcc' in m.headers), 'no Bcc header');
  const head = m.raw.slice(0, m.raw.indexOf('\r\n\r\n'));
  assert.ok(!/^bcc:/im.test(head) && !/a@b\.c|n@b\.c/.test(head), head);
  assert.equal((head.match(/^subject:/gim) || []).length, 1);
  assert.ok(m.text.includes('Note from the studio: x Bcc: a@b.c Subject: pwned'), 'the note is flattened to one line');
  assert.ok(!m.text.split('\n').some((l) => /^(Bcc|Subject):/i.test(l) && l.includes('a@b.c')), 'note cannot start a fake header line');

  // approve with a note, too (approve ignores it in the email, but it must not break anything)
  const b2 = await book(srv);
  assert.equal((await ask(srv, b2, freshDay(), 15)).status, 200);
  smtp.clear();
  assert.equal((await decide(srv, b2, 'approve', { note: evil, staffName: 'S\r\nBcc: q@b.c' })).status, 200);
  await waitFor(() => mailTo(b2.email, /was moved/).length === 1);
  await sleep(300);
  for (const mm of smtp.messages()) {
    const h = mm.raw.slice(0, mm.raw.indexOf('\r\n\r\n'));
    assert.ok(!/^bcc:/im.test(h) && !/a@b\.c|q@b\.c/.test(h), h);
  }
});

// A customer name with a line break is flattened to one line (cleanLine), so the "Hi <name>," line of every customer
// email cannot carry attacker-chosen lines. SMTP headers were already safe (nodemailer encodes them).
test('(8b) a customer name with a line break stays on one line in the email', async () => {
  const b = await book(srv, { name: 'Eve\r\nBcc: n@b.c' });
  assert.equal((await ask(srv, b, freshDay(), 15)).status, 200);
  smtp.clear();
  assert.equal((await decide(srv, b, 'decline', {})).status, 200);
  await waitFor(() => mailTo(b.email, /not approved/).length === 1);
  const [m] = mailTo(b.email, /not approved/);
  assert.ok(!m.text.split('\n').some((l) => /^Bcc:/i.test(l)), JSON.stringify(m.text.slice(0, 40)));
  assert.ok(!/^bcc:/im.test(m.raw.slice(0, m.raw.indexOf('\r\n\r\n'))), 'headers are safe');
});

test('(9) staff request email is not sent when notify_customer_changes is off, and the customer outcome email still is', async () => {
  assert.equal((await srv.admin('PUT', '/settings', { notify_customer_changes: false })).status, 200);
  try {
    const b = await book(srv);
    await waitFor(() => mailTo(STUDIO, new RegExp(b.code)).length >= 1); // the new-booking email lands first
    smtp.clear();
    assert.equal((await ask(srv, b, freshDay(), 15)).status, 200);
    await sleep(600);
    assert.deepEqual(smtp.messages(STUDIO).map((m) => m.subject), []);
    assert.equal((await decide(srv, b, 'decline', { note: 'nope' })).status, 200);
    await waitFor(() => mailTo(b.email, /not approved/).length === 1);
    assert.equal(mailTo(b.email, /not approved/).length, 1);
  } finally {
    await srv.admin('PUT', '/settings', { notify_customer_changes: true });
  }
});
