// Turns raw stdin chunks into key events. Works with the VT sequences that
// Linux terminals and Windows Terminal / modern conhost send in raw mode.
//
// Key shape: { name, char, ctrl, meta, shift, sequence }
//   - printable keys: name === char (e.g. 'a', 'G', '/'), except space => name 'space'
//   - special keys:   'up' 'down' 'left' 'right' 'home' 'end' 'pageup' 'pagedown'
//                     'delete' 'enter' 'tab' 'backspace' 'escape'
//   - ctrl+letter:    name is the lowercase letter, ctrl === true

const CSI_NAMES = { A: 'up', B: 'down', C: 'right', D: 'left', H: 'home', F: 'end' };
const TILDE_NAMES = { 1: 'home', 2: 'insert', 3: 'delete', 4: 'end', 5: 'pageup', 6: 'pagedown', 7: 'home', 8: 'end' };
const SS3_NAMES = { A: 'up', B: 'down', C: 'right', D: 'left', H: 'home', F: 'end' };

const CSI_RE = /\x1b\[([0-9;]*)([A-Za-z~])/y;
const SS3_RE = /\x1bO([A-Za-z])/y;

const mk = (name, extra = {}, sequence = '') => ({
  name,
  char: undefined,
  ctrl: false,
  meta: false,
  shift: false,
  sequence,
  ...extra,
});

function modifiers(param) {
  const m = Math.max(0, (parseInt(param, 10) || 1) - 1);
  return { shift: !!(m & 1), meta: !!(m & 2), ctrl: !!(m & 4) };
}

export function parseKeys(input) {
  const keys = [];
  let i = 0;
  while (i < input.length) {
    const c = input[i];

    if (c === '\x1b') {
      if (i === input.length - 1) {
        keys.push(mk('escape', {}, c));
        i++;
        continue;
      }
      CSI_RE.lastIndex = i;
      const m = CSI_RE.exec(input);
      if (m) {
        const params = m[1].split(';');
        const final = m[2];
        if (final === 'Z') {
          keys.push(mk('tab', { shift: true }, m[0]));
        } else if (final === '~') {
          keys.push(mk(TILDE_NAMES[params[0]] ?? 'unknown', modifiers(params[1]), m[0]));
        } else {
          keys.push(mk(CSI_NAMES[final] ?? 'unknown', modifiers(params[1]), m[0]));
        }
        i += m[0].length;
        continue;
      }
      SS3_RE.lastIndex = i;
      const s = SS3_RE.exec(input);
      if (s) {
        keys.push(mk(SS3_NAMES[s[1]] ?? 'unknown', {}, s[0]));
        i += s[0].length;
        continue;
      }
      // ESC + char => alt+char
      const ch = String.fromCodePoint(input.codePointAt(i + 1));
      keys.push(mk(ch, { meta: true, char: undefined }, '\x1b' + ch));
      i += 1 + ch.length;
      continue;
    }

    const cp = input.codePointAt(i);
    const ch = String.fromCodePoint(cp);
    i += ch.length;

    if (ch === '\r' || ch === '\n') keys.push(mk('enter', {}, ch));
    else if (ch === '\t') keys.push(mk('tab', {}, ch));
    else if (ch === '\x7f' || ch === '\b') keys.push(mk('backspace', {}, ch));
    else if (ch === ' ') keys.push(mk('space', { char: ' ' }, ch));
    else if (cp > 0 && cp < 32) keys.push(mk(String.fromCharCode(cp + 96), { ctrl: true }, ch));
    else if (cp >= 32) keys.push(mk(ch, { char: ch, shift: ch !== ch.toLowerCase() }, ch));
  }
  return keys;
}
