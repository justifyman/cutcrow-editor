/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// One dropdown for harness and model, two levels deep: Claude Code and
// Codex first, each opening onto its models, fed by the host's probes. A
// harness that is not ready is one disabled row that says why, never hidden,
// so the picker also says what this works with.

import { For, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuItemDetail,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cx } from "@/lib/cva";
import claudeCodeLogo from "@/assets/agents/claude-code.png";
import codexLogo from "@/assets/agents/codex.png";
import cursorLogo from "@/assets/agents/cursor.png";
import opencodeLogo from "@/assets/agents/opencode.png";

import type { HarnessId, HarnessInfo, ModelRef } from "@diffusionstudio/agent-chat";

import { chatState, ensureConnected, modelLabel, refreshHarnesses } from "./store";

/** Each agent's mark, by harness. */
const HARNESS_ICONS: Record<HarnessId, string> = {
  claude: "claude-code",
  codex: "codex",
  cursor: "agent.cursor",
  opencode: "agent.opencode",
};

export const harnessIcon = (harness: HarnessId | null | undefined): string => (harness ? HARNESS_ICONS[harness] : "fx");

/** Each agent's logo, in its own colours on a clear background (assets/agents, from LobeHub's icon set). */
export const HARNESS_LOGOS: Record<HarnessId, string> = {
  claude: claudeCodeLogo,
  codex: codexLogo,
  cursor: cursorLogo,
  opencode: opencodeLogo,
};

/** An agent's logo, small: for menus and lists. */
export function BrandMark(props: { src: string; class?: string }) {
  return <img src={props.src} alt="" draggable={false} class={cx("size-5 shrink-0 object-contain", props.class)} />;
}

function unavailableLabel(harness: HarnessInfo): string {
  switch (harness.status) {
    case "not-installed":
      return "Not installed";
    case "signed-out":
      return harness.detail ? `Sign in: ${harness.detail.replace(/^Run /, "run ")}` : "Signed out";
    case "checking":
      return "Checking…";
    default:
      return harness.detail ?? "Unavailable";
  }
}

type ModelPickerProps = {
  value: ModelRef | null;
  onSelect(ref: ModelRef): void;
  class?: string;
};

export function ModelPicker(props: ModelPickerProps) {
  ensureConnected();
  const navigate = useNavigate();
  // Cutcrow: the agents that are ready, plus Claude Code and Codex either way (saying why not);
  // the rest are a row away, in Settings → Agents.
  const harnesses = () => chatState.harnesses.filter((harness) => harness.status === "ready" || harness.id === "claude" || harness.id === "codex");

  return (
    <DropdownMenu placement="bottom-end" onOpenChange={(open) => open && refreshHarnesses()}>
      <DropdownMenuTrigger
        as={Button}
        variant="ghost"
        aria-label="Choose the agent and model"
        class={cx("text-muted-foreground hover:bg-muted data-[expanded]:bg-muted", props.class)}
      >
        <span class="max-w-40 truncate">{modelLabel(props.value)}</span>
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent class="w-48">
          <DropdownMenuGroup>
            <Show when={harnesses().length === 0}>
              <DropdownMenuItem disabled>
                <span class="min-w-0 flex-1 truncate text-muted-foreground">
                  {chatState.connection === "unavailable" ? "Chat runs in the desktop app" : "Connecting…"}
                </span>
              </DropdownMenuItem>
            </Show>
            <For each={harnesses()}>
              {(harness) => (
                <Show
                  when={harness.status === "ready"}
                  fallback={
                    <DropdownMenuItem disabled>
                      <BrandMark src={HARNESS_LOGOS[harness.id]} class="opacity-50" />
                      <span class="min-w-0 flex-1 truncate">{harness.label}</span>
                      <DropdownMenuItemDetail class="truncate">{unavailableLabel(harness)}</DropdownMenuItemDetail>
                    </DropdownMenuItem>
                  }
                >
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <span class="flex items-center gap-2">
                        <BrandMark src={HARNESS_LOGOS[harness.id]} />
                        <span class="min-w-0 truncate">{harness.label}</span>
                      </span>
                    </DropdownMenuSubTrigger>
                    <DropdownMenuPortal>
                      <DropdownMenuSubContent class="w-48">
                        <Show when={harness.detail}>
                          {/* "Update Claude Code": the harness works, but is older than we test against. */}
                          <p class="px-2 text-[10px] leading-3.5 text-muted-foreground">{harness.detail}</p>
                        </Show>
                        <DropdownMenuGroup>
                          <For each={harness.models}>
                            {(model) => (
                              <DropdownMenuItem onSelect={() => props.onSelect({ harness: harness.id, model: model.id })}>
                                <span class="min-w-0 flex-1 truncate">{model.label}</span>
                                <Show when={props.value?.harness === harness.id && props.value?.model === model.id}>
                                  <Icon name="confirm-check" />
                                </Show>
                              </DropdownMenuItem>
                            )}
                          </For>
                        </DropdownMenuGroup>
                      </DropdownMenuSubContent>
                    </DropdownMenuPortal>
                  </DropdownMenuSub>
                </Show>
              )}
            </For>
          </DropdownMenuGroup>
          <Show when={window.desktop}>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate("/?dashboard=agents")}>
              <Icon name="plus-add" />
              <span class="min-w-0 flex-1 truncate">More agents…</span>
            </DropdownMenuItem>
          </Show>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenu>
  );
}
