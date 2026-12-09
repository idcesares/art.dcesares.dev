import type { ImageMetadata } from "astro";

export type ArrangementMode =
  | "shuffled"
  | "curated"
  | "chronological"
  | "series";

export type GalleryDensity = "editorial" | "contact";

export interface TechnicalMetadata {
  camera?: string;
  lens?: string;
  focalLength?: string;
  aperture?: string;
  shutterSpeed?: string;
  iso?: number;
  capturedAt?: string;
}

export interface EditorialMetadata {
  title: string;
  caption?: string;
  location?: string;
  year?: number;
  series?: string;
  tags: string[];
  curatedOrder?: number;
}

export interface Photograph {
  slug: string;
  image: ImageMetadata;
  editorial: EditorialMetadata;
  technical: TechnicalMetadata;
}

export interface SeriesGroup {
  name: string;
  photographs: Photograph[];
}
