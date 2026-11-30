// Saq risk engine: offer text → features → score 0–100 → verdict + top-3 reasons.
// Pure TypeScript, no network. The LLM (api/analyze.ts) may add features it
// found in a screenshot or messy text, but the score is always computed here.

import {
  BIAS,
  DEPOSIT_RATE,
  FEATURES,
  FEATURE_BY_ID,
  GESV_CAP,
  type Feature,
  type SchemeKind,
} from "./features";
import { extractContacts, lookupContacts, type Complaint } from "../data/complaints";

export type Verdict = "safe" | "check" | "stop";

export type Hit = {
  feature: Feature;
  /** Contribution in logit space (what the bar in the UI shows). */
  contribution: number;
  /** Text fragment that triggered it, if any. */
  evidence?: string;
  source: "rules" | "ai";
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
  score: number;
  verdict: Verdict;
  kind: SchemeKind;
  hits: Hit[]; // sorted by |contribution| desc
  reasons: Hit[]; // top-3 positive contributions
  calming: Hit[]; // negative contributions
  rate?: RateInfo;
  amount?: number; // largest tenge amount mentioned
  contacts: string[];
  complaints: Complaint[];
  logit: number;
};

export const THRESHOLDS = { check: 35, stop: 65 } as const;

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
  const rx = /(\d{1,3}(?:[\s ]\d{3})+|\d+)(?:[.,](\d+))?\s*(к|k|тыс\.?|мың|млн)?\s*(₸|тг|тенге|теңге|tenge|kzt)?/giu;
  for (const m of text.matchAll(rx)) {
    const hasCurrency = Boolean(m[4]);
    const mult = m[3] ? (/млн/i.test(m[3]) ? 1_000_000 : 1000) : 1;
    if (!hasCurrency && !m[3]) continue;
    const v = parseFloat(m[1].replace(/[\s ]/g, "") + (m[2] ? "." + m[2] : "")) * mult;
    if (v >= 500 && (!best || v > best)) best = v;
  }
  return best;
}

/** First pattern hit, widened to whole words so the quote reads naturally. */
function firstMatch(f: Feature, text: string): string | undefined {
  for (const rx of f.patterns) {
    const m = rx.exec(text);
    if (!m) continue;
    let start = m.index;
    let end = m.index + m[0].length;
    const word = /[\p{L}\p{N}_@-]/u;
    while (start > 0 && word.test(text[start - 1])) start--;
    while (end < text.length && word.test(text[end])) end++;
    return text.slice(start, end).trim();
  }
  return undefined;
}

export type AnalyzeOptions = {
  /** Features found by the LLM extractor (ids from LLM_FEATURE_IDS). */
  aiFeatures?: string[];
  /** id → verified quote, shown as evidence. */
  aiQuotes?: Record<string, string>;
};

export function analyze(text: string, opts: AnalyzeOptions = {}): Analysis {
  const hits: Hit[] = [];
  const seen = new Set<string>();

  for (const f of FEATURES) {
    if (f.weight === 0) continue; // computed features handled below
    const ev = firstMatch(f, text);
    if (ev) {
      hits.push({ feature: f, contribution: f.weight, evidence: ev, source: "rules" });
      seen.add(f.id);
    }
  }

  // Promised return vs a deposit; or loan cost vs the legal cap.
  const rate = extractRate(text);
  if (rate && rate.side === "return" && rate.annual > DEPOSIT_RATE * 2) {
    // Each doubling above the deposit rate adds ~0.7 to the logit.
    const w = Math.min(3.2, 0.9 + 0.7 * Math.log2(rate.annual / DEPOSIT_RATE));
    hits.push({ feature: FEATURE_BY_ID.high_return, contribution: w, evidence: rate.raw, source: "rules" });
    seen.add("high_return");
  } else if (!seen.has("high_return")) {
    const ev = firstMatch(FEATURE_BY_ID.high_return, text);
    if (ev) {
      hits.push({ feature: FEATURE_BY_ID.high_return, contribution: 1.8, evidence: ev, source: "rules" });
      seen.add("high_return");
    }
  }
  if (rate && rate.side === "cost" && rate.annual > GESV_CAP) {
    const w = Math.min(2.6, 1.0 + 0.8 * Math.log2(rate.annual / GESV_CAP));
    hits.push({ feature: FEATURE_BY_ID.loan_overpay, contribution: w, evidence: rate.raw, source: "rules" });
    seen.add("loan_overpay");
  }

  // Complaint base: graph signal (distinct schemes per contact).
  const contacts = extractContacts(text);
  const complaints = lookupContacts(contacts);
  if (complaints.length) {
    const schemes = new Set(complaints.flatMap((c) => c.schemes));
    const w = Math.min(2.4, 0.8 + 0.4 * schemes.size);
    hits.push({
      feature: FEATURE_BY_ID.complaint_hit,
      contribution: w,
      evidence: complaints.map((c) => c.contact).join(", "),
      source: "rules",
    });
    seen.add("complaint_hit");
  }

  // LLM-found features the rules missed (e.g. paraphrases, screenshot text).
  for (const id of opts.aiFeatures ?? []) {
    const f = FEATURE_BY_ID[id];
    if (!f || seen.has(id)) continue;
    const w = f.weight !== 0 ? f.weight * 0.85 : 1.6; // AI evidence is slightly discounted
    hits.push({ feature: f, contribution: w, evidence: opts.aiQuotes?.[id], source: "ai" });
    seen.add(id);
  }

  // Impersonation cancels the "licensed bank" discount: a scammer naming
  // Kaspi Bank is not Kaspi Bank.
  const impersonating = seen.has("impersonation") || seen.has("sms_code") || seen.has("card_rent");
  const effective = hits.map((h) =>
    impersonating && h.contribution < 0 && h.feature.id === "licensed" ? { ...h, contribution: 0 } : h,
  );

  const logit = BIAS + effective.reduce((s, h) => s + h.contribution, 0);
  // Never 0 or 100: a second opinion is not a certainty.
  const score = Math.min(99, Math.max(1, Math.round(100 * sigmoid(logit))));
  const sorted = effective
    .filter((h) => h.contribution !== 0)
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const reasons = sorted.filter((h) => h.contribution > 0).slice(0, 3);
  const calming = sorted.filter((h) => h.contribution < 0);

  return {
    score,
    verdict: verdictOf(score),
    kind: inferKind(reasons, calming),
    hits: sorted,
    reasons,
    calming,
    rate,
    amount: extractAmount(text),
    contacts,
    complaints,
    logit,
  };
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
