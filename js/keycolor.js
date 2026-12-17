// KEY COLOUR PICKER
// =================
// The video background must be a colour the icon does NOT use, otherwise
// CapCut's Chroma Key also removes parts of the icon.
// Default is green. If the icon colour is close to green we suggest blue,
// and if it is close to blue too, magenta.

export const KEY_COLORS = [
  { id: "green", hex: "#00FF00", label: "HIJAU", hue: 120 },
  { id: "blue", hex: "#0000FF", label: "BIRU", hue: 240 },
  { id: "magenta", hex: "#FF00FF", label: "MAGENTA", hue: 300 },
];

// How close (in degrees on the colour wheel) counts as "too close" to the key.
const TOO_CLOSE_DEGREES = 50;

function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = 60 * (((g - b) / d) % 6);
  else if (max === g) h = 60 * ((b - r) / d + 2);
  else h = 60 * ((r - g) / d + 4);
  return { h: (h + 360) % 360, s, l };
}

function hueDistance(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// true if `iconHex` would get eaten by a Chroma Key on `key`.
export function clashes(iconHex, key) {
  const { h, s, l } = hexToHsl(iconHex);
  // Greys, near-black and near-white have no real hue, so they never clash.
  if (s < 0.25 || l < 0.12 || l > 0.92) return false;
  return hueDistance(h, key.hue) < TOO_CLOSE_DEGREES;
}

// Best key colour for a list of icon colours: the first one in KEY_COLORS that clashes with none.
export function suggestKey(iconColors) {
  return KEY_COLORS.find((key) => iconColors.every((c) => !clashes(c, key))) || KEY_COLORS[0];
}
