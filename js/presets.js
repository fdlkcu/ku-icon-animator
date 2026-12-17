// ANIMATION PRESETS
// =================
// Each preset is plain data. To add a new animation, copy one block below,
// give it a new id, and change the keyframes. No other file needs to change.
//
// Fields:
//   id          short name, also used in the JSON spec ("preset": "pop")
//   label       name shown to editors
//   hint        one-line description shown under the button
//   length      seconds the animation part takes. After that the icon holds still
//               until the clip ends (unless repeat is true).
//   repeat      true = play the keyframes again every `length` seconds (pulse, shake)
//   strokeOnly  true = only works on outline icons (Lucide), because it draws the stroke
//   tracks      the animated properties. Each one is a list of keyframes:
//                 [timeInSeconds, value, easing]
//               The easing says how we travel INTO that keyframe (see EASINGS in timeline.js).
//
// Properties you can animate (nothing else, on purpose):
//   scale   1 = normal size, 0 = invisible point, 1.2 = 20% bigger
//   x, y    offset as a fraction of the video width. 0 = centred, -1 = one full width to the left.
//           y is positive downwards.
//   rotate  degrees, positive = clockwise
//   draw    0..1 how much of the outline is drawn (outline icons only)
//
// No opacity, blur, glow or shadow: semi-transparent pixels mix with the green
// background and leave a coloured fringe after Chroma Key.

export const PRESETS = [
  {
    id: "pop",
    label: "Pop",
    hint: "Muncul membesar lalu mantul sedikit",
    length: 0.5,
    tracks: {
      scale: [[0, 0], [0.28, 1.15, "outCubic"], [0.5, 1, "inOutSine"]],
    },
  },
  {
    id: "draw-on",
    label: "Gambar",
    hint: "Garis ikon tergambar pelan-pelan",
    length: 0.9,
    strokeOnly: true,
    tracks: {
      draw: [[0, 0], [0.9, 1, "inOutCubic"]],
    },
  },
  {
    id: "pop-draw",
    label: "Pop + Gambar",
    hint: "Pop kecil sambil garisnya tergambar. Cocok buat centang",
    length: 0.8,
    strokeOnly: true,
    tracks: {
      scale: [[0, 0.6], [0.3, 1.1, "outCubic"], [0.5, 1, "inOutSine"]],
      draw: [[0, 0], [0.8, 1, "outCubic"]],
    },
  },
  {
    id: "bounce",
    label: "Bounce",
    hint: "Jatuh dari atas lalu memantul",
    length: 0.9,
    tracks: {
      y: [
        [0, -0.75],
        [0.35, 0, "inCubic"],
        [0.5, -0.1, "outCubic"],
        [0.65, 0, "inCubic"],
        [0.75, -0.03, "outCubic"],
        [0.85, 0, "inCubic"],
      ],
    },
  },
  {
    id: "pulse",
    label: "Pulse",
    hint: "Membesar-mengecil terus, kayak detak",
    length: 0.8,
    repeat: true,
    tracks: {
      scale: [[0, 1], [0.4, 1.12, "inOutSine"], [0.8, 1, "inOutSine"]],
    },
  },
  {
    id: "shake",
    label: "Shake",
    hint: "Goyang cepat lalu diam sebentar, berulang",
    length: 1.2,
    repeat: true,
    tracks: {
      rotate: [
        [0, 0],
        [0.06, -14, "outSine"],
        [0.14, 12, "inOutSine"],
        [0.22, -10, "inOutSine"],
        [0.3, 8, "inOutSine"],
        [0.38, -4, "inOutSine"],
        [0.46, 0, "inOutSine"],
      ],
    },
  },
  {
    id: "slide-in",
    label: "Slide In",
    hint: "Masuk dari kiri lalu berhenti di tengah",
    length: 0.55,
    tracks: {
      x: [[0, -0.9], [0.38, 0.03, "outCubic"], [0.55, 0, "inOutSine"]],
    },
  },
  {
    id: "spin-in",
    label: "Spin In",
    hint: "Berputar sambil membesar",
    length: 0.6,
    tracks: {
      scale: [[0, 0], [0.6, 1, "outBack"]],
      rotate: [[0, -180], [0.6, 0, "outCubic"]],
    },
  },
];

export function getPreset(id) {
  return PRESETS.find((p) => p.id === id);
}
