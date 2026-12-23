import {
  CAR_DAMAGE_CAR_BLOCK_SIZE,
  CAR_DAMAGE_PACKET_SIZE,
  CAR_SETUP_CAR_BLOCK_SIZE,
  CAR_SETUP_PACKET_SIZE,
  CAR_STATUS_CAR_BLOCK_SIZE,
  CAR_STATUS_PACKET_SIZE,
  CAR_TELEMETRY_2_CAR_BLOCK_SIZE,
  CAR_TELEMETRY_2_PACKET_SIZE,
  CARS,
  EVENT_PACKET_SIZE,
  FINAL_CLASSIFICATION_CAR_BLOCK_SIZE,
  FINAL_CLASSIFICATION_PACKET_SIZE,
  HEADER_SIZE,
  LAP_CAR_BLOCK_SIZE,
  LAP_PACKET_SIZE,
  LAP_POSITIONS_MAX_LAPS,
  LAP_POSITIONS_PACKET_SIZE,
  LOBBY_INFO_PACKET_SIZE,
  LOBBY_PLAYER_BLOCK_SIZE,
  MOTION_CAR_BLOCK_SIZE,
  MOTION_EX_PACKET_SIZE,
  MOTION_PACKET_SIZE,
  PacketId,
  PARTICIPANTS_CAR_BLOCK_SIZE,
  PARTICIPANTS_PACKET_SIZE,
  SESSION_HISTORY_PACKET_SIZE,
  SESSION_PACKET_MIN_SIZE,
  TELEMETRY_CAR_BLOCK_SIZE,
  TELEMETRY_PACKET_SIZE,
  TIME_TRIAL_PACKET_SIZE,
  TYRE_SETS_COUNT,
  TYRE_SETS_PACKET_SIZE,
  TYRE_STINT_HISTORY_COUNT,
  expectedSize,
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
  readTimeTrialPacket,
  readSessionPacket,
  readTyreSetsData,
} from './packets';

function makeHeader(buf: Uint8Array, packetId: number, playerCarIndex = 0, sessionUid = 123456789n): void {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  view.setUint16(0, 2026, true);
  view.setUint8(6, packetId);
  view.setBigUint64(7, sessionUid, true);
  view.setUint8(27, playerCarIndex);
}

describe('readHeader', () => {
  it('reads format, packet id, session uid and player car index', () => {
    const buf = new Uint8Array(HEADER_SIZE);
    makeHeader(buf, PacketId.Lap, 3, 999n);

    const header = readHeader(buf);
    expect(header.packetFormat).toBe(2026);
    expect(header.packetId).toBe(PacketId.Lap);
    expect(header.sessionUid).toBe(999n);
    expect(header.playerCarIndex).toBe(3);
  });
});

describe('expectedSize / matchesExpectedSize', () => {
  it('matches exact sizes for motion, lap and telemetry packets', () => {
    expect(expectedSize(PacketId.Motion)).toBe(MOTION_PACKET_SIZE);
    expect(expectedSize(PacketId.Lap)).toBe(LAP_PACKET_SIZE);
    expect(expectedSize(PacketId.CarTelemetry)).toBe(TELEMETRY_PACKET_SIZE);
    expect(expectedSize(PacketId.MotionEx)).toBe(MOTION_EX_PACKET_SIZE);

    expect(matchesExpectedSize(PacketId.Motion, MOTION_PACKET_SIZE)).toBe(true);
    expect(matchesExpectedSize(PacketId.Motion, MOTION_PACKET_SIZE + 1)).toBe(false);
    expect(matchesExpectedSize(PacketId.Lap, LAP_PACKET_SIZE)).toBe(true);
    expect(matchesExpectedSize(PacketId.Lap, LAP_PACKET_SIZE - 1)).toBe(false);
  });

  it('matches session packets by a minimum size, not an exact one', () => {
    expect(expectedSize(PacketId.Session)).toEqual({ min: SESSION_PACKET_MIN_SIZE });
    expect(matchesExpectedSize(PacketId.Session, SESSION_PACKET_MIN_SIZE)).toBe(true);
    expect(matchesExpectedSize(PacketId.Session, SESSION_PACKET_MIN_SIZE + 50)).toBe(true);
    expect(matchesExpectedSize(PacketId.Session, SESSION_PACKET_MIN_SIZE - 1)).toBe(false);
  });

  it('accepts any size for an unknown packet id', () => {
    expect(expectedSize(99)).toBeNull();
    expect(matchesExpectedSize(99, 1)).toBe(true);
  });
});

describe('readSessionPacket', () => {
  it('reads the track id, session type and safety car status', () => {
    const buf = new Uint8Array(HEADER_SIZE + 200);
    makeHeader(buf, PacketId.Session);
    const view = new DataView(buf.buffer);
    view.setUint8(HEADER_SIZE + 6, 10);
    view.setInt8(HEADER_SIZE + 7, 99);
    view.setUint8(HEADER_SIZE + 124, 2);

    const session = readSessionPacket(buf);
    expect(session.track).toBe(99);
    expect(session.sessionType).toBe(10);
    expect(session.safetyCarStatus).toBe(2);
  });

  it('reads weather, temperatures, lap count, pit limit and session time', () => {
    const buf = new Uint8Array(SESSION_PACKET_MIN_SIZE);
    makeHeader(buf, PacketId.Session);
    const view = new DataView(buf.buffer);
    view.setUint8(HEADER_SIZE + 0, 3); // weather: light rain
    view.setInt8(HEADER_SIZE + 1, 28); // trackTemperature
    view.setInt8(HEADER_SIZE + 2, 22); // airTemperature
    view.setUint8(HEADER_SIZE + 3, 58); // totalLaps
    view.setUint16(HEADER_SIZE + 4, 5412, true); // trackLength
    view.setUint16(HEADER_SIZE + 9, 3600, true); // sessionTimeLeftS
    view.setUint16(HEADER_SIZE + 11, 7200, true); // sessionDurationS
    view.setUint8(HEADER_SIZE + 13, 80); // pitSpeedLimit

    const session = readSessionPacket(buf);
    expect(session.weather).toBe(3);
    expect(session.trackTemperature).toBe(28);
    expect(session.airTemperature).toBe(22);
    expect(session.totalLaps).toBe(58);
    expect(session.trackLength).toBe(5412);
    expect(session.sessionTimeLeftS).toBe(3600);
    expect(session.sessionDurationS).toBe(7200);
    expect(session.pitSpeedLimit).toBe(80);
  });

  it('reads marshal zone flags and weather forecast samples, up to the reported count', () => {
    const buf = new Uint8Array(SESSION_PACKET_MIN_SIZE);
    makeHeader(buf, PacketId.Session);
    const view = new DataView(buf.buffer);
    view.setUint8(HEADER_SIZE + 18, 2); // numMarshalZones
    view.setFloat32(HEADER_SIZE + 19, 0.25, true); // zone 0 start
    view.setInt8(HEADER_SIZE + 19 + 4, 3); // zone 0 flag: yellow
    view.setFloat32(HEADER_SIZE + 19 + 5, 0.75, true); // zone 1 start
    view.setInt8(HEADER_SIZE + 19 + 5 + 4, 0); // zone 1 flag: none
    view.setUint8(HEADER_SIZE + 126, 1); // numWeatherForecastSamples
    view.setUint8(HEADER_SIZE + 127 + 1, 15); // sample 0 timeOffsetMin
    view.setUint8(HEADER_SIZE + 127 + 2, 4); // sample 0 weather: heavy rain
    view.setUint8(HEADER_SIZE + 127 + 7, 80); // sample 0 rainPercentage

    const session = readSessionPacket(buf);
    expect(session.marshalZones).toHaveLength(2);
    expect(session.marshalZones[0].zoneStart).toBeCloseTo(0.25);
    expect(session.marshalZones[0].zoneFlag).toBe(3);
    expect(session.marshalZones[1].zoneFlag).toBe(0);
    expect(session.weatherForecast).toHaveLength(1);
    expect(session.weatherForecast[0].timeOffsetMin).toBe(15);
    expect(session.weatherForecast[0].weather).toBe(4);
    expect(session.weatherForecast[0].rainPercentage).toBe(80);
  });
});

describe('readLapData', () => {
  it('reads a given car block at the right offset', () => {
    const buf = new Uint8Array(LAP_PACKET_SIZE);
    makeHeader(buf, PacketId.Lap);
    const playerCarIndex = 5;
    const offset = HEADER_SIZE + playerCarIndex * LAP_CAR_BLOCK_SIZE;
    const view = new DataView(buf.buffer);
    view.setUint32(offset + 0, 83456, true); // lastLapTimeMs
    view.setUint32(offset + 4, 12345, true); // currentLapTimeMs
    view.setUint16(offset + 8, 28174, true); // sector1TimeMSPart
    view.setUint8(offset + 10, 0); // sector1TimeMinutesPart
    view.setUint16(offset + 11, 1500, true); // sector2TimeMSPart
    view.setUint8(offset + 13, 1); // sector2TimeMinutesPart
    view.setFloat32(offset + 20, 1234.5, true); // lapDistance
    view.setUint8(offset + 33, 4); // currentLapNum
    view.setUint8(offset + 37, 1); // currentLapInvalid
    view.setUint8(offset + 34, 2); // pitStatus: in pit area
    view.setUint8(offset + 44, 0); // driverStatus: in garage

    const lap = readLapData(buf, playerCarIndex);
    expect(lap.lastLapTimeMs).toBe(83456);
    expect(lap.currentLapTimeMs).toBe(12345);
    expect(lap.sector1TimeMs).toBe(28174);
    expect(lap.sector2TimeMs).toBe(61500);
    expect(lap.lapDistance).toBeCloseTo(1234.5);
    expect(lap.currentLapNum).toBe(4);
    expect(lap.currentLapInvalid).toBe(true);
    expect(lap.pitStatus).toBe(2);
    expect(lap.driverStatus).toBe(0);
  });

  it('does not read into a neighboring car block', () => {
    const buf = new Uint8Array(LAP_PACKET_SIZE);
    makeHeader(buf, PacketId.Lap);
    const view = new DataView(buf.buffer);
    const offsetCar0 = HEADER_SIZE;
    const offsetCar1 = HEADER_SIZE + LAP_CAR_BLOCK_SIZE;
    view.setUint32(offsetCar0 + 0, 11111, true);
    view.setUint32(offsetCar1 + 0, 22222, true);

    expect(readLapData(buf, 0).lastLapTimeMs).toBe(11111);
    expect(readLapData(buf, 1).lastLapTimeMs).toBe(22222);
  });
});

describe('readEventPacket', () => {
  function makeEvent(code: string): Uint8Array {
    const buf = new Uint8Array(EVENT_PACKET_SIZE);
    makeHeader(buf, PacketId.Event);
    for (let i = 0; i < 4; i++) buf[HEADER_SIZE + i] = code.charCodeAt(i);
    return buf;
  }

  it('reads a red flag event', () => {
    expect(readEventPacket(makeEvent('RDFL'))).toEqual({ kind: 'red-flag' });
  });

  it('reads a chequered flag event', () => {
    expect(readEventPacket(makeEvent('CHQF'))).toEqual({ kind: 'chequered-flag' });
  });

  it('reads a safety car event with its type and sub-event', () => {
    const buf = makeEvent('SCAR');
    const view = new DataView(buf.buffer);
    view.setUint8(HEADER_SIZE + 4, 1); // safetyCarType: virtual
    view.setUint8(HEADER_SIZE + 5, 2); // eventType: returned

    expect(readEventPacket(buf)).toEqual({ kind: 'safety-car', safetyCarType: 1, eventType: 2 });
  });

  it('returns null for an event code this app does not surface', () => {
    expect(readEventPacket(makeEvent('SSTA'))).toBeNull();
  });
});

describe('readCarTelemetryData', () => {
  it('reads speed, throttle, brake and gear', () => {
    const buf = new Uint8Array(TELEMETRY_PACKET_SIZE);
    makeHeader(buf, PacketId.CarTelemetry);
    const playerCarIndex = 2;
    const offset = HEADER_SIZE + playerCarIndex * TELEMETRY_CAR_BLOCK_SIZE;
    const view = new DataView(buf.buffer);
    view.setUint16(offset + 0, 287, true);
    view.setFloat32(offset + 2, 0.75, true);
    view.setFloat32(offset + 10, 0.0, true);
    view.setInt8(offset + 15, 6);
    view.setUint16(offset + 16, 11250, true);

    view.setUint8(offset + 18, 1); // drs
    view.setUint16(offset + 22, 420, true); // brakesTemperature[RL]
    view.setUint8(offset + 30, 95); // tyresSurfaceTemperature[RL]
    view.setUint8(offset + 34, 90); // tyresInnerTemperature[RL]
    view.setUint8(offset + 38, 108); // engineTemperature
    view.setFloat32(offset + 39, 22.5, true); // tyresPressure[RL]
    view.setUint8(offset + 55, 0); // surfaceType[RL]
    view.setUint8(offset + 57, 7); // surfaceType[FL]
    view.setInt8(TELEMETRY_PACKET_SIZE - 1, 5); // suggestedGear (packet-level tail)

    const telemetry = readCarTelemetryData(buf, playerCarIndex);
    expect(telemetry.speed).toBe(287);
    expect(telemetry.throttle).toBeCloseTo(0.75);
    expect(telemetry.brake).toBeCloseTo(0.0);
    expect(telemetry.gear).toBe(6);
    expect(telemetry.engineRpm).toBe(11250);
    expect(telemetry.drs).toBe(true);
    expect(telemetry.brakesTemperature[0]).toBe(420);
    expect(telemetry.tyresSurfaceTemperature[0]).toBe(95);
    expect(telemetry.tyresInnerTemperature[0]).toBe(90);
    expect(telemetry.engineTemperature).toBe(108);
    expect(telemetry.tyresPressure[0]).toBeCloseTo(22.5);
    expect(telemetry.surfaceType[0]).toBe(0);
    expect(telemetry.surfaceType[2]).toBe(7);
    expect(telemetry.suggestedGear).toBe(5);
  });

  it('reads a negative gear (reverse) correctly', () => {
    const buf = new Uint8Array(TELEMETRY_PACKET_SIZE);
    makeHeader(buf, PacketId.CarTelemetry);
    const offset = HEADER_SIZE;
    const view = new DataView(buf.buffer);
    view.setInt8(offset + 15, -1);

    expect(readCarTelemetryData(buf, 0).gear).toBe(-1);
  });
});

describe('readMotionData', () => {
  it('reads world position X/Z', () => {
    const buf = new Uint8Array(MOTION_PACKET_SIZE);
    makeHeader(buf, PacketId.Motion);
    const playerCarIndex = 1;
    const offset = HEADER_SIZE + playerCarIndex * MOTION_CAR_BLOCK_SIZE;
    const view = new DataView(buf.buffer);
    view.setFloat32(offset + 0, 123.25, true);
    view.setFloat32(offset + 8, -45.5, true);

    const motion = readMotionData(buf, playerCarIndex);
    expect(motion.x).toBeCloseTo(123.25);
    expect(motion.z).toBeCloseTo(-45.5);
  });
});

describe('readMotionExData', () => {
  it('reads wheel slip ratio for the player car (no per-car array)', () => {
    const buf = new Uint8Array(MOTION_EX_PACKET_SIZE);
    makeHeader(buf, PacketId.MotionEx);
    const view = new DataView(buf.buffer);
    const offset = HEADER_SIZE + 64;
    view.setFloat32(offset + 8, -0.6, true); // wheelSlipRatio[FL]

    const motionEx = readMotionExData(buf);
    expect(motionEx.wheelSlipRatio[0]).toBeCloseTo(0);
    expect(motionEx.wheelSlipRatio[2]).toBeCloseTo(-0.6);
  });
});

describe('readCarStatusData', () => {
  it('reads fuel, ERS, assists and tyre compound fields', () => {
    const buf = new Uint8Array(CAR_STATUS_PACKET_SIZE);
    makeHeader(buf, PacketId.CarStatus);
    const playerCarIndex = 3;
    const offset = HEADER_SIZE + playerCarIndex * CAR_STATUS_CAR_BLOCK_SIZE;
    const view = new DataView(buf.buffer);
    view.setUint8(offset + 0, 1); // tractionControl
    view.setUint8(offset + 1, 1); // antiLockBrakes
    view.setUint8(offset + 2, 2); // fuelMix
    view.setUint8(offset + 3, 58); // frontBrakeBias
    view.setUint8(offset + 4, 0); // pitLimiterStatus
    view.setFloat32(offset + 5, 42.5, true); // fuelInTank
    view.setFloat32(offset + 13, 18.2, true); // fuelRemainingLaps
    view.setUint16(offset + 17, 13000, true); // maxRpm
    view.setUint8(offset + 22, 1); // drsAllowed
    view.setUint8(offset + 25, 16); // actualTyreCompound
    view.setUint8(offset + 26, 17); // visualTyreCompound
    view.setUint8(offset + 27, 7); // tyresAgeLaps
    view.setInt8(offset + 28, 2); // vehicleFiaFlags
    view.setFloat32(offset + 29, 560000, true); // enginePowerIce
    view.setFloat32(offset + 33, 120000, true); // enginePowerMguk
    view.setFloat32(offset + 37, 3500000, true); // ersStoreEnergy
    view.setUint8(offset + 41, 2); // ersDeployMode
    view.setFloat32(offset + 42, 80000, true); // ersHarvestedThisLapMguk
    view.setFloat32(offset + 46, 40000, true); // ersHarvestedThisLapMguh
    view.setFloat32(offset + 54, 150000, true); // ersDeployedThisLap

    const status = readCarStatusData(buf, playerCarIndex);
    expect(status.tractionControl).toBe(1);
    expect(status.antiLockBrakes).toBe(true);
    expect(status.fuelMix).toBe(2);
    expect(status.frontBrakeBias).toBe(58);
    expect(status.pitLimiterStatus).toBe(false);
    expect(status.fuelInTank).toBeCloseTo(42.5);
    expect(status.fuelRemainingLaps).toBeCloseTo(18.2);
    expect(status.maxRpm).toBe(13000);
    expect(status.drsAllowed).toBe(true);
    expect(status.actualTyreCompound).toBe(16);
    expect(status.visualTyreCompound).toBe(17);
    expect(status.tyresAgeLaps).toBe(7);
    expect(status.vehicleFiaFlags).toBe(2);
    expect(status.enginePowerIce).toBeCloseTo(560000);
    expect(status.enginePowerMguk).toBeCloseTo(120000);
    expect(status.ersStoreEnergy).toBeCloseTo(3500000);
    expect(status.ersDeployMode).toBe(2);
    expect(status.ersHarvestedThisLapMguk).toBeCloseTo(80000);
    expect(status.ersHarvestedThisLapMguh).toBeCloseTo(40000);
    expect(status.ersDeployedThisLap).toBeCloseTo(150000);
  });
});

describe('readCarDamageData', () => {
  it('reads tyre wear/damage and body damage fields', () => {
    const buf = new Uint8Array(CAR_DAMAGE_PACKET_SIZE);
    makeHeader(buf, PacketId.CarDamage);
    const playerCarIndex = 1;
    const offset = HEADER_SIZE + playerCarIndex * CAR_DAMAGE_CAR_BLOCK_SIZE;
    const view = new DataView(buf.buffer);
    view.setFloat32(offset + 0, 12.5, true); // tyresWear[RL]
    view.setUint8(offset + 16, 3); // tyresDamage[RL]
    view.setUint8(offset + 20, 1); // brakesDamage[RL]
    view.setUint8(offset + 24, 0); // tyresBlisters[RL]
    view.setUint8(offset + 28, 10); // frontLeftWingDamage
    view.setUint8(offset + 29, 5); // frontRightWingDamage
    view.setUint8(offset + 30, 0); // rearWingDamage
    view.setUint8(offset + 31, 2); // floorDamage
    view.setUint8(offset + 32, 1); // diffuserDamage
    view.setUint8(offset + 33, 0); // sidepodDamage
    view.setUint8(offset + 34, 1); // drsFault
    view.setUint8(offset + 35, 0); // ersFault
    view.setUint8(offset + 36, 0); // gearBoxDamage
    view.setUint8(offset + 37, 0); // engineDamage
    view.setUint8(offset + 44, 0); // engineBlown
    view.setUint8(offset + 45, 1); // engineSeized

    const damage = readCarDamageData(buf, playerCarIndex);
    expect(damage.tyresWear[0]).toBeCloseTo(12.5);
    expect(damage.tyresDamage[0]).toBe(3);
    expect(damage.brakesDamage[0]).toBe(1);
    expect(damage.tyresBlisters[0]).toBe(0);
    expect(damage.frontLeftWingDamage).toBe(10);
    expect(damage.frontRightWingDamage).toBe(5);
    expect(damage.rearWingDamage).toBe(0);
    expect(damage.floorDamage).toBe(2);
    expect(damage.diffuserDamage).toBe(1);
    expect(damage.sidepodDamage).toBe(0);
    expect(damage.drsFault).toBe(true);
    expect(damage.ersFault).toBe(false);
    expect(damage.gearBoxDamage).toBe(0);
    expect(damage.engineDamage).toBe(0);
    expect(damage.engineBlown).toBe(false);
    expect(damage.engineSeized).toBe(true);
  });
});

describe('readCarSetupData', () => {
  it('reads aero, suspension, brakes and tyre pressure fields', () => {
    const buf = new Uint8Array(CAR_SETUP_PACKET_SIZE);
    makeHeader(buf, PacketId.CarSetup);
    const playerCarIndex = 2;
    const offset = HEADER_SIZE + playerCarIndex * CAR_SETUP_CAR_BLOCK_SIZE;
    const view = new DataView(buf.buffer);
    view.setUint8(offset + 0, 5); // frontWing
    view.setUint8(offset + 1, 7); // rearWing
    view.setFloat32(offset + 4, -2.5, true); // frontCamber
    view.setUint8(offset + 27, 55); // brakeBias
    view.setFloat32(offset + 29, 22.5, true); // tyresPressure[RL]
    view.setFloat32(offset + 41, 23.5, true); // tyresPressure[FR]
    view.setUint8(offset + 45, 3); // ballast
    view.setFloat32(offset + 46, 42.3, true); // fuelLoad

    const setup = readCarSetupData(buf, playerCarIndex);
    expect(setup.frontWing).toBe(5);
    expect(setup.rearWing).toBe(7);
    expect(setup.frontCamber).toBeCloseTo(-2.5);
    expect(setup.brakeBias).toBe(55);
    expect(setup.tyresPressure[0]).toBeCloseTo(22.5);
    expect(setup.tyresPressure[3]).toBeCloseTo(23.5);
    expect(setup.ballast).toBe(3);
    expect(setup.fuelLoad).toBeCloseTo(42.3);
  });
});

describe('readTyreSetsData', () => {
  it('reads the car index, tyre set entries and the fitted index', () => {
    const buf = new Uint8Array(TYRE_SETS_PACKET_SIZE);
    makeHeader(buf, PacketId.TyreSets);
    const view = new DataView(buf.buffer);
    view.setUint8(HEADER_SIZE, 1); // carIdx
    const setOffset = HEADER_SIZE + 1 + 3 * 10; // tyre set index 3
    view.setUint8(setOffset + 0, 16); // actualCompound: soft
    view.setUint8(setOffset + 1, 16); // visualCompound
    view.setUint8(setOffset + 2, 40); // wear
    view.setUint8(setOffset + 3, 1); // available
    view.setInt16(setOffset + 7, -120, true); // lapDeltaTimeMs
    view.setUint8(setOffset + 9, 1); // fitted
    view.setUint8(HEADER_SIZE + 1 + TYRE_SETS_COUNT * 10, 3); // fittedIdx

    const tyreSets = readTyreSetsData(buf);
    expect(tyreSets.carIndex).toBe(1);
    expect(tyreSets.tyreSets).toHaveLength(TYRE_SETS_COUNT);
    expect(tyreSets.tyreSets[3].actualCompound).toBe(16);
    expect(tyreSets.tyreSets[3].wear).toBe(40);
    expect(tyreSets.tyreSets[3].available).toBe(true);
    expect(tyreSets.tyreSets[3].lapDeltaTimeMs).toBe(-120);
    expect(tyreSets.tyreSets[3].fitted).toBe(true);
    expect(tyreSets.tyreSets[0].available).toBe(false);
    expect(tyreSets.fittedIndex).toBe(3);
  });
});

describe('readSessionHistoryData', () => {
  it('reads lap/stint counters and the tyre stint history array', () => {
    const buf = new Uint8Array(SESSION_HISTORY_PACKET_SIZE);
    makeHeader(buf, PacketId.SessionHistory);
    const view = new DataView(buf.buffer);
    view.setUint8(HEADER_SIZE, 0); // carIdx
    view.setUint8(HEADER_SIZE + 1, 12); // numLaps
    view.setUint8(HEADER_SIZE + 2, 2); // numTyreStints
    view.setUint8(HEADER_SIZE + 3, 7); // bestLapTimeLapNum
    const stintsOffset = HEADER_SIZE + 7 + 100 * 14;
    view.setUint8(stintsOffset + 0, 12); // stint 0 endLap
    view.setUint8(stintsOffset + 1, 16); // stint 0 actualCompound
    view.setUint8(stintsOffset + 3, 20); // stint 1 endLap
    view.setUint8(stintsOffset + 4, 17); // stint 1 actualCompound

    const history = readSessionHistoryData(buf);
    expect(history.carIndex).toBe(0);
    expect(history.numLaps).toBe(12);
    expect(history.numTyreStints).toBe(2);
    expect(history.bestLapTimeLapNum).toBe(7);
    expect(history.tyreStints).toHaveLength(2);
    expect(history.tyreStints[0]).toEqual({ endLap: 12, actualCompound: 16, visualCompound: 0 });
    expect(history.tyreStints[1].endLap).toBe(20);
    expect(history.tyreStints[1].actualCompound).toBe(17);
  });

  it('reads the per-lap history array, up to numLaps', () => {
    const buf = new Uint8Array(SESSION_HISTORY_PACKET_SIZE);
    makeHeader(buf, PacketId.SessionHistory);
    const view = new DataView(buf.buffer);
    view.setUint8(HEADER_SIZE, 0); // carIdx
    view.setUint8(HEADER_SIZE + 1, 2); // numLaps
    const lapArrayOffset = HEADER_SIZE + 7;
    // Lap 1: valid, 1:23.456
    view.setUint32(lapArrayOffset + 0, 83456, true);
    view.setUint16(lapArrayOffset + 4, 28174, true); // sector1 ms part
    view.setUint16(lapArrayOffset + 7, 27500, true); // sector2 ms part
    view.setUint16(lapArrayOffset + 10, 27782, true); // sector3 ms part
    view.setUint8(lapArrayOffset + 13, 0x01); // valid bit set
    // Lap 2: invalid, 0 (not yet finished) — should be left out by ingestion elsewhere,
    // but the raw reader still reports it as-is.
    const lap2Offset = lapArrayOffset + 14;
    view.setUint32(lap2Offset + 0, 0, true);
    view.setUint8(lap2Offset + 13, 0x00);

    const history = readSessionHistoryData(buf);
    expect(history.lapHistory).toHaveLength(2);
    expect(history.lapHistory[0]).toEqual({
      lapTimeMs: 83456,
      sector1TimeMs: 28174,
      sector2TimeMs: 27500,
      sector3TimeMs: 27782,
      valid: true,
    });
    expect(history.lapHistory[1].lapTimeMs).toBe(0);
    expect(history.lapHistory[1].valid).toBe(false);
  });
});

describe('readLobbyInfoPacket', () => {
  it('reads each player up to numPlayers, including their name', () => {
    const buf = new Uint8Array(LOBBY_INFO_PACKET_SIZE);
    makeHeader(buf, PacketId.LobbyInfo);
    const view = new DataView(buf.buffer);
    view.setUint8(HEADER_SIZE, 2); // numPlayers
    const offset0 = HEADER_SIZE + 1;
    view.setUint8(offset0 + 0, 0); // aiControlled: false
    buf.set(Buffer.from('Player One', 'utf8'), offset0 + 5);
    view.setUint8(offset0 + 37, 44); // carNumber
    view.setUint8(offset0 + 42, 1); // readyStatus: ready
    const offset1 = HEADER_SIZE + 1 + LOBBY_PLAYER_BLOCK_SIZE;
    view.setUint8(offset1 + 0, 1); // aiControlled: true

    const lobby = readLobbyInfoPacket(buf);
    expect(lobby.players).toHaveLength(2);
    expect(lobby.players[0].aiControlled).toBe(false);
    expect(lobby.players[0].name).toBe('Player One');
    expect(lobby.players[0].carNumber).toBe(44);
    expect(lobby.players[0].readyStatus).toBe(1);
    expect(lobby.players[1].aiControlled).toBe(true);
  });
});

describe('readLapPositionsData', () => {
  it("reads the player's position on each lap from lapStart, skipping unset entries", () => {
    const buf = new Uint8Array(LAP_POSITIONS_PACKET_SIZE);
    makeHeader(buf, PacketId.LapPositions);
    const playerCarIndex = 3;
    const view = new DataView(buf.buffer);
    view.setUint8(HEADER_SIZE, 3); // numLaps
    view.setUint8(HEADER_SIZE + 1, 5); // lapStart
    const arrayOffset = HEADER_SIZE + 2;
    view.setUint8(arrayOffset + 0 * CARS + playerCarIndex, 2); // lap 5: P2
    view.setUint8(arrayOffset + 1 * CARS + playerCarIndex, 1); // lap 6: P1
    // lap 7 left at 0 (unset)

    const entries = readLapPositionsData(buf, playerCarIndex);
    expect(entries).toEqual([
      { lap: 5, position: 2 },
      { lap: 6, position: 1 },
    ]);
  });
});

describe('readTimeTrialPacket', () => {
  it('reads all three data sets', () => {
    const buf = new Uint8Array(TIME_TRIAL_PACKET_SIZE);
    makeHeader(buf, PacketId.TimeTrial);
    const view = new DataView(buf.buffer);
    view.setUint32(HEADER_SIZE + 3, 83421, true); // playerSessionBest lapTimeMs
    view.setUint8(HEADER_SIZE + 24, 1); // playerSessionBest valid

    const timeTrial = readTimeTrialPacket(buf);
    expect(timeTrial.playerSessionBest.lapTimeMs).toBe(83421);
    expect(timeTrial.playerSessionBest.valid).toBe(true);
    expect(timeTrial.personalBest.valid).toBe(false);
  });
});

describe('readCarTelemetry2Data', () => {
  it('reads active aero, overtake and driving-wrong-way fields', () => {
    const buf = new Uint8Array(CAR_TELEMETRY_2_PACKET_SIZE);
    makeHeader(buf, PacketId.CarTelemetry2);
    const playerCarIndex = 1;
    const offset = HEADER_SIZE + playerCarIndex * CAR_TELEMETRY_2_CAR_BLOCK_SIZE;
    const view = new DataView(buf.buffer);
    view.setUint8(offset + 1, 1); // activeAeroAvailable
    view.setUint16(offset + 2, 150, true); // activeAeroActivationDistance
    view.setUint8(offset + 5, 1); // overtakeActive
    view.setUint8(offset + 9, 1); // drivingWrongWay

    const telemetry2 = readCarTelemetry2Data(buf, playerCarIndex);
    expect(telemetry2.activeAeroAvailable).toBe(true);
    expect(telemetry2.activeAeroActivationDistance).toBe(150);
    expect(telemetry2.overtakeActive).toBe(true);
    expect(telemetry2.overtakeAvailable).toBe(false);
    expect(telemetry2.drivingWrongWay).toBe(true);
  });
});

describe('packet sizes', () => {
  it('derives packet sizes from header + per-car blocks + footer bytes', () => {
    expect(LAP_PACKET_SIZE).toBe(HEADER_SIZE + CARS * LAP_CAR_BLOCK_SIZE + 2);
    expect(TELEMETRY_PACKET_SIZE).toBe(HEADER_SIZE + CARS * TELEMETRY_CAR_BLOCK_SIZE + 3);
    expect(MOTION_PACKET_SIZE).toBe(HEADER_SIZE + CARS * MOTION_CAR_BLOCK_SIZE);
    expect(CAR_STATUS_PACKET_SIZE).toBe(HEADER_SIZE + CARS * CAR_STATUS_CAR_BLOCK_SIZE);
    expect(CAR_DAMAGE_PACKET_SIZE).toBe(HEADER_SIZE + CARS * CAR_DAMAGE_CAR_BLOCK_SIZE);
    expect(PARTICIPANTS_PACKET_SIZE).toBe(HEADER_SIZE + 1 + CARS * PARTICIPANTS_CAR_BLOCK_SIZE);
    expect(FINAL_CLASSIFICATION_PACKET_SIZE).toBe(HEADER_SIZE + 1 + CARS * FINAL_CLASSIFICATION_CAR_BLOCK_SIZE);
    expect(MOTION_EX_PACKET_SIZE).toBe(HEADER_SIZE + 244);
    expect(CAR_SETUP_PACKET_SIZE).toBe(HEADER_SIZE + CARS * CAR_SETUP_CAR_BLOCK_SIZE + 4);
    expect(TYRE_SETS_PACKET_SIZE).toBe(HEADER_SIZE + 1 + TYRE_SETS_COUNT * 10 + 1);
    expect(SESSION_HISTORY_PACKET_SIZE).toBe(HEADER_SIZE + 7 + 100 * 14 + TYRE_STINT_HISTORY_COUNT * 3);
    expect(LOBBY_INFO_PACKET_SIZE).toBe(HEADER_SIZE + 1 + CARS * LOBBY_PLAYER_BLOCK_SIZE);
    expect(TIME_TRIAL_PACKET_SIZE).toBe(HEADER_SIZE + 3 * 25);
    expect(LAP_POSITIONS_PACKET_SIZE).toBe(HEADER_SIZE + 2 + LAP_POSITIONS_MAX_LAPS * CARS);
    expect(CAR_TELEMETRY_2_PACKET_SIZE).toBe(HEADER_SIZE + CARS * CAR_TELEMETRY_2_CAR_BLOCK_SIZE);
  });
});

describe('readAllCarPositions', () => {
  it('reads position, interval and gap to leader for every car from the Lap packet', () => {
    const buf = new Uint8Array(LAP_PACKET_SIZE);
    makeHeader(buf, PacketId.Lap);
    const view = new DataView(buf.buffer);
    const offset = HEADER_SIZE + 1 * LAP_CAR_BLOCK_SIZE;
    view.setUint8(offset + 32, 2); // car_position
    view.setUint16(offset + 14, 850, true); // interval to the car ahead (ms part)
    view.setUint8(offset + 16, 0); // interval minutes part
    view.setUint16(offset + 17, 1300, true); // gap to leader (ms part)
    view.setUint8(offset + 19, 1); // gap to leader minutes part
    view.setUint8(HEADER_SIZE + 0 * LAP_CAR_BLOCK_SIZE + 32, 1);
    view.setUint8(HEADER_SIZE + 23 * LAP_CAR_BLOCK_SIZE + 32, 20);

    const positions = readAllCarPositions(buf);
    expect(positions).toHaveLength(CARS);
    expect(positions[0]).toEqual({ position: 1, intervalMs: 0, gapToLeaderMs: 0 });
    expect(positions[1]).toEqual({ position: 2, intervalMs: 850, gapToLeaderMs: 61300 });
    expect(positions[23].position).toBe(20);
  });
});

describe('readParticipantsPacket', () => {
  it('reads name, team, race number and AI flag for every car', () => {
    const buf = new Uint8Array(PARTICIPANTS_PACKET_SIZE);
    makeHeader(buf, PacketId.Participants);
    const view = new DataView(buf.buffer);
    const offset = HEADER_SIZE + 1 + 2 * PARTICIPANTS_CAR_BLOCK_SIZE;
    view.setUint8(offset + 0, 0); // ai_controlled: false (human)
    view.setUint16(offset + 5, 42, true); // team_id
    view.setUint8(offset + 8, 16); // race_number
    const name = 'Pérez';
    const nameBytes = [0x50, 0xc3, 0xa9, 0x72, 0x65, 0x7a]; // "Pérez" in UTF-8
    nameBytes.forEach((byte, i) => view.setUint8(offset + 10 + i, byte));

    const participants = readParticipantsPacket(buf);
    expect(participants).toHaveLength(CARS);
    expect(participants[2]).toEqual({ aiControlled: false, teamId: 42, raceNumber: 16, name });
  });
});

describe('readFinalClassificationPacket', () => {
  it('reads position, points, pit stops and result status for every car', () => {
    const buf = new Uint8Array(FINAL_CLASSIFICATION_PACKET_SIZE);
    makeHeader(buf, PacketId.FinalClassification);
    const view = new DataView(buf.buffer);
    const offset = HEADER_SIZE + 1 + 0 * FINAL_CLASSIFICATION_CAR_BLOCK_SIZE;
    view.setUint8(offset + 0, 1); // position
    view.setUint8(offset + 3, 25); // points
    view.setUint8(offset + 4, 2); // numPitStops
    view.setUint8(offset + 5, 3); // resultStatus: finished
    view.setUint32(offset + 7, 83421, true); // bestLapTimeMs
    view.setFloat64(offset + 11, 5523.456, true); // totalRaceTimeS

    const entries = readFinalClassificationPacket(buf);
    expect(entries).toHaveLength(CARS);
    expect(entries[0]).toEqual({
      position: 1,
      points: 25,
      numPitStops: 2,
      resultStatus: 3,
      bestLapTimeMs: 83421,
      totalRaceTimeS: 5523.456,
    });
  });
});
