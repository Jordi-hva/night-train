import * as THREE from 'three';
import {
  AMMO_EFFECTS,
  CART_CONFIG,
  ZOMBIE_TYPES,
  ZombieSizeVariant,
  ZombieTypeId,
  applyDirectionalFog,
  getBaselineZombieHp,
  getWaveSpeedScale,
  getZombieVariantMultipliers,
  isWallLocation,
} from './config';
import { GameState, ZombieData, ZombieSide, addCashWithMultiplier } from './state';
import type { NetZombieSnap } from './net';

interface ZombieRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headMesh: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  bodyMat: THREE.MeshLambertMaterial;
  shirtMat: THREE.MeshLambertMaterial;
  pantsMat: THREE.MeshLambertMaterial;
  headMat: THREE.MeshLambertMaterial;
  iceBlock: THREE.Mesh;
  hardhatMesh: THREE.Group | null;
  healRing: THREE.Mesh | null;
  muzzlePoint: THREE.Object3D | null;
  muzzleFlash: THREE.Mesh | null;
  baseSkinColor: number;
  baseShirtColor: number;
  basePantsColor: number;
  scale: number;
}

export interface SpawnZombieOptions {
  forcedSide?: ZombieSide;
  isScout?: boolean;
  canClimbDeck?: boolean;
  scoutBiasSide?: -1 | 1 | 0;
  spawnPos?: { x: number; z: number; y?: number };
}

export interface ZombieManager {
  hitTargets: THREE.Object3D[];
  spawnZombie: (
    state: GameState,
    typeId: ZombieTypeId,
    sizeVariant?: ZombieSizeVariant,
    options?: SpawnZombieOptions,
  ) => void;
  damageZombie: (
    state: GameState,
    zombieId: number,
    damage: number,
    isHeadshot: boolean,
    awardCash?: boolean,
  ) => {
    killed: boolean;
    cashEarned: number;
    appliedDamage: number;
    armored: boolean;
    shattered: boolean;
    helmetPopped?: boolean;
    type?: ZombieTypeId;
  };
  applyShock: (
    state: GameState,
    zombieId: number,
    duration?: number,
    ignoreCooldown?: boolean,
  ) => boolean;
  applyFreeze: (state: GameState, zombieId: number, duration?: number) => void;
  applyToxic: (state: GameState, zombieId: number, duration?: number) => void;
  update: (
    dt: number,
    state: GameState,
    onCartAttacked: (damage: number, zombie: ZombieData) => void,
    onToxicKill?: (zombie: ZombieData) => void,
    onToxicTick?: (zombie: ZombieData, damage: number) => void,
    onRangedShot?: (zombie: ZombieData, muzzleWorldPos: THREE.Vector3) => void,
    onMedicHeal?: (
      zombie: ZombieData,
      healed: Array<{ zombie: ZombieData; amount: number }>,
    ) => void,
    onPlayerAttacked?: (damage: number, zombie: ZombieData) => void,
    onDeckSpikeHit?: (zombie: ZombieData) => void,
    onGravediggerDig?: (zombie: ZombieData, digCount: number) => void,
    onGravediggerSpawn?: (zombie: ZombieData) => void,
  ) => void;
  syncFromRemote: (
    state: GameState,
    remoteZombies: NetZombieSnap[],
    dt: number,
  ) => void;
  forceRemove: (state: GameState, zombieId: number) => void;
  setThermalMode: (enabled: boolean) => void;
  clearAll: (state: GameState) => void;
  dispose: () => void;
}

const _muzzlePos = new THREE.Vector3();

const SHARED_GEO = {
  torso: new THREE.BoxGeometry(0.56, 0.72, 0.34),
  head: new THREE.BoxGeometry(0.46, 0.46, 0.46),
  eyeStrip: new THREE.BoxGeometry(0.1, 0.06, 0.04),
  arm: new THREE.BoxGeometry(0.18, 0.6, 0.18),
  leg: new THREE.BoxGeometry(0.22, 0.62, 0.24),
  iceBlock: new THREE.BoxGeometry(0.92, 1.98, 0.78),
  vest: new THREE.BoxGeometry(0.6, 0.54, 0.41),
  helmet: new THREE.BoxGeometry(0.52, 0.24, 0.52),
  helmetRim: new THREE.BoxGeometry(0.56, 0.06, 0.56),
  capCrown: new THREE.BoxGeometry(0.49, 0.14, 0.49),
  capBrim: new THREE.BoxGeometry(0.46, 0.05, 0.24),
  capBadge: new THREE.BoxGeometry(0.1, 0.07, 0.04),
  pistol: new THREE.BoxGeometry(0.08, 0.1, 0.26),
  rifle: new THREE.BoxGeometry(0.09, 0.11, 0.62),
  enemyFlash: new THREE.BoxGeometry(0.14, 0.14, 0.14),
  shield: new THREE.BoxGeometry(0.68, 1.38, 0.08),
  shieldVisor: new THREE.BoxGeometry(0.36, 0.16, 0.09),
  crossV: new THREE.BoxGeometry(0.11, 0.34, 0.05),
  crossH: new THREE.BoxGeometry(0.34, 0.11, 0.05),
  healRing: new THREE.RingGeometry(0.55, 0.72, 20),
  hazTank: new THREE.BoxGeometry(0.36, 0.56, 0.22),
  axeHandle: new THREE.BoxGeometry(0.06, 0.78, 0.06),
  axeBlade: new THREE.BoxGeometry(0.24, 0.16, 0.05),
  axePick: new THREE.BoxGeometry(0.14, 0.05, 0.05),
  fireBrim: new THREE.BoxGeometry(0.58, 0.06, 0.68),
  fireShield: new THREE.BoxGeometry(0.16, 0.16, 0.04),
  scbaTank: new THREE.BoxGeometry(0.16, 0.52, 0.16),
  graveBrim: new THREE.BoxGeometry(0.76, 0.05, 0.76),
  graveCrown: new THREE.BoxGeometry(0.42, 0.24, 0.42),
  graveLantern: new THREE.BoxGeometry(0.12, 0.18, 0.12),
  shovelHandle: new THREE.BoxGeometry(0.055, 1.05, 0.055),
  shovelBlade: new THREE.BoxGeometry(0.24, 0.28, 0.045),
  suitShirt: new THREE.BoxGeometry(0.2, 0.4, 0.05),
  suitTie: new THREE.BoxGeometry(0.065, 0.36, 0.055),
  briefcase: new THREE.BoxGeometry(0.12, 0.34, 0.44),
  briefcaseHandle: new THREE.BoxGeometry(0.05, 0.08, 0.16),
  headband: new THREE.BoxGeometry(0.5, 0.09, 0.5),
};

export function createZombieManager(scene: THREE.Scene): ZombieManager {
  const rigs = new Map<number, ZombieRig>();
  const hitTargets: THREE.Object3D[] = [];
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff5a36 });
  const iceMat = new THREE.MeshLambertMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.28,
    flatShading: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  applyDirectionalFog(iceMat);

  const thermalHotMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, fog: false });
  const thermalGearMat = new THREE.MeshBasicMaterial({ color: 0xd1d5db, fog: false });
  const thermalSavedMats: Array<{
    mesh: THREE.Mesh;
    mat: THREE.Material | THREE.Material[];
  }> = [];
  let thermalActive = false;

  const rebuildHitTargets = () => {
    hitTargets.length = 0;
    rigs.forEach((rig) => {
      hitTargets.push(rig.headMesh);
      hitTargets.push(rig.bodyGroup);
    });
  };

  const removeRig = (id: number) => {
    const rig = rigs.get(id);
    if (!rig) return;
    scene.remove(rig.root);
    rig.bodyMat.dispose();
    rig.shirtMat.dispose();
    rig.pantsMat.dispose();
    rig.headMat.dispose();
    rigs.delete(id);
    rebuildHitTargets();
  };

  const makeZombieMat = (color: number) => {
    const mat = new THREE.MeshLambertMaterial({ color, flatShading: true });
    applyDirectionalFog(mat);
    return mat;
  };

  const policeVestMat = makeZombieMat(0x1b2430);
  const policeCapMat = makeZombieMat(0x162b47);
  const goldBadgeMat = makeZombieMat(0xfbbf24);
  const soldierVestMat = makeZombieMat(0x2f3b28);
  const soldierHelmetMat = makeZombieMat(0x36442d);
  const enemyGunMat = makeZombieMat(0x1f242c);
  const enemyFlashMat = new THREE.MeshBasicMaterial({ color: 0xffdf6b });
  const shieldMat = makeZombieMat(0x1e293b);
  const shieldVisorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
  const hardhatMat = makeZombieMat(0xfacc15);
  const redCrossMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const hazTankMat = makeZombieMat(0x84cc16);
  const hazVisorMat = new THREE.MeshBasicMaterial({ color: 0xa3e635 });
  const fireStripeMat = makeZombieMat(0xfacc15);
  const fireHelmetMat = makeZombieMat(0xdc2626);
  const fireAxeWoodMat = makeZombieMat(0x78350f);
  const fireAxeSteelMat = makeZombieMat(0xcbd5e1);
  const scbaMat = makeZombieMat(0xeab308);
  const graveHatMat = makeZombieMat(0x292524);
  const graveLanternMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const shovelBladeMat = makeZombieMat(0x94a3b8);
  const suitShirtMat = makeZombieMat(0xf8fafc);
  const suitTieMat = makeZombieMat(0xdc2626);
  const briefcaseMat = makeZombieMat(0x713f12);
  const gymBandMat = makeZombieMat(0xf43f5e);
  const healRingMat = new THREE.MeshBasicMaterial({
    color: 0x4ade80,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Pooled flying hardhat debris (zero runtime allocations!)
  interface FlyingHelmet {
    mesh: THREE.Group;
    vx: number;
    vy: number;
    vz: number;
    life: number;
  }
  const flyingHelmets: FlyingHelmet[] = Array.from({ length: 6 }, () => {
    const g = new THREE.Group();
    const dome = new THREE.Mesh(SHARED_GEO.helmet, hardhatMat);
    const rim = new THREE.Mesh(SHARED_GEO.helmetRim, hardhatMat);
    rim.position.y = -0.09;
    g.add(dome, rim);
    g.visible = false;
    scene.add(g);
    return { mesh: g, vx: 0, vy: 0, vz: 0, life: 0 };
  });
  const spawnFlyingHelmet = (worldX: number, worldY: number, worldZ: number) => {
    const slot = flyingHelmets.find((h) => h.life <= 0) ?? flyingHelmets[0];
    slot.mesh.position.set(worldX, worldY, worldZ);
    slot.mesh.rotation.set(0, Math.random() * Math.PI * 2, 0);
    slot.vx = (Math.random() - 0.5) * 4.5;
    slot.vy = 3.8 + Math.random() * 1.8;
    slot.vz = (Math.random() - 0.5) * 4.5;
    slot.life = 1.4;
    slot.mesh.visible = true;
  };
  const animateFlyingHelmets = (dt: number) => {
    for (const h of flyingHelmets) {
      if (h.life <= 0) continue;
      h.life -= dt;
      h.vy -= 14.5 * dt;
      h.mesh.position.x += h.vx * dt;
      h.mesh.position.y += h.vy * dt;
      h.mesh.position.z += h.vz * dt;
      h.mesh.rotation.x += dt * 7;
      h.mesh.rotation.z += dt * 5;
      if (h.mesh.position.y < 0.08) {
        h.mesh.position.y = 0.08;
        h.vy *= -0.35;
        h.vx *= 0.65;
        h.vz *= 0.65;
      }
      if (h.life <= 0) h.mesh.visible = false;
    }
  };

  const createRig = (data: ZombieData): ZombieRig => {
    const cfg = ZOMBIE_TYPES[data.type];
    const variantMult = getZombieVariantMultipliers(data.sizeVariant ?? 'normal');
    const finalScale = cfg.scale * variantMult.scale;
    const root = new THREE.Group();
    root.position.set(data.x, data.y, data.z);
    root.rotation.y = Math.atan2(data.targetX - data.x, data.targetZ - data.z);
    root.scale.setScalar(finalScale);

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const headMat = makeZombieMat(cfg.skinColor);
    const bodyMat = makeZombieMat(cfg.skinColor);
    const shirtMat = makeZombieMat(cfg.shirtColor);
    const pantsMat = makeZombieMat(cfg.pantsColor);

    const leftLeg = new THREE.Mesh(SHARED_GEO.leg, pantsMat);
    leftLeg.position.set(-0.15, 0.31, 0);
    leftLeg.userData = { zombieId: data.id, isHead: false };

    const rightLeg = new THREE.Mesh(SHARED_GEO.leg, pantsMat);
    rightLeg.position.set(0.15, 0.31, 0);
    rightLeg.userData = { zombieId: data.id, isHead: false };

    const torso = new THREE.Mesh(SHARED_GEO.torso, shirtMat);
    torso.position.set(0, 0.98, 0);
    torso.userData = { zombieId: data.id, isHead: false };

    const leftArm = new THREE.Mesh(SHARED_GEO.arm, bodyMat);
    leftArm.position.set(-0.37, 1.18, 0.24);
    leftArm.rotation.x = -Math.PI * 0.44;
    leftArm.userData = { zombieId: data.id, isHead: false };

    const rightArm = new THREE.Mesh(SHARED_GEO.arm, bodyMat);
    rightArm.position.set(0.37, 1.18, 0.24);
    rightArm.rotation.x = -Math.PI * 0.44;
    rightArm.userData = { zombieId: data.id, isHead: false };

    bodyGroup.add(leftLeg, rightLeg, torso, leftArm, rightArm);

    const headMesh = new THREE.Mesh(SHARED_GEO.head, headMat);
    headMesh.position.set(0, 1.59, 0);
    headMesh.userData = { zombieId: data.id, isHead: true };

    const leftEye = new THREE.Mesh(SHARED_GEO.eyeStrip, eyeMat);
    leftEye.position.set(-0.11, 0.04, 0.22);
    leftEye.userData = { zombieId: data.id, isHead: true };

    const rightEye = new THREE.Mesh(SHARED_GEO.eyeStrip, eyeMat);
    rightEye.position.set(0.11, 0.04, 0.22);
    rightEye.userData = { zombieId: data.id, isHead: true };

    headMesh.add(leftEye, rightEye);
    root.add(headMesh);

    let muzzlePoint: THREE.Object3D | null = null;
    let muzzleFlash: THREE.Mesh | null = null;
    let hardhatMesh: THREE.Group | null = null;
    let healRing: THREE.Mesh | null = null;

    if (data.type === 'police') {
      // Tactical vest (halves body damage)
      const vest = new THREE.Mesh(SHARED_GEO.vest, policeVestMat);
      vest.position.set(0, 0.99, 0);
      vest.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(vest);

      // Police cap (purely visual — full headshot damage)
      const capCrown = new THREE.Mesh(SHARED_GEO.capCrown, policeCapMat);
      capCrown.position.set(0, 0.25, 0);
      capCrown.userData = { zombieId: data.id, isHead: true };
      const capBrim = new THREE.Mesh(SHARED_GEO.capBrim, policeVestMat);
      capBrim.position.set(0, 0.19, 0.27);
      capBrim.userData = { zombieId: data.id, isHead: true };
      const badge = new THREE.Mesh(SHARED_GEO.capBadge, goldBadgeMat);
      badge.position.set(0, 0.25, 0.255);
      badge.userData = { zombieId: data.id, isHead: true };
      headMesh.add(capCrown, capBrim, badge);

      // Handgun held forward on right arm
      const gun = new THREE.Mesh(SHARED_GEO.pistol, enemyGunMat);
      gun.position.set(0.37, 1.18, 0.58);
      gun.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(gun);

      muzzlePoint = new THREE.Object3D();
      muzzlePoint.position.set(0.37, 1.19, 0.74);
      bodyGroup.add(muzzlePoint);

      muzzleFlash = new THREE.Mesh(SHARED_GEO.enemyFlash, enemyFlashMat);
      muzzleFlash.position.copy(muzzlePoint.position);
      muzzleFlash.visible = false;
      bodyGroup.add(muzzleFlash);
    } else if (data.type === 'soldier') {
      // Heavy military plate vest (halves body damage)
      const vest = new THREE.Mesh(SHARED_GEO.vest, soldierVestMat);
      vest.position.set(0, 0.99, 0);
      vest.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(vest);

      // Military helmet (halves head damage too!)
      const helmet = new THREE.Mesh(SHARED_GEO.helmet, soldierHelmetMat);
      helmet.position.set(0, 0.22, 0);
      helmet.userData = { zombieId: data.id, isHead: true };
      const helmetRim = new THREE.Mesh(SHARED_GEO.helmetRim, soldierVestMat);
      helmetRim.position.set(0, 0.13, 0);
      helmetRim.userData = { zombieId: data.id, isHead: true };
      headMesh.add(helmet, helmetRim);

      // 3-round burst carbine
      const rifle = new THREE.Mesh(SHARED_GEO.rifle, enemyGunMat);
      rifle.position.set(0.28, 1.16, 0.58);
      rifle.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(rifle);

      muzzlePoint = new THREE.Object3D();
      muzzlePoint.position.set(0.28, 1.17, 0.92);
      bodyGroup.add(muzzlePoint);

      muzzleFlash = new THREE.Mesh(SHARED_GEO.enemyFlash, enemyFlashMat);
      muzzleFlash.position.copy(muzzlePoint.position);
      muzzleFlash.visible = false;
      bodyGroup.add(muzzleFlash);
    } else if (data.type === 'riot') {
      const vest = new THREE.Mesh(SHARED_GEO.vest, policeVestMat);
      vest.position.set(0, 0.99, 0);
      vest.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(vest);

      const helmet = new THREE.Mesh(SHARED_GEO.helmet, shieldMat);
      helmet.position.set(0, 0.22, 0);
      helmet.userData = { zombieId: data.id, isHead: true };
      headMesh.add(helmet);

      // Shield covers left/center ~75% of body; right arm, pistol, & upper rim stick out!
      const shield = new THREE.Mesh(SHARED_GEO.shield, shieldMat);
      shield.position.set(-0.18, 0.98, 0.42);
      shield.userData = { zombieId: data.id, isHead: false, isShield: true };
      const visor = new THREE.Mesh(SHARED_GEO.shieldVisor, shieldVisorMat);
      visor.position.set(-0.18, 1.38, 0.43);
      visor.userData = { zombieId: data.id, isHead: false, isShield: true };
      bodyGroup.add(shield, visor);

      // Right arm sticks out holding pistol
      const gun = new THREE.Mesh(SHARED_GEO.pistol, enemyGunMat);
      gun.position.set(0.42, 1.18, 0.58);
      gun.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(gun);
      muzzlePoint = new THREE.Object3D();
      muzzlePoint.position.set(0.42, 1.19, 0.74);
      bodyGroup.add(muzzlePoint);
      muzzleFlash = new THREE.Mesh(SHARED_GEO.enemyFlash, enemyFlashMat);
      muzzleFlash.position.copy(muzzlePoint.position);
      muzzleFlash.visible = false;
      bodyGroup.add(muzzleFlash);
    } else if (data.type === 'worker') {
      const vest = new THREE.Mesh(SHARED_GEO.vest, hardhatMat);
      vest.position.set(0, 0.99, 0);
      vest.scale.set(0.98, 0.88, 0.95);
      vest.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(vest);

      // Pop-off yellow hardhat (absorbs first headshot!)
      hardhatMesh = new THREE.Group();
      const dome = new THREE.Mesh(SHARED_GEO.helmet, hardhatMat);
      dome.userData = { zombieId: data.id, isHead: true };
      const rim = new THREE.Mesh(SHARED_GEO.helmetRim, hardhatMat);
      rim.position.y = -0.09;
      rim.userData = { zombieId: data.id, isHead: true };
      hardhatMesh.add(dome, rim);
      hardhatMesh.position.set(0, 0.23, 0);
      headMesh.add(hardhatMesh);
    } else if (data.type === 'medic') {
      const cv = new THREE.Mesh(SHARED_GEO.crossV, redCrossMat);
      cv.position.set(0, 1.04, 0.18);
      cv.userData = { zombieId: data.id, isHead: false };
      const ch = new THREE.Mesh(SHARED_GEO.crossH, redCrossMat);
      ch.position.set(0, 1.04, 0.18);
      ch.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(cv, ch);

      healRing = new THREE.Mesh(SHARED_GEO.healRing, healRingMat);
      healRing.rotation.x = -Math.PI / 2;
      healRing.position.y = 0.08;
      healRing.visible = false;
      root.add(healRing);
    } else if (data.type === 'hazmat') {
      const tank = new THREE.Mesh(SHARED_GEO.hazTank, hazTankMat);
      tank.position.set(0, 1.05, -0.26);
      tank.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(tank);
      const visor = new THREE.Mesh(SHARED_GEO.shieldVisor, hazVisorMat);
      visor.scale.set(0.95, 1.1, 0.7);
      visor.position.set(0, 0.03, 0.22);
      visor.userData = { zombieId: data.id, isHead: true };
      headMesh.add(visor);
    } else if (data.type === 'firefighter') {
      // High-visibility lime-yellow reflective turnout stripes on chest & hem
      const stripeTop = new THREE.Mesh(SHARED_GEO.helmetRim, fireStripeMat);
      stripeTop.scale.set(1.06, 1.15, 0.68);
      stripeTop.position.set(0, 1.12, 0);
      stripeTop.userData = { zombieId: data.id, isHead: false };
      const stripeLow = new THREE.Mesh(SHARED_GEO.helmetRim, fireStripeMat);
      stripeLow.scale.set(1.06, 1.15, 0.68);
      stripeLow.position.set(0, 0.78, 0);
      stripeLow.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(stripeTop, stripeLow);

      // Dual yellow SCBA oxygen cylinders on back
      for (const sx of [-0.12, 0.12]) {
        const tank = new THREE.Mesh(SHARED_GEO.scbaTank, scbaMat);
        tank.position.set(sx, 1.04, -0.24);
        tank.userData = { zombieId: data.id, isHead: false };
        bodyGroup.add(tank);
      }

      // Classic red firefighter helmet with flared rear neck brim & yellow front shield
      const helm = new THREE.Mesh(SHARED_GEO.helmet, fireHelmetMat);
      helm.position.set(0, 0.24, 0);
      helm.userData = { zombieId: data.id, isHead: true };
      const brim = new THREE.Mesh(SHARED_GEO.fireBrim, fireHelmetMat);
      brim.position.set(0, 0.12, -0.09);
      brim.rotation.x = 0.08;
      brim.userData = { zombieId: data.id, isHead: true };
      const badge = new THREE.Mesh(SHARED_GEO.fireShield, goldBadgeMat);
      badge.position.set(0, 0.24, 0.26);
      badge.userData = { zombieId: data.id, isHead: true };
      headMesh.add(helm, brim, badge);

      // Steel fire-axe with wooden hickory handle attached to rightArm so it swings with chops
      const axeGroup = new THREE.Group();
      axeGroup.position.set(0, -0.26, 0);
      axeGroup.rotation.x = Math.PI * 0.5;
      const axeHandle = new THREE.Mesh(SHARED_GEO.axeHandle, fireAxeWoodMat);
      axeHandle.position.set(0, 0.22, 0);
      axeHandle.userData = { zombieId: data.id, isHead: false };
      const axeBlade = new THREE.Mesh(SHARED_GEO.axeBlade, fireAxeSteelMat);
      axeBlade.position.set(0, 0.56, 0.11);
      axeBlade.rotation.y = Math.PI / 2;
      axeBlade.userData = { zombieId: data.id, isHead: false };
      const axePick = new THREE.Mesh(SHARED_GEO.axePick, fireAxeSteelMat);
      axePick.position.set(0, 0.57, -0.08);
      axePick.rotation.y = Math.PI / 2;
      axePick.userData = { zombieId: data.id, isHead: false };
      axeGroup.add(axeHandle, axeBlade, axePick);
      rightArm.add(axeGroup);
    } else if (data.type === 'gravedigger') {
      // Wide-brimmed dark cemetery hat
      const brim = new THREE.Mesh(SHARED_GEO.graveBrim, graveHatMat);
      brim.position.set(0, 0.19, 0);
      brim.userData = { zombieId: data.id, isHead: true };
      const crown = new THREE.Mesh(SHARED_GEO.graveCrown, graveHatMat);
      crown.position.set(0, 0.33, 0);
      crown.userData = { zombieId: data.id, isHead: true };
      headMesh.add(brim, crown);

      // Small glowing amber belt lantern on left hip (emissive only, zero dynamic light)
      const lantern = new THREE.Mesh(SHARED_GEO.graveLantern, graveLanternMat);
      lantern.position.set(-0.33, 0.72, 0.12);
      lantern.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(lantern);

      // Long-handled digging shovel attached to rightArm so it scoops during dig animations
      const shovelGroup = new THREE.Group();
      shovelGroup.position.set(0, -0.26, 0);
      shovelGroup.rotation.x = Math.PI * 0.45;
      const shaft = new THREE.Mesh(SHARED_GEO.shovelHandle, fireAxeWoodMat);
      shaft.position.set(0, 0.1, 0);
      shaft.userData = { zombieId: data.id, isHead: false };
      const spade = new THREE.Mesh(SHARED_GEO.shovelBlade, shovelBladeMat);
      spade.position.set(0, -0.45, 0.03);
      spade.rotation.x = 0.22;
      spade.userData = { zombieId: data.id, isHead: false };
      shovelGroup.add(shaft, spade);
      rightArm.add(shovelGroup);
    } else if (data.type === 'businessman') {
      // Crisp white shirt front + red tie over dark suit jacket
      const shirt = new THREE.Mesh(SHARED_GEO.suitShirt, suitShirtMat);
      shirt.position.set(0, 1.1, 0.17);
      shirt.userData = { zombieId: data.id, isHead: false };
      const tie = new THREE.Mesh(SHARED_GEO.suitTie, suitTieMat);
      tie.position.set(0, 1.04, 0.185);
      tie.userData = { zombieId: data.id, isHead: false };
      bodyGroup.add(shirt, tie);

      // Brown leather briefcase dangling from right hand
      const caseGroup = new THREE.Group();
      caseGroup.position.set(0.04, -0.34, 0);
      caseGroup.rotation.x = Math.PI * 0.44;
      const caseBody = new THREE.Mesh(SHARED_GEO.briefcase, briefcaseMat);
      caseBody.position.set(0, -0.18, 0);
      caseBody.userData = { zombieId: data.id, isHead: false };
      const caseHandle = new THREE.Mesh(SHARED_GEO.briefcaseHandle, graveHatMat);
      caseHandle.position.set(0, 0.02, 0);
      caseHandle.userData = { zombieId: data.id, isHead: false };
      caseGroup.add(caseBody, caseHandle);
      rightArm.add(caseGroup);
    } else if (data.type === 'gymRunner' || data.type === 'gymBrute') {
      const band = new THREE.Mesh(SHARED_GEO.headband, gymBandMat);
      band.position.set(0, 0.14, 0);
      band.userData = { zombieId: data.id, isHead: true };
      headMesh.add(band);
    }

    // Lightweight translucent low-poly ice cube for Freeze effect (shared geo/mat)
    const iceBlock = new THREE.Mesh(SHARED_GEO.iceBlock, iceMat);
    iceBlock.position.set(0, 0.99, 0.04);
    iceBlock.visible = false;
    iceBlock.renderOrder = 2;
    iceBlock.userData = { zombieId: data.id, isHead: false };
    root.add(iceBlock);

    scene.add(root);
    return {
      root,
      bodyGroup,
      headMesh,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      bodyMat,
      shirtMat,
      pantsMat,
      headMat,
      iceBlock,
      hardhatMesh,
      healRing,
      muzzlePoint,
      muzzleFlash,
      baseSkinColor: cfg.skinColor,
      baseShirtColor: cfg.shirtColor,
      basePantsColor: cfg.pantsColor,
      scale: finalScale,
    };
  };

  return {
    hitTargets,
    spawnZombie(
      state: GameState,
      typeId: ZombieTypeId,
      sizeVariant: ZombieSizeVariant = 'normal',
      options?: SpawnZombieOptions,
    ) {
      const cfg = ZOMBIE_TYPES[typeId];
      const variantMult = getZombieVariantMultipliers(sizeVariant);
      let side: ZombieSide;
      if (options?.forcedSide) {
        side = options.forcedSide;
      } else {
        const sideRoll = Math.random();
        side = sideRoll < 0.28 ? 'front' : sideRoll < 0.64 ? 'left' : 'right';
      }

      let x = 0;
      let y = 0;
      let z = 0;
      let targetX = 0;
      let targetZ = 0;

      if (options?.spawnPos) {
        x = options.spawnPos.x;
        z = options.spawnPos.z;
        y = options.spawnPos.y ?? 0;
        if (side === 'front') {
          targetX = (Math.random() - 0.5) * 0.72;
          targetZ = CART_CONFIG.zombieStopFrontZ;
        } else {
          targetX =
            side === 'left' ? -CART_CONFIG.zombieStopX : CART_CONFIG.zombieStopX;
          targetZ = (Math.random() - 0.5) * (CART_CONFIG.length - 0.75);
        }
      } else {
        const dist =
          CART_CONFIG.spawnDistMin +
          Math.random() * (CART_CONFIG.spawnDistMax - CART_CONFIG.spawnDistMin);

        if (side === 'front') {
          const bias = options?.scoutBiasSide ?? 0;
          const currStop = state.stops[0];
          const wallLeft = Boolean(currStop && isWallLocation(currStop.left));
          const wallRight = Boolean(currStop && isWallLocation(currStop.right));
          let angle =
            bias !== 0
              ? bias * (0.28 + Math.random() * 0.35)
              : (Math.random() - 0.5) * 0.85;
          // Keep front zombies away from the corner of a walled flank so they don't sneak around it
          if (wallLeft && !wallRight) {
            angle = -0.06 + Math.random() * 0.48;
          } else if (wallRight && !wallLeft) {
            angle = 0.06 - Math.random() * 0.48;
          }
          x = Math.sin(angle) * dist;
          z = -Math.cos(angle) * dist;
          targetX = (Math.random() - 0.5) * 0.72;
          targetZ = CART_CONFIG.zombieStopFrontZ;
        } else {
          // Spawn deep behind the fog across varied approach angles (±42 deg off side axis)
          const angle = (Math.random() - 0.5) * 1.46;
          x = (side === 'left' ? -1 : 1) * Math.cos(angle) * dist;
          z = Math.sin(angle) * dist;
          targetX =
            side === 'left' ? -CART_CONFIG.zombieStopX : CART_CONFIG.zombieStopX;
          targetZ = (Math.random() - 0.5) * (CART_CONFIG.length - 0.75);
        }

        // Ensure zombie never spawns overlapping a tree, shrub, or car wreck
        if (state.obstacles.length > 0) {
          const zRad = 0.5 * cfg.scale;
          for (let k = 0; k < state.obstacles.length; k++) {
            const o = state.obstacles[k];
            const ox = x - o.x;
            const oz = z - o.z;
            const minD = o.radius + zRad + 0.35;
            const od = Math.hypot(ox, oz);
            if (od < minD) {
              const nx = od > 0.01 ? ox / od : 1;
              const nz = od > 0.01 ? oz / od : 0;
              x = o.x + nx * minD;
              z = o.z + nz * minD;
            }
          }
        }
      }

      const baselineHp = getBaselineZombieHp(
        state.playerCount,
        state.difficulty,
        state.wave,
      );
      const hp = Math.round(baselineHp * cfg.hpMultiplier * variantMult.hp);
      const speed =
        cfg.speed *
        variantMult.speed *
        getWaveSpeedScale(state.wave) *
        (0.92 + Math.random() * 0.16);

      const stopDist =
        cfg.rangedMinDist !== undefined && cfg.rangedMaxDist !== undefined
          ? cfg.rangedMinDist +
            Math.random() * (cfg.rangedMaxDist - cfg.rangedMinDist)
          : 0;

      const data: ZombieData = {
        id: state.nextZombieId++,
        type: typeId,
        sizeVariant: sizeVariant === 'normal' ? undefined : sizeVariant,
        x,
        y,
        z,
        targetX,
        targetZ,
        side,
        hp,
        maxHp: hp,
        spawnHp: hp,
        speed,
        damage: Math.round(cfg.damage * variantMult.damage),
        attackCooldown: cfg.attackCooldown,
        attackTimer: stopDist > 0 ? 0.65 : 0.45,
        state: 'walking',
        walkPhase: Math.random() * Math.PI * 2,
        hitFlashTimer: 0,
        headHitFlashTimer: 0,
        lungeTimer: 0,
        deathTimer: 0,
        shockTimer: 0,
        shockCooldown: 0,
        freezeTimer: 0,
        toxicTimer: 0,
        toxicTickTimer: 0,
        stopDist,
        burstRemaining: 0,
        burstTimer: 0,
        muzzleFlashTimer: 0,
        helmetHp: cfg.hasHelmet ? 1 : 0,
        hasShield: Boolean(cfg.hasShield),
        healTimer: cfg.isMedic ? 2.8 : undefined,
        healFlashTimer: 0,
        healJumpTimer: 0,
        digTargetDist: cfg.isGravedigger ? 10 + Math.random() * 15 : undefined,
        digCount: cfg.isGravedigger ? 0 : undefined,
        digTimer: cfg.isGravedigger ? 0 : undefined,
        hasDug: cfg.isGravedigger ? false : undefined,
        canClimbDeck: Boolean(options?.canClimbDeck),
        onDeck: false,
        deckSpikeHits: 0,
        isScout: Boolean(options?.isScout),
        forcedSide: side,
      };

      state.zombies.push(data);
      rigs.set(data.id, createRig(data));
      rebuildHitTargets();
    },

    damageZombie(
      state: GameState,
      zombieId: number,
      damage: number,
      isHeadshot: boolean,
      awardCash = true,
    ) {
      const z = state.zombies.find((item) => item.id === zombieId);
      if (!z || z.state === 'dying') {
        return {
          killed: false,
          cashEarned: 0,
          appliedDamage: 0,
          armored: false,
          shattered: false,
        };
      }

      const cfg = ZOMBIE_TYPES[z.type];

      // Construction Worker hardhat absorbs the FIRST headshot and pops off!
      if (isHeadshot && (z.helmetHp ?? 0) > 0) {
        z.helmetHp = 0;
        z.headHitFlashTimer = 0.14;
        const rig = rigs.get(z.id);
        if (rig?.hardhatMesh) {
          rig.hardhatMesh.visible = false;
          spawnFlyingHelmet(z.x, 1.78 * (rig.scale || 1), z.z);
        }
        return {
          killed: false,
          cashEarned: 0,
          appliedDamage: 0,
          armored: true,
          shattered: false,
          helmetPopped: true,
          type: z.type,
        };
      }

      const armorMult = isHeadshot
        ? (cfg.headDamageMultiplier ?? 1.0)
        : (cfg.bodyDamageMultiplier ?? 1.0);
      const shattered = z.freezeTimer > 0;
      const shatterMult = shattered ? AMMO_EFFECTS.freezeShatterMult : 1.0;
      const appliedDamage = damage * armorMult * shatterMult;
      const armored = armorMult < 0.99;

      z.hp -= appliedDamage;
      if (isHeadshot) {
        z.headHitFlashTimer = 0.11;
      } else {
        z.hitFlashTimer = 0.09;
      }

      if (z.hp <= 0) {
        z.hp = 0;
        z.state = 'dying';
        z.deathTimer = 0.22;
        const cfgCashBase = getBaselineZombieHp(1, state.difficulty, state.wave);
        const variantMult = getZombieVariantMultipliers(z.sizeVariant ?? 'normal');
        const cashBaseHp = Math.round(cfgCashBase * cfg.hpMultiplier * variantMult.hp);
        const cashEarned = Math.round(cashBaseHp * (cfg.cashMultiplier ?? 1));
        if (awardCash) {
          addCashWithMultiplier(state, cashEarned);
        }
        state.kills += 1;
        if (isHeadshot) state.headshots += 1;

        const rig = rigs.get(z.id);
        if (rig) {
          rig.headMesh.traverse((obj) => {
            obj.userData.zombieId = -1;
          });
          rig.bodyGroup.traverse((obj) => {
            obj.userData.zombieId = -1;
          });
          rig.iceBlock.userData.zombieId = -1;
        }
        return {
          killed: true,
          cashEarned,
          appliedDamage,
          armored,
          shattered,
          type: z.type,
        };
      }

      return {
        killed: false,
        cashEarned: 0,
        appliedDamage,
        armored,
        shattered,
        type: z.type,
      };
    },

    applyShock(
      state: GameState,
      zombieId: number,
      duration = AMMO_EFFECTS.shockStunDuration,
      ignoreCooldown = false,
    ): boolean {
      const z = state.zombies.find((item) => item.id === zombieId);
      if (!z || z.state === 'dying') return false;
      if (!ignoreCooldown && z.shockCooldown > 0) return false;
      z.shockTimer = Math.max(z.shockTimer, duration);
      z.shockCooldown = Math.max(z.shockCooldown, duration + AMMO_EFFECTS.shockCooldown);
      return true;
    },

    applyFreeze(
      state: GameState,
      zombieId: number,
      duration = AMMO_EFFECTS.freezeDuration,
    ) {
      const z = state.zombies.find((item) => item.id === zombieId);
      if (!z || z.state === 'dying') return;
      z.freezeTimer = Math.max(z.freezeTimer, duration);
    },

    applyToxic(
      state: GameState,
      zombieId: number,
      duration = AMMO_EFFECTS.toxicDuration,
    ) {
      const z = state.zombies.find((item) => item.id === zombieId);
      if (!z || z.state === 'dying') return;
      z.toxicTimer = Math.max(z.toxicTimer, duration);
    },

    update(
      dt: number,
      state: GameState,
      onCartAttacked: (damage: number, zombie: ZombieData) => void,
      onToxicKill?: (zombie: ZombieData) => void,
      onToxicTick?: (zombie: ZombieData, damage: number) => void,
      onRangedShot?: (zombie: ZombieData, muzzleWorldPos: THREE.Vector3) => void,
      onMedicHeal?: (
        zombie: ZombieData,
        healed: Array<{ zombie: ZombieData; amount: number }>,
      ) => void,
      onPlayerAttacked?: (damage: number, zombie: ZombieData) => void,
      onDeckSpikeHit?: (zombie: ZombieData) => void,
      onGravediggerDig?: (zombie: ZombieData, digCount: number) => void,
      onGravediggerSpawn?: (zombie: ZombieData) => void,
    ) {
      // Animate pooled flying hardhats
      animateFlyingHelmets(dt);

      let deckZombieCount = 0;
      for (let i = 0; i < state.zombies.length; i++) {
        if (state.zombies[i].onDeck && state.zombies[i].state !== 'dying') {
          deckZombieCount++;
        }
      }

      const fxClock = performance.now() * 0.025;
      for (let i = state.zombies.length - 1; i >= 0; i--) {
        const z = state.zombies[i];
        const rig = rigs.get(z.id);
        if (!rig) {
          // Guard against orphaned zombie state ever blocking wave completion
          state.zombies.splice(i, 1);
          continue;
        }
        if (!Number.isFinite(z.x) || !Number.isFinite(z.z)) {
          z.x = z.side === 'front' ? 0 : z.side === 'left' ? -14 : 14;
          z.z = z.side === 'front' ? -14 : 0;
          z.bypassObstacles = true;
          z.noProgressTimer = 0;
        }

        if (z.state !== 'dying') {
          if (z.shockTimer > 0) {
            z.shockTimer = Math.max(0, z.shockTimer - dt);
          }
          if (z.shockCooldown > 0) {
            z.shockCooldown = Math.max(0, z.shockCooldown - dt);
          }
          if (z.freezeTimer > 0) {
            z.freezeTimer = Math.max(0, z.freezeTimer - dt);
          }
          if (z.toxicTimer > 0) {
            z.toxicTimer = Math.max(0, z.toxicTimer - dt);
            z.toxicTickTimer -= dt;
            if (z.toxicTickTimer <= 0) {
              z.toxicTickTimer = AMMO_EFFECTS.toxicTickInterval;
              const toxDmg = AMMO_EFFECTS.toxicTickDamage;
              z.hp -= toxDmg;
              z.hitFlashTimer = 0.05;
              onToxicTick?.(z, toxDmg);
              if (z.hp <= 0) {
                z.hp = 0;
                z.state = 'dying';
                z.deathTimer = 0.22;
                const tCfg = ZOMBIE_TYPES[z.type];
                const tBase1p = getBaselineZombieHp(1, state.difficulty, state.wave);
                const tVarMult = getZombieVariantMultipliers(z.sizeVariant ?? 'normal');
                const tCashHp = Math.round(tBase1p * tCfg.hpMultiplier * tVarMult.hp);
                addCashWithMultiplier(
                  state,
                  Math.round(tCashHp * (tCfg.cashMultiplier ?? 1)),
                );
                state.kills += 1;
                rig.headMesh.traverse((obj) => {
                  obj.userData.zombieId = -1;
                });
                rig.bodyGroup.traverse((obj) => {
                  obj.userData.zombieId = -1;
                });
                rig.iceBlock.userData.zombieId = -1;
                onToxicKill?.(z);
              }
            }
          }
        }

        if (rig.muzzleFlash) {
          if (z.muzzleFlashTimer > 0) {
            z.muzzleFlashTimer -= dt;
            rig.muzzleFlash.visible =
              z.muzzleFlashTimer > 0 && z.state !== 'dying' && z.shockTimer <= 0;
          } else {
            rig.muzzleFlash.visible = false;
          }
        }

        const isGiant = z.type === 'giant' || z.sizeVariant === 'giant';
        const isFrozen = z.freezeTimer > 0 && z.state !== 'dying';
        const isShocked = z.shockTimer > 0 && z.state !== 'dying';
        const isToxic = z.toxicTimer > 0 && z.state !== 'dying';

        rig.iceBlock.visible = isFrozen;

        if (z.hitFlashTimer > 0) {
          z.hitFlashTimer -= dt;
          rig.shirtMat.color.setHex(0xffffff);
          rig.bodyMat.color.setHex(0xffd6d0);
        } else if (isShocked) {
          const pulse = Math.sin(fxClock * 2.2 + z.id * 3.1) > 0;
          rig.shirtMat.color.setHex(pulse ? 0xfef08a : 0xfacc15);
          rig.bodyMat.color.setHex(pulse ? 0xffffff : 0xfde047);
        } else if (isFrozen) {
          rig.shirtMat.color.setHex(0x0284c7);
          rig.bodyMat.color.setHex(0x7dd3fc);
        } else if (isToxic) {
          rig.shirtMat.color.setHex(0x7e22ce);
          rig.bodyMat.color.setHex(0xc084fc);
        } else {
          rig.shirtMat.color.setHex(rig.baseShirtColor);
          rig.bodyMat.color.setHex(rig.baseSkinColor);
        }

        if (z.headHitFlashTimer > 0) {
          z.headHitFlashTimer -= dt;
          rig.headMat.color.setHex(0xffffff);
        } else if (isShocked) {
          const pulse = Math.sin(fxClock * 2.2 + z.id * 3.1) > 0;
          rig.headMat.color.setHex(pulse ? 0xffffff : 0xfef08a);
        } else if (isFrozen) {
          rig.headMat.color.setHex(0xbae6fd);
        } else if (isToxic) {
          rig.headMat.color.setHex(0xd8b4fe);
        } else {
          rig.headMat.color.setHex(rig.baseSkinColor);
        }

        if (z.state === 'dying') {
          rig.iceBlock.visible = false;
          z.deathTimer -= dt;
          const progress = 1 - Math.max(0, z.deathTimer / 0.22);
          const popScale =
            progress < 0.35
              ? rig.scale * (1 + progress * 0.7)
              : rig.scale * Math.max(0.01, 1.24 * (1 - (progress - 0.35) / 0.65));
          rig.root.scale.set(popScale, popScale, popScale);
          rig.root.rotation.z += dt * 7;
          if (z.deathTimer <= 0) {
            state.zombies.splice(i, 1);
            removeRig(z.id);
          }
          continue;
        }

        // Shock stun: levitate slightly off the track, jitter rapidly, freeze AI
        if (isShocked) {
          const lift = 0.28 + Math.sin(fxClock * 0.9 + z.id) * 0.055;
          const jx = Math.sin(fxClock * 4.5 + z.id * 7.3) * 0.055;
          const jz = Math.cos(fxClock * 5.1 + z.id * 5.7) * 0.055;
          rig.root.position.set(z.x + jx, lift, z.z + jz);
          rig.root.rotation.z = Math.sin(fxClock * 3.8 + z.id) * 0.14;
          rig.leftLeg.rotation.x = 0.22;
          rig.rightLeg.rotation.x = -0.22;
          rig.leftArm.rotation.x = -Math.PI * 0.65;
          rig.rightArm.rotation.x = -Math.PI * 0.65;
          continue;
        }

        // Full ice lock for non-giant zombies
        if (isFrozen && !isGiant) {
          rig.root.position.set(z.x, 0, z.z);
          rig.root.rotation.z = 0;
          continue;
        }

        const speedMult = isFrozen ? AMMO_EFFECTS.giantFreezeSpeedMult : 1.0;

        // Medic zombie periodic green heal/buff wave (7m radius, +5HP, overheal capped at 2x spawnHp)
        let medicJumpOffset = 0;
        if (z.healTimer !== undefined) {
          z.healTimer -= dt;
          if (z.healTimer <= 0) {
            z.healTimer = 4.6;
            const healedAllies: Array<{ zombie: ZombieData; amount: number }> = [];
            for (let m = 0; m < state.zombies.length; m++) {
              const ally = state.zombies[m];
              if (ally.id === z.id || ally.state === 'dying') continue;
              const capHp = (ally.spawnHp ?? ally.maxHp) * 2;
              if (ally.hp >= capHp) continue;
              if (Math.hypot(ally.x - z.x, ally.z - z.z) <= 7.0) {
                const gained = Math.min(5, capHp - ally.hp);
                ally.hp += gained;
                healedAllies.push({ zombie: ally, amount: gained });
              }
            }
            if (healedAllies.length > 0) {
              z.healFlashTimer = 0.85;
              z.healJumpTimer = 0.65;
              onMedicHeal?.(z, healedAllies);
            }
          }
          if ((z.healJumpTimer ?? 0) > 0) {
            z.healJumpTimer = Math.max(0, (z.healJumpTimer ?? 0) - dt);
            const jp = 1 - (z.healJumpTimer ?? 0) / 0.65;
            medicJumpOffset = Math.sin(jp * Math.PI) * 0.72;
          }
          if (rig.healRing) {
            if ((z.healFlashTimer ?? 0) > 0) {
              z.healFlashTimer = Math.max(0, (z.healFlashTimer ?? 0) - dt);
              const p = 1 - (z.healFlashTimer ?? 0) / 0.85;
              rig.healRing.visible = true;
              rig.healRing.position.y = 0.1 - medicJumpOffset;
              // RingGeometry outer radius is 0.72 -> scale 9.7 reaches ~7.0m!
              rig.healRing.scale.setScalar(1 + p * 8.7);
            } else {
              rig.healRing.visible = false;
            }
          }
        }

        // On-deck climbing zombies (Abandoned Station) walk toward player with 0.78m VR comfort gap
        if (z.onDeck) {
          const px = state.playerPos.x;
          const pz = state.playerPos.z;
          const dx = px - z.x;
          const dz = pz - z.z;
          const dist = Math.hypot(dx, dz);
          const clampDist = 0.78;
          rig.root.rotation.y = Math.atan2(dx, dz);
          z.y = THREE.MathUtils.damp(z.y, 0.86, 10, dt);
          if (dist > clampDist) {
            const step = Math.min(dist - clampDist, z.speed * speedMult * 0.65 * dt);
            z.x += (dx / dist) * step;
            z.z += (dz / dist) * step;
            z.walkPhase += dt * z.speed * 4.0;
            rig.leftLeg.rotation.x = Math.sin(z.walkPhase) * 0.35;
            rig.rightLeg.rotation.x = -Math.sin(z.walkPhase) * 0.35;
          } else {
            z.attackTimer -= dt;
            if (z.attackTimer <= 0) {
              z.attackTimer = z.attackCooldown;
              z.lungeTimer = 0.24;
              onPlayerAttacked?.(z.damage, z);
            }
          }
          const armSwing = z.lungeTimer > 0 ? Math.sin(((z.lungeTimer -= dt) / 0.24) * Math.PI) * 0.5 : 0;
          rig.root.position.set(z.x, z.y, z.z);
          rig.leftArm.rotation.x = -Math.PI * 0.44 - armSwing;
          rig.rightArm.rotation.x = -Math.PI * 0.44 - armSwing;
          continue;
        }

        if (z.state === 'walking') {
          const dx = z.targetX - z.x;
          const dz = z.targetZ - z.z;
          const dist = Math.hypot(dx, dz);

          // Gravedigger stops at 10–25m away, digs 3 times, and raises a zombie beside them
          if (z.digTargetDist !== undefined && !z.hasDug) {
            const cartDist = Math.hypot(z.x, z.z);
            if (cartDist <= z.digTargetDist) {
              rig.root.rotation.y = Math.atan2(dx, dz);
              z.digTimer = (z.digTimer ?? 0) + dt;
              const digCycle = z.digTimer / 0.88;
              const swing = Math.sin(digCycle * Math.PI);
              z.y = THREE.MathUtils.damp(z.y, 0, 10, dt);
              rig.root.position.set(z.x, z.y + medicJumpOffset, z.z);
              rig.root.rotation.z = 0;
              rig.bodyGroup.rotation.x = swing * 0.28;
              rig.leftLeg.rotation.x = 0.14;
              rig.rightLeg.rotation.x = -0.14;
              rig.leftArm.rotation.x = -Math.PI * 0.3 + swing * 0.45;
              rig.rightArm.rotation.x = -Math.PI * 0.2 + swing * 0.65;
              if (z.digTimer >= 0.88) {
                z.digTimer = 0;
                z.digCount = (z.digCount ?? 0) + 1;
                onGravediggerDig?.(z, z.digCount);
                if (z.digCount >= 3) {
                  z.hasDug = true;
                  rig.bodyGroup.rotation.x = 0;
                  onGravediggerSpawn?.(z);
                }
              }
              continue;
            }
          }
          if (rig.bodyGroup.rotation.x !== 0) {
            rig.bodyGroup.rotation.x = 0;
          }

          const effectiveSpeed = z.speed * speedMult;
          const step = effectiveSpeed * dt;
          z.walkPhase += dt * effectiveSpeed * 4.4;

          if (z.stopDist > 0 && dist <= z.stopDist) {
            z.state = 'attacking';
            z.attackTimer = 0.55;
            rig.root.rotation.y = Math.atan2(dx, dz);
          } else if (dist <= step + 0.05) {
            z.x = z.targetX;
            z.z = z.targetZ;
            if (z.canClimbDeck && z.side !== 'front' && deckZombieCount < 3) {
              z.onDeck = true;
              deckZombieCount++;
              // Take 1-2 spike hits while climbing over rail spikes, never again after
              if ((z.deckSpikeHits ?? 0) < 2) {
                z.deckSpikeHits = (z.deckSpikeHits ?? 0) + 1;
                onDeckSpikeHit?.(z);
              }
              z.attackTimer = 0.65;
              continue;
            }
            z.state = 'attacking';
            z.attackTimer = 0.25;
            rig.root.rotation.y =
              z.side === 'front' ? 0 : z.side === 'left' ? Math.PI / 2 : -Math.PI / 2;
          } else {
            let moveX = dx / dist;
            let moveZ = dz / dist;

            // Track genuine forward progress toward target so concave pockets can never stall a zombie
            if (z.bestDist === undefined || dist < z.bestDist - 0.25) {
              z.bestDist = dist;
              z.noProgressTimer = 0;
              z.avoidFlipped = false;
            } else {
              z.noProgressTimer = (z.noProgressTimer ?? 0) + dt;
              if (z.noProgressTimer > 2.5 && !z.avoidFlipped) {
                z.avoidSign = (z.avoidSign ?? (z.id % 2 === 0 ? 1 : -1)) > 0 ? -1 : 1;
                z.avoidFlipped = true;
              }
              if (z.noProgressTimer > 5.5) {
                z.bypassObstacles = true;
              }
            }

            // Lightweight circle repulsion + tangent steering around trees, shrubs & car wrecks
            const obstacles = state.obstacles;
            if (obstacles.length > 0 && !z.bypassObstacles) {
              const zRad = 0.42 * rig.scale;
              let steerX = moveX;
              let steerZ = moveZ;
              let blocked = false;

              for (let k = 0; k < obstacles.length; k++) {
                const o = obstacles[k];
                const ox = z.x - o.x;
                const oz = z.z - o.z;
                const minSep = o.radius + zRad;
                const lookAhead = minSep + 1.1;
                const dSq = ox * ox + oz * oz;
                if (dSq >= lookAhead * lookAhead) continue;
                // Ignore obstacles behind the zombie relative to the cart
                const od = Math.sqrt(dSq);
                const nx = od > 0.001 ? ox / od : 1;
                const nz = od > 0.001 ? oz / od : 0;
                const intoDot = -(moveX * nx + moveZ * nz);
                if (intoDot <= 0.06 && od >= minSep + 0.16) continue;

                blocked = true;
                const t1x = -nz;
                const t1z = nx;
                const t2x = nz;
                const t2z = -nx;
                // Pick and lock tangent side on first contact to prevent dead-center jitter
                if (z.avoidSign === undefined) {
                  const dot1 = t1x * moveX + t1z * moveZ;
                  const dot2 = t2x * moveX + t2z * moveZ;
                  z.avoidSign = dot1 >= dot2 ? 1 : -1;
                }
                const useT1 = z.avoidSign > 0;
                const tx = useT1 ? t1x : t2x;
                const tz = useT1 ? t1z : t2z;

                const closeness = Math.max(
                  0,
                  Math.min(1, 1 - (od - minSep) / Math.max(0.01, lookAhead - minSep)),
                );
                const w = Math.max(0.45, closeness) * 1.55;
                steerX += tx * w + nx * closeness * 0.9;
                steerZ += tz * w + nz * closeness * 0.9;
              }

              const steerLen = Math.hypot(steerX, steerZ);
              if (steerLen > 0.001) {
                moveX = steerX / steerLen;
                moveZ = steerZ / steerLen;
              }

              z.x += moveX * step;
              z.z += moveZ * step;

              // Hard depenetration while steering normally so zombies never clip through solid props
              for (let k = 0; k < obstacles.length; k++) {
                const o = obstacles[k];
                const ox = z.x - o.x;
                const oz = z.z - o.z;
                const minSep = o.radius + zRad;
                const dSq = ox * ox + oz * oz;
                if (dSq < minSep * minSep) {
                  const od = Math.sqrt(dSq);
                  const nx = od > 0.001 ? ox / od : 1;
                  const nz = od > 0.001 ? oz / od : 0;
                  z.x = o.x + nx * minSep;
                  z.z = o.z + nz * minSep;
                }
              }

              if (!blocked && (z.stuckTimer ?? 0) > 0) {
                z.stuckTimer = Math.max(0, (z.stuckTimer ?? 0) - dt);
              }
            } else {
              z.x += moveX * step;
              z.z += moveZ * step;
            }
            rig.root.rotation.y = Math.atan2(moveX, moveZ);
            z.yaw = rig.root.rotation.y;
          }

          // Climb onto the Abandoned Station platform (x ∈ [1.27, 5.68], z ∈ [-6.25, 6.25], top y = 0.92)
          // before walking the last meters toward the cart railing so zombies never clip through the concrete.
          const onPlatformSpan =
            z.canClimbDeck &&
            z.side !== 'front' &&
            Math.abs(z.x) <= 5.95 &&
            Math.abs(z.z) <= 6.25;
          const targetGroundY = onPlatformSpan ? 0.92 : 0;
          z.y = THREE.MathUtils.damp(z.y, targetGroundY, 10, dt);

          const bob = Math.abs(Math.sin(z.walkPhase));
          const sway = Math.sin(z.walkPhase);
          rig.root.position.set(z.x, z.y + medicJumpOffset + bob * 0.07, z.z);
          rig.root.rotation.z = sway * 0.09;
          rig.leftLeg.rotation.x = sway * 0.48;
          rig.rightLeg.rotation.x = -sway * 0.48;
          if (medicJumpOffset > 0.02) {
            rig.leftArm.rotation.x = -Math.PI * 0.88;
            rig.rightArm.rotation.x = -Math.PI * 0.88;
          } else {
            rig.leftArm.rotation.x = -Math.PI * 0.44 + sway * 0.14;
            rig.rightArm.rotation.x = -Math.PI * 0.44 - sway * 0.14;
          }
        } else if (z.state === 'attacking') {
          if (z.stopDist > 0) {
            // Ranged Police / Soldier firing toward the cart and players
            const dx = z.targetX - z.x;
            const dz = z.targetZ - z.z;
            rig.root.rotation.y = Math.atan2(dx, dz);
            z.yaw = rig.root.rotation.y;
            const cfg = ZOMBIE_TYPES[z.type];

            const fireOne = () => {
              z.muzzleFlashTimer = 0.06;
              if (rig.muzzleFlash) {
                rig.muzzleFlash.visible = true;
                rig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
              }
              if (rig.muzzlePoint) {
                rig.root.updateMatrixWorld(true);
                rig.muzzlePoint.getWorldPosition(_muzzlePos);
              } else {
                _muzzlePos.set(z.x, 1.2, z.z);
              }
              onRangedShot?.(z, _muzzlePos);
            };

            if (z.burstRemaining > 0) {
              z.burstTimer -= dt;
              if (z.burstTimer <= 0) {
                z.burstRemaining -= 1;
                z.burstTimer = cfg.burstInterval ?? 0.12;
                fireOne();
              }
            } else {
              z.attackTimer -= dt;
              if (z.attackTimer <= 0) {
                z.attackTimer = z.attackCooldown;
                const count = cfg.burstCount ?? 1;
                fireOne();
                if (count > 1) {
                  z.burstRemaining = count - 1;
                  z.burstTimer = cfg.burstInterval ?? 0.12;
                }
              }
            }

            rig.root.position.set(z.x, z.y, z.z);
            rig.root.rotation.z = 0;
            rig.leftLeg.rotation.x = 0;
            rig.rightLeg.rotation.x = 0;
            rig.leftArm.rotation.x = -Math.PI * 0.44;
            rig.rightArm.rotation.x = -Math.PI * 0.48;
          } else {
            rig.root.rotation.y =
              z.side === 'front' ? 0 : z.side === 'left' ? Math.PI / 2 : -Math.PI / 2;
            z.yaw = rig.root.rotation.y;
            z.attackTimer -= dt;
            if (z.attackTimer <= 0) {
              z.attackTimer = z.attackCooldown;
              z.lungeTimer = 0.24;
              onCartAttacked(z.damage, z);
            }

            let lungeOffset = 0;
            let armSwing = 0;
            if (z.lungeTimer > 0) {
              z.lungeTimer -= dt;
              const p = Math.sin((z.lungeTimer / 0.24) * Math.PI);
              lungeOffset = p * 0.22;
              armSwing = p * 0.55;
            }

            const dirX = z.side === 'front' ? 0 : z.side === 'left' ? 1 : -1;
            const dirZ = z.side === 'front' ? 1 : 0;
            rig.root.position.set(
              z.x + dirX * lungeOffset,
              z.y + medicJumpOffset,
              z.z + dirZ * lungeOffset,
            );
            rig.root.rotation.z = 0;
            rig.leftLeg.rotation.x = 0;
            rig.rightLeg.rotation.x = 0;
            if (medicJumpOffset > 0.02) {
              rig.leftArm.rotation.x = -Math.PI * 0.88;
              rig.rightArm.rotation.x = -Math.PI * 0.88;
            } else {
              rig.leftArm.rotation.x = -Math.PI * 0.44 - armSwing;
              rig.rightArm.rotation.x = -Math.PI * 0.44 - armSwing;
            }
          }
        }
      }
    },

    setThermalMode(enabled: boolean) {
      if (enabled === thermalActive) return;
      thermalActive = enabled;
      if (enabled) {
        thermalSavedMats.length = 0;
        rigs.forEach((rig) => {
          rig.root.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            if (obj === rig.iceBlock || obj === rig.muzzleFlash) return;
            thermalSavedMats.push({ mesh: obj, mat: obj.material });
            // Police/soldier vest & helmet slightly softer white so silhouettes retain crisp detail
            if (
              obj.material === policeVestMat ||
              obj.material === soldierVestMat ||
              obj.material === soldierHelmetMat ||
              obj.material === enemyGunMat
            ) {
              obj.material = thermalGearMat;
            } else {
              obj.material = thermalHotMat;
            }
          });
        });
      } else {
        for (let i = 0; i < thermalSavedMats.length; i++) {
          const entry = thermalSavedMats[i];
          entry.mesh.material = entry.mat;
        }
        thermalSavedMats.length = 0;
      }
    },

    syncFromRemote(
      state: GameState,
      remoteZombies: NetZombieSnap[],
      dt: number,
    ) {
      // Animate pooled flying hardhats on clients so popped helmets never freeze mid-air
      animateFlyingHelmets(dt);

      const activeIds = new Set<number>();
      let addedOrRemoved = false;
      const fxClock = performance.now() * 0.025;
      const alpha = 1 - Math.exp(-14 * dt);

      const byId = new Map<number, ZombieData>();
      for (let i = 0; i < state.zombies.length; i++) {
        byId.set(state.zombies[i].id, state.zombies[i]);
      }

      for (let i = 0; i < remoteZombies.length; i++) {
        const rz = remoteZombies[i];
        activeIds.add(rz.id);
        let z = byId.get(rz.id);
        if (!z) {
          const cfg = ZOMBIE_TYPES[rz.t];
          z = {
            id: rz.id,
            type: rz.t,
            sizeVariant: rz.sv,
            x: rz.x,
            y: rz.y,
            z: rz.z,
            targetX: rz.tx,
            targetZ: rz.tz,
            side: rz.sd,
            hp: rz.hp,
            maxHp: rz.mhp,
            spawnHp: rz.mhp,
            speed: cfg.speed,
            damage: cfg.damage,
            attackCooldown: cfg.attackCooldown,
            attackTimer: 0.5,
            state: rz.st,
            walkPhase: Math.random() * Math.PI * 2,
            hitFlashTimer: rz.fl,
            headHitFlashTimer: rz.hfl,
            lungeTimer: 0,
            deathTimer: rz.st === 'dying' ? 0.22 : 0,
            shockTimer: rz.sh,
            shockCooldown: 0,
            freezeTimer: rz.fr,
            toxicTimer: rz.tx2,
            toxicTickTimer: 0,
            stopDist: 0,
            burstRemaining: 0,
            burstTimer: 0,
            muzzleFlashTimer: 0,
            helmetHp: rz.hm,
            hasShield: rz.hs === 1,
            healJumpTimer: rz.hj,
            healFlashTimer: rz.hf,
            onDeck: rz.od === 1,
            digCount: rz.dg,
            forcedSide: rz.sd,
            yaw: rz.ry ?? Math.atan2(rz.tx - rz.x, rz.tz - rz.z),
          };
          state.zombies.push(z);
          byId.set(rz.id, z);
          const createdRig = createRig(z);
          createdRig.root.rotation.y = z.yaw ?? 0;
          if (rz.hm === 0 && createdRig.hardhatMesh) {
            createdRig.hardhatMesh.visible = false;
          }
          rigs.set(rz.id, createdRig);
          addedOrRemoved = true;
        } else {
          // Smooth position interpolation to hide ~10 Hz host snapshot cadence
          const prevX = z.x;
          const prevZ = z.z;
          const distJump = Math.hypot(rz.x - z.x, rz.z - z.z);
          if (distJump > 3.5) {
            z.x = rz.x;
            z.y = rz.y;
            z.z = rz.z;
          } else {
            z.x += (rz.x - z.x) * alpha;
            z.y += (rz.y - z.y) * alpha;
            z.z += (rz.z - z.z) * alpha;
          }
          if (rz.ry !== undefined) {
            z.yaw = rz.ry;
          } else {
            const mvx = z.x - prevX;
            const mvz = z.z - prevZ;
            if (mvx * mvx + mvz * mvz > 0.0001) {
              z.yaw = Math.atan2(mvx, mvz);
            }
          }
          z.targetX = rz.tx;
          z.targetZ = rz.tz;
          z.side = rz.sd;
          z.hp = rz.hp;
          z.maxHp = rz.mhp;
          z.state = rz.st;
          z.shockTimer = rz.sh;
          z.freezeTimer = rz.fr;
          z.toxicTimer = rz.tx2;
          z.hitFlashTimer = Math.max(z.hitFlashTimer, rz.fl);
          z.headHitFlashTimer = Math.max(z.headHitFlashTimer, rz.hfl);
          z.healJumpTimer = rz.hj;
          z.healFlashTimer = rz.hf;
          z.onDeck = rz.od === 1;
          z.digCount = rz.dg;
          if (rz.hm === 0 && (z.helmetHp ?? 0) > 0) {
            z.helmetHp = 0;
            const r = rigs.get(z.id);
            if (r?.hardhatMesh) {
              r.hardhatMesh.visible = false;
              spawnFlyingHelmet(z.x, 1.78 * (r.scale || 1), z.z);
            }
          }
        }

        const rig = rigs.get(z.id);
        if (!rig) continue;

        if (z.hitFlashTimer > 0) z.hitFlashTimer = Math.max(0, z.hitFlashTimer - dt);
        if (z.headHitFlashTimer > 0) z.headHitFlashTimer = Math.max(0, z.headHitFlashTimer - dt);

        const isFrozen = z.freezeTimer > 0 && z.state !== 'dying';
        const isShocked = z.shockTimer > 0 && z.state !== 'dying';
        const isToxic = z.toxicTimer > 0 && z.state !== 'dying';
        rig.iceBlock.visible = isFrozen;

        if (z.hitFlashTimer > 0) {
          rig.shirtMat.color.setHex(0xffffff);
          rig.bodyMat.color.setHex(0xffd6d0);
        } else if (isShocked) {
          const pulse = Math.sin(fxClock * 2.2 + z.id * 3.1) > 0;
          rig.shirtMat.color.setHex(pulse ? 0xfef08a : 0xfacc15);
          rig.bodyMat.color.setHex(pulse ? 0xffffff : 0xfde047);
        } else if (isFrozen) {
          rig.shirtMat.color.setHex(0x0284c7);
          rig.bodyMat.color.setHex(0x7dd3fc);
        } else if (isToxic) {
          rig.shirtMat.color.setHex(0x7e22ce);
          rig.bodyMat.color.setHex(0xc084fc);
        } else {
          rig.shirtMat.color.setHex(rig.baseShirtColor);
          rig.bodyMat.color.setHex(rig.baseSkinColor);
        }

        if (z.headHitFlashTimer > 0) {
          rig.headMat.color.setHex(0xffffff);
        } else if (isShocked) {
          const pulse = Math.sin(fxClock * 2.2 + z.id * 3.1) > 0;
          rig.headMat.color.setHex(pulse ? 0xffffff : 0xfef08a);
        } else if (isFrozen) {
          rig.headMat.color.setHex(0xbae6fd);
        } else if (isToxic) {
          rig.headMat.color.setHex(0xd8b4fe);
        } else {
          rig.headMat.color.setHex(rig.baseSkinColor);
        }

        if (z.state === 'dying') {
          rig.iceBlock.visible = false;
          rig.root.scale.setScalar(rig.scale * 0.7);
          rig.root.rotation.z += dt * 7;
          rig.headMesh.traverse((obj) => {
            obj.userData.zombieId = -1;
          });
          rig.bodyGroup.traverse((obj) => {
            obj.userData.zombieId = -1;
          });
          rig.iceBlock.userData.zombieId = -1;
        } else {
          const lift = isShocked ? 0.28 + Math.sin(fxClock * 0.9 + z.id) * 0.055 : 0;
          const jump =
            (z.healJumpTimer ?? 0) > 0
              ? Math.sin((1 - (z.healJumpTimer ?? 0) / 0.65) * Math.PI) * 0.72
              : 0;
          rig.root.position.set(z.x, z.y + lift + jump, z.z);
          const targetYaw = z.yaw ?? Math.atan2(z.targetX - z.x, z.targetZ - z.z);
          let deltaYaw = targetYaw - rig.root.rotation.y;
          while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
          while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
          rig.root.rotation.y += deltaYaw * Math.min(1, alpha * 1.15);
          rig.root.rotation.z = isShocked ? Math.sin(fxClock * 3.8 + z.id) * 0.14 : 0;
          if (z.state === 'walking' && !isFrozen && !isShocked) {
            z.walkPhase += dt * 5.2;
            const swing = Math.sin(z.walkPhase) * 0.45;
            rig.leftLeg.rotation.x = swing;
            rig.rightLeg.rotation.x = -swing;
          } else {
            rig.leftLeg.rotation.x = 0;
            rig.rightLeg.rotation.x = 0;
          }
          if (rig.healRing) {
            if ((z.healFlashTimer ?? 0) > 0) {
              const p = 1 - Math.min(1, (z.healFlashTimer ?? 0) / 0.85);
              rig.healRing.visible = true;
              rig.healRing.position.y = 0.1 - jump;
              rig.healRing.scale.setScalar(1 + p * 8.7);
            } else {
              rig.healRing.visible = false;
            }
          }
        }
      }

      for (let i = state.zombies.length - 1; i >= 0; i--) {
        const z = state.zombies[i];
        if (!activeIds.has(z.id)) {
          state.zombies.splice(i, 1);
          const rig = rigs.get(z.id);
          if (rig) {
            scene.remove(rig.root);
            rig.bodyMat.dispose();
            rig.shirtMat.dispose();
            rig.pantsMat.dispose();
            rig.headMat.dispose();
            rigs.delete(z.id);
          }
          addedOrRemoved = true;
        }
      }

      if (addedOrRemoved) {
        rebuildHitTargets();
      }
    },

    forceRemove(state: GameState, zombieId: number) {
      const idx = state.zombies.findIndex((item) => item.id === zombieId);
      if (idx >= 0) {
        state.zombies.splice(idx, 1);
      }
      removeRig(zombieId);
    },

    clearAll(state: GameState) {
      state.zombies.length = 0;
      const ids = Array.from(rigs.keys());
      for (const id of ids) {
        removeRig(id);
      }
    },

    dispose() {
      const ids = Array.from(rigs.keys());
      for (const id of ids) {
        removeRig(id);
      }
      SHARED_GEO.torso.dispose();
      SHARED_GEO.head.dispose();
      SHARED_GEO.eyeStrip.dispose();
      SHARED_GEO.arm.dispose();
      SHARED_GEO.leg.dispose();
      SHARED_GEO.iceBlock.dispose();
      SHARED_GEO.vest.dispose();
      SHARED_GEO.helmet.dispose();
      SHARED_GEO.helmetRim.dispose();
      SHARED_GEO.capCrown.dispose();
      SHARED_GEO.capBrim.dispose();
      SHARED_GEO.capBadge.dispose();
      SHARED_GEO.pistol.dispose();
      SHARED_GEO.rifle.dispose();
      SHARED_GEO.enemyFlash.dispose();
      SHARED_GEO.shield.dispose();
      SHARED_GEO.shieldVisor.dispose();
      SHARED_GEO.crossV.dispose();
      SHARED_GEO.crossH.dispose();
      SHARED_GEO.healRing.dispose();
      SHARED_GEO.hazTank.dispose();
      SHARED_GEO.axeHandle.dispose();
      SHARED_GEO.axeBlade.dispose();
      SHARED_GEO.axePick.dispose();
      SHARED_GEO.fireBrim.dispose();
      SHARED_GEO.fireShield.dispose();
      SHARED_GEO.scbaTank.dispose();
      SHARED_GEO.graveBrim.dispose();
      SHARED_GEO.graveCrown.dispose();
      SHARED_GEO.graveLantern.dispose();
      SHARED_GEO.shovelHandle.dispose();
      SHARED_GEO.shovelBlade.dispose();
      SHARED_GEO.suitShirt.dispose();
      SHARED_GEO.suitTie.dispose();
      SHARED_GEO.briefcase.dispose();
      SHARED_GEO.briefcaseHandle.dispose();
      SHARED_GEO.headband.dispose();
      for (const h of flyingHelmets) scene.remove(h.mesh);
      eyeMat.dispose();
      iceMat.dispose();
      thermalHotMat.dispose();
      thermalGearMat.dispose();
      policeVestMat.dispose();
      policeCapMat.dispose();
      goldBadgeMat.dispose();
      soldierVestMat.dispose();
      soldierHelmetMat.dispose();
      enemyGunMat.dispose();
      enemyFlashMat.dispose();
      shieldMat.dispose();
      shieldVisorMat.dispose();
      hardhatMat.dispose();
      redCrossMat.dispose();
      hazTankMat.dispose();
      hazVisorMat.dispose();
      fireStripeMat.dispose();
      fireHelmetMat.dispose();
      fireAxeWoodMat.dispose();
      fireAxeSteelMat.dispose();
      scbaMat.dispose();
      graveHatMat.dispose();
      graveLanternMat.dispose();
      shovelBladeMat.dispose();
      suitShirtMat.dispose();
      suitTieMat.dispose();
      briefcaseMat.dispose();
      gymBandMat.dispose();
      healRingMat.dispose();
    },
  };
}
