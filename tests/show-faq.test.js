// The show_faq studio setting: public in GET /api/site, saved with PUT /api/admin/settings (booleans only),
// and hiding the FAQ never touches the saved FAQ text (content.copy.faqs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { testEnv, withDb } from './helpers/server.js';

const env = testEnv('dmg-show-faq-');
let srv;

before(async () => {
  srv = await env.startServer('main', { qr: false });
});
after(() => env.cleanup());

const site = async () => {
  const r = await srv.api('GET', '/site');
  assert.equal(r.status, 200);
  return r.body;
};

test('show_faq defaults to true in /api/site and in admin settings', async () => {
  assert.equal((await site()).settings.show_faq, true);
  const adm = await srv.admin('GET', '/settings');
  assert.equal(adm.status, 200);
  assert.equal(adm.body.settings.show_faq, true);
});

test('admin can turn show_faq off and back on; /api/site follows', async () => {
  const off = await srv.admin('PUT', '/settings', { show_faq: false });
  assert.equal(off.status, 200);
  assert.equal(off.body.settings.show_faq, false);
  assert.equal((await site()).settings.show_faq, false);

  const on = await srv.admin('PUT', '/settings', { show_faq: true });
  assert.equal(on.status, 200);
  assert.equal((await site()).settings.show_faq, true);
});

test('saving other settings leaves show_faq alone', async () => {
  assert.equal((await srv.admin('PUT', '/settings', { show_faq: false })).status, 200);
  assert.equal((await srv.admin('PUT', '/settings', { auto_confirm: true })).status, 200);
  assert.equal((await site()).settings.show_faq, false);
  assert.equal((await srv.admin('PUT', '/settings', { show_faq: true, auto_confirm: false })).status, 200);
});

test('a non-boolean show_faq is rejected with a field error and nothing is saved', async () => {
  assert.equal((await srv.admin('PUT', '/settings', { show_faq: true })).status, 200);
  for (const bad of ['false', 'true', 0, 1, null, {}, [], '']) {
    const r = await srv.admin('PUT', '/settings', { show_faq: bad, max_days_ahead: 30 });
    assert.equal(r.status, 400, `value ${JSON.stringify(bad)}`);
    assert.equal(typeof r.body.error, 'string');
    assert.equal(typeof r.body.fields?.show_faq, 'string');
  }
  const s = (await site()).settings;
  assert.equal(s.show_faq, true);
  assert.notEqual(s.max_days_ahead, 30, 'other keys in a rejected request are not saved');
});

test('saving show_faq without a token is 401 and changes nothing', async () => {
  const r = await srv.api('PUT', '/admin/settings', { show_faq: false });
  assert.equal(r.status, 401);
  assert.equal(typeof r.body?.error, 'string');
  assert.equal((await site()).settings.show_faq, true);
});

test('hiding the FAQ keeps content.copy.faqs exactly as saved', async () => {
  const faqs = [
    { q: 'May drums ba?', a: 'Oo, full kit.' },
    { q: 'Pwede mag-extend?', a: 'Kung bakante ang susunod na oras.' },
  ];
  const saved = await srv.admin('PUT', '/content/copy', { faqs });
  assert.equal(saved.status, 200);
  const before = (await site()).content.copy;
  assert.deepEqual(before.faqs, faqs);

  assert.equal((await srv.admin('PUT', '/settings', { show_faq: false })).status, 200);
  const hidden = await site();
  assert.equal(hidden.settings.show_faq, false);
  assert.deepEqual(hidden.content.copy, before);

  assert.equal((await srv.admin('PUT', '/settings', { show_faq: true })).status, 200);
  assert.deepEqual((await site()).content.copy, before);
});

test('an existing database without a show_faq row starts with show_faq true and keeps other saved settings', async () => {
  const old = await env.startServer('old', { qr: false });
  assert.equal((await old.admin('PUT', '/settings', { max_days_ahead: 45 })).status, 200);
  await old.stop();
  withDb(old.dbPath, (d) => d.prepare("DELETE FROM settings WHERE key = 'show_faq'").run());

  const again = await env.startServer('old-again', { qr: false, dbPath: old.dbPath });
  const s = (await again.api('GET', '/site')).body.settings;
  assert.equal(s.show_faq, true);
  assert.equal(s.max_days_ahead, 45);
  const row = withDb(again.dbPath, (d) => d.prepare("SELECT value FROM settings WHERE key = 'show_faq'").get());
  assert.equal(row?.value, 'true');
  await again.stop();
});
