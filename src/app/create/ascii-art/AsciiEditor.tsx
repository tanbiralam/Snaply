"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ClipboardPaste,
  Copy,
  Download,
  ImagePlus,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/BrandMark";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CHARSET_LABELS,
  LIMITS,
  PRESETS,
  convert,
  defaultAscii,
  isBraille,
  parseAscii,
  toAnsi,
  toHtml,
  toSvg,
  toText,
  type AsciiSettings,
  type CharsetId,
  type ColorMode,
  type Dither,
} from "@/lib/ascii";
import { drawAscii, fitScale, makeSample, previewScale, resample, sampleSize } from "@/lib/asciiRender";
import { canDecode, decodeImage, SUPPORTED_INPUT, type DecodedSource } from "@/lib/decode";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "ascii-art";
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const ACCEPT = ["image/*", ...SUPPORTED_INPUT.map((e) => `.${e}`)].join(",");

const BG_SWATCHES = [
  { id: "transparent", label: "None", value: "transparent" },
  { id: "dark", label: "Dark", value: "#0a0f0c" },
  { id: "light", label: "Light", value: "#ffffff" },
] as const;

const chip = (active: boolean) =>
  cn(
    "rounded-md border px-2 py-1.5 text-xs font-medium transition-colors duration-120",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "hairline text-muted-foreground hover:bg-secondary hover:text-foreground"
  );

const kicker =
  "mb-2 block font-mono text-2xs font-medium uppercase tracking-wider text-muted-foreground";

const ghostBtn =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border hairline text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground";

function loadSettings(): AsciiSettings {
  if (typeof window === "undefined") return defaultAscii;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? parseAscii(JSON.parse(raw)) : defaultAscii;
  } catch {
    return defaultAscii; // corrupt JSON or storage blocked
  }
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SliderRow({
  label,
  unit = "",
  value,
  limits,
  onChange,
  display,
}: {
  label: string;
  unit?: string;
  value: number;
  limits: readonly [number, number];
  onChange: (v: number) => void;
  display?: (v: number) => string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between">
        <span className="font-mono text-2xs font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <span className="font-mono text-2xs tabular-nums text-muted-foreground">
          {display ? display(value) : value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={limits[0]}
        max={limits[1]}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-primary"
      />
    </label>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span>
        <span className="block text-sm text-foreground">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

function ColorRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="font-mono text-2xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <span className="flex items-center gap-2">
        <span className="font-mono text-2xs uppercase text-muted-foreground">{value}</span>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-10 cursor-pointer rounded-md border border-input bg-background p-0.5"
        />
      </span>
    </label>
  );
}

export default function AsciiEditor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const [source, setSource] = useState<DecodedSource | null>(null);
  const [fileName, setFileName] = useState("ascii-art");
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState<"art" | "text">("art");
  // Read in the initializer (not an effect) so the save effect can never write defaults over saved
  // settings first. Safe for hydration: the controls only render once an image is loaded.
  const [s, setS] = useState<AsciiSettings>(loadSettings);
  // Heavy work (resample → convert → draw) follows a deferred copy so sliders stay responsive.
  const ds = useDeferredValue(s);

  const set = <K extends keyof AsciiSettings>(k: K, v: AsciiSettings[K]) =>
    setS((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // Storage full/blocked: settings just won't persist.
    }
  }, [s]);

  // ── Input: file picker, drop, paste, sample ─────────────────────────────────
  const loadFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    if (!canDecode(file)) return toast.error("Unsupported file", { description: "Drop an image file." });
    if (file.size > MAX_FILE_BYTES) return toast.error("That file is too large", { description: "Max 50 MB." });
    try {
      const src = await decodeImage(file);
      if (!src.width || !src.height) throw new Error("empty");
      setSource((prev) => {
        if (prev && "close" in prev) prev.close();
        return src;
      });
      setFileName(file.name.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-") || "ascii-art");
    } catch {
      toast.error("Couldn't read that image");
    }
  }, []);

  const loadSample = () => {
    setSource(makeSample());
    setFileName("sample");
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.items ?? [])
        .find((i) => i.type.startsWith("image/"))
        ?.getAsFile();
      if (!file) return;
      e.preventDefault();
      loadFile(file);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [loadFile]);

  // ── Pipeline ────────────────────────────────────────────────────────────────
  const target = useMemo(
    () => (source ? sampleSize(source, { cols: ds.cols, aspect: ds.aspect, charset: ds.charset }) : null),
    [source, ds.cols, ds.aspect, ds.charset]
  );
  const pixels = useMemo(
    () => (source && target ? resample(source, target.w, target.h) : null),
    [source, target]
  );
  const grid = useMemo(() => (pixels ? convert(pixels, ds) : null), [pixels, ds]);
  const text = useMemo(() => (grid ? toText(grid) : ""), [grid]);

  useEffect(() => {
    if (view === "art" && grid && canvasRef.current) {
      drawAscii(canvasRef.current, grid, ds, previewScale(grid, ds));
    }
  }, [grid, ds, view]);

  const bytes = useMemo(() => new Blob([text]).size, [text]);
  const braille = isBraille(s);

  // ── Output ──────────────────────────────────────────────────────────────────
  const pngBlob = () =>
    new Promise<Blob>((resolve, reject) => {
      if (!grid) return reject(new Error("nothing to export"));
      const c = document.createElement("canvas");
      drawAscii(c, grid, ds, fitScale(grid, ds, ds.scale));
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("export failed"))), "image/png");
    });

  const copyText = async (value: string, done: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(done);
    } catch {
      toast.error("Your browser blocked copying — use Download instead");
    }
  };

  const copyImage = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob() })]);
      toast.success("Image copied to clipboard");
    } catch {
      toast.error("Your browser blocked copying images — use Download instead");
    }
  };

  const downloadPng = async () => {
    try {
      save(await pngBlob(), `${fileName}-ascii.png`);
    } catch {
      toast.error("Export failed");
    }
  };

  const downloadText = (body: string, ext: string, type: string) =>
    save(new Blob([body], { type }), `${fileName}-ascii.${ext}`);

  // ── Empty state ─────────────────────────────────────────────────────────────
  if (!source || !grid) {
    return (
      <div className="flex h-screen flex-col overflow-hidden bg-background">
        <Header />
        <main
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            loadFile(e.dataTransfer.files[0]);
          }}
          className="flex flex-1 items-center justify-center overflow-y-auto bg-muted/60 p-6"
        >
          <div
            className={cn(
              "flex w-full max-w-xl flex-col items-center gap-5 rounded-lg border border-dashed bg-card p-10 text-center transition-colors duration-120",
              dragging ? "border-primary bg-primary/5" : "hairline"
            )}
          >
            <span className="font-mono text-2xl leading-none text-primary" aria-hidden="true">
              @%#*+=-:.
            </span>
            <div>
              <h1 className="text-lg font-medium text-foreground">Turn any image into ASCII art</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Drop an image, paste one, or browse. It never leaves your browser.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                <Upload className="h-4 w-4" />
                Choose image
              </button>
              <button type="button" onClick={loadSample} className={cn(ghostBtn, "h-10 px-4")}>
                <Sparkles className="h-4 w-4" />
                Try a sample
              </button>
            </div>
            <p className="flex items-center gap-1.5 font-mono text-2xs text-muted-foreground">
              <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
              Ctrl/⌘ V to paste · {SUPPORTED_INPUT.map((e) => e.toUpperCase()).join(" ")}
            </p>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            onChange={(e) => {
              loadFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </main>
      </div>
    );
  }

  // ── Editor ──────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <Header />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <main
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            loadFile(e.dataTransfer.files[0]);
          }}
          className="flex min-w-0 flex-1 flex-col overflow-hidden bg-muted/60"
        >
          <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b hairline px-4">
            <div className="flex gap-1">
              {(["art", "text"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={chip(view === v)}
                >
                  {v === "art" ? "Preview" : "Text"}
                </button>
              ))}
            </div>
            <span className="truncate font-mono text-2xs text-muted-foreground">
              {grid.cols}×{grid.rows} chars · {(bytes / 1024).toFixed(1)} KB
            </span>
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4 md:p-6">
            {view === "art" ? (
              <canvas
                ref={canvasRef}
                aria-label="ASCII art preview"
                className={cn("block h-full w-full object-contain", ds.bg === "transparent" && "bg-card")}
              />
            ) : (
              <pre
                tabIndex={0}
                aria-label="ASCII art text"
                className="m-auto max-h-full max-w-full overflow-auto rounded-lg border hairline bg-card p-4 font-mono text-2xs leading-tight text-foreground"
              >
                {text}
              </pre>
            )}
          </div>
        </main>

        <aside className="max-h-[28rem] shrink-0 overflow-y-auto border-t hairline lg:max-h-none lg:w-80 lg:border-l lg:border-t-0">
          <div className="flex flex-col gap-6 p-4">
            {/* Source */}
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-mono text-2xs text-muted-foreground">
                {fileName} · {source.width}×{source.height}
              </span>
              <button
                type="button"
                aria-label="Replace image"
                onClick={() => fileInput.current?.click()}
                className={cn(ghostBtn, "w-9")}
              >
                <ImagePlus className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Remove image"
                onClick={() => setSource(null)}
                className={cn(ghostBtn, "w-9")}
              >
                <X className="h-4 w-4" />
              </button>
              <input
                ref={fileInput}
                type="file"
                accept={ACCEPT}
                className="sr-only"
                onChange={(e) => {
                  loadFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>

            <div>
              <span className={kicker}>Presets</span>
              <div className="grid grid-cols-4 gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setS((c) => ({ ...defaultAscii, cols: c.cols, aspect: c.aspect, scale: c.scale, ...p.set }))}
                    className={cn(chip(false), "px-1")}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <span className={cn(kicker, "mb-0")}>Size</span>
              <SliderRow
                label="Width"
                unit=" chars"
                value={s.cols}
                limits={LIMITS.cols}
                onChange={(v) => set("cols", v)}
              />
              <SliderRow
                label="Char aspect"
                value={s.aspect}
                limits={LIMITS.aspect}
                display={(v) => (v / 100).toFixed(2)}
                onChange={(v) => set("aspect", v)}
              />
            </div>

            <div className="flex flex-col gap-3">
              <span className={cn(kicker, "mb-0")}>Characters</span>
              <div className="grid grid-cols-4 gap-1.5">
                {(Object.keys(CHARSET_LABELS) as CharsetId[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={s.charset === c}
                    onClick={() => set("charset", c)}
                    className={cn(chip(s.charset === c), "px-1")}
                  >
                    {CHARSET_LABELS[c]}
                  </button>
                ))}
              </div>
              {s.charset === "custom" && (
                <label className="block">
                  <span className="mb-1.5 block text-xs text-muted-foreground">
                    Lightest → densest (2+ characters)
                  </span>
                  <input
                    type="text"
                    maxLength={64}
                    spellCheck={false}
                    value={s.customRamp}
                    onChange={(e) => set("customRamp", e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 font-mono text-sm"
                  />
                </label>
              )}
              <SwitchRow
                label="Invert"
                hint="On for dark text on a light background"
                checked={s.invert}
                onChange={(v) => set("invert", v)}
              />
            </div>

            <div className="flex flex-col gap-3">
              <span className={cn(kicker, "mb-0")}>Tone</span>
              <SwitchRow
                label="Auto levels"
                hint="Stretch contrast to the full range"
                checked={s.autoLevels}
                onChange={(v) => set("autoLevels", v)}
              />
              <SliderRow label="Brightness" value={s.brightness} limits={LIMITS.brightness} onChange={(v) => set("brightness", v)} />
              <SliderRow label="Contrast" value={s.contrast} limits={LIMITS.contrast} onChange={(v) => set("contrast", v)} />
              <SliderRow
                label="Gamma"
                value={s.gamma}
                limits={LIMITS.gamma}
                display={(v) => (v / 100).toFixed(2)}
                onChange={(v) => set("gamma", v)}
              />
              <div>
                <span className={kicker}>{braille ? "Dots" : "Dither"}</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ["none", "None"],
                      ["ordered", "Ordered"],
                      ["diffusion", "Diffuse"],
                    ] as [Dither, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={s.dither === id}
                      onClick={() => set("dither", id)}
                      className={chip(s.dither === id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {!braille && (
                <SliderRow
                  label="Edges"
                  value={s.edges}
                  limits={LIMITS.edges}
                  display={(v) => (v === 0 ? "off" : String(v))}
                  onChange={(v) => set("edges", v)}
                />
              )}
            </div>

            <div className="flex flex-col gap-3">
              <span className={cn(kicker, "mb-0")}>Color</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["mono", "Mono"],
                    ["image", "Original"],
                    ["gradient", "Gradient"],
                  ] as [ColorMode, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={s.colorMode === id}
                    onClick={() => set("colorMode", id)}
                    className={chip(s.colorMode === id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {s.colorMode === "mono" && <ColorRow label="Text" value={s.fg} onChange={(v) => set("fg", v)} />}
              {s.colorMode === "gradient" && (
                <>
                  <ColorRow label="Shadows" value={s.gradFrom} onChange={(v) => set("gradFrom", v)} />
                  <ColorRow label="Highlights" value={s.gradTo} onChange={(v) => set("gradTo", v)} />
                </>
              )}
              {s.colorMode === "image" && (
                <SliderRow label="Saturation" unit="%" value={s.saturation} limits={LIMITS.saturation} onChange={(v) => set("saturation", v)} />
              )}
              <div>
                <span className={kicker}>Background</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {BG_SWATCHES.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={s.bg === b.value}
                      onClick={() => set("bg", b.value)}
                      className={chip(s.bg === b.value)}
                    >
                      {b.label}
                    </button>
                  ))}
                  <input
                    type="color"
                    aria-label="Custom background color"
                    value={s.bg === "transparent" ? "#000000" : s.bg}
                    onChange={(e) => set("bg", e.target.value)}
                    className="h-full min-h-8 w-full cursor-pointer rounded-md border border-input bg-background p-0.5"
                  />
                </div>
              </div>
            </div>

            <div>
              <span className={kicker}>PNG resolution</span>
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={s.scale === n}
                    onClick={() => set("scale", n)}
                    className={chip(s.scale === n)}
                  >
                    {n}×
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-auto flex flex-col gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setS(defaultAscii)}
                  className={cn(ghostBtn, "flex-1")}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => copyText(text, "Text copied")}
                  className={cn(ghostBtn, "flex-1")}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy text
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={downloadPng}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  <Download className="h-4 w-4" />
                  Download PNG
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" aria-label="More export formats" className={cn(ghostBtn, "h-10 w-10")}>
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>Copy</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={copyImage}>Image (PNG)</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => copyText(toAnsi(grid, ds), "ANSI copied — paste into a terminal")}>
                      Terminal (ANSI color)
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => copyText("```\n" + text + "\n```", "Markdown copied")}>
                      Markdown code block
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Download</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => downloadText(text, "txt", "text/plain")}>Text (.txt)</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => downloadText(toSvg(grid, ds), "svg", "image/svg+xml")}>
                      Vector (.svg)
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => downloadText(toHtml(grid, ds), "html", "text/html")}>
                      Web page (.html)
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => downloadText(toAnsi(grid, ds), "ans", "text/plain")}>
                      Terminal (.ans)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Header() {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b hairline px-5">
      <BrandMark />
      <span className="text-sm text-muted-foreground">ASCII Art Generator</span>
      <ThemeToggle />
    </header>
  );
}
