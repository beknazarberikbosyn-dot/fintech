// Everything stays on the device (localStorage). Nothing about the user is sent
// anywhere except the offer text when they explicitly ask the AI layer to read it.

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem("saq:" + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save<T>(key: string, value: T): void {
  try {
    localStorage.setItem("saq:" + key, JSON.stringify(value));
  } catch {
    /* private mode or quota: the app keeps working without persistence */
  }
}

export type TrainerProgress = {
  /** chatId → points earned on the best attempt */
  best: Record<string, number>;
  className: string;
};

export const emptyProgress: TrainerProgress = { best: {}, className: "" };
