import type { Metrics, ZoneEvent } from "../types/metrics";
import type { Point, Zone } from "../types/zone";
import type { Report } from "../types/report";

export type Person = { xyxy: [number, number, number, number]; conf: number };
type Track = {
  id: number;
  center: Point;
  box: Person["xyxy"];
  last: number;
  zone: Zone | undefined;
  entered: number;
  sides: Map<string, Point>;
};
type Heatmap = Report["heatmap"];
export type Observation = {
  metrics: Metrics;
  heatmap: Heatmap;
  entries: number;
  crossings: number;
  peak: number;
};

function side([a, b]: Point, [c, d]: Point, [x, y]: Point) {
  return (c - a) * (y - b) - (d - b) * (x - a);
}
function onSegment(a: Point, b: Point, p: Point) {
  return (
    Math.abs(side(a, b, p)) < 1e-9 &&
    p.every((v, i) => v >= Math.min(a[i], b[i]) && v <= Math.max(a[i], b[i]))
  );
}
function intersects(a: Point, b: Point, c: Point, d: Point) {
  return (
    onSegment(a, b, c) ||
    onSegment(a, b, d) ||
    onSegment(c, d, a) ||
    onSegment(c, d, b) ||
    (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0)
  );
}
export function validGeometry(zone: Zone) {
  const points = zone.points;
  if (new Set(points.map((p) => p.join(","))).size !== points.length)
    return false;
  if (zone.kind === "line") return points.length === 2;
  let twiceArea = 0;
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length];
    const c = points[(i + 2) % points.length];
    if (onSegment(a, b, c) || onSegment(b, c, a)) return false;
    twiceArea += a[0] * b[1] - a[1] * b[0];
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      if (intersects(a, b, points[j], points[(j + 1) % points.length]))
        return false;
    }
  }
  return Math.abs(twiceArea) > 1e-9;
}
function contains(zone: Zone, p: Point) {
  if (zone.kind !== "area") return false;
  let inside = false;
  for (const [i, a] of zone.points.entries()) {
    const b = zone.points[(i + 1) % zone.points.length];
    if (onSegment(a, b, p)) return true;
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      inside = !inside;
  }
  return inside;
}

function matchScore(
  [a, b, c, d]: Person["xyxy"],
  [x, y, u, v]: Person["xyxy"],
) {
  const intersection =
    Math.max(0, Math.min(c, u) - Math.max(a, x)) *
    Math.max(0, Math.min(d, v) - Math.max(b, y));
  return (
    intersection /
    Math.max(1, (c - a) * (d - b) + (u - x) * (v - y) - intersection)
  );
}

// The demo uses short-lived, one-to-one overlaps. IDs only exist in this tab.
export class SessionTracker {
  private tracks: Track[] = [];
  private nextID = 1;
  private eventID = 1;
  private events: ZoneEvent[] = [];
  private previous: Zone[] = [];
  private over = new Set<string>();
  private cells = new Map<number, number>();
  private sampled = -Infinity;
  private entries = 0;
  private crossings = 0;
  private peak = 0;
  private heatmap: Heatmap = { width: 32, height: 18, cells: [] };

  observe(
    people: Person[],
    zones: Zone[],
    width: number,
    height: number,
    now: number,
    ts: number,
    fps: number,
    ms: number,
  ): Observation {
    const emit = (
      type: ZoneEvent["type"],
      zone: Zone,
      track?: Track,
      from?: Zone,
      value?: number,
    ) => {
      if (type === "entry" || type === "transfer") this.entries++;
      if (type === "cross_in" || type === "cross_out") this.crossings++;
      this.events.unshift({
        id: this.eventID++,
        ts,
        type,
        zone: zone.id,
        zone_name: zone.name,
        from: from?.id ?? null,
        from_name: from?.name ?? null,
        track_id: track?.id ?? null,
        value: value ?? null,
        capacity: value === undefined ? null : zone.capacity,
        dwell_s: from && track ? Math.max(0, track.last - track.entered) : null,
      });
      if (this.events.length > 300) this.events.pop();
    };
    const change = this.previous !== zones;
    this.tracks = this.tracks.filter((track) => {
      if (change) track.sides.clear();
      const current = change
        ? zones.find((z) => contains(z, track.center))
        : track.zone;
      if (now - track.last > 1.25 || current?.id !== track.zone?.id) {
        if (track.zone) emit("lost", track.zone, track, track.zone);
        return false;
      }
      track.zone = current;
      return true;
    });
    this.previous = zones;
    const available = new Set(this.tracks);
    const detections: Metrics["detections"] = [];
    const sample = now - this.sampled >= 0.5;
    for (const person of people) {
      const [x, y, u, v] = person.xyxy;
      const point: Point = [(x + u) / (2 * width), (y + v) / (2 * height)];
      const zone = zones.find((z) => contains(z, point));
      let track: Track | undefined;
      let best = 0.15;
      for (const candidate of available) {
        const score = matchScore(person.xyxy, candidate.box);
        if (score > best) {
          best = score;
          track = candidate;
        }
      }
      if (!track) {
        track = {
          id: this.nextID++,
          center: point,
          box: person.xyxy,
          last: now,
          zone: undefined,
          entered: now,
          sides: new Map(),
        };
        this.tracks.push(track);
      }
      available.delete(track);
      track.last = now;
      track.center = point;
      track.box = person.xyxy;
      if (track.zone?.id !== zone?.id) {
        if (zone)
          emit(track.zone ? "transfer" : "entry", zone, track, track.zone);
        else if (track.zone) emit("exit", track.zone, track, track.zone);
        track.entered = now;
        track.zone = zone;
      }
      for (const line of zones) {
        if (line.kind !== "line") continue;
        const [a, b] = line.points;
        const dir = side(a, b, point);
        const previous = track.sides.get(line.id);
        if (Math.abs(dir) < 0.005 * Math.hypot(a[0] - b[0], a[1] - b[1])) {
          const dot =
            (point[0] - a[0]) * (b[0] - a[0]) +
            (point[1] - a[1]) * (b[1] - a[1]);
          if (dot < 0 || dot > (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)
            track.sides.delete(line.id);
          continue;
        }
        if (
          previous &&
          side(a, b, previous) * dir < 0 &&
          intersects(a, b, previous, point)
        )
          emit(dir > 0 ? "cross_in" : "cross_out", line, track);
        track.sides.set(line.id, point);
      }
      detections.push({
        ...person,
        cls: "person",
        tracking_id: track.id,
        zone: zone?.id ?? null,
        dwell_s: zone ? now - track.entered : null,
      });
      if (sample) {
        const cell =
          Math.max(0, Math.min(31, Math.floor(point[0] * 32))) +
          32 * Math.max(0, Math.min(17, Math.floor(point[1] * 18)));
        this.cells.set(cell, (this.cells.get(cell) ?? 0) + 1);
      }
    }
    if (sample) {
      this.sampled = now;
      this.heatmap = {
        width: 32,
        height: 18,
        cells: Array.from(this.cells, ([index, value]) => [
          index % 32,
          Math.floor(index / 32),
          value,
        ]),
      };
    }
    const occupancy: Record<string, number> = {};
    const over = new Set<string>();
    for (const area of zones) {
      if (area.kind !== "area") continue;
      const n = this.tracks.filter(
        (track) => track.zone?.id === area.id,
      ).length;
      occupancy[area.id] = n;
      if (area.capacity) {
        const exceeds = n > area.capacity;
        if (exceeds) over.add(area.id);
        if (exceeds !== this.over.has(area.id))
          emit(exceeds ? "capacity" : "cleared", area, undefined, undefined, n);
      }
    }
    this.over = over;
    this.peak = Math.max(
      this.peak,
      Object.values(occupancy).reduce((a, b) => a + b, 0),
    );
    return {
      entries: this.entries,
      crossings: this.crossings,
      peak: this.peak,
      heatmap: this.heatmap,
      metrics: {
        camera_id: "browser",
        status: "live",
        fps,
        ts,
        inference_ms: ms,
        img_shape: [height, width],
        counts: { person: people.length },
        detections,
        occupancy,
        recent_events: [...this.events],
        storage_ok: true,
        recording_error: null,
        recording_since: null,
        layout_version: "",
      },
    };
  }
}
