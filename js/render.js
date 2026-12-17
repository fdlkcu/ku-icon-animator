// FRAME RENDERER
// ==============
// Turns (icon + pose + settings) into one picture on a <canvas>.
// Steps for every frame:
//   1. Fill the canvas with the key colour (green by default).
//   2. Build an SVG of the icon with the pose applied (scale, move, rotate, draw).
//   3. Draw that SVG on top of the canvas.
// Preview and export both use renderFrame(), so they always match.

export const VIDEO_SIZE = 1024; // square video, 2x of what editors usually need, for clean edges

const SVG_NS = "http://www.w3.org/2000/svg";
const DRAWABLE = new Set(["path", "line", "polyline", "polygon", "circle", "ellipse", "rect"]);

// Finds open lines that run right-to-left. For checkmarks we flip those, so the
// tick draws the way a hand writes it (left to right).
function rightToLeftShapes(shapes, viewBox) {
  const flipped = new Set();
  // The browser can only measure shapes that are in the page, so measure in a hidden SVG.
  const probe = document.createElementNS(SVG_NS, "svg");
  probe.setAttribute("viewBox", viewBox);
  probe.style.cssText = "position:absolute;width:0;height:0;visibility:hidden";
  document.body.appendChild(probe);
  for (const el of shapes) {
    if (!["path", "line", "polyline"].includes(el.localName)) continue;
    const copy = probe.appendChild(document.importNode(el, true));
    copy.removeAttribute("pathLength");
    const len = copy.getTotalLength();
    const start = copy.getPointAtLength(0);
    const end = copy.getPointAtLength(len);
    if (start.x > end.x + 0.5) flipped.add(el);
  }
  probe.remove();
  return flipped;
}

// Prepares an icon once so every frame is quick to build.
//   Library icon: { lib: "lucide" | "phosphor", name: "check", body: "<path .../>..." }
//   Pasted icon:  { lib: "custom", viewBox, rootAttrs, body, drawable } (already cleaned by validate.js)
export function prepareIcon(icon) {
  const custom = icon.lib === "custom";
  // "outline" = the icon is made of lines, so the draw-on animation works.
  const outline = custom ? icon.drawable : icon.lib === "lucide";
  const viewBox = custom ? icon.viewBox : icon.lib === "lucide" ? "0 0 24 24" : "0 0 256 256";
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="${SVG_NS}" viewBox="${viewBox}">${icon.body}</svg>`,
    "image/svg+xml"
  );
  const svg = doc.documentElement;
  // Shapes in drawing order, used by the "draw" property.
  const shapes = [...svg.querySelectorAll("*")].filter((el) => DRAWABLE.has(el.localName));
  for (const el of shapes) el.setAttribute("pathLength", "1");
  const flipped = outline && /check/.test(icon.name || "") ? rightToLeftShapes(shapes, viewBox) : new Set();
  return { custom, outline, viewBox, svg, shapes, flipped, rootAttrs: icon.rootAttrs || "" };
}

// Builds the SVG text for one frame.
//   settings = { color, sizePct, strokeWidth, reverseDraw }
function buildFrameSvg(prepared, pose, settings) {
  const S = VIDEO_SIZE;
  const { svg, shapes, outline, viewBox, flipped, custom, rootAttrs } = prepared;

  // Draw-on: shapes are drawn one after another. pose.draw = 1 means everything is drawn.
  const n = shapes.length;
  shapes.forEach((el, i) => {
    if (!outline || pose.draw >= 1) {
      el.removeAttribute("stroke-dasharray");
      el.removeAttribute("stroke-dashoffset");
      el.removeAttribute("visibility");
      return;
    }
    const local = Math.min(1, Math.max(0, pose.draw * n - i));
    // Hide shapes that have not started yet, otherwise round line caps show a dot.
    if (local <= 0.001) el.setAttribute("visibility", "hidden");
    else el.removeAttribute("visibility");
    // Dash trick: a dash as long as the whole line, slid along it.
    // Positive offset draws from the start of the line, negative from the end.
    const fromEnd = flipped.has(el) !== Boolean(settings.reverseDraw);
    el.setAttribute("stroke-dasharray", "1 1");
    el.setAttribute("stroke-dashoffset", String(fromEnd ? -(1 - local) : 1 - local));
  });

  const iconPx = (S * settings.sizePct) / 100;
  const offset = (S - iconPx) / 2;
  // Pasted SVGs keep their own fill/stroke; "currentColor" in them becomes the chosen colour.
  const paint = custom
    ? `color="${settings.color}" ${rootAttrs}`
    : outline
      ? `fill="none" stroke="${settings.color}" stroke-width="${settings.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"`
      : `fill="${settings.color}"`;
  const cx = S / 2 + pose.x * S;
  const cy = S / 2 + pose.y * S;

  return (
    `<svg xmlns="${SVG_NS}" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">` +
    `<g transform="translate(${cx} ${cy}) rotate(${pose.rotate}) scale(${Math.max(0, pose.scale)}) translate(${-S / 2} ${-S / 2})">` +
    `<svg x="${offset}" y="${offset}" width="${iconPx}" height="${iconPx}" viewBox="${viewBox}" overflow="visible" ${paint}>` +
    svg.innerHTML +
    `</svg></g></svg>`
  );
}

// Draws one frame onto `canvas`. Async because the browser decodes the SVG as an image.
export async function renderFrame(canvas, prepared, pose, settings) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // keyColor null = transparent background (used for the PNG download).
  if (settings.keyColor) {
    ctx.fillStyle = settings.keyColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (pose.scale <= 0) return; // nothing to draw

  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(buildFrameSvg(prepared, pose, settings));
  await img.decode();
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
}
