# Blender-Claw Local Integration

Discord-driven, local-GPU Blender rendering orchestrated by OpenClaw via the
Model Context Protocol (MCP).

```
Discord  ──►  Bot (Node 22)  ──►  OpenClaw  ──►  MCP bridge  ──►  Blender (bpy)
                   │                                                     │
                   │                                                     ▼
                   └──── uploads result ◄──────────────────────── /renders/
```

## What lives where

| Path | Purpose |
| --- | --- |
| `blender-claw/assets/`        | 3D models, HDRIs, reference geometry. Read-mostly. |
| `blender-claw/textures/`      | Image textures. Read-mostly. |
| `blender-claw/renders/`       | Render output (PNG/JPG/MP4). Bot watches this folder. |
| `blender-claw/projects/`      | `.blend` source files, versioned. |
| `blender-claw/scripts/`       | Reusable Blender Python snippets the agent composes. |
| `blender-claw/logs/`          | Bridge / Blender / bot logs. |
| `blender-claw/cache/`         | Intermediate files (baked textures, denoiser temp). |
| `blender-claw/queue/`         | FIFO job queue (one JSON file per pending render). |
| `blender-claw/openclaw-configs/` | OpenClaw runtime config and per-skill state. |
| `bot/`                        | Discord bot (discord.js). |
| `scripts/`                    | Setup/verify/smoke-test scripts (PowerShell + bash). |

## Quick start

1. Read `SETUP.md` end-to-end before running anything.
2. Copy `.env.example` to `.env` and fill in the Discord bot token.
3. Run `scripts/verify-prereqs.ps1` (Windows) or `scripts/verify-prereqs.sh`
   (macOS/Linux) and resolve every warning before continuing.
4. Open Blender, enable the **blender-mcp** add-on, start the MCP server.
5. From the project root: `npm install && npm start`.
6. In Discord, run `!ping` then `!render cube` to validate end-to-end.

## Design rules the agent follows

- **Safe zone.** All file I/O is rooted at `blender-claw/`. The MCP `fs` plugin
  is configured to refuse paths outside it.
- **Allowlisted Python.** Scripts sent to Blender are checked against
  `bot/safety.js` before transmission. `os.system`, `subprocess`, `__import__`,
  and unrestricted file writes are rejected.
- **Single-flight rendering.** `bot/queue.js` serializes render jobs; users
  receive a queue position rather than a silent failure.
- **No secrets in config.** The Discord token lives in `.env` and is never
  written to logs.

## Status

This is a scaffold. Hardware-specific steps (installing Blender, registering
the OpenClaw service, connecting to Discord) must be completed on the host.
The execution checklist in `SETUP.md` walks through them.
