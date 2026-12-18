import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const PORT = Number(process.env.PORT || 8787);
const STATE_FILE = path.resolve(process.cwd(), '.lan-hub-state.json');
const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/**
 * Loads persisted LAN hub state from disk on startup.
 */
function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        catalogOverlay: parsed.catalogOverlay ?? null,
      };
    }
  } catch {
    // Start fresh if state file is unreadable
  }
  return { orders: [], catalogOverlay: null };
}

const state = loadState();
const clients = new Set();

function persistState() {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state), 'utf8');
  } catch {
    // Best-effort local snapshot persistence
  }
}

function mergeOrderRecord(local, incoming) {
  if (!local) return incoming;
  const primary = incoming.updatedAt >= local.updatedAt ? incoming : local;
  const secondary = primary === incoming ? local : incoming;
  if (primary.status === 'OPEN' && secondary.status === 'PAID') {
    return {
      ...primary,
      status: 'PAID',
      paidCents: Math.max(primary.paidCents || 0, secondary.paidCents || 0),
      tipCents: Math.max(primary.tipCents || 0, secondary.tipCents || 0),
      closedAt: secondary.closedAt ?? primary.closedAt,
    };
  }
  return primary;
}

function applyEnvelopeToState(envelope) {
  let changed = false;
  const byId = new Map(state.orders.map((o) => [o.id, o]));

  if (envelope.order && envelope.order.id) {
    const merged = mergeOrderRecord(byId.get(envelope.order.id), envelope.order);
    byId.set(merged.id, merged);
    changed = true;
  }

  if (Array.isArray(envelope.orders)) {
    for (const incoming of envelope.orders) {
      if (!incoming || !incoming.id) continue;
      const merged = mergeOrderRecord(byId.get(incoming.id), incoming);
      byId.set(merged.id, merged);
      changed = true;
    }
  }

  if (changed) {
    state.orders = [...byId.values()].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  }

  if (
    envelope.catalogOverlay &&
    (!state.catalogOverlay ||
      envelope.catalogOverlay.updatedAt > state.catalogOverlay.updatedAt)
  ) {
    state.catalogOverlay = envelope.catalogOverlay;
    changed = true;
  }

  if (changed) {
    persistState();
  }
  return changed;
}

function buildSnapshotEnvelope() {
  return {
    protocol: 'COCINA_LAN_V1',
    type: 'SNAPSHOT',
    senderId: 'hub',
    deviceName: 'LAN Hub',
    sentAt: new Date().toISOString(),
    orders: state.orders,
    catalogOverlay: state.catalogOverlay,
  };
}

function encodeWsFrame(opcode, payloadBuffer) {
  const length = payloadBuffer.length;
  let header;
  if (length < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = length;
  } else if (length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(length), 2);
  }
  return Buffer.concat([header, payloadBuffer]);
}

function sendWsJson(socket, obj) {
  if (socket.destroyed || !socket.writable) return;
  const payload = Buffer.from(JSON.stringify(obj), 'utf8');
  socket.write(encodeWsFrame(0x1, payload));
}

function broadcastEnvelope(envelope, excludeSocket = null) {
  for (const sock of clients) {
    if (sock !== excludeSocket && !sock.destroyed) {
      sendWsJson(sock, envelope);
    }
  }
}

function getLanUrls() {
  const urls = [`ws://localhost:${PORT}`];
  const interfaces = os.networkInterfaces();
  for (const ifaceList of Object.values(interfaces)) {
    if (!ifaceList) continue;
    for (const info of ifaceList) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`ws://${info.address}:${PORT}`);
      }
    }
  }
  return urls;
}

function getPrivateLanPrefixes() {
  const prefixes = new Set();
  const interfaces = os.networkInterfaces();
  for (const ifaceList of Object.values(interfaces)) {
    if (!ifaceList) continue;
    for (const info of ifaceList) {
      if (info.family !== 'IPv4' || info.internal) continue;
      const parts = info.address.split('.');
      if (parts.length !== 4) continue;
      const first = Number(parts[0]);
      const second = Number(parts[1]);
      // Prioritize standard home/office LAN ranges (192.168.x.x and 10.x.x.x)
      if (first === 192 && second === 168) {
        prefixes.add(`${parts[0]}.${parts[1]}.${parts[2]}`);
      } else if (first === 10) {
        prefixes.add(`${parts[0]}.${parts[1]}.${parts[2]}`);
      }
    }
  }
  return [...prefixes].slice(0, 3);
}

function probeTcpPrinter(host, port, timeoutMs = 260) {
  return new Promise((resolve) => {
    const startMs = Date.now();
    let settled = false;
    const sock = net.createConnection({ host, port });
    sock.setTimeout(timeoutMs);

    const done = (found) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(
        found
          ? { address: host, port, latencyMs: Math.max(1, Date.now() - startMs) }
          : null
      );
    };

    sock.once('connect', () => done(true));
    sock.once('timeout', () => done(false));
    sock.once('error', () => done(false));
  });
}

async function discoverLanPrinters(port = 9100) {
  const prefixes = getPrivateLanPrefixes();
  const hosts = [];
  for (const prefix of prefixes) {
    for (let octet = 1; octet <= 254; octet += 1) {
      hosts.push(`${prefix}.${octet}`);
    }
  }

  const found = [];
  const concurrency = 48;
  let cursor = 0;

  async function worker() {
    while (cursor < hosts.length) {
      const idx = cursor;
      cursor += 1;
      const hit = await probeTcpPrinter(hosts[idx], port, 260);
      if (hit) {
        found.push(hit);
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, Math.max(1, hosts.length)) },
    () => worker()
  );
  await Promise.all(workers);

  found.sort((a, b) => a.address.localeCompare(b.address, undefined, { numeric: true }));
  return {
    ok: true,
    port,
    scannedSubnets: prefixes.map((p) => `${p}.0/24`),
    printers: found,
  };
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const reqUrl = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && reqUrl === '/health') {
    sendJson(res, 200, {
      ok: true,
      clients: clients.size,
      ordersCount: state.orders.length,
      lanUrls: getLanUrls(),
    });
    return;
  }

  if (req.method === 'GET' && reqUrl === '/sync/snapshot') {
    sendJson(res, 200, buildSnapshotEnvelope());
    return;
  }

  if (req.method === 'POST' && reqUrl === '/sync/push') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) {
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        const envelope = JSON.parse(body || '{}');
        if (envelope && envelope.protocol === 'COCINA_LAN_V1') {
          applyEnvelopeToState(envelope);
          broadcastEnvelope(envelope);
        }
        sendJson(res, 200, buildSnapshotEnvelope());
      } catch {
        sendJson(res, 400, { ok: false, error: 'Invalid JSON payload' });
      }
    });
    return;
  }

  if (req.method === 'GET' && reqUrl === '/print/discover') {
    const queryStr = (req.url || '').split('?')[1] || '';
    const params = new URLSearchParams(queryStr);
    const portParam = Number(params.get('port') || 9100);
    const port =
      Number.isInteger(portParam) && portParam >= 1 && portParam <= 65535
        ? portParam
        : 9100;
    void discoverLanPrinters(port)
      .then((result) => sendJson(res, 200, result))
      .catch((err) =>
        sendJson(res, 500, {
          ok: false,
          printers: [],
          scannedSubnets: [],
          error: err instanceof Error ? err.message : 'Error al escanear la red local.',
        })
      );
    return;
  }

  if (req.method === 'POST' && reqUrl === '/print/tcp') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2 * 1024 * 1024) {
        req.destroy();
      }
    });
    req.on('end', () => {
      let parsed;
      try {
        parsed = JSON.parse(body || '{}');
      } catch {
        sendJson(res, 400, { ok: false, error: 'Payload JSON inválido' });
        return;
      }

      const host = typeof parsed.host === 'string' ? parsed.host.trim() : '';
      const port = Number(parsed.port || 9100);
      const payloadBase64 =
        typeof parsed.payloadBase64 === 'string' ? parsed.payloadBase64 : '';
      const timeoutMs = Math.max(1000, Math.min(10000, Number(parsed.timeoutMs || 4000)));

      if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !payloadBase64) {
        sendJson(res, 400, {
          ok: false,
          error: 'Se requiere host, puerto válido y payloadBase64.',
        });
        return;
      }

      const rawBuffer = Buffer.from(payloadBase64, 'base64');
      let finished = false;
      const sock = net.createConnection({ host, port });
      sock.setTimeout(timeoutMs);

      const finish = (status, data) => {
        if (finished) return;
        finished = true;
        sock.destroy();
        sendJson(res, status, data);
      };

      sock.on('connect', () => {
        sock.write(rawBuffer, () => {
          sock.end();
          finish(200, { ok: true, bytesSent: rawBuffer.length });
        });
      });

      sock.on('timeout', () => {
        finish(502, {
          ok: false,
          error: `Tiempo agotado al conectar con impresora ${host}:${port}`,
        });
      });

      sock.on('error', (err) => {
        finish(502, {
          ok: false,
          error: `No se pudo imprimir en ${host}:${port} (${err.message})`,
        });
      });
    });
    return;
  }

  sendJson(res, 404, { ok: false, error: 'Not found' });
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }

  const accept = crypto
    .createHash('sha1')
    .update(key + WS_MAGIC_GUID)
    .digest('base64');

  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ].join('\r\n')
  );

  clients.add(socket);
  sendWsJson(socket, buildSnapshotEnvelope());

  let buffer = Buffer.alloc(0);

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);

    while (buffer.length >= 2) {
      const firstByte = buffer[0];
      const secondByte = buffer[1];
      const opcode = firstByte & 0x0f;
      const isMasked = (secondByte & 0x80) !== 0;
      let payloadLen = secondByte & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (buffer.length < 4) return;
        payloadLen = buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buffer.length < 10) return;
        payloadLen = Number(buffer.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = isMasked ? 4 : 0;
      const totalFrameLen = offset + maskLen + payloadLen;
      if (buffer.length < totalFrameLen) return;

      let payload = buffer.subarray(offset + maskLen, totalFrameLen);
      if (isMasked) {
        const mask = buffer.subarray(offset, offset + 4);
        const unmasked = Buffer.alloc(payloadLen);
        for (let i = 0; i < payloadLen; i += 1) {
          unmasked[i] = payload[i] ^ mask[i % 4];
        }
        payload = unmasked;
      }

      buffer = buffer.subarray(totalFrameLen);

      if (opcode === 0x8) {
        socket.end(encodeWsFrame(0x8, Buffer.alloc(0)));
        clients.delete(socket);
        return;
      }
      if (opcode === 0x9) {
        socket.write(encodeWsFrame(0xA, payload));
        continue;
      }
      if (opcode === 0x1 || opcode === 0x0) {
        try {
          const envelope = JSON.parse(payload.toString('utf8'));
          if (!envelope || envelope.protocol !== 'COCINA_LAN_V1') continue;
          if (envelope.type === 'PING') {
            sendWsJson(socket, {
              protocol: 'COCINA_LAN_V1',
              type: 'PONG',
              senderId: 'hub',
              deviceName: 'LAN Hub',
              sentAt: new Date().toISOString(),
            });
            continue;
          }
          if (envelope.type === 'REQUEST_SNAPSHOT') {
            sendWsJson(socket, buildSnapshotEnvelope());
            continue;
          }
          if (envelope.type === 'HELLO') {
            broadcastEnvelope(envelope, socket);
            continue;
          }
          if (
            envelope.type === 'UPSERT_ORDER' ||
            envelope.type === 'UPSERT_CATALOG' ||
            envelope.type === 'SNAPSHOT'
          ) {
            applyEnvelopeToState(envelope);
            broadcastEnvelope(envelope, socket);
          }
        } catch {
          // Ignore malformed WS frames
        }
      }
    }
  });

  const cleanup = () => {
    clients.delete(socket);
  };
  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n=== COCINA POS · Hub de Sincronización LAN ===`);
  console.log(`Puerto: ${PORT}`);
  for (const url of getLanUrls()) {
    console.log(`  WebSocket: ${url}`);
  }
  console.log(`Estado guardado en: ${STATE_FILE}\n`);
});
