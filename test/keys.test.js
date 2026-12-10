import test from 'node:test';
import assert from 'node:assert/strict';
import { parseKeys } from '../src/tui/keys.js';

const names = (s) => parseKeys(s).map((k) => k.name);

test('arrows, ss3 arrows and paging', () => {
  assert.deepEqual(names('\x1b[A\x1b[B\x1b[C\x1b[D'), ['up', 'down', 'right', 'left']);
  assert.deepEqual(names('\x1bOA\x1bOB'), ['up', 'down']);
  assert.deepEqual(names('\x1b[5~\x1b[6~\x1b[H\x1b[F\x1b[3~'), ['pageup', 'pagedown', 'home', 'end', 'delete']);
});

test('enter, tab, shift+tab, backspace, escape, space', () => {
  assert.deepEqual(names('\r\t\x7f '), ['enter', 'tab', 'backspace', 'space']);
  assert.deepEqual(names('\x1b'), ['escape']);
  const [alt] = parseKeys('\x1bx');
  assert.equal(alt.name, 'x');
  assert.equal(alt.meta, true);
  const [k] = parseKeys('\x1b[Z');
  assert.equal(k.name, 'tab');
  assert.equal(k.shift, true);
});

test('ctrl combos and printable characters', () => {
  const [c] = parseKeys('\x03');
  assert.equal(c.name, 'c');
  assert.equal(c.ctrl, true);
  const [g] = parseKeys('G');
  assert.equal(g.name, 'G');
  assert.equal(g.char, 'G');
  assert.deepEqual(names('/rust'), ['/', 'r', 'u', 's', 't']);
});

test('modifier params and unicode', () => {
  const [k] = parseKeys('\x1b[1;5A');
  assert.equal(k.name, 'up');
  assert.equal(k.ctrl, true);
  assert.deepEqual(names('ção'), ['ç', 'ã', 'o']);
  assert.deepEqual(names('😀'), ['😀']);
});
