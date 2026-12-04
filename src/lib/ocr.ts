// Optional on-device text recognition for screenshots, used as an INDEPENDENT
// second reading: quotes the AI found only in its screenshot transcription
// are cross-checked against it (ocrAgreement in verify.ts).
//
// Uses the browser's Shape Detection API (TextDetector) when it exists. No
// library is added: a WASM OCR with Russian and Kazakh language data would be
// several megabytes, too heavy for village mobile networks. Where TextDetector
// is missing (most browsers today), this returns null and Saq says nothing
// about OCR; screenshot evidence then keeps its lower confidence.

type DetectedText = { rawValue: string; boundingBox: DOMRectReadOnly };
type TextDetectorCtor = new () => { detect(image: ImageBitmapSource): Promise<DetectedText[]> };

export function ocrAvailable(): boolean {
  return typeof window !== "undefined" && "TextDetector" in window && typeof createImageBitmap === "function";
}

export async function ocrImage(file: Blob): Promise<string | null> {
  if (!ocrAvailable()) return null;
  try {
    const Detector = (window as unknown as { TextDetector: TextDetectorCtor }).TextDetector;
    const bitmap = await createImageBitmap(file);
    const blocks = await new Detector().detect(bitmap);
    bitmap.close?.();
    // Top-to-bottom, left-to-right reading order.
    blocks.sort((a, b) => a.boundingBox.top - b.boundingBox.top || a.boundingBox.left - b.boundingBox.left);
    const text = blocks.map((b) => b.rawValue).join("\n").trim();
    return text || null;
  } catch {
    return null;
  }
}
