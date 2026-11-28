/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// The tools the agents need on Windows, which a fresh Windows machine doesn't have: Node.js
// (Remotion, the skills' kits and most agent CLIs run on it) and Git (Claude Code on Windows runs
// its commands in Git Bash, and agents use git). The installer (Squirrel) has no screens, so the
// first-run screen offers them instead, ticked: "Install Node.js and Git (recommended)". Each is
// installed with winget when there is one, else with its official installer (Windows asks for
// admin rights either way). macOS and Linux are left to the user.

import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

import type { WindowsTool } from "./main-channels";

const IS_WINDOWS = process.platform === "win32";

const programFiles = (): string => process.env.ProgramFiles ?? "C:\\Program Files";

type ToolSpec = {
  label: string;
  /** winget's package id. */
  winget: string;
  /** The folder its installer puts the command in, added to PATH once it's there. */
  dir: () => string;
  exe: string;
  command: string;
  versionOutput: RegExp;
  /** Without winget: fetches the official installer and runs it, elevated. */
  official: (dir: string) => Promise<void>;
};

const TOOLS: Record<WindowsTool, ToolSpec> = {
  node: {
    label: "Node.js",
    winget: "OpenJS.NodeJS.LTS",
    dir: () => join(programFiles(), "nodejs"),
    exe: "node.exe",
    command: "node",
    versionOutput: /^v\d+/,
    official: async (dir) => {
      const releases = (await (await fetch("https://nodejs.org/dist/index.json")).json()) as { version: string; lts: string | false }[];
      const lts = releases.find((release) => release.lts);
      if (!lts) throw new Error("nodejs.org listed no LTS release.");
      const name = `node-${lts.version}-${process.arch === "arm64" ? "arm64" : "x64"}.msi`;
      const msi = await download(`https://nodejs.org/dist/${lts.version}/${name}`, join(dir, name));
      await runElevated("msiexec.exe", ["/i", `"${msi}"`, "/passive", "/norestart"]);
    },
  },
  git: {
    label: "Git",
    winget: "Git.Git",
    dir: () => join(programFiles(), "Git", "cmd"),
    exe: "git.exe",
    command: "git",
    versionOutput: /^git version/,
    official: async (dir) => {
      const release = (await (
        await fetch("https://api.github.com/repos/git-for-windows/git/releases/latest", {
          headers: { Accept: "application/vnd.github+json", "User-Agent": "Cutcrow" },
        })
      ).json()) as { assets?: { name: string; browser_download_url: string }[] };
      const suffix = process.arch === "arm64" ? "arm64" : "64-bit";
      const asset = release.assets?.find((a) => new RegExp(`^Git-[\\d.]+-${suffix}\\.exe$`).test(a.name));
      if (!asset) throw new Error("Couldn't find Git for Windows' installer.");
      const exe = await download(asset.browser_download_url, join(dir, asset.name));
      await runElevated(exe, ["/VERYSILENT", "/NORESTART", "/NOCANCEL", "/SP-", "/SUPPRESSMSGBOXES"]);
    },
  },
};

/** Puts a folder on this process's PATH, for the agents started from here after an install. */
function addToPath(dir: string): void {
  const parts = (process.env.PATH ?? "").split(delimiter).filter(Boolean);
  if (!parts.some((part) => part.toLowerCase() === dir.toLowerCase())) process.env.PATH = [dir, ...parts].join(delimiter);
}

function run(file: string, args: string[], timeoutMs: number): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve) => {
    const child = spawn(file, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout?.on("data", (chunk) => (output += chunk));
    child.stderr?.on("data", (chunk) => (output += chunk));
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: null, output: String(error) });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, output });
    });
  });
}

async function download(url: string, to: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed (${response.status}).`);
  await writeFile(to, Buffer.from(await response.arrayBuffer()));
  return to;
}

/** Runs an installer with admin rights: Windows shows its own prompt, and waits for it to finish. */
async function runElevated(file: string, args: string[]): Promise<void> {
  const quote = (value: string) => `'${value.replace(/'/g, "''")}'`;
  await run(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", `Start-Process -FilePath ${quote(file)} -Verb RunAs -Wait -ArgumentList ${args.map(quote).join(",")}`],
    15 * 60_000,
  );
}

/** Whether the tool's command runs here: where its installer puts it, or anywhere on PATH. */
function isInstalled(tool: WindowsTool): Promise<boolean> {
  const spec = TOOLS[tool];
  if (existsSync(join(spec.dir(), spec.exe))) return Promise.resolve(true);
  return new Promise((resolve) => {
    execFile(spec.command, ["--version"], { windowsHide: true, timeout: 10_000, shell: IS_WINDOWS }, (error, stdout) =>
      resolve(!error && spec.versionOutput.test(stdout.trim())),
    );
  });
}

/** The tools to offer on the first-run screen: on Windows, the ones that aren't there yet. */
export async function missingTools(): Promise<WindowsTool[]> {
  if (!IS_WINDOWS) return [];
  const missing: WindowsTool[] = [];
  for (const tool of Object.keys(TOOLS) as WindowsTool[]) {
    if (await isInstalled(tool)) addToPath(TOOLS[tool].dir());
    else missing.push(tool);
  }
  return missing;
}

let installing: Promise<{ ok: boolean; failed: { tool: WindowsTool; error: string }[] }> | null = null;

/** Installs the tools, one after another (winget takes one at a time). Never throws. */
export function installTools(tools: WindowsTool[]): Promise<{ ok: boolean; failed: { tool: WindowsTool; error: string }[] }> {
  installing ??= (async () => {
    const failed: { tool: WindowsTool; error: string }[] = [];
    for (const tool of tools) {
      if (!(tool in TOOLS)) continue;
      const error = await installOne(tool);
      if (error) failed.push({ tool, error });
    }
    return { ok: failed.length === 0, failed };
  })().finally(() => (installing = null));
  return installing;
}

/** Installs one tool; an error message if it couldn't. */
async function installOne(tool: WindowsTool): Promise<string | null> {
  if (!IS_WINDOWS) return "Cutcrow installs these only on Windows.";
  const spec = TOOLS[tool];
  const present = () => existsSync(join(spec.dir(), spec.exe));
  if (await isInstalled(tool)) return done(spec);

  // winget: on every supported Windows 10 and 11; it asks for admin rights itself.
  const winget = await run(
    "winget",
    ["install", "--id", spec.winget, "--exact", "--silent", "--accept-package-agreements", "--accept-source-agreements", "--disable-interactivity"],
    15 * 60_000,
  );
  if (present()) return done(spec);

  // No winget (or it failed): the official installer.
  const dir = join(tmpdir(), `cutcrow-${tool}-${Date.now()}`);
  try {
    await mkdir(dir, { recursive: true });
    await spec.official(dir);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return winget.code === null ? reason : `${reason} (winget: ${winget.output.trim().split("\n").pop() ?? winget.code})`;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
  if (present()) return done(spec);
  return "The installer didn't finish (was the admin prompt declined?).";
}

function done(spec: ToolSpec): null {
  addToPath(spec.dir());
  return null;
}
