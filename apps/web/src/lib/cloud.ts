/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

/**
 * Whether the cloud AI tools are on: generating images, video, voice and music, editing with a
 * prompt, removing backgrounds, upscaling, and auto captions. Upstream runs them on its own API
 * with its accounts and credits; Cutcrow doesn't connect to one yet, so they stay out of sight
 * until VITE_API_URL names a backend. Everything else (editing, masks, silence removal, export)
 * runs on this machine either way.
 */
export const CLOUD_AI = !!import.meta.env.VITE_API_URL;
