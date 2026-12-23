import { z } from "zod";

export const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(100);
const text = z
  .string()
  .trim()
  .min(1)
  .max(600)
  .regex(/^[^<>\x00-\x1f]+$/);
export const editorial = z
  .object({
    title: text,
    caption: text.optional(),
    location: text.optional(),
    year: z.number().int().min(1900).max(2100).optional(),
    series: text.optional(),
    tags: z.array(slug).default([]),
    curatedOrder: z.number().int().positive().optional(),
    technicalOverrides: z
      .object({
        camera: text.optional(),
        lens: text.optional(),
        focalLength: text.optional(),
        aperture: text.optional(),
        shutterSpeed: text.optional(),
        iso: z.number().int().positive().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const photograph = editorial
  .extend({
    filename: z
      .string()
      .regex(/^[\w-]+\.(jpe?g|png|webp|tiff?)$/i)
      .optional(),
    master: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .refine(
    (data) => Boolean(data.filename) !== Boolean(data.master),
    "Supply exactly one media source",
  );
export type Entry = z.infer<typeof photograph>;
