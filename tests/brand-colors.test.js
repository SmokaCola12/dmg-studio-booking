import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../frontend/src/lib/api.js';

// brandColors() in frontend/src/lib/api.js is private, so it is exercised through api.site() with a stubbed fetch.
// Pure logic, no network, no browser.

async function viaApi(payload) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => payload });
  try {
    return await api.site();
  } finally {
    globalThis.fetch = realFetch;
  }
}

test('legacy gold and teal are remapped to the brand colors (case-insensitive, nested, arrays)', async () => {
  const out = await viaApi({
    rooms: [
      { id: 1, color: '#F2B33D' },
      { id: 2, color: '#4fc1b0' },
    ],
    booking: { roomColor: '#f2b33d', other: { color: '#4FC1B0' } },
  });
  assert.equal(out.rooms[0].color, '#f5a524');
  assert.equal(out.rooms[1].color, '#a9a49b');
  assert.equal(out.booking.roomColor, '#f5a524');
  assert.equal(out.booking.other.color, '#a9a49b');
});

test('custom colors, other keys and non-string values pass through unchanged', async () => {
  const payload = {
    rooms: [{ color: '#123456' }, { color: null }, { color: 5 }],
    note: '#f2b33d',
    n: 3,
    flag: true,
    nothing: null,
  };
  const out = await viaApi(payload);
  assert.deepEqual(out, payload);
});

test('input is not mutated', async () => {
  const payload = { rooms: [{ color: '#f2b33d' }] };
  await viaApi(payload);
  assert.equal(payload.rooms[0].color, '#f2b33d');
});
