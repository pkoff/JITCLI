// Theme: bold / dim / ONE accent color.
//
// The accent is a *palette* color by default (ANSI cyan, slot 6). Terminals whose
// palette is injected from the wallpaper (pywal, matugen, ...) remap those slots,
// so the accent and the logo follow the terminal's colors automatically.

import { CSI } from './ansi.js';

const NAMES = { black: 0, red: 1, green: 2, yellow: 3, blue: 4, magenta: 5, cyan: 6, white: 7 };

/** Return the SGR foreground parameters for an accent value, or null for "no color". */
export function accentParams(accent) {
  if (accent === undefined || accent === null) return '36';
  const raw = String(accent).trim().toLowerCase();
  if (raw === '' || raw === 'default' || raw === 'none') return null;

  let name = raw;
  let bright = false;
  if (name.startsWith('bright-') || name.startsWith('bright')) {
    bright = true;
    name = name.replace(/^bright-?/, '');
  }
  if (name in NAMES) return String((bright ? 90 : 30) + NAMES[name]);

  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    if (n >= 0 && n <= 7) return String(30 + n);
    if (n >= 8 && n <= 15) return String(90 + n - 8);
    if (n >= 16 && n <= 255) return `38;5;${n}`;
  }
  const hex = /^#?([0-9a-f]{6})$/.exec(raw);
  if (hex) {
    const v = parseInt(hex[1], 16);
    return `38;2;${(v >> 16) & 255};${(v >> 8) & 255};${v & 255}`;
  }
  return '36'; // unknown value: fall back to the default accent
}

export function colorSupported(env = process.env, stream = process.stdout) {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false;
  if (env.TERM === 'dumb') return false;
  return Boolean(stream && stream.isTTY);
}

export function createTheme({ accent = 'cyan', color = true } = {}) {
  const params = color ? accentParams(accent) : null;
  const wrap = (open, close) => (s) => `${CSI}${open}m${s}${CSI}${close}m`;

  const bold = wrap(1, 22);
  const dim = wrap(2, 22);
  const accentOnly = params ? wrap(params, 39) : (s) => s;
  const accentBold = params ? (s) => `${CSI}1;${params}m${s}${CSI}22;39m` : bold;

  const accentDim = params ? (s) => `${CSI}2;${params}m${s}${CSI}22;39m` : dim;

  return {
    color: Boolean(params),
    bold,
    dim,
    // Accent for selected / active things (falls back to bold when colors are off).
    accent: params ? accentOnly : bold,
    accentBold,
    accentDim,
    plain: (s) => s,
  };
}
