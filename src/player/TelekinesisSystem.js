import * as THREE from 'three';

// Telekinesis controller:
// - Aim toward a roaming reindeer and press E/F to lift it in front of Santa above the ground
// - Hold LMB (up to 1.0s max) & release to launch it at charge-scaled speed
// - Press RMB to eat it in 3 distinct bites: 1) rear legs & torso, 2) front legs & torso, 3) head

const MAX_CHARGE_SEC = 1.0;
const GRAB_RANGE = 22.0;

export class TelekinesisSystem {
  constructor(reindeerSystem, terrain, particles, callbacks = {}) {
    this.reindeerSystem = reindeerSystem;
    this.terrain = terrain;
    this.particles = particles;
    this.callbacks = callbacks;

    this.heldDeer = null;
    this.targetedDeer = null;

    this.isCharging = false;
    this.chargeTime = 0;
    this.throwAnimTimer = 0;
    this.biteAnimTimer = 0;
    this.biteCooldown = 0;

    this._camDir = new THREE.Vector3();
    this._toDeer = new THREE.Vector3();
    this._holdTarget = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._deerCenter = new THREE.Vector3();
  }

  get isHolding() {
    return Boolean(this.heldDeer);
  }

  get chargeRatio() {
    return THREE.MathUtils.clamp(this.chargeTime / MAX_CHARGE_SEC, 0, 1);
  }

  toggleGrab(camera) {
    if (this.heldDeer) {
      this.releaseGently();
      return false;
    }

    const candidate = this.targetedDeer ?? this._findBestTarget(camera);
    if (!candidate) return false;

    this.heldDeer = candidate;
    this.heldDeer.state = 'levitated';
    this.heldDeer.velocity.set(0, 0, 0);
    this.heldDeer.angularVel.set(0, 0, 0);
    this.isCharging = false;
    this.chargeTime = 0;

    const pos = this.heldDeer.getCenterWorldPos(new THREE.Vector3());
    this.particles.spawnBurst(pos, {
      count: 10,
      palette: ['cyan', 'white'],
      speed: 3.4,
      upward: 2.2,
      life: 0.42,
      scale: 0.85
    });

    this.callbacks.onGrab?.(this.heldDeer);
    return true;
  }

  releaseGently() {
    if (!this.heldDeer) return;
    const deer = this.heldDeer;
    this.heldDeer = null;
    this.isCharging = false;
    this.chargeTime = 0;

    deer.setAuraState('none');
    deer.state = 'thrown';
    deer.throwBounceCount = 1; // Gentle landing without high-speed slam damage
    deer.velocity.set(0, 0.5, 0);
    deer.angularVel.set(0, 0, 0);
    this.callbacks.onRelease?.();
  }

  startThrowCharge() {
    if (!this.heldDeer) return false;
    this.isCharging = true;
    this.chargeTime = 0;
    return true;
  }

  releaseThrow(camera) {
    if (!this.heldDeer || !this.isCharging) return false;

    const deer = this.heldDeer;
    const charge = this.chargeRatio;

    this.heldDeer = null;
    this.isCharging = false;
    this.chargeTime = 0;
    this.throwAnimTimer = 0.28;

    camera.getWorldDirection(this._camDir).normalize();
    // Speed scales cleanly with hold duration (0s tap = 15 m/s -> 1.0s max charge = 48 m/s)
    const launchSpeed = 15.0 + charge * 33.0;
    const launchDir = this._camDir.clone();
    launchDir.y = THREE.MathUtils.clamp(launchDir.y + 0.16, -0.45, 0.78);
    launchDir.normalize();

    deer.setAuraState('none');
    deer.state = 'thrown';
    deer.throwBounceCount = 0;
    deer.throwImmunityTimer = 0.05;
    deer.velocity.copy(launchDir).multiplyScalar(launchSpeed);
    deer.angularVel.set(
      (Math.random() - 0.5) * (5 + charge * 10),
      (Math.random() - 0.5) * (5 + charge * 10),
      (Math.random() - 0.5) * (4 + charge * 8)
    );

    const origin = deer.getCenterWorldPos(new THREE.Vector3());
    this.particles.spawnBurst(origin, {
      count: Math.round(10 + charge * 14),
      palette: charge > 0.65 ? ['red', 'cyan', 'white'] : ['cyan', 'white'],
      speed: 4.5 + charge * 5.0,
      upward: 1.5,
      life: 0.45
    });

    this.callbacks.onThrow?.(charge);
    return true;
  }

  triggerBite() {
    if (!this.heldDeer || this.biteCooldown > 0) return false;

    const result = this.heldDeer.eatNextPiece();
    if (!result) return false;

    this.biteCooldown = 0.24;
    this.biteAnimTimer = 0.24;
    this.isCharging = false;
    this.chargeTime = 0;

    // Tactile bite particles (dark coat + crimson + white snow crumbs)
    this.particles.spawnBurst(result.worldPos, {
      count: result.biteIndex === 3 ? 20 : 14,
      palette: ['red', 'darkRed', 'brown', 'white'],
      speed: 4.6,
      upward: 2.8,
      life: 0.5,
      scale: 0.95
    });

    this.callbacks.onBite?.(result);

    if (result.remaining <= 0) {
      this.heldDeer = null;
    }

    return true;
  }

  _findBestTarget(camera) {
    camera.getWorldDirection(this._camDir).normalize();
    let best = null;
    let bestScore = -Infinity;

    for (const deer of this.reindeerSystem.reindeer) {
      if (deer.state === 'consumed' || deer.state === 'levitated') continue;
      deer.getCenterWorldPos(this._deerCenter);
      this._toDeer.subVectors(this._deerCenter, camera.position);
      const dist = this._toDeer.length();
      if (dist > GRAB_RANGE || dist < 0.8) continue;

      this._toDeer.divideScalar(dist);
      const dot = this._toDeer.dot(this._camDir);
      if (dot < 0.88) continue; // ~28 deg forgiving targeting cone

      // Favor tight crosshair aim while breaking ties by closeness
      const score = dot * 2.4 - dist / GRAB_RANGE;
      if (score > bestScore) {
        bestScore = score;
        best = deer;
      }
    }

    return best;
  }

  update(playerState, camera, dt, elapsedTime) {
    this.throwAnimTimer = Math.max(0, this.throwAnimTimer - dt);
    this.biteAnimTimer = Math.max(0, this.biteAnimTimer - dt);
    this.biteCooldown = Math.max(0, this.biteCooldown - dt);

    // Clear previous target halo
    for (const deer of this.reindeerSystem.reindeer) {
      if (deer !== this.heldDeer) {
        deer.setAuraState('none');
      }
    }

    if (!this.heldDeer) {
      this.isCharging = false;
      this.chargeTime = 0;
      this.targetedDeer = this._findBestTarget(camera);
      if (this.targetedDeer) {
        this.targetedDeer.setAuraState('targeted', 0, elapsedTime);
      }
    } else {
      this.targetedDeer = null;

      if (this.isCharging) {
        this.chargeTime = Math.min(MAX_CHARGE_SEC, this.chargeTime + dt);
      }

      const charge = this.chargeRatio;

      // Hover smoothly IN FRONT of Santa and cleanly ABOVE the ground!
      camera.getWorldDirection(this._camDir).normalize();
      this._camRight.crossVectors(this._camDir, camera.up).normalize();

      const bitePull = Math.sin(Math.min(1, this.biteAnimTimer * 4.2) * Math.PI) * 0.62;
      const holdDist = 2.95 - charge * 0.72 - bitePull;

      // Keep reindeer body center (root.y + 0.94) framed cleanly in front of Santa & visibly off the ground
      const headOnlyOffset = this.heldDeer.bitesRemaining === 1 ? -0.22 : 0.0;
      const anchorY = playerState.position.y + (playerState.isCrouching ? 0.55 : 0.84) + headOnlyOffset;
      this._holdTarget
        .set(playerState.position.x, anchorY, playerState.position.z)
        .addScaledVector(this._camDir, holdDist)
        .addScaledVector(this._camRight, 0.08);

      // Always keep levitated reindeer hooves cleanly suspended above hilly terrain
      const groundAtTarget = this.terrain.getHeightAt(this._holdTarget.x, this._holdTarget.z);
      const minFloatY = groundAtTarget + 0.62;
      if (this._holdTarget.y < minFloatY) {
        this._holdTarget.y = minFloatY;
      }

      // Gentle levitation hover bob + escalating charge tremble as 1.0s approaches
      const hoverBob = Math.sin(elapsedTime * 3.4) * 0.08;
      const jitterAmt = charge * charge * 0.085;
      this._holdTarget.y += hoverBob + (Math.random() - 0.5) * jitterAmt;
      this._holdTarget.x += (Math.random() - 0.5) * jitterAmt;
      this._holdTarget.z += (Math.random() - 0.5) * jitterAmt;

      const followBlend = 1 - Math.exp(-13.5 * dt);
      this.heldDeer.position.lerp(this._holdTarget, followBlend);
      this.heldDeer.root.position.copy(this.heldDeer.position);

      // Present reindeer broadside/angled cleanly in front of Santa so all 3 bite segments (rear -> front -> head) are unmistakable!
      const desiredYaw = playerState.yaw + Math.PI * 0.42 + Math.sin(elapsedTime * 1.4) * 0.14;
      let diff = desiredYaw - this.heldDeer.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heldDeer.yaw += diff * (1 - Math.exp(-7.0 * dt));

      this.heldDeer.root.rotation.set(0, this.heldDeer.yaw, 0);
      this.heldDeer.bodyPivot.rotation.set(
        Math.sin(elapsedTime * 2.5) * 0.08,
        0,
        Math.cos(elapsedTime * 2.1) * 0.1 + charge * 0.18
      );

      this.heldDeer.setAuraState('levitated', charge, elapsedTime);
    }

    return {
      isHolding: Boolean(this.heldDeer),
      hasTarget: Boolean(this.targetedDeer),
      isCharging: this.isCharging,
      chargeRatio: this.chargeRatio,
      bitesRemaining: this.heldDeer ? this.heldDeer.bitesRemaining : 0,
      heldHp: this.heldDeer ? this.heldDeer.hp : 0,
      targetHp: this.targetedDeer ? this.targetedDeer.hp : 0,
      throwAnimTimer: this.throwAnimTimer,
      biteAnimTimer: this.biteAnimTimer
    };
  }
}
