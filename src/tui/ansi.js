// Low-level ANSI helpers: sequences, display width, truncation, padding, wrapping.
// No dependencies. Everything here works on plain strings unless noted.

export const ESC = '\x1b';
export const CSI = ESC + '[';

export const seq = {
  altOn: CSI + '?1049h',
  altOff: CSI + '?1049l',
  hide: CSI + '?25l',
  show: CSI + '?25h',
  wrapOff: CSI + '?7l',
  wrapOn: CSI + '?7h',
  clear: CSI + '2J',
  clearEol: CSI + 'K',
  reset: CSI + '0m',
};

export const moveTo = (row, col = 1) => `${CSI}${row};${col}H`;

const ANSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
const ANSI_STICKY = /\x1b\[[0-9;?]*[ -/]*[@-~]/y;

export const stripAnsi = (s) => String(s).replace(ANSI_RE, '');

function isWide(cp) {
  return (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe6f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1f64f) ||
    (cp >= 0x1f900 && cp <= 0x1f9ff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  );
}

export function charWidth(cp) {
  if (cp === 0 || cp < 32 || (cp >= 0x7f && cp < 0xa0)) return 0;
  if (
    (cp >= 0x300 && cp <= 0x36f) ||
    (cp >= 0x200b && cp <= 0x200f) ||
    (cp >= 0x20d0 && cp <= 0x20ff) ||
    cp === 0xfe0f
  ) {
    return 0;
  }
  return isWide(cp) ? 2 : 1;
}

export function strWidth(s) {
  let w = 0;
  for (const ch of stripAnsi(s)) w += charWidth(ch.codePointAt(0));
  return w;
}

/** Collapse any whitespace (incl. newlines/tabs) into single spaces. */
export const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Truncate PLAIN text to `max` columns, ending with an ellipsis when cut. */
export function truncate(s, max, ellipsis = '…') {
  s = String(s);
  if (max <= 0) return '';
  if (strWidth(s) <= max) return s;
  const limit = max - strWidth(ellipsis);
  let out = '';
  let w = 0;
  for (const ch of s) {
    const cw = charWidth(ch.codePointAt(0));
    if (w + cw > limit) break;
    out += ch;
    w += cw;
  }
  return out + ellipsis;
}

export function padEnd(s, n) {
  const w = strWidth(s);
  return w >= n ? s : s + ' '.repeat(n - w);
}

export function padStart(s, n) {
  const w = strWidth(s);
  return w >= n ? s : ' '.repeat(n - w) + s;
}

/** Truncate + pad to exactly `n` columns (left aligned). */
export const fit = (s, n, ellipsis) => padEnd(truncate(oneLine(s), n, ellipsis), n);
/** Truncate + pad to exactly `n` columns (right aligned). */
export const fitStart = (s, n, ellipsis) => padStart(truncate(oneLine(s), n, ellipsis), n);

/** Clip a styled line to `cols` visible columns, keeping escape sequences intact. */
export function clipAnsi(line, cols) {
  let out = '';
  let w = 0;
  let i = 0;
  while (i < line.length) {
    if (line[i] === '\x1b') {
      ANSI_STICKY.lastIndex = i;
      const m = ANSI_STICKY.exec(line);
      if (m) {
        out += m[0];
        i += m[0].length;
        continue;
      }
    }
    const cp = line.codePointAt(i);
    const ch = String.fromCodePoint(cp);
    const cw = charWidth(cp);
    if (w + cw > cols) return out + seq.reset;
    out += ch;
    w += cw;
    i += ch.length;
  }
  return out;
}

/** Word-wrap plain text to `width` columns. Keeps paragraph breaks. */
export function wrapText(text, width) {
  if (width <= 0) return [];
  const out = [];
  for (const para of String(text).split('\n')) {
    if (para.trim() === '') {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (strWidth(w) > width) {
        if (line) {
          out.push(line);
          line = '';
        }
        let chunk = '';
        let cw = 0;
        for (const ch of w) {
          const x = charWidth(ch.codePointAt(0));
          if (cw + x > width && chunk) break;
          chunk += ch;
          cw += x;
        }
        out.push(chunk);
        w = w.slice(chunk.length);
      }
      if (!line) line = w;
      else if (strWidth(line) + 1 + strWidth(w) <= width) line += ' ' + w;
      else {
        out.push(line);
        line = w;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

const ASCII_MAP = {
  '›': '>', '❯': '>', '·': '-', '•': '*', '…': '~', '↑': '^', '↓': 'v', '←': '<', '→': '>',
  '█': '#', '▀': '^', '▄': '_', '▌': '|', '▂': '_', '✓': '+', '─': '-',
};
/** Replace the few non-ASCII glyphs we use with same-width ASCII look-alikes. */
export const asciiize = (s) => s.replace(/[›❯·•…↑↓←→█▀▄▌▂✓─]/g, (c) => ASCII_MAP[c]);

/** Center a (possibly styled) string inside `cols` columns. */
export function center(s, cols) {
  const w = strWidth(s);
  return w >= cols ? s : ' '.repeat(Math.floor((cols - w) / 2)) + s;
}

/**
 * Pick which footer hints fit in `max` columns. `items` are {text, prio}
 * in display order; lower `prio` = more important. Returns the joined plain string.
 */
export function selectHints(items, max, sep = ' · ') {
  const order = items.map((it, i) => ({ ...it, i })).sort((a, b) => a.prio - b.prio || a.i - b.i);
  const keep = new Set();
  let w = 0;
  for (const it of order) {
    const add = strWidth(it.text) + (keep.size ? strWidth(sep) : 0);
    if (w + add > max) continue;
    keep.add(it.i);
    w += add;
  }
  return items.filter((_, i) => keep.has(i)).map((it) => it.text);
}

export const fitHints = (items, max, sep = ' · ') => selectHints(items, max, sep).join(sep);
