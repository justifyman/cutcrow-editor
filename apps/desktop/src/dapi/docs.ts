/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { readFileSync } from "node:fs";
import { join } from "node:path";

export const INSTRUCTIONS_FILE = "INSTRUCTIONS.md";

const FALLBACK_INSTRUCTIONS =
  "Cutcrow, a video editor, is running on this machine and you are connected to it. The tools are the whole API; their descriptions are authoritative.";

/**
 * The text every client gets on connect: INSTRUCTIONS.md from the docs, then
 * where the docs sit on disk. The page names the skills and everything else
 * it wants read — adding one is editing that file, not this one; the paths in
 * it are relative to the docs, and the sentence below is what anchors them.
 */
/** The skills that are on in Settings → Skills, for every agent that connects. */
type SkillEntry = { id: string; name: string; description: string; path: string };
let skills: SkillEntry[] = [];

export function setSkillsForInstructions(next: SkillEntry[]): void {
  skills = next;
}

function skillsSection(): string | null {
  if (skills.length === 0) return null;
  const lines = skills.map((skill) => `- \`${skill.id}\` (\`${join(skill.path, "SKILL.md")}\`): ${skill.description.replace(/\s+/g, " ").slice(0, 300)}`);
  return [
    "Cutcrow's skills (Settings → Skills). Pick the skill yourself: for every request, before you start, check this list and use the one that fits best (or several, when the work spans them), without waiting to be asked. Read its SKILL.md first and follow it; its scripts and references sit beside it. Say in one line which skill you're using. When none fits, just do the work. If your harness already lists them as skills of its own, use those. Make every video, animation and still with Remotion, whatever the request: use the remotion-* skills (remotion-best-practices first) to build and render it, even when another skill also fits; the other skills still do their own parts (brand kit, copy, voice, sound).",
    ...lines,
  ].join("\n");
}

export function instructions(docsDir: string | null): string {
  const text = docsDir ? readText(join(docsDir, INSTRUCTIONS_FILE)) : null;
  const parts = [text?.trim() || FALLBACK_INSTRUCTIONS];
  if (docsDir) {
    parts.push(
      `The docs, including every page named above, are the files at \`${docsDir}\`: the skills, the tool and JSX reference, guides, runnable examples, and the brand kit (fonts, imagery, components to copy). They belong to the app; read them, never edit them.`,
    );
  }
  const section = skillsSection();
  if (section) parts.push(section);
  return parts.join("\n\n");
}

function readText(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}
