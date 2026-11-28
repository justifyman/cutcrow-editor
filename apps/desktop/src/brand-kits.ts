/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Brand kits: a product's logo, colours, fonts, imagery and voice, as the brand-extract skill
// writes them (a `brand/` folder: brand.json, BRAND.md, logos/, imagery/, fonts/). A project's
// kit is its own `brand/` folder, which the agent follows; the library keeps a copy of every kit,
// so a kit made once can start any project.
//
//   <userData>/brand-kits/<id>/   brand.json, BRAND.md, logos/, imagery/, fonts/, screenshot.png
//
// A kit an agent writes into a project is saved to the library on its own. Imports never follow
// symlinks and are limited in size.

import { app, dialog, type BrowserWindow } from "electron";
import { cp, lstat, mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";

import type { BrandKitSummary } from "./main-channels";

const MAX_FILES = 300;
const MAX_BYTES = 80 * 1024 * 1024;
const MAX_JSON = 1024 * 1024;
const MAX_LOGO = 512 * 1024;
const FOLDERS = ["logos", "imagery", "fonts"];
const FILES = ["brand.json", "BRAND.md", "screenshot.png"];

export const libraryRoot = (): string => join(app.getPath("userData"), "brand-kits");

type BrandJson = {
  name?: unknown;
  tagline?: unknown;
  sourceUrl?: unknown;
  logo?: { primary?: unknown } | unknown;
  colors?: unknown;
  typography?: Record<string, { family?: unknown } | undefined>;
  voice?: { adjectives?: unknown };
};

const str = (value: unknown): string => (typeof value === "string" ? value : "");

/** A folder-safe id from a name or a web address: "acme", "linear-app". */
function slug(text: string): string {
  return text.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "brand";
}

async function readBrandJson(path: string): Promise<BrandJson | null> {
  const info = await stat(path).catch(() => null);
  if (!info?.isFile() || info.size > MAX_JSON) return null;
  try {
    const parsed = JSON.parse(await readFile(path, "utf8")) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as BrandJson) : null;
  } catch {
    return null;
  }
}

const MIME: Record<string, string> = { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon" };

async function logoDataUrl(dir: string, relative: string): Promise<string | null> {
  if (!relative || relative.includes("..")) return null;
  const path = join(dir, relative);
  const mime = MIME[extname(path).toLowerCase()];
  const info = await lstat(path).catch(() => null);
  if (!mime || !info?.isFile() || info.size > MAX_LOGO) return null;
  return `data:${mime};base64,${(await readFile(path)).toString("base64")}`;
}

async function summarize(id: string, dir: string): Promise<BrandKitSummary | null> {
  const json = await readBrandJson(join(dir, "brand.json"));
  if (!json) return null;
  const colors = (Array.isArray(json.colors) ? json.colors : [])
    .map((c) => (c && typeof c === "object" ? [str((c as { hex?: unknown }).hex), str((c as { role?: unknown }).role)] : null))
    .filter((c): c is [string, string] => !!c && /^#[0-9a-f]{3,8}$/i.test(c[0]));
  const fonts = Object.values(json.typography ?? {})
    .map((t) => str(t?.family))
    .filter((family, index, all) => family && all.indexOf(family) === index);
  const voice = Array.isArray(json.voice?.adjectives) ? (json.voice.adjectives as unknown[]).map(str).filter(Boolean) : [];
  const primary = json.logo && typeof json.logo === "object" ? str((json.logo as { primary?: unknown }).primary) : "";
  const info = await stat(join(dir, "brand.json")).catch(() => null);
  return {
    id,
    name: str(json.name) || id,
    tagline: str(json.tagline),
    sourceUrl: str(json.sourceUrl),
    colors,
    fonts,
    voice,
    logo: await logoDataUrl(dir, primary).catch(() => null),
    updatedAt: info?.mtimeMs ?? 0,
  };
}

export async function listBrandKits(): Promise<BrandKitSummary[]> {
  const root = libraryRoot();
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const kits = await Promise.all(entries.filter((e) => e.isDirectory()).map((e) => summarize(e.name, join(root, e.name))));
  return kits.filter((kit): kit is BrandKitSummary => kit !== null).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Copies a kit folder's known parts (never symlinks, within the limits) from `from` to `to`. */
async function copyKit(from: string, to: string): Promise<void> {
  let files = 0;
  let bytes = 0;
  const check = async (path: string): Promise<boolean> => {
    const info = await lstat(path).catch(() => null);
    if (!info || info.isSymbolicLink()) return false;
    if (info.isFile()) {
      files += 1;
      bytes += info.size;
      if (files > MAX_FILES || bytes > MAX_BYTES) throw new Error("That brand kit is too big to import.");
    }
    return true;
  };
  const walk = async (rel: string): Promise<void> => {
    for (const entry of await readdir(join(from, rel), { withFileTypes: true }).catch(() => [])) {
      const path = join(from, rel, entry.name);
      if (!(await check(path))) continue;
      if (entry.isDirectory()) await walk(join(rel, entry.name));
    }
  };
  for (const name of FOLDERS) if (await check(join(from, name))) await walk(name);

  const staging = `${to}.importing`;
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  for (const name of FILES) {
    if (await lstat(join(from, name)).then((i) => i.isFile(), () => false)) await cp(join(from, name), join(staging, name));
  }
  for (const name of FOLDERS) {
    if (await lstat(join(from, name)).then((i) => i.isDirectory(), () => false)) {
      await cp(join(from, name), join(staging, name), { recursive: true, verbatimSymlinks: true, filter: async (src) => !(await lstat(src)).isSymbolicLink() });
    }
  }
  await rm(to, { recursive: true, force: true });
  await mkdir(dirname(to), { recursive: true });
  await cp(staging, to, { recursive: true });
  await rm(staging, { recursive: true, force: true });
}

/** The library id for a kit: by its website when it has one, else by its name. */
function kitId(json: BrandJson, fallback: string): string {
  const source = str(json.sourceUrl);
  if (source) {
    try {
      return slug(new URL(source).hostname);
    } catch {
      // Not a web address: fall through to the name.
    }
  }
  return slug(str(json.name) || fallback);
}

/** Saves the kit in `folder` (a `brand/` folder) to the library; returns its id. */
export async function saveToLibrary(folder: string): Promise<string> {
  const json = await readBrandJson(join(folder, "brand.json"));
  if (!json) throw new Error("No brand.json there, or it isn't valid JSON.");
  const id = kitId(json, basename(dirname(folder)));
  await copyKit(folder, join(libraryRoot(), id));
  return id;
}

/** Asks for a brand.json and imports it, with the logos and fonts beside it. Null when cancelled. */
export async function importBrandJson(window: BrowserWindow | null): Promise<string | null> {
  const options = {
    title: "Import a brand kit",
    buttonLabel: "Import",
    properties: ["openFile" as const],
    filters: [{ name: "Brand kit", extensions: ["json"] }],
  };
  const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
  const file = result.filePaths[0];
  if (result.canceled || !file) return null;
  const folder = dirname(file);
  if (basename(file) !== "brand.json") {
    // A kit saved under another name: import it as the folder's brand.json.
    const json = await readBrandJson(file);
    if (!json) throw new Error("That file isn't a brand kit (it isn't valid JSON).");
    const id = kitId(json, basename(file, ".json"));
    const target = join(libraryRoot(), id);
    await rm(target, { recursive: true, force: true });
    await mkdir(target, { recursive: true });
    await cp(file, join(target, "brand.json"));
    for (const name of FOLDERS) {
      if (await lstat(join(folder, name)).then((i) => i.isDirectory(), () => false)) await cp(join(folder, name), join(target, name), { recursive: true, filter: async (src) => !(await lstat(src)).isSymbolicLink() });
    }
    return id;
  }
  return saveToLibrary(folder);
}

export async function removeBrandKit(id: string): Promise<void> {
  if (slug(id) !== id) throw new Error("No such brand kit.");
  await rm(join(libraryRoot(), id), { recursive: true, force: true });
}

/** Puts a library kit into a project as its `brand/` folder (replacing the one it had). */
export async function applyBrandKit(id: string, projectDir: string): Promise<void> {
  if (slug(id) !== id) throw new Error("No such brand kit.");
  const from = join(libraryRoot(), id);
  if (!(await readBrandJson(join(from, "brand.json")))) throw new Error("That brand kit is gone from the library.");
  await copyKit(from, join(projectDir, "brand"));
}

/** The project's own kit (its `brand/brand.json`), summarized, or null. */
export async function projectBrandKit(projectDir: string): Promise<BrandKitSummary | null> {
  return summarize("", join(projectDir, "brand"));
}

/** A kit an agent wrote into a project goes to the library once it has settled. */
const pendingSaves = new Map<string, ReturnType<typeof setTimeout>>();

export function noteBrandFileChanged(projectDir: string, path: string, onSaved: () => void): void {
  if (path !== "brand/brand.json" && !path.startsWith("brand/logos/")) return;
  clearTimeout(pendingSaves.get(projectDir));
  pendingSaves.set(
    projectDir,
    setTimeout(() => {
      pendingSaves.delete(projectDir);
      saveToLibrary(join(projectDir, "brand")).then(onSaved, () => {});
    }, 3000),
  );
}
