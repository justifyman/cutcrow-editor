/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// The voice recorder: a mic button among the timeline's controls. Recording shows the time and
// the level; stopping saves the take into the project's media (voiceovers/) and puts it on the
// timeline at the playhead. Escape throws a take away.

import { Show, createSignal, onCleanup } from "solid-js";
import { toast } from "somoto";
import { useWorld } from "@diffusionstudio/koota-solid";
import { Library } from "@diffusionstudio/runtime";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipPortal, TooltipTrigger } from "@/components/ui/tooltip";
import { insertAssetAtPlayhead } from "@/engine/asset-actions";
import { formatDuration } from "@/utils/formatters";

type Take = {
  recorder: MediaRecorder;
  stream: MediaStream;
  context: AudioContext;
  chunks: Blob[];
  startedAt: number;
  timer: ReturnType<typeof setInterval>;
  cancelled: boolean;
};

function MicIcon(props: { recording: boolean }) {
  return (
    <svg viewBox="0 0 25 25" class="size-[25px] shrink-0" fill="none" aria-hidden="true">
      <Show
        when={props.recording}
        fallback={
          <>
            <rect x="10" y="6" width="5" height="9" rx="2.5" stroke="currentColor" />
            <path d="M7.5 12.5A5 5 0 0 0 17.5 12.5M12.5 17.5V19.5" stroke="currentColor" stroke-linecap="round" />
          </>
        }
      >
        <rect x="8.5" y="8.5" width="8" height="8" rx="1.5" fill="currentColor" />
      </Show>
    </svg>
  );
}

export function VoiceRecorderButton() {
  const world = useWorld();
  const [take, setTake] = createSignal<Take | null>(null);
  const [elapsed, setElapsed] = createSignal(0);
  const [level, setLevel] = createSignal(0);
  let raf = 0;

  const finish = async (current: Take) => {
    clearInterval(current.timer);
    cancelAnimationFrame(raf);
    current.stream.getTracks().forEach((track) => track.stop());
    void current.context.close();
    setTake(null);
    setLevel(0);
    window.removeEventListener("keydown", onKey, true);
    if (current.cancelled || current.chunks.length === 0) return;

    const library = world.get(Library);
    if (!library) return toast.error("Open a project to record into");
    const type = current.recorder.mimeType || "audio/webm";
    const stamp = new Date().toISOString().slice(0, 19).replace("T", " ").replaceAll(":", ".");
    try {
      const asset = await library.store(new Blob(current.chunks, { type }), {
        folder: "voiceovers",
        name: `Voiceover ${stamp}.${type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm"}`,
      });
      insertAssetAtPlayhead(world, asset);
      toast.success("Voiceover added at the playhead", { description: "It's in Media under voiceovers." });
    } catch (error) {
      toast.error("Could not save the recording", { description: (error as Error).message });
    }
  };

  const stop = (cancelled = false) => {
    const current = take();
    if (!current) return;
    current.cancelled = cancelled;
    if (current.recorder.state !== "inactive") current.recorder.stop();
    else void finish(current);
  };

  // Escape throws the take away; nothing else is listened for while recording.
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    stop(true);
  };

  const start = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (error) {
      toast.error("Can't use the microphone", { description: (error as Error).message || "Allow microphone access, then try again." });
      return;
    }
    const recorder = new MediaRecorder(stream, MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? { mimeType: "audio/webm;codecs=opus" } : undefined);
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const meter = () => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      setLevel(Math.min(1, Math.sqrt(sum / samples.length) * 4));
      raf = requestAnimationFrame(meter);
    };
    const current: Take = {
      recorder,
      stream,
      context,
      chunks: [],
      startedAt: performance.now(),
      timer: setInterval(() => setElapsed((performance.now() - current.startedAt) / 1000), 200),
      cancelled: false,
    };
    recorder.ondataavailable = (event) => event.data.size && current.chunks.push(event.data);
    recorder.onstop = () => void finish(current);
    recorder.start(250);
    setElapsed(0);
    setTake(current);
    meter();
    window.addEventListener("keydown", onKey, true);
  };

  onCleanup(() => stop(true));

  return (
    <div class="flex items-center gap-1">
      <Tooltip placement="top">
        <TooltipTrigger<typeof Button>
          as={(triggerProps) => (
            <Button
              {...triggerProps}
              variant="ghost"
              size="icon"
              class={take() ? "text-destructive" : ""}
              onClick={() => (take() ? stop() : void start())}
              aria-label={take() ? "Stop recording" : "Record a voiceover"}
            >
              <MicIcon recording={!!take()} />
            </Button>
          )}
        />
        <TooltipPortal>
          <TooltipContent>{take() ? "Stop (Esc throws it away)" : "Record a voiceover at the playhead"}</TooltipContent>
        </TooltipPortal>
      </Tooltip>
      <Show when={take()}>
        <span class="font-mono text-xxs text-destructive tabular-nums">{formatDuration(elapsed())}</span>
        <span class="h-1 w-8 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <span class="block h-full rounded-full bg-destructive transition-[width] duration-75" style={{ width: `${Math.round(level() * 100)}%` }} />
        </span>
      </Show>
    </div>
  );
}
