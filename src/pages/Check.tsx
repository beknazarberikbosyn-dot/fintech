import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { EXAMPLES, useT } from "../i18n";
import { analyzeParts, dotGroups, type AiEvidence, type Analysis, type Part } from "../lib/engine";
import { aiExtract } from "../lib/ai";
import { ocrImage } from "../lib/ocr";
import { maskPersonal, type MaskKind } from "../lib/mask";
import { assessTranscript, ocrAgreement } from "../lib/verify";
import { load, save, type AiMode } from "../lib/store";
import { DotField, Icon } from "../components/Marks";
import { encodeImage, Redact, type RedactHandle } from "../components/Redact";
import { ResultDetails, VerdictLine, type SourceState } from "../components/Result";
import { followUp } from "../lib/followUp";
import { Steps } from "../components/Steps";

type Example = keyof typeof EXAMPLES;
/** The screenshot is a source of its own. Its text never replaces what the user typed. */
type Shot = {
  file: File;
  text: string;
  readBy: "ocr" | "ai" | null;
  state: "reading" | "ok" | "partial" | "unread";
  /** Raw on-device reading, kept to cross-check quotes the AI finds. */
  ocr: string | null;
  frames?: number;
};
type Cloud = { state: "none" | "sending" | "sent" | "failed"; what?: string };
type AiPart = { evidence: AiEvidence[]; claimed: number; kept: number; passes: 0 | 1 | 2 };

const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Grow the paste box with its content instead of showing a resize grip. */
function autoGrow(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, 420)}px`;
}

export function Check() {
  const { t, lang } = useT();
  const f = t.flow;
  const [text, setText] = useState("");
  const [shot, setShot] = useState<Shot | null>(null);
  const [result, setResult] = useState<Analysis | null>(null);
  const [ai, setAi] = useState<AiPart | null>(null);
  const [cloud, setCloud] = useState<Cloud>({ state: "none" });
  const [mode, setMode] = useState<AiMode>(() => load<AiMode>("aiMode", "ask"));
  const [offer, setOffer] = useState(false);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [error, setError] = useState("");
  const [runId, setRunId] = useState(0);
  const [example, setExample] = useState<Example | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const redactRef = useRef<RedactHandle>(null);
  const abortRef = useRef<AbortController | null>(null);
  const latestText = useRef(text);
  latestText.current = text;
  function invalidate() {
    abortRef.current?.abort();
    setCloud({state:"none"});
    setAi(null);
    setResult(null);
    setOffer(false);
    setDone(new Set());
    setError("");
  }
  const pickRef = useRef(0);

  useEffect(() => {
    if (areaRef.current) autoGrow(areaRef.current);
  }, [text]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const toResult = () =>
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" }));

  /** Every source is analysed separately, then the evidence is merged (engine.analyzeParts). */
  function judge(typed: string, s: Shot | null, extra: AiPart | null) {
    const parts: Part[] = [
      { text: typed, origin: "user_text" },
      { text: s?.text ?? "", origin: "screenshot" },
    ];
    setAi(extra);
    setResult(
      analyzeParts(parts, {
        aiEvidence: extra?.evidence,
        aiUsed: Boolean(extra),
        screenshot: !s ? undefined : s.text ? (s.state === "partial" ? "partial" : "ok") : "unread",
      }),
    );
    setRunId((n) => n + 1);
  }

  function run(typed = text, s = shot) {
    setError("");
    abortRef.current?.abort();
    setCloud({ state: "none" });
    setDone(new Set());
    setOffer(false);
    if (!typed.trim() && !s) {
      setError(t.check.empty);
      return;
    }
    // 1. Rules on the device: instant, offline, explainable.
    if (typed.trim() || s?.text) {
      judge(typed, s, null);
      toResult();
    } else {
      setResult(null);
      if (mode === "off") setError(f.privacy.needAi);
    }
    // 2. The AI only with permission.
    if (mode === "on") void sendToAi(typed, s);
    else if (mode === "ask" && navigator.onLine !== false) setOffer(true);
  }

  const wantsImage = (s: Shot | null) => Boolean(s && !s.frames && !(s.text && s.readBy));

  async function sendToAi(typed = text, s = shot) {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const typedMasked = maskPersonal(typed).text.trim();
    const shotMasked = s?.text ? maskPersonal(s.text).text : "";
    const image = wantsImage(s) ? (redactRef.current?.image() ?? (await encodeImage(s!.file))) : null;
    if (ctrl.signal.aborted) return;
    if (!typedMasked && !shotMasked && !image) return;
    setOffer(false);
    const chars = typedMasked.length + shotMasked.length;
    const what = [chars ? f.privacy.whatText.replace("{n}", String(chars)) : "", image ? f.privacy.whatImage : ""].filter(Boolean).join(f.privacy.and);
    setCloud({ state: "sending", what });
    const r = await aiExtract({ text: typedMasked || undefined, shotText: shotMasked || undefined, image: image ?? undefined }, lang, ctrl.signal);
    if (ctrl.signal.aborted) return;
    if (!r) {
      setCloud({ state: "failed" });
      if (s && !s.text) {
        const failed: Shot = { ...s, state: "unread" };
        setShot(failed);
        if (typed.trim()) judge(typed, failed, null);
        else setError(f.privacy.needAi);
      }
      return;
    }
    setCloud({ state: "sent", what });
    let next = s;
    if (s && image) {
      const partial = r.quality?.legibility === "partial" || (r.quality?.unreadableShare ?? 0) > 0.1;
      next = r.status === "unreadable" ? { ...s, state: "unread" } : { ...s, text: r.transcript, readBy: "ai", state: partial ? "partial" : "ok" };
      setShot(next);
    }
    if (r.status === "unreadable" && !typed.trim()) {
      setError(t.check.shotUnreadable);
      return;
    }
    const evidence = r.evidence.map((e) => ({ ...e, ocrConfirmed: e.origin === "screenshot" && s?.ocr ? ocrAgreement(e.quote, s.ocr) : false }));
    judge(typed, next, { evidence, claimed: r.claimed, kept: r.evidence.length, passes: r.passes });
    toResult();
  }

  function pickExample(k: Example) {
    pickRef.current++;
    setExample(k);
    setText(EXAMPLES[k]);
    setShot(null);
    run(EXAMPLES[k], null);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    const file = files[0];
    e.target.value = "";
    if (!file) return;
    invalidate();
    const id = ++pickRef.current;
    setExample(null);
    setResult(null);
    setOffer(false);
    setShot({ file, text: "", readBy: null, state: "reading", ocr: null });
    // A batch stays local. Never fall back to uploading a single, unrelated image.
    if (files.length > 1) {
      if (files.length > 6) {
        setShot(null);
        setError({ru:"Выберите до 6 скриншотов.",kk:"6 суретке дейін таңдаңыз.",en:"Select up to 6 screenshots."}[lang]);
        return;
      }
      const frames: string[] = [];
      for (const frame of files) {
        const value = await ocrImage(frame).catch(()=>null);
        if (id !== pickRef.current) return;
        if (!value || !assessTranscript({text:value,legibility:"good"}).ok) {
          setShot(null);
          setError({ru:"Часть переписки не распознана. Вставьте текст вручную.",kk:"Мәтін толық танылмады. Мәтінді енгізіңіз.",en:"Incomplete recognition. Paste the conversation text instead."}[lang]);
          return;
        }
        frames.push(value.trim());
      }
      const combined = frames.join("\n\n");
      const batch: Shot = {file, frames:frames.length, text:combined, readBy:"ocr", state:"ok", ocr:combined};
      setShot(batch);
      judge(latestText.current, batch, null);
      toResult();
      return;
    }
    // Try the device's own text recognition first: then the picture never has to leave it.
    const ocr = await ocrImage(file);
    if (id !== pickRef.current) return;
    const good = Boolean(ocr && assessTranscript({ text: ocr, legibility: "good" }).ok);
    const next: Shot = { file, text: good ? ocr! : "", readBy: good ? "ocr" : null, state: good ? "ok" : "unread", ocr };
    setShot(next);
    run(latestText.current, next);
  }

  function changeMode(m: AiMode) {
    setMode(m);
    save("aiMode", m);
    if (m !== "ask") setOffer(false);
  }

  const sources: SourceState[] = [];
  if (result) {
    if (text.trim()) sources.push({ kind: "typed", status: f.sources.typedOk, ok: true });
    if (shot) {
      const status =
        shot.state === "partial"
          ? f.sources.shotPartial
          : shot.text
            ? shot.readBy === "ai"
              ? f.sources.shotAi
              : f.sources.shotOcr
            : offer || cloud.state === "sending"
              ? f.sources.shotWait
              : f.sources.shotFail;
      sources.push({ kind: "shot", status, ok: Boolean(shot.text) });
    }
  }
  const step = !result ? (text.trim() || shot ? 1 : 0) : done.size ? 4 : 3;

  return (
    <div className="wrap">
      <Steps at={step} />
      <div className="check-grid">
        <section className="check-input" aria-labelledby="check-h">
          <h1 id="check-h" className="check-title">
            <span className="t-long">{t.check.title}</span>
            <span className="t-short">{t.check.titleShort}</span>
          </h1>
          <form
            className="slab paste"
            onSubmit={(e) => {
              e.preventDefault();
              setExample(null);
              run();
            }}
          >
            <label htmlFor="offer" className="visually-hidden">
              {t.check.title}
            </label>
            <textarea
              id="offer"
              ref={areaRef}
              value={text}
              onChange={(e) => {
                invalidate();
                setText(e.target.value);
                setExample(null);
              }}
              placeholder={t.check.placeholder}
              rows={5}
              spellCheck={false}
              aria-describedby="offer-note"
              aria-invalid={Boolean(error) || undefined}
            />
            {shot && (
              <div className="shot">
                <p className="attached label">
                  <Icon name="image" size={16} /> {shot.frames ? ({ru:"Скриншотов",kk:"Суреттер",en:"Screenshots"}[lang] + ": " + shot.frames) : shot.file.name}
                  {shot.state === "reading" && <span role="status">{t.check.reading}</span>}
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      pickRef.current++;
                      invalidate();
                      setShot(null);
                      setOffer(false);
                    }}
                    aria-label="×"
                  >
                    ×
                  </button>
                </p>
                {(shot.text || shot.frames) && (
                  <div className="shot-text">
                    <label htmlFor="shot-text" className="label">
                      {f.sources.shotText}
                    </label>
                    <textarea id="shot-text" rows={4} value={shot.text} spellCheck={false} onChange={(e) => { invalidate(); setShot({ ...shot, text: e.target.value, state: "ok" }); }} />
                    <p className="label note">{f.sources.shotTextHint}</p>
                  </div>
                )}
              </div>
            )}
            <div className="paste-actions">
              <label className="btn ghost small file-btn">
                <Icon name="image" size={18} />
                {t.check.screenshot} (1–6)
                <input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={onFile} className="visually-hidden" />
              </label>
              <button type="submit" className="btn check-btn" disabled={cloud.state === "sending" || shot?.state === "reading"}>
                {t.check.submit}
              </button>
            </div>
          </form>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {offer && <AiOffer typed={text} shot={shot} needImage={wantsImage(shot)} redactRef={redactRef} onSend={() => void sendToAi()} onSkip={() => setOffer(false)} />}
          <CloudState cloud={cloud} />
          <p id="offer-note" className="label note">
            {t.check.seconds}
          </p>
          <label className="ai-mode label">
            {f.privacy.mode}
            <select value={mode} onChange={(e) => changeMode(e.target.value as AiMode)}>
              {(["ask", "on", "off"] as AiMode[]).map((m) => (
                <option key={m} value={m}>
                  {f.privacy[m]}
                </option>
              ))}
            </select>
          </label>
          <div className="examples" role="group" aria-label={t.check.examples}>
            <span className="label">{t.check.examples}</span>
            <div className="chips">
              {(["dropper", "pyramid", "honest"] as Example[]).map((k) => (
                <button key={k} type="button" className="chip" aria-pressed={example === k} onClick={() => pickExample(k)}>
                  {k === "dropper" ? t.check.exDropper : k === "pyramid" ? t.check.exPyramid : t.check.exHonest}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className={"tablet" + (result ? ` v-${result.verdict}` : "")} ref={resultRef} aria-label={t.result.score}>
          <div className="tablet-field">
            <DotField
              score={result ? result.score : 0}
              verdict={result?.verdict}
              groups={result ? dotGroups(result) : []}
              animateKey={runId}
              size={300}
              label={result ? `${t.result.score}: ${result.score} ${t.result.of}` : t.result.score}
            />
            <svg className="assay" aria-hidden="true" viewBox="-200 -200 400 400" fill="none" stroke="currentColor">
              <circle r="185" opacity=".45" />
              <circle r="156" opacity=".32" />
              {Array.from({ length: 100 }, (_, i) => (
                <path key={i} transform={`rotate(${i * 3.6})`} d={i % 5 ? "M0 -180v5" : "M0 -181v14"} />
              ))}
              {[0, 90, 180, 270].map(angle =>
                <path key={angle} transform={`rotate(${angle})`} d="M0 -197l6 12 -6 12 -6 -12Z" fill="var(--stone)" strokeWidth="2" />
              )}
            </svg>
          </div>
          {result ? (
            <VerdictLine a={result} />
          ) : (
            <div className="tablet-idle">
              <p className="idle-num num">
                <strong>—</strong> <span className="muted">{t.result.of}</span>
              </p>
              <p className="muted">{t.result.idle}</p>
            </div>
          )}
        </section>
      </div>

      {result && (result.verdict === "unknown" || result.verdict === "clear") && (
        <fieldset className="panel" disabled={cloud.state === "sending"}>
          <legend>{{ru:"Что ещё есть в сообщении? Добавьте только подтверждённый факт. Проверка локальная.",kk:"Хабарламада тағы не бар? Тек расталған деректі қосыңыз. Тексеру құрылғыда өтеді.",en:"What else is in the message? Add only confirmed facts. Recheck locally."}[lang]}</legend>
          {[
            ...followUp,
            {ru:"Просят сообщить код из SMS.",kk:"SMS кодын айтуды сұрайды.",en:"They ask for my SMS code."},
            {ru:"Требуют предоплату за трудоустройство.",kk:"Жұмысқа тұру үшін алдын ала төлем талап етеді.",en:"They require an upfront fee for a job."},
            {ru:"Обещают гарантированный доход без риска.",kk:"Тәуекелсіз кепілді табыс уәде етеді.",en:"They promise guaranteed returns without risk."}
          ].map(labels => labels[lang]).filter(fact=>!text.includes(fact)).map(fact=>
            <button type="button" className="btn" key={fact} onClick={()=>{
              const updated = [text, fact].filter(Boolean).join("\n");
              setText(updated);
              setExample(null);
              setOffer(false);
              setDone(new Set());
              judge(updated, shot, ai);
              toResult();
            }}>{fact}</button>)}
        </fieldset>
      )}
      {result && <details className="panel">
        <summary>{{ru:"Кратко для родителей · без исходного текста",kk:"Ата-анаға қысқаша · бастапқы мәтінсіз",en:"Family summary · original text excluded"}[lang]}</summary>
        <p>{t.verdict[result.verdict]}</p>
        <ul>{result.reasons.map((reason,i)=><li key={i}>{reason.feature.label[lang]} — {reason.feature.why[lang]}</li>)}</ul>
        <p>{{ru:"Проверьте предложение вместе через официальный канал организации. Не сообщайте коды подтверждения.",kk:"Ұсынысты ұйымның ресми арнасы арқылы бірге тексеріңіз. Растау кодтарын бермеңіз.",en:"Check the offer together using an official contact. Keep verification codes private."}[lang]}</p>
      </details>}
      {result && (
        <ResultDetails
          a={result}
          ai={ai}
          sources={sources}
          done={done}
          onDone={(i) =>
            setDone((d) => {
              const n = new Set(d);
              if (!n.delete(i)) n.add(i);
              return n;
            })
          }
        />
      )}

      <section className="modules" aria-labelledby="mod-h">
        <h2 id="mod-h" className="h2">
          {f.modules.title}
        </h2>
        <ul>
          {(["simulate", "trainer", "investigate", "accuracy"] as const).map((k) => (
            <li key={k}>
              <Link to={`/${k}`}>{t.nav[k]}</Link>
              <span className="muted">{f.modules[k]}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Where the data is right now. Always visible, never just a colour. */
function CloudState({ cloud }: { cloud: Cloud }) {
  const { t } = useT();
  const p = t.flow.privacy;
  const label =
    cloud.state === "sending" ? `${p.sending}: ${cloud.what}` : cloud.state === "sent" ? p.sent.replace("{what}", cloud.what ?? "") : cloud.state === "failed" ? p.failed : p.onDevice;
  return (
    <p className={`cloud-state label ${cloud.state}`} role="status">
      <Icon name={cloud.state === "sending" || cloud.state === "sent" ? "spark" : "shield"} size={16} /> {label}
    </p>
  );
}

/** Exactly what would leave the device, before it does. */
function AiOffer({
  typed,
  shot,
  needImage,
  redactRef,
  onSend,
  onSkip,
}: {
  typed: string;
  shot: Shot | null;
  needImage: boolean;
  redactRef: React.Ref<RedactHandle>;
  onSend: () => void;
  onSkip: () => void;
}) {
  const { t } = useT();
  const p = t.flow.privacy;
  const a = maskPersonal(typed);
  const b = maskPersonal(shot?.text ?? "");
  const kinds = new Set([...Object.keys(a.counts), ...Object.keys(b.counts)] as MaskKind[]);
  const preview = [a.text.trim(), b.text.trim()].filter(Boolean).join("\n\n");
  return (
    <section className="slab ai-offer" aria-labelledby="ai-h">
      <h2 id="ai-h" className="ai-offer-h">
        {p.offerTitle}
      </h2>
      <p className="muted">{p.offerText}</p>
      {preview && (
        <>
          <pre className="ai-preview">{preview}</pre>
          <p className="label">{kinds.size ? p.masked.replace("{list}", [...kinds].map((k) => p.kinds[k]).join(", ")) : p.maskedNone}</p>
        </>
      )}
      {shot && (needImage ? <Redact ref={redactRef} file={shot.file} alt={t.flow.sources.shot} /> : <p className="label">{p.ocrInstead}</p>)}
      <div className="ai-offer-actions">
        <button type="button" className="btn small" onClick={onSend}>
          {p.send}
        </button>
        <button type="button" className="btn ghost small" onClick={onSkip}>
          {p.skip}
        </button>
      </div>
    </section>
  );
}
