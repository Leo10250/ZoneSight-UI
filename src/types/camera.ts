import { z } from "zod";
import { metricsSchema } from "./metrics";

export const cameraSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  name: z.string(),
  status: metricsSchema.shape.status,
  ts: z.number(),
  fps: z.number(),
  inference_ms: z.number(),
  device: z.string().nullable(),
  storage_ok: z.boolean(),
  recording: z.boolean(),
  occupancy: z.number().nullable(),
  alerts: z.array(z.string()),
});
export type Camera = z.infer<typeof cameraSchema>;
export const sessionSchema = z.object({
  required: z.boolean(),
  authenticated: z.boolean(),
});
export type Session = z.infer<typeof sessionSchema>;
