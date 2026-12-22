// "No false sense of safety": four states, confidence apart from the index,
// sources analysed separately, personal data masked before it leaves.
import { describe, expect, it } from "vitest";
import { analyze, analyzeParts, THRESHOLDS } from "../engine";
import { maskPersonal } from "../mask";
import { correctTypos, nearlyEqual } from "../typos";
import { runPipeline, type Sources } from "../verify";
import { DEV_ALL } from "../../data/devset";
import { evaluateSet } from "../evaluate";
import { flow } from "../../i18n.flow";

describe("silence of the rules is not safety", () => {
  for (const t of ["Привет", "asdf qwer zxcv tyui ghjk bnmm", "Salom, bugun uchrashamizmi yoki ertaga bo'ladimi", "🙂🙂🙂", "Мынаны көр"]) {
    it(`not enough data: ${t}`, () => expect(analyze(t).verdict).toBe("unknown"));
  }
  it("a request for money or data that no rule explains is not called clear", () => {
    const a = analyze("Здравствуйте, это насчёт вашего вопроса по карте, перешлите ваш логин Марату сегодня вечером");
    expect(a.verdict).not.toBe("clear");
  });
  it("an ordinary offer that was understood is clear", () => {
    const a = analyze("Кофейня ищет бариста на неполный день. Оформление по ТК, собеседование в офисе, зарплата 180 000 ₸.");
    expect(a.verdict).toBe("clear");
    expect(a.understanding.enough).toBe(true);
  });
  it("one real warning sign with nothing against it needs a check", () => {
    const a = analyze("Пригласи друзей в наш проект и получай бонусы каждую неделю");
    expect(a.score).toBeGreaterThanOrEqual(THRESHOLDS.check);
    expect(a.verdict).not.toBe("clear");
  });
});

describe("confidence is independent of the index", () => {
  it("a short scam is high risk without high confidence", () => {
    const a = analyze("Код из смс скинь");
    expect(a.verdict).toBe("stop");
    expect(a.understanding.level).not.toBe("high");
  });
  it("many signals in a long text give higher confidence than one in a short text", () => {
    const rank = { low: 0, medium: 1, high: 2 };
    const long = analyze("Инвест-клуб: доход 25% в неделю, гарантированный доход без риска. Стартовый пакет 20 000 ₸. Пригласи друзей и получай 10% с их вкладов.");
    const short = analyze("Код из смс скинь");
    expect(rank[long.understanding.level]).toBeGreaterThan(rank[short.understanding.level]);
  });
  it("an unread screenshot lowers confidence and is never counted as clear", () => {
    const t = "Кофейня ищет бариста на неполный день, зарплата 180 000 ₸ в месяц";
    expect(analyze(t).verdict).toBe("clear");
    expect(analyze(t, { screenshot: "unread" }).verdict).toBe("unknown");
  });
  it("every note has a text in all three languages", () => {
    const keys = Object.keys(flow.ru.notes).sort();
    for (const l of ["kk", "en"] as const) expect(Object.keys(flow[l].notes).sort()).toEqual(keys);
  });
});

describe("typed text and screenshot are separate sources", () => {
  const typed = "Посмотри, это нормально? Пишет знакомый из Телеграма про подработку";
  const shot = "Сдай свою карту в аренду на неделю, платим 50 000 ₸. Никому не говори.";
  it("the screenshot is not lost when there is typed text", () => {
    expect(analyze(typed).verdict).not.toBe("stop");
    const a = analyzeParts([{ text: typed, origin: "user_text" }, { text: shot, origin: "screenshot" }]);
    expect(a.verdict).toBe("stop");
    expect(a.sources).toEqual(["user_text", "screenshot"]);
    expect(a.hits.find((h) => h.feature.id === "card_rent")!.origin).toBe("screenshot");
  });
  it("the same signal in both counts once and remembers both places", () => {
    const one = analyze(shot);
    const both = analyzeParts([{ text: shot, origin: "user_text" }, { text: shot, origin: "screenshot" }]);
    expect(both.hits.filter((h) => h.feature.id === "card_rent")).toHaveLength(1);
    expect(both.hits.find((h) => h.feature.id === "card_rent")!.origins).toEqual(["user_text", "screenshot"]);
    expect(both.score).toBe(one.score);
  });
  it("order of the sources does not change the index", () => {
    const p = [{ text: typed, origin: "user_text" as const }, { text: shot, origin: "screenshot" as const }];
    expect(analyzeParts(p).score).toBe(analyzeParts([...p].reverse()).score);
  });
  it("a sentence cannot be glued from two sources", () => {
    const a = analyzeParts([{ text: "Просто скинь", origin: "user_text" }, { text: "код из смс", origin: "screenshot" }]);
    expect(a.hits.every((h) => !/скинь.*код/.test(h.evidence ?? ""))).toBe(true);
  });
  it("screenshot text read on the device goes to the extractor without any image call", async () => {
    let seen: Sources | undefined;
    const r = await runPipeline(
      {
        transcribe: async () => {
          throw new Error("must not be called");
        },
        extract: async (s) => {
          seen = s;
          return { summary: "", findings: [{ id: "card_rent", quote: "Сдай свою карту в аренду" }] };
        },
      },
      typed,
      new Set(["card_rent"]),
      shot,
    );
    expect(seen).toEqual({ userText: typed, screenshot: shot });
    expect(r.verified[0].origin).toBe("screenshot");
  });
});

describe("personal data is masked before sending", () => {
  const cases: [string, string][] = [
    ["Карта 4400 4300 1234 5678", "4400"],
    ["Мой ИИН 050412500123", "050412500123"],
    ["Звони +7 (701) 234-56-78", "234"],
    ["Звони 87012345678", "8701"],
    ["Пиши на aigerim@mail.kz", "aigerim"],
    ["Код 482913 никому", "482913"],
    ["CVV: 123", "123"],
    ["Жми https://kaspi-bonus.top/u/abc123", "abc123"],
    ["Счёт KZ12 3456 7890 1234 5678", "3456"],
    ["Пиши @easy_tenge_job", "easy_tenge"],
  ];
  for (const [text, secret] of cases) it(text, () => expect(maskPersonal(text).text).not.toContain(secret));
  it("keeps what the analysis needs: amounts, rates, the domain", () => {
    const m = maskPersonal("Доход 25% в неделю, взнос 50 000 ₸, сайт kaspi-bonus.top/u/1").text;
    expect(m).toContain("25%");
    expect(m).toContain("50 000 ₸");
    expect(m).toContain("kaspi-bonus.top");
  });
});

describe("typos", () => {
  it("one edit is close, two are not", () => {
    expect(nearlyEqual("перевод", "перивод")).toBe(true);
    expect(nearlyEqual("перевод", "превод")).toBe(true);
    expect(nearlyEqual("перевод", "приход")).toBe(false);
  });
  it("the quote keeps the original spelling", () => {
    const a = analyze("Для выплаты пришлите фото удоставерения личности");
    const h = a.hits.find((x) => x.feature.id === "docs_request");
    expect(h?.typo).toBe(true);
    expect(h?.evidence).toContain("удоставерения");
  });
  it("ordinary words are left alone", () => {
    expect(correctTypos("вчера вечером мы смотрели передачу про природу")).toBeNull();
  });
});

describe("development set (used for tuning, so high numbers are expected)", () => {
  const r = evaluateSet(DEV_ALL);
  it("no scheme is called clear, no honest text is high risk", () => {
    expect(r.rows.filter((x) => x.item.scam && x.verdict === "clear").map((x) => x.item.text)).toEqual([]);
    expect(r.rows.filter((x) => !x.item.scam && x.verdict === "stop").map((x) => x.item.text)).toEqual([]);
  });
});
