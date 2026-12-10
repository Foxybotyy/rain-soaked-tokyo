import * as THREE from 'three/webgpu';
import { REFERENCE_CAMERA } from '../core/Camera.js';
import { sampleRoadElevation } from '../road/RoadDamageSystem.js';

/**
 * Smooth First-Person Street Exploration Controls:
 * - WASD / Arrow keys with natural acceleration & deceleration
 * - Shift to brisk-walk
 * - PointerLock mouse-look + drag-to-look fallback (works smoothly with or without lock!)
 * - Sliding AABB collision detection against all buildings, poles, vending machines & props
 * - Subtle toggleable head-bob tightly synced to surface-aware wet footstep audio!
 * - Mobile touch joystick + right-half look drag support
 */
export class FirstPersonControls {
  constructor(camera, domElement, worldScene, audioSystem) {
    this.camera = camera;
    this.domElement = domElement;
    this.world = worldScene;
    this.audio = audioSystem;

    this.enabled = true;
    this.walkSpeed = 1.45;
    this.eyeHeight = REFERENCE_CAMERA.position.y;
    this._customHeight = null; // Preserves Digit2-7 & Debug camera heights until user walks or presses 1!
    this.headBobEnabled = true;
    this.onFootstep = null;

    this.yaw = 0;
    this.pitch = 0;
    this.velocity = new THREE.Vector3();
    this.keys = new Set();
    this.isPointerLocked = false;
    this._dragging = false;
    this._lastMouse = { x: 0, y: 0 };

    // Touch state
    this.touchMove = { x: 0, y: 0 };
    this._lookTouchId = null;
    this._lookTouchPos = { x: 0, y: 0 };

    // Stride tracker for synchronized wet footstep audio
    this._strideDist = 0;
    this._bobPhase = 0;

    this.syncAnglesFromCamera();
    this._bindEvents();
  }

  syncAnglesFromCamera(preserveHeight = false) {
    const euler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = euler.y;
    this.pitch = THREE.MathUtils.clamp(euler.x, -Math.PI * 0.44, Math.PI * 0.44);
    this._customHeight = preserveHeight ? this.camera.position.y : null;
  }

  releasePointerLock() {
    if (document.pointerLockElement === this.domElement && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    this._dragging = false;
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
      // Ignore modified shortcuts (Ctrl+Shift+D/B/R, Ctrl+C, etc.) so debug hotkeys never strafe the player!
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.keys.add(e.code);
      if (this.audio) this.audio.unlock();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this._dragging = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.domElement;
    });

    // Click to enter PointerLock OR click-drag to smoothly look around
    this.domElement.addEventListener('mousedown', (e) => {
      if (!this.enabled || e.button !== 0) return;
      if (this.audio) this.audio.unlock();
      this._dragging = true;
      this._lastMouse.x = e.clientX;
      this._lastMouse.y = e.clientY;
    });
    this.domElement.addEventListener('dblclick', () => {
      if (!this.enabled) return;
      if (this.domElement.requestPointerLock) {
        try { this.domElement.requestPointerLock(); } catch (_) {}
      }
    });
    window.addEventListener('mouseup', () => {
      this._dragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      const sens = 0.0022;
      if (this.isPointerLocked) {
        this.yaw -= e.movementX * sens;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -Math.PI * 0.43, Math.PI * 0.43);
      } else if (this._dragging) {
        const dx = e.clientX - this._lastMouse.x;
        const dy = e.clientY - this._lastMouse.y;
        this._lastMouse.x = e.clientX;
        this._lastMouse.y = e.clientY;
        this.yaw -= dx * sens * 1.15;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * 1.15, -Math.PI * 0.43, Math.PI * 0.43);
      }
    });

    // Touch drag on right side of screen for mobile viewing
    this.domElement.addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      if (this.audio) this.audio.unlock();
      for (const touch of e.changedTouches) {
        if (touch.clientX > window.innerWidth * 0.35 && this._lookTouchId === null) {
          this._lookTouchId = touch.identifier;
          this._lookTouchPos = { x: touch.clientX, y: touch.clientY };
        }
      }
    }, { passive: true });

    this.domElement.addEventListener('touchmove', (e) => {
      if (!this.enabled) return;
      for (const touch of e.changedTouches) {
        if (touch.identifier === this._lookTouchId) {
          const dx = touch.clientX - this._lookTouchPos.x;
          const dy = touch.clientY - this._lookTouchPos.y;
          this._lookTouchPos = { x: touch.clientX, y: touch.clientY };
          this.yaw -= dx * 0.0045;
          this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0045, -Math.PI * 0.43, Math.PI * 0.43);
        }
      }
    }, { passive: true });

    this.domElement.addEventListener('touchend', (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === this._lookTouchId) this._lookTouchId = null;
      }
    }, { passive: true });
  }

  _collides(x, z, radius = 0.34) {
    const cols = this.world.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  resetToReference() {
    this.camera.position.copy(REFERENCE_CAMERA.position);
    this.camera.lookAt(REFERENCE_CAMERA.target);
    this.velocity.set(0, 0, 0);
    this.syncAnglesFromCamera(false);
  }

  update(dt, wetness = 0.82) {
    if (!this.enabled) return;

    // Apply clean yaw-pitch orientation
    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);

    // Input direction
    let moveF = 0;
    let moveR = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveR -= 1;

    moveF += this.touchMove.y;
    moveR += this.touchMove.x;

    const isBrisk = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const maxSpeed = this.walkSpeed * (isBrisk ? 1.65 : 1.0);

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const desired = new THREE.Vector3();
    desired.addScaledVector(forward, moveF);
    desired.addScaledVector(right, moveR);
    if (desired.lengthSq() > 0.0001) {
      desired.normalize().multiplyScalar(maxSpeed);
      // Walking manually smoothly stands the viewer back up from any macro/custom inspection height!
      this._customHeight = null;
    }

    // Smooth human inertia (gentle acceleration & natural deceleration!)
    const accel = desired.lengthSq() > 0.01 ? 8.5 : 10.5;
    this.velocity.lerp(desired, 1.0 - Math.exp(-accel * dt));

    const speed = this.velocity.length();
    if (speed > 0.002) {
      const nextX = this.camera.position.x + this.velocity.x * dt;
      const nextZ = this.camera.position.z + this.velocity.z * dt;

      // Axis-separated collision resolution allows smooth sliding along facades & sidewalks!
      if (!this._collides(nextX, this.camera.position.z)) {
        this.camera.position.x = nextX;
      } else {
        this.velocity.x = 0;
      }
      if (!this._collides(this.camera.position.x, nextZ)) {
        this.camera.position.z = nextZ;
      } else {
        this.velocity.z = 0;
      }

      // Sync stride & subtle natural head-bob + wet footsteps
      const stepDelta = speed * dt;
      this._strideDist += stepDelta;
      this._bobPhase += stepDelta * 4.3;

      if (this._strideDist >= 0.72) {
        this._strideDist = 0;
        let puddleDepth = 0;
        if (this.audio) {
          puddleDepth = this.audio.playFootstep(this.camera.position.x, this.camera.position.z, wetness, speed) || 0;
        }
        if (this.onFootstep) {
          this.onFootstep(this.camera.position.x, this.camera.position.z, speed, wetness, puddleDepth);
        }
      }
    }

    // Preserve custom inspection heights (Digit2-7 / 30cm Macro / Upper Facade) until user walks!
    if (this._customHeight !== null) {
      this.camera.position.y = this._customHeight;
    } else {
      const groundY = Math.max(-0.02, sampleRoadElevation(this.camera.position.x, this.camera.position.z));
      const bobOffset = this.headBobEnabled && speed > 0.08
        ? Math.sin(this._bobPhase) * 0.022 * Math.min(1, speed / 1.4)
        : 0;
      const targetY = groundY + this.eyeHeight + bobOffset;
      this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, dt * 10);
    }
  }
}
