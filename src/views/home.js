// Home / splash screen (shown on start and whenever a search has no results):
// centered logo, tagline and the search input — like TORLINK's launch screen.

import { center, truncate } from '../tui/ansi.js';
import { distance } from '../util/text.js';
import { pixelLogo, compactLogo } from '../tui/logo.js';
import { selectHints } from '../tui/ansi.js';
import { renderHints } from '../ui/list.js';
import { inputText } from './search.js';

export function hints() {
  return [
    ['hint.homeSearch', 1],
    ['hint.homeBrowse', 1],
    ['hint.homeForYou', 2],
    ['hint.homeTracker', 3],
    ['hint.homeQuit', 1],
  ];
}

function statusLines(app) {
  const { theme: th, t } = app;
  const s = app.search;
  if (s.status === 'loading') return [th.dim(t('search.loading') + '.'.repeat((app.tick % 3) + 1))];
  if (s.status === 'error') return [t('search.error'), th.dim(`${s.error} · ${t('home.retry')}`)];
  if (s.status === 'done') return [s.mode === 'stacks' ? t('search.noneStacks') : s.query ? t('search.none', { q: s.query }) : t('search.noneAny')];
  return [''];
}

export function render(app, cols, rows) {
  const { theme: th, t } = app;
  const size = rows >= 21 ? 'L' : rows >= 15 ? 'M' : null;
  const logo = size ? pixelLogo(th, size).lines : [compactLogo(th)];

  const W = Math.max(10, Math.min(60, cols - 6));
  const pad = ' '.repeat(Math.max(0, Math.floor((cols - W) / 2)));

  const lines = logo.map((l) => center(l, cols));
  lines.push('');
  lines.push(center(truncate(t('home.tagline'), cols - 2), cols));
  if (rows >= 17) lines.push(center(th.dim(truncate(t('home.sub'), cols - 2)), cols));
  lines.push('');
  lines.push(pad + inputText(app, W, true));
  lines.push(pad + th.dim('─'.repeat(W)));
  for (const l of statusLines(app)) lines.push(center(l, cols));
  const next = app.tracker.nextInterview(app.now());
  if (next && rows >= 19) {
    const d = distance(next.interviewAt, app.now());
    const when = t('when.in', { t: d?.text ?? '' });
    lines.push(center(th.dim(truncate(t('home.next', { title: next.job.title, company: next.job.company, when }), cols - 4)), cols));
  }
  lines.push('');
  const items = hints().map(([key, prio]) => ({ text: t(key), prio }));
  lines.push(center(renderHints(th, selectHints(items, cols - 4)), cols));

  const top = Math.max(0, Math.floor((rows - lines.length) / 2) - 1);
  return [...Array(top).fill(''), ...lines];
}
