/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

import { Show, createSignal, onCleanup, onMount } from "solid-js";
import { MAIN_CHANNELS } from "@desktop/main-channels";

import { useFullscreenState } from "@/hooks/use-fullscreen-state";
import { mainBridge } from "@/lib/ipc";
import { isLinuxDesktop } from "@/projects";

type Action = "minimize" | "maximize" | "close";

/**
 * Minimize, maximize and close for the frameless Linux window, in the app's own style (as
 * Cutcrow 2.0 drew them), at the right end of the title bar row where Windows has the system's.
 * The row reserves their width with `--titlebar-controls-width`.
 */
export function WindowControls() {
  const isFullscreen = useFullscreenState();
  const [maximized, setMaximized] = createSignal(false);

  onMount(() => {
    if (!isLinuxDesktop()) return;
    void mainBridge.call(MAIN_CHANNELS.WINDOW_IS_MAXIMIZED, undefined).then(setMaximized).catch(() => {});
    onCleanup(mainBridge.handle(MAIN_CHANNELS.WINDOW_MAXIMIZED_CHANGE, ({ maximized }) => setMaximized(maximized)));
  });

  const act = (action: Action) => void mainBridge.call(MAIN_CHANNELS.WINDOW_CONTROL, { action }).catch(() => {});

  const button =
    "grid h-7 w-9 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-ring";

  return (
    <Show when={isLinuxDesktop() && !isFullscreen()}>
      <div
        class="fixed right-0 top-0 z-50 flex h-(--titlebar-height) w-(--titlebar-controls-width) items-center justify-end gap-0.5 pr-2"
        style="-webkit-app-region: no-drag;"
      >
        <button type="button" class={button} aria-label="Minimize" onClick={() => act("minimize")}>
          <svg viewBox="0 0 12 12" class="size-3" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true">
            <path d="M2 6.5H10" stroke-linecap="round" />
          </svg>
        </button>
        <button type="button" class={button} aria-label={maximized() ? "Restore" : "Maximize"} onClick={() => act("maximize")}>
          <Show
            when={maximized()}
            fallback={
              <svg viewBox="0 0 12 12" class="size-3" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true">
                <rect x="2" y="2" width="8" height="8" rx="1.5" />
              </svg>
            }
          >
            <svg viewBox="0 0 12 12" class="size-3" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true">
              <rect x="2" y="4" width="6" height="6" rx="1.25" />
              <path d="M4.5 2.5H8.5A1.25 1.25 0 0 1 9.75 3.75V7.5" stroke-linecap="round" />
            </svg>
          </Show>
        </button>
        <button
          type="button"
          class={`${button} hover:bg-destructive hover:text-white`}
          aria-label="Close"
          onClick={() => act("close")}
        >
          <svg viewBox="0 0 12 12" class="size-3" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true">
            <path d="M3 3L9 9M9 3L3 9" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    </Show>
  );
}
