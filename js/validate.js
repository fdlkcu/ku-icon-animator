// PASTE-JSON VALIDATOR (spec v1)
// ==============================
// Editors paste JSON made by the shared Claude Project. We trust none of it:
// every field is checked, and the SVG is rebuilt from scratch using only the
// tags and attributes listed below. Anything else is rejected with a message
// the editor can paste back to Claude.
//
// v1 format:
//   { "svg": "<svg ...>", "preset": "pop", "duration": 1.6, "fps": 30, "colors": { "primary": "#FF3B5C" } }

import { PRESETS } from "./presets.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const MAX_SVG_CHARS = 50_000;
const MAX_ELEMENTS = 300;

// Tags allowed inside the SVG. No text, images, links, gradients, filters, masks, styles or scripts.
const TAGS = new Set(["svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon"]);

// Attribute name -> kind of value it may hold.
const NUM = /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i;
const ATTRS = {
  d: "path",
  cx: "num", cy: "num", r: "num", rx: "num", ry: "num",
  x: "num", y: "num", width: "num", height: "num",
  x1: "num", y1: "num", x2: "num", y2: "num",
  points: "points",
  transform: "transform",
  fill: "paint", stroke: "paint",
  "stroke-width": "num",
  "stroke-linecap": ["butt", "round", "square"],
  "stroke-linejoin": ["miter", "round", "bevel"],
  "stroke-miterlimit": "num",
  "fill-rule": ["nonzero", "evenodd"],
  "clip-rule": ["nonzero", "evenodd"],
};
// Only on the outer <svg>.
const ROOT_ONLY = { viewBox: "viewBox", xmlns: "xmlns", width: "ignore", height: "ignore" };

function okValue(kind, value) {
  const v = value.trim();
  if (Array.isArray(kind)) return kind.includes(v);
  switch (kind) {
    case "num": return NUM.test(v);
    case "path": return /^[MmLlHhVvCcSsQqTtAaZz0-9.,\-+eE\s]*$/.test(v);
    case "points": return /^[0-9.,\-+eE\s]*$/.test(v);
    case "transform": return /^((translate|scale|rotate|matrix|skewX|skewY)\([0-9.,\-+eE\s]*\)\s*,?\s*)*$/.test(v);
    // No url(...) paints (gradients/patterns), no opacity: only none, currentColor or solid hex.
    case "paint": return v === "none" || v === "currentColor" || /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);
    case "viewBox": return v.split(/[\s,]+/).length === 4 && v.split(/[\s,]+/).every((n) => NUM.test(n));
    case "xmlns": return v === SVG_NS;
    case "ignore": return true;
    default: return false;
  }
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Checks the SVG text and returns a clean copy, or throws a list of problems.
function cleanSvg(text, errors) {
  if (typeof text !== "string" || !text.trim().startsWith("<svg")) {
    errors.push('"svg" harus teks yang diawali <svg');
    return null;
  }
  if (text.length > MAX_SVG_CHARS) {
    errors.push(`SVG terlalu besar (maks ${MAX_SVG_CHARS} karakter)`);
    return null;
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) {
    errors.push("SVG tidak boleh berisi DOCTYPE/ENTITY");
    return null;
  }
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  if (doc.querySelector("parsererror")) {
    errors.push("SVG rusak / tidak bisa dibaca (cek tag yang belum ditutup)");
    return null;
  }
  const root = doc.documentElement;
  if (root.localName !== "svg" || root.namespaceURI !== SVG_NS) {
    errors.push('SVG harus punya xmlns="http://www.w3.org/2000/svg"');
    return null;
  }

  const colors = new Set(); // literal hex colours used, for the key colour check
  let count = 0;
  let hasFill = false; // any shape painted with a fill (blocks draw-on)
  let hasStroke = false;

  // Rebuilds one element (and its children) as clean markup.
  function walk(el, isRoot, inherited) {
    if (++count > MAX_ELEMENTS) {
      errors.push(`SVG terlalu banyak elemen (maks ${MAX_ELEMENTS})`);
      return "";
    }
    const tag = el.localName;
    if (el.namespaceURI !== SVG_NS || !TAGS.has(tag) || (tag === "svg" && !isRoot)) {
      errors.push(`Tag <${el.nodeName}> tidak diizinkan`);
      return "";
    }
    const kept = [];
    const paint = { ...inherited };
    for (const { name, value } of el.attributes) {
      const kind = ATTRS[name] || (isRoot ? ROOT_ONLY[name] : undefined);
      if (!kind) {
        errors.push(`Atribut "${name}" di <${tag}> tidak diizinkan`);
        continue;
      }
      if (!okValue(kind, value)) {
        errors.push(`Nilai "${name}" di <${tag}> tidak valid: ${value.slice(0, 40)}`);
        continue;
      }
      if (kind === "ignore" || name === "xmlns") continue;
      if (kind === "paint") {
        paint[name] = value.trim();
        if (value.trim().startsWith("#")) colors.add(value.trim());
      }
      kept.push(`${name}="${esc(value.trim())}"`);
    }
    if (tag !== "svg" && tag !== "g") {
      if (paint.fill !== "none") hasFill = true;
      if (paint.stroke && paint.stroke !== "none") hasStroke = true;
    }
    let inner = "";
    for (const child of el.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) inner += walk(child, false, paint);
      else if (child.nodeType === Node.TEXT_NODE && child.textContent.trim()) errors.push("SVG tidak boleh berisi teks");
      else if (child.nodeType === Node.CDATA_SECTION_NODE || child.nodeType === Node.PROCESSING_INSTRUCTION_NODE)
        errors.push("SVG tidak boleh berisi CDATA / instruksi");
      // comments are dropped silently
    }
    return isRoot ? { attrs: kept, inner } : `<${tag} ${kept.join(" ")}>${inner}</${tag}>`;
  }

  // SVG's default fill is black; the walk starts from that default.
  const result = walk(root, true, { fill: "#000000" });
  if (!root.getAttribute("viewBox")) errors.push('SVG wajib punya viewBox, contoh viewBox="0 0 24 24"');
  if (!result || errors.length) return null;
  const viewBox = root.getAttribute("viewBox").trim();
  const rootAttrs = result.attrs.filter((a) => !a.startsWith("viewBox=")).join(" ");
  return { viewBox, rootAttrs, body: result.inner, colors: [...colors], drawable: hasStroke && !hasFill };
}

// Main entry. Returns { ok: true, spec, icon } or { ok: false, errors: [...] }.
export function validateSpec(text) {
  const errors = [];
  // Editors often copy the ```json fence along with the JSON. Strip it.
  const cleaned = String(text).trim().replace(/^```(json)?\s*/i, "").replace(/```\s*$/, "").trim();
  let data;
  try {
    data = JSON.parse(cleaned);
  } catch {
    return { ok: false, errors: ["Bukan JSON yang valid. Copy ulang seluruh blok dari Claude."] };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, errors: ["JSON harus berupa object { ... }"] };

  const allowed = ["svg", "preset", "duration", "fps", "colors"];
  for (const k of Object.keys(data)) if (!allowed.includes(k)) errors.push(`Field "${k}" tidak dikenal`);
  for (const k of allowed) if (!(k in data)) errors.push(`Field "${k}" wajib ada`);

  if ("preset" in data && !PRESETS.some((p) => p.id === data.preset))
    errors.push(`"preset" harus salah satu: ${PRESETS.map((p) => p.id).join(", ")}`);
  if ("duration" in data && !(typeof data.duration === "number" && data.duration >= 0.5 && data.duration <= 5))
    errors.push('"duration" harus angka 0.5 sampai 5 (detik)');
  if ("fps" in data && ![24, 30, 60].includes(data.fps)) errors.push('"fps" harus 24, 30 atau 60');
  if ("colors" in data) {
    const c = data.colors;
    if (!c || typeof c !== "object" || Array.isArray(c)) errors.push('"colors" harus object, contoh {"primary": "#FF3B5C"}');
    else {
      for (const k of Object.keys(c)) if (k !== "primary") errors.push(`"colors.${k}" tidak dikenal (v1 hanya "primary")`);
      if (!/^#[0-9a-f]{6}$/i.test(c.primary || "")) errors.push('"colors.primary" harus kode hex 6 digit, contoh "#FF3B5C"');
    }
  }
  const svg = "svg" in data ? cleanSvg(data.svg, errors) : null;

  if (!errors.length && svg) {
    const preset = PRESETS.find((p) => p.id === data.preset);
    if (preset.strokeOnly && !svg.drawable)
      errors.push(`Preset "${data.preset}" hanya untuk ikon garis (fill="none" + stroke). Pakai preset lain atau ubah SVG.`);
  }
  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    spec: { preset: data.preset, duration: data.duration, fps: data.fps, primary: data.colors.primary.toUpperCase() },
    icon: { lib: "custom", name: "custom", ...svg },
  };
}
