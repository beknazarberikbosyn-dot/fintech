// Saq risk engine: offer text → features → risk index 0–100 → risk level + top-3 reasons.
// Pure TypeScript, no network. The LLM (api/analyze.ts) may add features it
// found in a screenshot or messy text, but the index is always computed here.
//
// Three different things, never mixed:
//   - risk index (Analysis.score): 0–100, a hand-weighted logistic score.
//     It ranks offers by how many and how strong warning signs they carry.
//   - risk level (Analysis.verdict): safe / check / stop, thresholds on the index.
//   - probability of fraud (Analysis.probability): ALWAYS null today. A
//     probability needs calibration on independent, labelled real offers,
//     which Saq does not have yet (see CALIBRATION). The UI never shows the
//     index as "N% chance of fraud".
//
// How the index is built (each step is visible in Hit.contribution):
//   1. every matched feature gives weight × confidence;
//   2. features of one category describe the same risk: the strongest counts
//      in full, each further one adds GROUP_DECAY of its value;
//   3. weak features (urgency, Telegram, crypto…) together give at most WEAK_CAP;
//   4. signs of legitimacy are cancelled by any strong risk signal or
//      impersonation, and together take off at most CALM_CAP;
//   5. interactions add a bonus for typical combinations of independent signals;
//   6. index = 100 · σ(BIAS + Σ contributions), clamped to 1–99.

import {
  BIAS,
  CALM_CAP,
  DEPOSIT_RATE,
  FEATURES,
  FEATURE_BY_ID,
  GESV_CAP,
  GROUP_DECAY,
  INTERACTIONS,
  OVERRIDES_LEGITIMACY,
  WEAK_CAP,
  interactionFeature,
  type Feature,
  type SchemeKind,
} from "./features";
import { normalizeForMatch } from "./normalize";
import { extractContacts, lookupContacts, type Complaint } from "../data/complaints";

export type Verdict = "safe" | "check" | "stop";
/** Alias that reads better next to the index: the level IS the verdict. */
export type RiskLevel = Verdict;

/**
 * Where a hit came from.
 *  - rules: local patterns on the text;
 *  - ai: the LLM named it AND code found its quote in the text;
 *  - verified: confirmed by an external check (official registry). Reserved:
 *    Saq has no registry integration yet, so nothing produces it today.
 */
export type HitSource = "rules" | "ai" | "verified";

/** Which text the evidence was found in. */
export type EvidenceOrigin = "user_text" | "screenshot";

export type Hit = {
  feature: Feature;
  /** Base weight before confidence and grouping (logit). */
  weight: number;
  /** 0–1: how much we trust this detection (pattern reliability × source). */
  confidence: number;
  /** Final contribution in logit space after grouping and caps (what the UI shows). */
  contribution: number;
  /** Text fragment that triggered it, if any. */
  evidence?: string;
  source: HitSource;
  origin?: EvidenceOrigin;
  /** Why the contribution is smaller than weight × confidence, if it is. */
  adjusted?: "grouped" | "weak_capped" | "calm_capped" | "neutralized";
};

export type RateInfo = {
  /** Rate as written, e.g. 0.2 for "20%". */
  rate: number;
  period: "day" | "week" | "month" | "year";
  /** Simple annualized rate. */
  annual: number;
  /** Is it a cost (loan) or a promised return? */
  side: "return" | "cost";
  raw: string;
};

export type Analysis = {
  /** Risk index 0–100. NOT a probability. */
  score: number;
  /** Risk level from the index. */
  verdict: Verdict;
  /** Calibrated probability of fraud; null until Saq is calibrated on real data. */
  probability: number | null;
  kind: SchemeKind;
  hits: Hit[]; // non-zero contributions, sorted by |contribution| desc
  reasons: Hit[]; // top-3 positive contributions
  calming: Hit[]; // negative contributions that count
  /** Signs of legitimacy that were found but do not count, and why. */
  neutralized: Hit[];
  /** Banks named in the text: context only, never lowers the risk. */
  banksNamed: string[];
  /** Weak signals were capped: many small ones do not add up to "Stop". */
  weakCapped: boolean;
  rate?: RateInfo;
  amount?: number; // largest tenge amount mentioned
  contacts: string[];
  complaints: Complaint[];
  logit: number;
};

export const THRESHOLDS = { check: 35, stop: 65 } as const;

/** Honest status of the model. Shown in the UI and the docs. */
export const CALIBRATION = {
  calibrated: false,
  method: "hand-weighted logistic index",
  data: "synthetic offers only (src/lib/generator.ts)",
} as const;

/** Confidence factors for evidence that did not come from typed text read by rules. */
export const SOURCE_CONFIDENCE = {
  /** The LLM named a feature and its quote was found in the user's typed text. */
  ai_user_text: 0.85,
  /** Rules matched text that an AI transcribed from a screenshot. */
  rules_screenshot: 0.85,
  /** The LLM named a feature; the quote exists only in the screenshot transcription. */
  ai_screenshot: 0.65,
  /** …and an independent on-device OCR also read those words. */
  ai_screenshot_ocr: 0.8,
} as const;

export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export function verdictOf(score: number): Verdict {
  if (score >= THRESHOLDS.stop) return "stop";
  if (score >= THRESHOLDS.check) return "check";
  return "safe";
}

const PERIOD_WORDS: [RegExp, RateInfo["period"]][] = [
  [/^(в\s+день|в\s+сутки|ежедневно|daily|a\s+day|per\s+day|күніне|тәулігіне)/iu, "day"],
  [/^(в\s+неделю|за\s+неделю|еженедельно|weekly|a\s+week|per\s+week|аптасына|апта\s+сайын)/iu, "week"],
  [/^(в\s+месяц|за\s+месяц|ежемесячно|monthly|a\s+month|per\s+month|айына|ай\s+сайын)/iu, "month"],
  [/^(годовых|в\s+год|за\s+год|annual|a\s+year|per\s+year|жылдық|жылына)/iu, "year"],
];
const PER_YEAR = { day: 365, week: 52, month: 12, year: 1 } as const;
const LOAN_WORDS = /(займ|заём|кредит|микрокредит|несие|loan|переплат|ставк\p{L}*\s+по\s+займ|мфо)/iu;

export function extractRate(text: string): RateInfo | undefined {
  let best: RateInfo | undefined;
  for (const m of text.matchAll(/(\d+(?:[.,]\d+)?)\s*%\s*/g)) {
    const rate = parseFloat(m[1].replace(",", ".")) / 100;
    const tail = text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 24);
    let period: RateInfo["period"] = "year";
    for (const [rx, p] of PERIOD_WORDS) if (rx.test(tail)) period = p;
    // "0-0-12" style numbers never reach here (no % sign).
    const annual = rate * PER_YEAR[period];
    const around = text.slice(Math.max(0, (m.index ?? 0) - 60), (m.index ?? 0) + 60);
    const side: RateInfo["side"] = LOAN_WORDS.test(around) ? "cost" : "return";
    const info: RateInfo = { rate, period, annual, side, raw: (m[0] + tail.split(/[.,;!\n]/)[0]).trim() };
    if (!best || info.annual > best.annual) best = info;
  }
  return best;
}

export function extractAmount(text: string): number | undefined {
  let best: number | undefined;
  const rx = /(\d{1,3}(?:[\s ]\d{3})+|\d+)(?:[.,](\d+))?\s*(к|k|тыс\.?|мың|млн)?\s*(₸|тг|тенге|теңге|tenge|kzt)?/giu;
  for (const m of text.matchAll(rx)) {
    const hasCurrency = Boolean(m[4]);
    const mult = m[3] ? (/млн/i.test(m[3]) ? 1_000_000 : 1000) : 1;
    if (!hasCurrency && !m[3]) continue;
    const v = parseFloat(m[1].replace(/[\s ]/g, "") + (m[2] ? "." + m[2] : "")) * mult;
    if (v >= 500 && (!best || v > best)) best = v;
  }
  return best;
}

// ── Negation: "never tell anyone the SMS code" is a warning, not a request ──

/** A verb that asks the reader to do something. A match starting with one is a request. */
const REQUEST_VERB =
  /^(скинь|скиньте|отправь|отправьте|продиктуй|продиктуйте|скажи|скажите|назови|назовите|сообщи|сообщите|пришли|пришлите|дай|дайте|сдай|сдайте|передай|передайте|продай|отдай|установи|установите|скачай|оплати|оплатите|переведи|переведите|открой|откройте|оформи|оформите|send|tell|share|give|install|pay)(?![\p{L}])/u;
/** Kazakh puts the verb after the object: "кодты жібер". A request verb inside the match. */
const KK_REQUEST = /(жібер|айт|бер|сат|аудар)(іңіз|ыңыз|шы|ші)?(?![\p{L}])/u;
/** Negation right before the match ("не сообщайте", "never share"): always a warning. */
const NEG_ADJACENT =
  /(^|[^\p{L}])(не|ни|нет|никогда\s+не|никому\s+не|без|никаких|never|not|don'?t|do\s+not|no)\s+(\p{L}+\s+)?$/u;
/** Negation words that can govern a request a few words later. */
const NEG_WORD = /(^|[^\p{L}])(не|никогда|никому|никаких|без|never|don'?t|do\s+not|ешқашан|ешкімге)\s+/gu;
/** How many words may stand between a negation and the matched object ("не просим код из SMS и CVV"). */
const NEG_SCOPE_WORDS = 6;
/** Negation right after the match: "сотрудники банка никогда не спрашивают", "кодты ешкімге айтпаңыз". */
const NEG_AFTER =
  /^[\s,]*(\p{L}+\s+){0,2}(никогда\s+не|не\s+(звон|пиш|прос|спрашива|требу|попрос|нужн|существ|быва)|ешкімге|ешқашан|сұрама|айтпа|берме|жіберме|көрсетпе|is\s+never|never)/u;

/** Kazakh negation inside the match: "кодын ешкімге айтпаңыз". */
const NEG_INSIDE = /(ешкімге|ешқашан|айтпа|берме|жіберме|көрсетпе)/u;

/**
 * A negation a few words before the match governs it ("мы никогда не просим
 * код из SMS и CVV"), unless a request verb stands in between ("не бойся,
 * скинь CVV" is a request).
 */
function negatedNear(sentence: string): boolean {
  let last = -1;
  for (const m of sentence.matchAll(NEG_WORD)) last = (m.index ?? 0) + m[0].length;
  if (last < 0) return false;
  const gap = sentence.slice(last).split(/[\s,;:—-]+/).filter(Boolean);
  if (gap.length > NEG_SCOPE_WORDS) return false;
  return !gap.some((w) => REQUEST_VERB.test(w));
}

function isNegated(norm: string, start: number, end: number): boolean {
  const before = norm.slice(Math.max(0, start - 64), start);
  const sentence = before.split(/[.!?\n]/).pop() ?? "";
  const match = norm.slice(start, end);
  const after = (norm.slice(end, end + 40).split(/[.!?\n]/)[0] ?? "");
  if (NEG_ADJACENT.test(sentence)) return true;
  const isRequest = REQUEST_VERB.test(match) || KK_REQUEST.test(match);
  if (isRequest) return false;
  return NEG_INSIDE.test(match) || negatedNear(sentence) || NEG_AFTER.test(after);
}

/** The sentence a match sits in, for sentence-level exceptions. */
function sentenceAround(norm: string, start: number, end: number): string {
  const a = Math.max(norm.lastIndexOf(".", start), norm.lastIndexOf("!", start), norm.lastIndexOf("?", start), norm.lastIndexOf("\n", start));
  const tail = norm.slice(end).search(/[.!?\n]/);
  return norm.slice(a + 1, tail < 0 ? norm.length : end + tail);
}

/** First pattern hit (not negated), widened to whole words so the quote reads naturally. */
function firstMatch(f: Feature, text: string, norm: string): string | undefined {
  for (const rx of f.patterns) {
    const g = new RegExp(rx.source, rx.flags.includes("g") ? rx.flags : rx.flags + "g");
    for (const m of norm.matchAll(g)) {
      const at = m.index ?? 0;
      if (f.negatable && isNegated(norm, at, at + m[0].length)) continue;
      if (f.exceptIn && f.exceptIn.test(sentenceAround(norm, at, at + m[0].length))) continue;
      let start = at;
      let end = at + m[0].length;
      const word = /[\p{L}\p{N}_@-]/u;
      while (start > 0 && word.test(text[start - 1])) start--;
      while (end < text.length && word.test(text[end])) end++;
      return text.slice(start, end).trim();
    }
  }
  return undefined;
}

/** Is this feature found by the rules in the text (respecting negation)? */
export function matchFeature(f: Feature, text: string): string | undefined {
  return firstMatch(f, text, normalizeForMatch(text));
}

export type AiEvidence = {
  id: string;
  /** The exact words the server verified. */
  quote?: string;
  origin: EvidenceOrigin;
  /** An on-device OCR read the same words (screenshots only). */
  ocrConfirmed?: boolean;
};

export type AnalyzeOptions = {
  /** Features found by the LLM extractor (ids from LLM_FEATURE_IDS). */
  aiFeatures?: string[];
  /** id → verified quote, shown as evidence. */
  aiQuotes?: Record<string, string>;
  /** Richer form of the two fields above, with where each quote was found. */
  aiEvidence?: AiEvidence[];
  /**
   * Where `text` came from. "screenshot" = transcribed by AI from an image
   * and not yet confirmed by the user: rule hits get a lower confidence.
   */
  textOrigin?: EvidenceOrigin;
};

type Draft = Omit<Hit, "contribution" | "adjusted"> & { value: number };

export function analyze(text: string, opts: AnalyzeOptions = {}): Analysis {
  const norm = normalizeForMatch(text);
  const origin: EvidenceOrigin = opts.textOrigin ?? "user_text";
  const ruleFactor = origin === "screenshot" ? SOURCE_CONFIDENCE.rules_screenshot : 1;
  const drafts: Draft[] = [];
  const seen = new Set<string>();
  const add = (feature: Feature, weight: number, confidence: number, source: HitSource, evidence?: string, ev?: EvidenceOrigin) => {
    drafts.push({ feature, weight, confidence, value: weight * confidence, evidence, source, origin: ev });
    seen.add(feature.id);
  };

  // 1. Rules.
  const banksNamed: string[] = [];
  for (const f of FEATURES) {
    if (f.category === "bank_reference") {
      const ev = firstMatch(f, text, norm);
      if (ev) banksNamed.push(ev);
      continue;
    }
    if (f.weight === 0) continue; // computed features handled below
    const ev = firstMatch(f, text, norm);
    if (ev) add(f, f.weight, f.reliability * ruleFactor, "rules", ev, origin);
  }

  // Promised return vs a deposit; or loan cost vs the legal cap.
  const rate = extractRate(text);
  const hr = FEATURE_BY_ID.high_return;
  if (rate && rate.side === "return" && rate.annual > DEPOSIT_RATE * 2) {
    // Each doubling above the deposit rate adds ~0.7 to the logit.
    const w = Math.min(3.2, 0.9 + 0.7 * Math.log2(rate.annual / DEPOSIT_RATE));
    add(hr, w, ruleFactor, "rules", rate.raw, origin);
  } else {
    const ev = firstMatch(hr, text, norm);
    if (ev) add(hr, 1.8, hr.reliability * ruleFactor, "rules", ev, origin);
  }
  if (rate && rate.side === "cost" && rate.annual > GESV_CAP) {
    // Each doubling above the legal cap adds 0.8. Capped at 3.0: a rate several
    // times the legal maximum means an unlicensed lender, but not a dropper case.
    const w = Math.min(3.0, 1.0 + 0.8 * Math.log2(rate.annual / GESV_CAP));
    add(FEATURE_BY_ID.loan_overpay, w, ruleFactor, "rules", rate.raw, origin);
  }

  // Complaint base: graph signal (distinct schemes per contact).
  const contacts = extractContacts(text);
  const complaints = lookupContacts(contacts);
  if (complaints.length) {
    const schemes = new Set(complaints.flatMap((c) => c.schemes));
    const w = Math.min(2.4, 0.8 + 0.4 * schemes.size);
    add(FEATURE_BY_ID.complaint_hit, w, 1, "rules", complaints.map((c) => c.contact).join(", "), origin);
  }

  // 2. LLM-found features the rules missed (paraphrases, screenshot text).
  const aiList: AiEvidence[] =
    opts.aiEvidence ??
    (opts.aiFeatures ?? []).map((id) => ({ id, quote: opts.aiQuotes?.[id], origin: "user_text" as const }));
  for (const e of aiList) {
    const f = FEATURE_BY_ID[e.id];
    if (!f || seen.has(e.id) || f.category === "bank_reference" || f.category === "interaction") continue;
    const factor =
      e.origin === "user_text"
        ? SOURCE_CONFIDENCE.ai_user_text
        : e.ocrConfirmed
          ? SOURCE_CONFIDENCE.ai_screenshot_ocr
          : SOURCE_CONFIDENCE.ai_screenshot;
    const w = f.weight !== 0 ? f.weight : 1.6;
    add(f, w, factor, "ai", e.quote, e.origin);
  }

  const hits = combine(drafts);
  const logit = BIAS + hits.reduce((s, h) => s + h.contribution, 0);
  // Never 0 or 100: a second opinion is not a certainty.
  const score = Math.min(99, Math.max(1, Math.round(100 * sigmoid(logit))));
  const sorted = hits
    .filter((h) => h.contribution !== 0)
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const reasons = sorted.filter((h) => h.contribution > 0).slice(0, 3);
  const calming = sorted.filter((h) => h.contribution < 0);

  return {
    score,
    verdict: verdictOf(score),
    probability: null,
    kind: inferKind(reasons, calming),
    hits: sorted,
    reasons,
    calming,
    neutralized: hits.filter((h) => h.adjusted === "neutralized"),
    banksNamed: [...new Set(banksNamed)],
    weakCapped: hits.some((h) => h.adjusted === "weak_capped"),
    rate,
    amount: extractAmount(text),
    contacts,
    complaints,
    logit,
  };
}

/** Steps 2–5: grouping, weak cap, legitimacy rules, interactions. Pure, order-independent. */
export function combine(drafts: Draft[]): Hit[] {
  const out: Hit[] = drafts.map((d) => ({
    feature: d.feature,
    weight: d.weight,
    confidence: d.confidence,
    contribution: d.value,
    evidence: d.evidence,
    source: d.source,
    origin: d.origin,
  }));
  const risk = out.filter((h) => h.contribution > 0);
  const calm = out.filter((h) => h.contribution < 0);

  // Step 2: one category = one risk. Strongest in full, others × GROUP_DECAY.
  const byCat = new Map<string, Hit[]>();
  for (const h of [...risk, ...calm]) {
    const k = h.feature.category;
    byCat.set(k, [...(byCat.get(k) ?? []), h]);
  }
  for (const group of byCat.values()) {
    group.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
    group.slice(1).forEach((h) => {
      h.contribution *= GROUP_DECAY;
      h.adjusted = "grouped";
    });
  }

  // Step 3: weak signals together give at most WEAK_CAP.
  const weak = risk.filter((h) => h.feature.strength === "weak");
  const weakSum = weak.reduce((s, h) => s + h.contribution, 0);
  if (weakSum > WEAK_CAP) {
    const k = WEAK_CAP / weakSum;
    weak.forEach((h) => {
      h.contribution *= k;
      h.adjusted = "weak_capped";
    });
  }

  // Step 4: legitimacy does not survive a strong risk signal or impersonation;
  // otherwise it takes off at most CALM_CAP.
  const present = new Set(risk.map((h) => h.feature.id));
  const overridden = [...present].some((id) => OVERRIDES_LEGITIMACY.has(id));
  if (overridden) {
    calm.forEach((h) => {
      h.contribution = 0;
      h.adjusted = "neutralized";
    });
  } else {
    const calmSum = -calm.reduce((s, h) => s + h.contribution, 0);
    if (calmSum > CALM_CAP) {
      const k = CALM_CAP / calmSum;
      calm.forEach((h) => {
        h.contribution *= k;
        h.adjusted = "calm_capped";
      });
    }
  }

  // Step 5: interactions of independent signals.
  for (const i of INTERACTIONS) {
    if (!i.allOf.every((anyOf) => anyOf.some((id) => present.has(id)))) continue;
    const parts = risk.filter((h) => i.allOf.some((anyOf) => anyOf.includes(h.feature.id)));
    const confidence = Math.min(...parts.map((h) => h.confidence));
    out.push({
      feature: interactionFeature(i),
      weight: i.bonus,
      confidence,
      contribution: i.bonus * confidence,
      source: parts.every((h) => h.source === "rules") ? "rules" : "ai",
    });
  }
  return out;
}

function inferKind(reasons: Hit[], calming: Hit[]): SchemeKind {
  const tally = new Map<SchemeKind, number>();
  for (const h of reasons) {
    const k = h.feature.kind;
    if (k) tally.set(k, (tally.get(k) ?? 0) + h.contribution);
  }
  let best: SchemeKind = "honest";
  let max = 0;
  for (const [k, v] of tally) if (v > max) [best, max] = [k, v];
  if (max === 0 && calming.length === 0) return "honest";
  return best;
}

/** Share of the score each reason explains, for the bar chart (sums to ≤ 1). */
export function shares(a: Analysis): number[] {
  const total = a.hits.reduce((s, h) => s + Math.max(0, h.contribution), 0) || 1;
  return a.reasons.map((h) => h.contribution / total);
}

/**
 * How many of the score's dots each listed reason struck.
 * The score is split across all risk-raising signals in proportion to their
 * weight (largest-remainder rounding); the first entries are the top-3
 * reasons in display order, the remainder belongs to smaller signals and the
 * baseline. Counts always add up to the score.
 */
export function dotGroups(a: Analysis): number[] {
  const pos = a.hits.filter((h) => h.contribution > 0);
  const total = pos.reduce((s, h) => s + h.contribution, 0);
  if (!total || a.reasons.length === 0) return [];
  const raw = a.reasons.map((h) => (a.score * h.contribution) / total);
  const counts = raw.map(Math.floor);
  let left = Math.round(raw.reduce((s, x) => s + x, 0)) - counts.reduce((s, x) => s + x, 0);
  raw
    .map((x, i) => [x - Math.floor(x), i] as const)
    .sort((p, q) => q[0] - p[0])
    .forEach(([, i]) => {
      if (left > 0) {
        counts[i]++;
        left--;
      }
    });
  return counts;
}
