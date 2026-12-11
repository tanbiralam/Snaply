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
  /** Plate color behind the code (the whole background when there's no backdrop). */
  bg: string;
  modules: QrModule;
  eyes: QrEye;
  /** A GRADIENT_TEXTURES name painted around the code, or "" for none. */
  backdrop: string;
  /**
   * Photo mode only: each module's size as a share of its cell. The photo shows
   * between the dots; bigger dots scan more reliably ("scan protection").
   */
  dot: number;
}

export const QR_SIZES = [256, 512, 1024, 2048] as const;
export const QR_MARGIN = [0, 8] as const;
export const QR_DOT = [0.3, 0.8] as const;

export const defaultQr: QrSettings = {
  text: "https://snaply.live",
  ecc: "M",
  size: 1024,
  margin: 3,
  fg: "#23284f",
  fg2: "#7a4f8f",
  gradient: true,
  bg: "#ffffff",
  modules: "rounded",
  eyes: "rounded",
  backdrop: "Indigo hour",
  dot: 0.5,
};

const HEX = /^#[0-9a-f]{6}$/i;

/** Validates persisted settings field by field, falling back to defaults. */
export function parseQr(raw: unknown): QrSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultQr;
  return {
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
    dot: typeof r.dot === "number" && Number.isFinite(r.dot) ? Math.min(QR_DOT[1], Math.max(QR_DOT[0], r.dot)) : d.dot,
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

/** A photo drawn under the code in photo mode (never persisted). */
export type QrPhoto = Omit<QrLogo, "scale">;

/** Logo share of code width. Above ~25% even level H stops recovering reliably. */
export const QR_LOGO_SCALE = [0.1, 0.25] as const;

/**
 * Layout in module units. With a backdrop the code sits on a rounded plate
 * (at least the 4-module quiet zone the spec asks for) inside a frame where the art shows.
 */
export function qrLayout(n: number, s: QrSettings) {
  const pad = s.backdrop ? Math.max(4, s.margin) : s.margin;
  const frame = s.backdrop ? Math.max(2, Math.round((n + 2 * pad) * 0.12)) : 0;
  return { total: n + 2 * (pad + frame), off: pad + frame, plate: frame };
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

/** One module shrunk to `k` of its cell, centred (photo mode). */
function smallModule(shape: QrModule, x: number, y: number, k: number) {
  const o = (1 - k) / 2;
  if (shape === "dots") return circle(x + 0.5, y + 0.5, k / 2);
  if (shape === "diamond")
    return `M${f(x + 0.5)} ${f(y + o)}L${f(x + 1 - o)} ${f(y + 0.5)}L${f(x + 0.5)} ${f(y + 1 - o)}L${f(x + o)} ${f(y + 0.5)}Z`;
  const rad = shape === "rounded" ? f(k * 0.3) : 0;
  return rr(x + o, y + o, k, k, [rad, rad, rad, rad]);
}

/**
 * Photo mode: the light modules as dots, painted in the plate color so they
 * read light over any photo.
 */
export function lightPath(m: boolean[][], s: QrSettings, off: number): string {
  const free = freeModule(m.length);
  let d = "";
  m.forEach((row, r) =>
    row.forEach((dark, c) => {
      if (!dark && free(r, c)) d += smallModule(s.modules, c + off, r + off, s.dot);
    })
  );
  return d;
}

/** Photo mode: solid plate-colored squares behind the finder and alignment patterns. */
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
  for (const [ar, ac] of alignCentres(n)) d += rr(ac - 2 + off, ar - 2 + off, 5, 5, [k * 0.7, k * 0.7, k * 0.7, k * 0.7]);
  return d;
}

/**
 * The whole code as one SVG path in module units (fill-rule evenodd), shared
 * by the canvas (via Path2D) and the SVG export so they always match.
 * `photo` shrinks the free modules to dots so a photo shows between them.
 */
export function qrPath(m: boolean[][], s: QrSettings, off: number, photo = false): string {
  const n = m.length;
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
      if (photo) d += smallModule(s.modules, x, y, s.dot);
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

/** Plate behind the code when there's a backdrop. */
const platePath = (total: number, plate: number) =>
  rr(plate, plate, total - 2 * plate, total - 2 * plate, [1.5, 1.5, 1.5, 1.5]);

/**
 * Draws at canvas size. `art` is the backdrop already rendered at canvas size
 * (callers cache it; it only changes with backdrop and size).
 */
export function drawQr(
  ctx: CanvasRenderingContext2D,
  m: boolean[][],
  s: QrSettings,
  logo?: { img: CanvasImageSource; meta: QrLogo },
  art?: CanvasImageSource,
  photo?: { img: CanvasImageSource; meta: QrPhoto }
) {
  const { width } = ctx.canvas;
  const n = m.length;
  const { total, off, plate } = qrLayout(n, s);
  const cell = width / total;
  ctx.save();
  ctx.clearRect(0, 0, width, width);
  if (s.backdrop && art) ctx.drawImage(art, 0, 0, width, width);
  ctx.scale(cell, cell);
  ctx.fillStyle = s.bg;
  if (s.backdrop) {
    // Soft shadow lifts the plate off the art.
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = cell * 1.2;
    ctx.shadowOffsetY = cell * 0.3;
    ctx.fill(new Path2D(platePath(total, plate)));
    ctx.shadowColor = "transparent";
  } else ctx.fillRect(0, 0, total, total);
  if (photo) {
    const { x, y, w, h } = coverCrop(photo.meta);
    ctx.save();
    ctx.clip(new Path2D(rr(off, off, n, n, [0.6, 0.6, 0.6, 0.6])));
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(photo.img, x, y, w, h, off, off, n, n);
    ctx.restore();
    ctx.fillStyle = s.bg;
    ctx.fill(new Path2D(patternGround(n, off, s.eyes)));
    ctx.fill(new Path2D(lightPath(m, s, off)));
  }
  if (s.gradient) {
    const g = ctx.createLinearGradient(off, off, off + n, off + n);
    g.addColorStop(0, s.fg);
    g.addColorStop(1, s.fg2);
    ctx.fillStyle = g;
  } else ctx.fillStyle = s.fg;
  ctx.fill(new Path2D(qrPath(m, s, off, !!photo)), "evenodd");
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

/** Source rect (px) that cover-fits a photo into a square. */
function coverCrop(p: QrPhoto) {
  const side = Math.min(p.width, p.height);
  return { x: (p.width - side) / 2, y: (p.height - side) / 2, w: side, h: side };
}

/** `artUrl` is the backdrop as a data URL (embedded as an <image>). */
export function qrSvg(m: boolean[][], s: QrSettings, logo?: QrLogo, artUrl?: string, photo?: QrPhoto): string {
  const n = m.length;
  const { total, off, plate } = qrLayout(n, s);
  const ink = s.gradient ? "url(#ink)" : s.fg;
  const defs = s.gradient
    ? `<defs><linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="${off}" y1="${off}" x2="${off + n}" y2="${off + n}">` +
      `<stop offset="0" stop-color="${s.fg}"/><stop offset="1" stop-color="${s.fg2}"/></linearGradient></defs>`
    : "";
  const ground =
    s.backdrop && artUrl
      ? `<image href="${artUrl}" width="${total}" height="${total}" preserveAspectRatio="none"/>` +
        `<path fill="${s.bg}" d="${platePath(total, plate)}"/>`
      : `<rect width="${total}" height="${total}" fill="${s.bg}"/>`;
  const under = photo
    ? `<clipPath id="ph"><path d="${rr(off, off, n, n, [0.6, 0.6, 0.6, 0.6])}"/></clipPath>` +
      `<image href="${photo.src}" x="${off}" y="${off}" width="${n}" height="${n}" preserveAspectRatio="xMidYMid slice" clip-path="url(#ph)"/>` +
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
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${s.size}" height="${s.size}"${s.modules === "square" && s.eyes === "square" ? ' shape-rendering="crispEdges"' : ""}>` +
    `${defs}${ground}${under}<path fill="${ink}" fill-rule="evenodd" d="${qrPath(m, s, off, !!photo)}"/>${overlay}</svg>`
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
