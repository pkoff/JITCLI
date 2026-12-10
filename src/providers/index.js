// Provider registry. A provider is:
//   { id, name, requiresKey, signupUrl?, search({ query, signal, config }) => Promise<Job[]> }
// Job shape: { id, provider, title, company, location, remote, url, posted, salary, tags[], description }
// To add a source, create a file here and register it below (see ROADMAP.md).

import remotive from './remotive.js';
import arbeitnow from './arbeitnow.js';
import remoteok from './remoteok.js';
import adzuna from './adzuna.js';

const ALL = [remotive, arbeitnow, remoteok, adzuna];

export const listProviders = () => ALL.slice();
export const getProvider = (id) => ALL.find((p) => p.id === id) ?? ALL[0];

/** Provider objects for a list of ids (unknown ids are skipped). */
export const resolveSources = (ids) => ids.map((id) => ALL.find((p) => p.id === id)).filter(Boolean);
