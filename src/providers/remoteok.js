// Remote OK — free public JSON feed, no key. https://remoteok.com/api
// Their terms ask for a visible link back to Remote OK; every job here keeps its original URL.
// The first array element is a legal notice, not a job. The query is applied locally.

import { getJson } from '../util/http.js';
import { clean, matchesQuery, toIso, salaryRange } from './util.js';

function absolute(url) {
  if (!url) return '';
  return /^https?:\/\//i.test(url) ? url : `https://remoteok.com${url.startsWith('/') ? '' : '/'}${url}`;
}

export function normalize(data) {
  const list = Array.isArray(data) ? data : [];
  return list
    .filter((j) => j && j.id !== undefined && j.position)
    .map((j) => ({
      id: `remoteok:${j.id}`,
      provider: 'remoteok',
      title: clean(j.position),
      company: clean(j.company),
      location: clean(j.location) || 'Remote',
      remote: true,
      url: absolute(j.url || j.apply_url),
      posted: toIso(j.date) ?? toIso(j.epoch),
      salary: salaryRange(j.salary_min, j.salary_max, '$'),
      tags: Array.isArray(j.tags) ? j.tags.map(clean).filter(Boolean) : [],
      description: String(j.description ?? ''),
    }));
}

export default {
  id: 'remoteok',
  name: 'Remote OK',
  requiresKey: false,
  async search({ query, signal }) {
    return normalize(await getJson('https://remoteok.com/api', { signal })).filter((j) => matchesQuery(j, query));
  },
};
