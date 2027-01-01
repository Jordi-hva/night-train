import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Database,
  DataSnapshot,
  Unsubscribe,
  get,
  getDatabase,
  onChildAdded,
  onDisconnect,
  onValue,
  push,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
import type {
  AttachmentId,
  DeployableId,
  DifficultyId,
  MagCapacity,
  StopPair,
  ThrowableId,
  TraderType,
  WeaponId,
  ZombieSizeVariant,
  ZombieTypeId,
} from './config';
import type {
  AmmoTypeId,
  ArmorPlateState,
  BeltMagSlot,
  CartDefenseSide,
  GamePhase,
  GameState,
  GunData,
  HandSide,
  MagazineData,
  MagRoundStackEntry,
  PedestalId,
  RackSlot,
  ShopOffer,
  SideShelfItem,
  SpikesState,
  UpgradeLevels,
  ZombieSide,
} from './state';
import {
  RACK_SLOTS,
  REMOVER_PAD_COUNT,
  SIDE_SHELF_SLOT_COUNT,
  getMagLocForShelfSlot,
  getMagRounds,
} from './state';

export const ATT_BIT_LASER = 1;
export const ATT_BIT_REFLEX = 2;
export const ATT_BIT_BARREL = 4;
export const ATT_BIT_FLASHLIGHT = 8;
export const ATT_BIT_BAYONET = 16;
export const ATT_BIT_QUICKMAG = 32;

export function encodeGunAttachments(gun?: GunData | null): number {
  if (!gun) return 0;
  let bits = 0;
  if (gun.hasLaser) bits |= ATT_BIT_LASER;
  if (gun.hasReflex) bits |= ATT_BIT_REFLEX;
  if (gun.hasExtendedBarrel) bits |= ATT_BIT_BARREL;
  if (gun.hasFlashlight) bits |= ATT_BIT_FLASHLIGHT;
  if (gun.hasBayonet) bits |= ATT_BIT_BAYONET;
  if (gun.hasQuickMag) bits |= ATT_BIT_QUICKMAG;
  return bits;
}

// User-provided client-side Firebase Realtime Database config (static build / GitHub Pages safe)
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCL-i3COtqmhFaPbzIPVVMU6ky6KJ44uXo',
  authDomain: 'night-train-mp.firebaseapp.com',
  databaseURL: 'https://night-train-mp-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'night-train-mp',
  storageBucket: 'night-train-mp.firebasestorage.app',
  messagingSenderId: '250475864367',
  appId: '1:250475864367:web:52e5022694f9bede9941da',
};

export type MpRole = 'solo' | 'host' | 'client';
export type MpStatus = 'idle' | 'connecting' | 'connected' | 'error';

export const PLAYER_COLORS: readonly number[] = [
  0x38bdf8, // sky
  0xf59e0b, // amber
  0x4ade80, // emerald
  0xf472b6, // pink
];

export const PLAYER_COLOR_HEX: readonly string[] = [
  '#38bdf8',
  '#f59e0b',
  '#4ade80',
  '#f472b6',
];

export interface RoomListEntry {
  code: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: GamePhase;
  wave: number;
  difficulty: DifficultyId;
  updatedAt: number;
}

export type HeldItemSnap =
  | { k: 'dep'; id: DeployableId }
  | { k: 'throw'; id: ThrowableId }
  | { k: 'box'; bk: 'ammo' | 'throwable'; id: string; large?: boolean; isMachine?: boolean }
  | { k: 'att'; id: AttachmentId }
  | { k: 'mag'; cap: number; at: AmmoTypeId };

export type BeltItemSnap =
  | { k: 'm'; cap: number; at: AmmoTypeId }
  | { k: 't'; id: ThrowableId };

export interface PlayerPose {
  hx: number;
  hy: number;
  hz: number;
  hqx: number;
  hqy: number;
  hqz: number;
  hqw: number;
  lx: number;
  ly: number;
  lz: number;
  lqx: number;
  lqy: number;
  lqz: number;
  lqw: number;
  rx: number;
  ry: number;
  rz: number;
  rqx: number;
  rqy: number;
  rqz: number;
  rqw: number;
  inVR: boolean;
  hasLeftHand: boolean;
  hasRightHand: boolean;
  leftWeaponId?: WeaponId | null;
  rightWeaponId?: WeaponId | null;
  leftAtts?: number;
  rightAtts?: number;
  leftHeld?: HeldItemSnap | null;
  rightHeld?: HeldItemSnap | null;
  belt?: Array<BeltItemSnap | null>;
  holsters?: Array<WeaponId | null>;
  holsterAtts?: number[];
}

export interface RemotePlayerRecord {
  id: string;
  name: string;
  colorIndex: number;
  color: number;
  colorHex: string;
  isHost: boolean;
  inVR: boolean;
  joinedAt: number;
  pose?: PlayerPose;
}

export interface SharedMagSnap {
  ammo: number;
  maxAmmo: MagCapacity;
  ammoType: AmmoTypeId;
  rounds?: MagRoundStackEntry[];
}

export interface SharedGunSnap {
  weaponId: WeaponId;
  hasLaser: boolean;
  hasReflex: boolean;
  hasExtendedBarrel: boolean;
  hasFlashlight: boolean;
  hasBayonet: boolean;
  hasQuickMag: boolean;
  loadedMag?: SharedMagSnap | null;
  internalAmmo?: number;
  internalAmmoType?: AmmoTypeId;
}

export interface SharedPedestalSnap {
  hasTurret: boolean;
  gun: SharedGunSnap | null;
  yaw: number;
  pitch: number;
  targetId: number | null;
}

export type HeldBoxSnap =
  | {
      kind: 'ammo';
      id: AmmoTypeId;
      amount: number;
      originSlot: number | null;
      large?: boolean;
      isMachine?: boolean;
    }
  | {
      kind: 'throwable';
      id: ThrowableId;
      amount: number;
      originSlot: number | null;
      originArtillery?: boolean;
      large?: boolean;
      isMachine?: boolean;
    };

export interface HeldAttSnap {
  id: AttachmentId;
  originSlot: number | null;
  originRemoverPad?: number;
  fromScrap?: boolean;
}

export type SlotCmdSfx =
  | 'holster'
  | 'magIn'
  | 'magOut'
  | 'machineDispense'
  | 'scrapCrush'
  | 'error';

export type SlotCmdPayload =
  | {
      kind: 'sideShelf';
      idx: number;
      topGrab: boolean;
      heldBox?: HeldBoxSnap;
      heldAtt?: HeldAttSnap;
      heldThrow?: ThrowableId;
      heldMag?: SharedMagSnap;
      emptyHand: boolean;
      freeBeltSlot: BeltMagSlot | null;
      otherHandEmpty: boolean;
    }
  | {
      kind: 'artillerySlot';
      topGrab: boolean;
      heldBox?: HeldBoxSnap;
      heldThrow?: ThrowableId;
      emptyHand: boolean;
    }
  | {
      kind: 'rack';
      slot: RackSlot;
      heldGun?: SharedGunSnap;
      emptyHand: boolean;
    }
  | {
      kind: 'pedestal';
      id: PedestalId;
      heldDep?: DeployableId;
      heldGun?: SharedGunSnap;
      emptyHand: boolean;
    }
  | {
      kind: 'turretMagWell';
      pid: PedestalId;
      heldMag?: SharedMagSnap;
    }
  | {
      kind: 'quickAmmoSwap';
      shelfIdx: number;
      gunMag: SharedMagSnap | null;
    }
  | {
      kind: 'removerGun';
      heldGun?: SharedGunSnap;
      emptyHand: boolean;
    }
  | {
      kind: 'removerPad';
      padIdx: number;
      heldAtt?: HeldAttSnap;
      emptyHand: boolean;
    }
  | {
      kind: 'scrap';
      heldAtt?: HeldAttSnap;
      heldGun?: SharedGunSnap;
      heldMag?: SharedMagSnap;
      emptyHand: boolean;
    }
  | {
      kind: 'returnBox';
      heldBox: HeldBoxSnap;
    }
  | {
      kind: 'returnAtt';
      heldAtt: HeldAttSnap;
    }
  | {
      kind: 'crushScrap';
      freeBeltSlot: BeltMagSlot | null;
      otherHandEmpty: boolean;
      clientGunCount: number;
    };

export interface SlotCmdAck {
  to: string;
  cmdId: number;
  hand: HandSide;
  ok: boolean;
  sfx?: SlotCmdSfx;
  shake?: boolean;
  clearHand?: boolean;
  setHeldBoxAmount?: number;
  giveGun?: SharedGunSnap;
  giveMag?: SharedMagSnap;
  giveBox?: HeldBoxSnap;
  giveAtt?: HeldAttSnap;
  giveDep?: DeployableId;
  giveThrow?: ThrowableId;
  tuckMag?: { dest: BeltMagSlot | 'otherHand'; mag: SharedMagSnap };
  hasApplyGunMag?: boolean;
  applyGunMag?: SharedMagSnap | null;
  refreshShop?: boolean;
  ts: number;
}

export interface NetThrowableSnap {
  id: number;
  t: ThrowableId;
  st: 'flying' | 'active';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  tm: number;
  mtm: number;
}

export interface NetZombieSnap {
  id: number;
  t: ZombieTypeId;
  sv?: ZombieSizeVariant;
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  ry?: number;
  sd: ZombieSide;
  hp: number;
  mhp: number;
  st: 'walking' | 'attacking' | 'dying';
  sh: number;
  fr: number;
  tx2: number;
  fl: number;
  hfl: number;
  hj: number;
  hf: number;
  hm: number;
  hs: number;
  od: number;
  dg: number;
}

export interface NetWorldSnapshot {
  ts: number;
  phase: GamePhase;
  difficulty: DifficultyId;
  playerCount: 1 | 2 | 3 | 4;
  wave: number;
  cash: number;
  kills: number;
  headshots: number;
  cartHp: number;
  maxCartHp: number;
  waveTotalZombies: number;
  waveSpawnedZombies: number;
  driveTimer: number;
  driveSpeed: number;
  overdriveActiveDrive: boolean;
  stationDeparting: boolean;
  autoDepartTimer: number;
  truckSide: Exclude<ZombieSide, 'front'>;
  truckDispatched: boolean;
  activeTraderType: TraderType | null;
  inSafeZone: boolean;
  inCityBoulevard: boolean;
  inCityShelter: boolean;
  safeZoneTradersOpen: boolean;
  upgrades: UpgradeLevels;
  stops: StopPair[];
  traderSchedule: Array<{ wave: number; type: TraderType }>;
  shopOffers: ShopOffer[];
  soldOffers: boolean[];
  safeZoneOffersLeft: ShopOffer[];
  safeZoneSoldLeft: boolean[];
  safeZoneOffersRight: ShopOffer[];
  safeZoneSoldRight: boolean[];
  stationStalls: boolean[][];
  sideShelfSlots: Array<SideShelfItem | null> | Record<string, SideShelfItem | null>;
  shelfMags: Array<SharedMagSnap | null> | Record<string, SharedMagSnap | null>;
  rackGuns: Record<RackSlot, SharedGunSnap | null>;
  pedestals: Record<PedestalId, SharedPedestalSnap>;
  removerGun: SharedGunSnap | null;
  removerAttachments: Array<AttachmentId | null> | Record<string, AttachmentId | null>;
  scrapGun: SharedGunSnap | null;
  scrapMag: SharedMagSnap | null;
  scrapAttachment: AttachmentId | null;
  debugJumpSeq?: number;
  activeThrowables: NetThrowableSnap[];
  hasTeslaCart: boolean;
  teslaEnabled: boolean;
  teslaOnCooldown: boolean;
  hasArtilleryCart: boolean;
  artilleryEnabled: boolean;
  artilleryBox: { id: ThrowableId; amount: number; isMachine?: boolean } | null;
  hasSpotlightCart: boolean;
  hasRailMap: boolean;
  hasOverdrive: boolean;
  hasAttachmentRemover: boolean;
  spotlightYaw: number;
  cartArmor: Record<CartDefenseSide, ArmorPlateState>;
  cartSpikes: Record<CartDefenseSide, SpikesState>;
  zombies: NetZombieSnap[];
}

export type NetClientEvent =
  | {
      type: 'dmg';
      from: string;
      zid: number;
      dmg: number;
      hs: boolean;
      popHelmet?: boolean;
      ammo?: AmmoTypeId;
      ts: number;
    }
  | {
      type: 'buy';
      from: string;
      list: 'truck' | 'safeLeft' | 'safeRight';
      idx: number;
      spent: number;
      offer: ShopOffer;
      sold: boolean;
      ts: number;
    }
  | {
      type: 'buyStation';
      from: string;
      stallIdx: number;
      itemIdx: number;
      spent: number;
      ts: number;
    }
  | {
      type: 'scrapCash';
      from: string;
      amount: number;
      ts: number;
    }
  | {
      type: 'slotCmd';
      from: string;
      cmdId: number;
      hand: HandSide;
      payload: SlotCmdPayload;
      ts: number;
    }
  | {
      type: 'shelfAmmoDelta';
      from: string;
      idx: number;
      ammoType: AmmoTypeId;
      delta: number;
      ts: number;
    }
  | {
      type: 'debugJump';
      from: string;
      ts: number;
    }
  | {
      type: 'throw';
      from: string;
      throwType: ThrowableId;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      ts: number;
    }
  | {
      type: 'depart';
      from: string;
      ts: number;
    }
  | {
      type: 'overdrive';
      from: string;
      ts: number;
    }
  | {
      type: 'restart';
      from: string;
      ts: number;
    };

export type NetSfxId =
  | 'overdrive'
  | 'blastDoor'
  | 'truckDepart'
  | 'railStart'
  | 'cartDamage'
  | 'barbedHit'
  | 'zombiePop'
  | 'tesla'
  | 'artillery'
  | 'medicHeal'
  | 'gravediggerDig'
  | 'enemyShot'
  | 'explosion'
  | 'shock'
  | 'freeze'
  | 'toxic'
  | 'hazmat'
  | 'flareIgnite'
  | 'grenadeThrow';

export interface NetFxEvent {
  from: string;
  kind?: 'tracer' | 'blast' | 'bolt' | 'puffs' | 'dirt' | 'sfx';
  sx: number;
  sy: number;
  sz: number;
  ex: number;
  ey: number;
  ez: number;
  color: number;
  radius?: number;
  duration?: number;
  opacity?: number;
  count?: number;
  sfx?: NetSfxId;
  flag?: boolean;
  wid?: WeaponId;
  ts: number;
}

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_STALE_MS = 120_000;

function makeRoomCode(): string {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return out;
}

function makePlayerId(): string {
  const key = 'night_train_mp_uid';
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const id = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    window.sessionStorage.setItem(key, id);
    return id;
  } catch {
    return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function serializeGunSnap(gun: GunData, state: GameState): SharedGunSnap {
  const mag =
    gun.loadedMagId !== null
      ? state.magazines.find((m) => m.id === gun.loadedMagId)
      : undefined;
  return {
    weaponId: gun.weaponId,
    hasLaser: Boolean(gun.hasLaser),
    hasReflex: Boolean(gun.hasReflex),
    hasExtendedBarrel: Boolean(gun.hasExtendedBarrel),
    hasFlashlight: Boolean(gun.hasFlashlight),
    hasBayonet: Boolean(gun.hasBayonet),
    hasQuickMag: Boolean(gun.hasQuickMag),
    loadedMag: mag
      ? (() => {
          const stack = getMagRounds(mag).map((r) => ({ t: r.t, n: r.n }));
          return {
            ammo: mag.ammo,
            maxAmmo: mag.maxAmmo,
            ammoType: mag.ammoType,
            ...(stack.length > 0 ? { rounds: stack } : {}),
          };
        })()
      : null,
    ...(gun.internalAmmo !== undefined ? { internalAmmo: gun.internalAmmo } : {}),
    ...(gun.internalAmmoType !== undefined
      ? { internalAmmoType: gun.internalAmmoType }
      : {}),
  };
}

export function serializeMagSnap(mag: MagazineData): SharedMagSnap {
  const stack = getMagRounds(mag).map((r) => ({ t: r.t, n: r.n }));
  return {
    ammo: mag.ammo,
    maxAmmo: mag.maxAmmo,
    ammoType: mag.ammoType,
    ...(stack.length > 0 ? { rounds: stack } : {}),
  };
}

function stripUndefined<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((v) => (v === undefined ? null : stripUndefined(v))) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = stripUndefined(v);
    }
  }
  return out as T;
}

export function serializeSnapshot(
  state: GameState,
  debugJumpSeq?: number,
): NetWorldSnapshot {
  const zombies: NetZombieSnap[] = state.zombies.map((z) => ({
    id: z.id,
    t: z.type,
    ...(z.sizeVariant ? { sv: z.sizeVariant } : {}),
    x: round2(z.x),
    y: round2(z.y),
    z: round2(z.z),
    tx: round2(z.targetX),
    tz: round2(z.targetZ),
    ...(z.yaw !== undefined ? { ry: round2(z.yaw) } : {}),
    sd: z.side,
    hp: Math.round(z.hp * 10) / 10,
    mhp: Math.round(z.maxHp * 10) / 10,
    st: z.state,
    sh: round2(z.shockTimer),
    fr: round2(z.freezeTimer),
    tx2: round2(z.toxicTimer),
    fl: round2(z.hitFlashTimer),
    hfl: round2(z.headHitFlashTimer),
    hj: round2(z.healJumpTimer ?? 0),
    hf: round2(z.healFlashTimer ?? 0),
    hm: z.helmetHp ?? 0,
    hs: z.hasShield ? 1 : 0,
    od: z.onDeck ? 1 : 0,
    dg: z.digCount ?? 0,
  }));

  const rackGuns: Record<RackSlot, SharedGunSnap | null> = {
    'rack-0': null,
    'rack-1': null,
    'rack-2': null,
    'rack-3': null,
  };
  for (const slot of RACK_SLOTS) {
    const g = state.guns.find((item) => item.location === slot);
    if (g) rackGuns[slot] = serializeGunSnap(g, state);
  }

  const shelfMags: Array<SharedMagSnap | null> = Array.from(
    { length: SIDE_SHELF_SLOT_COUNT },
    () => null,
  );
  for (let i = 0; i < SIDE_SHELF_SLOT_COUNT; i++) {
    const loc = getMagLocForShelfSlot(i);
    const m = state.magazines.find((item) => item.location === loc);
    if (m) {
      shelfMags[i] = serializeMagSnap(m);
    }
  }

  const pedestals: Record<PedestalId, SharedPedestalSnap> = {
    front: { hasTurret: false, gun: null, yaw: 0, pitch: 0, targetId: null },
    left: { hasTurret: false, gun: null, yaw: 0, pitch: 0, targetId: null },
    right: { hasTurret: false, gun: null, yaw: 0, pitch: 0, targetId: null },
  };
  for (const pid of ['front', 'left', 'right'] as const) {
    const ped = state.pedestals[pid];
    const tGun =
      ped.hasTurret && ped.turretGunId !== null
        ? state.guns.find((g) => g.id === ped.turretGunId)
        : undefined;
    pedestals[pid] = {
      hasTurret: Boolean(ped.hasTurret),
      gun: tGun ? serializeGunSnap(tGun, state) : null,
      yaw: round3(ped.turretYaw),
      pitch: round3(ped.turretPitch),
      targetId: ped.turretTargetZombieId ?? null,
    };
  }

  const removerGunData = state.guns.find((g) => g.location === 'remover');
  const removerAttachments: Array<AttachmentId | null> = Array.from(
    { length: REMOVER_PAD_COUNT },
    (_, i) => state.removerAttachments[i] ?? null,
  );
  const scrapGunData = state.guns.find((g) => g.location === 'scrap');
  const scrapMagData = state.magazines.find((m) => m.location === 'scrap');

  const activeThrowables: NetThrowableSnap[] = state.activeThrowables.map((t) => ({
    id: t.id,
    t: t.type,
    st: t.stage,
    x: round2(t.x),
    y: round2(t.y),
    z: round2(t.z),
    vx: round2(t.vx),
    vy: round2(t.vy),
    vz: round2(t.vz),
    tm: round2(t.timer),
    mtm: round2(t.maxTimer),
  }));

  return {
    ts: Date.now(),
    phase: state.phase,
    difficulty: state.difficulty,
    playerCount: state.playerCount,
    wave: state.wave,
    cash: state.cash,
    kills: state.kills,
    headshots: state.headshots,
    cartHp: Math.round(state.cartHp * 10) / 10,
    maxCartHp: state.maxCartHp,
    waveTotalZombies: state.waveTotalZombies,
    waveSpawnedZombies: state.waveSpawnedZombies,
    driveTimer: round2(state.driveTimer),
    driveSpeed: round2(state.driveSpeed),
    overdriveActiveDrive: state.overdriveActiveDrive,
    stationDeparting: state.stationDeparting,
    autoDepartTimer: round2(state.autoDepartTimer),
    truckSide: state.truckSide,
    truckDispatched: state.truckDispatched,
    activeTraderType: state.activeTraderType,
    inSafeZone: state.inSafeZone,
    inCityBoulevard: state.inCityBoulevard,
    inCityShelter: state.inCityShelter,
    safeZoneTradersOpen: state.safeZoneTradersOpen,
    upgrades: { ...state.upgrades },
    stops: state.stops.map((s) => ({ left: s.left, right: s.right })),
    traderSchedule: state.traderSchedule.map((e) => ({ wave: e.wave, type: e.type })),
    shopOffers: state.shopOffers,
    soldOffers: state.soldOffers,
    safeZoneOffersLeft: state.safeZoneOffersLeft,
    safeZoneSoldLeft: state.safeZoneSoldLeft,
    safeZoneOffersRight: state.safeZoneOffersRight,
    safeZoneSoldRight: state.safeZoneSoldRight,
    stationStalls: state.stationStalls,
    sideShelfSlots: state.sideShelfSlots.map((s) => (s ? { ...s } : null)),
    shelfMags,
    rackGuns,
    pedestals,
    removerGun: removerGunData ? serializeGunSnap(removerGunData, state) : null,
    removerAttachments,
    scrapGun: scrapGunData ? serializeGunSnap(scrapGunData, state) : null,
    scrapMag: scrapMagData ? serializeMagSnap(scrapMagData) : null,
    scrapAttachment: state.scrapAttachment ?? null,
    ...(debugJumpSeq ? { debugJumpSeq } : {}),
    activeThrowables,
    hasTeslaCart: state.hasTeslaCart,
    teslaEnabled: state.teslaEnabled,
    teslaOnCooldown: state.teslaOnCooldown,
    hasArtilleryCart: state.hasArtilleryCart,
    artilleryEnabled: state.artilleryEnabled,
    artilleryBox: state.artilleryBox ? { ...state.artilleryBox } : null,
    hasSpotlightCart: state.hasSpotlightCart,
    hasRailMap: state.hasRailMap,
    hasOverdrive: state.hasOverdrive,
    hasAttachmentRemover: state.hasAttachmentRemover,
    spotlightYaw: round2(state.spotlightYaw),
    cartArmor: {
      left: { ...state.cartArmor.left },
      right: { ...state.cartArmor.right },
      front: { ...state.cartArmor.front },
    },
    cartSpikes: {
      left: { ...state.cartSpikes.left },
      right: { ...state.cartSpikes.right },
      front: { ...state.cartSpikes.front },
    },
    zombies,
  };
}

export interface NetManager {
  readonly role: MpRole;
  readonly roomCode: string | null;
  readonly status: MpStatus;
  readonly error: string | null;
  readonly playerId: string;
  readonly playerName: string;
  readonly players: Map<string, RemotePlayerRecord>;
  readonly connectedCount: number;
  hostRoom: (difficulty: DifficultyId, name?: string) => Promise<string | null>;
  joinRoom: (code: string, name?: string) => Promise<boolean>;
  leaveRoom: () => Promise<void>;
  publishPose: (pose: PlayerPose) => void;
  publishSnapshot: (
    state: GameState,
    force?: boolean,
    debugJumpSeq?: number,
  ) => void;
  sendEvent: (event: NetClientEvent) => void;
  sendAck: (ack: Omit<SlotCmdAck, 'ts'>) => void;
  sendFx: (fx: Omit<NetFxEvent, 'from' | 'ts'>) => void;
  consumeSnapshot: () => NetWorldSnapshot | null;
  consumeEvents: () => NetClientEvent[];
  consumeAcks: () => SlotCmdAck[];
  consumeFx: () => NetFxEvent[];
  getPlayerListForHud: () => Array<{
    id: string;
    name: string;
    colorHex: string;
    isHost: boolean;
    inVR: boolean;
  }>;
  getRoomsForHud: () => Array<{
    code: string;
    hostName: string;
    playerCount: number;
    maxPlayers: number;
    phase: GamePhase;
    wave: number;
    difficulty: DifficultyId;
  }>;
  setOnStatusChange: (cb: () => void) => void;
  dispose: () => void;
}

export function createNetManager(): NetManager {
  let app: FirebaseApp | null = null;
  let db: Database | null = null;

  const ensureDb = (): Database => {
    if (!db) {
      app = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
      db = getDatabase(app);
    }
    return db;
  };

  let role: MpRole = 'solo';
  let roomCode: string | null = null;
  let hostId: string | null = null;
  let status: MpStatus = 'idle';
  let error: string | null = null;
  const playerId = makePlayerId();
  let playerName = 'Survivor';
  let myColorIndex = 0;

  const players = new Map<string, RemotePlayerRecord>();
  let availableRooms: RoomListEntry[] = [];
  const unsubs: Unsubscribe[] = [];
  let roomListUnsub: Unsubscribe | null = null;
  let onStatusChange: (() => void) | null = null;

  let pendingSnapshot: NetWorldSnapshot | null = null;
  const pendingEvents: NetClientEvent[] = [];
  const pendingAcks: SlotCmdAck[] = [];
  const pendingFx: NetFxEvent[] = [];

  let lastPoseSentMs = 0;
  let lastSnapSentMs = 0;
  let lastRoomListSentMs = 0;
  let lastFxSentMs = 0;
  let joinTimeMs = 0;

  const notify = () => {
    onStatusChange?.();
  };

  // Start browsing active hosted games immediately so friends can click Join with no code typing
  const startRoomBrowser = () => {
    try {
      const database = ensureDb();
      const listRef = ref(database, 'roomList');
      roomListUnsub = onValue(
        listRef,
        (snap: DataSnapshot) => {
          const val = snap.val() as Record<string, RoomListEntry> | null;
          const now = Date.now();
          const out: RoomListEntry[] = [];
          if (val) {
            for (const entry of Object.values(val)) {
              if (!entry || !entry.code) continue;
              if (now - (entry.updatedAt ?? 0) > ROOM_STALE_MS) continue;
              out.push({
                code: entry.code,
                hostName: typeof entry.hostName === 'string' ? entry.hostName.slice(0, 14) : 'Host',
                playerCount: Math.max(1, Math.min(4, entry.playerCount || 1)),
                maxPlayers: entry.maxPlayers || 4,
                phase: entry.phase || 'title',
                wave: entry.wave || 1,
                difficulty: entry.difficulty || 'normal',
                updatedAt: entry.updatedAt || now,
              });
            }
          }
          out.sort((a, b) => b.updatedAt - a.updatedAt);
          availableRooms = out;
          notify();
        },
        () => {
          // silently ignore offline/permission errors in browser preview
        },
      );
    } catch {
      // ignore if offline
    }
  };
  startRoomBrowser();

  const cleanupListeners = () => {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        // ignore unsubscribe errors
      }
    }
    unsubs.length = 0;
  };

  const publishRoomListing = (
    database: Database,
    code: string,
    state?: GameState,
    force = false,
  ) => {
    const now = Date.now();
    if (!force && now - lastRoomListSentMs < 5000) return;
    lastRoomListSentMs = now;
    const listItemRef = ref(database, `roomList/${code}`);
    const payload: RoomListEntry = {
      code,
      hostName: playerName,
      playerCount: Math.max(1, Math.min(4, players.size || 1)),
      maxPlayers: 4,
      phase: state?.phase ?? 'title',
      wave: state?.wave ?? 1,
      difficulty: state?.difficulty ?? 'normal',
      updatedAt: now,
    };
    void set(listItemRef, payload).catch(() => {});
  };

  const attachCommonListeners = (database: Database, code: string) => {
    const playersRef = ref(database, `rooms/${code}/players`);
    unsubs.push(
      onValue(playersRef, (snap: DataSnapshot) => {
        const val = snap.val() as Record<string, any> | null;
        const nextIds = new Set<string>();
        if (val) {
          for (const [uid, entry] of Object.entries(val)) {
            if (!entry || typeof entry !== 'object') continue;
            nextIds.add(uid);
            const cIdx = Number.isInteger(entry.colorIndex)
              ? Math.max(0, Math.min(PLAYER_COLORS.length - 1, entry.colorIndex))
              : 0;
            players.set(uid, {
              id: uid,
              name: typeof entry.name === 'string' ? entry.name.slice(0, 14) : 'Survivor',
              colorIndex: cIdx,
              color: PLAYER_COLORS[cIdx],
              colorHex: PLAYER_COLOR_HEX[cIdx],
              isHost: uid === hostId,
              inVR: Boolean(entry.pose?.inVR),
              joinedAt: typeof entry.joinedAt === 'number' ? entry.joinedAt : 0,
              pose: entry.pose as PlayerPose | undefined,
            });
          }
        }
        for (const uid of Array.from(players.keys())) {
          if (!nextIds.has(uid)) {
            players.delete(uid);
          }
        }
        if (role === 'host' && db && roomCode) {
          publishRoomListing(db, roomCode, undefined, true);
        }
        notify();
      }),
    );

    const fxRef = ref(database, `rooms/${code}/fx`);
    unsubs.push(
      onChildAdded(fxRef, (snap: DataSnapshot) => {
        const val = snap.val() as NetFxEvent | null;
        if (!val || typeof val !== 'object') return;
        if (val.from === playerId) return;
        if (typeof val.ts === 'number' && val.ts < joinTimeMs - 1500) return;
        pendingFx.push(val);
        if (pendingFx.length > 24) {
          pendingFx.shift();
        }
      }),
    );
  };

  const leaveRoom = async () => {
    const oldCode = roomCode;
    const oldRole = role;
    cleanupListeners();
    roomCode = null;
    hostId = null;
    role = 'solo';
    status = 'idle';
    error = null;
    players.clear();
    pendingSnapshot = null;
    pendingEvents.length = 0;
    pendingAcks.length = 0;
    pendingFx.length = 0;
    notify();

    if (oldCode && db) {
      try {
        await remove(ref(db, `rooms/${oldCode}/players/${playerId}`));
        if (oldRole === 'host') {
          await remove(ref(db, `roomList/${oldCode}`));
        }
      } catch {
        // best effort cleanup
      }
    }
  };

  const registerSelf = async (
    database: Database,
    code: string,
    colorIndex: number,
  ) => {
    const myRef = ref(database, `rooms/${code}/players/${playerId}`);
    await set(myRef, {
      id: playerId,
      name: playerName,
      colorIndex,
      joinedAt: Date.now(),
    });
    try {
      onDisconnect(myRef).remove();
    } catch {
      // ignore if offline/unsupported
    }
  };

  const hostRoom = async (
    difficulty: DifficultyId,
    name?: string,
  ): Promise<string | null> => {
    await leaveRoom();
    if (name && name.trim()) playerName = name.trim().slice(0, 14);
    status = 'connecting';
    error = null;
    notify();

    try {
      const database = ensureDb();
      let code = makeRoomCode();
      for (let attempt = 0; attempt < 5; attempt++) {
        const existing = await get(ref(database, `rooms/${code}/meta`));
        if (!existing.exists()) break;
        code = makeRoomCode();
      }

      roomCode = code;
      hostId = playerId;
      role = 'host';
      myColorIndex = 0;
      joinTimeMs = Date.now();

      await set(ref(database, `rooms/${code}/meta`), {
        hostId: playerId,
        difficulty,
        createdAt: joinTimeMs,
      });
      await registerSelf(database, code, myColorIndex);
      try {
        onDisconnect(ref(database, `roomList/${code}`)).remove();
      } catch {
        // ignore
      }
      publishRoomListing(database, code, undefined, true);

      attachCommonListeners(database, code);

      const eventsRef = ref(database, `rooms/${code}/events`);
      unsubs.push(
        onChildAdded(eventsRef, (snap: DataSnapshot) => {
          const val = snap.val() as NetClientEvent | null;
          if (!val || typeof val !== 'object') return;
          if (val.from !== playerId) {
            pendingEvents.push(val);
          }
          // Clean up consumed event promptly so RTDB stays tiny
          void remove(snap.ref).catch(() => {});
        }),
      );

      status = 'connected';
      notify();
      return code;
    } catch (err) {
      role = 'solo';
      roomCode = null;
      hostId = null;
      status = 'error';
      error =
        err instanceof Error
          ? `Could not create room: ${err.message}`
          : 'Could not create room. Check Realtime Database rules.';
      notify();
      return null;
    }
  };

  const joinRoom = async (rawCode: string, name?: string): Promise<boolean> => {
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (code.length !== 4) {
      status = 'error';
      error = 'Invalid room code.';
      notify();
      return false;
    }
    await leaveRoom();
    if (name && name.trim()) playerName = name.trim().slice(0, 14);
    status = 'connecting';
    error = null;
    notify();

    try {
      const database = ensureDb();
      const metaSnap = await get(ref(database, `rooms/${code}/meta`));
      if (!metaSnap.exists()) {
        status = 'error';
        error = `Room "${code}" no longer exists.`;
        notify();
        return false;
      }
      const meta = metaSnap.val() as { hostId?: string } | null;
      const existingPlayersSnap = await get(ref(database, `rooms/${code}/players`));
      const existingPlayers = (existingPlayersSnap.val() ?? {}) as Record<string, any>;
      const usedColors = new Set<number>();
      for (const p of Object.values(existingPlayers)) {
        if (p && Number.isInteger(p.colorIndex)) usedColors.add(p.colorIndex);
      }
      if (Object.keys(existingPlayers).length >= 4 && !existingPlayers[playerId]) {
        status = 'error';
        error = `Room "${code}" is full (4/4).`;
        notify();
        return false;
      }
      myColorIndex = 1;
      for (let i = 0; i < PLAYER_COLORS.length; i++) {
        if (!usedColors.has(i)) {
          myColorIndex = i;
          break;
        }
      }

      roomCode = code;
      hostId = meta?.hostId ?? null;
      role = 'client';
      joinTimeMs = Date.now();

      await registerSelf(database, code, myColorIndex);
      attachCommonListeners(database, code);

      const stateRef = ref(database, `rooms/${code}/state`);
      unsubs.push(
        onValue(stateRef, (snap: DataSnapshot) => {
          const val = snap.val() as NetWorldSnapshot | null;
          if (val && typeof val === 'object') {
            pendingSnapshot = val;
          }
        }),
      );

      const acksRef = ref(database, `rooms/${code}/acks/${playerId}`);
      unsubs.push(
        onChildAdded(acksRef, (snap: DataSnapshot) => {
          const val = snap.val() as SlotCmdAck | null;
          if (val && typeof val === 'object' && val.to === playerId) {
            pendingAcks.push(val);
          }
          void remove(snap.ref).catch(() => {});
        }),
      );

      status = 'connected';
      notify();
      return true;
    } catch (err) {
      role = 'solo';
      roomCode = null;
      hostId = null;
      status = 'error';
      error =
        err instanceof Error
          ? `Could not join room: ${err.message}`
          : 'Could not join room.';
      notify();
      return false;
    }
  };

  const publishPose = (pose: PlayerPose) => {
    if (role === 'solo' || !roomCode || !db || status !== 'connected') return;
    const now = performance.now();
    if (now - lastPoseSentMs < 55) return; // ~18 Hz
    lastPoseSentMs = now;
    const compact: PlayerPose = {
      hx: round3(pose.hx),
      hy: round3(pose.hy),
      hz: round3(pose.hz),
      hqx: round3(pose.hqx),
      hqy: round3(pose.hqy),
      hqz: round3(pose.hqz),
      hqw: round3(pose.hqw),
      lx: round3(pose.lx),
      ly: round3(pose.ly),
      lz: round3(pose.lz),
      lqx: round3(pose.lqx),
      lqy: round3(pose.lqy),
      lqz: round3(pose.lqz),
      lqw: round3(pose.lqw),
      rx: round3(pose.rx),
      ry: round3(pose.ry),
      rz: round3(pose.rz),
      rqx: round3(pose.rqx),
      rqy: round3(pose.rqy),
      rqz: round3(pose.rqz),
      rqw: round3(pose.rqw),
      inVR: pose.inVR,
      hasLeftHand: pose.hasLeftHand,
      hasRightHand: pose.hasRightHand,
      leftWeaponId: pose.leftWeaponId ?? null,
      rightWeaponId: pose.rightWeaponId ?? null,
      ...(pose.leftAtts ? { leftAtts: pose.leftAtts } : {}),
      ...(pose.rightAtts ? { rightAtts: pose.rightAtts } : {}),
      leftHeld: pose.leftHeld ?? null,
      rightHeld: pose.rightHeld ?? null,
      belt: pose.belt ?? [null, null, null],
      holsters: pose.holsters ?? [null, null],
      ...(pose.holsterAtts ? { holsterAtts: pose.holsterAtts } : {}),
    };
    void update(ref(db, `rooms/${roomCode}/players/${playerId}`), {
      pose: compact,
    }).catch(() => {});
  };

  const publishSnapshot = (
    state: GameState,
    force = false,
    debugJumpSeq?: number,
  ) => {
    if (role !== 'host' || !roomCode || !db || status !== 'connected') return;
    const now = performance.now();
    if (!force && now - lastSnapSentMs < 95) return; // ~10.5 Hz
    lastSnapSentMs = now;
    const snap = serializeSnapshot(state, debugJumpSeq);
    void set(ref(db, `rooms/${roomCode}/state`), snap).catch(() => {});
    publishRoomListing(db, roomCode, state, force);
  };

  const sendEvent = (event: NetClientEvent) => {
    if (role !== 'client' || !roomCode || !db || status !== 'connected') return;
    void push(ref(db, `rooms/${roomCode}/events`), stripUndefined(event)).catch(() => {});
  };

  const sendAck = (ack: Omit<SlotCmdAck, 'ts'>) => {
    if (role !== 'host' || !roomCode || !db || status !== 'connected') return;
    const payload: SlotCmdAck = stripUndefined({ ...ack, ts: Date.now() });
    const ackRef = ref(db, `rooms/${roomCode}/acks/${ack.to}`);
    const created = push(ackRef);
    void set(created, payload)
      .then(() => {
        window.setTimeout(() => {
          void remove(created).catch(() => {});
        }, 4000);
      })
      .catch(() => {});
  };

  const lastSfxSentAt = new Map<string, number>();

  const sendFx = (fx: Omit<NetFxEvent, 'from' | 'ts'>) => {
    if (role === 'solo' || !roomCode || !db || status !== 'connected') return;
    const now = performance.now();
    const kind = fx.kind ?? 'tracer';
    if (kind === 'tracer') {
      if (now - lastFxSentMs < 75) return; // avoid flooding RTDB on minigun/chainsaw
      lastFxSentMs = now;
    } else if (fx.sfx) {
      // Per-SFX soft cooldown so rapid multi-kills/hits don't flood RTDB, while keeping blasts instant
      const prev = lastSfxSentAt.get(fx.sfx) ?? -1000;
      const minGap =
        fx.sfx === 'zombiePop' || fx.sfx === 'barbedHit' || fx.sfx === 'cartDamage'
          ? 85
          : fx.sfx === 'toxic' || fx.sfx === 'shock' || fx.sfx === 'freeze'
            ? 60
            : 25;
      if (kind === 'sfx' && now - prev < minGap) return;
      lastSfxSentAt.set(fx.sfx, now);
    }
    const payload: NetFxEvent = {
      ...fx,
      sx: round2(fx.sx),
      sy: round2(fx.sy),
      sz: round2(fx.sz),
      ex: round2(fx.ex),
      ey: round2(fx.ey),
      ez: round2(fx.ez),
      from: playerId,
      ts: Date.now(),
    };
    const fxRef = ref(db, `rooms/${roomCode}/fx`);
    const created = push(fxRef);
    void set(created, payload)
      .then(() => {
        window.setTimeout(() => {
          void remove(created).catch(() => {});
        }, 1200);
      })
      .catch(() => {});
  };

  return {
    get role() {
      return role;
    },
    get roomCode() {
      return roomCode;
    },
    get status() {
      return status;
    },
    get error() {
      return error;
    },
    playerId,
    get playerName() {
      return playerName;
    },
    players,
    get connectedCount() {
      return Math.max(1, Math.min(4, players.size));
    },
    hostRoom,
    joinRoom,
    leaveRoom,
    publishPose,
    publishSnapshot,
    sendEvent,
    sendAck,
    sendFx,
    consumeSnapshot() {
      const s = pendingSnapshot;
      pendingSnapshot = null;
      return s;
    },
    consumeEvents() {
      if (pendingEvents.length === 0) return [];
      const out = pendingEvents.slice();
      pendingEvents.length = 0;
      return out;
    },
    consumeAcks() {
      if (pendingAcks.length === 0) return [];
      const out = pendingAcks.slice();
      pendingAcks.length = 0;
      return out;
    },
    consumeFx() {
      if (pendingFx.length === 0) return [];
      const out = pendingFx.slice();
      pendingFx.length = 0;
      return out;
    },
    getPlayerListForHud() {
      const arr = Array.from(players.values()).sort((a, b) => a.joinedAt - b.joinedAt);
      return arr.map((p) => ({
        id: p.id,
        name: p.name,
        colorHex: p.colorHex,
        isHost: p.isHost,
        inVR: p.inVR,
      }));
    },
    getRoomsForHud() {
      return availableRooms.map((r) => ({
        code: r.code,
        hostName: r.hostName,
        playerCount: r.playerCount,
        maxPlayers: r.maxPlayers,
        phase: r.phase,
        wave: r.wave,
        difficulty: r.difficulty,
      }));
    },
    setOnStatusChange(cb: () => void) {
      onStatusChange = cb;
    },
    dispose() {
      cleanupListeners();
      if (roomListUnsub) {
        try {
          roomListUnsub();
        } catch {
          // ignore
        }
        roomListUnsub = null;
      }
      if (roomCode && db) {
        void remove(ref(db, `rooms/${roomCode}/players/${playerId}`)).catch(() => {});
        if (role === 'host') {
          void remove(ref(db, `roomList/${roomCode}`)).catch(() => {});
        }
      }
      players.clear();
    },
  };
}
