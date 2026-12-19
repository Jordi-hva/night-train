import * as THREE from 'three';
import {
  CART_CONFIG,
  ZOMBIE_TYPES,
  ZombieTypeId,
  applyDirectionalFog,
  getWaveHpScale,
  getWaveSpeedScale,
} from './config';
import { GameState, ZombieData, ZombieSide } from './state';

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
  flameGroup: THREE.Group;
  flameTongues: THREE.Mesh[];
  baseSkinColor: number;
  baseShirtColor: number;
  basePantsColor: number;
  scale: number;
}

export interface ZombieManager {
  hitTargets: THREE.Object3D[];
  spawnZombie: (state: GameState, typeId: ZombieTypeId) => void;
  damageZombie: (
    state: GameState,
    zombieId: number,
    damage: number,
    isHeadshot: boolean,
  ) => { killed: boolean; cashEarned: number; type?: ZombieTypeId };
  applyBurn: (state: GameState, zombieId: number, duration?: number) => void;
  applySlow: (state: GameState, zombieId: number, duration?: number) => void;
  update: (
    dt: number,
    state: GameState,
    onCartAttacked: (damage: number, zombie: ZombieData) => void,
    onBurnKill?: (zombie: ZombieData) => void,
    onBurnTick?: (zombie: ZombieData, damage: number) => void,
  ) => void;
  clearAll: (state: GameState) => void;
  dispose: () => void;
}

const SHARED_GEO = {
  torso: new THREE.BoxGeometry(0.56, 0.72, 0.34),
  head: new THREE.BoxGeometry(0.46, 0.46, 0.46),
  eyeStrip: new THREE.BoxGeometry(0.1, 0.06, 0.04),
  arm: new THREE.BoxGeometry(0.18, 0.6, 0.18),
  leg: new THREE.BoxGeometry(0.22, 0.62, 0.24),
  flameOuter: new THREE.ConeGeometry(0.18, 0.62, 4),
  flameInner: new THREE.ConeGeometry(0.11, 0.42, 4),
};

export function createZombieManager(scene: THREE.Scene): ZombieManager {
  const rigs = new Map<number, ZombieRig>();
  const hitTargets: THREE.Object3D[] = [];
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff5a36 });
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff4512,
    transparent: true,
    opacity: 0.88,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: 0xffd026,
    transparent: true,
    opacity: 0.94,
  });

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

  const createRig = (data: ZombieData): ZombieRig => {
    const cfg = ZOMBIE_TYPES[data.type];
    const root = new THREE.Group();
    root.position.set(data.x, data.y, data.z);
    root.rotation.y = Math.atan2(data.targetX - data.x, data.targetZ - data.z);
    root.scale.setScalar(cfg.scale);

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

    // Lightweight stylized low-poly flame tongues (shared geo/mats, zero dynamic lights)
    const flameGroup = new THREE.Group();
    flameGroup.visible = false;
    const f1 = new THREE.Mesh(SHARED_GEO.flameOuter, flameOuterMat);
    f1.position.set(-0.18, 1.38, 0.04);
    const f2 = new THREE.Mesh(SHARED_GEO.flameOuter, flameOuterMat);
    f2.position.set(0.18, 1.34, -0.04);
    const f3 = new THREE.Mesh(SHARED_GEO.flameInner, flameInnerMat);
    f3.position.set(0, 1.92, 0.02);
    const f4 = new THREE.Mesh(SHARED_GEO.flameInner, flameInnerMat);
    f4.position.set(0.02, 1.24, 0.2);
    flameGroup.add(f1, f2, f3, f4);
    const flameTongues = [f1, f2, f3, f4];
    root.add(flameGroup);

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
      flameGroup,
      flameTongues,
      baseSkinColor: cfg.skinColor,
      baseShirtColor: cfg.shirtColor,
      basePantsColor: cfg.pantsColor,
      scale: cfg.scale,
    };
  };

  return {
    hitTargets,
    spawnZombie(state: GameState, typeId: ZombieTypeId) {
      const cfg = ZOMBIE_TYPES[typeId];
      const side: ZombieSide = Math.random() < 0.5 ? 'left' : 'right';

      // Spawn deep behind the fog across varied approach angles (±42 deg off side axis)
      const angle = (Math.random() - 0.5) * 1.46;
      const dist =
        CART_CONFIG.spawnDistMin +
        Math.random() * (CART_CONFIG.spawnDistMax - CART_CONFIG.spawnDistMin);

      const x = (side === 'left' ? -1 : 1) * Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      // Always converge onto a point along the left or right cart side walls
      const targetX =
        side === 'left' ? -CART_CONFIG.zombieStopX : CART_CONFIG.zombieStopX;
      const targetZ = (Math.random() - 0.5) * (CART_CONFIG.length - 0.75);

      const hp = Math.round(cfg.hp * getWaveHpScale(state.wave));
      const speed =
        cfg.speed * getWaveSpeedScale(state.wave) * (0.92 + Math.random() * 0.16);

      const data: ZombieData = {
        id: state.nextZombieId++,
        type: typeId,
        x,
        y: 0,
        z,
        targetX,
        targetZ,
        side,
        hp,
        maxHp: hp,
        speed,
        damage: cfg.damage,
        attackCooldown: cfg.attackCooldown,
        attackTimer: 0.45,
        state: 'walking',
        walkPhase: Math.random() * Math.PI * 2,
        hitFlashTimer: 0,
        headHitFlashTimer: 0,
        lungeTimer: 0,
        deathTimer: 0,
        burnTimer: 0,
        burnTickTimer: 0,
        slowTimer: 0,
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
    ) {
      const z = state.zombies.find((item) => item.id === zombieId);
      if (!z || z.state === 'dying') {
        return { killed: false, cashEarned: 0 };
      }

      z.hp -= damage;
      if (isHeadshot) {
        z.headHitFlashTimer = 0.11;
      } else {
        z.hitFlashTimer = 0.09;
      }

      if (z.hp <= 0) {
        z.hp = 0;
        z.state = 'dying';
        z.deathTimer = 0.22;
        const cfg = ZOMBIE_TYPES[z.type];
        const cashEarned = cfg.cashReward + (isHeadshot ? cfg.headshotBonus : 0);
        state.cash += cashEarned;
        state.kills += 1;
        if (isHeadshot) state.headshots += 1;

        const rig = rigs.get(z.id);
        if (rig) {
          rig.headMesh.userData.zombieId = -1;
          rig.bodyGroup.traverse((obj) => {
            obj.userData.zombieId = -1;
          });
        }
        return { killed: true, cashEarned, type: z.type };
      }

      return { killed: false, cashEarned: 0, type: z.type };
    },

    applyBurn(state: GameState, zombieId: number, duration = 3.0) {
      const z = state.zombies.find((item) => item.id === zombieId);
      if (!z || z.state === 'dying') return;
      z.burnTimer = Math.max(z.burnTimer, duration);
    },

    applySlow(state: GameState, zombieId: number, duration = 2.2) {
      const z = state.zombies.find((item) => item.id === zombieId);
      if (!z || z.state === 'dying') return;
      z.slowTimer = Math.max(z.slowTimer, duration);
    },

    update(
      dt: number,
      state: GameState,
      onCartAttacked: (damage: number, zombie: ZombieData) => void,
      onBurnKill?: (zombie: ZombieData) => void,
      onBurnTick?: (zombie: ZombieData, damage: number) => void,
    ) {
      const burnClock = performance.now() * 0.016;
      for (let i = state.zombies.length - 1; i >= 0; i--) {
        const z = state.zombies[i];
        const rig = rigs.get(z.id);
        if (!rig) continue;

        if (z.state !== 'dying') {
          if (z.slowTimer > 0) {
            z.slowTimer = Math.max(0, z.slowTimer - dt);
          }
          if (z.burnTimer > 0) {
            z.burnTimer = Math.max(0, z.burnTimer - dt);
            z.burnTickTimer -= dt;
            if (z.burnTickTimer <= 0) {
              z.burnTickTimer = 0.5;
              const burnDmg = 1.25;
              z.hp -= burnDmg;
              z.hitFlashTimer = 0.06;
              onBurnTick?.(z, burnDmg);
              if (z.hp <= 0) {
                z.hp = 0;
                z.state = 'dying';
                z.deathTimer = 0.22;
                const cfg = ZOMBIE_TYPES[z.type];
                state.cash += cfg.cashReward;
                state.kills += 1;
                rig.headMesh.userData.zombieId = -1;
                rig.bodyGroup.traverse((obj) => {
                  obj.userData.zombieId = -1;
                });
                onBurnKill?.(z);
              }
            }
          }
        }

        const isBurning = z.burnTimer > 0 && z.state !== 'dying';
        rig.flameGroup.visible = isBurning;
        if (isBurning) {
          for (let f = 0; f < rig.flameTongues.length; f++) {
            const tongue = rig.flameTongues[f];
            const phase = burnClock + z.id * 1.9 + f * 2.1;
            const sy = 0.78 + Math.abs(Math.sin(phase)) * 0.68;
            const sxz = 0.85 + Math.sin(phase * 1.3) * 0.18;
            tongue.scale.set(sxz, sy, sxz);
            tongue.rotation.y = Math.sin(phase * 0.7) * 0.45;
            tongue.rotation.z = Math.cos(phase * 1.1) * 0.16;
          }
        }

        if (z.hitFlashTimer > 0) {
          z.hitFlashTimer -= dt;
          rig.shirtMat.color.setHex(0xffffff);
          rig.bodyMat.color.setHex(0xffb4a2);
        } else if (z.burnTimer > 0) {
          rig.shirtMat.color.setHex(0xc2410c);
          rig.bodyMat.color.setHex(0xfb923c);
        } else if (z.slowTimer > 0) {
          rig.shirtMat.color.setHex(0x0284c7);
          rig.bodyMat.color.setHex(0x7dd3fc);
        } else {
          rig.shirtMat.color.setHex(rig.baseShirtColor);
          rig.bodyMat.color.setHex(rig.baseSkinColor);
        }

        if (z.headHitFlashTimer > 0) {
          z.headHitFlashTimer -= dt;
          rig.headMat.color.setHex(0xffe066);
        } else if (z.burnTimer > 0) {
          rig.headMat.color.setHex(0xfdba74);
        } else if (z.slowTimer > 0) {
          rig.headMat.color.setHex(0xbae6fd);
        } else {
          rig.headMat.color.setHex(rig.baseSkinColor);
        }

        if (z.state === 'dying') {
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

        if (z.state === 'walking') {
          const dx = z.targetX - z.x;
          const dz = z.targetZ - z.z;
          const dist = Math.hypot(dx, dz);
          const effectiveSpeed = z.slowTimer > 0 ? z.speed * 0.4 : z.speed;
          const step = effectiveSpeed * dt;
          z.walkPhase += dt * effectiveSpeed * 4.4;

          if (dist <= step + 0.05) {
            z.x = z.targetX;
            z.z = z.targetZ;
            z.state = 'attacking';
            z.attackTimer = 0.25;
            rig.root.rotation.y = z.side === 'left' ? Math.PI / 2 : -Math.PI / 2;
          } else {
            z.x += (dx / dist) * step;
            z.z += (dz / dist) * step;
            rig.root.rotation.y = Math.atan2(dx, dz);
          }

          const bob = Math.abs(Math.sin(z.walkPhase));
          const sway = Math.sin(z.walkPhase);
          rig.root.position.set(z.x, bob * 0.07, z.z);
          rig.root.rotation.z = sway * 0.09;
          rig.leftLeg.rotation.x = sway * 0.48;
          rig.rightLeg.rotation.x = -sway * 0.48;
          rig.leftArm.rotation.x = -Math.PI * 0.44 + sway * 0.14;
          rig.rightArm.rotation.x = -Math.PI * 0.44 - sway * 0.14;
        } else if (z.state === 'attacking') {
          rig.root.rotation.y = z.side === 'left' ? Math.PI / 2 : -Math.PI / 2;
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

          const dirX = z.side === 'left' ? 1 : -1;
          rig.root.position.set(z.x + dirX * lungeOffset, 0, z.z);
          rig.root.rotation.z = 0;
          rig.leftLeg.rotation.x = 0;
          rig.rightLeg.rotation.x = 0;
          rig.leftArm.rotation.x = -Math.PI * 0.44 - armSwing;
          rig.rightArm.rotation.x = -Math.PI * 0.44 - armSwing;
        }
      }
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
      SHARED_GEO.flameOuter.dispose();
      SHARED_GEO.flameInner.dispose();
      eyeMat.dispose();
      flameOuterMat.dispose();
      flameInnerMat.dispose();
    },
  };
}
