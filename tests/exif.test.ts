import { describe, expect, it } from "vitest";
import { extractTechnicalMetadata, formatShutterSpeed } from "../src/lib/exif";

// Minimal 1x1 JPEG without EXIF APP1 segment
const MINIMAL_JPEG_NO_EXIF = Buffer.from(
  "ffd8ffe000104a46494600010101004800480000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffc0000b080001000101011100ffc40014000100000000000000000000000000000009ffc40014100100000000000000000000000000000000ffda0008010100003f007f00ffd9",
  "hex",
);

describe("formatShutterSpeed", () => {
  it("formats fractional shutter speeds as 1/Ns", () => {
    expect(formatShutterSpeed(0.004)).toBe("1/250s");
    expect(formatShutterSpeed(0.001)).toBe("1/1000s");
    expect(formatShutterSpeed(0.5)).toBe("1/2s");
  });

  it("formats long exposures in whole or decimal seconds", () => {
    expect(formatShutterSpeed(1)).toBe("1s");
    expect(formatShutterSpeed(2)).toBe("2s");
    expect(formatShutterSpeed(1.5)).toBe("1.5s");
  });
});

describe("extractTechnicalMetadata", () => {
  it("returns empty object cleanly when JPEG has no EXIF", async () => {
    const meta = await extractTechnicalMetadata(MINIMAL_JPEG_NO_EXIF);
    expect(meta).toEqual({});
  });

  it("merges manual overrides cleanly when EXIF is absent", async () => {
    const meta = await extractTechnicalMetadata(MINIMAL_JPEG_NO_EXIF, {
      camera: "Fujifilm X100V",
      focalLength: "23mm",
      aperture: "f/2",
      iso: 400,
    });
    expect(meta).toEqual({
      camera: "Fujifilm X100V",
      focalLength: "23mm",
      aperture: "f/2",
      iso: 400,
    });
  });

  it("omits undefined or blank override values", async () => {
    const meta = await extractTechnicalMetadata(MINIMAL_JPEG_NO_EXIF, {
      camera: "Ricoh GR III",
      lens: "   ",
      aperture: undefined,
    });
    expect(meta).toEqual({ camera: "Ricoh GR III" });
  });
});
