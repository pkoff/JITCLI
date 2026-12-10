// Export the tracker as CSV or JSON.

export const COLUMNS = ['status', 'title', 'company', 'location', 'url', 'posted', 'saved', 'updated', 'interview', 'notes', 'source'];

export function toRows(items) {
  return items.map((it) => ({
    status: it.status,
    title: it.job.title ?? '',
    company: it.job.company ?? '',
    location: it.job.location ?? '',
    url: it.job.url ?? '',
    posted: it.job.posted ?? '',
    saved: it.createdAt ?? '',
    updated: it.updatedAt ?? '',
    interview: it.interviewAt ?? '',
    notes: it.notes ?? '',
    source: it.job.provider ?? '',
  }));
}

function cell(value) {
  let s = String(value ?? '');
  // Spreadsheet formula injection guard: text from the web must never start a formula.
  if (/^[=+@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(items) {
  const lines = [COLUMNS.join(',')];
  for (const row of toRows(items)) lines.push(COLUMNS.map((c) => cell(row[c])).join(','));
  return lines.join('\r\n') + '\r\n';
}

export const toJson = (items) => JSON.stringify(toRows(items), null, 2) + '\n';
