import * as THREE from 'three';
import { audio } from './audio';
import { CART_CONFIG, WEAPONS } from './config';
import { GameState, HandSide, getGunInHand, getPrimaryGun } from './state';
import { WeaponSystem } from './weapons';
import { WorldInteractAction } from './world';

export interface GameActions {
  shootFromRay: (
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    vrHand?: HandSide,
  ) => void;
  onVRGripToggle: (hand: HandSide) => void;
  reload: () => void;
  interactWithObject: (
    obj: THREE.Object3D,
    vrHand?: HandSide,
    secondary?: boolean,
  ) => boolean;
  startNextWave: () => void;
  triggerOverdrive: () => void;
  tryPressDepartButton?: (
    hand: HandSide,
    origin: THREE.Vector3,
    direction: THREE.Vector3,
  ) => boolean;
  selectWeaponByIndex: (idx: number) => void;
  cycleAmmoType: () => void;
  cycleThrowable: () => void;
  setThrowPreview: (
    origin: THREE.Vector3 | null,
    direction: THREE.Vector3 | null,
    vrHand?: HandSide,
  ) => void;
  releaseThrowable: (
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    vrHand?: HandSide,
  ) => boolean;
  jabBayonet: () => void;
  toggleMute: () => void;
  onDebugJump?: () => void;
  getInteractables: () => THREE.Object3D[];
  getLaserTargetDistance: (origin: THREE.Vector3, direction: THREE.Vector3) => {
    distance: number;
    hoveredInteractable: THREE.Object3D | null;
  };
  onHoverInteractable: (obj: THREE.Object3D | null) => void;
  onPointerLockChange: (locked: boolean) => void;
}

export interface InputManager {
  update: (dt: number) => void;
  isTriggerHeld: (vrHand?: HandSide) => boolean;
  togglePointerLock: () => void;
  exitPointerLock: () => void;
  setupVRControllers: (cameraRig: THREE.Group, renderer: THREE.WebGLRenderer) => void;
  onEnterVRSession: () => void;
  onExitVRSession: () => void;
  dispose: () => void;
}

const _origin = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _rotMatrix = new THREE.Matrix4();
const _raycaster = new THREE.Raycaster();

export function createInputManager(
  canvas: HTMLCanvasElement,
  camera: THREE.PerspectiveCamera,
  state: GameState,
  weapons: WeaponSystem,
  actions: GameActions,
): InputManager {
  const keys = new Set<string>();
  let isRightDragging = false;
  let isLeftMouseDown = false;
  const vrTriggerHeld: Record<HandSide, boolean> = {
    'hand-left': false,
    'hand-right': false,
  };
  const vrThrowAiming: Record<HandSide, boolean> = {
    'hand-left': false,
    'hand-right': false,
  };
  let pcThrowAiming = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let hoveredShopObj: THREE.Object3D | null = null;
  let cursorHoveredObj: THREE.Object3D | null = null;

  let cameraRigRef: THREE.Group | null = null;
  let vrController0: THREE.XRTargetRaySpace | null = null;
  let vrController1: THREE.XRTargetRaySpace | null = null;
  let leftController: THREE.XRTargetRaySpace | null = null;
  let rightController: THREE.XRTargetRaySpace | null = null;
  let leftInputSource: XRInputSource | null = null;
  let rightInputSource: XRInputSource | null = null;
  let debugJumpCooldown = 0;

  const getHandForController = (ctrl: THREE.XRTargetRaySpace): HandSide => {
    if (ctrl === leftController) return 'hand-left';
    if (ctrl === rightController) return 'hand-right';
    return ctrl === vrController0 ? 'hand-right' : 'hand-left';
  };

  const syncWeaponsControllers = () => {
    if (!cameraRigRef) return;
    weapons.setVRControllers(cameraRigRef, leftController, rightController);
  };

  const getCenterRay = () => {
    camera.getWorldPosition(_origin);
    camera.getWorldDirection(_dir);
  };

  const getCursorRay = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, camera);
    _origin.copy(_raycaster.ray.origin);
    _dir.copy(_raycaster.ray.direction);
  };

  const tryInteractFromRay = (
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    vrHand?: HandSide,
  ): boolean => {
    const interactables = actions.getInteractables();
    if (interactables.length === 0) return false;
    _raycaster.set(origin, direction);
    _raycaster.far = 12;
    const hits = _raycaster.intersectObjects(interactables, false);
    if (hits.length > 0) {
      return actions.interactWithObject(hits[0].object, vrHand, false);
    }
    return false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    audio.unlock();
    keys.add(e.code);

    if (e.code === 'KeyR') {
      actions.reload();
    } else if (e.code === 'KeyM') {
      actions.toggleMute();
    } else if (!e.repeat && e.code === 'F9') {
      e.preventDefault();
      actions.onDebugJump?.();
    } else if (e.code === 'Tab' && !state.inVR) {
      e.preventDefault();
      actions.cycleAmmoType();
    } else if (!e.repeat && e.code === 'KeyT' && !state.inVR) {
      actions.cycleThrowable();
    } else if (
      !e.repeat &&
      e.code === 'KeyG' &&
      !state.inVR &&
      state.phase !== 'title' &&
      state.phase !== 'gameover'
    ) {
      if (state.desktopThrowable && state.throwableReserve[state.desktopThrowable] > 0) {
        pcThrowAiming = true;
      }
    } else if (!e.repeat && e.code === 'KeyV' && !state.inVR) {
      actions.jabBayonet();
    } else if (!e.repeat && e.code === 'KeyO' && !state.inVR) {
      actions.triggerOverdrive();
    } else if (!e.repeat && e.code.startsWith('Digit') && !state.inVR) {
      const num = Number(e.code.slice(5));
      const idx = num === 0 ? 9 : num - 1;
      if (idx >= 0 && idx <= 9) {
        actions.selectWeaponByIndex(idx);
      }
    } else if (
      !e.repeat &&
      state.phase !== 'title' &&
      state.phase !== 'gameover' &&
      (e.code === 'KeyE' || e.code === 'KeyF')
    ) {
      const target = hoveredShopObj ?? cursorHoveredObj;
      if (target) {
        actions.interactWithObject(target, undefined, e.code === 'KeyF');
      }
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
    if (e.code === 'KeyG' && pcThrowAiming) {
      pcThrowAiming = false;
      actions.setThrowPreview(null, null);
      if (!state.inVR && state.phase !== 'title' && state.phase !== 'gameover') {
        getCenterRay();
        actions.releaseThrowable(_origin, _dir);
      }
    }
  };

  const onMouseDown = (e: MouseEvent) => {
    audio.unlock();
    if (state.inVR) return;
    if (state.phase === 'title' || state.phase === 'gameover') return;

    if (e.button === 2) {
      isRightDragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      return;
    }

    if (e.button === 0) {
      if (
        state.phase === 'shop' ||
        state.phase === 'station' ||
        state.phase === 'wave' ||
        state.phase === 'driving'
      ) {
        if (state.pointerLocked) {
          getCenterRay();
          if (tryInteractFromRay(_origin, _dir)) return;
        } else {
          // Try cursor click first, then center crosshair
          getCursorRay(e.clientX, e.clientY);
          if (tryInteractFromRay(_origin, _dir)) return;
          getCenterRay();
          if (tryInteractFromRay(_origin, _dir)) return;
        }
      }

      isLeftMouseDown = true;
      if (
        state.phase === 'wave' ||
        state.phase === 'driving' ||
        state.phase === 'shop' ||
        state.phase === 'station'
      ) {
        getCenterRay();
        actions.shootFromRay(_origin, _dir);
      }
    }
  };

  const onMouseUp = (e: MouseEvent) => {
    if (e.button === 2) {
      isRightDragging = false;
    } else if (e.button === 0) {
      isLeftMouseDown = false;
    }
  };

  const onMouseMove = (e: MouseEvent) => {
    if (state.inVR) return;

    if (state.pointerLocked) {
      const sens = 0.0022;
      state.playerYaw -= e.movementX * sens;
      state.playerPitch = THREE.MathUtils.clamp(
        state.playerPitch - e.movementY * sens,
        -1.15,
        1.15,
      );
      cursorHoveredObj = null;
    } else if (isRightDragging) {
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      const sens = 0.0042;
      state.playerYaw -= dx * sens;
      state.playerPitch = THREE.MathUtils.clamp(
        state.playerPitch - dy * sens,
        -1.15,
        1.15,
      );
      cursorHoveredObj = null;
    } else if (
      state.phase === 'shop' ||
      state.phase === 'station' ||
      state.phase === 'wave' ||
      state.phase === 'driving'
    ) {
      getCursorRay(e.clientX, e.clientY);
      const interactables = actions.getInteractables();
      if (interactables.length > 0) {
        _raycaster.set(_origin, _dir);
        _raycaster.far = 12;
        const hits = _raycaster.intersectObjects(interactables, false);
        cursorHoveredObj = hits.length > 0 ? hits[0].object : null;
      } else {
        cursorHoveredObj = null;
      }
    } else {
      cursorHoveredObj = null;
    }
  };

  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  const onPointerLockChange = () => {
    const locked = document.pointerLockElement === canvas;
    state.pointerLocked = locked;
    actions.onPointerLockChange(locked);
  };

  const onBlur = () => {
    keys.clear();
    isRightDragging = false;
    isLeftMouseDown = false;
    pcThrowAiming = false;
    actions.setThrowPreview(null, null);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);
  document.addEventListener('pointerlockchange', onPointerLockChange);

  const _vrPointerEuler = new THREE.Euler(-0.22, 0, 0);
  const _vrPointerOffset = new THREE.Vector3(0, -0.015, -0.03);

  const getControllerHandRay = (
    controller: THREE.XRTargetRaySpace,
    outOrigin: THREE.Vector3,
    outDir: THREE.Vector3,
  ) => {
    controller.updateMatrixWorld(true);
    _rotMatrix.identity().extractRotation(controller.matrixWorld);
    outOrigin.copy(_vrPointerOffset).applyMatrix4(controller.matrixWorld);
    outDir.set(0, 0, -1).applyEuler(_vrPointerEuler).applyMatrix4(_rotMatrix).normalize();
  };

  const getControllerRay = (
    controller: THREE.XRTargetRaySpace,
    outOrigin: THREE.Vector3,
    outDir: THREE.Vector3,
  ) => {
    const hand = getHandForController(controller);
    const heldGun = getGunInHand(state, hand);
    if (heldGun && weapons.isControllerHoldingGun(controller)) {
      if (weapons.getMuzzleRay(heldGun.id, outOrigin, outDir)) {
        return;
      }
    }
    getControllerHandRay(controller, outOrigin, outDir);
  };

  const handleVRSelectStart = (controller: THREE.XRTargetRaySpace) => {
    audio.unlock();
    if (!state.inVR) return;
    const hand = getHandForController(controller);

    if (
      state.phase === 'shop' ||
      state.phase === 'station' ||
      state.phase === 'gameover'
    ) {
      // Match the exact hand-attached yellow pointing line
      getControllerHandRay(controller, _origin, _dir);
      if (tryInteractFromRay(_origin, _dir, hand)) {
        return;
      }
    }

    if (state.phase === 'wave' && state.hasOverdrive && state.overdriveCooldownWaves === 0) {
      getControllerHandRay(controller, _origin, _dir);
      if (actions.tryPressDepartButton?.(hand, _origin, _dir)) {
        return;
      }
    }

    getControllerRay(controller, _origin, _dir);
    vrTriggerHeld[hand] = true;
    if (
      state.phase === 'wave' ||
      state.phase === 'driving' ||
      state.phase === 'shop' ||
      state.phase === 'station'
    ) {
      if (state.heldThrowables[hand]) {
        vrThrowAiming[hand] = true;
      } else if (getGunInHand(state, hand)) {
        actions.shootFromRay(_origin, _dir, hand);
      }
    }
  };

  const handleVRSelectEnd = (controller: THREE.XRTargetRaySpace) => {
    const hand = getHandForController(controller);
    vrTriggerHeld[hand] = false;
    if (vrThrowAiming[hand]) {
      vrThrowAiming[hand] = false;
      actions.setThrowPreview(null, null, hand);
      if (state.inVR && state.heldThrowables[hand]) {
        getControllerHandRay(controller, _origin, _dir);
        actions.releaseThrowable(_origin, _dir, hand);
      }
    }
  };

  const handleVRSqueezeStart = (controller: THREE.XRTargetRaySpace) => {
    audio.unlock();
    if (!state.inVR) return;
    const hand = getHandForController(controller);
    actions.onVRGripToggle(hand);
  };

  return {
    setupVRControllers(cameraRig: THREE.Group, renderer: THREE.WebGLRenderer) {
      cameraRigRef = cameraRig;
      vrController0 = renderer.xr.getController(0);
      vrController1 = renderer.xr.getController(1);
      cameraRig.add(vrController0);
      cameraRig.add(vrController1);

      const bindController = (ctrl: THREE.XRTargetRaySpace) => {
        ctrl.addEventListener('connected', (event) => {
          const source = (event as unknown as { data: XRInputSource }).data;
          if (!source) return;

          if (source.handedness === 'left') {
            if (rightController === ctrl) {
              rightController = null;
              rightInputSource = null;
            }
            leftController = ctrl;
            leftInputSource = source;
          } else if (source.handedness === 'right') {
            if (leftController === ctrl) {
              leftController = null;
              leftInputSource = null;
            }
            rightController = ctrl;
            rightInputSource = source;
          } else if (!rightController || rightController === ctrl) {
            rightController = ctrl;
            rightInputSource = source;
          } else if (!leftController || leftController === ctrl) {
            leftController = ctrl;
            leftInputSource = source;
          }
          syncWeaponsControllers();
        });

        ctrl.addEventListener('disconnected', (event) => {
          const source = (event as unknown as { data: XRInputSource }).data;
          if (ctrl === leftController || (source && source === leftInputSource)) {
            leftController = null;
            leftInputSource = null;
          }
          if (ctrl === rightController || (source && source === rightInputSource)) {
            rightController = null;
            rightInputSource = null;
          }
          syncWeaponsControllers();
        });

        ctrl.addEventListener('selectstart', () => {
          handleVRSelectStart(ctrl);
        });

        ctrl.addEventListener('selectend', () => {
          handleVRSelectEnd(ctrl);
        });

        ctrl.addEventListener('squeezestart', () => {
          handleVRSqueezeStart(ctrl);
        });
      };

      bindController(vrController0);
      bindController(vrController1);
    },

    onEnterVRSession() {
      state.inVR = true;
      isLeftMouseDown = false;
      pcThrowAiming = false;
      vrTriggerHeld['hand-left'] = false;
      vrTriggerHeld['hand-right'] = false;
      vrThrowAiming['hand-left'] = false;
      vrThrowAiming['hand-right'] = false;
      actions.setThrowPreview(null, null);
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      }
      if (!rightController && !leftController) {
        rightController = vrController0;
        leftController = vrController1;
      }
      syncWeaponsControllers();
    },

    onExitVRSession() {
      state.inVR = false;
      vrTriggerHeld['hand-left'] = false;
      vrTriggerHeld['hand-right'] = false;
      vrThrowAiming['hand-left'] = false;
      vrThrowAiming['hand-right'] = false;
      pcThrowAiming = false;
      actions.setThrowPreview(null, null);
      weapons.attachToDesktopCamera(camera);
      weapons.setLaserDistance(null, null);
      weapons.setHandPointer('hand-left', null);
      weapons.setHandPointer('hand-right', null);
      hoveredShopObj = null;
      cursorHoveredObj = null;
      actions.onHoverInteractable(null);
    },

    togglePointerLock() {
      if (state.inVR) return;
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      } else {
        canvas.requestPointerLock?.();
      }
    },

    exitPointerLock() {
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      }
    },

    isTriggerHeld(vrHand?: HandSide) {
      if (state.inVR) {
        if (vrHand) {
          return Boolean(vrTriggerHeld[vrHand] && !vrThrowAiming[vrHand]);
        }
        return Boolean(
          (vrTriggerHeld['hand-left'] && !vrThrowAiming['hand-left']) ||
            (vrTriggerHeld['hand-right'] && !vrThrowAiming['hand-right']),
        );
      }
      return isLeftMouseDown;
    },

    update(dt: number) {
      if (debugJumpCooldown > 0) {
        debugJumpCooldown = Math.max(0, debugJumpCooldown - dt);
      }
      if (state.inVR) {
        // VR Debug shortcut: press BOTH thumbstick clicks (L3 + R3) together to jump to Stop 25
        if (
          debugJumpCooldown <= 0 &&
          leftInputSource?.gamepad?.buttons[3]?.pressed &&
          rightInputSource?.gamepad?.buttons[3]?.pressed
        ) {
          debugJumpCooldown = 1.0;
          actions.onDebugJump?.();
        }
        // Live arc preview while holding Trigger with a throwable in hand
        let showedPreview = false;
        for (const hand of ['hand-right', 'hand-left'] as const) {
          if (!vrThrowAiming[hand] || !state.heldThrowables[hand]) continue;
          const ctrl = hand === 'hand-left' ? leftController : rightController;
          if (ctrl) {
            getControllerHandRay(ctrl, _origin, _dir);
            actions.setThrowPreview(_origin, _dir, hand);
            showedPreview = true;
            break;
          }
        }
        if (!showedPreview) {
          actions.setThrowPreview(null, null);
        }

        // Full-auto firing for any held VR trigger holding an automatic gun
        if (
          state.phase === 'wave' ||
          state.phase === 'driving' ||
          state.phase === 'shop' ||
          state.phase === 'station'
        ) {
          for (const hand of ['hand-left', 'hand-right'] as const) {
            if (!vrTriggerHeld[hand] || vrThrowAiming[hand]) continue;
            const ctrl = hand === 'hand-left' ? leftController : rightController;
            const gun = getGunInHand(state, hand);
            if (ctrl && gun && WEAPONS[gun.weaponId].auto) {
              getControllerRay(ctrl, _origin, _dir);
              actions.shootFromRay(_origin, _dir, hand);
            }
          }
        }

        // Yellow pointing lines stay attached directly to hands in shop, station & gameover (works even when weapons are holstered!)
        if (
          state.phase === 'shop' ||
          state.phase === 'station' ||
          state.phase === 'gameover'
        ) {
          let hovered: THREE.Object3D | null = null;
          for (const hand of ['hand-left', 'hand-right'] as const) {
            const ctrl = hand === 'hand-left' ? leftController : rightController;
            if (!ctrl) {
              weapons.setHandPointer(hand, null);
              continue;
            }
            getControllerHandRay(ctrl, _origin, _dir);
            const ptr = actions.getLaserTargetDistance(_origin, _dir);
            weapons.setHandPointer(hand, Math.min(12, ptr.distance));
            if (ptr.hoveredInteractable) {
              hovered = ptr.hoveredInteractable;
            }
          }
          actions.onHoverInteractable(hovered);
        } else {
          weapons.setHandPointer('hand-left', null);
          weapons.setHandPointer('hand-right', null);
          actions.onHoverInteractable(null);
        }

        // Independent red Laser attachment beams on ALL held guns (dual-wield ready!)
        for (const gun of state.guns) {
          const isHeld =
            gun.location === 'hand-left' || gun.location === 'hand-right';
          const ctrl =
            gun.location === 'hand-left'
              ? leftController
              : gun.location === 'hand-right'
                ? rightController
                : null;
          if (isHeld && ctrl && gun.hasLaser) {
            getControllerRay(ctrl, _origin, _dir);
            const laser = actions.getLaserTargetDistance(_origin, _dir);
            weapons.setLaserDistance(gun.id, laser.distance, 'combat');
          } else {
            weapons.setLaserDistance(gun.id, null);
          }
        }
        return;
      }

      if (state.phase !== 'title' && state.phase !== 'gameover') {
        const activeGun = getPrimaryGun(state);

        // Live throw arc preview on Desktop while holding G
        if (
          pcThrowAiming &&
          state.desktopThrowable &&
          state.throwableReserve[state.desktopThrowable] > 0
        ) {
          getCenterRay();
          actions.setThrowPreview(_origin, _dir);
        } else {
          actions.setThrowPreview(null, null);
        }

        // Full-auto firing on PC when holding left mouse button
        if (isLeftMouseDown && activeGun && WEAPONS[activeGun.weaponId].auto) {
          getCenterRay();
          actions.shootFromRay(_origin, _dir);
        }

        // Desktop Laser Sight rendering (visible on PC too whenever active gun has laser!)
        weapons.setLaserDistance(null, null);
        if (activeGun && activeGun.hasLaser) {
          getCenterRay();
          const laser = actions.getLaserTargetDistance(_origin, _dir);
          weapons.setLaserDistance(activeGun.id, laser.distance, 'combat');
        }

        // Center-crosshair hover check for shop/station panels and placed turret bases
        if (
          state.phase === 'shop' ||
          state.phase === 'station' ||
          state.phase === 'wave' ||
          state.phase === 'driving'
        ) {
          getCenterRay();
          const interactables = actions.getInteractables();
          if (interactables.length > 0) {
            _raycaster.set(_origin, _dir);
            _raycaster.far = 12;
            const hits = _raycaster.intersectObjects(interactables, false);
            hoveredShopObj = hits.length > 0 ? hits[0].object : null;
          } else {
            hoveredShopObj = null;
          }
          actions.onHoverInteractable(hoveredShopObj ?? cursorHoveredObj);
        } else {
          hoveredShopObj = null;
          cursorHoveredObj = null;
          actions.onHoverInteractable(null);
        }

        // Desktop look via Q / E keys (E interacts instead of turning when hovering an interactable)
        const turnSpeed = 2.05;
        if (keys.has('KeyQ')) state.playerYaw += turnSpeed * dt;
        if (keys.has('KeyE') && !(hoveredShopObj || cursorHoveredObj)) {
          state.playerYaw -= turnSpeed * dt;
        }

        // Desktop walk via WASD / Arrow keys (clamped inside cart deck, active in wave, shop, driving)
        let moveZ = 0;
        let moveX = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;

        if (moveX !== 0 || moveZ !== 0) {
          _forward.set(-Math.sin(state.playerYaw), 0, -Math.cos(state.playerYaw));
          _right.set(Math.cos(state.playerYaw), 0, -Math.sin(state.playerYaw));
          _move
            .set(0, 0, 0)
            .addScaledVector(_forward, moveZ)
            .addScaledVector(_right, moveX)
            .normalize();

          const walkSpeed = 2.65;
          state.playerPos.x = THREE.MathUtils.clamp(
            state.playerPos.x + _move.x * walkSpeed * dt,
            -CART_CONFIG.walkHalfX,
            CART_CONFIG.walkHalfX,
          );
          state.playerPos.z = THREE.MathUtils.clamp(
            state.playerPos.z + _move.z * walkSpeed * dt,
            -CART_CONFIG.walkHalfZ,
            CART_CONFIG.walkHalfZ,
          );
        }
      }
    },

    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
    },
  };
}

export function parseInteractAction(obj: THREE.Object3D): WorldInteractAction | null {
  const action = obj.userData?.interactAction as WorldInteractAction | undefined;
  return action ?? null;
}
