// Prints Saq accuracy on 200 synthetic offers and lists mistakes.
// Run: npm run eval
import { evaluate } from "../src/lib/evaluate";
import { LLM_FEATURE_IDS } from "../src/lib/features";
import { CATALOG_ENTRIES } from "../api/analyze";

// The serverless function keeps its own copy of the feature list; make sure it matches.
const apiIds = CATALOG_ENTRIES.map(([id]) => id).sort().join(",");
if (apiIds !== [...LLM_FEATURE_IDS].sort().join(",")) {
  console.error("api/analyze.ts CATALOG_ENTRIES is out of sync with features.ts");
  process.exit(1);
}

const rep = evaluate(Number(process.argv[2] ?? 2026), 200);
const fmt = (m: { precision: number; recall: number; f1: number; fpr: number }) =>
  `P=${m.precision.toFixed(2)} R=${m.recall.toFixed(2)} F1=${m.f1.toFixed(2)} FPR=${m.fpr.toFixed(2)}`;
console.log("Saq       ", fmt(rep.saq), rep.saq);
console.log("All fraud ", fmt(rep.allFraud));
console.log("Keywords  ", fmt(rep.keywords));
console.log("Decoys correct", rep.decoys);
const byT = new Map<string, number[]>();
for (const r of rep.rows) {
  const k = r.offer.label.template;
  byT.set(k, [...(byT.get(k) ?? []), r.score]);
}
for (const [k, v] of byT) console.log(k.padEnd(22), v.join(" "));
for (const r of rep.rows.filter((r) => r.saq !== r.offer.label.scam).slice(0, 8))
  console.log("MISS", r.score, r.offer.label.template, "|", r.offer.text);
