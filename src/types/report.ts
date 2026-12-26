import { z } from "zod";
const bucket = z.object({
  ts: z.number(),
  samples: z.number(),
  peak: z.number().nullable(),
  entries: z.number(),
  exits: z.number(),
  lost: z.number(),
  alerts: z.number(),
  cross_in: z.number(),
  cross_out: z.number(),
  completed: z.number(),
  mean_dwell: z.number().nullable(),
});
export const reportSchema = z.object({
  series: bucket.array(),
  total: bucket,
  end: z.number(),
  heatmap: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
    cells: z.array(z.tuple([z.number(), z.number(), z.number()])),
  }),
});
export type Report = z.infer<typeof reportSchema>;
export type Bucket = z.infer<typeof bucket>;

export function csv(report: Report) {
  const keys = [
    "samples",
    "entries",
    "exits",
    "completed",
    "mean_dwell",
    "peak",
    "cross_in",
    "cross_out",
    "lost",
    "alerts",
  ] as const;
  return [
    [
      "start_utc",
      "end_utc",
      "samples",
      "entries",
      "exits",
      "completed_visits",
      "mean_dwell_s",
      "peak_occupancy",
      "cross_in",
      "cross_out",
      "lost",
      "capacity_alerts",
    ],
    ...report.series.map((b, i) => [
      new Date(b.ts * 1000).toISOString(),
      new Date((report.series[i + 1]?.ts ?? report.end) * 1000).toISOString(),
      ...keys.map((k) => b[k] ?? ""),
    ]),
  ]
    .map((row) => row.join(","))
    .join("\r\n");
}
