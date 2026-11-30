import { describe, expect, it } from "vitest";
import { DAYS, DEFAULT_BUDGET, forecast } from "../budget";
import { formatAnnual, installmentAnnualRate, loanAnnualRate, monthlyRate } from "../irr";
import { generate, generateOne } from "../generator";
import { evaluate } from "../evaluate";
import { ACTIONS, makeEpisode, MAX_STEPS, score, type ActionId } from "../investigate";

const NO_STRESS = { sideJobLostDays: 0, stipendDelayDays: 0 };

describe("irr", () => {
  it("no markup means 0%: an honest 0-0-12 is reported as such", () => {
    expect(installmentAnnualRate(300000, 12, 0)).toBe(0);
  });
  it("a 20% markup over 12 months is about 40% a year, not 20%", () => {
    const r = installmentAnnualRate(300000, 12, 0.2);
    expect(r).toBeGreaterThan(0.35);
    expect(r).toBeLessThan(0.45);
  });
  it("monthlyRate solves the annuity equation", () => {
    const r = monthlyRate(100000, 9456, 12); // ≈ 2% a month
    expect(r).toBeCloseTo(0.0197, 3);
  });
  it("2% a day for 30 days is thousands of percent a year", () => {
    expect(loanAnnualRate(100000, 160000, 30)).toBeGreaterThan(100);
    expect(formatAnnual(loanAnnualRate(100000, 160000, 30))).toBe(">10 000%");
  });
  it("formats small and medium rates", () => {
    expect(formatAnnual(0.056)).toBe("5,6%");
    expect(formatAnnual(0.4)).toBe("40%");
    expect(formatAnnual(0)).toBe("0%");
  });
});

describe("forecast", () => {
  it("simulates exactly 91 daily points", () => {
    const f = forecast(DEFAULT_BUDGET, { kind: "none" }, NO_STRESS);
    expect(f.yes).toHaveLength(DAYS + 1);
  });
  it("a 2%-a-day microloan costs money and creates a gap", () => {
    const f = forecast(DEFAULT_BUDGET, { kind: "microloan", principal: 100000, dailyRate: 0.02, days: 30 }, NO_STRESS);
    expect(f.overpay).toBe(60000);
    expect(f.firstGapDay).not.toBeNull();
  });
  it("a dropper's card is frozen from day 9", () => {
    const f = forecast(DEFAULT_BUDGET, { kind: "dropper", payment: 50000 }, NO_STRESS);
    expect(f.frozenFrom).toBe(9);
    expect(f.yes[9].frozen).toBe(true);
  });
  it("stress test (side job lost) never improves the minimum balance", () => {
    const calm = forecast(DEFAULT_BUDGET, { kind: "none" }, NO_STRESS);
    const hard = forecast(DEFAULT_BUDGET, { kind: "none" }, { sideJobLostDays: 30, stipendDelayDays: 7 });
    expect(hard.minBalance).toBeLessThanOrEqual(calm.minBalance);
  });
});

describe("generator and honest evaluation", () => {
  it("is deterministic per seed", () => {
    expect(generate(7, 20).map((o) => o.text)).toEqual(generate(7, 20).map((o) => o.text));
    expect(generate(7, 5)[0].text).not.toBe(generate(8, 5)[0].text);
  });
  it("includes decoys: honest offers that look scary and scams without obvious words", () => {
    const offers = generate(2026, 200);
    expect(offers.some((o) => o.label.decoy && !o.label.scam)).toBe(true);
    expect(offers.some((o) => o.label.decoy && o.label.scam)).toBe(true);
  });
  it("Saq beats both baselines on F1 and never cries wolf on clean offers", () => {
    const r = evaluate(2026, 200);
    expect(r.saq.f1).toBeGreaterThan(r.keywords.f1);
    expect(r.saq.f1).toBeGreaterThan(r.allFraud.f1);
    expect(r.saq.fpr).toBeLessThanOrEqual(0.02);
    expect(r.saq.f1).toBeGreaterThanOrEqual(0.9); // regression guard
  });
  it("holds on other seeds too (not tuned to one)", () => {
    for (const seed of [1, 42, 777]) expect(evaluate(seed, 200).saq.f1, `seed ${seed}`).toBeGreaterThanOrEqual(0.88);
  });
});

describe("investigation reward = 2·F1 − 1 − 0.03·steps", () => {
  const find = (scam: boolean) => {
    for (let s = 1; s < 400; s++) if (makeEpisode(s).offer.label.scam === scam) return makeEpisode(s);
    throw new Error("no episode");
  };
  const all = ACTIONS.slice(0, MAX_STEPS).map((a) => a.id as ActionId);

  it("calling an honest offer a scheme costs a full point plus steps", () => {
    const ep = find(false);
    const o = score(ep, true, ep.textEvidence.map((e) => e.id), 2, ["license", "rate"]);
    expect(o.falseAccusation).toBe(true);
    expect(o.reward).toBe(-1.06);
  });
  it("clearing an honest offer without accusing anything is a perfect answer minus steps", () => {
    const ep = find(false);
    const o = score(ep, false, [], 3, ["license", "rate", "contract"]);
    expect(o.f1).toBe(1);
    expect(o.reward).toBe(0.91);
  });
  it("'flag it all' cannot beat marking only what is proven", () => {
    const ep = find(true);
    const everything = [...ep.textEvidence.map((e) => e.id), ...all.map((a) => ep.reveal[a].id)];
    const flagAll = score(ep, true, everything, MAX_STEPS, all);
    const proven = [...ep.textEvidence, ...all.map((a) => ep.reveal[a])].filter((e) => e.red).map((e) => e.id);
    const careful = score(ep, true, proven, MAX_STEPS, all);
    expect(careful.reward).toBeGreaterThanOrEqual(flagAll.reward);
  });
  it("a wrong verdict is always −1 minus steps", () => {
    const ep = find(true);
    const o = score(ep, false, [], 4, ["license"]);
    expect(o.reward).toBe(-1.12);
  });
  it("episodes are reproducible from the seed", () => {
    expect(makeEpisode(5).offer.text).toBe(makeEpisode(5).offer.text);
    expect(generateOne(5).text).toBe(makeEpisode(5).offer.text);
  });
});
