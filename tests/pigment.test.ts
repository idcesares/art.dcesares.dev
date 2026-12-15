import { describe, expect, it } from "vitest";
import { analyzeRgbBuffer, rgbToHex } from "../src/lib/pigment";

describe("pigment analysis", () => {
  it("converts RGB bytes to lowercase hex", () => {
    expect(rgbToHex(0, 128, 255)).toBe("#0080ff");
    expect(rgbToHex(300, -10, 15.6)).toBe("#ff0010");
  });

  it("extracts 5 tonal swatches and classifies bright warm scenes as daylight/golden", () => {
    // 10 pixels transitioning from warm dark to bright sunlit sky
    const buf = new Uint8Array([
      40, 30, 20,
      90, 75, 55,
      140, 120, 90,
      185, 165, 130,
      235, 220, 195,
      250, 240, 220,
      245, 232, 210,
      220, 205, 180,
      195, 180, 155,
      160, 145, 120,
    ]);
    const result = analyzeRgbBuffer(buf);

    expect(result.palette).toHaveLength(5);
    expect(result.dominant).toMatch(/^#[0-9a-f]{6}$/);
    expect(result.luminance).toBeGreaterThan(0.55);
    expect(result.warmth).toBeGreaterThan(0);
    expect(result.lightPhase).toBe("daylight");
  });

  it("classifies dark scenes as night", () => {
    const buf = new Uint8Array([
      15, 12, 10,
      28, 20, 14,
      45, 32, 18,
      22, 18, 16,
      10, 10, 12,
    ]);
    const result = analyzeRgbBuffer(buf);

    expect(result.luminance).toBeLessThan(0.28);
    expect(result.lightPhase).toBe("night");
  });

  it("handles empty buffers gracefully", () => {
    const result = analyzeRgbBuffer(new Uint8Array(0));
    expect(result.palette).toHaveLength(5);
    expect(result.dominant).toMatch(/^#[0-9a-f]{6}$/);
  });
});
