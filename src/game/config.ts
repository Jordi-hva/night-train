import * as THREE from 'three';

export type WeaponId =
  | 'pistol'
  | 'smg'
  | 'carbine'
  | 'rifle'
  | 'lmg'
  | 'sniper'
  | 'shotgun'
  | 'knife'
  | 'spear'
  | 'sword';

export type Rarity = 'common' | 'rare' | 'veryRare';

export const RARITY_WEIGHTS: Record<Rarity, number> = {
  common: 10,
  rare: 4,
  veryRare: 1.5,
};

export const RARITY_LABELS: Record<Rarity, string> = {
  common: 'COMMON',
  rare: 'RARE',
  veryRare: 'VERY RARE',
};

export const RARITY_COLORS: Record<Rarity, string> = {
  common: '#94a3b8',
  rare: '#38bdf8',
  veryRare: '#c084fc',
};

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  shortLabel: string;
  description: string;
  price: number;
  scrapRefund: number;
  rarity: Rarity;
  baseDamage: number;
  headshotMultiplier: number;
  fireInterval: number;
  burstCount?: number;
  burstInterval?: number;
  pellets: number;
  ammoPerShot?: number;
  spread: number;
  auto: boolean;
  range: number;
  magSize: number;
  reloadTime: number;
  isMelee?: boolean;
  meleeDamage?: number;
  meleeHeadDamage?: number;
  meleeRangeVR?: number;
  meleeRangePC?: number;
  meleeCooldown?: number;
}

export const WEAPON_ORDER: WeaponId[] = [
  'pistol',
  'smg',
  'carbine',
  'rifle',
  'lmg',
  'sniper',
  'shotgun',
  'knife',
  'spear',
  'sword',
];

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  pistol: {
    id: 'pistol',
    name: 'Service Pistol',
    shortLabel: 'PST',
    description: '5 DMG · Semi · Med spread',
    price: 1,
    scrapRefund: 15,
    rarity: 'common',
    baseDamage: 5,
    headshotMultiplier: 2.0,
    fireInterval: 0.045,
    pellets: 1,
    spread: 0.022,
    auto: false,
    range: 64,
    magSize: 10,
    reloadTime: 1.0,
  },
  smg: {
    id: 'smg',
    name: 'SMG',
    shortLabel: 'SMG',
    description: '4 DMG · Full Auto · High ROF',
    price: 1,
    scrapRefund: 30,
    rarity: 'rare',
    baseDamage: 4,
    headshotMultiplier: 2.0,
    fireInterval: 0.085,
    pellets: 1,
    spread: 0.048,
    auto: true,
    range: 48,
    magSize: 10,
    reloadTime: 1.0,
  },
  carbine: {
    id: 'carbine',
    name: 'Burst Carbine',
    shortLabel: 'CBR',
    description: '7 DMG · 3-Rd Burst · Tight',
    price: 1,
    scrapRefund: 35,
    rarity: 'rare',
    baseDamage: 7,
    headshotMultiplier: 2.0,
    fireInterval: 0.36,
    burstCount: 3,
    burstInterval: 0.068,
    pellets: 1,
    spread: 0.015,
    auto: false,
    range: 72,
    magSize: 10,
    reloadTime: 1.0,
  },
  rifle: {
    id: 'rifle',
    name: 'Assault Rifle',
    shortLabel: 'AR',
    description: '8 DMG · Full Auto · Balanced',
    price: 1,
    scrapRefund: 45,
    rarity: 'veryRare',
    baseDamage: 8,
    headshotMultiplier: 2.0,
    fireInterval: 0.14,
    pellets: 1,
    spread: 0.022,
    auto: true,
    range: 68,
    magSize: 10,
    reloadTime: 1.0,
  },
  lmg: {
    id: 'lmg',
    name: 'LMG',
    shortLabel: 'LMG',
    description: '10 DMG · Full Auto · Heavy',
    price: 1,
    scrapRefund: 60,
    rarity: 'veryRare',
    baseDamage: 10,
    headshotMultiplier: 2.0,
    fireInterval: 0.22,
    pellets: 1,
    spread: 0.041,
    auto: true,
    range: 60,
    magSize: 10,
    reloadTime: 1.0,
  },
  sniper: {
    id: 'sniper',
    name: 'Sniper Rifle',
    shortLabel: 'SNP',
    description: '25 DMG · Bolt · Pinpoint',
    price: 1,
    scrapRefund: 40,
    rarity: 'rare',
    baseDamage: 25,
    headshotMultiplier: 2.0,
    fireInterval: 1.04,
    pellets: 1,
    spread: 0,
    auto: false,
    range: 95,
    magSize: 10,
    reloadTime: 1.0,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Shotgun',
    shortLabel: 'SHG',
    description: '10x5 DMG · 5 ammo · Rapid',
    price: 1,
    scrapRefund: 25,
    rarity: 'common',
    baseDamage: 5,
    headshotMultiplier: 2.0,
    fireInterval: 0.045,
    pellets: 10,
    ammoPerShot: 5,
    spread: 0.056,
    auto: false,
    range: 38,
    magSize: 10,
    reloadTime: 1.0,
  },
  knife: {
    id: 'knife',
    name: 'Combat Knife',
    shortLabel: 'KNF',
    description: '12 DMG · Short · Fast Melee',
    price: 1,
    scrapRefund: 15,
    rarity: 'common',
    baseDamage: 12,
    headshotMultiplier: 1.67,
    fireInterval: 0.3,
    pellets: 0,
    spread: 0,
    auto: false,
    range: 2,
    magSize: 0,
    reloadTime: 0,
    isMelee: true,
    meleeDamage: 12,
    meleeHeadDamage: 20,
    meleeRangeVR: 0.72,
    meleeRangePC: 1.9,
    meleeCooldown: 0.3,
  },
  spear: {
    id: 'spear',
    name: 'Spear',
    shortLabel: 'SPR',
    description: '20 DMG · Long Reach · Melee',
    price: 1,
    scrapRefund: 35,
    rarity: 'rare',
    baseDamage: 20,
    headshotMultiplier: 1.6,
    fireInterval: 0.48,
    pellets: 0,
    spread: 0,
    auto: false,
    range: 3.5,
    magSize: 0,
    reloadTime: 0,
    isMelee: true,
    meleeDamage: 20,
    meleeHeadDamage: 32,
    meleeRangeVR: 1.85,
    meleeRangePC: 3.4,
    meleeCooldown: 0.48,
  },
  sword: {
    id: 'sword',
    name: 'Broad Sword',
    shortLabel: 'SWD',
    description: '34 DMG · Med Reach · High DMG',
    price: 1,
    scrapRefund: 40,
    rarity: 'rare',
    baseDamage: 34,
    headshotMultiplier: 1.53,
    fireInterval: 0.4,
    pellets: 0,
    spread: 0,
    auto: false,
    range: 2.8,
    magSize: 0,
    reloadTime: 0,
    isMelee: true,
    meleeDamage: 34,
    meleeHeadDamage: 52,
    meleeRangeVR: 1.25,
    meleeRangePC: 2.6,
    meleeCooldown: 0.4,
  },
};

export type ZombieTypeId =
  | 'shambler'
  | 'runner'
  | 'brute'
  | 'giant'
  | 'police'
  | 'soldier';

export function getBaselineZombieHp(playerCount: 1 | 2 | 3 | 4 = 1): number {
  return 10 + (playerCount - 1) * 5;
}

export interface ZombieTypeConfig {
  id: ZombieTypeId;
  label: string;
  hpMultiplier: number; // Scaled by baseline zombie HP (10/15/20/25 for 1–4 players)
  speed: number;
  damage: number;
  attackCooldown: number;
  headshotBonus: number;
  scale: number;
  skinColor: number;
  shirtColor: number;
  pantsColor: number;
  bodyDamageMultiplier?: number;
  headDamageMultiplier?: number;
  rangedMinDist?: number;
  rangedMaxDist?: number;
  burstCount?: number;
  burstInterval?: number;
  playerHitChance?: number;
  cartHitChance?: number;
  bulletDamage?: number;
}

export const ZOMBIE_TYPES: Record<ZombieTypeId, ZombieTypeConfig> = {
  shambler: {
    id: 'shambler',
    label: 'Shambler',
    hpMultiplier: 1.0,
    speed: 1.85,
    damage: 8,
    attackCooldown: 1.35,
    headshotBonus: 5,
    scale: 1.0,
    skinColor: 0x739c67,
    shirtColor: 0x3b4d63,
    pantsColor: 0x252b36,
  },
  runner: {
    id: 'runner',
    label: 'Runner',
    hpMultiplier: 1.0,
    speed: 2.75,
    damage: 6,
    attackCooldown: 0.95,
    headshotBonus: 6,
    scale: 0.92,
    skinColor: 0x8ca860,
    shirtColor: 0x7c3434,
    pantsColor: 0x28242b,
  },
  brute: {
    id: 'brute',
    label: 'Brute',
    hpMultiplier: 2.0,
    speed: 1.3,
    damage: 14,
    attackCooldown: 1.7,
    headshotBonus: 10,
    scale: 1.24,
    skinColor: 0x567350,
    shirtColor: 0x453b52,
    pantsColor: 0x1d1f26,
  },
  giant: {
    id: 'giant',
    label: 'Giant',
    hpMultiplier: 10.0,
    speed: 0.9,
    damage: 24,
    attackCooldown: 2.1,
    headshotBonus: 25,
    scale: 2.0,
    skinColor: 0x496144,
    shirtColor: 0x2b2d38,
    pantsColor: 0x191b22,
  },
  police: {
    id: 'police',
    label: 'Officer',
    hpMultiplier: 2.0,
    speed: 1.75,
    damage: 7,
    attackCooldown: 1.85,
    headshotBonus: 10,
    scale: 1.02,
    skinColor: 0x76936a,
    shirtColor: 0x1e3a5f,
    pantsColor: 0x111f33,
    bodyDamageMultiplier: 0.5,
    headDamageMultiplier: 1.0, // Police cap is purely visual
    rangedMinDist: 3.0,
    rangedMaxDist: 5.0,
    burstCount: 1,
    playerHitChance: 0.1,
    cartHitChance: 0.2,
    bulletDamage: 6,
  },
  soldier: {
    id: 'soldier',
    label: 'Soldier',
    hpMultiplier: 2.5,
    speed: 1.55,
    damage: 9,
    attackCooldown: 2.4,
    headshotBonus: 12,
    scale: 1.06,
    skinColor: 0x6b8558,
    shirtColor: 0x3f4f36,
    pantsColor: 0x2a3324,
    bodyDamageMultiplier: 0.5,
    headDamageMultiplier: 0.5, // Helmet halves head damage too
    rangedMinDist: 5.0,
    rangedMaxDist: 8.0,
    burstCount: 3,
    burstInterval: 0.12,
    playerHitChance: 0.1,
    cartHitChance: 0.2,
    bulletDamage: 6,
  },
};

export type MagCapacity = 10 | 20 | 30 | 50 | 100;

export interface MagTierConfig {
  capacity: MagCapacity;
  label: string;
  price: number;
  rarity: Rarity;
  spawnWeight: number;
  scrapRefund: number;
}

export const MAG_TIERS: Record<MagCapacity, MagTierConfig> = {
  10: { capacity: 10, label: '10-Rd Mag', price: 1, rarity: 'common', spawnWeight: 0, scrapRefund: 5 },
  20: { capacity: 20, label: '20-Rd Mag', price: 1, rarity: 'common', spawnWeight: 20, scrapRefund: 11 },
  30: { capacity: 30, label: '30-Rd Long', price: 1, rarity: 'common', spawnWeight: 8, scrapRefund: 18 },
  50: { capacity: 50, label: '50-Rd Drum', price: 1, rarity: 'veryRare', spawnWeight: 2.5, scrapRefund: 32 },
  100: { capacity: 100, label: '100-Rd Double', price: 1, rarity: 'veryRare', spawnWeight: 1.5, scrapRefund: 64 },
};

// Trader only sells 20, 30, 50, and 100 round magazines (10-rd is starter-only)
export const MAG_CAPACITIES: MagCapacity[] = [20, 30, 50, 100];

export type AttachmentId =
  | 'laser'
  | 'reflex'
  | 'barrel'
  | 'flashlight'
  | 'bayonet'
  | 'quickMag';

export interface AttachmentConfig {
  id: AttachmentId;
  label: string;
  description: string;
  price: number;
  rarity: Rarity;
}

export const ATTACHMENTS: Record<AttachmentId, AttachmentConfig> = {
  laser: {
    id: 'laser',
    label: 'Red Laser',
    description: 'Red aim beam on gun',
    price: 1,
    rarity: 'rare',
  },
  reflex: {
    id: 'reflex',
    label: 'Reflex Sight',
    description: 'Bigger optic · -35% spread',
    price: 1,
    rarity: 'rare',
  },
  barrel: {
    id: 'barrel',
    label: 'Extended Barrel',
    description: '+25% Weapon DMG',
    price: 1,
    rarity: 'rare',
  },
  flashlight: {
    id: 'flashlight',
    label: 'Flashlight',
    description: 'Cuts fog where aimed',
    price: 1,
    rarity: 'rare',
  },
  bayonet: {
    id: 'bayonet',
    label: 'Bayonet',
    description: '14 DMG close melee jab',
    price: 1,
    rarity: 'rare',
  },
  quickMag: {
    id: 'quickMag',
    label: 'Quick-Eject Well',
    description: '1-hand belt mag swap',
    price: 1,
    rarity: 'rare',
  },
};

export type AmmoTypeId = 'standard' | 'incendiary' | 'ap' | 'shock';

export type SpecialAmmoId = Exclude<AmmoTypeId, 'standard'>;

export const SPECIAL_AMMO_ORDER: SpecialAmmoId[] = ['incendiary', 'ap', 'shock'];

export interface AmmoTypeConfig {
  id: AmmoTypeId;
  label: string;
  shortLabel: string;
  description: string;
  price: number;
  crateRounds: number;
  rarity: Rarity;
  bulletColor: number;
  tracerColor: number;
  crateColor: number;
}

export const AMMO_TYPES: Record<AmmoTypeId, AmmoTypeConfig> = {
  standard: {
    id: 'standard',
    label: 'Standard Ammo Box',
    shortLabel: 'STD',
    description: '500 rds · Standard rounds',
    price: 1,
    crateRounds: 500,
    rarity: 'common',
    bulletColor: 0xfacc15,
    tracerColor: 0xffe999,
    crateColor: 0x4a5b3c,
  },
  incendiary: {
    id: 'incendiary',
    label: 'Incendiary Box',
    shortLabel: 'INC',
    description: '200 rds · Burns 2.5 DMG/s',
    price: 1,
    crateRounds: 200,
    rarity: 'rare',
    bulletColor: 0xff3b30,
    tracerColor: 0xff5a36,
    crateColor: 0x7c2d12,
  },
  ap: {
    id: 'ap',
    label: 'AP Rounds Box',
    shortLabel: 'AP',
    description: '200 rds · Pierces 2 · +40% Brute',
    price: 1,
    crateRounds: 200,
    rarity: 'veryRare',
    bulletColor: 0xf1f5f9,
    tracerColor: 0xf8fafc,
    crateColor: 0x334155,
  },
  shock: {
    id: 'shock',
    label: 'Shock Rounds Box',
    shortLabel: 'SHK',
    description: '200 rds · Slows 60% (2.2s)',
    price: 1,
    crateRounds: 200,
    rarity: 'rare',
    bulletColor: 0x00d9ff,
    tracerColor: 0x38bdf8,
    crateColor: 0x0c4a6e,
  },
};

export const LIGHT_ARMOR_HP = 100;
export const HEAVY_ARMOR_HP = 300;
export const SPIKES_MAX_HP = 50;
export const SPIKES_DAMAGE = 5;
export const SPIKES_SELF_DAMAGE = 1;

export type DeployableId = 'spotlight' | 'lightArmor' | 'heavyArmor' | 'spikes';

export interface DeployableConfig {
  id: DeployableId;
  label: string;
  description: string;
  price: number;
  rarity: Rarity;
}

export const DEPLOYABLE_ORDER: DeployableId[] = [
  'spotlight',
  'lightArmor',
  'heavyArmor',
  'spikes',
];

export const DEPLOYABLES: Record<DeployableId, DeployableConfig> = {
  spotlight: {
    id: 'spotlight',
    label: 'Spotlight',
    description: 'Narrow 65m · Auto-tracks',
    price: 1,
    rarity: 'rare',
  },
  lightArmor: {
    id: 'lightArmor',
    label: 'Light Armor',
    description: '100 HP · Left/Right/Front',
    price: 1,
    rarity: 'common',
  },
  heavyArmor: {
    id: 'heavyArmor',
    label: 'Heavy Armor',
    description: '300 HP · Replaces Light',
    price: 1,
    rarity: 'rare',
  },
  spikes: {
    id: 'spikes',
    label: 'Rail Spikes',
    description: '50 HP · 5 DMG per attack',
    price: 1,
    rarity: 'common',
  },
};

export type UpgradeId = 'repair' | 'playerHp' | 'lantern';

export interface UpgradeConfig {
  id: UpgradeId;
  label: string;
  description: string;
  baseCost: number;
  costMultiplier: number;
  maxLevel: number;
  rarity: Rarity;
}

export const UPGRADES: Record<UpgradeId, UpgradeConfig> = {
  repair: {
    id: 'repair',
    label: 'Repair Cart',
    description: 'Hull + Armor + Spikes ($1/HP)',
    baseCost: 1,
    costMultiplier: 1.0,
    maxLevel: 999,
    rarity: 'common',
  },
  playerHp: {
    id: 'playerHp',
    label: '+Armor Vest',
    description: '+25 Max Player HP',
    baseCost: 1,
    costMultiplier: 1.0,
    maxLevel: 6,
    rarity: 'common',
  },
  lantern: {
    id: 'lantern',
    label: 'Cart Lanterns',
    description: '+Sight all sides',
    baseCost: 1,
    costMultiplier: 1.0,
    maxLevel: 2,
    rarity: 'common',
  },
};

export const CART_CONFIG = {
  deckY: 0.9,
  deckThickness: 0.14,
  width: 2.4,
  length: 3.6,
  noseLength: 0.65,
  walkHalfX: 0.96,
  walkHalfZ: 1.48,
  railHeight: 0.82,
  eyeHeight: 1.62,
  maxCartHp: 200,
  maxPlayerHp: 100,
  zombieStopX: 1.34,
  zombieStopFrontZ: -2.52,
  spawnDistMin: 44,
  spawnDistMax: 51,
  driveDuration: 3.5,
  driveMaxSpeed: 24,
} as const;

export const AMMO_BOX_CONFIG = {
  localX: -0.14,
  localY: CART_CONFIG.deckY,
  localZ: 1.4,
  refillRate: 6.0, // fixed quick rounds per second
  interactRadius: 0.28,
} as const;

export const TRADER_CONFIG = {
  parkX: 2.72,
  parkZ: 0.05,
  entryOffsetZ: 22,
  exitDespawnZ: 42,
  arriveDuration: 2.8,
  openDuration: 0.65,
  departCloseDuration: 0.45,
  earlySpawnRemaining: 3,
  scrapInteractRadius: 0.3,
} as const;

export const BELT_CONFIG = {
  dropBelowHead: 0.56,
  yawThresholdRad: 0.62, // ~35 deg glance deadzone before belt follows
  yawDampSpeed: 7.0,
  magGrabRadius: 0.19,
  holsterGrabRadius: 0.25,
  gunMagWellRadius: 0.2,
  pedestalGrabRadius: 0.34,
  rackGrabRadius: 0.28,
  armorPlaceRadius: 0.52,
} as const;

export const COLORS = {
  skyFog: 0x060913,
  ground: 0x0c111e,
  ballast: 0x1a1e28,
  tieWood: 0x3a2b22,
  railSteel: 0x5c6678,
  pineDark: 0x0e1a18,
  poleWood: 0x2b241f,
  cartDeck: 0x4b382a,
  cartTrim: 0x2b313d,
  cartRail: 0x495366,
  lanternWarm: 0xffb347,
  lanternGlow: 0xffe099,
  throttleRed: 0xd93829,
  muzzleFlash: 0xffdf6b,
  tracer: 0xffe999,
  vrLaser: 0x58c4dd,
} as const;

// Extreme fog: close baseline visibility (~8-10m); unified lantern caps at Lv 2 (~22m); spotlight/flashlight cuts to 65m
export const FOG_DENSITY = 0.155;

export const LANTERN_FOG_SCALES = [1.0, 0.72, 0.5] as const;

export const MAX_FOG_BEAMS = 4;

export const FOG_UNIFORMS = {
  uFogScale: { value: 1.0 },
  uBeamOrigins: {
    value: [
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    ],
  },
  uBeamDirs: {
    value: [
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0, -1),
    ],
  },
  // x = cosOuter, y = cosInner, z = maxRange, w = boost (0 = inactive)
  uBeamParams: {
    value: [
      new THREE.Vector4(0.955, 0.98, 65, 0),
      new THREE.Vector4(0.955, 0.98, 65, 0),
      new THREE.Vector4(0.955, 0.98, 65, 0),
      new THREE.Vector4(0.955, 0.98, 65, 0),
    ],
  },
};

export function applyDirectionalFog(mat: THREE.Material): void {
  mat.customProgramCacheKey = () => 'nt-dir-fog-v3';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFogScale = FOG_UNIFORMS.uFogScale;
    shader.uniforms.uBeamOrigins = FOG_UNIFORMS.uBeamOrigins;
    shader.uniforms.uBeamDirs = FOG_UNIFORMS.uBeamDirs;
    shader.uniforms.uBeamParams = FOG_UNIFORMS.uBeamParams;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <fog_pars_vertex>',
        `#include <fog_pars_vertex>
        varying vec3 vNtWorldPos;`,
      )
      .replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
        vec4 ntWp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          ntWp = instanceMatrix * ntWp;
        #endif
        ntWp = modelMatrix * ntWp;
        vNtWorldPos = ntWp.xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <fog_pars_fragment>',
        `#include <fog_pars_fragment>
        uniform float uFogScale;
        uniform vec3 uBeamOrigins[4];
        uniform vec3 uBeamDirs[4];
        uniform vec4 uBeamParams[4];
        varying vec3 vNtWorldPos;`,
      )
      .replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
          float ntBeamBoost = 0.0;
          for (int i = 0; i < 4; i++) {
            float bStrength = uBeamParams[i].w;
            if (bStrength > 0.001) {
              vec3 ntToFrag = vNtWorldPos - uBeamOrigins[i];
              float ntDist = length(ntToFrag);
              float maxR = uBeamParams[i].z;
              if (ntDist > 0.1 && ntDist < maxR) {
                float ntCos = dot(ntToFrag / ntDist, uBeamDirs[i]);
                float ntCone = smoothstep(uBeamParams[i].x, uBeamParams[i].y, ntCos);
                float ntRange = 1.0 - smoothstep(maxR * 0.72, maxR, ntDist);
                ntBeamBoost = max(ntBeamBoost, ntCone * ntRange * bStrength);
              }
            }
          }
          float ntDensity = fogDensity * uFogScale * (1.0 - ntBeamBoost);
          float fogFactor = 1.0 - exp( - ntDensity * ntDensity * vFogDepth * vFogDepth );
          gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
        #endif`,
      );
  };
}

export function getWaveZombieCount(wave: number): number {
  return Math.round(5 + wave * 1.8);
}

export function getWaveSpawnInterval(wave: number): number {
  return Math.max(0.72, 1.65 - (wave - 1) * 0.08);
}

export function getWaveHpScale(wave: number): number {
  return Math.min(2.2, 1 + (wave - 1) * 0.08);
}

export function getWaveSpeedScale(wave: number): number {
  return Math.min(1.45, 1 + (wave - 1) * 0.045);
}

export function pickZombieTypeForWave(wave: number): ZombieTypeId {
  const r = Math.random();
  // Very rare specialized job zombies in later waves
  if (wave >= 8 && r < 0.05) {
    return 'soldier';
  }
  if (wave >= 6 && r < 0.12) {
    return 'police';
  }
  if (wave >= 5 && r < 0.21) {
    return 'giant';
  }
  if (wave >= 3 && r < 0.39) {
    return 'brute';
  }
  if (wave >= 2 && r < 0.62) {
    return 'runner';
  }
  return 'shambler';
}
