/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// The flags dropped on the timeline, kept as a file beside the composition (flags.json: a scene,
// a time and a note each, "cut here?") so any agent reads them, and "fix the parts I flagged"
// works.

import { createSignal } from "solid-js";
import { MAIN_CHANNELS } from "@desktop/main-channels";
import { authoredElement } from "@diffusionstudio/reconciler";
import { Computed, FrameRate, Name, getActiveEntity, setPlayhead, store } from "@diffusionstudio/runtime";

import { mainBridge } from "@/lib/ipc";

import type { Entity, World } from "koota";

export type Flag = {
  id: string;
  /** The scene's id in the project's JSX (or its name, for a scene without one). */
  scene: string;
  /** Seconds from the scene's start. */
  time: number;
  note: string;
};

const [flags, setFlagsSignal] = createSignal<Flag[]>([]);
const [loadedDir, setLoadedDir] = createSignal<string | null>(null);
/** The flag whose note box is open (just dropped, or the one under the playhead). */
const [editingFlag, setEditingFlag] = createSignal<string | null>(null);

export { editingFlag, flags, setEditingFlag };

/** The flags as the timeline draws them: read on every frame, no tracking. */
export let currentFlags: Flag[] = [];

const read = (dir: string, file: "flags.json") =>
  window.desktop ? mainBridge.call(MAIN_CHANNELS.PROJECTS_NOTES_READ, { dir, file }).catch(() => null) : Promise.resolve(null);

function parseFlags(text: string | null): Flag[] {
  if (!text) return [];
  try {
    const parsed = JSON.parse(text) as { flags?: unknown } | unknown[];
    const list = Array.isArray(parsed) ? parsed : Array.isArray((parsed as { flags?: unknown }).flags) ? ((parsed as { flags: unknown[] }).flags) : [];
    return list
      .filter((f): f is Flag => !!f && typeof f === "object" && typeof (f as Flag).time === "number")
      .map((f, i) => ({ id: String(f.id ?? `f${i}`), scene: String(f.scene ?? ""), time: f.time, note: String(f.note ?? "") }))
      .sort((a, b) => a.time - b.time);
  } catch {
    return [];
  }
}

function setFlags(next: Flag[]): void {
  currentFlags = next;
  setFlagsSignal(next);
}

/** Loads the project's flags (on open, and when the file changes on disk). */
export async function loadProjectNotes(dir: string): Promise<void> {
  const flagsText = await read(dir, "flags.json");
  setLoadedDir(dir);
  setFlags(parseFlags(flagsText));
}

export function clearProjectNotes(): void {
  setLoadedDir(null);
  setFlags([]);
  setEditingFlag(null);
}

const FLAGS_HEADER =
  "Flags the user dropped on Cutcrow's timeline: a scene (its id, or its name), a time in seconds from the scene's start, and a note. Read them when asked about \"the parts I flagged\".";

async function saveFlags(next: Flag[]): Promise<void> {
  setFlags([...next].sort((a, b) => a.time - b.time));
  const dir = loadedDir();
  if (!dir) return;
  const text = JSON.stringify({ about: FLAGS_HEADER, flags: currentFlags }, null, 2) + "\n";
  await mainBridge.call(MAIN_CHANNELS.PROJECTS_NOTES_WRITE, { dir, file: "flags.json", text });
}

/** The id a scene carries in the project's JSX, which is what flags name it by. */
export function sceneKey(scene: Entity): string {
  const id = authoredElement(scene)?.props.id;
  return typeof id === "string" && id ? id : scene.get(Name)?.value || "scene";
}

const seconds = (world: World, scene: Entity): number =>
  (store(world, Computed).localTime[scene.id()] ?? 0) / (world.get(FrameRate)?.value ?? 30);

/**
 * Drops a flag where the playhead is, in the active scene, and opens its note box. With a flag
 * already there, opens that one's instead. Returns the flag, or null without a scene.
 */
export async function addFlagAtPlayhead(world: World, note = ""): Promise<Flag | null> {
  const scene = getActiveEntity(world);
  if (!scene) return null;
  const time = Math.round(seconds(world, scene) * 100) / 100;
  const key = sceneKey(scene);
  const fps = world.get(FrameRate)?.value ?? 30;
  const existing = currentFlags.find((flag) => flag.scene === key && Math.abs(flag.time - time) < 1 / fps);
  if (existing) {
    setEditingFlag(existing.id);
    return existing;
  }
  const flag: Flag = { id: `f${Date.now().toString(36)}`, scene: key, time, note };
  await saveFlags([...currentFlags, flag]);
  setEditingFlag(flag.id);
  return flag;
}

export function updateFlag(id: string, note: string): Promise<void> {
  return saveFlags(currentFlags.map((flag) => (flag.id === id ? { ...flag, note } : flag)));
}

export function removeFlag(id: string): Promise<void> {
  if (editingFlag() === id) setEditingFlag(null);
  return saveFlags(currentFlags.filter((flag) => flag.id !== id));
}

/** Moves the playhead to a flag (when it's in the active scene). */
export function seekToFlag(world: World, flag: Flag): void {
  const scene = getActiveEntity(world);
  if (!scene || sceneKey(scene) !== flag.scene) return;
  setPlayhead(world, scene, Math.round(flag.time * (world.get(FrameRate)?.value ?? 30)));
}
