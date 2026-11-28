/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

let userData = "";
const packaged = { value: true };

vi.mock("electron", () => ({
  app: {
    get isPackaged() {
      return packaged.value;
    },
    getPath: () => userData,
  },
  safeStorage: { isEncryptionAvailable: () => false, encryptString: () => Buffer.alloc(0), decryptString: () => "" },
}));

const { activate, entitlement, interpretVerify, normalizeKey } = await import("./license");

const ONE_TIME = "NzH_-LA1QyGbHkbLtBHDSg==";
const DAY = 24 * 60 * 60 * 1000;
const ok = (purchase: object, uses = 1) => JSON.stringify({ success: true, uses, purchase: { product_id: ONE_TIME, ...purchase } });

describe("interpretVerify", () => {
  it("accepts a good purchase", () => {
    expect(interpretVerify(200, ok({ email: "a@b.c" }), ONE_TIME)).toEqual({ kind: "valid", uses: 1, email: "a@b.c", subscription: false });
    expect(interpretVerify(200, ok({ subscription_id: "s1", recurrence: "monthly" }), ONE_TIME)).toMatchObject({ kind: "valid", subscription: true });
  });
  it("refuses refunds, chargebacks, open disputes and other products", () => {
    expect(interpretVerify(200, ok({ refunded: true }), ONE_TIME).kind).toBe("rejected");
    expect(interpretVerify(200, ok({ chargebacked: "true" }), ONE_TIME).kind).toBe("rejected");
    expect(interpretVerify(200, ok({ disputed: true }), ONE_TIME).kind).toBe("rejected");
    expect(interpretVerify(200, ok({ disputed: true, dispute_won: true }), ONE_TIME).kind).toBe("valid");
    expect(interpretVerify(200, ok({ product_id: "other" }), ONE_TIME)).toMatchObject({ kind: "rejected", message: expect.stringContaining("different product") });
  });
  it("refuses an ended subscription, not a cancelled one still running", () => {
    expect(interpretVerify(200, ok({ subscription_ended_at: new Date(Date.now() - DAY).toISOString() }), ONE_TIME).kind).toBe("rejected");
    expect(interpretVerify(200, ok({ subscription_cancelled_at: new Date().toISOString(), subscription_ended_at: new Date(Date.now() + DAY).toISOString() }), ONE_TIME).kind).toBe("valid");
  });
  it("tells an unknown key from Gumroad being unreachable", () => {
    expect(interpretVerify(404, "{}", ONE_TIME).kind).toBe("rejected");
    expect(interpretVerify(503, "", ONE_TIME).kind).toBe("unavailable");
    expect(interpretVerify(200, "<html>", ONE_TIME).kind).toBe("unavailable");
  });
});

describe("normalizeKey", () => {
  it("trims pasted keys and refuses what isn't one", () => {
    expect(normalizeKey('  "ABCD1234-EF567890-12345678-9ABCDEF0" ')).toBe("ABCD1234-EF567890-12345678-9ABCDEF0");
    expect(normalizeKey("hello")).toBeNull();
    expect(normalizeKey("not a key at all!")).toBeNull();
  });
});

describe("entitlement", () => {
  beforeEach(async () => {
    userData = await mkdtemp(join(tmpdir(), "cutcrow-license-"));
    packaged.value = true;
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(userData, { recursive: true, force: true });
  });

  it("is a 7-day trial from the first launch, then locked", async () => {
    expect(await entitlement()).toMatchObject({ state: "trial", daysLeft: 7 });
    await writeFile(join(userData, "trial.json"), JSON.stringify({ startedAt: Date.now() - 6.5 * DAY }));
    expect(await entitlement()).toMatchObject({ state: "trial", daysLeft: 1 });
    await writeFile(join(userData, "trial.json"), JSON.stringify({ startedAt: Date.now() - 8 * DAY }));
    expect(await entitlement()).toMatchObject({ state: "locked", reason: "Your 7-day trial has ended." });
  });

  it("keeps the earliest start when one record is deleted or the clock goes back", async () => {
    await writeFile(join(userData, ".cutcrow-trial.json"), JSON.stringify({ startedAt: Date.now() - 8 * DAY }));
    expect(await entitlement()).toMatchObject({ state: "locked" });
    await writeFile(join(userData, "trial.json"), JSON.stringify({ startedAt: Date.now() + 30 * DAY }));
    expect(await entitlement()).toMatchObject({ state: "locked" });
    await rm(join(userData, ".cutcrow-trial.json"));
    await writeFile(join(userData, "trial.json"), JSON.stringify({ startedAt: Date.now() + 30 * DAY }));
    expect(await entitlement()).toMatchObject({ state: "trial", daysLeft: 7 });
  });

  it("never locks a development build", async () => {
    packaged.value = false;
    await writeFile(join(userData, "trial.json"), JSON.stringify({ startedAt: Date.now() - 30 * DAY }));
    expect(await entitlement()).toEqual({ state: "development" });
  });

  it("unlocks with a key Gumroad accepts, and counts this computer", async () => {
    await writeFile(join(userData, "trial.json"), JSON.stringify({ startedAt: Date.now() - 30 * DAY }));
    const fetch = vi.fn(async () => new Response(ok({ email: "a@b.c" }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    expect(await activate("ABCD1234-EF567890-12345678-9ABCDEF0")).toMatchObject({ state: "licensed", plan: "one-time", email: "a@b.c", key: "ABCD…DEF0" });
    const body = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as URLSearchParams;
    expect(body.get("product_id")).toBe(ONE_TIME);
    expect(body.get("increment_uses_count")).toBe("true");
  });

  it("refuses a key already on three computers", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(ok({}, 4), { status: 200 })));
    await expect(activate("ABCD1234-EF567890-12345678-9ABCDEF0")).rejects.toThrow(/already active on 3 computers/);
    expect((await entitlement()).state).toBe("trial");
  });
});
