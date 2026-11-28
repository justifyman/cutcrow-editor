/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Change cards (Cutcrow): what an agent turn changed in the project, and putting it back. Before
// a turn the host notes every file in the project (and keeps the text of the small text files);
// after it, the difference is the card. Undo writes the text files back as they were, removes
// what the turn added, and restores what it deleted.

import { lstat, mkdir, readdir, readFile, readlink, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join, sep } from "node:path";

import type { FileChange } from "../protocol";

const SKIP_DIRS = new Set(["node_modules", ".git", ".diffusion", "cache", "dist", ".next"]);
const TEXT = /\.(tsx?|jsx?|mjs|cjs|json|md|mdx|ya?ml|css|scss|html?|svg|txt|csv|xml|toml)$/i;
const MAX_TEXT = 1024 * 1024;
const MAX_FILES = 4000;

type Entry = { size: number; mtime: number; text?: string; link?: string };
export type Snapshot = { root: string; files: Map<string, Entry> };

/** Every file in the project (a link as itself), with the text of the small text files. */
export async function snapshotProject(root: string): Promise<Snapshot> {
  const files = new Map<string, Entry>();
  const walk = async (rel: string): Promise<void> => {
    const entries = await readdir(join(root, rel), { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (files.size >= MAX_FILES) return;
      const path = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name) && !(entry.name.startsWith(".") && rel === "")) await walk(path);
        continue;
      }
      const full = join(root, ...path.split("/"));
      const info = await lstat(full).catch(() => null);
      if (!info) continue;
      if (info.isSymbolicLink()) {
        files.set(path, { size: 0, mtime: info.mtimeMs, link: await readlink(full).catch(() => "") });
      } else if (info.isFile()) {
        const keep = TEXT.test(entry.name) && info.size <= MAX_TEXT;
        files.set(path, { size: info.size, mtime: info.mtimeMs, ...(keep ? { text: await readFile(full, "utf8").catch(() => undefined) } : {}) });
      }
    }
  };
  await walk("");
  return { root, files };
}

/** A text's lines, a final newline not counting as another (empty) line. */
const linesOf = (text: string): string[] => (text === "" ? [] : text.replace(/\r?\n$/, "").split("\n"));

/** Lines added and removed between two texts (a rough count: the lines only one side has). */
function lineCounts(before: string, after: string): { added: number; removed: number } {
  const count = (lines: string[]) => {
    const map = new Map<string, number>();
    for (const line of lines) map.set(line, (map.get(line) ?? 0) + 1);
    return map;
  };
  const a = count(linesOf(before));
  const b = count(linesOf(after));
  let added = 0;
  let removed = 0;
  for (const [line, n] of b) added += Math.max(0, n - (a.get(line) ?? 0));
  for (const [line, n] of a) removed += Math.max(0, n - (b.get(line) ?? 0));
  return { added, removed };
}

export type TurnChanges = { changes: FileChange[]; before: Snapshot; after: Snapshot };

/** What changed between `before` and now. */
export async function diffProject(before: Snapshot): Promise<TurnChanges> {
  const after = await snapshotProject(before.root);
  const changes: FileChange[] = [];
  for (const [path, now] of after.files) {
    const was = before.files.get(path);
    if (!was) {
      changes.push({ path, status: "added", ...(now.text !== undefined ? { added: linesOf(now.text).length, removed: 0 } : {}) });
    } else if (was.size !== now.size || was.mtime !== now.mtime || was.link !== now.link) {
      if (was.text !== undefined && now.text !== undefined && was.text === now.text) continue;
      const counts = was.text !== undefined && now.text !== undefined ? lineCounts(was.text, now.text) : null;
      changes.push({ path, status: "modified", ...(counts ?? {}), ...(was.text === undefined && !was.link ? { undoable: false } : {}) });
    }
  }
  for (const [path, was] of before.files) {
    if (!after.files.has(path)) changes.push({ path, status: "deleted", ...(was.text === undefined && !was.link ? { undoable: false } : {}) });
  }
  changes.sort((x, y) => x.path.localeCompare(y.path));
  return { changes, before, after };
}

/** Puts the files a turn touched back as they were before it; returns what couldn't be. */
export async function undoChanges(turn: TurnChanges): Promise<string[]> {
  const failed: string[] = [];
  const full = (path: string) => join(turn.before.root, ...path.split("/"));
  for (const change of turn.changes) {
    const target = full(change.path);
    if (!target.startsWith(turn.before.root + sep) && target !== turn.before.root) continue;
    try {
      if (change.status === "added") {
        await rm(target, { force: true });
        continue;
      }
      const was = turn.before.files.get(change.path);
      if (!was) continue;
      if (was.link !== undefined) {
        await rm(target, { force: true });
        await mkdir(dirname(target), { recursive: true });
        await symlink(was.link, target);
      } else if (was.text !== undefined) {
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, was.text);
      } else {
        failed.push(change.path);
      }
    } catch {
      failed.push(change.path);
    }
  }
  return failed;
}
