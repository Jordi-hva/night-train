import * as THREE from 'three';
import { audio } from './audio';
import {
  AMMO_BOX_CONFIG,
  AMMO_EFFECTS,
  AMMO_TYPES,
  ARTILLERY_CONFIG,
  AUTO_DEPART_DELAY,
  AttachmentId,
  BELT_CONFIG,
  CART_CONFIG,
  COLORS,
  DifficultyId,
  FOG_DENSITY,
  FOG_UNIFORMS,
  HEAVY_ARMOR_HP,
  LANTERN_FOG_SCALES,
  LIGHT_ARMOR_HP,
  MACHINE_CONFIG,
  MAG_TIERS,
  MAX_FOG_BEAMS,
  MAX_FOG_FLARES,
  SAFE_ZONE_BONUS_PER_PLAYER,
  SPECIAL_AMMO_ORDER,
  SPIKES_DAMAGE,
  SPIKES_MAX_HP,
  SPIKES_SELF_DAMAGE,
  SPOTLIGHT_CART_CONFIG,
  STATION_STALL_ITEMS,
  TESLA_CART_CONFIG,
  THROWABLE_ORDER,
  THROWABLE_PHYSICS,
  THROWABLES,
  TRADER_CONFIG,
  TURRET_CONFIG,
  ThrowableId,
  UPGRADES,
  WEAPONS,
  WeaponId,
  ZOMBIE_TYPES,
  ZombieTypeId,
  buildWaveSpawnQueue,
  canMountWeaponOnTurret,
  generateStopForWave,
  getAmmoCrateCap,
  getThrowableCrateCap,
  getWaveSpawnInterval,
  isCityBoulevardStop,
  isCityShelterStop,
  isSafeZoneStop,
  isWallLocation,
  pickZombieSpawnForWave,
} from './config';
import { createDamageNumberSystem, DamageNumberKind } from './damageNumbers';
import { createInputManager, parseInteractAction } from './input';
import {
  AmmoTypeId,
  BeltMagSlot,
  CartDefenseSide,
  GameState,
  GunData,
  HandSide,
  HolsterSlot,
  HudSnapshot,
  MagLocation,
  PedestalId,
  RACK_SLOTS,
  REMOVER_PAD_COUNT,
  RackSlot,
  SIDE_SHELF_SLOT_COUNT,
  ZombieData,
  addAmmoToShelves,
  addThrowableToShelves,
  advanceStopSchedule,
  awardTurretKillCash,
  buildHudSnapshot,
  consumeAmmoFromShelves,
  consumeThrowableFromShelves,
  findSideShelfSlotForAmmo,
  findSideShelfSlotForThrowable,
  gameState,
  getAttachmentScrapRefund,
  getEffectiveDamageForGun,
  getEffectiveFireInterval,
  getEffectiveSpreadForGun,
  getFirstFreeHolster,
  getFirstFreeMagSlot,
  getFirstFreeRackSlot,
  getFirstFreeSideShelfSlot,
  getFreeHands,
  getGunAtLocation,
  getGunAttachmentIds,
  getGunInHand,
  getGunInHolster,
  getLoadedMagForGun,
  getMagAtLocation,
  getMagInHand,
  getMagLocForShelfSlot,
  getMagRounds,
  getOfferCost,
  getPrimaryGun,
  getRepairCost,
  getShelfSlotFromMagLoc,
  getTurretLocationForPedestal,
  gunNeedsAttachment,
  hasAmmoOnShelf,
  hasThrowableOnShelf,
  isHandEmpty,
  isRackLocation,
  isShelfMagLocation,
  isTurretLocation,
  advanceTraderSchedule,
  dispenseAmmoMachine,
  dispenseGrenadeMachine,
  getTraderForWave,
  popMagRounds,
  pushMagRounds,
  resetGameState,
  rollSafeZoneOffers,
  rollShopOffers,
  setGunAttachment,
  setMagRoundsFromSnap,
  syncTotalsFromShelves,
} from './state';
import { computeThrowVelocity, createVfxSystem } from './vfx';
import { createWeaponSystem } from './weapons';
import { createWorld } from './world';
import { createZombieManager } from './zombies';
import { createAvatarSystem, type RemoteFlashlightRay } from './avatars';
import {
  BeltItemSnap,
  HeldItemSnap,
  NetAckEvent,
  NetThrowableSnap,
  NetWorldSnapshot,
  PlayerPose,
  SharedGunSnap,
  SharedMagSnap,
  SharedPedestalSnap,
  createNetManager,
  encodeGunAttachments,
  serializeGunSnap,
  serializeMagSnap,
} from './net';

export interface GameEngine {
  startDesktopPlay: () => void;
  enterVR: (options?: { autoStart?: boolean }) => Promise<void>;
  restartGame: () => void;
  setDifficulty: (difficulty: DifficultyId) => void;
  setPlayerName: (name: string) => void;
  startNextWave: () => void;
  reload: () => void;
  toggleMute: () => void;
  togglePointerLock: () => void;
  hostRoom: (name?: string) => Promise<string | null>;
  joinRoom: (code: string, name?: string) => Promise<boolean>;
  leaveRoom: () => Promise<void>;
  dispose: () => void;
}

const _raycaster = new THREE.Raycaster();
const _muzzleWorld = new THREE.Vector3();
const _hitPoint = new THREE.Vector3();
const _pelletDir = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _sideAxis = new THREE.Vector3();
const _perpUp = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _handPos = new THREE.Vector3();
const _leftHandPos = new THREE.Vector3();
const _rightHandPos = new THREE.Vector3();
const _slotPos = new THREE.Vector3();
const _magWellPos = new THREE.Vector3();
const _ammoBoxPos = new THREE.Vector3();
const _scrapPos = new THREE.Vector3();
const _leverPos = new THREE.Vector3();
const _bayonetTip = new THREE.Vector3();
const _flashOrigin = new THREE.Vector3();
const _flashDir = new THREE.Vector3();
const _burstOrigin = new THREE.Vector3();
const _burstDir = new THREE.Vector3();
const _zombiePos = new THREE.Vector3();
const _throwVel = new THREE.Vector3();
const _boltStart = new THREE.Vector3();
const _boltEnd = new THREE.Vector3();
const _splashPos = new THREE.Vector3();
const _removerPos = new THREE.Vector3();
const _gunWorldPos = new THREE.Vector3();

const SHELF_SLOT_RADIUS = 0.22;
const TOP_GRAB_OFFSET_Y = 0.145;
const _artyMuzzlePos = new THREE.Vector3();
const _artyTargetPos = new THREE.Vector3();
const _teslaArcTargets: THREE.Vector3[] = [];
const HAND_RELOAD_RADIUS = 0.36;
const REMOVER_GUN_RADIUS = 0.28;
const REMOVER_PAD_RADIUS = 0.16;
const REMOVER_INSTALL_RADIUS = 0.42;
const ATTACH_TO_GUN_RADIUS = 0.24;

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function createGameEngine(
  container: HTMLElement,
  onHudSnapshot: (snapshot: HudSnapshot) => void,
): GameEngine {
  const isSoftwareGl = detectSoftwareGl();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.setSize(
    container.clientWidth || window.innerWidth,
    container.clientHeight || window.innerHeight,
  );
  renderer.shadowMap.enabled = false;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.skyFog);
  scene.fog = new THREE.FogExp2(COLORS.skyFog, FOG_DENSITY);

  const camera = new THREE.PerspectiveCamera(
    72,
    (container.clientWidth || window.innerWidth) /
      (container.clientHeight || window.innerHeight),
    0.05,
    260,
  );
  camera.rotation.order = 'YXZ';

  const cameraRig = new THREE.Group();
  cameraRig.position.set(0, CART_CONFIG.deckY, 0);
  cameraRig.add(camera);
  scene.add(cameraRig);

  // Minimal Quest 3 friendly lighting: 1 HemisphereLight + 1 non-shadow DirectionalLight
  const hemiLight = new THREE.HemisphereLight(0x4c689c, 0x151822, 1.0);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0xaec8ff, 0.85);
  moonLight.position.set(8, 14, 6);
  moonLight.castShadow = false;
  scene.add(moonLight);

  const world = createWorld(scene);
  (scene.fog as THREE.FogExp2).color.copy(world.fogColor);
  (scene.background as THREE.Color).copy(world.fogColor);
  hemiLight.color.copy(world.hemiLightColor);
  hemiLight.groundColor.copy(world.hemiGroundColor);
  moonLight.color.copy(world.moonLightColor);
  moonLight.position.copy(world.moonLightPosition);
  const initLights = world.getLightIntensities();
  hemiLight.intensity = initLights.hemi;
  moonLight.intensity = initLights.moon;
  const weapons = createWeaponSystem(scene);
  const zombies = createZombieManager(scene);
  const damageNumbers = createDamageNumberSystem(scene);
  const vfx = createVfxSystem(scene);
  const avatars = createAvatarSystem(scene);
  const net = createNetManager();

  // Single shared Quest-3-safe 4x B&W thermal IR render target for upgraded sniper scope
  const scopeTarget = new THREE.WebGLRenderTarget(192, 192, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
    stencilBuffer: false,
  });
  scopeTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;
  const scopeCamera = new THREE.PerspectiveCamera(18, 1.0, 0.12, 240);
  const _scopeOrigin = new THREE.Vector3();
  const _scopeQuat = new THREE.Quaternion();

  weapons.attachToDesktopCamera(camera);

  let dirtyHud = true;
  let hudTimer = 0;
  let railClackAccum = 0;
  let zombieStepTimer = 0.45;
  let zombieGroanTimer = 2.8;
  let lastHoveredInteractable: THREE.Object3D | null = null;

  const emitHudNow = () => {
    dirtyHud = false;
    hudTimer = 0;
    const snap = buildHudSnapshot(gameState);
    snap.mpRole = net.role;
    snap.mpRoomCode = net.roomCode;
    snap.mpStatus = net.status;
    snap.mpError = net.error;
    snap.mpPlayers = net.getPlayerListForHud();
    snap.mpRooms = net.getRoomsForHud();
    onHudSnapshot(snap);
  };
  const ensureStationStallsForPlayerCount = () => {
    const needed = gameState.playerCount >= 3 ? 2 : 1;
    let added = false;
    while (gameState.stationStalls.length < needed) {
      gameState.stationStalls.push(STATION_STALL_ITEMS.map(() => false));
      added = true;
    }
    return added;
  };

  net.setOnStatusChange(() => {
    if (net.role === 'host') {
      gameState.playerCount = Math.max(1, Math.min(4, net.connectedCount)) as 1 | 2 | 3 | 4;
      const added = ensureStationStallsForPlayerCount();
      if (added) {
        if (gameState.phase === 'station') {
          world.refreshStationStalls(gameState);
        }
        publishHostSnapshot(true);
      }
    }
    emitHudNow();
  });

  const _poseHeadPos = new THREE.Vector3();
  const _poseHeadQuat = new THREE.Quaternion();
  const _poseLeftPos = new THREE.Vector3();
  const _poseLeftQuat = new THREE.Quaternion();
  const _poseRightPos = new THREE.Vector3();
  const _poseRightQuat = new THREE.Quaternion();
  const _fxStart = new THREE.Vector3();
  const _fxEnd = new THREE.Vector3();

  let lastAppliedPhase: GameState['phase'] = gameState.phase;
  let lastAppliedWave = gameState.wave;
  let lastAppliedTruckDispatched = false;
  let lastAppliedShopKey = '';
  let lastAppliedStationKey = '';
  let lastAppliedSafeZoneKey = '';
  let lastAppliedRemoteSnap: NetWorldSnapshot | null = null;
  let hostDebugJumpSeq = 0;
  let lastAppliedDebugJumpSeq = 0;
  let prevDriveDistClient = 0;

  // RTDB strips null entries from arrays (turning sparse arrays into plain objects or undefined)
  const readSlotAt = <T,>(
    container: Array<T | null> | Record<string, T | null> | null | undefined,
    idx: number,
  ): T | null => {
    if (!container) return null;
    if (Array.isArray(container)) return container[idx] ?? null;
    const v = (container as Record<string, T | null>)[String(idx)];
    return v ?? null;
  };
  const readBoolArray = (
    container: boolean[] | Record<string, boolean> | null | undefined,
    minLen = 0,
  ): boolean[] => {
    if (Array.isArray(container)) return container.map((v) => Boolean(v));
    if (!container || typeof container !== 'object') {
      return Array.from({ length: minLen }, () => false);
    }
    const keys = Object.keys(container)
      .map((k) => Number(k))
      .filter((n) => Number.isInteger(n) && n >= 0);
    const maxIdx = keys.length > 0 ? Math.max(...keys) : -1;
    const len = Math.max(minLen, maxIdx + 1);
    const out: boolean[] = Array.from({ length: len }, () => false);
    for (const k of keys) {
      out[k] = Boolean((container as Record<string, boolean>)[String(k)]);
    }
    return out;
  };

  // Per-slot monotonic revisions (host-authoritative) prevent concurrent grab/move duplication
  const hostSlotRevs: Record<string, number> = {};
  const lastHostSlotJson: Record<string, string> = {};
  const remoteSlotRevs: Record<string, number> = {};
  let nextClientOpId = 1;

  interface PendingSlotOp {
    opId: number;
    slotKey: string;
    expectedRev: number;
    sentAtMs: number;
    sourceOpId?: number;
    rollback: () => void;
  }
  const pendingSlotOps = new Map<number, PendingSlotOp>();
  const slotOpInFlight = new Map<string, number>();
  // Track which pending opId originated the item currently held in each hand (for grab->place race safety)
  const handSourceOpId: Record<HandSide, number | null> = {
    'hand-left': null,
    'hand-right': null,
  };
  const placedSlotBySourceOp = new Map<number, string>();
  const pendingShelfAmmoDeltas: Array<{ ammoType: AmmoTypeId; delta: number; lastSentMs: number }> =
    Array.from({ length: SIDE_SHELF_SLOT_COUNT }, () => ({
      ammoType: 'standard' as AmmoTypeId,
      delta: 0,
      lastSentMs: 0,
    }));

  const getHostSlotRev = (key: string): number => hostSlotRevs[key] ?? 0;
  const bumpHostSlotRev = (key: string): number => {
    const next = (hostSlotRevs[key] ?? 0) + 1;
    hostSlotRevs[key] = next;
    return next;
  };
  const getExpectedRev = (key: string): number => remoteSlotRevs[key] ?? 0;

  const remoteTurretTargets: Record<PedestalId, { yaw: number; pitch: number; has: boolean }> = {
    front: { yaw: TURRET_CONFIG.baseYaw.front, pitch: -0.05, has: false },
    left: { yaw: TURRET_CONFIG.baseYaw.left, pitch: -0.05, has: false },
    right: { yaw: TURRET_CONFIG.baseYaw.right, pitch: -0.05, has: false },
  };

  // Canonical JSON helper so Firebase RTDB reordered object keys never trigger fake diff-watcher echoes
  const stableJson = (value: unknown): string => {
    if (value === null || value === undefined) return 'null';
    if (typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return `[${value.map((v) => stableJson(v)).join(',')}]`;
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(',')}}`;
  };

  const computeSharedSlotJsonMap = (): Record<string, string> => {
    const out: Record<string, string> = {};
    for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
      out[`shelf:${i}`] = JSON.stringify(gameState.sideShelfSlots[i] ?? null);
      const m = getMagAtLocation(gameState, getMagLocForShelfSlot(i));
      out[`shelfMag:${i}`] = JSON.stringify(m ? serializeMagSnap(m) : null);
    }
    for (const slot of RACK_SLOTS) {
      const g = getGunAtLocation(gameState, slot);
      out[`rack:${slot}`] = JSON.stringify(g ? serializeGunSnap(g, gameState) : null);
    }
    for (const pid of ['front', 'left', 'right'] as const) {
      const ped = gameState.pedestals[pid];
      const g =
        ped.hasTurret && ped.turretGunId !== null
          ? gameState.guns.find((item) => item.id === ped.turretGunId)
          : undefined;
      out[`pedestal:${pid}`] = JSON.stringify({
        hasTurret: Boolean(ped.hasTurret),
        gun: g ? serializeGunSnap(g, gameState) : null,
      });
    }
    out.artillery = JSON.stringify(gameState.artilleryBox ?? null);
    const rGun = getGunAtLocation(gameState, 'remover');
    out.removerGun = JSON.stringify(rGun ? serializeGunSnap(rGun, gameState) : null);
    for (let i = 0; i < REMOVER_PAD_COUNT; i++) {
      out[`removerPad:${i}`] = JSON.stringify(gameState.removerAttachments[i] ?? null);
    }
    const sGun = getGunAtLocation(gameState, 'scrap');
    out.scrapGun = JSON.stringify(sGun ? serializeGunSnap(sGun, gameState) : null);
    const sMag = getMagAtLocation(gameState, 'scrap');
    out.scrapMag = JSON.stringify(sMag ? serializeMagSnap(sMag) : null);
    out.scrapAtt = JSON.stringify(gameState.scrapAttachment ?? null);
    return out;
  };

  const refreshHostSlotRevs = () => {
    if (net.role !== 'host') return;
    const nowMap = computeSharedSlotJsonMap();
    for (const [k, v] of Object.entries(nowMap)) {
      if (lastHostSlotJson[k] !== undefined && lastHostSlotJson[k] !== v) {
        bumpHostSlotRev(k);
      }
      lastHostSlotJson[k] = v;
    }
  };

  const publishHostSnapshot = (force = false) => {
    if (net.role !== 'host') return;
    refreshHostSlotRevs();
    net.publishSnapshot(gameState, force, hostSlotRevs, hostDebugJumpSeq);
  };

  // Per-slot grace timers + last-synced JSON caches prevent echo loops & stale-snapshot flicker
  const SHARED_SYNC_GRACE_MS = 900;
  const lastShelfJson: string[] = Array.from({ length: SIDE_SHELF_SLOT_COUNT }, () => 'null');
  const shelfGraceUntil: number[] = Array.from({ length: SIDE_SHELF_SLOT_COUNT }, () => 0);
  const lastShelfMagJson: string[] = Array.from({ length: SIDE_SHELF_SLOT_COUNT }, () => 'null');
  const shelfMagGraceUntil: number[] = Array.from({ length: SIDE_SHELF_SLOT_COUNT }, () => 0);
  const lastShelfMagSentMs: number[] = Array.from({ length: SIDE_SHELF_SLOT_COUNT }, () => 0);
  const lastShelfMagKey: string[] = Array.from({ length: SIDE_SHELF_SLOT_COUNT }, () => 'null');
  let clientPredThrowCounter = 0;
  const clientPredThrowExpires = new Map<number, number>();
  let lastArtilleryJson = 'null';
  let artilleryGraceUntil = 0;
  const lastRackJson: Record<RackSlot, string> = {
    'rack-0': 'null',
    'rack-1': 'null',
    'rack-2': 'null',
    'rack-3': 'null',
  };
  const rackGraceUntil: Record<RackSlot, number> = {
    'rack-0': 0,
    'rack-1': 0,
    'rack-2': 0,
    'rack-3': 0,
  };
  const lastPedestalJson: Record<PedestalId, string> = {
    front: 'null',
    left: 'null',
    right: 'null',
  };
  const pedestalGraceUntil: Record<PedestalId, number> = {
    front: 0,
    left: 0,
    right: 0,
  };
  let lastRemoverGunJson = 'null';
  let removerGunGraceUntil = 0;
  const lastRemoverPadJson: string[] = Array.from({ length: REMOVER_PAD_COUNT }, () => 'null');
  const removerPadGraceUntil: number[] = Array.from({ length: REMOVER_PAD_COUNT }, () => 0);
  let lastScrapGunJson = 'null';
  let scrapGunGraceUntil = 0;
  let lastScrapMagJson = 'null';
  let scrapMagGraceUntil = 0;
  let lastScrapAttJson = 'null';
  let scrapAttGraceUntil = 0;
  let hasInitialSharedSync = false;

  const _remoteFlashRays: RemoteFlashlightRay[] = Array.from(
    { length: MAX_FOG_BEAMS },
    () => ({
      origin: new THREE.Vector3(),
      dir: new THREE.Vector3(0, 0, -1),
    }),
  );

  const getShelfMagSnap = (idx: number): SharedMagSnap | null => {
    const m = getMagAtLocation(gameState, getMagLocForShelfSlot(idx));
    return m ? serializeMagSnap(m) : null;
  };

  const applySharedMagAtLoc = (
    loc: MagLocation,
    snap: SharedMagSnap | null,
  ) => {
    const existing = getMagAtLocation(gameState, loc);
    if (!snap) {
      if (existing) {
        gameState.magazines = gameState.magazines.filter((m) => m.id !== existing.id);
      }
      return;
    }
    if (existing) {
      setMagRoundsFromSnap(existing, snap.ammo, snap.maxAmmo, snap.ammoType, snap.rounds);
      return;
    }
    const created: (typeof gameState.magazines)[number] = {
      id: gameState.nextMagId++,
      ammo: 0,
      maxAmmo: snap.maxAmmo,
      ammoType: snap.ammoType,
      location: loc,
      refillAccum: 0,
    };
    setMagRoundsFromSnap(created, snap.ammo, snap.maxAmmo, snap.ammoType, snap.rounds);
    gameState.magazines.push(created);
  };

  const applySharedShelfMag = (idx: number, snap: SharedMagSnap | null) => {
    applySharedMagAtLoc(getMagLocForShelfSlot(idx), snap);
  };

  const applyRemoteThrowables = (list: NetThrowableSnap[] | undefined) => {
    const nowMs = performance.now();
    // Preserve brief local predicted throws (negative id) until host confirms or timeout expires
    const keptPreds = gameState.activeThrowables.filter((t) => {
      if (t.id >= 0) return false;
      const exp = clientPredThrowExpires.get(t.id) ?? 0;
      if (nowMs >= exp) {
        clientPredThrowExpires.delete(t.id);
        return false;
      }
      const matchedByHost =
        Array.isArray(list) &&
        list.some(
          (r) =>
            r.t === t.type &&
            Math.hypot(r.x - t.x, r.z - t.z) < 3.5,
        );
      if (matchedByHost) {
        clientPredThrowExpires.delete(t.id);
        return false;
      }
      return true;
    });

    const synced: typeof gameState.activeThrowables = Array.isArray(list)
      ? list.map((r) => ({
          id: r.id,
          type: r.t,
          stage: r.st,
          x: r.x,
          y: r.y,
          z: r.z,
          vx: r.vx,
          vy: r.vy,
          vz: r.vz,
          timer: r.tm,
          maxTimer: r.mtm,
          tickTimer: 0,
        }))
      : [];

    gameState.activeThrowables = [...synced, ...keptPreds];
  };

  const resetClientSharedCaches = () => {
    hasInitialSharedSync = false;
    clientPredThrowExpires.clear();
    pendingSlotOps.clear();
    slotOpInFlight.clear();
    placedSlotBySourceOp.clear();
    handSourceOpId['hand-left'] = null;
    handSourceOpId['hand-right'] = null;
    for (const k of Object.keys(remoteSlotRevs)) delete remoteSlotRevs[k];
    for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
      lastShelfJson[i] = JSON.stringify(gameState.sideShelfSlots[i] ?? null);
      shelfGraceUntil[i] = 0;
      pendingShelfAmmoDeltas[i].delta = 0;
      pendingShelfAmmoDeltas[i].lastSentMs = 0;
      const mSnap = getShelfMagSnap(i);
      lastShelfMagJson[i] = JSON.stringify(mSnap);
      lastShelfMagKey[i] = mSnap ? `${mSnap.ammoType}:${mSnap.maxAmmo}` : 'null';
      shelfMagGraceUntil[i] = 0;
      lastShelfMagSentMs[i] = 0;
    }
    lastArtilleryJson = JSON.stringify(gameState.artilleryBox ?? null);
    artilleryGraceUntil = 0;
    for (const slot of RACK_SLOTS) {
      const g = getGunAtLocation(gameState, slot);
      lastRackJson[slot] = JSON.stringify(g ? serializeGunSnap(g, gameState) : null);
      rackGraceUntil[slot] = 0;
    }
    for (const pid of ['front', 'left', 'right'] as const) {
      const ped = gameState.pedestals[pid];
      const g =
        ped.hasTurret && ped.turretGunId !== null
          ? gameState.guns.find((item) => item.id === ped.turretGunId)
          : undefined;
      lastPedestalJson[pid] = JSON.stringify({
        hasTurret: Boolean(ped.hasTurret),
        gun: g ? serializeGunSnap(g, gameState) : null,
      });
      pedestalGraceUntil[pid] = 0;
    }
    const rGun = getGunAtLocation(gameState, 'remover');
    lastRemoverGunJson = JSON.stringify(rGun ? serializeGunSnap(rGun, gameState) : null);
    removerGunGraceUntil = 0;
    for (let i = 0; i < REMOVER_PAD_COUNT; i++) {
      lastRemoverPadJson[i] = JSON.stringify(gameState.removerAttachments[i] ?? null);
      removerPadGraceUntil[i] = 0;
    }
    const sGun = getGunAtLocation(gameState, 'scrap');
    lastScrapGunJson = JSON.stringify(sGun ? serializeGunSnap(sGun, gameState) : null);
    scrapGunGraceUntil = 0;
    const sMag = getMagAtLocation(gameState, 'scrap');
    lastScrapMagJson = JSON.stringify(sMag ? serializeMagSnap(sMag) : null);
    scrapMagGraceUntil = 0;
    lastScrapAttJson = JSON.stringify(gameState.scrapAttachment ?? null);
    scrapAttGraceUntil = 0;
  };

  const applySharedGunAtLocation = (
    loc: GunData['location'],
    snap: SharedGunSnap | null,
  ): number | null => {
    const existing = getGunAtLocation(gameState, loc);
    if (!snap) {
      if (existing) {
        if (existing.loadedMagId !== null) {
          gameState.magazines = gameState.magazines.filter((m) => m.id !== existing.loadedMagId);
        }
        gameState.guns = gameState.guns.filter((g) => g.id !== existing.id);
        if (gameState.activeGunId === existing.id) {
          gameState.activeGunId = gameState.guns[0]?.id ?? 0;
        }
      }
      return null;
    }

    // Fast path: if the same weapon type is already mounted, update attachments & loaded mag in-place
    // so turret recoil / barrel spin / gun rig object stays smooth without flicker
    if (existing && existing.weaponId === snap.weaponId) {
      existing.hasLaser = snap.hasLaser;
      existing.hasReflex = snap.hasReflex;
      existing.hasExtendedBarrel = snap.hasExtendedBarrel;
      existing.hasFlashlight = snap.hasFlashlight;
      existing.hasBayonet = snap.hasBayonet;
      existing.hasQuickMag = snap.hasQuickMag;
      if (snap.internalAmmo !== undefined) existing.internalAmmo = snap.internalAmmo;
      if (snap.internalAmmoType !== undefined) existing.internalAmmoType = snap.internalAmmoType;

      if (!snap.loadedMag) {
        if (existing.loadedMagId !== null) {
          gameState.magazines = gameState.magazines.filter((m) => m.id !== existing.loadedMagId);
          existing.loadedMagId = null;
        }
      } else {
        const curMag =
          existing.loadedMagId !== null
            ? gameState.magazines.find((m) => m.id === existing.loadedMagId)
            : undefined;
        if (curMag && curMag.maxAmmo === snap.loadedMag.maxAmmo) {
          setMagRoundsFromSnap(
            curMag,
            snap.loadedMag.ammo,
            snap.loadedMag.maxAmmo,
            snap.loadedMag.ammoType,
            snap.loadedMag.rounds,
          );
        } else {
          if (curMag) {
            gameState.magazines = gameState.magazines.filter((m) => m.id !== curMag.id);
          }
          const createdId = gameState.nextMagId++;
          const created: (typeof gameState.magazines)[number] = {
            id: createdId,
            ammo: 0,
            maxAmmo: snap.loadedMag.maxAmmo,
            ammoType: snap.loadedMag.ammoType,
            location: 'gun',
            refillAccum: 0,
          };
          setMagRoundsFromSnap(
            created,
            snap.loadedMag.ammo,
            snap.loadedMag.maxAmmo,
            snap.loadedMag.ammoType,
            snap.loadedMag.rounds,
          );
          gameState.magazines.push(created);
          existing.loadedMagId = createdId;
        }
      }
      return existing.id;
    }

    if (existing) {
      if (existing.loadedMagId !== null) {
        gameState.magazines = gameState.magazines.filter((m) => m.id !== existing.loadedMagId);
      }
      gameState.guns = gameState.guns.filter((g) => g.id !== existing.id);
    }

    let loadedMagId: number | null = null;
    if (snap.loadedMag) {
      loadedMagId = gameState.nextMagId++;
      const created: (typeof gameState.magazines)[number] = {
        id: loadedMagId,
        ammo: 0,
        maxAmmo: snap.loadedMag.maxAmmo,
        ammoType: snap.loadedMag.ammoType,
        location: 'gun',
        refillAccum: 0,
      };
      setMagRoundsFromSnap(
        created,
        snap.loadedMag.ammo,
        snap.loadedMag.maxAmmo,
        snap.loadedMag.ammoType,
        snap.loadedMag.rounds,
      );
      gameState.magazines.push(created);
    }

    const newGunId = gameState.nextGunId++;
    gameState.guns.push({
      id: newGunId,
      weaponId: snap.weaponId,
      location: loc,
      loadedMagId,
      hasLaser: snap.hasLaser,
      hasReflex: snap.hasReflex,
      hasExtendedBarrel: snap.hasExtendedBarrel,
      hasFlashlight: snap.hasFlashlight,
      hasBayonet: snap.hasBayonet,
      hasQuickMag: snap.hasQuickMag,
      cooldownTimer: 0,
      burstRemaining: 0,
      burstTimer: 0,
      meleeCooldown: 0,
      ...(snap.internalAmmo !== undefined ? { internalAmmo: snap.internalAmmo } : {}),
      ...(snap.internalAmmoType !== undefined
        ? { internalAmmoType: snap.internalAmmoType }
        : {}),
    });
    return newGunId;
  };

  const applySharedRackGun = (slot: RackSlot, snap: SharedGunSnap | null) => {
    applySharedGunAtLocation(slot, snap);
  };

  const applySharedPedestal = (pid: PedestalId, snap: SharedPedestalSnap | null) => {
    const ped = gameState.pedestals[pid];
    const loc = getTurretLocationForPedestal(pid);
    if (!snap || !snap.hasTurret) {
      ped.hasTurret = false;
      ped.turretGunId = null;
      ped.turretTargetZombieId = null;
      ped.turretBurstRemaining = 0;
      applySharedGunAtLocation(loc, null);
      return;
    }
    const wasTurret = ped.hasTurret;
    ped.hasTurret = true;
    remoteTurretTargets[pid].yaw = snap.yaw;
    remoteTurretTargets[pid].pitch = snap.pitch;
    remoteTurretTargets[pid].has = true;
    if (!wasTurret) {
      ped.turretYaw = snap.yaw;
      ped.turretPitch = snap.pitch;
    }
    ped.turretTargetZombieId = snap.targetId ?? null;
    ped.turretGunId = applySharedGunAtLocation(loc, snap.gun ?? null);
  };

  const registerClientSlotOp = (
    slotKey: string,
    rollback: () => void,
    sourceOpId?: number,
  ): { opId: number; expectedRev: number } => {
    const opId = nextClientOpId++;
    const expectedRev = getExpectedRev(slotKey);
    pendingSlotOps.set(opId, {
      opId,
      slotKey,
      expectedRev,
      sentAtMs: performance.now(),
      sourceOpId,
      rollback,
    });
    slotOpInFlight.set(slotKey, opId);
    if (sourceOpId !== undefined) {
      placedSlotBySourceOp.set(sourceOpId, slotKey);
    }
    return { opId, expectedRev };
  };

  const clearSlotGrace = (slotKey: string) => {
    if (slotKey.startsWith('shelf:')) {
      const i = Number(slotKey.slice(6));
      if (i >= 0 && i < SIDE_SHELF_SLOT_COUNT) shelfGraceUntil[i] = 0;
    } else if (slotKey.startsWith('shelfMag:')) {
      const i = Number(slotKey.slice(9));
      if (i >= 0 && i < SIDE_SHELF_SLOT_COUNT) shelfMagGraceUntil[i] = 0;
    } else if (slotKey.startsWith('rack:')) {
      const slot = slotKey.slice(5) as RackSlot;
      if (slot in rackGraceUntil) rackGraceUntil[slot] = 0;
    } else if (slotKey.startsWith('pedestal:')) {
      const pid = slotKey.slice(9) as PedestalId;
      if (pid in pedestalGraceUntil) pedestalGraceUntil[pid] = 0;
    } else if (slotKey === 'artillery') {
      artilleryGraceUntil = 0;
    } else if (slotKey === 'removerGun') {
      removerGunGraceUntil = 0;
    } else if (slotKey.startsWith('removerPad:')) {
      const i = Number(slotKey.slice(11));
      if (i >= 0 && i < REMOVER_PAD_COUNT) removerPadGraceUntil[i] = 0;
    } else if (slotKey === 'scrapGun') {
      scrapGunGraceUntil = 0;
    } else if (slotKey === 'scrapMag') {
      scrapMagGraceUntil = 0;
    } else if (slotKey === 'scrapAtt') {
      scrapAttGraceUntil = 0;
    }
  };

  const applyRemoteSnapshot = (snap: NetWorldSnapshot, dt: number) => {
    const prevPhase = lastAppliedPhase;
    const phaseChanged = snap.phase !== lastAppliedPhase;
    const waveChanged = snap.wave !== lastAppliedWave;
    lastAppliedPhase = snap.phase;
    lastAppliedWave = snap.wave;

    // On restart/derail returning to the station, wipe clients' gear just like the host
    if (phaseChanged && snap.phase === 'station' && prevPhase !== 'title') {
      zombies.clearAll(gameState);
      damageNumbers.clear();
      vfx.clear();
      resetGameState(gameState);
      resetClientSharedCaches();
      lastAppliedShopKey = '';
      lastAppliedStationKey = '';
      lastAppliedSafeZoneKey = '';
      lastAppliedTruckDispatched = false;
    }

    const triggeredDebugJump =
      typeof snap.debugJumpSeq === 'number' && snap.debugJumpSeq > lastAppliedDebugJumpSeq;
    if (triggeredDebugJump) {
      lastAppliedDebugJumpSeq = snap.debugJumpSeq!;
      resetClientSharedCaches();
      grantPersonalStop27Loadout();
      audio.playRoundClear();
    }

    gameState.difficulty = snap.difficulty;
    gameState.playerCount = snap.playerCount;
    gameState.wave = snap.wave;
    gameState.cash = snap.cash;
    gameState.kills = snap.kills;
    gameState.headshots = snap.headshots;
    gameState.cartHp = snap.cartHp;
    gameState.maxCartHp = snap.maxCartHp;
    gameState.waveTotalZombies = snap.waveTotalZombies;
    gameState.waveSpawnedZombies = snap.waveSpawnedZombies;
    gameState.overdriveActiveDrive = snap.overdriveActiveDrive;
    gameState.stationDeparting = snap.stationDeparting;
    gameState.autoDepartTimer = snap.autoDepartTimer;
    gameState.inSafeZone = snap.inSafeZone;
    gameState.inCityBoulevard = snap.inCityBoulevard;
    gameState.inCityShelter = snap.inCityShelter;
    gameState.safeZoneTradersOpen = snap.safeZoneTradersOpen;
    gameState.upgrades = { ...snap.upgrades };
    gameState.stops = snap.stops.map((s) => ({ left: s.left, right: s.right }));
    gameState.traderSchedule = snap.traderSchedule.map((e) => ({ ...e }));
    gameState.activeTraderType = snap.activeTraderType;
    gameState.truckSide = snap.truckSide;
    gameState.hasTeslaCart = snap.hasTeslaCart;
    gameState.teslaEnabled = snap.teslaEnabled;
    gameState.teslaOnCooldown = snap.teslaOnCooldown;
    gameState.hasArtilleryCart = snap.hasArtilleryCart;
    gameState.artilleryEnabled = snap.artilleryEnabled;
    // Record authoritative host slot revisions
    if (snap.slotRevs && typeof snap.slotRevs === 'object') {
      for (const [k, v] of Object.entries(snap.slotRevs)) {
        if (typeof v === 'number') remoteSlotRevs[k] = v;
      }
    }

    const nowMs = performance.now();
    // Apply side shelves using RTDB-safe reader and canonical local JSON caches
    let shelfChanged = false;
    for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
      if (nowMs < shelfGraceUntil[i]) continue;
      const raw = readSlotAt(snap.sideShelfSlots, i);
      const incoming = raw ? { ...raw } : null;
      const localNow = gameState.sideShelfSlots[i] ?? null;
      if (stableJson(incoming) !== stableJson(localNow)) {
        const pendingDelta = pendingShelfAmmoDeltas[i].delta;
        if (
          incoming &&
          incoming.kind === 'ammo' &&
          !incoming.isMachine &&
          pendingDelta < 0 &&
          incoming.id === pendingShelfAmmoDeltas[i].ammoType
        ) {
          incoming.amount = Math.max(0, incoming.amount + pendingDelta);
          gameState.sideShelfSlots[i] = incoming;
        } else {
          if (!incoming || incoming.kind !== 'ammo' || incoming.isMachine) {
            pendingShelfAmmoDeltas[i].delta = 0;
          }
          gameState.sideShelfSlots[i] = incoming;
        }
        shelfChanged = true;
      }
      lastShelfJson[i] = JSON.stringify(gameState.sideShelfSlots[i] ?? null);
    }
    if (shelfChanged || !hasInitialSharedSync) {
      syncTotalsFromShelves(gameState);
    }

    // Apply shelf magazines using RTDB-safe reader and local serializer cache
    for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
      if (nowMs < shelfMagGraceUntil[i]) continue;
      const incoming = readSlotAt(snap.shelfMags, i);
      const localSnap = getShelfMagSnap(i);
      if (stableJson(incoming) !== stableJson(localSnap)) {
        const prevMag = getMagAtLocation(gameState, getMagLocForShelfSlot(i));
        const shouldTick =
          Boolean(prevMag) &&
          Boolean(incoming) &&
          prevMag!.maxAmmo === incoming!.maxAmmo &&
          incoming!.ammo > prevMag!.ammo;
        applySharedShelfMag(i, incoming);
        if (shouldTick) {
          audio.playAmmoTick();
        }
      }
      const afterSnap = getShelfMagSnap(i);
      lastShelfMagJson[i] = JSON.stringify(afterSnap);
      lastShelfMagKey[i] = afterSnap ? `${afterSnap.ammoType}:${afterSnap.maxAmmo}` : 'null';
    }

    if (nowMs >= artilleryGraceUntil) {
      const nextArtillery = snap.artilleryBox ? { ...snap.artilleryBox } : null;
      gameState.artilleryBox = nextArtillery;
      lastArtilleryJson = JSON.stringify(nextArtillery);
    }

    applyRemoteThrowables(snap.activeThrowables);

    if (snap.rackGuns) {
      for (const slot of RACK_SLOTS) {
        if (nowMs < rackGraceUntil[slot]) continue;
        const incoming = snap.rackGuns[slot] ?? null;
        const curG = getGunAtLocation(gameState, slot);
        const curSnap = curG ? serializeGunSnap(curG, gameState) : null;
        if (stableJson(incoming) !== stableJson(curSnap)) {
          applySharedRackGun(slot, incoming);
        }
        const afterG = getGunAtLocation(gameState, slot);
        lastRackJson[slot] = JSON.stringify(afterG ? serializeGunSnap(afterG, gameState) : null);
      }
    }

    // Sync turret pedestals (base + mounted gun + loaded mag + smooth aim targets)
    if (snap.pedestals) {
      for (const pid of ['front', 'left', 'right'] as const) {
        const pSnap = snap.pedestals[pid] ?? null;
        if (pSnap && pSnap.hasTurret) {
          remoteTurretTargets[pid].yaw = pSnap.yaw;
          remoteTurretTargets[pid].pitch = pSnap.pitch;
          remoteTurretTargets[pid].has = true;
          gameState.pedestals[pid].turretTargetZombieId = pSnap.targetId ?? null;
        } else {
          remoteTurretTargets[pid].has = false;
        }
        if (nowMs < pedestalGraceUntil[pid]) {
          continue;
        }
        const curPed = gameState.pedestals[pid];
        const curG =
          curPed.hasTurret && curPed.turretGunId !== null
            ? gameState.guns.find((item) => item.id === curPed.turretGunId)
            : undefined;
        const curStateObj = {
          hasTurret: Boolean(curPed.hasTurret),
          gun: curG ? serializeGunSnap(curG, gameState) : null,
        };
        const incomingStateObj = {
          hasTurret: Boolean(pSnap?.hasTurret),
          gun: pSnap?.gun ?? null,
        };
        if (stableJson(incomingStateObj) !== stableJson(curStateObj)) {
          applySharedPedestal(pid, pSnap);
        }
        const afterPed = gameState.pedestals[pid];
        const afterG =
          afterPed.hasTurret && afterPed.turretGunId !== null
            ? gameState.guns.find((item) => item.id === afterPed.turretGunId)
            : undefined;
        lastPedestalJson[pid] = JSON.stringify({
          hasTurret: Boolean(afterPed.hasTurret),
          gun: afterG ? serializeGunSnap(afterG, gameState) : null,
        });
      }
    }

    // Sync Mod Remover docked gun & 6 attachment pads
    if (nowMs >= removerGunGraceUntil) {
      const rGun = snap.removerGun ?? null;
      const curRGun = getGunAtLocation(gameState, 'remover');
      const curRSnap = curRGun ? serializeGunSnap(curRGun, gameState) : null;
      if (stableJson(rGun) !== stableJson(curRSnap)) {
        applySharedGunAtLocation('remover', rGun);
      }
      const afterRGun = getGunAtLocation(gameState, 'remover');
      lastRemoverGunJson = JSON.stringify(afterRGun ? serializeGunSnap(afterRGun, gameState) : null);
    }
    for (let i = 0; i < REMOVER_PAD_COUNT; i++) {
      if (nowMs < removerPadGraceUntil[i]) continue;
      const att = readSlotAt(snap.removerAttachments, i);
      gameState.removerAttachments[i] = att;
      lastRemoverPadJson[i] = JSON.stringify(att);
    }

    // Sync Scrap/Unload Tray items
    if (nowMs >= scrapGunGraceUntil) {
      const sGun = snap.scrapGun ?? null;
      const curSGun = getGunAtLocation(gameState, 'scrap');
      const curSSnap = curSGun ? serializeGunSnap(curSGun, gameState) : null;
      if (stableJson(sGun) !== stableJson(curSSnap)) {
        applySharedGunAtLocation('scrap', sGun);
      }
      const afterSGun = getGunAtLocation(gameState, 'scrap');
      lastScrapGunJson = JSON.stringify(afterSGun ? serializeGunSnap(afterSGun, gameState) : null);
    }
    if (nowMs >= scrapMagGraceUntil) {
      const sMag = snap.scrapMag ?? null;
      const curSMag = getMagAtLocation(gameState, 'scrap');
      const curSMagSnap = curSMag ? serializeMagSnap(curSMag) : null;
      if (stableJson(sMag) !== stableJson(curSMagSnap)) {
        applySharedMagAtLoc('scrap', sMag);
      }
      const afterSMag = getMagAtLocation(gameState, 'scrap');
      lastScrapMagJson = JSON.stringify(afterSMag ? serializeMagSnap(afterSMag) : null);
    }
    if (nowMs >= scrapAttGraceUntil) {
      const sAtt = snap.scrapAttachment ?? null;
      gameState.scrapAttachment = sAtt;
      lastScrapAttJson = JSON.stringify(sAtt);
    }

    hasInitialSharedSync = true;
    gameState.hasSpotlightCart = snap.hasSpotlightCart;
    gameState.hasRailMap = snap.hasRailMap;
    gameState.hasOverdrive = snap.hasOverdrive;
    gameState.hasAttachmentRemover = Boolean(snap.hasAttachmentRemover);
    gameState.spotlightYaw = snap.spotlightYaw;
    gameState.cartArmor = {
      left: { ...snap.cartArmor.left },
      right: { ...snap.cartArmor.right },
      front: { ...snap.cartArmor.front },
    };
    gameState.cartSpikes = {
      left: { ...snap.cartSpikes.left },
      right: { ...snap.cartSpikes.right },
      front: { ...snap.cartSpikes.front },
    };

    if (phaseChanged || waveChanged) {
      gameState.phase = snap.phase;
      if (snap.phase === 'station') {
        world.hideGameOverPanel();
        world.resetTruck();
        world.syncObstacles(gameState);
        world.resetStation(gameState);
        audio.setWindIntensity(0.08);
      } else if (snap.phase === 'driving') {
        world.hideGameOverPanel();
        world.resetTruck();
        prevDriveDistClient = 0;
        railClackAccum = 0;
        gameState.driveDistanceTraveled = 0;
        gameState.driveTimer = snap.driveTimer;
      } else if (snap.phase === 'wave') {
        world.hideGameOverPanel();
        world.hideStation();
        world.syncObstacles(gameState);
        if (!snap.truckDispatched) world.resetTruck();
        audio.setWindIntensity(0.15);
      } else if (snap.phase === 'shop') {
        world.hideGameOverPanel();
        world.hideStation();
        world.syncObstacles(gameState);
        audio.playRoundClear();
        if (snap.inSafeZone) audio.playCashDing();
        if (snap.inCityShelter) {
          audio.playBlastDoor(true);
          audio.setWindIntensity(0.06);
        } else {
          audio.setWindIntensity(0.08);
        }
      } else if (snap.phase === 'gameover') {
        audio.setWindIntensity(0.08);
        input.exitPointerLock();
        if (gameState.inVR) world.showGameOverPanel(gameState, camera);
      }
      dirtyHud = true;
    } else {
      gameState.phase = snap.phase;
    }

    if (snap.phase === 'driving') {
      const driveDur = snap.overdriveActiveDrive
        ? CART_CONFIG.overdriveDuration
        : CART_CONFIG.driveDuration;
      gameState.driveTimer = Math.max(gameState.driveTimer, snap.driveTimer);
      const t = Math.min(1, gameState.driveTimer / driveDur);
      const targetDist = CART_CONFIG.driveDistanceM * (0.5 - 0.5 * Math.cos(Math.PI * t));
      const dZ = Math.max(0, targetDist - prevDriveDistClient);
      prevDriveDistClient = targetDist;
      gameState.driveDistanceTraveled = targetDist;
      gameState.driveDeltaZ = dZ;
      gameState.odometerM += dZ;
      gameState.driveSpeed = dt > 0 ? dZ / dt : snap.driveSpeed;
    } else {
      gameState.driveTimer = 0;
      gameState.driveSpeed = 0;
      gameState.driveDeltaZ = 0;
      prevDriveDistClient = 0;
    }

    // Truck arrival / shop board sync
    if (snap.truckDispatched && !lastAppliedTruckDispatched) {
      world.triggerTruckArrival(snap.truckSide, snap.phase === 'shop');
      audio.playTruckArrive();
    } else if (!snap.truckDispatched && lastAppliedTruckDispatched) {
      world.resetTruck();
    }
    lastAppliedTruckDispatched = snap.truckDispatched;
    gameState.truckDispatched = snap.truckDispatched;
    if (snap.phase === 'shop' && snap.activeTraderType && snap.truckDispatched) {
      world.openTruckShop(snap.truckSide);
    }

    const normStalls: boolean[][] = Array.isArray(snap.stationStalls)
      ? snap.stationStalls.map((r) => readBoolArray(r as any, STATION_STALL_ITEMS.length))
      : snap.stationStalls && typeof snap.stationStalls === 'object'
        ? Object.keys(snap.stationStalls)
            .map((k) => Number(k))
            .filter((n) => Number.isInteger(n) && n >= 0)
            .sort((a, b) => a - b)
            .map((k) => readBoolArray((snap.stationStalls as any)[k], STATION_STALL_ITEMS.length))
        : [];
    const stationKey = JSON.stringify(normStalls);
    if (stationKey !== lastAppliedStationKey) {
      lastAppliedStationKey = stationKey;
      gameState.stationStalls = normStalls;
      ensureStationStallsForPlayerCount();
      world.refreshStationStalls(gameState);
    }

    const normSold = readBoolArray(snap.soldOffers, (snap.shopOffers ?? []).length);
    const shopKey = JSON.stringify({
      o: snap.shopOffers ?? [],
      s: normSold,
      t: snap.activeTraderType,
    });
    if (shopKey !== lastAppliedShopKey) {
      lastAppliedShopKey = shopKey;
      gameState.shopOffers = (snap.shopOffers ?? []).slice();
      gameState.soldOffers = normSold;
      world.refreshShopBoard(gameState);
    }

    const normSzLeft = readBoolArray(
      snap.safeZoneSoldLeft,
      (snap.safeZoneOffersLeft ?? []).length,
    );
    const normSzRight = readBoolArray(
      snap.safeZoneSoldRight,
      (snap.safeZoneOffersRight ?? []).length,
    );
    const szKey = JSON.stringify({
      lo: snap.safeZoneOffersLeft ?? [],
      ls: normSzLeft,
      ro: snap.safeZoneOffersRight ?? [],
      rs: normSzRight,
    });
    if (szKey !== lastAppliedSafeZoneKey) {
      lastAppliedSafeZoneKey = szKey;
      gameState.safeZoneOffersLeft = (snap.safeZoneOffersLeft ?? []).slice();
      gameState.safeZoneSoldLeft = normSzLeft;
      gameState.safeZoneOffersRight = (snap.safeZoneOffersRight ?? []).slice();
      gameState.safeZoneSoldRight = normSzRight;
      if (snap.inSafeZone) world.refreshSafeZoneBoards(gameState);
    }

    dirtyHud = true;
  };

  const beginWave = (waveNum: number) => {
    gameState.wave = waveNum;
    gameState.autoDepartTimer = 0;
    gameState.inCityBoulevard = isCityBoulevardStop(waveNum);
    gameState.inCityShelter = isCityShelterStop(waveNum);

    if (isSafeZoneStop(waveNum)) {
      gameState.phase = 'shop';
      gameState.inSafeZone = true;
      gameState.safeZoneTradersOpen = true;
      gameState.activeTraderType = null;
      gameState.truckDispatched = false;
      gameState.waveSpawnQueue = [];
      gameState.waveTotalZombies = 0;
      gameState.waveSpawnedZombies = 0;
      gameState.driveSpeed = 0;
      gameState.driveDeltaZ = 0;
      gameState.driveDistanceTraveled = 0;
      if (!gameState.safeZoneBonusClaimed) {
        gameState.safeZoneBonusClaimed = true;
        gameState.cash += SAFE_ZONE_BONUS_PER_PLAYER * gameState.playerCount;
      }
      const rolled = rollSafeZoneOffers(gameState);
      gameState.safeZoneOffersLeft = rolled.left;
      gameState.safeZoneSoldLeft = rolled.left.map(() => false);
      gameState.safeZoneOffersRight = rolled.right;
      gameState.safeZoneSoldRight = rolled.right.map(() => false);
      world.resetTruck();
      world.refreshSafeZoneBoards(gameState);
      audio.playRoundClear();
      audio.playCashDing();
      emitHudNow();
      return;
    }

    if (isCityShelterStop(waveNum)) {
      gameState.phase = 'shop';
      gameState.inSafeZone = false;
      gameState.safeZoneTradersOpen = false;
      gameState.inCityShelter = true;
      gameState.autoDepartTimer = 0;
      gameState.activeTraderType = null;
      gameState.truckDispatched = false;
      gameState.shopOffers = [];
      gameState.soldOffers = [];
      gameState.waveSpawnQueue = [];
      gameState.waveTotalZombies = 0;
      gameState.waveSpawnedZombies = 0;
      gameState.waveSpawnTimer = 0;
      gameState.driveSpeed = 0;
      gameState.driveDeltaZ = 0;
      gameState.driveDistanceTraveled = 0;
      gameState.overdriveActiveDrive = false;
      gameState.teslaOnCooldown = false;
      gameState.artilleryCooldown = 0;
      gameState.artilleryFlareQueue = 0;
      gameState.artilleryFlareTimer = 0;
      gameState.hoveredPrompt = null;
      world.resetTruck();
      world.syncObstacles(gameState);
      audio.playRoundClear();
      audio.playBlastDoor(true);
      audio.setWindIntensity(0.06);
      emitHudNow();
      return;
    }

    gameState.inSafeZone = false;
    gameState.safeZoneTradersOpen = false;
    gameState.phase = 'wave';
    gameState.waveSpawnQueue = buildWaveSpawnQueue(
      waveNum,
      gameState.stops[0] ?? null,
      gameState.stops[1] ?? null,
      gameState.playerCount,
    );
    gameState.waveTotalZombies = gameState.waveSpawnQueue.length;
    gameState.waveSpawnedZombies = 0;
    gameState.waveSpawnTimer = 0.4;
    gameState.driveSpeed = 0;
    gameState.driveDeltaZ = 0;
    gameState.driveDistanceTraveled = 0;
    gameState.overdriveActiveDrive = false;
    gameState.truckDispatched = false;
    gameState.teslaOnCooldown = false;
    gameState.artilleryCooldown = 0;
    gameState.artilleryFlareQueue = 0;
    gameState.artilleryFlareTimer = 0;
    gameState.hoveredPrompt = null;
    world.syncObstacles(gameState);
    audio.setWindIntensity(0.15);
    dirtyHud = true;
  };

  const startNewRun = () => {
    zombies.clearAll(gameState);
    damageNumbers.clear();
    vfx.clear();
    world.hideGameOverPanel();
    world.resetTruck();
    resetGameState(gameState);
    ensureStationStallsForPlayerCount();
    world.syncObstacles(gameState);
    gameState.phase = 'station';
    gameState.stationDeparting = false;
    gameState.unarmedWarningTimer = 0;
    world.resetStation(gameState);
    FOG_UNIFORMS.uFogScale.value = 1.0;
    for (let i = 0; i < MAX_FOG_BEAMS; i++) {
      FOG_UNIFORMS.uBeamParams.value[i].w = 0;
    }
    for (let i = 0; i < MAX_FOG_FLARES; i++) {
      FOG_UNIFORMS.uFlareParams.value[i].y = 0;
    }
    audio.setWindIntensity(0.08);
    if (net.role === 'host') {
      publishHostSnapshot(true);
    }
    emitHudNow();
  };

  const grantPersonalStop27Loadout = () => {
    // Replace ONLY personal guns/mags (hands, holsters, belt); leave all shared train slots untouched
    const sharedGunIds = new Set<number>();
    const sharedMagIds = new Set<number>();
    for (const g of gameState.guns) {
      if (
        g.location === 'rack-0' ||
        g.location === 'rack-1' ||
        g.location === 'rack-2' ||
        g.location === 'rack-3' ||
        g.location === 'remover' ||
        g.location === 'scrap' ||
        isTurretLocation(g.location)
      ) {
        sharedGunIds.add(g.id);
        if (g.loadedMagId !== null) sharedMagIds.add(g.loadedMagId);
      }
    }
    for (const m of gameState.magazines) {
      if (m.location === 'scrap' || isShelfMagLocation(m.location)) {
        sharedMagIds.add(m.id);
      }
    }
    gameState.guns = gameState.guns.filter((g) => sharedGunIds.has(g.id));
    gameState.magazines = gameState.magazines.filter((m) => sharedMagIds.has(m.id));
    gameState.heldBoxes = { 'hand-left': null, 'hand-right': null };
    gameState.heldAttachments = { 'hand-left': null, 'hand-right': null };
    gameState.heldDeployables = { 'hand-left': null, 'hand-right': null };
    gameState.heldThrowables = { 'hand-left': null, 'hand-right': null };
    gameState.beltThrowables = { 'belt-0': null, 'belt-1': null, 'belt-2': null };

    const addPersonalGun = (
      weaponId: GameState['guns'][number]['weaponId'],
      location: GameState['guns'][number]['location'],
      magCap: GameState['magazines'][number]['maxAmmo'],
      ammoType: AmmoTypeId,
    ): number => {
      const gunId = gameState.nextGunId++;
      const cfg = WEAPONS[weaponId];
      let loadedMagId: number | null = null;
      if (!cfg.isMelee) {
        const magId = gameState.nextMagId++;
        gameState.magazines.push({
          id: magId,
          ammo: magCap,
          maxAmmo: magCap,
          ammoType,
          location: 'gun',
          refillAccum: 0,
        });
        loadedMagId = magId;
      }
      gameState.guns.push({
        id: gunId,
        weaponId,
        location,
        loadedMagId,
        hasLaser: !cfg.isMelee,
        hasReflex: !cfg.isMelee,
        hasExtendedBarrel: !cfg.isMelee && !cfg.onlySightAttachment,
        hasFlashlight: !cfg.isMelee && !cfg.onlySightAttachment,
        hasBayonet: !cfg.isMelee && !cfg.noBayonet && !cfg.onlySightAttachment,
        hasQuickMag: !cfg.isMelee && !cfg.onlySightAttachment,
        cooldownTimer: 0,
        burstRemaining: 0,
        burstTimer: 0,
        meleeCooldown: 0,
      });
      return gunId;
    };

    const primaryId = addPersonalGun(
      'minigun',
      gameState.inVR ? 'hand-right' : 'holster-right',
      200,
      'explosive',
    );
    addPersonalGun(
      'sniper',
      gameState.inVR ? 'hand-left' : 'holster-left',
      50,
      'ap',
    );

    const beltTypes: AmmoTypeId[] = ['standard', 'explosive', 'toxic'];
    (['belt-0', 'belt-1', 'belt-2'] as const).forEach((slot, idx) => {
      gameState.magazines.push({
        id: gameState.nextMagId++,
        ammo: 100,
        maxAmmo: 100,
        ammoType: beltTypes[idx],
        location: slot,
        refillAccum: 0,
      });
    });

    gameState.activeGunId = primaryId;
    gameState.magSize = 200;
    gameState.ammo = 200;
    gameState.desktopAmmoType = 'explosive';
    gameState.desktopThrowable = 'frag';
    gameState.playerHp = gameState.maxPlayerHp;
    gameState.unarmedWarningTimer = 0;
  };

  const debugJumpToStop27 = () => {
    if (net.role === 'client') {
      // Never mutate shared shelves/racks/pedestals locally on clients — ask the host to run it!
      net.sendEvent({
        type: 'debugJump',
        from: net.playerId,
        ts: Date.now(),
      });
      return;
    }
    zombies.clearAll(gameState);
    damageNumbers.clear();
    vfx.clear();
    world.hideGameOverPanel();
    world.resetTruck();
    world.hideStation();
    resetGameState(gameState);

    gameState.cash = 999999;
    gameState.cartHp = gameState.maxCartHp;
    gameState.playerHp = gameState.maxPlayerHp;
    gameState.upgrades.lantern = 2;
    gameState.hasTeslaCart = true;
    gameState.teslaEnabled = true;
    gameState.teslaOnCooldown = false;
    gameState.hasArtilleryCart = true;
    gameState.artilleryEnabled = true;
    gameState.artilleryBox = { id: 'frag', amount: 20 };
    gameState.hasSpotlightCart = true;
    gameState.hasRailMap = true;
    gameState.hasOverdrive = true;
    gameState.overdriveCooldownWaves = 0;
    gameState.hasAttachmentRemover = true;
    gameState.stationDeparting = false;
    gameState.unarmedWarningTimer = 0;

    for (const side of ['left', 'right', 'front'] as const) {
      gameState.cartArmor[side] = {
        tier: 'heavy',
        hp: HEAVY_ARMOR_HP,
        maxHp: HEAVY_ARMOR_HP,
      };
      gameState.cartSpikes[side] = {
        hp: SPIKES_MAX_HP,
        maxHp: SPIKES_MAX_HP,
      };
    }

    // Build stop schedule starting at Stop 27 (Stop 30 Safe Zone is 3 stops ahead!)
    gameState.stops = [];
    for (let w = 27; w <= 30; w++) {
      gameState.stops.push(
        generateStopForWave(w, gameState.stops.slice(-3), gameState.playerCount),
      );
    }
    // Guarantee a weapons trader at Stop 28 (before Stop 30 Safe Zone)
    gameState.traderSchedule = [
      { wave: 28, type: 'weapons' },
      { wave: 29, type: 'ammo' },
    ];

    const addModdedGun = (
      weaponId: GameState['guns'][number]['weaponId'],
      location: GameState['guns'][number]['location'],
      magCap: GameState['magazines'][number]['maxAmmo'],
      ammoType: AmmoTypeId,
    ): number => {
      const gunId = gameState.nextGunId++;
      const cfg = WEAPONS[weaponId];
      let loadedMagId: number | null = null;
      if (!cfg.isMelee) {
        const magId = gameState.nextMagId++;
        gameState.magazines.push({
          id: magId,
          ammo: magCap,
          maxAmmo: magCap,
          ammoType,
          location: 'gun',
          refillAccum: 0,
        });
        loadedMagId = magId;
      }
      gameState.guns.push({
        id: gunId,
        weaponId,
        location,
        loadedMagId,
        hasLaser: !cfg.isMelee,
        hasReflex: !cfg.isMelee,
        hasExtendedBarrel: !cfg.isMelee && !cfg.onlySightAttachment,
        hasFlashlight: !cfg.isMelee && !cfg.onlySightAttachment,
        hasBayonet: !cfg.isMelee && !cfg.noBayonet && !cfg.onlySightAttachment,
        hasQuickMag: !cfg.isMelee && !cfg.onlySightAttachment,
        cooldownTimer: 0,
        burstRemaining: 0,
        burstTimer: 0,
        meleeCooldown: 0,
      });
      return gunId;
    };

    // Loaded hands, holsters, rack & 2 flank auto-turrets
    const primaryId = addModdedGun(
      'minigun',
      gameState.inVR ? 'hand-right' : 'holster-right',
      200,
      'explosive',
    );
    addModdedGun(
      'sniper',
      gameState.inVR ? 'hand-left' : 'holster-left',
      50,
      'ap',
    );
    addModdedGun('shotgun', 'rack-0', 30, 'freeze');
    addModdedGun('rifle', 'rack-1', 50, 'shock');
    addModdedGun('chainsaw', 'rack-2', 10, 'standard');

    const leftTurretGunId = addModdedGun('lmg', 'turret-left', 100, 'ap');
    gameState.pedestals.left = {
      ...gameState.pedestals.left,
      hasTurret: true,
      turretGunId: leftTurretGunId,
      turretYaw: TURRET_CONFIG.baseYaw.left,
      turretPitch: 0,
    };
    const rightTurretGunId = addModdedGun('lmg', 'turret-right', 100, 'ap');
    gameState.pedestals.right = {
      ...gameState.pedestals.right,
      hasTurret: true,
      turretGunId: rightTurretGunId,
      turretYaw: TURRET_CONFIG.baseYaw.right,
      turretPitch: 0,
    };

    // Extra belt mags
    const beltTypes: AmmoTypeId[] = ['standard', 'explosive', 'toxic'];
    (['belt-0', 'belt-1', 'belt-2'] as const).forEach((slot, idx) => {
      gameState.magazines.push({
        id: gameState.nextMagId++,
        ammo: 100,
        maxAmmo: 100,
        ammoType: beltTypes[idx],
        location: slot,
        refillAccum: 0,
      });
    });

    // Full side shelves with XL ammo & throwable boxes
    gameState.sideShelfSlots = [
      { kind: 'ammo', id: 'standard', amount: 800, large: true },
      { kind: 'ammo', id: 'explosive', amount: 800, large: true },
      { kind: 'ammo', id: 'ap', amount: 800, large: true },
      { kind: 'ammo', id: 'freeze', amount: 800, large: true },
      { kind: 'ammo', id: 'shock', amount: 800, large: true },
      { kind: 'ammo', id: 'toxic', amount: 800, large: true },
      { kind: 'throwable', id: 'frag', amount: 20, large: true },
      { kind: 'throwable', id: 'shock', amount: 20, large: true },
      { kind: 'throwable', id: 'flare', amount: 20, large: true },
      { kind: 'throwable', id: 'freeze', amount: 20, large: true },
    ];
    syncTotalsFromShelves(gameState);

    gameState.activeGunId = primaryId;
    gameState.magSize = 200;
    gameState.ammo = 200;
    gameState.desktopAmmoType = 'explosive';
    gameState.desktopThrowable = 'frag';
    hostDebugJumpSeq += 1;
    beginWave(27);
    audio.playRoundClear();
    emitHudNow();
  };

  const reloadTurretMagDesktop = (pid: PedestalId): boolean => {
    const ped = gameState.pedestals[pid];
    if (!ped.hasTurret || ped.turretGunId === null) return false;
    const gun = gameState.guns.find((g) => g.id === ped.turretGunId);
    if (!gun) return false;
    const desiredType = gameState.desktopAmmoType;
    let mag = getLoadedMagForGun(gameState, gun);

    if (!mag) {
      // Attach the largest spare magazine not currently inside another gun
      const spares = gameState.magazines
        .filter((m) => m.location !== 'gun')
        .sort((a, b) => b.maxAmmo - a.maxAmmo);
      if (spares.length === 0) {
        audio.playErrorBuzz();
        return false;
      }
      mag = spares[0];
      mag.location = 'gun';
      gun.loadedMagId = mag.id;
      audio.playMagIn();
      emitHudNow();
      return true;
    }

    if (mag.ammo >= mag.maxAmmo) return true;
    const reserve =
      desiredType === 'standard'
        ? gameState.standardAmmo
        : gameState.specialAmmo[desiredType];
    if (reserve <= 0) {
      audio.playErrorBuzz();
      return false;
    }
    const need = mag.maxAmmo - mag.ammo;
    const take = consumeAmmoFromShelves(gameState, desiredType, need);
    if (take <= 0) return false;
    pushMagRounds(mag, desiredType, take);
    audio.playMagIn();
    emitHudNow();
    return true;
  };

  const reload = () => {
    if (gameState.inVR) return;
    if (gameState.phase === 'title' || gameState.phase === 'gameover') return;
    // If aiming at a turret base with a gun on desktop, R reloads the turret's magazine
    if (lastHoveredInteractable) {
      const hoveredAction = parseInteractAction(lastHoveredInteractable);
      if (hoveredAction?.startsWith('turret:')) {
        const pid = hoveredAction.slice(7) as PedestalId;
        if (gameState.pedestals[pid]?.turretGunId !== null) {
          reloadTurretMagDesktop(pid);
          return;
        }
      }
    }
    // Desktop Revolver cylinder reload (VR reloads by dipping the revolver into any ammo box)
    const gun = getPrimaryGun(gameState);
    if (!gun) return;
    const cfg = WEAPONS[gun.weaponId];
    if (!cfg.usesInternalCylinder) return;
    const maxRounds = cfg.magSize;
    const desiredType = gameState.desktopAmmoType;
    const current = gun.internalAmmo ?? 0;
    const currentType = gun.internalAmmoType ?? 'standard';
    if (current >= maxRounds && currentType === desiredType) return;
    const reserve =
      desiredType === 'standard'
        ? gameState.standardAmmo
        : gameState.specialAmmo[desiredType];
    if (reserve <= 0) {
      audio.playErrorBuzz();
      return;
    }
    // Switching ammo types returns remaining rounds to old reserve
    if (current > 0 && currentType !== desiredType) {
      if (currentType === 'standard' || hasAmmoOnShelf(gameState, currentType)) {
        addAmmoToShelves(gameState, currentType, current);
      }
      gun.internalAmmo = 0;
    }
    const have = gun.internalAmmo ?? 0;
    const need = maxRounds - have;
    const take = consumeAmmoFromShelves(gameState, desiredType, need);
    if (take <= 0) return;
    gun.internalAmmo = have + take;
    gun.internalAmmoType = desiredType;
    audio.playMagIn();
    emitHudNow();
  };

  const buyStationItem = (
    stallIdx: number,
    itemIdx: number,
    preferredHand?: HandSide,
  ) => {
    if (gameState.phase !== 'station') return;
    const reject = () => {
      audio.playErrorBuzz();
      world.triggerStationError(stallIdx, itemIdx);
      weapons.triggerHandShake(preferredHand ?? 'hand-right');
    };
    ensureStationStallsForPlayerCount();
    const stallRow = gameState.stationStalls[stallIdx];
    const item = STATION_STALL_ITEMS[itemIdx];
    if (!stallRow || !item || stallRow[itemIdx]) {
      reject();
      return;
    }
    const cost =
      item.kind === 'weapon'
        ? WEAPONS[item.weaponId].price
        : MAG_TIERS[item.capacity].price;
    if (gameState.cash < cost) {
      reject();
      return;
    }

    if (item.kind === 'weapon') {
      let targetLoc: HandSide | HolsterSlot;
      if (gameState.inVR) {
        if (!preferredHand || !isHandEmpty(gameState, preferredHand)) {
          reject();
          return;
        }
        targetLoc = preferredHand;
      } else {
        targetLoc = getFirstFreeHolster(gameState) ?? 'holster-left';
      }
      const cfg = WEAPONS[item.weaponId];
      const newGunId = gameState.nextGunId++;
      gameState.guns.push({
        id: newGunId,
        weaponId: item.weaponId,
        location: targetLoc,
        loadedMagId: null,
        hasLaser: false,
        hasReflex: false,
        hasExtendedBarrel: false,
        hasFlashlight: false,
        hasBayonet: false,
        hasQuickMag: false,
        cooldownTimer: 0,
        burstRemaining: 0,
        burstTimer: 0,
        meleeCooldown: 0,
        ...(cfg.usesInternalCylinder
          ? {
              internalAmmo: 0,
              internalAmmoType: 'standard' as AmmoTypeId,
              internalRefillAccum: 0,
            }
          : {}),
      });
      if (!gameState.inVR) {
        gameState.activeGunId = newGunId;
      }
      gameState.cash -= cost;
      stallRow[itemIdx] = true;
      gameState.unarmedWarningTimer = 0;
      audio.playCashDing();
      world.refreshStationStalls(gameState);
      if (net.role === 'client') {
        net.sendEvent({
          type: 'buyStation',
          from: net.playerId,
          stallIdx,
          itemIdx,
          spent: cost,
          ts: Date.now(),
        });
      } else {
        publishHostSnapshot(true);
      }
      emitHudNow();
      return;
    }

    // 10 round magazine
    let targetLoc: MagLocation;
    if (gameState.inVR) {
      if (!preferredHand || !isHandEmpty(gameState, preferredHand)) {
        reject();
        return;
      }
      targetLoc = preferredHand;
    } else {
      const freeSlot = getFirstFreeMagSlot(gameState);
      if (!freeSlot) {
        reject();
        return;
      }
      targetLoc = freeSlot;
    }
    gameState.cash -= cost;
    stallRow[itemIdx] = true;
    gameState.magazines.push({
      id: gameState.nextMagId++,
      ammo: 0,
      maxAmmo: item.capacity,
      ammoType: 'standard',
      location: targetLoc,
      refillAccum: 0,
    });
    audio.playCashDing();
    world.refreshStationStalls(gameState);
    if (net.role === 'client') {
      net.sendEvent({
        type: 'buyStation',
        from: net.playerId,
        stallIdx,
        itemIdx,
        spent: cost,
        ts: Date.now(),
      });
    } else {
      publishHostSnapshot(true);
    }
    emitHudNow();
  };

  const buyOfferFromList = (
    offers: GameState['shopOffers'],
    sold: boolean[],
    offerIndex: number,
    preferredHand: HandSide | undefined,
    onReject: () => void,
    onRefresh: () => void,
  ) => {
    if (gameState.phase !== 'shop') return;
    const rejectBuy = () => {
      audio.playErrorBuzz();
      onReject();
      weapons.triggerHandShake(preferredHand ?? 'hand-right');
    };

    const offer = offers[offerIndex];
    if (!offer || sold[offerIndex]) {
      rejectBuy();
      return;
    }
    const cost = getOfferCost(gameState, offer);
    if (offer.kind === 'ammoMachine') {
      if (gameState.cash < cost) {
        rejectBuy();
        return;
      }
      if (gameState.inVR) {
        if (!preferredHand || !isHandEmpty(gameState, preferredHand)) {
          rejectBuy();
          return;
        }
        gameState.cash -= cost;
        gameState.heldBoxes[preferredHand] = {
          kind: 'ammo',
          id: offer.ammoType,
          amount: 1,
          originSlot: null,
          large: true,
          isMachine: true,
        };
      } else {
        const freeSlot = getFirstFreeSideShelfSlot(gameState);
        if (freeSlot === -1) {
          rejectBuy();
          return;
        }
        gameState.cash -= cost;
        gameState.sideShelfSlots[freeSlot] = {
          kind: 'ammo',
          id: offer.ammoType,
          amount: 1,
          large: true,
          isMachine: true,
        };
      }
      sold[offerIndex] = true;
      audio.playCashDing();
      audio.playMachineDispense();
      onRefresh();
      emitHudNow();
      return;
    }
    if (offer.kind === 'grenadeMachine') {
      if (gameState.cash < cost) {
        rejectBuy();
        return;
      }
      if (gameState.inVR) {
        if (!preferredHand || !isHandEmpty(gameState, preferredHand)) {
          rejectBuy();
          return;
        }
        gameState.cash -= cost;
        gameState.heldBoxes[preferredHand] = {
          kind: 'throwable',
          id: 'frag',
          amount: 1,
          originSlot: null,
          large: true,
          isMachine: true,
        };
      } else {
        const freeSlot = getFirstFreeSideShelfSlot(gameState);
        if (freeSlot === -1) {
          rejectBuy();
          return;
        }
        gameState.cash -= cost;
        gameState.sideShelfSlots[freeSlot] = {
          kind: 'throwable',
          id: 'frag',
          amount: 1,
          large: true,
          isMachine: true,
        };
      }
      sold[offerIndex] = true;
      audio.playCashDing();
      audio.playMachineDispense();
      onRefresh();
      emitHudNow();
      return;
    }
    if (offer.kind === 'repair') {
      const missing = getRepairCost(gameState);
      if (missing <= 0 || gameState.cash < 1) {
        rejectBuy();
        return;
      }
      // $1 repairs 1 HP, prioritizing cart hull first, then armor plates, then spikes
      let budget = Math.min(missing, Math.floor(gameState.cash));
      const spent = budget;
      if (budget > 0 && gameState.cartHp < gameState.maxCartHp) {
        const take = Math.min(budget, gameState.maxCartHp - gameState.cartHp);
        gameState.cartHp += take;
        budget -= take;
      }
      for (const side of ['left', 'right', 'front'] as const) {
        if (budget <= 0) break;
        const arm = gameState.cartArmor[side];
        if (arm.tier !== 'none' && arm.hp > 0 && arm.hp < arm.maxHp) {
          const take = Math.min(budget, arm.maxHp - arm.hp);
          arm.hp += take;
          budget -= take;
        }
      }
      for (const side of ['left', 'right', 'front'] as const) {
        if (budget <= 0) break;
        const spk = gameState.cartSpikes[side];
        if (spk.maxHp > 0 && spk.hp > 0 && spk.hp < spk.maxHp) {
          const take = Math.min(budget, spk.maxHp - spk.hp);
          spk.hp += take;
          budget -= take;
        }
      }
      gameState.cash = Math.max(0, gameState.cash - spent);
      gameState.upgrades.repair += 1;
      // Only mark SOLD once everything is fully repaired
      if (getRepairCost(gameState) <= 0) {
        sold[offerIndex] = true;
      }
      audio.playCashDing();
      onRefresh();
      emitHudNow();
      return;
    }

    if (gameState.cash < cost) {
      rejectBuy();
      return;
    }

    if (offer.kind === 'revive') {
      if (gameState.downedTeammates <= 0) {
        rejectBuy();
        return;
      }
      gameState.cash -= cost;
      gameState.downedTeammates = Math.max(0, gameState.downedTeammates - 1);
      sold[offerIndex] = true;
      audio.playCashDing();
      onRefresh();
      emitHudNow();
      return;
    }

    if (offer.kind === 'upgrade') {
      const id = offer.upgradeId;
      const cfg = UPGRADES[id];
      if (gameState.upgrades[id] >= cfg.maxLevel) {
        rejectBuy();
        return;
      }
      gameState.cash -= cost;
      gameState.upgrades[id] += 1;
      sold[offerIndex] = true;
      audio.playCashDing();
      onRefresh();
      emitHudNow();
      return;
    }

    if (offer.kind === 'attachment') {
      if (gameState.inVR) {
        const heldGun = preferredHand ? getGunInHand(gameState, preferredHand) : undefined;
        if (heldGun && gunNeedsAttachment(heldGun, offer.attachmentId)) {
          setGunAttachment(heldGun, offer.attachmentId, true);
        } else if (preferredHand && isHandEmpty(gameState, preferredHand)) {
          gameState.heldAttachments[preferredHand] = {
            id: offer.attachmentId,
            originSlot: null,
          };
        } else {
          rejectBuy();
          return;
        }
      } else {
        const primary = getPrimaryGun(gameState);
        if (primary && gunNeedsAttachment(primary, offer.attachmentId)) {
          setGunAttachment(primary, offer.attachmentId, true);
        } else {
          const freeSlot = getFirstFreeSideShelfSlot(gameState);
          if (freeSlot === -1) {
            rejectBuy();
            return;
          }
          gameState.sideShelfSlots[freeSlot] = {
            kind: 'attachment',
            id: offer.attachmentId,
          };
        }
      }
      gameState.cash -= cost;
      sold[offerIndex] = true;
      audio.playCashDing();
      onRefresh();
      emitHudNow();
      return;
    }

    if (offer.kind === 'ammoCrate') {
      const isLarge = Boolean(offer.large);
      const rounds = getAmmoCrateCap(offer.ammoType, isLarge);
      if (gameState.inVR) {
        if (!preferredHand || !isHandEmpty(gameState, preferredHand)) {
          rejectBuy();
          return;
        }
        gameState.heldBoxes[preferredHand] = {
          kind: 'ammo',
          id: offer.ammoType,
          amount: rounds,
          originSlot: null,
          ...(isLarge ? { large: true } : {}),
        };
        syncTotalsFromShelves(gameState);
      } else {
        const leftover = addAmmoToShelves(
          gameState,
          offer.ammoType,
          rounds,
          -1,
          isLarge,
        );
        if (leftover >= rounds) {
          rejectBuy();
          return;
        }
      }
      gameState.cash -= cost;
      sold[offerIndex] = true;
      audio.playCashDing();
      onRefresh();
      emitHudNow();
      return;
    }

    if (offer.kind === 'throwableCrate') {
      const tType = offer.throwableType;
      const isLarge = Boolean(offer.large);
      const count = getThrowableCrateCap(tType, isLarge);
      if (gameState.inVR) {
        if (!preferredHand || !isHandEmpty(gameState, preferredHand)) {
          rejectBuy();
          return;
        }
        gameState.heldBoxes[preferredHand] = {
          kind: 'throwable',
          id: tType,
          amount: count,
          originSlot: null,
          ...(isLarge ? { large: true } : {}),
        };
        syncTotalsFromShelves(gameState);
      } else {
        const leftover = addThrowableToShelves(
          gameState,
          tType,
          count,
          -1,
          isLarge,
        );
        if (leftover >= count) {
          rejectBuy();
          return;
        }
      }
      if (
        !gameState.desktopThrowable ||
        gameState.throwableReserve[gameState.desktopThrowable] <= 0
      ) {
        gameState.desktopThrowable = tType;
      }
      gameState.cash -= cost;
      sold[offerIndex] = true;
      audio.playCashDing();
      onRefresh();
      emitHudNow();
      return;
    }

    if (offer.kind === 'deployable') {
      const depId = offer.deployableId;
      if (depId === 'teslaCart') {
        if (gameState.hasTeslaCart) {
          rejectBuy();
          return;
        }
        gameState.hasTeslaCart = true;
        gameState.teslaEnabled = true;
        gameState.teslaOnCooldown = false;
        gameState.cash -= cost;
        sold[offerIndex] = true;
        audio.playCashDing();
        audio.playMagIn();
        onRefresh();
        emitHudNow();
        return;
      }
      if (depId === 'artilleryCart') {
        if (gameState.hasArtilleryCart) {
          rejectBuy();
          return;
        }
        gameState.hasArtilleryCart = true;
        gameState.artilleryEnabled = true;
        gameState.artilleryCooldown = 0;
        gameState.artilleryFlareQueue = 0;
        gameState.artilleryFlareTimer = 0;
        gameState.cash -= cost;
        sold[offerIndex] = true;
        audio.playCashDing();
        audio.playMagIn();
        onRefresh();
        emitHudNow();
        return;
      }
      if (depId === 'spotlightCart') {
        if (gameState.hasSpotlightCart) {
          rejectBuy();
          return;
        }
        gameState.hasSpotlightCart = true;
        gameState.cash -= cost;
        sold[offerIndex] = true;
        audio.playCashDing();
        audio.playMagIn();
        onRefresh();
        emitHudNow();
        return;
      }
      if (depId === 'railMap') {
        if (gameState.hasRailMap) {
          rejectBuy();
          return;
        }
        gameState.hasRailMap = true;
        gameState.cash -= cost;
        sold[offerIndex] = true;
        audio.playCashDing();
        audio.playMagIn();
        onRefresh();
        emitHudNow();
        return;
      }
      if (depId === 'overdrive') {
        if (gameState.hasOverdrive) {
          rejectBuy();
          return;
        }
        gameState.hasOverdrive = true;
        gameState.cash -= cost;
        sold[offerIndex] = true;
        audio.playCashDing();
        audio.playMagIn();
        onRefresh();
        emitHudNow();
        return;
      }
      if (depId === 'attachmentRemover') {
        if (gameState.hasAttachmentRemover) {
          rejectBuy();
          return;
        }
        gameState.hasAttachmentRemover = true;
        gameState.cash -= cost;
        sold[offerIndex] = true;
        audio.playCashDing();
        audio.playMagIn();
        onRefresh();
        emitHudNow();
        return;
      }
      if (gameState.inVR) {
        if (!preferredHand || !isHandEmpty(gameState, preferredHand)) {
          rejectBuy();
          return;
        }
        gameState.heldDeployables[preferredHand] = depId;
      } else {
        // Desktop convenience: auto-install on first valid pedestal, bay, or side
        if (depId === 'turret') {
          const freePed = (['front', 'left', 'right'] as const).find(
            (p) => !gameState.pedestals[p].hasTurret,
          );
          if (!freePed) {
            rejectBuy();
            return;
          }
          const ped = gameState.pedestals[freePed];
          ped.hasTurret = true;
          ped.turretGunId = null;
          ped.turretYaw = TURRET_CONFIG.baseYaw[freePed];
          ped.turretPitch = 0;
          ped.turretTargetZombieId = null;
          ped.turretCooldown = 0;
          ped.turretBurstRemaining = 0;
          ped.turretBurstTimer = 0;
        } else if (depId === 'lightArmor') {
          const side = (['front', 'left', 'right'] as const).find(
            (s) =>
              gameState.cartArmor[s].tier === 'none' ||
              gameState.cartArmor[s].hp <= 0,
          );
          if (!side) {
            rejectBuy();
            return;
          }
          gameState.cartArmor[side] = {
            tier: 'light',
            hp: LIGHT_ARMOR_HP,
            maxHp: LIGHT_ARMOR_HP,
          };
        } else if (depId === 'heavyArmor') {
          const side = (['front', 'left', 'right'] as const).find(
            (s) =>
              !(
                gameState.cartArmor[s].tier === 'heavy' &&
                gameState.cartArmor[s].hp > 0
              ),
          );
          if (!side) {
            rejectBuy();
            return;
          }
          gameState.cartArmor[side] = {
            tier: 'heavy',
            hp: HEAVY_ARMOR_HP,
            maxHp: HEAVY_ARMOR_HP,
          };
        } else {
          const side = (['front', 'left', 'right'] as const).find(
            (s) => gameState.cartSpikes[s].hp <= 0,
          );
          if (!side) {
            rejectBuy();
            return;
          }
          gameState.cartSpikes[side] = {
            hp: SPIKES_MAX_HP,
            maxHp: SPIKES_MAX_HP,
          };
        }
      }
      gameState.cash -= cost;
      sold[offerIndex] = true;
      audio.playCashDing();
      onRefresh();
      emitHudNow();
      return;
    }

    if (offer.kind === 'weapon') {
      let targetLoc: HandSide | HolsterSlot;
      if (gameState.inVR) {
        if (!preferredHand || !isHandEmpty(gameState, preferredHand)) {
          rejectBuy();
          return;
        }
        targetLoc = preferredHand;
      } else {
        // Put new gun straight into active desktop view (move old gun to holster if free)
        targetLoc = getFirstFreeHolster(gameState) ?? 'holster-left';
      }

      const newGunId = gameState.nextGunId++;
      // Bought weapons arrive empty (no ammo clip included)
      gameState.guns.push({
        id: newGunId,
        weaponId: offer.weaponId,
        location: targetLoc,
        loadedMagId: null,
        hasLaser: false,
        hasReflex: false,
        hasExtendedBarrel: false,
        hasFlashlight: false,
        hasBayonet: false,
        hasQuickMag: false,
        cooldownTimer: 0,
        burstRemaining: 0,
        burstTimer: 0,
        meleeCooldown: 0,
      });
      if (!gameState.inVR) {
        gameState.activeGunId = newGunId;
      }
      gameState.cash -= cost;
      sold[offerIndex] = true;
      audio.playCashDing();
      onRefresh();
      emitHudNow();
      return;
    }

    // Holdable magazine (20/30/50/100/200) — strictly requires the triggering hand to be empty in VR
    let targetLoc: MagLocation;
    if (gameState.inVR) {
      if (!preferredHand || !isHandEmpty(gameState, preferredHand)) {
        rejectBuy();
        return;
      }
      targetLoc = preferredHand;
    } else {
      const freeSlot = getFirstFreeMagSlot(gameState);
      if (!freeSlot) {
        rejectBuy();
        return;
      }
      targetLoc = freeSlot;
    }

    gameState.cash -= cost;
    sold[offerIndex] = true;
    gameState.magazines.push({
      id: gameState.nextMagId++,
      ammo: 0,
      maxAmmo: offer.capacity,
      ammoType: 'standard',
      location: targetLoc,
      refillAccum: 0,
    });
    audio.playCashDing();
    onRefresh();
    emitHudNow();
  };

  const buyOffer = (offerIndex: number, preferredHand?: HandSide) => {
    const offer = gameState.shopOffers[offerIndex];
    const cashBefore = gameState.cash;
    buyOfferFromList(
      gameState.shopOffers,
      gameState.soldOffers,
      offerIndex,
      preferredHand,
      () => world.triggerOfferError(offerIndex),
      () => world.refreshShopBoard(gameState),
    );
    const spent = Math.max(0, cashBefore - gameState.cash);
    if (offer && (spent > 0 || gameState.soldOffers[offerIndex])) {
      if (net.role === 'client') {
        net.sendEvent({
          type: 'buy',
          from: net.playerId,
          list: 'truck',
          idx: offerIndex,
          spent,
          offer,
          sold: Boolean(gameState.soldOffers[offerIndex]),
          ts: Date.now(),
        });
      } else {
        publishHostSnapshot(true);
      }
    }
  };

  const crushScrap = () => {
    if (gameState.phase !== 'shop') return;
    if (gameState.scrapAttachment) {
      const refund = getAttachmentScrapRefund(gameState.scrapAttachment);
      gameState.scrapAttachment = null;
      gameState.cash += refund;
      if (net.role === 'client') {
        net.sendEvent({ type: 'scrapCash', from: net.playerId, amount: refund, ts: Date.now() });
      }
      audio.playScrapCrush();
      world.refreshShopBoard(gameState);
      emitHudNow();
      return;
    }
    const scrapMag = getMagAtLocation(gameState, 'scrap');
    if (scrapMag) {
      const refund = MAG_TIERS[scrapMag.maxAmmo].scrapRefund;
      gameState.magazines = gameState.magazines.filter((m) => m.id !== scrapMag.id);
      gameState.cash += refund;
      if (net.role === 'client') {
        net.sendEvent({ type: 'scrapCash', from: net.playerId, amount: refund, ts: Date.now() });
      }
      audio.playScrapCrush();
      world.refreshShopBoard(gameState);
      emitHudNow();
      return;
    }

    const scrapGun = getGunAtLocation(gameState, 'scrap');
    if (!scrapGun) return;
    if (gameState.guns.length <= 1) {
      audio.playErrorBuzz();
      return;
    }

    let refund = WEAPONS[scrapGun.weaponId].scrapRefund;
    if (scrapGun.loadedMagId !== null) {
      const loadedMag = getLoadedMagForGun(gameState, scrapGun);
      if (loadedMag) {
        const freeSlot = getFirstFreeMagSlot(gameState);
        const freeHand = getFreeHands(gameState)[0];
        if (freeSlot) {
          loadedMag.location = freeSlot;
        } else if (freeHand) {
          loadedMag.location = freeHand;
        } else {
          refund += MAG_TIERS[loadedMag.maxAmmo].scrapRefund;
          gameState.magazines = gameState.magazines.filter((m) => m.id !== loadedMag.id);
        }
      }
    }

    gameState.guns = gameState.guns.filter((g) => g.id !== scrapGun.id);
    if (gameState.activeGunId === scrapGun.id && gameState.guns.length > 0) {
      gameState.activeGunId = gameState.guns[0].id;
    }
    gameState.cash += refund;
    if (net.role === 'client') {
      net.sendEvent({ type: 'scrapCash', from: net.playerId, amount: refund, ts: Date.now() });
    }
    audio.playScrapCrush();
    world.refreshShopBoard(gameState);
    emitHudNow();
  };

  const clearActiveThrowables = () => {
    if (gameState.activeThrowables.length > 0) {
      gameState.activeThrowables.length = 0;
      vfx.syncActiveThrowables(gameState.activeThrowables);
    }
    for (let i = 0; i < MAX_FOG_FLARES; i++) {
      FOG_UNIFORMS.uFlareParams.value[i].y = 0;
    }
  };

  const startNextWave = () => {
    if (net.role === 'client') {
      if (gameState.phase === 'wave') {
        net.sendEvent({ type: 'overdrive', from: net.playerId, ts: Date.now() });
      } else if (gameState.phase === 'station' || gameState.phase === 'shop') {
        net.sendEvent({ type: 'depart', from: net.playerId, ts: Date.now() });
      }
      return;
    }
    if (gameState.phase === 'wave') {
      triggerOverdrive();
      return;
    }

    if (gameState.phase === 'station') {
      if (gameState.guns.length === 0 && gameState.unarmedWarningTimer <= 0) {
        gameState.unarmedWarningTimer = 6.0;
        gameState.hoveredPrompt =
          'WARNING: Unarmed! Press again to depart anyway [E / Click]';
        audio.playErrorBuzz();
        emitHudNow();
        return;
      }
      world.triggerDepartButtonPress();
      clearActiveThrowables();
      gameState.stationDeparting = true;
      gameState.unarmedWarningTimer = 0;
      gameState.phase = 'driving';
      gameState.driveTimer = 0;
      gameState.driveSpeed = 0;
      gameState.driveDeltaZ = 0;
      gameState.driveDistanceTraveled = 0;
      gameState.overdriveActiveDrive = false;
      gameState.hoveredPrompt = null;
      railClackAccum = 0;
      audio.playRailClack(0.5);
      if (net.role === 'host') {
        net.sendFx({ kind: 'sfx', sfx: 'railStart', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0, flag: false });
      }
      emitHudNow();
      return;
    }

    if (gameState.phase !== 'shop') return;
    // Safety net: if a clip was left sitting in the scrap tray when departing, return it to a free slot
    const leftoverScrap = getMagAtLocation(gameState, 'scrap');
    if (leftoverScrap) {
      const freeSlot = getFirstFreeMagSlot(gameState);
      if (freeSlot) {
        leftoverScrap.location = freeSlot;
      } else {
        const freeHand = getFreeHands(gameState)[0];
        if (freeHand) {
          leftoverScrap.location = freeHand;
        } else {
          gameState.cash += MAG_TIERS[leftoverScrap.maxAmmo].scrapRefund;
          gameState.magazines = gameState.magazines.filter(
            (m) => m.id !== leftoverScrap.id,
          );
        }
      }
    }

    // Safety net: if a gun was left sitting in the scrap tray when departing, return it to a holster, rack, or free hand
    const leftoverGun = getGunAtLocation(gameState, 'scrap');
    if (leftoverGun) {
      const freeHolster = getFirstFreeHolster(gameState);
      const freeRack = getFirstFreeRackSlot(gameState);
      const freeHand = getFreeHands(gameState)[0];
      if (freeHolster) {
        leftoverGun.location = freeHolster;
      } else if (freeRack) {
        leftoverGun.location = freeRack;
      } else if (freeHand) {
        leftoverGun.location = freeHand;
      } else if (gameState.guns.length > 1) {
        let refund = WEAPONS[leftoverGun.weaponId].scrapRefund;
        if (leftoverGun.loadedMagId !== null) {
          const loadedMag = getLoadedMagForGun(gameState, leftoverGun);
          if (loadedMag) {
            const freeSlot = getFirstFreeMagSlot(gameState);
            if (freeSlot) {
              loadedMag.location = freeSlot;
            } else {
              refund += MAG_TIERS[loadedMag.maxAmmo].scrapRefund;
              gameState.magazines = gameState.magazines.filter(
                (m) => m.id !== loadedMag.id,
              );
            }
          }
        }
        gameState.cash += refund;
        gameState.guns = gameState.guns.filter((g) => g.id !== leftoverGun.id);
        if (gameState.activeGunId === leftoverGun.id && gameState.guns.length > 0) {
          gameState.activeGunId = gameState.guns[0].id;
        }
      } else {
        leftoverGun.location = 'holster-left';
      }
    }

    // Safety net: if a loose attachment puck was left on the scrap tray when departing
    if (gameState.scrapAttachment) {
      const attId = gameState.scrapAttachment;
      gameState.scrapAttachment = null;
      const freeSlot = getFirstFreeSideShelfSlot(gameState);
      const freePad = gameState.hasAttachmentRemover
        ? gameState.removerAttachments.indexOf(null)
        : -1;
      const freeHand = getFreeHands(gameState)[0];
      if (freeSlot !== -1) {
        gameState.sideShelfSlots[freeSlot] = { kind: 'attachment', id: attId };
      } else if (freePad !== -1) {
        gameState.removerAttachments[freePad] = attId;
      } else if (freeHand) {
        gameState.heldAttachments[freeHand] = { id: attId, originSlot: null };
      } else {
        gameState.cash += getAttachmentScrapRefund(attId);
      }
    }

    // Safety net: if a gun was left in the Mod Remover when departing, re-attach remaining pad mods and stow it
    const removerGun = getGunAtLocation(gameState, 'remover');
    if (removerGun) {
      for (let i = 0; i < REMOVER_PAD_COUNT; i++) {
        const att = gameState.removerAttachments[i];
        if (att && gunNeedsAttachment(removerGun, att)) {
          setGunAttachment(removerGun, att, true);
          gameState.removerAttachments[i] = null;
        }
      }
      const freeHolster = getFirstFreeHolster(gameState);
      const freeRack = getFirstFreeRackSlot(gameState);
      const freeHand = getFreeHands(gameState)[0];
      removerGun.location = freeHolster ?? freeRack ?? freeHand ?? 'holster-left';
    }

    world.triggerDepartButtonPress();
    clearActiveThrowables();
    if (gameState.inSafeZone) {
      gameState.inSafeZone = false;
      gameState.safeZoneTradersOpen = false;
      gameState.inCityBoulevard = true;
      audio.playBlastDoor(false);
      if (net.role === 'host') {
        net.sendFx({ kind: 'sfx', sfx: 'blastDoor', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0, flag: false });
      }
    } else if (gameState.inCityShelter) {
      audio.playBlastDoor(false);
      if (net.role === 'host') {
        net.sendFx({ kind: 'sfx', sfx: 'blastDoor', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0, flag: false });
      }
    }
    if (gameState.truckDispatched) {
      world.triggerTruckDeparture();
      audio.playTruckDepart();
      if (net.role === 'host') {
        net.sendFx({ kind: 'sfx', sfx: 'truckDepart', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
      }
    }
    gameState.autoDepartTimer = 0;
    gameState.truckDispatched = false;
    gameState.activeTraderType = null;
    gameState.phase = 'driving';
    gameState.driveTimer = 0;
    gameState.driveSpeed = 0;
    gameState.driveDeltaZ = 0;
    gameState.driveDistanceTraveled = 0;
    gameState.overdriveActiveDrive = false;
    gameState.hoveredPrompt = null;
    railClackAccum = 0;
    if (!gameState.inVR) {
      gameState.ammo = gameState.magSize;
    }
    audio.playRailClack(0.5);
    if (net.role === 'host') {
      net.sendFx({ kind: 'sfx', sfx: 'railStart', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0, flag: false });
    }
    emitHudNow();
  };

  const triggerOverdrive = () => {
    if (gameState.phase !== 'wave') return;
    if (!gameState.hasOverdrive || gameState.overdriveCooldownWaves > 0) {
      audio.playErrorBuzz();
      return;
    }
    world.triggerDepartButtonPress();
    // Skip remaining zombies (no unharvested cash earned) and skip the trader truck!
    zombies.clearAll(gameState);
    clearActiveThrowables();
    world.resetTruck();
    gameState.activeTraderType = null;
    gameState.truckDispatched = false;
    gameState.overdriveCooldownWaves = 1;
    gameState.overdriveActiveDrive = true;
    gameState.phase = 'driving';
    gameState.driveTimer = 0;
    gameState.driveSpeed = 0;
    gameState.driveDeltaZ = 0;
    gameState.driveDistanceTraveled = 0;
    gameState.hoveredPrompt = null;
    railClackAccum = 0;
    audio.playOverdrive();
    audio.playRailClack(0.95);
    if (net.role === 'host') {
      net.sendFx({ kind: 'sfx', sfx: 'overdrive', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
      net.sendFx({ kind: 'sfx', sfx: 'railStart', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0, flag: true });
    }
    emitHudNow();
  };

  const isAmmoDefAvailable = (type: AmmoTypeId): boolean =>
    hasAmmoOnShelf(gameState, type);

  const reattachFromRemoverPads = (gun: GunData) => {
    for (let i = 0; i < REMOVER_PAD_COUNT; i++) {
      const att = gameState.removerAttachments[i];
      if (att && gunNeedsAttachment(gun, att)) {
        setGunAttachment(gun, att, true);
        gameState.removerAttachments[i] = null;
      }
    }
  };

  const dockGunInRemover = (gun: GunData) => {
    gun.location = 'remover';
    const installed = getGunAttachmentIds(gun);
    for (const attId of installed) {
      const freePad = gameState.removerAttachments.indexOf(null);
      if (freePad === -1) break;
      gameState.removerAttachments[freePad] = attId;
      setGunAttachment(gun, attId, false);
    }
  };

  const returnHeldBoxToShelf = (hand: HandSide) => {
    const box = gameState.heldBoxes[hand];
    if (!box) return;
    if (box.kind === 'throwable' && box.originArtillery) {
      const perCrate = THROWABLES[box.id].crateCount;
      const cap = perCrate * ARTILLERY_CONFIG.maxStackBoxes;
      const ab = gameState.artilleryBox;
      if (!ab) {
        gameState.artilleryBox = {
          id: box.id,
          amount: box.isMachine ? 1 : Math.min(cap, box.amount),
          ...(box.isMachine ? { isMachine: true } : {}),
        };
        gameState.heldBoxes[hand] = null;
        syncTotalsFromShelves(gameState);
        audio.playHolster();
        dirtyHud = true;
        return;
      }
      if (!box.isMachine && !ab.isMachine && ab.id === box.id && ab.amount < cap) {
        const add = Math.min(cap - ab.amount, box.amount);
        ab.amount += add;
        box.amount -= add;
        if (box.amount <= 0) {
          gameState.heldBoxes[hand] = null;
          syncTotalsFromShelves(gameState);
          audio.playHolster();
          dirtyHud = true;
          return;
        }
      }
    }
    if (box.originSlot !== null && !gameState.sideShelfSlots[box.originSlot]) {
      gameState.sideShelfSlots[box.originSlot] =
        box.kind === 'ammo'
          ? {
              kind: 'ammo',
              id: box.id,
              amount: box.amount,
              ...(box.large ? { large: true } : {}),
              ...(box.isMachine ? { isMachine: true } : {}),
            }
          : {
              kind: 'throwable',
              id: box.id,
              amount: box.amount,
              ...(box.large ? { large: true } : {}),
              ...(box.isMachine ? { isMachine: true } : {}),
            };
      gameState.heldBoxes[hand] = null;
      syncTotalsFromShelves(gameState);
      audio.playHolster();
      dirtyHud = true;
      return;
    }
    if (box.isMachine) {
      const freeSlot = getFirstFreeSideShelfSlot(gameState);
      if (freeSlot !== -1) {
        gameState.sideShelfSlots[freeSlot] =
          box.kind === 'ammo'
            ? { kind: 'ammo', id: box.id, amount: 1, large: true, isMachine: true }
            : { kind: 'throwable', id: box.id, amount: 1, large: true, isMachine: true };
        gameState.heldBoxes[hand] = null;
        syncTotalsFromShelves(gameState);
        audio.playHolster();
        dirtyHud = true;
      } else {
        audio.playErrorBuzz();
        weapons.triggerHandShake(hand);
      }
      return;
    }
    const rem =
      box.kind === 'ammo'
        ? addAmmoToShelves(gameState, box.id, box.amount, -1, Boolean(box.large))
        : addThrowableToShelves(
            gameState,
            box.id,
            box.amount,
            -1,
            Boolean(box.large),
          );
    if (rem <= 0) {
      gameState.heldBoxes[hand] = null;
      audio.playHolster();
      dirtyHud = true;
    } else {
      box.amount = rem;
      audio.playErrorBuzz();
      weapons.triggerHandShake(hand);
      dirtyHud = true;
    }
  };

  const returnHeldAttachment = (hand: HandSide) => {
    const att = gameState.heldAttachments[hand];
    if (!att) return;
    if (att.originSlot !== null && !gameState.sideShelfSlots[att.originSlot]) {
      gameState.sideShelfSlots[att.originSlot] = { kind: 'attachment', id: att.id };
      gameState.heldAttachments[hand] = null;
      audio.playHolster();
      dirtyHud = true;
      return;
    }
    if (
      att.originRemoverPad !== null &&
      att.originRemoverPad !== undefined &&
      gameState.hasAttachmentRemover &&
      !gameState.removerAttachments[att.originRemoverPad]
    ) {
      gameState.removerAttachments[att.originRemoverPad] = att.id;
      gameState.heldAttachments[hand] = null;
      audio.playHolster();
      dirtyHud = true;
      return;
    }
    if (
      att.fromScrap &&
      !gameState.scrapAttachment &&
      !getMagAtLocation(gameState, 'scrap') &&
      !getGunAtLocation(gameState, 'scrap')
    ) {
      gameState.scrapAttachment = att.id;
      gameState.heldAttachments[hand] = null;
      audio.playHolster();
      dirtyHud = true;
      return;
    }
    const freeSlot = getFirstFreeSideShelfSlot(gameState);
    if (freeSlot !== -1) {
      gameState.sideShelfSlots[freeSlot] = { kind: 'attachment', id: att.id };
      gameState.heldAttachments[hand] = null;
      audio.playHolster();
      dirtyHud = true;
    } else {
      audio.playErrorBuzz();
      weapons.triggerHandShake(hand);
    }
  };

  type HandInteractTarget =
    | { kind: 'magWell'; gunId: number; canInsert: boolean; dist: number }
    | { kind: 'quickMagSwap'; gunId: number; slot: BeltMagSlot; dist: number }
    | {
        kind: 'quickAmmoSwap';
        gunId: number;
        ammoType: AmmoTypeId;
        slotIdx: number;
        loc: MagLocation;
        dist: number;
      }
    | { kind: 'belt'; slot: BeltMagSlot; dist: number }
    | { kind: 'holster'; slot: HolsterSlot; dist: number }
    | { kind: 'rack'; slot: RackSlot; dist: number }
    | { kind: 'pedestal'; id: PedestalId; dist: number }
    | { kind: 'defenseSide'; side: CartDefenseSide; dist: number }
    | { kind: 'sideShelf'; slotIdx: number; topGrab?: boolean; dist: number }
    | { kind: 'artillerySlot'; topGrab?: boolean; dist: number }
    | { kind: 'removerInstall'; dist: number }
    | { kind: 'removerGun'; dist: number }
    | { kind: 'removerPad'; padIdx: number; dist: number }
    | { kind: 'attachToGun'; gunId: number; dist: number }
    | { kind: 'scrap'; dist: number }
    | { kind: 'teslaLever'; dist: number }
    | { kind: 'artilleryLever'; dist: number };

  const resolveHandTarget = (
    hand: HandSide,
    handPos: THREE.Vector3,
  ): HandInteractTarget | null => {
    const heldGun = getGunInHand(gameState, hand);
    const heldMag = getMagInHand(gameState, hand);
    const heldDep = gameState.heldDeployables[hand];
    const heldThrow = gameState.heldThrowables[hand];
    const heldBox = gameState.heldBoxes[hand];
    const heldAtt = gameState.heldAttachments[hand];

    let best: HandInteractTarget | null = null;
    const consider = (candidate: HandInteractTarget) => {
      if (!best || candidate.dist < best.dist) {
        best = candidate;
      }
    };

    // 0a. Holding an ammo or throwable box: place on empty shelf slot, merge onto matching box, or pull overdrive
    if (heldBox) {
      for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
        const s = gameState.sideShelfSlots[i];
        const canPlaceEmpty = !s && !getMagAtLocation(gameState, getMagLocForShelfSlot(i));
        const canMerge =
          s !== null &&
          s.kind === heldBox.kind &&
          s.id === heldBox.id &&
          !heldBox.isMachine &&
          !s.isMachine &&
          s.amount <
            (s.kind === 'ammo'
              ? getAmmoCrateCap(s.id, s.large)
              : getThrowableCrateCap(s.id, s.large));
        if (!canPlaceEmpty && !canMerge) continue;
        world.sideShelfAnchors[i].getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= SHELF_SLOT_RADIUS * 1.15) {
          consider({ kind: 'sideShelf', slotIdx: i, dist: d });
        }
      }
      if (heldBox.kind === 'throwable') {
        const ab = gameState.artilleryBox;
        const cap = THROWABLES[heldBox.id].crateCount * ARTILLERY_CONFIG.maxStackBoxes;
        if (
          !ab ||
          (!heldBox.isMachine && !ab.isMachine && ab.id === heldBox.id && ab.amount < cap)
        ) {
          world.artillerySlotAnchor.getWorldPosition(_slotPos);
          const d = handPos.distanceTo(_slotPos);
          if (d <= SHELF_SLOT_RADIUS * 1.35) {
            consider({ kind: 'artillerySlot', dist: d });
          }
        }
      }
      if (gameState.hasTeslaCart) {
        world.teslaLeverAnchor.getWorldPosition(_leverPos);
        const d = handPos.distanceTo(_leverPos);
        if (d <= 0.36) consider({ kind: 'teslaLever', dist: d });
      }
      if (gameState.hasArtilleryCart) {
        world.artilleryLeverAnchor.getWorldPosition(_leverPos);
        const d = handPos.distanceTo(_leverPos);
        if (d <= 0.36) consider({ kind: 'artilleryLever', dist: d });
      }
      return best;
    }

    // 0b. Holding a loose attachment puck: snap onto gun needing it, empty shelf slot, remover pad, or scrap tray
    if (heldAtt) {
      for (const gun of gameState.guns) {
        if (!gunNeedsAttachment(gun, heldAtt.id)) continue;
        if (
          gun.location !== 'hand-left' &&
          gun.location !== 'hand-right' &&
          !isRackLocation(gun.location) &&
          !isTurretLocation(gun.location)
        ) {
          continue;
        }
        if (gun.location === hand) continue;
        if (
          gun.location === 'hand-left' ||
          gun.location === 'hand-right'
        ) {
          if (!weapons.getHandWorldPosition(gun.location, _gunWorldPos)) continue;
        } else if (!weapons.getMagWellWorldPosition(gun.id, _gunWorldPos)) {
          continue;
        }
        const d = handPos.distanceTo(_gunWorldPos);
        if (d <= ATTACH_TO_GUN_RADIUS) {
          consider({ kind: 'attachToGun', gunId: gun.id, dist: d });
        }
      }
      for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
        if (gameState.sideShelfSlots[i] || getMagAtLocation(gameState, getMagLocForShelfSlot(i))) {
          continue;
        }
        world.sideShelfAnchors[i].getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= SHELF_SLOT_RADIUS) {
          consider({ kind: 'sideShelf', slotIdx: i, dist: d });
        }
      }
      if (gameState.hasAttachmentRemover) {
        for (let i = 0; i < REMOVER_PAD_COUNT; i++) {
          if (gameState.removerAttachments[i]) continue;
          world.removerPadAnchors[i].getWorldPosition(_slotPos);
          const d = handPos.distanceTo(_slotPos);
          if (d <= REMOVER_PAD_RADIUS) {
            consider({ kind: 'removerPad', padIdx: i, dist: d });
          }
        }
      }
      const scrapEmpty =
        !gameState.scrapAttachment &&
        !getMagAtLocation(gameState, 'scrap') &&
        !getGunAtLocation(gameState, 'scrap');
      if (scrapEmpty) {
        world.scrapAnchor.getWorldPosition(_scrapPos);
        const d = handPos.distanceTo(_scrapPos);
        if (d <= TRADER_CONFIG.scrapInteractRadius) {
          consider({ kind: 'scrap', dist: d });
        }
      }
      return best;
    }

    // 0c. Holding a throwable: allow returning to matching crate, placing/swapping on belt, or pulling overdrive
    if (heldThrow) {
      if (hasThrowableOnShelf(gameState, heldThrow)) {
        for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
          const s = gameState.sideShelfSlots[i];
          if (s?.kind !== 'throwable' || s.id !== heldThrow || s.isMachine) continue;
          if (s.amount >= getThrowableCrateCap(heldThrow, s.large)) continue;
          world.sideShelfAnchors[i].getWorldPosition(_slotPos);
          const d = handPos.distanceTo(_slotPos);
          if (d <= SHELF_SLOT_RADIUS) {
            consider({ kind: 'sideShelf', slotIdx: i, dist: d });
          }
        }
      }
      if (
        gameState.artilleryBox &&
        !gameState.artilleryBox.isMachine &&
        gameState.artilleryBox.id === heldThrow
      ) {
        const cap =
          THROWABLES[heldThrow].crateCount * ARTILLERY_CONFIG.maxStackBoxes;
        if (gameState.artilleryBox.amount < cap) {
          world.artillerySlotAnchor.getWorldPosition(_slotPos);
          const d = handPos.distanceTo(_slotPos);
          if (d <= SHELF_SLOT_RADIUS * 1.35) {
            consider({ kind: 'artillerySlot', dist: d });
          }
        }
      }
      for (const b of weapons.beltSlots) {
        if (getMagAtLocation(gameState, b.slot)) continue;
        b.anchor.getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= BELT_CONFIG.magGrabRadius) {
          consider({ kind: 'belt', slot: b.slot, dist: d });
        }
      }
      if (gameState.hasTeslaCart) {
        world.teslaLeverAnchor.getWorldPosition(_leverPos);
        const d = handPos.distanceTo(_leverPos);
        if (d <= 0.36) consider({ kind: 'teslaLever', dist: d });
      }
      if (gameState.hasArtilleryCart) {
        world.artilleryLeverAnchor.getWorldPosition(_leverPos);
        const d = handPos.distanceTo(_leverPos);
        if (d <= 0.36) consider({ kind: 'artilleryLever', dist: d });
      }
      return best;
    }

    // 0d. If holding a deployable, prioritize placing it on valid bay, pedestals, or cart sides
    if (heldDep === 'attachmentRemover') {
      if (!gameState.hasAttachmentRemover) {
        world.removerInstallAnchor.getWorldPosition(_removerPos);
        const d = handPos.distanceTo(_removerPos);
        if (d <= REMOVER_INSTALL_RADIUS) {
          consider({ kind: 'removerInstall', dist: d });
        }
      }
      return best;
    }

    if (heldDep === 'turret') {
      for (const pid of ['front', 'left', 'right'] as const) {
        if (gameState.pedestals[pid].hasTurret) {
          continue;
        }
        world.pedestalAnchors[pid].getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= BELT_CONFIG.pedestalGrabRadius) {
          consider({ kind: 'pedestal', id: pid, dist: d });
        }
      }
      return best;
    }

    if (
      heldDep === 'lightArmor' ||
      heldDep === 'heavyArmor' ||
      heldDep === 'spikes'
    ) {
      for (const side of ['left', 'right', 'front'] as const) {
        const arm = gameState.cartArmor[side];
        const spk = gameState.cartSpikes[side];
        const valid =
          heldDep === 'lightArmor'
            ? arm.tier === 'none' || arm.hp <= 0
            : heldDep === 'heavyArmor'
              ? !(arm.tier === 'heavy' && arm.hp > 0)
              : spk.hp <= 0;
        if (!valid) continue;
        world.defenseAnchors[side].getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= BELT_CONFIG.armorPlaceRadius) {
          consider({ kind: 'defenseSide', side, dist: d });
        }
      }
      return best;
    }

    // 0e. Pedestals with Turret Base (pick up turret base, or mount/unmount gun on turret)
    if (!heldMag && !heldDep) {
      for (const pid of ['front', 'left', 'right'] as const) {
        const ped = gameState.pedestals[pid];
        if (!ped.hasTurret) continue;
        // Holding a gun only interacts with an EMPTY turret base
        if (heldGun && (!ped.hasTurret || ped.turretGunId !== null)) continue;
        world.pedestalAnchors[pid].getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= BELT_CONFIG.pedestalGrabRadius) {
          consider({ kind: 'pedestal', id: pid, dist: d });
        }
      }
    }

    // 0f. Rear Attachment Remover Station (cradle + 6 puck pads)
    if (gameState.hasAttachmentRemover && !heldMag && !heldDep) {
      const dockedGun = getGunAtLocation(gameState, 'remover');
      const canUseGunCradle =
        (Boolean(heldGun) && !dockedGun) || (!heldGun && Boolean(dockedGun));
      if (canUseGunCradle) {
        world.removerGunAnchor.getWorldPosition(_removerPos);
        const d = handPos.distanceTo(_removerPos);
        if (d <= REMOVER_GUN_RADIUS) {
          consider({ kind: 'removerGun', dist: d });
        }
      }
      if (!heldGun) {
        for (let i = 0; i < REMOVER_PAD_COUNT; i++) {
          if (!gameState.removerAttachments[i]) continue;
          world.removerPadAnchors[i].getWorldPosition(_slotPos);
          const d = handPos.distanceTo(_slotPos);
          if (d <= REMOVER_PAD_RADIUS) {
            consider({ kind: 'removerPad', padIdx: i, dist: d });
          }
        }
      }
    }

    // 1. Any held gun's mag well, turret-mounted gun's mag well, OR racked gun's forward-facing mag well
    if (!heldGun) {
      for (const gun of gameState.guns) {
        const gCfg = WEAPONS[gun.weaponId];
        if (gCfg.isMelee || gCfg.usesInternalCylinder) continue;
        if (
          gun.location !== 'hand-left' &&
          gun.location !== 'hand-right' &&
          !isTurretLocation(gun.location) &&
          !isRackLocation(gun.location)
        ) {
          continue;
        }
        if (!heldMag && gun.loadedMagId === null) continue;
        if (!weapons.getMagWellWorldPosition(gun.id, _magWellPos)) continue;
        const d = handPos.distanceTo(_magWellPos);
        if (d <= BELT_CONFIG.gunMagWellRadius) {
          consider({
            kind: 'magWell',
            gunId: gun.id,
            canInsert: Boolean(heldMag),
            dist: d,
          });
        }
      }
    }

    // 1b. Quick-Eject Mag Well: 1-handed swap directly by holding gun near a belt slot OR side shelf ammo box
    if (
      heldGun &&
      !WEAPONS[heldGun.weaponId].isMelee &&
      !WEAPONS[heldGun.weaponId].usesInternalCylinder &&
      heldGun.hasQuickMag
    ) {
      const hasGunWell = weapons.getMagWellWorldPosition(heldGun.id, _magWellPos);
      for (const b of weapons.beltSlots) {
        const occupied = Boolean(getMagAtLocation(gameState, b.slot));
        if (heldGun.loadedMagId === null && !occupied) continue;
        b.anchor.getWorldPosition(_slotPos);
        const dHand = handPos.distanceTo(_slotPos);
        const dWell = hasGunWell ? _magWellPos.distanceTo(_slotPos) : dHand;
        const d = Math.min(dHand, dWell);
        if (d <= BELT_CONFIG.magGrabRadius * 1.4) {
          consider({
            kind: 'quickMagSwap',
            gunId: heldGun.id,
            slot: b.slot,
            dist: d,
          });
        }
      }
      for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
        const s = gameState.sideShelfSlots[i];
        if (!s || s.kind !== 'ammo') continue;
        const loc = getMagLocForShelfSlot(i);
        const hasBoxMag = Boolean(getMagAtLocation(gameState, loc));
        if (heldGun.loadedMagId === null && !hasBoxMag) continue;
        world.sideShelfAnchors[i].getWorldPosition(_ammoBoxPos);
        const dHand = handPos.distanceTo(_ammoBoxPos);
        const dWell = hasGunWell ? _magWellPos.distanceTo(_ammoBoxPos) : dHand;
        const d = Math.min(dHand, dWell);
        if (d <= AMMO_BOX_CONFIG.interactRadius * 1.25) {
          consider({
            kind: 'quickAmmoSwap',
            gunId: heldGun.id,
            ammoType: s.id,
            slotIdx: i,
            loc,
            dist: d,
          });
        }
      }
    }

    // 2. Front belt clip/throwable slots (free-hand grab/drop)
    if (!heldGun) {
      for (const b of weapons.beltSlots) {
        const magHere = Boolean(getMagAtLocation(gameState, b.slot));
        const throwHere = Boolean(gameState.beltThrowables[b.slot]);
        if (heldMag && throwHere) continue;
        if (!heldMag && !magHere && !throwHere) continue;
        b.anchor.getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= BELT_CONFIG.magGrabRadius) {
          consider({ kind: 'belt', slot: b.slot, dist: d });
        }
      }
    }

    // 3. Hip holsters (supports one-handed grab, holster, or swap when holding a gun)
    if (!heldMag) {
      for (const h of weapons.holsterSlots) {
        const occupied = Boolean(getGunInHolster(gameState, h.slot));
        if (!heldGun && !occupied) continue;
        h.anchor.getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= BELT_CONFIG.holsterGrabRadius) {
          consider({ kind: 'holster', slot: h.slot, dist: d });
        }
      }
    }

    // 3b. Rear split weapon racks (4 upright slots: grab, place, or swap guns)
    if (!heldMag) {
      for (const slot of RACK_SLOTS) {
        const occupied = Boolean(getGunAtLocation(gameState, slot));
        if (!heldGun && !occupied) continue;
        world.rackAnchors[slot].getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= BELT_CONFIG.rackGrabRadius) {
          consider({ kind: 'rack', slot, dist: d });
        }
      }
    }

    // 4. Full-length Left & Right Side Shelves (ammo boxes, throwable crates, loose attachment pucks)
    if (!heldGun) {
      for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
        const s = gameState.sideShelfSlots[i];
        const magHere = Boolean(getMagAtLocation(gameState, getMagLocForShelfSlot(i)));
        if (heldMag) {
          // Drop/swap mags onto ammo boxes OR empty shelves (for sharing with teammates)
          if (s && s.kind !== 'ammo') continue;
        } else {
          if (!s && !magHere) continue;
        }
        world.sideShelfAnchors[i].getWorldPosition(_slotPos);
        if (heldMag) {
          // Generous drop/refill zone centered around the top of the ammo box or empty shelf
          _slotPos.y += s ? 0.16 : 0.08;
          const d = handPos.distanceTo(_slotPos);
          if (d <= Math.max(SHELF_SLOT_RADIUS + 0.12, 0.34)) {
            consider({ kind: 'sideShelf', slotIdx: i, topGrab: false, dist: d });
          }
          continue;
        }
        const d = handPos.distanceTo(_slotPos);
        if (d <= SHELF_SLOT_RADIUS + (magHere || s?.kind === 'throwable' ? 0.08 : 0)) {
          const hasTopItem =
            Boolean(magHere) || (s?.kind === 'throwable' && (Boolean(s.isMachine) || s.amount > 0));
          const topGrab = hasTopItem && handPos.y >= _slotPos.y + TOP_GRAB_OFFSET_Y;
          consider({ kind: 'sideShelf', slotIdx: i, topGrab, dist: d });
        }
      }

      // Rear-right Artillery grenade-box slot (empty hand: top grenade vs lower box)
      if (
        !heldMag &&
        !heldDep &&
        gameState.artilleryBox &&
        (gameState.artilleryBox.isMachine || gameState.artilleryBox.amount > 0)
      ) {
        const ab = gameState.artilleryBox;
        const perCrate = THROWABLES[ab.id].crateCount;
        const isStacked = !ab.isMachine && ab.amount > perCrate;
        world.artillerySlotAnchor.getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= SHELF_SLOT_RADIUS + (isStacked ? 0.16 : 0.08)) {
          const topThresholdY =
            _slotPos.y + (isStacked ? 0.165 + TOP_GRAB_OFFSET_Y : TOP_GRAB_OFFSET_Y);
          consider({
            kind: 'artillerySlot',
            topGrab: handPos.y >= topThresholdY,
            dist: d,
          });
        }
      }
    }

    // 5. Rear Scrap / Unload Tray (accepts guns, clips, and loose attachment pucks)
    const scrapMag = getMagAtLocation(gameState, 'scrap');
    const scrapGun = getGunAtLocation(gameState, 'scrap');
    const scrapAtt = gameState.scrapAttachment;
    const canInteractScrap =
      (Boolean(heldGun) && !scrapMag && !scrapAtt) ||
      (Boolean(heldMag) && !scrapGun && !scrapAtt) ||
      (!heldGun &&
        !heldMag &&
        (Boolean(scrapMag) || Boolean(scrapGun) || Boolean(scrapAtt)));
    if (canInteractScrap) {
      world.scrapAnchor.getWorldPosition(_scrapPos);
      const d = handPos.distanceTo(_scrapPos);
      if (d <= TRADER_CONFIG.scrapInteractRadius) {
        consider({ kind: 'scrap', dist: d });
      }
    }

    // 6. Front Dashboard Toggles: Tesla & Artillery (Depart button is trigger-only to prevent accidental grabs!)
    if (gameState.hasTeslaCart) {
      world.teslaLeverAnchor.getWorldPosition(_leverPos);
      const d = handPos.distanceTo(_leverPos);
      if (d <= 0.36) {
        consider({ kind: 'teslaLever', dist: d });
      }
    }
    if (gameState.hasArtilleryCart) {
      world.artilleryLeverAnchor.getWorldPosition(_leverPos);
      const d = handPos.distanceTo(_leverPos);
      if (d <= 0.36) {
        consider({ kind: 'artilleryLever', dist: d });
      }
    }

    return best;
  };

  const handleVRGripToggle = (hand: HandSide) => {
    if (!gameState.inVR) return;
    if (gameState.phase === 'title' || gameState.phase === 'gameover') return;
    if (!weapons.getHandWorldPosition(hand, _handPos)) return;

    const target = resolveHandTarget(hand, _handPos);
    const heldGun = getGunInHand(gameState, hand);
    const heldMag = getMagInHand(gameState, hand);
    const heldDep = gameState.heldDeployables[hand];
    const heldThrow = gameState.heldThrowables[hand];
    const heldBox = gameState.heldBoxes[hand];
    const heldAtt = gameState.heldAttachments[hand];

    // Dropping a held box or attachment puck in mid-air safely returns/merges it onto the shelves
    if (!target) {
      if (heldBox) {
        returnHeldBoxToShelf(hand);
      } else if (heldAtt) {
        returnHeldAttachment(hand);
      }
      return;
    }

    if (target.kind === 'attachToGun' && heldAtt) {
      const gun = gameState.guns.find((g) => g.id === target.gunId);
      if (gun && gunNeedsAttachment(gun, heldAtt.id)) {
        setGunAttachment(gun, heldAtt.id, true);
        gameState.heldAttachments[hand] = null;
        audio.playMagIn();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'removerInstall' && heldDep === 'attachmentRemover') {
      gameState.hasAttachmentRemover = true;
      gameState.heldDeployables[hand] = null;
      audio.playMagIn();
      world.refreshShopBoard(gameState);
      dirtyHud = true;
      return;
    }

    if (target.kind === 'removerGun') {
      const dockedGun = getGunAtLocation(gameState, 'remover');
      if (heldGun && !dockedGun) {
        dockGunInRemover(heldGun);
        audio.playMagOut();
        dirtyHud = true;
      } else if (!heldGun && !heldMag && !heldDep && dockedGun) {
        reattachFromRemoverPads(dockedGun);
        dockedGun.location = hand;
        audio.playMagIn();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'removerPad') {
      const padIdx = target.padIdx;
      const padAtt = gameState.removerAttachments[padIdx];
      if (heldAtt && !padAtt) {
        gameState.removerAttachments[padIdx] = heldAtt.id;
        gameState.heldAttachments[hand] = null;
        audio.playHolster();
        dirtyHud = true;
      } else if (!heldGun && !heldMag && !heldDep && !heldThrow && !heldBox && !heldAtt && padAtt) {
        gameState.removerAttachments[padIdx] = null;
        gameState.heldAttachments[hand] = {
          id: padAtt,
          originSlot: null,
          originRemoverPad: padIdx,
        };
        audio.playHolster();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'sideShelf') {
      const idx = target.slotIdx;
      const slotItem = gameState.sideShelfSlots[idx];
      const magLoc = getMagLocForShelfSlot(idx);
      const slotMag = getMagAtLocation(gameState, magLoc);

      // 1. Holding a box -> place onto empty slot OR merge onto matching crate
      if (heldBox) {
        if (!slotItem && !slotMag) {
          gameState.sideShelfSlots[idx] =
            heldBox.kind === 'ammo'
              ? {
                  kind: 'ammo',
                  id: heldBox.id,
                  amount: heldBox.amount,
                  ...(heldBox.large ? { large: true } : {}),
                  ...(heldBox.isMachine ? { isMachine: true } : {}),
                }
              : {
                  kind: 'throwable',
                  id: heldBox.id,
                  amount: heldBox.amount,
                  ...(heldBox.large ? { large: true } : {}),
                  ...(heldBox.isMachine ? { isMachine: true } : {}),
                };
          gameState.heldBoxes[hand] = null;
          syncTotalsFromShelves(gameState);
          audio.playHolster();
          dirtyHud = true;
        } else if (
          slotItem &&
          slotItem.kind === heldBox.kind &&
          slotItem.id === heldBox.id &&
          !slotItem.isMachine &&
          !heldBox.isMachine
        ) {
          const cap =
            slotItem.kind === 'ammo'
              ? getAmmoCrateCap(slotItem.id, slotItem.large)
              : getThrowableCrateCap(slotItem.id, slotItem.large);
          const space = cap - slotItem.amount;
          if (space > 0) {
            const add = Math.min(space, heldBox.amount);
            slotItem.amount += add;
            heldBox.amount -= add;
            if (heldBox.amount <= 0) {
              gameState.heldBoxes[hand] = null;
            }
            syncTotalsFromShelves(gameState);
            audio.playMagIn();
            dirtyHud = true;
          }
        }
        return;
      }

      // 2. Holding a loose attachment puck -> place onto empty slot
      if (heldAtt) {
        if (!slotItem && !slotMag) {
          gameState.sideShelfSlots[idx] = { kind: 'attachment', id: heldAtt.id };
          gameState.heldAttachments[hand] = null;
          audio.playHolster();
          dirtyHud = true;
        }
        return;
      }

      // 3. Holding a loose grenade -> return it to matching crate
      if (heldThrow && slotItem?.kind === 'throwable' && slotItem.id === heldThrow) {
        const cap = getThrowableCrateCap(heldThrow, slotItem.large);
        if (slotItem.amount < cap) {
          slotItem.amount += 1;
          gameState.heldThrowables[hand] = null;
          syncTotalsFromShelves(gameState);
          audio.playHolster();
          dirtyHud = true;
        }
        return;
      }

      // 4. Holding a magazine -> place/swap onto ammo box or empty shelf slot
      if (heldMag && (!slotItem || slotItem.kind === 'ammo')) {
        if (slotMag) slotMag.location = hand;
        heldMag.location = magLoc;
        audio.playHolster();
        dirtyHud = true;
        return;
      }

      // 5. Empty hand interactions (high reach grabs top grenade/mag; lower reach grabs whole box)
      if (!heldGun && !heldMag && !heldDep && !heldThrow) {
        if (slotItem?.kind === 'ammo') {
          if (slotMag && (target.topGrab || !slotItem)) {
            slotMag.location = hand;
            audio.playHolster();
            dirtyHud = true;
          } else {
            // Lower reach grabs the whole ammo box; tuck any resting mag onto belt or other empty hand
            if (slotMag) {
              const otherHand: HandSide =
                hand === 'hand-left' ? 'hand-right' : 'hand-left';
              const freeBelt = getFirstFreeMagSlot(gameState);
              if (freeBelt) {
                slotMag.location = freeBelt;
              } else if (isHandEmpty(gameState, otherHand)) {
                slotMag.location = otherHand;
              } else {
                audio.playErrorBuzz();
                weapons.triggerHandShake(hand);
                return;
              }
            }
            gameState.heldBoxes[hand] = {
              kind: 'ammo',
              id: slotItem.id,
              amount: slotItem.amount,
              originSlot: idx,
              ...(slotItem.large ? { large: true } : {}),
              ...(slotItem.isMachine ? { isMachine: true } : {}),
            };
            gameState.sideShelfSlots[idx] = null;
            syncTotalsFromShelves(gameState);
            audio.playHolster();
            dirtyHud = true;
          }
        } else if (slotMag) {
          slotMag.location = hand;
          audio.playHolster();
          dirtyHud = true;
        } else if (slotItem?.kind === 'throwable') {
          if (target.topGrab) {
            if (slotItem.isMachine) {
              const cost = MACHINE_CONFIG.grenadeCostPerUnit;
              if (gameState.cash < cost) {
                audio.playErrorBuzz();
                weapons.triggerHandShake(hand);
                return;
              }
              gameState.cash -= cost;
              gameState.heldThrowables[hand] = slotItem.id;
              audio.playMachineDispense();
              dirtyHud = true;
              return;
            }
            gameState.heldThrowables[hand] = slotItem.id;
            slotItem.amount -= 1;
            if (slotItem.amount <= 0) {
              gameState.sideShelfSlots[idx] = null;
            }
          } else {
            gameState.heldBoxes[hand] = {
              kind: 'throwable',
              id: slotItem.id,
              amount: slotItem.amount,
              originSlot: idx,
              ...(slotItem.large ? { large: true } : {}),
              ...(slotItem.isMachine ? { isMachine: true } : {}),
            };
            gameState.sideShelfSlots[idx] = null;
          }
          syncTotalsFromShelves(gameState);
          audio.playHolster();
          dirtyHud = true;
        } else if (slotItem?.kind === 'attachment') {
          gameState.heldAttachments[hand] = {
            id: slotItem.id,
            originSlot: idx,
          };
          gameState.sideShelfSlots[idx] = null;
          audio.playHolster();
          dirtyHud = true;
        }
      }
      return;
    }

    if (target.kind === 'artillerySlot') {
      const ab = gameState.artilleryBox;
      // 1. Holding a throwable box (or grenade machine!) -> place or stack/merge up to 2 finite boxes
      if (heldBox && heldBox.kind === 'throwable') {
        const perCrate = THROWABLES[heldBox.id].crateCount;
        const cap = perCrate * ARTILLERY_CONFIG.maxStackBoxes;
        if (!ab) {
          if (heldBox.isMachine) {
            gameState.artilleryBox = { id: heldBox.id, amount: 1, isMachine: true };
            gameState.heldBoxes[hand] = null;
          } else {
            const put = Math.min(cap, heldBox.amount);
            gameState.artilleryBox = { id: heldBox.id, amount: put };
            heldBox.amount -= put;
            if (heldBox.amount <= 0) gameState.heldBoxes[hand] = null;
          }
          syncTotalsFromShelves(gameState);
          audio.playHolster();
          dirtyHud = true;
        } else if (!ab.isMachine && !heldBox.isMachine && ab.id === heldBox.id && ab.amount < cap) {
          const add = Math.min(cap - ab.amount, heldBox.amount);
          ab.amount += add;
          heldBox.amount -= add;
          if (heldBox.amount <= 0) gameState.heldBoxes[hand] = null;
          syncTotalsFromShelves(gameState);
          audio.playMagIn();
          dirtyHud = true;
        } else {
          audio.playErrorBuzz();
          weapons.triggerHandShake(hand);
        }
        return;
      }
      // 2. Holding a single throwable -> return 1 to matching finite slot
      if (heldThrow && ab && !ab.isMachine && ab.id === heldThrow) {
        const cap = THROWABLES[heldThrow].crateCount * ARTILLERY_CONFIG.maxStackBoxes;
        if (ab.amount < cap) {
          ab.amount += 1;
          gameState.heldThrowables[hand] = null;
          syncTotalsFromShelves(gameState);
          audio.playHolster();
          dirtyHud = true;
        }
        return;
      }
      // 3. Empty hand: high grabs top grenade; low grabs machine or 1 crate worth
      if (!heldGun && !heldMag && !heldDep && !heldThrow && ab && (ab.isMachine || ab.amount > 0)) {
        if (target.topGrab) {
          if (ab.isMachine) {
            const cost = MACHINE_CONFIG.grenadeCostPerUnit;
            if (gameState.cash < cost) {
              audio.playErrorBuzz();
              weapons.triggerHandShake(hand);
              return;
            }
            gameState.cash -= cost;
            gameState.heldThrowables[hand] = ab.id;
            audio.playMachineDispense();
            dirtyHud = true;
            return;
          }
          gameState.heldThrowables[hand] = ab.id;
          ab.amount -= 1;
          if (ab.amount <= 0) gameState.artilleryBox = null;
        } else if (ab.isMachine) {
          gameState.heldBoxes[hand] = {
            kind: 'throwable',
            id: ab.id,
            amount: 1,
            originSlot: null,
            originArtillery: true,
            large: true,
            isMachine: true,
          };
          gameState.artilleryBox = null;
        } else {
          const perCrate = THROWABLES[ab.id].crateCount;
          const take = Math.min(perCrate, ab.amount);
          gameState.heldBoxes[hand] = {
            kind: 'throwable',
            id: ab.id,
            amount: take,
            originSlot: null,
            originArtillery: true,
          };
          ab.amount -= take;
          if (ab.amount <= 0) gameState.artilleryBox = null;
        }
        syncTotalsFromShelves(gameState);
        audio.playHolster();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'pedestal') {
      const ped = gameState.pedestals[target.id];
      if (heldDep === 'turret' && !ped.hasTurret) {
        ped.hasTurret = true;
        ped.turretGunId = null;
        ped.turretYaw = TURRET_CONFIG.baseYaw[target.id];
        ped.turretPitch = 0;
        ped.turretTargetZombieId = null;
        ped.turretCooldown = 0;
        ped.turretBurstRemaining = 0;
        ped.turretBurstTimer = 0;
        gameState.heldDeployables[hand] = null;
        audio.playHolster();
        dirtyHud = true;
      } else if (heldGun && ped.hasTurret && ped.turretGunId === null) {
        if (!canMountWeaponOnTurret(heldGun.weaponId)) {
          audio.playErrorBuzz();
          weapons.triggerHandShake(hand);
          return;
        }
        heldGun.location = getTurretLocationForPedestal(target.id);
        heldGun.burstRemaining = 0;
        ped.turretGunId = heldGun.id;
        ped.turretCooldown = 0.25;
        ped.turretBurstRemaining = 0;
        audio.playMagIn();
        dirtyHud = true;
      } else if (!heldGun && !heldMag && !heldDep) {
        if (ped.hasTurret && ped.turretGunId !== null) {
          const mounted = gameState.guns.find((g) => g.id === ped.turretGunId);
          ped.turretGunId = null;
          ped.turretBurstRemaining = 0;
          if (mounted) {
            mounted.location = hand;
          }
          audio.playHolster();
          dirtyHud = true;
        } else if (ped.hasTurret) {
          ped.hasTurret = false;
          gameState.heldDeployables[hand] = 'turret';
          audio.playHolster();
          dirtyHud = true;
        }
      }
      return;
    }

    if (target.kind === 'defenseSide') {
      const side = target.side;
      if (heldDep === 'lightArmor') {
        gameState.cartArmor[side] = {
          tier: 'light',
          hp: LIGHT_ARMOR_HP,
          maxHp: LIGHT_ARMOR_HP,
        };
        gameState.heldDeployables[hand] = null;
        audio.playMagIn();
        dirtyHud = true;
      } else if (heldDep === 'heavyArmor') {
        gameState.cartArmor[side] = {
          tier: 'heavy',
          hp: HEAVY_ARMOR_HP,
          maxHp: HEAVY_ARMOR_HP,
        };
        gameState.heldDeployables[hand] = null;
        audio.playMagIn();
        dirtyHud = true;
      } else if (heldDep === 'spikes') {
        gameState.cartSpikes[side] = {
          hp: SPIKES_MAX_HP,
          maxHp: SPIKES_MAX_HP,
        };
        gameState.heldDeployables[hand] = null;
        audio.playMagIn();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'rack') {
      const rackGun = getGunAtLocation(gameState, target.slot);
      if (heldGun && rackGun) {
        heldGun.location = target.slot;
        rackGun.location = hand;
        audio.playHolster();
        dirtyHud = true;
      } else if (heldGun) {
        heldGun.location = target.slot;
        audio.playHolster();
        dirtyHud = true;
      } else if (rackGun) {
        rackGun.location = hand;
        audio.playHolster();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'quickMagSwap' || target.kind === 'quickAmmoSwap') {
      const gun = gameState.guns.find((g) => g.id === target.gunId);
      if (!gun) return;
      const destLoc: MagLocation =
        target.kind === 'quickMagSwap' ? target.slot : target.loc;
      const gunMag = getLoadedMagForGun(gameState, gun);
      const stationMag = getMagAtLocation(gameState, destLoc);
      if (gunMag && stationMag) {
        gunMag.location = destLoc;
        stationMag.location = 'gun';
        gun.loadedMagId = stationMag.id;
        audio.playMagIn();
      } else if (!gunMag && stationMag) {
        stationMag.location = 'gun';
        gun.loadedMagId = stationMag.id;
        audio.playMagIn();
      } else if (gunMag && !stationMag) {
        gunMag.location = destLoc;
        gun.loadedMagId = null;
        audio.playMagOut();
      }
      dirtyHud = true;
      return;
    }

    if (target.kind === 'magWell') {
      const targetGun = gameState.guns.find((g) => g.id === target.gunId);
      if (!targetGun) return;
      if (heldMag) {
        const oldMag = getLoadedMagForGun(gameState, targetGun);
        if (oldMag) {
          oldMag.location = hand;
        }
        heldMag.location = 'gun';
        targetGun.loadedMagId = heldMag.id;
        audio.playMagIn();
        dirtyHud = true;
      } else if (targetGun.loadedMagId !== null) {
        const loaded = getLoadedMagForGun(gameState, targetGun);
        if (loaded) {
          loaded.location = hand;
          targetGun.loadedMagId = null;
          audio.playMagOut();
          dirtyHud = true;
        }
      }
      return;
    }

    if (target.kind === 'belt') {
      const existingMag = getMagAtLocation(gameState, target.slot);
      const existingThrow = gameState.beltThrowables[target.slot];
      if (heldThrow) {
        if (!existingMag) {
          gameState.beltThrowables[target.slot] = heldThrow;
          gameState.heldThrowables[hand] = existingThrow ?? null;
          audio.playHolster();
          dirtyHud = true;
        }
      } else if (heldMag) {
        if (!existingThrow) {
          if (existingMag) existingMag.location = hand;
          heldMag.location = target.slot;
          audio.playHolster();
          dirtyHud = true;
        }
      } else if (existingMag) {
        existingMag.location = hand;
        audio.playHolster();
        dirtyHud = true;
      } else if (existingThrow) {
        gameState.heldThrowables[hand] = existingThrow;
        gameState.beltThrowables[target.slot] = null;
        audio.playHolster();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'holster') {
      const holsteredGun = getGunInHolster(gameState, target.slot);
      if (heldGun && holsteredGun) {
        heldGun.location = target.slot;
        holsteredGun.location = hand;
        audio.playHolster();
        dirtyHud = true;
      } else if (heldGun) {
        heldGun.location = target.slot;
        audio.playHolster();
        dirtyHud = true;
      } else if (holsteredGun) {
        holsteredGun.location = hand;
        audio.playHolster();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'teslaLever' && gameState.hasTeslaCart) {
      gameState.teslaEnabled = !gameState.teslaEnabled;
      audio.playLeverSwitch(gameState.teslaEnabled);
      dirtyHud = true;
      return;
    }

    if (target.kind === 'artilleryLever' && gameState.hasArtilleryCart) {
      gameState.artilleryEnabled = !gameState.artilleryEnabled;
      audio.playLeverSwitch(gameState.artilleryEnabled);
      dirtyHud = true;
      return;
    }

    if (target.kind === 'scrap') {
      const existingMag = getMagAtLocation(gameState, 'scrap');
      const existingGun = getGunAtLocation(gameState, 'scrap');
      const existingAtt = gameState.scrapAttachment;
      if (heldAtt && !existingMag && !existingGun && !existingAtt) {
        gameState.scrapAttachment = heldAtt.id;
        gameState.heldAttachments[hand] = null;
        audio.playHolster();
        dirtyHud = true;
      } else if (heldGun && !existingMag && !existingAtt) {
        if (existingGun) existingGun.location = hand;
        heldGun.location = 'scrap';
        audio.playHolster();
        dirtyHud = true;
      } else if (heldMag && !existingGun && !existingAtt) {
        if (existingMag) existingMag.location = hand;
        heldMag.location = 'scrap';
        audio.playHolster();
        dirtyHud = true;
      } else if (!heldGun && !heldMag && existingGun) {
        existingGun.location = hand;
        audio.playHolster();
        dirtyHud = true;
      } else if (!heldGun && !heldMag && existingMag) {
        existingMag.location = hand;
        audio.playHolster();
        dirtyHud = true;
      } else if (!heldGun && !heldMag && !heldAtt && existingAtt) {
        gameState.scrapAttachment = null;
        gameState.heldAttachments[hand] = {
          id: existingAtt,
          originSlot: null,
          fromScrap: true,
        };
        audio.playHolster();
        dirtyHud = true;
      }
    }
  };

  const updateVRInteractions = (dt: number) => {
    const getMagTransferRate = (maxAmmo: keyof typeof MAG_TIERS): number =>
      maxAmmo / MAG_TIERS[maxAmmo].fillDurationSeconds;

    // Auto-clear depleted side-shelf boxes (host-authoritative in MP so client & host never fight)
    if (net.role !== 'client') {
      let shelfChanged = false;
      for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
        const s = gameState.sideShelfSlots[i];
        if (!s || s.kind === 'attachment') continue;
        if (s.amount > 0) continue;
        if (s.kind === 'ammo' && getMagAtLocation(gameState, getMagLocForShelfSlot(i))) {
          continue;
        }
        gameState.sideShelfSlots[i] = null;
        shelfChanged = true;
      }
      if (shelfChanged) {
        syncTotalsFromShelves(gameState);
        dirtyHud = true;
      }
    }

    // Auto-unload any clip sitting in the rear scrap/unload tray (host-authoritative in MP)
    const scrapUnloadMag = getMagAtLocation(gameState, 'scrap');
    if (net.role !== 'client' && scrapUnloadMag && scrapUnloadMag.ammo > 0) {
      scrapUnloadMag.refillAccum += getMagTransferRate(scrapUnloadMag.maxAmmo) * dt;
      const wantRemove = Math.floor(scrapUnloadMag.refillAccum);
      if (wantRemove > 0) {
        scrapUnloadMag.refillAccum -= wantRemove;
        const stack = getMagRounds(scrapUnloadMag);
        const top = stack[stack.length - 1];
        if (top) {
          const popped = popMagRounds(scrapUnloadMag, Math.min(top.n, wantRemove));
          if (
            popped.removed > 0 &&
            (popped.ammoType === 'standard' ||
              hasAmmoOnShelf(gameState, popped.ammoType))
          ) {
            addAmmoToShelves(gameState, popped.ammoType, popped.removed);
          }
        }
        if (scrapUnloadMag.ammo <= 0) {
          scrapUnloadMag.ammo = 0;
          scrapUnloadMag.ammoType = 'standard';
          scrapUnloadMag.rounds = [];
          scrapUnloadMag.refillAccum = 0;
        }
        if (net.role === 'host') {
          lastHostSlotJson.scrapMag = JSON.stringify(serializeMagSnap(scrapUnloadMag));
          for (let si = 0; si < SIDE_SHELF_SLOT_COUNT; si++) {
            const sl = gameState.sideShelfSlots[si];
            if (sl && sl.kind === 'ammo' && !sl.isMachine) {
              lastHostSlotJson[`shelf:${si}`] = JSON.stringify(sl);
            }
          }
        }
        audio.playAmmoTick();
        dirtyHud = true;
      }
    }

    const shelfRefilling = new Array<boolean>(SIDE_SHELF_SLOT_COUNT).fill(false);

    const chargeMachineAmmoRounds = (ammoType: AmmoTypeId, wantRounds: number): number => {
      const unitCost = ammoType === 'standard' ? 0.5 : 1.0; // $1->2 std, $1->1 special
      const availableFunds = gameState.cash + gameState.cashRemainder;
      const maxAffordable = Math.floor(availableFunds / unitCost + 1e-6);
      const bought = Math.min(wantRounds, Math.max(0, maxAffordable));
      if (bought <= 0) return 0;
      const totalFunds = Math.max(0, availableFunds - bought * unitCost);
      gameState.cash = Math.floor(totalFunds + 1e-6);
      gameState.cashRemainder = Math.max(0, totalFunds - gameState.cash);
      return bought;
    };

    // Host-authoritative in-box shelf mag refilling runs even when the host is on desktop (!inVR)
    if (gameState.phase !== 'title' && gameState.phase !== 'gameover') {
      for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
        const s = gameState.sideShelfSlots[i];
        if (!s || s.kind !== 'ammo') continue;
        const boxType = s.id;
        const isMach = Boolean(s.isMachine);
        const magLoc = getMagLocForShelfSlot(i);
        const boxHasRounds = isMach
          ? gameState.cash + gameState.cashRemainder >= (boxType === 'standard' ? 0.5 : 1)
          : s.amount > 0;

        for (const mag of gameState.magazines) {
          if (mag.location !== magLoc) continue;
          if (mag.ammo >= mag.maxAmmo || (!isMach && s.amount <= 0) || !boxHasRounds) {
            mag.refillAccum = 0;
            continue;
          }
          if (net.role === 'client') {
            shelfRefilling[i] = true;
            continue;
          }
          const magRate = getMagTransferRate(mag.maxAmmo);
          mag.refillAccum += magRate * dt;
          const wantAdd = Math.floor(mag.refillAccum);
          if (wantAdd > 0) {
            mag.refillAccum -= wantAdd;
            const need = mag.maxAmmo - mag.ammo;
            const added = isMach
              ? chargeMachineAmmoRounds(boxType, Math.min(need, wantAdd))
              : Math.min(need, wantAdd, s.amount);
            if (added > 0) {
              if (!isMach) s.amount -= added;
              pushMagRounds(mag, boxType, added);
              if (net.role === 'host') {
                // Pure ammo transfer must NOT bump slot revisions (only place/move/remove should!)
                if (!isMach && s.amount > 0) {
                  lastHostSlotJson[`shelf:${i}`] = JSON.stringify(s);
                }
                lastHostSlotJson[`shelfMag:${i}`] = JSON.stringify(serializeMagSnap(mag));
              }
              if (!isMach) syncTotalsFromShelves(gameState);
              audio.playAmmoTick();
              dirtyHud = true;
            }
          }
          shelfRefilling[i] = true;
        }
      }
    }

    const padHighlightsEmpty = new Array<boolean>(REMOVER_PAD_COUNT).fill(false);

    if (!gameState.inVR || gameState.phase === 'title' || gameState.phase === 'gameover') {
      weapons.setMagWellHighlight(null, false);
      for (const b of weapons.beltSlots) weapons.setBeltSlotHighlight(b.slot, false);
      for (const h of weapons.holsterSlots) weapons.setHolsterHighlight(h.slot, false);
      for (const slot of RACK_SLOTS) {
        world.setRackHighlight(slot, false);
      }
      for (const pid of ['front', 'left', 'right'] as const) {
        world.setPedestalHighlight(pid, false);
      }
      world.setDefenseGhosts('none', gameState, null);
      for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
        world.setSideShelfHighlight(i, shelfRefilling[i] ? 'refill' : 'none');
      }
      world.setRemoverHighlight(false, false, padHighlightsEmpty);
      world.setScrapHighlight(false, false);
      return;
    }

    const hasLeft = weapons.getHandWorldPosition('hand-left', _leftHandPos);
    const hasRight = weapons.getHandWorldPosition('hand-right', _rightHandPos);

    const leftTarget = hasLeft ? resolveHandTarget('hand-left', _leftHandPos) : null;
    const rightTarget = hasRight ? resolveHandTarget('hand-right', _rightHandPos) : null;

    // Pick only the single closest side-shelf ammo box per hand so adjacent boxes never cross-load
    const findClosestAmmoSlot = (
      handPos: THREE.Vector3,
      maxRadius: number,
    ): number => {
      let bestIdx = -1;
      let bestDist = maxRadius;
      for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
        const s = gameState.sideShelfSlots[i];
        if (!s || s.kind !== 'ammo') continue;
        world.sideShelfAnchors[i].getWorldPosition(_ammoBoxPos);
        const d = handPos.distanceTo(_ammoBoxPos);
        if (d <= bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      return bestIdx;
    };
    const leftClosestSlot = hasLeft
      ? findClosestAmmoSlot(_leftHandPos, AMMO_BOX_CONFIG.interactRadius)
      : -1;
    const rightClosestSlot = hasRight
      ? findClosestAmmoSlot(_rightHandPos, AMMO_BOX_CONFIG.interactRadius)
      : -1;
    const leftClosestRevolverSlot = hasLeft
      ? findClosestAmmoSlot(_leftHandPos, AMMO_BOX_CONFIG.interactRadius * 1.2)
      : -1;
    const rightClosestRevolverSlot = hasRight
      ? findClosestAmmoSlot(_rightHandPos, AMMO_BOX_CONFIG.interactRadius * 1.2)
      : -1;

    // 1. Placed side-shelf ammo boxes & ammo machines refill mags & revolvers held nearby in VR
    // (Mags resting directly on boxes are handled above so desktop hosts also drive refills.)
    for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
      const s = gameState.sideShelfSlots[i];
      if (!s || s.kind !== 'ammo') continue;
      const boxType = s.id;
      const isMach = Boolean(s.isMachine);
      const boxHasRounds = isMach
        ? gameState.cash + gameState.cashRemainder >= (boxType === 'standard' ? 0.5 : 1)
        : s.amount > 0;

      for (const mag of gameState.magazines) {
        const heldNearBox =
          (mag.location === 'hand-left' && leftClosestSlot === i) ||
          (mag.location === 'hand-right' && rightClosestSlot === i);
        if (!heldNearBox) continue;

        const magRate = getMagTransferRate(mag.maxAmmo);

        // Mixed-ammo LIFO magazines: keep existing rounds and top off with boxType on top
        if (mag.ammo >= mag.maxAmmo || (!isMach && s.amount <= 0) || !boxHasRounds) {
          mag.refillAccum = 0;
          continue;
        }

        mag.refillAccum += magRate * dt;
        const wantAdd = Math.floor(mag.refillAccum);
        if (wantAdd > 0) {
          mag.refillAccum -= wantAdd;
          const need = mag.maxAmmo - mag.ammo;
          const added = isMach
            ? chargeMachineAmmoRounds(boxType, Math.min(need, wantAdd))
            : Math.min(need, wantAdd, s.amount);
          if (added > 0) {
            if (!isMach) {
              s.amount -= added;
              if (net.role === 'client') {
                const pd = pendingShelfAmmoDeltas[i];
                if (pd.ammoType !== boxType) {
                  pd.ammoType = boxType;
                  pd.delta = 0;
                }
                pd.delta -= added;
                lastShelfJson[i] = JSON.stringify(s);
              } else if (net.role === 'host' && s.amount > 0) {
                lastHostSlotJson[`shelf:${i}`] = JSON.stringify(s);
              }
            }
            pushMagRounds(mag, boxType, added);
            if (!isMach) syncTotalsFromShelves(gameState);
            audio.playAmmoTick();
            dirtyHud = true;
          }
        }
        shelfRefilling[i] = true;
      }

      // Revolver VR direct reload at placed ammo box / ammo machine
      const revolverRate = 6 / 2.0;
      for (const gun of gameState.guns) {
        const gCfg = WEAPONS[gun.weaponId];
        if (!gCfg.usesInternalCylinder) continue;
        const heldNearBox =
          (gun.location === 'hand-left' && leftClosestRevolverSlot === i) ||
          (gun.location === 'hand-right' && rightClosestRevolverSlot === i);
        if (!heldNearBox) continue;
        const curAmmo = gun.internalAmmo ?? 0;
        const curType = gun.internalAmmoType ?? 'standard';

        if (curAmmo > 0 && curType !== boxType) {
          if (!boxHasRounds) {
            gun.internalRefillAccum = 0;
            continue;
          }
          gun.internalRefillAccum = (gun.internalRefillAccum ?? 0) + revolverRate * dt;
          const wantRemove = Math.floor(gun.internalRefillAccum);
          if (wantRemove > 0) {
            gun.internalRefillAccum -= wantRemove;
            const removed = Math.min(curAmmo, wantRemove);
            gun.internalAmmo = curAmmo - removed;
            if (curType === 'standard' || hasAmmoOnShelf(gameState, curType)) {
              addAmmoToShelves(gameState, curType, removed);
            }
            if (gun.internalAmmo <= 0) {
              gun.internalAmmo = 0;
              gun.internalAmmoType = boxType;
              gun.internalRefillAccum = 0;
            }
            audio.playAmmoTick();
            dirtyHud = true;
          }
          shelfRefilling[i] = true;
          continue;
        }

        if (curAmmo >= gCfg.magSize || (!isMach && s.amount <= 0) || !boxHasRounds) {
          gun.internalRefillAccum = 0;
          continue;
        }
        gun.internalRefillAccum = (gun.internalRefillAccum ?? 0) + revolverRate * dt;
        const wantAdd = Math.floor(gun.internalRefillAccum);
        if (wantAdd > 0) {
          gun.internalRefillAccum -= wantAdd;
          const need = gCfg.magSize - curAmmo;
          const added = isMach
            ? chargeMachineAmmoRounds(boxType, Math.min(need, wantAdd))
            : Math.min(need, wantAdd, s.amount);
          if (added > 0) {
            if (!isMach) {
              s.amount -= added;
              if (net.role === 'client') {
                const pd = pendingShelfAmmoDeltas[i];
                if (pd.ammoType !== boxType) {
                  pd.ammoType = boxType;
                  pd.delta = 0;
                }
                pd.delta -= added;
                lastShelfJson[i] = JSON.stringify(s);
              } else if (net.role === 'host' && s.amount > 0) {
                lastHostSlotJson[`shelf:${i}`] = JSON.stringify(s);
              }
            }
            if (curAmmo === 0) gun.internalAmmoType = boxType;
            gun.internalAmmo = curAmmo + added;
            if (!isMach) syncTotalsFromShelves(gameState);
            audio.playAmmoTick();
            dirtyHud = true;
          }
        }
        shelfRefilling[i] = true;
      }
    }

    // 2. Holding an ammo box (or ammo machine!) in one hand close to a mag or revolver in the other hand reloads it directly!
    if (hasLeft && hasRight && _leftHandPos.distanceTo(_rightHandPos) <= HAND_RELOAD_RADIUS) {
      const pairs: Array<[HandSide, HandSide]> = [
        ['hand-left', 'hand-right'],
        ['hand-right', 'hand-left'],
      ];
      for (const [boxHand, itemHand] of pairs) {
        const box = gameState.heldBoxes[boxHand];
        if (!box || box.kind !== 'ammo') continue;
        const isMach = Boolean(box.isMachine);
        if (!isMach && box.amount <= 0) continue;
        const mag = getMagInHand(gameState, itemHand);
        if (mag) {
          const magRate = getMagTransferRate(mag.maxAmmo);
          if (mag.ammo < mag.maxAmmo) {
            mag.refillAccum += magRate * dt;
            const wantAdd = Math.floor(mag.refillAccum);
            if (wantAdd > 0) {
              mag.refillAccum -= wantAdd;
              const need = mag.maxAmmo - mag.ammo;
              const added = isMach
                ? chargeMachineAmmoRounds(box.id, Math.min(need, wantAdd))
                : Math.min(need, wantAdd, box.amount);
              if (added > 0) {
                if (!isMach) {
                  box.amount -= added;
                  if (box.amount <= 0) gameState.heldBoxes[boxHand] = null;
                  syncTotalsFromShelves(gameState);
                }
                pushMagRounds(mag, box.id, added);
                audio.playAmmoTick();
                dirtyHud = true;
              }
            }
          }
          continue;
        }
        const gun = getGunInHand(gameState, itemHand);
        if (gun && WEAPONS[gun.weaponId].usesInternalCylinder) {
          const gCfg = WEAPONS[gun.weaponId];
          const curAmmo = gun.internalAmmo ?? 0;
          const curType = gun.internalAmmoType ?? 'standard';
          const revolverRate = 6 / 2.0;
          if (curAmmo > 0 && curType !== box.id) {
            gun.internalRefillAccum = (gun.internalRefillAccum ?? 0) + revolverRate * dt;
            const wantRemove = Math.floor(gun.internalRefillAccum);
            if (wantRemove > 0) {
              gun.internalRefillAccum -= wantRemove;
              const removed = Math.min(curAmmo, wantRemove);
              gun.internalAmmo = curAmmo - removed;
              if (curType === 'standard' || hasAmmoOnShelf(gameState, curType)) {
                addAmmoToShelves(gameState, curType, removed);
              }
              if (gun.internalAmmo <= 0) {
                gun.internalAmmo = 0;
                gun.internalAmmoType = box.id;
                gun.internalRefillAccum = 0;
              }
              audio.playAmmoTick();
              dirtyHud = true;
            }
          } else if (curAmmo < gCfg.magSize) {
            gun.internalRefillAccum = (gun.internalRefillAccum ?? 0) + revolverRate * dt;
            const wantAdd = Math.floor(gun.internalRefillAccum);
            if (wantAdd > 0) {
              gun.internalRefillAccum -= wantAdd;
              const need = gCfg.magSize - curAmmo;
              const added = isMach
                ? chargeMachineAmmoRounds(box.id, Math.min(need, wantAdd))
                : Math.min(need, wantAdd, box.amount);
              if (added > 0) {
                if (!isMach) {
                  box.amount -= added;
                  if (box.amount <= 0) gameState.heldBoxes[boxHand] = null;
                  syncTotalsFromShelves(gameState);
                }
                if (curAmmo === 0) gun.internalAmmoType = box.id;
                gun.internalAmmo = curAmmo + added;
                audio.playAmmoTick();
                dirtyHud = true;
              }
            }
          }
        }
      }
    }

    // Highlight side-shelf slots
    for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
      const s = gameState.sideShelfSlots[i];
      const quickActive =
        (leftTarget?.kind === 'quickAmmoSwap' && leftTarget.slotIdx === i) ||
        (rightTarget?.kind === 'quickAmmoSwap' && rightTarget.slotIdx === i);
      const hovered =
        (leftTarget?.kind === 'sideShelf' && leftTarget.slotIdx === i) ||
        (rightTarget?.kind === 'sideShelf' && rightTarget.slotIdx === i);
      const topHovered =
        (leftTarget?.kind === 'sideShelf' &&
          leftTarget.slotIdx === i &&
          Boolean(leftTarget.topGrab)) ||
        (rightTarget?.kind === 'sideShelf' &&
          rightTarget.slotIdx === i &&
          Boolean(rightTarget.topGrab));
      const leftBox = gameState.heldBoxes['hand-left'];
      const rightBox = gameState.heldBoxes['hand-right'];
      const mergeMatch =
        hovered &&
        s !== null &&
        s.kind !== 'attachment' &&
        ((leftBox && leftBox.kind === s.kind && leftBox.id === s.id) ||
          (rightBox && rightBox.kind === s.kind && rightBox.id === s.id));
      const leftMagPlace =
        leftTarget?.kind === 'sideShelf' &&
        leftTarget.slotIdx === i &&
        Boolean(getMagInHand(gameState, 'hand-left')) &&
        s?.kind === 'ammo';
      const rightMagPlace =
        rightTarget?.kind === 'sideShelf' &&
        rightTarget.slotIdx === i &&
        Boolean(getMagInHand(gameState, 'hand-right')) &&
        s?.kind === 'ammo';
      const magPlaceActive = leftMagPlace || rightMagPlace;
      world.setSideShelfHighlight(
        i,
        shelfRefilling[i]
          ? 'refill'
          : magPlaceActive
            ? 'magPlace'
            : quickActive
              ? 'quick'
              : mergeMatch
                ? 'merge'
                : topHovered
                  ? 'top'
                  : hovered
                    ? 'hover'
                    : 'none',
      );
    }

    // Highlight rear-right Artillery grenade-box slot
    const artyHovered =
      leftTarget?.kind === 'artillerySlot' ||
      rightTarget?.kind === 'artillerySlot';
    const artyTop =
      (leftTarget?.kind === 'artillerySlot' && Boolean(leftTarget.topGrab)) ||
      (rightTarget?.kind === 'artillerySlot' && Boolean(rightTarget.topGrab));
    const artyBox = gameState.artilleryBox;
    const artyMerge =
      artyHovered &&
      artyBox !== null &&
      !artyBox.isMachine &&
      ((gameState.heldBoxes['hand-left']?.kind === 'throwable' &&
        !gameState.heldBoxes['hand-left']?.isMachine &&
        gameState.heldBoxes['hand-left']?.id === artyBox.id) ||
        (gameState.heldBoxes['hand-right']?.kind === 'throwable' &&
          !gameState.heldBoxes['hand-right']?.isMachine &&
          gameState.heldBoxes['hand-right']?.id === artyBox.id));
    world.setArtillerySlotHighlight(
      artyMerge ? 'merge' : artyTop ? 'top' : artyHovered ? 'hover' : 'none',
    );

    // Highlight rear Attachment Remover bay / gun cradle / 6 puck pads
    const holdingRemover =
      gameState.heldDeployables['hand-left'] === 'attachmentRemover' ||
      gameState.heldDeployables['hand-right'] === 'attachmentRemover';
    const padHighlights = new Array<boolean>(REMOVER_PAD_COUNT).fill(false);
    for (let i = 0; i < REMOVER_PAD_COUNT; i++) {
      padHighlights[i] =
        (leftTarget?.kind === 'removerPad' && leftTarget.padIdx === i) ||
        (rightTarget?.kind === 'removerPad' && rightTarget.padIdx === i);
    }
    const removerGunHint =
      (leftTarget?.kind === 'removerGun' || rightTarget?.kind === 'removerGun') &&
      gameState.hasAttachmentRemover;
    world.setRemoverHighlight(
      removerGunHint,
      holdingRemover && !gameState.hasAttachmentRemover,
      padHighlights,
    );

    // Highlight pedestals when carrying a turret base, valid gun for an empty turret, or aiming empty hand at a mounted unit
    for (const pid of ['front', 'left', 'right'] as const) {
      const ped = gameState.pedestals[pid];
      const hovered =
        (leftTarget?.kind === 'pedestal' && leftTarget.id === pid) ||
        (rightTarget?.kind === 'pedestal' && rightTarget.id === pid);
      const holdingPedItem =
        gameState.heldDeployables['hand-left'] === 'turret' ||
        gameState.heldDeployables['hand-right'] === 'turret';
      const showEmptyHint = holdingPedItem && !ped.hasTurret;
      const showTurretGunHint =
        ped.hasTurret &&
        ped.turretGunId === null &&
        ((getGunInHand(gameState, 'hand-left') &&
          canMountWeaponOnTurret(getGunInHand(gameState, 'hand-left')!.weaponId)) ||
          (getGunInHand(gameState, 'hand-right') &&
            canMountWeaponOnTurret(getGunInHand(gameState, 'hand-right')!.weaponId)));
      world.setPedestalHighlight(pid, hovered || showEmptyHint || Boolean(showTurretGunHint));
    }

    // Highlight rear weapon rack slots
    for (const slot of RACK_SLOTS) {
      const active =
        (leftTarget?.kind === 'rack' && leftTarget.slot === slot) ||
        (rightTarget?.kind === 'rack' && rightTarget.slot === slot);
      world.setRackHighlight(slot, active);
    }

    // Show translucent placement ghosts when holding Armor or Rail Spikes
    const activeArmorOrSpikes =
      gameState.heldDeployables['hand-right'] === 'lightArmor' ||
      gameState.heldDeployables['hand-right'] === 'heavyArmor' ||
      gameState.heldDeployables['hand-right'] === 'spikes'
        ? gameState.heldDeployables['hand-right']
        : gameState.heldDeployables['hand-left'] === 'lightArmor' ||
            gameState.heldDeployables['hand-left'] === 'heavyArmor' ||
            gameState.heldDeployables['hand-left'] === 'spikes'
          ? gameState.heldDeployables['hand-left']
          : 'none';
    const hoveredSide: CartDefenseSide | null =
      rightTarget?.kind === 'defenseSide'
        ? rightTarget.side
        : leftTarget?.kind === 'defenseSide'
          ? leftTarget.side
          : null;
    world.setDefenseGhosts(activeArmorOrSpikes, gameState, hoveredSide);

    let handNearDepartBtn = false;
    if (
      gameState.phase === 'wave' &&
      gameState.hasOverdrive &&
      gameState.overdriveCooldownWaves === 0
    ) {
      world.leverAnchor.getWorldPosition(_leverPos);
      for (const h of ['hand-left', 'hand-right'] as const) {
        if (weapons.getHandWorldPosition(h, _handPos)) {
          if (_handPos.distanceTo(_leverPos) <= 0.36) {
            handNearDepartBtn = true;
            break;
          }
        }
      }
    }
    world.setLeverOverdriveHighlight(handNearDepartBtn);
    world.setTeslaLeverHighlight(
      leftTarget?.kind === 'teslaLever' || rightTarget?.kind === 'teslaLever',
    );
    world.setArtilleryLeverHighlight(
      leftTarget?.kind === 'artilleryLever' ||
        rightTarget?.kind === 'artilleryLever',
    );

    const handNearScrap =
      leftTarget?.kind === 'scrap' || rightTarget?.kind === 'scrap';
    world.setScrapHighlight(
      handNearScrap,
      Boolean(getMagAtLocation(gameState, 'scrap')) ||
        Boolean(getGunAtLocation(gameState, 'scrap')) ||
        Boolean(gameState.scrapAttachment),
    );

    const magWellTarget =
      leftTarget?.kind === 'magWell'
        ? leftTarget
        : rightTarget?.kind === 'magWell'
          ? rightTarget
          : null;
    weapons.setMagWellHighlight(
      magWellTarget ? magWellTarget.gunId : null,
      Boolean(magWellTarget?.canInsert),
    );

    for (const b of weapons.beltSlots) {
      const quickActive =
        (leftTarget?.kind === 'quickMagSwap' && leftTarget.slot === b.slot) ||
        (rightTarget?.kind === 'quickMagSwap' && rightTarget.slot === b.slot);
      const beltActive =
        (leftTarget?.kind === 'belt' && leftTarget.slot === b.slot) ||
        (rightTarget?.kind === 'belt' && rightTarget.slot === b.slot);
      if (quickActive) {
        weapons.setBeltSlotHighlight(b.slot, true, 0x38bdf8);
      } else {
        weapons.setBeltSlotHighlight(b.slot, beltActive, 0x34d399);
      }
    }

    for (const h of weapons.holsterSlots) {
      const active =
        (leftTarget?.kind === 'holster' && leftTarget.slot === h.slot) ||
        (rightTarget?.kind === 'holster' && rightTarget.slot === h.slot);
      weapons.setHolsterHighlight(h.slot, active);
    }
  };

  const getAmmoHitVisuals = (
    ammoType: AmmoTypeId,
    isHead: boolean,
    armored: boolean,
  ): { sparkColor: number; dmgKind: DamageNumberKind } => {
    const dmgKind: DamageNumberKind =
      ammoType === 'shock'
        ? 'shock'
        : ammoType === 'freeze'
          ? 'freeze'
          : ammoType === 'explosive'
            ? 'explosive'
            : ammoType === 'toxic'
              ? 'toxic'
              : ammoType === 'ap'
                ? 'ap'
                : 'normal';
    const sparkColor = armored
      ? 0xcbd5e1
      : ammoType === 'shock'
        ? 0xfde047
        : ammoType === 'freeze'
          ? 0x38bdf8
          : ammoType === 'explosive'
            ? 0xff3b30
            : ammoType === 'toxic'
              ? 0xa855f7
              : ammoType === 'ap'
                ? 0xf8fafc
                : isHead
                  ? 0xffe066
                  : 0xef4444;
    return { sparkColor, dmgKind };
  };

  const triggerHazmatDeathBurst = (deadZ: ZombieData, depth = 0) => {
    if (depth > 2) return;
    _zombiePos.set(deadZ.x, 0.85, deadZ.z);
    vfx.spawnToxicPuffs(_zombiePos, 10, 1.45);
    audio.playHazmatBurst();
    if (net.role === 'host') {
      net.sendFx({
        kind: 'puffs',
        sfx: 'hazmat',
        sx: deadZ.x,
        sy: 0.85,
        sz: deadZ.z,
        ex: 0,
        ey: 0,
        ez: 0,
        color: 0x4ade80,
        count: 10,
        radius: 1.45,
      });
    }
    const rSq = 4.6 * 4.6;
    for (let i = gameState.zombies.length - 1; i >= 0; i--) {
      const ally = gameState.zombies[i];
      if (ally.id === deadZ.id || ally.state === 'dying') continue;
      const dx = ally.x - deadZ.x;
      const dz = ally.z - deadZ.z;
      if (dx * dx + dz * dz > rSq) continue;
      zombies.applyToxic(gameState, ally.id);
      const res = zombies.damageZombie(gameState, ally.id, 6, false, true);
      _zombiePos.set(ally.x, 1.65, ally.z);
      damageNumbers.spawn(_zombiePos, res.appliedDamage, 'toxic', false);
      if (res.killed) {
        audio.playZombiePop();
        if (res.type === 'hazmat') {
          triggerHazmatDeathBurst(ally, depth + 1);
        }
      }
    }
  };

  const applySpecialAmmoOnHit = (
    ammoType: AmmoTypeId,
    targetZombie: ZombieData,
    hitPoint: THREE.Vector3,
    baseHitDamage: number,
    isTurret: boolean,
  ) => {
    if (ammoType === 'shock') {
      const shocked = zombies.applyShock(gameState, targetZombie.id);
      if (shocked) {
        audio.playShockZap(false);
        if (net.role === 'host') {
          net.sendFx({
            kind: 'sfx',
            sfx: 'shock',
            flag: false,
            sx: targetZombie.x,
            sy: 1.2,
            sz: targetZombie.z,
            ex: 0,
            ey: 0,
            ez: 0,
            color: 0xfde047,
          });
        }
        const srcScale = ZOMBIE_TYPES[targetZombie.type].scale;
        _boltStart.set(targetZombie.x, 1.35 * srcScale, targetZombie.z);

        const maxR = AMMO_EFFECTS.shockChainRadius;
        const maxRSq = maxR * maxR;
        const candidates: Array<{ z: ZombieData; dSq: number }> = [];
        for (let i = 0; i < gameState.zombies.length; i++) {
          const other = gameState.zombies[i];
          if (other.id === targetZombie.id || other.state === 'dying') continue;
          if (other.shockCooldown > 0) continue;
          const dx = other.x - targetZombie.x;
          const dz = other.z - targetZombie.z;
          const dSq = dx * dx + dz * dz;
          if (dSq <= maxRSq) {
            candidates.push({ z: other, dSq });
          }
        }
        candidates.sort((a, b) => a.dSq - b.dSq);
        const chainDmg = baseHitDamage * AMMO_EFFECTS.shockChainDmgMult;
        const jumps = Math.min(AMMO_EFFECTS.shockMaxJumps, candidates.length);
        for (let j = 0; j < jumps; j++) {
          const other = candidates[j].z;
          if (!zombies.applyShock(gameState, other.id)) continue;
          const oScale = ZOMBIE_TYPES[other.type].scale;
          _boltEnd.set(other.x, 1.35 * oScale, other.z);
          vfx.spawnLightningBolt(_boltStart, _boltEnd, 0xfde047, 0.055, 0.28);
          if (net.role === 'host') {
            net.sendFx({
              kind: 'bolt',
              sx: _boltStart.x,
              sy: _boltStart.y,
              sz: _boltStart.z,
              ex: _boltEnd.x,
              ey: _boltEnd.y,
              ez: _boltEnd.z,
              color: 0xfde047,
              radius: 0.055,
              duration: 0.28,
            });
          }
          const cr = zombies.damageZombie(
            gameState,
            other.id,
            chainDmg,
            false,
            !isTurret,
          );
          if (cr.killed && isTurret) {
            awardTurretKillCash(gameState, cr.cashEarned);
          }
          if (cr.killed) {
            audio.playZombiePop();
            if (net.role === 'host') {
              net.sendFx({ kind: 'sfx', sfx: 'zombiePop', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
            }
          }
          damageNumbers.spawn(_boltEnd, cr.appliedDamage, 'shock', false);
          weapons.spawnSparks(_boltEnd, 0xfde047, 4);
          _boltStart.copy(_boltEnd);
        }
      }
      return;
    }

    if (ammoType === 'freeze') {
      zombies.applyFreeze(gameState, targetZombie.id);
      audio.playFreezeBurst(false);
      weapons.spawnSparks(hitPoint, 0x38bdf8, 5);
      if (net.role === 'host') {
        net.sendFx({
          kind: 'sfx',
          sfx: 'freeze',
          flag: false,
          sx: hitPoint.x,
          sy: hitPoint.y,
          sz: hitPoint.z,
          ex: 0,
          ey: 0,
          ez: 0,
          color: 0x38bdf8,
        });
      }
      return;
    }

    if (ammoType === 'explosive') {
      const r = AMMO_EFFECTS.explosiveRadius;
      const rSq = r * r;
      vfx.spawnBlastBall(hitPoint, r, 0xff3b30, 0.28, 0.65);
      audio.playExplosion(false);
      if (net.role === 'host') {
        net.sendFx({
          kind: 'blast',
          sfx: 'explosion',
          flag: false,
          sx: hitPoint.x,
          sy: hitPoint.y,
          sz: hitPoint.z,
          ex: 0,
          ey: 0,
          ez: 0,
          color: 0xff3b30,
          radius: r,
          duration: 0.28,
          opacity: 0.65,
        });
      }
      const splashDmg = baseHitDamage * AMMO_EFFECTS.explosiveSplashMult;
      for (let i = 0; i < gameState.zombies.length; i++) {
        const other = gameState.zombies[i];
        if (other.id === targetZombie.id || other.state === 'dying') continue;
        const dx = other.x - hitPoint.x;
        const dz = other.z - hitPoint.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > rSq) continue;
        const sr = zombies.damageZombie(
          gameState,
          other.id,
          splashDmg,
          false,
          !isTurret,
        );
        if (sr.killed && isTurret) {
          awardTurretKillCash(gameState, sr.cashEarned);
        }
        if (sr.killed) {
          audio.playZombiePop();
          if (net.role === 'host') {
            net.sendFx({ kind: 'sfx', sfx: 'zombiePop', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
          }
        }
        const oScale = ZOMBIE_TYPES[other.type].scale;
        _splashPos.set(other.x, 1.3 * oScale, other.z);
        damageNumbers.spawn(_splashPos, sr.appliedDamage, 'explosive', false);
        weapons.spawnSparks(_splashPos, sr.shattered ? 0xbae6fd : 0xff3b30, 4);
      }
      return;
    }

    if (ammoType === 'toxic') {
      zombies.applyToxic(gameState, targetZombie.id);
      audio.playToxicHiss(false);
      vfx.spawnToxicPuffs(hitPoint, 3, 0.35);
      if (net.role === 'host') {
        net.sendFx({
          kind: 'puffs',
          sfx: 'toxic',
          flag: false,
          sx: hitPoint.x,
          sy: hitPoint.y,
          sz: hitPoint.z,
          ex: 0,
          ey: 0,
          ez: 0,
          color: 0x4ade80,
          count: 3,
          radius: 0.35,
        });
      }
    }
  };

  const detonateThrowable = (t: (typeof gameState.activeThrowables)[number]) => {
    const cfg = THROWABLES[t.type];
    _splashPos.set(t.x, 0.25, t.z);

    if (t.type === 'frag') {
      vfx.spawnBlastBall(_splashPos, cfg.radius, cfg.color, 0.42, 0.72);
      audio.playExplosion(true);
      if (net.role === 'host') {
        net.sendFx({
          kind: 'blast',
          sfx: 'explosion',
          flag: true,
          sx: _splashPos.x,
          sy: _splashPos.y,
          sz: _splashPos.z,
          ex: 0,
          ey: 0,
          ez: 0,
          color: cfg.color,
          radius: cfg.radius,
          duration: 0.42,
          opacity: 0.72,
        });
      }
      const rSq = cfg.radius * cfg.radius;
      for (let i = 0; i < gameState.zombies.length; i++) {
        const z = gameState.zombies[i];
        if (z.state === 'dying') continue;
        const dx = z.x - t.x;
        const dz = z.z - t.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > rSq) continue;
        const frac = Math.sqrt(dSq) / cfg.radius;
        const falloff = 1.0 - frac * 0.6;
        const res = zombies.damageZombie(gameState, z.id, cfg.damage * falloff, false, true);
        if (res.killed) {
          audio.playZombiePop();
          if (net.role === 'host') {
            net.sendFx({ kind: 'sfx', sfx: 'zombiePop', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
          }
          if (res.type === 'hazmat') triggerHazmatDeathBurst(z);
        }
        const zScale = ZOMBIE_TYPES[z.type].scale;
        _boltEnd.set(z.x, 1.45 * zScale, z.z);
        damageNumbers.spawn(_boltEnd, res.appliedDamage, 'explosive', false);
        weapons.spawnSparks(_boltEnd, res.shattered ? 0xbae6fd : 0xff3b30, 6);
      }
      t.timer = 0;
      dirtyHud = true;
      return;
    }

    if (t.type === 'shock') {
      vfx.spawnBlastBall(_splashPos, cfg.radius, cfg.color, 0.38, 0.62);
      audio.playShockZap(true);
      if (net.role === 'host') {
        net.sendFx({
          kind: 'blast',
          sfx: 'shock',
          flag: true,
          sx: _splashPos.x,
          sy: _splashPos.y,
          sz: _splashPos.z,
          ex: 0,
          ey: 0,
          ez: 0,
          color: cfg.color,
          radius: cfg.radius,
          duration: 0.38,
          opacity: 0.62,
        });
      }
      const rSq = cfg.radius * cfg.radius;
      _boltStart.set(t.x, 0.45, t.z);
      for (let i = 0; i < gameState.zombies.length; i++) {
        const z = gameState.zombies[i];
        if (z.state === 'dying') continue;
        const dx = z.x - t.x;
        const dz = z.z - t.z;
        if (dx * dx + dz * dz > rSq) continue;
        zombies.applyShock(gameState, z.id, cfg.duration, true);
        const res = zombies.damageZombie(gameState, z.id, cfg.damage, false, true);
        if (res.killed) {
          audio.playZombiePop();
          if (net.role === 'host') {
            net.sendFx({ kind: 'sfx', sfx: 'zombiePop', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
          }
          if (res.type === 'hazmat') triggerHazmatDeathBurst(z);
        }
        const zScale = ZOMBIE_TYPES[z.type].scale;
        _boltEnd.set(z.x, 1.35 * zScale, z.z);
        vfx.spawnLightningBolt(_boltStart, _boltEnd, 0xfde047, 0.075, 0.42);
        if (net.role === 'host') {
          net.sendFx({
            kind: 'bolt',
            sx: _boltStart.x,
            sy: _boltStart.y,
            sz: _boltStart.z,
            ex: _boltEnd.x,
            ey: _boltEnd.y,
            ez: _boltEnd.z,
            color: 0xfde047,
            radius: 0.075,
            duration: 0.42,
          });
        }
        damageNumbers.spawn(_boltEnd, res.appliedDamage, 'shock', false);
        weapons.spawnSparks(_boltEnd, 0xfde047, 6);
      }
      t.timer = 0;
      dirtyHud = true;
      return;
    }

    if (t.type === 'freeze') {
      vfx.spawnBlastBall(_splashPos, cfg.radius, cfg.color, 0.42, 0.56);
      audio.playFreezeBurst(true);
      if (net.role === 'host') {
        net.sendFx({
          kind: 'blast',
          sfx: 'freeze',
          flag: true,
          sx: _splashPos.x,
          sy: _splashPos.y,
          sz: _splashPos.z,
          ex: 0,
          ey: 0,
          ez: 0,
          color: cfg.color,
          radius: cfg.radius,
          duration: 0.42,
          opacity: 0.56,
        });
      }
      const rSq = cfg.radius * cfg.radius;
      for (let i = 0; i < gameState.zombies.length; i++) {
        const z = gameState.zombies[i];
        if (z.state === 'dying') continue;
        const dx = z.x - t.x;
        const dz = z.z - t.z;
        if (dx * dx + dz * dz > rSq) continue;
        zombies.applyFreeze(gameState, z.id, cfg.duration);
        const res = zombies.damageZombie(gameState, z.id, cfg.damage, false, true);
        if (res.killed) {
          audio.playZombiePop();
          if (net.role === 'host') {
            net.sendFx({ kind: 'sfx', sfx: 'zombiePop', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
          }
          if (res.type === 'hazmat') triggerHazmatDeathBurst(z);
        }
        const zScale = ZOMBIE_TYPES[z.type].scale;
        _boltEnd.set(z.x, 1.35 * zScale, z.z);
        damageNumbers.spawn(_boltEnd, res.appliedDamage, 'freeze', false);
        weapons.spawnSparks(_boltEnd, 0x38bdf8, 6);
      }
      t.timer = 0;
      dirtyHud = true;
      return;
    }

    if (t.type === 'toxic') {
      t.stage = 'active';
      t.y = 0.08;
      t.vx = 0;
      t.vy = 0;
      t.vz = 0;
      t.timer = cfg.duration;
      t.tickTimer = 0.05;
      audio.playToxicHiss(true);
      vfx.spawnToxicPuffs(_splashPos, 10, cfg.radius * 0.45);
      if (net.role === 'host') {
        net.sendFx({
          kind: 'puffs',
          sfx: 'toxic',
          flag: true,
          sx: _splashPos.x,
          sy: _splashPos.y,
          sz: _splashPos.z,
          ex: 0,
          ey: 0,
          ez: 0,
          color: 0x4ade80,
          count: 10,
          radius: cfg.radius * 0.45,
        });
      }
      return;
    }

    if (t.type === 'flare') {
      t.stage = 'active';
      t.y = 0.08;
      t.vx = 0;
      t.vy = 0;
      t.vz = 0;
      t.timer = 9999; // Persists until the current wave ends
      audio.playFlareIgnite();
      if (net.role === 'host') {
        net.sendFx({ kind: 'sfx', sfx: 'flareIgnite', sx: t.x, sy: 0.1, sz: t.z, ex: 0, ey: 0, ez: 0, color: 0 });
      }
    }
  };

  const updateActiveThrowables = (dt: number) => {
    const list = gameState.activeThrowables;
    for (let i = list.length - 1; i >= 0; i--) {
      const t = list[i];
      if (t.stage === 'flying') {
        t.vy -= THROWABLE_PHYSICS.gravity * dt;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        t.z += t.vz * dt;
        if (t.y <= 0.08) {
          t.y = 0.08;
          if (net.role === 'client') {
            // Wait for host authoritative detonation snapshot & FX broadcast
            t.vx = 0;
            t.vy = 0;
            t.vz = 0;
          } else {
            detonateThrowable(t);
            if (t.timer <= 0) {
              list.splice(i, 1);
            }
          }
        }
        continue;
      }

      // Active lingering toxic cloud or burning white flare (flares persist all wave)
      if (t.type !== 'flare') {
        t.timer -= dt;
      }
      if (net.role !== 'client' && t.type === 'toxic') {
        const cfg = THROWABLES.toxic;
        t.tickTimer -= dt;
        if (t.tickTimer <= 0) {
          t.tickTimer = 0.7;
          _splashPos.set(t.x, 0.45, t.z);
          vfx.spawnToxicPuffs(_splashPos, 5, cfg.radius * 0.55);
          if (net.role === 'host') {
            net.sendFx({
              kind: 'puffs',
              sx: _splashPos.x,
              sy: _splashPos.y,
              sz: _splashPos.z,
              ex: 0,
              ey: 0,
              ez: 0,
              color: 0x4ade80,
              count: 5,
              radius: cfg.radius * 0.55,
            });
          }
          const rSq = cfg.radius * cfg.radius;
          for (let j = 0; j < gameState.zombies.length; j++) {
            const z = gameState.zombies[j];
            if (z.state === 'dying') continue;
            const dx = z.x - t.x;
            const dz = z.z - t.z;
            if (dx * dx + dz * dz > rSq) continue;
            zombies.applyToxic(gameState, z.id);
            const res = zombies.damageZombie(gameState, z.id, cfg.damage, false, true);
            if (res.killed) {
              audio.playZombiePop();
              if (net.role === 'host') {
                net.sendFx({ kind: 'sfx', sfx: 'zombiePop', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
              }
              if (res.type === 'hazmat') triggerHazmatDeathBurst(z);
            }
            const zScale = ZOMBIE_TYPES[z.type].scale;
            _boltEnd.set(z.x, 1.75 * zScale, z.z);
            damageNumbers.spawn(_boltEnd, res.appliedDamage, 'toxic', false);
            dirtyHud = true;
          }
        }
      }
      if (t.timer <= 0) {
        if (t.id < 0) clientPredThrowExpires.delete(t.id);
        list.splice(i, 1);
      }
    }
  };

  const fireSingleRound = (
    gun: GunData,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
  ): boolean => {
    const cfg = WEAPONS[gun.weaponId];
    const ammoCost = cfg.ammoPerShot ?? 1;
    let ammoType: AmmoTypeId = 'standard';
    let consumed = ammoCost;

    if (cfg.usesInternalCylinder) {
      const cur = gun.internalAmmo ?? 0;
      if (cur <= 0) {
        return false;
      }
      ammoType = gun.internalAmmoType ?? 'standard';
      consumed = Math.min(cur, ammoCost);
      gun.internalAmmo = cur - consumed;
    } else if (gameState.inVR) {
      const loadedMag = getLoadedMagForGun(gameState, gun);
      if (!loadedMag || !Number.isFinite(loadedMag.ammo) || loadedMag.ammo <= 0) {
        return false;
      }
      const popped = popMagRounds(loadedMag, ammoCost);
      ammoType = popped.ammoType;
      consumed = popped.removed;
      if (!Number.isFinite(consumed) || consumed <= 0) return false;
    } else {
      // Desktop consumes finite standard ammo OR finite special ammo reserve when toggled via Tab
      if (gameState.desktopAmmoType !== 'standard') {
        if (gameState.specialAmmo[gameState.desktopAmmoType] > 0) {
          ammoType = gameState.desktopAmmoType;
          consumed = consumeAmmoFromShelves(gameState, ammoType, ammoCost);
          if (gameState.specialAmmo[ammoType] <= 0) {
            gameState.desktopAmmoType = 'standard';
          }
        } else {
          gameState.desktopAmmoType = 'standard';
        }
      }
      if (ammoType === 'standard') {
        if (gameState.standardAmmo <= 0) {
          return false;
        }
        consumed = consumeAmmoFromShelves(gameState, 'standard', ammoCost);
      }
      if (consumed <= 0) return false;
    }

    const pelletCount =
      ammoCost > 1
        ? Math.max(1, Math.round(cfg.pellets * (consumed / ammoCost)))
        : cfg.pellets;

    const fireInterval = getEffectiveFireInterval(gun);
    weapons.triggerRecoilAndFlash(gun.id);
    audio.playGunshot(cfg.id, fireInterval);

    if (!weapons.getMuzzleWorldPosition(gun.id, _muzzleWorld)) {
      _muzzleWorld.copy(origin);
    }

    // Build orthonormal basis perpendicular to aim ray for accurate spread cone
    _sideAxis.crossVectors(direction, _upAxis);
    if (_sideAxis.lengthSq() < 0.0001) _sideAxis.set(1, 0, 0);
    _sideAxis.normalize();
    _perpUp.crossVectors(_sideAxis, direction).normalize();

    const baseDmg = getEffectiveDamageForGun(gun);
    const spread = getEffectiveSpreadForGun(gun);
    const tracerColor =
      ammoType === 'standard' ? undefined : AMMO_TYPES[ammoType].tracerColor;
    const maxHits = ammoType === 'ap' ? 2 : 1;

    let anyHit = false;
    let anyHeadshot = false;
    let anyKill = false;

    for (let p = 0; p < pelletCount; p++) {
      _pelletDir.copy(direction);
      if (spread > 0) {
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random()) * spread;
        _pelletDir.addScaledVector(_sideAxis, Math.cos(angle) * radius);
        _pelletDir.addScaledVector(_perpUp, Math.sin(angle) * radius);
        _pelletDir.normalize();
      }

      _raycaster.set(origin, _pelletDir);
      _raycaster.far = cfg.range;

      const hits = _raycaster.intersectObjects(zombies.hitTargets, true);
      let endPoint = _hitPoint.copy(origin).addScaledVector(_pelletDir, cfg.range);
      let pelletHeadshot = false;

      const hitZombieIds = new Set<number>();
      let hitsApplied = 0;

      for (let hIdx = 0; hIdx < hits.length && hitsApplied < maxHits; hIdx++) {
        const h = hits[hIdx];
        const zombieId = Number(h.object.userData?.zombieId);
        if (!(zombieId > 0) || hitZombieIds.has(zombieId)) continue;
        hitZombieIds.add(zombieId);
        hitsApplied += 1;
        endPoint = h.point;

        // Riot Officer ballistic shield blocks frontal shots (0 dmg + metallic pling!)
        if (h.object.userData?.isShield) {
          audio.playShieldPling();
          weapons.spawnSparks(h.point, 0xe2e8f0, 7);
          damageNumbers.spawn(h.point, 0, 'armor', false);
          continue;
        }

        const wasHeadshot = Boolean(h.object.userData.isHead);
        const zTarget = gameState.zombies.find((item) => item.id === zombieId);
        const isArmoredTarget =
          zTarget?.type === 'brute' ||
          zTarget?.type === 'giant' ||
          zTarget?.sizeVariant === 'brute' ||
          zTarget?.sizeVariant === 'giant';
        const bruteBonus = ammoType === 'ap' && isArmoredTarget ? 1.4 : 1.0;
        const dmg =
          (wasHeadshot ? baseDmg * cfg.headshotMultiplier : baseDmg) *
          bruteBonus;

        const result = zombies.damageZombie(gameState, zombieId, dmg, wasHeadshot);
        if (net.role === 'client') {
          net.sendEvent({
            type: 'dmg',
            from: net.playerId,
            zid: zombieId,
            dmg,
            hs: wasHeadshot,
            popHelmet: Boolean(result.helmetPopped),
            ammo: ammoType,
            ts: Date.now(),
          });
        }
        if (result.helmetPopped) {
          audio.playHelmetPop();
          weapons.spawnSparks(h.point, 0xfacc15, 9);
          damageNumbers.spawn(h.point, 0, 'armor', true);
          continue;
        }

        if (zTarget) {
          applySpecialAmmoOnHit(ammoType, zTarget, h.point, dmg, false);
        }

        anyHit = true;
        if (wasHeadshot) {
          anyHeadshot = true;
          pelletHeadshot = true;
        }
        if (result.killed) {
          anyKill = true;
          if (result.type === 'hazmat' && zTarget) {
            triggerHazmatDeathBurst(zTarget);
          }
        }

        const { sparkColor, dmgKind } = getAmmoHitVisuals(
          ammoType,
          wasHeadshot,
          result.armored,
        );
        damageNumbers.spawn(h.point, result.appliedDamage, dmgKind, wasHeadshot);
        weapons.spawnSparks(
          h.point,
          result.shattered ? 0xbae6fd : sparkColor,
          result.shattered ? 9 : result.armored ? 7 : wasHeadshot ? 6 : 4,
        );
      }

      if (hitsApplied === 0) {
        const groundHit = _raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
        if (groundHit && origin.distanceTo(groundHit) < cfg.range) {
          endPoint = groundHit;
          weapons.spawnSparks(groundHit, 0x94a3b8, 2);
        }
      }

      weapons.spawnTracer(_muzzleWorld, endPoint, pelletHeadshot, tracerColor);
      if (net.role !== 'solo') {
        net.sendFx({
          kind: 'tracer',
          wid: cfg.id,
          sx: _muzzleWorld.x,
          sy: _muzzleWorld.y,
          sz: _muzzleWorld.z,
          ex: endPoint.x,
          ey: endPoint.y,
          ez: endPoint.z,
          color: tracerColor ?? (pelletHeadshot ? 0xfacc15 : 0xfff0b3),
        });
      }
    }

    if (anyHit) {
      audio.playZombieHit(anyHeadshot);
      if (anyKill) audio.playZombiePop();
      gameState.hitMarker.kind = anyHeadshot ? 'head' : 'body';
      gameState.hitMarker.timer = 0.18;
    }

    emitHudNow();
    return true;
  };

  const shootFromRay = (
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    vrHand?: HandSide,
  ) => {
    if (gameState.phase === 'title' || gameState.phase === 'gameover') return;

    const gun = gameState.inVR
      ? vrHand
        ? getGunInHand(gameState, vrHand)
        : getPrimaryGun(gameState)
      : getPrimaryGun(gameState);
    if (!gun) return;
    if (
      gameState.inVR &&
      gun.location !== 'hand-left' &&
      gun.location !== 'hand-right'
    ) {
      return;
    }
    if (gun.cooldownTimer > 0 || gun.burstRemaining > 0) return;

    const cfg = WEAPONS[gun.weaponId];
    if (cfg.spinUpTime && (gun.spinCharge ?? 0) < 0.99) {
      // Rotary barrels / chainsaw motor are still spinning up; main loop ramps spinCharge while trigger is held
      return;
    }
    if (cfg.isMelee) {
      performMeleeAttack(gun, gameState.inVR ? undefined : direction, true);
      return;
    }
    const fired = fireSingleRound(gun, origin, direction);
    if (!fired) {
      gun.cooldownTimer = 0.22;
      audio.playDryFire();
      return;
    }

    const fireInterval = getEffectiveFireInterval(gun);
    gun.cooldownTimer = fireInterval;
    gameState.shotCooldownTimer = fireInterval;

    if (cfg.burstCount && cfg.burstCount > 1) {
      gun.burstRemaining = cfg.burstCount - 1;
      gun.burstTimer = cfg.burstInterval ?? 0.068;
    }
  };

  const performMeleeAttack = (
    gun: GunData,
    desktopForward?: THREE.Vector3,
    forceSwing = false,
  ) => {
    const cfg = WEAPONS[gun.weaponId];
    const isMeleeWeapon = Boolean(cfg.isMelee);
    if (cfg.noBayonet && !isMeleeWeapon) return;
    if ((!isMeleeWeapon && !gun.hasBayonet) || gun.meleeCooldown > 0) return;

    let tipOk = weapons.getBayonetTipWorldPosition(gun.id, _bayonetTip);
    if (!tipOk) {
      if (!desktopForward) return;
      _bayonetTip.copy(camera.position).addScaledVector(desktopForward, 1.1);
      tipOk = true;
    }

    const meleeRange = desktopForward
      ? (cfg.meleeRangePC ?? 2.6)
      : (cfg.meleeRangeVR ?? 0.85);
    const meleeCooldown = cfg.meleeCooldown ?? 0.45;
    const bodyDmg = isMeleeWeapon ? (cfg.meleeDamage ?? 3) : 7;
    const headDmg = isMeleeWeapon ? (cfg.meleeHeadDamage ?? 5) : 10;

    let hitZombie: (typeof gameState.zombies)[number] | null = null;
    let bestDist = meleeRange;
    let isHead = false;

    for (let i = 0; i < gameState.zombies.length; i++) {
      const z = gameState.zombies[i];
      if (z.state === 'dying') continue;
      const zScale = ZOMBIE_TYPES[z.type].scale;
      const meleeReachBonus = (zScale - 1) * 0.35;
      if (desktopForward) {
        _zombiePos.set(z.x - camera.position.x, 0, z.z - camera.position.z);
        const horizDist = _zombiePos.length();
        if (horizDist >= bestDist + meleeReachBonus || horizDist < 0.01) continue;
        _zombiePos.normalize();
        const fwdDot =
          _zombiePos.x * desktopForward.x + _zombiePos.z * desktopForward.z;
        if (fwdDot < 0.35) continue;
        bestDist = horizDist;
        hitZombie = z;
        isHead = desktopForward.y > -0.05;
      } else {
        // Horizontal XZ distance + vertical body envelope scaled for Giants
        if (_bayonetTip.y < 0.25 || _bayonetTip.y > 2.15 * zScale) continue;
        const dx = z.x - _bayonetTip.x;
        const dz = z.z - _bayonetTip.z;
        const dXZ = Math.hypot(dx, dz);
        if (dXZ < bestDist + meleeReachBonus) {
          bestDist = dXZ;
          hitZombie = z;
          isHead = _bayonetTip.y >= 1.32 * zScale;
        }
      }
    }

    const isChainsaw = cfg.id === 'chainsaw';
    if (desktopForward || forceSwing) {
      if (!isChainsaw) {
        weapons.triggerBayonetJab(gun.id);
      }
      gun.meleeCooldown = meleeCooldown;
      if (!isChainsaw || hitZombie) {
        audio.playBayonetHit();
      }
    }

    if (hitZombie) {
      if (!desktopForward && !forceSwing) {
        if (!isChainsaw) {
          weapons.triggerBayonetJab(gun.id);
        }
        gun.meleeCooldown = meleeCooldown;
        audio.playBayonetHit();
      }
      const zScale = ZOMBIE_TYPES[hitZombie.type].scale;
      const meleeDmg = isHead ? headDmg : bodyDmg;
      const res = zombies.damageZombie(gameState, hitZombie.id, meleeDmg, isHead);
      if (net.role === 'client') {
        net.sendEvent({
          type: 'dmg',
          from: net.playerId,
          zid: hitZombie.id,
          dmg: meleeDmg,
          hs: isHead,
          popHelmet: Boolean(res.helmetPopped),
          ts: Date.now(),
        });
      }
      // Slight melee knockback away from cart
      if (hitZombie.side === 'front') {
        hitZombie.z -= 0.22;
      } else {
        const pushDir = hitZombie.side === 'left' ? -1 : 1;
        hitZombie.x += pushDir * 0.22;
      }

      const fxPos = desktopForward
        ? _zombiePos.set(
            hitZombie.x,
            (isHead ? 1.58 : 1.15) * zScale,
            hitZombie.z,
          )
        : _bayonetTip;
      damageNumbers.spawn(fxPos, res.appliedDamage, 'melee', isHead);
      weapons.spawnSparks(
        fxPos,
        res.armored ? 0xcbd5e1 : isHead ? 0xfacc15 : 0xef4444,
        10,
      );
      weapons.spawnSlashArc(fxPos, camera.position, isHead);
      if (res.killed) {
        audio.playZombiePop();
        if (res.type === 'hazmat') triggerHazmatDeathBurst(hitZombie);
      }
      dirtyHud = true;
    }
  };

  const interactWithTurretDesktop = (pid: PedestalId, secondary: boolean): boolean => {
    const ped = gameState.pedestals[pid];
    if (!ped?.hasTurret) return false;

    if (secondary) {
      if (ped.turretGunId === null) return false;
      const mounted = gameState.guns.find((g) => g.id === ped.turretGunId);
      ped.turretGunId = null;
      ped.turretBurstRemaining = 0;
      if (mounted) {
        mounted.location = getFirstFreeHolster(gameState) ?? 'holster-left';
        gameState.activeGunId = mounted.id;
      }
      audio.playHolster();
      emitHudNow();
      return true;
    }

    if (ped.turretGunId === null) {
      const primary = getPrimaryGun(gameState);
      if (!primary || !canMountWeaponOnTurret(primary.weaponId)) {
        audio.playErrorBuzz();
        return false;
      }
      primary.location = getTurretLocationForPedestal(pid);
      primary.burstRemaining = 0;
      ped.turretGunId = primary.id;
      ped.turretCooldown = 0.25;
      ped.turretBurstRemaining = 0;
      // Auto-load a spare mag if mounting on desktop without one already inserted
      if (primary.loadedMagId === null) {
        const spares = gameState.magazines
          .filter((m) => m.location !== 'gun')
          .sort((a, b) => b.maxAmmo - a.maxAmmo);
        if (spares.length > 0) {
          spares[0].location = 'gun';
          primary.loadedMagId = spares[0].id;
        }
      }
      const nextGun = gameState.guns.find((g) => !isTurretLocation(g.location));
      gameState.activeGunId = nextGun ? nextGun.id : 0;
      audio.playMagIn();
      emitHudNow();
      return true;
    }

    return reloadTurretMagDesktop(pid);
  };

  const interactWithObject = (
    obj: THREE.Object3D,
    vrHand?: HandSide,
    secondary = false,
  ): boolean => {
    const action = parseInteractAction(obj);
    if (!action) return false;

    if (action.startsWith('turret:')) {
      if (gameState.inVR) return false;
      return interactWithTurretDesktop(action.slice(7) as PedestalId, secondary);
    }
    if (action === 'nextWave') {
      startNextWave();
      return true;
    }
    if (action === 'toggleTesla') {
      if (!gameState.hasTeslaCart) return false;
      gameState.teslaEnabled = !gameState.teslaEnabled;
      audio.playLeverSwitch(gameState.teslaEnabled);
      emitHudNow();
      return true;
    }
    if (action === 'toggleArtillery') {
      if (!gameState.hasArtilleryCart) return false;
      gameState.artilleryEnabled = !gameState.artilleryEnabled;
      audio.playLeverSwitch(gameState.artilleryEnabled);
      emitHudNow();
      return true;
    }
    if (action === 'artillery:slot') {
      if (gameState.inVR) return false;
      const ab = gameState.artilleryBox;
      // Right-click unloads machine or 1 finite crate back to shelves
      if (secondary && ab && (ab.isMachine || ab.amount > 0)) {
        if (ab.isMachine) {
          const freeSlot = getFirstFreeSideShelfSlot(gameState);
          if (freeSlot !== -1) {
            gameState.sideShelfSlots[freeSlot] = {
              kind: 'throwable',
              id: ab.id,
              amount: 1,
              large: true,
              isMachine: true,
            };
            gameState.artilleryBox = null;
            audio.playHolster();
            emitHudNow();
            return true;
          }
          audio.playErrorBuzz();
          return false;
        }
        const take = Math.min(THROWABLES[ab.id].crateCount, ab.amount);
        const leftover = addThrowableToShelves(gameState, ab.id, take);
        const removed = take - leftover;
        if (removed > 0) {
          ab.amount -= removed;
          if (ab.amount <= 0) gameState.artilleryBox = null;
          audio.playHolster();
          emitHudNow();
          return true;
        }
        audio.playErrorBuzz();
        return false;
      }
      // Left-click loads a grenade machine first if slot empty & one is on the shelf
      if (!ab) {
        const machIdx = gameState.sideShelfSlots.findIndex(
          (s) => s?.kind === 'throwable' && s.isMachine,
        );
        if (machIdx !== -1) {
          const ms = gameState.sideShelfSlots[machIdx];
          if (ms && ms.kind === 'throwable') {
            gameState.artilleryBox = { id: ms.id, amount: 1, isMachine: true };
            gameState.sideShelfSlots[machIdx] = null;
            audio.playMagIn();
            emitHudNow();
            return true;
          }
        }
      }
      if (ab?.isMachine) {
        audio.playErrorBuzz();
        return false;
      }
      // Otherwise load up to 1 finite crate of selected desktop throwable from shelves
      const loadType = ab?.id ?? gameState.desktopThrowable;
      if (!loadType || gameState.throwableReserve[loadType] <= 0) {
        audio.playErrorBuzz();
        return false;
      }
      const perCrate = THROWABLES[loadType].crateCount;
      const cap = perCrate * ARTILLERY_CONFIG.maxStackBoxes;
      const current = ab ? ab.amount : 0;
      const space = cap - current;
      if (space <= 0) {
        audio.playErrorBuzz();
        return false;
      }
      const toLoad = Math.min(perCrate, space, gameState.throwableReserve[loadType]);
      const taken = consumeThrowableFromShelves(gameState, loadType, toLoad);
      if (taken > 0) {
        gameState.artilleryBox = { id: loadType, amount: current + taken };
        audio.playMagIn();
        emitHudNow();
        return true;
      }
      return false;
    }
    if (action === 'crushScrap') {
      crushScrap();
      return true;
    }
    if (action === 'restart') {
      if (net.role === 'client') {
        net.sendEvent({ type: 'restart', from: net.playerId, ts: Date.now() });
      } else {
        startNewRun();
      }
      return true;
    }
    if (action.startsWith('offer:')) {
      const idx = Number(action.slice(6));
      buyOffer(idx, vrHand);
      return true;
    }
    if (action.startsWith('sz:')) {
      const parts = action.split(':');
      const side = parts[1] as 'left' | 'right';
      const idx = Number(parts[2]);
      const szList = side === 'left' ? gameState.safeZoneOffersLeft : gameState.safeZoneOffersRight;
      const szSold = side === 'left' ? gameState.safeZoneSoldLeft : gameState.safeZoneSoldRight;
      const offer = szList[idx];
      const cashBefore = gameState.cash;
      if (side === 'left') {
        buyOfferFromList(
          gameState.safeZoneOffersLeft,
          gameState.safeZoneSoldLeft,
          idx,
          vrHand,
          () => world.triggerSafeZoneError('left', idx),
          () => world.refreshSafeZoneBoards(gameState),
        );
      } else {
        buyOfferFromList(
          gameState.safeZoneOffersRight,
          gameState.safeZoneSoldRight,
          idx,
          vrHand,
          () => world.triggerSafeZoneError('right', idx),
          () => world.refreshSafeZoneBoards(gameState),
        );
      }
      const spent = Math.max(0, cashBefore - gameState.cash);
      if (offer && (spent > 0 || szSold[idx])) {
        if (net.role === 'client') {
          net.sendEvent({
            type: 'buy',
            from: net.playerId,
            list: side === 'left' ? 'safeLeft' : 'safeRight',
            idx,
            spent,
            offer,
            sold: Boolean(szSold[idx]),
            ts: Date.now(),
          });
        } else {
          publishHostSnapshot(true);
        }
      }
      return true;
    }
    if (action === 'machine:grenade') {
      const res = dispenseGrenadeMachine(gameState);
      if (res.ok) {
        audio.playMachineDispense();
        world.triggerMachineFlash('grenade');
        emitHudNow();
      } else {
        audio.playErrorBuzz();
      }
      return res.ok;
    }
    if (action.startsWith('machine:ammo:')) {
      const ammoType = action.slice(13) as AmmoTypeId;
      const res = dispenseAmmoMachine(gameState, ammoType);
      if (res.ok) {
        audio.playMachineDispense();
        world.triggerMachineFlash(ammoType);
        emitHudNow();
      } else {
        audio.playErrorBuzz();
      }
      return res.ok;
    }
    if (action.startsWith('station:')) {
      const parts = action.split(':');
      buyStationItem(Number(parts[1]), Number(parts[2]), vrHand);
      return true;
    }
    if (action.startsWith('shelf:')) {
      if (gameState.inVR) return false;
      const idx = Number(action.slice(6));
      const s = gameState.sideShelfSlots[idx];
      if (!s) return false;
      if (s.kind === 'attachment') {
        const primary = getPrimaryGun(gameState);
        if (primary && gunNeedsAttachment(primary, s.id)) {
          setGunAttachment(primary, s.id, true);
          gameState.sideShelfSlots[idx] = null;
          audio.playMagIn();
          emitHudNow();
          return true;
        }
        audio.playErrorBuzz();
        return false;
      }
      if (s.kind === 'ammo') {
        gameState.desktopAmmoType = s.id;
        audio.playHolster();
        emitHudNow();
        return true;
      }
      if (s.kind === 'throwable') {
        gameState.desktopThrowable = s.id;
        audio.playHolster();
        emitHudNow();
        return true;
      }
      return false;
    }
    if (action === 'remover:gun') {
      if (gameState.inVR || !gameState.hasAttachmentRemover) return false;
      const docked = getGunAtLocation(gameState, 'remover');
      if (!docked) {
        const primary = getPrimaryGun(gameState);
        if (!primary) return false;
        dockGunInRemover(primary);
        const nextGun = gameState.guns.find(
          (g) => !isTurretLocation(g.location) && g.location !== 'remover',
        );
        gameState.activeGunId = nextGun ? nextGun.id : 0;
        audio.playMagOut();
        emitHudNow();
        return true;
      }
      reattachFromRemoverPads(docked);
      docked.location = getFirstFreeHolster(gameState) ?? 'holster-left';
      gameState.activeGunId = docked.id;
      audio.playMagIn();
      emitHudNow();
      return true;
    }
    if (action.startsWith('remover:pad:')) {
      if (gameState.inVR || !gameState.hasAttachmentRemover) return false;
      const padIdx = Number(action.slice(12));
      const att = gameState.removerAttachments[padIdx];
      if (!att) return false;
      const primary = getPrimaryGun(gameState);
      if (primary && gunNeedsAttachment(primary, att)) {
        setGunAttachment(primary, att, true);
        gameState.removerAttachments[padIdx] = null;
        audio.playMagIn();
        emitHudNow();
        return true;
      }
      const freeSlot = getFirstFreeSideShelfSlot(gameState);
      if (freeSlot !== -1) {
        gameState.sideShelfSlots[freeSlot] = { kind: 'attachment', id: att };
        gameState.removerAttachments[padIdx] = null;
        audio.playHolster();
        emitHudNow();
        return true;
      }
      audio.playErrorBuzz();
      return false;
    }
    return false;
  };

  const input = createInputManager(
    renderer.domElement,
    camera,
    gameState,
    weapons,
    {
      shootFromRay,
      onVRGripToggle: handleVRGripToggle,
      reload,
      interactWithObject,
      startNextWave,
      triggerOverdrive,
      tryPressDepartButton(hand, origin, direction) {
        if (
          !gameState.hasOverdrive ||
          gameState.phase !== 'wave' ||
          gameState.overdriveCooldownWaves > 0
        ) {
          return false;
        }
        const btnHitbox = world.getDepartButtonHitbox();
        world.leverAnchor.getWorldPosition(_leverPos);
        if (
          weapons.getHandWorldPosition(hand, _handPos) &&
          _handPos.distanceTo(_leverPos) <= 0.36
        ) {
          triggerOverdrive();
          return true;
        }
        _raycaster.set(origin, direction);
        _raycaster.far = 1.8;
        const hits = _raycaster.intersectObject(btnHitbox, false);
        if (hits.length > 0) {
          triggerOverdrive();
          return true;
        }
        return false;
      },
      selectWeaponByIndex(idx) {
        const unmounted = gameState.guns.filter((g) => !isTurretLocation(g.location));
        const gun = unmounted[idx];
        if (!gun) return;
        gameState.activeGunId = gun.id;
        emitHudNow();
      },
      cycleAmmoType() {
        const available: AmmoTypeId[] = [
          'standard',
          ...SPECIAL_AMMO_ORDER.filter((t) => gameState.specialAmmo[t] > 0),
        ];
        if (available.length <= 1) return;
        const curIdx = available.indexOf(gameState.desktopAmmoType);
        gameState.desktopAmmoType = available[(curIdx + 1) % available.length];
        emitHudNow();
      },
      cycleThrowable() {
        const available = THROWABLE_ORDER.filter(
          (t) => gameState.throwableReserve[t] > 0,
        );
        if (available.length === 0) {
          gameState.desktopThrowable = null;
          return;
        }
        const curIdx = gameState.desktopThrowable
          ? available.indexOf(gameState.desktopThrowable)
          : -1;
        gameState.desktopThrowable = available[(curIdx + 1) % available.length];
        emitHudNow();
      },
      setThrowPreview(origin, direction, vrHand) {
        if (!origin || !direction) {
          vfx.updateThrowPreview(null, null, null);
          return;
        }
        const type = gameState.inVR
          ? vrHand
            ? gameState.heldThrowables[vrHand]
            : null
          : gameState.desktopThrowable &&
              gameState.throwableReserve[gameState.desktopThrowable] > 0
            ? gameState.desktopThrowable
            : null;
        if (!type) {
          vfx.updateThrowPreview(null, null, null);
          return;
        }
        computeThrowVelocity(direction, _throwVel);
        vfx.updateThrowPreview(origin, _throwVel, type);
      },
      releaseThrowable(origin, direction, vrHand) {
        vfx.updateThrowPreview(null, null, null);
        if (gameState.phase === 'title' || gameState.phase === 'gameover') {
          return false;
        }
        let type: ThrowableId | null = null;
        if (gameState.inVR) {
          if (!vrHand) return false;
          type = gameState.heldThrowables[vrHand];
          if (!type) return false;
          gameState.heldThrowables[vrHand] = null;
        } else {
          type = gameState.desktopThrowable;
          if (!type || gameState.throwableReserve[type] <= 0) {
            return false;
          }
          consumeThrowableFromShelves(gameState, type, 1);
          if (gameState.throwableReserve[type] <= 0) {
            const next = THROWABLE_ORDER.find(
              (t) => gameState.throwableReserve[t] > 0,
            );
            gameState.desktopThrowable = next ?? null;
          }
        }
        computeThrowVelocity(direction, _throwVel);
        if (net.role === 'client') {
          const predId = -(++clientPredThrowCounter);
          clientPredThrowExpires.set(predId, performance.now() + 450);
          gameState.activeThrowables.push({
            id: predId,
            type,
            stage: 'flying',
            x: origin.x,
            y: origin.y,
            z: origin.z,
            vx: _throwVel.x,
            vy: _throwVel.y,
            vz: _throwVel.z,
            timer: THROWABLES[type].duration,
            maxTimer: THROWABLES[type].duration,
            tickTimer: 0,
          });
          net.sendEvent({
            type: 'throw',
            from: net.playerId,
            throwType: type,
            x: origin.x,
            y: origin.y,
            z: origin.z,
            vx: _throwVel.x,
            vy: _throwVel.y,
            vz: _throwVel.z,
            ts: Date.now(),
          });
        } else {
          gameState.activeThrowables.push({
            id: gameState.nextThrowableId++,
            type,
            stage: 'flying',
            x: origin.x,
            y: origin.y,
            z: origin.z,
            vx: _throwVel.x,
            vy: _throwVel.y,
            vz: _throwVel.z,
            timer: THROWABLES[type].duration,
            maxTimer: THROWABLES[type].duration,
            tickTimer: 0,
          });
          if (net.role === 'host') {
            net.sendFx({
              kind: 'sfx',
              sfx: 'grenadeThrow',
              sx: origin.x,
              sy: origin.y,
              sz: origin.z,
              ex: 0,
              ey: 0,
              ez: 0,
              color: 0,
            });
            publishHostSnapshot(true);
          }
        }
        audio.playGrenadeThrow();
        emitHudNow();
        return true;
      },
      jabBayonet() {
        const gun = getPrimaryGun(gameState);
        if (!gun) return;
        if (!gun.hasBayonet && !WEAPONS[gun.weaponId].isMelee) return;
        camera.getWorldDirection(_burstDir);
        performMeleeAttack(gun, _burstDir, true);
      },
      toggleMute() {
        gameState.muted = !gameState.muted;
        audio.setMuted(gameState.muted);
        emitHudNow();
      },
      onDebugJump() {
        debugJumpToStop27();
      },
      getInteractables() {
        if (gameState.phase === 'gameover') {
          return gameState.inVR ? world.getGameOverInteractables() : [];
        }
        const turrets = gameState.inVR
          ? []
          : world.getTurretInteractables().filter((obj) => {
              const action = parseInteractAction(obj);
              if (!action?.startsWith('turret:')) return false;
              const pid = action.slice(7) as PedestalId;
              return gameState.pedestals[pid].hasTurret;
            });
        if (gameState.phase === 'station' && world.isStationInteractive()) {
          return [...world.getStationInteractables(), ...turrets];
        }
        if (gameState.phase === 'shop') {
          const shopOpen = world.isShopInteractive();
          const szOpen = gameState.inSafeZone && gameState.safeZoneTradersOpen;
          const shopItems = world.interactables.filter((obj) => {
            const act = String(obj.userData?.interactAction ?? '');
            if (gameState.inVR && (act.startsWith('shelf:') || act === 'artillery:slot')) {
              return false;
            }
            if (!shopOpen && (act.startsWith('offer:') || act === 'crushScrap')) {
              return false;
            }
            if (!szOpen && act.startsWith('sz:')) {
              return false;
            }
            return true;
          });
          return [...shopItems, ...turrets];
        }
        if (
          gameState.phase === 'wave' &&
          !gameState.inVR &&
          gameState.hasOverdrive &&
          gameState.overdriveCooldownWaves === 0
        ) {
          return [world.getDepartButtonHitbox(), ...turrets];
        }
        return turrets;
      },
      getLaserTargetDistance(origin, direction) {
        _raycaster.set(origin, direction);
        _raycaster.far = WEAPONS.pistol.range;

        if (gameState.phase === 'gameover' && gameState.inVR) {
          const goHits = _raycaster.intersectObjects(
            world.getGameOverInteractables(),
            false,
          );
          if (goHits.length > 0) {
            return {
              distance: goHits[0].distance,
              hoveredInteractable: goHits[0].object,
            };
          }
          return { distance: 6, hoveredInteractable: null };
        }

        if (gameState.phase === 'station' && world.isStationInteractive()) {
          const stHits = _raycaster.intersectObjects(
            world.getStationInteractables(),
            false,
          );
          if (stHits.length > 0) {
            return {
              distance: stHits[0].distance,
              hoveredInteractable: stHits[0].object,
            };
          }
        }

        if (gameState.phase === 'shop') {
          const shopOpen = world.isShopInteractive();
          const szOpen = gameState.inSafeZone && gameState.safeZoneTradersOpen;
          const uiHits = _raycaster
            .intersectObjects(world.interactables, false)
            .filter((hit) => {
              const act = String(hit.object.userData?.interactAction ?? '');
              if (act.startsWith('shelf:') || act === 'artillery:slot') return false;
              if (!shopOpen && (act.startsWith('offer:') || act === 'crushScrap')) {
                return false;
              }
              if (!szOpen && act.startsWith('sz:')) {
                return false;
              }
              return true;
            });
          if (uiHits.length > 0) {
            return {
              distance: uiHits[0].distance,
              hoveredInteractable: uiHits[0].object,
            };
          }
        }

        const zHits = _raycaster.intersectObjects(zombies.hitTargets, true);
        const valid = zHits.find((h) => Number(h.object.userData?.zombieId) > 0);
        if (valid) {
          return { distance: valid.distance, hoveredInteractable: null };
        }
        return { distance: 26, hoveredInteractable: null };
      },
      onHoverInteractable(obj) {
        lastHoveredInteractable = obj;
        world.setHoveredInteractable(obj);
        const nextPrompt = world.getInteractPrompt(obj, gameState);
        if (nextPrompt !== gameState.hoveredPrompt) {
          gameState.hoveredPrompt = nextPrompt;
          dirtyHud = true;
        }
      },
      onPointerLockChange() {
        emitHudNow();
      },
    },
  );

  input.setupVRControllers(cameraRig, renderer);

  let autoStartOnNextVRSession = true;

  renderer.xr.addEventListener('sessionstart', () => {
    const shouldAutoStart = autoStartOnNextVRSession;
    autoStartOnNextVRSession = true;
    input.onEnterVRSession();
    cameraRig.position.set(0, CART_CONFIG.deckY, 0);
    cameraRig.rotation.set(0, 0, 0);
    if (shouldAutoStart && gameState.phase === 'title' && net.role !== 'client') {
      startNewRun();
    } else {
      emitHudNow();
    }
  });

  renderer.xr.addEventListener('sessionend', () => {
    input.onExitVRSession();
    emitHudNow();
  });

  const onResize = () => {
    if (renderer.xr.isPresenting) return;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);

  let lastFrameMs = performance.now();
  let titleOrbitAngle = 0;

  renderer.setAnimationLoop((nowMs) => {
    const dt = Math.min(Math.max((nowMs - lastFrameMs) / 1000, 0.0001), 0.05);
    lastFrameMs = nowMs;

    if (gameState.shotCooldownTimer > 0) {
      gameState.shotCooldownTimer = Math.max(0, gameState.shotCooldownTimer - dt);
    }
    for (let i = 0; i < gameState.guns.length; i++) {
      const g = gameState.guns[i];
      if (g.cooldownTimer > 0) {
        g.cooldownTimer = Math.max(0, g.cooldownTimer - dt);
      }
      if (g.meleeCooldown > 0) {
        g.meleeCooldown = Math.max(0, g.meleeCooldown - dt);
      }
      // Continue queued 3-round Burst Carbine shots (turret guns manage their own burst in updateTurrets)
      if (g.burstRemaining > 0 && !isTurretLocation(g.location)) {
        g.burstTimer -= dt;
        if (g.burstTimer <= 0) {
          g.burstRemaining -= 1;
          g.burstTimer = WEAPONS[g.weaponId].burstInterval ?? 0.068;
          let ok = false;
          if (gameState.inVR) {
            ok = weapons.getMuzzleRay(g.id, _burstOrigin, _burstDir);
          } else {
            camera.getWorldPosition(_burstOrigin);
            camera.getWorldDirection(_burstDir);
            ok = true;
          }
          if (ok) {
            const shotOk = fireSingleRound(g, _burstOrigin, _burstDir);
            if (!shotOk) g.burstRemaining = 0;
          }
        }
      }
    }
    if (gameState.unarmedWarningTimer > 0) {
      gameState.unarmedWarningTimer = Math.max(
        0,
        gameState.unarmedWarningTimer - dt,
      );
      if (gameState.unarmedWarningTimer === 0) {
        dirtyHud = true;
      }
    }
    if (gameState.hitMarker.timer > 0) {
      gameState.hitMarker.timer = Math.max(0, gameState.hitMarker.timer - dt);
      if (gameState.hitMarker.timer === 0) {
        gameState.hitMarker.kind = null;
        dirtyHud = true;
      }
    }
    if (gameState.cartHitFlashTimer > 0) {
      gameState.cartHitFlashTimer = Math.max(0, gameState.cartHitFlashTimer - dt);
      if (gameState.cartHitFlashTimer === 0) dirtyHud = true;
    }
    if (gameState.playerHitFlashTimer > 0) {
      gameState.playerHitFlashTimer = Math.max(
        0,
        gameState.playerHitFlashTimer - dt,
      );
      if (gameState.playerHitFlashTimer === 0) dirtyHud = true;
    }
    if (gameState.playerRegenDelayTimer > 0) {
      gameState.playerRegenDelayTimer = Math.max(
        0,
        gameState.playerRegenDelayTimer - dt,
      );
    } else if (
      gameState.phase !== 'gameover' &&
      gameState.playerHp < gameState.maxPlayerHp
    ) {
      gameState.playerHp = Math.min(
        gameState.maxPlayerHp,
        gameState.playerHp + 18 * dt,
      );
    }

    if (gameState.isReloading) {
      gameState.reloadTimer -= dt;
      if (gameState.reloadTimer <= 0) {
        gameState.isReloading = false;
        gameState.reloadTimer = 0;
        gameState.ammo = gameState.magSize;
        dirtyHud = true;
      }
    }

    input.update(dt);

    // Update rotary barrel (minigun) & chainsaw spin-up / spin-down & motor audio
    let maxMinigunSpin = 0;
    let maxChainsawSpin = 0;
    const isPlayable =
      gameState.phase === 'wave' ||
      gameState.phase === 'driving' ||
      gameState.phase === 'shop' ||
      gameState.phase === 'station';
    const desktopPrimaryId = gameState.inVR ? -1 : (getPrimaryGun(gameState)?.id ?? -1);
    for (let i = 0; i < gameState.guns.length; i++) {
      const g = gameState.guns[i];
      const gCfg = WEAPONS[g.weaponId];
      if (!gCfg.spinUpTime) continue;
      let wantsSpin = false;
      if (isPlayable) {
        if (isTurretLocation(g.location)) {
          const pid = g.location.slice(7) as PedestalId;
          wantsSpin = gameState.pedestals[pid].turretTargetZombieId !== null;
        } else if (gameState.inVR) {
          if (g.location === 'hand-left' || g.location === 'hand-right') {
            wantsSpin = input.isTriggerHeld(g.location);
          }
        } else if (g.id === desktopPrimaryId) {
          wantsSpin = input.isTriggerHeld();
        }
      }
      const prev = g.spinCharge ?? 0;
      const next = wantsSpin
        ? Math.min(1, prev + dt / gCfg.spinUpTime)
        : Math.max(0, prev - dt / (gCfg.spinDownTime ?? 0.9));
      g.spinCharge = next;
      weapons.setBarrelSpinLevel(g.id, next);
      if (!isTurretLocation(g.location)) {
        if (g.weaponId === 'chainsaw') {
          if (next > maxChainsawSpin) maxChainsawSpin = next;
        } else if (next > maxMinigunSpin) {
          maxMinigunSpin = next;
        }
      }
    }
    audio.setMinigunSpinLevel(maxMinigunSpin);
    audio.setChainsawSpinLevel(maxChainsawSpin);

    if (!gameState.inVR) {
      if (gameState.phase === 'title') {
        titleOrbitAngle += dt * 0.18;
        cameraRig.position.set(0, CART_CONFIG.deckY, 0);
        camera.position.set(
          Math.sin(titleOrbitAngle) * 0.65,
          1.72,
          0.95 + Math.cos(titleOrbitAngle) * 0.25,
        );
        camera.lookAt(0, 1.45, -1.6);
      } else {
        cameraRig.position.set(0, CART_CONFIG.deckY, 0);
        camera.position.set(
          gameState.playerPos.x,
          gameState.playerPos.y,
          gameState.playerPos.z,
        );
        camera.rotation.set(gameState.playerPitch, gameState.playerYaw, 0, 'YXZ');
      }
    }

    // Process multiplayer incoming FX tracers, blasts, bolts, puffs & SFX (all roles)
    if (net.role !== 'solo') {
      const fxList = net.consumeFx();
      for (let i = 0; i < fxList.length; i++) {
        const fx = fxList[i];
        const kind = fx.kind ?? 'tracer';
        _fxStart.set(fx.sx, fx.sy, fx.sz);
        _fxEnd.set(fx.ex, fx.ey, fx.ez);
        if (kind === 'tracer') {
          weapons.spawnTracer(_fxStart, _fxEnd, false, fx.color);
          if (fx.wid) audio.playGunshot(fx.wid, 0.2, 0.58);
        } else if (kind === 'blast') {
          vfx.spawnBlastBall(
            _fxStart,
            fx.radius ?? 3,
            fx.color,
            fx.duration ?? 0.36,
            fx.opacity ?? 0.65,
          );
        } else if (kind === 'bolt') {
          vfx.spawnLightningBolt(
            _fxStart,
            _fxEnd,
            fx.color,
            fx.radius ?? 0.06,
            fx.duration ?? 0.32,
          );
        } else if (kind === 'puffs') {
          vfx.spawnToxicPuffs(_fxStart, fx.count ?? 6, fx.radius ?? 0.5);
        } else if (kind === 'dirt') {
          vfx.spawnDirtPuffs(_fxStart, fx.count ?? 6, fx.radius ?? 0.5);
        }
        if (fx.sfx) {
          switch (fx.sfx) {
            case 'overdrive':
              audio.playOverdrive();
              break;
            case 'blastDoor':
              audio.playBlastDoor(Boolean(fx.flag));
              break;
            case 'truckDepart':
              audio.playTruckDepart();
              break;
            case 'railStart':
              audio.playRailClack(fx.flag ? 0.95 : 0.5);
              break;
            case 'cartDamage':
              if (fx.flag) audio.playFirefighterAxeHit();
              else audio.playCartDamage();
              gameState.cartHitFlashTimer = 0.22;
              break;
            case 'barbedHit':
              audio.playBarbedHit();
              break;
            case 'zombiePop':
              audio.playZombiePop();
              break;
            case 'tesla':
              audio.playTeslaDischarge();
              break;
            case 'artillery':
              audio.playArtilleryFire();
              break;
            case 'medicHeal':
              audio.playMedicHeal();
              break;
            case 'gravediggerDig': {
              const dist = Math.hypot(fx.sx, fx.sz);
              const distFactor = Math.max(0.15, Math.min(1, 1 - dist / 34));
              const pan = Math.max(-1, Math.min(1, fx.sx / 12));
              audio.playGraveDig(pan, distFactor);
              break;
            }
            case 'enemyShot':
              audio.playEnemyShot(Boolean(fx.flag));
              break;
            case 'explosion':
              audio.playExplosion(Boolean(fx.flag));
              break;
            case 'shock':
              audio.playShockZap(Boolean(fx.flag));
              break;
            case 'freeze':
              audio.playFreezeBurst(Boolean(fx.flag));
              break;
            case 'toxic':
              audio.playToxicHiss(Boolean(fx.flag));
              break;
            case 'hazmat':
              audio.playHazmatBurst();
              break;
            case 'flareIgnite':
              audio.playFlareIgnite();
              break;
            case 'grenadeThrow':
              audio.playGrenadeThrow();
              break;
          }
        }
      }
    }

    // Host processes client intents (authoritative damage, shared cash, purchases, depart, restart)
    if (net.role === 'host') {
      const events = net.consumeEvents();
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (ev.type === 'dmg') {
          const zTarget = gameState.zombies.find((z) => z.id === ev.zid);
          if (zTarget) {
            if (ev.popHelmet) {
              if ((zTarget.helmetHp ?? 0) > 0) {
                zombies.damageZombie(gameState, ev.zid, 1, true, false);
              }
            } else {
              // If client already popped the helmet locally, ensure host doesn't double-absorb a real headshot
              if (ev.hs && (zTarget.helmetHp ?? 0) > 0) {
                zTarget.helmetHp = 0;
              }
              const res = zombies.damageZombie(gameState, ev.zid, ev.dmg, ev.hs, true);
              if (ev.ammo && !res.helmetPopped) {
                _zombiePos.set(zTarget.x, 1.2, zTarget.z);
                applySpecialAmmoOnHit(ev.ammo, zTarget, _zombiePos, ev.dmg, false);
              }
              if (res.killed) {
                audio.playZombiePop();
                net.sendFx({ kind: 'sfx', sfx: 'zombiePop', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
                if (res.type === 'hazmat') triggerHazmatDeathBurst(zTarget);
              }
            }
            dirtyHud = true;
          }
        } else if (
          ev.type === 'shelfSet' ||
          ev.type === 'shelfMagSet' ||
          ev.type === 'rackSet' ||
          ev.type === 'pedestalSet' ||
          ev.type === 'artillerySet' ||
          ev.type === 'removerGunSet' ||
          ev.type === 'removerPadSet' ||
          ev.type === 'scrapSet'
        ) {
          refreshHostSlotRevs();
          const slotKey =
            ev.type === 'shelfSet'
              ? `shelf:${ev.idx}`
              : ev.type === 'shelfMagSet'
                ? `shelfMag:${ev.idx}`
                : ev.type === 'rackSet'
                  ? `rack:${ev.slot}`
                  : ev.type === 'pedestalSet'
                    ? `pedestal:${ev.id}`
                    : ev.type === 'artillerySet'
                      ? 'artillery'
                      : ev.type === 'removerGunSet'
                        ? 'removerGun'
                        : ev.type === 'removerPadSet'
                          ? `removerPad:${ev.padIdx}`
                          : ev.slot;

          const curRev = getHostSlotRev(slotKey);
          const hasConflict = ev.expectedRev !== undefined && ev.expectedRev !== curRev;
          if (hasConflict) {
            if (ev.opId !== undefined) {
              net.sendAck({
                to: ev.from,
                opId: ev.opId,
                slotKey,
                ok: false,
                reason: 'conflict',
                currentRev: curRev,
              });
            }
            publishHostSnapshot(true);
            dirtyHud = true;
          } else {
            let applied = false;
            if (ev.type === 'shelfSet') {
              if (ev.idx >= 0 && ev.idx < SIDE_SHELF_SLOT_COUNT) {
                gameState.sideShelfSlots[ev.idx] = ev.item ? { ...ev.item } : null;
                syncTotalsFromShelves(gameState);
                applied = true;
              }
            } else if (ev.type === 'shelfMagSet') {
              if (ev.idx >= 0 && ev.idx < SIDE_SHELF_SLOT_COUNT) {
                applySharedShelfMag(ev.idx, ev.mag);
                applied = true;
              }
            } else if (ev.type === 'rackSet') {
              if (RACK_SLOTS.includes(ev.slot)) {
                applySharedRackGun(ev.slot, ev.gun);
                applied = true;
              }
            } else if (ev.type === 'pedestalSet') {
              if (ev.id === 'front' || ev.id === 'left' || ev.id === 'right') {
                const ped = gameState.pedestals[ev.id];
                const tLoc = getTurretLocationForPedestal(ev.id);
                if (!ev.hasTurret) {
                  ped.hasTurret = false;
                  ped.turretGunId = null;
                  ped.turretTargetZombieId = null;
                  ped.turretBurstRemaining = 0;
                  applySharedGunAtLocation(tLoc, null);
                } else {
                  if (!ped.hasTurret) {
                    ped.hasTurret = true;
                    ped.turretYaw = TURRET_CONFIG.baseYaw[ev.id];
                    ped.turretPitch = 0;
                    ped.turretTargetZombieId = null;
                    ped.turretCooldown = 0.25;
                    ped.turretBurstRemaining = 0;
                    ped.turretBurstTimer = 0;
                  }
                  ped.turretGunId = applySharedGunAtLocation(tLoc, ev.gun ?? null);
                }
                applied = true;
              }
            } else if (ev.type === 'artillerySet') {
              gameState.artilleryBox = ev.box ? { ...ev.box } : null;
              applied = true;
            } else if (ev.type === 'removerGunSet') {
              applySharedGunAtLocation('remover', ev.gun ?? null);
              applied = true;
            } else if (ev.type === 'removerPadSet') {
              if (ev.padIdx >= 0 && ev.padIdx < REMOVER_PAD_COUNT) {
                gameState.removerAttachments[ev.padIdx] = ev.att ?? null;
                applied = true;
              }
            } else if (ev.type === 'scrapSet') {
              if (ev.slot === 'scrapGun') {
                applySharedGunAtLocation('scrap', ev.gun ?? null);
                applied = true;
              } else if (ev.slot === 'scrapMag') {
                applySharedMagAtLoc('scrap', ev.mag ?? null);
                applied = true;
              } else if (ev.slot === 'scrapAtt') {
                gameState.scrapAttachment = ev.att ?? null;
                applied = true;
              }
            }
            if (applied) {
              const newRev = bumpHostSlotRev(slotKey);
              lastHostSlotJson[slotKey] = computeSharedSlotJsonMap()[slotKey] ?? 'null';
              if (ev.opId !== undefined) {
                net.sendAck({
                  to: ev.from,
                  opId: ev.opId,
                  slotKey,
                  ok: true,
                  newRev,
                });
              }
              publishHostSnapshot(true);
              dirtyHud = true;
            }
          }
        } else if (ev.type === 'shelfAmmoDelta') {
          if (ev.idx >= 0 && ev.idx < SIDE_SHELF_SLOT_COUNT && ev.delta !== 0) {
            const slot = gameState.sideShelfSlots[ev.idx];
            if (slot && slot.kind === 'ammo' && !slot.isMachine && slot.id === ev.ammoType) {
              slot.amount = Math.max(0, slot.amount + ev.delta);
              if (
                slot.amount <= 0 &&
                !getMagAtLocation(gameState, getMagLocForShelfSlot(ev.idx))
              ) {
                gameState.sideShelfSlots[ev.idx] = null;
              } else {
                // Bullet draw alone shouldn't bump box rev (avoids false move conflicts!)
                lastHostSlotJson[`shelf:${ev.idx}`] = JSON.stringify(slot);
              }
              syncTotalsFromShelves(gameState);
              refreshHostSlotRevs();
              publishHostSnapshot(true);
              dirtyHud = true;
            }
          }
        } else if (ev.type === 'slotRollback') {
          const sk = ev.slotKey;
          if (sk.startsWith('shelf:')) {
            const idx = Number(sk.slice(6));
            if (idx >= 0 && idx < SIDE_SHELF_SLOT_COUNT) {
              gameState.sideShelfSlots[idx] = null;
              syncTotalsFromShelves(gameState);
            }
          } else if (sk.startsWith('shelfMag:')) {
            const idx = Number(sk.slice(9));
            if (idx >= 0 && idx < SIDE_SHELF_SLOT_COUNT) {
              applySharedShelfMag(idx, null);
            }
          } else if (sk.startsWith('rack:')) {
            const rs = sk.slice(5) as RackSlot;
            if (RACK_SLOTS.includes(rs)) applySharedRackGun(rs, null);
          } else if (sk.startsWith('pedestal:')) {
            const pid = sk.slice(9) as PedestalId;
            if (pid === 'front' || pid === 'left' || pid === 'right') {
              const ped = gameState.pedestals[pid];
              if (ped.turretGunId !== null) {
                applySharedGunAtLocation(getTurretLocationForPedestal(pid), null);
                ped.turretGunId = null;
              } else {
                ped.hasTurret = false;
              }
            }
          } else if (sk === 'artillery') {
            gameState.artilleryBox = null;
          } else if (sk === 'removerGun') {
            applySharedGunAtLocation('remover', null);
          } else if (sk.startsWith('removerPad:')) {
            const p = Number(sk.slice(11));
            if (p >= 0 && p < REMOVER_PAD_COUNT) gameState.removerAttachments[p] = null;
          } else if (sk === 'scrapGun') {
            applySharedGunAtLocation('scrap', null);
          } else if (sk === 'scrapMag') {
            applySharedMagAtLoc('scrap', null);
          } else if (sk === 'scrapAtt') {
            gameState.scrapAttachment = null;
          }
          refreshHostSlotRevs();
          publishHostSnapshot(true);
          dirtyHud = true;
        } else if (ev.type === 'throw') {
          const cfg = THROWABLES[ev.throwType];
          if (cfg) {
            gameState.activeThrowables.push({
              id: gameState.nextThrowableId++,
              type: ev.throwType,
              stage: 'flying',
              x: ev.x,
              y: ev.y,
              z: ev.z,
              vx: ev.vx,
              vy: ev.vy,
              vz: ev.vz,
              timer: cfg.duration,
              maxTimer: cfg.duration,
              tickTimer: 0,
            });
            audio.playGrenadeThrow();
            net.sendFx({
              kind: 'sfx',
              sfx: 'grenadeThrow',
              sx: ev.x,
              sy: ev.y,
              sz: ev.z,
              ex: 0,
              ey: 0,
              ez: 0,
              color: 0,
            });
            publishHostSnapshot(true);
            dirtyHud = true;
          }
        } else if (ev.type === 'buyStation') {
          ensureStationStallsForPlayerCount();
          const row = gameState.stationStalls[ev.stallIdx];
          if (row && !row[ev.itemIdx] && gameState.cash >= ev.spent) {
            gameState.cash -= ev.spent;
            row[ev.itemIdx] = true;
            world.refreshStationStalls(gameState);
            audio.playCashDing();
            dirtyHud = true;
          }
        } else if (ev.type === 'buy') {
          const soldArr =
            ev.list === 'truck'
              ? gameState.soldOffers
              : ev.list === 'safeLeft'
                ? gameState.safeZoneSoldLeft
                : gameState.safeZoneSoldRight;
          if (gameState.cash >= ev.spent) {
            gameState.cash = Math.max(0, gameState.cash - ev.spent);
          } else {
            gameState.cash = 0;
          }
          if (ev.sold && soldArr[ev.idx] !== undefined) {
            soldArr[ev.idx] = true;
          }
          // Apply shared train upgrades/repairs/deployables authoritatively
          if (ev.offer.kind === 'repair') {
            gameState.cartHp = gameState.maxCartHp;
          } else if (ev.offer.kind === 'upgrade' && ev.offer.upgradeId === 'lantern') {
            gameState.upgrades.lantern = Math.min(2, gameState.upgrades.lantern + 1);
          } else if (ev.offer.kind === 'deployable') {
            const dep = ev.offer.deployableId;
            if (dep === 'teslaCart') gameState.hasTeslaCart = true;
            else if (dep === 'artilleryCart') gameState.hasArtilleryCart = true;
            else if (dep === 'spotlightCart') gameState.hasSpotlightCart = true;
            else if (dep === 'railMap') gameState.hasRailMap = true;
            else if (dep === 'overdrive') gameState.hasOverdrive = true;
            else if (dep === 'attachmentRemover') gameState.hasAttachmentRemover = true;
            else if (dep === 'lightArmor') {
              const s = (['front', 'left', 'right'] as const).find(
                (sd) => gameState.cartArmor[sd].hp <= 0,
              );
              if (s) gameState.cartArmor[s] = { tier: 'light', hp: LIGHT_ARMOR_HP, maxHp: LIGHT_ARMOR_HP };
            } else if (dep === 'heavyArmor') {
              const s = (['front', 'left', 'right'] as const).find(
                (sd) => gameState.cartArmor[sd].tier !== 'heavy' || gameState.cartArmor[sd].hp <= 0,
              );
              if (s) gameState.cartArmor[s] = { tier: 'heavy', hp: HEAVY_ARMOR_HP, maxHp: HEAVY_ARMOR_HP };
            } else if (dep === 'spikes') {
              const s = (['front', 'left', 'right'] as const).find(
                (sd) => gameState.cartSpikes[sd].hp <= 0,
              );
              if (s) gameState.cartSpikes[s] = { hp: SPIKES_MAX_HP, maxHp: SPIKES_MAX_HP };
            }
          }
          if (ev.list === 'truck') world.refreshShopBoard(gameState);
          else world.refreshSafeZoneBoards(gameState);
          audio.playCashDing();
          dirtyHud = true;
        } else if (ev.type === 'scrapCash') {
          gameState.cash += Math.max(0, Math.round(ev.amount));
          dirtyHud = true;
        } else if (ev.type === 'depart') {
          startNextWave();
        } else if (ev.type === 'overdrive') {
          triggerOverdrive();
        } else if (ev.type === 'debugJump') {
          debugJumpToStop27();
        } else if (ev.type === 'restart') {
          startNewRun();
        }
      }
    }

    // Client consumes authoritative host snapshots and conflict-rejection acks
    if (net.role === 'client') {
      const acks = net.consumeAcks();
      if (acks.length > 0) {
        let needsResync = false;
        for (let ai = 0; ai < acks.length; ai++) {
          const ack: NetAckEvent = acks[ai];
          const op = pendingSlotOps.get(ack.opId);
          pendingSlotOps.delete(ack.opId);
          if (slotOpInFlight.get(ack.slotKey) === ack.opId) {
            slotOpInFlight.delete(ack.slotKey);
          }
          if (ack.ok) {
            if (typeof ack.newRev === 'number') {
              remoteSlotRevs[ack.slotKey] = Math.max(
                remoteSlotRevs[ack.slotKey] ?? 0,
                ack.newRev,
              );
            }
            if (!slotOpInFlight.has(ack.slotKey)) {
              clearSlotGrace(ack.slotKey);
            }
            if (handSourceOpId['hand-left'] === ack.opId) handSourceOpId['hand-left'] = null;
            if (handSourceOpId['hand-right'] === ack.opId) handSourceOpId['hand-right'] = null;
            placedSlotBySourceOp.delete(ack.opId);
          } else {
            // Host rejected our optimistic edit (another player modified the slot first!)
            if (typeof ack.currentRev === 'number') {
              remoteSlotRevs[ack.slotKey] = ack.currentRev;
            }
            clearSlotGrace(ack.slotKey);
            if (op) {
              op.rollback();
            }
            const placedAt = placedSlotBySourceOp.get(ack.opId);
            if (placedAt) {
              placedSlotBySourceOp.delete(ack.opId);
              net.sendEvent({
                type: 'slotRollback',
                from: net.playerId,
                slotKey: placedAt,
                ts: Date.now(),
              });
              clearSlotGrace(placedAt);
            }
            audio.playErrorBuzz();
            needsResync = true;
          }
        }
        if (needsResync && lastAppliedRemoteSnap) {
          applyRemoteSnapshot(lastAppliedRemoteSnap, dt);
        }
      }
      const snap = net.consumeSnapshot();
      if (snap) {
        lastAppliedRemoteSnap = snap;
        applyRemoteSnapshot(snap, dt);
      } else if (gameState.phase === 'driving') {
        gameState.driveTimer += dt;
        const driveDur = gameState.overdriveActiveDrive
          ? CART_CONFIG.overdriveDuration
          : CART_CONFIG.driveDuration;
        const t = Math.min(1, gameState.driveTimer / driveDur);
        const targetDist = CART_CONFIG.driveDistanceM * (0.5 - 0.5 * Math.cos(Math.PI * t));
        const dZ = Math.max(0, targetDist - prevDriveDistClient);
        prevDriveDistClient = targetDist;
        gameState.driveDistanceTraveled = targetDist;
        gameState.driveDeltaZ = dZ;
        gameState.odometerM += dZ;
        gameState.driveSpeed = dt > 0 ? dZ / dt : 0;
      }
      // Update client travelling wind & rail clacks on EVERY driving frame (not only non-snapshot frames)
      if (gameState.phase === 'driving') {
        const driveDur = gameState.overdriveActiveDrive
          ? CART_CONFIG.overdriveDuration
          : CART_CONFIG.driveDuration;
        const t = Math.min(1, gameState.driveTimer / driveDur);
        const speedCurve = Math.sin(t * Math.PI);
        audio.setWindIntensity(
          (gameState.overdriveActiveDrive ? 0.35 : 0.2) + speedCurve * 0.8,
        );
        railClackAccum += gameState.driveDeltaZ;
        if (railClackAccum >= 7.2) {
          railClackAccum -= 7.2;
          audio.playRailClack(0.35 + speedCurve * 0.65);
        }
      }
      if (lastAppliedRemoteSnap) {
        zombies.syncFromRemote(gameState, lastAppliedRemoteSnap.zombies ?? [], dt);
      }
    }

    if (net.role !== 'client' && gameState.phase === 'wave') {
      if (gameState.waveSpawnedZombies < gameState.waveTotalZombies) {
        let aliveCount = 0;
        for (let zi = 0; zi < gameState.zombies.length; zi++) {
          if (gameState.zombies[zi].state !== 'dying') aliveCount += 1;
        }
        const maxActiveZombies = 38;
        gameState.waveSpawnTimer -= dt;
        if (gameState.waveSpawnTimer <= 0 && aliveCount < maxActiveZombies) {
          gameState.waveSpawnTimer = getWaveSpawnInterval(
            gameState.wave,
            gameState.playerCount,
          );
          const nextEntry =
            gameState.waveSpawnQueue[gameState.waveSpawnedZombies] ??
            pickZombieSpawnForWave(gameState.wave);
          gameState.waveSpawnedZombies += 1;
          let scoutBiasSide: -1 | 1 | 0 = 0;
          if (nextEntry.isScout && gameState.stops[1]) {
            const ns = gameState.stops[1];
            const hasL = Boolean(ns.left && !isWallLocation(ns.left));
            const hasR = Boolean(ns.right && !isWallLocation(ns.right));
            if (hasL && !hasR) scoutBiasSide = -1;
            else if (hasR && !hasL) scoutBiasSide = 1;
            else if (hasL && hasR) scoutBiasSide = Math.random() < 0.5 ? -1 : 1;
          }
          // Runtime wall invariant: never spawn on a walled side; redirect to an open side so wave total stays exact
          const currStop = gameState.stops[0];
          const currLeftWall = Boolean(currStop && isWallLocation(currStop.left));
          const currRightWall = Boolean(currStop && isWallLocation(currStop.right));
          if (currLeftWall && scoutBiasSide === -1) scoutBiasSide = 0;
          if (currRightWall && scoutBiasSide === 1) scoutBiasSide = 0;
          let spawnSide = nextEntry.forcedSide;
          if (
            (spawnSide === 'left' && currLeftWall) ||
            (spawnSide === 'right' && currRightWall) ||
            (!spawnSide && (currLeftWall || currRightWall))
          ) {
            const open: Array<'front' | 'left' | 'right'> = ['front'];
            if (!currLeftWall) open.push('left');
            if (!currRightWall) open.push('right');
            spawnSide = open[Math.floor(Math.random() * open.length)];
          }
          zombies.spawnZombie(gameState, nextEntry.type, nextEntry.sizeVariant, {
            forcedSide: spawnSide,
            isScout: nextEntry.isScout,
            canClimbDeck: nextEntry.canClimbDeck,
            scoutBiasSide,
          });
          dirtyHud = true;
        }
      } else {
        // Dispatch Trader Truck early on the clear side once <= earlySpawnRemaining remain
        if (!gameState.truckDispatched && gameState.zombies.length > 0) {
          let leftAlive = 0;
          let rightAlive = 0;
          let frontAlive = 0;
          for (let i = 0; i < gameState.zombies.length; i++) {
            const z = gameState.zombies[i];
            if (z.state === 'dying') continue;
            if (z.side === 'left') leftAlive += 1;
            else if (z.side === 'right') rightAlive += 1;
            else frontAlive += 1;
          }
          const totalAlive = leftAlive + rightAlive + frontAlive;
          const stopNow = gameState.stops[0];
          const wallLeft = Boolean(stopNow && isWallLocation(stopNow.left));
          const wallRight = Boolean(stopNow && isWallLocation(stopNow.right));
          const traderThisWave = getTraderForWave(gameState, gameState.wave);
          if (
            traderThisWave &&
            totalAlive > 0 &&
            totalAlive <= TRADER_CONFIG.earlySpawnRemaining
          ) {
            let clearSide: 'left' | 'right' | null = null;
            if (rightAlive === 0 && !wallRight) clearSide = 'right';
            else if (leftAlive === 0 && !wallLeft) clearSide = 'left';
            if (clearSide) {
              gameState.activeTraderType = traderThisWave;
              gameState.truckSide = clearSide;
              gameState.truckDispatched = true;
              world.triggerTruckArrival(clearSide, false);
              audio.playTruckArrive();
            }
          }

          // Straggler failsafe: never allow a lost/stuck zombie to prevent the wave from ending
          if (totalAlive > 0 && totalAlive <= 3) {
            for (let i = gameState.zombies.length - 1; i >= 0; i--) {
              const z = gameState.zombies[i];
              if (z.state !== 'walking' || z.freezeTimer > 0 || z.shockTimer > 0) continue;
              const stalled = z.noProgressTimer ?? 0;
              const distFromCart = Math.hypot(z.x, z.z);
              if (stalled >= 18 || distFromCart > 72) {
                zombies.forceRemove(gameState, z.id);
                dirtyHud = true;
              } else if (stalled >= 9 && distFromCart > 14) {
                // Gently bring stalled straggler back onto a clear approach line inside fog edge
                const angle = Math.atan2(z.z - z.targetZ, z.x - z.targetX);
                z.x = z.targetX + Math.cos(angle) * 12.5;
                z.z = z.targetZ + Math.sin(angle) * 12.5;
                z.bestDist = 12.5;
                z.bypassObstacles = true;
                z.noProgressTimer = 0;
              }
            }
          }
        }

        if (gameState.zombies.length === 0) {
          // Clear wave-long flares cleanly once the wave ends
          for (let fi = gameState.activeThrowables.length - 1; fi >= 0; fi--) {
            if (gameState.activeThrowables[fi].type === 'flare') {
              gameState.activeThrowables.splice(fi, 1);
            }
          }
          gameState.teslaOnCooldown = false;
          gameState.artilleryCooldown = 0;
          gameState.artilleryFlareQueue = 0;
          gameState.artilleryFlareTimer = 0;
          if (gameState.overdriveCooldownWaves > 0) {
            gameState.overdriveCooldownWaves = Math.max(
              0,
              gameState.overdriveCooldownWaves - 1,
            );
          }
          audio.playRoundClear();

          const traderThisWave = getTraderForWave(gameState, gameState.wave);
          if (traderThisWave) {
            gameState.phase = 'shop';
            gameState.activeTraderType = traderThisWave;
            gameState.shopOffers = rollShopOffers(gameState, traderThisWave);
            gameState.soldOffers = gameState.shopOffers.map(() => false);
            advanceTraderSchedule(gameState, gameState.wave);
            if (!gameState.truckDispatched) {
              const stopNow = gameState.stops[0];
              const wallLeft = Boolean(stopNow && isWallLocation(stopNow.left));
              const wallRight = Boolean(stopNow && isWallLocation(stopNow.right));
              if (wallRight && !wallLeft) gameState.truckSide = 'left';
              else if (wallLeft && !wallRight) gameState.truckSide = 'right';
              gameState.truckDispatched = true;
              audio.playTruckArrive();
            }
            world.openTruckShop(gameState.truckSide);
            world.refreshShopBoard(gameState);
          } else if (isCityBoulevardStop(gameState.wave)) {
            // Non-checkpoint boulevard stop: brief breath then automatic depart!
            gameState.phase = 'shop';
            gameState.inCityShelter = false;
            gameState.autoDepartTimer = AUTO_DEPART_DELAY;
            gameState.activeTraderType = null;
            gameState.truckDispatched = false;
            gameState.shopOffers = [];
            gameState.soldOffers = [];
            gameState.overdriveActiveDrive = false;
            gameState.hoveredPrompt = null;
            world.resetTruck();
          } else {
            // Non-trader stop: pause at the stop so players can reload & refill before pressing Depart
            gameState.phase = 'shop';
            gameState.activeTraderType = null;
            gameState.truckDispatched = false;
            gameState.shopOffers = [];
            gameState.soldOffers = [];
            gameState.overdriveActiveDrive = false;
            gameState.hoveredPrompt = null;
            world.resetTruck();
          }
          emitHudNow();
        }
      }
    }

    if (net.role !== 'client' && gameState.phase === 'shop' && gameState.autoDepartTimer > 0) {
      gameState.autoDepartTimer = Math.max(0, gameState.autoDepartTimer - dt);
      dirtyHud = true;
      if (gameState.autoDepartTimer <= 0) {
        startNextWave();
      }
    }

    if (net.role !== 'client' && gameState.phase === 'driving') {
      gameState.driveTimer += dt;
      const driveDur = gameState.overdriveActiveDrive
        ? CART_CONFIG.overdriveDuration
        : CART_CONFIG.driveDuration;
      const t = Math.min(1, gameState.driveTimer / driveDur);
      const targetDist = CART_CONFIG.driveDistanceM * (0.5 - 0.5 * Math.cos(Math.PI * t));
      const deltaZ = Math.max(0, targetDist - gameState.driveDistanceTraveled);
      gameState.driveDistanceTraveled = targetDist;
      gameState.driveDeltaZ = deltaZ;
      gameState.odometerM += deltaZ;
      gameState.driveSpeed = dt > 0 ? deltaZ / dt : 0;

      const speedCurve = Math.sin(t * Math.PI);
      audio.setWindIntensity(
        (gameState.overdriveActiveDrive ? 0.35 : 0.2) + speedCurve * 0.8,
      );

      railClackAccum += deltaZ;
      if (railClackAccum >= 7.2) {
        railClackAccum -= 7.2;
        audio.playRailClack(0.35 + speedCurve * 0.65);
      }

      if (t >= 1) {
        gameState.driveSpeed = 0;
        gameState.driveDeltaZ = 0;
        if (gameState.stationDeparting) {
          gameState.stationDeparting = false;
          beginWave(1);
        } else {
          const nextW = gameState.wave + 1;
          advanceStopSchedule(gameState, nextW);
          beginWave(nextW);
        }
        emitHudNow();
      }
    } else if (net.role !== 'client') {
      gameState.driveSpeed = 0;
      gameState.driveDeltaZ = 0;
    }

    const applyCartDefenseDamage = (
      side: CartDefenseSide,
      incomingDmg: number,
      armorMult = 1,
      useFireAxeSound = false,
    ) => {
      let remaining = incomingDmg;
      const arm = gameState.cartArmor[side];
      if (arm.tier !== 'none' && arm.hp > 0) {
        const effectiveArmorHit = remaining * armorMult;
        const absorbed = Math.min(arm.hp, effectiveArmorHit);
        arm.hp -= absorbed;
        remaining = Math.max(0, remaining - absorbed / Math.max(0.01, armorMult));
        if (arm.hp <= 0) {
          arm.tier = 'none';
          arm.hp = 0;
          arm.maxHp = 0;
        }
      }
      if (remaining > 0) {
        gameState.cartHp = Math.max(0, gameState.cartHp - remaining);
      }
      gameState.cartHitFlashTimer = 0.22;
      if (useFireAxeSound) {
        audio.playFirefighterAxeHit();
      } else {
        audio.playCartDamage();
      }
      if (net.role === 'host') {
        net.sendFx({ kind: 'sfx', sfx: 'cartDamage', flag: useFireAxeSound, sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
      }
      dirtyHud = true;

      if (gameState.cartHp <= 0) {
        gameState.phase = 'gameover';
        input.exitPointerLock();
        if (gameState.inVR) {
          world.showGameOverPanel(gameState, camera);
        }
        emitHudNow();
      }
    };

    if (net.role !== 'client') zombies.update(
      dt,
      gameState,
      (dmg, zombie) => {
        if (gameState.phase !== 'wave') return;
        const aMult = ZOMBIE_TYPES[zombie.type].armorDamageMult ?? 1;
        applyCartDefenseDamage(
          zombie.side,
          dmg,
          aMult,
          zombie.type === 'firefighter',
        );

        // Rail Spikes counter-damage on the side struck (Firefighter shreds spikes 2.5x faster!)
        const spk = gameState.cartSpikes[zombie.side];
        if (spk.hp > 0) {
          spk.hp = Math.max(0, spk.hp - SPIKES_SELF_DAMAGE * aMult);
          if (spk.hp <= 0) {
            spk.maxHp = 0;
          }
          const res = zombies.damageZombie(
            gameState,
            zombie.id,
            SPIKES_DAMAGE,
            false,
          );
          if (zombie.side === 'front') {
            _zombiePos.set(
              zombie.x * 0.5,
              1.4,
              -CART_CONFIG.length * 0.5 - CART_CONFIG.noseLength * 0.5,
            );
          } else {
            _zombiePos.set(
              zombie.side === 'left' ? -1.24 : 1.24,
              1.4,
              zombie.z,
            );
          }
          damageNumbers.spawn(_zombiePos, res.appliedDamage, 'melee');
          weapons.spawnSparks(_zombiePos, 0xcbd5e1, 5);
          audio.playBarbedHit();
          if (net.role === 'host') {
            net.sendFx({ kind: 'sfx', sfx: 'barbedHit', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
          }
          if (res.killed) {
            audio.playZombiePop();
            if (net.role === 'host') {
              net.sendFx({ kind: 'sfx', sfx: 'zombiePop', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
            }
            if (res.type === 'hazmat') triggerHazmatDeathBurst(zombie);
          }
        }

        // Tesla Cart automatic shockwave discharge on train hit (once per wave when READY)
        if (
          gameState.hasTeslaCart &&
          gameState.teslaEnabled &&
          !gameState.teslaOnCooldown
        ) {
          gameState.teslaOnCooldown = true;
          _teslaArcTargets.length = 0;
          const rSq = TESLA_CART_CONFIG.range * TESLA_CART_CONFIG.range;
          for (let i = gameState.zombies.length - 1; i >= 0; i--) {
            const z = gameState.zombies[i];
            if (z.state === 'dying') continue;
            if (z.x * z.x + z.z * z.z > rSq) continue;
            const zScale = ZOMBIE_TYPES[z.type].scale;
            const hitPos = new THREE.Vector3(z.x, 1.15 * zScale, z.z);
            _teslaArcTargets.push(hitPos);
            z.shockTimer = Math.max(z.shockTimer, TESLA_CART_CONFIG.stunDuration);
            const res = zombies.damageZombie(
              gameState,
              z.id,
              TESLA_CART_CONFIG.damage,
              false,
            );
            damageNumbers.spawn(hitPos, res.appliedDamage, 'shock', false);
            if (res.killed) {
              audio.playZombiePop();
              if (net.role === 'host') {
                net.sendFx({ kind: 'sfx', sfx: 'zombiePop', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
              }
              if (res.type === 'hazmat') triggerHazmatDeathBurst(z);
            }
          }
          world.triggerTeslaArcs(_teslaArcTargets);
          audio.playTeslaDischarge();
          if (net.role === 'host') {
            net.sendFx({ kind: 'sfx', sfx: 'tesla', sx: 0, sy: 2.2, sz: 0, ex: 0, ey: 0, ez: 0, color: 0x38bdf8 });
            for (let a = 0; a < Math.min(6, _teslaArcTargets.length); a++) {
              const tp = _teslaArcTargets[a];
              net.sendFx({
                kind: 'bolt',
                sx: 0,
                sy: 2.9,
                sz: 0,
                ex: tp.x,
                ey: tp.y,
                ez: tp.z,
                color: 0x38bdf8,
                radius: 0.08,
                duration: 0.35,
              });
            }
          }
          dirtyHud = true;
        }
      },
      (toxicZombie) => {
        const zScale = ZOMBIE_TYPES[toxicZombie.type].scale;
        _zombiePos.set(toxicZombie.x, 1.1 * zScale, toxicZombie.z);
        vfx.spawnToxicPuffs(_zombiePos, 6, 0.45);
        audio.playZombiePop();
        if (net.role === 'host') {
          net.sendFx({ kind: 'puffs', sfx: 'zombiePop', sx: _zombiePos.x, sy: _zombiePos.y, sz: _zombiePos.z, ex: 0, ey: 0, ez: 0, color: 0x4ade80, count: 6, radius: 0.45 });
        }
        if (toxicZombie.type === 'hazmat') triggerHazmatDeathBurst(toxicZombie);
        dirtyHud = true;
      },
      (toxicZombie, toxDmg) => {
        const zScale = ZOMBIE_TYPES[toxicZombie.type].scale;
        _zombiePos.set(toxicZombie.x, 1.82 * zScale, toxicZombie.z);
        damageNumbers.spawn(_zombiePos, toxDmg, 'toxic');
        _zombiePos.set(toxicZombie.x, 1.25 * zScale, toxicZombie.z);
        vfx.spawnToxicPuffs(_zombiePos, 2, 0.28);
      },
      (shooter, muzzleWorldPos) => {
        if (gameState.phase !== 'wave') return;
        const cfg = ZOMBIE_TYPES[shooter.type];
        audio.playEnemyShot(shooter.type === 'soldier');
        if (net.role === 'host') {
          net.sendFx({ kind: 'sfx', sfx: 'enemyShot', flag: shooter.type === 'soldier', sx: muzzleWorldPos.x, sy: muzzleWorldPos.y, sz: muzzleWorldPos.z, ex: 0, ey: 0, ez: 0, color: 0 });
        }
        const bulletDmg = cfg.bulletDamage ?? 6;
        const playerHit = Math.random() < (cfg.playerHitChance ?? 0.1);
        const cartHit = Math.random() < (cfg.cartHitChance ?? 0.2);

        if (playerHit) {
          // Non-lethal auto-regenerating personal hit while player health UX is finalized
          gameState.playerHp = Math.max(1, gameState.playerHp - bulletDmg);
          gameState.playerHitFlashTimer = 0.28;
          gameState.playerRegenDelayTimer = 3.0;
          weapons.spawnTracer(muzzleWorldPos, camera.position, false, 0xff7b36);
          dirtyHud = true;
        }

        if (cartHit) {
          if (shooter.side === 'front') {
            _zombiePos.set(
              shooter.x * 0.4,
              1.35 + (Math.random() - 0.5) * 0.35,
              -CART_CONFIG.length * 0.5 - 0.35,
            );
          } else {
            _zombiePos.set(
              shooter.side === 'left' ? -1.2 : 1.2,
              1.35 + (Math.random() - 0.5) * 0.4,
              shooter.z,
            );
          }
          weapons.spawnTracer(muzzleWorldPos, _zombiePos, false, 0xffae42);
          weapons.spawnSparks(_zombiePos, 0xf59e0b, 4);
          applyCartDefenseDamage(shooter.side, bulletDmg);
        } else if (!playerHit) {
          // Whizzing miss tracer across the cart deck
          if (shooter.side === 'front') {
            _zombiePos.set(
              (Math.random() - 0.5) * 2.2,
              1.4 + Math.random() * 1.1,
              2.6,
            );
          } else {
            _zombiePos.set(
              shooter.side === 'left' ? 2.4 : -2.4,
              1.4 + Math.random() * 1.1,
              shooter.z + (Math.random() - 0.5) * 2.2,
            );
          }
          weapons.spawnTracer(muzzleWorldPos, _zombiePos, false, 0xffcc66);
        }
      },
      (_medic, healedAllies) => {
        // Medic green wave buff SFX + floating +5HP indicators above buffed zombies
        audio.playMedicHeal();
        if (net.role === 'host') {
          net.sendFx({ kind: 'sfx', sfx: 'medicHeal', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
        }
        for (let h = 0; h < healedAllies.length; h++) {
          const { zombie: ally, amount } = healedAllies[h];
          const zScale = ZOMBIE_TYPES[ally.type].scale;
          _zombiePos.set(ally.x, 1.9 * zScale, ally.z);
          damageNumbers.spawn(_zombiePos, amount, 'heal', false, `+${Math.round(amount)}HP`);
        }
      },
      (dmg) => {
        // Abandoned Station deck-climbing zombie melee hit against player
        if (gameState.phase !== 'wave') return;
        gameState.playerHp = Math.max(1, gameState.playerHp - dmg);
        gameState.playerHitFlashTimer = 0.34;
        gameState.playerRegenDelayTimer = 3.2;
        audio.playCartDamage();
        if (net.role === 'host') {
          net.sendFx({ kind: 'sfx', sfx: 'cartDamage', flag: false, sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
        }
        dirtyHud = true;
      },
      (climbingZombie) => {
        // Climbing zombie takes 1-2 spike hits as it vaults the side railing
        if (climbingZombie.side === 'front') return;
        const spk = gameState.cartSpikes[climbingZombie.side];
        if (spk.hp <= 0) return;
        spk.hp = Math.max(0, spk.hp - SPIKES_SELF_DAMAGE);
        if (spk.hp <= 0) spk.maxHp = 0;
        const res = zombies.damageZombie(
          gameState,
          climbingZombie.id,
          SPIKES_DAMAGE,
          false,
        );
        _zombiePos.set(
          climbingZombie.side === 'left' ? -1.2 : 1.2,
          1.45,
          climbingZombie.z,
        );
        damageNumbers.spawn(_zombiePos, res.appliedDamage, 'melee');
        weapons.spawnSparks(_zombiePos, 0xcbd5e1, 5);
        audio.playBarbedHit();
        if (net.role === 'host') {
          net.sendFx({ kind: 'sfx', sfx: 'barbedHit', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
        }
        if (res.killed) {
          audio.playZombiePop();
          if (net.role === 'host') {
            net.sendFx({ kind: 'sfx', sfx: 'zombiePop', sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, color: 0 });
          }
        }
      },
      (digger) => {
        // Dirt puff & shovel scrape on each of the 3 dig motions
        _zombiePos.set(digger.x, 0.08, digger.z);
        vfx.spawnDirtPuffs(_zombiePos, 6, 0.5);
        const dist = Math.hypot(digger.x, digger.z);
        const distFactor = Math.max(0.15, Math.min(1, 1 - dist / 34));
        const pan = Math.max(-1, Math.min(1, digger.x / 12));
        audio.playGraveDig(pan, distFactor);
        if (net.role === 'host') {
          net.sendFx({
            kind: 'dirt',
            sfx: 'gravediggerDig',
            sx: digger.x,
            sy: 0.08,
            sz: digger.z,
            ex: 0,
            ey: 0,
            ez: 0,
            color: 0,
            count: 6,
            radius: 0.5,
          });
        }
      },
      (digger) => {
        // 3rd dig complete: raise a zombie right next to the gravedigger (45% job zombie!)
        if (gameState.phase !== 'wave') return;
        const aliveCount = gameState.zombies.filter((z) => z.state !== 'dying').length;
        if (aliveCount >= 42) return;
        const jobPool: ZombieTypeId[] = [
          'police',
          'riot',
          'soldier',
          'worker',
          'medic',
          'hazmat',
          'firefighter',
          'gymRunner',
          'gymBrute',
          'businessman',
        ];
        let spawnedType: ZombieTypeId;
        if (Math.random() < 0.45) {
          spawnedType = jobPool[Math.floor(Math.random() * jobPool.length)];
        } else {
          const r = Math.random();
          spawnedType =
            gameState.wave >= 3 && r < 0.22
              ? 'brute'
              : gameState.wave >= 2 && r < 0.5
                ? 'runner'
                : 'shambler';
        }
        const sideOffsetAngle =
          Math.atan2(-digger.z, -digger.x) + (Math.random() < 0.5 ? 1.15 : -1.15);
        const sx = digger.x + Math.cos(sideOffsetAngle) * 1.15;
        const sz = digger.z + Math.sin(sideOffsetAngle) * 1.15;
        _zombiePos.set(sx, 0.12, sz);
        vfx.spawnDirtPuffs(_zombiePos, 11, 0.72);
        zombies.spawnZombie(gameState, spawnedType, 'normal', {
          forcedSide: digger.side,
          spawnPos: { x: sx, z: sz, y: -1.5 },
        });
        gameState.waveTotalZombies += 1;
        gameState.waveSpawnedZombies += 1;
        dirtyHud = true;
      },
    );
    else {
      // Client zombie visuals are smoothly driven by zombies.syncFromRemote above
    }

    // Passive VR contact stab for attached bayonets AND standalone melee weapons (chainsaw only shreds when revved up)
    if (gameState.inVR && gameState.phase === 'wave') {
      for (const g of gameState.guns) {
        const gCfg = WEAPONS[g.weaponId];
        if (
          (g.hasBayonet || gCfg.isMelee) &&
          (g.location === 'hand-left' || g.location === 'hand-right')
        ) {
          if (gCfg.spinUpTime && (g.spinCharge ?? 0) < 0.99) continue;
          performMeleeAttack(g);
        }
      }
    }

    // Spotlight Cart sweeping perimeter & locking onto nearest zombie within 50m
    if (gameState.hasSpotlightCart) {
      let lockZ: ZombieData | null = null;
      let lockDist: number = SPOTLIGHT_CART_CONFIG.lockRange;
      for (let i = 0; i < gameState.zombies.length; i++) {
        const z = gameState.zombies[i];
        if (z.state === 'dying') continue;
        const d = Math.hypot(z.x, z.z);
        if (d < lockDist) {
          lockDist = d;
          lockZ = z;
        }
      }
      if (lockZ) {
        gameState.spotlightTargetId = lockZ.id;
        const desiredYaw = Math.atan2(-lockZ.x, -lockZ.z);
        let diff = desiredYaw - gameState.spotlightYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = SPOTLIGHT_CART_CONFIG.trackSpeed * dt;
        gameState.spotlightYaw +=
          Math.abs(diff) <= maxTurn ? diff : Math.sign(diff) * maxTurn;
      } else {
        gameState.spotlightTargetId = null;
        gameState.spotlightYaw += SPOTLIGHT_CART_CONFIG.panSpeed * dt;
      }
    }

    // Pack up to 6 active fog-cutting beams: Spotlight Cart FIRST (never dropped!), then flashlights
    let beamIdx = 0;
    const pushFogBeam = (
      origin: THREE.Vector3,
      dir: THREE.Vector3,
      cosOuter: number,
      cosInner: number,
      maxRange: number,
      boost: number,
    ) => {
      if (beamIdx >= MAX_FOG_BEAMS) return;
      FOG_UNIFORMS.uBeamOrigins.value[beamIdx].copy(origin);
      FOG_UNIFORMS.uBeamDirs.value[beamIdx].copy(dir).normalize();
      FOG_UNIFORMS.uBeamParams.value[beamIdx].set(
        cosOuter,
        cosInner,
        maxRange,
        boost,
      );
      beamIdx += 1;
    };

    if (gameState.phase !== 'title') {
      if (
        gameState.hasSpotlightCart &&
        world.getSpotlightBeam(_flashOrigin, _flashDir)
      ) {
        pushFogBeam(
          _flashOrigin,
          _flashDir,
          SPOTLIGHT_CART_CONFIG.cosOuter,
          SPOTLIGHT_CART_CONFIG.cosInner,
          SPOTLIGHT_CART_CONFIG.beamRange,
          SPOTLIGHT_CART_CONFIG.beamBoost,
        );
      }
      for (const pid of ['front', 'left', 'right'] as const) {
        const ped = gameState.pedestals[pid];
        if (!ped.hasTurret || ped.turretGunId === null) continue;
        const tGun = gameState.guns.find((g) => g.id === ped.turretGunId);
        if (tGun?.hasFlashlight && weapons.getMuzzleRay(tGun.id, _flashOrigin, _flashDir)) {
          pushFogBeam(_flashOrigin, _flashDir, 0.955, 0.98, 65, 0.82);
        }
      }
      if (gameState.inVR) {
        for (const hand of ['hand-right', 'hand-left'] as const) {
          const g = getGunInHand(gameState, hand);
          if (g?.hasFlashlight && weapons.getMuzzleRay(g.id, _flashOrigin, _flashDir)) {
            pushFogBeam(_flashOrigin, _flashDir, 0.955, 0.98, 65, 0.82);
          }
        }
      } else {
        const pGun = getPrimaryGun(gameState);
        if (pGun?.hasFlashlight) {
          camera.getWorldPosition(_flashOrigin);
          camera.getWorldDirection(_flashDir);
          pushFogBeam(_flashOrigin, _flashDir, 0.955, 0.98, 65, 0.82);
        }
      }
      // Teammate gun flashlight fog-cutting beams (shares MAX_FOG_BEAMS budget; zero dynamic lights!)
      if (net.role !== 'solo' && beamIdx < MAX_FOG_BEAMS) {
        const remCount = avatars.getRemoteFlashlightRays(
          _remoteFlashRays,
          MAX_FOG_BEAMS - beamIdx,
        );
        for (let ri = 0; ri < remCount; ri++) {
          pushFogBeam(
            _remoteFlashRays[ri].origin,
            _remoteFlashRays[ri].dir,
            0.955,
            0.98,
            65,
            0.82,
          );
        }
      }
    }

    for (let i = beamIdx; i < MAX_FOG_BEAMS; i++) {
      FOG_UNIFORMS.uBeamParams.value[i].w = 0;
    }

    // Artillery Cart auto-firing (host-authoritative; loads grenades/flares or a grenade machine from rear ARTY AMMO slot)
    if (
      net.role !== 'client' &&
      gameState.phase === 'wave' &&
      gameState.hasArtilleryCart &&
      gameState.artilleryEnabled &&
      gameState.artilleryBox &&
      (gameState.artilleryBox.isMachine
        ? gameState.cash >= MACHINE_CONFIG.grenadeCostPerUnit
        : gameState.artilleryBox.amount > 0)
    ) {
      const ab = gameState.artilleryBox;
      const isMach = Boolean(ab.isMachine);
      const launchArtilleryRound = (type: ThrowableId, tx: number, tz: number) => {
        _artyTargetPos.set(tx, 0.08, tz);
        world.aimArtilleryAt(_artyTargetPos, true);
        world.artilleryMuzzleAnchor.getWorldPosition(_artyMuzzlePos);
        const dx = tx - _artyMuzzlePos.x;
        const dz = tz - _artyMuzzlePos.z;
        const horizDist = Math.hypot(dx, dz);
        const flightTime = Math.max(0.75, Math.min(1.65, 0.55 + horizDist * 0.055));
        const vy =
          (0.08 - _artyMuzzlePos.y + 0.5 * THROWABLE_PHYSICS.gravity * flightTime * flightTime) /
          flightTime;
        gameState.activeThrowables.push({
          id: gameState.nextThrowableId++,
          type,
          stage: 'flying',
          x: _artyMuzzlePos.x,
          y: _artyMuzzlePos.y,
          z: _artyMuzzlePos.z,
          vx: dx / flightTime,
          vy,
          vz: dz / flightTime,
          timer: THROWABLES[type].duration,
          maxTimer: THROWABLES[type].duration,
          tickTimer: 0,
        });
        audio.playArtilleryFire();
        if (net.role === 'host') {
          net.sendFx({
            kind: 'sfx',
            sfx: 'artillery',
            sx: _artyMuzzlePos.x,
            sy: _artyMuzzlePos.y,
            sz: _artyMuzzlePos.z,
            ex: 0,
            ey: 0,
            ez: 0,
            color: 0,
          });
        }
        dirtyHud = true;
      };

      if (ab.id === 'flare') {
        if (gameState.artilleryFlareQueue > 0) {
          gameState.artilleryFlareTimer -= dt;
          if (gameState.artilleryFlareTimer <= 0) {
            const idx = ARTILLERY_CONFIG.flareCount - gameState.artilleryFlareQueue;
            const spreadAngles = [-0.95, -0.32, 0.32, 0.95];
            const angle =
              (spreadAngles[idx % spreadAngles.length] ?? 0) +
              (Math.random() - 0.5) * 0.25;
            const dist =
              ARTILLERY_CONFIG.flareMinDist +
              Math.random() *
                (ARTILLERY_CONFIG.flareMaxDist - ARTILLERY_CONFIG.flareMinDist);
            // Fire out into the front arc (negative Z) past dense fog edge
            launchArtilleryRound('flare', Math.sin(angle) * dist, -Math.cos(angle) * dist);
            if (isMach) {
              gameState.cash -= MACHINE_CONFIG.grenadeCostPerUnit;
            } else {
              ab.amount -= 1;
            }
            gameState.artilleryFlareQueue -= 1;
            gameState.artilleryFlareTimer = ARTILLERY_CONFIG.flareInterval;
            if (!isMach && ab.amount <= 0) {
              gameState.artilleryBox = null;
              gameState.artilleryFlareQueue = 0;
            }
          }
        } else {
          const anyFlareActive = gameState.activeThrowables.some(
            (t) => t.type === 'flare',
          );
          if (!anyFlareActive) {
            gameState.artilleryFlareQueue = isMach
              ? Math.min(
                  ARTILLERY_CONFIG.flareCount,
                  Math.floor(gameState.cash / MACHINE_CONFIG.grenadeCostPerUnit),
                )
              : Math.min(ARTILLERY_CONFIG.flareCount, ab.amount);
            gameState.artilleryFlareTimer = 0;
          }
        }
      } else {
        gameState.artilleryCooldown = Math.max(0, gameState.artilleryCooldown - dt);
        if (gameState.artilleryCooldown <= 0) {
          let bestZ: ZombieData | null = null;
          let bestDist = Infinity;
          for (let i = 0; i < gameState.zombies.length; i++) {
            const z = gameState.zombies[i];
            if (z.state === 'dying') continue;
            const d = Math.hypot(z.x, z.z);
            if (d < ARTILLERY_CONFIG.minRange || d > ARTILLERY_CONFIG.maxRange) {
              continue;
            }
            if (d < bestDist) {
              bestDist = d;
              bestZ = z;
            }
          }
          if (bestZ) {
            launchArtilleryRound(ab.id, bestZ.x, bestZ.z);
            if (isMach) {
              gameState.cash -= MACHINE_CONFIG.grenadeCostPerUnit;
            } else {
              ab.amount -= 1;
              if (ab.amount <= 0) {
                gameState.artilleryBox = null;
              }
            }
            gameState.artilleryCooldown = ARTILLERY_CONFIG.fireInterval;
          }
        }
      }
    }

    // Update flying/lingering throwables & pack active white flares into fog-clearing uniforms
    updateActiveThrowables(dt);
    let flareIdx = 0;
    for (let i = gameState.activeThrowables.length - 1; i >= 0 && flareIdx < MAX_FOG_FLARES; i--) {
      const t = gameState.activeThrowables[i];
      if (t.type !== 'flare' || t.stage !== 'active') continue;
      const cfg = THROWABLES.flare;
      const fade = Math.min(1, t.timer / 2.5);
      FOG_UNIFORMS.uFlarePositions.value[flareIdx].set(t.x, t.y + 0.35, t.z);
      FOG_UNIFORMS.uFlareParams.value[flareIdx].set(cfg.radius, 0.88 * fade, 0, 0);
      flareIdx += 1;
    }
    for (let i = flareIdx; i < MAX_FOG_FLARES; i++) {
      FOG_UNIFORMS.uFlareParams.value[i].y = 0;
    }

    weapons.syncEquipmentAndBelt(
      dt,
      gameState,
      camera,
      world.sideShelfAnchors,
      world.scrapAnchor,
      world.rackAnchors,
      world.pedestalTurretGunMounts,
      world.removerGunAnchor,
      world.removerPadAnchors,
      world.artillerySlotAnchor,
    );

    // Host-authoritative Auto-Turret targeting, fixed-speed tracking, and firing
    const wrapTurretAngle = (target: number, current: number) => {
      let d = target - current;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return d;
    };
    const fireTurretRound = (
      gun: GunData,
      targetZombie: (typeof gameState.zombies)[number],
    ): boolean => {
      if (net.role === 'client') return false;
      const cfg = WEAPONS[gun.weaponId];
      const tStats = cfg.turret;
      if (!tStats) return false;
      const loadedMag = getLoadedMagForGun(gameState, gun);
      if (!loadedMag || !Number.isFinite(loadedMag.ammo) || loadedMag.ammo <= 0) return false;

      const ammoCost = cfg.ammoPerShot ?? 1;
      const popped = popMagRounds(loadedMag, ammoCost);
      const consumed = popped.removed;
      const ammoType = popped.ammoType;
      if (!Number.isFinite(consumed) || consumed <= 0) return false;

      if (net.role === 'host' && isTurretLocation(gun.location)) {
        // Pure turret ammo consumption must NOT bump pedestal rev (avoids rejecting client mag swaps!)
        const tPid = gun.location.slice(7) as PedestalId;
        lastHostSlotJson[`pedestal:${tPid}`] = JSON.stringify({
          hasTurret: Boolean(gameState.pedestals[tPid].hasTurret),
          gun: serializeGunSnap(gun, gameState),
        });
      }

      weapons.triggerRecoilAndFlash(gun.id);
      audio.playGunshot(cfg.id, tStats.fireInterval);

      if (!weapons.getMuzzleRay(gun.id, _burstOrigin, _burstDir)) {
        return true;
      }

      const pelletCount =
        ammoCost > 1
          ? Math.max(1, Math.round(cfg.pellets * (consumed / ammoCost)))
          : cfg.pellets;
      const baseDmg = getEffectiveDamageForGun(gun);
      const hitChance = Math.min(0.98, tStats.hitChance + (gun.hasReflex ? 0.08 : 0));
      const headChance = Math.min(0.85, tStats.headshotChance + (gun.hasReflex ? 0.06 : 0));
      const spread = gun.hasReflex ? tStats.spread * 0.65 : tStats.spread;
      const tracerColor =
        ammoType === 'standard' ? undefined : AMMO_TYPES[ammoType].tracerColor;

      const zScale = ZOMBIE_TYPES[targetZombie.type].scale;
      _sideAxis.crossVectors(_burstDir, _upAxis);
      if (_sideAxis.lengthSq() < 0.0001) _sideAxis.set(1, 0, 0);
      _sideAxis.normalize();
      _perpUp.crossVectors(_sideAxis, _burstDir).normalize();

      for (let p = 0; p < pelletCount; p++) {
        const hitRoll = Math.random() < hitChance;
        if (hitRoll && targetZombie.state !== 'dying') {
          const isHead = Math.random() < headChance;
          _hitPoint.set(
            targetZombie.x,
            (isHead ? 1.56 : 1.05) * zScale,
            targetZombie.z,
          );
          const isArmoredTarget =
            targetZombie.type === 'brute' ||
            targetZombie.type === 'giant' ||
            targetZombie.sizeVariant === 'brute' ||
            targetZombie.sizeVariant === 'giant';
          const bruteBonus = ammoType === 'ap' && isArmoredTarget ? 1.4 : 1.0;
          const dmg =
            (isHead ? baseDmg * cfg.headshotMultiplier : baseDmg) * bruteBonus;
          const result = zombies.damageZombie(
            gameState,
            targetZombie.id,
            dmg,
            isHead,
            false,
          );
          applySpecialAmmoOnHit(ammoType, targetZombie, _hitPoint, dmg, true);
          if (result.killed) {
            awardTurretKillCash(gameState, result.cashEarned);
            if (result.type === 'hazmat') triggerHazmatDeathBurst(targetZombie);
          }
          // AP rounds pierce a second zombie behind the primary target
          if (ammoType === 'ap') {
            let bestBehind: (typeof gameState.zombies)[number] | null = null;
            let bestDistSq = 9.0;
            for (let zi = 0; zi < gameState.zombies.length; zi++) {
              const other = gameState.zombies[zi];
              if (other.id === targetZombie.id || other.state === 'dying') continue;
              const dx = other.x - targetZombie.x;
              const dz = other.z - targetZombie.z;
              const dSq = dx * dx + dz * dz;
              if (dSq < bestDistSq) {
                bestDistSq = dSq;
                bestBehind = other;
              }
            }
            if (bestBehind) {
              const behindArmored =
                bestBehind.type === 'brute' ||
                bestBehind.type === 'giant' ||
                bestBehind.sizeVariant === 'brute' ||
                bestBehind.sizeVariant === 'giant';
              const br = zombies.damageZombie(
                gameState,
                bestBehind.id,
                dmg * (behindArmored ? 1.4 : 1.0),
                false,
                false,
              );
              if (br.killed) {
                awardTurretKillCash(gameState, br.cashEarned);
                if (br.type === 'hazmat') triggerHazmatDeathBurst(bestBehind);
              }
            }
          }
          const { sparkColor, dmgKind } = getAmmoHitVisuals(
            ammoType,
            isHead,
            result.armored,
          );
          damageNumbers.spawn(_hitPoint, result.appliedDamage, dmgKind, isHead);
          weapons.spawnSparks(
            _hitPoint,
            result.shattered ? 0xbae6fd : sparkColor,
            result.shattered ? 7 : isHead ? 5 : 3,
          );
          weapons.spawnTracer(_burstOrigin, _hitPoint, isHead, tracerColor);
          if (net.role === 'host') {
            net.sendFx({
              kind: 'tracer',
              wid: cfg.id,
              sx: _burstOrigin.x,
              sy: _burstOrigin.y,
              sz: _burstOrigin.z,
              ex: _hitPoint.x,
              ey: _hitPoint.y,
              ez: _hitPoint.z,
              color: tracerColor ?? (isHead ? 0xfacc15 : 0xfff0b3),
            });
          }
        } else {
          // Missed shot: visibly spray off-target
          const ang = Math.random() * Math.PI * 2;
          const missRad = spread + 0.04 + Math.random() * 0.05;
          _pelletDir
            .copy(_burstDir)
            .addScaledVector(_sideAxis, Math.cos(ang) * missRad)
            .addScaledVector(_perpUp, Math.sin(ang) * missRad)
            .normalize();
          _hitPoint.copy(_burstOrigin).addScaledVector(_pelletDir, tStats.range);
          weapons.spawnTracer(_burstOrigin, _hitPoint, false, tracerColor);
          if (net.role === 'host') {
            net.sendFx({
              kind: 'tracer',
              wid: cfg.id,
              sx: _burstOrigin.x,
              sy: _burstOrigin.y,
              sz: _burstOrigin.z,
              ex: _hitPoint.x,
              ey: _hitPoint.y,
              ez: _hitPoint.z,
              color: tracerColor ?? 0xfff0b3,
            });
          }
        }
      }
      dirtyHud = true;
      return true;
    };

    // CPU fog visibility check so turrets ONLY fire at zombies NOT hidden in dense fog
    const baseClearDist = 9.5 / LANTERN_FOG_SCALES[Math.min(2, gameState.upgrades.lantern)];
    const baseClearSq = baseClearDist * baseClearDist;
    const isZombieIlluminated = (z: ZombieData): boolean => {
      if (z.x * z.x + z.z * z.z <= baseClearSq) return true;
      for (let f = 0; f < MAX_FOG_FLARES; f++) {
        const fp = FOG_UNIFORMS.uFlareParams.value[f];
        if (fp.y <= 0.01) continue;
        const pos = FOG_UNIFORMS.uFlarePositions.value[f];
        const dx = z.x - pos.x;
        const dz = z.z - pos.z;
        if (dx * dx + dz * dz <= fp.x * fp.x) return true;
      }
      for (let b = 0; b < beamIdx; b++) {
        const bp = FOG_UNIFORMS.uBeamParams.value[b];
        if (bp.w <= 0.01) continue;
        const orig = FOG_UNIFORMS.uBeamOrigins.value[b];
        const dir = FOG_UNIFORMS.uBeamDirs.value[b];
        const tx = z.x - orig.x;
        const ty = 1.15 - orig.y;
        const tz = z.z - orig.z;
        const len = Math.hypot(tx, ty, tz);
        if (len < 0.2 || len > bp.z) continue;
        const dot = (tx * dir.x + ty * dir.y + tz * dir.z) / len;
        if (dot >= bp.x) return true;
      }
      return false;
    };

    for (const pid of ['front', 'left', 'right'] as const) {
      const ped = gameState.pedestals[pid];
      if (!ped.hasTurret) continue;
      if (ped.turretCooldown > 0) {
        ped.turretCooldown = Math.max(0, ped.turretCooldown - dt);
      }

      const gun =
        ped.turretGunId !== null
          ? gameState.guns.find((g) => g.id === ped.turretGunId)
          : undefined;
      const cfg = gun ? WEAPONS[gun.weaponId] : undefined;
      const tStats = cfg?.turret;
      const maxRange = tStats?.range ?? 24;

      world.pedestalAnchors[pid].getWorldPosition(_slotPos);
      let targetZ: (typeof gameState.zombies)[number] | null = null;
      let bestDist = maxRange;
      for (let i = 0; i < gameState.zombies.length; i++) {
        const z = gameState.zombies[i];
        if (z.state === 'dying' || z.side !== pid) continue;
        if (!isZombieIlluminated(z)) continue;
        const d = Math.hypot(z.x - _slotPos.x, z.z - _slotPos.z);
        if (d < bestDist) {
          bestDist = d;
          targetZ = z;
        }
      }
      ped.turretTargetZombieId = targetZ ? targetZ.id : null;

      let desiredYaw = TURRET_CONFIG.baseYaw[pid];
      let desiredPitch = -0.05;
      let yawErr = 999;
      if (net.role === 'client' && remoteTurretTargets[pid].has) {
        desiredYaw = remoteTurretTargets[pid].yaw;
        desiredPitch = remoteTurretTargets[pid].pitch;
        yawErr = wrapTurretAngle(desiredYaw, ped.turretYaw);
        if (Math.abs(yawErr) > 1.2) {
          ped.turretYaw = desiredYaw;
          ped.turretPitch = desiredPitch;
        } else {
          const maxStep = TURRET_CONFIG.turnSpeedRad * dt;
          ped.turretYaw +=
            Math.abs(yawErr) <= maxStep ? yawErr : Math.sign(yawErr) * maxStep;
          ped.turretPitch = THREE.MathUtils.damp(ped.turretPitch, desiredPitch, 8.5, dt);
        }
        continue;
      }
      if (targetZ) {
        const dx = targetZ.x - _slotPos.x;
        const dz = targetZ.z - _slotPos.z;
        const zScale = ZOMBIE_TYPES[targetZ.type].scale;
        const dy = 1.2 * zScale - (_slotPos.y + 0.1);
        desiredYaw = Math.atan2(-dx, -dz);
        desiredPitch = THREE.MathUtils.clamp(
          Math.atan2(dy, Math.max(0.2, Math.hypot(dx, dz))),
          -0.48,
          0.35,
        );
      } else {
        ped.turretScanPhase += dt * TURRET_CONFIG.scanSpeed;
        desiredYaw =
          TURRET_CONFIG.baseYaw[pid] +
          Math.sin(ped.turretScanPhase) * TURRET_CONFIG.scanArcRad;
      }

      // Constant weapon-independent swivel speed
      yawErr = wrapTurretAngle(desiredYaw, ped.turretYaw);
      const maxStep = TURRET_CONFIG.turnSpeedRad * dt;
      if (Math.abs(yawErr) <= maxStep) {
        ped.turretYaw = desiredYaw;
      } else {
        ped.turretYaw += Math.sign(yawErr) * maxStep;
      }
      ped.turretPitch = THREE.MathUtils.damp(ped.turretPitch, desiredPitch, 5.5, dt);

      // Fire only during wave when target is locked inside turret cone
      if (!gun || !cfg || !tStats || gameState.phase !== 'wave') {
        ped.turretBurstRemaining = 0;
        continue;
      }

      if (ped.turretBurstRemaining > 0) {
        ped.turretBurstTimer -= dt;
        if (ped.turretBurstTimer <= 0) {
          ped.turretBurstRemaining -= 1;
          ped.turretBurstTimer = cfg.burstInterval ?? 0.068;
          if (targetZ && !fireTurretRound(gun, targetZ)) {
            ped.turretBurstRemaining = 0;
          }
        }
        continue;
      }

      if (
        targetZ &&
        ped.turretCooldown <= 0 &&
        Math.abs(wrapTurretAngle(desiredYaw, ped.turretYaw)) <=
          TURRET_CONFIG.fireAngleToleranceRad
      ) {
        const shotOk = fireTurretRound(gun, targetZ);
        if (shotOk) {
          ped.turretCooldown = tStats.fireInterval;
          if (cfg.burstCount && cfg.burstCount > 1) {
            ped.turretBurstRemaining = cfg.burstCount - 1;
            ped.turretBurstTimer = cfg.burstInterval ?? 0.068;
          }
        } else {
          ped.turretCooldown = 0.4;
        }
      }
    }

    // Publish local pose & animate teammate avatars in co-op rooms
    if (net.role !== 'solo') {
      camera.getWorldPosition(_poseHeadPos);
      camera.getWorldQuaternion(_poseHeadQuat);
      const hasL = gameState.inVR && weapons.getHandWorldPose('hand-left', _poseLeftPos, _poseLeftQuat);
      const hasR = gameState.inVR && weapons.getHandWorldPose('hand-right', _poseRightPos, _poseRightQuat);
      const leftGun = gameState.inVR ? getGunInHand(gameState, 'hand-left') : undefined;
      const rightGun = gameState.inVR
        ? getGunInHand(gameState, 'hand-right')
        : getPrimaryGun(gameState);
      const buildHeldItemSnap = (hand: HandSide): HeldItemSnap | null => {
        if (!gameState.inVR) return null;
        if (getGunInHand(gameState, hand)) return null;
        const dep = gameState.heldDeployables[hand];
        if (dep) return { k: 'dep', id: dep };
        const thr = gameState.heldThrowables[hand];
        if (thr) return { k: 'throw', id: thr };
        const box = gameState.heldBoxes[hand];
        if (box) {
          return {
            k: 'box',
            bk: box.kind,
            id: box.id,
            ...(box.large ? { large: true } : {}),
            ...(box.isMachine ? { isMachine: true } : {}),
          };
        }
        const att = gameState.heldAttachments[hand];
        if (att) return { k: 'att', id: att.id };
        const mag = getMagInHand(gameState, hand);
        if (mag) return { k: 'mag', at: mag.ammoType, cap: mag.maxAmmo };
        return null;
      };
      const beltSlots: BeltMagSlot[] = ['belt-0', 'belt-1', 'belt-2'];
      const belt: Array<BeltItemSnap | null> = beltSlots.map((slot) => {
        const m = getMagAtLocation(gameState, slot);
        if (m) return { k: 'm', at: m.ammoType, cap: m.maxAmmo };
        const t = gameState.beltThrowables[slot];
        if (t) return { k: 't', id: t };
        return null;
      });
      const holsters: [WeaponId | null, WeaponId | null] = [
        getGunInHolster(gameState, 'holster-left')?.weaponId ?? null,
        getGunInHolster(gameState, 'holster-right')?.weaponId ?? null,
      ];
      const pose: PlayerPose = {
        hx: _poseHeadPos.x,
        hy: _poseHeadPos.y,
        hz: _poseHeadPos.z,
        hqx: _poseHeadQuat.x,
        hqy: _poseHeadQuat.y,
        hqz: _poseHeadQuat.z,
        hqw: _poseHeadQuat.w,
        lx: hasL ? _poseLeftPos.x : _poseHeadPos.x - 0.25,
        ly: hasL ? _poseLeftPos.y : _poseHeadPos.y - 0.35,
        lz: hasL ? _poseLeftPos.z : _poseHeadPos.z - 0.25,
        lqx: hasL ? _poseLeftQuat.x : 0,
        lqy: hasL ? _poseLeftQuat.y : 0,
        lqz: hasL ? _poseLeftQuat.z : 0,
        lqw: hasL ? _poseLeftQuat.w : 1,
        rx: hasR ? _poseRightPos.x : _poseHeadPos.x + 0.25,
        ry: hasR ? _poseRightPos.y : _poseHeadPos.y - 0.35,
        rz: hasR ? _poseRightPos.z : _poseHeadPos.z - 0.25,
        rqx: hasR ? _poseRightQuat.x : 0,
        rqy: hasR ? _poseRightQuat.y : 0,
        rqz: hasR ? _poseRightQuat.z : 0,
        rqw: hasR ? _poseRightQuat.w : 1,
        inVR: gameState.inVR,
        hasLeftHand: hasL,
        hasRightHand: hasR,
        leftWeaponId: leftGun?.weaponId ?? null,
        rightWeaponId: rightGun?.weaponId ?? null,
        leftAtts: encodeGunAttachments(leftGun),
        rightAtts: encodeGunAttachments(rightGun),
        leftHeld: buildHeldItemSnap('hand-left'),
        rightHeld: buildHeldItemSnap('hand-right'),
        belt,
        holsters,
        holsterAtts: [
          encodeGunAttachments(getGunInHolster(gameState, 'holster-left')),
          encodeGunAttachments(getGunInHolster(gameState, 'holster-right')),
        ],
      };
      net.publishPose(pose);
      avatars.update(dt, net.players, net.playerId);

      // Push any client-side changes to ALL shared world slots with revision guards & rollback handlers
      if (net.role === 'client' && hasInitialSharedSync) {
        const nowMs = performance.now();

        // Expire stale pending ops so a lost ack never wedges a slot forever
        for (const [opId, op] of pendingSlotOps.entries()) {
          if (nowMs - op.sentAtMs > 2500) {
            pendingSlotOps.delete(opId);
            if (slotOpInFlight.get(op.slotKey) === opId) slotOpInFlight.delete(op.slotKey);
            placedSlotBySourceOp.delete(opId);
          }
        }

        // Flush batched ammo refill deltas (never overwrites/resurrects a box moved by host!)
        for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
          const pd = pendingShelfAmmoDeltas[i];
          if (pd.delta < 0 && nowMs - pd.lastSentMs >= 120) {
            const deltaToSend = pd.delta;
            pd.delta = 0;
            pd.lastSentMs = nowMs;
            net.sendEvent({
              type: 'shelfAmmoDelta',
              from: net.playerId,
              idx: i,
              ammoType: pd.ammoType,
              delta: deltaToSend,
              ts: Date.now(),
            });
          }
        }

        const makeShelfRollback = (slotIdx: number, prevJson: string, nextItem: typeof gameState.sideShelfSlots[number]) => {
          const prevParsed = JSON.parse(prevJson) as typeof gameState.sideShelfSlots[number];
          return () => {
            if (!nextItem && prevParsed) {
              // We took an item from slot -> drop duplicate from whichever hand holds it
              for (const h of ['hand-left', 'hand-right'] as const) {
                if (prevParsed.kind === 'attachment' && gameState.heldAttachments[h]?.id === prevParsed.id) {
                  gameState.heldAttachments[h] = null;
                  weapons.triggerHandShake(h);
                  break;
                }
                if (
                  (prevParsed.kind === 'ammo' || prevParsed.kind === 'throwable') &&
                  gameState.heldBoxes[h]?.kind === prevParsed.kind &&
                  gameState.heldBoxes[h]?.id === prevParsed.id
                ) {
                  gameState.heldBoxes[h] = null;
                  weapons.triggerHandShake(h);
                  break;
                }
              }
            } else if (nextItem && !prevParsed) {
              // Host rejected placing item into occupied slot -> return it to an empty hand
              const h = (['hand-right', 'hand-left'] as const).find((hd) => isHandEmpty(gameState, hd));
              if (h) {
                if (nextItem.kind === 'attachment') {
                  gameState.heldAttachments[h] = { id: nextItem.id, originSlot: null };
                } else {
                  gameState.heldBoxes[h] = {
                    kind: nextItem.kind,
                    id: nextItem.id,
                    amount: nextItem.amount,
                    originSlot: null,
                    ...(nextItem.large ? { large: true } : {}),
                    ...(nextItem.isMachine ? { isMachine: true } : {}),
                  } as any;
                }
                weapons.triggerHandShake(h);
              }
            }
            shelfGraceUntil[slotIdx] = 0;
          };
        };

        for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
          const item = gameState.sideShelfSlots[i] ?? null;
          const j = JSON.stringify(item);
          if (j !== lastShelfJson[i]) {
            const prevJ = lastShelfJson[i];
            lastShelfJson[i] = j;
            shelfGraceUntil[i] = nowMs + SHARED_SYNC_GRACE_MS;
            const prevParsed = JSON.parse(prevJ);
            const activeHand: HandSide | null =
              item && !prevParsed
                ? (handSourceOpId['hand-right'] !== null ? 'hand-right' : handSourceOpId['hand-left'] !== null ? 'hand-left' : null)
                : null;
            const sourceOp = activeHand ? (handSourceOpId[activeHand] ?? undefined) : undefined;
            const { opId, expectedRev } = registerClientSlotOp(
              `shelf:${i}`,
              makeShelfRollback(i, prevJ, item),
              sourceOp,
            );
            if (!item && prevParsed) {
              // Taking item from shelf -> tag empty-ish hand as originating from this opId
              for (const h of ['hand-right', 'hand-left'] as const) {
                if (
                  (prevParsed.kind === 'attachment' && gameState.heldAttachments[h]?.id === prevParsed.id) ||
                  ((prevParsed.kind === 'ammo' || prevParsed.kind === 'throwable') &&
                    gameState.heldBoxes[h]?.kind === prevParsed.kind &&
                    gameState.heldBoxes[h]?.id === prevParsed.id)
                ) {
                  handSourceOpId[h] = opId;
                  break;
                }
              }
            } else if (activeHand) {
              handSourceOpId[activeHand] = null;
            }
            net.sendEvent({
              type: 'shelfSet',
              from: net.playerId,
              opId,
              expectedRev,
              idx: i,
              item: item ? { ...item } : null,
              ts: Date.now(),
            });
          }

          const mSnap = getShelfMagSnap(i);
          const mj = JSON.stringify(mSnap);
          if (mj !== lastShelfMagJson[i]) {
            const mKey = mSnap ? `${mSnap.ammoType}:${mSnap.maxAmmo}` : 'null';
            const structuralChange = mKey !== lastShelfMagKey[i];
            // Host owns in-box refilling; client only sends structural place/remove/swap events
            if (structuralChange) {
              const prevMj = lastShelfMagJson[i];
              const prevMParsed = JSON.parse(prevMj) as SharedMagSnap | null;
              lastShelfMagJson[i] = mj;
              lastShelfMagKey[i] = mKey;
              lastShelfMagSentMs[i] = nowMs;
              shelfMagGraceUntil[i] = nowMs + SHARED_SYNC_GRACE_MS;
              const rollback = () => {
                if (!mSnap && prevMParsed) {
                  // Took a mag that host already took -> remove duplicate from hand/belt
                  const dup = gameState.magazines.find(
                    (m) =>
                      (m.location === 'hand-left' || m.location === 'hand-right') &&
                      m.maxAmmo === prevMParsed.maxAmmo &&
                      m.ammo === prevMParsed.ammo,
                  );
                  if (dup) {
                    gameState.magazines = gameState.magazines.filter((m) => m.id !== dup.id);
                  }
                } else if (mSnap && !prevMParsed) {
                  // Placing onto a slot that host already filled -> return placed mag to a hand
                  const h = (['hand-right', 'hand-left'] as const).find((hd) =>
                    isHandEmpty(gameState, hd),
                  );
                  if (h) {
                    const restored: (typeof gameState.magazines)[number] = {
                      id: gameState.nextMagId++,
                      ammo: 0,
                      maxAmmo: mSnap.maxAmmo,
                      ammoType: mSnap.ammoType,
                      location: h,
                      refillAccum: 0,
                    };
                    setMagRoundsFromSnap(
                      restored,
                      mSnap.ammo,
                      mSnap.maxAmmo,
                      mSnap.ammoType,
                      mSnap.rounds,
                    );
                    gameState.magazines.push(restored);
                    weapons.triggerHandShake(h);
                  }
                }
                shelfMagGraceUntil[i] = 0;
              };
              const { opId, expectedRev } = registerClientSlotOp(`shelfMag:${i}`, rollback);
              net.sendEvent({
                type: 'shelfMagSet',
                from: net.playerId,
                opId,
                expectedRev,
                idx: i,
                mag: mSnap,
                ts: Date.now(),
              });
            }
          }
        }

        const artJ = JSON.stringify(gameState.artilleryBox ?? null);
        if (artJ !== lastArtilleryJson) {
          const prevArtJ = lastArtilleryJson;
          const prevArt = JSON.parse(prevArtJ) as typeof gameState.artilleryBox;
          const nextArt = gameState.artilleryBox ? { ...gameState.artilleryBox } : null;
          lastArtilleryJson = artJ;
          artilleryGraceUntil = nowMs + SHARED_SYNC_GRACE_MS;
          const rollback = () => {
            if (!nextArt && prevArt) {
              for (const h of ['hand-left', 'hand-right'] as const) {
                if (gameState.heldBoxes[h]?.kind === 'throwable' && gameState.heldBoxes[h]?.id === prevArt.id) {
                  gameState.heldBoxes[h] = null;
                  weapons.triggerHandShake(h);
                  break;
                }
              }
            } else if (nextArt && !prevArt) {
              const h = (['hand-right', 'hand-left'] as const).find((hd) => isHandEmpty(gameState, hd));
              if (h) {
                gameState.heldBoxes[h] = {
                  kind: 'throwable',
                  id: nextArt.id,
                  amount: nextArt.amount,
                  originSlot: null,
                  ...(nextArt.isMachine ? { isMachine: true, large: true } : {}),
                };
                weapons.triggerHandShake(h);
              }
            }
            artilleryGraceUntil = 0;
          };
          const { opId, expectedRev } = registerClientSlotOp('artillery', rollback);
          net.sendEvent({
            type: 'artillerySet',
            from: net.playerId,
            opId,
            expectedRev,
            box: nextArt,
            ts: Date.now(),
          });
        }

        for (const slot of RACK_SLOTS) {
          const g = getGunAtLocation(gameState, slot);
          const snapGun = g ? serializeGunSnap(g, gameState) : null;
          const j = JSON.stringify(snapGun);
          if (j !== lastRackJson[slot]) {
            const prevG = JSON.parse(lastRackJson[slot]) as SharedGunSnap | null;
            lastRackJson[slot] = j;
            rackGraceUntil[slot] = nowMs + SHARED_SYNC_GRACE_MS;
            const rollback = () => {
              if (!snapGun && prevG) {
                const dup = gameState.guns.find(
                  (cg) =>
                    (cg.location === 'hand-left' || cg.location === 'hand-right') &&
                    cg.weaponId === prevG.weaponId,
                );
                if (dup) {
                  if (dup.loadedMagId !== null) {
                    gameState.magazines = gameState.magazines.filter((m) => m.id !== dup.loadedMagId);
                  }
                  gameState.guns = gameState.guns.filter((cg) => cg.id !== dup.id);
                }
              }
              rackGraceUntil[slot] = 0;
            };
            const { opId, expectedRev } = registerClientSlotOp(`rack:${slot}`, rollback);
            net.sendEvent({
              type: 'rackSet',
              from: net.playerId,
              opId,
              expectedRev,
              slot,
              gun: snapGun,
              ts: Date.now(),
            });
          }
        }

        // Sync client pedestal changes (turret bases, mounted guns, and turret mag swaps!)
        for (const pid of ['front', 'left', 'right'] as const) {
          const ped = gameState.pedestals[pid];
          const tGun =
            ped.hasTurret && ped.turretGunId !== null
              ? gameState.guns.find((item) => item.id === ped.turretGunId)
              : undefined;
          const pedState = {
            hasTurret: Boolean(ped.hasTurret),
            gun: tGun ? serializeGunSnap(tGun, gameState) : null,
          };
          const pj = JSON.stringify(pedState);
          if (pj !== lastPedestalJson[pid]) {
            const prevP = JSON.parse(lastPedestalJson[pid]) as {
              hasTurret: boolean;
              gun: SharedGunSnap | null;
            };
            lastPedestalJson[pid] = pj;
            pedestalGraceUntil[pid] = nowMs + SHARED_SYNC_GRACE_MS;
            const rollback = () => {
              if (!pedState.hasTurret && prevP.hasTurret) {
                for (const h of ['hand-left', 'hand-right'] as const) {
                  if (gameState.heldDeployables[h] === 'turret') {
                    gameState.heldDeployables[h] = null;
                    weapons.triggerHandShake(h);
                    break;
                  }
                }
              } else if (pedState.hasTurret && !prevP.hasTurret) {
                const h = (['hand-right', 'hand-left'] as const).find((hd) => isHandEmpty(gameState, hd));
                if (h) {
                  gameState.heldDeployables[h] = 'turret';
                  weapons.triggerHandShake(h);
                }
              } else if (!pedState.gun && prevP.gun) {
                const dup = gameState.guns.find(
                  (cg) =>
                    (cg.location === 'hand-left' || cg.location === 'hand-right') &&
                    cg.weaponId === prevP.gun!.weaponId,
                );
                if (dup) {
                  if (dup.loadedMagId !== null) {
                    gameState.magazines = gameState.magazines.filter((m) => m.id !== dup.loadedMagId);
                  }
                  gameState.guns = gameState.guns.filter((cg) => cg.id !== dup.id);
                }
              } else if (
                pedState.gun &&
                prevP.gun &&
                pedState.gun.weaponId === prevP.gun.weaponId
              ) {
                // Mag swap rejected -> drop duplicated old mag from hand and restore our swapped-in mag
                const oldMag = prevP.gun.loadedMag ?? null;
                const newMag = pedState.gun.loadedMag ?? null;
                let restoreHand: HandSide | null = null;
                if (oldMag) {
                  const dupMag = gameState.magazines.find(
                    (m) =>
                      (m.location === 'hand-left' || m.location === 'hand-right') &&
                      m.maxAmmo === oldMag.maxAmmo &&
                      m.ammo === oldMag.ammo,
                  );
                  if (dupMag) {
                    restoreHand = dupMag.location as HandSide;
                    gameState.magazines = gameState.magazines.filter((m) => m.id !== dupMag.id);
                  }
                }
                if (newMag) {
                  const targetHand =
                    restoreHand ??
                    (['hand-right', 'hand-left'] as const).find((hd) =>
                      isHandEmpty(gameState, hd),
                    );
                  if (targetHand) {
                    const restored: (typeof gameState.magazines)[number] = {
                      id: gameState.nextMagId++,
                      ammo: 0,
                      maxAmmo: newMag.maxAmmo,
                      ammoType: newMag.ammoType,
                      location: targetHand,
                      refillAccum: 0,
                    };
                    setMagRoundsFromSnap(
                      restored,
                      newMag.ammo,
                      newMag.maxAmmo,
                      newMag.ammoType,
                      newMag.rounds,
                    );
                    gameState.magazines.push(restored);
                    weapons.triggerHandShake(targetHand);
                  }
                }
              }
              pedestalGraceUntil[pid] = 0;
            };
            const { opId, expectedRev } = registerClientSlotOp(`pedestal:${pid}`, rollback);
            net.sendEvent({
              type: 'pedestalSet',
              from: net.playerId,
              opId,
              expectedRev,
              id: pid,
              hasTurret: pedState.hasTurret,
              gun: pedState.gun,
              ts: Date.now(),
            });
          }
        }

        // Sync Mod Remover docked gun & 6 pads
        const rGun = getGunAtLocation(gameState, 'remover');
        const rGunSnap = rGun ? serializeGunSnap(rGun, gameState) : null;
        const rGunJ = JSON.stringify(rGunSnap);
        if (rGunJ !== lastRemoverGunJson) {
          lastRemoverGunJson = rGunJ;
          removerGunGraceUntil = nowMs + SHARED_SYNC_GRACE_MS;
          const { opId, expectedRev } = registerClientSlotOp('removerGun', () => {
            removerGunGraceUntil = 0;
          });
          net.sendEvent({
            type: 'removerGunSet',
            from: net.playerId,
            opId,
            expectedRev,
            gun: rGunSnap,
            ts: Date.now(),
          });
        }
        for (let i = 0; i < REMOVER_PAD_COUNT; i++) {
          const att = gameState.removerAttachments[i] ?? null;
          const aj = JSON.stringify(att);
          if (aj !== lastRemoverPadJson[i]) {
            const prevAtt = JSON.parse(lastRemoverPadJson[i]) as AttachmentId | null;
            lastRemoverPadJson[i] = aj;
            removerPadGraceUntil[i] = nowMs + SHARED_SYNC_GRACE_MS;
            const rollback = () => {
              if (!att && prevAtt) {
                for (const h of ['hand-left', 'hand-right'] as const) {
                  if (gameState.heldAttachments[h]?.id === prevAtt) {
                    gameState.heldAttachments[h] = null;
                    weapons.triggerHandShake(h);
                    break;
                  }
                }
              }
              removerPadGraceUntil[i] = 0;
            };
            const { opId, expectedRev } = registerClientSlotOp(`removerPad:${i}`, rollback);
            net.sendEvent({
              type: 'removerPadSet',
              from: net.playerId,
              opId,
              expectedRev,
              padIdx: i,
              att,
              ts: Date.now(),
            });
          }
        }

        // Sync Scrap/Unload Tray
        const sGun = getGunAtLocation(gameState, 'scrap');
        const sGunSnap = sGun ? serializeGunSnap(sGun, gameState) : null;
        const sGunJ = JSON.stringify(sGunSnap);
        if (sGunJ !== lastScrapGunJson) {
          lastScrapGunJson = sGunJ;
          scrapGunGraceUntil = nowMs + SHARED_SYNC_GRACE_MS;
          const { opId, expectedRev } = registerClientSlotOp('scrapGun', () => {
            scrapGunGraceUntil = 0;
          });
          net.sendEvent({
            type: 'scrapSet',
            from: net.playerId,
            opId,
            expectedRev,
            slot: 'scrapGun',
            gun: sGunSnap,
            ts: Date.now(),
          });
        }
        const sMag = getMagAtLocation(gameState, 'scrap');
        const sMagSnap = sMag ? serializeMagSnap(sMag) : null;
        const sMagJ = JSON.stringify(sMagSnap);
        if (sMagJ !== lastScrapMagJson) {
          const prevSMag = JSON.parse(lastScrapMagJson) as SharedMagSnap | null;
          const structural =
            (sMagSnap ? `${sMagSnap.ammoType}:${sMagSnap.maxAmmo}` : 'null') !==
            (prevSMag ? `${prevSMag.ammoType}:${prevSMag.maxAmmo}` : 'null');
          // Host owns scrap tray unloading; client only sends structural place/remove/swap events
          if (structural) {
            lastScrapMagJson = sMagJ;
            scrapMagGraceUntil = nowMs + SHARED_SYNC_GRACE_MS;
            const { opId, expectedRev } = registerClientSlotOp('scrapMag', () => {
              scrapMagGraceUntil = 0;
            });
            net.sendEvent({
              type: 'scrapSet',
              from: net.playerId,
              opId,
              expectedRev,
              slot: 'scrapMag',
              mag: sMagSnap,
              ts: Date.now(),
            });
          }
        }
        const sAtt = gameState.scrapAttachment ?? null;
        const sAttJ = JSON.stringify(sAtt);
        if (sAttJ !== lastScrapAttJson) {
          lastScrapAttJson = sAttJ;
          scrapAttGraceUntil = nowMs + SHARED_SYNC_GRACE_MS;
          const { opId, expectedRev } = registerClientSlotOp('scrapAtt', () => {
            scrapAttGraceUntil = 0;
          });
          net.sendEvent({
            type: 'scrapSet',
            from: net.playerId,
            opId,
            expectedRev,
            slot: 'scrapAtt',
            att: sAtt,
            ts: Date.now(),
          });
        }
      } else if (net.role === 'host') {
        publishHostSnapshot(false);
      }
    }

    updateVRInteractions(dt);
    weapons.update(dt, gameState.isReloading, 0);
    vfx.syncActiveThrowables(gameState.activeThrowables);
    vfx.update(dt);
    damageNumbers.update(dt);
    world.update(dt, gameState, () => {
      audio.playTruckOpen();
    });
    audio.setTruckEngineLevel(
      gameState.phase === 'gameover' || gameState.phase === 'title'
        ? 0
        : world.getTruckEngineLevel(),
    );

    // Subtle spatialized zombie footsteps & undead sighs/groans during waves
    if (gameState.phase === 'wave' && gameState.zombies.length > 0) {
      camera.getWorldDirection(_burstDir);
      const rightX = -_burstDir.z;
      const rightZ = _burstDir.x;
      const rightLen = Math.hypot(rightX, rightZ) || 1;
      const rx = rightX / rightLen;
      const rz = rightZ / rightLen;

      zombieStepTimer -= dt;
      if (zombieStepTimer <= 0) {
        let nearest = null as (typeof gameState.zombies)[number] | null;
        let nearestDist = 18;
        for (let i = 0; i < gameState.zombies.length; i++) {
          const z = gameState.zombies[i];
          if (z.state !== 'walking' || z.freezeTimer > 0 || z.shockTimer > 0) continue;
          const d = Math.hypot(z.x - camera.position.x, z.z - camera.position.z);
          if (d < nearestDist) {
            nearestDist = d;
            nearest = z;
          }
        }
        if (nearest) {
          const pan =
            ((nearest.x - camera.position.x) * rx +
              (nearest.z - camera.position.z) * rz) /
            Math.max(1.5, nearestDist);
          const distFactor = Math.max(0.18, 1 - nearestDist / 18);
          audio.playZombieStep(pan, distFactor);
        }
        zombieStepTimer = 0.36 + Math.random() * 0.24;
      }

      zombieGroanTimer -= dt;
      if (zombieGroanTimer <= 0) {
        const candidates = gameState.zombies.filter(
          (z) => z.state !== 'dying' && z.freezeTimer <= 0 && z.shockTimer <= 0,
        );
        if (candidates.length > 0) {
          const pick = candidates[Math.floor(Math.random() * candidates.length)];
          const d = Math.hypot(pick.x - camera.position.x, pick.z - camera.position.z);
          if (d < 32) {
            const pan =
              ((pick.x - camera.position.x) * rx +
                (pick.z - camera.position.z) * rz) /
              Math.max(2, d);
            const distFactor = Math.max(0.16, 1 - d / 32);
            const kind =
              pick.type === 'giant' || pick.sizeVariant === 'giant'
                ? 'giant'
                : pick.type === 'runner'
                  ? 'runner'
                  : 'normal';
            audio.playZombieGroan(pan, distFactor, kind);
          }
        }
        zombieGroanTimer = 2.6 + Math.random() * 2.8;
      }
    }
    (scene.fog as THREE.FogExp2).color.copy(world.fogColor);
    (scene.background as THREE.Color).copy(world.fogColor);
    hemiLight.color.copy(world.hemiLightColor);
    hemiLight.groundColor.copy(world.hemiGroundColor);
    moonLight.color.copy(world.moonLightColor);
    moonLight.position.copy(world.moonLightPosition);
    const lightInt = world.getLightIntensities();
    hemiLight.intensity = lightInt.hemi;
    moonLight.intensity = lightInt.moon;

    // Offscreen 4x B&W thermal IR sniper scope pass (skipped unless holding/aiming upgraded sniper)
    const activeScope = weapons.getActiveScopeTarget(
      gameState,
      camera,
      _scopeOrigin,
      _scopeQuat,
    );
    if (activeScope) {
      if (activeScope.lensMat.map !== scopeTarget.texture) {
        activeScope.lensMat.map = scopeTarget.texture;
        activeScope.lensMat.color.setHex(0xf8fafc);
        activeScope.lensMat.needsUpdate = true;
      }
      scopeCamera.position.copy(_scopeOrigin);
      scopeCamera.quaternion.copy(_scopeQuat);
      scopeCamera.updateMatrixWorld();

      activeScope.setVisible(false);
      const prevFog = scene.fog;
      const prevBgHex = (scene.background as THREE.Color).getHex();
      const prevXR = renderer.xr.enabled;
      const prevRT = renderer.getRenderTarget();

      scene.fog = null;
      (scene.background as THREE.Color).setHex(0x090c11);
      world.setThermalMode(true);
      zombies.setThermalMode(true);
      renderer.xr.enabled = false;
      renderer.setRenderTarget(scopeTarget);
      renderer.clear();
      renderer.render(scene, scopeCamera);
      renderer.setRenderTarget(prevRT);
      renderer.xr.enabled = prevXR;
      zombies.setThermalMode(false);
      world.setThermalMode(false);
      scene.fog = prevFog;
      (scene.background as THREE.Color).setHex(prevBgHex);
      activeScope.setVisible(true);
    }

    renderer.render(scene, camera);

    hudTimer += dt;
    if (dirtyHud || hudTimer >= 0.1) {
      emitHudNow();
    }
  });

  emitHudNow();

  return {
    startDesktopPlay() {
      audio.unlock();
      if (net.role === 'client') {
        // Clients follow the host's live run state automatically
        emitHudNow();
        return;
      }
      startNewRun();
    },
    async enterVR(options?: { autoStart?: boolean }) {
      audio.unlock();
      if (!navigator.xr) return;
      autoStartOnNextVRSession = options?.autoStart ?? true;
      try {
        const session = await navigator.xr.requestSession('immersive-vr', {
          optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
        });
        await renderer.xr.setSession(session);
      } catch (err) {
        autoStartOnNextVRSession = true;
        throw err;
      }
    },
    restartGame() {
      audio.unlock();
      if (net.role === 'client') {
        net.sendEvent({ type: 'restart', from: net.playerId, ts: Date.now() });
        return;
      }
      startNewRun();
    },
    setDifficulty(difficulty: DifficultyId) {
      gameState.difficulty = difficulty;
      emitHudNow();
    },
    setPlayerName(name: string) {
      const trimmed = name.trim();
      const isPink = trimmed === 'Li';
      weapons.setPinkGuns(isPink);
      avatars.setPinkGuns(isPink);
      audio.setFartGuns(trimmed === 'Timo');
    },
    startNextWave() {
      audio.unlock();
      startNextWave();
    },
    reload() {
      audio.unlock();
      reload();
    },
    toggleMute() {
      audio.unlock();
      gameState.muted = !gameState.muted;
      audio.setMuted(gameState.muted);
      emitHudNow();
    },
    togglePointerLock() {
      audio.unlock();
      input.togglePointerLock();
    },
    async hostRoom(name?: string) {
      audio.unlock();
      const code = await net.hostRoom(gameState.difficulty, name);
      if (code) {
        gameState.playerCount = 1;
        // Automatically enter the hosted run so friends joining drop straight into the station
        if (gameState.phase === 'title') {
          startNewRun();
        } else {
          publishHostSnapshot(true);
        }
      } else if (gameState.phase === 'title') {
        await renderer.xr.getSession()?.end().catch(() => {});
      }
      emitHudNow();
      return code;
    },
    async joinRoom(code: string, name?: string) {
      audio.unlock();
      const ok = await net.joinRoom(code, name);
      if (ok) {
        // Clear local zombies until host snapshot arrives
        zombies.clearAll(gameState);
        lastAppliedRemoteSnap = null;
        lastAppliedPhase = 'title';
        lastAppliedWave = 0;
        lastAppliedShopKey = '';
        lastAppliedStationKey = '';
        lastAppliedSafeZoneKey = '';
        lastAppliedTruckDispatched = false;
        resetClientSharedCaches();
      } else if (gameState.phase === 'title') {
        await renderer.xr.getSession()?.end().catch(() => {});
      }
      emitHudNow();
      return ok;
    },
    async leaveRoom() {
      await net.leaveRoom();
      avatars.clear();
      lastAppliedRemoteSnap = null;
      resetClientSharedCaches();
      gameState.playerCount = 1;
      emitHudNow();
    },
    dispose() {
      renderer.setAnimationLoop(null);
      audio.setMinigunSpinLevel(0);
      audio.setChainsawSpinLevel(0);
      audio.setTruckEngineLevel(0);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      net.dispose();
      avatars.dispose();
      input.dispose();
      zombies.dispose();
      damageNumbers.dispose();
      vfx.dispose();
      weapons.dispose();
      scopeTarget.dispose();
      world.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
