import { publicTechnical } from "./masters";
import path from "node:path";
import { getCollection } from "astro:content";
import { extractTechnicalMetadata } from "./exif";
import { generatePhotographDerivatives } from "./image-pipeline";
import { createLocalMediaSource, readPhotograph } from "./media-source";
import { extractPhotographPigment } from "./pigment";
import type { Photograph } from "./types";

const PHOTOGRAPHS_DIR = path.resolve("src/content/photographs");
const mediaSource = createLocalMediaSource(PHOTOGRAPHS_DIR);

export async function loadPhotographCatalog(): Promise<Photograph[]> {
  const entries = await getCollection("photographs");

  const photographs = await Promise.all(
    entries.map(async (entry) => {
      const buffer = await readPhotograph(entry.data, mediaSource);
      const [technical, image, pigment] = await Promise.all([
        extractTechnicalMetadata(buffer, entry.data.technicalOverrides),
        generatePhotographDerivatives(entry.id, buffer),
        extractPhotographPigment(buffer),
      ]);

      return {
        slug: entry.id,
        image,
        editorial: {
          title: entry.data.title,
          caption: entry.data.caption,
          location: entry.data.location,
          year: entry.data.year,
          series: entry.data.series,
          tags: entry.data.tags,
          curatedOrder: entry.data.curatedOrder,
        },
        technical: publicTechnical(technical),
        pigment,
      } satisfies Photograph;
    }),
  );

  return photographs;
}
