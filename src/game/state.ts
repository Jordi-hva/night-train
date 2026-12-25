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
  MAG_CAPACITIES,
  MAG_TIERS,
  MagCapacity,
  Rarity,
  REVIVE_CONFIG,
  SPECIAL_AMMO_ORDER,
  STARTING_CASH,
  STATION_STALL_ITEMS,
  SpecialAmmoId,
  StopPair,
  THROWABLE_ORDER,
  THROWABLES,
  TURRET_CONFIG,
  ThrowableId,
  UPGRADES,
  UpgradeId,
  WEAPON_ORDER,
  WEAPONS,
  WeaponId,
  ZombieSizeVariant,
  ZombieSpawnEntry,
  ZombieTypeId,
  generateStopForWave,
  getMaxPossibleCumulativeCash,
  getTraderOfferCount,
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
  | { kind: 'ammo'; id: AmmoTypeId; amount: number }
  | { kind: 'throwable'; id: ThrowableId; amount: number }
  | { kind: 'attachment'; id: AttachmentId };

export type HeldBoxState =
  | { kind: 'ammo'; id: AmmoTypeId; amount: number; originSlot: number | null }
  | {
      kind: 'throwable';
      id: ThrowableId;
      amount: number;
      originSlot: number | null;
      originArtillery?: boolean;
    };

export interface HeldAttachmentState {
  id: AttachmentId;
  originSlot: number | null;
  originRemoverPad?: number | null;
  fromScrap?: boolean;
}

export interface MagazineData {
  id: number;
  ammo: number;
  maxAmmo: MagCapacity;
  ammoType: AmmoTypeId;
  location: MagLocation;
  refillAccum: number;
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
  | { kind: 'ammoCrate'; ammoType: AmmoTypeId }
  | { kind: 'throwableCrate'; throwableType: ThrowableId }
  | { kind: 'deployable'; deployableId: DeployableId };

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
  canClimbDeck?: boolean;
  onDeck?: boolean;
  deckSpikeHits?: number;
  isScout?: boolean;
  forcedSide?: ZombieSide;
}

export interface WorldObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface UpgradeLevels {
  repair: number;
  playerHp: number;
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
  artilleryBox: { id: ThrowableId; amount: number } | null;
  artilleryCooldown: number;
  artilleryFlareQueue: number;
  artilleryFlareTimer: number;
  hasSpotlightCart: boolean;
  hasRailMap: boolean;
  spotlightYaw: number;
  spotlightTargetId: number | null;
  stops: StopPair[];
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
  overdriveReady: boolean;
  hasGun: boolean;
  usesInternalCylinder: boolean;
  unarmedWarning: boolean;
  stationDeparting: boolean;
  desktopThrowable: ThrowableId | null;
  desktopThrowableCount: number;
  totalThrowables: number;
}

export function buildInitialStops(): StopPair[] {
  const stops: StopPair[] = [];
  let prev: StopPair | null = null;
  for (let w = 1; w <= 4; w++) {
    const s = generateStopForWave(w, prev);
    stops.push(s);
    prev = s;
  }
  return stops;
}

export function advanceStopSchedule(state: GameState, nextWaveNum: number): void {
  if (state.stops.length > 0) {
    state.stops.shift();
  }
  while (state.stops.length < 4) {
    const targetWave = nextWaveNum + state.stops.length;
    const prev = state.stops.length > 0 ? state.stops[state.stops.length - 1] : null;
    state.stops.push(generateStopForWave(targetWave, prev));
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

export function createInitialState(): GameState {
  const loadout = createInitialLoadout();
  return {
    phase: 'title',
    difficulty: 'normal',
    playerCount: 1,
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
      playerHp: 0,
      lantern: 0,
    },
    standardAmmo: 500,
    specialAmmo: {
      shock: 0,
      freeze: 0,
      explosive: 0,
      toxic: 0,
      ap: 0,
    },
    sideShelfSlots: [
      { kind: 'ammo', id: 'standard', amount: 250 },
      null,
      null,
      null,
      null,
      { kind: 'ammo', id: 'standard', amount: 250 },
      null,
      null,
      null,
      null,
    ],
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
    spotlightYaw: 0,
    spotlightTargetId: null,
    stops: buildInitialStops(),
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
  const fresh = createInitialState();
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
  const scaled = rawAmount * DIFFICULTIES[state.difficulty].cashMultiplier + state.cashRemainder;
  const gained = Math.floor(scaled + 1e-6);
  state.cashRemainder = Math.max(0, scaled - gained);
  state.cash += gained;
  return gained;
}

export function awardTurretKillCash(state: GameState, fullAmount: number): number {
  // Multiplayer-fair split with difficulty multiplier, keeping exact fractional remainder
  const scaled = fullAmount * DIFFICULTIES[state.difficulty].cashMultiplier;
  const pool = scaled + state.turretCashRemainder;
  const share = Math.floor((pool / state.playerCount) + 1e-6);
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
  const cap = AMMO_TYPES[id].crateRounds;
  for (let i = 0; i < state.sideShelfSlots.length; i++) {
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'ammo' && s.id === id && (!requireSpace || s.amount < cap)) {
      return i;
    }
  }
  return -1;
}

export function findSideShelfSlotForThrowable(
  state: GameState,
  id: ThrowableId,
  requireSpace = false,
): number {
  const cap = THROWABLES[id].crateCount;
  for (let i = 0; i < state.sideShelfSlots.length; i++) {
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'throwable' && s.id === id && (!requireSpace || s.amount < cap)) {
      return i;
    }
  }
  return -1;
}

export function hasAmmoOnShelf(state: GameState, id: AmmoTypeId): boolean {
  if (findSideShelfSlotForAmmo(state, id) !== -1) return true;
  for (const h of ['hand-left', 'hand-right'] as const) {
    const b = state.heldBoxes[h];
    if (b?.kind === 'ammo' && b.id === id && b.amount > 0) return true;
  }
  return false;
}

export function hasThrowableOnShelf(state: GameState, id: ThrowableId): boolean {
  return findSideShelfSlotForThrowable(state, id) !== -1;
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
    if (!s) continue;
    if (s.kind === 'ammo') {
      if (s.id === 'standard') std += s.amount;
      else spec[s.id] += s.amount;
    } else if (s.kind === 'throwable') {
      thr[s.id] += s.amount;
    }
  }
  for (const h of ['hand-left', 'hand-right'] as const) {
    const b = state.heldBoxes[h];
    if (!b) continue;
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
): number {
  const cap = AMMO_TYPES[id].crateRounds;
  let rem = Math.max(0, amount);
  const tryMerge = (i: number) => {
    if (rem <= 0 || i < 0 || i >= state.sideShelfSlots.length) return;
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'ammo' && s.id === id && s.amount < cap) {
      const add = Math.min(cap - s.amount, rem);
      s.amount += add;
      rem -= add;
    }
  };
  if (preferredSlot >= 0) tryMerge(preferredSlot);
  for (let i = 0; i < state.sideShelfSlots.length && rem > 0; i++) tryMerge(i);
  while (rem > 0) {
    const free = getFirstFreeSideShelfSlot(state);
    if (free === -1) break;
    const put = Math.min(cap, rem);
    state.sideShelfSlots[free] = { kind: 'ammo', id, amount: put };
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
    if (s?.kind === 'ammo' && s.id === id && s.amount > 0) {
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
    if (b?.kind === 'ammo' && b.id === id && b.amount > 0) {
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
): number {
  const cap = THROWABLES[id].crateCount;
  let rem = Math.max(0, amount);
  const tryMerge = (i: number) => {
    if (rem <= 0 || i < 0 || i >= state.sideShelfSlots.length) return;
    const s = state.sideShelfSlots[i];
    if (s?.kind === 'throwable' && s.id === id && s.amount < cap) {
      const add = Math.min(cap - s.amount, rem);
      s.amount += add;
      rem -= add;
    }
  };
  if (preferredSlot >= 0) tryMerge(preferredSlot);
  for (let i = 0; i < state.sideShelfSlots.length && rem > 0; i++) tryMerge(i);
  while (rem > 0) {
    const free = getFirstFreeSideShelfSlot(state);
    if (free === -1) break;
    const put = Math.min(cap, rem);
    state.sideShelfSlots[free] = { kind: 'throwable', id, amount: put };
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
    if (s?.kind === 'throwable' && s.id === id && s.amount > 0) {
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
  if (!state.artilleryBox || state.artilleryBox.amount <= 0) return 'outOfAmmo';
  return 'ready';
}

export function getEffectiveDamageForGun(gun: GunData | undefined): number {
  const cfg = WEAPONS[gun?.weaponId ?? 'pistol'];
  return gun?.hasExtendedBarrel ? cfg.baseDamage * 1.25 : cfg.baseDamage;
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
  if (id === 'playerHp') return 100 + lvl * 50;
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
  if (offer.kind === 'ammoCrate') return AMMO_TYPES[offer.ammoType].price;
  if (offer.kind === 'throwableCrate') return THROWABLES[offer.throwableType].price;
  if (offer.kind === 'deployable') return DEPLOYABLES[offer.deployableId].price;
  return MAG_TIERS[offer.capacity].price;
}

export function getOfferRarity(offer: ShopOffer): Rarity {
  if (offer.kind === 'repair') return UPGRADES.repair.rarity;
  if (offer.kind === 'revive') return REVIVE_CONFIG.rarity;
  if (offer.kind === 'upgrade') return UPGRADES[offer.upgradeId].rarity;
  if (offer.kind === 'attachment') return ATTACHMENTS[offer.attachmentId].rarity;
  if (offer.kind === 'weapon') return WEAPONS[offer.weaponId].rarity;
  if (offer.kind === 'ammoCrate') return AMMO_TYPES[offer.ammoType].rarity;
  if (offer.kind === 'throwableCrate') return THROWABLES[offer.throwableType].rarity;
  if (offer.kind === 'deployable') return DEPLOYABLES[offer.deployableId].rarity;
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

export function rollShopOffers(state: GameState): ShopOffer[] {
  const offers: ShopOffer[] = [];
  const repairCost = getRepairCost(state);
  if (repairCost > 0) {
    offers.push({ kind: 'repair' });
  }
  const downedCount = Math.max(0, Math.floor(state.downedTeammates ?? 0));
  for (let d = 0; d < downedCount; d++) {
    offers.push({ kind: 'revive' });
  }

  // Value-based progression for tiered gear (weapons, mags, upgrades, deployables)
  const maxPossibleCash = getMaxPossibleCumulativeCash(
    state.wave,
    state.playerCount,
    state.difficulty,
  );
  const progress = Math.max(0, Math.min(1, (state.wave - 1) / 14));
  const targetVal = 0.04 + progress * 0.88;
  const valSpread = 0.36;
  const getValueWeight = (cost: number): number => {
    const v = Math.max(0, Math.min(1, (cost - 45) / (680 - 45)));
    return Math.exp(-Math.pow((v - targetVal) / valSpread, 2)) + 0.025;
  };

  interface WeightedCandidate {
    offer: ShopOffer;
    weight: number;
  }

  const candidates: WeightedCandidate[] = [];
  const pushIfAffordable = (
    offer: ShopOffer,
    weightMult = 1,
    ignoreValueCurve = false,
  ) => {
    const cost = getOfferCost(state, offer);
    if (cost > maxPossibleCash) return;
    const baseWeight = ignoreValueCurve ? 1.0 : getValueWeight(cost);
    candidates.push({
      offer,
      weight: baseWeight * weightMult,
    });
  };

  const upgradeKeys: Array<Exclude<UpgradeId, 'repair'>> = [
    'playerHp',
    'lantern',
  ];
  for (const id of upgradeKeys) {
    if (state.upgrades[id] < UPGRADES[id].maxLevel) {
      pushIfAffordable({ kind: 'upgrade', upgradeId: id });
    }
  }

  // Smart cart-space filtering for deployables
  const hasFreePedestal = (['front', 'left', 'right'] as const).some(
    (pid) => !state.pedestals[pid].hasTurret,
  );
  const hasEmptyArmorSide = (['front', 'left', 'right'] as const).some(
    (s) => state.cartArmor[s].tier === 'none' || state.cartArmor[s].hp <= 0,
  );
  const hasUpgradableArmorSide = (['front', 'left', 'right'] as const).some(
    (s) => !(state.cartArmor[s].tier === 'heavy' && state.cartArmor[s].hp > 0),
  );
  const hasEmptySpikesSide = (['front', 'left', 'right'] as const).some(
    (s) => state.cartSpikes[s].hp <= 0,
  );

  for (const depId of DEPLOYABLE_ORDER) {
    if (depId === 'turret') {
      if (!hasFreePedestal) continue;
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.3);
    } else if (depId === 'lightArmor') {
      if (!hasEmptyArmorSide) continue;
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 1.0);
    } else if (depId === 'heavyArmor') {
      if (!hasUpgradableArmorSide) continue;
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 1.0);
    } else if (depId === 'spikes') {
      if (!hasEmptySpikesSide) continue;
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 1.0);
    } else if (depId === 'attachmentRemover') {
      if (state.hasAttachmentRemover) continue;
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.85);
    } else if (depId === 'teslaCart') {
      if (state.hasTeslaCart) continue;
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.55);
    } else if (depId === 'artilleryCart') {
      if (state.hasArtilleryCart) continue;
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.5);
    } else if (depId === 'spotlightCart') {
      if (state.hasSpotlightCart) continue;
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.65);
    } else if (depId === 'railMap') {
      if (state.hasRailMap) continue;
      pushIfAffordable({ kind: 'deployable', deployableId: depId }, 0.9);
    }
  }

  // Attachments appear frequently throughout the entire game (value-independent)
  for (const attId of ATTACHMENT_ORDER) {
    if (state.guns.some((g) => gunNeedsAttachment(g, attId))) {
      pushIfAffordable({ kind: 'attachment', attachmentId: attId }, 1.15, true);
    }
  }

  // Ammo boxes: Standard is more common early, Special ramps up later (value-independent)
  const shelfFull = isSideShelfFull(state);
  const stdAmmoWeight = Math.max(1.2, 3.8 - state.wave * 0.16);
  const specAmmoWeight = Math.min(2.1, 0.65 + state.wave * 0.1);
  if (
    state.inVR ||
    !shelfFull ||
    findSideShelfSlotForAmmo(state, 'standard', true) !== -1
  ) {
    pushIfAffordable({ kind: 'ammoCrate', ammoType: 'standard' }, stdAmmoWeight, true);
  }
  for (const ammoType of SPECIAL_AMMO_ORDER) {
    if (
      state.inVR ||
      !shelfFull ||
      findSideShelfSlotForAmmo(state, ammoType, true) !== -1
    ) {
      pushIfAffordable({ kind: 'ammoCrate', ammoType }, specAmmoWeight, true);
    }
  }

  for (const throwableType of THROWABLE_ORDER) {
    if (
      state.inVR ||
      !shelfFull ||
      findSideShelfSlotForThrowable(state, throwableType, true) !== -1
    ) {
      pushIfAffordable({ kind: 'throwableCrate', throwableType }, 0.9, true);
    }
  }

  // Weapons are more rare; from wave 5+ make them slightly less rare
  const ownedWeapons = new Set(state.guns.map((g) => g.weaponId));
  const weaponUnownedWeight = state.wave >= 5 ? 0.46 : 0.36;
  const weaponOwnedWeight = state.wave >= 5 ? 0.12 : 0.1;
  for (const weaponId of WEAPON_ORDER) {
    if (WEAPONS[weaponId].stationOnly) continue;
    pushIfAffordable(
      { kind: 'weapon', weaponId },
      ownedWeapons.has(weaponId) ? weaponOwnedWeight : weaponUnownedWeight,
    );
  }

  for (const cap of MAG_CAPACITIES) {
    const tier = MAG_TIERS[cap];
    const earlyMagBoost =
      state.wave <= 5 && (cap === 20 || cap === 30) ? 1.15 : 1.0;
    const rarityMult =
      tier.rarity === 'veryRare'
        ? cap === 200
          ? 0.28
          : 0.5
        : 1.0;
    pushIfAffordable(
      { kind: 'magazine', capacity: cap },
      earlyMagBoost * rarityMult,
    );
  }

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

  const maxOffers = getTraderOfferCount(state.playerCount);

  // Split pools so exact per-slot chances scale cleanly with multiplayer & allow duplicate mags/ammo boxes
  const magCandidates = candidates.filter((c) => c.offer.kind === 'magazine');
  const ammoCandidates = candidates.filter((c) => c.offer.kind === 'ammoCrate');
  const otherCandidates = candidates.filter(
    (c) => c.offer.kind !== 'magazine' && c.offer.kind !== 'ammoCrate',
  );

  // Guarantee an unowned weapon offer whenever the player still only has 1 gun
  if (state.guns.length === 1 && offers.length < maxOffers) {
    const unownedWeapons = otherCandidates.filter(
      (c) => c.offer.kind === 'weapon' && !ownedWeapons.has(c.offer.weaponId),
    );
    if (unownedWeapons.length > 0) {
      const chosen = pickWeighted(unownedWeapons);
      offers.push(chosen.offer);
      const removeIdx = otherCandidates.indexOf(chosen);
      if (removeIdx >= 0) otherCandidates.splice(removeIdx, 1);
    }
  }

  // Per-slot probabilities (no forced guarantees, no hard caps):
  // - Ammo clips: 0.25 per slot early, gently trimmed to 0.21 from wave 5+
  // - Ammo boxes: 0.15 per slot at wave 1 (~0.6 avg in SP), scaling up gently as waves demand more bullets
  const magSlotChance = state.wave >= 5 ? 0.21 : 0.25;
  const ammoBoxSlotChance = Math.min(0.45, 0.15 + Math.max(0, state.wave - 1) * 0.015);

  while (offers.length < maxOffers) {
    const roll = Math.random();
    if (roll < magSlotChance && magCandidates.length > 0) {
      offers.push(pickWeighted(magCandidates).offer);
    } else if (roll < magSlotChance + ammoBoxSlotChance && ammoCandidates.length > 0) {
      offers.push(pickWeighted(ammoCandidates).offer);
    } else if (otherCandidates.length > 0) {
      const chosen = pickWeighted(otherCandidates);
      offers.push(chosen.offer);
      const removeIdx = otherCandidates.indexOf(chosen);
      if (removeIdx >= 0) otherCandidates.splice(removeIdx, 1);
    } else if (ammoCandidates.length > 0) {
      offers.push(pickWeighted(ammoCandidates).offer);
    } else if (magCandidates.length > 0) {
      offers.push(pickWeighted(magCandidates).offer);
    } else {
      break;
    }
  }

  return offers;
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
    overdriveReady: state.phase === 'wave' && state.overdriveCooldownWaves === 0,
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
  };
}
