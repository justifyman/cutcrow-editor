/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Settings → Skills and Settings → MCP servers: what the agents get besides Cutcrow's own tools.
// Skills reach every agent (the chat's Claude Code loads them as a plugin; other agents are told
// where they are); the user's MCP servers are for the agents in Cutcrow's chat panel.

import { For, Show, createResource, createSignal } from "solid-js";
import { toast } from "somoto";
import { MAIN_CHANNELS } from "@desktop/main-channels";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Switch, SwitchControl, SwitchInput, SwitchThumb } from "@/components/ui/switch";
import { mainBridge } from "@/lib/ipc";
import { cx } from "@/lib/cva";

import type { McpServerInfo, McpServerInput, SkillInfo } from "@desktop/main-channels";

import { DashboardDividedStack, DashboardInfoActionRow, DashboardScrollView, DashboardSurfaceSection } from "./shared";

function Toggle(props: { checked: boolean; onChange(checked: boolean): void; label: string }) {
  return (
    <Switch checked={props.checked} onChange={props.onChange} aria-label={props.label}>
      <SwitchInput />
      <SwitchControl variant="compact">
        <SwitchThumb variant="compact" />
      </SwitchControl>
    </Switch>
  );
}

const fail = (title: string) => (error: unknown) => toast.error(title, { description: (error as Error).message });

export function DashboardSkillsView() {
  const [skills, { refetch }] = createResource(() => mainBridge.call(MAIN_CHANNELS.SKILLS_LIST, undefined).catch(() => [] as SkillInfo[]), {
    initialValue: [],
  });
  const [link, setLink] = createSignal("");
  const [importing, setImporting] = createSignal(false);

  const fromFolder = async () => {
    try {
      const ids = await mainBridge.call(MAIN_CHANNELS.SKILLS_IMPORT_FOLDER, undefined);
      if (ids) {
        toast.success(ids.length === 1 ? `Added “${ids[0]}”` : `Added ${ids.length} skills`);
        void refetch();
      }
    } catch (error) {
      fail("Could not import the skills")(error);
    }
  };

  const fromGitHub = async () => {
    if (!link().trim()) return;
    setImporting(true);
    try {
      const ids = await mainBridge.call(MAIN_CHANNELS.SKILLS_IMPORT_GITHUB, { link: link() });
      toast.success(ids.length === 1 ? `Added “${ids[0]}”` : `Added ${ids.length} skills`);
      setLink("");
      void refetch();
    } catch (error) {
      fail("Could not import from GitHub")(error);
    } finally {
      setImporting(false);
    }
  };

  const toggle = (skill: SkillInfo, enabled: boolean) =>
    mainBridge.call(MAIN_CHANNELS.SKILLS_SET_ENABLED, { id: skill.id, enabled }).then(() => void refetch(), fail("Could not change the skill"));

  const remove = (skill: SkillInfo) =>
    mainBridge.call(MAIN_CHANNELS.SKILLS_REMOVE, { id: skill.id }).then(() => void refetch(), fail("Could not remove the skill"));

  const section = (title: string, list: () => SkillInfo[]) => (
    <Show when={list().length > 0}>
      <DashboardSurfaceSection title={title}>
        <DashboardDividedStack>
          <For each={list()}>
            {(skill) => (
              <DashboardInfoActionRow
                title={skill.name}
                description={
                  <span class="flex flex-col gap-0.5">
                    <span class="line-clamp-2">{skill.description}</span>
                    <Show when={skill.source}>
                      <span class="text-xxs text-muted-foreground opacity-70">{skill.source}</span>
                    </Show>
                  </span>
                }
                action={
                  <div class="flex shrink-0 items-center gap-1">
                    <Show when={!skill.included}>
                      <Button variant="ghost" size="icon" class="text-muted-foreground" onClick={() => void remove(skill)} aria-label={`Remove ${skill.name}`}>
                        <Icon name="trash" />
                      </Button>
                    </Show>
                    <Toggle checked={skill.enabled} onChange={(on) => void toggle(skill, on)} label={`${skill.name} on`} />
                  </div>
                }
              />
            )}
          </For>
        </DashboardDividedStack>
      </DashboardSurfaceSection>
    </Show>
  );

  return (
    <DashboardScrollView>
      <DashboardSurfaceSection title="Add skills">
        <DashboardDividedStack>
          <DashboardInfoActionRow
            title="From GitHub"
            description={
              <form
                class="mt-1 flex items-center gap-1.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  void fromGitHub();
                }}
              >
                <input
                  value={link()}
                  onInput={(event) => setLink(event.currentTarget.value)}
                  onKeyDown={(event) => event.stopPropagation()}
                  placeholder="github.com/owner/repo, or a folder in it"
                  aria-label="GitHub link"
                  class="h-7 min-w-0 flex-1 rounded-md bg-input px-2 text-xs text-foreground outline-none placeholder:text-muted-foreground"
                />
                <Button type="submit" variant="secondary" disabled={!link().trim() || importing()}>
                  {importing() ? "Importing…" : "Import"}
                </Button>
              </form>
            }
            action={<span />}
          />
          <DashboardInfoActionRow
            title="From a folder"
            description="A skill's folder (with its SKILL.md), or a folder of skills."
            action={
              <Button variant="secondary" onClick={() => void fromFolder()}>
                Choose folder…
              </Button>
            }
          />
        </DashboardDividedStack>
      </DashboardSurfaceSection>
      {section("Your skills", () => skills().filter((skill) => !skill.included))}
      {section("Included with Cutcrow", () => skills().filter((skill) => skill.included))}
    </DashboardScrollView>
  );
}

type Draft = { name: string; transport: "stdio" | "http"; command: string; args: string; url: string; secrets: string; previous?: string };

const emptyDraft = (): Draft => ({ name: "", transport: "stdio", command: "", args: "", url: "", secrets: "" });

/** "KEY=value" lines → a record (only lines with a value; "KEY=" removes a stored one). */
function parseSecrets(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const at = line.indexOf(line.includes(":") && !line.includes("=") ? ":" : "=");
    if (at <= 0) continue;
    out[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return out;
}

/** Splits a command line's arguments, keeping quoted ones whole. */
function splitArgs(text: string): string[] {
  return [...text.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((match) => match[1] ?? match[2] ?? match[3] ?? "");
}

export function DashboardMcpServersView() {
  const [servers, { refetch }] = createResource(() => mainBridge.call(MAIN_CHANNELS.MCP_SERVERS_LIST, undefined).catch(() => [] as McpServerInfo[]), {
    initialValue: [],
  });
  const [draft, setDraft] = createSignal<Draft | null>(null);

  const edit = (server: McpServerInfo) =>
    setDraft({
      name: server.name,
      transport: server.transport,
      command: server.command,
      args: server.args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)).join(" "),
      url: server.url,
      secrets: "",
      previous: server.name,
    });

  const save = async () => {
    const current = draft();
    if (!current) return;
    const secrets = parseSecrets(current.secrets);
    const server: McpServerInput = {
      name: current.name.trim(),
      transport: current.transport,
      ...(current.transport === "stdio"
        ? { command: current.command, args: splitArgs(current.args), env: secrets }
        : { url: current.url, headers: secrets }),
    };
    try {
      await mainBridge.call(MAIN_CHANNELS.MCP_SERVERS_SAVE, { server, previous: current.previous });
      setDraft(null);
      void refetch();
    } catch (error) {
      fail("Could not save the server")(error);
    }
  };

  const field = "h-7 w-full rounded-md bg-input px-2 text-xs text-foreground outline-none placeholder:text-muted-foreground";

  return (
    <DashboardScrollView>
      <DashboardSurfaceSection title="MCP servers">
        <DashboardDividedStack>
          <DashboardInfoActionRow
            title="Your own servers, for the chat's agents"
            description="Claude Code and Codex in Cutcrow's chat get these besides Cutcrow's own tools. Secrets are encrypted with your system's keychain when it has one."
            action={
              <Button variant="secondary" onClick={() => setDraft(emptyDraft())}>
                Add server
              </Button>
            }
          />
          <Show when={draft()}>
            {(current) => (
              <form
                class="flex flex-col gap-2 py-1"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save();
                }}
                onKeyDown={(event) => event.stopPropagation()}
              >
                <div class="flex items-center gap-2">
                  <input
                    class={field}
                    placeholder="Name, e.g. figma"
                    value={current().name}
                    onInput={(event) => setDraft({ ...current(), name: event.currentTarget.value })}
                    aria-label="Name"
                  />
                  <div class="flex shrink-0 items-center gap-0.5 rounded-md bg-input p-0.5" role="radiogroup">
                    <For each={[{ id: "stdio" as const, label: "Command" }, { id: "http" as const, label: "Address" }]}>
                      {(option) => (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={current().transport === option.id}
                          class={cx(
                            "h-6 rounded-sm px-2 text-xs outline-none",
                            current().transport === option.id ? "bg-secondary-hover text-foreground" : "text-muted-foreground hover:text-foreground",
                          )}
                          onClick={() => setDraft({ ...current(), transport: option.id })}
                        >
                          {option.label}
                        </button>
                      )}
                    </For>
                  </div>
                </div>
                <Show
                  when={current().transport === "stdio"}
                  fallback={
                    <input
                      class={field}
                      placeholder="https://mcp.example.com/mcp"
                      value={current().url}
                      onInput={(event) => setDraft({ ...current(), url: event.currentTarget.value })}
                      aria-label="Address"
                    />
                  }
                >
                  <div class="flex items-center gap-2">
                    <input
                      class={cx(field, "w-40 shrink-0 font-mono")}
                      placeholder="npx"
                      value={current().command}
                      onInput={(event) => setDraft({ ...current(), command: event.currentTarget.value })}
                      aria-label="Command"
                    />
                    <input
                      class={cx(field, "font-mono")}
                      placeholder="-y @figma/mcp-server"
                      value={current().args}
                      onInput={(event) => setDraft({ ...current(), args: event.currentTarget.value })}
                      aria-label="Arguments"
                    />
                  </div>
                </Show>
                <textarea
                  class="min-h-14 w-full rounded-md bg-input px-2 py-1.5 font-mono text-xs text-foreground outline-none placeholder:text-muted-foreground"
                  placeholder={
                    current().transport === "stdio"
                      ? "Environment variables, one per line: API_KEY=…  (left out: kept as they are)"
                      : "Headers, one per line: Authorization: Bearer …  (left out: kept as they are)"
                  }
                  value={current().secrets}
                  onInput={(event) => setDraft({ ...current(), secrets: event.currentTarget.value })}
                  aria-label="Secrets"
                />
                <div class="flex justify-end gap-1.5">
                  <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={!current().name.trim()}>
                    Save
                  </Button>
                </div>
              </form>
            )}
          </Show>
          <For each={servers()}>
            {(server) => (
              <DashboardInfoActionRow
                title={server.name}
                description={
                  <span class="font-mono text-xxs">
                    {server.transport === "stdio" ? [server.command, ...server.args].join(" ") : server.url}
                    <Show when={[...server.envKeys, ...server.headerKeys].length > 0}>
                      <span class="ml-2 font-sans text-muted-foreground opacity-70">
                        secrets: {[...server.envKeys, ...server.headerKeys].join(", ")}
                        {server.secretsEncrypted ? "" : " (not encrypted: no system keychain found, so they're in a file only you can read)"}
                      </span>
                    </Show>
                  </span>
                }
                action={
                  <div class="flex shrink-0 items-center gap-1">
                    <Button variant="ghost" size="icon" class="text-muted-foreground" onClick={() => edit(server)} aria-label={`Edit ${server.name}`}>
                      <Icon name="settings" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      class="text-muted-foreground"
                      onClick={() => void mainBridge.call(MAIN_CHANNELS.MCP_SERVERS_REMOVE, { name: server.name }).then(() => void refetch(), fail("Could not remove the server"))}
                      aria-label={`Remove ${server.name}`}
                    >
                      <Icon name="trash" />
                    </Button>
                    <Toggle
                      checked={server.enabled}
                      onChange={(on) => void mainBridge.call(MAIN_CHANNELS.MCP_SERVERS_SET_ENABLED, { name: server.name, enabled: on }).then(() => void refetch(), fail("Could not change the server"))}
                      label={`${server.name} on`}
                    />
                  </div>
                }
              />
            )}
          </For>
        </DashboardDividedStack>
      </DashboardSurfaceSection>
    </DashboardScrollView>
  );
}
