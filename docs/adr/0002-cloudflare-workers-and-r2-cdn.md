# Cloudflare Workers Static Assets & R2 Photo CDN

`art.dcesares.dev` is hosted on **Cloudflare Workers Static Assets** (`wrangler.toml`, custom domain `art.dcesares.dev`) with processed `AVIF`/`WebP` photograph derivatives served from **Cloudflare R2** (`art-dcesares-photos`, custom domain `photos.dcesares.dev`) via `PUBLIC_PHOTOS_CDN_URL`. Source originals remain private in `src/content/photographs/` behind the `media-source` seam for build-time EXIF extraction and Sharp derivative generation, while `npm run sync:r2` uploads only capped, EXIF-stripped derivatives to R2 with immutable caching.

## Considered Options

- **Vercel + local-only `dist/photos/` (previous ADR-0001):** Kept initial launch self-contained without external storage, and we dropped it to unify domain DNS, static hosting, and zero-egress R2 CDN delivery inside the existing `dcesares.dev` Cloudflare free-tier ecosystem (matching `the-membrane-palette`).
- **Two-level R2 subdomain (`media.art.dcesares.dev`):** Requires Cloudflare Advanced Certificate Manager for TLS; using single-level `photos.dcesares.dev` is covered free by Cloudflare Universal SSL (`*.dcesares.dev`).
