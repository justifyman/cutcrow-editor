/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow: the agents get exactly one PATH on Windows, whatever Windows called it.

import { spawn } from "node:child_process";
import { describe, expect, it } from "vitest";

import { onePathKey } from "./env";
import { JsonRpcPeer } from "./jsonrpc";

describe("onePathKey", () => {
  it("turns Windows' `Path` into one `PATH`, keeping every folder once", () => {
    const env = onePathKey({ Path: "C:\\Windows\\System32;C:\\Tools", PATH: "C:\\Program Files\\nodejs;c:\\tools", HOME: "x" }, true);
    expect(Object.keys(env).filter((key) => key.toUpperCase() === "PATH")).toEqual(["PATH"]);
    expect(env.PATH).toBe("C:\\Windows\\System32;C:\\Tools;C:\\Program Files\\nodejs");
    expect(env.HOME).toBe("x");
  });

  it("leaves other systems' environments alone", () => {
    const env = { Path: "a", PATH: "b" };
    expect(onePathKey({ ...env }, false)).toEqual(env);
  });
});

describe.skipIf(process.platform === "win32")("JsonRpcPeer", () => {
  it("says why the child stopped when it printed a reason", async () => {
    const child = spawn("sh", ["-c", "read line; echo 'Error: could not find powershell.exe' >&2; exit 3"], { stdio: ["pipe", "pipe", "pipe"] });
    const peer = new JsonRpcPeer(child);
    await expect(peer.request("turn/start")).rejects.toThrow(/^Process exited \(3\): .*could not find powershell\.exe$/);
  });
});
