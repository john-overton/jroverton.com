/*
 * Fire for Effect — room relay for openglades.com/fireforeffect (zero dependencies).
 *
 * A WebSocket endpoint at /fireforeffect/ws. It knows nothing about the game: it keeps rooms,
 * each named by a random six-digit hex code, and passes messages between the people in one.
 *
 *   client -> { t: 'host' }                 <- { t: 'room', code, you, host: true, peers: [] }
 *   client -> { t: 'join', code }           <- { t: 'room', code, you, host: false, peers: [ids] }
 *                                           or { t: 'err', why }
 *   client -> { t: 'lock', on }             host only: stop (or allow) new people joining
 *   client -> { t: 'msg', d, to? }          others get { t: 'msg', from, d }  (to: one peer only)
 *   client -> { t: 'ping' }                 <- { t: 'pong' }
 *   others see { t: 'peer', id, on }        when someone joins or leaves
 *   everyone sees { t: 'closed' }           when the host leaves; the room is gone
 *
 * The same messages also travel over plain HTTP, for networks and gateways that will not pass a
 * WebSocket (all under /fireforeffect/net/):
 *   POST open            <- { sid }            start a session
 *   POST send?sid=       -> [ msg, ... ]       messages from the client, in order
 *   GET  poll?sid=       <- [ msg, ... ]       held open up to 20 s until there is something to say
 *   POST close?sid=                            leave now (otherwise a silent session is dropped after 45 s)
 *
 * The host is always peer 1. Nothing is stored; a room lives as long as its host's socket.
 *
 * Run:  node relay.mjs          (production; nginx proxies /fireforeffect/ws to 127.0.0.1:8790)
 *       node relay.mjs --dev    (also serves ../site, so http://localhost:8790/fireforeffect/ works)
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname } from 'node:path';

const DEV = process.argv.includes('--dev');
const PORT = +(process.env.PORT || 8790);
const WS_PATH = '/fireforeffect/ws';
const MAX_ROOMS = 300, MAX_PEERS = 8, MAX_MSG = 640 * 1024, MAX_CONNS_PER_IP = 40;
const NET_PATH = '/fireforeffect/net/', POLL_MS = 20 * 1000, HTTP_IDLE_MS = 45 * 1000;
const IDLE_MS = 90 * 1000, ROOM_MAX_MS = 6 * 60 * 60 * 1000;
const ORIGINS = ['https://openglades.com', 'https://www.openglades.com'];

const rooms = new Map();           // code -> { code, peers: Map(id -> conn), next, locked, born }
const perIp = new Map();

function send(c, obj) {
  if (c.dead) return;
  if (c.http) { c.q.push(obj); flush(c); } else writeFrame(c.sock, 1, Buffer.from(JSON.stringify(obj)));
}
function flush(c) {                                               // answer a waiting poll, if there is one
  if (!c.wait || !c.q.length) return;
  const res = c.wait; c.wait = null; clearTimeout(c.waitT);
  const body = JSON.stringify(c.q); c.q = [];
  res.writeHead(200, JSON_HEAD); res.end(body);
}
function hangUp(c) { if (c.http) { if (c.wait) flush(c); } else try { c.sock.end(); } catch { /* gone */ } }
const JSON_HEAD = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const sessions = new Map();        // sid -> conn, for the HTTP transport
function writeFrame(sock, op, body) {
  const n = body.length; let head;
  if (n < 126) head = Buffer.from([0x80 | op, n]);
  else if (n < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  try { sock.write(head); sock.write(body); } catch { /* the close handler tidies up */ }
}
function newCode() { for (;;) { const c = crypto.randomBytes(3).toString('hex').toUpperCase(); if (!rooms.has(c)) return c; } }

function leave(c) {
  if (c.dead) return;
  if (c.http) { sessions.delete(c.sid); if (c.wait) { const res = c.wait; c.wait = null; clearTimeout(c.waitT); res.writeHead(410, JSON_HEAD); res.end('[]'); } }
  c.dead = true;
  perIp.set(c.ip, Math.max(0, (perIp.get(c.ip) || 1) - 1));
  const r = c.room; if (!r) return; c.room = null;
  r.peers.delete(c.id);
  if (c.id === 1 || r.peers.size === 0) {                       // the host has gone: so has the room
    for (const p of r.peers.values()) { send(p, { t: 'closed' }); p.room = null; hangUp(p); }
    rooms.delete(r.code);
  } else for (const p of r.peers.values()) send(p, { t: 'peer', id: c.id, on: false });
}
function enter(c, r) { c.room = r; c.id = r.next++; r.peers.set(c.id, c); }

function onMessage(c, text) {
  let m; try { m = JSON.parse(text); } catch { return; }
  if (!m || typeof m.t !== 'string') return;
  if (m.t === 'ping') return send(c, { t: 'pong' });
  if (m.t === 'host') {
    if (c.room) return;
    if (rooms.size >= MAX_ROOMS) return send(c, { t: 'err', why: 'The server is full. Try again in a while.' });
    const r = { code: newCode(), peers: new Map(), next: 1, locked: false, born: Date.now() };
    rooms.set(r.code, r); enter(c, r);
    return send(c, { t: 'room', code: r.code, you: c.id, host: true, peers: [] });
  }
  if (m.t === 'join') {
    if (c.room) return;
    const code = String(m.code || '').toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 6), r = rooms.get(code);
    if (!r) return send(c, { t: 'err', why: 'No game with that code.' });
    if (r.locked) return send(c, { t: 'err', why: 'That game has already started.' });
    if (r.peers.size >= MAX_PEERS) return send(c, { t: 'err', why: 'That game is full.' });
    const peers = [...r.peers.keys()]; enter(c, r);
    send(c, { t: 'room', code: r.code, you: c.id, host: false, peers });
    for (const p of r.peers.values()) if (p !== c) send(p, { t: 'peer', id: c.id, on: true });
    return;
  }
  const r = c.room; if (!r) return;
  if (m.t === 'lock') { if (c.id === 1) r.locked = !!m.on; return; }
  if (m.t === 'msg') {
    const out = { t: 'msg', from: c.id, d: m.d };
    if (m.to !== undefined) { const p = r.peers.get(+m.to); if (p) send(p, out); }
    else for (const p of r.peers.values()) if (p !== c) send(p, out);
  }
}

// ---- just enough of RFC 6455: text frames in, text frames out, fragments reassembled ----
function onData(c, chunk) {
  c.last = Date.now();
  c.buf = c.buf.length ? Buffer.concat([c.buf, chunk]) : chunk;
  for (;;) {
    const b = c.buf; if (b.length < 2) return;
    const fin = b[0] & 0x80, op = b[0] & 0x0f, masked = b[1] & 0x80; let n = b[1] & 0x7f, off = 2;
    if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); off = 4; }
    else if (n === 127) { if (b.length < 10) return; const big = b.readBigUInt64BE(2); if (big > BigInt(MAX_MSG)) return c.sock.destroy(); n = Number(big); off = 10; }
    if (!masked || n > MAX_MSG) return c.sock.destroy();           // browsers always mask
    if (b.length < off + 4 + n) return;
    const mask = b.subarray(off, off + 4), body = Buffer.from(b.subarray(off + 4, off + 4 + n));
    for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
    c.buf = b.subarray(off + 4 + n);
    if (op === 8) { writeFrame(c.sock, 8, Buffer.alloc(0)); return c.sock.end(); }
    if (op === 9) { writeFrame(c.sock, 10, body); continue; }
    if (op === 10) continue;
    if (op === 2) return c.sock.destroy();                         // no binary
    if (op === 1 || op === 0) {
      c.parts.push(body); c.partLen += n;
      if (c.partLen > MAX_MSG) return c.sock.destroy();
      if (fin) { const text = Buffer.concat(c.parts).toString('utf8'); c.parts = []; c.partLen = 0; onMessage(c, text); }
    }
  }
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', 'site');
const server = http.createServer(async (req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path === '/fireforeffect/ws/health') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: true, rooms: rooms.size })); }
  if (path.startsWith(NET_PATH)) return netHttp(req, res, path.slice(NET_PATH.length));
  if (!DEV) { res.writeHead(404); return res.end(); }
  try {
    let p = normalize(decodeURIComponent(path)); if (p.endsWith('/')) p += 'index.html';
    const file = join(SITE, p); if (!file.startsWith(SITE)) throw new Error('outside');
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(data);
  } catch { res.writeHead(404); res.end('not found'); }
});

function clientIp(req, sock) { const f = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); return f || String(req.headers['x-real-ip'] || sock.remoteAddress || ''); }
function readBody(req) {
  return new Promise((ok, bad) => { const parts = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > MAX_MSG) { bad(new Error('too big')); req.destroy(); } else parts.push(d); }); req.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); req.on('error', bad); });
}
async function netHttp(req, res, op) {
  const origin = req.headers.origin || '';
  if (!DEV && origin && !ORIGINS.includes(origin)) { res.writeHead(403, JSON_HEAD); return res.end('{}'); }
  const sid = new URL(req.url, 'http://x').searchParams.get('sid') || '';
  if (op === 'open' && req.method === 'POST') {
    const ip = clientIp(req, req.socket);
    if ((perIp.get(ip) || 0) >= MAX_CONNS_PER_IP) { res.writeHead(429, JSON_HEAD); return res.end('{}'); }
    const c = { http: true, sid: crypto.randomBytes(16).toString('hex'), ip, q: [], wait: null, waitT: null, room: null, id: 0, dead: false, last: Date.now() };
    perIp.set(ip, (perIp.get(ip) || 0) + 1); sessions.set(c.sid, c);
    res.writeHead(200, JSON_HEAD); return res.end(JSON.stringify({ sid: c.sid }));
  }
  const c = sessions.get(sid);
  if (!c || c.dead) { res.writeHead(410, JSON_HEAD); return res.end('[]'); }
  c.last = Date.now();
  if (op === 'poll' && req.method === 'GET') {
    if (c.wait) { const old = c.wait; c.wait = null; clearTimeout(c.waitT); old.writeHead(200, JSON_HEAD); old.end('[]'); }
    c.wait = res; c.waitT = setTimeout(() => { if (c.wait === res) { c.wait = null; res.writeHead(200, JSON_HEAD); res.end('[]'); } }, POLL_MS);
    req.on('close', () => { if (c.wait === res) { c.wait = null; clearTimeout(c.waitT); } });
    return flush(c);
  }
  if (op === 'send' && req.method === 'POST') {
    let list; try { list = JSON.parse(await readBody(req)); } catch { res.writeHead(400, JSON_HEAD); return res.end('{}'); }
    if (Array.isArray(list)) for (const m of list.slice(0, 64)) { if (c.dead) break; onMessage(c, JSON.stringify(m)); }
    res.writeHead(200, JSON_HEAD); return res.end('{"ok":true}');
  }
  if (op === 'close') { leave(c); res.writeHead(200, JSON_HEAD); return res.end('{"ok":true}'); }
  res.writeHead(404, JSON_HEAD); res.end('{}');
}

server.on('upgrade', (req, sock) => {
  const path = (req.url || '').split('?')[0], key = req.headers['sec-websocket-key'], origin = req.headers.origin || '';
  const ip = clientIp(req, sock);
  const okOrigin = DEV || ORIGINS.includes(origin);
  if (path !== WS_PATH || !key || !okOrigin || (perIp.get(ip) || 0) >= MAX_CONNS_PER_IP) { sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  sock.setNoDelay(true);
  const c = { sock, ip, buf: Buffer.alloc(0), parts: [], partLen: 0, room: null, id: 0, dead: false, last: Date.now() };
  perIp.set(ip, (perIp.get(ip) || 0) + 1);
  conns.add(c);
  sock.on('data', (d) => onData(c, d));
  sock.on('close', () => { conns.delete(c); leave(c); });
  sock.on('error', () => { /* 'close' follows */ });
});
const conns = new Set();
setInterval(() => {                                                // drop silent sockets and rooms left open all day
  const now = Date.now();
  for (const c of conns) if (now - c.last > IDLE_MS) c.sock.destroy();
  for (const c of sessions.values()) if (now - c.last > HTTP_IDLE_MS) leave(c);
  for (const r of rooms.values()) if (now - r.born > ROOM_MAX_MS) { const h = r.peers.get(1); if (h) h.sock.destroy(); else rooms.delete(r.code); }
}, 15000).unref();

server.listen(PORT, '127.0.0.1', () => console.log('ffe-relay on 127.0.0.1:' + PORT + (DEV ? ' (dev: serving ../site)' : '')));
