// Client for the LLM feature extractor (api/analyze.ts).
// On GitHub Pages there is no /api, so set VITE_API_BASE to a Vercel deployment;
// without it (or offline) Saq silently stays on rules.
import type { Lang } from "./features";

export type AiResult = {
  transcript: string;
  /** Feature ids whose quote the server verified against the text. */
  features: string[];
  /** id → the exact words that prove it. */
  quotes: Record<string, string>;
  summary: string;
  /** How many findings the model claimed, before the quote check. */
  claimed: number;
  passes: 1 | 2;
};

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

export async function aiExtract(
  input: { text?: string; image?: { data: string; mediaType: string } },
  lang: Lang,
  signal?: AbortSignal,
): Promise<AiResult | null> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
  try {
    const res = await fetch(`${BASE}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, lang }),
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as AiResult;
    return Array.isArray(data.features) ? data : null;
  } catch {
    return null;
  }
}

export function fileToBase64(file: File): Promise<{ data: string; mediaType: string }> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result);
      resolve({ data: s.slice(s.indexOf(",") + 1), mediaType: file.type || "image/png" });
    };
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}
