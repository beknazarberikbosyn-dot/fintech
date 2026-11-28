// Investigation mode (from the Genesis case): every game is an episode from a
// seed — a generated offer with a hidden label. The player has 10 actions,
// then gives a verdict and marks the evidence that proves it.
// Reward = 2·F1 − 1 − 0.03·steps. Calling an honest offer a scam costs a full
// point: Saq teaches checking, not fear. Marking everything ("flag it all")
// destroys precision, so the reward cannot be gamed that way.

import { analyze } from "./engine";
import { generateOne, type Offer } from "./generator";
import type { L10n } from "./features";

export type ActionId =
  | "license"
  | "rate"
  | "ask"
  | "contact"
  | "reviews"
  | "contract"
  | "registry"
  | "payment";

export const ACTIONS: { id: ActionId; label: L10n }[] = [
  { id: "license", label: { ru: "Проверить лицензию АРРФР", kk: "АРРФР лицензиясын тексеру", en: "Check the regulator licence" } },
  { id: "rate", label: { ru: "Посчитать переплату", kk: "Артық төлемді есептеу", en: "Calculate the overpayment" } },
  { id: "ask", label: { ru: "Спросить: «Почему не на счёт компании?»", kk: "Сұрау: «Неге компания шотына емес?»", en: "Ask: \"Why not a company account?\"" } },
  { id: "contact", label: { ru: "Найти контакт в базе жалоб", kk: "Байланысты шағым базасынан іздеу", en: "Look up the contact in complaints" } },
  { id: "reviews", label: { ru: "Почитать отзывы", kk: "Пікірлерді оқу", en: "Read reviews" } },
  { id: "contract", label: { ru: "Попросить договор", kk: "Шарт сұрау", en: "Ask for a contract" } },
  { id: "registry", label: { ru: "Найти БИН в реестре юрлиц", kk: "БСН-ді заңды тұлғалар тізілімінен іздеу", en: "Find the company ID in the registry" } },
  { id: "payment", label: { ru: "Уточнить, куда платить", kk: "Қайда төлеу керегін нақтылау", en: "Ask where the money goes" } },
];

export type Evidence = {
  id: string;
  /** true = points to a scheme. */
  red: boolean;
  text: L10n;
  from: ActionId | "text";
};

export type Episode = {
  seed: number;
  offer: Offer;
  /** Evidence visible in the offer text from the start. */
  textEvidence: Evidence[];
  reveal: Record<ActionId, Evidence>;
};

export const MAX_STEPS = 10;
export const STEP_PENALTY = 0.03;

const E = (id: string, red: boolean, from: ActionId, ru: string, kk: string, en: string): Evidence => ({
  id, red, from, text: { ru, kk, en },
});

export function makeEpisode(seed: number): Episode {
  const offer = generateOne(seed);
  const { scam, kind } = offer.label;
  const a = analyze(offer.text);

  const textEvidence: Evidence[] = a.hits
    .filter((h) => h.contribution > 0)
    .map((h) => ({
      id: "t-" + h.feature.id,
      // A suspicious-looking phrase in an honest offer is a false lead.
      red: scam,
      from: "text" as const,
      text: h.feature.label,
    }));

  const r: Record<ActionId, Evidence> = scam
    ? {
        license: E("license", true, "license", "В реестре лицензиатов АРРФР такой организации нет.", "АРРФР лицензиаттар тізілімінде мұндай ұйым жоқ.", "The organisation is not in the regulator's licence register."),
        rate:
          kind === "loan"
            ? E("rate", true, "rate", "Годовая ставка выходит в разы выше законных 56%.", "Жылдық мөлшерлеме заңды 56%-дан бірнеше есе жоғары.", "The annual rate is several times above the legal 56%.")
            : kind === "pyramid"
              ? E("rate", true, "rate", "Обещанный доход в 20+ раз выше депозита.", "Уәде етілген табыс депозиттен 20+ есе жоғары.", "The promised return is 20+ times a deposit.")
              : E("rate", false, "rate", "Считать нечего: процентов нет, платят «за услугу».", "Есептейтін ештеңе жоқ: пайыз жоқ, «қызмет үшін» төлейді.", "Nothing to calculate: no interest, they pay \"for a service\"."),
        ask: E("ask", true, "ask", "Ответ: «Так быстрее, не задавай лишних вопросов».", "Жауап: «Осылай тезірек, артық сұрақ қойма».", "Reply: \"It's faster this way, stop asking questions.\""),
        contact: E("contact", true, "contact", "Контакт встречается в 3 разных схемах.", "Байланыс 3 түрлі схемада кездеседі.", "The contact appears in 3 different schemes."),
        reviews: E("reviews", true, "reviews", "Отзывы: «заблокировали карту», «не вернули деньги».", "Пікірлер: «картаны бұғаттады», «ақшаны қайтармады».", "Reviews: \"card got blocked\", \"never paid back\"."),
        contract: E("contract", true, "contract", "Договора нет: «у нас всё на доверии».", "Шарт жоқ: «бізде бәрі сенім бойынша».", "No contract: \"we work on trust\"."),
        registry: E("registry", true, "registry", "БИН не назван, компания не найдена.", "БСН аталмаған, компания табылмады.", "No company ID given; nothing in the registry."),
        payment: E("payment", true, "payment", "Платить на личную карту куратора.", "Кураторның жеке картасына төлеу.", "Pay to a curator's personal card."),
      }
    : {
        license: E("license", false, "license", "Организация есть в реестре лицензиатов АРРФР.", "Ұйым АРРФР лицензиаттар тізілімінде бар.", "The organisation is in the regulator's licence register."),
        rate: E("rate", false, "rate", "Ставка в пределах рынка, переплата указана заранее.", "Мөлшерлеме нарық шегінде, артық төлем алдын ала көрсетілген.", "The rate is within market range and disclosed upfront."),
        ask: E("ask", false, "ask", "Ответ: «Оплата идёт через приложение банка по договору».", "Жауап: «Төлем банк қосымшасы арқылы шарт бойынша».", "Reply: \"Payment goes through the bank app under a contract.\""),
        contact: E("contact", false, "contact", "В базе жалоб контакт не найден.", "Шағым базасында байланыс табылмады.", "The contact is not in the complaint base."),
        reviews: E("reviews", false, "reviews", "Отзывы обычные: жалобы на очереди, не на обман.", "Пікірлер қалыпты: кезекке шағым, алдауға емес.", "Normal reviews: complaints about queues, not fraud."),
        contract: E("contract", false, "contract", "Договор и график платежей выдают до оплаты.", "Шарт пен төлем кестесі төлемге дейін беріледі.", "Contract and payment schedule are given before paying."),
        registry: E("registry", false, "registry", "БИН найден, компания работает больше 5 лет.", "БСН табылды, компания 5 жылдан астам жұмыс істейді.", "Company ID found; operating for 5+ years."),
        payment: E("payment", false, "payment", "Платёж на счёт организации, есть чек.", "Төлем ұйым шотына, чек бар.", "Payment to the company account, with a receipt."),
      };

  return { seed, offer, textEvidence, reveal: r };
}

export type Outcome = {
  correctVerdict: boolean;
  precision: number;
  recall: number;
  f1: number;
  reward: number;
  falseAccusation: boolean;
  truth: string[];
};

export function score(ep: Episode, verdictScam: boolean, marked: string[], steps: number, revealed: ActionId[]): Outcome {
  const known = [...ep.textEvidence, ...revealed.map((a) => ep.reveal[a])];
  const truth = known.filter((e) => e.red).map((e) => e.id);
  const isScam = ep.offer.label.scam;
  const correctVerdict = verdictScam === isScam;
  const falseAccusation = verdictScam && !isScam;

  const markedSet = new Set(verdictScam ? marked : []);
  const tp = [...markedSet].filter((id) => truth.includes(id)).length;
  let precision = markedSet.size ? tp / markedSet.size : 0;
  let recall = truth.length ? tp / truth.length : 0;
  // Honest offer correctly cleared with nothing marked: perfect.
  if (!isScam && !verdictScam) {
    precision = 1;
    recall = 1;
  }
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  let reward = 2 * f1 - 1 - STEP_PENALTY * steps;
  if (!correctVerdict) reward = -1 - STEP_PENALTY * steps;
  return { correctVerdict, precision, recall, f1, reward: Math.round(reward * 100) / 100, falseAccusation, truth };
}
