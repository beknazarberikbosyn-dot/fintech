// "What if I say yes" — a 90-day cash-flow forecast for one wallet.
// Idea from the SynergyX case (predictive cash-gap detection), scaled down from
// a company treasury to a student's card: daily balance, the first day money
// runs out, and stress tests (side job lost, stipend late).

export type OfferKind = "none" | "installment" | "microloan" | "pyramid" | "dropper";

export type BudgetInput = {
  start: number; // balance today, ₸
  stipend: number; // per month
  stipendDay: number; // day of month it arrives (1–28)
  sideWeekly: number; // part-time income per week, paid on Fridays
  rent: number; // per month, paid on day 1
  phone: number; // per month, paid on day 10
  dailySpend: number; // food, transport
  todayDay: number; // today's day of month (1–28)
  todayWeekday: number; // 0 = Monday … 6 = Sunday
};

export type OfferInput =
  | { kind: "none" }
  | { kind: "installment"; price: number; months: number; markup: number } // markup: 0 for 0-0-12
  | { kind: "microloan"; principal: number; dailyRate: number; days: number }
  | { kind: "pyramid"; deposit: number; weeklyPromise: number }
  | { kind: "dropper"; payment: number };

export type Stress = { sideJobLostDays: number; stipendDelayDays: number };

export type DayPoint = { day: number; balance: number; frozen: boolean };

export type Forecast = {
  base: DayPoint[];
  yes: DayPoint[];
  /** Pyramid only: what the offer *promises* (dashed line). */
  promised?: DayPoint[];
  firstGapDay: number | null; // first day the "yes" balance goes below 0
  baseGapDay: number | null;
  minBalance: number;
  overpay: number; // money that leaves and does not come back, ₸
  frozenFrom: number | null; // dropper: card blocked from this day
};

export const DAYS = 90;

export const DEFAULT_BUDGET: BudgetInput = {
  start: 18000,
  stipend: 42000,
  stipendDay: 25,
  sideWeekly: 22000,
  rent: 15000,
  phone: 3000,
  dailySpend: 3200,
  todayDay: 28,
  todayWeekday: 3,
};

function simulate(b: BudgetInput, stress: Stress, extra: (day: number) => number, frozenFrom: number | null): DayPoint[] {
  const pts: DayPoint[] = [];
  let bal = b.start;
  for (let d = 0; d <= DAYS; d++) {
    if (d > 0) {
      const dom = ((b.todayDay - 1 + d) % 30) + 1; // 30-day months: simple and explainable
      const wd = (b.todayWeekday + d) % 7;
      const stipendDom = Math.min(30, b.stipendDay + stress.stipendDelayDays);
      if (dom === stipendDom) bal += b.stipend;
      if (wd === 4 && d > stress.sideJobLostDays) bal += b.sideWeekly;
      if (dom === 1) bal -= b.rent;
      if (dom === 10) bal -= b.phone;
      bal -= b.dailySpend;
      bal += extra(d);
    }
    pts.push({ day: d, balance: Math.round(bal), frozen: frozenFrom !== null && d >= frozenFrom });
  }
  return pts;
}

const firstBelowZero = (pts: DayPoint[]) => pts.find((p) => p.balance < 0 || p.frozen)?.day ?? null;

export function forecast(b: BudgetInput, offer: OfferInput, stress: Stress): Forecast {
  const base = simulate(b, stress, () => 0, null);
  let overpay = 0;
  let frozenFrom: number | null = null;
  let extra: (d: number) => number = () => 0;
  let promised: DayPoint[] | undefined;

  switch (offer.kind) {
    case "installment": {
      const total = offer.price * (1 + offer.markup);
      const monthly = total / offer.months;
      overpay = total - offer.price;
      // The good is bought, so the price itself is spending, not loss; we show
      // only the monthly payments every 30 days starting in 30 days.
      extra = (d) => (d % 30 === 0 && d / 30 <= offer.months ? -monthly : 0);
      break;
    }
    case "microloan": {
      const repay = offer.principal * (1 + offer.dailyRate * offer.days);
      overpay = repay - offer.principal;
      extra = (d) => (d === 1 ? offer.principal : d === offer.days ? -repay : 0);
      break;
    }
    case "pyramid": {
      // Typical pattern: one or two small payouts to build trust, then silence.
      const payout = offer.deposit * offer.weeklyPromise;
      overpay = offer.deposit - payout * 2;
      extra = (d) => (d === 1 ? -offer.deposit : d === 8 || d === 15 ? payout : 0);
      promised = simulate(b, stress, (d) => (d === 1 ? -offer.deposit : d % 7 === 1 && d > 1 ? payout : 0), null);
      break;
    }
    case "dropper": {
      // The payment arrives, then the bank freezes the card after the first
      // suspicious transfers. Frozen days count as "no access to money".
      frozenFrom = 9;
      extra = (d) => (d === 2 ? offer.payment : 0);
      overpay = 0;
      break;
    }
  }

  const yes = simulate(b, stress, extra, frozenFrom);
  const minBalance = Math.min(...yes.map((p) => p.balance));
  return {
    base,
    yes,
    promised,
    firstGapDay: firstBelowZero(yes),
    baseGapDay: firstBelowZero(base),
    minBalance,
    overpay: Math.max(0, Math.round(overpay)),
    frozenFrom,
  };
}

/** Prefill the simulator from an analysed offer. */
export function offerFromAnalysis(kind: string, amount?: number, rate?: { rate: number; period: string; side: string }): OfferInput {
  if (kind === "loan") {
    const daily = rate && rate.side === "cost" ? (rate.period === "day" ? rate.rate : rate.period === "month" ? rate.rate / 30 : rate.rate / 365) : 0.01;
    return { kind: "microloan", principal: amount ?? 100000, dailyRate: daily, days: 30 };
  }
  if (kind === "pyramid") {
    const weekly = rate && rate.side === "return" ? (rate.period === "week" ? rate.rate : rate.period === "day" ? rate.rate * 7 : rate.period === "month" ? rate.rate / 4 : rate.rate / 52) : 0.2;
    return { kind: "pyramid", deposit: amount && amount < 500000 ? amount : 30000, weeklyPromise: weekly };
  }
  if (kind === "dropper") return { kind: "dropper", payment: amount ?? 50000 };
  return { kind: "installment", price: amount && amount > 50000 ? amount * 12 : 360000, months: 12, markup: 0 };
}
