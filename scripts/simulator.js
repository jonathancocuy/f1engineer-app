// Simulates the game without opening F1 25. Usage: node scripts/simulator.js [targetIp]
// targetIp defaults to 127.0.0.1; pass your tablet/phone's IP to test on a real device.
const dgram = require('node:dgram');
const udp = dgram.createSocket('udp4');

const PORT = Number(process.env.UDP_PORT) || 20777;
const HOST = process.argv[2] || process.env.UDP_HOST || '127.0.0.1';
const DELAY = Number(process.env.DELAY) || 20;
const SIMULATE_EVENTS = process.env.SIMULATE_EVENTS === '1';
const LAP_LENGTH_M = 5412;

const HEADER_SIZE = 29;
const CARS = 24;
const LAP_CAR_BLOCK_SIZE = 57;
const TELEMETRY_CAR_BLOCK_SIZE = 59;
const MOTION_CAR_BLOCK_SIZE = 54;
const CAR_STATUS_CAR_BLOCK_SIZE = 59;
const CAR_DAMAGE_CAR_BLOCK_SIZE = 46;
const PARTICIPANTS_CAR_BLOCK_SIZE = 60;
const FINAL_CLASSIFICATION_CAR_BLOCK_SIZE = 46;
const LAP_PACKET_SIZE = HEADER_SIZE + CARS * LAP_CAR_BLOCK_SIZE + 2;
const TELEMETRY_PACKET_SIZE = HEADER_SIZE + CARS * TELEMETRY_CAR_BLOCK_SIZE + 3;
const MOTION_PACKET_SIZE = HEADER_SIZE + CARS * MOTION_CAR_BLOCK_SIZE;
const CAR_STATUS_PACKET_SIZE = HEADER_SIZE + CARS * CAR_STATUS_CAR_BLOCK_SIZE;
const CAR_DAMAGE_PACKET_SIZE = HEADER_SIZE + CARS * CAR_DAMAGE_CAR_BLOCK_SIZE;
const PARTICIPANTS_PACKET_SIZE = HEADER_SIZE + 1 + CARS * PARTICIPANTS_CAR_BLOCK_SIZE;
const FINAL_CLASSIFICATION_PACKET_SIZE = HEADER_SIZE + 1 + CARS * FINAL_CLASSIFICATION_CAR_BLOCK_SIZE;
const EVENT_PACKET_SIZE = HEADER_SIZE + 4 + 12;
const MOTION_EX_PACKET_SIZE = HEADER_SIZE + 244;
const MOTION_EX_WHEEL_SLIP_RATIO_OFFSET = 64;
const CAR_SETUP_CAR_BLOCK_SIZE = 50;
const CAR_SETUP_PACKET_SIZE = HEADER_SIZE + CARS * CAR_SETUP_CAR_BLOCK_SIZE + 4;
const TYRE_SET_SIZE = 10;
const TYRE_SETS_COUNT = 20;
const TYRE_SETS_PACKET_SIZE = HEADER_SIZE + 1 + TYRE_SETS_COUNT * TYRE_SET_SIZE + 1;
const LAP_HISTORY_SIZE = 14;
const LAP_HISTORY_COUNT = 100;
const TYRE_STINT_HISTORY_SIZE = 3;
const TYRE_STINT_HISTORY_COUNT = 8;
const SESSION_HISTORY_PACKET_SIZE = HEADER_SIZE + 7 + LAP_HISTORY_COUNT * LAP_HISTORY_SIZE + TYRE_STINT_HISTORY_COUNT * TYRE_STINT_HISTORY_SIZE;
const TIME_TRIAL_DATA_SET_SIZE = 25;
const TIME_TRIAL_PACKET_SIZE = HEADER_SIZE + 3 * TIME_TRIAL_DATA_SET_SIZE;
const LOBBY_PLAYER_BLOCK_SIZE = 43;
const LOBBY_INFO_PACKET_SIZE = HEADER_SIZE + 1 + CARS * LOBBY_PLAYER_BLOCK_SIZE;
const LAP_POSITIONS_MAX_LAPS = 50;
const LAP_POSITIONS_PACKET_SIZE = HEADER_SIZE + 2 + LAP_POSITIONS_MAX_LAPS * CARS;
const CAR_TELEMETRY_2_CAR_BLOCK_SIZE = 10;
const CAR_TELEMETRY_2_PACKET_SIZE = HEADER_SIZE + CARS * CAR_TELEMETRY_2_CAR_BLOCK_SIZE;
// Total race distance (across every simulated lap) at which a tyre would be
// fully worn/damaged, just to see the Tyres/Car screens' numbers move and
// their severity colors change over the course of a run.
const FULL_WEAR_DISTANCE_M = 60000;

// A simple oval, just to see something track-shaped on the map; not a real circuit.
const RADIUS_X = 600;
const RADIUS_Z = 300;

// A fresh id per run, like a real game session, so the app resets its session
// state (lap list, sector bests) instead of appending to a previous run's.
const SESSION_UID = BigInt(Date.now());

function packet(id, size) {
  const b = Buffer.alloc(size);
  b.writeUInt16LE(2026, 0);
  b.writeUInt8(id, 6);
  b.writeBigUInt64LE(SESSION_UID, 7);
  return b;
}

const out = (b) => new Promise((ok) => udp.send(b, PORT, HOST, ok));
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

function positionAt(d) {
  const angle = (2 * Math.PI * d) / LAP_LENGTH_M;
  return { x: RADIUS_X * Math.cos(angle), z: RADIUS_Z * Math.sin(angle) };
}

// Car 0 (the player) at `playerPosition`; every other car fills the remaining
// race positions in car-index order, just so the positions list has something
// plausible to show.
function buildPositions(playerPosition) {
  const positions = new Array(CARS).fill(0);
  positions[0] = playerPosition;
  let pos = 1;
  for (let i = 1; i < CARS; i++) {
    if (pos === playerPosition) pos++;
    positions[i] = pos;
    pos++;
  }
  return positions;
}

(async () => {
  console.log(`Simulating telemetry to ${HOST}:${PORT}`);

  // Must be at least HEADER_SIZE + 640 to hold the last weather forecast sample
  // (body offset 127 + 64*8 - 1 = 638).
  const SESSION_PACKET_SIZE = HEADER_SIZE + 640;
  async function sendSession(safetyCarStatus, sessionTimeLeftS) {
    const session = packet(1, SESSION_PACKET_SIZE);
    session.writeUInt8(3, HEADER_SIZE + 0); // weather: light rain, to exercise the Clima screen
    session.writeInt8(28, HEADER_SIZE + 1); // trackTemperature
    session.writeInt8(21, HEADER_SIZE + 2); // airTemperature
    session.writeUInt8(laps.length, HEADER_SIZE + 3); // totalLaps
    session.writeUInt16LE(LAP_LENGTH_M, HEADER_SIZE + 4); // trackLength
    session.writeUInt8(15, HEADER_SIZE + 6); // session type: Race (2026 SessionType enum: 10 is now Sprint Shootout 1)
    session.writeInt8(99, HEADER_SIZE + 7); // fake track id, so simulated laps never mix with real best times
    session.writeUInt8(0, HEADER_SIZE + 8); // formula
    session.writeUInt16LE(sessionTimeLeftS ?? 1800, HEADER_SIZE + 9);
    session.writeUInt16LE(1800, HEADER_SIZE + 11); // sessionDuration
    session.writeUInt8(80, HEADER_SIZE + 13); // pitSpeedLimit

    // Two marshal zones, one flagged yellow, to exercise the Carrera screen.
    session.writeUInt8(2, HEADER_SIZE + 18); // numMarshalZones
    session.writeFloatLE(0.3, HEADER_SIZE + 19);
    session.writeInt8(3, HEADER_SIZE + 19 + 4); // zone 0: yellow
    session.writeFloatLE(0.7, HEADER_SIZE + 19 + 5);
    session.writeInt8(0, HEADER_SIZE + 19 + 5 + 4); // zone 1: none

    session.writeUInt8(safetyCarStatus, HEADER_SIZE + 124);

    // Two forecast samples (now, and in 30 minutes) so the forecast list has something to show.
    session.writeUInt8(2, HEADER_SIZE + 126); // numWeatherForecastSamples
    session.writeUInt8(15, HEADER_SIZE + 127); // sample 0 sessionType
    session.writeUInt8(0, HEADER_SIZE + 127 + 1); // sample 0 timeOffsetMin: now
    session.writeUInt8(3, HEADER_SIZE + 127 + 2); // sample 0 weather
    session.writeInt8(28, HEADER_SIZE + 127 + 3);
    session.writeInt8(21, HEADER_SIZE + 127 + 5);
    session.writeUInt8(60, HEADER_SIZE + 127 + 7); // sample 0 rainPercentage
    session.writeUInt8(15, HEADER_SIZE + 127 + 8);
    session.writeUInt8(30, HEADER_SIZE + 127 + 8 + 1); // sample 1 timeOffsetMin
    session.writeUInt8(4, HEADER_SIZE + 127 + 8 + 2); // sample 1 weather: heavy rain
    session.writeInt8(27, HEADER_SIZE + 127 + 8 + 3);
    session.writeInt8(20, HEADER_SIZE + 127 + 8 + 5);
    session.writeUInt8(90, HEADER_SIZE + 127 + 8 + 7);

    await out(session);
  }
  async function sendEvent(code, writeDetails) {
    const event = packet(3, EVENT_PACKET_SIZE);
    for (let i = 0; i < 4; i++) event.writeUInt8(code.charCodeAt(i), HEADER_SIZE + i);
    if (writeDetails) writeDetails(event, HEADER_SIZE + 4);
    await out(event);
  }
  async function sendParticipants() {
    const participants = packet(4, PARTICIPANTS_PACKET_SIZE);
    participants.writeUInt8(CARS, HEADER_SIZE); // numActiveCars
    for (let i = 0; i < CARS; i++) {
      const offset = HEADER_SIZE + 1 + i * PARTICIPANTS_CAR_BLOCK_SIZE;
      participants.writeUInt8(i === 0 ? 0 : 1, offset); // aiControlled
      participants.writeUInt16LE(i % 10, offset + 5); // teamId
      participants.writeUInt8(i + 1, offset + 8); // raceNumber
      participants.write(i === 0 ? 'Simulated Driver' : `AI Driver ${i}`, offset + 10, 32, 'utf8');
    }
    await out(participants);
  }
  async function sendCarSetup() {
    const setup = packet(5, CAR_SETUP_PACKET_SIZE);
    const offset = HEADER_SIZE; // player (car 0) block
    setup.writeUInt8(4, offset + 0); // frontWing
    setup.writeUInt8(6, offset + 1); // rearWing
    setup.writeUInt8(55, offset + 2); // onThrottle
    setup.writeUInt8(45, offset + 3); // offThrottle
    setup.writeFloatLE(-2.8, offset + 4); // frontCamber
    setup.writeFloatLE(-1.4, offset + 8); // rearCamber
    setup.writeUInt8(55, offset + 27); // brakeBias
    for (let w = 0; w < 4; w++) setup.writeFloatLE(23 + w * 0.2, offset + 29 + w * 4); // tyresPressure
    setup.writeUInt8(0, offset + 45); // ballast
    setup.writeFloatLE(45.5, offset + 46); // fuelLoad
    await out(setup);
  }
  async function sendTyreSets() {
    const tyreSets = packet(12, TYRE_SETS_PACKET_SIZE);
    tyreSets.writeUInt8(0, HEADER_SIZE); // carIdx: player
    for (let i = 0; i < TYRE_SETS_COUNT; i++) {
      const offset = HEADER_SIZE + 1 + i * TYRE_SET_SIZE;
      const compound = i < 8 ? 16 : i < 16 ? 17 : 18; // soft, medium, hard
      tyreSets.writeUInt8(compound, offset + 0); // actualCompound
      tyreSets.writeUInt8(compound, offset + 1); // visualCompound
      tyreSets.writeUInt8(i === 0 ? 35 : 0, offset + 2); // wear: the fitted set has some wear
      tyreSets.writeUInt8(i < 6 ? 1 : 0, offset + 3); // available: only a few sets left
      tyreSets.writeUInt8(10, offset + 5); // lifeSpan
      tyreSets.writeUInt8(i === 0 ? 7 : 10, offset + 6); // usableLife
      tyreSets.writeInt16LE(i === 0 ? 0 : 200 + i * 10, offset + 7); // lapDeltaTimeMs
      tyreSets.writeUInt8(i === 0 ? 1 : 0, offset + 9); // fitted
    }
    tyreSets.writeUInt8(0, HEADER_SIZE + 1 + TYRE_SETS_COUNT * TYRE_SET_SIZE); // fittedIdx
    await out(tyreSets);
  }
  async function sendSessionHistory(numLaps) {
    const history = packet(11, SESSION_HISTORY_PACKET_SIZE);
    history.writeUInt8(0, HEADER_SIZE); // carIdx: player
    history.writeUInt8(numLaps, HEADER_SIZE + 1);
    history.writeUInt8(1, HEADER_SIZE + 2); // numTyreStints: one stint so far
    const lapArrayOffset = HEADER_SIZE + 7;
    // Each already-finished lap's own time/sectors, as the game reports them
    // independently of the live Lap Data packet's currentLapNum transition —
    // this is what lets the app recover a lap whose transition never arrives
    // (most importantly the session's last lap).
    for (let i = 0; i < Math.min(numLaps, laps.length); i++) {
      const completedLap = laps[i];
      const offset = lapArrayOffset + i * LAP_HISTORY_SIZE;
      history.writeUInt32LE(completedLap.time, offset + 0);
      history.writeUInt16LE(completedLap.sectors[0], offset + 4);
      history.writeUInt16LE(completedLap.sectors[1], offset + 7);
      history.writeUInt16LE(completedLap.sectors[2], offset + 10);
      history.writeUInt8(0x01, offset + 13); // valid
    }
    const stintsOffset = HEADER_SIZE + 7 + LAP_HISTORY_COUNT * LAP_HISTORY_SIZE;
    history.writeUInt8(numLaps, stintsOffset + 0); // endLap: still on this stint
    history.writeUInt8(16, stintsOffset + 1); // actualCompound: soft
    history.writeUInt8(16, stintsOffset + 2); // visualCompound
    await out(history);
  }
  async function sendLobbyInfo() {
    const lobby = packet(9, LOBBY_INFO_PACKET_SIZE);
    lobby.writeUInt8(2, HEADER_SIZE); // numPlayers
    lobby.write('Simulated Driver', HEADER_SIZE + 1 + 5, 32, 'utf8'); // player 0 name
    lobby.writeUInt8(1, HEADER_SIZE + 1 + 42); // player 0 readyStatus: ready
    lobby.writeUInt8(1, HEADER_SIZE + 1 + LOBBY_PLAYER_BLOCK_SIZE + 0); // player 1 aiControlled
    lobby.write('AI Driver 1', HEADER_SIZE + 1 + LOBBY_PLAYER_BLOCK_SIZE + 5, 32, 'utf8');
    await out(lobby);
  }
  async function sendTimeTrial() {
    const timeTrial = packet(14, TIME_TRIAL_PACKET_SIZE);
    const personalBestOffset = HEADER_SIZE + TIME_TRIAL_DATA_SET_SIZE;
    timeTrial.writeUInt32LE(83421, personalBestOffset + 3); // lapTimeMs
    timeTrial.writeUInt8(1, personalBestOffset + 24); // valid
    const rivalOffset = HEADER_SIZE + 2 * TIME_TRIAL_DATA_SET_SIZE;
    timeTrial.writeUInt32LE(82900, rivalOffset + 3);
    timeTrial.writeUInt8(1, rivalOffset + 24);
    await out(timeTrial);
  }
  async function sendLapPositions(numLaps) {
    const lapPositions = packet(15, LAP_POSITIONS_PACKET_SIZE);
    lapPositions.writeUInt8(Math.min(numLaps, LAP_POSITIONS_MAX_LAPS), HEADER_SIZE);
    lapPositions.writeUInt8(1, HEADER_SIZE + 1); // lapStart
    const arrayOffset = HEADER_SIZE + 2;
    for (let lap = 0; lap < numLaps; lap++) lapPositions.writeUInt8(Math.max(1, 5 - lap), arrayOffset + lap * CARS + 0); // player gaining positions
    await out(lapPositions);
  }
  async function sendFinalClassification(playerPosition) {
    const classification = packet(8, FINAL_CLASSIFICATION_PACKET_SIZE);
    classification.writeUInt8(CARS, HEADER_SIZE); // numCars
    const positions = buildPositions(playerPosition);
    const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
    for (let i = 0; i < CARS; i++) {
      const offset = HEADER_SIZE + 1 + i * FINAL_CLASSIFICATION_CAR_BLOCK_SIZE;
      const pos = positions[i];
      classification.writeUInt8(pos, offset + 0);
      classification.writeUInt8(POINTS[pos - 1] || 0, offset + 3);
      classification.writeUInt8(1, offset + 4); // numPitStops
      classification.writeUInt8(3, offset + 5); // resultStatus: finished
      classification.writeUInt32LE(83421, offset + 7); // bestLapTimeMs
      classification.writeDoubleLE(5400 + pos * 2, offset + 11); // totalRaceTimeS
    }
    await out(classification);
  }
  // Sector times deliberately differ lap to lap (not an even split) so each
  // sector gets its own best/good/bad classification, like the real game:
  // lap 2 has the best S2 of the three but the worst S1 and S3; lap 3 then
  // beats lap 1's S1 (good) and lap 2's S3 (best) while losing S2 (bad).
  const laps = [
    { late: 0, sectors: [36200, 36500, 37031] }, // first lap: every sector starts as "best"
    { late: 40, sectors: [36600, 36000, 37400] },
    { late: 20, sectors: [36300, 36900, 36700] },
  ];
  for (const lap of laps) lap.time = lap.sectors[0] + lap.sectors[1] + lap.sectors[2];

  await sendSession(0);
  await sendParticipants();
  await sendCarSetup();
  await sendTyreSets();
  await sendLobbyInfo();
  await sendTimeTrial();
  let last = 0;
  let totalDistance = 0;
  // Simulates a single impact (not gradual wear) partway through lap 2, to exercise
  // the app's crash-detection banner: the front-left wing damage jumps and stays up.
  let frontLeftWingDamage = 0;

  for (let n = 0; n < laps.length; n++) {
    const lap = laps[n];
    const end = LAP_LENGTH_M;
    await sendSessionHistory(n);
    await sendLapPositions(n);
    for (let d = 0; d < end; d += 25) {
      const braking = [700, 1900, 3100, 4600].some((x) => d > x + lap.late && d < x + 150);

      if (SIMULATE_EVENTS && n === 0) {
        if (d === 500) {
          await sendEvent('SCAR', (buf, off) => {
            buf.writeUInt8(1, off); // safety car type: virtual
            buf.writeUInt8(0, off + 1); // event type: deployed
          });
          await sendSession(2); // virtual safety car
        } else if (d === 1500) {
          await sendEvent('SCAR', (buf, off) => {
            buf.writeUInt8(1, off);
            buf.writeUInt8(3, off + 1); // event type: resume race
          });
          await sendSession(0);
        } else if (d === 2500) {
          await sendEvent('RDFL');
        } else if (d === 3500) {
          await sendEvent('CHQF');
        }
      }

      const telemetry = packet(6, TELEMETRY_PACKET_SIZE);
      telemetry.writeUInt16LE(braking ? 110 : 280 + Math.round(20 * Math.sin(d / 300)), HEADER_SIZE);
      telemetry.writeFloatLE(braking ? 0 : 1, HEADER_SIZE + 2);
      telemetry.writeFloatLE(braking ? 0.9 : 0, HEADER_SIZE + 10);
      telemetry.writeInt8(braking ? 2 : 6, HEADER_SIZE + 15);
      telemetry.writeUInt8(braking ? 0 : 1, HEADER_SIZE + 18); // drs
      const brakeTemp = braking ? 520 : 320;
      for (let w = 0; w < 4; w++) telemetry.writeUInt16LE(brakeTemp, HEADER_SIZE + 22 + w * 2);
      for (let w = 0; w < 4; w++) telemetry.writeUInt8(95 + w, HEADER_SIZE + 30 + w);
      for (let w = 0; w < 4; w++) telemetry.writeUInt8(85 + w, HEADER_SIZE + 34 + w);
      telemetry.writeUInt8(105, HEADER_SIZE + 38); // engine temperature
      for (let w = 0; w < 4; w++) telemetry.writeFloatLE(22.5, HEADER_SIZE + 39 + w * 4);
      // Puts the front wheels on grass (surfaceType 7) for one stretch of lap 3, away
      // from any braking zone, to exercise the "off track" banner.
      const offTrack = n === 2 && d > 2500 && d < 2800;
      for (let w = 0; w < 4; w++) telemetry.writeUInt8(offTrack && w >= 2 ? 7 : 0, HEADER_SIZE + 55 + w);
      telemetry.writeInt8(braking ? 2 : 6, TELEMETRY_PACKET_SIZE - 1); // suggested gear
      await out(telemetry);

      // Active aero/overtake available outside braking zones, overtake used once on
      // lap 1, and a brief "wrong way" flag early on lap 3 - all just to exercise the
      // Carro screen's new section and the live wrong-way banner.
      const telemetry2 = packet(16, CAR_TELEMETRY_2_PACKET_SIZE);
      telemetry2.writeUInt8(braking ? 0 : 1, HEADER_SIZE + 1); // activeAeroAvailable
      telemetry2.writeUInt16LE(braking ? 50 : 0, HEADER_SIZE + 2); // activeAeroActivationDistance
      telemetry2.writeUInt8(1, HEADER_SIZE + 4); // overtakeAvailable
      const overtaking = n === 0 && d > 1900 && d < 2200;
      telemetry2.writeUInt8(overtaking ? 1 : 0, HEADER_SIZE + 5); // overtakeActive
      const wrongWay = n === 2 && d > 200 && d < 500;
      telemetry2.writeUInt8(wrongWay ? 1 : 0, HEADER_SIZE + 9); // drivingWrongWay
      await out(telemetry2);

      // Simulates a locked front-left wheel through lap 2's braking zones, to
      // exercise the "wheel lockup" banner.
      const motionEx = packet(13, MOTION_EX_PACKET_SIZE);
      const lockedWheelOffset = HEADER_SIZE + MOTION_EX_WHEEL_SLIP_RATIO_OFFSET;
      motionEx.writeFloatLE(braking && n === 1 ? -0.6 : 0, lockedWheelOffset + 2 * 4); // wheelSlipRatio[FL]
      await out(motionEx);

      const { x, z } = positionAt(d);
      const motion = packet(0, MOTION_PACKET_SIZE);
      motion.writeFloatLE(x, HEADER_SIZE + 0);
      motion.writeFloatLE(z, HEADER_SIZE + 8);
      await out(motion);

      const lapPacket = packet(2, LAP_PACKET_SIZE);
      lapPacket.writeUInt32LE(last, HEADER_SIZE);
      lapPacket.writeUInt32LE(Math.round((d / LAP_LENGTH_M) * lap.time), HEADER_SIZE + 4);
      lapPacket.writeUInt16LE(d >= LAP_LENGTH_M / 3 ? lap.sectors[0] : 0, HEADER_SIZE + 8);
      lapPacket.writeUInt16LE(d >= (2 * LAP_LENGTH_M) / 3 ? lap.sectors[1] : 0, HEADER_SIZE + 11);
      lapPacket.writeFloatLE(d, HEADER_SIZE + 20);
      lapPacket.writeUInt8(n + 1, HEADER_SIZE + 33);
      lapPacket.writeUInt8(0, HEADER_SIZE + 34); // pitStatus: none, driving a normal lap
      lapPacket.writeUInt8(1, HEADER_SIZE + 44); // driverStatus: flying lap
      const playerPosition = Math.max(1, 5 - n);
      const positions = buildPositions(playerPosition);
      for (let i = 0; i < CARS; i++) {
        const offset = HEADER_SIZE + i * LAP_CAR_BLOCK_SIZE;
        const pos = positions[i];
        lapPacket.writeUInt8(pos, offset + 32);
        lapPacket.writeUInt16LE(pos === 1 ? 0 : 1200, offset + 14); // interval to the car ahead (ms part)
        lapPacket.writeUInt16LE(pos === 1 ? 0 : (pos - 1) * 1200, offset + 17); // gap to the leader (ms part)
      }
      await out(lapPacket);

      const wearFraction = Math.min(1, totalDistance / FULL_WEAR_DISTANCE_M);
      const status = packet(7, CAR_STATUS_PACKET_SIZE);
      status.writeUInt8(1, HEADER_SIZE + 0); // traction control: medium
      status.writeUInt8(1, HEADER_SIZE + 1); // ABS on
      status.writeUInt8(2, HEADER_SIZE + 2); // fuel mix: rich
      status.writeUInt8(58, HEADER_SIZE + 3); // front brake bias %
      status.writeUInt8(0, HEADER_SIZE + 4); // pit limiter off
      status.writeFloatLE(Math.max(0, 50 - wearFraction * 40), HEADER_SIZE + 5); // fuel in tank
      status.writeFloatLE(Math.max(0, 25 - wearFraction * 20), HEADER_SIZE + 13); // fuel remaining laps
      status.writeUInt16LE(13000, HEADER_SIZE + 17); // max RPM
      status.writeUInt8(braking ? 0 : 1, HEADER_SIZE + 22); // DRS allowed
      status.writeUInt8(16, HEADER_SIZE + 25); // actual compound: C5
      status.writeUInt8(16, HEADER_SIZE + 26); // visual compound: soft
      status.writeUInt8(n, HEADER_SIZE + 27); // tyre age in laps
      status.writeInt8(0, HEADER_SIZE + 28); // FIA flag: none
      status.writeFloatLE(560000, HEADER_SIZE + 29); // ICE power (W)
      status.writeFloatLE(120000, HEADER_SIZE + 33); // MGU-K power (W)
      status.writeFloatLE(4000000 * (1 - wearFraction * 0.5), HEADER_SIZE + 37); // ERS store energy (J)
      status.writeUInt8(2, HEADER_SIZE + 41); // ERS deploy mode: hotlap
      status.writeFloatLE((d / LAP_LENGTH_M) * 150000, HEADER_SIZE + 42); // ERS harvested (MGU-K)
      status.writeFloatLE((d / LAP_LENGTH_M) * 80000, HEADER_SIZE + 46); // ERS harvested (MGU-H)
      status.writeFloatLE((d / LAP_LENGTH_M) * 200000, HEADER_SIZE + 54); // ERS deployed
      await out(status);

      if (n === 1 && d === 2000) frontLeftWingDamage = 15;
      const damage = packet(10, CAR_DAMAGE_PACKET_SIZE);
      for (let w = 0; w < 4; w++) damage.writeFloatLE(wearFraction * 100, HEADER_SIZE + w * 4);
      for (let w = 0; w < 4; w++) damage.writeUInt8(Math.round(wearFraction * 15), HEADER_SIZE + 16 + w);
      for (let w = 0; w < 4; w++) damage.writeUInt8(Math.round(wearFraction * 5), HEADER_SIZE + 20 + w);
      damage.writeUInt8(frontLeftWingDamage, HEADER_SIZE + 28); // front-left wing damage
      await out(damage);

      totalDistance += 25;
      await wait(DELAY);
    }
    last = lap.time;
  }

  // The session ends here without ever starting a 4th lap, so the last lap
  // (lap 3) never gets the "next lap" packet ingestLap's own detection relies
  // on — only Session History reports it finishing. Exercises bug 1's fix.
  await sendSessionHistory(laps.length);
  await sendLapPositions(laps.length);

  // Drive back to the garage: speed down to a stop, well away from the last
  // on-track point (exercises bug 2's stray-line fix) and marked as in the
  // garage (exercises bug 3's hidden delta/timer and bug 4's discarded lap).
  console.log('Returning to the garage...');
  const garagePosition = { x: RADIUS_X + 200, z: RADIUS_Z + 200 };
  for (let step = 0; step <= 20; step++) {
    const speed = Math.round(80 * (1 - step / 20));

    const telemetry = packet(6, TELEMETRY_PACKET_SIZE);
    telemetry.writeUInt16LE(speed, HEADER_SIZE);
    await out(telemetry);

    const motion = packet(0, MOTION_PACKET_SIZE);
    motion.writeFloatLE(garagePosition.x, HEADER_SIZE + 0);
    motion.writeFloatLE(garagePosition.z, HEADER_SIZE + 8);
    await out(motion);

    const lapPacket = packet(2, LAP_PACKET_SIZE);
    lapPacket.writeUInt32LE(laps[laps.length - 1].time, HEADER_SIZE); // lastLapTimeMs
    lapPacket.writeUInt8(laps.length, HEADER_SIZE + 33); // currentLapNum unchanged: no new lap started
    lapPacket.writeUInt8(2, HEADER_SIZE + 34); // pitStatus: in pit area
    lapPacket.writeUInt8(0, HEADER_SIZE + 44); // driverStatus: in garage
    await out(lapPacket);

    await wait(DELAY);
  }
  console.log('In the garage.');

  await sendFinalClassification(1);
  udp.close();
  console.log('Simulation finished.');
})();
