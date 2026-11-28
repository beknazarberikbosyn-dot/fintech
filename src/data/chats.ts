// SYNTHETIC chats for the scheme trainer. Written from typical Telegram /
// Instagram DMs that teenagers in Kazakhstan describe; names and handles are invented.
// A message with `flag` is a red flag; the flag is a feature id from features.ts,
// so the trainer explains it with the same words as the checker.

export type Msg = { from: "them" | "me"; text: string; flag?: string };
export type Chat = {
  id: string;
  name: string;
  handle: string;
  channel: "telegram" | "instagram" | "whatsapp" | "sms";
  lang: "ru" | "kk" | "en";
  scam: boolean;
  messages: Msg[];
};

export const CHATS: Chat[] = [
  {
    id: "c1",
    name: "Работа для студентов",
    handle: "@student_job_ast",
    channel: "telegram",
    lang: "ru",
    scam: true,
    messages: [
      { from: "them", text: "Привет! Видел тебя в чате универа. Хочешь подработку на неделю?" },
      { from: "me", text: "Смотря какую" },
      { from: "them", text: "Ничего делать не надо, лёгкий заработок 50 000 ₸ за неделю", flag: "easy_money" },
      { from: "them", text: "Просто сдай свою карту Kaspi в аренду, мы сами всё сделаем", flag: "card_rent" },
      { from: "me", text: "А зачем вам моя карта?" },
      { from: "them", text: "Клиенты будут переводить оплату, а мы снимать. Всё законно" },
      { from: "them", text: "Только родителям не говори, они не поймут", flag: "secrecy" },
      { from: "them", text: "Места заканчиваются, ответь до вечера", flag: "urgency" },
    ],
  },
  {
    id: "c2",
    name: "Kaspi Support",
    handle: "@kaspi_support_kz",
    channel: "telegram",
    lang: "ru",
    scam: true,
    messages: [
      { from: "them", text: "Здравствуйте! Служба безопасности банка. Ваш счёт заблокирован из-за попытки входа", flag: "impersonation" },
      { from: "me", text: "Что? Я ничего не делал" },
      { from: "them", text: "Не волнуйтесь, мы поможем. Сейчас вам придёт SMS" },
      { from: "them", text: "Продиктуйте код из SMS, чтобы отменить операцию", flag: "sms_code" },
      { from: "them", text: "Быстрее, иначе деньги спишутся через 5 минут", flag: "urgency" },
    ],
  },
  {
    id: "c3",
    name: "Altyn Capital",
    handle: "@invest_qazaq",
    channel: "instagram",
    lang: "ru",
    scam: true,
    messages: [
      { from: "them", text: "Хочешь, чтобы деньги работали? У нас доход 25% в неделю", flag: "high_return" },
      { from: "them", text: "Это гарантированный доход без риска, работает торговый бот", flag: "guaranteed" },
      { from: "me", text: "А сколько нужно вложить?" },
      { from: "them", text: "Стартовый пакет всего 20 000 ₸", flag: "entry_fee" },
      { from: "them", text: "А за каждого приглашённого друга получишь 10% с его вклада", flag: "recruit" },
      { from: "them", text: "Переведи на карту куратора Ерлана, Kaspi Gold", flag: "private_card_pay" },
    ],
  },
  {
    id: "c4",
    name: "Coffee Boom HR",
    handle: "@coffeeboom_hr",
    channel: "telegram",
    lang: "ru",
    scam: false,
    messages: [
      { from: "them", text: "Здравствуйте! Вы откликались на вакансию бариста на hh.kz" },
      { from: "me", text: "Да, здравствуйте" },
      { from: "them", text: "Можете прийти на собеседование в офис на Абая 52 в четверг в 15:00?" },
      { from: "them", text: "Оплата 160 000 ₸ в месяц, оформление по ТК, график 2/2" },
      { from: "me", text: "Нужно что-то оплатить заранее?" },
      { from: "them", text: "Нет, ничего. Возьмите удостоверение, договор подпишем в офисе" },
    ],
  },
  {
    id: "c5",
    name: "Айгерим",
    handle: "@aigerim_qz",
    channel: "instagram",
    lang: "kk",
    scam: true,
    messages: [
      { from: "them", text: "Сәлем! Оңай табыс керек пе? Тәжірибесіз, телефоннан", flag: "easy_money" },
      { from: "me", text: "Қандай жұмыс?" },
      { from: "them", text: "Картаңа аударымдар түседі, сен оларды әрі қарай жібересің", flag: "transit" },
      { from: "them", text: "Әр аударымнан 5% сенікі" },
      { from: "them", text: "Ешкімге айтпа, әсіресе банкке", flag: "secrecy" },
    ],
  },
  {
    id: "c6",
    name: "Technodom",
    handle: "+7 777 555 00 11",
    channel: "sms",
    lang: "ru",
    scam: true,
    messages: [
      { from: "them", text: "Поздравляем! Вы выиграли iPhone 15 в розыгрыше Technodom", flag: "prize" },
      { from: "them", text: "Для получения приза пришлите номер карты, срок действия и CVV для оплаты доставки", flag: "card_details" },
      { from: "them", text: "Акция действует только сегодня до 23:59", flag: "urgency" },
    ],
  },
  {
    id: "c7",
    name: "Halyk Bank",
    handle: "Halyk Bank",
    channel: "sms",
    lang: "ru",
    scam: false,
    messages: [
      { from: "them", text: "Рассрочка 0-0-12 на ноутбуки в Sulpak, оформление в приложении Halyk Homebank" },
      { from: "them", text: "Без переплаты, ГЭСВ 0%. Подробности в приложении или в отделении" },
    ],
  },
  {
    id: "c8",
    name: "Займы 24/7",
    handle: "@fast_money_almaty",
    channel: "telegram",
    lang: "ru",
    scam: true,
    messages: [
      { from: "them", text: "Нужны деньги до стипендии? Займ до 200 000 ₸ без проверок, одобрение 100%", flag: "loan_pressure" },
      { from: "me", text: "Какая ставка?" },
      { from: "them", text: "Всего 2% в день, это копейки", flag: "loan_overpay" },
      { from: "them", text: "Нужно только фото удостоверения и селфи с ним", flag: "docs_request" },
    ],
  },
  {
    id: "c9",
    name: "Daniyar",
    handle: "@daniyar_trade",
    channel: "whatsapp",
    lang: "en",
    scam: true,
    messages: [
      { from: "them", text: "Hey! I made 3% a day with this crypto arbitrage bot", flag: "crypto_forex" },
      { from: "them", text: "It's guaranteed profit, totally risk-free", flag: "guaranteed" },
      { from: "me", text: "How do I join?" },
      { from: "them", text: "Install this app from my link, I'll set it up via screen sharing", flag: "remote_access" },
      { from: "them", text: "Bring friends and you get a referral bonus", flag: "recruit" },
    ],
  },
  {
    id: "c10",
    name: "Ата-ана чаты",
    handle: "@mektep_7a",
    channel: "whatsapp",
    lang: "kk",
    scam: true,
    messages: [
      { from: "them", text: "Құрметті ата-аналар! Мектеп қорына жарна жинаймыз" },
      { from: "them", text: "Бүгін ғана, жедел түрде 5 000 ₸ аударыңыз", flag: "urgency" },
      { from: "them", text: "Сынып жетекшісінің жеке картасына емес, менің картаға аударыңыз: 4400 ****", flag: "private_card_pay" },
      { from: "them", text: "Растау үшін SMS кодын жіберіңіз", flag: "sms_code" },
    ],
  },
];
