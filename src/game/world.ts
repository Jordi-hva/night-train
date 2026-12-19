import * as THREE from 'three';
import {
  AMMO_BOX_CONFIG,
  AMMO_TYPES,
  ATTACHMENTS,
  AmmoTypeId,
  CART_CONFIG,
  COLORS,
  FOG_UNIFORMS,
  MAG_TIERS,
  RARITY_COLORS,
  RARITY_LABELS,
  SpecialAmmoId,
  TRADER_CONFIG,
  UPGRADES,
  WEAPONS,
  applyDirectionalFog,
} from './config';
import {
  GameState,
  ShopOffer,
  ZombieSide,
  getGunAtLocation,
  getLanternFogScale,
  getMagAtLocation,
  getOfferCost,
  getOfferRarity,
  gunNeedsAttachment,
  hasAnyFreeHand,
} from './state';

export type WorldInteractAction =
  | 'nextWave'
  | 'offer:0'
  | 'offer:1'
  | 'offer:2'
  | 'offer:3'
  | 'crushScrap'
  | 'restart';

interface ScrollEntry {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotY: number;
}

interface OfferCardSlot {
  index: number;
  action: WorldInteractAction;
  hitMesh: THREE.Mesh;
  faceMat: THREE.MeshBasicMaterial;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  baseX: number;
  baseY: number;
  errorTimer: number;
}

export interface WorldController {
  cartGroup: THREE.Group;
  interactables: THREE.Object3D[];
  ammoRefillAnchor: THREE.Object3D;
  ammoAnchors: Record<AmmoTypeId, THREE.Object3D>;
  scrapAnchor: THREE.Object3D;
  leverAnchor: THREE.Object3D;
  setAmmoBoxHighlight: (
    highlighted: boolean,
    refilling: boolean,
    type?: AmmoTypeId,
    quickHighlight?: boolean,
  ) => void;
  setScrapHighlight: (highlighted: boolean, hasMagInTray: boolean) => void;
  setLeverOverdriveHighlight: (active: boolean) => void;
  showGameOverPanel: (state: GameState, camera: THREE.Camera) => void;
  hideGameOverPanel: () => void;
  getGameOverInteractables: () => THREE.Object3D[];
  triggerTruckArrival: (side: ZombieSide, autoOpen: boolean) => void;
  openTruckShop: (fallbackSide: ZombieSide) => void;
  triggerTruckDeparture: () => void;
  triggerOfferError: (offerIndex: number) => void;
  resetTruck: () => void;
  isShopInteractive: () => boolean;
  update: (dt: number, state: GameState, onTruckOpened?: () => void) => void;
  setHoveredInteractable: (obj: THREE.Object3D | null) => void;
  getInteractPrompt: (obj: THREE.Object3D | null, state: GameState) => string | null;
  refreshShopBoard: (state: GameState) => void;
  dispose: () => void;
}

const SCROLL_SPAN = 144;
const HALF_SPAN = SCROLL_SPAN * 0.5;
const _dummy = new THREE.Object3D();

export function createWorld(scene: THREE.Scene): WorldController {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackDisposable = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const makeLambert = (color: number) => {
    const mat = trackDisposable(
      new THREE.MeshLambertMaterial({ color, flatShading: true }),
    );
    applyDirectionalFog(mat);
    return mat;
  };

  // --- Static Ground & Night Track Bed ---
  const groundGeo = trackDisposable(new THREE.PlaneGeometry(260, 260));
  const groundMat = makeLambert(COLORS.ground);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  scene.add(ground);

  const ballastGeo = trackDisposable(new THREE.BoxGeometry(2.8, 0.04, 170));
  const ballastMat = makeLambert(COLORS.ballast);
  const ballast = new THREE.Mesh(ballastGeo, ballastMat);
  ballast.position.set(0, 0.02, 0);
  scene.add(ballast);

  const railGeo = trackDisposable(new THREE.BoxGeometry(0.08, 0.09, 170));
  const railMat = makeLambert(COLORS.railSteel);
  const leftRail = new THREE.Mesh(railGeo, railMat);
  leftRail.position.set(-0.72, 0.085, 0);
  const rightRail = new THREE.Mesh(railGeo, railMat);
  rightRail.position.set(0.72, 0.085, 0);
  scene.add(leftRail, rightRail);

  // --- Scrolling Instanced Scenery (Ties, Poles, Pine Silhouettes) ---
  const tieCount = 100;
  const tieGeo = trackDisposable(new THREE.BoxGeometry(2.05, 0.06, 0.22));
  const tieMat = makeLambert(COLORS.tieWood);
  const tieInstanced = new THREE.InstancedMesh(tieGeo, tieMat, tieCount);
  tieInstanced.frustumCulled = false;
  scene.add(tieInstanced);

  const tieEntries: ScrollEntry[] = [];
  for (let i = 0; i < tieCount; i++) {
    const z = -HALF_SPAN + (i / tieCount) * SCROLL_SPAN;
    tieEntries.push({ x: 0, y: 0.04, z, scaleX: 1, scaleY: 1, scaleZ: 1, rotY: 0 });
  }

  // Telegraph poles along both outer sides of the tracks
  const poleCount = 16;
  const poleGeo = trackDisposable(new THREE.BoxGeometry(0.16, 4.6, 0.16));
  const poleMat = makeLambert(COLORS.poleWood);
  const poleInstanced = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
  poleInstanced.frustumCulled = false;
  scene.add(poleInstanced);

  const crossbarGeo = trackDisposable(new THREE.BoxGeometry(1.1, 0.1, 0.1));
  const crossbarInstanced = new THREE.InstancedMesh(crossbarGeo, poleMat, poleCount);
  crossbarInstanced.frustumCulled = false;
  scene.add(crossbarInstanced);

  const poleEntries: ScrollEntry[] = [];
  for (let i = 0; i < poleCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const pairIdx = Math.floor(i / 2);
    const z = -HALF_SPAN + (pairIdx / (poleCount / 2)) * SCROLL_SPAN;
    poleEntries.push({
      x: side * 4.9,
      y: 2.3,
      z,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      rotY: 0,
    });
  }

  // Sparse dark low-poly pine silhouettes beyond tracks
  const treeCount = 64;
  const trunkGeo = trackDisposable(new THREE.CylinderGeometry(0.16, 0.24, 1.8, 5));
  const trunkMat = makeLambert(0x1b1615);
  const trunkInstanced = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  trunkInstanced.frustumCulled = false;
  scene.add(trunkInstanced);

  const crownGeo = trackDisposable(new THREE.ConeGeometry(1.45, 4.2, 6));
  const crownMat = makeLambert(COLORS.pineDark);
  const crownInstanced = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  crownInstanced.frustumCulled = false;
  scene.add(crownInstanced);

  const treeEntries: ScrollEntry[] = [];
  for (let i = 0; i < treeCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (9.5 + ((i * 7) % 18));
    const z = -HALF_SPAN + ((i + 0.35) / treeCount) * SCROLL_SPAN;
    const s = 0.8 + ((i * 13) % 7) * 0.12;
    treeEntries.push({
      x,
      y: 0,
      z,
      scaleX: s,
      scaleY: s * (0.9 + (i % 3) * 0.18),
      scaleZ: s,
      rotY: (i * 1.1) % (Math.PI * 2),
    });
  }

  const syncScrollInstances = () => {
    for (let i = 0; i < tieEntries.length; i++) {
      const e = tieEntries[i];
      _dummy.position.set(e.x, e.y, e.z);
      _dummy.rotation.set(0, e.rotY, 0);
      _dummy.scale.set(e.scaleX, e.scaleY, e.scaleZ);
      _dummy.updateMatrix();
      tieInstanced.setMatrixAt(i, _dummy.matrix);
    }
    tieInstanced.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < poleEntries.length; i++) {
      const e = poleEntries[i];
      _dummy.position.set(e.x, e.y, e.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      poleInstanced.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(e.x, e.y + 1.85, e.z);
      _dummy.updateMatrix();
      crossbarInstanced.setMatrixAt(i, _dummy.matrix);
    }
    poleInstanced.instanceMatrix.needsUpdate = true;
    crossbarInstanced.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < treeEntries.length; i++) {
      const e = treeEntries[i];
      _dummy.position.set(e.x, 0.9 * e.scaleY, e.z);
      _dummy.rotation.set(0, e.rotY, 0);
      _dummy.scale.set(e.scaleX, e.scaleY, e.scaleZ);
      _dummy.updateMatrix();
      trunkInstanced.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(e.x, 3.2 * e.scaleY, e.z);
      _dummy.updateMatrix();
      crownInstanced.setMatrixAt(i, _dummy.matrix);
    }
    trunkInstanced.instanceMatrix.needsUpdate = true;
    crownInstanced.instanceMatrix.needsUpdate = true;
  };
  syncScrollInstances();

  // --- Stationary Rail Cart ---
  const cartGroup = new THREE.Group();
  scene.add(cartGroup);

  const deckY = CART_CONFIG.deckY;
  const halfW = CART_CONFIG.width * 0.5;
  const halfL = CART_CONFIG.length * 0.5;

  const deckMat = makeLambert(COLORS.cartDeck);
  const trimMat = makeLambert(COLORS.cartTrim);
  const railBarMat = makeLambert(COLORS.cartRail);

  // Main wooden deck
  const deckGeo = trackDisposable(
    new THREE.BoxGeometry(CART_CONFIG.width, CART_CONFIG.deckThickness, CART_CONFIG.length),
  );
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.position.set(0, deckY - CART_CONFIG.deckThickness * 0.5, 0);
  cartGroup.add(deckMesh);

  // Steel underframe chassis
  const chassisGeo = trackDisposable(
    new THREE.BoxGeometry(CART_CONFIG.width + 0.08, 0.16, CART_CONFIG.length + 0.12),
  );
  const chassisMesh = new THREE.Mesh(chassisGeo, trimMat);
  chassisMesh.position.set(0, deckY - CART_CONFIG.deckThickness - 0.08, 0);
  cartGroup.add(chassisMesh);

  // Four flanged rail wheels sitting on the steel rails
  const wheelGeo = trackDisposable(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 10));
  const axleGeo = trackDisposable(new THREE.CylinderGeometry(0.05, 0.05, 1.56, 6));
  const wheelMat = makeLambert(0x3b4250);
  const wheelMeshes: THREE.Mesh[] = [];
  for (const wz of [-1.25, 1.25]) {
    const axle = new THREE.Mesh(axleGeo, wheelMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.37, wz);
    cartGroup.add(axle);

    for (const wx of [-0.72, 0.72]) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.37, wz);
      cartGroup.add(wheel);
      wheelMeshes.push(wheel);
    }
  }

  // Side guardrails (waist-high with generous open shooting window)
  const sideKickGeo = trackDisposable(
    new THREE.BoxGeometry(0.08, 0.18, CART_CONFIG.length),
  );
  const sideTopRailHeight = 0.07;
  const sideTopRailGeo = trackDisposable(
    new THREE.BoxGeometry(0.07, sideTopRailHeight, CART_CONFIG.length),
  );
  const sideStanchionHeight = CART_CONFIG.railHeight - sideTopRailHeight;
  const sideStanchionGeo = trackDisposable(
    new THREE.BoxGeometry(0.07, sideStanchionHeight, 0.07),
  );

  for (const sx of [-halfW + 0.04, halfW - 0.04]) {
    const kick = new THREE.Mesh(sideKickGeo, trimMat);
    kick.position.set(sx, deckY + 0.09, 0);
    cartGroup.add(kick);

    const topRail = new THREE.Mesh(sideTopRailGeo, railBarMat);
    topRail.position.set(sx, deckY + CART_CONFIG.railHeight - sideTopRailHeight * 0.5, 0);
    cartGroup.add(topRail);

    for (const sz of [-halfL + 0.08, -0.6, 0.6, halfL - 0.08]) {
      const post = new THREE.Mesh(sideStanchionGeo, trimMat);
      post.position.set(sx, deckY + sideStanchionHeight * 0.5, sz);
      cartGroup.add(post);
    }
  }

  // Barbed Rail Spike Tiers (left -X and right +X, 2 solidly anchored levels)
  const spikeSteelMat = makeLambert(0x94a3b8);
  const spikeDarkMat = makeLambert(0x475569);
  const railSpikeLen = 0.22;
  const floorSpikeLen = 0.36;
  const railSpikeGeo = trackDisposable(new THREE.ConeGeometry(0.032, railSpikeLen, 4));
  const floorSpikeGeo = trackDisposable(new THREE.ConeGeometry(0.044, floorSpikeLen, 4));
  const railStripGeo = trackDisposable(
    new THREE.BoxGeometry(0.038, 0.068, CART_CONFIG.length - 0.14),
  );
  const floorBracketGeo = trackDisposable(
    new THREE.BoxGeometry(0.072, 0.12, CART_CONFIG.length - 0.14),
  );

  // Helper: pivot sits directly on the bar face so spike base embeds slightly inside (zero floating!)
  const addAnchoredSpike = (
    parent: THREE.Object3D,
    geo: THREE.ConeGeometry,
    len: number,
    px: number,
    py: number,
    pz: number,
    rotZ: number,
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    pivot.rotation.z = rotZ;
    const cone = new THREE.Mesh(geo, spikeSteelMat);
    cone.position.y = len * 0.42; // base sits inside mounting bar
    pivot.add(cone);
    parent.add(pivot);
  };

  const buildBarbedRailSide = (sideSign: -1 | 1): THREE.Group[] => {
    // Side top rail outer face is at sideSign * (halfW - 0.005), y = deckY + railHeight - 0.035
    const railFaceX = sideSign * (halfW - 0.005);
    const railY = deckY + CART_CONFIG.railHeight - 0.035;
    // Side kickboard outer face is at sideSign * halfW, resting on deckY
    const floorFaceX = sideSign * halfW;
    const floorY = deckY + 0.075;

    const lv1 = new THREE.Group();
    lv1.visible = false;
    const railStrip = new THREE.Mesh(railStripGeo, spikeDarkMat);
    railStrip.position.set(railFaceX + sideSign * 0.012, railY, 0);
    lv1.add(railStrip);
    const railCount = 9;
    for (let i = 0; i < railCount; i++) {
      const z = -1.48 + (i / (railCount - 1)) * 2.96;
      addAnchoredSpike(
        lv1,
        railSpikeGeo,
        railSpikeLen,
        railFaceX + sideSign * 0.018,
        railY,
        z,
        sideSign * -Math.PI * 0.42,
      );
    }

    const lv2 = new THREE.Group();
    lv2.visible = false;
    // Reuse identical top-rail strip + spikes on Level 2
    const railStrip2 = new THREE.Mesh(railStripGeo, spikeDarkMat);
    railStrip2.position.set(railFaceX + sideSign * 0.012, railY, 0);
    lv2.add(railStrip2);
    for (let i = 0; i < railCount; i++) {
      const z = -1.48 + (i / (railCount - 1)) * 2.96;
      addAnchoredSpike(
        lv2,
        railSpikeGeo,
        railSpikeLen,
        railFaceX + sideSign * 0.018,
        railY,
        z,
        sideSign * -Math.PI * 0.42,
      );
    }
    // Level 2 floor bracket bolted flush to cart deck edge + longer outward/upward spikes
    const floorBracket = new THREE.Mesh(floorBracketGeo, spikeDarkMat);
    floorBracket.position.set(floorFaceX + sideSign * 0.02, deckY + 0.06, 0);
    lv2.add(floorBracket);
    const floorCount = 8;
    for (let i = 0; i < floorCount; i++) {
      const z = -1.36 + (i / (floorCount - 1)) * 2.72;
      addAnchoredSpike(
        lv2,
        floorSpikeGeo,
        floorSpikeLen,
        floorFaceX + sideSign * 0.032,
        floorY,
        z,
        sideSign * -Math.PI * 0.36,
      );
    }

    cartGroup.add(lv1, lv2);
    return [lv1, lv2];
  };
  const leftBarbedTiers = buildBarbedRailSide(-1);
  const rightBarbedTiers = buildBarbedRailSide(1);

  // Front & back low rails
  const endRailGeo = trackDisposable(
    new THREE.BoxGeometry(CART_CONFIG.width, 0.08, 0.08),
  );
  const endKickGeo = trackDisposable(
    new THREE.BoxGeometry(CART_CONFIG.width, 0.22, 0.08),
  );
  for (const ez of [-halfL + 0.04, halfL - 0.04]) {
    const endKick = new THREE.Mesh(endKickGeo, trimMat);
    endKick.position.set(0, deckY + 0.11, ez);
    cartGroup.add(endKick);

    const endTop = new THREE.Mesh(endRailGeo, railBarMat);
    endTop.position.set(0, deckY + CART_CONFIG.railHeight - 0.04, ez);
    cartGroup.add(endTop);
  }

  // Corner Lantern Posts with 4 progressive upgrade tiers (no downward light rays)
  const lanternPostGeo = trackDisposable(new THREE.BoxGeometry(0.09, 1.38, 0.09));
  const brassMat = makeLambert(0xb48436);

  const leftLanternBulbMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xe89b2d }),
  );
  const rightLanternBulbMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xe89b2d }),
  );
  const lensGlowMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );

  // Tier 0 geometries (basic small box + cap)
  const t0BulbGeo = trackDisposable(new THREE.BoxGeometry(0.11, 0.15, 0.11));
  const t0CapGeo = trackDisposable(new THREE.ConeGeometry(0.13, 0.11, 4));

  // Tier 1 geometries (larger 2x3 paned lantern)
  const t1BaseGeo = trackDisposable(new THREE.BoxGeometry(0.21, 0.03, 0.21));
  const t1CoreGeo = trackDisposable(new THREE.BoxGeometry(0.17, 0.24, 0.17));
  const t1CapGeo = trackDisposable(new THREE.ConeGeometry(0.18, 0.12, 4));
  const t1CornerPostGeo = trackDisposable(new THREE.BoxGeometry(0.022, 0.25, 0.022));
  const t1VBarGeo = trackDisposable(new THREE.BoxGeometry(0.014, 0.24, 0.014));
  const t1HRingGeo = trackDisposable(new THREE.BoxGeometry(0.19, 0.014, 0.19));

  // Tier 2 & 3 geometries (larger 3x4 paned lantern + round lenses on Tier 3)
  const t2BaseGeo = trackDisposable(new THREE.BoxGeometry(0.27, 0.035, 0.27));
  const t2CoreGeo = trackDisposable(new THREE.BoxGeometry(0.22, 0.32, 0.22));
  const t2CollarGeo = trackDisposable(new THREE.BoxGeometry(0.25, 0.03, 0.25));
  const t2CapGeo = trackDisposable(new THREE.ConeGeometry(0.23, 0.14, 4));
  const t2CornerPostGeo = trackDisposable(new THREE.BoxGeometry(0.024, 0.33, 0.024));
  const t2VBarGeo = trackDisposable(new THREE.BoxGeometry(0.014, 0.32, 0.014));
  const t2HRingGeo = trackDisposable(new THREE.BoxGeometry(0.245, 0.014, 0.245));
  const t3BezelGeo = trackDisposable(new THREE.CylinderGeometry(0.082, 0.082, 0.018, 12));
  const t3LensGeo = trackDisposable(new THREE.CylinderGeometry(0.064, 0.072, 0.026, 12));

  const buildLanternTiers = (bulbMat: THREE.MeshBasicMaterial): THREE.Group[] => {
    // Tier 0: small, simple yellow lantern
    const t0 = new THREE.Group();
    const t0Bulb = new THREE.Mesh(t0BulbGeo, bulbMat);
    t0Bulb.position.y = 0.075;
    const t0Cap = new THREE.Mesh(t0CapGeo, trimMat);
    t0Cap.rotation.y = Math.PI / 4;
    t0Cap.position.y = 0.185;
    t0.add(t0Bulb, t0Cap);

    // Tier 1: slightly larger, 2x3 panes per side
    const t1 = new THREE.Group();
    const t1Base = new THREE.Mesh(t1BaseGeo, trimMat);
    const t1Core = new THREE.Mesh(t1CoreGeo, bulbMat);
    t1Core.position.y = 0.13;
    const t1Cap = new THREE.Mesh(t1CapGeo, trimMat);
    t1Cap.rotation.y = Math.PI / 4;
    t1Cap.position.y = 0.305;
    t1.add(t1Base, t1Core, t1Cap);

    for (const cx of [-0.088, 0.088]) {
      for (const cz of [-0.088, 0.088]) {
        const cp = new THREE.Mesh(t1CornerPostGeo, trimMat);
        cp.position.set(cx, 0.13, cz);
        t1.add(cp);
      }
    }
    for (const s of [-0.088, 0.088]) {
      const vz = new THREE.Mesh(t1VBarGeo, trimMat);
      vz.position.set(0, 0.13, s);
      const vx = new THREE.Mesh(t1VBarGeo, trimMat);
      vx.position.set(s, 0.13, 0);
      t1.add(vz, vx);
    }
    for (const ry of [0.09, 0.17]) {
      const ring = new THREE.Mesh(t1HRingGeo, trimMat);
      ring.position.y = ry;
      t1.add(ring);
    }

    // Helper for Tier 2 & 3 3x4 paned lantern body
    const make3x4Body = (includeLenses: boolean) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(t2BaseGeo, trimMat);
      const core = new THREE.Mesh(t2CoreGeo, bulbMat);
      core.position.y = 0.17;
      const collar = new THREE.Mesh(t2CollarGeo, brassMat);
      collar.position.y = 0.34;
      const cap = new THREE.Mesh(t2CapGeo, trimMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.y = 0.415;
      g.add(base, core, collar, cap);

      for (const cx of [-0.114, 0.114]) {
        for (const cz of [-0.114, 0.114]) {
          const cp = new THREE.Mesh(t2CornerPostGeo, trimMat);
          cp.position.set(cx, 0.17, cz);
          g.add(cp);
        }
      }
      // 2 inner vertical mullions per side -> 3 columns
      for (const s of [-0.114, 0.114]) {
        for (const offset of [-0.038, 0.038]) {
          const vz = new THREE.Mesh(t2VBarGeo, trimMat);
          vz.position.set(offset, 0.17, s);
          const vx = new THREE.Mesh(t2VBarGeo, trimMat);
          vx.position.set(s, 0.17, offset);
          g.add(vz, vx);
        }
      }
      // 3 horizontal bars -> 4 rows
      for (const ry of [0.09, 0.17, 0.25]) {
        const ring = new THREE.Mesh(t2HRingGeo, trimMat);
        ring.position.y = ry;
        g.add(ring);
      }

      if (includeLenses) {
        const faces: Array<{ pos: [number, number, number]; rot: [number, number, number] }> = [
          { pos: [0, 0.17, 0.116], rot: [Math.PI / 2, 0, 0] },
          { pos: [0, 0.17, -0.116], rot: [Math.PI / 2, 0, 0] },
          { pos: [0.116, 0.17, 0], rot: [0, 0, Math.PI / 2] },
          { pos: [-0.116, 0.17, 0], rot: [0, 0, Math.PI / 2] },
        ];
        for (const f of faces) {
          const bezel = new THREE.Mesh(t3BezelGeo, brassMat);
          bezel.position.set(f.pos[0], f.pos[1], f.pos[2]);
          bezel.rotation.set(f.rot[0], f.rot[1], f.rot[2]);
          const lens = new THREE.Mesh(t3LensGeo, lensGlowMat);
          lens.position.set(f.pos[0], f.pos[1], f.pos[2]);
          lens.rotation.set(f.rot[0], f.rot[1], f.rot[2]);
          g.add(bezel, lens);
        }
      }
      return g;
    };

    const t2 = make3x4Body(false);
    const t3 = make3x4Body(true);
    return [t0, t1, t2, t3];
  };

  const leftLanternTiers: THREE.Group[][] = [];
  const rightLanternTiers: THREE.Group[][] = [];

  for (const lx of [-halfW + 0.06, halfW - 0.06]) {
    const isLeft = lx < 0;
    for (const lz of [-halfL + 0.08, halfL - 0.08]) {
      const post = new THREE.Mesh(lanternPostGeo, trimMat);
      post.position.set(lx, deckY + 0.69, lz);
      cartGroup.add(post);

      const anchor = new THREE.Group();
      anchor.position.set(lx, deckY + 1.38, lz);
      cartGroup.add(anchor);

      const tiers = buildLanternTiers(
        isLeft ? leftLanternBulbMat : rightLanternBulbMat,
      );
      for (let t = 0; t < tiers.length; t++) {
        tiers[t].visible = t === 0;
        anchor.add(tiers[t]);
      }

      if (isLeft) {
        leftLanternTiers.push(tiers);
      } else {
        rightLanternTiers.push(tiers);
      }
    }
  }

  // Front headlamp housing & warm lens (no downward/forward cone rays)
  const headlampHousing = new THREE.Mesh(
    trackDisposable(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 8)),
    trimMat,
  );
  headlampHousing.rotation.x = Math.PI / 2;
  headlampHousing.position.set(0, deckY + 0.25, -halfL - 0.05);
  cartGroup.add(headlampHousing);

  const headlampLens = new THREE.Mesh(
    trackDisposable(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 8)),
    trackDisposable(new THREE.MeshBasicMaterial({ color: COLORS.lanternGlow })),
  );
  headlampLens.rotation.x = Math.PI / 2;
  headlampLens.position.set(0, deckY + 0.25, -halfL - 0.14);
  cartGroup.add(headlampLens);

  // --- Front Throttle Lever Pedestal ---
  const interactables: THREE.Object3D[] = [];

  const pedestalGroup = new THREE.Group();
  pedestalGroup.position.set(0, deckY, -1.42);
  cartGroup.add(pedestalGroup);

  const pedBody = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.32, 0.68, 0.24)),
    trimMat,
  );
  pedBody.position.set(0, 0.34, 0);
  pedestalGroup.add(pedBody);

  const readyStripMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0x374151 }),
  );
  const readyStrip = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.24, 0.05, 0.03)),
    readyStripMat,
  );
  readyStrip.position.set(0, 0.59, 0.125);
  pedestalGroup.add(readyStrip);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(0, 0.66, 0);
  pedestalGroup.add(leverPivot);

  const leverShaft = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.045, 0.32, 0.045)),
    railBarMat,
  );
  leverShaft.position.set(0, 0.15, 0);
  leverPivot.add(leverShaft);

  const leverHandleMat = makeLambert(COLORS.throttleRed);
  const leverHandle = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.2, 0.075, 0.085)),
    leverHandleMat,
  );
  leverHandle.position.set(0, 0.32, 0);
  leverPivot.add(leverHandle);

  const leverAnchor = new THREE.Object3D();
  leverAnchor.position.set(0, 0.32, 0);
  leverPivot.add(leverAnchor);

  const leverRingMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  const leverRing = new THREE.Mesh(
    trackDisposable(new THREE.RingGeometry(0.11, 0.145, 16)),
    leverRingMat,
  );
  leverRing.position.set(0, 0.32, 0.055);
  leverRing.visible = false;
  leverPivot.add(leverRing);

  const leverHitbox = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.42, 0.48, 0.42)),
    trackDisposable(new THREE.MeshBasicMaterial({ visible: false })),
  );
  leverHitbox.position.set(0, 0.22, 0);
  leverHitbox.userData.interactAction = 'nextWave' satisfies WorldInteractAction;
  leverPivot.add(leverHitbox);
  interactables.push(leverHitbox);

  // --- Front-Right Diegetic Cart Dashboard (Cart HP, Player HP, Wave, Cash, Overdrive) ---
  const dashPedestal = new THREE.Group();
  dashPedestal.position.set(0.58, deckY, -1.42);
  cartGroup.add(dashPedestal);

  const dashPedBody = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.62, 0.68, 0.24)),
    trimMat,
  );
  dashPedBody.position.set(0, 0.34, 0);
  dashPedestal.add(dashPedBody);

  const dashFrame = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.7, 0.4, 0.05)),
    trimMat,
  );
  dashFrame.position.set(0, 0.82, 0.02);
  dashFrame.rotation.x = -0.34;
  dashPedestal.add(dashFrame);

  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 512;
  dashCanvas.height = 280;
  const dashCtx = dashCanvas.getContext('2d')!;
  const dashTex = trackDisposable(new THREE.CanvasTexture(dashCanvas));
  dashTex.colorSpace = THREE.SRGBColorSpace;

  const dashScreen = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(0.64, 0.34)),
    trackDisposable(new THREE.MeshBasicMaterial({ map: dashTex })),
  );
  dashScreen.position.set(0, 0.82, 0.048);
  dashScreen.rotation.x = -0.34;
  dashPedestal.add(dashScreen);

  let lastDashSig = '';
  const drawDashboard = (state: GameState) => {
    const cartRatio = Math.max(0, Math.min(1, state.cartHp / Math.max(1, state.maxCartHp)));
    const remainingAlive = state.zombies.filter((z) => z.state !== 'dying').length;
    const leftTotal =
      remainingAlive + Math.max(0, state.waveTotalZombies - state.waveSpawnedZombies);

    dashCtx.fillStyle = '#0a0f1a';
    dashCtx.fillRect(0, 0, 512, 280);
    dashCtx.strokeStyle = state.cartHitFlashTimer > 0 ? '#ef4444' : '#334155';
    dashCtx.lineWidth = 8;
    dashCtx.strokeRect(4, 4, 504, 272);

    // Header row: WAVE | STATUS | CASH
    dashCtx.textAlign = 'left';
    dashCtx.fillStyle = '#94a3b8';
    dashCtx.font = 'bold 22px monospace';
    dashCtx.fillText(`WAVE ${state.wave}`, 24, 42);
    dashCtx.fillStyle = state.phase === 'wave' ? '#fbbf24' : '#34d399';
    dashCtx.fillText(
      state.phase === 'wave'
        ? `${leftTotal} LEFT`
        : state.phase === 'shop'
          ? 'TRADER'
          : state.phase === 'driving'
            ? 'MOVING'
            : '',
      148,
      42,
    );
    dashCtx.textAlign = 'right';
    dashCtx.fillStyle = '#34d399';
    dashCtx.font = 'bold 30px monospace';
    dashCtx.fillText(`$${state.cash}`, 488, 44);

    // CART HULL HP Bar (centered cleanly without player HP bar)
    dashCtx.textAlign = 'left';
    dashCtx.fillStyle = '#cbd5e1';
    dashCtx.font = 'bold 22px sans-serif';
    dashCtx.fillText('CART HULL', 24, 102);
    dashCtx.textAlign = 'right';
    dashCtx.fillStyle = '#f8fafc';
    dashCtx.font = 'bold 24px monospace';
    dashCtx.fillText(`${Math.ceil(state.cartHp)}/${state.maxCartHp}`, 488, 102);

    dashCtx.fillStyle = '#1e293b';
    dashCtx.fillRect(24, 118, 464, 50);
    dashCtx.fillStyle =
      cartRatio > 0.5 ? '#22c55e' : cartRatio > 0.25 ? '#f59e0b' : '#ef4444';
    dashCtx.fillRect(26, 120, Math.max(0, 460 * cartRatio), 46);

    // OVERDRIVE Lamp Bar
    const odReady = state.phase === 'wave' && state.overdriveCooldownWaves === 0;
    const odLocked = state.phase === 'wave' && state.overdriveCooldownWaves > 0;
    const inShopNow = state.phase === 'shop';
    dashCtx.fillStyle = odReady
      ? '#9a3412'
      : inShopNow
        ? '#065f46'
        : '#1e293b';
    dashCtx.fillRect(24, 200, 464, 54);
    dashCtx.strokeStyle = odReady
      ? '#f97316'
      : inShopNow
        ? '#34d399'
        : '#475569';
    dashCtx.lineWidth = 4;
    dashCtx.strokeRect(24, 200, 464, 54);
    dashCtx.textAlign = 'center';
    dashCtx.fillStyle = odReady
      ? '#ffedd5'
      : inShopNow
        ? '#d1fae5'
        : '#64748b';
    dashCtx.font = 'bold 22px monospace';
    dashCtx.fillText(
      odReady
        ? 'LEVER: OVERDRIVE READY'
        : odLocked
          ? 'OVERDRIVE COOLING'
          : inShopNow
            ? 'PULL LEVER: NEXT WAVE'
            : 'ENGINE RUNNING',
      256,
      235,
    );
    dashTex.needsUpdate = true;
  };

  // --- On-Cart Scrap Tray + Big Red CRUSH Button (front-left deck next to throttle lever) ---
  const scrapPedestal = new THREE.Group();
  scrapPedestal.position.set(-0.62, deckY, -1.42);
  cartGroup.add(scrapPedestal);

  const scrapPedBody = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.56, 0.68, 0.3)),
    trimMat,
  );
  scrapPedBody.position.set(0, 0.34, 0);
  scrapPedestal.add(scrapPedBody);

  const scrapBayGroup = new THREE.Group();
  scrapBayGroup.position.set(0, 0.695, 0);
  scrapPedestal.add(scrapBayGroup);

  const scrapBase = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.24, 0.03, 0.24)),
    makeLambert(0x3a1c1c),
  );
  scrapBase.position.set(-0.14, 0, 0);
  scrapBayGroup.add(scrapBase);

  const scrapAnchor = new THREE.Object3D();
  scrapAnchor.position.set(-0.14, 0.075, 0);
  scrapBayGroup.add(scrapAnchor);

  const scrapRingMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  const scrapRing = new THREE.Mesh(
    trackDisposable(new THREE.RingGeometry(0.075, 0.095, 16)),
    scrapRingMat,
  );
  scrapRing.rotation.x = -Math.PI / 2;
  scrapRing.position.set(-0.14, 0.025, 0);
  scrapRing.visible = false;
  scrapBayGroup.add(scrapRing);

  // Big Red CRUSH Button right beside the Scrap Tray
  const crushPedestalBlock = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.2, 0.08, 0.22)),
    makeLambert(0xca8a04),
  );
  crushPedestalBlock.position.set(0.14, 0.04, 0);
  scrapBayGroup.add(crushPedestalBlock);

  const crushCapMat = makeLambert(0xdc2626);
  const crushCap = new THREE.Mesh(
    trackDisposable(new THREE.CylinderGeometry(0.068, 0.076, 0.055, 12)),
    crushCapMat,
  );
  crushCap.position.set(0.14, 0.098, 0);
  scrapBayGroup.add(crushCap);

  const crushCanvas = document.createElement('canvas');
  crushCanvas.width = 256;
  crushCanvas.height = 96;
  const crushCtx = crushCanvas.getContext('2d')!;
  const crushTex = trackDisposable(new THREE.CanvasTexture(crushCanvas));
  crushTex.colorSpace = THREE.SRGBColorSpace;
  const crushSign = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(0.46, 0.17)),
    trackDisposable(new THREE.MeshBasicMaterial({ map: crushTex })),
  );
  crushSign.position.set(0, 0.56, 0.158);
  scrapPedestal.add(crushSign);

  const crushHitbox = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.28, 0.26, 0.28)),
    trackDisposable(new THREE.MeshBasicMaterial({ visible: false })),
  );
  crushHitbox.position.set(0.14, 0.11, 0);
  crushHitbox.userData.interactAction = 'crushScrap' satisfies WorldInteractAction;
  scrapBayGroup.add(crushHitbox);
  interactables.push(crushHitbox);

  // --- Rear Ammo Bench: Standard + 3 Special Ammo Crates (Incendiary, AP, Shock) ---
  const ammoBenchGroup = new THREE.Group();
  ammoBenchGroup.position.set(
    AMMO_BOX_CONFIG.localX,
    AMMO_BOX_CONFIG.localY,
    AMMO_BOX_CONFIG.localZ,
  );
  cartGroup.add(ammoBenchGroup);

  const benchLegsGeo = trackDisposable(new THREE.BoxGeometry(0.08, 0.56, 0.08));
  for (const bx of [-0.68, 0.68]) {
    for (const bz of [-0.14, 0.14]) {
      const leg = new THREE.Mesh(benchLegsGeo, trimMat);
      leg.position.set(bx, 0.28, bz);
      ammoBenchGroup.add(leg);
    }
  }
  const benchTop = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.56, 0.06, 0.4)),
    deckMat,
  );
  benchTop.position.set(0, 0.58, 0);
  ammoBenchGroup.add(benchTop);

  // Speed Loader emerald coil fins on rear bench back edge (Lv 1–3)
  const speedLoaderCoils: THREE.Mesh[] = [];
  const coilMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0x34d399 }),
  );
  const coilGeo = trackDisposable(new THREE.BoxGeometry(0.08, 0.18, 0.08));
  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(coilGeo, coilMat);
    coil.position.set(-0.2 + i * 0.2, 0.72, 0.18);
    coil.visible = false;
    ammoBenchGroup.add(coil);
    speedLoaderCoils.push(coil);
  }

  const ammoAnchorDefs: Array<{ type: AmmoTypeId; x: number }> = [
    { type: 'incendiary', x: -0.54 },
    { type: 'standard', x: -0.18 },
    { type: 'ap', x: 0.18 },
    { type: 'shock', x: 0.54 },
  ];

  const ammoAnchors: Record<AmmoTypeId, THREE.Object3D> = {
    standard: new THREE.Object3D(),
    incendiary: new THREE.Object3D(),
    ap: new THREE.Object3D(),
    shock: new THREE.Object3D(),
  };
  const ammoRings: Record<
    AmmoTypeId,
    { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }
  > = {} as Record<AmmoTypeId, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>;
  const specialCrateBars: Partial<
    Record<
      SpecialAmmoId,
      {
        canvas: HTMLCanvasElement;
        ctx: CanvasRenderingContext2D;
        tex: THREE.CanvasTexture;
        lidMat: THREE.MeshLambertMaterial;
      }
    >
  > = {};

  const crateGeo = trackDisposable(new THREE.BoxGeometry(0.29, 0.17, 0.25));
  const ringGeoAmmo = trackDisposable(new THREE.RingGeometry(0.062, 0.082, 16));

  for (const def of ammoAnchorDefs) {
    const cfg = AMMO_TYPES[def.type];
    const crateMat = makeLambert(cfg.crateColor);
    const crate = new THREE.Mesh(crateGeo, crateMat);
    crate.position.set(def.x, 0.695, 0);
    ammoBenchGroup.add(crate);

    const clasp = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.09, 0.055, 0.02)),
      brassMat,
    );
    clasp.position.set(def.x, 0.72, -0.13);
    ammoBenchGroup.add(clasp);

    const anchor = ammoAnchors[def.type];
    anchor.position.set(def.x, 0.835, 0);
    ammoBenchGroup.add(anchor);

    const rMat = trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0x64748b,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      }),
    );
    const rMesh = new THREE.Mesh(ringGeoAmmo, rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(def.x, 0.79, 0);
    rMesh.visible = false;
    ammoBenchGroup.add(rMesh);
    ammoRings[def.type] = { mesh: rMesh, mat: rMat };

    const cCanvas = document.createElement('canvas');
    cCanvas.width = 192;
    cCanvas.height = 80;
    const cCtx = cCanvas.getContext('2d')!;
    const cTex = trackDisposable(new THREE.CanvasTexture(cCanvas));
    cTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      trackDisposable(new THREE.PlaneGeometry(0.28, 0.11)),
      trackDisposable(new THREE.MeshBasicMaterial({ map: cTex })),
    );
    sign.position.set(def.x, 0.67, -0.145);
    sign.rotation.y = Math.PI;
    ammoBenchGroup.add(sign);

    if (def.type === 'standard') {
      cCtx.fillStyle = '#1e293b';
      cCtx.fillRect(0, 0, 192, 80);
      cCtx.fillStyle = '#d4a348';
      cCtx.font = 'bold 28px monospace';
      cCtx.textAlign = 'center';
      cCtx.fillText('STD ∞', 96, 50);
      cTex.needsUpdate = true;
    } else {
      specialCrateBars[def.type] = {
        canvas: cCanvas,
        ctx: cCtx,
        tex: cTex,
        lidMat: crateMat,
      };
    }
  }

  const ammoRefillAnchor = ammoAnchors.standard;
  let lastSpecialAmmoSig = '';
  const drawSpecialAmmoSigns = (state: GameState) => {
    for (const type of ['incendiary', 'ap', 'shock'] as const) {
      const ref = specialCrateBars[type];
      if (!ref) continue;
      const cfg = AMMO_TYPES[type];
      const count = state.specialAmmo[type];
      const hex = `#${cfg.bulletColor.toString(16).padStart(6, '0')}`;
      ref.ctx.fillStyle = count > 0 ? '#0f172a' : '#111827';
      ref.ctx.fillRect(0, 0, 192, 80);
      ref.ctx.strokeStyle = count > 0 ? hex : '#334155';
      ref.ctx.lineWidth = 6;
      ref.ctx.strokeRect(3, 3, 186, 74);
      ref.ctx.fillStyle = count > 0 ? hex : '#475569';
      ref.ctx.font = 'bold 26px monospace';
      ref.ctx.textAlign = 'center';
      ref.ctx.fillText(cfg.shortLabel, 96, 33);
      ref.ctx.fillStyle = count > 0 ? '#f8fafc' : '#64748b';
      ref.ctx.font = 'bold 26px monospace';
      ref.ctx.fillText(count > 0 ? `${count}` : 'EMPTY', 96, 65);
      ref.tex.needsUpdate = true;
      ref.lidMat.color.setHex(count > 0 ? cfg.crateColor : 0x1e2430);
    }
  };

  // --- Animated 3D Trader Truck (parks along +X side during shop phase) ---
  const truckGroup = new THREE.Group();
  truckGroup.position.set(
    TRADER_CONFIG.parkX,
    0,
    TRADER_CONFIG.parkZ + TRADER_CONFIG.entryOffsetZ,
  );
  truckGroup.visible = false;
  scene.add(truckGroup);

  const truckBody = new THREE.Group();
  truckGroup.add(truckBody);

  const truckPaintMat = makeLambert(0x2d4a5e);
  const truckAccentMat = makeLambert(0xd97706);
  const truckCabMat = makeLambert(0x223848);
  const truckDarkMat = makeLambert(0x161b26);
  const truckRoofStripMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xfde68a }),
  );
  const truckHeadlightMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
  );
  const truckTaillightMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );

  // Chassis & Tires
  const truckChassis = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.36, 0.22, 3.6)),
    truckDarkMat,
  );
  truckChassis.position.set(0, 0.42, 0.1);
  truckBody.add(truckChassis);

  const truckWheelGeo = trackDisposable(
    new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10),
  );
  const truckWheels: THREE.Mesh[] = [];
  for (const wz of [-1.18, 1.24]) {
    for (const wx of [-0.66, 0.66]) {
      const w = new THREE.Mesh(truckWheelGeo, truckDarkMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.32, wz);
      truckBody.add(w);
      truckWheels.push(w);
    }
  }

  // Front Cab (facing -Z)
  const cabLower = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.32, 0.92, 1.05)),
    truckCabMat,
  );
  cabLower.position.set(0, 0.98, -1.25);
  truckBody.add(cabLower);

  const cabUpper = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.26, 0.64, 0.78)),
    truckCabMat,
  );
  cabUpper.position.set(0, 1.72, -1.12);
  truckBody.add(cabUpper);

  const windshield = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.12, 0.44, 0.05)),
    trackDisposable(new THREE.MeshBasicMaterial({ color: 0x38bdf8 })),
  );
  windshield.position.set(0, 1.74, -1.52);
  truckBody.add(windshield);

  // Amber stripe & headlights / taillights
  const frontBumper = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.42, 0.16, 0.14)),
    truckDarkMat,
  );
  frontBumper.position.set(0, 0.48, -1.78);
  truckBody.add(frontBumper);

  for (const hx of [-0.46, 0.46]) {
    const hl = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.2, 0.12, 0.05)),
      truckHeadlightMat,
    );
    hl.position.set(hx, 0.78, -1.79);
    truckBody.add(hl);

    const tl = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.18, 0.1, 0.05)),
      truckTaillightMat,
    );
    tl.position.set(hx, 0.68, 1.92);
    truckBody.add(tl);
  }

  // Cargo Box (open on the -X cart-facing side)
  const cargoRoof = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.44, 0.12, 2.58)),
    truckPaintMat,
  );
  cargoRoof.position.set(0, 2.48, 0.6);
  truckBody.add(cargoRoof);

  const cargoFloor = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.44, 0.14, 2.58)),
    truckDarkMat,
  );
  cargoFloor.position.set(0, 0.58, 0.6);
  truckBody.add(cargoFloor);

  const cargoBackWall = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.1, 1.84, 2.58)),
    truckPaintMat,
  );
  cargoBackWall.position.set(0.67, 1.54, 0.6);
  truckBody.add(cargoBackWall);

  const cargoFrontBulkhead = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.44, 1.84, 0.1)),
    truckPaintMat,
  );
  cargoFrontBulkhead.position.set(0, 1.54, -0.64);
  truckBody.add(cargoFrontBulkhead);

  const cargoRearBulkhead = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.44, 1.84, 0.1)),
    truckPaintMat,
  );
  cargoRearBulkhead.position.set(0, 1.54, 1.84);
  truckBody.add(cargoRearBulkhead);

  const cargoStripe = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.06, 0.14, 2.56)),
    truckAccentMat,
  );
  cargoStripe.position.set(-0.7, 0.72, 0.6);
  truckBody.add(cargoStripe);

  // Warm interior bar light (emissive mesh, zero dynamic point lights)
  const bayLightBar = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.14, 0.06, 2.2)),
    truckRoofStripMat,
  );
  bayLightBar.position.set(-0.4, 2.38, 0.6);
  truckBody.add(bayLightBar);

  // Short Upper Hydraulic Awning Door on -X side (stays well above eye level & outside cart deck)
  const awningPivot = new THREE.Group();
  awningPivot.position.set(-0.72, 2.42, 0.6);
  truckBody.add(awningPivot);

  const awningPanel = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.06, 0.8, 2.36)),
    truckPaintMat,
  );
  awningPanel.position.set(0, -0.4, 0);
  awningPivot.add(awningPanel);

  const awningStripe = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.075, 0.14, 2.36)),
    truckAccentMat,
  );
  awningStripe.position.set(0, -0.42, 0);
  awningPivot.add(awningStripe);

  // Fold-Out Service Counter on -X side (folds UP to seal lower opening when closed)
  const counterPivot = new THREE.Group();
  counterPivot.position.set(-0.72, 1.12, 0.6);
  truckBody.add(counterPivot);

  const counterBoard = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.5, 0.06, 2.36)),
    deckMat,
  );
  counterBoard.position.set(-0.24, 0, 0);
  counterPivot.add(counterBoard);

  // Inside Shop Display Wall (faces -X toward the cart)
  const displayGroup = new THREE.Group();
  displayGroup.position.set(-0.22, 1.76, 0.52);
  displayGroup.rotation.y = -Math.PI / 2;
  truckBody.add(displayGroup);

  const headerCanvas = document.createElement('canvas');
  headerCanvas.width = 768;
  headerCanvas.height = 96;
  const headerCtx = headerCanvas.getContext('2d')!;
  const headerTex = trackDisposable(new THREE.CanvasTexture(headerCanvas));
  headerTex.colorSpace = THREE.SRGBColorSpace;
  const headerPlane = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(2.15, 0.25)),
    trackDisposable(new THREE.MeshBasicMaterial({ map: headerTex })),
  );
  headerPlane.position.set(0, 0.44, 0.02);
  displayGroup.add(headerPlane);

  const offerSlots: OfferCardSlot[] = [];
  const cardPositions: Array<{ x: number; y: number }> = [
    { x: -0.53, y: 0.13 },
    { x: 0.53, y: 0.13 },
    { x: -0.53, y: -0.25 },
    { x: 0.53, y: -0.25 },
  ];

  for (let i = 0; i < 4; i++) {
    const action = `offer:${i}` as WorldInteractAction;
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 176;
    const ctx = canvas.getContext('2d')!;
    const texture = trackDisposable(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;

    const faceMat = trackDisposable(new THREE.MeshBasicMaterial({ map: texture }));
    const hitMesh = new THREE.Mesh(
      trackDisposable(new THREE.PlaneGeometry(1.0, 0.35)),
      faceMat,
    );
    hitMesh.position.set(cardPositions[i].x, cardPositions[i].y, 0.02);
    hitMesh.userData.interactAction = action;
    displayGroup.add(hitMesh);
    interactables.push(hitMesh);

    offerSlots.push({
      index: i,
      action,
      hitMesh,
      faceMat,
      canvas,
      ctx,
      texture,
      baseX: cardPositions[i].x,
      baseY: cardPositions[i].y,
      errorTimer: 0,
    });
  }

  // --- VR Game Over ("DERAILED") 3D Panel (visible right inside WebXR headset) ---
  const gameOverGroup = new THREE.Group();
  gameOverGroup.visible = false;
  gameOverGroup.renderOrder = 30;
  scene.add(gameOverGroup);

  const goCanvas = document.createElement('canvas');
  goCanvas.width = 640;
  goCanvas.height = 400;
  const goCtx = goCanvas.getContext('2d')!;
  const goTex = trackDisposable(new THREE.CanvasTexture(goCanvas));
  goTex.colorSpace = THREE.SRGBColorSpace;
  const goPanelMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      map: goTex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const goPanel = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(1.18, 0.74)),
    goPanelMat,
  );
  goPanel.renderOrder = 30;
  gameOverGroup.add(goPanel);

  const retryHitbox = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(0.62, 0.19)),
    trackDisposable(new THREE.MeshBasicMaterial({ visible: false })),
  );
  retryHitbox.position.set(0, -0.22, 0.02);
  retryHitbox.userData.interactAction = 'restart' satisfies WorldInteractAction;
  gameOverGroup.add(retryHitbox);
  const gameOverInteractables: THREE.Object3D[] = [retryHitbox];

  const drawGameOverPanel = (state: GameState, retryHovered: boolean) => {
    goCtx.clearRect(0, 0, 640, 400);
    goCtx.fillStyle = 'rgba(12, 10, 18, 0.94)';
    goCtx.fillRect(0, 0, 640, 400);
    goCtx.strokeStyle = '#ef4444';
    goCtx.lineWidth = 10;
    goCtx.strokeRect(5, 5, 630, 390);

    goCtx.textAlign = 'center';
    goCtx.fillStyle = '#f87171';
    goCtx.font = 'bold 64px sans-serif';
    goCtx.fillText('DERAILED', 320, 88);

    goCtx.fillStyle = '#cbd5e1';
    goCtx.font = '24px sans-serif';
    goCtx.fillText(`Reached Wave ${state.wave}`, 320, 134);

    // 3 Stat boxes
    const stats = [
      { label: 'KILLS', val: `${state.kills}`, x: 140, color: '#f8fafc' },
      { label: 'HEADSHOTS', val: `${state.headshots}`, x: 320, color: '#fbbf24' },
      { label: 'CASH', val: `$${state.cash}`, x: 500, color: '#34d399' },
    ];
    for (const st of stats) {
      goCtx.fillStyle = '#1e293b';
      goCtx.fillRect(st.x - 76, 162, 152, 82);
      goCtx.fillStyle = '#94a3b8';
      goCtx.font = 'bold 17px monospace';
      goCtx.fillText(st.label, st.x, 190);
      goCtx.fillStyle = st.color;
      goCtx.font = 'bold 34px monospace';
      goCtx.fillText(st.val, st.x, 230);
    }

    // High-contrast Retry button
    goCtx.fillStyle = retryHovered ? '#f87171' : '#dc2626';
    goCtx.fillRect(160, 278, 320, 82);
    goCtx.strokeStyle = '#fecaca';
    goCtx.lineWidth = retryHovered ? 8 : 4;
    goCtx.strokeRect(160, 278, 320, 82);
    goCtx.fillStyle = '#ffffff';
    goCtx.font = 'bold 36px sans-serif';
    goCtx.fillText('PLAY AGAIN', 320, 331);
    goTex.needsUpdate = true;
  };

  let lastGameOverHover = false;
  let lastGameOverState: GameState | null = null;
  const _goCamPos = new THREE.Vector3();
  const _goCamDir = new THREE.Vector3();

  let hoveredObject: THREE.Object3D | null = null;
  let lastShopKey = '';
  let lastScrapSig = '';
  let currentLeverAngle = -0.35;

  type TruckAnimState =
    | 'hidden'
    | 'approaching'
    | 'parkedClosed'
    | 'opening'
    | 'open'
    | 'closing'
    | 'behind';
  let truckAnimState: TruckAnimState = 'hidden';
  let truckAnimTimer = 0;
  let truckSideSign = 1; // +1 = right (+X), -1 = left (-X)
  let autoOpenWhenParked = false;
  let openEventPending = false;

  const applyTruckSide = (side: ZombieSide) => {
    // s = +1 when parked on right (+X), facing cart toward -X
    // s = -1 when parked on left (-X), facing cart toward +X (cab still faces forward -Z)
    const s = side === 'right' ? 1 : -1;
    truckSideSign = s;
    truckGroup.position.x = s * TRADER_CONFIG.parkX;

    cargoBackWall.position.x = s * 0.67;
    cargoStripe.position.x = s * -0.7;
    bayLightBar.position.x = s * -0.4;

    awningPivot.position.x = s * -0.72;
    counterPivot.position.x = s * -0.72;
    counterBoard.position.x = s * -0.24;

    displayGroup.position.x = s * -0.22;
    displayGroup.rotation.y = s * (-Math.PI / 2);
  };

  applyTruckSide('right');

  const drawOfferCard = (
    slot: OfferCardSlot,
    offer: ShopOffer | undefined,
    state: GameState,
    freeHandAvailable: boolean,
  ) => {
    const { ctx, canvas } = slot;
    const isHovered = hoveredObject === slot.hitMesh;
    const isSold = Boolean(state.soldOffers[slot.index]);
    const isErrorFlash = slot.errorTimer > 0;

    if (!offer || isSold) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = isErrorFlash ? '#ef4444' : '#1e293b';
      ctx.lineWidth = isErrorFlash ? 9 : 4;
      ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isSold ? 'SOLD' : 'SOLD OUT', canvas.width / 2, 86);
      if (offer && isSold) {
        const soldLabel =
          offer.kind === 'repair'
            ? 'REPAIR CART'
            : offer.kind === 'upgrade'
              ? UPGRADES[offer.upgradeId].label.toUpperCase()
              : offer.kind === 'attachment'
                ? ATTACHMENTS[offer.attachmentId].label.toUpperCase()
                : offer.kind === 'weapon'
                  ? WEAPONS[offer.weaponId].name.toUpperCase()
                  : offer.kind === 'ammoCrate'
                    ? AMMO_TYPES[offer.ammoType].label.toUpperCase()
                    : MAG_TIERS[offer.capacity].label.toUpperCase();
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(soldLabel, canvas.width / 2, 124);
      }
      slot.texture.needsUpdate = true;
      return;
    }

    const cost = getOfferCost(state, offer);

    let title = '';
    let subtitle = '';
    let badge = '';
    let needsFreeHand = false;
    let alreadyOwnedOrFull = false;

    if (offer.kind === 'repair') {
      const missing = Math.max(0, Math.ceil(state.maxCartHp - state.cartHp));
      title = 'REPAIR CART';
      subtitle = missing > 0 ? `Restore +${missing} HP ($1/HP)` : 'Cart at Full HP';
      badge = 'FIX';
      alreadyOwnedOrFull = missing <= 0;
    } else if (offer.kind === 'upgrade') {
      const cfg = UPGRADES[offer.upgradeId];
      const lvl = state.upgrades[offer.upgradeId];
      title = cfg.label.toUpperCase();
      subtitle = `${cfg.description} · Lv ${lvl}/${cfg.maxLevel}`;
      badge = 'UPG';
      alreadyOwnedOrFull = lvl >= cfg.maxLevel;
    } else if (offer.kind === 'attachment') {
      const cfg = ATTACHMENTS[offer.attachmentId];
      title = cfg.label.toUpperCase();
      subtitle = cfg.description;
      badge = 'MOD';
      alreadyOwnedOrFull = !state.guns.some((g) =>
        gunNeedsAttachment(g, offer.attachmentId),
      );
      if (alreadyOwnedOrFull) subtitle = 'Already Equipped';
    } else if (offer.kind === 'weapon') {
      const cfg = WEAPONS[offer.weaponId];
      const ownedCount = state.guns.filter((g) => g.weaponId === offer.weaponId).length;
      title = cfg.name.toUpperCase();
      subtitle =
        ownedCount > 0
          ? `${cfg.description} · Owned x${ownedCount}`
          : `${cfg.description} · No clip`;
      badge = cfg.shortLabel;
      needsFreeHand = !freeHandAvailable;
    } else if (offer.kind === 'ammoCrate') {
      const cfg = AMMO_TYPES[offer.ammoType];
      title = cfg.label.toUpperCase();
      subtitle = cfg.description;
      badge = cfg.shortLabel;
    } else {
      const tier = MAG_TIERS[offer.capacity];
      title = tier.label.toUpperCase();
      subtitle = `Full ${tier.capacity}-rd clip · Fits all guns`;
      badge = `${tier.capacity}x`;
      needsFreeHand = !freeHandAvailable;
    }

    const canAfford = state.cash >= cost;
    const blockedByHand = needsFreeHand && !alreadyOwnedOrFull;
    const purchasable = !alreadyOwnedOrFull && !blockedByHand && canAfford;

    // Card background & border
    if (blockedByHand || alreadyOwnedOrFull) {
      ctx.fillStyle = isHovered ? '#1f2530' : '#161b24';
    } else if (purchasable) {
      ctx.fillStyle = isHovered ? '#1e3a5f' : '#13233b';
    } else {
      ctx.fillStyle = isHovered ? '#231b22' : '#141722';
    }
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = isErrorFlash
      ? '#ef4444'
      : blockedByHand
        ? isHovered
          ? '#94a3b8'
          : '#475569'
        : alreadyOwnedOrFull
          ? '#334155'
          : purchasable
            ? isHovered
              ? '#fbbf24'
              : '#38bdf8'
            : isHovered
              ? '#f87171'
              : '#475569';
    ctx.lineWidth = isErrorFlash || isHovered ? 9 : 5;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

    // Left badge pill
    ctx.fillStyle = blockedByHand
      ? '#334155'
      : offer.kind === 'weapon'
        ? '#7c2d12'
        : offer.kind === 'magazine'
          ? '#065f46'
          : offer.kind === 'attachment'
            ? '#1e40af'
            : offer.kind === 'repair'
              ? '#92400e'
              : '#334155';
    ctx.fillRect(18, 22, 76, 52);
    ctx.fillStyle = blockedByHand ? '#94a3b8' : '#f8fafc';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(badge, 56, 56);

    // Title
    ctx.fillStyle = blockedByHand || alreadyOwnedOrFull ? '#94a3b8' : '#f8fafc';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, 108, 56);

    // Price
    ctx.fillStyle = alreadyOwnedOrFull
      ? '#64748b'
      : blockedByHand
        ? '#94a3b8'
        : canAfford
          ? '#fbbf24'
          : '#ef4444';
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(alreadyOwnedOrFull ? 'DONE' : `$${cost}`, canvas.width - 20, 56);

    // Subtitle or "You need an empty hand for this"
    if (blockedByHand) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('You need an empty hand for this', 20, 128);
      ctx.fillStyle = '#64748b';
      ctx.font = '18px sans-serif';
      ctx.fillText('Holster gun or belt a clip first', 20, 155);
    } else {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '22px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(subtitle, 20, 128);
    }

    // Rarity label in bottom-right corner
    if (offer.kind !== 'repair') {
      const rarity = getOfferRarity(offer);
      ctx.fillStyle = RARITY_COLORS[rarity];
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(RARITY_LABELS[rarity], canvas.width - 20, 155);
    }

    slot.texture.needsUpdate = true;
  };

  const drawCrushSign = (state: GameState) => {
    const scrapMag = getMagAtLocation(state, 'scrap');
    const scrapGun = getGunAtLocation(state, 'scrap');
    const isLastGun = Boolean(scrapGun) && state.guns.length <= 1;
    const hasCrushable = Boolean(scrapMag) || (Boolean(scrapGun) && !isLastGun);
    const crushHovered = hoveredObject === crushHitbox;
    crushCtx.fillStyle = hasCrushable
      ? crushHovered
        ? '#dc2626'
        : '#991b1b'
      : isLastGun
        ? '#3f2e17'
        : '#1e293b';
    crushCtx.fillRect(0, 0, crushCanvas.width, crushCanvas.height);
    crushCtx.strokeStyle = hasCrushable
      ? '#fca5a5'
      : isLastGun
        ? '#f59e0b'
        : '#475569';
    crushCtx.lineWidth = 6;
    crushCtx.strokeRect(3, 3, crushCanvas.width - 6, crushCanvas.height - 6);
    crushCtx.fillStyle = hasCrushable
      ? '#ffffff'
      : isLastGun
        ? '#fde68a'
        : '#94a3b8';
    crushCtx.font = 'bold 28px sans-serif';
    crushCtx.textAlign = 'center';
    if (scrapMag) {
      const refund = MAG_TIERS[scrapMag.maxAmmo].scrapRefund;
      crushCtx.fillText('CRUSH CLIP', crushCanvas.width / 2, 42);
      crushCtx.fillStyle = '#fde047';
      crushCtx.font = 'bold 24px monospace';
      crushCtx.fillText(`+$${refund}`, crushCanvas.width / 2, 76);
    } else if (scrapGun) {
      if (isLastGun) {
        crushCtx.fillText('KEEP 1 GUN', crushCanvas.width / 2, 42);
        crushCtx.font = '18px sans-serif';
        crushCtx.fillText('Cannot scrap last', crushCanvas.width / 2, 74);
      } else {
        const refund = WEAPONS[scrapGun.weaponId].scrapRefund;
        crushCtx.fillText('CRUSH GUN', crushCanvas.width / 2, 42);
        crushCtx.fillStyle = '#fde047';
        crushCtx.font = 'bold 24px monospace';
        crushCtx.fillText(`+$${refund}`, crushCanvas.width / 2, 76);
      }
    } else {
      crushCtx.fillText('SCRAP TRAY', crushCanvas.width / 2, 42);
      crushCtx.font = '18px sans-serif';
      crushCtx.fillText('Drop gun or clip', crushCanvas.width / 2, 74);
    }
    crushTex.needsUpdate = true;
    crushCapMat.color.setHex(
      hasCrushable ? (crushHovered ? 0xff4d4d : 0xdc2626) : 0x5c2626,
    );
  };

  const drawShopBoard = (state: GameState) => {
    headerCtx.fillStyle = '#0f172a';
    headerCtx.fillRect(0, 0, headerCanvas.width, headerCanvas.height);
    headerCtx.fillStyle = '#f59e0b';
    headerCtx.font = 'bold 32px sans-serif';
    headerCtx.textAlign = 'left';
    headerCtx.fillText(`TRADER TRUCK · WAVE ${state.wave}`, 20, 40);
    headerCtx.fillStyle = '#34d399';
    headerCtx.font = 'bold 34px monospace';
    headerCtx.textAlign = 'right';
    headerCtx.fillText(`$${state.cash}`, headerCanvas.width - 20, 42);
    headerCtx.fillStyle = '#94a3b8';
    headerCtx.font = '19px sans-serif';
    headerCtx.textAlign = 'left';
    headerCtx.fillText(
      `CART ${Math.ceil(state.cartHp)}/${state.maxCartHp} HP · PULL FRONT RED LEVER FOR NEXT WAVE`,
      20,
      78,
    );
    headerTex.needsUpdate = true;

    const freeHand = hasAnyFreeHand(state);
    for (let i = 0; i < offerSlots.length; i++) {
      drawOfferCard(offerSlots[i], state.shopOffers[i], state, freeHand);
    }

    drawCrushSign(state);
  };

  const getInteractPrompt = (
    obj: THREE.Object3D | null,
    state: GameState,
  ): string | null => {
    if (!obj || state.phase !== 'shop') return null;
    const action = obj.userData?.interactAction as WorldInteractAction | undefined;
    if (!action) return null;

    if (action === 'nextWave') {
      return `Start Wave ${state.wave + 1} [Trigger / E / Click]`;
    }
    if (action === 'crushScrap') {
      const scrapMag = getMagAtLocation(state, 'scrap');
      const scrapGun = getGunAtLocation(state, 'scrap');
      if (scrapMag) {
        const refund = MAG_TIERS[scrapMag.maxAmmo].scrapRefund;
        return `Crush ${scrapMag.maxAmmo}-Rd Clip for +$${refund} [Trigger / E / Click]`;
      }
      if (scrapGun) {
        if (state.guns.length <= 1) return 'Cannot crush your last weapon';
        const refund = WEAPONS[scrapGun.weaponId].scrapRefund;
        return `Crush ${WEAPONS[scrapGun.weaponId].name} for +$${refund} [Trigger / E / Click]`;
      }
      return 'Drop a gun or clip onto the Scrap Tray first';
    }
    if (action.startsWith('offer:')) {
      const idx = Number(action.slice(6));
      if (state.soldOffers[idx]) return 'Already bought from this trader';
      const offer = state.shopOffers[idx];
      if (!offer) return null;
      const cost = getOfferCost(state, offer);

      if (
        (offer.kind === 'magazine' || offer.kind === 'weapon') &&
        !hasAnyFreeHand(state)
      ) {
        return 'You need an empty hand for this';
      }
      if (offer.kind === 'repair') {
        if (state.cartHp >= state.maxCartHp) return 'Cart already full';
        return state.cash >= cost
          ? `Repair Cart · $${cost} [Trigger / E / Click]`
          : `Repair Cart · Need $${cost}`;
      }
      if (offer.kind === 'upgrade') {
        const cfg = UPGRADES[offer.upgradeId];
        if (state.upgrades[offer.upgradeId] >= cfg.maxLevel) return `${cfg.label} · Maxed`;
        return state.cash >= cost
          ? `Buy ${cfg.label} · $${cost}`
          : `${cfg.label} · Need $${cost}`;
      }
      if (offer.kind === 'attachment') {
        const cfg = ATTACHMENTS[offer.attachmentId];
        const needed = state.guns.some((g) =>
          gunNeedsAttachment(g, offer.attachmentId),
        );
        if (!needed) return `${cfg.label} · Equipped`;
        return state.cash >= cost
          ? `Buy ${cfg.label} · $${cost}`
          : `${cfg.label} · Need $${cost}`;
      }
      if (offer.kind === 'weapon') {
        const cfg = WEAPONS[offer.weaponId];
        return state.cash >= cost
          ? `Buy ${cfg.name} (No Clip) · $${cost}`
          : `${cfg.name} · Need $${cost}`;
      }
      if (offer.kind === 'ammoCrate') {
        const cfg = AMMO_TYPES[offer.ammoType];
        return state.cash >= cost
          ? `Buy ${cfg.label} (+200 rds) · $${cost}`
          : `${cfg.label} · Need $${cost}`;
      }
      const tier = MAG_TIERS[offer.capacity];
      return state.cash >= cost
        ? `Buy ${tier.label} · $${cost}`
        : `${tier.label} · Need $${cost}`;
    }
    return null;
  };

  const lanternGlowPalette = [0xe89b2d, 0xffcf6e, 0xfff1d6, 0xfffdf6];

  return {
    cartGroup,
    interactables,
    ammoRefillAnchor,
    ammoAnchors,
    scrapAnchor,
    leverAnchor,
    setAmmoBoxHighlight(
      highlighted: boolean,
      refilling: boolean,
      type: AmmoTypeId = 'standard',
      quickHighlight = false,
    ) {
      const r = ammoRings[type];
      if (!r) return;
      r.mesh.visible = highlighted || refilling || quickHighlight;
      if (quickHighlight) {
        r.mat.color.setHex(0x38bdf8);
        r.mat.opacity = 0.96;
      } else if (refilling) {
        r.mat.color.setHex(0x34d399);
        r.mat.opacity = 0.92;
      } else if (highlighted) {
        r.mat.color.setHex(0xfbbf24);
        r.mat.opacity = 0.88;
      }
    },
    setScrapHighlight(highlighted: boolean, hasMagInTray: boolean) {
      scrapRing.visible = highlighted || hasMagInTray;
      if (highlighted) {
        scrapRingMat.color.setHex(0xef4444);
        scrapRingMat.opacity = 0.95;
      } else if (hasMagInTray) {
        scrapRingMat.color.setHex(0xfca5a5);
        scrapRingMat.opacity = 0.72;
      }
    },
    setLeverOverdriveHighlight(active: boolean) {
      leverRing.visible = active;
      leverHandleMat.color.setHex(active ? 0xff7a18 : COLORS.throttleRed);
    },
    showGameOverPanel(state: GameState, camera: THREE.Camera) {
      lastGameOverState = state;
      camera.getWorldPosition(_goCamPos);
      camera.getWorldDirection(_goCamDir);
      _goCamDir.y = 0;
      if (_goCamDir.lengthSq() < 0.001) _goCamDir.set(0, 0, -1);
      _goCamDir.normalize();
      gameOverGroup.position.set(
        _goCamPos.x + _goCamDir.x * 1.48,
        Math.max(CART_CONFIG.deckY + 1.15, _goCamPos.y - 0.04),
        _goCamPos.z + _goCamDir.z * 1.48,
      );
      gameOverGroup.lookAt(_goCamPos.x, gameOverGroup.position.y, _goCamPos.z);
      gameOverGroup.visible = true;
      lastGameOverHover = false;
      drawGameOverPanel(state, false);
    },
    hideGameOverPanel() {
      gameOverGroup.visible = false;
      lastGameOverState = null;
    },
    getGameOverInteractables() {
      return gameOverInteractables;
    },
    triggerTruckArrival(side: ZombieSide, autoOpen: boolean) {
      applyTruckSide(side);
      truckGroup.visible = true;
      truckAnimState = 'approaching';
      truckAnimTimer = 0;
      autoOpenWhenParked = autoOpen;
      openEventPending = false;
      truckGroup.position.set(
        truckSideSign * TRADER_CONFIG.parkX,
        0,
        TRADER_CONFIG.parkZ + TRADER_CONFIG.entryOffsetZ,
      );
      truckBody.rotation.set(0, 0, 0);
      truckBody.position.y = 0;
      awningPivot.rotation.z = 0;
      counterPivot.rotation.z = truckSideSign * (-Math.PI / 2);
      lastShopKey = '';
    },
    openTruckShop(fallbackSide: ZombieSide) {
      if (truckAnimState === 'hidden' || truckAnimState === 'behind') {
        applyTruckSide(fallbackSide);
        truckGroup.visible = true;
        truckAnimState = 'approaching';
        truckAnimTimer = 0;
        autoOpenWhenParked = true;
        openEventPending = false;
        truckGroup.position.set(
          truckSideSign * TRADER_CONFIG.parkX,
          0,
          TRADER_CONFIG.parkZ + TRADER_CONFIG.entryOffsetZ,
        );
        awningPivot.rotation.z = 0;
        counterPivot.rotation.z = truckSideSign * (-Math.PI / 2);
      } else if (truckAnimState === 'approaching') {
        autoOpenWhenParked = true;
      } else if (truckAnimState === 'parkedClosed') {
        truckAnimState = 'opening';
        truckAnimTimer = 0;
        openEventPending = true;
      }
      lastShopKey = '';
    },
    triggerTruckDeparture() {
      autoOpenWhenParked = false;
      openEventPending = false;
      // Keep the awning & counter open as the train pulls away behind the parked truck
      if (truckAnimState !== 'hidden') {
        truckAnimState = 'behind';
        truckAnimTimer = 0;
      }
    },
    triggerOfferError(offerIndex: number) {
      const slot = offerSlots[offerIndex];
      if (!slot) return;
      slot.errorTimer = 0.38;
      lastShopKey = '';
    },
    resetTruck() {
      truckAnimState = 'hidden';
      autoOpenWhenParked = false;
      openEventPending = false;
      truckAnimTimer = 0;
      truckGroup.visible = false;
      truckBody.rotation.set(0, 0, 0);
      truckBody.position.y = 0;
      awningPivot.rotation.z = 0;
      counterPivot.rotation.z = truckSideSign * (-Math.PI / 2);
      lastShopKey = '';
    },
    isShopInteractive() {
      return truckAnimState === 'open' || truckAnimState === 'opening';
    },
    setHoveredInteractable(obj: THREE.Object3D | null) {
      if (hoveredObject !== obj) {
        hoveredObject = obj;
        lastShopKey = '';
      }
      const leverHovered = obj === leverHitbox;
      leverHandleMat.color.setHex(leverHovered ? 0xff5b4a : COLORS.throttleRed);
      const retryHovered = obj === retryHitbox;
      if (gameOverGroup.visible && lastGameOverState && retryHovered !== lastGameOverHover) {
        lastGameOverHover = retryHovered;
        drawGameOverPanel(lastGameOverState, retryHovered);
      }
    },
    getInteractPrompt,
    refreshShopBoard(state: GameState) {
      lastShopKey = '';
      drawShopBoard(state);
    },
    update(dt: number, state: GameState, onTruckOpened?: () => void) {
      // Smoothly update per-side directional fog distance based on lantern upgrades
      const targetLeftScale = getLanternFogScale(state.upgrades.leftLantern);
      const targetRightScale = getLanternFogScale(state.upgrades.rightLantern);
      FOG_UNIFORMS.uLeftFogScale.value = THREE.MathUtils.damp(
        FOG_UNIFORMS.uLeftFogScale.value,
        targetLeftScale,
        4.5,
        dt,
      );
      FOG_UNIFORMS.uRightFogScale.value = THREE.MathUtils.damp(
        FOG_UNIFORMS.uRightFogScale.value,
        targetRightScale,
        4.5,
        dt,
      );

      // Swap progressive 3D lantern tiers & glow whiteness per side
      const leftLvl = Math.min(3, state.upgrades.leftLantern);
      const rightLvl = Math.min(3, state.upgrades.rightLantern);
      leftLanternBulbMat.color.setHex(lanternGlowPalette[leftLvl]);
      rightLanternBulbMat.color.setHex(lanternGlowPalette[rightLvl]);
      for (let i = 0; i < leftLanternTiers.length; i++) {
        const tiers = leftLanternTiers[i];
        for (let t = 0; t < tiers.length; t++) {
          tiers[t].visible = t === leftLvl;
        }
      }
      for (let i = 0; i < rightLanternTiers.length; i++) {
        const tiers = rightLanternTiers[i];
        for (let t = 0; t < tiers.length; t++) {
          tiers[t].visible = t === rightLvl;
        }
      }

      // Sync Speed Loader emerald coils on rear bench (Lv 1–3)
      const speedLvl = Math.min(3, state.upgrades.speedLoader);
      for (let i = 0; i < speedLoaderCoils.length; i++) {
        speedLoaderCoils[i].visible = i < speedLvl;
      }

      // Sync Barbed Rail spike tiers on left & right guardrails (2 grounded levels)
      const leftBarbedLvl = Math.min(2, state.upgrades.leftBarbed);
      const rightBarbedLvl = Math.min(2, state.upgrades.rightBarbed);
      for (let i = 0; i < leftBarbedTiers.length; i++) {
        leftBarbedTiers[i].visible = i === leftBarbedLvl - 1;
      }
      for (let i = 0; i < rightBarbedTiers.length; i++) {
        rightBarbedTiers[i].visible = i === rightBarbedLvl - 1;
      }

      // Update special ammo crate reserve counters when changed
      const specialSig = `${state.specialAmmo.incendiary}|${state.specialAmmo.ap}|${state.specialAmmo.shock}`;
      if (specialSig !== lastSpecialAmmoSig) {
        lastSpecialAmmoSig = specialSig;
        drawSpecialAmmoSigns(state);
      }

      // Trader Truck arrival / idle / opening / parked-departure state machine
      if (state.phase === 'title' || state.phase === 'gameover') {
        if (truckAnimState !== 'hidden') {
          truckAnimState = 'hidden';
          autoOpenWhenParked = false;
          openEventPending = false;
          truckGroup.visible = false;
          truckBody.rotation.set(0, 0, 0);
          truckBody.position.y = 0;
        }
      } else if (truckAnimState === 'approaching') {
        truckAnimTimer += dt;
        const p = Math.min(1, truckAnimTimer / TRADER_CONFIG.arriveDuration);
        // Gentle quadratic ease-out for a semi-realistic braking pull-up
        const easeOut = 1 - (1 - p) * (1 - p);
        const prevZ = truckGroup.position.z;
        const nextZ =
          TRADER_CONFIG.parkZ + TRADER_CONFIG.entryOffsetZ * (1 - easeOut);
        truckGroup.position.z = nextZ;
        const dWheel = (nextZ - prevZ) / 0.32;
        for (const w of truckWheels) w.rotation.x += dWheel;

        // Subtle braking dip & settle near the stop
        const brakeBounce =
          p > 0.72
            ? Math.sin(((p - 0.72) / 0.28) * Math.PI * 1.5) * 0.025 * (1 - (p - 0.72) / 0.28)
            : 0;
        truckBody.rotation.x = -brakeBounce;
        truckBody.position.y = Math.abs(brakeBounce) * 0.3;
        awningPivot.rotation.z = 0;
        counterPivot.rotation.z = truckSideSign * (-Math.PI / 2);

        if (p >= 1) {
          truckGroup.position.z = TRADER_CONFIG.parkZ;
          truckBody.rotation.set(0, 0, 0);
          truckBody.position.y = 0;
          if (autoOpenWhenParked) {
            truckAnimState = 'opening';
            truckAnimTimer = 0;
            openEventPending = true;
          } else {
            truckAnimState = 'parkedClosed';
          }
        }
      } else if (truckAnimState === 'parkedClosed') {
        truckBody.position.y = Math.sin(performance.now() * 0.02) * 0.002;
        awningPivot.rotation.z = 0;
        counterPivot.rotation.z = truckSideSign * (-Math.PI / 2);
      } else if (truckAnimState === 'opening') {
        if (openEventPending) {
          openEventPending = false;
          onTruckOpened?.();
        }
        truckAnimTimer += dt;
        const openT = Math.min(1, truckAnimTimer / TRADER_CONFIG.openDuration);
        const popSpring =
          openT < 1
            ? 1 - Math.pow(1 - openT, 2) + Math.sin(openT * Math.PI) * 0.08
            : 1;
        // Steep upward angle (-2.25 rad ≈ 129°) clears head height & cart rail cleanly
        awningPivot.rotation.z = truckSideSign * -2.25 * popSpring;
        counterPivot.rotation.z =
          truckSideSign * (-Math.PI / 2) * (1 - Math.min(1, openT * 1.25));
        truckBody.position.y = Math.sin(performance.now() * 0.02) * 0.002;

        if (openT >= 1) {
          truckAnimState = 'open';
          awningPivot.rotation.z = truckSideSign * -2.25;
          counterPivot.rotation.z = 0;
        }
      } else if (truckAnimState === 'open') {
        truckBody.position.y = Math.sin(performance.now() * 0.02) * 0.002;
        awningPivot.rotation.z = truckSideSign * -2.25;
        counterPivot.rotation.z = 0;
      } else if (truckAnimState === 'closing') {
        truckAnimTimer += dt;
        const closeT = Math.min(
          1,
          truckAnimTimer / TRADER_CONFIG.departCloseDuration,
        );
        awningPivot.rotation.z = truckSideSign * -2.25 * (1 - closeT);
        counterPivot.rotation.z = truckSideSign * (-Math.PI / 2) * closeT;
        truckBody.position.y = 0;
        truckBody.rotation.set(0, 0, 0);
        // Stay stationary relative to ground while train pulls away (+Z)
        if (state.driveSpeed > 0.01) {
          truckGroup.position.z += state.driveSpeed * dt;
        }
        if (closeT >= 1) {
          truckAnimState = 'behind';
        }
      } else if (truckAnimState === 'behind') {
        // Leave awning & counter open as the truck fades behind the departing cart
        if (state.driveSpeed > 0.01) {
          truckGroup.position.z += state.driveSpeed * dt;
        }
        if (truckGroup.position.z > TRADER_CONFIG.exitDespawnZ) {
          truckAnimState = 'hidden';
          truckGroup.visible = false;
        }
      }

      // Animate brief horizontal shake on offer cards when wrong hand / invalid buy occurs
      let anyErrorFlash = false;
      for (let i = 0; i < offerSlots.length; i++) {
        const slot = offerSlots[i];
        if (slot.errorTimer > 0) {
          slot.errorTimer = Math.max(0, slot.errorTimer - dt);
          const fade = slot.errorTimer / 0.38;
          slot.hitMesh.position.x =
            slot.baseX + Math.sin(slot.errorTimer * 52) * 0.036 * fade;
          if (slot.errorTimer > 0) anyErrorFlash = true;
          else lastShopKey = '';
        } else {
          slot.hitMesh.position.x = slot.baseX;
        }
      }

      // Refresh trader truck shop cards & front cart dashboard when state changes
      const inShop = state.phase === 'shop';
      const odReadyNow =
        state.phase === 'wave' && state.overdriveCooldownWaves === 0;
      readyStripMat.color.setHex(
        inShop
          ? 0x22c55e
          : odReadyNow
            ? 0xf97316
            : state.phase === 'driving'
              ? 0xf59e0b
              : 0x374151,
      );

      const remAlive = state.zombies.filter((z) => z.state !== 'dying').length;
      const dashSig = `${state.phase}|${state.wave}|${remAlive}|${state.waveTotalZombies - state.waveSpawnedZombies}|${Math.ceil(state.cartHp)}/${state.maxCartHp}|${state.cash}|${state.overdriveCooldownWaves}|${state.cartHitFlashTimer > 0 ? 1 : 0}`;
      if (dashSig !== lastDashSig) {
        lastDashSig = dashSig;
        drawDashboard(state);
      }

      const scrapMag = getMagAtLocation(state, 'scrap');
      const scrapGun = getGunAtLocation(state, 'scrap');
      const scrapSig = `${scrapMag?.id ?? 0}|${scrapGun?.id ?? 0}|${state.guns.length}|${hoveredObject === crushHitbox ? 1 : 0}`;
      if (scrapSig !== lastScrapSig) {
        lastScrapSig = scrapSig;
        drawCrushSign(state);
      }

      if (inShop) {
        const gunSig = state.guns
          .map(
            (g) =>
              `${g.weaponId}:${g.hasLaser ? 1 : 0}${g.hasReflex ? 1 : 0}${g.hasExtendedBarrel ? 1 : 0}`,
          )
          .join(',');
        const errSig = anyErrorFlash ? 'err' : 'ok';
        const key = `${state.wave}|${state.cash}|${Math.ceil(state.cartHp)}/${state.maxCartHp}|${state.upgrades.cartHp}|${state.upgrades.playerHp}|${state.upgrades.leftLantern}|${state.upgrades.rightLantern}|${gunSig}|${hasAnyFreeHand(state)}|${scrapMag?.id ?? 0}|${scrapGun?.id ?? 0}|${JSON.stringify(state.shopOffers)}|${state.soldOffers.join('')}|${errSig}|${hoveredObject?.uuid ?? ''}`;
        if (key !== lastShopKey) {
          lastShopKey = key;
          drawShopBoard(state);
        }
      }

      // Lever animation: upright/back in shop, pushed forward while driving
      const targetLeverAngle =
        state.phase === 'driving' ? 0.52 : state.phase === 'shop' ? -0.38 : 0.05;
      currentLeverAngle = THREE.MathUtils.damp(
        currentLeverAngle,
        targetLeverAngle,
        10,
        dt,
      );
      leverPivot.rotation.x = currentLeverAngle;

      // Scroll track ties, poles & trees backward (+Z) when driving
      const speed = state.driveSpeed;
      if (speed > 0.01) {
        const dz = speed * dt;
        const wrap = (entry: ScrollEntry) => {
          entry.z += dz;
          if (entry.z > HALF_SPAN) entry.z -= SCROLL_SPAN;
        };
        for (let i = 0; i < tieEntries.length; i++) wrap(tieEntries[i]);
        for (let i = 0; i < poleEntries.length; i++) wrap(poleEntries[i]);
        for (let i = 0; i < treeEntries.length; i++) wrap(treeEntries[i]);
        syncScrollInstances();

        const dRot = -dz / 0.24;
        for (let i = 0; i < wheelMeshes.length; i++) {
          wheelMeshes[i].rotation.x += dRot;
        }
      }

      const hitJitter =
        state.cartHitFlashTimer > 0
          ? Math.sin(state.cartHitFlashTimer * 65) * 0.018
          : 0;
      const driveBob =
        speed > 0.5
          ? Math.sin(state.driveTimer * 18) * 0.008 * Math.min(1, speed / 12)
          : 0;
      cartGroup.position.y = driveBob;
      cartGroup.rotation.z = hitJitter;
    },
    dispose() {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
