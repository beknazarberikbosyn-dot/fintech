// Saq risk features.
// Each feature is a weight in logit space: index = 100 · σ(BIAS + Σ contributions).
// The weights are set by hand, not fitted on labelled data, so the result is a
// RISK INDEX, not a probability of fraud (see CALIBRATION in engine.ts).
// Every point of the index can be traced back to one feature, which is what
// the "why" card shows.
//
// Patterns cover Russian, Kazakh and English (and the usual RU/KZ mix in DMs).
// They run on normalizeForMatch(text): lower case, ё → е, Latin look-alike
// letters inside Cyrillic words fixed. Write patterns in lower case with е, not ё.

export type Lang = "ru" | "kk" | "en";
export type L10n = Record<Lang, string>;

export type SchemeKind = "dropper" | "pyramid" | "loan" | "phishing" | "job" | "honest";

/**
 * Features in one category describe the same underlying risk. The strongest
 * one counts in full; every further one in the same category adds only a
 * share (GROUP_DECAY), so the same risk said twice is not counted twice.
 */
export type Category =
  | "account_handover" // your card / account / transfers used by someone else
  | "credential_theft" // codes, card details, links that steal access
  | "remote_control" // remote access to your device
  | "money_diversion" // "move your money to a safe account"
  | "identity_data" // ID photos, IIN
  | "fake_documents"
  | "refund_trick"
  | "authority" // pretends to be a bank / police, or claims a partnership
  | "prize_lure"
  | "unrealistic_return"
  | "pyramid_structure"
  | "upfront_payment"
  | "urgency"
  | "secrecy"
  | "payment_channel"
  | "contact_channel"
  | "job_lure"
  | "risky_asset"
  | "loan_marketing"
  | "loan_cost"
  | "complaints"
  | "likeness"
  | "bank_reference" // a bank is named: context only, never lowers the risk
  | "legitimacy" // signs of a real, regulated offer
  | "interaction"; // a combination of independent signals

/**
 * strong   — enough on its own to stop (hand over the card, the SMS code…);
 * moderate — a real warning sign that needs one more signal to reach "Stop";
 * weak     — common in honest offers too (urgency, Telegram, crypto). Their
 *            total is capped (WEAK_CAP), so a pile of them cannot reach "Stop".
 */
export type Strength = "strong" | "moderate" | "weak";

export type Feature = {
  id: string;
  /** Base weight in logit space. 0 = computed in engine.ts or context only. */
  weight: number;
  /** Which scheme this feature points to (for next-step advice). */
  kind?: SchemeKind;
  category: Category;
  strength: Strength;
  /**
   * How specific the local patterns are, 0–1: our judgement of how often a
   * match really means this signal. A team estimate checked on the test
   * sets in __tests__, NOT a measured precision on real data.
   */
  reliability: number;
  /**
   * The same words appear in warnings ("never tell anyone the SMS code",
   * "no entry fee"). A match governed by a negation is not counted.
   */
  negatable?: boolean;
  /**
   * Skip a match whose sentence matches this: the same words mean something
   * else there ("никому не говорите код" is a bank's security warning, not
   * a request to keep a deal secret).
   */
  exceptIn?: RegExp;
  patterns: RegExp[];
  label: L10n;
  /** Plain-language reason shown in the XAI card. */
  why: L10n;
};

export const BIAS = -3.0;

/** Share of its weight that a second, third… feature of the same category adds. */
export const GROUP_DECAY = 0.35;
/** Max total logit from weak features (≈ index 27 on their own, below "Check more"). */
export const WEAK_CAP = 2.0;
/** Max total logit that signs of legitimacy can take off. */
export const CALM_CAP = 2.0;

/** Reference return of a regular tenge deposit, used to compare promises. */
export const DEPOSIT_RATE = 0.16;
/** Legal cap on the annual effective rate (GESV) for microloans in RK. */
export const GESV_CAP = 0.56;

const re = (s: string) => new RegExp(s, "iu");

/** Kazakhstan banks and lenders people name in offers (lower case, normalized). */
export const BANK_NAMES =
  "kaspi\\s*bank|kaspi\\.kz|каспи\\s*банк|halyk|халык|freedom\\s*bank|фридом\\s*банк|jusan|жусан|bcc|банк\\s+центркредит|forte\\s*bank|форте\\s*банк|home\\s*credit|хоум\\s*кредит|otbasy|отбасы|bereke|береке|eurasian\\s*bank|евразийск\\p{L}*\\s+банк";

export const FEATURES: Feature[] = [
  // ── Account handover: the dropper family ─────────────────────────────────
  {
    id: "card_rent",
    weight: 4.0,
    kind: "dropper",
    category: "account_handover",
    strength: "strong",
    reliability: 0.95,
    negatable: true,
    patterns: [
      re("(аренд\\p{L}*|сда(й|ть|ешь|йте)|переда\\p{L}*|одолж\\p{L}*|прода(й|ть|йте)|отда(й|ть|йте)|дай|дайте)\\s+((?!номер|реквизит|данн)\\S+\\s+){0,3}(карт|карточк|пластик)"),
      re("(карт|карточк|пластик)\\p{L}*\\s+(\\S+\\s+){0,2}(в\\s+аренду|на\\s+время|на\\s+недел|на\\s+пару\\s+дней|на\\s+\\d+\\s+(дн|недел))"),
      re("(нужн\\p{L}*|возьму|арендую)\\s+(тво\\p{L}*\\s+|ваш\\p{L}*\\s+|сво\\p{L}*\\s+)?(карт|карточк|пластик)\\p{L}*\\s+(\\S+\\s+){0,1}на\\s+(время|недел|пару|несколько|\\d+|пять|три|два|день|дн|месяц)"),
      re("(карта|карточка)(ң|ны|сын|ңды|ңызды|ңыз)\\p{L}*\\s+(\\S+\\s+){0,2}(жалға|бер|сат|уақытша)"),
      re("(rent|lend|sell|give)\\s+(\\S+\\s+){0,2}(bank\\s+)?card"),
      re("(need|use|borrow)\\s+your\\s+(bank\\s+)?card"),
      re("(карт|карточ|пластик)\\p{L}*\\s+(\\S+\\s+){0,2}(леж|полеж|побуд|пожив|останет|оставля)\\p{L}*\\s+(\\S+\\s+){0,1}у\\s+(нас|меня)"),
      re("(куплю|купим|покупаем|скупаем|выкупаем|арендуем|примем|возьмем|нужны)\\s+(\\S+\\s+){0,2}(карты|карту|карточки|карточку|дебетовк\\p{L}*)(?!\\s+(памят|метро|игр))"),
      re("(сда(ю|м|ть|й)|возьм\\p{L}*|пуст\\p{L}*)\\s+(\\S+\\s+){0,2}в\\s+работу\\s+(\\S+\\s+){0,1}(карт|карточ|пластик)\\p{L}*"),
      re("(карта|карточка)\\s+(\\S+\\s+){0,1}(нужна|нужен|керек|қажет)\\s+(\\S+\\s+){0,1}(на\\s+(недел|пару|время|день|месяц|\\d)|бір\\s+апта|уақытша)"),
      re("(карта|карточка)(ң|ңыз)\\s+(\\S+\\s+){0,2}(бізде|менде)\\s+(\\S+\\s+){0,3}(тұр|бол|жат)"),
      re("(карта|карточка)(ң|ны|сын|ңды|ңызды)\\p{L}*\\s+(\\S+\\s+){0,2}(бер|сат)\\p{L}*"),
      re("(картаны|карталарды)\\s+(\\S+\\s+){0,2}(сатып\\s+ал|жалға\\s+ал)"),
      re("(buy|buying|renting|need)\\s+(\\S+\\s+){0,2}(bank\\s+)?(cards|accounts)(?!\\s+(manager|clerk))"),
    ],
    label: {
      ru: "Просят карту в аренду",
      kk: "Картаңды жалға сұрайды",
      en: "Asks to rent your card",
    },
    why: {
      ru: "Чужие деньги пойдут через твою карту. Это дропперство: отвечать перед законом будешь ты, а не тот, кто пишет.",
      kk: "Бөтен ақша сенің картаң арқылы өтеді. Бұл — дропперлік: заң алдында жауапты сен боласың, жазып отырған адам емес.",
      en: "Someone else's money will move through your card. That is money muling, and you, not the sender, carry the legal liability.",
    },
  },
  {
    id: "account_access",
    weight: 3.9,
    kind: "dropper",
    category: "account_handover",
    strength: "strong",
    reliability: 0.95,
    negatable: true,
    patterns: [
      re("(дай|дайте|переда\\p{L}*|предостав\\p{L}*|скинь|скиньте|отправь|отдай|нужен|нужны)\\s+(\\S+\\s+){0,2}(доступ|логин|пароль)\\p{L}*"),
      re("(логин|пароль)\\p{L}*\\s+(и\\s+пароль\\s+)?(\\S+\\s+){0,2}(от\\s+)?(каспи|kaspi|халык|halyk|банк\\p{L}*|приложени\\p{L}*\\s+банк|личн\\p{L}*\\s+кабинет)"),
      re("(зайд|войд|войти|зайти|захожу|зайду)\\p{L}*\\s+(\\S+\\s+){0,2}(в|через)\\s+(тво\\p{L}*|ваш\\p{L}*)\\s+(каспи|kaspi|банк|приложени|аккаунт|кабинет)"),
      re("(открой|откройте|оформи|оформите|заведи|заведите)\\s+(\\S+\\s+){0,3}(сч[её]т|карт\\p{L}*|ип)\\s+(\\S+\\s+){0,4}(отда|переда|прода)\\p{L}*"),
      re("(логин|құпия\\s*сөз)\\p{L}*\\s+(\\S+\\s+){0,2}(бер|жібер|айт)"),
      re("шот\\p{L}*\\s+аш\\p{L}*\\s+(\\S+\\s+){0,3}(бер|сат)"),
      re("(give|share|send)\\s+(\\S+\\s+){0,2}(login|password|access\\s+to\\s+your)"),
      re("(open|register)\\s+(\\S+\\s+){0,3}account\\s+(\\S+\\s+){0,3}(give|hand|sell)"),
      re("(ищ\\p{L}*|нужен|нужны|нужно)\\s+(\\S+\\s+){0,2}(человек|люди|люд\\p{L}*|ребят\\p{L}*|студент\\p{L}*|парн\\p{L}*|девуш\\p{L}*|владел\\p{L}*)\\s+(\\S+\\s+){0,3}(с|у\\s+кого)\\s+(\\S+\\s+){0,2}(карт|сч[её]т|каспи|kaspi|халык|halyk)"),
      re("(прогна|прокрут|провест|прол)\\p{L}*\\s+(\\S+\\s+){0,4}(деньг|сумм|средств|плат[её]ж|через\\s+(него|нее|карт|сч))"),
      re("(let\\s+us|we('ll)?|i('ll)?)\\s+use\\s+your\\s+(\\S+\\s+){0,1}(account|card)"),
      re("people\\s+with\\s+(\\S+\\s+){0,3}(bank\\s+)?(accounts?|cards?)"),
    ],
    label: {
      ru: "Просят доступ к счёту или открыть счёт для них",
      kk: "Шотқа кіруді не олар үшін шот ашуды сұрайды",
      en: "Asks for access to your account, or to open one for them",
    },
    why: {
      ru: "Тот, у кого логин от твоего банка, проводит через него чужие деньги. Отвечать за эти переводы будешь ты.",
      kk: "Банкіңнің логині кімде болса, сол бөтен ақшаны сенің шотың арқылы өткізеді. Жауапты сен боласың.",
      en: "Whoever has your banking login moves other people's money through it. You answer for those transfers.",
    },
  },
  {
    id: "transit",
    weight: 3.9,
    kind: "dropper",
    category: "account_handover",
    strength: "strong",
    reliability: 0.95,
    negatable: true,
    patterns: [
      re("(прими(те)?|получи(те)?) деньги на (свой |ваш )?(счет|карту) и (отдай|верни|перешли|передай)(те)? (их )?(наличными|курьеру|третьему лицу)"),
      // Present, future or imperative only: "мы получили оплату, чек отправили" is a receipt.
      re("(прим(и|еш|ете|ай|ать)|принима|получ(ай|аеш|ать|иш))\\p{L}*\\s+(\\S+\\s+){0,8}(перев[ео]д|переки|скин|отправ)"),
      re("(прим(и|еш|ете|ай|ать)|принима|получ(ай|аеш|ать|иш))\\p{L}*\\s+(\\S+\\s+){0,6}(карт|сч[её]т)\\p{L}*\\s+(\\S+\\s+){0,6}(перев|переки|отправ|скид|снима|обнал)"),
      re("(обналич|обнал|снять\\s+налич|снимешь\\s+налич|снимать\\s+налич)"),
      re("(перев[оеё]д\\p{L}*|переки\\p{L}*)\\s+(\\S+\\s+){0,3}(дальше|на\\s+другую|по\\s+реквизит|другим\\s+людям)"),
      re("(будут|будет)\\s+(падать|приходить|поступать|капать)\\s+(деньги|переводы|средства)"),
      re("деньги\\s+(будут\\s+)?(падать|приходить|поступать)\\s+на\\s+(тво|ваш|сво|не[её]|карт)"),
      re("(\\d+\\s*%|процент)\\p{L}*\\s+(с|от)\\s+(каждого\\s+|каждой\\s+)?(перевод|поступлен|транзакц|суммы)"),
      re("(перев|перечисл|отправ|скид)\\p{L}*\\s+(\\S+\\s+){0,8}(оставля|оставь|оставишь)\\p{L}*\\s+(\\S+\\s+){0,2}(\\d+\\s*%|процент)"),
      re("(аударым\\p{L}*\\s+(\\S+\\s+){0,2}қабылда|ақшаны\\s+(\\S+\\s+){0,2}(аудар|шешіп))"),
      re("әрі\\s+қарай\\s+(аудар|жібер)"),
      re("(receive|accept)\\s+(\\S+\\s+){0,4}(transfers?|payments?|money)\\s+(\\S+\\s+){0,4}(send|forward|pass)"),
      re("(money\\s+mule|keep\\s+(a|your)\\s+(\\d+\\s*%|percent|cut))"),
      re("на\\s+(тво\\p{L}*|ваш\\p{L}*)\\s+(\\S+\\s+){0,1}(карт|сч[её]т)\\p{L}*\\s+(\\S+\\s+){0,3}(поступ|прид|приход|зайд|захо|пада|упад|капа|зачисл|будет|будут)\\p{L}*[^.!?]{0,80}(себе|отправ|перев|переки|кин|скин|отда|сним|процент|дальше)"),
      re("себе\\s+(\\S+\\s+){0,1}\\d+\\s*%|\\d+\\s*%\\s+(себе|твои|твой)"),
      re("(процент|доля)\\s+(твой|твоя|тебе)"),
      re("(оставиш|оставля|оставь)\\p{L}*\\s+(\\S+\\s+){0,1}себе\\s+(\\S+\\s+){0,2}[^.!?]{0,40}(остальн|кин|перев|отправ|отда)"),
      re("(картаңа|картаңызға|шотыңа|шотыңызға|картаға|шотқа)\\s+(\\S+\\s+){0,3}(түс|кел)\\p{L}*[^.!?]{0,80}(аудар|жібер|скин|бер|перев)"),
      re("\\d+\\s*%\\s*-?\\p{L}*\\s+(сенікі|өзіңе\\s+қал|өзіңде\\s+қал)"),
      re("(money|payments?|funds|transfers?)\\s+(come|comes|arrive|land)\\p{L}*\\s+(\\S+\\s+){0,3}(you\\s+)?(forward|send|pass)"),
      re("(move|forward)\\s+(\\S+\\s+){0,2}(payments|money|funds|transfers)"),
      re("you\\s+(keep|take)\\s+(\\S+\\s+){0,1}\\d+\\s*%|your\\s+cut"),
    ],
    label: {
      ru: "Принять перевод и переслать дальше",
      kk: "Аударымды қабылдап, әрі қарай жіберу",
      en: "Receive a transfer and pass it on",
    },
    why: {
      ru: "Так отмывают украденные деньги. Банк заблокирует твою карту, а следствие начнёт с тебя.",
      kk: "Ұрланған ақша осылай жылыстатылады. Банк картаңды бұғаттайды, ал тергеу сенен басталады.",
      en: "This is how stolen money is laundered. The bank blocks your card, and the investigation starts with you.",
    },
  },

  // ── Credential theft and device control ──────────────────────────────────
  {
    id: "sms_code",
    weight: 4.0,
    kind: "phishing",
    category: "credential_theft",
    strength: "strong",
    reliability: 0.95,
    negatable: true,
    patterns: [
      re("(код|кода|коды)\\s+(\\S+\\s+){0,2}(смс|sms|сообщени)"),
      re("(смс|sms)[-\\s]?(код|кода)"),
      re("(продиктуй|скажи|назови|отправь|скинь|пришли|сообщи)\\p{L}*\\s+(\\S+\\s+){0,2}(код|цифры\\s+из)"),
      re("(код|кода)\\s+(\\S+\\s+){0,1}(подтвержден|котор\\p{L}*\\s+(при|пришел|придет))"),
      re("(одноразов|проверочн)\\p{L}*\\s+код"),
      re("цифр\\p{L}*\\s+из\\s+(смс|sms|сообщ)"),
      re("(sms|смс)\\s*-?\\s*кодын"),
      re("(келген|келетін)\\s+код"),
      re("код\\p{L}*\\s+(\\S+\\s+){0,1}(айт|жібер)\\p{L}*"),
      re("(send|tell|share|read)\\s+(\\S+\\s+){0,3}(code|otp)"),
      re("(verification|confirmation|one[-\\s]time)\\s+code"),
      re("цифр\\p{L}*[^.!?]{0,30}(прид|приш|прислал|сообщени)"),
      re("(код|кодты|кодын)\\s+(\\S+\\s+){0,1}(скинь|скиньте|кинь|пришли|дай|скажи|продиктуй|айтшы|айт|айтыңыз|жібер)"),
      re("код\\s+(придет|прид[её]т|келеді|келед)\\p{L}*[^.!?]{0,30}(продикт|скажи|назов|скин|айт|жібер)"),
      re("(келген|келетін)\\s+(\\S+\\s+){0,1}(санд|цифр)\\p{L}*"),
      re("(what|which)\\s+(is\\s+the\\s+)?(code|digits)\\s+(\\S+\\s+){0,3}(you\\s+)?(got|received)"),
    ],
    label: {
      ru: "Просят код из SMS",
      kk: "SMS кодын сұрайды",
      en: "Asks for an SMS code",
    },
    why: {
      ru: "Код из SMS подтверждает операцию в банке. Тот, кто его знает, распоряжается твоими деньгами. Банк никогда его не спрашивает.",
      kk: "SMS коды банктегі операцияны растайды. Кодты білген адам ақшаңды басқарады. Банк оны ешқашан сұрамайды.",
      en: "An SMS code confirms a bank operation. Whoever has it controls your money. A bank never asks for it.",
    },
  },
  {
    id: "card_details",
    weight: 3.9,
    kind: "phishing",
    category: "credential_theft",
    strength: "strong",
    reliability: 0.95,
    negatable: true,
    patterns: [
      // The card NUMBER alone is how people receive a salary or a refund, so
      // it is not a signal by itself; the CVV and the expiry date are.
      re("(cvv2?|cvc2?|срок\\p{L}*\\s+действия\\s+(\\S+\\s+){0,1}карт|три\\s+цифры\\s+(\\S+\\s+){0,1}(на\\s+)?(обороте|сзади|оборотн)|тр[её]хзначн\\p{L}*\\s+код|данные\\s+(тво\\p{L}*\\s+|ваш\\p{L}*\\s+)?карты)"),
      re("номер\\p{L}*\\s+карты\\s+(\\S+\\s+){0,4}(срок|cvv|cvc|код)"),
      re("(карта\\s+деректер|cvv\\s*кодын)"),
      re("(card\\s+details|expiry\\s+date|security\\s+code\\s+on\\s+the\\s+back)"),
      re("card\\s+number\\s+(\\S+\\s+){0,4}(cvv|expiry|code)"),
      re("(пин|pin)[-\\s]?код\\p{L}*"),
      re("карта\\s+(нөмір|деректер)\\p{L}*[^.!?]{0,30}(cvv|мерзім|енгіз)"),
    ],
    label: {
      ru: "Просят CVV и срок действия карты",
      kk: "Картаның CVV мен мерзімін сұрайды",
      en: "Asks for the CVV and expiry date",
    },
    why: {
      ru: "С номером, сроком и CVV можно платить твоей картой в интернете без тебя.",
      kk: "Нөмір, мерзім және CVV болса, картаңмен интернетте сенсіз төлей алады.",
      en: "With the number, expiry and CVV anyone can pay online with your card.",
    },
  },
  {
    id: "phishing_link",
    weight: 2.8,
    kind: "phishing",
    category: "credential_theft",
    strength: "moderate",
    reliability: 0.8,
    negatable: true,
    patterns: [
      re("(перейд|пройд|нажм|жми|открой)\\p{L}*\\s+(\\S+\\s+){0,2}(по\\s+)?ссылк\\p{L}*\\s+(\\S+\\s+){0,6}(введ|укаж|подтверд|авториз|войд|данн|карт)"),
      re("(подтверд|обнов|верифицир|разблокир)\\p{L}*\\s+(\\S+\\s+){0,2}(данн|карт|аккаунт|сч[её]т)\\p{L}*\\s+(\\S+\\s+){0,3}(по\\s+ссылке|на\\s+сайте)"),
      re("(kaspi|kaspl|kaspii|kasp1|halyk|ha1yk|egov|enbek|jusan|freedom|kazpost)[a-z0-9]*[-.][a-z0-9.-]*\\.(xyz|top|site|online|click|info|icu|shop|live|link|ru|com|net|org|store|app|cc|vip)"),
      re("(bit\\.ly|tinyurl\\.com|clck\\.ru|cutt\\.ly|t\\.ly)/"),
      re("сілтеме\\p{L}*\\s+(\\S+\\s+){0,4}(өт|енгіз|раста)"),
      re("(click|follow|open)\\s+(\\S+\\s+){0,2}link\\s+(\\S+\\s+){0,5}(enter|confirm|verify|log\\s*in)"),
      re("verify\\s+your\\s+(account|card)\\s+(\\S+\\s+){0,3}(link|here)"),
      re("(номер\\p{L}*\\s+карт|данн\\p{L}*\\s+карт|логин|пароль)\\p{L}*[^.!?]{0,30}на\\s+сайт"),
      re("(войд|авториз|зайд)\\p{L}*\\s+(\\S+\\s+){0,3}(по\\s+ссылк|на\\s+сайт)"),
      re("log\\s*in\\s+(\\S+\\s+){0,2}(here|at|via)"),
    ],
    label: {
      ru: "Ссылка, где просят ввести данные",
      kk: "Деректерді енгізуді сұрайтын сілтеме",
      en: "A link that asks for your details",
    },
    why: {
      ru: "Поддельный сайт копирует страницу банка и забирает логин, карту и код. Входи в банк только через его приложение.",
      kk: "Жалған сайт банк бетін көшіріп, логинді, картаны және кодты алады. Банкке тек оның қосымшасы арқылы кір.",
      en: "A fake site copies the bank's page and takes your login, card and code. Only sign in through the bank's own app.",
    },
  },
  {
    id: "remote_access",
    weight: 3.9,
    kind: "phishing",
    category: "remote_control",
    strength: "strong",
    reliability: 0.95,
    negatable: true,
    patterns: [
      re("(anydesk|teamviewer|rustdesk|quicksupport|airdroid|anyviewer|ammyy|supremo)"),
      re("(демонстраци\\p{L}*\\s+экран|покажи\\s+экран|включи\\s+трансляци\\p{L}*\\s+экран|screen\\s*shar)"),
      // Installing the bank's own app from a store is normal; an .apk file or
      // a "protection program" sent by a stranger is not.
      re("(установи|скачай|поставь|орнат)\\p{L}*\\s+(\\S+\\s+){0,3}(apk|файл\\p{L}*\\s+(\\S+\\s+){0,1}(по\\s+ссылке|который)|программ\\p{L}*\\s+(для\\s+)?(удален|защит|поддержк|безопасн))"),
      re("\\.apk\\b"),
      re("удал[её]нн\\p{L}*\\s+(доступ|подключени)"),
      re("экран\\p{L}*\\s+көрсет"),
      re("(install|download)\\s+(\\S+\\s+){0,3}(apk|remote\\s+(access|support))"),
    ],
    label: {
      ru: "Просят установить программу или показать экран",
      kk: "Бағдарлама орнатуды не экранды көрсетуді сұрайды",
      en: "Asks to install an app or share your screen",
    },
    why: {
      ru: "Через удалённый доступ видят коды и сами входят в твой банк.",
      kk: "Қашықтан кіру арқылы кодтарды көріп, банкіңе өздері кіреді.",
      en: "Remote access lets them see codes and log into your bank themselves.",
    },
  },
  {
    id: "safe_account",
    weight: 3.9,
    kind: "phishing",
    category: "money_diversion",
    strength: "strong",
    reliability: 0.95,
    negatable: true,
    patterns: [
      re("(безопасн|резервн|защищенн|специальн|страховочн)\\p{L}*\\s+(\\S+\\s+){0,1}(сч[её]т|ячейк)"),
      re("(перевед|переве|перечисл)\\p{L}*\\s+(\\S+\\s+){0,4}(чтобы\\s+)?(сохранить|защитить|уберечь|спасти)\\s+(\\S+\\s+){0,1}(деньги|средства|сбережени)"),
      re("встречн\\p{L}*\\s+(кредит|заявк)"),
      re("қауіпсіз\\s+шот"),
      re("(safe|secure|protected)\\s+account"),
    ],
    label: {
      ru: "Просят перевести деньги на «безопасный счёт»",
      kk: "Ақшаны «қауіпсіз шотқа» аударуды сұрайды",
      en: "Asks to move your money to a \"safe account\"",
    },
    why: {
      ru: "«Безопасных счетов» не бывает. Ни банк, ни полиция не просят переводить деньги, чтобы их защитить.",
      kk: "«Қауіпсіз шот» деген болмайды. Банк те, полиция да ақшаны қорғау үшін аударуды сұрамайды.",
      en: "There is no such thing as a \"safe account\". Neither a bank nor the police ask you to move money to protect it.",
    },
  },
  {
    id: "docs_request",
    weight: 1.7,
    kind: "phishing",
    category: "identity_data",
    strength: "moderate",
    reliability: 0.8,
    negatable: true,
    patterns: [
      re("(фото|скан|селфи|фотограф\\p{L}*)\\s+(\\S+\\s+){0,3}(удостоверени|паспорт|уд\\.?\\s*личн)"),
      re("(пришли|скинь|отправь|пришлите|отправьте)\\s+(\\S+\\s+){0,2}(удостоверени|паспорт)"),
      re("(жеке\\s+куәлік|(^|[^а-яеәғқңөұүһі])иин([^а-яеәғқңөұүһі]|$))"),
      re("(photo|selfie|scan)\\s+(\\S+\\s+){0,2}(id|passport)"),
    ],
    label: {
      ru: "Просят фото документов или ИИН",
      kk: "Құжаттың суретін не ЖСН сұрайды",
      en: "Asks for a photo of your ID or your IIN",
    },
    why: {
      ru: "По фото удостоверения оформляют займы и счета на твоё имя.",
      kk: "Куәліктің суреті арқылы сенің атыңа несие мен шот ашады.",
      en: "A photo of your ID is enough to open loans and accounts in your name.",
    },
  },
  {
    id: "fake_docs",
    weight: 4.4,
    kind: "loan",
    category: "fake_documents",
    strength: "strong",
    reliability: 0.85,
    patterns: [
      re("(нарису|подделк|подделан|подделыв|липов|фейков|поддельн)\\p{L}*\\s+(\\S+\\s+){0,2}(справк|диплом|документ|выписк|удостоверени)"),
      re("справк\\p{L}*\\s+о\\s+доход\\p{L}*\\s+(\\S+\\s+){0,3}(сделаем|нарисуем|без\\s+работ|не\\s+нужн\\p{L}*\\s+работ)"),
      re("(купи|куплю|продам|продаю)\\s+(\\S+\\s+){0,1}(диплом|справк\\p{L}*\\s+о\\s+доход)"),
      re("(чуж|друг)\\p{L}*\\s+(\\S+\\s+){0,1}(документ|паспорт|удостоверени)\\p{L}*\\s+(\\S+\\s+){0,3}(займ|кредит|оформ)"),
      re("оформ\\p{L}*\\s+(\\S+\\s+){0,2}(займ|кредит)\\s+на\\s+(тебя|себя|твое\\s+имя)\\s+(\\S+\\s+){0,4}(отда|переда|мне|нам)"),
      re("жалған\\s+(анықтама|құжат|диплом)"),
      re("(fake|forged)\\s+(documents?|id|diploma|payslip|bank\\s+statement)"),
      re("(возьми|возьмите|оформи|оформите)\\s+(\\S+\\s+){0,1}(кредит|займ|рассрочк)\\p{L}*\\s+(\\S+\\s+){0,1}на\\s+(себя|свое\\s+имя)"),
      re("(кредит|займ|рассрочк)\\p{L}*\\s+на\\s+(твое|ваше|тебя|вас)\\s+(\\S+\\s+){0,1}[^.!?]{0,40}(плат|выплач|закро)"),
      re("(несие\\p{L}*|кредит\\p{L}*)\\s+(өз\\s+атың|өзіңе|атыңа)\\p{L}*"),
    ],
    label: {
      ru: "Предлагают поддельные документы или чужое имя",
      kk: "Жалған құжат не бөтен атпен рәсімдеуді ұсынады",
      en: "Offers fake documents or someone else's name",
    },
    why: {
      ru: "Поддельная справка или кредит на чужое имя — это мошенничество, и отвечать будет тот, на кого оформили.",
      kk: "Жалған анықтама не бөтен атқа несие — алаяқтық, жауапты рәсімделген адам болады.",
      en: "A forged payslip or a loan in someone else's name is fraud, and the person named on it is liable.",
    },
  },
  {
    id: "refund_trick",
    weight: 2.9,
    kind: "phishing",
    category: "refund_trick",
    strength: "moderate",
    reliability: 0.85,
    patterns: [
      re("(ошибочн\\p{L}*|случайн\\p{L}*|по\\s+ошибке)\\s+(\\S+\\s+){0,4}(перев|отправ|скин|пришл)\\p{L}*\\s+(\\S+\\s+){0,10}верн"),
      re("(для|чтобы)\\s+(получ\\p{L}*|вернуть|возврат\\p{L}*)\\s+(\\S+\\s+){0,4}(компенсац|возврат|выплат|выигрыш|деньг|средств)\\p{L}*\\s+(\\S+\\s+){0,4}(оплат|заплат|перевед|внес)"),
      re("возврат\\p{L}*\\s+(\\S+\\s+){0,3}(комисси|налог|страхов)\\p{L}*\\s+(\\S+\\s+){0,2}(оплат|заплат)"),
      re("қателесіп\\s+(\\S+\\s+){0,2}(аудар|жібер)\\p{L}*"),
      re("өтемақы\\p{L}*\\s+(\\S+\\s+){0,4}(төле|аудар)"),
      re("(sent|transferred)\\s+(\\S+\\s+){0,3}by\\s+mistake"),
      re("to\\s+(receive|get)\\s+(your\\s+)?(refund|compensation|prize|winnings)\\s+(\\S+\\s+){0,3}(pay|fee)"),
      re("(пишу|звоню)\\s+с\\s+(чуж|друг|нов)\\p{L}*\\s+(\\S+\\s+){0,1}(номер|телефон)"),
      re("(телефон|сим\\p{L}*)\\s+(\\S+\\s+){0,1}(сломал|разбил|потерял|украли)\\p{L}*[^.!?]{0,60}(перевед|скин|нужн\\p{L}*\\s+деньг)"),
      re("(басқа|бөтен)\\s+нөмірден\\s+жаз"),
    ],
    label: {
      ru: "«Верни ошибочный перевод» или «оплати, чтобы получить возврат»",
      kk: "«Қате аударымды қайтар» не «өтемақы алу үшін төле»",
      en: "\"Return my mistaken transfer\" or \"pay to get your refund\"",
    },
    why: {
      ru: "Деньги «по ошибке» часто украдены, а возврат на другую карту делает тебя звеном схемы. Возврат делает только банк по заявлению.",
      kk: "«Қателесіп» келген ақша жиі ұрланған, оны басқа картаға қайтару сені схеманың бөлігіне айналдырады. Қайтаруды тек банк өтініш бойынша жасайды.",
      en: "Money sent \"by mistake\" is often stolen, and returning it to another card makes you part of the scheme. Only the bank reverses a transfer, on request.",
    },
  },

  // ── Authority and lures ──────────────────────────────────────────────────
  {
    id: "impersonation",
    weight: 1.9,
    kind: "phishing",
    category: "authority",
    strength: "moderate",
    reliability: 0.85,
    negatable: true,
    patterns: [
      re("(служб\\p{L}*\\s+безопасност|отдел\\p{L}*\\s+безопасност|из\\s+нацбанка|национальн\\p{L}*\\s+банк|финмониторинг|следовател\\p{L}*)"),
      re("(я|это|вас\\s+беспокоит|беспокоит|звонит|пишет)\\s+(\\S+\\s+){0,3}(сотрудник|специалист|менеджер|оператор)\\p{L}*\\s+(\\S+\\s+){0,2}(банк|kaspi|каспи|halyk|халык|полиц|кнб|нацбанк|поддержк)"),
      re("(я|мы)\\s+из\\s+(kaspi|каспи|halyk|халык|банка|полиции|кнб|прокуратуры)"),
      re("(ваш\\p{L}*\\s+(сч[её]т|карт\\p{L}*)\\s+(\\S+\\s+){0,2}(заблокир|взлом|под\\s+угроз))"),
      re("(қауіпсіздік\\s+қызмет|шотыңыз\\s+бұғатта|банк\\p{L}*\\s+қызметкер|полиция\\p{L}*\\s+қызметкер)"),
      re("(security\\s+(team|department)|your\\s+account\\s+(is|has\\s+been)\\s+(blocked|compromised)|(this\\s+is|calling\\s+from)\\s+(\\S+\\s+){0,3}(bank|police))"),
      re("(с\\s+вашего\\s+сч[её]та|с\\s+вашей\\s+карты)\\s+(\\S+\\s+){0,3}(списани|списыва|списать|перевод|оформля)\\p{L}*"),
      re("картаңыздан\\s+(\\S+\\s+){0,2}(шеш|алын)\\p{L}*"),
      re("это\\s+банк|(карта|картаңыз|шотыңыз)\\p{L}*\\s+(\\S+\\s+){0,1}(бұғатта|заблокир)\\p{L}*"),
      re("(account|card)\\s+will\\s+be\\s+(closed|blocked|suspended)"),
    ],
    label: {
      ru: "Представляются банком или полицией",
      kk: "Банк не полиция болып таныстырады",
      en: "Pretends to be a bank or the police",
    },
    why: {
      ru: "Настоящий банк не пишет в мессенджер и не торопит. Положи трубку и позвони по номеру с обратной стороны карты.",
      kk: "Нағыз банк мессенджерге жазбайды және асықтырмайды. Картаның артындағы нөмірге өзің хабарлас.",
      en: "A real bank does not text you in a messenger or rush you. Hang up and call the number on the back of your card.",
    },
  },
  {
    id: "partner_claim",
    weight: 0.6,
    category: "authority",
    strength: "weak",
    reliability: 0.75,
    patterns: [
      re(`(официальн\\p{L}*\\s+)?партн[её]р\\p{L}*\\s+(\\S+\\s+){0,2}(${BANK_NAMES}|банк\\p{L}*|kaspi|каспи)`),
      re(`(сотруднича\\p{L}*|работа\\p{L}*)\\s+(с|вместе\\s+с)\\s+(${BANK_NAMES}|банк\\p{L}*|kaspi|каспи)`),
      re("(от\\s+имени|по\\s+поручению)\\s+(банк|kaspi|каспи|halyk|халык|нацбанк|аррфр)"),
      re("(одобрен\\p{L}*|сертифицир\\p{L}*)\\s+(\\S+\\s+){0,1}(нацбанк|аррфр|kaspi|каспи|halyk|халык)"),
      re("(kaspi|каспи|halyk|халык|банк)\\p{L}*\\s+серіктес"),
      re("(official\\s+)?partner\\s+of\\s+(\\S+\\s+){0,1}(kaspi|halyk|bank)|on\\s+behalf\\s+of\\s+(\\S+\\s+)?bank"),
    ],
    label: {
      ru: "Называют себя партнёром банка",
      kk: "Өзін банктің серіктесі деп атайды",
      en: "Claims to partner with a bank",
    },
    why: {
      ru: "Слово «партнёр» ничего не доказывает: схемы часто прикрываются именем банка. Спроси у самого банка по номеру с карты.",
      kk: "«Серіктес» деген сөз ештеңені дәлелдемейді: схемалар банк атын жиі жамылады. Банктің өзінен картадағы нөмір арқылы сұра.",
      en: "\"Partner\" proves nothing: schemes often hide behind a bank's name. Ask the bank itself, on the number from your card.",
    },
  },
  {
    id: "prize",
    weight: 1.5,
    kind: "phishing",
    category: "prize_lure",
    strength: "moderate",
    reliability: 0.85,
    patterns: [
      re("(вы\\s+выиграли|ты\\s+выиграл|ваш\\s+приз|для\\s+получения\\s+приза|розыгрыш\\p{L}*|бесплатн\\p{L}*\\s+подар|ваш\\s+номер\\s+выиграл|стали\\s+победител)"),
      re("(ұтып\\s+алдыңыз|сыйлық\\s+ұтыс|жеңімпаз\\s+болдыңыз)"),
      re("(you('ve|\\s+have)?\\s+won|claim\\s+your\\s+prize)"),
    ],
    label: {
      ru: "«Вы выиграли приз»",
      kk: "«Сіз жүлде ұттыңыз»",
      en: "\"You won a prize\"",
    },
    why: {
      ru: "Ты не участвовал в розыгрыше, а приз требует твоих данных. Магазины так не делают.",
      kk: "Ұтысқа қатыспадың, ал жүлде сенің деректеріңді талап етеді. Дүкендер олай істемейді.",
      en: "You never entered a draw, yet the prize needs your data. Real shops don't do this.",
    },
  },

  // ── Investment schemes ───────────────────────────────────────────────────
  {
    id: "high_return",
    weight: 0, // computed from the promised rate, see engine.ts
    kind: "pyramid",
    category: "unrealistic_return",
    strength: "moderate",
    reliability: 0.85,
    patterns: [
      re("(удво\\p{L}*|утро\\p{L}*|х[2-9]\\b|x[2-9]\\b|в\\s+два\\s+раза|в\\s+\\d+\\s+раз\\p{L}*\\s+больше|екі\\s+есе|double\\s+your\\s+money)"),
    ],
    label: {
      ru: "Обещают доход выше любого депозита",
      kk: "Кез келген депозиттен жоғары табыс уәде етеді",
      en: "Promises returns far above any deposit",
    },
    why: {
      ru: "Такой доход не даёт ни один банк. Деньги платят из взносов новых участников, пока они не закончатся.",
      kk: "Мұндай табысты ешбір банк бермейді. Ақша жаңа қатысушылардың жарнасынан төленеді, олар таусылғанша.",
      en: "No bank pays this. Payouts come from new members' money until it runs out.",
    },
  },
  {
    id: "guaranteed",
    weight: 1.4,
    kind: "pyramid",
    category: "unrealistic_return",
    strength: "moderate",
    reliability: 0.85,
    negatable: true,
    patterns: [
      re("(гарант\\p{L}*\\s+(\\S+\\s+){0,1}(доход|прибыл|выплат|возврат)|без\\s+риск|никакого\\s+риска|нулев\\p{L}*\\s+риск|100\\s*%\\s+гарант)"),
      re("(кепілдік\\p{L}*\\s+(\\S+\\s+){0,1}табыс|кепілді\\s+табыс|тәуекелсіз)"),
      re("(guaranteed\\s+(profit|income|return)|risk[-\\s]free|no\\s+risk)"),
      re("(тәуекел\\s+жоқ|тәуекелі\\s+жоқ|стабильн\\p{L}*\\s+(доход|выплат)|вывод\\s+без\\s+ограничен)"),
      re("(уже|более)\\s+\\d+\\s+(человек|участник)\\p{L}*\\s+(\\S+\\s+){0,2}(в\\s+плюс|зараб|получ)"),
    ],
    label: {
      ru: "«Гарантированный доход без риска»",
      kk: "«Тәуекелсіз кепілді табыс»",
      en: "\"Guaranteed, risk-free income\"",
    },
    why: {
      ru: "Доход и риск всегда идут вместе. Гарантию дохода по закону не даёт даже банк.",
      kk: "Табыс пен тәуекел әрқашан бірге жүреді. Табысқа банк та кепілдік бермейді.",
      en: "Return and risk always come together. Even a bank cannot legally guarantee investment income.",
    },
  },
  {
    id: "recruit",
    weight: 1.6,
    kind: "pyramid",
    category: "pyramid_structure",
    strength: "moderate",
    reliability: 0.85,
    negatable: true,
    patterns: [
      re("(приведи|пригласи|приглашай|позови|приводи)\\s+(\\S+\\s+){0,2}(друг|друзей|людей|человек|знакомых)"),
      re("(за\\s+каждого\\s+(\\S+\\s+){0,1}(приглаш|привед)|реферал|своя\\s+команда|структур\\p{L}*\\s+под\\s+собой|матриц\\p{L}*|доход\\p{L}*\\s+(\\S+\\s+){0,2}от\\s+(приглаш|партнер|команд|реферал))"),
      re("(досыңды|достарыңды|адам)\\p{L}*\\s+(\\S+\\s+){0,1}(шақыр|әкел)"),
      re("(invite|bring)\\s+(\\S+\\s+){0,2}friends|referral|downline|for\\s+(each|every)\\s+(person|friend)\\s+you\\s+(invite|bring)"),
      re("(тех|людей|каждого|друзей|человека)[,\\s]+(\\S+\\s+){0,1}(привед|приглас|позов|подключ)"),
      re("(чем\\s+больше|больше)\\s+(друз|люд|участник)"),
      re("(\\d+|два|две|три|пять|первая|несколько)\\s+лини\\p{L}*(\\s+партн)?"),
      re("(досыңды|достарыңды|адам|дос)\\p{L}*\\s+(\\S+\\s+){0,2}(приведи|пригласи|қос)"),
      re("(шақырған|әкелген)\\s+(\\S+\\s+){0,1}(адам|дос)"),
      re("bring\\s+(\\S+\\s+){0,2}(friends|people)"),
    ],
    label: {
      ru: "Платят за приглашённых",
      kk: "Шақырылғандар үшін төлейді",
      en: "Pays you for recruiting",
    },
    why: {
      ru: "Если доход зависит от новых людей, а не от товара, это признак пирамиды (ст. 217 УК РК).",
      kk: "Табыс тауардан емес, жаңа адамдардан тәуелді болса, бұл — пирамида белгісі (ҚР ҚК 217-бап).",
      en: "When income depends on new people rather than a product, it is a pyramid sign (Art. 217 of the RK Criminal Code).",
    },
  },
  {
    id: "entry_fee",
    weight: 1.5,
    kind: "pyramid",
    category: "upfront_payment",
    strength: "moderate",
    reliability: 0.85,
    negatable: true,
    patterns: [
      re("(вступительн\\p{L}*|стартов\\p{L}*\\s+(пакет|взнос)|взнос|активаци\\p{L}*\\s+(аккаунт|кабинет)|оплати\\s+(регистрац|обучени|доступ))"),
      re("(оплати|оплатите|заплати|заплатите|внеси|внесите|переведи|переведите)\\s+(\\S+\\s+){0,2}(за\\s+)?(обучени|регистрац|доступ|курс|форм|пропуск|медкнижк|стажировк|комисси|страховк)"),
      re("(предоплат\\p{L}*|комисси\\p{L}*\\s+за\\s+(вывод|оформлени|выдач)|страховк\\p{L}*\\s+(\\S+\\s+){0,2}(заранее|перед\\s+выдач|до\\s+выдач)|налог\\p{L}*\\s+на\\s+(выигрыш|приз)|залог\\p{L}*\\s+за\\s+(форм|оборудован|инструмент))"),
      re("(жарна|тіркеуге\\s+төле|оқуға\\s+төле|алдын\\s+ала\\s+төле)"),
      re("(entry|joining|registration|activation|training|starter|processing|withdrawal)\\s+fee|pay\\s+(\\S+\\s+){0,3}(upfront|in\\s+advance)"),
      re("(вход|старт|участие)\\s+(от\\s+)?\\d[\\d\\s]*(₸|тг|тенге|к|тыс)"),
      re("(чтобы|для)\\s+(\\S+\\s+){0,5}(открыть|получить|начать|вывод\\p{L}*|вывести|активир\\p{L}*|разблокир\\p{L}*|доступ\\p{L}*|выдач\\p{L}*|оформлени\\p{L}*)[^.!?]{0,50}(внес|оплат|заплат|перевед|пополн|скин)\\p{L}*"),
      re("(пополн\\p{L}*)\\s+(\\S+\\s+){0,1}(баланс|кошел|сч[её]т)\\p{L}*\\s+(\\S+\\s+){0,1}на\\s+\\d"),
      re("(осталось|нужно|надо|необходимо|сначала|сперва|вначале)\\s+(\\S+\\s+){0,2}(оплатить|заплатить|внести|перевести|оплатите|заплатите|внесите|переведите|скинуть|скиньте)\\s+(\\S+\\s+){0,3}(\\d|за\\s|медкниж|пропуск|форм|обучен|комисс|страхов)"),
      re("(перевед|оплат|заплат|скин)\\p{L}*\\s+(\\S+\\s+){0,3}(₸\\s+|тенге\\s+|тг\\s+)?за\\s+(оформлен|выдач|регистрац|доступ|допуск|рассмотрен|доставк)"),
      re("(обучени|курс|тренинг)\\p{L}*\\s+\\d+\\s*(к|тыс)(?!\\p{L})[^.!?]{0,30}(карт|скин)"),
      re("(оплат\\p{L}*|заплат\\p{L}*)\\s+(\\S+\\s+){0,1}(доставк|пошлин|налог)\\p{L}*\\s+(\\S+\\s+){0,3}(на\\s+карт|приз|выигр|подар)"),
      re("(алдымен|бастау\\s+үшін|алдын\\s+ала)\\s+(\\S+\\s+){0,5}(төле|сал|аудар)\\p{L}*"),
      re("(тіркеу|оқу|кіру|комиссия\\p{L}*)\\s+(\\S+\\s+){0,2}(ақысы|төле|алдын)\\p{L}*"),
      re("pay\\s+(\\S+\\s+){0,3}(deposit|fee)|(fee|deposit)\\s+(\\S+\\s+){0,4}(to\\s+)?(activate|unlock|start|release)"),
    ],
    label: {
      ru: "Сначала просят заплатить",
      kk: "Алдымен төлеуді сұрайды",
      en: "Wants you to pay first",
    },
    why: {
      ru: "Работодатель платит тебе, а не ты ему. Взнос «за доступ» — самый частый способ забрать деньги.",
      kk: "Жұмыс беруші саған төлейді, сен оған емес. «Кіру үшін» жарна — ақшаны алудың ең жиі тәсілі.",
      en: "An employer pays you, not the other way round. An \"access fee\" is the most common way to take your money.",
    },
  },

  // ── Pressure ─────────────────────────────────────────────────────────────
  {
    id: "urgency",
    weight: 0.9,
    category: "urgency",
    strength: "weak",
    reliability: 0.8,
    patterns: [
      re("(срочно|только\\s+сегодня|осталось\\s+(\\S+\\s+){0,1}мест|успей|до\\s+конца\\s+дня|прямо\\s+сейчас|быстрее|пока\\s+не\\s+поздно|не\\s+упусти|последн\\p{L}*\\s+шанс)"),
      re("(жедел|тез\\s+арада|бүгін\\s+ғана|асығыңыз|соңғы\\s+мүмкіндік)"),
      re("(urgent|today\\s+only|right\\s+now|last\\s+chance|hurry|limited\\s+time|act\\s+now)"),
    ],
    label: {
      ru: "Торопят",
      kk: "Асықтырады",
      en: "Rushes you",
    },
    why: {
      ru: "Спешка нужна, чтобы ты не успел проверить. Честное предложение подождёт до завтра.",
      kk: "Асықтыру тексеруге уақыт қалдырмау үшін керек. Адал ұсыныс ертеңге дейін күтеді.",
      en: "Pressure is there so you don't check. An honest offer will still be there tomorrow.",
    },
  },
  {
    id: "secrecy",
    weight: 1.8,
    category: "secrecy",
    strength: "moderate",
    reliability: 0.9,
    exceptIn: re("(код|cvv|cvc|пароль|пин[-\\s]?код|pin|логин|құпия\\s*сөз)"),
    patterns: [
      re("(никому\\s+не\\s+(говори|рассказыв)|не\\s+говори\\s+(\\S+\\s+){0,1}(родител|банку|маме|папе)|удали\\s+переписк|между\\s+нами|держи\\s+в\\s+тайне|банку\\s+не\\s+(говори|сообщай))"),
      re("если\\s+(\\S+\\s+){0,1}банк\\s+(позвонит|спросит|напишет)[\\s,]+(\\S+\\s+){0,3}(скажи|ответь|говори)"),
      re("(ешкімге\\s+айтпа|ата-анаңа\\s+айтпа|банкке\\s+айтпа|құпия\\s+сақта)"),
      re("(don'?t\\s+tell\\s+(anyone|your\\s+parents|the\\s+bank)|keep\\s+(it|this)\\s+secret|if\\s+the\\s+bank\\s+(calls|asks))"),
    ],
    label: {
      ru: "Просят никому не говорить",
      kk: "Ешкімге айтпауды сұрайды",
      en: "Asks you to keep it secret",
    },
    why: {
      ru: "Тайна нужна тому, кто боится проверки. Покажи сообщение взрослому, которому доверяешь.",
      kk: "Құпия тексеруден қорқатын адамға керек. Хабарламаны сенетін үлкен адамға көрсет.",
      en: "Only someone afraid of a check needs secrecy. Show the message to an adult you trust.",
    },
  },
  {
    id: "private_card_pay",
    weight: 1.2,
    category: "payment_channel",
    strength: "moderate",
    reliability: 0.8,
    patterns: [
      re("(переведи|переводи|скинь|отправь|оплати|переведите|оплатите)\\s+(\\S+\\s+){0,5}(на\\s+карт|на\\s+номер|на\\s+каспи|на\\s+kaspi|каспи\\s+голд|kaspi\\s+gold)"),
      re("на\\s+карт\\p{L}*\\s+(куратор|ментор|менеджер|физлиц|частн|наставник)"),
      re("(картаға|нөмірге|жеке\\s+картаға)\\s+(\\S+\\s+){0,1}(аудар|жібер)"),
      re("(send|transfer|pay)\\s+(\\S+\\s+){0,3}to\\s+(my|this|his|her)\\s+(card|number)"),
    ],
    label: {
      ru: "Оплата на личную карту",
      kk: "Жеке картаға төлем",
      en: "Payment to a personal card",
    },
    why: {
      ru: "Компании принимают оплату на счёт организации с договором. Перевод частному лицу почти невозможно вернуть.",
      kk: "Компаниялар төлемді шартпен ұйымның шотына алады. Жеке адамға аударымды қайтару қиын.",
      en: "Companies take payment to a business account with a contract. A transfer to a person is nearly impossible to reverse.",
    },
  },
  {
    id: "easy_money",
    weight: 1.0,
    kind: "job",
    category: "job_lure",
    strength: "weak",
    reliability: 0.75,
    patterns: [
      re("(л[её]гк\\p{L}*\\s+(заработ|деньг|доход)|без\\s+опыта|опыт\\s+не\\s+нуж\\p{L}*|пассивн\\p{L}*\\s+доход|от\\s+\\d[\\d\\s]*\\s*(₸|тг|тенге|к)\\s+в\\s+день|работа\\s+с\\s+телефона|ничего\\s+делать\\s+не\\s+(надо|нужно))"),
      re("(оңай\\s+(табыс|ақша)|тәжірибесіз|үйде\\s+отырып\\s+табыс)"),
      re("(easy\\s+money|no\\s+experience|passive\\s+income|earn\\s+\\$?\\d+\\s+(a|per)\\s+day)"),
      re("(став\\p{L}*\\s+лайк|лайк\\p{L}*\\s+(\\S+\\s+){0,2}(деньг|плат)|оценива\\p{L}*\\s+товар|от\\s+\\d+\\s*(к|тыс)\\s+в\\s+день|\\d[\\d\\s]*(₸|тг|тенге|к)?\\s+в\\s+день)"),
      re("(үйден\\s+жұмыс|күніне\\s+\\d)"),
    ],
    label: {
      ru: "«Лёгкий заработок без опыта»",
      kk: "«Тәжірибесіз оңай табыс»",
      en: "\"Easy money, no experience\"",
    },
    why: {
      ru: "Большие деньги за простое действие означают, что платят не за работу, а за риск, который ляжет на тебя.",
      kk: "Қарапайым іс үшін көп ақша — жұмыс үшін емес, саған түсетін тәуекел үшін төлем.",
      en: "Big money for a trivial task means you are paid for a risk that will land on you, not for work.",
    },
  },
  {
    id: "crypto_forex",
    weight: 0.8,
    kind: "pyramid",
    category: "risky_asset",
    strength: "weak",
    reliability: 0.7,
    patterns: [
      re("(крипт\\p{L}*|форекс|forex|трейдинг\\p{L}*|арбитраж\\p{L}*|торгов\\p{L}*\\s+бот|usdt|binance|инвест[-\\s]?клуб|p2p|копитрейд\\p{L}*)"),
    ],
    label: {
      ru: "Крипта, форекс или «арбитраж»",
      kk: "Крипто, форекс не «арбитраж»",
      en: "Crypto, forex or \"arbitrage\"",
    },
    why: {
      ru: "Сами по себе это не обман, но схемы чаще всего прячутся именно здесь: нет лицензии и некому жаловаться.",
      kk: "Өздігінен алдау емес, бірақ схемалар көбіне осында жасырынады: лицензия жоқ, шағымданатын жер жоқ.",
      en: "Not a scam by itself, but schemes hide here most often: no licence and nobody to complain to.",
    },
  },
  {
    id: "messenger_only",
    weight: 0.5,
    category: "contact_channel",
    strength: "weak",
    reliability: 0.7,
    patterns: [
      re("(пиши|напиши|жду)\\s+(\\S+\\s+){0,1}в\\s+(лс|личк|телеграм|тг|tg|whatsapp|ватсап|вотсап|директ)"),
      re("(только\\s+в\\s+телеграм|в\\s+директ)"),
      re("(жеке\\s+хатқа\\s+жаз|телеграмға\\s+жаз)"),
      re("(dm\\s+me|message\\s+me\\s+on\\s+(telegram|whatsapp))"),
    ],
    label: {
      ru: "Общение только в мессенджере",
      kk: "Тек мессенджерде сөйлеседі",
      en: "Talks only in a messenger",
    },
    why: {
      ru: "Нет сайта, офиса и договора. Аккаунт удалят за минуту. Сам мессенджер — не признак обмана.",
      kk: "Сайт, кеңсе, шарт жоқ. Аккаунтты бір минутта өшіреді. Мессенджердің өзі алдау белгісі емес.",
      en: "No website, office or contract. The account can vanish in a minute. The messenger itself is not a scam sign.",
    },
  },

  // ── Loans ────────────────────────────────────────────────────────────────
  {
    id: "loan_advance",
    weight: 3.8,
    reliability: 0.9,
    kind: "loan",
    category: "upfront_payment",
    strength: "moderate",
    negatable: true,
    patterns: [
      re("(send|pay) (a |the )?(release|insurance|processing) fee to (unlock|release) (your |the )?loan"),
      re("(несие|қарыз) алу үшін (алдымен |алдын ала )?(комиссия|сақтандыру) төле(?!ме)"),
      re("(до (получения|выдачи) (кредита|займа)|перед выдачей (кредита|займа)) (оплати(те)?|переведи(те)?|внеси(те)?) (страховку|комиссию)"),
      re("(платите|оплатите|оплати|внеси|внесите|переведи|переведите) (комиссию|страховку) (до|перед) (выдачи|выдачей) (займа|кредита)"),
      re("(несие|қарыз) берілмей тұрып (комиссия|сақтандыру) төле(?!ме)"),
      re("pay (a |the )?(fee|processing fee|insurance) before (receiving|getting) (the |your |a )?loan"),
    ],
    label: { ru: "Платёж до выдачи займа", kk: "Несие берілгенге дейінгі төлем", en: "Fee before loan disbursement" },
    why: {
      ru: "Тебя просят заплатить до получения денег. Приостанови перевод и проверь условия через официальный канал кредитора.",
      kk: "Ақша алғанға дейін төлем сұрап тұр. Аударымды тоқтатып, шарттарды несие берушінің ресми арнасы арқылы тексер.",
      en: "You are asked to pay before receiving funds. Pause and verify the terms directly with the lender through an official channel.",
    },
  },
  {
    id: "loan_pressure",
    weight: 1.1,
    kind: "loan",
    category: "loan_marketing",
    strength: "moderate",
    reliability: 0.8,
    patterns: [
      re("(без\\s+провер(к|ок)\\p{L}*|одобрени\\p{L}*\\s+100|с\\s+(плохой|любой)\\s+кредитн|без\\s+справок|деньги\\s+за\\s+5\\s+минут|займ\\s+без\\s+отказ|даже\\s+с\\s+просрочк)"),
      re("(тексерусіз|бас\\s+тартусыз)"),
      re("(no\\s+credit\\s+check|guaranteed\\s+approval)"),
      re("(везде\\s+отказа|всем\\s+одобр|без\\s+отказ|дадим\\s+всем|любому\\s+клиент)"),
      re("(бәріне\\s+(бері|мақұлд|несие)|тексеру\\s+жоқ)"),
      re("(everyone\\s+(is\\s+)?approved|instant\\s+loan)"),
    ],
    label: {
      ru: "«Займ без проверок, одобрим всем»",
      kk: "«Тексерусіз несие, бәріне береміз»",
      en: "\"Loan with no checks, everyone approved\"",
    },
    why: {
      ru: "Без проверки дают тем, кто потом переплачивает. Смотри не на ежедневный платёж, а на итоговую сумму.",
      kk: "Тексерусіз беретіндер кейін артық төлетеді. Күнделікті төлемге емес, жалпы сомаға қара.",
      en: "No checks means the lender earns on your overpayment. Look at the total, not the daily payment.",
    },
  },
  {
    id: "loan_overpay",
    weight: 0, // computed from the loan rate, see engine.ts
    kind: "loan",
    category: "loan_cost",
    strength: "moderate",
    reliability: 0.9,
    patterns: [],
    label: {
      ru: "Ставка выше законного предела",
      kk: "Мөлшерлеме заңды шектен жоғары",
      en: "Rate above the legal cap",
    },
    why: {
      ru: "Годовая эффективная ставка по микрозайму в РК ограничена 56%. Здесь выходит больше, значит кредитор вне закона или считает мелким шрифтом.",
      kk: "ҚР-да микронесиенің жылдық тиімді мөлшерлемесі 56%-бен шектелген. Мұнда одан көп, демек несие беруші заңнан тыс.",
      en: "In Kazakhstan the annual effective rate on microloans is capped at 56%. This is higher, so the lender is either unlicensed or hiding costs.",
    },
  },
  {
    id: "complaint_hit",
    weight: 0, // computed from the complaint base, see engine.ts
    category: "complaints",
    strength: "moderate",
    reliability: 0.9,
    patterns: [],
    label: {
      ru: "Контакт есть в базе жалоб",
      kk: "Байланыс шағымдар базасында бар",
      en: "Contact found in the complaint base",
    },
    why: {
      ru: "Этот аккаунт или номер уже встречался в других схемах. Чем больше разных схем, тем выше риск.",
      kk: "Бұл аккаунт не нөмір басқа схемаларда кездескен. Схема көп болған сайын тәуекел жоғары.",
      en: "This account or number already appeared in other schemes. The more distinct schemes, the higher the risk.",
    },
  },

  {
    id: "text_like",
    weight: 0, // computed by the on-device text model, see textmodel.ts
    category: "likeness",
    strength: "moderate",
    reliability: 0.7,
    patterns: [],
    label: {
      ru: "Текст похож на собранные схемы",
      kk: "Мәтін жиналған схемаларға ұқсайды",
      en: "Reads like the schemes we collected",
    },
    why: {
      ru: "Знакомой фразы нет, но набор слов похож на мошеннические предложения из нашего набора. Это сходство, а не доказательство: проверь, кто пишет и что просит.",
      kk: "Таныс тіркес жоқ, бірақ сөздер біз жинаған алаяқтық ұсыныстарға ұқсайды. Бұл дәлел емес, ұқсастық қана: кім жазып, не сұрап тұрғанын тексер.",
      en: "No known phrase, but the wording resembles the scam offers we collected. This is a resemblance, not proof: check who is writing and what they want.",
    },
  },

  // ── Context: a bank is named. Never lowers the risk by itself. ──────────
  {
    id: "bank_named",
    weight: 0,
    category: "bank_reference",
    strength: "weak",
    reliability: 1,
    patterns: [re(`(${BANK_NAMES})`)],
    label: {
      ru: "Упомянут банк",
      kk: "Банк аталған",
      en: "A bank is named",
    },
    why: {
      ru: "Название банка в тексте не доказывает, что пишет банк: его может написать кто угодно. Проверь в приложении банка или по номеру с карты.",
      kk: "Мәтіндегі банк атауы банктің өзі жазғанын дәлелдемейді: оны кез келген адам жаза алады. Банк қосымшасынан не картадағы нөмірден тексер.",
      en: "A bank's name in the text does not prove the bank wrote it: anyone can type it. Check in the bank's app or on the number from your card.",
    },
  },

  // ── Features that LOWER the risk ─────────────────────────────────────────
  // They are cancelled when a strong risk signal or impersonation is present:
  // a scammer can also write "contract" or "licence".
  {
    id: "licence_claim",
    weight: -0.6,
    kind: "honest",
    category: "legitimacy",
    strength: "moderate",
    reliability: 0.7,
    negatable: true,
    patterns: [
      re("(лицензи\\p{L}*\\s+(\\S+\\s+){0,2}(аррфр|агентств)|аррфр|ардфм|лицензия\\s+№|license\\s+no)"),
      re("(аррфр\\s+лицензия|лицензиясы\\s+бар)"),
    ],
    label: {
      ru: "Указана лицензия регулятора",
      kk: "Реттеуші лицензиясы көрсетілген",
      en: "Names a regulator licence",
    },
    why: {
      ru: "Лицензиат АРРФР отвечает перед регулятором. Но номер лицензии может написать кто угодно: проверь его в реестре на сайте АРРФР.",
      kk: "АРРФР лицензиаты реттеушіге жауап береді. Бірақ лицензия нөмірін кез келген адам жаза алады: оны АРРФР сайтындағы тізілімнен тексер.",
      en: "A licensed institution answers to the regulator. But anyone can type a licence number: check it in the regulator's register.",
    },
  },
  {
    id: "official_installment",
    weight: -1.0,
    kind: "honest",
    category: "legitimacy",
    strength: "moderate",
    reliability: 0.85,
    patterns: [
      re("(0\\s*[-–]\\s*0\\s*[-–]\\s*(3|6|12|24)|без\\s+переплат|рассрочк\\p{L}*\\s+(\\S+\\s+){0,2}(в\\s+приложени|в\\s+магазин|от\\s+банк))"),
      re("(бөліп\\s+төлеу|үстеме\\s+ақысыз)"),
      re("(0%\\s+installment|interest[-\\s]free\\s+installment)"),
    ],
    label: {
      ru: "Официальная рассрочка без переплаты",
      kk: "Үстеме ақысыз ресми бөліп төлеу",
      en: "Official interest-free installment",
    },
    why: {
      ru: "Рассрочка 0-0-12 в приложении банка законна. Проверь только, потянешь ли платёж каждый месяц.",
      kk: "Банк қосымшасындағы 0-0-12 бөліп төлеу заңды. Тек ай сайынғы төлемді көтере алатыныңды тексер.",
      en: "A 0-0-12 installment in a bank app is legal. Just check you can afford the monthly payment.",
    },
  },
  {
    id: "deposit_insurance",
    weight: -0.9,
    kind: "honest",
    category: "legitimacy",
    strength: "moderate",
    reliability: 0.85,
    patterns: [re("(кфгд|гарантировани\\p{L}*\\s+депозит|депозиттерге\\s+кепілдік|қдкқ|deposit\\s+(insurance|guarantee)|кепілдендірілген)")],
    label: {
      ru: "Вклад застрахован КФГД",
      kk: "Салым ҚДКҚ-да сақтандырылған",
      en: "Deposit insured by KDIF",
    },
    why: {
      ru: "Вклады в банках РК страхует Казахстанский фонд гарантирования депозитов. У пирамид такой защиты нет.",
      kk: "ҚР банктеріндегі салымдарды Қазақстанның депозиттерге кепілдік беру қоры сақтандырады. Пирамидаларда ондай қорғау жоқ.",
      en: "Deposits in Kazakh banks are insured by the deposit guarantee fund. Pyramids have no such protection.",
    },
  },
  {
    id: "contract",
    weight: -0.7,
    kind: "honest",
    category: "legitimacy",
    strength: "moderate",
    reliability: 0.75,
    negatable: true,
    patterns: [
      re("(договор(?!н|ил|ен|яй)|гэсв|годов\\p{L}*\\s+эффективн\\p{L}*\\s+ставк|трудов\\p{L}*\\s+договор|оферт)"),
      re("(шарт|жтм|еңбек\\s+шарты)"),
      re("(contract|apr\\b|annual\\s+effective\\s+rate)"),
    ],
    label: {
      ru: "Есть договор и полная ставка",
      kk: "Шарт пен толық мөлшерлеме бар",
      en: "Contract and full rate disclosed",
    },
    why: {
      ru: "Договор и ГЭСВ можно прочитать заранее и потом предъявить. Схемы их избегают.",
      kk: "Шарт пен ЖТМ-ді алдын ала оқып, кейін көрсетуге болады. Схемалар олардан қашады.",
      en: "A contract and the full rate can be read in advance and used later. Schemes avoid them.",
    },
  },
  {
    id: "official_job",
    weight: -0.8,
    kind: "honest",
    category: "legitimacy",
    strength: "moderate",
    reliability: 0.8,
    negatable: true,
    patterns: [
      re("(собеседовани\\p{L}*\\s+(\\S+\\s+){0,2}офис|оформлени\\p{L}*\\s+по\\s+тк|официальн\\p{L}*\\s+трудоустр|hh\\.kz|enbek\\.kz)"),
      re("(ресми\\s+жұмысқа\\s+орналас|еңбек\\s+шарты\\s+бойынша)"),
      re("(interview\\s+at\\s+(the|our)\\s+office|official\\s+employment)"),
    ],
    label: {
      ru: "Официальное трудоустройство",
      kk: "Ресми жұмысқа орналасу",
      en: "Official employment",
    },
    why: {
      ru: "Собеседование в офисе и трудовой договор — признаки настоящей работы.",
      kk: "Кеңседегі сұхбат пен еңбек шарты — нағыз жұмыстың белгілері.",
      en: "An office interview and an employment contract are signs of a real job.",
    },
  },
];

// ── Interactions ───────────────────────────────────────────────────────────
// Some signals are weak alone but typical of a scheme when they come
// together. Each interaction adds a bonus when every group in `allOf` has at
// least one feature present (with a positive contribution). The bonus is a
// reason in its own right, shown with its own explanation.

export type Interaction = {
  id: string;
  bonus: number;
  kind?: SchemeKind;
  /** Every inner list must be matched by at least one present feature id. */
  allOf: string[][];
  label: L10n;
  why: L10n;
};

export const INTERACTIONS: Interaction[] = [
  {
    id: "combo_pyramid",
    bonus: 1.3,
    kind: "pyramid",
    allOf: [["recruit"], ["entry_fee", "high_return", "guaranteed"]],
    label: { ru: "Взнос и плата за новых людей вместе", kk: "Жарна мен жаңа адамдар үшін төлем бірге", en: "Entry money plus pay for recruits" },
    why: {
      ru: "Взнос или большой доход вместе с бонусом за приглашённых — устройство пирамиды: платят деньгами новых участников.",
      kk: "Жарна не үлкен табыс пен шақырылғандар үшін бонус бірге — пирамиданың құрылымы: жаңа қатысушылардың ақшасымен төлейді.",
      en: "A fee or a big return together with a bonus for recruits is how a pyramid works: new members' money pays the old ones.",
    },
  },
  {
    id: "combo_fake_bank",
    bonus: 1.0,
    kind: "phishing",
    allOf: [["impersonation", "partner_claim"], ["sms_code", "card_details", "remote_access", "safe_account", "docs_request", "phishing_link"]],
    label: { ru: "«Банк» просит коды, данные или перевод", kk: "«Банк» код, дерек не аударым сұрайды", en: "A \"bank\" asks for codes, data or a transfer" },
    why: {
      ru: "Настоящий банк уже знает всё, что ему нужно, и никогда не просит коды, CVV или перевод «для защиты».",
      kk: "Нағыз банк өзіне керектің бәрін біледі және код, CVV не «қорғау үшін» аударым сұрамайды.",
      en: "A real bank already has what it needs and never asks for codes, the CVV or a transfer \"for protection\".",
    },
  },
  {
    id: "combo_job_fee",
    bonus: 2.3,
    kind: "job",
    allOf: [["easy_money"], ["entry_fee"]],
    label: { ru: "Работа, за которую сначала платишь ты", kk: "Алдымен өзің төлейтін жұмыс", en: "A job you have to pay for first" },
    why: {
      ru: "«Лёгкая работа» плюс оплата обучения или доступа — схема, в которой зарабатывают на твоём взносе, а не на работе.",
      kk: "«Оңай жұмыс» пен оқуға не кіруге төлем — жұмыстан емес, сенің жарнаңнан табыс табатын схема.",
      en: "\"Easy work\" plus a training or access fee: the scheme earns on your fee, not on any work.",
    },
  },
  {
    id: "combo_crypto_promise",
    bonus: 0.8,
    kind: "pyramid",
    allOf: [["crypto_forex"], ["high_return", "guaranteed"]],
    label: { ru: "Крипта с обещанным доходом", kk: "Уәде етілген табысы бар крипто", en: "Crypto with a promised return" },
    why: {
      ru: "Крипта сама по себе законна, но обещать на ней доход или гарантию может только тот, кто платит из чужих взносов.",
      kk: "Крипто өздігінен заңды, бірақ одан табыс не кепілдік уәде ететін адам бөтен жарналардан төлейді.",
      en: "Crypto itself is legal, but only someone paying out of other people's deposits can promise a return on it.",
    },
  },
  {
    id: "combo_prize_pay",
    bonus: 2.0,
    kind: "phishing",
    allOf: [["prize"], ["entry_fee", "private_card_pay", "card_details", "phishing_link", "docs_request"]],
    label: { ru: "Приз, за который надо платить или дать данные", kk: "Ақы не дерек сұрайтын жүлде", en: "A prize you have to pay or give data for" },
    why: {
      ru: "Настоящий приз не требует оплаты и данных карты. «Доставка» или «налог» — это и есть то, за чем пришли.",
      kk: "Нағыз жүлде ақы да, карта деректерін де сұрамайды. «Жеткізу» не «салық» — алаяқтың көздегені осы.",
      en: "A real prize needs no payment and no card details. The \"delivery\" or \"tax\" is what they came for.",
    },
  },
  {
    id: "combo_return_recruit_pay",
    bonus: 0.9,
    kind: "pyramid",
    allOf: [["high_return"], ["guaranteed", "urgency", "private_card_pay", "messenger_only"]],
    label: { ru: "Очень высокий доход и давление", kk: "Тым жоғары табыс пен қысым", en: "A very high return plus pressure" },
    why: {
      ru: "Доход выше депозита в разы, поданный как надёжный или срочный: так собирают взносы, а не инвестируют.",
      kk: "Депозиттен бірнеше есе жоғары табысты сенімді не шұғыл деп ұсыну: бұл — инвестиция емес, жарна жинау.",
      en: "A return many times a deposit, sold as safe or urgent, is how fees are collected, not how money is invested.",
    },
  },
  {
    id: "combo_secret_money",
    bonus: 0.7,
    allOf: [["secrecy"], ["private_card_pay", "transit", "card_rent", "account_access", "entry_fee", "safe_account"]],
    label: { ru: "Деньги и просьба молчать", kk: "Ақша мен үндемеуді сұрау", en: "Money plus a request for silence" },
    why: {
      ru: "Когда просят перевести деньги или дать карту и при этом никому не говорить, это делают, чтобы тебя не остановили.",
      kk: "Ақша аударуды не картаны беруді сұрап, ешкімге айтпауды талап етсе, бұл сені ешкім тоқтатпауы үшін.",
      en: "Asking for money or your card while telling you to keep quiet is done so that nobody stops you.",
    },
  },
  {
    id: "combo_pressure_pay",
    bonus: 0.5,
    allOf: [["urgency"], ["private_card_pay", "entry_fee", "safe_account", "refund_trick"]],
    label: { ru: "Торопят заплатить", kk: "Төлеуге асықтырады", en: "Rushes you to pay" },
    why: {
      ru: "Спешка вместе с переводом денег — чтобы ты заплатил раньше, чем проверишь.",
      kk: "Асықтыру мен ақша аудару бірге — тексермей тұрып төлеуің үшін.",
      en: "Hurry plus a payment: so that you pay before you check.",
    },
  },
  {
    id: "combo_messenger_money",
    bonus: 0.4,
    allOf: [["messenger_only"], ["private_card_pay", "entry_fee", "high_return"]],
    label: { ru: "Деньги через личку", kk: "Жеке хат арқылы ақша", en: "Money through a DM" },
    why: {
      ru: "Деньги, которые просят только в мессенджере, без сайта и договора, потом не с кого спросить.",
      kk: "Сайтсыз, шартсыз тек мессенджерде сұралған ақшаны кейін ешкімнен сұрай алмайсың.",
      en: "Money requested only in a messenger, with no site or contract, leaves nobody to hold to account.",
    },
  },
  {
    id: "combo_loan_prepay",
    bonus: 2.0,
    kind: "loan",
    allOf: [["loan_pressure", "loan_overpay"], ["entry_fee"]],
    label: { ru: "Займ с предоплатой", kk: "Алдын ала төлемі бар несие", en: "A loan that needs a payment first" },
    why: {
      ru: "Законный кредитор вычитает комиссию из суммы займа, а не просит заплатить до выдачи.",
      kk: "Заңды несие беруші комиссияны несие сомасынан ұстайды, бермей тұрып төлеуді сұрамайды.",
      en: "A legal lender deducts fees from the loan; it does not ask you to pay before it pays out.",
    },
  },
];

/** An interaction shown as a Feature, so the UI renders every reason the same way. */
export function interactionFeature(i: Interaction): Feature {
  return {
    id: i.id,
    weight: i.bonus,
    kind: i.kind,
    category: "interaction",
    strength: "moderate",
    reliability: 1,
    patterns: [],
    label: i.label,
    why: i.why,
  };
}

export const FEATURE_BY_ID: Record<string, Feature> = Object.fromEntries(
  [...FEATURES, ...INTERACTIONS.map(interactionFeature)].map((f) => [f.id, f]),
);

/** Feature ids the LLM extractor is allowed to return. */
export const LLM_FEATURE_IDS = FEATURES.filter(
  (f) => f.category !== "bank_reference" && (f.patterns.length > 0 || f.id === "high_return"),
).map((f) => f.id);

/** Strong risk signals cancel every sign of legitimacy (a scammer can type "contract" too). */
export const OVERRIDES_LEGITIMACY = new Set(
  FEATURES.filter((f) => f.strength === "strong").map((f) => f.id).concat(["impersonation"]),
);
