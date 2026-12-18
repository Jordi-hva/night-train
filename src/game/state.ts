import {
  CART_CONFIG,
  LANTERN_FOG_SCALES,
  UPGRADES,
  UpgradeId,
  WEAPONS,
  ZombieTypeId,
} from './config';

export type GamePhase = 'title' | 'wave' | 'shop' | 'driving' | 'gameover';

export type ZombieSide = 'left' | 'right';

export type BeltMagSlot = 'belt-0' | 'belt-1' | 'belt-2';
export type HolsterSlot = 'holster-left' | 'holster-right';
export type HandSide = 'hand-left' | 'hand-right';

export type GunLocation = HandSide | HolsterSlot;
export type MagLocation = HandSide | BeltMagSlot | 'gun' | 'ammobox';
export type AmmoTypeId = 'standard';

export interface MagazineData {
  id: number;
  ammo: number;
  maxAmmo: number;
  ammoType: AmmoTypeId;
  location: MagLocation;
  refillAccum: number;
}

export interface GunData {
  id: number;
  location: GunLocation;
  loadedMagId: number | null;
}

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
  damage: number;
  fireRate: number;
  magSize: number;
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
  magazines: MagazineData[];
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
  upgradeCosts: Record<UpgradeId, number>;
  damagePerShot: number;
  fireRateRps: number;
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
  magazines: MagazineData[];
} {
  const clipSize = WEAPONS.pistol.magSize;
  return {
    guns: [
      {
        id: 1,
        location: 'hand-right',
        loadedMagId: 1,
      },
    ],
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
      damage: 0,
      fireRate: 0,
      magSize: 0,
      leftLantern: 0,
      rightLantern: 0,
    },
    guns: loadout.guns,
    magazines: loadout.magazines,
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
  return state.guns[0];
}

export function getGunInHand(state: GameState, hand: HandSide): GunData | undefined {
  return state.guns.find((g) => g.location === hand);
}

export function getGunInHolster(state: GameState, slot: HolsterSlot): GunData | undefined {
  return state.guns.find((g) => g.location === slot);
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

export function getEffectiveDamage(state: GameState): number {
  return WEAPONS.pistol.baseDamage + state.upgrades.damage * 8;
}

export function getEffectiveFireInterval(state: GameState): number {
  return WEAPONS.pistol.fireInterval * Math.pow(0.86, state.upgrades.fireRate);
}

export function getEffectiveMagSize(state: GameState): number {
  return WEAPONS.pistol.magSize + state.upgrades.magSize * 4;
}

export function getLanternFogScale(level: number): number {
  const idx = Math.max(0, Math.min(LANTERN_FOG_SCALES.length - 1, level));
  return LANTERN_FOG_SCALES[idx];
}

export function getUpgradeCost(state: GameState, id: UpgradeId): number {
  const cfg = UPGRADES[id];
  const lvl = state.upgrades[id];
  return Math.round((cfg.baseCost * Math.pow(cfg.costMultiplier, lvl)) / 5) * 5;
}

export function buildHudSnapshot(state: GameState): HudSnapshot {
  const remainingAlive = state.zombies.filter((z) => z.state !== 'dying').length;
  const unspawned = Math.max(0, state.waveTotalZombies - state.waveSpawnedZombies);
  const fireInterval = getEffectiveFireInterval(state);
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
    reloadProgress:
      state.isReloading && state.reloadDuration > 0
        ? Math.min(1, 1 - state.reloadTimer / state.reloadDuration)
        : 0,
    upgrades: { ...state.upgrades },
    upgradeCosts: {
      repair: getUpgradeCost(state, 'repair'),
      damage: getUpgradeCost(state, 'damage'),
      fireRate: getUpgradeCost(state, 'fireRate'),
      magSize: getUpgradeCost(state, 'magSize'),
      leftLantern: getUpgradeCost(state, 'leftLantern'),
      rightLantern: getUpgradeCost(state, 'rightLantern'),
    },
    damagePerShot: getEffectiveDamage(state),
    fireRateRps: Number((1 / fireInterval).toFixed(1)),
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
