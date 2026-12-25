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
    description: '25 DMG · Bolt · Pinpoint',
    price: 310,
    scrapRefund: 62,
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
};

export type ZombieTypeId =
  | 'shambler'
  | 'runner'
  | 'brute'
  | 'giant'
  | 'police'
  | 'soldier';

export type ZombieSizeVariant = 'normal' | 'brute' | 'giant';

export interface ZombieSpawnEntry {
  type: ZombieTypeId;
  sizeVariant: ZombieSizeVariant;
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
  if (wave > 20) return 10;
  if (wave > 10) return 5;
  return 0;
}

export function getBaselineZombieHp(
  playerCount: 1 | 2 | 3 | 4 = 1,
  difficulty: DifficultyId = 'normal',
  wave = 1,
): number {
  return (
    DIFFICULTIES[difficulty].baseZombieHp +
    (playerCount - 1) * 5 +
    getWaveMilestoneHpBonus(wave)
  );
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
  200: { capacity: 200, label: '200 round belt box', price: 680, rarity: 'veryRare', spawnWeight: 0.7, scrapRefund: 140, fillDurationSeconds: 6.0 },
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
    price: 90,
    rarity: 'rare',
  },
  reflex: {
    id: 'reflex',
    label: 'Sight Upgrade',
    description: 'Better optic · Sniper 4x IR',
    price: 95,
    rarity: 'rare',
  },
  barrel: {
    id: 'barrel',
    label: 'Extended Barrel',
    description: '+25% Weapon DMG',
    price: 160,
    rarity: 'rare',
  },
  flashlight: {
    id: 'flashlight',
    label: 'Flashlight',
    description: 'Cuts fog where aimed',
    price: 130,
    rarity: 'rare',
  },
  bayonet: {
    id: 'bayonet',
    label: 'Bayonet',
    description: '7 DMG close melee jab',
    price: 110,
    rarity: 'rare',
  },
  quickMag: {
    id: 'quickMag',
    label: 'Quick-Eject Well',
    description: '1-hand belt mag swap',
    price: 120,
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
    description: '250 rds · Standard rounds',
    price: 60,
    crateRounds: 250,
    rarity: 'common',
    bulletColor: 0xa89b72,
    tracerColor: 0xd6c99a,
    crateColor: 0x4a5b3c,
  },
  shock: {
    id: 'shock',
    label: 'Shock Rounds Box',
    shortLabel: 'SHK',
    description: '250 rds · Chain stun & lift',
    price: 120,
    crateRounds: 250,
    rarity: 'common',
    bulletColor: 0xfde047,
    tracerColor: 0xfef08a,
    crateColor: 0x713f12,
  },
  freeze: {
    id: 'freeze',
    label: 'Freeze Rounds Box',
    shortLabel: 'FRZ',
    description: '250 rds · Ice block +30% shatter',
    price: 120,
    crateRounds: 250,
    rarity: 'common',
    bulletColor: 0x38bdf8,
    tracerColor: 0x7dd3fc,
    crateColor: 0x0c4a6e,
  },
  explosive: {
    id: 'explosive',
    label: 'Explosive Rounds Box',
    shortLabel: 'EXP',
    description: '250 rds · Small blast AoE',
    price: 120,
    crateRounds: 250,
    rarity: 'common',
    bulletColor: 0xff3b30,
    tracerColor: 0xff6b57,
    crateColor: 0x7f1d1d,
  },
  toxic: {
    id: 'toxic',
    label: 'Toxic Rounds Box',
    shortLabel: 'TOX',
    description: '250 rds · Poison DoT',
    price: 120,
    crateRounds: 250,
    rarity: 'common',
    bulletColor: 0xa855f7,
    tracerColor: 0xd8b4fe,
    crateColor: 0x4c1d95,
  },
  ap: {
    id: 'ap',
    label: 'AP Rounds Box',
    shortLabel: 'AP',
    description: '250 rds · Pierces 2 · +40% Brute',
    price: 120,
    crateRounds: 250,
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
    description: '10x · Clears huge fog area',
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
  'teslaCart',
  'artilleryCart',
];

export const DEPLOYABLES: Record<DeployableId, DeployableConfig> = {
  turret: {
    id: 'turret',
    label: 'Turret Base',
    description: 'Auto-aims mounted gun',
    price: 360,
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
    price: 85,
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
    price: 450,
    rarity: 'veryRare',
  },
  artilleryCart: {
    id: 'artilleryCart',
    label: 'Artillery Cart',
    description: 'Auto-fires rear grenade box',
    price: 500,
    rarity: 'veryRare',
  },
};

export const TESLA_CART_CONFIG = {
  range: 14,
  damage: 4,
  stunDuration: 4.5,
  arcVisualDuration: 0.95,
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
    baseCost: 100,
    costMultiplier: 1.5,
    maxLevel: 6,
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
  overdriveDuration: 2.6,
  driveDistanceM: 64,
  driveMaxSpeed: 24,
} as const;

export const AMMO_BOX_CONFIG = {
  localX: 0,
  localY: CART_CONFIG.deckY,
  localZ: 1.4,
  refillRate: 6.0, // fixed quick rounds per second
  interactRadius: 0.21,
} as const;

export const STARTING_CASH = 250; // Normal default; actual value comes from DIFFICULTIES[id].startingCash
export const TOTAL_WAVES = 30;
export const CITY_SAFE_ZONE_KM = 3.1;
export const DISPLAY_KM_PER_WAVE = 0.1;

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
  baseOfferCount: 2,
  offersPerPlayer: 2,
  testOfferCount: 0, // 0 = use 2 + 2 * playerCount (4 items in single player)
} as const;

export function getTraderOfferCount(playerCount?: 1 | 2 | 3 | 4): number {
  if (playerCount === undefined && TRADER_CONFIG.testOfferCount > 0) {
    return TRADER_CONFIG.testOfferCount;
  }
  const p = playerCount ?? 1;
  return TRADER_CONFIG.baseOfferCount + TRADER_CONFIG.offersPerPlayer * p;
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

export const MAX_FOG_BEAMS = 4;
export const MAX_FOG_FLARES = 3;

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
  mat.customProgramCacheKey = () => 'nt-dir-fog-v4';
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
        uniform vec3 uBeamOrigins[4];
        uniform vec3 uBeamDirs[4];
        uniform vec4 uBeamParams[4];
        uniform vec3 uFlarePositions[3];
        uniform vec4 uFlareParams[3];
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

export function getWaveZombieCount(wave: number): number {
  return Math.round(5 + wave * 2.5);
}

export function getWaveSpawnInterval(wave: number): number {
  return Math.max(0.65, 1.65 - (wave - 1) * 0.08);
}

export function getWaveHpScale(wave: number): number {
  return Math.min(2.2, 1 + (wave - 1) * 0.08);
}

export function getMaxSingleZombieValueForWave(
  wave: number,
  playerCount: 1 | 2 | 3 | 4 = 1,
  difficulty: DifficultyId = 'normal',
): number {
  const baseHp = getBaselineZombieHp(playerCount, difficulty, wave);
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
  return Math.max(1, Math.round(baseHp * maxMult * DIFFICULTIES[difficulty].cashMultiplier));
}

export function getMaxPossibleCumulativeCash(
  completedWave: number,
  playerCount: 1 | 2 | 3 | 4 = 1,
  difficulty: DifficultyId = 'normal',
): number {
  let total = DIFFICULTIES[difficulty].startingCash;
  for (let w = 1; w <= completedWave; w++) {
    total += getWaveZombieCount(w) * getMaxSingleZombieValueForWave(w, playerCount, difficulty);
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

export function pickZombieSpawnForWave(wave: number): ZombieSpawnEntry {
  if (wave >= 10) {
    const jr = Math.random();
    if (jr < 0.01) {
      // Very rare Giant-sized Officer or Soldier
      return {
        type: Math.random() < 0.5 ? 'police' : 'soldier',
        sizeVariant: 'giant',
      };
    }
    if (jr < 0.04) {
      // Rare Brute-sized Officer or Soldier
      return {
        type: Math.random() < 0.5 ? 'police' : 'soldier',
        sizeVariant: 'brute',
      };
    }
  }
  return { type: pickZombieTypeForWave(wave), sizeVariant: 'normal' };
}

export function buildWaveSpawnQueue(wave: number): ZombieSpawnEntry[] {
  const count = getWaveZombieCount(wave);
  const giants: ZombieSpawnEntry[] = [];
  const rest: ZombieSpawnEntry[] = [];
  for (let i = 0; i < count; i++) {
    const entry = pickZombieSpawnForWave(wave);
    if (entry.type === 'giant' || entry.sizeVariant === 'giant') {
      giants.push(entry);
    } else {
      rest.push(entry);
    }
  }
  // Spawn slow giants first so they arrive during the main wave action
  return giants.concat(rest);
}
