// Helpers shared by providers.

import { htmlToText } from '../util/text.js';
import { oneLine } from '../tui/ansi.js';

/** Thrown when a provider needs settings (API keys) the user has not entered yet. */
export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

/** For sources without server-side search: every word must appear somewhere in the job. */
export function matchesQuery(job, query) {
  const words = String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [job.title, job.company, job.location, (job.tags ?? []).join(' '), htmlToText(job.description).slice(0, 6000)]
    .join(' ')
    .toLowerCase();
  return words.every((w) => hay.includes(w));
}

export const clean = (s) => oneLine(s);

export function toIso(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value < 1e12 ? value * 1000 : value).toISOString(); // seconds or ms
  }
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export function salaryRange(min, max, prefix = '') {
  const fmt = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
  const a = Number(min) > 0 ? prefix + fmt(Number(min)) : '';
  const b = Number(max) > 0 ? prefix + fmt(Number(max)) : '';
  if (a && b && a !== b) return `${a}–${b}`;
  return a || b || '';
}
