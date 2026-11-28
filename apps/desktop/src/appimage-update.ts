/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Updates for the Linux AppImage (Cutcrow's own; Electron's updater covers Windows and macOS only).
//
// Cutcrow 3 reads its own manifest, `latest-v3.json`, from the public releases repository. Cutcrow
// 2's updater reads `latest.json`, so a 2.x install never hears of 3.0 and a 3.x install never
// "updates" back to 2.x. The manifest has the shape Tauri's latest.json has (version, notes,
// platforms → url + signature), and the signature is the same minisign signature, from the same
// key, that 2.x's releases are signed with.
//
// A newer AppImage is downloaded beside the running one, its signature checked, then moved over
// it; the user is asked to restart into it. Where that folder can't be written to, the user is
// pointed at the download instead.

import { createHash, createPublicKey, verify } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { access, chmod, constants, rename, rm, stat } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

export const MANIFEST_URL = "https://github.com/justifyman/cutcrow-releases/releases/latest/download/latest-v3.json";
export const PLATFORM = "linux-x86_64-appimage";

/** Cutcrow's update signing key (minisign, the one in 2.x's tauri.conf.json). */
export const UPDATE_PUBKEY =
  "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEU5NDZEMjEwMzNENjA2MjkKUldRcEJ0WXpFTkpHNldOYWFJN1EydWlpVTlObmcxc2JxZ1duMmtEbjVWU3U0TlN3eVAxZFdUbW4K";

export type Manifest = {
  version: string;
  notes?: string;
  pub_date?: string;
  platforms: Record<string, { url: string; signature: string }>;
};

/** -1, 0 or 1, for plain x.y.z versions (a pre-release sorts before its release). */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => {
    const [core = "", pre = ""] = v.replace(/^v/, "").split("-", 2);
    return { parts: core.split(".").map((n) => Number.parseInt(n, 10) || 0), pre };
  };
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) {
    const d = (x.parts[i] ?? 0) - (y.parts[i] ?? 0);
    if (d) return Math.sign(d);
  }
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1;
  if (!y.pre) return -1;
  return x.pre < y.pre ? -1 : 1;
}

const lines = (b64: string): string[] => Buffer.from(b64.trim(), "base64").toString("utf8").split(/\r?\n/);

/** The Ed25519 key and its id out of a minisign public key (Tauri keeps it base64'd). */
function parsePublicKey(pubkeyB64: string): { id: Buffer; key: ReturnType<typeof createPublicKey> } {
  const raw = Buffer.from(lines(pubkeyB64).find((line, i) => i > 0 && line.trim()) ?? "", "base64");
  if (raw.length !== 42 || raw.subarray(0, 2).toString() !== "Ed") throw new Error("Not a minisign public key");
  const x = raw.subarray(10, 42).toString("base64url");
  return { id: raw.subarray(2, 10), key: createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" }) };
}

/**
 * Checks a minisign signature (as Tauri writes it: the .sig file, base64'd) for a file whose
 * BLAKE2b-512 digest is `digest`. Only prehashed signatures ("ED"), which is what Tauri's signer makes.
 */
export function verifySignature(digest: Buffer, signatureB64: string, pubkeyB64 = UPDATE_PUBKEY): boolean {
  const sig = lines(signatureB64);
  const blob = Buffer.from(sig[1] ?? "", "base64");
  const trusted = (sig[2] ?? "").replace(/^trusted comment: /, "");
  const global = Buffer.from(sig[3] ?? "", "base64");
  if (blob.length !== 74 || blob.subarray(0, 2).toString() !== "ED" || global.length !== 64) return false;
  const pub = parsePublicKey(pubkeyB64);
  if (!blob.subarray(2, 10).equals(pub.id)) return false;
  const signature = blob.subarray(10);
  return (
    verify(null, digest, pub.key, signature) &&
    verify(null, Buffer.concat([signature, Buffer.from(trusted, "utf8")]), pub.key, global)
  );
}

export async function blake2bOfFile(path: string): Promise<Buffer> {
  const hash = createHash("blake2b512");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest();
}

export type AppImageUpdate =
  | { kind: "none" }
  | { kind: "ready"; version: string; notes: string }
  /** Newer, but this copy can't replace itself (not an AppImage, or its folder is read-only). */
  | { kind: "manual"; version: string; notes: string };

/** Looks for a newer Cutcrow 3 and, when there is one and this AppImage can be replaced, puts it in place. */
export async function checkAndStage(currentVersion: string, appImage = process.env.APPIMAGE): Promise<AppImageUpdate> {
  const response = await fetch(MANIFEST_URL, { signal: AbortSignal.timeout(20_000), headers: { Accept: "application/json" } });
  if (response.status === 404) return { kind: "none" };
  if (!response.ok) throw new Error(`The update manifest answered ${response.status}`);
  const manifest = (await response.json()) as Manifest;
  // Cutcrow 3's manifest only ever offers 3.x; anything else is ignored rather than installed.
  if (!manifest.version?.startsWith("3.") || compareVersions(manifest.version, currentVersion) <= 0) return { kind: "none" };
  const notes = manifest.notes ?? "";
  const target = manifest.platforms?.[PLATFORM];
  if (!target) return { kind: "none" };
  if (!appImage) return { kind: "manual", version: manifest.version, notes };
  const folder = dirname(appImage);
  try {
    await access(folder, constants.W_OK);
    await access(appImage, constants.W_OK);
  } catch {
    return { kind: "manual", version: manifest.version, notes };
  }

  const part = join(folder, `.${basename(appImage)}.update`);
  try {
    const download = await fetch(target.url, { signal: AbortSignal.timeout(30 * 60_000) });
    if (!download.ok || !download.body) throw new Error(`The download answered ${download.status}`);
    await pipeline(Readable.fromWeb(download.body as never), createWriteStream(part, { mode: 0o755 }));
    if (!verifySignature(await blake2bOfFile(part), target.signature)) throw new Error("The update's signature didn't match; it was not installed");
    const { mode } = await stat(appImage);
    await chmod(part, mode | 0o111);
    await rename(part, appImage);
    return { kind: "ready", version: manifest.version, notes };
  } finally {
    await rm(part, { force: true });
  }
}
