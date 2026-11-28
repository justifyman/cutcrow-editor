/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// The bar above the home composer: a reference for the agent (your website or app link, or a
// video) and a brand kit from the library. A reference becomes the brand kit the work follows,
// or the inspiration it takes after; the prompt below says what to make with it.

import { For, Show, createSignal } from "solid-js";
import { toast } from "somoto";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuGroupLabel,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { KitLogo, KitSwatches } from "@/components/brand-kits/brand-kits";
import { createBrandKits, importBrandKit, type ReferenceUse } from "@/lib/brand-kits";
import { cx } from "@/lib/cva";

type ReferenceBarProps = {
  reference: string;
  onReference(value: string): void;
  use: ReferenceUse;
  onUse(use: ReferenceUse): void;
  kitId: string | null;
  onKit(id: string | null): void;
};

export function ReferenceBar(props: ReferenceBarProps) {
  const [kits] = createBrandKits();
  const [dragging, setDragging] = createSignal(false);
  const kit = () => kits().find((entry) => entry.id === props.kitId) ?? null;

  const importJson = async () => {
    try {
      const id = await importBrandKit();
      if (id) props.onKit(id);
    } catch (error) {
      toast.error("Could not import the brand kit", { description: (error as Error).message });
    }
  };

  // A video dropped on the bar is the reference.
  const handleDrop = (event: DragEvent) => {
    const file = event.dataTransfer?.files?.[0];
    setDragging(false);
    if (!file || !window.desktop) return;
    event.preventDefault();
    event.stopPropagation();
    props.onReference(window.desktop.getPathForFile(file));
  };

  return (
    <div
      class="flex min-w-0 flex-1 items-center gap-1"
      classList={{ "rounded-md ring-1 ring-primary": dragging() }}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <span class="h-4 w-px shrink-0 bg-border-strong" aria-hidden="true" />
      <input
        value={props.reference}
        onInput={(event) => props.onReference(event.currentTarget.value)}
        onKeyDown={(event) => event.stopPropagation()}
        placeholder={props.kitId ? "Add a video you like, for inspiration" : "Paste your website or a video to pull your brand kit, or one you like for inspiration"}
        aria-label="Your website, app link or a video"
        class="h-7 min-w-0 flex-1 bg-transparent px-1.5 text-xs text-foreground outline-none placeholder:text-muted-foreground"
      />
      <Show when={props.reference.trim()}>
        <div class="flex shrink-0 items-center gap-0.5 rounded-md bg-input p-0.5" role="radiogroup" aria-label="Use it as">
          <For each={[{ id: "brand" as const, label: "Brand kit" }, { id: "inspiration" as const, label: "Inspiration" }]}>
            {(option) => (
              <button
                type="button"
                role="radio"
                aria-checked={props.use === option.id}
                class={cx(
                  "h-5 rounded-sm px-1.5 text-[10px] outline-none transition-colors focus-ring",
                  props.use === option.id ? "bg-secondary-hover text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => props.onUse(option.id)}
              >
                {option.label}
              </button>
            )}
          </For>
        </div>
      </Show>
      <DropdownMenu placement="bottom-end">
        <Tooltip>
          <TooltipTrigger
            as={DropdownMenuTrigger}
            class="flex h-7 shrink-0 items-center gap-1 rounded-md px-1 text-xs text-muted-foreground outline-none hover:bg-accent hover:text-foreground data-[expanded]:bg-accent"
            aria-label="Brand kit"
          >
            <Show when={kit()} fallback={<Icon name="brand-kit" />}>
              {(chosen) => (
                <>
                  <KitLogo kit={chosen()} size={18} />
                  <span class="max-w-24 truncate">{chosen().name}</span>
                </>
              )}
            </Show>
          </TooltipTrigger>
          <TooltipContent>{kit() ? `Following ${kit()!.name}` : "Use a brand kit"}</TooltipContent>
        </Tooltip>
        <DropdownMenuPortal>
          <DropdownMenuContent class="w-60">
            <DropdownMenuGroup>
              <DropdownMenuGroupLabel>The new project follows</DropdownMenuGroupLabel>
              <DropdownMenuItem onSelect={() => props.onKit(null)}>
                <span class="min-w-0 flex-1 truncate">No brand kit</span>
                <Show when={!props.kitId}>
                  <Icon name="confirm-check" />
                </Show>
              </DropdownMenuItem>
              <For each={kits()}>
                {(entry) => (
                  <DropdownMenuItem onSelect={() => props.onKit(entry.id)}>
                    <KitLogo kit={entry} size={18} />
                    <span class="min-w-0 flex-1 truncate">{entry.name}</span>
                    <Show when={props.kitId === entry.id} fallback={<KitSwatches colors={entry.colors} max={4} />}>
                      <Icon name="confirm-check" />
                    </Show>
                  </DropdownMenuItem>
                )}
              </For>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void importJson()}>Import a brand.json…</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenu>
    </div>
  );
}
