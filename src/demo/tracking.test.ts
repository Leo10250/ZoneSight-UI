import { expect, it } from "vitest";
import { SessionTracker, validGeometry, type Person } from "./tracking";
import type { Zone } from "../types/zone";

const area: Zone = {
  id: "a",
  name: "Main",
  kind: "area",
  color: "#808080",
  points: [
    [0, 0],
    [0.6, 0],
    [0.6, 1],
    [0, 1],
  ],
  capacity: 1,
};
const line: Zone = {
  ...area,
  id: "b",
  kind: "line",
  capacity: null,
  points: [
    [0.5, 0],
    [0.5, 1],
  ],
};
const zones = [area, line];
const box = (x: number): Person => ({
  xyxy: [x - 20, 10, x + 20, 80],
  conf: 0.9,
});

it("counts transfers across a finite line and times dwell without double counting", () => {
  const tracker = new SessionTracker();
  const frame = (x: number, t: number) =>
    tracker.observe([box(x)], zones, 100, 100, t, t, 8, 5);
  expect(frame(40, 0).metrics.occupancy).toEqual({ a: 1 });
  expect(frame(50, 0.5).crossings).toBe(0);
  expect(frame(53, 0.75).crossings).toBe(1);
  const outside = frame(70, 1);
  expect(outside.metrics.recent_events.map((e) => e.type)).toEqual([
    "exit",
    "cross_out",
    "entry",
  ]);
  expect(outside.metrics.recent_events[0].dwell_s).toBe(1);
  expect(outside.heatmap.cells.length).toBeGreaterThan(0);
  expect(frame(50, 2.5).metrics.detections[0].tracking_id).toBe(2);
});
it("expires missing tracks, preserves dwell on rename and sends capacity transitions", () => {
  const tracker = new SessionTracker();
  const people = [box(22), box(54)];
  const frame = (boxes: Person[], now: number, layout = zones) =>
    tracker.observe(boxes, layout, 100, 100, now, now, 8, 10);
  const first = frame(people, 1);
  expect(first.peak).toBe(2);
  expect(first.metrics.recent_events[0].type).toBe("capacity");
  const second = frame(people, 2, [{ ...area, name: "Entry" }]);
  expect(second.metrics.detections[0].dwell_s).toBe(1);
  const end = frame([], 4);
  expect(end.metrics.occupancy).toEqual({ a: 0 });
  expect(end.metrics.recent_events.slice(0, 3).map((e) => e.type)).toEqual([
    "cleared",
    "lost",
    "lost",
  ]);
});
it("rejects crossed outlines and zero-length lines", () => {
  expect(validGeometry(area)).toBe(true);
  expect(validGeometry(line)).toBe(true);
  expect(
    validGeometry({
      ...line,
      points: [
        [0, 0],
        [0, 0],
      ],
    }),
  ).toBe(false);
  expect(
    validGeometry({
      ...area,
      points: [
        [0, 0],
        [1, 1],
        [1, 0],
        [0, 1],
      ],
    }),
  ).toBe(false);
});
