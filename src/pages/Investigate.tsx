import { useMemo, useState } from "react";
import { useT } from "../i18n";
import { ACTIONS, MAX_STEPS, makeEpisode, score, type ActionId } from "../lib/investigate";
import { DotBar, Icon, VerdictGlyph } from "../components/Marks";

const newSeed = () => Math.floor(Math.random() * 1_000_000);

export function Investigate() {
  const { t, lang } = useT();
  const [seed, setSeed] = useState(() => newSeed());
  const ep = useMemo(() => makeEpisode(seed), [seed]);
  const [revealed, setRevealed] = useState<ActionId[]>([]);
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const [done, setDone] = useState(false);

  const left = MAX_STEPS - revealed.length;
  const evidence = [...ep.textEvidence, ...revealed.map((a) => ep.reveal[a])];
  const outcome = done && verdict !== null ? score(ep, verdict, [...marked], revealed.length, revealed) : null;

  function reset() {
    setSeed(newSeed());
    setRevealed([]);
    setMarked(new Set());
    setVerdict(null);
    setDone(false);
  }

  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{t.inv.title}</h1>
        <p>{t.inv.lead}</p>
      </header>

      <div className="inv-grid">
        <section className="inv-case">
          <p className="label num">
            {t.inv.episode} · {t.acc.seed} {seed}
          </p>
          <blockquote className="slab inv-offer" lang="ru">
            {ep.offer.text}
          </blockquote>

          <div className="inv-actions-head">
            <h2 className="h2">{t.inv.actionsLeft}</h2>
            <span className="num inv-left">
              {left}/{MAX_STEPS}
            </span>
          </div>
          <DotBar value={left} max={MAX_STEPS} dots={MAX_STEPS} tone="var(--check)" />
          <div className="inv-actions">
            {ACTIONS.map((a) => (
              <button
                key={a.id}
                type="button"
                className="chip"
                disabled={done || left === 0 || revealed.includes(a.id)}
                aria-pressed={revealed.includes(a.id)}
                onClick={() => setRevealed((r) => [...r, a.id])}
              >
                {a.label[lang]}
              </button>
            ))}
          </div>
        </section>

        <section className="inv-evidence" aria-labelledby="ev-h">
          <h2 id="ev-h" className="h2">
            {t.inv.evidence}
          </h2>
          <p className="label">{t.inv.markHint}</p>
          {evidence.length === 0 && <p className="muted ev-empty">{t.inv.emptyEvidence}</p>}
          <ul className="ev-list">
            {evidence.map((e) => {
              const on = marked.has(e.id);
              const truth = done ? (e.red ? "red" : "green") : "";
              return (
                <li key={e.id}>
                  <label className={`ev ${truth}`}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={done}
                      onChange={() =>
                        setMarked((s) => {
                          const n = new Set(s);
                          n.has(e.id) ? n.delete(e.id) : n.add(e.id);
                          return n;
                        })
                      }
                    />
                    <span>
                      {e.text[lang]}
                      <span className="label ev-src"> · {e.from === "text" ? t.inv.fromText : ACTIONS.find((a) => a.id === e.from)?.label[lang]}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          {!done ? (
            <div className="chat-actions">
              <div className="verdict-pick" role="group">
                <button type="button" className="chip" aria-pressed={verdict === true} onClick={() => setVerdict(true)}>
                  {t.inv.verdictScam}
                </button>
                <button type="button" className="chip" aria-pressed={verdict === false} onClick={() => setVerdict(false)}>
                  {t.inv.verdictHonest}
                </button>
              </div>
              <button type="button" className="btn" disabled={verdict === null} onClick={() => setDone(true)}>
                {t.trainer.checkAnswer}
              </button>
              {verdict === null && <p className="label action-hint">{t.inv.pickVerdict}</p>}
            </div>
          ) : (
            outcome && (
              <div className={`chat-result v-${outcome.correctVerdict ? "safe" : "stop"}`} aria-live="polite">
                <p className="chat-result-head">
                  <VerdictGlyph verdict={outcome.correctVerdict ? "safe" : "stop"} />
                  <span>{outcome.correctVerdict ? t.inv.correct : t.inv.wrong}</span>
                  <strong className="num">
                    {t.inv.reward} {outcome.reward > 0 ? "+" : ""}
                    {outcome.reward.toFixed(2)}
                  </strong>
                </p>
                <p>
                  {t.inv.truthWas} {ep.offer.label.scam ? t.inv.scam : t.inv.honest}.
                </p>
                {outcome.falseAccusation && <p>{t.inv.falseAcc}</p>}
                <p className="label num">
                  P {outcome.precision.toFixed(2)} · R {outcome.recall.toFixed(2)} · F1 {outcome.f1.toFixed(2)} · {t.inv.formula}
                </p>
                <button type="button" className="btn ghost" onClick={reset}>
                  <Icon name="refresh" size={18} /> {t.inv.newEpisode}
                </button>
              </div>
            )
          )}
        </section>
      </div>
    </div>
  );
}
