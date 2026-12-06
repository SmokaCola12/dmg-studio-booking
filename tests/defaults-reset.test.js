// The one-time move of the old saved cancel cutoff (24) and lead time (1) to the new defaults (48 and 0).
// Each case runs db.js in its own Node process against a throwaway database file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'backend');
const dbModule = pathToFileURL(path.join(backend, 'db.js')).href;

function run(dbPath, code) {
  return execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: backend,
    env: { ...process.env, DB_PATH: dbPath },
    encoding: 'utf8',
  }).trim();
}

const read = `const m = await import(${JSON.stringify(dbModule)}); const s = m.getSettings(); console.log(s.cancel_cutoff_hours + ',' + s.lead_time_hours);`;

// Make a database that looks like one saved before this change: first start creates the tables, then set old values and drop the marker.
function oldStyleDb(dir, cutoff, lead) {
  const dbPath = path.join(dir, 'studio.db');
  run(dbPath, `await import(${JSON.stringify(dbModule)});`);
  run(
    dbPath,
    `const { default: D } = await import('better-sqlite3'); const x = new D(process.env.DB_PATH);
     x.prepare('UPDATE settings SET value = ? WHERE key = ?').run('${cutoff}', 'cancel_cutoff_hours');
     x.prepare('UPDATE settings SET value = ? WHERE key = ?').run('${lead}', 'lead_time_hours');
     x.prepare('DELETE FROM settings WHERE key = ?').run('defaults_reset_48h_lead0'); x.close();`,
  );
  return dbPath;
}

test('the old 24-hour cutoff and 1-hour lead time move to 48 and 0 once', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'dmg-reset-'));
  try {
    const dbPath = oldStyleDb(dir, 24, 1);
    assert.equal(run(dbPath, read), '48,0');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a value the owner chose on purpose is left alone', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'dmg-reset-'));
  try {
    const dbPath = oldStyleDb(dir, 72, 2);
    assert.equal(run(dbPath, read), '72,2');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('it does not run again: a later admin change survives a restart', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'dmg-reset-'));
  try {
    const dbPath = oldStyleDb(dir, 24, 1);
    run(dbPath, read); // first start does the move
    run(dbPath, `const m = await import(${JSON.stringify(dbModule)}); m.saveSettings({ cancel_cutoff_hours: 24, lead_time_hours: 1 });`);
    assert.equal(run(dbPath, read), '24,1');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
