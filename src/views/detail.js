import { wrapText, truncate } from '../tui/ansi.js';
import { scrollKeys } from '../ui/list.js';
import { ago, htmlToText, formatWhen, distance } from '../util/text.js';

function build(app, cols) {
  const { theme: th, t } = app;
  const job = app.overlay.job;
  const w = Math.max(10, cols - 4);
  const lines = [];

  for (const l of wrapText(job.title, w)) lines.push('  ' + th.bold(l));
  const posted = ago(job.posted, app.now());
  const sub = [job.company, job.location, posted && `${posted}`].filter(Boolean).join(' · ');
  lines.push('  ' + th.dim(truncate(sub, w)));
  if (job.salary) lines.push('  ' + th.dim(truncate(`${t('detail.salary')}: ${job.salary}`, w)));
  if (job.matches?.length) lines.push('  ' + th.accent(truncate(`${t('detail.stacks')}: ${job.matches.join(' · ')}`, w)));
  if (job.tags?.length) lines.push('  ' + th.dim(truncate(job.tags.join(', '), w)));
  if (job.url) lines.push('  ' + th.dim(truncate(job.url, w)));
  const item = app.tracker.get(job.id);
  if (item?.interviewAt) {
    const d = distance(item.interviewAt, app.now());
    const rel = d ? ` (${t(d.past ? 'when.ago' : 'when.in', { t: d.text })})` : '';
    lines.push('  ' + th.bold(truncate(`${t('detail.interview')}: ${formatWhen(item.interviewAt)}${rel}`, w)));
  }
  if (item?.notes) for (const l of wrapText(`${t('detail.note')}: ${item.notes}`, w)) lines.push('  ' + th.bold(l));
  lines.push('');

  const text = htmlToText(job.description) || t('detail.noDescription');
  for (const l of wrapText(text, w)) lines.push('  ' + l);
  return lines;
}

function lines(app, cols) {
  const o = app.overlay;
  const item = app.tracker.get(o.job.id);
  const key = `${o.job.id}|${cols}|${app.t.lang}|${app.theme.color}|${item?.interviewAt}|${item?.notes}|${item?.status}`;
  if (o.cacheKey !== key) {
    o.lines = build(app, cols);
    o.cacheKey = key;
  }
  return o.lines;
}

export function top(app, w) {
  const { theme: th, t } = app;
  const o = app.overlay;
  lines(app, w);
  const item = app.tracker.get(o.job.id);
  const parts = [];
  if (item) parts.push(t(`status.${item.status}`));
  const total = o.lines.length;
  const h = app.pageSize;
  if (total > h) parts.push(`${Math.min(100, Math.round(((o.scroll + h) / total) * 100))}%`);
  return parts.length ? ['  ' + th.accentBold(parts[0]) + (parts[1] ? th.dim(' · ' + parts[1]) : ''), ''] : [];
}

export function body(app, cols, h) {
  const o = app.overlay;
  const all = lines(app, cols);
  o.scroll = Math.min(o.scroll, Math.max(0, all.length - h));
  return all.slice(o.scroll, o.scroll + h);
}

export function hints() {
  return [
    ['hint.scroll', 1],
    ['hint.back', 1],
    ['hint.save', 2],
    ['hint.applied', 3],
    ['hint.note', 3],
    ['hint.interview', 3],
    ['hint.browser', 2],
    ['hint.quit', 1],
  ];
}

export function onKey(app, key) {
  const o = app.overlay;
  if (key.ctrl || key.meta) return false;

  if (key.name === 'escape' || key.name === 'left' || key.name === 'backspace' || key.name === 'h') {
    app.overlay = null;
    return true;
  }
  if (scrollKeys(o, key, o.lines?.length ?? 0, app.pageSize)) return true;

  switch (key.name) {
    case 's':
      app.saveJob(o.job);
      return true;
    case 'a':
      app.markApplied(o.job);
      return true;
    case 'o':
      app.openJob(o.job);
      return true;
    case 'n':
      app.editNote(o.job);
      return true;
    case 'i':
      app.editInterview(o.job);
      return true;
    case 'x':
      app.markRejected(o.job);
      return true;
    default:
      return false;
  }
}
