import { fit, fitStart, strWidth, truncate, charWidth } from '../tui/ansi.js';
import { navigate, scrollFor } from '../ui/list.js';
import { ago } from '../util/text.js';

export function columns(w, stacksMode = false) {
  const inner = w - 8; // indent(2) + cursor(2) + marker(2) + right margin(2)
  let loc = stacksMode ? (w >= 76 ? 22 : w >= 60 ? 16 : 0) : w >= 100 ? 20 : w >= 76 ? 16 : 0;
  let comp = w >= 52 ? (w >= 100 ? 26 : w >= 70 ? 20 : 16) : 0;
  const age = 5;
  const calc = () => inner - age - 2 - (comp ? comp + 2 : 0) - (loc ? loc + 2 : 0);
  let title = calc();
  if (title < 14 && loc) {
    loc = 0;
    title = calc();
  }
  if (title < 14 && comp) {
    comp = 0;
    title = calc();
  }
  return { title: Math.max(6, title), comp, loc, age };
}

function tail(text, width) {
  let out = '';
  let w = 0;
  for (const ch of [...text].reverse()) {
    const cw = charWidth(ch.codePointAt(0));
    if (w + cw > width) break;
    out = ch + out;
    w += cw;
  }
  return out;
}

/**
 * The "❯ search…" input. `active` shows the text cursor; when the draft is empty the
 * placeholder's first letter is highlighted instead (no inverse video needed).
 */
export function inputText(app, max, active) {
  const { theme: th, t } = app;
  const s = app.search;
  const room = Math.max(1, max - 2);
  const prompt = th.accentBold('❯') + ' ';
  const placeholder = [...t('home.placeholder')];

  if (active) {
    if (!s.draft) return prompt + th.accentBold(placeholder[0]) + th.dim(truncate(placeholder.slice(1).join(''), room - 1));
    const text = strWidth(s.draft) > room - 1 ? '…' + tail(s.draft, room - 2) : s.draft;
    return prompt + text + th.accent('█');
  }
  if (s.query) return prompt + truncate(s.query, room);
  return prompt + th.dim(truncate(placeholder.join(''), room));
}

function subtitle(app) {
  const { t } = app;
  const s = app.search;
  const providers = s.providerNames;
  const parts = [];
  if (s.mode === 'stacks') parts.push(t('search.subStacks', { stacks: app.config.stacks.join(' · '), providers }));
  else parts.push(t(s.query ? 'search.subQuery' : 'search.subLatest', { providers }));
  if (s.stale) parts.push(t('meta.offline', { ago: ago(s.at, app.now()) }));
  else if (s.cached) parts.push(t('meta.cached', { ago: ago(s.at, app.now()) }));
  if (s.failed.length) parts.push(t('meta.failed', { names: s.failed.map((f) => `${f.provider} (${f.message})`).join(', ') }));
  return parts.join(' · ');
}

export function top(app, w, h) {
  const { theme: th, t } = app;
  const s = app.search;
  const n = s.jobs.length;
  const stacksMode = s.mode === 'stacks';
  const compact = h < 12;
  const heading = stacksMode
    ? t('search.headingStacks', { n })
    : s.query
      ? t('search.headingQuery', { q: s.query, n })
      : t('search.headingLatest', { n });
  const c = columns(w, stacksMode);
  const header = [fit(t('col.title'), c.title)];
  if (c.comp) header.push(fit(t('col.company'), c.comp));
  if (c.loc) header.push(fit(t(stacksMode ? 'col.match' : 'col.location'), c.loc));
  header.push(fitStart(t('col.age'), c.age));

  const lines = ['  ' + inputText(app, w - 4, s.editing)];
  if (!compact) lines.push('');
  lines.push('  ' + th.accentBold(truncate(heading, w - 4)));
  if (!compact) lines.push('  ' + th.dim(truncate(subtitle(app), w - 4)));
  lines.push('      ' + th.dim(header.join('  ')));
  return lines;
}

function row(app, job, focused, c, stacksMode) {
  const th = app.theme;
  const cursor = focused ? th.accentBold('❯') : ' ';
  const mark = app.tracker.has(job.id) ? th.accent('✓') : ' ';
  const title = fit(job.title, c.title);
  const sub = (s) => (focused ? s : th.dim(s));
  const cells = [focused ? th.accentBold(title) : title];
  if (c.comp) cells.push(sub(fit(job.company, c.comp)));
  if (c.loc) cells.push(sub(fit(stacksMode ? (job.matches ?? []).join(' · ') : job.location, c.loc)));
  cells.push(th.dim(fitStart(ago(job.posted, app.now()), c.age)));
  return '  ' + cursor + ' ' + mark + ' ' + cells.join('  ');
}

export function body(app, w, h) {
  const s = app.search;
  const stacksMode = s.mode === 'stacks';
  s.scroll = scrollFor(s.cursor, s.scroll, h, s.jobs.length);
  const c = columns(w, stacksMode);
  return s.jobs.slice(s.scroll, s.scroll + h).map((job, i) => row(app, job, s.scroll + i === s.cursor, c, stacksMode));
}

export function hints(app) {
  if (app.search.editing) return [['hint.run', 1], ['hint.cancel', 1]];
  return [
    ['hint.nav', 1],
    ['hint.open', 2],
    ['hint.find', 2],
    ['hint.save', 3],
    ['hint.forYou', 3],
    ['hint.browser', 4],
    ['hint.refresh', 5],
    ['hint.tabs', 4],
    ['hint.help', 2],
    ['hint.quit', 1],
  ];
}

/** Text input handling shared by the home screen and the inline editor. */
function typing(app, key, home) {
  const s = app.search;
  if (key.ctrl && key.name === 't') {
    s.editing = false;
    app.setTab('tracker');
    return true;
  }
  if (key.ctrl && key.name === 'f') {
    app.runForYou();
    return true;
  }
  if (home && key.name === 'tab') {
    Object.assign(s, { draft: '', query: '', mode: 'query', editing: false });
    app.runSearch();
    return true;
  }
  if (key.name === 'enter') {
    s.query = s.draft.trim();
    s.mode = 'query';
    s.editing = false;
    app.runSearch();
  } else if (key.name === 'escape') {
    if (home) s.draft = '';
    s.editing = false;
  } else if (key.name === 'backspace') {
    s.draft = [...s.draft].slice(0, -1).join('');
  } else if (key.ctrl && key.name === 'u') {
    s.draft = '';
  } else if ((key.char || key.name === 'space') && !key.ctrl && !key.meta) {
    s.draft += key.char;
  }
  return true; // the input swallows every key
}

export function onKey(app, key) {
  const s = app.search;
  const home = app.isHome();
  if (s.editing || home) return typing(app, key, home);

  if (key.ctrl || key.meta) return false;
  if (navigate(s, key, s.jobs.length, app.pageSize)) return true;

  const job = s.jobs[s.cursor];
  switch (key.name) {
    case '/':
      s.editing = true;
      s.draft = s.query;
      return true;
    case 'enter':
      if (job) app.openDetail(job);
      return true;
    case 's':
      if (job) app.saveJob(job);
      return true;
    case 'o':
      if (job) app.openJob(job);
      return true;
    case 'r':
      app.runSearch({ force: true });
      return true;
    case 'f':
      app.runForYou();
      return true;
    default:
      return false;
  }
}
