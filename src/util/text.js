// Text helpers: HTML -> plain text, relative dates.

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘',
  rdquo: '”', ldquo: '“', bull: '•', middot: '·', copy: '©', reg: '®',
};

function safeCodePoint(n) {
  return Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
}

export function decodeEntities(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, name) => NAMED[name.toLowerCase()] ?? m);
}

/** Convert a (job description) HTML string to readable plain text. */
export function htmlToText(html = '') {
  let s = String(html ?? '');
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/(p|div|h[1-6]|ul|ol|tr|blockquote)>/gi, '\n\n');
  s = s.replace(/<li[^>]*>/gi, '\n• ');
  s = s.replace(/<\/li>/gi, '');
  s = s.replace(/<[^>]+>/g, '');
  s = decodeEntities(s);
  s = s
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s;
}

/** Compact, language-neutral age: 5m 3h 2d 1w 4mo 1y. Empty string if unparsable. */
export function ago(iso, now = Date.now()) {
  const t = typeof iso === 'number' ? iso : Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, (now - t) / 1000);
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  if (s < 2592000) return `${Math.floor(s / 604800)}w`;
  if (s < 31536000) return `${Math.floor(s / 2592000)}mo`;
  return `${Math.floor(s / 31536000)}y`;
}

// ---- dates typed by the user (interview time) --------------------------------

const two = (n) => String(n).padStart(2, '0');

/**
 * Parse "YYYY-MM-DD[ HH:MM]" or "DD/MM[/YYYY][ HH:MM]" (local time).
 * Empty input is valid and means "clear" (value null). Missing time defaults to 09:00.
 * @returns {{ ok: boolean, value?: string|null }} value is an ISO string (UTC)
 */
export function parseWhen(input, now = Date.now()) {
  const s = String(input ?? '').trim();
  if (!s) return { ok: true, value: null };
  let y;
  let mo;
  let d;
  let h = 9;
  let mi = 0;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(s);
  if (m) {
    [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (m[4] !== undefined) [h, mi] = [Number(m[4]), Number(m[5])];
  } else if ((m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?:[ T](\d{1,2}):(\d{2}))?$/.exec(s))) {
    [d, mo] = [Number(m[1]), Number(m[2])];
    y = m[3] ? Number(m[3]) : new Date(now).getFullYear();
    if (m[4] !== undefined) [h, mi] = [Number(m[4]), Number(m[5])];
  } else {
    return { ok: false };
  }
  const date = new Date(y, mo - 1, d, h, mi);
  const valid =
    date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d && h <= 23 && mi <= 59;
  return valid ? { ok: true, value: date.toISOString() } : { ok: false };
}

/** Local "YYYY-MM-DD HH:MM" (what the user types back in the prompt). */
export function formatWhen(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** Local "MM-DD HH:MM" for narrow columns. */
export const shortWhen = (iso) => formatWhen(iso).slice(5);

/** Distance to a date: { past, text } with text like 3d / 5h / 20m. */
export function distance(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const diff = (t - now) / 1000;
  const text = ago(now - Math.abs(t - now), now) || '1m';
  return { past: diff < 0, text };
}
