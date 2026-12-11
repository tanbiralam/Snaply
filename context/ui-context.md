# UI Context

## Theme

The product ships with **both light and dark themes**, exact mirrors of each other — same layout, same spacing, same sizing, same radii. Only the color tokens swap.

The design direction is **Jade**: green-tinted graphite neutrals with a jade accent. The concept — every neutral in the system carries a subtle green undertone (never pure gray), which is what makes the UI read as designed rather than generated. The accent is a single jade green used sparingly: CTAs, active states, and icons — never large fills. The image being worked on is always the brightest, most prominent thing on screen; chrome stays quiet and tinted so the user's content is the focus.

Anti-vibe-coded signatures (non-negotiable):

- **Tinted neutrals only** — no pure grays (`#888`-style values) anywhere; every neutral comes from the green-tinted ramp below.
- **Sharper cards** — cards use 8px radius, not the soft-default 12px.
- **Mono metadata** — structural details (file sizes, dimensions, formats, counts, kicker labels, "soon" badges) render in the mono font at 11–12px. UI prose stays in sans.
- **Accent discipline** — jade appears only on interactive/active elements; success states share the jade family, so the accent never fights a second green.

### Theme switching

- **Light is the default** (changed 2026-11-23 with the landing redesign; was dark). The theme is controlled by a `data-theme` attribute on `<html>` (`data-theme="dark"` or `data-theme="light"`).
- The engine is `next-themes` (already in the codebase), configured with `attribute="data-theme"`, `defaultTheme="light"` (the user can still pick dark; `enableSystem` stays on). It persists the choice to localStorage and prevents the flash-of-wrong-theme on load — do not replace it with a hand-rolled provider.
- Every color is a CSS custom property defined twice — once under `:root[data-theme="dark"]` and once under `:root[data-theme="light"]`. Components reference only the variable name, never a raw hex value, so a theme switch never requires touching a component.

## Colors

All components must reference these tokens — no hardcoded hex values anywhere. Token names are identical across themes; only the values differ.

| Role                    | CSS Variable          | Dark      | Light     |
| ----------------------- | --------------------- | --------- | --------- |
| Page background         | `--bg-base`           | `#0E1311` | `#FAFDFB` |
| Surface                 | `--bg-surface`        | `#151C19` | `#EFF4F0` |
| Surface (raised)        | `--bg-elevated`       | `#1B2420` | `#FFFFFF` |
| Hover surface           | `--bg-hover`          | `#1F2A25` | `#E6EDE8` |
| Primary text            | `--text-primary`      | `#EDF4F0` | `#15201A` |
| Secondary text          | `--text-secondary`    | `#BFCBC4` | `#3E4A43` |
| Muted text              | `--text-muted`        | `#7E8E85` | `#6B7A70` |
| Primary accent          | `--accent-primary`    | `#3DDC97` | `#0B8A5C` |
| Accent hover            | `--accent-hover`      | `#5BE7AA` | `#09744D` |
| Accent text (on accent) | `--accent-foreground` | `#05291A` | `#FFFFFF` |
| Border (default)        | `--border-default`    | `#25312B` | `#DEE7E0` |
| Border (strong)         | `--border-strong`     | `#36473E` | `#C6D4C9` |
| Error                   | `--state-error`       | `#FF6B6B` | `#C92A2A` |
| Success                 | `--state-success`     | `#3DDC97` | `#0B8A5C` |
| Warning                 | `--state-warning`     | `#FFB224` | `#B45309` |
| Focus ring              | `--ring`              | `#3DDC97` | `#0B8A5C` |

Notes on the palette:

- Success intentionally shares the accent value — in this system, jade _is_ the positive color. Don't introduce a second green.
- `--accent-foreground` flips between themes: near-black ink on the bright dark-mode jade, white on the deep light-mode jade. Always pair accent fills with this token, never with `--text-primary`.
- Dark mode separates layers with borders and the elevation steps (`base → surface → elevated → hover`); shadows are a light-mode-only device.

Shadows (light theme only; dark relies on borders + elevation tokens):

| Role         | CSS Variable     | Value                                                           |
| ------------ | ---------------- | --------------------------------------------------------------- |
| Card shadow  | `--shadow-card`  | `0 1px 2px rgba(21,32,26,0.06), 0 1px 3px rgba(21,32,26,0.10)`  |
| Modal shadow | `--shadow-modal` | `0 8px 24px rgba(21,32,26,0.12), 0 2px 6px rgba(21,32,26,0.08)` |

Landing elevation (homepage only, both themes; `shadow-elev-*` utilities, defined in `index.css`):

- Each level is a 1px ring plus layered drop shadows, so elevated landing surfaces use **no border**. Light shadows are jade-tinted ink. Dark adds a faint inset top highlight and uses black shadows.
- `elev-1`: resting card / button. `elev-2`: hovered card (paired with a `-translate-y-1` lift). `elev-3`: floating panel (hero dropzone, frosted `bg-card/70` + `backdrop-blur-2xl`). `elev-inset`: recessed well inside a panel.
- The tool pages keep the border-based rules above.

Landing copy rules (to avoid the generated look): no small uppercase monospace eyebrow labels, single-color headlines (no accent-colored half), and no icon-in-a-tinted-square decorations. Monospace is only for real data (dimensions, file sizes, the photo credit).

## Typography

Fonts:

| Role      | Font       | Variable      | Fallback                  |
| --------- | ---------- | ------------- | ------------------------- |
| UI text   | Geist Sans | `--font-sans` | `system-ui, sans-serif`   |
| Code/mono | Geist Mono | `--font-mono` | `ui-monospace, monospace` |

Mono usage (part of the design identity, not just code display): file sizes, image dimensions, format labels (`PNG · JPG · WEBP`), counts, kicker/eyebrow labels, "SOON" badges, and code-card previews. Mono metadata renders at 11–12px, medium weight, often letter-spaced (`0.05–0.1em`) and uppercase for kickers.

Type scale — every text element uses one of these exact steps. Sizes in px, line-height unitless (px in parens), weight numeric.

| Token       | Size | Line height | Weight | Tracking | Usage                        |
| ----------- | ---- | ----------- | ------ | -------- | ---------------------------- |
| `text-xs`   | 12px | 1.33 (16px) | 500    | 0        | Pills, badges, captions      |
| `text-sm`   | 14px | 1.43 (20px) | 400    | 0        | Body small, secondary labels |
| `text-base` | 16px | 1.5 (24px)  | 400    | 0        | Body, form inputs            |
| `text-lg`   | 18px | 1.44 (26px) | 500    | -0.005em | Card titles, section labels  |
| `text-xl`   | 20px | 1.4 (28px)  | 600    | -0.01em  | Tool page headings           |
| `text-2xl`  | 24px | 1.33 (32px) | 600    | -0.01em  | Sub-hero headings            |
| `text-3xl`  | 30px | 1.27 (38px) | 700    | -0.02em  | Section headings             |
| `text-5xl`  | 48px | 1.1 (53px)  | 700    | -0.02em  | Landing hero (desktop)       |

- Hero scales down to `text-3xl` (30px) on mobile (`< 640px`).
- Mono kicker/metadata sits at 11–12px regardless of context; it never scales with headings.

## Spacing scale

A single 4px-based scale. Every margin, gap, and padding value comes from here — no arbitrary pixel values.

| Token | Value |
| ----- | ----- |
| `0.5` | 2px   |
| `1`   | 4px   |
| `2`   | 8px   |
| `3`   | 12px  |
| `4`   | 16px  |
| `5`   | 20px  |
| `6`   | 24px  |
| `8`   | 32px  |
| `10`  | 40px  |
| `12`  | 48px  |
| `16`  | 64px  |
| `20`  | 80px  |
| `24`  | 96px  |

## Padding conventions

Fixed per component type so spacing is identical everywhere a type recurs.

| Element                 | Padding                                    |
| ----------------------- | ------------------------------------------ |
| Button (md, default)    | `8px` vertical, `16px` horizontal          |
| Button (sm)             | `6px` vertical, `12px` horizontal          |
| Button (lg / CTA)       | `12px` vertical, `24px` horizontal         |
| Input / select          | `8px` vertical, `12px` horizontal          |
| Tool card               | `20px` all sides                           |
| Panel / sidebar inner   | `16px` all sides                           |
| Modal body              | `24px` all sides                           |
| Pill / badge            | `2px` vertical, `10px` horizontal          |
| Page gutter (mobile)    | `16px` left/right                          |
| Page gutter (desktop)   | `24px` left/right                          |
| Section vertical rhythm | `80px` top/bottom between landing sections |

## Sizing

| Element                  | Size                                 |
| ------------------------ | ------------------------------------ |
| Navbar height            | `56px`                               |
| Button height (sm/md/lg) | `32px` / `40px` / `48px`             |
| Input height             | `40px`                               |
| Sidebar width            | `300px` (fixed)                      |
| Tool rail width          | `56px` (fixed, md+ only)             |
| Tool card min width      | `260px` (grid auto-fills above this) |
| Tool grid gap            | `16px`                               |
| Command palette width    | `560px` max, `90vw` on mobile        |
| Modal width              | `480px` max, `90vw` on mobile        |
| Content max width        | `1200px` centered                    |
| Hero copy max width      | `680px`                              |
| Icon (inline / button)   | `16px` / `20px`                      |
| Avatar (quote card)      | `40px`                               |
| Focus ring               | `2px` solid `--ring`, `2px` offset   |

## Border radius

Sharper than soft defaults — part of the tool-like identity.

| Context           | Class          | Value  |
| ----------------- | -------------- | ------ |
| Inline / small UI | `rounded-sm`   | 4px    |
| Buttons / inputs  | `rounded-md`   | 6px    |
| Cards / panels    | `rounded-lg`   | 8px    |
| Modals / overlays | `rounded-xl`   | 12px   |
| Pills / avatars   | `rounded-full` | 9999px |

(Tailwind's radius scale is remapped to these values in the config; never use Tailwind's default 12px+ radii on cards.)

## Component Library

shadcn/ui on top of Tailwind. Components live in `components/ui/`. Add new components via the shadcn CLI rather than writing from scratch. shadcn's HSL variables are mapped to the token table above in the Tailwind config, so generated components inherit both themes with zero per-component overrides.

## Layout Patterns

- **Landing hero (`/`, redesigned 2026-11-23; doblique.com was the *inspiration* only. Do not copy its centered stack, blue sky, copy or mascot)**: a full-bleed photo (`public/landing/hero.jpg`: misty hills by Ricardo Gomez Angel on Unsplash, 2560px, `next/image` `fill` + blur placeholder, `object-position 50% 40%`; a mono credit link sits bottom-right). In dark theme the photo is dimmed (`brightness 0.5`) and a `bg-background` layer with `mix-blend-mode: color` recolors it to the page's green-graphite hue, so its blue/cream tones don't clash with the dark neutrals. On top sits a "mist" overlay: `--background` washes in from the left (copy side, about 92% → 5% opacity) and up from the bottom (into the next section), so one photo works in both themes. Navbar in `overlay` mode on top. Two columns on `lg` (stacked below): left has a mono kicker, a large left-aligned headline (`clamp(2.75rem, 5.6vw, 4.75rem)`, weight 700, leading 0.98, tracking -0.045em) with the last phrase in jade, one paragraph, a pill "Browse all N tools" link and a mono "or press ⌘K" hint (hidden on phones). Right has `HeroDropzone`: a frosted `rounded-2xl` panel (`bg-background/75`, `backdrop-blur-xl`) around a dashed `rounded-xl` drop area with a jade icon chip, "Drop an image to find a tool", and a jade "Choose an image" button, plus a mono footer ("Never uploaded", "PNG · JPG · WEBP · SVG"). A picked file swaps in the tools whose registry `input` matches it; choosing one opens that tool with the file loaded.
- **Landing (below the hero)**: single-column scroll, `1200px` max content width, `80px` vertical rhythm between sections — one flat tool grid (every tool, no category subheadings — Create/Edit/Optimize's uneven counts (5/5/1) made per-category subgrids wrap into lonely orphan cards and a near-empty Optimize section, dropped 2026-09-27; category browsing lives on `/tools` instead), privacy/free-forever section, FAQ, final CTA.
- **Tool grid card** (`FeaturedToolCard` on the landing page, `ToolCard` on `/tools`): a `16:9` `ToolPreview` (`src/components/ToolPreview.tsx`), then icon (jade) → title → one-line description. As of 2026-11-23 the previews are **live CSS compositions of the hero photo showing each tool's effect** (crop frame + handles for Resize, a backdrop-blur box for Redact, a sharp/pixelated split with a "2.4 MB → 310 KB" pill for Compress, a checkerboard cut-out for Remove Background, a tiled "© Snaply" for Watermark, an EXIF panel with GPS struck out for Metadata, app-icon sizes for Favicon, a decorative pseudo-QR, etc.). They replaced the 15 dark promo stills (`public/landing/thumbs/`, deleted), which read as generic and clashed with the light hero. Pixelation uses `public/landing/hero-tiny.png` (24px) scaled with `image-rendering: pixelated`. In dark theme the card photos are dimmed and desaturated (`brightness .75`, `saturate .6`) to sit with the green-graphite neutrals. Hardcoded colors inside previews (code-syntax bars, the gradient mesh, the QR's white) are content illustration, not UI chrome. A new tool without a preview entry falls back to the plain photo. **Live previews** (2026-11-23): **all 15 cards are interactive**, in one client component (`ToolPreview.tsx`, "use client", rendered by the server `FeaturedToolCard` / `ToolCard`). The pointer writes `--px/--py` (0–1) as CSS variables (no re-renders), registered with `@property` in `index.css`, so a card follows with an 80 ms smoothing and eases back to rest over 600 ms on leave. Each card plays a demo sweep when it scrolls into view: once with a mouse, on every re-entry on touch (`hover: none`), since touch can't scrub; nothing moves under reduced motion. A `live(rest, sweep, render)` factory builds most previews. Each tool has its own interaction so the grid doesn't feel samey: Screenshot 3D tilt; OG parallax; Code line highlight snapped with CSS `round()`; Favicon dock magnification (`abs` = `max(d,-d)`); Quote highlighter; QR scan line; Gradient a real `renderGradient` (Aurora, x→warp, y→light, `gradient.ts` loaded on first interaction/demo, 15 KB poster until then); Resize crop box with its size label; Metadata GPS strike-through draws in; Redact blur box follows; Remove Background original wipes back over a drop-shadowed cut-out; Watermark © mark follows; Compress before/after split; SVG Optimizer split with Bézier-sampled anchor clutter vs the clean shape; BlurHash a sharp ellipse lens (note: `radial-gradient(circle <percent>)` is invalid CSS and silently drops the mask; use `ellipse` for percentages). A `soon` card shows an empty muted `16:9` placeholder with the `SOON` badge.
- **Directory (`/tools`)**: sticky search input + category chips (top, `56px` below navbar) above a responsive card grid (`260px` min cards, `16px` gap) that live-filters as the user types.
- **Tool page**: full-viewport working area — `56px` tool rail on the far left (md+), fixed `300px` control sidebar, fluid center canvas preview.
- **Tool rail**: `56px` wide, full height, `1px --border-default` right border, `--bg-surface` fill. Top slot (`56px`, aligned with the tool header) is a search button that opens the command palette; then every live tool from the registry as a `40px` icon button, grouped by category with a `1px` divider between groups; an "All tools" link to `/tools` pinned at the bottom. Icons `20px`, `--text-muted`; hover `--bg-hover`; the current tool is jade (`--accent-primary` icon on a `primary/15` tint) with `aria-current="page"`. Tool name appears in a tooltip to the right. Hidden below `md` (phones navigate via the logo and the directory). Replaces the originally planned breadcrumb + related-tools footer: the tool header already names the tool, and the rail shows where it sits among the others.
- **Sidebars**: fixed `300px` width with a `1px --border-default` separator and `16px` inner padding.
- **Command palette**: centered overlay, `560px` max width, backdrop blur, opened via Cmd+K.
- **Logo** (`BrandMark` / `LogoSymbol`, `src/components/BrandMark.tsx`): an inline-SVG viewfinder mark (four rounded L-shaped crop corners in `currentColor` around a solid `fill-primary` dot, 32-unit viewBox, stroke 3), followed by the wordmark "Snaply" as live Geist bold text with `-0.045em` tracking. It follows the theme with no image swap. `lg` (28px mark / 26px text) in the landing navbar, `sm` (22px / 20px) in tool headers. On hover the corners open 8% and the dot tightens to 90%. Favicons live in `src/app/`: `icon.svg` (switches ink/jade by `prefers-color-scheme`), `favicon.ico` (16/32/48 PNG-in-ICO, light colors), `apple-icon.png` (180px, dark ink tile). Keep `icon.svg` in sync with `LogoSymbol`.
- **Navbar**: logo (`BrandMark size="lg"`), then Create / Edit / Optimize dropdown menus (each lists that category's live tools with icon chips, from the registry), then "All tools"; on the right a pill search button (`⌘K` badge, opens the palette), GitHub and theme toggle as round buttons. Default mode: `56px`, sticky, `1px` bottom border (`/tools`). `overlay` mode (landing): `80px`, absolute and transparent over the hero photo. Category menus hide below `md`.
- **Tool cards**: icon (jade) → title (sans, text-lg) → description (sans, text-sm, muted) → mono metadata line (11px). Coming-soon tools show a mono `SOON` badge, top-right.

## Icons

Lucide React. Stroke-based icons only, `1.5px` stroke width. Sizes: `16px` inline, `20px` in buttons. Tool-card icons render in `--accent-primary`. Each tool's registry entry carries its own Lucide icon name so the grid, palette, and nav stay consistent.

## Motion

| Interaction        | Duration | Easing                       |
| ------------------ | -------- | ---------------------------- |
| Hover / color      | 120ms    | `ease-out`                   |
| Theme switch       | 200ms    | `ease-in-out`, whole-page crossfade via the View Transitions API (`document.startViewTransition`), not a per-element CSS `transition` — see [Architecture Decisions](progress-tracker.md) for why |
| Modal / palette in | 160ms    | `cubic-bezier(0.16,1,0.3,1)` |
| Card lift on hover | 120ms    | `ease-out` (translateY -2px) |
| Press (touch + mouse) | 75ms | `active:scale-[0.98]` cards / `[0.97]` buttons, `motion-safe:` |

Card hover also steps the border from `--border-default` to `--border-strong`. Respect `prefers-reduced-motion`: disable transforms and shorten transitions to color-only.

**Touch.** `hoverOnlyWhenSupported` is on in `tailwind.config.ts`, so `hover:` only fires on hover-capable pointers and never sticks after a tap. Consequences: every tappable surface needs an `active:` press state (the WebKit tap highlight is off globally in `index.css`), and anything revealed only on hover (`opacity-0 group-hover:opacity-100`) must also add `[@media(hover:none)]:opacity-100`, or touch users can't reach it. Copy that assumes a mouse ("Drop an image") swaps under `[@media(pointer:coarse)]`.

## Landing photos (Unsplash License)

One image per tool card; no card repeats another's image. Hero and Compress: misty hills (dTSaC-S-7fs, Ricardo Gomez Angel, credited in the hero). Remove Background + dropzone print: woman in fog (QZRAaYfmvA8, Brooke Cagle; `portrait-cutout.webp` made with our own Remove Background tool). Metadata + print: foggy street (kt3XweVKLCU, Mika Wegelius). Watermark + print + closing panel (mirrored): mug on a rainy ledge (2L19uSuLHqw, Chris Trinh). Resize: misty sea rocks (4dxrQkx1lq4, Griffin Wooldridge). Redact: white desk (MNd-Rka1o0Q, Arnel Hasanovic). BlurHash: misty lake (f-mNNUmhbrM, Carrie Borden). Screenshot window: ranunculus (Uzgd2pL2Xqg, IRa Kang). IDs are unsplash.com/photos/<id>. OG, Code, Quote, QR and Favicon cards use Gradient Generator textures (`public/landing/tex-*.webp`).
