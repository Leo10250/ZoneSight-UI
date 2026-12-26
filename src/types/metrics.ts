import { z } from "zod";

export const eventSchema = z.object({
  id: z.number().int().nullable(),
  zone_name: z.string().nullable(),
  from_name: z.string().nullable(),
  ts: z.number(),
  type: z.enum([
    "entry",
    "exit",
    "transfer",
    "lost",
    "cross_in",
    "cross_out",
    "capacity",
    "cleared",
  ]),
  track_id: z.number().int().nullable(),
  value: z.number().nullable(),
  capacity: z.number().nullable(),
  zone: z.string(),
  from: z.string().nullable(),
  dwell_s: z.number().nullable(),
});
export type ZoneEvent = z.infer<typeof eventSchema>;

const detection = z.object({
  tracking_id: z.number().int().nullable(),
  cls: z.string(),
  conf: z.number(),
  xyxy: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  zone: z.string().nullable(),
  dwell_s: z.number().nullable(),
});
const counts = z.record(z.string(), z.number().int().nonnegative());
export const metricsSchema = z.object({
  camera_id: z.string(),
  storage_ok: z.boolean(),
  layout_version: z.string(),
  recording_since: z.number().nullable(),
  recording_error: z.string().nullable(),
  ts: z.number(),
  fps: z.number(),
  inference_ms: z.number(),
  status: z.enum(["starting", "live", "offline", "stale", "error", "paused"]),
  img_shape: z.tuple([z.number(), z.number()]),
  counts,
  detections: z.array(detection),
  occupancy: counts.nullable(),
  recent_events: z.array(eventSchema),
});
export type Metrics = z.infer<typeof metricsSchema>;
