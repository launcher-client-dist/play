// The keys as the desktop names them (its key list shows these names: "A", "BackQuote", "KeypadPlus", "Numlock") and
// the browser's own key codes (KeyboardEvent.code: the key's place on the keyboard, whatever the layout, as the
// desktop's keys are). No DOM.

const NAMED = {
  Space: "Space", Tab: "Tab", Backspace: "Backspace", Return: "Enter", Escape: "Escape", Delete: "Delete", Insert: "Insert",
  Home: "Home", End: "End", PageUp: "PageUp", PageDown: "PageDown", UpArrow: "ArrowUp", DownArrow: "ArrowDown",
  LeftArrow: "ArrowLeft", RightArrow: "ArrowRight", BackQuote: "Backquote", Minus: "Minus", Equals: "Equal",
  LeftBracket: "BracketLeft", RightBracket: "BracketRight", Backslash: "Backslash", Semicolon: "Semicolon", Quote: "Quote",
  Comma: "Comma", Period: "Period", Slash: "Slash", Numlock: "NumLock", CapsLock: "CapsLock", ScrollLock: "ScrollLock",
  Pause: "Pause", Print: "PrintScreen", KeypadPeriod: "NumpadDecimal", KeypadDivide: "NumpadDivide",
  KeypadMultiply: "NumpadMultiply", KeypadMinus: "NumpadSubtract", KeypadPlus: "NumpadAdd", KeypadEnter: "NumpadEnter",
  KeypadEquals: "NumpadEqual",
};
for (let i = 0; i < 26; i++) { const c = String.fromCharCode(65 + i); NAMED[c] = `Key${c}`; }
for (let i = 0; i <= 9; i++) { NAMED[`Alpha${i}`] = `Digit${i}`; NAMED[`Keypad${i}`] = `Numpad${i}`; }
for (let i = 1; i <= 15; i++) NAMED[`F${i}`] = `F${i}`;

export const CODE_OF = NAMED;                                                          // desktop name -> code
export const NAME_OF = Object.fromEntries(Object.entries(NAMED).map(([n, c]) => [c, n]));   // code -> desktop name

// the modifier keys themselves are never a hotkey's key (the desktop's dropdown holds them)
export const MODIFIER_CODES = new Set(["ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight"]);

// a key event's code -> the desktop's name, or null for a key the desktop has no name for
export const keyName = (code) => NAME_OF[code] ?? null;
