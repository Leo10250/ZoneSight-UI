// The published site serves the detector locally. No CDN is contacted in browsers.
import { createHash } from "node:crypto";
import { readFile, writeFile, copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const source =
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite";
const expected =
  "4b59100025bea1235a84c1038879a6cccc9f6c49f5e41144e91e74d99e780993";
const cache = ".cache/efficientdet_lite0.tflite";
const output = "dist-pages/vision";
const pkg = "node_modules/@mediapipe/tasks-vision";

await mkdir(output, { recursive: true });
let model;
try {
  model = await readFile(cache);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  const response = await fetch(source, { signal: AbortSignal.timeout(90000) });
  if (!response.ok)
    throw Error("Could not download the detector (" + response.status + ")");
  model = new Uint8Array(await response.arrayBuffer());
}
if (createHash("sha256").update(model).digest("hex") !== expected)
  throw Error("Unexpected EfficientDet Lite0 checksum");
await mkdir(".cache", { recursive: true });
await writeFile(cache, model);
await writeFile(join(output, "model.tflite"), model);
for (const ext of ["js", "wasm"]) {
  const file = "vision_wasm_internal." + ext;
  await copyFile(join(pkg, "wasm", file), join(output, file));
}
for (const file of ["LICENSE", "NOTICE"])
  await copyFile(join(pkg, file), join(output, file + ".txt"));
await writeFile("dist-pages/.nojekyll", "");
