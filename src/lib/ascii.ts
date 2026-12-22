// ASCII art engine. Pure (no DOM): pixels + settings in, a character grid out, so it
// runs and is checked in plain Node. Canvas resampling/drawing lives in asciiRender.ts.
//
// Pipeline: RGBA pixels → luminance → tone (levels/brightness/contrast/gamma) →
// optional edge overlay → quantize to the ramp (none/ordered/error-diffusion) → grid.
// Braille is its own path: each cell is a 2×4 block of dots thresholded individually.

export interface Pixels {
  width: number;
  height: number;
  /** RGBA, row-major. */
  data: Uint8ClampedArray;
}

export type CharsetId =
  | "classic"
  | "detailed"
  | "blocks"
  | "dots"
  | "binary"
  | "braille"
  | "custom";
export type Dither = "none" | "ordered" | "diffusion";
export type ColorMode = "mono" | "image" | "gradient";

export interface AsciiSettings {
  /** Output width in characters. */
  cols: number;
  charset: CharsetId;
  customRamp: string;
  /** Character cell width ÷ height, in %. Fonts are ~50; this drives both sampling and PNG geometry. */
  aspect: number;
  /** Swap which end of the ramp is "ink" — on for dark text on a light background. */
  invert: boolean;
  /** Stretch the 1st–99th luminance percentile to full range. */
  autoLevels: boolean;
  brightness: number;
  contrast: number;
  /** Gamma in % (100 = neutral; higher brightens midtones). */
  gamma: number;
  dither: Dither;
  /** Edge-line overlay strength, 0 = off. */
  edges: number;
  colorMode: ColorMode;
  fg: string;
  gradFrom: string;
  gradTo: string;
  /** Color saturation in % for the "image" color mode. */
  saturation: number;
  /** "transparent" or a #rrggbb color. */
  bg: string;
  /** PNG export multiplier. */
  scale: number;
}

export const LIMITS = {
  cols: [20, 400],
  aspect: [30, 80],
  brightness: [-100, 100],
  contrast: [-100, 100],
  gamma: [30, 300],
  edges: [0, 100],
  saturation: [0, 200],
  scale: [1, 4],
} as const;

/** Hard cap so a tall image at max width can't blow up memory or render time. */
export const MAX_CELLS = 120_000;

export const defaultAscii: AsciiSettings = {
  cols: 120,
  charset: "detailed",
  customRamp: " .:-=+*#%@",
  aspect: 50,
  invert: false,
  autoLevels: true,
  brightness: 0,
  contrast: 0,
  gamma: 100,
  dither: "none",
  edges: 0,
  colorMode: "mono",
  fg: "#e8f0ea",
  gradFrom: "#0b8a5c",
  gradTo: "#c8ffe4",
  saturation: 100,
  bg: "#0a0f0c",
  scale: 2,
};

// Ink order: first char = lightest, last = densest.
export const RAMPS: Record<Exclude<CharsetId, "braille" | "custom">, string> = {
  classic: " .:-=+*#%@",
  detailed: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  blocks: " ░▒▓█",
  dots: " ·•●",
  binary: "01",
};

export const CHARSET_LABELS: Record<CharsetId, string> = {
  classic: "Classic",
  detailed: "Detailed",
  blocks: "Blocks",
  dots: "Dots",
  binary: "Binary",
  braille: "Braille",
  custom: "Custom",
};

export interface Preset {
  id: string;
  label: string;
  set: Partial<AsciiSettings>;
}

export const PRESETS: readonly Preset[] = [
  { id: "classic", label: "Classic", set: { charset: "classic", colorMode: "mono", fg: "#e8f0ea", bg: "#0a0f0c" } },
  { id: "detailed", label: "Detailed", set: { charset: "detailed", autoLevels: true, contrast: 15 } },
  { id: "terminal", label: "Terminal", set: { charset: "classic", colorMode: "mono", fg: "#33ff66", bg: "#030a05" } },
  { id: "amber", label: "Amber CRT", set: { charset: "detailed", colorMode: "mono", fg: "#ffb000", bg: "#120a00" } },
  { id: "braille", label: "Braille", set: { charset: "braille", dither: "diffusion", colorMode: "mono" } },
  { id: "blocks", label: "Color blocks", set: { charset: "blocks", colorMode: "image", saturation: 120 } },
  { id: "matrix", label: "Matrix", set: { charset: "binary", colorMode: "gradient", gradFrom: "#003b00", gradTo: "#00ff41", bg: "#000000" } },
  { id: "sketch", label: "Sketch", set: { charset: "detailed", invert: true, edges: 60, colorMode: "mono", fg: "#111815", bg: "#ffffff" } },
];

const HEX = /^#[0-9a-f]{6}$/i;
const CHARSETS = Object.keys(CHARSET_LABELS);

/** Validate a stored/unknown value into settings; every bad field falls back to its default. */
export function parseAscii(raw: unknown): AsciiSettings {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultAscii;
  const num = (k: keyof typeof LIMITS) => {
    const v = o[k];
    const [min, max] = LIMITS[k];
    return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d[k];
  };
  const hex = (k: "fg" | "gradFrom" | "gradTo") => (typeof o[k] === "string" && HEX.test(o[k] as string) ? (o[k] as string) : d[k]);
  const bool = (k: "invert" | "autoLevels") => (typeof o[k] === "boolean" ? (o[k] as boolean) : d[k]);
  return {
    cols: num("cols"),
    charset: CHARSETS.includes(o.charset as string) ? (o.charset as CharsetId) : d.charset,
    customRamp: typeof o.customRamp === "string" && o.customRamp.length >= 2 ? o.customRamp.slice(0, 64) : d.customRamp,
    aspect: num("aspect"),
    invert: bool("invert"),
    autoLevels: bool("autoLevels"),
    brightness: num("brightness"),
    contrast: num("contrast"),
    gamma: num("gamma"),
    dither: o.dither === "ordered" || o.dither === "diffusion" ? o.dither : "none",
    edges: num("edges"),
    colorMode: o.colorMode === "image" || o.colorMode === "gradient" ? o.colorMode : "mono",
    fg: hex("fg"),
    gradFrom: hex("gradFrom"),
    gradTo: hex("gradTo"),
    saturation: num("saturation"),
    bg: o.bg === "transparent" || (typeof o.bg === "string" && HEX.test(o.bg)) ? (o.bg as string) : d.bg,
    scale: num("scale"),
  };
}

export const isBraille = (s: Pick<AsciiSettings, "charset">) => s.charset === "braille";
export type GeometrySettings = Pick<AsciiSettings, "cols" | "aspect" | "charset">;

/** Character grid dimensions for a source of w×h. */
export function gridSize(w: number, h: number, s: Pick<AsciiSettings, "cols" | "aspect">) {
  let cols = s.cols;
  let rows = Math.max(1, Math.round((cols * h * (s.aspect / 100)) / w));
  if (cols * rows > MAX_CELLS) {
    const k = Math.sqrt(MAX_CELLS / (cols * rows));
    cols = Math.max(1, Math.floor(cols * k));
    rows = Math.max(1, Math.floor(rows * k));
  }
  return { cols, rows };
}

export interface AsciiGrid {
  cols: number;
  rows: number;
  /** One character per cell, row-major (single code points; may be " " for empty). */
  cells: string[];
  /** RGB per cell when colored (image/gradient modes), else null (use settings.fg). */
  colors: Uint8ClampedArray | null;
}

// ─── Conversion ───────────────────────────────────────────────────────────────

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Tone-adjust luminance (0–255, in place). Transparent cells (alpha[i]=0) are ignored for levels. */
function tone(L: Float32Array, opaque: Uint8Array, s: AsciiSettings) {
  const n = L.length;
  let lo = 0;
  let hi = 255;
  if (s.autoLevels) {
    const hist = new Uint32Array(256);
    let count = 0;
    for (let i = 0; i < n; i++) if (opaque[i]) {
        hist[L[i] | 0]++;
        count++;
      }
    if (count) {
      let acc = 0;
      lo = 0;
      while (lo < 255 && (acc += hist[lo]) < count * 0.01) lo++;
      acc = 0;
      hi = 255;
      while (hi > 0 && (acc += hist[hi]) < count * 0.01) hi--;
    }
    if (hi - lo < 16) {
      // near-flat image: stretching would only amplify noise
      lo = 0;
      hi = 255;
    }
  }
  const range = hi - lo;
  const c = s.contrast / 100;
  const cf = c >= 0 ? 1 / (1 - Math.min(c, 0.9)) : 1 + c; // -100 → flat, +100 → very steep
  const inv = 100 / s.gamma;
  const b = s.brightness * 2.55;
  for (let i = 0; i < n; i++) {
    let v = (L[i] - lo) / range;
    v = Math.min(1, Math.max(0, v));
    v = Math.pow(v, inv);
    v = (v - 0.5) * cf + 0.5;
    v = v * 255 + b;
    L[i] = Math.min(255, Math.max(0, v));
  }
}

/**
 * Quantize 0–255 values to `levels` steps → index per cell, with optional dithering.
 * Returns the *dense* index: higher = more ink (callers handle invert beforehand).
 */
function quantize(v: Float32Array, w: number, h: number, levels: number, dither: Dither): Uint16Array {
  const out = new Uint16Array(v.length);
  const top = levels - 1;
  const step = 255 / top;
  if (dither === "diffusion") {
    const buf = Float32Array.from(v);
    for (let y = 0; y < h; y++) {
      const ltr = y % 2 === 0; // serpentine scan avoids directional streaks
      for (let k = 0; k < w; k++) {
        const x = ltr ? k : w - 1 - k;
        const i = y * w + x;
        const q = Math.min(top, Math.max(0, Math.round(buf[i] / step)));
        out[i] = q;
        const err = buf[i] - q * step;
        const dx = ltr ? 1 : -1;
        if (x + dx >= 0 && x + dx < w) buf[i + dx] += (err * 7) / 16;
        if (y + 1 < h) {
          if (x - dx >= 0 && x - dx < w) buf[i + w - dx] += (err * 3) / 16;
          buf[i + w] += (err * 5) / 16;
          if (x + dx >= 0 && x + dx < w) buf[i + w + dx] += err / 16;
        }
      }
    }
    return out;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const t = dither === "ordered" ? ((BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * step : 0;
      out[i] = Math.min(top, Math.max(0, Math.round((v[i] + t) / step)));
    }
  }
  return out;
}

/** Sobel on luminance → edge char per cell ("" where there's no edge). */
function edgeChars(L: Float32Array, w: number, h: number, strength: number, aspect: number): string[] {
  const out: string[] = new Array(L.length).fill("");
  const thresh = 40 + ((100 - strength) / 100) * 360;
  const at = (x: number, y: number) => L[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  const ay = aspect / 100; // cells are taller than wide: scale the vertical gradient to physical units
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
      const gy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * ay;
      if (Math.hypot(gx, gy) < thresh) continue;
      // Edge runs perpendicular to the gradient; fold to 0–180° and pick one of 4 glyphs.
      let deg = (Math.atan2(gy, gx) * 180) / Math.PI + 90;
      deg = ((deg % 180) + 180) % 180;
      out[y * w + x] = deg < 22.5 || deg >= 157.5 ? "-" : deg < 67.5 ? "\\" : deg < 112.5 ? "|" : "/";
    }
  }
  return out;
}

function luminance(d: Uint8ClampedArray, i: number) {
  return 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
}

/** Saturate an RGB triple by factor k (1 = unchanged), around its luminance. */
function saturate(r: number, g: number, b: number, k: number): [number, number, number] {
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const f = (c: number) => Math.min(255, Math.max(0, l + (c - l) * k));
  return [f(r), f(g), f(b)];
}

/**
 * Convert resampled pixels to a character grid. For braille, `px` must be (cols*2)×(rows*4);
 * otherwise exactly cols×rows (see asciiRender.sampleSize).
 */
export function convert(px: Pixels, s: AsciiSettings): AsciiGrid {
  return isBraille(s) ? convertBraille(px, s) : convertRamp(px, s);
}

function rampOf(s: AsciiSettings): string[] {
  const src = s.charset === "custom" ? s.customRamp : RAMPS[s.charset as keyof typeof RAMPS];
  const r = Array.from(src);
  return r.length >= 2 ? r : Array.from(RAMPS.classic);
}

function cellColors(
  px: Pixels,
  s: AsciiSettings,
  dense: Float32Array,
  empty: Uint8Array
): Uint8ClampedArray | null {
  if (s.colorMode === "mono") return null;
  const n = px.width * px.height;
  const out = new Uint8ClampedArray(n * 3);
  const a = hexRgb(s.gradFrom);
  const b = hexRgb(s.gradTo);
  for (let i = 0; i < n; i++) {
    if (empty[i]) continue;
    if (s.colorMode === "gradient") {
      const t = dense[i] / 255;
      for (let c = 0; c < 3; c++) out[i * 3 + c] = a[c] + (b[c] - a[c]) * t;
    } else {
      const [r, g, bl] = saturate(px.data[i * 4], px.data[i * 4 + 1], px.data[i * 4 + 2], s.saturation / 100);
      out[i * 3] = r;
      out[i * 3 + 1] = g;
      out[i * 3 + 2] = bl;
    }
  }
  return out;
}

function convertRamp(px: Pixels, s: AsciiSettings): AsciiGrid {
  const { width: w, height: h, data } = px;
  const n = w * h;
  const L = new Float32Array(n);
  const empty = new Uint8Array(n);
  const opaque = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (data[i * 4 + 3] < 32) empty[i] = 1;
    else opaque[i] = 1;
    L[i] = luminance(data, i * 4);
  }
  tone(L, opaque, s);
  const edges = s.edges > 0 ? edgeChars(L, w, h, s.edges, s.aspect) : null;
  if (s.invert) for (let i = 0; i < n; i++) L[i] = 255 - L[i];

  const ramp = rampOf(s);
  const idx = quantize(L, w, h, ramp.length, s.dither);
  const cells = new Array<string>(n);
  for (let i = 0; i < n; i++) cells[i] = empty[i] ? " " : edges?.[i] || ramp[idx[i]];
  return { cols: w, rows: h, cells, colors: cellColors(px, s, L, empty) };
}

// Braille dot bit for sub-pixel (dx 0–1, dy 0–3).
const DOT = [
  [0x01, 0x02, 0x04, 0x40],
  [0x08, 0x10, 0x20, 0x80],
];

function convertBraille(px: Pixels, s: AsciiSettings): AsciiGrid {
  const { width: sw, height: sh, data } = px;
  const cols = sw >> 1;
  const rows = sh >> 2;
  const n = sw * sh;
  const L = new Float32Array(n);
  const opaque = new Uint8Array(n);
  const empty = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (data[i * 4 + 3] >= 32) opaque[i] = 1;
    else empty[i] = 1;
    L[i] = luminance(data, i * 4);
  }
  tone(L, opaque, s);
  if (s.invert) for (let i = 0; i < n; i++) L[i] = 255 - L[i];
  const on = quantize(L, sw, sh, 2, s.dither);

  const cells = new Array<string>(cols * rows);
  const colors = s.colorMode === "mono" ? null : new Uint8ClampedArray(cols * rows * 3);
  const a = hexRgb(s.gradFrom);
  const b = hexRgb(s.gradTo);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let bits = 0;
      let r = 0, g = 0, bl = 0, dens = 0, seen = 0;
      for (let dy = 0; dy < 4; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const i = (cy * 4 + dy) * sw + cx * 2 + dx;
          if (empty[i]) continue;
          seen++;
          if (on[i]) bits |= DOT[dx][dy];
          dens += L[i];
          r += data[i * 4];
          g += data[i * 4 + 1];
          bl += data[i * 4 + 2];
        }
      }
      const ci = cy * cols + cx;
      cells[ci] = String.fromCharCode(0x2800 + bits);
      if (colors && seen) {
        if (s.colorMode === "gradient") {
          const t = dens / seen / 255;
          for (let c = 0; c < 3; c++) colors[ci * 3 + c] = a[c] + (b[c] - a[c]) * t;
        } else {
          const [rr, gg, bb] = saturate(r / seen, g / seen, bl / seen, s.saturation / 100);
          colors[ci * 3] = rr;
          colors[ci * 3 + 1] = gg;
          colors[ci * 3 + 2] = bb;
        }
      }
    }
  }
  return { cols, rows, cells, colors };
}

// ─── Text exporters ───────────────────────────────────────────────────────────

const rowOf = (g: AsciiGrid, y: number) => g.cells.slice(y * g.cols, (y + 1) * g.cols);

/** Plain text, trailing spaces trimmed, trailing blank rows dropped. */
export function toText(g: AsciiGrid): string {
  const lines: string[] = [];
  for (let y = 0; y < g.rows; y++) lines.push(rowOf(g, y).join("").replace(/ +$/, ""));
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines.join("\n");
}

/** Runs of consecutive same-colored cells in one row (mono grids are one run). */
function runs(g: AsciiGrid, y: number, fg: string): { text: string; color: string }[] {
  const out: { text: string; color: string }[] = [];
  for (let x = 0; x < g.cols; x++) {
    const i = y * g.cols + x;
    const color = g.colors ? hexOf(g.colors[i * 3], g.colors[i * 3 + 1], g.colors[i * 3 + 2]) : fg;
    const last = out[out.length - 1];
    if (last && (last.color === color || g.cells[i] === " ")) last.text += g.cells[i];
    else out.push({ text: g.cells[i], color });
  }
  return out;
}

export function hexOf(r: number, g: number, b: number) {
  return "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

/** 24-bit ANSI escapes — paste straight into a terminal or a README. */
export function toAnsi(g: AsciiGrid, s: AsciiSettings): string {
  const lines: string[] = [];
  for (let y = 0; y < g.rows; y++) {
    lines.push(
      runs(g, y, s.fg)
        .map(({ text, color }) => {
          const [r, gr, b] = hexRgb(color);
          return `\x1b[38;2;${r};${gr};${b}m${text}`;
        })
        .join("") + "\x1b[0m"
    );
  }
  return lines.join("\n");
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const MONO_STACK = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

/** Self-contained HTML page: colored <pre>, selectable text. */
export function toHtml(g: AsciiGrid, s: AsciiSettings): string {
  const bg = s.bg === "transparent" ? "transparent" : s.bg;
  const body = Array.from({ length: g.rows }, (_, y) =>
    runs(g, y, s.fg)
      .map(({ text, color }) => (g.colors ? `<span style="color:${color}">${esc(text)}</span>` : esc(text)))
      .join("")
  ).join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>ASCII art</title>
<style>body{margin:0;background:${bg}}pre{margin:0;padding:16px;color:${s.fg};font:12px/1.2 ${MONO_STACK};letter-spacing:0;overflow:auto}</style>
</head><body><pre>${body}</pre></body></html>
`;
}

/**
 * Vector SVG. Each glyph gets an explicit x so the grid stays aligned in any font
 * (braille and block characters often fall back to fonts with different advances).
 */
export function toSvg(g: AsciiGrid, s: AsciiSettings, fontPx = 14): string {
  const cw = fontPx * 0.6;
  const ch = cw / (s.aspect / 100);
  const W = +(g.cols * cw).toFixed(2);
  const H = +(g.rows * ch).toFixed(2);
  const rows: string[] = [];
  for (let y = 0; y < g.rows; y++) {
    const xs: number[] = [];
    let spans = "";
    let curColor = "";
    let buf = "";
    const flush = () => {
      if (buf) spans += g.colors ? `<tspan fill="${curColor}">${esc(buf)}</tspan>` : esc(buf);
      buf = "";
    };
    for (let x = 0; x < g.cols; x++) {
      const i = y * g.cols + x;
      if (g.cells[i] === " ") continue;
      const color = g.colors ? hexOf(g.colors[i * 3], g.colors[i * 3 + 1], g.colors[i * 3 + 2]) : s.fg;
      if (color !== curColor) {
        flush();
        curColor = color;
      }
      buf += g.cells[i];
      xs.push(+(x * cw).toFixed(2));
    }
    flush();
    if (xs.length) rows.push(`<text x="${xs.join(" ")}" y="${+((y + 0.78) * ch).toFixed(2)}">${spans}</text>`);
  }
  const bg = s.bg === "transparent" ? "" : `<rect width="100%" height="100%" fill="${s.bg}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${MONO_STACK.replace(/'/g, "&apos;")}" font-size="${fontPx}" fill="${s.fg}">${bg}${rows.join("")}</svg>`;
}

// ─── Self-check (run: npx tsx src/lib/ascii.ts) ───────────────────────────────

export function selfCheck() {
  const ok = (c: boolean, m: string) => {
    if (!c) throw new Error("ascii self-check failed: " + m);
  };
  const px = (w: number, h: number, f: (x: number, y: number) => number): Pixels => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) data.set([f(x, y), f(x, y), f(x, y), 255], (y * w + x) * 4);
    return { width: w, height: h, data };
  };
  const base: AsciiSettings = { ...defaultAscii, charset: "classic", autoLevels: false };
  // black → lightest glyph, white → densest
  let g = convert(px(2, 1, (x) => (x ? 255 : 0)), base);
  ok(g.cells[0] === " " && g.cells[1] === "@", "ramp endpoints");
  // invert flips them
  g = convert(px(2, 1, (x) => (x ? 255 : 0)), { ...base, invert: true });
  ok(g.cells[0] === "@" && g.cells[1] === " ", "invert");
  // braille: white 2×4 block = all 8 dots, black = blank
  g = convert(px(2, 4, () => 255), { ...base, charset: "braille" });
  ok(g.cells[0] === "\u28ff", "braille full");
  g = convert(px(2, 4, () => 0), { ...base, charset: "braille" });
  ok(g.cells[0] === "\u2800", "braille empty");
  // vertical edge → "|"
  g = convert(px(6, 6, (x) => (x < 3 ? 0 : 255)), { ...base, edges: 100 });
  ok(g.cells[2 * 6 + 2] === "|" || g.cells[2 * 6 + 3] === "|", "edge glyph");
  // grid sizing respects aspect and the cell cap
  ok(gridSize(100, 100, { cols: 100, aspect: 50 }).rows === 50, "aspect rows");
  const big = gridSize(100, 10000, { cols: 400, aspect: 50 });
  ok(big.cols * big.rows <= MAX_CELLS, "cell cap");
  // parse falls back per-field
  ok(parseAscii({ cols: 9999, fg: "nope" }).cols === 400 && parseAscii({ fg: "nope" }).fg === defaultAscii.fg, "parse");
  return true;
}
