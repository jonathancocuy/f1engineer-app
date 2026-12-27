// Receives telemetry over a WebSocket from scripts/relay.js instead of
// opening a UDP socket on-device. react-native-udp's base64 JS bridge
// couldn't keep up with the real game's full packet firehose (~14 types at
// up to 60 Hz) and pegged the tablet's CPU at 140%+; the relay does the raw
// UDP receiving on the PC (which has CPU to spare) and forwards only the
// packet types this app uses, batched at a fixed ~20 Hz, over a transport
// (WebSocket) React Native already handles efficiently with no native
// module of its own.
import { getSetting, setSetting } from '../db/settings';
import {
  CARS,
  PacketId,
  matchesExpectedSize,
  readAllCarPositions,
  readCarDamageData,
  readCarSetupData,
  readCarStatusData,
  readCarTelemetry2Data,
  readCarTelemetryData,
  readEventPacket,
  readFinalClassificationPacket,
  readHeader,
  readLapData,
  readLapPositionsData,
  readLobbyInfoPacket,
  readMotionData,
  readMotionExData,
  readParticipantsPacket,
  readSessionHistoryData,
  readSessionPacket,
  readTimeTrialPacket,
  readTyreSetsData,
} from './packets';
import {
  ingestCarDamage,
  ingestCarSetup,
  ingestCarStatus,
  ingestCarTelemetry2,
  ingestEvent,
  ingestFinalClassification,
  ingestLap,
  ingestLapPositions,
  ingestLapPositionsHistory,
  ingestLobbyInfo,
  ingestMotion,
  ingestMotionEx,
  ingestParticipants,
  ingestPlayerCarIndex,
  ingestSession,
  ingestSessionHistory,
  ingestTelemetry,
  ingestTimeTrial,
  ingestTyreSets,
  markPacketReceived,
  resetSessionIfChanged,
  setWarning,
} from '../state/telemetryStore';

const EXPECTED_PACKET_FORMAT = 2026;
const WS_PORT = 20778;
const RECONNECT_DELAY_MS = 3000;
const RELAY_HOST_SETTING_KEY = 'relayHost';

let socket: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let currentHost: string | null = null;
let stopped = true;

export async function getRelayHost(): Promise<string | null> {
  return getSetting(RELAY_HOST_SETTING_KEY);
}

/** Called from Settings when the user changes the relay's address; reconnects right away. */
export async function setRelayHost(host: string | null): Promise<void> {
  await setSetting(RELAY_HOST_SETTING_KEY, host ?? '');
  if (!stopped) connect(host);
}

/** Starts the transport for the app's lifetime; reads the stored relay address, if any. */
export function startTelemetryTransport(): () => void {
  stopped = false;
  getRelayHost().then((host) => {
    if (!stopped) connect(host);
  });
  return () => {
    stopped = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    currentHost = null;
    closeSocket();
  };
}

function closeSocket() {
  if (!socket) return;
  socket.onopen = null;
  socket.onmessage = null;
  socket.onerror = null;
  socket.onclose = null;
  socket.close();
  socket = null;
}

function connect(host: string | null) {
  currentHost = host;
  closeSocket();
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (!host) {
    setWarning({ code: 'no-relay-host' });
    return;
  }

  try {
    const ws = new WebSocket(`ws://${host}:${WS_PORT}`);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => setWarning(null);
    ws.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer) processBatch(new Uint8Array(event.data));
    };
    ws.onerror = () => setWarning({ code: 'relay-unreachable' });
    ws.onclose = () => {
      setWarning({ code: 'relay-unreachable' });
      scheduleReconnect();
    };
    socket = ws;
  } catch {
    setWarning({ code: 'relay-unreachable' });
    scheduleReconnect();
  }
}

function scheduleReconnect() {
  if (reconnectTimer || stopped) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (!stopped) connect(currentHost);
  }, RECONNECT_DELAY_MS);
}

/** Splits the relay's [uint32 length][bytes]... batch back into individual packets. */
function processBatch(buf: Uint8Array) {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let offset = 0;
  while (offset + 4 <= buf.byteLength) {
    const length = view.getUint32(offset, true);
    offset += 4;
    if (length <= 0 || offset + length > buf.byteLength) break;
    handlePacket(buf.subarray(offset, offset + length));
    offset += length;
  }
}

function handlePacket(buf: Uint8Array) {
  if (buf.length < 29) return;
  const header = readHeader(buf);
  if (header.packetFormat !== EXPECTED_PACKET_FORMAT) {
    setWarning({ code: 'wrong-format' });
    return;
  }
  if (!matchesExpectedSize(header.packetId, buf.length)) {
    setWarning({ code: 'size-mismatch', packetId: header.packetId, size: buf.length });
    return;
  }
  setWarning(null);
  markPacketReceived();

  resetSessionIfChanged(header.sessionUid);
  ingestPlayerCarIndex(header.playerCarIndex);
  const player = header.playerCarIndex;

  switch (header.packetId) {
    case PacketId.Session:
      ingestSession(readSessionPacket(buf));
      break;
    case PacketId.Event: {
      const event = readEventPacket(buf);
      if (event) ingestEvent(event);
      break;
    }
    case PacketId.CarTelemetry:
      if (player < CARS) ingestTelemetry(readCarTelemetryData(buf, player));
      break;
    case PacketId.Lap:
      if (player < CARS) ingestLap(readLapData(buf, player));
      ingestLapPositions(readAllCarPositions(buf));
      break;
    case PacketId.Participants:
      ingestParticipants(readParticipantsPacket(buf));
      break;
    case PacketId.FinalClassification:
      ingestFinalClassification(readFinalClassificationPacket(buf));
      break;
    case PacketId.Motion:
      if (player < CARS) ingestMotion(readMotionData(buf, player));
      break;
    case PacketId.CarStatus:
      if (player < CARS) ingestCarStatus(readCarStatusData(buf, player));
      break;
    case PacketId.CarDamage:
      if (player < CARS) ingestCarDamage(readCarDamageData(buf, player));
      break;
    case PacketId.MotionEx:
      // No per-car array to index into — this packet only ever carries the player's own car.
      ingestMotionEx(readMotionExData(buf));
      break;
    case PacketId.CarSetup:
      if (player < CARS) ingestCarSetup(readCarSetupData(buf, player));
      break;
    case PacketId.TyreSets:
      ingestTyreSets(readTyreSetsData(buf), player);
      break;
    case PacketId.SessionHistory:
      ingestSessionHistory(readSessionHistoryData(buf), player);
      break;
    case PacketId.LobbyInfo:
      ingestLobbyInfo(readLobbyInfoPacket(buf));
      break;
    case PacketId.TimeTrial:
      ingestTimeTrial(readTimeTrialPacket(buf));
      break;
    case PacketId.LapPositions:
      if (player < CARS) ingestLapPositionsHistory(readLapPositionsData(buf, player));
      break;
    case PacketId.CarTelemetry2:
      if (player < CARS) ingestCarTelemetry2(readCarTelemetry2Data(buf, player));
      break;
    default:
      break;
  }
}
