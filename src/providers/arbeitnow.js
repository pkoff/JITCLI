// Arbeitnow — free public job board API, no key. https://www.arbeitnow.com/api/job-board-api
// The endpoint has no search parameter we rely on, so the query is applied locally.

import { getJson } from '../util/http.js';
import { clean, matchesQuery, toIso } from './util.js';

export function normalize(data) {
  const list = Array.isArray(data?.data) ? data.data : [];
  return list
    .filter((j) => j && j.slug && j.title)
    .map((j) => ({
      id: `arbeitnow:${j.slug}`,
      provider: 'arbeitnow',
      title: clean(j.title),
      company: clean(j.company_name),
      location: clean(j.location) || (j.remote ? 'Remote' : ''),
      remote: Boolean(j.remote),
      url: j.url || '',
      posted: toIso(j.created_at),
      salary: '',
      tags: [...(Array.isArray(j.tags) ? j.tags : []), ...(Array.isArray(j.job_types) ? j.job_types : [])].map(clean).filter(Boolean),
      description: String(j.description ?? ''),
    }));
}

export default {
  id: 'arbeitnow',
  name: 'Arbeitnow',
  requiresKey: false,
  async search({ query, signal }) {
    const data = await getJson('https://www.arbeitnow.com/api/job-board-api', { signal });
    return normalize(data).filter((j) => matchesQuery(j, query));
  },
};
