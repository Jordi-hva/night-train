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
import type { DifficultyId, ThrowableId, TraderType, ZombieSizeVariant, ZombieTypeId } from './config';
import type {
  AmmoTypeId,
  ArmorPlateState,
  CartDefenseSide,
  GamePhase,
  GameState,
  ShopOffer,
  SpikesState,
  UpgradeLevels,
  ZombieSide,
} from './state';
import type { StopPair } from './config';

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

export interface NetZombieSnap {
  id: number;
  t: ZombieTypeId;
  sv?: ZombieSizeVariant;
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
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
  hasTeslaCart: boolean;
  teslaEnabled: boolean;
  teslaOnCooldown: boolean;
  hasArtilleryCart: boolean;
  artilleryEnabled: boolean;
  artilleryBox: { id: ThrowableId; amount: number; isMachine?: boolean } | null;
  hasSpotlightCart: boolean;
  hasRailMap: boolean;
  hasOverdrive: boolean;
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
    }
  | {
      type: 'blast';
      from: string;
      x: number;
      y: number;
      z: number;
      radius: number;
      dmg: number;
      kind: ThrowableId;
      ts: number;
    };

export interface NetFxEvent {
  from: string;
  sx: number;
  sy: number;
  sz: number;
  ex: number;
  ey: number;
  ez: number;
  color: number;
  ts: number;
}

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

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

export function serializeSnapshot(state: GameState): NetWorldSnapshot {
  const zombies: NetZombieSnap[] = state.zombies.map((z) => ({
    id: z.id,
    t: z.type,
    ...(z.sizeVariant ? { sv: z.sizeVariant } : {}),
    x: round2(z.x),
    y: round2(z.y),
    z: round2(z.z),
    tx: round2(z.targetX),
    tz: round2(z.targetZ),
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
    hasTeslaCart: state.hasTeslaCart,
    teslaEnabled: state.teslaEnabled,
    teslaOnCooldown: state.teslaOnCooldown,
    hasArtilleryCart: state.hasArtilleryCart,
    artilleryEnabled: state.artilleryEnabled,
    artilleryBox: state.artilleryBox ? { ...state.artilleryBox } : null,
    hasSpotlightCart: state.hasSpotlightCart,
    hasRailMap: state.hasRailMap,
    hasOverdrive: state.hasOverdrive,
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
  publishSnapshot: (state: GameState, force?: boolean) => void;
  sendEvent: (event: NetClientEvent) => void;
  sendFx: (fx: Omit<NetFxEvent, 'from' | 'ts'>) => void;
  consumeSnapshot: () => NetWorldSnapshot | null;
  consumeEvents: () => NetClientEvent[];
  consumeFx: () => NetFxEvent[];
  getPlayerListForHud: () => Array<{
    id: string;
    name: string;
    colorHex: string;
    isHost: boolean;
    inVR: boolean;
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
  const unsubs: Unsubscribe[] = [];
  let onStatusChange: (() => void) | null = null;

  let pendingSnapshot: NetWorldSnapshot | null = null;
  const pendingEvents: NetClientEvent[] = [];
  const pendingFx: NetFxEvent[] = [];

  let lastPoseSentMs = 0;
  let lastSnapSentMs = 0;
  let lastFxSentMs = 0;
  let joinTimeMs = 0;

  const notify = () => {
    onStatusChange?.();
  };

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
    cleanupListeners();
    roomCode = null;
    hostId = null;
    role = 'solo';
    status = 'idle';
    error = null;
    players.clear();
    pendingSnapshot = null;
    pendingEvents.length = 0;
    pendingFx.length = 0;
    notify();

    if (oldCode && db) {
      try {
        await remove(ref(db, `rooms/${oldCode}/players/${playerId}`));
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
      error = 'Enter a 4-letter room code.';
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
        error = `Room "${code}" not found.`;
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
    };
    void update(ref(db, `rooms/${roomCode}/players/${playerId}`), {
      pose: compact,
    }).catch(() => {});
  };

  const publishSnapshot = (state: GameState, force = false) => {
    if (role !== 'host' || !roomCode || !db || status !== 'connected') return;
    const now = performance.now();
    if (!force && now - lastSnapSentMs < 95) return; // ~10.5 Hz
    lastSnapSentMs = now;
    const snap = serializeSnapshot(state);
    void set(ref(db, `rooms/${roomCode}/state`), snap).catch(() => {});
  };

  const sendEvent = (event: NetClientEvent) => {
    if (role !== 'client' || !roomCode || !db || status !== 'connected') return;
    void push(ref(db, `rooms/${roomCode}/events`), event).catch(() => {});
  };

  const sendFx = (fx: Omit<NetFxEvent, 'from' | 'ts'>) => {
    if (role === 'solo' || !roomCode || !db || status !== 'connected') return;
    const now = performance.now();
    if (now - lastFxSentMs < 75) return; // avoid flooding RTDB on minigun/chainsaw
    lastFxSentMs = now;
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
    setOnStatusChange(cb: () => void) {
      onStatusChange = cb;
    },
    dispose() {
      cleanupListeners();
      if (roomCode && db) {
        void remove(ref(db, `rooms/${roomCode}/players/${playerId}`)).catch(() => {});
      }
      players.clear();
    },
  };
}
