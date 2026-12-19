import * as THREE from 'three';
import { audio } from './audio';
import {
  AMMO_BOX_CONFIG,
  AMMO_TYPES,
  BARBED_RAIL_DAMAGE,
  BELT_CONFIG,
  CART_CONFIG,
  COLORS,
  FOG_DENSITY,
  FOG_UNIFORMS,
  MAG_TIERS,
  SPECIAL_AMMO_ORDER,
  TRADER_CONFIG,
  UPGRADES,
  WEAPONS,
  ZOMBIE_TYPES,
  getWaveSpawnInterval,
  getWaveZombieCount,
  pickZombieTypeForWave,
} from './config';
import { createDamageNumberSystem, DamageNumberKind } from './damageNumbers';
import { createInputManager, parseInteractAction } from './input';
import {
  AmmoTypeId,
  BeltMagSlot,
  GunData,
  HandSide,
  HolsterSlot,
  HudSnapshot,
  MagLocation,
  buildHudSnapshot,
  gameState,
  getEffectiveDamageForGun,
  getEffectiveFireInterval,
  getEffectiveSpreadForGun,
  getFirstFreeHolster,
  getFirstFreeMagSlot,
  getFreeHands,
  getGunAtLocation,
  getGunInHand,
  getGunInHolster,
  getLoadedMagForGun,
  getMagAtLocation,
  getMagInHand,
  getOfferCost,
  getPrimaryGun,
  getSpeedLoaderRate,
  gunNeedsAttachment,
  isHandEmpty,
  resetGameState,
  rollShopOffers,
} from './state';
import { createWeaponSystem } from './weapons';
import { createWorld } from './world';
import { createZombieManager } from './zombies';

export interface GameEngine {
  startDesktopPlay: () => void;
  enterVR: () => Promise<void>;
  restartGame: () => void;
  startNextWave: () => void;
  reload: () => void;
  toggleMute: () => void;
  togglePointerLock: () => void;
  dispose: () => void;
}

const _raycaster = new THREE.Raycaster();
const _muzzleWorld = new THREE.Vector3();
const _hitPoint = new THREE.Vector3();
const _pelletDir = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _sideAxis = new THREE.Vector3();
const _perpUp = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _handPos = new THREE.Vector3();
const _leftHandPos = new THREE.Vector3();
const _rightHandPos = new THREE.Vector3();
const _slotPos = new THREE.Vector3();
const _magWellPos = new THREE.Vector3();
const _ammoBoxPos = new THREE.Vector3();
const _scrapPos = new THREE.Vector3();
const _leverPos = new THREE.Vector3();
const _bayonetTip = new THREE.Vector3();
const _flashOrigin = new THREE.Vector3();
const _flashDir = new THREE.Vector3();
const _burstOrigin = new THREE.Vector3();
const _burstDir = new THREE.Vector3();
const _zombiePos = new THREE.Vector3();

const AMMO_CRATE_DEFS: Array<{ type: AmmoTypeId; loc: MagLocation }> = [
  { type: 'standard', loc: 'ammobox' },
  { type: 'incendiary', loc: 'ammobox-incendiary' },
  { type: 'ap', loc: 'ammobox-ap' },
  { type: 'shock', loc: 'ammobox-shock' },
];

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function createGameEngine(
  container: HTMLElement,
  onHudSnapshot: (snapshot: HudSnapshot) => void,
): GameEngine {
  const isSoftwareGl = detectSoftwareGl();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.setSize(
    container.clientWidth || window.innerWidth,
    container.clientHeight || window.innerHeight,
  );
  renderer.shadowMap.enabled = false;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.skyFog);
  scene.fog = new THREE.FogExp2(COLORS.skyFog, FOG_DENSITY);

  const camera = new THREE.PerspectiveCamera(
    72,
    (container.clientWidth || window.innerWidth) /
      (container.clientHeight || window.innerHeight),
    0.05,
    180,
  );
  camera.rotation.order = 'YXZ';

  const cameraRig = new THREE.Group();
  cameraRig.position.set(0, CART_CONFIG.deckY, 0);
  cameraRig.add(camera);
  scene.add(cameraRig);

  // Minimal Quest 3 friendly lighting: 1 HemisphereLight + 1 non-shadow DirectionalLight
  const hemiLight = new THREE.HemisphereLight(0x4c689c, 0x151822, 1.0);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0xaec8ff, 0.85);
  moonLight.position.set(8, 14, 6);
  moonLight.castShadow = false;
  scene.add(moonLight);

  const world = createWorld(scene);
  const weapons = createWeaponSystem(scene);
  const zombies = createZombieManager(scene);
  const damageNumbers = createDamageNumberSystem(scene);

  weapons.attachToDesktopCamera(camera);

  let dirtyHud = true;
  let hudTimer = 0;
  let railClackAccum = 0;

  const emitHudNow = () => {
    dirtyHud = false;
    hudTimer = 0;
    onHudSnapshot(buildHudSnapshot(gameState));
  };

  const beginWave = (waveNum: number) => {
    gameState.phase = 'wave';
    gameState.wave = waveNum;
    gameState.waveTotalZombies = getWaveZombieCount(waveNum);
    gameState.waveSpawnedZombies = 0;
    gameState.waveSpawnTimer = 0.4;
    gameState.driveSpeed = 0;
    gameState.overdriveActiveDrive = false;
    gameState.truckDispatched = false;
    gameState.hoveredPrompt = null;
    audio.setWindIntensity(0.15);
    dirtyHud = true;
  };

  const startNewRun = () => {
    zombies.clearAll(gameState);
    damageNumbers.clear();
    world.hideGameOverPanel();
    world.resetTruck();
    resetGameState(gameState);
    FOG_UNIFORMS.uLeftFogScale.value = 1.0;
    FOG_UNIFORMS.uRightFogScale.value = 1.0;
    beginWave(1);
    emitHudNow();
  };

  const reload = () => {
    // Desktop uses infinite ammo for fast testing; VR uses manual clip reloads
  };

  const buyOffer = (offerIndex: number, preferredHand?: HandSide) => {
    if (gameState.phase !== 'shop') return;
    const rejectBuy = () => {
      audio.playErrorBuzz();
      world.triggerOfferError(offerIndex);
      weapons.triggerHandShake(preferredHand ?? 'hand-right');
    };

    const offer = gameState.shopOffers[offerIndex];
    if (!offer || gameState.soldOffers[offerIndex]) {
      rejectBuy();
      return;
    }
    const cost = getOfferCost(gameState, offer);
    if (gameState.cash < cost) {
      rejectBuy();
      return;
    }

    if (offer.kind === 'repair') {
      if (gameState.cartHp >= gameState.maxCartHp) {
        rejectBuy();
        return;
      }
      gameState.cash -= cost;
      gameState.upgrades.repair += 1;
      gameState.cartHp = gameState.maxCartHp;
      gameState.soldOffers[offerIndex] = true;
      audio.playCashDing();
      world.refreshShopBoard(gameState);
      emitHudNow();
      return;
    }

    if (offer.kind === 'upgrade') {
      const id = offer.upgradeId;
      const cfg = UPGRADES[id];
      if (gameState.upgrades[id] >= cfg.maxLevel) {
        rejectBuy();
        return;
      }
      gameState.cash -= cost;
      gameState.upgrades[id] += 1;
      if (id === 'cartHp') {
        gameState.maxCartHp += 50;
        gameState.cartHp += 50;
      } else if (id === 'playerHp') {
        gameState.maxPlayerHp += 25;
        gameState.playerHp += 25;
      }
      gameState.soldOffers[offerIndex] = true;
      audio.playCashDing();
      world.refreshShopBoard(gameState);
      emitHudNow();
      return;
    }

    if (offer.kind === 'attachment') {
      // Strictly apply attachment to the gun held in the triggering hand (VR) or active gun (PC)
      const targetGun = gameState.inVR
        ? preferredHand
          ? getGunInHand(gameState, preferredHand)
          : undefined
        : getPrimaryGun(gameState);
      if (!targetGun || !gunNeedsAttachment(targetGun, offer.attachmentId)) {
        rejectBuy();
        return;
      }
      if (offer.attachmentId === 'laser') {
        targetGun.hasLaser = true;
      } else if (offer.attachmentId === 'reflex') {
        targetGun.hasReflex = true;
      } else if (offer.attachmentId === 'barrel') {
        targetGun.hasExtendedBarrel = true;
      } else if (offer.attachmentId === 'flashlight') {
        targetGun.hasFlashlight = true;
      } else if (offer.attachmentId === 'bayonet') {
        targetGun.hasBayonet = true;
      } else {
        targetGun.hasQuickMag = true;
      }
      gameState.cash -= cost;
      gameState.soldOffers[offerIndex] = true;
      audio.playCashDing();
      world.refreshShopBoard(gameState);
      emitHudNow();
      return;
    }

    if (offer.kind === 'ammoCrate') {
      gameState.specialAmmo[offer.ammoType] += AMMO_TYPES[offer.ammoType].crateRounds;
      gameState.cash -= cost;
      gameState.soldOffers[offerIndex] = true;
      audio.playCashDing();
      world.refreshShopBoard(gameState);
      emitHudNow();
      return;
    }

    if (offer.kind === 'weapon') {
      let targetLoc: HandSide | HolsterSlot;
      if (gameState.inVR) {
        if (!preferredHand || !isHandEmpty(gameState, preferredHand)) {
          rejectBuy();
          return;
        }
        targetLoc = preferredHand;
      } else {
        // Put new gun straight into active desktop view (move old gun to holster if free)
        targetLoc = getFirstFreeHolster(gameState) ?? 'holster-left';
      }

      const newGunId = gameState.nextGunId++;
      // Bought weapons arrive empty (no ammo clip included)
      gameState.guns.push({
        id: newGunId,
        weaponId: offer.weaponId,
        location: targetLoc,
        loadedMagId: null,
        hasLaser: false,
        hasReflex: false,
        hasExtendedBarrel: false,
        hasFlashlight: false,
        hasBayonet: false,
        hasQuickMag: false,
        cooldownTimer: 0,
        burstRemaining: 0,
        burstTimer: 0,
        meleeCooldown: 0,
      });
      if (!gameState.inVR) {
        gameState.activeGunId = newGunId;
      }
      gameState.cash -= cost;
      gameState.soldOffers[offerIndex] = true;
      audio.playCashDing();
      world.refreshShopBoard(gameState);
      emitHudNow();
      return;
    }

    // Holdable magazine (20/30/50/100) — strictly requires the triggering hand to be empty in VR
    let targetLoc: HandSide | BeltMagSlot | 'ammobox';
    if (gameState.inVR) {
      if (!preferredHand || !isHandEmpty(gameState, preferredHand)) {
        rejectBuy();
        return;
      }
      targetLoc = preferredHand;
    } else {
      const freeSlot = getFirstFreeMagSlot(gameState);
      if (!freeSlot) {
        rejectBuy();
        return;
      }
      targetLoc = freeSlot;
    }

    gameState.cash -= cost;
    gameState.soldOffers[offerIndex] = true;
    gameState.magazines.push({
      id: gameState.nextMagId++,
      ammo: offer.capacity,
      maxAmmo: offer.capacity,
      ammoType: 'standard',
      location: targetLoc,
      refillAccum: 0,
    });
    audio.playCashDing();
    world.refreshShopBoard(gameState);
    emitHudNow();
  };

  const crushScrap = () => {
    if (gameState.phase !== 'shop') return;
    const scrapMag = getMagAtLocation(gameState, 'scrap');
    if (scrapMag) {
      const refund = MAG_TIERS[scrapMag.maxAmmo].scrapRefund;
      gameState.magazines = gameState.magazines.filter((m) => m.id !== scrapMag.id);
      gameState.cash += refund;
      audio.playScrapCrush();
      world.refreshShopBoard(gameState);
      emitHudNow();
      return;
    }

    const scrapGun = getGunAtLocation(gameState, 'scrap');
    if (!scrapGun) return;
    if (gameState.guns.length <= 1) {
      audio.playErrorBuzz();
      return;
    }

    let refund = WEAPONS[scrapGun.weaponId].scrapRefund;
    if (scrapGun.loadedMagId !== null) {
      const loadedMag = getLoadedMagForGun(gameState, scrapGun);
      if (loadedMag) {
        const freeSlot = getFirstFreeMagSlot(gameState);
        const freeHand = getFreeHands(gameState)[0];
        if (freeSlot) {
          loadedMag.location = freeSlot;
        } else if (freeHand) {
          loadedMag.location = freeHand;
        } else {
          refund += MAG_TIERS[loadedMag.maxAmmo].scrapRefund;
          gameState.magazines = gameState.magazines.filter((m) => m.id !== loadedMag.id);
        }
      }
    }

    gameState.guns = gameState.guns.filter((g) => g.id !== scrapGun.id);
    if (gameState.activeGunId === scrapGun.id && gameState.guns.length > 0) {
      gameState.activeGunId = gameState.guns[0].id;
    }
    gameState.cash += refund;
    audio.playScrapCrush();
    world.refreshShopBoard(gameState);
    emitHudNow();
  };

  const startNextWave = () => {
    if (gameState.phase !== 'shop') return;
    // Safety net: if a clip was left sitting in the scrap tray when departing, return it to a free slot
    const leftoverScrap = getMagAtLocation(gameState, 'scrap');
    if (leftoverScrap) {
      const freeSlot = getFirstFreeMagSlot(gameState);
      if (freeSlot) {
        leftoverScrap.location = freeSlot;
      } else {
        const freeHand = getFreeHands(gameState)[0];
        if (freeHand) {
          leftoverScrap.location = freeHand;
        } else {
          gameState.cash += MAG_TIERS[leftoverScrap.maxAmmo].scrapRefund;
          gameState.magazines = gameState.magazines.filter(
            (m) => m.id !== leftoverScrap.id,
          );
        }
      }
    }

    // Safety net: if a gun was left sitting in the scrap tray when departing, return it to a holster or free hand
    const leftoverGun = getGunAtLocation(gameState, 'scrap');
    if (leftoverGun) {
      const freeHolster = getFirstFreeHolster(gameState);
      const freeHand = getFreeHands(gameState)[0];
      if (freeHolster) {
        leftoverGun.location = freeHolster;
      } else if (freeHand) {
        leftoverGun.location = freeHand;
      } else if (gameState.guns.length > 1) {
        let refund = WEAPONS[leftoverGun.weaponId].scrapRefund;
        if (leftoverGun.loadedMagId !== null) {
          const loadedMag = getLoadedMagForGun(gameState, leftoverGun);
          if (loadedMag) {
            const freeSlot = getFirstFreeMagSlot(gameState);
            if (freeSlot) {
              loadedMag.location = freeSlot;
            } else {
              refund += MAG_TIERS[loadedMag.maxAmmo].scrapRefund;
              gameState.magazines = gameState.magazines.filter(
                (m) => m.id !== loadedMag.id,
              );
            }
          }
        }
        gameState.cash += refund;
        gameState.guns = gameState.guns.filter((g) => g.id !== leftoverGun.id);
        if (gameState.activeGunId === leftoverGun.id && gameState.guns.length > 0) {
          gameState.activeGunId = gameState.guns[0].id;
        }
      } else {
        leftoverGun.location = 'holster-left';
      }
    }

    world.triggerTruckDeparture();
    audio.playTruckDepart();
    gameState.phase = 'driving';
    gameState.driveTimer = 0;
    gameState.driveSpeed = 0;
    gameState.overdriveActiveDrive = false;
    gameState.hoveredPrompt = null;
    railClackAccum = 0;
    if (!gameState.inVR) {
      gameState.ammo = gameState.magSize;
    }
    audio.playRailClack(0.5);
    emitHudNow();
  };

  const triggerOverdrive = () => {
    if (gameState.phase !== 'wave') return;
    if (gameState.overdriveCooldownWaves > 0) {
      audio.playErrorBuzz();
      return;
    }
    // Skip remaining zombies (no unharvested cash earned) and skip the trader truck!
    zombies.clearAll(gameState);
    world.resetTruck();
    gameState.truckDispatched = false;
    gameState.overdriveCooldownWaves = 1;
    gameState.overdriveActiveDrive = true;
    gameState.phase = 'driving';
    gameState.driveTimer = 0;
    gameState.driveSpeed = 0;
    gameState.hoveredPrompt = null;
    railClackAccum = 0;
    audio.playOverdrive();
    audio.playRailClack(0.95);
    emitHudNow();
  };

  type HandInteractTarget =
    | { kind: 'magWell'; gunId: number; canInsert: boolean; dist: number }
    | { kind: 'quickMagSwap'; gunId: number; slot: BeltMagSlot; dist: number }
    | {
        kind: 'quickAmmoSwap';
        gunId: number;
        ammoType: AmmoTypeId;
        loc: MagLocation;
        dist: number;
      }
    | { kind: 'belt'; slot: BeltMagSlot; dist: number }
    | { kind: 'holster'; slot: HolsterSlot; dist: number }
    | { kind: 'ammobox'; ammoType: AmmoTypeId; loc: MagLocation; dist: number }
    | { kind: 'scrap'; dist: number }
    | { kind: 'overdriveLever'; dist: number };

  const resolveHandTarget = (
    hand: HandSide,
    handPos: THREE.Vector3,
  ): HandInteractTarget | null => {
    const heldGun = getGunInHand(gameState, hand);
    const heldMag = getMagInHand(gameState, hand);

    let best: HandInteractTarget | null = null;
    const consider = (candidate: HandInteractTarget) => {
      if (!best || candidate.dist < best.dist) {
        best = candidate;
      }
    };

    // 1. Any held gun's mag well (only guns currently held in the other hand, never holstered)
    if (!heldGun) {
      for (const gun of gameState.guns) {
        if (gun.location !== 'hand-left' && gun.location !== 'hand-right') continue;
        if (!heldMag && gun.loadedMagId === null) continue;
        if (!weapons.getMagWellWorldPosition(gun.id, _magWellPos)) continue;
        const d = handPos.distanceTo(_magWellPos);
        if (d <= BELT_CONFIG.gunMagWellRadius) {
          consider({
            kind: 'magWell',
            gunId: gun.id,
            canInsert: Boolean(heldMag),
            dist: d,
          });
        }
      }
    }

    // 1b. Quick-Eject Mag Well: 1-handed swap directly by holding gun near a belt slot OR ammo refill crate!
    if (heldGun && heldGun.hasQuickMag) {
      const hasGunWell = weapons.getMagWellWorldPosition(heldGun.id, _magWellPos);
      for (const b of weapons.beltSlots) {
        const occupied = Boolean(getMagAtLocation(gameState, b.slot));
        if (heldGun.loadedMagId === null && !occupied) continue;
        b.anchor.getWorldPosition(_slotPos);
        const dHand = handPos.distanceTo(_slotPos);
        const dWell = hasGunWell ? _magWellPos.distanceTo(_slotPos) : dHand;
        const d = Math.min(dHand, dWell);
        if (d <= BELT_CONFIG.magGrabRadius * 1.4) {
          consider({
            kind: 'quickMagSwap',
            gunId: heldGun.id,
            slot: b.slot,
            dist: d,
          });
        }
      }
      for (const def of AMMO_CRATE_DEFS) {
        const hasBoxMag = Boolean(getMagAtLocation(gameState, def.loc));
        if (heldGun.loadedMagId === null && !hasBoxMag) continue;
        world.ammoAnchors[def.type].getWorldPosition(_ammoBoxPos);
        const dHand = handPos.distanceTo(_ammoBoxPos);
        const dWell = hasGunWell ? _magWellPos.distanceTo(_ammoBoxPos) : dHand;
        const d = Math.min(dHand, dWell);
        if (d <= AMMO_BOX_CONFIG.interactRadius * 1.25) {
          consider({
            kind: 'quickAmmoSwap',
            gunId: heldGun.id,
            ammoType: def.type,
            loc: def.loc,
            dist: d,
          });
        }
      }
    }

    // 2. Front belt clip slots (free-hand grab/drop)
    if (!heldGun) {
      for (const b of weapons.beltSlots) {
        const occupied = Boolean(getMagAtLocation(gameState, b.slot));
        if (!heldMag && !occupied) continue;
        b.anchor.getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= BELT_CONFIG.magGrabRadius) {
          consider({ kind: 'belt', slot: b.slot, dist: d });
        }
      }
    }

    // 3. Hip holsters (supports one-handed grab, holster, or swap when holding a gun!)
    if (!heldMag) {
      for (const h of weapons.holsterSlots) {
        const occupied = Boolean(getGunInHolster(gameState, h.slot));
        if (!heldGun && !occupied) continue;
        h.anchor.getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= BELT_CONFIG.holsterGrabRadius) {
          consider({ kind: 'holster', slot: h.slot, dist: d });
        }
      }
    }

    // 4. Rear ammo bench crates (standard + 3 special crates)
    if (!heldGun) {
      for (const def of AMMO_CRATE_DEFS) {
        const hasBoxMag = Boolean(getMagAtLocation(gameState, def.loc));
        if (heldMag || hasBoxMag) {
          world.ammoAnchors[def.type].getWorldPosition(_ammoBoxPos);
          const d = handPos.distanceTo(_ammoBoxPos);
          if (d <= AMMO_BOX_CONFIG.interactRadius) {
            consider({
              kind: 'ammobox',
              ammoType: def.type,
              loc: def.loc,
              dist: d,
            });
          }
        }
      }
    }

    // 5. On-Cart Scrap Tray (accepts both guns and clips!)
    const scrapMag = getMagAtLocation(gameState, 'scrap');
    const scrapGun = getGunAtLocation(gameState, 'scrap');
    const canInteractScrap =
      (Boolean(heldGun) && !scrapMag) ||
      (Boolean(heldMag) && !scrapGun) ||
      (!heldGun && !heldMag && (Boolean(scrapMag) || Boolean(scrapGun)));
    if (canInteractScrap) {
      world.scrapAnchor.getWorldPosition(_scrapPos);
      const d = handPos.distanceTo(_scrapPos);
      if (d <= TRADER_CONFIG.scrapInteractRadius) {
        consider({ kind: 'scrap', dist: d });
      }
    }

    // 6. Front Overdrive Throttle Lever (grip grab in VR even while holding a gun!)
    if (gameState.phase === 'wave' && gameState.overdriveCooldownWaves === 0) {
      world.leverAnchor.getWorldPosition(_leverPos);
      const d = handPos.distanceTo(_leverPos);
      if (d <= 0.52) {
        consider({ kind: 'overdriveLever', dist: d });
      }
    }

    return best;
  };

  const handleVRGripToggle = (hand: HandSide) => {
    if (!gameState.inVR) return;
    if (gameState.phase === 'title' || gameState.phase === 'gameover') return;
    if (!weapons.getHandWorldPosition(hand, _handPos)) return;

    const target = resolveHandTarget(hand, _handPos);
    if (!target) return;

    const heldGun = getGunInHand(gameState, hand);
    const heldMag = getMagInHand(gameState, hand);

    if (target.kind === 'quickMagSwap' || target.kind === 'quickAmmoSwap') {
      const gun = gameState.guns.find((g) => g.id === target.gunId);
      if (!gun) return;
      const destLoc: MagLocation =
        target.kind === 'quickMagSwap' ? target.slot : target.loc;
      const gunMag = getLoadedMagForGun(gameState, gun);
      const stationMag = getMagAtLocation(gameState, destLoc);
      if (gunMag && stationMag) {
        gunMag.location = destLoc;
        stationMag.location = 'gun';
        gun.loadedMagId = stationMag.id;
        audio.playMagIn();
      } else if (!gunMag && stationMag) {
        stationMag.location = 'gun';
        gun.loadedMagId = stationMag.id;
        audio.playMagIn();
      } else if (gunMag && !stationMag) {
        gunMag.location = destLoc;
        gun.loadedMagId = null;
        audio.playMagOut();
      }
      dirtyHud = true;
      return;
    }

    if (target.kind === 'magWell') {
      const targetGun = gameState.guns.find((g) => g.id === target.gunId);
      if (!targetGun) return;
      if (heldMag) {
        const oldMag = getLoadedMagForGun(gameState, targetGun);
        if (oldMag) {
          oldMag.location = hand;
        }
        heldMag.location = 'gun';
        targetGun.loadedMagId = heldMag.id;
        audio.playMagIn();
        dirtyHud = true;
      } else if (targetGun.loadedMagId !== null) {
        const loaded = getLoadedMagForGun(gameState, targetGun);
        if (loaded) {
          loaded.location = hand;
          targetGun.loadedMagId = null;
          audio.playMagOut();
          dirtyHud = true;
        }
      }
      return;
    }

    if (target.kind === 'belt') {
      const existing = getMagAtLocation(gameState, target.slot);
      if (heldMag) {
        if (existing) existing.location = hand;
        heldMag.location = target.slot;
        audio.playHolster();
        dirtyHud = true;
      } else if (existing) {
        existing.location = hand;
        audio.playHolster();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'holster') {
      const holsteredGun = getGunInHolster(gameState, target.slot);
      if (heldGun && holsteredGun) {
        // One-handed swap: holster the held gun and draw the holstered gun
        heldGun.location = target.slot;
        holsteredGun.location = hand;
        audio.playHolster();
        dirtyHud = true;
      } else if (heldGun) {
        heldGun.location = target.slot;
        audio.playHolster();
        dirtyHud = true;
      } else if (holsteredGun) {
        holsteredGun.location = hand;
        audio.playHolster();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'ammobox') {
      const existing = getMagAtLocation(gameState, target.loc);
      if (heldMag) {
        if (existing) existing.location = hand;
        heldMag.location = target.loc;
        audio.playHolster();
        dirtyHud = true;
      } else if (existing) {
        existing.location = hand;
        audio.playHolster();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'overdriveLever') {
      triggerOverdrive();
      return;
    }

    if (target.kind === 'scrap') {
      const existingMag = getMagAtLocation(gameState, 'scrap');
      const existingGun = getGunAtLocation(gameState, 'scrap');
      if (heldGun && !existingMag) {
        if (existingGun) existingGun.location = hand;
        heldGun.location = 'scrap';
        audio.playHolster();
        dirtyHud = true;
      } else if (heldMag && !existingGun) {
        if (existingMag) existingMag.location = hand;
        heldMag.location = 'scrap';
        audio.playHolster();
        dirtyHud = true;
      } else if (!heldGun && !heldMag && existingGun) {
        existingGun.location = hand;
        audio.playHolster();
        dirtyHud = true;
      } else if (!heldGun && !heldMag && existingMag) {
        existingMag.location = hand;
        audio.playHolster();
        dirtyHud = true;
      }
    }
  };

  const updateVRInteractions = (dt: number) => {
    if (!gameState.inVR || gameState.phase === 'title' || gameState.phase === 'gameover') {
      weapons.setMagWellHighlight(null, false);
      for (const b of weapons.beltSlots) weapons.setBeltSlotHighlight(b.slot, false);
      for (const h of weapons.holsterSlots) weapons.setHolsterHighlight(h.slot, false);
      for (const def of AMMO_CRATE_DEFS) world.setAmmoBoxHighlight(false, false, def.type);
      world.setScrapHighlight(false, false);
      return;
    }

    const hasLeft = weapons.getHandWorldPosition('hand-left', _leftHandPos);
    const hasRight = weapons.getHandWorldPosition('hand-right', _rightHandPos);
    const refillRate = getSpeedLoaderRate(gameState.upgrades.speedLoader);

    const leftTarget = hasLeft ? resolveHandTarget('hand-left', _leftHandPos) : null;
    const rightTarget = hasRight ? resolveHandTarget('hand-right', _rightHandPos) : null;

    // Refill across all 4 rear ammo crates (Standard infinite + 3 finite special crates)
    for (const def of AMMO_CRATE_DEFS) {
      world.ammoAnchors[def.type].getWorldPosition(_ammoBoxPos);
      let anyRefilling = false;
      for (const mag of gameState.magazines) {
        const inBox = mag.location === def.loc;
        const heldNearBox =
          (mag.location === 'hand-left' &&
            hasLeft &&
            _leftHandPos.distanceTo(_ammoBoxPos) <= AMMO_BOX_CONFIG.interactRadius) ||
          (mag.location === 'hand-right' &&
            hasRight &&
            _rightHandPos.distanceTo(_ammoBoxPos) <= AMMO_BOX_CONFIG.interactRadius);

        if (!(inBox || heldNearBox) || mag.ammo >= mag.maxAmmo) {
          if (inBox || heldNearBox) mag.refillAccum = 0;
          continue;
        }
        // Only refill if mag is empty (adopts crate type) OR already matches crate ammo type
        if (mag.ammo > 0 && mag.ammoType !== def.type) continue;
        // Special crates draw down finite reserve rounds
        if (def.type !== 'standard' && gameState.specialAmmo[def.type] <= 0) {
          mag.refillAccum = 0;
          continue;
        }

        mag.refillAccum += refillRate * dt;
        const wantAdd = Math.floor(mag.refillAccum);
        if (wantAdd > 0) {
          mag.refillAccum -= wantAdd;
          const room = mag.maxAmmo - mag.ammo;
          let added = Math.min(room, wantAdd);
          if (def.type !== 'standard') {
            added = Math.min(added, gameState.specialAmmo[def.type]);
            gameState.specialAmmo[def.type] -= added;
          }
          if (added > 0) {
            if (mag.ammo === 0) {
              mag.ammoType = def.type;
            }
            mag.ammo += added;
            audio.playAmmoTick();
            dirtyHud = true;
          }
        }
        anyRefilling = true;
      }

      const handNearBox =
        (leftTarget?.kind === 'ammobox' && leftTarget.ammoType === def.type) ||
        (rightTarget?.kind === 'ammobox' && rightTarget.ammoType === def.type);
      const quickNearBox =
        (leftTarget?.kind === 'quickAmmoSwap' && leftTarget.ammoType === def.type) ||
        (rightTarget?.kind === 'quickAmmoSwap' && rightTarget.ammoType === def.type);
      world.setAmmoBoxHighlight(handNearBox, anyRefilling, def.type, quickNearBox);
    }

    const handNearLever =
      leftTarget?.kind === 'overdriveLever' ||
      rightTarget?.kind === 'overdriveLever';
    world.setLeverOverdriveHighlight(handNearLever);

    const handNearScrap =
      leftTarget?.kind === 'scrap' || rightTarget?.kind === 'scrap';
    world.setScrapHighlight(
      handNearScrap,
      Boolean(getMagAtLocation(gameState, 'scrap')) ||
        Boolean(getGunAtLocation(gameState, 'scrap')),
    );

    const magWellTarget =
      leftTarget?.kind === 'magWell'
        ? leftTarget
        : rightTarget?.kind === 'magWell'
          ? rightTarget
          : null;
    weapons.setMagWellHighlight(
      magWellTarget ? magWellTarget.gunId : null,
      Boolean(magWellTarget?.canInsert),
    );

    for (const b of weapons.beltSlots) {
      const quickActive =
        (leftTarget?.kind === 'quickMagSwap' && leftTarget.slot === b.slot) ||
        (rightTarget?.kind === 'quickMagSwap' && rightTarget.slot === b.slot);
      const beltActive =
        (leftTarget?.kind === 'belt' && leftTarget.slot === b.slot) ||
        (rightTarget?.kind === 'belt' && rightTarget.slot === b.slot);
      if (quickActive) {
        weapons.setBeltSlotHighlight(b.slot, true, 0x38bdf8);
      } else {
        weapons.setBeltSlotHighlight(b.slot, beltActive, 0x34d399);
      }
    }

    for (const h of weapons.holsterSlots) {
      const active =
        (leftTarget?.kind === 'holster' && leftTarget.slot === h.slot) ||
        (rightTarget?.kind === 'holster' && rightTarget.slot === h.slot);
      weapons.setHolsterHighlight(h.slot, active);
    }
  };

  const fireSingleRound = (
    gun: GunData,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
  ): boolean => {
    let ammoType: AmmoTypeId = 'standard';
    if (gameState.inVR) {
      const loadedMag = getLoadedMagForGun(gameState, gun);
      if (!loadedMag || loadedMag.ammo <= 0) {
        return false;
      }
      ammoType = loadedMag.ammoType;
      loadedMag.ammo -= 1;
    } else {
      // Desktop uses infinite standard ammo, or consumes finite special ammo reserve when toggled via Tab
      if (gameState.desktopAmmoType !== 'standard') {
        if (gameState.specialAmmo[gameState.desktopAmmoType] > 0) {
          ammoType = gameState.desktopAmmoType;
          gameState.specialAmmo[ammoType] -= 1;
          if (gameState.specialAmmo[ammoType] <= 0) {
            gameState.desktopAmmoType = 'standard';
          }
        } else {
          gameState.desktopAmmoType = 'standard';
        }
      }
    }

    const cfg = WEAPONS[gun.weaponId];
    const fireInterval = getEffectiveFireInterval(gun);
    weapons.triggerRecoilAndFlash(gun.id);
    audio.playGunshot(cfg.id, fireInterval);

    if (!weapons.getMuzzleWorldPosition(gun.id, _muzzleWorld)) {
      _muzzleWorld.copy(origin);
    }

    // Build orthonormal basis perpendicular to aim ray for accurate spread cone
    _sideAxis.crossVectors(direction, _upAxis);
    if (_sideAxis.lengthSq() < 0.0001) _sideAxis.set(1, 0, 0);
    _sideAxis.normalize();
    _perpUp.crossVectors(_sideAxis, direction).normalize();

    const baseDmg = getEffectiveDamageForGun(gun);
    const spread = getEffectiveSpreadForGun(gun);
    const tracerColor =
      ammoType === 'standard' ? undefined : AMMO_TYPES[ammoType].tracerColor;
    const maxHits = ammoType === 'ap' ? 2 : 1;

    let anyHit = false;
    let anyHeadshot = false;
    let anyKill = false;

    for (let p = 0; p < cfg.pellets; p++) {
      _pelletDir.copy(direction);
      if (spread > 0) {
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random()) * spread;
        _pelletDir.addScaledVector(_sideAxis, Math.cos(angle) * radius);
        _pelletDir.addScaledVector(_perpUp, Math.sin(angle) * radius);
        _pelletDir.normalize();
      }

      _raycaster.set(origin, _pelletDir);
      _raycaster.far = cfg.range;

      const hits = _raycaster.intersectObjects(zombies.hitTargets, true);
      let endPoint = _hitPoint.copy(origin).addScaledVector(_pelletDir, cfg.range);
      let pelletHeadshot = false;

      const hitZombieIds = new Set<number>();
      let hitsApplied = 0;

      for (let hIdx = 0; hIdx < hits.length && hitsApplied < maxHits; hIdx++) {
        const h = hits[hIdx];
        const zombieId = Number(h.object.userData?.zombieId);
        if (!(zombieId > 0) || hitZombieIds.has(zombieId)) continue;
        hitZombieIds.add(zombieId);
        hitsApplied += 1;
        endPoint = h.point;

        const wasHeadshot = Boolean(h.object.userData.isHead);
        const zTarget = gameState.zombies.find((item) => item.id === zombieId);
        const bruteBonus =
          ammoType === 'ap' && zTarget?.type === 'brute' ? 1.4 : 1.0;
        const dmg =
          (wasHeadshot ? baseDmg * cfg.headshotMultiplier : baseDmg) *
          bruteBonus;

        const result = zombies.damageZombie(gameState, zombieId, dmg, wasHeadshot);
        if (ammoType === 'incendiary') {
          zombies.applyBurn(gameState, zombieId, 3.0);
        } else if (ammoType === 'shock') {
          zombies.applySlow(gameState, zombieId, 2.2);
        }

        anyHit = true;
        if (wasHeadshot) {
          anyHeadshot = true;
          pelletHeadshot = true;
        }
        if (result.killed) anyKill = true;

        const sparkColor = result.armored
          ? 0xcbd5e1
          : ammoType === 'incendiary'
            ? 0xff3b30
            : ammoType === 'shock'
              ? 0x00d9ff
              : ammoType === 'ap'
                ? 0xf1f5f9
                : wasHeadshot
                  ? 0xffe066
                  : 0xef4444;
        const dmgKind: DamageNumberKind =
          ammoType === 'shock'
            ? 'shock'
            : ammoType === 'ap'
              ? 'ap'
              : ammoType === 'incendiary'
                ? 'incendiary'
                : 'normal';
        damageNumbers.spawn(h.point, result.appliedDamage, dmgKind, wasHeadshot);
        weapons.spawnSparks(
          h.point,
          sparkColor,
          result.armored ? 7 : wasHeadshot ? 6 : 4,
        );
      }

      if (hitsApplied === 0) {
        const groundHit = _raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
        if (groundHit && origin.distanceTo(groundHit) < cfg.range) {
          endPoint = groundHit;
          weapons.spawnSparks(groundHit, 0x94a3b8, 2);
        }
      }

      weapons.spawnTracer(_muzzleWorld, endPoint, pelletHeadshot, tracerColor);
    }

    if (anyHit) {
      audio.playZombieHit(anyHeadshot);
      if (anyKill) audio.playZombiePop();
      gameState.hitMarker.kind = anyHeadshot ? 'head' : 'body';
      gameState.hitMarker.timer = 0.18;
    }

    emitHudNow();
    return true;
  };

  const shootFromRay = (
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    vrHand?: HandSide,
  ) => {
    if (gameState.phase === 'title' || gameState.phase === 'gameover') return;

    const gun = gameState.inVR
      ? vrHand
        ? getGunInHand(gameState, vrHand)
        : getPrimaryGun(gameState)
      : getPrimaryGun(gameState);
    if (!gun) return;
    if (
      gameState.inVR &&
      gun.location !== 'hand-left' &&
      gun.location !== 'hand-right'
    ) {
      return;
    }
    if (gun.cooldownTimer > 0 || gun.burstRemaining > 0) return;

    const cfg = WEAPONS[gun.weaponId];
    const fired = fireSingleRound(gun, origin, direction);
    if (!fired) {
      gun.cooldownTimer = 0.22;
      audio.playDryFire();
      return;
    }

    const fireInterval = getEffectiveFireInterval(gun);
    gun.cooldownTimer = fireInterval;
    gameState.shotCooldownTimer = fireInterval;

    if (cfg.burstCount && cfg.burstCount > 1) {
      gun.burstRemaining = cfg.burstCount - 1;
      gun.burstTimer = cfg.burstInterval ?? 0.068;
    }
  };

  const performBayonetJab = (gun: GunData, desktopForward?: THREE.Vector3) => {
    if (!gun.hasBayonet || gun.meleeCooldown > 0) return;
    let tipOk = weapons.getBayonetTipWorldPosition(gun.id, _bayonetTip);
    if (!tipOk) {
      if (!desktopForward) return;
      _bayonetTip.copy(camera.position).addScaledVector(desktopForward, 1.1);
      tipOk = true;
    }

    let hitZombie: (typeof gameState.zombies)[number] | null = null;
    let bestDist = desktopForward ? 2.6 : 0.85;
    let isHead = false;

    for (let i = 0; i < gameState.zombies.length; i++) {
      const z = gameState.zombies[i];
      if (z.state === 'dying') continue;
      const zScale = ZOMBIE_TYPES[z.type].scale;
      const meleeReachBonus = (zScale - 1) * 0.35;
      if (desktopForward) {
        _zombiePos.set(z.x - camera.position.x, 0, z.z - camera.position.z);
        const horizDist = _zombiePos.length();
        if (horizDist >= bestDist + meleeReachBonus || horizDist < 0.01) continue;
        _zombiePos.normalize();
        const fwdDot =
          _zombiePos.x * desktopForward.x + _zombiePos.z * desktopForward.z;
        if (fwdDot < 0.35) continue;
        bestDist = horizDist;
        hitZombie = z;
        isHead = desktopForward.y > -0.05;
      } else {
        // Horizontal XZ distance + vertical body envelope scaled for Giants
        if (_bayonetTip.y < 0.25 || _bayonetTip.y > 2.15 * zScale) continue;
        const dx = z.x - _bayonetTip.x;
        const dz = z.z - _bayonetTip.z;
        const dXZ = Math.hypot(dx, dz);
        if (dXZ < bestDist + meleeReachBonus) {
          bestDist = dXZ;
          hitZombie = z;
          isHead = _bayonetTip.y >= 1.32 * zScale;
        }
      }
    }

    if (desktopForward) {
      // On PC V press always animate the stab lunge
      weapons.triggerBayonetJab(gun.id);
      gun.meleeCooldown = 0.45;
      audio.playBayonetHit();
    }

    if (hitZombie) {
      if (!desktopForward) {
        weapons.triggerBayonetJab(gun.id);
        gun.meleeCooldown = 0.45;
        audio.playBayonetHit();
      }
      const zScale = ZOMBIE_TYPES[hitZombie.type].scale;
      const meleeDmg = isHead ? 20 : 14;
      const res = zombies.damageZombie(gameState, hitZombie.id, meleeDmg, isHead);
      // Slight melee knockback away from cart
      const pushDir = hitZombie.side === 'left' ? -1 : 1;
      hitZombie.x += pushDir * 0.22;

      const fxPos = desktopForward
        ? _zombiePos.set(
            hitZombie.x,
            (isHead ? 1.58 : 1.15) * zScale,
            hitZombie.z,
          )
        : _bayonetTip;
      damageNumbers.spawn(fxPos, res.appliedDamage, 'melee', isHead);
      weapons.spawnSparks(
        fxPos,
        res.armored ? 0xcbd5e1 : isHead ? 0xfacc15 : 0xef4444,
        10,
      );
      weapons.spawnSlashArc(fxPos, camera.position, isHead);
      if (res.killed) audio.playZombiePop();
      dirtyHud = true;
    }
  };

  const interactWithObject = (
    obj: THREE.Object3D,
    vrHand?: HandSide,
  ): boolean => {
    const action = parseInteractAction(obj);
    if (!action) return false;

    if (action === 'nextWave') {
      startNextWave();
      return true;
    }
    if (action === 'crushScrap') {
      crushScrap();
      return true;
    }
    if (action === 'restart') {
      startNewRun();
      return true;
    }
    if (action.startsWith('offer:')) {
      const idx = Number(action.slice(6));
      buyOffer(idx, vrHand);
      return true;
    }
    return false;
  };

  const input = createInputManager(
    renderer.domElement,
    camera,
    gameState,
    weapons,
    {
      shootFromRay,
      onVRGripToggle: handleVRGripToggle,
      reload,
      interactWithObject,
      startNextWave,
      triggerOverdrive,
      selectWeaponByIndex(idx) {
        const gun = gameState.guns[idx];
        if (!gun) return;
        gameState.activeGunId = gun.id;
        emitHudNow();
      },
      cycleAmmoType() {
        const available: AmmoTypeId[] = [
          'standard',
          ...SPECIAL_AMMO_ORDER.filter((t) => gameState.specialAmmo[t] > 0),
        ];
        if (available.length <= 1) return;
        const curIdx = available.indexOf(gameState.desktopAmmoType);
        gameState.desktopAmmoType = available[(curIdx + 1) % available.length];
        emitHudNow();
      },
      jabBayonet() {
        const gun = getPrimaryGun(gameState);
        if (!gun || !gun.hasBayonet) return;
        camera.getWorldDirection(_burstDir);
        performBayonetJab(gun, _burstDir);
      },
      toggleMute() {
        gameState.muted = !gameState.muted;
        audio.setMuted(gameState.muted);
        emitHudNow();
      },
      getInteractables() {
        if (gameState.phase === 'gameover') {
          return gameState.inVR ? world.getGameOverInteractables() : [];
        }
        return gameState.phase === 'shop' && world.isShopInteractive()
          ? world.interactables
          : [];
      },
      getLaserTargetDistance(origin, direction) {
        _raycaster.set(origin, direction);
        _raycaster.far = WEAPONS.pistol.range;

        if (gameState.phase === 'gameover' && gameState.inVR) {
          const goHits = _raycaster.intersectObjects(
            world.getGameOverInteractables(),
            false,
          );
          if (goHits.length > 0) {
            return {
              distance: goHits[0].distance,
              hoveredInteractable: goHits[0].object,
            };
          }
          return { distance: 6, hoveredInteractable: null };
        }

        if (gameState.phase === 'shop' && world.isShopInteractive()) {
          const uiHits = _raycaster.intersectObjects(world.interactables, false);
          if (uiHits.length > 0) {
            return {
              distance: uiHits[0].distance,
              hoveredInteractable: uiHits[0].object,
            };
          }
        }

        const zHits = _raycaster.intersectObjects(zombies.hitTargets, true);
        const valid = zHits.find((h) => Number(h.object.userData?.zombieId) > 0);
        if (valid) {
          return { distance: valid.distance, hoveredInteractable: null };
        }
        return { distance: 26, hoveredInteractable: null };
      },
      onHoverInteractable(obj) {
        world.setHoveredInteractable(obj);
        const nextPrompt = world.getInteractPrompt(obj, gameState);
        if (nextPrompt !== gameState.hoveredPrompt) {
          gameState.hoveredPrompt = nextPrompt;
          dirtyHud = true;
        }
      },
      onPointerLockChange() {
        emitHudNow();
      },
    },
  );

  input.setupVRControllers(cameraRig, renderer);

  renderer.xr.addEventListener('sessionstart', () => {
    input.onEnterVRSession();
    cameraRig.position.set(0, CART_CONFIG.deckY, 0);
    cameraRig.rotation.set(0, 0, 0);
    if (gameState.phase === 'title') {
      startNewRun();
    } else {
      emitHudNow();
    }
  });

  renderer.xr.addEventListener('sessionend', () => {
    input.onExitVRSession();
    emitHudNow();
  });

  const onResize = () => {
    if (renderer.xr.isPresenting) return;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);

  let lastFrameMs = performance.now();
  let titleOrbitAngle = 0;

  renderer.setAnimationLoop((nowMs) => {
    const dt = Math.min(Math.max((nowMs - lastFrameMs) / 1000, 0.0001), 0.05);
    lastFrameMs = nowMs;

    if (gameState.shotCooldownTimer > 0) {
      gameState.shotCooldownTimer = Math.max(0, gameState.shotCooldownTimer - dt);
    }
    for (let i = 0; i < gameState.guns.length; i++) {
      const g = gameState.guns[i];
      if (g.cooldownTimer > 0) {
        g.cooldownTimer = Math.max(0, g.cooldownTimer - dt);
      }
      if (g.meleeCooldown > 0) {
        g.meleeCooldown = Math.max(0, g.meleeCooldown - dt);
      }
      // Continue queued 3-round Burst Carbine shots
      if (g.burstRemaining > 0) {
        g.burstTimer -= dt;
        if (g.burstTimer <= 0) {
          g.burstRemaining -= 1;
          g.burstTimer = WEAPONS[g.weaponId].burstInterval ?? 0.068;
          let ok = false;
          if (gameState.inVR) {
            ok = weapons.getMuzzleRay(g.id, _burstOrigin, _burstDir);
          } else {
            camera.getWorldPosition(_burstOrigin);
            camera.getWorldDirection(_burstDir);
            ok = true;
          }
          if (ok) {
            const shotOk = fireSingleRound(g, _burstOrigin, _burstDir);
            if (!shotOk) g.burstRemaining = 0;
          }
        }
      }
    }
    if (gameState.hitMarker.timer > 0) {
      gameState.hitMarker.timer = Math.max(0, gameState.hitMarker.timer - dt);
      if (gameState.hitMarker.timer === 0) {
        gameState.hitMarker.kind = null;
        dirtyHud = true;
      }
    }
    if (gameState.cartHitFlashTimer > 0) {
      gameState.cartHitFlashTimer = Math.max(0, gameState.cartHitFlashTimer - dt);
      if (gameState.cartHitFlashTimer === 0) dirtyHud = true;
    }
    if (gameState.playerHitFlashTimer > 0) {
      gameState.playerHitFlashTimer = Math.max(
        0,
        gameState.playerHitFlashTimer - dt,
      );
      if (gameState.playerHitFlashTimer === 0) dirtyHud = true;
    }
    if (gameState.playerRegenDelayTimer > 0) {
      gameState.playerRegenDelayTimer = Math.max(
        0,
        gameState.playerRegenDelayTimer - dt,
      );
    } else if (
      gameState.phase !== 'gameover' &&
      gameState.playerHp < gameState.maxPlayerHp
    ) {
      gameState.playerHp = Math.min(
        gameState.maxPlayerHp,
        gameState.playerHp + 18 * dt,
      );
    }

    if (gameState.isReloading) {
      gameState.reloadTimer -= dt;
      if (gameState.reloadTimer <= 0) {
        gameState.isReloading = false;
        gameState.reloadTimer = 0;
        gameState.ammo = gameState.magSize;
        dirtyHud = true;
      }
    }

    input.update(dt);

    if (!gameState.inVR) {
      if (gameState.phase === 'title') {
        titleOrbitAngle += dt * 0.18;
        cameraRig.position.set(0, CART_CONFIG.deckY, 0);
        camera.position.set(
          Math.sin(titleOrbitAngle) * 0.65,
          1.72,
          0.95 + Math.cos(titleOrbitAngle) * 0.25,
        );
        camera.lookAt(0, 1.45, -1.6);
      } else {
        cameraRig.position.set(0, CART_CONFIG.deckY, 0);
        camera.position.set(
          gameState.playerPos.x,
          gameState.playerPos.y,
          gameState.playerPos.z,
        );
        camera.rotation.set(gameState.playerPitch, gameState.playerYaw, 0, 'YXZ');
      }
    }

    if (gameState.phase === 'wave') {
      if (gameState.waveSpawnedZombies < gameState.waveTotalZombies) {
        gameState.waveSpawnTimer -= dt;
        if (gameState.waveSpawnTimer <= 0) {
          gameState.waveSpawnTimer = getWaveSpawnInterval(gameState.wave);
          gameState.waveSpawnedZombies += 1;
          zombies.spawnZombie(gameState, pickZombieTypeForWave(gameState.wave));
          dirtyHud = true;
        }
      } else {
        // Dispatch Trader Truck early on the clear side once <= earlySpawnRemaining remain
        if (!gameState.truckDispatched && gameState.zombies.length > 0) {
          let leftAlive = 0;
          let rightAlive = 0;
          for (let i = 0; i < gameState.zombies.length; i++) {
            const z = gameState.zombies[i];
            if (z.state === 'dying') continue;
            if (z.side === 'left') leftAlive += 1;
            else rightAlive += 1;
          }
          const totalAlive = leftAlive + rightAlive;
          if (totalAlive > 0 && totalAlive <= TRADER_CONFIG.earlySpawnRemaining) {
            if (leftAlive === 0 || rightAlive === 0) {
              const clearSide = leftAlive === 0 ? 'left' : 'right';
              gameState.truckSide = clearSide;
              gameState.truckDispatched = true;
              world.triggerTruckArrival(clearSide, false);
              audio.playTruckArrive();
            }
          }
        }

        if (gameState.zombies.length === 0) {
          gameState.phase = 'shop';
          if (gameState.overdriveCooldownWaves > 0) {
            gameState.overdriveCooldownWaves = Math.max(
              0,
              gameState.overdriveCooldownWaves - 1,
            );
          }
          gameState.shopOffers = rollShopOffers(gameState);
          gameState.soldOffers = [false, false, false, false];
          audio.playRoundClear();
          if (!gameState.truckDispatched) {
            gameState.truckDispatched = true;
            audio.playTruckArrive();
          }
          world.openTruckShop(gameState.truckSide);
          world.refreshShopBoard(gameState);
          emitHudNow();
        }
      }
    }

    if (gameState.phase === 'driving') {
      gameState.driveTimer += dt;
      const driveDur = gameState.overdriveActiveDrive
        ? 2.6
        : CART_CONFIG.driveDuration;
      const maxSpd = gameState.overdriveActiveDrive
        ? CART_CONFIG.driveMaxSpeed * 1.45
        : CART_CONFIG.driveMaxSpeed;
      const t = Math.min(1, gameState.driveTimer / driveDur);
      const speedCurve = Math.sin(t * Math.PI);
      gameState.driveSpeed = maxSpd * Math.pow(speedCurve, 0.72);
      audio.setWindIntensity(
        (gameState.overdriveActiveDrive ? 0.35 : 0.2) + speedCurve * 0.8,
      );

      railClackAccum += gameState.driveSpeed * dt;
      if (railClackAccum >= 7.2) {
        railClackAccum -= 7.2;
        audio.playRailClack(0.35 + speedCurve * 0.65);
      }

      if (t >= 1) {
        gameState.driveSpeed = 0;
        beginWave(gameState.wave + 1);
        emitHudNow();
      }
    } else {
      gameState.driveSpeed = 0;
    }

    zombies.update(
      dt,
      gameState,
      (dmg, zombie) => {
        if (gameState.phase !== 'wave') return;
        gameState.cartHp = Math.max(0, gameState.cartHp - dmg);
        gameState.cartHitFlashTimer = 0.22;
        audio.playCartDamage();
        dirtyHud = true;

        // Barbed Rail thorns counter-damage on the side struck!
        const railLvl =
          zombie.side === 'left'
            ? gameState.upgrades.leftBarbed
            : gameState.upgrades.rightBarbed;
        if (railLvl > 0) {
          const thornDmg = BARBED_RAIL_DAMAGE[Math.min(2, railLvl)];
          const res = zombies.damageZombie(gameState, zombie.id, thornDmg, false);
          _zombiePos.set(
            zombie.side === 'left' ? -1.24 : 1.24,
            1.4,
            zombie.z,
          );
          damageNumbers.spawn(_zombiePos, res.appliedDamage, 'melee');
          weapons.spawnSparks(_zombiePos, res.armored ? 0xcbd5e1 : 0xcbd5e1, 5);
          audio.playBarbedHit();
          if (res.killed) audio.playZombiePop();
        }

        if (gameState.cartHp <= 0) {
          gameState.phase = 'gameover';
          input.exitPointerLock();
          if (gameState.inVR) {
            world.showGameOverPanel(gameState, camera);
          }
          emitHudNow();
        }
      },
      (burnedZombie) => {
        const zScale = ZOMBIE_TYPES[burnedZombie.type].scale;
        _zombiePos.set(burnedZombie.x, 1.1 * zScale, burnedZombie.z);
        weapons.spawnSparks(_zombiePos, 0xff4512, 8);
        audio.playZombiePop();
        dirtyHud = true;
      },
      (burningZombie, burnDmg) => {
        const zScale = ZOMBIE_TYPES[burningZombie.type].scale;
        _zombiePos.set(burningZombie.x, 1.82 * zScale, burningZombie.z);
        damageNumbers.spawn(_zombiePos, burnDmg, 'incendiary');
        _zombiePos.set(burningZombie.x, 1.25 * zScale, burningZombie.z);
        weapons.spawnSparks(_zombiePos, 0xff5a36, 3);
      },
      (shooter, muzzleWorldPos) => {
        if (gameState.phase !== 'wave') return;
        const cfg = ZOMBIE_TYPES[shooter.type];
        audio.playEnemyShot(shooter.type === 'soldier');
        const bulletDmg = cfg.bulletDamage ?? 6;
        const playerHit = Math.random() < (cfg.playerHitChance ?? 0.1);
        const cartHit = Math.random() < (cfg.cartHitChance ?? 0.2);

        if (playerHit) {
          // Non-lethal auto-regenerating personal hit while player health UX is finalized
          gameState.playerHp = Math.max(1, gameState.playerHp - bulletDmg);
          gameState.playerHitFlashTimer = 0.28;
          gameState.playerRegenDelayTimer = 3.0;
          weapons.spawnTracer(muzzleWorldPos, camera.position, false, 0xff7b36);
          dirtyHud = true;
        }

        if (cartHit) {
          _zombiePos.set(
            shooter.side === 'left' ? -1.2 : 1.2,
            1.35 + (Math.random() - 0.5) * 0.4,
            shooter.z,
          );
          weapons.spawnTracer(muzzleWorldPos, _zombiePos, false, 0xffae42);
          weapons.spawnSparks(_zombiePos, 0xf59e0b, 4);
          gameState.cartHp = Math.max(0, gameState.cartHp - bulletDmg);
          gameState.cartHitFlashTimer = 0.2;
          audio.playCartDamage();
          dirtyHud = true;

          if (gameState.cartHp <= 0) {
            gameState.phase = 'gameover';
            input.exitPointerLock();
            if (gameState.inVR) {
              world.showGameOverPanel(gameState, camera);
            }
            emitHudNow();
          }
        } else if (!playerHit) {
          // Whizzing miss tracer across the cart deck
          _zombiePos.set(
            shooter.side === 'left' ? 2.4 : -2.4,
            1.4 + Math.random() * 1.1,
            shooter.z + (Math.random() - 0.5) * 2.2,
          );
          weapons.spawnTracer(muzzleWorldPos, _zombiePos, false, 0xffcc66);
        }
      },
    );

    // Passive VR bayonet contact stab on zombies close to the blade tip
    if (gameState.inVR && gameState.phase === 'wave') {
      for (const g of gameState.guns) {
        if (
          g.hasBayonet &&
          (g.location === 'hand-left' || g.location === 'hand-right')
        ) {
          performBayonetJab(g);
        }
      }
    }

    // Update lightweight flashlight fog-cutting uniform cone
    let flashGun: GunData | undefined;
    if (gameState.inVR) {
      const rGun = getGunInHand(gameState, 'hand-right');
      const lGun = getGunInHand(gameState, 'hand-left');
      flashGun =
        rGun && rGun.hasFlashlight
          ? rGun
          : lGun && lGun.hasFlashlight
            ? lGun
            : undefined;
    } else {
      const pGun = getPrimaryGun(gameState);
      if (pGun?.hasFlashlight) flashGun = pGun;
    }

    if (flashGun && gameState.phase !== 'title') {
      if (gameState.inVR) {
        weapons.getMuzzleRay(flashGun.id, _flashOrigin, _flashDir);
      } else {
        camera.getWorldPosition(_flashOrigin);
        camera.getWorldDirection(_flashDir);
      }
      FOG_UNIFORMS.uFlashOrigin.value.copy(_flashOrigin);
      FOG_UNIFORMS.uFlashDir.value.copy(_flashDir);
      FOG_UNIFORMS.uFlashActive.value = 1.0;
    } else {
      FOG_UNIFORMS.uFlashActive.value = 0.0;
    }

    weapons.syncEquipmentAndBelt(
      dt,
      gameState,
      camera,
      world.ammoAnchors,
      world.scrapAnchor,
    );
    updateVRInteractions(dt);
    weapons.update(dt, gameState.isReloading, 0);
    damageNumbers.update(dt);
    world.update(dt, gameState, () => {
      audio.playTruckOpen();
    });

    renderer.render(scene, camera);

    hudTimer += dt;
    if (dirtyHud || hudTimer >= 0.1) {
      emitHudNow();
    }
  });

  emitHudNow();

  return {
    startDesktopPlay() {
      audio.unlock();
      startNewRun();
    },
    async enterVR() {
      audio.unlock();
      if (!navigator.xr) return;
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      await renderer.xr.setSession(session);
    },
    restartGame() {
      audio.unlock();
      startNewRun();
    },
    startNextWave() {
      audio.unlock();
      startNextWave();
    },
    reload() {
      audio.unlock();
      reload();
    },
    toggleMute() {
      audio.unlock();
      gameState.muted = !gameState.muted;
      audio.setMuted(gameState.muted);
      emitHudNow();
    },
    togglePointerLock() {
      audio.unlock();
      input.togglePointerLock();
    },
    dispose() {
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      input.dispose();
      zombies.dispose();
      damageNumbers.dispose();
      weapons.dispose();
      world.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
