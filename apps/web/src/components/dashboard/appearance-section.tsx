/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

import { For, createSignal } from "solid-js";

import { cx } from "@/lib/cva";
import { SCALES, applyScale, storedScale } from "@/lib/appearance";

import { DashboardDividedStack, DashboardInfoActionRow, DashboardSurfaceSection } from "./shared";

/** A row of choices in the style of the editor's segmented controls. */
function Choices<T extends string>(props: { value: T; options: { id: T; label: string }[]; onChange: (id: T) => void }) {
  return (
    <div class="flex shrink-0 items-center gap-0.5 rounded-md bg-input p-0.5" role="radiogroup">
      <For each={props.options}>
        {(option) => (
          <button
            type="button"
            role="radio"
            aria-checked={props.value === option.id}
            class={cx(
              "h-6 rounded-sm px-2.5 text-xs outline-none transition-colors focus-ring",
              props.value === option.id ? "bg-secondary-hover text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => props.onChange(option.id)}
          >
            {option.label}
          </button>
        )}
      </For>
    </div>
  );
}

/** Settings → Appearance (Cutcrow): the interface's size. */
export function DashboardAppearanceSection() {
  const [scale, setScale] = createSignal(storedScale());

  return (
    <DashboardSurfaceSection title="Appearance">
      <DashboardDividedStack>
        <DashboardInfoActionRow
          title="Interface size"
          description="Everything larger or smaller, for the screen you're on."
          action={
            <Choices
              value={scale()}
              options={SCALES.map((s) => ({ id: s.id, label: s.label }))}
              onChange={(id) => {
                setScale(id);
                applyScale(id);
              }}
            />
          }
        />
      </DashboardDividedStack>
    </DashboardSurfaceSection>
  );
}
