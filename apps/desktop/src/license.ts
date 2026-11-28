/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow's licence (not part of Diffusion Studio's MPL-covered code).
//
// A 7-day trial from the first launch, then a licence key from Gumroad: $9 a month (a membership
// product) or $59 once (the one-time product, which is also the one 2.x's $34 keys belong to, so
// those keep working). Without either, the app locks until a key is entered.
//
// Keys are checked against Gumroad's licence API on activation (counting the computer, three at
// most) and again every few days; a check that can't reach Gumroad keeps a licence for a month
// before it asks again. The key is kept encrypted with the system keychain where there is one.
//
//   <userData>/license.json   the activated key and when it was last checked
//   <userData>/trial.json     when the trial started (also <appData>/.cutcrow-trial.json)

import { app, safeStorage } from "electron";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import type { Entitlement, LicensePlan } from "./main-channels";

export const LICENSE_CONFIG = {
  verifyUrl: "https://api.gumroad.com/v2/licenses/verify",
  /** Gumroad products whose keys unlock Cutcrow, checked in this order. */
  products: [
    {
      // Lifetime, $59 once: the product Cutcrow 2's keys belong to, so those work here too.
      plan: "one-time" as LicensePlan,
      id: "NzH_-LA1QyGbHkbLtBHDSg==",
      checkoutUrl: "https://cutcrow.gumroad.com/l/cutcrowlife",
    },
    {
      // Monthly, $9 a month.
      plan: "monthly" as LicensePlan,
      id: "LE-raLOxapwhVhnoeAkxGA==",
      checkoutUrl: "https://cutcrow.gumroad.com/l/cutcrow",
    },
  ],
  maxActivations: 3,
  reverifyDays: 7,
  offlineGraceDays: 30,
  trialDays: 7,
  libraryUrl: "https://app.gumroad.com/library",
};

const DAY = 24 * 60 * 60 * 1000;

type StoredLicense = {
  key: string;
  plan: LicensePlan;
  productId: string;
  email: string | null;
  activatedAt: number;
  /** The last check Gumroad answered (valid). */
  verifiedAt: number;
  /** Set when Gumroad said the key no longer works (refunded, subscription ended…). */
  revoked?: string;
};

const licenseFile = (): string => join(app.getPath("userData"), "license.json");
const trialFile = (): string => join(app.getPath("userData"), "trial.json");

const seal = (value: string): string =>
  safeStorage.isEncryptionAvailable() ? `enc:${safeStorage.encryptString(value).toString("base64")}` : `plain:${value}`;
const unseal = (value: string): string => {
  if (value.startsWith("enc:")) {
    try {
      return safeStorage.decryptString(Buffer.from(value.slice(4), "base64"));
    } catch {
      return "";
    }
  }
  return value.startsWith("plain:") ? value.slice(6) : value;
};

async function readJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch {
    return null;
  }
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, 2), { mode: 0o600 });
}

async function loadLicense(): Promise<StoredLicense | null> {
  const stored = await readJson<StoredLicense>(licenseFile());
  if (!stored?.key) return null;
  return { ...stored, key: unseal(stored.key) };
}

async function saveLicense(license: StoredLicense): Promise<void> {
  await writeJson(licenseFile(), { ...license, key: seal(license.key) });
}

/**
 * Where the trial's start is kept: the app's data folder, and a second note beside it (outside it,
 * so clearing the app's data doesn't start a new trial). Not in a development profile of its own.
 */
const trialRecords = (): string[] =>
  process.env.CUTCROW_USER_DATA ? [trialFile()] : [trialFile(), join(app.getPath("appData"), ".cutcrow-trial.json")];

/** When the trial started: the earliest record, or now on the first launch. */
async function trialStart(): Promise<number> {
  const files = trialRecords();
  const records = await Promise.all(files.map((file) => readJson<{ startedAt?: number }>(file)));
  const starts = records.map((record) => record?.startedAt).filter((n): n is number => typeof n === "number" && n > 0);
  const startedAt = starts.length ? Math.min(...starts) : Date.now();
  await Promise.all(
    files.map((file, i) => (records[i]?.startedAt === startedAt ? null : writeJson(file, { startedAt }).catch(() => {}))),
  );
  return startedAt;
}

/** "XXXXXXXX-…-1A2B" */
export function maskKey(key: string): string {
  const clean = key.trim();
  return clean.length <= 8 ? "••••" : `${clean.slice(0, 4)}…${clean.slice(-4)}`;
}

/** A key as the user pasted it: trimmed, no spaces or quotes. */
export function normalizeKey(input: string): string | null {
  const key = input.trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "");
  return /^[A-Za-z0-9-]{8,80}$/.test(key) ? key : null;
}

type Purchase = {
  product_id?: string;
  /** Set on a membership's purchase ("monthly", "yearly"…). */
  recurrence?: string | null;
  subscription_id?: string | null;
  email?: string;
  refunded?: boolean | string;
  chargebacked?: boolean | string;
  disputed?: boolean | string;
  dispute_won?: boolean | string;
  subscription_ended_at?: string | null;
  subscription_cancelled_at?: string | null;
  subscription_failed_at?: string | null;
};

type Verdict =
  | { kind: "valid"; uses: number; email: string | null; subscription: boolean }
  | { kind: "rejected"; message: string }
  | { kind: "unavailable"; message: string };

const yes = (value: unknown): boolean => value === true || value === "true" || value === 1;

/** Reads Gumroad's answer the way 2.x did, plus a membership that has ended. */
export function interpretVerify(status: number, body: string, productId: string): Verdict {
  if (status === 404) return { kind: "rejected", message: "That key wasn't recognised. Check for typos; it's in your Gumroad receipt." };
  if (status < 200 || status >= 300) return { kind: "unavailable", message: `Gumroad answered ${status}.` };
  let parsed: { success?: unknown; uses?: number; purchase?: Purchase };
  try {
    parsed = JSON.parse(body);
  } catch {
    return { kind: "unavailable", message: "Gumroad's answer couldn't be read." };
  }
  if (!yes(parsed.success)) return { kind: "rejected", message: "That key wasn't recognised. Check for typos; it's in your Gumroad receipt." };
  const purchase = parsed.purchase ?? {};
  if (purchase.product_id && purchase.product_id !== productId) return { kind: "rejected", message: "That key is for a different product." };
  if (yes(purchase.refunded)) return { kind: "rejected", message: "This purchase was refunded, so the key no longer works." };
  if (yes(purchase.chargebacked)) return { kind: "rejected", message: "This purchase was charged back, so the key no longer works." };
  if (yes(purchase.disputed) && !yes(purchase.dispute_won)) return { kind: "rejected", message: "This purchase is under dispute. Once it's resolved the key works again." };
  if (purchase.subscription_ended_at && Date.parse(purchase.subscription_ended_at) <= Date.now()) {
    return { kind: "rejected", message: "Your Cutcrow subscription has ended. Renew it on Gumroad, or buy Cutcrow once." };
  }
  return {
    kind: "valid",
    uses: typeof parsed.uses === "number" ? parsed.uses : 1,
    email: purchase.email ?? null,
    subscription: Boolean(purchase.subscription_id || purchase.recurrence),
  };
}

async function verify(key: string, productId: string, increment: boolean): Promise<Verdict> {
  try {
    const response = await fetch(LICENSE_CONFIG.verifyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ product_id: productId, license_key: key, increment_uses_count: increment ? "true" : "false" }),
      signal: AbortSignal.timeout(15_000),
    });
    return interpretVerify(response.status, await response.text(), productId);
  } catch (error) {
    return { kind: "unavailable", message: (error as Error).message };
  }
}

/** Whether this build checks licences: packaged builds do; development ones only when asked to. */
const enforced = (): boolean => app.isPackaged || process.env.CUTCROW_ENFORCE_LICENSE === "1";

export async function entitlement(): Promise<Entitlement> {
  const license = await loadLicense();
  const now = Date.now();
  if (license && !license.revoked && now - license.verifiedAt < LICENSE_CONFIG.offlineGraceDays * DAY) {
    return { state: "licensed", plan: license.plan, email: license.email, key: maskKey(license.key) };
  }
  if (!enforced()) return { state: "development" };
  const started = await trialStart();
  const endsAt = started + LICENSE_CONFIG.trialDays * DAY;
  // A clock set back before the start doesn't add days.
  if (now < endsAt) return { state: "trial", endsAt, daysLeft: Math.min(LICENSE_CONFIG.trialDays, Math.max(1, Math.ceil((endsAt - now) / DAY))) };
  return {
    state: "locked",
    reason: license?.revoked ?? (license ? "Cutcrow couldn't check your licence for a month. Connect to the internet and open Cutcrow again." : "Your 7-day trial has ended."),
  };
}

/** Activates a key on this computer: checked against each product, counted as one of its three computers. */
export async function activate(input: string): Promise<Entitlement> {
  const key = normalizeKey(input);
  if (!key) throw new Error("That doesn't look like a licence key. It's in your Gumroad receipt.");
  let last: Verdict | null = null;
  for (const product of LICENSE_CONFIG.products) {
    if (!product.id) continue;
    const verdict = await verify(key, product.id, true);
    if (verdict.kind === "valid") {
      if (verdict.uses > LICENSE_CONFIG.maxActivations) {
        throw new Error(`This key is already active on ${LICENSE_CONFIG.maxActivations} computers. Email cutcrow.support@gmail.com and we'll free one up.`);
      }
      const now = Date.now();
      // The purchase says what it is: a membership is the monthly plan, whichever product sold it.
      const plan: LicensePlan = verdict.subscription ? "monthly" : "one-time";
      await saveLicense({ key, plan, productId: product.id, email: verdict.email, activatedAt: now, verifiedAt: now });
      return entitlement();
    }
    if (verdict.kind === "unavailable") throw new Error(`Couldn't reach Gumroad to check the key (${verdict.message}). Check your connection and try again.`);
    last = verdict;
    // A key Gumroad doesn't know for this product may be the other product's.
    if (!verdict.message.startsWith("That key wasn't recognised") && !verdict.message.includes("different product")) break;
  }
  throw new Error(last?.kind === "rejected" ? last.message : "That key wasn't recognised.");
}

/** Forgets the key on this computer (Gumroad still counts it; support can free the slot). */
export async function deactivate(): Promise<Entitlement> {
  await rm(licenseFile(), { force: true });
  return entitlement();
}

/** Checks the stored key again when it's due. Returns true when the entitlement changed. */
export async function reverifyIfDue(): Promise<boolean> {
  const license = await loadLicense();
  if (!license || license.revoked) return false;
  if (Date.now() - license.verifiedAt < LICENSE_CONFIG.reverifyDays * DAY) return false;
  const verdict = await verify(license.key, license.productId, false);
  if (verdict.kind === "valid") {
    await saveLicense({ ...license, verifiedAt: Date.now(), email: verdict.email ?? license.email });
    return false;
  }
  if (verdict.kind === "rejected") {
    await saveLicense({ ...license, revoked: verdict.message });
    return true;
  }
  return false;
}

export const checkoutUrl = (plan: LicensePlan): string =>
  LICENSE_CONFIG.products.find((product) => product.plan === plan)?.checkoutUrl ?? LICENSE_CONFIG.products[0]!.checkoutUrl;
