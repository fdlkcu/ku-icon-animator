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
  const list = libraries[state.lib] || [];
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
  const total = (libraries[state.lib] || []).length;
  $("count").textContent = $("search").value.trim()
    ? `${icons.length} hasil`
    : icons.length === total ? `${total} ikon` : `${icons.length} dari ${total}`;
}

function selectIcon(icon) {
  if (!icon) return;
  state.icon = icon;
  prepared = prepareIcon({ lib: state.lib, name: icon.n, body: icon.b });
  thumb = thumbSvg(state.lib, icon.b);
  for (const el of $("grid").querySelectorAll(".icon")) el.classList.toggle("selected", el.dataset.name === icon.n);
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
  $("browse").hidden = tab === "paste";
  $("paste").hidden = tab !== "paste";
}

async function switchLibrary(lib, preferName) {
  showTab(lib);
  if (lib === "paste") {
    $("json").focus();
    return; // keep the current icon until a JSON is applied
  }
  const keepName = preferName || state.icon?.n;
  state.lib = lib;
  $("strokeRow").hidden = lib !== "lucide";
  const list = await loadLibrary(lib);
  fillCategories(list);
  shown = PAGE;
  renderGrid();
  // Keep the same icon when it exists in the other library too (check, star, heart…).
  const same = keepName && list.find((i) => i.n === keepName);
  selectIcon(same || filteredIcons()[0] || list[0]);
  updateKeyUi();
}

// ---------- Header above the preview ----------
const LIB_LABEL = { lucide: "Outline", phosphor: "Solid", custom: "Dari JSON" };
function updateNow() {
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
  $("swatches").innerHTML = SWATCHES.map(
    (c) =>
      `<button class="sw${c === state.colors.primary ? " active" : ""}" data-color="${c}" style="background:${c}" title="${c}" aria-label="Warna ${c}"></button>`
  ).join("");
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
  updateKeyUi();
  updateNow();
  save();
  drawCurrent();
}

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
  if (btn) selectIcon(libraries[state.lib].find((i) => i.n === btn.dataset.name));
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
  if (typing || e.ctrlKey || e.metaKey || e.altKey || $("shortcuts").open) return;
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
    if (state.lib === "custom") switchLibrary("lucide");
    else if ($("browse").hidden) showTab(state.lib);
    $("search").focus();
    $("search").select();
  } else if (k === "d") {
    download();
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
switchLibrary(state.lib, savedIconName).then(() => requestAnimationFrame(tick));
