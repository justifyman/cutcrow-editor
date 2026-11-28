/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow: the CLI agents, run against a stand-in `opencode` that echoes what it was given.

import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CliHarness, failureReason } from "./cli";
import { inheritedEnv } from "./env";

import type { ChatEvent } from "../protocol";
import type { HostEnv } from "./env";

let dir: string;
let env: HostEnv;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "cli-agent-"));
  // Prints its arguments one per line, then "done"; `--version` prints a version.
  const script = `#!/bin/sh
if [ "$1" = "--version" ]; then echo "opencode 0.4.2"; exit 0; fi
if [ "$1" = "--help" ]; then echo "usage: opencode run [--continue] <prompt>"; exit 0; fi
for a in "$@"; do printf '%s\\n' "$a"; done
printf 'mcp: %s\\n' "$OPENCODE_CONFIG_CONTENT"
printf 'done\\n'
`;
  await writeFile(join(dir, "opencode"), script);
  await chmod(join(dir, "opencode"), 0o755);
  const base = inheritedEnv();
  env = { env: { ...base.env, PATH: `${dir}:${base.env.PATH ?? ""}` }, extraDirs: [] };
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe.skipIf(process.platform === "win32")("CliHarness", () => {
  it("finds the CLI and offers its default model", async () => {
    const info = await new CliHarness("opencode", join(dir, "scratch")).probe(env);
    expect(info).toMatchObject({ id: "opencode", status: "ready", version: "0.4.2", defaultModel: "default" });
  });

  it("says it isn't installed when the CLI isn't there", async () => {
    // A home of its own: the CLI's own folder (~/.local/bin for Cursor) is looked in too, and the
    // computer running the tests may well have it installed.
    const home = process.env.HOME;
    process.env.HOME = dir;
    try {
      const info = await new CliHarness("cursor", join(dir, "scratch")).probe({ env: { PATH: dir }, extraDirs: [] });
      expect(info.status).toBe("not-installed");
    } finally {
      process.env.HOME = home;
    }
  });

  it("runs one message, streams the answer, then continues the conversation", async () => {
    const project = await mkdtemp(join(tmpdir(), "cli-project-"));
    const events: ChatEvent[] = [];
    const session = await new CliHarness("opencode", join(dir, "scratch")).open({
      cwd: project,
      model: "default",
      mcp: { name: "cutcrow", url: "http://127.0.0.1:3274/mcp" },
      instructions: "Use Cutcrow's tools.",
      env,
      emit: () => {},
    });
    const first = await session.send("make a title card", "default", (event) => events.push(event));
    expect(first.status).toBe("completed");
    const answer = events.find((event) => event.type === "item.completed");
    expect(answer && answer.type === "item.completed" && answer.item.kind === "assistant" && answer.item.text).toContain("make a title card");
    // OpenCode runs headless, gets the instructions ahead of the message, and isn't continuing yet.
    const text = answer && answer.type === "item.completed" && answer.item.kind === "assistant" ? answer.item.text : "";
    expect(text.split("\n")[0]).toBe("run");
    expect(text).toContain("Use Cutcrow's tools.");
    expect(text.split("\n")).not.toContain("--continue");
    // Cutcrow's tools, in the config OpenCode reads from its environment.
    expect(text).toContain('"url":"http://127.0.0.1:3274/mcp"');

    events.length = 0;
    await session.send("now a lower third", "default", (event) => events.push(event));
    const second = events.find((event) => event.type === "item.completed");
    const secondText = second && second.type === "item.completed" && second.item.kind === "assistant" ? second.item.text : "";
    expect(secondText.split("\n")).toContain("--continue");
    expect(session.resume).toEqual({ cli: { started: true } });
    await rm(project, { recursive: true, force: true });
  });

  it("says in the chat why a run failed, without the JSON around it", async () => {
    await writeFile(join(dir, "opencode"), "#!/bin/sh\nif [ \"$1\" = \"--help\" ]; then exit 0; fi\necho '    }' >&2\necho '  ]' >&2\necho 'Not signed in. Run opencode auth login.' >&2\nexit 1\n");
    const events: ChatEvent[] = [];
    const session = await new CliHarness("opencode", join(dir, "scratch")).open({ cwd: dir, model: "default", mcp: null, env, emit: () => {} });
    await session.send("hello", "default", (event) => events.push(event));
    expect(events).toContainEqual({ type: "item.completed", item: expect.objectContaining({ kind: "notice", level: "error", text: "Not signed in. Run opencode auth login." }) });
  });

  it("keeps the words of a failure and drops its JSON and stack", () => {
    expect(failureReason('{\n  "error": 1\n}\nYOLO mode is enabled.\nRipgrep is not available.\nAn unexpected critical error occurred:IneligibleTierError: This client is no longer supported.\n    at main (cli.js:1)\n')).toBe(
      "This client is no longer supported.",
    );
    expect(failureReason("Starting up\nStill starting\n")).toBe("Starting up\nStill starting");
  });

  it("reports a run that fails with what the CLI said", async () => {
    await writeFile(join(dir, "opencode"), "#!/bin/sh\nif [ \"$1\" = \"--help\" ]; then exit 0; fi\necho 'Not signed in. Run opencode auth login.' >&2\nexit 1\n");
    const session = await new CliHarness("opencode", join(dir, "scratch")).open({ cwd: dir, model: "default", mcp: null, env, emit: () => {} });
    const outcome = await session.send("hello", "default", () => {});
    expect(outcome).toEqual({ status: "failed", error: "Not signed in. Run opencode auth login." });
  });
});
