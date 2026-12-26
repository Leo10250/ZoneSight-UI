import { useState, type MouseEvent } from "react";
import { Download, RefreshCw, Trash2 } from "lucide-react";
import { z } from "zod";
import { useApi, errorMessage } from "../api";
import { useResource } from "../hooks/useResource";
import { dayOf, timeOf, duration } from "../format";

const clipsSchema = z.array(
  z.object({
    id: z.string().regex(/^[a-f0-9]{32}$/),
    started: z.number(),
    size: z.number(),
    seconds: z.number(),
    frames: z.number(),
  }),
);
export function Recordings() {
  const { apiUrl, request } = useApi();
  const {
    data: clips,
    error,
    reload,
  } = useResource("/recordings", clipsSchema);
  const [active, setActive] = useState("");
  const [problem, setProblem] = useState("");
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const selected = clips?.find((c) => c.id === active) ?? clips?.[0];
  const path = "/recordings/" + selected?.id;
  const url = apiUrl(path).href;
  async function download(event: MouseEvent<HTMLAnchorElement>) {
    // A top-level navigation to another site cannot send a partitioned session cookie.
    if (new URL(url).origin === location.origin) return;
    event.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    setProblem("");
    try {
      const file = await (await request(path + "?download=true")).blob();
      const link = document.createElement("a");
      link.download = "zonesight-" + selected.id + ".mp4";
      link.href = URL.createObjectURL(file);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const refresh = () => {
    setRemove(false);
    setProblem("");
    reload();
  };
  const destroy = async () => {
    setBusy(true);
    try {
      await request(path, { method: "DELETE" });
      refresh();
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="page-heading">
        <h1>Recordings</h1>
        <button disabled={busy} onClick={refresh}>
          <RefreshCw />
          Refresh
        </button>
      </div>
      {(error || problem) && <div role="alert">{error || problem}</div>}
      {!error && !selected && (
        <div className="empty">
          {clips
            ? "No saved clips. Start a recording in Live."
            : "Loading recordings…"}
        </div>
      )}
      {selected && (
        <div className="workspace">
          <section>
            {remove ? (
              <div className="confirm">
                <h3>
                  Delete the recording from {dayOf(selected.started)} at{" "}
                  {timeOf(selected.started)}?
                </h3>
                <div className="tools">
                  <button disabled={busy} onClick={() => setRemove(false)}>
                    Cancel
                  </button>
                  <button className="danger" disabled={busy} onClick={destroy}>
                    Delete permanently
                  </button>
                </div>
              </div>
            ) : (
              <>
                <video
                  key={url}
                  className="player"
                  crossOrigin="use-credentials"
                  src={url}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label="Recorded camera video"
                  onError={() =>
                    setProblem(
                      "This clip could not be played. Refresh or download the file.",
                    )
                  }
                />
                <div className="section-title">
                  <h2>
                    {dayOf(selected.started)} · {timeOf(selected.started)}
                  </h2>
                  <div className="tools">
                    <a
                      href={apiUrl(path + "?download=true").href}
                      className="button"
                      onClick={download}
                      aria-disabled={busy}
                      download={"zonesight-" + selected.id + ".mp4"}
                    >
                      <Download />
                      Download
                    </a>
                    <button
                      className="icon ghost destructive"
                      disabled={busy}
                      aria-label="Delete recording"
                      onClick={() => setRemove(true)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
          <aside className="clip-list">
            <div className="section-title">
              <h2>Saved clips</h2>
              <span className="subtle">{clips?.length}</span>
            </div>
            {clips?.map((c) => (
              <button
                key={c.id}
                className="clip"
                disabled={busy}
                aria-pressed={selected.id === c.id}
                onClick={() => {
                  setRemove(false);
                  setActive(c.id);
                  setProblem("");
                }}
              >
                <span>
                  {dayOf(c.started)} · {timeOf(c.started)}
                </span>
                <span className="subtle">
                  {duration(c.seconds)} ·{" "}
                  {Math.max(0.1, c.size / 1048576).toFixed(1)} MB
                </span>
              </button>
            ))}
          </aside>
        </div>
      )}
    </>
  );
}
