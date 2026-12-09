import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import {
  auditCatalog,
  classifyInboxCandidate,
  scanInbox,
  type ExistingCatalogImage,
} from "../src/lib/inbox-scanner";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "art-inbox-test-"));
  tempDirs.push(dir);
  return dir;
}

async function createTestJpeg(
  filePath: string,
  width: number,
  height: number,
  r = 179,
): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r, g: 85, b: 48 },
    },
  })
    .jpeg({ quality: 90 })
    .toFile(filePath);
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe("classifyInboxCandidate", () => {
  const existing: ExistingCatalogImage[] = [
    {
      slug: "prainha-umbrellas",
      filename: "prainha-umbrellas.jpg",
      sha256: "aaa111",
      width: 575,
      height: 1024,
      hasExif: false,
    },
  ];

  it("classifies exact SHA-256 match as duplicate", () => {
    const result = classifyInboxCandidate(
      {
        filename: "IMG_9999.jpg",
        sha256: "aaa111",
        width: 575,
        height: 1024,
        hasExif: false,
      },
      existing,
    );
    expect(result).toEqual({
      status: "duplicate",
      matchedSlug: "prainha-umbrellas",
      reason: "exact-sha256",
    });
  });

  it("classifies same-slug higher-resolution file as upgrade", () => {
    const result = classifyInboxCandidate(
      {
        filename: "prainha-umbrellas.jpg",
        sha256: "bbb222",
        width: 2400,
        height: 4266,
        hasExif: true,
      },
      existing,
    );
    expect(result).toEqual({
      status: "upgrade",
      matchedSlug: "prainha-umbrellas",
      reason: "higher-resolution",
    });
  });

  it("classifies same-slug equal-resolution file with EXIF gain as upgrade", () => {
    const result = classifyInboxCandidate(
      {
        filename: "prainha-umbrellas.jpg",
        sha256: "ccc333",
        width: 575,
        height: 1024,
        hasExif: true,
      },
      existing,
    );
    expect(result).toEqual({
      status: "upgrade",
      matchedSlug: "prainha-umbrellas",
      reason: "exif-added",
    });
  });

  it("classifies same-slug lower-resolution file without EXIF gain as conflict", () => {
    const result = classifyInboxCandidate(
      {
        filename: "prainha-umbrellas.jpg",
        sha256: "ddd444",
        width: 400,
        height: 700,
        hasExif: false,
      },
      existing,
    );
    expect(result).toEqual({
      status: "conflict",
      matchedSlug: "prainha-umbrellas",
      reason: "not-higher-quality",
    });
  });

  it("classifies unmatched image as new", () => {
    const result = classifyInboxCandidate(
      {
        filename: "santa-teresa-tram.jpg",
        sha256: "eee555",
        width: 2000,
        height: 1333,
        hasExif: true,
      },
      existing,
    );
    expect(result).toEqual({ status: "new" });
  });
});

describe("scanInbox and auditCatalog", () => {
  it("scans inbox images, ignores inbox/README.md, attaches scoped Context Notes, and classifies duplicates/upgrades/new", async () => {
    const root = await makeTempDir();
    const inboxDir = path.join(root, "inbox");
    const catalogDir = path.join(root, "catalog");

    // Existing catalog photo (small 600x400)
    await createTestJpeg(path.join(catalogDir, "existing-shot.jpg"), 600, 400, 100);
    await fs.writeFile(
      path.join(catalogDir, "existing-shot.yaml"),
      `title: "Existing Shot"\nfilename: "existing-shot.jpg"\nseries: "Saúde"\ntags:\n  - street-photography\ncuratedOrder: 4\n`,
    );

    // Inbox README (must be ignored as a Context Note)
    await fs.mkdir(inboxDir, { recursive: true });
    await fs.writeFile(path.join(inboxDir, "README.md"), "# Inbox instructions");
    await fs.writeFile(path.join(inboxDir, "notes.md"), "Global Rio notes");

    // 1. Exact duplicate in inbox
    await fs.copyFile(
      path.join(catalogDir, "existing-shot.jpg"),
      path.join(inboxDir, "copy-of-existing.jpg"),
    );

    // 2. Higher-res upgrade with same filename
    await createTestJpeg(path.join(inboxDir, "existing-shot.jpg"), 1600, 1067, 101);

    // 3. Brand new photo in a subfolder with its own Context Note
    await fs.mkdir(path.join(inboxDir, "santa-teresa"), { recursive: true });
    await fs.writeFile(
      path.join(inboxDir, "santa-teresa", "notes.md"),
      "Rainy afternoon in Santa Teresa, May 2026.",
    );
    await createTestJpeg(
      path.join(inboxDir, "santa-teresa", "IMG_0042.jpg"),
      1800,
      1200,
      150,
    );

    const report = await scanInbox(inboxDir, catalogDir);

    expect(report.catalog.nextCuratedOrder).toBe(5);
    expect(report.catalog.series).toEqual(["Saúde"]);
    expect(report.catalog.tags).toEqual({ "street-photography": 1 });

    const byRel = new Map(report.items.map((item) => [item.relativePath, item]));
    expect(byRel.get("copy-of-existing.jpg")?.classification.status).toBe("duplicate");
    expect(byRel.get("existing-shot.jpg")?.classification.status).toBe("upgrade");
    expect(byRel.get("santa-teresa/IMG_0042.jpg")?.classification.status).toBe("new");
    expect(byRel.get("santa-teresa/IMG_0042.jpg")?.subfolder).toBe("santa-teresa");
    expect(byRel.get("santa-teresa/IMG_0042.jpg")?.contextNotes).toEqual([
      { path: "notes.md", content: "Global Rio notes" },
      {
        path: "santa-teresa/notes.md",
        content: "Rainy afternoon in Santa Teresa, May 2026.",
      },
    ]);

    // Audit check on catalog
    const audit = await auditCatalog(catalogDir);
    expect(audit.totalPhotographs).toBe(1);
    expect(audit.lowResolutionSlugs).toEqual(["existing-shot"]);
    expect(audit.missingExifSlugs).toEqual(["existing-shot"]);
  });
});
