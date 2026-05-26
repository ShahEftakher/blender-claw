# Discord Bot

Three files, by responsibility:

- `index.js` — discord.js client, command parser, render dispatcher.
- `queue.js` — single-flight FIFO queue. Each job is one render request.
- `safety.js` — allowlist-based validator for any Python sent to Blender.

## Commands

| Command | What it does |
| --- | --- |
| `!ping`   | Asks Blender for its version + active GPU device. |
| `!render <preset>` | Queues a render. `preset` is one of the names in `render_presets.py` (preview/draft/final/hero) or `cube` for the smoke test. |
| `!status` | Reports queue depth, last render duration, free disk space, Blender connection state. |
| `!cancel` | Cancels the caller's pending job (if not already running). |

## Wiring to OpenClaw

`index.js` exposes a single function `runBlenderScript(scriptName, params)` that
opens a stdio request to OpenClaw's `openclaw-mcp-bridge` plugin, which forwards
to the `blender` MCP server. If you replace the bridge later, only that one
function changes; the queue and command parser stay put.
