/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Inspiration under the home composer (Cutcrow): videos people made by prompting an agent, from
// awesome-opus5-5-videos (MIT; each video belongs to its creator and plays from skillry.dev).
// A card opens the video; "Use as inspiration" hands it, and the prompt it was made from, to the
// prompt above.

import { For, Show, createSignal } from "solid-js";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import data from "@/lib/inspiration-videos.json";

export type InspirationVideo = (typeof data.videos)[number];

const CATEGORIES: Record<string, string> = {
  motion: "Motion graphics",
  explainer: "Explainer",
  "3d": "3D scene",
  interactive: "Interactive",
};

const FIRST = 4;
const MORE = 8;

export const videoUrl = (video: InspirationVideo): string => `${data.videoBase}/${video.slug}/original.mp4`;
const previewUrl = (video: InspirationVideo): string => `${data.videoBase}/${video.slug}/preview.webp`;

export function InspirationVideos(props: { onUse(video: InspirationVideo): void }) {
  const [count, setCount] = createSignal(FIRST);
  const [open, setOpen] = createSignal<InspirationVideo | null>(null);
  const shown = () => data.videos.slice(0, count());

  return (
    <section class="flex w-149 flex-col gap-2" aria-label="Inspiration">
      <p class="px-1 text-xs text-muted-foreground">Inspiration</p>
      <div class="grid grid-cols-4 gap-2">
        <For each={shown()}>
          {(video) => (
            <button
              type="button"
              class="group flex min-w-0 flex-col gap-1 rounded-lg text-left outline-none focus-ring"
              onClick={() => setOpen(video)}
              title={video.title}
            >
              <span class="relative block aspect-video w-full overflow-hidden rounded-md border border-border bg-canvas">
                <img src={previewUrl(video)} alt="" loading="lazy" draggable={false} class="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                <span class="absolute inset-0 grid place-items-center opacity-0 transition-opacity group-hover:opacity-100">
                  <span class="grid size-7 place-items-center rounded-full bg-overlay text-foreground">
                    <Icon name="play" class="size-4" />
                  </span>
                </span>
              </span>
              <span class="min-w-0 truncate px-0.5 text-[11px] leading-4 text-muted-foreground group-hover:text-foreground">@{video.author}</span>
            </button>
          )}
        </For>
      </div>
      <Show when={count() < data.videos.length}>
        <button
          type="button"
          class="self-center px-1 text-xs text-muted-foreground outline-none hover:text-foreground focus-ring"
          onClick={() => setCount((n) => Math.min(data.videos.length, n + MORE))}
        >
          see more
        </button>
      </Show>

      <Dialog open={open() !== null} onOpenChange={(value) => !value && setOpen(null)}>
        <Show when={open()}>
          {(video) => (
            <DialogContent class="flex w-[min(960px,calc(100%-2rem))] max-w-none gap-4 p-4 sm:max-w-none">
              <div class="flex min-w-0 flex-1 items-center justify-center overflow-hidden rounded-md bg-black">
                {/* Always silent: muted, no volume control, and put back to muted if anything unmutes it. */}
                <video
                  src={videoUrl(video())}
                  poster={video().poster}
                  controls
                  controlslist="nodownload noplaybackrate"
                  autoplay
                  muted
                  loop
                  playsinline
                  ref={(element) => {
                    element.muted = true;
                    element.volume = 0;
                  }}
                  onVolumeChange={(event) => {
                    const element = event.currentTarget;
                    if (!element.muted || element.volume !== 0) {
                      element.muted = true;
                      element.volume = 0;
                    }
                  }}
                  class="inspiration-video max-h-[70vh] w-full object-contain"
                />
              </div>
              <div class="flex w-64 shrink-0 flex-col gap-3 pr-6">
                <div class="flex flex-col gap-1">
                  <DialogTitle class="text-sm font-450 text-foreground">@{video().author}</DialogTitle>
                  <p class="text-xxs text-muted-foreground">
                    {[CATEGORIES[video().category], ...video().tags].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div class="flex min-h-0 flex-1 flex-col gap-1">
                  <p class="text-xxs text-muted-foreground">{video().promptPartial ? "Part of the prompt it was made from" : "The prompt it was made from"}</p>
                  <p class="max-h-72 min-h-0 overflow-y-auto whitespace-pre-wrap rounded-md bg-accent p-2 text-[11px] leading-4 text-foreground select-text">
                    {video().prompt}
                  </p>
                </div>
                <div class="flex flex-col gap-1.5">
                  <Button
                    class="w-full"
                    onClick={() => {
                      props.onUse(video());
                      setOpen(null);
                    }}
                  >
                    Use as inspiration
                  </Button>
                  <Button variant="secondary" class="w-full" as="a" href={video().postUrl} target="_blank">
                    Open the original post
                  </Button>
                </div>
                <p class="text-[10px] leading-3.5 text-muted-foreground opacity-70">
                  Video by @{video().author}. From awesome-opus5-5-videos (MIT), played from skillry.dev.
                </p>
              </div>
            </DialogContent>
          )}
        </Show>
      </Dialog>
    </section>
  );
}
