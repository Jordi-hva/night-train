import * as THREE from 'three';
import {
  CART_CONFIG,
  LOCATIONS,
  LocationId,
  StopPair,
  applyDirectionalFog,
} from './config';

interface LandmarkInstance {
  group: THREE.Group;
  beaconMats: THREE.MeshBasicMaterial[];
  beaconAltMats: THREE.MeshBasicMaterial[];
}

export interface LocationManager {
  syncStops: (
    currentStop: StopPair | null,
    nextStop: StopPair | null,
    driveOffsetZ: number,
  ) => void;
  updateBeacons: (elapsed: number) => void;
  dispose: () => void;
}

const SIDE_X = 22.4;
const WALL_X = 4.6;
const WALL_Z_OFFSET = 3.4; // Shift wall compounds slightly toward the back of the train for clearer front angles
// Platform depth is 4.4 (lip reaches -2.21 toward tracks); 3.48 puts inner edge at 1.27m (0.07m clear of 1.20m cart edge)
const PLATFORM_X = 3.48;
const NEXT_STOP_Z = -CART_CONFIG.driveDistanceM;

function buildLandmarkMesh(
  id: LocationId,
  sideSign: -1 | 1,
  track: <T extends THREE.BufferGeometry | THREE.Material>(item: T) => T,
): LandmarkInstance {
  const group = new THREE.Group();
  const beaconMats: THREE.MeshBasicMaterial[] = [];
  const beaconAltMats: THREE.MeshBasicMaterial[] = [];

  const mkLam = (color: number) => {
    const m = track(new THREE.MeshLambertMaterial({ color, flatShading: true }));
    applyDirectionalFog(m);
    return m;
  };
  const mkGlow = (color: number, bypassFog = false) => {
    const m = track(
      new THREE.MeshBasicMaterial({ color, fog: !bypassFog }),
    );
    return m;
  };

  // Orient local +Z facing toward the railway tracks
  const faceTrackY = sideSign < 0 ? Math.PI / 2 : -Math.PI / 2;
  group.rotation.y = faceTrackY;

  const addBox = (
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
    group.add(m);
    return m;
  };

  // Builds a front facade with an open doorway leading into soft permanent interior fog
  // so zombies emerge smoothly from mist instead of a flat black sticker rectangle.
  const fogDarkMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x0b1220,
      transparent: true,
      opacity: 0.72,
      fog: true,
    }),
  );
  const fogVeilFrontMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.42,
      fog: true,
      depthWrite: false,
    }),
  );
  const fogVeilOuterMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x334155,
      transparent: true,
      opacity: 0.22,
      fog: true,
      depthWrite: false,
    }),
  );

  const addFoggyWallFacade = (
    totalW: number,
    totalH: number,
    wallDepth: number,
    centerX: number,
    frontZ: number,
    doorCenterX: number,
    doorW: number,
    doorH: number,
    wallMat: THREE.Material,
    frameMat: THREE.Material,
  ) => {
    const leftEdge = centerX - totalW / 2;
    const rightEdge = centerX + totalW / 2;
    const doorLeft = doorCenterX - doorW / 2;
    const doorRight = doorCenterX + doorW / 2;
    const backWallZ = frontZ - wallDepth / 2;

    const leftW = Math.max(0.1, doorLeft - leftEdge);
    const rightW = Math.max(0.1, rightEdge - doorRight);
    addBox(leftW, totalH, 0.35, leftEdge + leftW / 2, totalH / 2, frontZ - 0.175, wallMat);
    addBox(rightW, totalH, 0.35, doorRight + rightW / 2, totalH / 2, frontZ - 0.175, wallMat);
    const lintelH = Math.max(0.1, totalH - doorH);
    addBox(doorW, lintelH, 0.35, doorCenterX, doorH + lintelH / 2, frontZ - 0.175, wallMat);

    // Side & rear walls framing an open interior cavity
    addBox(0.35, totalH, wallDepth, leftEdge + 0.175, totalH / 2, backWallZ, wallMat);
    addBox(0.35, totalH, wallDepth, rightEdge - 0.175, totalH / 2, backWallZ, wallMat);
    addBox(totalW, totalH, 0.35, centerX, totalH / 2, frontZ - wallDepth + 0.175, wallMat);

    // Crisp doorframe jambs & header
    addBox(0.22, doorH + 0.14, 0.24, doorLeft, doorH / 2, frontZ + 0.04, frameMat);
    addBox(0.22, doorH + 0.14, 0.24, doorRight, doorH / 2, frontZ + 0.04, frameMat);
    addBox(doorW + 0.44, 0.22, 0.28, doorCenterX, doorH + 0.11, frontZ + 0.06, frameMat);

    // Layered permanent internal fog sheets for smooth depth fade
    const mkFogSheet = (zOffset: number, mat: THREE.Material) => {
      const sheet = new THREE.Mesh(
        track(new THREE.PlaneGeometry(doorW + 0.06, doorH + 0.04)),
        mat,
      );
      sheet.position.set(doorCenterX, doorH / 2, frontZ - zOffset);
      group.add(sheet);
    };
    mkFogSheet(0.38, fogVeilOuterMat);
    mkFogSheet(1.15, fogVeilFrontMat);
    mkFogSheet(2.15, fogDarkMat);
  };

  if (id === 'police') {
    const wall = mkLam(0xe2e8f0);
    const blue = mkLam(0x1e3a8a);
    const dark = mkLam(0x0f172a);
    addFoggyWallFacade(9.5, 4.4, 5.2, 0, 2.6, 0, 2.5, 2.6, wall, blue);
    addBox(9.8, 0.75, 5.5, 0, 4.5, 0, blue);
    addBox(9.6, 0.35, 0.22, 0, 3.25, 2.68, blue);
    // Rooftop alternating red/blue lightbar (visible subtly in fog)
    const rMat = mkGlow(0xef4444, true);
    const bMat = mkGlow(0x3b82f6, true);
    beaconMats.push(rMat);
    beaconAltMats.push(bMat);
    addBox(1.8, 0.55, 0.6, -1.1, 5.2, 1.4, rMat);
    addBox(1.8, 0.55, 0.6, 1.1, 5.2, 1.4, bMat);
    addBox(0.3, 0.4, 0.3, -1.1, 4.85, 1.4, dark);
    addBox(0.3, 0.4, 0.3, 1.1, 4.85, 1.4, dark);
  } else if (id === 'military') {
    const olive = mkLam(0x4b5539);
    const sand = mkLam(0x9ca380);
    const dark = mkLam(0x272c1e);
    addFoggyWallFacade(8.6, 3.4, 5.4, 0, 2.7, 0, 2.3, 2.25, olive, dark);
    // Sandbag bunker parapet in front (low open center gap)
    addBox(3.2, 1.05, 0.9, -3.2, 0.52, 3.35, sand);
    addBox(3.2, 1.05, 0.9, 3.2, 0.52, 3.35, sand);
    // Watchtower
    addBox(2.6, 7.2, 2.6, 3.2, 3.6, -0.5, dark);
    addBox(3.4, 1.4, 3.4, 3.2, 7.4, -0.5, olive);
    const amb = mkGlow(0xf59e0b, true);
    beaconMats.push(amb);
    addBox(0.75, 0.55, 0.75, 3.2, 8.4, -0.5, amb);
  } else if (id === 'construction') {
    const yellow = mkLam(0xeab308);
    const orange = mkLam(0xea580c);
    const steel = mkLam(0x475569);
    const conc = mkLam(0x64748b);
    // Half-built concrete frame
    addBox(8.0, 0.6, 5.0, 0, 0.3, 0, conc);
    addBox(8.0, 0.5, 5.0, 0, 3.6, 0, conc);
    for (const px of [-3.6, 0, 3.6]) {
      for (const pz of [-2.1, 2.1]) {
        addBox(0.45, 3.6, 0.45, px, 1.8, pz, steel);
      }
    }
    // Crane mast + boom + hazard light
    addBox(0.7, 10.2, 0.7, -3.2, 5.1, -1.2, yellow);
    addBox(9.2, 0.65, 0.65, 0.6, 10.2, -1.2, yellow);
    addBox(2.8, 0.9, 0.2, 0, 1.0, 2.9, orange);
    const haz = mkGlow(0xf97316, true);
    beaconMats.push(haz);
    addBox(0.7, 0.7, 0.7, -3.2, 10.8, -1.2, haz);
  } else if (id === 'hospital') {
    const white = mkLam(0xf1f5f9);
    const trim = mkLam(0x94a3b8);
    const glass = mkLam(0x1e293b);
    addFoggyWallFacade(10.2, 5.4, 5.6, 0, 2.8, 0, 2.5, 2.6, white, trim);
    addBox(10.5, 0.45, 5.9, 0, 5.55, 0, trim);
    for (const wx of [-3.2, 3.2]) {
      addBox(1.8, 1.2, 0.16, wx, 3.6, 2.84, glass);
    }
    // Glowing red cross rooftop beacon
    const red = mkGlow(0xef4444, true);
    beaconMats.push(red);
    addBox(0.65, 2.1, 0.35, 0, 6.9, 2.3, red);
    addBox(2.1, 0.65, 0.35, 0, 6.9, 2.3, red);
  } else if (id === 'chemical') {
    // NO rooftop beacon per user request!
    const tankMat = mkLam(0x52525b);
    const pipeMat = mkLam(0x71717a);
    const limeMat = mkGlow(0x84cc16, false);
    for (const tx of [-2.8, 2.2]) {
      const tank = new THREE.Mesh(
        track(new THREE.CylinderGeometry(2.1, 2.1, 5.2, 10)),
        tankMat,
      );
      tank.position.set(tx, 2.6, 0);
      group.add(tank);
      const band = new THREE.Mesh(
        track(new THREE.CylinderGeometry(2.15, 2.15, 0.45, 10)),
        limeMat,
      );
      band.position.set(tx, 3.4, 0);
      group.add(band);
    }
    addBox(5.4, 0.5, 0.5, -0.3, 4.4, 0, pipeMat);
    addBox(8.6, 0.4, 4.6, 0, 0.2, 1.6, pipeMat);
  } else if (id === 'fireStation') {
    const brick = mkLam(0x991b1b);
    const trim = mkLam(0xd6d3d1);
    addBox(9.2, 4.2, 0.35, -0.8, 2.1, -2.52, brick);
    addBox(0.35, 4.2, 5.4, -5.22, 2.1, 0, brick);
    addBox(0.35, 4.2, 5.4, 3.62, 2.1, 0, brick);
    // Front wall with two open garage bays filled with recessed fog sheets
    addBox(1.4, 4.2, 0.35, -4.7, 2.1, 2.52, brick);
    addBox(1.2, 4.2, 0.35, -0.8, 2.1, 2.52, brick);
    addBox(1.4, 4.2, 0.35, 3.1, 2.1, 2.52, brick);
    addBox(9.2, 1.35, 0.35, -0.8, 3.52, 2.52, brick);
    addBox(9.5, 0.4, 5.7, -0.8, 4.35, 0, trim);
    for (const bx of [-2.7, 1.1]) {
      addBox(0.18, 2.95, 0.22, bx - 1.3, 1.47, 2.66, trim);
      addBox(0.18, 2.95, 0.22, bx + 1.3, 1.47, 2.66, trim);
      addBox(2.78, 0.2, 0.26, bx, 2.95, 2.68, trim);
      for (const [zOff, mat] of [
        [0.4, fogVeilOuterMat],
        [1.2, fogVeilFrontMat],
        [2.2, fogDarkMat],
      ] as const) {
        const s = new THREE.Mesh(
          track(new THREE.PlaneGeometry(2.64, 2.86)),
          mat,
        );
        s.position.set(bx, 1.43, 2.7 - zOff);
        group.add(s);
      }
    }
    // Hose drying tower + amber/red beacon
    addBox(2.4, 8.2, 2.4, 3.9, 4.1, -0.4, brick);
    addBox(2.7, 0.45, 2.7, 3.9, 8.3, -0.4, trim);
    const bcn = mkGlow(0xf59e0b, true);
    beaconMats.push(bcn);
    addBox(0.85, 0.7, 0.85, 3.9, 8.9, -0.4, bcn);
  } else if (id === 'gym') {
    // NO rooftop beacon!
    const dark = mkLam(0x1e293b);
    const accent = mkGlow(0x06b6d4, false);
    const coral = mkLam(0xf43f5e);
    addFoggyWallFacade(9.4, 4.2, 5.2, 0, 2.6, 0, 2.5, 2.55, dark, coral);
    addBox(9.6, 0.42, 0.25, 0, 3.45, 2.72, accent);
    // Rooftop dumbbell silhouette
    addBox(3.4, 0.28, 0.28, 0, 4.85, 1.2, dark);
    const plateGeo = track(new THREE.CylinderGeometry(0.7, 0.7, 0.34, 8));
    for (const px of [-1.7, 1.7]) {
      const p = new THREE.Mesh(plateGeo, coral);
      p.rotation.z = Math.PI / 2;
      p.position.set(px, 4.85, 1.2);
      group.add(p);
    }
  } else if (id === 'abandonedStation') {
    // Raised concrete platform close to the track so zombies step onto the cart!
    const conc = mkLam(0x78716c);
    const rust = mkLam(0x57534e);
    const signMat = mkLam(0x44403c);
    addBox(12.5, 0.92, 4.4, 0, 0.46, 0, conc);
    addBox(12.5, 0.14, 0.32, 0, 0.95, 2.05, mkLam(0xa8a29e));
    // Weathered awning posts + slanted roof
    for (const px of [-4.2, 0, 4.2]) {
      addBox(0.24, 2.9, 0.24, px, 2.35, -1.2, rust);
    }
    const roof = addBox(10.6, 0.22, 3.1, 0, 3.85, -0.5, rust);
    roof.rotation.x = 0.12;
    addBox(1.8, 0.65, 0.18, 0, 2.6, -1.1, signMat);
  } else if (id === 'graveyard') {
    // Creepy fogged cemetery (no rooftop beacon!)
    const stone = mkLam(0x64748b);
    const darkStone = mkLam(0x334155);
    const iron = mkLam(0x1e293b);
    const deadWood = mkLam(0x3f3328);
    const moss = mkLam(0x1e3a28);
    const lanternGlow = mkGlow(0x86efac, false);

    // Mossy mound base
    addBox(12.2, 0.24, 6.6, 0, 0.12, -0.2, moss);

    // Stone entrance pillars & wrought-iron fence segments (open center path)
    for (const px of [-5.2, -1.8, 1.8, 5.2]) {
      addBox(0.68, 2.2, 0.68, px, 1.1, 2.85, stone);
      addBox(0.84, 0.22, 0.84, px, 2.28, 2.85, darkStone);
    }
    for (const fx of [-3.5, 3.5]) {
      addBox(2.8, 0.12, 0.12, fx, 1.45, 2.85, iron);
      addBox(2.8, 0.12, 0.12, fx, 0.55, 2.85, iron);
      for (const bx of [-1.0, -0.35, 0.35, 1.0]) {
        addBox(0.08, 1.35, 0.08, fx + bx, 0.92, 2.85, iron);
      }
    }
    // Overhead iron archway across the gate with dim fogged pale-green lanterns
    addBox(4.1, 0.16, 0.16, 0, 2.95, 2.85, iron);
    addBox(0.16, 0.65, 0.16, -1.8, 2.6, 2.85, iron);
    addBox(0.16, 0.65, 0.16, 1.8, 2.6, 2.85, iron);
    for (const lx of [-1.8, 1.8]) {
      addBox(0.24, 0.32, 0.24, lx, 2.58, 2.85, lanternGlow);
    }

    // Scattered tilted tombstones & cross markers
    const stones: Array<[number, number, number, number, number]> = [
      [-3.8, 0.9, 0.65, 1.1, 0.12],
      [-2.5, 0.2, 0.55, 0.95, -0.14],
      [-4.2, -0.9, 0.72, 1.25, 0.08],
      [-1.1, 1.2, 0.52, 0.88, 0.18],
      [1.4, 0.8, 0.6, 1.05, -0.1],
      [2.8, 1.1, 0.54, 0.9, 0.14],
      [3.9, 0.0, 0.74, 1.3, -0.16],
      [2.4, -1.0, 0.62, 1.0, 0.09],
    ];
    for (const [tx, tz, tw, th, rot] of stones) {
      const st = addBox(tw, th, 0.22, tx, th / 2 + 0.16, tz, stone);
      st.rotation.z = rot;
      st.rotation.y = rot * 1.4;
    }

    // Small stone crypt / mausoleum in the back center
    addBox(3.8, 2.5, 2.8, 0, 1.4, -2.0, darkStone);
    addBox(4.3, 0.35, 3.2, 0, 2.75, -2.0, stone);
    addBox(1.6, 1.9, 0.25, 0, 1.1, -0.58, iron);
    // Roof cross silhouette
    addBox(0.24, 1.15, 0.22, 0, 3.45, -1.8, stone);
    addBox(0.75, 0.22, 0.22, 0, 3.62, -1.8, stone);

    // Crooked dead tree silhouette on the right
    const trunk = addBox(0.45, 5.2, 0.45, 4.6, 2.6, -1.9, deadWood);
    trunk.rotation.z = 0.08;
    const branch1 = addBox(2.4, 0.26, 0.26, 3.7, 4.0, -1.8, deadWood);
    branch1.rotation.z = -0.35;
    const branch2 = addBox(1.8, 0.22, 0.22, 5.2, 4.6, -1.9, deadWood);
    branch2.rotation.z = 0.48;
  } else if (id === 'bank') {
    // Classical limestone & marble bank portico (NO rooftop beacon!)
    const marble = mkLam(0xe2e8f0);
    const stoneDark = mkLam(0x94a3b8);
    const goldTrim = mkLam(0xd97706);
    const dark = mkLam(0x1e293b);
    addFoggyWallFacade(10.6, 5.0, 5.4, 0, 2.5, 0, 2.6, 2.75, marble, dark);
    // Raised marble steps & portico floor
    addBox(11.4, 0.34, 6.8, 0, 0.17, 0.6, stoneDark);
    // Four classical columns standing clear of the central doorway
    for (const cx of [-4.2, -2.0, 2.0, 4.2]) {
      addBox(0.62, 4.6, 0.62, cx, 2.6, 3.25, marble);
      addBox(0.84, 0.28, 0.84, cx, 0.44, 3.25, stoneDark);
      addBox(0.86, 0.28, 0.86, cx, 4.92, 3.25, stoneDark);
    }
    // Portico entablature + stepped pediment + gold trim band
    addBox(11.4, 0.72, 6.8, 0, 5.36, 0.55, marble);
    addBox(11.5, 0.22, 0.24, 0, 5.36, 4.02, goldTrim);
    addBox(8.6, 0.62, 5.8, 0, 6.02, 0.45, stoneDark);
    addBox(5.4, 0.55, 5.2, 0, 6.6, 0.4, marble);
    // Subtle gold vault emblem on front pediment
    addBox(1.1, 1.1, 0.2, 0, 6.22, 3.36, goldTrim);
  } else if (id === 'wallTelecom' || id === 'wallSubstation' || id === 'wallWater') {
    const conc = mkLam(
      id === 'wallSubstation' ? 0x3f4756 : id === 'wallWater' ? 0x4b5563 : 0x475569,
    );
    const cap = mkLam(0x334155);
    const wallH = 2.6;
    const wallThick = 0.62;
    const width = 14.0;
    const depth = 6.8;
    const frontZ = 2.2;
    const backZ = frontZ - depth;
    const midZ = (frontZ + backZ) / 2;

    // 4-sided enclosed compound perimeter wall (lower height so interior props remain clearly visible)
    addBox(width, wallH, wallThick, 0, wallH / 2, frontZ, conc);
    addBox(width, wallH, wallThick, 0, wallH / 2, backZ, conc);
    addBox(wallThick, wallH, depth + wallThick, -width / 2, wallH / 2, midZ, conc);
    addBox(wallThick, wallH, depth + wallThick, width / 2, wallH / 2, midZ, conc);
    // Coping caps on all 4 sides
    addBox(width + 0.16, 0.24, wallThick + 0.16, 0, wallH + 0.12, frontZ, cap);
    addBox(width + 0.16, 0.24, wallThick + 0.16, 0, wallH + 0.12, backZ, cap);
    addBox(wallThick + 0.16, 0.24, depth + wallThick + 0.16, -width / 2, wallH + 0.12, midZ, cap);
    addBox(wallThick + 0.16, 0.24, depth + wallThick + 0.16, width / 2, wallH + 0.12, midZ, cap);

    if (id === 'wallTelecom') {
      // Lattice telecom mast inside the walled compound with blinking red aviation light
      addBox(0.55, 11.4, 0.55, 0, 5.7, midZ, cap);
      addBox(2.8, 0.24, 0.24, 0, 8.8, midZ, cap);
      addBox(2.0, 0.22, 0.22, 0, 10.2, midZ, cap);
      const av = mkGlow(0xef4444, true);
      beaconMats.push(av);
      addBox(0.55, 0.55, 0.55, 0, 11.7, midZ, av);
    } else if (id === 'wallSubstation') {
      const steel = mkLam(0x64748b);
      const warn = mkLam(0xd97706);
      addBox(width + 0.1, 0.26, wallThick + 0.1, 0, 1.95, frontZ, warn);
      // Transformer boxes & insulators clearly rising above the lower wall
      for (const tx of [-3.2, 2.8]) {
        addBox(2.6, 3.2, 2.2, tx, 1.6, midZ, steel);
        addBox(0.32, 1.9, 0.32, tx - 0.6, 4.0, midZ, conc);
        addBox(0.32, 1.9, 0.32, tx + 0.6, 4.0, midZ, conc);
      }
    } else {
      // Squat water tower inside the walled compound
      const tank = new THREE.Mesh(
        track(new THREE.CylinderGeometry(2.6, 2.6, 2.8, 10)),
        cap,
      );
      tank.position.set(0, 5.6, midZ);
      group.add(tank);
      for (const lx of [-1.4, 1.4]) {
        for (const lz of [midZ - 1.2, midZ + 1.2]) {
          addBox(0.28, 4.4, 0.28, lx, 2.2, lz, conc);
        }
      }
    }
  }

  return { group, beaconMats, beaconAltMats };
}

export function createLocationManager(scene: THREE.Scene): LocationManager {
  const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];
  const track = <T extends THREE.BufferGeometry | THREE.Material>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Pre-build 2 pools (current stop + next stop) x 2 sides (left/right) lazily cached by LocationId
  const makeSlot = (sideSign: -1 | 1) => {
    const root = new THREE.Group();
    scene.add(root);
    const cache = new Map<LocationId, LandmarkInstance>();
    let activeId: LocationId | null = null;
    const setLocation = (id: LocationId | null) => {
      if (id === activeId) return;
      if (activeId) {
        const old = cache.get(activeId);
        if (old) old.group.visible = false;
      }
      activeId = id;
      if (!id) return;
      let inst = cache.get(id);
      if (!inst) {
        inst = buildLandmarkMesh(id, sideSign, track);
        cache.set(id, inst);
        root.add(inst.group);
      }
      inst.group.visible = true;
      const cfg = LOCATIONS[id];
      const distX = cfg.isWall
        ? WALL_X
        : cfg.allowsDeckClimb
          ? PLATFORM_X
          : SIDE_X;
      root.position.x = sideSign * distX;
    };
    const updateBeacons = (elapsed: number) => {
      if (!activeId) return;
      const inst = cache.get(activeId);
      if (!inst) return;
      const blinkA = Math.sin(elapsed * 5.2) > 0;
      for (const m of inst.beaconMats) {
        m.opacity = 1;
        m.color.setHex(
          activeId === 'police'
            ? blinkA
              ? 0xef4444
              : 0x450a0a
            : activeId === 'wallTelecom'
              ? Math.sin(elapsed * 3.1) > 0.25
                ? 0xef4444
                : 0x3b0a0a
              : activeId === 'construction'
                ? blinkA
                  ? 0xf97316
                  : 0x431407
                : activeId === 'military'
                  ? 0xf59e0b
                  : activeId === 'fireStation'
                    ? 0xf59e0b
                    : 0xef4444,
        );
      }
      for (const m of inst.beaconAltMats) {
        m.color.setHex(blinkA ? 0x172554 : 0x3b82f6);
      }
    };
    return {
      root,
      setLocation,
      updateBeacons,
      getZOffset: () => (activeId && LOCATIONS[activeId].isWall ? WALL_Z_OFFSET : 0),
    };
  };

  const currLeft = makeSlot(-1);
  const currRight = makeSlot(1);
  const nextLeft = makeSlot(-1);
  const nextRight = makeSlot(1);

  return {
    syncStops(
      currentStop: StopPair | null,
      nextStop: StopPair | null,
      driveOffsetZ: number,
    ) {
      currLeft.setLocation(currentStop?.left ?? null);
      currRight.setLocation(currentStop?.right ?? null);
      currLeft.root.position.z = driveOffsetZ + currLeft.getZOffset();
      currRight.root.position.z = driveOffsetZ + currRight.getZOffset();

      nextLeft.setLocation(nextStop?.left ?? null);
      nextRight.setLocation(nextStop?.right ?? null);
      nextLeft.root.position.z = NEXT_STOP_Z + driveOffsetZ + nextLeft.getZOffset();
      nextRight.root.position.z = NEXT_STOP_Z + driveOffsetZ + nextRight.getZOffset();
    },
    updateBeacons(elapsed: number) {
      currLeft.updateBeacons(elapsed);
      currRight.updateBeacons(elapsed);
      nextLeft.updateBeacons(elapsed);
      nextRight.updateBeacons(elapsed);
    },
    dispose() {
      scene.remove(currLeft.root, currRight.root, nextLeft.root, nextRight.root);
      for (const d of disposables) d.dispose();
      disposables.length = 0;
    },
  };
}
