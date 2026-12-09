import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const technicalOverridesSchema = z
  .object({
    camera: z.string().optional(),
    lens: z.string().optional(),
    focalLength: z.string().optional(),
    aperture: z.string().optional(),
    shutterSpeed: z.string().optional(),
    iso: z.number().int().positive().optional(),
    capturedAt: z.string().optional(),
  })
  .optional();

const photographs = defineCollection({
  loader: glob({ pattern: "**/*.yaml", base: "./src/content/photographs" }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      image: image(),
      filename: z.string().min(1),
      caption: z.string().optional(),
      location: z.string().optional(),
      year: z.number().int().min(1900).max(2100).optional(),
      series: z.string().optional(),
      tags: z.array(z.string()).default([]),
      curatedOrder: z.number().int().positive().optional(),
      technicalOverrides: technicalOverridesSchema,
    }),
});

export const collections = { photographs };
