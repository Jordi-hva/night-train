import * as THREE from 'three';
import {
  AMMO_TYPES,
  ATTACHMENTS,
  AmmoTypeId,
  CART_CONFIG,
  DEPLOYABLES,
  MACHINE_CONFIG,
  MAG_TIERS,
  THROWABLES,
  UPGRADES,
  WEAPONS,
  applyDirectionalFog,
} from './config';
import {
  GameState,
  ShopOffer,
  findSideShelfSlotForAmmo,
  findSideShelfSlotForThrowable,
  getOfferCost,
  getRepairCost,
  gunNeedsAttachment,
  hasAnyFreeHand,
  isSideShelfFull,
} from './state';

export type EndgameInteractAction =
  | `sz:left:${number}`
  | `sz:right:${number}`
  | `machine:ammo:${AmmoTypeId}`
  | 'machine:grenade';

export interface EndgameWorldController {
  interactables: THREE.Object3D[];
  refreshSafeZoneBoards: (state: GameState) => void;
  triggerSafeZoneError: (side: 'left' | 'right', idx: number) => void;
  triggerMachineFlash: (id: AmmoTypeId | 'grenade') => void;
  update: (
    dt: number,
    elapsed: number,
    state: GameState,
    hoveredObj: THREE.Object3D | null,
    dz: number,
  ) => void;
  getInteractPrompt: (obj: THREE.Object3D | null, state: GameState) => string | null;
  reset: () => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();

const MACHINE_ORDER: Array<{
  id: AmmoTypeId | 'grenade';
  short: string;
  color: string;
  hex: number;
  ratioText: string;
}> = [
  { id: 'standard', short: 'STD', color: '#84cc16', hex: 0x65a30d, ratioText: '$1:2' },
  { id: 'shock', short: 'SHK', color: '#facc15', hex: 0xca8a04, ratioText: '$1:1' },
  { id: 'freeze', short: 'FRZ', color: '#38bdf8', hex: 0x0284c7, ratioText: '$1:1' },
  { id: 'explosive', short: 'EXP', color: '#f87171', hex: 0xb91c1c, ratioText: '$1:1' },
  { id: 'toxic', short: 'TOX', color: '#c084fc', hex: 0x7e22ce, ratioText: '$1:1' },
  { id: 'ap', short: 'AP', color: '#cbd5e1', hex: 0x475569, ratioText: '$1:1' },
  { id: 'grenade', short: 'FRG', color: '#fb923c', hex: 0xc2410c, ratioText: '$20:1' },
];

function offerTitle(offer: ShopOffer): string {
  if (offer.kind === 'repair') return 'Repair Cart';
  if (offer.kind === 'revive') return 'Revive Teammate';
  if (offer.kind === 'upgrade') return UPGRADES[offer.upgradeId].label;
  if (offer.kind === 'attachment') return ATTACHMENTS[offer.attachmentId].label;
  if (offer.kind === 'weapon') return WEAPONS[offer.weaponId].name;
  if (offer.kind === 'magazine') return MAG_TIERS[offer.capacity].label;
  if (offer.kind === 'deployable') return DEPLOYABLES[offer.deployableId].label;
  if (offer.kind === 'ammoCrate') {
    const lbl = AMMO_TYPES[offer.ammoType].label;
    return offer.large ? `XL ${lbl}` : lbl;
  }
  if (offer.kind === 'throwableCrate') {
    const lbl = THROWABLES[offer.throwableType].label;
    return offer.large ? `XL ${lbl}` : lbl;
  }
  if (offer.kind === 'ammoMachine') {
    return `${AMMO_TYPES[offer.ammoType].shortLabel} Ammo Machine`;
  }
  return 'Frag Grenade Machine';
}

function offerSwatch(offer: ShopOffer): string {
  if (offer.kind === 'ammoMachine') {
    if (offer.ammoType === 'shock') return '#a16207';
    if (offer.ammoType === 'freeze') return '#0369a1';
    if (offer.ammoType === 'explosive') return '#b91c1c';
    if (offer.ammoType === 'toxic') return '#6b21a8';
    if (offer.ammoType === 'ap') return '#475569';
    return '#4d7c0f';
  }
  if (offer.kind === 'grenadeMachine') return '#c2410c';
  if (offer.kind === 'weapon') return '#9a3412';
  if (offer.kind === 'magazine') return '#047857';
  if (offer.kind === 'deployable') return '#6d28d9';
  if (offer.kind === 'repair') return '#a16207';
  if (offer.kind === 'revive') return '#be123c';
  if (offer.kind === 'ammoCrate') {
    if (offer.ammoType === 'shock') return '#a16207';
    if (offer.ammoType === 'freeze') return '#0369a1';
    if (offer.ammoType === 'explosive') return '#b91c1c';
    if (offer.ammoType === 'toxic') return '#6b21a8';
    if (offer.ammoType === 'ap') return '#475569';
    return '#4d5b3c';
  }
  if (offer.kind === 'throwableCrate') return '#b91c1c';
  return '#1d4ed8';
}

function makeWarningTexture(
  bg: string,
  border: string,
  line1: string,
  line2: string,
  textColor: string,
  accentColor: string,
  track: <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T) => T,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 176;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 768, 176);
  // Subtle diagonal hazard stripe border top/bottom
  ctx.fillStyle = border;
  ctx.fillRect(0, 0, 768, 16);
  ctx.fillRect(0, 160, 768, 16);
  ctx.fillStyle = bg;
  for (let x = -20; x < 790; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 22, 0);
    ctx.lineTo(x + 10, 16);
    ctx.lineTo(x - 12, 16);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, 160);
    ctx.lineTo(x + 22, 160);
    ctx.lineTo(x + 10, 176);
    ctx.lineTo(x - 12, 176);
    ctx.closePath();
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor;
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText(line1, 384, 68);
  ctx.fillStyle = accentColor;
  ctx.font = 'bold 28px monospace';
  ctx.fillText(line2, 384, 122);
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEndgameWorld(
  scene: THREE.Scene,
  cartGroup: THREE.Group,
): EndgameWorldController {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(
    item: T,
  ): T => {
    disposables.push(item);
    return item;
  };
  const mkLam = (color: number) => {
    const m = track(new THREE.MeshLambertMaterial({ color, flatShading: true }));
    applyDirectionalFog(m);
    return m;
  };
  const mkGlow = (color: number, bypassFog = false) =>
    track(new THREE.MeshBasicMaterial({ color, fog: !bypassFog }));

  const interactables: THREE.Object3D[] = [];

  // Shared villager low-poly helper
  const villagerBodyGeo = track(new THREE.BoxGeometry(0.38, 0.72, 0.24));
  const villagerHeadGeo = track(new THREE.BoxGeometry(0.26, 0.26, 0.26));
  const villagerLegGeo = track(new THREE.BoxGeometry(0.14, 0.56, 0.14));
  const villagerSkinMat = mkLam(0xf1c27d);
  const villagerPantsMat = mkLam(0x1e293b);
  const villagerCoatMats = [
    mkLam(0x2563eb),
    mkLam(0xd97706),
    mkLam(0x16a34a),
    mkLam(0x9333ea),
    mkLam(0xbe123c),
    mkLam(0x0d9488),
  ];

  interface VillagerActor {
    root: THREE.Group;
    leftLeg: THREE.Mesh;
    rightLeg: THREE.Mesh;
    t: number;
    speed: number;
    phase: number;
    fromX: number;
    fromZ: number;
    toX: number;
    toZ: number;
    y: number;
    pingPong: boolean;
  }

  const createVillager = (
    parent: THREE.Object3D,
    coatIdx: number,
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    y: number,
    speed: number,
    startT: number,
    pingPong: boolean,
  ): VillagerActor => {
    const root = new THREE.Group();
    const body = new THREE.Mesh(
      villagerBodyGeo,
      villagerCoatMats[coatIdx % villagerCoatMats.length],
    );
    body.position.y = 0.92;
    const head = new THREE.Mesh(villagerHeadGeo, villagerSkinMat);
    head.position.y = 1.44;
    const leftLeg = new THREE.Mesh(villagerLegGeo, villagerPantsMat);
    leftLeg.position.set(-0.1, 0.28, 0);
    const rightLeg = new THREE.Mesh(villagerLegGeo, villagerPantsMat);
    rightLeg.position.set(0.1, 0.28, 0);
    root.add(body, head, leftLeg, rightLeg);
    parent.add(root);
    return {
      root,
      leftLeg,
      rightLeg,
      t: startT,
      speed,
      phase: startT * 9.0,
      fromX,
      fromZ,
      toX,
      toZ,
      y,
      pingPong,
    };
  };

  const stepVillager = (v: VillagerActor, dt: number) => {
    if (v.pingPong) {
      v.t += v.speed * dt;
      if (v.t > 1) {
        v.t = 1;
        v.speed = -Math.abs(v.speed);
      } else if (v.t < 0) {
        v.t = 0;
        v.speed = Math.abs(v.speed);
      }
    } else {
      v.t = (v.t + Math.abs(v.speed) * dt) % 1;
    }
    v.phase += dt * 7.2;
    const x = THREE.MathUtils.lerp(v.fromX, v.toX, v.t);
    const z = THREE.MathUtils.lerp(v.fromZ, v.toZ, v.t);
    const dir = v.pingPong && v.speed < 0 ? -1 : 1;
    const dx = (v.toX - v.fromX) * dir;
    const dz = (v.toZ - v.fromZ) * dir;
    v.root.position.set(x, v.y + Math.abs(Math.sin(v.phase)) * 0.04, z);
    v.root.rotation.y = Math.atan2(dx, dz);
    const swing = Math.sin(v.phase) * 0.42;
    v.leftLeg.rotation.x = swing;
    v.rightLeg.rotation.x = -swing;
  };

  // --- 1. Starting Station Boarding Villagers (walking from station building into passenger cart) ---
  const boardingGroup = new THREE.Group();
  boardingGroup.visible = false;
  scene.add(boardingGroup);
  const boardingActors: VillagerActor[] = Array.from({ length: 5 }, (_, i) =>
    createVillager(
      boardingGroup,
      i,
      -4.35,
      3.5 + (i % 2) * 0.5,
      -1.42,
      5.15,
      0.85,
      0.16 + (i % 3) * 0.025,
      i * 0.2,
      false,
    ),
  );

  // --- 2. Safe Zone Compound (Stop 30: walled region, houses, platforms, villagers, dual 12-item booths, exit gate warning signs) ---
  const safeZoneGroup = new THREE.Group();
  safeZoneGroup.visible = false;
  scene.add(safeZoneGroup);

  const wallConcreteMat = mkLam(0x475569);
  const wallCapMat = mkLam(0x64748b);
  const gateSteelMat = mkLam(0x1e293b);
  const gateStripeMat = mkGlow(0xf59e0b);
  const platMat = mkLam(0x334155);
  const platLineMat = mkGlow(0xfacc15);
  const houseWallMats = [mkLam(0x475569), mkLam(0x57534e), mkLam(0x334155)];
  const houseRoofMat = mkLam(0x7c2d12);
  const houseWinMat = mkGlow(0xfde68a);

  const addSZBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
  ) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    safeZoneGroup.add(m);
    return m;
  };

  // Perimeter walls (left, right, back entry side with open track gap, front exit wall with blast gate gap)
  addSZBox(1.2, 4.2, 36, -19.5, 2.1, 0, wallConcreteMat);
  addSZBox(1.2, 4.2, 36, 19.5, 2.1, 0, wallConcreteMat);
  addSZBox(1.4, 0.35, 36.2, -19.5, 4.3, 0, wallCapMat);
  addSZBox(1.4, 0.35, 36.2, 19.5, 4.3, 0, wallCapMat);

  // Rear entry gate wall segments (behind train, z = +18)
  addSZBox(16, 4.2, 1.2, -11.5, 2.1, 18, wallConcreteMat);
  addSZBox(16, 4.2, 1.2, 11.5, 2.1, 18, wallConcreteMat);
  addSZBox(7.2, 1.0, 1.4, 0, 4.7, 18, wallCapMat);

  // Front EXIT gate wall segments (ahead of train, z = -14.5)
  addSZBox(16, 4.4, 1.4, -11.5, 2.2, -14.5, wallConcreteMat);
  addSZBox(16, 4.4, 1.4, 11.5, 2.2, -14.5, wallConcreteMat);
  addSZBox(7.6, 1.3, 1.6, 0, 5.1, -14.5, wallCapMat);

  // Animated sliding steel exit gate leaves
  const exitGateLeft = addSZBox(3.4, 4.4, 0.38, -1.7, 2.2, -14.5, gateSteelMat);
  const exitGateRight = addSZBox(3.4, 4.4, 0.38, 1.7, 2.2, -14.5, gateSteelMat);
  const exitBarL = addSZBox(3.3, 0.28, 0.44, 0, -1.5, 0, gateStripeMat);
  exitGateLeft.add(exitBarL);
  safeZoneGroup.remove(exitBarL);
  const exitBarR = addSZBox(3.3, 0.28, 0.44, 0, -1.5, 0, gateStripeMat);
  exitGateRight.add(exitBarR);
  safeZoneGroup.remove(exitBarR);

  // Prominent Warning Signs facing the train at the Safe Zone back/exit gate!
  const warnMainTex = makeWarningTexture(
    '#450a0a',
    '#facc15',
    'EXTREMELY DANGEROUS',
    'NO TRADERS BEYOND THIS POINT',
    '#fef08a',
    '#fca5a5',
    track,
  );
  const warnLeftTex = makeWarningTexture(
    '#1c1917',
    '#ef4444',
    'UNSAFE TO STOP',
    'KEEP ENGINE MOVING',
    '#fca5a5',
    '#fde68a',
    track,
  );
  const warnRightTex = makeWarningTexture(
    '#1c1917',
    '#f59e0b',
    'ENDLESS CITY ZONE',
    'ENTER AT OWN RISK',
    '#fde68a',
    '#fca5a5',
    track,
  );
  const warnMain = new THREE.Mesh(
    track(new THREE.PlaneGeometry(7.2, 1.65)),
    track(new THREE.MeshBasicMaterial({ map: warnMainTex, fog: false })),
  );
  warnMain.position.set(0, 5.1, -13.62);
  safeZoneGroup.add(warnMain);

  const warnLeft = new THREE.Mesh(
    track(new THREE.PlaneGeometry(4.4, 1.05)),
    track(new THREE.MeshBasicMaterial({ map: warnLeftTex, fog: false })),
  );
  warnLeft.position.set(-5.9, 3.1, -13.72);
  safeZoneGroup.add(warnLeft);

  const warnRight = new THREE.Mesh(
    track(new THREE.PlaneGeometry(4.4, 1.05)),
    track(new THREE.MeshBasicMaterial({ map: warnRightTex, fog: false })),
  );
  warnRight.position.set(5.9, 3.1, -13.72);
  safeZoneGroup.add(warnRight);

  // Dual Safe Zone Platforms (clear of cart edge 1.20m)
  for (const s of [-1, 1] as const) {
    addSZBox(4.8, 0.85, 28, s * 3.75, 0.425, 2.0, platMat);
    addSZBox(0.14, 0.03, 28, s * 1.42, 0.865, 2.0, platLineMat);
    // Warm overhead platform lanterns (emissive only, zero point lights)
    for (const lz of [-8, -2, 4, 10]) {
      addSZBox(0.12, 3.2, 0.12, s * 5.2, 2.45, lz, wallCapMat);
      addSZBox(0.32, 0.16, 0.32, s * 5.0, 4.05, lz, houseWinMat);
    }
    // Cozy Safe Zone houses behind each platform
    for (let h = 0; h < 3; h++) {
      const hz = -7.5 + h * 8.2;
      const hx = s * 12.2;
      const hMat = houseWallMats[(h + (s > 0 ? 1 : 0)) % houseWallMats.length];
      addSZBox(5.4, 3.8, 5.2, hx, 1.9, hz, hMat);
      const roof = new THREE.Mesh(
        track(new THREE.ConeGeometry(4.4, 2.2, 4)),
        houseRoofMat,
      );
      roof.rotation.y = Math.PI / 4;
      roof.position.set(hx, 4.9, hz);
      safeZoneGroup.add(roof);
      // Warm lit windows facing track
      for (const wz of [-1.2, 1.2]) {
        addSZBox(0.1, 0.8, 0.8, hx - s * 2.72, 2.2, hz + wz, houseWinMat);
      }
      addSZBox(0.12, 1.9, 1.0, hx - s * 2.72, 0.95, hz, gateSteelMat);
    }
  }

  // Safe Zone Wandering Villagers (pool of 10: some walking off passenger cart, others strolling platforms)
  const safeZoneVillagers: VillagerActor[] = [
    createVillager(safeZoneGroup, 0, -1.45, 5.1, -5.0, 3.2, 0.85, 0.16, 0.0, false),
    createVillager(safeZoneGroup, 1, 1.45, 5.1, 5.0, 3.8, 0.85, 0.15, 0.35, false),
    createVillager(safeZoneGroup, 2, -4.6, -9.0, -4.6, 11.0, 0.85, 0.08, 0.15, true),
    createVillager(safeZoneGroup, 3, -3.5, 9.5, -3.5, -7.5, 0.85, 0.075, 0.6, true),
    createVillager(safeZoneGroup, 4, 4.6, -8.5, 4.6, 10.5, 0.85, 0.085, 0.4, true),
    createVillager(safeZoneGroup, 5, 3.5, 10.0, 3.5, -6.0, 0.85, 0.07, 0.8, true),
    createVillager(safeZoneGroup, 0, -7.5, -5.0, -7.5, 7.0, 0.0, 0.08, 0.25, true),
    createVillager(safeZoneGroup, 2, 7.5, 6.0, 7.5, -6.0, 0.0, 0.09, 0.5, true),
    createVillager(safeZoneGroup, 4, -8.6, 11.0, -6.8, -10.5, 0.0, 0.06, 0.7, true),
    createVillager(safeZoneGroup, 5, 8.6, -10.5, 6.8, 11.0, 0.0, 0.065, 0.3, true),
  ];

  // --- Dual 12-Item Safe Zone Trader Booths (Left = -X, Right = +X) ---
  interface SZCardSlot {
    side: 'left' | 'right';
    idx: number;
    hitMesh: THREE.Mesh;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    tex: THREE.CanvasTexture;
    errorTimer: number;
  }

  interface SZBooth {
    side: 'left' | 'right';
    group: THREE.Group;
    headerCanvas: HTMLCanvasElement;
    headerCtx: CanvasRenderingContext2D;
    headerTex: THREE.CanvasTexture;
    cards: SZCardSlot[];
  }

  const buildSafeZoneBooth = (side: 'left' | 'right'): SZBooth => {
    const sign = side === 'left' ? -1 : 1;
    const g = new THREE.Group();
    g.position.set(sign * 3.05, 0.85, 0.25);
    g.rotation.y = side === 'left' ? Math.PI / 2 : -Math.PI / 2;
    safeZoneGroup.add(g);

    const frameMat = mkLam(0x1e293b);
    const roofColor = side === 'left' ? 0x0284c7 : 0xea580c;
    const stripColor = side === 'left' ? 0x7dd3fc : 0xfdba74;

    // Backing wall + roof + counter
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(2.65, 1.85, 0.14)), frameMat);
    back.position.set(0, 1.12, -0.09);
    g.add(back);
    const roof = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.85, 0.14, 0.92)),
      mkLam(roofColor),
    );
    roof.position.set(0, 2.08, 0.22);
    g.add(roof);
    const strip = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.55, 0.05, 0.08)),
      mkGlow(stripColor, true),
    );
    strip.position.set(0, 1.98, 0.42);
    g.add(strip);
    const counter = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.65, 0.1, 0.48)),
      mkLam(0x334155),
    );
    counter.position.set(0, 0.14, 0.16);
    g.add(counter);

    const headerCanvas = document.createElement('canvas');
    headerCanvas.width = 768;
    headerCanvas.height = 72;
    const headerCtx = headerCanvas.getContext('2d')!;
    const headerTex = track(new THREE.CanvasTexture(headerCanvas));
    headerTex.colorSpace = THREE.SRGBColorSpace;
    const headerMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(2.44, 0.19)),
      track(new THREE.MeshBasicMaterial({ map: headerTex })),
    );
    headerMesh.position.set(0, 1.72, 0.0);
    g.add(headerMesh);

    const cards: SZCardSlot[] = [];
    const cardW = 1.18;
    const cardH = 0.18;
    for (let i = 0; i < 12; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 76;
      const ctx = canvas.getContext('2d')!;
      const tex = track(new THREE.CanvasTexture(canvas));
      tex.colorSpace = THREE.SRGBColorSpace;
      const mesh = new THREE.Mesh(
        track(new THREE.PlaneGeometry(cardW, cardH)),
        track(new THREE.MeshBasicMaterial({ map: tex })),
      );
      mesh.position.set(col === 0 ? -0.62 : 0.62, 1.44 - row * 0.21, 0.006);
      mesh.userData.interactAction = `sz:${side}:${i}` satisfies EndgameInteractAction;
      g.add(mesh);
      interactables.push(mesh);
      cards.push({ side, idx: i, hitMesh: mesh, canvas, ctx, tex, errorTimer: 0 });
    }

    return { side, group: g, headerCanvas, headerCtx, headerTex, cards };
  };

  const leftBooth = buildSafeZoneBooth('left');
  const rightBooth = buildSafeZoneBooth('right');

  const drawSafeZoneBooth = (
    booth: SZBooth,
    offers: ShopOffer[],
    soldArr: boolean[],
    state: GameState,
    hoveredObj: THREE.Object3D | null,
  ) => {
    const { headerCtx: hc, headerCanvas: hcv, headerTex: ht } = booth;
    const accent = booth.side === 'left' ? '#38bdf8' : '#f97316';
    hc.fillStyle = '#0f172a';
    hc.fillRect(0, 0, hcv.width, hcv.height);
    hc.fillStyle = accent;
    hc.fillRect(0, hcv.height - 5, hcv.width, 5);
    hc.font = 'bold 26px sans-serif';
    hc.textAlign = 'left';
    hc.textBaseline = 'middle';
    hc.fillText(
      booth.side === 'left'
        ? 'SAFE ZONE · TRAIN & STD MACHINE'
        : 'SAFE ZONE · MACHINES & HEAVY GEAR',
      18,
      hcv.height / 2 - 2,
    );
    hc.fillStyle = '#34d399';
    hc.font = 'bold 30px monospace';
    hc.textAlign = 'right';
    hc.fillText(`BAL $${state.cash}`, hcv.width - 18, hcv.height / 2 - 2);
    ht.needsUpdate = true;

    const freeHand = hasAnyFreeHand(state);
    for (const card of booth.cards) {
      const offer = offers[card.idx];
      if (!offer) {
        card.hitMesh.visible = false;
        continue;
      }
      card.hitMesh.visible = true;
      const { ctx, canvas } = card;
      const sold = Boolean(soldArr[card.idx]);
      const isHovered = hoveredObj === card.hitMesh;
      const isErr = card.errorTimer > 0;
      if (sold) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = isErr ? '#ef4444' : '#1e293b';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SOLD', canvas.width / 2, canvas.height / 2);
        card.tex.needsUpdate = true;
        continue;
      }

      const cost = getOfferCost(state, offer);
      let done = false;
      if (offer.kind === 'repair') done = getRepairCost(state) <= 0;
      else if (offer.kind === 'ammoMachine') {
        done = state.ownedAmmoMachines.includes(offer.ammoType);
      } else if (offer.kind === 'grenadeMachine') {
        done = state.ownedGrenadeMachine;
      } else if (offer.kind === 'attachment') {
        done = !state.guns.some((g) => gunNeedsAttachment(g, offer.attachmentId));
      } else if (offer.kind === 'ammoCrate' && !state.inVR) {
        done =
          findSideShelfSlotForAmmo(state, offer.ammoType, true) === -1 &&
          isSideShelfFull(state);
      } else if (offer.kind === 'throwableCrate' && !state.inVR) {
        done =
          findSideShelfSlotForThrowable(state, offer.throwableType, true) === -1 &&
          isSideShelfFull(state);
      }

      const needsHand =
        (offer.kind === 'weapon' ||
          offer.kind === 'magazine' ||
          offer.kind === 'deployable' ||
          (state.inVR &&
            (offer.kind === 'ammoCrate' || offer.kind === 'throwableCrate'))) &&
        !freeHand;
      const canAfford = offer.kind === 'repair' ? state.cash >= 1 : state.cash >= cost;
      const ok = !done && !needsHand && canAfford;

      ctx.fillStyle = done || needsHand ? '#141923' : ok ? (isHovered ? '#1e3a5f' : '#112035') : '#1a1520';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = isErr ? '#ef4444' : isHovered ? '#fbbf24' : ok ? '#38bdf8' : '#475569';
      ctx.lineWidth = isHovered || isErr ? 6 : 3;
      ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
      ctx.fillStyle = done ? '#334155' : offerSwatch(offer);
      ctx.fillRect(4, 4, 24, canvas.height - 8);

      const title = offerTitle(offer);
      let fs = 25;
      ctx.font = `bold ${fs}px sans-serif`;
      while (fs > 17 && ctx.measureText(title).width > 320) {
        fs -= 1;
        ctx.font = `bold ${fs}px sans-serif`;
      }
      ctx.fillStyle = done || needsHand ? '#94a3b8' : '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, 38, canvas.height / 2 + 1);

      ctx.fillStyle = done ? '#64748b' : canAfford ? '#fbbf24' : '#ef4444';
      ctx.font = 'bold 26px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(done ? 'DONE' : `$${cost}`, canvas.width - 14, canvas.height / 2 + 1);
      card.tex.needsUpdate = true;
    }
  };

  // --- 3. Endless City Boulevard (InstancedMesh skyscrapers, window bands, trees, lamps, benches, statues, danger signs) ---
  const boulevardGroup = new THREE.Group();
  boulevardGroup.visible = false;
  scene.add(boulevardGroup);

  const BLDG_COUNT = 32;
  const bldgGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const bldgMat = mkLam(0x1e293b);
  const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, BLDG_COUNT);
  const bldgWinGeo = track(new THREE.BoxGeometry(1.03, 0.08, 1.03));
  const bldgWinMat = mkGlow(0xfbbf24);
  const bldgWinInst = new THREE.InstancedMesh(bldgWinGeo, bldgWinMat, BLDG_COUNT * 2);

  interface ScrollBox {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
  }
  const cityBuildings: ScrollBox[] = [];
  for (let i = 0; i < BLDG_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const lane = i % 4 < 2 ? 0 : 1;
    const h = 16 + ((i * 7) % 28);
    cityBuildings.push({
      x: side * (25 + lane * 14 + ((i * 3) % 5)),
      z: -95 + Math.floor(i / 2) * 12.5,
      w: 8 + ((i * 5) % 6),
      h,
      d: 8 + ((i * 3) % 5),
    });
  }
  boulevardGroup.add(bldgInst, bldgWinInst);

  // Sidewalks
  for (const s of [-1, 1] as const) {
    const sw = new THREE.Mesh(track(new THREE.BoxGeometry(15, 0.14, 220)), mkLam(0x272e3a));
    sw.position.set(s * 10.6, 0.07, 0);
    boulevardGroup.add(sw);
    const curb = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.2, 220)), mkLam(0x475569));
    curb.position.set(s * 3.15, 0.1, 0);
    boulevardGroup.add(curb);
  }

  // Instanced boulevard streetlamps (pole + glowing bulb), benches & statues
  const LAMP_COUNT = 20;
  const lampPoleInst = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(0.14, 4.4, 0.14)),
    mkLam(0x334155),
    LAMP_COUNT,
  );
  const lampBulbInst = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(0.38, 0.18, 0.38)),
    mkGlow(0xffe099),
    LAMP_COUNT,
  );
  const lampEntries: Array<{ x: number; z: number; side: number }> = [];
  for (let i = 0; i < LAMP_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    lampEntries.push({ x: side * 4.4, z: -90 + Math.floor(i / 2) * 20, side });
  }
  boulevardGroup.add(lampPoleInst, lampBulbInst);

  const STATUE_COUNT = 6;
  const benchInst = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(0.7, 0.45, 2.0)),
    mkLam(0x78350f),
    STATUE_COUNT,
  );
  const statueInst = new THREE.InstancedMesh(
    track(new THREE.OctahedronGeometry(0.95, 0)),
    mkLam(0x64748b),
    STATUE_COUNT,
  );
  const propEntries: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < STATUE_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    propEntries.push({ x: side * 8.4, z: -72 + Math.floor(i / 2) * 58 });
  }
  boulevardGroup.add(benchInst, statueInst);

  // Roadside "NO STOPPING" hazard sign shown during non-shelter boulevard stops
  const noStopTex = makeWarningTexture(
    '#450a0a',
    '#ef4444',
    'NO STOPPING',
    'HORDE ZONE · KEEP MOVING',
    '#fef08a',
    '#fca5a5',
    track,
  );
  const noStopGroup = new THREE.Group();
  noStopGroup.position.set(4.5, 0, -6.5);
  noStopGroup.rotation.y = -0.35;
  const nsPost = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 2.8, 0.14)), mkLam(0x334155));
  nsPost.position.y = 1.4;
  const nsFace = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.6, 0.65)),
    track(new THREE.MeshBasicMaterial({ map: noStopTex, fog: false })),
  );
  nsFace.position.set(0, 2.75, 0.08);
  const nsBeaconMat = mkGlow(0xef4444, true);
  const nsBeacon = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.24, 0.24)), nsBeaconMat);
  nsBeacon.position.set(0, 3.22, 0.08);
  noStopGroup.add(nsPost, nsFace, nsBeacon);
  boulevardGroup.add(noStopGroup);

  // --- 4. Safe Shelter Tunnel (Stops 35, 40, 45, ...) ---
  const shelterGroup = new THREE.Group();
  shelterGroup.visible = false;
  scene.add(shelterGroup);

  const shelterConc = mkLam(0x334155);
  const shelterDark = mkLam(0x1e293b);
  const shelterStripMat = mkGlow(0x6ee7b7, true);
  const addSh = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    shelterGroup.add(m);
    return m;
  };
  addSh(0.9, 4.9, 17, -4.6, 2.45, 0, shelterConc);
  addSh(0.9, 4.9, 17, 4.6, 2.45, 0, shelterConc);
  addSh(10.1, 0.85, 17, 0, 5.0, 0, shelterConc);
  for (const lz of [-5.2, 0, 5.2]) {
    addSh(4.8, 0.09, 0.24, 0, 4.52, lz, shelterStripMat);
  }

  // Sliding steel blast doors at front (-Z) & rear (+Z) of shelter tunnel
  const shDoorFront = addSh(8.4, 4.6, 0.42, 0, 2.3, -8.35, shelterDark);
  const shDoorRear = addSh(8.4, 4.6, 0.42, 0, 2.3, 8.35, shelterDark);

  const shSignCanvas = document.createElement('canvas');
  shSignCanvas.width = 768;
  shSignCanvas.height = 128;
  const shSignCtx = shSignCanvas.getContext('2d')!;
  const shSignTex = track(new THREE.CanvasTexture(shSignCanvas));
  shSignTex.colorSpace = THREE.SRGBColorSpace;
  const shSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(5.8, 0.96)),
    track(new THREE.MeshBasicMaterial({ map: shSignTex, fog: false })),
  );
  shSign.position.set(0, 4.95, 8.62);
  shelterGroup.add(shSign);
  const shSignFront = new THREE.Mesh(
    track(new THREE.PlaneGeometry(5.8, 0.96)),
    track(new THREE.MeshBasicMaterial({ map: shSignTex, fog: false })),
  );
  shSignFront.position.set(0, 4.95, -8.62);
  shSignFront.rotation.y = Math.PI;
  shelterGroup.add(shSignFront);
  let lastShelterLabelStop = -1;

  const shBeaconPivot = new THREE.Group();
  shBeaconPivot.position.set(0, 5.6, 7.6);
  const shBeaconArm = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.6, 0.22, 0.22)),
    mkGlow(0xfbbf24, true),
  );
  shBeaconPivot.add(shBeaconArm);
  shelterGroup.add(shBeaconPivot);

  const drawShelterSign = (stopNum: number) => {
    shSignCtx.fillStyle = '#052e16';
    shSignCtx.fillRect(0, 0, 768, 128);
    shSignCtx.strokeStyle = '#34d399';
    shSignCtx.lineWidth = 8;
    shSignCtx.strokeRect(4, 4, 760, 120);
    shSignCtx.fillStyle = '#d1fae5';
    shSignCtx.font = 'bold 44px sans-serif';
    shSignCtx.textAlign = 'center';
    shSignCtx.textBaseline = 'middle';
    shSignCtx.fillText(`SAFE SHELTER · STOP ${stopNum}`, 384, 50);
    shSignCtx.fillStyle = '#fbbf24';
    shSignCtx.font = 'bold 24px monospace';
    shSignCtx.fillText('BLAST DOORS SEALED · RESTOCK & PRESS DEPART', 384, 96);
    shSignTex.needsUpdate = true;
  };

  // --- 5. Cart Ammo & Grenade Dispenser Rack (mounted cleanly below sightline on cart front-left bay) ---
  const machineRackGroup = new THREE.Group();
  machineRackGroup.position.set(-0.92, CART_CONFIG.deckY + 0.72, -1.16);
  machineRackGroup.rotation.y = 0.42;
  machineRackGroup.visible = false;
  cartGroup.add(machineRackGroup);

  const mrBack = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.62, 0.34, 0.05)),
    mkLam(0x0f172a),
  );
  machineRackGroup.add(mrBack);

  interface MachineBtnVisual {
    id: AmmoTypeId | 'grenade';
    mesh: THREE.Mesh;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    tex: THREE.CanvasTexture;
    flashTimer: number;
  }
  const machineButtons: MachineBtnVisual[] = MACHINE_ORDER.map((m, idx) => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    const tex = track(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const mesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.14, 0.11)),
      track(new THREE.MeshBasicMaterial({ map: tex })),
    );
    mesh.position.set(-0.22 + col * 0.148, 0.07 - row * 0.125, 0.032);
    mesh.userData.interactAction = (
      m.id === 'grenade' ? 'machine:grenade' : `machine:ammo:${m.id}`
    ) satisfies EndgameInteractAction;
    machineRackGroup.add(mesh);
    interactables.push(mesh);
    return { id: m.id, mesh, canvas, ctx, tex, flashTimer: 0 };
  });

  const drawMachineButton = (
    mb: MachineBtnVisual,
    owned: boolean,
    hovered: boolean,
    cash: number,
  ) => {
    mb.mesh.visible = owned;
    if (!owned) return;
    const meta = MACHINE_ORDER.find((m) => m.id === mb.id)!;
    const costMin = mb.id === 'grenade' ? MACHINE_CONFIG.grenadeCostPerUnit : 1;
    const canAfford = cash >= costMin;
    const { ctx, canvas } = mb;
    ctx.fillStyle = mb.flashTimer > 0 ? '#065f46' : '#0b1220';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle =
      mb.flashTimer > 0 ? '#34d399' : hovered ? '#fbbf24' : canAfford ? meta.color : '#475569';
    ctx.lineWidth = hovered ? 10 : 6;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    ctx.fillStyle = meta.color;
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.short, 80, 34);
    ctx.fillStyle = canAfford ? '#f8fafc' : '#ef4444';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(meta.ratioText, 80, 68);
    mb.tex.needsUpdate = true;
  };

  let lastSZKey = '';
  let lastMachineKey = '';
  let gateOpenT = 0;
  let doorClosedT = 0;

  const refreshSafeZoneBoards = (state: GameState) => {
    lastSZKey = '';
    drawSafeZoneBooth(leftBooth, state.safeZoneOffersLeft, state.safeZoneSoldLeft, state, null);
    drawSafeZoneBooth(rightBooth, state.safeZoneOffersRight, state.safeZoneSoldRight, state, null);
  };

  return {
    interactables,
    refreshSafeZoneBoards,
    triggerSafeZoneError(side: 'left' | 'right', idx: number) {
      const booth = side === 'left' ? leftBooth : rightBooth;
      const card = booth.cards[idx];
      if (!card) return;
      card.errorTimer = 0.36;
      lastSZKey = '';
    },
    triggerMachineFlash(id: AmmoTypeId | 'grenade') {
      const btn = machineButtons.find((b) => b.id === id);
      if (btn) {
        btn.flashTimer = 0.22;
        lastMachineKey = '';
      }
    },
    reset() {
      safeZoneGroup.visible = false;
      boulevardGroup.visible = false;
      shelterGroup.visible = false;
      boardingGroup.visible = false;
      machineRackGroup.visible = false;
      gateOpenT = 0;
      doorClosedT = 0;
      lastSZKey = '';
      lastMachineKey = '';
      lastShelterLabelStop = -1;
      safeZoneGroup.position.set(0, 0, 0);
      shelterGroup.position.set(0, 0, 0);
    },
    update(dt, elapsed, state, hoveredObj, dz) {
      // 1. Station boarding villagers
      boardingGroup.visible = state.phase === 'station';
      if (boardingGroup.visible) {
        for (const v of boardingActors) stepVillager(v, dt);
      }

      // 2. Safe Zone compound (Stop 30)
      const showSZ =
        state.inSafeZone ||
        (state.phase === 'driving' && state.wave === 29) ||
        (state.phase === 'driving' && state.wave === 30 && safeZoneGroup.position.z < 58);
      safeZoneGroup.visible = showSZ;
      if (showSZ) {
        if (state.phase === 'driving' && state.wave === 30) {
          safeZoneGroup.position.z += dz;
          gateOpenT = THREE.MathUtils.damp(gateOpenT, 1, 3.2, dt);
        } else if (state.phase === 'driving' && state.wave === 29) {
          const driveT = Math.min(1, state.driveDistanceTraveled / CART_CONFIG.driveDistanceM);
          safeZoneGroup.position.z = -CART_CONFIG.driveDistanceM * (1 - driveT);
          gateOpenT = 0;
        } else {
          safeZoneGroup.position.z = 0;
          gateOpenT = 0;
        }
        exitGateLeft.position.x = -1.7 - gateOpenT * 3.1;
        exitGateRight.position.x = 1.7 + gateOpenT * 3.1;

        for (const v of safeZoneVillagers) stepVillager(v, dt);

        // Refresh dual 12-item booth boards when anything changes
        let errActive = false;
        for (const card of [...leftBooth.cards, ...rightBooth.cards]) {
          if (card.errorTimer > 0) {
            card.errorTimer = Math.max(0, card.errorTimer - dt);
            errActive = true;
          }
        }
        const szKey = `${state.cash}|${Math.ceil(state.cartHp)}|${state.ownedAmmoMachines.join(',')}|${state.ownedGrenadeMachine ? 1 : 0}|${state.safeZoneSoldLeft.join('')}|${state.safeZoneSoldRight.join('')}|${state.safeZoneOffersLeft.length}|${state.safeZoneOffersRight.length}|${hoveredObj?.uuid ?? ''}|${errActive ? 1 : 0}`;
        if (szKey !== lastSZKey) {
          lastSZKey = szKey;
          drawSafeZoneBooth(leftBooth, state.safeZoneOffersLeft, state.safeZoneSoldLeft, state, hoveredObj);
          drawSafeZoneBooth(rightBooth, state.safeZoneOffersRight, state.safeZoneSoldRight, state, hoveredObj);
        }
      }

      // 3. Endless City Boulevard (Stop 31+)
      const showBlvd = state.inCityBoulevard || state.wave > 30;
      boulevardGroup.visible = showBlvd;
      if (showBlvd) {
        for (let i = 0; i < cityBuildings.length; i++) {
          const b = cityBuildings[i];
          if (dz > 0.0001) {
            b.z += dz * 0.85;
            if (b.z > 100) b.z -= 200;
          }
          _dummy.position.set(b.x, b.h * 0.5, b.z);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(b.w, b.h, b.d);
          _dummy.updateMatrix();
          bldgInst.setMatrixAt(i, _dummy.matrix);

          // Two glowing horizontal window bands per tower
          for (let band = 0; band < 2; band++) {
            _dummy.position.set(b.x, b.h * (0.42 + band * 0.3), b.z);
            _dummy.scale.set(b.w, 0.55, b.d);
            _dummy.updateMatrix();
            bldgWinInst.setMatrixAt(i * 2 + band, _dummy.matrix);
          }
        }
        bldgInst.instanceMatrix.needsUpdate = true;
        bldgWinInst.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < lampEntries.length; i++) {
          const l = lampEntries[i];
          if (dz > 0.0001) {
            l.z += dz;
            if (l.z > 100) l.z -= 200;
          }
          _dummy.position.set(l.x, 2.2, l.z);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          lampPoleInst.setMatrixAt(i, _dummy.matrix);
          _dummy.position.set(l.x - l.side * 0.45, 4.35, l.z);
          _dummy.updateMatrix();
          lampBulbInst.setMatrixAt(i, _dummy.matrix);
        }
        lampPoleInst.instanceMatrix.needsUpdate = true;
        lampBulbInst.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < propEntries.length; i++) {
          const p = propEntries[i];
          if (dz > 0.0001) {
            p.z += dz;
            if (p.z > 100) p.z -= 200;
          }
          _dummy.position.set(p.x, 0.28, p.z);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          benchInst.setMatrixAt(i, _dummy.matrix);
          _dummy.position.set(p.x, 1.55, p.z + 3.2);
          _dummy.rotation.set(0, elapsed * 0.15, 0);
          _dummy.updateMatrix();
          statueInst.setMatrixAt(i, _dummy.matrix);
        }
        benchInst.instanceMatrix.needsUpdate = true;
        statueInst.instanceMatrix.needsUpdate = true;

        noStopGroup.visible = !state.inCityShelter && state.phase !== 'shop';
        nsBeaconMat.color.setHex(Math.sin(elapsed * 8.0) > 0 ? 0xef4444 : 0x7f1d1d);
      }

      // 4. Safe Shelter Tunnel (Stops 35, 40, 45, ...)
      const showShelter = state.inCityShelter;
      shelterGroup.visible = showShelter;
      if (showShelter) {
        if (lastShelterLabelStop !== state.wave) {
          lastShelterLabelStop = state.wave;
          drawShelterSign(state.wave);
        }
        const closeTarget = state.phase === 'shop' ? 1 : 0;
        doorClosedT = THREE.MathUtils.damp(doorClosedT, closeTarget, 3.6, dt);
        shDoorFront.position.y = 2.3 + (1 - doorClosedT) * 4.5;
        shDoorRear.position.y = 2.3 + (1 - doorClosedT) * 4.5;
        shBeaconPivot.rotation.y += dt * 4.5;
      } else {
        doorClosedT = 0;
      }

      // 5. Owned Cart Ammo & Grenade Machines
      const anyOwned = state.ownedAmmoMachines.length > 0 || state.ownedGrenadeMachine;
      machineRackGroup.visible = anyOwned;
      if (anyOwned) {
        let flashing = false;
        for (const mb of machineButtons) {
          if (mb.flashTimer > 0) {
            mb.flashTimer = Math.max(0, mb.flashTimer - dt);
            flashing = true;
          }
        }
        const mKey = `${state.ownedAmmoMachines.join(',')}|${state.ownedGrenadeMachine ? 1 : 0}|${state.cash}|${hoveredObj?.uuid ?? ''}|${flashing ? 1 : 0}`;
        if (mKey !== lastMachineKey) {
          lastMachineKey = mKey;
          for (const mb of machineButtons) {
            const owned =
              mb.id === 'grenade'
                ? state.ownedGrenadeMachine
                : state.ownedAmmoMachines.includes(mb.id);
            drawMachineButton(mb, owned, hoveredObj === mb.mesh, state.cash);
          }
        }
      }
    },
    getInteractPrompt(obj, state) {
      if (!obj) return null;
      const act = obj.userData.interactAction as string | undefined;
      if (!act) return null;
      if (act.startsWith('sz:')) {
        const parts = act.split(':');
        const side = parts[1] as 'left' | 'right';
        const idx = Number(parts[2]);
        const offers = side === 'left' ? state.safeZoneOffersLeft : state.safeZoneOffersRight;
        const soldArr = side === 'left' ? state.safeZoneSoldLeft : state.safeZoneSoldRight;
        if (soldArr[idx]) return 'Already bought';
        const offer = offers[idx];
        if (!offer) return null;
        const cost = getOfferCost(state, offer);
        if (offer.kind === 'repair') {
          if (cost <= 0) return 'All defenses at full HP';
          return state.cash >= 1
            ? `Repair Cart & Defenses · $${Math.min(cost, Math.floor(state.cash))}`
            : `Repair Cart · Need $1+/HP`;
        }
        if (offer.kind === 'ammoMachine') {
          if (state.ownedAmmoMachines.includes(offer.ammoType)) return 'Already installed';
          const ratio = offer.ammoType === 'standard' ? '$1 → 2 rds' : '$1 → 1 rd';
          return state.cash >= cost
            ? `Buy ${AMMO_TYPES[offer.ammoType].shortLabel} Machine (${ratio}) · $${cost}`
            : `${AMMO_TYPES[offer.ammoType].shortLabel} Machine · Need $${cost}`;
        }
        if (offer.kind === 'grenadeMachine') {
          if (state.ownedGrenadeMachine) return 'Already installed';
          return state.cash >= cost
            ? `Buy Frag Machine ($20 → 1 frag) · $${cost}`
            : `Frag Machine · Need $${cost}`;
        }
        return state.cash >= cost
          ? `Buy ${offerTitle(offer)} · $${cost}`
          : `${offerTitle(offer)} · Need $${cost}`;
      }
      if (act === 'machine:grenade') {
        return state.cash >= MACHINE_CONFIG.grenadeCostPerUnit
          ? 'Frag Machine · $20 → +1 Frag [Trigger / E / Click]'
          : 'Frag Machine · Need $20';
      }
      if (act.startsWith('machine:ammo:')) {
        const ammoType = act.slice(13) as AmmoTypeId;
        const ratio = ammoType === 'standard' ? 2 : 1;
        const spend = Math.min(MACHINE_CONFIG.burstSpend, Math.floor(state.cash));
        return spend >= 1
          ? `${AMMO_TYPES[ammoType].shortLabel} Machine · $${spend} → +${spend * ratio} rds [Trigger / E / Click]`
          : `${AMMO_TYPES[ammoType].shortLabel} Machine · Need $1+`;
      }
      return null;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
