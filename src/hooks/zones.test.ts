import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useZones } from "./useZones";

const zone = {
  id: "first",
  kind: "area",
  capacity: null,
  color: "#6095d4",
  name: "Lobby",
  points: [
    [0, 0],
    [1, 0],
    [0, 1],
  ],
};
afterEach(cleanup);
it("refuses to save when the existing layout has not loaded", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ detail: "Error" }, { status: 500 }));
  vi.stubGlobal("fetch", fetch);
  const { result } = renderHook(() => useZones());
  await waitFor(() => expect(result.current.error).toBe("Error"));
  expect(result.current.loaded).toBe(false);
  expect(await result.current.save([])).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("retains the last saved version on errors and supplies its tag for retry", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json([zone], { headers: { ETag: '"a"' } }))
    .mockResolvedValueOnce(
      Response.json({ detail: "No space" }, { status: 503 }),
    )
    .mockResolvedValueOnce(Response.json([], { headers: { ETag: '"b"' } }));
  vi.stubGlobal("fetch", fetch);
  const { result } = renderHook(() => useZones());
  await waitFor(() => expect(result.current.loaded).toBe(true));
  await act(async () => {
    expect(await result.current.save([])).toBe(false);
  });
  expect(result.current.zones).toEqual([zone]);
  expect(result.current.error).toBe("No space");
  await act(async () => {
    expect(await result.current.save([])).toBe(true);
  });
  expect(result.current.zones).toEqual([]);
  expect(fetch.mock.calls[2][1].headers["If-Match"]).toBe('"a"');
});
