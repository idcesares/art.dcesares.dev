---
name: curate-gallery
description: Audit and organize the photograph catalog in src/content/photographs/. Use when the user asks to curate, reorganize, normalize tags, discover Series, refine curatedOrder sequencing, or audit missing EXIF and low-resolution photographs.
---

# Curate Gallery

Keep the **Photograph** catalog coherent, well-sequenced, and free of metadata drift as the library grows.

## Steps

1. **Audit the catalog:** Run `npm run audit:catalog` to inspect total counts, **Series** distribution, standalone **Photographs**, tag frequencies, low-resolution (`<=1200px`) placeholders, missing EXIF, and `curatedOrder` gaps or duplicates.

2. **Inspect visual context where judgment matters:** Before proposing a new **Series** grouping or a revised `curatedOrder` visual sequence, visually inspect the candidate **Photographs** with `read_file` so sequencing reflects real visual rhythm (color, light, framing, pacing), not just filenames.

3. **Propose prioritized improvements:** Present concrete, grouped recommendations covering only categories with actual findings:
   - **Tag hygiene:** merge near-duplicate tags into one canonical lowercase kebab-case form.
   - **Series discovery:** group related standalone **Photographs** into a named **Series** (or split an overgrown one).
   - **Curated sequencing:** resolve `curatedOrder` gaps/collisions or propose an improved narrative arc.
   - **Asset quality:** list `lowResolutionSlugs` and `missingExifSlugs` that are ready for full-resolution original upgrades via `inbox/`.

4. **Apply approved changes & verify:** Once the user confirms which proposals to apply, update the affected `src/content/photographs/*.yaml` files and run `npm run typecheck && npm run build && npm test`. Every command must exit 0 before reporting completion.
