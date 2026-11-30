import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useT } from "../i18n";
import {
  DAYS,
  DEFAULT_BUDGET,
  forecast,
  offerFromAnalysis,
  type BudgetInput,
  type DayPoint,
  type Forecast,
  type OfferInput,
  type OfferKind,
} from "../lib/budget";
import { load, save } from "../lib/store";
import { formatAnnual, GESV_CAP, installmentAnnualRate, loanAnnualRate } from "../lib/irr";

const tenge = (n: number) => `${Math.round(n).toLocaleString("ru-RU").replace(/\s/g, "\u00a0")}\u00a0₸`;

function initialOffer(q: URLSearchParams): OfferInput {
  const kind = q.get("kind");
  if (!kind) return { kind: "microloan", principal: 100000, dailyRate: 0.01, days: 30 };
  const amount = q.get("amount") ? Number(q.get("amount")) : undefined;
  const rate = q.get("rate")
    ? { rate: Number(q.get("rate")), period: q.get("period") ?? "year", side: q.get("side") ?? "return" }
    : undefined;
  return offerFromAnalysis(kind, amount, rate);
}

export function Simulate() {
  const { t } = useT();
  const [q] = useSearchParams();
  const [b, setB] = useState<BudgetInput>(() => load("budget", DEFAULT_BUDGET));
  const [offer, setOffer] = useState<OfferInput>(() => initialOffer(q));
  const [lostJob, setLostJob] = useState(false);
  const [late, setLate] = useState(false);

  const f = useMemo(
    () => forecast(b, offer, { sideJobLostDays: lostJob ? 30 : 0, stipendDelayDays: late ? 7 : 0 }),
    [b, offer, lostJob, late],
  );

  const setBudget = (k: keyof BudgetInput, v: number) => {
    const next = { ...b, [k]: Number.isFinite(v) ? v : 0 };
    setB(next);
    save("budget", next);
  };

  const switchKind = (k: OfferKind) => {
    const presets: Record<OfferKind, OfferInput> = {
      none: { kind: "none" },
      installment: { kind: "installment", price: 300000, months: 12, markup: 0 },
      microloan: { kind: "microloan", principal: 100000, dailyRate: 0.01, days: 30 },
      pyramid: { kind: "pyramid", deposit: 30000, weeklyPromise: 0.25 },
      dropper: { kind: "dropper", payment: 50000 },
    };
    setOffer(presets[k]);
  };

  const num = (label: string, value: number, on: (v: number) => void, step = 1000, id?: string) => (
    <div className="field">
      <label className="label" htmlFor={id ?? label}>
        {label}
      </label>
      <input id={id ?? label} type="number" inputMode="numeric" step={step} min={0} value={value} onChange={(e) => on(parseFloat(e.target.value))} />
    </div>
  );

  // Real annual rate: installment markup or microloan, on one scale.
  const realRate =
    offer.kind === "installment"
      ? installmentAnnualRate(offer.price, offer.months, offer.markup)
      : offer.kind === "microloan"
        ? loanAnnualRate(offer.principal, offer.principal * (1 + offer.dailyRate * offer.days), offer.days)
        : null;

  const verdictTone = f.firstGapDay !== null ? "stop" : f.minBalance < b.dailySpend * 3 ? "check" : "safe";

  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{t.sim.title}</h1>
        <p>{t.sim.lead}</p>
      </header>

      <div className="sim-grid">
        <section className={`sim-out v-${verdictTone}`} aria-live="polite">
          <p className="sim-headline">
            {f.frozenFrom !== null ? (
              <Templ s={t.sim.frozen} n={f.frozenFrom} />
            ) : f.firstGapDay !== null ? (
              <Templ s={t.sim.gapDay} n={f.firstGapDay} />
            ) : (
              t.sim.noGap
            )}
          </p>
          {f.frozenFrom !== null && <p className="muted sim-note">{t.sim.frozenNote}</p>}
          {realRate !== null && (
            <p className={"irr " + (realRate > GESV_CAP && offer.kind === "microloan" ? "v-stop" : "")}>
              <span className="label">{t.sim.irr}</span>
              <strong className="num">
                {formatAnnual(realRate)} {realRate > 0 ? t.sim.irrYear : ""}
              </strong>
              <span className="muted">
                {realRate === 0
                  ? t.sim.irrZero
                  : offer.kind === "microloan"
                    ? realRate > GESV_CAP
                      ? t.sim.irrOver
                      : t.sim.irrOk
                    : ""}
              </span>
            </p>
          )}
          <dl className="sim-stats">
            <div>
              <dt className="label">{t.sim.min}</dt>
              <dd className="num">{tenge(f.minBalance)}</dd>
            </div>
            <div>
              <dt className="label">{t.sim.lost}</dt>
              <dd className="num">{tenge(f.overpay)}</dd>
            </div>
          </dl>
          <Chart f={f} />
          <ul className="legend label">
            <li>
              <span className="lg lg-yes" aria-hidden="true" /> {t.sim.withOffer}
            </li>
            <li>
              <span className="lg lg-base" aria-hidden="true" /> {t.sim.without}
            </li>
            {f.promised && (
              <li>
                <span className="lg lg-promised" aria-hidden="true" /> {t.sim.promised}
              </li>
            )}
            <li>
              <span className="lg lg-red" aria-hidden="true" /> {t.sim.legend}
            </li>
          </ul>
          <p className="label sim-model">{t.sim.synthetic}</p>
        </section>

        <section className="sim-in" aria-label={t.sim.offer}>
          <h2 className="h2">{t.sim.offer}</h2>
          <div className="chips" role="group" aria-label={t.sim.offer}>
            {(["installment", "microloan", "pyramid", "dropper", "none"] as OfferKind[]).map((k) => (
              <button key={k} type="button" className="chip" aria-pressed={offer.kind === k} onClick={() => switchKind(k)}>
                {t.sim.kinds[k]}
              </button>
            ))}
          </div>
          <div className="form-grid">
            {offer.kind === "installment" && (
              <>
                {num(t.sim.price, offer.price, (v) => setOffer({ ...offer, price: v }), 10000)}
                {num(t.sim.months, offer.months, (v) => setOffer({ ...offer, months: Math.max(1, v) }), 1)}
                {num(t.sim.markup + ", %", Math.round(offer.markup * 100), (v) => setOffer({ ...offer, markup: v / 100 }), 1)}
              </>
            )}
            {offer.kind === "microloan" && (
              <>
                {num(t.sim.principal, offer.principal, (v) => setOffer({ ...offer, principal: v }), 10000)}
                {num(t.sim.dailyRate, Math.round(offer.dailyRate * 1000) / 10, (v) => setOffer({ ...offer, dailyRate: v / 100 }), 0.1)}
                {num(t.sim.days, offer.days, (v) => setOffer({ ...offer, days: Math.min(DAYS, Math.max(1, v)) }), 1)}
              </>
            )}
            {offer.kind === "pyramid" && (
              <>
                {num(t.sim.deposit, offer.deposit, (v) => setOffer({ ...offer, deposit: v }), 5000)}
                {num(t.sim.weekly, Math.round(offer.weeklyPromise * 100), (v) => setOffer({ ...offer, weeklyPromise: v / 100 }), 1)}
              </>
            )}
            {offer.kind === "dropper" && num(t.sim.payment, offer.payment, (v) => setOffer({ ...offer, payment: v }), 5000)}
          </div>

          <h2 className="h2 sim-sub">{t.sim.stress}</h2>
          <label className="toggle">
            <input type="checkbox" checked={lostJob} onChange={(e) => setLostJob(e.target.checked)} />
            {t.sim.lostJob}
          </label>
          <label className="toggle">
            <input type="checkbox" checked={late} onChange={(e) => setLate(e.target.checked)} />
            {t.sim.lateStipend}
          </label>

          <h2 className="h2 sim-sub">{t.sim.you}</h2>
          <div className="form-grid">
            {num(t.sim.start, b.start, (v) => setBudget("start", v), 1000, "b-start")}
            {num(t.sim.stipend, b.stipend, (v) => setBudget("stipend", v), 1000, "b-stip")}
            {num(t.sim.stipendDay, b.stipendDay, (v) => setBudget("stipendDay", Math.min(28, Math.max(1, v))), 1, "b-sday")}
            {num(t.sim.side, b.sideWeekly, (v) => setBudget("sideWeekly", v), 1000, "b-side")}
            {num(t.sim.rent, b.rent, (v) => setBudget("rent", v), 1000, "b-rent")}
            {num(t.sim.phone, b.phone, (v) => setBudget("phone", v), 500, "b-phone")}
            {num(t.sim.daily, b.dailySpend, (v) => setBudget("dailySpend", v), 100, "b-daily")}
          </div>
        </section>
      </div>
    </div>
  );
}

/** "Денег не хватит на {n}-й день" with the number struck in the verdict colour. */
function Templ({ s, n }: { s: string; n: number }) {
  const [a, b] = s.split("{n}");
  return (
    <>
      {a}
      <strong className="num">{n}</strong>
      {b}
    </>
  );
}

/** Chart drawn at its real pixel width, so labels stay 12px on a phone. */
function Chart({ f }: { f: Forecast }) {
  const { t } = useT();
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 500 ? 240 : 300;
  const padL = 64;
  const short = (n: number) => (n === 0 ? "0" : `${Math.round(n / 1000)} ${t.sim.thousand}`);
  const padR = 12;
  const padT = 16;
  const padB = 34;
  const all = [...f.yes, ...f.base, ...(f.promised ?? [])].map((p) => p.balance);
  const maxV = Math.max(10000, ...all);
  const minV = Math.min(-10000, ...all);
  const x = (d: number) => padL + (d / DAYS) * (W - padL - padR);
  const y = (v: number) => padT + ((maxV - v) / (maxV - minV)) * (H - padT - padB);
  const path = (pts: DayPoint[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.day).toFixed(1)},${y(p.balance).toFixed(1)}`).join("");
  const ticks = [maxV, maxV / 2, 0, minV].filter((v, i, a) => a.indexOf(v) === i);
  const gap = f.frozenFrom ?? f.firstGapDay;

  return (
    <div ref={box} className="chart-box">
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="chart" role="img" aria-label={`${t.sim.title}`}>
      <defs>
        <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--stop)" strokeOpacity="0.2" strokeWidth="1.5" />
        </pattern>
      </defs>
      <rect x={padL} y={y(0)} width={W - padL - padR} height={Math.max(0, H - padB - y(0))} fill="url(#hatch)" />
      {ticks.map((v) => (
        <g key={v}>
          <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke="var(--mark-a12)" strokeDasharray={v === 0 ? undefined : "1 6"} strokeLinecap="round" />
          <text x={padL - 8} y={y(v) + 4} textAnchor="end" className="axis num">
            {short(v)}
          </text>
        </g>
      ))}
      {[0, 30, 60, 90].map((d) => (
        <text key={d} x={x(d)} y={H - 10} textAnchor={d === 0 ? "start" : d === 90 ? "end" : "middle"} className="axis num">
          {d === 0 ? t.sim.today : `${d}`}
        </text>
      ))}
      <path d={path(f.base)} fill="none" stroke="var(--mark-3)" strokeWidth="1.5" />
      {f.promised && <path d={path(f.promised)} fill="none" stroke="var(--check)" strokeWidth="1.5" strokeDasharray="5 5" />}
      {f.yes.map((p) => (
        <circle
          key={p.day}
          cx={x(p.day)}
          cy={y(p.balance)}
          r={p.frozen ? 2.2 : 2.6}
          fill={p.frozen ? "none" : p.balance < 0 ? "var(--stop)" : "var(--mark)"}
          stroke={p.frozen ? "var(--stop)" : "none"}
          strokeWidth={1.2}
        />
      ))}
      {gap !== null && (
        <g>
          <line x1={x(gap)} x2={x(gap)} y1={padT} y2={H - padB} stroke="var(--stop)" strokeWidth="2" strokeDasharray="0.1 5" strokeLinecap="round" />
          <text x={Math.min(x(gap) + 6, W - 70)} y={padT + 12} className="axis gap-label num">
            {t.sim.day.replace("{n}", String(gap))}
          </text>
        </g>
      )}
    </svg>
    </div>
  );
}
