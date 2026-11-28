/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow: Settings → Agents, as Cutcrow 2 had it. "Install for me" runs an agent's official
// installer (the one-line command its vendor's docs give) without a terminal, its output going
// to the page line by line; "Sign in" opens a terminal on the agent's own sign-in, so the account
// details only ever go to its vendor; an API key saved here is kept encrypted with the system's
// keychain and only handed to that agent's sessions in the chat.

import { app, safeStorage, shell } from "electron";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { homedir } from "node:os";

import { AGENT_CATALOG, agentEntry, type HarnessId } from "@diffusionstudio/agent-chat";
import { hydrateEnv, which, type HostEnv } from "@diffusionstudio/agent-chat/host/env";

const INSTALL_TIMEOUT_MS = 20 * 60 * 1000;

let envPromise: Promise<HostEnv> | null = null;
/** The login shell's environment, as the agents get it (PATH included). */
const agentEnv = (): Promise<HostEnv> => (envPromise ??= hydrateEnv());

/** Where each official installer puts its CLI, beyond PATH (Cutcrow 2 looked in the same places). */
function installDirs(): string[] {
  const home = homedir();
  const local = process.env.LOCALAPPDATA ?? join(home, "AppData", "Local");
  return [
    join(home, ".local", "bin"),
    join(home, ".opencode", "bin"),
    join(home, ".npm-global", "bin"),
    ...(process.platform === "win32" ? [join(local, "Programs", "OpenAI", "Codex", "bin")] : []),
  ];
}

async function binaryOf(id: HarnessId): Promise<string | null> {
  const env = await agentEnv();
  const host = { ...env, extraDirs: [...env.extraDirs, ...installDirs()] };
  for (const name of agentEntry(id).bins) {
    const found = which(name, host);
    if (found) return found;
  }
  return null;
}

// --- install --------------------------------------------------------------

/** Whether this computer has an official installer for the agent. */
export function canInstall(id: HarnessId): boolean {
  const install = agentEntry(id).install;
  return process.platform === "win32" ? !!install.windows : !!install.posix;
}

/** Runs the official installer; each line of its output goes to `onLine`. Resolves with whether it worked. */
export async function installAgent(id: HarnessId, onLine: (line: string) => void): Promise<{ ok: boolean; message: string }> {
  const entry = agentEntry(id);
  const env = await agentEnv();
  let program: string;
  let args: string[];
  if (process.platform === "win32") {
    if (!entry.install.windows) return { ok: false, message: `${entry.label} has no installer for Windows. See ${entry.docs}.` };
    program = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    args = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", entry.install.windows];
  } else {
    const posix = entry.install.posix;
    if (!posix) return { ok: false, message: `${entry.label} has no installer for this system. See ${entry.docs}.` };
    const bash = ["/bin/bash", "/usr/bin/bash"].find((path) => existsSync(path));
    if (!bash) return { ok: false, message: "This computer has no bash." };
    const script =
      "command" in posix
        ? posix.command
        : `set -o pipefail; if command -v curl >/dev/null 2>&1; then curl -fsSL ${posix.url}; ` +
          `elif command -v wget >/dev/null 2>&1; then wget -qO- ${posix.url}; ` +
          `else echo 'Installing needs curl or wget, and this computer has neither.' >&2; exit 127; fi | ${posix.shell}`;
    program = bash;
    args = ["-lc", script];
  }

  onLine(`$ ${process.platform === "win32" ? entry.install.windows : args[1]}`);
  return new Promise((resolve) => {
    const child = spawn(program, args, {
      cwd: homedir(),
      env: { ...env.env, CODEX_NON_INTERACTIVE: "1", CI: "1" },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    const timer = setTimeout(() => child.kill(), INSTALL_TIMEOUT_MS);
    let tail = "";
    const read = (chunk: Buffer) => {
      const text = tail + chunk.toString("utf8").replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "");
      const lines = text.split(/\r?\n|\r/);
      tail = lines.pop() ?? "";
      for (const line of lines) if (line.trim()) onLine(line);
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ ok: false, message: error.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (tail.trim()) onLine(tail);
      resolve(code === 0 ? { ok: true, message: `${entry.label} is installed.` } : { ok: false, message: `The installer stopped (exit ${code}).` });
    });
  });
}

// --- sign in --------------------------------------------------------------

const quote = (text: string) => `'${text.replace(/'/g, `'\\''`)}'`;

/** Linux terminals and how each is told to run a command, the user's own first. */
const LINUX_TERMINALS: [string, (command: string) => string[]][] = [
  ["x-terminal-emulator", (command) => ["-e", "bash", "-lc", command]],
  ["gnome-terminal", (command) => ["--", "bash", "-lc", command]],
  ["konsole", (command) => ["-e", "bash", "-lc", command]],
  ["xfce4-terminal", (command) => ["-x", "bash", "-lc", command]],
  ["kgx", (command) => ["--", "bash", "-lc", command]],
  ["kitty", (command) => ["bash", "-lc", command]],
  ["alacritty", (command) => ["-e", "bash", "-lc", command]],
  ["wezterm", (command) => ["start", "--", "bash", "-lc", command]],
  ["foot", (command) => ["bash", "-lc", command]],
  ["xterm", (command) => ["-e", "bash", "-lc", command]],
];

/**
 * Opens a terminal running the agent's own sign-in (`claude auth login`, `codex login`…; the
 * agent itself for the ones that sign in when they first open). Resolves with what happened, or
 * with the command to run by hand when no terminal could be opened.
 */
export async function signInAgent(id: HarnessId): Promise<{ opened: boolean; command: string }> {
  const entry = agentEntry(id);
  const binary = await binaryOf(id);
  if (!binary) throw new Error(`${entry.label} isn't installed yet. Install it first.`);
  const command = [binary, ...entry.login].map((part) => (/\s/.test(part) ? `"${part}"` : part)).join(" ");
  const env = await agentEnv();

  if (process.platform === "darwin") {
    const script = `tell application "Terminal" to do script ${JSON.stringify(command)}\ntell application "Terminal" to activate`;
    spawn("osascript", ["-e", script], { detached: true, stdio: "ignore" }).unref();
    return { opened: true, command };
  }
  if (process.platform === "win32") {
    spawn("cmd.exe", ["/c", "start", "", "powershell", "-NoExit", "-Command", `& ${JSON.stringify(binary)} ${entry.login.join(" ")}`], {
      detached: true,
      stdio: "ignore",
      windowsHide: false,
    }).unref();
    return { opened: true, command };
  }

  const run = `${[binary, ...entry.login].map(quote).join(" ")}; echo; read -r -p "Done. Press Enter to close this window." _`;
  const terminals: [string, (command: string) => string[]][] = [
    ...(process.env.TERMINAL ? [[process.env.TERMINAL, (c: string) => ["-e", "bash", "-lc", c]] as [string, (command: string) => string[]]] : []),
    ...LINUX_TERMINALS,
  ];
  for (const [name, argsFor] of terminals) {
    const path = which(name, env);
    if (!path) continue;
    const child = spawn(path, argsFor(run), { detached: true, stdio: "ignore", env: env.env });
    const started = await new Promise<boolean>((resolve) => {
      child.once("error", () => resolve(false));
      child.once("spawn", () => resolve(true));
    });
    if (started) {
      child.unref();
      return { opened: true, command };
    }
  }
  return { opened: false, command };
}

export const openAgentDocs = (id: HarnessId): Promise<void> => shell.openExternal(agentEntry(id).docs);

// --- API keys -------------------------------------------------------------

const keysFile = (): string => join(app.getPath("userData"), "agent-keys.json");

type StoredKeys = Partial<Record<HarnessId, string>>;

async function readKeys(): Promise<StoredKeys> {
  try {
    const sealed = JSON.parse(await readFile(keysFile(), "utf8")) as Record<string, string>;
    const keys: StoredKeys = {};
    for (const [id, value] of Object.entries(sealed)) {
      try {
        keys[id as HarnessId] = value.startsWith("enc:") ? safeStorage.decryptString(Buffer.from(value.slice(4), "base64")) : value.replace(/^plain:/, "");
      } catch {
        // Sealed on another computer or account: gone.
      }
    }
    return keys;
  } catch {
    return {};
  }
}

async function writeKeys(keys: StoredKeys): Promise<void> {
  const sealed: Record<string, string> = {};
  for (const [id, value] of Object.entries(keys)) {
    if (!value) continue;
    sealed[id] = safeStorage.isEncryptionAvailable() ? `enc:${safeStorage.encryptString(value).toString("base64")}` : `plain:${value}`;
  }
  await mkdir(dirname(keysFile()), { recursive: true });
  await writeFile(keysFile(), JSON.stringify(sealed, null, 2), { mode: 0o600 });
}

const mask = (key: string) => (key.length <= 10 ? "••••" : `${key.slice(0, 6)}…${key.slice(-4)}`);

/** Which agents have a key saved, masked. */
export async function listAgentKeys(): Promise<Partial<Record<HarnessId, string>>> {
  const keys = await readKeys();
  return Object.fromEntries(Object.entries(keys).map(([id, value]) => [id, mask(value!)]));
}

export async function setAgentKey(id: HarnessId, key: string | null): Promise<void> {
  if (!agentEntry(id).key) throw new Error(`${agentEntry(id).label} doesn't take an API key here.`);
  const keys = await readKeys();
  const clean = key?.trim();
  if (clean) keys[id] = clean;
  else delete keys[id];
  await writeKeys(keys);
}

/** The saved keys as the variables each agent reads, for the chat's sessions. */
export async function agentKeyEnv(): Promise<Partial<Record<HarnessId, Record<string, string>>>> {
  const keys = await readKeys();
  const env: Partial<Record<HarnessId, Record<string, string>>> = {};
  for (const entry of AGENT_CATALOG) {
    const value = keys[entry.id];
    if (value && entry.key) env[entry.id] = { [entry.key.env]: value };
  }
  return env;
}
