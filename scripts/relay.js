// Relay between the game's raw UDP telemetry firehose and the app, which no
// longer opens a UDP socket itself. The real game broadcasts ~14 packet
// types at up to 60 Hz each; most of that (CarSetups, TyreSets, SessionHistory,
// MotionEx, etc.) the app never used, and even the types it does use don't
// need to be re-parsed faster than the UI publishes (~18 Hz) — but every
// single datagram still had to cross react-native-udp's base64 JS bridge,
// which pegged the tablet's CPU at 140%+ and froze the UI.
//
// This script runs on the same PC as the game (far more CPU headroom),
// listens for the full UDP firehose itself (cheap: plain `dgram`, no bridge),
// drops everything the app doesn't use, keeps only the newest packet per
// type (queuing Event packets instead, since more than one can matter), and
// forwards that small, fixed-rate batch to the app over a WebSocket — a
// transport React Native already handles efficiently with no extra native
// module. One run of this script serves every connected app (phone + tablet)
// at once.
//
// Usage: node scripts/relay.js
// Then in the game's telemetry settings, point "Dirección IP de UDP" at this
// PC's own LAN IP (not the tablet's), port 20777, format 2026 — and in the
// app's Ajustes, set "Relay" to this PC's LAN IP.
const dgram = require('node:dgram');
const { WebSocketServer } = require('ws');

const UDP_PORT = Number(process.env.UDP_PORT) || 20777;
const WS_PORT = Number(process.env.WS_PORT) || 20778;
const FLUSH_INTERVAL_MS = 1000 / 20;
// A batch is normally well under 1 KB; a few ticks' worth of slack absorbs
// a brief stall without letting a longer one turn into an unbounded backlog.
const MAX_BUFFERED_BYTES = 8192;
// The game stops sending some packet types (e.g. Session History) during
// loading/results screens between sessions, but keeps sending others (e.g.
// Session) with the new session's own identity. Without this, a type the
// game paused would sit in latestByType forever and keep getting resent
// every tick alongside the new session's fresh packets — the app would see
// old and new session data interleaved in the same batch and thrash between
// them (reconcileLapHistory kept re-"recovering" and re-discarding a
// finished session's laps for minutes, exactly the still-laggy report this
// was chasing). Dropping a type once it's gone quiet makes a stale entry
// disappear from the batch instead of lingering indefinitely.
const STALE_PACKET_MS = 3000;

// Keep in sync with src/telemetry/packets.ts's PacketId enum: only forward
// what the app actually reads.
const USED_PACKET_IDS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
const EVENT_PACKET_ID = 3;

const latestByType = new Map();
let pendingEvents = [];

const udp = dgram.createSocket('udp4');
udp.on('message', (buf) => {
  if (buf.length < 7) return;
  const packetId = buf[6];
  if (!USED_PACKET_IDS.has(packetId)) return;
  if (packetId === EVENT_PACKET_ID) {
    pendingEvents.push(buf);
  } else {
    latestByType.set(packetId, { buf, receivedAt: Date.now() });
  }
});
udp.on('error', (err) => console.error('UDP error:', err.message));
udp.bind(UDP_PORT, () => console.log(`Listening for game telemetry on UDP ${UDP_PORT}...`));

const wss = new WebSocketServer({ port: WS_PORT });
wss.on('listening', () => console.log(`Serving the app on ws://<this PC's LAN IP>:${WS_PORT}`));
wss.on('connection', (socket, req) => {
  console.log(`App connected from ${req.socket.remoteAddress}`);
  socket.on('close', () => console.log(`App disconnected from ${req.socket.remoteAddress}`));
});
wss.on('error', (err) => console.error('WebSocket error:', err.message));

setInterval(() => {
  const now = Date.now();
  const buffers = [];
  for (const [packetId, entry] of latestByType) {
    if (now - entry.receivedAt > STALE_PACKET_MS) {
      latestByType.delete(packetId);
      continue;
    }
    buffers.push(entry.buf);
  }
  buffers.push(...pendingEvents);
  pendingEvents = [];
  if (buffers.length === 0 || wss.clients.size === 0) return;

  let totalSize = 0;
  for (const buf of buffers) totalSize += 4 + buf.length;
  const batch = Buffer.alloc(totalSize);
  let offset = 0;
  for (const buf of buffers) {
    batch.writeUInt32LE(buf.length, offset);
    offset += 4;
    buf.copy(batch, offset);
    offset += buf.length;
  }

  for (const client of wss.clients) {
    if (client.readyState !== client.OPEN) continue;
    // A brief Wi-Fi hiccup on the tablet's end doesn't close the socket, just
    // slows how fast it can drain — ws just queues sends like this one in
    // memory regardless, so without this check a long enough hiccup silently
    // builds an ever-growing backlog of stale batches. The app would then
    // look frozen for as long as the hiccup lasted, then suddenly replay the
    // whole backlog once the link recovered, which looks like exactly that:
    // stale data that doesn't update, followed by a sudden catch-up. Dropping
    // a batch while already backed up keeps that queue from growing instead,
    // so once the link does recover, the next tick's batch is current again.
    if (client.bufferedAmount > MAX_BUFFERED_BYTES) continue;
    client.send(batch);
  }
}, FLUSH_INTERVAL_MS);
