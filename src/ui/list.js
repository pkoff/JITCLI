// Shared list / scroll / hint helpers for the views.

/** Keep `cursor` visible inside a window of `h` rows over `n` items. */
export function scrollFor(cursor, scroll, h, n) {
  let s = Math.min(scroll, Math.max(0, n - h));
  if (cursor < s) s = cursor;
  if (cursor >= s + h) s = cursor - h + 1;
  return Math.max(0, s);
}

/**
 * Handle cursor keys for a list. Mutates `state.cursor`.
 * Returns true when the key was a navigation key.
 */
export function navigate(state, key, n, page = 10) {
  if (key.ctrl || key.meta) return false;
  let c = state.cursor;
  const name = key.name;
  if (name === 'up' || name === 'k') c--;
  else if (name === 'down' || name === 'j') c++;
  else if (name === 'pageup') c -= page;
  else if (name === 'pagedown') c += page;
  else if (name === 'home' || name === 'g') c = 0;
  else if (name === 'end' || name === 'G') c = n - 1;
  else return false;
  state.cursor = Math.max(0, Math.min(Math.max(0, n - 1), c));
  return true;
}

/** Scroll helper for read-only text (detail / help). Mutates `state.scroll`. */
export function scrollKeys(state, key, total, h) {
  const max = Math.max(0, total - h);
  const proxy = { cursor: state.scroll };
  const k = key.name === 'space' ? { ...key, name: 'pagedown' } : key;
  const handled = navigate(proxy, k, max + 1, Math.max(1, h - 1));
  if (handled) state.scroll = proxy.cursor;
  return handled;
}

/** A few indented message lines, placed a little below the top of the area. */
export function emptyState(h, lines) {
  const top = Math.max(0, Math.floor(h / 4));
  return [...Array(top).fill(''), ...lines.map((l) => '  ' + l)];
}

/** "key label" hints -> highlighted key + dim label, joined by dim separators. */
export function renderHints(theme, texts) {
  return texts
    .map((txt) => {
      const i = txt.indexOf(' ');
      return i < 0 ? theme.dim(txt) : theme.accent(txt.slice(0, i)) + ' ' + theme.dim(txt.slice(i + 1));
    })
    .join(theme.dim(' · '));
}
