// Adzuna — job search API with a free key. https://developer.adzuna.com/
// Needs an app id + app key (Config tab; press `t` there for the step-by-step guide).

import { getJson } from '../util/http.js';
import { clean, toIso, salaryRange, ConfigError } from './util.js';
import { htmlToText } from '../util/text.js';

export const SIGNUP_URL = 'https://developer.adzuna.com/';

export function normalize(data) {
  const list = Array.isArray(data?.results) ? data.results : [];
  return list
    .filter((j) => j && j.id !== undefined && j.title)
    .map((j) => ({
      id: `adzuna:${j.id}`,
      provider: 'adzuna',
      title: clean(htmlToText(j.title)),
      company: clean(j.company?.display_name),
      location: clean(j.location?.display_name),
      remote: false,
      url: j.redirect_url || '',
      posted: toIso(j.created),
      salary: salaryRange(j.salary_min, j.salary_max),
      tags: j.category?.label ? [clean(j.category.label)] : [],
      description: String(j.description ?? ''),
    }));
}

export function buildUrl({ appId, appKey, country = 'gb' }, query, limit = 50) {
  const url = new URL(`https://api.adzuna.com/v1/api/jobs/${country}/search/1`);
  url.searchParams.set('app_id', appId);
  url.searchParams.set('app_key', appKey);
  url.searchParams.set('results_per_page', String(limit));
  url.searchParams.set('sort_by', 'date');
  url.searchParams.set('content-type', 'application/json');
  if (query) url.searchParams.set('what', query);
  return url;
}

export default {
  id: 'adzuna',
  name: 'Adzuna',
  requiresKey: true,
  signupUrl: SIGNUP_URL,
  async search({ query, signal, config = {} }) {
    const { appId, appKey } = config;
    const country = String(config.country || 'gb').toLowerCase();
    if (!appId || !appKey) throw new ConfigError('Adzuna: missing app id / key (Config → press t for the guide)');
    if (!/^[a-z]{2}$/.test(country)) throw new ConfigError('Adzuna: country must be a 2-letter code');
    return normalize(await getJson(buildUrl({ appId, appKey, country }, query), { signal }));
  },
};
