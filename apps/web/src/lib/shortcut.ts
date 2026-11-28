/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

import type { JSX } from "solid-js";

/** Whether this is a Mac: shortcuts are written the Mac way in the code (⇧⌘D) and shown as such there. */
const isMac = (): boolean =>
  window.desktop ? window.desktop.platform === "darwin" : /mac/i.test(navigator.platform);

const MODIFIERS: Record<string, string> = { "⌃": "Ctrl", "⌘": "Ctrl", "⌥": "Alt", "⇧": "Shift" };
const ORDER = ["Ctrl", "Alt", "Shift"];
const KEYS: Record<string, string> = { "⌫": "Backspace", "⌦": "Delete", "↩": "Enter", "⏎": "Enter", "⎋": "Esc", "⇥": "Tab" };

/**
 * A shortcut as this platform writes it: "⇧⌘D" stays as it is on a Mac and reads "Ctrl+Shift+D"
 * on Windows and Linux. Text that isn't a shortcut passes through.
 */
export function platformShortcut(text: string): string {
  if (isMac()) return text;
  const match = /^([⌃⌘⌥⇧]+)\s*(.*)$/u.exec(text.trim());
  if (!match) return KEYS[text] ?? (MODIFIERS[text] ?? text);
  const mods = [...new Set([...match[1]!].map((symbol) => MODIFIERS[symbol]!))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const key = match[2]!;
  return [...mods, KEYS[key] ?? key].filter(Boolean).join("+");
}

/** `platformShortcut` for whatever a shortcut slot was given: strings are rewritten, anything else kept. */
export function platformShortcutChildren(children: JSX.Element): JSX.Element {
  return typeof children === "string" ? platformShortcut(children) : children;
}
