import { useEffect, useRef, useState } from "react";
import { useApi } from "../api";
import type { Report } from "../types/report";

export function Heatmap({
  heatmap,
  local = false,
}: {
  heatmap: Report["heatmap"];
  local?: boolean;
}) {
  const { apiUrl } = useApi();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [background, toggle] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 800, 450);
    const maximum = Math.max(0, ...heatmap.cells.map((c) => c[2]));
    for (const [x, y, n] of heatmap.cells) {
      const cx = ((x + 0.5) / heatmap.width) * 800,
        cy = ((y + 0.5) / heatmap.height) * 450;
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, 48);
      gradient.addColorStop(0, "#1755b8");
      gradient.addColorStop(1, "#276ed000");
      ctx.globalAlpha = Math.sqrt(n / maximum);
      ctx.fillStyle = gradient;
      ctx.fillRect(cx - 48, cy - 48, 96, 96);
    }
  }, [heatmap]);
  return (
    <section className="heat-section">
      <div className="section-title">
        <h2>Movement heatmap</h2>
        {!local && (
          <label className="inline">
            <input
              type="checkbox"
              checked={background}
              onChange={(e) => {
                toggle(e.target.checked);
                setUnavailable(false);
              }}
            />
            Current frame
          </label>
        )}
      </div>
      <div className={"heatmap" + (background ? " backdrop" : "")}>
        {background && (
          <img
            alt="Current camera frame"
            crossOrigin="use-credentials"
            src={apiUrl("/frame").href}
            onError={() => {
              setUnavailable(true);
              toggle(false);
            }}
          />
        )}
        <canvas
          ref={canvas}
          width="800"
          height="450"
          aria-label="Sampled object positions. Darker areas have more observations."
        />
        {!heatmap.cells.length && <span>No positions sampled</span>}
      </div>
      <p className="help">
        {unavailable ? "Current frame unavailable. " : ""}Darker blue indicates
        more sampled positions.{" "}
        {!local && "The background uses the current camera angle."}
      </p>
    </section>
  );
}
