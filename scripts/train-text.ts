// Trains the on-device text model and writes src/data/textmodel.json.
//   npm run train        fit on all development data
//   npm run train -- cv  cross-validation only (nothing written)
// finalset.ts is not imported here on purpose.
import { writeFileSync } from "node:fs";
import { DEV_ALL } from "../src/data/devset";
import { TRAIN } from "../src/data/trainset";
import { syntheticSet } from "../src/lib/evaluate";
import { normalizeForMatch } from "../src/lib/normalize";
import { DIMS, fit, predict, type Example } from "../src/lib/textmodel";

const L2 = 0.0005;
const STEPS = 160;
/** Allowed share of honest development texts above the threshold (measured by cross-validation). */
const FALSE_ALARMS = 0.05;

const ex = (x: { text: string; scam: boolean }, weight = 1): Example => ({ norm: normalizeForMatch(x.text), y: x.scam ? 1 : 0, weight });
const real = [...DEV_ALL, ...TRAIN].map((x) => ex(x));
// Two texts per generator template, at a low weight: they are nearly identical.
const seen = new Map<string, number>();
const synthetic = syntheticSet(5, 400)
  .filter((x) => {
    const k = x.text.slice(0, 12);
    seen.set(k, (seen.get(k) ?? 0) + 1);
    return seen.get(k)! <= 2;
  })
  .map((x) => ex(x, 0.3));

const K = 8;
const scores = new Array<number>(real.length).fill(0);
for (let f = 0; f < K; f++) {
  const m = fit([...real.filter((_, i) => (i * 5) % K !== f), ...synthetic], L2, STEPS);
  real.forEach((d, i) => {
    if ((i * 5) % K === f) scores[i] = predict(d.norm, m);
  });
}
const honest = scores.filter((_, i) => !real[i].y).sort((a, b) => b - a);
const scams = scores.filter((_, i) => real[i].y);
const at = (q: number) => honest[Math.floor(q * honest.length)];
for (const q of [0.03, 0.05, 0.1, 0.15]) console.log(`false alarms ≤${q}: threshold ${at(q).toFixed(2)}, schemes caught ${(scams.filter((s) => s > at(q)).length / scams.length).toFixed(2)}`);

if (process.argv[2] !== "cv") {
  const m = fit([...real, ...synthetic], L2, STEPS);
  const max = m.w.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  const q = Int8Array.from(m.w, (x) => Math.round((x / max) * 127));
  const model = { bias: +m.bias.toFixed(4), scale: +(max / 127).toFixed(6), threshold: +at(FALSE_ALARMS).toFixed(3), trainedOn: real.length, w: Buffer.from(q.buffer).toString("base64") };
  writeFileSync("src/data/textmodel.json", JSON.stringify(model) + "\n");
  console.log(`written: ${real.length} texts, ${DIMS} weights, threshold ${model.threshold}`);
}
