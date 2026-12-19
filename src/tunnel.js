/**
 * EZ LAUNCHER — Gömülü P2P tünel için ana süreç TCP köprüsü.
 *
 * WebRTC veri kanalı renderer'da çalışır. Bu köprü iki ucu da yerel TCP
 * soketleriyle konuşturur:
 *  - Paylaşan (host): her uzak bağlantı için 127.0.0.1:<LAN portu>'na bağlanır.
 *  - Katılan (join): 127.0.0.1 üzerinde geçici bir port açar; Minecraft bu
 *    yerel sunucuya bağlanır, veriler WebRTC üzerinden paylaşanın LAN portuna
 *    aktarılır. Böylece harici tünel programı veya port yönlendirme gerekmez.
 * Veriler IPC üzerinden base64 metin olarak taşınır (ikili güvenli).
 */
const net = require('net');

const MAX_CHUNK_BYTES = 256 * 1024;
const MAX_BASE64_CHARS = Math.ceil((MAX_CHUNK_BYTES * 4) / 3) + 16;
const LOOPBACK = '127.0.0.1';

function validKey(id) {
  return (typeof id === 'string' && id.length > 0 && id.length <= 96) ||
    (Number.isInteger(id) && id >= 0);
}

function decodeBase64(data) {
  if (typeof data !== 'string' || !data || data.length > MAX_BASE64_CHARS) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  const buffer = Buffer.from(data, 'base64');
  if (!buffer.length || buffer.length > MAX_CHUNK_BYTES) return null;
  return buffer;
}

class TunnelBridge {
  constructor() {
    this.hostConnections = new Map();
    this.joinSockets = new Map();
    this.joinServer = null;
    this.joinSender = null;
    this.nextJoinId = 1;
  }

  _send(sender, channel, payload) {
    if (sender && !sender.isDestroyed()) {
      try { sender.send(channel, payload); } catch { /* pencere kapandı */ }
    }
  }

  // ---------- Paylaşan taraf (host) ----------
  hostConnect(sender, { id, port } = {}) {
    if (!validKey(id)) return { ok: false, error: 'invalidId' };
    const targetPort = parseInt(port, 10);
    if (!Number.isInteger(targetPort) || targetPort < 1 || targetPort > 65535) {
      return { ok: false, error: 'invalidPort' };
    }
    if (this.hostConnections.has(id)) this.hostClose(id);

    const socket = net.connect({ host: LOOPBACK, port: targetPort });
    const entry = { id, socket, sender, connected: false, closed: false };
    this.hostConnections.set(id, entry);
    socket.setNoDelay(true);

    socket.on('connect', () => {
      entry.connected = true;
      try { socket.setTimeout(0); } catch { /* yok say */ }
      this._send(sender, 'tunnel:host-connected', { id });
    });
    socket.on('data', (chunk) => {
      if (entry.closed) return;
      this._send(sender, 'tunnel:host-data', { id, data: chunk.toString('base64') });
    });
    const finish = (err) => {
      if (entry.closed) return;
      entry.closed = true;
      this.hostConnections.delete(id);
      if (err && !entry.connected) {
        this._send(sender, 'tunnel:host-error', { id, error: (err && err.code) || 'connectFailed' });
      } else {
        this._send(sender, 'tunnel:host-closed', { id, ...(err ? { error: (err && err.code) || 'closed' } : {}) });
      }
    };
    socket.on('error', finish);
    socket.on('close', () => finish(null));
    socket.setTimeout(12000, () => {
      if (!entry.connected) {
        const err = new Error('connectTimeout');
        err.code = 'ETIMEDOUT';
        socket.destroy(err);
      }
    });
    return { ok: true };
  }

  hostSend({ id, data } = {}) {
    const entry = this.hostConnections.get(id);
    if (!entry || entry.closed) return { ok: false, error: 'notFound' };
    const buffer = decodeBase64(data);
    if (!buffer) return { ok: false, error: 'invalidData' };
    if (!entry.socket.destroyed) entry.socket.write(buffer);
    return { ok: true };
  }

  hostClose(id) {
    const entry = this.hostConnections.get(id);
    if (!entry) return { ok: true };
    entry.closed = true;
    this.hostConnections.delete(id);
    try { entry.socket.destroy(); } catch { /* yok say */ }
    return { ok: true };
  }

  closeHostConnectionsFor(peerId) {
    const prefix = `${peerId}:`;
    for (const key of Array.from(this.hostConnections.keys())) {
      if (String(key).startsWith(prefix)) this.hostClose(key);
    }
  }

  // ---------- Katılan taraf (join proxy) ----------
  joinStart(sender) {
    this.joinStop();
    return new Promise((resolve) => {
      let settled = false;
      const server = net.createServer((socket) => {
        const id = this.nextJoinId;
        this.nextJoinId = this.nextJoinId >= 0x7fffffff ? 1 : this.nextJoinId + 1;
        const entry = { id, socket, closed: false };
        this.joinSockets.set(id, entry);
        socket.setNoDelay(true);
        this._send(sender, 'tunnel:join-accept', { id });
        socket.on('data', (chunk) => {
          if (entry.closed) return;
          this._send(sender, 'tunnel:join-data', { id, data: chunk.toString('base64') });
        });
        const finish = () => {
          if (entry.closed) return;
          entry.closed = true;
          this.joinSockets.delete(id);
          this._send(sender, 'tunnel:join-closed', { id });
        };
        socket.on('close', finish);
        socket.on('error', finish);
      });
      server.once('error', (err) => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: (err && err.message) || 'proxyFailed' });
      });
      server.listen(0, LOOPBACK, () => {
        if (settled) return;
        settled = true;
        this.joinServer = server;
        this.joinSender = sender;
        const address = server.address();
        resolve({ ok: true, port: address.port });
      });
    });
  }

  joinSend({ id, data } = {}) {
    if (!Number.isInteger(id)) return { ok: false, error: 'invalidId' };
    const entry = this.joinSockets.get(id);
    if (!entry || entry.closed) return { ok: false, error: 'notFound' };
    const buffer = decodeBase64(data);
    if (!buffer) return { ok: false, error: 'invalidData' };
    if (!entry.socket.destroyed) entry.socket.write(buffer);
    return { ok: true };
  }

  joinClose(id) {
    const entry = this.joinSockets.get(id);
    if (!entry) return { ok: true };
    entry.closed = true;
    this.joinSockets.delete(id);
    try { entry.socket.destroy(); } catch { /* yok say */ }
    return { ok: true };
  }

  joinStop() {
    for (const entry of this.joinSockets.values()) {
      entry.closed = true;
      try { entry.socket.destroy(); } catch { /* yok say */ }
    }
    this.joinSockets.clear();
    if (this.joinServer) {
      try { this.joinServer.close(); } catch { /* yok say */ }
      this.joinServer = null;
    }
    this.joinSender = null;
    return { ok: true };
  }

  getStatus() {
    return {
      hostConnections: this.hostConnections.size,
      joinSockets: this.joinSockets.size,
    };
  }

  stopAll() {
    for (const key of Array.from(this.hostConnections.keys())) this.hostClose(key);
    this.joinStop();
  }
}

module.exports = { TunnelBridge, MAX_CHUNK_BYTES };
