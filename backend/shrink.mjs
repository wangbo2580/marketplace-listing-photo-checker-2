// Shrink a large upload before it reaches the vision model.
//
// Real phone photos arrive at 6 MB and 4000 × 3000 px — more than the model
// call accepts (QA measured it: a 6.2 MB photo failed the whole check with a
// 503 at ~8.7 s while a 640 KB sample went through in ~7 s). The browser's own
// downscale usually sends a ~500 KB JPEG already, but that pipeline can stall
// in a fresh or headless browser and fall back to the original file, so the
// Worker shrinks here too. jpeg-js is a pure-JS codec, so the worker bundle
// carries no WebAssembly and stays a single plain script.
//
// - "refuse" (shrinkDecision): too big to decode inside a Worker — the handler
//   answers 400 and never throws;
// - null (shrinkForModel): undecodable bytes — the original goes on to the
//   model, where the handler's honest error state still applies.

import jpeg from "jpeg-js";
import { imageDimensions, jpegOrientation, orientPixels } from "./exif.mjs";

const TARGET_PX = 1600; // the longest side the browser's own downscale targets too
const TRIGGER_BYTES = 900_000; // the model reads anything below this as-is
const JPEG_QUALITY = 82;
const MAX_SIDE = 5000; // the honest refusal the handler announces
const MAX_PIXELS = 16_000_000; // decoded RGBA + component frames stay inside a Worker's 128 MB
const NON_JPEG_PASS_BYTES = 4_000_000; // a PNG/WEBP under this goes to the model as-is

/** "pass_through" | "shrink" | "refuse" — decided from the bytes alone. */
export function shrinkDecision(bytes, type) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8.byteLength <= TRIGGER_BYTES) return "pass_through";
  const dims = imageDimensions(u8);
  if (dims && (Math.max(dims.width, dims.height) > MAX_SIDE || dims.width * dims.height > MAX_PIXELS)) {
    return "refuse";
  }
  if (type === "image/jpeg") return "shrink";
  // Formats this Worker cannot re-encode: pass small ones through, refuse the
  // ones big enough to repeat the model failure — a JSON refusal, never a
  // throw.
  return u8.byteLength <= NON_JPEG_PASS_BYTES ? "pass_through" : "refuse";
}

/** The bytes for the model: a JPEG re-encoded at TARGET_PX on the long side
 * (and rotated upright per its EXIF orientation), or null when the decision
 * was not "shrink" or the decode failed — the original then goes on to the
 * model unchanged, where the unjudged error state still applies. */
export function shrinkForModel(bytes, type) {
  if (shrinkDecision(bytes, type) !== "shrink") return null;
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  try {
    const photo = jpeg.decode(u8, { useTArray: true, formatAsRGBA: true });
    let data = photo.data;
    let w = photo.width;
    let h = photo.height;
    if (!data || !w || !h) return null;
    const scale = Math.min(1, TARGET_PX / Math.max(w, h));
    if (scale < 1) {
      const nw = Math.max(1, Math.round(w * scale));
      const nh = Math.max(1, Math.round(h * scale));
      data = boxResize(data, w, h, nw, nh);
      w = nw;
      h = nh;
    }
    const rotated = orientPixels(data, w, h, jpegOrientation(u8));
    if (rotated) {
      data = rotated.pixels;
      w = rotated.width;
      h = rotated.height;
    }
    const out = jpeg.encode({ data, width: w, height: h }, JPEG_QUALITY);
    if (!out || !out.data || out.data.byteLength === 0) return null;
    // A re-encode that grew the file is not a shrink: send the original.
    if (scale === 1 && out.data.byteLength >= u8.byteLength) return null;
    return { bytes: out.data, type: "image/jpeg" };
  } catch {
    return null;
  }
}

/** Whole-pixel area average — the classic box filter. One pass, no allocation
 * beyond the output frame, so a 4000 × 3000 frame shrinks in a few hundred
 * milliseconds of CPU and one extra 7 MB buffer. */
function boxResize(src, w, h, nw, nh) {
  const out = new Uint8Array(nw * nh * 4);
  const xs = new Int32Array(nw + 1);
  const ys = new Int32Array(nh + 1);
  for (let i = 0; i <= nw; i++) xs[i] = Math.min(w, Math.round((i * w) / nw));
  for (let j = 0; j <= nh; j++) ys[j] = Math.min(h, Math.round((j * h) / nh));
  for (let y = 0; y < nh; y++) {
    const y0 = ys[y];
    const y1 = Math.max(y0 + 1, ys[y + 1]);
    for (let x = 0; x < nw; x++) {
      const x0 = xs[x];
      const x1 = Math.max(x0 + 1, xs[x + 1]);
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let sy = y0; sy < y1; sy++) {
        let si = (sy * w + x0) * 4;
        for (let sx = x0; sx < x1; sx++) {
          r += src[si];
          g += src[si + 1];
          b += src[si + 2];
          a += src[si + 3];
          si += 4;
          n++;
        }
      }
      const di = (y * nw + x) * 4;
      out[di] = r / n;
      out[di + 1] = g / n;
      out[di + 2] = b / n;
      out[di + 3] = a / n;
    }
  }
  return out;
}
