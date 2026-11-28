# Cutcrow editor

The Cutcrow desktop app: a video editor your agent drives. Claude Code, Codex and other agents
connect to it over MCP and write the project as code; you refine the result on the canvas and
the timeline, and every edit you make is written back to that code.

It is built on [Diffusion Studio's editor](https://github.com/diffusionstudio/editor) (MPL-2.0),
taken at upstream commit `af570c1` (0.216.0, November 2026). See [Upstream](#upstream) below.

## Run it

Needs Node 20+ and npm.

```sh
npm install
npm run dev        # builds the CLI, starts Vite on :5173, then launches Electron
```

No `.env` is needed: Cutcrow has no accounts (see `apps/web/.env.example`).

On Linux:

- If Electron aborts with "The SUID sandbox helper binary was found, but is not configured
  correctly", run with `ELECTRON_DISABLE_SANDBOX=1` (dev only; installed packages set the helper up).
- `CUTCROW_DEBUG_PORT=9333` opens the DevTools protocol on that port in dev builds, so scripts
  can drive and screenshot the app.

The command-line tool is `cutcrow` (with `dapi` kept as an alias): `npm run link --workspace=@diffusionstudio/cli`
puts it on your PATH. Each command is also an MCP tool of the same name.

Before sending changes: `npm run check`, `npm run lint`, `npm run test`.

## Layout

| Path | What it is |
| --- | --- |
| `apps/web` | The editor UI (Solid + Vite) |
| `apps/desktop` | The Electron shell: windows, project folders, the MCP server, the CLI install |
| `apps/cli` | The `cutcrow` CLI, a client of the app's MCP server |
| `packages/runtime` | Headless editor runtime: the ECS world, media decoding, rendering |
| `packages/reconciler` | Mounts a project's JSX onto the runtime |
| `packages/jsx` | The composition markup agents write |
| `packages/encoder` | Export (mediabunny over WebCodecs) |
| `packages/dapi` | The tool catalog the app serves to agents and the CLI |
| `packages/agent-chat` | The in-app chat panel's agent host (Claude Code, Codex) |
| `docs` | What agents read: instructions, skills, tool and JSX references, house style |

The internal package names (`@diffusionstudio/*`) are kept as upstream has them, so upstream
changes still merge cleanly. So is the `diffusion` field in a project's package.json, which is
part of the project file format.

## What Cutcrow changed

- **Branding.** The name, the "c." mark and the `cutcrow.` wordmark, icons, tray icons, the
  installer art, window and page titles, and the CLI, MCP server and deep-link names (`cutcrow`,
  `cutcrow://`). The brand assets are generated: `apps/desktop/scripts/brand-assets.py`, then
  `win-assets.py` (see their headers).
- **Colours.** The primary blue is Cutcrow orange (`#ff4d2e`) across the theme tokens in
  `apps/web/src/index.css` and the canvas tools, HUD and timeline accents.
- **No accounts, no telemetry.** Upstream's sign-in (Supabase), billing, credits, Sentry and
  analytics are gone; `track()` calls remain and do nothing.
- **Licence.** A 7-day trial from the first launch, then the app locks until a Gumroad key is
  activated: $9 a month or $59 once, and Cutcrow 2's keys work too (`apps/desktop/src/license.ts`,
  `components/license/license.tsx`). Keys are checked weekly, with 30 days' grace offline; the
  agent tools refuse while locked. Development builds never lock unless `CUTCROW_ENFORCE_LICENSE=1`.
  Gumroad: monthly at `/l/cutcrow`, lifetime at `/l/cutcrowlife` (the product Cutcrow 2 sold).
- **Updates.** Windows and macOS: Electron's updater through update.electronjs.org and
  `justifyman/cutcrow-releases`. Linux: `apps/desktop/src/appimage-update.ts` reads
  `latest-v3.json` and checks the AppImage's minisign signature with Cutcrow 2's update key before
  replacing it. See [Releasing](#releasing).
- **Cutcrow 2 projects.** They don't open here and are never written to (`isCutcrow2Project` in
  `projects.ts`); the home page says so when `Videos/Cutcrow` has some.
- **Watching projects on Linux.** Node's recursive watch loses a file once a rename replaces it,
  so an agent's in-place edits stopped reaching the editor after the app's first save. Linux
  watches every folder instead (`watchTree` in `projects.ts`), and a compile's own write is only
  claimed when the watcher has seen what it replaces (`compileContext`).
- **Cloud AI hidden.** Generating media, editing with a prompt, removing backgrounds, upscaling
  and auto captions run on upstream's paid API, so their entry points are hidden
  (`CLOUD_AI` in `apps/web/src/lib/cloud.ts`, on when `VITE_API_URL` is set). Agents aren't
  offered `listen` at all (`UNSERVED_TOOLS` in `packages/dapi/src/catalog.ts`), `generate` takes
  only the models that run in the app (`sam-2.1`), and the docs send agents to `transcribe`
  (on-device), `waveform`, `filmstrip` and `grab` instead.
- **Linux export.** Chromium on Linux has no AAC encoder, so there exports bring FFmpeg's, built
  for WebAssembly (`@mediabunny/aac-encoder`, loaded only when needed in
  `packages/encoder/src/encoder.ts`): MP4s get AAC audio on every platform. Opus is the fallback
  only if even that fails. See `THIRD-PARTY-NOTICES.md` (FFmpeg is LGPL).
- **Links.** Help, support and bug reports point at cutcrow.com, cutcrow.support@gmail.com and
  `justifyman/cutcrow-releases`.
- **Layout.** Upstream's panels (Media / Chat on the left, the inspector on the right), both
  resizable by their edges (double-click resets; widths in `agent-chat/store.ts`). A title bar row
  (back to the dashboard, the layout toggles, Export, and File / Edit / View / Tool / Help beside
  the logo: `ProjectMenubar`) on Windows and Linux; on Linux the window is frameless with
  Cutcrow's own buttons (`components/ui/window-controls.tsx`). Shortcuts read Ctrl/Alt/Shift off
  a Mac (`lib/shortcut.ts`). Always dark and orange; Settings → Appearance sets the interface size
  (Smaller 90%, Small 105%, Default 110%, Large 125%). Settings → Keyboard moves any editing key (`lib/keymap.ts`, applied in
  `engine/input/shortcuts.ts`); menus, tooltips and the palette show the keys as moved (their
  `action` prop).
- **Export.** The title bar's Export opens the scene's export settings (resolution, frame rate,
  format…), and exports the frame, or every scene, as images. "Launch images" scene sizes (App
  Store, Google Play, stories, link previews).
- **Onboarding.** Cutcrow's pixel crow in sunglasses (`components/onboarding/pixel-crow.tsx`,
  drawn for Cutcrow) runs it. The first launch asks which agent the user works with (or skip), then gets
  it working: its install command to copy or "Install for me", then its own sign-in
  (`components/onboarding/onboarding.tsx`, `lib/agents-setup.ts`). An empty chat with no agent
  ready offers it again, and so does Settings → General. Agents show in their brand colours
  (`assets/icons/brand.*.svg`, `HARNESS_BRANDS`).
- **Agents.** The effort slider beside the model in the chat box, and an empty chat that asks
  "What should Claude do?" (`agent-chat/chat-welcome.tsx`).
  Besides Claude Code and Codex, the chat runs Cursor and OpenCode, one run of their own CLI per
  message (`packages/agent-chat/src/host/cli.ts`;
  the catalogue in `packages/agent-chat/src/agents.ts`). Settings → Agents installs them, opens
  their sign-in and keeps an API key for each (`apps/desktop/src/agents.ts`). Every agent is told
  to pick the skill that fits each request itself. Slash commands in the chat. Skills (Settings → Skills: the bundled pack
  in `apps/desktop/skills`, plus imports from GitHub or a folder) reach the chat's Claude Code as
  a plugin and every agent through the MCP instructions. The user's own MCP servers (Settings →
  MCP servers) reach the chat's agents. Each chat turn ends with a change card that undoes it
  (`packages/agent-chat/src/host/changes.ts`).
- **Brand kits.** A project's `brand/` folder (brand-extract's output) is its kit; kits are saved
  to a library (`apps/desktop/src/brand-kits.ts`), picked on the home page, the chat and the
  dashboard, and made from a website or a video by the agent.
- **Flags for the agent.** Timeline flags with notes (`flags.json`), from the flag button or ⇧M.
- **Pen and recorder.** The toolbar's pen draws marks and asks the agent about them
  (`components/canvas/brush-layer.tsx`); the vector pen moved to the shapes menu. A voiceover
  recorder sits in the timeline's controls.
- **On-device speech.** Without a cloud service, `transcribe` and Generate captions run Whisper
  in the app (transformers.js, `lib/local-transcribe.ts`); the model downloads once.
- **Media from agents.** Any image, video or audio saved in a project is linked into `assets/`,
  so it shows in Media. A new image an agent saves also gets a scene of its own, at its size, to
  the right of the other scenes (`insertImageSceneBeside` in `engine/new-scene.tsx`), except
  under `brand/` or `parts/`, or when the project already uses it. A folder is an image sequence
  only from 12 numbered frames up (`MIN_SEQUENCE_FRAMES`), so a set of screenshots stays stills.

## Releasing

Cutcrow 3 is a separate download from Cutcrow 2, and their updaters must never see each other's
releases. Both read the latest release of `justifyman/cutcrow-releases`:

- Cutcrow 2's updater reads `latest.json`. A 3.x release must **never** carry a `latest.json`
  (or only one that points at 2.x builds), or every 2.x install would "update" into 3.0.
- Cutcrow 3 on Linux reads `latest-v3.json`: the same shape as Tauri's `latest.json`, with a
  `linux-x86_64-appimage` entry whose `signature` is the AppImage's `.sig` from Tauri's signer
  (`tauri signer sign`, the key 2.x is signed with). It ignores any version that isn't 3.x.
- Cutcrow 3 on Windows updates through Squirrel: the release needs the `RELEASES` file and the
  `.nupkg` from `npm run make`.
- Every release also carries `Cutcrow-windows-x64-setup.exe` and `Cutcrow-linux-amd64.AppImage`,
  the fixed names the website's download buttons use.
- Publish a 2.x patch after 3.0 with `--latest=false`, so the latest release stays 3.x.
- The lifetime licence is $59 once, for life (`PLANS` in `apps/web/src/lib/license.ts`). Its price
  in the app, on the website and in the Terms must match the Gumroad product.

The website's pages about the licence are built from `TERMS.md` and `PRIVACY.md` in this folder
(`node website/build-legal.mjs`); the ones at the repository's root are Cutcrow 2's.

## Upstream

Diffusion Studio's editor is licensed under the [Mozilla Public License 2.0](LICENSE-MPL-2.0).
Cutcrow's own code is under the [Functional Source License 1.1](LICENSE-FSL.md); see
[LICENSE.md](LICENSE.md) for which is which. In short:

- Files that came from upstream stay under the MPL, with their license headers, and so do
  Cutcrow's changes to them. Whenever Cutcrow ships a build, the source of those files (as
  shipped) must be available to its users, for example in a public repository.
- New files of Cutcrow's own start with the FSL header (`Copyright 2026 Cutcrow. Licensed under
  the Functional Source License…`), never the MPL one. A file copied or moved from upstream keeps
  its MPL header.
- Upstream's brand assets (`apps/desktop/assets` in their repository) were never covered by the
  MPL. None of them are used: every one was replaced.

To bring in upstream changes, diff upstream between `af570c1` and the commit you want, and apply
that diff here.
