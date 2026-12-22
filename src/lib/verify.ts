// Evidence pipeline for the AI layer.
//
// The model may only NAME a risk signal if it also quotes the words that prove
// it. Code, not the model, checks every quote against text the extractor did
// not write itself.
//
// Stages (each one is a separate function and a separate model call):
//
//   1. input        typed text and/or a screenshot
//   2. transcribe   screenshot → text. Its own call, image only, no feature
//                   catalog, asked to copy the words and mark what it cannot
//                   read. It does not know what the extractor will look for.
//   3. quality      code checks the transcription (length, unreadable
//                   share, letters vs noise, the model's own legibility flag).
//                   Poor quality → stop here: no findings from a bad reading.
//   4. extract      text only (typed + transcription), never the image. The
//                   extractor therefore cannot quote words that only it "saw".
//   5. verify       every quote must appear in the typed text or in the
//                   transcription from stage 2; code records WHERE it was found.
//   6. second pass  if some quotes fail, code writes the facts and the model
//                   re-reads once; code keeps the better answer.
//   7. result       verified findings with their origin. Evidence found only in
//                   the transcription gets a lower confidence in the engine,
//                   higher if an on-device OCR read the same words.
//
// Before this split, the image went to ONE call that both transcribed and
// extracted, and quotes were checked against that same call's transcript:
// a misread screenshot could produce a quote that "confirmed itself".
//
// Guarantees (see verify.test.ts):
//  - at most TWO extraction passes, never a loop until it "works";
//  - the second pass can never make the result worse (ties keep the first);
//  - if the second pass fails (quota, network), the first answer is returned;
//  - a finding without a verifiable quote never reaches the risk index;
//  - the extractor never receives the image, and its own output is never
//    used as source text.
//
// Transports are injected, so the pipeline is tested on fake models: no
// network, no key.

import { normalizeForMatch } from "./normalize";

export type Finding = { id: string; quote: string };
/** What the extractor returns. It has no field for source text on purpose. */
export type Raw = { findings: Finding[]; summary: string };
/** One extraction call over text. `remark` is set on the second pass only. */
export type Transport = (remark?: string) => Promise<Raw>;

export type Legibility = "good" | "partial" | "poor";
export type Transcription = { text: string; legibility: Legibility };
export type TranscribeTransport = () => Promise<Transcription>;

/** Where verified evidence was found. */
export type Origin = "user_text" | "screenshot";

/** Text sources the extractor's quotes are checked against. */
export type Sources = {
  /** What the user typed or pasted: ground truth. */
  userText: string;
  /** Transcription of a screenshot from stage 2 (not written by the extractor). */
  screenshot?: string;
};

export type Evidence = { id: string; quote: string; origin: Origin };

export type DropReason = "unknown_id" | "duplicate" | "quote_too_short" | "quote_not_found";
export type Dropped = { id: string; quote: string; reason: DropReason };

export type QualityIssue = "empty" | "too_short" | "poor_legibility" | "mostly_unreadable" | "few_letters";
export type Quality = { ok: boolean; issues: QualityIssue[]; unreadableShare: number; legibility: Legibility };

export type Checked = {
  summary: string;
  /** Findings whose quote was found in a source text, with where. */
  verified: Evidence[];
  dropped: Dropped[];
  /** How many findings the final answer claimed before checking. */
  claimed: number;
  passes: 0 | 1 | 2;
};

export type PipelineResult = Checked & {
  /** "ok": findings checked. "unreadable": the screenshot transcription failed the quality check. */
  status: "ok" | "unreadable";
  transcript: string;
  quality?: Quality;
};

export const MIN_QUOTE = 4;
/** Marker the transcriber must put where it cannot read a word. */
export const UNREADABLE = "[?]";

/** Lower-case, ё→е, look-alike letters, collapse whitespace and quote marks: a fair comparison, not a loose one. */
export function norm(s: string): string {
  return normalizeForMatch(s)
    .replace(/[«»"“”„'’`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// ── Stage 3: quality of a screenshot transcription ──────────────────────────

export function assessTranscript(t: Transcription): Quality {
  const text = (t.text ?? "").trim();
  const issues: QualityIssue[] = [];
  const tokens = text.split(/\s+/).filter(Boolean);
  const unreadable = tokens.filter((w) => w.includes(UNREADABLE)).length;
  const unreadableShare = tokens.length ? unreadable / tokens.length : 1;
  const visible = text.replace(/\s/g, "").split(UNREADABLE).join("");
  const letters = (visible.match(/[\p{L}\p{N}]/gu) ?? []).length;

  if (!text) issues.push("empty");
  else if (visible.length < 12) issues.push("too_short");
  if (t.legibility === "poor") issues.push("poor_legibility");
  if (tokens.length && unreadableShare > 0.3) issues.push("mostly_unreadable");
  if (visible.length >= 12 && letters / visible.length < 0.5) issues.push("few_letters");
  return { ok: issues.length === 0, issues, unreadableShare, legibility: t.legibility };
}

// ── Stage 5: verify quotes against the sources ──────────────────────────────

export function verifyFindings(
  findings: Finding[],
  sources: Sources | string,
  allowedIds: ReadonlySet<string>,
): { verified: Evidence[]; dropped: Dropped[] } {
  const src: Sources = typeof sources === "string" ? { userText: sources } : sources;
  const typed = norm(src.userText);
  const shot = src.screenshot ? norm(src.screenshot) : "";
  const seen = new Set<string>();
  const verified: Evidence[] = [];
  const dropped: Dropped[] = [];
  for (const f of findings) {
    const quote = String(f.quote ?? "").trim();
    const q = norm(quote);
    const drop = (reason: DropReason) => dropped.push({ id: f.id, quote, reason });
    if (!allowedIds.has(f.id)) drop("unknown_id");
    else if (seen.has(f.id)) drop("duplicate");
    else if (q.length < MIN_QUOTE) drop("quote_too_short");
    else if (typed.includes(q)) {
      seen.add(f.id);
      verified.push({ id: f.id, quote, origin: "user_text" });
    } else if (shot && shot.includes(q)) {
      seen.add(f.id);
      verified.push({ id: f.id, quote, origin: "screenshot" });
    } else drop("quote_not_found");
  }
  return { verified, dropped };
}

/** The remark code sends to the model on the second pass: facts, not hints. */
export function buildRemark(dropped: Dropped[]): string {
  const lines = dropped.map((d) => {
    switch (d.reason) {
      case "quote_not_found":
        return `- "${d.id}": the quote «${d.quote}» does not appear in the text.`;
      case "quote_too_short":
        return `- "${d.id}": the quote is too short to prove anything.`;
      case "duplicate":
        return `- "${d.id}": reported twice.`;
      default:
        return `- "${d.id}": not a feature from the catalog.`;
    }
  });
  return (
    "Your previous answer failed an automatic check:\n" +
    lines.join("\n") +
    "\nRe-read the same input. Report a feature only if you can copy the exact words that prove it. " +
    "Do not adjust quotes to fit; if a feature is not really there, leave it out."
  );
}

// ── Stages 4–6: extraction with at most one corrective pass ─────────────────

export async function runChain(
  transport: Transport,
  sources: Sources | string,
  allowedIds: ReadonlySet<string>,
): Promise<Checked> {
  const check = (raw: Raw) => ({ ...verifyFindings(Array.isArray(raw.findings) ? raw.findings : [], sources, allowedIds), raw });
  const first = check(await transport());
  let best = first;
  let passes: 1 | 2 = 1;

  if (first.dropped.length > 0) {
    try {
      const second = check(await transport(buildRemark(first.dropped)));
      passes = 2;
      // Strictly better only: a tie keeps the first answer.
      if (second.verified.length > first.verified.length) best = second;
    } catch {
      /* second pass failed: keep the first answer instead of dropping the whole check */
    }
  }

  return {
    summary: best.raw.summary,
    verified: best.verified,
    dropped: best.dropped,
    claimed: best.raw.findings?.length ?? 0,
    passes,
  };
}

/**
 * The whole pipeline. `transcribe` is given only when there is a screenshot;
 * `extract` receives the source text it must read (never the image).
 */
export async function runPipeline(
  t: { transcribe?: TranscribeTransport; extract: (sources: Sources, remark?: string) => Promise<Raw> },
  userText: string,
  allowedIds: ReadonlySet<string>,
  /** Screenshot text already read on the user's device: the picture itself never leaves it. */
  readOnDevice?: string,
): Promise<PipelineResult> {
  let screenshot: string | undefined = readOnDevice?.trim() || undefined;
  let quality: Quality | undefined;
  if (t.transcribe && !screenshot) {
    const tr = await t.transcribe();
    quality = assessTranscript(tr);
    screenshot = (tr.text ?? "").trim();
    if (!quality.ok) {
      return { status: "unreadable", transcript: screenshot, quality, summary: "", verified: [], dropped: [], claimed: 0, passes: 0 };
    }
  }
  const sources: Sources = { userText, screenshot };
  const checked = await runChain((remark) => t.extract(sources, remark), sources, allowedIds);
  return { status: "ok", transcript: screenshot ?? "", quality, ...checked };
}

// ── Stage 7 helper: on-device OCR cross-check ───────────────────────────────

/**
 * Did an independent OCR read the same words as the quote? OCR is noisy, so
 * this compares words (3+ letters), not characters: at least 60% of the
 * quote's words must be in the OCR text.
 */
export function ocrAgreement(quote: string, ocrText: string): boolean {
  const words = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3);
  const q = words(quote);
  if (q.length === 0) return false;
  const have = new Set(words(ocrText));
  return q.filter((w) => have.has(w)).length / q.length >= 0.6;
}
