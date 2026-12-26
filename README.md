# ZoneSight UI

[**Try the UI in your browser**](https://leo10250.github.io/ZoneSight-UI/) · [ZoneSight API](https://github.com/Leo10250/ZoneSight-API)

ZoneSight measures occupancy, dwell time and traffic across camera feeds. Choose how you want to run it.

| | Browser demo | [Server dashboard](#run-the-dashboard) |
| --- | --- | --- |
| Setup | Open the link above. No installation or API needed. | Connect to a running ZoneSight API |
| Detection and tracking | EfficientDet Lite0 and simple overlap tracking on this device | YOLO and ByteTrack on your server |
| Video | Webcam or local file | USB cameras, RTSP, HTTP streams and local files |
| History | Current tab only | Saved reports, event history and optional recording |

The demo lets you try the interface. Its counts and tracking can differ from YOLO results.

## Try it in your browser

1. Choose **Start camera** and allow camera access, or choose **Open video** to try a file on your device. The first run loads the model and WebAssembly runtime from this site.
2. Move into the center zone. Watch the count, track ID and dwell time. Choose **Edit zones** to move the outline, set a capacity or add a counting line.
3. Choose **Stop** to release the camera. Review the latest activity and heatmap, then choose **Clear session** to remove the results.

The browser demo runs [EfficientDet Lite0 with MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/object_detector/web_js) in a worker. A short-lived overlap tracker estimates person IDs. It can lose track of people who move quickly or overlap. The tab keeps the last 300 events and a movement summary in memory. Changing feeds resets results. Layouts last until the page is reloaded.

Video frames stay on the device. Camera capture requests no audio and stops when the tab is hidden. The demo serves its own model, runtime and fonts. Its content security policy blocks off-site connections. Use a recent browser with WebAssembly, WebGL and OffscreenCanvas. Camera access requires [HTTPS or localhost and browser permission](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

## Connect a ZoneSight server

For RTSP, multiple cameras, persistent history or recordings, [set up the API](https://github.com/Leo10250/ZoneSight-API#access-and-https). It runs on hardware you control. Network camera credentials belong in the server configuration.

- Set an API password and enable HTTPS. Set `PAIRING_ORIGIN=https://leo10250.github.io` on the server only if you trust this origin. Restart the API.
- Open [Connect server](https://leo10250.github.io/ZoneSight-UI/server.html) and enter the full HTTPS API address, including any prefix such as `/api`. Select **Get pairing code**.
- Open your server, verify the hostname and approve the code there using the server password. Return to this tab. Only approve your own requests. The code expires after two minutes.
- Sign out on shared devices. If your browser blocks cross-site cookies or access to private addresses, use the UI on the same host as the API.

## Run the dashboard

Use Node.js 22.22.2 or newer in the 22.x line, or 24.15 or newer in the 24.x line, and the matching API version.

```sh
npm ci
npm run dev
```

Open [localhost on port 5173](http://localhost:5173). The default API address is `http://localhost:8000`. To change it, put the following in an untracked `.env.local` file, then restart Vite. All HTTP, video, recording and WebSocket requests share the same base.

```dotenv
VITE_API_BASE_URL=https://camera.example.org/api
VITE_MAX_ZONE_POINTS=20
```

A root-relative base such as `/api` also works behind a proxy. Add the UI origin to the API's `ALLOW_ORIGINS`. Values prefixed with `VITE_` are embedded in the build. Keep credentials out of them. For a combined, same-origin deployment, use [Docker Compose in the API repository](https://github.com/Leo10250/ZoneSight-API#run-both-services-with-docker).

### Monitor your feeds

| View | What you can do |
| --- | --- |
| Cameras | See snapshots every three seconds, compare occupancy, alerts, frame rate and detection latency. This view appears for multiple cameras. |
| Live | Open one stream, pause or resume it, monitor dwell time and edit zones. An interrupted feed shows unknown occupancy. |
| History | Filter events by date, area, line or event type. Removed zones remain available while their history is retained. |
| Analytics | Compare hourly or daily traffic over 1, 7 or 30 days. Inspect sampled peaks, completed visits and movement patterns. Export CSV with UTC intervals. |
| Recordings | Start a clip from Live. Replay, seek, download or delete it from the server. |

**Edit zones** freezes a frame for drawing. Click or tap to add points. Drag a handle, move it with the arrow keys or enter exact percentages. Use Undo and Redo, or Ctrl/Command+Z and Ctrl/Command+Shift+Z. The line arrow marks the direction counted as **in**. A failed save keeps your draft available. If another operator saved first, review your changes before discarding and reloading.

## Build and test

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run build:pages
npm run test:pages
npm run preview:pages
```

The server dashboard builds to `dist/`. The separate GitHub Pages build uses `/ZoneSight-UI/` and writes to `dist-pages/`. Its [asset script](scripts/prepare-vision.mjs) fetches the versioned Google model, checks its SHA-256 and copies the installed MediaPipe runtime, license and notices. The model is cached in the ignored `.cache/` directory. Open the preview under `/ZoneSight-UI/`.

The [workflow](.github/workflows/checks.yml) tests both builds, including the demo with a simulated webcam, and checks the Docker image. A successful push or merge to `main` deploys the Pages build. Pull requests only run checks. Choose **GitHub Actions** as the Pages source if setting up a new repository. Adjust the base path for a different repository name.

### Compatibility with the API

The dashboard checks `api_version` in `GET /session` before sign-in and expects version 1. It validates live packets and HTTP responses as they arrive. Add fields compatibly and coordinate a new protocol version for breaking changes. A browser tab can keep an older build until it is reloaded.

Both repositories run a [joint browser test](e2e/contract.spec.ts). It starts a real FastAPI server on loopback with a synthetic camera, signs in, reads live video and WebSocket counts, saves a zone and opens history and analytics. Changes are tested against the other repository's `main`. While that branch still points to its last pre-v1 commit, CI uses the paired v1 change. A failed joint test blocks Pages publication. API pushes run checks only. Operators choose when to update their own servers.

To run this check locally, clone the API alongside this checkout as `../ZoneSight-API`, activate a Python 3.11 environment and install Chromium as above. Run these commands from the UI directory.

```sh
python -m pip install -r ../ZoneSight-API/requirements-test.txt
npm run test:contract
```

## Interface design

The live picture gets the most space. Controls sit outside the image and editing opens on demand. Design references included [Frigate's live view](https://docs.frigate.video/usage/live/), [Linear's interface redesign](https://linear.app/now/how-we-redesigned-the-linear-ui) and [Nielsen Norman Group's progressive disclosure guidance](https://www.nngroup.com/articles/progressive-disclosure/). The editor provides alternatives to dragging following [WCAG 2.2 guidance](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/).

The browser demo includes [Google MediaPipe and EfficientDet](https://www.kaggle.com/models/tensorflow/efficientdet), [Inter](https://rsms.me/inter/) and [Lucide](https://lucide.dev/). Runtime [license](https://leo10250.github.io/ZoneSight-UI/vision/LICENSE.txt) and [notices](https://leo10250.github.io/ZoneSight-UI/vision/NOTICE.txt) are published with the site.
