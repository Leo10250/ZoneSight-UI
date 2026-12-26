import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { z } from "zod";
import { createClient, errorMessage, readSession } from "../api";
import { type Session } from "../types/camera";

const pending = z.object({
  token: z.string().min(32),
  code: z.string().length(8),
});

export function Pair({
  base,
  disconnect,
  done,
}: {
  base?: string;
  disconnect?: () => void;
  done: (session: Session) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pair, setPair] = useState<z.infer<typeof pending>>();
  const { apiUrl, request } = createClient(base);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!pair) return;
    let timer: number;
    const controller = new AbortController();
    const { signal } = controller;
    const client = createClient(base);
    const expiry = window.setTimeout(() => {
      controller.abort();
      setError("Pairing expired. Request another code.");
      setPair(undefined);
    }, 120000);
    async function check() {
      try {
        const auth = await (
          await client.request("/session/claim", {
            signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: pair!.token }),
          })
        ).json();
        if (signal.aborted) return;
        if (!auth.authenticated) {
          timer = window.setTimeout(check, 2500);
          return;
        }
        const status = readSession(
          await (
            await client.request("/session", {
              signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
            })
          ).json(),
        );
        if (signal.aborted) return;
        if (status.authenticated) done(status);
        else {
          setError(
            "Your browser blocked the session cookie. Open the dashboard on your own server instead.",
          );
          setPair(undefined);
        }
      } catch (e) {
        if (!signal.aborted) {
          setError(errorMessage(e));
          setPair(undefined);
        }
      }
    }
    timer = window.setTimeout(check, 2500);
    return () => {
      clearTimeout(timer);
      clearTimeout(expiry);
      controller.abort();
    };
  }, [base, pair, done]);
  async function start() {
    setError("");
    setBusy(true);
    try {
      setPair(
        pending.parse(
          await (
            await request("/session/pair", {
              method: "POST",
              signal: AbortSignal.timeout(10000),
            })
          ).json(),
        ),
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="sign-in pairing"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        disconnect?.();
      }}
      aria-labelledby="pair-title"
    >
      <h1 id="pair-title">Pair your dashboard</h1>
      <p className="subtle">
        Use your ZoneSight server at <strong>{apiUrl("").host}</strong> to
        authorize this tab.
      </p>
      {error && <div role="alert">{error}</div>}
      {pair ? (
        <>
          <output aria-label="Pairing code">
            {pair.code.slice(0, 4)}-{pair.code.slice(4)}
          </output>
          <p>
            Enter this code on your server within two minutes. Return here once
            you approve the connection.
          </p>
          <a
            className="primary button"
            href={apiUrl("/session/connect").href}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open server <ArrowUpRight />
          </a>
        </>
      ) : (
        <button disabled={busy} className="primary" onClick={start}>
          Get pairing code
        </button>
      )}
      <button className="ghost" onClick={disconnect}>
        Back to browser demo
      </button>
    </dialog>
  );
}
