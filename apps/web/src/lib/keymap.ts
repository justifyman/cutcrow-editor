/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow: the keys the user moved (Settings → Keyboard), over the editor's own. A binding is
// the engine's spelling (see engine/input/shortcuts.ts): the key, lowercased, then what must be
// held ('mod' for ⌘ / Ctrl, 'shift', 'alt') or must not be ('!shift').

import { createSignal } from "solid-js";

const STORAGE_KEY = "cutcrow.keymap";

const load = (): Record<string, string[]> => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string[]>) : {};
  } catch {
    return {};
  }
};

const [overrides, setOverrides] = createSignal<Record<string, string[]>>(load());

/** The keys moved, by action id. */
export const keymapOverrides = overrides;

export function setBinding(id: string, keys: string[] | null): void {
  const next = { ...overrides() };
  if (keys) next[id] = keys;
  else delete next[id];
  setOverrides(next);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private storage: the change lasts this session.
  }
}

export function resetKeymap(): void {
  setOverrides({});
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing stored.
  }
}

const isMac = (): boolean => (window.desktop ? window.desktop.platform === "darwin" : /mac/i.test(navigator.platform));

/** The binding a key press spells, in the engine's terms; null for a lone modifier. */
export function bindingFromEvent(event: KeyboardEvent): string[] | null {
  if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) return null;
  const key = event.key === " " ? " " : event.key.toLowerCase();
  const mod = isMac() ? event.metaKey : event.ctrlKey;
  return [key, mod ? "mod" : "!mod", event.shiftKey ? "shift" : "!shift", event.altKey ? "alt" : "!alt"];
}

const NAMES: Record<string, string> = {
  " ": "Space",
  arrowleft: "←",
  arrowright: "→",
  arrowup: "↑",
  arrowdown: "↓",
  backspace: "Backspace",
  delete: "Delete",
  enter: "Enter",
  escape: "Esc",
  home: "Home",
  end: "End",
  tab: "Tab",
};

/** A binding as this platform writes it: "⇧⌘Z" on a Mac, "Ctrl+Shift+Z" elsewhere. */
export function formatBinding(keys: readonly string[]): string {
  const held = new Set(keys.filter((key) => !key.startsWith("!")));
  const key = keys.find((entry) => !entry.startsWith("!") && !["mod", "shift", "alt", "meta", "control"].includes(entry)) ?? "";
  const name = NAMES[key] ?? key.toUpperCase();
  const mac = isMac();
  const mods: string[] = [];
  if (held.has("control")) mods.push(mac ? "⌃" : "Ctrl");
  if (held.has("alt")) mods.push(mac ? "⌥" : "Alt");
  if (held.has("shift")) mods.push(mac ? "⇧" : "Shift");
  if (held.has("mod") || held.has("meta")) mods.push(mac ? "⌘" : "Ctrl");
  return mac ? [...mods, name].join("") : [...mods, name].join("+");
}

/** Whether two bindings are the same keys (what must not be held aside). */
export function sameBinding(a: readonly string[], b: readonly string[]): boolean {
  const held = (keys: readonly string[]) => keys.filter((key) => !key.startsWith("!")).sort().join("+");
  return held(a) === held(b);
}

/**
 * What a menu, tooltip or the palette shows for an action: the keys the user moved it to, else
 * the editor's own (`fallback`, written the Mac way, which the caller makes this platform's).
 */
export function shortcutLabel(action: string | undefined, fallback: string): string {
  const moved = action ? overrides()[action] : undefined;
  return moved ? formatBinding(moved) : fallback;
}
