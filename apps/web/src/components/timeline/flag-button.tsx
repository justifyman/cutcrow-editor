/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Flags (Cutcrow): the button among the timeline's controls drops one at the playhead (⇧M does
// too) and opens a small box for its note, what should happen there. On a flag already there,
// it opens that one's box instead. The agent reads them from flags.json.

import { Show, createEffect, createMemo } from "solid-js";
import { useWorld } from "@diffusionstudio/koota-solid";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Tooltip, TooltipContent, TooltipPortal, TooltipTrigger } from "@/components/ui/tooltip";
import { addFlagAtPlayhead, editingFlag, flags, removeFlag, setEditingFlag, updateFlag } from "@/lib/project-notes";
import { formatDuration } from "@/utils/formatters";

export function FlagButton() {
  const world = useWorld();
  const flag = createMemo(() => flags().find((entry) => entry.id === editingFlag()) ?? null);
  let input: HTMLInputElement | undefined;

  createEffect(() => {
    if (flag()) queueMicrotask(() => input?.focus());
  });

  return (
    <div class="relative">
      <Tooltip placement="top">
        <TooltipTrigger<typeof Button>
          as={(triggerProps) => (
            <Button {...triggerProps} variant="ghost" size="icon" onClick={() => void addFlagAtPlayhead(world)} aria-label="Flag">
              <Icon name="flag" />
            </Button>
          )}
        />
        <TooltipPortal>
          <TooltipContent shortcut="⇧M">Flag the playhead for the agent</TooltipContent>
        </TooltipPortal>
      </Tooltip>
      <Show when={flag()}>
        {(current) => (
          <form
            class="absolute bottom-full left-0 z-40 mb-2 flex w-72 flex-col gap-2 rounded-lg border border-border bg-popover p-2 shadow-lg"
            onSubmit={(event) => {
              event.preventDefault();
              void updateFlag(current().id, input?.value ?? "");
              setEditingFlag(null);
            }}
          >
            <p class="px-0.5 text-xs text-muted-foreground">
              Flag at <span class="font-mono text-primary">{formatDuration(current().time)}</span>. What should happen here?
            </p>
            <input
              ref={input}
              value={current().note}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Escape") setEditingFlag(null);
              }}
              placeholder="e.g. cut here, make the logo pop…"
              aria-label="Flag note"
              class="h-7 w-full rounded-md bg-input px-2 text-xs text-foreground outline-none placeholder:text-muted-foreground"
            />
            <div class="flex items-center gap-1">
              <Button type="button" variant="ghost" class="text-destructive" onClick={() => void removeFlag(current().id)}>
                Remove flag
              </Button>
              <span class="flex-1" />
              <Button type="submit">Save</Button>
            </div>
          </form>
        )}
      </Show>
    </div>
  );
}
