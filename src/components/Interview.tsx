import { useState } from "react";
import { useT } from "../i18n";
import { facts, nextFact, type Reply } from "../lib/followUp";

export function Interview({text, apply}: {text:string; apply:(items:string[])=>void}) {
  const {lang} = useT();
  const [history,set] = useState<Reply[]>([]);
  const id = nextFact(text,history);
  const items = history.filter(x=>x.yes).map(x=>facts[x.id][lang]);
  return <fieldset className="interview">
    <legend>{{ru:"Уточнить условия",kk:"Шарттарды нақтылау",en:"Clarify the offer"}[lang]}</legend>
    <p>{{ru:"Подтверди только то, что есть в переписке. Пропуск не снижает риск.",kk:"Тек хатта барын раста. Өткізу тәуекелді азайтпайды.",en:"Confirm only details present in the conversation. Skipping does not lower risk."}[lang]}</p>
    {items.length>0 && <ul>{items.map(x=><li key={x}>{x}</li>)}</ul>}
    <p aria-live="polite"><strong>{id ? facts[id][lang] : {ru:"Вопросы закончились",kk:"Сұрақтар аяқталды",en:"End of questions"}[lang]}</strong></p>
    <div className="chips">
      {id && <>
        <button className="btn small" onClick={()=>set([...history,{id,yes:true}])}>{{ru:"Подтверждаю",kk:"Растаймын",en:"Confirm"}[lang]}</button>
        <button className="btn small ghost" onClick={()=>set([...history,{id,yes:false}])}>{{ru:"Нет / не знаю",kk:"Жоқ / білмеймін",en:"No / unsure"}[lang]}</button>
      </>}
      {history.length>0 && <button className="btn small ghost" onClick={()=>set(history.slice(0,-1))}>{{ru:"Назад",kk:"Артқа",en:"Back"}[lang]}</button>}
      {items.length>0 && <button className="btn small" onClick={()=>apply(items)}>{{ru:"Перепроверить локально",kk:"Құрылғыда қайта тексеру",en:"Recheck locally"}[lang]}</button>}
    </div>
  </fieldset>;
}

export function Emergency() {
  const {lang}=useT();
  return <details className="interview">
    <summary>{{ru:"Уже отправил деньги или данные?",kk:"Ақша не дерек жібердің бе?",en:"Already sent money or personal details?"}[lang]}</summary>
    <ol>
      <li>{{ru:"Прекрати контакт. Сразу свяжись с банком через его приложение или номер на карте.",kk:"Байланысты үз. Банкке ресми қосымша немесе картадағы нөмір арқылы дереу хабарлас.",en:"Stop contact. Call the bank now using its app or the number on your card."}[lang]}</li>
      <li>{{ru:"Если ушли деньги, попроси банк остановить перевод и зарегистрировать обращение. Сохрани чек и переписку.",kk:"Ақша жіберсең, аударымды тоқтатуды және өтінішті тіркеуді сұра. Чек пен хаттарды сақта.",en:"For a transfer, ask the bank to stop it and record the incident. Save receipts and messages."}[lang]}</li>
      <li>{{ru:"Если раскрыл код или данные карты, заблокируй карту, заверши чужие сеансы и смени пароль с доверенного устройства.",kk:"Код не карта деректерін берсең, картаны бұғаттап, бөтен сеанстарды жауып, сенімді құрылғыдан құпиясөзді өзгерт.",en:"If credentials were exposed, freeze the card, revoke unfamiliar sessions and change passwords on a trusted device."}[lang]}</li>
    </ol>
    <a className="btn small" href="tel:102">{{ru:"Полиция Казахстана",kk:"Қазақстан полициясы",en:"Police in Kazakhstan"}[lang]} · 102</a>
  </details>;
}
