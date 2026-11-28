import { useMemo, useState } from "react";
import { useT } from "../i18n";
import { evaluate, type Metrics } from "../lib/evaluate";
import { Icon } from "../components/Marks";

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** "Точность (precision)": the English term is hidden on phones to save width. */
function Gloss({ s }: { s: string }) {
  const [main, rest] = s.split(" (");
  return (
    <>
      {main}
      {rest && <span className="gloss"> ({rest}</span>}
    </>
  );
}

export function Accuracy() {
  const { t } = useT();
  const [seed, setSeed] = useState(2026);
  const rep = useMemo(() => evaluate(seed, 200), [seed]);
  // One example per template, so the list shows kinds of mistakes, not repeats.
  const misses = rep.rows
    .filter((r) => r.saq !== r.offer.label.scam)
    .filter((r, i, all) => all.findIndex((x) => x.offer.label.template === r.offer.label.template) === i)
    .slice(0, 5);
  const missCount = rep.rows.filter((r) => r.saq !== r.offer.label.scam).length;

  const rows: { name: string; m: Metrics; strong?: boolean }[] = [
    { name: t.acc.saq, m: rep.saq, strong: true },
    { name: t.acc.keywords, m: rep.keywords },
    { name: t.acc.allFraud, m: rep.allFraud },
  ];

  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{t.acc.title}</h1>
        <p>{t.acc.lead}</p>
      </header>

      <div className="acc-controls">
        <p className="num">
          <strong>{rep.n}</strong> {t.acc.n} · {t.acc.seed} <strong>{seed}</strong>
        </p>
        <button type="button" className="btn ghost small" onClick={() => setSeed(Math.floor(Math.random() * 100000))}>
          <Icon name="refresh" size={18} /> {t.acc.reseed}
        </button>
      </div>

      <div className="table-scroll">
        <table className="acc-table num">
          <thead>
            <tr>
              <th scope="col">{t.acc.model}</th>
              <th scope="col">
                <Gloss s={t.acc.precision} />
              </th>
              <th scope="col">
                <Gloss s={t.acc.recall} />
              </th>
              <th scope="col">{t.acc.f1}</th>
              <th scope="col">{t.acc.fpr}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className={r.strong ? "strong" : ""}>
                <th scope="row">{r.name}</th>
                <td>{pct(r.m.precision)}</td>
                <td>{pct(r.m.recall)}</td>
                <td>
                  <span className="f1-cell">
                    {r.m.f1.toFixed(2)}
                    <span className="f1-dots" aria-hidden="true">
                      {Array.from({ length: 10 }, (_, i) => (
                        <i key={i} className={i < Math.round(r.m.f1 * 10) ? "on" : ""} />
                      ))}
                    </span>
                  </span>
                </td>
                <td>{pct(r.m.fpr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="acc-grid">
        <section aria-labelledby="cm-h">
          <h2 id="cm-h" className="h2">
            {t.acc.confusion}
          </h2>
          <table className="cm num">
            <thead>
              <tr>
                <td className="blank" />
                <th scope="col">{t.acc.predScam}</th>
                <th scope="col">{t.acc.predOk}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{t.acc.trueScam}</th>
                <td className="good">{rep.saq.tp}</td>
                <td className={rep.saq.fn ? "bad" : ""}>{rep.saq.fn}</td>
              </tr>
              <tr>
                <th scope="row">{t.acc.trueOk}</th>
                <td className={rep.saq.fp ? "bad" : ""}>{rep.saq.fp}</td>
                <td className="good">{rep.saq.tn}</td>
              </tr>
            </tbody>
          </table>
          <p className="acc-decoys">
            <span className="label">{t.acc.decoys}</span>
            <strong className="num">
              {rep.decoys.correct}/{rep.decoys.total}
            </strong>
            <span className="muted">{t.acc.decoysNote}</span>
          </p>
        </section>

        <section aria-labelledby="miss-h">
          <h2 id="miss-h" className="h2">
            {t.acc.misses} <span className="num muted">· {missCount}</span>
          </h2>
          {misses.length === 0 ? (
            <p className="muted">{t.acc.none}</p>
          ) : (
            <ul className="miss-list">
              {misses.map((r) => (
                <li key={r.offer.id}>
                  <p className="label num">
                    {r.offer.label.scam ? t.acc.trueScam : t.acc.trueOk} · {t.result.score} {r.score}/100
                  </p>
                  <p lang="ru">{r.offer.text}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="honesty">{t.acc.honesty}</p>
    </div>
  );
}
