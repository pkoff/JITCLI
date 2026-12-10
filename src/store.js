// Filesystem locations and JSON persistence (atomic writes).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function getPaths(env = process.env, platform = process.platform, home = os.homedir()) {
  let configDir;
  let dataDir;
  let cacheDir;
  if (platform === 'win32') {
    const roaming = env.APPDATA || path.join(home, 'AppData', 'Roaming');
    const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    configDir = path.join(roaming, 'JITCLI');
    dataDir = path.join(local, 'JITCLI', 'data');
    cacheDir = path.join(local, 'JITCLI', 'cache');
  } else {
    configDir = path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'jitcli');
    dataDir = path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'jitcli');
    cacheDir = path.join(env.XDG_CACHE_HOME || path.join(home, '.cache'), 'jitcli');
  }
  configDir = env.JITCLI_CONFIG_DIR || configDir;
  dataDir = env.JITCLI_DATA_DIR || dataDir;
  cacheDir = env.JITCLI_CACHE_DIR || cacheDir;
  return {
    configDir,
    dataDir,
    cacheDir,
    configFile: path.join(configDir, 'config.json'),
    dataFile: path.join(dataDir, 'tracker.json'),
  };
}

/** Read JSON; missing file => fallback; corrupt file => moved to *.bak and fallback. */
export function readJson(file, fallback) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
  try {
    return JSON.parse(raw);
  } catch {
    try {
      fs.renameSync(file, `${file}.bak`);
    } catch {
      /* ignore */
    }
    return fallback;
  }
}

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}

/** One-time move of data from the old "jobinterminal" folders to "jitcli". Never overwrites. */
export function migrateLegacy(env = process.env, platform = process.platform, home = os.homedir()) {
  const moved = [];
  const pairs = [];
  if (platform === 'win32') {
    const roaming = env.APPDATA || path.join(home, 'AppData', 'Roaming');
    const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    pairs.push([path.join(roaming, 'JobInTerminal'), path.join(roaming, 'JITCLI')]);
    pairs.push([path.join(local, 'JobInTerminal'), path.join(local, 'JITCLI')]);
  } else {
    for (const [v, d] of [['XDG_CONFIG_HOME', '.config'], ['XDG_DATA_HOME', path.join('.local', 'share')], ['XDG_CACHE_HOME', '.cache']]) {
      const base = env[v] || path.join(home, d);
      pairs.push([path.join(base, 'jobinterminal'), path.join(base, 'jitcli')]);
    }
  }
  for (const [from, to] of pairs) {
    try {
      if (fs.existsSync(from) && !fs.existsSync(to)) {
        fs.renameSync(from, to);
        moved.push(to);
      }
    } catch {
      /* ignore: migration is best effort */
    }
  }
  return moved;
}
