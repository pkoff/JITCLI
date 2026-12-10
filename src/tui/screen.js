// Full-screen terminal driver: alternate screen buffer, hidden cursor, raw mode,
// single-write frame rendering. Safe restore on exit, crash and signals.

import fs from 'node:fs';
import { seq, moveTo, clipAnsi, asciiize } from './ansi.js';
import { parseKeys } from './keys.js';

const RESTORE = seq.reset + seq.wrapOn + seq.show + seq.altOff;

export class Screen {
  constructor({ stdin = process.stdin, stdout = process.stdout, ascii = false } = {}) {
    this.stdin = stdin;
    this.stdout = stdout;
    this.ascii = ascii;
    this.active = false;
    this.last = '';
  }

  get cols() {
    return this.stdout.columns || 80;
  }

  get rows() {
    return this.stdout.rows || 24;
  }

  start({ onKey, onResize }) {
    if (this.active) return;
    if (!this.stdin.isTTY || !this.stdout.isTTY) {
      throw new Error('JobInTerminal needs an interactive terminal (TTY).');
    }
    this.active = true;

    this.stdin.setRawMode(true);
    this.stdin.setEncoding('utf8');
    this.stdin.resume();

    this.onData = (chunk) => {
      for (const key of parseKeys(String(chunk))) onKey(key);
    };
    this.stdin.on('data', this.onData);

    this.onResizeEvt = () => {
      this.last = '';
      this.stdout.write(seq.clear);
      onResize();
    };
    this.stdout.on('resize', this.onResizeEvt);

    this.stdout.write(seq.altOn + seq.hide + seq.wrapOff + seq.clear);

    // Last-resort restore if the process dies without calling stop().
    this.exitHook = () => {
      if (!this.active) return;
      try {
        fs.writeSync(1, RESTORE);
      } catch {
        /* nothing else we can do */
      }
    };
    process.on('exit', this.exitHook);

    this.signalHook = () => {
      this.stop();
      process.exit(130);
    };
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, this.signalHook);

    this.crashHook = (err) => {
      this.stop();
      console.error(err && err.stack ? err.stack : err);
      process.exit(1);
    };
    process.on('uncaughtException', this.crashHook);
    process.on('unhandledRejection', this.crashHook);
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.stdin.off('data', this.onData);
    this.stdout.off('resize', this.onResizeEvt);
    process.off('exit', this.exitHook);
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.off(sig, this.signalHook);
    process.off('uncaughtException', this.crashHook);
    process.off('unhandledRejection', this.crashHook);
    try {
      this.stdin.setRawMode(false);
    } catch {
      /* stdin may already be closed */
    }
    this.stdin.pause();
    this.stdout.write(RESTORE);
  }

  /** Render a full frame (array of styled lines) with ONE write. */
  draw(lines) {
    if (!this.active) return;
    const { rows, cols } = this;
    let out = '';
    for (let r = 0; r < rows; r++) {
      let line = clipAnsi(lines[r] ?? '', cols);
      if (this.ascii) line = asciiize(line);
      out += moveTo(r + 1) + line + seq.reset + seq.clearEol;
    }
    if (out === this.last) return;
    this.last = out;
    this.stdout.write(out);
  }
}
