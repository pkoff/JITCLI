# JobInTerminal (JIT)

Search remote jobs, rank them by your stacks and track every application without leaving the terminal.

JIT is a minimal TUI: no boxes around content, no inverted bars, no heavy libraries. Just text,
`bold`, `dim` and one accent color that follows your terminal theme. The logo is a shell prompt
that spells the name: `❯ JIT▂`.

Launch screen:

```
                           ▀█▄        ██  ██  ██████
                             ██       ██  ██    ██
                           ▄█▀     ▀█▄█▀  ██    ██    ███

                       A minimal, terminal-native job hunter.
                     jobs · stacks · applications · interviews

            ❯ Search jobs, a stack or a company…
            ────────────────────────────────────────────────────────────


     enter search · tab browse · ctrl+f for you · ctrl+t tracker · ctrl+c quit
```

Jobs ranked by your stacks (`For you`):

```
  ▀█▄     ██ ██ ▀██▀
  ▄█▀   ▀▄█▀ ██  ██  ▄▄▄                                                  JobInTerminal v0.1.0
  ────────────────────────────────────────────────────────────────────────────────────────────

  ▌ Search            ❯ Search jobs, a stack or a company…
    Stacks (2)
                      For your stacks (2)
    Tracker (1)       rust · k8s · from Remotive
    Config                Title            Company               Match                     Age
                        ✓ Senior Rust En…  Acme Corp             rust                       2d
                      ❯   Platform Engin…  Initech               k8s                       2mo
```

Tracker with notes and interview dates:

```
  ▀█▄     ██ ██ ▀██▀
  ▄█▀   ▀▄█▀ ██  ██  ▄▄▄                                                  JobInTerminal v0.1.0
  ────────────────────────────────────────────────────────────────────────────────────────────

    Search            Tracker (3)
    Stacks            all 3 · saved 1 · applied 1 · interview 1 · offer 0 · rejected 0

  ▌ Tracker (3)         Status      Title             Company               Interview      Age
    Config            ❯ saved       Platform Engine…  Initech                               1m
                        applied     Backend Develop…  Globex Internationa…                  1m
                        interview   Senior Rust Eng…  Acme Corp             12-05 12:00     1m

  ↑↓ navigate · enter open · [/] status · n note · i interview · f filter · ? help · q quit
```

## Features

- **Search** several job sources at once (results are merged and de-duplicated)
- **Stacks**: list the technologies you care about; *For you* searches each one and ranks jobs by
  how strongly they mention them (title > tags > description)
- **Tracker**: `saved → applied → interview → offer / rejected`, with notes and interview dates;
  the launch screen reminds you of your next interview
- **Export** the tracker to CSV or JSON (`jit --export csv`)
- Offline friendly: results are cached and shown again if the network is down
- English interface by default, Brazilian Portuguese available (`pt-BR`)
- Opens job links in your default browser
- Linux and Windows, zero runtime dependencies
- Colors come from your terminal palette, so wallpaper-based themes (pywal, matugen, ...) recolor
  the accent and the logo automatically; `NO_COLOR` is respected and `--ascii` mode exists for fonts
  without Unicode symbols
- No telemetry. The only network traffic is the request to the job sources you enabled

## Requirements

- Node.js 20 or newer
- A terminal with ANSI/VT support (any common Linux terminal, Windows Terminal)

## Install

From source (works everywhere):

```sh
git clone https://github.com/pkoff/JobInTerminal.git
cd JobInTerminal
node bin/jit.js          # run directly
npm link                 # optional: installs the `jit` and `jobinterminal` commands
```

Packages for the AUR and npm are planned (see [ROADMAP.md](ROADMAP.md)).

## Usage

```sh
jit                      # start the app
jit --lang pt-BR         # Portuguese for this run
jit --accent magenta     # another accent color for this run
jit --ascii              # plain ASCII glyphs
jit --export csv > jobs.csv      # tracker as CSV (or json); add --out file to write a file
jit --paths              # show where config, data and cache live
```

On start JIT shows the launch screen and does **not** touch the network until you ask: type a
search and press `enter`, press `tab` to browse the latest jobs or `ctrl+f` for jobs matching your stacks.

### Keys

| Key | Action |
| --- | --- |
| `tab` / `shift+tab` / `1`-`4` | switch section (Search, Stacks, Tracker, Config) |
| `↑` `↓` / `j` `k` | move (also `pgup` `pgdn` `g` `G`) |
| `/` | new search (`enter` runs it, `esc` cancels); on the launch screen just start typing |
| `enter` | open job details |
| `s` | save job to the tracker |
| `f` | search by your stacks (*For you*) |
| `o` | open the job link in your browser |
| `r` | refresh, skipping the cache |
| `a` / `d` | stacks: add (comma separated) / remove (press twice) |
| `[` `]` | tracker: move status back / forward |
| `n` / `i` / `x` | tracker and job details: edit note / set interview date / mark rejected |
| `f` / `d` | tracker: cycle the status filter / remove (press twice) |
| `a` | job details: mark as applied |
| `t` | config: setup guide for the focused source (Adzuna) |
| `?` | help |
| `q` / `ctrl+c` | quit (`ctrl+c` only on the launch screen) |

Interview dates accept `YYYY-MM-DD HH:MM` or `DD/MM HH:MM` (time defaults to 09:00; an empty value clears it).
Setting a date moves a saved/applied job to *interview*.

## Job sources

Enable any combination in **Config**. At least one stays on.

| Source | Key needed | Notes |
| --- | --- | --- |
| [Remotive](https://remotive.com) | no | on by default; server-side search |
| [Arbeitnow](https://www.arbeitnow.com) | no | mostly Europe; the query is applied locally |
| [Remote OK](https://remoteok.com) | no | the query is applied locally; each job links back to Remote OK |
| [Adzuna](https://developer.adzuna.com) | free app id + key | many countries, including Brazil; in-app guide: Config → `t` |

Job listings belong to their sources; check each source's terms before redistributing the data.
JIT caches responses (60 minutes by default) to keep the number of requests low. Your Adzuna keys are
stored in the local config file and only sent to Adzuna.

## Configuration

Everything can be changed in the **Config** tab and is saved instantly. The file is plain JSON:

| Option | Values | Default |
| --- | --- | --- |
| `language` | `en`, `pt-BR`, `auto` (from `LANG`) | `en` |
| `accent` | `cyan`, `blue`, `green`, `magenta`, `yellow`, `red`, `white`, `bright-<name>`, a palette number `0-255`, or `#rrggbb` | `cyan` |
| `sources` | list of source ids: `remotive`, `arbeitnow`, `remoteok`, `adzuna` | `["remotive"]` |
| `stacks` | list of keywords, e.g. `["rust", "linux", "react"]` | `[]` |
| `providers.adzuna` | `{ "appId": "...", "appKey": "...", "country": "br" }` | unset |
| `cacheMinutes` | `0` disables the cache | `60` |
| `ascii` | `true` / `false` | `false` |

Named colors and palette numbers are *palette* colors, which is what lets terminal theming tools
recolor JIT. `#rrggbb` pins an exact color instead.

Locations (run `jit --paths` to print them):

| | Linux | Windows |
| --- | --- | --- |
| config | `~/.config/jobinterminal/config.json` | `%APPDATA%\JobInTerminal\config.json` |
| tracker | `~/.local/share/jobinterminal/tracker.json` | `%LOCALAPPDATA%\JobInTerminal\data\tracker.json` |
| cache | `~/.cache/jobinterminal/` | `%LOCALAPPDATA%\JobInTerminal\cache\` |

`XDG_*` variables are honored on Linux. `JIT_CONFIG_DIR`, `JIT_DATA_DIR` and `JIT_CACHE_DIR` override any location.

## Development

```sh
npm test                 # node:test, no dependencies to install
node bin/jit.js
```

Design rules (please keep them when contributing):

- Flat: no boxes around content, no inverted/background highlights (one dim rule under the header is the only line)
- Only `bold`, `dim` and ONE accent color
- No UI/layout libraries; one `stdout.write` per frame
- Every user-visible string goes through `src/i18n` (all languages must have the same keys)

[ROADMAP.md](ROADMAP.md) has the architecture map, the plan by parts and the current status.
Maintainer notes (in Portuguese): [docs/GITHUB.md](docs/GITHUB.md) explains how to publish the repository.

## License

MIT, see [LICENSE](LICENSE).
