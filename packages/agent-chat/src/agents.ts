/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow: the agents Cutcrow's chat works with, as the app, the settings and the host all need
// to know them — name, binary, sign-in command, official installer, the API key each one takes.
// Browser-safe: data only. Commands are each vendor's own, from its documentation.

import type { HarnessId } from "./protocol";

export type AgentCatalogEntry = {
  id: HarnessId;
  label: string;
  vendor: string;
  /** The binary's names, first found wins. */
  bins: string[];
  /** Its own sign-in, after the binary; empty when it signs in the first time it opens. */
  login: string[];
  /** The official installer: a script piped to a shell, or a command, on macOS and Linux; a PowerShell line on Windows. */
  install: { posix?: { url: string; shell: "bash" | "sh" } | { command: string }; windows?: string };
  docs: string;
  /** The API key it takes instead of an account, and the variable it reads it from. */
  key?: { env: string; name: string; hint: string };
  /** "full": the chat shows its steps and questions; "text": its answer only (one run per message). */
  chat: "full" | "text";
};

export const AGENT_CATALOG: readonly AgentCatalogEntry[] = [
  {
    id: "claude",
    label: "Claude Code",
    vendor: "Anthropic",
    bins: ["claude"],
    login: ["auth", "login"],
    install: { posix: { url: "https://claude.ai/install.sh", shell: "bash" }, windows: "irm https://claude.ai/install.ps1 | iex" },
    docs: "https://code.claude.com/docs/en/quickstart",
    key: { env: "ANTHROPIC_API_KEY", name: "Anthropic API key", hint: "sk-ant-…" },
    chat: "full",
  },
  {
    id: "codex",
    label: "Codex",
    vendor: "OpenAI",
    bins: ["codex"],
    login: ["login"],
    install: { posix: { url: "https://chatgpt.com/codex/install.sh", shell: "sh" }, windows: "irm https://chatgpt.com/codex/install.ps1 | iex" },
    docs: "https://developers.openai.com/codex/cli",
    key: { env: "OPENAI_API_KEY", name: "OpenAI API key", hint: "sk-proj-…" },
    chat: "full",
  },
  {
    id: "cursor",
    label: "Cursor",
    vendor: "Anysphere",
    bins: ["cursor-agent"],
    login: ["login"],
    install: { posix: { url: "https://cursor.com/install", shell: "bash" } },
    docs: "https://cursor.com/cli",
    key: { env: "CURSOR_API_KEY", name: "Cursor API key", hint: "key_…" },
    chat: "text",
  },
  {
    id: "opencode",
    label: "OpenCode",
    vendor: "OpenCode",
    bins: ["opencode"],
    login: ["auth", "login"],
    install: { posix: { url: "https://opencode.ai/install", shell: "bash" }, windows: "npm install -g opencode-ai" },
    docs: "https://opencode.ai/docs",
    chat: "text",
  },
];

export function agentEntry(id: HarnessId): AgentCatalogEntry {
  return AGENT_CATALOG.find((entry) => entry.id === id)!;
}
