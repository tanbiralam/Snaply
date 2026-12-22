// DOM half of the ASCII tool: resample a decoded image to the grid, and draw a grid to a canvas.
// The pure conversion lives in ascii.ts.

import {
  gridSize,
  isBraille,
  type AsciiGrid,
  type AsciiSettings,
  type GeometrySettings,
  type Pixels,
} from "@/lib/ascii";
import type { DecodedSource } from "@/lib/decode";

const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
/** Font size (px) at scale 1; a cell is 0.6em wide, and as tall as the aspect setting dictates. */
const BASE_FONT = 14;
const MAX_SIDE = 16000;
const MAX_AREA = 120_000_000;

type Drawable = DecodedSource | HTMLImageElement;

const dims = (d: Drawable) =>
  d instanceof HTMLImageElement ? { w: d.naturalWidth, h: d.naturalHeight } : { w: d.width, h: d.height };

/** Pixels the converter needs: one per cell, or a 2×4 block per cell for braille. */
export function sampleSize(src: Drawable, s: GeometrySettings) {
  const { w, h } = dims(src);
  const { cols, rows } = gridSize(w, h, s);
  return isBraille(s) ? { w: cols * 2, h: rows * 4 } : { w: cols, h: rows };
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2d context");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return { c, ctx };
}

/**
 * Downscale to outW×outH. A single drawImage from a huge photo aliases badly, so halve
 * repeatedly (an approximate box filter) until within 2× of the target.
 */
export function resample(src: Drawable, outW: number, outH: number): Pixels {
  let cur: CanvasImageSource = src;
  let { w: cw, h: ch } = dims(src);
  while (cw > outW * 2 || ch > outH * 2) {
    const nw = Math.max(outW, Math.ceil(cw / 2));
    const nh = Math.max(outH, Math.ceil(ch / 2));
    const step = makeCanvas(nw, nh);
    step.ctx.drawImage(cur, 0, 0, nw, nh);
    cur = step.c;
    cw = nw;
    ch = nh;
  }
  const fin = makeCanvas(outW, outH);
  fin.ctx.drawImage(cur, 0, 0, outW, outH);
  const { data } = fin.ctx.getImageData(0, 0, outW, outH);
  return { width: outW, height: outH, data };
}

/** Largest scale ≤ `want` whose canvas stays inside browser limits. */
export function fitScale(g: AsciiGrid, s: AsciiSettings, want: number) {
  const bw = g.cols * BASE_FONT * 0.6;
  const bh = g.rows * ((BASE_FONT * 0.6) / (s.aspect / 100));
  return Math.max(0.1, Math.min(want, MAX_SIDE / bw, MAX_SIDE / bh, Math.sqrt(MAX_AREA / (bw * bh))));
}

/** Scale at which the preview is at least ~1400px wide, so small grids don't look blurry. */
export const previewScale = (g: AsciiGrid, s: AsciiSettings) =>
  fitScale(g, s, Math.min(4, Math.max(1, 1400 / (g.cols * BASE_FONT * 0.6))));

// Shade blocks are drawn as rects so they tile with no seams (font glyphs are shorter than the cell).
const SHADE: Record<string, number> = { "░": 0.25, "▒": 0.5, "▓": 0.75, "█": 1 };

/** Draw the grid onto `canvas` (resizing it). Each glyph is centered in its own cell, so grids stay aligned in any font. */
export function drawAscii(canvas: HTMLCanvasElement, g: AsciiGrid, s: AsciiSettings, scale: number) {
  const cw = BASE_FONT * 0.6 * scale;
  const ch = cw / (s.aspect / 100);
  canvas.width = Math.ceil(g.cols * cw);
  canvas.height = Math.ceil(g.rows * ch);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (s.bg === "transparent") ctx.clearRect(0, 0, canvas.width, canvas.height);
  else {
    ctx.fillStyle = s.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.font = `${BASE_FONT * scale}px ${MONO}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = s.fg;
  let last = s.fg;
  for (let y = 0; y < g.rows; y++) {
    for (let x = 0; x < g.cols; x++) {
      const i = y * g.cols + x;
      const c = g.cells[i];
      if (c === " " || c === "\u2800") continue;
      if (g.colors) {
        const col = `rgb(${g.colors[i * 3]},${g.colors[i * 3 + 1]},${g.colors[i * 3 + 2]})`;
        if (col !== last) {
          ctx.fillStyle = col;
          last = col;
        }
      }
      const a = SHADE[c];
      if (a) {
        ctx.globalAlpha = a;
        ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);
        ctx.globalAlpha = 1;
      } else ctx.fillText(c, (x + 0.5) * cw, (y + 0.55) * ch);
    }
  }
}

/** Built-in demo image (shaded spheres on a gradient) so the tool can be tried without a file. */
export function makeSample(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 800;
  c.height = 560;
  const x = c.getContext("2d");
  if (!x) throw new Error("no 2d context");
  const bg = x.createLinearGradient(0, 0, 800, 560);
  bg.addColorStop(0, "#1d4ed8");
  bg.addColorStop(1, "#f59e0b");
  x.fillStyle = bg;
  x.fillRect(0, 0, 800, 560);
  const ball = (cx: number, cy: number, r: number, mid: string) => {
    const g = x.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.05, cx, cy, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.45, mid);
    g.addColorStop(1, "#12060c");
    x.fillStyle = g;
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    x.fill();
  };
  ball(300, 290, 210, "#e11d48");
  ball(590, 360, 110, "#14b8a6");
  return c;
}
