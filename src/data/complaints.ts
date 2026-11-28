// SYNTHETIC complaint base for the demo. No real accounts or numbers.
// Each record says in which reported schemes a contact appeared.
// A contact seen in several *different* schemes is a hub — a simplified
// graph signal (one person running many scripts).

export type Complaint = {
  contact: string; // normalized: "@handle" or "+7XXXXXXXXXX"
  schemes: string[]; // scheme ids
  reports: number;
};

export const COMPLAINTS: Complaint[] = [
  { contact: "@easy_tenge_job", schemes: ["card-rent-17", "card-rent-22", "job-fee-03"], reports: 41 },
  { contact: "@invest_qazaq", schemes: ["pyramid-08", "pyramid-11"], reports: 26 },
  { contact: "@kaspi_support_kz", schemes: ["phish-02", "phish-05", "phish-09", "card-rent-22"], reports: 63 },
  { contact: "@crypto_bota", schemes: ["pyramid-11"], reports: 7 },
  { contact: "@zharnama_bot", schemes: ["job-fee-03"], reports: 4 },
  { contact: "@stipendia_plus", schemes: ["card-rent-17", "loan-04"], reports: 12 },
  { contact: "+77001234567", schemes: ["phish-02", "phish-05"], reports: 18 },
  { contact: "+77775550011", schemes: ["card-rent-22", "pyramid-08", "loan-04"], reports: 22 },
  { contact: "+77089990001", schemes: ["loan-04"], reports: 3 },
];

export function normalizeContact(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (s.startsWith("@")) return s;
  const digits = s.replace(/\D/g, "");
  if (digits.length === 11 && (digits[0] === "7" || digits[0] === "8")) return "+7" + digits.slice(1);
  if (digits.length === 10) return "+7" + digits;
  return s;
}

/** Finds @handles and KZ phone numbers in free text. */
export function extractContacts(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/@[a-z0-9_]{4,32}/gi)) out.add(normalizeContact(m[0]));
  for (const m of text.matchAll(/(?:\+7|8)[\s(-]*7\d{2}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}/g)) {
    out.add(normalizeContact(m[0]));
  }
  return [...out];
}

export function lookupContacts(contacts: string[]): Complaint[] {
  const set = new Set(contacts.map(normalizeContact));
  return COMPLAINTS.filter((c) => set.has(c.contact));
}
