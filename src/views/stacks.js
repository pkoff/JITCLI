import { navigate, scrollFor, emptyState } from '../ui/list.js';
import { parseStacks, MAX_STACKS } from '../stacks.js';

export function top(app) {
  const { theme: th, t } = app;
  return ['  ' + th.accentBold(t('stacks.heading', { n: app.config.stacks.length })), '  ' + th.dim(t('stacks.sub')), ''];
}

export function body(app, w, h) {
  const { theme: th, t } = app;
  const ui = app.stacksUi;
  const list = app.config.stacks;

  if (!list.length) return emptyState(h, [t('stacks.empty'), th.dim(t('stacks.emptyHint'))]);

  ui.cursor = Math.min(ui.cursor, list.length - 1);
  ui.scroll = scrollFor(ui.cursor, ui.scroll, h, list.length);
  return list.slice(ui.scroll, ui.scroll + h).map((stack, i) => {
    const focused = ui.scroll + i === ui.cursor;
    return '  ' + (focused ? th.accentBold('❯') : ' ') + ' ' + (focused ? th.accentBold(stack) : stack);
  });
}

export function hints(app) {
  return [
    ['hint.add', 1],
    ['hint.remove', 2],
    ['hint.findJobs', 1],
    ['hint.nav', 3],
    ['hint.tabs', 4],
    ['hint.help', 2],
    ['hint.quit', 1],
  ].filter(([key]) => app.config.stacks.length || key !== 'hint.remove');
}

export function onKey(app, key) {
  const ui = app.stacksUi;
  if (key.ctrl || key.meta) return false;
  if (key.name !== 'd') ui.confirm = null;
  const list = app.config.stacks;
  if (navigate(ui, key, list.length, app.pageSize)) return true;

  switch (key.name) {
    case 'a':
      app.askPrompt(app.t('prompt.stack'), '', (value) => {
        const added = parseStacks(value).filter((s) => !list.includes(s));
        if (!added.length) return;
        if (list.length + added.length > MAX_STACKS) return `max ${MAX_STACKS} stacks`;
        app.applyConfig({ stacks: [...list, ...added] });
        ui.cursor = app.config.stacks.length - 1;
        app.flash(app.t('flash.stackAdded', { names: added.join(', ') }));
      });
      return true;
    case 'd': {
      const stack = list[ui.cursor];
      if (!stack) return true;
      if (ui.confirm === stack) {
        app.applyConfig({ stacks: list.filter((s) => s !== stack) });
        ui.confirm = null;
        app.flash(app.t('flash.stackRemoved', { name: stack }));
      } else {
        ui.confirm = stack;
        app.flash(app.t('stacks.confirm'));
      }
      return true;
    }
    case 'enter':
      app.runForYou();
      return true;
    default:
      return false;
  }
}
