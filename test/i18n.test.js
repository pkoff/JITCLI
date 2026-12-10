import test from 'node:test';
import assert from 'node:assert/strict';
import en from '../src/i18n/en.js';
import ptBR from '../src/i18n/pt-BR.js';
import { createI18n, resolveLanguage } from '../src/i18n/index.js';
import { accentParams, createTheme } from '../src/tui/theme.js';
import { pixelLogo, compactLogo } from '../src/tui/logo.js';
import { strWidth } from '../src/tui/ansi.js';

test('catalogs have exactly the same keys', () => {
  assert.deepEqual(Object.keys(ptBR).sort(), Object.keys(en).sort());
});

test('placeholders match between languages', () => {
  const ph = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const k of Object.keys(en)) assert.equal(ph(ptBR[k]), ph(en[k]), k);
});

test('t(): vars and fallbacks', () => {
  const t = createI18n('en');
  assert.equal(t('search.headingLatest', { n: 5 }), 'Latest jobs (5)');
  assert.equal(t('search.none'), 'no results for "{q}"'); // missing var stays visible
  assert.equal(t('nope.key'), 'nope.key');
  assert.equal(createI18n('pt-BR')('nav.search'), 'Buscar');
});

test('auto language comes from the environment, default stays English', () => {
  assert.equal(resolveLanguage('auto', { LANG: 'pt_BR.UTF-8' }), 'pt-BR');
  assert.equal(resolveLanguage('auto', { LANG: 'en_US.UTF-8' }), 'en');
  assert.equal(resolveLanguage('auto', {}), 'en');
  assert.equal(resolveLanguage('zz', { LANG: 'pt_BR' }), 'en');
});

test('accent parsing: names, bright, palette numbers, hex, none', () => {
  assert.equal(accentParams('cyan'), '36');
  assert.equal(accentParams('bright-magenta'), '95');
  assert.equal(accentParams(4), '34');
  assert.equal(accentParams('12'), '94');
  assert.equal(accentParams('200'), '38;5;200');
  assert.equal(accentParams('#ff8800'), '38;2;255;136;0');
  assert.equal(accentParams('none'), null);
  assert.equal(accentParams('???'), '36');
});

test('pixel logo: equal-width rows; accent prompt + cursor, letters in the terminal foreground', () => {
  const th = createTheme({ accent: 'cyan', color: true });
  for (const [size, rows] of [['L', 3], ['M', 2]]) {
    const logo = pixelLogo(th, size);
    assert.equal(logo.lines.length, rows);
    for (const l of logo.lines) assert.equal(strWidth(l), logo.width);
  }
  const { lines } = pixelLogo(th, 'L');
  assert.match(lines[0], /^\x1b\[1;36m▀█▄/); // chevron: bold accent
  assert.match(lines[0], /\x1b\[1m {2}/); // letters: bold at the top...
  assert.match(lines[2], /\x1b\[2m/); // ...fading to dim at the bottom
  assert.match(lines[2], /\x1b\[1;36m███/); // block cursor: accent
  const plain = pixelLogo(createTheme({ color: false }), 'L').lines.join('');
  assert.doesNotMatch(plain, /\x1b\[(3\d|9\d)/);
  assert.match(compactLogo(th), /\x1b\[1;36m❯/);
});
