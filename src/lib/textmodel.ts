// A small text classifier: logistic regression over pieces of words and the
// concepts of concepts.ts. It runs on the device (a few dozen KB, no network).
//
// It does not replace the rules and never decides alone that something is
// fine. It answers one question the rules cannot: "no known phrase here, but
// does the text SOUND like the schemes we have collected?" Weights are fitted
// by scripts/train-text.ts on the development data only, never on finalset.ts.

import { conceptFlags } from "./concepts";

export const DIMS = 8192;

export type TextModel = { bias: number; /** base64 of Int8Array(DIMS) */ w: string; scale: number; threshold: number; trainedOn: number };

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % DIMS;
}

/** Sparse unit vector: hashed index → value, plus which word produced it. */
export function vectorize(norm: string): Map<number, { v: number; word: string }> {
  const m = new Map<number, { v: number; word: string }>();
  const put = (key: string, v: number, word: string) => {
    const i = hash(key);
    const have = m.get(i);
    if (!have || have.v < v) m.set(i, { v, word });
  };
  const text = norm.replace(/https?:\/\/\S+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?/g, " урл ").replace(/\d[\d\s.,]*/g, " 0 ");
  const words = text.match(/\p{L}+|0|%|₸|\$/gu) ?? [];
  let prev = "";
  for (const raw of words) {
    const stem = raw.slice(0, 5);
    put(`w:${stem}`, 1, raw);
    if (prev) put(`b:${prev}_${stem}`, 0.7, raw);
    prev = stem;
    const p = `<${raw}>`;
    for (const n of [3, 4]) for (let i = 0; i + n <= p.length; i++) put(`c:${p.slice(i, i + n)}`, 0.45, raw);
  }
  for (const c of conceptFlags(norm)) put(`k:${c}`, 1.6, "");
  const len = Math.sqrt([...m.values()].reduce((s, x) => s + x.v * x.v, 0)) || 1;
  for (const x of m.values()) x.v /= len;
  return m;
}

let cache: { src: string; w: Int8Array } | null = null;
function weights(model: TextModel): Int8Array {
  if (cache?.src !== model.w) {
    const bin = atob(model.w);
    const w = new Int8Array(bin.length);
    for (let i = 0; i < bin.length; i++) w[i] = (bin.charCodeAt(i) << 24) >> 24;
    cache = { src: model.w, w };
  }
  return cache.w;
}

export type Likeness = { /** 0–1, similarity to collected schemes; not a probability of fraud. */ value: number; words: string[] };

export function likeness(norm: string, model: TextModel): Likeness {
  const w = weights(model);
  let z = model.bias;
  const by = new Map<string, number>();
  for (const [i, { v, word }] of vectorize(norm)) {
    const c = w[i] * model.scale * v;
    z += c;
    if (word.length > 2) by.set(word, (by.get(word) ?? 0) + c);
  }
  const words = [...by].filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([x]) => x);
  return { value: 1 / (1 + Math.exp(-z)), words };
}

export type Example = { norm: string; y: 0 | 1; weight: number };

/** Full-batch training with L2 (Adam). Deterministic: no random start, no shuffling. */
export function fit(data: Example[], l2 = 0.002, steps = 250): { w: Float64Array; bias: number } {
  const xs = data.map((d) => [...vectorize(d.norm)].map(([i, x]) => [i, x.v] as const));
  const pos = data.reduce((s, d) => s + (d.y ? d.weight : 0), 0);
  const neg = data.reduce((s, d) => s + (d.y ? 0 : d.weight), 0);
  const w = new Float64Array(DIMS);
  let bias = 0;
  const m = new Float64Array(DIMS + 1);
  const u = new Float64Array(DIMS + 1);
  const g = new Float64Array(DIMS + 1);
  for (let t = 1; t <= steps; t++) {
    for (let i = 0; i < DIMS; i++) g[i] = l2 * w[i];
    g[DIMS] = 0;
    xs.forEach((x, k) => {
      const z = x.reduce((s, [i, v]) => s + w[i] * v, bias);
      const d = data[k];
      // Both classes weigh the same whatever their size.
      const e = ((1 / (1 + Math.exp(-z)) - d.y) * d.weight) / (2 * (d.y ? pos : neg));
      for (const [i, v] of x) g[i] += e * v;
      g[DIMS] += e;
    });
    for (let i = 0; i <= DIMS; i++) {
      m[i] = 0.9 * m[i] + 0.1 * g[i];
      u[i] = 0.999 * u[i] + 0.001 * g[i] * g[i];
      const step = (0.15 * (m[i] / (1 - 0.9 ** t))) / (Math.sqrt(u[i] / (1 - 0.999 ** t)) + 1e-8);
      if (i < DIMS) w[i] -= step;
      else bias -= step;
    }
  }
  return { w, bias };
}

export function predict(norm: string, f: { w: Float64Array; bias: number }): number {
  let z = f.bias;
  for (const [i, { v }] of vectorize(norm)) z += f.w[i] * v;
  return 1 / (1 + Math.exp(-z));
}
