import path from "node:path";
import { describe, expect, it } from "vitest";
import { createLocalMediaSource } from "../src/lib/media-source";

describe("createLocalMediaSource", () => {
  const rootDir = path.resolve("src/content/photographs");
  const adapter = createLocalMediaSource(rootDir);

  it("resolves a valid filename inside the configured root", () => {
    const resolved = adapter.resolveFilePath("prainha-umbrellas.jpg");
    expect(resolved).toBe(path.join(rootDir, "prainha-umbrellas.jpg"));
  });

  it("rejects path traversal outside the configured root", () => {
    expect(() => adapter.resolveFilePath("../secret.jpg")).toThrow(
      /outside media root/i,
    );
    expect(() => adapter.resolveFilePath("../../etc/passwd")).toThrow(
      /outside media root/i,
    );
  });
});
