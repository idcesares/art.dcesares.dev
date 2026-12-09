import { describe, expect, it } from "vitest";
import { computeLongEdgeDimensions } from "../src/lib/image-pipeline";

describe("computeLongEdgeDimensions", () => {
  it("caps portrait originals by longest edge so height never exceeds maxEdge", () => {
    expect(computeLongEdgeDimensions(4000, 6000, 2400)).toEqual({
      width: 1600,
      height: 2400,
    });
  });

  it("caps landscape originals by longest edge so width never exceeds maxEdge", () => {
    expect(computeLongEdgeDimensions(6000, 4000, 2400)).toEqual({
      width: 2400,
      height: 1600,
    });
  });

  it("never upscales images already smaller than maxEdge", () => {
    expect(computeLongEdgeDimensions(575, 1024, 2400)).toEqual({
      width: 575,
      height: 1024,
    });
    expect(computeLongEdgeDimensions(1024, 575, 1600)).toEqual({
      width: 1024,
      height: 575,
    });
  });
});
