/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

import { describe, expect, it } from "vitest";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";

import { compareVersions, verifySignature } from "./appimage-update";

/** A minisign key pair and a signer, as Tauri's signer writes them (base64'd files, prehashed "ED"). */
function minisign() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const id = randomBytes(8);
  const raw = Buffer.from(publicKey.export({ format: "jwk" }).x!, "base64url");
  const pubkey = Buffer.from(`untrusted comment: minisign public key\n${Buffer.concat([Buffer.from("Ed"), id, raw]).toString("base64")}\n`).toString("base64");
  const signFile = (data: Buffer) => {
    const digest = createHash("blake2b512").update(data).digest();
    const signature = sign(null, digest, privateKey);
    const trusted = "timestamp:1794238603\tfile:Cutcrow.AppImage";
    const global = sign(null, Buffer.concat([signature, Buffer.from(trusted)]), privateKey);
    const text = `untrusted comment: signature\n${Buffer.concat([Buffer.from("ED"), id, signature]).toString("base64")}\ntrusted comment: ${trusted}\n${global.toString("base64")}\n`;
    return { digest, sig: Buffer.from(text).toString("base64") };
  };
  return { pubkey, signFile };
}

describe("verifySignature", () => {
  it("accepts the signed file and nothing else", () => {
    const key = minisign();
    const { digest, sig } = key.signFile(Buffer.from("the new AppImage"));
    expect(verifySignature(digest, sig, key.pubkey)).toBe(true);
    const other = createHash("blake2b512").update("something else").digest();
    expect(verifySignature(other, sig, key.pubkey)).toBe(false);
  });

  it("refuses another key's signature", () => {
    const ours = minisign();
    const theirs = minisign();
    const { digest, sig } = theirs.signFile(Buffer.from("the new AppImage"));
    expect(verifySignature(digest, sig, ours.pubkey)).toBe(false);
  });

  it("refuses an edited trusted comment", () => {
    const key = minisign();
    const { digest, sig } = key.signFile(Buffer.from("the new AppImage"));
    const edited = Buffer.from(Buffer.from(sig, "base64").toString().replace("Cutcrow.AppImage", "Other.AppImage")).toString("base64");
    expect(verifySignature(digest, edited, key.pubkey)).toBe(false);
  });

  it("refuses garbage", () => {
    const key = minisign();
    expect(verifySignature(Buffer.alloc(64), "bm90IGEgc2lnbmF0dXJl", key.pubkey)).toBe(false);
  });
});

describe("compareVersions", () => {
  it("orders x.y.z with pre-releases first", () => {
    expect(compareVersions("3.0.1", "3.0.0")).toBe(1);
    expect(compareVersions("3.0.0", "3.0.0")).toBe(0);
    expect(compareVersions("3.10.0", "3.9.9")).toBe(1);
    expect(compareVersions("3.0.0-beta.2", "3.0.0")).toBe(-1);
    expect(compareVersions("v3.1.0", "3.0.9")).toBe(1);
  });
});
