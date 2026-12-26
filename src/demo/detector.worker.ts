import { FilesetResolver, ObjectDetector } from "@mediapipe/tasks-vision";
import type { Person } from "./tracking";

let detector: ObjectDetector;
type Input = { base: string } | { frame: ImageBitmap; ts: number };
export type Result =
  | { type: "ready" }
  | { type: "failed" }
  | {
      type: "detected";
      people: Person[];
      ms: number;
      ts: number;
      width: number;
      height: number;
    };
function reply(data: Result) {
  self.postMessage(data);
}

self.onmessage = async ({ data }: MessageEvent<Input>) => {
  try {
    if ("base" in data) {
      const files = await FilesetResolver.forVisionTasks(data.base);
      detector = await ObjectDetector.createFromOptions(files, {
        baseOptions: {
          modelAssetPath: data.base + "/model.tflite",
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        categoryAllowlist: ["person"],
        scoreThreshold: 0.38,
        maxResults: 16,
      });
      reply({ type: "ready" });
      return;
    }
    const { frame, ts } = data;
    const start = performance.now();
    const { detections } = detector.detectForVideo(frame, ts);
    const people: Person[] = [];
    for (const detection of detections) {
      const box = detection.boundingBox;
      if (!box) continue;
      const { originX: x, originY: y, width: w, height: h } = box;
      people.push({
        xyxy: [x, y, x + w, y + h],
        conf: detection.categories[0].score,
      });
    }
    reply({
      type: "detected",
      people,
      ts,
      ms: performance.now() - start,
      width: frame.width,
      height: frame.height,
    });
  } catch {
    reply({ type: "failed" });
  } finally {
    if ("frame" in data) data.frame.close();
  }
};
