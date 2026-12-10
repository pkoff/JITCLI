import test from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, tick, JOBS } from './helpers.js';
import { strWidth, stripAnsi } from '../src/tui/ansi.js';

const loaded = async (opts) => {
  const app = makeApp(opts);
  await app.runSearch();
  await tick();
  return app;
};

test('every frame line fits the terminal width, at many sizes and views', async () => {
  for (const [cols, rows] of [[80, 24], [120, 40], [50, 14], [40, 10], [30, 8], [20, 6]]) {
    for (const color of [false, true]) {
      const app = await loaded({ cols, rows, color });
      for (const keys of ['', '\r', '?', 'sj', '2', '3', '4', '/rust', 'HOME']) {
        const a = await loaded({ cols, rows, color });
        if (keys === 'HOME') a.search.jobs = []; // launch screen
        else a.press(keys);
        const frame = a.render();
        assert.equal(frame.length, rows, `rows for ${cols}x${rows} keys=${JSON.stringify(keys)}`);
        for (const line of frame) assert.ok(strWidth(line) <= cols, `width ${strWidth(line)} > ${cols}: ${stripAnsi(line)}`);
      }
      assert.ok(app);
    }
  }
});

test('search shows results, moves the cursor, and shows the detail view', async () => {
  const app = await loaded();
  assert.match(app.text().join('\n'), /Senior Rust Engineer/);
  app.press('j');
  assert.equal(app.search.cursor, 1);
  app.press('G');
  assert.equal(app.search.cursor, JOBS.length - 1);
  app.press('g\r');
  assert.equal(app.overlay.name, 'detail');
  assert.match(app.text().join('\n'), /Build fast things\./);
  app.press('\x1b');
  assert.equal(app.overlay, null);
});

test('saving, status moves, filter and removal in the tracker', async () => {
  const app = await loaded();
  app.press('s');
  assert.equal(app.tracker.counts().saved, 1);
  app.press('s'); // already saved
  assert.equal(app.tracker.counts().all, 1);
  app.press('3');
  assert.equal(app.tab, 'tracker');
  app.press(']');
  assert.equal(app.tracker.list()[0].status, 'applied');
  app.press('f'); // filter -> saved (item is now "applied", so empty)
  assert.match(app.text().join('\n'), /no jobs with status "saved"/);
  app.press('f'); // filter -> applied
  assert.match(app.text().join('\n'), /Senior Rust/);
  app.press('d');
  assert.equal(app.tracker.counts().all, 1); // needs confirmation
  app.press('d');
  assert.equal(app.tracker.counts().all, 0);
});

test('inline search input edits the query and re-runs the search', async () => {
  const app = await loaded();
  app.press('/');
  assert.equal(app.search.editing, true);
  app.press('rust');
  app.press('\x7f');
  assert.equal(app.search.draft, 'rus');
  assert.match(app.text().join('\n'), /❯ rus█/);
  app.press('\r');
  assert.equal(app.search.editing, false);
  assert.equal(app.search.query, 'rus');
  await tick();
  assert.equal(app.search.status, 'done');
});

test('typing global shortcuts inside the input does not trigger them', async () => {
  const app = await loaded();
  app.press('/q?1');
  assert.equal(app.closed, false);
  assert.equal(app.overlay, null);
  assert.equal(app.search.draft, 'q?1');
});

test('tabs cycle with tab / shift+tab / digits; help toggles', async () => {
  const app = await loaded();
  app.press('\t');
  assert.equal(app.tab, 'stacks');
  app.press('\t');
  assert.equal(app.tab, 'tracker');
  app.press('\x1b[Z');
  assert.equal(app.tab, 'stacks');
  app.press('1');
  assert.equal(app.tab, 'search');
  app.press('4');
  assert.equal(app.tab, 'config');
  app.press('?');
  assert.equal(app.overlay.name, 'help');
  app.press('?');
  assert.equal(app.overlay, null);
});

test('q and ctrl+c quit', async () => {
  const a = await loaded();
  a.press('q');
  assert.equal(a.closed, true);
  const b = await loaded();
  b.press('\x03');
  assert.equal(b.closed, true);
});

test('config: language switches live, accent and cache cycle, ascii applies to the screen', async () => {
  const app = await loaded();
  app.press('4');
  app.press('\r'); // language en -> pt-BR
  assert.equal(app.config.language, 'pt-BR');
  assert.match(app.text().join('\n'), /Candidaturas/);
  app.press('j\r'); // accent cyan -> blue
  assert.equal(app.config.accent, 'blue');
  app.press('j\r'); // cache 60 -> 180
  assert.equal(app.config.cacheMinutes, 180);
  app.press('j\r'); // ascii on
  assert.equal(app.config.ascii, true);
  assert.equal(app.screen.ascii, true);
});

test('errors render a friendly message on the home screen', async () => {
  const app = makeApp();
  app.searchService.search = async () => { throw new Error('network down'); };
  await app.runSearch();
  const text = app.text().join('\n');
  assert.match(text, /could not fetch jobs/);
  assert.match(text, /network down/);
  assert.match(text, /press enter to try again/);
});

test('opening a job calls the opener; jobs without a link do not', async () => {
  const opened = [];
  const app = await loaded({ openUrl: async (u) => (opened.push(u), true) });
  app.press('o');
  await tick();
  assert.deepEqual(opened, ['https://example.com/1']);
  app.press('G'); // job 3 has no url
  app.press('o');
  await tick();
  assert.equal(opened.length, 1);
  assert.match(app.text().at(-1), /no link/);
});

test('NO_COLOR mode emits no color codes but still bold/dim', async () => {
  const app = await loaded({ color: false });
  const raw = app.render().join('\n');
  assert.doesNotMatch(raw, /\x1b\[(3[0-7]|9[0-7]|38;)/);
});

test('with colors on, the accent is a palette color (follows terminal theme)', async () => {
  const app = await loaded({ color: true });
  assert.match(app.render().join('\n'), /\x1b\[1;36m/); // default accent = ANSI cyan slot
  app.press('4j\r'); // config -> accent: cyan -> blue
  assert.match(app.render().join('\n'), /\x1b\[1;34m/);
});

test('launch screen: starts on the home view without any network call', async () => {
  const app = makeApp();
  assert.equal(app.isHome(), true);
  const text = app.text().join('\n');
  assert.match(text, /A minimal, terminal-native job hunter\./);
  assert.match(text, /▀█▄/);
  assert.match(text, /enter search · tab browse · ctrl\+f for you · ctrl\+t tracker · ctrl\+c quit/);
  assert.equal(app.search.status, 'idle');
});

test('home: typing + enter searches; tab browses latest; ctrl+t opens tracker', async () => {
  const app = makeApp();
  app.press('q?1'); // letters are text here, not shortcuts
  assert.equal(app.search.draft, 'q?1');
  assert.equal(app.closed, false);
  app.press('\x7f\x7f\x7f');
  app.press('rust\r');
  await tick(); await tick();
  assert.equal(app.search.query, 'rust');
  assert.equal(app.isHome(), false);
  assert.match(app.text().join('\n'), /Results for "rust" \(3\)/);

  const b = makeApp();
  b.press('\t');
  await tick(); await tick();
  assert.equal(b.isHome(), false);
  assert.match(b.text().join('\n'), /Latest jobs \(3\)/);

  const c = makeApp();
  c.press('\x14');
  assert.equal(c.tab, 'tracker');
});

test('zero results fall back to the home screen with a message', async () => {
  const app = makeApp({ jobs: [] });
  app.press('zzz\r');
  await tick(); await tick();
  assert.equal(app.isHome(), true);
  assert.match(app.text().join('\n'), /no results for "zzz"/);
});

test('sidebar highlights the active section; narrow terminals use a tab line', async () => {
  const wide = await loaded({ cols: 100, rows: 30 });
  wide.press('s3');
  const text = wide.text().join('\n');
  assert.match(text, /▌ Tracker \(1\)/);
  assert.match(text, /  Search/);
  const narrow = await loaded({ cols: 50, rows: 30 });
  assert.match(narrow.text().join('\n'), /Search · Stacks · Tracker · Config/);
});

test('header logo adapts to terminal height', async () => {
  const tall = await loaded({ cols: 100, rows: 30 });
  assert.match(tall.text()[0], /▀█▄/);
  const short = await loaded({ cols: 100, rows: 16 });
  assert.doesNotMatch(short.text()[0], /▀█▄/);
  assert.match(short.text()[0], /❯ JIT/);
});

test('footer highlights keys (accent) and dims labels', async () => {
  const app = await loaded({ color: true });
  const footer = app.render().at(-1);
  assert.match(footer, /\x1b\[36m↑↓\x1b\[39m \x1b\[2mnavigate\x1b\[22m/);
});
