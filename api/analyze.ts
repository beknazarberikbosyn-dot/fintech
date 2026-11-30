// Vercel Function: LLM feature extractor for Saq.
// The model does NOT give the verdict. It reads messy text or a screenshot and
// returns which known risk features are present, each with the exact words that
// prove it. Code (src/lib/verify.ts) checks every quote against the real text,
// sends the model back once if some quotes do not exist, and keeps the better
// answer. Max two passes. The score is computed by the JS engine in the browser,
// so every point stays explainable. The key lives only in ANTHROPIC_API_KEY.
import Anthropic from "@anthropic-ai/sdk";
import { runChain, type Raw } from "../src/lib/verify";

const client = new Anthropic();

// Mirror of LLM_FEATURE_IDS in src/lib/features.ts (checked by `npm run eval`).
// Kept inline so the function has no imports from the browser bundle.
export const CATALOG_ENTRIES: [string, string][] = [
  ["card_rent", "Asks to rent / hand over / sell your bank card"],
  ["sms_code", "Asks for a code from an SMS"],
  ["transit", "Receive transfers on your card and pass them on / cash them out"],
  ["remote_access", "Asks to install an app or share your screen"],
  ["impersonation", "Pretends to be a bank, its security team or the police"],
  ["docs_request", "Asks for a photo of ID / passport / selfie with ID / IIN"],
  ["card_details", "Asks for card number, expiry date or CVV"],
  ["prize", "Says you won a prize or a draw"],
  ["high_return", "Promises returns far above a bank deposit, doubling money"],
  ["guaranteed", "Guaranteed or risk-free income"],
  ["recruit", "Pays for inviting friends / referrals"],
  ["entry_fee", "Asks you to pay first: entry fee, starter pack, training, activation"],
  ["urgency", "Rushes you: today only, few places left, hurry"],
  ["secrecy", "Asks you not to tell anyone, parents or the bank"],
  ["private_card_pay", "Payment to a private person's card or phone number"],
  ["easy_money", "Easy money, no experience needed, passive income"],
  ["crypto_forex", "Crypto, forex, trading bot, arbitrage, investment club"],
  ["messenger_only", "Communication only via DM / messenger"],
  ["loan_pressure", "Loan with no checks, guaranteed approval"],
  ["licensed", "Names a licensed bank or a regulator licence"],
  ["official_installment", "Official interest-free installment (0-0-12) via a bank app or shop"],
  ["deposit_insurance", "Deposit insured by the deposit guarantee fund"],
  ["contract", "Written contract and full annual effective rate disclosed"],
  ["official_job", "Official employment: contract, office interview, job site"],
];
const LLM_FEATURE_IDS = CATALOG_ENTRIES.map(([id]) => id);
const CATALOG = CATALOG_ENTRIES.map(([id, d]) => `- ${id}: ${d}`).join("\n");

const SYSTEM = `You help young people in Kazakhstan check suspicious financial offers (Telegram/Instagram DMs, ads, SMS).
You are a feature extractor, not a judge. Read the offer (text and/or screenshot; Russian, Kazakh, English or a mix)
and report which of these features are clearly present, including paraphrases and slang:
${CATALOG}

Rules:
- Only report a feature if the offer actually says it. Do not guess.
- For every feature give "quote": the exact words from the offer that prove it, copied character for character (3 to 15 words). A feature without an exact quote will be thrown away by an automatic check.
- "transcript" is the offer text exactly as written (for screenshots: what you read in the image), max 1500 characters.
- "summary" is one short sentence in the requested language that says what is being offered, without judging it.`;

const SCHEMA = {
  type: "object",
  properties: {
    transcript: { type: "string" },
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
  required: ["transcript", "findings", "summary"],
  additionalProperties: false,
} as const;

const LANG_NAME: Record<string, string> = { kk: "Kazakh", ru: "Russian", en: "English" };
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

type Body = { text?: string; image?: { data: string; mediaType: string }; lang?: string };

export async function POST(request: Request): Promise<Response> {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.slice(0, 4000) : "";
  const image = body.image;
  if (!text && !image) return Response.json({ error: "text or image required" }, { status: 400 });
  if (image && (!IMAGE_TYPES.includes(image.mediaType as ImageType) || image.data.length > 7_000_000)) {
    return Response.json({ error: "bad image" }, { status: 400 });
  }
  const lang = LANG_NAME[body.lang ?? "ru"] ?? "Russian";

  // One model call. `remark` is the code-written note of the second pass.
  const transport = async (remark?: string): Promise<Raw> => {
    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    if (image) {
      content.push({ type: "image", source: { type: "base64", media_type: image.mediaType as ImageType, data: image.data } });
    }
    content.push({
      type: "text",
      text: `Language for summary: ${lang}.\n\nOffer:\n${text || "(see screenshot)"}` + (remark ? `\n\n${remark}` : ""),
    });
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content }],
    });
    if (response.stop_reason === "refusal") throw new Refused();
    const raw = response.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const parsed = JSON.parse(raw) as Raw;
    return {
      transcript: String(parsed.transcript ?? "").slice(0, 1500),
      summary: String(parsed.summary ?? ""),
      findings: Array.isArray(parsed.findings) ? parsed.findings : [],
    };
  };

  try {
    const checked = await runChain(transport, text, Boolean(image), new Set(LLM_FEATURE_IDS));
    return Response.json({
      transcript: checked.transcript,
      summary: checked.summary,
      features: checked.verified.map((f) => f.id),
      quotes: Object.fromEntries(checked.verified.map((f) => [f.id, f.quote])),
      claimed: checked.claimed,
      passes: checked.passes,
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
