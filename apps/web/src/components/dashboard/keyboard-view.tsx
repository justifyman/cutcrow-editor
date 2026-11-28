/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Settings → Keyboard (Cutcrow, as Cutcrow 2 had it): every editing key, and the way to move it.
// Click a key, press the new one; Esc leaves it as it was.

import { For, Show, createSignal, onCleanup } from "solid-js";

import { Button } from "@/components/ui/button";
import { REBINDABLE_SHORTCUTS } from "@/engine/input/shortcuts";
import { bindingFromEvent, formatBinding, keymapOverrides, resetKeymap, sameBinding, setBinding } from "@/lib/keymap";

import { DashboardDividedStack, DashboardInfoActionRow, DashboardScrollView, DashboardSurfaceSection } from "./shared";

const GROUPS: { title: string; items: [id: string, label: string][] }[] = [
  {
    title: "Edit",
    items: [
      ["undo", "Undo"],
      ["redo", "Redo"],
      ["copy", "Copy"],
      ["cut", "Cut"],
      ["duplicate", "Duplicate"],
      ["delete", "Delete"],
      ["select-all", "Select everything"],
      ["hide", "Hide or show the selection"],
      ["group", "Group"],
      ["ungroup", "Ungroup"],
      ["wrap-scene", "Put the selection in a scene"],
      ["select-parent", "Select the parent"],
      ["bring-front", "Bring to front"],
      ["send-back", "Send to back"],
    ],
  },
  {
    title: "Playback and timeline",
    items: [
      ["split", "Split at the playhead"],
      ["frame-back", "Back a frame"],
      ["frame-forward", "Forward a frame"],
      ["second-back", "Back a second"],
      ["second-forward", "Forward a second"],
      ["selection-start", "To the selection's start"],
      ["selection-end", "To the selection's end"],
      ["timeline-start", "To the start"],
      ["timeline-end", "To the end"],
      ["shuttle-back", "Play backwards (again for faster)"],
      ["stop", "Stop"],
      ["shuttle-forward", "Play forwards (again for faster)"],
    ],
  },
  {
    title: "Tools",
    items: [
      ["tool-move", "Move"],
      ["tool-hand", "Hand"],
      ["tool-scene", "Scene"],
      ["tool-text", "Text"],
      ["tool-rect", "Rectangle"],
      ["tool-ellipse", "Ellipse"],
      ["tool-object-mask", "Object mask"],
    ],
  },
  {
    title: "View",
    items: [
      ["zoom-in", "Zoom in"],
      ["zoom-out", "Zoom out"],
      ["zoom-100", "Actual size"],
      ["zoom-fit", "Fit everything"],
      ["zoom-selection", "Fit the selection"],
    ],
  },
];

const DEFAULTS = new Map(REBINDABLE_SHORTCUTS.map((shortcut) => [shortcut.id, shortcut.keys]));
const LABELS = new Map(GROUPS.flatMap((group) => group.items));

const keysOf = (id: string): readonly string[] => keymapOverrides()[id] ?? DEFAULTS.get(id) ?? [];

/** The other action already on these keys, if any. */
function clashWith(id: string): string | null {
  const keys = keysOf(id);
  for (const other of DEFAULTS.keys()) {
    if (other !== id && sameBinding(keysOf(other), keys)) return LABELS.get(other) ?? other;
  }
  return null;
}

export function DashboardKeyboardView() {
  const [listening, setListening] = createSignal<string | null>(null);

  const onKey = (event: KeyboardEvent) => {
    const id = listening();
    if (!id) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Escape") return setListening(null);
    const keys = bindingFromEvent(event);
    if (!keys) return;
    setListening(null);
    setBinding(id, sameBinding(keys, DEFAULTS.get(id) ?? []) ? null : keys);
  };
  window.addEventListener("keydown", onKey, true);
  onCleanup(() => window.removeEventListener("keydown", onKey, true));

  return (
    <DashboardScrollView>
      <DashboardSurfaceSection title="Keyboard">
        <div class="flex items-center justify-between gap-4">
          <p class="text-xs text-muted-foreground">Click a key, then press the one you want instead. Esc leaves it as it was.</p>
          <Button variant="secondary" disabled={Object.keys(keymapOverrides()).length === 0} onClick={resetKeymap}>
            Reset all
          </Button>
        </div>
      </DashboardSurfaceSection>
      <For each={GROUPS}>
        {(group) => (
          <DashboardSurfaceSection title={group.title}>
            <DashboardDividedStack>
              <For each={group.items}>
                {([id, label]) => (
                  <DashboardInfoActionRow
                    title={label}
                    description={clashWith(id) ? `Same keys as “${clashWith(id)}”.` : undefined}
                    action={
                      <div class="flex shrink-0 items-center gap-1.5">
                        <Show when={keymapOverrides()[id]}>
                          <Button variant="ghost" class="text-muted-foreground" onClick={() => setBinding(id, null)}>
                            Reset
                          </Button>
                        </Show>
                        <Button
                          variant={listening() === id ? "default" : "secondary"}
                          class="min-w-24 font-mono"
                          onClick={() => setListening(listening() === id ? null : id)}
                        >
                          {listening() === id ? "Press a key…" : formatBinding(keysOf(id))}
                        </Button>
                      </div>
                    }
                  />
                )}
              </For>
            </DashboardDividedStack>
          </DashboardSurfaceSection>
        )}
      </For>
    </DashboardScrollView>
  );
}
