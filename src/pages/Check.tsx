import { useEffect, useRef, useState } from "react";
import { EXAMPLES, useT } from "../i18n";
import { analyze, dotGroups, type Analysis } from "../lib/engine";
import { aiExtract, fileToBase64 } from "../lib/ai";
import { DotField, Icon } from "../components/Marks";
import { ResultDetails, VerdictLine } from "../components/Result";

type Example = keyof typeof EXAMPLES;

const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Grow the paste box with its content instead of showing a resize grip. */
function autoGrow(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, 420)}px`;
}

export function Check() {
  const { t, lang } = useT();
  const [text, setText] = useState("");
  const [image, setImage] = useState<{ data: string; mediaType: string; name: string } | null>(null);
  const [result, setResult] = useState<Analysis | null>(null);
  const [aiUsed, setAiUsed] = useState(false);
  const [aiInfo, setAiInfo] = useState<{ claimed: number; kept: number; passes: 1 | 2 } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [runId, setRunId] = useState(0);
  const [example, setExample] = useState<Example | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (areaRef.current) autoGrow(areaRef.current);
  }, [text]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function run(source = text, img = image) {
    setError("");
    abortRef.current?.abort();
    if (!source.trim() && !img) {
      setError(t.check.empty);
      return;
    }
    // 1. Rules first: instant, offline, explainable.
    if (source.trim()) {
      setResult(analyze(source));
      setAiUsed(false);
      setAiInfo(null);
      setRunId((n) => n + 1);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" }));
    } else {
      setResult(null);
    }
    // 2. AI layer: reads screenshots and slang, adds features; never sets the score itself.
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    const ai = await aiExtract({ text: source || undefined, image: img ? { data: img.data, mediaType: img.mediaType } : undefined }, lang, ctrl.signal);
    if (ctrl.signal.aborted) return;
    setBusy(false);
    if (ai) {
      const merged = source.trim() ? source : ai.transcript;
      if (!source.trim()) setText(ai.transcript);
      setResult(analyze(merged, { aiFeatures: ai.features, aiQuotes: ai.quotes }));
      setAiUsed(true);
      setAiInfo({ claimed: ai.claimed, kept: ai.features.length, passes: ai.passes });
      setRunId((n) => n + 1);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" }));
    } else if (!source.trim()) {
      setError(t.check.screenshotHint);
    }
  }

  function pickExample(k: Example) {
    setExample(k);
    setText(EXAMPLES[k]);
    setImage(null);
    run(EXAMPLES[k], null);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const img = { ...(await fileToBase64(f)), name: f.name };
    setImage(img);
    setExample(null);
    run(text, img);
  }

  return (
    <div className="wrap">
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
                setText(e.target.value);
                setExample(null);
              }}
              placeholder={t.check.placeholder}
              rows={5}
              spellCheck={false}
              aria-describedby="offer-note"
              aria-invalid={Boolean(error) || undefined}
            />
            {image && (
              <p className="attached label">
                <Icon name="image" size={16} /> {image.name}
                <button type="button" className="link-btn" onClick={() => setImage(null)} aria-label="×">
                  ×
                </button>
              </p>
            )}
            <div className="paste-actions">
              <label className="btn ghost small file-btn">
                <Icon name="image" size={18} />
                {t.check.screenshot}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onFile} className="visually-hidden" />
              </label>
              <button type="submit" className="btn check-btn" disabled={busy && !result}>
                {busy && !result ? t.check.reading : t.check.submit}
              </button>
            </div>
          </form>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <p id="offer-note" className="label note">
            {t.check.seconds}
          </p>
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
          </div>
          {result ? (
            <VerdictLine a={result} />
          ) : (
            <div className="tablet-idle">
              <p className="idle-num num">
                <strong>0</strong> <span className="muted">{t.result.of}</span>
              </p>
              <p className="muted">{t.result.idle}</p>
            </div>
          )}
          {busy && result && (
            <p className="ai-busy label" role="status">
              <Icon name="spark" size={16} /> {t.check.refining}
            </p>
          )}
        </section>
      </div>

      {result && <ResultDetails a={result} aiUsed={aiUsed} ai={aiInfo} />}
    </div>
  );
}
