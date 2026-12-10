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
  coordinates?: string;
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

export interface PhotographImage {
  width: number;
  height: number;
  galleryAvifSrcset: string;
  galleryWebpSrcset: string;
  exhibitionAvifSrcset: string;
  exhibitionWebpSrcset: string;
  fallbackSrc: string;
  ogSrc: string;
}

export interface Photograph {
  slug: string;
  image: PhotographImage;
  editorial: EditorialMetadata;
  technical: TechnicalMetadata;
}

export interface SeriesGroup {
  name: string;
  photographs: Photograph[];
}
