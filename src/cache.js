// Small file cache for search results (one JSON file per key).

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export class FileCache {
  constructor(dir, { now = () => Date.now() } = {}) {
    this.dir = dir;
    this.now = now;
  }

  file(key) {
    return path.join(this.dir, createHash('sha1').update(key).digest('hex').slice(0, 20) + '.json');
  }

  /** Returns { value, at } if present and younger than ttlMs (use Infinity for "any age"). */
  get(key, ttlMs) {
    try {
      const entry = JSON.parse(fs.readFileSync(this.file(key), 'utf8'));
      if (typeof entry.at !== 'number') return null;
      if (this.now() - entry.at > ttlMs) return null;
      return { value: entry.value, at: entry.at };
    } catch {
      return null;
    }
  }

  set(key, value) {
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      const file = this.file(key);
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ at: this.now(), value }), 'utf8');
      fs.renameSync(tmp, file);
    } catch {
      /* cache is best-effort */
    }
  }
}
