// Client for the LLM feature extractor (api/analyze.ts).
// On GitHub Pages there is no /api, so set VITE_API_BASE to a Vercel deployment;
// without it (or offline) Saq silently stays on rules.
import type { Lang } from "./features";

export type AiResult = { transcript: string; features: string[]; summary: string };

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
