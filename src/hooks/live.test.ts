import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { apiUrl, socketUrl } from "../api";
import fixture from "../fixtures/metrics.json";
import { useLive } from "./useLive";

const sockets: Socket[] = [];
class Socket {
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  constructor() {
    sockets.push(this);
  }
  send(value: unknown) {
    this.onmessage?.({ data: JSON.stringify(value) });
  }
  close() {
    this.onclose?.();
  }
}
beforeEach(() => {
  vi.useFakeTimers();
  sockets.length = 0;
  vi.stubGlobal("WebSocket", Socket);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it("shares the configured base path and location across transports", () => {
  expect(apiUrl("/video", "http://10.0.0.1:8000/").href).toBe(
    "http://10.0.0.1:8000/video",
  );
  expect(socketUrl(apiUrl("/ws", "https://example.org/backend/")).href).toBe(
    "wss://example.org/backend/ws",
  );
});
it("validates the API fixture, handles invalid packets and recovers", () => {
  const { result } = renderHook(() => useLive());
  act(() => sockets[0].send(fixture));
  expect(result.current.metrics).toEqual(fixture);
  act(() => sockets[0].send({ ...fixture, counts: undefined }));
  expect(result.current.connection).toBe("invalid");
  expect(result.current.metrics).toBeNull();
  act(() => sockets[0].send(fixture));
  expect(result.current.metrics?.counts.person).toBe(1);
});
it("drops frozen data and reconnects after a silent connection", () => {
  const { result, unmount } = renderHook(() => useLive());
  act(() => sockets[0].send(fixture));
  act(() => vi.advanceTimersByTime(5600));
  expect(result.current.metrics).toBeNull();
  expect(sockets).toHaveLength(2);
  act(() => sockets[1].send(fixture));
  expect(result.current.connection).toBe("connected");
  unmount();
  act(() => vi.advanceTimersByTime(15000));
  expect(sockets).toHaveLength(2);
});
