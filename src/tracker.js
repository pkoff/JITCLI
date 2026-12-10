// Application tracker: saved jobs and their status. Persisted as JSON.

import { readJson, writeJson } from './store.js';

export const STATUSES = ['saved', 'applied', 'interview', 'offer', 'rejected'];

const MAX_DESC = 20000;

function slimJob(job) {
  return { ...job, description: String(job.description ?? '').slice(0, MAX_DESC) };
}

export class Tracker {
  constructor(file, { now = () => Date.now() } = {}) {
    this.file = file;
    this.now = now;
    this.items = new Map();
    this.load();
  }

  load() {
    const data = readJson(this.file, { version: 1, items: {} });
    this.items.clear();
    for (const [id, it] of Object.entries(data?.items ?? {})) {
      if (it && it.job && STATUSES.includes(it.status)) this.items.set(id, it);
    }
  }

  persist() {
    writeJson(this.file, { version: 1, items: Object.fromEntries(this.items) });
  }

  has(id) {
    return this.items.has(id);
  }

  get(id) {
    return this.items.get(id);
  }

  /** Sorted by status order, then most recently updated first. */
  list({ status } = {}) {
    const all = [...this.items.values()].filter((it) => !status || status === 'all' || it.status === status);
    const when = (it) => (it.interviewAt ? Date.parse(it.interviewAt) : Infinity);
    return all.sort(
      (a, b) =>
        STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) ||
        (a.status === 'interview' ? when(a) - when(b) || 0 : 0) ||
        String(b.updatedAt).localeCompare(String(a.updatedAt)),
    );
  }

  counts() {
    const c = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    for (const it of this.items.values()) c[it.status]++;
    c.all = this.items.size;
    return c;
  }

  add(job, status = 'saved') {
    const existing = this.items.get(job.id);
    if (existing) return existing;
    const stamp = new Date(this.now()).toISOString();
    const item = {
      id: job.id,
      job: slimJob(job),
      status,
      notes: '',
      interviewAt: null,
      createdAt: stamp,
      updatedAt: stamp,
    };
    this.items.set(job.id, item);
    this.persist();
    return item;
  }

  setStatus(id, status) {
    const it = this.items.get(id);
    if (!it || !STATUSES.includes(status)) return null;
    it.status = status;
    it.updatedAt = new Date(this.now()).toISOString();
    this.persist();
    return it;
  }

  setNote(id, note) {
    const it = this.items.get(id);
    if (!it) return null;
    it.notes = String(note ?? '').slice(0, 2000);
    it.updatedAt = new Date(this.now()).toISOString();
    this.persist();
    return it;
  }

  /** Set (ISO string) or clear (null) the interview date. Saved/applied jobs become "interview". */
  setInterview(id, iso) {
    const it = this.items.get(id);
    if (!it) return null;
    it.interviewAt = iso || null;
    if (iso && (it.status === 'saved' || it.status === 'applied')) it.status = 'interview';
    it.updatedAt = new Date(this.now()).toISOString();
    this.persist();
    return it;
  }

  /** The soonest interview that has not happened yet, or null. */
  nextInterview(now = this.now()) {
    let best = null;
    for (const it of this.items.values()) {
      if (it.status !== 'interview' || !it.interviewAt) continue;
      const t = Date.parse(it.interviewAt);
      if (t >= now && (!best || t < Date.parse(best.interviewAt))) best = it;
    }
    return best;
  }

  /** Move one step along the pipeline (+1 / -1), clamped. */
  move(id, delta) {
    const it = this.items.get(id);
    if (!it) return null;
    const idx = Math.max(0, Math.min(STATUSES.length - 1, STATUSES.indexOf(it.status) + delta));
    return this.setStatus(id, STATUSES[idx]);
  }

  remove(id) {
    const ok = this.items.delete(id);
    if (ok) this.persist();
    return ok;
  }
}
