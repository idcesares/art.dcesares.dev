import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";

import { photograph } from "./lib/photograph-schema";

const photographs = defineCollection({
  loader: glob({ pattern: "**/*.yaml", base: "./src/content/photographs" }),
  schema: photograph,
});

export const collections = { photographs };
