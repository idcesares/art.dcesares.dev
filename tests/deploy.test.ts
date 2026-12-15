import { afterEach, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import { execFileSync } from "node:child_process";

vi.mock("node:fs/promises", () => ({ default: { rm: vi.fn() } }));
vi.mock("node:child_process", () => ({ execFileSync: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.resetModules();
});

it.each([
  ["CLOUDFLARE_API_TOKEN", ""],
  ["CLOUDFLARE_ACCOUNT_ID", "  "],
])("stops before cleanup or build when Actions lacks %s", async (name, value) => {
  vi.stubEnv("GITHUB_ACTIONS", "true");
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "test-token");
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-account");
  vi.stubEnv(name, value);

  await expect(import("../scripts/deploy")).rejects.toThrow(name);
  expect(fs.rm).not.toHaveBeenCalled();
  expect(execFileSync).not.toHaveBeenCalled();
});

it("allows local Wrangler login without Actions secrets", async () => {
  vi.stubEnv("GITHUB_ACTIONS", undefined);
  vi.stubEnv("CLOUDFLARE_API_TOKEN", undefined);
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", undefined);

  await import("../scripts/deploy");
  expect(execFileSync).toHaveBeenCalledWith(
    expect.any(String), ["--yes", "wrangler", "deploy"], expect.any(Object),
  );
});
