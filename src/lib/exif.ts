import exifr from "exifr";
import type { TechnicalMetadata } from "./types";

interface RawExif {
  Make?: string;
  Model?: string;
  LensModel?: string;
  FocalLength?: number;
  FNumber?: number;
  ExposureTime?: number;
  ISO?: number;
  DateTimeOriginal?: Date | string;
}

export function formatShutterSpeed(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return "";
  }
  if (seconds >= 0.6) {
    const rounded = Number(seconds.toFixed(1));
    return `${rounded}s`;
  }
  const denominator = Math.round(1 / seconds);
  return `1/${denominator}s`;
}

function formatCamera(make?: string, model?: string): string | undefined {
  const cleanMake = make?.trim();
  const cleanModel = model?.trim();
  if (!cleanMake && !cleanModel) return undefined;
  if (cleanMake && cleanModel) {
    if (cleanModel.toLowerCase().startsWith(cleanMake.toLowerCase())) {
      return cleanModel;
    }
    return `${cleanMake} ${cleanModel}`;
  }
  return cleanModel || cleanMake;
}

function formatDate(value?: Date | string): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof value === "string" && value.trim()) {
    return value.trim().slice(0, 10);
  }
  return undefined;
}

export function formatCoordinates(
  latitude: number,
  longitude: number,
): string | undefined {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return undefined;
  }
  const latDir = latitude < 0 ? "S" : "N";
  const lonDir = longitude < 0 ? "W" : "E";
  return `${Math.abs(latitude).toFixed(4)}° ${latDir}, ${Math.abs(longitude).toFixed(4)}° ${lonDir}`;
}

function cleanMetadata(meta: Partial<TechnicalMetadata>): TechnicalMetadata {
  const result: TechnicalMetadata = {};
  if (meta.camera?.trim()) result.camera = meta.camera.trim();
  if (meta.lens?.trim()) result.lens = meta.lens.trim();
  if (meta.focalLength?.trim()) result.focalLength = meta.focalLength.trim();
  if (meta.aperture?.trim()) result.aperture = meta.aperture.trim();
  if (meta.shutterSpeed?.trim()) result.shutterSpeed = meta.shutterSpeed.trim();
  if (typeof meta.iso === "number" && Number.isFinite(meta.iso) && meta.iso > 0) {
    result.iso = Math.round(meta.iso);
  }
  if (meta.capturedAt?.trim()) result.capturedAt = meta.capturedAt.trim();
  if (meta.coordinates?.trim()) result.coordinates = meta.coordinates.trim();
  return result;
}

export async function extractTechnicalMetadata(
  buffer: Buffer,
  overrides?: Partial<TechnicalMetadata>,
): Promise<TechnicalMetadata> {
  let raw: RawExif | undefined;
  try {
    raw = (await exifr.parse(buffer, {
      pick: [
        "Make",
        "Model",
        "LensModel",
        "FocalLength",
        "FNumber",
        "ExposureTime",
        "ISO",
        "DateTimeOriginal",
      ],
    })) as RawExif | undefined;
  } catch {
    raw = undefined;
  }

  let gps: { latitude?: number; longitude?: number } | undefined;
  try {
    gps = (await exifr.gps(buffer)) as
      | { latitude?: number; longitude?: number }
      | undefined;
  } catch {
    gps = undefined;
  }

  const coordinates =
    typeof gps?.latitude === "number" && typeof gps?.longitude === "number"
      ? formatCoordinates(gps.latitude, gps.longitude)
      : undefined;

  const parsed: Partial<TechnicalMetadata> = {
    ...(raw
      ? {
          camera: formatCamera(raw.Make, raw.Model),
          lens: raw.LensModel,
          focalLength:
            typeof raw.FocalLength === "number" && raw.FocalLength > 0
              ? `${Math.round(raw.FocalLength)}mm`
              : undefined,
          aperture:
            typeof raw.FNumber === "number" && raw.FNumber > 0
              ? `f/${Number(raw.FNumber.toFixed(1))}`
              : undefined,
          shutterSpeed:
            typeof raw.ExposureTime === "number" && raw.ExposureTime > 0
              ? formatShutterSpeed(raw.ExposureTime)
              : undefined,
          iso: typeof raw.ISO === "number" ? raw.ISO : undefined,
          capturedAt: formatDate(raw.DateTimeOriginal),
        }
      : {}),
    coordinates,
  };

  return cleanMetadata({
    ...parsed,
    ...(overrides ? cleanMetadata(overrides) : {}),
  });
}
