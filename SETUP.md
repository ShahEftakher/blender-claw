# Setup & Execution Checklist

Work through this list top-to-bottom. Do not skip steps. If any check fails,
stop and resolve it before moving on — most later failures trace back to a
silently-skipped prerequisite.

## 0. Hardware sanity

- [ ] NVIDIA GPU with current driver, OR Apple Silicon, OR AMD with HIP.
      Confirm with `nvidia-smi` (Windows/Linux) or `system_profiler SPDisplaysDataType` (macOS).
- [ ] At least 20 GB free on the drive holding `blender-claw/`.
- [ ] You can reach `discord.com` from this machine (corporate firewalls
      sometimes block the gateway on port 443).

## 1. Software prerequisites

Run `scripts/verify-prereqs.ps1` (Windows) or `scripts/verify-prereqs.sh`
(macOS/Linux). It checks for everything below and reports PASS/FAIL.

- [ ] Node.js >= 22 — `node --version`
- [ ] Python >= 3.10 (separate from Blender's bundled Python) — `python --version`
- [ ] `uv` / `uvx` on PATH — `uvx --version`
- [ ] FFmpeg on PATH — `ffmpeg -version`
- [ ] Blender >= 4.0 — install from blender.org

## 2. Blender add-on

The `uvx blender-mcp` host is only half of the bridge. The other half is an
add-on that runs inside Blender and accepts the connection.

- [ ] Download `addon.py` from the blender-mcp project.
- [ ] Edit -> Preferences -> Add-ons -> Install... -> select `addon.py`.
- [ ] Enable the add-on (checkbox).
- [ ] Open the N-panel in the 3D viewport, find "BlenderMCP", click
      "Connect to Claude" (or equivalent).
- [ ] Leave Blender running. The bridge needs a live process.

## 3. Project configuration

- [ ] `cp .env.example .env` (PowerShell: `Copy-Item .env.example .env`).
- [ ] Populate `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`, `DISCORD_CHANNEL_ID`.
- [ ] On Linux/macOS: `chmod 600 .env`. On Windows: right-click -> Properties
      -> Security and remove inherited permissions you don't want.
- [ ] Verify `claude-mcp-config.json` paths match this project's absolute path.
- [ ] `npm install` from the project root.

## 4. Discord bot

- [ ] Create an application at https://discord.com/developers/applications.
- [ ] Add a Bot, copy the token into `.env`.
- [ ] Under "Bot" -> "Privileged Gateway Intents" enable **Message Content Intent**.
- [ ] Under "OAuth2 -> URL Generator" pick scopes `bot` and `applications.commands`,
      and bot permissions `Send Messages`, `Attach Files`, `Read Message History`.
- [ ] Visit the generated URL and add the bot to your server.

## 5. OpenClaw

- [ ] Run the OpenClaw installer (`install.ps1` on Windows; consult the
      OpenClaw docs for macOS/Linux).
- [ ] Point its config loader at `claude-mcp-config.json` in this project.
- [ ] Start OpenClaw and confirm it lists `openclaw-mcp-bridge` and `fs` as
      loaded plugins.

## 6. Smoke tests

In order — each must pass before the next.

- [ ] `npm start` — bot logs "ready", appears online in Discord.
- [ ] In Discord: `!ping` — bot replies with Blender version and GPU device.
- [ ] In Discord: `!render cube` — bot replies "queued", then uploads a
      256x256 PNG of the default cube within ~30s.
- [ ] Kill Blender mid-render (close the window) and run `!render cube` again
      — bot must reply with a clear error, not hang.

## 7. Operational guardrails to enable

- [ ] Log rotation on `blender-claw/logs/` (logrotate / Task Scheduler).
- [ ] Disk-space alarm: free space on the renders drive < 5 GB triggers a
      Discord warning.
- [ ] `.blend` autosave: `Edit -> Preferences -> Save & Load -> Auto Save`
      every 2 minutes, keep 10 versions.
- [ ] Git repo initialized at project root, `.blend` files under Git LFS,
      `.env` and `blender-claw/renders/*` ignored (already in `.gitignore`).

## 8. Optional: large-file handling

Discord caps uploads at 10 MB (free) / 50 MB (Nitro Basic) / 500 MB (Nitro).
If you regularly produce files above that:

- [ ] Install `cloudflared` and configure a quick tunnel pointing at a small
      static-file server, OR
- [ ] Use a self-hosted upload target (S3, MinIO) and have the bot post the
      signed URL instead of the file.
