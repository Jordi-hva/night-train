import {
  ATTACHMENTS,
  AttachmentId,
  CART_CONFIG,
  LANTERN_FOG_SCALES,
  MAG_TIERS,
  MagCapacity,
  UPGRADES,
  UpgradeId,
  WEAPON_ORDER,
  WEAPONS,
  WeaponId,
  ZombieTypeId,
} from './config';

export type GamePhase = 'title' | 'wave' | 'shop' | 'driving' | 'gameover';

export type ZombieSide = 'left' | 'right';

export type BeltMagSlot = 'belt-0' | 'belt-1' | 'belt-2';
export type HolsterSlot = 'holster-left' | 'holster-right';
export type HandSide = 'hand-left' | 'hand-right';

export type GunLocation = HandSide | HolsterSlot;
export type MagLocation =
  | HandSide
  | BeltMagSlot
  | 'gun'
  | 'ammobox'
  | 'scrap';
export type AmmoTypeId = 'standard';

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
  cooldownTimer: number;
}

export type ShopOffer =
  | { kind: 'repair' }
  | { kind: 'upgrade'; upgradeId: Exclude<UpgradeId, 'repair'> }
  | { kind: 'attachment'; attachmentId: AttachmentId }
  | { kind: 'weapon'; weaponId: WeaponId }
  | { kind: 'magazine'; capacity: MagCapacity };

export interface ZombieData {
  id: number;
  type: ZombieTypeId;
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
}

export interface UpgradeLevels {
  repair: number;
  cartHp: number;
  playerHp: number;
  leftLantern: number;
  rightLantern: number;
}

export interface GameState {
  phase: GamePhase;
  wave: number;
  cash: number;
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
  guns: GunData[];
  nextGunId: number;
  activeGunId: number;
  magazines: MagazineData[];
  nextMagId: number;
  shopOffers: ShopOffer[];
  soldOffers: boolean[];
  truckSide: ZombieSide;
  truckDispatched: boolean;
  zombies: ZombieData[];
  nextZombieId: number;
  waveTotalZombies: number;
  waveSpawnedZombies: number;
  waveSpawnTimer: number;
  driveTimer: number;
  driveSpeed: number;
  cartHitFlashTimer: number;
  hitMarker: { kind: 'body' | 'head' | null; timer: number };
  hoveredPrompt: string | null;
  muted: boolean;
  inVR: boolean;
  pointerLocked: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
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
}

export function createInitialLoadout(): {
  guns: GunData[];
  nextGunId: number;
  activeGunId: number;
  magazines: MagazineData[];
  nextMagId: number;
} {
  const clipSize: MagCapacity = 10;
  return {
    guns: [
      {
        id: 1,
        weaponId: 'pistol',
        location: 'hand-right',
        loadedMagId: 1,
        hasLaser: false,
        hasReflex: false,
        hasExtendedBarrel: false,
        cooldownTimer: 0,
      },
    ],
    nextGunId: 2,
    activeGunId: 1,
    magazines: [
      {
        id: 1,
        ammo: clipSize,
        maxAmmo: clipSize,
        ammoType: 'standard',
        location: 'gun',
        refillAccum: 0,
      },
      {
        id: 2,
        ammo: clipSize,
        maxAmmo: clipSize,
        ammoType: 'standard',
        location: 'belt-0',
        refillAccum: 0,
      },
      {
        id: 3,
        ammo: clipSize,
        maxAmmo: clipSize,
        ammoType: 'standard',
        location: 'belt-1',
        refillAccum: 0,
      },
    ],
    nextMagId: 4,
  };
}

export function createInitialState(): GameState {
  const loadout = createInitialLoadout();
  return {
    phase: 'title',
    wave: 1,
    cash: 0,
    kills: 0,
    headshots: 0,
    cartHp: CART_CONFIG.maxCartHp,
    maxCartHp: CART_CONFIG.maxCartHp,
    playerHp: CART_CONFIG.maxPlayerHp,
    maxPlayerHp: CART_CONFIG.maxPlayerHp,
    ammo: WEAPONS.pistol.magSize,
    magSize: WEAPONS.pistol.magSize,
    isReloading: false,
    reloadTimer: 0,
    reloadDuration: WEAPONS.pistol.reloadTime,
    shotCooldownTimer: 0,
    playerPos: { x: 0, y: CART_CONFIG.eyeHeight, z: 0.35 },
    playerYaw: 0,
    playerPitch: -0.06,
    upgrades: {
      repair: 0,
      cartHp: 0,
      playerHp: 0,
      leftLantern: 0,
      rightLantern: 0,
    },
    guns: loadout.guns,
    nextGunId: loadout.nextGunId,
    activeGunId: loadout.activeGunId,
    magazines: loadout.magazines,
    nextMagId: loadout.nextMagId,
    shopOffers: [],
    soldOffers: [false, false, false, false],
    truckSide: 'right',
    truckDispatched: false,
    zombies: [],
    nextZombieId: 1,
    waveTotalZombies: 0,
    waveSpawnedZombies: 0,
    waveSpawnTimer: 0,
    driveTimer: 0,
    driveSpeed: 0,
    cartHitFlashTimer: 0,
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
  const fresh = createInitialState();
  Object.assign(state, fresh);
  state.muted = preserveMuted;
  state.inVR = preserveInVR;
  state.pointerLocked = preservePointerLocked;
}

export function getPrimaryGun(state: GameState): GunData | undefined {
  return (
    state.guns.find((g) => g.id === state.activeGunId) ??
    state.guns[0]
  );
}

export function getGunInHand(state: GameState, hand: HandSide): GunData | undefined {
  return state.guns.find((g) => g.location === hand);
}

export function getGunInHolster(state: GameState, slot: HolsterSlot): GunData | undefined {
  return state.guns.find((g) => g.location === slot);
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
  return !getGunInHand(state, hand) && !getMagInHand(state, hand);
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

export function getFirstFreeMagSlot(state: GameState): BeltMagSlot | 'ammobox' | null {
  for (const slot of ['belt-0', 'belt-1', 'belt-2', 'ammobox'] as const) {
    if (!getMagAtLocation(state, slot)) {
      return slot;
    }
  }
  return null;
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

export function getLanternFogScale(level: number): number {
  const idx = Math.max(0, Math.min(LANTERN_FOG_SCALES.length - 1, level));
  return LANTERN_FOG_SCALES[idx];
}

export function getRepairCost(state: GameState): number {
  return Math.max(0, Math.ceil(state.maxCartHp - state.cartHp));
}

export function getUpgradeCost(state: GameState, id: UpgradeId): number {
  if (id === 'repair') return getRepairCost(state);
  const cfg = UPGRADES[id];
  if (cfg.costMultiplier === 1.0) return cfg.baseCost;
  const lvl = state.upgrades[id];
  return Math.max(
    1,
    Math.round((cfg.baseCost * Math.pow(cfg.costMultiplier, lvl)) / 5) * 5,
  );
}

export function getOfferCost(state: GameState, offer: ShopOffer): number {
  if (offer.kind === 'repair') return getRepairCost(state);
  if (offer.kind === 'upgrade') return getUpgradeCost(state, offer.upgradeId);
  if (offer.kind === 'attachment') return ATTACHMENTS[offer.attachmentId].price;
  if (offer.kind === 'weapon') return WEAPONS[offer.weaponId].price;
  return MAG_TIERS[offer.capacity].price;
}

export function gunNeedsAttachment(gun: GunData, id: AttachmentId): boolean {
  if (id === 'laser') return !gun.hasLaser;
  if (id === 'reflex') return !gun.hasReflex;
  return !gun.hasExtendedBarrel;
}

export function rollShopOffers(state: GameState): ShopOffer[] {
  const offers: ShopOffer[] = [];
  const repairNeeded = state.cartHp < state.maxCartHp;
  if (repairNeeded) {
    offers.push({ kind: 'repair' });
  }

  const upgradePool: ShopOffer[] = [];
  const upgradeKeys: Array<Exclude<UpgradeId, 'repair'>> = [
    'cartHp',
    'playerHp',
    'leftLantern',
    'rightLantern',
  ];
  for (const id of upgradeKeys) {
    if (state.upgrades[id] < UPGRADES[id].maxLevel) {
      upgradePool.push({ kind: 'upgrade', upgradeId: id });
    }
  }

  const attachPool: ShopOffer[] = [];
  for (const attId of ['laser', 'reflex', 'barrel'] as const) {
    if (state.guns.some((g) => gunNeedsAttachment(g, attId))) {
      attachPool.push({ kind: 'attachment', attachmentId: attId });
    }
  }

  const ownedWeapons = new Set(state.guns.map((g) => g.weaponId));
  const weaponPool: ShopOffer[] = WEAPON_ORDER.filter(
    (w) => !ownedWeapons.has(w),
  ).map((weaponId) => ({ kind: 'weapon', weaponId }));

  const magPool: Array<Extract<ShopOffer, { kind: 'magazine' }>> = [
    { kind: 'magazine', capacity: 10 },
    { kind: 'magazine', capacity: 20 },
    { kind: 'magazine', capacity: 30 },
    { kind: 'magazine', capacity: 50 },
    { kind: 'magazine', capacity: 100 },
  ];

  // Guarantee at least 1 unowned gun offer if slots allow so new weapons surface quickly
  if (weaponPool.length > 0 && offers.length < 4) {
    const pickIdx = Math.floor(Math.random() * weaponPool.length);
    offers.push(weaponPool.splice(pickIdx, 1)[0]);
  }

  // Combine remaining pools (max 2 mags per truck visit)
  const combined: ShopOffer[] = [...upgradePool, ...attachPool, ...weaponPool];
  const shuffledMags = [...magPool].sort(() => Math.random() - 0.5).slice(0, 2);
  combined.push(...shuffledMags);

  for (let i = combined.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }

  for (let i = 0; i < combined.length && offers.length < 4; i++) {
    offers.push(combined[i]);
  }
  for (let i = 0; i < magPool.length && offers.length < 4; i++) {
    if (
      !offers.some(
        (o) => o.kind === 'magazine' && o.capacity === magPool[i].capacity,
      )
    ) {
      offers.push(magPool[i]);
    }
  }

  return offers;
}

export function buildHudSnapshot(state: GameState): HudSnapshot {
  const remainingAlive = state.zombies.filter((z) => z.state !== 'dying').length;
  const unspawned = Math.max(0, state.waveTotalZombies - state.waveSpawnedZombies);
  const primaryGun = getPrimaryGun(state);
  const loadedMag = primaryGun ? getLoadedMagForGun(state, primaryGun) : undefined;
  const currentAmmo = state.inVR ? (loadedMag?.ammo ?? 0) : state.magSize;
  const currentMax = state.inVR ? (loadedMag?.maxAmmo ?? state.magSize) : state.magSize;

  return {
    phase: state.phase,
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
    infiniteAmmo: !state.inVR,
    isReloading: state.isReloading,
    reloadProgress: 0,
    upgrades: { ...state.upgrades },
    weaponName: WEAPONS[primaryGun?.weaponId ?? 'pistol'].name,
    damagePerShot: getEffectiveDamage(state),
    hasLaser: Boolean(primaryGun?.hasLaser),
    hasReflex: Boolean(primaryGun?.hasReflex),
    hasExtendedBarrel: Boolean(primaryGun?.hasExtendedBarrel),
    hitMarkerKind: state.hitMarker.timer > 0 ? state.hitMarker.kind : null,
    hoveredPrompt: state.hoveredPrompt,
    cartDamageFlash: state.cartHitFlashTimer > 0,
    muted: state.muted,
    inVR: state.inVR,
    pointerLocked: state.pointerLocked,
    driveProgress:
      state.phase === 'driving'
        ? Math.min(1, state.driveTimer / CART_CONFIG.driveDuration)
        : 0,
  };
}
