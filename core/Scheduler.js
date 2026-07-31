class Scheduler {
  constructor() {
    this.jobs = new Map();
  }

  schedule(name, intervalMs, fn, options = {}) {
    // Warn if job name doesn't follow plugin:task convention
    if (!name.includes(':')) {
      console.warn(`[Scheduler] WARNING: Job "${name}" should follow plugin:task naming convention (e.g., "reminder:check")`);
    }
    
    if (this.jobs.has(name)) {
      clearInterval(this.jobs.get(name).timer);
    }
    
    const job = {
      timer: setInterval(async () => {
        try {
          await fn();
          job.runCount++;
          job.lastRanAt = Date.now();
        } catch (err) {
          console.error(`[Scheduler] Job "${name}" failed:`, err);
        }
      }, intervalMs),
      interval: intervalMs,
      fn,
      startedAt: Date.now(),
      lastRanAt: null,
      runCount: 0
    };
    
    this.jobs.set(name, job);
    console.log(`[Scheduler] Job "${name}" scheduled every ${intervalMs}ms`);
    return name;
  }

  scheduleOnce(name, delayMs, fn) {
    const timer = setTimeout(async () => {
      try {
        await fn();
      } catch (err) {
        console.error(`[Scheduler] One-time job "${name}" failed:`, err);
      }
    }, delayMs);
    
    console.log(`[Scheduler] One-time job "${name}" scheduled in ${delayMs}ms`);
    return timer;
  }

  /**
   * Declarative bulk registration — called by the plugin loader after reading
   * a plugin's exported `scheduledJobs` array.
   *
   * Each entry shape:
   * {
   *   id:          string,   // e.g. "reminder:daily_check"
   *   intervalMs:  number,
   *   handler:     Function,
   *   runImmediately?: boolean  // fire once right away in addition to the interval
   * }
   *
   * Returns the list of registered job ids so the loader can stop them on
   * onDisable without tracking names itself.
   *
   * @param {Array<{id: string, intervalMs: number, handler: Function, runImmediately?: boolean}>} jobs
   * @returns {string[]} registered job ids
   */
  registerJobs(jobs = []) {
    const registered = [];
    for (const job of jobs) {
      if (!job.id || typeof job.handler !== 'function' || !job.intervalMs) {
        console.warn('[Scheduler] registerJobs: skipping invalid job entry', job);
        continue;
      }
      this.schedule(job.id, job.intervalMs, job.handler);
      if (job.runImmediately) {
        job.handler().catch(err =>
          console.error(`[Scheduler] Immediate run of "${job.id}" failed:`, err)
        );
      }
      registered.push(job.id);
    }
    return registered;
  }

  /**
   * Stop all jobs registered under a given plugin prefix (e.g. "reminder").
   * Useful in onDisable so plugins don't need to track job names individually.
   * @param {string} pluginPrefix
   */
  stopPlugin(pluginPrefix) {
    for (const name of [...this.jobs.keys()]) {
      if (name.startsWith(`${pluginPrefix}:`)) {
        this.stop(name);
      }
    }
  }

  stop(name) {
    const job = this.jobs.get(name);
    if (job) {
      clearInterval(job.timer);
      this.jobs.delete(name);
      console.log(`[Scheduler] Job "${name}" stopped`);
      return true;
    }
    return false;
  }

  stopAll() {
    for (const [name] of this.jobs) {
      this.stop(name);
    }
  }

  getStatus(name) {
    const job = this.jobs.get(name);
    if (!job) return null;
    return {
      name,
      interval: job.interval,
      startedAt: job.startedAt,
      lastRanAt: job.lastRanAt,
      runCount: job.runCount,
      nextRun: job.lastRanAt
        ? job.lastRanAt + job.interval
        : job.startedAt + job.interval,
    };
  }

  list() {
    return Array.from(this.jobs.keys());
  }

  /**
   * Full status snapshot for all jobs — used by the /mep status admin command.
   * @returns {Array<Object>}
   */
  getAllStatus() {
    return Array.from(this.jobs.keys()).map(name => this.getStatus(name));
  }
}

const scheduler = new Scheduler();
module.exports = { scheduler, Scheduler };