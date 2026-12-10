import { padEnd } from '../tui/ansi.js';
import { scrollKeys } from '../ui/list.js';

function build(app) {
  const { theme: th, t } = app;
  const lines = [];
  const section = (title, rows) => {
    if (lines.length) lines.push('');
    lines.push('  ' + th.dim(t(title)));
    for (const [keys, desc] of rows) lines.push('  ' + th.accent(padEnd(keys, 14)) + t(desc));
  };
  section('help.section.anywhere', [
    ['tab  1 2 3', 'help.row.tabs'],
    ['↑ ↓', 'help.row.nav'],
    ['?', 'help.row.help'],
    ['q  ctrl+c', 'help.row.quit'],
  ]);
  section('help.section.search', [
    ['/', 'help.row.find'],
    ['enter', 'help.row.open'],
    ['s', 'help.row.save'],
    ['f', 'help.row.forYou'],
    ['o', 'help.row.browser'],
    ['r', 'help.row.refresh'],
  ]);
  section('help.section.stacks', [
    ['a', 'help.row.add'],
    ['d', 'help.row.removeStack'],
    ['enter', 'help.row.findJobs'],
  ]);
  section('help.section.tracker', [
    ['[ ]', 'help.row.move'],
    ['n', 'help.row.note'],
    ['i', 'help.row.interview'],
    ['x', 'help.row.reject'],
    ['f', 'help.row.filter'],
    ['d', 'help.row.remove'],
  ]);
  section('help.section.detail', [
    ['a', 'help.row.applied'],
    ['n  i  x', 'help.row.note'],
    ['esc  ←', 'help.row.back'],
  ]);
  section('help.section.config', [
    ['← →  enter', 'help.row.change'],
    ['t', 'help.row.guide'],
  ]);
  return lines;
}

export function top(app) {
  return ['  ' + app.theme.accentBold(app.t('help.heading')), ''];
}

export function body(app, cols, h) {
  const o = app.overlay;
  const key = `${app.t.lang}|${app.theme.color}`;
  if (o.cacheKey !== key) {
    o.lines = build(app);
    o.cacheKey = key;
  }
  o.scroll = Math.min(o.scroll, Math.max(0, o.lines.length - h));
  return o.lines.slice(o.scroll, o.scroll + h);
}

export function hints() {
  return [
    ['hint.scroll', 1],
    ['hint.close', 1],
    ['hint.quit', 1],
  ];
}

export function onKey(app, key) {
  const o = app.overlay;
  if (key.ctrl || key.meta) return false;
  if (key.name === 'escape' || key.name === 'enter' || key.name === '?' || key.name === 'left' || key.name === 'backspace') {
    app.overlay = null;
    return true;
  }
  return scrollKeys(o, key, o.lines?.length ?? 0, app.pageSize);
}
