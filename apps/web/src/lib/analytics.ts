/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Cutcrow sends no analytics. The editor still calls `track` where things happen (so the calls
// match upstream's), and nothing leaves the machine.

import type { ClientEventName, TrackProps } from "@diffusionstudio/api-contract";

export function initAnalytics(): void {}

export function setAnalyticsSession(_token: string | null): void {}

export function track(_name: ClientEventName, _props: TrackProps = {}): void {}
