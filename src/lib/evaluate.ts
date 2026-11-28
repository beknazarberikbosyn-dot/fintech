// Honest evaluation: how good is Saq on offers it has never "seen"?
// Positive class = scam. A prediction is positive when the verdict is "stop".
// Compared with two baselines the jury always asks about:
//   1) "everything is fraud" — perfect recall, useless precision;
//   2) "simple keywords"     — what a quick hackathon filter would do.

import { analyze, THRESHOLDS } from "./engine";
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
