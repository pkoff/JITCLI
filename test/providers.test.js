import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import remotive, { normalize } from '../src/providers/remotive.js';
import { getProvider, listProviders } from '../src/providers/index.js';
import { SearchService } from '../src/search.js';
import { FileCache } from '../src/cache.js';
import { getJson, HttpError, describeError } from '../src/util/http.js';

const SAMPLE = {
  'job-count': 2,
  jobs: [
    { id: 101, url: 'https://remotive.com/remote-jobs/x/101', title: 'Rust\nEngineer', company_name: 'Acme', category: 'Software Development', tags: ['rust', ' linux '], job_type: 'full_time', publication_date: '2026-11-30T10:00:00', candidate_required_location: 'Worldwide', salary: '$100k', description: '<p>Hi</p>' },
    { id: 102, title: 'No location', company_name: 'Beta', publication_date: '2026-11-29T10:00:00', description: '' },
    { title: 'Missing id' },
  ],
};

test('remotive normalize maps fields and skips invalid rows', () => {
  const jobs = normalize(SAMPLE);
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].id, 'remotive:101');
  assert.equal(jobs[0].title, 'Rust Engineer');
  assert.deepEqual(jobs[0].tags, ['rust', 'linux']);
  assert.equal(jobs[1].location, 'Remote');
  assert.deepEqual(normalize(null), []);
  assert.deepEqual(normalize({ jobs: 'nope' }), []);
});

test('remotive search builds the URL from the query', async () => {
  const seen = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url) => {
    seen.push(String(url));
    return { ok: true, json: async () => SAMPLE };
  };
  try {
    const jobs = await remotive.search({ query: 'rust dev', limit: 10 });
    assert.equal(jobs.length, 2);
    const u = new URL(seen[0]);
    assert.equal(u.hostname, 'remotive.com');
    assert.equal(u.searchParams.get('search'), 'rust dev');
    assert.equal(u.searchParams.get('limit'), '10');
  } finally {
    globalThis.fetch = orig;
  }
});

test('registry falls back to the first provider', () => {
  assert.ok(listProviders().length >= 1);
  assert.equal(getProvider('does-not-exist').id, listProviders()[0].id);
});

test('getJson surfaces HTTP errors and describeError is friendly', async () => {
  const fetchImpl = async () => ({ ok: false, status: 429, statusText: 'Too Many Requests' });
  await assert.rejects(getJson('https://x', { fetchImpl }), (e) => e instanceof HttpError && e.status === 429);
  assert.equal(describeError(new HttpError(500, '')), 'HTTP 500');
  const dns = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
  assert.match(describeError(dns), /network unreachable/);
});

test('search service: cache hit, then stale fallback when the provider fails', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jitcli-search-'));
  let now = 1_000_000;
  const svc = new SearchService({ cache: new FileCache(dir, { now: () => now }), now: () => now });
  let calls = 0;
  let fail = false;
  const provider = { id: 'p', search: async () => { calls++; if (fail) throw new Error('boom'); return [{ id: 'p:1' }]; } };

  assert.equal((await svc.search(provider, 'Rust', { ttlMs: 60_000 })).cached, false);
  assert.equal((await svc.search(provider, ' rust ', { ttlMs: 60_000 })).cached, true);
  assert.equal(calls, 1);

  now += 120_000; // cache expired
  fail = true;
  const res = await svc.search(provider, 'rust', { ttlMs: 60_000 });
  assert.equal(res.stale, true);
  assert.equal(res.error, 'boom');

  await assert.rejects(svc.search(provider, 'never-cached', { ttlMs: 60_000 }), /boom/);
});
