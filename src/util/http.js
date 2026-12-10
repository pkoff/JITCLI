// Tiny fetch wrapper: timeout, abort signal, readable errors.

export const USER_AGENT = 'JobInTerminal/0.2 (+https://github.com/pkoff/JobInTerminal)';

export class HttpError extends Error {
  constructor(status, statusText) {
    super(`HTTP ${status}${statusText ? ' ' + statusText : ''}`);
    this.name = 'HttpError';
    this.status = status;
  }
}

export async function getJson(url, { signal, timeoutMs = 15000, headers = {}, fetchImpl = globalThis.fetch } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error('timed out')), timeoutMs);
  const onAbort = () => ctrl.abort(signal.reason);
  if (signal) {
    if (signal.aborted) ctrl.abort(signal.reason);
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  try {
    const res = await fetchImpl(String(url), {
      signal: ctrl.signal,
      headers: { accept: 'application/json', 'user-agent': USER_AGENT, ...headers },
    });
    if (!res.ok) throw new HttpError(res.status, res.statusText);
    return await res.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** Short human-readable message for any error thrown while fetching. */
export function describeError(err) {
  if (!err) return 'unknown error';
  if (err instanceof HttpError) return err.message;
  if (err.name === 'ConfigError') return err.message;
  const code = err.cause?.code || err.code;
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'network unreachable (DNS)';
  if (code === 'ECONNREFUSED' || code === 'ECONNRESET') return `connection failed (${code})`;
  if (err.name === 'AbortError' || /timed out/i.test(err.message)) return 'request timed out';
  if (err instanceof SyntaxError) return 'unexpected response from the job source';
  return err.message || String(err);
}
