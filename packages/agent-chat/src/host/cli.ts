/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow: Cursor and OpenCode in the chat, the
// way Cutcrow 2 ran them: each message is one run of the agent's own CLI in its headless mode,
// in the project folder, with Cutcrow's tools reachable over MCP the way that CLI documents.
// The chat shows its answer (no step cards: these CLIs don't report their steps to us), and
// it acts without asking, since nothing can be asked mid-run (Cutcrow 2's "Run any command").
// A run that can continue the CLI's last conversation does; one that can't is given the chat
// so far.
//
// Flags come from each CLI's own documentation (and Cutcrow 2, which shipped them); the ones a
// CLI may not have (resuming) are only passed when its `--help` lists them.

import { spawn, type ChildProcess } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { agentEntry } from "../agents";
import { HARNESS_LABELS } from "../protocol";
import { killTree, needsShell, parseVersion, quoteArg, runOnce, which } from "./env";
import { newItemId, skillsInstructions, type Emit, type Harness, type HarnessSession, type OpenOptions, type ResumeCursor, type TurnOutcome } from "./harness";

import type { HarnessId, HarnessInfo, HarnessModel, RequestResponse } from "../protocol";
import type { HostEnv } from "./env";

export type CliHarnessId = Exclude<HarnessId, "claude" | "codex">;

type RunInput = {
  /** What this run sends: the message, with the instructions and the chat so far when needed. */
  prompt: string;
  /** The message alone. */
  text: string;
  /** Cutcrow's instructions and skills, for CLIs that take them separately. */
  rules: string;
  resume: boolean;
  model: string;
  cwd: string;
  mcpUrl: string | null;
  /** The CLI's `--help`, to tell which flags it has. */
  help: string;
  /** A folder of the host's for files a run needs. */
  scratch: string;
};

type CliSpec = {
  /** Folders its official installer uses, searched after PATH. */
  dirs(home: string): string[];
  args(input: RunInput): string[];
  env?(input: RunInput): Record<string, string>;
  /** Makes Cutcrow's tools known to it before a run. */
  prepare?(input: RunInput): Promise<void>;
  /** Whether a run can continue the CLI's previous conversation in this folder. */
  canResume(help: string): boolean;
  /** Whether the rules go in their own flag (otherwise they lead the first message). */
  separateRules?: boolean;
};

const ROOT_COMMANDS = ["sudo", "doas", "pkexec", "su", "run0"];
const CONTEXT_MAX = 6000;

/** Adds Cutcrow's server to a JSON config's `mcpServers`, leaving everything else in it alone. */
async function mergeMcpJson(file: string, entry: Record<string, unknown>): Promise<void> {
  let config: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(await readFile(file, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) config = parsed as Record<string, unknown>;
  } catch {
    // None yet, or unreadable: a fresh one, but never over a file we couldn't read.
    if (existsSync(file)) return;
  }
  const servers = (config.mcpServers && typeof config.mcpServers === "object" ? config.mcpServers : {}) as Record<string, unknown>;
  if (JSON.stringify(servers.cutcrow) === JSON.stringify(entry)) return;
  config.mcpServers = { ...servers, cutcrow: entry };
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(config, null, 2) + "\n", { mode: 0o600 });
}

const SPECS: Record<CliHarnessId, CliSpec> = {
  cursor: {
    dirs: (home) => [join(home, ".local", "bin")],
    canResume: () => false,
    args: (input) => ["-p", input.prompt, "--output-format", "text", "--force", ...(input.model !== "default" ? ["--model", input.model] : [])],
    prepare: async (input) => {
      if (input.mcpUrl) await mergeMcpJson(join(homedir(), ".cursor", "mcp.json"), { url: input.mcpUrl });
    },
  },
  opencode: {
    dirs: (home) => [join(home, ".opencode", "bin")],
    canResume: () => true,
    args: (input) => ["run", ...(input.resume ? ["--continue"] : []), ...(input.model !== "default" ? ["--model", input.model] : []), input.prompt],
    env: (input) => {
      const bash: Record<string, string> = { "*": "allow" };
      for (const command of ROOT_COMMANDS) bash[`${command} *`] = "deny";
      return {
        ...(input.mcpUrl ? { OPENCODE_CONFIG_CONTENT: JSON.stringify({ mcp: { cutcrow: { type: "remote", url: input.mcpUrl, enabled: true } } }) } : {}),
        OPENCODE_PERMISSION: JSON.stringify({ bash, edit: "allow", webfetch: "allow" }),
      };
    },
  },
};

/**
 * What a failed run said, for the chat: its last few lines that are words, not the tail of a JSON
 * dump or a stack trace.
 */
export function failureReason(stderr: string): string {
  const lines = stderr
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /[A-Za-z]{3,}/.test(line) && !/^[\[\]{}(),"':\s]/.test(line) && !/^at\s/.test(line));
  // The lines that say what went wrong, when some do, without "SomethingError:" in front.
  const problems = lines.filter((line) => /error|not supported|unauthori[sz]ed|sign.?in|log.?in|expired|denied|quota|invalid|not found|failed/i.test(line));
  const chosen = (problems.length ? problems : lines).slice(-3);
  return chosen.map((line) => line.replace(/^.*?\b[A-Z]\w*Error:\s*/, "")).join("\n");
}

/** The one model a CLI agent offers here: whichever it's set to use. */
const DEFAULT_MODELS: HarnessModel[] = [{ id: "default", label: "Its default model" }];

/** Terminal colour and cursor codes, which some CLIs print even without a terminal. */
const ANSI = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007]*\u0007/g;

function binaryOf(id: CliHarnessId, env: HostEnv): string | null {
  const home = homedir();
  const override = env.env[`CUTCROW_${id.toUpperCase()}_PATH`];
  if (override && existsSync(override)) return override;
  const host: HostEnv = { ...env, extraDirs: [...env.extraDirs, ...SPECS[id].dirs(home)] };
  for (const name of agentEntry(id).bins) {
    const found = which(name, host);
    if (found) return found;
  }
  return null;
}

/** Help text per binary, read once: which flags it has. */
const helpCache = new Map<string, Promise<string>>();
const helpOf = (binary: string, env: HostEnv): Promise<string> => {
  let help = helpCache.get(binary);
  if (!help) {
    help = runOnce(binary, ["--help"], env, 8000).then((text) => text ?? "");
    helpCache.set(binary, help);
  }
  return help;
};

export class CliHarness implements Harness {
  readonly id: CliHarnessId;
  private readonly scratch: string;

  constructor(id: CliHarnessId, scratch = join(tmpdir(), "cutcrow-agents")) {
    this.id = id;
    this.scratch = scratch;
  }

  async probe(env: HostEnv): Promise<HarnessInfo> {
    const label = HARNESS_LABELS[this.id];
    const binary = binaryOf(this.id, env);
    if (!binary) return { id: this.id, label, status: "not-installed", detail: `Install ${label} from Settings → Agents`, models: [] };
    // Signed in or not, the CLI says so itself on the first message.
    const version = parseVersion(await runOnce(binary, ["--version"], env, 8000));
    return { id: this.id, label, status: "ready", version, models: DEFAULT_MODELS, defaultModel: "default" };
  }

  async open(options: OpenOptions): Promise<HarnessSession> {
    const binary = binaryOf(this.id, options.env);
    if (!binary) throw new Error(`${HARNESS_LABELS[this.id]} is not installed`);
    return new CliSession(this.id, binary, options, join(this.scratch, this.id), await helpOf(binary, options.env));
  }
}

class CliSession implements HarnessSession {
  private readonly id: CliHarnessId;
  private readonly binary: string;
  private readonly options: OpenOptions;
  private readonly scratch: string;
  private readonly help: string;
  private started: boolean;
  /** The chat so far, for a CLI that can't continue its own conversation. */
  private readonly history: string[] = [];
  private child: ChildProcess | null = null;
  private interrupted = false;

  constructor(id: CliHarnessId, binary: string, options: OpenOptions, scratch: string, help: string) {
    this.id = id;
    this.binary = binary;
    this.options = options;
    this.scratch = scratch;
    this.help = help;
    this.started = !!(options.resume && "cli" in options.resume && options.resume.cli.started);
  }

  get resume(): ResumeCursor {
    return { cli: { started: this.started } };
  }

  private rules(): string {
    const skills = skillsInstructions(this.options.extensions?.skills ?? []);
    return [this.options.instructions ?? "", skills].filter(Boolean).join("\n\n");
  }

  async send(text: string, model: string, emit: Emit): Promise<TurnOutcome> {
    const spec = SPECS[this.id];
    const resume = this.started && spec.canResume(this.help);
    const rules = this.rules();
    const context = !spec.canResume(this.help) && this.history.length ? `The conversation so far:\n${this.history.join("\n\n").slice(-CONTEXT_MAX)}\n\nNow:\n` : "";
    const lead = !resume && !spec.separateRules && rules ? `${rules}\n\n` : "";
    // A message starting with a dash would read as an option.
    const body = `${lead}${context}${text}`;
    const input: RunInput = {
      prompt: body.startsWith("-") ? ` ${body}` : body,
      text,
      rules,
      resume,
      model,
      cwd: this.options.cwd,
      mcpUrl: this.options.mcp?.url ?? null,
      help: this.help,
      scratch: this.scratch,
    };
    try {
      await spec.prepare?.(input);
    } catch (error) {
      emit({ type: "item.completed", item: { id: newItemId("n"), kind: "notice", level: "info", text: `Couldn't give ${HARNESS_LABELS[this.id]} Cutcrow's tools: ${(error as Error).message}` } });
    }

    const itemId = newItemId("a");
    emit({ type: "item.started", item: { id: itemId, kind: "assistant", text: "" } });
    this.interrupted = false;
    let output = "";
    let errors = "";
    const code = await new Promise<number | null>((done) => {
      const child = spawn(needsShell(this.binary) ? `"${this.binary}"` : this.binary, spec.args(input).map(quoteArg), {
        cwd: this.options.cwd,
        env: { ...this.options.env.env, ...spec.env?.(input), NO_COLOR: "1", CI: "1" },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
        shell: needsShell(this.binary),
      });
      this.child = child;
      child.stdout?.setEncoding("utf8");
      child.stderr?.setEncoding("utf8");
      child.stdout?.on("data", (chunk: string) => {
        const clean = chunk.replace(ANSI, "");
        output += clean;
        if (clean) emit({ type: "item.delta", itemId, text: clean });
      });
      child.stderr?.on("data", (chunk: string) => {
        errors = (errors + chunk.replace(ANSI, "")).slice(-4000);
      });
      child.on("error", (error) => {
        errors += error.message;
        done(null);
      });
      child.on("close", (exit) => done(exit));
    });
    this.child = null;
    const answer = output.trim();
    emit({ type: "item.completed", item: { id: itemId, kind: "assistant", text: answer } });

    if (this.interrupted) return { status: "interrupted" };
    if (code !== 0 && !answer) {
      const reason = failureReason(errors) || `${HARNESS_LABELS[this.id]} stopped (exit ${code ?? "error"}).`;
      // Said in the chat, as Claude Code's and Codex's failures are.
      emit({ type: "item.completed", item: { id: newItemId("n"), kind: "notice", level: "error", text: reason } });
      return { status: "failed", error: reason };
    }
    this.started = true;
    this.history.push(`User: ${text}`, `${HARNESS_LABELS[this.id]}: ${answer}`);
    return { status: "completed" };
  }

  respond(_requestId: string, _response: RequestResponse): void {
    // These CLIs never ask Cutcrow anything mid-run.
  }

  async interrupt(): Promise<void> {
    if (!this.child) return;
    this.interrupted = true;
    await killTree(this.child);
  }

  async close(): Promise<void> {
    await this.interrupt();
  }
}
