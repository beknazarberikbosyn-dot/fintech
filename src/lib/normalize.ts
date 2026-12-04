// Text normalization for the local rules.
//
// The output has EXACTLY the same length as the input, character for
// character, so a regex match on the normalized text points at the same
// slice of the original text. That slice is what the user sees as the quote.
//
// What it fixes:
//  - case (lower-case, but only where lower-casing keeps one character);
//  - ё → е (people write both);
//  - zero-width characters that split a word to dodge filters → space;
//  - Latin look-alike letters inside a Cyrillic word ("kaрта", "cмс"),
//    and the digit 0 used as the letter о ("к0д"). Pure Latin words such as
//    "Kaspi" or "AnyDesk" are left alone.

const ZERO_WIDTH = /[​-‍⁠﻿­]/;

/** Latin letters (lower-case) that look like Cyrillic ones. */
const LATIN_TO_CYR: Record<string, string> = {
  a: "а",
  b: "в",
  c: "с",
  e: "е",
  h: "н",
  k: "к",
  m: "м",
  o: "о",
  p: "р",
  t: "т",
  x: "х",
  y: "у",
  "0": "о",
};

const CYR = /[Ѐ-ӿ]/;
const LAT = /[a-z]/;

export function normalizeForMatch(text: string): string {
  const out: string[] = [];
  for (const ch of text) {
    let c = ch;
    if (ZERO_WIDTH.test(c)) c = " ";
    else {
      const low = c.toLowerCase();
      if (low.length === c.length) c = low;
      if (c === "ё") c = "е";
    }
    // A character may be 2 UTF-16 units (emoji): keep the length identical.
    out.push(c.length === ch.length ? c : ch);
  }
  // Fix mixed-script words: a word that has both Cyrillic and Latin letters.
  const s = out.join("");
  return s.replace(/[\p{L}\p{N}]+/gu, (word) => {
    if (!CYR.test(word) || !LAT.test(word)) {
      // "к0д": the digit zero used as a letter inside a Cyrillic word.
      // Not "500тг": a word with any other digit is a number, keep it.
      const digits = word.replace(/\D/g, "");
      return CYR.test(word) && /^0{1,2}$/.test(digits) && /[Ѐ-ӿ]0|0[Ѐ-ӿ]/.test(word)
        ? word.replace(/0/g, "о")
        : word;
    }
    return [...word].map((c) => LATIN_TO_CYR[c] ?? c).join("");
  });
}
