// The screenshot before it is sent: the user paints over names and numbers.
// What leaves the device is this canvas, re-encoded: the paint is in the
// pixels, and the file's metadata (place, time, phone) is gone.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useT } from "../i18n";

const MAX_SIDE = 1400;

function paint(c: HTMLCanvasElement, img: HTMLImageElement) {
  const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
}

function encode(c: HTMLCanvasElement) {
  const s = c.toDataURL("image/jpeg", 0.88);
  return { data: s.slice(s.indexOf(",") + 1), mediaType: "image/jpeg" };
}

/** Same re-encoding without a preview, for "send right away". */
export async function encodeImage(file: Blob): Promise<{ data: string; mediaType: string } | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    paint(c, img);
    return encode(c);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type RedactHandle = { image: () => { data: string; mediaType: string } | null };

export const Redact = forwardRef<RedactHandle, { file: Blob; alt: string }>(function Redact({ file, alt }, ref) {
  const { t } = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const source = useRef<HTMLImageElement | null>(null);
  const last = useRef<[number, number] | null>(null);
  const [painted, setPainted] = useState(false);

  const draw = () => {
    const c = canvas.current;
    const img = source.current;
    if (!c || !img) return;
    paint(c, img);
    setPainted(false);
  };

  useEffect(() => {
    let dead = false;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (dead) return;
      source.current = img;
      draw();
    };
    img.src = url;
    return () => {
      dead = true;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useImperativeHandle(ref, () => ({
    image: () => {
      const c = canvas.current;
      if (!c || !source.current) return null;
      return encode(c);
    },
  }));

  const at = (e: React.PointerEvent): [number, number] => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height];
  };
  const stroke = (p: [number, number]) => {
    const c = canvas.current!;
    const g = c.getContext("2d")!;
    const from = last.current ?? p;
    g.strokeStyle = "#000";
    g.lineCap = "round";
    g.lineWidth = Math.max(18, c.width * 0.045);
    g.beginPath();
    g.moveTo(from[0], from[1]);
    g.lineTo(p[0] + 0.01, p[1]);
    g.stroke();
    last.current = p;
    setPainted(true);
  };

  return (
    <div className="redact">
      <p className="label">{t.flow.privacy.imageWarn}</p>
      <canvas
        ref={canvas}
        role="img"
        aria-label={alt}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = null;
          stroke(at(e));
        }}
        onPointerMove={(e) => e.buttons > 0 && last.current && stroke(at(e))}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
      />
      {painted && (
        <button type="button" className="link-btn text" onClick={draw}>
          {t.flow.privacy.undo}
        </button>
      )}
    </div>
  );
});
