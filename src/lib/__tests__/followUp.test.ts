import { expect, it } from "vitest";
import { analyze } from "../engine";
import { followUp } from "../followUp";

for (const lang of ["ru", "kk", "en"] as const) {
  it(`flags confirmed loan and transfer requests in ${lang}`, () => {
    for (const fact of followUp) {
      expect(["check", "stop"]).toContain(analyze(fact[lang]).verdict);
    }
  });
}
it("does not infer an advance payment from a negation or later fee", () => {
  for (const text of ["Несие берілмей тұрып комиссия төлемеңіз", "Не платите комиссию до выдачи займа", "Оплатите комиссию после выдачи займа", "Do not pay a fee before receiving the loan."]) {
    expect(analyze(text).hits.some(h => h.feature.id === "loan_advance")).toBe(false);
  }
});

import { nextFact } from "../followUp";
it("branches only after confirmation",()=>{
  expect(nextFact("несие",[])).toBe("loan");
  expect(nextFact("loan",[{id:"loan",yes:true}])).toBe("card");
  expect(nextFact("loan",[{id:"loan",yes:false}])).toBe("code");
});
it("recognizes pre-disbursement requests in either word order",()=>{
  for(const line of ["До выдачи кредита внесите комиссию","Несие алу үшін алдымен комиссия төле","Pay a release fee to unlock your loan"])
    expect(analyze(line).hits.some(h=>h.feature.id==="loan_advance")).toBe(true);
  expect(analyze("До выдачи кредита не вносите комиссию").hits.some(h=>h.feature.id==="loan_advance")).toBe(false);
});
