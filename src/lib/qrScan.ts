/**
 * Does this QR canvas scan back to `text`? Checked the way a phone sees it:
 * downscaled to a camera-like size, then read by the browser's own detector
 * (BarcodeDetector, where it exists) or jsQR, lazy-loaded on first check.
 * Either reader succeeding counts. Runs entirely on the device.
 */

const SCAN_PX = 480;

interface Detector {
  detect(src: CanvasImageSource): Promise<{ rawValue: string }[]>;
}

let native: Detector | null | undefined;

function nativeDetector(): Detector | null {
  if (native !== undefined) return native;
  const Ctor = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  try {
    native = Ctor ? new Ctor({ formats: ["qr_code"] }) : null;
  } catch {
    native = null;
  }
  return native;
}

export async function qrScans(canvas: HTMLCanvasElement, text: string): Promise<boolean> {
  const c = document.createElement("canvas");
  c.width = c.height = SCAN_PX;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, SCAN_PX, SCAN_PX);

  const det = nativeDetector();
  if (det) {
    try {
      if ((await det.detect(c)).some((r) => r.rawValue === text)) return true;
    } catch {
      /* unsupported format on this platform: fall through to jsQR */
    }
  }
  const { default: jsQR } = await import("jsqr");
  return jsQR(ctx.getImageData(0, 0, SCAN_PX, SCAN_PX).data, SCAN_PX, SCAN_PX)?.data === text;
}
