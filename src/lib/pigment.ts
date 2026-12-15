import sharp from "sharp";
import type { LightPhase, PhotographPigment } from "./types";

interface RgbPixel {
  r: number;
  g: number;
  b: number;
  lum: number;
  sat: number;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function rgbToHex(r: number, g: number, b: number): string {
  const hex = (v: number) => clampByte(v).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function relativeLuminance(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function saturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === 0) return 0;
  return (max - min) / max;
}

function classifyLightPhase(luminance: number, warmth: number): LightPhase {
  if (luminance < 0.28) return "night";
  if (luminance < 0.44) return warmth > 0.12 ? "golden" : "dusk";
  if (luminance < 0.56 && warmth > 0.16) return "golden";
  return "daylight";
}

function averagePixels(pixels: RgbPixel[]): { r: number; g: number; b: number } {
  let r = 0;
  let g = 0;
  let b = 0;
  for (const p of pixels) {
    r += p.r;
    g += p.g;
    b += p.b;
  }
  const len = Math.max(1, pixels.length);
  return { r: r / len, g: g / len, b: b / len };
}

/**
 * Pure pixel analyzer — extracts dominant mood pigment, a 5-swatch shadow→highlight
 * archival pigment strip, average luminance (0..1), and warmth (-1..1).
 */
export function analyzeRgbBuffer(data: Uint8Array): PhotographPigment {
  const pixelCount = Math.floor(data.length / 3);
  if (pixelCount === 0) {
    return {
      dominant: "#7a746c",
      palette: ["#262422", "#4d4944", "#7a746c", "#a8a196", "#d4cec4"],
      luminance: 0.45,
      warmth: 0.04,
      lightPhase: "dusk",
    };
  }

  const pixels: RgbPixel[] = [];
  let sumLum = 0;
  let sumWarmth = 0;

  for (let i = 0; i + 2 < data.length; i += 3) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = relativeLuminance(r, g, b);
    const sat = saturation(r, g, b);
    pixels.push({ r, g, b, lum, sat });
    sumLum += lum;
    sumWarmth += (r - b) / 255;
  }

  const luminance = Number((sumLum / pixels.length).toFixed(3));
  const warmth = Number((sumWarmth / pixels.length).toFixed(3));
  const lightPhase = classifyLightPhase(luminance, warmth);

  // Sort by luminance and divide into 5 tonal bands (deep shadow -> highlight)
  const sorted = [...pixels].sort((a, b) => a.lum - b.lum);
  const bandCount = 5;
  const bandSize = Math.max(1, Math.floor(sorted.length / bandCount));
  const palette: string[] = [];

  for (let b = 0; b < bandCount; b++) {
    const start = b * bandSize;
    const end = b === bandCount - 1 ? sorted.length : Math.min(sorted.length, start + bandSize);
    const slice = sorted.slice(start, end);
    if (slice.length === 0) continue;

    // Weight toward slightly more expressive tones inside the tonal band
    const topSlice = [...slice]
      .sort((x, y) => y.sat - x.sat)
      .slice(0, Math.max(1, Math.ceil(slice.length * 0.45)));
    const avg = averagePixels(topSlice);
    palette.push(rgbToHex(avg.r, avg.g, avg.b));
  }

  // Dominant mood color: weighted blend of the most expressive mid-range pixels
  const midPixels = sorted.filter((p) => p.lum >= 0.14 && p.lum <= 0.86);
  const pool = midPixels.length > 0 ? midPixels : sorted;
  let wSum = 0;
  let dr = 0;
  let dg = 0;
  let db = 0;
  for (const p of pool) {
    const weight = 0.35 + p.sat * 1.65;
    dr += p.r * weight;
    dg += p.g * weight;
    db += p.b * weight;
    wSum += weight;
  }
  const dominant = rgbToHex(dr / wSum, dg / wSum, db / wSum);

  return {
    dominant,
    palette,
    luminance,
    warmth,
    lightPhase,
  };
}

export async function extractPhotographPigment(
  buffer: Buffer,
): Promise<PhotographPigment> {
  const { data } = await sharp(buffer)
    .rotate()
    .resize(24, 24, { fit: "inside" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return analyzeRgbBuffer(data);
}
