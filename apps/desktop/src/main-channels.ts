/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Wire-level channels — the only raw ipcRenderer/ipcMain channels in play for
// the main↔renderer request/event protocol. Everything else multiplexes
// through these via an envelope carrying the logical MAIN_CHANNELS name and
// (for requests) a UUID for correlation.
//
// Tool calls from the MCP server use their own wire (DAPI_WIRE in
// @diffusionstudio/dapi), in the other direction: main asks, the renderer answers.
import type { LogEntry, ScreenshotResult } from "@diffusionstudio/dapi";
import type { SourceEdit, WriteResult } from "./edit-types";
import type { AgentId } from "./mcp-config";
import type { EditorId, EditorInfo } from "./editors";
import type { MissingProjectChoice, SaveAction } from "./projects";

export const MAIN_WIRE = {
  REQUEST: "main:request",
  RESPONSE: "main:response",
  EVENT: "main:event",
} as const;

export type MainWireChannel = (typeof MAIN_WIRE)[keyof typeof MAIN_WIRE];

// Logical channels. Two categories:
//   • Renderer→Main requests (request + response)
//   • Main→Renderer events   (push, no response)
// Tool calls are not here: they arrive from main over DAPI_WIRE and are
// answered by the renderer's handlers (apps/web/src/dapi).
/**
 * Starts the message of a delete that could not move the folder to the Trash: its drive has
 * none (a USB stick, a network share, /tmp on Linux) or the desktop's trash service refused.
 * The app then offers to delete it permanently instead.
 */
export const TRASH_UNAVAILABLE = "trash-unavailable";

/** A brand kit as the app shows it (see brand-kits.ts). */
export type BrandKitSummary = {
  id: string;
  name: string;
  tagline: string;
  sourceUrl: string;
  /** [hex, role], in the kit's order. */
  colors: [string, string][];
  fonts: string[];
  voice: string[];
  /** The primary logo as a data URL (small files only), or null. */
  logo: string | null;
  updatedAt: number;
};

/** A skill as Settings → Skills shows it (see skills.ts). */
export type SkillInfo = {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  /** Where it came from: "github.com/owner/repo", "imported from <folder>", or the pack's credit. */
  source: string | null;
  /** Part of the pack Cutcrow ships. */
  included: boolean;
  path: string;
};

/** One of the user's MCP servers, as Settings shows it: the names of its secrets, never their values. */
export type McpServerInfo = {
  name: string;
  enabled: boolean;
  transport: "stdio" | "http";
  command: string;
  args: string[];
  url: string;
  envKeys: string[];
  headerKeys: string[];
  /** False when a secret is stored as plain text (no system keychain was available to encrypt it). */
  secretsEncrypted: boolean;
};

/** A server as Settings saves it. Secrets left out keep their stored values; "" removes one. */
export type McpServerInput = {
  name: string;
  enabled?: boolean;
  transport: "stdio" | "http";
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  headers?: Record<string, string>;
};

/** Which Cutcrow licence a key is: $9 a month, or $59 once (2.x's keys are the one-time product). */
export type LicensePlan = "monthly" | "one-time";

/** What this computer may do: everything (licensed, in its trial, or a development build), or nothing until a key. */
export type Entitlement =
  | { state: "licensed"; plan: LicensePlan; email: string | null; key: string }
  | { state: "trial"; endsAt: number; daysLeft: number }
  | { state: "locked"; reason: string }
  | { state: "development" };

/** Tools the agents need that Cutcrow installs on Windows, from the first-run screen. */
export type WindowsTool = "node" | "git";

/** The files the app keeps for the agent beside the composition: the timeline's flags. */
export type ProjectNoteFile = "flags.json";
export const PROJECT_NOTE_FILES: readonly ProjectNoteFile[] = ["flags.json"];

export const MAIN_CHANNELS = {
  // Renderer→Main requests
  APP_OPEN_EXTERNAL: "app:open-external",
  TOOLS_STATUS: "tools:status",
  TOOLS_INSTALL: "tools:install",
  APP_SHOW_IN_FOLDER: "app:show-in-folder",
  APP_EDITORS_LIST: "app:editors-list",
  APP_OPEN_IN_EDITOR: "app:open-in-editor",
  ANALYTICS_CONFIGURE: "analytics:configure",
  AUTH_GET_PENDING_CALLBACK: "auth:get-pending-callback",
  CHECKOUT_GET_PENDING_CALLBACK: "checkout:get-pending-callback",
  WINDOW_IS_FULLSCREEN: "window:is-fullscreen",
  WINDOW_SET_COLOR_MODE: "window:set-color-mode",
  WINDOW_CAPTURE: "window:capture",
  WINDOW_SET_BUSY: "window:set-busy",
  WINDOW_SHOW: "window:show",
  WINDOW_CONTROL: "window:control",
  WINDOW_IS_MAXIMIZED: "window:is-maximized",
  WINDOW_SET_ZOOM: "window:set-zoom",
  BRAND_KITS_LIST: "brand-kits:list",
  BRAND_KITS_IMPORT: "brand-kits:import",
  BRAND_KITS_REMOVE: "brand-kits:remove",
  BRAND_KITS_APPLY: "brand-kits:apply",
  BRAND_KITS_OF_PROJECT: "brand-kits:of-project",
  SKILLS_LIST: "skills:list",
  SKILLS_IMPORT_FOLDER: "skills:import-folder",
  SKILLS_IMPORT_GITHUB: "skills:import-github",
  SKILLS_SET_ENABLED: "skills:set-enabled",
  SKILLS_REMOVE: "skills:remove",
  MCP_SERVERS_LIST: "mcp-servers:list",
  MCP_SERVERS_SAVE: "mcp-servers:save",
  MCP_SERVERS_REMOVE: "mcp-servers:remove",
  MCP_SERVERS_SET_ENABLED: "mcp-servers:set-enabled",
  AGENTS_KEYS: "agents:keys",
  AGENTS_KEY_SET: "agents:key-set",
  AGENTS_INSTALL: "agents:install",
  AGENTS_SIGN_IN: "agents:sign-in",
  LICENSE_STATUS: "license:status",
  LICENSE_ACTIVATE: "license:activate",
  LICENSE_DEACTIVATE: "license:deactivate",
  LICENSE_BUY: "license:buy",
  CLIPBOARD_PATHS: "clipboard:paths",
  FILE_TRANSFER: "file:transfer",
  FILE_WRITE_OPEN: "file:write-open",
  FILE_WRITE_CHUNK: "file:write-chunk",
  FILE_WRITE_CLOSE: "file:write-close",
  FILE_WRITE_ABORT: "file:write-abort",
  LOGS_GET: "logs:get",
  PROJECTS_PICK_FOLDER: "projects:pick-folder",
  PROJECTS_GET: "projects:get",
  PROJECTS_INIT: "projects:init",
  PROJECTS_RESOLVE: "projects:resolve",
  PROJECTS_FIND_MOVED: "projects:find-moved",
  PROJECTS_ASK_MISSING: "projects:ask-missing",
  PROJECTS_CREATE: "projects:create",
  PROJECTS_PICK_SAVE: "projects:pick-save",
  PROJECTS_SAVE: "projects:save",
  PROJECTS_MOVE: "projects:move",
  PROJECTS_RENAME: "projects:rename",
  PROJECTS_DUPLICATE: "projects:duplicate",
  PROJECTS_DELETE: "projects:delete",
  PROJECTS_COMPILE: "projects:compile",
  PROJECTS_WRITE: "projects:write",
  PROJECTS_WATCH: "projects:watch",
  PROJECTS_UNWATCH: "projects:unwatch",
  PROJECTS_MANIFEST_READ: "projects:manifest-read",
  PROJECTS_MANIFEST_WRITE: "projects:manifest-write",
  PROJECTS_CONFIG_READ: "projects:config-read",
  PROJECTS_CONFIG_WRITE: "projects:config-write",
  PROJECTS_FS_LIST: "projects:fs-list",
  PROJECTS_FS_STAT: "projects:fs-stat",
  PROJECTS_FS_REMOVE: "projects:fs-remove",
  PROJECTS_FS_REAL_PATH: "projects:fs-real-path",
  PROJECTS_NOTES_READ: "projects:notes-read",
  PROJECTS_NOTES_WRITE: "projects:notes-write",
  PROJECTS_CUTCROW_2: "projects:cutcrow-2",
  AGENT_CHAT_ENDPOINT: "agent-chat:endpoint",
  MCP_STATUS: "mcp:status",
  MCP_APPLY: "mcp:apply",
  CLI_STATUS: "cli:status",
  CLI_INSTALL: "cli:install",
  CLI_UNINSTALL: "cli:uninstall",

  // Main→Renderer events
  AUTH_CALLBACK: "auth:callback",
  CHECKOUT_CALLBACK: "checkout:callback",
  WINDOW_FULLSCREEN_CHANGE: "window:fullscreen-change",
  WINDOW_MAXIMIZED_CHANGE: "window:maximized-change",
  BRAND_KITS_CHANGED: "brand-kits:changed",
  LICENSE_CHANGED: "license:changed",
  AGENTS_INSTALL_OUTPUT: "agents:install-output",
  PROJECTS_CHANGED: "projects:changed",
  PROJECTS_IMAGE_ADDED: "projects:image-added",
} as const;

/**
 * A project folder, wherever it lives: a real npm package with a JSX entry.
 * Its package.json is the project record: `projectId` is what the project
 * is, `displayName` the human name, `main` the entry file.
 */
export type ProjectInfo = {
  /**
   * package.json `projectId`: the project's identity, and the segment its URL
   * carries. Empty for a folder that predates ids and has not been opened
   * since — `PROJECTS_RESOLVE` is what gives one out.
   */
  id: string;
  /** Folder name. The user can move or rename it, so it is not the identity. */
  name: string;
  /** Human name from package.json `displayName` (falls back to the folder name). */
  displayName: string;
  /** Absolute path of the project folder. */
  dir: string;
  /** Entry file relative to `dir`: package.json `main`, else index.tsx/ts/jsx/js. */
  entry: string;
  /** mtime of the entry file, ISO string. */
  modifiedAt: string;
  /** birthtime of the folder, ISO string. */
  createdAt: string;
  /**
   * Whether the folder is a draft's: in the app's drafts folder, named after
   * the id, until the user saves it somewhere of their choosing.
   */
  draft: boolean;
};

export type CompileResult =
  { ok: true; code: string } | { ok: false; error: string };

export type { SourceEdit, WriteResult };
export type { AgentId };
export type { EditorId, EditorInfo };
export type { MissingProjectChoice };

// One agent the settings page lists: whether it is set up on this machine,
// whether its config already carries the app's MCP entry, and — for the
// agents that need the bundled `dapi` binary — why this build cannot
// connect it (null when it can).
export type McpAgentStatus = {
  id: AgentId;
  label: string;
  detected: boolean;
  connected: boolean;
  /** Absolute path of the config file the entry goes into. */
  config: string;
  unavailable: string | null;
};

/** `url` is the HTTP endpoint any other agent can be pointed at by hand. */
export type McpStatus = { url: string; agents: McpAgentStatus[] };

export type McpApplyRequest = { add: AgentId[]; remove: AgentId[] };

// Per agent: written, taken out, or left as it was with the reason.
export type McpApplyResult = {
  added: AgentId[];
  removed: AgentId[];
  failures: { id: AgentId; error: string }[];
};

// Where the `cutcrow` command stands. `managed` means what is there is a
// symlink (the app's own, or the dev workflow's Homebrew link), which
// "Uninstall" can remove; `available` that this build can create the app's
// link (a dev build cannot: that is `npm run link` in apps/cli).
export type CliStatus = {
  installed: boolean;
  path: string | null;
  managed: boolean;
  available: boolean;
};

// Outcome of linking the bundled cutcrow CLI into PATH. "cancelled" means the
// user dismissed the macOS admin prompt — not an error, not installed.
export type CliInstallResult =
  | { status: "installed" }
  | { status: "cancelled" }
  | { status: "error"; error: string };

// Outcome of taking the symlink back out. "absent" means there was none to
// remove; "cancelled" that the admin prompt was dismissed and it stays.
export type CliUninstallResult =
  | { status: "removed" }
  | { status: "absent" }
  | { status: "cancelled" }
  | { status: "error"; error: string };

export type MainChannel = (typeof MAIN_CHANNELS)[keyof typeof MAIN_CHANNELS];

// Events fed by a `cutcrow://` deep link. Main routes each link to exactly
// one of these by its host, so auth and checkout never consume each other's.
export type DeepLinkChannel =
  typeof MAIN_CHANNELS.AUTH_CALLBACK | typeof MAIN_CHANNELS.CHECKOUT_CALLBACK;

export type MainRequestMap = {
  [MAIN_CHANNELS.APP_OPEN_EXTERNAL]: {
    request: { url: string };
    response: void;
  };
  // Node.js and Git for the agents (Windows): which to offer on the first-run screen, and installing them.
  [MAIN_CHANNELS.TOOLS_STATUS]: {
    request: void;
    response: { missing: WindowsTool[] };
  };
  [MAIN_CHANNELS.TOOLS_INSTALL]: {
    request: { tools: WindowsTool[] };
    response: { ok: boolean; failed: { tool: WindowsTool; error: string }[] };
  };
  // Where main sends events and as whom: on launch and every auth change.
  [MAIN_CHANNELS.ANALYTICS_CONFIGURE]: {
    request: { apiUrl: string; token: string | null };
    response: void;
  };
  [MAIN_CHANNELS.AUTH_GET_PENDING_CALLBACK]: {
    request: void;
    response: string | null;
  };
  [MAIN_CHANNELS.CHECKOUT_GET_PENDING_CALLBACK]: {
    request: void;
    response: string | null;
  };
  [MAIN_CHANNELS.WINDOW_IS_FULLSCREEN]: { request: void; response: boolean };
  [MAIN_CHANNELS.WINDOW_SET_COLOR_MODE]: { request: { mode: "light" | "dark" }; response: void };
  [MAIN_CHANNELS.WINDOW_CAPTURE]: { request: void; response: ScreenshotResult };
  [MAIN_CHANNELS.WINDOW_SET_BUSY]: { request: { busy: boolean }; response: void };
  [MAIN_CHANNELS.WINDOW_SHOW]: { request: void; response: void };
  // The window buttons Cutcrow draws itself where the system has none (Linux).
  [MAIN_CHANNELS.WINDOW_CONTROL]: { request: { action: "minimize" | "maximize" | "close" }; response: void };
  [MAIN_CHANNELS.WINDOW_IS_MAXIMIZED]: { request: void; response: boolean };
  // Appearance → Interface size: the whole window's zoom.
  [MAIN_CHANNELS.WINDOW_SET_ZOOM]: { request: { factor: number }; response: void };
  [MAIN_CHANNELS.BRAND_KITS_LIST]: { request: void; response: BrandKitSummary[] };
  /** Asks for a brand.json; the new kit's id, or null when cancelled. */
  [MAIN_CHANNELS.BRAND_KITS_IMPORT]: { request: void; response: string | null };
  [MAIN_CHANNELS.BRAND_KITS_REMOVE]: { request: { id: string }; response: void };
  /** Puts a library kit into the project as its brand/ folder. */
  [MAIN_CHANNELS.BRAND_KITS_APPLY]: { request: { id: string; dir: string }; response: void };
  [MAIN_CHANNELS.BRAND_KITS_OF_PROJECT]: { request: { dir: string }; response: BrandKitSummary | null };
  [MAIN_CHANNELS.SKILLS_LIST]: { request: void; response: SkillInfo[] };
  /** Asks for a folder; the ids of the skills found in it, or null when cancelled. */
  [MAIN_CHANNELS.SKILLS_IMPORT_FOLDER]: { request: void; response: string[] | null };
  [MAIN_CHANNELS.SKILLS_IMPORT_GITHUB]: { request: { link: string }; response: string[] };
  [MAIN_CHANNELS.SKILLS_SET_ENABLED]: { request: { id: string; enabled: boolean }; response: void };
  [MAIN_CHANNELS.SKILLS_REMOVE]: { request: { id: string }; response: void };
  [MAIN_CHANNELS.MCP_SERVERS_LIST]: { request: void; response: McpServerInfo[] };
  [MAIN_CHANNELS.MCP_SERVERS_SAVE]: { request: { server: McpServerInput; previous?: string }; response: void };
  [MAIN_CHANNELS.MCP_SERVERS_REMOVE]: { request: { name: string }; response: void };
  [MAIN_CHANNELS.MCP_SERVERS_SET_ENABLED]: { request: { name: string; enabled: boolean }; response: void };
  // The licence (see license.ts): activate throws Gumroad's reason when a key is refused.
  /** Cutcrow 2's projects folder and how many projects it holds (they don't open here). */
  [MAIN_CHANNELS.PROJECTS_CUTCROW_2]: { request: void; response: { folder: string; count: number } };
  // Settings → Agents (agents.ts): saved API keys (masked), installing and signing in.
  [MAIN_CHANNELS.AGENTS_KEYS]: { request: void; response: Partial<Record<string, string>> };
  [MAIN_CHANNELS.AGENTS_KEY_SET]: { request: { id: string; key: string | null }; response: void };
  [MAIN_CHANNELS.AGENTS_INSTALL]: { request: { id: string }; response: { ok: boolean; message: string } };
  [MAIN_CHANNELS.AGENTS_SIGN_IN]: { request: { id: string }; response: { opened: boolean; command: string } };
  [MAIN_CHANNELS.LICENSE_STATUS]: { request: void; response: Entitlement };
  [MAIN_CHANNELS.LICENSE_ACTIVATE]: { request: { key: string }; response: Entitlement };
  [MAIN_CHANNELS.LICENSE_DEACTIVATE]: { request: void; response: Entitlement };
  [MAIN_CHANNELS.LICENSE_BUY]: { request: { plan: LicensePlan }; response: void };
  [MAIN_CHANNELS.CLIPBOARD_PATHS]: { request: void; response: string[] };
  [MAIN_CHANNELS.FILE_TRANSFER]: {
    request: { selector: string; absolutePath: string };
    response: void;
  };
  [MAIN_CHANNELS.FILE_WRITE_OPEN]: {
    request: { path: string; exclusive?: boolean };
    response: { id: string };
  };
  [MAIN_CHANNELS.FILE_WRITE_CHUNK]: {
    request: { id: string; data: Uint8Array; position: number };
    response: void;
  };
  [MAIN_CHANNELS.FILE_WRITE_CLOSE]: {
    request: { id: string };
    response: void;
  };
  [MAIN_CHANNELS.FILE_WRITE_ABORT]: {
    request: { id: string };
    response: void;
  };
  // Reveals a file or folder in the OS file manager (Finder on macOS).
  [MAIN_CHANNELS.APP_SHOW_IN_FOLDER]: {
    request: { path: string };
    response: void;
  };
  // The code editors installed here that a folder can be opened in.
  [MAIN_CHANNELS.APP_EDITORS_LIST]: {
    request: void;
    response: EditorInfo[];
  };
  [MAIN_CHANNELS.APP_OPEN_IN_EDITOR]: {
    request: { id: EditorId; dir: string };
    response: void;
  };
  [MAIN_CHANNELS.LOGS_GET]: { request: void; response: LogEntry[] };
  [MAIN_CHANNELS.PROJECTS_PICK_FOLDER]: {
    request: void;
    response: string | null;
  };
  [MAIN_CHANNELS.PROJECTS_GET]: {
    request: { dir: string };
    response: ProjectInfo | null;
  };
  [MAIN_CHANNELS.PROJECTS_INIT]: {
    request: { dir: string };
    response: ProjectInfo;
  };
  [MAIN_CHANNELS.PROJECTS_RESOLVE]: {
    request: { dir: string };
    response: ProjectInfo | null;
  };
  // The project `id` in a folder beside `dir`, which no longer holds it (a
  // folder renamed or moved in Finder); null when none does.
  [MAIN_CHANNELS.PROJECTS_FIND_MOVED]: {
    request: { dir: string; id: string };
    response: ProjectInfo | null;
  };
  // Asks what to do about a project whose folder can't be found.
  [MAIN_CHANNELS.PROJECTS_ASK_MISSING]: {
    request: { displayName: string; dir: string };
    response: MissingProjectChoice;
  };
  // A new project, as a draft called "Untitled" until it is saved.
  [MAIN_CHANNELS.PROJECTS_CREATE]: {
    request: void;
    response: ProjectInfo;
  };
  // Where to save a draft, or move a saved project; `name` fills the picker.
  [MAIN_CHANNELS.PROJECTS_PICK_SAVE]: {
    request: { dir: string; name: string; startIn: string | null; action: SaveAction };
    response: string | null;
  };
  [MAIN_CHANNELS.PROJECTS_SAVE]: {
    request: { dir: string; target: string };
    response: ProjectInfo;
  };
  [MAIN_CHANNELS.PROJECTS_MOVE]: {
    request: { dir: string; target: string };
    response: ProjectInfo;
  };
  [MAIN_CHANNELS.PROJECTS_RENAME]: {
    request: { dir: string; displayName: string };
    response: ProjectInfo;
  };
  [MAIN_CHANNELS.PROJECTS_DUPLICATE]: {
    request: { dir: string };
    response: ProjectInfo;
  };
  // `permanent` deletes outright: for a folder whose drive has no Trash (see TRASH_UNAVAILABLE).
  [MAIN_CHANNELS.PROJECTS_DELETE]: { request: { dir: string; permanent?: boolean }; response: void };
  [MAIN_CHANNELS.PROJECTS_COMPILE]: {
    request: { dir: string };
    response: CompileResult;
  };
  [MAIN_CHANNELS.PROJECTS_WRITE]: {
    request: { dir: string; edits: SourceEdit[] };
    response: WriteResult;
  };
  [MAIN_CHANNELS.PROJECTS_WATCH]: { request: { dir: string }; response: void };
  [MAIN_CHANNELS.PROJECTS_UNWATCH]: {
    request: { dir: string };
    response: void;
  };
  // The asset manifest (`assets.yml`) as plain data; null when there is none.
  [MAIN_CHANNELS.PROJECTS_MANIFEST_READ]: {
    request: { dir: string };
    response: unknown;
  };
  [MAIN_CHANNELS.PROJECTS_MANIFEST_WRITE]: {
    request: { dir: string; manifest: unknown };
    response: void;
  };
  // The project's config: the `diffusion` field of its package.json, as
  // parsed (null when absent). The renderer owns its shape; see
  // `engine/project-config` in the web app.
  [MAIN_CHANNELS.PROJECTS_CONFIG_READ]: {
    request: { dir: string };
    response: unknown;
  };
  [MAIN_CHANNELS.PROJECTS_CONFIG_WRITE]: {
    request: { dir: string; config: unknown };
    response: void;
  };
  // Project file system, for the asset library. `source` is project-relative
  // or absolute; `path` is always project-relative. Writes stream through the
  // FILE_WRITE_* channels (which create parent directories).
  /** The project's notes for the agent: the timeline's flags (flags.json). Null when absent. */
  [MAIN_CHANNELS.PROJECTS_NOTES_READ]: { request: { dir: string; file: ProjectNoteFile }; response: string | null };
  [MAIN_CHANNELS.PROJECTS_NOTES_WRITE]: { request: { dir: string; file: ProjectNoteFile; text: string }; response: void };
  [MAIN_CHANNELS.PROJECTS_FS_LIST]: {
    request: { dir: string; source: string };
    response: FsEntry[];
  };
  [MAIN_CHANNELS.PROJECTS_FS_STAT]: {
    request: { dir: string; source: string };
    response: FsStat | null;
  };
  [MAIN_CHANNELS.PROJECTS_FS_REMOVE]: {
    request: { dir: string; path: string };
    response: void;
  };
  [MAIN_CHANNELS.PROJECTS_FS_REAL_PATH]: {
    request: { dir: string; source: string };
    response: string | null;
  };
  // Where the agent chat host listens (`ws://127.0.0.1:PORT/?token=…`); null
  // while it is starting or restarting. The only desktop IPC the chat uses.
  [MAIN_CHANNELS.AGENT_CHAT_ENDPOINT]: {
    request: void;
    response: { url: string } | null;
  };
  // The app's MCP server in the agents' configs (see mcp-install.ts), and
  // the `cutcrow` command on PATH (see cli-install.ts). The install/uninstall
  // calls put the macOS admin prompt on screen.
  [MAIN_CHANNELS.MCP_STATUS]: { request: void; response: McpStatus };
  [MAIN_CHANNELS.MCP_APPLY]: { request: McpApplyRequest; response: McpApplyResult };
  [MAIN_CHANNELS.CLI_STATUS]: { request: void; response: CliStatus };
  [MAIN_CHANNELS.CLI_INSTALL]: { request: void; response: CliInstallResult };
  [MAIN_CHANNELS.CLI_UNINSTALL]: { request: void; response: CliUninstallResult };
};

export type FsEntry = {
  name: string;
  kind: "file" | "directory";
  size: number;
  mtime: number;
  /** Set when the entry is a symlink; `kind` is what it points at. */
  link?: boolean;
};
export type FsStat = { size: number; mtime: number };
export type MainRequestChannel = keyof MainRequestMap;

export type MainEventMap = {
  [MAIN_CHANNELS.AUTH_CALLBACK]: { url: string };
  [MAIN_CHANNELS.CHECKOUT_CALLBACK]: { url: string };
  [MAIN_CHANNELS.WINDOW_FULLSCREEN_CHANGE]: { fullscreen: boolean };
  [MAIN_CHANNELS.WINDOW_MAXIMIZED_CHANGE]: { maximized: boolean };
  /** The library or a project's kit changed (an import, or an agent writing brand/). */
  [MAIN_CHANNELS.BRAND_KITS_CHANGED]: { dir: string | null };
  /** The entitlement changed (a key activated, the trial ran out, a key stopped working). */
  [MAIN_CHANNELS.LICENSE_CHANGED]: Entitlement;
  /** A line an agent's installer printed. */
  [MAIN_CHANNELS.AGENTS_INSTALL_OUTPUT]: { id: string; line: string };
  // A file inside a watched project folder changed (path relative to `dir`).
  [MAIN_CHANNELS.PROJECTS_CHANGED]: { dir: string; path: string };
  /** An image an agent added to the project (its library path): the editor gives it a scene of its own. */
  [MAIN_CHANNELS.PROJECTS_IMAGE_ADDED]: { dir: string; path: string };
};
export type MainEventChannel = keyof MainEventMap;

export type MainRequest = {
  id: string;
  channel: MainRequestChannel;
  data: unknown;
};

export type MainEvent = {
  channel: MainEventChannel;
  data: unknown;
};

export type MainReply =
  | { id: string; ok: true; data: unknown }
  | { id: string; ok: false; error: string };
