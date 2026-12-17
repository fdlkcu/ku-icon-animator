// APP / USER INTERFACE
// ====================
// Wires the controls on the page to the renderer and the exporter.
// All settings live in one `state` object. Its shape follows the v1 JSON spec
// (preset, duration, fps, colors.primary) so the paste-JSON mode can reuse it.

import { PRESETS, getPreset } from "./presets.js";
import { poseAt, frameCount } from "./timeline.js";
import { prepareIcon, renderFrame, VIDEO_SIZE } from "./render.js";
import { KEY_COLORS, clashes, suggestKey } from "./keycolor.js";
import { exportMp4, hasFastEncoder } from "./export.js";
import { validateSpec } from "./validate.js";
import {
  cleanFolder, loadMyFolders, saveMyFolders, loadTeamFolders, newId, uniqueName, folderJson, folderFileName, LIMITS,
} from "./folders.js";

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

// Indonesian search words -> English words used in the icon names/tags.
// Add a line here when editors keep searching for something in Bahasa.
const SYNONYMS = {
  centang: ["check"], ceklis: ["check"], cek: ["check"], benar: ["check"], silang: ["x"], salah: ["x"],
  panah: ["arrow"], bintang: ["star"], hati: ["heart"], cinta: ["heart"], jempol: ["thumbs-up"], suka: ["thumbs-up", "heart"],
  api: ["flame", "fire"], panas: ["flame", "fire"], petir: ["zap", "lightning"], kilat: ["zap", "lightning"], cepat: ["zap", "lightning", "rocket"],
  hadiah: ["gift"], kado: ["gift"], gratis: ["gift", "tag"], keranjang: ["cart", "basket"], troli: ["cart"], belanja: ["shopping"],
  tas: ["bag"], harga: ["tag"], label: ["tag"], diskon: ["percent", "tag"], persen: ["percent"], promo: ["percent", "tag", "megaphone"],
  lonceng: ["bell"], notif: ["bell"], jam: ["clock", "watch"], waktu: ["clock", "timer", "hourglass"], kirim: ["truck", "send"],
  pengiriman: ["truck", "package"], ongkir: ["truck"], truk: ["truck"], paket: ["package"], kotak: ["box", "package", "square"],
  aman: ["shield"], garansi: ["shield", "badge"], perisai: ["shield"], lokasi: ["map-pin", "map"], peta: ["map"], alamat: ["map-pin"],
  telepon: ["phone"], telpon: ["phone"], hp: ["smartphone", "device-mobile"], pesan: ["message", "chat"], wa: ["message", "chat"],
  klik: ["click", "pointer", "cursor"], kursor: ["cursor", "pointer"], tangan: ["hand"], piala: ["trophy"], juara: ["trophy", "medal", "crown"],
  mahkota: ["crown"], peringatan: ["alert", "warning"], awas: ["alert", "warning"], tambah: ["plus"], kurang: ["minus"],
  putar: ["play"], suara: ["volume", "speaker"], rumah: ["house", "home"], orang: ["user", "person"], uang: ["banknote", "money", "coins", "wallet"],
  duit: ["banknote", "money", "coins"], dompet: ["wallet"], kartu: ["card"], koin: ["coins"], celengan: ["piggy"], hemat: ["piggy", "percent"],
  mata: ["eye"], kamera: ["camera"], foto: ["image", "camera"], gambar: ["image"], musik: ["music"], kalender: ["calendar"],
  tanggal: ["calendar"], surat: ["mail", "envelope"], kunci: ["lock", "key"], gembok: ["lock"], cari: ["search", "magnifying"],
  pengaturan: ["settings", "gear"], sampah: ["trash"], hapus: ["trash", "eraser"], unduh: ["download"], unggah: ["upload"],
  bagikan: ["share"], bendera: ["flag"], matahari: ["sun"], bulan: ["moon"], awan: ["cloud"], hujan: ["rain"], daun: ["leaf"],
  bunga: ["flower"], kopi: ["coffee"], makan: ["utensils", "fork", "pizza"], mobil: ["car"], motor: ["bike", "motorcycle"],
  pesawat: ["plane", "airplane"], roket: ["rocket"], grafik: ["chart", "trending"], naik: ["trending-up", "trend-up", "arrow-up"],
  turun: ["trending-down", "trend-down", "arrow-down"], ide: ["lightbulb"], lampu: ["lightbulb", "lamp"], buku: ["book"],
  pensil: ["pencil"], tulis: ["pen", "pencil"], senyum: ["smile", "smiley"], sedih: ["frown", "sad"], toko: ["store", "storefront"],
  baju: ["shirt"], baterai: ["battery"], air: ["droplet", "drop"], alat: ["wrench", "hammer"], mikrofon: ["mic", "microphone"],
  komputer: ["monitor", "computer", "laptop"], kilau: ["sparkle"], baru: ["sparkle", "badge"], deal: ["handshake"], salaman: ["handshake"],
  tepuk: ["clapping"], obat: ["pill"], kesehatan: ["heart-pulse", "pill", "first-aid"], sekolah: ["school", "graduation"], target: ["target"],
};

const PAGE = 240; // icons shown before "Tampilkan lebih banyak"
const STORE_KEY = "ku-icon-animator:v1"; // last used settings, kept in this browser
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------- State ----------
const params = new URLSearchParams(location.search);
const DEFAULTS = {
  lib: "lucide",
  preset: "pop",
  duration: 1.6,
  fps: 30,
  loops: 1,
  colors: { primary: "#FF3B5C" },
  sizePct: 70,
  strokeWidth: 2,
  reverseDraw: false,
  keyMode: "auto",
};
const state = {
  ...structuredClone(DEFAULTS),
  icon: null, // { n, c, t, b }
  extraColors: [], // fixed colours inside a pasted SVG, also checked against the key colour
};
let savedIconName = null;
let activeFolderId = null; // the folder new icons are saved to (and whose brand colours are shown)
const libraries = {}; // lib -> array of icons, loaded on demand
let prepared = null; // icon prepared for rendering
let thumb = ""; // small SVG of the current icon (header + animation buttons)
let shown = PAGE;
let bgMode = "key"; // preview background: "key" (like the MP4) or "clear" (like after Chroma Key)

const $ = (id) => document.getElementById(id);
const canvas = $("preview");
canvas.width = canvas.height = VIDEO_SIZE;

// ---------- Remember settings between visits ----------
function loadSaved() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (!s) return;
    if (["lucide", "phosphor"].includes(s.lib)) state.lib = s.lib;
    if (getPreset(s.preset)) state.preset = s.preset;
    if (s.duration >= 0.5 && s.duration <= 5) state.duration = s.duration;
    if ([24, 30, 60].includes(s.fps)) state.fps = s.fps;
    if (s.loops >= 1 && s.loops <= 5) state.loops = s.loops;
    if (/^#[0-9A-F]{6}$/i.test(s.color)) state.colors.primary = s.color.toUpperCase();
    if (s.sizePct >= 30 && s.sizePct <= 85) state.sizePct = s.sizePct;
    if (s.strokeWidth >= 1 && s.strokeWidth <= 3.5) state.strokeWidth = s.strokeWidth;
    state.reverseDraw = Boolean(s.reverseDraw);
    if (["auto", ...KEY_COLORS.map((k) => k.id)].includes(s.keyMode)) state.keyMode = s.keyMode;
    savedIconName = typeof s.icon === "string" ? s.icon : null;
    if (typeof s.folder === "string") activeFolderId = s.folder;
  } catch {
    /* private mode or broken data: just use the defaults */
  }
}

function save() {
  try {
    const lib = state.lib === "custom" ? null : state.lib;
    const prev = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({
        lib: lib || prev.lib,
        icon: lib ? state.icon?.n : prev.icon,
        preset: state.preset,
        duration: state.duration,
        fps: state.fps,
        loops: state.loops,
        color: state.colors.primary,
        sizePct: state.sizePct,
        strokeWidth: state.strokeWidth,
        reverseDraw: state.reverseDraw,
        keyMode: state.keyMode,
        folder: activeFolderId,
      })
    );
  } catch {
    /* ignore */
  }
}

// Puts every control in line with `state` (after loading or resetting).
function syncControls() {
  $("size").value = state.sizePct;
  $("sizeVal").textContent = `${state.sizePct}%`;
  $("stroke").value = state.strokeWidth;
  $("strokeVal").textContent = state.strokeWidth;
  $("duration").value = state.duration;
  $("durVal").textContent = `${state.duration.toFixed(1)} dtk`;
  $("reverse").checked = state.reverseDraw;
  setSeg("loops", state.loops);
  setSeg("fps", state.fps);
  setSeg("keyMode", state.keyMode);
  $("color").value = state.colors.primary.toLowerCase();
  $("colorHex").value = state.colors.primary;
  renderSwatches();
}

function setSeg(id, value) {
  for (const b of $(id).querySelectorAll("button")) {
    const on = b.dataset.v === String(value);
    b.classList.toggle("active", on);
    b.setAttribute("aria-checked", on);
  }
}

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

// The preview can show the icon without the key colour, roughly as it looks after Chroma Key.
function previewSettings() {
  const s = settings();
  return bgMode === "clear" ? { ...s, keyColor: null } : s;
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

// Search words: what was typed, plus English words for Indonesian ones (centang -> check).
function searchTerms(q) {
  const terms = new Set([q]);
  for (const word of q.split(/\s+/)) {
    for (const [id, en] of Object.entries(SYNONYMS)) {
      if (id === word || (word.length >= 3 && id.startsWith(word))) en.forEach((e) => terms.add(e));
    }
  }
  return [...terms];
}

function filteredIcons() {
  const list = libraries[gridLib] || [];
  const q = $("search").value.trim().toLowerCase();
  const cat = $("category").value;
  if (q) {
    const terms = searchTerms(q);
    // Best first: a whole word of the name ("cart" in "shopping-cart"), then part of the name, then a tag.
    const rank = (i) => {
      const words = i.n.split("-");
      if (terms.some((t) => i.n === t)) return 0;
      if (terms.some((t) => words.includes(t) || (t.includes("-") && i.n.includes(t)))) return 1;
      if (terms.some((t) => i.n.includes(t))) return 2;
      if (i.t.some((tag) => terms.some((w) => tag.includes(w)))) return 3;
      return -1;
    };
    return list
      .map((i) => [rank(i), i])
      .filter(([r, i]) => r >= 0 && (!cat || cat === "__popular" || i.c.includes(cat)))
      .sort((a, b) => a[0] - b[0]) // stable sort keeps the library order inside each group
      .map(([, i]) => i);
  }
  if (cat === "__popular") {
    return POPULAR[gridLib].map((n) => list.find((i) => i.n === n)).filter(Boolean);
  }
  return cat ? list.filter((i) => i.c.includes(cat)) : list;
}

let gridLib = "lucide"; // which library the browse grid shows (state.lib can differ after picking from a folder)
function renderGrid() {
  const icons = filteredIcons();
  const folder = activeFolder();
  const inFolder = (n) => folder && folder.icons.some((x) => x.lib === gridLib && x.n === n);
  const grid = $("grid");
  grid.innerHTML = icons
    .slice(0, shown)
    .map(
      (i) =>
        `<button class="icon${state.icon && state.icon.n === i.n && state.lib === gridLib ? " selected" : ""}${inFolder(i.n) ? " in-folder" : ""}" data-name="${i.n}" title="${i.n}">` +
        thumbSvg(gridLib, i.b) +
        `<span>${i.n}</span></button>`
    )
    .join("");
  if (!icons.length) {
    const q = $("search").value.trim();
    const catNote = $("category").value && $("category").value !== "__popular" ? " di kategori ini" : "";
    grid.innerHTML =
      `<div class="empty"><b>Nggak ketemu "${q.replace(/[<&"]/g, "")}"${catNote}.</b><br>` +
      `Coba kata lain (Inggris atau Indonesia), atau coba ini:` +
      `<div class="chip-row">${["check", "arrow", "star", "heart", "cart", "gift", "bell"]
        .map((w) => `<button class="chip" data-q="${w}">${w}</button>`)
        .join("")}</div>` +
      (catNote ? `<div class="chip-row"><button class="chip" data-cat="">Cari di semua kategori</button></div>` : "") +
      `<p style="margin:10px 0 0">Tetap nggak ada? Pakai tab <b>Tempel JSON</b>.</p></div>`;
  }
  $("more").hidden = icons.length <= shown;
  const total = (libraries[gridLib] || []).length;
  $("count").textContent = $("search").value.trim()
    ? `${icons.length} hasil`
    : icons.length === total ? `${total} ikon` : `${icons.length} dari ${total}`;
}

function selectIcon(icon, lib = state.lib) {
  if (!icon) return;
  state.lib = lib;
  $("strokeRow").hidden = lib !== "lucide";
  state.icon = icon;
  prepared = prepareIcon({ lib, name: icon.n, body: icon.b });
  thumb = thumbSvg(lib, icon.b);
  for (const el of $("grid").querySelectorAll(".icon")) el.classList.toggle("selected", el.dataset.name === icon.n && gridLib === lib);
  for (const el of $("fgrid").querySelectorAll(".icon")) el.classList.toggle("selected", el.dataset.name === icon.n && el.dataset.lib === lib);
  updateSaveBtn();
  refreshPresets();
  updateNow();
  save();
  drawCurrent();
}

function showTab(tab) {
  for (const t of document.querySelectorAll(".tab")) {
    t.classList.toggle("active", t.dataset.lib === tab);
    t.setAttribute("aria-selected", t.dataset.lib === tab);
  }
  $("browse").hidden = tab === "paste" || tab === "folders";
  $("paste").hidden = tab !== "paste";
  $("folders").hidden = tab !== "folders";
}

async function switchLibrary(lib, preferName) {
  showTab(lib);
  if (lib === "paste") {
    $("json").focus();
    return; // keep the current icon until a JSON is applied
  }
  if (lib === "folders") {
    renderFolders();
    return; // keep the current icon until one in the folder is clicked
  }
  const keepName = preferName || state.icon?.n;
  const list = await loadLibrary(lib);
  state.lib = lib;
  gridLib = lib;
  fillCategories(list);
  shown = PAGE;
  renderGrid();
  // Keep the same icon when it exists in the other library too (check, star, heart…).
  const same = keepName && list.find((i) => i.n === keepName);
  selectIcon(same || filteredIcons()[0] || list[0], lib);
  updateKeyUi();
}

// ---------- Header above the preview ----------
const LIB_LABEL = { lucide: "Outline", phosphor: "Solid", custom: "Dari JSON" };
function updateNow() {
  updateSaveBtn();
  $("nowIcon").innerHTML = thumb;
  $("nowIcon").style.color = state.colors.primary;
  $("nowName").textContent = state.icon ? state.icon.n : "–";
  const p = getPreset(state.preset);
  const loops = state.loops > 1 ? ` × ${state.loops}` : "";
  $("nowMeta").textContent =
    `${LIB_LABEL[state.lib]} · ${p.label} · ${(state.duration * state.loops).toFixed(1)} dtk${loops} · ${state.fps} fps`;
}

// ---------- Presets (with small looping previews) ----------
function refreshPresets() {
  const outline = prepared ? prepared.outline : state.lib === "lucide";
  // Draw-on presets need an outline icon. If one is selected on a solid icon, fall back to Pop.
  if (!outline && getPreset(state.preset).strokeOnly) state.preset = "pop";
  $("presets").innerHTML = PRESETS.map((p) => {
    const disabled = p.strokeOnly && !outline;
    return (
      `<button class="preset${p.id === state.preset ? " active" : ""}" data-id="${p.id}" ${disabled ? "disabled" : ""}` +
      ` title="${disabled ? `${p.label}: hanya untuk ikon Outline` : `${p.label}: ${p.hint}`}"><span class="mini" aria-hidden="true">${thumb}</span>` +
      `<b>${p.label}</b></button>`
    );
  }).join("");
  // Give the draw-on minis a dash pattern they can animate.
  for (const el of $("presets").querySelectorAll(".mini svg *")) {
    if (["path", "line", "polyline", "polygon", "circle", "ellipse", "rect"].includes(el.localName)) el.setAttribute("pathLength", "1");
  }
  const current = getPreset(state.preset);
  $("presetHint").innerHTML =
    `<b>${current.label}:</b> ${current.hint}.` + (outline ? "" : " <i>Gambar</i> &amp; <i>Pop + Gambar</i> hanya untuk ikon Outline.");
  $("reverseRow").hidden = !current.strokeOnly;
  updateNow();
}

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
function animateMinis(now) {
  for (const btn of $("presets").querySelectorAll(".preset:not(:disabled)")) {
    const svg = btn.querySelector(".mini svg");
    if (!svg) continue;
    const p = getPreset(btn.dataset.id);
    const hold = 0.7; // pause on the finished icon before replaying
    const t = reduceMotion ? 99 : (now / 1000) % (p.repeat ? p.length * 2 : p.length + hold);
    const pose = poseAt(p, t);
    const box = 44;
    svg.style.transform = `translate(${pose.x * box}px, ${pose.y * box}px) rotate(${pose.rotate}deg) scale(${Math.max(0, pose.scale)})`;
    if (p.strokeOnly) {
      const shapes = svg.querySelectorAll("[pathLength]");
      shapes.forEach((el, i) => {
        const local = Math.min(1, Math.max(0, pose.draw * shapes.length - i));
        el.style.strokeDasharray = local >= 1 ? "" : "1 1";
        el.style.strokeDashoffset = local >= 1 ? "" : String(1 - local);
        el.style.visibility = local <= 0.001 ? "hidden" : "";
      });
    }
  }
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
  thumb = `<svg viewBox="${icon.viewBox}" color="currentColor" ${icon.rootAttrs || ""}>${icon.body}</svg>`;
  state.preset = spec.preset;
  state.duration = spec.duration;
  state.fps = spec.fps;
  $("duration").value = spec.duration;
  $("durVal").textContent = `${spec.duration.toFixed(1)} dtk`;
  setSeg("fps", spec.fps);
  $("strokeRow").hidden = true; // pasted SVGs keep their own line thickness
  setColor(spec.primary);
  refreshPresets();
  restart();
  box.hidden = false;
  box.className = "json-errors good";
  box.textContent = "✓ JSON dipakai. Atur ukuran/warna kalau perlu, lalu Download.";
}

// ---------- Preview playback (frame-stepped, same frames as the export) ----------
let playing = true;
let frame = 0;
let busy = false;
let dirty = false; // a redraw was asked while one was running

async function drawCurrent() {
  if (!prepared) return;
  if (busy) {
    dirty = true;
    return;
  }
  busy = true;
  try {
    await renderFrame(canvas, prepared, poseForFrame(frame), previewSettings());
  } finally {
    busy = false;
  }
  const total = totalFrames();
  $("scrub").max = total - 1;
  $("scrub").value = frame;
  $("frameLabel").textContent = `${((frame + 1) / state.fps).toFixed(2)}s · ${frame + 1}/${total}`;
  if (dirty) {
    dirty = false;
    drawCurrent();
  }
}

let lastTick = 0;
function tick(now) {
  if (playing && !exporting && now - lastTick >= 1000 / state.fps) {
    lastTick = now;
    frame = (frame + 1) % totalFrames();
    drawCurrent();
  }
  if (!exporting) animateMinis(now);
  requestAnimationFrame(tick);
}

function restart() {
  frame = 0;
  updateNow();
  save();
  drawCurrent();
}

function setPlaying(on) {
  playing = on;
  $("play").classList.toggle("paused", !on);
}

function step(delta) {
  setPlaying(false);
  const total = totalFrames();
  frame = (frame + delta + total) % total;
  drawCurrent();
}

// ---------- Toast ----------
let toastTimer = 0;
function toast(text, kind = "ok") {
  const el = $("toast");
  el.textContent = text;
  el.className = `toast ${kind}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 4500);
}

function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

// ---------- Export ----------
let exporting = false;

async function download() {
  if (!prepared || exporting) return;
  exporting = true;
  const btn = $("download");
  const label = $("downloadLabel");
  const labelHtml = label.innerHTML;
  btn.disabled = true;
  $("downloadPng").disabled = true;
  const bar = $("progressBar");
  const status = $("status");
  status.className = "status";
  label.textContent = "Menyiapkan…";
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
      onProgress: (done, total) => {
        const pct = Math.round((done / total) * 100);
        bar.style.width = `${pct}%`;
        label.textContent = `Membuat video… ${pct}%`;
      },
      onStatus: (text) => (status.textContent = text),
    });
    const name = `${state.icon.n}_${state.preset}_${key.label.toLowerCase()}.mp4`;
    saveBlob(blob, name);
    status.className = "status ok";
    status.textContent = `✓ Selesai: ${name} · render ${seconds.toFixed(1)} dtk (${method}) · Chroma Key: ${key.label}`;
    if (method !== "WebCodecs") status.textContent += " · Biar lebih cepat, pakai Chrome atau Edge.";
    toast(`✓ MP4 ter-download. Di CapCut: Chroma Key → ${key.label}`);
  } catch (err) {
    console.error(err);
    status.className = "status err";
    status.textContent = `Gagal export: ${err.message || err}. Coba pakai Chrome atau Edge terbaru.`;
    toast("Gagal export. Lihat pesan di bawah tombol Download.", "err");
  } finally {
    exporting = false;
    btn.disabled = false;
    $("downloadPng").disabled = false;
    label.innerHTML = labelHtml;
    bar.style.width = "0";
  }
}

// PNG = the finished icon (end of the animation) on a transparent background.
// Still images keep transparency fine in CapCut, so no Chroma Key is needed for these.
async function downloadPng() {
  if (!prepared || exporting) return;
  const out = document.createElement("canvas");
  out.width = out.height = VIDEO_SIZE;
  const restPose = { scale: 1, x: 0, y: 0, rotate: 0, draw: 1 };
  await renderFrame(out, prepared, restPose, { ...settings(), keyColor: null });
  const blob = await new Promise((res) => out.toBlob(res, "image/png"));
  const name = `${state.icon.n}_${state.colors.primary.slice(1).toLowerCase()}.png`;
  saveBlob(blob, name);
  $("status").className = "status ok";
  $("status").textContent = `✓ Selesai: ${name} (PNG transparan, tanpa animasi)`;
  toast("✓ PNG transparan ter-download. Langsung pakai, tanpa Chroma Key.");
}

// ---------- Colours ----------
function renderSwatches() {
  const folder = activeFolder();
  const brand = folder && folder.colors.length ? folder.colors : null;
  $("swatchLabel").hidden = !brand;
  if (brand) $("swatchLabel").innerHTML = `Warna brand <b>${esc(folder.name)}</b>`;
  $("swatches").innerHTML =
    (brand || SWATCHES)
      .map(
        (c) =>
          `<button class="sw${c === state.colors.primary ? " active" : ""}" data-color="${c}" style="background:${c}" title="${c}" aria-label="Warna ${c}"></button>`
      )
      .join("") +
    (folder && !folder.team && folder.colors.length < LIMITS.colors && !folder.colors.includes(state.colors.primary)
      ? `<button class="add-color" data-add-brand title="Simpan warna ini sebagai warna brand ${esc(folder.name)}">+ brand</button>`
      : "");
}

function setColor(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
    $("colorHex").value = state.colors.primary; // undo a typo
    return;
  }
  state.colors.primary = hex.toUpperCase();
  $("color").value = hex.toLowerCase();
  $("colorHex").value = hex.toUpperCase();
  renderSwatches();
  if (!$("folders").hidden && activeFolder() && !activeFolder().team) renderFolders();
  updateKeyUi();
  updateNow();
  save();
  drawCurrent();
}


// ---------- Folders (per client) ----------
// See js/folders.js for the format. "Folder saya" is kept in this browser, "Folder tim" comes from folders/.
let myFolders = loadMyFolders();
let teamFolders = [];

function allFolders() {
  return [...myFolders, ...teamFolders];
}
function activeFolder() {
  return allFolders().find((f) => f.id === activeFolderId) || null;
}
function storeMine() {
  if (!saveMyFolders(myFolders)) toast("Browser menolak menyimpan folder (mode private / penyimpanan penuh).", "err");
}

// Small question box. Returns the typed text (input mode), true (confirm), or null when cancelled.
function ask({ title, html = "", input = null, ok = "OK", cancel = "Batal", danger = false }) {
  const dlg = $("ask");
  $("askTitle").textContent = title;
  $("askText").innerHTML = html;
  $("askInput").hidden = input === null;
  $("askInput").value = input ?? "";
  $("askOk").textContent = ok;
  $("askOk").classList.toggle("danger", danger);
  $("askCancel").hidden = cancel === null;
  $("askCancel").textContent = cancel || "";
  dlg.returnValue = "";
  dlg.showModal();
  if (input !== null) $("askInput").select();
  return new Promise((resolve) => {
    dlg.addEventListener(
      "close",
      () => {
        if (dlg.returnValue !== "ok") return resolve(null);
        resolve(input === null ? true : $("askInput").value.trim().replace(/\s+/g, " ").slice(0, LIMITS.name));
      },
      { once: true }
    );
  });
}

async function createFolder() {
  const name = await ask({
    title: "Folder baru",
    html: "Misalnya nama klien. Ikon yang sering dipakai klien itu bisa disimpan di sini, lengkap dengan warna brand-nya.",
    input: "",
    ok: "Bikin folder",
  });
  if (!name) return null;
  const folder = { id: newId(), name: uniqueName(name, myFolders), colors: [], icons: [] };
  myFolders.push(folder);
  storeMine();
  setActiveFolder(folder.id);
  toast(`Folder "${folder.name}" dibuat. Klik ☆ Simpan di atas preview untuk menambah ikon.`);
  return folder;
}

function setActiveFolder(id) {
  activeFolderId = id;
  save();
  refreshFolderUi();
}

// Everything that depends on the folders.
function refreshFolderUi() {
  renderFolderSelect();
  if (!$("folders").hidden) renderFolders();
  if (!$("browse").hidden) renderGrid();
  renderSwatches();
  updateSaveBtn();
}

function renderFolderSelect() {
  const opt = (f) => `<option value="${esc(f.id)}"${f.id === activeFolderId ? " selected" : ""}>${esc(f.name)} (${f.icons.length})</option>`;
  $("folderSel").innerHTML =
    (activeFolderId ? "" : `<option value="" selected>Pilih folder…</option>`) +
    (myFolders.length ? `<optgroup label="Folder saya">${myFolders.map(opt).join("")}</optgroup>` : "") +
    (teamFolders.length ? `<optgroup label="Folder tim (dari admin)">${teamFolders.map(opt).join("")}</optgroup>` : "") +
    (activeFolderId ? `<option value="">— Tanpa folder —</option>` : "");
}

async function renderFolders() {
  const folder = activeFolder();
  const info = $("folderInfo");
  const grid = $("fgrid");
  if (!folder) {
    info.innerHTML = "";
    grid.innerHTML =
      `<div class="empty"><b>${myFolders.length || teamFolders.length ? "Pilih folder di atas" : "Belum ada folder"}</b><br>` +
      `Bikin folder untuk tiap klien, lalu simpan ikon yang sering dipakai klien itu. ` +
      `Warna brand-nya juga bisa disimpan.<br><button class="primary" data-new-folder>+ Bikin folder</button></div>`;
    return;
  }
  const colors = folder.colors
    .map((c) =>
      folder.team
        ? `<button class="bc" data-color="${c}" style="background:${c}" title="${c}"></button>`
        : `<button class="bc" data-color="${c}" style="background:${c}" title="${c} (klik untuk pakai)"><span class="x" data-rm-color="${c}" title="Buang warna">×</span></button>`
    )
    .join("");
  info.innerHTML = folder.team
    ? `<p class="muted">📌 Folder tim dari admin. Nggak bisa diubah, tapi bisa disalin ke Folder saya.</p>` +
      (colors ? `<div class="lbl">Warna brand</div><div class="brand-row">${colors}</div>` : "") +
      `<div class="folder-actions"><button class="link-btn" data-act="copy">⧉ Salin ke Folder saya</button>` +
      `<button class="link-btn" data-act="export">⤓ Download file</button></div>`
    : `<div class="lbl">Warna brand</div><div class="brand-row">${colors}` +
      (folder.colors.length < LIMITS.colors && !folder.colors.includes(state.colors.primary)
        ? `<button class="add-color" data-act="add-color" title="Simpan warna yang sedang dipakai (${state.colors.primary})">+ ${state.colors.primary}</button>`
        : "") +
      `</div><div class="folder-actions">` +
      `<button class="link-btn" data-act="rename">✎ Ganti nama</button>` +
      `<button class="link-btn" data-act="export" title="Backup, atau pindah ke komputer lain">⤓ Export</button>` +
      `<button class="link-btn" data-act="publish" title="Minta admin publish folder ini untuk semua editor">📨 Kirim ke admin</button>` +
      `<button class="link-btn danger" data-act="delete">🗑 Hapus</button></div>`;

  if (!folder.icons.length) {
    grid.innerHTML =
      `<div class="empty"><b>Folder masih kosong</b><br>Pilih ikon di tab Outline atau Solid, atur animasi &amp; warnanya, ` +
      `lalu klik <b>☆ Simpan</b> di atas preview (atau tekan S).</div>`;
    return;
  }
  await Promise.all([...new Set(folder.icons.map((i) => i.lib))].map(loadLibrary));
  grid.innerHTML = folder.icons
    .map((f) => {
      const icon = libraries[f.lib].find((i) => i.n === f.n);
      const sel = state.icon && state.icon.n === f.n && state.lib === f.lib;
      const tip = `${f.n} · ${LIB_LABEL[f.lib]}${f.preset ? " · " + getPreset(f.preset).label : ""}${f.color ? " · " + f.color : ""}`;
      return (
        `<button class="icon${sel ? " selected" : ""}${icon ? "" : " missing"}" data-lib="${f.lib}" data-name="${f.n}" title="${esc(icon ? tip : f.n + " (tidak ada di library)")}"` +
        `${f.color ? ` style="color:${f.color}"` : ""}>` +
        (icon ? thumbSvg(f.lib, icon.b) : `<svg viewBox="0 0 24 24"></svg>`) +
        `<span>${f.n}</span>` +
        (folder.team ? "" : `<span class="rm" data-rm role="button" title="Buang dari folder">×</span>`) +
        `</button>`
      );
    })
    .join("");
}

// Picks an icon from the folder, with the animation and colour it was saved with.
function pickFromFolder(lib, name) {
  const folder = activeFolder();
  const saved = folder?.icons.find((i) => i.lib === lib && i.n === name);
  const icon = libraries[lib]?.find((i) => i.n === name);
  if (!saved || !icon) return;
  if (saved.preset) state.preset = saved.preset;
  selectIcon(icon, lib);
  if (saved.color) setColor(saved.color);
  setPlaying(true);
  restart();
}

function isSaved() {
  const folder = activeFolder();
  return Boolean(folder && state.icon && folder.icons.some((i) => i.lib === state.lib && i.n === state.icon.n));
}

function updateSaveBtn() {
  const btn = $("saveBtn");
  const folder = activeFolder();
  const custom = state.lib === "custom";
  btn.hidden = custom; // pasted icons are not in a library, so they can't be kept in a folder
  const saved = isSaved();
  btn.classList.toggle("saved", saved);
  btn.querySelector(".star").textContent = saved ? "★" : "☆";
  $("saveLabel").textContent = saved
    ? `Di ${folder.name}`
    : folder && !folder.team
      ? `Simpan ke ${folder.name}`
      : "Simpan ke folder";
  btn.title = saved ? `Klik untuk buang dari folder ${folder.name} (S)` : "Simpan ikon ini, dengan animasi & warnanya, ke folder (S)";
}

async function toggleSaved() {
  if (!state.icon || state.lib === "custom") return;
  let folder = activeFolder();
  if (folder && folder.team) {
    const go = await ask({
      title: "Folder tim nggak bisa diubah",
      html: `"${esc(folder.name)}" dikelola admin. Simpan ikon ini ke folder baru milikmu?`,
      ok: "Bikin folder baru",
    });
    if (!go) return;
    folder = null;
  }
  if (!folder) folder = await createFolder();
  if (!folder) return;
  const i = folder.icons.findIndex((x) => x.lib === state.lib && x.n === state.icon.n);
  if (i >= 0) {
    folder.icons.splice(i, 1);
    toast(`Dibuang dari ${folder.name}.`);
  } else {
    if (folder.icons.length >= LIMITS.icons) return toast(`Folder sudah penuh (${LIMITS.icons} ikon).`, "err");
    folder.icons.push({ lib: state.lib, n: state.icon.n, preset: state.preset, color: state.colors.primary });
    toast(`★ Disimpan ke ${folder.name}, dengan animasi ${getPreset(state.preset).label} & warna ${state.colors.primary}.`);
    $("saveBtn").classList.remove("pop");
    void $("saveBtn").offsetWidth;
    $("saveBtn").classList.add("pop");
  }
  storeMine();
  refreshFolderUi();
}

function addBrandColor() {
  const folder = activeFolder();
  if (!folder || folder.team || folder.colors.includes(state.colors.primary)) return;
  folder.colors.push(state.colors.primary);
  storeMine();
  refreshFolderUi();
  toast(`Warna ${state.colors.primary} jadi warna brand ${folder.name}.`);
}

function downloadFolder(folder) {
  saveBlob(new Blob([folderJson(folder)], { type: "application/json" }), folderFileName(folder));
}

async function folderAction(act) {
  const folder = activeFolder();
  if (!folder) return;
  if (act === "add-color") addBrandColor();
  else if (act === "rename") {
    const name = await ask({ title: "Ganti nama folder", input: folder.name, ok: "Simpan" });
    if (!name || name === folder.name) return;
    folder.name = uniqueName(name, myFolders.filter((f) => f !== folder));
    storeMine();
    refreshFolderUi();
  } else if (act === "delete") {
    const yes = await ask({
      title: `Hapus folder "${folder.name}"?`,
      html: `${folder.icons.length} ikon di folder ini ikut hilang. Ikonnya sendiri tetap ada di library.<br>Tips: klik <b>Export</b> dulu kalau mau backup.`,
      ok: "Hapus",
      danger: true,
    });
    if (!yes) return;
    myFolders = myFolders.filter((f) => f !== folder);
    storeMine();
    setActiveFolder(null);
    toast(`Folder "${folder.name}" dihapus.`);
  } else if (act === "export") {
    downloadFolder(folder);
    toast(`✓ ${folderFileName(folder)} ter-download. Simpan sebagai backup, atau buka di komputer lain lewat Import.`);
  } else if (act === "publish") {
    if (!folder.icons.length) return toast("Folder masih kosong. Simpan beberapa ikon dulu.", "err");
    downloadFolder(folder);
    await ask({
      title: "Kirim ke admin",
      html:
        `<ol><li>File <code>${esc(folderFileName(folder))}</code> sudah ter-download (cek folder Downloads).</li>` +
        `<li>Kirim file itu ke admin lewat Slack/WA, misalnya: <i>"Tolong publish folder ${esc(folder.name)}"</i>.</li>` +
        `<li>Setelah dipublish, folder ini muncul di <b>Folder tim</b> untuk semua editor.</li></ol>`,
      ok: "Oke",
      cancel: null,
    });
  } else if (act === "copy") {
    const copy = { id: newId(), name: uniqueName(folder.name, myFolders), colors: [...folder.colors], icons: folder.icons.map((i) => ({ ...i })) };
    myFolders.push(copy);
    storeMine();
    setActiveFolder(copy.id);
    toast(`Disalin ke Folder saya sebagai "${copy.name}".`);
  }
}

async function importFolder(file) {
  let result;
  try {
    if (file.size > 500_000) throw new Error("too big");
    result = cleanFolder(JSON.parse(await file.text()));
  } catch {
    result = { ok: false, errors: ["File ini bukan file folder Ku Icon Animator (.json)."] };
  }
  if (!result.ok) {
    await ask({
      title: "File folder ditolak",
      html: `<ul>${result.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>`,
      ok: "Oke",
      cancel: null,
    });
    return;
  }
  const folder = { id: newId(), ...result.folder, name: uniqueName(result.folder.name, myFolders) };
  myFolders.push(folder);
  storeMine();
  setActiveFolder(folder.id);
  showTab("folders");
  renderFolders();
  toast(`✓ Folder "${folder.name}" di-import (${folder.icons.length} ikon).`);
}

$("folderSel").onchange = (e) => setActiveFolder(e.target.value || null);
$("folderNew").onclick = createFolder;
$("saveBtn").onclick = toggleSaved;
$("folderImport").onclick = () => $("folderFile").click();
$("folderFile").onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (file) importFolder(file);
};
$("folderInfo").onclick = (e) => {
  const rm = e.target.closest("[data-rm-color]");
  if (rm) {
    const folder = activeFolder();
    folder.colors = folder.colors.filter((c) => c !== rm.dataset.rmColor);
    storeMine();
    refreshFolderUi();
    return;
  }
  const color = e.target.closest(".bc");
  if (color) return setColor(color.dataset.color);
  const act = e.target.closest("[data-act]");
  if (act) folderAction(act.dataset.act);
};
$("fgrid").onclick = (e) => {
  if (e.target.closest("[data-new-folder]")) return createFolder();
  const btn = e.target.closest(".icon");
  if (!btn) return;
  if (e.target.closest("[data-rm]")) {
    const folder = activeFolder();
    folder.icons = folder.icons.filter((i) => !(i.lib === btn.dataset.lib && i.n === btn.dataset.name));
    storeMine();
    refreshFolderUi();
    return;
  }
  pickFromFolder(btn.dataset.lib, btn.dataset.name);
};

// ---------- Wire up controls ----------
for (const tab of document.querySelectorAll(".tab")) tab.onclick = () => switchLibrary(tab.dataset.lib);
$("search").oninput = () => {
  shown = PAGE;
  renderGrid();
  $("grid").scrollTop = 0;
};
// Enter in the search box picks the first result.
$("search").onkeydown = (e) => {
  if (e.key === "Enter") {
    const first = filteredIcons()[0];
    if (first) selectIcon(first);
  } else if (e.key === "Escape") {
    $("search").value = "";
    renderGrid();
  }
};
$("category").onchange = () => {
  shown = PAGE;
  renderGrid();
  $("grid").scrollTop = 0;
};
$("more").onclick = () => {
  shown += PAGE;
  renderGrid();
};
$("grid").onclick = (e) => {
  const chip = e.target.closest(".chip");
  if (chip) {
    if (chip.dataset.q !== undefined) $("search").value = chip.dataset.q;
    if (chip.dataset.cat !== undefined) $("category").value = chip.dataset.cat;
    shown = PAGE;
    renderGrid();
    return;
  }
  const btn = e.target.closest(".icon");
  if (btn) selectIcon(libraries[gridLib].find((i) => i.n === btn.dataset.name), gridLib);
};
$("presets").onclick = (e) => {
  const btn = e.target.closest(".preset");
  if (!btn || btn.disabled) return;
  state.preset = btn.dataset.id;
  refreshPresets();
  setPlaying(true);
  restart();
};
$("reverse").onchange = (e) => {
  state.reverseDraw = e.target.checked;
  restart();
};
$("color").oninput = (e) => setColor(e.target.value);
$("colorHex").onchange = (e) => {
  const v = e.target.value.trim();
  setColor(v.startsWith("#") ? v : "#" + v);
};
$("size").oninput = (e) => {
  state.sizePct = +e.target.value;
  $("sizeVal").textContent = `${state.sizePct}%`;
  save();
  drawCurrent();
};
$("stroke").oninput = (e) => {
  state.strokeWidth = +e.target.value;
  $("strokeVal").textContent = state.strokeWidth;
  save();
  drawCurrent();
};
$("duration").oninput = (e) => {
  state.duration = +e.target.value;
  $("durVal").textContent = `${state.duration.toFixed(1)} dtk`;
  restart();
};
$("loops").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  state.loops = +b.dataset.v;
  setSeg("loops", state.loops);
  restart();
};
$("fps").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  state.fps = +b.dataset.v;
  setSeg("fps", state.fps);
  restart();
};
$("keyMode").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  state.keyMode = b.dataset.v;
  setSeg("keyMode", state.keyMode);
  updateKeyUi();
  save();
  drawCurrent();
};
$("bgMode").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  bgMode = b.dataset.bg;
  for (const x of $("bgMode").querySelectorAll("button")) {
    x.classList.toggle("active", x === b);
    x.setAttribute("aria-checked", x === b);
  }
  drawCurrent();
};
$("play").onclick = () => setPlaying(!playing);
$("replay").onclick = () => {
  setPlaying(true);
  restart();
};
$("scrub").oninput = (e) => {
  setPlaying(false);
  frame = +e.target.value;
  drawCurrent();
};
$("download").onclick = download;
$("downloadPng").onclick = downloadPng;
$("applyJson").onclick = applyJson;
$("swatches").onclick = (e) => {
  if (e.target.closest("[data-add-brand]")) return addBrandColor();
  const btn = e.target.closest(".sw");
  if (btn) setColor(btn.dataset.color);
};
$("reset").onclick = () => {
  const lib = state.lib;
  Object.assign(state, structuredClone(DEFAULTS), { lib });
  syncControls();
  refreshPresets();
  updateKeyUi();
  restart();
  toast("Pengaturan dikembalikan ke awal.");
};
$("shortcutsBtn").onclick = () => $("shortcuts").showModal();

// Keyboard shortcuts (not while typing in a text box).
document.addEventListener("keydown", (e) => {
  const t = e.target;
  const typing = t.matches("input[type=search], input[type=text], textarea, select");
  if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
  const k = e.key.toLowerCase();
  if (k === " ") {
    e.preventDefault();
    setPlaying(!playing);
  } else if (k === "arrowleft" && t.type !== "range") {
    e.preventDefault();
    step(-1);
  } else if (k === "arrowright" && t.type !== "range") {
    e.preventDefault();
    step(1);
  } else if (k === "r") {
    setPlaying(true);
    restart();
  } else if (k === "/") {
    e.preventDefault();
    if ($("browse").hidden || state.lib !== gridLib) switchLibrary(state.lib === "custom" ? "lucide" : state.lib);
    $("search").focus();
    $("search").select();
  } else if (k === "d") {
    download();
  } else if (k === "s") {
    toggleSaved();
  } else if (k === "p") {
    downloadPng();
  } else if (k === "?") {
    $("shortcuts").showModal();
  }
});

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
loadSaved();
syncControls();
checkEncoder();
updateKeyUi();
renderFolderSelect();
switchLibrary(state.lib, savedIconName).then(() => requestAnimationFrame(tick));
loadTeamFolders().then((list) => {
  teamFolders = list;
  if (activeFolderId && !activeFolder()) activeFolderId = null; // folder was removed meanwhile
  refreshFolderUi();
});
