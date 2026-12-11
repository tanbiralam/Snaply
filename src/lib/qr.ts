import qrcode from "qrcode-generator";
import { GRADIENT_TEXTURES } from "@/lib/gradient";

export type QrEcc = "L" | "M" | "Q" | "H";

export const QR_MODULES = [
  { id: "square", label: "Square" },
  { id: "rounded", label: "Rounded" },
  { id: "dots", label: "Dots" },
  { id: "diamond", label: "Diamond" },
] as const;
export const QR_EYES = [
  { id: "square", label: "Square" },
  { id: "rounded", label: "Rounded" },
  { id: "circle", label: "Circle" },
] as const;
export type QrModule = (typeof QR_MODULES)[number]["id"];
export type QrEye = (typeof QR_EYES)[number]["id"];

/** Backdrops are the Gradient Generator's texture looks, by name. */
export const QR_BACKDROPS = GRADIENT_TEXTURES.map((t) => t.name);

/** Subject area: inside it dots shrink so the picture's subject stays visible. */
export const QR_FOCUS = [
  { id: "ellipse", label: "Ellipse" },
  { id: "rect", label: "Rectangle" },
  { id: "off", label: "Off" },
] as const;
export type QrFocus = (typeof QR_FOCUS)[number]["id"];

/** Numeric picture settings and their [min, max]. Shares are fractions; positions/sizes are % of the code. */
export const QR_RANGES = {
  dot: [0.3, 0.9],
  focusDot: [0.2, 0.9],
  protect: [0, 1],
  fx: [-50, 50],
  fy: [-50, 50],
  fw: [10, 100],
  fh: [10, 100],
  soft: [0, 100],
  zoom: [1, 3],
  panX: [-100, 100],
  panY: [-100, 100],
  brightness: [0.2, 2],
  contrast: [0.2, 2],
  saturation: [0, 2],
  opacity: [0, 1],
} as const;
type QrRangeKey = keyof typeof QR_RANGES;

export interface QrSettings {
  text: string;
  ecc: QrEcc;
  /** Export width/height in px. */
  size: number;
  /** Quiet-zone width in modules (spec recommends 4). */
  margin: number;
  fg: string;
  /** Gradient end color, used when `gradient` is on (diagonal, top-left → bottom-right). */
  fg2: string;
  gradient: boolean;
  /** Card color: the quiet zone, the light dots and the ground under the picture. */
  bg: string;
  modules: QrModule;
  eyes: QrEye;
  /** A GRADIENT_TEXTURES name painted inside the code under the dots, or "" for none. An uploaded photo wins. */
  backdrop: string;
  /** Picture mode: module size as a share of its cell, outside / inside the subject area. */
  dot: number;
  focusDot: number;
  /** Picture mode: how strongly each cell is tinted toward its module color (0–1). */
  protect: number;
  focus: QrFocus;
  /** Subject area centre offset and size, in % of the code. */
  fx: number;
  fy: number;
  fw: number;
  fh: number;
  /** Soft edge of the subject area, % of its radius. */
  soft: number;
  /** Picture crop and adjustments. */
  zoom: number;
  panX: number;
  panY: number;
  brightness: number;
  contrast: number;
  saturation: number;
  opacity: number;
}

export const QR_SIZES = [256, 512, 1024, 2048] as const;
export const QR_MARGIN = [0, 8] as const;

export const defaultQr: QrSettings = {
  text: "https://snaply.live",
  ecc: "M",
  size: 1024,
  margin: 4,
  fg: "#23284f",
  fg2: "#7a4f8f",
  gradient: true,
  bg: "#ffffff",
  modules: "rounded",
  eyes: "rounded",
  backdrop: "Indigo hour",
  dot: 0.55,
  focusDot: 0.35,
  protect: 0.4,
  focus: "ellipse",
  fx: 0,
  fy: 0,
  fw: 60,
  fh: 70,
  soft: 35,
  zoom: 1,
  panX: 0,
  panY: 0,
  brightness: 1,
  contrast: 1,
  saturation: 1,
  opacity: 1,
};

const HEX = /^#[0-9a-f]{6}$/i;

/** Validates persisted settings field by field, falling back to defaults. */
export function parseQr(raw: unknown): QrSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultQr;
  const nums = Object.fromEntries(
    (Object.keys(QR_RANGES) as QrRangeKey[]).map((k) => {
      const v = r[k];
      const [lo, hi] = QR_RANGES[k];
      return [k, typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d[k]];
    })
  ) as Pick<QrSettings, QrRangeKey>;
  return {
    ...nums,
    text: typeof r.text === "string" ? r.text.slice(0, 4000) : d.text,
    ecc: r.ecc === "L" || r.ecc === "M" || r.ecc === "Q" || r.ecc === "H" ? r.ecc : d.ecc,
    size: (QR_SIZES as readonly unknown[]).includes(r.size) ? (r.size as number) : d.size,
    margin:
      typeof r.margin === "number" && Number.isInteger(r.margin)
        ? Math.min(QR_MARGIN[1], Math.max(QR_MARGIN[0], r.margin))
        : d.margin,
    fg: typeof r.fg === "string" && HEX.test(r.fg) ? r.fg : d.fg,
    fg2: typeof r.fg2 === "string" && HEX.test(r.fg2) ? r.fg2 : d.fg2,
    gradient: typeof r.gradient === "boolean" ? r.gradient : d.gradient,
    bg: typeof r.bg === "string" && HEX.test(r.bg) ? r.bg : d.bg,
    modules: QR_MODULES.find((o) => o.id === r.modules)?.id ?? d.modules,
    eyes: QR_EYES.find((o) => o.id === r.eyes)?.id ?? d.eyes,
    backdrop: r.backdrop === "" || QR_BACKDROPS.includes(r.backdrop as string) ? (r.backdrop as string) : d.backdrop,
    focus: QR_FOCUS.find((o) => o.id === r.focus)?.id ?? d.focus,
  };
}

/**
 * Module matrix (true = dark), or null when the text is empty or too long for
 * a version-40 code at this error-correction level.
 */
export function qrMatrix(text: string, ecc: QrEcc): boolean[][] | null {
  if (!text) return null;
  // The library's default byte mode keeps only the low byte of each UTF-16
  // unit, so hand it UTF-8 as a binary string instead.
  const bin = Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join("");
  const qr = qrcode(0, ecc);
  qr.addData(bin, "Byte");
  try {
    qr.make();
  } catch {
    return null;
  }
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

/** Center logo. `scale` is the logo's share of the code's width (excluding quiet zone). */
export interface QrLogo {
  /** Data URL — also embedded as-is in SVG output. */
  src: string;
  width: number;
  height: number;
  scale: number;
}

/** A photo drawn under the code in picture mode (never persisted). */
export type QrPhoto = Omit<QrLogo, "scale">;

/** Logo share of code width. Above ~25% even level H stops recovering reliably. */
export const QR_LOGO_SCALE = [0.1, 0.25] as const;

/** Layout in module units: the code plus its quiet zone on a plain card. */
export const qrLayout = (n: number, s: QrSettings) => ({ total: n + 2 * s.margin, off: s.margin });

/** 0–1: how far inside the subject area a point is (u, v in 0–1 across the code). */
export function focusMask(s: QrSettings, u: number, v: number) {
  if (s.focus === "off") return 0;
  const dx = (u - 0.5 - s.fx / 100) / (s.fw / 200);
  const dy = (v - 0.5 - s.fy / 100) / (s.fh / 200);
  const d = s.focus === "ellipse" ? Math.hypot(dx, dy) : Math.max(Math.abs(dx), Math.abs(dy));
  const e = s.soft / 100;
  if (d <= 1 - e) return 1;
  if (d >= 1) return 0;
  const t = (1 - d) / e;
  return t * t * (3 - 2 * t);
}

/** Picture mode: each module's dot size, shrinking toward `focusDot` inside the subject area. */
const dotSizes = (n: number, s: QrSettings) => (r: number, c: number) =>
  s.dot + (s.focusDot - s.dot) * focusMask(s, (c + 0.5) / n, (r + 0.5) / n);

/**
 * The picture under the code, cropped (zoom/pan), adjusted and faded over the
 * card color, at `px` square. Callers render it once per change and pass it to
 * drawQr (canvas) or embed it as a data URL (SVG).
 */
export function pictureLayer(src: CanvasImageSource, sw: number, sh: number, s: QrSettings, px: number) {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.fillStyle = s.bg;
  ctx.fillRect(0, 0, px, px);
  const side = Math.min(sw, sh) / s.zoom;
  ctx.filter = `brightness(${s.brightness}) contrast(${s.contrast}) saturate(${s.saturation})`;
  ctx.globalAlpha = s.opacity;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    src,
    ((sw - side) / 2) * (1 + s.panX / 100),
    ((sh - side) / 2) * (1 + s.panY / 100),
    side,
    side,
    0,
    0,
    px,
    px
  );
  return c;
}

/**
 * Logo box in module units: a background-colored pad (1 module of breathing
 * room around the logo) and the logo itself, aspect-fit inside it.
 */
export function logoBox(n: number, off: number, logo: QrLogo) {
  const side = n * logo.scale;
  const fit = Math.min(side / logo.width, side / logo.height);
  const w = logo.width * fit;
  const h = logo.height * fit;
  const c = off + n / 2;
  return {
    pad: { x: c - w / 2 - 1, y: c - h / 2 - 1, w: w + 2, h: h + 2 },
    img: { x: c - w / 2, y: c - h / 2, w, h },
  };
}

const f = (v: number) => +v.toFixed(3);

/** Rounded rect as SVG path; radii clockwise from top-left. */
function rr(x: number, y: number, w: number, h: number, [tl, tr, br, bl]: number[]) {
  return (
    `M${f(x + tl)} ${f(y)}H${f(x + w - tr)}A${tr} ${tr} 0 0 1 ${f(x + w)} ${f(y + tr)}` +
    `V${f(y + h - br)}A${br} ${br} 0 0 1 ${f(x + w - br)} ${f(y + h)}` +
    `H${f(x + bl)}A${bl} ${bl} 0 0 1 ${f(x)} ${f(y + h - bl)}V${f(y + tl)}A${tl} ${tl} 0 0 1 ${f(x + tl)} ${f(y)}Z`
  );
}

const circle = (cx: number, cy: number, r: number) =>
  `M${f(cx - r)} ${f(cy)}a${r} ${r} 0 1 0 ${f(2 * r)} 0a${r} ${r} 0 1 0 ${f(-2 * r)} 0Z`;

/** Inside one of the three 7×7 finder patterns. */
const inEye = (r: number, c: number, n: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

/** Centres of the 5×5 alignment patterns (ISO 18004 Annex E), minus the three under finders. */
export function alignCentres(n: number): [number, number][] {
  const v = (n - 17) / 4;
  if (v < 2) return [];
  const count = Math.floor(v / 7) + 2;
  const last = n - 7;
  const step = v === 32 ? 26 : Math.ceil((n - 13) / (count * 2 - 2)) * 2;
  const pos = [6, ...Array.from({ length: count - 1 }, (_, i) => last - (count - 2 - i) * step)];
  const out: [number, number][] = [];
  for (const r of pos) for (const c of pos) if (!inEye(r, c, n)) out.push([r, c]);
  return out;
}

/** Modules that are drawn one by one: not part of a finder or alignment pattern. */
function freeModule(n: number) {
  const aligns = alignCentres(n);
  return (r: number, c: number) =>
    r >= 0 &&
    c >= 0 &&
    r < n &&
    c < n &&
    !inEye(r, c, n) &&
    !aligns.some(([ar, ac]) => Math.abs(r - ar) <= 2 && Math.abs(c - ac) <= 2);
}

/** One module shrunk to `k` of its cell, centred (picture mode). */
function smallModule(shape: QrModule, x: number, y: number, k: number) {
  const o = (1 - k) / 2;
  if (shape === "dots") return circle(x + 0.5, y + 0.5, k / 2);
  if (shape === "diamond")
    return `M${f(x + 0.5)} ${f(y + o)}L${f(x + 1 - o)} ${f(y + 0.5)}L${f(x + 0.5)} ${f(y + 1 - o)}L${f(x + o)} ${f(y + 0.5)}Z`;
  const rad = shape === "rounded" ? f(k * 0.3) : 0;
  return rr(x + o, y + o, k, k, [rad, rad, rad, rad]);
}

/**
 * Picture mode: the light modules as dots, painted in the card color so they
 * read light over any picture.
 */
export function lightPath(m: boolean[][], s: QrSettings, off: number): string {
  const free = freeModule(m.length);
  const k = dotSizes(m.length, s);
  let d = "";
  m.forEach((row, r) =>
    row.forEach((dark, c) => {
      if (!dark && free(r, c)) d += smallModule(s.modules, c + off, r + off, k(r, c));
    })
  );
  return d;
}

/**
 * Picture mode "scan protection": whole cells of one color (dark or light
 * modules), laid over the picture at low opacity so it leans toward the code.
 */
function veilPath(m: boolean[][], off: number, dark: boolean, keep: (r: number, c: number) => boolean): string {
  const free = freeModule(m.length);
  let d = "";
  m.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v === dark && free(r, c) && keep(r, c)) d += `M${c + off} ${r + off}h1v1h-1z`;
    })
  );
  return d;
}

/** Strongest veil opacity, at protection 1. */
const VEIL = 0.6;

/**
 * The veil in a few opacity steps: full outside the subject area, fading to a
 * third inside it, so the subject stays clear while the rest protects the scan.
 */
function veils(m: boolean[][], s: QrSettings, off: number) {
  const n = m.length;
  const step = (r: number, c: number) => Math.round(focusMask(s, (c + 0.5) / n, (r + 0.5) / n) * 3);
  return [0, 1, 2, 3].map((i) => ({
    alpha: f(s.protect * VEIL * (1 - (i / 3) * (2 / 3))),
    dark: veilPath(m, off, true, (r, c) => step(r, c) === i),
    light: veilPath(m, off, false, (r, c) => step(r, c) === i),
  }));
}

/** Picture mode: solid card-colored squares behind the finder and alignment patterns. */
export function patternGround(n: number, off: number, eyes: QrEye): string {
  // Rounded to follow the eye style; a small radius keeps the separator ring light.
  const k = eyes === "square" ? 0 : 1.5;
  let d = "";
  for (const [x, y] of [
    [0, 0],
    [n - 8, 0],
    [0, n - 8],
  ])
    d += rr(x + off, y + off, 8, 8, [k, k, k, k]);
  for (const [ar, ac] of alignCentres(n))
    d += rr(ac - 2 + off, ar - 2 + off, 5, 5, [k * 0.7, k * 0.7, k * 0.7, k * 0.7]);
  return d;
}

/**
 * The whole code as one SVG path in module units (fill-rule evenodd), shared
 * by the canvas (via Path2D) and the SVG export so they always match.
 * `picture` shrinks the free modules to dots so the picture shows between them.
 */
export function qrPath(m: boolean[][], s: QrSettings, off: number, picture = false): string {
  const n = m.length;
  const k = dotSizes(n, s);
  // Finder and alignment patterns are drawn whole below: decoders look for their
  // ring ratios, which separate dots or diamonds would break.
  const aligns = alignCentres(n);
  const free = freeModule(n);
  const dark = (r: number, c: number) => free(r, c) && m[r][c];
  let d = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!dark(r, c)) continue;
      const x = c + off;
      const y = r + off;
      if (picture) d += smallModule(s.modules, x, y, k(r, c));
      else if (s.modules === "dots") d += circle(x + 0.5, y + 0.5, 0.45);
      else if (s.modules === "diamond")
        d += `M${x + 0.5} ${y}L${x + 1} ${y + 0.5}L${x + 0.5} ${y + 1}L${x} ${y + 0.5}Z`;
      else if (s.modules === "rounded") {
        // Round a corner only where both neighbours touching it are light: blobs join smoothly.
        const up = dark(r - 1, c);
        const dn = dark(r + 1, c);
        const lf = dark(r, c - 1);
        const rt = dark(r, c + 1);
        const k = 0.5;
        d += rr(x, y, 1, 1, [!up && !lf ? k : 0, !up && !rt ? k : 0, !dn && !rt ? k : 0, !dn && !lf ? k : 0]);
      } else d += `M${x} ${y}h1v1h-1z`;
    }
  }
  for (const [ar, ac] of aligns) {
    const x = ac - 2 + off;
    const y = ar - 2 + off;
    if (s.eyes === "circle")
      d += circle(x + 2.5, y + 2.5, 2.5) + circle(x + 2.5, y + 2.5, 1.5) + circle(x + 2.5, y + 2.5, 0.5);
    else {
      const [a, b, c] = s.eyes === "rounded" ? [1.6, 0.9, 0.4] : [0, 0, 0];
      d += rr(x, y, 5, 5, [a, a, a, a]) + rr(x + 1, y + 1, 3, 3, [b, b, b, b]) + rr(x + 2, y + 2, 1, 1, [c, c, c, c]);
    }
  }
  for (const [er, ec] of [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ]) {
    const x = ec + off;
    const y = er + off;
    if (s.eyes === "circle") {
      d += circle(x + 3.5, y + 3.5, 3.5) + circle(x + 3.5, y + 3.5, 2.5) + circle(x + 3.5, y + 3.5, 1.5);
    } else {
      const [a, b, c] = s.eyes === "rounded" ? [2.2, 1.4, 1] : [0, 0, 0];
      d += rr(x, y, 7, 7, [a, a, a, a]) + rr(x + 1, y + 1, 5, 5, [b, b, b, b]) + rr(x + 2, y + 2, 3, 3, [c, c, c, c]);
    }
  }
  return d;
}

/** The ink: flat or a diagonal gradient across the code. */
function ink(ctx: CanvasRenderingContext2D, s: QrSettings, off: number, n: number) {
  if (!s.gradient) return s.fg;
  const g = ctx.createLinearGradient(off, off, off + n, off + n);
  g.addColorStop(0, s.fg);
  g.addColorStop(1, s.fg2);
  return g;
}

/** Draws at canvas size. `layer` is the picture from pictureLayer (picture mode). */
export function drawQr(
  ctx: CanvasRenderingContext2D,
  m: boolean[][],
  s: QrSettings,
  logo?: { img: CanvasImageSource; meta: QrLogo },
  layer?: CanvasImageSource
) {
  const { width } = ctx.canvas;
  const n = m.length;
  const { total, off } = qrLayout(n, s);
  ctx.save();
  ctx.clearRect(0, 0, width, width);
  ctx.scale(width / total, width / total);
  ctx.fillStyle = s.bg;
  ctx.fillRect(0, 0, total, total);
  if (layer) {
    ctx.save();
    ctx.clip(new Path2D(rr(off, off, n, n, [0.6, 0.6, 0.6, 0.6])));
    ctx.drawImage(layer, off, off, n, n);
    for (const v of veils(m, s, off)) {
      ctx.globalAlpha = v.alpha;
      ctx.fillStyle = ink(ctx, s, off, n);
      ctx.fill(new Path2D(v.dark));
      ctx.fillStyle = s.bg;
      ctx.fill(new Path2D(v.light));
    }
    ctx.restore();
    ctx.fillStyle = s.bg;
    ctx.fill(new Path2D(patternGround(n, off, s.eyes) + lightPath(m, s, off)));
  }
  ctx.fillStyle = ink(ctx, s, off, n);
  ctx.fill(new Path2D(qrPath(m, s, off, !!layer)), "evenodd");
  if (logo) {
    const { pad, img } = logoBox(n, off, logo.meta);
    ctx.fillStyle = s.bg;
    ctx.beginPath();
    ctx.roundRect(pad.x, pad.y, pad.w, pad.h, 1);
    ctx.fill();
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(logo.img, img.x, img.y, img.w, img.h);
  }
  ctx.restore();
}

/** `layerUrl` is the pictureLayer as a data URL (picture mode). */
export function qrSvg(m: boolean[][], s: QrSettings, logo?: QrLogo, layerUrl?: string): string {
  const n = m.length;
  const { total, off } = qrLayout(n, s);
  const fill = s.gradient ? "url(#ink)" : s.fg;
  const defs = s.gradient
    ? `<defs><linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="${off}" y1="${off}" x2="${off + n}" y2="${off + n}">` +
      `<stop offset="0" stop-color="${s.fg}"/><stop offset="1" stop-color="${s.fg2}"/></linearGradient></defs>`
    : "";
  const under = layerUrl
    ? `<clipPath id="pic"><path d="${rr(off, off, n, n, [0.6, 0.6, 0.6, 0.6])}"/></clipPath>` +
      `<g clip-path="url(#pic)"><image href="${layerUrl}" x="${off}" y="${off}" width="${n}" height="${n}" preserveAspectRatio="none"/>` +
      veils(m, s, off)
        .map(
          (v) => `<g opacity="${v.alpha}"><path fill="${fill}" d="${v.dark}"/><path fill="${s.bg}" d="${v.light}"/></g>`
        )
        .join("") +
      `</g>` +
      `<path fill="${s.bg}" d="${patternGround(n, off, s.eyes)}${lightPath(m, s, off)}"/>`
    : "";
  let overlay = "";
  if (logo) {
    const { pad, img } = logoBox(n, off, logo);
    overlay =
      `<rect x="${pad.x}" y="${pad.y}" width="${pad.w}" height="${pad.h}" rx="1" fill="${s.bg}"/>` +
      `<image href="${logo.src}" x="${img.x}" y="${img.y}" width="${img.w}" height="${img.h}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${s.size}" height="${s.size}"${s.modules === "square" && s.eyes === "square" && !layerUrl ? ' shape-rendering="crispEdges"' : ""}>` +
    `${defs}<rect width="${total}" height="${total}" fill="${s.bg}"/>${under}<path fill="${fill}" fill-rule="evenodd" d="${qrPath(m, s, off, !!layerUrl)}"/>${overlay}</svg>`
  );
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** A scannability warning for the color pair, or null if it's fine. */
export function qrColorWarning(fg: string, bg: string): string | null {
  const lf = luminance(fg);
  const lb = luminance(bg);
  if (lf > lb) return "Light code on a dark background — many scanners can't read inverted codes.";
  if ((lb + 0.05) / (lf + 0.05) < 4) return "Low contrast — some scanners may fail to read this.";
  return null;
}
