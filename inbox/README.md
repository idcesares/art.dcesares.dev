# Photograph Inbox

Drop raw, uncatalogued photographs here (`.jpg`, `.jpeg`, `.png`, `.webp`, `.tif`, `.tiff`) — then ask your agent to run **`/ingest-inbox`**.

## Optional Context Notes

You can drop a Markdown note (e.g. `notes.md`) anywhere in `inbox/` to give ground-truth context for a batch:

- `inbox/notes.md` applies to all files in `inbox/`.
- `inbox/<subfolder>/notes.md` applies to photos inside that subfolder (and the subfolder name also hints at a **Series**).

Example `notes.md`:

```markdown
Street photography around Santa Teresa, Rio de Janeiro.
Rainy late afternoon in May 2026. Part of the "Santa Teresa" series.
```

## Full-Resolution Upgrades & Duplicates

- **Exact duplicates (SHA-256 match):** skipped automatically.
- **Higher-resolution or EXIF-enriched upgrades:** if a dropped file matches an existing **Photograph** filename/slug (for example `prainha-umbrellas.jpg`), **Ingestion** replaces the image in place while preserving your existing `.yaml` **Editorial Metadata**.
