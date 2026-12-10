# Cloudflare Workers Static Assets & Edge-Gated Private R2 Media

`art.dcesares.dev` is hosted on **Cloudflare Workers Static Assets** (`wrangler.toml`, `worker/index.ts`, custom domain `art.dcesares.dev`). Processed, EXIF-stripped `AVIF`/`WebP` photograph derivatives are stored in a **private** Cloudflare R2 bucket (`art-dcesares-photos`) under opaque 16-hex filenames and served exclusively through `/media/<opaque-hash>` on the Worker with Cloudflare Edge Caching, enforcing `Sec-Fetch-Site: same-origin` + `Sec-Fetch-Dest: image` and `X-Robots-Tag: noimageindex, noarchive` so copied URLs cannot be opened directly in a new tab, hotlinked, or scraped via `curl`—with zero loss to native image quality or UX. A modest `800px` WebP social preview (`/media/og/<hash>.webp`) remains accessible for Open Graph link cards.

## Considered Options

- **Public R2 custom domain (`photos.dcesares.dev`):** Simple, but allowed anyone inspecting the DOM to copy the direct high-resolution `.avif`/`.webp` URL, open it in a new tab, or hotlink it externally.
- **High-DPI `<canvas>` rendering on Exhibition View:** Adds complexity to View Transitions and native image decoding without preventing screenshots; unnecessary once edge-gating blocks direct URL access and hotlinking.
- **Vercel + local-only `dist/photos/` (previous ADR-0001):** Dropped to unify DNS, static hosting, edge gating, and zero-egress R2 storage inside Cloudflare's free tier.
