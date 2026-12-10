import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { App } from '../src/app.js';
import { Tracker } from '../src/tracker.js';
import { normalizeConfig } from '../src/config.js';
import { FileCache } from '../src/cache.js';
import { SearchService } from '../src/search.js';
import { stripAnsi } from '../src/tui/ansi.js';
import { parseKeys } from '../src/tui/keys.js';

export const NOW = Date.parse('2026-12-02T12:00:00Z');

export const JOBS = [
  { id: 'fake:1', provider: 'fake', title: 'Senior Rust Engineer', company: 'Acme Corp', location: 'Worldwide', remote: true, url: 'https://example.com/1', posted: '2026-11-30T10:00:00Z', salary: '$120k - $150k', tags: ['rust', 'backend'], description: '<p>Build <b>fast</b> things.</p><ul><li>Rust</li><li>Linux</li></ul>' },
  { id: 'fake:2', provider: 'fake', title: 'Backend Developer with a really long title that must be truncated nicely', company: 'Globex International Holdings', location: 'Brazil / LATAM', remote: true, url: 'https://example.com/2', posted: '2026-11-25T10:00:00Z', salary: '', tags: [], description: '' },
  { id: 'fake:3', provider: 'fake', title: 'Platform Engineer', company: 'Initech', location: 'Europe', remote: true, url: '', posted: '2026-10-01T10:00:00Z', salary: '', tags: ['k8s'], description: 'Plain text description. '.repeat(60) },
];

export const fakeProvider = (jobs = JOBS) => ({
  id: 'remotive', // registry id, so getProvider() in App resolves; behaviour is swapped via searchService
  name: 'Fake',
  search: async () => jobs,
});

export function makeApp({ cols = 80, rows = 24, jobs = JOBS, config = {}, color = false, openUrl = async () => true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jitcli-test-'));
  const screen = { cols, rows, ascii: false, drawn: null, start() {}, stop() {}, draw(l) { this.drawn = l; } };
  const cache = new FileCache(path.join(dir, 'cache'), { now: () => NOW });
  const provider = fakeProvider(jobs);
  const searchService = new SearchService({ cache, now: () => NOW });
  // route every provider lookup to the fake one
  const realSearch = searchService.search.bind(searchService);
  searchService.search = (_p, q, opts) => realSearch(provider, q, opts);

  const app = new App({
    screen,
    config: normalizeConfig(config),
    saveConfig: () => {},
    paths: { configFile: path.join(dir, 'config.json'), dataFile: path.join(dir, 'tracker.json'), cacheDir: path.join(dir, 'cache') },
    tracker: new Tracker(path.join(dir, 'tracker.json'), { now: () => NOW }),
    searchService,
    openUrl,
    version: '0.1.0',
    colorEnabled: color,
    now: () => NOW,
    size: () => ({ cols: screen.cols, rows: screen.rows }),
  });
  app.press = (input) => { for (const k of parseKeys(input)) app.onKey(k); };
  app.text = () => app.render().map(stripAnsi);
  return app;
}

export const tick = () => new Promise((r) => setTimeout(r, 10));
