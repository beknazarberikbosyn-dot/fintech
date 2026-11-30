// Self-check chain for the AI layer.
//
// The model may only NAME a risk signal if it also quotes the words that prove
// it. Code, not the model, then checks every quote against the real text:
//
//   model answer → verify quotes → all found    → accept
//                                → some missing → code writes the remark in
//                                  plain facts → model re-reads the same input
//                                  → code keeps the better of the two answers
//
// Guarantees (see verify.test.ts):
//  - at most TWO passes, never a loop until it "works";
//  - the second pass can never make the result worse (ties keep the first);
//  - if the second pass fails (quota, network), the first answer is returned;
//  - a finding without a verifiable quote never reaches the risk score.
//
// The transport is injected, so the chain is tested on a fake model: no
// network, no key.

export type Finding = { id: string; quote: string };
export type Raw = { transcript: string; findings: Finding[]; summary: string };
/** One model call. `remark` is set on the second pass only. */
export type Transport = (remark?: string) => Promise<Raw>;

export type DropReason = "unknown_id" | "duplicate" | "quote_too_short" | "quote_not_found";
export type Dropped = { id: string; quote: string; reason: DropReason };

export type Checked = {
  transcript: string;
  summary: string;
  /** Findings whose quote was found in the real text. */
  verified: Finding[];
  dropped: Dropped[];
  /** How many findings the final answer claimed before checking. */
  claimed: number;
  passes: 1 | 2;
};

export const MIN_QUOTE = 4;

/** Lower-case, ё→е, collapse whitespace and quote marks: a fair comparison, not a loose one. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"“”„'’`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function verifyFindings(
  findings: Finding[],
  source: string,
  allowedIds: ReadonlySet<string>,
): { verified: Finding[]; dropped: Dropped[] } {
  const hay = norm(source);
  const seen = new Set<string>();
  const verified: Finding[] = [];
  const dropped: Dropped[] = [];
  for (const f of findings) {
    const quote = (f.quote ?? "").trim();
    const drop = (reason: DropReason) => dropped.push({ id: f.id, quote, reason });
    if (!allowedIds.has(f.id)) drop("unknown_id");
    else if (seen.has(f.id)) drop("duplicate");
    else if (norm(quote).length < MIN_QUOTE) drop("quote_too_short");
    else if (!hay.includes(norm(quote))) drop("quote_not_found");
    else {
      seen.add(f.id);
      verified.push({ id: f.id, quote });
    }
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

function check(raw: Raw, userText: string, hasImage: boolean, allowed: ReadonlySet<string>) {
  // Typed text is the ground truth. For a screenshot, the model's own
  // transcription of it is the only text that exists.
  const source = hasImage ? `${userText}\n${raw.transcript}` : userText;
  return { ...verifyFindings(raw.findings, source, allowed), raw };
}

export async function runChain(
  transport: Transport,
  userText: string,
  hasImage: boolean,
  allowedIds: ReadonlySet<string>,
): Promise<Checked> {
  const first = check(await transport(), userText, hasImage, allowedIds);
  let best = first;
  let passes: 1 | 2 = 1;

  if (first.dropped.length > 0) {
    try {
      const second = check(await transport(buildRemark(first.dropped)), userText, hasImage, allowedIds);
      passes = 2;
      // Strictly better only: a tie keeps the first answer.
      if (second.verified.length > first.verified.length) best = second;
    } catch {
      /* second pass failed: keep the first answer instead of dropping the whole check */
    }
  }

  return {
    transcript: best.raw.transcript,
    summary: best.raw.summary,
    verified: best.verified,
    dropped: best.dropped,
    claimed: best.raw.findings.length,
    passes,
  };
}
