import { padEnd, truncate } from '../tui/ansi.js';
import { listProviders, getProvider } from '../providers/index.js';
import { navigate, scrollFor } from '../ui/list.js';

const ACCENTS = ['cyan', 'blue', 'green', 'magenta', 'yellow', 'red', 'white'];

function items(app) {
  const { t, config } = app;
  const adzuna = config.providers.adzuna ?? {};
  const adzunaProvider = getProvider('adzuna');
  const setAdzuna = (key) => (value) => {
    const next = { ...adzuna, [key]: value };
    if (!value) delete next[key];
    app.applyConfig({ providers: { ...config.providers, adzuna: next } });
  };

  const sources = listProviders().map((p, i) => ({
    id: `src:${p.id}`,
    kind: 'toggle',
    section: i === 0 ? 'cfg.section.sources' : null,
    label: p.name + (p.requiresKey ? ` (${t('cfg.needsKey')})` : ''),
    value: config.sources.includes(p.id),
    provider: p,
  }));

  return [
    {
      id: 'language',
      kind: 'cycle',
      label: t('cfg.language'),
      values: ['en', 'pt-BR', 'auto'],
      value: config.language,
      show: (v) => (v === 'auto' ? t('cfg.auto') : v === 'en' ? 'English' : 'Português (BR)'),
    },
    { id: 'accent', kind: 'cycle', label: t('cfg.accent'), values: ACCENTS, value: config.accent, show: String },
    {
      id: 'cacheMinutes',
      kind: 'cycle',
      label: t('cfg.cache'),
      values: [0, 15, 60, 180, 720],
      value: config.cacheMinutes,
      show: (v) => (v === 0 ? t('cfg.off') : t('cfg.minutes', { n: v })),
    },
    { id: 'ascii', kind: 'cycle', label: t('cfg.ascii'), values: [false, true], value: config.ascii, show: (v) => (v ? t('cfg.on') : t('cfg.off')) },
    ...sources,
    {
      id: 'adzunaId',
      kind: 'text',
      section: 'cfg.section.adzuna',
      label: t('cfg.adzunaId'),
      value: adzuna.appId ?? '',
      prompt: 'prompt.adzunaId',
      set: setAdzuna('appId'),
      provider: adzunaProvider,
    },
    {
      id: 'adzunaKey',
      kind: 'text',
      label: t('cfg.adzunaKey'),
      value: adzuna.appKey ?? '',
      mask: true,
      prompt: 'prompt.adzunaKey',
      set: setAdzuna('appKey'),
      provider: adzunaProvider,
    },
    {
      id: 'adzunaCountry',
      kind: 'text',
      label: t('cfg.adzunaCountry'),
      value: adzuna.country ?? '',
      prompt: 'prompt.country',
      validate: (v) => (!v || /^[a-z]{2}$/i.test(v) ? null : t('prompt.badCountry')),
      set: (v) => setAdzuna('country')(v.toLowerCase()),
      provider: adzunaProvider,
    },
  ];
}

export function top(app) {
  const { theme: th, t } = app;
  return ['  ' + th.accentBold(t('cfg.heading')), '  ' + th.dim(t('cfg.note')), ''];
}

function valueText(app, it) {
  const { theme: th, t } = app;
  if (it.kind === 'cycle') return it.show(it.value);
  if (it.kind === 'toggle') return it.value ? t('cfg.on') : t('cfg.off');
  if (!it.value) return th.dim(t('cfg.notSet'));
  return it.mask ? '•'.repeat(Math.min(12, [...it.value].length)) : it.value;
}

export function body(app, w, h) {
  const { theme: th, t, paths } = app;
  const ui = app.configUi;
  const list = items(app);
  ui.cursor = Math.min(ui.cursor, list.length - 1);

  const lines = [];
  let focusLine = 0;
  list.forEach((it, i) => {
    if (it.section) {
      lines.push('');
      lines.push('  ' + th.dim(t(it.section)));
    }
    const focused = i === ui.cursor;
    if (focused) focusLine = lines.length;
    const label = padEnd(truncate(it.label, 28), 30);
    const raw = valueText(app, it);
    const value = focused || (it.kind === 'toggle' && it.value) ? th.accentBold(raw) : raw;
    lines.push('  ' + (focused ? th.accentBold('❯') : ' ') + ' ' + (focused ? th.bold(label) : label) + value);
  });
  lines.push('');
  const room = Math.max(10, w - 4 - 12);
  for (const [k, p] of [
    ['cfg.fileConfig', paths.configFile],
    ['cfg.fileData', paths.dataFile],
    ['cfg.fileCache', paths.cacheDir],
  ]) {
    lines.push('  ' + th.dim(padEnd(t(k), 12) + truncate(p, room)));
  }

  ui.scroll = scrollFor(focusLine, ui.scroll ?? 0, h, lines.length);
  return lines.slice(ui.scroll, ui.scroll + h);
}

export function hints() {
  return [
    ['hint.nav', 1],
    ['hint.change', 1],
    ['hint.guide', 2],
    ['hint.tabs', 3],
    ['hint.help', 2],
    ['hint.quit', 1],
  ];
}

export function onKey(app, key) {
  if (key.ctrl || key.meta) return false;
  const ui = app.configUi;
  const list = items(app);
  if (navigate(ui, key, list.length)) return true;

  const it = list[ui.cursor];
  if (key.name === 't') {
    if (it.provider?.requiresKey) app.openGuide(it.provider);
    return true;
  }

  let dir = 0;
  if (key.name === 'right' || key.name === 'enter' || key.name === 'space' || key.name === 'l') dir = 1;
  else if (key.name === 'left' || key.name === 'h') dir = -1;
  if (!dir) return false;

  if (it.kind === 'cycle') {
    const idx = it.values.indexOf(it.value);
    app.applyConfig({ [it.id]: it.values[idx < 0 ? 0 : (idx + dir + it.values.length) % it.values.length] });
  } else if (it.kind === 'toggle') {
    const id = it.provider.id;
    const next = it.value ? app.config.sources.filter((s) => s !== id) : [...app.config.sources, id];
    if (!next.length) app.flash(app.t('cfg.lastSource'));
    else app.applyConfig({ sources: next });
  } else {
    app.askPrompt(app.t(it.prompt), it.value, (value) => {
      const err = it.validate?.(value);
      if (err) return err;
      it.set(value);
    }, { mask: it.mask });
  }
  return true;
}
