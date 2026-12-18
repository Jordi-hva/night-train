import * as THREE from 'three';
import {
  CART_CONFIG,
  COLORS,
  FOG_UNIFORMS,
  UPGRADES,
  UpgradeId,
  applyDirectionalFog,
} from './config';
import { GameState, getLanternFogScale, getUpgradeCost } from './state';

export type WorldInteractAction =
  | 'nextWave'
  | 'buy:repair'
  | 'buy:damage'
  | 'buy:fireRate'
  | 'buy:magSize'
  | 'buy:leftLantern'
  | 'buy:rightLantern';

interface ScrollEntry {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotY: number;
}

interface ShopButtonSlot {
  action: WorldInteractAction;
  hitMesh: THREE.Mesh;
  faceMat: THREE.MeshBasicMaterial;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
}

export interface WorldController {
  cartGroup: THREE.Group;
  interactables: THREE.Object3D[];
  update: (dt: number, state: GameState) => void;
  setHoveredInteractable: (obj: THREE.Object3D | null) => void;
  getInteractPrompt: (obj: THREE.Object3D | null, state: GameState) => string | null;
  refreshShopBoard: (state: GameState) => void;
  dispose: () => void;
}

const SCROLL_SPAN = 120;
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
  const groundGeo = trackDisposable(new THREE.PlaneGeometry(240, 240));
  const groundMat = makeLambert(COLORS.ground);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  scene.add(ground);

  const ballastGeo = trackDisposable(new THREE.BoxGeometry(2.8, 0.04, 150));
  const ballastMat = makeLambert(COLORS.ballast);
  const ballast = new THREE.Mesh(ballastGeo, ballastMat);
  ballast.position.set(0, 0.02, 0);
  scene.add(ballast);

  const railGeo = trackDisposable(new THREE.BoxGeometry(0.08, 0.09, 150));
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
  const sideTopRailGeo = trackDisposable(
    new THREE.BoxGeometry(0.07, 0.07, CART_CONFIG.length),
  );
  const sideStanchionGeo = trackDisposable(
    new THREE.BoxGeometry(0.07, CART_CONFIG.railHeight, 0.07),
  );

  for (const sx of [-halfW + 0.04, halfW - 0.04]) {
    const kick = new THREE.Mesh(sideKickGeo, trimMat);
    kick.position.set(sx, deckY + 0.09, 0);
    cartGroup.add(kick);

    const topRail = new THREE.Mesh(sideTopRailGeo, railBarMat);
    topRail.position.set(sx, deckY + CART_CONFIG.railHeight - 0.035, 0);
    cartGroup.add(topRail);

    for (const sz of [-halfL + 0.08, -0.6, 0.6, halfL - 0.08]) {
      const post = new THREE.Mesh(sideStanchionGeo, trimMat);
      post.position.set(sx, deckY + CART_CONFIG.railHeight * 0.5, sz);
      cartGroup.add(post);
    }
  }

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

  // Basic Corner Lantern Posts (no downward light rays; per-side upgrade visuals)
  const lanternPostGeo = trackDisposable(new THREE.BoxGeometry(0.09, 1.38, 0.09));
  const lanternCapGeo = trackDisposable(new THREE.ConeGeometry(0.13, 0.12, 4));
  const lanternBulbGeo = trackDisposable(new THREE.BoxGeometry(0.11, 0.15, 0.11));
  const lanternCollarGeo = trackDisposable(new THREE.BoxGeometry(0.17, 0.05, 0.17));

  const leftLanternBulbMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xe69535 }),
  );
  const rightLanternBulbMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xe69535 }),
  );
  const brassMat = makeLambert(0xb48436);

  const leftLanternBulbs: THREE.Mesh[] = [];
  const rightLanternBulbs: THREE.Mesh[] = [];
  const leftLanternCollars: THREE.Mesh[] = [];
  const rightLanternCollars: THREE.Mesh[] = [];

  for (const lx of [-halfW + 0.06, halfW - 0.06]) {
    const isLeft = lx < 0;
    for (const lz of [-halfL + 0.08, halfL - 0.08]) {
      const post = new THREE.Mesh(lanternPostGeo, trimMat);
      post.position.set(lx, deckY + 0.69, lz);
      cartGroup.add(post);

      const bulb = new THREE.Mesh(
        lanternBulbGeo,
        isLeft ? leftLanternBulbMat : rightLanternBulbMat,
      );
      bulb.position.set(lx, deckY + 1.44, lz);
      cartGroup.add(bulb);

      const cap = new THREE.Mesh(lanternCapGeo, trimMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(lx, deckY + 1.56, lz);
      cartGroup.add(cap);

      // Subtle brass upgrade housing collar visible once upgraded on that side
      const collar = new THREE.Mesh(lanternCollarGeo, brassMat);
      collar.position.set(lx, deckY + 1.36, lz);
      collar.visible = false;
      cartGroup.add(collar);

      if (isLeft) {
        leftLanternBulbs.push(bulb);
        leftLanternCollars.push(collar);
      } else {
        rightLanternBulbs.push(bulb);
        rightLanternCollars.push(collar);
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

  const leverHitbox = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.42, 0.48, 0.42)),
    trackDisposable(new THREE.MeshBasicMaterial({ visible: false })),
  );
  leverHitbox.position.set(0, 0.22, 0);
  leverHitbox.userData.interactAction = 'nextWave' satisfies WorldInteractAction;
  leverPivot.add(leverHitbox);
  interactables.push(leverHitbox);

  // --- 3D In-Cart Floating Shop Board (only shop UI for both Desktop & VR) ---
  const shopGroup = new THREE.Group();
  shopGroup.position.set(0, deckY + 1.56, -1.26);
  shopGroup.rotation.x = 0.1;
  shopGroup.visible = false;
  cartGroup.add(shopGroup);

  const boardBack = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.74, 1.18, 0.05)),
    trimMat,
  );
  shopGroup.add(boardBack);

  const headerCanvas = document.createElement('canvas');
  headerCanvas.width = 640;
  headerCanvas.height = 104;
  const headerCtx = headerCanvas.getContext('2d')!;
  const headerTex = trackDisposable(new THREE.CanvasTexture(headerCanvas));
  headerTex.colorSpace = THREE.SRGBColorSpace;
  const headerPlane = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(1.62, 0.24)),
    trackDisposable(new THREE.MeshBasicMaterial({ map: headerTex })),
  );
  headerPlane.position.set(0, 0.44, 0.03);
  shopGroup.add(headerPlane);

  const buttonSlots: ShopButtonSlot[] = [];
  const shopDefs: Array<{
    action: WorldInteractAction;
    x: number;
    y: number;
    w: number;
    h: number;
  }> = [
    { action: 'buy:repair', x: -0.4, y: 0.2, w: 0.76, h: 0.18 },
    { action: 'buy:damage', x: 0.4, y: 0.2, w: 0.76, h: 0.18 },
    { action: 'buy:fireRate', x: -0.4, y: 0.0, w: 0.76, h: 0.18 },
    { action: 'buy:magSize', x: 0.4, y: 0.0, w: 0.76, h: 0.18 },
    { action: 'buy:leftLantern', x: -0.4, y: -0.2, w: 0.76, h: 0.18 },
    { action: 'buy:rightLantern', x: 0.4, y: -0.2, w: 0.76, h: 0.18 },
    { action: 'nextWave', x: 0, y: -0.42, w: 1.56, h: 0.17 },
  ];

  for (const def of shopDefs) {
    const canvas = document.createElement('canvas');
    canvas.width = 420;
    canvas.height = 108;
    const ctx = canvas.getContext('2d')!;
    const texture = trackDisposable(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;

    const faceMat = trackDisposable(new THREE.MeshBasicMaterial({ map: texture }));
    const hitMesh = new THREE.Mesh(
      trackDisposable(new THREE.PlaneGeometry(def.w, def.h)),
      faceMat,
    );
    hitMesh.position.set(def.x, def.y, 0.032);
    hitMesh.userData.interactAction = def.action;
    shopGroup.add(hitMesh);
    interactables.push(hitMesh);

    buttonSlots.push({
      action: def.action,
      hitMesh,
      faceMat,
      canvas,
      ctx,
      texture,
    });
  }

  let hoveredObject: THREE.Object3D | null = null;
  let lastShopKey = '';
  let currentLeverAngle = -0.35;

  const drawShopBoard = (state: GameState) => {
    headerCtx.fillStyle = '#0f172a';
    headerCtx.fillRect(0, 0, headerCanvas.width, headerCanvas.height);
    headerCtx.fillStyle = '#f59e0b';
    headerCtx.font = 'bold 34px sans-serif';
    headerCtx.textAlign = 'left';
    headerCtx.fillText(`STATION SHOP · WAVE ${state.wave}`, 20, 44);
    headerCtx.fillStyle = '#34d399';
    headerCtx.font = 'bold 32px monospace';
    headerCtx.textAlign = 'right';
    headerCtx.fillText(`$${state.cash}`, headerCanvas.width - 20, 44);
    headerCtx.fillStyle = '#94a3b8';
    headerCtx.font = '20px sans-serif';
    headerCtx.textAlign = 'left';
    headerCtx.fillText(
      `CART ${Math.ceil(state.cartHp)}/${state.maxCartHp} HP · POINT & PRESS [E] OR CLICK`,
      20,
      82,
    );
    headerTex.needsUpdate = true;

    for (const slot of buttonSlots) {
      const isHovered = hoveredObject === slot.hitMesh;
      const { ctx, canvas } = slot;
      if (slot.action === 'nextWave') {
        ctx.fillStyle = isHovered ? '#dc2626' : '#991b1b';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = isHovered ? '#fde68a' : '#ef4444';
        ctx.lineWidth = isHovered ? 8 : 5;
        ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 36px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`NEXT WAVE (${state.wave + 1})`, canvas.width / 2, 66);
        slot.texture.needsUpdate = true;
        continue;
      }

      const id = slot.action.replace('buy:', '') as UpgradeId;
      const cfg = UPGRADES[id];
      const level = state.upgrades[id];
      const maxed =
        id === 'repair'
          ? state.cartHp >= state.maxCartHp
          : level >= cfg.maxLevel;
      const cost = getUpgradeCost(state, id);
      const canAfford = !maxed && state.cash >= cost;

      ctx.fillStyle = canAfford
        ? isHovered
          ? '#1e3a5f'
          : '#16243b'
        : isHovered
          ? '#1a2030'
          : '#111622';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = canAfford
        ? isHovered
          ? '#fbbf24'
          : '#38bdf8'
        : isHovered
          ? '#64748b'
          : '#334155';
      ctx.lineWidth = isHovered ? 7 : 4;
      ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);

      ctx.fillStyle = canAfford ? '#f8fafc' : '#64748b';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(cfg.label, 18, 42);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '20px sans-serif';
      ctx.fillText(
        id === 'repair'
          ? cfg.description
          : `${cfg.description} (${level}/${cfg.maxLevel})`,
        18,
        80,
      );

      ctx.fillStyle = maxed ? '#64748b' : canAfford ? '#fbbf24' : '#ef4444';
      ctx.font = 'bold 30px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(
        id === 'repair' && maxed ? 'FULL' : maxed ? 'MAX' : `$${cost}`,
        canvas.width - 18,
        44,
      );

      slot.texture.needsUpdate = true;
    }
  };

  const getInteractPrompt = (
    obj: THREE.Object3D | null,
    state: GameState,
  ): string | null => {
    if (!obj || state.phase !== 'shop') return null;
    const action = obj.userData?.interactAction as WorldInteractAction | undefined;
    if (!action) return null;

    if (action === 'nextWave') {
      return `Start Wave ${state.wave + 1} [Click / E]`;
    }
    const id = action.replace('buy:', '') as UpgradeId;
    const cfg = UPGRADES[id];
    const level = state.upgrades[id];
    const maxed =
      id === 'repair'
        ? state.cartHp >= state.maxCartHp
        : level >= cfg.maxLevel;
    if (maxed) {
      return `${cfg.label} · ${id === 'repair' ? 'Cart Full' : 'Max Level'}`;
    }
    const cost = getUpgradeCost(state, id);
    if (state.cash < cost) {
      return `${cfg.label} · Need $${cost}`;
    }
    return `Buy ${cfg.label} · $${cost} [Click / E]`;
  };

  const lanternGlowPalette = [0xe69535, 0xffbe55, 0xffdb82, 0xfff0b8];

  return {
    cartGroup,
    interactables,
    setHoveredInteractable(obj: THREE.Object3D | null) {
      if (hoveredObject !== obj) {
        hoveredObject = obj;
        lastShopKey = '';
      }
      const leverHovered = obj === leverHitbox;
      leverHandleMat.color.setHex(leverHovered ? 0xff5b4a : COLORS.throttleRed);
    },
    getInteractPrompt,
    refreshShopBoard(state: GameState) {
      drawShopBoard(state);
    },
    update(dt: number, state: GameState) {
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

      // Update per-side lantern visual appearance without adding light rays
      const leftLvl = Math.min(3, state.upgrades.leftLantern);
      const rightLvl = Math.min(3, state.upgrades.rightLantern);
      leftLanternBulbMat.color.setHex(lanternGlowPalette[leftLvl]);
      rightLanternBulbMat.color.setHex(lanternGlowPalette[rightLvl]);
      const leftScale = 1 + leftLvl * 0.12;
      const rightScale = 1 + rightLvl * 0.12;
      for (let i = 0; i < leftLanternBulbs.length; i++) {
        leftLanternBulbs[i].scale.setScalar(leftScale);
        leftLanternCollars[i].visible = leftLvl > 0;
      }
      for (let i = 0; i < rightLanternBulbs.length; i++) {
        rightLanternBulbs[i].scale.setScalar(rightScale);
        rightLanternCollars[i].visible = rightLvl > 0;
      }

      // Visibility & ready strip state
      const inShop = state.phase === 'shop';
      shopGroup.visible = inShop;
      readyStripMat.color.setHex(
        inShop ? 0x22c55e : state.phase === 'driving' ? 0xf59e0b : 0x374151,
      );

      if (inShop) {
        const key = `${state.wave}|${state.cash}|${Math.ceil(state.cartHp)}|${state.upgrades.damage}|${state.upgrades.fireRate}|${state.upgrades.magSize}|${state.upgrades.leftLantern}|${state.upgrades.rightLantern}|${hoveredObject?.uuid ?? ''}`;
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
