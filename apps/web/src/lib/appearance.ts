/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Appearance (Cutcrow): Cutcrow is always dark and always Cutcrow orange; the one setting is the
// interface's size. Kept in this machine's storage and applied before the app first renders.

import { COLOR_MODE_STORAGE_KEY } from "@kobalte/core";
import { MAIN_CHANNELS } from "@desktop/main-channels";

import { mainBridge } from "@/lib/ipc";
import { BRAND_ORANGE } from "@/lib/brand";

/** Default is 110%, the window's own 100% being too small for most screens. */
export const SCALES: { id: string; label: string; factor: number }[] = [
  { id: "smaller", label: "Smaller", factor: 0.9 },
  { id: "small", label: "Small", factor: 1.05 },
  { id: "default", label: "Default", factor: 1.1 },
  { id: "large", label: "Large", factor: 1.25 },
];

const ACCENT_KEY = "cutcrow.appearance.accent";
const SCALE_KEY = "cutcrow.appearance.size";
/** Where earlier builds kept the size, under the names they gave it. */
const OLD_SCALE_KEY = "cutcrow.appearance.scale";
const OLD_SCALES: Record<string, string> = { small: "smaller", default: "default", large: "default", larger: "large" };

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private storage: the choice lasts this session.
  }
};

/** The accent the canvas tools draw in (selection outlines, handles, guides, flags). */
export const ACCENT_COLOR = BRAND_ORANGE;

export const storedScale = (): string => {
  const stored = read(SCALE_KEY);
  if (stored && SCALES.some((scale) => scale.id === stored)) return stored;
  // An earlier build's choice, under its new name (its 105% "Default" becomes today's Default).
  const old = read(OLD_SCALE_KEY);
  return (old && OLD_SCALES[old]) ?? "default";
};

/** Sizes the whole interface (the window's zoom), as a big or small screen needs. */
export function applyScale(id: string, save = true): void {
  const scale = SCALES.find((s) => s.id === id) ?? SCALES.find((s) => s.id === "default")!;
  if (window.desktop) {
    void mainBridge.call(MAIN_CHANNELS.WINDOW_SET_ZOOM, { factor: scale.factor }).catch(() => {});
  }
  if (save) write(SCALE_KEY, scale.id);
}

/** Before the first render: dark, orange, and the size chosen last time. */
export function applyStoredAppearance(): void {
  // Earlier builds let the theme and the accent be changed: both are fixed now.
  write(COLOR_MODE_STORAGE_KEY, "dark");
  try {
    localStorage.removeItem(ACCENT_KEY);
  } catch {
    // Nothing stored.
  }
  applyScale(storedScale(), false);
}
