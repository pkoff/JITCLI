// "Stacks": the technologies / keywords the user cares about. Jobs are searched per stack
// and ranked by how strongly they mention them.

import { htmlToText } from './util/text.js';

export const MAX_STACKS = 20;
export const MAX_SEARCHED = 8; // stacks actually sent to the job sources per search

export const normalizeStack = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40);

/** "rust, React ,go" -> ['rust', 'react', 'go'] (deduplicated, empty entries dropped). */
export function parseStacks(input) {
  return [...new Set(String(input ?? '').split(/[,;\n]/).map(normalizeStack).filter(Boolean))];
}

/** Whole-word match that also works for c++, c#, .net and node.js. */
export function stackRegex(stack) {
  const esc = stack.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(^|[^a-z0-9+#.])${esc}(?=$|[^a-z0-9+#])`, 'i');
}

/** title match = 3 points, tags = 2, description = 1 (per stack). */
export function scoreJob(job, stacks, regexes = stacks.map(stackRegex)) {
  const title = String(job.title ?? '');
  const tags = (job.tags ?? []).join(' ');
  const desc = htmlToText(job.description).slice(0, 6000);
  const matches = [];
  let score = 0;
  stacks.forEach((stack, i) => {
    const re = regexes[i];
    const points = (re.test(title) ? 3 : 0) + (re.test(tags) ? 2 : 0) + (re.test(desc) ? 1 : 0);
    if (points) {
      matches.push(stack);
      score += points;
    }
  });
  return { score, matches };
}

/** Keep only jobs that mention at least one stack; best matches first, then newest. */
export function rankByStacks(jobs, stacks) {
  const regexes = stacks.map(stackRegex);
  return jobs
    .map((job) => ({ job, ...scoreJob(job, stacks, regexes) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || Date.parse(b.job.posted ?? 0) - Date.parse(a.job.posted ?? 0))
    .map((r) => ({ ...r.job, matches: r.matches, score: r.score }));
}
