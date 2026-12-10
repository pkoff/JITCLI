// Application core: state, key dispatch, frame composition. Views live in ./views.
// `render()` is pure with respect to the terminal, so it can be tested without a TTY.

import { createTheme } from './tui/theme.js';
import { compactLogo, pixelLogo } from './tui/logo.js';
import { createI18n } from './i18n/index.js';
import { strWidth, padEnd, truncate, selectHints, clipAnsi, charWidth } from './tui/ansi.js';
import { renderHints } from './ui/list.js';
import { resolveSources } from './providers/index.js';
import { describeError } from './util/http.js';
import { parseWhen, formatWhen } from './util/text.js';
import { normalizeConfig } from './config.js';
import { dedupeJobs } from './search.js';
import { rankByStacks, MAX_SEARCHED } from './stacks.js';
import * as search from './views/search.js';
import * as stacks from './views/stacks.js';
import * as tracker from './views/tracker.js';
import * as config from './views/config.js';
import * as detail from './views/detail.js';
import * as help from './views/help.js';
import * as guide from './views/guide.js';
import * as home from './views/home.js';

export const TABS = ['search', 'stacks', 'tracker', 'config'];
const VIEWS = { search, stacks, tracker, config, detail, help, guide };
const SIDEBAR_W = 20;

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

export class App {
  constructor({
    screen,
    config: cfg,
    saveConfig = () => {},
    paths,
    tracker: trackerStore,
    searchService,
    openUrl,
    version = '0.0.0',
    colorEnabled = true,
    now = () => Date.now(),
    size,
  }) {
    this.screen = screen;
    this.config = cfg;
    this.persistConfig = saveConfig;
    this.paths = paths;
    this.tracker = trackerStore;
    this.searchService = searchService;
    this.openUrl = openUrl;
    this.version = version;
    this.colorEnabled = colorEnabled;
    this.now = now;
    this.size = size ?? (() => ({ cols: screen.cols, rows: screen.rows }));

    this.tab = 'search';
    this.overlay = null; // { name: 'detail' | 'help' | 'guide', ... }
    this.prompt = null; // { label, value, mask, onSubmit }
    this.pageSize = 10;
    this.tick = 0;
    this.message = null;
    this.closed = false;

    this.search = {
      mode: 'query', // 'query' | 'stacks'
      query: '',
      draft: '',
      editing: false,
      status: 'idle', // idle | loading | done | error
      error: '',
      jobs: [],
      cursor: 0,
      scroll: 0,
      at: 0,
      cached: false,
      stale: false,
      providerNames: '',
      failed: [],
      token: 0,
      ctrl: null,
      needsRun: false,
    };
    this.stacksUi = { cursor: 0, scroll: 0, confirm: null };
    this.trackerUi = { filter: 'all', cursor: 0, scroll: 0, confirm: null };
    this.configUi = { cursor: 0 };

    this.applyLook();
  }

  applyLook() {
    this.t = createI18n(this.config.language);
    this.theme = createTheme({ accent: this.config.accent, color: this.colorEnabled });
    this.screen.ascii = this.config.ascii;
  }

  // ---- rendering ---------------------------------------------------------

  currentView() {
    return this.overlay ? VIEWS[this.overlay.name] : VIEWS[this.tab];
  }

  /** Home = the launch screen: search tab with nothing to list yet. */
  isHome() {
    return this.tab === 'search' && !this.overlay && this.search.jobs.length === 0;
  }

  headerLines(cols, rows) {
    const th = this.theme;
    const name = `JobInTerminal v${this.version}`;
    if (rows >= 24 && cols >= 30) {
      const lines = pixelLogo(th, 'M').lines.map((l) => '  ' + l);
      const last = lines.length - 1;
      const gap = cols - 2 - strWidth(lines[last]) - name.length;
      if (gap >= 2) lines[last] += ' '.repeat(gap) + th.dim(name);
      return lines;
    }
    const left = '  ' + compactLogo(th);
    const room = cols - strWidth(left) - 4;
    return [room >= name.length ? left + '   ' + th.dim(name) : left];
  }

  navLine() {
    const th = this.theme;
    return (
      '  ' +
      TABS.map((id) => (id === this.tab ? th.accentBold(this.t(`nav.${id}`)) : th.dim(this.t(`nav.${id}`)))).join(th.dim(' · '))
    );
  }

  sidebarLines(h) {
    const th = this.theme;
    const item = (id, count) => {
      const active = this.tab === id;
      const text = truncate(this.t(`nav.${id}`) + (count ? ` (${count})` : ''), SIDEBAR_W - 6);
      return '  ' + (active ? th.accentBold('▌') : ' ') + ' ' + (active ? th.accentBold(text) : th.dim(text));
    };
    const rows = [
      item('search'),
      item('stacks', this.config.stacks.length),
      '',
      item('tracker', this.tracker.counts().all),
      item('config'),
    ];
    const out = rows.map((r) => padEnd(r, SIDEBAR_W));
    while (out.length < h) out.push(' '.repeat(SIDEBAR_W));
    return out.slice(0, h);
  }

  footerLine(view, cols) {
    const th = this.theme;
    if (this.message) return '  ' + this.message.text;
    if (this.prompt) {
      const p = this.prompt;
      const label = p.label + ':';
      const shown = p.mask ? '•'.repeat([...p.value].length) : p.value;
      const room = Math.max(1, cols - 6 - strWidth(label));
      return '  ' + th.accentBold(label) + ' ' + tail(shown, room) + th.accent('█');
    }
    const items = view.hints(this).map(([key, prio]) => ({ text: this.t(key), prio }));
    return '  ' + renderHints(th, selectHints(items, cols - 4));
  }

  render() {
    const { cols, rows } = this.size();
    const th = this.theme;
    const fitAll = (lines) => lines.map((l) => (strWidth(l) > cols ? clipAnsi(l, cols) : l));

    if (this.isHome()) {
      this.pageSize = Math.max(1, rows - 8);
      const frame = home.render(this, cols, rows);
      while (frame.length < rows) frame.push('');
      return fitAll(frame.slice(0, rows));
    }

    const header = this.headerLines(cols, rows);
    const bodyH = Math.max(1, rows - header.length - 4); // rule, blank, blank, footer
    const wide = cols >= 64;
    const w = wide ? cols - SIDEBAR_W : cols;
    const view = this.currentView();

    const nav = wide ? [] : [this.navLine()];
    const avail = Math.max(1, bodyH - nav.length);
    const topLines = view.top ? view.top(this, w, avail) : [];
    const h = Math.max(1, avail - topLines.length);
    this.pageSize = h;
    const content = [...nav, ...topLines, ...view.body(this, w, h)];
    const side = wide ? this.sidebarLines(bodyH) : null;

    const lines = [...header, '  ' + th.dim('─'.repeat(Math.max(0, cols - 4))), ''];
    for (let i = 0; i < bodyH; i++) lines.push((side ? side[i] : '') + (content[i] ?? ''));
    lines.push('', this.footerLine(view, cols));
    return fitAll(lines);
  }

  draw() {
    if (this.closed) return;
    this.screen.draw(this.render());
  }

  // ---- input -------------------------------------------------------------

  onKey(key) {
    if (this.closed) return;
    if (key.ctrl && key.name === 'c') return this.quit();
    if (this.prompt) {
      this.promptKey(key);
      return this.draw();
    }

    const view = this.isHome() ? search : this.currentView();
    if (view.onKey(this, key) || this.globalKey(key)) this.draw();
  }

  globalKey(key) {
    if (key.ctrl || key.meta) return false;
    switch (key.name) {
      case 'q':
        this.quit();
        return false;
      case '?':
        this.overlay = this.overlay?.name === 'help' ? null : { name: 'help', scroll: 0 };
        return true;
      case 'tab': {
        const i = TABS.indexOf(this.tab);
        this.setTab(TABS[(i + (key.shift ? TABS.length - 1 : 1)) % TABS.length]);
        return true;
      }
      case '1':
      case '2':
      case '3':
      case '4':
        this.setTab(TABS[Number(key.name) - 1]);
        return true;
      default:
        return false;
    }
  }

  setTab(id) {
    this.tab = id;
    this.overlay = null;
    this.trackerUi.confirm = null;
    this.stacksUi.confirm = null;
    this.search.editing = false;
    if (id === 'search' && this.search.needsRun) this.runSearch();
  }

  openDetail(job) {
    this.overlay = { name: 'detail', job, scroll: 0 };
  }

  openGuide(provider) {
    this.overlay = { name: 'guide', provider, scroll: 0 };
  }

  // ---- one-line prompt (notes, dates, stacks, keys) ----------------------

  /** onSubmit(value) may return an error string to keep the prompt open. */
  askPrompt(label, value, onSubmit, { mask = false } = {}) {
    this.message = null; // a stale flash must not hide the prompt
    this.prompt = { label, value: String(value ?? ''), mask, onSubmit };
  }

  promptKey(key) {
    const p = this.prompt;
    if (key.name === 'enter') {
      const err = p.onSubmit(p.value.trim());
      if (err) return this.flash(err, 3500);
      this.prompt = null;
    } else if (key.name === 'escape') {
      this.prompt = null;
    } else if (key.name === 'backspace') {
      p.value = [...p.value].slice(0, -1).join('');
    } else if (key.ctrl && key.name === 'u') {
      p.value = '';
    } else if ((key.char || key.name === 'space') && !key.ctrl && !key.meta) {
      p.value += key.char;
    }
  }

  // ---- actions -----------------------------------------------------------

  flash(text, ms = 2500) {
    this.message = { text };
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => {
      this.message = null;
      this.draw();
    }, ms);
    this.msgTimer.unref?.();
  }

  /** Run a storage mutation; report failures in the footer instead of crashing. */
  safely(fn) {
    try {
      return fn();
    } catch (err) {
      this.flash(this.t('flash.saveFail', { error: err.message }), 4000);
      return null;
    }
  }

  saveJob(job) {
    if (this.tracker.has(job.id)) return this.flash(this.t('flash.already'));
    if (this.safely(() => this.tracker.add(job))) this.flash(this.t('flash.saved'));
  }

  /** Make sure a job is in the tracker (saved), returning its tracker item. */
  ensureTracked(job) {
    return this.tracker.get(job.id) ?? this.safely(() => this.tracker.add(job));
  }

  markApplied(job) {
    const done = this.safely(() =>
      this.tracker.has(job.id) ? this.tracker.setStatus(job.id, 'applied') : this.tracker.add(job, 'applied'),
    );
    if (done) this.flash(this.t('flash.status', { status: this.t('status.applied') }));
  }

  markRejected(job) {
    if (this.ensureTracked(job) && this.safely(() => this.tracker.setStatus(job.id, 'rejected'))) {
      this.flash(this.t('flash.status', { status: this.t('status.rejected') }));
    }
  }

  editNote(job) {
    const item = this.ensureTracked(job);
    if (!item) return;
    this.askPrompt(this.t('prompt.note'), item.notes, (value) => {
      if (this.safely(() => this.tracker.setNote(job.id, value))) this.flash(this.t('flash.noteSaved'));
    });
  }

  editInterview(job) {
    const item = this.ensureTracked(job);
    if (!item) return;
    this.askPrompt(this.t('prompt.interview'), item.interviewAt ? formatWhen(item.interviewAt) : '', (value) => {
      const parsed = parseWhen(value, this.now());
      if (!parsed.ok) return this.t('prompt.badDate');
      if (this.safely(() => this.tracker.setInterview(job.id, parsed.value))) {
        this.flash(parsed.value ? this.t('flash.interviewSet', { when: formatWhen(parsed.value) }) : this.t('flash.interviewCleared'));
      }
    });
  }

  async openJob(job) {
    if (!job.url) return this.flash(this.t('flash.noUrl'));
    this.flash(this.t('flash.opening'));
    const ok = await this.openUrl(job.url);
    if (!ok) this.flash(this.t('flash.openFail'));
    this.draw();
  }

  applyConfig(patch) {
    const prev = this.config;
    this.config = normalizeConfig({ ...prev, ...patch });
    this.safely(() => this.persistConfig(this.config));
    this.applyLook();
    const changed = (k) => JSON.stringify(prev[k]) !== JSON.stringify(this.config[k]);
    if (changed('sources') || changed('providers')) {
      this.search.ctrl?.abort();
      this.search.token++;
      Object.assign(this.search, { jobs: [], status: 'idle', needsRun: true, cursor: 0, scroll: 0 });
      this.stopSpinner();
    }
  }

  startSpinner() {
    if (this.spinner) return;
    this.spinner = setInterval(() => {
      this.tick++;
      this.draw();
    }, 350);
    this.spinner.unref?.();
  }

  stopSpinner() {
    clearInterval(this.spinner);
    this.spinner = null;
  }

  /** "For you": search every stack on every enabled source, then rank by how well jobs match. */
  runForYou() {
    if (!this.config.stacks.length) {
      this.setTab('stacks');
      return this.flash(this.t('flash.noStacks'));
    }
    const s = this.search;
    Object.assign(s, { mode: 'stacks', query: '', draft: '', editing: false, needsRun: false });
    this.setTab('search');
    this.runSearch();
  }

  async fetchJobs({ force, signal }) {
    const providers = resolveSources(this.config.sources);
    const opts = {
      force,
      ttlMs: this.config.cacheMinutes * 60000,
      signal,
      configFor: (id) => this.config.providers?.[id] ?? {},
    };
    const s = this.search;
    if (s.mode !== 'stacks') return this.searchService.searchMany(providers, s.query, opts);

    const wanted = this.config.stacks.slice(0, MAX_SEARCHED);
    const settled = await Promise.allSettled(wanted.map((st) => this.searchService.searchMany(providers, st, opts)));
    const ok = settled.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (!ok.length) throw settled[0].reason;
    return {
      jobs: rankByStacks(dedupeJobs(ok.flatMap((r) => r.jobs)), wanted),
      at: Math.min(...ok.map((r) => r.at)),
      cached: ok.every((r) => r.cached),
      stale: ok.some((r) => r.stale),
      providers: [...new Set(ok.flatMap((r) => r.providers))],
      errors: [...new Map(ok.flatMap((r) => r.errors).map((e) => [e.provider, e])).values()],
    };
  }

  async runSearch({ force = false } = {}) {
    const s = this.search;
    s.ctrl?.abort();
    const ctrl = new AbortController();
    s.ctrl = ctrl;
    const token = ++s.token;
    Object.assign(s, { status: 'loading', error: '', needsRun: false });
    this.startSpinner();
    this.draw();

    try {
      const res = await this.fetchJobs({ force, signal: ctrl.signal });
      if (token !== s.token) return;
      Object.assign(s, {
        jobs: res.jobs,
        at: res.at,
        cached: res.cached,
        stale: res.stale,
        providerNames: res.providers.join(', '),
        failed: res.errors,
        status: 'done',
        cursor: 0,
        scroll: 0,
      });
    } catch (err) {
      if (token !== s.token) return;
      Object.assign(s, { status: 'error', error: describeError(err), jobs: [], failed: [] });
    } finally {
      if (token === s.token) {
        this.stopSpinner();
        this.draw();
      }
    }
  }

  // ---- lifecycle ---------------------------------------------------------

  run() {
    this.exit = new Promise((resolve) => {
      this.resolveExit = resolve;
    });
    this.screen.start({ onKey: (k) => this.onKey(k), onResize: () => this.draw() });
    this.draw();
    return this.exit.then(() => this.screen.stop());
  }

  quit() {
    if (this.closed) return;
    this.closed = true;
    this.search.ctrl?.abort();
    this.stopSpinner();
    clearTimeout(this.msgTimer);
    this.resolveExit?.();
  }
}
