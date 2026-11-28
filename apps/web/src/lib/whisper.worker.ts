/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// On-device speech recognition (Whisper, through transformers.js), off the main thread. The
// model is downloaded once from Hugging Face and kept in the app's cache; the audio never leaves
// the machine.

import { env, pipeline } from "@huggingface/transformers";

env.allowLocalModels = false;

type Request = { id: number; audio: Float32Array; model: string; language?: string };
type Asr = (audio: Float32Array, options: Record<string, unknown>) => Promise<unknown>;

let loading: Promise<Asr> | null = null;
let loadedModel = "";

function load(model: string, id: number): Promise<Asr> {
  if (loading && loadedModel === model) return loading;
  loadedModel = model;
  const device = "gpu" in navigator ? "webgpu" : "wasm";
  const make = (dev: "webgpu" | "wasm") =>
    pipeline("automatic-speech-recognition", model, {
      device: dev,
      dtype: dev === "webgpu" ? "fp32" : "q8",
      progress_callback: (progress: unknown) => self.postMessage({ id, type: "progress", progress }),
    }) as unknown as Promise<Asr>;
  // WebGPU isn't on everywhere (Linux, older GPUs): fall back to the CPU.
  loading = make(device).catch(() => make("wasm"));
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

self.onmessage = async (event: MessageEvent<Request>) => {
  const { id, audio, model, language } = event.data;
  try {
    const asr = await load(model, id);
    self.postMessage({ id, type: "progress", progress: { status: "transcribing" } });
    const result = await asr(audio, {
      return_timestamps: "word",
      chunk_length_s: 30,
      stride_length_s: 5,
      ...(language ? { language } : {}),
      task: "transcribe",
    });
    self.postMessage({ id, type: "done", result });
  } catch (error) {
    self.postMessage({ id, type: "error", message: (error as Error)?.message ?? String(error) });
  }
};
