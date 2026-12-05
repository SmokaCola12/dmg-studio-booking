import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { testEnv, PHONE, manilaToday, addDays } from './helpers/server.js';

// The GCash QR is only handed out after the customer agreed to the cancellation and rescheduling policy. The pop-up
// is the friendly part; this is the server's own check, so the QR cannot be fetched around it. The agreement is
// written once to the booking's audit trail with the cutoff that was shown. Real server on a temp database.

const { startServer, cleanup } = testEnv('dmg-policy-');
let srv;

before(async () => {
  srv = await startServer('policy');
});
after(cleanup);

let dayCounter = 3;
const freshDay = () => addDays(manilaToday(), dayCounter++);
const creds = (b) => ({ code: b.code, phone: PHONE });

async function gcashBooking() {
  const r = await srv.api('POST', '/bookings', {
    roomId: 1, date: freshDay(), startHour: 14, paidHours: 1, name: 'Policy Tester', phone: PHONE, email: 'policy@example.test',
    headcount: 2, paymentMethod: 'gcash', paymentPlan: 'half',
  });
  assert.equal(r.status, 201, r.text);
  return r.body.booking;
}

async function eventsOf(b) {
  const list = await srv.admin('GET', `/bookings?q=${b.code}&limit=200`);
  const id = list.body.bookings.find((x) => x.code === b.code).id;
  return (await srv.admin('GET', `/payments/${id}`)).body.booking.events;
}

test('no QR without the agreement: missing, false and non-boolean values are all refused', async () => {
  const b = await gcashBooking();
  for (const policyAccepted of [undefined, false, 'true', 1, null]) {
    const r = await srv.api('POST', '/bookings/payment-qr', { ...creds(b), policyAccepted });
    assert.equal(r.status, 409, `${JSON.stringify(policyAccepted)}: ${r.text}`);
    assert.equal(r.body.code, 'policy_required');
    assert.ok(!r.text.includes('<svg'), 'no QR in the refusal');
  }
  assert.equal((await eventsOf(b)).filter((e) => e.action === 'policy_accepted').length, 0, 'a refusal records nothing');
});

test('with the agreement the QR comes back and the agreement is recorded once, with the cutoff shown', async () => {
  const b = await gcashBooking();
  const first = await srv.api('POST', '/bookings/payment-qr', { ...creds(b), policyAccepted: true });
  assert.equal(first.status, 200, first.text);
  assert.ok(first.body.qrSvg.startsWith('<svg'));

  const again = await srv.api('POST', '/bookings/payment-qr', { ...creds(b), policyAccepted: true });
  assert.equal(again.status, 200, 'asking again (a reload) is fine');

  const cutoff = (await srv.api('GET', '/site')).body.settings.cancel_cutoff_hours;
  const accepted = (await eventsOf(b)).filter((e) => e.action === 'policy_accepted');
  assert.equal(accepted.length, 1, 'one entry, not one per reload');
  assert.equal(accepted[0].actor, 'customer');
  assert.equal(accepted[0].note, `${cutoff} hours`);
});

test('wrong code or phone is still a 404 first, and a booking not waiting for GCash is still a 409 about that', async () => {
  const b = await gcashBooking();
  assert.equal((await srv.api('POST', '/bookings/payment-qr', { code: b.code, phone: '09170000000', policyAccepted: true })).status, 404);
  const plain = await srv.api('POST', '/bookings', {
    roomId: 1, date: freshDay(), startHour: 10, paidHours: 1, name: 'Pat', phone: PHONE, email: 'pat@example.test', headcount: 1,
  });
  const r = await srv.api('POST', '/bookings/payment-qr', { ...creds(plain.body.booking), policyAccepted: true });
  assert.equal(r.status, 409);
  assert.notEqual(r.body.code, 'policy_required', 'the "not waiting for GCash" answer comes first');
});
