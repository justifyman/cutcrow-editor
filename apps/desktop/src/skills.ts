/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Skills (Settings → Skills): folders with a SKILL.md (front matter with a `name` and a
// `description`, then instructions) and whatever scripts or references they need. Cutcrow ships
// a pack of them for launch work and the user adds their own, from a folder or a GitHub link.
//
//   <userData>/skills/plugin/          a Claude Code plugin: the chat's Claude Code loads it
//   <userData>/skills/plugin/skills/   the skills that are on
//   <userData>/skills/off/             the skills that are off
//   <userData>/skills/sources.json     where each came from
//   <userData>/skills/seeded.json      which version of the bundled pack was added
//
// Agents outside the app (the user's own Claude Code or Codex over MCP) are told where the
// skills that are on live, in the MCP server's instructions. Imports never follow symlinks and
// are limited in size; each skill is written to a staging folder and moved into place.

import { app } from "electron";
import { cp, lstat, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";

import type { SkillInfo } from "./main-channels";

const PLUGIN_NAME = "cutcrow-skills";
const PACK_VERSION = "2";
const MAX_FILES = 500;
const MAX_BYTES = 50 * 1024 * 1024;
const MAX_SKILLS = 40;
const MAX_SKILL_MD = 512 * 1024;
const SKIP = new Set([".git", ".github", "node_modules", "__pycache__", ".venv", "__MACOSX", ".DS_Store", "Thumbs.db"]);

const root = (): string => join(app.getPath("userData"), "skills");
export const pluginDir = (): string => join(root(), "plugin");
const onDir = (): string => join(pluginDir(), "skills");
const offDir = (): string => join(root(), "off");

/** The pack bundled with the app: the launch skills and HyperFrames. */
const bundledDir = (): string => (app.isPackaged ? join(process.resourcesPath, "skills") : join(app.getAppPath(), "skills"));

/**
 * Files skills share rather than skills: the animation skills' `kit` (scripts, fonts, its package.json),
 * which each of them finds two folders up from itself, so it goes beside `plugin/skills`.
 */
const bundledKitDir = (): string => (app.isPackaged ? join(process.resourcesPath, "skills-kit") : join(app.getAppPath(), "skills-kit"));

/**
 * Skills fetched from their publisher on first launch rather than shipped: Remotion's official skills
 * have no licence that lets Cutcrow redistribute them, so each user downloads them from GitHub, at a
 * pinned commit. Fetched again only when the pin moves; a user who removes them doesn't get them back.
 */
const DOWNLOADED = [
  {
    key: "remotion",
    link: "github.com/remotion-dev/skills/tree/3e20ac75161bc34468845df714701cc9bf6075f4/skills",
    source: "github.com/remotion-dev/skills @ 3e20ac7 (downloaded by Cutcrow)",
  },
] as const;

/** A skill's id: lowercase letters, digits and dashes, as agents name it. */
export function skillId(name: string): string | null {
  const id = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
  return id || null;
}

type FrontMatter = { name?: string; description?: string };

function frontMatter(text: string): FrontMatter {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
  if (!block) return {};
  const out: FrontMatter = {};
  const lines = block.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const match = /^(name|description):\s*(.*)$/.exec(lines[i]!);
    if (!match) continue;
    let value = match[2]!.trim();
    // `description: |` or `>`: the indented lines below.
    if (value === "|" || value === ">" || value === "") {
      const more: string[] = [];
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1]!)) more.push(lines[++i]!.trim());
      value = more.join(" ");
    }
    out[match[1] as keyof FrontMatter] = value.replace(/^["']|["']$/g, "");
  }
  return out;
}

async function readJson<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return fallback;
  }
}

const sourcesFile = (): string => join(root(), "sources.json");
const seededFile = (): string => join(root(), "seeded.json");

async function setSource(id: string, source: string | null): Promise<void> {
  const sources = await readJson<Record<string, string>>(sourcesFile(), {});
  if (source) sources[id] = source;
  else delete sources[id];
  await mkdir(root(), { recursive: true });
  await writeFile(sourcesFile(), JSON.stringify(sources, null, 2));
}

/** The plugin manifest Claude Code reads (`cutcrow-skills:<skill>`). */
async function writeManifest(): Promise<void> {
  const path = join(pluginDir(), ".claude-plugin", "plugin.json");
  await mkdir(dirname(path), { recursive: true });
  await writeFile(
    path,
    JSON.stringify({ name: PLUGIN_NAME, version: "1.0.0", description: "The skills switched on in Cutcrow (Settings → Skills)." }, null, 2),
  );
}

export async function listSkills(): Promise<SkillInfo[]> {
  const sources = await readJson<Record<string, string>>(sourcesFile(), {});
  const seeded = await readJson<{ skills?: string[] }>(seededFile(), {});
  const included = new Set(seeded.skills ?? []);
  const out: SkillInfo[] = [];
  for (const [dir, enabled] of [[onDir(), true], [offDir(), false]] as const) {
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    const here: SkillInfo[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || skillId(entry.name) !== entry.name) continue;
      const text = await readFile(join(dir, entry.name, "SKILL.md"), "utf8").catch(() => null);
      if (text === null) continue;
      const fm = frontMatter(text);
      here.push({
        id: entry.name,
        name: fm.name || entry.name,
        description: fm.description ?? "",
        enabled,
        source: sources[entry.name] ?? null,
        included: included.has(entry.name) && !!sources[entry.name]?.includes("Cutcrow"),
        path: join(dir, entry.name),
      });
    }
    here.sort((a, b) => a.name.localeCompare(b.name));
    out.push(...here);
  }
  return out;
}

/** A file of a skill being imported. */
type File = { path: string; bytes: Buffer; exec: boolean };

/** Reads a folder (never following links), within the limits. */
async function readFolder(base: string): Promise<File[]> {
  const files: File[] = [];
  let bytes = 0;
  const walk = async (rel: string, depth: number): Promise<void> => {
    if (depth > 8) return;
    for (const entry of await readdir(join(base, rel), { withFileTypes: true })) {
      if (SKIP.has(entry.name)) continue;
      const path = join(base, rel, entry.name);
      const info = await lstat(path);
      if (info.isSymbolicLink()) continue;
      if (info.isDirectory()) await walk(join(rel, entry.name), depth + 1);
      else if (info.isFile()) {
        bytes += info.size;
        if (files.length >= MAX_FILES || bytes > MAX_BYTES) throw new Error("That's too much to import as skills (500 files, 50 MB at most).");
        files.push({ path: join(rel, entry.name), bytes: await readFile(path), exec: (info.mode & 0o111) !== 0 });
      }
    }
  };
  await walk("", 0);
  return files;
}

/**
 * Groups files into skills: the outermost folders with a SKILL.md, each with everything under it
 * (a SKILL.md inside a skill's folder belongs to that skill).
 */
function group(files: File[]): Map<string, File[]> {
  const dirs = files
    .filter((file) => basename(file.path) === "SKILL.md")
    .map((file) => (dirname(file.path) === "." ? "" : dirname(file.path)))
    .sort((a, b) => a.length - b.length);
  const chosen: string[] = [];
  for (const dir of dirs) if (!chosen.some((parent) => parent === "" || dir.startsWith(parent + sep))) chosen.push(dir);
  const groups = new Map<string, File[]>();
  for (const dir of chosen) {
    groups.set(
      dir,
      files
        .filter((file) => dir === "" || file.path.startsWith(dir + sep))
        .map((file) => ({ ...file, path: dir === "" ? file.path : relative(dir, file.path) })),
    );
  }
  return groups;
}

/** Installs the skills found in `files` (replacing ones with the same id); returns their ids. */
async function install(files: File[], source: string, fallback: string): Promise<string[]> {
  const groups = group(files);
  if (groups.size === 0) throw new Error("No skill found there. A skill is a folder with a SKILL.md file in it.");
  if (groups.size > MAX_SKILLS) throw new Error(`That has ${groups.size} skills; ${MAX_SKILLS} at most can be imported at once.`);
  const ready: { id: string; files: File[] }[] = [];
  for (const [dir, list] of groups) {
    const md = list.find((file) => file.path === "SKILL.md");
    if (!md || md.bytes.length > MAX_SKILL_MD) throw new Error(`The SKILL.md in ${dir || fallback} is missing or too big.`);
    const fm = frontMatter(md.bytes.toString("utf8"));
    const id = skillId(fm.name || basename(dir) || fallback);
    if (!id) throw new Error(`The skill in ${dir || fallback} has no usable name.`);
    if (!fm.description) throw new Error(`The skill "${id}" has no description in its SKILL.md.`);
    ready.push({ id, files: list });
  }
  await mkdir(onDir(), { recursive: true });
  for (const { id, files: list } of ready) {
    const staging = join(root(), `.staging-${id}`);
    await rm(staging, { recursive: true, force: true });
    for (const file of list) {
      const target = join(staging, file.path);
      if (!target.startsWith(staging + sep)) continue;
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, file.bytes, { mode: file.exec ? 0o755 : 0o644 });
    }
    // Keep a skill's on/off state when it's replaced.
    const wasOff = await lstat(join(offDir(), id)).then(() => true, () => false);
    await rm(join(onDir(), id), { recursive: true, force: true });
    await rm(join(offDir(), id), { recursive: true, force: true });
    const dest = wasOff ? join(offDir(), id) : join(onDir(), id);
    await mkdir(dirname(dest), { recursive: true });
    await rename(staging, dest);
    await setSource(id, source);
  }
  await writeManifest();
  return ready.map((entry) => entry.id);
}

/** Imports the skills in a folder (a skill, or a folder of them). */
export async function importSkillsFromFolder(folder: string): Promise<string[]> {
  return install(await readFolder(folder), `imported from ${basename(folder)}`, basename(folder));
}

/** "github.com/owner/repo[/tree/ref/path]" → its parts. */
function parseGitHub(link: string): { owner: string; repo: string; ref: string | null; path: string } | null {
  const match = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*))?)?\/?$/i.exec(link.trim());
  if (!match) return null;
  return { owner: match[1]!, repo: match[2]!, ref: match[3] ?? null, path: (match[4] ?? "").replace(/\/SKILL\.md$/i, "") };
}

/** Imports the skills in a GitHub repository (or a folder of one), at its default branch or a ref. */
export async function importSkillsFromGitHub(link: string): Promise<string[]> {
  const parsed = parseGitHub(link);
  if (!parsed) throw new Error("That isn't a GitHub link (github.com/owner/repo, or a folder in one).");
  const api = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`;
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "Cutcrow" };
  const ref = parsed.ref ?? ((await (await fetch(api, { headers })).json()) as { default_branch?: string }).default_branch ?? "main";
  const tree = (await (await fetch(`${api}/git/trees/${encodeURIComponent(ref)}?recursive=1`, { headers })).json()) as {
    tree?: { path: string; type: string; size?: number; mode?: string }[];
    message?: string;
  };
  if (!tree.tree) throw new Error(tree.message ? `GitHub said: ${tree.message}` : "Could not read that repository.");
  const prefix = parsed.path ? parsed.path.replace(/\/$/, "") + "/" : "";
  const blobs = tree.tree.filter((item) => item.type === "blob" && item.path.startsWith(prefix) && !item.path.split("/").some((part) => SKIP.has(part)));
  if (blobs.length > MAX_FILES) throw new Error("That repository is too big to import as skills; link to the skill's folder instead.");
  const files: File[] = [];
  let bytes = 0;
  for (const blob of blobs) {
    bytes += blob.size ?? 0;
    if (bytes > MAX_BYTES) throw new Error("That's too much to import as skills (50 MB at most).");
    const response = await fetch(`https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${encodeURIComponent(ref)}/${blob.path.split("/").map(encodeURIComponent).join("/")}`);
    if (!response.ok) throw new Error(`Could not download ${blob.path} (${response.status}).`);
    files.push({ path: blob.path.slice(prefix.length).split("/").join(sep), bytes: Buffer.from(await response.arrayBuffer()), exec: blob.mode === "100755" });
  }
  return install(files, `github.com/${parsed.owner}/${parsed.repo}${parsed.path ? `/${parsed.path}` : ""}`, parsed.repo);
}

export async function setSkillEnabled(id: string, enabled: boolean): Promise<void> {
  if (skillId(id) !== id) throw new Error("No such skill.");
  const [from, to] = enabled ? [offDir(), onDir()] : [onDir(), offDir()];
  if (!(await lstat(join(from, id)).then(() => true, () => false))) return;
  await mkdir(to, { recursive: true });
  await rm(join(to, id), { recursive: true, force: true });
  await rename(join(from, id), join(to, id));
  await writeManifest();
}

export async function removeSkill(id: string): Promise<void> {
  if (skillId(id) !== id) throw new Error("No such skill.");
  await rm(join(onDir(), id), { recursive: true, force: true });
  await rm(join(offDir(), id), { recursive: true, force: true });
  await setSource(id, null);
}

/**
 * Adds the bundled pack once per pack version: new skills go in on, a newer copy replaces the
 * pack's own (on or off as the user left it), and the user's own skills are never touched.
 */
export async function seedBundledSkills(): Promise<void> {
  const seeded = await readJson<{ version?: string; skills?: string[] }>(seededFile(), {});
  if (seeded.version === PACK_VERSION) return;
  const pack = await readJson<{ skills?: Record<string, string> }>(join(bundledDir(), "..", "skills-licenses", "pack.json"), {});
  const entries = await readdir(bundledDir(), { withFileTypes: true }).catch(() => []);
  const ids: string[] = [];
  const sources = await readJson<Record<string, string>>(sourcesFile(), {});
  for (const entry of entries) {
    if (!entry.isDirectory() || skillId(entry.name) !== entry.name) continue;
    const id = entry.name;
    // A skill of the user's own by the same name stays theirs.
    if (sources[id] && !sources[id].includes("Cutcrow")) continue;
    const off = await lstat(join(offDir(), id)).then(() => true, () => false);
    const dest = off ? join(offDir(), id) : join(onDir(), id);
    await rm(dest, { recursive: true, force: true });
    await mkdir(dirname(dest), { recursive: true });
    await cp(join(bundledDir(), id), dest, { recursive: true });
    await setSource(id, pack.skills?.[id] ?? "included with Cutcrow");
    ids.push(id);
  }
  // The kit is copied over, not replaced: its setup installs node_modules and models into it.
  const kit = join(bundledKitDir(), "kit");
  if (await lstat(kit).then(() => true, () => false)) await cp(kit, join(pluginDir(), "kit"), { recursive: true, force: true });
  await writeManifest();
  await mkdir(root(), { recursive: true });
  await writeFile(seededFile(), JSON.stringify({ version: PACK_VERSION, skills: ids }, null, 2));
}

const downloadedFile = (): string => join(root(), "downloaded.json");

/**
 * Downloads the skills in `DOWNLOADED` that this pin hasn't fetched yet. Offline or refused, it
 * leaves them for the next launch. Returns whether anything new was installed.
 */
export async function downloadPackSkills(): Promise<boolean> {
  const done = await readJson<Record<string, string>>(downloadedFile(), {});
  let changed = false;
  for (const entry of DOWNLOADED) {
    if (done[entry.key] === entry.link) continue;
    try {
      const ids = await importSkillsFromGitHub(entry.link);
      for (const id of ids) await setSource(id, entry.source);
      done[entry.key] = entry.link;
      changed = true;
      await mkdir(root(), { recursive: true });
      await writeFile(downloadedFile(), JSON.stringify(done, null, 2));
    } catch (error) {
      console.error(`[skills] could not download ${entry.key}; trying again next launch`, error);
    }
  }
  return changed;
}

/** The skills that are on, for the agents: what MCP instructions and the chat list. */
export async function enabledSkills(): Promise<SkillInfo[]> {
  return (await listSkills()).filter((skill) => skill.enabled);
}
