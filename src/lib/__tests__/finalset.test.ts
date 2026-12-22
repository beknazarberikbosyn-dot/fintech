// The final set is frozen. If this fails, someone edited it: move the old one
// out, write a new one, and say so in docs/AUDIT.md. Do not just update the hash.
import { describe, expect, it } from "vitest";
import { FINAL_SET } from "../../data/finalset";
import { DEV_ALL } from "../../data/devset";
import { TRAIN } from "../../data/trainset";
import { evaluateSet } from "../evaluate";

const fingerprint = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
};

describe("final set", () => {
  it("is unchanged since its only run", () => {
    expect(fingerprint(JSON.stringify(FINAL_SET))).toBe("6d46fe39");
  });
  it("shares no text with development or training data", () => {
    const seen = new Set([...DEV_ALL, ...TRAIN].map((x) => x.text.toLowerCase()));
    expect(FINAL_SET.filter((x) => seen.has(x.text.toLowerCase()))).toEqual([]);
  });
  it("covers every language and scheme category", () => {
    expect(new Set(FINAL_SET.map((x) => x.lang)).size).toBe(4);
    expect(new Set(FINAL_SET.map((x) => x.cat)).size).toBe(6);
  });
  it("measured numbers do not get worse unnoticed (measured, not a goal)", () => {
    const r = evaluateSet(FINAL_SET);
    expect(r.caught).toBeGreaterThanOrEqual(40);
    expect(r.missed).toBeLessThanOrEqual(3);
    expect(r.falseStop).toBe(0);
  });
});
