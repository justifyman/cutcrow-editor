/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useTimeline } from '@/context/timeline';
import { TIMELINE_PADDING_LEFT, TIMELINE_RESOLUTION_RANGE, type TimelineViewport } from '@/engine/timeline';

// Pixels per frame at each end of the zoom, as the wheel holds it.
const MIN_RESOLUTION = 1 / TIMELINE_RESOLUTION_RANGE[1];
const MAX_RESOLUTION = 1 / TIMELINE_RESOLUTION_RANGE[0];

/** Zoom to slider position (0 zoomed out, 1 zoomed in) and back, on a log scale so each step feels alike. */
const toSlider = (resolution: number) => Math.log(resolution / MIN_RESOLUTION) / Math.log(MAX_RESOLUTION / MIN_RESOLUTION);
const fromSlider = (t: number) => MIN_RESOLUTION * Math.pow(MAX_RESOLUTION / MIN_RESOLUTION, Math.min(1, Math.max(0, t)));

const sameView = (a: TimelineViewport | null, b: TimelineViewport | null) =>
  a === b ||
  (a !== null && b !== null && a.resolution === b.resolution && a.scrollX === b.scrollX && a.width === b.width && a.duration === b.duration);

/**
 * The stretch of the timeline the scrollbar covers, in frames: from where it
 * starts (a padding before frame 0) to the scene's end and the same padding
 * after it, or further if the view is already past that.
 */
function scrollRange(view: TimelineViewport) {
  const visible = view.width / view.resolution;
  const lo = -TIMELINE_PADDING_LEFT / view.resolution;
  const hi = Math.max(view.duration + TIMELINE_PADDING_LEFT / view.resolution, view.scrollX + visible);
  return { lo, hi, visible };
}

/**
 * Along the bottom of the timeline: a scrollbar showing which part of the
 * scene is on screen (drag it, or click the track to jump), then Fit and a
 * zoom slider. The wheel still scrolls and Ctrl/⌘-wheel still zooms; this is
 * for seeing where you are and getting everything in view in one click.
 */
export function TimelineViewBar() {
  const timeline = useTimeline();
  const [view, setView] = createSignal<TimelineViewport | null>(null, { equals: sameView });

  // The view lives in the engine's store, which nothing observes: read it each frame.
  let raf = 0;
  const poll = () => {
    setView(timeline.getView());
    raf = requestAnimationFrame(poll);
  };
  onMount(poll);
  onCleanup(() => cancelAnimationFrame(raf));

  let track: HTMLDivElement | undefined;
  let zoomTrack: HTMLDivElement | undefined;

  const thumb = () => {
    const v = view();
    if (!v) return { left: 0, width: 1, all: true };
    const { lo, hi, visible } = scrollRange(v);
    const span = hi - lo;
    const width = Math.min(1, visible / span);
    return { left: Math.min(1 - width, Math.max(0, (v.scrollX - lo) / span)), width, all: width >= 0.999 };
  };

  /** Drags with the pointer captured, calling `move` with the horizontal travel in pixels. */
  const drag = (event: PointerEvent, move: (dx: number) => void) => {
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const onMove = (e: PointerEvent) => move(e.clientX - startX);
    const onUp = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
    };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  const onThumbDown = (event: PointerEvent) => {
    const v = view();
    if (!v || !track) return;
    const { lo, hi } = scrollRange(v);
    const span = hi - lo; // held for the drag, so the thumb tracks the pointer
    const startScroll = v.scrollX;
    const trackWidth = track.clientWidth;
    drag(event, (dx) => timeline.scrollToFrame(startScroll + (dx / trackWidth) * span));
  };

  /** A click on the track beside the thumb centres the view there. */
  const onTrackDown = (event: PointerEvent) => {
    const v = view();
    if (!v || !track || event.target !== track) return;
    const { lo, hi, visible } = scrollRange(v);
    const rect = track.getBoundingClientRect();
    const at = lo + ((event.clientX - rect.left) / rect.width) * (hi - lo);
    timeline.scrollToFrame(at - visible / 2);
  };

  const zoomFromPointer = (clientX: number) => {
    if (!zoomTrack) return;
    const rect = zoomTrack.getBoundingClientRect();
    timeline.zoomTo(fromSlider((clientX - rect.left) / rect.width));
  };

  const onZoomDown = (event: PointerEvent) => {
    zoomFromPointer(event.clientX);
    const startX = event.clientX;
    drag(event, (dx) => zoomFromPointer(startX + dx));
  };

  const zoomStep = (factor: number) => {
    const v = view();
    if (v) timeline.zoomTo(v.resolution * factor);
  };

  return (
    <div
      class="absolute inset-x-0 bottom-0 z-10 flex h-6 items-center gap-3 border-t border-border bg-sidebar/90 px-2 backdrop-blur-sm"
      onContextMenu={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      {/* Scrollbar */}
      <div ref={track} class="relative h-2.5 min-w-0 flex-1 cursor-pointer rounded-full bg-muted/60" onPointerDown={onTrackDown}>
        <Show when={view()}>
          <div
            class="absolute top-0 h-full rounded-full bg-muted-foreground/45 transition-colors hover:bg-muted-foreground/70"
            classList={{ 'cursor-grab active:cursor-grabbing': !thumb().all, 'opacity-50': thumb().all }}
            style={{ left: `${thumb().left * 100}%`, width: `max(24px, ${thumb().width * 100}%)` }}
            onPointerDown={onThumbDown}
          />
        </Show>
      </div>

      {/* Zoom */}
      <div class="flex shrink-0 items-center gap-1.5">
        <Tooltip>
          <TooltipTrigger
            as="button"
            class="h-5 rounded px-1.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => timeline.fit()}
          >
            Fit
          </TooltipTrigger>
          <TooltipContent>Zoom to fit the whole scene</TooltipContent>
        </Tooltip>
        <button
          class="flex size-5 items-center justify-center rounded text-[13px] leading-none text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Zoom out"
          onClick={() => zoomStep(1 / 1.25)}
        >
          −
        </button>
        <div ref={zoomTrack} class="relative h-4 w-24 cursor-pointer" onPointerDown={onZoomDown} aria-label="Timeline zoom" role="slider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(toSlider(view()?.resolution ?? MIN_RESOLUTION) * 100)}>
          <div class="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-muted" />
          <div
            class="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full bg-muted-foreground/60"
            style={{ width: `${toSlider(view()?.resolution ?? MIN_RESOLUTION) * 100}%` }}
          />
          <div
            class="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-border-strong bg-foreground shadow-sm"
            style={{ left: `${toSlider(view()?.resolution ?? MIN_RESOLUTION) * 100}%` }}
          />
        </div>
        <button
          class="flex size-5 items-center justify-center rounded text-[13px] leading-none text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Zoom in"
          onClick={() => zoomStep(1.25)}
        >
          +
        </button>
      </div>
    </div>
  );
}
