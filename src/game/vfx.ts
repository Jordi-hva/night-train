import * as THREE from 'three';
import {
  THROWABLE_PHYSICS,
  THROWABLES,
  ThrowableId,
} from './config';
import { ActiveThrowableState } from './state';

interface BoltSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface BlastSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  targetRadius: number;
  life: number;
  maxLife: number;
}

interface PuffSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ActiveMeshSlot {
  id: number;
  group: THREE.Group;
  body: THREE.Mesh;
  bodyMat: THREE.MeshLambertMaterial;
  band: THREE.Mesh;
  bandMat: THREE.MeshBasicMaterial;
  cloud: THREE.Mesh;
  cloudMat: THREE.MeshBasicMaterial;
  flareGlow: THREE.Mesh;
  flareGlowMat: THREE.MeshBasicMaterial;
  flareCore: THREE.Mesh;
}

export interface VfxSystem {
  spawnLightningBolt: (
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex?: number,
    thickness?: number,
    duration?: number,
  ) => void;
  spawnBlastBall: (
    pos: THREE.Vector3,
    radius: number,
    colorHex: number,
    duration?: number,
    opacity?: number,
  ) => void;
  spawnToxicPuffs: (
    pos: THREE.Vector3,
    count?: number,
    spread?: number,
  ) => void;
  spawnDirtPuffs: (
    pos: THREE.Vector3,
    count?: number,
    spread?: number,
  ) => void;
  updateThrowPreview: (
    origin: THREE.Vector3 | null,
    velocity: THREE.Vector3 | null,
    type: ThrowableId | null,
  ) => void;
  syncActiveThrowables: (list: ActiveThrowableState[]) => void;
  update: (dt: number) => void;
  clear: () => void;
  dispose: () => void;
}

const _mid = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _side = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _simPos = new THREE.Vector3();

export function computeThrowVelocity(
  direction: THREE.Vector3,
  outVelocity: THREE.Vector3,
): THREE.Vector3 {
  outVelocity.copy(direction).normalize();
  outVelocity.y += THROWABLE_PHYSICS.upwardBias;
  outVelocity.normalize().multiplyScalar(THROWABLE_PHYSICS.throwSpeed);
  return outVelocity;
}

export function createVfxSystem(scene: THREE.Scene): VfxSystem {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- 1. Pooled Chain Lightning Zigzag Segments (shared for Shock Ammo, Shock Grenade, future Tesla Cart) ---
  const boltGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const boltPool: BoltSlot[] = [];
  for (let i = 0; i < 42; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(boltGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    scene.add(mesh);
    boltPool.push({ mesh, mat, life: 0, maxLife: 0.28 });
  }
  let nextBoltIdx = 0;

  // --- 2. Pooled Expanding Low-Poly Blast Balls (Explosive Ammo, Frag, Shock, Freeze pulses) ---
  const blastGeo = track(new THREE.IcosahedronGeometry(1, 1));
  const blastPool: BlastSlot[] = [];
  for (let i = 0; i < 12; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0xff3b30,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(blastGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    scene.add(mesh);
    blastPool.push({ mesh, mat, targetRadius: 2.5, life: 0, maxLife: 0.34 });
  }
  let nextBlastIdx = 0;

  // --- 3. Pooled Rising Purple Diamond Puffs (Toxic Ammo & Toxic Grenade Clouds) ---
  const puffGeo = track(new THREE.OctahedronGeometry(0.16, 0));
  const puffPool: PuffSlot[] = [];
  for (let i = 0; i < 40; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(puffGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    scene.add(mesh);
    puffPool.push({
      mesh,
      mat,
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.9,
    });
  }
  let nextPuffIdx = 0;

  // --- 4. Deterministic Throw Arc Preview (dots + ground AoE preview ring) ---
  const previewDotGeo = track(new THREE.OctahedronGeometry(0.065, 0));
  const previewDotMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  const previewDots: THREE.Mesh[] = [];
  for (let i = 0; i < THROWABLE_PHYSICS.arcSamples; i++) {
    const m = new THREE.Mesh(previewDotGeo, previewDotMat);
    m.visible = false;
    m.frustumCulled = false;
    m.renderOrder = 12;
    scene.add(m);
    previewDots.push(m);
  }

  const previewRingGeo = track(new THREE.RingGeometry(0.92, 1.0, 28));
  const previewRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const previewRing = new THREE.Mesh(previewRingGeo, previewRingMat);
  previewRing.rotation.x = -Math.PI / 2;
  previewRing.visible = false;
  previewRing.renderOrder = 12;
  scene.add(previewRing);

  const previewDiscGeo = track(new THREE.CircleGeometry(0.92, 24));
  const previewDiscMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const previewDisc = new THREE.Mesh(previewDiscGeo, previewDiscMat);
  previewDisc.rotation.x = -Math.PI / 2;
  previewDisc.visible = false;
  previewDisc.renderOrder = 11;
  scene.add(previewDisc);

  // --- 5. Active Flying / Burning / Lingering Throwable Mesh Pool ---
  const bodyGeo = track(new THREE.CylinderGeometry(0.068, 0.068, 0.18, 8));
  const bandGeo = track(new THREE.CylinderGeometry(0.072, 0.072, 0.055, 8));
  const cloudGeo = track(new THREE.CylinderGeometry(1, 1.06, 1.9, 14, 1, true));
  const flareGlowGeo = track(new THREE.CircleGeometry(1, 20));
  const flareCoreGeo = track(new THREE.OctahedronGeometry(0.18, 0));
  const flareCoreMat = track(
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );

  const activeMeshes: ActiveMeshSlot[] = [];
  const createActiveSlot = (): ActiveMeshSlot => {
    const group = new THREE.Group();
    group.visible = false;

    const bodyMat = track(
      new THREE.MeshLambertMaterial({ color: 0x334155, flatShading: true }),
    );
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    group.add(body);

    const bandMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const band = new THREE.Mesh(bandGeo, bandMat);
    group.add(band);

    const cloudMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const cloud = new THREE.Mesh(cloudGeo, cloudMat);
    cloud.position.y = 0.95;
    cloud.visible = false;
    cloud.renderOrder = 4;
    group.add(cloud);

    const flareGlowMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const flareGlow = new THREE.Mesh(flareGlowGeo, flareGlowMat);
    flareGlow.rotation.x = -Math.PI / 2;
    flareGlow.position.y = 0.04;
    flareGlow.visible = false;
    flareGlow.renderOrder = 3;
    group.add(flareGlow);

    const flareCore = new THREE.Mesh(flareCoreGeo, flareCoreMat);
    flareCore.position.y = 0.16;
    flareCore.visible = false;
    group.add(flareCore);

    scene.add(group);
    return {
      id: -1,
      group,
      body,
      bodyMat,
      band,
      bandMat,
      cloud,
      cloudMat,
      flareGlow,
      flareGlowMat,
      flareCore,
    };
  };

  for (let i = 0; i < 10; i++) {
    activeMeshes.push(createActiveSlot());
  }

  return {
    spawnLightningBolt(
      start: THREE.Vector3,
      end: THREE.Vector3,
      colorHex = 0xfde047,
      thickness = 0.055,
      duration = 0.28,
    ) {
      const segments = 3;
      _side.subVectors(end, start);
      const totalLen = _side.length();
      if (totalLen < 0.05) return;
      _side.cross(_up);
      if (_side.lengthSq() < 0.0001) _side.set(1, 0, 0);
      _side.normalize();

      _a.copy(start);
      for (let i = 0; i < segments; i++) {
        const tNext = (i + 1) / segments;
        _b.lerpVectors(start, end, tNext);
        if (i < segments - 1) {
          const jitter = (Math.random() - 0.5) * Math.min(0.65, totalLen * 0.22);
          const jitterY = (Math.random() - 0.5) * Math.min(0.45, totalLen * 0.16);
          _b.addScaledVector(_side, jitter);
          _b.y += jitterY;
        }

        const slot = boltPool[nextBoltIdx];
        nextBoltIdx = (nextBoltIdx + 1) % boltPool.length;
        const len = _a.distanceTo(_b);
        _mid.addVectors(_a, _b).multiplyScalar(0.5);
        slot.mesh.position.copy(_mid);
        slot.mesh.lookAt(_b);
        slot.mesh.scale.set(thickness, thickness, Math.max(0.05, len));
        slot.mat.color.setHex(i === 1 ? 0xffffff : colorHex);
        slot.mat.opacity = 1;
        slot.life = duration;
        slot.maxLife = duration;
        slot.mesh.visible = true;

        _a.copy(_b);
      }
    },

    spawnBlastBall(
      pos: THREE.Vector3,
      radius: number,
      colorHex: number,
      duration = 0.34,
      opacity = 0.68,
    ) {
      const slot = blastPool[nextBlastIdx];
      nextBlastIdx = (nextBlastIdx + 1) % blastPool.length;
      slot.mesh.position.copy(pos);
      slot.mesh.scale.setScalar(Math.max(0.25, radius * 0.18));
      slot.targetRadius = radius;
      slot.mat.color.setHex(colorHex);
      slot.mat.opacity = opacity;
      slot.life = duration;
      slot.maxLife = duration;
      slot.mesh.visible = true;
    },

    spawnToxicPuffs(pos: THREE.Vector3, count = 4, spread = 0.5) {
      for (let i = 0; i < count; i++) {
        const slot = puffPool[nextPuffIdx];
        nextPuffIdx = (nextPuffIdx + 1) % puffPool.length;
        slot.mesh.position.set(
          pos.x + (Math.random() - 0.5) * spread * 2,
          pos.y + Math.random() * 0.35,
          pos.z + (Math.random() - 0.5) * spread * 2,
        );
        slot.mesh.scale.setScalar(0.6 + Math.random() * 0.7);
        slot.vel.set(
          (Math.random() - 0.5) * 0.55,
          0.95 + Math.random() * 0.85,
          (Math.random() - 0.5) * 0.55,
        );
        slot.mat.color.setHex(i % 2 === 0 ? 0xa855f7 : 0xd8b4fe);
        slot.mat.opacity = 0.88;
        slot.life = 0.68 + Math.random() * 0.38;
        slot.maxLife = slot.life;
        slot.mesh.visible = true;
      }
    },

    spawnDirtPuffs(pos: THREE.Vector3, count = 6, spread = 0.45) {
      for (let i = 0; i < count; i++) {
        const slot = puffPool[nextPuffIdx];
        nextPuffIdx = (nextPuffIdx + 1) % puffPool.length;
        slot.mesh.position.set(
          pos.x + (Math.random() - 0.5) * spread * 2,
          pos.y + 0.08 + Math.random() * 0.16,
          pos.z + (Math.random() - 0.5) * spread * 2,
        );
        slot.mesh.scale.setScalar(0.55 + Math.random() * 0.65);
        slot.vel.set(
          (Math.random() - 0.5) * 2.2,
          1.65 + Math.random() * 1.45,
          (Math.random() - 0.5) * 2.2,
        );
        slot.mat.color.setHex(i % 2 === 0 ? 0x5c4033 : 0x3f2e21);
        slot.mat.opacity = 0.92;
        slot.life = 0.5 + Math.random() * 0.3;
        slot.maxLife = slot.life;
        slot.mesh.visible = true;
      }
    },

    updateThrowPreview(
      origin: THREE.Vector3 | null,
      velocity: THREE.Vector3 | null,
      type: ThrowableId | null,
    ) {
      if (!origin || !velocity || !type) {
        for (let i = 0; i < previewDots.length; i++) {
          previewDots[i].visible = false;
        }
        previewRing.visible = false;
        previewDisc.visible = false;
        return;
      }

      const cfg = THROWABLES[type];
      previewDotMat.color.setHex(cfg.color);
      previewRingMat.color.setHex(cfg.color);
      previewDiscMat.color.setHex(cfg.color);

      // Compute landing time on ground plane y = 0.05
      const g = THROWABLE_PHYSICS.gravity;
      const a = 0.5 * g;
      const b = -velocity.y;
      const c = -(origin.y - 0.05);
      const disc = b * b - 4 * a * c;
      let tLand = 1.4;
      if (disc >= 0) {
        tLand = Math.max(0.15, Math.min(THROWABLE_PHYSICS.maxSimTime, (-b + Math.sqrt(disc)) / (2 * a)));
      }

      const n = previewDots.length;
      for (let i = 0; i < n; i++) {
        const frac = (i + 1) / n;
        const t = frac * tLand;
        _simPos.set(
          origin.x + velocity.x * t,
          Math.max(0.06, origin.y + velocity.y * t - 0.5 * g * t * t),
          origin.z + velocity.z * t,
        );
        previewDots[i].position.copy(_simPos);
        previewDots[i].scale.setScalar(0.85 + frac * 0.45);
        previewDots[i].visible = true;
      }

      const lx = origin.x + velocity.x * tLand;
      const lz = origin.z + velocity.z * tLand;
      const ringRadius = type === 'flare' ? cfg.radius * 0.45 : cfg.radius;
      previewRing.position.set(lx, 0.09, lz);
      previewRing.scale.setScalar(ringRadius);
      previewRing.visible = true;

      previewDisc.position.set(lx, 0.07, lz);
      previewDisc.scale.setScalar(ringRadius);
      previewDisc.visible = true;
    },

    syncActiveThrowables(list: ActiveThrowableState[]) {
      const clock = performance.now() * 0.008;
      for (let i = 0; i < activeMeshes.length; i++) {
        const slot = activeMeshes[i];
        const data = list[i];
        if (!data) {
          slot.group.visible = false;
          slot.id = -1;
          continue;
        }
        const cfg = THROWABLES[data.type];
        slot.id = data.id;
        slot.group.visible = true;
        slot.group.position.set(data.x, data.y, data.z);
        slot.bodyMat.color.setHex(cfg.crateColor);
        slot.bandMat.color.setHex(cfg.color);

        if (data.stage === 'flying') {
          slot.body.visible = true;
          slot.band.visible = true;
          slot.body.rotation.x += 0.24;
          slot.body.rotation.z += 0.16;
          slot.band.rotation.copy(slot.body.rotation);
          slot.cloud.visible = false;
          slot.flareGlow.visible = false;
          slot.flareCore.visible = false;
        } else if (data.type === 'toxic') {
          slot.body.visible = true;
          slot.band.visible = true;
          slot.body.rotation.set(0, 0, Math.PI / 2);
          slot.band.rotation.set(0, 0, Math.PI / 2);
          const fade = Math.min(1, data.timer / 1.4);
          slot.cloud.visible = true;
          slot.cloud.scale.set(cfg.radius, 0.85 + Math.sin(clock * 0.4 + data.id) * 0.08, cfg.radius);
          slot.cloud.rotation.y += 0.006;
          slot.cloudMat.opacity = 0.22 * fade;
          slot.flareGlow.visible = false;
          slot.flareCore.visible = false;
        } else if (data.type === 'flare') {
          slot.body.visible = true;
          slot.band.visible = true;
          slot.body.rotation.set(0, 0, Math.PI / 2);
          slot.band.rotation.set(0, 0, Math.PI / 2);
          const pulse = 0.92 + Math.sin(clock * 2.5 + data.id) * 0.08;
          const fade = Math.min(1, data.timer / 2.2);
          slot.flareCore.visible = true;
          slot.flareCore.scale.setScalar(1.1 * pulse);
          slot.flareCore.rotation.y += 0.08;
          slot.flareGlow.visible = true;
          slot.flareGlow.scale.setScalar(7.5 * pulse);
          slot.flareGlowMat.opacity = 0.19 * fade;
          slot.cloud.visible = false;
        } else {
          slot.body.visible = false;
          slot.band.visible = false;
          slot.cloud.visible = false;
          slot.flareGlow.visible = false;
          slot.flareCore.visible = false;
        }
      }
    },

    update(dt: number) {
      for (let i = 0; i < boltPool.length; i++) {
        const b = boltPool[i];
        if (b.life <= 0) continue;
        b.life -= dt;
        if (b.life <= 0) {
          b.mesh.visible = false;
        } else {
          b.mat.opacity = b.life / b.maxLife;
        }
      }

      for (let i = 0; i < blastPool.length; i++) {
        const bl = blastPool[i];
        if (bl.life <= 0) continue;
        bl.life -= dt;
        if (bl.life <= 0) {
          bl.mesh.visible = false;
        } else {
          const age = 1 - bl.life / bl.maxLife;
          const easeOut = 1 - (1 - age) * (1 - age);
          bl.mesh.scale.setScalar(Math.max(0.2, bl.targetRadius * (0.2 + easeOut * 0.85)));
          bl.mat.opacity = Math.max(0, (1 - age) * 0.65);
        }
      }

      for (let i = 0; i < puffPool.length; i++) {
        const p = puffPool[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
        } else {
          p.mesh.position.addScaledVector(p.vel, dt);
          p.mesh.rotation.y += dt * 1.8;
          const ratio = p.life / p.maxLife;
          p.mesh.scale.setScalar(0.5 + (1 - ratio) * 1.15);
          p.mat.opacity = ratio * 0.82;
        }
      }
    },

    clear() {
      for (const b of boltPool) {
        b.life = 0;
        b.mesh.visible = false;
      }
      for (const bl of blastPool) {
        bl.life = 0;
        bl.mesh.visible = false;
      }
      for (const p of puffPool) {
        p.life = 0;
        p.mesh.visible = false;
      }
      for (const d of previewDots) d.visible = false;
      previewRing.visible = false;
      previewDisc.visible = false;
      for (const s of activeMeshes) {
        s.group.visible = false;
        s.id = -1;
      }
    },

    dispose() {
      for (const b of boltPool) scene.remove(b.mesh);
      for (const bl of blastPool) scene.remove(bl.mesh);
      for (const p of puffPool) scene.remove(p.mesh);
      for (const d of previewDots) scene.remove(d);
      scene.remove(previewRing);
      scene.remove(previewDisc);
      for (const s of activeMeshes) scene.remove(s.group);
      for (const d of disposables) d.dispose();
    },
  };
}
