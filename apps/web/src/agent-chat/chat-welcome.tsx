/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow: the empty chat, as Cutcrow 2 had it: "What should Claude do?" with three requests to
// start from.

import { For, Show } from "solid-js";

import { Button } from "@/components/ui/button";
import { openOnboarding } from "@/lib/onboarding";

import { Icon } from "@/components/ui/icon";
import { cx } from "@/lib/cva";

import { chatState, readyHarnesses } from "./store";

/** "Claude" for sentences, from "Claude Code". */
export function shortName(label: string): string {
  return label === "Claude Code" ? "Claude" : label;
}

/** Requests to start an empty chat from, as Cutcrow 2 offered them. */
export const STARTERS: { label: string; prompt: string }[] = [
  {
    label: "Make 3 shorts from this",
    prompt:
      "Make 3 vertical shorts (9:16, roughly 20–45 seconds each) from the strongest self-contained moments in this project's footage. " +
      "Transcribe it first and pick moments with a clear hook and a satisfying end. Give each short a 1080×1920 scene of its own, " +
      "framed so the subject stays centred (check with capture). Finish by summarising all three in one line each.",
  },
  {
    label: "Add engaging sound effects",
    prompt:
      "Add engaging sound effects to this project. Read the scenes and pick the moments a sound would lift: transitions, emphasis, " +
      "text appearing, comic timing. Find fitting royalty-free effects, save them under assets/sfx/, and place them as <audio> at " +
      "those moments, balanced so they never overpower the speech or music.",
  },
  {
    label: "Add captions",
    prompt:
      "Add easy-to-read captions, timed to the speech: transcribe the audio with word timings, pick a style that suits the scene " +
      "(bold for vertical, clean for landscape), fix any obviously misheard names or brand words, and add them to the scene so I " +
      "can review them.",
  },
];

/** The empty chat: who you're talking to, and three ways to start. */
export function ChatWelcome(props: { agent: string; onPick(prompt: string): void; class?: string }) {
  // Cutcrow: with no agent working yet, the way to one comes first.
  const noAgent = () =>
    chatState.connection === "open" &&
    chatState.harnesses.length > 0 &&
    !chatState.harnesses.some((harness) => harness.status === "checking") &&
    readyHarnesses().length === 0;

  return (
    <Show
      when={!noAgent()}
      fallback={
        <div class={cx("flex flex-col items-center gap-4 px-4 py-6 text-center", props.class)}>
          <div class="flex flex-col gap-1.5">
            <h3 class="text-sm font-450 text-foreground">Set up your agent</h3>
            <p class="text-xs text-muted-foreground">
              Cutcrow works through the AI agent you use, like Claude Code or Codex. None is installed and signed in on this computer yet.
            </p>
          </div>
          <Button onClick={openOnboarding}>Set up an agent</Button>
        </div>
      }
    >
    <div class={cx("flex flex-col items-center gap-4 px-4 py-6 text-center", props.class)}>
      <div class="flex flex-col gap-1.5">
        <h3 class="text-sm font-450 text-foreground">What should {props.agent} do?</h3>
        <p class="text-xs text-muted-foreground">
          Describe a change, or a video to make from scratch. Attach reference files with the + button.
        </p>
      </div>
      <div class="flex w-full flex-col gap-1.5">
        <For each={STARTERS}>
          {(starter) => (
            <button
              type="button"
              title={starter.prompt}
              class="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-border bg-accent/40 px-3 text-left text-xs text-foreground outline-none transition-colors hover:bg-accent focus-ring"
              onClick={() => props.onPick(starter.prompt)}
            >
              <span class="min-w-0 truncate">{starter.label}</span>
              <Icon name="arrow-up-right" class="size-4 shrink-0 text-muted-foreground" />
            </button>
          )}
        </For>
      </div>
    </div>
    </Show>
  );
}
