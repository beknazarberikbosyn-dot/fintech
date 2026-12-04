import { describe, expect, it } from "vitest";
import {
  assessTranscript,
  buildRemark,
  norm,
  ocrAgreement,
  runChain,
  runPipeline,
  verifyFindings,
  UNREADABLE,
  type Raw,
  type Sources,
  type Transport,
} from "../verify";

const IDS = new Set(["card_rent", "sms_code", "urgency", "guaranteed"]);
const TEXT = "Сдай свою карту в аренду, платим 50 000 ₸. Срочно, места заканчиваются!";

const raw = (findings: { id: string; quote: string }[]): Raw => ({ findings, summary: "s" });

describe("verifyFindings", () => {
  it("keeps a finding whose quote is in the text, ignoring case, ё and spaces", () => {
    const r = verifyFindings([{ id: "card_rent", quote: "СДАЙ  свою карту" }], TEXT, IDS);
    expect(r.verified).toEqual([{ id: "card_rent", quote: "СДАЙ  свою карту", origin: "user_text" }]);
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

  it("records where the quote was found: typed text first, then the screenshot transcription", () => {
    const src: Sources = { userText: "Срочно ответь", screenshot: "Сдай свою карту в аренду" };
    const r = verifyFindings(
      [
        { id: "urgency", quote: "Срочно ответь" },
        { id: "card_rent", quote: "сдай свою карту" },
      ],
      src,
      IDS,
    );
    expect(r.verified.map((e) => [e.id, e.origin])).toEqual([
      ["urgency", "user_text"],
      ["card_rent", "screenshot"],
    ]);
  });

  it("survives a malformed finding (no quote)", () => {
    const r = verifyFindings([{ id: "card_rent" } as unknown as { id: string; quote: string }], TEXT, IDS);
    expect(r.dropped[0].reason).toBe("quote_too_short");
  });

  it("norm is a fair comparison, not a loose one", () => {
    expect(norm("«Всё»  Ё")).toBe("все е");
    expect(norm("карта")).not.toBe(norm("карты"));
    expect(norm("kaрта")).toBe("карта"); // look-alike Latin letter inside a Cyrillic word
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
    const r = await runChain(t, TEXT, IDS);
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
    const r = await runChain(t, TEXT, IDS);
    expect(remarks).toHaveLength(2);
    expect(remarks[0]).toBeUndefined();
    expect(remarks[1]).toContain("скажи код из смс");
    expect(remarks[1]).toContain("does not appear");
    expect(r.passes).toBe(2);
  });

  it("never runs more than two passes, however bad the answers are", async () => {
    let calls = 0;
    const t: Transport = async () => (calls++, bad);
    const r = await runChain(t, TEXT, IDS);
    expect(calls).toBe(2);
    expect(r.passes).toBe(2);
    // the unverifiable finding never reaches the score
    expect(r.verified.map((f) => f.id)).toEqual(["card_rent"]);
  });

  it("the second pass cannot make the result worse: a tie keeps the first answer", async () => {
    const first = raw([{ id: "card_rent", quote: "сдай свою карту" }, { id: "sms_code", quote: "нет такого" }]);
    const second = raw([{ id: "urgency", quote: "срочно" }, { id: "guaranteed", quote: "нет такого" }]);
    let n = 0;
    const r = await runChain(async () => (n++ === 0 ? first : second), TEXT, IDS);
    expect(r.verified.map((f) => f.id)).toEqual(["card_rent"]);
  });

  it("a worse second pass is ignored", async () => {
    const first = raw([{ id: "card_rent", quote: "сдай свою карту" }, { id: "urgency", quote: "срочно" }, { id: "sms_code", quote: "нет такого" }]);
    const second = raw([]);
    let n = 0;
    const r = await runChain(async () => (n++ === 0 ? first : second), TEXT, IDS);
    expect(r.verified).toHaveLength(2);
  });

  it("a failed second pass (quota, network) returns the first answer instead of failing", async () => {
    let n = 0;
    const t: Transport = async () => {
      if (n++ === 1) throw new Error("429");
      return bad;
    };
    const r = await runChain(t, TEXT, IDS);
    expect(r.verified.map((f) => f.id)).toEqual(["card_rent"]);
    expect(r.passes).toBe(1);
  });

  it("a failed FIRST pass is an error: nothing to fall back to", async () => {
    await expect(runChain(async () => Promise.reject(new Error("down")), TEXT, IDS)).rejects.toThrow("down");
  });

  it("buildRemark states facts, not hints", () => {
    const m = buildRemark([{ id: "sms_code", quote: "abc def", reason: "quote_not_found" }]);
    expect(m).toContain("«abc def»");
    expect(m).toContain("Do not adjust quotes");
  });
});

describe("assessTranscript: a bad reading never becomes evidence", () => {
  it("accepts a clear transcription", () => {
    expect(assessTranscript({ text: "Сдай свою карту в аренду на неделю, платим 50 000 ₸", legibility: "good" }).ok).toBe(true);
  });
  it("rejects empty, too short, poor, mostly unreadable or noise", () => {
    expect(assessTranscript({ text: "", legibility: "good" }).issues).toContain("empty");
    expect(assessTranscript({ text: "Привет", legibility: "good" }).issues).toContain("too_short");
    expect(assessTranscript({ text: "Сдай свою карту в аренду на неделю", legibility: "poor" }).issues).toContain("poor_legibility");
    const holes = `Сдай ${UNREADABLE} ${UNREADABLE} в ${UNREADABLE} ${UNREADABLE} неделю`;
    expect(assessTranscript({ text: holes, legibility: "partial" }).issues).toContain("mostly_unreadable");
    expect(assessTranscript({ text: "|||///---___***###!!!", legibility: "good" }).issues).toContain("few_letters");
  });
});

describe("runPipeline: transcription and extraction are independent", () => {
  const SHOT = "Привет! Сдай свою карту в аренду, платим 50 000 ₸";

  it("the extractor gets text, never the image, and its quotes are checked against the separate transcription", async () => {
    const seen: Sources[] = [];
    const r = await runPipeline(
      {
        transcribe: async () => ({ text: SHOT, legibility: "good" }),
        extract: async (sources) => {
          seen.push(sources);
          return raw([{ id: "card_rent", quote: "сдай свою карту в аренду" }]);
        },
      },
      "",
      IDS,
    );
    expect(seen[0]).toEqual({ userText: "", screenshot: SHOT });
    expect(Object.keys(seen[0]).sort()).toEqual(["screenshot", "userText"]); // no image field exists
    expect(r.status).toBe("ok");
    expect(r.verified).toEqual([{ id: "card_rent", quote: "сдай свою карту в аренду", origin: "screenshot" }]);
  });

  it("the extractor cannot confirm itself: a quote that is not in the independent transcription is dropped", async () => {
    // Old design: the same call wrote the transcript AND the quote, so this passed.
    const r = await runPipeline(
      {
        transcribe: async () => ({ text: "Подработка курьером, оплата 8 000 ₸ за смену", legibility: "good" }),
        extract: async () => raw([{ id: "sms_code", quote: "продиктуй код из смс" }]),
      },
      "",
      IDS,
    );
    expect(r.verified).toEqual([]);
    expect(r.dropped.map((d) => d.reason)).toEqual(["quote_not_found"]);
    expect(r.passes).toBe(2); // it was given one chance to re-read, and still nothing
  });

  it("a poor transcription stops the pipeline before extraction", async () => {
    let extracted = false;
    const r = await runPipeline(
      {
        transcribe: async () => ({ text: `${UNREADABLE} ${UNREADABLE} карт ${UNREADABLE}`, legibility: "poor" }),
        extract: async () => ((extracted = true), raw([{ id: "card_rent", quote: "карт" }])),
      },
      "",
      IDS,
    );
    expect(extracted).toBe(false);
    expect(r.status).toBe("unreadable");
    expect(r.verified).toEqual([]);
    expect(r.passes).toBe(0);
  });

  it("text-only input never calls a transcriber and keeps the typed text as the only source", async () => {
    const r = await runPipeline({ extract: async () => raw([{ id: "urgency", quote: "срочно" }]) }, TEXT, IDS);
    expect(r.transcript).toBe("");
    expect(r.verified[0].origin).toBe("user_text");
  });

  it("a failed transcription is an error, not an empty 'safe' result", async () => {
    await expect(
      runPipeline({ transcribe: async () => Promise.reject(new Error("down")), extract: async () => raw([]) }, "", IDS),
    ).rejects.toThrow("down");
  });
});

describe("ocrAgreement: an independent on-device reading", () => {
  it("confirms when most words of the quote were read by OCR, tolerating noise", () => {
    expect(ocrAgreement("сдай свою карту в аренду", "Привет! Сдай свою карту в ареиду, платим")).toBe(true);
  });
  it("does not confirm words the OCR never saw", () => {
    expect(ocrAgreement("продиктуй код из смс", "Подработка курьером, оплата за смену")).toBe(false);
    expect(ocrAgreement("из в", "из в")).toBe(false); // no word long enough to count
  });
});
