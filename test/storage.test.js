import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getPaths, migrateLegacy, readJson, writeJson } from '../src/store.js';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';
import { Tracker } from '../src/tracker.js';
import { FileCache } from '../src/cache.js';
import { JOBS } from './helpers.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jitcli-store-'));

test('paths: linux XDG, windows APPDATA, env overrides', () => {
  const linux = getPaths({ XDG_CONFIG_HOME: '/x/c', XDG_DATA_HOME: '/x/d', XDG_CACHE_HOME: '/x/k' }, 'linux', '/home/u');
  assert.equal(linux.configFile, path.join('/x/c', 'jitcli', 'config.json'));
  assert.equal(linux.dataFile, path.join('/x/d', 'jitcli', 'tracker.json'));
  const fallback = getPaths({}, 'linux', '/home/u');
  assert.equal(fallback.configDir, path.join('/home/u', '.config', 'jitcli'));
  const win = getPaths({ APPDATA: 'C:\\R', LOCALAPPDATA: 'C:\\L' }, 'win32', 'C:\\Users\\u');
  assert.ok(win.configDir.includes('JITCLI'));
  assert.ok(win.cacheDir.includes('cache'));
  assert.equal(getPaths({ JITCLI_CONFIG_DIR: '/o' }, 'linux', '/h').configDir, '/o');
});

test('writeJson/readJson roundtrip, missing and corrupt files', () => {
  const dir = tmp();
  const f = path.join(dir, 'a', 'b.json');
  assert.deepEqual(readJson(f, { x: 1 }), { x: 1 });
  writeJson(f, { y: 2 });
  assert.deepEqual(readJson(f, null), { y: 2 });
  fs.writeFileSync(f, '{broken');
  assert.deepEqual(readJson(f, { z: 3 }), { z: 3 });
  assert.ok(fs.existsSync(f + '.bak'));
});

test('normalizeConfig fixes invalid values and keeps unknown keys', () => {
  const c = normalizeConfig({ language: 'xx', cacheMinutes: -5, ascii: 1, extra: true });
  assert.equal(c.language, DEFAULT_CONFIG.language);
  assert.equal(c.cacheMinutes, DEFAULT_CONFIG.cacheMinutes);
  assert.equal(c.ascii, true);
  assert.equal(c.extra, true);
});

test('tracker: add, move through pipeline, persist, remove', () => {
  const file = path.join(tmp(), 't.json');
  const t = new Tracker(file);
  t.add(JOBS[0]);
  assert.equal(t.add(JOBS[0]).status, 'saved'); // idempotent
  assert.equal(t.move(JOBS[0].id, 1).status, 'applied');
  assert.equal(t.move(JOBS[0].id, 1).status, 'interview');
  assert.equal(t.move(JOBS[0].id, -5).status, 'saved'); // clamped
  assert.equal(t.setStatus(JOBS[0].id, 'bogus'), null);
  t.add(JOBS[1], 'offer');
  const again = new Tracker(file); // reload from disk
  assert.equal(again.counts().all, 2);
  assert.deepEqual(again.list().map((i) => i.status), ['saved', 'offer']);
  assert.equal(again.remove(JOBS[0].id), true);
  assert.equal(new Tracker(file).counts().all, 1);
});

test('file cache respects ttl', () => {
  let now = 1000;
  const cache = new FileCache(tmp(), { now: () => now });
  cache.set('k', [1, 2]);
  assert.deepEqual(cache.get('k', 500).value, [1, 2]);
  now = 5000;
  assert.equal(cache.get('k', 500), null);
  assert.deepEqual(cache.get('k', Infinity).value, [1, 2]);
});

test('migrateLegacy moves old jobinterminal folders to jitcli and never overwrites', () => {
  const base = tmp();
  const env = { XDG_CONFIG_HOME: path.join(base, 'c'), XDG_DATA_HOME: path.join(base, 'd'), XDG_CACHE_HOME: path.join(base, 'k') };
  fs.mkdirSync(path.join(env.XDG_DATA_HOME, 'jobinterminal'), { recursive: true });
  fs.writeFileSync(path.join(env.XDG_DATA_HOME, 'jobinterminal', 'tracker.json'), '[]');
  fs.mkdirSync(path.join(env.XDG_CONFIG_HOME, 'jobinterminal'), { recursive: true });
  fs.mkdirSync(path.join(env.XDG_CONFIG_HOME, 'jitcli'), { recursive: true });
  const moved = migrateLegacy(env, 'linux', '/h');
  assert.equal(moved.length, 1);
  assert.ok(fs.existsSync(path.join(env.XDG_DATA_HOME, 'jitcli', 'tracker.json')));
  assert.ok(fs.existsSync(path.join(env.XDG_CONFIG_HOME, 'jobinterminal')));
});
