// The desktop's banned-word filter for the house family name, on the lists the assets' ui
// data carries (bannedwords.json: bad, good, the leet table, the refusal's text per language). No DOM.
//   1. the text is split on a single space, empty pieces dropped (RemoveEmptyEntries);
//   2. each word: lower-cased, decomposed (FormD) with the combining marks (category Mn) dropped, then every character looked up
//      in the leet table (0 -> o, 1 -> i, 3 -> e, 4 -> a, 5 -> s, 7 -> t, @ -> a, $ -> s, ! -> i, | -> i; . _ - removed);
//   3. a word that CONTAINS (substring) any good entry is let through; else it is banned when it contains any bad entry.
// A hit anywhere refuses the whole text. No file (an older ui) = no filter: makeFilter(null) is null.
export function cleanWord(word, leet = {}) {
  const plain = word.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
  let out = "";
  for (const ch of plain) out += Object.prototype.hasOwnProperty.call(leet, ch) ? leet[ch] : ch;
  return out;
}

export function isBanned(text, doc) {
  const { bad = [], good = [], leet = {}, separator = " " } = doc || {};
  for (const raw of String(text ?? "").split(separator)) {
    if (raw === "") continue;
    const w = cleanWord(raw, leet);
    if (good.some((g) => w.includes(g))) continue;
    if (bad.some((b) => w.includes(b))) return true;
  }
  return false;
}

// The desktop's check of a new character's name, on the same two lists but simpler than the family name's: the name split
// on a single space (empty pieces dropped), each word only lower-cased (no accents taken off, no look-alike table), let
// through when it contains a good entry, else refused when it contains a bad one. No list: nothing refused.
export function isBadName(text, doc) {
  const { bad = [], good = [], separator = " " } = doc || {};
  for (const raw of String(text ?? "").split(separator)) {
    if (raw === "") continue;
    const w = raw.toLowerCase();
    if (good.some((g) => w.includes(g))) continue;
    if (bad.some((b) => w.includes(b))) return true;
  }
  return false;
}

// -> (text) => boolean, or null when there is no usable list
export function makeFilter(doc) {
  if (!doc || !Array.isArray(doc.bad) || !doc.bad.length) return null;
  return (text) => isBanned(text, doc);
}

// the refusal's text in the page's language (the client's SorryNotPossible: its es table holds English too)
export const sorryText = (doc, lang) => doc?.sorry?.[lang] || doc?.sorry?.en || "Sorry, not possible.";
