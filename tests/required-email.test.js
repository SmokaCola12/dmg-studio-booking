import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { testEnv, PHONE, manilaToday, addDays } from './helpers/server.js';

// The public booking form needs an email address. The server enforces it (the form only helps); staff-entered
// bookings in the admin may still leave it empty. The real server runs as a child process against a temp database.

const { startServer, cleanup } = testEnv('dmg-required-email-');
let srv;

before(async () => {
  srv = await startServer('required-email');
});
after(cleanup);

let dayCounter = 3;
const freshDay = () => addDays(manilaToday(), dayCounter++);
const body = (date, extra = {}) => ({
  roomId: 1, date, startHour: 14, paidHours: 1, name: 'Email Tester', phone: PHONE, headcount: 2, ...extra,
});

test('a public booking with no email is refused with fields.email', async () => {
  const r = await srv.api('POST', '/bookings', body(freshDay()));
  assert.equal(r.status, 400, r.text);
  assert.equal(r.body.fields.email, 'Enter your email address.');
});

test('an empty or blank email is refused like a missing one', async () => {
  for (const email of ['', '   ', null]) {
    const r = await srv.api('POST', '/bookings', body(freshDay(), { email }));
    assert.equal(r.status, 400, `${JSON.stringify(email)}: ${r.text}`);
    assert.equal(r.body.fields.email, 'Enter your email address.');
  }
});

test('a malformed email is refused with the "check" message', async () => {
  for (const email of ['not-an-email', 'a@b', 'two words@example.test', '@example.test']) {
    const r = await srv.api('POST', '/bookings', body(freshDay(), { email }));
    assert.equal(r.status, 400, `${email}: ${r.text}`);
    assert.equal(r.body.fields.email, 'Check the email address.', email);
  }
});

test('a refused booking takes no slot: the same time books fine once an email is given', async () => {
  const d = freshDay();
  assert.equal((await srv.api('POST', '/bookings', body(d))).status, 400);
  const ok = await srv.api('POST', '/bookings', body(d, { email: 'band@example.test' }));
  assert.equal(ok.status, 201, ok.text);
  assert.equal(ok.body.booking.email, 'band@example.test');
});

test('a valid email books, also for a GCash booking', async () => {
  const r = await srv.api('POST', '/bookings', body(freshDay(), { email: 'gcash.fan@example.test', paymentMethod: 'gcash', paymentPlan: 'half' }));
  assert.equal(r.status, 201, r.text);
  assert.equal(r.body.booking.email, 'gcash.fan@example.test');
});

test('staff can still enter a booking without an email in the admin', async () => {
  const r = await srv.admin('POST', '/bookings', { roomId: 1, date: freshDay(), startHour: 10, paidHours: 1, name: 'Walk In', phone: PHONE });
  assert.equal(r.status, 201, r.text);
  assert.equal(r.body.booking.email, '');
});
