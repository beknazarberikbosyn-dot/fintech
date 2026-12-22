// Prints Saq accuracy on the synthetic, development and final sets.
// Run: npm run eval
import { evaluate, evaluateSet, groupBy, meetsTarget, type SetReport } from "../src/lib/evaluate";
import { DEV_ALL } from "../src/data/devset";
import { FINAL_SET } from "../src/data/finalset";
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

const line = (r: SetReport) =>
  `caught ${r.caught}/${r.scams}  not understood ${r.notUnderstood}  MISSED ${r.missed}  | honest: high risk ${r.falseStop}, any alarm ${r.falseAny}/${r.honest}, not understood ${r.matrix.honest.unknown}  | P=${r.flag.precision.toFixed(2)} R=${r.flag.recall.toFixed(2)} F1=${r.flag.f1.toFixed(2)}`;
for (const [name, items] of [["development", DEV_ALL], ["FINAL (never tuned on)", FINAL_SET]] as const) {
  const r = evaluateSet(items);
  console.log(`\n== ${name}: ${items.length} texts`);
  console.log(line(r));
  for (const [k, g] of groupBy(r, (x) => x.item.lang)) console.log(" ", k.padEnd(10), line(g));
  for (const [k, g] of groupBy(r, (x) => (x.item.scam ? x.item.cat : undefined))) console.log(" ", k.padEnd(10), `caught ${g.caught}/${g.scams}, high risk ${g.matrix.scam.stop}, missed ${g.missed}`);
  for (const [k, g] of groupBy(r, (x) => x.item.tag)) console.log(" ", k.padEnd(10), `caught ${g.caught}/${g.scams}, missed ${g.missed}`);
  if (process.argv.includes("--list"))
    for (const x of r.rows) if (x.item.scam ? x.verdict === "clear" || x.verdict === "unknown" : x.verdict === "stop" || x.verdict === "check") console.log("  !", x.verdict, x.score, "|", x.item.text);
}
console.log("\nTarget (≥90% caught, ≤10% false alarms) on the final set:", meetsTarget(evaluateSet(FINAL_SET)) ? "met" : "not met");
