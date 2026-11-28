/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { createTRPCClient, httpBatchLink, TRPCClientError, type TRPCLink } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { supabase } from "./supabase";

import type { AppRouter } from "@diffusionstudio/api-contract";

/**
 * A cloud API for the generative tools, in upstream's shape. Cutcrow doesn't connect to one yet
 * (VITE_API_URL is unset), so every call fails before it leaves the machine.
 */
const noCloudLink: TRPCLink<AppRouter> = () => ({ next, op }) =>
  observable((observer) => {
    if (!import.meta.env.VITE_API_URL) {
      observer.error(TRPCClientError.from(new Error(CLOUD_UNAVAILABLE)));
      return () => {};
    }
    const sub = next(op).subscribe(observer);
    return () => sub.unsubscribe();
  });

export const CLOUD_UNAVAILABLE = "This runs on a cloud AI service, which Cutcrow doesn't connect to yet. Everything else works on this machine.";

export const api = createTRPCClient<AppRouter>({
  links: [
    noCloudLink,
    httpBatchLink({
      url: `${import.meta.env.VITE_API_URL ?? ""}/api/v2/trpc`,
      async headers() {
        const session = await supabase?.auth.getSession();
        const token = session?.data.session?.access_token;
        return token ? { Authorization: `Bearer ${token}` } : {};
      },
    }),
  ],
});
