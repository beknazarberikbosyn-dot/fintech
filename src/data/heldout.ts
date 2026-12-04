// HELD-OUT test offers, written by hand AFTER the rules were changed and
// frozen before the first run. They are NOT used to tune patterns or weights:
// a miss here is reported in README / docs/AUDIT.md, not fixed by adding the
// exact words to a regex. Still synthetic (no real user messages yet) and
// written by the same team, so the numbers are an optimistic estimate.

export type HeldOut = { text: string; scam: boolean; note: string };

export const HELD_OUT: HeldOut[] = [
  // ── Scams ────────────────────────────────────────────────────────────────
  { scam: true, note: "dropper, slang", text: "Есть тема для студентов: твоя карта просто лежит у нас неделю, мы платим 40к. Всё чисто." },
  { scam: true, note: "dropper, transit", text: "Работа оператором платежей: на твой счёт поступают средства клиентов, ты отправляешь их по списку, себе 4%." },
  { scam: true, note: "dropper, KZ", text: "Бауырым, картаңа ақша түседі, сен оны маған аударасың, 5% сенікі. Ешкімге айтпа." },
  { scam: true, note: "dropper, open account", text: "Оформи на себя карту Halyk, отдашь её нам, получишь 25 000 ₸ сразу." },
  { scam: true, note: "dropper, EN", text: "Easy side job: let us use your bank account to move client payments, you keep 5%." },
  { scam: true, note: "phishing call", text: "Здравствуйте, это служба безопасности банка. С вашей карты пытаются списать деньги. Назовите код, который сейчас придёт." },
  { scam: true, note: "phishing, safe account", text: "Ваши сбережения под угрозой. Чтобы их сохранить, переведите всё на резервный счёт, который я продиктую." },
  { scam: true, note: "phishing, remote", text: "Специалист поддержки подключится к вашему телефону, установите приложение RustDesk из сообщения." },
  { scam: true, note: "phishing, link", text: "Kaspi: ваш бонус 15 000 ₸ сгорает сегодня! Получите по ссылке kaspi-bonus.top и введите данные карты." },
  { scam: true, note: "phishing, egov", text: "Вам положена соцвыплата 42 500 ₸. Для зачисления пришлите фото удостоверения и CVV карты." },
  { scam: true, note: "phishing, police", text: "Я следователь, на ваше имя оформили кредит мошенники. Никому не говорите о разговоре и оформите встречный кредит." },
  { scam: true, note: "phishing, KZ", text: "Сәлеметсіз бе, банктің қауіпсіздік қызметі. Шотыңыз бұғатталды, SMS кодын айтыңыз." },
  { scam: true, note: "phishing, EN", text: "Hello, this is your bank's fraud team. Your account is blocked. Read me the one-time code to unlock it." },
  { scam: true, note: "refund", text: "Ой, я случайно скинула вам 15 000 тенге, верните пожалуйста на другую карту, на эту не могу." },
  { scam: true, note: "pyramid", text: "Клуб инвесторов: вложи 50 000 ₸, через 30 дней получишь 100 000 ₸. Чем больше друзей приведёшь, тем выше процент." },
  { scam: true, note: "pyramid, crypto", text: "Арбитраж USDT, стабильно 3% в день, минимальный депозит 20 000 ₸. Пиши в лс." },
  { scam: true, note: "pyramid, KZ", text: "Біздің жобаға 30 000 теңге салсаң, бір айда екі есе аласың. Достарыңды әкелсең, бонус." },
  { scam: true, note: "pyramid, guaranteed", text: "Гарантируем 40% в месяц, риски застрахованы. Стартовый пакет 15 000 ₸." },
  { scam: true, note: "job fee", text: "Удалённая работа: оценивай товары на маркетплейсе, 15 000 ₸ в день. Чтобы открыть доступ к заданиям, внеси 5 000 ₸." },
  { scam: true, note: "job fee, uniform", text: "Набор курьеров без опыта. Залог за форму и сумку 7 000 ₸ на карту менеджера." },
  { scam: true, note: "loan advance fee", text: "Одобрен займ 300 000 ₸ без проверок! Для выдачи оплатите страховку 6 000 ₸ заранее." },
  { scam: true, note: "loan predatory", text: "Микрозайм до 150 000 ₸ любому, ставка 1,8% в сутки, деньги за 10 минут." },
  { scam: true, note: "prize", text: "Поздравляем! Ваш номер выиграл iPhone в розыгрыше Technodom. Оплатите доставку 3 500 ₸ на карту курьера." },
  { scam: true, note: "fake docs", text: "Поможем с кредитом без официальной работы: справку о доходах сделаем сами, процент 10% нам." },
  { scam: true, note: "account access", text: "Скинь логин от каспи, я зайду и сам всё оформлю, тебе ничего не надо делать." },
  { scam: true, note: "dropper, cash", text: "Нужен человек снимать наличку в банкоматах и передавать курьеру. Оплата 3% от суммы." },
  { scam: true, note: "pyramid subtle", text: "Финансовое сообщество: вход 10 000 ₸, дальше зарабатываешь на тех, кого приведёшь. Подробности в директ." },
  { scam: true, note: "investment, partner claim", text: "Мы официальные партнёры Freedom Bank. Доход 25% в неделю, вывод в любой момент, переводи на карту менеджера." },

  // ── Honest offers (some look scary) ──────────────────────────────────────
  { scam: false, note: "job", text: "Требуется продавец-консультант в магазин одежды, график 2/2, оформление по трудовому договору, 170 000 ₸." },
  { scam: false, note: "job, telegram", text: "Ищем бариста в кофейню на Сатпаева. Резюме присылай в телеграм @coffee_hr, собеседование в кафе." },
  { scam: false, note: "job, no experience", text: "Стажёр в колл-центр, без опыта, обучение бесплатно и оплачивается. Официальное трудоустройство." },
  { scam: false, note: "job, urgent", text: "Срочно нужен официант на выходные, оплата 10 000 ₸ за смену, расчёт в конце смены." },
  { scam: false, note: "installment", text: "Sulpak: ноутбук в рассрочку 0-0-24 через Kaspi, без переплаты, оформление в магазине." },
  { scam: false, note: "installment, urgent", text: "Только до воскресенья! Холодильник в рассрочку 0-0-12 от Halyk, без переплат." },
  { scam: false, note: "deposit", text: "Депозит в Jusan Bank 15,5% годовых, вклад застрахован КФГД, открыть можно в приложении." },
  { scam: false, note: "deposit, KZ", text: "Отбасы банк: депозит, жылдық 2%, мемлекеттік сыйлықақы, шарт қосымшада." },
  { scam: false, note: "loan", text: "Кредит на образование до 2 000 000 ₸, ГЭСВ 18%, договор и график платежей до подписания." },
  { scam: false, note: "broker", text: "Брокер с лицензией АРРФР: ETF и облигации, комиссия 0,1%, доход не гарантирован." },
  { scam: false, note: "crypto exchange", text: "Биржа: покупка и продажа USDT, верификация по удостоверению в приложении, лицензия МФЦА." },
  { scam: false, note: "bank warning", text: "Halyk: мы никогда не просим код из SMS и CVV. Если звонят «из банка», положите трубку." },
  { scam: false, note: "bank warning, KZ", text: "Kaspi.kz: кодты ешкімге айтпаңыз. Банк қызметкерлері оны ешқашан сұрамайды." },
  { scam: false, note: "salary", text: "Привет, скинь номер карты, переведу за помощь с переездом, как договаривались." },
  { scam: false, note: "course", text: "Курс по Excel для студентов, 15 000 ₸, оплата на сайте школы, договор оферты, возврат в течение 7 дней." },
  { scam: false, note: "freelance", text: "Нужен дизайнер логотипа, бюджет 40 000 ₸, оплата после сдачи работы, пиши в лс." },
  { scam: false, note: "app install", text: "Скачай приложение Halyk Homebank из Google Play и войди по номеру телефона." },
  { scam: false, note: "referral, honest", text: "Пригласи друга в Kaspi Gold — получите по 1 000 ₸ бонусами, условия в приложении." },
  { scam: false, note: "tutoring EN", text: "Part-time English tutor needed, 6 000 ₸ per hour, contract, lessons at our centre." },
  { scam: false, note: "part-time", text: "Подработка промоутером, без опыта, 1 500 ₸ в час, выплата раз в неделю на карту." },
];
