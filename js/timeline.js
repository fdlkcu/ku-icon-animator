// TIMELINE ENGINE
// ===============
// Given a preset and a time in seconds, returns the icon's pose at that moment:
//   { scale, x, y, rotate, draw }
// The preview and the export both ask this function for frame N at time N / fps,
// so what editors see is exactly what they download.

// Easing curves: t goes 0..1, returns 0..1 (outBack overshoots a bit above 1).
export const EASINGS = {
  linear: (t) => t,
  inSine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  outSine: (t) => Math.sin((t * Math.PI) / 2),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

// Resting pose: what a property is when the preset does not animate it.
const REST = { scale: 1, x: 0, y: 0, rotate: 0, draw: 1 };

// Value of one track (list of [time, value, easing]) at time t.
function sampleTrack(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, easeName] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      const ease = EASINGS[easeName || "linear"] || EASINGS.linear;
      const progress = t1 === t0 ? 1 : (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * ease(progress);
    }
  }
  return keys[keys.length - 1][1]; // after the last key: hold
}

// Pose of the icon at `time` seconds into the clip.
export function poseAt(preset, time) {
  let t = time;
  if (preset.repeat) t = time % preset.length;
  const pose = { ...REST };
  for (const [prop, keys] of Object.entries(preset.tracks)) {
    pose[prop] = sampleTrack(keys, t);
  }
  return pose;
}

// Number of frames in a clip.
export function frameCount(duration, fps) {
  return Math.max(1, Math.round(duration * fps));
}
