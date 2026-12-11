# Architecture Context

> This app has **no backend**. There is no server runtime, no database, no auth, and no user accounts. Everything runs in the browser and ships as static assets.

## Stack

| Layer       | Technology                        | Role                                                      |
| ----------- | --------------------------------- | --------------------------------------------------------- |
| Framework   | Next.js (App Router) + TypeScript | Routing, page shells, static export                       |
| UI          | Tailwind + shadcn/ui              | Styling and component primitives                          |
| Rendering   | HTML Canvas 2D API                | Shared image pipeline (draw, frame, export) for all tools |
| ML          | @imgly/background-removal         | In-browser background removal model (lazy-loaded)         |
| QR          | qrcode-generator, jsqr            | Module matrix only (MIT, ~20KB); drawing/export stays in `src/lib/qr.ts`. The scan check (`src/lib/qrScan.ts`) uses the browser's `BarcodeDetector` and falls back to jsQR (Apache-2.0), dynamically imported on first check within `/create/qr-code` |
| SVG         | SVGO 4 (`svgo/browser`)            | Bundled for client-side SVG minification, lazy-loaded on first use within `/optimize/svg-optimizer` — same lazy-load rule as the ML model (invariant 4) |
| Persistence | Browser localStorage              | Per-tool settings persisted across sessions               |
| Hosting     | Static hosting / CDN              | App ships as static assets (no server runtime required)   |

## System Boundaries

- `src/app/` — Route segments. Three category folders (`create/`, `edit/`, `optimize/`), each with a `layout.tsx` (tool-rail shell) and per-tool `page.tsx`. Owns routing and per-tool page composition only.
- `src/lib/canvas/` — The shared rendering pipeline: canvas helpers, letterboxing/aspect math, device mockups, and the export system. Owns all pixel-level image work; tools call into it, never reimplement it.
- `src/lib/registry/` — The single tool registry (`{ slug, category, name, description, keywords, icon }`). Owns the source of truth that the homepage grid, directory, command palette, sitemap, and metadata all read from.
- `src/components/` — Shared shell UI: navbar, command palette (Cmd+K), tool cards, pill strip, category chips, search input. Owns cross-tool UI; tool-specific controls live within their own tool page.

## Storage Model

- **localStorage**: Per-tool settings and preferences (last-used presets, quality values, dimensions). Keyed by tool slug. This is the only persistence layer — it is per-device and per-browser.
  - `watermark` — JSON `WmSettings` (`src/lib/watermark.ts`): kind, text, font, color, size, opacity, rotation, position, margin, tile. Read through `parseWm`, which clamps/validates each field and falls back per field. The logo image is never stored.
  - `blurhash` — JSON `{ x: number, y: number }` (components per axis, integers 1–9); invalid values fall back to 4×3.
  - `svg-optimizer` — JSON `{ precision: number }` (0–6, integer); invalid values fall back to 3.
  - `qr-code` — JSON `QrSettings` (`src/lib/qr.ts`): text, ecc, size, margin, fg, fg2, gradient, bg, modules, eyes, backdrop (a `GRADIENT_TEXTURES` name painted inside the code, or ""), and the picture-mode numbers in `QR_RANGES` (dot, focusDot, protect, fx, fy, fw, fh, soft, zoom, panX, panY, brightness, contrast, saturation, opacity) plus focus (ellipse/rect/off). The photo, like the logo, is never stored. Read through `parseQr`, which validates/clamps each field and falls back per field. The center logo is never stored.
  - `gradient` — JSON `GradientSettings` (`src/lib/gradient.ts`): shape, style, seed, width/height (must match a `GRADIENT_SIZES` preset), scale, warp, light, grain, colors (4 or 5 hex), dot (cell size), angle, bloom, aberration, vignette. Read through `parseGradient`, which clamps/validates each field and falls back per field (settings saved by earlier versions still load).
- **In-memory file handoff** (`src/lib/pending-file.ts`): the homepage dropzone keeps the picked `File` in a module variable and navigates client-side to the chosen tool; the tool takes it once on mount (`ImageUpload`, plus the Compress and SVG Optimizer editors, which have their own dropzones). It never touches storage or the network and is lost on a hard reload. Which tools are offered comes from the registry's `Tool.input` (`"image"` = PNG/JPEG/WebP, `"svg"`), via `getToolsForFile()`.
- **In-memory (Canvas / Blob)**: The working image and all generated output. Images exist only as in-memory canvas data and download Blobs; they are never serialized to a server, and only leave the browser via an explicit user-initiated download.

## Privacy Model

- There is no authentication, ownership, or access control because there is no shared or server-side state. Each user operates only on their own local browser session.
- Privacy is enforced by architecture, not policy: image data never leaves the device, so there is nothing to upload, store, or authorize access to.

## Invariants

1. No image data is ever sent to a server. All processing happens client-side; any feature that would require an upload is out of scope.
2. The tool registry is the single source of truth. The homepage, directory, command palette, sitemap, and metadata are all generated from it — tools are never hardcoded in more than one place.
3. Routes are always two-level and categorized (`/category/tool-name`) in kebab-case, noun-first, no abbreviations; the UI heading matches the slug. Non-tool pages (`/tools`, `/privacy`, `/terms`) are top-level and not in the registry.
4. Heavy assets/dependencies (e.g. the ~40MB background-removal model, the planned SVGO bundle) are lazy-loaded only on first use within their own route, never bundled globally.
5. Every raster tool reuses the shared canvas pipeline; no tool reimplements export, aspect math, or frame drawing. Text/markup tools that never touch pixels (the planned SVG Optimizer) are exempt from the canvas pipeline specifically, but still follow every other invariant (client-side only, registry-driven, own categorized route).
