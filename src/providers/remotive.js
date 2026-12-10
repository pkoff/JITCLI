// Remotive — free public API, no key. https://remotive.com/api/remote-jobs
// NOTE: Remotive asks clients to keep request volume low; results are cached by SearchService.

import { getJson } from '../util/http.js';
import { oneLine } from '../tui/ansi.js';

export function normalize(data) {
  const list = Array.isArray(data?.jobs) ? data.jobs : [];
  return list
    .filter((j) => j && j.id !== undefined && j.title)
    .map((j) => ({
      id: `remotive:${j.id}`,
      provider: 'remotive',
      title: oneLine(j.title),
      company: oneLine(j.company_name),
      location: oneLine(j.candidate_required_location) || 'Remote',
      remote: true,
      url: j.url || '',
      posted: j.publication_date || null,
      salary: oneLine(j.salary),
      tags: Array.isArray(j.tags) ? j.tags.map(oneLine).filter(Boolean) : [],
      description: String(j.description ?? ''), // HTML; converted when displayed
    }));
}

export default {
  id: 'remotive',
  name: 'Remotive',
  requiresKey: false,
  async search({ query, limit = 50, signal }) {
    const url = new URL('https://remotive.com/api/remote-jobs');
    if (query) url.searchParams.set('search', query);
    url.searchParams.set('limit', String(limit));
    return normalize(await getJson(url, { signal }));
  },
};
