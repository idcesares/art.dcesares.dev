# art.dcesares.dev

A personal photography showcase and exploratory gallery built on the Membrane Palette design system.

## Language

**Photograph**:
A single static photographic work in the library, pairing a high-resolution image with its **Technical Metadata** and **Editorial Metadata**.
_Avoid_: Picture, photo, image, asset, shot

**Technical Metadata**:
Camera and capture specifications recorded when a **Photograph** was taken, such as camera body, lens, focal length, aperture, shutter speed, ISO, and capture date.
_Avoid_: EXIF blob, camera data

**Editorial Metadata**:
Author-curated context for a **Photograph**, such as title, story or caption, location, tags, and **Series** membership.
_Avoid_: Description, frontmatter, copy

**Gallery**:
The primary exploratory visual canvas presenting the **Photograph** library, capable of opening in a fresh view on each visit and rearranging instantaneously.
_Avoid_: Feed, portfolio grid, homepage

**Arrangement**:
A layout or ordering mode applied to the **Gallery**, such as randomized, curated sequence, chronological, or grouped by **Series** or attribute.
_Avoid_: Sort, view mode, filter preset

**Series**:
An optional curated grouping of related **Photographs** that share a theme, place, or narrative.
_Avoid_: Album, folder, category, collection

**Exhibition View**:
The full-viewport inspection view for a single **Photograph** at its dedicated URL, pairing unobstructed display with on-demand **Editorial Metadata** and **Technical Metadata**.
_Avoid_: Lightbox, modal, detail page, photo page

## Agentic Operations

**Inbox**:
A git-ignored staging folder (`inbox/`) where uncatalogued image files and optional **Context Notes** wait for **Ingestion**.
_Avoid_: Dropzone, raw folder, staging

**Context Note**:
An optional Markdown note placed inside the **Inbox** (root or subfolder) providing author-supplied context—such as place, occasion, or **Series** intent—treated as ground truth during **Ingestion**.
_Avoid_: Brief, prompt file, sidecar doc

**Ingestion**:
The agent-led workflow that scans the **Inbox**, detects duplicates or higher-resolution upgrades via SHA-256 and dimensions, extracts **Technical Metadata**, authors grounded **Editorial Metadata**, and prepares reviewed catalog changes backed by private build masters.
_Avoid_: Import, upload, sync

**Curation**:
An agent-led audit and organization pass over the existing **Photograph** catalog to normalize tags, surface emerging **Series**, refine curated sequencing, and flag missing EXIF or low-resolution placeholders.
_Avoid_: Cleanup, lint, reorg
