// APP / USER INTERFACE
// ====================
// Wires the controls on the page to the renderer and the exporter.
// All settings live in one `state` object. Its shape follows the v1 JSON spec
// (preset, duration, fps, colors.primary) so the paste-JSON mode in Phase 2 can reuse it.

import { PRESETS, getPreset } from "./presets.js";
import { poseAt, frameCount } from "./timeline.js";
import { prepareIcon, renderFrame, VIDEO_SIZE } from "./render.js";
import { KEY_COLORS, clashes, suggestKey } from "./keycolor.js";
import { exportMp4, hasFastEncoder } from "./export.js";
import { validateSpec } from "./validate.js";

// ---------- Popular icons for ads, shown first ----------
const POPULAR = {
  lucide: [
    "check", "circle-check", "badge-check", "square-check", "x", "circle-x", "arrow-right", "arrow-down",
    "arrow-up", "arrow-left", "move-right", "chevrons-right", "star", "heart", "thumbs-up", "sparkles",
    "zap", "flame", "gift", "shopping-cart", "shopping-bag", "tag", "percent", "badge-percent", "bell",
    "clock", "timer", "truck", "shield-check", "map-pin", "phone", "message-circle", "mouse-pointer-click",
    "hand", "pointer", "trophy", "crown", "circle-alert", "info", "plus", "minus", "play", "volume-2",
  ],
  phosphor: [
    "check-circle", "check-square", "seal-check", "x-circle", "arrow-right", "arrow-down", "arrow-up",
    "arrow-left", "arrow-fat-right", "arrow-fat-down", "caret-double-right", "star", "heart", "thumbs-up",
    "sparkle", "lightning", "fire", "gift", "shopping-cart", "shopping-bag", "tag", "percent", "seal-percent",
    "bell", "clock", "timer", "truck", "shield-check", "map-pin", "phone", "chat-circle", "cursor-click",
    "hand-pointing", "trophy", "crown", "warning-circle", "info", "play", "speaker-high",
  ],
};
// Quick colour buttons. Edit this list to match the client's brand colours.
const SWATCHES = ["#FFFFFF", "#111111", "#FF3B5C", "#FF7A00", "#FFD400", "#22CC55", "#1E90FF", "#8B5CF6"];

const PAGE = 240; // icons shown before "Tampilkan lebih banyak"

// ---------- State ----------
const params = new URLSearchParams(location.search);
const state = {
  lib: "lucide",
  icon: null, // { n, c, t, b }
  preset: "pop",
  duration: 1.6,
  fps: 30,
  loops: 1,
  colors: { primary: "#FF3B5C" },
  sizePct: 70,
  strokeWidth: 2,
  reverseDraw: false,
  keyMode: "auto",
  extraColors: [], // fixed colours inside a pasted SVG, also checked against the key colour
};
const libraries = {}; // lib -> array of icons, loaded on demand
let prepared = null; // icon prepared for rendering
let shown = PAGE;

const $ = (id) => document.getElementById(id);
const canvas = $("preview");
canvas.width = canvas.height = VIDEO_SIZE;

// ---------- Key colour ----------
function currentKey() {
  if (state.keyMode === "auto") return suggestKey(iconColors());
  return KEY_COLORS.find((k) => k.id === state.keyMode);
}

function updateKeyUi() {
  const key = currentKey();
  $("keySwatch").style.background = key.hex;
  $("keyName").textContent = `${key.label} (${key.hex})`;
  const warn = $("keyWarn");
  if (iconColors().some((c) => clashes(c, key))) {
    warn.hidden = false;
    warn.textContent = `Warna ikon terlalu mirip ${key.label}. Chroma Key bisa ikut menghapus ikon. Pakai "Otomatis".`;
  } else if (state.keyMode === "auto" && key.id !== "green") {
    warn.hidden = false;
    warn.textContent = `Ikon berwarna hijau, jadi background diganti ke ${key.label}.`;
  } else {
    warn.hidden = true;
  }
}

// Every colour that ends up in the video: the chosen colour plus any fixed colours of a pasted SVG.
function iconColors() {
  return [state.colors.primary, ...(state.lib === "custom" ? state.extraColors : [])];
}

function settings() {
  return {
    color: state.colors.primary,
    sizePct: state.sizePct,
    strokeWidth: state.strokeWidth,
    reverseDraw: state.reverseDraw,
    keyColor: currentKey().hex,
  };
}

// ---------- Timing ----------
function totalFrames() {
  return frameCount(state.duration * state.loops, state.fps);
}

// Pose for frame i of the whole clip. With "Ulangi 2x" the animation restarts halfway.
function poseForFrame(i) {
  const time = (i / state.fps) % state.duration;
  return poseAt(getPreset(state.preset), time);
}

// ---------- Library ----------
async function loadLibrary(lib) {
  if (!libraries[lib]) {
    const res = await fetch(`icons/${lib}.json`);
    libraries[lib] = await res.json();
  }
  return libraries[lib];
}

function thumbSvg(lib, body) {
  return lib === "lucide"
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
    : `<svg viewBox="0 0 256 256" fill="currentColor">${body}</svg>`;
}

function fillCategories(list) {
  const cats = [...new Set(list.flatMap((i) => i.c))].sort();
  $("category").innerHTML =
    `<option value="__popular">★ Populer untuk Ads</option><option value="">Semua kategori</option>` +
    cats.map((c) => `<option value="${c}">${c[0].toUpperCase() + c.slice(1)}</option>`).join("");
}

function filteredIcons() {
  const list = libraries[state.lib] || [];
  const q = $("search").value.trim().toLowerCase();
  const cat = $("category").value;
  if (q) {
    // Name matches first, then tag matches.
    const byName = list.filter((i) => i.n.includes(q));
    const byTag = list.filter((i) => !i.n.includes(q) && i.t.some((t) => t.includes(q)));
    return [...byName, ...byTag].filter((i) => !cat || cat === "__popular" || i.c.includes(cat));
  }
  if (cat === "__popular") {
    return POPULAR[state.lib].map((n) => list.find((i) => i.n === n)).filter(Boolean);
  }
  return cat ? list.filter((i) => i.c.includes(cat)) : list;
}

function renderGrid() {
  const icons = filteredIcons();
  const grid = $("grid");
  grid.innerHTML = icons
    .slice(0, shown)
    .map(
      (i) =>
        `<button class="icon${state.icon && state.icon.n === i.n ? " selected" : ""}" data-name="${i.n}" title="${i.n}">` +
        thumbSvg(state.lib, i.b) +
        `<span>${i.n}</span></button>`
    )
    .join("");
  if (!icons.length) grid.innerHTML = `<p class="empty">Nggak ketemu. Coba kata lain dalam bahasa Inggris.</p>`;
  $("more").hidden = icons.length <= shown;
}

function selectIcon(icon) {
  state.icon = icon;
  prepared = prepareIcon({ lib: state.lib, name: icon.n, body: icon.b });
  for (const el of $("grid").querySelectorAll(".icon")) el.classList.toggle("selected", el.dataset.name === icon.n);
  refreshPresets();
  drawCurrent();
}

function showTab(tab) {
  for (const t of document.querySelectorAll(".tab")) t.classList.toggle("active", t.dataset.lib === tab);
  $("browse").hidden = tab === "paste";
  $("paste").hidden = tab !== "paste";
}

async function switchLibrary(lib) {
  showTab(lib);
  if (lib === "paste") return; // keep the current icon until a JSON is applied
  state.lib = lib;
  $("strokeRow").hidden = lib !== "lucide";
  const list = await loadLibrary(lib);
  fillCategories(list);
  shown = PAGE;
  renderGrid();
  selectIcon(filteredIcons()[0] || list[0]);
}

// ---------- Presets ----------
function refreshPresets() {
  const outline = prepared ? prepared.outline : state.lib === "lucide";
  // Draw-on presets need an outline icon. If one is selected on a solid icon, fall back to Pop.
  if (!outline && getPreset(state.preset).strokeOnly) state.preset = "pop";
  $("presets").innerHTML = PRESETS.map((p) => {
    const disabled = p.strokeOnly && !outline;
    return (
      `<button class="preset${p.id === state.preset ? " active" : ""}" data-id="${p.id}" ${disabled ? "disabled" : ""}` +
      ` title="${disabled ? "Hanya untuk ikon Outline" : p.hint}"><b>${p.label}</b><small>${disabled ? "Hanya Outline" : p.hint}</small></button>`
    );
  }).join("");
  $("reverseRow").hidden = !getPreset(state.preset).strokeOnly;
}

// ---------- Paste JSON (describe mode) ----------
// The JSON comes from the Claude Project. validate.js checks everything and rebuilds the SVG.
function applyJson() {
  const box = $("jsonErrors");
  const result = validateSpec($("json").value);
  if (!result.ok) {
    box.hidden = false;
    box.className = "json-errors bad";
    box.innerHTML =
      "<b>JSON ditolak:</b><ul>" +
      result.errors.map((e) => `<li>${e.replace(/</g, "&lt;")}</li>`).join("") +
      "</ul><small>Copy pesan ini ke Claude dan minta diperbaiki.</small>";
    return;
  }
  const { spec, icon } = result;
  state.lib = "custom";
  state.icon = { n: "ikon-claude" }; // used in the download file name
  state.extraColors = icon.colors;
  prepared = prepareIcon(icon);
  state.preset = spec.preset;
  state.duration = spec.duration;
  state.fps = spec.fps;
  $("duration").value = spec.duration;
  $("durVal").textContent = `${spec.duration.toFixed(1)} dtk`;
  $("fps").value = String(spec.fps);
  $("strokeRow").hidden = true; // pasted SVGs keep their own line thickness
  setColor(spec.primary);
  refreshPresets();
  restart();
  box.hidden = false;
  box.className = "json-errors good";
  box.textContent = "JSON dipakai. Atur ukuran/warna kalau perlu, lalu Download.";
}

// ---------- Preview playback (frame-stepped, same frames as the export) ----------
let playing = true;
let frame = 0;
let busy = false;

async function drawCurrent() {
  if (!prepared || busy) return;
  busy = true;
  try {
    await renderFrame(canvas, prepared, poseForFrame(frame), settings());
  } finally {
    busy = false;
  }
  const total = totalFrames();
  $("scrub").max = total - 1;
  $("scrub").value = frame;
  $("frameLabel").textContent = `${frame + 1} / ${total}`;
}

let lastTick = 0;
function tick(now) {
  if (playing && !exporting && now - lastTick >= 1000 / state.fps) {
    lastTick = now;
    frame = (frame + 1) % totalFrames();
    drawCurrent();
  }
  requestAnimationFrame(tick);
}

function restart() {
  frame = 0;
  drawCurrent();
}

// ---------- Export ----------
let exporting = false;

async function download() {
  if (!prepared || exporting) return;
  exporting = true;
  const btn = $("download");
  btn.disabled = true;
  $("progress").hidden = false;
  const bar = $("progressBar");
  const status = $("status");
  const key = currentKey();
  // A separate canvas so the preview does not flicker during export.
  const out = document.createElement("canvas");
  out.width = out.height = VIDEO_SIZE;
  out.getContext("2d", { willReadFrequently: true }); // the exporter reads pixels back every frame
  const s = settings();
  try {
    const { blob, method, seconds } = await exportMp4({
      canvas: out,
      frames: totalFrames(),
      fps: state.fps,
      forceFfmpeg: params.get("encoder") === "ffmpeg",
      drawFrame: (i) => renderFrame(out, prepared, poseForFrame(i), s),
      onProgress: (done, total) => (bar.style.width = `${Math.round((done / total) * 100)}%`),
      onStatus: (text) => (status.textContent = text),
    });
    const name = `${state.icon.n}_${state.preset}_${key.label.toLowerCase()}.mp4`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    status.textContent = `Selesai: ${name} · render ${seconds.toFixed(1)} dtk (${method}) · Chroma Key: ${key.label}`;
    if (method !== "WebCodecs") status.textContent += " · Biar lebih cepat, pakai Chrome atau Edge.";
  } catch (err) {
    console.error(err);
    status.textContent = `Gagal export: ${err.message || err}. Coba pakai Chrome atau Edge terbaru.`;
  } finally {
    exporting = false;
    btn.disabled = false;
    $("progress").hidden = true;
    bar.style.width = "0";
  }
}

// ---------- Wire up controls ----------
// PNG = the finished icon (end of the animation) on a transparent background.
// Still images keep transparency fine in CapCut, so no Chroma Key is needed for these.
async function downloadPng() {
  if (!prepared) return;
  const out = document.createElement("canvas");
  out.width = out.height = VIDEO_SIZE;
  const restPose = { scale: 1, x: 0, y: 0, rotate: 0, draw: 1 };
  await renderFrame(out, prepared, restPose, { ...settings(), keyColor: null });
  const blob = await new Promise((res) => out.toBlob(res, "image/png"));
  const name = `${state.icon.n}_${state.colors.primary.slice(1).toLowerCase()}.png`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  $("status").textContent = `Selesai: ${name} (PNG transparan, tanpa animasi)`;
}

function renderSwatches() {
  $("swatches").innerHTML = SWATCHES.map(
    (c) =>
      `<button class="sw${c === state.colors.primary ? " active" : ""}" data-color="${c}" style="background:${c}" title="${c}" aria-label="Warna ${c}"></button>`
  ).join("");
}

function setColor(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
  state.colors.primary = hex.toUpperCase();
  $("color").value = hex.toLowerCase();
  $("colorHex").value = hex.toUpperCase();
  renderSwatches();
  updateKeyUi();
  drawCurrent();
}

for (const tab of document.querySelectorAll(".tab")) tab.onclick = () => switchLibrary(tab.dataset.lib);
$("search").oninput = () => {
  shown = PAGE;
  renderGrid();
};
$("category").onchange = () => {
  shown = PAGE;
  renderGrid();
};
$("more").onclick = () => {
  shown += PAGE;
  renderGrid();
};
$("grid").onclick = (e) => {
  const btn = e.target.closest(".icon");
  if (btn) selectIcon(libraries[state.lib].find((i) => i.n === btn.dataset.name));
};
$("presets").onclick = (e) => {
  const btn = e.target.closest(".preset");
  if (!btn || btn.disabled) return;
  state.preset = btn.dataset.id;
  refreshPresets();
  restart();
};
$("reverse").onchange = (e) => {
  state.reverseDraw = e.target.checked;
  restart();
};
$("color").oninput = (e) => setColor(e.target.value);
$("colorHex").onchange = (e) => setColor(e.target.value.startsWith("#") ? e.target.value : "#" + e.target.value);
$("size").oninput = (e) => {
  state.sizePct = +e.target.value;
  $("sizeVal").textContent = `${state.sizePct}%`;
  drawCurrent();
};
$("stroke").oninput = (e) => {
  state.strokeWidth = +e.target.value;
  $("strokeVal").textContent = state.strokeWidth;
  drawCurrent();
};
$("duration").oninput = (e) => {
  state.duration = +e.target.value;
  $("durVal").textContent = `${state.duration.toFixed(1)} dtk`;
  restart();
};
$("loops").onchange = (e) => {
  state.loops = +e.target.value;
  restart();
};
$("fps").onchange = (e) => {
  state.fps = +e.target.value;
  restart();
};
$("keyMode").onchange = (e) => {
  state.keyMode = e.target.value;
  updateKeyUi();
  drawCurrent();
};
$("play").onclick = () => {
  playing = !playing;
  $("play").textContent = playing ? "❚❚" : "▶";
};
$("scrub").oninput = (e) => {
  playing = false;
  $("play").textContent = "▶";
  frame = +e.target.value;
  drawCurrent();
};
$("download").onclick = download;
$("downloadPng").onclick = downloadPng;
$("applyJson").onclick = applyJson;
$("swatches").onclick = (e) => {
  const btn = e.target.closest(".sw");
  if (btn) setColor(btn.dataset.color);
};
renderSwatches();

// Warn up front when this browser has to use the slow backup encoder (usually Safari or an old browser).
async function checkEncoder() {
  if (params.get("encoder") === "ffmpeg" || (await hasFastEncoder())) return;
  $("slowBanner").hidden = false;
  $("slowUrl").textContent = location.href.split("?")[0];
  $("copyUrl").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("slowUrl").textContent);
      $("copyUrl").textContent = "Tersalin ✓";
    } catch {
      $("copyUrl").textContent = "Blok alamatnya lalu copy";
    }
  };
}

// ---------- Start ----------
checkEncoder();
updateKeyUi();
switchLibrary("lucide").then(() => requestAnimationFrame(tick));
