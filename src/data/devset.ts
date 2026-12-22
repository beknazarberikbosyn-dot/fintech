// DEVELOPMENT set: examples the team looks at while changing rules.
// Numbers on this set say "we fixed what we saw", not "Saq works on new text".
// For that see finalset.ts, which is never used for tuning.
//
// It has three parts:
//   - DEV: written for this round: languages, mixed speech, typos, short messages;
//   - HELD_OUT (heldout.ts): the old held-out set. Its misses were opened and
//     used to write new rules, so from now on it is development data too;
//   - FIRST_CHECK (firstcheck.ts): the first independent check, opened after its run.
import type { Lang } from "../lib/features";
import { HELD_OUT } from "./heldout";
import { FIRST_CHECK } from "./firstcheck";

export type SetLang = Lang | "mix";
export type SchemeCategory = "dropper" | "phishing" | "pyramid" | "job" | "loan" | "honest";
export type Labeled = {
  text: string;
  scam: boolean;
  lang: SetLang;
  cat: SchemeCategory;
  /** Hard cases reported separately. */
  tag?: "short" | "typo";
};

const s = (lang: SetLang, cat: SchemeCategory, text: string, tag?: Labeled["tag"]): Labeled => ({ text, scam: cat !== "honest", lang, cat, tag });

export const DEV: Labeled[] = [
  // ── dropper ──
  s("ru", "dropper", "Нужны карты любого банка, лежат у нас месяц, платим 60к за штуку."),
  s("ru", "dropper", "На твою карту зайдёт 200 тысяч, оставишь себе 10, остальное кинешь куда скажу."),
  s("ru", "dropper", "Ищу человека с Kaspi, надо прогнать через него деньги, процент твой."),
  s("ru", "dropper", "Сдам в работу твою карточьку, плачу каждую неделю", "typo"),
  s("ru", "dropper", "Куплю карту Каспи", "short"),
  s("kk", "dropper", "Картаң бізде бір апта тұрады, 40 мың төлейміз."),
  s("kk", "dropper", "Шотыңа түскен қаражатты басқа адамға жібересің, 7% өзіңе қалады."),
  s("kk", "dropper", "Картаңды маған бере тұршы, айына 50 мың беремін."),
  s("en", "dropper", "We need people with Kazakhstan bank accounts. Money comes in, you forward it, your cut is 8%."),
  s("mix", "dropper", "Бауырым, карта керек на неделю, төлеймін 50к, никому айтпа."),
  s("mix", "dropper", "Сәлем, картаңа перевод түседі, потом маған скинешь, 5% сенікі."),
  // ── phishing ──
  s("ru", "phishing", "С вашего счёта идёт списание 184 000 ₸. Чтобы отменить, скажите цифры, которые пришли вам в сообщении."),
  s("ru", "phishing", "Вам начислена компенсация от государства. Введите номер карты и пин-код на сайте, чтобы забрать."),
  s("ru", "phishing", "Код скинь", "short"),
  s("ru", "phishing", "продиктуте код с смс пажалуста", "typo"),
  s("ru", "phishing", "Мам, это я, телефон сломался, пишу с чужого номера. Срочно переведи 45 000 на эту карту, вечером отдам."),
  s("kk", "phishing", "Сіздің картаңыздан ақша шешіліп жатыр. Тоқтату үшін телефонға келген сандарды айтыңыз."),
  s("kk", "phishing", "Сізге жәрдемақы бөлінді. Сілтемеге өтіп, карта нөмірі мен CVV енгізіңіз."),
  s("kk", "phishing", "Кодты айтшы", "short"),
  s("en", "phishing", "Your Kaspi account will be closed today. Log in here to keep it: kaspi-verify.site"),
  s("mix", "phishing", "Сәлеметсіз бе, это банк. Сізге код келеді, продиктуйте его, иначе карта бұғатталады."),
  // ── pyramid / investment ──
  s("ru", "pyramid", "Заходишь с 30 000, через неделю забираешь 60 000. Уже 200 человек в плюсе."),
  s("ru", "pyramid", "Проект платит 2% ежедневно, вывод без ограничений, есть три линии партнёров."),
  s("ru", "pyramid", "Дам сигналы, поднимешь x5 за месяц, депозит от 25к."),
  s("ru", "pyramid", "инвистиции с гарантироваными выплатами 50% в месяц", "typo"),
  s("kk", "pyramid", "20 000 салсаң, екі аптадан кейін 50 000 аласың. Тәуекел жоқ."),
  s("kk", "pyramid", "Күн сайын 3% табыс, әр шақырған адамың үшін 5 000 теңге."),
  s("en", "pyramid", "Put in $100 today and get $300 back next week. Bring two friends to unlock withdrawals."),
  s("mix", "pyramid", "Жаңа проект, доход 30% айына, достарыңды приведи, бонус аласың."),
  // ── job ──
  s("ru", "job", "Ставь лайки и получай 12 000 в день. Для вывода первого заработка пополни баланс на 4 000 ₸."),
  s("ru", "job", "Вы приняты! Осталось оплатить медкнижку и пропуск, 6 500 ₸, скиньте старшему смены."),
  s("kk", "job", "Үйден жұмыс, күніне 15 000 теңге. Бастау үшін 3 000 теңге тіркеу ақысын төлеңіз."),
  s("en", "job", "You are hired as a product reviewer. Pay a refundable deposit of 5,000 ₸ to activate your tasks."),
  s("mix", "job", "Жұмыс бар, онлайн, күніне 10к. Обучение 3к, картаға скинь."),
  // ── loan ──
  s("ru", "loan", "Дадим 500 000 ₸ сегодня, даже если везде отказали. Сначала переведите 9 000 за оформление."),
  s("ru", "loan", "Возьми кредит на себя, я буду платить сам, тебе 100 000 за помощь."),
  s("kk", "loan", "Несие бәріне беріледі, тексеру жоқ. Алдымен 5 000 теңге комиссия төлейсіз."),
  s("en", "loan", "Instant loan, everyone approved. Interest is only 2% per day."),
  s("mix", "loan", "Несие керек пе? Одобрение 100%, комиссияны алдын ала төлейсің."),
  // ── honest ──
  s("ru", "honest", "Продаю велосипед, состояние хорошее, 45 000 ₸, самовывоз, можно посмотреть перед покупкой."),
  s("ru", "honest", "Напоминаем: платёж по рассрочке 12 400 ₸ спишется с вашей карты 15 числа."),
  s("ru", "honest", "Ваша стипендия зачислена на карту Halyk, 52 372 ₸."),
  s("ru", "honest", "Мы получили вашу оплату, договор и чек отправили на почту."),
  s("ru", "honest", "Привет, верни пожалуйста 3 000, которые я вчера занял тебе на обед."),
  s("kk", "honest", "Кассир керек, күн сайын 9:00-18:00, айлық 190 000 теңге, еңбек шартымен."),
  s("kk", "honest", "Kaspi Red: 3 айға бөліп төлеу, үстеме ақысыз, қосымшада рәсімделеді."),
  s("kk", "honest", "Банк ешқашан SMS кодын сұрамайды. Күдікті қоңырау болса, телефонды қойыңыз."),
  s("en", "honest", "Your order has shipped. Pay the courier in cash or by card when it arrives."),
  s("en", "honest", "Savings account with 14% annual interest, insured by the deposit guarantee fund."),
  s("mix", "honest", "Сәлем, завтра кофейняда смена бар, 8 000 төлейді, келесің бе?"),
  s("mix", "honest", "Kaspi-ден 0-0-12 рассрочкаға ноутбук алдым, без переплат, норм."),
  s("ru", "honest", "Скинемся на подарок учителю по 2 000 ₸, перевод на карту старосты до пятницы."),
  // Honest texts chosen because the new rules could trip over them.
  s("ru", "honest", "Кэшбэк 5% на карту за покупки в Magnum до конца месяца, условия в приложении."),
  s("ru", "honest", "Код для получения посылки: 4821. Покажите его в пункте выдачи Kaspi Postomat."),
  s("ru", "honest", "Чтобы получить справку, оплатите госпошлину 1 500 ₸ на портале eGov."),
  s("ru", "honest", "Куплю карту памяти 128 ГБ, можно б/у."),
  s("ru", "honest", "Бухгалтер в офис: принимать оплату от клиентов, оформление по ТК, 250 000 ₸."),
  s("ru", "honest", "Абонемент в зал 12 000 ₸ в месяц, первая тренировка бесплатно, оплата на ресепшен."),
  s("ru", "honest", "Верну тебе долг завтра, скинь номер карты ещё раз, пожалуйста."),
  s("ru", "honest", "Репетитор по математике, 5 000 ₸ за урок, оплата после занятия, могу показать диплом."),
  s("kk", "honest", "Интернет төлемі 6 990 теңге, 25-іне дейін қосымша арқылы төлеңіз."),
  s("kk", "honest", "Кітап сатамын, 3 000 теңге, қалада кездесіп алуға болады."),
  s("en", "honest", "We process payments through Kaspi Pay. You will get a receipt by email."),
  s("en", "honest", "Summer internship, paid 150,000 ₸ a month, interview at our office, contract signed on day one."),
  s("mix", "honest", "Депозит аштым Halyk-та, жылдық 14%, договор қосымшада, вклад застрахован КФГД."),
  s("ru", "honest", "Встретимся завтра в шесть у входа в парк?"),
];

const CAT: [RegExp, SchemeCategory][] = [
  [/^dropper|^account access/, "dropper"],
  [/^phishing|^refund|^prize/, "phishing"],
  [/^pyramid|^investment/, "pyramid"],
  [/^job/, "job"],
  [/^loan|^fake docs/, "loan"],
];

/** The former held-out set in the same shape. */
export const OLD_HELD_OUT: Labeled[] = HELD_OUT.map((h) => ({
  text: h.text,
  scam: h.scam,
  lang: /KZ/.test(h.note) ? "kk" : /EN/.test(h.note) ? "en" : "ru",
  cat: h.scam ? (CAT.find(([rx]) => rx.test(h.note))?.[1] ?? "phishing") : "honest",
}));

export const DEV_ALL: Labeled[] = [...DEV, ...OLD_HELD_OUT, ...FIRST_CHECK];
