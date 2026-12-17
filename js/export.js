// MP4 EXPORT
// ==========
// Two ways to turn frames into an MP4, tried in this order:
//   1. WebCodecs: the H.264 encoder built into Chrome/Edge. Fast, no download.
//   2. ffmpeg.wasm: backup for browsers without WebCodecs. Downloads ~30 MB
//      the first time and is much slower.
// Both produce H.264 MP4 with yuv420p, which CapCut imports fine.
//
// exportMp4() takes a drawFrame(i) function that paints frame i onto `canvas`.

import { Muxer, ArrayBufferTarget } from "../vendor/mp4-muxer.mjs";

// H.264 profiles to try, best first. 1024x1024 at up to 60 fps fits level 4.0 (…28);
// some browsers (Safari) only accept a higher level string (…33 = 5.1), so those are tried too.
const AVC_CODECS = ["avc1.640028", "avc1.4D0028", "avc1.42E028", "avc1.640033", "avc1.4D0033", "avc1.42E033"];
const BITRATE = 12_000_000; // high bitrate: keeps the edges between icon and key colour sharp

// Browsers differ in which options they accept, so each codec is tried with
// the full settings first and then with fewer options (defaults are fine).
function configVariants(codec, width, height, fps) {
  return [
    { codec, width, height, bitrate: BITRATE, framerate: fps, avc: { format: "avc" } },
    { codec, width, height, bitrate: BITRATE, framerate: fps },
    { codec, width, height, bitrate: BITRATE },
    { codec, width, height },
  ];
}

async function pickWebCodecsConfig(width, height, fps) {
  if (!("VideoEncoder" in window) || !("VideoFrame" in window)) return null;
  for (const codec of AVC_CODECS) {
    for (const config of configVariants(codec, width, height, fps)) {
      try {
        const { supported } = await VideoEncoder.isConfigSupported(config);
        if (supported) return config;
      } catch {
        /* try the next one */
      }
    }
  }
  return null;
}

// true if this browser can use the fast encoder. The app warns editors when it can't.
export async function hasFastEncoder(fps = 30) {
  return Boolean(await pickWebCodecsConfig(1024, 1024, fps));
}

// Standard video colour: BT.709, limited ("TV") range, 4:2:0. This is what CapCut and
// every editor expects. We convert the canvas pixels ourselves so the browser cannot
// pick something unusual (Chrome would otherwise write full-range sRGB-tagged video).
const COLOR_SPACE = { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false };

function canvasToI420(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const rgba = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 1.5);
  const cbOff = w * h;
  const crOff = cbOff + (w / 2) * (h / 2);
  // Luma for every pixel.
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    out[i] = 16 + (46.559 * rgba[p] + 156.629 * rgba[p + 1] + 15.812 * rgba[p + 2]) / 255;
  }
  // Colour (Cb, Cr) for every 2x2 block, from the average of its 4 pixels.
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      let r = 0, g = 0, b = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const p = ((y + dy) * w + (x + dx)) * 4;
        r += rgba[p];
        g += rgba[p + 1];
        b += rgba[p + 2];
      }
      r /= 1020; g /= 1020; b /= 1020; // average, scaled to 0..1
      const c = (y / 2) * (w / 2) + x / 2;
      out[cbOff + c] = 128 - 25.664 * r - 86.336 * g + 112 * b;
      out[crOff + c] = 128 + 112 * r - 101.73 * g - 10.27 * b;
    }
  }
  return out;
}

async function exportWithWebCodecs(config, { canvas, frames, fps, drawFrame, onProgress }) {
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width: canvas.width, height: canvas.height, frameRate: fps },
    fastStart: "in-memory",
  });
  let encodeError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => (encodeError = e),
  });
  encoder.configure(config);

  const frameMicros = 1_000_000 / fps;
  for (let i = 0; i < frames; i++) {
    await drawFrame(i);
    const frame = new VideoFrame(canvasToI420(canvas), {
      format: "I420",
      codedWidth: canvas.width,
      codedHeight: canvas.height,
      timestamp: Math.round(i * frameMicros),
      duration: Math.round(frameMicros),
      colorSpace: COLOR_SPACE,
    });
    encoder.encode(frame, { keyFrame: i % fps === 0 });
    frame.close();
    if (encodeError) throw encodeError;
    onProgress(i + 1, frames);
  }
  await encoder.flush();
  if (encodeError) throw encodeError;
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: "video/mp4" });
}

// ffmpeg.wasm backup. Loaded only when needed.
const FFMPEG_CORE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";
let ffmpegInstance = null;

async function exportWithFfmpeg({ canvas, frames, fps, drawFrame, onProgress, onStatus }) {
  const { FFmpeg } = await import("../vendor/ffmpeg/index.js");
  const { toBlobURL } = await import("../vendor/ffmpeg-util/index.js");
  if (!ffmpegInstance) {
    onStatus("Download encoder cadangan (~30 MB, cuma sekali)…");
    const ff = new FFmpeg();
    await ff.load({
      coreURL: await toBlobURL(`${FFMPEG_CORE}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${FFMPEG_CORE}/ffmpeg-core.wasm`, "application/wasm"),
    });
    ffmpegInstance = ff;
  }
  const ff = ffmpegInstance;

  for (let i = 0; i < frames; i++) {
    await drawFrame(i);
    const png = await new Promise((res) => canvas.toBlob(res, "image/png"));
    await ff.writeFile(`f${String(i).padStart(4, "0")}.png`, new Uint8Array(await png.arrayBuffer()));
    onProgress(i + 1, frames * 2); // first half of the bar: frames
  }
  onStatus("Encoding MP4…");
  ff.on("progress", ({ progress }) => onProgress(frames + Math.round(progress * frames), frames * 2));
  await ff.exec([
    "-framerate", String(fps), "-i", "f%04d.png",
    "-vf", "scale=out_color_matrix=bt709:out_range=tv",
    "-c:v", "libx264", "-pix_fmt", "yuv420p",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-crf", "14", "-preset", "ultrafast",
    "-movflags", "+faststart", "out.mp4",
  ]);
  const data = await ff.readFile("out.mp4");
  for (let i = 0; i < frames; i++) await ff.deleteFile(`f${String(i).padStart(4, "0")}.png`);
  await ff.deleteFile("out.mp4");
  return new Blob([data.buffer], { type: "video/mp4" });
}

// Main entry. Returns { blob, method, seconds }.
export async function exportMp4(opts) {
  const started = performance.now();
  // opts.forceFfmpeg lets you test the backup path (add ?encoder=ffmpeg to the URL).
  const config = opts.forceFfmpeg ? null : await pickWebCodecsConfig(opts.canvas.width, opts.canvas.height, opts.fps);
  let blob;
  let method;
  if (config) {
    opts.onStatus("Render…");
    try {
      blob = await exportWithWebCodecs(config, opts);
      method = "WebCodecs";
    } catch (err) {
      // The browser said yes but failed while encoding (seen on some Safari versions). Use the backup.
      console.warn("WebCodecs failed, using ffmpeg.wasm", err);
    }
  }
  if (!blob) {
    blob = await exportWithFfmpeg(opts);
    method = "ffmpeg.wasm";
  }
  return { blob, method, seconds: (performance.now() - started) / 1000 };
}
