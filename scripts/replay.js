// Replays a raw UDP packet recording made in-app (Settings > Telemetry
// recording) by resending each packet to the target at its original relative
// timing, so a real session can be used to test the app without the game.
// Usage: node scripts/replay.js <file.f1rec> [targetIp] [speed]
// speed is a playback multiplier (2 = twice as fast, 0.5 = half speed, default 1).
const fs = require('node:fs');
const dgram = require('node:dgram');

const file = process.argv[2];
const HOST = process.argv[3] || process.env.UDP_HOST || '127.0.0.1';
const SPEED = Number(process.argv[4]) || 1;
const PORT = Number(process.env.UDP_PORT) || 20777;

if (!file) {
  console.error('Usage: node scripts/replay.js <file.f1rec> [targetIp] [speed]');
  process.exit(1);
}

const buf = fs.readFileSync(file);
const magic = buf.toString('ascii', 0, 4);
if (magic !== 'F1RC') {
  console.error(`Not a recording file (expected "F1RC" magic, got "${magic}").`);
  process.exit(1);
}
const version = buf.readUInt8(4);
if (version !== 1) {
  console.error(`Unsupported recording version ${version}.`);
  process.exit(1);
}

const entries = [];
let offset = 8;
while (offset < buf.length) {
  const offsetMs = buf.readUInt32LE(offset);
  const length = buf.readUInt32LE(offset + 4);
  offset += 8;
  entries.push({ offsetMs, payload: buf.subarray(offset, offset + length) });
  offset += length;
}

const udp = dgram.createSocket('udp4');
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const send = (payload) => new Promise((ok) => udp.send(payload, PORT, HOST, ok));

(async () => {
  console.log(`Replaying ${entries.length} packets from ${file} to ${HOST}:${PORT} at ${SPEED}x speed.`);
  let last = 0;
  for (const entry of entries) {
    const delay = (entry.offsetMs - last) / SPEED;
    if (delay > 0) await wait(delay);
    last = entry.offsetMs;
    await send(entry.payload);
  }
  udp.close();
  console.log('Replay finished.');
})();
