import * as THREE from 'three';
import {
  AMMO_TYPES,
  THROWABLES,
  type AttachmentId,
  type DeployableId,
  type ThrowableId,
  type WeaponId,
} from './config';

const ATTACHMENT_ORDER: AttachmentId[] = [
  'laser',
  'reflex',
  'barrel',
  'flashlight',
  'bayonet',
  'quickMag',
];
import type { AmmoTypeId } from './state';
import {
  ATT_BIT_BARREL,
  ATT_BIT_BAYONET,
  ATT_BIT_FLASHLIGHT,
  ATT_BIT_LASER,
  ATT_BIT_QUICKMAG,
  ATT_BIT_REFLEX,
  type BeltItemSnap,
  type HeldItemSnap,
  type RemotePlayerRecord,
} from './net';
import {
  VR_REST_PITCH,
  type WeaponRig,
  buildAttachmentPuckMesh,
  buildWeaponRig,
  createWeaponMaterials,
  setWeaponMaterialsPink,
} from './weaponModels';

interface HeldWeaponVisual {
  weaponId: WeaponId;
  atts: number;
  root: THREE.Group;
  rig: WeaponRig;
  disposables: Array<{ dispose: () => void }>;
}

export interface RemoteFlashlightRay {
  origin: THREE.Vector3;
  dir: THREE.Vector3;
}

interface AvatarHandItemVisual {
  root: THREE.Group;
  deployRoot: THREE.Group;
  deployMeshes: Record<
    'turret' | 'lightArmor' | 'heavyArmor' | 'spikes' | 'attachmentRemover',
    THREE.Group
  >;
  throwGroup: THREE.Group;
  throwBodyMat: THREE.MeshLambertMaterial;
  throwBandMat: THREE.MeshBasicMaterial;
  boxGroup: THREE.Group;
  boxBodyMat: THREE.MeshLambertMaterial;
  boxStripe: THREE.Mesh;
  boxStripeMat: THREE.MeshBasicMaterial;
  attRoot: THREE.Group;
  attMeshes: Record<AttachmentId, THREE.Group>;
  magGroup: THREE.Group;
  magBodyMat: THREE.MeshLambertMaterial;
  magBandMat: THREE.MeshBasicMaterial;
  magDrum: THREE.Mesh;
  magStick: THREE.Mesh;
  lastKey: string;
}

interface BeltSlotVisual {
  anchor: THREE.Object3D;
  magGroup: THREE.Group;
  magBodyMat: THREE.MeshLambertMaterial;
  magBandMat: THREE.MeshBasicMaterial;
  magDrum: THREE.Mesh;
  magStick: THREE.Mesh;
  throwGroup: THREE.Group;
  throwBodyMat: THREE.MeshLambertMaterial;
  throwBandMat: THREE.MeshBasicMaterial;
  lastKey: string;
}

interface AvatarRig {
  root: THREE.Group;
  head: THREE.Group;
  bodyGroup: THREE.Group;
  beltGroup: THREE.Group;
  beltVisuals: BeltSlotVisual[];
  holsterAnchors: THREE.Object3D[];
  holsterWeapons: Array<HeldWeaponVisual | null>;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftWeapon: HeldWeaponVisual | null;
  rightWeapon: HeldWeaponVisual | null;
  leftItem: AvatarHandItemVisual;
  rightItem: AvatarHandItemVisual;
  bodyMat: THREE.MeshLambertMaterial;
  visorMat: THREE.MeshBasicMaterial;
  targetHeadPos: THREE.Vector3;
  targetHeadQuat: THREE.Quaternion;
  targetLeftPos: THREE.Vector3;
  targetLeftQuat: THREE.Quaternion;
  targetRightPos: THREE.Vector3;
  targetRightQuat: THREE.Quaternion;
  bodyYaw: number;
  color: number;
  initialized: boolean;
}

export interface AvatarSystem {
  update: (
    dt: number,
    players: Map<string, RemotePlayerRecord>,
    localPlayerId: string,
  ) => void;
  getRemoteFlashlightRays: (out: RemoteFlashlightRay[], maxCount: number) => number;
  setPinkGuns: (enabled: boolean) => void;
  clear: () => void;
  dispose: () => void;
}

const _fwd = new THREE.Vector3();
const _rayQuat = new THREE.Quaternion();

function getAmmoColor(ammoType: AmmoTypeId): number {
  const cfg = AMMO_TYPES[ammoType];
  return cfg ? cfg.bulletColor : 0x94a3b8;
}

function getBoxColor(bk: 'ammo' | 'throwable', id: string): number {
  if (bk === 'ammo') {
    const cfg = AMMO_TYPES[id as AmmoTypeId];
    return cfg ? cfg.crateColor : 0x475569;
  }
  const cfg = THROWABLES[id as ThrowableId];
  return cfg ? cfg.crateColor : 0x64748b;
}

function getBoxAccent(bk: 'ammo' | 'throwable', id: string): number {
  if (bk === 'ammo') {
    const cfg = AMMO_TYPES[id as AmmoTypeId];
    return cfg ? cfg.tracerColor : 0xe2e8f0;
  }
  const cfg = THROWABLES[id as ThrowableId];
  return cfg ? cfg.color : 0xfbbf24;
}

// Low-poly flat-shaded teammate avatars with body, view-only toolbelt, held weapons & upgrades (zero shadows, zero dynamic lights)
export function createAvatarSystem(scene: THREE.Scene): AvatarSystem {
  const rigs = new Map<string, AvatarRig>();
  const sharedDisposables: Array<{ dispose: () => void }> = [];
  const trackShared = <T extends { dispose: () => void }>(item: T): T => {
    sharedDisposables.push(item);
    return item;
  };
  const weaponMats = createWeaponMaterials(trackShared);

  // Shared geometries & materials (flat-shaded, textureless, Quest 3 friendly)
  const headGeo = trackShared(new THREE.BoxGeometry(0.24, 0.24, 0.26));
  const visorGeo = trackShared(new THREE.BoxGeometry(0.22, 0.085, 0.08));
  const strapGeo = trackShared(new THREE.BoxGeometry(0.255, 0.055, 0.27));
  const handGeo = trackShared(new THREE.BoxGeometry(0.08, 0.075, 0.14));
  const cuffGeo = trackShared(new THREE.BoxGeometry(0.095, 0.09, 0.06));

  const neckGeo = trackShared(new THREE.BoxGeometry(0.11, 0.08, 0.11));
  const torsoGeo = trackShared(new THREE.BoxGeometry(0.36, 0.44, 0.2));
  const shoulderGeo = trackShared(new THREE.BoxGeometry(0.46, 0.11, 0.22));
  const vestBandGeo = trackShared(new THREE.BoxGeometry(0.375, 0.08, 0.215));
  const hipGeo = trackShared(new THREE.BoxGeometry(0.34, 0.14, 0.19));
  const legGeo = trackShared(new THREE.BoxGeometry(0.135, 0.52, 0.15));
  const bootGeo = trackShared(new THREE.BoxGeometry(0.14, 0.11, 0.22));

  const beltFrontStrapGeo = trackShared(new THREE.BoxGeometry(0.38, 0.04, 0.025));
  const beltBackStrapGeo = trackShared(new THREE.BoxGeometry(0.38, 0.04, 0.025));
  const beltSideStrapGeo = trackShared(new THREE.BoxGeometry(0.025, 0.04, 0.24));
  const beltPouchGeo = trackShared(new THREE.BoxGeometry(0.046, 0.06, 0.052));
  const holsterPouchGeo = trackShared(new THREE.BoxGeometry(0.068, 0.12, 0.095));

  const throwBodyGeo = trackShared(new THREE.CylinderGeometry(0.036, 0.036, 0.115, 8));
  const throwBandGeo = trackShared(new THREE.CylinderGeometry(0.039, 0.039, 0.036, 8));
  const throwCapGeo = trackShared(new THREE.CylinderGeometry(0.024, 0.034, 0.024, 8));

  const magStickGeo = trackShared(new THREE.BoxGeometry(0.038, 0.11, 0.052));
  const magDrumGeo = trackShared(new THREE.CylinderGeometry(0.044, 0.044, 0.045, 10));
  const magBandGeo = trackShared(new THREE.BoxGeometry(0.042, 0.024, 0.056));

  const crateBodyGeo = trackShared(new THREE.BoxGeometry(0.24, 0.14, 0.18));
  const crateStripeGeo = trackShared(new THREE.BoxGeometry(0.248, 0.032, 0.188));

  const laGeo = trackShared(new THREE.BoxGeometry(0.28, 0.18, 0.035));
  const haGeo = trackShared(new THREE.BoxGeometry(0.32, 0.21, 0.055));
  const haBandGeo = trackShared(new THREE.BoxGeometry(0.33, 0.04, 0.06));
  const spBarGeo = trackShared(new THREE.BoxGeometry(0.3, 0.045, 0.045));
  const spConeGeo = trackShared(new THREE.ConeGeometry(0.022, 0.14, 4));
  const tuBaseGeo = trackShared(new THREE.CylinderGeometry(0.11, 0.13, 0.055, 8));
  const tuCollarGeo = trackShared(new THREE.CylinderGeometry(0.1, 0.1, 0.018, 8));
  const tuArmGeo = trackShared(new THREE.BoxGeometry(0.028, 0.14, 0.045));
  const tuRadarGeo = trackShared(new THREE.BoxGeometry(0.16, 0.03, 0.02));
  const remBaseGeo = trackShared(new THREE.BoxGeometry(0.32, 0.04, 0.22));
  const remTrimGeo = trackShared(new THREE.BoxGeometry(0.33, 0.014, 0.23));
  const remPadGeo = trackShared(new THREE.CylinderGeometry(0.026, 0.028, 0.016, 10));

  const strapMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0x1e293b, flatShading: true }),
  );
  const jacketMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0x263042, flatShading: true }),
  );
  const pantsMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0x1b2333, flatShading: true }),
  );
  const bootMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0x111827, flatShading: true }),
  );
  const beltMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0x1e2430, flatShading: true }),
  );
  const pouchMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0x333c4d, flatShading: true }),
  );
  const lightArmorMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0x64748b, flatShading: true }),
  );
  const heavyArmorMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0x334155, flatShading: true }),
  );
  const heavyTrimMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0xf59e0b, flatShading: true }),
  );
  const spikeMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0xcbd5e1, flatShading: true }),
  );
  const capMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0x334155, flatShading: true }),
  );

  const buildHandItemVisual = (): AvatarHandItemVisual => {
    const root = new THREE.Group();

    const deployRoot = new THREE.Group();
    deployRoot.position.set(0, -0.015, -0.08);
    deployRoot.rotation.x = VR_REST_PITCH;

    const la = new THREE.Group();
    la.add(new THREE.Mesh(laGeo, lightArmorMat));
    la.visible = false;

    const ha = new THREE.Group();
    ha.add(new THREE.Mesh(haGeo, heavyArmorMat));
    ha.add(new THREE.Mesh(haBandGeo, heavyTrimMat));
    ha.visible = false;

    const sp = new THREE.Group();
    sp.add(new THREE.Mesh(spBarGeo, heavyArmorMat));
    for (const sx of [-0.1, 0, 0.1]) {
      const c = new THREE.Mesh(spConeGeo, spikeMat);
      c.position.set(sx, 0.08, 0);
      sp.add(c);
    }
    sp.visible = false;

    const tu = new THREE.Group();
    const tuBase = new THREE.Mesh(tuBaseGeo, heavyArmorMat);
    const tuCollar = new THREE.Mesh(tuCollarGeo, heavyTrimMat);
    tuCollar.position.y = 0.032;
    const tuArmL = new THREE.Mesh(tuArmGeo, lightArmorMat);
    tuArmL.position.set(-0.085, 0.1, 0);
    const tuArmR = new THREE.Mesh(tuArmGeo, lightArmorMat);
    tuArmR.position.set(0.085, 0.1, 0);
    const tuRadar = new THREE.Mesh(tuRadarGeo, spikeMat);
    tuRadar.position.set(0, 0.17, 0.07);
    tu.add(tuBase, tuCollar, tuArmL, tuArmR, tuRadar);
    tu.visible = false;

    const rem = new THREE.Group();
    rem.add(new THREE.Mesh(remBaseGeo, heavyArmorMat));
    const remTrim = new THREE.Mesh(remTrimGeo, heavyTrimMat);
    remTrim.position.y = 0.024;
    rem.add(remTrim);
    for (const px of [-0.1, 0, 0.1]) {
      const p = new THREE.Mesh(remPadGeo, spikeMat);
      p.position.set(px, 0.036, -0.055);
      rem.add(p);
    }
    rem.visible = false;

    deployRoot.add(la, ha, sp, tu, rem);
    deployRoot.visible = false;
    root.add(deployRoot);

    const throwGroup = new THREE.Group();
    const throwBodyMat = new THREE.MeshLambertMaterial({ color: 0x334155, flatShading: true });
    const throwBandMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    throwGroup.add(new THREE.Mesh(throwBodyGeo, throwBodyMat));
    const tBand = new THREE.Mesh(throwBandGeo, throwBandMat);
    tBand.position.y = 0.01;
    throwGroup.add(tBand);
    const tCap = new THREE.Mesh(throwCapGeo, capMat);
    tCap.position.y = 0.068;
    throwGroup.add(tCap);
    throwGroup.position.set(0, 0.01, -0.05);
    throwGroup.rotation.x = -0.35;
    throwGroup.visible = false;
    root.add(throwGroup);

    const boxGroup = new THREE.Group();
    const boxBodyMat = new THREE.MeshLambertMaterial({ color: 0x475569, flatShading: true });
    const boxStripeMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    boxGroup.add(new THREE.Mesh(crateBodyGeo, boxBodyMat));
    const boxStripe = new THREE.Mesh(crateStripeGeo, boxStripeMat);
    boxStripe.position.y = 0.025;
    boxGroup.add(boxStripe);
    boxGroup.position.set(0, -0.05, -0.09);
    boxGroup.scale.setScalar(0.76);
    boxGroup.visible = false;
    root.add(boxGroup);

    const attRoot = new THREE.Group();
    const attMeshes = {} as Record<AttachmentId, THREE.Group>;
    const tempDisposables: Array<{ dispose: () => void }> = [];
    const trackTemp = <T extends { dispose: () => void }>(item: T): T => {
      tempDisposables.push(item);
      return item;
    };
    for (const id of ATTACHMENT_ORDER) {
      const m = buildAttachmentPuckMesh(id, weaponMats, trackTemp);
      m.visible = false;
      attRoot.add(m);
      attMeshes[id] = m;
    }
    attRoot.position.set(0, 0.02, -0.07);
    attRoot.visible = false;
    root.add(attRoot);

    const magGroup = new THREE.Group();
    const magBodyMat = new THREE.MeshLambertMaterial({ color: 0x3b4354, flatShading: true });
    const magBandMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const magStick = new THREE.Mesh(magStickGeo, magBodyMat);
    const magBand = new THREE.Mesh(magBandGeo, magBandMat);
    magBand.position.y = 0.025;
    magStick.add(magBand);
    const magDrum = new THREE.Mesh(magDrumGeo, magBodyMat);
    magDrum.rotation.x = Math.PI / 2;
    magDrum.visible = false;
    magGroup.add(magStick, magDrum);
    magGroup.position.set(0, -0.008, -0.032);
    magGroup.rotation.x = -0.35;
    magGroup.visible = false;
    root.add(magGroup);

    // Track per-instance disposables via userData for clean teardown
    root.userData._disposables = [
      throwBodyMat,
      throwBandMat,
      boxBodyMat,
      boxStripeMat,
      magBodyMat,
      magBandMat,
      ...tempDisposables,
    ];

    return {
      root,
      deployRoot,
      deployMeshes: {
        turret: tu,
        lightArmor: la,
        heavyArmor: ha,
        spikes: sp,
        attachmentRemover: rem,
      },
      throwGroup,
      throwBodyMat,
      throwBandMat,
      boxGroup,
      boxBodyMat,
      boxStripe,
      boxStripeMat,
      attRoot,
      attMeshes,
      magGroup,
      magBodyMat,
      magBandMat,
      magDrum,
      magStick,
      lastKey: '',
    };
  };

  const syncHandItem = (v: AvatarHandItemVisual, item: HeldItemSnap | null | undefined) => {
    const key = item ? JSON.stringify(item) : '';
    if (key === v.lastKey) return;
    v.lastKey = key;

    v.deployRoot.visible = false;
    v.throwGroup.visible = false;
    v.boxGroup.visible = false;
    v.attRoot.visible = false;
    v.magGroup.visible = false;
    if (!item) return;

    if (item.k === 'dep') {
      const target = item.id as DeployableId;
      v.deployRoot.visible = true;
      for (const dk of ['turret', 'lightArmor', 'heavyArmor', 'spikes', 'attachmentRemover'] as const) {
        v.deployMeshes[dk].visible = dk === target;
      }
      return;
    }
    if (item.k === 'throw') {
      const cfg = THROWABLES[item.id];
      v.throwGroup.visible = true;
      v.throwBandMat.color.setHex(cfg?.color ?? 0xef4444);
      v.throwBodyMat.color.setHex(item.id === 'flare' ? 0xdbeafe : 0x334155);
      return;
    }
    if (item.k === 'box') {
      v.boxGroup.visible = true;
      const baseScale = item.large ? 0.92 : item.isMachine ? 0.88 : 0.76;
      v.boxGroup.scale.setScalar(baseScale);
      v.boxBodyMat.color.setHex(item.isMachine ? 0x1e293b : getBoxColor(item.bk, item.id));
      v.boxStripeMat.color.setHex(getBoxAccent(item.bk, item.id));
      v.boxStripe.visible = item.bk !== 'ammo' || Boolean(item.isMachine);
      return;
    }
    if (item.k === 'att') {
      v.attRoot.visible = true;
      for (const id of ATTACHMENT_ORDER) {
        v.attMeshes[id].visible = id === item.id;
      }
      return;
    }
    if (item.k === 'mag') {
      v.magGroup.visible = true;
      const isDrum = item.cap >= 50;
      v.magStick.visible = !isDrum;
      v.magDrum.visible = isDrum;
      v.magBandMat.color.setHex(getAmmoColor(item.at));
      v.magBodyMat.color.setHex(isDrum ? 0x2a3140 : 0x3b4354);
    }
  };

  const disposeHandItem = (v: AvatarHandItemVisual) => {
    const list = v.root.userData._disposables as Array<{ dispose: () => void }> | undefined;
    if (list) {
      for (const d of list) {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      }
    }
  };

  const disposeHeldWeapon = (
    parent: THREE.Object3D,
    visual: HeldWeaponVisual | null,
  ): null => {
    if (!visual) return null;
    parent.remove(visual.root);
    for (const d of visual.disposables) {
      try {
        d.dispose();
      } catch {
        // ignore
      }
    }
    return null;
  };

  const applyRigAttachments = (rig: WeaponRig, atts: number) => {
    rig.laserModule.visible = Boolean(atts & ATT_BIT_LASER);
    rig.reflexGroup.visible = Boolean(atts & ATT_BIT_REFLEX);
    rig.extBarrelGroup.visible = Boolean(atts & ATT_BIT_BARREL);
    rig.flashlightGroup.visible = Boolean(atts & ATT_BIT_FLASHLIGHT);
    rig.bayonetGroup.visible = Boolean(atts & ATT_BIT_BAYONET);
    rig.quickMagGroup.visible = Boolean(atts & ATT_BIT_QUICKMAG);
    rig.bayonetGroup.position.z =
      atts & ATT_BIT_BARREL ? rig.bayonetBaseZ - 0.08 : rig.bayonetBaseZ;
    const muzzleZ =
      atts & ATT_BIT_BARREL ? rig.extBarrelMuzzleZ : rig.baseMuzzleZ;
    rig.muzzlePoint.position.z = muzzleZ;
    rig.flashGroup.position.z = muzzleZ;
  };

  const syncHeldWeapon = (
    parent: THREE.Object3D,
    current: HeldWeaponVisual | null,
    weaponId: WeaponId | null | undefined,
    atts: number,
    applyVrPitch: boolean,
    scale = 1,
  ): HeldWeaponVisual | null => {
    const desired = weaponId ?? null;
    if (current?.weaponId === desired) {
      if (current && current.atts !== atts) {
        current.atts = atts;
        applyRigAttachments(current.rig, atts);
      }
      return current;
    }
    disposeHeldWeapon(parent, current);
    if (!desired) return null;

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };
    try {
      const built = buildWeaponRig(desired, weaponMats, track);
      if (applyVrPitch) {
        // Match local VR weapon grip pitch (-0.22 rad) so barrels align with actual bullet rays
        built.root.rotation.x = VR_REST_PITCH;
      }
      if (scale !== 1) {
        built.root.scale.setScalar(scale);
      }
      applyRigAttachments(built, atts);
      parent.add(built.root);
      return {
        weaponId: desired,
        atts,
        root: built.root,
        rig: built,
        disposables,
      };
    } catch {
      return null;
    }
  };

  const createBeltSlotVisual = (
    parent: THREE.Group,
    x: number,
    z: number,
    rotY: number,
  ): BeltSlotVisual => {
    const slotGroup = new THREE.Group();
    slotGroup.position.set(x, 0, z);
    slotGroup.rotation.y = rotY;
    parent.add(slotGroup);

    const pouch = new THREE.Mesh(beltPouchGeo, pouchMat);
    pouch.position.y = -0.025;
    slotGroup.add(pouch);

    const anchor = new THREE.Object3D();
    anchor.position.set(0, 0.025, 0);
    slotGroup.add(anchor);

    const magGroup = new THREE.Group();
    const magBodyMat = new THREE.MeshLambertMaterial({ color: 0x3b4354, flatShading: true });
    const magBandMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const magStick = new THREE.Mesh(magStickGeo, magBodyMat);
    magStick.scale.setScalar(0.85);
    const magBand = new THREE.Mesh(magBandGeo, magBandMat);
    magBand.position.y = 0.022;
    magStick.add(magBand);
    const magDrum = new THREE.Mesh(magDrumGeo, magBodyMat);
    magDrum.rotation.x = Math.PI / 2;
    magDrum.scale.setScalar(0.82);
    magDrum.visible = false;
    magGroup.add(magStick, magDrum);
    magGroup.position.set(0, 0.045, 0);
    magGroup.visible = false;
    anchor.add(magGroup);

    const throwGroup = new THREE.Group();
    const throwBodyMat = new THREE.MeshLambertMaterial({ color: 0x334155, flatShading: true });
    const throwBandMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    throwGroup.add(new THREE.Mesh(throwBodyGeo, throwBodyMat));
    const tBand = new THREE.Mesh(throwBandGeo, throwBandMat);
    tBand.position.y = 0.01;
    throwGroup.add(tBand);
    const tCap = new THREE.Mesh(throwCapGeo, capMat);
    tCap.position.y = 0.068;
    throwGroup.add(tCap);
    throwGroup.position.set(0, 0.032, 0);
    throwGroup.visible = false;
    anchor.add(throwGroup);

    return {
      anchor,
      magGroup,
      magBodyMat,
      magBandMat,
      magDrum,
      magStick,
      throwGroup,
      throwBodyMat,
      throwBandMat,
      lastKey: '',
    };
  };

  const syncBeltSlot = (bv: BeltSlotVisual, item: BeltItemSnap | null | undefined) => {
    const key = item ? JSON.stringify(item) : '';
    if (key === bv.lastKey) return;
    bv.lastKey = key;

    bv.magGroup.visible = false;
    bv.throwGroup.visible = false;
    if (!item) return;

    if (item.k === 'm') {
      bv.magGroup.visible = true;
      const isDrum = item.cap >= 50;
      bv.magStick.visible = !isDrum;
      bv.magDrum.visible = isDrum;
      bv.magBandMat.color.setHex(getAmmoColor(item.at));
      bv.magBodyMat.color.setHex(isDrum ? 0x2a3140 : 0x3b4354);
    } else if (item.k === 't') {
      bv.throwGroup.visible = true;
      const cfg = THROWABLES[item.id];
      bv.throwBandMat.color.setHex(cfg?.color ?? 0xef4444);
      bv.throwBodyMat.color.setHex(item.id === 'flare' ? 0xdbeafe : 0x334155);
    }
  };

  const createRig = (record: RemotePlayerRecord): AvatarRig => {
    const root = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({
      color: record.color,
      flatShading: true,
    });
    const visorMat = new THREE.MeshBasicMaterial({
      color: record.color,
    });

    const head = new THREE.Group();
    const skull = new THREE.Mesh(headGeo, bodyMat);
    const strap = new THREE.Mesh(strapGeo, strapMat);
    strap.position.set(0, 0.015, 0);
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.015, -0.13);
    head.add(skull, strap, visor);

    // Body + legs (yaw-only rotation so bending/looking doesn't sink into the floor)
    const bodyGroup = new THREE.Group();
    const neck = new THREE.Mesh(neckGeo, jacketMat);
    neck.position.set(0, -0.16, 0);
    const torso = new THREE.Mesh(torsoGeo, jacketMat);
    torso.position.set(0, -0.4, 0);
    const shoulders = new THREE.Mesh(shoulderGeo, bodyMat);
    shoulders.position.set(0, -0.22, 0);
    const chestBand = new THREE.Mesh(vestBandGeo, bodyMat);
    chestBand.position.set(0, -0.35, 0);
    const hips = new THREE.Mesh(hipGeo, pantsMat);
    hips.position.set(0, -0.68, 0);

    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.095, -0.98, 0);
    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.set(0.095, -0.98, 0);
    const bootL = new THREE.Mesh(bootGeo, bootMat);
    bootL.position.set(-0.095, -1.26, -0.03);
    const bootR = new THREE.Mesh(bootGeo, bootMat);
    bootR.position.set(0.095, -1.26, -0.03);

    bodyGroup.add(neck, torso, shoulders, chestBand, hips, legL, legR, bootL, bootR);

    // Purely visual 3D toolbelt attached to torso waist (not grabbable)
    const beltGroup = new THREE.Group();
    beltGroup.position.set(0, -0.61, 0);
    const fStrap = new THREE.Mesh(beltFrontStrapGeo, beltMat);
    fStrap.position.set(0, -0.02, -0.12);
    const bStrap = new THREE.Mesh(beltBackStrapGeo, beltMat);
    bStrap.position.set(0, -0.02, 0.12);
    const lStrap = new THREE.Mesh(beltSideStrapGeo, beltMat);
    lStrap.position.set(-0.195, -0.02, 0);
    const rStrap = new THREE.Mesh(beltSideStrapGeo, beltMat);
    rStrap.position.set(0.195, -0.02, 0);
    beltGroup.add(fStrap, bStrap, lStrap, rStrap);

    const beltVisuals: BeltSlotVisual[] = [
      createBeltSlotVisual(beltGroup, -0.135, -0.14, 0.25),
      createBeltSlotVisual(beltGroup, 0, -0.16, 0),
      createBeltSlotVisual(beltGroup, 0.135, -0.14, -0.25),
    ];

    const holsterAnchors: THREE.Object3D[] = [];
    for (const hd of [
      { x: -0.215, rotZ: 0.16 },
      { x: 0.215, rotZ: -0.16 },
    ]) {
      const hGroup = new THREE.Group();
      hGroup.position.set(hd.x, -0.03, -0.01);
      beltGroup.add(hGroup);
      const hp = new THREE.Mesh(holsterPouchGeo, pouchMat);
      hp.rotation.set(0.28, 0, hd.rotZ);
      hGroup.add(hp);
      const anchor = new THREE.Object3D();
      anchor.position.set(0, 0.03, -0.02);
      anchor.rotation.set(-1.15, 0, hd.rotZ);
      hGroup.add(anchor);
      holsterAnchors.push(anchor);
    }

    bodyGroup.add(beltGroup);

    const makeHand = () => {
      const g = new THREE.Group();
      const palm = new THREE.Mesh(handGeo, bodyMat);
      const cuff = new THREE.Mesh(cuffGeo, strapMat);
      cuff.position.set(0, 0, 0.08);
      g.add(palm, cuff);
      return g;
    };
    const leftHand = makeHand();
    const rightHand = makeHand();
    const leftItem = buildHandItemVisual();
    const rightItem = buildHandItemVisual();
    leftHand.add(leftItem.root);
    rightHand.add(rightItem.root);

    root.add(head, bodyGroup, leftHand, rightHand);
    scene.add(root);

    return {
      root,
      head,
      bodyGroup,
      beltGroup,
      beltVisuals,
      holsterAnchors,
      holsterWeapons: [null, null],
      leftHand,
      rightHand,
      leftWeapon: null,
      rightWeapon: null,
      leftItem,
      rightItem,
      bodyMat,
      visorMat,
      targetHeadPos: new THREE.Vector3(0, 1.5, 0),
      targetHeadQuat: new THREE.Quaternion(),
      targetLeftPos: new THREE.Vector3(-0.25, 1.15, -0.2),
      targetLeftQuat: new THREE.Quaternion(),
      targetRightPos: new THREE.Vector3(0.25, 1.15, -0.2),
      targetRightQuat: new THREE.Quaternion(),
      bodyYaw: 0,
      color: record.color,
      initialized: false,
    };
  };

  const removeRig = (id: string) => {
    const rig = rigs.get(id);
    if (!rig) return;
    disposeHeldWeapon(rig.leftHand, rig.leftWeapon);
    disposeHeldWeapon(rig.rightHand, rig.rightWeapon);
    for (let i = 0; i < rig.holsterWeapons.length; i++) {
      disposeHeldWeapon(rig.holsterAnchors[i], rig.holsterWeapons[i]);
    }
    disposeHandItem(rig.leftItem);
    disposeHandItem(rig.rightItem);
    for (const bv of rig.beltVisuals) {
      bv.magBodyMat.dispose();
      bv.magBandMat.dispose();
      bv.throwBodyMat.dispose();
      bv.throwBandMat.dispose();
    }
    scene.remove(rig.root);
    rig.bodyMat.dispose();
    rig.visorMat.dispose();
    rigs.delete(id);
  };

  return {
    update(
      dt: number,
      players: Map<string, RemotePlayerRecord>,
      localPlayerId: string,
    ) {
      const activeIds = new Set<string>();
      const lerpAlpha = 1 - Math.exp(-16 * dt);

      players.forEach((p, id) => {
        if (id === localPlayerId || !p.pose) return;
        activeIds.add(id);

        let rig = rigs.get(id);
        if (!rig) {
          rig = createRig(p);
          rigs.set(id, rig);
        } else if (rig.color !== p.color) {
          rig.color = p.color;
          rig.bodyMat.color.setHex(p.color);
          rig.visorMat.color.setHex(p.color);
        }

        const pose = p.pose;
        rig.targetHeadPos.set(pose.hx, pose.hy, pose.hz);
        rig.targetHeadQuat.set(pose.hqx, pose.hqy, pose.hqz, pose.hqw);
        rig.targetLeftPos.set(pose.lx, pose.ly, pose.lz);
        rig.targetLeftQuat.set(pose.lqx, pose.lqy, pose.lqz, pose.lqw);
        rig.targetRightPos.set(pose.rx, pose.ry, pose.rz);
        rig.targetRightQuat.set(pose.rqx, pose.rqy, pose.rqz, pose.rqw);

        rig.leftHand.visible =
          pose.hasLeftHand || Boolean(pose.leftWeaponId) || Boolean(pose.leftHeld);
        rig.rightHand.visible =
          pose.hasRightHand || Boolean(pose.rightWeaponId) || Boolean(pose.rightHeld);

        rig.leftWeapon = syncHeldWeapon(
          rig.leftHand,
          rig.leftWeapon,
          pose.leftWeaponId,
          pose.leftAtts ?? 0,
          Boolean(pose.inVR),
        );
        rig.rightWeapon = syncHeldWeapon(
          rig.rightHand,
          rig.rightWeapon,
          pose.rightWeaponId,
          pose.rightAtts ?? 0,
          Boolean(pose.inVR),
        );
        syncHandItem(rig.leftItem, pose.leftWeaponId ? null : pose.leftHeld);
        syncHandItem(rig.rightItem, pose.rightWeaponId ? null : pose.rightHeld);

        for (let bi = 0; bi < rig.beltVisuals.length; bi++) {
          syncBeltSlot(rig.beltVisuals[bi], pose.belt?.[bi] ?? null);
        }
        for (let hi = 0; hi < 2; hi++) {
          rig.holsterWeapons[hi] = syncHeldWeapon(
            rig.holsterAnchors[hi],
            rig.holsterWeapons[hi],
            pose.holsters?.[hi] ?? null,
            pose.holsterAtts?.[hi] ?? 0,
            false,
            0.88,
          );
        }

        // Compute horizontal yaw from head forward (-Z) so body stays upright
        _fwd.set(0, 0, -1).applyQuaternion(rig.targetHeadQuat);
        const targetYaw = Math.atan2(-_fwd.x, -_fwd.z);

        if (!rig.initialized) {
          rig.head.position.copy(rig.targetHeadPos);
          rig.head.quaternion.copy(rig.targetHeadQuat);
          rig.bodyYaw = targetYaw;
          rig.bodyGroup.position.copy(rig.targetHeadPos);
          rig.bodyGroup.rotation.set(0, rig.bodyYaw, 0);
          rig.leftHand.position.copy(rig.targetLeftPos);
          rig.leftHand.quaternion.copy(rig.targetLeftQuat);
          rig.rightHand.position.copy(rig.targetRightPos);
          rig.rightHand.quaternion.copy(rig.targetRightQuat);
          rig.initialized = true;
        } else {
          rig.head.position.lerp(rig.targetHeadPos, lerpAlpha);
          rig.head.quaternion.slerp(rig.targetHeadQuat, lerpAlpha);
          let dy = targetYaw - rig.bodyYaw;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          rig.bodyYaw += dy * lerpAlpha;
          rig.bodyGroup.position.copy(rig.head.position);
          rig.bodyGroup.rotation.set(0, rig.bodyYaw, 0);
          rig.leftHand.position.lerp(rig.targetLeftPos, lerpAlpha);
          rig.leftHand.quaternion.slerp(rig.targetLeftQuat, lerpAlpha);
          rig.rightHand.position.lerp(rig.targetRightPos, lerpAlpha);
          rig.rightHand.quaternion.slerp(rig.targetRightQuat, lerpAlpha);
        }
      });

      for (const id of Array.from(rigs.keys())) {
        if (!activeIds.has(id)) {
          removeRig(id);
        }
      }
    },

    getRemoteFlashlightRays(out: RemoteFlashlightRay[], maxCount: number): number {
      let count = 0;
      for (const rig of rigs.values()) {
        if (count >= maxCount) break;
        for (const hw of [rig.rightWeapon, rig.leftWeapon]) {
          if (count >= maxCount) break;
          if (!hw || !(hw.atts & ATT_BIT_FLASHLIGHT)) continue;
          if (!hw.root.parent || !hw.root.parent.visible) continue;
          hw.rig.root.updateMatrixWorld(true);
          const slot = out[count];
          if (!slot) break;
          hw.rig.muzzlePoint.getWorldPosition(slot.origin);
          hw.rig.root.getWorldQuaternion(_rayQuat);
          slot.dir.set(0, 0, -1).applyQuaternion(_rayQuat).normalize();
          count += 1;
        }
      }
      return count;
    },

    setPinkGuns(enabled: boolean) {
      setWeaponMaterialsPink(weaponMats, enabled);
    },

    clear() {
      for (const id of Array.from(rigs.keys())) {
        removeRig(id);
      }
    },

    dispose() {
      for (const id of Array.from(rigs.keys())) {
        removeRig(id);
      }
      for (const d of sharedDisposables) {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      }
      sharedDisposables.length = 0;
    },
  };
}
