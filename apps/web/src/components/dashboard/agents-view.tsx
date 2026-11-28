/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Settings → Agents (Cutcrow, as Cutcrow 2 had it): every agent the chat works with, whether
// it's installed and signed in, "Install for me", its own sign-in, and an API key to use instead
// of an account. Installing and signing in happen in the main process (apps/desktop/src/agents.ts);
// what each agent is comes from the shared catalogue.

import { For, Show, createResource, createSignal, onCleanup, onMount } from "solid-js";
import { toast } from "somoto";
import { AGENT_CATALOG, type AgentCatalogEntry, type HarnessInfo } from "@diffusionstudio/agent-chat";
import { MAIN_CHANNELS } from "@desktop/main-channels";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextField, TextFieldInput } from "@/components/ui/text-field";
import { chatState, ensureConnected, recheckHarnesses } from "@/agent-chat/store";
import { BrandMark, HARNESS_LOGOS } from "@/agent-chat/model-picker";
import { mainBridge } from "@/lib/ipc";
import { installAgent, installLogs, installingAgent, signInAgent } from "@/lib/agents-setup";

import { DashboardScrollView, DashboardSurfaceSection } from "./shared";

const isWindows = () => window.desktop?.platform === "win32";

function canInstall(entry: AgentCatalogEntry): boolean {
  return isWindows() ? !!entry.install.windows : !!entry.install.posix;
}

function status(info: HarnessInfo | undefined, saved: boolean): { text: string; tone: "ok" | "warn" | "off" } {
  if (!info || info.status === "checking") return { text: "Checking…", tone: "off" };
  const version = info.version ? `Version ${info.version}` : "Installed";
  switch (info.status) {
    case "ready":
      return { text: `${version} · ${saved ? "using your API key" : "ready"}`, tone: "ok" };
    case "signed-out":
      return { text: `${version} · not signed in`, tone: "warn" };
    case "not-installed":
      return { text: "Not installed on this computer", tone: "off" };
    default:
      return { text: info.detail ?? "Not available", tone: "warn" };
  }
}

function AgentRow(props: {
  entry: AgentCatalogEntry;
  info: HarnessInfo | undefined;
  savedKey: string | undefined;
  installing: boolean;
  log: string[];
  onInstall(): void;
  onSignIn(): void;
  onKey(key: string | null): Promise<void>;
}) {
  const [editing, setEditing] = createSignal(false);
  const [draft, setDraft] = createSignal("");
  const [saving, setSaving] = createSignal(false);
  const installed = () => props.info !== undefined && props.info.status !== "not-installed" && props.info.status !== "checking";
  const state = () => status(props.info, !!props.savedKey);

  const save = async (key: string | null) => {
    setSaving(true);
    try {
      await props.onKey(key);
      setDraft("");
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
      <div class="flex items-center gap-3">
        <BrandMark src={HARNESS_LOGOS[props.entry.id]} class="size-8" />
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <p class="text-xs font-450 text-foreground">
            {props.entry.label} <span class="font-normal text-muted-foreground">· {props.entry.vendor}</span>
          </p>
          <p class="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              class="size-1.5 shrink-0 rounded-full"
              classList={{ "bg-green-500": state().tone === "ok", "bg-amber-500": state().tone === "warn", "bg-muted-foreground/40": state().tone === "off" }}
            />
            <span class="truncate">{state().text}</span>
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <Show when={props.entry.key}>
            <Button variant="ghost" class="text-muted-foreground" onClick={() => setEditing((open) => !open)}>
              API key
            </Button>
          </Show>
          <Show
            when={installed()}
            fallback={
              <Show
                when={canInstall(props.entry)}
                fallback={
                  <Button variant="secondary" onClick={() => void mainBridge.call(MAIN_CHANNELS.APP_OPEN_EXTERNAL, { url: props.entry.docs })}>
                    How to install
                  </Button>
                }
              >
                <Button variant="secondary" disabled={props.installing} onClick={props.onInstall}>
                  {props.installing ? "Installing…" : "Install for me"}
                </Button>
              </Show>
            }
          >
            <Button variant={props.info?.status === "signed-out" ? "default" : "secondary"} onClick={props.onSignIn}>
              {props.info?.status === "signed-out" ? "Sign in" : "Sign in again"}
            </Button>
          </Show>
        </div>
      </div>

      <Show when={props.log.length > 0}>
        <pre class="max-h-36 overflow-y-auto rounded-md bg-accent p-2 font-mono text-[10px] leading-4 whitespace-pre-wrap text-muted-foreground select-text">
          {props.log.join("\n")}
        </pre>
      </Show>

      <Show when={editing() && props.entry.key}>
        {(key) => (
          <div class="flex flex-col gap-1.5 rounded-md bg-accent p-3">
            <p class="text-xs text-foreground">{key().name}</p>
            <p class="text-xxs text-muted-foreground">
              Pay as you go with your own key instead of an account. It's kept encrypted on this computer and only given to {props.entry.label} in
              Cutcrow's chat.
              <Show when={props.savedKey}> Saved: <span class="font-mono">{props.savedKey}</span></Show>
            </p>
            <div class="flex items-center gap-2">
              <TextField class="min-w-0 flex-1" value={draft()} onChange={setDraft}>
                <TextFieldInput type="password" placeholder={key().hint} spellcheck={false} autocomplete="off" class="font-mono text-xs" aria-label={key().name} />
              </TextField>
              <Button variant="secondary" disabled={saving() || !draft().trim()} onClick={() => void save(draft())}>
                Save
              </Button>
              <Show when={props.savedKey}>
                <Button variant="ghost" class="text-muted-foreground" disabled={saving()} onClick={() => void save(null)}>
                  Remove
                </Button>
              </Show>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}

export function DashboardAgentsSettingsView() {
  ensureConnected();
  const [keys, { refetch }] = createResource(() => mainBridge.call(MAIN_CHANNELS.AGENTS_KEYS, undefined).catch(() => ({}) as Record<string, string>));

  onMount(() => {
    void recheckHarnesses();
    // Back from a sign-in in the terminal: look again.
    const onFocus = () => void recheckHarnesses();
    window.addEventListener("focus", onFocus);
    onCleanup(() => window.removeEventListener("focus", onFocus));
  });

  const install = async (entry: AgentCatalogEntry) => {
    const result = await installAgent(entry);
    if (result.ok) toast.success(`${entry.label} is installed`, { description: "Sign in to it next, or add an API key." });
    else toast.error(`Couldn't install ${entry.label}`, { description: result.message });
  };

  const signIn = async (entry: AgentCatalogEntry) => {
    try {
      const result = await signInAgent(entry);
      if (result.opened) toast(`Sign in to ${entry.label} in the terminal that opened`, { description: "Cutcrow checks again when you come back." });
      else toast(`Run this in a terminal to sign in to ${entry.label}`, { description: result.command, duration: 20_000 });
    } catch (error) {
      toast.error(`Couldn't start ${entry.label}'s sign-in`, { description: (error as Error).message });
    }
  };

  const saveKey = async (entry: AgentCatalogEntry, key: string | null) => {
    try {
      await mainBridge.call(MAIN_CHANNELS.AGENTS_KEY_SET, { id: entry.id, key });
      toast(key ? `${entry.key?.name} saved` : `${entry.key?.name} removed`);
      await refetch();
      await recheckHarnesses();
    } catch (error) {
      toast.error("Couldn't save the key", { description: (error as Error).message });
      throw error;
    }
  };

  return (
    <DashboardScrollView>
      <DashboardSurfaceSection
        title="Agents"
        description="The agents Cutcrow's chat works with. Each one is its vendor's own app on this computer, signed in to your account (or using your API key)."
      >
        <div class="flex flex-col divide-y divide-border">
          <For each={AGENT_CATALOG}>
            {(entry) => (
              <AgentRow
                entry={entry}
                info={chatState.harnesses.find((harness) => harness.id === entry.id)}
                savedKey={(keys() as Record<string, string> | undefined)?.[entry.id]}
                installing={installingAgent() === entry.id}
                log={installLogs()[entry.id] ?? []}
                onInstall={() => void install(entry)}
                onSignIn={() => void signIn(entry)}
                onKey={(key) => saveKey(entry, key)}
              />
            )}
          </For>
        </div>
        <div class="flex justify-end pt-1">
          <Button variant="ghost" class="text-muted-foreground" onClick={() => void recheckHarnesses()}>
            <Icon name="rerun" />
            Check again
          </Button>
        </div>
      </DashboardSurfaceSection>
    </DashboardScrollView>
  );
}
