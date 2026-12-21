import * as THREE from 'three';
import {
  AMMO_BOX_CONFIG,
  AMMO_TYPES,
  ATTACHMENTS,
  AmmoTypeId,
  CART_CONFIG,
  COLORS,
  DEPLOYABLES,
  FOG_UNIFORMS,
  MAG_TIERS,
  RARITY_COLORS,
  RARITY_LABELS,
  TRADER_CONFIG,
  UPGRADES,
  WEAPONS,
  ZOMBIE_TYPES,
  applyDirectionalFog,
} from './config';
import {
  CartDefenseSide,
  DeployableId,
  GameState,
  PedestalId,
  RackSlot,
  ShopOffer,
  ZombieSide,
  getGunAtLocation,
  getLanternFogScale,
  getMagAtLocation,
  getOfferCost,
  getOfferRarity,
  getRepairCost,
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
  rackAnchors: Record<RackSlot, THREE.Object3D>;
  pedestalAnchors: Record<PedestalId, THREE.Object3D>;
  defenseAnchors: Record<CartDefenseSide, THREE.Object3D>;
  setAmmoBoxHighlight: (
    highlighted: boolean,
    refilling: boolean,
    type?: AmmoTypeId,
    quickHighlight?: boolean,
  ) => void;
  setScrapHighlight: (highlighted: boolean, hasItemInTray: boolean) => void;
  setLeverOverdriveHighlight: (active: boolean) => void;
  setPedestalHighlight: (id: PedestalId, active: boolean) => void;
  setRackHighlight: (slot: RackSlot, active: boolean) => void;
  setDefenseGhosts: (
    kind: 'none' | 'lightArmor' | 'heavyArmor' | 'spikes',
    state: GameState,
    hoveredSide: CartDefenseSide | null,
  ) => void;
  getPedestalBeamWorld: (
    id: PedestalId,
    outOrigin: THREE.Vector3,
    outDir: THREE.Vector3,
  ) => void;
  showGameOverPanel: (state: GameState, camera: THREE.Camera) => void;
  hideGameOverPanel: () => void;
  getGameOverInteractables: () => THREE.Object3D[];
  triggerTruckArrival: (side: Exclude<ZombieSide, 'front'>, autoOpen: boolean) => void;
  openTruckShop: (fallbackSide: Exclude<ZombieSide, 'front'>) => void;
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

  // --- Pointy Front Prow (extends forward along -Z so front vs back is unmistakable) ---
  const noseLen = CART_CONFIG.noseLength;
  const prowShape = new THREE.Shape();
  prowShape.moveTo(-halfW, 0);
  prowShape.lineTo(halfW, 0);
  prowShape.lineTo(0, noseLen);
  prowShape.closePath();

  const prowDeckGeo = trackDisposable(
    new THREE.ExtrudeGeometry(prowShape, {
      depth: CART_CONFIG.deckThickness,
      bevelEnabled: false,
    }),
  );
  const prowDeck = new THREE.Mesh(prowDeckGeo, deckMat);
  prowDeck.rotation.x = -Math.PI / 2;
  prowDeck.position.set(0, deckY - CART_CONFIG.deckThickness, -halfL);
  cartGroup.add(prowDeck);

  const prowChassisShape = new THREE.Shape();
  prowChassisShape.moveTo(-halfW - 0.04, 0);
  prowChassisShape.lineTo(halfW + 0.04, 0);
  prowChassisShape.lineTo(0, noseLen + 0.08);
  prowChassisShape.closePath();
  const prowChassisGeo = trackDisposable(
    new THREE.ExtrudeGeometry(prowChassisShape, {
      depth: 0.16,
      bevelEnabled: false,
    }),
  );
  const prowChassis = new THREE.Mesh(prowChassisGeo, trimMat);
  prowChassis.rotation.x = -Math.PI / 2;
  prowChassis.position.set(0, deckY - CART_CONFIG.deckThickness - 0.16, -halfL);
  cartGroup.add(prowChassis);

  // V-shaped angled prow guardrails & kickplates
  const prowEdgeLen = Math.hypot(halfW, noseLen);
  const prowYaw = Math.atan2(noseLen, halfW);
  const prowKickGeo = trackDisposable(new THREE.BoxGeometry(prowEdgeLen, 0.2, 0.08));
  const prowTopGeo = trackDisposable(new THREE.BoxGeometry(prowEdgeLen, 0.07, 0.07));
  for (const s of [-1, 1] as const) {
    const midX = s * halfW * 0.5;
    const midZ = -halfL - noseLen * 0.5;
    const pk = new THREE.Mesh(prowKickGeo, trimMat);
    pk.position.set(midX, deckY + 0.1, midZ);
    pk.rotation.y = -s * prowYaw;
    cartGroup.add(pk);

    const pt = new THREE.Mesh(prowTopGeo, railBarMat);
    pt.position.set(midX, deckY + CART_CONFIG.railHeight - 0.035, midZ);
    pt.rotation.y = -s * prowYaw;
    cartGroup.add(pt);
  }

  // Rear low end rail (front nose replaces old flat front rail)
  const endRailGeo = trackDisposable(
    new THREE.BoxGeometry(CART_CONFIG.width, 0.08, 0.08),
  );
  const endKickGeo = trackDisposable(
    new THREE.BoxGeometry(CART_CONFIG.width, 0.22, 0.08),
  );
  const rearKick = new THREE.Mesh(endKickGeo, trimMat);
  rearKick.position.set(0, deckY + 0.11, halfL - 0.04);
  cartGroup.add(rearKick);
  const rearTop = new THREE.Mesh(endRailGeo, railBarMat);
  rearTop.position.set(0, deckY + CART_CONFIG.railHeight - 0.04, halfL - 0.04);
  cartGroup.add(rearTop);

  // Subtle steel cowcatcher wedge beneath the nose
  const cowcatcher = new THREE.Mesh(
    trackDisposable(new THREE.ConeGeometry(0.62, 0.42, 4)),
    trimMat,
  );
  cowcatcher.rotation.y = Math.PI / 4;
  cowcatcher.rotation.x = -Math.PI / 2;
  cowcatcher.scale.set(1.5, 0.72, 1.0);
  cowcatcher.position.set(0, deckY - 0.34, -halfL - noseLen * 0.56);
  cartGroup.add(cowcatcher);

  // --- Deployable Armor Plating & Rail Spikes (Left / Right / Front) + Placement Ghosts ---
  const lightArmorMat = makeLambert(0x64748b);
  const heavyArmorMat = makeLambert(0x334155);
  const armorTrimMat = makeLambert(0x1e293b);
  const spikeSteelMat = makeLambert(0x94a3b8);
  const spikeDarkMat = makeLambert(0x475569);

  const makeGhostMat = (color: number) =>
    trackDisposable(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    );

  const sideLightArmorGeo = trackDisposable(
    new THREE.BoxGeometry(0.06, 0.66, CART_CONFIG.length - 0.18),
  );
  const sideHeavyArmorGeo = trackDisposable(
    new THREE.BoxGeometry(0.11, 0.92, CART_CONFIG.length - 0.12),
  );
  const sideRibGeo = trackDisposable(new THREE.BoxGeometry(0.14, 0.96, 0.12));
  const prowLightArmorGeo = trackDisposable(
    new THREE.BoxGeometry(prowEdgeLen - 0.06, 0.64, 0.06),
  );
  const prowHeavyArmorGeo = trackDisposable(
    new THREE.BoxGeometry(prowEdgeLen, 0.88, 0.11),
  );
  const railSpikeLen = 0.24;
  const railSpikeGeo = trackDisposable(new THREE.ConeGeometry(0.032, railSpikeLen, 4));
  const railStripGeo = trackDisposable(
    new THREE.BoxGeometry(0.04, 0.068, CART_CONFIG.length - 0.14),
  );
  const prowStripGeo = trackDisposable(
    new THREE.BoxGeometry(prowEdgeLen - 0.04, 0.068, 0.04),
  );

  const addAnchoredSpike = (
    parent: THREE.Object3D,
    px: number,
    py: number,
    pz: number,
    rotX: number,
    rotZ: number,
    mat: THREE.Material,
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    pivot.rotation.set(rotX, 0, rotZ);
    const cone = new THREE.Mesh(railSpikeGeo, mat);
    cone.position.y = railSpikeLen * 0.42;
    pivot.add(cone);
    parent.add(pivot);
  };

  interface DefenseVisuals {
    light: THREE.Group;
    heavy: THREE.Group;
    spikes: THREE.Group;
    armorGhost: THREE.Group;
    armorGhostMat: THREE.MeshBasicMaterial;
    spikesGhost: THREE.Group;
    spikesGhostMat: THREE.MeshBasicMaterial;
    anchor: THREE.Object3D;
  }

  const buildSideDefense = (sideSign: -1 | 1): DefenseVisuals => {
    const railFaceX = sideSign * (halfW - 0.005);
    const railY = deckY + CART_CONFIG.railHeight - 0.035;

    const light = new THREE.Group();
    light.visible = false;
    const lp = new THREE.Mesh(sideLightArmorGeo, lightArmorMat);
    lp.position.set(sideSign * (halfW + 0.025), deckY + 0.42, 0);
    light.add(lp);

    const heavy = new THREE.Group();
    heavy.visible = false;
    const hp = new THREE.Mesh(sideHeavyArmorGeo, heavyArmorMat);
    hp.position.set(sideSign * (halfW + 0.045), deckY + 0.52, 0);
    heavy.add(hp);
    for (const rz of [-1.2, 0, 1.2]) {
      const rib = new THREE.Mesh(sideRibGeo, armorTrimMat);
      rib.position.set(sideSign * (halfW + 0.055), deckY + 0.52, rz);
      heavy.add(rib);
    }

    const spikes = new THREE.Group();
    spikes.visible = false;
    const strip = new THREE.Mesh(railStripGeo, spikeDarkMat);
    strip.position.set(railFaceX + sideSign * 0.014, railY, 0);
    spikes.add(strip);
    for (let i = 0; i < 10; i++) {
      const z = -1.52 + (i / 9) * 3.04;
      addAnchoredSpike(
        spikes,
        railFaceX + sideSign * 0.02,
        railY,
        z,
        0,
        sideSign * -Math.PI * 0.42,
        spikeSteelMat,
      );
    }

    const armorGhostMat = makeGhostMat(0x38bdf8);
    const armorGhost = new THREE.Group();
    armorGhost.visible = false;
    const agMesh = new THREE.Mesh(sideHeavyArmorGeo, armorGhostMat);
    agMesh.position.set(sideSign * (halfW + 0.04), deckY + 0.5, 0);
    armorGhost.add(agMesh);

    const spikesGhostMat = makeGhostMat(0x38bdf8);
    const spikesGhost = new THREE.Group();
    spikesGhost.visible = false;
    const sgStrip = new THREE.Mesh(railStripGeo, spikesGhostMat);
    sgStrip.position.set(railFaceX + sideSign * 0.014, railY, 0);
    spikesGhost.add(sgStrip);
    for (let i = 0; i < 10; i++) {
      const z = -1.52 + (i / 9) * 3.04;
      addAnchoredSpike(
        spikesGhost,
        railFaceX + sideSign * 0.02,
        railY,
        z,
        0,
        sideSign * -Math.PI * 0.42,
        spikesGhostMat,
      );
    }

    const anchor = new THREE.Object3D();
    anchor.position.set(sideSign * (halfW - 0.1), deckY + 0.85, 0);
    cartGroup.add(light, heavy, spikes, armorGhost, spikesGhost, anchor);
    return { light, heavy, spikes, armorGhost, armorGhostMat, spikesGhost, spikesGhostMat, anchor };
  };

  const buildFrontDefense = (): DefenseVisuals => {
    const railY = deckY + CART_CONFIG.railHeight - 0.035;
    const light = new THREE.Group();
    light.visible = false;
    const heavy = new THREE.Group();
    heavy.visible = false;
    const spikes = new THREE.Group();
    spikes.visible = false;
    const armorGhostMat = makeGhostMat(0x38bdf8);
    const armorGhost = new THREE.Group();
    armorGhost.visible = false;
    const spikesGhostMat = makeGhostMat(0x38bdf8);
    const spikesGhost = new THREE.Group();
    spikesGhost.visible = false;

    for (const s of [-1, 1] as const) {
      const midX = s * halfW * 0.5;
      const midZ = -halfL - noseLen * 0.5;
      const nx = (s * noseLen) / prowEdgeLen;
      const nz = -halfW / prowEdgeLen;

      const lp = new THREE.Mesh(prowLightArmorGeo, lightArmorMat);
      lp.position.set(midX + nx * 0.05, deckY + 0.41, midZ + nz * 0.05);
      lp.rotation.y = -s * prowYaw;
      light.add(lp);

      const hp = new THREE.Mesh(prowHeavyArmorGeo, heavyArmorMat);
      hp.position.set(midX + nx * 0.075, deckY + 0.5, midZ + nz * 0.075);
      hp.rotation.y = -s * prowYaw;
      heavy.add(hp);

      const ag = new THREE.Mesh(prowHeavyArmorGeo, armorGhostMat);
      ag.position.set(midX + nx * 0.07, deckY + 0.49, midZ + nz * 0.07);
      ag.rotation.y = -s * prowYaw;
      armorGhost.add(ag);

      const spGroup = new THREE.Group();
      spGroup.position.set(midX + nx * 0.03, railY, midZ + nz * 0.03);
      spGroup.rotation.y = -s * prowYaw;
      const strip = new THREE.Mesh(prowStripGeo, spikeDarkMat);
      spGroup.add(strip);
      for (let i = 0; i < 5; i++) {
        const lx = -0.5 + (i / 4) * 1.0;
        addAnchoredSpike(spGroup, lx, 0, -0.02, -Math.PI * 0.42, 0, spikeSteelMat);
      }
      spikes.add(spGroup);

      const sgGroup = new THREE.Group();
      sgGroup.position.set(midX + nx * 0.03, railY, midZ + nz * 0.03);
      sgGroup.rotation.y = -s * prowYaw;
      sgGroup.add(new THREE.Mesh(prowStripGeo, spikesGhostMat));
      for (let i = 0; i < 5; i++) {
        const lx = -0.5 + (i / 4) * 1.0;
        addAnchoredSpike(sgGroup, lx, 0, -0.02, -Math.PI * 0.42, 0, spikesGhostMat);
      }
      spikesGhost.add(sgGroup);
    }

    const anchor = new THREE.Object3D();
    anchor.position.set(0, deckY + 0.85, -halfL - noseLen * 0.55);
    cartGroup.add(light, heavy, spikes, armorGhost, spikesGhost, anchor);
    return { light, heavy, spikes, armorGhost, armorGhostMat, spikesGhost, spikesGhostMat, anchor };
  };

  const defenseVisuals: Record<CartDefenseSide, DefenseVisuals> = {
    left: buildSideDefense(-1),
    right: buildSideDefense(1),
    front: buildFrontDefense(),
  };

  const defenseAnchors: Record<CartDefenseSide, THREE.Object3D> = {
    left: defenseVisuals.left.anchor,
    right: defenseVisuals.right.anchor,
    front: defenseVisuals.front.anchor,
  };

  // --- Front Corner Lantern Posts ONLY (2 lanterns, unified upgrades Lv 0..2) ---
  const lanternPostGeo = trackDisposable(new THREE.BoxGeometry(0.09, 1.38, 0.09));
  const brassMat = makeLambert(0xb48436);
  const unifiedLanternBulbMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xe89b2d }),
  );

  // Tier 0 geometries
  const t0BulbGeo = trackDisposable(new THREE.BoxGeometry(0.11, 0.15, 0.11));
  const t0CapGeo = trackDisposable(new THREE.ConeGeometry(0.13, 0.11, 4));
  // Tier 1 geometries
  const t1BaseGeo = trackDisposable(new THREE.BoxGeometry(0.21, 0.03, 0.21));
  const t1CoreGeo = trackDisposable(new THREE.BoxGeometry(0.17, 0.24, 0.17));
  const t1CapGeo = trackDisposable(new THREE.ConeGeometry(0.18, 0.12, 4));
  const t1CornerPostGeo = trackDisposable(new THREE.BoxGeometry(0.022, 0.25, 0.022));
  const t1VBarGeo = trackDisposable(new THREE.BoxGeometry(0.014, 0.24, 0.014));
  const t1HRingGeo = trackDisposable(new THREE.BoxGeometry(0.19, 0.014, 0.19));
  // Tier 2 geometries
  const t2BaseGeo = trackDisposable(new THREE.BoxGeometry(0.27, 0.035, 0.27));
  const t2CoreGeo = trackDisposable(new THREE.BoxGeometry(0.22, 0.32, 0.22));
  const t2CollarGeo = trackDisposable(new THREE.BoxGeometry(0.25, 0.03, 0.25));
  const t2CapGeo = trackDisposable(new THREE.ConeGeometry(0.23, 0.14, 4));
  const t2CornerPostGeo = trackDisposable(new THREE.BoxGeometry(0.024, 0.33, 0.024));
  const t2VBarGeo = trackDisposable(new THREE.BoxGeometry(0.014, 0.32, 0.014));
  const t2HRingGeo = trackDisposable(new THREE.BoxGeometry(0.245, 0.014, 0.245));

  const buildLanternTiers = (bulbMat: THREE.MeshBasicMaterial): THREE.Group[] => {
    const t0 = new THREE.Group();
    const t0Bulb = new THREE.Mesh(t0BulbGeo, bulbMat);
    t0Bulb.position.y = 0.075;
    const t0Cap = new THREE.Mesh(t0CapGeo, trimMat);
    t0Cap.rotation.y = Math.PI / 4;
    t0Cap.position.y = 0.185;
    t0.add(t0Bulb, t0Cap);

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

    const t2 = new THREE.Group();
    const base = new THREE.Mesh(t2BaseGeo, trimMat);
    const core = new THREE.Mesh(t2CoreGeo, bulbMat);
    core.position.y = 0.17;
    const collar = new THREE.Mesh(t2CollarGeo, brassMat);
    collar.position.y = 0.34;
    const cap = new THREE.Mesh(t2CapGeo, trimMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 0.415;
    t2.add(base, core, collar, cap);
    for (const cx of [-0.114, 0.114]) {
      for (const cz of [-0.114, 0.114]) {
        const cp = new THREE.Mesh(t2CornerPostGeo, trimMat);
        cp.position.set(cx, 0.17, cz);
        t2.add(cp);
      }
    }
    for (const s of [-0.114, 0.114]) {
      for (const offset of [-0.038, 0.038]) {
        const vz = new THREE.Mesh(t2VBarGeo, trimMat);
        vz.position.set(offset, 0.17, s);
        const vx = new THREE.Mesh(t2VBarGeo, trimMat);
        vx.position.set(s, 0.17, offset);
        t2.add(vz, vx);
      }
    }
    for (const ry of [0.09, 0.17, 0.25]) {
      const ring = new THREE.Mesh(t2HRingGeo, trimMat);
      ring.position.y = ry;
      t2.add(ring);
    }

    return [t0, t1, t2];
  };

  const frontLanternTiers: THREE.Group[][] = [];
  for (const lx of [-halfW + 0.06, halfW - 0.06]) {
    const post = new THREE.Mesh(lanternPostGeo, trimMat);
    post.position.set(lx, deckY + 0.69, -halfL + 0.08);
    cartGroup.add(post);

    const anchor = new THREE.Group();
    anchor.position.set(lx, deckY + 1.38, -halfL + 0.08);
    cartGroup.add(anchor);

    const tiers = buildLanternTiers(unifiedLanternBulbMat);
    for (let t = 0; t < tiers.length; t++) {
      tiers[t].visible = t === 0;
      anchor.add(tiers[t]);
    }
    frontLanternTiers.push(tiers);
  }

  // --- 3 Equipment Pedestals (Front-center nose + 2 Rear corners replacing rear lanterns) ---
  const equipPedHeight = CART_CONFIG.railHeight + 0.16; // slightly taller than railing
  const equipPedGeo = trackDisposable(new THREE.BoxGeometry(0.24, equipPedHeight, 0.24));
  const equipCapGeo = trackDisposable(new THREE.BoxGeometry(0.3, 0.05, 0.3));
  const spotDrumGeo = trackDisposable(new THREE.CylinderGeometry(0.11, 0.09, 0.28, 12));
  const spotBezelGeo = trackDisposable(new THREE.CylinderGeometry(0.13, 0.11, 0.055, 12));
  const spotLensGeo = trackDisposable(new THREE.CylinderGeometry(0.105, 0.105, 0.014, 12));
  const spotLensMat = trackDisposable(new THREE.MeshBasicMaterial({ color: 0xfefce8 }));
  // Narrow spotlight cone matched to flashlight attachment (~13.5 deg half-angle)
  const spotConeLen = 14.0;
  const spotConeGeo = trackDisposable(
    new THREE.ConeGeometry(3.35, spotConeLen, 14, 1, true),
  );
  const spotConeMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0.075,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const radarDishMat = makeLambert(0x94a3b8);
  const radarTipMat = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  const pedRingGeo = trackDisposable(new THREE.RingGeometry(0.11, 0.145, 16));

  interface PedestalVisual {
    side: PedestalId;
    px: number;
    pz: number;
    anchor: THREE.Object3D;
    ring: THREE.Mesh;
    ringMat: THREE.MeshBasicMaterial;
    turretGroup: THREE.Group;
    yawPivot: THREE.Group;
    pitchPivot: THREE.Group;
    radarPivot: THREE.Group;
    beamOrigin: THREE.Object3D;
    baseYaw: number;
    currentYaw: number;
    currentPitch: number;
    scanPhase: number;
  }

  const buildPedestal = (
    side: PedestalId,
    px: number,
    pz: number,
    baseYaw: number,
  ): PedestalVisual => {
    const base = new THREE.Group();
    base.position.set(px, deckY, pz);
    cartGroup.add(base);

    const post = new THREE.Mesh(equipPedGeo, trimMat);
    post.position.y = equipPedHeight * 0.5;
    base.add(post);

    const cap = new THREE.Mesh(equipCapGeo, railBarMat);
    cap.position.y = equipPedHeight + 0.025;
    base.add(cap);

    const anchor = new THREE.Object3D();
    anchor.position.set(0, equipPedHeight + 0.14, 0);
    base.add(anchor);

    const ringMat = trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    const ring = new THREE.Mesh(pedRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = equipPedHeight + 0.056;
    ring.visible = false;
    base.add(ring);

    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, equipPedHeight + 0.05, 0);
    turretGroup.visible = false;
    base.add(turretGroup);

    // Base swivel ring
    const baseRing = new THREE.Mesh(
      trackDisposable(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 10)),
      trimMat,
    );
    baseRing.position.y = 0.025;
    turretGroup.add(baseRing);

    const yawPivot = new THREE.Group();
    yawPivot.position.y = 0.16;
    yawPivot.rotation.y = baseYaw;
    turretGroup.add(yawPivot);

    // Twin yoke arms holding the spotlight drum
    const yokeArmGeo = trackDisposable(new THREE.BoxGeometry(0.035, 0.22, 0.06));
    const yokeBase = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.28, 0.04, 0.08)),
      railBarMat,
    );
    yokeBase.position.y = -0.1;
    yawPivot.add(yokeBase);
    for (const sx of [-0.125, 0.125]) {
      const arm = new THREE.Mesh(yokeArmGeo, railBarMat);
      arm.position.set(sx, 0.0, 0);
      yawPivot.add(arm);
    }

    // Articulated pitch pivot (local forward = -Z)
    const pitchPivot = new THREE.Group();
    yawPivot.add(pitchPivot);

    const drum = new THREE.Mesh(spotDrumGeo, trimMat);
    drum.rotation.x = Math.PI / 2;
    pitchPivot.add(drum);

    const bezel = new THREE.Mesh(spotBezelGeo, brassMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.z = -0.145;
    pitchPivot.add(bezel);

    const lens = new THREE.Mesh(spotLensGeo, spotLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.z = -0.172;
    pitchPivot.add(lens);

    const beamOrigin = new THREE.Object3D();
    beamOrigin.position.set(0, 0, -0.18);
    pitchPivot.add(beamOrigin);

    const cone = new THREE.Mesh(spotConeGeo, spotConeMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = -0.18 - spotConeLen * 0.5;
    pitchPivot.add(cone);

    // Fun spinning radar dish mounted above the turret yoke
    const radarMast = new THREE.Mesh(
      trackDisposable(new THREE.CylinderGeometry(0.015, 0.02, 0.12, 6)),
      railBarMat,
    );
    radarMast.position.set(0, 0.17, 0.06);
    yawPivot.add(radarMast);

    const radarPivot = new THREE.Group();
    radarPivot.position.set(0, 0.24, 0.06);
    yawPivot.add(radarPivot);

    const dishBar = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.24, 0.045, 0.025)),
      radarDishMat,
    );
    radarPivot.add(dishBar);
    const dishWingL = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.05, 0.05, 0.04)),
      radarDishMat,
    );
    dishWingL.position.set(-0.12, 0, -0.02);
    dishWingL.rotation.y = 0.45;
    const dishWingR = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.05, 0.05, 0.04)),
      radarDishMat,
    );
    dishWingR.position.set(0.12, 0, -0.02);
    dishWingR.rotation.y = -0.45;
    const radarTip = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.025, 0.025, 0.025)),
      radarTipMat,
    );
    radarTip.position.set(0, 0.04, 0);
    radarPivot.add(dishWingL, dishWingR, radarTip);

    return {
      side,
      px,
      pz,
      anchor,
      ring,
      ringMat,
      turretGroup,
      yawPivot,
      pitchPivot,
      radarPivot,
      beamOrigin,
      baseYaw,
      currentYaw: baseYaw,
      currentPitch: -0.1,
      scanPhase: side === 'left' ? 1.1 : side === 'right' ? 2.4 : 0,
    };
  };

  const pedestalVisuals: Record<PedestalId, PedestalVisual> = {
    front: buildPedestal('front', 0, -1.96, 0),
    left: buildPedestal('left', -halfW + 0.08, halfL - 0.08, Math.PI / 2),
    right: buildPedestal('right', halfW - 0.08, halfL - 0.08, -Math.PI / 2),
  };

  const pedestalAnchors: Record<PedestalId, THREE.Object3D> = {
    front: pedestalVisuals.front.anchor,
    left: pedestalVisuals.left.anchor,
    right: pedestalVisuals.right.anchor,
  };

  // Front headlamp mounted at the tip of the pointy nose
  const headlampHousing = new THREE.Mesh(
    trackDisposable(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 8)),
    trimMat,
  );
  headlampHousing.rotation.x = Math.PI / 2;
  headlampHousing.position.set(0, deckY + 0.28, -halfL - noseLen - 0.03);
  cartGroup.add(headlampHousing);

  const headlampLens = new THREE.Mesh(
    trackDisposable(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 8)),
    trackDisposable(new THREE.MeshBasicMaterial({ color: COLORS.lanternGlow })),
  );
  headlampLens.rotation.x = Math.PI / 2;
  headlampLens.position.set(0, deckY + 0.28, -halfL - noseLen - 0.12);
  cartGroup.add(headlampLens);

  // --- Wide Front Command Dashboard (Throttle Lever + Hull/Armor/Spikes Screen + future control bay) ---
  const interactables: THREE.Object3D[] = [];

  const dashConsole = new THREE.Group();
  dashConsole.position.set(0, deckY, -1.42);
  cartGroup.add(dashConsole);

  const consoleBody = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.66, 0.68, 0.26)),
    trimMat,
  );
  consoleBody.position.set(0, 0.34, 0);
  dashConsole.add(consoleBody);

  const consoleLip = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.72, 0.05, 0.34)),
    railBarMat,
  );
  consoleLip.position.set(0, 0.69, 0.02);
  dashConsole.add(consoleLip);

  // Left Wing: Throttle / Overdrive Lever
  const leverBay = new THREE.Group();
  leverBay.position.set(-0.56, 0, 0);
  dashConsole.add(leverBay);

  const readyStripMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0x374151 }),
  );
  const readyStrip = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.28, 0.055, 0.03)),
    readyStripMat,
  );
  readyStrip.position.set(0, 0.59, 0.135);
  leverBay.add(readyStrip);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(0, 0.69, 0);
  leverBay.add(leverPivot);

  const leverShaft = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.045, 0.32, 0.045)),
    railBarMat,
  );
  leverShaft.position.set(0, 0.15, 0);
  leverPivot.add(leverShaft);

  const leverHandleMat = makeLambert(COLORS.throttleRed);
  const leverHandle = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.22, 0.075, 0.085)),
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

  // Center/Right: Wide Diegetic Display (Wave, Cash, Hull HP, L/F/R Armor & Spikes, Overdrive)
  const dashFrame = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.06, 0.54, 0.05)),
    trimMat,
  );
  dashFrame.position.set(0.18, 0.88, 0.02);
  dashFrame.rotation.x = -0.32;
  dashConsole.add(dashFrame);

  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 640;
  dashCanvas.height = 320;
  const dashCtx = dashCanvas.getContext('2d')!;
  const dashTex = trackDisposable(new THREE.CanvasTexture(dashCanvas));
  dashTex.colorSpace = THREE.SRGBColorSpace;

  const dashScreen = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(0.98, 0.48)),
    trackDisposable(new THREE.MeshBasicMaterial({ map: dashTex })),
  );
  dashScreen.position.set(0.18, 0.88, 0.048);
  dashScreen.rotation.x = -0.32;
  dashConsole.add(dashScreen);

  let lastDashSig = '';
  const drawDashboard = (state: GameState) => {
    const cartRatio = Math.max(0, Math.min(1, state.cartHp / Math.max(1, state.maxCartHp)));

    dashCtx.fillStyle = '#080d18';
    dashCtx.fillRect(0, 0, 640, 320);
    dashCtx.strokeStyle = state.cartHitFlashTimer > 0 ? '#ef4444' : '#334155';
    dashCtx.lineWidth = 8;
    dashCtx.strokeRect(4, 4, 632, 312);

    // Subtle railway track lines running beneath the cart schematic (front = UP)
    dashCtx.strokeStyle = '#1e293b';
    dashCtx.lineWidth = 4;
    dashCtx.beginPath();
    dashCtx.moveTo(276, 16);
    dashCtx.lineTo(276, 246);
    dashCtx.moveTo(364, 16);
    dashCtx.lineTo(364, 246);
    dashCtx.stroke();

    // --- Center Cart Hull Block (top-down silhouette with pointed front prow pointing UP) ---
    const bx = 216;
    const by = 112;
    const bw = 208;
    const bh = 116;
    const tipY = 74;

    const hullColor =
      cartRatio > 0.5 ? '#22c55e' : cartRatio > 0.25 ? '#f59e0b' : '#ef4444';

    // Clip fill inside the pointed cart shape from bottom to top
    const traceCartShape = () => {
      dashCtx.beginPath();
      dashCtx.moveTo(320, tipY);
      dashCtx.lineTo(bx + bw, by);
      dashCtx.lineTo(bx + bw, by + bh);
      dashCtx.lineTo(bx, by + bh);
      dashCtx.lineTo(bx, by);
      dashCtx.closePath();
    };

    traceCartShape();
    dashCtx.fillStyle = '#131d2e';
    dashCtx.fill();

    dashCtx.save();
    traceCartShape();
    dashCtx.clip();
    const totalH = by + bh - tipY;
    const fillH = totalH * cartRatio;
    dashCtx.fillStyle = hullColor;
    dashCtx.fillRect(bx, by + bh - fillH, bw, fillH);
    dashCtx.restore();

    traceCartShape();
    dashCtx.strokeStyle = '#94a3b8';
    dashCtx.lineWidth = 4;
    dashCtx.stroke();

    // Crisp dark pill behind centered hull HP readout for high readability
    dashCtx.fillStyle = 'rgba(8, 13, 24, 0.72)';
    dashCtx.fillRect(256, 146, 128, 38);
    dashCtx.textAlign = 'center';
    dashCtx.fillStyle = '#f8fafc';
    dashCtx.font = 'bold 24px monospace';
    dashCtx.fillText(`${Math.ceil(state.cartHp)}/${state.maxCartHp}`, 320, 173);

    // --- Helper: Draw side / front blue Armor bar (symmetrical center-outward fill) ---
    const drawArmorBar = (side: CartDefenseSide) => {
      const arm = state.cartArmor[side];
      if (arm.tier === 'none' || arm.hp <= 0) return;
      const ratio = Math.max(0, Math.min(1, arm.hp / Math.max(1, arm.maxHp)));
      const thick = arm.tier === 'heavy' ? 20 : 12;
      const fillColor = arm.tier === 'heavy' ? '#38bdf8' : '#60a5fa';
      const trackColor = '#0f253d';
      const borderColor = arm.tier === 'heavy' ? '#bae6fd' : '#93c5fd';

      if (side === 'left') {
        const x = bx - 10 - thick;
        dashCtx.fillStyle = trackColor;
        dashCtx.fillRect(x, by, thick, bh);
        const h = bh * ratio;
        dashCtx.fillStyle = fillColor;
        dashCtx.fillRect(x, by + (bh - h) * 0.5, thick, h);
        dashCtx.strokeStyle = borderColor;
        dashCtx.lineWidth = 2;
        dashCtx.strokeRect(x, by, thick, bh);
      } else if (side === 'right') {
        const x = bx + bw + 10;
        dashCtx.fillStyle = trackColor;
        dashCtx.fillRect(x, by, thick, bh);
        const h = bh * ratio;
        dashCtx.fillStyle = fillColor;
        dashCtx.fillRect(x, by + (bh - h) * 0.5, thick, h);
        dashCtx.strokeStyle = borderColor;
        dashCtx.lineWidth = 2;
        dashCtx.strokeRect(x, by, thick, bh);
      } else {
        // Front armor chevron hugging the pointed V-nose!
        const offset = 14 + thick * 0.5;
        const leftX = bx - 6;
        const rightX = bx + bw + 6;
        const topY = tipY - offset;
        const wingY = by - offset;

        // Dim background V-bar
        dashCtx.strokeStyle = trackColor;
        dashCtx.lineWidth = thick;
        dashCtx.lineCap = 'butt';
        dashCtx.lineJoin = 'miter';
        dashCtx.beginPath();
        dashCtx.moveTo(leftX, wingY);
        dashCtx.lineTo(320, topY);
        dashCtx.lineTo(rightX, wingY);
        dashCtx.stroke();

        // Symmetrical center-outward active armor fill along both wings
        const lx = 320 + (leftX - 320) * ratio;
        const rx = 320 + (rightX - 320) * ratio;
        const wy = topY + (wingY - topY) * ratio;
        dashCtx.strokeStyle = fillColor;
        dashCtx.lineWidth = Math.max(4, thick - 4);
        dashCtx.beginPath();
        dashCtx.moveTo(lx, wy);
        dashCtx.lineTo(320, topY);
        dashCtx.lineTo(rx, wy);
        dashCtx.stroke();

        dashCtx.strokeStyle = borderColor;
        dashCtx.lineWidth = 2;
        dashCtx.beginPath();
        dashCtx.moveTo(leftX, wingY);
        dashCtx.lineTo(320, topY);
        dashCtx.lineTo(rightX, wingY);
        dashCtx.stroke();
      }
    };

    // --- Helper: Draw outward amber Spike teeth per side (only when bought & hp > 0) ---
    const drawSpikes = (side: CartDefenseSide) => {
      const spk = state.cartSpikes[side];
      if (spk.maxHp <= 0 || spk.hp <= 0) return;
      const ratio = Math.max(0, Math.min(1, spk.hp / Math.max(1, spk.maxHp)));
      const toothCount = 5;

      const drawTooth = (
        baseX1: number,
        baseY1: number,
        baseX2: number,
        baseY2: number,
        tipX: number,
        tipY2: number,
        litFraction: number,
      ) => {
        dashCtx.beginPath();
        dashCtx.moveTo(baseX1, baseY1);
        dashCtx.lineTo(tipX, tipY2);
        dashCtx.lineTo(baseX2, baseY2);
        dashCtx.closePath();
        dashCtx.fillStyle =
          litFraction >= 0.99
            ? '#f59e0b'
            : litFraction > 0.05
              ? `rgba(251, 191, 36, ${0.3 + litFraction * 0.7})`
              : '#1e293b';
        dashCtx.fill();
        dashCtx.strokeStyle = litFraction > 0.05 ? '#fde68a' : '#475569';
        dashCtx.lineWidth = 2;
        dashCtx.stroke();
      };

      const litCount = ratio * toothCount;
      if (side === 'left') {
        const baseX = bx - 40;
        const tipX = baseX - 22;
        const step = bh / toothCount;
        for (let i = 0; i < toothCount; i++) {
          const y1 = by + i * step + 3;
          const y2 = by + (i + 1) * step - 3;
          const frac = Math.max(0, Math.min(1, litCount - i));
          drawTooth(baseX, y1, baseX, y2, tipX, (y1 + y2) * 0.5, frac);
        }
      } else if (side === 'right') {
        const baseX = bx + bw + 40;
        const tipX = baseX + 22;
        const step = bh / toothCount;
        for (let i = 0; i < toothCount; i++) {
          const y1 = by + i * step + 3;
          const y2 = by + (i + 1) * step - 3;
          const frac = Math.max(0, Math.min(1, litCount - i));
          drawTooth(baseX, y1, baseX, y2, tipX, (y1 + y2) * 0.5, frac);
        }
      } else {
        // Clean 4 symmetrical V-wing teeth + 1 center nose spike
        const vx = (sx: number, t: number) => 320 + sx * (bw * 0.5 + 8) * t;
        const vy = (t: number) => tipY - 34 + (by - tipY) * t;
        const makeFrontTooth = (
          x1: number,
          y1: number,
          x2: number,
          y2: number,
          nx: number,
          ny: number,
          frac: number,
        ) => {
          const mx = (x1 + x2) * 0.5;
          const my = (y1 + y2) * 0.5;
          drawTooth(x1, y1, x2, y2, mx + nx * 18, my + ny * 18, frac);
        };
        const teeth = [
          { x1: vx(-1, 0.92), y1: vy(0.92), x2: vx(-1, 0.54), y2: vy(0.54), nx: -0.34, ny: -0.94 },
          { x1: vx(-1, 0.48), y1: vy(0.48), x2: vx(-1, 0.12), y2: vy(0.12), nx: -0.34, ny: -0.94 },
          { x1: vx(-1, 0.08), y1: vy(0.08), x2: vx(1, 0.08), y2: vy(0.08), nx: 0, ny: -1 },
          { x1: vx(1, 0.12), y1: vy(0.12), x2: vx(1, 0.48), y2: vy(0.48), nx: 0.34, ny: -0.94 },
          { x1: vx(1, 0.54), y1: vy(0.54), x2: vx(1, 0.92), y2: vy(0.92), nx: 0.34, ny: -0.94 },
        ];
        for (let i = 0; i < teeth.length; i++) {
          const th = teeth[i];
          const frac = Math.max(0, Math.min(1, litCount - i));
          makeFrontTooth(th.x1, th.y1, th.x2, th.y2, th.nx, th.ny, frac);
        }
      }
    };

    drawArmorBar('left');
    drawArmorBar('right');
    drawArmorBar('front');
    drawSpikes('left');
    drawSpikes('right');
    drawSpikes('front');

    // OVERDRIVE Lamp Bar
    const odReady = state.phase === 'wave' && state.overdriveCooldownWaves === 0;
    const odLocked = state.phase === 'wave' && state.overdriveCooldownWaves > 0;
    const inShopNow = state.phase === 'shop';
    dashCtx.fillStyle = odReady
      ? '#9a3412'
      : inShopNow
        ? '#065f46'
        : '#1e293b';
    dashCtx.fillRect(24, 256, 592, 44);
    dashCtx.strokeStyle = odReady
      ? '#f97316'
      : inShopNow
        ? '#34d399'
        : '#475569';
    dashCtx.lineWidth = 4;
    dashCtx.strokeRect(24, 256, 592, 44);
    dashCtx.textAlign = 'center';
    dashCtx.fillStyle = odReady
      ? '#ffedd5'
      : inShopNow
        ? '#d1fae5'
        : '#64748b';
    dashCtx.font = 'bold 21px monospace';
    dashCtx.fillText(
      odReady
        ? 'LEVER: OVERDRIVE READY'
        : odLocked
          ? 'OVERDRIVE COOLING'
          : inShopNow
            ? 'PULL LEVER: NEXT WAVE'
            : 'ENGINE RUNNING',
      320,
      286,
    );
    dashTex.needsUpdate = true;
  };

  // --- Rear Weapon Rack (holds up to 3 guns upright at rear-left) ---
  const rackGroup = new THREE.Group();
  rackGroup.position.set(-0.86, deckY, 1.42);
  cartGroup.add(rackGroup);

  const rackBase = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.52, 0.08, 0.34)),
    trimMat,
  );
  rackBase.position.y = 0.04;
  rackGroup.add(rackBase);

  const rackBack = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.52, 0.92, 0.05)),
    deckMat,
  );
  rackBack.position.set(0, 0.46, 0.14);
  rackGroup.add(rackBack);

  const rackShelf = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.52, 0.04, 0.24)),
    railBarMat,
  );
  rackShelf.position.set(0, 0.62, 0.04);
  rackGroup.add(rackShelf);

  const rackAnchors: Record<RackSlot, THREE.Object3D> = {
    'rack-0': new THREE.Object3D(),
    'rack-1': new THREE.Object3D(),
    'rack-2': new THREE.Object3D(),
  };
  const rackRings: Record<RackSlot, THREE.Mesh> = {} as Record<RackSlot, THREE.Mesh>;
  const rackRingMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  const rackRingGeo = trackDisposable(new THREE.RingGeometry(0.055, 0.075, 16));
  const rackOffsets: Array<{ slot: RackSlot; x: number }> = [
    { slot: 'rack-0', x: -0.16 },
    { slot: 'rack-1', x: 0 },
    { slot: 'rack-2', x: 0.16 },
  ];
  for (const r of rackOffsets) {
    const a = rackAnchors[r.slot];
    a.position.set(r.x, 0.72, 0.02);
    rackGroup.add(a);
    const ring = new THREE.Mesh(rackRingGeo, rackRingMat);
    ring.position.set(r.x, 0.72, -0.04);
    ring.visible = false;
    rackGroup.add(ring);
    rackRings[r.slot] = ring;
  }

  // --- Rear Scrap / Unload Station + Big Red CRUSH Button (rear-right beside ammo shelf) ---
  const scrapPedestal = new THREE.Group();
  scrapPedestal.position.set(0.72, deckY, 1.4);
  scrapPedestal.rotation.y = Math.PI;
  cartGroup.add(scrapPedestal);

  const scrapPedBody = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.56, 0.62, 0.34)),
    trimMat,
  );
  scrapPedBody.position.set(0, 0.31, 0);
  scrapPedestal.add(scrapPedBody);

  const scrapBayGroup = new THREE.Group();
  scrapBayGroup.position.set(0, 0.635, 0);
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
    trackDisposable(new THREE.PlaneGeometry(0.48, 0.17)),
    trackDisposable(new THREE.MeshBasicMaterial({ map: crushTex })),
  );
  crushSign.position.set(0, 0.5, 0.178);
  scrapPedestal.add(crushSign);

  const crushHitbox = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.28, 0.26, 0.28)),
    trackDisposable(new THREE.MeshBasicMaterial({ visible: false })),
  );
  crushHitbox.position.set(0.14, 0.11, 0);
  crushHitbox.userData.interactAction = 'crushScrap' satisfies WorldInteractAction;
  scrapBayGroup.add(crushHitbox);
  interactables.push(crushHitbox);

  // --- Rear Ammo Shelf: STD ∞ + 2 dynamic Special Ammo crate slots ---
  const ammoBenchGroup = new THREE.Group();
  ammoBenchGroup.position.set(
    AMMO_BOX_CONFIG.localX,
    AMMO_BOX_CONFIG.localY,
    AMMO_BOX_CONFIG.localZ,
  );
  cartGroup.add(ammoBenchGroup);

  const benchLegsGeo = trackDisposable(new THREE.BoxGeometry(0.07, 0.56, 0.07));
  for (const bx of [-0.42, 0.42]) {
    for (const bz of [-0.14, 0.14]) {
      const leg = new THREE.Mesh(benchLegsGeo, trimMat);
      leg.position.set(bx, 0.28, bz);
      ammoBenchGroup.add(leg);
    }
  }
  const benchTop = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.96, 0.06, 0.4)),
    deckMat,
  );
  benchTop.position.set(0, 0.58, 0);
  ammoBenchGroup.add(benchTop);

  // Empty recessed outlines on the 2 special slots (left & center; STD sits all the way right!)
  const emptySlotMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0x334155, side: THREE.DoubleSide }),
  );
  const emptySlotGeo = trackDisposable(new THREE.RingGeometry(0.08, 0.098, 4));
  const SPECIAL_SLOT_XS: [number, number] = [-0.31, 0.0];
  const STD_SLOT_X = 0.31;
  for (const sx of SPECIAL_SLOT_XS) {
    const marker = new THREE.Mesh(emptySlotGeo, emptySlotMat);
    marker.rotation.x = -Math.PI / 2;
    marker.rotation.z = Math.PI / 4;
    marker.position.set(sx, 0.612, 0);
    ammoBenchGroup.add(marker);
  }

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
  const ammoCrateGroups: Record<AmmoTypeId, THREE.Group> = {} as Record<
    AmmoTypeId,
    THREE.Group
  >;
  const ammoCrateBars: Partial<
    Record<
      AmmoTypeId,
      {
        canvas: HTMLCanvasElement;
        ctx: CanvasRenderingContext2D;
        tex: THREE.CanvasTexture;
        lidMat: THREE.MeshLambertMaterial;
      }
    >
  > = {};

  const crateGeo = trackDisposable(new THREE.BoxGeometry(0.26, 0.17, 0.24));
  const ringGeoAmmo = trackDisposable(new THREE.RingGeometry(0.062, 0.082, 16));

  for (const type of ['standard', 'incendiary', 'ap', 'shock'] as const) {
    const cfg = AMMO_TYPES[type];
    const g = new THREE.Group();
    g.position.set(type === 'standard' ? STD_SLOT_X : SPECIAL_SLOT_XS[0], 0, 0);
    g.visible = type === 'standard';
    ammoBenchGroup.add(g);
    ammoCrateGroups[type] = g;

    const crateMat = makeLambert(cfg.crateColor);
    const crate = new THREE.Mesh(crateGeo, crateMat);
    crate.position.set(0, 0.695, 0);
    g.add(crate);

    const clasp = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.08, 0.055, 0.02)),
      brassMat,
    );
    clasp.position.set(0, 0.72, -0.125);
    g.add(clasp);

    const anchor = ammoAnchors[type];
    anchor.position.set(0, 0.835, 0);
    g.add(anchor);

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
    rMesh.position.set(0, 0.79, 0);
    rMesh.visible = false;
    g.add(rMesh);
    ammoRings[type] = { mesh: rMesh, mat: rMat };

    const cCanvas = document.createElement('canvas');
    cCanvas.width = 192;
    cCanvas.height = 80;
    const cCtx = cCanvas.getContext('2d')!;
    const cTex = trackDisposable(new THREE.CanvasTexture(cCanvas));
    cTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      trackDisposable(new THREE.PlaneGeometry(0.25, 0.105)),
      trackDisposable(new THREE.MeshBasicMaterial({ map: cTex })),
    );
    sign.position.set(0, 0.67, -0.138);
    sign.rotation.y = Math.PI;
    g.add(sign);

    ammoCrateBars[type] = {
      canvas: cCanvas,
      ctx: cCtx,
      tex: cTex,
      lidMat: crateMat,
    };
  }

  const ammoRefillAnchor = ammoAnchors.standard;
  let lastSpecialAmmoSig = '';
  const drawAmmoCrateSigns = (state: GameState) => {
    for (const type of ['standard', 'incendiary', 'ap', 'shock'] as const) {
      const grp = ammoCrateGroups[type];
      if (type === 'standard') {
        grp.visible = true;
        grp.position.x = STD_SLOT_X;
      } else {
        const slotIdx = state.specialAmmoSlots.indexOf(type);
        if (slotIdx === -1) {
          grp.visible = false;
          continue;
        }
        grp.visible = true;
        grp.position.x = SPECIAL_SLOT_XS[slotIdx];
      }

      const ref = ammoCrateBars[type];
      if (!ref) continue;
      const cfg = AMMO_TYPES[type];
      const count = type === 'standard' ? state.standardAmmo : state.specialAmmo[type];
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

  const applyTruckSide = (side: Exclude<ZombieSide, 'front'>) => {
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
                  : offer.kind === 'deployable'
                    ? DEPLOYABLES[offer.deployableId].label.toUpperCase()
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
      const missing = getRepairCost(state);
      title = 'REPAIR CART';
      subtitle =
        missing > 0
          ? `Hull + Armor + Spikes (+${missing} HP)`
          : 'All Defenses Full HP';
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
          : cfg.isMelee
            ? cfg.description
            : `${cfg.description} · No clip`;
      badge = cfg.shortLabel;
      needsFreeHand = !freeHandAvailable;
    } else if (offer.kind === 'ammoCrate') {
      const cfg = AMMO_TYPES[offer.ammoType];
      const slotFull =
        offer.ammoType !== 'standard' &&
        !state.specialAmmoSlots.includes(offer.ammoType) &&
        state.specialAmmoSlots.every(Boolean);
      title = cfg.label.toUpperCase();
      subtitle = slotFull ? 'Rear shelf full (2/2 slots)' : cfg.description;
      badge = cfg.shortLabel;
      alreadyOwnedOrFull = slotFull;
    } else if (offer.kind === 'deployable') {
      const cfg = DEPLOYABLES[offer.deployableId];
      title = cfg.label.toUpperCase();
      subtitle = cfg.description;
      badge =
        offer.deployableId === 'spotlight'
          ? 'SPT'
          : offer.deployableId === 'lightArmor'
            ? 'ARM'
            : offer.deployableId === 'heavyArmor'
              ? 'HVY'
              : 'SPK';
      needsFreeHand = !freeHandAvailable;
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
            : offer.kind === 'deployable'
              ? '#5b21b6'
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
      crushCtx.fillText(
        scrapMag.ammo > 0 ? 'UNLOADING...' : 'CRUSH CLIP',
        crushCanvas.width / 2,
        42,
      );
      crushCtx.fillStyle = '#fde047';
      crushCtx.font = 'bold 24px monospace';
      crushCtx.fillText(
        scrapMag.ammo > 0 ? `${scrapMag.ammo} rds · +$${refund}` : `+$${refund}`,
        crushCanvas.width / 2,
        76,
      );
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
      crushCtx.fillText('SCRAP / UNLOAD', crushCanvas.width / 2, 42);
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
        (offer.kind === 'magazine' ||
          offer.kind === 'weapon' ||
          offer.kind === 'deployable') &&
        !hasAnyFreeHand(state)
      ) {
        return 'You need an empty hand for this';
      }
      if (offer.kind === 'repair') {
        if (cost <= 0) return 'All defenses at full HP';
        return state.cash >= cost
          ? `Repair Cart & Defenses · $${cost} [Trigger / E / Click]`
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
          ? cfg.isMelee
            ? `Buy ${cfg.name} · $${cost}`
            : `Buy ${cfg.name} (No Clip) · $${cost}`
          : `${cfg.name} · Need $${cost}`;
      }
      if (offer.kind === 'ammoCrate') {
        const cfg = AMMO_TYPES[offer.ammoType];
        const slotFull =
          offer.ammoType !== 'standard' &&
          !state.specialAmmoSlots.includes(offer.ammoType) &&
          state.specialAmmoSlots.every(Boolean);
        if (slotFull) return 'Rear ammo shelf is full (2/2 special slots)';
        return state.cash >= cost
          ? `Buy ${cfg.label} (+${cfg.crateRounds} rds) · $${cost}`
          : `${cfg.label} · Need $${cost}`;
      }
      if (offer.kind === 'deployable') {
        const cfg = DEPLOYABLES[offer.deployableId];
        return state.cash >= cost
          ? `Buy ${cfg.label} · $${cost}`
          : `${cfg.label} · Need $${cost}`;
      }
      const tier = MAG_TIERS[offer.capacity];
      return state.cash >= cost
        ? `Buy ${tier.label} · $${cost}`
        : `${tier.label} · Need $${cost}`;
    }
    return null;
  };

  const lanternGlowPalette = [0xe89b2d, 0xffcf6e, 0xfff5e0];
  const _beamWorldQuat = new THREE.Quaternion();

  return {
    cartGroup,
    interactables,
    ammoRefillAnchor,
    ammoAnchors,
    scrapAnchor,
    leverAnchor,
    rackAnchors,
    pedestalAnchors,
    defenseAnchors,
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
    setScrapHighlight(highlighted: boolean, hasItemInTray: boolean) {
      scrapRing.visible = highlighted || hasItemInTray;
      if (highlighted) {
        scrapRingMat.color.setHex(0xef4444);
        scrapRingMat.opacity = 0.95;
      } else if (hasItemInTray) {
        scrapRingMat.color.setHex(0xfca5a5);
        scrapRingMat.opacity = 0.72;
      }
    },
    setLeverOverdriveHighlight(active: boolean) {
      leverRing.visible = active;
      leverHandleMat.color.setHex(active ? 0xff7a18 : COLORS.throttleRed);
    },
    setPedestalHighlight(id: PedestalId, active: boolean) {
      const pv = pedestalVisuals[id];
      pv.ring.visible = active;
    },
    setRackHighlight(slot: RackSlot, active: boolean) {
      rackRings[slot].visible = active;
    },
    setDefenseGhosts(
      kind: 'none' | 'lightArmor' | 'heavyArmor' | 'spikes',
      state: GameState,
      hoveredSide: CartDefenseSide | null,
    ) {
      for (const side of ['left', 'right', 'front'] as const) {
        const dv = defenseVisuals[side];
        const arm = state.cartArmor[side];
        const spk = state.cartSpikes[side];
        const showArmorGhost =
          (kind === 'lightArmor' && (arm.tier === 'none' || arm.hp <= 0)) ||
          (kind === 'heavyArmor' && !(arm.tier === 'heavy' && arm.hp > 0));
        const showSpikesGhost = kind === 'spikes' && spk.hp <= 0;

        dv.armorGhost.visible = showArmorGhost;
        dv.spikesGhost.visible = showSpikesGhost;
        if (showArmorGhost) {
          dv.armorGhostMat.color.setHex(hoveredSide === side ? 0x4ade80 : 0x38bdf8);
          dv.armorGhostMat.opacity = hoveredSide === side ? 0.48 : 0.24;
        }
        if (showSpikesGhost) {
          dv.spikesGhostMat.color.setHex(hoveredSide === side ? 0x4ade80 : 0x38bdf8);
          dv.spikesGhostMat.opacity = hoveredSide === side ? 0.48 : 0.24;
        }
      }
    },
    getPedestalBeamWorld(
      id: PedestalId,
      outOrigin: THREE.Vector3,
      outDir: THREE.Vector3,
    ) {
      const pv = pedestalVisuals[id];
      pv.pitchPivot.updateWorldMatrix(true, false);
      pv.beamOrigin.getWorldPosition(outOrigin);
      pv.pitchPivot.getWorldQuaternion(_beamWorldQuat);
      outDir.set(0, 0, -1).applyQuaternion(_beamWorldQuat).normalize();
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
    triggerTruckArrival(side: Exclude<ZombieSide, 'front'>, autoOpen: boolean) {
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
    openTruckShop(fallbackSide: Exclude<ZombieSide, 'front'>) {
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
      // Smoothly update unified directional fog distance based on lantern upgrade (Lv 0..2)
      const targetFogScale = getLanternFogScale(state.upgrades.lantern);
      FOG_UNIFORMS.uFogScale.value = THREE.MathUtils.damp(
        FOG_UNIFORMS.uFogScale.value,
        targetFogScale,
        4.5,
        dt,
      );

      // Swap progressive 3D lantern tiers & glow whiteness (2 front corner lanterns)
      const lanternLvl = Math.min(2, state.upgrades.lantern);
      unifiedLanternBulbMat.color.setHex(lanternGlowPalette[lanternLvl]);
      for (let i = 0; i < frontLanternTiers.length; i++) {
        const tiers = frontLanternTiers[i];
        for (let t = 0; t < tiers.length; t++) {
          tiers[t].visible = t === lanternLvl;
        }
      }

      // Sync placed Spotlights on the 3 equipment pedestals + radar spin + 35m side tracking
      const wrapAngleDiff = (target: number, current: number) => {
        let d = target - current;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        return d;
      };
      for (const pid of ['front', 'left', 'right'] as const) {
        const pv = pedestalVisuals[pid];
        const active = state.pedestals[pid].hasSpotlight;
        pv.turretGroup.visible = active;
        if (!active) continue;

        pv.radarPivot.rotation.y += dt * 3.4;

        let closestZ: (typeof state.zombies)[number] | null = null;
        let closestDist = 35.0;
        const turretY = deckY + equipPedHeight + 0.21;
        for (let i = 0; i < state.zombies.length; i++) {
          const z = state.zombies[i];
          if (z.state === 'dying' || z.side !== pid) continue;
          const d = Math.hypot(z.x - pv.px, z.z - pv.pz);
          if (d < closestDist) {
            closestDist = d;
            closestZ = z;
          }
        }

        let targetYaw = pv.baseYaw;
        let targetPitch = -0.1;
        if (closestZ) {
          const dx = closestZ.x - pv.px;
          const dz = closestZ.z - pv.pz;
          const zScale = ZOMBIE_TYPES[closestZ.type].scale;
          const dy = 1.2 * zScale - turretY;
          targetYaw = Math.atan2(-dx, -dz);
          targetPitch = THREE.MathUtils.clamp(
            Math.atan2(dy, Math.max(0.1, Math.hypot(dx, dz))),
            -0.55,
            0.42,
          );
        } else {
          pv.scanPhase += dt * 0.85;
          targetYaw = pv.baseYaw + Math.sin(pv.scanPhase) * 0.96;
          targetPitch = -0.1;
        }

        const yawStep = Math.min(1, dt * (closestZ ? 6.5 : 3.2));
        pv.currentYaw += wrapAngleDiff(targetYaw, pv.currentYaw) * yawStep;
        pv.currentPitch = THREE.MathUtils.damp(
          pv.currentPitch,
          targetPitch,
          closestZ ? 6.5 : 3.2,
          dt,
        );
        pv.yawPivot.rotation.y = pv.currentYaw;
        pv.pitchPivot.rotation.x = pv.currentPitch;
      }

      // Sync installed Armor Plating & Rail Spikes on left / right / front
      for (const side of ['left', 'right', 'front'] as const) {
        const dv = defenseVisuals[side];
        const arm = state.cartArmor[side];
        const spk = state.cartSpikes[side];
        dv.light.visible = arm.tier === 'light' && arm.hp > 0;
        dv.heavy.visible = arm.tier === 'heavy' && arm.hp > 0;
        dv.spikes.visible = spk.maxHp > 0 && spk.hp > 0;
      }

      // Update ammo crate shelf positions & counters when changed
      const specialSig = `${state.standardAmmo}|${state.specialAmmoSlots[0] ?? ''}|${state.specialAmmoSlots[1] ?? ''}|${state.specialAmmo.incendiary}|${state.specialAmmo.ap}|${state.specialAmmo.shock}`;
      if (specialSig !== lastSpecialAmmoSig) {
        lastSpecialAmmoSig = specialSig;
        drawAmmoCrateSigns(state);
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
      const defSig = `${state.cartArmor.left.tier}:${Math.ceil(state.cartArmor.left.hp)}:${Math.ceil(state.cartSpikes.left.hp)}|${state.cartArmor.front.tier}:${Math.ceil(state.cartArmor.front.hp)}:${Math.ceil(state.cartSpikes.front.hp)}|${state.cartArmor.right.tier}:${Math.ceil(state.cartArmor.right.hp)}:${Math.ceil(state.cartSpikes.right.hp)}`;
      const dashSig = `${state.phase}|${state.wave}|${remAlive}|${state.waveTotalZombies - state.waveSpawnedZombies}|${Math.ceil(state.cartHp)}/${state.maxCartHp}|${state.cash}|${state.overdriveCooldownWaves}|${state.cartHitFlashTimer > 0 ? 1 : 0}|${defSig}`;
      if (dashSig !== lastDashSig) {
        lastDashSig = dashSig;
        drawDashboard(state);
      }

      const scrapMag = getMagAtLocation(state, 'scrap');
      const scrapGun = getGunAtLocation(state, 'scrap');
      const scrapSig = `${scrapMag?.id ?? 0}:${scrapMag?.ammo ?? 0}|${scrapGun?.id ?? 0}|${state.guns.length}|${hoveredObject === crushHitbox ? 1 : 0}`;
      if (scrapSig !== lastScrapSig) {
        lastScrapSig = scrapSig;
        drawCrushSign(state);
      }

      if (inShop) {
        const gunSig = state.guns
          .map(
            (g) =>
              `${g.weaponId}:${g.hasLaser ? 1 : 0}${g.hasReflex ? 1 : 0}${g.hasExtendedBarrel ? 1 : 0}${g.hasFlashlight ? 1 : 0}${g.hasBayonet ? 1 : 0}${g.hasQuickMag ? 1 : 0}`,
          )
          .join(',');
        const errSig = anyErrorFlash ? 'err' : 'ok';
        const key = `${state.wave}|${state.cash}|${Math.ceil(state.cartHp)}/${state.maxCartHp}|${defSig}|${state.upgrades.playerHp}|${state.upgrades.lantern}|${state.standardAmmo}|${state.specialAmmoSlots.join(',')}|${state.heldDeployables['hand-left'] ?? ''}:${state.heldDeployables['hand-right'] ?? ''}|${gunSig}|${hasAnyFreeHand(state)}|${scrapMag?.id ?? 0}|${scrapGun?.id ?? 0}|${JSON.stringify(state.shopOffers)}|${state.soldOffers.join('')}|${errSig}|${hoveredObject?.uuid ?? ''}`;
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
