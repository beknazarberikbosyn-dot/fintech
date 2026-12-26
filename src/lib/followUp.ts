export const followUp = [
  {
    ru: "Требование: оплатите комиссию до выдачи займа.",
    kk: "Несие берілмей тұрып комиссия төлеуімді сұрайды.",
    en: "They ask me to pay a fee before receiving the loan.",
  },
  {
    ru: "Просят принимать деньги на свой счёт и переводить дальше.",
    kk: "Ақшаны қабылдап, әрі қарай аударуды сұрайды.",
    en: "They ask me to receive money and forward it.",
  },
];

export const facts = {
  loan: followUp[0],
  transfer: followUp[1],
  code: {ru:"Просят сообщить код из SMS.",kk:"SMS кодын айтуды сұрайды.",en:"They ask for my SMS code."},
  job: {ru:"Требуют предоплату за трудоустройство.",kk:"Жұмысқа тұру үшін алдын ала төлем талап етеді.",en:"They require an upfront fee for a job."},
  profit: {ru:"Обещают гарантированный доход без риска.",kk:"Тәуекелсіз кепілді табыс уәде етеді.",en:"They promise guaranteed returns without risk."},
  card: {ru:"Просят перевести деньги на карту частного лица.",kk:"Жеке картаға аударуды сұрайды.",en:"They ask me to transfer money to his card."},
};
export type Fact = keyof typeof facts;
export type Reply = {id:Fact; yes:boolean};

export function nextFact(text:string, history:Reply[]): Fact | undefined {
  const pending = (id:Fact) => !history.some(r=>r.id===id);
  if (pending("card") && history.some(r=>r.yes && ["loan","job","profit"].includes(r.id))) return "card";
  const order: Fact[] = /кредит|за[её]м|займ|несие|қарыз|loan/i.test(text) ? ["loan","code","transfer"]
    : /вакан|работ|жұмыс|job|salary/i.test(text) ? ["job","transfer","code"]
    : /инвест|прибыл|табыс|profit|invest/i.test(text) ? ["profit","transfer","code"]
    : ["code","transfer","loan","job","profit"];
  return order.find(pending);
}
