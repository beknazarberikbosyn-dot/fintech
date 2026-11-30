import { describe, expect, it } from "vitest";
import { buildRemark, norm, runChain, verifyFindings, type Raw, type Transport } from "../verify";

const IDS = new Set(["card_rent", "sms_code", "urgency", "guaranteed"]);
const TEXT = "Сдай свою карту в аренду, платим 50 000 ₸. Срочно, места заканчиваются!";

const raw = (findings: { id: string; quote: string }[]): Raw => ({ transcript: TEXT, findings, summary: "s" });

describe("verifyFindings", () => {
  it("keeps a finding whose quote is in the text, ignoring case, ё and spaces", () => {
    const r = verifyFindings([{ id: "card_rent", quote: "СДАЙ  свою карту" }], TEXT, IDS);
    expect(r.verified.map((f) => f.id)).toEqual(["card_rent"]);
    expect(r.dropped).toEqual([]);
  });

  it("drops a quote that is not in the text (the model invented it)", () => {
    const r = verifyFindings([{ id: "sms_code", quote: "продиктуй код из смс" }], TEXT, IDS);
    expect(r.verified).toEqual([]);
    expect(r.dropped[0].reason).toBe("quote_not_found");
  });

  it("drops unknown ids, duplicates and too-short quotes", () => {
    const r = verifyFindings(
      [
        { id: "made_up", quote: "сдай свою карту" },
        { id: "urgency", quote: "срочно" },
        { id: "urgency", quote: "срочно" },
        { id: "card_rent", quote: "ка" },
      ],
      TEXT,
      IDS,
    );
    expect(r.verified.map((f) => f.id)).toEqual(["urgency"]);
    expect(r.dropped.map((d) => d.reason).sort()).toEqual(["duplicate", "quote_too_short", "unknown_id"]);
  });

  it("norm is a fair comparison, not a loose one", () => {
    expect(norm("«Всё»  Ё")).toBe("все е");
    expect(norm("карта")).not.toBe(norm("карты"));
  });
});

describe("runChain", () => {
  const good = raw([{ id: "card_rent", quote: "сдай свою карту в аренду" }]);
  const bad = raw([
    { id: "card_rent", quote: "сдай свою карту в аренду" },
    { id: "sms_code", quote: "скажи код из смс" },
  ]);

  it("accepts a clean answer after ONE pass", async () => {
    let calls = 0;
    const t: Transport = async () => (calls++, good);
    const r = await runChain(t, TEXT, false, IDS);
    expect(calls).toBe(1);
    expect(r.passes).toBe(1);
    expect(r.verified).toHaveLength(1);
  });

  it("runs a second pass when a quote is missing, with the facts in the remark", async () => {
    const remarks: (string | undefined)[] = [];
    const t: Transport = async (remark) => {
      remarks.push(remark);
      return remarks.length === 1 ? bad : good;
    };
    const r = await runChain(t, TEXT, false, IDS);
    expect(remarks).toHaveLength(2);
    expect(remarks[0]).toBeUndefined();
    expect(remarks[1]).toContain("скажи код из смс");
    expect(remarks[1]).toContain("does not appear");
    expect(r.passes).toBe(2);
  });

  it("never runs more than two passes, however bad the answers are", async () => {
    let calls = 0;
    const t: Transport = async () => (calls++, bad);
    const r = await runChain(t, TEXT, false, IDS);
    expect(calls).toBe(2);
    expect(r.passes).toBe(2);
    // the unverifiable finding never reaches the score
    expect(r.verified.map((f) => f.id)).toEqual(["card_rent"]);
  });

  it("the second pass cannot make the result worse: a tie keeps the first answer", async () => {
    const first = raw([{ id: "card_rent", quote: "сдай свою карту" }, { id: "sms_code", quote: "нет такого" }]);
    const second = raw([{ id: "urgency", quote: "срочно" }, { id: "guaranteed", quote: "нет такого" }]);
    let n = 0;
    const r = await runChain(async () => (n++ === 0 ? first : second), TEXT, false, IDS);
    expect(r.verified.map((f) => f.id)).toEqual(["card_rent"]);
  });

  it("a worse second pass is ignored", async () => {
    const first = raw([{ id: "card_rent", quote: "сдай свою карту" }, { id: "urgency", quote: "срочно" }, { id: "sms_code", quote: "нет такого" }]);
    const second = raw([]);
    let n = 0;
    const r = await runChain(async () => (n++ === 0 ? first : second), TEXT, false, IDS);
    expect(r.verified).toHaveLength(2);
  });

  it("a failed second pass (quota, network) returns the first answer instead of failing", async () => {
    let n = 0;
    const t: Transport = async () => {
      if (n++ === 1) throw new Error("429");
      return bad;
    };
    const r = await runChain(t, TEXT, false, IDS);
    expect(r.verified.map((f) => f.id)).toEqual(["card_rent"]);
    expect(r.passes).toBe(1);
  });

  it("a failed FIRST pass is an error: nothing to fall back to", async () => {
    await expect(runChain(async () => Promise.reject(new Error("down")), TEXT, false, IDS)).rejects.toThrow("down");
  });

  it("for a screenshot, the model's transcript is the source text", async () => {
    const shot: Raw = { transcript: "Переведи на карту куратора", findings: [{ id: "card_rent", quote: "на карту куратора" }], summary: "" };
    const r = await runChain(async () => shot, "", true, IDS);
    expect(r.verified).toHaveLength(1);
    // but for typed text the transcript is NOT trusted
    const r2 = await runChain(async () => shot, "совсем другой текст", false, IDS);
    expect(r2.verified).toHaveLength(0);
  });

  it("buildRemark states facts, not hints", () => {
    const m = buildRemark([{ id: "sms_code", quote: "abc def", reason: "quote_not_found" }]);
    expect(m).toContain("«abc def»");
    expect(m).toContain("Do not adjust quotes");
  });
});
