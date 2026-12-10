import en from './en.js';
import ptBR from './pt-BR.js';

export const CATALOGS = { en, 'pt-BR': ptBR };

/** Resolve 'auto' (or anything unknown) from the environment's locale. */
export function resolveLanguage(setting, env = process.env) {
  if (setting === 'en' || setting === 'pt-BR') return setting;
  if (setting !== 'auto') return 'en';
  const raw = env.LC_ALL || env.LC_MESSAGES || env.LANG || env.LANGUAGE || '';
  return /^pt([_-]|$)/i.test(raw) ? 'pt-BR' : 'en';
}

export function createI18n(setting, env = process.env) {
  const lang = resolveLanguage(setting, env);
  const catalog = CATALOGS[lang];
  const fmt = (str, vars) => str.replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));

  /** t('key', { vars }) — falls back to English, then to the key itself. */
  function t(key, vars) {
    return fmt(catalog[key] ?? en[key] ?? key, vars);
  }
  t.lang = lang;
  return t;
}
