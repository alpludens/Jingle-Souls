import * as THREE from 'three';

// Mode 3: Candy Cane Rifle Combat System
// - LMB: Wrapped Christmas Candies (0.50s cooldown, 10 dmg) + Confetti Cone shooting effect
// - RMB: Giant Christmas Candy Rocket (6.0s cooldown) with continuous confetti trail,
//        100 AoE damage in a medium-sized area (5.8m radius), 0 self-damage + strong TF2 Rocket Jump!

const CANDY_COLORS = [0xe61e32, 0x16a34a, 0xf2b81b, 0x1e90e6];
const CANDY_FIRE_COOLDOWN = 0.50;
const CANDY_DAMAGE = 10;
const ROCKET_COOLDOWN = 6.0;
const ROCKET_BLAST_RADIUS = 5.8;
const ROCKET_BLAST_DAMAGE = 100;

export class CandyRifleSystem {
  constructor(scene, arena, reindeerSystem, monsterSystem, particles, callbacks = {}) {
    this.scene = scene;
    this.arena = arena;
    this.reindeerSystem = reindeerSystem;
    this.monsterSystem = monsterSystem;
    this.particles = particles;
    this.callbacks = callbacks;

    this.candies = [];
    this.rockets = [];
    this.fireCooldown = 0;
    this.rocketCooldown = 0;
    this.colorCursor = 0;

    // Shared geometries & glossy festive candy wrapper materials
    this.candyBodyGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.14, 12);
    this.candyBodyGeo.rotateX(Math.PI / 2);
    this.candyStripeGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.042, 12);
    this.candyStripeGeo.rotateX(Math.PI / 2);
    this.candyWrapGeo = new THREE.ConeGeometry(0.052, 0.085, 8);

    this.rocketBodyGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.44, 16);
    this.rocketBodyGeo.rotateX(Math.PI / 2);
    this.rocketStripeGeo = new THREE.CylinderGeometry(0.156, 0.156, 0.095, 16);
    this.rocketStripeGeo.rotateX(Math.PI / 2);
    this.rocketWrapGeo = new THREE.ConeGeometry(0.145, 0.23, 10);

    this.matWhiteStripe = new THREE.MeshPhysicalMaterial({
      color: 0xfbfdff,
      roughness: 0.16,
      metalness: 0.05,
      clearcoat: 1.0
    });

    this.candyMaterials = CANDY_COLORS.map(
      (hex) =>
        new THREE.MeshPhysicalMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 0.24,
          roughness: 0.18,
          metalness: 0.15,
          clearcoat: 1.0,
          clearcoatRoughness: 0.1
        })
    );

    this.matRocketMain = new THREE.MeshPhysicalMaterial({
      color: 0xe61c2e,
      emissive: 0x7a0c16,
      emissiveIntensity: 0.55,
      roughness: 0.15,
      metalness: 0.18,
      clearcoat: 1.0
    });

    this.matRocketWrapper = new THREE.MeshPhysicalMaterial({
      color: 0xf7c52b,
      emissive: 0x614406,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.35,
      clearcoat: 0.9
    });

    this._camDir = new THREE.Vector3();
    this._aimTarget = new THREE.Vector3();
    this._samplePt = new THREE.Vector3();
    this._targetCenter = new THREE.Vector3();
  }

  clearAll() {
    for (const c of this.candies) this.scene.remove(c.mesh);
    for (const r of this.rockets) this.scene.remove(r.mesh);
    this.candies.length = 0;
    this.rockets.length = 0;
    this.fireCooldown = 0;
    this.rocketCooldown = 0;
  }

  _createWrappedCandyMesh(mat) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.candyBodyGeo, mat);
    body.castShadow = false;
    group.add(body);

    const stripe = new THREE.Mesh(this.candyStripeGeo, this.matWhiteStripe);
    group.add(stripe);

    const frontWrap = new THREE.Mesh(this.candyWrapGeo, mat);
    frontWrap.rotation.x = -Math.PI / 2;
    frontWrap.position.z = 0.105;
    group.add(frontWrap);

    const backWrap = new THREE.Mesh(this.candyWrapGeo, mat);
    backWrap.rotation.x = Math.PI / 2;
    backWrap.position.z = -0.105;
    group.add(backWrap);

    return group;
  }

  _createGiantCandyRocketMesh() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.rocketBodyGeo, this.matRocketMain);
    body.castShadow = false;
    group.add(body);

    const stripeFront = new THREE.Mesh(this.rocketStripeGeo, this.matWhiteStripe);
    stripeFront.position.z = 0.095;
    group.add(stripeFront);

    const stripeBack = new THREE.Mesh(this.rocketStripeGeo, this.matWhiteStripe);
    stripeBack.position.z = -0.095;
    group.add(stripeBack);

    const noseWrap = new THREE.Mesh(this.rocketWrapGeo, this.matRocketWrapper);
    noseWrap.rotation.x = -Math.PI / 2;
    noseWrap.position.z = 0.3;
    group.add(noseWrap);

    const tailWrap = new THREE.Mesh(this.rocketWrapGeo, this.matRocketWrapper);
    tailWrap.rotation.x = Math.PI / 2;
    tailWrap.position.z = -0.3;
    group.add(tailWrap);

    return group;
  }

  // March along camera sightline to converge on reindeer, Krampus bosses, pillars, walls, or snow floor
  _resolveAimPoint(camera, maxDist = 78.0) {
    camera.getWorldDirection(this._camDir).normalize();
    let bestDist = maxDist;

    // 1. Check Reindeer targets
    for (const deer of this.reindeerSystem.reindeer) {
      if (deer.state === 'consumed' || deer.state === 'dead') continue;
      deer.getCenterWorldPos(this._targetCenter);
      const toT = this._targetCenter.clone().sub(camera.position);
      const proj = toT.dot(this._camDir);
      if (proj <= 1.2 || proj >= bestDist) continue;
      const perpSq = toT.lengthSq() - proj * proj;
      if (perpSq < 1.05 * 1.05) {
        bestDist = proj;
      }
    }

    // 2. Check Krampus Boss targets
    if (this.monsterSystem) {
      for (const boss of this.monsterSystem.monsters) {
        if (boss.state === 'dead' || boss.isRemoved) continue;
        boss.getCenterWorldPos(this._targetCenter);
        const toT = this._targetCenter.clone().sub(camera.position);
        const proj = toT.dot(this._camDir);
        if (proj <= 1.2 || proj >= bestDist) continue;
        const perpSq = toT.lengthSq() - proj * proj;
        const r = 1.65 * boss.scale;
        if (perpSq < r * r) {
          bestDist = proj;
        }
      }
    }

    // 3. March against Colosseum floor, pillars & perimeter wall (essential for crisp TF2 rocket jumping!)
    const step = 0.6;
    for (let d = 1.0; d < bestDist; d += step) {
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

    return this._aimTarget.copy(camera.position).addScaledVector(this._camDir, bestDist);
  }

  tryFireCandy(muzzlePos, camera) {
    if (this.fireCooldown > 0) return false;
    this.fireCooldown = CANDY_FIRE_COOLDOWN;

    const targetPt = this._resolveAimPoint(camera, 80.0);
    const dir = targetPt.clone().sub(muzzlePos);
    if (dir.lengthSq() < 0.04) {
      camera.getWorldDirection(dir);
    }
    dir.normalize();

    const mat = this.candyMaterials[this.colorCursor % this.candyMaterials.length];
    this.colorCursor += 1;

    const mesh = this._createWrappedCandyMesh(mat);
    mesh.position.copy(muzzlePos);
    mesh.lookAt(muzzlePos.clone().add(dir));
    this.scene.add(mesh);

    this.candies.push({
      mesh,
      pos: muzzlePos.clone(),
      vel: dir.clone().multiplyScalar(52.0),
      age: 0,
      maxLife: 2.0
    });

    this.particles.spawnConfettiCone(muzzlePos, dir, {
      count: 18,
      spread: 0.32,
      speed: 11.5
    });

    this.callbacks.onCandyFired?.();
    return true;
  }

  tryFireCandyRocket(muzzlePos, camera) {
    if (this.rocketCooldown > 0) return false;
    this.rocketCooldown = ROCKET_COOLDOWN;

    const targetPt = this._resolveAimPoint(camera, 85.0);
    const dir = targetPt.clone().sub(muzzlePos);
    if (dir.lengthSq() < 0.04) {
      camera.getWorldDirection(dir);
    }
    dir.normalize();

    const mesh = this._createGiantCandyRocketMesh();
    mesh.position.copy(muzzlePos);
    mesh.lookAt(muzzlePos.clone().add(dir));
    this.scene.add(mesh);

    this.rockets.push({
      mesh,
      pos: muzzlePos.clone(),
      vel: dir.clone().multiplyScalar(30.0),
      dir: dir.clone(),
      age: 0,
      maxLife: 3.2,
      trailTimer: 0
    });

    this.particles.spawnConfettiCone(muzzlePos, dir, {
      count: 24,
      spread: 0.42,
      speed: 13.0
    });

    this.callbacks.onRocketFired?.();
    return true;
  }

  _detonateRocket(blastPos, playerController) {
    this.particles.spawnConfettiBurst(blastPos, {
      count: 54,
      speed: 12.8,
      upward: 6.6,
      life: 1.3,
      scale: 1.35
    });
    this.particles.spawnBurst(blastPos, {
      count: 18,
      palette: ['red', 'gold', 'white'],
      speed: 9.8,
      upward: 5.5,
      life: 0.6,
      scale: 1.35
    });
    this.particles.spawnImpactFlash(blastPos, {
      colorHex: 0xffe49e,
      startScale: 1.4,
      endScale: 4.8,
      life: 0.22
    });
    this.particles.spawnImpactRing(blastPos, new THREE.Vector3(0, 1, 0), {
      colorHex: 0xff8c3a,
      startRadius: 0.5,
      endRadius: ROCKET_BLAST_RADIUS * 1.05,
      life: 0.34,
      opacity: 0.85
    });
    this.particles.spawnBlastWave(blastPos, ROCKET_BLAST_RADIUS * 0.94, 0xe82436);

    // AoE damage to BOTH Reindeer AND Krampus Bosses!
    const deerRes = this.reindeerSystem.applyAreaExplosion(blastPos, ROCKET_BLAST_RADIUS, ROCKET_BLAST_DAMAGE);
    const bossRes = this.monsterSystem?.applyAreaExplosion(blastPos, ROCKET_BLAST_RADIUS, ROCKET_BLAST_DAMAGE);
    const totalHits = (deerRes?.hitCount ?? 0) + (bossRes?.hitCount ?? 0);
    const totalKills = (deerRes?.killCount ?? 0) + (bossRes?.killCount ?? 0);

    // 0 self-damage to Santa + strong TF2 Rocket Jump push!
    const launchedSanta = playerController.applyRocketJumpImpulse(blastPos, ROCKET_BLAST_RADIUS);

    this.callbacks.onRocketExplode?.(blastPos, launchedSanta, {
      hitCount: totalHits,
      killCount: totalKills,
      killedBoss: (bossRes?.killCount ?? 0) > 0
    });
  }

  update(playerController, dt) {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.rocketCooldown = Math.max(0, this.rocketCooldown - dt);

    // Update wrapped Christmas candy projectiles
    for (let i = this.candies.length - 1; i >= 0; i--) {
      const c = this.candies[i];
      c.age += dt;
      c.vel.y -= 3.8 * dt;
      c.pos.addScaledVector(c.vel, dt);
      c.mesh.position.copy(c.pos);
      c.mesh.rotation.z += dt * 16.0;

      let remove = c.age >= c.maxLife;

      // 1. Reindeer collision
      if (!remove) {
        for (const deer of this.reindeerSystem.reindeer) {
          if (deer.state === 'consumed' || deer.state === 'dead') continue;
          deer.getCenterWorldPos(this._targetCenter);
          if (c.pos.distanceToSquared(this._targetCenter) < 1.18 * 1.18) {
            const hitDir = c.vel.clone().normalize();
            const kb = hitDir.clone().multiplyScalar(3.4);
            kb.y = 1.2;
            const killed = deer.applyDamage(CANDY_DAMAGE, kb);
            if (killed) {
              this.reindeerSystem.notifyKill(deer, 'candy');
            }
            this.particles.spawnHitImpact(c.pos, hitDir, {
              kind: 'candy',
              targetVariant: deer.variant,
              isKill: killed
            });
            this.particles.spawnConfettiBurst(c.pos, {
              count: 6,
              speed: 5.2,
              upward: 2.4,
              life: 0.58,
              scale: 0.8
            });
            this.callbacks.onCandyHit?.({
              worldPos: c.pos.clone(),
              amount: CANDY_DAMAGE,
              isKill: killed,
              isBoss: false,
              targetVariant: deer.variant,
              hitDir
            });
            remove = true;
            break;
          }
        }
      }

      // 2. Krampus Boss collision
      if (!remove && this.monsterSystem) {
        for (const boss of this.monsterSystem.monsters) {
          if (boss.state === 'dead' || boss.isRemoved) continue;
          boss.getCenterWorldPos(this._targetCenter);
          const hitR = 1.55 * boss.scale + 0.35;
          if (c.pos.distanceToSquared(this._targetCenter) < hitR * hitR) {
            const hitDir = c.vel.clone().normalize();
            const kb = hitDir.clone().setY(0).normalize().multiplyScalar(1.4);
            const killed = this.monsterSystem.applyProjectileHit(boss, c.pos.clone(), CANDY_DAMAGE, kb, {
              kind: 'candy',
              skipAudio: true,
              hitDir
            });
            this.particles.spawnHitImpact(c.pos, hitDir, {
              kind: 'candy',
              targetVariant: 'boss',
              isKill: killed
            });
            this.particles.spawnConfettiBurst(c.pos, {
              count: 7,
              speed: 5.8,
              upward: 2.6,
              life: 0.58,
              scale: 0.86
            });
            this.callbacks.onCandyHit?.({
              worldPos: c.pos.clone(),
              amount: CANDY_DAMAGE,
              isKill: killed,
              isBoss: true,
              targetVariant: 'boss',
              hitDir
            });
            remove = true;
            break;
          }
        }
      }

      // 3. Arena walls, pillars & snow floor hit check
      if (!remove) {
        const groundY = this.arena.getHeightAt(c.pos.x, c.pos.z);
        const arenaHit = this.arena.checkProjectileCollision?.(c.pos, 0.14);
        if (c.pos.y <= groundY || arenaHit?.hit) {
          this.particles.spawnConfettiBurst(c.pos, {
            count: 7,
            speed: 4.0,
            upward: 2.4,
            life: 0.55,
            scale: 0.75
          });
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(c.mesh);
        this.candies.splice(i, 1);
      }
    }

    // Update Giant Christmas Candy Rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.age += dt;
      r.pos.addScaledVector(r.vel, dt);
      r.mesh.position.copy(r.pos);
      r.mesh.rotateZ(dt * 11.0);

      r.trailTimer += dt;
      while (r.trailTimer >= 0.02) {
        r.trailTimer -= 0.02;
        const tailPos = r.pos.clone().addScaledVector(r.dir, -0.36);
        this.particles.spawnConfettiBurst(tailPos, {
          count: 3,
          speed: 3.2,
          upward: 0.9,
          life: 0.68,
          scale: 0.92
        });
      }

      let exploded = r.age >= r.maxLife;

      // Reindeer direct-hit check
      if (!exploded) {
        for (const deer of this.reindeerSystem.reindeer) {
          if (deer.state === 'consumed' || deer.state === 'dead') continue;
          deer.getCenterWorldPos(this._targetCenter);
          if (r.pos.distanceToSquared(this._targetCenter) < 1.35 * 1.35) {
            exploded = true;
            break;
          }
        }
      }

      // Krampus Boss direct-hit check
      if (!exploded && this.monsterSystem) {
        for (const boss of this.monsterSystem.monsters) {
          if (boss.state === 'dead' || boss.isRemoved) continue;
          boss.getCenterWorldPos(this._targetCenter);
          const hitR = 1.65 * boss.scale + 0.4;
          if (r.pos.distanceToSquared(this._targetCenter) < hitR * hitR) {
            exploded = true;
            break;
          }
        }
      }

      // Arena walls, pillars & snow floor impact check (enables TF2 floor & wall rocket jumps!)
      if (!exploded) {
        const groundY = this.arena.getHeightAt(r.pos.x, r.pos.z);
        const arenaHit = this.arena.checkProjectileCollision?.(r.pos, 0.22);
        if (r.pos.y <= groundY + 0.14) {
          r.pos.y = groundY + 0.12;
          exploded = true;
        } else if (arenaHit?.hit) {
          exploded = true;
        }
      }

      if (exploded) {
        this._detonateRocket(r.pos.clone(), playerController);
        this.scene.remove(r.mesh);
        this.rockets.splice(i, 1);
      }
    }

    return {
      fireReady: this.fireCooldown <= 0.01,
      fireCooldownRemaining: this.fireCooldown,
      fireCooldownRatio: THREE.MathUtils.clamp(1.0 - this.fireCooldown / CANDY_FIRE_COOLDOWN, 0, 1),
      rocketReady: this.rocketCooldown <= 0.01,
      rocketCooldownRemaining: this.rocketCooldown,
      rocketCooldownRatio: THREE.MathUtils.clamp(1.0 - this.rocketCooldown / ROCKET_COOLDOWN, 0, 1)
    };
  }
}
