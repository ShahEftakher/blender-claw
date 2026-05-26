// Discord bot entrypoint.
//
// Responsibilities:
//   1. Connect to Discord, listen on DISCORD_CHANNEL_ID.
//   2. Parse !ping / !render / !status / !cancel commands.
//   3. Hand render jobs to queue.js, post the result back when done.
//
// The bridge to OpenClaw is intentionally narrow: runBlenderScript() is the
// only place that knows how to talk to it. Swap implementations there.

import 'dotenv/config';
import { Client, GatewayIntentBits, Partials, AttachmentBuilder } from 'discord.js';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';

import { RenderQueue } from './queue.js';
import { validatePythonScript } from './safety.js';

const {
  DISCORD_BOT_TOKEN,
  DISCORD_CHANNEL_ID,
  DISCORD_ALLOWED_USER_IDS = '',
  BLENDER_CLAW_ROOT,
  PROJECT_ROOT,
  DISCORD_UPLOAD_LIMIT_BYTES = '10485760',
  RENDER_TIMEOUT_SECONDS = '180',
  LOG_LEVEL = 'info',
} = process.env;

if (!DISCORD_BOT_TOKEN) {
  console.error('DISCORD_BOT_TOKEN missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const allowedUsers = new Set(
  DISCORD_ALLOWED_USER_IDS.split(',').map((s) => s.trim()).filter(Boolean),
);
const uploadLimit = Number(DISCORD_UPLOAD_LIMIT_BYTES);
const renderTimeoutMs = Number(RENDER_TIMEOUT_SECONDS) * 1000;
const claw = BLENDER_CLAW_ROOT || resolve(PROJECT_ROOT || process.cwd(), 'blender-claw');

const log = (level, ...args) => {
  const order = { error: 0, warn: 1, info: 2, debug: 3 };
  if (order[level] <= order[LOG_LEVEL]) console[level === 'debug' ? 'log' : level](`[${level}]`, ...args);
};

// --- Bridge ---------------------------------------------------------------
// runBlenderScript spawns OpenClaw's bridge in stdio mode and asks it to run
// a script from blender-claw/scripts/. Replace the spawn line below with
// whatever your installed OpenClaw runner expects.
async function runBlenderScript(scriptName, params = {}) {
  const scriptPath = resolve(claw, 'scripts', scriptName);
  await stat(scriptPath); // throws if missing — fail fast

  // The bot trusts only files inside blender-claw/scripts. The validator
  // below is belt-and-braces in case a future feature lets users author them.
  await validatePythonScript(scriptPath);

  return new Promise((res, rej) => {
    const child = spawn(
      'uvx',
      ['blender-mcp', '--run-script', scriptPath],
      {
        env: { ...process.env, BLENDER_CLAW_PARAMS: JSON.stringify(params) },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      rej(new Error(`Blender script timed out after ${renderTimeoutMs}ms`));
    }, renderTimeoutMs);

    child.stdout.on('data', (d) => (stdout += d.toString()));
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('error', (err) => {
      clearTimeout(timer);
      rej(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        log('warn', 'bridge stderr:', stderr);
        return rej(new Error(`Bridge exited with code ${code}`));
      }
      try {
        // Last JSON line wins: scripts may print progress before the result.
        const lastLine = stdout.trim().split(/\r?\n/).pop();
        res(JSON.parse(lastLine));
      } catch (err) {
        rej(new Error(`Could not parse bridge output: ${stdout.slice(-200)}`));
      }
    });
  });
}

// --- Queue ----------------------------------------------------------------
const queue = new RenderQueue({
  workDir: resolve(claw, 'queue'),
  worker: async (job) => runBlenderScript(job.script, job.params),
});

// --- Discord --------------------------------------------------------------
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
});

client.once('ready', () => {
  log('info', `Logged in as ${client.user.tag}`);
});

const PRESETS = new Set(['cube', 'preview', 'draft', 'final', 'hero']);

client.on('messageCreate', async (msg) => {
  if (msg.author.bot) return;
  if (DISCORD_CHANNEL_ID && msg.channelId !== DISCORD_CHANNEL_ID) return;
  if (allowedUsers.size > 0 && !allowedUsers.has(msg.author.id)) return;
  if (!msg.content.startsWith('!')) return;

  const [cmd, ...args] = msg.content.slice(1).trim().split(/\s+/);

  try {
    if (cmd === 'ping') {
      const result = await runBlenderScript('ping_blender.py');
      await msg.reply(
        result.ok
          ? `Blender ${result.blender_version} on ${result.device}, engine=${result.engine}`
          : `Ping failed: ${result.error || 'unknown'}`,
      );
      return;
    }

    if (cmd === 'render') {
      const preset = (args[0] || 'cube').toLowerCase();
      if (!PRESETS.has(preset)) {
        await msg.reply(`Unknown preset: ${preset}. Known: ${[...PRESETS].join(', ')}`);
        return;
      }
      const job = queue.enqueue({
        userId: msg.author.id,
        script: preset === 'cube' ? 'render_test_cube.py' : 'render_with_preset.py',
        params: { preset },
      });
      await msg.reply(`Queued (#${job.position}). I'll post the result here.`);

      job.promise.then(
        async (result) => {
          if (!result.ok) {
            await msg.reply(`Render failed: ${result.error || 'unknown'}`);
            return;
          }
          await postRender(msg, result.path, result.duration_s);
        },
        async (err) => {
          await msg.reply(`Render error: ${err.message}`);
        },
      );
      return;
    }

    if (cmd === 'status') {
      const s = await queue.status();
      await msg.reply(
        `Queue: ${s.depth} pending, running=${s.running}. ` +
          `Last render: ${s.lastDuration ?? 'n/a'}s. ` +
          `Free space (renders): ${s.freeSpaceMB} MB.`,
      );
      return;
    }

    if (cmd === 'cancel') {
      const cancelled = queue.cancelFor(msg.author.id);
      await msg.reply(cancelled ? 'Cancelled your pending job.' : 'Nothing to cancel.');
      return;
    }
  } catch (err) {
    log('error', err);
    await msg.reply(`Internal error: ${err.message}`);
  }
});

async function postRender(msg, path, durationS) {
  const info = await stat(path);
  if (info.size > uploadLimit) {
    await msg.reply(
      `Render done in ${durationS}s but file is ${(info.size / 1e6).toFixed(1)} MB ` +
        `(> ${(uploadLimit / 1e6).toFixed(0)} MB Discord cap). Saved at: \`${path}\``,
    );
    return;
  }
  await msg.reply({
    content: `Rendered in ${durationS}s.`,
    files: [new AttachmentBuilder(path)],
  });
}

client.login(DISCORD_BOT_TOKEN).catch((err) => {
  log('error', 'Login failed:', err.message);
  process.exit(1);
});

// Graceful shutdown so in-flight renders finish or report.
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    log('info', `Received ${sig}, draining queue...`);
    await queue.drain(5_000);
    client.destroy();
    process.exit(0);
  });
}
