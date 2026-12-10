import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from '../src/main.js';
import { Tracker } from '../src/tracker.js';
import { JOBS } from './helpers.js';

const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'jitcli.js');

test('parseArgs understands the documented flags', () => {
  const a = parseArgs(['--lang', 'pt-BR', '--accent', 'magenta', '--ascii', '--no-color', '--export', 'csv', '--out', 'x.csv']);
  assert.deepEqual(a.overrides, { language: 'pt-BR', accent: 'magenta', ascii: true });
  assert.equal(a.noColor, true);
  assert.equal(a.export, 'csv');
  assert.equal(a.out, 'x.csv');
  assert.equal(parseArgs(['--wat']).unknown, '--wat');
});

test('jitcli --export prints the tracker as CSV / JSON and --out writes a file (no TTY needed)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jitcli-cli-'));
  const env = { ...process.env, JITCLI_DATA_DIR: dir, JITCLI_CONFIG_DIR: dir, JITCLI_CACHE_DIR: dir };
  const t = new Tracker(path.join(dir, 'tracker.json'));
  t.add(JOBS[0]);
  t.setNote(JOBS[0].id, 'hi');

  const csv = spawnSync('node', [bin, '--export', 'csv'], { env, encoding: 'utf8' });
  assert.equal(csv.status, 0);
  assert.match(csv.stdout, /^status,title,company/);
  assert.match(csv.stdout, /saved,Senior Rust Engineer,Acme Corp/);

  const json = spawnSync('node', [bin, '--export', 'json'], { env, encoding: 'utf8' });
  assert.equal(JSON.parse(json.stdout)[0].notes, 'hi');

  const file = path.join(dir, 'out.csv');
  const out = spawnSync('node', [bin, '--export', 'csv', '--out', file], { env, encoding: 'utf8' });
  assert.equal(out.status, 0);
  assert.ok(fs.readFileSync(file, 'utf8').includes('Senior Rust Engineer'));

  const bad = spawnSync('node', [bin, '--export', 'xml'], { env, encoding: 'utf8' });
  assert.equal(bad.status, 2);
});
