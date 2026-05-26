// Single-flight FIFO render queue with on-disk job records.
//
// Each enqueued job is also written as a JSON file under workDir so that a
// crash-restart of the bot can recover what was pending. (Recovery is
// intentionally minimal: we just log and let the user re-issue.)

import { mkdir, writeFile, unlink, readdir, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export class RenderQueue {
  constructor({ workDir, worker }) {
    this.workDir = workDir;
    this.worker = worker;
    this.pending = []; // {id, userId, script, params, resolve, reject}
    this.running = null;
    this.lastDuration = null;
    this._draining = null;
    this._init = mkdir(workDir, { recursive: true });
  }

  enqueue({ userId, script, params }) {
    const id = randomUUID();
    let resolveJob, rejectJob;
    const promise = new Promise((res, rej) => {
      resolveJob = res;
      rejectJob = rej;
    });
    const job = { id, userId, script, params, resolve: resolveJob, reject: rejectJob };
    this.pending.push(job);
    this._persist(job).catch(() => {}); // best-effort
    this._tick();
    return { id, position: this.pending.length + (this.running ? 1 : 0), promise };
  }

  cancelFor(userId) {
    const before = this.pending.length;
    this.pending = this.pending.filter((j) => {
      if (j.userId !== userId) return true;
      j.reject(new Error('cancelled'));
      this._unpersist(j.id).catch(() => {});
      return false;
    });
    return this.pending.length < before;
  }

  async status() {
    await this._init;
    const free = await this._freeSpaceMB();
    return {
      depth: this.pending.length,
      running: !!this.running,
      lastDuration: this.lastDuration,
      freeSpaceMB: free,
    };
  }

  async drain(timeoutMs = 5000) {
    if (!this.running && this.pending.length === 0) return;
    if (!this._draining) {
      this._draining = new Promise((resolve) => {
        const t = setTimeout(resolve, timeoutMs);
        const check = setInterval(() => {
          if (!this.running && this.pending.length === 0) {
            clearTimeout(t);
            clearInterval(check);
            resolve();
          }
        }, 100);
      });
    }
    return this._draining;
  }

  async _tick() {
    if (this.running) return;
    const job = this.pending.shift();
    if (!job) return;
    this.running = job;
    const started = Date.now();
    try {
      const result = await this.worker(job);
      this.lastDuration = ((Date.now() - started) / 1000).toFixed(2);
      job.resolve(result);
    } catch (err) {
      job.reject(err);
    } finally {
      this._unpersist(job.id).catch(() => {});
      this.running = null;
      // Yield, then pick the next.
      setImmediate(() => this._tick());
    }
  }

  async _persist(job) {
    await this._init;
    const path = join(this.workDir, `${job.id}.json`);
    await writeFile(
      path,
      JSON.stringify(
        { id: job.id, userId: job.userId, script: job.script, params: job.params, enqueuedAt: Date.now() },
        null,
        2,
      ),
    );
  }

  async _unpersist(id) {
    try {
      await unlink(join(this.workDir, `${id}.json`));
    } catch {
      /* already gone */
    }
  }

  async _freeSpaceMB() {
    try {
      const s = await statfs(this.workDir);
      return Math.round((s.bavail * s.bsize) / (1024 * 1024));
    } catch {
      return null;
    }
  }
}
