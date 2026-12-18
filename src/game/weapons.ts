import * as THREE from 'three';
import { COLORS } from './config';

interface TracerSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface SparkSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface WeaponSystem {
  pistolGroup: THREE.Group;
  muzzlePoint: THREE.Object3D;
  attachToDesktopCamera: (camera: THREE.Camera) => void;
  attachToVRController: (controller: THREE.Object3D) => void;
  setVRLaserDistance: (dist: number | null) => void;
  triggerRecoilAndFlash: () => void;
  spawnTracer: (start: THREE.Vector3, end: THREE.Vector3, isHeadshot: boolean) => void;
  spawnSparks: (pos: THREE.Vector3, colorHex: number, count?: number) => void;
  update: (dt: number, isReloading: boolean, reloadProgress: number) => void;
  dispose: () => void;
}

const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();

export function createWeaponSystem(scene: THREE.Scene): WeaponSystem {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Low-poly Procedural Service Pistol ---
  const pistolGroup = new THREE.Group();

  const gripMat = track(
    new THREE.MeshLambertMaterial({ color: 0x3b2a22, flatShading: true }),
  );
  const frameMat = track(
    new THREE.MeshLambertMaterial({ color: 0x2a303c, flatShading: true }),
  );
  const slideMat = track(
    new THREE.MeshLambertMaterial({ color: 0x525c70, flatShading: true }),
  );
  const sightMat = track(
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );

  // Grip
  const grip = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.032, 0.1, 0.044)),
    gripMat,
  );
  grip.position.set(0, -0.045, 0.035);
  grip.rotation.x = 0.22;
  pistolGroup.add(grip);

  // Lower frame
  const frame = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.034, 0.03, 0.175)),
    frameMat,
  );
  frame.position.set(0, 0.012, -0.032);
  pistolGroup.add(frame);

  // Trigger guard
  const guard = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.016, 0.028, 0.045)),
    frameMat,
  );
  guard.position.set(0, -0.015, -0.012);
  pistolGroup.add(guard);

  // Reciprocating Slide
  const slideGroup = new THREE.Group();
  slideGroup.position.set(0, 0.042, -0.034);
  pistolGroup.add(slideGroup);

  const slide = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.036, 0.036, 0.185)),
    slideMat,
  );
  slideGroup.add(slide);

  const frontSight = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.008, 0.01, 0.012)),
    sightMat,
  );
  frontSight.position.set(0, 0.022, -0.082);
  slideGroup.add(frontSight);

  const rearSight = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.022, 0.01, 0.012)),
    slideMat,
  );
  rearSight.position.set(0, 0.022, 0.082);
  slideGroup.add(rearSight);

  // Muzzle Point + Emissive Muzzle Flash
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.042, -0.145);
  pistolGroup.add(muzzlePoint);

  const flashMat = track(
    new THREE.MeshBasicMaterial({
      color: COLORS.muzzleFlash,
      transparent: true,
      opacity: 0.95,
    }),
  );
  const flashGroup = new THREE.Group();
  flashGroup.position.copy(muzzlePoint.position);
  flashGroup.visible = false;
  pistolGroup.add(flashGroup);

  const flashConeGeo = track(new THREE.ConeGeometry(0.045, 0.14, 5));
  const flashCone = new THREE.Mesh(flashConeGeo, flashMat);
  flashCone.rotation.x = -Math.PI / 2;
  flashCone.position.z = -0.05;
  flashGroup.add(flashCone);

  const flashCrossGeo = track(new THREE.BoxGeometry(0.11, 0.024, 0.024));
  const flashCross1 = new THREE.Mesh(flashCrossGeo, flashMat);
  const flashCross2 = new THREE.Mesh(flashCrossGeo, flashMat);
  flashCross2.rotation.z = Math.PI / 2;
  flashGroup.add(flashCross1, flashCross2);

  // VR Aiming Laser Line (hidden on desktop, shown in VR)
  const laserMat = track(
    new THREE.MeshBasicMaterial({
      color: COLORS.vrLaser,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  const laserBeam = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.003, 0.003, 1)),
    laserMat,
  );
  laserBeam.visible = false;
  pistolGroup.add(laserBeam);

  const laserDot = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.026, 0.026, 0.026)),
    track(new THREE.MeshBasicMaterial({ color: 0x99f6e4 })),
  );
  laserDot.visible = false;
  pistolGroup.add(laserDot);

  // --- Pooled Hitscan Tracers ---
  const tracerPool: TracerSlot[] = [];
  const tracerGeo = track(new THREE.BoxGeometry(0.014, 0.014, 1));
  for (let i = 0; i < 8; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: COLORS.tracer,
        transparent: true,
        opacity: 0.9,
      }),
    );
    const mesh = new THREE.Mesh(tracerGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    tracerPool.push({ mesh, mat, life: 0, maxLife: 0.075 });
  }
  let nextTracerIdx = 0;

  // --- Pooled Impact Sparks ---
  const sparkPool: SparkSlot[] = [];
  const sparkGeo = track(new THREE.BoxGeometry(0.045, 0.045, 0.045));
  for (let i = 0; i < 28; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffaa33,
        transparent: true,
        opacity: 1,
      }),
    );
    const mesh = new THREE.Mesh(sparkGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    sparkPool.push({
      mesh,
      mat,
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.25,
    });
  }
  let nextSparkIdx = 0;

  let flashTimer = 0;
  let recoilKick = 0;
  let slideKick = 0;
  let mode: 'desktop' | 'vr' = 'desktop';

  return {
    pistolGroup,
    muzzlePoint,
    attachToDesktopCamera(camera: THREE.Camera) {
      mode = 'desktop';
      camera.add(pistolGroup);
      pistolGroup.position.set(0.24, -0.2, -0.4);
      pistolGroup.rotation.set(0, 0, 0);
      laserBeam.visible = false;
      laserDot.visible = false;
    },
    attachToVRController(controller: THREE.Object3D) {
      mode = 'vr';
      controller.add(pistolGroup);
      pistolGroup.position.set(0, -0.015, -0.03);
      pistolGroup.rotation.set(-0.22, 0, 0);
    },
    setVRLaserDistance(dist: number | null) {
      if (mode !== 'vr' || dist === null) {
        laserBeam.visible = false;
        laserDot.visible = false;
        return;
      }
      const len = Math.max(0.2, Math.min(35, dist));
      laserBeam.visible = true;
      laserBeam.scale.set(1, 1, len);
      laserBeam.position.set(0, 0.042, -0.145 - len * 0.5);
      laserDot.visible = true;
      laserDot.position.set(0, 0.042, -0.145 - len);
    },
    triggerRecoilAndFlash() {
      flashTimer = 0.048;
      recoilKick = 1.0;
      slideKick = 0.045;
      flashGroup.visible = true;
      flashGroup.rotation.z = Math.random() * Math.PI * 2;
      const s = 0.85 + Math.random() * 0.45;
      flashGroup.scale.set(s, s, s);
    },
    spawnTracer(start: THREE.Vector3, end: THREE.Vector3, isHeadshot: boolean) {
      const slot = tracerPool[nextTracerIdx];
      nextTracerIdx = (nextTracerIdx + 1) % tracerPool.length;

      _dir.subVectors(end, start);
      const len = Math.max(0.1, _dir.length());
      _mid.addVectors(start, end).multiplyScalar(0.5);

      slot.mesh.position.copy(_mid);
      slot.mesh.lookAt(end);
      slot.mesh.scale.set(isHeadshot ? 1.6 : 1, isHeadshot ? 1.6 : 1, len);
      slot.mat.color.setHex(isHeadshot ? 0xffef62 : COLORS.tracer);
      slot.mat.opacity = 0.95;
      slot.life = slot.maxLife;
      slot.mesh.visible = true;
    },
    spawnSparks(pos: THREE.Vector3, colorHex: number, count = 6) {
      for (let i = 0; i < count; i++) {
        const slot = sparkPool[nextSparkIdx];
        nextSparkIdx = (nextSparkIdx + 1) % sparkPool.length;

        slot.mesh.position.copy(pos);
        slot.mesh.scale.setScalar(1);
        slot.vel.set(
          (Math.random() - 0.5) * 4.5,
          1.2 + Math.random() * 3.2,
          (Math.random() - 0.5) * 4.5,
        );
        slot.mat.color.setHex(colorHex);
        slot.mat.opacity = 1;
        slot.life = 0.18 + Math.random() * 0.12;
        slot.maxLife = slot.life;
        slot.mesh.visible = true;
      }
    },
    update(dt: number, isReloading: boolean, reloadProgress: number) {
      if (flashTimer > 0) {
        flashTimer -= dt;
        if (flashTimer <= 0) {
          flashGroup.visible = false;
        }
      }

      recoilKick = THREE.MathUtils.damp(recoilKick, 0, 18, dt);
      slideKick = THREE.MathUtils.damp(slideKick, 0, 22, dt);
      slideGroup.position.z = -0.034 + slideKick;

      const reloadTilt = isReloading ? Math.sin(reloadProgress * Math.PI) : 0;
      if (mode === 'desktop') {
        pistolGroup.position.set(
          0.24,
          -0.2 - reloadTilt * 0.1 + recoilKick * 0.015,
          -0.4 + recoilKick * 0.035,
        );
        pistolGroup.rotation.set(
          recoilKick * 0.28 - reloadTilt * 0.65,
          0,
          reloadTilt * 0.3,
        );
      } else {
        pistolGroup.position.set(
          0,
          -0.015 - reloadTilt * 0.04,
          -0.03 + recoilKick * 0.02,
        );
        pistolGroup.rotation.set(
          -0.22 + recoilKick * 0.24 - reloadTilt * 0.65,
          0,
          reloadTilt * 0.25,
        );
      }

      // Update pooled tracers
      for (let i = 0; i < tracerPool.length; i++) {
        const t = tracerPool[i];
        if (t.life <= 0) continue;
        t.life -= dt;
        if (t.life <= 0) {
          t.mesh.visible = false;
        } else {
          t.mat.opacity = t.life / t.maxLife;
        }
      }

      // Update pooled sparks
      for (let i = 0; i < sparkPool.length; i++) {
        const s = sparkPool[i];
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
        } else {
          s.vel.y -= 11 * dt;
          s.mesh.position.addScaledVector(s.vel, dt);
          const ratio = s.life / s.maxLife;
          s.mesh.scale.setScalar(0.4 + ratio * 0.6);
          s.mat.opacity = ratio;
        }
      }
    },
    dispose() {
      for (const t of tracerPool) scene.remove(t.mesh);
      for (const s of sparkPool) scene.remove(s.mesh);
      for (const d of disposables) d.dispose();
    },
  };
}
