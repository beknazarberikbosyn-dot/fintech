// Vercel Function: LLM feature extractor for Saq.
// The model does NOT give the verdict. Two separate calls:
//   1. transcribe (screenshots only): image in, plain text out, no feature
//      catalog — it does not know what will be searched for;
//   2. extract: TEXT ONLY (typed text + the transcription), never the image.
//      Returns known risk features, each with the exact words that prove it.
// Code (src/lib/verify.ts) checks the transcription's quality, checks every
// quote against the typed text or the transcription, sends the extractor back
// once if some quotes do not exist, and keeps the better answer. The index is
// computed by the JS engine in the browser, so every point stays explainable.
// The key lives only in ANTHROPIC_API_KEY.
import Anthropic from "@anthropic-ai/sdk";
import { runPipeline, UNREADABLE, type Raw, type Sources, type Transcription } from "../src/lib/verify";

const client = new Anthropic();

// Mirror of LLM_FEATURE_IDS in src/lib/features.ts (checked by `npm run eval`).
// Kept inline so the function has no imports from the browser bundle.
export const CATALOG_ENTRIES: [string, string][] = [
  ["card_rent", "Asks to rent / borrow / hand over / sell your bank card"],
  ["account_access", "Asks for your banking login, password or access, or to open an account / card and hand it over"],
  ["transit", "Receive money on your card and pass it on to others / cash it out, keeping a percent"],
  ["sms_code", "Asks for a code from an SMS / a one-time or confirmation code"],
  ["card_details", "Asks for the card CVV, expiry date or full card details (a card number alone does not count)"],
  ["phishing_link", "A link where you are asked to log in, confirm data or enter card details; look-alike bank domains"],
  ["remote_access", "Asks to install a remote-access app (AnyDesk etc.), an .apk file, or share your screen"],
  ["safe_account", "Asks to move your money to a 'safe' / 'reserve' account, or to take a 'counter loan' to protect it"],
  ["docs_request", "Asks for a photo of ID / passport / selfie with ID / IIN"],
  ["fake_docs", "Offers forged documents (income statement, diploma) or a loan in someone else's name"],
  ["refund_trick", "'I sent you money by mistake, send it back', or 'pay a fee to receive your refund / compensation'"],
  ["impersonation", "Claims to be a bank employee, its security team, or the police"],
  ["partner_claim", "Claims to be an official partner of a bank or to act on its behalf"],
  ["prize", "Says you won a prize or a draw"],
  ["high_return", "Promises returns far above a bank deposit, doubling money"],
  ["guaranteed", "Guaranteed or risk-free income"],
  ["recruit", "Pays for inviting friends / referrals / building a team under you"],
  ["entry_fee", "Asks you to pay first: entry fee, starter pack, training, activation, insurance or commission before a payout"],
  ["urgency", "Rushes you: today only, few places left, hurry"],
  ["secrecy", "Asks you not to tell anyone, parents or the bank, or coaches what to tell the bank"],
  ["private_card_pay", "Payment to a private person's card or phone number"],
  ["easy_money", "Easy money, no experience needed, passive income"],
  ["crypto_forex", "Crypto, forex, trading bot, arbitrage, investment club"],
  ["messenger_only", "Communication only via DM / messenger"],
  ["loan_advance", "Explicit request to pay a fee or insurance before loan disbursement. Exclude warnings, negations and fees deducted from proceeds."],
  ["loan_pressure", "Loan with no checks, guaranteed approval"],
  ["licence_claim", "Names a regulator (ARDFM) licence or licence number"],
  ["official_installment", "Official interest-free installment (0-0-12) via a bank app or shop"],
  ["deposit_insurance", "Deposit insured by the deposit guarantee fund"],
  ["contract", "Written contract and full annual effective rate disclosed"],
  ["official_job", "Official employment: contract, office interview, job site"],
];
const LLM_FEATURE_IDS = CATALOG_ENTRIES.map(([id]) => id);
const CATALOG = CATALOG_ENTRIES.map(([id, d]) => `- ${id}: ${d}`).join("\n");

const SYSTEM = `You help young people in Kazakhstan check suspicious financial offers (Telegram/Instagram DMs, ads, SMS).
You are a feature extractor, not a judge. Read the offer text (Russian, Kazakh, English or a mix). It may have two parts:
what the user typed, and a transcription of a screenshot made by a separate step (it may contain reading errors and ${UNREADABLE} marks).
Report which of these features are clearly present, including paraphrases and slang:
${CATALOG}

Rules:
- Only report a feature if the offer actually says it. Do not guess. Warnings ("never tell anyone the code") are not requests.
- For every feature give "quote": the exact words from the text that prove it, copied character for character (3 to 15 words). A feature without an exact quote will be thrown away by an automatic check.
- "summary" is one short sentence in the requested language that says what is being offered, without judging it.`;

const TRANSCRIBE_SYSTEM = `You transcribe screenshots of messages and ads. Copy the visible text exactly as written, in its original language
(Russian, Kazakh, English or a mix), keeping line breaks, @handles, phone numbers, links, amounts and percent signs.
Do not translate, summarise, correct spelling or add anything. Where a word cannot be read, write ${UNREADABLE} instead of guessing.
"legibility": "good" if almost everything is readable, "partial" if some words are unclear, "poor" if most of it is unreadable or there is no text.`;

const TRANSCRIBE_SCHEMA = {
  type: "object",
  properties: { text: { type: "string" }, legibility: { type: "string", enum: ["good", "partial", "poor"] } },
  required: ["text", "legibility"],
  additionalProperties: false,
} as const;

const SCHEMA = {
  type: "object",
  properties: {
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string", enum: LLM_FEATURE_IDS }, quote: { type: "string" } },
        required: ["id", "quote"],
        additionalProperties: false,
      },
    },
    summary: { type: "string" },
  },
  required: ["findings", "summary"],
  additionalProperties: false,
} as const;

const LANG_NAME: Record<string, string> = { kk: "Kazakh", ru: "Russian", en: "English" };
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

type Body = { text?: string; /** Screenshot text the browser read itself; sent instead of the image. */ shotText?: string; image?: { data: string; mediaType: string }; lang?: string };

export async function POST(request: Request): Promise<Response> {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.slice(0, 4000) : "";
  const shotText = typeof body.shotText === "string" ? body.shotText.slice(0, 3000) : "";
  const image = shotText ? undefined : body.image;
  if (!text && !image && !shotText) return Response.json({ error: "text or image required" }, { status: 400 });
  if (image && (!IMAGE_TYPES.includes(image.mediaType as ImageType) || image.data.length > 7_000_000)) {
    return Response.json({ error: "bad image" }, { status: 400 });
  }
  const lang = LANG_NAME[body.lang ?? "ru"] ?? "Russian";

  /** One structured-output call; returns the parsed JSON. */
  const call = async <T,>(system: string, schema: { [key: string]: unknown }, content: Anthropic.Beta.BetaContentBlockParam[]): Promise<T> => {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content }],
    });
    if (response.stop_reason === "refusal") throw new Refused();
    return JSON.parse(response.content.map((b) => (b.type === "text" ? b.text : "")).join("")) as T;
  };

  // Stage 2: screenshot → text. Image only; it does not see the feature catalog.
  const transcribe = image
    ? async (): Promise<Transcription> => {
        const t = await call<Transcription>(TRANSCRIBE_SYSTEM, TRANSCRIBE_SCHEMA, [
          { type: "image", source: { type: "base64", media_type: image.mediaType as ImageType, data: image.data } },
          { type: "text", text: "Transcribe the text in this screenshot." },
        ]);
        return { text: String(t.text ?? "").slice(0, 3000), legibility: t.legibility === "good" || t.legibility === "partial" ? t.legibility : "poor" };
      }
    : undefined;

  // Stage 4: text only. `remark` is the code-written note of the second pass.
  const extract = async (sources: Sources, remark?: string): Promise<Raw> => {
    const parts = [`Language for summary: ${lang}.`];
    if (sources.userText) parts.push(`Typed by the user:\n${sources.userText}`);
    if (sources.screenshot) parts.push(`Transcription of the screenshot (separate step, may contain reading errors):\n${sources.screenshot}`);
    if (remark) parts.push(remark);
    const parsed = await call<Raw>(SYSTEM, SCHEMA, [{ type: "text", text: parts.join("\n\n") }]);
    return { summary: String(parsed.summary ?? ""), findings: Array.isArray(parsed.findings) ? parsed.findings : [] };
  };

  try {
    const r = await runPipeline({ transcribe, extract }, text, new Set(LLM_FEATURE_IDS), shotText);
    return Response.json({
      status: r.status,
      transcript: r.transcript,
      quality: r.quality ?? null,
      summary: r.summary,
      evidence: r.verified,
      // Kept for older clients: ids and id → quote.
      features: r.verified.map((f) => f.id),
      quotes: Object.fromEntries(r.verified.map((f) => [f.id, f.quote])),
      claimed: r.claimed,
      passes: r.passes,
    });
  } catch (err) {
    if (err instanceof Refused) return Response.json({ error: "refused" }, { status: 502 });
    if (err instanceof SyntaxError) return Response.json({ error: "bad model output" }, { status: 502 });
    if (err instanceof Anthropic.RateLimitError) return Response.json({ error: "rate limited" }, { status: 429 });
    if (err instanceof Anthropic.APIError) return Response.json({ error: "upstream" }, { status: 502 });
    return Response.json({ error: "internal" }, { status: 500 });
  }
}

class Refused extends Error {}
