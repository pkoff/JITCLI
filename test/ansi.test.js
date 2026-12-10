import test from 'node:test';
import assert from 'node:assert/strict';
import { strWidth, truncate, fit, fitStart, wrapText, clipAnsi, stripAnsi, fitHints, asciiize } from '../src/tui/ansi.js';

test('strWidth ignores ANSI and counts wide chars', () => {
  assert.equal(strWidth('\x1b[1mhello\x1b[22m'), 5);
  assert.equal(strWidth('日本'), 4);
  assert.equal(strWidth('ação'), 4);
});

test('truncate adds an ellipsis and respects width', () => {
  assert.equal(truncate('abcdef', 4), 'abc…');
  assert.equal(truncate('abc', 4), 'abc');
  assert.ok(strWidth(truncate('日本語テキスト', 6)) <= 6);
  assert.equal(truncate('abcdef', 4, '~'), 'abc~');
});

test('fit / fitStart produce exact widths', () => {
  assert.equal(fit('hi', 5), 'hi   ');
  assert.equal(fit('hello world', 5), 'hell…');
  assert.equal(fitStart('2d', 4), '  2d');
  assert.equal(strWidth(fit('multi\nline', 12)), 12);
});

test('clipAnsi keeps escapes and clips visible width', () => {
  const line = '\x1b[1mabcdefghij\x1b[22m';
  const out = clipAnsi(line, 4);
  assert.equal(stripAnsi(out), 'abcd');
  assert.ok(out.startsWith('\x1b[1m'));
});

test('wrapText wraps words and hard-splits long ones', () => {
  assert.deepEqual(wrapText('aaa bbb ccc', 7), ['aaa bbb', 'ccc']);
  assert.deepEqual(wrapText('abcdefghij', 4), ['abcd', 'efgh', 'ij']);
  assert.deepEqual(wrapText('a\n\nb', 10), ['a', '', 'b']);
  assert.deepEqual(wrapText('x', 0), []);
});

test('fitHints drops low-priority hints first, keeps order', () => {
  const items = [
    { text: 'aaaa', prio: 1 },
    { text: 'bbbb', prio: 3 },
    { text: 'cccc', prio: 2 },
  ];
  assert.equal(fitHints(items, 100), 'aaaa · bbbb · cccc');
  assert.equal(fitHints(items, 13), 'aaaa · cccc');
});

test('asciiize maps glyphs to same-width ASCII', () => {
  assert.equal(asciiize('› a · b … ↑↓'), '> a - b ~ ^v');
  assert.equal(asciiize('❯ ✓ █▀▄ ▌ ▂ ─'), '> + #^_ | _ -');
});
