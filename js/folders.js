// FOLDERS (per client)
// ====================
// Editors keep their own folders of icons, for example one per client. A folder holds:
//   name     "Klien A"
//   colors   the client's brand colours (shown as the quick colour buttons)
//   icons    [{ lib: "lucide" | "phosphor", n: "check", preset: "pop", color: "#FF3B5C" }]
//            preset and colour are the settings the icon was saved with, applied when it is picked.
//
// "Folder saya" lives in this browser (localStorage). A folder can be exported as a .json file,
// for a backup or to send to the admin. The admin publishes it for everyone by putting the file in
// folders/ and listing it in folders/index.json: it then shows up as "Folder tim" (read-only).
//
// File format (version 1):
//   { "kuFolder": 1, "name": "Klien A", "colors": ["#E4002B"], "icons": [{ "lib": "lucide", "n": "check", "preset": "pop", "color": "#E4002B" }] }
// Files are checked here before use, the same way pasted JSON is: anything unexpected is rejected.

import { PRESETS } from "./presets.js";

const STORE_KEY = "ku-icon-animator:folders:v1";
const LIBS = ["lucide", "phosphor"];
const HEX = /^#[0-9A-F]{6}$/i;
export const LIMITS = { name: 40, colors: 12, icons: 300 };

// Checks folder data (from a file, the team list or storage). Returns { ok, folder } or { ok: false, errors }.
export function cleanFolder(data) {
  const errors = [];
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, errors: ["Isi file bukan folder ikon."] };
  if ("kuFolder" in data && data.kuFolder !== 1) errors.push("Versi file folder tidak dikenal.");
  const name = typeof data.name === "string" ? data.name.trim().replace(/\s+/g, " ") : "";
  if (!name) errors.push('Folder harus punya "name".');
  if (name.length > LIMITS.name) errors.push(`Nama folder maksimal ${LIMITS.name} huruf.`);

  const colors = [];
  if (data.colors !== undefined && !Array.isArray(data.colors)) errors.push('"colors" harus berupa daftar.');
  for (const c of Array.isArray(data.colors) ? data.colors : []) {
    if (typeof c !== "string" || !HEX.test(c)) errors.push(`Warna "${String(c).slice(0, 20)}" bukan kode warna #RRGGBB.`);
    else if (!colors.includes(c.toUpperCase())) colors.push(c.toUpperCase());
  }
  if (colors.length > LIMITS.colors) errors.push(`Maksimal ${LIMITS.colors} warna brand.`);

  const icons = [];
  if (!Array.isArray(data.icons)) errors.push('"icons" harus berupa daftar.');
  for (const i of Array.isArray(data.icons) ? data.icons : []) {
    if (!i || typeof i !== "object" || !LIBS.includes(i.lib) || typeof i.n !== "string" || !/^[a-z0-9-]{1,60}$/.test(i.n)) {
      errors.push(`Ikon tidak valid: ${JSON.stringify(i).slice(0, 60)}`);
      continue;
    }
    if (i.preset !== undefined && !PRESETS.some((p) => p.id === i.preset)) errors.push(`Animasi "${String(i.preset).slice(0, 20)}" tidak dikenal.`);
    if (i.color !== undefined && (typeof i.color !== "string" || !HEX.test(i.color))) errors.push(`Warna ikon "${String(i.color).slice(0, 20)}" tidak valid.`);
    if (icons.some((x) => x.lib === i.lib && x.n === i.n)) continue; // duplicate, skip quietly
    const icon = { lib: i.lib, n: i.n };
    if (i.preset !== undefined) icon.preset = i.preset;
    if (i.color !== undefined) icon.color = String(i.color).toUpperCase();
    icons.push(icon);
  }
  if (icons.length > LIMITS.icons) errors.push(`Maksimal ${LIMITS.icons} ikon per folder.`);

  if (errors.length) return { ok: false, errors: errors.slice(0, 8) };
  return { ok: true, folder: { name, colors, icons } };
}

// ---------- Folder saya (this browser) ----------
export function loadMyFolders() {
  try {
    const list = JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
    return list
      .map((f) => {
        const r = cleanFolder(f);
        return r.ok && typeof f.id === "string" ? { id: f.id, ...r.folder } : null;
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

// Returns false when the browser refuses to store (private mode, storage full).
export function saveMyFolders(list) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function newId() {
  return "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// A name that is not taken yet: "Klien A", "Klien A (2)"…
export function uniqueName(name, list) {
  const taken = new Set(list.map((f) => f.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name.slice(0, LIMITS.name - 5)} (${n})`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

// ---------- Folder tim (published by the admin in folders/) ----------
export async function loadTeamFolders() {
  try {
    const res = await fetch("folders/index.json", { cache: "no-cache" });
    if (!res.ok) return [];
    const { folders = [] } = await res.json();
    const out = [];
    for (const file of folders) {
      if (typeof file !== "string" || !/^[a-z0-9._-]+\.json$/i.test(file)) continue;
      try {
        const r = cleanFolder(await (await fetch(`folders/${file}`, { cache: "no-cache" })).json());
        if (r.ok) out.push({ id: `team:${file}`, team: true, ...r.folder });
        else console.warn(`folders/${file} ditolak:`, r.errors);
      } catch (err) {
        console.warn(`folders/${file} tidak bisa dibaca:`, err);
      }
    }
    return out;
  } catch {
    return [];
  }
}

// ---------- Files ----------
export function folderJson(folder) {
  return JSON.stringify({ kuFolder: 1, name: folder.name, colors: folder.colors, icons: folder.icons }, null, 2) + "\n";
}

// "Klien A / Promo" -> "klien-a-promo.json"
export function folderFileName(folder) {
  const slug = folder.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${slug || "folder"}.json`;
}
