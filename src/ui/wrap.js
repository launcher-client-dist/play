// Word wrap for the chat's picture lines: a line is cut into rows that each fit `max` px (widthOf(row) <= max), at the
// spaces; a word longer than a row breaks between its letters. The pieces joined back (rows.join(" ") for the cut
// spaces) are the line. Pure: widthOf is the font's measure.
export function wrapRows(text, max, widthOf) {
  if (!(max >= 40) || widthOf(text) <= max) return [text];   // (no room measured, as a hidden chat: leave the line whole)
  const rows = [];
  let cur = "";
  const flush = () => { if (cur) rows.push(cur); cur = ""; };
  for (const word of text.split(" ")) {
    if (!word) continue;
    const joined = cur ? `${cur} ${word}` : word;
    if (widthOf(joined) <= max) { cur = joined; continue; }
    flush();
    if (widthOf(word) <= max) { cur = word; continue; }
    for (const ch of word) {   // a word wider than a row: break it between letters
      if (cur && widthOf(cur + ch) > max) flush();
      cur += ch;
    }
  }
  flush();
  return rows.length ? rows : [text];
}
