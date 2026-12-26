import { z } from "zod";

const coordinate = z.number().min(0).max(1);
export const pointSchema = z.tuple([coordinate, coordinate]);
export const zoneSchema = z
  .object({
    id: z.string().min(1),
    color: z
      .string()
      .regex(/^#[a-f0-9]{6}$/i)
      .default("#6095d4"),
    name: z.string().min(1),
    kind: z.enum(["area", "line"]).default("area"),
    capacity: z.number().int().min(1).max(10000).nullable().default(null),
    points: z.array(pointSchema).min(2).max(100),
  })
  .refine((z) =>
    z.kind === "area" ? z.points.length >= 3 : z.points.length === 2,
  );
export type Point = z.infer<typeof pointSchema>;
export type Zone = z.infer<typeof zoneSchema>;

// Works on plain HTTP development hosts as well as secure contexts.
export function zoneId() {
  return (
    "zone-" +
    Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("")
  );
}
