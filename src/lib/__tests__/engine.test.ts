import { describe, expect, it } from "vitest";
import { analyze, dotGroups, extractAmount, extractRate, THRESHOLDS, verdictOf } from "../engine";
import { FEATURES, LLM_FEATURE_IDS } from "../features";
import { EXAMPLES } from "../../i18n";

describe("analyze", () => {
  it("flags card rental as Stop with card_rent as the top reason", () => {
    const a = analyze(EXAMPLES.dropper);
    expect(a.verdict).toBe("stop");
    expect(a.reasons[0].feature.id).toBe("card_rent");
    expect(a.kind).toBe("dropper");
  });

  it("flags the pyramid example and reads 25% a week as an annual rate", () => {
    const a = analyze(EXAMPLES.pyramid);
    expect(a.verdict).toBe("stop");
    expect(a.rate?.period).toBe("week");
    expect(a.rate!.annual).toBeCloseTo(13, 5);
  });

  it("an honest 0-0-12 installment is Safe", () => {
    const a = analyze(EXAMPLES.honest);
    expect(a.verdict).toBe("clear");
    expect(a.score).toBeLessThan(THRESHOLDS.check);
  });

  it("score is always between 1 and 99", () => {
    expect(analyze("").score).toBeGreaterThanOrEqual(1);
    const worst = analyze(EXAMPLES.dropper + " " + EXAMPLES.pyramid + " продиктуй код из смс AnyDesk");
    expect(worst.score).toBeLessThanOrEqual(99);
  });

  it("naming a licensed bank does not help when the sender asks for an SMS code", () => {
    const a = analyze("Служба безопасности Kaspi Bank. Продиктуйте код из SMS.");
    expect(a.calming).toEqual([]);
    expect(a.verdict).toBe("stop");
  });

  it("quotes whole words, not word fragments", () => {
    const a = analyze("Привет! Сдай свою карту в аренду на неделю.");
    expect(a.reasons[0].evidence).toMatch(/карту/);
    expect(a.reasons[0].evidence!.endsWith("карт")).toBe(false);
  });

  it("AI-found features count, with the verified quote as evidence, and slightly discounted", () => {
    const text = "Брат, твой пластик чисто подержать у меня, бабки сами капнут";
    const rules = analyze(text);
    const ai = analyze(text, { aiFeatures: ["card_rent"], aiQuotes: { card_rent: "твой пластик чисто подержать" } });
    expect(ai.score).toBeGreaterThan(rules.score);
    const hit = ai.hits.find((h) => h.feature.id === "card_rent")!;
    expect(hit.source).toBe("ai");
    expect(hit.evidence).toBe("твой пластик чисто подержать");
    expect(hit.confidence).toBeCloseTo(0.85, 5);
    expect(hit.contribution).toBeCloseTo(4.0 * 0.85, 5);
  });

  it("verdict thresholds", () => {
    expect(verdictOf(THRESHOLDS.check - 1)).toBe("clear");
    expect(verdictOf(THRESHOLDS.check)).toBe("check");
    expect(verdictOf(THRESHOLDS.stop)).toBe("stop");
  });
});

describe("dotGroups: the dots add up and every strike belongs to a reason", () => {
  it("groups never exceed the score and follow the reasons order", () => {
    const a = analyze(EXAMPLES.dropper);
    const g = dotGroups(a);
    expect(g).toHaveLength(a.reasons.length);
    expect(g.reduce((s, n) => s + n, 0)).toBeLessThanOrEqual(a.score);
    expect(g[0]).toBeGreaterThanOrEqual(g[1]);
  });
  it("no reasons, no groups", () => {
    expect(dotGroups(analyze("Привет, как дела?"))).toEqual([]);
  });
});

describe("extractRate / extractAmount", () => {
  it("separates a promised return from a loan cost", () => {
    expect(extractRate("доход 25% в неделю")?.side).toBe("return");
    expect(extractRate("займ, ставка 2% в день")?.side).toBe("cost");
  });
  it("reads amounts with spaces and k", () => {
    expect(extractAmount("платим 50 000 ₸")).toBe(50000);
    expect(extractAmount("плачу 55к.")).toBe(55000);
    expect(extractAmount("в 2 раза")).toBeUndefined();
  });
});

describe("feature catalog", () => {
  it("has unique ids and every AI-addressable id exists", () => {
    const ids = FEATURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of LLM_FEATURE_IDS) expect(ids).toContain(id);
  });
  it("has text in all three languages for every feature", () => {
    for (const f of FEATURES) {
      for (const l of ["ru", "kk", "en"] as const) {
        expect(f.label[l].length, `${f.id} label ${l}`).toBeGreaterThan(2);
        expect(f.why[l].length, `${f.id} why ${l}`).toBeGreaterThan(10);
      }
    }
  });
});
