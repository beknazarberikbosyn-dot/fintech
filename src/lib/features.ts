// Saq risk features.
// Each feature is a weight in logit space: score = 100 · σ(BIAS + Σ wᵢ·xᵢ).
// This is a hand-weighted logistic regression: every point of the score can be
// traced back to one feature, which is what the "why" card shows.
// Patterns cover Russian, Kazakh and English (and the usual RU/KZ mix in DMs).

export type Lang = "ru" | "kk" | "en";
export type L10n = Record<Lang, string>;

export type SchemeKind = "dropper" | "pyramid" | "loan" | "phishing" | "job" | "honest";

export type Feature = {
  id: string;
  weight: number;
  /** Which scheme this feature points to (for next-step advice). */
  kind?: SchemeKind;
  patterns: RegExp[];
  label: L10n;
  /** Plain-language reason shown in the XAI card. */
  why: L10n;
};

export const BIAS = -3.0;

/** Reference return of a regular tenge deposit, used to compare promises. */
export const DEPOSIT_RATE = 0.16;
/** Legal cap on the annual effective rate (GESV) for microloans in RK. */
export const GESV_CAP = 0.56;

const re = (s: string) => new RegExp(s, "iu");

export const FEATURES: Feature[] = [
  {
    id: "card_rent",
    weight: 3.9,
    kind: "dropper",
    patterns: [
      re("(аренд\\p{L}*|сда(й|ть|ёшь)|передай|передать|одолж\\p{L}*|продай|продать)\\s+(\\S+\\s+){0,3}карт"),
      re("карт\\p{L}*\\s+(\\S+\\s+){0,2}(в\\s+аренду|на\\s+время|на\\s+недел)"),
      re("карта(ң|ны|сын)\\p{L}*\\s+(\\S+\\s+){0,2}(жалға|бер|сат)"),
      re("(rent|lend|sell)\\s+(\\S+\\s+){0,2}(bank\\s+)?card"),
    ],
    label: {
      ru: "Просят карту в аренду",
      kk: "Картаңды жалға сұрайды",
      en: "Asks to rent your card",
    },
    why: {
      ru: "Чужие деньги пойдут через вашу карту. Это дропперство: отвечать перед законом будете вы, а не тот, кто пишет.",
      kk: "Бөтен ақша сенің картаң арқылы өтеді. Бұл — дропперлік: заң алдында жауапты сен боласың, жазып отырған адам емес.",
      en: "Someone else's money will move through your card. That is money muling, and you, not the sender, carry the legal liability.",
    },
  },
  {
    id: "sms_code",
    weight: 3.8,
    kind: "phishing",
    patterns: [
      re("(код|кода|коды)\\s+(\\S+\\s+){0,2}(смс|sms|сообщени)"),
      re("(смс|sms)[-\\s]?(код|кода)"),
      re("(продиктуй|скажи|назови|отправь|скинь)\\s+(\\S+\\s+){0,2}код"),
      re("(sms|смс)\\s*-?\\s*кодын"),
      re("(send|tell|share)\\s+(\\S+\\s+){0,3}(code|otp)"),
    ],
    label: {
      ru: "Просят код из SMS",
      kk: "SMS кодын сұрайды",
      en: "Asks for an SMS code",
    },
    why: {
      ru: "Код из SMS подтверждает операцию в банке. Тот, кто его знает, распоряжается вашими деньгами. Банк никогда его не спрашивает.",
      kk: "SMS коды банктегі операцияны растайды. Кодты білген адам ақшаңды басқарады. Банк оны ешқашан сұрамайды.",
      en: "An SMS code confirms a bank operation. Whoever has it controls your money. A bank never asks for it.",
    },
  },
  {
    id: "transit",
    weight: 3.2,
    kind: "dropper",
    patterns: [
      re("(прим(и|ешь|ать)|получ(и|ишь|ать))\\s+(\\S+\\s+){0,8}(перев[её]д|скин|отправ)"),
      re("(обналич|снять\\s+налич|снимешь\\s+налич)"),
      re("(перев[оеё]д\\p{L}*|переки\\p{L}*)\\s+(\\S+\\s+){0,3}(дальше|на\\s+другую|по\\s+реквизит)"),
      re("(аударым\\p{L}*\\s+(\\S+\\s+){0,2}қабылда|ақшаны\\s+(\\S+\\s+){0,2}(аудар|шешіп))"),
      re("(receive|accept)\\s+(\\S+\\s+){0,3}(transfer|payment)s?\\s+(\\S+\\s+){0,3}(send|forward)"),
    ],
    label: {
      ru: "Принять перевод и переслать дальше",
      kk: "Аударымды қабылдап, әрі қарай жіберу",
      en: "Receive a transfer and pass it on",
    },
    why: {
      ru: "Так отмывают украденные деньги. Банк заблокирует вашу карту, а следствие начнёт с вас.",
      kk: "Ұрланған ақша осылай жылыстатылады. Банк картаңды бұғаттайды, ал тергеу сенен басталады.",
      en: "This is how stolen money is laundered. The bank blocks your card, and the investigation starts with you.",
    },
  },
  {
    id: "remote_access",
    weight: 3.4,
    kind: "phishing",
    patterns: [
      re("(anydesk|teamviewer|rustdesk|quicksupport)"),
      re("(демонстраци\\p{L}*\\s+экран|покажи\\s+экран|screen\\s*shar)"),
      re("(установи|скачай|орнат)\\s+(\\S+\\s+){0,3}(приложени|программ|қосымша|apk)"),
    ],
    label: {
      ru: "Просят установить программу или показать экран",
      kk: "Бағдарлама орнатуды не экранды көрсетуді сұрайды",
      en: "Asks to install an app or share your screen",
    },
    why: {
      ru: "Через удалённый доступ видят коды и сами входят в ваш банк.",
      kk: "Қашықтан кіру арқылы кодтарды көріп, банкіңе өздері кіреді.",
      en: "Remote access lets them see codes and log into your bank themselves.",
    },
  },
  {
    id: "impersonation",
    weight: 1.9,
    kind: "phishing",
    patterns: [
      re("(служб\\p{L}*\\s+безопасност|сотрудник\\s+(\\S+\\s+){0,2}банка|из\\s+нацбанка|национальн\\p{L}*\\s+банк)"),
      re("(ваш\\p{L}*\\s+(счёт|счет|карт\\p{L}*)\\s+(\\S+\\s+){0,2}(заблокир|взлом|под\\s+угроз))"),
      re("(қауіпсіздік\\s+қызмет|шотыңыз\\s+бұғатта)"),
      re("(security\\s+(team|department)|your\\s+account\\s+(is|has\\s+been)\\s+(blocked|compromised))"),
    ],
    label: {
      ru: "Представляются банком или полицией",
      kk: "Банк не полиция болып таныстырады",
      en: "Pretends to be a bank or the police",
    },
    why: {
      ru: "Настоящий банк не пишет в мессенджер и не торопит. Положите трубку и позвоните по номеру с обратной стороны карты.",
      kk: "Нағыз банк мессенджерге жазбайды және асықтырмайды. Картаның артындағы нөмірге өзің хабарлас.",
      en: "A real bank does not text you in a messenger or rush you. Hang up and call the number on the back of your card.",
    },
  },
  {
    id: "docs_request",
    weight: 1.7,
    kind: "phishing",
    patterns: [
      re("(фото|скан|селфи)\\s+(\\S+\\s+){0,2}(удостоверени|паспорт)"),
            re("(жеке\\s+куәлік|(^|[^а-яёәғқңөұүһі])иин([^а-яёәғқңөұүһі]|$))"),
      re("(photo|selfie)\\s+(\\S+\\s+){0,2}(id|passport)"),
    ],
    label: {
      ru: "Просят документы или данные карты",
      kk: "Құжаттарды не карта деректерін сұрайды",
      en: "Asks for ID or card details",
    },
    why: {
      ru: "По фото удостоверения оформляют займы и счета на ваше имя.",
      kk: "Куәліктің суреті арқылы сенің атыңа несие мен шот ашады.",
      en: "A photo of your ID is enough to open loans and accounts in your name.",
    },
  },
  {
    id: "card_details",
    weight: 3.2,
    kind: "phishing",
    patterns: [
      re("(cvv|cvc|срок\\s+действия|данные\\s+карты|номер\\s+карты|тр[её]хзначн\\p{L}*\\s+код)"),
      re("(карта\\s+деректер|cvv\\s*кодын)"),
      re("(card\\s+(number|details)|expiry\\s+date)"),
    ],
    label: {
      ru: "Просят номер карты и CVV",
      kk: "Карта нөмірі мен CVV сұрайды",
      en: "Asks for card number and CVV",
    },
    why: {
      ru: "С номером, сроком и CVV можно платить вашей картой в интернете без вас.",
      kk: "Нөмір, мерзім және CVV болса, картаңмен интернетте сенсіз төлей алады.",
      en: "With the number, expiry and CVV anyone can pay online with your card.",
    },
  },
  {
    id: "prize",
    weight: 1.5,
    kind: "phishing",
    patterns: [
      re("(вы\\s+выиграли|ваш\\s+приз|для\\s+получения\\s+приза|розыгрыш\\p{L}*|бесплатн\\p{L}*\\s+подар)"),
      re("(ұтып\\s+алдыңыз|сыйлық\\s+ұтыс)"),
      re("(you('ve|\\s+have)?\\s+won|claim\\s+your\\s+prize)"),
    ],
    label: {
      ru: "«Вы выиграли приз»",
      kk: "«Сіз жүлде ұттыңыз»",
      en: "\"You won a prize\"",
    },
    why: {
      ru: "Вы не участвовали в розыгрыше, а приз требует ваших данных. Магазины так не делают.",
      kk: "Ұтысқа қатыспадың, ал жүлде сенің деректеріңді талап етеді. Дүкендер олай істемейді.",
      en: "You never entered a draw, yet the prize needs your data. Real shops don't do this.",
    },
  },
  {
    id: "high_return",
    weight: 0, // computed from the promised rate, see engine.ts
    kind: "pyramid",
    patterns: [
      re("(удво\\p{L}*|утро\\p{L}*|х2|x2|x3|в\\s+два\\s+раза|екі\\s+есе)"),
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
    patterns: [
      re("(гарантир\\p{L}*\\s+(\\S+\\s+){0,1}(доход|прибыл|выплат)|без\\s+риск|100\\s*%\\s+гарант)"),
      re("(кепілдік\\p{L}*|тәуекелсіз)"),
      re("(guaranteed\\s+(profit|income|return)|risk[-\\s]free)"),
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
    patterns: [
      re("(приведи|пригласи|приглашай|позови)\\s+(\\S+\\s+){0,2}(друг|друзей|людей|человек)"),
      re("(за\\s+каждого\\s+(\\S+\\s+){0,1}(приглаш|привед)|реферал|своя\\s+команда|структур\\p{L}*\\s+под\\s+собой)"),
      re("(досыңды|достарыңды)\\s+(\\S+\\s+){0,1}(шақыр|әкел)"),
      re("(invite|bring)\\s+(\\S+\\s+){0,2}friends|referral"),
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
    patterns: [
      re("(вступительн\\p{L}*|стартов\\p{L}*\\s+(пакет|взнос)|взнос|активаци\\p{L}*\\s+(аккаунт|кабинет)|оплати\\s+(регистрац|обучени|доступ))"),
      re("(жарна|тіркеуге\\s+төле)"),
      re("(entry|joining|registration|activation)\\s+fee"),
    ],
    label: {
      ru: "Сначала просят заплатить",
      kk: "Алдымен төлеуді сұрайды",
      en: "Wants you to pay first",
    },
    why: {
      ru: "Работодатель платит вам, а не вы ему. Взнос «за доступ» — самый частый способ забрать деньги.",
      kk: "Жұмыс беруші саған төлейді, сен оған емес. «Кіру үшін» жарна — ақшаны алудың ең жиі тәсілі.",
      en: "An employer pays you, not the other way round. An \"access fee\" is the most common way to take your money.",
    },
  },
  {
    id: "urgency",
    weight: 0.9,
    patterns: [
      re("(срочно|только\\s+сегодня|осталось\\s+\\d+\\s+мест|успей|до\\s+конца\\s+дня|прямо\\s+сейчас|быстрее)"),
      re("(жедел|тез\\s+арада|бүгін\\s+ғана|асығыңыз)"),
      re("(urgent|today\\s+only|right\\s+now|last\\s+chance|hurry)"),
    ],
    label: {
      ru: "Торопят",
      kk: "Асықтырады",
      en: "Rushes you",
    },
    why: {
      ru: "Спешка нужна, чтобы вы не успели проверить. Честное предложение подождёт до завтра.",
      kk: "Асықтыру тексеруге уақыт қалдырмау үшін керек. Адал ұсыныс ертеңге дейін күтеді.",
      en: "Pressure is there so you don't check. An honest offer will still be there tomorrow.",
    },
  },
  {
    id: "secrecy",
    weight: 1.8,
    patterns: [
      re("(никому\\s+не\\s+(говори|рассказыв)|не\\s+говори\\s+(\\S+\\s+){0,1}(родител|банку|маме)|удали\\s+переписк|между\\s+нами)"),
      re("(ешкімге\\s+айтпа|ата-анаңа\\s+айтпа)"),
      re("(don'?t\\s+tell\\s+(anyone|your\\s+parents|the\\s+bank)|keep\\s+(it|this)\\s+secret)"),
    ],
    label: {
      ru: "Просят никому не говорить",
      kk: "Ешкімге айтпауды сұрайды",
      en: "Asks you to keep it secret",
    },
    why: {
      ru: "Тайна нужна тому, кто боится проверки. Покажите сообщение взрослому, которому доверяете.",
      kk: "Құпия тексеруден қорқатын адамға керек. Хабарламаны сенетін үлкен адамға көрсет.",
      en: "Only someone afraid of a check needs secrecy. Show the message to an adult you trust.",
    },
  },
  {
    id: "private_card_pay",
    weight: 1.2,
    patterns: [
      re("(переведи|переводи|скинь|отправь|оплати)\\s+(\\S+\\s+){0,5}(на\\s+карт|на\\s+номер|на\\s+каспи|на\\s+kaspi|каспи\\s+голд|kaspi\\s+gold)"),
      re("(картаға|нөмірге)\\s+(\\S+\\s+){0,1}(аудар|жібер)"),
      re("(send|transfer)\\s+(\\S+\\s+){0,3}to\\s+(my|this)\\s+(card|number)"),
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
    patterns: [
      re("(л[её]гк\\p{L}*\\s+(заработ|деньг|доход)|без\\s+опыта|опыт\\s+не\\s+нуж\\p{L}*|пассивн\\p{L}*\\s+доход|от\\s+\\d[\\d\\s]*\\s*(₸|тг|тенге)\\s+в\\s+день|работа\\s+с\\s+телефона)"),
      re("(оңай\\s+(табыс|ақша)|тәжірибесіз)"),
      re("(easy\\s+money|no\\s+experience|passive\\s+income)"),
    ],
    label: {
      ru: "«Лёгкий заработок без опыта»",
      kk: "«Тәжірибесіз оңай табыс»",
      en: "\"Easy money, no experience\"",
    },
    why: {
      ru: "Большие деньги за простое действие означают, что платят не за работу, а за риск, который ляжет на вас.",
      kk: "Қарапайым іс үшін көп ақша — жұмыс үшін емес, саған түсетін тәуекел үшін төлем.",
      en: "Big money for a trivial task means you are paid for a risk that will land on you, not for work.",
    },
  },
  {
    id: "crypto_forex",
    weight: 0.8,
    kind: "pyramid",
    patterns: [
      re("(крипт\\p{L}*|форекс|forex|трейдинг\\p{L}*|арбитраж\\p{L}*|торгов\\p{L}*\\s+бот|usdt|binance|инвест[-\\s]?клуб)"),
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
    patterns: [
      re("(пиши\\s+в\\s+(лс|личк|телеграм|тг|whatsapp|ватсап)|только\\s+в\\s+телеграм|в\\s+директ)"),
      re("(жеке\\s+хатқа\\s+жаз|телеграмға\\s+жаз)"),
      re("(dm\\s+me|message\\s+me\\s+on\\s+(telegram|whatsapp))"),
    ],
    label: {
      ru: "Общение только в мессенджере",
      kk: "Тек мессенджерде сөйлеседі",
      en: "Talks only in a messenger",
    },
    why: {
      ru: "Нет сайта, офиса и договора. Аккаунт удалят за минуту.",
      kk: "Сайт, кеңсе, шарт жоқ. Аккаунтты бір минутта өшіреді.",
      en: "No website, office or contract. The account can vanish in a minute.",
    },
  },
  {
    id: "loan_pressure",
    weight: 1.1,
    kind: "loan",
    patterns: [
      re("(без\\s+проверк\\p{L}*|одобрени\\p{L}*\\s+100|с\\s+(плохой|любой)\\s+кредитн|без\\s+справок|деньги\\s+за\\s+5\\s+минут|займ\\s+без\\s+отказ)"),
      re("(тексерусіз|бас\\s+тартусыз)"),
      re("(no\\s+credit\\s+check|guaranteed\\s+approval)"),
    ],
    label: {
      ru: "«Займ без проверок, одобрим всем»",
      kk: "«Тексерусіз несие, бәріне береміз»",
      en: "\"Loan with no checks, everyone approved\"",
    },
    why: {
      ru: "Без проверки дают тем, кто потом переплачивает. Смотрите не на ежедневный платёж, а на итоговую сумму.",
      kk: "Тексерусіз беретіндер кейін артық төлетеді. Күнделікті төлемге емес, жалпы сомаға қара.",
      en: "No checks means the lender earns on your overpayment. Look at the total, not the daily payment.",
    },
  },
  {
    id: "loan_overpay",
    weight: 0, // computed from the loan rate, see engine.ts
    kind: "loan",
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

  // ── Features that LOWER the risk ─────────────────────────────────────────
  {
    id: "licensed",
    weight: -1.3,
    kind: "honest",
    patterns: [
      re("(kaspi\\s*bank|каспи\\s*банк|halyk|халык|freedom\\s*bank|фридом\\s*банк|jusan|жусан|bcc|банк\\s+центркредит|forte\\s*bank|форте\\s*банк|home\\s*credit|хоум\\s*кредит|otbasy|отбасы|bereke|береке)"),
      re("(лицензи\\p{L}*\\s+(\\S+\\s+){0,2}(аррфр|агентств)|аррфр|ардфм|лицензия\\s+№|license\\s+no)"),
    ],
    label: {
      ru: "Назван лицензированный банк или лицензия",
      kk: "Лицензиялы банк не лицензия аталған",
      en: "Names a licensed bank or licence",
    },
    why: {
      ru: "Лицензиат АРРФР отвечает перед регулятором. Но проверьте, что пишет сам банк, а не человек от его имени.",
      kk: "АРРФР лицензиаты реттеушіге жауап береді. Бірақ жазып тұрған банктің өзі екенін тексер.",
      en: "A licensed institution answers to the regulator. Still check that it is the bank itself writing, not someone using its name.",
    },
  },
  {
    id: "official_installment",
    weight: -1.0,
    kind: "honest",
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
      ru: "Рассрочка 0-0-12 в приложении банка законна. Проверьте только, потянете ли платёж каждый месяц.",
      kk: "Банк қосымшасындағы 0-0-12 бөліп төлеу заңды. Тек ай сайынғы төлемді көтере алатыныңды тексер.",
      en: "A 0-0-12 installment in a bank app is legal. Just check you can afford the monthly payment.",
    },
  },
  {
    id: "deposit_insurance",
    weight: -0.9,
    kind: "honest",
    patterns: [
      re("(кфгд|гарантировани\\p{L}*\\s+депозит|депозиттерге\\s+кепілдік|deposit\\s+insurance)"),
    ],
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
    patterns: [
      re("(договор|гэсв|годов\\p{L}*\\s+эффективн\\p{L}*\\s+ставк|трудов\\p{L}*\\s+договор|оферт)"),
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
    patterns: [
      re("(собеседовани\\p{L}*\\s+(\\S+\\s+){0,2}офис|оформлени\\p{L}*\\s+по\\s+тк|официальн\\p{L}*\\s+трудоустр|hh\\.kz|enbek\\.kz)"),
      re("(ресми\\s+жұмысқа\\s+орналас)"),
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

export const FEATURE_BY_ID: Record<string, Feature> = Object.fromEntries(
  FEATURES.map((f) => [f.id, f]),
);

/** Feature ids the LLM extractor is allowed to return. */
export const LLM_FEATURE_IDS = FEATURES.filter((f) => f.patterns.length > 0 || f.id === "high_return").map((f) => f.id);
