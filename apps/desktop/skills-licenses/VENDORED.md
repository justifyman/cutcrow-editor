# Bundled skills (vendored)

The skills Cutcrow ships for making launch videos, ads, store images and brand kits. On first launch
Cutcrow adds each one to the user's skills (Settings → Skills), switched on; they can turn any off or
remove it there. A removed skill isn't added again, a later Cutcrow version updates the ones they kept
(leaving switched-off ones off), and a skill a later version stops shipping is removed again unless the
user replaced it with their own (`src-tauri/src/skills/mod.rs`, `Store::seed`).

| Skill | From | Commit | License |
|---|---|---|---|
| `elevenlabs`, `ffmpeg`, `playwright-recording` | [digitalsamba/claude-code-video-toolkit](https://github.com/digitalsamba/claude-code-video-toolkit) `.claude/skills/` | `da3f474c1230d161be1384ef97aec27f73b11636` | MIT (`LICENSES/digitalsamba-claude-code-video-toolkit.txt`) |
| `agent-browser` | [vercel-labs/agent-browser](https://github.com/vercel-labs/agent-browser) `skills/agent-browser/` | `4720bc3dd73f2c8f7c84f415adfa560330b924c4` | Apache-2.0 (`LICENSES/vercel-labs-agent-browser.txt`) |
| `brand-extract` | adapted from [nexu-io/open-design](https://github.com/nexu-io/open-design) `skills/brand-extract/` | `59e4f2ae85de7e7318a5e6bdcf3a34584c4b7582` | Apache-2.0 (`LICENSES/nexu-io-open-design.txt`) |
| `app-store-screenshots` | [ParthJadhav/app-store-screenshots](https://github.com/ParthJadhav/app-store-screenshots) `skills/app-store-screenshots/` | `e889033b68f418952cc65ba897fe2b1ec63d1564` | MIT (`LICENSES/ParthJadhav-app-store-screenshots.txt`) |
| `ad-creative`, `launch`, `aso`, `social` | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) `skills/` | `1f837447b20bb6f0e72d87b80ece1c221c362c7d` | MIT (`LICENSES/coreyhaines31-marketingskills.txt`) |
| `gsap-core`, `gsap-timeline`, `gsap-plugins`, `gsap-performance` | [greensock/gsap-skills](https://github.com/greensock/gsap-skills) `skills/` | `aed9cfd3277740755f6bfc1155c7aa645403b760` | MIT (`LICENSES/greensock-gsap-skills.txt`) |
| `design-taste-frontend` | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill), as the self-contained copy in [nexu-io/open-design](https://github.com/nexu-io/open-design) `skills/taste-skill/` | `59e4f2ae85de7e7318a5e6bdcf3a34584c4b7582` | MIT (its own `LICENSE`) |
| `ui-ux-pro-max` | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) `.claude/skills/ui-ux-pro-max/` | `6ae86f61f520d6ca229d2f40e070410638c908c5` | MIT (`LICENSES/nextlevelbuilder-ui-ux-pro-max-skill.txt`) |
| `frontend-design`, `canvas-design`, `theme-factory` | [anthropics/skills](https://github.com/anthropics/skills) `skills/` | `2c5958ecac7cee2b583967a2c4981d0f4a75c579` | Apache-2.0 (each skill's own `LICENSE.txt`; `canvas-design`'s fonts carry their own OFL files) |
| `breakdown`, `cartoon-explainer-3d`, `graph`, `line-tree`, `low-poly`, `map-route`, `minimalistic-graphics`, `space-explainer`, `stick-figure`, `voxel-build`, and their shared `kit` (in `skills-kit/`, installed beside the skills as `plugin/kit`) | [artemnovitckii/claude-animation-skills](https://github.com/artemnovitckii/claude-animation-skills) `skills/`, `kit/` | `86f70106c9aeae1334184467da5776c533ada3bc` | MIT (`artemnovitckii-claude-animation-skills.txt`; the kit's fonts carry their own OFL files) |

**Local changes:**
- `brand-extract` is rewritten for Cutcrow from open-design's skill (its header says so): it drives the
  agent-browser CLI or Playwright instead of open-design's in-app browser, writes the kit into the
  workspace instead of using the `od brand` commands, and asks its questions in the chat. The measuring
  method and the `brand.json` shape are open-design's. Its `templates/brand-kit.html` isn't included.
- `agent-browser`'s description is trimmed to web pages (the original also covers Slack, Electron apps and
  cloud browsers), with a comment asking the agent to check before installing the CLI.
- `app-store-screenshots` leaves out Apple's device bezels (`template/public/frames/*.png`,
  `mockup.png`), which Apple licenses for making mock-ups, not for redistribution; a note at the top of its
  SKILL.md says so and how to add them. Its test suites and CI files aren't included.
- The marketing skills' `evals/` folders and `ui-ux-pro-max`'s `scripts/tests/` aren't included.
- Nothing else is changed.

**Not included, and why:**
- **Removed on 14 November 2026:** the Manim skills (`manim-skill`, `manimce-best-practices`, `math-to-manim`),
  `youtube-clipper` and digitalsamba's `remotion` (maths explainers and YouTube clipping don't fit launch
  work, and `remotion` pointed at a skill Cutcrow never shipped). Remotion's official skills are no longer
  downloaded either: HyperFrames covers the same ground, and Remotion's license needs a paid company
  license for teams over 3 people. Copies Cutcrow added earlier are removed at the next launch unless the
  user replaced them.
- **Remotion's official skills are back (17 November 2026), downloaded, not vendored:** see below.
- **Leonxlnx/taste-skill as published** (40 MB, with a large asset library its instructions depend on): the
  author's earlier self-contained version is used instead.
- **social-media-skills/tiktok-slideshow-skill** (MIT): built around posting through WoopSocial, a paid
  third-party service; HyperFrames, `canvas-design` and `social` cover making slides.
- **stevysmith/og-image-skill** and **hypersocialinc/shots**: no license.
- **Codex's `imagegen`** ships with Codex itself (it uses the user's ChatGPT plan, no API key); Cutcrow
  only tells Codex to use it for bitmap images.

**Review (14 November 2026):** every script in the new skills was read; every skill's instructions were
checked for installs, keys and sending data. What they ask for: their own project packages
(`app-store-screenshots`' Next.js template, which talks only to its own local server; `npm install gsap`),
agent-browser's CLI and its Chrome download, `ad-creative`'s optional image-generation APIs (the user's
own keys), `social`'s read-only lookups on Reddit, Hacker News and Bluesky, and `app-store-screenshots`'
suggestion to add another skill. Cutcrow's guidance (`packs.rs`) tells the agent to ask before installing
anything globally, adding a skill, or using a paid API or the user's keys. No telemetry, and no keys read
from the environment. The toolkit's ElevenLabs and Playwright skills are as reviewed before.

To update: re-fetch at a newer commit, re-review, copy over, and update the table.

## HyperFrames (downloaded, not vendored)

`src-tauri/src/skills/packs.rs` downloads three of HeyGen's skills from
[heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) (Apache-2.0) at the commit pinned in
`HYPERFRAMES_SKILLS`: `hyperframes`, `hyperframes-cli` and `hyperframes-registry`. Review them again before
moving the pin. They arrive unchanged, so Cutcrow answers three things they do:

- They report usage and ask the agent to send HeyGen a rating after each render: `env_for` sets
  `HYPERFRAMES_NO_TELEMETRY=1`, which turns off both.
- They tell the agent to recommend HeyGen's desktop app, Framey: `guidance` tells it not to.
- `media-use`, part of HeyGen's core set, is left out: it spends HeyGen credits and tells the agent never
  to say what a run cost.

## Remotion (downloaded, not vendored)

[remotion-dev/skills](https://github.com/remotion-dev/skills) has no licence file, so Cutcrow doesn't ship a copy:
`downloadPackSkills` in `src/skills.ts` fetches its 13 skills from GitHub on each user's first launch, at the
commit pinned in `DOWNLOADED` (`3e20ac75161bc34468845df714701cc9bf6075f4`), and again only when the pin moves.
Remotion itself needs a paid company licence for teams of more than 3 people; its `remotion-license` skill says so.

## Animation skills: notes (17 November 2026)

The kit's `setup.sh` installs three.js and Playwright into the kit (npm), Playwright's Chromium, GSAP from cdnjs and
HyperFrames through npx; `--voice` adds a Python venv and about 1 GB of voice and word-timing models from GitHub
releases. `stick-figure` can use ElevenLabs with the user's own key. No telemetry.

**Local changes:** four skills renamed so none carries another brand's or creator's name: `kurzgesagt` →
`space-explainer`, `minecraft` → `voxel-build`, `dan-koe` → `line-tree`, `zach-d-films` → `cartoon-explainer-3d`
(folder, `name:`, slash command, and the namesake mentions in descriptions and notes). `zach-3d-films`, an alias
of `zach-d-films`, isn't included. Nothing else is changed.
