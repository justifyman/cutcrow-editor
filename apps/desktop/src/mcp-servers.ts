/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// The user's own MCP servers (Settings → MCP servers), for the agents in Cutcrow's chat panel:
// a command line (stdio) or an http(s) address. The list is `<userData>/mcp-servers.json`.
// Secrets (environment variable values, header values) are encrypted with the system's keychain
// (Electron's safeStorage) and only decrypted to hand to the chat's agent host.

import { app, safeStorage } from "electron";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import type { McpServerInput, McpServerInfo } from "./main-channels";

type Stored = {
  name: string;
  enabled: boolean;
  transport: "stdio" | "http";
  command?: string;
  args?: string[];
  url?: string;
  /** Encrypted values, by variable or header name. */
  env?: Record<string, string>;
  headers?: Record<string, string>;
};

/** What the agent host is given for one server. */
export type ResolvedMcpServer =
  | { type: "stdio"; command: string; args: string[]; env: Record<string, string> }
  | { type: "http"; url: string; headers: Record<string, string> };

/** The name Cutcrow's own server takes; a user's server can't. */
const RESERVED = new Set(["cutcrow"]);

const file = (): string => join(app.getPath("userData"), "mcp-servers.json");

async function load(): Promise<Stored[]> {
  try {
    const parsed = JSON.parse(await readFile(file(), "utf8")) as unknown;
    return Array.isArray(parsed) ? (parsed as Stored[]) : [];
  } catch {
    return [];
  }
}

async function store(list: Stored[]): Promise<void> {
  await mkdir(dirname(file()), { recursive: true });
  await writeFile(file(), JSON.stringify(list, null, 2), { mode: 0o600 });
}

const encrypt = (value: string): string =>
  safeStorage.isEncryptionAvailable() ? `enc:${safeStorage.encryptString(value).toString("base64")}` : `plain:${value}`;

const decrypt = (value: string): string => {
  if (value.startsWith("enc:")) {
    try {
      return safeStorage.decryptString(Buffer.from(value.slice(4), "base64"));
    } catch {
      return "";
    }
  }
  return value.startsWith("plain:") ? value.slice(6) : value;
};

const sealAll = (values: Record<string, string> | undefined): Record<string, string> =>
  Object.fromEntries(Object.entries(values ?? {}).filter(([key]) => key.trim()).map(([key, value]) => [key.trim(), encrypt(value)]));

const openAll = (values: Record<string, string> | undefined): Record<string, string> =>
  Object.fromEntries(Object.entries(values ?? {}).map(([key, value]) => [key, decrypt(value)]));

/** The list as Settings shows it: names of secrets, never their values. */
export async function listMcpServers(): Promise<McpServerInfo[]> {
  return (await load()).map((server) => ({
    name: server.name,
    enabled: server.enabled,
    transport: server.transport,
    command: server.command ?? "",
    args: server.args ?? [],
    url: server.url ?? "",
    envKeys: Object.keys(server.env ?? {}),
    headerKeys: Object.keys(server.headers ?? {}),
    secretsEncrypted: [...Object.values(server.env ?? {}), ...Object.values(server.headers ?? {})].every((value) => value.startsWith("enc:")),
  }));
}

function check(input: McpServerInput): void {
  if (!/^[a-zA-Z0-9_-]{1,40}$/.test(input.name)) throw new Error("A server's name is letters, digits, - and _ (40 at most).");
  if (RESERVED.has(input.name.toLowerCase())) throw new Error(`"${input.name}" is Cutcrow's own server; choose another name.`);
  if (input.transport === "stdio" && !input.command?.trim()) throw new Error("A command-line server needs its command.");
  if (input.transport === "http") {
    try {
      const url = new URL(input.url ?? "");
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
    } catch {
      throw new Error("That isn't an http(s) address.");
    }
  }
}

/**
 * Adds a server or replaces the one with the same name (`previous` renames). Secrets left out
 * of `input` keep their stored values; an empty value removes one.
 */
export async function saveMcpServer(input: McpServerInput, previous?: string): Promise<void> {
  check(input);
  const list = await load();
  const old = list.find((server) => server.name === (previous ?? input.name));
  if (list.some((server) => server.name === input.name && server !== old)) throw new Error(`There's already a server called "${input.name}".`);
  const merge = (kept: Record<string, string> | undefined, given: Record<string, string> | undefined) => {
    const out: Record<string, string> = { ...(kept ?? {}) };
    for (const [key, value] of Object.entries(given ?? {})) {
      if (value === "") delete out[key];
      else out[key] = encrypt(value);
    }
    return out;
  };
  const next: Stored = {
    name: input.name,
    enabled: input.enabled ?? old?.enabled ?? true,
    transport: input.transport,
    ...(input.transport === "stdio"
      ? { command: input.command!.trim(), args: input.args ?? [], env: old ? merge(old.env, input.env) : sealAll(input.env) }
      : { url: input.url!.trim(), headers: old ? merge(old.headers, input.headers) : sealAll(input.headers) }),
  };
  await store(old ? list.map((server) => (server === old ? next : server)) : [...list, next]);
}

export async function removeMcpServer(name: string): Promise<void> {
  await store((await load()).filter((server) => server.name !== name));
}

export async function setMcpServerEnabled(name: string, enabled: boolean): Promise<void> {
  await store((await load()).map((server) => (server.name === name ? { ...server, enabled } : server)));
}

/** The servers that are on, secrets decrypted, for the chat's agent host only. */
export async function resolvedMcpServers(): Promise<Record<string, ResolvedMcpServer>> {
  const out: Record<string, ResolvedMcpServer> = {};
  for (const server of await load()) {
    if (!server.enabled) continue;
    if (server.transport === "stdio" && server.command) {
      out[server.name] = { type: "stdio", command: server.command, args: server.args ?? [], env: openAll(server.env) };
    } else if (server.transport === "http" && server.url) {
      out[server.name] = { type: "http", url: server.url, headers: openAll(server.headers) };
    }
  }
  return out;
}
