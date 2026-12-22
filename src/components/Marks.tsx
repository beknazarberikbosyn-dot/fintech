// Pecked marks: every graphic in Saq is built from struck dots.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Verdict } from "../lib/engine";

/** "safe" is only for the trainer and simulator (a right answer, enough money), never for an offer. */
export type Tone = Verdict | "safe";

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Logo: an open eye pecked into stone. Saq = "vigilant". */
export function EyeMark({ size = 30 }: { size?: number }) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const t = (i / 10) * Math.PI;
    const x = 4 + 28 * (i / 10);
    pts.push([x, 18 - Math.sin(t) * 10]);
    if (i > 0 && i < 10) pts.push([x, 18 + Math.sin(t) * 10]);
  }
  return (
    <svg width={size} height={(size * 36) / 36} viewBox="0 0 36 36" aria-hidden="true">
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={1.55} fill="currentColor" />
      ))}
      <circle cx={18} cy={18} r={4.6} fill="var(--check)" />
    </svg>
  );
}

/** Deterministic "hammer order" so the same score strikes the same way. */
function strikeOrder(n: number, seed: number): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  let s = seed || 1;
  for (let i = n - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

/** Group tones: the top reason strikes in full colour, the next ones fainter. */
export const GROUP_OPACITY = [1, 0.66, 0.42];

/**
 * The score as a 10×10 field. Struck dots fill row by row, so 67 reads as six
 * full rows and seven more: the number is countable. Dots are grouped by
 * reason, in the order of the reasons listed under the verdict, so every
 * strike belongs to a cause. They arrive in a random hammer order over
 * ~650 ms, once the field is actually on screen.
 */
export function DotField({
  score,
  verdict,
  groups = [],
  size = 260,
  animateKey,
  label,
}: {
  score: number | null;
  verdict?: Verdict;
  /** Dots per reason, in reason order; the remainder is struck in a neutral tone. */
  groups?: number[];
  size?: number;
  animateKey?: string | number;
  label?: string;
}) {
  const n = score ?? 0;
  const order = useMemo(() => strikeOrder(n, n * 7919 + 17), [n]);
  const delay = useMemo(() => {
    const d = new Array(100).fill(0);
    const total = Math.min(650, 120 + n * 6);
    order.forEach((cell, k) => (d[cell] = Math.round((k / Math.max(1, n)) * total)));
    return d;
  }, [order, n]);
  const ref = useRef<SVGSVGElement>(null);
  // "waiting" = a new score arrived but the field is not on screen yet.
  const [phase, setPhase] = useState<"still" | "waiting" | "striking">("still");
  useEffect(() => {
    if (score === null || !n || prefersReducedMotion()) return setPhase("still");
    setPhase("waiting");
    const el = ref.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      setPhase("striking");
      timer = setTimeout(() => setPhase("still"), 1000);
    };
    if (!el || typeof IntersectionObserver === "undefined") {
      start();
      return () => clearTimeout(timer);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.intersectionRatio >= 0.6)) {
          io.disconnect();
          start();
        }
      },
      { threshold: [0, 0.6, 1] },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(timer);
    };
  }, [animateKey, score, n]);

  const color = verdict ? `var(--${verdict})` : "var(--mark)";
  const toneOf = useMemo(() => {
    const t: { fill: string; opacity: number }[] = [];
    groups.forEach((count, g) => {
      for (let k = 0; k < count; k++) t.push({ fill: color, opacity: GROUP_OPACITY[g] ?? 0.42 });
    });
    while (t.length < n) t.push({ fill: groups.length ? "var(--mark-3)" : color, opacity: 1 });
    return t;
  }, [groups, n, color]);

  const step = 10;
  return (
    <svg
      ref={ref}
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={label}
      className={"dot-field " + phase}
      style={{ display: "block", maxWidth: "100%", height: "auto" }}
    >
      {Array.from({ length: 100 }, (_, i) => {
        const x = (i % 10) * step + step / 2;
        const y = Math.floor(i / 10) * step + step / 2;
        const struck = i < n;
        return struck ? (
          <circle
            key={`${animateKey}-${i}`}
            className={"dot-struck" + (phase === "striking" ? " animate" : "")}
            style={phase === "striking" ? { animationDelay: `${delay[i]}ms` } : undefined}
            cx={x}
            cy={y}
            r={2.9}
            fill={toneOf[i].fill}
            fillOpacity={toneOf[i].opacity}
          />
        ) : (
          <circle key={i} cx={x} cy={y} r={1.25} fill="var(--mark-a22)" />
        );
      })}
    </svg>
  );
}

/** A row of struck dots for one reason's contribution. */
export function DotBar({ value, max = 4, dots = 16, tone = "var(--v, var(--mark))", opacity = 1 }: { value: number; max?: number; dots?: number; tone?: string; opacity?: number }) {
  const filled = Math.max(1, Math.round((Math.min(Math.abs(value), max) / max) * dots));
  return (
    <svg viewBox={`0 0 ${dots * 8} 8`} width={dots * 8} height={8} aria-hidden="true" style={{ display: "block", maxWidth: "100%" }}>
      {Array.from({ length: dots }, (_, i) => (
        <circle key={i} cx={4 + i * 8} cy={4} r={i < filled ? 2.9 : 1.1} fill={i < filled ? tone : "var(--mark-a22)"} fillOpacity={i < filled ? opacity : 1} />
      ))}
    </svg>
  );
}

/** Verdict glyphs, drawn in the same dot language (never colour alone). */
export function VerdictGlyph({ verdict, size = 28 }: { verdict: Tone; size?: number }) {
  const dots: [number, number][] =
    verdict === "safe"
      ? [[6, 15], [9, 18], [12, 21], [16, 17], [20, 13], [24, 9]]
      : verdict === "clear"
        ? [[6, 11], [11, 11], [16, 11], [21, 11], [26, 11], [6, 19], [11, 19], [16, 19], [21, 19], [26, 19]]
      : verdict === "unknown"
        ? [[10, 9], [13, 6], [18, 6], [21, 9], [20, 13], [16, 16], [16, 24]]
      : verdict === "check"
        ? [[4, 15], [8, 11], [13, 9], [18, 9], [23, 11], [27, 15], [8, 19], [13, 21], [18, 21], [23, 19]]
        : [[6, 15], [10, 15], [14, 15], [18, 15], [22, 15], [26, 15]];
  return (
    <svg width={size} height={size} viewBox="0 0 32 30" aria-hidden="true">
      {verdict === "stop" && <circle cx={16} cy={15} r={13} fill="none" stroke="currentColor" strokeWidth={2.2} strokeDasharray="0.1 4.2" strokeLinecap="round" />}
      {dots.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={2.1} fill="currentColor" />
      ))}
      {verdict === "check" && <circle cx={15.5} cy={15} r={3.2} fill="currentColor" />}
    </svg>
  );
}

/* Small UI icons, one stroke family (1.75px, round caps). */
type IconName = "image" | "arrow" | "menu" | "close" | "phone" | "shield" | "spark" | "refresh";
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const p = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "image":
      return (
        <svg {...p}>
          <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
          <circle cx="9" cy="10" r="1.6" />
          <path d="M20.5 16l-4.5-4.5L7 19.5" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...p}>
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      );
    case "menu":
      return (
        <svg {...p}>
          <path d="M4 8h16M4 16h16" />
        </svg>
      );
    case "close":
      return (
        <svg {...p}>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      );
    case "phone":
      return (
        <svg {...p}>
          <path d="M5 4.5h3.5l1.8 4.3-2.2 1.4a11 11 0 005.7 5.7l1.4-2.2 4.3 1.8V19a1.5 1.5 0 01-1.6 1.5A15.5 15.5 0 013.5 6.1 1.5 1.5 0 015 4.5z" />
        </svg>
      );
    case "shield":
      return (
        <svg {...p}>
          <path d="M12 3.5l7 2.8v5.4c0 4.3-3 7.6-7 8.8-4-1.2-7-4.5-7-8.8V6.3z" />
        </svg>
      );
    case "spark":
      return (
        <svg {...p}>
          <path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5l2.5 2.5M15 15l2.5 2.5M17.5 6.5L15 9M9 15l-2.5 2.5" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...p}>
          <path d="M19.5 12a7.5 7.5 0 11-2.2-5.3M19.5 4.5v4.2h-4.2" />
        </svg>
      );
  }
}
