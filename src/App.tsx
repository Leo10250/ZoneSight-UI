import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ChartNoAxesCombined,
  Clapperboard,
  History as HistoryIcon,
  LogOut,
  Monitor,
  LayoutGrid,
  Unplug,
} from "lucide-react";
import "./App.css";
import "./components/Access.css";
import { Header } from "./components/Header";
import { Pair } from "./components/Pair";
import { Live } from "./components/Live";
import ZonesEditor from "./components/ZonesEditor";
import { History } from "./components/History";
import { Analytics } from "./components/Analytics";
import { Cameras, CaptureControl } from "./components/Cameras";
import { Recordings } from "./components/Recordings";
import { useZones } from "./hooks/useZones";
import { ApiContext, createClient, errorMessage, readSession } from "./api";
import { cameraSchema, type Camera, type Session } from "./types/camera";

const pages = [
  { id: "live", title: "Live", icon: Monitor },
  { id: "history", title: "History", icon: HistoryIcon },
  { id: "analytics", title: "Analytics", icon: ChartNoAxesCombined },
  { id: "recordings", title: "Recordings", icon: Clapperboard },
];
const allPages = [
  { id: "cameras", title: "Cameras", icon: LayoutGrid },
  ...pages,
];
const cameraList = cameraSchema.array().min(1);
type ServerProps = { base?: string; disconnect?: () => void };

function Workspace({
  page,
  camera,
  refresh,
  locked,
}: {
  page: string;
  camera: Camera;
  refresh: () => void;
  locked: boolean;
}) {
  const [editing, setEditing] = useState<[number, number] | null>(null);
  const store = useZones(locked);
  return (
    <>
      {!locked && page === "live" && (
        <Live
          name={camera.name}
          cameraRecording={camera.recording}
          refresh={refresh}
          store={store}
          editing={!!editing}
          edit={setEditing}
          control={<CaptureControl camera={camera} refresh={refresh} />}
        />
      )}
      {editing && (
        <ZonesEditor
          store={store}
          size={editing}
          locked={locked}
          close={() => {
            if (store.conflict) store.reload();
            else store.clearError();
            setEditing(null);
          }}
        />
      )}
      {!locked && page === "history" && <History zones={store.zones} />}
      {!locked && page === "analytics" && <Analytics zones={store.zones} />}
      {!locked && page === "recordings" && <Recordings />}
    </>
  );
}

function SignIn({
  base,
  disconnect,
  done,
}: { done: (s: Session) => void } & ServerProps) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const password = new FormData(event.currentTarget).get("password");
    const { request } = createClient(base);
    try {
      const signal = AbortSignal.timeout(10000);
      await request("/session", {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const status = readSession(
        await (await request("/session", { signal })).json(),
      );
      if (status.authenticated) done(status);
      else
        setError(
          "The session cookie was blocked. Check your browser settings or open the dashboard on your own server.",
        );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="sign-in"
      onCancel={(e) => e.preventDefault()}
      aria-labelledby="sign-in-title"
    >
      <form onSubmit={login}>
        <h1 id="sign-in-title">Sign in to ZoneSight</h1>
        <p className="subtle">{createClient(base).apiUrl("").host}</p>
        <label>
          Server password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && <div role="alert">{error}</div>}
        <button className="primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        {disconnect && (
          <button type="button" className="ghost" onClick={disconnect}>
            Back to browser demo
          </button>
        )}
      </form>
    </dialog>
  );
}

export default function App({ base, disconnect }: ServerProps) {
  const [route, setRoute] = useState(location.hash.slice(1));
  const [selected, choose] = useState("");
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState("");
  const [revision, tick] = useState(0);
  const refresh = useCallback(() => tick((n) => n + 1), []);
  const expired = useCallback(
    () => setSession({ required: true, authenticated: false }),
    [],
  );
  const root = useMemo(
    () => createClient(base, undefined, expired),
    [base, expired],
  );
  const multi = cameras.length > 1;
  const locked = !session?.authenticated;
  const nav = multi ? allPages : pages;
  const current = nav.find((p) => p.id === route) ?? nav[0];
  const camera = cameras.find((item) => item.id === selected) ?? cameras[0];
  const scoped = useMemo(
    () => createClient(base, multi ? camera?.id : undefined, expired),
    [base, expired, multi, camera?.id],
  );
  useEffect(() => {
    let disposed = false;
    let timer: number;
    const abort = new AbortController();
    async function sync() {
      try {
        const options = {
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(10000)]),
        };
        if (!session) {
          const status = readSession(
            await (await root.request("/session", options)).json(),
          );
          if (!disposed) {
            setSession(status);
            setError("");
          }
          return;
        }
        if (!session.authenticated) return;
        const result = cameraList.parse(
          await (await root.request("/cameras", options)).json(),
        );
        if (!disposed) {
          setCameras(result);
          setError("");
        }
      } catch (e) {
        if (!disposed) setError(errorMessage(e));
      }
      if (!disposed) timer = window.setTimeout(sync, 3000);
    }
    sync();
    return () => {
      disposed = true;
      abort.abort();
      clearTimeout(timer);
    };
  }, [root, session, revision]);
  useEffect(() => {
    const change = (event: HashChangeEvent) => {
      const modal = document.querySelector<HTMLDialogElement>("dialog[open]");
      if (modal) {
        history.pushState(null, "", event.oldURL);
        modal.dispatchEvent(new Event("cancel", { cancelable: true }));
        return;
      }
      setRoute(location.hash.slice(1));
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    document.title = current.title + " · ZoneSight";
  }, [current]);
  async function signOut() {
    try {
      if (session?.required)
        await root.request("/session", { method: "DELETE" });
      setCameras([]);
      choose("");
      setError("");
      if (disconnect) disconnect();
      else expired();
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  const select = (id: string) => {
    choose(id);
    if (current.id === "cameras") location.hash = "live";
  };
  const actions = (
    <>
      {session?.required && session.authenticated ? (
        <button
          className="ghost icon"
          title="Sign out"
          aria-label="Sign out"
          onClick={signOut}
        >
          <LogOut />
        </button>
      ) : (
        disconnect && (
          <button
            className="ghost icon"
            title="Disconnect server"
            aria-label="Disconnect server"
            onClick={disconnect}
          >
            <Unplug />
          </button>
        )
      )}
    </>
  );
  return (
    <>
      <Header actions={actions}>
        {!locked && camera && (
          <nav aria-label="Main">
            {nav.map(({ id, title, icon: Icon }) => (
              <a
                href={"#" + id}
                key={id}
                aria-current={current.id === id ? "page" : undefined}
              >
                <Icon />
                {title}
              </a>
            ))}
          </nav>
        )}
      </Header>
      <main className="wrap">
        {session &&
          !session.authenticated &&
          (import.meta.env.MODE === "pages" ? (
            <Pair base={base} disconnect={disconnect} done={setSession} />
          ) : (
            <SignIn base={base} disconnect={disconnect} done={setSession} />
          ))}
        {error && (
          <div role="alert">
            {error} <button onClick={refresh}>Retry</button>
            {disconnect && !camera && (
              <button className="ghost" onClick={disconnect}>
                Back to browser demo
              </button>
            )}
          </div>
        )}
        {!camera && !error && (!session || !locked) && (
          <p className="subtle" role="status">
            Connecting to ZoneSight…
          </p>
        )}
        {camera &&
          (current.id === "cameras" ? (
            <ApiContext.Provider value={root}>
              {locked ? null : error ? (
                <p className="empty">Snapshots unavailable. Reconnecting…</p>
              ) : (
                <Cameras
                  cameras={cameras}
                  base={base}
                  select={select}
                  refresh={refresh}
                />
              )}
            </ApiContext.Provider>
          ) : (
            <ApiContext.Provider value={scoped}>
              {!locked && multi && (
                <label className="inline camera-select">
                  Camera
                  <select
                    value={camera.id}
                    onChange={(e) => select(e.target.value)}
                  >
                    {cameras.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Workspace
                key={camera.id}
                locked={locked}
                camera={camera}
                page={current.id}
                refresh={refresh}
              />
            </ApiContext.Provider>
          ))}
      </main>
    </>
  );
}
