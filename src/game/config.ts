import * as THREE from 'three';

export type WeaponId = 'pistol';

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  baseDamage: number;
  headshotMultiplier: number;
  fireInterval: number;
  magSize: number;
  reloadTime: number;
  range: number;
  spread: number;
}

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  pistol: {
    id: 'pistol',
    name: 'Service Pistol',
    baseDamage: 25,
    headshotMultiplier: 2.0,
    fireInterval: 0.26,
    magSize: 10,
    reloadTime: 1.0,
    range: 64,
    spread: 0.003,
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
    hp: 50,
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
    hp: 38,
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
    hp: 135,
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

export type UpgradeId =
  | 'repair'
  | 'damage'
  | 'fireRate'
  | 'magSize'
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
    description: '+25% Cart HP',
    baseCost: 40,
    costMultiplier: 1.15,
    maxLevel: 99,
  },
  damage: {
    id: 'damage',
    label: '+Damage',
    description: '+8 Bullet DMG',
    baseCost: 60,
    costMultiplier: 1.55,
    maxLevel: 8,
  },
  fireRate: {
    id: 'fireRate',
    label: '+Fire Rate',
    description: '14% Faster Shots',
    baseCost: 65,
    costMultiplier: 1.6,
    maxLevel: 6,
  },
  magSize: {
    id: 'magSize',
    label: '+Mag Size',
    description: '+4 Rounds / Mag',
    baseCost: 50,
    costMultiplier: 1.45,
    maxLevel: 6,
  },
  leftLantern: {
    id: 'leftLantern',
    label: 'Left Lanterns',
    description: '+Sight Left (-X)',
    baseCost: 55,
    costMultiplier: 1.65,
    maxLevel: 3,
  },
  rightLantern: {
    id: 'rightLantern',
    label: 'Right Lanterns',
    description: '+Sight Right (+X)',
    baseCost: 55,
    costMultiplier: 1.65,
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
