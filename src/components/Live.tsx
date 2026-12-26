import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  Expand,
  Layers,
  PencilLine,
  VideoOff,
  Scan,
  Camera,
  Circle,
  Square,
} from "lucide-react";
import { useApi, errorMessage } from "../api";
import { duration, timeOf } from "../format";
import type { ReactNode } from "react";
import { useLive } from "../hooks/useLive";
import type { useZones } from "../hooks/useZones";
import type { Metrics } from "../types/metrics";
import type { Zone } from "../types/zone";
import { Events } from "./Events";
import ZonesOverlay from "./ZonesOverlay";

const labels = {
  connecting: "Connecting",
  connected: "Connected",
  disconnected: "Disconnected",
  invalid: "Invalid camera data",
  starting: "Starting camera",
  live: "Live",
  offline: "Camera offline",
  paused: "Paused",
  stale: "No recent frames",
  error: "Camera error",
  video: "Video unavailable",
};

type Status = keyof typeof labels;
export function FeedStatus({ status }: { status: Status }) {
  return (
    <span className={"status " + status} role="status">
      {labels[status]}
    </span>
  );
}

function frameStyle(width: number, height: number): CSSProperties {
  return {
    "--ratio": width > 0 && height > 0 ? width / height : 16 / 9,
  } as CSSProperties;
}

export function Occupancy({
  metrics,
  zones,
}: {
  metrics: Metrics | null;
  zones: Zone[];
}) {
  const counts = metrics?.occupancy;
  const tracks =
    metrics?.detections.filter((d) => d.tracking_id !== null) ?? [];
  return (
    <aside className="details">
      <section>
        <div className="section-title">
          <h2>Zone occupancy</h2>
          <strong className="stat">
            {counts
              ? Object.values(counts).reduce((total, n) => total + n, 0)
              : "—"}
          </strong>
        </div>
        {!zones.length ? (
          <p className="subtle">No zones configured</p>
        ) : (
          <ul className="zone-list">
            {zones.map((z) => (
              <li key={z.id}>
                <span className="inline">
                  <i className="swatch" style={{ background: z.color }} />
                  {z.name}
                </span>
                <b>
                  {counts?.[z.id] ?? "—"}
                  {z.capacity && (
                    <span className="subtle"> / {z.capacity}</span>
                  )}
                </b>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <div className="section-title">
          <h2>Active tracks</h2>
          <span className="subtle">
            {metrics?.status === "live" ? tracks.length : "—"}
          </span>
        </div>
        {tracks.length ? (
          <table className="tracks">
            <thead>
              <tr>
                <th>Track</th>
                <th>Zone</th>
                <th>Dwell</th>
              </tr>
            </thead>
            <tbody>
              {tracks.map((d) => (
                <tr key={d.tracking_id}>
                  <td>
                    <span title={Math.round(d.conf * 100) + "% confidence"}>
                      #{d.tracking_id} {d.cls}
                    </span>
                  </td>
                  <td>{zones.find((z) => z.id === d.zone)?.name ?? "—"}</td>
                  <td>{duration(d.dwell_s)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="subtle">
            {counts ? "No active tracks" : "Waiting for video"}
          </p>
        )}
      </section>
    </aside>
  );
}

export default function Offline({
  status,
  ts,
}: {
  status: Status;
  ts?: number;
}) {
  const Icon =
    status === "starting" || status === "connecting" ? Camera : VideoOff;
  return (
    <div className="waiting">
      <Icon size={28} />
      <strong>{labels[status]}</strong>
      <span>
        {ts
          ? "Last frame at " + timeOf(ts)
          : status === "invalid"
            ? "Check the API version"
            : "Waiting for a video signal"}
      </span>
    </div>
  );
}

export function Live({
  store,
  name,
  cameraRecording,
  refresh,
  control,
  editing,
  edit,
}: {
  store: ReturnType<typeof useZones>;
  name: string;
  cameraRecording: boolean;
  refresh: () => void;
  control: ReactNode;
  editing: boolean;
  edit: (size: [number, number]) => void;
}) {
  const { apiUrl, request } = useApi();
  const { metrics, connection } = useLive();
  const [showZones, toggleZones] = useState(true);
  const checkedLayout = useRef<string | undefined>(undefined);
  const { version, reload } = store;
  const serverVersion = metrics?.layout_version;
  useEffect(() => {
    if (
      !editing &&
      version &&
      serverVersion &&
      checkedLayout.current !== serverVersion
    ) {
      checkedLayout.current = serverVersion;
      if (version !== serverVersion) reload();
    }
  }, [editing, version, reload, serverVersion]);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const [height, width] = metrics?.img_shape ?? [0, 0];
  const status: Status = failed ? "video" : (metrics?.status ?? connection);
  const available = status === "live";
  const areas = store.zones.filter((z) => z.kind === "area");
  const alerts = areas.filter(
    (z) =>
      z.capacity !== null && (metrics?.occupancy?.[z.id] ?? 0) > z.capacity,
  );
  const recording = metrics
    ? metrics.recording_since !== null
    : cameraRecording;
  const [savingClip, setSavingClip] = useState(false);
  const [clipError, setClipError] = useState("");
  async function toggleRecording() {
    setSavingClip(true);
    setClipError("");
    try {
      await request(recording ? "/recordings/stop" : "/recordings/start", {
        method: "POST",
        signal: AbortSignal.timeout(10000),
      });
    } catch (e) {
      setClipError(errorMessage(e));
    } finally {
      setSavingClip(false);
      refresh();
    }
  }
  useEffect(() => {
    if (!failed) return;
    const timer = setTimeout(() => setFailed(false), 2000);
    return () => clearTimeout(timer);
  }, [failed]);
  useEffect(() => {
    const onChange = () =>
      setExpanded(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  return (
    <>
      <div className="page-heading">
        <div className="inline heading-left">
          <h1>{name}</h1>
          <FeedStatus status={status} />
        </div>
        <div className="tools">
          {control}
          <button
            disabled={savingClip || (!available && !recording)}
            onClick={toggleRecording}
            className={recording ? "recording" : ""}
          >
            {recording ? <Square fill="currentColor" /> : <Circle />}
            {recording ? "Stop recording" : "Record"}
          </button>
          <button
            className="primary"
            disabled={!store.loaded || !available}
            onClick={() => edit([width, height])}
          >
            <PencilLine />
            Edit zones
          </button>
        </div>
      </div>
      {!store.loaded && store.error && (
        <div role="alert">
          {store.error} <button onClick={store.reload}>Reload zones</button>
        </div>
      )}
      {metrics?.storage_ok === false && (
        <div role="alert">
          History storage unavailable. Retrying automatically.
        </div>
      )}
      {(clipError || metrics?.recording_error) && (
        <div role="alert">{clipError || metrics?.recording_error}</div>
      )}
      {alerts.length > 0 && (
        <div role="alert">
          <strong>Over capacity</strong> ·{" "}
          {alerts
            .map(
              (z) =>
                z.name +
                " (" +
                metrics?.occupancy?.[z.id] +
                " / " +
                z.capacity +
                ")",
            )
            .join(", ")}
        </div>
      )}
      <div className="workspace">
        <section aria-label="Camera view" className="feed">
          <div ref={stage} className="stage">
            <div className="frame" style={frameStyle(width, height)}>
              {available ? (
                <>
                  <img
                    className="video"
                    crossOrigin="use-credentials"
                    src={apiUrl("/video").href}
                    alt="Live camera"
                    onError={() => setFailed(true)}
                  />
                  {showZones && <ZonesOverlay zones={store.zones} />}
                </>
              ) : (
                <Offline ts={metrics?.ts} status={status} />
              )}
            </div>
          </div>
          <div className="feed-footer">
            <div className="inline subtle">
              {width > 0 && (
                <span>
                  {width} × {height}
                </span>
              )}
              {available && <span>{metrics?.fps.toFixed(1)} fps</span>}
              {available && !!metrics?.inference_ms && (
                <span title="Detection and tracking latency">
                  {metrics.inference_ms.toFixed(1)} ms
                </span>
              )}
            </div>
            <div className="tools">
              <button
                className="ghost"
                disabled={!store.zones.length}
                aria-pressed={showZones}
                onClick={() => toggleZones(!showZones)}
              >
                <Layers />
                {showZones ? "Hide zones" : "Show zones"}
              </button>
              {document.fullscreenEnabled && (
                <button
                  aria-label="Full screen"
                  className="icon ghost"
                  onClick={() =>
                    expanded
                      ? document.exitFullscreen()
                      : stage.current?.requestFullscreen()
                  }
                >
                  <Expand />
                </button>
              )}
            </div>
          </div>
          {metrics?.status === "live" && (
            <div className="detected inline">
              <Scan />
              <span>Detected</span>
              {Object.entries(metrics.counts).map(([name, n]) => (
                <span key={name}>
                  {name} <b>{n}</b>
                </span>
              ))}
              {!Object.keys(metrics.counts).length && (
                <span className="subtle">None</span>
              )}
            </div>
          )}
        </section>
        <Occupancy metrics={metrics} zones={areas} />
      </div>
      <section className="activity">
        <div className="section-title">
          <h2>Recent activity</h2>
          <a href="#history" className="inline">
            View history
            <ArrowRight />
          </a>
        </div>
        <Events
          events={metrics?.recent_events.slice(0, 6) ?? []}
          zones={store.zones}
        />
      </section>
    </>
  );
}
