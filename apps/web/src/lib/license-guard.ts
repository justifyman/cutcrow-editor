/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// While Cutcrow is locked (the trial is over, or a key stopped working), the keyboard reaches only
// the licence screen: no shortcut opens the command palette or acts on the app behind it.
//
// Imported first of all (src/index.tsx), so these listeners are on the window before any of the
// app's own: listeners on the same target and phase run in the order they were added, and
// stopImmediatePropagation only holds back the ones after it.

import { entitlement } from "@/lib/license";

/** Marks the licence screen; keys aimed inside it go through. */
export const LICENSE_GATE_ATTR = "data-license-gate";

let letThrough = false;

const locked = (): boolean => entitlement()?.state === "locked";

function guard(event: KeyboardEvent): void {
  if (letThrough || !locked()) return;
  const gate = document.querySelector(`[${LICENSE_GATE_ATTR}]`);
  if (gate && event.target instanceof Node && gate.contains(event.target)) return;
  event.stopImmediatePropagation();
  event.preventDefault();
}

for (const type of ["keydown", "keyup", "keypress"] as const) window.addEventListener(type, guard, true);

/**
 * Closes whatever dialog or menu was open when the lock came on (the command palette, a picker):
 * left open behind the licence screen, it would keep the keyboard's focus from the key field.
 */
export function closeOpenLayers(): void {
  letThrough = true;
  try {
    for (let i = 0; i < 4; i++) {
      const target = document.activeElement ?? document.body;
      target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    }
  } finally {
    letThrough = false;
  }
}
