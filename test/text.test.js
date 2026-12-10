import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToText, decodeEntities, ago } from '../src/util/text.js';
import { isSafeUrl, openCommand } from '../src/util/open.js';

test('htmlToText handles blocks, lists, entities', () => {
  const out = htmlToText('<p>Hello&nbsp;<b>world</b> &amp; co</p><ul><li>One</li><li>Two</li></ul><script>x()</script>');
  assert.equal(out, 'Hello world & co\n\n• One\n• Two');
});

test('decodeEntities handles numeric and unknown entities', () => {
  assert.equal(decodeEntities('&#65;&#x42;&unknown;'), 'AB&unknown;');
  assert.equal(decodeEntities('&#99999999;'), '');
});

test('ago is compact and monotonic', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  assert.equal(ago('2026-12-02T11:30:00Z', now), '30m');
  assert.equal(ago('2026-12-02T09:00:00Z', now), '3h');
  assert.equal(ago('2026-11-30T12:00:00Z', now), '2d');
  assert.equal(ago('2026-11-18T12:00:00Z', now), '2w');
  assert.equal(ago('2026-08-01T12:00:00Z', now), '4mo');
  assert.equal(ago('2024-12-01T12:00:00Z', now), '2y');
  assert.equal(ago('garbage', now), '');
});

test('only http(s) URLs may be opened; commands avoid a shell', () => {
  assert.equal(isSafeUrl('https://a.b/c?d=1&e=2'), true);
  assert.equal(isSafeUrl('file:///etc/passwd'), false);
  assert.equal(isSafeUrl('javascript:alert(1)'), false);
  assert.equal(openCommand('https://x', 'linux', {}).cmd, 'xdg-open');
  assert.equal(openCommand('https://x', 'darwin', {}).cmd, 'open');
  assert.equal(openCommand('https://x', 'win32', {}).cmd, 'rundll32');
  assert.equal(openCommand('https://x', 'linux', { BROWSER: 'firefox' }).cmd, 'firefox');
});
