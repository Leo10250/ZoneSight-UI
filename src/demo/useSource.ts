import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Zone } from "../types/zone";
import { SessionTracker, type Observation } from "./tracking";
import type { Result } from "./detector.worker";

type Stage = "idle" | "permission" | "loading" | "live";
type Source = File | string;
const unavailable =
  "This browser cannot start the detector. Try a recent browser with WebAssembly and WebGL enabled.";

export function useSource(zones: Zone[]) {
  const video = useRef<HTMLVideoElement>(null);
  const active = useRef<AbortController | null>(null);
  const layout = useRef(zones);
  useLayoutEffect(() => {
    layout.current = zones;
  }, [zones]);
  const [stage, setStage] = useState<Stage>("idle");
  const [problem, setProblem] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [device, setDevice] = useState("");
  const [file, setFile] = useState(false);
  const [stats, publish] = useState<Observation | null>(null);

  const stop = useCallback((message = "") => {
    active.current?.abort();
    active.current = null;
    setStage("idle");
    setProblem(message);
  }, []);
  useEffect(() => {
    const hide = () => {
      if (active.current) stop();
    };
    const visibility = () => {
      if (document.hidden) hide();
    };
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", visibility);
      active.current?.abort();
    };
  }, [stop]);

  async function start(source: Source = "") {
    stop();
    const el = video.current!;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const isFile = source instanceof File;
    let stream: MediaStream | undefined,
      objectUrl: string | undefined,
      worker: Worker | undefined;
    let timer = 0,
      watchdog = 0,
      last = 0,
      fps = 0;
    const tracker = new SessionTracker();
    let lastTime = -1;

    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        clearTimeout(watchdog);
        worker?.terminate();
        stream?.getTracks().forEach((track) => track.stop());
        el.pause();
        el.srcObject = null;
        el.removeAttribute("src");
        el.load();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      },
      { once: true },
    );
    const fail = (reason: string) => {
      if (!signal.aborted) stop(reason);
    };
    function timeout(delay: number, message: string) {
      clearTimeout(watchdog);
      watchdog = window.setTimeout(() => fail(message), delay);
    }
    async function next() {
      if (signal.aborted) return;
      if (el.readyState < 2 || el.currentTime === lastTime) {
        timer = window.setTimeout(next, 65);
        return;
      }
      try {
        lastTime = el.currentTime;
        const ts = performance.now();
        const frame = await createImageBitmap(el);
        if (signal.aborted) {
          frame.close();
          return;
        }
        worker!.postMessage({ frame, ts }, [frame]);
      } catch {
        fail(unavailable);
      }
    }
    function result({ data }: MessageEvent<Result>) {
      if (signal.aborted) return;
      if (data.type === "failed")
        return fail(
          "Detection failed. Check your connection and WebGL support, then try again.",
        );
      timeout(8000, "No new frames. The source has stopped.");
      if (data.type === "ready") {
        next();
        return;
      }
      if (last > 0) {
        const elapsed = data.ts - last;
        fps = 1000 / (fps ? (0.8 * 1000) / fps + 0.2 * elapsed : elapsed);
      }
      last = data.ts;
      const report = tracker.observe(
        data.people,
        layout.current,
        data.width,
        data.height,
        data.ts / 1000,
        Date.now() / 1000,
        fps,
        data.ms,
      );
      publish(report);
      setStage("live");
      timer = window.setTimeout(
        next,
        Math.max(0, 125 - (performance.now() - data.ts)),
      );
    }
    setFile(isFile);
    setStage(isFile ? "loading" : "permission");
    setDevices([]);
    try {
      if (
        !window.createImageBitmap ||
        !window.Worker ||
        !window.OffscreenCanvas
      ) {
        fail(unavailable);
        return;
      }
      if (isFile) {
        objectUrl = URL.createObjectURL(source);
        el.src = objectUrl;
      } else {
        if (!navigator.mediaDevices?.getUserMedia) {
          fail(
            "Camera access requires a secure browser connection. Try opening a local video instead.",
          );
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            ...(source
              ? { deviceId: { exact: source } }
              : { facingMode: { ideal: "user" } }),
          },
        });
        if (signal.aborted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        setStage("loading");
        el.srcObject = stream;
        const track = stream.getVideoTracks()[0];
        setDevice(track.getSettings().deviceId ?? "");
        track.addEventListener(
          "ended",
          () =>
            fail("Camera disconnected. Reconnect it or choose another source."),
          { signal },
        );
        navigator.mediaDevices
          .enumerateDevices?.()
          .then((list) => {
            if (!signal.aborted)
              setDevices(list.filter((item) => item.kind === "videoinput"));
          })
          .catch(() => {});
      }
      timeout(
        90000,
        "Loading took too long. Check the connection and try again.",
      );
      el.addEventListener(
        "error",
        () => fail("This video could not be opened. Try another local file."),
        { signal },
      );
      el.addEventListener("ended", () => fail(""), { signal });
      el.muted = true;
      el.playsInline = true;
      // Keep short videos at their first frame while loading the model.
      if (!isFile) await el.play();
      if (signal.aborted) return;
      const { default: DetectorWorker } = await import(
        "./detector.worker.ts?worker&inline"
      );
      if (signal.aborted) return;
      worker = new DetectorWorker();
      worker.onmessage = (event: MessageEvent<Result>) => {
        if (signal.aborted) return;
        if (event.data.type === "ready" && isFile)
          el.play().catch(() =>
            fail("This file cannot play here. Try a different video."),
          );
        result(event);
      };
      worker.onerror = () => fail(unavailable);
      worker.postMessage({
        base: new URL(import.meta.env.BASE_URL + "vision", location.href).href,
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === "NotAllowedError")
        fail(
          "Camera permission was denied. Allow access in site settings or open a local video.",
        );
      else if (isFile)
        fail("This video could not be opened. Try an MP4 or WebM file.");
      else
        fail(
          "Camera unavailable. Check that it is connected and free, or open a local video.",
        );
    }
  }
  function snapshot() {
    const el = video.current!;
    if (el.readyState < 2 || !el.videoWidth || !el.videoHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    canvas.getContext("2d")!.drawImage(el, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.9);
  }
  return {
    stage,
    problem,
    video,
    start,
    stop,
    snapshot,
    stats,
    devices,
    device,
    file,
    clear: () => publish(null),
  };
}
