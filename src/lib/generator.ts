// Seeded generator of SYNTHETIC offers with hidden labels.
// Used for: (1) the honest accuracy page (Precision / Recall / F1 on 200 offers),
// (2) investigation episodes in the trainer.
// Includes clean cases and decoys: honest offers that look scary
// (licensed high-rate deposit, 0-0-12 installment with a deadline, real job "no experience").

import type { SchemeKind } from "./features";

export type Label = {
  scam: boolean;
  kind: SchemeKind;
  /** Honest offer dressed to look suspicious, or a scam dressed to look calm. */
  decoy: boolean;
  template: string;
};

export type Offer = { id: string; text: string; label: Label; seed: number };

/** mulberry32 — tiny deterministic PRNG, reproducible on any machine. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type R = () => number;
const pick = <T,>(r: R, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const int = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const money = (n: number) => n.toLocaleString("ru-RU").replace(/ /g, " ") + " ₸";
const round = (n: number, step: number) => Math.round(n / step) * step;

const NAMES = ["Ерлан", "Айгерим", "Данияр", "Мадина", "Артём", "Жанна", "Нурсултан", "Алина", "Тимур", "Асель"];
const HANDLES = ["@easy_tenge_job", "@invest_qazaq", "@stipendia_plus", "@bonus_kz_work", "@qazaq_profit", "@fast_money_almaty", "@student_job_ast", "@kaspi_support_kz"];
const BANKS = ["Kaspi Bank", "Halyk Bank", "Freedom Bank", "Bank CenterCredit", "ForteBank", "Jusan Bank"];
const SHOPS = ["Technodom", "Sulpak", "Mechta", "Alser"];
const GOODS = ["iPhone 15", "ноутбук", "Samsung Galaxy", "наушники AirPods", "PlayStation 5"];

type Template = { id: string; label: Omit<Label, "template">; make: (r: R) => string };

const TEMPLATES: Template[] = [
  // ── Scams ────────────────────────────────────────────────────────────────
  {
    id: "card-rent",
    label: { scam: true, kind: "dropper", decoy: false },
    make: (r) =>
      `Привет! Есть ${pick(r, ["лёгкий заработок", "подработка для студентов", "работа с телефона"])}: сдай свою карту Kaspi в аренду на ${int(r, 3, 14)} дней и получи ${money(round(int(r, 20, 90) * 1000, 5000))}. ` +
      `${pick(r, ["Ничего делать не надо", "Мы сами всё сделаем", "Это полностью законно"])}. ${pick(r, ["Пиши в лс", "Пиши в телеграм"])} ${pick(r, HANDLES)}${r() < 0.5 ? ", места заканчиваются, срочно!" : "."}`,
  },
  {
    id: "card-rent-kz",
    label: { scam: true, kind: "dropper", decoy: false },
    make: (r) =>
      `Сәлем! Картаңды бір аптаға жалға бер, ${money(round(int(r, 30, 80) * 1000, 5000))} төлейміз. Тәжірибесіз, оңай табыс. Ешкімге айтпа. Телеграмға жаз ${pick(r, HANDLES)}`,
  },
  {
    id: "transit",
    label: { scam: true, kind: "dropper", decoy: false },
    make: (r) =>
      `Нужен человек на удалёнку: примешь на свою карту переводы от клиентов и переведёшь их дальше по реквизитам. ` +
      `Твой процент ${int(r, 3, 10)}% с каждой суммы, в день выходит от ${money(round(int(r, 15, 60) * 1000, 1000))}. ${pick(r, ["Никому не говори про схему.", "Опыт не нужен.", "Срочно, начинаем сегодня."])}`,
  },
  {
    id: "phishing-bank",
    label: { scam: true, kind: "phishing", decoy: false },
    make: (r) =>
      `${pick(r, ["Здравствуйте, вас беспокоит служба безопасности", "Добрый день, это сотрудник отдела безопасности"])} ${pick(r, BANKS)}. ` +
      `${pick(r, ["По вашей карте зафиксирована подозрительная операция", "Ваш счёт заблокирован из-за попытки взлома"])}. ` +
      `${pick(r, ["Продиктуйте код из SMS для отмены операции.", "Чтобы защитить деньги, установите приложение AnyDesk и продиктуйте код из смс."])}`,
  },
  {
    id: "phishing-docs",
    label: { scam: true, kind: "phishing", decoy: false },
    make: (r) =>
      `Вы выиграли ${money(round(int(r, 100, 500) * 1000, 10000))} в розыгрыше ${pick(r, SHOPS)}! Для получения приза пришлите фото удостоверения и данные карты (номер, срок действия, CVV). Акция действует только сегодня.`,
  },
  {
    id: "pyramid-weekly",
    label: { scam: true, kind: "pyramid", decoy: false },
    make: (r) =>
      `Инвест-клуб «${pick(r, ["Qazaq Profit", "Altyn Capital", "Steppe Invest", "Nomad Fund"])}»: доход ${int(r, 10, 35)}% в неделю, ${pick(r, ["гарантированный доход без риска", "выплаты каждую пятницу"])}. ` +
      `Стартовый пакет ${money(round(int(r, 10, 50) * 1000, 5000))}. Пригласи друзей и получай ${int(r, 5, 15)}% с их вкладов.`,
  },
  {
    id: "pyramid-crypto",
    label: { scam: true, kind: "pyramid", decoy: false },
    make: (r) =>
      `Торговый бот на крипте приносит ${int(r, 2, 5)}% в день. Вложи от ${money(round(int(r, 20, 100) * 1000, 10000))} — через месяц удвоишь. ` +
      `Переведи на карту куратора ${pick(r, NAMES)} ${pick(r, ["Kaspi Gold", "по номеру телефона"])}. Пиши в лс ${pick(r, HANDLES)}.`,
  },
  {
    id: "pyramid-subtle",
    label: { scam: true, kind: "pyramid", decoy: true },
    make: (r) =>
      `Закрытое сообщество для студентов: учим финансовой грамотности и вместе инвестируем. Вступительный взнос ${money(round(int(r, 5, 25) * 1000, 1000))}, ` +
      `за каждого приглашённого участника — бонус. Подробности в директ.`,
  },
  {
    id: "job-fee",
    label: { scam: true, kind: "job", decoy: false },
    make: (r) =>
      `Работа без опыта: ${pick(r, ["модерация чатов", "оценка товаров", "набор текста"])} с телефона, от ${money(round(int(r, 10, 30) * 1000, 1000))} в день. ` +
      `Чтобы начать, оплати обучение ${money(round(int(r, 3, 15) * 1000, 500))} на карту ментора.`,
  },
  {
    id: "loan-predatory",
    label: { scam: true, kind: "loan", decoy: false },
    make: (r) =>
      `Деньги за 5 минут! Займ до ${money(round(int(r, 50, 300) * 1000, 10000))} без проверок, одобрение 100%, даже с плохой кредитной историей. ` +
      `Ставка всего ${pick(r, ["0,9", "1", "1,5", "2"])}% в день.`,
  },
  {
    id: "phishing-en",
    label: { scam: true, kind: "phishing", decoy: false },
    make: (r) =>
      `Hi! This is the security team of ${pick(r, BANKS)}. Your account has been compromised. Please send me the code from the SMS we just sent you so we can block the transfer. Hurry, today only.`,
  },

  // Paraphrases with no textbook keywords: rules are expected to miss some of
  // these; this is where the LLM extractor earns its place.
  {
    id: "card-rent-slang",
    label: { scam: true, kind: "dropper", decoy: true },
    make: (r) =>
      `${pick(r, ["Слушай", "Брат", "Короче"])}, нужна твоя карточка на ${pick(r, ["недельку", "пару дней", "пять дней"])}, просто на неё будут падать деньги, ты вообще ничего не делаешь. Плачу ${int(r, 30, 70)}к.`,
  },
  {
    id: "pyramid-kz",
    label: { scam: true, kind: "pyramid", decoy: false },
    make: (r) =>
      `Ақшаңды біздің қорға сал, бір айда екі есе қайтарамыз! Достарыңды шақырсаң, бонус ${int(r, 5, 20)}%. Кіру жарнасы ${money(round(int(r, 10, 40) * 1000, 5000))}.`,
  },

  // ── Honest offers ────────────────────────────────────────────────────────
  {
    id: "deposit",
    label: { scam: false, kind: "honest", decoy: false },
    make: (r) =>
      `${pick(r, BANKS)}: депозит «${pick(r, ["Сберегательный", "Накопительный", "Студенческий"])}» ${pick(r, ["13", "14", "14,5", "15"])}% годовых (ГЭСВ указана в договоре). ` +
      `Вклады гарантированы КФГД. Открыть можно в приложении банка.`,
  },
  {
    id: "installment",
    label: { scam: false, kind: "honest", decoy: false },
    make: (r) =>
      `${pick(r, SHOPS)}: ${pick(r, GOODS)} в рассрочку 0-0-12 в приложении ${pick(r, ["Kaspi", "Halyk", "Freedom"])}, без переплаты. Ежемесячный платёж ${money(round(int(r, 15, 60) * 1000, 500))}.`,
  },
  {
    id: "job-real",
    label: { scam: false, kind: "honest", decoy: false },
    make: (r) =>
      `Кофейня «${pick(r, ["Ақ Бидай", "Bean There", "Coffee Boom", "Daily Grind"])}» ищет бариста на неполный день. Оплата ${money(round(int(r, 120, 220) * 1000, 5000))} в месяц, ` +
      `оформление по ТК, собеседование в офисе на ${pick(r, ["Абая", "Толе би", "Кабанбай батыра"])} ${int(r, 10, 150)}.`,
  },
  {
    id: "loan-legal",
    label: { scam: false, kind: "honest", decoy: false },
    make: (r) =>
      `${pick(r, BANKS)}: кредит наличными до ${money(round(int(r, 300, 1500) * 1000, 50000))} на ${int(r, 12, 36)} месяцев, ГЭСВ от ${int(r, 22, 45)}%. Договор и график платежей в приложении.`,
  },

  // ── Decoys: honest, but look scary ───────────────────────────────────────
  {
    id: "deposit-urgent",
    label: { scam: false, kind: "honest", decoy: true },
    make: (r) =>
      `Только до конца месяца! ${pick(r, BANKS)} повышает ставку по депозиту до ${pick(r, ["16", "16,5", "17"])}% годовых. Вклад застрахован КФГД, открыть можно в приложении. Успей!`,
  },
  {
    id: "installment-deadline",
    label: { scam: false, kind: "honest", decoy: true },
    make: (r) =>
      `Срочно! Только сегодня ${pick(r, GOODS)} в ${pick(r, SHOPS)} в рассрочку 0-0-24 без переплаты, оформление в приложении банка.`,
  },
  {
    id: "job-no-exp",
    label: { scam: false, kind: "honest", decoy: true },
    make: (r) =>
      `Подработка без опыта: курьер на велосипеде, ${money(round(int(r, 8, 15) * 1000, 500))} за смену. Официальное трудоустройство, трудовой договор, собеседование в офисе. Пиши в телеграм ${pick(r, ["@qcourier_hr", "@glovo_kz_hr"])}.`,
  },
  {
    id: "invest-licensed",
    label: { scam: false, kind: "honest", decoy: true },
    make: (r) =>
      `Брокер с лицензией АРРФР: облигации Минфина РК, доходность около ${pick(r, ["12", "13", "14"])}% годовых. Без гарантии дохода, договор и риски описаны в приложении.`,
  },
];

export const TEMPLATE_IDS = TEMPLATES.map((t) => t.id);

export function generate(seed: number, n: number): Offer[] {
  const r = rng(seed);
  const out: Offer[] = [];
  for (let i = 0; i < n; i++) {
    const t = TEMPLATES[Math.floor(r() * TEMPLATES.length)];
    const s = Math.floor(r() * 2 ** 31);
    out.push({ id: `${t.id}-${i}`, text: t.make(rng(s)), label: { ...t.label, template: t.id }, seed: s });
  }
  return out;
}

export function generateOne(seed: number, templateId?: string): Offer {
  const r = rng(seed);
  const t = templateId ? TEMPLATES.find((x) => x.id === templateId) ?? TEMPLATES[0] : pick(r, TEMPLATES);
  const s = Math.floor(r() * 2 ** 31);
  return { id: `${t.id}-x`, text: t.make(rng(s)), label: { ...t.label, template: t.id }, seed: s };
}
