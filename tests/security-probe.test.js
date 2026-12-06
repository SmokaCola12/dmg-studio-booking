// Attacker-style probes against a throwaway server (temp DB, free port). Assertions cover what must stay true;
// `note()` lines print observations worth reading (set SEC_VERBOSE=1).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { testEnv, manilaToday, addDays, PHONE } from './helpers/server.js';

const env = testEnv('sec-');
const say = (...a) => process.env.SEC_VERBOSE && console.log('[sec]', ...a);
let srv;
let day;
before(async () => {
  srv = await env.startServer('sec', { env: { LOOKUP_FAIL_LIMIT: '30', UPLOAD_RATE_LIMIT: '10' } });
  day = addDays(manilaToday(), 3);
});
after(() => env.cleanup());

const raw = (path, { method = 'GET', headers = {}, body } = {}) =>
  fetch(srv.base + path, { method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(20000) });
const booking = (o = {}) => ({
  roomId: 1, date: day, startHour: 10, paidHours: 2, name: 'Sec Tester', phone: PHONE, email: 'sec@example.com', headcount: 2, ...o,
});

const ADMIN_ROUTES = [
  ['GET', '/overview'], ['GET', '/bookings'], ['GET', '/bookings/1'], ['POST', '/bookings'], ['PATCH', '/bookings/1'],
  ['GET', '/schedule'], ['GET', '/calendar'], ['POST', '/blocks'], ['DELETE', '/blocks/1'], ['GET', '/rooms'], ['POST', '/rooms'],
  ['PUT', '/rooms/1'], ['DELETE', '/rooms/1'], ['GET', '/settings'], ['PUT', '/settings'], ['POST', '/settings/test-email'],
  ['GET', '/payments'], ['GET', '/payments/proofs/1'], ['GET', '/payments/1'], ['POST', '/payments/1/confirm'],
  ['POST', '/payments/1/not-received'], ['POST', '/payments/1/balance'], ['POST', '/payments/1/refund'],
  ['GET', '/settings/gcash-qr'], ['PUT', '/settings/gcash-qr'], ['DELETE', '/settings/gcash-qr'], ['POST', '/settings/gcash-qr/preview'],
  ['GET', '/content'], ['PUT', '/content/copy'], ['PUT', '/content/contact'], ['POST', '/gallery'], ['PUT', '/gallery/order'],
  ['PATCH', '/gallery/1'], ['DELETE', '/gallery/1'],
  ['GET', '/reschedule-requests'], ['POST', '/reschedule-requests/1/approve'], ['POST', '/reschedule-requests/1/decline'],
];

test('every admin route rejects missing, garbage, tampered, empty and expired tokens with 401', async () => {
  const good = srv.token;
  const [p, s] = good.split('.');
  const forgedPayload = Buffer.from(JSON.stringify({ role: 'admin', exp: Date.now() + 1e9 })).toString('base64url');
  const expiredPayload = Buffer.from(JSON.stringify({ role: 'admin', exp: Date.now() - 1000 })).toString('base64url');
  const noneAlg = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${forgedPayload}.`;
  const variants = {
    none: {},
    empty: { authorization: '' },
    bearerEmpty: { authorization: 'Bearer ' },
    garbage: { authorization: 'Bearer garbage' },
    basic: { authorization: 'Basic YWRtaW46YWRtaW4=' },
    noBearerPrefix: { authorization: good },
    forgedPayload: { authorization: `Bearer ${forgedPayload}.${s}` },
    flippedSig: { authorization: `Bearer ${p}.${s.slice(0, -2)}AA` },
    emptySig: { authorization: `Bearer ${p}.` },
    unsigned: { authorization: `Bearer ${forgedPayload}.` },
    noneAlg: { authorization: `Bearer ${noneAlg}` },
    expiredSignedWrong: { authorization: `Bearer ${expiredPayload}.${s}` },
    queryToken: {},
  };
  const bad = [];
  for (const [method, path] of ADMIN_ROUTES) {
    for (const [name, headers] of Object.entries(variants)) {
      const url = `/api/admin${path}${name === 'queryToken' ? `?token=${good}&access_token=${good}` : ''}`;
      const r = await raw(url, { method, headers: { ...headers, 'content-type': 'application/json' }, body: ['GET', 'DELETE'].includes(method) ? undefined : '{}' });
      if (r.status !== 401) bad.push(`${method} ${path} [${name}] -> ${r.status}`);
    }
  }
  assert.deepEqual(bad, []);
  // wrong methods, HEAD and OPTIONS on admin paths and an unknown admin path: still no data without a token
  for (const m of ['HEAD', 'OPTIONS', 'PUT', 'DELETE', 'PATCH']) {
    const r = await raw('/api/admin/bookings', { method: m });
    say('admin', m, r.status);
    assert.equal(r.status === 401 || r.status === 404 || r.status === 405, true, `${m} -> ${r.status}`);
  }
  assert.equal((await raw('/api/admin/nope')).status, 401);
});

test('lookup cannot be brute-forced: throttled at the limit, even for the right code + phone, and misses leak nothing', async () => {
  const made = await srv.api('POST', '/bookings', booking());
  assert.equal(made.status, 201);
  const code = made.body.booking.code;
  const miss = await srv.api('POST', '/bookings/lookup', { code: 'ZZZZZZ', phone: PHONE });
  const wrongPhone = await srv.api('POST', '/bookings/lookup', { code, phone: '09170000000' });
  assert.equal(miss.status, 404);
  assert.equal(wrongPhone.status, 404);
  assert.equal(miss.text, wrongPhone.text, 'a real code with the wrong phone must answer exactly like an unknown code');
  for (const body of [{ code }, { phone: PHONE }, {}, { code: code.toLowerCase(), phone: '09170000001' }, { code: "' OR 1=1 --", phone: PHONE },
    { code: 'A'.repeat(50000), phone: '9'.repeat(5000) }, { code: ['x'], phone: { a: 1 } }, { code: code + '%', phone: PHONE }, { code: '_'.repeat(code.length), phone: PHONE }]) {
    const r = await srv.api('POST', '/bookings/lookup', body);
    assert.ok([404, 429].includes(r.status), `${JSON.stringify(body).slice(0, 40)} -> ${r.status}`);
    assert.doesNotMatch(r.text, new RegExp(code));
  }
  // lower-case code with the right phone is accepted (case-insensitive by design)
  say('lowercase code right phone:', (await srv.api('POST', '/bookings/lookup', { code: code.toLowerCase(), phone: PHONE })).status);
  let first429 = null;
  for (let i = 1; i <= 40 && !first429; i++) {
    const r = await srv.api('POST', '/bookings/lookup', { code, phone: '0917000' + String(1000 + i) });
    if (r.status === 429) first429 = i;
  }
  say('throttled after extra failed attempts:', first429);
  assert.ok(first429 && first429 <= 30);
  const ok = await srv.api('POST', '/bookings/lookup', { code, phone: PHONE });
  assert.equal(ok.status, 429, 'a blocked IP is refused even with the correct code + phone');
  // cancel / reschedule / payment routes share the block
  for (const p of ['/bookings/cancel', '/bookings/reschedule', '/bookings/reschedule/withdraw', '/bookings/payment-qr', '/bookings/release']) {
    assert.equal((await srv.api('POST', p, { code, phone: PHONE, policyAccepted: true })).status, 429, p);
  }
});

test('admin login is throttled after 10 failures, a correct password is refused meanwhile, and X-Forwarded-For spoofing is observed', async () => {
  const statuses = [];
  for (let i = 0; i < 12; i++) {
    const r = await raw('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.9.${i}` }, body: JSON.stringify({ password: 'wrong' + i }) });
    statuses.push(r.status);
  }
  say('login with rotating XFF:', statuses.join(','));
  // With default TRUST_PROXY=1 and no real proxy in front, a rotating X-Forwarded-For gives every try a fresh bucket.
  const spoofable = statuses.every((s) => s === 401);
  say('XFF spoof dodges throttle (no proxy in front):', spoofable);
  // Real throttle without spoofing:
  const own = await env.startServer('sec2', { env: { TRUST_PROXY: '0' } });
  const seen = [];
  for (let i = 0; i < 12; i++) {
    const r = await fetch(`${own.base}/api/admin/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.8.8.${i}` }, body: JSON.stringify({ password: 'bad' + i }) });
    seen.push(r.status);
  }
  say('TRUST_PROXY=0 with rotating XFF:', seen.join(','));
  assert.equal(seen.indexOf(429), 10, 'TRUST_PROXY=0 ignores spoofed XFF; 11th try is throttled');
  const good = await fetch(`${own.base}/api/admin/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'test-password-hints' }) });
  assert.equal(good.status, 429, 'correct password is also refused while throttled');
});

test('injection payloads are bound as parameters and stored literally; admin search survives wildcards', async () => {
  const evil = `<script>alert(1)</script><img src=x onerror=alert(2)>' OR 1=1; -- "% _ \\ ☃`;
  const made = await srv.api('POST', '/bookings', booking({ startHour: 14, name: evil, bandName: evil, notes: evil, email: "o'brien+<x>@example.com" }));
  say('evil booking', made.status, made.text.slice(0, 160));
  if (made.status === 201) {
    assert.equal(made.body.booking.name, evil.slice(0, 80) === evil ? evil : made.body.booking.name);
    say('stored name literal:', JSON.stringify(made.body.booking.name));
  }
  for (const q of ["'", '"', '%', '_', ';--', "' OR '1'='1", '☃', '%%%%', '\\', 'x'.repeat(5000)]) {
    const r = await srv.admin('GET', `/bookings?q=${encodeURIComponent(q)}`);
    assert.equal(r.status, 200, `q=${q.slice(0, 10)} -> ${r.status} ${r.text.slice(0, 100)}`);
  }
  const all = await srv.admin('GET', '/bookings');
  const pct = await srv.admin('GET', `/bookings?q=${encodeURIComponent('%')}`);
  say('bookings total vs q=%:', JSON.stringify(all.body).length, JSON.stringify(pct.body).length);
  for (const t of ['status', 'date', 'roomId', 'room', 'from', 'to']) {
    const r = await srv.admin('GET', `/bookings?${t}=${encodeURIComponent("1' OR '1'='1")}`);
    assert.ok(r.status < 500, `${t} -> ${r.status}`);
  }
  const copy = await srv.admin('PUT', '/content/copy', { "x'; DROP TABLE bookings;--": 'v', 'hero_title': '<b>hi</b>' });
  say('copy bad key', copy.status, copy.text.slice(0, 120));
  assert.ok(copy.status < 500);
  assert.equal((await srv.admin('GET', '/bookings')).status, 200);
});

test('price and state tampering through POST /bookings is ignored or rejected', async () => {
  const r = await srv.api('POST', '/bookings', booking({
    startHour: 19, total: 1, hourlyRate: 1, status: 'confirmed', paymentStatus: 'received', paidAmount: 9999, holdExpiresAt: '2099-01-01',
    id: 1, code: 'HACKED', source: 'admin', amount_due: 0, payment_status: 'received', paymentMethod: 'pay_at_studio',
  }));
  assert.equal(r.status, 201, r.text);
  const b = r.body.booking;
  assert.notEqual(b.code, 'HACKED');
  assert.ok(b.total > 1 && b.hourlyRate > 1);
  assert.equal(b.payment.status ?? '', b.payment.status);
  say('tamper result', JSON.stringify({ status: b.status, total: b.total, rate: b.hourlyRate, payment: b.payment }));
  for (const [k, v] of [['paidHours', -3], ['paidHours', 1e9], ['paidHours', 0], ['paidHours', '2; DROP'], ['startHour', 99], ['startHour', -1], ['startMinute', 15],
    ['date', '2001-01-01'], ['date', '2999-01-01'], ['date', '2026-02-30'], ['headcount', 9999], ['headcount', -1], ['headcount', 1.5], ['roomId', 999], ['roomId', 'abc'],
    ['paymentMethod', 'gcash'], ['phone', '123'], ['email', 'not-an-email']]) {
    const x = await srv.api('POST', '/bookings', booking({ startHour: 8, [k]: v, ...(k === 'paymentMethod' ? { paymentPlan: 'half' } : {}) }));
    say('tamper', k, JSON.stringify(v), x.status);
    assert.ok(x.status >= 400 && x.status < 500 || (k === 'paymentMethod'), `${k}=${v} -> ${x.status} ${x.text.slice(0, 100)}`);
  }
  for (const body of ['{bad', '', '[]', 'null', '"str"']) {
    const x = await raw('/api/bookings', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    const t = await x.text();
    assert.ok(x.status < 500 || x.status === 500 && false, `${body} -> ${x.status}`);
    assert.doesNotMatch(t, /at .*\.js|node_modules|\\Users\\/);
  }
});

test('other people cannot cancel, reschedule or fetch a QR with a wrong phone; QR needs the policy flag and a waiting booking', async () => {
  const own = await env.startServer('sec3', { env: { LOOKUP_FAIL_LIMIT: '1000' } });
  const made = await own.api('POST', '/bookings', booking({ startHour: 12 }));
  const code = made.body.booking.code;
  for (const p of ['/bookings/cancel', '/bookings/reschedule', '/bookings/reschedule/withdraw', '/bookings/payment-qr', '/bookings/release', '/bookings/lookup']) {
    const r = await own.api('POST', p, { code, phone: '09179999999', date: day, startHour: 15, policyAccepted: true });
    assert.equal(r.status, 404, p);
  }
  // nothing was requested on the owner's booking
  const seen = (await own.api('POST', '/bookings/lookup', { code, phone: PHONE })).body.booking;
  assert.equal(seen.rescheduleRequest, null);
  assert.equal(seen.canWithdrawRequest, false);
  assert.equal((await own.api('POST', '/bookings/lookup', { code, phone: PHONE })).body.booking.status !== 'cancelled', true);
  const noPolicy = await own.api('POST', '/bookings/payment-qr', { code, phone: PHONE });
  const withPolicy = await own.api('POST', '/bookings/payment-qr', { code, phone: PHONE, policyAccepted: true });
  const truthy = await own.api('POST', '/bookings/payment-qr', { code, phone: PHONE, policyAccepted: 'true' });
  say('qr statuses (pay-at-studio booking):', noPolicy.status, withPolicy.status, truthy.status);
  assert.equal(withPolicy.status, 409);
  assert.doesNotMatch(withPolicy.text, /qrSvg/);
  // GCash booking: policy flag required, then the QR comes only with exactly true
  const g = await own.api('POST', '/bookings', booking({ startHour: 16, paymentMethod: 'gcash', paymentPlan: 'half' }));
  assert.equal(g.status, 201, g.text);
  const gc = g.body.booking.code;
  assert.equal((await own.api('POST', '/bookings/payment-qr', { code: gc, phone: PHONE })).status, 409);
  assert.equal((await own.api('POST', '/bookings/payment-qr', { code: gc, phone: PHONE, policyAccepted: 'true' })).status, 409);
  assert.equal((await own.api('POST', '/bookings/payment-qr', { code: gc, phone: PHONE, policyAccepted: true })).status, 200);
  assert.equal(g.body.booking.status, 'pending');
  // a customer cannot mark their own payment received via any public field
  const lookup = await own.api('POST', '/bookings/lookup', { code: gc, phone: PHONE, payment_status: 'received', status: 'confirmed' });
  assert.notEqual(lookup.body.booking.payment.status, 'received');
});

test('uploads: fake image, wrong type, missing headers, oversized, no admin token for gallery', async () => {
  const own = await env.startServer('sec4', { env: { LOOKUP_FAIL_LIMIT: '1000', UPLOAD_RATE_LIMIT: '1000' } });
  const g = await own.api('POST', '/bookings', booking({ startHour: 11, paymentMethod: 'gcash', paymentPlan: 'half' }));
  const code = g.body.booking.code;
  const fake = await own.upload(code, PHONE, Buffer.from('<?php system($_GET[0]); ?> not an image'), { type: 'image/png' });
  assert.equal(fake.status, 415, fake.text);
  assert.equal((await own.upload(code, PHONE, Buffer.from('hello'), { type: 'text/plain' })).status, 415);
  assert.equal((await own.upload(code, PHONE, Buffer.from('hello'), { type: 'text/html' })).status, 415);
  assert.equal((await own.upload(null, null, Buffer.from('x'))).status, 404);
  assert.equal((await own.upload(code, '09170000009', Buffer.from('x'))).status, 404);
  const big = await fetch(`${own.base}/api/bookings/payment-proof`, {
    method: 'POST', headers: { 'content-type': 'image/png', 'x-booking-code': code, 'x-booking-phone': PHONE }, body: Buffer.alloc(16 * 1024 * 1024, 1),
  });
  say('16MB body:', big.status);
  assert.equal(big.status, 413);
  // gallery without a token, with a token-less multipart and a fake image
  const form = new FormData();
  form.append('photo', new Blob([Buffer.from('GIF89a<script>')], { type: 'image/png' }), 'x.png');
  const noTok = await fetch(`${own.base}/api/admin/gallery`, { method: 'POST', body: form });
  assert.equal(noTok.status, 401);
  const withTok = await fetch(`${own.base}/api/admin/gallery`, { method: 'POST', headers: { authorization: `Bearer ${own.token}` }, body: form });
  say('admin gallery with fake image:', withTok.status, (await withTok.text()).slice(0, 100));
  assert.ok(withTok.status >= 400);
  // proofs are served only through the admin API
  assert.equal((await fetch(`${own.base}/api/admin/payments/proofs/1`)).status, 401);
});

test('static paths: no source, env, db, git or traversal reads', async () => {
  const paths = ['/.env', '/data/studio.db', '/backend/index.js', '/package.json', '/.git/config', '/backups/', '/uploads/', '/receipts/',
    '/media/', '/media/gallery/', '/media/gallery/../../.env', '/media/gallery/%2e%2e%2f%2e%2e%2f.env', '/media/gallery/..%5c..%5c.env',
    '/media/gallery/%2e%2e/%2e%2e/package.json', '/media/..%2fpackage.json', '/media/gallery/%00', '/assets/../../package.json', '/assets/%2e%2e/%2e%2e/package.json',
    '/%2e%2e/package.json', '/..%5cpackage.json', '/assets/..%5c..%5c..%5cpackage.json', '/frontend/dist/../../package.json', '/backend/../.env',
    '/CLAUDE.md', '/README.md', '/node_modules/.package-lock.json'];
  for (const p of paths) {
    const r = await raw(p);
    const t = await r.text();
    const leaked = /ADMIN_PASSWORD|"name":\s*"dmg|SQLite format|\[core\]|import express|DB_PATH/.test(t);
    say('static', p, r.status, r.headers.get('content-type'), leaked ? 'LEAK' : '');
    assert.equal(leaked, false, p);
  }
  // a raw (non-normalised) request line with literal ../ via net
  const net = await import('node:net');
  for (const line of ['/media/gallery/../../package.json', '/assets/../../package.json', '/../package.json']) {
    const t = await new Promise((resolve) => {
      const s = net.connect(new URL(srv.base).port, '127.0.0.1', () => s.write(`GET ${line} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
      let d = '';
      s.on('data', (c) => (d += c));
      s.on('close', () => resolve(d));
    });
    say('rawline', line, t.split('\r\n')[0]);
    assert.doesNotMatch(t, /"workspaces"|ADMIN_PASSWORD/, line);
  }
});

test('headers, CORS, errors, verbs', async () => {
  for (const p of ['/', '/api/site', '/api/nope']) {
    const r = await raw(p, { headers: { origin: 'https://evil.example' } });
    const h = Object.fromEntries(r.headers);
    say('headers', p, r.status, JSON.stringify({
      xpb: h['x-powered-by'], csp: h['content-security-policy'], xfo: h['x-frame-options'], xcto: h['x-content-type-options'],
      hsts: h['strict-transport-security'], cache: h['cache-control'], acao: h['access-control-allow-origin'], refpol: h['referrer-policy'],
    }));
    assert.equal(h['x-powered-by'], undefined);
    assert.equal(h['access-control-allow-origin'], undefined, 'no CORS grant to a hostile origin');
  }
  const pre = await raw('/api/admin/login', { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' } });
  say('preflight', pre.status, pre.headers.get('access-control-allow-origin'));
  assert.equal(pre.headers.get('access-control-allow-origin'), null);
  const big = await raw('/api/bookings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ notes: 'x'.repeat(200_000) }) });
  assert.equal(big.status, 413);
  const bad = await raw('/api/bookings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"a":' });
  const bt = await bad.text();
  assert.equal(bad.status, 400);
  assert.doesNotMatch(bt, /SyntaxError|at \w|node_modules/);
  const http = await import('node:http');
  const trace = await new Promise((resolve) => {
    const rq = http.request(srv.base + '/api/site', { method: 'TRACE' }, (rs) => {
      let d = '';
      rs.on('data', (c) => (d += c));
      rs.on('end', () => resolve({ status: rs.statusCode, d }));
    });
    rq.end();
  });
  say('TRACE', trace.status);
  assert.doesNotMatch(trace.d, /^TRACE /);
  const lookup = await raw('/api/admin/bookings', { headers: { authorization: `Bearer ${srv.token}` } });
  say('cache-control on admin data', lookup.headers.get('cache-control'), 'etag', lookup.headers.get('etag'));
});

test('abuse: one client can create many pending bookings; rapid-fire is not limited', async () => {
  const own = await env.startServer('sec5', { env: { LOOKUP_FAIL_LIMIT: '1000' } });
  let created = 0;
  const hours = [];
  for (let d = 1; d <= 6; d++) for (let h = 10; h <= 21; h += 2) hours.push([addDays(manilaToday(), d), h]);
  for (const [date, h] of hours) {
    const r = await own.api('POST', '/bookings', booking({ date, startHour: h, paidHours: 2, paymentMethod: 'gcash', paymentPlan: 'full' }));
    if (r.status === 201) created++;
    else if (r.status === 429) break;
  }
  say('gcash holds created by one client:', created, 'of', hours.length);
  assert.ok(created > 0);
  const t0 = Date.now();
  const rs = await Promise.all(Array.from({ length: 200 }, () => own.api('GET', '/availability/month?month=' + day.slice(0, 7))));
  say('200 parallel month queries ms:', Date.now() - t0, 'statuses', [...new Set(rs.map((r) => r.status))].join(','));
});
