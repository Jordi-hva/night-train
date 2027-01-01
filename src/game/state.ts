import {
  AMMO_TYPES,
  ATTACHMENTS,
  AmmoTypeId,
  AttachmentId,
  CART_CONFIG,
  DEPLOYABLE_ORDER,
  DEPLOYABLES,
  DIFFICULTIES,
  DeployableId,
  DifficultyId,
  LANTERN_FOG_SCALES,
  MACHINE_CONFIG,
  MAG_CAPACITIES,
  MAG_TIERS,
  MagCapacity,
  Rarity,
  REVIVE_CONFIG,
  SAFE_ZONE_STOP,
  SPECIAL_AMMO_ORDER,
  STARTING_CASH,
  STATION_STALL_ITEMS,
  SpecialAmmoId,
  StopPair,
  THROWABLE_ORDER,
  THROWABLES,
  TRADER_TYPES,
  TURRET_CONFIG,
  ThrowableId,
  TraderType,
  UPGRADES,
  UpgradeId,
  WEAPON_ORDER,
  WEAPONS,
  WeaponId,
  ZombieSizeVariant,
  ZombieSpawnEntry,
  ZombieTypeId,
  generateStopForWave,
  getAmmoCrateCap,
  getMaxPossibleCumulativeCash,
  getThrowableCrateCap,
  getTraderOfferCount,
  getWaveCashMultiplier,
} from './config';

export type GamePhase = 'title' | 'station' | 'wave' | 'shop' | 'driving' | 'gameover';

export type ZombieSide = 'left' | 'right' | 'front';
export type CartDefenseSide = 'left' | 'right' | 'front';
export type PedestalId = 'front' | 'left' | 'right';
export type RackSlot = 'rack-0' | 'rack-1' | 'rack-2' | 'rack-3';

export const RACK_SLOTS: readonly RackSlot[] = [
  'rack-0',
  'rack-1',
  'rack-2',
  'rack-3',
];

export function isRackLocation(loc: GunLocation): loc is RackSlot {
  return loc.startsWith('rack-');
}

export const ATTACHMENT_ORDER: readonly AttachmentId[] = [
  'laser',
  'reflex',
  'barrel',
  'flashlight',
  'bayonet',
  'quickMag',
];

export const REMOVER_PAD_COUNT = 6;
export const SIDE_SHELF_SLOT_COUNT = 10; // 0..4 left shelf, 5..9 right shelf
export const SIDE_SHELF_PER_SIDE = 5;

export type BeltMagSlot = 'belt-0' | 'belt-1' | 'belt-2';
export type HolsterSlot = 'holster-left' | 'holster-right';
export type HandSide = 'hand-left' | 'hand-right';

export type TurretLocation = 'turret-front' | 'turret-left' | 'turret-right';
export type GunLocation =
  | HandSide
  | HolsterSlot
  | RackSlot
  | TurretLocation
  | 'scrap'
  | 'remover';

export type ShelfMagLocation =
  | 'shelf-0'
  | 'shelf-1'
  | 'shelf-2'
  | 'shelf-3'
  | 'shelf-4'
  | 'shelf-5'
  | 'shelf-6'
  | 'shelf-7'
  | 'shelf-8'
  | 'shelf-9';

export type MagLocation = HandSide | BeltMagSlot | 'gun' | ShelfMagLocation | 'scrap';

export function isShelfMagLocation(loc: MagLocation): loc is ShelfMagLocation {
  return loc.startsWith('shelf-');
}

export function getShelfSlotFromMagLoc(loc: MagLocation): number {
  if (!loc.startsWith('shelf-')) return -1;
  const idx = Number(loc.slice(6));
  return Number.isInteger(idx) && idx >= 0 && idx < SIDE_SHELF_SLOT_COUNT ? idx : -1;
}

export function getMagLocForShelfSlot(slotIdx: number): ShelfMagLocation {
  return `shelf-${slotIdx}` as ShelfMagLocation;
}

export type { AmmoTypeId, DeployableId, ThrowableId };

export type SideShelfItem =
  | { kind: 'ammo'; id: AmmoTypeId; amount: number; large?: boolean; isMachine?: boolean }
  | { kind: 'throwable'; id: ThrowableId; amount: number; large?: boolean; isMachine?: boolean }
  | { kind: 'attachment'; id: AttachmentId };

export type HeldBoxState =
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

export interface HeldAttachmentState {
  id: AttachmentId;
  originSlot: number | null;
  originRemoverPad?: number | null;
  fromScrap?: boolean;
}

export interface MagRoundStackEntry {
  t: AmmoTypeId;
  n: number;
}

export interface MagazineData {
  id: number;
  ammo: number;
  maxAmmo: MagCapacity;
  ammoType: AmmoTypeId;
  /** Optional LIFO stack (bottom -> top); top entry is fired first. Kept in sync with ammo & ammoType. */
  rounds?: MagRoundStackEntry[];
  location: MagLocation;
  refillAccum: number;
}

export function getMagRounds(mag: MagazineData): MagRoundStackEntry[] {
  let raw: MagRoundStackEntry[];
  if (Array.isArray(mag.rounds) && mag.rounds.length > 0) {
    raw = mag.rounds;
  } else if (mag.rounds && typeof mag.rounds === 'object') {
    const vals = Object.values(mag.rounds as unknown as Record<string, MagRoundStackEntry>);
    raw = vals.length > 0 ? vals : [];
  } else if (Number.isFinite(mag.ammo) && mag.ammo > 0) {
    raw = [{ t: mag.ammoType, n: mag.ammo }];
  } else {
    mag.rounds = [];
    mag.ammo = 0;
    return mag.rounds;
  }
  const merged: MagRoundStackEntry[] = [];
  let total = 0;
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || !Number.isFinite(entry.n)) continue;
    const count = Math.max(0, Math.floor(entry.n));
    if (count <= 0) continue;
    const room = mag.maxAmmo - total;
    if (room <= 0) break;
    const take = Math.min(count, room);
    const prev = merged[merged.length - 1];
    if (prev && prev.t === entry.t) {
      prev.n += take;
    } else {
      merged.push({ t: entry.t, n: take });
    }
    total += take;
  }
  mag.rounds = merged;
  return merged;
}

export function syncMagDerivedFields(mag: MagazineData): void {
  const stack = getMagRounds(mag);
  let total = 0;
  for (let i = 0; i < stack.length; i++) {
    total += stack[i].n;
  }
  mag.ammo = total;
  if (stack.length > 0) {
    mag.ammoType = stack[stack.length - 1].t;
  }
}

export function pushMagRounds(
  mag: MagazineData,
  ammoType: AmmoTypeId,
  count: number,
): number {
  const want = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (want <= 0) return 0;
  const stack = getMagRounds(mag);
  let total = 0;
  for (let i = 0; i < stack.length; i++) total += stack[i].n;
  const room = Math.max(0, mag.maxAmmo - total);
  const added = Math.min(want, room);
  if (added <= 0) return 0;
  const top = stack[stack.length - 1];
  if (top && top.t === ammoType) {
    top.n += added;
  } else {
    stack.push({ t: ammoType, n: added });
  }
  mag.ammo = total + added;
  mag.ammoType = ammoType;
  return added;
}

export function popMagRounds(
  mag: MagazineData,
  count: number,
): { ammoType: AmmoTypeId; removed: number } {
  const want = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const stack = getMagRounds(mag);
  if (want <= 0 || stack.length === 0) {
    syncMagDerivedFields(mag);
    return { ammoType: mag.ammoType, removed: 0 };
  }
  const firedType = stack[stack.length - 1].t;
  let removed = 0;
  let left = want;
  while (left > 0 && stack.length > 0) {
    const top = stack[stack.length - 1];
    const take = Math.min(left, top.n);
    top.n -= take;
    removed += take;
    left -= take;
    if (top.n <= 0) {
      stack.pop();
    }
  }
  syncMagDerivedFields(mag);
  if (mag.ammo <= 0) {
    mag.ammo = 0;
    mag.ammoType = firedType;
  }
  return { ammoType: firedType, removed };
}

export function setMagRoundsFromSnap(
  mag: MagazineData,
  ammo: number,
  maxAmmo: MagCapacity,
  ammoType: AmmoTypeId,
  rounds?: MagRoundStackEntry[],
): void {
  mag.maxAmmo = maxAmmo;
  const roundList = Array.isArray(rounds)
    ? rounds
    : rounds && typeof rounds === 'object'
      ? Object.values(rounds as unknown as Record<string, MagRoundStackEntry>)
      : [];
  if (roundList.length > 0) {
    mag.rounds = roundList
      .filter((r): r is MagRoundStackEntry => Boolean(r) && Number.isFinite(r.n))
      .map((r) => ({ t: r.t, n: Math.max(0, Math.floor(r.n)) }));
    syncMagDerivedFields(mag);
  } else {
    const safeAmmo = Number.isFinite(ammo) ? ammo : 0;
    const clamped = Math.max(0, Math.min(maxAmmo, Math.floor(safeAmmo)));
    mag.ammo = clamped;
    mag.ammoType = ammoType;
    mag.rounds = clamped > 0 ? [{ t: ammoType, n: clamped }] : [];
  }
}

export interface GunData {
  id: number;
  weaponId: WeaponId;
  location: GunLocation;
  loadedMagId: number | null;
  hasLaser: boolean;
  hasReflex: boolean;
  hasExtendedBarrel: boolean;
  hasFlashlight: boolean;
  hasBayonet: boolean;
  hasQuickMag: boolean;
  cooldownTimer: number;
  burstRemaining: number;
  burstTimer: number;
  meleeCooldown: number;
  // Used by internal-cylinder firearms like the Revolver (no detachable magazines)
  internalAmmo?: number;
  internalAmmoType?: AmmoTypeId;
  internalRefillAccum?: number;
  // Used by spin-up rotary weapons like the Minigun (0..1)
  spinCharge?: number;
}

export interface ArmorPlateState {
  tier: 'none' | 'light' | 'heavy';
  hp: number;
  maxHp: number;
}

export interface SpikesState {
  hp: number;
  maxHp: number;
}

export interface PedestalState {
  hasTurret: boolean;
  turretGunId: number | null;
  turretYaw: number;
  turretPitch: number;
  turretTargetZombieId: number | null;
  turretCooldown: number;
  turretBurstRemaining: number;
  turretBurstTimer: number;
  turretScanPhase: number;
}

export interface ActiveThrowableState {
  id: number;
  type: ThrowableId;
  stage: 'flying' | 'active';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  timer: number;
  maxTimer: number;
  tickTimer: number;
}

export type ShopOffer =
  | { kind: 'repair' }
  | { kind: 'revive' }
  | { kind: 'upgrade'; upgradeId: Exclude<UpgradeId, 'repair'> }
  | { kind: 'attachment'; attachmentId: AttachmentId }
  | { kind: 'weapon'; weaponId: WeaponId }
  | { kind: 'magazine'; capacity: MagCapacity }
  | { kind: 'ammoCrate'; ammoType: AmmoTypeId; large?: boolean }
  | { kind: 'throwableCrate'; throwableType: ThrowableId; large?: boolean }
  | { kind: 'deployable'; deployableId: DeployableId }
  | { kind: 'ammoMachine'; ammoType: AmmoTypeId }
  | { kind: 'grenadeMachine' };

export interface ZombieData {
  id: number;
  type: ZombieTypeId;
  sizeVariant?: ZombieSizeVariant;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetZ: number;
  side: ZombieSide;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  attackCooldown: number;
  attackTimer: number;
  state: 'walking' | 'attacking' | 'dying';
  walkPhase: number;
  hitFlashTimer: number;
  headHitFlashTimer: number;
  lungeTimer: number;
  deathTimer: number;
  shockTimer: number;
  shockCooldown: number;
  freezeTimer: number;
  toxicTimer: number;
  toxicTickTimer: number;
  stopDist: number;
  burstRemaining: number;
  burstTimer: number;
  muzzleFlashTimer: number;
  stuckTimer?: number;
  avoidSign?: 1 | -1;
  avoidFlipped?: boolean;
  bestDist?: number;
  noProgressTimer?: number;
  bypassObstacles?: boolean;
  helmetHp?: number;
  hasShield?: boolean;
  healTimer?: number;
  healFlashTimer?: number;
  healJumpTimer?: number;
  spawnHp?: number;
  digTargetDist?: number;
  digCount?: number;
  digTimer?: number;
  hasDug?: boolean;
  canClimbDeck?: boolean;
  onDeck?: boolean;
  deckSpikeHits?: number;
  isScout?: boolean;
  forcedSide?: ZombieSide;
  yaw?: number;
}

export interface WorldObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface UpgradeLevels {
  repair: number;
  lantern: number;
}

export interface GameState {
  phase: GamePhase;
  difficulty: DifficultyId;
  playerCount: 1 | 2 | 3 | 4;
  downedTeammates: number;
  wave: number;
  cash: number;
  cashRemainder: number;
  kills: number;
  headshots: number;
  cartHp: number;
  maxCartHp: number;
  playerHp: number;
  maxPlayerHp: number;
  ammo: number;
  magSize: number;
  isReloading: boolean;
  reloadTimer: number;
  reloadDuration: number;
  shotCooldownTimer: number;
  playerPos: { x: number; y: number; z: number };
  playerYaw: number;
  playerPitch: number;
  upgrades: UpgradeLevels;
  standardAmmo: number;
  specialAmmo: Record<SpecialAmmoId, number>;
  sideShelfSlots: Array<SideShelfItem | null>;
  heldBoxes: Record<HandSide, HeldBoxState | null>;
  heldAttachments: Record<HandSide, HeldAttachmentState | null>;
  hasAttachmentRemover: boolean;
  removerAttachments: Array<AttachmentId | null>;
  scrapAttachment: AttachmentId | null;
  hasTeslaCart: boolean;
  teslaEnabled: boolean;
  teslaOnCooldown: boolean;
  hasArtilleryCart: boolean;
  artilleryEnabled: boolean;
  artilleryBox: { id: ThrowableId; amount: number; isMachine?: boolean } | null;
  artilleryCooldown: number;
  artilleryFlareQueue: number;
  artilleryFlareTimer: number;
  hasSpotlightCart: boolean;
  hasRailMap: boolean;
  hasOverdrive: boolean;
  spotlightYaw: number;
  spotlightTargetId: number | null;
  stops: StopPair[];
  traderSchedule: Array<{ wave: number; type: TraderType }>;
  activeTraderType: TraderType | null;
  desktopAmmoType: AmmoTypeId;
  throwableReserve: Record<ThrowableId, number>;
  heldThrowables: Record<HandSide, ThrowableId | null>;
  beltThrowables: Record<BeltMagSlot, ThrowableId | null>;
  desktopThrowable: ThrowableId | null;
  activeThrowables: ActiveThrowableState[];
  nextThrowableId: number;
  heldDeployables: Record<HandSide, DeployableId | null>;
  pedestals: Record<PedestalId, PedestalState>;
  turretCashRemainder: number;
  cartArmor: Record<CartDefenseSide, ArmorPlateState>;
  cartSpikes: Record<CartDefenseSide, SpikesState>;
  guns: GunData[];
  nextGunId: number;
  activeGunId: number;
  magazines: MagazineData[];
  nextMagId: number;
  shopOffers: ShopOffer[];
  soldOffers: boolean[];
  safeZoneOffersLeft: ShopOffer[];
  safeZoneSoldLeft: boolean[];
  safeZoneOffersRight: ShopOffer[];
  safeZoneSoldRight: boolean[];
  safeZoneTradersOpen: boolean;
  safeZoneBonusClaimed: boolean;
  inSafeZone: boolean;
  inCityBoulevard: boolean;
  inCityShelter: boolean;
  autoDepartTimer: number;
  ownedAmmoMachines: AmmoTypeId[];
  ownedGrenadeMachine: boolean;
  stationStalls: boolean[][];
  unarmedWarningTimer: number;
  stationDeparting: boolean;
  truckSide: Exclude<ZombieSide, 'front'>;
  truckDispatched: boolean;
  obstacles: WorldObstacle[];
  zombies: ZombieData[];
  nextZombieId: number;
  waveTotalZombies: number;
  waveSpawnedZombies: number;
  waveSpawnTimer: number;
  waveSpawnQueue: ZombieSpawnEntry[];
  driveTimer: number;
  driveSpeed: number;
  driveDeltaZ: number;
  driveDistanceTraveled: number;
  odometerM: number;
  overdriveCooldownWaves: number;
  overdriveActiveDrive: boolean;
  cartHitFlashTimer: number;
  playerHitFlashTimer: number;
  playerRegenDelayTimer: number;
  hitMarker: { kind: 'body' | 'head' | null; timer: number };
  hoveredPrompt: string | null;
  muted: boolean;
  inVR: boolean;
  pointerLocked: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  difficulty: DifficultyId;
  wave: number;
  zombiesRemaining: number;
  cash: number;
  kills: number;
  headshots: number;
  cartHp: number;
  maxCartHp: number;
  playerHp: number;
  maxPlayerHp: number;
  ammo: number;
  magSize: number;
  ammoType: AmmoTypeId;
  specialAmmoReserve: number;
  infiniteAmmo: boolean;
  isReloading: boolean;
  reloadProgress: number;
  upgrades: UpgradeLevels;
  weaponName: string;
  damagePerShot: number;
  hasLaser: boolean;
  hasReflex: boolean;
  hasExtendedBarrel: boolean;
  hitMarkerKind: 'body' | 'head' | null;
  hoveredPrompt: string | null;
  cartDamageFlash: boolean;
  muted: boolean;
  inVR: boolean;
  pointerLocked: boolean;
  driveProgress: number;
  hasOverdrive: boolean;
  overdriveReady: boolean;
  hasActiveTrader: boolean;
  hasGun: boolean;
  usesInternalCylinder: boolean;
  unarmedWarning: boolean;
  stationDeparting: boolean;
  desktopThrowable: ThrowableId | null;
  desktopThrowableCount: number;
  totalThrowables: number;
  inSafeZone: boolean;
  inCityBoulevard: boolean;
  inCityShelter: boolean;
  autoDepartRemaining: number;
  mpRole: 'solo' | 'host' | 'client';
  mpRoomCode: string | null;
  mpStatus: 'idle' | 'connecting' | 'connected' | 'error';
  mpError: string | null;
  mpPlayers: Array<{
    id: string;
    name: string;
    colorHex: string;
    isHost: boolean;
    inVR: boolean;
  }>;
  mpRooms: Array<{
    code: string;
    hostName: string;
    playerCount: number;
    maxPlayers: number;
    phase: GamePhase;
    wave: number;
    difficulty: DifficultyId;
  }>;
}

export function buildInitialStops(playerCount: 1 | 2 | 3 | 4 = 1): StopPair[] {
  const stops: StopPair[] = [];
  for (let w = 1; w <= 4; w++) {
    const s = generateStopForWave(w, stops.slice(-3), playerCount);
    stops.push(s);
  }
  return stops;
}

export function buildInitialTraderSchedule(): Array<{
  wave: number;
  type: TraderType;
}> {
  // All 3 trader types appear once each across waves 2–5 in random order, never two on the same wave
  const types: TraderType[] = [...TRADER_TYPES];
  for (let i = types.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [types[i], types[j]] = [types[j], types[i]];
  }
  const wavePool = [2, 3, 4, 5];
  for (let i = wavePool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [wavePool[i], wavePool[j]] = [wavePool[j], wavePool[i]];
  }
  return types
    .map((type, idx) => ({ wave: wavePool[idx], type }))
    .sort((a, b) => a.wave - b.wave);
}

export function getTraderForWave(
  state: GameState,
  wave: number,
): TraderType | null {
  // No random trader trucks at Stop 30 (Safe Zone has dual depots) or beyond
  if (wave >= SAFE_ZONE_STOP) return null;
  const hit = state.traderSchedule.find((entry) => entry.wave === wave);
  return hit ? hit.type : null;
}

export function advanceTraderSchedule(
  state: GameState,
  completedWave: number,
): void {
  const idx = state.traderSchedule.findIndex(
    (entry) => entry.wave === completedWave,
  );
  if (idx === -1) return;
  const [done] = state.traderSchedule.splice(idx, 1);
  const taken = new Set(state.traderSchedule.map((e) => e.wave));

  // Reschedule this trader type 4–6 waves later, picking a free wave so two traders never collide.
  // With 3 trader types and 3 candidate waves (W+4, W+5, W+6), at least 1 slot is guaranteed free!
  const candidates = [completedWave + 4, completedWave + 5, completedWave + 6];
  const freeInRange = candidates.filter((w) => !taken.has(w));
  let nextWave: number;
  if (freeInRange.length > 0) {
    nextWave = freeInRange[Math.floor(Math.random() * freeInRange.length)];
  } else {
    nextWave = completedWave + 7;
    while (taken.has(nextWave)) nextWave += 1;
  }
  state.traderSchedule.push({ wave: nextWave, type: done.type });
  state.traderSchedule.sort((a, b) => a.wave - b.wave);
}

export function advanceStopSchedule(state: GameState, nextWaveNum: number): void {
  if (state.stops.length > 0) {
    state.stops.shift();
  }
  while (state.stops.length < 4) {
    const targetWave = nextWaveNum + state.stops.length;
    state.stops.push(
      generateStopForWave(targetWave, state.stops.slice(-3), state.playerCount),
    );
  }
}

export function createInitialLoadout(): {
  guns: GunData[];
  nextGunId: number;
  activeGunId: number;
  magazines: MagazineData[];
  nextMagId: number;
} {
  // Players start empty-handed at the train station and buy starter gear with cash
  return {
    guns: [],
    nextGunId: 1,
    activeGunId: 0,
    magazines: [],
    nextMagId: 1,
  };
}

export function createInitialStationStalls(playerCount: 1 | 2 | 3 | 4): boolean[][] {
  const stallCount = playerCount >= 3 ? 2 : 1;
  return Array.from({ length: stallCount }, () =>
    STATION_STALL_ITEMS.map(() => false),
  );
}

export function createStartingShelfSlots(
  playerCount: 1 | 2 | 3 | 4,
): Array<SideShelfItem | null> {
  const slots: Array<SideShelfItem | null> = Array.from(
    { length: 10 },
    () => null,
  );
  // Start with 1 small standard ammo box + 1 per player (alternating left/right shelves)
  const boxOrder = [0, 5, 1, 6, 2];
  const count = Math.min(boxOrder.length, 1 + playerCount);
  for (let i = 0; i < count; i++) {
    slots[boxOrder[i]] = {
      kind: 'ammo',
      id: 'standard',
      amount: AMMO_TYPES.standard.crateRounds,
    };
  }
  return slots;
}

export function createInitialState(playerCount: 1 | 2 | 3 | 4 = 1): GameState {
  const loadout = createInitialLoadout();
  const startingBoxes = 1 + playerCount;
  return {
    phase: 'title',
    difficulty: 'normal',
    playerCount,
    downedTeammates: 0,
    wave: 1,
    cash: STARTING_CASH,
    cashRemainder: 0,
    kills: 0,
    headshots: 0,
    cartHp: CART_CONFIG.maxCartHp,
    maxCartHp: CART_CONFIG.maxCartHp,
    playerHp: CART_CONFIG.maxPlayerHp,
    maxPlayerHp: CART_CONFIG.maxPlayerHp,
    ammo: 0,
    magSize: 0,
    isReloading: false,
    reloadTimer: 0,
    reloadDuration: WEAPONS.pistol.reloadTime,
    shotCooldownTimer: 0,
    playerPos: { x: 0, y: CART_CONFIG.eyeHeight, z: 0.35 },
    playerYaw: 0,
    playerPitch: -0.06,
    upgrades: {
      repair: 0,
      lantern: 0,
    },
    standardAmmo: startingBoxes * AMMO_TYPES.standard.crateRounds,
    specialAmmo: {
      shock: 0,
      freeze: 0,
      explosive: 0,
      toxic: 0,
      ap: 0,
    },
    sideShelfSlots: createStartingShelfSlots(playerCount),
    heldBoxes: {
      'hand-left': null,
      'hand-right': null,
    },
    heldAttachments: {
      'hand-left': null,
      'hand-right': null,
    },
    hasAttachmentRemover: false,
    removerAttachments: [null, null, null, null, null, null],
    scrapAttachment: null,
    hasTeslaCart: false,
    teslaEnabled: true,
    teslaOnCooldown: false,
    hasArtilleryCart: false,
    artilleryEnabled: true,
    artilleryBox: null,
    artilleryCooldown: 0,
    artilleryFlareQueue: 0,
    artilleryFlareTimer: 0,
    hasSpotlightCart: false,
    hasRailMap: false,
    hasOverdrive: false,
    spotlightYaw: 0,
    spotlightTargetId: null,
    stops: buildInitialStops(),
    traderSchedule: buildInitialTraderSchedule(),
    activeTraderType: null,
    desktopAmmoType: 'standard',
    throwableReserve: {
      frag: 0,
      shock: 0,
      freeze: 0,
      toxic: 0,
      flare: 0,
    },
    heldThrowables: {
      'hand-left': null,
      'hand-right': null,
    },
    beltThrowables: {
      'belt-0': null,
      'belt-1': null,
      'belt-2': null,
    },
    desktopThrowable: null,
    activeThrowables: [],
    nextThrowableId: 1,
    heldDeployables: {
      'hand-left': null,
      'hand-right': null,
    },
    pedestals: {
      front: {
        hasTurret: false,
        turretGunId: null,
        turretYaw: TURRET_CONFIG.baseYaw.front,
        turretPitch: 0,
        turretTargetZombieId: null,
        turretCooldown: 0,
        turretBurstRemaining: 0,
        turretBurstTimer: 0,
        turretScanPhase: 0,
      },
      left: {
        hasTurret: false,
        turretGunId: null,
        turretYaw: TURRET_CONFIG.baseYaw.left,
        turretPitch: 0,
        turretTargetZombieId: null,
        turretCooldown: 0,
        turretBurstRemaining: 0,
        turretBurstTimer: 0,
        turretScanPhase: 1.1,
      },
      right: {
        hasTurret: false,
        turretGunId: null,
        turretYaw: TURRET_CONFIG.baseYaw.right,
        turretPitch: 0,
        turretTargetZombieId: null,
        turretCooldown: 0,
        turretBurstRemaining: 0,
        turretBurstTimer: 0,
        turretScanPhase: 2.4,
      },
    },
    turretCashRemainder: 0,
    cartArmor: {
      left: { tier: 'none', hp: 0, maxHp: 0 },
      right: { tier: 'none', hp: 0, maxHp: 0 },
      front: { tier: 'none', hp: 0, maxHp: 0 },
    },
    cartSpikes: {
      left: { hp: 0, maxHp: 0 },
      right: { hp: 0, maxHp: 0 },
      front: { hp: 0, maxHp: 0 },
    },
    guns: loadout.guns,
    nextGunId: loadout.nextGunId,
    activeGunId: loadout.activeGunId,
    magazines: loadout.magazines,
    nextMagId: loadout.nextMagId,
    shopOffers: [],
    soldOffers: [],
    stationStalls: createInitialStationStalls(1),
    unarmedWarningTimer: 0,
    stationDeparting: false,
    safeZoneOffersLeft: [],
    safeZoneSoldLeft: [],
    safeZoneOffersRight: [],
    safeZoneSoldRight: [],
    safeZoneTradersOpen: false,
    safeZoneBonusClaimed: false,
    inSafeZone: false,
    inCityBoulevard: false,
    inCityShelter: false,
    autoDepartTimer: 0,
    ownedAmmoMachines: [],
    ownedGrenadeMachine: false,
    truckSide: 'right',
    truckDispatched: false,
    obstacles: [],
    zombies: [],
    nextZombieId: 1,
    waveTotalZombies: 0,
    waveSpawnedZombies: 0,
    waveSpawnTimer: 0,
    waveSpawnQueue: [],
    driveTimer: 0,
    driveSpeed: 0,
    driveDeltaZ: 0,
    driveDistanceTraveled: 0,
    odometerM: 0,
    overdriveCooldownWaves: 0,
    overdriveActiveDrive: false,
    cartHitFlashTimer: 0,
    playerHitFlashTimer: 0,
    playerRegenDelayTimer: 0,
    hitMarker: { kind: null, timer: 0 },
    hoveredPrompt: null,
    muted: false,
    inVR: false,
    pointerLocked: false,
  };
}

export const gameState: GameState = createInitialState();

export function resetGameState(state: GameState): void {
  const preserveMuted = state.muted;
  const preserveInVR = state.inVR;
  const preservePointerLocked = state.pointerLocked;
  const preserveDifficulty = state.difficulty;
  const preservePlayerCount = state.playerCount;
  const fresh = createInitialState(preservePlayerCount);
  Object.assign(state, fresh);
  state.muted = preserveMuted;
  state.inVR = preserveInVR;
  state.pointerLocked = preservePointerLocked;
  state.difficulty = preserveDifficulty;
  state.cash = DIFFICULTIES[preserveDifficulty].startingCash;
}

export function getTurretLocationForPedestal(pid: PedestalId): TurretLocation {
  return `turret-${pid}`;
}

export function isTurretLocation(loc: GunLocation): loc is TurretLocation {
  return loc === 'turret-front' || loc === 'turret-left' || loc === 'turret-right';
}

export function addCashWithMultiplier(state: GameState, rawAmount: number): number {
  const mult =
    DIFFICULTIES[state.difficulty].cashMultiplier *
    getWaveCashMultiplier(state.wave);
  const scaled = rawAmount * mult + state.cashRemainder;
  const gained = Math.floor(scaled + 1e-6);
  state.cashRemainder = Math.max(0, scaled - gained);
  state.cash += gained;
  return gained;
}

export function awardTurretKillCash(state: GameState, fullAmount: number): number {
  // Multiplayer-fair split with difficulty + wave multiplier, keeping exact fractional remainder
  const mult =
    DIFFICULTIES[state.difficulty].cashMultiplier *
    getWaveCashMultiplier(state.wave);
  const scaled = fullAmount * mult;
  const pool = scaled + state.turretCashRemainder;
  const share = Math.floor(pool / state.playerCount + 1e-6);
  state.turretCashRemainder = Math.max(0, pool - share * state.playerCount);
  state.cash += share;
  return share;
}

export function getPrimaryGun(state: GameState): GunData | undefined {
  const unmounted = state.guns.filter((g) => !isTurretLocation(g.location));
  return (
    unmounted.find((g) => g.id === state.activeGunId) ??
    unmounted[0]
  );
}

export function getGunInHand(state: GameState, hand: HandSide): GunData | undefined {
  return state.guns.find((g) => g.location === hand);
}

export function getGunInHolster(state: GameState, slot: HolsterSlot): GunData | undefined {
  return state.guns.find((g) => g.location === slot);
}

export function getGunAtLocation(state: GameState, loc: GunLocation): GunData | undefined {
  return state.guns.find((g) => g.location === loc);
}

export function getFirstFreeHolster(state: GameState): HolsterSlot | null {
  for (const slot of ['holster-left', 'holster-right'] as const) {
    if (!getGunInHolster(state, slot)) return slot;
  }
  return null;
}

export function getMagInHand(state: GameState, hand: HandSide): MagazineData | undefined {
  return state.magazines.find((m) => m.location === hand);
}

export function getMagAtLocation(
  state: GameState,
  loc: MagLocation,
): MagazineData | undefined {
  return state.magazines.find((m) => m.location === loc);
}

export function getLoadedMagForGun(
  state: GameState,
  gun: GunData,
): MagazineData | undefined {
  if (gun.loadedMagId === null) return undefined;
  return state.magazines.find((m) => m.id === gun.loadedMagId);
}

export function isHandEmpty(state: GameState, hand: HandSide): boolean {
  return (
    !getGunInHand(state, hand) &&
    !getMagInHand(state, hand) &&
    !state.heldDeployables[hand] &&
    !state.heldThrowables[hand] &&
    !state.heldBoxes[hand] &&
    !state.heldAttachments[hand]
  );
}

export function getFreeHands(state: GameState): HandSide[] {
  const free: HandSide[] = [];
  for (const h of ['hand-left', 'hand-right'] as const) {
    if (isHandEmpty(state, h)) {
      free.push(h);
    }
  }
  return free;
}

export function hasAnyFreeHand(state: GameState): boolean {
  if (!state.inVR) return true;
  return getFreeHands(state).length > 0;
}

export function getFirstFreeMagSlot(state: GameState): BeltMagSlot | ShelfMagLocation | null {
  for (const slot of ['belt-0', 'belt-1', 'belt-2'] as const) {
    if (!getMagAtLocation(state, slot) && !state.beltThrowables[slot]) {
      return slot;
    }
  }
  for (let i = 0; i < state.sideShelfSlots.length; i++) {
    const item = state.sideShelfSlots[i];
    if (item?.kind === 'ammo') {
      const loc = getMagLocForShelfSlot(i);
      if (!getMagAtLocation(state, loc)) return loc;
    }
  }
  return null;
}

export function getFirstFreeRackSlot(state: GameState): RackSlot | null {
  for (const slot of RACK_SLOTS) {
    if (!getGunAtLocation(state, slot)) return slot;
  }
  return null;
}

export function getFirstFreeSideShelfSlot(state: GameState): number {
  return state.sideShelfSlots.findIndex((s) => s === null);
}

export function isSideShelfFull(state: GameState): boolean {
  return state.sideShelfSlots.every(Boolean);
}

export function findSideShelfSlotForAmmo(
  state: GameState,
  id: AmmoTypeId,
  requireSpace = false,
): number {
  for (let i = 0; i < state.sideShelfSlots.length; i++) {
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'ammo' && s.id === id && !s.isMachine) {
      const cap = getAmmoCrateCap(id, s.large);
      if (!requireSpace || s.amount < cap) return i;
    }
  }
  return -1;
}

export function findSideShelfSlotForThrowable(
  state: GameState,
  id: ThrowableId,
  requireSpace = false,
): number {
  for (let i = 0; i < state.sideShelfSlots.length; i++) {
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'throwable' && s.id === id && !s.isMachine) {
      const cap = getThrowableCrateCap(id, s.large);
      if (!requireSpace || s.amount < cap) return i;
    }
  }
  return -1;
}

export function hasAmmoOnShelf(state: GameState, id: AmmoTypeId): boolean {
  for (let i = 0; i < state.sideShelfSlots.length; i++) {
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'ammo' && s.id === id) {
      if (s.isMachine || s.amount > 0) return true;
    }
  }
  for (const h of ['hand-left', 'hand-right'] as const) {
    const b = state.heldBoxes[h];
    if (b?.kind === 'ammo' && b.id === id && (b.isMachine || b.amount > 0)) return true;
  }
  return false;
}

export function hasThrowableOnShelf(state: GameState, id: ThrowableId): boolean {
  for (let i = 0; i < state.sideShelfSlots.length; i++) {
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'throwable' && s.id === id) return true;
  }
  return false;
}

export function syncTotalsFromShelves(state: GameState): void {
  let std = 0;
  const spec: Record<SpecialAmmoId, number> = {
    shock: 0,
    freeze: 0,
    explosive: 0,
    toxic: 0,
    ap: 0,
  };
  const thr: Record<ThrowableId, number> = {
    frag: 0,
    shock: 0,
    freeze: 0,
    toxic: 0,
    flare: 0,
  };
  for (const s of state.sideShelfSlots) {
    if (!s || s.kind === 'attachment' || s.isMachine) continue;
    if (s.kind === 'ammo') {
      if (s.id === 'standard') std += s.amount;
      else spec[s.id] += s.amount;
    } else if (s.kind === 'throwable') {
      thr[s.id] += s.amount;
    }
  }
  for (const h of ['hand-left', 'hand-right'] as const) {
    const b = state.heldBoxes[h];
    if (!b || b.isMachine) continue;
    if (b.kind === 'ammo') {
      if (b.id === 'standard') std += b.amount;
      else spec[b.id] += b.amount;
    } else {
      thr[b.id] += b.amount;
    }
  }
  state.standardAmmo = std;
  state.specialAmmo = spec;
  state.throwableReserve = thr;
}

export function addAmmoToShelves(
  state: GameState,
  id: AmmoTypeId,
  amount: number,
  preferredSlot = -1,
  large = false,
): number {
  let rem = Math.max(0, amount);
  const tryMerge = (i: number) => {
    if (rem <= 0 || i < 0 || i >= state.sideShelfSlots.length) return;
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'ammo' && s.id === id && !s.isMachine) {
      const cap = getAmmoCrateCap(id, s.large);
      if (s.amount < cap) {
        const add = Math.min(cap - s.amount, rem);
        s.amount += add;
        rem -= add;
      }
    }
  };
  if (preferredSlot >= 0) tryMerge(preferredSlot);
  for (let i = 0; i < state.sideShelfSlots.length && rem > 0; i++) tryMerge(i);
  const newCap = getAmmoCrateCap(id, large);
  while (rem > 0) {
    const free = getFirstFreeSideShelfSlot(state);
    if (free === -1) break;
    const put = Math.min(newCap, rem);
    state.sideShelfSlots[free] = {
      kind: 'ammo',
      id,
      amount: put,
      ...(large ? { large: true } : {}),
    };
    rem -= put;
  }
  syncTotalsFromShelves(state);
  return rem;
}

export function consumeAmmoFromShelves(
  state: GameState,
  id: AmmoTypeId,
  amount: number,
  preferredSlot = -1,
): number {
  let rem = Math.max(0, amount);
  let taken = 0;
  const tryTake = (i: number) => {
    if (rem <= 0 || i < 0 || i >= state.sideShelfSlots.length) return;
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'ammo' && s.id === id && !s.isMachine && s.amount > 0) {
      const t = Math.min(s.amount, rem);
      s.amount -= t;
      rem -= t;
      taken += t;
      if (s.amount <= 0) {
        const magOnSlot = getMagAtLocation(state, getMagLocForShelfSlot(i));
        if (!magOnSlot) {
          state.sideShelfSlots[i] = null;
        }
      }
    }
  };
  if (preferredSlot >= 0) tryTake(preferredSlot);
  for (let i = 0; i < state.sideShelfSlots.length && rem > 0; i++) tryTake(i);
  for (const h of ['hand-left', 'hand-right'] as const) {
    if (rem <= 0) break;
    const b = state.heldBoxes[h];
    if (b?.kind === 'ammo' && b.id === id && !b.isMachine && b.amount > 0) {
      const t = Math.min(b.amount, rem);
      b.amount -= t;
      rem -= t;
      taken += t;
      if (b.amount <= 0) {
        state.heldBoxes[h] = null;
      }
    }
  }
  syncTotalsFromShelves(state);
  return taken;
}

export function addThrowableToShelves(
  state: GameState,
  id: ThrowableId,
  amount: number,
  preferredSlot = -1,
  large = false,
): number {
  let rem = Math.max(0, amount);
  const tryMerge = (i: number) => {
    if (rem <= 0 || i < 0 || i >= state.sideShelfSlots.length) return;
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'throwable' && s.id === id && !s.isMachine) {
      const cap = getThrowableCrateCap(id, s.large);
      if (s.amount < cap) {
        const add = Math.min(cap - s.amount, rem);
        s.amount += add;
        rem -= add;
      }
    }
  };
  if (preferredSlot >= 0) tryMerge(preferredSlot);
  for (let i = 0; i < state.sideShelfSlots.length && rem > 0; i++) tryMerge(i);
  const newCap = getThrowableCrateCap(id, large);
  while (rem > 0) {
    const free = getFirstFreeSideShelfSlot(state);
    if (free === -1) break;
    const put = Math.min(newCap, rem);
    state.sideShelfSlots[free] = {
      kind: 'throwable',
      id,
      amount: put,
      ...(large ? { large: true } : {}),
    };
    rem -= put;
  }
  syncTotalsFromShelves(state);
  return rem;
}

export function consumeThrowableFromShelves(
  state: GameState,
  id: ThrowableId,
  amount: number,
  preferredSlot = -1,
): number {
  let rem = Math.max(0, amount);
  let taken = 0;
  const tryTake = (i: number) => {
    if (rem <= 0 || i < 0 || i >= state.sideShelfSlots.length) return;
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'throwable' && s.id === id && !s.isMachine && s.amount > 0) {
      const t = Math.min(s.amount, rem);
      s.amount -= t;
      rem -= t;
      taken += t;
      if (s.amount <= 0) {
        state.sideShelfSlots[i] = null;
      }
    }
  };
  if (preferredSlot >= 0) tryTake(preferredSlot);
  for (let i = 0; i < state.sideShelfSlots.length && rem > 0; i++) tryTake(i);
  syncTotalsFromShelves(state);
  return taken;
}

export function getGunAttachmentIds(gun: GunData): AttachmentId[] {
  const out: AttachmentId[] = [];
  if (gun.hasLaser) out.push('laser');
  if (gun.hasReflex) out.push('reflex');
  if (gun.hasExtendedBarrel) out.push('barrel');
  if (gun.hasFlashlight) out.push('flashlight');
  if (gun.hasBayonet) out.push('bayonet');
  if (gun.hasQuickMag) out.push('quickMag');
  return out;
}

export function setGunAttachment(
  gun: GunData,
  id: AttachmentId,
  value: boolean,
): void {
  if (id === 'laser') gun.hasLaser = value;
  else if (id === 'reflex') gun.hasReflex = value;
  else if (id === 'barrel') gun.hasExtendedBarrel = value;
  else if (id === 'flashlight') gun.hasFlashlight = value;
  else if (id === 'bayonet') gun.hasBayonet = value;
  else gun.hasQuickMag = value;
}

export function getAttachmentScrapRefund(id: AttachmentId): number {
  return Math.max(25, Math.round((ATTACHMENTS[id].price * 0.45) / 5) * 5);
}

export function getTeslaStatus(
  state: GameState,
): 'unowned' | 'disabled' | 'ready' | 'charging' {
  if (!state.hasTeslaCart) return 'unowned';
  if (!state.teslaEnabled) return 'disabled';
  return state.teslaOnCooldown ? 'charging' : 'ready';
}

export function getArtilleryStatus(
  state: GameState,
): 'unowned' | 'disabled' | 'ready' | 'outOfAmmo' {
  if (!state.hasArtilleryCart) return 'unowned';
  if (!state.artilleryEnabled) return 'disabled';
  const ab = state.artilleryBox;
  if (!ab) return 'outOfAmmo';
  if (ab.isMachine) {
    return state.cash >= MACHINE_CONFIG.grenadeCostPerUnit ? 'ready' : 'outOfAmmo';
  }
  if (ab.amount <= 0) return 'outOfAmmo';
  return 'ready';
}

export function getEffectiveDamageForGun(gun: GunData | undefined): number {
  const cfg = WEAPONS[gun?.weaponId ?? 'pistol'];
  return gun?.hasExtendedBarrel ? cfg.baseDamage * 1.5 : cfg.baseDamage;
}

export function getEffectiveDamage(state: GameState): number {
  return getEffectiveDamageForGun(getPrimaryGun(state));
}

export function getEffectiveFireInterval(gun?: GunData): number {
  return WEAPONS[gun?.weaponId ?? 'pistol'].fireInterval;
}

export function getEffectiveSpreadForGun(gun: GunData | undefined): number {
  const cfg = WEAPONS[gun?.weaponId ?? 'pistol'];
  return gun?.hasReflex ? cfg.spread * 0.65 : cfg.spread;
}

export function getLanternFogScale(level: number): number {
  const idx = Math.max(0, Math.min(LANTERN_FOG_SCALES.length - 1, level));
  return LANTERN_FOG_SCALES[idx];
}

export function getRepairCost(state: GameState): number {
  let missing = Math.max(0, Math.ceil(state.maxCartHp - state.cartHp));
  for (const side of ['left', 'right', 'front'] as const) {
    const arm = state.cartArmor[side];
    if (arm.tier !== 'none' && arm.hp > 0 && arm.hp < arm.maxHp) {
      missing += Math.ceil(arm.maxHp - arm.hp);
    }
    const spk = state.cartSpikes[side];
    if (spk.maxHp > 0 && spk.hp > 0 && spk.hp < spk.maxHp) {
      missing += Math.ceil(spk.maxHp - spk.hp);
    }
  }
  return missing;
}

export function getUpgradeCost(state: GameState, id: UpgradeId): number {
  if (id === 'repair') return getRepairCost(state);
  const lvl = state.upgrades[id];
  return lvl === 0 ? 150 : 250;
}

export function getReviveCost(state: GameState): number {
  return Math.min(
    REVIVE_CONFIG.maxCost,
    REVIVE_CONFIG.baseCost + Math.max(0, state.wave - 1) * REVIVE_CONFIG.costPerWave,
  );
}

export function getOfferCost(state: GameState, offer: ShopOffer): number {
  if (offer.kind === 'repair') return getRepairCost(state);
  if (offer.kind === 'revive') return getReviveCost(state);
  if (offer.kind === 'upgrade') return getUpgradeCost(state, offer.upgradeId);
  if (offer.kind === 'attachment') return ATTACHMENTS[offer.attachmentId].price;
  if (offer.kind === 'weapon') return WEAPONS[offer.weaponId].price;
  if (offer.kind === 'ammoCrate') {
    return AMMO_TYPES[offer.ammoType].price * (offer.large ? 2 : 1);
  }
  if (offer.kind === 'throwableCrate') {
    return THROWABLES[offer.throwableType].price * (offer.large ? 2 : 1);
  }
  if (offer.kind === 'deployable') return DEPLOYABLES[offer.deployableId].price;
  if (offer.kind === 'ammoMachine') {
    return offer.ammoType === 'standard'
      ? MACHINE_CONFIG.standardPrice
      : MACHINE_CONFIG.specialPrice;
  }
  if (offer.kind === 'grenadeMachine') return MACHINE_CONFIG.grenadePrice;
  return MAG_TIERS[offer.capacity].price;
}

export function getOfferRarity(offer: ShopOffer): Rarity {
  if (offer.kind === 'repair') return UPGRADES.repair.rarity;
  if (offer.kind === 'revive') return REVIVE_CONFIG.rarity;
  if (offer.kind === 'upgrade') return UPGRADES[offer.upgradeId].rarity;
  if (offer.kind === 'attachment') return ATTACHMENTS[offer.attachmentId].rarity;
  if (offer.kind === 'weapon') return WEAPONS[offer.weaponId].rarity;
  if (offer.kind === 'ammoCrate') {
    return offer.large ? 'rare' : AMMO_TYPES[offer.ammoType].rarity;
  }
  if (offer.kind === 'throwableCrate') {
    return offer.large ? 'rare' : THROWABLES[offer.throwableType].rarity;
  }
  if (offer.kind === 'deployable') return DEPLOYABLES[offer.deployableId].rarity;
  if (offer.kind === 'ammoMachine' || offer.kind === 'grenadeMachine') {
    return 'veryRare';
  }
  return MAG_TIERS[offer.capacity].rarity;
}

export function gunNeedsAttachment(gun: GunData, id: AttachmentId): boolean {
  const cfg = WEAPONS[gun.weaponId];
  if (cfg.isMelee) return false;
  if (cfg.onlySightAttachment && id !== 'reflex') return false;
  if (cfg.noBayonet && id === 'bayonet') return false;
  if (id === 'laser') return !gun.hasLaser;
  if (id === 'reflex') return !gun.hasReflex;
  if (id === 'barrel') return !gun.hasExtendedBarrel;
  if (id === 'flashlight') return !gun.hasFlashlight;
  if (id === 'bayonet') return !gun.hasBayonet;
  return !gun.hasQuickMag;
}

export function rollShopOffers(
  state: GameState,
  traderType: TraderType = 'ammo',
): ShopOffer[] {
  const offers: ShopOffer[] = [];
  const maxOffers = getTraderOfferCount(state.playerCount, traderType);

  // Repair Cart is exclusive to the Train / Engineer trader
  if (traderType === 'train' && getRepairCost(state) > 0 && offers.length < maxOffers) {
    offers.push({ kind: 'repair' });
  }

  // Revive Teammate is sold by ALL traders whenever a teammate is downed
  const downedCount = Math.max(0, Math.floor(state.downedTeammates ?? 0));
  for (let d = 0; d < downedCount && offers.length < maxOffers; d++) {
    offers.push({ kind: 'revive' });
  }

  const maxPossibleCash = getMaxPossibleCumulativeCash(
    state.wave,
    state.playerCount,
    state.difficulty,
  );
  const progress = Math.max(0, Math.min(1, (state.wave - 1) / 14));
  const targetVal = 0.04 + progress * 0.88;
  const valSpread = 0.38;
  const getValueWeight = (cost: number): number => {
    const v = Math.max(0, Math.min(1, (cost - 45) / (840 - 45)));
    return Math.exp(-Math.pow((v - targetVal) / valSpread, 2)) + 0.05;
  };

  interface WeightedCandidate {
    offer: ShopOffer;
    weight: number;
    maxCount: number; // remaining times this offer may appear in this shop
  }

  const candidates: WeightedCandidate[] = [];
  const pushIfAffordable = (
    offer: ShopOffer,
    weightMult = 1,
    ignoreValueCurve = false,
    maxCount = 99,
  ) => {
    if (maxCount <= 0) return;
    const cost = getOfferCost(state, offer);
    if (cost > maxPossibleCash) return;
    const baseWeight = ignoreValueCurve ? 1.0 : getValueWeight(cost);
    candidates.push({
      offer,
      weight: baseWeight * weightMult,
      maxCount,
    });
  };

  const pickWeighted = (list: WeightedCandidate[]): WeightedCandidate => {
    let totalWeight = 0;
    for (let i = 0; i < list.length; i++) {
      totalWeight += list[i].weight;
    }
    let roll = Math.random() * totalWeight;
    for (let i = 0; i < list.length; i++) {
      roll -= list[i].weight;
      if (roll <= 0) return list[i];
    }
    return list[list.length - 1];
  };

  if (traderType === 'weapons') {
    const ownedWeapons = new Set(state.guns.map((g) => g.weaponId));
    const allowDupWeapons = state.playerCount >= 3;
    const weaponUnownedWeight = state.wave >= 5 ? 0.85 : 0.72;
    const weaponOwnedWeight = state.wave >= 5 ? 0.3 : 0.24;

    for (const weaponId of WEAPON_ORDER) {
      if (WEAPONS[weaponId].stationOnly) continue;
      pushIfAffordable(
        { kind: 'weapon', weaponId },
        ownedWeapons.has(weaponId) ? weaponOwnedWeight : weaponUnownedWeight,
        false,
        allowDupWeapons ? 2 : 1,
      );
    }

    // Attachments may appear in duplicate, but never 3x the same
    for (const attId of ATTACHMENT_ORDER) {
      if (state.guns.some((g) => gunNeedsAttachment(g, attId))) {
        pushIfAffordable({ kind: 'attachment', attachmentId: attId }, 0.95, true, 2);
      }
    }

    // Magazines are sold at the Weapons trader (empty), with duplicates allowed
    for (const cap of MAG_CAPACITIES) {
      const tier = MAG_TIERS[cap];
      const earlyMagBoost =
        state.wave <= 5 && (cap === 20 || cap === 30) ? 1.2 : 1.0;
      const rarityMult =
        tier.rarity === 'veryRare' ? (cap === 200 ? 0.35 : 0.55) : 1.0;
      pushIfAffordable(
        { kind: 'magazine', capacity: cap },
        earlyMagBoost * rarityMult,
        false,
        99,
      );
    }

    const consumeCandidate = (chosen: WeightedCandidate) => {
      offers.push(chosen.offer);
      chosen.maxCount -= 1;
      if (chosen.maxCount <= 0) {
        const rm = candidates.indexOf(chosen);
        if (rm >= 0) candidates.splice(rm, 1);
      }
    };

    // Guarantee at least 1 unowned weapon if the player still only owns 1 gun
    if (state.guns.length === 1 && offers.length < maxOffers) {
      const unownedWeapons = candidates.filter(
        (c) => c.offer.kind === 'weapon' && !ownedWeapons.has(c.offer.weaponId),
      );
      if (unownedWeapons.length > 0) {
        consumeCandidate(pickWeighted(unownedWeapons));
      }
    }

    // Guarantee at least 2 magazines + 1 per extra player (2/3/4/5)
    const minMags = 2 + Math.max(0, state.playerCount - 1);
    let magsAdded = 0;
    while (magsAdded < minMags && offers.length < maxOffers) {
      const magPool = candidates.filter((c) => c.offer.kind === 'magazine');
      if (magPool.length === 0) break;
      consumeCandidate(pickWeighted(magPool));
      magsAdded += 1;
    }

    // Fill remaining slots with a balanced mix of weapons, attachments, and extra mags
    while (offers.length < maxOffers && candidates.length > 0) {
      const weaponPool = candidates.filter((c) => c.offer.kind === 'weapon');
      const attPool = candidates.filter((c) => c.offer.kind === 'attachment');
      const magPool = candidates.filter((c) => c.offer.kind === 'magazine');
      const roll = Math.random();
      if (roll < 0.45 && weaponPool.length > 0) {
        consumeCandidate(pickWeighted(weaponPool));
      } else if (roll < 0.8 && attPool.length > 0) {
        consumeCandidate(pickWeighted(attPool));
      } else if (magPool.length > 0) {
        consumeCandidate(pickWeighted(magPool));
      } else {
        consumeCandidate(pickWeighted(candidates));
      }
    }
    return offers;
  }

  if (traderType === 'ammo') {
    const shelfFull = isSideShelfFull(state);
    const stdAmmoWeight = Math.max(1.2, 3.8 - state.wave * 0.16);
    const specAmmoWeight = Math.min(2.2, 0.65 + state.wave * 0.12);
    // Double-size crates (800 rounds / 20 grenades) appear more often in later waves
    const largeFrac =
      state.wave <= 2 ? 0 : Math.min(0.68, 0.14 + (state.wave - 3) * 0.055);
    const smallMult = 1 - largeFrac;
    const largeMult = largeFrac;

    if (
      state.inVR ||
      !shelfFull ||
      findSideShelfSlotForAmmo(state, 'standard', true) !== -1
    ) {
      pushIfAffordable(
        { kind: 'ammoCrate', ammoType: 'standard' },
        stdAmmoWeight * smallMult,
        true,
        99,
      );
      if (largeMult > 0) {
        pushIfAffordable(
          { kind: 'ammoCrate', ammoType: 'standard', large: true },
          stdAmmoWeight * largeMult,
          true,
          99,
        );
      }
    }
    for (const ammoType of SPECIAL_AMMO_ORDER) {
      if (
        state.inVR ||
        !shelfFull ||
        findSideShelfSlotForAmmo(state, ammoType, true) !== -1
      ) {
        pushIfAffordable(
          { kind: 'ammoCrate', ammoType },
          specAmmoWeight * smallMult,
          true,
          99,
        );
        if (largeMult > 0) {
          pushIfAffordable(
            { kind: 'ammoCrate', ammoType, large: true },
            specAmmoWeight * largeMult,
            true,
            99,
          );
        }
      }
    }
    for (const throwableType of THROWABLE_ORDER) {
      if (
        state.inVR ||
        !shelfFull ||
        findSideShelfSlotForThrowable(state, throwableType, true) !== -1
      ) {
        pushIfAffordable(
          { kind: 'throwableCrate', throwableType },
          0.95 * smallMult,
          true,
          99,
        );
        if (largeMult > 0) {
          pushIfAffordable(
            { kind: 'throwableCrate', throwableType, large: true },
            0.95 * largeMult,
            true,
            99,
          );
        }
      }
    }

    const ammoPool = candidates.filter((c) => c.offer.kind === 'ammoCrate');
    const throwPool = candidates.filter((c) => c.offer.kind === 'throwableCrate');

    // Guarantee at least 2 ammo boxes + 1 per extra player (2/3/4/5)
    const minAmmoBoxes = 2 + Math.max(0, state.playerCount - 1);
    let ammoAdded = 0;
    while (ammoAdded < minAmmoBoxes && offers.length < maxOffers && ammoPool.length > 0) {
      offers.push(pickWeighted(ammoPool).offer);
      ammoAdded += 1;
    }

    while (offers.length < maxOffers) {
      const roll = Math.random();
      if (roll < 0.55 && ammoPool.length > 0) {
        offers.push(pickWeighted(ammoPool).offer);
      } else if (throwPool.length > 0) {
        offers.push(pickWeighted(throwPool).offer);
      } else if (candidates.length > 0) {
        offers.push(pickWeighted(candidates).offer);
      } else {
        break;
      }
    }
    return offers;
  }

  // 'train' trader: lantern upgrades + train deployables (duplicates capped to remaining train space!)
  const upgradeKeys: Array<Exclude<UpgradeId, 'repair'>> = ['lantern'];
  for (const id of upgradeKeys) {
    const remaining = UPGRADES[id].maxLevel - state.upgrades[id];
    if (remaining > 0) {
      pushIfAffordable({ kind: 'upgrade', upgradeId: id }, 1.1, false, remaining);
    }
  }

  const sides = ['front', 'left', 'right'] as const;
  const freePedestals = sides.filter((pid) => !state.pedestals[pid].hasTurret).length;
  const emptyArmorSides = sides.filter(
    (s) => state.cartArmor[s].tier === 'none' || state.cartArmor[s].hp <= 0,
  ).length;
  const upgradableArmorSides = sides.filter(
    (s) => !(state.cartArmor[s].tier === 'heavy' && state.cartArmor[s].hp > 0),
  ).length;
  const emptySpikesSides = sides.filter((s) => state.cartSpikes[s].hp <= 0).length;

  for (const depId of DEPLOYABLE_ORDER) {
    if (depId === 'turret') {
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.75, false, freePedestals);
    } else if (depId === 'lightArmor') {
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 1.1, false, emptyArmorSides);
    } else if (depId === 'heavyArmor') {
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 1.05, false, upgradableArmorSides);
    } else if (depId === 'spikes') {
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 1.1, false, emptySpikesSides);
    } else if (depId === 'attachmentRemover') {
      if (!state.hasAttachmentRemover) {
        pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.9, false, 1);
      }
    } else if (depId === 'teslaCart') {
      if (!state.hasTeslaCart) {
        pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.75, false, 1);
      }
    } else if (depId === 'artilleryCart') {
      if (!state.hasArtilleryCart) {
        pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.7, false, 1);
      }
    } else if (depId === 'spotlightCart') {
      if (!state.hasSpotlightCart) {
        pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.85, false, 1);
      }
    } else if (depId === 'railMap') {
      if (!state.hasRailMap) {
        pushIfAffordable({ kind: 'deployable', deployableId: depId }, 1.1, false, 1);
      }
    } else if (depId === 'overdrive') {
      if (!state.hasOverdrive) {
        pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.9, false, 1);
      }
    }
  }

  while (offers.length < maxOffers && candidates.length > 0) {
    const chosen = pickWeighted(candidates);
    offers.push(chosen.offer);
    chosen.maxCount -= 1;
    if (chosen.maxCount <= 0) {
      const rm = candidates.indexOf(chosen);
      if (rm >= 0) candidates.splice(rm, 1);
    }
  }

  return offers;
}

export function rollSafeZoneOffers(state: GameState): {
  left: ShopOffer[];
  right: ShopOffer[];
} {
  const left: ShopOffer[] = [];
  const right: ShopOffer[] = [];

  // LEFT DEPOT (12 slots): Repair + all remaining train upgrades + Standard Ammo Machine + high-tier gear
  if (getRepairCost(state) > 0) {
    left.push({ kind: 'repair' });
  }
  const downedCount = Math.max(0, Math.floor(state.downedTeammates ?? 0));
  for (let d = 0; d < downedCount && left.length < 12; d++) {
    left.push({ kind: 'revive' });
  }
  for (const depId of DEPLOYABLE_ORDER) {
    if (left.length >= 11) break;
    if (depId === 'teslaCart' && state.hasTeslaCart) continue;
    if (depId === 'artilleryCart' && state.hasArtilleryCart) continue;
    if (depId === 'spotlightCart' && state.hasSpotlightCart) continue;
    if (depId === 'railMap' && state.hasRailMap) continue;
    if (depId === 'overdrive' && state.hasOverdrive) continue;
    if (depId === 'attachmentRemover' && state.hasAttachmentRemover) continue;
    if (
      depId === 'turret' &&
      (['front', 'left', 'right'] as const).every(
        (p) => state.pedestals[p].hasTurret,
      )
    ) {
      continue;
    }
    if (
      depId === 'lightArmor' &&
      (['left', 'right', 'front'] as const).every(
        (s) => state.cartArmor[s].tier !== 'none' && state.cartArmor[s].hp > 0,
      )
    ) {
      continue;
    }
    if (
      depId === 'heavyArmor' &&
      (['left', 'right', 'front'] as const).every(
        (s) => state.cartArmor[s].tier === 'heavy' && state.cartArmor[s].hp > 0,
      )
    ) {
      continue;
    }
    if (
      depId === 'spikes' &&
      (['left', 'right', 'front'] as const).every(
        (s) => state.cartSpikes[s].maxHp > 0 && state.cartSpikes[s].hp > 0,
      )
    ) {
      continue;
    }
    left.push({ kind: 'deployable', deployableId: depId });
  }
  if (!state.ownedAmmoMachines.includes('standard') && left.length < 12) {
    left.push({ kind: 'ammoMachine', ammoType: 'standard' });
  }

  // RIGHT DEPOT (12 slots): Special Ammo Machines + Grenade Machine + high-tier weapons/mags/XL crates
  for (const spec of SPECIAL_AMMO_ORDER) {
    if (right.length >= 11) break;
    if (!state.ownedAmmoMachines.includes(spec)) {
      right.push({ kind: 'ammoMachine', ammoType: spec });
    }
  }
  if (!state.ownedGrenadeMachine && right.length < 12) {
    right.push({ kind: 'grenadeMachine' });
  }

  // High-tier filler pool
  const highWeapons = WEAPON_ORDER.filter(
    (id) => !WEAPONS[id].stationOnly && WEAPONS[id].price >= 240,
  );
  const ownedWeapons = new Set(state.guns.map((g) => g.weaponId));
  highWeapons.sort(
    (a, b) =>
      Number(ownedWeapons.has(a)) - Number(ownedWeapons.has(b)) ||
      WEAPONS[b].price - WEAPONS[a].price,
  );

  const highFiller: ShopOffer[] = [
    ...highWeapons.map((weaponId): ShopOffer => ({ kind: 'weapon', weaponId })),
    { kind: 'magazine', capacity: 200 },
    { kind: 'magazine', capacity: 100 },
    { kind: 'magazine', capacity: 50 },
    { kind: 'ammoCrate', ammoType: 'standard', large: true },
    { kind: 'ammoCrate', ammoType: 'ap', large: true },
    { kind: 'ammoCrate', ammoType: 'explosive', large: true },
    { kind: 'throwableCrate', throwableType: 'frag', large: true },
    { kind: 'ammoCrate', ammoType: 'freeze', large: true },
    { kind: 'ammoCrate', ammoType: 'shock', large: true },
    { kind: 'ammoCrate', ammoType: 'toxic', large: true },
    { kind: 'magazine', capacity: 100 },
    { kind: 'magazine', capacity: 50 },
  ];

  let fIdx = 0;
  while (left.length < 12 && fIdx < highFiller.length) {
    left.push(highFiller[fIdx++]);
  }
  while (right.length < 12 && fIdx < highFiller.length) {
    right.push(highFiller[fIdx++]);
  }
  // Ensure exact 12 each if pool ever ran short
  while (left.length < 12) {
    left.push({ kind: 'ammoCrate', ammoType: 'standard', large: true });
  }
  while (right.length < 12) {
    right.push({ kind: 'throwableCrate', throwableType: 'frag', large: true });
  }
  return { left, right };
}

export function dispenseAmmoMachine(
  state: GameState,
  ammoType: AmmoTypeId,
): { ok: boolean; spent: number; added: number; slotIdx: number } {
  if (!state.ownedAmmoMachines.includes(ammoType)) {
    return { ok: false, spent: 0, added: 0, slotIdx: -1 };
  }
  const spend = Math.min(MACHINE_CONFIG.burstSpend, Math.floor(state.cash));
  if (spend < 1) {
    return { ok: false, spent: 0, added: 0, slotIdx: -1 };
  }
  const ratio =
    ammoType === 'standard'
      ? MACHINE_CONFIG.standardRoundsPerDollar
      : MACHINE_CONFIG.specialRoundsPerDollar;
  const roundsToAdd = spend * ratio;
  const cap = MACHINE_CONFIG.ammoCrateCap;

  // Prefer topping up an existing crate of this type (even past normal 400 cap, up to 1600)
  for (let i = 0; i < state.sideShelfSlots.length; i++) {
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'ammo' && s.id === ammoType && s.amount < cap) {
      const add = Math.min(roundsToAdd, cap - s.amount);
      const actualSpend = Math.max(1, Math.ceil(add / ratio));
      if (state.cash < actualSpend) {
        return { ok: false, spent: 0, added: 0, slotIdx: -1 };
      }
      s.amount += add;
      state.cash -= actualSpend;
      syncTotalsFromShelves(state);
      return { ok: true, spent: actualSpend, added: add, slotIdx: i };
    }
  }
  // Otherwise place a new crate in the first free shelf slot
  const freeSlot = getFirstFreeSideShelfSlot(state);
  if (freeSlot === -1) {
    return { ok: false, spent: 0, added: 0, slotIdx: -1 };
  }
  state.sideShelfSlots[freeSlot] = {
    kind: 'ammo',
    id: ammoType,
    amount: roundsToAdd,
  };
  state.cash -= spend;
  syncTotalsFromShelves(state);
  return { ok: true, spent: spend, added: roundsToAdd, slotIdx: freeSlot };
}

export function dispenseGrenadeMachine(
  state: GameState,
): { ok: boolean; spent: number; added: number; slotIdx: number } {
  if (!state.ownedGrenadeMachine) {
    return { ok: false, spent: 0, added: 0, slotIdx: -1 };
  }
  const cost = MACHINE_CONFIG.grenadeCostPerUnit;
  if (state.cash < cost) {
    return { ok: false, spent: 0, added: 0, slotIdx: -1 };
  }
  const cap = MACHINE_CONFIG.grenadeCrateCap;
  for (let i = 0; i < state.sideShelfSlots.length; i++) {
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'throwable' && s.id === 'frag' && s.amount < cap) {
      s.amount += 1;
      state.cash -= cost;
      syncTotalsFromShelves(state);
      if (!state.desktopThrowable || state.throwableReserve[state.desktopThrowable] <= 0) {
        state.desktopThrowable = 'frag';
      }
      return { ok: true, spent: cost, added: 1, slotIdx: i };
    }
  }
  const freeSlot = getFirstFreeSideShelfSlot(state);
  if (freeSlot === -1) {
    return { ok: false, spent: 0, added: 0, slotIdx: -1 };
  }
  state.sideShelfSlots[freeSlot] = {
    kind: 'throwable',
    id: 'frag',
    amount: 1,
  };
  state.cash -= cost;
  syncTotalsFromShelves(state);
  if (!state.desktopThrowable || state.throwableReserve[state.desktopThrowable] <= 0) {
    state.desktopThrowable = 'frag';
  }
  return { ok: true, spent: cost, added: 1, slotIdx: freeSlot };
}

export function buildHudSnapshot(state: GameState): HudSnapshot {
  const remainingAlive = state.zombies.filter((z) => z.state !== 'dying').length;
  const unspawned = Math.max(0, state.waveTotalZombies - state.waveSpawnedZombies);
  const primaryGun = getPrimaryGun(state);
  const primaryCfg = primaryGun ? WEAPONS[primaryGun.weaponId] : null;
  const usesCylinder = Boolean(primaryCfg?.usesInternalCylinder);
  const loadedMag = primaryGun ? getLoadedMagForGun(state, primaryGun) : undefined;
  const activeAmmoType: AmmoTypeId = usesCylinder
    ? (primaryGun?.internalAmmoType ?? state.desktopAmmoType)
    : state.inVR
      ? (loadedMag?.ammoType ?? 'standard')
      : state.desktopAmmoType;
  const currentAmmo = !primaryGun
    ? 0
    : usesCylinder
      ? (primaryGun.internalAmmo ?? 0)
      : state.inVR
        ? (loadedMag?.ammo ?? 0)
        : state.magSize;
  const currentMax = !primaryGun
    ? 0
    : usesCylinder
      ? (primaryCfg?.magSize ?? 6)
      : state.inVR
        ? (loadedMag?.maxAmmo ?? state.magSize)
        : state.magSize;
  const specialReserve =
    activeAmmoType === 'standard'
      ? state.standardAmmo
      : state.specialAmmo[activeAmmoType];

  return {
    phase: state.phase,
    difficulty: state.difficulty,
    wave: state.wave,
    zombiesRemaining: remainingAlive + unspawned,
    cash: state.cash,
    kills: state.kills,
    headshots: state.headshots,
    cartHp: Math.ceil(state.cartHp),
    maxCartHp: state.maxCartHp,
    playerHp: Math.ceil(state.playerHp),
    maxPlayerHp: state.maxPlayerHp,
    ammo: currentAmmo,
    magSize: currentMax,
    ammoType: activeAmmoType,
    specialAmmoReserve: specialReserve,
    infiniteAmmo: false,
    isReloading: state.isReloading,
    reloadProgress: 0,
    upgrades: { ...state.upgrades },
    weaponName: primaryCfg ? primaryCfg.name : 'Unarmed',
    damagePerShot: primaryGun ? getEffectiveDamage(state) : 0,
    hasLaser: Boolean(primaryGun?.hasLaser),
    hasReflex: Boolean(primaryGun?.hasReflex),
    hasExtendedBarrel: Boolean(primaryGun?.hasExtendedBarrel),
    hitMarkerKind: state.hitMarker.timer > 0 ? state.hitMarker.kind : null,
    hoveredPrompt: state.hoveredPrompt,
    cartDamageFlash:
      state.cartHitFlashTimer > 0 || state.playerHitFlashTimer > 0,
    muted: state.muted,
    inVR: state.inVR,
    pointerLocked: state.pointerLocked,
    driveProgress:
      state.phase === 'driving'
        ? Math.min(1, state.driveTimer / CART_CONFIG.driveDuration)
        : 0,
    hasOverdrive: state.hasOverdrive,
    overdriveReady:
      state.hasOverdrive &&
      state.phase === 'wave' &&
      state.overdriveCooldownWaves === 0,
    hasActiveTrader: Boolean(state.activeTraderType),
    hasGun: Boolean(primaryGun),
    usesInternalCylinder: usesCylinder,
    unarmedWarning: state.unarmedWarningTimer > 0,
    stationDeparting: state.stationDeparting,
    desktopThrowable: state.desktopThrowable,
    desktopThrowableCount: state.desktopThrowable
      ? state.throwableReserve[state.desktopThrowable]
      : 0,
    totalThrowables: THROWABLE_ORDER.reduce(
      (sum, t) => sum + state.throwableReserve[t],
      0,
    ),
    inSafeZone: state.inSafeZone,
    inCityBoulevard: state.inCityBoulevard,
    inCityShelter: state.inCityShelter,
    autoDepartRemaining: state.autoDepartTimer,
    mpRole: 'solo',
    mpRoomCode: null,
    mpStatus: 'idle',
    mpError: null,
    mpPlayers: [],
    mpRooms: [],
  };
}
