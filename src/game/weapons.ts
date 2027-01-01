import * as THREE from 'three';
import {
  AMMO_TYPES,
  AmmoTypeId,
  AttachmentId,
  BELT_CONFIG,
  COLORS,
  DeployableId,
  MagCapacity,
  THROWABLES,
  ThrowableId,
  WEAPONS,
  WeaponId,
} from './config';
import {
  ATTACHMENT_ORDER,
  BeltMagSlot,
  GameState,
  GunData,
  HandSide,
  HolsterSlot,
  MagazineData,
  PedestalId,
  REMOVER_PAD_COUNT,
  RackSlot,
  SIDE_SHELF_SLOT_COUNT,
  getMagRounds,
  getPrimaryGun,
  getShelfSlotFromMagLoc,
  isRackLocation,
  isShelfMagLocation,
  isTurretLocation,
} from './state';
import {
  VR_REST_PITCH,
  WeaponRig,
  buildAttachmentPuckMesh,
  buildWeaponRig,
  createWeaponMaterials,
  setWeaponMaterialsPink,
} from './weaponModels';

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

interface SlashSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

const MAX_MAG_BAR_SEGMENTS = 6;

interface MagVisual {
  capacity: MagCapacity;
  group: THREE.Group;
  fillBars: THREE.Mesh[];
  fillMats: THREE.MeshBasicMaterial[];
  fillTopY: number;
  fillFullHeight: number;
  topBullet: THREE.Mesh;
  topBulletMat: THREE.MeshBasicMaterial;
}

function updateMagVisualFill(mv: MagVisual, mag: MagazineData): void {
  const stack = getMagRounds(mag);
  const topRound = stack.length > 0 ? stack[stack.length - 1] : null;
  mv.topBullet.visible = Boolean(topRound);
  if (topRound) {
    mv.topBulletMat.color.setHex(AMMO_TYPES[topRound.t].bulletColor);
  }

  const bottomLimitY = mv.fillTopY - mv.fillFullHeight;
  if (!topRound || mag.ammo <= 0) {
    const emptyH = mv.fillFullHeight * 0.08;
    mv.fillBars[0].visible = true;
    mv.fillBars[0].scale.y = emptyH;
    mv.fillBars[0].position.y = mv.fillTopY - emptyH * 0.5;
    mv.fillMats[0].color.setHex(0x334155);
    for (let i = 1; i < mv.fillBars.length; i++) {
      mv.fillBars[i].visible = false;
    }
    return;
  }

  // Draw top -> bottom so last-loaded bullets stay at the top feed lips and firing drains from the bottom upward
  let cursorY = mv.fillTopY;
  let segIdx = 0;
  const maxAmmo = Math.max(1, mag.maxAmmo);
  for (let i = stack.length - 1; i >= 0 && segIdx < mv.fillBars.length; i--) {
    const layer = stack[i];
    const desiredH = (layer.n / maxAmmo) * mv.fillFullHeight;
    const minH = mv.fillFullHeight * 0.03;
    const remainingH = cursorY - bottomLimitY;
    if (remainingH <= 0.001) break;
    const h = Math.min(remainingH, Math.max(minH, desiredH));
    const mesh = mv.fillBars[segIdx];
    const mat = mv.fillMats[segIdx];
    mesh.visible = true;
    mesh.scale.y = h;
    mesh.position.y = cursorY - h * 0.5;
    mat.color.setHex(AMMO_TYPES[layer.t].bulletColor);
    cursorY -= h;
    segIdx++;
  }
  for (let i = segIdx; i < mv.fillBars.length; i++) {
    mv.fillBars[i].visible = false;
  }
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
  getHandWorldPose: (
    hand: HandSide,
    outPos: THREE.Vector3,
    outQuat: THREE.Quaternion,
  ) => boolean;
  isControllerHoldingGun: (ctrl: THREE.Object3D) => boolean;
  getMagWellWorldPosition: (gunId: number, out: THREE.Vector3) => boolean;
  setMagWellHighlight: (gunId: number | null, canInsert: boolean) => void;
  setBeltSlotHighlight: (slot: BeltMagSlot, active: boolean, colorHex?: number) => void;
  setHolsterHighlight: (slot: HolsterSlot, active: boolean) => void;
  setPinkGuns: (enabled: boolean) => void;
  getMuzzleRay: (
    gunId: number,
    outOrigin: THREE.Vector3,
    outDir: THREE.Vector3,
  ) => boolean;
  getMuzzleWorldPosition: (gunId: number, out: THREE.Vector3) => boolean;
  getBayonetTipWorldPosition: (gunId: number, out: THREE.Vector3) => boolean;
  getActiveScopeTarget: (
    state: GameState,
    camera: THREE.Camera,
    outOrigin: THREE.Vector3,
    outQuat: THREE.Quaternion,
  ) => {
    gunId: number;
    lensMat: THREE.MeshBasicMaterial;
    setVisible: (v: boolean) => void;
  } | null;
  setLaserDistance: (
    gunId: number | null,
    dist: number | null,
    modeColor?: 'shop' | 'combat',
  ) => void;
  setHandPointer: (hand: HandSide, dist: number | null) => void;
  triggerRecoilAndFlash: (gunId: number) => void;
  triggerBayonetJab: (gunId: number) => void;
  triggerHandShake: (hand: HandSide) => void;
  spawnTracer: (
    start: THREE.Vector3,
    end: THREE.Vector3,
    isHeadshot: boolean,
    colorHex?: number,
  ) => void;
  spawnSparks: (pos: THREE.Vector3, colorHex: number, count?: number) => void;
  spawnSlashArc: (pos: THREE.Vector3, cameraOrPlayerPos: THREE.Vector3, isHead: boolean) => void;
  syncEquipmentAndBelt: (
    dt: number,
    state: GameState,
    camera: THREE.Camera,
    sideShelfAnchors: THREE.Object3D[],
    scrapAnchor: THREE.Object3D,
    rackAnchors: Record<RackSlot, THREE.Object3D>,
    turretMounts: Record<PedestalId, THREE.Object3D>,
    removerGunAnchor: THREE.Object3D,
    removerPadAnchors: THREE.Object3D[],
    artillerySlotAnchor?: THREE.Object3D,
  ) => void;
  getThrowableHandRay: (
    hand: HandSide,
    outOrigin: THREE.Vector3,
    outDir: THREE.Vector3,
  ) => boolean;
  setBarrelSpinLevel: (gunId: number, charge: number) => void;
  update: (dt: number, isReloading: boolean, reloadProgress: number) => void;
  dispose: () => void;
}

const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _rotMat = new THREE.Matrix4();
const _vrRestEuler = new THREE.Euler(VR_REST_PITCH, 0, 0);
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

  const weaponMats = createWeaponMaterials(track);
  const gunRigs = new Map<number, WeaponRig>();

  const getOrCreateGunRig = (gun: GunData): WeaponRig => {
    const existing = gunRigs.get(gun.id);
    if (existing && existing.weaponId === gun.weaponId) return existing;
    if (existing) {
      existing.root.removeFromParent();
      gunRigs.delete(gun.id);
    }
    const created = buildWeaponRig(gun.weaponId as WeaponId, weaponMats, track);
    gunRigs.set(gun.id, created);
    return created;
  };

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

  // Held deployable visuals per VR hand (Turret, Light/Heavy Armor, Spikes)
  const buildHeldDeployableVisuals = () => {
    const lightMat = track(new THREE.MeshLambertMaterial({ color: 0x64748b, flatShading: true }));
    const heavyMat = track(new THREE.MeshLambertMaterial({ color: 0x334155, flatShading: true }));
    const heavyTrimMat = track(new THREE.MeshLambertMaterial({ color: 0xf59e0b, flatShading: true }));
    const spikeMat = track(new THREE.MeshLambertMaterial({ color: 0xcbd5e1, flatShading: true }));

    const makeSet = (): Record<DeployableId, THREE.Group> => {
      const la = new THREE.Group();
      const laPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.18, 0.035)), lightMat);
      la.add(laPlate);
      la.visible = false;

      const ha = new THREE.Group();
      const haPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.21, 0.055)), heavyMat);
      const haBand = new THREE.Mesh(track(new THREE.BoxGeometry(0.33, 0.04, 0.06)), heavyTrimMat);
      ha.add(haPlate, haBand);
      ha.visible = false;

      const sp = new THREE.Group();
      const spBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, 0.045, 0.045)), heavyMat);
      const coneGeo = track(new THREE.ConeGeometry(0.022, 0.14, 4));
      for (const sx of [-0.1, 0, 0.1]) {
        const c = new THREE.Mesh(coneGeo, spikeMat);
        c.position.set(sx, 0.08, 0);
        sp.add(c);
      }
      sp.add(spBar);
      sp.visible = false;

      const tu = new THREE.Group();
      const tuBase = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.11, 0.13, 0.055, 8)),
        heavyMat,
      );
      const tuCollar = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.1, 0.1, 0.018, 8)),
        heavyTrimMat,
      );
      tuCollar.position.y = 0.032;
      const tuArmL = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.14, 0.045)), lightMat);
      tuArmL.position.set(-0.085, 0.1, 0);
      const tuArmR = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.14, 0.045)), lightMat);
      tuArmR.position.set(0.085, 0.1, 0);
      const tuRadar = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.03, 0.02)), spikeMat);
      tuRadar.position.set(0, 0.17, 0.07);
      tu.add(tuBase, tuCollar, tuArmL, tuArmR, tuRadar);
      tu.visible = false;

      const rem = new THREE.Group();
      const remBase = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.32, 0.04, 0.22)),
        heavyMat,
      );
      const remTrim = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.33, 0.014, 0.23)),
        heavyTrimMat,
      );
      remTrim.position.y = 0.024;
      const remPadGeo = track(new THREE.CylinderGeometry(0.026, 0.028, 0.016, 10));
      for (const px of [-0.1, 0, 0.1]) {
        const p = new THREE.Mesh(remPadGeo, spikeMat);
        p.position.set(px, 0.036, -0.055);
        rem.add(p);
      }
      rem.add(remBase, remTrim);
      rem.visible = false;

      return {
        turret: tu,
        lightArmor: la,
        heavyArmor: ha,
        spikes: sp,
        attachmentRemover: rem,
        teslaCart: new THREE.Group(),
        artilleryCart: new THREE.Group(),
        spotlightCart: new THREE.Group(),
        railMap: new THREE.Group(),
        overdrive: new THREE.Group(),
      };
    };

    const leftSet = makeSet();
    const rightSet = makeSet();
    const leftRoot = new THREE.Group();
    const rightRoot = new THREE.Group();
    leftRoot.position.set(0, -0.015, -0.08);
    rightRoot.position.set(0, -0.015, -0.08);
    leftRoot.rotation.copy(_vrRestEuler);
    rightRoot.rotation.copy(_vrRestEuler);
    for (const k of [
      'turret',
      'lightArmor',
      'heavyArmor',
      'spikes',
      'attachmentRemover',
    ] as const) {
      leftRoot.add(leftSet[k]);
      rightRoot.add(rightSet[k]);
    }
    return {
      'hand-left': { root: leftRoot, meshes: leftSet },
      'hand-right': { root: rightRoot, meshes: rightSet },
    };
  };
  const heldDeployVisuals = buildHeldDeployableVisuals();

  // Held low-poly grenade / flare canister visuals per VR hand
  const throwBodyGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 0.115, 8));
  const throwBandGeo = track(new THREE.CylinderGeometry(0.039, 0.039, 0.036, 8));
  const throwCapGeo = track(new THREE.CylinderGeometry(0.024, 0.034, 0.024, 8));
  const buildThrowableMeshGroup = () => {
    const g = new THREE.Group();
    const bMat = track(
      new THREE.MeshLambertMaterial({ color: 0x334155, flatShading: true }),
    );
    const bandMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const body = new THREE.Mesh(throwBodyGeo, bMat);
    const band = new THREE.Mesh(throwBandGeo, bandMat);
    const cap = new THREE.Mesh(throwCapGeo, bMat);
    cap.position.y = 0.068;
    g.add(body, band, cap);
    g.visible = false;
    return { group: g, bodyMat: bMat, bandMat };
  };
  const heldThrowableVisuals: Record<
    HandSide,
    { group: THREE.Group; bodyMat: THREE.MeshLambertMaterial; bandMat: THREE.MeshBasicMaterial }
  > = {
    'hand-left': buildThrowableMeshGroup(),
    'hand-right': buildThrowableMeshGroup(),
  };
  heldThrowableVisuals['hand-left'].group.position.set(0, -0.02, -0.04);
  heldThrowableVisuals['hand-right'].group.position.set(0, -0.02, -0.04);

  // --- Shared Crate Visual Factory (used for both 10 side-shelf slots and held boxes in hand) ---
  const crateBoxGeo = track(new THREE.BoxGeometry(0.22, 0.165, 0.22));
  const crateStripeGeo = track(new THREE.BoxGeometry(0.226, 0.028, 0.226));
  const crateClaspGeo = track(new THREE.BoxGeometry(0.072, 0.048, 0.018));
  const crateClaspMat = track(
    new THREE.MeshLambertMaterial({ color: 0xd4a443, flatShading: true }),
  );
  const crateSignGeo = track(new THREE.PlaneGeometry(0.205, 0.084));

  interface CrateVisualRef {
    group: THREE.Group;
    bodyMat: THREE.MeshLambertMaterial;
    stripe: THREE.Mesh;
    stripeMat: THREE.MeshBasicMaterial;
    clasp: THREE.Mesh;
    machineParts: THREE.Group;
    machineLedMat: THREE.MeshBasicMaterial;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    tex: THREE.CanvasTexture;
    lastSig: string;
  }

  const buildCrateVisual = (doubleSidedSign: boolean): CrateVisualRef => {
    const group = new THREE.Group();
    const bodyMat = track(
      new THREE.MeshLambertMaterial({ color: 0x4a5b3c, flatShading: true }),
    );
    const body = new THREE.Mesh(crateBoxGeo, bodyMat);
    body.position.y = 0.0825;
    group.add(body);

    const stripeMat = track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    const stripe = new THREE.Mesh(crateStripeGeo, stripeMat);
    stripe.position.y = 0.138;
    group.add(stripe);

    const clasp = new THREE.Mesh(crateClaspGeo, crateClaspMat);
    clasp.position.set(0, 0.105, -0.114);
    group.add(clasp);

    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 80;
    const ctx = canvas.getContext('2d')!;
    const tex = track(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    const signMat = track(new THREE.MeshBasicMaterial({ map: tex }));

    const frontSign = new THREE.Mesh(crateSignGeo, signMat);
    frontSign.position.set(0, 0.072, -0.116);
    frontSign.rotation.y = Math.PI;
    group.add(frontSign);

    if (doubleSidedSign) {
      const backSign = new THREE.Mesh(crateSignGeo, signMat);
      backSign.position.set(0, 0.072, 0.116);
      group.add(backSign);
    }

    // Industrial Machine add-on housing (shown only when isMachine === true)
    const machineParts = new THREE.Group();
    const machDarkMat = track(
      new THREE.MeshLambertMaterial({ color: 0x0f172a, flatShading: true }),
    );
    const machTrimMat = track(
      new THREE.MeshLambertMaterial({ color: 0x334155, flatShading: true }),
    );
    const machineLedMat = track(new THREE.MeshBasicMaterial({ color: 0x34d399 }));
    const hopperBase = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.18, 0.038, 0.14)),
      machDarkMat,
    );
    hopperBase.position.set(0, 0.184, 0);
    const hopperRim = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.21, 0.018, 0.17)),
      machTrimMat,
    );
    hopperRim.position.set(0, 0.205, 0);
    const ventL = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.022, 0.11, 0.17)),
      machDarkMat,
    );
    ventL.position.set(-0.158, 0.088, 0);
    const ventR = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.022, 0.11, 0.17)),
      machDarkMat,
    );
    ventR.position.set(0.158, 0.088, 0);
    const ledFront = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.22, 0.022, 0.016)),
      machineLedMat,
    );
    ledFront.position.set(0, 0.148, -0.115);
    machineParts.add(hopperBase, hopperRim, ventL, ventR, ledFront);
    if (doubleSidedSign) {
      const ledBack = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.22, 0.022, 0.016)),
        machineLedMat,
      );
      ledBack.position.set(0, 0.148, 0.115);
      machineParts.add(ledBack);
    }
    machineParts.visible = false;
    group.add(machineParts);

    group.visible = false;
    return {
      group,
      bodyMat,
      stripe,
      stripeMat,
      clasp,
      machineParts,
      machineLedMat,
      canvas,
      ctx,
      tex,
      lastSig: '',
    };
  };

  const paintCrateVisual = (
    cv: CrateVisualRef,
    kind: 'ammo' | 'throwable',
    id: AmmoTypeId | ThrowableId,
    amount: number,
    large = false,
    baseScale = 1,
    isMachine = false,
  ) => {
    const sig = `${kind}:${id}:${amount}:${large ? 1 : 0}:${baseScale}:${isMachine ? 1 : 0}`;
    if (cv.lastSig === sig) return;
    cv.lastSig = sig;
    const isAmmo = kind === 'ammo';
    const ammoCfg = isAmmo ? AMMO_TYPES[id as AmmoTypeId] : null;
    const thrCfg = !isAmmo ? THROWABLES[id as ThrowableId] : null;
    const accentHex = ammoCfg ? ammoCfg.bulletColor : thrCfg!.color;
    const crateHex = ammoCfg ? ammoCfg.crateColor : thrCfg!.crateColor;
    const shortBase = ammoCfg ? ammoCfg.shortLabel : `GRN ${thrCfg!.shortLabel}`;
    const shortText = isMachine
      ? `${ammoCfg ? ammoCfg.shortLabel : thrCfg!.shortLabel} MACH`
      : large
        ? `${shortBase} XL`
        : shortBase;
    const hex = `#${accentHex.toString(16).padStart(6, '0')}`;
    const wide = large || isMachine;

    cv.group.scale.set(baseScale * (wide ? 1.38 : 1), baseScale, baseScale);
    cv.machineParts.visible = isMachine;
    cv.machineLedMat.color.setHex(accentHex);

    if (isMachine) {
      const rateText = isAmmo
        ? id === 'standard'
          ? '$1 : 2 RD'
          : '$1 : 1 RD'
        : '$20 : 1 GRN';
      cv.bodyMat.color.setHex(crateHex);
      cv.stripe.visible = false;
      cv.clasp.visible = false;

      cv.ctx.fillStyle = '#070b14';
      cv.ctx.fillRect(0, 0, 192, 80);
      cv.ctx.strokeStyle = hex;
      cv.ctx.lineWidth = 7;
      cv.ctx.strokeRect(3, 3, 186, 74);
      cv.ctx.fillStyle = hex;
      cv.ctx.font = 'bold 22px monospace';
      cv.ctx.textAlign = 'center';
      cv.ctx.fillText(shortText, 96, 30);
      cv.ctx.fillStyle = '#fde047';
      cv.ctx.font = 'bold 24px monospace';
      cv.ctx.fillText(rateText, 96, 62);
      cv.tex.needsUpdate = true;
      return;
    }

    cv.bodyMat.color.setHex(amount > 0 ? crateHex : 0x1e2430);
    cv.stripe.visible = !isAmmo;
    cv.stripeMat.color.setHex(accentHex);
    cv.clasp.visible = isAmmo;

    cv.ctx.fillStyle = amount > 0 ? '#0f172a' : '#111827';
    cv.ctx.fillRect(0, 0, 192, 80);
    cv.ctx.strokeStyle = amount > 0 ? (large ? '#f59e0b' : hex) : '#334155';
    cv.ctx.lineWidth = large ? 7 : 6;
    cv.ctx.strokeRect(3, 3, 186, 74);
    cv.ctx.fillStyle = amount > 0 ? hex : '#475569';
    cv.ctx.font = isAmmo
      ? large
        ? 'bold 23px monospace'
        : 'bold 26px monospace'
      : large
        ? 'bold 20px monospace'
        : 'bold 23px monospace';
    cv.ctx.textAlign = 'center';
    cv.ctx.fillText(shortText, 96, 33);
    cv.ctx.fillStyle = amount > 0 ? '#f8fafc' : '#64748b';
    cv.ctx.font = 'bold 26px monospace';
    cv.ctx.fillText(
      amount > 0 ? (isAmmo ? `${amount}` : `x${amount}`) : 'EMPTY',
      96,
      65,
    );
    cv.tex.needsUpdate = true;
  };

  // --- Reusable Uniform-Color Attachment Puck Sets (zero rarity-dependent coloring) ---
  const buildAttachmentPuckSet = (): {
    root: THREE.Group;
    meshes: Record<AttachmentId, THREE.Group>;
  } => {
    const root = new THREE.Group();
    const meshes = {} as Record<AttachmentId, THREE.Group>;
    for (const id of ATTACHMENT_ORDER) {
      const m = buildAttachmentPuckMesh(id, weaponMats, track);
      m.visible = false;
      root.add(m);
      meshes[id] = m;
    }
    root.visible = false;
    return { root, meshes };
  };

  const setPuckSet = (
    set: { root: THREE.Group; meshes: Record<AttachmentId, THREE.Group> },
    id: AttachmentId | null,
  ) => {
    set.root.visible = Boolean(id);
    if (!id) return;
    for (const k of ATTACHMENT_ORDER) {
      set.meshes[k].visible = k === id;
    }
  };

  const heldBoxVisuals: Record<HandSide, CrateVisualRef> = {
    'hand-left': buildCrateVisual(true),
    'hand-right': buildCrateVisual(true),
  };
  heldBoxVisuals['hand-left'].group.scale.setScalar(0.76);
  heldBoxVisuals['hand-left'].group.position.set(0, -0.05, -0.09);
  heldBoxVisuals['hand-right'].group.scale.setScalar(0.76);
  heldBoxVisuals['hand-right'].group.position.set(0, -0.05, -0.09);

  const heldAttachmentVisuals: Record<
    HandSide,
    { root: THREE.Group; meshes: Record<AttachmentId, THREE.Group> }
  > = {
    'hand-left': buildAttachmentPuckSet(),
    'hand-right': buildAttachmentPuckSet(),
  };
  heldAttachmentVisuals['hand-left'].root.position.set(0, -0.015, -0.055);
  heldAttachmentVisuals['hand-right'].root.position.set(0, -0.015, -0.055);

  const shelfSlotVisuals = Array.from({ length: SIDE_SHELF_SLOT_COUNT }, () => {
    const crate = buildCrateVisual(true);
    const puck = buildAttachmentPuckSet();
    const topGrenade = buildThrowableMeshGroup();
    topGrenade.group.position.set(0, 0.225, 0);
    return { crate, puck, topGrenade };
  });

  const artilleryBoxVisual = {
    bottomCrate: buildCrateVisual(true),
    topCrate: buildCrateVisual(true),
    topGrenade: buildThrowableMeshGroup(),
  };
  artilleryBoxVisual.topCrate.group.position.set(0, 0.165, 0);
  artilleryBoxVisual.topGrenade.group.position.set(0, 0.225, 0);

  const removerPadVisuals = Array.from({ length: REMOVER_PAD_COUNT }, () =>
    buildAttachmentPuckSet(),
  );
  const scrapAttachmentVisual = buildAttachmentPuckSet();

  // Per-hand yellow shop pointer rays (stay active even when weapons are holstered!)
  const handPointerGeo = track(new THREE.BoxGeometry(0.0036, 0.0036, 1));
  const handPointerDotGeo = track(new THREE.BoxGeometry(0.02, 0.02, 0.02));
  const handPointerMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  const handPointerDotMat = track(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  const handPointers: Record<
    HandSide,
    { pivot: THREE.Group; beam: THREE.Mesh; dot: THREE.Mesh }
  > = {
    'hand-left': {
      pivot: new THREE.Group(),
      beam: new THREE.Mesh(handPointerGeo, handPointerMat),
      dot: new THREE.Mesh(handPointerDotGeo, handPointerDotMat),
    },
    'hand-right': {
      pivot: new THREE.Group(),
      beam: new THREE.Mesh(handPointerGeo, handPointerMat),
      dot: new THREE.Mesh(handPointerDotGeo, handPointerDotMat),
    },
  };
  for (const h of ['hand-left', 'hand-right'] as const) {
    // Match held weapon barrel position & tilt (-0.22 rad) so yellow trader line aligns with weapon laser
    handPointers[h].pivot.position.set(0, -0.015, -0.03);
    handPointers[h].pivot.rotation.copy(_vrRestEuler);
    handPointers[h].pivot.add(handPointers[h].beam);
    handPointers[h].pivot.add(handPointers[h].dot);
    handPointers[h].beam.visible = false;
    handPointers[h].dot.visible = false;
  }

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
  const frontPositions: Array<{
    slot: BeltMagSlot;
    x: number;
    z: number;
    rotY: number;
  }> = [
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

  // Grenade visuals perched directly in each belt slot when occupied by a throwable
  const beltThrowableVisuals: Record<
    BeltMagSlot,
    { group: THREE.Group; bodyMat: THREE.MeshLambertMaterial; bandMat: THREE.MeshBasicMaterial }
  > = {
    'belt-0': buildThrowableMeshGroup(),
    'belt-1': buildThrowableMeshGroup(),
    'belt-2': buildThrowableMeshGroup(),
  };
  for (const bs of beltSlots) {
    const bt = beltThrowableVisuals[bs.slot];
    bt.group.position.set(0, 0.032, 0);
    bs.anchor.add(bt.group);
  }

  const holsterSlots: HolsterSlotRefs[] = [];
  const holsterDefs: Array<{ slot: HolsterSlot; x: number; rotZ: number }> = [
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

  // --- Magazine Visual Meshes (20 = 2x, 30 = 3x, 50 = single drum, 100 = double drum) ---
  const magVisuals = new Map<number, MagVisual>();
  const magBulletGeo = track(new THREE.BoxGeometry(0.016, 0.012, 0.024));
  const magSingleDrumGeo = track(new THREE.CylinderGeometry(0.044, 0.044, 0.044, 14));
  const magSingleDrumRimGeo = track(new THREE.CylinderGeometry(0.048, 0.048, 0.01, 14));
  const magDoubleDrumGeo = track(new THREE.CylinderGeometry(0.039, 0.039, 0.042, 12));

  const magMetalMat = track(
    new THREE.MeshLambertMaterial({ color: 0x3b4354, flatShading: true }),
  );
  const magDrumMat = track(
    new THREE.MeshLambertMaterial({ color: 0x2a3140, flatShading: true }),
  );
  const magBaseMat = track(
    new THREE.MeshLambertMaterial({ color: 0x1b202b, flatShading: true }),
  );

  const rackGunIds = new Set<number>();
  const scrapGunIds = new Set<number>();
  const removerGunIds = new Set<number>();

  const getOrCreateMagVisual = (id: number, capacity: MagCapacity): MagVisual => {
    const existing = magVisuals.get(id);
    if (existing && existing.capacity === capacity) return existing;
    if (existing) {
      existing.group.removeFromParent();
      magVisuals.delete(id);
    }

    const group = new THREE.Group();
    const topBulletMat = track(
      new THREE.MeshBasicMaterial({ color: AMMO_TYPES.standard.bulletColor }),
    );
    const topBullet = new THREE.Mesh(magBulletGeo, topBulletMat);
    topBullet.position.set(0, 0.047, -0.002);

    // Base 10-rd visual height reference = 0.072m -> 20-rd = 0.144m (2x), 30-rd = 0.216m (3x)
    let bodyH = 0.072;
    let bodyW = 0.025;
    let bodyD = 0.036;
    if (capacity === 20) {
      bodyH = 0.144;
    } else if (capacity === 30) {
      bodyH = 0.216;
      bodyW = 0.026;
      bodyD = 0.038;
    } else if (capacity === 50 || capacity === 100 || capacity === 200) {
      bodyH = 0.082;
      bodyW = 0.026;
      bodyD = 0.036;
    }

    const bodyCenterY = 0.044 - bodyH * 0.5;
    const body = new THREE.Mesh(
      track(new THREE.BoxGeometry(bodyW, bodyH, bodyD)),
      magMetalMat,
    );
    body.position.y = bodyCenterY;
    group.add(body, topBullet);

    let fillTopY = 0.036;
    let fillFullHeight = Math.max(0.048, bodyH - 0.018);
    let fillZ = bodyD * 0.5 + 0.002;

    if (capacity === 10 || capacity === 20 || capacity === 30) {
      const base = new THREE.Mesh(
        track(new THREE.BoxGeometry(bodyW + 0.008, 0.014, bodyD + 0.008)),
        magBaseMat,
      );
      base.position.y = 0.044 - bodyH - 0.005;
      group.add(base);
    } else if (capacity === 50) {
      // Single centered cylindrical drum mag
      const drum = new THREE.Mesh(magSingleDrumGeo, magDrumMat);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(0, -0.068, 0);
      const rim = new THREE.Mesh(magSingleDrumRimGeo, magBaseMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, -0.068, 0.018);
      group.add(drum, rim);
      // Keep entire bar on the exposed front face of the drum (below gun magwell collar)
      fillTopY = -0.032;
      fillFullHeight = 0.072;
      fillZ = 0.028;
    } else if (capacity === 100) {
      // 100-rd double saddle drum mag
      for (const dx of [-0.035, 0.035]) {
        const drum = new THREE.Mesh(magDoubleDrumGeo, magDrumMat);
        drum.rotation.x = Math.PI / 2;
        drum.position.set(dx, -0.068, 0);
        group.add(drum);
      }
      const bridge = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.056, 0.028, 0.04)),
        magBaseMat,
      );
      bridge.position.set(0, -0.046, 0);
      group.add(bridge);
      // Keep entire bar on the exposed front face of the double drum (below gun magwell collar)
      fillTopY = -0.035;
      fillFullHeight = 0.068;
      fillZ = 0.025;
    } else {
      // 200-rd heavy steel belt box styled cleanly to match the 10/20/30/50/100 magazines
      const box = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.112, 0.094, 0.076)),
        magDrumMat,
      );
      box.position.set(0, -0.08, 0);
      const basePlate = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.12, 0.016, 0.084)),
        magBaseMat,
      );
      basePlate.position.set(0, -0.128, 0);
      const topCollar = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.118, 0.015, 0.082)),
        magMetalMat,
      );
      topCollar.position.set(0, -0.034, 0);
      const sideRibGeo = track(new THREE.BoxGeometry(0.014, 0.072, 0.08));
      for (const rx of [-0.042, 0.042]) {
        const rib = new THREE.Mesh(sideRibGeo, magBaseMat);
        rib.position.set(rx, -0.08, 0);
        group.add(rib);
      }
      // Sleek dark metallic side feed chute leading from box up to the receiver
      const feedChute = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.026, 0.068, 0.022)),
        magMetalMat,
      );
      feedChute.position.set(0.044, -0.008, 0);
      feedChute.rotation.z = 0.34;
      group.add(box, basePlate, topCollar, feedChute);

      // Keep 100% of the 200-rd gauge on the exposed front face of the belt box
      // so remaining top rounds are never buried inside the minigun feed collar
      fillTopY = -0.04;
      fillFullHeight = 0.08;
      fillZ = 0.043;
    }

    // Dark recessed gauge backing so empty lower space is clearly readable when draining bottom-up
    const barW = capacity >= 200 ? 0.013 : capacity >= 50 ? 0.011 : 0.009;
    const backing = new THREE.Mesh(
      track(new THREE.BoxGeometry(barW + 0.004, fillFullHeight + 0.004, 0.004)),
      track(new THREE.MeshBasicMaterial({ color: 0x0f172a })),
    );
    backing.position.set(0, fillTopY - fillFullHeight * 0.5, fillZ - 0.0025);
    group.add(backing);

    const segGeo = track(new THREE.BoxGeometry(barW, 1, 0.009));
    const fillBars: THREE.Mesh[] = [];
    const fillMats: THREE.MeshBasicMaterial[] = [];
    for (let si = 0; si < MAX_MAG_BAR_SEGMENTS; si++) {
      const mat = track(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      const bar = new THREE.Mesh(segGeo, mat);
      bar.position.set(0, fillTopY - fillFullHeight * 0.5, fillZ);
      bar.visible = si === 0;
      group.add(bar);
      fillBars.push(bar);
      fillMats.push(mat);
    }

    const visual: MagVisual = {
      capacity,
      group,
      fillBars,
      fillMats,
      fillTopY,
      fillFullHeight,
      topBullet,
      topBulletMat,
    };
    magVisuals.set(id, visual);
    return visual;
  };

  // --- Pooled Hitscan Tracers ---
  const tracerPool: TracerSlot[] = [];
  const tracerGeo = track(new THREE.BoxGeometry(0.014, 0.014, 1));
  for (let i = 0; i < 18; i++) {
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
  for (let i = 0; i < 36; i++) {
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

  // --- Pooled Bayonet Slash Arcs (crisp low-poly crescent hit feedback) ---
  const slashPool: SlashSlot[] = [];
  const slashGeo = track(new THREE.RingGeometry(0.18, 0.34, 12, 1, -0.95, 1.9));
  for (let i = 0; i < 6; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthTest: false,
      }),
    );
    const mesh = new THREE.Mesh(slashGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 15;
    scene.add(mesh);
    slashPool.push({ mesh, mat, life: 0, maxLife: 0.18 });
  }
  let nextSlashIdx = 0;

  let mode: 'desktop' | 'vr' = 'desktop';
  let desktopCameraRef: THREE.Camera | null = null;
  let activeDesktopGunId: number | null = null;
  let leftControllerRef: THREE.Object3D | null = null;
  let rightControllerRef: THREE.Object3D | null = null;
  let beltYaw = 0;
  let beltInitialized = false;
  const handShakeTimers: Record<HandSide, number> = {
    'hand-left': 0,
    'hand-right': 0,
  };

  return {
    beltGroup,
    beltSlots,
    holsterSlots,

    attachToDesktopCamera(camera: THREE.Camera) {
      mode = 'desktop';
      desktopCameraRef = camera;
      beltGroup.visible = false;
      leftHandGlove.visible = false;
      rightHandGlove.visible = false;
      for (const h of ['hand-left', 'hand-right'] as const) {
        handPointers[h].beam.visible = false;
        handPointers[h].dot.visible = false;
      }
      for (const b of beltSlots) b.ring.visible = false;
      for (const h of holsterSlots) h.ring.visible = false;
      for (const rig of gunRigs.values()) {
        rig.laserBeam.visible = false;
        rig.laserDot.visible = false;
        rig.magWellRing.visible = false;
      }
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
        leftCtrl.add(heldDeployVisuals['hand-left'].root);
        leftCtrl.add(heldThrowableVisuals['hand-left'].group);
        leftCtrl.add(heldBoxVisuals['hand-left'].group);
        leftCtrl.add(heldAttachmentVisuals['hand-left'].root);
        leftCtrl.add(handPointers['hand-left'].pivot);
      }
      if (rightCtrl) {
        rightCtrl.add(rightHandGlove);
        rightCtrl.add(rightHandMagAnchor);
        rightCtrl.add(heldDeployVisuals['hand-right'].root);
        rightCtrl.add(heldThrowableVisuals['hand-right'].group);
        rightCtrl.add(heldBoxVisuals['hand-right'].group);
        rightCtrl.add(heldAttachmentVisuals['hand-right'].root);
        rightCtrl.add(handPointers['hand-right'].pivot);
      }
    },

    getHandWorldPosition(hand: HandSide, out: THREE.Vector3): boolean {
      const ctrl = hand === 'hand-left' ? leftControllerRef : rightControllerRef;
      if (!ctrl) return false;
      ctrl.updateMatrixWorld(true);
      out.setFromMatrixPosition(ctrl.matrixWorld);
      return true;
    },

    getHandWorldPose(
      hand: HandSide,
      outPos: THREE.Vector3,
      outQuat: THREE.Quaternion,
    ): boolean {
      const ctrl = hand === 'hand-left' ? leftControllerRef : rightControllerRef;
      if (!ctrl) return false;
      ctrl.updateMatrixWorld(true);
      ctrl.getWorldPosition(outPos);
      ctrl.getWorldQuaternion(outQuat);
      return true;
    },

    isControllerHoldingGun(ctrl: THREE.Object3D): boolean {
      for (const rig of gunRigs.values()) {
        if (rig.root.parent === ctrl) return true;
      }
      return false;
    },

    getMagWellWorldPosition(gunId: number, out: THREE.Vector3): boolean {
      const rig = gunRigs.get(gunId);
      if (!rig) return false;
      rig.root.updateWorldMatrix(true, false);
      rig.magWellPoint.getWorldPosition(out);
      return true;
    },

    setMagWellHighlight(gunId: number | null, canInsert: boolean) {
      for (const [id, rig] of gunRigs.entries()) {
        const active = gunId === id;
        rig.magWellRing.visible = active;
        if (active) {
          rig.magWellMat.color.setHex(canInsert ? 0x34d399 : 0xfbbf24);
        }
      }
    },

    setBeltSlotHighlight(slot: BeltMagSlot, active: boolean, colorHex = 0x34d399) {
      const found = beltSlots.find((b) => b.slot === slot);
      if (!found) return;
      found.ring.visible = active;
      if (active) {
        found.ringMat.color.setHex(colorHex);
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

    getMuzzleRay(
      gunId: number,
      outOrigin: THREE.Vector3,
      outDir: THREE.Vector3,
    ): boolean {
      const rig = gunRigs.get(gunId);
      if (!rig) return false;
      const parent = rig.root.parent;
      if (parent) parent.updateMatrixWorld(true);
      else rig.root.updateMatrixWorld(true);

      rig.muzzlePoint.getWorldPosition(outOrigin);
      if (mode === 'vr' && parent) {
        _rotMat.extractRotation(parent.matrixWorld);
        outDir.set(0, 0, -1).applyEuler(_vrRestEuler).applyMatrix4(_rotMat).normalize();
      } else {
        _rotMat.extractRotation(rig.muzzlePoint.matrixWorld);
        outDir.set(0, 0, -1).applyMatrix4(_rotMat).normalize();
      }
      return true;
    },

    getMuzzleWorldPosition(gunId: number, out: THREE.Vector3): boolean {
      const rig = gunRigs.get(gunId);
      if (!rig) return false;
      rig.muzzlePoint.getWorldPosition(out);
      return true;
    },

    getBayonetTipWorldPosition(gunId: number, out: THREE.Vector3): boolean {
      const rig = gunRigs.get(gunId);
      if (!rig) return false;
      rig.root.updateWorldMatrix(true, true);
      rig.bayonetTip.getWorldPosition(out);
      return true;
    },

    getThrowableHandRay(
      hand: HandSide,
      outOrigin: THREE.Vector3,
      outDir: THREE.Vector3,
    ): boolean {
      const ctrl = hand === 'hand-left' ? leftControllerRef : rightControllerRef;
      if (!ctrl) return false;
      ctrl.updateWorldMatrix(true, false);
      outOrigin.setFromMatrixPosition(ctrl.matrixWorld);
      _rotMat.extractRotation(ctrl.matrixWorld);
      outDir.set(0, 0, -1).applyEuler(_vrRestEuler).applyMatrix4(_rotMat).normalize();
      return true;
    },

    getActiveScopeTarget(state, camera, outOrigin, outQuat) {
      let bestGunId = -1;
      let bestRig: WeaponRig | null = null;
      let bestDist = Infinity;
      camera.getWorldPosition(_headPos);

      for (const gun of state.guns) {
        if (gun.weaponId !== 'sniper' || !gun.hasReflex) continue;
        const held = state.inVR
          ? gun.location === 'hand-left' || gun.location === 'hand-right'
          : gun.id === state.activeGunId;
        if (!held) continue;
        const rig = gunRigs.get(gun.id);
        if (!rig || !rig.scopeObjective || !rig.scopeLensMat || !rig.root.visible) {
          continue;
        }
        rig.scopeObjective.getWorldPosition(_mid);
        const dist = _mid.distanceTo(_headPos);
        if (state.inVR && dist > 0.92) continue;
        if (dist < bestDist) {
          bestDist = dist;
          bestGunId = gun.id;
          bestRig = rig;
        }
      }

      if (!bestRig || !bestRig.scopeObjective || !bestRig.scopeLensMat) {
        return null;
      }
      bestRig.scopeObjective.getWorldPosition(outOrigin);
      bestRig.scopeObjective.getWorldQuaternion(outQuat);
      const targetRig = bestRig;
      const targetLensMat = bestRig.scopeLensMat;
      return {
        gunId: bestGunId,
        lensMat: targetLensMat,
        setVisible(v: boolean) {
          targetRig.root.visible = v;
        },
      };
    },

    setLaserDistance(
      gunId: number | null,
      dist: number | null,
      modeColor: 'shop' | 'combat' = 'combat',
    ) {
      if (gunId === null) {
        for (const rig of gunRigs.values()) {
          rig.laserBeam.visible = false;
          rig.laserDot.visible = false;
        }
        return;
      }
      const rig = gunRigs.get(gunId);
      if (!rig) return;
      if (
        dist === null ||
        rackGunIds.has(gunId) ||
        scrapGunIds.has(gunId) ||
        removerGunIds.has(gunId)
      ) {
        rig.laserBeam.visible = false;
        rig.laserDot.visible = false;
        return;
      }
      const maxLen = modeColor === 'combat' ? 48 : 12;
      const len = Math.max(0.2, Math.min(maxLen, dist));
      if (modeColor === 'combat') {
        rig.laserMat.color.setHex(0xef4444);
        rig.laserMat.opacity = 0.68;
        rig.laserDotMat.color.setHex(0xff4d4d);
      } else {
        rig.laserMat.color.setHex(0xfbbf24);
        rig.laserMat.opacity = 0.52;
        rig.laserDotMat.color.setHex(0xfef08a);
      }
      rig.laserBeam.visible = true;
      rig.laserBeam.scale.set(1, 1, len);
      rig.laserBeam.position.set(
        0,
        rig.laserOriginY,
        rig.laserOriginZ - len * 0.5,
      );
      rig.laserDot.visible = true;
      rig.laserDot.position.set(0, rig.laserOriginY, rig.laserOriginZ - len);
    },

    setHandPointer(hand: HandSide, dist: number | null) {
      const ptr = handPointers[hand];
      const ctrl = hand === 'hand-left' ? leftControllerRef : rightControllerRef;
      if (!ctrl || dist === null) {
        ptr.beam.visible = false;
        ptr.dot.visible = false;
        return;
      }
      const len = Math.max(0.15, Math.min(12, dist));
      ptr.beam.visible = true;
      ptr.beam.scale.set(1, 1, len);
      ptr.beam.position.set(0, 0, -len * 0.5);
      ptr.dot.visible = true;
      ptr.dot.position.set(0, 0, -len);
    },

    triggerRecoilAndFlash(gunId: number) {
      const rig = gunRigs.get(gunId);
      if (!rig) return;
      rig.flashTimer = 0.048;
      rig.recoilKick = 1.0;
      rig.slideKick = 0.045;
      rig.flashGroup.visible = true;
      rig.flashGroup.rotation.z = Math.random() * Math.PI * 2;
      if (rig.cylinderGroup) {
        rig.cylinderGroup.rotation.z += Math.PI / 3;
      }
      const s = 0.85 + Math.random() * 0.45;
      rig.flashGroup.scale.set(s, s, s);
    },

    triggerBayonetJab(gunId: number) {
      const rig = gunRigs.get(gunId);
      if (!rig) return;
      rig.jabKick = 1.0;
    },

    triggerHandShake(hand: HandSide) {
      handShakeTimers[hand] = 0.34;
    },

    spawnTracer(
      start: THREE.Vector3,
      end: THREE.Vector3,
      isHeadshot: boolean,
      colorHex?: number,
    ) {
      const slot = tracerPool[nextTracerIdx];
      nextTracerIdx = (nextTracerIdx + 1) % tracerPool.length;

      _dir.subVectors(end, start);
      const len = Math.max(0.1, _dir.length());
      _mid.addVectors(start, end).multiplyScalar(0.5);

      slot.mesh.position.copy(_mid);
      slot.mesh.lookAt(end);
      slot.mesh.scale.set(isHeadshot ? 1.55 : 1, isHeadshot ? 1.55 : 1, len);
      slot.mat.color.setHex(
        colorHex ?? (isHeadshot ? 0xffef62 : COLORS.tracer),
      );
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

    spawnSlashArc(pos: THREE.Vector3, viewerPos: THREE.Vector3, isHead: boolean) {
      const slot = slashPool[nextSlashIdx];
      nextSlashIdx = (nextSlashIdx + 1) % slashPool.length;
      slot.mesh.position.copy(pos);
      slot.mesh.lookAt(viewerPos);
      slot.mesh.rotation.z += (Math.random() - 0.5) * 1.1;
      slot.mesh.scale.setScalar(0.8);
      slot.mat.color.setHex(isHead ? 0xfacc15 : 0xf8fafc);
      slot.mat.opacity = 0.98;
      slot.life = slot.maxLife;
      slot.mesh.visible = true;
    },

    syncEquipmentAndBelt(
      dt: number,
      state: GameState,
      camera: THREE.Camera,
      sideShelfAnchors: THREE.Object3D[],
      scrapAnchor: THREE.Object3D,
      rackAnchors: Record<RackSlot, THREE.Object3D>,
      turretMounts: Record<PedestalId, THREE.Object3D>,
      removerGunAnchor: THREE.Object3D,
      removerPadAnchors: THREE.Object3D[],
      artillerySlotAnchor?: THREE.Object3D,
    ) {
      desktopCameraRef = camera;

      // Sync side-shelf crates, top grabbable grenades & loose uniform-color attachment pucks
      for (let i = 0; i < sideShelfAnchors.length && i < shelfSlotVisuals.length; i++) {
        const anchor = sideShelfAnchors[i];
        const vis = shelfSlotVisuals[i];
        if (vis.crate.group.parent !== anchor) {
          anchor.add(vis.crate.group);
          vis.crate.group.position.set(0, 0, 0);
        }
        if (vis.puck.root.parent !== anchor) {
          anchor.add(vis.puck.root);
          vis.puck.root.position.set(0, 0, 0);
        }
        if (vis.topGrenade.group.parent !== anchor) {
          anchor.add(vis.topGrenade.group);
          vis.topGrenade.group.position.set(0, 0.225, 0);
        }
        const item = state.sideShelfSlots[i];
        if (!item) {
          vis.crate.group.visible = false;
          vis.topGrenade.group.visible = false;
          setPuckSet(vis.puck, null);
        } else if (item.kind === 'attachment') {
          vis.crate.group.visible = false;
          vis.topGrenade.group.visible = false;
          setPuckSet(vis.puck, item.id);
        } else {
          setPuckSet(vis.puck, null);
          vis.crate.group.visible = true;
          paintCrateVisual(
            vis.crate,
            item.kind,
            item.id,
            item.amount,
            Boolean(item.large),
            1,
            Boolean(item.isMachine),
          );
          if (item.kind === 'throwable' && (item.isMachine || item.amount > 0)) {
            const tCfg = THROWABLES[item.id];
            vis.topGrenade.group.visible = true;
            vis.topGrenade.group.position.set(0, item.isMachine ? 0.255 : 0.225, 0);
            vis.topGrenade.bodyMat.color.setHex(tCfg.crateColor);
            vis.topGrenade.bandMat.color.setHex(tCfg.color);
          } else {
            vis.topGrenade.group.visible = false;
          }
        }
      }

      // Sync rear-right Artillery grenade-box slot (1 crate, or 2 stacked when > 1 crate worth)
      if (artillerySlotAnchor) {
        if (artilleryBoxVisual.bottomCrate.group.parent !== artillerySlotAnchor) {
          artillerySlotAnchor.add(artilleryBoxVisual.bottomCrate.group);
          artilleryBoxVisual.bottomCrate.group.position.set(0, 0, 0);
        }
        if (artilleryBoxVisual.topCrate.group.parent !== artillerySlotAnchor) {
          artillerySlotAnchor.add(artilleryBoxVisual.topCrate.group);
          artilleryBoxVisual.topCrate.group.position.set(0, 0.165, 0);
        }
        if (artilleryBoxVisual.topGrenade.group.parent !== artillerySlotAnchor) {
          artillerySlotAnchor.add(artilleryBoxVisual.topGrenade.group);
        }
        const ab = state.artilleryBox;
        if (!ab || (!ab.isMachine && ab.amount <= 0)) {
          artilleryBoxVisual.bottomCrate.group.visible = false;
          artilleryBoxVisual.topCrate.group.visible = false;
          artilleryBoxVisual.topGrenade.group.visible = false;
        } else {
          const tCfg = THROWABLES[ab.id];
          if (ab.isMachine) {
            artilleryBoxVisual.bottomCrate.group.visible = true;
            paintCrateVisual(
              artilleryBoxVisual.bottomCrate,
              'throwable',
              ab.id,
              1,
              true,
              1,
              true,
            );
            artilleryBoxVisual.topCrate.group.visible = false;
            artilleryBoxVisual.topGrenade.group.position.set(0, 0.255, 0);
          } else {
            const perCrate = tCfg.crateCount;
            const isStacked = ab.amount > perCrate;
            const bottomAmt = isStacked ? perCrate : ab.amount;
            const topAmt = isStacked ? ab.amount - perCrate : 0;
            artilleryBoxVisual.bottomCrate.group.visible = true;
            paintCrateVisual(artilleryBoxVisual.bottomCrate, 'throwable', ab.id, bottomAmt);
            if (isStacked) {
              artilleryBoxVisual.topCrate.group.visible = true;
              paintCrateVisual(artilleryBoxVisual.topCrate, 'throwable', ab.id, topAmt);
              artilleryBoxVisual.topGrenade.group.position.set(0, 0.165 + 0.225, 0);
            } else {
              artilleryBoxVisual.topCrate.group.visible = false;
              artilleryBoxVisual.topGrenade.group.position.set(0, 0.225, 0);
            }
          }
          artilleryBoxVisual.topGrenade.group.visible = true;
          artilleryBoxVisual.topGrenade.bodyMat.color.setHex(tCfg.crateColor);
          artilleryBoxVisual.topGrenade.bandMat.color.setHex(tCfg.color);
        }
      }

      // Sync Attachment Remover pad pucks
      for (let i = 0; i < removerPadAnchors.length && i < removerPadVisuals.length; i++) {
        const padAnchor = removerPadAnchors[i];
        const pv = removerPadVisuals[i];
        if (pv.root.parent !== padAnchor) {
          padAnchor.add(pv.root);
          pv.root.position.set(0, 0, 0);
        }
        const attId = state.hasAttachmentRemover ? state.removerAttachments[i] : null;
        setPuckSet(pv, attId ?? null);
      }

      // Sync Scrap tray loose attachment puck
      if (scrapAttachmentVisual.root.parent !== scrapAnchor) {
        scrapAnchor.add(scrapAttachmentVisual.root);
        scrapAttachmentVisual.root.position.set(0, -0.05, 0);
      }
      setPuckSet(scrapAttachmentVisual, state.scrapAttachment ?? null);

      // Remove stale gun rigs / magazine visuals
      const activeGunIds = new Set(state.guns.map((g) => g.id));
      for (const [id, rig] of gunRigs.entries()) {
        if (!activeGunIds.has(id)) {
          rig.root.removeFromParent();
          gunRigs.delete(id);
        }
      }
      const activeMagIds = new Set(state.magazines.map((m) => m.id));
      for (const [id, mv] of magVisuals.entries()) {
        if (!activeMagIds.has(id)) {
          mv.group.removeFromParent();
          magVisuals.delete(id);
        }
      }

      // Sync attachments on every owned gun & turn OFF beams/cones on stored guns
      for (const gun of state.guns) {
        const rig = getOrCreateGunRig(gun);
        const sightOnly = gun.weaponId === 'revolver';
        const noBayonet = Boolean(WEAPONS[gun.weaponId].noBayonet);
        const isStored =
          isRackLocation(gun.location) ||
          gun.location === 'scrap' ||
          gun.location === 'remover';
        rig.reflexGroup.visible = gun.hasReflex;
        if (rig.hideOnSightGroup) {
          rig.hideOnSightGroup.visible = !gun.hasReflex;
        }
        rig.laserModule.visible = !sightOnly && gun.hasLaser;
        rig.flashlightGroup.visible = !sightOnly && gun.hasFlashlight;
        if (rig.flashConeMesh) {
          rig.flashConeMesh.visible = !isStored && !sightOnly && gun.hasFlashlight;
        }
        if (isStored) {
          rig.laserBeam.visible = false;
          rig.laserDot.visible = false;
        }
        rig.bayonetGroup.visible = !sightOnly && !noBayonet && gun.hasBayonet;
        rig.bayonetGroup.position.z =
          !sightOnly && gun.hasExtendedBarrel
            ? rig.bayonetBaseZ - 0.08
            : rig.bayonetBaseZ;
        rig.quickMagGroup.visible = !sightOnly && gun.hasQuickMag;
        rig.extBarrelGroup.visible = !sightOnly && gun.hasExtendedBarrel;
        const muzzleZ =
          !sightOnly && gun.hasExtendedBarrel
            ? rig.extBarrelMuzzleZ
            : rig.baseMuzzleZ;
        rig.muzzlePoint.position.z = muzzleZ;
        rig.flashGroup.position.z = muzzleZ;
      }

      if (!state.inVR) {
        mode = 'desktop';
        beltGroup.visible = false;
        leftHandGlove.visible = false;
        rightHandGlove.visible = false;

        const activeGun = getPrimaryGun(state);
        activeDesktopGunId = activeGun?.id ?? null;

        rackGunIds.clear();
        scrapGunIds.clear();
        removerGunIds.clear();
        for (const gun of state.guns) {
          const rig = getOrCreateGunRig(gun);
          if (gun.location === 'remover') {
            removerGunIds.add(gun.id);
            rig.root.visible = true;
            if (rig.root.parent !== removerGunAnchor) {
              removerGunAnchor.add(rig.root);
              rig.root.position.set(0, 0.02, 0);
              rig.root.rotation.set(0, Math.PI / 2, 0);
            }
            continue;
          }
          if (isRackLocation(gun.location)) {
            rackGunIds.add(gun.id);
            rig.root.visible = true;
            const anchor = rackAnchors[gun.location];
            if (rig.root.parent !== anchor) {
              anchor.add(rig.root);
              rig.root.position.set(0, 0.02, 0.01);
              rig.root.rotation.set(Math.PI / 2 - 0.12, 0, 0);
            }
            continue;
          }
          if (isTurretLocation(gun.location)) {
            const pid = gun.location.slice(7) as PedestalId;
            const mount = turretMounts[pid];
            rig.root.visible = true;
            if (rig.root.parent !== mount) {
              mount.add(rig.root);
              rig.root.position.set(0, 0, 0);
              rig.root.rotation.set(0, 0, 0);
            }
            if (gun.loadedMagId !== null) {
              const loaded = state.magazines.find((m) => m.id === gun.loadedMagId);
              if (loaded) {
                const mv = getOrCreateMagVisual(loaded.id, loaded.maxAmmo);
                if (mv.group.parent !== rig.magAnchor) {
                  rig.magAnchor.add(mv.group);
                  mv.group.position.set(0, 0, 0);
                  mv.group.rotation.set(0, 0, 0);
                }
                mv.group.visible = true;
                updateMagVisualFill(mv, loaded);
              }
            }
            continue;
          }

          const isCurrent = activeGun?.id === gun.id;
          rig.root.visible = isCurrent;
          if (isCurrent && rig.root.parent !== camera) {
            camera.add(rig.root);
            rig.root.position.set(0.24, -0.2, -0.4);
            rig.root.rotation.set(0, 0, 0);
          }
          if (isCurrent && gun.loadedMagId !== null) {
            const loaded = state.magazines.find((m) => m.id === gun.loadedMagId);
            if (loaded) {
              const mv = getOrCreateMagVisual(loaded.id, loaded.maxAmmo);
              if (mv.group.parent !== rig.magAnchor) {
                rig.magAnchor.add(mv.group);
                mv.group.position.set(0, 0, 0);
                mv.group.rotation.set(0, 0, 0);
              }
              mv.group.visible = true;
              updateMagVisualFill(mv, loaded);
            }
          }
        }
        return;
      }

      mode = 'vr';
      activeDesktopGunId = null;
      beltGroup.visible = true;

      // Lazy-yaw toolbelt positioning below headset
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

      let leftHasGun = false;
      let rightHasGun = false;
      const gunMagAnchors = new Map<number, THREE.Object3D>();

      rackGunIds.clear();
      scrapGunIds.clear();
      removerGunIds.clear();
      for (const gun of state.guns) {
        const rig = getOrCreateGunRig(gun);
        rig.root.visible = true;
        gunMagAnchors.set(gun.id, rig.magAnchor);

        let targetParent: THREE.Object3D | null = null;
        if (gun.location === 'hand-left') {
          targetParent = leftControllerRef;
          leftHasGun = true;
        } else if (gun.location === 'hand-right') {
          targetParent = rightControllerRef;
          rightHasGun = true;
        } else if (gun.location === 'holster-left') {
          targetParent = holsterSlots[0].anchor;
        } else if (gun.location === 'holster-right') {
          targetParent = holsterSlots[1].anchor;
        } else if (gun.location === 'scrap') {
          targetParent = scrapAnchor;
          scrapGunIds.add(gun.id);
        } else if (gun.location === 'remover') {
          targetParent = removerGunAnchor;
          removerGunIds.add(gun.id);
        } else if (isRackLocation(gun.location)) {
          targetParent = rackAnchors[gun.location];
          rackGunIds.add(gun.id);
        } else if (isTurretLocation(gun.location)) {
          const pid = gun.location.slice(7) as PedestalId;
          targetParent = turretMounts[pid];
        }

        if (targetParent && rig.root.parent !== targetParent) {
          targetParent.add(rig.root);
          if (gun.location === 'hand-left' || gun.location === 'hand-right') {
            rig.root.position.set(0, -0.015, -0.03);
            rig.root.rotation.set(-0.22, 0, 0);
          } else if (gun.location === 'scrap') {
            rig.root.position.set(0, 0.0, 0.02);
            rig.root.rotation.set(0, 0, Math.PI / 2);
          } else if (gun.location === 'remover') {
            rig.root.position.set(0, 0.02, 0);
            rig.root.rotation.set(0, Math.PI / 2, 0);
          } else if (isRackLocation(gun.location)) {
            // Barrel points UP leaning slightly back against the rack rail (+Z); bottom/mag faces front (-Z)
            rig.root.position.set(0, 0.02, 0.01);
            rig.root.rotation.set(Math.PI / 2 - 0.12, 0, 0);
          } else {
            rig.root.position.set(0, 0, 0);
            rig.root.rotation.set(0, 0, 0);
          }
        }
      }

      // Sync held deployable meshes per hand
      for (const h of ['hand-left', 'hand-right'] as const) {
        const heldDep = state.heldDeployables[h];
        const v = heldDeployVisuals[h];
        for (const k of [
          'turret',
          'lightArmor',
          'heavyArmor',
          'spikes',
          'attachmentRemover',
        ] as const) {
          v.meshes[k].visible = heldDep === k;
        }
      }

      // Sync held throwable grenade visuals per hand
      for (const h of ['hand-left', 'hand-right'] as const) {
        const heldTh: ThrowableId | null = state.heldThrowables[h];
        const tv = heldThrowableVisuals[h];
        tv.group.visible = Boolean(heldTh);
        if (heldTh) {
          const cfg = THROWABLES[heldTh];
          tv.bodyMat.color.setHex(cfg.crateColor);
          tv.bandMat.color.setHex(cfg.color);
        }
      }

      // Sync held ammo / throwable boxes per hand
      for (const h of ['hand-left', 'hand-right'] as const) {
        const hb = state.heldBoxes[h];
        const hv = heldBoxVisuals[h];
        hv.group.visible = Boolean(hb);
        if (hb) {
          paintCrateVisual(
            hv,
            hb.kind,
            hb.id,
            hb.amount,
            Boolean(hb.large),
            0.76,
            Boolean(hb.isMachine),
          );
        }
      }

      // Sync held uniform-color attachment pucks per hand
      for (const h of ['hand-left', 'hand-right'] as const) {
        setPuckSet(heldAttachmentVisuals[h], state.heldAttachments[h]?.id ?? null);
      }

      // Sync belt throwable grenade visuals
      for (const bs of beltSlots) {
        const btType = state.beltThrowables[bs.slot];
        const bv = beltThrowableVisuals[bs.slot];
        bv.group.visible = Boolean(btType);
        if (btType) {
          const cfg = THROWABLES[btType];
          bv.bodyMat.color.setHex(cfg.crateColor);
          bv.bandMat.color.setHex(cfg.color);
        }
      }

      leftHandGlove.visible =
        Boolean(leftControllerRef) &&
        !leftHasGun &&
        !state.heldDeployables['hand-left'] &&
        !state.heldThrowables['hand-left'] &&
        !state.heldBoxes['hand-left'] &&
        !state.heldAttachments['hand-left'];
      rightHandGlove.visible =
        Boolean(rightControllerRef) &&
        !rightHasGun &&
        !state.heldDeployables['hand-right'] &&
        !state.heldThrowables['hand-right'] &&
        !state.heldBoxes['hand-right'] &&
        !state.heldAttachments['hand-right'];

      // Sync each magazine's parent & ammo bar
      for (const mag of state.magazines) {
        const mv = getOrCreateMagVisual(mag.id, mag.maxAmmo);
        let magParent: THREE.Object3D | null = null;
        if (mag.location === 'gun') {
          const ownerGun = state.guns.find((g) => g.loadedMagId === mag.id);
          magParent = ownerGun ? gunMagAnchors.get(ownerGun.id) ?? null : null;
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
        } else if (isShelfMagLocation(mag.location)) {
          const idx = getShelfSlotFromMagLoc(mag.location);
          magParent = idx >= 0 ? sideShelfAnchors[idx] ?? null : null;
        } else if (mag.location === 'scrap') {
          magParent = scrapAnchor;
        }

        if (magParent && mv.group.parent !== magParent) {
          magParent.add(mv.group);
          mv.group.position.set(0, 0, 0);
          mv.group.rotation.set(0, 0, 0);
        }
        if (isShelfMagLocation(mag.location)) {
          const idx = getShelfSlotFromMagLoc(mag.location);
          const onBox = idx >= 0 && Boolean(state.sideShelfSlots[idx]);
          mv.group.position.y = onBox ? 0.24 : 0.08;
        }

        updateMagVisualFill(mv, mag);
      }
    },

    setBarrelSpinLevel(gunId: number, charge: number) {
      const rig = gunRigs.get(gunId);
      if (!rig) return;
      rig.spinSpeed = Math.max(0, Math.min(1, charge)) * 26.0;
    },

    update(dt: number, isReloading: boolean, reloadProgress: number) {
      const reloadTilt = isReloading ? Math.sin(reloadProgress * Math.PI) : 0;

      for (const h of ['hand-left', 'hand-right'] as const) {
        if (handShakeTimers[h] > 0) {
          handShakeTimers[h] = Math.max(0, handShakeTimers[h] - dt);
        }
      }
      const getShakeX = (h: HandSide) => {
        const t = handShakeTimers[h];
        if (t <= 0) return 0;
        return Math.sin(t * 58) * 0.032 * (t / 0.34);
      };
      const leftShakeX = getShakeX('hand-left');
      const rightShakeX = getShakeX('hand-right');

      leftHandGlove.position.x = leftShakeX;
      rightHandGlove.position.x = rightShakeX;
      leftHandMagAnchor.position.x = leftShakeX;
      rightHandMagAnchor.position.x = rightShakeX;

      for (const [id, rig] of gunRigs.entries()) {
        if (rig.flashTimer > 0) {
          rig.flashTimer -= dt;
          if (rig.flashTimer <= 0) {
            rig.flashGroup.visible = false;
          }
        }
        rig.recoilKick = THREE.MathUtils.damp(rig.recoilKick, 0, 18, dt);
        rig.slideKick = THREE.MathUtils.damp(rig.slideKick, 0, 22, dt);
        rig.jabKick = THREE.MathUtils.damp(rig.jabKick, 0, 14, dt);
        rig.slideGroup.position.z = rig.slideBaseZ + rig.slideKick;
        if (rig.barrelSpinGroup) {
          if (rig.weaponId === 'chainsaw') {
            const zBack = -0.21;
            const zTip = -0.84;
            const yMid = 0.005;
            const barLen = zBack - zTip; // 0.63
            const r = 0.063;
            const arcLen = Math.PI * r;
            const perim = 2 * barLen + 2 * arcLen;

            let phase = Number(rig.barrelSpinGroup.userData.chainPhase) || 0;
            if (rig.spinSpeed > 0.05) {
              phase = (phase - rig.spinSpeed * 0.068 * dt) % perim;
              if (phase < 0) phase += perim;
              rig.barrelSpinGroup.userData.chainPhase = phase;
              rig.barrelSpinGroup.position.x =
                (Math.random() - 0.5) * 0.002 * (rig.spinSpeed / 26);
            } else {
              rig.barrelSpinGroup.position.x = 0;
            }
            rig.barrelSpinGroup.position.z = 0;

            const teeth = rig.barrelSpinGroup.children;
            const n = teeth.length;
            if (n > 0) {
              const step = perim / n;
              for (let ti = 0; ti < n; ti++) {
                let s = (phase + ti * step) % perim;
                const mesh = teeth[ti];
                let y = yMid;
                let z = zBack;
                let rotX = 0;
                if (s < barLen) {
                  // Bottom rail: travels outward (-Z) from zBack -> zTip
                  y = yMid - r;
                  z = zBack - s;
                  rotX = 0;
                } else if (s < barLen + arcLen) {
                  // Front rounded tip: curves upward from bottom (-PI/2) around front to top (+PI/2)
                  const a = -Math.PI / 2 + ((s - barLen) / arcLen) * Math.PI;
                  y = yMid + Math.sin(a) * r;
                  z = zTip - Math.cos(a) * r;
                  rotX = a + Math.PI / 2;
                } else if (s < 2 * barLen + arcLen) {
                  // Top rail: travels inward (+Z) from zTip -> zBack
                  const d = s - (barLen + arcLen);
                  y = yMid + r;
                  z = zTip + d;
                  rotX = 0;
                } else {
                  // Rear semicircle (hidden inside engine body)
                  const a = Math.PI / 2 + ((s - (2 * barLen + arcLen)) / arcLen) * Math.PI;
                  y = yMid + Math.sin(a) * r;
                  z = zBack - Math.cos(a) * r;
                  rotX = a + Math.PI / 2;
                }
                mesh.position.set(0, y, z);
                mesh.rotation.x = rotX;
              }
            }
          } else if (rig.spinSpeed > 0.01) {
            rig.barrelSpinGroup.rotation.z += rig.spinSpeed * dt;
          }
        }

        if (mode === 'desktop' && id === activeDesktopGunId && rig.root.parent === desktopCameraRef) {
          rig.root.position.set(
            0.24 + rightShakeX,
            -0.2 - reloadTilt * 0.1 + rig.recoilKick * 0.015,
            -0.4 + rig.recoilKick * 0.035 - rig.jabKick * 0.18,
          );
          rig.root.rotation.set(
            rig.recoilKick * 0.22 - reloadTilt * 0.65,
            0,
            reloadTilt * 0.3,
          );
        } else if (
          mode === 'vr' &&
          (rig.root.parent === leftControllerRef ||
            rig.root.parent === rightControllerRef)
        ) {
          const sx =
            rig.root.parent === leftControllerRef ? leftShakeX : rightShakeX;
          rig.root.position.set(
            sx,
            -0.015,
            -0.03 + rig.recoilKick * 0.02 - rig.jabKick * 0.12,
          );
          rig.root.rotation.set(-0.22 + rig.recoilKick * 0.2, 0, 0);
        } else if (rackGunIds.has(id)) {
          // Keep racked guns pointing straight UP leaning slightly back (+Z); mag well faces front (-Z)
          rig.root.position.set(0, 0.02, 0.01);
          rig.root.rotation.set(Math.PI / 2 - 0.12, 0, 0);
        } else if (scrapGunIds.has(id)) {
          rig.root.position.set(0, 0.0, 0.02);
          rig.root.rotation.set(0, 0, Math.PI / 2);
        } else if (removerGunIds.has(id)) {
          rig.root.position.set(0, 0.02, 0);
          rig.root.rotation.set(0, Math.PI / 2, 0);
        } else {
          rig.root.position.set(0, 0, rig.recoilKick * 0.026);
          rig.root.rotation.set(0, 0, 0);
        }
      }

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

      for (let i = 0; i < slashPool.length; i++) {
        const sl = slashPool[i];
        if (sl.life <= 0) continue;
        sl.life -= dt;
        if (sl.life <= 0) {
          sl.mesh.visible = false;
        } else {
          const age = 1 - sl.life / sl.maxLife;
          sl.mesh.scale.setScalar(0.8 + age * 1.05);
          sl.mat.opacity = Math.max(0, 1 - age);
        }
      }
    },

    setPinkGuns(enabled: boolean) {
      setWeaponMaterialsPink(weaponMats, enabled);
    },

    dispose() {
      for (const t of tracerPool) scene.remove(t.mesh);
      for (const s of sparkPool) scene.remove(s.mesh);
      for (const sl of slashPool) scene.remove(sl.mesh);
      for (const d of disposables) d.dispose();
    },
  };
}
