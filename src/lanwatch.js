/**
 * EZ LAUNCHER — Minecraft "LAN'a Aç" port algılayıcı.
 *
 * Oyun çalışırken latest.log dosyasına eklenen "Started serving on <port>"
 * (veya "Local game hosted on port <port>") satırını izler. Oyun her
 * başladığında latest.log döndürüldüğü için izleyici dosya başına döner ve
 * yalnızca yeni içeriği okur.
 */
const fs = require('fs');

class LanWatcher {
  constructor(options = {}) {
    this.onDetected = typeof options.onDetected === 'function' ? options.onDetected : () => {};
    this.onReset = typeof options.onReset === 'function' ? options.onReset : () => {};
    this.intervalMs = Number.isFinite(options.intervalMs) ? options.intervalMs : 700;
    this.file = null;
    this.timer = null;
    this.active = false;
    this.offset = 0;
    this.port = null;
    this.detectedAt = null;
  }

  start(logFile) {
    this._clear();
    this.file = logFile || null;
    this.active = true;
    this.port = null;
    this.detectedAt = null;
    try {
      this.offset = fs.existsSync(logFile) ? fs.statSync(logFile).size : 0;
    } catch {
      this.offset = 0;
    }
    if (!this.file) return;
    this.timer = setInterval(() => this.poll(), this.intervalMs);
    if (this.timer && typeof this.timer.unref === 'function') this.timer.unref();
  }

  poll() {
    if (!this.active || !this.file) return null;
    let stat;
    try { stat = fs.statSync(this.file); } catch { return null; }
    if (!stat.isFile()) return null;
    if (stat.size < this.offset) this.offset = 0; // log döndürüldü / kırpıldı
    if (stat.size === this.offset) return null;
    const length = Math.min(stat.size - this.offset, 256 * 1024);
    let chunk = '';
    try {
      const fd = fs.openSync(this.file, 'r');
      try {
        const buffer = Buffer.alloc(length);
        fs.readSync(fd, buffer, 0, length, this.offset);
        chunk = buffer.toString('utf-8');
      } finally {
        fs.closeSync(fd);
      }
    } catch {
      return null;
    }
    this.offset += length;
    const pattern = /(?:Started serving on|Local game hosted on port)\s+(\d{1,5})/g;
    let match;
    let found = null;
    while ((match = pattern.exec(chunk)) !== null) {
      const port = parseInt(match[1], 10);
      if (Number.isFinite(port) && port > 0 && port <= 65535) found = port;
    }
    if (found !== null && found !== this.port) {
      this.port = found;
      this.detectedAt = new Date().toISOString();
      try { this.onDetected({ port: found, detectedAt: this.detectedAt }); } catch { /* yok say */ }
    }
    return found;
  }

  _clear() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  stop(emitReset = true) {
    const wasActive = this.active;
    this._clear();
    this.active = false;
    this.file = null;
    this.port = null;
    this.detectedAt = null;
    this.offset = 0;
    if (emitReset && wasActive) {
      try { this.onReset(); } catch { /* yok say */ }
    }
  }

  getStatus() {
    return {
      running: this.active,
      port: this.port,
      detectedAt: this.detectedAt,
    };
  }
}

module.exports = { LanWatcher };
