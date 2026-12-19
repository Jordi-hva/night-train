import * as THREE from 'three';

export type WeaponId =
  | 'pistol'
  | 'smg'
  | 'rifle'
  | 'lmg'
  | 'sniper'
  | 'shotgun';

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  shortLabel: string;
  description: string;
  price: number;
  baseDamage: number;
  headshotMultiplier: number;
  fireInterval: number;
  pellets: number;
  spread: number;
  auto: boolean;
  range: number;
  magSize: number;
  reloadTime: number;
}

export const WEAPON_ORDER: WeaponId[] = [
  'pistol',
  'smg',
  'rifle',
  'lmg',
  'sniper',
  'shotgun',
];

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  pistol: {
    id: 'pistol',
    name: 'Service Pistol',
    shortLabel: 'PST',
    description: '5 DMG · Semi · Med spread',
    price: 1,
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
  rifle: {
    id: 'rifle',
    name: 'Assault Rifle',
    shortLabel: 'AR',
    description: '8 DMG · Full Auto · Balanced',
    price: 1,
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
    description: '14 DMG · Bolt · Pinpoint',
    price: 1,
    baseDamage: 14,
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
    description: '5x5 DMG · Tight Cone · Pump',
    price: 1,
    baseDamage: 5,
    headshotMultiplier: 2.0,
    fireInterval: 0.8,
    pellets: 5,
    spread: 0.036,
    auto: false,
    range: 38,
    magSize: 10,
    reloadTime: 1.0,
  },
};

export type ZombieTypeId = 'shambler' | 'runner' | 'brute';

export interface ZombieTypeConfig {
  id: ZombieTypeId;
  label: string;
  hp: number;
  speed: number;
  damage: number;
  attackCooldown: number;
  cashReward: number;
  headshotBonus: number;
  scale: number;
  skinColor: number;
  shirtColor: number;
  pantsColor: number;
}

export const ZOMBIE_TYPES: Record<ZombieTypeId, ZombieTypeConfig> = {
  shambler: {
    id: 'shambler',
    label: 'Shambler',
    hp: 10,
    speed: 1.85,
    damage: 8,
    attackCooldown: 1.35,
    cashReward: 15,
    headshotBonus: 10,
    scale: 1.0,
    skinColor: 0x739c67,
    shirtColor: 0x3b4d63,
    pantsColor: 0x252b36,
  },
  runner: {
    id: 'runner',
    label: 'Runner',
    hp: 10,
    speed: 2.75,
    damage: 6,
    attackCooldown: 0.95,
    cashReward: 20,
    headshotBonus: 12,
    scale: 0.92,
    skinColor: 0x8ca860,
    shirtColor: 0x7c3434,
    pantsColor: 0x28242b,
  },
  brute: {
    id: 'brute',
    label: 'Brute',
    hp: 20,
    speed: 1.3,
    damage: 14,
    attackCooldown: 1.7,
    cashReward: 35,
    headshotBonus: 20,
    scale: 1.24,
    skinColor: 0x567350,
    shirtColor: 0x453b52,
    pantsColor: 0x1d1f26,
  },
};

export type MagCapacity = 10 | 20 | 30 | 50 | 100;

export interface MagTierConfig {
  capacity: MagCapacity;
  label: string;
  price: number;
  scrapRefund: number;
}

export const MAG_TIERS: Record<MagCapacity, MagTierConfig> = {
  10: { capacity: 10, label: '10-Rd Clip', price: 1, scrapRefund: 5 },
  20: { capacity: 20, label: '20-Rd Ext', price: 1, scrapRefund: 11 },
  30: { capacity: 30, label: '30-Rd Long', price: 1, scrapRefund: 18 },
  50: { capacity: 50, label: '50-Rd Quad', price: 1, scrapRefund: 32 },
  100: { capacity: 100, label: '100-Rd Drum', price: 1, scrapRefund: 64 },
};

export const MAG_CAPACITIES: MagCapacity[] = [10, 20, 30, 50, 100];

export type AttachmentId = 'laser' | 'reflex' | 'barrel';

export interface AttachmentConfig {
  id: AttachmentId;
  label: string;
  description: string;
  price: number;
}

export const ATTACHMENTS: Record<AttachmentId, AttachmentConfig> = {
  laser: {
    id: 'laser',
    label: 'Laser Sight',
    description: 'Aim beam on gun',
    price: 1,
  },
  reflex: {
    id: 'reflex',
    label: 'Reflex Sight',
    description: 'Glowing top dot',
    price: 1,
  },
  barrel: {
    id: 'barrel',
    label: 'Extended Barrel',
    description: '+25% Weapon DMG',
    price: 1,
  },
};

export type UpgradeId =
  | 'repair'
  | 'cartHp'
  | 'playerHp'
  | 'leftLantern'
  | 'rightLantern';

export interface UpgradeConfig {
  id: UpgradeId;
  label: string;
  description: string;
  baseCost: number;
  costMultiplier: number;
  maxLevel: number;
}

export const UPGRADES: Record<UpgradeId, UpgradeConfig> = {
  repair: {
    id: 'repair',
    label: 'Repair Cart',
    description: 'Full Heal ($1/HP)',
    baseCost: 1,
    costMultiplier: 1.0,
    maxLevel: 999,
  },
  cartHp: {
    id: 'cartHp',
    label: '+Cart Armor',
    description: '+50 Max Cart HP',
    baseCost: 1,
    costMultiplier: 1.0,
    maxLevel: 6,
  },
  playerHp: {
    id: 'playerHp',
    label: '+Armor Vest',
    description: '+25 Max Player HP',
    baseCost: 1,
    costMultiplier: 1.0,
    maxLevel: 6,
  },
  leftLantern: {
    id: 'leftLantern',
    label: 'Left Lanterns',
    description: '+Sight Left (-X)',
    baseCost: 1,
    costMultiplier: 1.0,
    maxLevel: 3,
  },
  rightLantern: {
    id: 'rightLantern',
    label: 'Right Lanterns',
    description: '+Sight Right (+X)',
    baseCost: 1,
    costMultiplier: 1.0,
    maxLevel: 3,
  },
};

export const CART_CONFIG = {
  deckY: 0.9,
  deckThickness: 0.14,
  width: 2.4,
  length: 3.6,
  walkHalfX: 0.96,
  walkHalfZ: 1.48,
  railHeight: 0.82,
  eyeHeight: 1.62,
  maxCartHp: 200,
  maxPlayerHp: 100,
  zombieStopX: 1.34,
  spawnDistMin: 44,
  spawnDistMax: 51,
  driveDuration: 3.5,
  driveMaxSpeed: 24,
} as const;

export const AMMO_BOX_CONFIG = {
  localX: 0,
  localY: CART_CONFIG.deckY,
  localZ: 1.38,
  refillRate: 3.0, // bullets per second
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

// Extreme fog: very close starting visibility (~8-10m), expanding up to ~36m at Lv 3
export const FOG_DENSITY = 0.155;

export const LANTERN_FOG_SCALES = [1.0, 0.68, 0.44, 0.27] as const;

export const FOG_UNIFORMS = {
  uLeftFogScale: { value: 1.0 },
  uRightFogScale: { value: 1.0 },
};

export function applyDirectionalFog(mat: THREE.Material): void {
  mat.customProgramCacheKey = () => 'nt-dir-fog';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLeftFogScale = FOG_UNIFORMS.uLeftFogScale;
    shader.uniforms.uRightFogScale = FOG_UNIFORMS.uRightFogScale;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <fog_pars_vertex>',
        `#include <fog_pars_vertex>
        varying float vNtWorldX;`,
      )
      .replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
        vec4 ntWp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          ntWp = instanceMatrix * ntWp;
        #endif
        ntWp = modelMatrix * ntWp;
        vNtWorldX = ntWp.x;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <fog_pars_fragment>',
        `#include <fog_pars_fragment>
        uniform float uLeftFogScale;
        uniform float uRightFogScale;
        varying float vNtWorldX;`,
      )
      .replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
          float ntSideScale = mix(uLeftFogScale, uRightFogScale, smoothstep(-1.6, 1.6, vNtWorldX));
          float ntDensity = fogDensity * ntSideScale;
          float fogFactor = 1.0 - exp( - ntDensity * ntDensity * vFogDepth * vFogDepth );
          gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
        #endif`,
      );
  };
}

export function getWaveZombieCount(wave: number): number {
  return Math.round(6 + wave * 3.5);
}

export function getWaveSpawnInterval(wave: number): number {
  return Math.max(0.55, 1.55 - (wave - 1) * 0.11);
}

export function getWaveHpScale(wave: number): number {
  return 1 + (wave - 1) * 0.14;
}

export function getWaveSpeedScale(wave: number): number {
  return Math.min(1.5, 1 + (wave - 1) * 0.05);
}

export function pickZombieTypeForWave(wave: number): ZombieTypeId {
  const r = Math.random();
  if (wave >= 3 && r < 0.18) {
    return 'brute';
  }
  if (wave >= 2 && r < 0.45) {
    return 'runner';
  }
  return 'shambler';
}
