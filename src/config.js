// User configuration (JSON file). Unknown keys are preserved; invalid values are reset.

import { readJson, writeJson } from './store.js';
import { listProviders } from './providers/index.js';
import { parseStacks, MAX_STACKS } from './stacks.js';

export const DEFAULT_CONFIG = {
  language: 'en', // 'en' | 'pt-BR' | 'auto'
  accent: 'cyan', // palette name/number or #rrggbb
  sources: ['remotive'], // enabled job sources (provider ids)
  stacks: [], // technologies / keywords used by "For you"
  cacheMinutes: 60,
  ascii: false,
  providers: {}, // per-provider settings, e.g. { adzuna: { appId, appKey, country } }
};

export const LANGUAGES = ['en', 'pt-BR', 'auto'];

export function normalizeConfig(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const cfg = { ...DEFAULT_CONFIG, ...input };

  if (!LANGUAGES.includes(cfg.language)) cfg.language = DEFAULT_CONFIG.language;
  if (typeof cfg.accent !== 'string' && typeof cfg.accent !== 'number') cfg.accent = DEFAULT_CONFIG.accent;
  if (!Number.isFinite(cfg.cacheMinutes) || cfg.cacheMinutes < 0) cfg.cacheMinutes = DEFAULT_CONFIG.cacheMinutes;
  cfg.ascii = Boolean(cfg.ascii);
  if (!cfg.providers || typeof cfg.providers !== 'object' || Array.isArray(cfg.providers)) cfg.providers = {};

  // v0.1 stored a single "provider"; keep reading it.
  const known = new Set(listProviders().map((p) => p.id));
  let sources = Array.isArray(input.sources) ? input.sources : typeof input.provider === 'string' ? [input.provider] : cfg.sources;
  sources = [...new Set(sources.filter((id) => known.has(id)))];
  cfg.sources = sources.length ? sources : [...DEFAULT_CONFIG.sources];
  delete cfg.provider;
  delete cfg.spark;

  cfg.stacks = Array.isArray(cfg.stacks) ? parseStacks(cfg.stacks.join(',')).slice(0, MAX_STACKS) : [];
  return cfg;
}

export const loadConfig = (file) => normalizeConfig(readJson(file, {}));
export const saveConfig = (file, cfg) => writeJson(file, cfg);
