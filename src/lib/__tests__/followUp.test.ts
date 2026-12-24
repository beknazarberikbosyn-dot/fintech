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
