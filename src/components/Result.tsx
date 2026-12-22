import { Link } from "react-router-dom";
import { useT } from "../i18n";
import { DEPOSIT_RATE } from "../lib/features";
import { dotGroups, type Analysis } from "../lib/engine";
import { DotBar, GROUP_OPACITY, Icon, VerdictGlyph } from "./Marks";

export function simulateHref(a: Analysis): string {
  const q = new URLSearchParams({ kind: a.kind });
  if (a.amount) q.set("amount", String(Math.round(a.amount)));
  if (a.rate) {
    q.set("rate", String(a.rate.rate));
    q.set("period", a.rate.period);
    q.set("side", a.rate.side);
  }
  return `/simulate?${q.toString()}`;
}

/** 1 точка, 2 точки, 5 точек. */
function ruDots(n: number) {
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return "точка";
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return "точки";
  return "точек";
}

const fmtPct = (x: number) => `${Math.round(x * 100).toLocaleString("ru-RU")}%`;

/** One thing the user gave us and what happened to it. */
export type SourceState = { kind: "typed" | "shot"; status: string; ok: boolean };

/** How much was understood, apart from the risk itself. */
function Confidence({ a, sources }: { a: Analysis; sources: SourceState[] }) {
  const { t } = useT();
  const c = t.flow.conf;
  const u = a.understanding;
  const signals = a.hits.filter((h) => h.contribution > 0 && h.feature.category !== "interaction").length;
  const words = (xs: typeof u.raises) => xs.map((n) => t.flow.notes[n]).join("; ");
  return (
    <section className="confidence" aria-labelledby="conf-h">
      <div>
        <h2 id="conf-h" className="h2">
          {c.title}: {c.level[u.level]}
        </h2>
        <p>
          {c.line.replace("{s}", String(a.score)).replace("{c}", c.level[u.level])} {signals ? c.found.replace("{n}", String(signals)) : c.foundNone}
        </p>
        <p className="label index-note">{c.explain}</p>
        {a.floored && <p className="label index-note">{c.floored}</p>}
      </div>
      <dl className="conf-notes">
        {u.raises.length > 0 && (
          <div>
            <dt className="label">{c.up}</dt>
            <dd>{words(u.raises)}</dd>
          </div>
        )}
        {u.lowers.length > 0 && (
          <div>
            <dt className="label">{c.down}</dt>
            <dd>{words(u.lowers)}</dd>
          </div>
        )}
        <div>
          <dt className="label">{t.flow.sources.title}</dt>
          <dd>
            <ul className="source-list">
              {sources.map((s) => (
                <li key={s.kind} className={s.ok ? "" : "miss"}>
                  {t.flow.sources[s.kind]}: {s.status}
                </li>
              ))}
            </ul>
            {sources.filter((s) => s.ok).length === 2 && <p className="label">{t.flow.sources.both}</p>}
          </dd>
        </div>
      </dl>
    </section>
  );
}

/** Everything below the verdict: confidence, reasons, facts, actions, where to report. */
export function ResultDetails({
  a,
  ai,
  sources,
  done,
  onDone,
}: {
  a: Analysis;
  ai: { claimed: number; kept: number; passes: 0 | 1 | 2 } | null;
  sources: SourceState[];
  done: Set<number>;
  onDone: (i: number) => void;
}) {
  const { t, lang } = useT();
  const todo = a.verdict === "unknown" ? t.flow.todoUnknown : t.todo[a.kind];
  const showSim = a.kind !== "phishing" && a.verdict !== "unknown";
  const groups = dotGroups(a);

  return (
    <>
    <Confidence a={a} sources={sources} />
    <div className={`details v-${a.verdict}`}>
      <section aria-labelledby="why-h" className="why">
        <div className="why-head">
          <h2 id="why-h" className="h2">
            {t.result.why}
          </h2>
          <p className="label">{t.result.whyHint}</p>
        </div>
        <p className="label index-note">{t.result.indexNote}</p>
        {a.reasons.length === 0 ? (
          <>
            <p className="muted">{t.result.noReasons}</p>
            {a.understanding.unresolved.length > 0 && (
              <p>
                {t.flow.askedFor} «{a.understanding.unresolved[0]}»
              </p>
            )}
            {a.verdict === "unknown" && <p>{t.flow.unknownWhat}</p>}
          </>
        ) : (
          <ol className="reasons">
            {a.reasons.map((h, i) => (
              <li key={h.feature.id} className="reason">
                <div className="reason-top">
                  <h3 className="reason-title">
                    {h.feature.category === "interaction" && <span className="visually-hidden">{t.result.combo}: </span>}
                    {h.feature.label[lang]}
                  </h3>
                  <span className="reason-pts num" title={`logit +${h.contribution.toFixed(1)}`}>
                    <span className="swatch" style={{ opacity: GROUP_OPACITY[i] }} aria-hidden="true" />
                    {groups[i] ?? 0} {lang === "ru" ? ruDots(groups[i] ?? 0) : t.result.dots}
                  </span>
                </div>
                <DotBar value={groups[i] ?? 0} max={100} dots={20} opacity={GROUP_OPACITY[i]} />
                <p className="reason-why">{h.feature.why[lang]}</p>
                {h.feature.category === "interaction" ? (
                  <p className="quote ai">{t.result.combo}</p>
                ) : h.evidence ? (
                  <p className="quote">
                    <span className="visually-hidden">{t.result.found}: </span>«{h.evidence}»
                    {(h.origins?.length ?? 0) > 1 ? (
                      <span className="quote-src"> · {t.flow.sources.inBoth}</span>
                    ) : (h.source === "ai" || h.origin === "screenshot") && (
                      <span className="quote-src">
                        {" "}
                        · {h.source === "ai" ? t.result.byAi : ""}
                        {h.source === "ai" && h.origin === "screenshot" ? ", " : ""}
                        {h.origin === "screenshot" ? t.result.fromShot : ""}
                      </span>
                    )}
                  </p>
                ) : h.source === "ai" ? (
                  <p className="quote ai">{t.result.byAi}</p>
                ) : null}
              </li>
            ))}
          </ol>
        )}
        {groups.length > 0 && a.score - groups.reduce((s, n) => s + n, 0) > 0 && (
          <p className="label rest-note">
            <span className="swatch rest" aria-hidden="true" />
            {t.result.rest.replace("{n}", String(a.score - groups.reduce((s, n) => s + n, 0)))}
          </p>
        )}

        {(a.weakCapped || a.banksNamed.length > 0 || a.neutralized.length > 0) && (
          <ul className="context-notes label">
            {a.weakCapped && <li>{t.result.weakCapped}</li>}
            {a.banksNamed.length > 0 && <li>{t.result.banks.replace("{b}", a.banksNamed.join(", "))}</li>}
            {a.neutralized.length > 0 && (
              <li>{t.result.notLowered.replace("{list}", a.neutralized.map((h) => h.feature.label[lang]).join(", "))}</li>
            )}
          </ul>
        )}

        {(a.rate || a.complaints.length > 0) && (
          <dl className="facts">
            {a.rate && a.rate.side === "return" && a.rate.annual > DEPOSIT_RATE && (
              <div>
                <dt className="label">{t.result.rate}</dt>
                <dd className="num">
                  {fmtPct(a.rate.annual)} {t.result.rateYear}
                  <span className="muted"> · ×{(a.rate.annual / DEPOSIT_RATE).toFixed(1)} {t.result.vsDeposit}</span>
                </dd>
              </div>
            )}
            {a.rate && a.rate.side === "cost" && (
              <div>
                <dt className="label">{t.result.rate}</dt>
                <dd className="num">
                  {fmtPct(a.rate.annual)} {t.result.rateYear}
                  <span className="muted"> · {t.result.vsCap}</span>
                </dd>
              </div>
            )}
            {a.complaints.map((c) => (
              <div key={c.contact}>
                <dt className="label">{t.result.contacts}</dt>
                <dd className="num">
                  {c.contact}
                  <span className="muted">
                    {" "}
                    · {c.schemes.length} {t.result.schemes} · {c.reports} {t.result.reports}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        )}

        {a.calming.length > 0 && (
          <div className="calming">
            <h3 className="label">{t.result.lowers}</h3>
            <ul>
              {a.calming.map((h) => (
                <li key={h.feature.id}>
                  <span className="calm-pts" aria-hidden="true" /> {h.feature.label[lang]}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="todo-h" className="todo">
        <h2 id="todo-h" className="h2">
          {t.result.todo}
        </h2>
        <p className="label">{t.flow.doneHint}</p>
        <ol className="steps">
          {todo.map((s, i) => (
            <li key={i}>
              <label className="step-check">
                <input type="checkbox" checked={done.has(i)} onChange={() => onDone(i)} />
                <span>{s}</span>
              </label>
            </li>
          ))}
        </ol>
        {(a.verdict === "check" || a.verdict === "stop") && (
          <div className="report">
            <h3 className="label">{t.result.report}</h3>
            <ul>
              <li>
                <Icon name="phone" size={18} /> {t.reportTo.bank}
              </li>
              <li>
                <Icon name="phone" size={18} /> <a href="tel:102">{t.reportTo.police}</a>
              </li>
              <li>
                <Icon name="phone" size={18} /> <a href="tel:1459">{t.reportTo.regulator}</a>
              </li>
              <li>
                <Icon name="shield" size={18} /> {t.reportTo.platform}
              </li>
            </ul>
          </div>
        )}
        {showSim && (
          <Link to={simulateHref(a)} className="btn ghost wide sim-link">
            {t.result.simulate} <Icon name="arrow" />
          </Link>
        )}
        {ai && (
          <p className="ai-note label">
            {t.check.aiChecked.replace("{n}", String(ai.claimed)).replace("{m}", String(ai.kept))}
            {ai.passes === 2 && ` ${t.check.aiSecond}`}
          </p>
        )}
      </section>
    </div>
    </>
  );
}

export function VerdictLine({ a }: { a: Analysis }) {
  const { t } = useT();
  return (
    <div className={`verdict v-${a.verdict}`} aria-live="polite">
      <p className="verdict-word">
        <VerdictGlyph verdict={a.verdict} size={34} />
        <span>{t.verdict[a.verdict]}</span>
      </p>
      <p className="verdict-score num">
        <strong>{a.score}</strong> <span className="muted">{t.result.of}</span>
      </p>
      <p className="verdict-line">{t.verdictLine[a.verdict]}</p>
    </div>
  );
}
