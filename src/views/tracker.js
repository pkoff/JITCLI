import { STATUSES } from '../tracker.js';
import { fit, fitStart, padEnd, strWidth, truncate } from '../tui/ansi.js';
import { navigate, scrollFor, emptyState } from '../ui/list.js';
import { ago, shortWhen } from '../util/text.js';

const FILTERS = ['all', ...STATUSES];
const STATUS_W = 12;

export const visible = (app) => app.tracker.list({ status: app.trackerUi.filter });

function columns(w) {
  const inner = w - 6 - STATUS_W; // indent+cursor(4), status column, right margin(2)
  let when = w >= 72 ? 11 : 0;
  let comp = w >= 56 ? (w >= 100 ? 26 : w >= 70 ? 20 : 14) : 0;
  const age = 5;
  const calc = () => inner - age - 2 - (comp ? comp + 2 : 0) - (when ? when + 2 : 0);
  let title = calc();
  if (title < 14 && when) {
    when = 0;
    title = calc();
  }
  if (title < 14 && comp) {
    comp = 0;
    title = calc();
  }
  return { title: Math.max(6, title), comp, when, age };
}

function filterRow(app, w) {
  const { theme: th, t } = app;
  const counts = app.tracker.counts();
  const label = (f) => (f === 'all' ? t('filter.all') : t(`status.${f}`));
  const build = (withCounts) =>
    FILTERS.map((f) => ({
      text: withCounts || f === app.trackerUi.filter ? `${label(f)} ${counts[f]}` : label(f),
      active: f === app.trackerUi.filter,
    }));
  const width = (parts) => parts.reduce((x, p) => x + strWidth(p.text), 0) + 3 * (parts.length - 1);

  let parts = build(true);
  if (width(parts) > w - 4) parts = build(false); // counts only on the active filter
  if (width(parts) > w - 4) parts = parts.filter((p) => p.active); // just the active filter
  return parts.map((p) => (p.active ? th.accentBold(p.text) : th.dim(p.text))).join(th.dim(' · '));
}

export function top(app, w, h) {
  const { theme: th, t } = app;
  const compact = h < 12;
  const c = columns(w);
  const header = [fit(t('col.title'), c.title)];
  if (c.comp) header.push(fit(t('col.company'), c.comp));
  if (c.when) header.push(fit(t('col.interview'), c.when));
  header.push(fitStart(t('col.age'), c.age));
  const lines = ['  ' + th.accentBold(t('tracker.heading', { n: app.tracker.counts().all })), '  ' + filterRow(app, w)];
  if (!compact) lines.push('');
  if (visible(app).length) lines.push('    ' + th.dim(padEnd(t('col.status'), STATUS_W) + header.join('  ')));
  return lines;
}

function row(app, item, focused, w) {
  const th = app.theme;
  const cursor = focused ? th.accentBold('❯') : ' ';
  const status = padEnd(app.t(`status.${item.status}`), STATUS_W);
  const statusCell = item.status === 'rejected' ? th.dim(status) : status;
  const title = fit(item.job.title, w.title);
  const sub = (s) => (focused ? s : th.dim(s));
  const cells = [focused ? th.accentBold(title) : title];
  if (w.comp) cells.push(sub(fit(item.job.company, w.comp)));
  if (w.when) cells.push(sub(fit(item.interviewAt ? shortWhen(item.interviewAt) : '', w.when)));
  cells.push(th.dim(fitStart(ago(item.updatedAt, app.now()), w.age)));
  return '  ' + cursor + ' ' + statusCell + cells.join('  ');
}

export function body(app, w, h) {
  const { theme: th, t } = app;
  const ui = app.trackerUi;
  const items = visible(app);

  if (!items.length) {
    const lines =
      app.tracker.counts().all === 0
        ? [t('tracker.empty'), th.dim(t('tracker.emptyHint'))]
        : [t('tracker.emptyFilter', { status: ui.filter === 'all' ? t('filter.all') : t(`status.${ui.filter}`) })];
    return emptyState(h, lines);
  }

  ui.cursor = Math.min(ui.cursor, items.length - 1);
  const note = items[ui.cursor].notes;
  const listH = note && h > 4 ? h - 2 : h; // keep a footer line for the focused note
  ui.scroll = scrollFor(ui.cursor, ui.scroll, listH, items.length);
  const c = columns(w);
  const rows = items.slice(ui.scroll, ui.scroll + listH).map((it, i) => row(app, it, ui.scroll + i === ui.cursor, c));
  if (listH < h) {
    while (rows.length < listH) rows.push('');
    rows.push('', '  ' + th.dim(truncate(`${t('tracker.note')}: ${note}`, w - 4)));
  }
  return rows;
}

export function hints() {
  return [
    ['hint.nav', 1],
    ['hint.open', 2],
    ['hint.move', 3],
    ['hint.note', 3],
    ['hint.interview', 3],
    ['hint.filter', 4],
    ['hint.reject', 5],
    ['hint.remove', 5],
    ['hint.browser', 6],
    ['hint.tabs', 4],
    ['hint.help', 2],
    ['hint.quit', 1],
  ];
}

export function onKey(app, key) {
  const ui = app.trackerUi;
  if (key.ctrl || key.meta) return false;
  if (key.name !== 'd') ui.confirm = null;

  const items = visible(app);
  if (navigate(ui, key, items.length, app.pageSize)) return true;

  const item = items[ui.cursor];
  const follow = (id) => {
    const idx = visible(app).findIndex((it) => it.id === id);
    if (idx >= 0) ui.cursor = idx;
  };

  switch (key.name) {
    case 'enter':
      if (item) app.openDetail(item.job);
      return true;
    case 'o':
      if (item) app.openJob(item.job);
      return true;
    case ']':
    case '[':
      if (item) {
        app.safely(() => app.tracker.move(item.id, key.name === ']' ? 1 : -1));
        const now = app.tracker.get(item.id);
        if (now) app.flash(app.t('flash.status', { status: app.t(`status.${now.status}`) }));
        follow(item.id);
      }
      return true;
    case 'n':
      if (item) app.editNote(item.job);
      return true;
    case 'i':
      if (item) app.editInterview(item.job);
      return true;
    case 'x':
      if (item) {
        app.markRejected(item.job);
        follow(item.id);
      }
      return true;
    case 'f': {
      ui.filter = FILTERS[(FILTERS.indexOf(ui.filter) + 1) % FILTERS.length];
      ui.cursor = 0;
      ui.scroll = 0;
      return true;
    }
    case 'd':
      if (!item) return true;
      if (ui.confirm === item.id) {
        app.safely(() => app.tracker.remove(item.id));
        ui.confirm = null;
        app.flash(app.t('flash.removed'));
      } else {
        ui.confirm = item.id;
        app.flash(app.t('tracker.confirm'));
      }
      return true;
    default:
      return false;
  }
}
