// CLI entry: argument parsing, wiring, and starting the app.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Screen } from './tui/screen.js';
import { colorSupported } from './tui/theme.js';
import { App } from './app.js';
import { getPaths, migrateLegacy } from './store.js';
import { loadConfig, saveConfig, normalizeConfig } from './config.js';
import { Tracker } from './tracker.js';
import { FileCache } from './cache.js';
import { SearchService } from './search.js';
import { openUrl } from './util/open.js';
import { toCsv, toJson } from './export.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const VERSION = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')).version;

const HELP = `JITCLI v${VERSION}
Search jobs and track applications without leaving your terminal.

Usage: jitcli [options]

Options:
  --lang <en|pt-BR|auto>   interface language for this run
  --accent <color>         accent color for this run (name, 0-255, or #rrggbb)
  --ascii                  use plain ASCII glyphs (for fonts without Unicode symbols)
  --no-color               disable colors (NO_COLOR is also respected)
  --export <csv|json>      print your tracker as CSV or JSON and exit (add --out <file> to save it)
  --paths                  print config / data / cache locations and exit
  -v, --version            print version and exit
  -h, --help               show this help

Inside the app press ? for the key bindings.
`;

export function parseArgs(argv) {
  const out = { overrides: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case '-h':
      case '--help':
        out.help = true;
        break;
      case '-v':
      case '--version':
        out.version = true;
        break;
      case '--paths':
        out.paths = true;
        break;
      case '--export':
        out.export = argv[++i];
        break;
      case '--out':
        out.out = argv[++i];
        break;
      case '--ascii':
        out.overrides.ascii = true;
        break;
      case '--no-color':
        out.noColor = true;
        break;
      case '--lang':
        out.overrides.language = argv[++i];
        break;
      case '--accent':
        out.overrides.accent = argv[++i];
        break;
      default:
        out.unknown = a;
    }
  }
  return out;
}

export async function main(argv) {
  const args = parseArgs(argv);
  if (args.unknown) {
    console.error(`jitcli: unknown option "${args.unknown}"\n\n${HELP}`);
    process.exit(2);
  }
  if (args.help) return void process.stdout.write(HELP);
  if (args.version) return void console.log(VERSION);

  migrateLegacy();
  const paths = getPaths();
  if (args.paths) {
    console.log(`config  ${paths.configFile}\ntracker ${paths.dataFile}\ncache   ${paths.cacheDir}`);
    return;
  }

  if (args.export !== undefined) {
    if (!['csv', 'json'].includes(args.export)) {
      console.error('jitcli: --export needs "csv" or "json"');
      process.exit(2);
    }
    const items = new Tracker(paths.dataFile).list();
    const text = args.export === 'csv' ? toCsv(items) : toJson(items);
    if (args.out) {
      fs.writeFileSync(args.out, text, 'utf8');
      console.error(`${items.length} item(s) written to ${args.out}`);
    } else {
      process.stdout.write(text);
    }
    return;
  }

  if (Number(process.versions.node.split('.')[0]) < 20) {
    console.error(`JITCLI needs Node.js 20 or newer (found ${process.versions.node}).`);
    process.exit(1);
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('JITCLI needs an interactive terminal (TTY).');
    process.exit(1);
  }

  // CLI overrides apply to this run only; they are never written to the config file.
  const stored = loadConfig(paths.configFile);
  const config = normalizeConfig({ ...stored, ...args.overrides });
  const persist = (cfg) => saveConfig(paths.configFile, { ...cfg, ...pickPersisted(stored, args.overrides, cfg) });

  const screen = new Screen({ ascii: config.ascii });
  const app = new App({
    screen,
    config,
    saveConfig: persist,
    paths,
    tracker: new Tracker(paths.dataFile),
    searchService: new SearchService({ cache: new FileCache(paths.cacheDir) }),
    openUrl,
    version: VERSION,
    colorEnabled: !args.noColor && colorSupported(),
  });

  await app.run();
  process.exit(0);
}

/** Keep values that were only overridden on the CLI out of the saved file. */
function pickPersisted(stored, overrides, current) {
  const keep = {};
  for (const key of Object.keys(overrides)) {
    if (current[key] === overrides[key]) keep[key] = stored[key];
  }
  return keep;
}
