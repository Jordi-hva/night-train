import * as THREE from 'three';
import {
  AMMO_BOX_CONFIG,
  AMMO_TYPES,
  ATTACHMENTS,
  AmmoTypeId,
  CART_CONFIG,
  CITY_SAFE_ZONE_KM,
  COLORS,
  DEPLOYABLES,
  DISPLAY_KM_PER_WAVE,
  FOG_UNIFORMS,
  MAG_TIERS,
  STATION_STALL_ITEMS,
  THROWABLE_ORDER,
  THROWABLES,
  TRADER_CONFIG,
  ThrowableId,
  UPGRADES,
  WEAPONS,
  ZOMBIE_TYPES,
  applyDirectionalFog,
  canMountWeaponOnTurret,
} from './config';
import {
  CartDefenseSide,
  DeployableId,
  GameState,
  PedestalId,
  RACK_SLOTS,
  RackSlot,
  ShopOffer,
  ZombieSide,
  findShelfSlotForAmmo,
  findShelfSlotForThrowable,
  getGunAtLocation,
  getLanternFogScale,
  getMagAtLocation,
  getOfferCost,
  getPrimaryGun,
  getRepairCost,
  gunNeedsAttachment,
  hasAnyFreeHand,
  isSharedShelfFull,
} from './state';

export type WorldInteractAction =
  | 'nextWave'
  | `offer:${number}`
  | `station:${number}:${number}`
  | `turret:${PedestalId}`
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
  throwableAnchors: Record<ThrowableId, THREE.Object3D>;
  scrapAnchor: THREE.Object3D;
  leverAnchor: THREE.Object3D;
  rackAnchors: Record<RackSlot, THREE.Object3D>;
  pedestalAnchors: Record<PedestalId, THREE.Object3D>;
  pedestalTurretGunMounts: Record<PedestalId, THREE.Object3D>;
  getTurretInteractables: () => THREE.Object3D[];
  defenseAnchors: Record<CartDefenseSide, THREE.Object3D>;
  setAmmoBoxHighlight: (
    highlighted: boolean,
    refilling: boolean,
    type?: AmmoTypeId,
    quickHighlight?: boolean,
  ) => void;
  setThrowableBoxHighlight: (highlighted: boolean, type: ThrowableId) => void;
  setScrapHighlight: (highlighted: boolean, hasItemInTray: boolean) => void;
  setLeverOverdriveHighlight: (active: boolean) => void;
  setPedestalHighlight: (id: PedestalId, active: boolean) => void;
  setRackHighlight: (slot: RackSlot, active: boolean) => void;
  setDefenseGhosts: (
    kind: 'none' | 'lightArmor' | 'heavyArmor' | 'spikes',
    state: GameState,
    hoveredSide: CartDefenseSide | null,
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
  resetStation: (state: GameState) => void;
  refreshStationStalls: (state: GameState) => void;
  triggerStationError: (stallIdx: number, itemIdx: number) => void;
  getStationInteractables: () => THREE.Object3D[];
  isStationInteractive: () => boolean;
  update: (dt: number, state: GameState, onTruckOpened?: () => void) => void;
  setHoveredInteractable: (obj: THREE.Object3D | null) => void;
  getInteractPrompt: (obj: THREE.Object3D | null, state: GameState) => string | null;
  refreshShopBoard: (state: GameState) => void;
  syncObstacles: (state: GameState) => void;
  getTruckEngineLevel: () => number;
  setThermalMode: (enabled: boolean) => void;
  dispose: () => void;
  fogColor: THREE.Color;
  hemiLightColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  moonLightColor: THREE.Color;
  moonLightPosition: THREE.Vector3;
  getLightIntensities: () => { hemi: number; moon: number };
}

const SCROLL_SPAN = 200;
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

  // --- Static Ground & Night Track Bed (extended far past 100m scenery wrap & 65m beam) ---
  const groundGeo = trackDisposable(new THREE.PlaneGeometry(440, 440));
  const groundMat = makeLambert(COLORS.ground);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  scene.add(ground);

  const ballastGeo = trackDisposable(new THREE.BoxGeometry(2.8, 0.04, 280));
  const ballastMat = makeLambert(COLORS.ballast);
  const ballast = new THREE.Mesh(ballastGeo, ballastMat);
  ballast.position.set(0, 0.02, 0);
  scene.add(ballast);

  const railGeo = trackDisposable(new THREE.BoxGeometry(0.08, 0.09, 280));
  const railMat = makeLambert(COLORS.railSteel);
  const leftRail = new THREE.Mesh(railGeo, railMat);
  leftRail.position.set(-0.72, 0.085, 0);
  const rightRail = new THREE.Mesh(railGeo, railMat);
  rightRail.position.set(0.72, 0.085, 0);
  scene.add(leftRail, rightRail);

  // --- Sunset Sky Dome, Setting Sun & Distant City Skyline (4 cheap draw calls, zero textures) ---
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x161e3e) },
    uMidColor: { value: new THREE.Color(0x632a4b) },
    uHorizonColor: { value: new THREE.Color(0xe06b34) },
    uFogColor: { value: new THREE.Color(0x1b1525) },
  };
  const skyDomeMat = trackDisposable(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vSkyDir;
        void main() {
          vSkyDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uFogColor;
        varying vec3 vSkyDir;
        void main() {
          float h = clamp(vSkyDir.y, 0.0, 1.0);
          // Rise seamlessly out of fogColor so no hard second horizon line appears
          vec3 col = mix(uFogColor, uHorizonColor, smoothstep(0.0, 0.11, h));
          col = mix(col, uMidColor, smoothstep(0.09, 0.30, h));
          col = mix(col, uTopColor, smoothstep(0.24, 0.72, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyDome = new THREE.Mesh(
    trackDisposable(new THREE.SphereGeometry(225, 24, 14)),
    skyDomeMat,
  );
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  const sunDiscMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0xffb85c,
      fog: false,
      depthWrite: false,
    }),
  );
  const sunDisc = new THREE.Mesh(
    trackDisposable(new THREE.CircleGeometry(15, 20)),
    sunDiscMat,
  );
  sunDisc.position.set(0, 17, -198);
  sunDisc.renderOrder = -2;
  scene.add(sunDisc);

  const sunGlowMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0xff7a33,
      transparent: true,
      opacity: 0.28,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const sunGlow = new THREE.Mesh(
    trackDisposable(new THREE.CircleGeometry(30, 20)),
    sunGlowMat,
  );
  sunGlow.position.set(0, 17, -199);
  sunGlow.renderOrder = -3;
  scene.add(sunGlow);

  // Distant low-poly city skyline directly down the tracks (-Z)
  const skylineCount = 34;
  const skylineGeo = trackDisposable(new THREE.BoxGeometry(1, 1, 1));
  const skylineMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0x141022,
      fog: false,
    }),
  );
  const skylineInstanced = new THREE.InstancedMesh(skylineGeo, skylineMat, skylineCount);
  skylineInstanced.frustumCulled = false;
  skylineInstanced.renderOrder = -1;
  scene.add(skylineInstanced);

  const winPositions: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < skylineCount; i++) {
    const t = i / (skylineCount - 1);
    const x = -112 + t * 224 + Math.sin(i * 4.7) * 2.2;
    const distFromCenter = Math.abs(x) / 112;
    // Taller downtown cluster right where the train tracks point
    const downtownBoost = Math.max(0, 1 - distFromCenter * 1.45);
    const rawH = 6 + ((i * 19) % 13) * 0.9 + downtownBoost * (15 + ((i * 7) % 11));
    const w = 4.6 + ((i * 11) % 7) * 0.95;
    const d = 6 + ((i * 5) % 4) * 1.2;
    const z = -176 - ((i * 13) % 14);
    _dummy.position.set(x, rawH * 0.5 - 0.5, z);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(w, rawH, d);
    _dummy.updateMatrix();
    skylineInstanced.setMatrixAt(i, _dummy.matrix);

    // Sprinkle a couple subtle distant amber skyscraper windows per taller tower
    const winCount = rawH > 14 ? 3 : rawH > 9 ? 1 : 0;
    for (let wi = 0; wi < winCount; wi++) {
      winPositions.push({
        x: x + ((wi + i) % 3 - 1) * (w * 0.24),
        y: 3.5 + ((i * 7 + wi * 11) % Math.max(2, Math.floor(rawH - 5))),
        z: z + d * 0.5 + 0.15,
      });
    }
  }
  skylineInstanced.instanceMatrix.needsUpdate = true;

  const skylineWinMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0xffd089,
      transparent: true,
      opacity: 0.48,
      fog: false,
    }),
  );
  const skylineWinInst = new THREE.InstancedMesh(
    trackDisposable(new THREE.BoxGeometry(0.95, 0.72, 0.2)),
    skylineWinMat,
    Math.max(1, winPositions.length),
  );
  skylineWinInst.frustumCulled = false;
  for (let i = 0; i < winPositions.length; i++) {
    const wp = winPositions[i];
    _dummy.position.set(wp.x, wp.y, wp.z);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    skylineWinInst.setMatrixAt(i, _dummy.matrix);
  }
  skylineWinInst.instanceMatrix.needsUpdate = true;
  scene.add(skylineWinInst);

  // Subtle low 360-deg horizon silhouette ring (trees, shrubs, sheds, misc silhouettes)
  // Bridges the fogged end of the tracks seamlessly into the sky without overpowering the skyline
  const silMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0x1b1525,
      fog: false,
    }),
  );
  const silBoxCount = 56; // sheds, barns, shrub banks, low walls
  const silBoxInst = new THREE.InstancedMesh(
    trackDisposable(new THREE.BoxGeometry(1, 1, 1)),
    silMat,
    silBoxCount,
  );
  silBoxInst.frustumCulled = false;
  silBoxInst.renderOrder = -1;
  scene.add(silBoxInst);

  const silConeCount = 68; // distant low pine & bush tufts
  const silConeInst = new THREE.InstancedMesh(
    trackDisposable(new THREE.ConeGeometry(1, 1, 5)),
    silMat,
    silConeCount,
  );
  silConeInst.frustumCulled = false;
  silConeInst.renderOrder = -1;
  scene.add(silConeInst);

  for (let i = 0; i < silBoxCount; i++) {
    const angle = (i / silBoxCount) * Math.PI * 2 + Math.sin(i * 3.1) * 0.03;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    // Leave a narrow visual channel down the tracks (-Z) toward the taller city skyline
    const trackGap = cosA < -0.94 && Math.abs(sinA) < 0.16;
    const dist = 136 + ((i * 17) % 16);
    const x = sinA * dist;
    const z = cosA * dist;
    const isShed = i % 7 === 2 && !trackGap;
    const isTower = i % 19 === 11 && !trackGap;
    const w = isShed ? 7 + (i % 4) * 1.4 : isTower ? 3.2 : 12 + (i % 5) * 3.4;
    const h = trackGap
      ? 1.4
      : isTower
        ? 9.2 + (i % 3) * 1.1
        : isShed
          ? 4.2 + (i % 3) * 0.8
          : 2.1 + ((i * 11) % 5) * 0.65;
    const d = 5 + (i % 3) * 1.5;
    _dummy.position.set(x, h * 0.5 - 0.5, z);
    _dummy.rotation.set(0, angle + Math.PI, 0);
    _dummy.scale.set(w, h, d);
    _dummy.updateMatrix();
    silBoxInst.setMatrixAt(i, _dummy.matrix);
  }
  silBoxInst.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < silConeCount; i++) {
    const angle = (i / silConeCount) * Math.PI * 2 + 0.04;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const trackGap = cosA < -0.93 && Math.abs(sinA) < 0.18;
    const dist = 128 + ((i * 13) % 20);
    const x = sinA * dist;
    const z = cosA * dist;
    const r = trackGap ? 2.6 : 4.2 + ((i * 7) % 5) * 1.15;
    const h = trackGap ? 2.0 : 4.8 + ((i * 11) % 6) * 1.15;
    _dummy.position.set(x, h * 0.48 - 0.4, z);
    _dummy.rotation.set(0, i * 0.9, 0);
    _dummy.scale.set(r, h, r);
    _dummy.updateMatrix();
    silConeInst.setMatrixAt(i, _dummy.matrix);
  }
  silConeInst.instanceMatrix.needsUpdate = true;

  // Sunset -> Night palette endpoints (Wave 1 = 0.0 -> Wave 5+ = 1.0)
  const _colZenithSun = new THREE.Color(0x161e3e);
  const _colZenithNight = new THREE.Color(COLORS.skyFog);
  const _colMidSun = new THREE.Color(0x6e314f);
  const _colMidNight = new THREE.Color(COLORS.skyFog);
  const _colHorizSun = new THREE.Color(0xe0703a);
  const _colHorizNight = new THREE.Color(COLORS.skyFog);
  const _colFogSun = new THREE.Color(0x1b1525);
  const _colFogNight = new THREE.Color(COLORS.skyFog);
  const _colSkylineSun = new THREE.Color(0x1b1525);
  const _colSkylineNight = new THREE.Color(0x0a0f1c);
  const _colSilSun = new THREE.Color(0x1b1525);
  const _colSilNight = new THREE.Color(0x040710);
  const _colHemiSun = new THREE.Color(0xe0957a);
  const _colHemiNight = new THREE.Color(0x4c689c);
  const _colHemiGroundSun = new THREE.Color(0x633b30);
  const _colHemiGroundNight = new THREE.Color(0x151822);
  const _colMoonSun = new THREE.Color(0xffb870);
  const _colMoonNight = new THREE.Color(0xaec8ff);
  const _colSunHigh = new THREE.Color(0xffc970);
  const _colSunLow = new THREE.Color(0xd94826);
  const _posMoonSun = new THREE.Vector3(-8, 7, -28);
  const _posMoonNight = new THREE.Vector3(8, 14, 6);

  // Distinct sunset albedos so warm earth, gravel trackbed, wood ties, and deep forest pines separate clearly (fade to exact night colors at Wave 5+)
  const _colGroundSun = new THREE.Color(0x3f2e25);
  const _colGroundNight = new THREE.Color(COLORS.ground);
  const _colBallastSun = new THREE.Color(0x4d4440);
  const _colBallastNight = new THREE.Color(COLORS.ballast);
  const _colTieSun = new THREE.Color(0x6e4730);
  const _colTieNight = new THREE.Color(COLORS.tieWood);
  const _colTrunkSun = new THREE.Color(0x362118);
  const _colTrunkNight = new THREE.Color(0x1b1615);
  const _colCrownSun = new THREE.Color(0x1c3a25);
  const _colCrownNight = new THREE.Color(COLORS.pineDark);

  const fogColor = new THREE.Color(0x1b1525);
  const hemiLightColor = new THREE.Color(0xe0957a);
  const hemiGroundColor = new THREE.Color(0x633b30);
  const moonLightColor = new THREE.Color(0xffb870);
  const moonLightPosition = new THREE.Vector3(-8, 7, -28);
  let currentNightT = 0;
  let currentHemiIntensity = 1.5;
  let currentMoonIntensity = 1.4;

  // --- Scrolling Instanced Scenery (Ties, Poles, Pine Silhouettes across 200m span) ---
  const tieCount = 140;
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
  const poleCount = 22;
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
  const treeCount = 90;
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

  // Low-poly wasteland shrubs (2 clustered puffs per shrub via shared InstancedMesh)
  const shrubCount = 60;
  const shrubGeo = trackDisposable(new THREE.DodecahedronGeometry(0.54, 0));
  const shrubMat = makeLambert(0x16261d);
  const shrubInstanced = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubCount * 2);
  shrubInstanced.frustumCulled = false;
  scene.add(shrubInstanced);

  const shrubEntries: ScrollEntry[] = [];
  for (let i = 0; i < shrubCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (6.2 + ((i * 11) % 17));
    const z = -HALF_SPAN + ((i + 0.72) / shrubCount) * SCROLL_SPAN;
    const s = 0.75 + ((i * 5) % 6) * 0.12;
    shrubEntries.push({
      x,
      y: 0,
      z,
      scaleX: s * 1.15,
      scaleY: s * 0.72,
      scaleZ: s,
      rotY: (i * 1.7) % (Math.PI * 2),
    });
  }

  // Low-poly abandoned car wrecks (3 instanced meshes = 3 draw calls total!)
  const wreckCount = 12;
  const wreckBodyGeo = trackDisposable(new THREE.BoxGeometry(1.72, 0.56, 3.65));
  const wreckBodyMat = makeLambert(0x3f4650);
  const wreckBodyInstanced = new THREE.InstancedMesh(wreckBodyGeo, wreckBodyMat, wreckCount);
  wreckBodyInstanced.frustumCulled = false;
  scene.add(wreckBodyInstanced);

  const wreckCabinGeo = trackDisposable(new THREE.BoxGeometry(1.48, 0.46, 1.72));
  const wreckCabinMat = makeLambert(0x252b34);
  const wreckCabinInstanced = new THREE.InstancedMesh(wreckCabinGeo, wreckCabinMat, wreckCount);
  wreckCabinInstanced.frustumCulled = false;
  scene.add(wreckCabinInstanced);

  const wreckAxleGeo = trackDisposable(new THREE.BoxGeometry(1.92, 0.42, 0.54));
  const wreckAxleMat = makeLambert(0x16191f);
  const wreckAxleInstanced = new THREE.InstancedMesh(wreckAxleGeo, wreckAxleMat, wreckCount * 2);
  wreckAxleInstanced.frustumCulled = false;
  scene.add(wreckAxleInstanced);

  const wreckEntries: ScrollEntry[] = [];
  for (let i = 0; i < wreckCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    // Keep strictly outside the track bed and trader truck lane (|x| >= 9.0)
    const x = side * (9.2 + ((i * 13) % 15));
    const z = -HALF_SPAN + ((i + 0.5) / wreckCount) * SCROLL_SPAN;
    const rotY = ((i * 0.93) % 1.4) - 0.7 + (i % 3 === 0 ? Math.PI * 0.35 : 0);
    wreckEntries.push({
      x,
      y: 0,
      z,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      rotY,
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

    for (let i = 0; i < shrubEntries.length; i++) {
      const e = shrubEntries[i];
      _dummy.position.set(e.x, 0.34 * e.scaleY, e.z);
      _dummy.rotation.set(0.2, e.rotY, 0.12);
      _dummy.scale.set(e.scaleX, e.scaleY, e.scaleZ);
      _dummy.updateMatrix();
      shrubInstanced.setMatrixAt(i * 2, _dummy.matrix);

      const ox = Math.cos(e.rotY) * 0.38 * e.scaleZ;
      const oz = Math.sin(e.rotY) * 0.38 * e.scaleZ;
      _dummy.position.set(e.x + ox, 0.25 * e.scaleY, e.z + oz);
      _dummy.rotation.set(-0.15, e.rotY + 1.1, 0.25);
      _dummy.scale.set(e.scaleX * 0.72, e.scaleY * 0.76, e.scaleZ * 0.74);
      _dummy.updateMatrix();
      shrubInstanced.setMatrixAt(i * 2 + 1, _dummy.matrix);
    }
    shrubInstanced.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < wreckEntries.length; i++) {
      const e = wreckEntries[i];
      const cosR = Math.cos(e.rotY);
      const sinR = Math.sin(e.rotY);

      _dummy.position.set(e.x, 0.52, e.z);
      _dummy.rotation.set(0, e.rotY, (i % 2 === 0 ? 1 : -1) * 0.035);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      wreckBodyInstanced.setMatrixAt(i, _dummy.matrix);

      // Cabin slightly rearward on chassis
      _dummy.position.set(e.x - sinR * 0.18, 0.98, e.z - cosR * 0.18);
      _dummy.rotation.set(0, e.rotY, (i % 2 === 0 ? 1 : -1) * 0.035);
      _dummy.updateMatrix();
      wreckCabinInstanced.setMatrixAt(i, _dummy.matrix);

      // Front and rear wheel axles
      for (let a = 0; a < 2; a++) {
        const off = a === 0 ? 1.12 : -1.12;
        _dummy.position.set(e.x + sinR * off, 0.21, e.z + cosR * off);
        _dummy.rotation.set(0, e.rotY, 0);
        _dummy.updateMatrix();
        wreckAxleInstanced.setMatrixAt(i * 2 + a, _dummy.matrix);
      }
    }
    wreckBodyInstanced.instanceMatrix.needsUpdate = true;
    wreckCabinInstanced.instanceMatrix.needsUpdate = true;
    wreckAxleInstanced.instanceMatrix.needsUpdate = true;
  };
  syncScrollInstances();

  // Trackside milepost markers placed at exact 16 m intervals (x = -3.85, clear of cart/zombies/truck)
  // Wrapped on a 192 m span (12 * 16 m) so spacing never shifts across wraps
  const MILEPOST_STEP = 16;
  const MILEPOST_COUNT = 12;
  const MILEPOST_SPAN = MILEPOST_STEP * MILEPOST_COUNT; // 192 m (3 * 64 m stops)
  const milepostGeo = trackDisposable(new THREE.BoxGeometry(0.11, 0.92, 0.11));
  const milepostMat = makeLambert(0x3a3e47);
  const milepostInstanced = new THREE.InstancedMesh(
    milepostGeo,
    milepostMat,
    MILEPOST_COUNT,
  );
  milepostInstanced.frustumCulled = false;
  scene.add(milepostInstanced);

  const milepostStripGeo = trackDisposable(new THREE.BoxGeometry(0.135, 0.14, 0.135));
  const milepostStripMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }),
  );
  applyDirectionalFog(milepostStripMat);
  const milepostStripInstanced = new THREE.InstancedMesh(
    milepostStripGeo,
    milepostStripMat,
    MILEPOST_COUNT,
  );
  milepostStripInstanced.frustumCulled = false;
  scene.add(milepostStripInstanced);

  const milepostCapGeo = trackDisposable(new THREE.BoxGeometry(0.15, 0.08, 0.15));
  const milepostCapMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
  );
  applyDirectionalFog(milepostCapMat);
  const milepostCapInstanced = new THREE.InstancedMesh(
    milepostCapGeo,
    milepostCapMat,
    MILEPOST_COUNT / 4, // Exact 64 m stop markers
  );
  milepostCapInstanced.frustumCulled = false;
  scene.add(milepostCapInstanced);

  const _milepostBaseColor = new THREE.Color(0xdbeafe);
  const _milepostStopColor = new THREE.Color(0xfbbf24);
  const syncMileposts = (odometerM: number) => {
    const phase = ((odometerM % MILEPOST_SPAN) + MILEPOST_SPAN) % MILEPOST_SPAN;
    let stopIdx = 0;
    for (let i = 0; i < MILEPOST_COUNT; i++) {
      const distAhead = (i * MILEPOST_STEP - phase + MILEPOST_SPAN) % MILEPOST_SPAN;
      const z = -distAhead + MILEPOST_SPAN * 0.5;
      // Align exact 64 m multiples with stop markers (world z = 0, -64, +64...)
      const markerWorldM = Math.round((odometerM - z) / MILEPOST_STEP) * MILEPOST_STEP;
      const isStop = Math.abs(markerWorldM) % 64 === 0;
      const postH = isStop ? 1.18 : 0.92;

      _dummy.position.set(-3.85, postH * 0.5, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, isStop ? 1.28 : 1, 1);
      _dummy.updateMatrix();
      milepostInstanced.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(-3.85, postH - 0.16, z);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      milepostStripInstanced.setMatrixAt(i, _dummy.matrix);
      milepostStripInstanced.setColorAt(
        i,
        isStop ? _milepostStopColor : _milepostBaseColor,
      );

      if (isStop && stopIdx < milepostCapInstanced.count) {
        _dummy.position.set(-3.85, postH + 0.04, z);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        milepostCapInstanced.setMatrixAt(stopIdx, _dummy.matrix);
        stopIdx++;
      }
    }
    milepostInstanced.instanceMatrix.needsUpdate = true;
    milepostStripInstanced.instanceMatrix.needsUpdate = true;
    if (milepostStripInstanced.instanceColor) {
      milepostStripInstanced.instanceColor.needsUpdate = true;
    }
    milepostCapInstanced.instanceMatrix.needsUpdate = true;
  };
  syncMileposts(0);
  let lastMilepostOdo = 0;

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

  // --- 1 Vintage Low-Poly Passenger Wagon coupled behind the front combat cart (+Z) ---
  const wagonBodyMat = makeLambert(0x28364a);
  const wagonLowerMat = makeLambert(0x1f2a3a);
  const wagonRoofMat = makeLambert(0x1a202c);
  const wagonTrimMat = makeLambert(0x4b5563);
  const wagonIronMat = makeLambert(0x2a303c);
  const wagonDeckMat = makeLambert(0x523a29);
  const wagonStripeMat = makeLambert(0xb36a2d);
  const wagonBrassMat = makeLambert(0xc59a45);
  const wagonWinMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xffd185 }),
  );
  const wagonWinDimMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0x1a2233 }),
  );

  // Coupler & flexible vestibule link behind the combat cart
  const coupler = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.32, 0.14, 0.54)),
    trimMat,
  );
  coupler.position.set(0, 0.62, halfL + 0.25);
  cartGroup.add(coupler);
  const couplerKnuckle = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.46, 0.22, 0.12)),
    wagonIronMat,
  );
  couplerKnuckle.position.set(0, 0.62, halfL + 0.48);
  cartGroup.add(couplerKnuckle);

  const wGroup = new THREE.Group();
  const wagonCenterZ = halfL + 0.52 + 3.05; // front balcony edge sits ~0.52m behind cart rear rail
  wGroup.position.set(0, 0, wagonCenterZ);
  cartGroup.add(wGroup);

  // Main heavy steel underframe spanning cabin + both open balconies (total length 6.1m)
  const wChassis = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.38, 0.18, 6.08)),
    wagonIronMat,
  );
  wChassis.position.set(0, 0.72, 0);
  wGroup.add(wChassis);

  // Wooden plank veranda floor across the full length (exposed on both end balconies)
  const wDeck = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.36, 0.08, 6.04)),
    wagonDeckMat,
  );
  wDeck.position.set(0, 0.85, 0);
  wGroup.add(wDeck);

  // Underbody air-brake / battery cylinders so it reads unmistakably as rail rolling stock
  const brakeTank = new THREE.Mesh(
    trackDisposable(new THREE.CylinderGeometry(0.18, 0.18, 1.35, 8)),
    wagonIronMat,
  );
  brakeTank.rotation.x = Math.PI / 2;
  brakeTank.position.set(0.32, 0.46, 0);
  wGroup.add(brakeTank);
  const batteryBox = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.68, 0.28, 1.05)),
    wagonRoofMat,
  );
  batteryBox.position.set(-0.38, 0.48, 0);
  wGroup.add(batteryBox);

  // Main enclosed cabin (length 4.3m, leaving generous 0.88m open balconies at BOTH ends)
  const cabinLen = 4.3;
  const wBody = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.28, 1.98, cabinLen)),
    wagonBodyMat,
  );
  wBody.position.set(0, 1.88, 0);
  wGroup.add(wBody);

  // Lower wainscoting panel & warm gold/ochre coach stripe
  const wLower = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.33, 0.68, cabinLen + 0.02)),
    wagonLowerMat,
  );
  wLower.position.set(0, 1.24, 0);
  wGroup.add(wLower);

  const wBeltStripe = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.36, 0.09, cabinLen + 0.04)),
    wagonStripeMat,
  );
  wBeltStripe.position.set(0, 1.59, 0);
  wGroup.add(wBeltStripe);

  const wUpperStripe = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.36, 0.07, cabinLen + 0.04)),
    wagonStripeMat,
  );
  wUpperStripe.position.set(0, 2.74, 0);
  wGroup.add(wUpperStripe);

  // Stepped vintage arched roof extending full 6.16m to shelter both end balconies
  const wRoofEave = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.5, 0.14, 6.16)),
    wagonRoofMat,
  );
  wRoofEave.position.set(0, 2.94, 0);
  wGroup.add(wRoofEave);

  const wRoofMid = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.04, 0.16, 6.08)),
    wagonRoofMat,
  );
  wRoofMid.position.set(0, 3.09, 0);
  wGroup.add(wRoofMid);

  // Raised clerestory monitor cupola with tiny glowing skylight slits & round vents
  const wClerestory = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.18, 0.24, 4.9)),
    wagonTrimMat,
  );
  wClerestory.position.set(0, 3.29, 0);
  wGroup.add(wClerestory);

  const wClerestoryCap = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.34, 0.08, 5.06)),
    wagonRoofMat,
  );
  wClerestoryCap.position.set(0, 3.43, 0);
  wGroup.add(wClerestoryCap);

  const clerestoryWinGeo = trackDisposable(new THREE.BoxGeometry(0.04, 0.1, 0.48));
  for (const sx of [-0.6, 0.6]) {
    for (let ci = 0; ci < 5; ci++) {
      const cw = new THREE.Mesh(clerestoryWinGeo, wagonWinMat);
      cw.position.set(sx, 3.28, -1.7 + ci * 0.85);
      wGroup.add(cw);
    }
  }
  const ventGeo = trackDisposable(new THREE.CylinderGeometry(0.09, 0.11, 0.12, 6));
  const ventCapGeo = trackDisposable(new THREE.ConeGeometry(0.14, 0.08, 6));
  for (const vz of [-1.5, 0, 1.5]) {
    const vent = new THREE.Mesh(ventGeo, wagonIronMat);
    vent.position.set(0, 3.53, vz);
    const cap = new THREE.Mesh(ventCapGeo, wagonTrimMat);
    cap.position.set(0, 3.62, vz);
    wGroup.add(vent, cap);
  }

  // Side passenger windows with raised outer frames, mullions, and vertical pilasters
  const wagonWinGeo = trackDisposable(new THREE.BoxGeometry(0.04, 0.72, 0.56));
  const wagonWinFrameGeo = trackDisposable(new THREE.BoxGeometry(0.055, 0.84, 0.66));
  const wagonMullionGeo = trackDisposable(new THREE.BoxGeometry(0.065, 0.05, 0.58));
  const wagonPilasterGeo = trackDisposable(new THREE.BoxGeometry(0.06, 1.24, 0.11));

  for (const sx of [-1, 1] as const) {
    for (let zi = 0; zi < 4; zi++) {
      const wz = -1.42 + zi * 0.95;
      const lit = zi !== 2;
      const frame = new THREE.Mesh(wagonWinFrameGeo, wagonIronMat);
      frame.position.set(sx * 1.15, 2.08, wz);
      const win = new THREE.Mesh(
        wagonWinGeo,
        lit ? wagonWinMat : wagonWinDimMat,
      );
      win.position.set(sx * 1.165, 2.08, wz);
      const mullion = new THREE.Mesh(wagonMullionGeo, wagonTrimMat);
      mullion.position.set(sx * 1.165, 2.26, wz);
      wGroup.add(frame, win, mullion);
    }
    for (let pi = 0; pi <= 4; pi++) {
      const pz = -1.9 + pi * 0.95;
      const pilaster = new THREE.Mesh(wagonPilasterGeo, wagonTrimMat);
      pilaster.position.set(sx * 1.155, 2.15, pz);
      wGroup.add(pilaster);
    }
  }

  // Open end balconies (verandas) at front (-Z, clearly visible from combat cart!) and rear (+Z)
  const balDoorFrameGeo = trackDisposable(new THREE.BoxGeometry(0.84, 1.72, 0.08));
  const balDoorGeo = trackDisposable(new THREE.BoxGeometry(0.68, 1.62, 0.09));
  const balDoorGlassGeo = trackDisposable(new THREE.BoxGeometry(0.42, 0.56, 0.11));
  const balLampGeo = trackDisposable(new THREE.BoxGeometry(0.24, 0.11, 0.08));
  const balRoofPostGeo = trackDisposable(new THREE.BoxGeometry(0.065, 2.04, 0.065));
  const balRailBarGeo = trackDisposable(new THREE.BoxGeometry(0.76, 0.055, 0.055));
  const balRailMidGeo = trackDisposable(new THREE.BoxGeometry(0.74, 0.04, 0.04));
  const balSpindleGeo = trackDisposable(new THREE.BoxGeometry(0.032, 0.88, 0.032));
  const balGateBarGeo = trackDisposable(new THREE.BoxGeometry(0.76, 0.04, 0.04));
  const balCornerGrabGeo = trackDisposable(new THREE.CylinderGeometry(0.02, 0.02, 1.15, 6));
  const balStepGeo = trackDisposable(new THREE.BoxGeometry(0.24, 0.05, 0.62));
  const balStepStrutGeo = trackDisposable(new THREE.BoxGeometry(0.04, 0.42, 0.04));
  const balBumperGeo = trackDisposable(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 8));

  for (const endSign of [-1, 1] as const) {
    const bulkheadZ = endSign * (cabinLen * 0.5);
    const outerZ = endSign * 2.98;

    // Bulkhead doorway with warm frosted glass pane, brass handle & overhead porch lamp
    const doorFrame = new THREE.Mesh(balDoorFrameGeo, wagonIronMat);
    doorFrame.position.set(0, 1.74, bulkheadZ + endSign * 0.02);
    const door = new THREE.Mesh(balDoorGeo, wagonDeckMat);
    door.position.set(0, 1.7, bulkheadZ + endSign * 0.035);
    const doorGlass = new THREE.Mesh(balDoorGlassGeo, wagonWinMat);
    doorGlass.position.set(0, 2.04, bulkheadZ + endSign * 0.045);
    const doorKnob = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.06, 0.06, 0.08)),
      wagonBrassMat,
    );
    doorKnob.position.set(0.22, 1.58, bulkheadZ + endSign * 0.075);
    const porchLamp = new THREE.Mesh(balLampGeo, wagonWinMat);
    porchLamp.position.set(0, 2.74, bulkheadZ + endSign * 0.16);
    wGroup.add(doorFrame, door, doorGlass, doorKnob, porchLamp);

    // Small bulkhead end windows flanking the doorway
    for (const wx of [-0.74, 0.74]) {
      const eWin = new THREE.Mesh(
        trackDisposable(new THREE.BoxGeometry(0.36, 0.62, 0.06)),
        wagonWinMat,
      );
      eWin.position.set(wx, 2.08, bulkheadZ + endSign * 0.035);
      wGroup.add(eWin);
    }

    // Two roof-supporting corner iron posts on the outer balcony edge
    for (const sx of [-1, 1] as const) {
      const post = new THREE.Mesh(balRoofPostGeo, wagonIronMat);
      post.position.set(sx * 1.11, 1.88, outerZ);
      wGroup.add(post);

      // Brass grab irons beside the balcony steps
      const grab = new THREE.Mesh(balCornerGrabGeo, wagonBrassMat);
      grab.position.set(sx * 1.19, 1.38, outerZ - endSign * 0.18);
      wGroup.add(grab);

      // Hanging wooden entry steps down the sides of each balcony
      const stepZ = bulkheadZ + endSign * 0.42;
      for (const sIdx of [0, 1]) {
        const step = new THREE.Mesh(balStepGeo, wagonDeckMat);
        step.position.set(sx * (1.22 + sIdx * 0.05), 0.64 - sIdx * 0.2, stepZ);
        wGroup.add(step);
      }
      for (const sz of [-0.26, 0.26]) {
        const strut = new THREE.Mesh(balStepStrutGeo, wagonIronMat);
        strut.position.set(sx * 1.24, 0.56, stepZ + sz);
        wGroup.add(strut);
      }

      // Wrought-iron end railing wings flanking the central crossover opening
      const railTop = new THREE.Mesh(balRailBarGeo, wagonBrassMat);
      railTop.position.set(sx * 0.73, 1.79, outerZ);
      const railMid = new THREE.Mesh(balRailMidGeo, wagonIronMat);
      railMid.position.set(sx * 0.73, 1.34, outerZ);
      wGroup.add(railTop, railMid);

      for (const rx of [0.39, 0.62, 0.85]) {
        const spindle = new THREE.Mesh(balSpindleGeo, wagonIronMat);
        spindle.position.set(sx * rx, 1.34, outerZ);
        wGroup.add(spindle);
      }

      // Twin classic European round train buffers on the end beam
      const bumper = new THREE.Mesh(balBumperGeo, wagonIronMat);
      bumper.rotation.x = Math.PI / 2;
      bumper.position.set(sx * 0.76, 0.68, outerZ + endSign * 0.1);
      wGroup.add(bumper);
    }

    // Center safety gate bar across the balcony crossover gap
    const gateBar = new THREE.Mesh(balGateBarGeo, wagonBrassMat);
    gateBar.position.set(0, 1.44, outerZ);
    wGroup.add(gateBar);
  }

  // Two detailed rail bogies (side frames + flanged rotating wheel pairs)
  const wagonWheelGeo = trackDisposable(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 8));
  const wagonAxleGeo = trackDisposable(new THREE.CylinderGeometry(0.05, 0.05, 1.56, 6));
  const bogieFrameGeo = trackDisposable(new THREE.BoxGeometry(0.11, 0.22, 1.52));
  const bogieSpringGeo = trackDisposable(new THREE.BoxGeometry(0.14, 0.18, 0.24));
  for (const bogieZ of [-1.82, 1.82]) {
    for (const bx of [-0.82, 0.82]) {
      const sideFrame = new THREE.Mesh(bogieFrameGeo, wagonIronMat);
      sideFrame.position.set(bx, 0.44, bogieZ);
      const spring = new THREE.Mesh(bogieSpringGeo, wagonTrimMat);
      spring.position.set(bx, 0.45, bogieZ);
      wGroup.add(sideFrame, spring);
    }
    for (const wz of [-0.52, 0.52]) {
      const axle = new THREE.Mesh(wagonAxleGeo, wheelMat);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(0, 0.37, bogieZ + wz);
      wGroup.add(axle);
      for (const wx of [-0.72, 0.72]) {
        const wheel = new THREE.Mesh(wagonWheelGeo, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.37, bogieZ + wz);
        wGroup.add(wheel);
        wheelMeshes.push(wheel);
      }
    }
  }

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

  // Lightweight Quest-3-safe drifting dust/ember motes around the front lanterns & deck
  const MOTE_COUNT = 42;
  const moteGeo = trackDisposable(new THREE.OctahedronGeometry(0.015, 0));
  const moteMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xffd180 }),
  );
  const moteInstanced = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
  moteInstanced.frustumCulled = false;
  cartGroup.add(moteInstanced);

  const _moteColorSunset = new THREE.Color(0xffcfa0);
  const _moteColorEmber = new THREE.Color(0xffaa44);
  interface MoteEntry {
    baseX: number;
    baseY: number;
    z: number;
    driftSpeed: number;
    phase: number;
    scale: number;
    bobAmp: number;
    swayAmp: number;
  }
  const moteEntries: MoteEntry[] = [];
  for (let i = 0; i < MOTE_COUNT; i++) {
    const cluster = i % 3;
    // Two clusters hug the left/right front lanterns; one floats lightly across the deck
    const baseX =
      cluster === 0
        ? -halfW + 0.06 + (Math.random() - 0.5) * 1.45
        : cluster === 1
          ? halfW - 0.06 + (Math.random() - 0.5) * 1.45
          : (Math.random() - 0.5) * 2.8;
    const baseY =
      cluster < 2
        ? deckY + 1.05 + Math.random() * 1.0
        : deckY + 0.65 + Math.random() * 1.65;
    moteEntries.push({
      baseX,
      baseY,
      z: -halfL - 0.5 + Math.random() * (CART_CONFIG.length + 1.6),
      driftSpeed: 0.14 + Math.random() * 0.24,
      phase: Math.random() * Math.PI * 2,
      scale: 0.6 + Math.random() * 0.9,
      bobAmp: 0.08 + Math.random() * 0.14,
      swayAmp: 0.07 + Math.random() * 0.12,
    });
  }
  let moteTime = 0;
  const updateMotes = (dt: number, driveDeltaZ: number, nightT: number) => {
    moteTime += dt;
    moteMat.color.copy(_moteColorSunset).lerp(_moteColorEmber, nightT);
    const zMin = -halfL - 0.8;
    const zMax = halfL + 1.2;
    const zSpan = zMax - zMin;
    for (let i = 0; i < moteEntries.length; i++) {
      const m = moteEntries[i];
      m.z += m.driftSpeed * dt + driveDeltaZ * 0.42;
      if (m.z > zMax) {
        m.z = zMin + ((m.z - zMax) % zSpan);
      }
      const x = m.baseX + Math.sin(moteTime * 0.9 + m.phase) * m.swayAmp;
      const y = m.baseY + Math.sin(moteTime * 1.3 + m.phase * 1.7) * m.bobAmp;
      const pulse = 0.72 + 0.28 * Math.sin(moteTime * 3.1 + m.phase * 2.3);
      const s = m.scale * pulse;
      _dummy.position.set(x, y, m.z);
      _dummy.rotation.set(moteTime * 0.6 + m.phase, moteTime * 0.8, 0);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      moteInstanced.setMatrixAt(i, _dummy.matrix);
    }
    moteInstanced.instanceMatrix.needsUpdate = true;
  };
  updateMotes(0, 0, 0);

  // --- 3 Equipment Pedestals (Front-center nose + 2 Rear corners replacing rear lanterns) ---
  const equipPedHeight = CART_CONFIG.railHeight + 0.16; // slightly taller than railing
  const equipPedGeo = trackDisposable(new THREE.BoxGeometry(0.24, equipPedHeight, 0.24));
  const equipCapGeo = trackDisposable(new THREE.BoxGeometry(0.3, 0.05, 0.3));
  const radarDishMat = makeLambert(0x94a3b8);
  const turretTipMat = trackDisposable(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  const turretAccentMat = makeLambert(0xd97706);
  const turretHitMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      visible: false,
    }),
  );
  const turretHitGeo = trackDisposable(new THREE.BoxGeometry(0.46, 0.56, 0.46));
  const pedRingGeo = trackDisposable(new THREE.RingGeometry(0.11, 0.145, 16));
  const turretInteractables: THREE.Object3D[] = [];

  interface PedestalVisual {
    side: PedestalId;
    px: number;
    pz: number;
    anchor: THREE.Object3D;
    ring: THREE.Mesh;
    ringMat: THREE.MeshBasicMaterial;
    autoTurretGroup: THREE.Group;
    autoYawPivot: THREE.Group;
    autoPitchPivot: THREE.Group;
    autoRadarPivot: THREE.Group;
    gunMount: THREE.Object3D;
    turretHitMesh: THREE.Mesh;
    baseYaw: number;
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

    // Auto-Turret Base cradle (mounts any eligible firearm UPSIDE DOWN so its magwell sticks straight up)
    const autoTurretGroup = new THREE.Group();
    autoTurretGroup.position.set(0, equipPedHeight + 0.05, 0);
    autoTurretGroup.visible = false;
    base.add(autoTurretGroup);

    const autoBaseRing = new THREE.Mesh(
      trackDisposable(new THREE.CylinderGeometry(0.13, 0.15, 0.06, 10)),
      trimMat,
    );
    autoBaseRing.position.y = 0.03;
    autoTurretGroup.add(autoBaseRing);

    const autoCollar = new THREE.Mesh(
      trackDisposable(new THREE.CylinderGeometry(0.125, 0.125, 0.02, 10)),
      turretAccentMat,
    );
    autoCollar.position.y = 0.068;
    autoTurretGroup.add(autoCollar);

    const autoYawPivot = new THREE.Group();
    autoYawPivot.position.y = 0.18;
    autoYawPivot.rotation.y = baseYaw;
    autoTurretGroup.add(autoYawPivot);

    const autoYokeBase = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.28, 0.04, 0.1)),
      railBarMat,
    );
    autoYokeBase.position.y = -0.1;
    autoYawPivot.add(autoYokeBase);
    for (const sx of [-0.125, 0.125]) {
      const arm = new THREE.Mesh(
        trackDisposable(new THREE.BoxGeometry(0.032, 0.2, 0.055)),
        railBarMat,
      );
      arm.position.set(sx, 0.0, 0);
      autoYawPivot.add(arm);
    }

    const autoPitchPivot = new THREE.Group();
    autoYawPivot.add(autoPitchPivot);

    // Inverted rail clamp saddle where the weapon hangs upside down
    const saddleBar = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.09, 0.036, 0.22)),
      trimMat,
    );
    saddleBar.position.set(0, -0.055, -0.02);
    const saddleSideL = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.022, 0.07, 0.1)),
      turretAccentMat,
    );
    saddleSideL.position.set(-0.045, -0.02, -0.01);
    const saddleSideR = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.022, 0.07, 0.1)),
      turretAccentMat,
    );
    saddleSideR.position.set(0.045, -0.02, -0.01);
    autoPitchPivot.add(saddleBar, saddleSideL, saddleSideR);

    // Gun hangs upside down (rotation.z = Math.PI) so the magazine sticks straight UP!
    const gunMount = new THREE.Object3D();
    gunMount.position.set(0, 0.025, 0.02);
    gunMount.rotation.set(0, 0, Math.PI);
    autoPitchPivot.add(gunMount);

    // Rear-offset spinning radar dish (clears tall 30/50/100/200-rd mags sticking straight up)
    const autoRadarMast = new THREE.Mesh(
      trackDisposable(new THREE.CylinderGeometry(0.014, 0.018, 0.18, 6)),
      railBarMat,
    );
    autoRadarMast.position.set(0, 0.08, 0.19);
    autoYawPivot.add(autoRadarMast);

    const autoRadarPivot = new THREE.Group();
    autoRadarPivot.position.set(0, 0.19, 0.19);
    autoYawPivot.add(autoRadarPivot);

    const autoDishBar = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.22, 0.04, 0.022)),
      radarDishMat,
    );
    const autoDishTip = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.028, 0.028, 0.028)),
      turretTipMat,
    );
    autoDishTip.position.set(0, 0.036, 0);
    autoRadarPivot.add(autoDishBar, autoDishTip);

    // Desktop click/E hitbox for mounting & reloading turret guns
    const turretHitMesh = new THREE.Mesh(turretHitGeo, turretHitMat);
    turretHitMesh.position.set(0, 0.18, 0);
    turretHitMesh.userData.interactAction = `turret:${side}` as WorldInteractAction;
    autoTurretGroup.add(turretHitMesh);
    turretInteractables.push(turretHitMesh);

    return {
      side,
      px,
      pz,
      anchor,
      ring,
      ringMat,
      autoTurretGroup,
      autoYawPivot,
      autoPitchPivot,
      autoRadarPivot,
      gunMount,
      turretHitMesh,
      baseYaw,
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

  const pedestalTurretGunMounts: Record<PedestalId, THREE.Object3D> = {
    front: pedestalVisuals.front.gunMount,
    left: pedestalVisuals.left.gunMount,
    right: pedestalVisuals.right.gunMount,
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

    // OVERDRIVE / DEPARTURE Lamp Bar
    const odReady = state.phase === 'wave' && state.overdriveCooldownWaves === 0;
    const odLocked = state.phase === 'wave' && state.overdriveCooldownWaves > 0;
    const inShopNow = state.phase === 'shop';
    const inStationNow = state.phase === 'station';
    const warnUnarmed = inStationNow && state.unarmedWarningTimer > 0;
    dashCtx.fillStyle = warnUnarmed
      ? '#7c2d12'
      : odReady
        ? '#9a3412'
        : inShopNow || inStationNow
          ? '#065f46'
          : '#1e293b';
    dashCtx.fillRect(24, 256, 592, 44);
    dashCtx.strokeStyle = warnUnarmed
      ? '#ef4444'
      : odReady
        ? '#f97316'
        : inShopNow || inStationNow
          ? '#34d399'
          : '#475569';
    dashCtx.lineWidth = 4;
    dashCtx.strokeRect(24, 256, 592, 44);
    dashCtx.textAlign = 'center';
    dashCtx.fillStyle = warnUnarmed
      ? '#fef08a'
      : odReady
        ? '#ffedd5'
        : inShopNow || inStationNow
          ? '#d1fae5'
          : '#64748b';
    dashCtx.font = warnUnarmed ? 'bold 19px monospace' : 'bold 21px monospace';
    dashCtx.fillText(
      warnUnarmed
        ? 'UNARMED! PULL AGAIN TO DEPART'
        : odReady
          ? 'LEVER: OVERDRIVE READY'
          : odLocked
            ? 'OVERDRIVE COOLING'
            : inStationNow
              ? 'PULL LEVER: DEPART STATION'
              : inShopNow
                ? 'PULL LEVER: NEXT WAVE'
                : 'ENGINE RUNNING',
      320,
      286,
    );
    dashTex.needsUpdate = true;
  };

  // --- Rear Floor-Standing Full-Width Weapon Rack (8 upright slots + solid backboard hiding under-shelf space) ---
  const rackGroup = new THREE.Group();
  rackGroup.position.set(0, deckY, 1.12);
  cartGroup.add(rackGroup);

  const rackBase = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.26, 0.07, 0.22)),
    trimMat,
  );
  rackBase.position.y = 0.035;
  rackGroup.add(rackBase);

  // Full solid backboard spanning deck -> shelf height (0.86m) so nothing beneath the shelf shows through
  const rackBackboard = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.26, 0.86, 0.04)),
    deckMat,
  );
  rackBackboard.position.set(0, 0.43, 0.095);
  rackGroup.add(rackBackboard);

  const rackBackCap = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.28, 0.035, 0.06)),
    trimMat,
  );
  rackBackCap.position.set(0, 0.86, 0.095);
  rackGroup.add(rackBackCap);

  const rackCheekGeo = trackDisposable(new THREE.BoxGeometry(0.045, 0.86, 0.2));
  for (const cx of [-1.11, 1.11]) {
    const cheek = new THREE.Mesh(rackCheekGeo, deckMat);
    cheek.position.set(cx, 0.43, 0.01);
    rackGroup.add(cheek);
  }

  const rackFrontBar = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.22, 0.032, 0.025)),
    railBarMat,
  );
  rackFrontBar.position.set(0, 0.19, -0.082);
  rackGroup.add(rackFrontBar);

  const rackDivGeo = trackDisposable(new THREE.BoxGeometry(0.016, 0.11, 0.18));
  for (const dx of [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75]) {
    const div = new THREE.Mesh(rackDivGeo, railBarMat);
    div.position.set(dx, 0.11, 0);
    rackGroup.add(div);
  }

  const rackAnchors = {} as Record<RackSlot, THREE.Object3D>;
  const rackRings = {} as Record<RackSlot, THREE.Mesh>;
  const rackRingMat = trackDisposable(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  const rackRingGeo = trackDisposable(new THREE.RingGeometry(0.055, 0.075, 16));
  const rackSlotXs: number[] = [
    -0.875, -0.625, -0.375, -0.125, 0.125, 0.375, 0.625, 0.875,
  ];
  for (let i = 0; i < RACK_SLOTS.length; i++) {
    const slot = RACK_SLOTS[i];
    const rx = rackSlotXs[i];
    const a = new THREE.Object3D();
    a.position.set(rx, 0.34, 0);
    rackGroup.add(a);
    rackAnchors[slot] = a;
    const ring = new THREE.Mesh(rackRingGeo, rackRingMat);
    ring.position.set(rx, 0.36, -0.092);
    ring.visible = false;
    rackGroup.add(ring);
    rackRings[slot] = ring;
  }

  const SHELF_TOP_Y = 0.86;
  const SHELF_TOP_SURFACE_Y = SHELF_TOP_Y + 0.025; // 0.885 above deck

  // --- Scrap / Unload Station (far right end of cart, flush with ammo shelf height, elevated readable sign) ---
  const scrapPedestal = new THREE.Group();
  scrapPedestal.position.set(0.96, deckY, 1.43);
  scrapPedestal.rotation.y = Math.PI;
  cartGroup.add(scrapPedestal);

  const scrapPedBody = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.36, SHELF_TOP_SURFACE_Y, 0.26)),
    trimMat,
  );
  scrapPedBody.position.set(0, SHELF_TOP_SURFACE_Y * 0.5, 0);
  scrapPedestal.add(scrapPedBody);

  const scrapBayGroup = new THREE.Group();
  scrapBayGroup.position.set(0, SHELF_TOP_SURFACE_Y, 0);
  scrapPedestal.add(scrapBayGroup);

  const scrapBase = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.16, 0.026, 0.18)),
    makeLambert(0x3a1c1c),
  );
  scrapBase.position.set(-0.088, 0.013, 0.01);
  scrapBayGroup.add(scrapBase);

  const scrapAnchor = new THREE.Object3D();
  scrapAnchor.position.set(-0.088, 0.082, 0.01);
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
    trackDisposable(new THREE.RingGeometry(0.06, 0.078, 16)),
    scrapRingMat,
  );
  scrapRing.rotation.x = -Math.PI / 2;
  scrapRing.position.set(-0.088, 0.032, 0.01);
  scrapRing.visible = false;
  scrapBayGroup.add(scrapRing);

  const crushPedestalBlock = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.145, 0.06, 0.17)),
    makeLambert(0xca8a04),
  );
  crushPedestalBlock.position.set(0.088, 0.03, 0.01);
  scrapBayGroup.add(crushPedestalBlock);

  const crushCapMat = makeLambert(0xdc2626);
  const crushCap = new THREE.Mesh(
    trackDisposable(new THREE.CylinderGeometry(0.054, 0.062, 0.046, 12)),
    crushCapMat,
  );
  crushCap.position.set(0.088, 0.08, 0.01);
  scrapBayGroup.add(crushCap);

  // Short rear riser behind tray & CRUSH button so the sign sits clearly above the weapon rack & shelf
  const scrapRiser = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.36, 0.34, 0.03)),
    trimMat,
  );
  scrapRiser.position.set(0, SHELF_TOP_SURFACE_Y + 0.17, -0.115);
  scrapPedestal.add(scrapRiser);

  const crushCanvas = document.createElement('canvas');
  crushCanvas.width = 256;
  crushCanvas.height = 96;
  const crushCtx = crushCanvas.getContext('2d')!;
  const crushTex = trackDisposable(new THREE.CanvasTexture(crushCanvas));
  crushTex.colorSpace = THREE.SRGBColorSpace;
  const crushSign = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(0.34, 0.135)),
    trackDisposable(new THREE.MeshBasicMaterial({ map: crushTex })),
  );
  crushSign.position.set(0, SHELF_TOP_SURFACE_Y + 0.255, -0.098);
  scrapPedestal.add(crushSign);

  const crushHitbox = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.22, 0.24, 0.24)),
    trackDisposable(new THREE.MeshBasicMaterial({ visible: false })),
  );
  crushHitbox.position.set(0.088, 0.1, 0.01);
  crushHitbox.userData.interactAction = 'crushScrap' satisfies WorldInteractAction;
  scrapBayGroup.add(crushHitbox);
  interactables.push(crushHitbox);

  // --- Single Continuous Rear Shelf: 4 Shared Slots (Special Ammo OR Grenades) + Permanent STD Ammo ---
  const ammoBenchGroup = new THREE.Group();
  ammoBenchGroup.position.set(
    AMMO_BOX_CONFIG.localX,
    AMMO_BOX_CONFIG.localY,
    AMMO_BOX_CONFIG.localZ,
  );
  cartGroup.add(ammoBenchGroup);

  const SHELF_LEG_H = SHELF_TOP_Y - 0.025;
  const benchLegsGeo = trackDisposable(new THREE.BoxGeometry(0.055, SHELF_LEG_H, 0.055));
  for (const bx of [-1.06, -0.19, 0.68]) {
    for (const bz of [-0.095, 0.095]) {
      const leg = new THREE.Mesh(benchLegsGeo, trimMat);
      leg.position.set(bx, SHELF_LEG_H * 0.5, bz);
      ammoBenchGroup.add(leg);
    }
  }

  // Single shelf spanning x = -1.12 .. +0.74 (width 1.86, center -0.19)
  const unifiedShelfTop = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.86, 0.05, 0.26)),
    deckMat,
  );
  unifiedShelfTop.position.set(-0.19, SHELF_TOP_Y, 0);
  ammoBenchGroup.add(unifiedShelfTop);

  const shelfEdgeTrim = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(1.86, 0.022, 0.016)),
    trackDisposable(new THREE.MeshBasicMaterial({ color: 0x94a3b8 })),
  );
  shelfEdgeTrim.position.set(-0.19, SHELF_TOP_Y + 0.012, -0.132);
  ammoBenchGroup.add(shelfEdgeTrim);

  // Vertical divider fins between all 5 crate slots (0.36m center-to-center, 0.14m clear air gap)
  const shelfDividerGeo = trackDisposable(new THREE.BoxGeometry(0.018, 0.095, 0.24));
  for (const fx of [-0.73, -0.37, -0.01, 0.35]) {
    const fin = new THREE.Mesh(shelfDividerGeo, railBarMat);
    fin.position.set(fx, SHELF_TOP_Y + 0.07, 0);
    ammoBenchGroup.add(fin);
  }

  // Recessed diamond markers on the 4 shared slots (STD sits permanently at slot 5 on the right next to Scrap)
  const emptySlotMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0x334155, side: THREE.DoubleSide }),
  );
  const emptySlotGeo = trackDisposable(new THREE.RingGeometry(0.072, 0.09, 4));
  const SHARED_SLOT_XS: number[] = [-0.91, -0.55, -0.19, 0.17];
  const STD_SLOT_X = 0.53;
  for (const sx of SHARED_SLOT_XS) {
    const marker = new THREE.Mesh(emptySlotGeo, emptySlotMat);
    marker.rotation.x = -Math.PI / 2;
    marker.rotation.z = Math.PI / 4;
    marker.position.set(sx, SHELF_TOP_Y + 0.028, 0);
    ammoBenchGroup.add(marker);
  }

  const ALL_AMMO_LIST: AmmoTypeId[] = [
    'standard',
    'shock',
    'freeze',
    'explosive',
    'toxic',
    'ap',
  ];

  const ammoAnchors: Record<AmmoTypeId, THREE.Object3D> = {
    standard: new THREE.Object3D(),
    shock: new THREE.Object3D(),
    freeze: new THREE.Object3D(),
    explosive: new THREE.Object3D(),
    toxic: new THREE.Object3D(),
    ap: new THREE.Object3D(),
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

  const crateGeo = trackDisposable(new THREE.BoxGeometry(0.22, 0.165, 0.22));
  const ringGeoAmmo = trackDisposable(new THREE.RingGeometry(0.06, 0.08, 16));
  const CRATE_CENTER_Y = SHELF_TOP_Y + 0.025 + 0.0825; // flush on top of shelf

  for (const type of ALL_AMMO_LIST) {
    const cfg = AMMO_TYPES[type];
    const g = new THREE.Group();
    g.position.set(type === 'standard' ? STD_SLOT_X : SHARED_SLOT_XS[0], 0, 0);
    g.visible = type === 'standard';
    ammoBenchGroup.add(g);
    ammoCrateGroups[type] = g;

    const crateMat = makeLambert(cfg.crateColor);
    const crate = new THREE.Mesh(crateGeo, crateMat);
    crate.position.set(0, CRATE_CENTER_Y, 0);
    g.add(crate);

    const clasp = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.072, 0.05, 0.018)),
      brassMat,
    );
    clasp.position.set(0, CRATE_CENTER_Y + 0.025, -0.114);
    g.add(clasp);

    const anchor = ammoAnchors[type];
    anchor.position.set(0, CRATE_CENTER_Y + 0.13, 0);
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
    rMesh.position.set(0, CRATE_CENTER_Y + 0.09, 0);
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
      trackDisposable(new THREE.PlaneGeometry(0.21, 0.088)),
      trackDisposable(new THREE.MeshBasicMaterial({ map: cTex })),
    );
    sign.position.set(0, CRATE_CENTER_Y - 0.012, -0.126);
    sign.rotation.y = Math.PI;
    g.add(sign);

    ammoCrateBars[type] = {
      canvas: cCanvas,
      ctx: cCtx,
      tex: cTex,
      lidMat: crateMat,
    };
  }

  // Throwable Crate slots on the LEFT wing of the exact same rear shelf
  const throwableAnchors: Record<ThrowableId, THREE.Object3D> = {
    frag: new THREE.Object3D(),
    shock: new THREE.Object3D(),
    freeze: new THREE.Object3D(),
    toxic: new THREE.Object3D(),
    flare: new THREE.Object3D(),
  };
  const throwableRings: Record<
    ThrowableId,
    { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }
  > = {} as Record<ThrowableId, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>;
  const throwableCrateGroups: Record<ThrowableId, THREE.Group> = {} as Record<
    ThrowableId,
    THREE.Group
  >;
  const throwableCrateBars: Partial<
    Record<
      ThrowableId,
      {
        canvas: HTMLCanvasElement;
        ctx: CanvasRenderingContext2D;
        tex: THREE.CanvasTexture;
        lidMat: THREE.MeshLambertMaterial;
      }
    >
  > = {};
  const tCrateGeo = trackDisposable(new THREE.BoxGeometry(0.22, 0.165, 0.22));
  const tStripeGeo = trackDisposable(new THREE.BoxGeometry(0.226, 0.028, 0.226));

  for (const tType of THROWABLE_ORDER) {
    const cfg = THROWABLES[tType];
    const g = new THREE.Group();
    g.position.set(SHARED_SLOT_XS[0], 0, 0);
    g.visible = false;
    ammoBenchGroup.add(g);
    throwableCrateGroups[tType] = g;

    const crateMat = makeLambert(cfg.crateColor);
    const crate = new THREE.Mesh(tCrateGeo, crateMat);
    crate.position.set(0, CRATE_CENTER_Y, 0);
    g.add(crate);

    const stripe = new THREE.Mesh(
      tStripeGeo,
      trackDisposable(new THREE.MeshBasicMaterial({ color: cfg.color })),
    );
    stripe.position.set(0, CRATE_CENTER_Y + 0.056, 0);
    g.add(stripe);

    const anchor = throwableAnchors[tType];
    anchor.position.set(0, CRATE_CENTER_Y + 0.13, 0);
    g.add(anchor);

    const rMat = trackDisposable(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    const rMesh = new THREE.Mesh(ringGeoAmmo, rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(0, CRATE_CENTER_Y + 0.09, 0);
    rMesh.visible = false;
    g.add(rMesh);
    throwableRings[tType] = { mesh: rMesh, mat: rMat };

    const tCanvas = document.createElement('canvas');
    tCanvas.width = 192;
    tCanvas.height = 80;
    const tCtx = tCanvas.getContext('2d')!;
    const tTex = trackDisposable(new THREE.CanvasTexture(tCanvas));
    tTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      trackDisposable(new THREE.PlaneGeometry(0.21, 0.088)),
      trackDisposable(new THREE.MeshBasicMaterial({ map: tTex })),
    );
    sign.position.set(0, CRATE_CENTER_Y - 0.012, -0.126);
    sign.rotation.y = Math.PI;
    g.add(sign);

    throwableCrateBars[tType] = {
      canvas: tCanvas,
      ctx: tCtx,
      tex: tTex,
      lidMat: crateMat,
    };
  }

  const ammoRefillAnchor = ammoAnchors.standard;
  let lastSpecialAmmoSig = '';
  const drawAmmoCrateSigns = (state: GameState) => {
    for (const type of ALL_AMMO_LIST) {
      const grp = ammoCrateGroups[type];
      if (type === 'standard') {
        grp.visible = true;
        grp.position.x = STD_SLOT_X;
      } else {
        const slotIdx = findShelfSlotForAmmo(state, type);
        if (slotIdx === -1) {
          grp.visible = false;
          continue;
        }
        grp.visible = true;
        grp.position.x = SHARED_SLOT_XS[slotIdx];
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

    for (const tType of THROWABLE_ORDER) {
      const grp = throwableCrateGroups[tType];
      const slotIdx = findShelfSlotForThrowable(state, tType);
      if (slotIdx === -1) {
        grp.visible = false;
        continue;
      }
      grp.visible = true;
      grp.position.x = SHARED_SLOT_XS[slotIdx];

      const ref = throwableCrateBars[tType];
      if (!ref) continue;
      const cfg = THROWABLES[tType];
      const count = state.throwableReserve[tType];
      const hex = `#${cfg.color.toString(16).padStart(6, '0')}`;
      ref.ctx.fillStyle = count > 0 ? '#0f172a' : '#111827';
      ref.ctx.fillRect(0, 0, 192, 80);
      ref.ctx.strokeStyle = count > 0 ? hex : '#334155';
      ref.ctx.lineWidth = 6;
      ref.ctx.strokeRect(3, 3, 186, 74);
      ref.ctx.fillStyle = count > 0 ? hex : '#475569';
      ref.ctx.font = 'bold 24px monospace';
      ref.ctx.textAlign = 'center';
      ref.ctx.fillText(`GRN ${cfg.shortLabel}`, 96, 32);
      ref.ctx.fillStyle = count > 0 ? '#f8fafc' : '#64748b';
      ref.ctx.font = 'bold 26px monospace';
      ref.ctx.fillText(count > 0 ? `x${count}` : 'EMPTY', 96, 65);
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

  // Inside Shop Display Wall (faces -X toward the cart; centered inside 2.38 m cargo bay)
  const displayGroup = new THREE.Group();
  displayGroup.position.set(-0.22, 1.76, 0.6);
  displayGroup.rotation.y = -Math.PI / 2;
  truckBody.add(displayGroup);

  const headerCanvas = document.createElement('canvas');
  headerCanvas.width = 768;
  headerCanvas.height = 68;
  const headerCtx = headerCanvas.getContext('2d')!;
  const headerTex = trackDisposable(new THREE.CanvasTexture(headerCanvas));
  headerTex.colorSpace = THREE.SRGBColorSpace;
  const headerPlane = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(2.14, 0.16)),
    trackDisposable(new THREE.MeshBasicMaterial({ map: headerTex })),
  );
  headerPlane.position.set(0, 0.54, 0.02);
  displayGroup.add(headerPlane);

  // Up to 10 offer slots arranged in a clean 2x5 horizontal-row grid
  const MAX_OFFER_SLOTS = 10;
  const offerSlots: OfferCardSlot[] = [];
  for (let i = 0; i < MAX_OFFER_SLOTS; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = col === 0 ? -0.545 : 0.545;
    const y = 0.34 - row * 0.185;
    const action = `offer:${i}` as WorldInteractAction;
    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 84;
    const ctx = canvas.getContext('2d')!;
    const texture = trackDisposable(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;

    const faceMat = trackDisposable(new THREE.MeshBasicMaterial({ map: texture }));
    const hitMesh = new THREE.Mesh(
      trackDisposable(new THREE.PlaneGeometry(1.04, 0.162)),
      faceMat,
    );
    hitMesh.position.set(x, y, 0.02);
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
      baseX: x,
      baseY: y,
      errorTimer: 0,
    });
  }

  // --- Starting Train Station (Dual Platforms, Station Building, Safe Zone Sign, 1–2 Market Stalls) ---
  const stationGroup = new THREE.Group();
  stationGroup.visible = false;
  scene.add(stationGroup);

  const concreteMat = makeLambert(0x5b6069);
  const concreteDarkMat = makeLambert(0x3a3f48);
  const safetyYellowMat = makeLambert(0xd4a028);
  const brickMat = makeLambert(0x5e3a32);
  const roofSlateMat = makeLambert(0x28303d);
  const stallWoodMat = makeLambert(0x6b472b);
  const stallAwningMat = makeLambert(0x9a3412);
  const stallStripMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xfde68a }),
  );
  const stationWinMat = trackDisposable(
    new THREE.MeshBasicMaterial({ color: 0xffcf7a }),
  );

  // Dual raised platforms flanking the cart (step-level with cart deck at y=0.85, spanning z = -7..+15)
  const platGeo = trackDisposable(new THREE.BoxGeometry(2.8, 0.85, 22));
  const platEdgeGeo = trackDisposable(new THREE.BoxGeometry(0.18, 0.04, 22));
  const lampPostGeo = trackDisposable(new THREE.BoxGeometry(0.1, 3.0, 0.1));
  const lampHeadGeo = trackDisposable(new THREE.BoxGeometry(0.28, 0.16, 0.28));
  for (const s of [-1, 1] as const) {
    const plat = new THREE.Mesh(platGeo, concreteMat);
    plat.position.set(s * 3.08, 0.425, 4.0);
    stationGroup.add(plat);

    const safetyEdge = new THREE.Mesh(platEdgeGeo, safetyYellowMat);
    safetyEdge.position.set(s * 1.77, 0.85, 4.0);
    stationGroup.add(safetyEdge);

    // Subtle platform lamp posts along the back edge
    for (const lz of [-5.2, 1.5, 8.2, 13.4]) {
      const post = new THREE.Mesh(lampPostGeo, concreteDarkMat);
      post.position.set(s * 4.25, 2.35, lz);
      stationGroup.add(post);
      const bulb = new THREE.Mesh(lampHeadGeo, stallStripMat);
      bulb.position.set(s * 4.25, 3.88, lz);
      stationGroup.add(bulb);
    }
  }

  // Small flat-shaded train station building on the left (-X) platform
  const bldgGroup = new THREE.Group();
  bldgGroup.position.set(-5.7, 0.85, 3.8);
  stationGroup.add(bldgGroup);

  const bldgMain = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.8, 2.8, 8.4)),
    brickMat,
  );
  bldgMain.position.set(0, 1.4, 0);
  bldgGroup.add(bldgMain);

  const bldgBase = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.96, 0.36, 8.6)),
    concreteDarkMat,
  );
  bldgBase.position.set(0, 0.18, 0);
  bldgGroup.add(bldgBase);

  const bldgRoof = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(3.8, 0.24, 9.2)),
    roofSlateMat,
  );
  bldgRoof.position.set(0.35, 2.92, 0);
  bldgGroup.add(bldgRoof);

  const bldgGable = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(2.1, 0.56, 8.5)),
    roofSlateMat,
  );
  bldgGable.position.set(0, 3.25, 0);
  bldgGroup.add(bldgGable);

  // Canopy overhang & support posts onto the left platform
  const canopyPostGeo = trackDisposable(new THREE.BoxGeometry(0.14, 2.65, 0.14));
  for (const pz of [-3.6, 0, 3.6]) {
    const post = new THREE.Mesh(canopyPostGeo, concreteDarkMat);
    post.position.set(2.02, 1.32, pz);
    bldgGroup.add(post);
  }

  // Warm ticket windows & station door facing the track (+X)
  for (const wz of [-2.5, 2.5]) {
    const win = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.08, 1.0, 1.3)),
      stationWinMat,
    );
    win.position.set(1.42, 1.65, wz);
    bldgGroup.add(win);
  }
  const bldgDoor = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.09, 1.9, 1.15)),
    stallWoodMat,
  );
  bldgDoor.position.set(1.42, 0.95, 0);
  bldgGroup.add(bldgDoor);

  // Overhead gantry sign right down the track (-Z): "CITY SAFE ZONE · 3.1 KM →"
  const signGantry = new THREE.Group();
  signGantry.position.set(0, 0, -5.6);
  stationGroup.add(signGantry);
  for (const sx of [-2.3, 2.3]) {
    const p = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.18, 4.4, 0.18)),
      concreteDarkMat,
    );
    p.position.set(sx, 2.2, 0);
    signGantry.add(p);
  }
  const safeCanvas = document.createElement('canvas');
  safeCanvas.width = 768;
  safeCanvas.height = 176;
  const safeCtx = safeCanvas.getContext('2d')!;
  safeCtx.fillStyle = '#0f2438';
  safeCtx.fillRect(0, 0, 768, 176);
  safeCtx.strokeStyle = '#fbbf24';
  safeCtx.lineWidth = 10;
  safeCtx.strokeRect(5, 5, 758, 166);
  safeCtx.fillStyle = '#f8fafc';
  safeCtx.font = 'bold 46px sans-serif';
  safeCtx.textAlign = 'center';
  safeCtx.fillText(
    `CITY SAFE ZONE · ${CITY_SAFE_ZONE_KM.toFixed(1)} KM  ↑`,
    384,
    78,
  );
  safeCtx.fillStyle = '#fbbf24';
  safeCtx.font = 'bold 26px monospace';
  safeCtx.fillText('LINE 4 · EVACUATION EXPRESS · LAST TRAIN', 384, 130);
  const safeTex = trackDisposable(new THREE.CanvasTexture(safeCanvas));
  safeTex.colorSpace = THREE.SRGBColorSpace;
  const safeBoardBack = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(4.9, 1.12, 0.14)),
    concreteDarkMat,
  );
  safeBoardBack.position.set(0, 4.1, 0);
  signGantry.add(safeBoardBack);
  const safeBoardFace = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(4.76, 1.0)),
    trackDisposable(new THREE.MeshBasicMaterial({ map: safeTex })),
  );
  safeBoardFace.position.set(0, 4.1, 0.08);
  signGantry.add(safeBoardFace);

  // Reusable milestone gantry sign for Stop 10 (2.1 KM) and Stop 20 (1.1 KM)
  const milestoneGantry = new THREE.Group();
  milestoneGantry.position.set(0, 0, -5.6);
  milestoneGantry.visible = false;
  scene.add(milestoneGantry);
  for (const sx of [-2.3, 2.3]) {
    const mp = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(0.18, 4.4, 0.18)),
      concreteDarkMat,
    );
    mp.position.set(sx, 2.2, 0);
    milestoneGantry.add(mp);
  }
  const milestoneCanvas = document.createElement('canvas');
  milestoneCanvas.width = 768;
  milestoneCanvas.height = 176;
  const milestoneCtx = milestoneCanvas.getContext('2d')!;
  const milestoneTex = trackDisposable(new THREE.CanvasTexture(milestoneCanvas));
  milestoneTex.colorSpace = THREE.SRGBColorSpace;
  const milestoneBack = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(4.9, 1.16, 0.14)),
    concreteDarkMat,
  );
  milestoneBack.position.set(0, 4.1, 0);
  milestoneGantry.add(milestoneBack);
  const milestoneFace = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(4.76, 1.04)),
    trackDisposable(new THREE.MeshBasicMaterial({ map: milestoneTex, fog: false })),
  );
  milestoneFace.position.set(0, 4.1, 0.08);
  milestoneGantry.add(milestoneFace);
  let lastMilestoneWaveShown = 0;

  const drawMilestoneSign = (waveNum: number) => {
    const remainingKm = Math.max(
      0,
      CITY_SAFE_ZONE_KM - waveNum * DISPLAY_KM_PER_WAVE,
    );
    milestoneCtx.fillStyle = '#0f2438';
    milestoneCtx.fillRect(0, 0, 768, 176);
    milestoneCtx.strokeStyle = '#ef4444';
    milestoneCtx.lineWidth = 10;
    milestoneCtx.strokeRect(5, 5, 758, 166);
    milestoneCtx.fillStyle = '#f8fafc';
    milestoneCtx.font = 'bold 44px sans-serif';
    milestoneCtx.textAlign = 'center';
    milestoneCtx.fillText(
      `CITY SAFE ZONE · ${remainingKm.toFixed(1)} KM  ↑`,
      384,
      74,
    );
    milestoneCtx.fillStyle = '#facc15';
    milestoneCtx.font = 'bold 26px monospace';
    milestoneCtx.fillText(
      'WARNING: STRONGER ZOMBIES AHEAD (+5 BASE HP)',
      384,
      128,
    );
    milestoneTex.needsUpdate = true;
  };

  // Market Stalls (stall 0 on right +X always visible; stall 1 on left -X visible for 3–4 players)
  interface StationCardSlot {
    stallIdx: number;
    itemIdx: number;
    hitMesh: THREE.Mesh;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    texture: THREE.CanvasTexture;
    baseX: number;
    errorTimer: number;
  }
  interface StationStallRef {
    group: THREE.Group;
    headerCanvas: HTMLCanvasElement;
    headerCtx: CanvasRenderingContext2D;
    headerTex: THREE.CanvasTexture;
    cards: StationCardSlot[];
  }

  const stationStalls: StationStallRef[] = [];
  const stationInteractables: THREE.Object3D[] = [leverHitbox];

  for (let stallIdx = 0; stallIdx < 2; stallIdx++) {
    const s = stallIdx === 0 ? 1 : -1;
    const stallGroup = new THREE.Group();
    stallGroup.position.set(s * 2.7, 0.85, -0.1);
    stallGroup.rotation.y = s * (-Math.PI / 2); // face inward toward the cart deck
    stationGroup.add(stallGroup);

    // Timber counter + side posts + pitched striped awning + warm light strip
    const counter = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(2.55, 0.64, 0.68)),
      stallWoodMat,
    );
    counter.position.set(0, 0.32, 0);
    stallGroup.add(counter);

    const counterTop = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(2.68, 0.07, 0.78)),
      deckMat,
    );
    counterTop.position.set(0, 0.67, 0);
    stallGroup.add(counterTop);

    const postGeo = trackDisposable(new THREE.BoxGeometry(0.1, 2.05, 0.1));
    for (const px of [-1.22, 1.22]) {
      const p = new THREE.Mesh(postGeo, stallWoodMat);
      p.position.set(px, 1.02, -0.22);
      stallGroup.add(p);
    }

    const backWall = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(2.52, 1.9, 0.08)),
      concreteDarkMat,
    );
    backWall.position.set(0, 1.0, -0.28);
    stallGroup.add(backWall);

    const awning = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(2.78, 0.12, 1.05)),
      stallAwningMat,
    );
    awning.position.set(0, 2.08, 0.1);
    awning.rotation.x = 0.24;
    stallGroup.add(awning);

    const bulbBar = new THREE.Mesh(
      trackDisposable(new THREE.BoxGeometry(2.15, 0.055, 0.08)),
      stallStripMat,
    );
    bulbBar.position.set(0, 1.96, 0.08);
    stallGroup.add(bulbBar);

    const hCanvas = document.createElement('canvas');
    hCanvas.width = 768;
    hCanvas.height = 68;
    const hCtx = hCanvas.getContext('2d')!;
    const hTex = trackDisposable(new THREE.CanvasTexture(hCanvas));
    hTex.colorSpace = THREE.SRGBColorSpace;
    const hPlane = new THREE.Mesh(
      trackDisposable(new THREE.PlaneGeometry(2.26, 0.19)),
      trackDisposable(new THREE.MeshBasicMaterial({ map: hTex })),
    );
    hPlane.position.set(0, 1.72, -0.2);
    stallGroup.add(hPlane);

    const cards: StationCardSlot[] = [];
    for (let itemIdx = 0; itemIdx < STATION_STALL_ITEMS.length; itemIdx++) {
      const col = itemIdx % 2;
      const row = Math.floor(itemIdx / 2);
      const x = col === 0 ? -0.575 : 0.575;
      const y = 1.46 - row * 0.25;
      const canvas = document.createElement('canvas');
      canvas.width = 520;
      canvas.height = 96;
      const ctx = canvas.getContext('2d')!;
      const texture = trackDisposable(new THREE.CanvasTexture(canvas));
      texture.colorSpace = THREE.SRGBColorSpace;
      const hitMesh = new THREE.Mesh(
        trackDisposable(new THREE.PlaneGeometry(1.1, 0.21)),
        trackDisposable(new THREE.MeshBasicMaterial({ map: texture })),
      );
      hitMesh.position.set(x, y, -0.18);
      hitMesh.userData.interactAction =
        `station:${stallIdx}:${itemIdx}` as WorldInteractAction;
      stallGroup.add(hitMesh);
      stationInteractables.push(hitMesh);
      cards.push({
        stallIdx,
        itemIdx,
        hitMesh,
        canvas,
        ctx,
        texture,
        baseX: x,
        errorTimer: 0,
      });
    }

    stationStalls.push({
      group: stallGroup,
      headerCanvas: hCanvas,
      headerCtx: hCtx,
      headerTex: hTex,
      cards,
    });
  }

  let lastStationKey = '';
  let stationVisible = false;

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

  const drawOfferCategoryIcon = (
    ctx: CanvasRenderingContext2D,
    offer: ShopOffer,
    cx: number,
    cy: number,
    dim: boolean,
  ) => {
    ctx.save();
    ctx.strokeStyle = dim ? '#94a3b8' : '#f8fafc';
    ctx.fillStyle = dim ? '#94a3b8' : '#f8fafc';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (offer.kind === 'weapon') {
      if (WEAPONS[offer.weaponId].isMelee) {
        // Diagonal blade icon
        ctx.beginPath();
        ctx.moveTo(cx - 14, cy + 14);
        ctx.lineTo(cx + 15, cy - 15);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 12, cy + 4);
        ctx.lineTo(cx - 4, cy + 12);
        ctx.stroke();
      } else if (offer.weaponId === 'minigun') {
        // Rotary 6-barrel minigun silhouette icon
        ctx.fillRect(cx - 17, cy - 8, 17, 16);
        ctx.fillRect(cx - 12, cy - 13, 10, 4);
        ctx.fillRect(cx, cy - 6, 18, 3);
        ctx.fillRect(cx, cy - 1, 18, 3);
        ctx.fillRect(cx, cy + 4, 18, 3);
      } else {
        // Simple rifle silhouette icon
        ctx.fillRect(cx - 16, cy - 5, 24, 7);
        ctx.fillRect(cx + 6, cy - 3, 12, 3);
        ctx.fillRect(cx - 10, cy + 2, 5, 10);
        ctx.fillRect(cx - 19, cy - 4, 5, 9);
      }
    } else if (offer.kind === 'attachment') {
      // Optic reticle / mod icon
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 17, cy);
      ctx.lineTo(cx - 7, cy);
      ctx.moveTo(cx + 7, cy);
      ctx.lineTo(cx + 17, cy);
      ctx.moveTo(cx, cy - 17);
      ctx.lineTo(cx, cy - 7);
      ctx.moveTo(cx, cy + 7);
      ctx.lineTo(cx, cy + 17);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (offer.kind === 'magazine') {
      // Curved mag clip icon
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 15);
      ctx.lineTo(cx + 6, cy - 15);
      ctx.lineTo(cx + 10, cy + 14);
      ctx.lineTo(cx - 2, cy + 16);
      ctx.closePath();
      ctx.fill();
    } else if (offer.kind === 'ammoCrate') {
      // Three upright rounds icon
      for (const ox of [-10, 0, 10]) {
        ctx.fillRect(cx + ox - 3, cy - 4, 6, 17);
        ctx.beginPath();
        ctx.moveTo(cx + ox - 3, cy - 4);
        ctx.lineTo(cx + ox, cy - 14);
        ctx.lineTo(cx + ox + 3, cy - 4);
        ctx.closePath();
        ctx.fill();
      }
    } else if (offer.kind === 'throwableCrate') {
      // Cylindrical grenade/flare canister silhouette icon
      ctx.fillRect(cx - 8, cy - 7, 16, 20);
      ctx.fillRect(cx - 5, cy - 13, 10, 6);
      ctx.beginPath();
      ctx.arc(cx + 8, cy - 11, 3.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (offer.kind === 'deployable') {
      if (offer.deployableId === 'turret') {
        // Tripod turret + barrel silhouette icon
        ctx.fillRect(cx - 8, cy - 6, 16, 8);
        ctx.fillRect(cx + 6, cy - 4, 11, 3);
        ctx.beginPath();
        ctx.moveTo(cx, cy + 2);
        ctx.lineTo(cx, cy + 12);
        ctx.moveTo(cx - 10, cy + 14);
        ctx.lineTo(cx + 10, cy + 14);
        ctx.stroke();
      } else {
        // Shield / armor icon
        ctx.beginPath();
        ctx.moveTo(cx, cy - 15);
        ctx.lineTo(cx + 13, cy - 9);
        ctx.lineTo(cx + 11, cy + 5);
        ctx.lineTo(cx, cy + 16);
        ctx.lineTo(cx - 11, cy + 5);
        ctx.lineTo(cx - 13, cy - 9);
        ctx.closePath();
        ctx.stroke();
      }
    } else if (offer.kind === 'repair') {
      // Repair cross icon
      ctx.fillRect(cx - 4, cy - 14, 8, 28);
      ctx.fillRect(cx - 14, cy - 4, 28, 8);
    } else {
      // Upgrade double upward chevron icon
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy + 1);
      ctx.lineTo(cx, cy - 11);
      ctx.lineTo(cx + 11, cy + 1);
      ctx.moveTo(cx - 11, cy + 12);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + 11, cy + 12);
      ctx.stroke();
    }
    ctx.restore();
  };

  const getOfferCategoryColor = (offer: ShopOffer): string => {
    if (offer.kind === 'weapon') {
      return WEAPONS[offer.weaponId].isMelee ? '#b45309' : '#9a3412';
    }
    if (offer.kind === 'attachment') return '#1d4ed8';
    if (offer.kind === 'magazine') return '#047857';
    if (offer.kind === 'ammoCrate') {
      if (offer.ammoType === 'shock') return '#a16207';
      if (offer.ammoType === 'freeze') return '#0369a1';
      if (offer.ammoType === 'explosive') return '#b91c1c';
      if (offer.ammoType === 'toxic') return '#6b21a8';
      if (offer.ammoType === 'ap') return '#475569';
      return '#4d5b3c';
    }
    if (offer.kind === 'throwableCrate') {
      if (offer.throwableType === 'frag') return '#b91c1c';
      if (offer.throwableType === 'shock') return '#a16207';
      if (offer.throwableType === 'freeze') return '#0369a1';
      if (offer.throwableType === 'toxic') return '#6b21a8';
      return '#475569';
    }
    if (offer.kind === 'deployable') return '#6d28d9';
    if (offer.kind === 'repair') return '#a16207';
    return '#0e7490';
  };

  const getOfferDisplayName = (offer: ShopOffer): string =>
    offer.kind === 'repair'
      ? 'Repair Cart'
      : offer.kind === 'upgrade'
        ? UPGRADES[offer.upgradeId].label
        : offer.kind === 'attachment'
          ? ATTACHMENTS[offer.attachmentId].label
          : offer.kind === 'weapon'
            ? WEAPONS[offer.weaponId].name
            : offer.kind === 'ammoCrate'
              ? AMMO_TYPES[offer.ammoType].label
              : offer.kind === 'throwableCrate'
                ? THROWABLES[offer.throwableType].label
                : offer.kind === 'deployable'
                  ? DEPLOYABLES[offer.deployableId].label
                  : MAG_TIERS[offer.capacity].label;

  const drawOfferCard = (
    slot: OfferCardSlot,
    offer: ShopOffer | undefined,
    state: GameState,
    freeHandAvailable: boolean,
  ) => {
    if (!offer) {
      slot.hitMesh.visible = false;
      return;
    }
    slot.hitMesh.visible = true;

    const { ctx, canvas } = slot;
    const isHovered = hoveredObject === slot.hitMesh;
    const isSold = Boolean(state.soldOffers[slot.index]);
    const isErrorFlash = slot.errorTimer > 0;
    const title = getOfferDisplayName(offer);

    if (isSold) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = isErrorFlash ? '#ef4444' : '#1e293b';
      ctx.lineWidth = isErrorFlash ? 7 : 3;
      ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SOLD', canvas.width / 2, canvas.height / 2);
      slot.texture.needsUpdate = true;
      return;
    }

    const cost = getOfferCost(state, offer);
    let needsFreeHand = false;
    let alreadyOwnedOrFull = false;

    if (offer.kind === 'repair') {
      alreadyOwnedOrFull = getRepairCost(state) <= 0;
    } else if (offer.kind === 'upgrade') {
      alreadyOwnedOrFull =
        state.upgrades[offer.upgradeId] >= UPGRADES[offer.upgradeId].maxLevel;
    } else if (offer.kind === 'attachment') {
      alreadyOwnedOrFull = !state.guns.some((g) =>
        gunNeedsAttachment(g, offer.attachmentId),
      );
    } else if (offer.kind === 'ammoCrate') {
      alreadyOwnedOrFull =
        offer.ammoType !== 'standard' &&
        findShelfSlotForAmmo(state, offer.ammoType) === -1 &&
        isSharedShelfFull(state);
    } else if (offer.kind === 'throwableCrate') {
      alreadyOwnedOrFull =
        findShelfSlotForThrowable(state, offer.throwableType) === -1 &&
        isSharedShelfFull(state);
    } else {
      needsFreeHand = !freeHandAvailable;
    }

    const canAfford = state.cash >= cost;
    const blockedByHand = needsFreeHand && !alreadyOwnedOrFull;
    const purchasable = !alreadyOwnedOrFull && !blockedByHand && canAfford;

    // Clean card background & hover/state border
    ctx.fillStyle =
      blockedByHand || alreadyOwnedOrFull
        ? isHovered
          ? '#1e2430'
          : '#141923'
        : purchasable
          ? isHovered
            ? '#1e3a5f'
            : '#112035'
          : isHovered
            ? '#231922'
            : '#141722';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = isErrorFlash
      ? '#ef4444'
      : blockedByHand || alreadyOwnedOrFull
        ? isHovered
          ? '#94a3b8'
          : '#334155'
        : purchasable
          ? isHovered
            ? '#fbbf24'
            : '#38bdf8'
          : isHovered
            ? '#f87171'
            : '#475569';
    ctx.lineWidth = isErrorFlash || isHovered ? 7 : 4;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

    // Left category color swatch + crisp vector symbol
    ctx.fillStyle =
      blockedByHand || alreadyOwnedOrFull
        ? '#263040'
        : getOfferCategoryColor(offer);
    ctx.fillRect(4, 4, 72, canvas.height - 8);
    drawOfferCategoryIcon(
      ctx,
      offer,
      40,
      canvas.height / 2,
      blockedByHand || alreadyOwnedOrFull,
    );

    // Item name only (auto-scaled so long names always fit crisply on one line)
    const maxTextWidth = canvas.width - 196;
    let fontSize = 28;
    ctx.font = `bold ${fontSize}px sans-serif`;
    while (fontSize > 18 && ctx.measureText(title).width > maxTextWidth) {
      fontSize -= 1;
      ctx.font = `bold ${fontSize}px sans-serif`;
    }
    ctx.fillStyle =
      blockedByHand || alreadyOwnedOrFull ? '#94a3b8' : '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 92, canvas.height / 2 + 1);

    // Price on right
    ctx.fillStyle = alreadyOwnedOrFull
      ? '#64748b'
      : blockedByHand
        ? '#94a3b8'
        : canAfford
          ? '#fbbf24'
          : '#ef4444';
    ctx.font = 'bold 29px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      alreadyOwnedOrFull ? 'DONE' : `$${cost}`,
      canvas.width - 18,
      canvas.height / 2 + 1,
    );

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
    headerCtx.font = 'bold 34px sans-serif';
    headerCtx.textAlign = 'left';
    headerCtx.textBaseline = 'middle';
    headerCtx.fillText(`TRADER · WAVE ${state.wave}`, 22, headerCanvas.height / 2 + 1);
    headerCtx.fillStyle = '#34d399';
    headerCtx.font = 'bold 36px monospace';
    headerCtx.textAlign = 'right';
    headerCtx.fillText(`$${state.cash}`, headerCanvas.width - 22, headerCanvas.height / 2 + 1);
    headerTex.needsUpdate = true;

    const freeHand = hasAnyFreeHand(state);
    const activeRows = Math.max(1, Math.ceil(state.shopOffers.length / 2));
    const rowStep = activeRows <= 3 ? 0.215 : activeRows === 4 ? 0.2 : 0.185;
    const gridCenterY = -0.02;
    const topY = gridCenterY + ((activeRows - 1) * rowStep) * 0.5;
    for (let i = 0; i < offerSlots.length; i++) {
      const slot = offerSlots[i];
      const row = Math.floor(i / 2);
      slot.baseY = topY - row * rowStep;
      slot.hitMesh.position.y = slot.baseY;
      drawOfferCard(slot, state.shopOffers[i], state, freeHand);
    }

    drawCrushSign(state);
  };

  const drawStationStalls = (state: GameState) => {
    const showSecondStall = state.playerCount >= 3;
    const freeHand = hasAnyFreeHand(state);
    for (let si = 0; si < stationStalls.length; si++) {
      const stall = stationStalls[si];
      stall.group.visible = si === 0 || showSecondStall;
      if (!stall.group.visible) continue;

      const { headerCtx: hc, headerCanvas: hcv, headerTex: ht } = stall;
      hc.fillStyle = '#0f172a';
      hc.fillRect(0, 0, hcv.width, hcv.height);
      hc.fillStyle = '#fbbf24';
      hc.font = 'bold 32px sans-serif';
      hc.textAlign = 'left';
      hc.textBaseline = 'middle';
      hc.fillText('STATION MARKET', 20, hcv.height / 2 + 1);
      hc.fillStyle = '#34d399';
      hc.font = 'bold 34px monospace';
      hc.textAlign = 'right';
      hc.fillText(`$${state.cash}`, hcv.width - 20, hcv.height / 2 + 1);
      ht.needsUpdate = true;

      for (const card of stall.cards) {
        const item = STATION_STALL_ITEMS[card.itemIdx];
        const sold = Boolean(state.stationStalls[si]?.[card.itemIdx]);
        const isHovered = hoveredObject === card.hitMesh;
        const isErr = card.errorTimer > 0;
        const { ctx, canvas } = card;
        if (sold) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.strokeStyle = isErr ? '#ef4444' : '#1e293b';
          ctx.lineWidth = isErr ? 7 : 3;
          ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
          ctx.fillStyle = '#475569';
          ctx.font = 'bold 28px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('SOLD', canvas.width / 2, canvas.height / 2);
          card.texture.needsUpdate = true;
          continue;
        }
        const cost =
          item.kind === 'weapon'
            ? WEAPONS[item.weaponId].price
            : MAG_TIERS[item.capacity].price;
        const title =
          item.kind === 'weapon'
            ? WEAPONS[item.weaponId].name
            : MAG_TIERS[item.capacity].label;
        const offerShape: ShopOffer =
          item.kind === 'weapon'
            ? { kind: 'weapon', weaponId: item.weaponId }
            : { kind: 'magazine', capacity: item.capacity };
        const blockedByHand = !freeHand;
        const canAfford = state.cash >= cost;
        const purchasable = !blockedByHand && canAfford;

        ctx.fillStyle = blockedByHand
          ? '#141923'
          : purchasable
            ? isHovered
              ? '#1e3a5f'
              : '#112035'
            : isHovered
              ? '#231922'
              : '#141722';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = isErr
          ? '#ef4444'
          : blockedByHand
            ? isHovered
              ? '#94a3b8'
              : '#334155'
            : purchasable
              ? isHovered
                ? '#fbbf24'
                : '#38bdf8'
              : isHovered
                ? '#f87171'
                : '#475569';
        ctx.lineWidth = isErr || isHovered ? 7 : 4;
        ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

        ctx.fillStyle = blockedByHand
          ? '#263040'
          : getOfferCategoryColor(offerShape);
        ctx.fillRect(4, 4, 78, canvas.height - 8);
        drawOfferCategoryIcon(
          ctx,
          offerShape,
          43,
          canvas.height / 2,
          blockedByHand,
        );

        const maxTextWidth = canvas.width - 206;
        let fontSize = 29;
        ctx.font = `bold ${fontSize}px sans-serif`;
        while (fontSize > 18 && ctx.measureText(title).width > maxTextWidth) {
          fontSize -= 1;
          ctx.font = `bold ${fontSize}px sans-serif`;
        }
        ctx.fillStyle = blockedByHand ? '#94a3b8' : '#f8fafc';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, 96, canvas.height / 2 + 1);

        ctx.fillStyle = blockedByHand
          ? '#94a3b8'
          : canAfford
            ? '#fbbf24'
            : '#ef4444';
        ctx.font = 'bold 31px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`$${cost}`, canvas.width - 20, canvas.height / 2 + 1);
        card.texture.needsUpdate = true;
      }
    }
  };

  const getInteractPrompt = (
    obj: THREE.Object3D | null,
    state: GameState,
  ): string | null => {
    if (!obj) return null;
    const action = obj.userData?.interactAction as WorldInteractAction | undefined;
    if (!action) return null;

    if (action.startsWith('turret:')) {
      const pid = action.slice(7) as PedestalId;
      const ped = state.pedestals[pid];
      if (!ped?.hasTurret) return null;
      if (ped.turretGunId !== null) {
        const g = state.guns.find((item) => item.id === ped.turretGunId);
        const name = g ? WEAPONS[g.weaponId].name : 'Weapon';
        const mag =
          g && g.loadedMagId !== null
            ? state.magazines.find((m) => m.id === g.loadedMagId)
            : undefined;
        if (!mag) {
          return `${name} Turret (No Mag) · [E / Click] Load Mag · [F] Remove`;
        }
        return `${name} Turret (${mag.ammo}/${mag.maxAmmo}) · [E / Click] Reload · [F] Remove`;
      }
      const primary = getPrimaryGun(state);
      if (!primary) return 'Turret Base · Equip a gun to mount';
      if (!canMountWeaponOnTurret(primary.weaponId)) {
        return `Cannot mount ${WEAPONS[primary.weaponId].name} on turret`;
      }
      return `Mount ${WEAPONS[primary.weaponId].name} on Turret [E / Click]`;
    }

    if (state.phase !== 'shop' && state.phase !== 'station') return null;

    if (action === 'nextWave') {
      if (state.phase === 'station') {
        if (state.guns.length === 0) {
          return state.unarmedWarningTimer > 0
            ? 'WARNING: Unarmed! Pull again to depart anyway [E / Click]'
            : 'Depart to Wave 1 (No weapon!) [Trigger / E / Click]';
        }
        return 'Depart Station · Start Wave 1 [Trigger / E / Click]';
      }
      return `Start Wave ${state.wave + 1} [Trigger / E / Click]`;
    }
    if (action.startsWith('station:')) {
      const parts = action.split(':');
      const si = Number(parts[1]);
      const ii = Number(parts[2]);
      if (state.stationStalls[si]?.[ii]) return 'Already sold';
      const item = STATION_STALL_ITEMS[ii];
      if (!item) return null;
      if (!hasAnyFreeHand(state)) return 'You need an empty hand for this';
      const cost =
        item.kind === 'weapon'
          ? WEAPONS[item.weaponId].price
          : MAG_TIERS[item.capacity].price;
      const name =
        item.kind === 'weapon'
          ? WEAPONS[item.weaponId].name
          : MAG_TIERS[item.capacity].label;
      return state.cash >= cost
        ? `Buy ${name} · $${cost} [Trigger / E / Click]`
        : `${name} · Need $${cost}`;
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
          findShelfSlotForAmmo(state, offer.ammoType) === -1 &&
          isSharedShelfFull(state);
        if (slotFull) return 'Rear shelf is full (4/4 shared ammo/grenade slots)';
        return state.cash >= cost
          ? `Buy ${cfg.label} (+${cfg.crateRounds} rds) · $${cost}`
          : `${cfg.label} · Need $${cost}`;
      }
      if (offer.kind === 'throwableCrate') {
        const cfg = THROWABLES[offer.throwableType];
        const slotFull =
          findShelfSlotForThrowable(state, offer.throwableType) === -1 &&
          isSharedShelfFull(state);
        if (slotFull) return 'Rear shelf is full (4/4 shared ammo/grenade slots)';
        return state.cash >= cost
          ? `Buy ${cfg.label} (+${cfg.crateCount}) · $${cost}`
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
    throwableAnchors,
    scrapAnchor,
    leverAnchor,
    rackAnchors,
    pedestalAnchors,
    pedestalTurretGunMounts,
    getTurretInteractables() {
      return turretInteractables;
    },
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
    setThrowableBoxHighlight(highlighted: boolean, type: ThrowableId) {
      const r = throwableRings[type];
      if (!r) return;
      r.mesh.visible = highlighted;
      if (highlighted) {
        r.mat.color.setHex(THROWABLES[type].color);
        r.mat.opacity = 0.92;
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
    resetStation(state: GameState) {
      stationGroup.position.set(0, 0, 0);
      stationGroup.visible = true;
      stationVisible = true;
      milestoneGantry.visible = false;
      lastMilestoneWaveShown = 0;
      currentNightT = 0;
      lastStationKey = '';
      drawStationStalls(state);
    },
    refreshStationStalls(state: GameState) {
      lastStationKey = '';
      drawStationStalls(state);
    },
    triggerStationError(stallIdx: number, itemIdx: number) {
      const card = stationStalls[stallIdx]?.cards[itemIdx];
      if (!card) return;
      card.errorTimer = 0.38;
      lastStationKey = '';
    },
    getStationInteractables() {
      return stationInteractables;
    },
    isStationInteractive() {
      return stationVisible && stationGroup.position.z < 12;
    },
    setHoveredInteractable(obj: THREE.Object3D | null) {
      if (hoveredObject !== obj) {
        hoveredObject = obj;
        lastShopKey = '';
        lastStationKey = '';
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
    fogColor,
    hemiLightColor,
    hemiGroundColor,
    moonLightColor,
    moonLightPosition,
    getLightIntensities() {
      return { hemi: currentHemiIntensity, moon: currentMoonIntensity };
    },
    update(dt: number, state: GameState, onTruckOpened?: () => void) {
      // Smoothly transition Wave 1 sunset -> Wave 5 pitch-black night WHILE driving (fast-forward travel feel)
      let effectiveWave = state.wave;
      if (state.phase === 'driving' && !state.stationDeparting) {
        const driveDur = state.overdriveActiveDrive
          ? CART_CONFIG.overdriveDuration
          : CART_CONFIG.driveDuration;
        const driveT = THREE.MathUtils.clamp(state.driveTimer / driveDur, 0, 1);
        effectiveWave = state.wave + driveT;
      } else if (state.phase === 'station' || state.stationDeparting) {
        effectiveWave = 1;
      }
      const targetNightT = THREE.MathUtils.clamp((effectiveWave - 1) / 4, 0, 1);
      const nightDamp = state.phase === 'driving' ? 8.5 : 3.2;
      currentNightT = THREE.MathUtils.damp(currentNightT, targetNightT, nightDamp, dt);

      fogColor.copy(_colFogSun).lerp(_colFogNight, currentNightT);
      skyUniforms.uFogColor.value.copy(fogColor);
      skyUniforms.uTopColor.value.copy(_colZenithSun).lerp(_colZenithNight, currentNightT);
      skyUniforms.uMidColor.value.copy(_colMidSun).lerp(_colMidNight, currentNightT);
      skyUniforms.uHorizonColor.value
        .copy(_colHorizSun)
        .lerp(_colHorizNight, currentNightT);
      skylineMat.color.copy(_colSkylineSun).lerp(_colSkylineNight, currentNightT);
      silMat.color.copy(_colSilSun).lerp(_colSilNight, currentNightT);
      hemiLightColor.copy(_colHemiSun).lerp(_colHemiNight, currentNightT);
      hemiGroundColor.copy(_colHemiGroundSun).lerp(_colHemiGroundNight, currentNightT);
      moonLightColor.copy(_colMoonSun).lerp(_colMoonNight, currentNightT);
      moonLightPosition.copy(_posMoonSun).lerp(_posMoonNight, currentNightT);
      currentHemiIntensity = THREE.MathUtils.lerp(1.5, 1.0, currentNightT);
      currentMoonIntensity = THREE.MathUtils.lerp(1.4, 0.85, currentNightT);

      // Warm dusk albedo lift on terrain & foliage fading back to exact dark night colors
      groundMat.color.copy(_colGroundSun).lerp(_colGroundNight, currentNightT);
      ballastMat.color.copy(_colBallastSun).lerp(_colBallastNight, currentNightT);
      tieMat.color.copy(_colTieSun).lerp(_colTieNight, currentNightT);
      trunkMat.color.copy(_colTrunkSun).lerp(_colTrunkNight, currentNightT);
      crownMat.color.copy(_colCrownSun).lerp(_colCrownNight, currentNightT);

      const sunY = THREE.MathUtils.lerp(17, -18, currentNightT);
      sunDisc.position.y = sunY;
      sunGlow.position.y = sunY;
      sunDisc.visible = sunY > -14;
      sunGlow.visible = sunY > -16;
      sunDiscMat.color.copy(_colSunHigh).lerp(_colSunLow, currentNightT);
      sunGlowMat.opacity = Math.max(0, 0.3 * (1 - currentNightT));
      skylineWinMat.opacity = THREE.MathUtils.lerp(0.28, 0.62, currentNightT);

      // Smoothly pull fog in from far dusk (~45-95m on Wave 1) to tight horror darkness (~8-10m on Wave 5+)
      const sunsetFogMult = THREE.MathUtils.lerp(
        0.12,
        1.0,
        Math.pow(currentNightT, 1.65),
      );
      const targetFogScale = getLanternFogScale(state.upgrades.lantern) * sunsetFogMult;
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

      // Sync Auto-Turret Base visuals strictly from host-authoritative gameState.pedestals
      for (const pid of ['front', 'left', 'right'] as const) {
        const pv = pedestalVisuals[pid];
        const pedState = state.pedestals[pid];
        pv.autoTurretGroup.visible = pedState.hasTurret;
        if (pedState.hasTurret) {
          pv.autoRadarPivot.rotation.y += dt * 3.1;
          pv.autoYawPivot.rotation.y = pedState.turretYaw;
          pv.autoPitchPivot.rotation.x = pedState.turretPitch;
        }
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

      // Update ammo & throwable crate shelf positions & counters when changed
      const shelfSig = state.shelfSlots
        .map((s) => (s ? `${s.kind[0]}:${s.id}` : ''))
        .join(',');
      const specialSig = `${state.standardAmmo}|${shelfSig}|${state.specialAmmo.shock}|${state.specialAmmo.freeze}|${state.specialAmmo.explosive}|${state.specialAmmo.toxic}|${state.specialAmmo.ap}|${state.throwableReserve.frag}|${state.throwableReserve.shock}|${state.throwableReserve.freeze}|${state.throwableReserve.toxic}|${state.throwableReserve.flare}`;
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
        // Ground-locked Z scrolling (+Z) is handled once per frame via state.driveDeltaZ
        if (closeT >= 1) {
          truckAnimState = 'behind';
        }
      } else if (truckAnimState === 'behind') {
        // Leave awning & counter open as the truck fades behind the departing cart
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

      // Refresh trader truck shop cards, station stalls & front cart dashboard when state changes
      const inShop = state.phase === 'shop';
      const inStation = state.phase === 'station';
      const warnUnarmedNow = inStation && state.unarmedWarningTimer > 0;
      const odReadyNow =
        state.phase === 'wave' && state.overdriveCooldownWaves === 0;
      readyStripMat.color.setHex(
        warnUnarmedNow
          ? 0xef4444
          : inShop || inStation
            ? 0x22c55e
            : odReadyNow
              ? 0xf97316
              : state.phase === 'driving'
                ? 0xf59e0b
                : 0x374151,
      );

      // Animate brief horizontal shake on station stall cards when invalid buy occurs
      let anyStationErr = false;
      for (const stall of stationStalls) {
        for (const card of stall.cards) {
          if (card.errorTimer > 0) {
            card.errorTimer = Math.max(0, card.errorTimer - dt);
            const fade = card.errorTimer / 0.38;
            card.hitMesh.position.x =
              card.baseX + Math.sin(card.errorTimer * 52) * 0.036 * fade;
            if (card.errorTimer > 0) anyStationErr = true;
            else lastStationKey = '';
          } else {
            card.hitMesh.position.x = card.baseX;
          }
        }
      }

      const remAlive = state.zombies.filter((z) => z.state !== 'dying').length;
      const defSig = `${state.cartArmor.left.tier}:${Math.ceil(state.cartArmor.left.hp)}:${Math.ceil(state.cartSpikes.left.hp)}|${state.cartArmor.front.tier}:${Math.ceil(state.cartArmor.front.hp)}:${Math.ceil(state.cartSpikes.front.hp)}|${state.cartArmor.right.tier}:${Math.ceil(state.cartArmor.right.hp)}:${Math.ceil(state.cartSpikes.right.hp)}`;
      const dashSig = `${state.phase}|${state.wave}|${remAlive}|${state.waveTotalZombies - state.waveSpawnedZombies}|${Math.ceil(state.cartHp)}/${state.maxCartHp}|${state.cash}|${state.overdriveCooldownWaves}|${state.cartHitFlashTimer > 0 ? 1 : 0}|${warnUnarmedNow ? 1 : 0}|${defSig}`;
      if (dashSig !== lastDashSig) {
        lastDashSig = dashSig;
        drawDashboard(state);
      }

      if (inStation) {
        const sKey = `${state.playerCount}|${state.cash}|${hasAnyFreeHand(state)}|${state.stationStalls.map((r) => r.join('')).join('|')}|${anyStationErr ? 'e' : 'o'}|${hoveredObject?.uuid ?? ''}`;
        if (sKey !== lastStationKey) {
          lastStationKey = sKey;
          drawStationStalls(state);
        }
      }

      const scrapMag = getMagAtLocation(state, 'scrap');
      const scrapGun = getGunAtLocation(state, 'scrap');
      const scrapSig = `${scrapMag?.id ?? 0}:${scrapMag?.ammo ?? 0}|${scrapGun?.id ?? 0}|${state.guns.length}|${hoveredObject === crushHitbox ? 1 : 0}`;
      if (scrapSig !== lastScrapSig) {
        lastScrapSig = scrapSig;
        drawCrushSign(state);
      }

      if (inShop) {
        if (
          (state.wave === 10 || state.wave === 20) &&
          lastMilestoneWaveShown !== state.wave
        ) {
          lastMilestoneWaveShown = state.wave;
          drawMilestoneSign(state.wave);
          milestoneGantry.position.set(0, 0, -5.6);
          milestoneGantry.visible = true;
        }
        const gunSig = state.guns
          .map(
            (g) =>
              `${g.weaponId}:${g.hasLaser ? 1 : 0}${g.hasReflex ? 1 : 0}${g.hasExtendedBarrel ? 1 : 0}${g.hasFlashlight ? 1 : 0}${g.hasBayonet ? 1 : 0}${g.hasQuickMag ? 1 : 0}`,
          )
          .join(',');
        const errSig = anyErrorFlash ? 'err' : 'ok';
        const shelfKey = state.shelfSlots
          .map((s) => (s ? `${s.kind[0]}:${s.id}` : ''))
          .join(',');
        const key = `${state.wave}|${state.cash}|${Math.ceil(state.cartHp)}/${state.maxCartHp}|${defSig}|${state.upgrades.playerHp}|${state.upgrades.lantern}|${state.standardAmmo}|${shelfKey}|${state.heldDeployables['hand-left'] ?? ''}:${state.heldDeployables['hand-right'] ?? ''}|${state.heldThrowables['hand-left'] ?? ''}:${state.heldThrowables['hand-right'] ?? ''}|${gunSig}|${hasAnyFreeHand(state)}|${scrapMag?.id ?? 0}|${scrapGun?.id ?? 0}|${JSON.stringify(state.shopOffers)}|${state.soldOffers.join('')}|${errSig}|${hoveredObject?.uuid ?? ''}`;
        if (key !== lastShopKey) {
          lastShopKey = key;
          drawShopBoard(state);
        }
      }

      // Lever animation: upright/back in shop & station, pushed forward while driving
      const targetLeverAngle =
        state.phase === 'driving'
          ? 0.52
          : state.phase === 'shop' || state.phase === 'station'
            ? -0.38
            : 0.05;
      currentLeverAngle = THREE.MathUtils.damp(
        currentLeverAngle,
        targetLeverAngle,
        10,
        dt,
      );
      leverPivot.rotation.x = currentLeverAngle;

      // Scroll track ties, poles, trees & departing station backward (+Z) by exact driveDeltaZ meters
      const speed = state.driveSpeed;
      const dz = state.driveDeltaZ;
      if (dz > 0.0001) {
        if (truckAnimState === 'closing' || truckAnimState === 'behind') {
          truckGroup.position.z += dz;
        }
        if (stationVisible) {
          stationGroup.position.z += dz;
          if (stationGroup.position.z > 52) {
            stationVisible = false;
            stationGroup.visible = false;
          }
        }
        if (milestoneGantry.visible) {
          milestoneGantry.position.z += dz;
          if (milestoneGantry.position.z > 52) {
            milestoneGantry.visible = false;
          }
        }
        const wrap = (entry: ScrollEntry) => {
          entry.z += dz;
          if (entry.z > HALF_SPAN) entry.z -= SCROLL_SPAN;
        };
        for (let i = 0; i < tieEntries.length; i++) wrap(tieEntries[i]);
        for (let i = 0; i < poleEntries.length; i++) wrap(poleEntries[i]);
        for (let i = 0; i < treeEntries.length; i++) wrap(treeEntries[i]);
        for (let i = 0; i < shrubEntries.length; i++) wrap(shrubEntries[i]);
        for (let i = 0; i < wreckEntries.length; i++) wrap(wreckEntries[i]);
        syncScrollInstances();

        const dRot = -dz / 0.24;
        for (let i = 0; i < wheelMeshes.length; i++) {
          wheelMeshes[i].rotation.x += dRot;
        }
      }
      if (state.odometerM !== lastMilepostOdo) {
        lastMilepostOdo = state.odometerM;
        syncMileposts(state.odometerM);
      }
      updateMotes(dt, dz, currentNightT);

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
    syncObstacles(state: GameState) {
      const list: GameState['obstacles'] = [];
      const addIfValid = (x: number, z: number, radius: number) => {
        if (Math.hypot(x, z) > 56) return;
        // Never block the rail cart footprint itself
        if (Math.abs(x) < 3.4 && Math.abs(z) < 3.8) return;
        list.push({ x, z, radius });
      };
      for (let i = 0; i < treeEntries.length; i++) {
        const e = treeEntries[i];
        addIfValid(e.x, e.z, 0.56 * e.scaleX);
      }
      for (let i = 0; i < shrubEntries.length; i++) {
        const e = shrubEntries[i];
        addIfValid(e.x, e.z, 0.62 * e.scaleX);
      }
      for (let i = 0; i < wreckEntries.length; i++) {
        const e = wreckEntries[i];
        const sinR = Math.sin(e.rotY);
        const cosR = Math.cos(e.rotY);
        // Two overlapping circles approximate the rectangular car wreck length cleanly
        addIfValid(e.x + sinR * 0.92, e.z + cosR * 0.92, 1.12);
        addIfValid(e.x - sinR * 0.92, e.z - cosR * 0.92, 1.12);
      }
      state.obstacles = list;
    },
    getTruckEngineLevel() {
      if (truckAnimState === 'approaching') return 0.78;
      if (truckAnimState === 'parkedClosed' || truckAnimState === 'opening' || truckAnimState === 'open') {
        return 0.36;
      }
      if (truckAnimState === 'closing') return 0.45;
      if (truckAnimState === 'behind') {
        const fade = Math.max(0, 1 - Math.max(0, truckGroup.position.z) / 28);
        return fade * 0.58;
      }
      return 0;
    },
    setThermalMode: (() => {
      const thGround = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x16191f, fog: false }));
      const thBallast = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x22262f, fog: false }));
      const thRail = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x454b57, fog: false }));
      const thTie = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x2c313b, fog: false }));
      const thPole = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x3b414c, fog: false }));
      const thTrunk = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x30353f, fog: false }));
      const thCrown = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x262b34, fog: false }));
      const thShrub = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x222730, fog: false }));
      const thWreck = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x363c46, fog: false }));
      const thWreckDark = trackDisposable(new THREE.MeshBasicMaterial({ color: 0x1f242c, fog: false }));
      let prevSkyVisible = true;
      let active = false;
      const swapMat = (mesh: THREE.Mesh, mat: THREE.Material) => {
        (mesh as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material = mat;
      };
      return (enabled: boolean) => {
        if (enabled === active) return;
        active = enabled;
        if (enabled) {
          prevSkyVisible = skyDome.visible;
          skyDome.visible = false;
          swapMat(ground, thGround);
          swapMat(ballast, thBallast);
          swapMat(leftRail, thRail);
          swapMat(rightRail, thRail);
          swapMat(tieInstanced, thTie);
          swapMat(poleInstanced, thPole);
          swapMat(crossbarInstanced, thPole);
          swapMat(trunkInstanced, thTrunk);
          swapMat(crownInstanced, thCrown);
          swapMat(shrubInstanced, thShrub);
          swapMat(wreckBodyInstanced, thWreck);
          swapMat(wreckCabinInstanced, thWreckDark);
          swapMat(wreckAxleInstanced, thWreckDark);
        } else {
          skyDome.visible = prevSkyVisible;
          swapMat(ground, groundMat);
          swapMat(ballast, ballastMat);
          swapMat(leftRail, railMat);
          swapMat(rightRail, railMat);
          swapMat(tieInstanced, tieMat);
          swapMat(poleInstanced, poleMat);
          swapMat(crossbarInstanced, poleMat);
          swapMat(trunkInstanced, trunkMat);
          swapMat(crownInstanced, crownMat);
          swapMat(shrubInstanced, shrubMat);
          swapMat(wreckBodyInstanced, wreckBodyMat);
          swapMat(wreckCabinInstanced, wreckCabinMat);
          swapMat(wreckAxleInstanced, wreckAxleMat);
        }
      };
    })(),
    dispose() {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
