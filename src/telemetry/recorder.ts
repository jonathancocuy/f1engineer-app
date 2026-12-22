// Raw UDP packet recorder: captures every packet exactly as received (before
// any parsing or validation), so a real session can be saved to a file and
// replayed later (scripts/replay.js) to test newly added offsets without
// needing the game running.
//
// File format ("F1RC"), little-endian:
//   header:  4 bytes magic "F1RC" + 1 byte version (1) + 3 reserved bytes
//   entries: repeated [offsetMs: uint32][length: uint32][payload: `length` bytes]
//   offsetMs is milliseconds since the recording started.
import { Directory, File, Paths } from 'expo-file-system';

const MAGIC = 'F1RC';
const VERSION = 1;
const HEADER_BYTES = 8;
const ENTRY_HEADER_BYTES = 8;

interface RecordedEntry {
  offsetMs: number;
  payload: Uint8Array;
}

let recording = false;
let startedAt = 0;
let entries: RecordedEntry[] = [];

export function isRecording(): boolean {
  return recording;
}

export function recordedPacketCount(): number {
  return entries.length;
}

export function startRecording(): void {
  recording = true;
  startedAt = Date.now();
  entries = [];
}

export function recordPacket(buf: Uint8Array | Buffer): void {
  if (!recording) return;
  entries.push({ offsetMs: Date.now() - startedAt, payload: Uint8Array.from(buf) });
}

function recordingsDirectory(): Directory {
  const dir = new Directory(Paths.document, 'recordings');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export async function stopRecording(): Promise<{ uri: string; packetCount: number } | null> {
  if (!recording) return null;
  recording = false;
  const packetCount = entries.length;

  let totalBytes = HEADER_BYTES;
  for (const entry of entries) totalBytes += ENTRY_HEADER_BYTES + entry.payload.byteLength;

  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);
  let offset = 0;
  for (let i = 0; i < MAGIC.length; i++) out[offset++] = MAGIC.charCodeAt(i);
  out[offset] = VERSION;
  offset += 1 + 3; // version + reserved

  for (const entry of entries) {
    view.setUint32(offset, entry.offsetMs, true);
    offset += 4;
    view.setUint32(offset, entry.payload.byteLength, true);
    offset += 4;
    out.set(entry.payload, offset);
    offset += entry.payload.byteLength;
  }
  entries = [];

  const name = `session-${new Date().toISOString().replace(/[:.]/g, '-')}.f1rec`;
  const file = new File(recordingsDirectory(), name);
  file.write(out);
  return { uri: file.uri, packetCount };
}
