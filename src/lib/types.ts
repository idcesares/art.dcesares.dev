export type ArrangementMode =
  | "shuffled"
  | "curated"
  | "chronological"
  | "series"
  | "walk";

export type GalleryDensity = "editorial" | "contact" | "table";

export type LightPhase = "daylight" | "golden" | "dusk" | "night";

export interface PhotographPigment {
  dominant: string;
  palette: string[];
  luminance: number;
  warmth: number;
  lightPhase: LightPhase;
}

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
  og: { url: string; width: number; height: number };
}

export interface Photograph {
  slug: string;
  image: PhotographImage;
  editorial: EditorialMetadata;
  technical: TechnicalMetadata;
  pigment?: PhotographPigment;
}

export interface SeriesGroup {
  name: string;
  photographs: Photograph[];
}
