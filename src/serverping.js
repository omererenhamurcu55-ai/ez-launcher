const net = require('net');

function varInt(value) {
  const bytes = [];
  let n = value;
  do {
    let byte = n & 0x7f;
    n >>>= 7;
    if (n) byte |= 0x80;
    bytes.push(byte);
  } while (n);
  return Buffer.from(bytes);
}

function readVarInt(buffer, offset) {
  let value = 0;
  let shift = 0;
  for (let i = 0; i < 5; i++) {
    if (offset + i >= buffer.length) return null;
    const byte = buffer[offset + i];
    value += (byte & 0x7f) * 2 ** shift;
    if (!(byte & 0x80)) return { value, next: offset + i + 1 };
    shift += 7;
  }
  return null;
}

function readString(buffer, offset) {
  const length = readVarInt(buffer, offset);
  if (!length || length.next + length.value > buffer.length) return null;
  return {
    value: buffer.toString('utf8', length.next, length.next + length.value),
    next: length.next + length.value,
  };
}

function plainText(value) {
  if (value == null) return '';
  if (typeof value === 'object') {
    return [value.text || '', ...(Array.isArray(value.extra) ? value.extra.map(plainText) : [])].join('');
  }
  return String(value);
}

function cleanMotd(value) {
  return plainText(value)
    .replace(/§./g, '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 180);
}

function parseResponse(buffer) {
  const length = readVarInt(buffer, 0);
  if (!length || length.next + length.value > buffer.length) return null;
  const packet = readVarInt(buffer, length.next);
  if (!packet || packet.value !== 0) return null;
  const json = readString(buffer, packet.next);
  if (!json) return null;
  const data = JSON.parse(json.value);
  return {
    online: true,
    version: String(data.version?.name || '').slice(0, 80),
    protocol: Number(data.version?.protocol) || 0,
    players: {
      online: Math.max(0, Number(data.players?.online) || 0),
      max: Math.max(0, Number(data.players?.max) || 0),
    },
    motd: cleanMotd(data.description),
  };
}

function ping({ host, port = 25565, timeout = 3500, protocol = 765 }) {
  return new Promise((resolve) => {
    const target = String(host || '').trim();
    const address = String(target).slice(0, 255);
    const service = Math.max(1, Math.min(65535, Number(port) || 25565));
    if (!/^[a-z0-9.\-_]+$/i.test(address)) {
      return resolve({ online: false, error: 'invalidHost' });
    }
    const started = Date.now();
    const socket = net.createConnection({ host: address, port: service });
    let buffer = Buffer.alloc(0);
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve({ ...result, pingMs: Date.now() - started });
    };
    socket.setTimeout(timeout);
    socket.on('error', (err) => finish({ online: false, error: err.code || 'network' }));
    socket.on('timeout', () => finish({ online: false, error: 'timeout' }));
    socket.on('connect', () => {
      const hostPart = Buffer.from(address, 'utf8');
      const handshake = Buffer.concat([
        varInt(0), varInt(protocol), varInt(hostPart.length), hostPart,
        Buffer.from([service >> 8, service & 0xff]), varInt(1),
      ]);
      const request = Buffer.concat([varInt(1), varInt(0)]);
      socket.write(Buffer.concat([varInt(handshake.length), handshake, request]));
    });
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (buffer.length > 262144) return finish({ online: false, error: 'responseTooLarge' });
      try {
        const parsed = parseResponse(buffer);
        if (parsed) finish(parsed);
      } catch { /* Wait for the remaining fragments. */ }
    });
  });
}

async function pingAll(servers, { timeout = 3500, concurrency = 4 } = {}) {
  const list = (Array.isArray(servers) ? servers : [])
    .filter((s) => s && s.host)
    .slice(0, 50);
  const results = {};
  let index = 0;
  async function worker() {
    while (index < list.length) {
      const server = list[index++];
      results[server.id] = await ping({ host: server.host, port: server.port, timeout });
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, worker));
  return results;
}

module.exports = { ping, pingAll };
