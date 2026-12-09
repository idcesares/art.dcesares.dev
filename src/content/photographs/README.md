# Photographs Content Pattern

Each **Photograph** in the library consists of two co-located files in this folder:

1. `<slug>.jpg` (or `.png` / `.webp` / `.tiff`) — your full-resolution original with intact EXIF.
2. `<slug>.yaml` — your **Editorial Metadata**:

```yaml
title: "Under the Umbrellas"
image: "./prainha-umbrellas.jpg"
filename: "prainha-umbrellas.jpg"
caption: "Optional short story or note."
location: "Saúde, Rio de Janeiro"
year: 2026
series: "Saúde, Rio de Janeiro" # optional — omit for standalone works
tags:
  - street-photography
  - rio-de-janeiro
curatedOrder: 1 # optional — controls position in the Curated arrangement
# technicalOverrides: # optional — overrides build-time EXIF extraction
#   camera: "Fujifilm X100V"
#   lens: "23mm f/2"
```

## Replacing the initial 10 images with full-resolution EXIF originals

Simply overwrite the matching `.jpg` files in this folder with your untouched originals (keeping the same filenames). On the next `npm run build` or `npm run dev`, Astro automatically extracts **Technical Metadata** (camera, lens, focal length, aperture, shutter speed, ISO, capture date) from EXIF and generates high-DPI `AVIF`/`WebP` derivatives without ever publishing the raw originals.
