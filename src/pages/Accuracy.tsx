import { useMemo, useState } from "react";
import { useT } from "../i18n";
import { DEV_ALL, type Labeled } from "../data/devset";
import { FINAL_SET } from "../data/finalset";
import aiEval from "../data/ai-eval.json";
import type { Verdict } from "../lib/engine";
import { evaluate, evaluateSet, groupBy, meetsTarget, reportOf, syntheticSet, type Metrics, type SetReport } from "../lib/evaluate";

type SetId = "final" | "dev" | "synthetic";
const ITEMS: Record<SetId, () => Labeled[]> = { final: () => FINAL_SET, dev: () => DEV_ALL, synthetic: () => syntheticSet() };
const STATES: Verdict[] = ["stop", "check", "unknown", "clear"];
/** Written by scripts/eval-ai.ts: verdicts of rules + AI on the final set, in order. */
type AiEval = { date: string; verdicts: { verdict: Verdict; score: number }[] } | null;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const of = (n: number, all: number) => (all ? `${n} / ${all}` : "—");

function GroupTable({ groups, name, caption }: { groups: [string, SetReport][]; name: (k: string) => string; caption: string }) {
  const { t } = useT();
  const x = t.flow.acc;
  return (
    <section>
      <h2 className="h2">{caption}</h2>
      <div className="table-scroll">
        <table className="acc-table compact num">
          <thead>
            <tr>
              <td />
              <th scope="col">{x.caught}</th>
              <th scope="col">{x.unknown}</th>
              <th scope="col">{x.missed}</th>
              <th scope="col">{x.falseAny}</th>
            </tr>
          </thead>
          <tbody>
            {groups.map(([k, r]) => (
              <tr key={k}>
                <th scope="row">{name(k)}</th>
                <td>{of(r.caught, r.scams)}</td>
                <td>{r.scams ? r.notUnderstood : "—"}</td>
                <td className={r.missed ? "bad" : ""}>{r.scams ? r.missed : "—"}</td>
                <td className={r.falseAny ? "bad" : ""}>{of(r.falseAny, r.honest)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TextList({ title, rep, pick }: { title: string; rep: SetReport; pick: (r: SetReport["rows"][number]) => boolean }) {
  const { t } = useT();
  const [all, setAll] = useState(false);
  const rows = rep.rows.filter(pick);
  return (
    <section>
      <h2 className="h2">
        {title} <span className="num muted">· {rows.length}</span>
      </h2>
      {rows.length === 0 ? (
        <p className="muted">{t.acc.none}</p>
      ) : (
        <ul className="miss-list">
          {(all ? rows : rows.slice(0, 5)).map((r, i) => (
            <li key={i}>
              <p className="label num">
                {t.verdict[r.verdict]} · {r.score}/100 · {t.flow.acc.langs[r.item.lang]}, {t.flow.acc.cats[r.item.cat]}
              </p>
              <p lang={r.item.lang === "mix" ? undefined : r.item.lang}>{r.item.text}</p>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 5 && !all && (
        <button type="button" className="btn ghost small" onClick={() => setAll(true)}>
          {t.flow.acc.showAll}
        </button>
      )}
    </section>
  );
}

export function Accuracy() {
  const { t } = useT();
  const x = t.flow.acc;
  const [id, setId] = useState<SetId>("final");
  const reps = useMemo(() => Object.fromEntries((Object.keys(ITEMS) as SetId[]).map((k) => [k, evaluateSet(ITEMS[k]())])) as Record<SetId, SetReport>, []);
  const base = useMemo(() => evaluate(2026, 200), []);
  const rep = reps[id];
  const ai = aiEval as AiEval;
  const withAi = ai && ai.verdicts.length === FINAL_SET.length ? reportOf(FINAL_SET.map((item, i) => ({ item, ...ai.verdicts[i] }))) : null;
  const byLang = groupBy(rep, (r) => r.item.lang);
  const byCat = groupBy(rep, (r) => (r.item.scam ? r.item.cat : undefined));
  const hard = groupBy(rep, (r) => r.item.tag);

  const baselines: [string, Metrics][] = [
    [t.acc.saq, base.saq],
    [t.acc.keywords, base.keywords],
    [t.acc.allFraud, base.allFraud],
  ];

  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{x.title}</h1>
        <p>{x.lead}</p>
      </header>

      <div className="table-scroll">
        <table className="acc-table num">
          <thead>
            <tr>
              <td />
              <th scope="col">{x.size}</th>
              <th scope="col" title={x.caughtNote}>{x.caught}</th>
              <th scope="col" title={x.unknownNote}>{x.unknown}</th>
              <th scope="col" title={x.missedNote}>{x.missed}</th>
              <th scope="col">{x.falseAny}</th>
              <th scope="col">Precision</th>
              <th scope="col">Recall</th>
              <th scope="col">F1</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(ITEMS) as SetId[]).map((k) => {
              const r = reps[k];
              return (
                <tr key={k} className={k === "final" ? "strong" : ""}>
                  <th scope="row">{x.sets[k].name}</th>
                  <td>
                    {r.rows.length}
                    <span className="cell-note">
                      {r.scams} {x.scams}, {r.honest} {x.honest}
                    </span>
                  </td>
                  <td>{r.caught}</td>
                  <td>{r.notUnderstood}</td>
                  <td>{r.missed}</td>
                  <td>{r.falseAny}</td>
                  <td>
                    {pct(r.flag.precision)}
                    <span aria-hidden="true" className="metric-track">
                      <span style={{ transform: `scaleX(${r.flag.precision})` }} />
                    </span>
                  </td>
                  <td>
                    {pct(r.flag.recall)}
                    <span aria-hidden="true" className="metric-track">
                      <span style={{ transform: `scaleX(${r.flag.recall})` }} />
                    </span>
                  </td>
                  <td>
                    {r.flag.f1.toFixed(2)}
                    <span aria-hidden="true" className="metric-track">
                      <span style={{ transform: `scaleX(${r.flag.f1})` }} />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="acc-target">
        {x.target} {meetsTarget(reps.final) ? x.targetYes : x.targetNo}
      </p>

      <div className="chips acc-tabs" role="group" aria-label={x.size}>
        {(Object.keys(ITEMS) as SetId[]).map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={id === k} onClick={() => setId(k)}>
            {x.sets[k].name}
          </button>
        ))}
      </div>
      <p className="muted acc-set-note">{x.sets[id].note}</p>

      <div className="acc-grid">
        <section aria-labelledby="cm-h">
          <h2 id="cm-h" className="h2">
            {x.matrix}
          </h2>
          <div className="table-scroll">
            <table className="cm num">
              <thead>
                <tr>
                  <td className="blank" />
                  {STATES.map((s) => (
                    <th key={s} scope="col">
                      {t.verdict[s]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(["scam", "honest"] as const).map((k) => (
                  <tr key={k}>
                    <th scope="row">{k === "scam" ? t.acc.trueScam : t.acc.trueOk}</th>
                    {STATES.map((s) => {
                      const n = rep.matrix[k][s];
                      const good = k === "scam" ? s === "stop" || s === "check" : s === "clear";
                      const bad = k === "scam" ? s === "clear" : s === "stop" || s === "check";
                      return (
                        <td key={s} className={good ? "good" : bad && n ? "bad" : ""}>
                          {n}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <GroupTable groups={byLang} name={(k) => x.langs[k as keyof typeof x.langs]} caption={x.byLang} />
        <GroupTable groups={byCat} name={(k) => x.cats[k as keyof typeof x.cats]} caption={x.byCat} />
        {hard.length > 0 && <GroupTable groups={hard} name={(k) => x.tags[k as keyof typeof x.tags]} caption={x.hard} />}
        <TextList key={`m${id}`} title={x.missList} rep={rep} pick={(r) => r.item.scam && (r.verdict === "clear" || r.verdict === "unknown")} />
        <TextList key={`f${id}`} title={x.falseList} rep={rep} pick={(r) => !r.item.scam && (r.verdict === "stop" || r.verdict === "check")} />
      </div>

      <section className="acc-extra">
        <h2 className="h2">{x.ai}</h2>
        {withAi ? (
          <div className="table-scroll">
            <table className="acc-table compact num">
              <thead>
                <tr>
                  <td />
                  <th scope="col">{x.caught}</th>
                  <th scope="col">{x.unknown}</th>
                  <th scope="col">{x.missed}</th>
                  <th scope="col">{x.falseAny}</th>
                  <th scope="col">F1</th>
                </tr>
              </thead>
              <tbody>
                {([[x.aiRules, reps.final], [x.aiWith, withAi]] as [string, SetReport][]).map(([n, r]) => (
                  <tr key={n}>
                    <th scope="row">{n}</th>
                    <td>{of(r.caught, r.scams)}</td>
                    <td>{r.notUnderstood}</td>
                    <td>{r.missed}</td>
                    <td>{of(r.falseAny, r.honest)}</td>
                    <td>{r.flag.f1.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{x.aiNone}</p>
        )}
      </section>

      <section className="acc-extra">
        <h2 className="h2">{x.baselines}</h2>
        <p className="muted">{x.baselinesNote}</p>
        <div className="table-scroll">
          <table className="acc-table compact num">
            <thead>
              <tr>
                <td />
                <th scope="col">Precision</th>
                <th scope="col">Recall</th>
                <th scope="col">F1</th>
                <th scope="col">{t.acc.fpr}</th>
              </tr>
            </thead>
            <tbody>
              {baselines.map(([n, m]) => (
                <tr key={n}>
                  <th scope="row">{n}</th>
                  <td>{pct(m.precision)}</td>
                  <td>{pct(m.recall)}</td>
                  <td>{m.f1.toFixed(2)}</td>
                  <td>{pct(m.fpr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
