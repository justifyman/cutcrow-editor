/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Brand kits on the renderer's side: the library (kept in the desktop app's data, see
// apps/desktop/src/brand-kits.ts), a project's own kit (its `brand/` folder), and the prompts
// that have the agent make one from a website or a video.

import { createResource, createSignal } from "solid-js";
import { MAIN_CHANNELS } from "@desktop/main-channels";

import { mainBridge } from "@/lib/ipc";

import type { BrandKitSummary } from "@desktop/main-channels";

export type { BrandKitSummary };

/** Bumped whenever the library or a project's kit changes, for everything that shows kits. */
const [revision, setRevision] = createSignal(0);
export const brandKitsRevision = revision;
export const markBrandKitsChanged = () => setRevision((n) => n + 1);

if (window.desktop) {
  mainBridge.handle(MAIN_CHANNELS.BRAND_KITS_CHANGED, () => markBrandKitsChanged());
}

/** The library, newest first, kept fresh. */
export function createBrandKits() {
  return createResource(
    () => (window.desktop ? revision() : null),
    () => mainBridge.call(MAIN_CHANNELS.BRAND_KITS_LIST, undefined).catch(() => [] as BrandKitSummary[]),
    { initialValue: [] },
  );
}

/** A project's own kit, kept fresh. */
export function createProjectBrandKit(dir: () => string | null | undefined) {
  return createResource(
    () => {
      const folder = dir();
      return window.desktop && folder ? { folder, n: revision() } : null;
    },
    ({ folder }) => mainBridge.call(MAIN_CHANNELS.BRAND_KITS_OF_PROJECT, { dir: folder }).catch(() => null),
  );
}

export async function importBrandKit(): Promise<string | null> {
  const id = await mainBridge.call(MAIN_CHANNELS.BRAND_KITS_IMPORT, undefined);
  if (id) markBrandKitsChanged();
  return id;
}

export async function removeBrandKit(id: string): Promise<void> {
  await mainBridge.call(MAIN_CHANNELS.BRAND_KITS_REMOVE, { id });
  markBrandKitsChanged();
}

export async function applyBrandKit(id: string, dir: string): Promise<void> {
  await mainBridge.call(MAIN_CHANNELS.BRAND_KITS_APPLY, { id, dir });
  markBrandKitsChanged();
}

/** "https://" in front if there's no scheme; null if it isn't a web address. */
export function webAddress(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

const VIDEO_FILE = /\.(mp4|m4v|mov|webm|mkv|avi)$/i;
const VIDEO_SITES = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|loom\.com|instagram\.com|x\.com|twitter\.com)$/i;

/** Whether a reference (a link or a file) is a video rather than a website. */
export function isVideoReference(reference: string): boolean {
  if (VIDEO_FILE.test(reference.split(/[?#]/)[0] ?? "")) return true;
  const url = webAddress(reference);
  return url ? VIDEO_SITES.test(new URL(url).hostname) : false;
}

/** How the reference above the home composer is used. */
export type ReferenceUse = "brand" | "inspiration";

/** What the agent is asked to do first with a brand reference: build the kit the work follows. */
export function brandKitPrompt(reference: string): string {
  if (isVideoReference(reference)) {
    return (
      `First build my brand kit from this video: ${reference}. Watch it with the cutcrow tools (filmstrip, grab and transcribe) ` +
      "and write brand/brand.json and brand/BRAND.md in this project, in the shape your brand-extract skill describes: " +
      "the logo (save the clearest frames of it under brand/logos/), the exact colours, the fonts (or their closest Google Fonts), " +
      "the imagery and the voice. Show me what you found in a few lines, then use the kit for everything below."
    );
  }
  return (
    `First build my brand kit from ${reference} with your brand-extract skill: measure its logo, colours, fonts, imagery and voice ` +
    "from the site itself and write them to brand/ in this project. Show me what you found in a few lines, then use the kit " +
    "for everything below."
  );
}

/** What the agent is asked to do with an inspiration reference (`note`: what's known of how it was made). */
export function inspirationPrompt(reference: string, note?: string): string {
  return (
    `Use this as inspiration: ${reference}. Study its structure, pacing, typography, motion and transitions ` +
    "(watch it with filmstrip and grab if it's a video), then make my piece in that spirit, " +
    "in my brand, without copying its content." +
    (note ? `\n\n${note}` : "")
  );
}

/** What the agent is told when the project already has a kit. */
export const FOLLOW_KIT_PROMPT =
  "Follow my brand kit in brand/ (brand.json and BRAND.md): its exact colours, fonts, logo files and voice.";

/** The text sent to the agent: the reference's instructions first, then what the user asked for. */
export function withReference(prompt: string, reference: string | null, use: ReferenceUse, hasKit: boolean, note?: string): string {
  const parts: string[] = [];
  if (reference && use === "brand") parts.push(brandKitPrompt(reference));
  else {
    if (hasKit) parts.push(FOLLOW_KIT_PROMPT);
    if (reference) parts.push(inspirationPrompt(reference, note));
  }
  const ask = prompt.trim();
  if (ask) parts.push(ask);
  else if (reference && use === "brand") parts.push("Then tell me what you'd make first for its launch.");
  return parts.join("\n\n");
}
