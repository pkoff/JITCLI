import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeApp, tick, JOBS, NOW } from './helpers.js';
import { parseWhen, formatWhen, shortWhen, distance } from '../src/util/text.js';
import { toCsv, toJson, COLUMNS } from '../src/export.js';
import { Tracker } from '../src/tracker.js';
import { parseStacks, stackRegex, rankByStacks } from '../src/stacks.js';
import { normalizeConfig } from '../src/config.js';
import { SearchService, dedupeJobs } from '../src/search.js';
import { FileCache } from '../src/cache.js';
import { ConfigError } from '../src/providers/util.js';
import arbeitnow, { normalize as normArbeitnow } from '../src/providers/arbeitnow.js';
import remoteok, { normalize as normRemoteok } from '../src/providers/remoteok.js';
import adzuna, { normalize as normAdzuna, buildUrl } from '../src/providers/adzuna.js';

const loaded = async (opts) => {
  const app = makeApp(opts);
  await app.runSearch();
  await tick();
  return app;
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jitcli-feat-'));

// ---- dates -----------------------------------------------------------------

test('parseWhen: ISO and DD/MM forms, clearing, invalid dates', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  const a = parseWhen('2026-12-10 14:30', now);
  assert.equal(a.ok, true);
  assert.equal(formatWhen(a.value), '2026-12-10 14:30');
  assert.equal(formatWhen(parseWhen('10/12 09:15', now).value), '2026-12-10 09:15');
  assert.equal(formatWhen(parseWhen('10/12/2027', now).value), '2027-12-10 09:00'); // default time 09:00
  assert.deepEqual(parseWhen('   ', now), { ok: true, value: null });
  for (const bad of ['tomorrow', '2026-13-01', '2026-02-30', '2026-12-10 25:00', '31/02']) assert.equal(parseWhen(bad, now).ok, false, bad);
  assert.equal(shortWhen(a.value), '12-10 14:30');
});

test('distance gives a compact future/past span', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  assert.deepEqual(distance('2026-12-05T12:00:00Z', now), { past: false, text: '3d' });
  assert.deepEqual(distance('2026-12-02T09:00:00Z', now), { past: true, text: '3h' });
  assert.equal(distance('nope', now), null);
});

// ---- tracker: notes, interviews, export ------------------------------------

test('tracker: note, interview date (auto status), ordering and next interview', () => {
  const t = new Tracker(path.join(tmp(), 't.json'), { now: () => NOW });
  t.add(JOBS[0]);
  t.add(JOBS[1]);
  t.add(JOBS[2]);
  assert.equal(t.setNote(JOBS[0].id, 'call Ana').notes, 'call Ana');
  assert.equal(t.setInterview(JOBS[0].id, '2026-12-20T10:00:00.000Z').status, 'interview');
  assert.equal(t.setInterview(JOBS[1].id, '2026-12-10T10:00:00.000Z').status, 'interview');
  assert.equal(t.setInterview(JOBS[2].id, '2026-11-01T10:00:00.000Z').status, 'interview'); // in the past
  assert.deepEqual(t.list().map((i) => i.id), [JOBS[2].id, JOBS[1].id, JOBS[0].id]); // by date
  assert.equal(t.nextInterview(NOW).id, JOBS[1].id);
  assert.equal(t.setInterview(JOBS[1].id, null).interviewAt, null);
  assert.equal(t.nextInterview(NOW).id, JOBS[0].id);
  assert.equal(new Tracker(t.file).get(JOBS[0].id).notes, 'call Ana'); // persisted
});

test('export: CSV quoting, formula guard, JSON', () => {
  const t = new Tracker(path.join(tmp(), 't.json'), { now: () => NOW });
  t.add({ ...JOBS[0], title: '=HYPERLINK("x")', company: 'Acme, Inc.' });
  t.setNote(JOBS[0].id, 'line1\nline2 "quoted"');
  const csv = toCsv(t.list());
  const [head, ...rest] = csv.trim().split('\r\n');
  assert.equal(head, COLUMNS.join(','));
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.match(csv, /"Acme, Inc\."/);
  assert.match(csv, /"line1\nline2 ""quoted"""/);
  assert.ok(rest.length >= 1);
  const json = JSON.parse(toJson(t.list()));
  assert.equal(json[0].status, 'saved');
  assert.equal(json[0].notes, 'line1\nline2 "quoted"');
});

test('app: note and interview prompts (tracker + detail), invalid date keeps the prompt', async () => {
  const app = await loaded();
  app.press('s3'); // save, go to tracker
  app.press('n');
  assert.ok(app.prompt);
  assert.match(app.text().at(-1), /note: █/);
  app.press('call Ana\r');
  assert.equal(app.prompt, null);
  assert.equal(app.tracker.list()[0].notes, 'call Ana');
  assert.match(app.text().join('\n'), /note: call Ana/);

  app.press('i');
  app.press('nope\r');
  assert.ok(app.prompt, 'invalid date keeps the prompt open');
  assert.match(app.text().at(-1), /invalid date/);
  app.prompt.value = '';
  app.press('2026-12-10 14:00\r');
  assert.equal(app.prompt, null);
  const item = app.tracker.list()[0];
  assert.equal(item.status, 'interview');
  assert.equal(formatWhen(item.interviewAt), '2026-12-10 14:00');

  app.press('\r'); // detail shows interview + note
  const text = app.text().join('\n');
  assert.match(text, /interview: 2026-12-10 14:00 \(in \d+[dw]\)/);
  assert.match(text, /note: call Ana/);
  app.press('i');
  app.press('\x1b'); // esc cancels
  assert.equal(app.prompt, null);
  app.press('\x1b');
  app.press('x'); // reject from the tracker
  assert.equal(app.tracker.list()[0].status, 'rejected');
});

test('app: notes/interview from the detail view save an untracked job first', async () => {
  const app = await loaded();
  app.press('\r'); // detail of job 1
  assert.equal(app.tracker.counts().all, 0);
  app.press('n');
  assert.equal(app.tracker.counts().all, 1);
  app.press('hello\r');
  assert.equal(app.tracker.list()[0].notes, 'hello');
});

test('home shows the next interview', async () => {
  const app = makeApp({ cols: 100, rows: 30 });
  app.tracker.add(JOBS[0]);
  app.tracker.setInterview(JOBS[0].id, new Date(NOW + 3 * 86400_000).toISOString());
  assert.match(app.text().join('\n'), /next interview: Senior Rust Engineer · Acme Corp · in 3d/);
});

// ---- stacks ----------------------------------------------------------------

test('parseStacks and word-boundary matching (c++, c#, .net, node.js)', () => {
  assert.deepEqual(parseStacks(' Rust, React ;go,, rust '), ['rust', 'react', 'go']);
  const m = (stack, text) => stackRegex(stack).test(text);
  assert.equal(m('go', 'We use Go, and more'), true);
  assert.equal(m('go', 'going places'), false);
  assert.equal(m('c', 'C++ developer'), false);
  assert.equal(m('c++', 'C++ developer'), true);
  assert.equal(m('c#', 'senior c# role'), true);
  assert.equal(m('.net', 'ASP .NET core'), true);
  assert.equal(m('node.js', 'Node.js backend'), true);
  assert.equal(m('machine learning', 'applied  machine learning'), true);
});

test('rankByStacks keeps matching jobs, best first, with the matched stacks', () => {
  const jobs = [
    { id: 'a', title: 'Frontend Dev', tags: ['react'], description: '', posted: '2026-11-01T00:00:00Z' },
    { id: 'b', title: 'Rust and Linux engineer', tags: ['rust', 'linux'], description: '', posted: '2026-10-01T00:00:00Z' },
    { id: 'c', title: 'Accountant', tags: [], description: 'spreadsheets' },
    { id: 'd', title: 'Ops', tags: [], description: '<p>some Linux admin</p>', posted: '2026-11-20T00:00:00Z' },
  ];
  const ranked = rankByStacks(jobs, ['rust', 'linux', 'react']);
  assert.deepEqual(ranked.map((j) => j.id), ['b', 'a', 'd']);
  assert.deepEqual(ranked[0].matches, ['rust', 'linux']);
  assert.equal(ranked[0].score, 3 + 2 + 3 + 2);
});

test('For you: searches the stacks, ranks and shows the matches column', async () => {
  const app = makeApp({ cols: 100, rows: 30, config: { stacks: ['rust', 'k8s'] } });
  app.press('\x06'); // ctrl+f on the launch screen
  await tick();
  await tick();
  assert.equal(app.search.mode, 'stacks');
  assert.deepEqual(app.search.jobs.map((j) => j.id), ['fake:1', 'fake:3']);
  const text = app.text().join('\n');
  assert.match(text, /For your stacks \(2\)/);
  assert.match(text, /rust · k8s/);
  app.press('f'); // also from the list
  await tick();
  assert.equal(app.search.jobs.length, 2);
  app.press('/k8s\r');
  await tick();
  await tick();
  assert.equal(app.search.mode, 'query');
});

test('For you without stacks sends you to the Stacks tab', async () => {
  const app = makeApp();
  app.press('\x06');
  assert.equal(app.tab, 'stacks');
  assert.match(app.text().at(-1), /add a stack first/);
});

test('stacks tab: add (comma separated), duplicates ignored, remove needs confirmation', async () => {
  const app = makeApp({ cols: 100, rows: 30 });
  app.press('\t'); // home tab -> browse
  await tick();
  await tick();
  app.press('2');
  assert.match(app.text().join('\n'), /no stacks yet/);
  app.press('a');
  app.press('Rust, Linux ,rust\r');
  assert.deepEqual(app.config.stacks, ['rust', 'linux']);
  assert.match(app.text().join('\n'), /Your stacks \(2\)/);
  app.press('d');
  assert.deepEqual(app.config.stacks, ['rust', 'linux']); // first press only asks
  app.press('d');
  assert.deepEqual(app.config.stacks, ['rust']); // cursor was on... the first item
  app.press('\r');
  await tick();
  assert.equal(app.search.mode, 'stacks');
});

// ---- config / sources / guide ----------------------------------------------

test('config: legacy "provider" is migrated; sources are validated; stacks cleaned', () => {
  assert.deepEqual(normalizeConfig({ provider: 'arbeitnow' }).sources, ['arbeitnow']);
  assert.deepEqual(normalizeConfig({ sources: ['nope'] }).sources, ['remotive']);
  assert.deepEqual(normalizeConfig({ sources: ['remoteok', 'remoteok', 'adzuna'] }).sources, ['remoteok', 'adzuna']);
  assert.deepEqual(normalizeConfig({ stacks: ['Rust', 'rust', ' Go '] }).stacks, ['rust', 'go']);
  assert.equal('provider' in normalizeConfig({ provider: 'x' }), false);
});

test('config tab: toggle sources (never the last one), Adzuna fields with validation, masked key', async () => {
  const app = makeApp({ cols: 100, rows: 40 });
  app.press('\t');
  await tick();
  await tick();
  app.press('4');
  const down = (n) => app.press('j'.repeat(n));
  down(4); // first source row: Remotive
  app.press('\r');
  assert.deepEqual(app.config.sources, ['remotive']); // refused: last one
  assert.match(app.text().at(-1), /keep at least one source/);
  down(1);
  app.press('\r'); // Arbeitnow on
  assert.deepEqual(app.config.sources, ['remotive', 'arbeitnow']);
  down(2); // Adzuna toggle
  app.press('\r');
  assert.ok(app.config.sources.includes('adzuna'));

  down(1); // app id
  app.press('\r');
  app.press('my-app-id\r');
  down(1); // app key (masked)
  app.press('\r');
  app.press('s3cr3t-key\r');
  assert.deepEqual(app.config.providers.adzuna, { appId: 'my-app-id', appKey: 's3cr3t-key' });
  const text = app.text().join('\n');
  assert.doesNotMatch(text, /s3cr3t-key/);
  assert.match(text, /••••••••••/);

  down(1); // country
  app.press('\r');
  app.press('brazil\r');
  assert.ok(app.prompt, 'invalid country keeps the prompt open');
  app.prompt.value = '';
  app.press('BR\r');
  assert.equal(app.config.providers.adzuna.country, 'br');
});

test('config: the Adzuna guide opens with t, scrolls, and o opens the sign-up page', async () => {
  const opened = [];
  const app = makeApp({ cols: 100, rows: 30, openUrl: async (u) => (opened.push(u), true) });
  app.press('\t');
  await tick();
  await tick();
  app.press('4');
  app.press('jjjjjjjj'); // an Adzuna row (source toggle)
  app.press('t');
  assert.equal(app.overlay.name, 'guide');
  const text = app.text().join('\n');
  assert.match(text, /Set up Adzuna \(free\)/);
  assert.match(text, /developer\.adzuna\.com/);
  app.press('o');
  await tick();
  assert.deepEqual(opened, ['https://developer.adzuna.com/']);
  app.press('\x1b');
  assert.equal(app.overlay, null);
  const pt = makeApp({ config: { language: 'pt-BR' }, cols: 100, rows: 30 });
  pt.press('\t');
  await tick();
  await tick();
  pt.press('4jjjjjjjjt');
  assert.match(pt.text().join('\n'), /Configurar a Adzuna/);
});

// ---- providers ---------------------------------------------------------------

test('arbeitnow: normalize + client-side query filter', async () => {
  const data = {
    data: [
      { slug: 'rust-dev-berlin', title: 'Rust Developer', company_name: 'Acme', location: 'Berlin', remote: false, url: 'https://www.arbeitnow.com/jobs/1', created_at: 1764676800, tags: ['Rust'], job_types: ['full time'], description: '<p>Systems</p>' },
      { slug: 'cook', title: 'Cook', company_name: 'Diner', location: 'Munich', remote: false, url: 'https://x/2', created_at: 1764676800, tags: [], job_types: [], description: '' },
      { title: 'no slug' },
    ],
  };
  const jobs = normArbeitnow(data);
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].id, 'arbeitnow:rust-dev-berlin');
  assert.equal(jobs[0].posted, '2025-12-02T12:00:00.000Z');
  assert.deepEqual(jobs[0].tags, ['Rust', 'full time']);
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => data });
  try {
    assert.deepEqual((await arbeitnow.search({ query: 'rust' })).map((j) => j.title), ['Rust Developer']);
    assert.equal((await arbeitnow.search({ query: '' })).length, 2);
  } finally {
    globalThis.fetch = orig;
  }
});

test('remoteok: skips the legal notice, absolute urls, salary range', async () => {
  const data = [
    { legal: 'terms…' },
    { id: '99', position: 'Backend Engineer', company: 'Globex', location: '', tags: ['go', 'api'], date: '2026-11-30T10:00:00+00:00', url: '/remote-jobs/99', salary_min: 100000, salary_max: 140000, description: 'Go and APIs' },
    { id: '100', position: 'Designer', company: 'Initech', tags: [], date: 'bad', url: 'https://remoteok.com/x', salary_min: 0, salary_max: 0, description: '' },
  ];
  const jobs = normRemoteok(data);
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].url, 'https://remoteok.com/remote-jobs/99');
  assert.equal(jobs[0].salary, '$100k–$140k');
  assert.equal(jobs[0].location, 'Remote');
  assert.equal(jobs[1].posted, null);
  assert.equal(jobs[1].salary, '');
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => data });
  try {
    assert.deepEqual((await remoteok.search({ query: 'go api' })).map((j) => j.id), ['remoteok:99']);
  } finally {
    globalThis.fetch = orig;
  }
});

test('adzuna: needs keys, builds the URL, normalizes results', async () => {
  await assert.rejects(adzuna.search({ query: 'x', config: {} }), ConfigError);
  await assert.rejects(adzuna.search({ query: 'x', config: { appId: 'a', appKey: 'b', country: 'brazil' } }), /2-letter/);
  const u = buildUrl({ appId: 'ID', appKey: 'KEY', country: 'br' }, 'rust dev');
  assert.equal(u.pathname, '/v1/api/jobs/br/search/1');
  assert.equal(u.searchParams.get('app_id'), 'ID');
  assert.equal(u.searchParams.get('what'), 'rust dev');
  const jobs = normAdzuna({
    results: [
      { id: '1', title: 'Rust <strong>Developer</strong>', description: 'snippet', created: '2026-11-30T10:00:00Z', redirect_url: 'https://www.adzuna.com/land/1', company: { display_name: 'Acme' }, location: { display_name: 'São Paulo' }, salary_min: 90000, salary_max: 120000, category: { label: 'IT Jobs' } },
      { title: 'no id' },
    ],
  });
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].title, 'Rust Developer');
  assert.equal(jobs[0].location, 'São Paulo');
  assert.equal(jobs[0].salary, '90k–120k');
  const orig = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url) => (seen.push(String(url)), { ok: true, json: async () => ({ results: [] }) });
  try {
    await adzuna.search({ query: 'go', config: { appId: 'ID', appKey: 'KEY', country: 'br' } });
    assert.match(seen[0], /^https:\/\/api\.adzuna\.com\/v1\/api\/jobs\/br\/search\/1\?/);
  } finally {
    globalThis.fetch = orig;
  }
});

// ---- multi-source search -------------------------------------------------------

test('searchMany: merges, de-duplicates, sorts newest first, reports partial failures', async () => {
  const svc = new SearchService({ cache: new FileCache(tmp(), { now: () => NOW }), now: () => NOW });
  const mk = (id, title, company, posted) => ({ id, title, company, posted });
  const a = { id: 'a', name: 'A', search: async () => [mk('a:1', 'Rust Dev', 'Acme', '2026-11-01T00:00:00Z'), mk('a:2', 'Go Dev', 'Beta', '2026-11-20T00:00:00Z')] };
  const b = { id: 'b', name: 'B', search: async () => [mk('b:1', 'Rust  Dev', 'ACME', '2026-11-02T00:00:00Z'), mk('b:2', 'Ops', 'Gamma', '2026-11-25T00:00:00Z')] };
  const bad = { id: 'c', name: 'C', search: async () => { throw new Error('boom'); } };

  const res = await svc.searchMany([a, b, bad], 'x');
  assert.deepEqual(res.jobs.map((j) => j.id), ['b:2', 'a:2', 'a:1']); // dup removed, newest first
  assert.deepEqual(res.providers, ['A', 'B']);
  assert.deepEqual(res.errors, [{ provider: 'C', message: 'boom' }]);

  await assert.rejects(svc.searchMany([bad, bad], 'x'), /C: boom · C: boom/);
  await assert.rejects(svc.searchMany([bad], 'x'), /^Error: boom$/);
  await assert.rejects(svc.searchMany([], 'x'), /no job source enabled/);
  assert.equal(dedupeJobs([{ id: 'x', title: 'T', company: 'C' }, { id: 'x', title: 'Other', company: 'Z' }]).length, 1);
});

test('keyed providers never fall back to stale cache (so a bad key is not hidden)', async () => {
  const cache = new FileCache(tmp(), { now: () => NOW });
  const svc = new SearchService({ cache, now: () => NOW });
  cache.set('k|q', [{ id: 'k:1' }]);
  const keyed = { id: 'k', requiresKey: true, search: async () => { throw new ConfigError('missing key'); } };
  await assert.rejects(svc.search(keyed, 'q', { ttlMs: 0 }), /missing key/);
});

test('partial failures show up in the results subtitle', async () => {
  const app = makeApp({ cols: 120, rows: 30 });
  app.searchService.searchMany = async () => ({
    jobs: JOBS, at: NOW, cached: false, stale: false, providers: ['Remotive'], errors: [{ provider: 'Adzuna', message: 'HTTP 401' }],
  });
  await app.runSearch();
  assert.match(app.text().join('\n'), /failed: Adzuna \(HTTP 401\)/);
});
