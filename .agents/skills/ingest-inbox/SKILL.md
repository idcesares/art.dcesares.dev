---
name: ingest-inbox
description: Ingest new photographs and Context Notes from inbox/ into src/content/photographs/. Use when the user drops photos or .jpg files into inbox/, asks to ingest or import new photos, or wants to upgrade existing photographs with higher-resolution EXIF originals.
---

# Ingest Inbox

Move photographs from `inbox/` into `src/content/photographs/` with grounded **Editorial Metadata**, build-time **Technical Metadata** (EXIF), and SHA-256 duplicate/upgrade verification.

## Steps

1. **Scan the inbox:** Run `npm run scan:inbox`. If `items` is empty, report that `inbox/` has no unprocessed images and stop.

2. **Process by classification:**
   - **`duplicate` (exact SHA-256 match):** Delete the duplicate file from `inbox/` and note the skipped filename and matched slug.
   - **`upgrade` (higher resolution or EXIF added for an existing slug):** Replace the image file in `src/content/photographs/` with the inbox file, preserve the existing `<slug>.yaml` untouched (updating `filename` only if the extension changed), and remove the processed file from `inbox/`.
   - **`conflict` (same slug, not higher quality):** Leave untouched in `inbox/` and report the resolution/EXIF comparison to the user.
   - **`new`:** Visually inspect the image with `read_file`, combine visual observation with any attached `contextNotes`, `subfolder` hint, extracted `technical` EXIF, and `catalog` vocabulary, then move the image into `src/content/photographs/<slug><ext>` and write `src/content/photographs/<slug>.yaml`.

3. **Author grounded Editorial Metadata for every `new` Photograph:**
   - **Slug:** descriptive lowercase kebab-case (`a-z`, `0-9`, `-`), unique against `catalog.slugs`.
   - **Title:** 2–5 concrete words grounded in what is visible or stated in a **Context Note**.
   - **Caption:** one concise observational sentence describing the frame; treat **Context Notes** as ground truth and omit unestablished locations or dates.
   - **Location & Year:** populate from **Context Notes**, EXIF `capturedAt`, or extracted GPS `technical.coordinates`; omit if unknown.
   - **Series:** assign an existing `catalog.series` name or a new series name when a **Context Note** or `subfolder` establishes one; omit for standalone works.
   - **Tags:** 2–5 focused lowercase kebab-case tags, reusing `catalog.tags` wherever they fit.
   - **Curated order:** assign sequential integers starting from `catalog.nextCuratedOrder`.

4. **Clean up & verify:**
   - Remove processed **Context Notes** and empty subfolders from `inbox/` (always keep `inbox/README.md`).
   - Run `npm run typecheck && npm run build && npm test`. Every command must exit 0 before reporting completion.

5. **Report:** Present a concise table of every action taken (`new`, `upgrade`, `duplicate`, `conflict`) with slug, title, series, tags, and EXIF summary. Leave Git uncommitted so the user can inspect `git diff` or tweak any YAML before committing.
