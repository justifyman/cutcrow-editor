/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// The pen (ToolType.BRUSH): freehand marks over the canvas, like a brush in a photo editor. When
// the drawing stops, a small box opens beside it: say what should change there and the agent gets
// the request with a picture of the canvas and the marks. The marks are never part of the project.

import { Show, createEffect, createSignal, on, onCleanup, onMount } from "solid-js";
import { toast } from "somoto";
import { MAIN_CHANNELS } from "@desktop/main-channels";
import { useTrait, useWorld } from "@diffusionstudio/koota-solid";
import { Computed, Name, Tool, ToolType, store } from "@diffusionstudio/runtime";

import { Button } from "@/components/ui/button";
import { ACCENT_COLOR } from "@/lib/appearance";
import { mainBridge } from "@/lib/ipc";
import { useProject } from "@/context/project";
import { useActiveScene } from "@/engine/hooks";
import { activeChatId, currentModel, send, setSidebarTab, uploadAttachment } from "@/agent-chat/store";
import { formatDuration } from "@/utils/formatters";

type Point = { x: number; y: number };

/** How long after the last stroke the box comes up: long enough to start another stroke. */
const SETTLE_MS = 700;
const BOX_WIDTH = 288;

export function BrushLayer() {
  const world = useWorld();
  const tool = useTrait(world, Tool);
  const project = useProject();
  const scene = useActiveScene();
  const active = () => tool()?.value === ToolType.BRUSH;

  let host: HTMLDivElement | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let input: HTMLInputElement | undefined;
  const strokes: Point[][] = [];
  let current: Point[] | null = null;
  let settle: ReturnType<typeof setTimeout> | undefined;

  const [hasMarks, setHasMarks] = createSignal(false);
  const [box, setBox] = createSignal<Point | null>(null);
  const [ask, setAsk] = createSignal("");
  const [sending, setSending] = createSignal(false);
  const [capturing, setCapturing] = createSignal(false);

  const fit = () => {
    if (!host || !canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(host.clientWidth * dpr);
    canvas.height = Math.round(host.clientHeight * dpr);
    redraw();
  };

  const redraw = () => {
    const g = canvas?.getContext("2d");
    if (!g || !canvas) return;
    const dpr = window.devicePixelRatio || 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const stroke of [...strokes, ...(current ? [current] : [])]) {
      if (stroke.length === 0) continue;
      // A dark edge under the colour, so the marks read on any footage.
      for (const [color, width] of [["rgba(0,0,0,0.55)", 7], [ACCENT_COLOR, 4]] as const) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(stroke[0]!.x, stroke[0]!.y);
        for (let i = 1; i < stroke.length - 1; i++) {
          const mid = { x: (stroke[i]!.x + stroke[i + 1]!.x) / 2, y: (stroke[i]!.y + stroke[i + 1]!.y) / 2 };
          g.quadraticCurveTo(stroke[i]!.x, stroke[i]!.y, mid.x, mid.y);
        }
        const last = stroke[stroke.length - 1]!;
        g.lineTo(last.x + (stroke.length === 1 ? 0.1 : 0), last.y);
        g.stroke();
      }
    }
  };

  const local = (event: PointerEvent): Point => {
    const rect = host!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  /** Beside the marks where there's room (right, left, below, above), never over them. */
  const placeBox = () => {
    if (!host) return;
    const points = strokes.flat();
    if (points.length === 0) return;
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const marks = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    const width = host.clientWidth;
    const height = host.clientHeight;
    const boxHeight = 110;
    const gap = 16;
    const clampX = (x: number) => Math.min(Math.max(8, x), width - BOX_WIDTH - 8);
    const clampY = (y: number) => Math.min(Math.max(8, y), height - boxHeight - 8);
    const candidates: Point[] = [
      { x: marks.right + gap, y: clampY(marks.top) },
      { x: marks.left - gap - BOX_WIDTH, y: clampY(marks.top) },
      { x: clampX(marks.left), y: marks.bottom + gap },
      { x: clampX(marks.left), y: marks.top - gap - boxHeight },
    ];
    const fits = (p: Point) => p.x >= 8 && p.x + BOX_WIDTH <= width - 8 && p.y >= 8 && p.y + boxHeight <= height - 8;
    setBox(candidates.find(fits) ?? { x: clampX(marks.right + gap), y: clampY(marks.bottom + gap) });
    queueMicrotask(() => input?.focus());
  };

  const onDown = (event: PointerEvent) => {
    if (event.button !== 0 || sending()) return;
    event.preventDefault();
    event.stopPropagation();
    clearTimeout(settle);
    try {
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser doesn't track (synthetic): the strokes still draw.
    }
    current = [local(event)];
    redraw();
  };

  const onMove = (event: PointerEvent) => {
    if (!current) return;
    event.preventDefault();
    const point = local(event);
    const last = current[current.length - 1]!;
    if (Math.hypot(point.x - last.x, point.y - last.y) < 1.5) return;
    current.push(point);
    redraw();
  };

  const onUp = () => {
    if (!current) return;
    strokes.push(current);
    current = null;
    setHasMarks(true);
    redraw();
    clearTimeout(settle);
    settle = setTimeout(placeBox, SETTLE_MS);
  };

  const clear = () => {
    clearTimeout(settle);
    strokes.length = 0;
    current = null;
    setHasMarks(false);
    setBox(null);
    setAsk("");
    redraw();
  };

  /** The canvas as it looks, marks and all (the box hidden), as a PNG in base64. */
  const picture = async (): Promise<string> => {
    setCapturing(true);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    try {
      const shot = await mainBridge.call(MAIN_CHANNELS.WINDOW_CAPTURE, undefined);
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(shot.png)], { type: "image/png" }));
      const rect = host!.getBoundingClientRect();
      const scale = bitmap.width / window.innerWidth;
      const crop = { x: rect.left * scale, y: rect.top * scale, w: rect.width * scale, h: rect.height * scale };
      const out = document.createElement("canvas");
      const fitTo = Math.min(1, 1600 / crop.w);
      out.width = Math.round(crop.w * fitTo);
      out.height = Math.round(crop.h * fitTo);
      out.getContext("2d")!.drawImage(bitmap, crop.x, crop.y, crop.w, crop.h, 0, 0, out.width, out.height);
      return out.toDataURL("image/png").split(",")[1]!;
    } finally {
      setCapturing(false);
    }
  };

  const where = (): string => {
    const entity = scene();
    if (!entity) return "the canvas";
    const name = entity.get(Name)?.value || "the scene";
    const seconds = store(world, Computed).localTimeInSeconds?.[entity.id()] ?? null;
    return typeof seconds === "number" ? `“${name}” at ${formatDuration(seconds)}` : `“${name}”`;
  };

  const submit = async () => {
    const text = ask().trim();
    if (!text || sending()) return;
    const model = currentModel();
    if (!model) {
      toast("Connect an agent first", { description: "Settings → Connect agents sets up Claude Code or Codex." });
      return;
    }
    setSending(true);
    try {
      const path = await uploadAttachment("drawing.png", await picture());
      setSidebarTab("chat");
      await send({
        projectId: project.id(),
        cwd: project.dir(),
        chatId: activeChatId(project.id()),
        text: `${text}\n\n[Cutcrow] I drew on ${where()}. The orange marks in the attached picture show where.`,
        attachments: [path],
        model,
      });
      clear();
    } catch (error) {
      toast.error("Could not send to the agent", { description: (error as Error).message });
    } finally {
      setSending(false);
    }
  };

  onMount(() => {
    const observer = new ResizeObserver(fit);
    if (host) observer.observe(host);
    onCleanup(() => observer.disconnect());
  });
  onCleanup(() => clearTimeout(settle));

  // Leaving the pen keeps nothing behind.
  createEffect(on(active, (on) => !on && clear(), { defer: true }));

  return (
    <div
      ref={host}
      class="absolute inset-0 z-[5]"
      classList={{ "pointer-events-none": !active(), "cursor-crosshair": active() }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={(event) => event.key === "Escape" && clear()}
    >
      <canvas ref={canvas} class="pointer-events-none absolute inset-0 size-full" />
      <Show when={active() && !hasMarks()}>
        <div class="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-background/90 px-2.5 py-1 text-xs text-muted-foreground shadow-sm">
          Draw on the scene to show the agent what to change
        </div>
      </Show>
      <Show when={!capturing() && box()}>
        {(at) => (
          <form
            class="absolute flex flex-col gap-2 rounded-lg border border-border bg-popover p-2 shadow-lg"
            style={{ left: `${at().x}px`, top: `${at().y}px`, width: `${BOX_WIDTH}px` }}
            onPointerDown={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <p class="px-0.5 text-xs text-muted-foreground">Ask the agent to change this?</p>
            <input
              ref={input}
              value={ask()}
              onInput={(event) => setAsk(event.currentTarget.value)}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Escape") clear();
              }}
              placeholder="e.g. make this bigger, swap this colour…"
              aria-label="What should change"
              class="h-7 w-full rounded-md bg-input px-2 text-xs text-foreground outline-none placeholder:text-muted-foreground"
            />
            <div class="flex items-center justify-end gap-1">
              <Button type="button" variant="ghost" onClick={clear} disabled={sending()}>
                Discard
              </Button>
              <Button type="submit" disabled={!ask().trim() || sending()}>
                {sending() ? "Sending…" : "Ask the agent"}
              </Button>
            </div>
          </form>
        )}
      </Show>
    </div>
  );
}
