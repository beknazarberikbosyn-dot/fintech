// Personal data is removed on the device BEFORE anything is sent to the AI.
// The index never needs it: the complaint base is checked locally, on the
// original text. Web addresses keep their domain (a look-alike domain is a
// warning sign) but lose the path, which may carry a personal token.

export type MaskKind = "card" | "iin" | "iban" | "phone" | "email" | "handle" | "code" | "link";
export type Masked = { text: string; counts: Partial<Record<MaskKind, number>>; total: number };

const RULES: [MaskKind, RegExp, string | ((m: string, ...g: string[]) => string)][] = [
  ["email", /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+\.[\p{L}.]{2,}/giu, "[email]"],
  ["iban", /\bKZ\s?\d{2}(?:\s?[A-Z0-9]){16}\b/gi, "[IBAN]"],
  ["card", /\b\d{4}(?:[\s-]?\d{4}){3}\b/g, "[карта]"],
  ["phone", /(?:\+7|\b8|\b7)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}\b/g, "[телефон]"],
  ["iin", /\b\d{12}\b/g, "[ИИН]"],
  ["code", /((?:код|кода|коды|кодты|cvv2?|cvc2?|пин|pin|code|otp)[^\d\n]{0,12})\d{3,8}\b/giu, (_m, before) => `${before}[цифры]`],
  ["link", /\b((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,})\/[^\s]+/gi, (_m, host) => `${host}/…`],
  ["handle", /@[a-z0-9_]{4,32}/gi, "[аккаунт]"],
];

export function maskPersonal(text: string): Masked {
  const counts: Masked["counts"] = {};
  let out = text;
  for (const [kind, rx, to] of RULES) {
    out = out.replace(rx, (...args) => {
      counts[kind] = (counts[kind] ?? 0) + 1;
      return typeof to === "string" ? to : to(args[0] as string, ...(args.slice(1) as string[]));
    });
  }
  return { text: out, counts, total: Object.values(counts).reduce((s, n) => s + (n ?? 0), 0) };
}
