import * as THREE from 'three';

// Universal F-Key Ability: Candy Cane Hook System (integrated Telekinesis flow):
// - Triggered via F in ANY weapon mode (1: Sword Cane, 2: Candy Rifle, 3: Santa Staff).
// - Santa flips the cane to its pointy end; the peppermint shaft telescopes out with its curved 'U' J-hook!
// - Hooking a Reindeer pulls it to hover in front of Santa & above the ground (like telekinesis):
//     * Hold LMB (up to 1.0s max) & release: throw the deer (or remaining parts):
//       - 3 parts = 60 dmg (slowest), 2 parts = 40 dmg (medium), 1 part = 20 dmg (fastest)
//     * Press RMB: eat 1/3 piece (Normal) / split into 3 sniper parts (Attack) / freeze spiky (Snow) / arm 3s fuse (Bomber)
//     * Press F again (or E): release gently
// - Hooking a Krampus Boss: deals hook impact dmg + short stagger + grapples Santa rapidly to the boss.
// - 3.0s Cooldown begins AFTER throwing, finishing eating, releasing, or boss grapple ends.

const MAX_CHARGE_SEC = 1.0;
const HOOK_RANGE = 27.0;
const HOOK_POST_ACTION_COOLDOWN = 3.0;
const EXTEND_SPEED = 78.0;
const RETRACT_SPEED = 84.0;
const PULL_DEER_SPEED = 38.0;
const GRAPPLE_SANTA_SPEED = 27.5;
const LATCH_PAUSE_SEC = 0.065;
const SNIPER_BURST_INTERVAL = 0.105;
const SNIPER_PART_DAMAGE = 20;

// Per-part throw physics: each remaining part out of 3 deals 20 dmg and slows projectile speed
const THROW_SPEED_BY_PARTS = {
  3: { min: 11.5, max: 25.0 },
  2: { min: 16.5, max: 37.0 },
  1: { min: 22.5, max: 52.0 }
};

function createHookStripeTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fafcff';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#d41628';
  ctx.lineWidth = 44;
  for (let i = -size; i < size * 2; i += 86) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }

  ctx.strokeStyle = '#e8b93a';
  ctx.lineWidth = 7;
  for (let i = -size + 26; i < size * 2; i += 86) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class CandyCaneHookSystem {
  constructor(scene, reindeerSystem, monsterSystem, arena, particles, callbacks = {}) {
    this.scene = scene;
    this.reindeerSystem = reindeerSystem;
    this.monsterSystem = monsterSystem;
    this.arena = arena;
    this.particles = particles;
    this.callbacks = callbacks;

    // State: 'idle' | 'extending' | 'latched' | 'pulling' | 'holding' | 'holding_parts' | 'bursting' | 'grappling' | 'retracting'
    this.state = 'idle';
    this.stateTimer = 0;

    this.targetKind = null; // 'reindeer' | 'boss' | null
    this.lockedTarget = null;
    this.heldDeer = null;
    this.heldParts = [];
    this.burstQueue = [];
    this.burstTimer = 0;
    this.sniperProjectiles = [];
    this.bloodDripTimer = 0;
    this.aimedCandidate = null; // { kind: 'reindeer' | 'boss', entity }

    this.isCharging = false;
    this.chargeTime = 0;
    this.throwAnimTimer = 0;
    this.biteAnimTimer = 0;
    this.biteCooldown = 0;
    this.hookCooldown = 0;

    // World-space hook shaft kinematics
    this.originPos = new THREE.Vector3();
    this.tipPos = new THREE.Vector3();
    this.missTargetPos = new THREE.Vector3();
    this.grappleTimer = 0;

    this._camDir = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._camUp = new THREE.Vector3();
    this._toEntity = new THREE.Vector3();
    this._entityCenter = new THREE.Vector3();
    this._holdTarget = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._samplePt = new THREE.Vector3();
    this._aimPt = new THREE.Vector3();
    this._upVec = new THREE.Vector3(0, 1, 0);

    this._buildHookVisuals();
  }

  _buildHookVisuals() {
    this.stripeTex = createHookStripeTexture();
    this.matShaft = new THREE.MeshPhysicalMaterial({
      map: this.stripeTex,
      roughness: 0.16,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    });

    this.matHookHead = new THREE.MeshPhysicalMaterial({
      map: this.stripeTex.clone(),
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    });
    this.matHookHead.map.needsUpdate = true;

    this.matGoldCollar = new THREE.MeshStandardMaterial({
      color: 0xf4c430,
      emissive: 0x5c3c04,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.78
    });

    // Telescoping Candy Cane Shaft (unit height = 1.0 along +Y, scaled dynamically to exact distance!)
    const shaftGeo = new THREE.CylinderGeometry(0.026, 0.026, 1.0, 14, 1, false);
    shaftGeo.translate(0, 0.5, 0);
    this.shaftMesh = new THREE.Mesh(shaftGeo, this.matShaft);
    this.shaftMesh.castShadow = true;
    this.shaftMesh.visible = false;
    this.shaftMesh.frustumCulled = false;
    this.scene.add(this.shaftMesh);

    // Curved Candy Cane J-Hook Head mounted at the leading tip of the extending shaft!
    this.hookHeadGroup = new THREE.Group();
    this.hookHeadGroup.visible = false;

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.042, 0.09, 14),
      this.matGoldCollar
    );
    collar.rotation.x = Math.PI / 2;
    this.hookHeadGroup.add(collar);

    // Classic prominent Candy Cane Hook curve (+Z forward, curving sharply around into a catching J-hook!)
    const hookPts = [];
    hookPts.push(new THREE.Vector3(0, 0, 0.0));
    hookPts.push(new THREE.Vector3(0, 0, 0.18));
    const crookR = 0.24;
    const crookCenterZ = 0.18;
    const arcSteps = 14;
    for (let i = 1; i <= arcSteps; i++) {
      const t = i / arcSteps;
      const angle = t * Math.PI * 1.15; // Sweeps past 180 deg like an unmistakable grappling candy crook
      const y = crookR - Math.cos(angle) * crookR;
      const z = crookCenterZ + Math.sin(angle) * crookR;
      hookPts.push(new THREE.Vector3(0, y, z));
    }

    const hookCurve = new THREE.CatmullRomCurve3(hookPts);
    const hookGeo = new THREE.TubeGeometry(hookCurve, 32, 0.036, 14, false);
    const hookMesh = new THREE.Mesh(hookGeo, this.matHookHead);
    hookMesh.castShadow = true;
    this.hookHeadGroup.add(hookMesh);

    // Rounded candy tip bead at the crook end
    const tipSphere = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), this.matGoldCollar);
    tipSphere.position.copy(hookPts[hookPts.length - 1]);
    this.hookHeadGroup.add(tipSphere);

    this.scene.add(this.hookHeadGroup);
  }

  get isHolding() {
    return (
      (this.state === 'holding' && Boolean(this.heldDeer)) ||
      (this.state === 'holding_parts' && this.heldParts.length > 0)
    );
  }

  get isHoldingParts() {
    return this.state === 'holding_parts' && this.heldParts.length > 0;
  }

  get isActive() {
    return this.state !== 'idle';
  }

  get isGrappling() {
    return this.state === 'grappling';
  }

  get chargeRatio() {
    return THREE.MathUtils.clamp(this.chargeTime / MAX_CHARGE_SEC, 0, 1);
  }

  // Triggered by F in ANY weapon mode (quick-cast launch when idle, gentle release when holding)
  triggerHook(camera, caneOriginPos) {
    if (this.isHolding) {
      this.releaseGently(true);
      return false;
    }
    if (this.state !== 'idle' || this.hookCooldown > 0) {
      return false;
    }

    const candidate = this.aimedCandidate ?? this._findBestTarget(camera);

    this.originPos.copy(caneOriginPos);
    this.tipPos.copy(caneOriginPos);
    this.isCharging = false;
    this.chargeTime = 0;
    this.stateTimer = 0;

    if (candidate) {
      this.targetKind = candidate.kind;
      this.lockedTarget = candidate.entity;
      this.state = 'extending';
      this.callbacks.onHookLaunch?.(candidate.kind);
      return true;
    }

    // Even with no lock, visually shoot the cane hook forward ~14m and snap back so input feels responsive!
    camera.getWorldDirection(this._camDir).normalize();
    this.targetKind = null;
    this.lockedTarget = null;
    this.missTargetPos.copy(caneOriginPos).addScaledVector(this._camDir, 14.5);
    const groundY = this.arena.getHeightAt(this.missTargetPos.x, this.missTargetPos.z);
    if (this.missTargetPos.y < groundY + 0.35) {
      this.missTargetPos.y = groundY + 0.35;
    }
    this.state = 'extending';
    this.callbacks.onHookLaunch?.(null);
    return false;
  }

  _disposeSplitPart(part) {
    if (!part) return;
    if (part.mesh) {
      this.scene.remove(part.mesh);
    }
    if (part.materialGroup) {
      part.materialGroup.remaining -= 1;
      if (part.materialGroup.remaining <= 0) {
        for (const m of part.materialGroup.materials) m.dispose();
      }
    }
  }

  releaseGently(applyCooldown = true) {
    const wasHolding = Boolean(this.heldDeer) || this.heldParts.length > 0 || this.burstQueue.length > 0;
    if (this.heldDeer) {
      const deer = this.heldDeer;
      this.heldDeer = null;
      deer.setAuraState('none');
      deer.state = 'thrown';
      deer.throwBounceCount = 1;
      deer.wasHookThrown = false;
      deer.thrownDamage = 0;
      deer.velocity.set(0, 0.5, 0);
      deer.angularVel.set(0, 0, 0);
      this.callbacks.onRelease?.();
    }
    if (this.heldParts.length > 0) {
      for (const part of this.heldParts) {
        this.particles.spawnBloodBurst(part.pos, { count: 8, speed: 3.5, upward: 1.8, life: 0.4, scale: 0.75 });
        this._disposeSplitPart(part);
      }
      this.heldParts.length = 0;
    }
    if (this.burstQueue.length > 0) {
      for (const item of this.burstQueue) {
        this._disposeSplitPart(item.part);
      }
      this.burstQueue.length = 0;
    }
    this.lockedTarget = null;
    this.targetKind = null;
    this.isCharging = false;
    this.chargeTime = 0;
    this.state = 'idle';
    if (wasHolding && applyCooldown) {
      this.hookCooldown = HOOK_POST_ACTION_COOLDOWN;
    }
    this._hideVisuals();
  }

  reset() {
    this.releaseGently(false);
    for (const proj of this.sniperProjectiles) {
      this._disposeSplitPart(proj.part);
    }
    this.sniperProjectiles.length = 0;
    this.aimedCandidate = null;
    this.hookCooldown = 0;
    this.throwAnimTimer = 0;
    this.biteAnimTimer = 0;
    this.biteCooldown = 0;
  }

  startThrowCharge() {
    if (this.state === 'holding' && this.heldDeer) {
      this.isCharging = true;
      this.chargeTime = 0;
      return true;
    }
    if (this.state === 'holding_parts' && this.heldParts.length > 0) {
      this.isCharging = true;
      this.chargeTime = 0;
      return true;
    }
    return false;
  }

  releaseThrow(camera) {
    if (!this.isCharging) return false;

    // 1. SNIPER BURST MODE for 3 separated bloody Attack Deer body parts!
    if (this.state === 'holding_parts' && this.heldParts.length > 0) {
      const charge = this.chargeRatio;
      const sniperSpeed = THREE.MathUtils.lerp(70.0, 118.0, charge);
      this.isCharging = false;
      this.chargeTime = 0;
      this.state = 'bursting';
      this.burstQueue = this.heldParts.map((part, idx) => ({
        part,
        charge,
        sniperSpeed,
        shotIndex: idx
      }));
      this.heldParts = [];
      this.burstTimer = 0; // Fire Shot #1 immediately!
      this._fireNextBurstPart(camera);
      return true;
    }

    if (this.state !== 'holding' || !this.heldDeer) return false;

    const deer = this.heldDeer;
    const charge = this.chargeRatio;
    const parts = Math.max(1, Math.min(3, deer.bitesRemaining));
    const speedSpec = THROW_SPEED_BY_PARTS[parts] ?? THROW_SPEED_BY_PARTS[3];

    this.heldDeer = null;
    this.lockedTarget = null;
    this.targetKind = null;
    this.isCharging = false;
    this.chargeTime = 0;
    this.state = 'idle';
    this.throwAnimTimer = 0.3;
    this.hookCooldown = HOOK_POST_ACTION_COOLDOWN;
    this._hideVisuals();

    camera.getWorldDirection(this._camDir).normalize();
    const launchSpeed = THREE.MathUtils.lerp(speedSpec.min, speedSpec.max, charge);
    const launchDir = this._camDir.clone();
    launchDir.y = THREE.MathUtils.clamp(launchDir.y + 0.16, -0.45, 0.78);
    launchDir.normalize();

    deer.setAuraState('none');
    deer.state = 'thrown';
    deer.throwBounceCount = 0;
    deer.throwImmunityTimer = 0.04;
    deer.wasHookThrown = true;
    deer.thrownDamage = parts * 20; // 3 parts = 60 dmg, 2 parts = 40 dmg, 1 part = 20 dmg
    deer.velocity.copy(launchDir).multiplyScalar(launchSpeed);
    deer.angularVel.set(
      (Math.random() - 0.5) * (6 + charge * 11),
      (Math.random() - 0.5) * (6 + charge * 11),
      (Math.random() - 0.5) * (5 + charge * 9)
    );

    const origin = deer.getCenterWorldPos(new THREE.Vector3());
    this.particles.spawnBurst(origin, {
      count: Math.round(12 + charge * 14),
      palette: charge > 0.65 ? ['red', 'gold', 'white'] : ['gold', 'white', 'red'],
      speed: 5.0 + charge * 5.2,
      upward: 1.8,
      life: 0.45
    });

    this.callbacks.onThrow?.(charge, deer);
    return true;
  }

  // Right-Click while holding:
  // - Normal Deer: eat 1/3 piece (+30 HP)
  // - Attack Deer: tear & separate into 3 bloody floating sniper parts!
  // - Snow Deer: freeze into Spiky Frozen Deer (shatters on impact into 8 horizontal spikes!)
  // - Explosive Deer: arm the 3.0s cookable bomb fuse with on-screen countdown!
  triggerBite() {
    if (this.state !== 'holding' || !this.heldDeer || this.biteCooldown > 0) return false;

    // 1. ATTACK DEER -> Separate into 3 bloody body parts for Sniper Burst Mode!
    if (this.heldDeer.spec.canSplit) {
      const splitPos = this.heldDeer.getCenterWorldPos(new THREE.Vector3());
      const parts = this.reindeerSystem.splitDeerIntoFloatingParts(this.heldDeer);
      if (!parts) return false;

      // Share material cleanup lifecycle across all 3 detached parts
      const ownedMats = parts[0]?.ownedMaterials ?? [];
      const matGroup = { materials: ownedMats, remaining: parts.length };
      for (const p of parts) {
        p.materialGroup = matGroup;
      }

      this.heldDeer = null;
      this.lockedTarget = null;
      this.targetKind = null;
      this.heldParts = parts;
      this.state = 'holding_parts';
      this.isCharging = false;
      this.chargeTime = 0;
      this.biteCooldown = 0.22;
      this.biteAnimTimer = 0.24;
      this._hideVisuals();

      this.callbacks.onAttackDeerSplit?.(parts, splitPos);
      return true;
    }

    // 2. SNOW DEER -> Turn into Spiky Frozen Deer (shatters on impact into 8 plane-parallel spikes!)
    if (this.heldDeer.spec.canFreeze) {
      if (this.heldDeer.isFrozenSpiky) return false;
      const freezePos = this.heldDeer.getCenterWorldPos(new THREE.Vector3());
      if (!this.heldDeer.freezeIntoSpikyIce()) return false;

      this.biteCooldown = 0.28;
      this.biteAnimTimer = 0.22;
      this.particles.spawnBurst(freezePos, {
        count: 24,
        palette: ['ice', 'cyan', 'white'],
        speed: 6.4,
        upward: 2.8,
        life: 0.55,
        scale: 1.05
      });
      this.callbacks.onSnowDeerFrozen?.(this.heldDeer, freezePos);
      return true;
    }

    // 3. EXPLOSIVE DEER -> Arm the 3.0s cookable bomb fuse!
    if (this.heldDeer.spec.canArmBomb) {
      if (this.heldDeer.isBombArmed) return false;
      const armPos = this.heldDeer.getCenterWorldPos(new THREE.Vector3());
      if (!this.heldDeer.armBombFuse(3.0)) return false;

      this.biteCooldown = 0.28;
      this.biteAnimTimer = 0.20;
      this.particles.spawnBurst(armPos, {
        count: 18,
        palette: ['red', 'gold', 'amber', 'white'],
        speed: 5.5,
        upward: 2.5,
        life: 0.48,
        scale: 0.95
      });
      this.callbacks.onBombArmed?.(this.heldDeer, armPos);
      return true;
    }

    // 4. NON-EDIBLE fallback
    if (!this.heldDeer.spec.isEdible) {
      this.biteCooldown = 0.35;
      this.callbacks.onCannotEat?.(this.heldDeer);
      return false;
    }

    // 5. NORMAL DEER -> Edible in 3 bites (+30 HP each)
    const result = this.heldDeer.eatNextPiece();
    if (!result) return false;

    this.biteCooldown = 0.24;
    this.biteAnimTimer = 0.25;
    this.isCharging = false;
    this.chargeTime = 0;

    this.particles.spawnBurst(result.worldPos, {
      count: result.biteIndex === 3 ? 22 : 14,
      palette: ['red', 'darkRed', 'brown', 'white', 'gold'],
      speed: 4.8,
      upward: 2.8,
      life: 0.5,
      scale: 0.95
    });

    this.callbacks.onBite?.(result);

    if (result.remaining <= 0) {
      this.heldDeer = null;
      this.lockedTarget = null;
      this.targetKind = null;
      this.state = 'idle';
      this.hookCooldown = HOOK_POST_ACTION_COOLDOWN;
      this._hideVisuals();
    }

    return true;
  }

  _resolveSniperAimPoint(camera, maxDist = 115.0) {
    camera.getWorldDirection(this._camDir).normalize();
    let bestDist = maxDist;

    // 1. Pinpoint lock onto Reindeer along crosshair sightline
    for (const deer of this.reindeerSystem.reindeer) {
      if (deer.state === 'consumed' || deer.state === 'dead' || deer.isRemoved) continue;
      deer.getCenterWorldPos(this._entityCenter);
      const toT = this._entityCenter.clone().sub(camera.position);
      const proj = toT.dot(this._camDir);
      if (proj <= 1.2 || proj >= bestDist) continue;
      const perpSq = toT.lengthSq() - proj * proj;
      if (perpSq < 1.15 * 1.15) {
        bestDist = proj;
      }
    }

    // 2. Pinpoint lock onto Krampus Bosses along crosshair sightline
    if (this.monsterSystem) {
      for (const boss of this.monsterSystem.monsters) {
        if (boss.state === 'dead' || boss.isRemoved) continue;
        boss.getCenterWorldPos(this._entityCenter);
        const toT = this._entityCenter.clone().sub(camera.position);
        const proj = toT.dot(this._camDir);
        if (proj <= 1.2 || proj >= bestDist) continue;
        const perpSq = toT.lengthSq() - proj * proj;
        const r = 1.65 * boss.scale;
        if (perpSq < r * r) {
          bestDist = proj;
        }
      }
    }

    // 3. Fallback march against Colosseum terrain & walls
    const step = 1.1;
    for (let d = 1.5; d < bestDist; d += step) {
      this._samplePt.copy(camera.position).addScaledVector(this._camDir, d);
      const groundY = this.arena.getHeightAt(this._samplePt.x, this._samplePt.z);
      if (this._samplePt.y <= groundY + 0.06) {
        bestDist = d;
        break;
      }
      if (this.arena.checkProjectileCollision?.(this._samplePt, 0.16).hit) {
        bestDist = d;
        break;
      }
    }

    return this._aimPt.copy(camera.position).addScaledVector(this._camDir, bestDist);
  }

  _fireNextBurstPart(camera) {
    const next = this.burstQueue.shift();
    if (!next) return;

    const { part, charge, sniperSpeed, shotIndex } = next;
    const aimTarget = this._resolveSniperAimPoint(camera, 115.0);
    const dir = aimTarget.clone().sub(part.pos);
    if (dir.lengthSq() < 0.04) {
      camera.getWorldDirection(dir);
    }
    dir.normalize();

    part.mesh.lookAt(part.pos.clone().add(dir));
    this.throwAnimTimer = 0.26;

    // Explosive muzzle blood cone + sharp sniper blast shockwave ring!
    this.particles.spawnBloodCone(part.pos, dir, {
      count: 16,
      spread: 0.22,
      speed: 17.5
    });
    this.particles.spawnBlastWave(part.pos, 1.15, 0xe01628);

    this.sniperProjectiles.push({
      part,
      pos: part.pos.clone(),
      vel: dir.clone().multiplyScalar(sniperSpeed),
      dir: dir.clone(),
      damage: SNIPER_PART_DAMAGE,
      age: 0,
      maxLife: 1.65,
      trailTimer: 0
    });

    this.callbacks.onSniperShot?.(shotIndex, charge, part.pos.clone(), part.label);

    if (this.burstQueue.length === 0) {
      // All 3 sniper burst parts fired -> start 3.0s cooldown!
      this.state = 'idle';
      this.hookCooldown = HOOK_POST_ACTION_COOLDOWN;
      this._hideVisuals();
    } else {
      this.burstTimer = SNIPER_BURST_INTERVAL;
    }
  }

  _positionFloatingParts(partsList, playerState, camera, dt, elapsedTime, charge = 0) {
    camera.getWorldDirection(this._camDir).normalize();
    this._camRight.crossVectors(this._camDir, camera.up).normalize();
    this._camUp.crossVectors(this._camRight, this._camDir).normalize();

    // Tight menacing triangular formation in front of Santa (converges inward as LMB sniper charge builds!)
    const spread = 1.0 - charge * 0.44;
    const offsets = [
      { r: 0.0, u: 0.36 * spread },        // Top center: KAFA
      { r: -0.44 * spread, u: -0.18 * spread }, // Bottom left: ÖN
      { r: 0.44 * spread, u: -0.18 * spread }   // Bottom right: ARKA
    ];

    const holdDist = 2.55 - charge * 0.48;
    const baseY = playerState.position.y + (playerState.isCrouching ? 0.92 : 1.24);
    const jitter = charge * charge * 0.065;
    const followBlend = 1 - Math.exp(-16.0 * dt);

    for (let k = 0; k < partsList.length; k++) {
      const part = partsList[k];
      const slot = offsets[part.index % offsets.length];
      const bob = Math.sin(elapsedTime * 4.4 + part.index * 2.1) * 0.06;

      this._holdTarget
        .set(playerState.position.x, baseY, playerState.position.z)
        .addScaledVector(this._camDir, holdDist)
        .addScaledVector(this._camRight, slot.r)
        .addScaledVector(this._camUp, slot.u + bob);

      const groundY = this.arena.getHeightAt(this._holdTarget.x, this._holdTarget.z);
      if (this._holdTarget.y < groundY + 0.55) {
        this._holdTarget.y = groundY + 0.55;
      }

      if (jitter > 0.001) {
        this._holdTarget.x += (Math.random() - 0.5) * jitter;
        this._holdTarget.y += (Math.random() - 0.5) * jitter;
        this._holdTarget.z += (Math.random() - 0.5) * jitter;
      }

      part.pos.lerp(this._holdTarget, followBlend);
      part.mesh.position.copy(part.pos);
      part.mesh.rotation.y += dt * (2.2 + charge * 6.5) * (part.index % 2 === 0 ? 1 : -1);
      part.mesh.rotation.x = Math.sin(elapsedTime * 3.1 + part.index) * 0.25;
      part.mesh.rotation.z = Math.cos(elapsedTime * 2.7 + part.index) * 0.22;
    }

    // Continuous dripping crimson blood droplets from the separated floating parts!
    this.bloodDripTimer += dt;
    if (this.bloodDripTimer >= 0.11 && partsList.length > 0) {
      this.bloodDripTimer = 0;
      const p = partsList[Math.floor(Math.random() * partsList.length)];
      this.particles.spawnBloodBurst(p.pos, {
        count: 2,
        speed: 1.2,
        upward: 0.4,
        life: 0.42,
        scale: 0.55
      });
    }
  }

  _updateSniperProjectiles(dt) {
    for (let i = this.sniperProjectiles.length - 1; i >= 0; i--) {
      const proj = this.sniperProjectiles[i];
      proj.age += dt;

      // Nearly flat high-velocity sniper ballistics!
      proj.vel.y -= 2.2 * dt;
      const stepVec = proj.vel.clone().multiplyScalar(dt);
      const stepDist = stepVec.length();
      const subSteps = Math.max(1, Math.ceil(stepDist / 0.65));
      const subVec = stepVec.divideScalar(subSteps);

      let remove = proj.age >= proj.maxLife;

      for (let s = 0; s < subSteps && !remove; s++) {
        proj.pos.add(subVec);

        // 1. Hit check: Reindeer
        for (const deer of this.reindeerSystem.reindeer) {
          if (deer.state === 'consumed' || deer.state === 'dead' || deer.isRemoved) continue;
          deer.getCenterWorldPos(this._entityCenter);
          if (proj.pos.distanceToSquared(this._entityCenter) < 1.25 * 1.25) {
            const kb = proj.dir.clone().multiplyScalar(9.2);
            kb.y = 3.2;
            const killed = deer.applyDamage(proj.damage, kb);
            if (killed) this.reindeerSystem.notifyKill(deer, 'sniper_burst');

            this.particles.spawnHitImpact(proj.pos, proj.dir, {
              kind: 'sniper',
              targetVariant: deer.variant,
              isFinisher: true,
              isKill: killed
            });
            this.particles.spawnBloodBurst(proj.pos, {
              count: 16,
              speed: 8.6,
              upward: 3.6,
              life: 0.55,
              scale: 1.05
            });
            this.callbacks.onSniperHit?.({
              worldPos: proj.pos.clone(),
              amount: proj.damage,
              isBoss: false,
              isKill: killed,
              targetVariant: deer.variant,
              hitDir: proj.dir.clone()
            });
            remove = true;
            break;
          }
        }

        // 2. Hit check: Krampus Boss
        if (!remove && this.monsterSystem) {
          for (const boss of this.monsterSystem.monsters) {
            if (boss.state === 'dead' || boss.isRemoved) continue;
            boss.getCenterWorldPos(this._entityCenter);
            const hitR = 1.65 * boss.scale + 0.35;
            if (proj.pos.distanceToSquared(this._entityCenter) < hitR * hitR) {
              const kb = proj.dir.clone().setY(0).normalize().multiplyScalar(3.6);
              const killed = this.monsterSystem.applyProjectileHit(boss, proj.pos.clone(), proj.damage, kb, {
                kind: 'sniper',
                skipAudio: true,
                isFinisher: true,
                hitDir: proj.dir.clone()
              });
              this.particles.spawnHitImpact(proj.pos, proj.dir, {
                kind: 'sniper',
                targetVariant: 'boss',
                isFinisher: true,
                isKill: killed
              });
              this.particles.spawnBloodBurst(proj.pos, {
                count: 18,
                speed: 9.2,
                upward: 4.0,
                life: 0.6,
                scale: 1.15
              });
              this.callbacks.onSniperHit?.({
                worldPos: proj.pos.clone(),
                amount: proj.damage,
                isBoss: true,
                isKill: killed,
                targetVariant: 'boss',
                hitDir: proj.dir.clone()
              });
              remove = true;
              break;
            }
          }
        }

        // 3. Arena wall, pillar & floor impact
        if (!remove) {
          const groundY = this.arena.getHeightAt(proj.pos.x, proj.pos.z);
          const arenaHit = this.arena.checkProjectileCollision?.(proj.pos, 0.16);
          if (proj.pos.y <= groundY + 0.05 || arenaHit?.hit) {
            this.particles.spawnBloodBurst(proj.pos, {
              count: 14,
              speed: 6.2,
              upward: 3.0,
              life: 0.5,
              scale: 0.9
            });
            remove = true;
          }
        }
      }

      if (remove) {
        this._disposeSplitPart(proj.part);
        this.sniperProjectiles.splice(i, 1);
      } else {
        proj.part.mesh.position.copy(proj.pos);
        proj.part.mesh.rotateZ(dt * 24.0);

        // Supersonic blood & shock trail
        proj.trailTimer += dt;
        while (proj.trailTimer >= 0.015) {
          proj.trailTimer -= 0.015;
          this.particles.spawnBloodBurst(proj.pos, {
            count: 2,
            speed: 2.2,
            upward: 0.4,
            life: 0.32,
            scale: 0.6
          });
        }
      }
    }
  }

  _hideVisuals() {
    this.shaftMesh.visible = false;
    this.hookHeadGroup.visible = false;
  }

  _updateHookGeometry(fromPos, toPos, chargeRatio = 0) {
    this._tmpDir.subVectors(toPos, fromPos);
    const len = this._tmpDir.length();
    if (len < 0.08) {
      this._hideVisuals();
      return;
    }

    const dir = this._tmpDir.divideScalar(len);

    // Position & orient telescoping striped Candy Cane shaft from Santa's cane tip straight to the hook head
    this.shaftMesh.visible = true;
    this.shaftMesh.position.copy(fromPos);
    this.shaftMesh.quaternion.setFromUnitVectors(this._upVec, dir);
    this.shaftMesh.scale.set(1.0 + chargeRatio * 0.16, len, 1.0 + chargeRatio * 0.16);
    // Keep peppermint stripes uniformly spaced regardless of how far the cane extends!
    this.stripeTex.repeat.set(1, Math.max(0.5, len * 1.15));

    // Position & orient curved J-hook right at the tip touching the target
    this.hookHeadGroup.visible = true;
    this.hookHeadGroup.position.copy(toPos).addScaledVector(dir, -0.16);
    this.hookHeadGroup.lookAt(toPos.clone().add(dir));
    const headScale = 1.0 + chargeRatio * 0.22;
    this.hookHeadGroup.scale.setScalar(headScale);
  }

  _findBestTarget(camera) {
    camera.getWorldDirection(this._camDir).normalize();
    let best = null;
    let bestScore = -Infinity;

    // 1. Scan active Reindeer (prioritize a Normal Deer grabbed by Grinch so Santa can cleanly interrupt his heal!)
    for (const deer of this.reindeerSystem.reindeer) {
      if (deer.state === 'consumed' || deer.state === 'levitated' || deer.state === 'hooked' || deer.state === 'dead') {
        continue;
      }
      deer.getCenterWorldPos(this._entityCenter);
      this._toEntity.subVectors(this._entityCenter, camera.position);
      const dist = this._toEntity.length();
      if (dist > HOOK_RANGE || dist < 1.0) continue;

      this._toEntity.divideScalar(dist);
      const dot = this._toEntity.dot(this._camDir);
      const minDot = deer.state === 'grinch_grabbed' ? 0.80 : 0.88;
      if (dot < minDot) continue;

      const grabBonus = deer.state === 'grinch_grabbed' ? 1.2 : 0;
      const score = dot * 2.5 - dist / HOOK_RANGE + grabBonus;
      if (score > bestScore) {
        bestScore = score;
        best = { kind: 'reindeer', entity: deer, dist };
      }
    }

    // 2. Scan active Krampus Bosses (for Grapple + short Stagger!)
    if (this.monsterSystem) {
      for (const boss of this.monsterSystem.monsters) {
        if (boss.state === 'dead' || boss.isRemoved) continue;
        boss.getCenterWorldPos(this._entityCenter);
        this._toEntity.subVectors(this._entityCenter, camera.position);
        const dist = this._toEntity.length();
        if (dist > HOOK_RANGE + 5.0 || dist < 3.0) continue;

        this._toEntity.divideScalar(dist);
        const dot = this._toEntity.dot(this._camDir);
        if (dot < 0.87) continue;

        const score = dot * 2.45 - dist / (HOOK_RANGE + 5.0);
        if (score > bestScore) {
          bestScore = score;
          best = { kind: 'boss', entity: boss, dist };
        }
      }
    }

    return best;
  }

  _getTargetContactPoint(outVec) {
    if (!this.lockedTarget) return outVec.copy(this.missTargetPos);
    if (this.targetKind === 'reindeer') {
      return this.lockedTarget.getCenterWorldPos(outVec);
    }
    if (this.targetKind === 'boss') {
      return this.lockedTarget.getCenterWorldPos(outVec);
    }
    return outVec.copy(this.missTargetPos);
  }

  update(playerState, playerController, caneTipPos, camera, dt, elapsedTime) {
    this.throwAnimTimer = Math.max(0, this.throwAnimTimer - dt);
    this.biteAnimTimer = Math.max(0, this.biteAnimTimer - dt);
    this.biteCooldown = Math.max(0, this.biteCooldown - dt);
    this.hookCooldown = Math.max(0, this.hookCooldown - dt);

    this.originPos.copy(caneTipPos);

    // Always step any live high-velocity sniper body-part projectiles!
    this._updateSniperProjectiles(dt);

    // Clear target halos on reindeer
    for (const deer of this.reindeerSystem.reindeer) {
      if (deer !== this.heldDeer && deer !== this.lockedTarget) {
        deer.setAuraState('none');
      }
    }

    if (this.state === 'idle') {
      this._hideVisuals();
      this.isCharging = false;
      this.chargeTime = 0;
      if (!playerState.isDead) {
        this.aimedCandidate = this._findBestTarget(camera);
        if (this.aimedCandidate?.kind === 'reindeer') {
          this.aimedCandidate.entity.setAuraState('targeted', 0, elapsedTime);
        }
      } else {
        this.aimedCandidate = null;
      }
    } else if (this.state === 'extending') {
      // Check if locked target died mid-flight
      const targetInvalid =
        (this.targetKind === 'reindeer' &&
          (!this.lockedTarget || this.lockedTarget.state === 'consumed')) ||
        (this.targetKind === 'boss' &&
          (!this.lockedTarget || this.lockedTarget.state === 'dead' || this.lockedTarget.isRemoved));

      if (targetInvalid) {
        this.targetKind = null;
        this.lockedTarget = null;
        this.state = 'retracting';
      } else {
        const dest = this._getTargetContactPoint(this._entityCenter);
        const toDest = dest.clone().sub(this.tipPos);
        const dist = toDest.length();
        const step = EXTEND_SPEED * dt;

        if (dist <= step + 0.35) {
          this.tipPos.copy(dest);
          if (this.lockedTarget) {
            // PHYSICAL CONTACT! Curved Candy Cane Hook latches right onto the enemy!
            this.state = 'latched';
            this.stateTimer = LATCH_PAUSE_SEC;

            const latchDir = this.tipPos.clone().sub(this.originPos);
            if (latchDir.lengthSq() > 0.001) latchDir.normalize();
            else latchDir.set(0, 0.2, 1);

            if (this.targetKind === 'reindeer') {
              this.particles.spawnHitImpact(this.tipPos, latchDir, {
                kind: 'grapple',
                targetVariant: this.lockedTarget.variant,
                isFinisher: false
              });
              this.callbacks.onHookLatch?.(this.targetKind, this.lockedTarget, this.tipPos.clone());
              const wasGrinchGrabbed = this.lockedTarget.state === 'grinch_grabbed';
              this.lockedTarget.state = 'levitated';
              this.lockedTarget.velocity.set(0, 0, 0);
              this.lockedTarget.angularVel.set(0, 0, 0);
              this.lockedTarget.warnGlint.visible = false;
              if (wasGrinchGrabbed) {
                this.monsterSystem?.interruptHealByDeer?.(this.lockedTarget);
              }
            } else if (this.targetKind === 'boss') {
              // Hook strikes Krampus: 35 impact dmg + brief stagger!
              const killed = this.lockedTarget.applyDamage(35, null);
              if (!killed) {
                this.lockedTarget.triggerStagger(0.75, null);
              }
              this.particles.spawnHitImpact(this.tipPos, latchDir, {
                kind: 'grapple',
                targetVariant: 'boss',
                isFinisher: true,
                isKill: killed
              });
              this.callbacks.onHookLatch?.(this.targetKind, this.lockedTarget, this.tipPos.clone());
              this.callbacks.onBossHooked?.(this.lockedTarget, this.tipPos.clone(), killed);
            }
          } else {
            // Whiffed empty air -> snap retract back cleanly
            this.state = 'retracting';
          }
        } else {
          this.tipPos.addScaledVector(toDest.divideScalar(dist), step);
        }
        this._updateHookGeometry(this.originPos, this.tipPos, 0);
      }
    } else if (this.state === 'latched') {
      // Crisp micro hit-stop as the curved hook physically grips the enemy before pulling!
      this.stateTimer -= dt;
      this._getTargetContactPoint(this.tipPos);
      this._updateHookGeometry(this.originPos, this.tipPos, 0.25);

      if (this.stateTimer <= 0) {
        if (this.targetKind === 'reindeer' && this.lockedTarget) {
          this.state = 'pulling';
          this.callbacks.onHookReel?.('reindeer');
        } else if (
          this.targetKind === 'boss' &&
          this.lockedTarget &&
          this.lockedTarget.state !== 'dead'
        ) {
          this.state = 'grappling';
          this.grappleTimer = 0;
          playerController.isGrounded = false;
          this.callbacks.onHookReel?.('boss');
        } else {
          this.state = 'retracting';
        }
      }
    } else if (this.state === 'pulling') {
      // Reel the hooked reindeer swiftly back along the shortening Candy Cane shaft right in front of Santa!
      const deer = this.lockedTarget;
      if (!deer || deer.state === 'consumed') {
        this.state = 'retracting';
      } else {
        camera.getWorldDirection(this._camDir).normalize();
        this._holdTarget
          .set(playerState.position.x, playerState.position.y + 0.88, playerState.position.z)
          .addScaledVector(this._camDir, 2.85);
        const floorY = this.arena.getHeightAt(this._holdTarget.x, this._holdTarget.z);
        if (this._holdTarget.y < floorY + 0.6) this._holdTarget.y = floorY + 0.6;

        const diff = this._holdTarget.clone().sub(deer.position);
        const dist = diff.length();
        const step = PULL_DEER_SPEED * dt;

        if (dist <= step + 0.35) {
          deer.position.copy(this._holdTarget);
          deer.root.position.copy(deer.position);
          this.heldDeer = deer;
          this.state = 'holding';
        } else {
          deer.position.addScaledVector(diff.divideScalar(dist), step);
          // Slight arc lift while pulling so hooves glide above snow
          const gY = this.arena.getHeightAt(deer.position.x, deer.position.z);
          if (deer.position.y < gY + 0.55) deer.position.y = gY + 0.55;
          deer.root.position.copy(deer.position);
          deer.yaw += dt * 4.5;
          deer.root.rotation.set(0, deer.yaw, 0);
        }

        deer.getCenterWorldPos(this.tipPos);
        deer.setAuraState('levitated', 0.15, elapsedTime);
        this._updateHookGeometry(this.originPos, this.tipPos, 0.15);
      }
    } else if (this.state === 'holding') {
      if (
        !this.heldDeer ||
        this.heldDeer.state === 'consumed' ||
        this.heldDeer.state === 'dead' ||
        this.heldDeer.hasExploded
      ) {
        // E.g. Armed Explosive Deer cooked all the way to 0.0s in Santa's hands -> clean release + 3s CD!
        this.heldDeer = null;
        this.lockedTarget = null;
        this.targetKind = null;
        this.isCharging = false;
        this.chargeTime = 0;
        this.state = 'idle';
        this.hookCooldown = HOOK_POST_ACTION_COOLDOWN;
        this._hideVisuals();
      } else {
        if (this.isCharging) {
          this.chargeTime = Math.min(MAX_CHARGE_SEC, this.chargeTime + dt);
        }
        const charge = this.chargeRatio;

        camera.getWorldDirection(this._camDir).normalize();
        this._camRight.crossVectors(this._camDir, camera.up).normalize();

        const bitePull = Math.sin(Math.min(1, this.biteAnimTimer * 4.2) * Math.PI) * 0.78;
        const holdDist = 2.95 - charge * 0.75 - bitePull;
        const headOnlyOffset = this.heldDeer.bitesRemaining === 1 ? -0.22 : 0.0;
        const anchorY =
          playerState.position.y + (playerState.isCrouching ? 0.56 : 0.86) + headOnlyOffset;

        this._holdTarget
          .set(playerState.position.x, anchorY, playerState.position.z)
          .addScaledVector(this._camDir, holdDist)
          .addScaledVector(this._camRight, 0.1);

        const groundAtTarget = this.arena.getHeightAt(this._holdTarget.x, this._holdTarget.z);
        if (this._holdTarget.y < groundAtTarget + 0.58) {
          this._holdTarget.y = groundAtTarget + 0.58;
        }

        const hoverBob = Math.sin(elapsedTime * 3.6) * 0.07;
        const jitterAmt = charge * charge * 0.08;
        this._holdTarget.y += hoverBob + (Math.random() - 0.5) * jitterAmt;
        this._holdTarget.x += (Math.random() - 0.5) * jitterAmt;
        this._holdTarget.z += (Math.random() - 0.5) * jitterAmt;

        const followBlend = 1 - Math.exp(-15.0 * dt);
        this.heldDeer.position.lerp(this._holdTarget, followBlend);
        this.heldDeer.root.position.copy(this.heldDeer.position);

        // Present broadside cleanly on the hook so all 3 bite segments (ARKA -> ÖN -> KAFA) read clearly!
        const desiredYaw = playerState.yaw + Math.PI * 0.42 + Math.sin(elapsedTime * 1.5) * 0.12;
        let diff = desiredYaw - this.heldDeer.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.heldDeer.yaw += diff * (1 - Math.exp(-7.5 * dt));

        this.heldDeer.root.rotation.set(0, this.heldDeer.yaw, 0);
        this.heldDeer.bodyPivot.rotation.set(
          Math.sin(elapsedTime * 2.5) * 0.08,
          0,
          Math.cos(elapsedTime * 2.2) * 0.1 + charge * 0.2
        );

        this.heldDeer.setAuraState('levitated', charge, elapsedTime);
        this.heldDeer.getCenterWorldPos(this.tipPos);
        this._updateHookGeometry(this.originPos, this.tipPos, charge);
      }
    } else if (this.state === 'holding_parts') {
      if (this.heldParts.length === 0) {
        this.state = 'idle';
      } else {
        if (this.isCharging) {
          this.chargeTime = Math.min(MAX_CHARGE_SEC, this.chargeTime + dt);
        }
        this._hideVisuals();
        this._positionFloatingParts(
          this.heldParts,
          playerState,
          camera,
          dt,
          elapsedTime,
          this.chargeRatio
        );
      }
    } else if (this.state === 'bursting') {
      this._hideVisuals();
      if (this.burstQueue.length > 0) {
        const queuedParts = this.burstQueue.map((b) => b.part);
        this._positionFloatingParts(queuedParts, playerState, camera, dt, elapsedTime, 1.0);
        this.burstTimer -= dt;
        if (this.burstTimer <= 0) {
          this._fireNextBurstPart(camera);
        }
      } else {
        this.state = 'idle';
        this.hookCooldown = HOOK_POST_ACTION_COOLDOWN;
      }
    } else if (this.state === 'grappling') {
      // Pull Santa rapidly across the Colosseum straight into Krampus (grapple)!
      const boss = this.lockedTarget;
      this.grappleTimer += dt;
      if (!boss || boss.state === 'dead' || boss.isRemoved || this.grappleTimer > 1.35) {
        this.state = 'retracting';
        this.lockedTarget = null;
        this.targetKind = null;
        this.hookCooldown = HOOK_POST_ACTION_COOLDOWN;
      } else {
        boss.getCenterWorldPos(this.tipPos);
        const toBoss = this.tipPos.clone().sub(playerController.position);
        const horizDist = Math.hypot(toBoss.x, toBoss.z);

        if (horizDist <= 3.75 * boss.scale) {
          // Arrived right in strike range -> release with crisp combat hop!
          playerController.velocity.set(
            (toBoss.x / (horizDist || 1)) * 5.0,
            4.8,
            (toBoss.z / (horizDist || 1)) * 5.0
          );
          playerController.isGrounded = false;
          this.state = 'idle';
          this.lockedTarget = null;
          this.targetKind = null;
          this.hookCooldown = HOOK_POST_ACTION_COOLDOWN;
          this._hideVisuals();
        } else {
          const dir = toBoss.normalize();
          playerController.velocity.set(
            dir.x * GRAPPLE_SANTA_SPEED,
            Math.max(1.8, dir.y * GRAPPLE_SANTA_SPEED + 2.4),
            dir.z * GRAPPLE_SANTA_SPEED
          );
          playerController.isGrounded = false;
          this._updateHookGeometry(this.originPos, this.tipPos, 0.5);
        }
      }
    } else if (this.state === 'retracting') {
      const backVec = this.originPos.clone().sub(this.tipPos);
      const dist = backVec.length();
      const step = RETRACT_SPEED * dt;
      if (dist <= step + 0.35) {
        this.state = 'idle';
        this.lockedTarget = null;
        this.targetKind = null;
        this.hookCooldown = Math.max(this.hookCooldown, 0.25);
        this._hideVisuals();
      } else {
        this.tipPos.addScaledVector(backVec.divideScalar(dist), step);
        this._updateHookGeometry(this.originPos, this.tipPos, 0);
      }
    }

    return {
      state: this.state,
      isActive: this.state !== 'idle',
      isHolding: this.isHolding,
      isHoldingParts: this.isHoldingParts,
      isGrappling: this.isGrappling,
      hasTarget: Boolean(this.aimedCandidate),
      targetKind: this.aimedCandidate?.kind ?? this.targetKind,
      targetVariant:
        this.aimedCandidate?.kind === 'reindeer' ? this.aimedCandidate.entity.variant : null,
      targetHp:
        this.aimedCandidate?.kind === 'reindeer'
          ? this.aimedCandidate.entity.hp
          : this.aimedCandidate?.kind === 'boss'
            ? this.aimedCandidate.entity.hp
            : 0,
      isCharging: this.isCharging,
      chargeRatio: this.chargeRatio,
      bitesRemaining: this.isHoldingParts
        ? this.heldParts.length
        : this.heldDeer
          ? this.heldDeer.bitesRemaining
          : 0,
      heldVariant: this.isHoldingParts
        ? 'attack_parts'
        : this.heldDeer
          ? this.heldDeer.variant
          : null,
      heldIsFrozenSpiky: Boolean(this.heldDeer?.isFrozenSpiky),
      heldIsBombArmed: Boolean(this.heldDeer?.isBombArmed),
      heldBombFuse: this.heldDeer?.isBombArmed ? Math.max(0, this.heldDeer.bombFuseRemaining) : 0,
      throwAnimTimer: this.throwAnimTimer,
      biteAnimTimer: this.biteAnimTimer,
      hookReady: this.hookCooldown <= 0.01 && this.state === 'idle',
      hookCooldownRemaining: this.hookCooldown,
      hookCooldownRatio: THREE.MathUtils.clamp(
        1.0 - this.hookCooldown / HOOK_POST_ACTION_COOLDOWN,
        0,
        1
      )
    };
  }
}
