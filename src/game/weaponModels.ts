import * as THREE from 'three';
import { AttachmentId, COLORS, WeaponId } from './config';

export interface WeaponMaterials {
  wood: THREE.MeshLambertMaterial;
  darkFrame: THREE.MeshLambertMaterial;
  steel: THREE.MeshLambertMaterial;
  gunmetal: THREE.MeshLambertMaterial;
  olive: THREE.MeshLambertMaterial;
  sightCyan: THREE.MeshBasicMaterial;
  lensGlass: THREE.MeshBasicMaterial;
  reflexHoloMat: THREE.ShaderMaterial;
  scopeHollow: THREE.MeshLambertMaterial;
  laserLens: THREE.MeshBasicMaterial;
  flashLens: THREE.MeshBasicMaterial;
  flashCone: THREE.MeshBasicMaterial;
  bladeSteel: THREE.MeshLambertMaterial;
  quickMagTrim: THREE.MeshLambertMaterial;
  flashMat: THREE.MeshBasicMaterial;
}

export interface WeaponRig {
  weaponId: WeaponId;
  root: THREE.Group;
  slideGroup: THREE.Group;
  cylinderGroup: THREE.Group | null;
  barrelSpinGroup: THREE.Group | null;
  slideBaseZ: number;
  muzzlePoint: THREE.Object3D;
  baseMuzzleZ: number;
  extBarrelMuzzleZ: number;
  extBarrelGroup: THREE.Group;
  magAnchor: THREE.Object3D;
  magWellPoint: THREE.Object3D;
  magWellRing: THREE.Mesh;
  magWellMat: THREE.MeshBasicMaterial;
  reflexGroup: THREE.Group;
  hideOnSightGroup: THREE.Group | null;
  scopeObjective: THREE.Object3D | null;
  scopeLensMat: THREE.MeshBasicMaterial | null;
  laserModule: THREE.Group;
  flashlightGroup: THREE.Group;
  flashConeMesh: THREE.Mesh | null;
  bayonetGroup: THREE.Group;
  bayonetBaseZ: number;
  bayonetTip: THREE.Object3D;
  quickMagGroup: THREE.Group;
  flashGroup: THREE.Group;
  laserBeam: THREE.Mesh;
  laserMat: THREE.MeshBasicMaterial;
  laserDot: THREE.Mesh;
  laserDotMat: THREE.MeshBasicMaterial;
  laserOriginY: number;
  laserOriginZ: number;
  recoilKick: number;
  slideKick: number;
  jabKick: number;
  spinSpeed: number;
  flashTimer: number;
}

export function createWeaponMaterials(
  track: <T extends { dispose: () => void }>(item: T) => T,
): WeaponMaterials {
  return {
    wood: track(new THREE.MeshLambertMaterial({ color: 0x4b3222, flatShading: true })),
    darkFrame: track(new THREE.MeshLambertMaterial({ color: 0x222834, flatShading: true })),
    steel: track(new THREE.MeshLambertMaterial({ color: 0x566175, flatShading: true })),
    gunmetal: track(new THREE.MeshLambertMaterial({ color: 0x353d4d, flatShading: true })),
    olive: track(new THREE.MeshLambertMaterial({ color: 0x3c4a3e, flatShading: true })),
    sightCyan: track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 })),
    lensGlass: track(new THREE.MeshBasicMaterial({ color: 0x7dd3fc })),
    // True collimated (parallax-correct) holographic red-dot sight shader.
    // Uses Three.js per-eye cameraPosition automatically, so stereo VR aligns cleanly on Quest 3.
    reflexHoloMat: track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        vertexShader: `
          varying vec3 vWorldPos;
          varying vec3 vAxisX;
          varying vec3 vAxisY;
          varying vec3 vAxisFwd;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            mat3 rot = mat3(modelMatrix);
            vAxisX = normalize(rot * vec3(1.0, 0.0, 0.0));
            vAxisY = normalize(rot * vec3(0.0, 1.0, 0.0));
            // Gun barrel points along local -Z
            vAxisFwd = normalize(rot * vec3(0.0, 0.0, -1.0));
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          varying vec3 vWorldPos;
          varying vec3 vAxisX;
          varying vec3 vAxisY;
          varying vec3 vAxisFwd;
          void main() {
            vec3 viewDir = normalize(vWorldPos - cameraPosition);
            float rz = dot(viewDir, vAxisFwd);
            if (rz <= 0.15) discard;
            vec2 p = vec2(dot(viewDir, vAxisX), dot(viewDir, vAxisY)) / rz;
            float r = length(p);
            // Razor-sharp center red dot locked at infinity to barrel direction
            float dotAlpha = 1.0 - smoothstep(0.0045, 0.0085, r);
            // Subtle holo outer ring with 4 fine ticks
            float ringAlpha = (1.0 - smoothstep(0.0014, 0.0032, abs(r - 0.029))) * 0.62;
            float onAxisX = (1.0 - smoothstep(0.0012, 0.0026, abs(p.y))) * step(0.017, abs(p.x)) * step(abs(p.x), 0.036);
            float onAxisY = (1.0 - smoothstep(0.0012, 0.0026, abs(p.x))) * step(0.017, abs(p.y)) * step(abs(p.y), 0.036);
            float tickAlpha = max(onAxisX, onAxisY) * 0.55;
            float reticle = max(dotAlpha, max(ringAlpha, tickAlpha));
            vec3 glassTint = vec3(0.04, 0.12, 0.16) * 0.25;
            vec3 redGlow = vec3(1.0, 0.16, 0.14) * reticle * 1.45;
            gl_FragColor = vec4(glassTint + redGlow, max(0.06, reticle));
          }
        `,
      }),
    ),
    scopeHollow: track(
      new THREE.MeshLambertMaterial({
        color: 0x1e2430,
        flatShading: true,
        side: THREE.DoubleSide,
      }),
    ),
    laserLens: track(new THREE.MeshBasicMaterial({ color: 0xef4444 })),
    flashLens: track(new THREE.MeshBasicMaterial({ color: 0xfff3c4 })),
    flashCone: track(
      new THREE.MeshBasicMaterial({
        color: 0xffe8a3,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    ),
    bladeSteel: track(new THREE.MeshLambertMaterial({ color: 0xb6c2d4, flatShading: true })),
    quickMagTrim: track(new THREE.MeshLambertMaterial({ color: 0xd97706, flatShading: true })),
    flashMat: track(
      new THREE.MeshBasicMaterial({
        color: COLORS.muzzleFlash,
        transparent: true,
        opacity: 0.95,
      }),
    ),
  };
}

export const VR_REST_PITCH = -0.22;

export function setWeaponMaterialsPink(mats: WeaponMaterials, enabled: boolean): void {
  if (enabled) {
    mats.wood.color.setHex(0xf9a8d4);
    mats.darkFrame.color.setHex(0xdb2777);
    mats.steel.color.setHex(0xf472b6);
    mats.gunmetal.color.setHex(0xec4899);
    mats.olive.color.setHex(0xfbcfe8);
    mats.bladeSteel.color.setHex(0xfce7f3);
    mats.quickMagTrim.color.setHex(0xfb7185);
  } else {
    mats.wood.color.setHex(0x4b3222);
    mats.darkFrame.color.setHex(0x222834);
    mats.steel.color.setHex(0x566175);
    mats.gunmetal.color.setHex(0x353d4d);
    mats.olive.color.setHex(0x3c4a3e);
    mats.bladeSteel.color.setHex(0xb6c2d4);
    mats.quickMagTrim.color.setHex(0xd97706);
  }
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
  rotX = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
  m.position.set(x, y, z);
  if (rotX !== 0) m.rotation.x = rotX;
  parent.add(m);
  return m;
}

function buildReflexSight(
  parent: THREE.Object3D,
  mats: WeaponMaterials,
  x: number,
  y: number,
  z: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.visible = false;
  // Wide, tall open window so looking through the sight feels effortless in VR & PC
  addBox(g, 0.056, 0.008, 0.054, mats.darkFrame, 0, 0, 0, track);
  addBox(g, 0.0055, 0.044, 0.036, mats.darkFrame, -0.0255, 0.026, 0, track);
  addBox(g, 0.0055, 0.044, 0.036, mats.darkFrame, 0.0255, 0.026, 0, track);
  addBox(g, 0.056, 0.0055, 0.036, mats.darkFrame, 0, 0.048, 0, track);
  // Collimated parallax-correct holographic red-dot glass window facing shooter (+Z)
  const holoGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.046, 0.041)),
    mats.reflexHoloMat,
  );
  holoGlass.position.set(0, 0.026, 0.008);
  holoGlass.name = 'reflexHoloGlass';
  holoGlass.renderOrder = 4;
  g.add(holoGlass);
  parent.add(g);
  return g;
}

function buildLaserModule(
  parent: THREE.Object3D,
  mats: WeaponMaterials,
  x: number,
  y: number,
  z: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.visible = false;
  addBox(g, 0.024, 0.02, 0.056, mats.darkFrame, 0, 0, 0, track);
  addBox(g, 0.009, 0.009, 0.006, mats.laserLens, 0, 0, -0.03, track);
  parent.add(g);
  return g;
}

function buildFlashlightModule(
  parent: THREE.Object3D,
  mats: WeaponMaterials,
  x: number,
  y: number,
  z: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
): { group: THREE.Group; cone: THREE.Mesh } {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.visible = false;
  const body = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.014, 0.013, 0.072, 8)),
    mats.darkFrame,
  );
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const bezel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.017, 0.014, 0.018, 8)),
    mats.steel,
  );
  bezel.rotation.x = Math.PI / 2;
  bezel.position.z = -0.04;
  g.add(bezel);
  const lens = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 8)),
    mats.flashLens,
  );
  lens.rotation.x = Math.PI / 2;
  lens.position.z = -0.05;
  g.add(lens);
  // Fake additive light cone tightly matched to fog shader (~13.5 deg half-angle)
  const coneLen = 14.0;
  const cone = new THREE.Mesh(
    track(new THREE.ConeGeometry(3.35, coneLen, 12, 1, true)),
    mats.flashCone,
  );
  cone.rotation.x = Math.PI / 2;
  cone.position.z = -0.05 - coneLen * 0.5;
  g.add(cone);
  parent.add(g);
  return { group: g, cone };
}

/**
 * Uniform neutral-slate magnetic puck topped with the actual low-poly attachment geometry.
 * Intentionally uses NO rarity-dependent coloring so all pucks share one clean hardware look.
 */
export function buildAttachmentPuckMesh(
  id: AttachmentId,
  mats: WeaponMaterials,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const root = new THREE.Group();

  const puckBaseMat = track(
    new THREE.MeshLambertMaterial({ color: 0x262f3d, flatShading: true }),
  );
  const puckRimMat = track(
    new THREE.MeshLambertMaterial({ color: 0x94a3b8, flatShading: true }),
  );
  const base = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.056, 0.06, 0.018, 12)),
    puckBaseMat,
  );
  base.position.y = 0.009;
  const rim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.056, 0.0055, 6, 16)),
    puckRimMat,
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.018;
  root.add(base, rim);

  const model = new THREE.Group();
  model.position.y = 0.032;
  root.add(model);

  if (id === 'laser') {
    addBox(model, 0.032, 0.026, 0.066, mats.darkFrame, 0, 0.006, 0, track);
    addBox(model, 0.012, 0.012, 0.008, mats.laserLens, 0, 0.006, -0.036, track);
    addBox(model, 0.024, 0.008, 0.044, mats.steel, 0, -0.008, 0, track);
  } else if (id === 'reflex') {
    addBox(model, 0.052, 0.01, 0.052, mats.darkFrame, 0, -0.008, 0, track);
    addBox(model, 0.006, 0.042, 0.034, mats.darkFrame, -0.023, 0.016, 0, track);
    addBox(model, 0.006, 0.042, 0.034, mats.darkFrame, 0.023, 0.016, 0, track);
    addBox(model, 0.052, 0.006, 0.034, mats.darkFrame, 0, 0.037, 0, track);
    const lens = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.04, 0.034, 0.004)),
      mats.lensGlass,
    );
    lens.position.set(0, 0.016, 0);
    const dot = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.008, 0.008, 0.008)),
      mats.laserLens,
    );
    dot.position.set(0, 0.016, 0.004);
    model.add(lens, dot);
  } else if (id === 'barrel') {
    const tube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.013, 0.013, 0.088, 8)),
      mats.gunmetal,
    );
    tube.rotation.z = Math.PI / 2;
    tube.position.set(0, 0.01, 0);
    const collar = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 8)),
      mats.steel,
    );
    collar.rotation.z = Math.PI / 2;
    collar.position.set(-0.024, 0.01, 0);
    const tip = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.016, 0.016, 0.016, 8)),
      mats.darkFrame,
    );
    tip.rotation.z = Math.PI / 2;
    tip.position.set(0.036, 0.01, 0);
    model.add(tube, collar, tip);
  } else if (id === 'flashlight') {
    const body = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.016, 0.015, 0.068, 8)),
      mats.darkFrame,
    );
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.008;
    const bezel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.021, 0.016, 0.018, 8)),
      mats.steel,
    );
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(0, 0.008, -0.038);
    const lens = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.016, 0.016, 0.004, 8)),
      mats.flashLens,
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.008, -0.048);
    model.add(body, bezel, lens);
  } else if (id === 'bayonet') {
    addBox(model, 0.012, 0.016, 0.03, mats.olive, 0, 0.008, 0.026, track);
    addBox(model, 0.016, 0.034, 0.007, mats.darkFrame, 0, 0.01, 0.008, track);
    addBox(model, 0.006, 0.018, 0.068, mats.bladeSteel, 0, 0.01, -0.028, track);
    const tip = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.011, 0.024, 4)),
      mats.bladeSteel,
    );
    tip.rotation.x = -Math.PI / 2;
    tip.position.set(0, 0.01, -0.072);
    model.add(tip);
  } else {
    // quickMag flared funnel well
    addBox(model, 0.056, 0.022, 0.068, mats.quickMagTrim, 0, 0.012, 0, track);
    addBox(model, 0.068, 0.012, 0.08, mats.darkFrame, 0, -0.002, 0, track);
  }

  return root;
}

function buildBayonet(
  parent: THREE.Object3D,
  mats: WeaponMaterials,
  y: number,
  z: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
): { group: THREE.Group; tip: THREE.Object3D } {
  const group = new THREE.Group();
  group.position.set(0, y, z);
  group.visible = false;

  // Slim under-barrel rail lug + muzzle ring
  const lug = addBox(group, 0.016, 0.014, 0.036, mats.darkFrame, 0, 0.004, 0.01, track);
  lug.name = 'bayonetLug';
  const muzzleRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.015, 0.0032, 6, 12)),
    mats.darkFrame,
  );
  muzzleRing.position.set(0, 0.024, -0.012);
  group.add(muzzleRing);

  // Compact ribbed knife handle + slim flared crossguard
  addBox(group, 0.014, 0.018, 0.042, mats.olive, 0, -0.01, 0.01, track);
  addBox(group, 0.018, 0.048, 0.007, mats.darkFrame, 0, 0.004, -0.014, track);

  // Low-poly clip-point tactical blade (extruded 2D profile oriented vertically along -Z)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0.011); // top spine at guard
  bladeShape.lineTo(0.14, 0.011); // straight spine
  bladeShape.lineTo(0.195, -0.002); // clipped false edge down to sharp tip
  bladeShape.lineTo(0.155, -0.012); // belly curve back
  bladeShape.lineTo(0.0, -0.013); // main edge base
  bladeShape.closePath();

  const bladeGeo = track(
    new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.0042,
      bevelEnabled: true,
      bevelThickness: 0.0014,
      bevelSize: 0.0012,
      bevelSegments: 1,
    }),
  );
  bladeGeo.translate(0, 0, -0.0021);
  // Rotate so +X (blade length) points forward along -Z
  bladeGeo.rotateY(Math.PI / 2);

  const bladeMesh = new THREE.Mesh(bladeGeo, mats.bladeSteel);
  bladeMesh.position.set(0, -0.011, -0.018);
  group.add(bladeMesh);

  // Subtle dark fuller groove along spine for crisp silhouette read
  addBox(group, 0.0085, 0.0042, 0.098, mats.gunmetal, 0, -0.007, -0.078, track);

  const tip = new THREE.Object3D();
  tip.position.set(0, -0.013, -0.215);
  group.add(tip);
  parent.add(group);
  return { group, tip };
}

function buildQuickMagWell(
  magAnchor: THREE.Object3D,
  mats: WeaponMaterials,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(0, 0.024, 0);
  g.visible = false;
  // Flared amber/steel funnel skirt around the magwell entry
  const funnel = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.046, 0.018, 0.064)),
    mats.quickMagTrim,
  );
  funnel.position.set(0, 0.008, 0);
  const lip = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.056, 0.01, 0.074)),
    mats.darkFrame,
  );
  lip.position.set(0, -0.004, 0);
  g.add(funnel, lip);
  magAnchor.add(g);
  return g;
}

function buildMuzzleFlash(
  parent: THREE.Object3D,
  mats: WeaponMaterials,
  scale: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const flashGroup = new THREE.Group();
  flashGroup.visible = false;
  const cone = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.045 * scale, 0.14 * scale, 5)),
    mats.flashMat,
  );
  cone.rotation.x = -Math.PI / 2;
  cone.position.z = -0.05 * scale;
  flashGroup.add(cone);

  const crossGeo = track(new THREE.BoxGeometry(0.11 * scale, 0.024 * scale, 0.024 * scale));
  const c1 = new THREE.Mesh(crossGeo, mats.flashMat);
  const c2 = new THREE.Mesh(crossGeo, mats.flashMat);
  c2.rotation.z = Math.PI / 2;
  flashGroup.add(c1, c2);
  parent.add(flashGroup);
  return flashGroup;
}

export function buildWeaponRig(
  weaponId: WeaponId,
  mats: WeaponMaterials,
  track: <T extends { dispose: () => void }>(item: T) => T,
): WeaponRig {
  const root = new THREE.Group();
  const slideGroup = new THREE.Group();
  const extBarrelGroup = new THREE.Group();
  extBarrelGroup.visible = false;

  const magAnchor = new THREE.Object3D();
  const magWellPoint = new THREE.Object3D();

  let slideBaseZ = 0;
  let baseMuzzleZ = -0.15;
  let extBarrelMuzzleZ = -0.22;
  let muzzleY = 0.042;
  let laserOriginY = -0.012;
  let laserOriginZ = -0.1;
  let flashScale = 1.0;
  let reflexGroup: THREE.Group;
  let hideOnSightGroup: THREE.Group | null = null;
  let scopeObjective: THREE.Object3D | null = null;
  let scopeLensMat: THREE.MeshBasicMaterial | null = null;
  let cylinderGroup: THREE.Group | null = null;
  let barrelSpinGroup: THREE.Group | null = null;
  let laserModule: THREE.Group;
  let magRingRotX = Math.PI / 2;

  if (
    weaponId === 'knife' ||
    weaponId === 'spear' ||
    weaponId === 'sword' ||
    weaponId === 'chainsaw'
  ) {
    const emptyGroup = () => {
      const g = new THREE.Group();
      g.visible = false;
      return g;
    };
    const meleeTip = new THREE.Object3D();
    let meleeSpinGroup: THREE.Group | null = null;

    if (weaponId === 'knife') {
      // Tactical Combat Knife: wrapped grip, flared guard, chunky clip-point blade
      addBox(root, 0.024, 0.032, 0.115, mats.olive, 0, -0.008, 0.035, track, 0.08);
      addBox(root, 0.026, 0.012, 0.018, mats.darkFrame, 0, -0.012, 0.098, track); // pommel
      addBox(root, 0.028, 0.078, 0.012, mats.darkFrame, 0, 0.0, -0.026, track); // crossguard

      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, 0.02);
      bladeShape.lineTo(0.24, 0.02);
      bladeShape.lineTo(0.35, -0.004);
      bladeShape.lineTo(0.26, -0.026);
      bladeShape.lineTo(0, -0.026);
      bladeShape.closePath();
      const bladeGeo = track(
        new THREE.ExtrudeGeometry(bladeShape, {
          depth: 0.007,
          bevelEnabled: true,
          bevelThickness: 0.0025,
          bevelSize: 0.002,
          bevelSegments: 1,
        }),
      );
      bladeGeo.translate(0, 0, -0.0035);
      bladeGeo.rotateY(Math.PI / 2);
      const bladeMesh = new THREE.Mesh(bladeGeo, mats.bladeSteel);
      bladeMesh.position.set(0, 0.002, -0.032);
      root.add(bladeMesh);
      addBox(root, 0.013, 0.008, 0.18, mats.gunmetal, 0, 0.008, -0.14, track);
      meleeTip.position.set(0, -0.002, -0.39);
    } else if (weaponId === 'spear') {
      // Long Tactical Rail Spear: sturdy wooden shaft, steel socket collar, diamond spearhead
      const shaft = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.016, 0.019, 1.48, 7)),
        mats.wood,
      );
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(0, -0.01, -0.38);
      root.add(shaft);
      // Grip wrap bands
      addBox(root, 0.04, 0.04, 0.18, mats.darkFrame, 0, -0.01, 0.02, track);
      addBox(root, 0.038, 0.038, 0.04, mats.olive, 0, -0.01, -0.45, track);
      // Butt spike
      const butt = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.019, 0.11, 5)),
        mats.steel,
      );
      butt.rotation.x = Math.PI / 2;
      butt.position.set(0, -0.01, 0.4);
      root.add(butt);
      // Steel ferrule collar + cross lug
      const collar = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.024, 0.019, 0.11, 6)),
        mats.gunmetal,
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, -0.01, -1.14);
      root.add(collar);
      addBox(root, 0.09, 0.018, 0.024, mats.darkFrame, 0, -0.01, -1.19, track);
      // Wide leaf-shaped low-poly spearhead
      const spearHead = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.056, 0.42, 4)),
        mats.bladeSteel,
      );
      spearHead.rotation.x = -Math.PI / 2;
      spearHead.scale.set(0.32, 1.0, 1.0);
      spearHead.position.set(0, -0.01, -1.39);
      root.add(spearHead);
      meleeTip.position.set(0, -0.01, -1.61);
    } else if (weaponId === 'sword') {
      // Broad Sword: leather grip, heavy amber pommel, steel crossguard, wide beveled double-edge blade
      const grip = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.018, 0.021, 0.18, 6)),
        mats.wood,
      );
      grip.rotation.x = Math.PI / 2;
      grip.position.set(0, -0.008, 0.06);
      root.add(grip);
      const pommel = new THREE.Mesh(
        track(new THREE.OctahedronGeometry(0.032, 0)),
        mats.quickMagTrim,
      );
      pommel.position.set(0, -0.008, 0.165);
      root.add(pommel);
      addBox(root, 0.21, 0.024, 0.028, mats.darkFrame, 0, -0.008, -0.038, track);
      addBox(root, 0.032, 0.038, 0.034, mats.quickMagTrim, -0.105, -0.008, -0.038, track);
      addBox(root, 0.032, 0.038, 0.034, mats.quickMagTrim, 0.105, -0.008, -0.038, track);

      const swordShape = new THREE.Shape();
      swordShape.moveTo(0, 0.038);
      swordShape.lineTo(0.76, 0.03);
      swordShape.lineTo(0.95, 0);
      swordShape.lineTo(0.76, -0.03);
      swordShape.lineTo(0, -0.038);
      swordShape.closePath();
      const swordGeo = track(
        new THREE.ExtrudeGeometry(swordShape, {
          depth: 0.011,
          bevelEnabled: true,
          bevelThickness: 0.004,
          bevelSize: 0.003,
          bevelSegments: 1,
        }),
      );
      swordGeo.translate(0, 0, -0.0055);
      swordGeo.rotateY(Math.PI / 2);
      const swordMesh = new THREE.Mesh(swordGeo, mats.bladeSteel);
      swordMesh.position.set(0, -0.008, -0.05);
      root.add(swordMesh);
      // Central fuller ridge
      addBox(root, 0.021, 0.014, 0.62, mats.gunmetal, 0, -0.008, -0.39, track);
      meleeTip.position.set(0, -0.008, -1.01);
    } else {
      // Top-tier Chainsaw: chunky orange low-poly engine body, wrap handle, rear trigger grip, long steel bar & moving chain teeth
      const orangeBodyMat = track(
        new THREE.MeshLambertMaterial({ color: 0xea580c, flatShading: true }),
      );
      const chainSteelMat = track(
        new THREE.MeshLambertMaterial({ color: 0x0f172a, flatShading: true }),
      );
      const toothMat = track(
        new THREE.MeshLambertMaterial({ color: 0xe2e8f0, flatShading: true }),
      );
      // Engine casing
      addBox(root, 0.145, 0.155, 0.25, orangeBodyMat, 0, 0.02, -0.09, track);
      addBox(root, 0.152, 0.036, 0.26, mats.darkFrame, 0, -0.055, -0.09, track);
      // Cooling louver side plate + exhaust muffler
      addBox(root, 0.025, 0.09, 0.14, mats.darkFrame, 0.075, 0.028, -0.1, track);
      addBox(root, 0.03, 0.08, 0.11, mats.gunmetal, -0.08, 0.015, -0.12, track);
      // Rear grip + handguard + trigger
      addBox(root, 0.044, 0.05, 0.15, mats.darkFrame, 0, -0.01, 0.09, track);
      addBox(root, 0.052, 0.11, 0.025, mats.darkFrame, 0, 0.035, 0.155, track);
      addBox(root, 0.048, 0.024, 0.13, orangeBodyMat, 0, 0.095, 0.09, track);
      // Front wrap handle bar
      addBox(root, 0.19, 0.022, 0.022, mats.darkFrame, 0, 0.13, -0.08, track);
      addBox(root, 0.022, 0.12, 0.022, mats.darkFrame, -0.085, 0.07, -0.08, track);
      addBox(root, 0.022, 0.12, 0.022, mats.darkFrame, 0.085, 0.07, -0.08, track);
      // Kickback shield
      addBox(root, 0.11, 0.095, 0.018, orangeBodyMat, 0, 0.095, -0.19, track);
      // Fuel cap & pull-start accent
      const cap = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 6)),
        mats.quickMagTrim,
      );
      cap.position.set(-0.04, 0.102, -0.02);
      root.add(cap);

      // Steel guide bar extending straight forward (-Z)
      addBox(root, 0.018, 0.095, 0.64, mats.bladeSteel, 0, 0.005, -0.52, track);
      // Rounded bar nose
      const nose = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 8)),
        mats.bladeSteel,
      );
      nose.rotation.z = Math.PI / 2;
      nose.position.set(0, 0.005, -0.84);
      root.add(nose);
      // Black chain track rail
      addBox(root, 0.024, 0.016, 0.64, chainSteelMat, 0, 0.056, -0.52, track);
      addBox(root, 0.024, 0.016, 0.64, chainSteelMat, 0, -0.046, -0.52, track);

      // Moving chain teeth group (driven along a closed bar+tip loop in weapons.update)
      meleeSpinGroup = new THREE.Group();
      const toothGeo = track(new THREE.BoxGeometry(0.026, 0.018, 0.024));
      const toothCount = 20;
      const zBack = -0.21;
      const zTip = -0.84;
      const yMid = 0.005;
      const barLen = zBack - zTip;
      const r = 0.063;
      const arcLen = Math.PI * r;
      const perim = 2 * barLen + 2 * arcLen;
      const step = perim / toothCount;
      for (let i = 0; i < toothCount; i++) {
        const tooth = new THREE.Mesh(toothGeo, toothMat);
        const s = i * step;
        if (s < barLen) {
          tooth.position.set(0, yMid - r, zBack - s);
        } else if (s < barLen + arcLen) {
          const a = -Math.PI / 2 + ((s - barLen) / arcLen) * Math.PI;
          tooth.position.set(0, yMid + Math.sin(a) * r, zTip - Math.cos(a) * r);
          tooth.rotation.x = a + Math.PI / 2;
        } else if (s < 2 * barLen + arcLen) {
          const d = s - (barLen + arcLen);
          tooth.position.set(0, yMid + r, zTip + d);
        } else {
          const a = Math.PI / 2 + ((s - (2 * barLen + arcLen)) / arcLen) * Math.PI;
          tooth.position.set(0, yMid + Math.sin(a) * r, zBack - Math.cos(a) * r);
          tooth.rotation.x = a + Math.PI / 2;
        }
        meleeSpinGroup.add(tooth);
      }
      meleeSpinGroup.userData.chainPhase = 0;
      root.add(meleeSpinGroup);

      meleeTip.position.set(0, 0.005, -0.89);
    }

    root.add(meleeTip);
    const dummyMuzzle = new THREE.Object3D();
    dummyMuzzle.position.copy(meleeTip.position);
    root.add(dummyMuzzle);
    const dummyMagRing = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.001, 0.001, 0.001)),
      track(new THREE.MeshBasicMaterial({ visible: false })),
    );
    const dummyLaserMat = track(
      new THREE.MeshBasicMaterial({ color: 0xef4444, visible: false }),
    );
    const dummyLaserDotMat = track(
      new THREE.MeshBasicMaterial({ color: 0xff5555, visible: false }),
    );
    const dummyLaser = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.001, 0.001, 0.001)),
      dummyLaserMat,
    );
    dummyLaser.visible = false;
    const dummyDot = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.001, 0.001, 0.001)),
      dummyLaserDotMat,
    );
    dummyDot.visible = false;
    const dummyMagWellMat = track(
      new THREE.MeshBasicMaterial({ color: 0x34d399, visible: false }),
    );

    return {
      weaponId,
      root,
      slideGroup,
      cylinderGroup: null,
      barrelSpinGroup: meleeSpinGroup,
      slideBaseZ: 0,
      muzzlePoint: dummyMuzzle,
      baseMuzzleZ: meleeTip.position.z,
      extBarrelMuzzleZ: meleeTip.position.z,
      extBarrelGroup,
      magAnchor,
      magWellPoint,
      magWellRing: dummyMagRing,
      magWellMat: dummyMagWellMat,
      reflexGroup: emptyGroup(),
      hideOnSightGroup: null,
      scopeObjective: null,
      scopeLensMat: null,
      laserModule: emptyGroup(),
      flashlightGroup: emptyGroup(),
      flashConeMesh: null,
      bayonetGroup: emptyGroup(),
      bayonetBaseZ: 0,
      bayonetTip: meleeTip,
      quickMagGroup: emptyGroup(),
      flashGroup: emptyGroup(),
      laserBeam: dummyLaser,
      laserMat: dummyLaserMat,
      laserDot: dummyDot,
      laserDotMat: dummyLaserDotMat,
      laserOriginY: 0,
      laserOriginZ: 0,
      recoilKick: 0,
      slideKick: 0,
      jabKick: 0,
      spinSpeed: 0,
      flashTimer: 0,
    };
  }

  if (weaponId === 'pistol') {
    addBox(root, 0.032, 0.1, 0.044, mats.wood, 0, -0.045, 0.035, track, 0.22);
    addBox(root, 0.034, 0.03, 0.175, mats.darkFrame, 0, 0.012, -0.032, track);
    addBox(root, 0.016, 0.028, 0.045, mats.darkFrame, 0, -0.015, -0.012, track);

    slideBaseZ = -0.034;
    slideGroup.position.set(0, 0.042, slideBaseZ);
    root.add(slideGroup);
    addBox(slideGroup, 0.036, 0.036, 0.185, mats.steel, 0, 0, 0, track);
    addBox(slideGroup, 0.008, 0.01, 0.012, mats.sightCyan, 0, 0.022, -0.082, track);
    addBox(slideGroup, 0.022, 0.01, 0.012, mats.steel, 0, 0.022, 0.082, track);

    reflexGroup = buildReflexSight(slideGroup, mats, 0, 0.022, 0.015, track);
    laserModule = buildLaserModule(root, mats, 0, -0.012, -0.072, track);
    laserOriginY = -0.012;
    laserOriginZ = -0.1;

    // Extended barrel sleeve
    const extTube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.011, 0.011, 0.095, 8)),
      mats.darkFrame,
    );
    extTube.rotation.x = Math.PI / 2;
    extTube.position.set(0, 0.042, -0.17);
    extBarrelGroup.add(extTube);
    root.add(extBarrelGroup);

    muzzleY = 0.042;
    baseMuzzleZ = -0.145;
    extBarrelMuzzleZ = -0.22;
    flashScale = 0.9;

    magAnchor.position.set(0, -0.056, 0.037);
    magAnchor.rotation.x = 0.22;
    magWellPoint.position.set(0, -0.102, 0.048);
    magRingRotX = Math.PI / 2 + 0.22;
  } else if (weaponId === 'revolver') {
    // Classic 6-shot heavy Revolver: curved wood grip, exposed rotating cylinder, long ribbed barrel, sight-only
    addBox(root, 0.03, 0.108, 0.046, mats.wood, 0, -0.048, 0.044, track, 0.3);
    addBox(root, 0.026, 0.018, 0.042, mats.wood, 0, -0.095, 0.056, track, 0.3); // flared butt
    // Frame window enclosing the cylinder
    addBox(root, 0.032, 0.022, 0.125, mats.darkFrame, 0, -0.008, -0.028, track); // lower frame
    addBox(root, 0.028, 0.014, 0.115, mats.darkFrame, 0, 0.06, -0.026, track); // top strap
    addBox(root, 0.032, 0.056, 0.032, mats.darkFrame, 0, 0.026, 0.024, track); // breech shield
    addBox(root, 0.032, 0.056, 0.022, mats.darkFrame, 0, 0.026, -0.082, track); // barrel lug
    addBox(root, 0.016, 0.026, 0.044, mats.darkFrame, 0, -0.024, -0.016, track); // trigger guard

    // Exposed rotating 6-chamber cylinder drum
    cylinderGroup = new THREE.Group();
    cylinderGroup.position.set(0, 0.026, -0.031);
    const drum = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.025, 0.025, 0.052, 6)),
      mats.steel,
    );
    drum.rotation.x = Math.PI / 2;
    cylinderGroup.add(drum);
    const rim = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0265, 0.0265, 0.008, 6)),
      mats.darkFrame,
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.z = 0.022;
    cylinderGroup.add(rim);
    // Brass cartridge rims visible from behind for quick diegetic read
    const brassCapGeo = track(new THREE.CylinderGeometry(0.0052, 0.0052, 0.006, 6));
    for (let ci = 0; ci < 6; ci++) {
      const a = (ci / 6) * Math.PI * 2;
      const cap = new THREE.Mesh(brassCapGeo, mats.quickMagTrim);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(Math.cos(a) * 0.013, Math.sin(a) * 0.013, 0.026);
      cylinderGroup.add(cap);
    }
    root.add(cylinderGroup);

    // Long heavy steel barrel + under-barrel ejector rod + top vent rib
    const revBarrel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0135, 0.0145, 0.165, 8)),
      mats.steel,
    );
    revBarrel.rotation.x = Math.PI / 2;
    revBarrel.position.set(0, 0.044, -0.17);
    root.add(revBarrel);
    const ejectorRod = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.007, 0.007, 0.11, 6)),
      mats.gunmetal,
    );
    ejectorRod.rotation.x = Math.PI / 2;
    ejectorRod.position.set(0, 0.022, -0.142);
    root.add(ejectorRod);
    addBox(root, 0.014, 0.01, 0.16, mats.darkFrame, 0, 0.059, -0.168, track); // top rib
    addBox(root, 0.007, 0.014, 0.016, mats.sightCyan, 0, 0.07, -0.238, track); // front sight blade

    // Cocking hammer pivoting via slideGroup for crisp visual kick
    slideBaseZ = 0.036;
    slideGroup.position.set(0, 0.056, slideBaseZ);
    root.add(slideGroup);
    addBox(slideGroup, 0.012, 0.024, 0.018, mats.steel, 0, 0.006, 0.008, track, -0.5);

    // Reflex Sight only (other attachments disabled in config/weapons)
    reflexGroup = buildReflexSight(root, mats, 0, 0.068, -0.02, track);
    laserModule = new THREE.Group();
    laserModule.visible = false;
    root.add(laserModule);

    muzzleY = 0.044;
    baseMuzzleZ = -0.258;
    extBarrelMuzzleZ = -0.258;
    flashScale = 1.25;

    magAnchor.position.set(0, 0, 0);
    magWellPoint.position.set(0, 0, 0);
  } else if (weaponId === 'smg') {
    // Compact stamped SMG with vertical forward magwell
    addBox(root, 0.032, 0.095, 0.042, mats.darkFrame, 0, -0.048, 0.04, track, 0.2);
    addBox(root, 0.042, 0.068, 0.22, mats.gunmetal, 0, 0.022, -0.04, track);
    addBox(root, 0.038, 0.024, 0.09, mats.darkFrame, 0, -0.008, -0.095, track); // handguard/magwell collar
    // Folded wire stock bars
    addBox(root, 0.01, 0.01, 0.14, mats.steel, 0.026, 0.035, 0.11, track);
    addBox(root, 0.028, 0.058, 0.014, mats.darkFrame, 0, 0.018, 0.155, track);
    // Short barrel + shroud
    const barrel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 8)),
      mats.darkFrame,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, -0.195);
    root.add(barrel);

    slideBaseZ = -0.06;
    slideGroup.position.set(0, 0.04, slideBaseZ);
    root.add(slideGroup);
    addBox(slideGroup, 0.018, 0.012, 0.028, mats.steel, -0.028, 0, 0, track); // side charging knob

    addBox(root, 0.008, 0.014, 0.012, mats.sightCyan, 0, 0.062, -0.13, track);
    reflexGroup = buildReflexSight(root, mats, 0, 0.06, 0.0, track);
    laserModule = buildLaserModule(root, mats, 0.03, 0.012, -0.135, track);
    laserOriginY = 0.012;
    laserOriginZ = -0.165;

    const extTube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.015, 0.015, 0.11, 8)),
      mats.darkFrame,
    );
    extTube.rotation.x = Math.PI / 2;
    extTube.position.set(0, 0.03, -0.28);
    extBarrelGroup.add(extTube);
    root.add(extBarrelGroup);

    muzzleY = 0.03;
    baseMuzzleZ = -0.255;
    extBarrelMuzzleZ = -0.345;
    flashScale = 0.95;

    magAnchor.position.set(0, -0.056, -0.095);
    magWellPoint.position.set(0, -0.105, -0.095);
  } else if (weaponId === 'carbine') {
    // Sleek Tactical 3-Round Burst Carbine with angled foregrip & vented shroud
    addBox(root, 0.032, 0.096, 0.042, mats.darkFrame, 0, -0.048, 0.042, track, 0.22);
    // Compact collapsible stock
    addBox(root, 0.014, 0.014, 0.16, mats.steel, 0, 0.022, 0.16, track);
    addBox(root, 0.036, 0.088, 0.024, mats.darkFrame, 0, 0.004, 0.24, track);
    // Slim angular receiver & full top rail
    addBox(root, 0.042, 0.064, 0.22, mats.gunmetal, 0, 0.024, -0.04, track);
    addBox(root, 0.026, 0.01, 0.26, mats.steel, 0, 0.061, -0.06, track);
    // Vented short forend + angled foregrip
    addBox(root, 0.042, 0.044, 0.16, mats.darkFrame, 0, 0.026, -0.215, track);
    addBox(root, 0.026, 0.056, 0.03, mats.olive, 0, -0.018, -0.205, track, -0.35);
    // Medium precision barrel + flash hider
    const barrel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 8)),
      mats.steel,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, -0.34);
    root.add(barrel);
    addBox(root, 0.02, 0.02, 0.034, mats.darkFrame, 0, 0.032, -0.405, track);

    slideBaseZ = -0.03;
    slideGroup.position.set(0, 0.038, slideBaseZ);
    root.add(slideGroup);
    addBox(slideGroup, 0.014, 0.012, 0.038, mats.steel, 0.026, 0, 0, track);

    reflexGroup = buildReflexSight(root, mats, 0, 0.066, -0.02, track);
    laserModule = buildLaserModule(root, mats, 0.028, 0.018, -0.23, track);
    laserOriginY = 0.018;
    laserOriginZ = -0.26;

    const extTube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.014, 0.013, 0.12, 8)),
      mats.darkFrame,
    );
    extTube.rotation.x = Math.PI / 2;
    extTube.position.set(0, 0.032, -0.46);
    extBarrelGroup.add(extTube);
    root.add(extBarrelGroup);

    muzzleY = 0.032;
    baseMuzzleZ = -0.43;
    extBarrelMuzzleZ = -0.53;
    flashScale = 1.05;

    magAnchor.position.set(0, -0.06, -0.088);
    magAnchor.rotation.x = 0.06;
    magWellPoint.position.set(0, -0.106, -0.09);
    magRingRotX = Math.PI / 2 + 0.06;
  } else if (weaponId === 'rifle') {
    // Balanced Assault Rifle
    addBox(root, 0.032, 0.098, 0.042, mats.darkFrame, 0, -0.048, 0.042, track, 0.22);
    // Buttstock
    addBox(root, 0.036, 0.065, 0.17, mats.gunmetal, 0, 0.008, 0.17, track);
    addBox(root, 0.038, 0.095, 0.022, mats.darkFrame, 0, 0.0, 0.255, track);
    // Receiver & top rail
    addBox(root, 0.044, 0.066, 0.22, mats.gunmetal, 0, 0.022, -0.035, track);
    addBox(root, 0.024, 0.012, 0.22, mats.steel, 0, 0.06, -0.035, track);
    // Forend handguard
    addBox(root, 0.04, 0.048, 0.19, mats.olive, 0, 0.026, -0.225, track);
    // Barrel
    const barrel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.01, 0.01, 0.15, 8)),
      mats.steel,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, -0.365);
    root.add(barrel);
    addBox(root, 0.01, 0.028, 0.012, mats.darkFrame, 0, 0.052, -0.33, track); // front post

    slideBaseZ = -0.025;
    slideGroup.position.set(0, 0.036, slideBaseZ);
    root.add(slideGroup);
    addBox(slideGroup, 0.012, 0.012, 0.045, mats.steel, 0.026, 0, 0, track);

    reflexGroup = buildReflexSight(root, mats, 0, 0.068, -0.02, track);
    laserModule = buildLaserModule(root, mats, 0, -0.008, -0.255, track);
    laserOriginY = -0.008;
    laserOriginZ = -0.285;

    const extTube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.014, 0.013, 0.13, 8)),
      mats.darkFrame,
    );
    extTube.rotation.x = Math.PI / 2;
    extTube.position.set(0, 0.032, -0.475);
    extBarrelGroup.add(extTube);
    root.add(extBarrelGroup);

    muzzleY = 0.032;
    baseMuzzleZ = -0.445;
    extBarrelMuzzleZ = -0.55;
    flashScale = 1.15;

    magAnchor.position.set(0, -0.062, -0.088);
    magAnchor.rotation.x = 0.08;
    magWellPoint.position.set(0, -0.108, -0.09);
    magRingRotX = Math.PI / 2 + 0.08;
  } else if (weaponId === 'lmg') {
    // Heavy Squad LMG with carry handle & folded bipod
    addBox(root, 0.036, 0.102, 0.045, mats.darkFrame, 0, -0.05, 0.045, track, 0.22);
    // Heavy stock
    addBox(root, 0.048, 0.084, 0.19, mats.wood, 0, 0.004, 0.185, track);
    // Bulky wide receiver
    addBox(root, 0.064, 0.082, 0.26, mats.gunmetal, 0, 0.026, -0.04, track);
    // Top carry handle (hidden automatically when a Reflex Sight is attached)
    hideOnSightGroup = new THREE.Group();
    addBox(hideOnSightGroup, 0.016, 0.03, 0.018, mats.darkFrame, 0, 0.082, -0.01, track);
    addBox(hideOnSightGroup, 0.016, 0.03, 0.018, mats.darkFrame, 0, 0.082, -0.11, track);
    addBox(hideOnSightGroup, 0.022, 0.016, 0.125, mats.darkFrame, 0, 0.098, -0.06, track);
    root.add(hideOnSightGroup);
    // Perforated barrel shroud
    addBox(root, 0.052, 0.056, 0.24, mats.darkFrame, 0, 0.028, -0.26, track);
    // Heavy barrel + folded bipod legs underneath
    const barrel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 8)),
      mats.steel,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, -0.43);
    root.add(barrel);
    addBox(root, 0.01, 0.012, 0.18, mats.darkFrame, -0.022, -0.012, -0.32, track);
    addBox(root, 0.01, 0.012, 0.18, mats.darkFrame, 0.022, -0.012, -0.32, track);

    slideBaseZ = -0.05;
    slideGroup.position.set(0, 0.04, slideBaseZ);
    root.add(slideGroup);
    addBox(slideGroup, 0.016, 0.014, 0.045, mats.steel, 0.038, 0, 0, track);

    reflexGroup = buildReflexSight(root, mats, 0, 0.07, -0.04, track);
    laserModule = buildLaserModule(root, mats, 0.038, 0.024, -0.31, track);
    laserOriginY = 0.024;
    laserOriginZ = -0.34;

    const extTube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.02, 0.018, 0.14, 8)),
      mats.darkFrame,
    );
    extTube.rotation.x = Math.PI / 2;
    extTube.position.set(0, 0.03, -0.55);
    extBarrelGroup.add(extTube);
    root.add(extBarrelGroup);

    muzzleY = 0.03;
    baseMuzzleZ = -0.51;
    extBarrelMuzzleZ = -0.63;
    flashScale = 1.45;

    magAnchor.position.set(0, -0.068, -0.088);
    magWellPoint.position.set(0, -0.118, -0.088);
  } else if (weaponId === 'minigun') {
    // Rotary 6-Barrel Minigun: heavy drive housing, carry handle, side feed chute, spinning barrels
    addBox(root, 0.038, 0.098, 0.048, mats.darkFrame, 0, -0.052, 0.052, track, 0.16);
    // Heavy rotary breech housing & rear spade bumper
    addBox(root, 0.105, 0.11, 0.24, mats.darkFrame, 0, 0.025, -0.02, track);
    addBox(root, 0.082, 0.09, 0.065, mats.gunmetal, 0, 0.025, 0.125, track);
    // Side electric drive motor cylinder
    const motor = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.032, 0.032, 0.15, 8)),
      mats.olive,
    );
    motor.rotation.x = Math.PI / 2;
    motor.position.set(-0.066, 0.064, -0.01);
    root.add(motor);
    // Ammo feed chute collar on underside
    addBox(root, 0.062, 0.042, 0.092, mats.olive, 0, -0.04, -0.085, track);
    // Top carry handle / rail loop
    addBox(root, 0.022, 0.038, 0.018, mats.steel, 0, 0.098, 0.035, track);
    addBox(root, 0.022, 0.038, 0.018, mats.steel, 0, 0.098, -0.115, track);
    addBox(root, 0.028, 0.018, 0.17, mats.darkFrame, 0, 0.118, -0.04, track);
    // Front barrel shroud collar
    const shroud = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.056, 0.058, 0.06, 10)),
      mats.gunmetal,
    );
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.025, -0.16);
    root.add(shroud);

    // Spinning 6-barrel cluster (aligned along -Z axis at y = 0.025)
    barrelSpinGroup = new THREE.Group();
    barrelSpinGroup.position.set(0, 0.025, 0);
    root.add(barrelSpinGroup);

    const barrelCount = 6;
    const barrelRingR = 0.032;
    const barrelGeo = track(new THREE.CylinderGeometry(0.0085, 0.0085, 0.42, 6));
    const extTubeGeo = track(new THREE.CylinderGeometry(0.01, 0.0095, 0.145, 6));
    for (let i = 0; i < barrelCount; i++) {
      const a = (i / barrelCount) * Math.PI * 2;
      const bx = Math.cos(a) * barrelRingR;
      const by = Math.sin(a) * barrelRingR;
      const b = new THREE.Mesh(barrelGeo, mats.steel);
      b.rotation.x = Math.PI / 2;
      b.position.set(bx, by, -0.36);
      barrelSpinGroup.add(b);

      // Extended barrel attachment lengthens ALL 6 minigun barrels & spins with them!
      const extB = new THREE.Mesh(extTubeGeo, mats.darkFrame);
      extB.rotation.x = Math.PI / 2;
      extB.position.set(bx, by, -0.642);
      extBarrelGroup.add(extB);
    }
    // Two perforated barrel spacer rings + center spindle
    const spacerGeo = track(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 10));
    const midSpacer = new THREE.Mesh(spacerGeo, mats.darkFrame);
    midSpacer.rotation.x = Math.PI / 2;
    midSpacer.position.set(0, 0, -0.34);
    const tipSpacer = new THREE.Mesh(spacerGeo, mats.darkFrame);
    tipSpacer.rotation.x = Math.PI / 2;
    tipSpacer.position.set(0, 0, -0.545);
    const extTipSpacer = new THREE.Mesh(spacerGeo, mats.gunmetal);
    extTipSpacer.rotation.x = Math.PI / 2;
    extTipSpacer.position.set(0, 0, -0.695);
    extBarrelGroup.add(extTipSpacer);
    const spindle = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 6)),
      mats.darkFrame,
    );
    spindle.rotation.x = Math.PI / 2;
    spindle.position.set(0, 0, -0.36);
    barrelSpinGroup.add(midSpacer, tipSpacer, spindle);
    barrelSpinGroup.add(extBarrelGroup);

    slideBaseZ = -0.02;
    slideGroup.position.set(0, 0.025, slideBaseZ);
    root.add(slideGroup);

    reflexGroup = buildReflexSight(root, mats, 0, 0.132, -0.04, track);
    laserModule = buildLaserModule(root, mats, 0.062, 0.045, -0.145, track);
    laserOriginY = 0.045;
    laserOriginZ = -0.175;

    muzzleY = 0.025;
    baseMuzzleZ = -0.58;
    extBarrelMuzzleZ = -0.725;
    flashScale = 1.6;

    magAnchor.position.set(0, -0.088, -0.085);
    magWellPoint.position.set(0, -0.138, -0.085);
  } else if (weaponId === 'sniper') {
    // Precision Bolt-Action Sniper Rifle with long barrel & tube scope
    addBox(root, 0.032, 0.092, 0.044, mats.wood, 0, -0.045, 0.045, track, 0.2);
    // Cheek-rest stock + long chassis
    addBox(root, 0.04, 0.062, 0.26, mats.wood, 0, 0.002, 0.18, track);
    addBox(root, 0.034, 0.022, 0.1, mats.darkFrame, 0, 0.042, 0.21, track);
    addBox(root, 0.042, 0.056, 0.34, mats.olive, 0, 0.014, -0.08, track);
    // Very long fluted precision barrel
    const barrel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.01, 0.012, 0.44, 8)),
      mats.steel,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.034, -0.44);
    root.add(barrel);
    // Muzzle brake
    addBox(root, 0.024, 0.024, 0.045, mats.darkFrame, 0, 0.034, -0.65, track);

    // Twin scope mounting rings (always visible, enlarged for clear sight picture)
    addBox(root, 0.03, 0.026, 0.018, mats.darkFrame, 0, 0.058, 0.02, track);
    addBox(root, 0.03, 0.026, 0.018, mats.darkFrame, 0, 0.058, -0.11, track);

    // Default hollow scope-shaped tube with front & rear alignment reticles (no render target!)
    hideOnSightGroup = new THREE.Group();
    const defaultTube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.031, 0.031, 0.24, 16, 1, true)),
      mats.scopeHollow,
    );
    defaultTube.rotation.x = Math.PI / 2;
    defaultTube.position.set(0, 0.098, -0.045);
    hideOnSightGroup.add(defaultTube);
    const defaultRingGeo = track(new THREE.RingGeometry(0.0285, 0.0365, 18));
    const defFrontBezel = new THREE.Mesh(defaultRingGeo, mats.scopeHollow);
    defFrontBezel.position.set(0, 0.098, -0.165);
    const defRearBezel = new THREE.Mesh(defaultRingGeo, mats.scopeHollow);
    defRearBezel.position.set(0, 0.098, 0.075);
    hideOnSightGroup.add(defFrontBezel, defRearBezel);

    // Front reticle (small bright inner ring + fine crosshair + center tip dot)
    const frontRetMat = track(
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, fog: false, side: THREE.DoubleSide }),
    );
    const frontRetRing = new THREE.Mesh(
      track(new THREE.RingGeometry(0.0085, 0.0108, 16)),
      frontRetMat,
    );
    frontRetRing.position.set(0, 0.098, -0.158);
    hideOnSightGroup.add(frontRetRing);
    addBox(hideOnSightGroup, 0.016, 0.0014, 0.0012, frontRetMat, -0.018, 0.098, -0.158, track);
    addBox(hideOnSightGroup, 0.016, 0.0014, 0.0012, frontRetMat, 0.018, 0.098, -0.158, track);
    addBox(hideOnSightGroup, 0.0014, 0.016, 0.0012, frontRetMat, 0, 0.116, -0.158, track);
    addBox(hideOnSightGroup, 0.0014, 0.016, 0.0012, frontRetMat, 0, 0.08, -0.158, track);
    addBox(hideOnSightGroup, 0.0028, 0.0028, 0.0014, mats.sightCyan, 0, 0.098, -0.158, track);

    // Rear reticle (larger outer alignment ring + dark notches + crisp amber dot)
    const rearRetMat = track(
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, fog: false, side: THREE.DoubleSide }),
    );
    const rearRetRing = new THREE.Mesh(
      track(new THREE.RingGeometry(0.0175, 0.0205, 18)),
      rearRetMat,
    );
    rearRetRing.position.set(0, 0.098, 0.068);
    hideOnSightGroup.add(rearRetRing);
    addBox(hideOnSightGroup, 0.009, 0.0018, 0.0014, rearRetMat, -0.024, 0.098, 0.068, track);
    addBox(hideOnSightGroup, 0.009, 0.0018, 0.0014, rearRetMat, 0.024, 0.098, 0.068, track);
    addBox(hideOnSightGroup, 0.0018, 0.009, 0.0014, rearRetMat, 0, 0.122, 0.068, track);
    addBox(hideOnSightGroup, 0.0018, 0.009, 0.0014, rearRetMat, 0, 0.074, 0.068, track);
    root.add(hideOnSightGroup);

    // Upgraded 4x Black-&-White Thermal IR Monitor Scope (shown once Sight Upgrade is bought!)
    reflexGroup = new THREE.Group();
    reflexGroup.visible = false;
    const openTube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.036, 0.036, 0.24, 16, 1, true)),
      mats.scopeHollow,
    );
    openTube.rotation.x = Math.PI / 2;
    openTube.position.set(0, 0.098, -0.045);
    reflexGroup.add(openTube);
    const ringGeo = track(new THREE.RingGeometry(0.033, 0.0415, 18));
    const frontBezel = new THREE.Mesh(ringGeo, mats.scopeHollow);
    frontBezel.position.set(0, 0.098, -0.165);
    const rearBezel = new THREE.Mesh(ringGeo, mats.scopeHollow);
    rearBezel.position.set(0, 0.098, 0.075);
    reflexGroup.add(frontBezel, rearBezel);

    // Objective camera anchor at front of scope pointing down barrel (-Z)
    scopeObjective = new THREE.Object3D();
    scopeObjective.position.set(0, 0.098, -0.176);
    reflexGroup.add(scopeObjective);

    // Rear circular B&W thermal IR lens (receives shared 192x192 IR render target)
    scopeLensMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x11151b,
        fog: false,
      }),
    );
    const rearLens = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.0335, 22)),
      scopeLensMat,
    );
    rearLens.position.set(0, 0.098, 0.0715);
    reflexGroup.add(rearLens);

    // Crisp thermal crosshair + tiny red center dot on top of rear IR monitor
    const scopeCrossMat = track(
      new THREE.MeshBasicMaterial({ color: 0x1f2937, fog: false }),
    );
    const scopeDotMat = track(
      new THREE.MeshBasicMaterial({ color: 0xff2e2e, fog: false }),
    );
    addBox(reflexGroup, 0.064, 0.0009, 0.0008, scopeCrossMat, 0, 0.098, 0.0732, track);
    addBox(reflexGroup, 0.0009, 0.064, 0.0008, scopeCrossMat, 0, 0.098, 0.0732, track);
    addBox(reflexGroup, 0.0028, 0.0028, 0.001, scopeDotMat, 0, 0.098, 0.0736, track);
    root.add(reflexGroup);

    // Reciprocating bolt handle on right side
    slideBaseZ = 0.01;
    slideGroup.position.set(0.024, 0.034, slideBaseZ);
    root.add(slideGroup);
    addBox(slideGroup, 0.026, 0.01, 0.012, mats.steel, 0.012, -0.004, 0, track);
    const boltKnob = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.016, 0.016, 0.016)),
      mats.darkFrame,
    );
    boltKnob.position.set(0.028, -0.004, 0);
    slideGroup.add(boltKnob);

    laserModule = buildLaserModule(root, mats, 0, -0.018, -0.22, track);
    laserOriginY = -0.018;
    laserOriginZ = -0.25;

    const extTube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.016, 0.015, 0.18, 8)),
      mats.darkFrame,
    );
    extTube.rotation.x = Math.PI / 2;
    extTube.position.set(0, 0.034, -0.74);
    extBarrelGroup.add(extTube);
    root.add(extBarrelGroup);

    muzzleY = 0.034;
    baseMuzzleZ = -0.68;
    extBarrelMuzzleZ = -0.84;
    flashScale = 1.65;

    magAnchor.position.set(0, -0.06, -0.068);
    magWellPoint.position.set(0, -0.106, -0.068);
  } else {
    // Mag-Fed Tactical Combat Shotgun (Saiga-12 / Vepr-12 silhouette so clips & drums look natural!)
    addBox(root, 0.036, 0.098, 0.044, mats.darkFrame, 0, -0.048, 0.045, track, 0.22);
    // Solid tactical stock
    addBox(root, 0.044, 0.072, 0.175, mats.darkFrame, 0, 0.004, 0.165, track);
    addBox(root, 0.046, 0.102, 0.022, mats.gunmetal, 0, -0.002, 0.255, track);
    // Wide boxy flat-sided shotgun receiver (sized to hold box/drum mags cleanly)
    addBox(root, 0.056, 0.074, 0.24, mats.gunmetal, 0, 0.024, -0.04, track);
    // Full top rail
    addBox(root, 0.026, 0.012, 0.34, mats.steel, 0, 0.066, -0.1, track);
    // Wide flared magwell collar right in front of trigger guard
    addBox(root, 0.052, 0.036, 0.088, mats.darkFrame, 0, -0.018, -0.095, track);
    // Thick ribbed forend shroud (distinct chunky shotgun look)
    addBox(root, 0.052, 0.058, 0.2, mats.darkFrame, 0, 0.02, -0.255, track);
    addBox(root, 0.058, 0.014, 0.16, mats.wood, 0, -0.004, -0.25, track); // grip strip
    // Wide large-bore barrel + heavy choked muzzle brake
    const barrel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.019, 0.019, 0.16, 8)),
      mats.steel,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, -0.39);
    root.add(barrel);
    addBox(root, 0.032, 0.032, 0.042, mats.darkFrame, 0, 0.032, -0.455, track);

    // Reciprocating chunky bolt / pump handle
    slideBaseZ = -0.055;
    slideGroup.position.set(0, 0.034, slideBaseZ);
    root.add(slideGroup);
    addBox(slideGroup, 0.018, 0.014, 0.048, mats.steel, 0.035, 0, 0, track);

    reflexGroup = buildReflexSight(root, mats, 0, 0.072, -0.02, track);
    laserModule = buildLaserModule(root, mats, 0.034, 0.018, -0.295, track);
    laserOriginY = 0.018;
    laserOriginZ = -0.325;

    const extTube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.023, 0.021, 0.12, 8)),
      mats.darkFrame,
    );
    extTube.rotation.x = Math.PI / 2;
    extTube.position.set(0, 0.032, -0.515);
    extBarrelGroup.add(extTube);
    root.add(extBarrelGroup);

    muzzleY = 0.032;
    baseMuzzleZ = -0.48;
    extBarrelMuzzleZ = -0.585;
    flashScale = 1.75;

    magAnchor.position.set(0, -0.068, -0.095);
    magAnchor.rotation.x = 0.04;
    magWellPoint.position.set(0, -0.118, -0.095);
    magRingRotX = Math.PI / 2 + 0.04;
  }

  root.add(magAnchor);
  root.add(magWellPoint);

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
  magWellRing.rotation.x = magRingRotX;
  magWellRing.visible = false;
  magWellPoint.add(magWellRing);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, muzzleY, baseMuzzleZ);
  root.add(muzzlePoint);

  // Flashlight mounted neatly opposite laser side near front rail
  const flashlightX = weaponId === 'pistol' ? -0.028 : -0.036;
  const flashlightY = weaponId === 'pistol' ? -0.008 : muzzleY - 0.006;
  const flashlightZ = baseMuzzleZ + (weaponId === 'pistol' ? 0.06 : 0.16);
  const { group: flashlightGroup, cone: flashConeMesh } = buildFlashlightModule(
    root,
    mats,
    flashlightX,
    flashlightY,
    flashlightZ,
    track,
  );

  // Tactical Bayonet mounted underneath muzzle
  const bayonetBaseZ = baseMuzzleZ + 0.025;
  const { group: bayonetGroup, tip: bayonetTip } = buildBayonet(
    root,
    mats,
    muzzleY - 0.024,
    bayonetBaseZ,
    track,
  );

  // Quick-Eject Flared Mag Well collar around the magazine entry
  const quickMagGroup = buildQuickMagWell(magAnchor, mats, track);

  const flashGroup = buildMuzzleFlash(root, mats, flashScale, track);
  flashGroup.position.copy(muzzlePoint.position);

  const laserMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  const laserBeam = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.0032, 0.0032, 1)),
    laserMat,
  );
  laserBeam.visible = false;
  root.add(laserBeam);

  const laserDotMat = track(new THREE.MeshBasicMaterial({ color: 0xff5555 }));
  const laserDot = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.022, 0.022, 0.022)),
    laserDotMat,
  );
  laserDot.visible = false;
  root.add(laserDot);

  return {
    weaponId,
    root,
    slideGroup,
    cylinderGroup,
    barrelSpinGroup,
    slideBaseZ,
    muzzlePoint,
    baseMuzzleZ,
    extBarrelMuzzleZ,
    extBarrelGroup,
    magAnchor,
    magWellPoint,
    magWellRing,
    magWellMat,
    reflexGroup,
    hideOnSightGroup,
    scopeObjective,
    scopeLensMat,
    laserModule,
    flashlightGroup,
    flashConeMesh,
    bayonetGroup,
    bayonetBaseZ,
    bayonetTip,
    quickMagGroup,
    flashGroup,
    laserBeam,
    laserMat,
    laserDot,
    laserDotMat,
    laserOriginY,
    laserOriginZ,
    recoilKick: 0,
    slideKick: 0,
    jabKick: 0,
    spinSpeed: 0,
    flashTimer: 0,
  };
}
