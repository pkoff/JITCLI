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
    configDir = path.join(roaming, 'JobInTerminal');
    dataDir = path.join(local, 'JobInTerminal', 'data');
    cacheDir = path.join(local, 'JobInTerminal', 'cache');
  } else {
    configDir = path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'jobinterminal');
    dataDir = path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'jobinterminal');
    cacheDir = path.join(env.XDG_CACHE_HOME || path.join(home, '.cache'), 'jobinterminal');
  }
  configDir = env.JIT_CONFIG_DIR || configDir;
  dataDir = env.JIT_DATA_DIR || dataDir;
  cacheDir = env.JIT_CACHE_DIR || cacheDir;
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
