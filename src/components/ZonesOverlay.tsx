import type { Point, Zone } from "../types/zone";

function labelPoint(points: Point[]) {
  const sum = points.reduce<Point>(([x, y], p) => [x + p[0], y + p[1]], [0, 0]);
  return sum.map((x) => Math.min(90, Math.max(10, (100 * x) / points.length)));
}

function Line({ zone }: { zone: Zone }) {
  const [[a, b], [c, d]] = zone.points;
  const angle = (Math.atan2(d - b, c - a) * 180) / Math.PI;
  return (
    <g stroke={zone.color} strokeWidth={2} fill="none">
      <line
        x1={100 * a}
        y1={100 * b}
        x2={100 * c}
        y2={100 * d}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M0 -3V4M-1.8 2L0 4L1.8 2"
        transform={`translate(${50 * (a + c)} ${50 * (b + d)}) rotate(${angle})`}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

export default function ZonesOverlay({
  zones,
  active,
}: {
  zones: Zone[];
  active?: string;
}) {
  return (
    <div className="overlay" aria-hidden>
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        {zones.map((z) =>
          z.kind === "line" && z.points.length === 2 ? (
            <Line key={z.id} zone={z} />
          ) : (
            <polygon
              key={z.id}
              points={z.points
                .map(([x, y]) => [x * 100, y * 100].join(","))
                .join(" ")}
              stroke={z.color}
              strokeWidth={active === z.id ? 2.5 : 1.75}
              vectorEffect="non-scaling-stroke"
              fill={z.color}
              fillOpacity={active === z.id ? 0.19 : 0.085}
              strokeLinejoin="round"
            />
          ),
        )}
      </svg>
      {zones
        .filter((z) => z.points.length >= 3)
        .map((z) => {
          const [x, y] = labelPoint(z.points);
          return (
            <span
              className="zone-label"
              key={z.id}
              style={{ left: x + "%", top: y + "%", borderLeftColor: z.color }}
            >
              {z.name}
            </span>
          );
        })}
    </div>
  );
}
