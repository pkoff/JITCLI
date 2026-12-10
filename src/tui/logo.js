// JIT branding: a shell prompt that spells the name.   ❯ JIT▂
//
//   ▀█▄
//   ▄█▀  <- chevron + block cursor in the accent color
//        letters in the terminal's own foreground, fading from bold to dim
//
// Drawn with half-block "pixels" (▀ ▄ █). The accent is a terminal *palette* color, so
// themes that recolor the palette (pywal, matugen, ...) recolor the prompt and cursor.
//
//  - pixelLogo(theme, 'L')  3 rows (home screen)
//  - pixelLogo(theme, 'M')  2 rows (header)
//  - compactLogo(theme)     one line (tiny terminals)

const FONTS = {
  L: {
    gap: 2,
    chevron: ['##...', '.##..', '..##.', '..##.', '.##..', '##...'],
    cursor: ['   ', '   ', '   ', '   ', '###', '###'],
    glyphs: {
      J: ['   ##', '   ##', '   ##', '   ##', '## ##', ' ### '],
      I: ['##', '##', '##', '##', '##', '##'],
      T: ['######', '######', '  ##  ', '  ##  ', '  ##  ', '  ##  '],
    },
  },
  M: {
    gap: 1,
    chevron: ['##..', '.##.', '.##.', '##..'],
    cursor: ['   ', '   ', '   ', '###'],
    glyphs: {
      J: ['  ##', '  ##', '# ##', ' ## '],
      I: ['##', '##', '##', '##'],
      T: ['####', ' ## ', ' ## ', ' ## '],
    },
  },
};

/** Two pixel rows -> one text row of half blocks. */
function toBlocks(px) {
  const out = [];
  for (let r = 0; r < px.length; r += 2) {
    let line = '';
    for (let c = 0; c < px[r].length; c++) {
      const top = px[r][c] === '#';
      const bottom = px[r + 1][c] === '#';
      line += top && bottom ? '█' : top ? '▀' : bottom ? '▄' : ' ';
    }
    out.push(line);
  }
  return out;
}

/** @returns {{ width: number, lines: string[] }} lines are styled, all `width` columns wide */
export function pixelLogo(theme, size = 'L', word = 'JIT') {
  const font = FONTS[size] ?? FONTS.L;
  const height = font.chevron.length;
  const gap = ' '.repeat(font.gap);

  const letters = Array(height).fill('');
  [...word].forEach((ch, i) => {
    for (let r = 0; r < height; r++) letters[r] += font.glyphs[ch][r] + (i < word.length - 1 ? gap : '');
  });

  const chevron = toBlocks(font.chevron);
  const text = toBlocks(letters);
  const cursor = toBlocks(font.cursor);
  const fade = text.length >= 3 ? [theme.bold, theme.plain, theme.dim] : [theme.bold, theme.dim];
  const pre = ' '.repeat(font.gap + 1);
  const mid = ' '.repeat(font.gap);

  const lines = text.map(
    (row, i) =>
      theme.accentBold(chevron[i]) + pre + fade[Math.min(i, fade.length - 1)](row) + mid + theme.accentBold(cursor[i]),
  );
  const width = chevron[0].length + pre.length + text[0].length + mid.length + cursor[0].length;
  return { width, lines };
}

export function compactLogo(theme) {
  return theme.accentBold('❯') + ' ' + theme.bold('JIT') + theme.accentBold('▂');
}
