# Models

Every model [`generate`](./tools/generate.md) runs in Cutcrow, and the fields each takes. A request is `model` plus these fields; the app checks them before the job starts and answers a field it cannot take with what to fix. Files are `{ "path": … }` (see [generate](./tools/generate.md#files)).

Cutcrow doesn't generate images, video, music or voices with an AI model of its own: make those in the project's code (text, shapes, HTML, shaders), with your own tools, or ask the user for the asset. The models below run in the app, on this machine.

## Local

These run in the app, on this machine's GPU: no account, no credits. A job is shaped like the API's and polled the same way with [`job`](./tools/job.md), with two fields of its own — `progress` (0..1 through its current `phase`) and `details` (what the model found) — and lasts only as long as the app: a job id is gone once the app restarts. The first use of a model downloads it.

| Model | | Makes | Fields |
| --- | --- | --- | --- |
| `sam-2.1` | SAM 2.1 — segments an object in a video and tracks it through the footage; `size` tiny (default), small, base-plus or large | a mask file (`.mask`) for a [`<mask src>`](./jsx/masks.md#mask-files) | [segment.md](./tools/segment.md) |
