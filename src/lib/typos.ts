// Second reading with spelling fixed ("продиктуте", "инвистиции").
//
// Only the START of a word is compared with a short list of stems that matter
// for the rules, and only one letter may differ. The result keeps a map back
// to the original text, so the quote shown to the user is what was written.
// Matches found this way count a little less (TYPO_FACTOR).

/** Stems of 6+ letters: shorter ones turn ordinary words into false matches. */
const STEMS = [
  "карточк", "аренду", "перевед", "перевод", "продикту", "отправь", "пароль", "логин и",
  "инвестиц", "гарантир", "вложени", "взнос ", "вступитель", "пригласи", "приведи", "безопасн", "служба безоп",
  "удостовер", "заработ", "кредит", "процент", "выигра", "комисси", "предоплат", "обучени", "активац", "сообщени", "подтвержд",
  "заблокир", "позвони", "вкладыва", "получаеш", "неделю", "поделит", 
  "account", "password", "transfer", "guarantee", "verification", "investment",
].map((s) => s.trim()).filter((s) => s.length >= 6 && !s.includes(" "));

export const TYPO_FACTOR = 0.9;

/** Edit distance ≤ 1 (one letter changed, missing, extra or two swapped). */
export function nearlyEqual(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** The word with its start corrected, or null when nothing is close. */
export function fixWord(word: string): string | null {
  if (word.length < 6) return null;
  if (STEMS.some((s) => word.startsWith(s))) return null;
  for (const s of STEMS) {
    if (word[0] !== s[0]) continue; // the first letter is rarely wrong
    for (const cut of [s.length, s.length - 1, s.length + 1]) {
      if (cut <= word.length && cut >= 5 && nearlyEqual(word.slice(0, cut), s)) {
        // A shorter cut may leave the stem's last letter in the tail: "карточьк|у".
        return s + word.slice(cut);
      }
    }
  }
  return null;
}

export type Corrected = { text: string; /** Original [start, end) for a span of the corrected text. */ span: (a: number, b: number) => [number, number] };

/** null when there is nothing to correct. */
export function correctTypos(norm: string): Corrected | null {
  let out = "";
  let last = 0;
  const map: { from: number; to: number; ofrom: number; oto: number }[] = [];
  for (const m of norm.matchAll(/\p{L}+/gu)) {
    const fixed = fixWord(m[0]);
    if (!fixed) continue;
    const at = m.index ?? 0;
    out += norm.slice(last, at);
    map.push({ from: out.length, to: out.length + fixed.length, ofrom: at, oto: at + m[0].length });
    out += fixed;
    last = at + m[0].length;
  }
  if (!map.length) return null;
  out += norm.slice(last);
  const back = (p: number, end: boolean) => {
    let shift = 0;
    for (const s of map) {
      if (p < s.from || (end && p === s.from)) break;
      if (p < s.to || (end && p === s.to)) return end ? s.oto : s.ofrom;
      shift = s.oto - s.to;
    }
    return p + shift;
  };
  return { text: out, span: (a, b) => [back(a, false), back(b, true)] };
}
