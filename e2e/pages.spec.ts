import { test, expect } from "@playwright/test";
import { preview, type PreviewServer } from "vite";

let web: PreviewServer;
test.beforeAll(async () => {
  web = await preview({
    mode: "pages",
    preview: { host: "127.0.0.1", port: 5518, strictPort: true },
  });
});
test.afterAll(async () => {
  await web?.close();
});

test("hosted sign-in sends no password and directs approval to the named API", async ({
  page,
  baseURL,
}) => {
  const headers = {
    "Access-Control-Allow-Origin": new URL(baseURL!).origin,
    "Access-Control-Allow-Credentials": "true",
  };
  await page.route("https://server.example.org/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/session")
      return route.fulfill({
        headers,
        json: { api_version: 1, authenticated: false, required: true },
      });
    if (path === "/api/session/pair")
      return route.fulfill({
        headers,
        json: { code: "1234ABCD", token: "x".repeat(40) },
      });
    return route.abort();
  });
  await page.goto("server.html");
  await page.getByLabel("API address").fill("https://server.example.org/api");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByText("Get pairing code").click();
  await expect(page.getByLabel("Pairing code")).toHaveText("1234-ABCD");
  await expect(page.locator("input[type=password]")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open server" })).toHaveAttribute(
    "href",
    "https://server.example.org/api/session/connect",
  );
  await page.getByText("Back to browser demo").click();
  await expect(page.getByText("Start camera")).toBeVisible();
});

test("the selected theme overrides the system across reloads and Pages views", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("./");
  const root = page.locator("html");
  await expect(root).toHaveCSS("background-color", "rgb(20, 22, 24)");
  await page.getByRole("button", { name: "Use light theme" }).click();
  await expect(root).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(root).toHaveCSS("color", "rgb(25, 27, 31)");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Use dark theme" }),
  ).toBeVisible();
  await expect(root).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.getByRole("link", { name: "Connect server", exact: true }).click();
  await expect(page.getByLabel("API address")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await page.getByRole("button", { name: "Use dark theme" }).click();
  await expect(root).toHaveCSS("background-color", "rgb(20, 22, 24)");
  await expect(root).toHaveCSS("color", "rgb(244, 245, 246)");
});

test("theme and camera controls work when storage is disabled", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    }),
  );
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("./");
  await page.getByRole("button", { name: "Use dark theme" }).click();
  await expect(
    page.getByRole("button", { name: "Use light theme" }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(20, 22, 24)",
  );
  await expect(page.getByText("Start camera")).toBeVisible();
});

for (const blocked of [true, false]) {
  test(
    blocked
      ? "pairing explains a blocked cookie"
      : "approved pairing opens cameras and signs out",
    async ({ page, baseURL }) => {
      const headers = {
        "Access-Control-Allow-Origin": new URL(baseURL!).origin,
        "Access-Control-Allow-Credentials": "true",
      };
      let approved = false;
      await page.route("https://server.example.org/**", (route) => {
        const req = route.request(),
          path = new URL(req.url()).pathname;
        if (path === "/session") {
          if (req.method() === "DELETE") approved = false;
          return route.fulfill({
            headers,
            json: {
              api_version: 1,
              required: true,
              authenticated: approved && !blocked,
            },
          });
        }
        if (path === "/session/pair")
          return route.fulfill({
            headers,
            json: { code: "1234ABCD", token: "x".repeat(40) },
          });
        if (path === "/session/claim") {
          approved = req.postDataJSON().token === "x".repeat(40);
          return route.fulfill({ headers, json: { authenticated: approved } });
        }
        if (path === "/cameras" && approved)
          return route.fulfill({
            headers,
            json: ["East", "West"].map((id) => ({
              id,
              name: id,
              status: "paused",
              ts: 0,
              fps: 0,
              inference_ms: 0,
              device: null,
              storage_ok: true,
              recording: false,
              occupancy: null,
              alerts: [],
            })),
          });
        return route.abort();
      });
      await page.goto("server.html");
      await page.getByLabel("API address").fill("https://server.example.org");
      await page.getByRole("button", { name: "Connect", exact: true }).click();
      await page.getByText("Get pairing code").click();
      if (blocked) {
        await expect(page.getByRole("alert")).toContainText(
          "blocked the session cookie",
          { timeout: 8000 },
        );
        await expect(page.getByText("Get pairing code")).toBeVisible();
      } else {
        await expect(
          page.getByRole("button", { name: "Resume camera · West" }),
        ).toBeVisible({ timeout: 8000 });
        await page.getByRole("button", { name: "Sign out" }).click();
        await expect(page.getByText("Start camera")).toBeVisible();
        expect(approved).toBe(false);
      }
    },
  );
}

test("the public demo runs locally, starts only on request and releases its only track", async ({
  page,
  baseURL,
}) => {
  const external: string[] = [];
  const requests: string[] = [];
  page.context().on("request", (r) => {
    if (/^(blob|data):/.test(r.url())) return;
    if (!r.url().startsWith(baseURL!) || r.method() !== "GET")
      external.push(r.url());
    requests.push(new URL(r.url()).pathname);
  });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("./");
  const video = page.locator("video");
  await expect(page.locator(".start-view")).toContainText(
    "EfficientDet Lite0 runs in your browser",
  );
  await expect(page.locator(".start-view")).toContainText(
    "server dashboard uses YOLO",
  );
  await expect(page.getByText("Start camera")).toBeVisible();
  expect(await video.evaluate((v) => v.srcObject)).toBeNull();
  expect(requests.some((p) => p.includes("/vision/"))).toBeFalsy();
  await page.getByText("Start camera").click();
  await expect(page.locator(".status.live")).toBeVisible({ timeout: 20000 });
  expect(requests).toContain("/ZoneSight-UI/vision/model.tflite");
  const track = await video.evaluateHandle(
    (v) => (v.srcObject as MediaStream).getVideoTracks()[0],
  );
  expect(
    await video.evaluate((v) =>
      (v.srcObject as MediaStream).getTracks().map((t) => t.kind),
    ),
  ).toEqual(["video"]);
  await page.getByRole("button", { name: "Edit zones" }).click();
  await page.getByLabel("Zone name").fill("Hall");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".zone-list")).toContainText("Hall");
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
  await page.getByRole("button", { name: "Stop" }).click();
  expect(await track.evaluate((t) => t.readyState)).toBe("ended");
  await page.getByText("Clear session").click();
  await expect(page.getByText("Last session")).not.toBeVisible();
  expect(external).toEqual([]);
});

test("permission denial and late grants are recoverable", async ({ page }) => {
  await page.addInitScript(() => {
    let calls = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      if (calls++ === 0) throw new DOMException("Denied", "NotAllowedError");
      const stream = document.createElement("canvas").captureStream(1);
      return new Promise<MediaStream>((resolve) => {
        window.addEventListener("grant", () => resolve(stream), { once: true });
        const track = stream.getVideoTracks()[0];
        const stop = track.stop.bind(track);
        track.stop = () => {
          stop();
          document.body.dataset.stopped = "yes";
        };
      });
    };
  });
  await page.goto("./");
  await page.getByText("Start camera").click();
  await expect(page.getByRole("alert")).toContainText("permission was denied");
  await page.getByText("Start camera").click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("grant")));
  await expect(page.locator("body")).toHaveAttribute("data-stopped", "yes");
});

test("the server connection is explicit and rejects insecure or credential-bearing addresses", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("link", { name: "Connect server", exact: true }).click();
  for (const url of [
    "http://invalid.example.org",
    "https://username:example@invalid.example.org",
    "rtsp://camera.example.org",
  ]) {
    await page.getByLabel("API address").fill(url);
    await page.getByRole("button", { name: "Connect", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("HTTPS");
  }
  await page.getByRole("link", { name: "Browser demo" }).click();
  await expect(page.getByText("Start camera")).toBeVisible();
});
