// The old held-out set, now development data (see src/data/heldout.ts).
// A regression guard only; the independent numbers come from finalset.ts.
import { describe, expect, it } from "vitest";
import { analyze } from "../engine";
import { HELD_OUT } from "../../data/heldout";

export function heldOutReport() {
  const rows = HELD_OUT.map((h) => ({ ...h, a: analyze(h.text) }));
  const scams = rows.filter((r) => r.scam);
  const honest = rows.filter((r) => !r.scam);
  return {
    rows,
    stopRecall: scams.filter((r) => r.a.verdict === "stop").length / scams.length,
    flagged: scams.filter((r) => r.a.verdict === "stop" || r.a.verdict === "check").length / scams.length,
    falseStop: honest.filter((r) => r.a.verdict === "stop").length,
    falseCheck: honest.filter((r) => r.a.verdict === "check").length,
  };
}

describe("old held-out offers (rules only, no AI)", () => {
  const r = heldOutReport();
  it("never says Stop to an honest held-out offer", () => {
    expect(r.rows.filter((x) => !x.scam && x.a.verdict === "stop").map((x) => x.note)).toEqual([]);
  });
  it("regression floor: at least 55% get Stop, 95% get at least Check", () => {
    expect(r.stopRecall).toBeGreaterThanOrEqual(0.55);
    expect(r.flagged).toBeGreaterThanOrEqual(0.95);
  });
});
