// Search orchestration: cache -> provider -> (stale cache fallback when offline),
// plus fan-out over several sources with de-duplication.

import { describeError } from './util/http.js';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Same title + company = same job, whichever source it came from. First one wins. */
export function dedupeJobs(jobs) {
  const seen = new Set();
  const out = [];
  for (const job of jobs) {
    const key = job.id.startsWith('http') ? job.id : `${norm(job.title)}|${norm(job.company)}`;
    if (seen.has(key) || seen.has(job.id)) continue;
    seen.add(key);
    seen.add(job.id);
    out.push(job);
  }
  return out;
}

const time = (j) => (j.posted ? Date.parse(j.posted) || 0 : 0);

export class SearchService {
  constructor({ cache, now = () => Date.now() }) {
    this.cache = cache;
    this.now = now;
  }

  /**
   * One provider.
   * @returns {Promise<{jobs: object[], at: number, cached: boolean, stale: boolean, error?: string}>}
   */
  async search(provider, query, { force = false, ttlMs = 0, signal, config = {} } = {}) {
    const q = String(query ?? '').trim();
    const key = `${provider.id}|${q.toLowerCase()}`;

    if (!force && ttlMs > 0) {
      const hit = this.cache.get(key, ttlMs);
      if (hit) return { jobs: hit.value, at: hit.at, cached: true, stale: false };
    }

    try {
      const jobs = await provider.search({ query: q, signal, config });
      this.cache.set(key, jobs);
      return { jobs, at: this.now(), cached: false, stale: false };
    } catch (err) {
      if (signal?.aborted) throw err;
      const old = provider.requiresKey ? null : this.cache.get(key, Infinity);
      if (old) return { jobs: old.value, at: old.at, cached: true, stale: true, error: describeError(err) };
      throw err;
    }
  }

  /**
   * Several providers at once. Sources that fail are reported in `errors`; the search only
   * fails when every source failed. Results are merged, de-duplicated and newest first.
   */
  async searchMany(providers, query, { configFor = () => ({}), ...opts } = {}) {
    if (!providers.length) throw new Error('no job source enabled (Config → sources)');
    const settled = await Promise.all(
      providers.map(async (provider) => {
        try {
          return { provider, res: await this.search(provider, query, { ...opts, config: configFor(provider.id) }) };
        } catch (error) {
          if (opts.signal?.aborted) throw error;
          return { provider, error };
        }
      }),
    );

    const ok = settled.filter((r) => r.res);
    const failed = settled.filter((r) => r.error);
    if (!ok.length) {
      const parts = failed.map((f) => (providers.length > 1 ? `${f.provider.name}: ` : '') + describeError(f.error));
      throw new Error(parts.join(' · '));
    }

    const jobs = dedupeJobs(ok.flatMap((r) => r.res.jobs)).sort((a, b) => time(b) - time(a));
    return {
      jobs,
      at: Math.min(...ok.map((r) => r.res.at)),
      cached: ok.every((r) => r.res.cached),
      stale: ok.some((r) => r.res.stale),
      providers: ok.map((r) => r.provider.name),
      errors: failed.map((f) => ({ provider: f.provider.name, message: describeError(f.error) })),
    };
  }
}
