# Static Astro on Vercel with a Local Media Seam

`art.dcesares.dev` is a static photography showcase hosted on Vercel using Astro, with no database or admin panel. Because the launch catalog is under 50 **Photographs**, we store **Photograph** assets and metadata directly in the repository behind a single media-source module seam, rather than introducing external object storage (Vercel Blob / Cloudflare R2) or a CMS in v1.

## Considered Options

- **Vercel Blob / Cloudflare R2 from day one:** Scales better for hundreds of high-resolution files, but adds external bucket management, credentials, and upload tooling before the catalog size warrants it. Deferred to the backlog; isolating asset resolution behind one seam keeps the future migration localized to a single adapter.
- **Headless CMS:** Adds operational overhead and runtime/build coupling unnecessary for a single-author static showcase.
