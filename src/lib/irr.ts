// Real cost of credit, as one honest number: "this is X% a year".
// An installment "0-0-12" with a hidden markup and a microloan at 2% a day
// are the same kind of thing; IRR puts them on one scale next to the 56% legal cap.

/** Monthly internal rate r with: cash = Σ_{k=1..n} payment / (1+r)^k. */
export function monthlyRate(cash: number, payment: number, n: number): number {
  if (!(cash > 0) || !(payment > 0) || n < 1) return 0;
  if (payment * n <= cash + 1e-9) return 0; // no markup: nothing to find
  const pv = (r: number) => (r === 0 ? payment * n : (payment * (1 - Math.pow(1 + r, -n))) / r);
  let lo = 0;
  let hi = 1; // 100% a month is far above any real offer; grow if needed
  while (pv(hi) > cash && hi < 1e6) hi *= 2;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (pv(mid) > cash) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Effective annual rate of an installment: cash price paid back in `months` equal payments. */
export function installmentAnnualRate(cashPrice: number, months: number, markup: number): number {
  if (!(cashPrice > 0) || months < 1 || markup <= 0) return 0;
  const payment = (cashPrice * (1 + markup)) / months;
  const r = monthlyRate(cashPrice, payment, months);
  return Math.pow(1 + r, 12) - 1;
}

/** Effective annual rate of a one-payment loan (compounded from the term). */
export function loanAnnualRate(principal: number, repay: number, days: number): number {
  if (!(principal > 0) || !(repay > principal) || days < 1) return 0;
  return Math.pow(repay / principal, 365 / days) - 1;
}

export { GESV_CAP } from "./features";

/** Pretty percent: ">10 000%" instead of a number nobody can read. */
export function formatAnnual(x: number): string {
  if (x <= 0) return "0%";
  const pct = x * 100;
  if (pct > 10000) return ">10 000%";
  if (pct >= 100) return `${Math.round(pct).toLocaleString("ru-RU").replace(/\s/g, " ")}%`;
  return `${pct.toFixed(pct < 10 ? 1 : 0).replace(".", ",")}%`;
}
