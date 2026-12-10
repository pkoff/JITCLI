import { wrapText } from '../tui/ansi.js';
import { scrollKeys } from '../ui/list.js';

function build(app, w) {
  const { theme: th, t } = app;
  const id = app.overlay.provider.id;
  const width = Math.max(10, w - 4);
  const lines = ['  ' + th.accentBold(t(`guide.${id}.title`)), ''];
  const add = (key, style = (s) => s) => {
    for (const l of wrapText(t(key), width)) lines.push('  ' + style(l));
    lines.push('');
  };
  add(`guide.${id}.intro`);
  for (let i = 1; i <= 5; i++) add(`guide.${id}.step${i}`);
  add(`guide.${id}.note`, th.dim);
  return lines;
}

function lines(app, w) {
  const o = app.overlay;
  const key = `${w}|${app.t.lang}|${app.theme.color}`;
  if (o.cacheKey !== key) {
    o.lines = build(app, w);
    o.cacheKey = key;
  }
  return o.lines;
}

export function top(app, w) {
  lines(app, w);
  return [];
}

export function body(app, w, h) {
  const o = app.overlay;
  const all = lines(app, w);
  o.scroll = Math.min(o.scroll, Math.max(0, all.length - h));
  return all.slice(o.scroll, o.scroll + h);
}

export function hints(app) {
  return [
    ['hint.openSite', 1],
    ['hint.scroll', 2],
    ['hint.back', 1],
    ['hint.quit', 3],
  ];
}

export function onKey(app, key) {
  const o = app.overlay;
  if (key.ctrl || key.meta) return false;
  if (key.name === 'escape' || key.name === 'left' || key.name === 'backspace' || key.name === 'h') {
    app.overlay = null;
    return true;
  }
  if (key.name === 'o') {
    app.openJob({ url: o.provider.signupUrl });
    return true;
  }
  return scrollKeys(o, key, o.lines?.length ?? 0, app.pageSize);
}
