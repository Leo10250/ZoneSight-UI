import { useEffect, useState } from "react";
import { useApi, socketUrl } from "../api";
import { metricsSchema, type Metrics } from "../types/metrics";

type Feed = {
  metrics: Metrics | null;
  connection: "connecting" | "connected" | "disconnected" | "invalid";
};

export function useLive() {
  const { apiUrl, expired } = useApi();
  const [feed, setFeed] = useState<Feed>({
    metrics: null,
    connection: "connecting",
  });
  useEffect(() => {
    let closed = false,
      attempt = 0;
    let ws: WebSocket;
    let timer: number;
    function connect() {
      if (closed) return;
      ws = new WebSocket(socketUrl(apiUrl("/ws")));
      const watchdog = () => {
        clearTimeout(timer);
        timer = window.setTimeout(() => {
          setFeed({ metrics: null, connection: "disconnected" });
          ws.close();
        }, 5000);
      };
      watchdog();
      ws.onmessage = ({ data }) => {
        if (closed) return;
        watchdog();
        attempt = 0;
        try {
          setFeed({
            metrics: metricsSchema.parse(JSON.parse(data)),
            connection: "connected",
          });
        } catch {
          setFeed({ metrics: null, connection: "invalid" });
        }
      };
      ws.onclose = (event) => {
        if (closed) return;
        if (event?.code === 1008) expired?.();
        clearTimeout(timer);
        setFeed({ metrics: null, connection: "disconnected" });
        timer = window.setTimeout(
          connect,
          Math.min(10000, 500 * 2 ** attempt++),
        );
      };
    }
    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      ws.close();
    };
  }, [apiUrl, expired]);
  return feed;
}
