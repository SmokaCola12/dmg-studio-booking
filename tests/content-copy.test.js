import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { testEnv } from './helpers/server.js';

// Studio page editor: the copy endpoint (FAQ, house rules, site text), saving across sections, expired sessions,
// and 401 on every /api/admin/content* and /api/admin/gallery* route. Gallery and contact detail live in content.test.js.
const env = testEnv('dmg-content-copy-');
let srv;
const NAME = 'cc';

before(async () => {
  srv = await env.startServer(NAME, { qr: false });
});
after(async () => {
  await env.cleanup();
});

const put = (body) => srv.admin('PUT', '/content/copy', body);
const get = async () => (await srv.admin('GET', '/content')).body;
const site = async () => (await srv.api('GET', '/site')).body.content;
const faq = (n, len = 5) => Array.from({ length: n }, (_, i) => ({ q: `Q${i}`.padEnd(len, 'q'), a: `A${i}` }));

async function resetAll() {
  assert.equal((await put({ faqs: null, rules: null, text: null })).status, 200);
  assert.equal((await srv.admin('PUT', '/content/contact', { phone: '', email: '' })).status, 200);
}

// Same signing as backend/lib/auth.js; the secret is the one the test server was started with.
function forgeToken(exp) {
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', `test-secret-${NAME}`).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

// ---------- auth ----------

test('every /api/admin/content* and gallery route returns 401 with no token, a bad token, or no Bearer prefix', async () => {
  const routes = [
    ['GET', '/admin/content'],
    ['PUT', '/admin/content/copy', { faqs: null }],
    ['PUT', '/admin/content/contact', { phone: '' }],
    ['PUT', '/admin/gallery/order', { ids: [] }],
    ['PATCH', '/admin/gallery/1', { alt: 'x' }],
    ['DELETE', '/admin/gallery/1'],
  ];
  for (const [m, u, b] of routes) {
    for (const headers of [{}, { authorization: 'Bearer nope.nope' }, { authorization: srv.token }]) {
      const res = await fetch(`${srv.base}/api${u}`, {
        method: m,
        headers: { ...headers, ...(b ? { 'content-type': 'application/json' } : {}) },
        body: b ? JSON.stringify(b) : undefined,
      });
      assert.equal(res.status, 401, `${m} ${u} ${JSON.stringify(headers).slice(0, 30)}`);
    }
  }
  const up = await fetch(`${srv.base}/api/admin/gallery`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: Buffer.alloc(10) });
  assert.equal(up.status, 401);
  // an unauthenticated write must not have changed anything
  assert.deepEqual((await get()).copy, {});
});

test('an unauthenticated PUT with malformed JSON is refused (400 today: body parser runs before auth) and changes nothing', async () => {
  const res = await fetch(`${srv.base}/api/admin/content/copy`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{bad' });
  assert.ok([400, 401].includes(res.status), `got ${res.status}`);
  assert.deepEqual((await get()).copy, {});
});

test('expired session: copy, contact and upload return 401 with the "session has ended" message and change nothing', async () => {
  const expired = forgeToken(Date.now() - 1000);
  const h = { authorization: `Bearer ${expired}`, 'content-type': 'application/json' };
  const c = await fetch(`${srv.base}/api/admin/content/copy`, { method: 'PUT', headers: h, body: JSON.stringify({ rules: ['x'] }) });
  assert.equal(c.status, 401);
  assert.match((await c.json()).error, /session has ended/i);
  const k = await fetch(`${srv.base}/api/admin/content/contact`, { method: 'PUT', headers: h, body: JSON.stringify({ phone: '09171234567' }) });
  assert.equal(k.status, 401);
  const u = await fetch(`${srv.base}/api/admin/gallery`, { method: 'POST', headers: { authorization: h.authorization, 'content-type': 'image/png' }, body: Buffer.alloc(20) });
  assert.equal(u.status, 401);
  const body = await get();
  assert.deepEqual(body.copy, {});
  assert.equal(body.contact.phone, null);
  // sanity: the forging works, so a not-yet-expired forged token is accepted
  const ok = await fetch(`${srv.base}/api/admin/content`, { headers: { authorization: `Bearer ${forgeToken(Date.now() + 60_000)}` } });
  assert.equal(ok.status, 200);
});

// ---------- save, clear, persist ----------

test('copy: save FAQ, rules and text; public /api/site shows them; trimming and CRLF handling', async () => {
  await resetAll();
  const r = await put({
    faqs: [{ q: '  Hello?  ', a: 'Line 1\r\nLine 2' }],
    rules: ['  No smoking  ', '', '   '],
    text: { 'hero.title': '  New title  ' },
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.copy.faqs, [{ q: 'Hello?', a: 'Line 1\nLine 2' }]);
  assert.deepEqual(r.body.copy.rules, ['No smoking']);
  assert.deepEqual(r.body.copy.text, { 'hero.title': 'New title' });
  assert.deepEqual((await site()).copy, r.body.copy);
});

test('copy: clearing back to default via null, [], blank-only items and {}', async () => {
  for (const empty of [null, [], [{ q: '', a: '' }], [{ q: '  ', a: '  ' }]]) {
    await put({ faqs: [{ q: 'q', a: 'a' }] });
    const r = await put({ faqs: empty });
    assert.equal(r.status, 200, JSON.stringify(empty));
    assert.equal(r.body.copy.faqs, undefined, JSON.stringify(empty));
  }
  for (const empty of [null, [], ['', '  ']]) {
    await put({ rules: ['r'] });
    const r = await put({ rules: empty });
    assert.equal(r.status, 200, JSON.stringify(empty));
    assert.equal(r.body.copy.rules, undefined, JSON.stringify(empty));
  }
  for (const empty of [null, {}]) {
    await put({ text: { 'hero.title': 'x' } });
    const r = await put({ text: empty });
    assert.equal(r.status, 200, JSON.stringify(empty));
    assert.equal(r.body.copy.text, undefined, JSON.stringify(empty));
  }
  assert.deepEqual((await site()).copy, {}, 'public site is back to defaults');
});

test('copy: a single text key set to "" is removed and the others stay; last key removed clears text', async () => {
  await resetAll();
  await put({ text: { 'hero.title': 'A', 'hero.sub': 'B' } });
  let r = await put({ text: { 'hero.title': '' } });
  assert.deepEqual(r.body.copy.text, { 'hero.sub': 'B' });
  r = await put({ text: { 'hero.sub': '   ' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.copy.text, undefined);
});

test('copy: text is merged, not replaced (the editor only sends changed keys)', async () => {
  await resetAll();
  await put({ text: { 'hero.title': 'A' } });
  const r = await put({ text: { 'hero.sub': 'B' } });
  assert.deepEqual(r.body.copy.text, { 'hero.title': 'A', 'hero.sub': 'B' });
});

test('copy: empty body, no known fields, and non-object body change nothing', async () => {
  await resetAll();
  await put({ rules: ['keep'] });
  for (const body of [{}, { unknown: 1 }, []]) {
    const r = await put(body);
    assert.equal(r.status, 200, JSON.stringify(body));
    assert.deepEqual(r.body.copy.rules, ['keep']);
  }
});

// ---------- sections do not wipe each other ----------

test('saving FAQ, rules, text, then contact one after another keeps all of them', async () => {
  await resetAll();
  assert.equal((await put({ faqs: [{ q: 'q1', a: 'a1' }] })).status, 200);
  assert.equal((await put({ rules: ['rule1'] })).status, 200);
  assert.equal((await put({ text: { 'hero.title': 'T' } })).status, 200);
  assert.equal((await srv.admin('PUT', '/content/contact', { phone: '0917 123 4567' })).status, 200);
  assert.equal((await put({ faqs: [{ q: 'q2', a: 'a2' }] })).status, 200);
  const b = await get();
  assert.deepEqual(b.copy.faqs, [{ q: 'q2', a: 'a2' }]);
  assert.deepEqual(b.copy.rules, ['rule1']);
  assert.deepEqual(b.copy.text, { 'hero.title': 'T' });
  assert.equal(b.contact.phone, '0917 123 4567');
  // and a contact save afterwards leaves copy alone
  await srv.admin('PUT', '/content/contact', { email: 'a@example.com' });
  assert.deepEqual((await get()).copy, b.copy);
});

test('concurrent saves of different sections both land', async () => {
  await resetAll();
  const rs = await Promise.all([
    put({ faqs: [{ q: 'q', a: 'a' }] }),
    put({ rules: ['r'] }),
    put({ text: { 'hero.title': 'T' } }),
    srv.admin('PUT', '/content/contact', { phone: '09171234567' }),
  ]);
  assert.deepEqual(rs.map((r) => r.status), [200, 200, 200, 200]);
  const b = await get();
  assert.deepEqual(b.copy, { faqs: [{ q: 'q', a: 'a' }], rules: ['r'], text: { 'hero.title': 'T' } });
  assert.equal(b.contact.phone, '09171234567');
});

test('a rejected save does not change or partially apply other fields in the same request', async () => {
  await resetAll();
  await put({ faqs: [{ q: 'old', a: 'old' }] });
  const r = await put({ faqs: [{ q: 'new', a: 'new' }], rules: ['x'.repeat(301)] });
  assert.equal(r.status, 400);
  assert.ok(r.body.fields.rules);
  assert.equal(r.body.fields.faqs, undefined);
  assert.deepEqual((await get()).copy.faqs, [{ q: 'old', a: 'old' }]);
});

// ---------- limits and messages ----------

test('FAQ: 15 items accepted, 16 rejected with message', async () => {
  await resetAll();
  assert.equal((await put({ faqs: faq(15) })).status, 200);
  assert.equal((await get()).copy.faqs.length, 15);
  const r = await put({ faqs: faq(16) });
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'Some details need fixing.');
  assert.equal(r.body.fields.faqs, 'Add up to 15 questions.');
  assert.equal((await get()).copy.faqs.length, 15, 'unchanged after rejection');
});

test('FAQ: question 150 / answer 800 accepted, 151 / 801 rejected', async () => {
  await resetAll();
  assert.equal((await put({ faqs: [{ q: 'q'.repeat(150), a: 'a'.repeat(800) }] })).status, 200);
  let r = await put({ faqs: [{ q: 'q'.repeat(151), a: 'a' }] });
  assert.equal(r.status, 400);
  assert.equal(r.body.fields.faqs, 'Keep each question under 150 characters.');
  r = await put({ faqs: [{ q: 'q', a: 'a'.repeat(801) }] });
  assert.equal(r.status, 400);
  assert.equal(r.body.fields.faqs, 'Keep each answer under 800 characters.');
});

test('FAQ: half-filled items, wrong types and control characters are rejected; newline allowed in answers only', async () => {
  await resetAll();
  for (const bad of [[{ q: 'only q', a: '' }], [{ q: '', a: 'only a' }], [{ q: 'q' }], ['str'], [null], 'nope', {}]) {
    const r = await put({ faqs: bad });
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.ok(r.body.fields.faqs, JSON.stringify(bad));
  }
  assert.equal((await put({ faqs: [{ q: 'line\nbreak', a: 'a' }] })).status, 400, 'newline in question');
  assert.equal((await put({ faqs: [{ q: 'q', a: 'a\tb' }] })).status, 400, 'tab in answer');
  assert.equal((await put({ faqs: [{ q: 'q', a: 'a\u0000b' }] })).status, 400, 'NUL in answer');
  assert.equal((await put({ faqs: [{ q: 'q', a: 'a\nb' }] })).status, 200, 'newline in answer');
});

test('FAQ: a fully blank item between real ones is dropped, not rejected', async () => {
  await resetAll();
  const r = await put({ faqs: [{ q: 'a', a: 'b' }, { q: '', a: '' }, { q: 'c', a: 'd' }] });
  assert.equal(r.status, 200);
  assert.equal(r.body.copy.faqs.length, 2);
});

test('rules: 12 accepted, 13 rejected; 300 chars accepted, 301 rejected; control chars and non-strings rejected', async () => {
  await resetAll();
  assert.equal((await put({ rules: Array.from({ length: 12 }, (_, i) => `r${i}`) })).status, 200);
  let r = await put({ rules: Array.from({ length: 13 }, (_, i) => `r${i}`) });
  assert.equal(r.status, 400);
  assert.equal(r.body.fields.rules, 'Add up to 12 house rules.');
  assert.equal((await put({ rules: ['r'.repeat(300)] })).status, 200);
  r = await put({ rules: ['r'.repeat(301)] });
  assert.equal(r.body.fields.rules, 'Keep each house rule under 300 characters.');
  for (const bad of [['a\nb'], ['a\tb'], [5], [null], 'str']) {
    const x = await put({ rules: bad });
    assert.equal(x.status, 400, JSON.stringify(bad));
  }
});

test('text: 300 chars accepted, 301 rejected; bad keys, non-string values, arrays and control chars rejected', async () => {
  await resetAll();
  assert.equal((await put({ text: { 'hero.title': 'x'.repeat(300) } })).status, 200);
  let r = await put({ text: { 'hero.title': 'x'.repeat(301) } });
  assert.equal(r.status, 400);
  assert.equal(r.body.fields.text, 'Keep the text for hero.title under 300 characters.');
  for (const key of ['nodot', 'Hero.title', 'hero.', '.title', 'hero.ti-tle', '__proto__.x', 'a.b.c', "x'.y"]) {
    const x = await put({ text: { [key]: 'v' } });
    assert.equal(x.status, 400, key);
    assert.match(x.body.fields.text, /not a valid text key/, key);
  }
  for (const v of [5, null, {}, ['a']]) {
    const x = await put({ text: { 'hero.title': v } });
    assert.equal(x.status, 400, JSON.stringify(v));
  }
  for (const bad of ['a\nb', 'a\tb', 'a\u0000b']) {
    assert.equal((await put({ text: { 'hero.title': bad } })).status, 400, JSON.stringify(bad));
  }
  assert.equal((await put({ text: ['a'] })).status, 400);
  assert.equal((await put({ text: 'str' })).status, 400);
});

test('text: more than 80 customised keys is rejected with a message, 80 is accepted', async () => {
  await resetAll();
  const mk = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`sec.k${String.fromCharCode(97 + (i % 26))}${Math.floor(i / 26)}`, 'v']));
  assert.equal((await put({ text: mk(80) })).status, 200);
  const r = await put({ text: { 'sec.extraKey': 'v' } });
  assert.equal(r.status, 400);
  assert.equal(r.body.fields.text, 'Customise up to 80 pieces of text.');
  // blanking stale keys together with the new one frees the room (what the editor does)
  const clear = Object.fromEntries(Object.keys(mk(80)).map((k) => [k, '']));
  assert.equal((await put({ text: { ...clear, 'sec.extraKey': 'v' } })).status, 200);
});

test('text: a rejected key in a batch applies none of the batch', async () => {
  await resetAll();
  const r = await put({ text: { 'hero.title': 'good', 'bad key': 'x' } });
  assert.equal(r.status, 400);
  assert.equal((await get()).copy.text, undefined);
});

test('copy: bad JSON returns 400 with a message; oversized body returns 413', async () => {
  const res = await fetch(`${srv.base}/api/admin/content/copy`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${srv.token}`, 'content-type': 'application/json' },
    body: '{"faqs": ',
  });
  assert.equal(res.status, 400);
  const j = await res.json().catch(() => null);
  assert.ok(j?.error, 'JSON error body with a message');
  const big = await put({ faqs: faq(1), text: { 'hero.title': 'x'.repeat(150 * 1024) } });
  assert.equal(big.status, 413);
  assert.equal(big.body.error, 'The request is too large.');
});

test('copy: wrong content type (text/plain) leaves things unchanged and does not 500', async () => {
  await resetAll();
  const res = await fetch(`${srv.base}/api/admin/content/copy`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${srv.token}`, 'content-type': 'text/plain' },
    body: JSON.stringify({ rules: ['x'] }),
  });
  assert.ok(res.status < 500, `got ${res.status}`);
  assert.equal((await get()).copy.rules, undefined);
});
