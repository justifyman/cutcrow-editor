/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow's licence on the renderer's side (not part of Diffusion Studio's MPL-covered
// code): what this computer may do, kept fresh from the desktop app (apps/desktop/src/license.ts).
// The web build has no licence: it's always "development".

import { createSignal } from "solid-js";
import { MAIN_CHANNELS } from "@desktop/main-channels";

import { mainBridge } from "@/lib/ipc";

import type { Entitlement, LicensePlan } from "@desktop/main-channels";

export type { Entitlement, LicensePlan };

/** The one-time licence: $59, for life. */
export const oneTimePrice = (): string => "$59";

export const PLANS: { plan: LicensePlan; price: string; per: string; note: string }[] = [
  { plan: "monthly", price: "$9", per: "a month", note: "Cancel any time." },
  { plan: "one-time", price: "$59", per: "once", note: "Pay once, and it's yours for life." },
];

const [current, setCurrent] = createSignal<Entitlement | null>(window.desktop ? null : { state: "development" });

/** Null until the desktop app has answered. */
export const entitlement = current;

if (window.desktop) {
  mainBridge.handle(MAIN_CHANNELS.LICENSE_CHANGED, (now) => setCurrent(now));
  mainBridge.call(MAIN_CHANNELS.LICENSE_STATUS, undefined).then(setCurrent, () => setCurrent({ state: "development" }));
}

export async function activateLicense(key: string): Promise<Entitlement> {
  const now = await mainBridge.call(MAIN_CHANNELS.LICENSE_ACTIVATE, { key });
  setCurrent(now);
  return now;
}

export async function deactivateLicense(): Promise<Entitlement> {
  const now = await mainBridge.call(MAIN_CHANNELS.LICENSE_DEACTIVATE, undefined);
  setCurrent(now);
  return now;
}

/** The user's Gumroad library: receipts, keys, and a subscription's settings. */
export const openPurchases = (): Promise<void> =>
  mainBridge.call(MAIN_CHANNELS.APP_OPEN_EXTERNAL, { url: "https://app.gumroad.com/library" });

export const buyLicense = (plan: LicensePlan): Promise<void> => mainBridge.call(MAIN_CHANNELS.LICENSE_BUY, { plan });

/** What to show for a failed activation. */
export function licenseError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.trim() || "That key couldn't be activated.";
}
