// Rules + AI on the FINAL set. Needs ANTHROPIC_API_KEY and spends tokens:
//   ANTHROPIC_API_KEY=… npm run eval:ai
// Uses the real serverless function, the same masking and the same engine as
// the page, then writes the verdicts to src/data/ai-eval.json for /accuracy.
import { writeFileSync } from "node:fs";
import { POST } from "../api/analyze";
import { FINAL_SET } from "../src/data/finalset";
import { analyze, type AiEvidence } from "../src/lib/engine";
import { evaluateSet, reportOf } from "../src/lib/evaluate";
import { maskPersonal } from "../src/lib/mask";

if (!process.env.ANTHROPIC_API_KEY) {
  console.error("Set ANTHROPIC_API_KEY to run the AI evaluation. Nothing was measured.");
  process.exit(1);
}

async function one(text: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await POST(new Request("http://local/api/analyze", { method: "POST", body: JSON.stringify({ text: maskPersonal(text).text, lang: "ru" }) }));
    if (res.ok) {
      const r = (await res.json()) as { evidence: AiEvidence[] };
      const a = analyze(text, { aiEvidence: r.evidence, aiUsed: true });
      return { verdict: a.verdict, score: a.score };
    }
    await new Promise((ok) => setTimeout(ok, 2000 * (attempt + 1)));
  }
  throw new Error("the AI did not answer: the run is incomplete, nothing is written");
}

const verdicts: { verdict: ReturnType<typeof analyze>["verdict"]; score: number }[] = [];
for (let i = 0; i < FINAL_SET.length; i += 5) verdicts.push(...(await Promise.all(FINAL_SET.slice(i, i + 5).map((x) => one(x.text)))));
writeFileSync("src/data/ai-eval.json", JSON.stringify({ date: new Date().toISOString().slice(0, 10), verdicts }) + "\n");

const rules = evaluateSet(FINAL_SET);
const both = reportOf(FINAL_SET.map((item, i) => ({ item, ...verdicts[i] })));
for (const [n, r] of [["rules only", rules], ["rules + AI", both]] as const)
  console.log(n.padEnd(11), `caught ${r.caught}/${r.scams}, missed ${r.missed}, false alarms ${r.falseAny}/${r.honest}, F1 ${r.flag.f1.toFixed(2)}`);
