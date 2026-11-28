# Third-party notices

Cutcrow is built on Diffusion Studio's editor (Mozilla Public License 2.0, see `LICENSE-MPL-2.0`) and
includes other open-source software, each under its own licence. This file lists the components
whose licences ask to be named; every package's own licence also ships in its folder under
`node_modules`.

## AAC audio encoder

`@mediabunny/aac-encoder` (Mozilla Public License 2.0, <https://github.com/Vanilagy/mediabunny>)
encodes AAC audio in exports where the system has no AAC encoder (Linux). It contains FFmpeg's
AAC encoder (libavcodec), compiled to WebAssembly, which is licensed under the GNU Lesser General
Public License, version 2.1 or later. FFmpeg's source code is at <https://ffmpeg.org/download.html>;
the build used, with its sources, is part of the mediabunny repository above. You may replace that
component with your own build of it.

## Agent logos

The agents' logos in `apps/web/src/assets/agents` come from LobeHub's icon set
(`@lobehub/icons-static-png`, MIT licence, <https://github.com/lobehub/lobe-icons>), Codex's with its
white tile taken out. The logos themselves are trademarks of their owners (Anthropic, OpenAI,
Google, Anysphere, GitHub, xAI, Codeium and the OpenCode project) and only show which agent is
which.

## Skills

The skills that come with Cutcrow and their licences are listed in
`apps/desktop/skills-licenses/VENDORED.md`.
