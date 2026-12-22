// How much did Saq actually understand? A question separate from the risk.
//
// The index starts at a low baseline, so a text the rules do not understand
// used to score 5/100 and be called "Safe". Now silence of the rules counts as
// "no clear threats found" only when there was enough to analyse. Otherwise
// the answer is "not enough data".
//
// This is a set of transparent checks, not a statistic. The result is shown in
// words (low / medium / high), never as a percentage.

import type { Hit } from "./engine";
import type { Lang } from "./features";

export type ConfidenceLevel = "low" | "medium" | "high";

/** Codes, translated in i18n.ts (result.conf). */
export type ConfidenceNote =
  | "short" // too few words
  | "no_topic" // no known kind of offer recognised
  | "unknown_language"
  | "unresolved" // money, a card or data is asked for, but the rules do not see why
  | "screenshot_partial"
  | "screenshot_unread"
  | "one_signal"
  | "mixed_signals" // risk and legitimacy signs together
  | "typo_match" // a signal was found only after fixing spelling
  | "enough_text"
  | "topic_known"
  | "several_signals"
  | "strong_signal"
  | "ai_agrees"
  | "legit_signs";

export type Understanding = {
  level: ConfidenceLevel;
  /** Enough was analysed to say "no clear threats found". */
  enough: boolean;
  raises: ConfidenceNote[];
  lowers: ConfidenceNote[];
  words: number;
  topics: string[];
  lang: Lang | null;
  /** Requests for money, card or data that no rule explains. */
  unresolved: string[];
};

export const MIN_WORDS = 6;

const re = (s: string) => new RegExp(s, "iu");

const TOPICS: [string, RegExp][] = [
  ["job", re("(работ|подработ|ваканс|зарплат|оклад|смен[ауы](?!\\p{L})|резюме|стажир|трудоустр|требуется|ищем|бариста|курьер|жұмыс|жалақы|айлы[қғ]|hiring|salary|\\bjob\\b|vacanc|part-time|tutor)")],
  ["loan", re("(займ|кредит|несие|\\bloan|гэсв|жтм)")],
  ["invest", re("(депозит|вклад|инвест|доход|облигац|брокер|usdt|бирж|крипт|салым|табыс|deposit|savings|invest|profit|bond|interest)")],
  ["shop", re("(рассрочк|скидк|доставк|товар|магазин|прода(ю|м|ж)|заказ|бөліп\\s+төле|installment|order|shipped|\\bshop)")],
  ["bank", re("(банк|карт[аыуе]|сч[её]т|приложени|плат[её]ж|оплат|зачисл|стипенди|\\bbank|\\bcard\\b|account|payment|қосымша|шот)")],
  ["service", re("(курс|обучени|договор|услуг|репетит|шарт|contract|course|lesson)")],
];

/** Something of yours is asked for: money, card, account, data. */
const REQUESTS: RegExp[] = [
  re("(^|[^\\p{L}])(тво|ваш|сво)\\p{L}*\\s+(\\S+\\s+)?(карт|карточ|сч[её]т|аккаунт|логин|парол|данн|документ|удостовер)\\p{L}*"),
  re("(^|[^\\p{L}])(перевед|скин|кин[ьуе]|отправ|внес|влож|закин|пополн|оплат|заплат|пришл|назов|продикт|введ|дай)(и|ите|ь|ьте|ешь|шь|е|ёшь|у|те)?(?!\\p{L})\\s*(\\S+\\s*){0,4}"),
  re("(карта|шоты?)(ң|ңа|ңды|ңыз|ңызды|ңызға)\\p{L}*"),
  re("(^|[^\\p{L}])(аударасың|аударыңыз|жібер|жіберіңіз|салсаң|төлейсің|төлейсіз|төлеңіз|енгізіңіз)(?!\\p{L})"),
  re("\\byour\\s+(\\S+\\s+)?(card|account|login|password|id|details)\\b"),
  re("\\b(send|transfer|deposit|pay|put\\s+in)\\s+(\\S+\\s+){0,3}(\\$|₸|\\d|money|fee|me|us)"),
];
const NEG = re("(^|[^\\p{L}])(не|никогда|никому|ешқашан|ешкімге|never|don'?t|do\\s+not)(?!\\p{L})");

const KK_LETTERS = /[әғқңөұүһі]/iu;
const RU_WORDS = /(^|[^\p{L}])(и|в|на|не|с|по|для|за|что|это|как|или|от|до|без|мы|ты|вы|я|к|у|из|есть|при|а|но|можно|тебе|вам|нам)(?=[^\p{L}]|$)/giu;
const EN_WORDS = /\b(the|a|an|to|and|for|you|your|we|is|are|in|of|on|with|at|this|that|it|per|no|need|can)\b/gi;

export function detectLang(text: string): Lang | null {
  const kk = (text.match(new RegExp(KK_LETTERS.source, "giu")) ?? []).length;
  const ru = (text.match(RU_WORDS) ?? []).length;
  const en = (text.match(EN_WORDS) ?? []).length;
  if (kk >= 2) return "kk";
  if (ru === 0 && en === 0) return null;
  return ru >= en ? "ru" : "en";
}

export function wordsOf(text: string): string[] {
  return text.match(/[\p{L}\p{N}]{2,}/gu) ?? [];
}

export function understand(
  norm: string,
  hits: Hit[],
  opts: { aiUsed?: boolean; screenshot?: "ok" | "partial" | "unread" } = {},
): Understanding {
  const words = wordsOf(norm).length;
  const topics = TOPICS.filter(([, rx]) => rx.test(norm)).map(([id]) => id);
  const lang = detectLang(norm);
  const risk = hits.filter((h) => h.contribution > 0 && h.feature.category !== "interaction");
  const calm = hits.filter((h) => h.contribution < 0);
  const real = risk.filter((h) => h.feature.strength !== "weak");

  const unresolved: string[] = [];
  if (real.length === 0) {
    for (const sentence of norm.split(/[.!?\n]+/)) {
      if (NEG.test(sentence)) continue;
      for (const rx of REQUESTS) {
        const m = sentence.match(rx);
        if (m) unresolved.push(m[0].replace(/^[^\p{L}]+/u, "").trim());
      }
    }
  }

  const raises: ConfidenceNote[] = [];
  const lowers: ConfidenceNote[] = [];
  const up = (n: ConfidenceNote) => raises.push(n);
  const down = (n: ConfidenceNote) => lowers.push(n);

  if (words < MIN_WORDS) down("short");
  else if (words >= 12) up("enough_text");
  if (topics.length === 0) down("no_topic");
  else up("topic_known");
  if (!lang && words >= 3) down("unknown_language");
  if (unresolved.length && calm.length === 0) down("unresolved");
  if (opts.screenshot === "partial") down("screenshot_partial");
  if (opts.screenshot === "unread") down("screenshot_unread");
  if (real.some((h) => h.feature.strength === "strong")) up("strong_signal");
  if (real.length >= 2) up("several_signals");
  else if (real.length === 1 && real[0].feature.strength !== "strong") down("one_signal");
  if (risk.length && hits.some((h) => h.weight < 0)) down("mixed_signals");
  if (risk.length && risk.every((h) => h.typo)) down("typo_match");
  if (opts.aiUsed) up("ai_agrees");
  if (!risk.length && calm.length) up("legit_signs");

  const enough =
    words >= MIN_WORDS && topics.length > 0 && lang !== null && !lowers.includes("unresolved") && opts.screenshot !== "unread";

  // Two independent raises and nothing against = high. More against than for = low.
  const balance = raises.length - lowers.length;
  let level: ConfidenceLevel = balance >= 3 ? "high" : balance >= 1 ? "medium" : "low";
  // The part we could not read or understand may change the answer.
  if (level === "high" && lowers.some((n) => n === "screenshot_unread" || n === "screenshot_partial" || n === "unresolved")) level = "medium";
  if (risk.length === 0 && !enough) level = "low";
  return { level, enough, raises, lowers, words, topics, lang, unresolved: [...new Set(unresolved)] };
}
