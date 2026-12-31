import * as THREE from 'three';

export type WeaponId =
  | 'pistol'
  | 'revolver'
  | 'smg'
  | 'carbine'
  | 'rifle'
  | 'lmg'
  | 'minigun'
  | 'sniper'
  | 'shotgun'
  | 'knife'
  | 'spear'
  | 'sword'
  | 'chainsaw';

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

export interface TurretWeaponStats {
  range: number; // Max distance (m) at which the turret starts engaging
  fireInterval: number; // Seconds between shots/bursts on the turret
  hitChance: number; // Base chance (0..1) each shot hits the target
  headshotChance: number; // Chance (0..1) a hit lands on the head
  spread: number; // Visual/miss spread offset (radians) for tracers
}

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
  usesInternalCylinder?: boolean;
  onlySightAttachment?: boolean;
  noBayonet?: boolean;
  spinUpTime?: number;
  spinDownTime?: number;
  stationOnly?: boolean;
  turret?: TurretWeaponStats;
}

export const WEAPON_ORDER: WeaponId[] = [
  'pistol',
  'revolver',
  'smg',
  'carbine',
  'rifle',
  'lmg',
  'minigun',
  'sniper',
  'shotgun',
  'knife',
  'spear',
  'sword',
  'chainsaw',
];

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  pistol: {
    id: 'pistol',
    name: 'Service Pistol',
    shortLabel: 'PST',
    description: '5 DMG · Semi · Med spread',
    price: 60,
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
    turret: {
      range: 24,
      fireInterval: 0.34,
      hitChance: 0.72,
      headshotChance: 0.14,
      spread: 0.032,
    },
  },
  revolver: {
    id: 'revolver',
    name: 'Revolver',
    shortLabel: 'REV',
    description: '9 DMG · 6-Shot · Box Reload',
    price: 75,
    scrapRefund: 25,
    rarity: 'common',
    baseDamage: 9,
    headshotMultiplier: 2.0,
    fireInterval: 1 / 3,
    pellets: 1,
    spread: 0.011,
    auto: false,
    range: 70,
    magSize: 6,
    reloadTime: 1.4,
    usesInternalCylinder: true,
    onlySightAttachment: true,
    stationOnly: true,
  },
  smg: {
    id: 'smg',
    name: 'SMG',
    shortLabel: 'SMG',
    description: '4 DMG · Full Auto · High ROF',
    price: 150,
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
    turret: {
      range: 18,
      fireInterval: 0.105,
      hitChance: 0.56,
      headshotChance: 0.06,
      spread: 0.068,
    },
  },
  carbine: {
    id: 'carbine',
    name: 'Burst Carbine',
    shortLabel: 'CBR',
    description: '7 DMG · 3-Rd Burst · Tight',
    price: 240,
    scrapRefund: 48,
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
    turret: {
      range: 34,
      fireInterval: 0.52,
      hitChance: 0.78,
      headshotChance: 0.18,
      spread: 0.022,
    },
  },
  rifle: {
    id: 'rifle',
    name: 'Assault Rifle',
    shortLabel: 'AR',
    description: '8 DMG · Full Auto · Balanced',
    price: 380,
    scrapRefund: 75,
    rarity: 'veryRare',
    baseDamage: 8,
    headshotMultiplier: 2.0,
    fireInterval: 0.10,
    pellets: 1,
    spread: 0.022,
    auto: true,
    range: 68,
    magSize: 10,
    reloadTime: 1.0,
    turret: {
      range: 32,
      fireInterval: 0.125,
      hitChance: 0.76,
      headshotChance: 0.16,
      spread: 0.03,
    },
  },
  lmg: {
    id: 'lmg',
    name: 'LMG',
    shortLabel: 'LMG',
    description: '10 DMG · Full Auto · Heavy',
    price: 480,
    scrapRefund: 95,
    rarity: 'veryRare',
    baseDamage: 10,
    headshotMultiplier: 2.0,
    fireInterval: 0.14,
    pellets: 1,
    spread: 0.041,
    auto: true,
    range: 60,
    magSize: 10,
    reloadTime: 1.0,
    turret: {
      range: 28,
      fireInterval: 0.165,
      hitChance: 0.68,
      headshotChance: 0.1,
      spread: 0.052,
    },
  },
  minigun: {
    id: 'minigun',
    name: 'Minigun',
    shortLabel: 'MNG',
    description: '13 DMG · Spin-Up · Ultra ROF',
    price: 750,
    scrapRefund: 165,
    rarity: 'veryRare',
    baseDamage: 13,
    headshotMultiplier: 2.0,
    fireInterval: 0.068,
    pellets: 1,
    spread: 0.022,
    auto: true,
    range: 64,
    magSize: 10,
    reloadTime: 1.0,
    noBayonet: true,
    spinUpTime: 0.58,
    spinDownTime: 0.9,
    turret: {
      range: 26,
      fireInterval: 0.09,
      hitChance: 0.64,
      headshotChance: 0.08,
      spread: 0.045,
    },
  },
  sniper: {
    id: 'sniper',
    name: 'Sniper Rifle',
    shortLabel: 'SNP',
    description: '20 DMG · Bolt · Pinpoint',
    price: 310,
    scrapRefund: 62,
    rarity: 'rare',
    baseDamage: 20,
    headshotMultiplier: 2.0,
    fireInterval: 1.04,
    pellets: 1,
    spread: 0,
    auto: false,
    range: 95,
    magSize: 10,
    reloadTime: 1.0,
    turret: {
      range: 56,
      fireInterval: 1.55,
      hitChance: 0.8,
      headshotChance: 0.4,
      spread: 0.004,
    },
  },
  shotgun: {
    id: 'shotgun',
    name: 'Shotgun',
    shortLabel: 'SHG',
    description: '10x5 DMG · 5 ammo · Fast',
    price: 120,
    scrapRefund: 25,
    rarity: 'common',
    baseDamage: 5,
    headshotMultiplier: 2.0,
    fireInterval: 0.34,
    pellets: 10,
    ammoPerShot: 5,
    spread: 0.056,
    auto: false,
    range: 38,
    magSize: 10,
    reloadTime: 1.0,
    turret: {
      range: 13,
      fireInterval: 0.85,
      hitChance: 0.7,
      headshotChance: 0.1,
      spread: 0.065,
    },
  },
  knife: {
    id: 'knife',
    name: 'Combat Knife',
    shortLabel: 'KNF',
    description: '3 DMG · Short · Fast Melee',
    price: 50,
    scrapRefund: 15,
    rarity: 'common',
    baseDamage: 3,
    headshotMultiplier: 1.67,
    fireInterval: 0.3,
    pellets: 0,
    spread: 0,
    auto: false,
    range: 2,
    magSize: 0,
    reloadTime: 0,
    isMelee: true,
    meleeDamage: 3,
    meleeHeadDamage: 5,
    meleeRangeVR: 0.72,
    meleeRangePC: 1.9,
    meleeCooldown: 0.3,
    stationOnly: true,
  },
  spear: {
    id: 'spear',
    name: 'Spear',
    shortLabel: 'SPR',
    description: '5 DMG · Long Reach · Melee',
    price: 140,
    scrapRefund: 35,
    rarity: 'rare',
    baseDamage: 5,
    headshotMultiplier: 1.6,
    fireInterval: 0.48,
    pellets: 0,
    spread: 0,
    auto: false,
    range: 3.5,
    magSize: 0,
    reloadTime: 0,
    isMelee: true,
    meleeDamage: 5,
    meleeHeadDamage: 8,
    meleeRangeVR: 1.85,
    meleeRangePC: 3.4,
    meleeCooldown: 0.48,
  },
  sword: {
    id: 'sword',
    name: 'Broad Sword',
    shortLabel: 'SWD',
    description: '9 DMG · Med Reach · High DMG',
    price: 240,
    scrapRefund: 50,
    rarity: 'rare',
    baseDamage: 9,
    headshotMultiplier: 1.44,
    fireInterval: 0.4,
    pellets: 0,
    spread: 0,
    auto: false,
    range: 2.8,
    magSize: 0,
    reloadTime: 0,
    isMelee: true,
    meleeDamage: 9,
    meleeHeadDamage: 13,
    meleeRangeVR: 1.25,
    meleeRangePC: 2.6,
    meleeCooldown: 0.4,
  },
  chainsaw: {
    id: 'chainsaw',
    name: 'Chainsaw',
    shortLabel: 'SAW',
    description: '5 DMG · Hold to Shred · Melee',
    price: 520,
    scrapRefund: 120,
    rarity: 'veryRare',
    baseDamage: 5,
    headshotMultiplier: 1.6,
    fireInterval: 0.14,
    pellets: 0,
    spread: 0,
    auto: true,
    range: 2.3,
    magSize: 0,
    reloadTime: 0,
    isMelee: true,
    meleeDamage: 5,
    meleeHeadDamage: 8,
    meleeRangeVR: 1.15,
    meleeRangePC: 2.3,
    meleeCooldown: 0.14,
    spinUpTime: 0.45,
    spinDownTime: 0.65,
  },
};

export type ZombieTypeId =
  | 'shambler'
  | 'runner'
  | 'brute'
  | 'giant'
  | 'police'
  | 'riot'
  | 'soldier'
  | 'worker'
  | 'medic'
  | 'hazmat'
  | 'firefighter'
  | 'gymRunner'
  | 'gymBrute'
  | 'gravedigger'
  | 'businessman';

export type ZombieSizeVariant = 'normal' | 'brute' | 'giant';

export interface ZombieSpawnEntry {
  type: ZombieTypeId;
  sizeVariant: ZombieSizeVariant;
  forcedSide?: 'front' | 'left' | 'right';
  isScout?: boolean;
  canClimbDeck?: boolean;
}

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'nightmare';

export const DIFFICULTY_ORDER: DifficultyId[] = [
  'easy',
  'normal',
  'hard',
  'nightmare',
];

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  baseZombieHp: number; // Starting 1-player baseline zombie HP
  cashMultiplier: number; // Multiplier on zombie kill rewards
  startingCash: number; // Starting money at the train station
  summary: string;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    baseZombieHp: 5,
    cashMultiplier: 2.0,
    startingCash: 300,
    summary: '5 HP · 200% Cash',
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    baseZombieHp: 10,
    cashMultiplier: 1.0,
    startingCash: 250,
    summary: '10 HP · 100% Cash',
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    baseZombieHp: 15,
    cashMultiplier: 0.8,
    startingCash: 200,
    summary: '15 HP · 80% Cash',
  },
  nightmare: {
    id: 'nightmare',
    label: 'Nightmare',
    baseZombieHp: 25,
    cashMultiplier: 0.5,
    startingCash: 150,
    summary: '25 HP · 50% Cash',
  },
};

export function getWaveMilestoneHpBonus(wave: number): number {
  if (wave > 30) return 10 + (wave - 30);
  if (wave > 20) return 10;
  if (wave > 10) return 5;
  return 0;
}

const COOP_HP_SCALE: Record<1 | 2 | 3 | 4, number> = {
  1: 1.0,
  2: 1.25,
  3: 1.45,
  4: 1.65,
};

const COOP_WAVE_COUNT_SCALE: Record<1 | 2 | 3 | 4, number> = {
  1: 1.0,
  2: 1.45,
  3: 1.85,
  4: 2.2,
};

const COOP_SPAWN_INTERVAL_SCALE: Record<1 | 2 | 3 | 4, number> = {
  1: 1.0,
  2: 0.78,
  3: 0.64,
  4: 0.54,
};

export function getBaselineZombieHp(
  playerCount: 1 | 2 | 3 | 4 = 1,
  difficulty: DifficultyId = 'normal',
  wave = 1,
): number {
  const soloHp =
    DIFFICULTIES[difficulty].baseZombieHp + getWaveMilestoneHpBonus(wave);
  return Math.round(soloHp * (COOP_HP_SCALE[playerCount] ?? 1.0));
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
  hasShield?: boolean;
  hasHelmet?: boolean;
  isMedic?: boolean;
  isHazmat?: boolean;
  armorDamageMult?: number;
  isGym?: boolean;
  isGravedigger?: boolean;
  cashMultiplier?: number;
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
  riot: {
    id: 'riot',
    label: 'Riot Officer',
    hpMultiplier: 2.6,
    speed: 1.5,
    damage: 10,
    attackCooldown: 1.75,
    headshotBonus: 12,
    scale: 1.06,
    skinColor: 0x6f8f64,
    shirtColor: 0x172554,
    pantsColor: 0x0f172a,
    bodyDamageMultiplier: 0.65,
    headDamageMultiplier: 0.8,
    hasShield: true,
    rangedMinDist: 3.0,
    rangedMaxDist: 4.8,
    burstCount: 1,
    playerHitChance: 0.08,
    cartHitChance: 0.18,
    bulletDamage: 5,
  },
  worker: {
    id: 'worker',
    label: 'Builder',
    hpMultiplier: 1.8,
    speed: 1.75,
    damage: 11,
    attackCooldown: 1.4,
    headshotBonus: 8,
    scale: 1.04,
    skinColor: 0x769967,
    shirtColor: 0xea580c,
    pantsColor: 0x334155,
    hasHelmet: true,
  },
  medic: {
    id: 'medic',
    label: 'Medic',
    hpMultiplier: 1.35,
    speed: 1.65,
    damage: 6,
    attackCooldown: 1.5,
    headshotBonus: 7,
    scale: 0.98,
    skinColor: 0x84a578,
    shirtColor: 0xe2e8f0,
    pantsColor: 0x475569,
    isMedic: true,
  },
  hazmat: {
    id: 'hazmat',
    label: 'Hazmat',
    hpMultiplier: 1.65,
    speed: 1.55,
    damage: 9,
    attackCooldown: 1.5,
    headshotBonus: 8,
    scale: 1.02,
    skinColor: 0xa3e635,
    shirtColor: 0xeab308,
    pantsColor: 0xca8a04,
    isHazmat: true,
  },
  firefighter: {
    id: 'firefighter',
    label: 'Firefighter',
    hpMultiplier: 2.35,
    speed: 1.65,
    damage: 12,
    attackCooldown: 1.45,
    headshotBonus: 10,
    scale: 1.1,
    skinColor: 0x729166,
    shirtColor: 0x991b1b,
    pantsColor: 0x1f2937,
    armorDamageMult: 2.5,
  },
  gymRunner: {
    id: 'gymRunner',
    label: 'Sprinter',
    hpMultiplier: 1.05,
    speed: 3.1,
    damage: 7,
    attackCooldown: 0.9,
    headshotBonus: 7,
    scale: 0.94,
    skinColor: 0x8ea963,
    shirtColor: 0x0ea5e9,
    pantsColor: 0x1e293b,
    isGym: true,
  },
  gymBrute: {
    id: 'gymBrute',
    label: 'Lifter',
    hpMultiplier: 2.5,
    speed: 1.45,
    damage: 16,
    attackCooldown: 1.6,
    headshotBonus: 12,
    scale: 1.32,
    skinColor: 0x5c7a52,
    shirtColor: 0xf43f5e,
    pantsColor: 0x111827,
    isGym: true,
  },
  gravedigger: {
    id: 'gravedigger',
    label: 'Gravedigger',
    hpMultiplier: 1.5,
    speed: 1.45,
    damage: 8,
    attackCooldown: 1.5,
    headshotBonus: 8,
    scale: 1.0,
    skinColor: 0x74856e,
    shirtColor: 0x3f3a34,
    pantsColor: 0x292524,
    isGravedigger: true,
  },
  businessman: {
    id: 'businessman',
    label: 'Businessman',
    hpMultiplier: 1.0,
    speed: 1.6,
    damage: 7,
    attackCooldown: 1.45,
    headshotBonus: 7,
    scale: 1.0,
    skinColor: 0x7b9670,
    shirtColor: 0x1e293b,
    pantsColor: 0x0f172a,
    cashMultiplier: 2.0,
  },
};

export type MagCapacity = 10 | 20 | 30 | 50 | 100 | 200;

export interface MagTierConfig {
  capacity: MagCapacity;
  label: string;
  price: number;
  rarity: Rarity;
  spawnWeight: number;
  scrapRefund: number;
  fillDurationSeconds: number;
}

export const MAG_TIERS: Record<MagCapacity, MagTierConfig> = {
  10: { capacity: 10, label: '10 round magazine', price: 30, rarity: 'common', spawnWeight: 0, scrapRefund: 5, fillDurationSeconds: 2.0 },
  20: { capacity: 20, label: '20 round magazine', price: 45, rarity: 'common', spawnWeight: 20, scrapRefund: 11, fillDurationSeconds: 3.0 },
  30: { capacity: 30, label: '30 round magazine', price: 85, rarity: 'common', spawnWeight: 10, scrapRefund: 18, fillDurationSeconds: 3.5 },
  50: { capacity: 50, label: '50 round magazine', price: 210, rarity: 'veryRare', spawnWeight: 2.5, scrapRefund: 42, fillDurationSeconds: 4.0 },
  100: { capacity: 100, label: '100 round magazine', price: 420, rarity: 'veryRare', spawnWeight: 1.5, scrapRefund: 84, fillDurationSeconds: 5.0 },
  200: { capacity: 200, label: '200 round belt box', price: 840, rarity: 'veryRare', spawnWeight: 0.7, scrapRefund: 140, fillDurationSeconds: 6.0 },
};

// Trader sells 20, 30, 50, 100, and very-rare 200 round magazines (10-rd is starter-only)
export const MAG_CAPACITIES: MagCapacity[] = [20, 30, 50, 100, 200];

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
    price: 110,
    rarity: 'rare',
  },
  reflex: {
    id: 'reflex',
    label: 'Sight Upgrade',
    description: 'Better optic · Sniper 4x IR',
    price: 115,
    rarity: 'rare',
  },
  barrel: {
    id: 'barrel',
    label: 'Extended Barrel',
    description: '+50% Weapon DMG',
    price: 180,
    rarity: 'rare',
  },
  flashlight: {
    id: 'flashlight',
    label: 'Flashlight',
    description: 'Cuts fog where aimed',
    price: 150,
    rarity: 'rare',
  },
  bayonet: {
    id: 'bayonet',
    label: 'Bayonet',
    description: '7 DMG close melee jab',
    price: 130,
    rarity: 'rare',
  },
  quickMag: {
    id: 'quickMag',
    label: 'Quick-Eject Well',
    description: '1-hand belt mag swap',
    price: 140,
    rarity: 'rare',
  },
};

export type AmmoTypeId =
  | 'standard'
  | 'shock'
  | 'freeze'
  | 'explosive'
  | 'toxic'
  | 'ap';

export type SpecialAmmoId = Exclude<AmmoTypeId, 'standard'>;

export const SPECIAL_AMMO_ORDER: SpecialAmmoId[] = [
  'shock',
  'freeze',
  'explosive',
  'toxic',
  'ap',
];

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
    description: '400 rds · Standard rounds',
    price: 60,
    crateRounds: 400,
    rarity: 'common',
    bulletColor: 0xa89b72,
    tracerColor: 0xd6c99a,
    crateColor: 0x4a5b3c,
  },
  shock: {
    id: 'shock',
    label: 'Shock Rounds Box',
    shortLabel: 'SHK',
    description: '400 rds · Chain stun & lift',
    price: 120,
    crateRounds: 400,
    rarity: 'common',
    bulletColor: 0xfde047,
    tracerColor: 0xfef08a,
    crateColor: 0x713f12,
  },
  freeze: {
    id: 'freeze',
    label: 'Freeze Rounds Box',
    shortLabel: 'FRZ',
    description: '400 rds · Ice block +30% shatter',
    price: 120,
    crateRounds: 400,
    rarity: 'common',
    bulletColor: 0x38bdf8,
    tracerColor: 0x7dd3fc,
    crateColor: 0x0c4a6e,
  },
  explosive: {
    id: 'explosive',
    label: 'Explosive Rounds Box',
    shortLabel: 'EXP',
    description: '400 rds · Small blast AoE',
    price: 120,
    crateRounds: 400,
    rarity: 'common',
    bulletColor: 0xff3b30,
    tracerColor: 0xff6b57,
    crateColor: 0x7f1d1d,
  },
  toxic: {
    id: 'toxic',
    label: 'Toxic Rounds Box',
    shortLabel: 'TOX',
    description: '400 rds · Poison DoT',
    price: 120,
    crateRounds: 400,
    rarity: 'common',
    bulletColor: 0xa855f7,
    tracerColor: 0xd8b4fe,
    crateColor: 0x4c1d95,
  },
  ap: {
    id: 'ap',
    label: 'AP Rounds Box',
    shortLabel: 'AP',
    description: '400 rds · Pierces 2 · +40% Brute',
    price: 120,
    crateRounds: 400,
    rarity: 'common',
    bulletColor: 0xf8fafc,
    tracerColor: 0xffffff,
    crateColor: 0x334155,
  },
};

export const AMMO_EFFECTS = {
  shockChainRadius: 4.4,
  shockMaxJumps: 2,
  shockStunDuration: 0.78,
  shockCooldown: 2.2,
  shockChainDmgMult: 0.35,
  freezeDuration: 2.8,
  freezeShatterMult: 1.3,
  giantFreezeSpeedMult: 0.25,
  explosiveRadius: 2.6,
  explosiveSplashMult: 0.5,
  toxicDuration: 3.5,
  toxicTickInterval: 0.5,
  toxicTickDamage: 1.35,
} as const;

export type ThrowableId = 'frag' | 'shock' | 'freeze' | 'toxic' | 'flare';

export const THROWABLE_ORDER: ThrowableId[] = [
  'frag',
  'shock',
  'freeze',
  'toxic',
  'flare',
];

export interface ThrowableConfig {
  id: ThrowableId;
  label: string;
  shortLabel: string;
  description: string;
  price: number;
  crateCount: number;
  rarity: Rarity;
  color: number;
  crateColor: number;
  radius: number;
  damage: number;
  duration: number;
}

export const THROWABLES: Record<ThrowableId, ThrowableConfig> = {
  frag: {
    id: 'frag',
    label: 'Frag Grenade Box',
    shortLabel: 'FRG',
    description: '10x · Huge red blast AoE',
    price: 135,
    crateCount: 10,
    rarity: 'common',
    color: 0xff3b30,
    crateColor: 0x7f1d1d,
    radius: 6.5,
    damage: 42,
    duration: 0,
  },
  shock: {
    id: 'shock',
    label: 'Shock Grenade Box',
    shortLabel: 'SHK',
    description: '10x · Wide yellow stun & zap',
    price: 130,
    crateCount: 10,
    rarity: 'common',
    color: 0xfde047,
    crateColor: 0x713f12,
    radius: 7.0,
    damage: 14,
    duration: 2.5,
  },
  freeze: {
    id: 'freeze',
    label: 'Freeze Grenade Box',
    shortLabel: 'FRZ',
    description: '10x · Wide ice block freeze',
    price: 120,
    crateCount: 10,
    rarity: 'common',
    color: 0x38bdf8,
    crateColor: 0x0c4a6e,
    radius: 7.0,
    damage: 10,
    duration: 4.5,
  },
  toxic: {
    id: 'toxic',
    label: 'Toxic Grenade Box',
    shortLabel: 'TOX',
    description: '10x · Lingering poison cloud',
    price: 125,
    crateCount: 10,
    rarity: 'common',
    color: 0xa855f7,
    crateColor: 0x4c1d95,
    radius: 7.5,
    damage: 4, // per tick (every 0.7s)
    duration: 6.5,
  },
  flare: {
    id: 'flare',
    label: 'Flare Box',
    shortLabel: 'FLR',
    description: '10x · Clears huge fog all wave',
    price: 95,
    crateCount: 10,
    rarity: 'common',
    color: 0xf8fafc,
    crateColor: 0x334155,
    radius: 28,
    damage: 0,
    duration: 20.0,
  },
};

export function getAmmoCrateCap(id: AmmoTypeId, large = false): number {
  return AMMO_TYPES[id].crateRounds * (large ? 2 : 1);
}

export function getThrowableCrateCap(id: ThrowableId, large = false): number {
  return THROWABLES[id].crateCount * (large ? 2 : 1);
}

export const THROWABLE_PHYSICS = {
  gravity: 12.5,
  throwSpeed: 13.5,
  upwardBias: 0.24,
  maxSimTime: 3.5,
  arcSamples: 22,
} as const;

export const LIGHT_ARMOR_HP = 100;
export const HEAVY_ARMOR_HP = 300;
export const SPIKES_MAX_HP = 50;
export const SPIKES_DAMAGE = 3;
export const SPIKES_SELF_DAMAGE = 1;

export type DeployableId =
  | 'turret'
  | 'lightArmor'
  | 'heavyArmor'
  | 'spikes'
  | 'attachmentRemover'
  | 'spotlightCart'
  | 'railMap'
  | 'overdrive'
  | 'teslaCart'
  | 'artilleryCart';

export interface DeployableConfig {
  id: DeployableId;
  label: string;
  description: string;
  price: number;
  rarity: Rarity;
}

export const DEPLOYABLE_ORDER: DeployableId[] = [
  'turret',
  'lightArmor',
  'heavyArmor',
  'spikes',
  'attachmentRemover',
  'railMap',
  'overdrive',
  'spotlightCart',
  'teslaCart',
  'artilleryCart',
];

export const DEPLOYABLES: Record<DeployableId, DeployableConfig> = {
  turret: {
    id: 'turret',
    label: 'Turret Base',
    description: 'Auto-aims mounted gun',
    price: 460,
    rarity: 'veryRare',
  },
  lightArmor: {
    id: 'lightArmor',
    label: 'Light Armor',
    description: '100 HP · Left/Right/Front',
    price: 100,
    rarity: 'common',
  },
  heavyArmor: {
    id: 'heavyArmor',
    label: 'Heavy Armor',
    description: '300 HP · Replaces Light',
    price: 340,
    rarity: 'rare',
  },
  spikes: {
    id: 'spikes',
    label: 'Rail Spikes',
    description: '50 HP · 3 DMG per attack',
    price: 130,
    rarity: 'common',
  },
  attachmentRemover: {
    id: 'attachmentRemover',
    label: 'Mod Remover',
    description: 'Detach & swap gun mods',
    price: 280,
    rarity: 'rare',
  },
  teslaCart: {
    id: 'teslaCart',
    label: 'Tesla Cart',
    description: 'Stuns nearby zombies when hit',
    price: 670,
    rarity: 'veryRare',
  },
  artilleryCart: {
    id: 'artilleryCart',
    label: 'Artillery Cart',
    description: 'Auto-fires rear grenade box',
    price: 350,
    rarity: 'veryRare',
  },
  spotlightCart: {
    id: 'spotlightCart',
    label: 'Spotlight Cart',
    description: 'Radar beam sweeps & tracks fog',
    price: 470,
    rarity: 'veryRare',
  },
  railMap: {
    id: 'railMap',
    label: 'Rail Map',
    description: 'Shows next 3 stops on dashboard',
    price: 180,
    rarity: 'rare',
  },
  overdrive: {
    id: 'overdrive',
    label: 'Emergency Depart',
    description: 'Press red button to skip stop early',
    price: 260,
    rarity: 'rare',
  },
};

export const SPOTLIGHT_CART_CONFIG = {
  lockRange: 50,
  beamRange: 62,
  cosOuter: 0.935,
  cosInner: 0.975,
  beamBoost: 0.98,
  panSpeed: 0.58,
  trackSpeed: 2.3,
} as const;

export const TESLA_CART_CONFIG = {
  range: 19,
  damage: 4,
  stunDuration: 7.0,
  arcVisualDuration: 1.6,
} as const;

export const ARTILLERY_CONFIG = {
  fireInterval: 5.5,
  minRange: 4.8,
  maxRange: 18.5,
  flareCount: 4,
  flareInterval: 0.35,
  flareMinDist: 16,
  flareMaxDist: 21,
  maxStackBoxes: 2,
} as const;

export type LocationId =
  | 'police'
  | 'military'
  | 'construction'
  | 'hospital'
  | 'chemical'
  | 'fireStation'
  | 'gym'
  | 'graveyard'
  | 'bank'
  | 'abandonedStation'
  | 'wallTelecom'
  | 'wallSubstation'
  | 'wallWater';

export interface StopPair {
  left: LocationId | null;
  right: LocationId | null;
}

export interface LocationConfig {
  id: LocationId;
  label: string;
  shortCode: string;
  tier: 'easy' | 'medium' | 'hard' | 'wall';
  hasBeacon: boolean;
  accentColor: number;
  minWave: number;
  isWall?: boolean;
  allowsDeckClimb?: boolean;
  jobPool?: ZombieTypeId[];
  giantChance?: number;
}

export const WALL_LOCATION_IDS: LocationId[] = [
  'wallTelecom',
  'wallSubstation',
  'wallWater',
];

export const LOCATIONS: Record<LocationId, LocationConfig> = {
  police: {
    id: 'police',
    label: 'Police Precinct',
    shortCode: 'PD',
    tier: 'easy',
    hasBeacon: true,
    accentColor: 0x3b82f6,
    minWave: 3,
    jobPool: ['police', 'riot'],
  },
  construction: {
    id: 'construction',
    label: 'Construction Site',
    shortCode: 'CON',
    tier: 'easy',
    hasBeacon: true,
    accentColor: 0xf97316,
    minWave: 3,
    jobPool: ['worker'],
  },
  gym: {
    id: 'gym',
    label: 'Iron Gym',
    shortCode: 'GYM',
    tier: 'easy',
    hasBeacon: false,
    accentColor: 0x06b6d4,
    minWave: 3,
    jobPool: ['gymRunner', 'gymBrute'],
  },
  hospital: {
    id: 'hospital',
    label: 'Clinic',
    shortCode: 'MED',
    tier: 'medium',
    hasBeacon: true,
    accentColor: 0xef4444,
    minWave: 4,
    jobPool: ['medic', 'shambler'],
  },
  fireStation: {
    id: 'fireStation',
    label: 'Fire Station',
    shortCode: 'FD',
    tier: 'medium',
    hasBeacon: true,
    accentColor: 0xf59e0b,
    minWave: 5,
    jobPool: ['firefighter'],
  },
  chemical: {
    id: 'chemical',
    label: 'Chem Plant',
    shortCode: 'CHM',
    tier: 'hard',
    hasBeacon: false,
    accentColor: 0x84cc16,
    minWave: 6,
    jobPool: ['hazmat'],
    giantChance: 0.24,
  },
  military: {
    id: 'military',
    label: 'Checkpoint',
    shortCode: 'MIL',
    tier: 'hard',
    hasBeacon: true,
    accentColor: 0x65a30d,
    minWave: 6,
    jobPool: ['soldier'],
  },
  abandonedStation: {
    id: 'abandonedStation',
    label: 'Old Platform',
    shortCode: 'PLT',
    tier: 'hard',
    hasBeacon: false,
    accentColor: 0xa8a29e,
    minWave: 7,
    allowsDeckClimb: true,
    jobPool: ['shambler', 'runner', 'brute'],
  },
  graveyard: {
    id: 'graveyard',
    label: 'Graveyard',
    shortCode: 'GRV',
    tier: 'medium',
    hasBeacon: false,
    accentColor: 0x94a3b8,
    minWave: 4,
    jobPool: ['gravedigger'],
  },
  bank: {
    id: 'bank',
    label: 'City Bank',
    shortCode: 'BNK',
    tier: 'easy',
    hasBeacon: false,
    accentColor: 0xfbbf24,
    minWave: 3,
    jobPool: ['businessman'],
  },
  wallTelecom: {
    id: 'wallTelecom',
    label: 'Telecom Wall',
    shortCode: 'WAL',
    tier: 'wall',
    hasBeacon: true,
    accentColor: 0x64748b,
    minWave: 3,
    isWall: true,
  },
  wallSubstation: {
    id: 'wallSubstation',
    label: 'Substation',
    shortCode: 'WAL',
    tier: 'wall',
    hasBeacon: false,
    accentColor: 0x64748b,
    minWave: 3,
    isWall: true,
  },
  wallWater: {
    id: 'wallWater',
    label: 'Water Works',
    shortCode: 'WAL',
    tier: 'wall',
    hasBeacon: false,
    accentColor: 0x64748b,
    minWave: 3,
    isWall: true,
  },
};

export function isWallLocation(id: LocationId | null | undefined): boolean {
  return Boolean(id && LOCATIONS[id].isWall);
}

const SPECIAL_LOCATION_IDS = (Object.keys(LOCATIONS) as LocationId[]).filter(
  (id) => !LOCATIONS[id].isWall,
);

function pickRandomWall(): LocationId {
  return WALL_LOCATION_IDS[
    Math.floor(Math.random() * WALL_LOCATION_IDS.length)
  ];
}

export function generateStopForWave(
  wave: number,
  recentStops?: ReadonlyArray<StopPair | null> | StopPair | null,
  playerCount: 1 | 2 | 3 | 4 = 1,
): StopPair {
  const stopList: Array<StopPair | null> = Array.isArray(recentStops)
    ? recentStops
    : recentStops
      ? [recentStops]
      : [];
  const cooldownStops = stopList.slice(-3);
  const recentUsed = new Set<LocationId>();
  for (const st of cooldownStops) {
    if (st?.left && !isWallLocation(st.left)) recentUsed.add(st.left);
    if (st?.right && !isWallLocation(st.right)) recentUsed.add(st.right);
  }
  const immediatePrev = cooldownStops[cooldownStops.length - 1] ?? null;
  const prevUsed = new Set<LocationId>();
  if (immediatePrev?.left && !isWallLocation(immediatePrev.left)) {
    prevUsed.add(immediatePrev.left);
  }
  if (immediatePrev?.right && !isWallLocation(immediatePrev.right)) {
    prevUsed.add(immediatePrev.right);
  }

  const pickSpecial = (
    allowedTiers: Array<'easy' | 'medium' | 'hard'>,
    extraExclude?: LocationId | null,
  ): LocationId | null => {
    const basePool = SPECIAL_LOCATION_IDS.filter((id) => {
      const cfg = LOCATIONS[id];
      return (
        allowedTiers.includes(cfg.tier as 'easy' | 'medium' | 'hard') &&
        wave >= cfg.minWave &&
        id !== extraExclude
      );
    });
    let pool = basePool.filter((id) => !recentUsed.has(id));
    if (pool.length === 0) {
      pool = basePool.filter((id) => !prevUsed.has(id));
    }
    if (pool.length === 0) pool = basePool;
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const putOnRandomSide = (
    a: LocationId | null,
    b: LocationId | null,
  ): StopPair => {
    let stop: StopPair =
      Math.random() < 0.5 ? { left: a, right: b } : { left: b, right: a };
    // Never allow two walls in the same wave
    if (isWallLocation(stop.left) && isWallLocation(stop.right)) {
      stop =
        Math.random() < 0.5
          ? { left: stop.left, right: null }
          : { left: null, right: stop.right };
    }
    return stop;
  };

  const isSinglePlayer = playerCount === 1;

  // Stop 30 is the Safe Zone (walled depot, dual traders, no combat)
  if (isSafeZoneStop(wave)) {
    return { left: null, right: null };
  }

  // Stop 31+ Endless City Boulevard: skyscrapers only (no special buildings or walls)
  if (isCityBoulevardStop(wave)) {
    return { left: null, right: null };
  }

  if (wave <= 2) {
    // In single player, guarantee a protective wall even before special buildings start
    if (isSinglePlayer) {
      return putOnRandomSide(pickRandomWall(), null);
    }
    return { left: null, right: null };
  }

  // Early game (waves 3–5): SP always gets a wall; MP gets max 1 easy OR 1 medium + wall
  if (wave <= 5) {
    if (isSinglePlayer) {
      const loc =
        Math.random() < 0.65 ? pickSpecial(['easy']) : pickSpecial(['medium']);
      return putOnRandomSide(loc ?? pickSpecial(['easy']), pickRandomWall());
    }
    if (Math.random() < 0.65) {
      const easy = pickSpecial(['easy']);
      return putOnRandomSide(easy, null);
    }
    const med = pickSpecial(['medium']);
    if (med) return putOnRandomSide(med, pickRandomWall());
    return putOnRandomSide(pickSpecial(['easy']), null);
  }

  // Waves 6–10 in single player: frequent walls (75%), never dual special buildings
  if (isSinglePlayer && wave <= 10) {
    const loc = pickSpecial(['easy', 'medium', 'hard']);
    if (Math.random() < 0.75) {
      return putOnRandomSide(loc, pickRandomWall());
    }
    return putOnRandomSide(loc, null);
  }

  // Mid game (waves 6–14): mostly 1 special (or 1 hard + wall); occasionally 2 specials from wave 10+
  if (wave < 15) {
    if (wave >= 10 && Math.random() < 0.32) {
      const first = pickSpecial(['easy', 'medium', 'hard']);
      const second = pickSpecial(['easy', 'medium'], first);
      return putOnRandomSide(first, second);
    }
    const roll = Math.random();
    if (roll < 0.48) {
      const hard = pickSpecial(['medium', 'hard']);
      return putOnRandomSide(hard, pickRandomWall());
    }
    const any = pickSpecial(['easy', 'medium', 'hard']);
    return putOnRandomSide(any, null);
  }

  // Late game (wave 15+): restrictions lifted — dual special buildings common, walls rare
  if (Math.random() < 0.14) {
    const hard = pickSpecial(['medium', 'hard']);
    return putOnRandomSide(hard, pickRandomWall());
  }
  const first = pickSpecial(['easy', 'medium', 'hard']);
  const second = pickSpecial(['easy', 'medium', 'hard'], first);
  return putOnRandomSide(first, second);
}

export function getLocationJobZombie(
  locId: LocationId,
  wave: number,
): ZombieTypeId {
  const cfg = LOCATIONS[locId];
  const pool = cfg.jobPool ?? ['shambler'];
  if (locId === 'police') {
    if (wave >= 7 && Math.random() < Math.min(0.45, 0.2 + (wave - 7) * 0.04)) {
      return 'riot';
    }
    return 'police';
  }
  if (locId === 'hospital') {
    return Math.random() < 0.45 ? 'medic' : 'shambler';
  }
  if (locId === 'chemical') {
    if (cfg.giantChance && Math.random() < cfg.giantChance) {
      return 'giant';
    }
    return 'hazmat';
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function getStopSummaryText(stop: StopPair): string {
  const l = stop.left ? LOCATIONS[stop.left].shortCode : '---';
  const r = stop.right ? LOCATIONS[stop.right].shortCode : '---';
  if (!stop.left && !stop.right) return 'OPEN';
  return `${l} | ${r}`;
}

export const TURRET_CONFIG = {
  turnSpeedRad: 1.65, // Weapon-independent swivel speed (~95 deg/s)
  fireAngleToleranceRad: 0.16, // ~9 deg lock window before firing
  scanSpeed: 0.72,
  scanArcRad: 0.96,
  baseYaw: {
    front: 0,
    left: Math.PI / 2,
    right: -Math.PI / 2,
  },
} as const;

export function canMountWeaponOnTurret(weaponId: WeaponId): boolean {
  const cfg = WEAPONS[weaponId];
  return !cfg.isMelee && !cfg.usesInternalCylinder && Boolean(cfg.turret);
}

export type UpgradeId = 'repair' | 'lantern';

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
  lantern: {
    id: 'lantern',
    label: 'Cart Lanterns',
    description: '+Sight all sides',
    baseCost: 150,
    costMultiplier: 1.67,
    maxLevel: 2,
    rarity: 'common',
  },
};

export const REVIVE_CONFIG = {
  label: 'Revive Teammate',
  baseCost: 150,
  costPerWave: 10,
  maxCost: 350,
  rarity: 'rare' as Rarity,
} as const;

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
  maxCartHp: 400,
  maxPlayerHp: 100,
  zombieStopX: 1.34,
  zombieStopFrontZ: -2.52,
  spawnDistMin: 44,
  spawnDistMax: 51,
  driveDuration: 3.5,
  overdriveDuration: 2.6,
  driveDistanceM: 64,
  driveMaxSpeed: 24,
} as const;

export const AMMO_BOX_CONFIG = {
  localX: 0,
  localY: CART_CONFIG.deckY,
  localZ: 1.4,
  refillRate: 6.0, // fixed quick rounds per second
  interactRadius: 0.29,
} as const;

export const STARTING_CASH = 250; // Normal default; actual value comes from DIFFICULTIES[id].startingCash
export const TOTAL_WAVES = 30;
export const SAFE_ZONE_STOP = 30;
export const SAFE_ZONE_BONUS_PER_PLAYER = 500;
export const SHELTER_INTERVAL = 5;
export const AUTO_DEPART_DELAY = 2.6;
export const CITY_SAFE_ZONE_KM = 3.1;
export const DISPLAY_KM_PER_WAVE = 0.1;

export const MACHINE_CONFIG = {
  standardPrice: 1000,
  specialPrice: 1600,
  grenadePrice: 1400,
  burstSpend: 50,
  standardRoundsPerDollar: 2,
  specialRoundsPerDollar: 1,
  grenadeCostPerUnit: 20,
  ammoCrateCap: 1600,
  grenadeCrateCap: 40,
} as const;

export function isSafeZoneStop(stopNum: number): boolean {
  return stopNum === SAFE_ZONE_STOP;
}

export function isCityBoulevardStop(stopNum: number): boolean {
  return stopNum > SAFE_ZONE_STOP;
}

export function isCityShelterStop(stopNum: number): boolean {
  return (
    stopNum > SAFE_ZONE_STOP &&
    (stopNum - SAFE_ZONE_STOP) % SHELTER_INTERVAL === 0
  );
}

export type StationStallItem =
  | { kind: 'weapon'; weaponId: WeaponId }
  | { kind: 'magazine'; capacity: MagCapacity };

export const STATION_STALL_ITEMS: StationStallItem[] = [
  { kind: 'weapon', weaponId: 'pistol' },
  { kind: 'weapon', weaponId: 'revolver' },
  { kind: 'weapon', weaponId: 'knife' },
  { kind: 'magazine', capacity: 10 },
  { kind: 'magazine', capacity: 10 },
  { kind: 'magazine', capacity: 10 },
];

export type TraderType = 'weapons' | 'ammo' | 'train';

export const TRADER_TYPES: TraderType[] = ['weapons', 'ammo', 'train'];

export const TRADER_THEMES: Record<
  TraderType,
  {
    label: string;
    shortLabel: string;
    accentHex: string;
    accentColor: number;
    stripColor: number;
  }
> = {
  weapons: {
    label: 'ARMORY · WEAPONS, MODS & CLIPS',
    shortLabel: 'WEAPONS',
    accentHex: '#f97316',
    accentColor: 0xea580c,
    stripColor: 0xfdba74,
  },
  ammo: {
    label: 'MUNITIONS · AMMO & GRENADES',
    shortLabel: 'AMMO',
    accentHex: '#84cc16',
    accentColor: 0x65a30d,
    stripColor: 0xd9f99d,
  },
  train: {
    label: 'ENGINEER · TRAIN & REPAIRS',
    shortLabel: 'TRAIN',
    accentHex: '#38bdf8',
    accentColor: 0x0284c7,
    stripColor: 0x7dd3fc,
  },
};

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
  baseOfferCount: 4,
  offersPerPlayer: 2,
  testOfferCount: 0, // 0 = use 4 + 2 * playerCount (6 in SP, 8/10/12 in 2/3/4P)
} as const;

export function getTraderOfferCount(
  playerCount?: 1 | 2 | 3 | 4,
  traderType?: TraderType,
): number {
  if (traderType === 'train') {
    return 6;
  }
  const p = playerCount ?? 1;
  if (traderType === 'weapons') {
    return Math.min(12, 8 + 2 * Math.max(0, p - 1));
  }
  if (playerCount === undefined && TRADER_CONFIG.testOfferCount > 0) {
    return TRADER_CONFIG.testOfferCount;
  }
  return Math.min(
    12,
    TRADER_CONFIG.baseOfferCount + TRADER_CONFIG.offersPerPlayer * p,
  );
}

export const BELT_CONFIG = {
  dropBelowHead: 0.56,
  yawThresholdRad: 0.62, // ~35 deg glance deadzone before belt follows
  yawDampSpeed: 7.0,
  magGrabRadius: 0.19,
  holsterGrabRadius: 0.25,
  gunMagWellRadius: 0.2,
  pedestalGrabRadius: 0.34,
  rackGrabRadius: 0.18,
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

// Extreme fog: close baseline visibility (~8-10m); unified lantern caps at Lv 2 (~22m); flashlight cuts to 65m
export const FOG_DENSITY = 0.155;

export const LANTERN_FOG_SCALES = [1.0, 0.72, 0.5] as const;

export const MAX_FOG_BEAMS = 6;
export const MAX_FOG_FLARES = 3;

export const FOG_UNIFORMS = {
  uFogScale: { value: 1.0 },
  uBeamOrigins: {
    value: [
      new THREE.Vector3(),
      new THREE.Vector3(),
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
      new THREE.Vector4(0.955, 0.98, 65, 0),
      new THREE.Vector4(0.955, 0.98, 65, 0),
    ],
  },
  uFlarePositions: {
    value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
  },
  // x = radius, y = boost (0 = inactive), z = unused, w = unused
  uFlareParams: {
    value: [
      new THREE.Vector4(28, 0, 0, 0),
      new THREE.Vector4(28, 0, 0, 0),
      new THREE.Vector4(28, 0, 0, 0),
    ],
  },
};

export function applyDirectionalFog(mat: THREE.Material): void {
  mat.customProgramCacheKey = () => 'nt-dir-fog-v5';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFogScale = FOG_UNIFORMS.uFogScale;
    shader.uniforms.uBeamOrigins = FOG_UNIFORMS.uBeamOrigins;
    shader.uniforms.uBeamDirs = FOG_UNIFORMS.uBeamDirs;
    shader.uniforms.uBeamParams = FOG_UNIFORMS.uBeamParams;
    shader.uniforms.uFlarePositions = FOG_UNIFORMS.uFlarePositions;
    shader.uniforms.uFlareParams = FOG_UNIFORMS.uFlareParams;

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
        uniform vec3 uBeamOrigins[6];
        uniform vec3 uBeamDirs[6];
        uniform vec4 uBeamParams[6];
        uniform vec3 uFlarePositions[3];
        uniform vec4 uFlareParams[3];
        varying vec3 vNtWorldPos;`,
      )
      .replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
          float ntBeamBoost = 0.0;
          for (int i = 0; i < 6; i++) {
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
          for (int j = 0; j < 3; j++) {
            float fStrength = uFlareParams[j].y;
            if (fStrength > 0.001) {
              float fRadius = uFlareParams[j].x;
              float fDist = length(vNtWorldPos - uFlarePositions[j]);
              if (fDist < fRadius) {
                float fClear = 1.0 - smoothstep(fRadius * 0.42, fRadius, fDist);
                ntBeamBoost = max(ntBeamBoost, fClear * fStrength);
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

export function getWaveZombieCount(
  wave: number,
  playerCount: 1 | 2 | 3 | 4 = 1,
): number {
  return Math.round(
    (5 + wave * 2.5) * (COOP_WAVE_COUNT_SCALE[playerCount] ?? 1.0),
  );
}

export function getWaveSpawnInterval(
  wave: number,
  playerCount: 1 | 2 | 3 | 4 = 1,
): number {
  const base = Math.max(0.65, 1.65 - (wave - 1) * 0.08);
  return Math.max(0.28, base * (COOP_SPAWN_INTERVAL_SCALE[playerCount] ?? 1.0));
}

export function getWaveHpScale(wave: number): number {
  return Math.min(2.2, 1 + (wave - 1) * 0.08);
}

export function getMaxSingleZombieValueForWave(
  wave: number,
  _playerCount: 1 | 2 | 3 | 4 = 1,
  difficulty: DifficultyId = 'normal',
): number {
  // Cash per kill is decoupled from player-count HP scaling (uses 1P base HP)
  const baseHp = getBaselineZombieHp(1, difficulty, wave);
  let maxMult = ZOMBIE_TYPES.shambler.hpMultiplier;
  if (wave >= 2) maxMult = Math.max(maxMult, ZOMBIE_TYPES.runner.hpMultiplier);
  if (wave >= 3) maxMult = Math.max(maxMult, ZOMBIE_TYPES.brute.hpMultiplier);
  if (wave >= 5) maxMult = Math.max(maxMult, ZOMBIE_TYPES.giant.hpMultiplier);
  if (wave >= 6) maxMult = Math.max(maxMult, ZOMBIE_TYPES.police.hpMultiplier);
  if (wave >= 8) maxMult = Math.max(maxMult, ZOMBIE_TYPES.soldier.hpMultiplier);
  if (wave >= 10) {
    // Giant Officer/Soldier (2.5 * 5.0 = 12.5x)
    const jobGiantMult =
      Math.max(ZOMBIE_TYPES.police.hpMultiplier, ZOMBIE_TYPES.soldier.hpMultiplier) *
      getZombieVariantMultipliers('giant').hp;
    maxMult = Math.max(maxMult, jobGiantMult);
  }
  return Math.max(
    1,
    Math.round(
      baseHp *
        maxMult *
        DIFFICULTIES[difficulty].cashMultiplier *
        getWaveCashMultiplier(wave),
    ),
  );
}

/**
 * Economy curve across waves:
 * - Wave 1: 2.0x -> scales linearly down to 1.0x at Wave 5
 * - Waves 5–12: 1.0x
 * - Wave 12: 1.0x -> scales linearly down to 0.5x at Wave 20+
 */
export function getWaveCashMultiplier(wave: number): number {
  if (wave <= 1) return 2.0;
  if (wave < 5) return 2.0 - (wave - 1) * 0.25;
  if (wave <= 12) return 1.0;
  if (wave < 20) return 1.0 - ((wave - 12) / 8) * 0.5;
  return 0.5;
}

export function getMaxPossibleCumulativeCash(
  completedWave: number,
  playerCount: 1 | 2 | 3 | 4 = 1,
  difficulty: DifficultyId = 'normal',
): number {
  let total = DIFFICULTIES[difficulty].startingCash;
  for (let w = 1; w <= completedWave; w++) {
    total +=
      getWaveZombieCount(w, playerCount) *
      getMaxSingleZombieValueForWave(w, playerCount, difficulty);
  }
  return total;
}

export function getWaveSpeedScale(wave: number): number {
  return Math.min(1.45, 1 + (wave - 1) * 0.045);
}

export function getZombieVariantMultipliers(variant: ZombieSizeVariant): {
  hp: number;
  scale: number;
  speed: number;
  damage: number;
} {
  if (variant === 'brute') {
    return { hp: 2.0, scale: 1.24, speed: 0.82, damage: 1.4 };
  }
  if (variant === 'giant') {
    return { hp: 5.0, scale: 1.9, speed: 0.56, damage: 2.0 };
  }
  return { hp: 1.0, scale: 1.0, speed: 1.0, damage: 1.0 };
}

export function pickZombieTypeForWave(wave: number): ZombieTypeId {
  // Job zombies are strictly location-locked (except Wave 15+ giant/job-giant encounters)
  const r = Math.random();
  if (wave >= 3 && r < 0.22) {
    return 'brute';
  }
  if (wave >= 2 && r < 0.5) {
    return 'runner';
  }
  return 'shambler';
}

export function pickZombieSpawnForWave(wave: number): ZombieSpawnEntry {
  // Wave 15+: Giants and giant job-zombies can appear anywhere
  if (wave >= 15) {
    const gr = Math.random();
    if (gr < 0.03) {
      const jobPool: ZombieTypeId[] = [
        'police',
        'riot',
        'soldier',
        'worker',
        'firefighter',
        'hazmat',
        'gravedigger',
        'businessman',
      ];
      return {
        type: jobPool[Math.floor(Math.random() * jobPool.length)],
        sizeVariant: 'giant',
      };
    }
    if (gr < 0.09) {
      return { type: 'giant', sizeVariant: 'normal' };
    }
  }
  return { type: pickZombieTypeForWave(wave), sizeVariant: 'normal' };
}

export function buildWaveSpawnQueue(
  wave: number,
  currentStop?: StopPair | null,
  nextStop?: StopPair | null,
  playerCount: 1 | 2 | 3 | 4 = 1,
): ZombieSpawnEntry[] {
  if (isSafeZoneStop(wave) || isCityShelterStop(wave)) return [];
  const count = getWaveZombieCount(wave, playerCount);
  const giants: ZombieSpawnEntry[] = [];
  const rest: ZombieSpawnEntry[] = [];

  const leftLoc = currentStop?.left ?? null;
  const rightLoc = currentStop?.right ?? null;
  const leftWall = isWallLocation(leftLoc);
  const rightWall = isWallLocation(rightLoc);

  // Pick eligible non-wall spawn sides using normalized default weights (28% front / 36% left / 36% right)
  // so blocking a flank with a wall keeps total wave zombies identical and redistributes them to open sides.
  const sideWeights: Array<{ side: 'front' | 'left' | 'right'; weight: number }> = [
    { side: 'front', weight: 0.28 },
  ];
  if (!leftWall) sideWeights.push({ side: 'left', weight: 0.36 });
  if (!rightWall) sideWeights.push({ side: 'right', weight: 0.36 });
  const totalSideWeight = sideWeights.reduce((acc, s) => acc + s.weight, 0);
  const openSides: Array<'front' | 'left' | 'right'> = sideWeights.map((s) => s.side);
  const pickOpenSide = (): 'front' | 'left' | 'right' => {
    let r = Math.random() * totalSideWeight;
    for (let s = 0; s < sideWeights.length; s++) {
      r -= sideWeights[s].weight;
      if (r <= 0) return sideWeights[s].side;
    }
    return sideWeights[0].side;
  };

  const shuffle = <T,>(arr: T[]): T[] => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  };

  const buildSideSchedule = (
    total: number,
    sides: Array<'front' | 'left' | 'right'>,
    equalTrickle: boolean,
  ): { sides: Array<'front' | 'left' | 'right'>; isSurge: boolean } => {
    if (sides.length <= 1) {
      return {
        sides: Array.from({ length: total }, () => sides[0] ?? 'front'),
        isSurge: false,
      };
    }
    // ~30% of stops use classic all-sides trickle so pacing stays unpredictable
    if (Math.random() < 0.3) {
      return {
        sides: Array.from({ length: total }, () =>
          equalTrickle ? sides[Math.floor(Math.random() * sides.length)] : pickOpenSide(),
        ),
        isSurge: false,
      };
    }
    // ~70% of stops rotate focused hordes across shuffled sides.
    // During each slice, the active side gets ~72% of spawns and the other sides split ~28%,
    // so every open side still ends up attacked by roughly an equal share (~1/3 each).
    const firstOrder = shuffle(sides.slice());
    let phaseOrder = firstOrder;
    if (total >= 24 && Math.random() < 0.35) {
      const secondOrder = shuffle(sides.slice());
      if (secondOrder[0] === firstOrder[firstOrder.length - 1] && secondOrder.length > 1) {
        const swap = secondOrder[0];
        secondOrder[0] = secondOrder[1];
        secondOrder[1] = swap;
      }
      phaseOrder = firstOrder.concat(secondOrder);
    }
    const schedule: Array<'front' | 'left' | 'right'> = [];
    const numPhases = phaseOrder.length;
    for (let i = 0; i < total; i++) {
      const phaseIdx = Math.min(numPhases - 1, Math.floor((i * numPhases) / Math.max(1, total)));
      const hotSide = phaseOrder[phaseIdx];
      if (Math.random() < 0.72) {
        schedule.push(hotSide);
      } else {
        const others = sides.filter((sd) => sd !== hotSide);
        schedule.push(others[Math.floor(Math.random() * others.length)]);
      }
    }
    return { sides: schedule, isSurge: true };
  };

  // Front scout zombies hinted from the NEXT stop's buildings: 1 early, scaling up to 2–3 later
  const nextScouts: ZombieSpawnEntry[] = [];
  if (nextStop) {
    const nextSpecials = (
      [nextStop.left, nextStop.right] as Array<LocationId | null>
    ).filter((id): id is LocationId => Boolean(id && !isWallLocation(id)));
    if (nextSpecials.length > 0) {
      const scoutCount =
        wave <= 5
          ? 1
          : wave <= 10
            ? Math.random() < 0.55
              ? 2
              : 1
            : wave <= 14
              ? 2
              : Math.random() < 0.65
                ? 3
                : 2;
      for (let s = 0; s < scoutCount; s++) {
        const loc = nextSpecials[s % nextSpecials.length];
        nextScouts.push({
          type: getLocationJobZombie(loc, wave + 1),
          sizeVariant: 'normal',
          forcedSide: 'front',
          isScout: true,
        });
      }
    }
  }

  // Stop 31+ Endless City Boulevard: no special buildings, 10–20% normal and 80–90% job/special/giant combos from all sides
  if (isCityBoulevardStop(wave)) {
    const allSides: Array<'front' | 'left' | 'right'> = ['front', 'left', 'right'];
    const { sides: citySchedule, isSurge } = buildSideSchedule(count, allSides, true);
    const ordered: ZombieSpawnEntry[] = [];
    const jobPool: ZombieTypeId[] = [
      'police',
      'riot',
      'soldier',
      'worker',
      'firefighter',
      'medic',
      'hazmat',
      'gravedigger',
      'businessman',
    ];
    for (let i = 0; i < count; i++) {
      const side = citySchedule[i];
      const r = Math.random();
      let entry: ZombieSpawnEntry;
      if (r < 0.15) {
        entry = {
          type: pickZombieTypeForWave(wave),
          sizeVariant: 'normal',
          forcedSide: side,
        };
      } else if (r < 0.25) {
        entry = { type: 'giant', sizeVariant: 'normal', forcedSide: side };
      } else if (r < 0.37) {
        const jType = jobPool[Math.floor(Math.random() * jobPool.length)];
        entry = {
          type: jType,
          sizeVariant: jType === 'medic' ? 'normal' : 'giant',
          forcedSide: side,
        };
      } else {
        const jType = jobPool[Math.floor(Math.random() * jobPool.length)];
        entry = { type: jType, sizeVariant: 'normal', forcedSide: side };
      }
      if (isSurge) {
        ordered.push(entry);
      } else if (entry.type === 'giant' || entry.sizeVariant === 'giant') {
        giants.push(entry);
      } else {
        rest.push(entry);
      }
    }
    return isSurge ? ordered : giants.concat(rest);
  }

  const { sides: sideSchedule, isSurge } = buildSideSchedule(count, openSides, false);
  const ordered: ZombieSpawnEntry[] = [];
  for (let i = 0; i < count; i++) {
    const side = sideSchedule[i];
    const sideLoc = side === 'left' ? leftLoc : side === 'right' ? rightLoc : null;
    let entry: ZombieSpawnEntry;

    if (sideLoc && !isWallLocation(sideLoc) && Math.random() < 0.88) {
      const locCfg = LOCATIONS[sideLoc];
      entry = {
        type: getLocationJobZombie(sideLoc, wave),
        sizeVariant: 'normal',
        forcedSide: side,
        canClimbDeck: Boolean(locCfg.allowsDeckClimb),
      };
      // Wave 15+ chance for a job giant from the building itself
      if (
        wave >= 15 &&
        entry.type !== 'giant' &&
        entry.type !== 'medic' &&
        Math.random() < 0.045
      ) {
        entry.sizeVariant = 'giant';
      }
    } else {
      entry = {
        ...pickZombieSpawnForWave(wave),
        forcedSide: side,
      };
    }

    if (isSurge) {
      ordered.push(entry);
    } else if (entry.type === 'giant' || entry.sizeVariant === 'giant') {
      giants.push(entry);
    } else {
      rest.push(entry);
    }
  }

  const result = isSurge ? ordered : giants.concat(rest);

  // Mix next-stop scouts into the middle of the wave (35%–68%) so they aren't always first to appear
  if (nextScouts.length > 0) {
    for (let s = 0; s < nextScouts.length; s++) {
      const frac = 0.35 + ((s + 0.5) / nextScouts.length) * 0.33 + (Math.random() - 0.5) * 0.08;
      const idx = Math.max(
        0,
        Math.min(result.length, Math.round(Math.max(0.28, Math.min(0.75, frac)) * result.length)),
      );
      result.splice(idx, 0, nextScouts[s]);
    }
  }

  return result;
}
