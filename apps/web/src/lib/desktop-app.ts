/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { track } from "@/lib/analytics";

import { CUTCROW_LINKS } from "@/lib/brand";

const DOWNLOADS = {
  macos: { label: "macOS" },
  windows: { label: "Windows" },
  linux: { label: "Linux" },
} as const;

export type DesktopAppPlatform = keyof typeof DOWNLOADS;

/** Where a download was started from, so the promos can be compared. */
export type DesktopAppDownloadSource = "canvas_banner" | "dashboard_footer" | "main_menu" | "chat_panel";

/** The platform the desktop app is built for that this browser runs on, if any. */
export function desktopAppPlatform(): DesktopAppPlatform | null {
  const uaData = (navigator as { userAgentData?: { platform?: string } }).userAgentData;
  const platform = uaData?.platform ?? navigator.platform;
  if (/mac/i.test(platform)) return "macos";
  if (/win/i.test(platform)) return "windows";
  if (/linux/i.test(platform)) return "linux";
  return null;
}

/** The platform's name for the promos' copy, null where there is no build. */
export function desktopAppPlatformLabel(): string | null {
  const platform = desktopAppPlatform();
  return platform ? DOWNLOADS[platform].label : null;
}

/** Button copy for the promos: names the platform when there is a build for it. */
export function desktopAppDownloadLabel(): string {
  const label = desktopAppPlatformLabel();
  return label ? `Download for ${label}` : "Download desktop app";
}

/** Opens Cutcrow's download page, which has the installer for each platform. */
export function downloadDesktopApp(source: DesktopAppDownloadSource) {
  const platform = desktopAppPlatform();
  track("desktop_app_download", { source, supported: platform !== null, platform: platform ?? "other" });
  window.open(CUTCROW_LINKS.download, "_blank", "noopener");
}
