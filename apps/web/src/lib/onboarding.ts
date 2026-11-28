/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow: whether the onboarding is showing, kept apart from its component so everything that
// opens it (Settings → General, an empty chat) and the onboarding itself share one switch, even
// after the component's file is edited and hot-reloaded.

import { createSignal } from "solid-js";

const DONE_KEY = "cutcrow.onboarding";

const finishedBefore = (): boolean => {
  try {
    return localStorage.getItem(DONE_KEY) === "done";
  } catch {
    return false;
  }
};

const [open, setOpen] = createSignal(!!window.desktop && !finishedBefore());

/** Whether the onboarding is showing: on the first launch, then whenever it's opened again. */
export const onboardingOpen = open;

/** Opens the onboarding again (Settings → General, or an empty chat with no agent). */
export function openOnboarding(): void {
  setOpen(true);
}

/** Closes it, remembering it was seen. */
export function finishOnboarding(): void {
  setOpen(false);
  try {
    localStorage.setItem(DONE_KEY, "done");
  } catch {
    // Shown again next time; nothing else depends on it.
  }
}
