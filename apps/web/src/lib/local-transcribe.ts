/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Transcription on this machine (Cutcrow): Whisper in a worker (lib/whisper.worker.ts), for the
// agent's `transcribe` tool and Auto captions when no cloud service is connected. Word-timed,
// in the transcript shape the editor's captions read.

import { toast } from "somoto";

export type LocalWord = { text: string; start: number; end: number };
export type LocalSegment = { text: string; words: LocalWord[] };

/** Small enough to download quickly, good enough for captions; multilingual, word-timed. */
const MODEL = "onnx-community/whisper-base_timestamped";
const SAMPLE_RATE = 16000;

let worker: Worker | null = null;
let nextId = 1;

function getWorker(): Worker {
  worker ??= new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
  return worker;
}

/** Any audio (or a video's) as 16 kHz mono samples, which is what Whisper takes. */
async function samples(blob: Blob): Promise<Float32Array> {
  const decoder = new AudioContext();
  try {
    const decoded = await decoder.decodeAudioData(await blob.arrayBuffer());
    const length = Math.ceil(decoded.duration * SAMPLE_RATE);
    const offline = new OfflineAudioContext(1, Math.max(1, length), SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    return (await offline.startRendering()).getChannelData(0);
  } finally {
    void decoder.close();
  }
}

type Chunk = { text: string; timestamp: [number, number | null] };

/** Words into segments: a new one after a sentence ends, a long pause, or twenty words. */
function toSegments(chunks: Chunk[]): LocalSegment[] {
  const segments: LocalSegment[] = [];
  let words: LocalWord[] = [];
  const flush = () => {
    if (words.length) segments.push({ text: words.map((w) => w.text).join(" "), words });
    words = [];
  };
  for (const chunk of chunks) {
    const text = chunk.text.trim();
    if (!text) continue;
    const start = chunk.timestamp[0] ?? 0;
    const end = chunk.timestamp[1] ?? start + 0.3;
    const previous = words[words.length - 1];
    if (previous && start - previous.end > 1) flush();
    words.push({ text, start, end: Math.max(end, start + 0.05) });
    if (/[.?!…]["')\]]?$/.test(text) || words.length >= 20) flush();
  }
  flush();
  return segments;
}

/**
 * Transcribes `blob` (audio, or a video's audio) on this machine. The first run downloads the
 * speech model (about 80 MB), shown as a progress toast.
 */
export async function transcribeLocally(blob: Blob, options: { signal?: AbortSignal; quiet?: boolean } = {}): Promise<LocalSegment[]> {
  const audio = await samples(blob);
  const id = nextId++;
  const w = getWorker();
  let toastId: string | number | undefined;
  const files = new Map<string, { loaded: number; total: number }>();

  return new Promise<LocalSegment[]>((resolve, reject) => {
    const done = () => {
      w.removeEventListener("message", onMessage);
      options.signal?.removeEventListener("abort", onAbort);
      if (toastId !== undefined) toast.dismiss(toastId);
    };
    const onAbort = () => {
      done();
      reject(new DOMException("Transcription canceled", "AbortError"));
    };
    const onMessage = (event: MessageEvent<{ id: number; type: string; progress?: Record<string, unknown>; result?: { chunks?: Chunk[] }; message?: string }>) => {
      const data = event.data;
      if (data.id !== id) return;
      if (data.type === "progress" && !options.quiet) {
        const p = data.progress ?? {};
        if (p.status === "progress" && typeof p.file === "string" && typeof p.total === "number") {
          files.set(p.file, { loaded: Number(p.loaded ?? 0), total: p.total });
          const all = [...files.values()];
          const percent = Math.round((100 * all.reduce((n, f) => n + f.loaded, 0)) / Math.max(1, all.reduce((n, f) => n + f.total, 0)));
          const message = `Downloading the speech model… ${percent}%`;
          toastId = toastId === undefined ? toast.loading(message, { description: "Once only: after this, speech is recognized on this machine." }) : toast.loading(message, { id: toastId });
        } else if (p.status === "transcribing") {
          const message = "Recognizing speech on this machine…";
          toastId = toastId === undefined ? toast.loading(message) : toast.loading(message, { id: toastId });
        }
      } else if (data.type === "done") {
        done();
        resolve(toSegments(data.result?.chunks ?? []));
      } else if (data.type === "error") {
        done();
        reject(new Error(data.message ?? "Speech recognition failed"));
      }
    };
    w.addEventListener("message", onMessage);
    options.signal?.addEventListener("abort", onAbort, { once: true });
    w.postMessage({ id, audio, model: MODEL }, [audio.buffer]);
  });
}
