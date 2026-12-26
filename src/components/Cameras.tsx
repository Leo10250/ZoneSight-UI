import { useState } from "react";
import { Pause, Play, ArrowUpRight } from "lucide-react";
import { apiUrl, errorMessage, useApi } from "../api";
import type { Camera } from "../types/camera";
import Offline, { FeedStatus } from "./Live";

export function CaptureControl({
  camera,
  refresh,
}: {
  camera: Camera;
  refresh: () => void;
}) {
  const { request } = useApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const paused = camera.status === "paused";
  const text = paused ? "Resume camera" : "Pause camera";
  async function update() {
    setError("");
    setBusy(true);
    try {
      await request("/cameras/" + camera.id + (paused ? "/resume" : "/pause"), {
        method: "POST",
      });
      refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {error && <span role="alert">{error}</span>}
      <button
        aria-label={text + " · " + camera.name}
        title={camera.recording ? "Stop recording to pause" : text}
        disabled={busy || camera.recording}
        onClick={update}
        className={paused ? "" : "icon"}
      >
        {paused ? (
          <>
            <Play /> Resume
          </>
        ) : (
          <Pause />
        )}
      </button>
    </>
  );
}

function Preview({ camera, base }: { camera: Camera; base?: string }) {
  const [failed, setFailed] = useState<number>();
  const url = apiUrl("/frame", base, camera.id);
  url.searchParams.set("at", String(camera.ts));
  return (
    <div className="preview">
      {camera.status === "live" && failed !== camera.ts ? (
        <img
          src={url.href}
          crossOrigin="use-credentials"
          onError={() => setFailed(camera.ts)}
          alt={camera.name}
        />
      ) : (
        <Offline
          status={camera.status === "live" ? "video" : camera.status}
          ts={camera.ts}
        />
      )}
    </div>
  );
}

export function Cameras({
  cameras,
  base,
  select,
  refresh,
}: {
  cameras: Camera[];
  base?: string;
  select: (id: string) => void;
  refresh: () => void;
}) {
  return (
    <>
      <div className="page-heading">
        <h1>Cameras</h1>
        <span className="subtle">Snapshots update every 3 seconds</span>
      </div>
      <div className="camera-grid">
        {cameras.map((camera) => (
          <section key={camera.id}>
            <div className="section-title">
              <button className="camera-link" onClick={() => select(camera.id)}>
                {camera.name}
                <ArrowUpRight />
              </button>
              <FeedStatus status={camera.status} />
            </div>
            <button
              className="open-camera"
              aria-label={"Open " + camera.name}
              onClick={() => select(camera.id)}
            >
              <Preview camera={camera} base={base} />
            </button>
            <div className="feed-footer">
              <div className="tools subtle">
                <span>
                  In zones <strong>{camera.occupancy ?? "—"}</strong>
                </span>
                {camera.status === "live" && (
                  <>
                    <span>{camera.fps.toFixed(1)} fps</span>
                    <span>{camera.inference_ms.toFixed(1)} ms</span>
                    <span>
                      {camera.device === "cpu"
                        ? "CPU"
                        : camera.device !== null
                          ? "GPU " + camera.device
                          : null}
                    </span>
                  </>
                )}
                {camera.recording && <span>Recording</span>}
              </div>
              <CaptureControl camera={camera} refresh={refresh} />
            </div>
            {!camera.storage_ok && (
              <div role="alert">History storage unavailable</div>
            )}
            {!!camera.alerts.length && (
              <div role="alert">Over capacity · {camera.alerts.join(", ")}</div>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
