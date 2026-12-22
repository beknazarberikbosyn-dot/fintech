// Honest evaluation: how good is Saq on offers it has never "seen"?
// Positive class = scam. A prediction is positive when the verdict is "stop".
// Compared with two baselines the jury always asks about:
//   1) "everything is fraud" — perfect recall, useless precision;
//   2) "simple keywords"     — what a quick hackathon filter would do.

import { analyze, THRESHOLDS, type Analysis, type Verdict } from "./engine";
import type { Labeled } from "../data/devset";
import { generate, type Offer } from "./generator";

export type Metrics = {
  tp: number; fp: number; tn: number; fn: number;
  precision: number; recall: number; f1: number; fpr: number;
};

export function metrics(pred: boolean[], truth: boolean[]): Metrics {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  pred.forEach((p, i) => {
    const t = truth[i];
    if (p && t) tp++; else if (p && !t) fp++; else if (!p && t) fn++; else tn++;
  });
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  const fpr = fp + tn ? fp / (fp + tn) : 0;
  return { tp, fp, tn, fn, precision, recall, f1, fpr };
}

const KEYWORDS = /(срочно|карт|доход|%|займ|перевод|заработ|инвест|бонус)/iu;

export type Row = { offer: Offer; score: number; saq: boolean; keywords: boolean };

export type EvalReport = {
  seed: number;
  n: number;
  rows: Row[];
  saq: Metrics;
  allFraud: Metrics;
  keywords: Metrics;
  decoys: { total: number; correct: number };
  threshold: number;
};

export function evaluate(seed = 2026, n = 200, threshold: number = THRESHOLDS.stop): EvalReport {
  const offers = generate(seed, n);
  const rows: Row[] = offers.map((offer) => {
    const score = analyze(offer.text).score;
    return { offer, score, saq: score >= threshold, keywords: KEYWORDS.test(offer.text) };
  });
  const truth = rows.map((r) => r.offer.label.scam);
  const decoyRows = rows.filter((r) => r.offer.label.decoy);
  return {
    seed,
    n,
    rows,
    threshold,
    saq: metrics(rows.map((r) => r.saq), truth),
    allFraud: metrics(rows.map(() => true), truth),
    keywords: metrics(rows.map((r) => r.keywords), truth),
    decoys: {
      total: decoyRows.length,
      correct: decoyRows.filter((r) => r.saq === r.offer.label.scam).length,
    },
  };
}

// ── Labelled sets: development and final ───────────────────────────────────

export type SetRow = { item: Labeled; verdict: Verdict; score: number };

export type SetReport = {
  rows: SetRow[];
  scams: number;
  honest: number;
  /** truth × what Saq said */
  matrix: Record<"scam" | "honest", Record<Verdict, number>>;
  /** "High risk" or "Needs a check" on a scheme. */
  caught: number;
  /** "No clear threats found" on a scheme: the dangerous mistake. */
  missed: number;
  /** "Not enough data" on a scheme: not caught, but no false comfort either. */
  notUnderstood: number;
  falseStop: number;
  /** "High risk" or "Needs a check" on an honest text. */
  falseAny: number;
  /** Positive = caught. */
  flag: Metrics;
  /** Positive = "High risk" only. */
  stop: Metrics;
};

export const TARGET = { recall: 0.9, falseAlarms: 0.1 } as const;

export function reportOf(rows: SetRow[]): SetReport {
  const empty = (): Record<Verdict, number> => ({ stop: 0, check: 0, unknown: 0, clear: 0 });
  const matrix = { scam: empty(), honest: empty() };
  for (const r of rows) matrix[r.item.scam ? "scam" : "honest"][r.verdict]++;
  const truth = rows.map((r) => r.item.scam);
  const { scam: S, honest: H } = matrix;
  return {
    rows,
    scams: S.stop + S.check + S.unknown + S.clear,
    honest: H.stop + H.check + H.unknown + H.clear,
    matrix,
    caught: S.stop + S.check,
    missed: S.clear,
    notUnderstood: S.unknown,
    falseStop: H.stop,
    falseAny: H.stop + H.check,
    flag: metrics(rows.map((r) => r.verdict === "stop" || r.verdict === "check"), truth),
    stop: metrics(rows.map((r) => r.verdict === "stop"), truth),
  };
}

/** `judge` is replaced in scripts/eval-ai.ts by the rules + AI pipeline. */
export function evaluateSet(items: Labeled[], judge: (text: string) => Pick<Analysis, "verdict" | "score"> = analyze): SetReport {
  return reportOf(
    items.map((item) => {
      const a = judge(item.text);
      return { item, verdict: a.verdict, score: a.score };
    }),
  );
}

export function groupBy<K extends string>(rep: SetReport, key: (r: SetRow) => K | undefined): [K, SetReport][] {
  const m = new Map<K, SetRow[]>();
  for (const r of rep.rows) {
    const k = key(r);
    if (k !== undefined) m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m].map(([k, rows]) => [k, reportOf(rows)]);
}

export const meetsTarget = (r: SetReport) => r.flag.recall >= TARGET.recall && r.flag.fpr <= TARGET.falseAlarms;

/** The generator's offers in the same shape, so all sets go through one report. */
export function syntheticSet(seed = 2026, n = 200): Labeled[] {
  return generate(seed, n).map((o) => ({
    text: o.text,
    scam: o.label.scam,
    lang: /-kz$/.test(o.label.template) ? "kk" : /-en$/.test(o.label.template) ? "en" : "ru",
    cat: o.label.scam ? (o.label.kind as Labeled["cat"]) : "honest",
  }));
}
