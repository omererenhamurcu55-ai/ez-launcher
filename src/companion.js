/**
 * EZ LAUNCHER — İkinci Ekran (Companion) hub'ı.
 *
 * Varsayılan olarak 0.0.0.0 üzerinde dinleyen yerel/LAN WebSocket sunucusu açar.
 * Companion mod bu adrese JSON telemetri gönderir (oyuncu koordinatı, can/açlık,
 * ölüm sayacı, TPS/FPS, aktif dünya). Gelen veriler doğrulanıp normalize edilir,
 * son değerler tutulur ve renderer'a iletilir. Notlar ve 6 haneli eşleştirme PIN'i
 * aynı klasördeki companion.json dosyasında saklanır.
 *
 * Mobil uygulama (EZ LAUNCHER Mobil) aynı Wi-Fi'deki bu sunucuya bağlanır:
 *   {t:'auth', pin}  → {t:'auth', ok:true, snapshot:{...}}
 *   {t:'get'}        → snapshot (durum, oyun, notlar, oturumlar, paylaşım)
 *   {t:'notes:save', notes} → notları kaydet ve yayınla
 *   {t:'sessions:get'} → oturum raporları
 * Telemetri gönderen Companion modları geriye dönük uyumluluk için PIN'siz
 * kabul edilmeye devam eder; veri okuma/yazma için PIN gerekir.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const DEFAULT_PORT = 26780;
const PORT_TRIES = 10;
const MAX_MESSAGE_BYTES = 64 * 1024;
const MAX_NOTES = 100;
const NOTE_MAX = 500;
const TEXT_MAX = 80;
const AUTH_TRIES = 3;
const SESSIONS_LIMIT = 10;

function generatePin() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

function cleanPin(value) {
  const pin = String(value === null || value === undefined ? '' : value).trim();
  return /^\d{6}$/.test(pin) ? pin : null;
}

/** Bu makinenin LAN IPv4 adreslerinden ws:// adresleri üretir. */
function lanAddresses(port) {
  if (!port) return [];
  let ifaces = {};
  try { ifaces = os.networkInterfaces() || {}; } catch { return []; }
  const ips = [];
  for (const list of Object.values(ifaces)) {
    for (const item of list || []) {
      if (!item || item.internal) continue;
      const family = typeof item.family === 'string' ? item.family : (item.family === 4 ? 'IPv4' : '');
      if (family !== 'IPv4' && family !== '4') continue;
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(item.address)) continue;
      if (item.address.startsWith('169.254.')) continue;
      if (!ips.includes(item.address)) ips.push(item.address);
    }
  }
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  ips.sort((a, b) => rank(a) - rank(b));
  return ips.map((ip) => `ws://${ip}:${port}`);
}

function sanitizeShare(input) {
  const raw = input && typeof input === 'object' ? input : {};
  const code = typeof raw.code === 'string' && /^[A-Z2-9]{6}$/.test(raw.code) ? raw.code : '';
  const active = !!raw.active && !!code;
  const world = cleanText(raw.world, 64) || '';
  const port = Number.isInteger(raw.port) && raw.port > 0 && raw.port < 65536 ? raw.port : 0;
  const peers = Number.isFinite(Number(raw.peers)) ? Math.max(0, Math.min(8, Math.round(Number(raw.peers)))) : 0;
  return { active, code, world, port, peers, updatedAt: new Date().toISOString() };
}

function cleanText(value, max = TEXT_MAX) {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'object') return undefined;
  const text = String(value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return undefined;
  return text.slice(0, max);
}

function num(value, min, max) {
  if (value === null || value === undefined || value === '') return undefined;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(min, Math.min(max, n));
}

function firstDefined(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

/**
 * Companion modundan gelen ham JSON'u (iç içe veya düz alanlar) kısmi bir
 * güncellemeye çevirir. Geçersiz/eksik alanlar sessizce atlanır.
 */
function normalizeMessage(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.type === 'ping' || raw.type === 'pong' || raw.type === 'hello') return { control: raw.type };
  const updates = {};

  const playerObj = raw.player && typeof raw.player === 'object' ? raw.player : {};
  const worldObj = raw.world && typeof raw.world === 'object' ? raw.world : {};
  const serverObj = raw.server && typeof raw.server === 'object' ? raw.server : {};
  const perfObj = raw.performance && typeof raw.performance === 'object' ? raw.performance : {};
  const posObj = raw.pos && typeof raw.pos === 'object' ? raw.pos : (raw.position && typeof raw.position === 'object' ? raw.position : {});

  const name = cleanText(firstDefined(
    playerObj.name, playerObj.username, typeof raw.player === 'string' ? raw.player : undefined,
    raw.username, raw.playerName
  ));
  const x = num(firstDefined(raw.x, playerObj.x, posObj.x), -30000000, 30000000);
  const y = num(firstDefined(raw.y, playerObj.y, posObj.y), -4096, 4096);
  const z = num(firstDefined(raw.z, playerObj.z, posObj.z), -30000000, 30000000);
  const dimension = cleanText(firstDefined(raw.dimension, playerObj.dimension, raw.dim, raw.worldKey), 48);
  const health = num(firstDefined(raw.health, playerObj.health, raw.hp), 0, 1000000);
  const maxHealth = num(firstDefined(raw.maxHealth, playerObj.maxHealth, raw.maxHp), 1, 1000000);
  const food = num(firstDefined(raw.food, raw.hunger, playerObj.food, playerObj.hunger), 0, 1000);
  const deaths = num(firstDefined(raw.deaths, raw.deathCount, playerObj.deaths, playerObj.deathCount), 0, 1000000);
  const player = {};
  if (name !== undefined) player.name = name;
  if (x !== undefined) player.x = Math.round(x * 100) / 100;
  if (y !== undefined) player.y = Math.round(y * 100) / 100;
  if (z !== undefined) player.z = Math.round(z * 100) / 100;
  if (dimension !== undefined) player.dimension = dimension;
  if (health !== undefined) player.health = Math.round(health * 100) / 100;
  if (maxHealth !== undefined) player.maxHealth = Math.round(maxHealth * 100) / 100;
  if (food !== undefined) player.food = Math.round(food * 100) / 100;
  if (deaths !== undefined) player.deaths = Math.round(deaths);
  if (Object.keys(player).length) updates.player = player;

  const world = {};
  const worldName = cleanText(firstDefined(
    worldObj.name, typeof raw.world === 'string' ? raw.world : undefined,
    raw.worldName, raw.levelName, worldObj.levelName
  ), 64);
  const day = num(firstDefined(worldObj.day, raw.day, raw.dayCount), 0, 1000000);
  const time = num(firstDefined(worldObj.time, raw.time, raw.timeOfDay), 0, 1000000);
  if (worldName !== undefined) world.name = worldName;
  if (day !== undefined) world.day = Math.round(day * 100) / 100;
  if (time !== undefined) world.time = Math.round(time);
  if (Object.keys(world).length) updates.world = world;

  const server = {};
  const tps = num(firstDefined(serverObj.tps, raw.tps, perfObj.tps), 0, 1000);
  const fps = num(firstDefined(serverObj.fps, raw.fps, perfObj.fps), 0, 100000);
  const players = num(firstDefined(serverObj.players, raw.players, raw.playerCount, perfObj.players), 0, 1000000);
  if (tps !== undefined) server.tps = Math.round(tps * 100) / 100;
  if (fps !== undefined) server.fps = Math.round(fps * 10) / 10;
  if (players !== undefined) server.players = Math.round(players);
  if (Object.keys(server).length) updates.server = server;

  if (!Object.keys(updates).length) return null;
  return { updates };
}

function emptyState() {
  return {
    player: { name: null, x: null, y: null, z: null, dimension: null, health: null, maxHealth: null, food: null, deaths: null },
    world: { name: null, day: null, time: null },
    server: { tps: null, fps: null, players: null },
    receivedAt: null,
    messageCount: 0,
  };
}

function sanitizeNotes(input) {
  const list = Array.isArray(input) ? input : [];
  const seen = new Set();
  const notes = [];
  for (const item of list) {
    if (notes.length >= MAX_NOTES) break;
    if (!item || typeof item !== 'object') continue;
    const text = cleanText(item.text, NOTE_MAX);
    if (!text) continue;
    let id = typeof item.id === 'string' && /^[a-z0-9-]{4,48}$/i.test(item.id) ? item.id : null;
    if (!id || seen.has(id)) id = crypto.randomUUID ? crypto.randomUUID() : `n-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const created = item.createdAt && !Number.isNaN(Date.parse(item.createdAt)) ? new Date(item.createdAt).toISOString() : new Date().toISOString();
    notes.push({ id, text, done: !!item.done, createdAt: created });
  }
  return notes;
}

class CompanionHub {
  constructor(options = {}) {
    this.host = options.host || '0.0.0.0';
    this.basePort = Number.isInteger(options.basePort) ? options.basePort : DEFAULT_PORT;
    this.portTries = Number.isInteger(options.portTries) ? options.portTries : PORT_TRIES;
    this.notesPath = options.notesPath || (options.userData ? path.join(options.userData, 'companion.json') : null);
    this.onState = typeof options.onState === 'function' ? options.onState : () => {};
    this.onStatus = typeof options.onStatus === 'function' ? options.onStatus : () => {};
    this.onNotes = typeof options.onNotes === 'function' ? options.onNotes : () => {};
    this.getSessions = typeof options.getSessions === 'function' ? options.getSessions : () => [];
    this.wss = null;
    this.port = null;
    this.status = 'stopped';
    this.error = null;
    this.messageCount = 0;
    this.state = emptyState();
    this.share = sanitizeShare(null);
    this.pin = null;
    this.notes = [];
    this.clients = new Set();
    this.authed = new Set();
    this._loadData();
  }

  _loadData() {
    let parsed = null;
    try {
      if (this.notesPath && fs.existsSync(this.notesPath)) parsed = JSON.parse(fs.readFileSync(this.notesPath, 'utf-8'));
    } catch { parsed = null; }
    this.notes = sanitizeNotes(Array.isArray(parsed) ? parsed : parsed && parsed.notes);
    this.pin = cleanPin(parsed && parsed.pin);
    if (!this.pin) {
      this.pin = generatePin();
      this._saveData();
    }
  }

  _saveData() {
    if (!this.notesPath) return;
    try {
      fs.mkdirSync(path.dirname(this.notesPath), { recursive: true });
      fs.writeFileSync(this.notesPath, JSON.stringify({ notes: this.notes, pin: this.pin }, null, 2), 'utf-8');
    } catch { /* disk hatası renderer'ı kilitlemesin */ }
  }

  getNotes() {
    return { ok: true, notes: this.notes.map((note) => ({ ...note })) };
  }

  saveNotes(input) {
    try {
      this.notes = sanitizeNotes(input);
      this._saveData();
      try { this.onNotes(this.getNotes().notes); } catch { /* yok say */ }
      return { ok: true, notes: this.notes.map((note) => ({ ...note })) };
    } catch (err) {
      return { ok: false, error: err.message || 'notesSaveFailed', notes: this.notes.map((note) => ({ ...note })) };
    }
  }

  setShare(input) {
    this.share = sanitizeShare(input);
    this._broadcast({ t: 'share', share: this.share });
    return this.share;
  }

  _getSessions() {
    try {
      const list = this.getSessions();
      return Array.isArray(list) ? list.slice(0, SESSIONS_LIMIT) : [];
    } catch { return []; }
  }

  getState() {
    return {
      ...this.state,
      player: { ...this.state.player },
      world: { ...this.state.world },
      server: { ...this.state.server },
      connectionCount: this.clients.size,
      authedCount: this.authed.size,
      messageCount: this.messageCount,
    };
  }

  getStatus() {
    return {
      running: !!this.wss,
      status: this.status,
      host: this.host,
      port: this.port,
      url: this.port ? `ws://127.0.0.1:${this.port}` : null,
      lanUrls: lanAddresses(this.port),
      pin: this.pin,
      clients: this.clients.size,
      authedClients: this.authed.size,
      messageCount: this.messageCount,
      lastUpdateAt: this.state.receivedAt,
      hasData: !!this.state.receivedAt,
      error: this.error,
    };
  }

  getSnapshot() {
    return {
      status: this.getStatus(),
      state: this.getState(),
      notes: this.notes.map((note) => ({ ...note })),
      sessions: this._getSessions(),
      share: { ...this.share },
    };
  }

  _send(socket, payload) {
    try {
      if (socket.readyState === 1) socket.send(JSON.stringify(payload));
    } catch { /* kapanmış olabilir */ }
  }

  _broadcast(payload, { authedOnly = true } = {}) {
    const targets = authedOnly ? this.authed : this.clients;
    for (const socket of targets) this._send(socket, payload);
  }

  _emitStatus() {
    try { this.onStatus(this.getStatus()); } catch { /* renderer kapalı olabilir. */ }
  }

  _emitState() {
    try { this.onState(this.getState()); } catch { /* renderer kapalı olabilir. */ }
  }

  _listen(port) {
    return new Promise((resolve, reject) => {
      const wss = new WebSocketServer({
        host: this.host,
        port,
        maxPayload: MAX_MESSAGE_BYTES,
        perMessageDeflate: false,
      });
      const onError = (err) => {
        wss.removeListener('listening', onListening);
        try { wss.close(); } catch { /* yok say */ }
        reject(err);
      };
      const onListening = () => {
        wss.removeListener('error', onError);
        this.wss = wss;
        this.port = port;
        this.status = 'listening';
        this.error = null;
        wss.on('error', (err) => {
          this.error = err && err.message ? err.message : String(err);
          this.status = 'error';
          this._emitStatus();
        });
        wss.on('connection', (socket) => this._onConnection(socket));
        resolve(port);
      };
      wss.once('error', onError);
      wss.once('listening', onListening);
    });
  }

  async start() {
    if (this.wss) return this.getStatus();
    let lastError = null;
    for (let i = 0; i < this.portTries; i += 1) {
      const port = this.basePort + i;
      try {
        await this._listen(port);
        this._emitStatus();
        return this.getStatus();
      } catch (err) {
        lastError = err;
        if (err && err.code !== 'EADDRINUSE') break;
      }
    }
    this.status = 'error';
    this.error = lastError && lastError.message ? lastError.message : 'Port açılamadı.';
    this._emitStatus();
    return this.getStatus();
  }

  _onConnection(socket) {
    this.clients.add(socket);
    this.status = this.port ? 'listening' : this.status;
    this._emitStatus();
    this._send(socket, { t: 'hello', app: 'EZ LAUNCHER', needAuth: true });

    let authed = false;
    let authFails = 0;
    let alive = true;
    const pingTimer = setInterval(() => {
      if (!alive) return;
      alive = false;
      try { socket.ping(); } catch { /* yok say */ }
    }, 30000);
    socket.on('pong', () => { alive = true; });

    socket.on('message', (data, isBinary) => {
      if (isBinary) return;
      let msg;
      try { msg = JSON.parse(String(data)); } catch { return; }
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return;

      if (msg.t === 'ping' || msg.type === 'ping') {
        this._send(socket, { type: 'pong', t: 'pong', receivedAt: new Date().toISOString() });
        return;
      }
      if (msg.t === 'auth') {
        const pin = cleanPin(msg.pin);
        const ok = !!pin && !!this.pin && pin.length === this.pin.length && crypto.timingSafeEqual(Buffer.from(pin), Buffer.from(this.pin));
        if (ok) {
          authed = true;
          this.authed.add(socket);
          this._send(socket, { t: 'auth', ok: true, snapshot: this.getSnapshot() });
          this._emitStatus();
        } else {
          authFails += 1;
          this._send(socket, { t: 'auth', ok: false, error: 'bad-pin', attemptsLeft: Math.max(0, AUTH_TRIES - authFails) });
          if (authFails >= AUTH_TRIES) {
            try { socket.close(4003, 'auth-failed'); } catch { /* yok say */ }
          }
        }
        return;
      }
      if (msg.t === 'get' || msg.t === 'notes:save' || msg.t === 'sessions:get') {
        if (!authed) { this._send(socket, { t: 'error', error: 'auth-required' }); return; }
        if (msg.t === 'get') {
          this._send(socket, { t: 'snapshot', snapshot: this.getSnapshot() });
        } else if (msg.t === 'sessions:get') {
          this._send(socket, { t: 'sessions', sessions: this._getSessions() });
        } else {
          const res = this.saveNotes(msg.notes);
          if (res.ok) this._broadcast({ t: 'notes', notes: res.notes });
          else this._send(socket, { t: 'error', error: 'notes-save-failed' });
        }
        return;
      }

      // Companion mod telemetrisi (geriye dönük uyumluluk: PIN'siz kabul edilir)
      const normalized = normalizeMessage(msg);
      if (!normalized || !normalized.updates) return;
      const nowIso = new Date().toISOString();
      if (normalized.updates.player) Object.assign(this.state.player, normalized.updates.player);
      if (normalized.updates.world) Object.assign(this.state.world, normalized.updates.world);
      if (normalized.updates.server) Object.assign(this.state.server, normalized.updates.server);
      this.state.receivedAt = nowIso;
      this.messageCount += 1;
      this.state.messageCount = this.messageCount;
      this._emitState();
      this._emitStatus();
      this._broadcast({ t: 'state', state: this.getState() });
      this._send(socket, { type: 'ack', at: nowIso });
    });

    const cleanup = () => {
      clearInterval(pingTimer);
      this.authed.delete(socket);
      if (!this.clients.delete(socket)) return;
      this._emitStatus();
    };
    socket.on('close', cleanup);
    socket.on('error', cleanup);
  }

  stop() {
    for (const socket of this.clients) {
      try { socket.terminate(); } catch { /* yok say */ }
    }
    this.clients.clear();
    this.authed.clear();
    if (this.wss) {
      try { this.wss.close(); } catch { /* yok say */ }
    }
    this.wss = null;
    this.port = null;
    this.status = 'stopped';
    this._emitStatus();
  }
}

function createHub(options) {
  return new CompanionHub(options);
}

module.exports = {
  CompanionHub,
  createHub,
  normalizeMessage,
  sanitizeNotes,
  sanitizeShare,
  lanAddresses,
  generatePin,
  cleanPin,
  DEFAULT_PORT,
  MAX_MESSAGE_BYTES,
};
