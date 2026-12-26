import { StrictMode, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import "./index.css";
import App from "./App";
import { Header } from "./components/Header";
import { serverAddress } from "./api";

export function Connect() {
  const [base, connect] = useState("");
  const [error, setError] = useState(false);
  const home = import.meta.env.BASE_URL;
  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const url = serverAddress(
        String(new FormData(event.currentTarget).get("address")),
      );
      setError(false);
      connect(url);
    } catch {
      setError(true);
    }
  }
  if (base) return <App base={base} disconnect={() => location.assign(home)} />;
  return (
    <>
      <Header home={home} />
      <main className="wrap">
        <form className="connect" onSubmit={start}>
          <a href={home} className="inline subtle">
            <ArrowLeft />
            Browser demo
          </a>
          <h1>Connect your server</h1>
          <p>
            Use the HTTPS address of your own ZoneSight API. Camera streams and
            recordings stay on your server.
          </p>
          <label>
            API address
            <input
              type="url"
              name="address"
              placeholder="https://camera.example.com/api"
              required
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          {error && (
            <p role="alert">
              Use an HTTPS address without credentials, a query or a fragment.
            </p>
          )}
          <button className="primary">
            Connect <ArrowRight />
          </button>
          <p className="subtle">
            Set <strong>PAIRING_ORIGIN={location.origin}</strong> on your HTTPS
            server. You’ll enter your password on that server. Never paste an
            RTSP URL or a camera password here.
          </p>
        </form>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Connect />
  </StrictMode>,
);
