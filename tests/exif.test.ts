import { describe, expect, it } from "vitest";
import {
  extractTechnicalMetadata,
  formatCoordinates,
  formatShutterSpeed,
} from "../src/lib/exif";

// Minimal 1x1 JPEG without EXIF APP1 segment
const MINIMAL_JPEG_NO_EXIF = Buffer.from(
  "ffd8ffe000104a46494600010101004800480000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffc0000b080001000101011100ffc40014000100000000000000000000000000000009ffc40014100100000000000000000000000000000000ffda0008010100003f007f00ffd9",
  "hex",
);

/**
 * Builds a minimal valid JPEG containing a real EXIF APP1 segment
 * with Make="FUJIFILM", Model="X100V", ISO=800, and GPS coordinates
 * 22° 53' 51.36" S, 43° 11' 4.56" W (-22.8976, -43.1846 — Saúde, Rio).
 */
function buildJpegWithExif(): Buffer {
  // TIFF header (Little Endian "II", 42, offset to IFD0 = 8)
  const tiff = Buffer.alloc(320);
  let pos = 0;
  tiff.write("II", pos, "ascii"); pos += 2;
  tiff.writeUInt16LE(42, pos); pos += 2;
  tiff.writeUInt32LE(8, pos); pos += 4;

  // IFD0: 4 entries (Make=0x010F, Model=0x0110, ExifIFD=0x8769, GPSIFD=0x8825)
  const ifd0Start = 8;
  tiff.writeUInt16LE(4, ifd0Start);
  let entry = ifd0Start + 2;

  const makeStr = "FUJIFILM\0";
  const modelStr = "X100V\0";
  const dataOffset = ifd0Start + 2 + 4 * 12 + 4; // 62
  const makeOff = dataOffset;
  const modelOff = makeOff + makeStr.length;
  const exifIfdOff = modelOff + modelStr.length + ((modelOff + modelStr.length) % 2);
  const gpsIfdOff = exifIfdOff + 2 + 12 + 4; // 18 bytes for 1-entry ExifIFD
  const gpsDataOff = gpsIfdOff + 2 + 4 * 12 + 4; // 54 bytes for 4-entry GPSIFD

  // Entry 1: Make (ASCII=2)
  tiff.writeUInt16LE(0x010f, entry);
  tiff.writeUInt16LE(2, entry + 2);
  tiff.writeUInt32LE(makeStr.length, entry + 4);
  tiff.writeUInt32LE(makeOff, entry + 8);
  entry += 12;

  // Entry 2: Model (ASCII=2)
  tiff.writeUInt16LE(0x0110, entry);
  tiff.writeUInt16LE(2, entry + 2);
  tiff.writeUInt32LE(modelStr.length, entry + 4);
  tiff.writeUInt32LE(modelOff, entry + 8);
  entry += 12;

  // Entry 3: ExifIFDPointer (LONG=4)
  tiff.writeUInt16LE(0x8769, entry);
  tiff.writeUInt16LE(4, entry + 2);
  tiff.writeUInt32LE(1, entry + 4);
  tiff.writeUInt32LE(exifIfdOff, entry + 8);
  entry += 12;

  // Entry 4: GPSInfoIFDPointer (LONG=4)
  tiff.writeUInt16LE(0x8825, entry);
  tiff.writeUInt16LE(4, entry + 2);
  tiff.writeUInt32LE(1, entry + 4);
  tiff.writeUInt32LE(gpsIfdOff, entry + 8);
  entry += 12;

  // Next IFD = 0
  tiff.writeUInt32LE(0, entry);

  tiff.write(makeStr, makeOff, "ascii");
  tiff.write(modelStr, modelOff, "ascii");

  // ExifIFD: 1 entry (ISO=0x8827, SHORT=3, count=1, value=800)
  tiff.writeUInt16LE(1, exifIfdOff);
  tiff.writeUInt16LE(0x8827, exifIfdOff + 2);
  tiff.writeUInt16LE(3, exifIfdOff + 4);
  tiff.writeUInt32LE(1, exifIfdOff + 6);
  tiff.writeUInt16LE(800, exifIfdOff + 10);
  tiff.writeUInt32LE(0, exifIfdOff + 14);

  // GPSIFD: 4 entries (LatRef=1, Lat=2, LonRef=3, Lon=4)
  const latOff = gpsDataOff;
  const lonOff = latOff + 24;
  tiff.writeUInt16LE(4, gpsIfdOff);
  let g = gpsIfdOff + 2;

  // GPSLatitudeRef = "S\0"
  tiff.writeUInt16LE(0x0001, g);
  tiff.writeUInt16LE(2, g + 2);
  tiff.writeUInt32LE(2, g + 4);
  tiff.write("S\0", g + 8, "ascii");
  g += 12;

  // GPSLatitude = 3 RATIONALs (22/1, 53/1, 5136/100)
  tiff.writeUInt16LE(0x0002, g);
  tiff.writeUInt16LE(5, g + 2);
  tiff.writeUInt32LE(3, g + 4);
  tiff.writeUInt32LE(latOff, g + 8);
  g += 12;

  // GPSLongitudeRef = "W\0"
  tiff.writeUInt16LE(0x0003, g);
  tiff.writeUInt16LE(2, g + 2);
  tiff.writeUInt32LE(2, g + 4);
  tiff.write("W\0", g + 8, "ascii");
  g += 12;

  // GPSLongitude = 3 RATIONALs (43/1, 11/1, 456/100)
  tiff.writeUInt16LE(0x0004, g);
  tiff.writeUInt16LE(5, g + 2);
  tiff.writeUInt32LE(3, g + 4);
  tiff.writeUInt32LE(lonOff, g + 8);
  g += 12;

  tiff.writeUInt32LE(0, g);

  // Write latitude rationals
  tiff.writeUInt32LE(22, latOff); tiff.writeUInt32LE(1, latOff + 4);
  tiff.writeUInt32LE(53, latOff + 8); tiff.writeUInt32LE(1, latOff + 12);
  tiff.writeUInt32LE(5136, latOff + 16); tiff.writeUInt32LE(100, latOff + 20);

  // Write longitude rationals
  tiff.writeUInt32LE(43, lonOff); tiff.writeUInt32LE(1, lonOff + 4);
  tiff.writeUInt32LE(11, lonOff + 8); tiff.writeUInt32LE(1, lonOff + 12);
  tiff.writeUInt32LE(456, lonOff + 16); tiff.writeUInt32LE(100, lonOff + 20);

  const exifPayload = Buffer.concat([Buffer.from("Exif\0\0", "ascii"), tiff]);
  const app1Header = Buffer.alloc(4);
  app1Header[0] = 0xff;
  app1Header[1] = 0xe1;
  app1Header.writeUInt16BE(exifPayload.length + 2, 2);

  return Buffer.concat([
    MINIMAL_JPEG_NO_EXIF.subarray(0, 2),
    app1Header,
    exifPayload,
    MINIMAL_JPEG_NO_EXIF.subarray(2),
  ]);
}

describe("formatShutterSpeed", () => {
  it("formats fractional shutter speeds as 1/Ns", () => {
    expect(formatShutterSpeed(0.004)).toBe("1/250s");
    expect(formatShutterSpeed(0.001)).toBe("1/1000s");
    expect(formatShutterSpeed(0.5)).toBe("1/2s");
  });

  it("formats near-1s exposures as decimal seconds rather than 1/1s", () => {
    expect(formatShutterSpeed(0.8)).toBe("0.8s");
    expect(formatShutterSpeed(0.7)).toBe("0.7s");
  });

  it("formats long exposures in whole or decimal seconds", () => {
    expect(formatShutterSpeed(1)).toBe("1s");
    expect(formatShutterSpeed(2)).toBe("2s");
    expect(formatShutterSpeed(1.5)).toBe("1.5s");
  });
});

describe("formatCoordinates", () => {
  it("formats signed latitude/longitude with hemisphere labels", () => {
    expect(formatCoordinates(-22.8976, -43.1846)).toBe("22.8976° S, 43.1846° W");
    expect(formatCoordinates(48.8566, 2.3522)).toBe("48.8566° N, 2.3522° E");
    expect(formatCoordinates(0, 0)).toBe("0.0000° N, 0.0000° E");
  });

  it("returns undefined for non-finite or out-of-range coordinates", () => {
    expect(formatCoordinates(Number.NaN, 0)).toBeUndefined();
    expect(formatCoordinates(95, 10)).toBeUndefined();
    expect(formatCoordinates(10, -200)).toBeUndefined();
  });
});

describe("extractTechnicalMetadata", () => {
  it("returns empty object cleanly when JPEG has no EXIF", async () => {
    const meta = await extractTechnicalMetadata(MINIMAL_JPEG_NO_EXIF);
    expect(meta).toEqual({});
  });

  it("extracts real EXIF camera, ISO, and GPS coordinates and merges partial overrides without wiping parsed values", async () => {
    const jpegWithExif = buildJpegWithExif();
    const meta = await extractTechnicalMetadata(jpegWithExif, {
      lens: "23mm f/2",
    });
    expect(meta).toEqual({
      camera: "FUJIFILM X100V",
      iso: 800,
      coordinates: "22.8976° S, 43.1846° W",
      lens: "23mm f/2",
    });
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
