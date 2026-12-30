import * as THREE from 'three';
import type { WeaponId } from './config';
import type { RemotePlayerRecord } from './net';
import { buildWeaponRig, createWeaponMaterials } from './weaponModels';

interface HeldWeaponVisual {
  weaponId: WeaponId;
  root: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

interface AvatarRig {
  root: THREE.Group;
  head: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftWeapon: HeldWeaponVisual | null;
  rightWeapon: HeldWeaponVisual | null;
  bodyMat: THREE.MeshLambertMaterial;
  visorMat: THREE.MeshBasicMaterial;
  targetHeadPos: THREE.Vector3;
  targetHeadQuat: THREE.Quaternion;
  targetLeftPos: THREE.Vector3;
  targetLeftQuat: THREE.Quaternion;
  targetRightPos: THREE.Vector3;
  targetRightQuat: THREE.Quaternion;
  color: number;
  initialized: boolean;
}

export interface AvatarSystem {
  update: (
    dt: number,
    players: Map<string, RemotePlayerRecord>,
    localPlayerId: string,
  ) => void;
  clear: () => void;
  dispose: () => void;
}

// Low-poly flat-shaded teammate avatars with visible held weapons (zero shadows, zero dynamic lights)
export function createAvatarSystem(scene: THREE.Scene): AvatarSystem {
  const rigs = new Map<string, AvatarRig>();
  const sharedDisposables: Array<{ dispose: () => void }> = [];
  const trackShared = <T extends { dispose: () => void }>(item: T): T => {
    sharedDisposables.push(item);
    return item;
  };
  const weaponMats = createWeaponMaterials(trackShared);

  const headGeo = trackShared(new THREE.BoxGeometry(0.24, 0.24, 0.26));
  const visorGeo = trackShared(new THREE.BoxGeometry(0.22, 0.085, 0.08));
  const strapGeo = trackShared(new THREE.BoxGeometry(0.255, 0.055, 0.27));
  const handGeo = trackShared(new THREE.BoxGeometry(0.08, 0.075, 0.14));
  const cuffGeo = trackShared(new THREE.BoxGeometry(0.095, 0.09, 0.06));
  const strapMat = trackShared(
    new THREE.MeshLambertMaterial({ color: 0x1e293b, flatShading: true }),
  );

  const disposeHeldWeapon = (
    parent: THREE.Group,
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

  const syncHeldWeapon = (
    parent: THREE.Group,
    current: HeldWeaponVisual | null,
    weaponId: WeaponId | null | undefined,
  ): HeldWeaponVisual | null => {
    const desired = weaponId ?? null;
    if (current?.weaponId === desired) return current;
    disposeHeldWeapon(parent, current);
    if (!desired) return null;

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };
    try {
      const built = buildWeaponRig(desired, weaponMats, track);
      parent.add(built.root);
      return {
        weaponId: desired,
        root: built.root,
        disposables,
      };
    } catch {
      return null;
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
    // Visor points toward -Z (Three.js camera forward)
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.015, -0.13);
    head.add(skull, strap, visor);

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

    root.add(head, leftHand, rightHand);
    scene.add(root);

    return {
      root,
      head,
      leftHand,
      rightHand,
      leftWeapon: null,
      rightWeapon: null,
      bodyMat,
      visorMat,
      targetHeadPos: new THREE.Vector3(0, 1.5, 0),
      targetHeadQuat: new THREE.Quaternion(),
      targetLeftPos: new THREE.Vector3(-0.25, 1.15, -0.2),
      targetLeftQuat: new THREE.Quaternion(),
      targetRightPos: new THREE.Vector3(0.25, 1.15, -0.2),
      targetRightQuat: new THREE.Quaternion(),
      color: record.color,
      initialized: false,
    };
  };

  const removeRig = (id: string) => {
    const rig = rigs.get(id);
    if (!rig) return;
    disposeHeldWeapon(rig.leftHand, rig.leftWeapon);
    disposeHeldWeapon(rig.rightHand, rig.rightWeapon);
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

        rig.leftHand.visible = pose.hasLeftHand || Boolean(pose.leftWeaponId);
        rig.rightHand.visible = pose.hasRightHand || Boolean(pose.rightWeaponId);

        rig.leftWeapon = syncHeldWeapon(
          rig.leftHand,
          rig.leftWeapon,
          pose.leftWeaponId,
        );
        rig.rightWeapon = syncHeldWeapon(
          rig.rightHand,
          rig.rightWeapon,
          pose.rightWeaponId,
        );

        if (!rig.initialized) {
          rig.head.position.copy(rig.targetHeadPos);
          rig.head.quaternion.copy(rig.targetHeadQuat);
          rig.leftHand.position.copy(rig.targetLeftPos);
          rig.leftHand.quaternion.copy(rig.targetLeftQuat);
          rig.rightHand.position.copy(rig.targetRightPos);
          rig.rightHand.quaternion.copy(rig.targetRightQuat);
          rig.initialized = true;
        } else {
          rig.head.position.lerp(rig.targetHeadPos, lerpAlpha);
          rig.head.quaternion.slerp(rig.targetHeadQuat, lerpAlpha);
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
