import {
  AMMO_TYPES,
  ATTACHMENTS,
  AmmoTypeId,
  AttachmentId,
  CART_CONFIG,
  DEPLOYABLE_ORDER,
  DEPLOYABLES,
  DeployableId,
  LANTERN_FOG_SCALES,
  MAG_CAPACITIES,
  MAG_TIERS,
  MagCapacity,
  RARITY_WEIGHTS,
  Rarity,
  SPECIAL_AMMO_ORDER,
  SpecialAmmoId,
  UPGRADES,
  UpgradeId,
  WEAPON_ORDER,
  WEAPONS,
  WeaponId,
  ZombieTypeId,
} from './config';

export type GamePhase = 'title' | 'wave' | 'shop' | 'driving' | 'gameover';

export type ZombieSide = 'left' | 'right' | 'front';
export type CartDefenseSide = 'left' | 'right' | 'front';
export type PedestalId = 'front' | 'left' | 'right';
export type RackSlot = 'rack-0' | 'rack-1' | 'rack-2';

export type BeltMagSlot = 'belt-0' | 'belt-1' | 'belt-2';
export type HolsterSlot = 'holster-left' | 'holster-right';
export type HandSide = 'hand-left' | 'hand-right';

export type GunLocation = HandSide | HolsterSlot | RackSlot | 'scrap';
export type MagLocation =
  | HandSide
  | BeltMagSlot
  | 'gun'
  | 'ammobox'
  | 'ammobox-incendiary'
  | 'ammobox-ap'
  | 'ammobox-shock'
  | 'scrap';
export type { AmmoTypeId, DeployableId };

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

export type ShopOffer =
  | { kind: 'repair' }
  | { kind: 'upgrade'; upgradeId: Exclude<UpgradeId, 'repair'> }
  | { kind: 'attachment'; attachmentId: AttachmentId }
  | { kind: 'weapon'; weaponId: WeaponId }
  | { kind: 'magazine'; capacity: MagCapacity }
  | { kind: 'ammoCrate'; ammoType: AmmoTypeId }
  | { kind: 'deployable'; deployableId: DeployableId };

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
  burnTimer: number;
  burnTickTimer: number;
  slowTimer: number;
  stopDist: number;
  burstRemaining: number;
  burstTimer: number;
  muzzleFlashTimer: number;
}

export interface UpgradeLevels {
  repair: number;
  playerHp: number;
  lantern: number;
}

export interface GameState {
  phase: GamePhase;
  playerCount: 1 | 2 | 3 | 4;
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
  standardAmmo: number;
  specialAmmo: Record<SpecialAmmoId, number>;
  specialAmmoSlots: [SpecialAmmoId | null, SpecialAmmoId | null];
  desktopAmmoType: AmmoTypeId;
  heldDeployables: Record<HandSide, DeployableId | null>;
  pedestals: Record<PedestalId, { hasSpotlight: boolean }>;
  cartArmor: Record<CartDefenseSide, ArmorPlateState>;
  cartSpikes: Record<CartDefenseSide, SpikesState>;
  guns: GunData[];
  nextGunId: number;
  activeGunId: number;
  magazines: MagazineData[];
  nextMagId: number;
  shopOffers: ShopOffer[];
  soldOffers: boolean[];
  truckSide: Exclude<ZombieSide, 'front'>;
  truckDispatched: boolean;
  zombies: ZombieData[];
  nextZombieId: number;
  waveTotalZombies: number;
  waveSpawnedZombies: number;
  waveSpawnTimer: number;
  driveTimer: number;
  driveSpeed: number;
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
        hasFlashlight: false,
        hasBayonet: false,
        hasQuickMag: false,
        cooldownTimer: 0,
        burstRemaining: 0,
        burstTimer: 0,
        meleeCooldown: 0,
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
    playerCount: 1,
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
      playerHp: 0,
      lantern: 0,
    },
    standardAmmo: 500,
    specialAmmo: {
      incendiary: 0,
      ap: 0,
      shock: 0,
    },
    specialAmmoSlots: [null, null],
    desktopAmmoType: 'standard',
    heldDeployables: {
      'hand-left': null,
      'hand-right': null,
    },
    pedestals: {
      front: { hasSpotlight: false },
      left: { hasSpotlight: false },
      right: { hasSpotlight: false },
    },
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
    !state.heldDeployables[hand]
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

export function getFirstFreeMagSlot(state: GameState): BeltMagSlot | 'ammobox' | null {
  for (const slot of ['belt-0', 'belt-1', 'belt-2', 'ammobox'] as const) {
    if (!getMagAtLocation(state, slot)) {
      return slot;
    }
  }
  return null;
}

export function getFirstFreeRackSlot(state: GameState): RackSlot | null {
  for (const slot of ['rack-0', 'rack-1', 'rack-2'] as const) {
    if (!getGunAtLocation(state, slot)) return slot;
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
  if (offer.kind === 'ammoCrate') return AMMO_TYPES[offer.ammoType].price;
  if (offer.kind === 'deployable') return DEPLOYABLES[offer.deployableId].price;
  return MAG_TIERS[offer.capacity].price;
}

export function getOfferRarity(offer: ShopOffer): Rarity {
  if (offer.kind === 'repair') return UPGRADES.repair.rarity;
  if (offer.kind === 'upgrade') return UPGRADES[offer.upgradeId].rarity;
  if (offer.kind === 'attachment') return ATTACHMENTS[offer.attachmentId].rarity;
  if (offer.kind === 'weapon') return WEAPONS[offer.weaponId].rarity;
  if (offer.kind === 'ammoCrate') return AMMO_TYPES[offer.ammoType].rarity;
  if (offer.kind === 'deployable') return DEPLOYABLES[offer.deployableId].rarity;
  return MAG_TIERS[offer.capacity].rarity;
}

export function gunNeedsAttachment(gun: GunData, id: AttachmentId): boolean {
  if (WEAPONS[gun.weaponId].isMelee) return false;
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

  interface WeightedCandidate {
    offer: ShopOffer;
    weight: number;
  }

  const candidates: WeightedCandidate[] = [];

  const upgradeKeys: Array<Exclude<UpgradeId, 'repair'>> = [
    'playerHp',
    'lantern',
  ];
  for (const id of upgradeKeys) {
    if (state.upgrades[id] < UPGRADES[id].maxLevel) {
      candidates.push({
        offer: { kind: 'upgrade', upgradeId: id },
        weight: RARITY_WEIGHTS[UPGRADES[id].rarity],
      });
    }
  }

  // Holdable deployables (floodlight, lightArmor, heavyArmor, spikes)
  for (const depId of DEPLOYABLE_ORDER) {
    candidates.push({
      offer: { kind: 'deployable', deployableId: depId },
      weight: RARITY_WEIGHTS[DEPLOYABLES[depId].rarity],
    });
  }

  for (const attId of [
    'laser',
    'reflex',
    'barrel',
    'flashlight',
    'bayonet',
    'quickMag',
  ] as const) {
    if (state.guns.some((g) => gunNeedsAttachment(g, attId))) {
      candidates.push({
        offer: { kind: 'attachment', attachmentId: attId },
        weight: RARITY_WEIGHTS[ATTACHMENTS[attId].rarity],
      });
    }
  }

  // Standard 500-round ammo box is always eligible to appear in the trader
  candidates.push({
    offer: { kind: 'ammoCrate', ammoType: 'standard' },
    weight: RARITY_WEIGHTS[AMMO_TYPES.standard.rarity],
  });

  const activeSpecialSlots = state.specialAmmoSlots.filter(Boolean).length;
  for (const ammoType of SPECIAL_AMMO_ORDER) {
    // Only offer ammo types already on shelf OR if one of the 2 special slots is open
    if (activeSpecialSlots < 2 || state.specialAmmoSlots.includes(ammoType)) {
      candidates.push({
        offer: { kind: 'ammoCrate', ammoType },
        weight: RARITY_WEIGHTS[AMMO_TYPES[ammoType].rarity],
      });
    }
  }

  // Include all weapons; owned weapons spawn significantly less often (0.2x weight)
  const ownedWeapons = new Set(state.guns.map((g) => g.weaponId));
  for (const weaponId of WEAPON_ORDER) {
    const baseWeight = RARITY_WEIGHTS[WEAPONS[weaponId].rarity];
    candidates.push({
      offer: { kind: 'weapon', weaponId },
      weight: ownedWeapons.has(weaponId) ? baseWeight * 0.2 : baseWeight,
    });
  }

  for (const cap of MAG_CAPACITIES) {
    candidates.push({
      offer: { kind: 'magazine', capacity: cap },
      weight: MAG_TIERS[cap].spawnWeight,
    });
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

  // Guarantee an unowned weapon offer whenever the player still only has 1 gun
  if (state.guns.length === 1 && offers.length < 4) {
    const unownedWeapons = candidates.filter(
      (c) => c.offer.kind === 'weapon' && !ownedWeapons.has(c.offer.weaponId),
    );
    if (unownedWeapons.length > 0) {
      const chosen = pickWeighted(unownedWeapons);
      offers.push(chosen.offer);
      const removeIdx = candidates.indexOf(chosen);
      if (removeIdx >= 0) {
        candidates.splice(removeIdx, 1);
      }
    }
  }

  let magCount = 0;
  while (offers.length < 4 && candidates.length > 0) {
    const eligible = candidates.filter(
      (c) => !(c.offer.kind === 'magazine' && magCount >= 2),
    );
    if (eligible.length === 0) break;

    const chosen = pickWeighted(eligible);
    offers.push(chosen.offer);
    if (chosen.offer.kind === 'magazine') {
      magCount += 1;
    }
    const removeIdx = candidates.indexOf(chosen);
    if (removeIdx >= 0) {
      candidates.splice(removeIdx, 1);
    }
  }

  return offers;
}

export function buildHudSnapshot(state: GameState): HudSnapshot {
  const remainingAlive = state.zombies.filter((z) => z.state !== 'dying').length;
  const unspawned = Math.max(0, state.waveTotalZombies - state.waveSpawnedZombies);
  const primaryGun = getPrimaryGun(state);
  const loadedMag = primaryGun ? getLoadedMagForGun(state, primaryGun) : undefined;
  const activeAmmoType: AmmoTypeId = state.inVR
    ? (loadedMag?.ammoType ?? 'standard')
    : state.desktopAmmoType;
  const currentAmmo = state.inVR ? (loadedMag?.ammo ?? 0) : state.magSize;
  const currentMax = state.inVR ? (loadedMag?.maxAmmo ?? state.magSize) : state.magSize;
  const specialReserve =
    activeAmmoType === 'standard'
      ? state.standardAmmo
      : state.specialAmmo[activeAmmoType];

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
    ammoType: activeAmmoType,
    specialAmmoReserve: specialReserve,
    infiniteAmmo: false,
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
  };
}
