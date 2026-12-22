// Meaning before wording: the second layer of local rules.
//
// Patterns in features.ts match phrasings. On the first independent check they
// caught only a third of new schemes, because people say the same thing in a
// thousand ways. This layer looks for CONCEPTS (your account, money coming in,
// passing it on, a reward…) anywhere in a short passage, in any order and
// language, and fires when a combination typical of a scheme is there.
//
// It raises the same features with the same explanations, at a lower
// confidence (CONCEPT_CONFIDENCE), and never lowers the risk.

export const CONCEPT_CONFIDENCE = 0.8;

/** A word that starts with one of the stems. */
const w = (stems: string) => new RegExp(`(^|[^\\p{L}\\p{N}])(${stems})`, "iu");
const r = (s: string) => new RegExp(s, "iu");

const KNOWN_DOMAIN =
  /(^|\.)(kaspi\.kz|halykbank\.kz|homebank\.kz|egov\.kz|gov\.kz|hh\.kz|enbek\.kz|olx\.kz|kolesa\.kz|krisha\.kz|bcc\.kz|jusan\.kz|forte\.kz|freedombank\.kz|post\.kz|kfgd\.kz|google\.com|apple\.com|instagram\.com|youtube\.com|whatsapp\.com|t\.me)$/i;
const DOMAIN = /(?:https?:\/\/)?((?:[a-z0-9-]+\.)+(?:[a-z]{2,}))(?:\/\S*)?/gi;

/** Web addresses that are not on the short list of well-known sites. */
export function unknownDomains(text: string): string[] {
  return [...text.matchAll(DOMAIN)].map((m) => m[1].toLowerCase()).filter((d) => /[a-z]{2}/.test(d) && !KNOWN_DOMAIN.test(d));
}

const C = {
  account: w("карт(?!ин|оф|он|ридж)|дебетов|пластик|сч[ое]т[аеу]?(?!\\p{L})|счет\\p{L}{0,2}(?!\\p{L})|реквизит|шот|каспи|kaspi|account|card(?!igan)"),
  yours: r("(^|[^\\p{L}])(тво|ваш|свою|свой|своей|своем|личн\\p{L}*|у\\s+тебя|your|personal)|(карта|шоты|каспи)(ң|ңыз|ңа|ңды|ңызды|ңызға)"),
  flowIn: w("при[её]м\\p{L}*\\s+(плат|перев|опл)|принима\\p{L}*\\s+(плат|перев|деньг)|пада|упад|поступ|приход|приду|прид[её]т\\s+(деньг|перев)|зачисл|оборот|перевед[её]?т|переведут|түс|түсе|receive|incoming|client\\s+money|comes?\\s+in|келеді"),
  passOn: w("отда(шь|ешь|л|й)|пересыл|перешл|переда(шь|ешь|ть|вать)|снима|сним(ешь|ете)|налич|обнал|поставщик|курьер|по\\s+(нашей\\s+)?команде|шешіп|бересің|өткіз|pass\\s+it|forward|hand\\s+over|to\\s+our\\s+partners"),
  reward: r("(тебе|вам|с\\s+меня|саған|сізге|дам|плачу|плат(им|ят)|оплата|оклад|получ(ишь|ите|аешь)|төлей|аласың|беремін|give\\s+you|weekly|процент)\\s*(\\S+\\s+){0,3}\\p{Sc}?\\d|\\d[\\d\\s]*(к|k|тыс\\p{L}*|мың|₸|тг|тенге|теңге|%)?\\s*(тебе|вам|саған|сразу|кажд|еженедел|в\\s+(день|недел|месяц)|weekly|аптасына|айына)|процент"),
  lend: w("[сз]да(м|ть|ешь)(?!\\p{L})|да(й|шь|ешь|ёшь|йте)(?!\\p{L})|сда(й|ть|м|ешь|йте)(?!\\p{L})|одолж|погоня|попольз|пайдалан|бер(сең|ш|ші|іп|е)|бос\\s+па|керек|lend|borrow|беру|возьму|нуж(на|ны)"),
  duration: r("(\\d+|пар\\p{L}*|несколько|недел\\p{L}*|бір|few)\\s*-?\\s*(дн|день|дня|недел|месяц|күн|апта|ай(?!\\p{L})|days|weeks?)|(на|за)\\s+(недел|время|месяц|день)"),
  codeWord: r("(^|[^\\p{L}])(код\\p{L}{0,3}(?!\\p{L})|кодты|смс|sms|цифр|санд(ы|ар|ы)|otp|пин)|digit|(^|[^a-z])codes?(?![a-z])"),
  ask: w("сообщи|назов|скаж|продикт|пришл|отправь|скинь|укаж|введ|заполн|подтверд|напиш|жаз|айт|жібер|енгіз|толтыр|раста|reply|send|tell|confirm|enter|нуж(ен|ны|но|на)|для\\s+\\p{L}+\\s+нужен"),
  cardData: r("(номер|срок|цифр|данн|дерек|нөмір|форм|details|number|confirm|деректер)[^.!?]{0,40}(карт|card)|(карт|card)[^.!?]{0,40}(номер|срок|цифр|данн|дерек|нөмір|обратн|details)"),
  idData: w("удостовер|паспорт|фото\\s+докум|документ\\p{L}*\\s+для|иин|жсн|эцп|эцқ|құжат|куәлік|passport"),
  authority: w("служб|поддержк|отдел|полици|следовател|прокур|нацбанк|банк|security|support|police|қолдау|қызмет|kaspi|каспи|halyk|халык"),
  threat: w("взлом|заблок|подозрит|вход\\s+с|угроз|под\\s+угроз|оформля(ют|ет)|списа|списыва|мошенн|замечен|зафиксир|күмәнді|бұғатта|at\\s+risk|unusual|suspicious|detected|compromis"),
  hush: r("оставайтесь\\s+на\\s+(линии|связи)|не\\s+говорите\\s+(родств|близк|никому)|ничего\\s+не\\s+говор|ешкімге\\s+айтпа"),
  kin: r("(^|[^\\p{L}])(мам\\p{L}{0,3}|пап(а|уля)|сын(ок|очек)|доч\\p{L}*|бабушк\\p{L}*|апа|әке|көке|бауыр\\p{L}*|дос(ым)?|друг|братан|mom|dad)([^\\p{L}]|$)"),
  trouble: w("авари|сломал|разбил|больниц|в\\s+беде|задержал|сынып|сынды|жоғалт|заблокировали\\s+(сч|карт)|frozen|accident|broke"),
  needMoney: r("(перевед|скин|отправ|сал(ып|шы)|жібер|нужн\\p{L}*|send|одолж|аудар)[^.!?]{0,40}(\\d|деньг|тысяч|ақша|money)|\\d[\\d\\s]*(₸|тенге|теңге|тысяч|мың|к)?[^.!?]{0,20}(перевед|скин|салып|жібер|аудар|следовател)"),
  payIn: w("залог|сбор|взнос|предоплат|задат|пополн|выкуп|оплат(ить|ите|и)(?!\\p{L})|внес|заплат|вход\\s+(от\\s+)?\\p{Sc}?\\d|алдын\\s+ала|төлен|төлемін|төлейсің|төлейсіз|төлеңіз|starter\\s+kit|(send|pay|buy)\\s|deposit|отправьте\\s+\\d|переведите|аударыңыз|жіберіңіз|моя\\s+услуга|оплата\\s+до"),
  amount: r("\\p{Sc}?\\d[\\d\\s]*(к|k|тыс\\p{L}*|мың|₸|тг|тенге|теңге|долл\\p{L}*|dollars?|tenge)(?!\\p{L})"),
  job: w("работ|подработ|требуется|вакан|упаков|менеджер|куратор|жұмыс|жинау|packing|work|job|hired"),
  abroad: w("границ|виз[аыу]|билет|шетел|visa|корея|польш"),
  putIn: w("влож|вклад|влаж|вкладыв|инвест|invest|сал(саң|асың|сан|ған|ыңыз)|дар(ишь|ите|им)|gift|ставк\\p{L}*\\s+на|скидыва|купи|капитал|пул|вход|депозит|contract|контракт|minimum|минимальн|от\\s+\\d|бот(?!\\p{L}*и)|bot|трейд|майнинг|крипт|platform|платформ|регистрац|join|give\\s+\\p{Sc}?\\d"),
  mult: r("вдвое|втрое|удва|удво|утро|двойн|(х|x)\\s?\\d+|\\d+\\s?(х|x)(?!\\p{L})|в\\s+(два|три|\\d+)\\s*раз|(екі|үш|төрт|бес|он)\\s+есе|еселен|doubl|tripl|(вдвое|втрое|раз\\p{L}*)\\s+больше"),
  dailyGain: r("\\d[\\d\\s.,]*%[^.!?]{0,25}(в|за|каждый|каждую)\\s*(день|недел|сутки|час|прошл)|(күніне|апта\\s+сайын|күн\\s+сайын|аптасына)[^.!?]{0,20}\\d[\\d\\s.,]*%|(плюс|\\+)\\s*\\d+\\s*%|(получай|получаешь|капает)[^.!?]{0,25}(каждый\\s+день|ежедневно)|пассивн|пока\\s+спишь|never\\s+lose|проход\\p{L}*\\s+\\d+|договорн\\p{L}*\\s+матч|риск\\p{L}*\\s+беру|айына\\s+\\d+[^.!?]{0,12}(пассив|табыс)"),
  recruit: r("под\\s+тобой|своей\\s+структур|свою\\s+структур|со\\s+структур|соберется\\s+\\p{L}+\\s+(человек|люд)|team\\s+is\\s+complete|(адам|дос)\\p{L}*\\s+(\\S+\\s+)?(әкел|шақыр)|очеред[^.!?]{0,40}получ|(привед|приглас)\\p{L}*\\s+(\\S+\\s+)?(друз|друг|люд|человек)"),
  loan: w("займ|заем|кредит|рассрочк|несие|loan|деньги\\s+под"),
  ownMoney: r("за\\s+сво[ий]\\p{L}*\\s+(деньг|счет|средств)|сво[ий]\\p{L}*\\s+(деньг|средств)\\p{L}*[^.!?]{0,40}(верн|возмест)|өз\\s+ақшаң"),
  approved: w("одобрен|мақұлдан|approved"),
  noCheck: r("без\\s+(документ|справ|провер|звонк|отказ)|плох\\p{L}*\\s+(кредитн\\p{L}*\\s+)?истори|отказ(ал|ыва)|құжатсыз|бас\\s+тарт|without\\s+(documents|check)|под\\s+расписк|залог\\s+(телефон|удостовер)"),
  onYou: r("на\\s+(себя|сво\\p{L}+\\s+имя|тво\\p{L}+\\s+имя|тебя|студент\\p{L}*)|өз\\s+атың|атыңа|in\\s+your\\s+name"),
  handOver: r("отда(шь|ешь|й|ете)|переда(шь|ешь|й)|өткіз|бізге\\s+бер|маған\\s+бер|плат(ить|ишь)?\\s+буду|буду\\s+(сам\\s+)?плат"),
  cash: r("(снимите|сними|withdraw|шешіп)[^.!?]{0,40}|(передайте|hand|передай)[^.!?]{0,20}(сотрудник|офицер|officer|курьер)|арнайы\\s+шот|қауіпсіз\\s+шот"),
  install: r("(поставь|установи|скачай|орнат|install)\\p{L}*[^.!?]{0,40}(программ|приложени|ссылк|қосымша|app)[^.!?]{0,60}(подключ|помог|зайд|connect|қосыл)"),
  winPrize: w("выигр|розыгр|приз(?!ы?в)|ұт(тыңыз|ып)|жүлде|won(?!der)|субсиди|компенсац|одобрена\\s+(выплат|субсид)|жәрдемақы"),
  parcel: w("посылк|доставк|склад|parcel|delivery|customs|таможен|объявлени"),
  login: w("вход|войд|голосу|заполн|подтверд|получить|оплат|confirm|log\\s*in|pay|vote|енгіз|өт(іп|іңіз)"),
} as const;
type Concept = keyof typeof C;

/** "Don't transfer money to strangers": the sentence teaches, it does not ask. */
const WARNING =
  /(^|[^\p{L}])(не|никогда\s+не|никому\s+не)\s+(перевод|сообщ|давай|переда|называ|отправ|устанавл|сдава|прос|спрашива|вводи|плати|верь|открыв)|(ешқашан|ешкімге|адамдарға)[^.!?]{0,60}(пеңіз|паңыз|беңіз|баңыз|меңіз|маңыз|майды|мейді)|(^|[^a-z])(never|don'?t|do\s+not)\s+(give|share|send|tell|transfer|install)|бермеңіз|сұрамайды|предупрежда/iu;

type Rule = { feature: string; all: Concept[]; any?: Concept[]; none?: Concept[]; /** Extra weight factor on top of CONCEPT_CONFIDENCE. */ k?: number };

const RULES: Rule[] = [
  { feature: "transit", all: ["account", "flowIn", "passOn"] },
  { feature: "transit", all: ["account", "yours", "flowIn", "reward"], none: ["loan", "winPrize", "authority"] },
  { feature: "card_rent", all: ["account", "lend", "reward"], none: ["codeWord", "loan", "job", "winPrize", "needMoney"] },
  { feature: "card_rent", all: ["account", "lend", "duration"], none: ["loan", "winPrize", "payIn"] },
  { feature: "account_access", all: ["onYou", "handOver"], any: ["account", "idData"] },
  { feature: "account_access", all: ["onYou", "idData", "amount"], none: ["winPrize"] },
  { feature: "sms_code", all: ["codeWord", "ask"], none: ["parcel"] },
  { feature: "card_details", all: ["cardData", "ask"], any: ["authority", "winPrize", "threat", "parcel", "login"] },
  { feature: "impersonation", all: ["authority", "threat"] },
  { feature: "impersonation", all: ["authority", "hush"] },
  { feature: "docs_request", all: ["idData", "ask"], none: ["job"] },
  { feature: "remote_access", all: ["install"] },
  { feature: "safe_account", all: ["cash", "authority"] },
  { feature: "refund_trick", all: ["trouble", "needMoney"] },
  { feature: "prize", all: ["winPrize"], any: ["ask", "payIn", "cardData", "idData"] },
  { feature: "high_return", all: ["putIn"], any: ["mult", "dailyGain"] },
  { feature: "high_return", all: ["mult", "amount"], none: ["loan"] },
  { feature: "high_return", all: ["mult", "duration"], none: ["loan"] },
  { feature: "recruit", all: ["recruit"] },
  { feature: "entry_fee", all: ["job", "payIn", "amount"] },
  { feature: "entry_fee", all: ["abroad", "payIn", "amount"] },
  { feature: "entry_fee", all: ["loan", "payIn", "amount"], any: ["noCheck", "winPrize", "approved"] },
  { feature: "entry_fee", all: ["job", "ownMoney"] },
  { feature: "entry_fee", all: ["loan", "payIn", "amount", "passOn"] },
  { feature: "loan_pressure", all: ["loan", "noCheck"] },
  { feature: "fake_docs", all: ["loan", "onYou", "handOver"] },
];

const MAX_WINDOW = 4; // sentences

export type ConceptHit = { feature: string; quote: string; k: number };

/** `norm` comes from normalizeForMatch: same length as `text`, so quotes are cut from the original. */
export function conceptHits(norm: string, text: string): ConceptHit[] {
  const sentences: { a: number; b: number }[] = [];
  let a = 0;
  // A dot inside a web address or a number does not end a sentence.
  for (const m of norm.matchAll(/[!?\n]+|\.(?=\s|$)/g)) {
    sentences.push({ a, b: (m.index ?? 0) + m[0].length });
    a = (m.index ?? 0) + m[0].length;
  }
  if (a < norm.length) sentences.push({ a, b: norm.length });
  const live = sentences.filter((s) => norm.slice(s.a, s.b).trim() && !WARNING.test(norm.slice(s.a, s.b)));

  const out = new Map<string, ConceptHit>();
  for (let i = 0; i < Math.max(1, live.length - MAX_WINDOW + 1); i++) {
    const part = live.slice(i, i + MAX_WINDOW);
    if (!part.length) break;
    const body = part.map((s) => norm.slice(s.a, s.b)).join(" ");
    const cache = new Map<Concept, boolean>();
    const has = (c: Concept) => {
      if (!cache.has(c)) cache.set(c, C[c].test(body));
      return cache.get(c)!;
    };
    for (const rule of RULES) {
      if (out.has(rule.feature)) continue;
      if (!rule.all.every(has) || (rule.any && !rule.any.some(has)) || rule.none?.some(has)) continue;
      // The quote: the sentence that carries most of the combination.
      const wanted = [...rule.all, ...(rule.any ?? [])];
      const best = part.map((s) => ({ s, n: wanted.filter((c) => C[c].test(norm.slice(s.a, s.b))).length })).sort((x, y) => y.n - x.n)[0].s;
      out.set(rule.feature, { feature: rule.feature, quote: clip(text.slice(best.a, best.b)), k: rule.k ?? 1 });
    }
  }
  const strange = unknownDomains(live.map((s) => text.slice(s.a, s.b)).join(" "));
  if (strange.length && C.login.test(norm)) out.set("phishing_link", { feature: "phishing_link", quote: strange[0], k: 1.1 });
  return [...out.values()];
}

function clip(s: string): string {
  const t = s.trim().replace(/[.!?\s]+$/, "");
  return t.length > 110 ? t.slice(0, 107).replace(/\s+\S*$/, "") + "…" : t;
}

/** Something of the reader's is touched: money, account, data, a link, or a promise of gain. */
export function touchesYou(whole: string, text: string): string | null {
  // Sentences that warn do not ask for anything.
  const norm = whole.split(/[!?\n]+|\.(?=\s|$)/).filter((x) => !WARNING.test(x)).join(". ");
  if (unknownDomains(text).length) return unknownDomains(text)[0];
  for (const c of ["codeWord", "recruit", "payIn", "needMoney", "idData", "hush", "winPrize", "noCheck", "mult", "dailyGain", "trouble", "putIn"] as Concept[]) {
    const m = norm.match(C[c]);
    if (m) return m[0].replace(/^[^\p{L}\p{N}]+/u, "").trim();
  }
  if (C.account.test(norm) && (C.yours.test(norm) || C.lend.test(norm))) return norm.match(C.account)![0].replace(/^[^\p{L}]+/u, "");
  return null;
}

/** Every concept present in the text (input of the text model). */
export function conceptFlags(norm: string): string[] {
  const body = norm.split(/[!?\n]+|\.(?=\s|$)/).filter((x) => !WARNING.test(x)).join(". ");
  const flags = (Object.keys(C) as Concept[]).filter((c) => C[c].test(body)) as string[];
  if (body.length < norm.trim().length - 12) flags.push("warning");
  if (unknownDomains(body).length) flags.push("domain");
  return flags;
}
