import * as THREE from 'three';
import { audio } from './audio';
import {
  AMMO_BOX_CONFIG,
  BELT_CONFIG,
  CART_CONFIG,
  COLORS,
  FOG_DENSITY,
  FOG_UNIFORMS,
  MAG_TIERS,
  TRADER_CONFIG,
  UPGRADES,
  WEAPONS,
  getWaveSpawnInterval,
  getWaveZombieCount,
  pickZombieTypeForWave,
} from './config';
import { createInputManager, parseInteractAction } from './input';
import {
  BeltMagSlot,
  HandSide,
  HolsterSlot,
  HudSnapshot,
  buildHudSnapshot,
  gameState,
  getEffectiveDamageForGun,
  getEffectiveFireInterval,
  getFirstFreeHolster,
  getFirstFreeMagSlot,
  getFreeHands,
  getGunInHand,
  getGunInHolster,
  getLoadedMagForGun,
  getMagAtLocation,
  getMagInHand,
  getOfferCost,
  getPrimaryGun,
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
    gameState.truckDispatched = false;
    gameState.hoveredPrompt = null;
    audio.setWindIntensity(0.15);
    dirtyHud = true;
  };

  const startNewRun = () => {
    zombies.clearAll(gameState);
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
      } else {
        targetGun.hasExtendedBarrel = true;
      }
      gameState.cash -= cost;
      gameState.soldOffers[offerIndex] = true;
      audio.playCashDing();
      world.refreshShopBoard(gameState);
      emitHudNow();
      return;
    }

    if (offer.kind === 'weapon') {
      if (gameState.guns.some((g) => g.weaponId === offer.weaponId)) {
        rejectBuy();
        return;
      }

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

      const newMagId = gameState.nextMagId++;
      const newGunId = gameState.nextGunId++;
      gameState.magazines.push({
        id: newMagId,
        ammo: 10,
        maxAmmo: 10,
        ammoType: 'standard',
        location: 'gun',
        refillAccum: 0,
      });
      gameState.guns.push({
        id: newGunId,
        weaponId: offer.weaponId,
        location: targetLoc,
        loadedMagId: newMagId,
        hasLaser: false,
        hasReflex: false,
        hasExtendedBarrel: false,
        cooldownTimer: 0,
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

    // Holdable magazine (10/20/30/50/100) — strictly requires the triggering hand to be empty in VR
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
    if (!scrapMag) return;
    const refund = MAG_TIERS[scrapMag.maxAmmo].scrapRefund;
    gameState.magazines = gameState.magazines.filter((m) => m.id !== scrapMag.id);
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

    world.triggerTruckDeparture();
    audio.playTruckDepart();
    gameState.phase = 'driving';
    gameState.driveTimer = 0;
    gameState.driveSpeed = 0;
    gameState.hoveredPrompt = null;
    railClackAccum = 0;
    if (!gameState.inVR) {
      gameState.ammo = gameState.magSize;
    }
    audio.playRailClack(0.5);
    emitHudNow();
  };

  type HandInteractTarget =
    | { kind: 'magWell'; gunId: number; canInsert: boolean; dist: number }
    | { kind: 'belt'; slot: BeltMagSlot; dist: number }
    | { kind: 'holster'; slot: HolsterSlot; dist: number }
    | { kind: 'ammobox'; dist: number }
    | { kind: 'scrap'; dist: number };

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

    // 2. Front belt clip slots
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

    // 3. Hip holsters
    if (!heldMag) {
      for (const h of weapons.holsterSlots) {
        const occupied = Boolean(getGunInHolster(gameState, h.slot));
        if (heldGun && occupied) continue;
        if (!heldGun && !occupied) continue;
        h.anchor.getWorldPosition(_slotPos);
        const d = handPos.distanceTo(_slotPos);
        if (d <= BELT_CONFIG.holsterGrabRadius) {
          consider({ kind: 'holster', slot: h.slot, dist: d });
        }
      }
    }

    // 4. Rear ammo box
    if (!heldGun) {
      const hasBoxMag = Boolean(getMagAtLocation(gameState, 'ammobox'));
      if (heldMag || hasBoxMag) {
        world.ammoRefillAnchor.getWorldPosition(_ammoBoxPos);
        const d = handPos.distanceTo(_ammoBoxPos);
        if (d <= AMMO_BOX_CONFIG.interactRadius) {
          consider({ kind: 'ammobox', dist: d });
        }
      }
    }

    // 5. Trader Truck Scrap Tray (shop phase & open only, safe two-step drop)
    if (gameState.phase === 'shop' && world.isShopInteractive() && !heldGun) {
      const hasScrapMag = Boolean(getMagAtLocation(gameState, 'scrap'));
      if (heldMag || hasScrapMag) {
        world.scrapAnchor.getWorldPosition(_scrapPos);
        const d = handPos.distanceTo(_scrapPos);
        if (d <= TRADER_CONFIG.scrapInteractRadius) {
          consider({ kind: 'scrap', dist: d });
        }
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
      if (heldGun && !getGunInHolster(gameState, target.slot)) {
        heldGun.location = target.slot;
        audio.playHolster();
        dirtyHud = true;
      } else if (!heldGun) {
        const holsteredGun = getGunInHolster(gameState, target.slot);
        if (holsteredGun) {
          holsteredGun.location = hand;
          audio.playHolster();
          dirtyHud = true;
        }
      }
      return;
    }

    if (target.kind === 'ammobox') {
      const existing = getMagAtLocation(gameState, 'ammobox');
      if (heldMag) {
        if (existing) existing.location = hand;
        heldMag.location = 'ammobox';
        audio.playHolster();
        dirtyHud = true;
      } else if (existing) {
        existing.location = hand;
        audio.playHolster();
        dirtyHud = true;
      }
      return;
    }

    if (target.kind === 'scrap') {
      const existing = getMagAtLocation(gameState, 'scrap');
      if (heldMag) {
        if (existing) existing.location = hand;
        heldMag.location = 'scrap';
        audio.playHolster();
        dirtyHud = true;
      } else if (existing) {
        existing.location = hand;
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
      world.setAmmoBoxHighlight(false, false);
      world.setScrapHighlight(false, false);
      return;
    }

    const hasLeft = weapons.getHandWorldPosition('hand-left', _leftHandPos);
    const hasRight = weapons.getHandWorldPosition('hand-right', _rightHandPos);

    // Ammo Box refilling (3 bullets/sec for clip inside box OR held right over box)
    world.ammoRefillAnchor.getWorldPosition(_ammoBoxPos);
    let anyRefilling = false;
    for (const mag of gameState.magazines) {
      const inBox = mag.location === 'ammobox';
      const heldNearBox =
        (mag.location === 'hand-left' &&
          hasLeft &&
          _leftHandPos.distanceTo(_ammoBoxPos) <= AMMO_BOX_CONFIG.interactRadius) ||
        (mag.location === 'hand-right' &&
          hasRight &&
          _rightHandPos.distanceTo(_ammoBoxPos) <= AMMO_BOX_CONFIG.interactRadius);

      if ((inBox || heldNearBox) && mag.ammo < mag.maxAmmo) {
        mag.refillAccum += AMMO_BOX_CONFIG.refillRate * dt;
        const add = Math.floor(mag.refillAccum);
        if (add > 0) {
          mag.refillAccum -= add;
          mag.ammo = Math.min(mag.maxAmmo, mag.ammo + add);
          audio.playAmmoTick();
          dirtyHud = true;
        }
        anyRefilling = true;
      } else {
        mag.refillAccum = 0;
      }
    }

    const leftTarget = hasLeft ? resolveHandTarget('hand-left', _leftHandPos) : null;
    const rightTarget = hasRight ? resolveHandTarget('hand-right', _rightHandPos) : null;

    const handNearAmmoBox =
      leftTarget?.kind === 'ammobox' || rightTarget?.kind === 'ammobox';
    world.setAmmoBoxHighlight(handNearAmmoBox, anyRefilling);

    const handNearScrap =
      leftTarget?.kind === 'scrap' || rightTarget?.kind === 'scrap';
    world.setScrapHighlight(
      handNearScrap,
      gameState.phase === 'shop' &&
        world.isShopInteractive() &&
        Boolean(getMagAtLocation(gameState, 'scrap')),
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
      const active =
        (leftTarget?.kind === 'belt' && leftTarget.slot === b.slot) ||
        (rightTarget?.kind === 'belt' && rightTarget.slot === b.slot);
      weapons.setBeltSlotHighlight(b.slot, active);
    }

    for (const h of weapons.holsterSlots) {
      const active =
        (leftTarget?.kind === 'holster' && leftTarget.slot === h.slot) ||
        (rightTarget?.kind === 'holster' && rightTarget.slot === h.slot);
      weapons.setHolsterHighlight(h.slot, active);
    }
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
    if (gun.cooldownTimer > 0) return;

    if (gameState.inVR) {
      const loadedMag = getLoadedMagForGun(gameState, gun);
      if (!loadedMag || loadedMag.ammo <= 0) {
        gun.cooldownTimer = 0.22;
        audio.playDryFire();
        return;
      }
      loadedMag.ammo -= 1;
    }
    // Desktop (!inVR) has infinite ammo for quick testing

    const cfg = WEAPONS[gun.weaponId];
    const fireInterval = getEffectiveFireInterval(gun);
    gun.cooldownTimer = fireInterval;
    gameState.shotCooldownTimer = fireInterval;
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
    let anyHit = false;
    let anyHeadshot = false;
    let anyKill = false;

    for (let p = 0; p < cfg.pellets; p++) {
      _pelletDir.copy(direction);
      if (cfg.spread > 0) {
        // Uniform disk sampling for a tight natural cone (even on shotgun)
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random()) * cfg.spread;
        _pelletDir.addScaledVector(_sideAxis, Math.cos(angle) * radius);
        _pelletDir.addScaledVector(_perpUp, Math.sin(angle) * radius);
        _pelletDir.normalize();
      }

      _raycaster.set(origin, _pelletDir);
      _raycaster.far = cfg.range;

      const hits = _raycaster.intersectObjects(zombies.hitTargets, true);
      let endPoint = _hitPoint.copy(origin).addScaledVector(_pelletDir, cfg.range);
      let wasHeadshot = false;

      const validHit = hits.find((h) => Number(h.object.userData?.zombieId) > 0);
      if (validHit) {
        endPoint = validHit.point;
        const zombieId = Number(validHit.object.userData.zombieId);
        wasHeadshot = Boolean(validHit.object.userData.isHead);
        const dmg = wasHeadshot ? baseDmg * cfg.headshotMultiplier : baseDmg;

        const result = zombies.damageZombie(gameState, zombieId, dmg, wasHeadshot);
        anyHit = true;
        if (wasHeadshot) anyHeadshot = true;
        if (result.killed) anyKill = true;

        weapons.spawnSparks(
          validHit.point,
          wasHeadshot ? 0xffe066 : 0xef4444,
          wasHeadshot ? 6 : 4,
        );
      } else {
        const groundHit = _raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
        if (groundHit && origin.distanceTo(groundHit) < cfg.range) {
          endPoint = groundHit;
          weapons.spawnSparks(groundHit, 0x94a3b8, 2);
        }
      }

      weapons.spawnTracer(_muzzleWorld, endPoint, wasHeadshot);
    }

    if (anyHit) {
      audio.playZombieHit(anyHeadshot);
      if (anyKill) audio.playZombiePop();
      gameState.hitMarker.kind = anyHeadshot ? 'head' : 'body';
      gameState.hitMarker.timer = 0.18;
    }

    emitHudNow();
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
      selectWeaponByIndex(idx) {
        const gun = gameState.guns[idx];
        if (!gun) return;
        gameState.activeGunId = gun.id;
        emitHudNow();
      },
      toggleMute() {
        gameState.muted = !gameState.muted;
        audio.setMuted(gameState.muted);
        emitHudNow();
      },
      getInteractables() {
        return gameState.phase === 'shop' && world.isShopInteractive()
          ? world.interactables
          : [];
      },
      getLaserTargetDistance(origin, direction) {
        _raycaster.set(origin, direction);
        _raycaster.far = WEAPONS.pistol.range;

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
          gameState.shopOffers = rollShopOffers(gameState);
          gameState.soldOffers = [false, false, false, false];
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
      const t = Math.min(1, gameState.driveTimer / CART_CONFIG.driveDuration);
      const speedCurve = Math.sin(t * Math.PI);
      gameState.driveSpeed =
        CART_CONFIG.driveMaxSpeed * Math.pow(speedCurve, 0.72);
      audio.setWindIntensity(0.2 + speedCurve * 0.8);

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

    zombies.update(dt, gameState, (dmg) => {
      if (gameState.phase !== 'wave') return;
      gameState.cartHp = Math.max(0, gameState.cartHp - dmg);
      gameState.cartHitFlashTimer = 0.22;
      audio.playCartDamage();
      dirtyHud = true;

      if (gameState.cartHp <= 0) {
        gameState.phase = 'gameover';
        input.exitPointerLock();
        emitHudNow();
      }
    });

    weapons.syncEquipmentAndBelt(
      dt,
      gameState,
      camera,
      world.ammoRefillAnchor,
      world.scrapAnchor,
    );
    updateVRInteractions(dt);
    weapons.update(dt, gameState.isReloading, 0);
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
      weapons.dispose();
      world.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
