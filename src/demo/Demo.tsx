import { useRef, useState, type CSSProperties } from "react";
import {
  ArrowUpRight,
  Camera,
  FileVideo,
  Layers,
  PencilLine,
  ShieldCheck,
  Square,
  Trash2,
  VideoOff,
} from "lucide-react";
import { Header } from "../components/Header";
import { FeedStatus, Occupancy } from "../components/Live";
import { Events } from "../components/Events";
import { Heatmap } from "../components/Heatmap";
import ZonesEditor from "../components/ZonesEditor";
import ZonesOverlay from "../components/ZonesOverlay";
import { zoneSchema, type Zone } from "../types/zone";
import { validGeometry } from "./tracking";
import { useSource } from "./useSource";
import "../App.css";
import "../components/Access.css";
import "../components/Analytics.css";
import "./Demo.css";

const initial: Zone[] = [
  {
    id: "center",
    kind: "area",
    name: "Center",
    color: "#79a5dd",
    capacity: null,
    points: [
      [0.16, 0.12],
      [0.84, 0.12],
      [0.84, 0.88],
      [0.16, 0.88],
    ],
  },
];

export default function Demo() {
  const [zones, update] = useState(initial);
  const [image, edit] = useState("");
  const [error, setError] = useState("");
  const [visible, toggle] = useState(true);
  const [limit, expand] = useState(8);
  const input = useRef<HTMLInputElement>(null);
  const {
    stage,
    start,
    stop,
    snapshot,
    video,
    problem,
    devices,
    device,
    stats,
    file,
    clear,
  } = useSource(zones);
  const live = stage === "live";
  const active = stage !== "idle";
  const metrics = live ? stats?.metrics : null;
  const [height, width] = metrics?.img_shape ?? [9, 16];
  const events = stats?.metrics.recent_events ?? [];
  const exceeded = zones.filter(
    (z) => z.capacity && (metrics?.occupancy?.[z.id] ?? 0) > z.capacity,
  );
  const store = {
    zones,
    error,
    loaded: true,
    saving: false,
    conflict: false,
    version: undefined,
    clearError: () => setError(""),
    reload: () => {},
    async save(next: Zone[]) {
      const result = zoneSchema
        .array()
        .max(100)
        .safeParse(next.map((z) => ({ ...z, name: z.name.trim() })));
      if (!result.success || !result.data.every(validGeometry)) {
        setError(
          "Use distinct points and draw each outline without crossing its own edges.",
        );
        return false;
      }
      update(result.data);
      toggle(true);
      return true;
    },
  };
  const home = import.meta.env.BASE_URL;
  return (
    <>
      <Header
        home="#demo"
        actions={
          <a href={home + "server.html"} className="inline server">
            Connect server <ArrowUpRight />
          </a>
        }
      />
      <main className="wrap demo" id="demo">
        <div className="page-heading">
          <div className="inline heading-left">
            <h1>
              {!active ? "Browser demo" : file ? "Local video" : "Your camera"}
            </h1>
            {live ? (
              <FeedStatus status="live" />
            ) : active ? (
              <span className="status">Starting</span>
            ) : null}
          </div>
          {active && (
            <div className="tools">
              {devices.length > 1 && (
                <select
                  aria-label="Camera source"
                  value={device}
                  onChange={(e) => start(e.target.value)}
                >
                  {devices.map((item, i) => (
                    <option key={item.deviceId} value={item.deviceId}>
                      {item.label || "Camera " + (i + 1)}
                    </option>
                  ))}
                </select>
              )}
              <button onClick={() => stop()}>
                <Square /> {live ? "Stop" : "Cancel"}
              </button>
              <button
                disabled={!live}
                className="primary"
                onClick={() => edit(snapshot() ?? "")}
              >
                <PencilLine />
                Edit zones
              </button>
            </div>
          )}
        </div>
        {problem && <div role="alert">{problem}</div>}
        {!!exceeded.length && (
          <div role="alert">
            <strong>Over capacity</strong> ·{" "}
            {exceeded.map((z) => z.name).join(", ")}
          </div>
        )}
        <div className="workspace">
          <section aria-label="Camera view" className="feed">
            <div className={"stage " + (live ? "" : "standby")}>
              <div
                className="frame"
                style={{ "--ratio": width / height } as CSSProperties}
              >
                <video
                  ref={video}
                  muted
                  playsInline
                  className="video"
                  aria-label="Local preview"
                  style={{ visibility: live ? "visible" : "hidden" }}
                />
                {live && metrics && (
                  <>
                    {metrics.detections.map((d) => {
                      const [x, y, u, v] = d.xyxy;
                      return (
                        <div
                          className="person"
                          key={d.tracking_id}
                          style={{
                            left: (x * 100) / width + "%",
                            top: (y * 100) / height + "%",
                            width: ((u - x) * 100) / width + "%",
                            height: ((v - y) * 100) / height + "%",
                          }}
                        >
                          <span>
                            #{d.tracking_id} · {Math.round(d.conf * 100)}%
                          </span>
                        </div>
                      );
                    })}
                    {visible && <ZonesOverlay zones={zones} />}
                  </>
                )}
              </div>
              {!live && (
                <div className="start-view">
                  {active ? (
                    <>
                      <span className="loader" aria-hidden />
                      <strong role="status">
                        {stage === "permission"
                          ? "Waiting for camera permission…"
                          : "Loading the detector…"}
                      </strong>
                      <p>
                        {stage === "permission"
                          ? "Allow video access in your browser."
                          : "The first download is about 18 MB."}
                      </p>
                    </>
                  ) : (
                    <>
                      <VideoOff aria-hidden />
                      <h2>Try live detection</h2>
                      <p>
                        EfficientDet Lite0 runs in your browser. The server
                        dashboard uses YOLO and ByteTrack.
                      </p>
                      <div className="tools">
                        <button className="use-camera" onClick={() => start()}>
                          <Camera />
                          Start camera
                        </button>
                        <button
                          className="open-file"
                          onClick={() => input.current?.click()}
                        >
                          <FileVideo />
                          Open video
                        </button>
                      </div>
                      <input
                        ref={input}
                        type="file"
                        hidden
                        aria-label="Local video file"
                        accept="video/*"
                        onChange={(e) => {
                          const value = e.target.files?.[0];
                          e.target.value = "";
                          if (value) start(value);
                        }}
                      />
                    </>
                  )}
                </div>
              )}
            </div>
            <div className="feed-footer">
              {metrics ? (
                <div className="inline subtle">
                  <span>
                    {width} × {height}
                  </span>
                  <span>{metrics.fps.toFixed(1)} fps</span>
                  <span>{metrics.inference_ms.toFixed(1)} ms</span>
                </div>
              ) : (
                <span className="subtle inline">
                  <ShieldCheck />
                  Video stays on this device. Audio is off.
                </span>
              )}
              {live && (
                <button
                  className="ghost"
                  aria-pressed={visible}
                  disabled={!zones.length}
                  onClick={() => toggle(!visible)}
                >
                  <Layers />
                  {visible ? "Hide zones" : "Show zones"}
                </button>
              )}
            </div>
          </section>
          {metrics ? (
            <Occupancy
              metrics={metrics}
              zones={zones.filter((z) => z.kind === "area")}
            />
          ) : (
            <aside className="guide">
              <h2>How it works</h2>
              <section>
                <h3>Count people</h3>
                <p>
                  Move into the center of the picture. Watch the count and the
                  time each person spends inside.
                </p>
              </section>
              <section>
                <h3>Draw your own zones</h3>
                <p>
                  Choose <strong>Edit zones</strong> to outline an area, set its
                  capacity or draw a line to count crossings.
                </p>
              </section>
              <section>
                <h3>Review activity</h3>
                <p>
                  Check entries, exits and movement below. Starting a new feed
                  resets the session.
                </p>
              </section>
            </aside>
          )}
        </div>
        {stats && (
          <section className="activity">
            <div className="section-title">
              <h2>{live ? "This session" : "Last session"}</h2>
              {!active && (
                <button
                  className="ghost"
                  onClick={() => {
                    clear();
                    expand(8);
                  }}
                >
                  <Trash2 />
                  Clear session
                </button>
              )}
            </div>
            <dl className="summary">
              <div>
                <dt>Zone entries</dt>
                <dd>{stats.entries}</dd>
              </div>
              <div>
                <dt>Peak occupancy</dt>
                <dd>{stats.peak}</dd>
              </div>
              <div>
                <dt>Line crossings</dt>
                <dd>{stats.crossings}</dd>
              </div>
            </dl>
            <div className="workspace">
              <section>
                <div className="section-title">
                  <h2>Recent activity</h2>
                  <span className="subtle">Last 300 events</span>
                </div>
                <Events events={events.slice(0, limit)} zones={zones} />
                {events.length > limit && (
                  <button className="ghost" onClick={() => expand(limit + 20)}>
                    Show more
                  </button>
                )}
              </section>
              <Heatmap heatmap={stats.heatmap} local />
            </div>
          </section>
        )}
        <footer className="demo-footer subtle">
          <p>
            The browser demo uses EfficientDet Lite0 and estimates tracks
            locally. For YOLO tracking, recordings and saved reports,{" "}
            <a href={home + "server.html"}>connect a ZoneSight server</a>.
          </p>
          <div className="tools">
            <a href="https://github.com/Leo10250/ZoneSight-UI">
              UI source <ArrowUpRight />
            </a>
            <a href="https://github.com/Leo10250/ZoneSight-API">
              API source <ArrowUpRight />
            </a>
            <a href={home + "vision/NOTICE.txt"}>Notices</a>
          </div>
        </footer>
      </main>
      {image && (
        <ZonesEditor
          snapshot={image}
          size={[width, height]}
          store={store}
          close={() => {
            edit("");
            setError("");
          }}
        />
      )}
    </>
  );
}
