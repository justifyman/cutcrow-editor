/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// How hard the model thinks, beside the model picker: a slider from Faster to Deeper, as
// Cutcrow 2 had it. Shown only for a model that takes an effort setting; the pick is remembered
// per model.

import { Show } from "solid-js";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverPortal, PopoverTrigger } from "@/components/ui/popover";
import { Slider, SliderFill, SliderThumb, SliderTrack } from "@/components/ui/slider";
import { cx } from "@/lib/cva";

import type { Effort, ModelRef } from "@diffusionstudio/agent-chat";

import { currentEffort, modelEfforts, setEffort } from "./store";

const LABELS: Record<Effort, string> = {
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
};

export function EffortPicker(props: { model: ModelRef | null; class?: string }) {
  const efforts = () => modelEfforts(props.model);
  /** Where the slider sits: the picked effort, else the model's default, else the middle. */
  const index = () => {
    const current = currentEffort(props.model);
    const at = current ? efforts().indexOf(current) : -1;
    return at >= 0 ? at : Math.floor((efforts().length - 1) / 2);
  };
  const label = () => LABELS[efforts()[index()] ?? "medium"];

  return (
    <Show when={props.model && efforts().length > 1}>
      <Popover placement="top-end">
        <PopoverTrigger<typeof Button>
          aria-label="Effort"
          as={(triggerProps) => (
            <Button
              {...triggerProps}
              variant="ghost"
              title="How hard the model thinks"
              class={cx("text-muted-foreground hover:bg-muted data-[expanded]:bg-muted", props.class)}
            >
              <span class="truncate">{label()}</span>
            </Button>
          )}
        />
        <PopoverPortal>
          <PopoverContent class="flex w-56 flex-col gap-2 rounded-xl px-3 pt-0 pb-3">
            <div class="flex h-8 items-center justify-between text-xs">
              <span class="text-muted-foreground">Effort</span>
              <span class="text-foreground">{label()}</span>
            </div>
            <Slider
              aria-label="Effort"
              value={[index()]}
              minValue={0}
              maxValue={efforts().length - 1}
              step={1}
              getValueLabel={({ values }) => LABELS[efforts()[values[0] ?? 0] ?? "medium"]}
              onChange={([at]) => {
                const effort = efforts()[at ?? 0];
                if (props.model && effort) setEffort(props.model, effort);
              }}
            >
              <SliderTrack>
                <SliderFill />
                <SliderThumb />
              </SliderTrack>
            </Slider>
            <div class="flex justify-between text-[10px] text-muted-foreground">
              <span>Faster</span>
              <span>Deeper</span>
            </div>
          </PopoverContent>
        </PopoverPortal>
      </Popover>
    </Show>
  );
}
