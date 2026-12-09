# art.dcesares.dev v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `subagent-driven-development` (recommended) or `executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `art.dcesares.dev` — a gallery-first static photography showcase on Astro + Vercel using **The Membrane Palette** (`v2.2.0`), featuring an exploratory **Editorial Wall** with 4 fluid **Arrangements**, dedicated **Exhibition View** routes with build-time EXIF **Technical Metadata**, non-destructive image protection, and the initial 10-photo *Saúde, Rio de Janeiro (2026)* **Series**.

**Architecture:** Static Astro 5 site on Vercel with zero database or CMS. Core logic is organized into three deep, testable TypeScript modules — `media-source` (local asset seam for future object-storage migration per ADR-0001), `exif` (build-time `exifr` extraction + override merge), and `arrangements` (pure ordering/grouping engine) — feeding static Astro pages with native View Transitions, Membrane Palette `v2.2.0` CSS tokens/fonts, and a lightweight client controller for FLIP rearrangement, keyboard/swipe navigation, theme toggle, and quiet image protection.

**Tech Stack:** Astro 5 (static output, `@astrojs/vercel` or static Vercel deploy, native View Transitions, Sharp image optimization), TypeScript (strict), `@idcesares/the-membrane-palette` (`github:idcesares/The-Membrane-Palette#v2.2.0`), `exifr`, Vitest (unit tests), Playwright / browser visual verification + `anti-ui-slop` finish gate (`count-finish.mjs`).

**Spec:** [GLOSSARY.md](../../../GLOSSARY.md), [ADR-0001](../../adr/0001-static-astro-with-local-media-seam.md), and the confirmed Shared Understanding + Design Contract below.

## Design Contract (Development-Only — Never Rendered to Users)

- **Authority:** Preserve & Extend **The Membrane Palette** (`v2.2.0`). All colors, typography (Fraunces, Instrument Sans, JetBrains Mono), spacing, and transitions come strictly from semantic `--color-*`, `--space-*`, `--transition-*` tokens. Never use raw hex colors, Tier 1 primitives, or unapproved fonts.
- **Thesis:** First viewport opens immediately on uncropped **Photographs** in a variable-aspect **Editorial Wall** on Rich Charcoal (default dark mode), dealing a fresh randomized view on load with smooth FLIP rearrangement across 4 **Arrangements** and seamless View Transition morphing into a dedicated **Exhibition View** (`/p/<slug>`).
- **Shape & Anti-Slop Lock:** Photographs have `0px` corners (preserving pure framing); UI chrome uses Membrane Palette pills (`9999px`) and surface radii (`--radius-md`, `--radius-lg`). Zero emoji in UI chrome, zero arbitrary gradients, zero watermarks, zero inert controls.
- **Factuality:** About/Contact copy uses only verified facts from Membrane Palette's `PROFILE.md` (Isaac D'Césares — researcher and master's candidate at UFRJ, educator, and developer).

## Global Constraints

- Static Astro build deployable to Vercel with no database, CMS, or admin panel.
- `@idcesares/the-membrane-palette` installed as a pinned Git dependency (`github:idcesares/The-Membrane-Palette#v2.2.0`) — zero external CDN links at runtime.
- Default color scheme is Rich Charcoal (`dark`) on first visit, with a persisted manual toggle to Warm Cream (`light`) and zero flash of wrong theme.
- Non-destructive protection only: responsive `AVIF`/`WebP` derivatives (high quality `90`, capped at `2400px` long edge; raw originals never copied to `dist/`), quiet `contextmenu`/`dragstart`/`-webkit-touch-callout: none` on photographs, no watermarks, no intrusive alert popups.
- English-only copy for v1.
- All domain identifiers and UI copy align with [GLOSSARY.md](../../../GLOSSARY.md).
- Respect `prefers-reduced-motion` on all FLIP and View Transition motion; put hover styles inside `@media (hover: hover)`.

## Review Focus

1. **Missing or stripped EXIF on uploaded JPEGs:** A photograph with no EXIF (like the 10 chat-uploaded images) must render cleanly without empty/undefined technical fields, while seamlessly displaying real EXIF the moment full-res originals replace them.
2. **Mixed portrait (9:16), landscape (16:9), and 5:4 aspect ratios:** No photograph may be cropped in the **Editorial Wall** or **Exhibition View**; narrow phone viewports (`390px`) must never overflow horizontally.
3. **Theme flash & View Transition persistence:** Switching to Warm Cream (light) and navigating to an **Exhibition View** (`/p/<slug>`) via View Transitions must preserve the chosen theme with zero flash back to dark.
4. **Reduced motion & no-JS resilience:** Under `prefers-reduced-motion: reduce`, rearrangement must snap cleanly without transform animations; with JS disabled, all photographs and `/p/<slug>` links must still render and navigate cleanly.
5. **Empty Series / ungrouped Photographs:** In the `series` **Arrangement**, photographs without a `series` value must collect cleanly without crashing or disappearing, and an empty catalog must render a composed Membrane `.mp-empty-state`.

---

### Task 1: Initialize Git, Astro Project & Membrane Palette Dependency

**Files:**
- Create: `.gitignore`, `package.json`, `tsconfig.json`, `astro.config.mjs`, `vitest.config.ts`
- Modify: none

**Interfaces:**
- Produces: Working `npm run dev`, `npm run build`, `npm run typecheck`, `npm test` scripts; installed `@idcesares/the-membrane-palette#v2.2.0`, `astro`, `exifr`, `sharp`, `vitest`.

- [ ] **Step 1: Initialize Git repository and `.gitignore`**

Run `git init` and create `.gitignore` ignoring `node_modules/`, `dist/`, `.astro/`, `.vercel/`, and OS temp files (keep `.agents/`, `AGENTS.md`, `GLOSSARY.md`, `docs/` tracked).

- [ ] **Step 2: Create `package.json`, `tsconfig.json`, `astro.config.mjs`, and `vitest.config.ts`**

Configure Astro static output (`output: 'static'`), strict TypeScript (`astro/tsconfigs/strict`), image defaults (`sharp`), and dependencies:
- `astro`, `exifr`, `@idcesares/the-membrane-palette: "github:idcesares/The-Membrane-Palette#v2.2.0"`
- devDependencies: `typescript`, `vitest`, `@astrojs/check`
Scripts: `dev`, `build`, `preview`, `typecheck`, `test`.

- [ ] **Step 3: Install dependencies and verify Astro + Vitest toolchain**

Run: `npm install && npm run typecheck`
Expected: Install succeeds including `@idcesares/the-membrane-palette`, and `typecheck` exits 0.

- [ ] **Step 4: Commit**

```bash
git add .gitignore package.json package-lock.json tsconfig.json astro.config.mjs vitest.config.ts AGENTS.md GLOSSARY.md docs/ .agents/
git commit -m "chore: initialize astro project with membrane palette v2.2.0"
```

---

### Task 2: Media-Source Seam & EXIF Technical Metadata Module (TDD)

**Files:**
- Create: `src/lib/types.ts`
- Create: `src/lib/media-source.ts`
- Create: `src/lib/exif.ts`
- Test: `tests/exif.test.ts`
- Test: `tests/media-source.test.ts`

**Interfaces:**
- Produces:
  - `src/lib/types.ts`: `TechnicalMetadata`, `EditorialMetadata`, `Photograph`, `ArrangementMode` (`'shuffled' | 'curated' | 'chronological' | 'series'`), `GalleryDensity` (`'editorial' | 'contact'`).
  - `src/lib/media-source.ts`: `MediaSourceAdapter` interface (`resolveFilePath(filename: string): string`) and `createLocalMediaSource(rootDir: string): MediaSourceAdapter`.
  - `src/lib/exif.ts`: `extractTechnicalMetadata(buffer: Buffer, overrides?: Partial<TechnicalMetadata>): Promise<TechnicalMetadata>` and `formatShutterSpeed(seconds: number): string`.

- [ ] **Step 1: Write failing tests in `tests/exif.test.ts` and `tests/media-source.test.ts`**

Test cases:
- `extractTechnicalMetadata` returns empty/undefined fields cleanly when given a valid JPEG buffer with no EXIF (Review Focus #1).
- `extractTechnicalMetadata` merges manual `overrides` over parsed EXIF fields without wiping unrelated parsed fields.
- `formatShutterSpeed` formats `0.004` → `"1/250s"`, `0.5` → `"1/2s"`, `2` → `"2s"`.
- `createLocalMediaSource` resolves relative filenames inside the configured directory and throws on path traversal (`../`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/exif.test.ts tests/media-source.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `src/lib/types.ts`, `src/lib/media-source.ts`, and `src/lib/exif.ts`**

Use `exifr.parse(buffer, { pick: [...] })` for camera (`Make`, `Model`), lens (`LensModel`), focal length (`FocalLength`), aperture (`FNumber`), shutter speed (`ExposureTime`), ISO (`ISO`), and capture date (`DateTimeOriginal`), formatted cleanly (`"35mm"`, `"f/2.8"`, `"1/250s"`, `"ISO 400"`, ISO date string).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/exif.test.ts tests/media-source.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/types.ts src/lib/media-source.ts src/lib/exif.ts tests/exif.test.ts tests/media-source.test.ts
git commit -m "feat: add media-source seam and build-time exif metadata extractor"
```

---

### Task 3: Arrangement Engine Module (TDD)

**Files:**
- Create: `src/lib/arrangements.ts`
- Test: `tests/arrangements.test.ts`

**Interfaces:**
- Consumes: `Photograph`, `ArrangementMode` from `src/lib/types.ts`.
- Produces:
  - `arrangePhotographs(photographs: readonly Photograph[], mode: ArrangementMode, seed?: number): Photograph[]`
  - `groupBySeries(photographs: readonly Photograph[]): Array<{ name: string; photographs: Photograph[] }>`
  - `getAdjacentSlugs(photographs: readonly Photograph[], currentSlug: string): { prev: string | null; next: string | null }`

- [ ] **Step 1: Write failing tests in `tests/arrangements.test.ts`**

Test cases:
- `shuffled` with a fixed `seed` returns deterministic permutation; two different seeds produce different orders; never mutates input array.
- `curated` sorts by `curatedOrder` ascending, placing unranked photographs after ranked ones sorted by date/slug.
- `chronological` sorts newest capture date (or `year` fallback) first, with deterministic slug tie-breaker.
- `groupBySeries` groups named **Series** together and collects ungrouped photographs under `"Standalone"` without dropping any item (Review Focus #5); handles empty array cleanly.
- `getAdjacentSlugs` wraps around cleanly for first/last item (or returns `null` for single-item catalog).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/arrangements.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/arrangements.ts`**

Use a lightweight Mulberry32 PRNG + Fisher-Yates shuffle for seeded randomization, pure non-mutating sorts for `curated` and `chronological`, and stable insertion-order grouping for `groupBySeries`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/arrangements.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/arrangements.ts tests/arrangements.test.ts
git commit -m "feat: add pure gallery arrangement and series grouping engine"
```

---

### Task 4: Content Collection Schema & Initial 10 Rio Photographs

**Files:**
- Create: `src/content.config.ts`
- Create: `src/content/photographs/` — 10 photograph `.jpg` files (copied from user uploads) + 10 co-located `.yaml` metadata files + `README.md` documenting the exact drop-in pattern for swapping full-res EXIF originals.
- Create: `src/lib/catalog.ts` (loads Astro Content Collection entries, resolves local assets via `media-source`, enriches each **Photograph** with build-time `extractTechnicalMetadata`).

**Interfaces:**
- Consumes: `src/lib/media-source.ts`, `src/lib/exif.ts`, `src/lib/types.ts`.
- Produces: `loadPhotographCatalog(): Promise<Photograph[]>` returning fully enriched, typed **Photographs** with Astro `ImageMetadata` dimensions/aspect ratios.

- [ ] **Step 1: Define Astro Content Collection schema in `src/content.config.ts`**

Define `photographs` collection (`glob({ pattern: '**/*.yaml', base: './src/content/photographs' })`) with Zod schema:
- `title`: string
- `image`: `image()` (Astro native image helper)
- `filename`: string (filename for build-time EXIF lookup via `media-source`)
- `caption`: optional string
- `location`: optional string
- `year`: optional number
- `series`: optional string
- `tags`: string array default `[]`
- `curatedOrder`: optional number
- `technicalOverrides`: optional partial `TechnicalMetadata`

- [ ] **Step 2: Import the 10 uploaded Rio photographs and author clean YAML metadata**

Copy the 10 uploaded images into `src/content/photographs/` with descriptive slugs (e.g., `prainha-umbrellas.jpg`, `saude-cobblestone-alley.jpg`, `preto-e-antifascista.jpg`, `saude-striped-canopy.jpg`, `conceicao-evaristo-mural.jpg`, `rotativo-coberto-shutter.jpg`, `saude-balconies-and-tables.jpg`, `cobblestone-low-angle-run.jpg`, `balcony-pt-flag.jpg`, `bafo-da-prainha-samba.jpg`) and matching `.yaml` files tagged `series: "Saúde, Rio de Janeiro"`, `location: "Saúde, Rio de Janeiro"`, `year: 2026`, `tags: ["street-photography", "rio-de-janeiro"]`, and deliberate `curatedOrder: 1..10`.

- [ ] **Step 3: Implement `src/lib/catalog.ts` and verify Astro content sync & typecheck**

Run: `npx astro sync && npm run typecheck`
Expected: Zero schema or TypeScript errors.

- [ ] **Step 4: Commit**

```bash
git add src/content.config.ts src/content/photographs/ src/lib/catalog.ts
git commit -m "feat: add photograph content collection and initial Saude Rio series"
```

---

### Task 5: Membrane Palette Shell, Theme System & Gallery Extension Styles

**Files:**
- Create: `src/styles/gallery.css`
- Create: `src/layouts/BaseLayout.astro`
- Create: `src/components/TopBar.astro`
- Create: `src/components/AboutDialog.astro`

**Interfaces:**
- Consumes: `@idcesares/the-membrane-palette` (`membrane.css`, `brand/idcesares-logo-monogram-reversed.svg` & `brand/idcesares-logo-monogram-primary.svg`).
- Produces: `BaseLayout.astro` with Astro `<ClientRouter />` (View Transitions), flash-free dark-default theme bootstrap script (`astro:after-swap` safe — Review Focus #3), semantic skip link, quiet `TopBar` (`dc` monogram, **Arrangement** & **Density** slot, theme toggle, About trigger), and native `<dialog>` `AboutDialog` with strictly factual copy from `PROFILE.md` and simple contact link.

- [ ] **Step 1: Write `src/styles/gallery.css` strictly on Membrane Palette semantic tokens**

Define:
- Explicit dark-default + light override (`:root { color-scheme: dark; }` and `:root[data-theme="light"] { color-scheme: light; }`) synchronized with Membrane Palette's `light-dark()` tokens.
- Uncropped **Editorial Wall** responsive multi-column masonry layout (CSS columns / variable-scale rhythm on desktop, 2-col tablet, 1-col full-bleed phone `390px`) and **Contact Sheet** dense grid mode.
- **Exhibition View** full-viewport stage (`100dvh`, zero scroll clipping, unobstructed photograph, slide-in metadata panel).
- Quiet non-destructive image protection CSS (`user-select: none; -webkit-user-drag: none; -webkit-touch-callout: none;` on `[data-protected-photo]`).
- All hover effects gated by `@media (hover: hover)` and all motion disabled under `@media (prefers-reduced-motion: reduce)`.

- [ ] **Step 2: Create `BaseLayout.astro`, `TopBar.astro`, and `AboutDialog.astro`**

Keep chrome whisper-quiet (translucent charcoal/cream bar, Membrane `.mp-button` ghost/secondary variants, accessible `aria-label`s, single primary accent rule, zero emoji). Preserve theme across View Transitions using both inline `<head>` script and `astro:after-swap` listener.

- [ ] **Step 3: Verify typecheck and build**

Run: `npm run typecheck && npm run build`
Expected: Clean build with zero errors.

- [ ] **Step 4: Commit**

```bash
git add src/styles/gallery.css src/layouts/BaseLayout.astro src/components/TopBar.astro src/components/AboutDialog.astro
git commit -m "feat: add Membrane Palette layout shell, dark-default theme, and about dialog"
```

---

### Task 6: Gallery Page, Fluid FLIP Arrangement Controller & Non-Destructive Protection

**Files:**
- Create: `src/pages/index.astro`
- Create: `src/components/GalleryWall.astro`
- Create: `src/components/ArrangementControls.astro`
- Create: `src/lib/gallery-controller.ts`

**Interfaces:**
- Consumes: `loadPhotographCatalog()` from `src/lib/catalog.ts`, `arrangePhotographs` / `groupBySeries` from `src/lib/arrangements.ts`, `BaseLayout.astro`.
- Produces: `/` static **Gallery** page rendering all **Photographs** with Astro `<Picture>` (`formats={['avif', 'webp']}`, `quality={90}`, responsive widths capped at `2400`), `transition:name={`photo-${slug}`}`, client-side fresh shuffle on initial load, smooth FLIP transitions on **Arrangement** (`Shuffled` + Reshuffle, `Curated`, `Chronological`, `Series`) and **Density** (`Editorial Wall` / `Contact Sheet`) switches, empty-state fallback, and quiet right-click/drag suppression on `[data-protected-photo]`.

- [ ] **Step 1: Build `ArrangementControls.astro` and `GalleryWall.astro`**

Render every **Photograph** with its natural aspect ratio (`width` / `height` preserved, `0px` corners, zero cropping), subtle hover-only caption reveal on `@media (hover: hover)` devices, and data attributes for client-side ordering (`data-slug`, `data-curated`, `data-date`, `data-series`). Include `.mp-empty-state` when `photographs.length === 0`.

- [ ] **Step 2: Implement `src/lib/gallery-controller.ts`**

Implement:
- `initGallery()`: initializes on `astro:page-load`, deals a fresh randomized **Shuffled** view on first load (persisted per session via `sessionStorage` so returning from `/p/<slug>` preserves the visitor's place until explicit **Reshuffle** or new session!).
- `applyArrangement(mode, seed?)`: captures `First` rects, reorders DOM / toggles **Series** section headers, measures `Last` rects, and animates `Invert` → `Play` via `transform` (`--transition-enter` timing, skipped cleanly when `prefers-reduced-motion: reduce`).
- `initProtection()`: quiet `contextmenu` and `dragstart` prevention strictly on `[data-protected-photo]` elements.
- `initThemeToggle()`: toggles `data-theme` (`dark` ↔ `light`), saves to `localStorage`, updates `aria-pressed`.

- [ ] **Step 3: Wire `src/pages/index.astro` and verify build**

Run: `npm run typecheck && npm run build`
Expected: Clean static build; `dist/index.html` generated with AVIF/WebP derivatives in `dist/_astro/` and no raw originals exposed.

- [ ] **Step 4: Commit**

```bash
git add src/pages/index.astro src/components/GalleryWall.astro src/components/ArrangementControls.astro src/lib/gallery-controller.ts
git commit -m "feat: build gallery editorial wall with FLIP arrangements and quiet protection"
```

---

### Task 7: Dedicated Exhibition View (`/p/[slug]`) & Metadata Drawer

**Files:**
- Create: `src/pages/p/[slug].astro`
- Create: `src/components/MetadataPanel.astro`
- Create: `src/lib/exhibition-controller.ts`

**Interfaces:**
- Consumes: `loadPhotographCatalog()` from `src/lib/catalog.ts`, `getAdjacentSlugs()` from `src/lib/arrangements.ts`, `BaseLayout.astro`.
- Produces: Static `/p/<slug>` route for every **Photograph** with `transition:name={`photo-${slug}`}` morphing from the **Gallery**, unobstructed full-viewport display (`max-width` / `max-height` contain, never cropped), prev/next navigation links, toggleable `MetadataPanel` (**Editorial Metadata** in Fraunces / Instrument Sans + **Technical Metadata** in JetBrains Mono, omitting absent EXIF rows cleanly — Review Focus #1), and quiet copyright notice.

- [ ] **Step 1: Build `MetadataPanel.astro` and `src/pages/p/[slug].astro`**

Generate all static paths via `getStaticPaths()`. Render the high-DPI derivative (`width={2400}`, `quality={92}`, `formats={['avif', 'webp']}`) with `data-protected-photo`, `loading="eager"`, `decoding="async"`, and `transition:name={`photo-${photo.slug}`}`. Keep the metadata panel closed by default with an accessible `Info` toggle button (`aria-expanded`).

- [ ] **Step 2: Implement `src/lib/exhibition-controller.ts`**

Handle keyboard shortcuts (`ArrowLeft` → previous, `ArrowRight` → next, `i` → toggle metadata panel, `Escape` → close metadata panel if open, else return to **Gallery** `/`), touch swipe left/right on mobile, and clean teardown on `astro:before-swap`.

- [ ] **Step 3: Verify build and all 10 static routes**

Run: `npm run typecheck && npm run build`
Expected: `dist/p/<slug>/index.html` generated for all 10 photographs.

- [ ] **Step 4: Commit**

```bash
git add src/pages/p/[slug].astro src/components/MetadataPanel.astro src/lib/exhibition-controller.ts
git commit -m "feat: add Exhibition View routes with View Transitions and metadata drawer"
```

---

### Task 8: Verification, Anti-UI-Slop Finish Gate & Independent Visual Critique

**Files:**
- Modify: any styling/layout/accessibility issues surfaced by the finish gate or critic.

**Interfaces:**
- Consumes: Built site (`npm run preview`), `.agents/skills/anti-ui-slop/scripts/count-finish.mjs`, browser rendering at desktop (`1440×900`) and phone (`390×844`).
- Produces: Verified passing unit tests, typecheck, production build, `count-finish.mjs` pass, live browser visual verification across dark/light modes, all 4 **Arrangements**, **Contact Sheet** density, **Exhibition View** + metadata drawer, **About** dialog, and an independent fresh-context critique pass.

- [ ] **Step 1: Run full automated test & build suite**

Run: `npm test && npm run typecheck && npm run build`
Expected: All unit tests pass, 0 TypeScript errors, clean static build.

- [ ] **Step 2: Run `anti-ui-slop` mechanical finish check**

Run: `node .agents/skills/anti-ui-slop/scripts/count-finish.mjs src/styles/gallery.css src/components src/pages src/layouts`
Expected: 0 violations (or fix every reported violation immediately).

- [ ] **Step 3: Render live in browser at desktop (`1440×900`) and phone (`390×844`) and run independent visual critique**

Start `npm run preview`, inspect desktop + phone captures across:
- Default dark **Editorial Wall** (Shuffled)
- Light mode (**Warm Cream**)
- **Series** arrangement & **Contact Sheet** density
- **Exhibition View** (`/p/<slug>`) with metadata drawer closed & open
- **About / Contact** dialog
Run a fresh-context critique subagent against the Design Contract, fix any highest-impact visual issue (up to 3 rounds), and re-verify.

- [ ] **Step 4: Final commit (if polish edits were made)**

```bash
git status
git commit -am "style: polish gallery layout and exhibition view from visual finish gate"
```
