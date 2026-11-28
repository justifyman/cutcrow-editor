/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow: setting an agent up, for the onboarding and Settings → Agents alike: its install
// command as a person would type it, "Install for me" with its output, and its own sign-in. The
// work happens in the main process (apps/desktop/src/agents.ts).

import { createSignal } from "solid-js";
import { MAIN_CHANNELS } from "@desktop/main-channels";
import type { AgentCatalogEntry } from "@diffusionstudio/agent-chat";

import { recheckHarnesses } from "@/agent-chat/store";
import { mainBridge } from "@/lib/ipc";

const isWindows = () => window.desktop?.platform === "win32";

/** The official install command for this computer, as typed in a terminal; null when there's none. */
export function installCommand(entry: AgentCatalogEntry): string | null {
  if (isWindows()) return entry.install.windows ?? null;
  const posix = entry.install.posix;
  if (!posix) return null;
  return "command" in posix ? posix.command : `curl -fsSL ${posix.url} | ${posix.shell}`;
}

/** Its sign-in, as typed in a terminal; null when it signs in the first time it opens. */
export function signInCommand(entry: AgentCatalogEntry): string {
  return [entry.bins[0], ...entry.login].join(" ");
}

const [installing, setInstalling] = createSignal<string | null>(null);
const [logs, setLogs] = createSignal<Record<string, string[]>>({});

/** The agent being installed, if any. */
export const installingAgent = installing;
/** What each installer printed, its last lines. */
export const installLogs = logs;

if (window.desktop) {
  mainBridge.handle(MAIN_CHANNELS.AGENTS_INSTALL_OUTPUT, ({ id, line }) =>
    setLogs((current) => ({ ...current, [id]: [...(current[id] ?? []), line].slice(-40) })),
  );
}

/** Runs the agent's official installer, then checks every agent again. */
export async function installAgent(entry: AgentCatalogEntry): Promise<{ ok: boolean; message: string }> {
  setInstalling(entry.id);
  setLogs((current) => ({ ...current, [entry.id]: [] }));
  try {
    return await mainBridge.call(MAIN_CHANNELS.AGENTS_INSTALL, { id: entry.id });
  } catch (error) {
    return { ok: false, message: (error as Error).message };
  } finally {
    setInstalling(null);
    await recheckHarnesses();
  }
}

/** Opens a terminal on the agent's own sign-in; `opened: false` hands back the command to run by hand. */
export async function signInAgent(entry: AgentCatalogEntry): Promise<{ opened: boolean; command: string }> {
  return mainBridge.call(MAIN_CHANNELS.AGENTS_SIGN_IN, { id: entry.id });
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
