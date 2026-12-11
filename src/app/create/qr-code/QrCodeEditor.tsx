"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BrandMark } from "@/components/BrandMark";
import { GRADIENT_TEXTURES, renderGradient } from "@/lib/gradient";
import { qrScans } from "@/lib/qrScan";
import {
  QR_EYES,
  QR_FOCUS,
  QR_LOGO_SCALE,
  QR_MODULES,
  QR_MARGIN,
  QR_RANGES,
  QR_SIZES,
  defaultQr,
  drawQr,
  parseQr,
  pictureLayer,
  qrColorWarning,
  qrLayout,
  qrMatrix,
  qrSvg,
  type QrEcc,
  type QrLogo,
  type QrPhoto,
  type QrSettings,
} from "@/lib/qr";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { AlertTriangle, Check, Copy, Download, ImagePlus, RotateCcw, Upload, X } from "lucide-react";

const STORAGE_KEY = "qr-code";

const chip = (active: boolean) =>
  cn(
    "rounded-md border px-2 py-1.5 text-xs font-medium transition-colors duration-120",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "hairline text-muted-foreground hover:bg-secondary hover:text-foreground"
  );

const kicker = "mb-2 block font-mono text-2xs font-medium uppercase tracking-wider text-muted-foreground";
const field = "w-full rounded-md border border-input bg-background px-3 text-sm";
const ghostBtn =
  "inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border hairline text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-50";

const ECC: { id: QrEcc; hint: string }[] = [
  { id: "L", hint: "7%" },
  { id: "M", hint: "15%" },
  { id: "Q", hint: "25%" },
  { id: "H", hint: "30%" },
];

/** Texture resolution: it sits under the dots, so finer detail never shows. */
const ART_PX = 1024;

/**
 * Renders a texture look as a square canvas of `px` size. `soften` blurs it a
 * touch: fine texture between the dots can read as modules and trip simpler
 * decoders; a slight blur keeps the look and scans.
 */
const renderArt = (name: string, px: number, soften = false) => {
  const look = GRADIENT_TEXTURES.find((t) => t.name === name);
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const ctx = c.getContext("2d");
  if (look && ctx) {
    ctx.putImageData(new ImageData(renderGradient({ ...look.settings, width: px, height: px }, px, px), px, px), 0, 0);
    if (soften) {
      ctx.filter = `blur(${px / 400}px)`;
      ctx.drawImage(c, 0, 0);
      ctx.filter = "none";
    }
  }
  return c;
};

type Range = keyof typeof QR_RANGES;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const times = (v: number) => `${v.toFixed(2)}×`;
const signed = (v: number) => `${Math.round(v)}%`;

const swatch = (active: boolean) =>
  cn(
    "flex aspect-square items-center justify-center rounded-md border bg-muted bg-cover bg-center text-muted-foreground transition-colors duration-120",
    active ? "border-primary ring-1 ring-primary" : "hairline hover:border-primary"
  );

/** Reads an image file into a loaded <img> and its data URL. */
const readImage = (file: File, done: (img: HTMLImageElement, src: string) => void) => {
  if (!file.type.startsWith("image/")) return toast.error("That file isn't an image");
  const reader = new FileReader();
  reader.onload = (ev) => {
    const src = ev.target?.result;
    if (typeof src !== "string") return;
    const img = new window.Image();
    img.onload = () => done(img, src);
    img.onerror = () => toast.error("Couldn't load that image");
    img.src = src;
  };
  reader.readAsDataURL(file);
};

const loadSettings = (): QrSettings => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? parseQr(JSON.parse(raw)) : defaultQr;
  } catch {
    return defaultQr;
  }
};

export default function QrCodeEditor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [s, setS] = useState<QrSettings>(defaultQr);
  const [loaded, setLoaded] = useState(false);
  // In memory only — the logo is never persisted (same rule as Watermark's logo).
  const [logo, setLogo] = useState<{ img: HTMLImageElement; meta: QrLogo } | null>(null);
  // The texture only changes with its look, so it's rendered once per pick.
  const [art, setArt] = useState<HTMLCanvasElement | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  // Picture mode: the user's image under the code (in memory only, like the logo). Wins over a texture.
  const [photo, setPhoto] = useState<{ img: HTMLImageElement; meta: QrPhoto } | null>(null);
  const [outline, setOutline] = useState(true);
  const [scan, setScan] = useState<"checking" | "ok" | "fail">("checking");

  const set = <K extends keyof QrSettings>(k: K, v: QrSettings[K]) => setS((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    setS(loadSettings());
    setLoaded(true);
    setThumbs(Object.fromEntries(GRADIENT_TEXTURES.map((t) => [t.name, renderArt(t.name, 64).toDataURL()])));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    setArt(s.backdrop ? renderArt(s.backdrop, ART_PX, true) : null);
  }, [s.backdrop, loaded]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      /* storage full or blocked — settings just won't persist */
    }
  }, [s, loaded]);

  const matrix = useMemo(() => qrMatrix(s.text, s.ecc), [s.text, s.ecc]);
  const n = matrix?.length ?? 0;
  const { total, off } = qrLayout(n, s);
  const src = photo
    ? { img: photo.img, w: photo.meta.width, h: photo.meta.height }
    : art && { img: art, w: ART_PX, h: ART_PX };
  const layerPx = n ? Math.round((s.size * n) / total) : 0;
  const layer = useMemo(
    () => (src && layerPx ? pictureLayer(src.img, src.w, src.h, s, layerPx) : null),
    // Only the picture settings matter; listing them keeps text edits from re-rendering the picture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [src?.img, layerPx, s.bg, s.zoom, s.panX, s.panY, s.brightness, s.contrast, s.saturation, s.opacity]
  );
  const warning =
    qrColorWarning(s.fg, s.bg) ??
    (s.gradient ? qrColorWarning(s.fg2, s.bg) : null) ??
    (logo && (s.ecc === "L" || s.ecc === "M")
      ? "A logo hides part of the code — use error correction Q or H so it still scans."
      : null);
  const error = !s.text
    ? "Enter some text or a URL."
    : !matrix
      ? `Too long for a QR code at level ${s.ecc} — shorten it or pick a lower error-correction level.`
      : null;

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx && matrix) drawQr(ctx, matrix, s, logo ?? undefined, layer ?? undefined);
  }, [matrix, s, logo, layer]);

  // Re-check scannability shortly after every change (debounced; drawing above runs first).
  useEffect(() => {
    if (!matrix) return;
    setScan("checking");
    let alive = true;
    const t = setTimeout(async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ok = await qrScans(canvas, s.text).catch(() => false);
      if (alive) setScan(ok ? "ok" : "fail");
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [matrix, s, logo, layer]);

  // SVGs without width/height report 0 — fall back to a square.
  const dims = (img: HTMLImageElement) => ({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });

  const onLogoFile = (file: File | undefined) => {
    if (!file) return;
    readImage(file, (img, src) => {
      setLogo((prev) => ({ img, meta: { src, ...dims(img), scale: prev?.meta.scale ?? 0.2 } }));
      if (s.ecc !== "H") {
        set("ecc", "H");
        toast.info("Error correction set to H so the code still scans with a logo");
      }
    });
  };

  const onPhotoFile = (file: File | undefined) => {
    if (!file) return;
    readImage(file, (img, src) => setPhoto({ img, meta: { src, ...dims(img) } }));
  };

  const toBlob = () =>
    new Promise<Blob>((resolve, reject) => {
      const canvas = canvasRef.current;
      if (!canvas) return reject(new Error("no canvas"));
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("export failed"))), "image/png");
    });

  const save = (blob: Blob, ext: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${site.name.toLowerCase()}-qr-${s.size}.${ext}`;
    a.click();
    // Revoking synchronously can cancel the download in Safari.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const downloadPng = async () => {
    try {
      save(await toBlob(), "png");
    } catch {
      toast.error("Export failed");
    }
  };

  const downloadSvg = () => {
    if (!matrix) return;
    const layerUrl = layer ? layer.toDataURL("image/jpeg", 0.92) : undefined;
    save(new Blob([qrSvg(matrix, s, logo?.meta, layerUrl)], { type: "image/svg+xml" }), "svg");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": toBlob() })]);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Your browser blocked copying images — use Download instead");
    }
  };

  const range = (k: Range, label: string, fmt: (v: number) => string, step = 1) => {
    const [lo, hi] = QR_RANGES[k];
    // Fractions slide in hundredths.
    const scale = hi <= 3 ? 100 : 1;
    return (
      <label key={k} className="block">
        <span className={cn(kicker, "mb-1 flex justify-between")}>
          {label}
          <span className="normal-case">{fmt(s[k])}</span>
        </span>
        <input
          type="range"
          min={lo * scale}
          max={hi * scale}
          step={step}
          value={Math.round(s[k] * scale)}
          onChange={(e) => set(k, Number(e.target.value) / scale)}
          onDoubleClick={() => set(k, defaultQr[k])}
          className="w-full accent-primary"
        />
      </label>
    );
  };

  const panel = (title: string, children: React.ReactNode) => (
    <details open className="group">
      <summary className={cn(kicker, "mb-0 cursor-pointer list-none select-none")}>
        <span className="inline-block w-3 transition-transform group-open:rotate-90">›</span>
        {title}
      </summary>
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </details>
  );

  // Subject area outline, in code units (preview only: drawn over the canvas, never exported).
  const fc = {
    x: off + n * (0.5 + s.fx / 100),
    y: off + n * (0.5 + s.fy / 100),
    rx: (n * s.fw) / 200,
    ry: (n * s.fh) / 200,
  };
  const outlineShape =
    s.focus === "ellipse" ? (
      <ellipse cx={fc.x} cy={fc.y} rx={fc.rx} ry={fc.ry} />
    ) : (
      <rect x={fc.x - fc.rx} y={fc.y - fc.ry} width={fc.rx * 2} height={fc.ry * 2} />
    );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <header className="flex h-14 shrink-0 items-center justify-between border-b hairline px-5">
        <BrandMark />
        <span className="text-sm text-muted-foreground">QR Code Generator</span>
        <ThemeToggle />
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-4 overflow-hidden bg-muted/60 p-4 md:p-6 lg:p-8">
          <div className="text-center">
            <h1 className="text-xl font-semibold tracking-tight text-foreground md:text-2xl">
              Turn your QR code into art.
            </h1>
            <p className="mt-1 hidden text-sm text-muted-foreground sm:block">
              Your photo or a texture inside the code, on a clean card. Checked to scan before you download.
            </p>
          </div>
          {matrix ? (
            <>
              <div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
                <div className="relative h-[min(100cqw,100cqh,28rem)] w-[min(100cqw,100cqh,28rem)]">
                  <canvas
                    ref={canvasRef}
                    width={s.size}
                    height={s.size}
                    aria-label="QR code preview"
                    className="block h-full w-full rounded-lg shadow-modal"
                  />
                  {layer && outline && s.focus !== "off" && (
                    <svg
                      aria-hidden="true"
                      viewBox={`0 0 ${total} ${total}`}
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      fill="none"
                    >
                      <g stroke="rgba(0,0,0,0.45)" strokeWidth={0.3}>
                        {outlineShape}
                      </g>
                      <g stroke="#fff" strokeWidth={0.15} strokeDasharray="0.6 0.5">
                        {outlineShape}
                      </g>
                    </svg>
                  )}
                </div>
              </div>
              <p
                role="status"
                className={cn(
                  "flex items-center gap-1.5 font-mono text-2xs font-medium uppercase tracking-wider",
                  scan === "fail" ? "text-destructive" : "text-muted-foreground"
                )}
              >
                {scan === "ok" && <Check className="h-3.5 w-3.5 text-primary" />}
                {scan === "fail" && <AlertTriangle className="h-3.5 w-3.5" />}
                {scan === "checking"
                  ? "Checking scan…"
                  : scan === "ok"
                    ? "Scans"
                    : layer
                      ? "Hard to read: raise scan protection or dot size"
                      : "Hard to read: raise contrast or error correction"}
              </p>
            </>
          ) : (
            <p className="max-w-xs text-center text-sm text-muted-foreground">{error}</p>
          )}
        </main>

        <aside className="max-h-96 shrink-0 overflow-y-auto border-t hairline lg:max-h-none lg:w-72 lg:border-l lg:border-t-0">
          <div className="flex h-full flex-col gap-5 p-4">
            <label className="block">
              <span className={kicker}>Text or URL</span>
              <textarea
                rows={4}
                maxLength={4000}
                value={s.text}
                onChange={(e) => set("text", e.target.value)}
                placeholder="https://example.com"
                className={cn(field, "resize-y py-2 leading-relaxed")}
              />
              {error && s.text && (
                <span role="alert" className="mt-1.5 block text-xs text-destructive">
                  {error}
                </span>
              )}
            </label>

            <div>
              <span className={kicker}>Modules</span>
              <div className="grid grid-cols-4 gap-1.5">
                {QR_MODULES.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={s.modules === o.id}
                    onClick={() => set("modules", o.id)}
                    className={cn(chip(s.modules === o.id), "px-1")}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <span className={cn(kicker, "mt-3")}>Corners</span>
              <div className="grid grid-cols-3 gap-1.5">
                {QR_EYES.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={s.eyes === o.id}
                    onClick={() => set("eyes", o.id)}
                    className={chip(s.eyes === o.id)}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className={kicker}>Picture inside the code</span>
              <div className="grid grid-cols-7 gap-1">
                <button
                  type="button"
                  aria-label="No picture"
                  aria-pressed={!src}
                  title="None"
                  onClick={() => {
                    setPhoto(null);
                    set("backdrop", "");
                  }}
                  className={swatch(!src)}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <label
                  title={photo ? "Change photo" : "Upload a photo"}
                  className={cn(swatch(!!photo), "cursor-pointer")}
                  style={photo ? { backgroundImage: `url(${photo.meta.src})` } : undefined}
                >
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label="Upload a photo"
                    onChange={(e) => {
                      onPhotoFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                    className="sr-only"
                  />
                  {!photo && <ImagePlus className="h-3.5 w-3.5" />}
                </label>
                {GRADIENT_TEXTURES.map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    aria-label={`${t.name} texture`}
                    aria-pressed={!photo && s.backdrop === t.name}
                    title={t.name}
                    onClick={() => {
                      setPhoto(null);
                      set("backdrop", t.name);
                    }}
                    className={swatch(!photo && s.backdrop === t.name)}
                    style={thumbs[t.name] ? { backgroundImage: `url(${thumbs[t.name]})` } : undefined}
                  />
                ))}
              </div>
            </div>

            {src && (
              <>
                {panel("Dots", [
                  range("dot", "Dot size", pct),
                  range("protect", "Scan protection", pct),
                  <p key="hint" className="text-xs text-muted-foreground">
                    Smaller dots and less protection show more picture; more of either scans more reliably.
                  </p>,
                ])}
                {panel("Subject", [
                  <p key="hint" className="text-xs text-muted-foreground">
                    Mark what matters in the picture. Dots get smaller there so it stays visible.
                  </p>,
                  <div key="shape" className="grid grid-cols-3 gap-1.5">
                    {QR_FOCUS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        aria-pressed={s.focus === o.id}
                        onClick={() => set("focus", o.id)}
                        className={chip(s.focus === o.id)}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>,
                  ...(s.focus === "off"
                    ? []
                    : [
                        range("focusDot", "Dots on the subject", pct),
                        range("fx", "Horizontal", signed),
                        range("fy", "Vertical", signed),
                        range("fw", "Width", signed),
                        range("fh", "Height", signed),
                        range("soft", "Soft edge", signed),
                        <label
                          key="outline"
                          className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground"
                        >
                          <input
                            type="checkbox"
                            checked={outline}
                            onChange={(e) => setOutline(e.target.checked)}
                            className="accent-primary"
                          />
                          Show outline (preview only)
                        </label>,
                      ]),
                ])}
                {panel("Adjust picture", [
                  range("zoom", "Zoom", times),
                  range("panX", "Position X", signed),
                  range("panY", "Position Y", signed),
                  range("brightness", "Brightness", times),
                  range("contrast", "Contrast", times),
                  range("saturation", "Saturation", times),
                  range("opacity", "Opacity", pct),
                ])}
              </>
            )}

            <div>
              <span className={kicker}>Error correction</span>
              <div className="grid grid-cols-4 gap-1.5">
                {ECC.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    title={`Recovers ~${e.hint} damage`}
                    aria-pressed={s.ecc === e.id}
                    onClick={() => set("ecc", e.id)}
                    className={cn(chip(s.ecc === e.id), "flex flex-col items-center gap-0.5 px-1")}
                  >
                    {e.id}
                    <span className="font-mono text-2xs opacity-70">{e.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className={kicker}>Size</span>
              <div className="grid grid-cols-4 gap-1.5">
                {QR_SIZES.map((px) => (
                  <button
                    key={px}
                    type="button"
                    aria-pressed={s.size === px}
                    onClick={() => set("size", px)}
                    className={cn(chip(s.size === px), "px-1 font-mono")}
                  >
                    {px}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className={cn(kicker, "flex justify-between")}>
                Quiet zone
                <span className="normal-case">{s.margin} modules</span>
              </span>
              <input
                type="range"
                min={QR_MARGIN[0]}
                max={QR_MARGIN[1]}
                step={1}
                value={s.margin}
                onChange={(e) => set("margin", Number(e.target.value))}
                className="w-full accent-primary"
              />
            </label>

            <div>
              <span className={kicker}>Logo</span>
              <div className="flex items-center gap-2">
                <label className="relative flex flex-1 cursor-pointer items-center gap-2 rounded-md border border-dashed hairline px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={(e) => {
                      onLogoFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                    className="sr-only"
                  />
                  {logo ? (
                    <span
                      aria-hidden="true"
                      className="h-6 w-6 shrink-0 rounded bg-contain bg-center bg-no-repeat"
                      style={{ backgroundImage: `url(${logo.meta.src})` }}
                    />
                  ) : (
                    <Upload className="h-4 w-4 shrink-0" />
                  )}
                  {logo ? "Change logo" : "Add logo or image"}
                </label>
                {logo && (
                  <button
                    type="button"
                    aria-label="Remove logo"
                    onClick={() => setLogo(null)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-md border hairline text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {logo && (
                <label className="mt-3 block">
                  <span className={cn(kicker, "flex justify-between")}>
                    Logo size
                    <span className="normal-case">{Math.round(logo.meta.scale * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min={QR_LOGO_SCALE[0] * 100}
                    max={QR_LOGO_SCALE[1] * 100}
                    step={1}
                    value={Math.round(logo.meta.scale * 100)}
                    onChange={(e) => setLogo({ ...logo, meta: { ...logo.meta, scale: Number(e.target.value) / 100 } })}
                    className="w-full accent-primary"
                  />
                </label>
              )}
            </div>

            <div>
              <span className={cn(kicker, "flex items-center justify-between")}>
                Colors
                <label className="flex cursor-pointer items-center gap-1.5 normal-case tracking-normal">
                  <input
                    type="checkbox"
                    checked={s.gradient}
                    onChange={(e) => set("gradient", e.target.checked)}
                    className="accent-primary"
                  />
                  Gradient
                </label>
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["fg", s.gradient ? "Start" : "Code"],
                    ...(s.gradient ? ([["fg2", "End"]] as const) : []),
                    ["bg", "Card"],
                  ] as const
                ).map(([k, label]) => (
                  <label
                    key={k}
                    className="flex items-center justify-between gap-2 rounded-md border hairline px-2 py-1.5"
                  >
                    <span className="text-xs text-muted-foreground">{label}</span>
                    <input
                      type="color"
                      aria-label={`${label} color`}
                      value={s[k]}
                      onChange={(e) => set(k, e.target.value)}
                      className="h-7 w-9 cursor-pointer rounded-md border border-input bg-background p-0.5"
                    />
                  </label>
                ))}
              </div>
              {warning && (
                <p className="mt-2 flex gap-1.5 text-xs text-muted-foreground">
                  <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0 text-destructive" />
                  {warning}
                </p>
              )}
            </div>

            <div className="mt-auto flex flex-col gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setS(defaultQr);
                    setLogo(null);
                    setPhoto(null);
                  }}
                  className={ghostBtn}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
                <button type="button" onClick={copy} disabled={!matrix} className={ghostBtn}>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={downloadSvg} disabled={!matrix} className={ghostBtn}>
                  <Download className="h-3.5 w-3.5" />
                  SVG
                </button>
                <button
                  type="button"
                  onClick={downloadPng}
                  disabled={!matrix}
                  className="inline-flex h-9 flex-[2] items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  Download PNG
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
