// Rebuilds icons/lucide.json and icons/phosphor.json from the npm packages.
// Run this only when you want newer icons. The app itself needs no build step.
//
//   cd tools
//   npm install lucide-static @phosphor-icons/core
//   git clone --depth 1 https://github.com/lucide-icons/lucide.git lucide-repo   (only for Lucide categories)
//   node build-icons.mjs
//
// Each output file is an array of { n: name, c: [categories], t: [search tags], b: "<inner svg markup>" }.

import fs from "node:fs";
import path from "node:path";

const here = path.dirname(new URL(import.meta.url).pathname);
const out = path.join(here, "..", "icons");

// Takes everything between <svg ...> and </svg>, minus comments and extra whitespace.
function innerSvg(svgText) {
  const body = svgText
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/^[\s\S]*?<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "");
  return body.replace(/\s+/g, " ").replace(/>\s+</g, "><").trim();
}

// ---------- Lucide (outline, 24x24, stroke) ----------
const lucideDir = path.join(here, "node_modules", "lucide-static");
const lucideTags = JSON.parse(fs.readFileSync(path.join(lucideDir, "tags.json"), "utf8"));
const lucideRepoIcons = path.join(here, "lucide-repo", "icons");
const lucide = [];
for (const file of fs.readdirSync(path.join(lucideDir, "icons")).sort()) {
  if (!file.endsWith(".svg")) continue;
  const name = file.slice(0, -4);
  let categories = [];
  const meta = path.join(lucideRepoIcons, name + ".json");
  if (fs.existsSync(meta)) categories = (JSON.parse(fs.readFileSync(meta, "utf8")).categories || []).filter((c) => !c.startsWith("$"));
  lucide.push({
    n: name,
    c: categories,
    t: lucideTags[name] || [],
    b: innerSvg(fs.readFileSync(path.join(lucideDir, "icons", file), "utf8")),
  });
}

// ---------- Phosphor (fill weight, 256x256, solid) ----------
const phosphorDir = path.join(here, "node_modules", "@phosphor-icons", "core");
const { icons: phosphorMeta } = await import(path.join(phosphorDir, "dist", "index.mjs"));
const phosphor = [];
for (const icon of phosphorMeta) {
  const file = path.join(phosphorDir, "assets", "fill", icon.name + "-fill.svg");
  if (!fs.existsSync(file)) continue;
  phosphor.push({
    n: icon.name,
    c: icon.categories || [],
    t: (icon.tags || []).filter((t) => !t.startsWith("*")),
    b: innerSvg(fs.readFileSync(file, "utf8")),
  });
}

fs.writeFileSync(path.join(out, "lucide.json"), JSON.stringify(lucide));
fs.writeFileSync(path.join(out, "phosphor.json"), JSON.stringify(phosphor));
console.log(`Lucide: ${lucide.length} icons, Phosphor: ${phosphor.length} icons`);
