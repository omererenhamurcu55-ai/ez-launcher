/**
 * EZ LAUNCHER — Oyun Sonu Raporu (Session Replay).
 *
 * Oyun başladığında süre, RAM örnekleri, ekran görüntüsü temeli ve günlük
 * istatistikleri kaydedilir; oyun kapandığında oturum özeti hesaplanır ve
 * userData/sessions.json içinde geçmişe eklenir.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const tools = require('./tools');

const SAMPLE_INTERVAL_MS = 5000;
const SESSIONS_MAX = 50;
const LOG_TAIL_BYTES = 2 * 1024 * 1024;

function sessionsPath(userData) {
  return path.join(userData, 'sessions.json');
}

function readSessions(userData) {
  try {
    const file = sessionsPath(userData);
    if (!fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
    const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.sessions) ? parsed.sessions : [];
    return list.filter((item) => item && typeof item === 'object' && typeof item.startedAt === 'string');
  } catch {
    return [];
  }
}

function listSessions(userData, limit = SESSIONS_MAX) {
  return readSessions(userData)
    .sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)))
    .slice(0, Math.max(1, limit));
}

function appendSession(userData, report) {
  try {
    const list = readSessions(userData);
    list.unshift(report);
    const trimmed = list
      .sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)))
      .slice(0, SESSIONS_MAX);
    fs.mkdirSync(userData, { recursive: true });
    const file = sessionsPath(userData);
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ sessions: trimmed }, null, 2), 'utf-8');
    fs.renameSync(temp, file);
    return { ok: true, sessions: trimmed };
  } catch (err) {
    return { ok: false, error: err.message, sessions: [] };
  }
}

/**
 * latest.log içindeki hata/uyarı satırlarını sayar. Log4j seviyeleri
 * ([thread/ERROR], [thread/WARN]) ve yakalanmamış istisna satırları hata sayılır.
 */
function countLogIssues(text = '') {
  const lines = String(text || '').split(/\r?\n/);
  let errors = 0;
  let warnings = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    const level = /\]\s*\[[^\]]*\/(ERROR|FATAL|SEVERE|WARN)\]\s*/.exec(line);
    const levelName = level ? level[1] : null;
    if (levelName === 'WARN') {
      warnings += 1;
      continue;
    }
    if (levelName === 'ERROR' || levelName === 'FATAL' || levelName === 'SEVERE') {
      errors += 1;
      continue;
    }
    if (/\/(?:ERROR|FATAL|SEVERE)\]/.test(line) || /\[(?:ERROR|FATAL|SEVERE)\]/.test(line)) {
      errors += 1;
      continue;
    }
    if (/\/WARN\]/.test(line) || /\[WARN\]/.test(line)) {
      warnings += 1;
      continue;
    }
    // Seviye etiketi olmayan istisna satırları (örn. "Exception in thread ...").
    if (/^\s+at\s/.test(line)) continue;
    if (/\b(?:[A-Za-z_$][\w$]*\.)?[A-Z][A-Za-z0-9_$]*(?:Exception|Error)(?::|\s|$)/.test(line)) {
      errors += 1;
    }
  }
  return { errors, warnings };
}

function readLatestLogTail(gameDir, maxBytes = LOG_TAIL_BYTES) {
  try {
    const file = path.join(gameDir || '', 'logs', 'latest.log');
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size <= 0) return '';
    const start = Math.max(0, stat.size - maxBytes);
    const length = stat.size - start;
    const fd = fs.openSync(file, 'r');
    try {
      const buffer = Buffer.alloc(length);
      fs.readSync(fd, buffer, 0, length, start);
      return buffer.toString('utf-8');
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return '';
  }
}

/** Windows tasklist / POSIX ps ile süreç çalışma kümesini MB cinsinden döndürür. */
function sampleProcessMemoryMb(pid) {
  return new Promise((resolve) => {
    if (!pid) return resolve(null);
    const isWin = process.platform === 'win32';
    const file = isWin ? 'tasklist' : 'ps';
    const args = isWin
      ? ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH']
      : ['-o', 'rss=', '-p', String(pid)];
    try {
      execFile(file, args, { windowsHide: true, timeout: 4000 }, (err, stdout) => {
        if (err) return resolve(null);
        const text = String(stdout || '').trim();
        if (!text) return resolve(null);
        if (isWin) {
          const line = text.split(/\r?\n/).find((row) => row.includes(`"${pid}"`));
          if (!line) return resolve(null);
          const cols = line.match(/"([^"]*)"/g) || [];
          const raw = cols.length >= 5 ? cols[4] : cols[cols.length - 1];
          const digits = String(raw || '').replace(/[^\d]/g, '');
          const kb = Number(digits);
          return resolve(Number.isFinite(kb) && kb > 0 ? kb / 1024 : null);
        }
        const rss = Number(text.split(/\s+/)[0]);
        resolve(Number.isFinite(rss) && rss > 0 ? rss / 1024 : null);
      });
    } catch {
      resolve(null);
    }
  });
}

class SessionTracker {
  constructor(options = {}) {
    this.gameDir = options.gameDir || '';
    this.userData = options.userData || '';
    this.sampler = typeof options.sampler === 'function' ? options.sampler : sampleProcessMemoryMb;
    this.intervalMs = Number.isFinite(options.intervalMs) ? options.intervalMs : SAMPLE_INTERVAL_MS;
    this.now = typeof options.now === 'function' ? options.now : () => Date.now();
    this.listShots = typeof options.listShots === 'function' ? options.listShots : tools.listScreenshots;
    this.startedAt = null;
    this.pid = null;
    this.meta = {};
    this.samples = [];
    this.baseline = new Map();
    this.timer = null;
    this.sampling = false;
    this.finished = false;
  }

  start({ pid, version = '', modLoader = 'vanilla', username = '' } = {}) {
    this.startedAt = this.now();
    this.pid = pid;
    this.meta = { version, modLoader, username };
    this.samples = [];
    this.finished = false;
    this.sampling = false;
    this.baseline = new Map();
    try {
      for (const shot of this.listShots(this.gameDir)) {
        this.baseline.set(shot.name, `${shot.modifiedAt || ''}:${shot.size || ''}`);
      }
    } catch { /* ekran görüntüsü klasörü henüz yok */ }
    this._sample();
    this.timer = setInterval(() => this._sample(), this.intervalMs);
    if (this.timer && typeof this.timer.unref === 'function') this.timer.unref();
    return this;
  }

  async _sample() {
    if (this.sampling || this.finished || !this.pid) return;
    this.sampling = true;
    try {
      const mb = await this.sampler(this.pid);
      if (Number.isFinite(mb) && mb > 0 && !this.finished) {
        this.samples.push(mb);
      }
    } catch { /* örnekleme hatası oturumu bozmaz */ } finally {
      this.sampling = false;
    }
  }

  async finish({ exitCode = 0 } = {}) {
    if (this.startedAt === null) return null;
    this.finished = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this._sample();

    const endedAt = this.now();
    const durationMs = Math.max(0, endedAt - this.startedAt);
    const samples = this.samples.slice();
    const avg = samples.length ? samples.reduce((sum, n) => sum + n, 0) / samples.length : null;
    const peak = samples.length ? Math.max(...samples) : null;

    let newScreenshots = 0;
    try {
      for (const shot of this.listShots(this.gameDir)) {
        const signature = `${shot.modifiedAt || ''}:${shot.size || ''}`;
        if (!this.baseline.has(shot.name) || this.baseline.get(shot.name) !== signature) newScreenshots += 1;
      }
    } catch { /* yok say */ }

    const issues = countLogIssues(readLatestLogTail(this.gameDir));
    const report = {
      id: crypto.randomUUID ? crypto.randomUUID() : `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      startedAt: new Date(this.startedAt).toISOString(),
      endedAt: new Date(endedAt).toISOString(),
      durationMs,
      peakRamMb: peak !== null ? Math.round(peak) : null,
      avgRamMb: avg !== null ? Math.round(avg) : null,
      samples: samples.length,
      newScreenshots,
      errors: issues.errors,
      warnings: issues.warnings,
      exitCode: typeof exitCode === 'number' ? exitCode : 0,
      version: this.meta.version || '',
      modLoader: this.meta.modLoader || 'vanilla',
      username: this.meta.username || '',
      gameDir: this.gameDir || '',
    };
    if (this.userData) appendSession(this.userData, report);
    this.startedAt = null;
    this.pid = null;
    return report;
  }

  cancel() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.finished = true;
    this.startedAt = null;
    this.pid = null;
  }
}

function createTracker(options) {
  return new SessionTracker(options);
}

module.exports = {
  SessionTracker,
  createTracker,
  sampleProcessMemoryMb,
  countLogIssues,
  readLatestLogTail,
  readSessions,
  listSessions,
  appendSession,
  sessionsPath,
  SAMPLE_INTERVAL_MS,
};
