// Detection tests: paraphrases (RU / KZ / EN / mixed), warnings that use the
// same words, honest offers with scary-looking words, and the scoring rules
// (grouping, weak cap, legitimacy, interactions, bank names).
import { describe, expect, it } from "vitest";
import { analyze, combine, matchFeature, THRESHOLDS, CALIBRATION } from "../engine";
import { FEATURES, FEATURE_BY_ID, WEAK_CAP } from "../features";
import { normalizeForMatch } from "../normalize";

const ids = (text: string) => analyze(text).hits.map((h) => h.feature.id);
const has = (id: string, text: string) => matchFeature(FEATURE_BY_ID[id], text) !== undefined;

// Same meaning, different words. Each line must be detected as the feature.
const PARAPHRASES: Record<string, string[]> = {
  loan_advance: [
    "Переведите страховку перед выдачей кредита",
    "Несие берілмей тұрып комиссия төлеңіз",
    "Pay the processing fee before getting your loan",
  ],
  card_rent: [
    "Сдай свою карту в аренду на неделю",
    "Брат, нужна твоя карточка на пару дней",
    "Одолжи пластик на время, заплачу",
    "Продай свою карту Kaspi, дам 30к",
    "Картаңды бір аптаға жалға бер",
    "Карточкаңды уақытша бер, ақша төлеймін",
    "Can you lend me your bank card for a week?",
    "I need your card for a few days",
    "Сдай kaрту в аренду", // Latin "a" inside a Cyrillic word
  ],
  account_access: [
    "Дай доступ к своему Kaspi, я сам всё сделаю",
    "Скинь логин и пароль от Каспи",
    "Открой счёт на себя и передай его нам, заплатим",
    "Оформи карту на себя и отдай куратору",
    "Логиніңді жібер, өзім кіремін",
    "Give me access to your banking app",
  ],
  transit: [
    "Получай деньги на свою карту и переводи их другим людям, оставляя себе процент",
    "Примешь перевод и скинешь дальше по реквизитам",
    "На твою карту будут приходить деньги, ты их переводишь",
    "Твой процент 5% с каждого перевода",
    "Нужно будет снимать наличные и отдавать курьеру",
    "Картаға түскен ақшаны әрі қарай аудар",
    "Receive payments on your card and forward them, keep 10%",
  ],
  sms_code: [
    "Продиктуйте код из SMS",
    "Скинь код, который пришёл на телефон",
    "Назовите одноразовый код",
    "Какие цифры из смс пришли?",
    "SMS кодын айтыңыз",
    "Келген кодты жібер",
    "Please tell me the verification code",
    "Продиктуйте к0д из смс", // zero instead of о
  ],
  card_details: [
    "Назовите срок действия карты и CVV",
    "Пришли три цифры на обороте карты",
    "Нужны данные вашей карты для зачисления приза",
    "Send me the card number, expiry and CVV",
  ],
  phishing_link: [
    "Перейдите по ссылке и введите данные карты для получения выплаты",
    "Подтвердите данные аккаунта по ссылке kaspi-bonus.xyz",
    "Click the link and verify your account to log in",
  ],
  remote_access: [
    "Установите AnyDesk, специалист поможет",
    "Включи демонстрацию экрана, я проверю",
    "Скачай файл по ссылке: kaspi_secure.apk",
    "Install the remote support app",
  ],
  safe_account: [
    "Переведите деньги на безопасный счёт",
    "Мошенники пытаются оформить кредит, оформите встречный кредит",
    "Ақшаны қауіпсіз шотқа аударыңыз",
    "Move your savings to a safe account",
  ],
  refund_trick: [
    "Я ошибочно перевёл вам 20 000 тг, верните пожалуйста на эту карту",
    "Для получения компенсации оплатите комиссию 3 000 ₸",
    "I sent you money by mistake, please return it",
  ],
  fake_docs: [
    "Справку о доходах сделаем, работать не нужно",
    "Нарисуем справку для кредита",
    "Оформим займ на тебя и передашь деньги нам",
  ],
  impersonation: [
    "Вас беспокоит служба безопасности банка",
    "Это сотрудник Kaspi Bank, ваш счёт под угрозой",
    "Мы из полиции, вы участвуете в расследовании",
    "Ваш счёт заблокирован из-за попытки взлома",
  ],
  recruit: ["Пригласи друзей и получай 10%", "За каждого приглашённого бонус", "Досыңды шақыр, бонус аласың", "Invite friends and earn"],
  entry_fee: [
    "Вступительный взнос 10 000 ₸",
    "Оплатите обучение 5 000 ₸ перед стартом",
    "Для выдачи займа нужна страховка заранее",
    "Комиссия за вывод средств 2 000 ₸",
    "Тіркеуге төле, сосын жұмыс бастаймыз",
    "Pay a training fee first",
  ],
  guaranteed: ["Гарантированный доход без риска", "Тәуекелсіз табыс", "Risk-free, guaranteed profit"],
  secrecy: ["Никому не говори про это", "Если банк позвонит, скажи что перевод от друга", "Ата-анаңа айтпа", "Don't tell your parents"],
};

describe("paraphrases: one meaning, many wordings", () => {
  for (const [id, lines] of Object.entries(PARAPHRASES)) {
    for (const line of lines) {
      it(`${id}: ${line}`, () => expect(has(id, line), line).toBe(true));
    }
  }
});

// Warnings and honest texts that contain the same words. No risk feature may fire.
const WARNINGS: [string, string][] = [
  ["sms_code", "Kaspi Bank: никому не сообщайте код из SMS. Сотрудники банка никогда его не спрашивают."],
  ["sms_code", "Никогда не говорите код из смс посторонним"],
  ["sms_code", "Never share the SMS code with anyone."],
  ["sms_code", "SMS кодын ешкімге айтпаңыз"],
  ["card_details", "Банк никогда не просит CVV"],
  ["card_rent", "Не передавай свою карту третьим лицам — это уголовная ответственность"],
  ["card_rent", "Никогда не сдавайте карту в аренду"],
  ["remote_access", "Не устанавливайте AnyDesk по просьбе незнакомцев"],
  ["safe_account", "Безопасных счетов не существует: банк никогда не просит переводить деньги"],
  ["entry_fee", "Никаких вступительных взносов, обучение бесплатно"],
  ["entry_fee", "Без вступительного взноса"],
  ["impersonation", "Сотрудники банка никогда не звонят с просьбой назвать код"],
  ["guaranteed", "Доход не гарантирован, возможны убытки"],
];

describe("warnings with the same words are not requests", () => {
  for (const [id, text] of WARNINGS) {
    it(`${id} not triggered: ${text}`, () => expect(has(id, text), text).toBe(false));
  }
  it("a request after a warning still counts", () => {
    expect(has("sms_code", "Никому не говори, просто скинь код из смс")).toBe(true);
    expect(has("sms_code", "Кодты жібер, ешкімге айтпа")).toBe(true);
  });
});

// Honest offers. They may carry weak signals, but must not reach "Stop",
// and most must stay "Safe".
const LEGIT: string[] = [
  "Кофейня ищет бариста. Оформление по ТК, собеседование в офисе на Абая 10. Зарплата 180 000 тенге.",
  "Работа в Telegram, зарплата 150 000 тенге.",
  "Срочно! Курьер без опыта, работа с телефона, пиши в телеграм @courier_hr. Официальное трудоустройство.",
  "Kaspi Bank: рассрочка 0-0-12 на iPhone 15 в приложении, без переплаты.",
  "Halyk Bank: депозит 15% годовых, вклад застрахован КФГД, договор в приложении.",
  "Брокер с лицензией АРРФР: облигации, доходность 13% годовых. Доход не гарантирован.",
  "Обменник: купить USDT по курсу биржи, верификация в приложении, договор оферты.",
  "Скинь номер карты, переведу зарплату за смену.",
  "Скачай приложение Kaspi.kz из App Store и оформи рассрочку.",
  "Kaspi Bank: никому не сообщайте код из SMS. Сотрудники банка никогда его не спрашивают.",
  "Подработка: раздача листовок, оплата 8 000 ₸ за смену наличными в конце дня.",
  "Ищем SMM-специалиста, удалённо, пиши в директ, оплата 200 000 ₸ в месяц по договору.",
  "Кредит наличными до 1 000 000 ₸ на 24 месяца, ГЭСВ от 28%. Договор и график в приложении.",
  "Сәлем! Кафеге даяшы керек, еңбек шарты бойынша, айлығы 160 000 теңге.",
  "We are hiring a part-time tutor, contract, interview at our office.",
  "Учим трейдингу: онлайн-курс 30 000 ₸, оплата на сайте, возврат 14 дней по договору.",
];

describe("honest offers with neutral words do not raise alarm", () => {
  for (const text of LEGIT) {
    it(`not Stop: ${text.slice(0, 60)}`, () => {
      const a = analyze(text);
      expect(a.verdict, `${a.score} ${a.hits.map((h) => h.feature.id)}`).not.toBe("stop");
      expect(a.score, text).toBeLessThan(THRESHOLDS.check);
    });
  }
});

describe("normalization keeps positions", () => {
  it("same length, quote taken from the original text", () => {
    const t = "Сдай kaрту в аренду, ёлки";
    expect(normalizeForMatch(t)).toHaveLength(t.length);
    expect(normalizeForMatch(t)).toContain("карту");
    expect(normalizeForMatch(t)).toContain("елки");
    expect(analyze(t).reasons[0].evidence).toContain("kaрту");
  });
  it("leaves pure Latin words and numbers alone", () => {
    expect(normalizeForMatch("Kaspi AnyDesk")).toBe("kaspi anydesk");
    expect(normalizeForMatch("50000тг")).toBe("50000тг");
  });
  it("removes zero-width characters used to split words", () => {
    expect(has("sms_code", "Скинь к​од из смс")).toBe(false); // split word is no longer "код"…
    expect(normalizeForMatch("к​од")).toBe("к од"); // …but the length is kept
  });
});

describe("index, level, probability are different things", () => {
  it("probability is null while the model is not calibrated", () => {
    expect(CALIBRATION.calibrated).toBe(false);
    expect(analyze("Сдай карту в аренду").probability).toBeNull();
  });
  it("the index is always 1–99 (never a certainty)", () => {
    const everything = FEATURES.flatMap((f) => (PARAPHRASES[f.id] ?? []).slice(0, 2)).join(". ");
    const a = analyze(everything + " 300% в неделю, займ 5% в день @kaspi_support_kz");
    expect(a.score).toBeLessThanOrEqual(99);
    expect(a.score).toBeGreaterThanOrEqual(1);
    for (const t of ["", "   ", "🙂", "a".repeat(5000), LEGIT.join(" ")]) {
      const s = analyze(t).score;
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(99);
    }
  });
});

describe("strong signals stop on their own", () => {
  for (const f of FEATURES.filter((x) => x.strength === "strong")) {
    it(f.id, () => {
      const a = analyze(PARAPHRASES[f.id][0]);
      expect(a.verdict, `${a.score}`).toBe("stop");
    });
  }
});

describe("no double counting", () => {
  it("card rent + account access + transit = one risk, not three", () => {
    const a = analyze("Сдай карту в аренду, дай доступ к Kaspi, на неё будут приходить деньги");
    const cat = a.hits.filter((h) => h.feature.category === "account_handover");
    expect(cat).toHaveLength(3);
    const full = cat.filter((h) => h.adjusted !== "grouped");
    expect(full).toHaveLength(1);
    const sum = cat.reduce((s, h) => s + h.contribution, 0);
    const naive = cat.reduce((s, h) => s + h.weight * h.confidence, 0);
    expect(sum).toBeLessThan(naive * 0.7);
  });
  it("the same feature is never counted twice (rules + AI)", () => {
    const a = analyze("Сдай карту в аренду", { aiFeatures: ["card_rent"], aiQuotes: { card_rent: "Сдай карту" } });
    expect(a.hits.filter((h) => h.feature.id === "card_rent")).toHaveLength(1);
    expect(a.hits[0].source).toBe("rules");
  });
});

describe("weak signals do not pile up into Stop", () => {
  it("urgency + Telegram + crypto + easy money + partner claim stays below Check", () => {
    const a = analyze("Срочно! Лёгкий заработок на крипте, пиши в телеграм, мы официальный партнёр Kaspi Bank");
    expect(a.hits.every((h) => h.feature.strength === "weak")).toBe(true);
    expect(a.weakCapped).toBe(true);
    const weak = a.hits.reduce((s, h) => s + h.contribution, 0);
    expect(weak).toBeLessThanOrEqual(WEAK_CAP + 1e-9);
    expect(a.score).toBeLessThan(THRESHOLDS.check);
  });
  it("a real signal on top of weak ones still counts in full", () => {
    const a = analyze("Срочно! Лёгкий заработок, пиши в телеграм. Сдай карту в аренду.");
    expect(a.verdict).toBe("stop");
  });
});

describe("a bank's name is not proof", () => {
  it("naming Kaspi or Halyk does not lower the index", () => {
    for (const offer of ["займ без проверок, ставка 2% в день", "Пригласи друзей, взнос 10 000 ₸", "Работа без опыта, пиши в лс"]) {
      const plain = analyze(offer).score;
      expect(analyze(`Kaspi Bank: ${offer}`).score, offer).toBe(plain);
      expect(analyze(`Halyk Bank. ${offer}`).score, offer).toBe(plain);
    }
  });
  it("the bank is reported as context", () => {
    expect(analyze("Kaspi Bank: рассрочка 0-0-12").banksNamed).toEqual(["Kaspi Bank"]);
  });
  it("claiming partnership is a (weak) risk signal, impersonation a stronger one", () => {
    expect(ids("Мы официальный партнёр Kaspi Bank")).toContain("partner_claim");
    expect(ids("Вас беспокоит сотрудник Kaspi Bank")).toContain("impersonation");
  });
  it("a licence or contract does not soften a strong scam signal", () => {
    const a = analyze("Лицензия АРРФР №123, договор. Продиктуйте код из SMS.");
    expect(a.calming).toEqual([]);
    expect(a.neutralized.map((h) => h.feature.id).sort()).toEqual(["contract", "licence_claim"]);
    expect(a.verdict).toBe("stop");
  });
});

describe("interactions", () => {
  it("recruiting + entry fee is a pyramid combination", () => {
    const a = analyze("Пригласи друзей и получай бонус. Вступительный взнос 10 000 ₸.");
    expect(a.hits.map((h) => h.feature.id)).toContain("combo_pyramid");
    expect(a.verdict).toBe("stop");
  });
  it("Telegram alone is nothing; crypto alone is weak; crypto + promised return is a combination", () => {
    for (const t of ["Пиши в телеграм", "Покупаю USDT"]) {
      expect(analyze(t).score).toBeLessThan(THRESHOLDS.check);
      expect(analyze(t).verdict).toBe("unknown"); // too short to call it clear
    }
    const a = analyze("Крипто-бот, доход 5% в день, пиши в телеграм");
    expect(a.hits.map((h) => h.feature.id)).toContain("combo_crypto_promise");
    expect(a.verdict).toBe("stop");
  });
  it("an interaction never fires on one side alone", () => {
    const d = (id: string) => ({ feature: FEATURE_BY_ID[id], weight: 1, confidence: 1, value: 1, source: "rules" as const });
    expect(combine([d("recruit")]).map((h) => h.feature.id)).toEqual(["recruit"]);
  });
});
