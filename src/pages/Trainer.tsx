import { useMemo, useState } from "react";
import { useT } from "../i18n";
import { CHATS, type Chat } from "../data/chats";
import { FEATURE_BY_ID } from "../lib/features";
import { emptyProgress, load, save, type TrainerProgress } from "../lib/store";
import { VerdictGlyph } from "../components/Marks";

// Scoring: +10 per flag found, −5 per honest message tapped, +20 for the right verdict.
const FLAG_PTS = 10;
const WRONG_PTS = 5;
const VERDICT_PTS = 20;

// SYNTHETIC classes for the competition board.
const DEMO_CLASSES = [
  { name: "10А", school: "№ 12", pts: 1840 },
  { name: "11Б", school: "№ 3", pts: 1615 },
  { name: "9В", school: "№ 27", pts: 1290 },
  { name: "10В", school: "№ 12", pts: 940 },
];

export function maxPoints(c: Chat) {
  return c.messages.filter((m) => m.flag).length * FLAG_PTS + VERDICT_PTS;
}

export function Trainer() {
  const { t, lang } = useT();
  const [progress, setProgress] = useState<TrainerProgress>(() => load("trainer", emptyProgress));
  const [first, setFirst] = useState<Record<string,number>>(()=>load("trainer-first",{}));
  const [chatId, setChatId] = useState(CHATS[0].id);
  const [marked, setMarked] = useState<Set<number>>(new Set());
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const [checked, setChecked] = useState(false);

  const chat = CHATS.find((c) => c.id === chatId)!;
  const total = Object.values(progress.best).reduce((s, v) => s + v, 0);

  const result = useMemo(() => {
    if (!checked) return null;
    let found = 0;
    let wrong = 0;
    let missed = 0;
    chat.messages.forEach((m, i) => {
      if (m.from !== "them") return;
      if (m.flag && marked.has(i)) found++;
      else if (m.flag) missed++;
      else if (marked.has(i)) wrong++;
    });
    const right = verdict === chat.scam;
    const pts = Math.max(0, found * FLAG_PTS - wrong * WRONG_PTS + (right ? VERDICT_PTS : 0));
    return { found, wrong, missed, right, pts };
  }, [checked, chat, marked, verdict]);

  function pick(id: string) {
    setChatId(id);
    setMarked(new Set());
    setVerdict(null);
    setChecked(false);
  }

  function submit() {
    setChecked(true);
    // compute points the same way as `result` to persist
    let found = 0;
    let wrong = 0;
    chat.messages.forEach((m, i) => {
      if (m.from !== "them") return;
      if (m.flag && marked.has(i)) found++;
      else if (!m.flag && marked.has(i)) wrong++;
    });
    const pts = Math.max(0, found * FLAG_PTS - wrong * WRONG_PTS + (verdict === chat.scam ? VERDICT_PTS : 0));
    const next = { ...progress, best: { ...progress.best, [chat.id]: Math.max(progress.best[chat.id] ?? 0, pts) } };
    if (first[chat.id] == null) {
      const baseline = {...first, [chat.id]:pts};
      setFirst(baseline);
      save("trainer-first", baseline);
    }
    setProgress(next);
    save("trainer", next);
  }

  const nextChat = () => {
    const i = CHATS.findIndex((c) => c.id === chatId);
    pick(CHATS[(i + 1) % CHATS.length].id);
  };

  const board = [...DEMO_CLASSES, ...(progress.className ? [{ name: progress.className, school: t.trainer.you, pts: total }] : [])].sort(
    (a, b) => b.pts - a.pts,
  );
  const boardMax = Math.max(...board.map((c) => c.pts), 1);

  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{t.trainer.title}</h1>
        <p>{t.trainer.lead}</p>
      </header>

      <div className="trainer-grid">
        <nav className="chat-list" aria-label={t.trainer.pick}>
          <p className="label">{t.trainer.pick}</p>
          <ul>
            {CHATS.map((c) => {
              const best = progress.best[c.id];
              return (
                <li key={c.id}>
                  <button type="button" className="chat-item" aria-current={c.id === chatId} onClick={() => pick(c.id)}>
                    <span className="chat-name">{c.name}</span>
                    <span className="chat-meta label">
                      {c.channel} · {c.lang.toUpperCase()}
                      {best !== undefined && (
                        <span className="num">
                          {" "}
                          · {best}/{maxPoints(c)}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="score-total">
            <span className="label">{t.trainer.total}</span>
            <strong className="num">{total}</strong>
          </p>
          {first[chat.id] != null && <p className="muted">
            {{ru:"Этот диалог · первая записанная попытка / лучший результат",kk:"Осы диалог · алғашқы жазылған әрекет / үздік нәтиже",en:"This chat · first recorded / best score"}[lang]}: {first[chat.id]} / {progress.best[chat.id] ?? 0}
          </p>}
        </nav>

        <section className="chat" aria-label={chat.name}>
          <div className="chat-head">
            <p className="chat-title">{chat.name}</p>
            <p className="label">
              {chat.handle} · {chat.channel}
            </p>
          </div>
          <p className="label tap-hint">{t.trainer.tapHint}</p>
          <ol className="bubbles" lang={chat.lang}>
            {chat.messages.map((m, i) => {
              const isMarked = marked.has(i);
              const state = checked && m.from === "them" ? (m.flag && isMarked ? "hit" : m.flag ? "miss" : isMarked ? "wrong" : "") : "";
              return (
                <li key={i} className={`bubble-row ${m.from}`}>
                  {m.from === "them" ? (
                    <button
                      type="button"
                      className={`bubble them ${isMarked ? "marked" : ""} ${state}`}
                      aria-pressed={isMarked}
                      disabled={checked}
                      onClick={() =>
                        setMarked((s) => {
                          const n = new Set(s);
                          n.has(i) ? n.delete(i) : n.add(i);
                          return n;
                        })
                      }
                    >
                      {m.text}
                    </button>
                  ) : (
                    <p className="bubble me">{m.text}</p>
                  )}
                  {checked && m.flag && (
                    <p className={`flag-why ${state}`}>
                      <strong>{FEATURE_BY_ID[m.flag]?.label[lang]}.</strong> {FEATURE_BY_ID[m.flag]?.why[lang]}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>

          {!checked ? (
            <div className="chat-actions">
              <div className="verdict-pick" role="group">
                <button type="button" className="chip" aria-pressed={verdict === true} onClick={() => setVerdict(true)}>
                  {t.trainer.scam}
                </button>
                <button type="button" className="chip" aria-pressed={verdict === false} onClick={() => setVerdict(false)}>
                  {t.trainer.honest}
                </button>
              </div>
              <button type="button" className="btn" disabled={verdict === null} onClick={submit} aria-describedby="trainer-hint">
                {t.trainer.checkAnswer}
              </button>
              {verdict === null && (
                <p id="trainer-hint" className="label action-hint">
                  {t.trainer.pickFirst}
                </p>
              )}
            </div>
          ) : (
            result && (
              <div className={`chat-result v-${result.right ? "safe" : "stop"}`} aria-live="polite">
                <p className="chat-result-head">
                  <VerdictGlyph verdict={result.right ? "safe" : "stop"} />
                  <span>{result.right ? t.trainer.rightVerdict : t.trainer.wrongVerdict}</span>
                  <strong className="num">
                    +{result.pts} {t.trainer.points}
                  </strong>
                </p>
                {!chat.scam && <p>{t.trainer.honestNote}</p>}
                <p className="label num">
                  {t.trainer.found}: {result.found} · {t.trainer.missed}: {result.missed} · {t.trainer.wrong}: {result.wrong}
                </p>
                <button type="button" className="btn ghost" onClick={nextChat}>
                  {t.trainer.next}
                </button>
              </div>
            )
          )}
        </section>
      </div>

      <section className="classes" aria-labelledby="cls-h">
        <h2 id="cls-h" className="h2">
          {t.trainer.classTitle}
        </h2>
        <p className="muted">{t.trainer.classLead}</p>
        <div className="field class-field">
          <label className="label" htmlFor="cls">
            {t.trainer.className}
          </label>
          <input
            id="cls"
            value={progress.className}
            maxLength={12}
            placeholder={t.trainer.classPlaceholder}
            onChange={(e) => {
              const next = { ...progress, className: e.target.value };
              setProgress(next);
              save("trainer", next);
            }}
          />
        </div>
        <ol className="board">
          {board.map((c) => (
            <li key={c.name + c.school} className={c.school === t.trainer.you ? "mine" : ""}>
              <span className="board-name">
                {c.name} <span className="label">{c.school}</span>
              </span>
              <span className="board-bar" aria-hidden="true">
                <span style={{ width: `${(c.pts / boardMax) * 100}%` }} />
              </span>
              <span className="num board-pts">{c.pts}</span>
            </li>
          ))}
        </ol>
        <p className="label">{t.trainer.demoNote}</p>
      </section>
    </div>
  );
}
