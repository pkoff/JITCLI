// Open a URL in the user's browser, cross-platform, without going through a shell.

import { spawn } from 'node:child_process';

export function isSafeUrl(url) {
  try {
    const u = new URL(String(url));
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function openCommand(url, platform = process.platform, env = process.env) {
  if (env.BROWSER) return { cmd: env.BROWSER, args: [url] };
  if (platform === 'win32') return { cmd: 'rundll32', args: ['url.dll,FileProtocolHandler', url] };
  if (platform === 'darwin') return { cmd: 'open', args: [url] };
  return { cmd: 'xdg-open', args: [url] };
}

/** Resolves true if the opener process started, false otherwise. */
export function openUrl(url) {
  return new Promise((resolve) => {
    if (!isSafeUrl(url)) return resolve(false);
    const { cmd, args } = openCommand(url);
    try {
      const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
      child.once('error', () => resolve(false));
      child.once('spawn', () => {
        child.unref();
        resolve(true);
      });
    } catch {
      resolve(false);
    }
  });
}
