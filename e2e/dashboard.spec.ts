import { test, expect, type Page } from "@playwright/test";
import { join } from "node:path";
import { readdirSync } from "node:fs";
import fixture from "../src/fixtures/metrics.json" with { type: "json" };

const zones = [
  {
    id: "lobby",
    name: "Lobby",
    color: "#6095d4",
    points: [
      [0.1, 0.2],
      [0.6, 0.2],
      [0.6, 0.8],
      [0.1, 0.8],
    ],
  },
];
const origin = "http://127.0.0.1:5517";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Credentials": "true",
  "Access-Control-Expose-Headers": "etag",
  ETag: '"v1"',
};
const frame =
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#292c30"/></svg>';

async function serve(page: Page) {
  const errors: string[] = [];
  // Exercise the built application without a camera or a server listening on the network.
  const assets = readdirSync("dist/assets");
  await page.route(origin + "/**", (route) => {
    const name = new URL(route.request().url()).pathname;
    if (name === "/") return route.fulfill({ path: "dist/index.html" });
    if (name === "/mark.svg" || assets.some((a) => name === "/assets/" + a))
      return route.fulfill({ path: join("dist", name) });
    return route.abort();
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}
async function intercept(page: Page) {
  const errors = await serve(page);
  let recording = false;
  const recordingActions: string[] = [];
  await page.route("http://localhost:8000/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/session")
      return route.fulfill({
        headers,
        json: { api_version: 1, authenticated: true, required: false },
      });
    if (path === "/cameras")
      return route.fulfill({
        headers,
        json: [
          {
            ...fixture,
            id: fixture.camera_id,
            name: "Camera 1",
            device: "cpu",
            recording,
            occupancy: 1,
            alerts: [],
          },
        ],
      });
    if (path === "/recordings/start" || path === "/recordings/stop") {
      expect(route.request().method()).toBe("POST");
      recordingActions.push(path);
      recording = path === "/recordings/start";
      return route.fulfill({
        headers,
        json: { started: recording ? fixture.ts : null },
      });
    }
    if (path === "/zones") return route.fulfill({ headers, json: zones });
    if (path === "/events")
      return route.fulfill({ headers, json: fixture.recent_events });
    if (path === "/events/zones")
      return route.fulfill({ headers, json: { old: "Old lobby" } });
    if (path === "/video" || path === "/frame")
      return route.fulfill({
        headers,
        contentType: "image/svg+xml",
        body: frame,
      });
    return route.abort();
  });
  let publish: (v: unknown) => void = () => {};
  let disconnect: () => Promise<void>;
  let offline = false;
  await page.routeWebSocket("ws://localhost:8000/**", (ws) => {
    if (offline) return ws.close();
    disconnect = () => {
      offline = true;
      return ws.close();
    };
    publish = (v) => ws.send(JSON.stringify(v));
    publish(fixture);
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Edit zones" })).toBeEnabled();
  return {
    send: (v: unknown) => publish(v),
    disconnect: () => disconnect(),
    recordingActions,
    errors,
  };
}

for (const version of [undefined, 2]) {
  test(
    "stops before sign-in for API version " + (version ?? "missing"),
    async ({ page }) => {
      const errors = await serve(page);
      const requests: string[] = [];
      await page.route("http://localhost:8000/**", (route) => {
        requests.push(new URL(route.request().url()).pathname);
        return route.fulfill({
          headers,
          json: { api_version: version, authenticated: true, required: true },
        });
      });
      await page.goto("/");
      await expect(page.getByRole("alert")).toContainText(
        "needs ZoneSight API v1",
      );
      await expect(page.getByLabel("Server password")).toHaveCount(0);
      expect(requests.every((path) => path === "/session")).toBe(true);
      expect(errors).toEqual([]);
    },
  );
}

test("sign-in, camera switching and sign-out scope every resource", async ({
  page,
}) => {
  const errors = await serve(page);
  let signed = false;
  const requests: string[] = [];
  await page.route("http://localhost:8000/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    requests.push(url.pathname + url.search);
    if (url.pathname === "/session") {
      if (request.method() === "POST")
        signed = request.postDataJSON().password === "test-only";
      if (request.method() === "DELETE") signed = false;
      return route.fulfill({
        headers,
        json: { api_version: 1, authenticated: signed, required: true },
      });
    }
    if (!signed) return route.fulfill({ status: 401, headers });
    if (url.pathname === "/cameras")
      return route.fulfill({
        headers,
        json: ["Hall", "Door"].map((id) => ({
          ...fixture,
          id,
          name: id,
          device: "0",
          recording: false,
          occupancy: 1,
          alerts: [],
        })),
      });
    if (url.pathname === "/zones")
      return route.fulfill({
        headers,
        json: [{ ...zones[0], name: url.searchParams.get("camera") + " area" }],
      });
    if (["/video", "/frame"].includes(url.pathname))
      return route.fulfill({
        headers,
        body: frame,
        contentType: "image/svg+xml",
      });
    if (url.pathname === "/recordings")
      return route.fulfill({ headers, json: [] });
    return route.abort();
  });
  await page.routeWebSocket("ws://localhost:8000/**", (ws) => {
    const id = new URL(ws.url()).searchParams.get("camera");
    requests.push("socket:" + id);
    ws.send(JSON.stringify({ ...fixture, camera_id: id }));
  });
  await page.goto("/");
  await page.getByLabel("Server password").fill("test-only");
  expect(requests.every((path) => path === "/session")).toBe(true);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: "Open Door" }).click();
  await expect(page.locator(".zone-list")).toContainText("Door area");
  await expect(page.getByAltText("Live camera")).toHaveAttribute(
    "src",
    /video\?camera=Door$/,
  );
  await page.getByRole("combobox", { name: "Camera" }).selectOption("Hall");
  await expect(page.locator(".zone-list")).toContainText("Hall area");
  await expect(page.getByAltText("Live camera")).toHaveAttribute(
    "src",
    /video\?camera=Hall$/,
  );
  await page.getByRole("link", { name: "Recordings" }).click();
  await expect(page.getByText(/No saved clips/)).toBeVisible();
  expect(requests).toEqual(
    expect.arrayContaining([
      "socket:Hall",
      "socket:Door",
      "/recordings?camera=Hall",
    ]),
  );
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Server password")).toBeVisible();
  expect(signed).toBe(false);
  expect(errors).toEqual([]);
});

test("session expiry stops the live feed and preserves an unsaved draft across sign-in", async ({
  page,
}) => {
  const errors = await serve(page);
  let saves = 0,
    connections = 0,
    signed = true;
  const cam = {
    ...fixture,
    id: "cam-1",
    name: "Private camera",
    device: "cpu",
    occupancy: 1,
    alerts: [],
    recording: false,
  };
  await page.route("http://localhost:8000/**", (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path === "/session") {
      if (req.method() === "POST") signed = true;
      return route.fulfill({
        headers,
        json: { api_version: 1, required: true, authenticated: signed },
      });
    }
    if (path === "/zones" && req.method() === "PUT" && ++saves === 1)
      signed = false;
    if (!signed)
      return route.fulfill({
        headers,
        status: 401,
        json: { detail: "Session expired" },
      });
    if (path === "/cameras") return route.fulfill({ headers, json: [cam] });
    if (path === "/zones")
      return route.fulfill({
        headers,
        json: req.method() === "PUT" ? req.postDataJSON() : zones,
      });
    if (path === "/video" || path === "/frame")
      return route.fulfill({
        headers,
        contentType: "image/svg+xml",
        body: frame,
      });
    return route.abort();
  });
  await page.routeWebSocket("ws://localhost:8000/**", (ws) => {
    connections++;
    ws.send(JSON.stringify(fixture));
  });
  await page.goto("/");
  await page.getByText("Edit zones").click();
  await page.getByLabel("Zone name").fill("New name");
  await page.getByText("Save changes").click();
  await expect(page.getByLabel("Server password")).toBeVisible();
  await expect(page.locator(".video,.editor,nav")).toHaveCount(0);
  await expect(page.getByText("Private camera")).toHaveCount(0);
  await page.getByLabel("Server password").fill("example");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByLabel("Zone name")).toHaveValue("New name");
  await page.getByText("Save changes").click();
  await expect(page.locator(".zone-list")).toContainText("New name");
  expect(connections).toBe(2);
  expect(errors).toEqual([]);
});

test("shows live counts, unknown on a frozen feed and real event times", async ({
  page,
}) => {
  const { send, errors } = await intercept(page);
  await expect(page.locator(".stat")).toHaveText("1");
  await expect(page.locator(".events time")).not.toHaveText(/Invalid/);
  send({
    ...fixture,
    status: "stale",
    occupancy: null,
    counts: {},
    detections: [],
  });
  await expect(page.locator(".stat")).toHaveText("—");
  await expect(page.getByAltText("Live camera")).toHaveCount(0);
  await page.getByRole("link", { name: "View history" }).click();
  await expect(page.locator(".events tbody")).toContainText("Lobby");
  expect(errors).toEqual([]);
});

test("stops an active recording over HTTP after the live socket disconnects", async ({
  page,
}) => {
  const { send, disconnect, recordingActions, errors } = await intercept(page);
  const record = page.getByRole("button", { name: "Record", exact: true });
  const stop = page.getByRole("button", { name: "Stop recording" });
  const pause = page.getByRole("button", { name: /Pause camera/ });
  await record.click();
  await expect.poll(() => recordingActions.length).toBe(1);
  send({ ...fixture, recording_since: fixture.ts });
  await expect(stop).toBeEnabled();
  await expect(pause).toBeDisabled();
  await disconnect();
  await expect(page.locator(".status")).toHaveText("Disconnected");
  await expect(stop).toBeEnabled();
  await stop.click();
  await expect(record).toBeDisabled();
  await expect(pause).toBeEnabled();
  expect(recordingActions).toEqual(["/recordings/start", "/recordings/stop"]);
  expect(errors).toEqual([]);
});

test("edit, undo, retry a failed save without losing edits", async ({
  page,
}) => {
  const { errors } = await intercept(page);
  let writes = 0;
  await page.route("**/zones", async (route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    writes++;
    expect(route.request().headers()["if-match"]).toBe('"v1"');
    const data = route.request().postDataJSON();
    expect(data[0].name).toBe("Entrance");
    expect(data[0].points[0][0]).toBeCloseTo(0.105, 3);
    if (writes === 1)
      return route.fulfill({
        headers,
        status: 503,
        json: { detail: "Busy disk" },
      });
    return route.fulfill({ headers, json: data });
  });
  await page.getByRole("button", { name: "Edit zones" }).click();
  const editor = page.getByRole("dialog");
  await editor.getByLabel("Zone name").fill("Entrance");
  await editor
    .getByRole("button", { name: "Point 1", exact: true })
    .press("ArrowRight");
  await editor.getByRole("button", { name: "Delete zone" }).click();
  await editor.getByRole("button", { name: "Undo" }).click();
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(editor.getByRole("alert")).toContainText("Busy disk");
  await expect(editor.getByLabel("Zone name")).toHaveValue("Entrance");
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(editor).not.toBeVisible();
  await expect(page.locator(".zone-list")).toContainText("Entrance");
  expect(errors).toEqual([]);
});

test("a stalled zone save releases the editor and keeps the draft and version", async ({
  page,
}) => {
  const { errors } = await intercept(page);
  let writes = 0;
  await page.route("**/zones", (route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    expect(route.request().headers()["if-match"]).toBe('"v1"');
    // Keep the first request open until the browser aborts it.
    if (++writes === 1) return;
    return route.fulfill({ headers, json: route.request().postDataJSON() });
  });
  await page.getByRole("button", { name: "Edit zones" }).click();
  const editor = page.getByRole("dialog");
  const save = editor.getByRole("button", { name: "Save changes" });
  await editor.getByLabel("Zone name").fill("Doorway");
  await save.click();
  await expect(editor.getByRole("alert")).toContainText("confirm the save", {
    timeout: 15000,
  });
  await expect(editor.getByRole("button", { name: "Cancel" })).toBeEnabled();
  await expect(editor.getByLabel("Zone name")).toHaveValue("Doorway");
  await save.click();
  await expect(page.locator(".zone-list")).toContainText("Doorway");
  expect(writes).toBe(2);
  expect(errors).toEqual([]);
});

test("normalized drawing on a small screen and discard confirmation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const { errors } = await intercept(page);
  await page.getByRole("button", { name: "Edit zones" }).click();
  const editor = page.getByRole("dialog");
  await editor.getByRole("button", { name: "Add zone" }).click();
  const area = editor.locator(".drawing");
  const box = await area.boundingBox();
  if (!box) throw Error("No drawing canvas");
  for (const [x, y] of [
    [0.1, 0.2],
    [0.9, 0.2],
    [0.5, 0.8],
  ]) {
    await area.click({ position: { x: box.width * x, y: box.height * y } });
  }
  await expect(
    editor.getByRole("button", { name: "Save changes" }),
  ).toBeEnabled();
  const last = editor.getByRole("button", { name: "Point 3", exact: true });
  const lastBox = await last.boundingBox();
  expect(
    Math.abs(lastBox!.x + lastBox!.width / 2 - box.x - box.width * 0.5),
  ).toBeLessThan(2);
  expect(await editor.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await editor.getByRole("button", { name: "Cancel" }).click();
  await editor.getByRole("button", { name: "Discard changes" }).click();
  expect(
    await page.evaluate(() => document.body.scrollWidth <= window.innerWidth),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("browser Back protects a dirty layout", async ({ page }) => {
  await intercept(page);
  await page.getByRole("link", { name: "History", exact: true }).click();
  await expect(page.getByText("Old lobby (removed)")).toHaveCount(1);
  await page.getByRole("link", { name: "Live", exact: true }).click();
  await page.getByRole("button", { name: "Edit zones" }).click();
  await page.getByLabel("Zone name").fill("Unsaved");
  await page.goBack();
  await page.getByText("Keep editing").click();
  await expect(page.getByLabel("Zone name")).toHaveValue("Unsaved");
});

test("new server layouts refresh without overwriting an active draft", async ({
  page,
}) => {
  const { send } = await intercept(page);
  const edited = [{ ...zones[0], name: "Changed elsewhere" }];
  await page.route("**/zones", (route) =>
    route.request().method() === "PUT"
      ? route.fulfill({
          headers,
          status: 412,
          json: { detail: "Newer layout" },
        })
      : route.fulfill({ headers: { ...headers, ETag: '"v2"' }, json: edited }),
  );
  await page.getByRole("button", { name: "Edit zones" }).click();
  await page.getByLabel("Zone name").fill("Unsaved");
  send({ ...fixture, layout_version: '"v2"' });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert")).toHaveText("Newer layout");
  await expect(page.getByLabel("Zone name")).toHaveValue("Unsaved");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByText("Discard changes").click();
  await expect(page.locator(".zone-list")).toContainText("Changed elsewhere");
  await page.route("**/zones", (route) =>
    route.fulfill({ headers: { ...headers, ETag: '"v3"' }, json: zones }),
  );
  send({ ...fixture, layout_version: '"v3"' });
  await expect(page.locator(".zone-list")).toContainText("Lobby");
});

test("shows analytics and exports the selected period", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  const { errors } = await intercept(page);
  const total = {
    ts: fixture.ts,
    entries: 5,
    exits: 4,
    lost: 1,
    peak: 2,
    completed: 4,
    mean_dwell: 6.5,
    samples: 18,
    alerts: 0,
    cross_in: 4,
    cross_out: 3,
  };
  await page.route("**/analytics?*", (r) =>
    r.fulfill({
      headers,
      json: {
        series: [total],
        end: total.ts + 3600,
        total,
        heatmap: { width: 32, height: 18, cells: [[16, 9, 2]] },
      },
    }),
  );
  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(page.locator(".summary")).toContainText("6.5s");
  const bar = page.locator(".bar-wrap .bar");
  await expect(bar).toHaveCSS("background-color", "rgb(55, 107, 170)");
  await page.getByRole("button", { name: "Use dark theme" }).click();
  await expect(bar).toHaveCSS("background-color", "rgb(133, 180, 239)");
  await expect(page.locator("html")).toHaveCSS("color", "rgb(244, 245, 246)");
  await page
    .getByRole("combobox", { name: "Chart measure" })
    .selectOption("cross_in");
  await expect(page.locator(".plot .max")).toHaveText("4");
  const download = page.waitForEvent("download");
  await page.getByText("Export CSV").click();
  expect((await download).suggestedFilename()).toMatch(/-1d\.csv$/);
  await page
    .getByRole("combobox", { name: "Zone or line" })
    .selectOption("lobby");
  const measure = page.getByRole("combobox", { name: "Chart measure" });
  await expect(measure).toHaveValue("entries");
  await expect(measure.locator("option[value^='cross']")).toHaveCount(0);
  await expect(
    page.getByRole("columnheader", { name: "In", exact: true }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("adds a directional line, reverses it and saves a capacity", async ({
  page,
}) => {
  const { errors } = await intercept(page);
  let result: unknown;
  await page.route("**/zones", (r) => {
    if (r.request().method() !== "PUT") return r.fallback();
    result = r.request().postDataJSON();
    return r.fulfill({ headers, json: result });
  });
  await page.getByText("Edit zones").click();
  await page.getByLabel("Capacity limit").fill("12");
  await page.getByText("Add line").click();
  const canvas = page.locator(".drawing");
  const box = (await canvas.boundingBox())!;
  for (const x of [0.2, 0.8])
    await canvas.click({ position: { x: box.width * x, y: box.height / 2 } });
  await page.getByText("Reverse").click();
  await page.getByText("Save changes").click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  expect(result).toMatchObject([
    { capacity: 12 },
    {
      kind: "line",
      points: [
        [expect.closeTo(0.8, 2), expect.any(Number)],
        [expect.closeTo(0.2, 2), expect.any(Number)],
      ],
    },
  ]);
  expect(errors).toEqual([]);
});
