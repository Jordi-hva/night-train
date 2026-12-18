import * as THREE from 'three';
import { BELT_CONFIG, COLORS } from './config';
import { BeltMagSlot, GameState, HandSide, HolsterSlot, getPrimaryGun } from './state';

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

interface MagVisual {
  group: THREE.Group;
  fillBar: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  topBullet: THREE.Mesh;
}

export interface BeltSlotRefs {
  slot: BeltMagSlot;
  anchor: THREE.Object3D;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
}

export interface HolsterSlotRefs {
  slot: HolsterSlot;
  anchor: THREE.Object3D;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
}

export interface WeaponSystem {
  pistolGroup: THREE.Group;
  muzzlePoint: THREE.Object3D;
  magWellPoint: THREE.Object3D;
  beltGroup: THREE.Group;
  beltSlots: BeltSlotRefs[];
  holsterSlots: HolsterSlotRefs[];
  attachToDesktopCamera: (camera: THREE.Camera) => void;
  setVRControllers: (
    cameraRig: THREE.Group,
    leftCtrl: THREE.Object3D | null,
    rightCtrl: THREE.Object3D | null,
  ) => void;
  getHandWorldPosition: (hand: HandSide, out: THREE.Vector3) => boolean;
  getMagWellWorldPosition: (out: THREE.Vector3) => void;
  setMagWellHighlight: (active: boolean, canInsert: boolean) => void;
  setBeltSlotHighlight: (slot: BeltMagSlot, active: boolean) => void;
  setHolsterHighlight: (slot: HolsterSlot, active: boolean) => void;
  getMuzzleRay: (outOrigin: THREE.Vector3, outDir: THREE.Vector3) => void;
  setVRLaserDistance: (dist: number | null) => void;
  triggerRecoilAndFlash: () => void;
  spawnTracer: (start: THREE.Vector3, end: THREE.Vector3, isHeadshot: boolean) => void;
  spawnSparks: (pos: THREE.Vector3, colorHex: number, count?: number) => void;
  syncEquipmentAndBelt: (
    dt: number,
    state: GameState,
    camera: THREE.Camera,
    ammoRefillAnchor: THREE.Object3D,
  ) => void;
  update: (dt: number, isReloading: boolean, reloadProgress: number) => void;
  dispose: () => void;
}

const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _rotMat = new THREE.Matrix4();
const _vrRestEuler = new THREE.Euler(-0.22, 0, 0);
const _headPos = new THREE.Vector3();
const _headDir = new THREE.Vector3();

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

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

  // Socket inside grip where the loaded magazine sits visibly
  const gunMagAnchor = new THREE.Object3D();
  gunMagAnchor.position.set(0, -0.056, 0.037);
  gunMagAnchor.rotation.x = 0.22;
  pistolGroup.add(gunMagAnchor);

  // Mag well interaction point at bottom of grip + proximity highlight ring
  const magWellPoint = new THREE.Object3D();
  magWellPoint.position.set(0, -0.102, 0.048);
  pistolGroup.add(magWellPoint);

  const magWellMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  const magWellRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.034, 0.048, 16)),
    magWellMat,
  );
  magWellRing.rotation.x = Math.PI / 2 + 0.22;
  magWellRing.visible = false;
  magWellPoint.add(magWellRing);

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

  // Shop-only VR Pointer Ray (hidden during combat until laser attachment is implemented)
  const laserMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.45,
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
    track(new THREE.BoxGeometry(0.022, 0.022, 0.022)),
    track(new THREE.MeshBasicMaterial({ color: 0xfef08a })),
  );
  laserDot.visible = false;
  pistolGroup.add(laserDot);

  // --- VR Hands (simple low-poly gloves + mag holding sockets) ---
  const handGloveGeo = track(new THREE.BoxGeometry(0.064, 0.052, 0.1));
  const handGloveMat = track(
    new THREE.MeshLambertMaterial({ color: 0x262e3d, flatShading: true }),
  );
  const leftHandGlove = new THREE.Mesh(handGloveGeo, handGloveMat);
  const rightHandGlove = new THREE.Mesh(handGloveGeo, handGloveMat);
  leftHandGlove.visible = false;
  rightHandGlove.visible = false;

  const leftHandMagAnchor = new THREE.Object3D();
  leftHandMagAnchor.position.set(0, -0.008, -0.032);
  leftHandMagAnchor.rotation.set(-0.35, 0, 0);

  const rightHandMagAnchor = new THREE.Object3D();
  rightHandMagAnchor.position.set(0, -0.008, -0.032);
  rightHandMagAnchor.rotation.set(-0.35, 0, 0);

  // --- 3D Toolbelt (2 hip holsters + 3 front ammo clip slots) ---
  const beltGroup = new THREE.Group();
  beltGroup.visible = false;

  const beltMat = track(
    new THREE.MeshLambertMaterial({ color: 0x1e2430, flatShading: true }),
  );
  const pouchMat = track(
    new THREE.MeshLambertMaterial({ color: 0x333c4d, flatShading: true }),
  );
  const beltRingGeo = track(new THREE.RingGeometry(0.04, 0.054, 14));
  const holsterRingGeo = track(new THREE.RingGeometry(0.065, 0.082, 16));

  // Subtle front & side belt strap segments
  const frontStrap = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.38, 0.036, 0.025)),
    beltMat,
  );
  frontStrap.position.set(0, -0.02, -0.195);
  beltGroup.add(frontStrap);

  const sideStrapGeo = track(new THREE.BoxGeometry(0.025, 0.036, 0.24));
  const leftStrap = new THREE.Mesh(sideStrapGeo, beltMat);
  leftStrap.position.set(-0.21, -0.02, -0.08);
  const rightStrap = new THREE.Mesh(sideStrapGeo, beltMat);
  rightStrap.position.set(0.21, -0.02, -0.08);
  beltGroup.add(leftStrap, rightStrap);

  const beltSlots: BeltSlotRefs[] = [];
  const frontPositions: Array<{ slot: BeltMagSlot; x: number; z: number; rotY: number }> = [
    { slot: 'belt-0', x: -0.145, z: -0.19, rotY: 0.25 },
    { slot: 'belt-1', x: 0, z: -0.21, rotY: 0 },
    { slot: 'belt-2', x: 0.145, z: -0.19, rotY: -0.25 },
  ];

  const pouchGeo = track(new THREE.BoxGeometry(0.042, 0.055, 0.048));
  for (const fp of frontPositions) {
    const slotGroup = new THREE.Group();
    slotGroup.position.set(fp.x, 0, fp.z);
    slotGroup.rotation.y = fp.rotY;
    beltGroup.add(slotGroup);

    const pouch = new THREE.Mesh(pouchGeo, pouchMat);
    pouch.position.y = -0.025;
    slotGroup.add(pouch);

    const anchor = new THREE.Object3D();
    anchor.position.set(0, 0.025, 0);
    slotGroup.add(anchor);

    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      }),
    );
    const ring = new THREE.Mesh(beltRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.012, 0);
    ring.visible = false;
    slotGroup.add(ring);

    beltSlots.push({ slot: fp.slot, anchor, ring, ringMat });
  }

  const holsterSlots: HolsterSlotRefs[] = [];
  const holsterDefs: Array<{
    slot: HolsterSlot;
    x: number;
    rotZ: number;
  }> = [
    { slot: 'holster-left', x: -0.23, rotZ: 0.16 },
    { slot: 'holster-right', x: 0.23, rotZ: -0.16 },
  ];
  const holsterGeo = track(new THREE.BoxGeometry(0.068, 0.12, 0.095));

  for (const hd of holsterDefs) {
    const hGroup = new THREE.Group();
    hGroup.position.set(hd.x, -0.03, -0.01);
    beltGroup.add(hGroup);

    const pouch = new THREE.Mesh(holsterGeo, pouchMat);
    pouch.rotation.set(0.28, 0, hd.rotZ);
    hGroup.add(pouch);

    const anchor = new THREE.Object3D();
    anchor.position.set(0, 0.03, -0.02);
    // Point pistol downward/forward inside holster
    anchor.rotation.set(-1.15, 0, hd.rotZ);
    hGroup.add(anchor);

    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    const ring = new THREE.Mesh(holsterRingGeo, ringMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(hd.x < 0 ? -0.04 : 0.04, 0.02, 0);
    ring.visible = false;
    hGroup.add(ring);

    holsterSlots.push({ slot: hd.slot, anchor, ring, ringMat });
  }

  // --- Magazine Visual Meshes (keyed by MagazineData.id) ---
  const magVisuals = new Map<number, MagVisual>();
  const magBodyGeo = track(new THREE.BoxGeometry(0.024, 0.088, 0.035));
  const magBaseGeo = track(new THREE.BoxGeometry(0.032, 0.014, 0.044));
  const magBulletGeo = track(new THREE.BoxGeometry(0.016, 0.012, 0.024));
  const magFillGeo = track(new THREE.BoxGeometry(0.008, 0.068, 0.008));

  const magMetalMat = track(
    new THREE.MeshLambertMaterial({ color: 0x3b4354, flatShading: true }),
  );
  const magBaseMat = track(
    new THREE.MeshLambertMaterial({ color: 0x1b202b, flatShading: true }),
  );
  const magBulletMat = track(
    new THREE.MeshLambertMaterial({ color: 0xd4a348, flatShading: true }),
  );

  const getOrCreateMagVisual = (id: number): MagVisual => {
    const existing = magVisuals.get(id);
    if (existing) return existing;

    const group = new THREE.Group();
    const body = new THREE.Mesh(magBodyGeo, magMetalMat);
    const base = new THREE.Mesh(magBaseGeo, magBaseMat);
    base.position.y = -0.046;
    const topBullet = new THREE.Mesh(magBulletGeo, magBulletMat);
    topBullet.position.set(0, 0.047, -0.002);

    const fillMat = track(new THREE.MeshBasicMaterial({ color: 0x34d399 }));
    const fillBar = new THREE.Mesh(magFillGeo, fillMat);
    fillBar.position.set(0, 0, 0.018);

    group.add(body, base, topBullet, fillBar);
    const visual: MagVisual = { group, fillBar, fillMat, topBullet };
    magVisuals.set(id, visual);
    return visual;
  };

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
  let leftControllerRef: THREE.Object3D | null = null;
  let rightControllerRef: THREE.Object3D | null = null;
  let beltYaw = 0;
  let beltInitialized = false;

  return {
    pistolGroup,
    muzzlePoint,
    magWellPoint,
    beltGroup,
    beltSlots,
    holsterSlots,

    attachToDesktopCamera(camera: THREE.Camera) {
      mode = 'desktop';
      camera.add(pistolGroup);
      pistolGroup.position.set(0.24, -0.2, -0.4);
      pistolGroup.rotation.set(0, 0, 0);
      laserBeam.visible = false;
      laserDot.visible = false;
      beltGroup.visible = false;
      leftHandGlove.visible = false;
      rightHandGlove.visible = false;
      magWellRing.visible = false;
      for (const b of beltSlots) b.ring.visible = false;
      for (const h of holsterSlots) h.ring.visible = false;
    },

    setVRControllers(
      cameraRig: THREE.Group,
      leftCtrl: THREE.Object3D | null,
      rightCtrl: THREE.Object3D | null,
    ) {
      leftControllerRef = leftCtrl;
      rightControllerRef = rightCtrl;
      cameraRig.add(beltGroup);
      if (leftCtrl) {
        leftCtrl.add(leftHandGlove);
        leftCtrl.add(leftHandMagAnchor);
      }
      if (rightCtrl) {
        rightCtrl.add(rightHandGlove);
        rightCtrl.add(rightHandMagAnchor);
      }
    },

    getHandWorldPosition(hand: HandSide, out: THREE.Vector3): boolean {
      const ctrl = hand === 'hand-left' ? leftControllerRef : rightControllerRef;
      if (!ctrl) return false;
      ctrl.updateMatrixWorld(true);
      out.setFromMatrixPosition(ctrl.matrixWorld);
      return true;
    },

    getMagWellWorldPosition(out: THREE.Vector3) {
      pistolGroup.updateWorldMatrix(true, false);
      magWellPoint.getWorldPosition(out);
    },

    setMagWellHighlight(active: boolean, canInsert: boolean) {
      magWellRing.visible = active;
      if (active) {
        magWellMat.color.setHex(canInsert ? 0x34d399 : 0xfbbf24);
      }
    },

    setBeltSlotHighlight(slot: BeltMagSlot, active: boolean) {
      const found = beltSlots.find((b) => b.slot === slot);
      if (!found) return;
      found.ring.visible = active;
      if (active) {
        found.ringMat.color.setHex(0x34d399);
        found.ringMat.opacity = 0.92;
      }
    },

    setHolsterHighlight(slot: HolsterSlot, active: boolean) {
      const found = holsterSlots.find((h) => h.slot === slot);
      if (!found) return;
      found.ring.visible = active;
      if (active) {
        found.ringMat.color.setHex(0xfbbf24);
        found.ringMat.opacity = 0.9;
      }
    },

    getMuzzleRay(outOrigin: THREE.Vector3, outDir: THREE.Vector3) {
      const parent = pistolGroup.parent;
      if (parent) {
        parent.updateMatrixWorld(true);
      } else {
        pistolGroup.updateMatrixWorld(true);
      }
      muzzlePoint.getWorldPosition(outOrigin);
      if (mode === 'vr' && parent) {
        _rotMat.extractRotation(parent.matrixWorld);
        outDir.set(0, 0, -1).applyEuler(_vrRestEuler).applyMatrix4(_rotMat).normalize();
      } else {
        _rotMat.extractRotation(muzzlePoint.matrixWorld);
        outDir.set(0, 0, -1).applyMatrix4(_rotMat).normalize();
      }
    },

    setVRLaserDistance(dist: number | null) {
      if (mode !== 'vr' || dist === null) {
        laserBeam.visible = false;
        laserDot.visible = false;
        return;
      }
      const len = Math.max(0.2, Math.min(12, dist));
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

    syncEquipmentAndBelt(
      dt: number,
      state: GameState,
      camera: THREE.Camera,
      ammoRefillAnchor: THREE.Object3D,
    ) {
      if (!state.inVR) {
        mode = 'desktop';
        beltGroup.visible = false;
        leftHandGlove.visible = false;
        rightHandGlove.visible = false;
        // Keep a visual clip inside the gun in desktop mode
        const gun = getPrimaryGun(state);
        if (gun && gun.loadedMagId !== null) {
          const mv = getOrCreateMagVisual(gun.loadedMagId);
          if (mv.group.parent !== gunMagAnchor) {
            gunMagAnchor.add(mv.group);
            mv.group.position.set(0, 0, 0);
            mv.group.rotation.set(0, 0, 0);
          }
          mv.group.visible = true;
        }
        return;
      }

      mode = 'vr';
      beltGroup.visible = true;

      // Position toolbelt below head in rig-local space with lazy yaw deadzone
      _headPos.copy(camera.position);
      camera.getWorldDirection(_headDir);
      const headYaw = Math.atan2(-_headDir.x, -_headDir.z);
      if (!beltInitialized) {
        beltYaw = headYaw;
        beltInitialized = true;
      } else {
        const diff = normalizeAngle(headYaw - beltYaw);
        if (Math.abs(diff) > BELT_CONFIG.yawThresholdRad) {
          const excess =
            diff > 0
              ? diff - BELT_CONFIG.yawThresholdRad
              : diff + BELT_CONFIG.yawThresholdRad;
          beltYaw = normalizeAngle(
            beltYaw + excess * Math.min(1, dt * BELT_CONFIG.yawDampSpeed),
          );
        }
      }

      beltGroup.position.set(
        _headPos.x,
        Math.max(0.68, _headPos.y - BELT_CONFIG.dropBelowHead),
        _headPos.z,
      );
      beltGroup.rotation.set(0, beltYaw, 0);

      // Attach gun to active hand or hip holster
      const gun = getPrimaryGun(state);
      if (gun) {
        let targetParent: THREE.Object3D | null = null;
        if (gun.location === 'hand-left') targetParent = leftControllerRef;
        else if (gun.location === 'hand-right') targetParent = rightControllerRef;
        else if (gun.location === 'holster-left') {
          targetParent = holsterSlots[0].anchor;
        } else if (gun.location === 'holster-right') {
          targetParent = holsterSlots[1].anchor;
        }

        if (targetParent && pistolGroup.parent !== targetParent) {
          targetParent.add(pistolGroup);
          if (gun.location === 'hand-left' || gun.location === 'hand-right') {
            pistolGroup.position.set(0, -0.015, -0.03);
            pistolGroup.rotation.set(-0.22, 0, 0);
          } else {
            pistolGroup.position.set(0, 0, 0);
            pistolGroup.rotation.set(0, 0, 0);
          }
        }
      }

      // Show hand gloves unless that hand is holding the pistol
      leftHandGlove.visible =
        Boolean(leftControllerRef) && gun?.location !== 'hand-left';
      rightHandGlove.visible =
        Boolean(rightControllerRef) && gun?.location !== 'hand-right';

      // Sync each magazine's 3D parent & visual ammo meter
      for (const mag of state.magazines) {
        const mv = getOrCreateMagVisual(mag.id);
        let magParent: THREE.Object3D | null = null;
        if (mag.location === 'gun') {
          magParent = gunMagAnchor;
        } else if (mag.location === 'hand-left') {
          magParent = leftHandMagAnchor;
        } else if (mag.location === 'hand-right') {
          magParent = rightHandMagAnchor;
        } else if (mag.location === 'belt-0') {
          magParent = beltSlots[0].anchor;
        } else if (mag.location === 'belt-1') {
          magParent = beltSlots[1].anchor;
        } else if (mag.location === 'belt-2') {
          magParent = beltSlots[2].anchor;
        } else if (mag.location === 'ammobox') {
          magParent = ammoRefillAnchor;
        }

        if (magParent && mv.group.parent !== magParent) {
          magParent.add(mv.group);
          mv.group.position.set(0, 0, 0);
          mv.group.rotation.set(0, 0, 0);
        }

        const ratio = Math.max(0, Math.min(1, mag.ammo / Math.max(1, mag.maxAmmo)));
        mv.topBullet.visible = mag.ammo > 0;
        if (mag.ammo <= 0) {
          mv.fillBar.scale.y = 0.08;
          mv.fillBar.position.y = -0.031;
          mv.fillMat.color.setHex(0x334155);
        } else {
          mv.fillBar.scale.y = Math.max(0.1, ratio);
          mv.fillBar.position.y = -0.034 * (1 - mv.fillBar.scale.y);
          mv.fillMat.color.setHex(
            ratio > 0.5 ? 0x34d399 : ratio > 0.25 ? 0xfbbf24 : 0xef4444,
          );
        }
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
      } else if (
        pistolGroup.parent === leftControllerRef ||
        pistolGroup.parent === rightControllerRef
      ) {
        pistolGroup.position.set(
          0,
          -0.015,
          -0.03 + recoilKick * 0.02,
        );
        pistolGroup.rotation.set(
          -0.22 + recoilKick * 0.24,
          0,
          0,
        );
      } else {
        // Holstered on belt
        pistolGroup.position.set(0, 0, 0);
        pistolGroup.rotation.set(0, 0, 0);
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
