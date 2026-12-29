import * as THREE from 'three';

// Christmas Colosseum 4-Deer Roster System:
// - 'normal' : 40 HP, passive roaming (never chases Santa), ONLY edible deer (RMB: 3 bites x +30 HP)
//              3 summoned in the outer ring at non-boss wave start; must also be cleared for wave end
// - 'attack' : 50 HP, hit-and-run mid-range charge (25 dmg), flees on hit or miss.
//              RMB while hooked: splits into 3 bloody parts -> LMB 3-round sniper burst (20 dmg each)
// - 'snow'   : 30 HP, same hit-and-run AI + leaves 3s glowing frost snow trails (6 dmg / 0.5s + 45% slow).
//              RMB while hooked: freezes into Spiky Frozen Deer -> shatters on impact into 8 plane-parallel spikes (25 dmg)
// - 'bomber' : 60 HP, same hit-and-run AI, MUCH faster! Charge contact explodes (60 dmg + knockback to Santa & deers).
//              RMB while hooked: arms 3.0s cookable bomb fuse with on-screen countdown (100 enemy dmg / 60 Santa dmg)

const VARIANT_SPECS = {
  normal: {
    label: 'NORMAL GEYİK',
    isEdible: true,
    isHostile: false,
    canSplit: false,
    canFreeze: false,
    canArmBomb: false,
    scale: 0.96,
    maxHp: 40,
    walkSpeed: 2.3,
    runSpeed: 3.5,
    chargeSpeed: 0,
    fleeSpeed: 4.6,
    telegraphSec: 0,
    damage: 0,
    coatHex: 0x6b4730,
    bellyHex: 0xdcd0be,
    antlerHex: 0xe4dac8,
    antlerEmissive: 0x000000
  },
  attack: {
    label: 'SALDIRI GEYİĞİ',
    isEdible: false,
    isHostile: true,
    canSplit: true,
    canFreeze: false,
    canArmBomb: false,
    scale: 1.02,
    maxHp: 50,
    walkSpeed: 3.2,
    runSpeed: 3.5,
    chargeSpeed: 17.5,
    fleeSpeed: 5.0,
    telegraphSec: 0.50,
    damage: 25,
    coatHex: 0x3b1f26,
    bellyHex: 0x76262e,
    antlerHex: 0x991b28,
    antlerEmissive: 0x85101d
  },
  snow: {
    label: 'KAR GEYİĞİ',
    isEdible: false,
    isHostile: true,
    canSplit: false,
    canFreeze: true,
    canArmBomb: false,
    scale: 0.95,
    maxHp: 30,
    walkSpeed: 3.3,
    runSpeed: 3.6,
    chargeSpeed: 17.5,
    fleeSpeed: 5.2,
    telegraphSec: 0.50,
    damage: 25,
    coatHex: 0xcceeff,
    bellyHex: 0xf5fcff,
    antlerHex: 0x74e4ff,
    antlerEmissive: 0x2088b8
  },
  bomber: {
    label: 'PATLAYICI GEYİK',
    isEdible: false,
    isHostile: true,
    canSplit: false,
    canFreeze: false,
    canArmBomb: true,
    scale: 1.06,
    maxHp: 60,
    walkSpeed: 4.2,
    runSpeed: 4.4,
    chargeSpeed: 22.8,
    fleeSpeed: 6.2,
    telegraphSec: 0.42,
    damage: 60,
    coatHex: 0xa81d2b,
    bellyHex: 0xf6ca42,
    antlerHex: 0xfad550,
    antlerEmissive: 0x684506
  }
};

const SNOW_TRAIL_LIFETIME = 3.0;
const SNOW_TRAIL_RADIUS = 1.08;
const SNOW_TRAIL_DOT_DAMAGE = 6;
const SNOW_TRAIL_DOT_INTERVAL = 0.50;
const ICE_SPIKE_COUNT = 8;
const ICE_SPIKE_DAMAGE = 25;
const ICE_SPIKE_SPEED = 34.0;
const ICE_SPIKE_RANGE = 19.0;
const BOMB_FUSE_DURATION = 3.0;

function createSnowTrailTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0.0, 'rgba(215, 248, 255, 0.92)');
  grad.addColorStop(0.45, 'rgba(105, 215, 255, 0.68)');
  grad.addColorStop(0.78, 'rgba(56, 178, 240, 0.28)');
  grad.addColorStop(1.0, 'rgba(40, 150, 230, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createIceTrailTexture() {
  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // Longitudinal fade (top y=0 is spear base = bright, bottom y=h is tail = 0)
  // Cross-section beam (center x=0.5 is blazing white, edges fade into bright frost cyan)
  for (let y = 0; y < h; y++) {
    const v = 1.0 - y / (h - 1); // 1 at head -> 0 at tail
    const longFade = Math.pow(v, 1.45);
    for (let x = 0; x < w; x++) {
      const dx = Math.abs((x / (w - 1)) * 2 - 1); // 0 center -> 1 edge
      const crossFade = Math.pow(Math.max(0, 1.0 - dx), 1.85);
      const coreMix = Math.pow(Math.max(0, 1.0 - dx * 2.1), 2.0) * v;

      const alpha = Math.min(1.0, longFade * crossFade * 0.96);
      const r = Math.round(THREE.MathUtils.lerp(75, 255, coreMix));
      const g = Math.round(THREE.MathUtils.lerp(232, 255, coreMix));
      const b = 255;

      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftShadowTex() {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size * 0.46);
  grad.addColorStop(0.0, 'rgba(8, 12, 20, 0.48)');
  grad.addColorStop(0.55, 'rgba(8, 12, 20, 0.20)');
  grad.addColorStop(1.0, 'rgba(8, 12, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

let NEXT_REINDEER_ID = 1;

export class Reindeer {
  constructor(scene, shared, variant = 'normal', statMult = 1.0) {
    this.id = NEXT_REINDEER_ID++;
    this.scene = scene;
    this.shared = shared;
    this.variant = VARIANT_SPECS[variant] ? variant : 'normal';
    this.spec = VARIANT_SPECS[this.variant];

    this.root = new THREE.Group();
    this.root.name = `Reindeer-${this.variant}-${this.id}`;
    this.root.scale.setScalar(this.spec.scale);
    this.scene.add(this.root);

    this.matCoat = new THREE.MeshStandardMaterial({
      color: this.spec.coatHex,
      roughness: 0.84,
      metalness: 0.06
    });
    this.matBelly = new THREE.MeshStandardMaterial({
      color: this.spec.bellyHex,
      roughness: 0.88,
      metalness: 0.04
    });
    this.matAntler = new THREE.MeshStandardMaterial({
      color: this.spec.antlerHex,
      emissive: this.spec.antlerEmissive,
      emissiveIntensity: this.spec.antlerEmissive ? 0.65 : 0,
      roughness: 0.65,
      metalness: 0.1
    });

    // State & physics
    // 'roaming' | 'telegraph' | 'charging' | 'staggered' | 'levitated' | 'thrown' | 'dead' | 'consumed'
    this.state = 'roaming';
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.angularVel = new THREE.Vector3();
    this.yaw = Math.random() * Math.PI * 2;

    // Fixed HP per deer variant across all waves (Normal 40, Attack 50, Snow 30, Explosive 60)
    this.maxHp = this.spec.maxHp;
    this.hp = this.maxHp;
    this.bitesRemaining = 3;
    this.lastHitAttackId = -1;
    this.hitFlashTimer = 0;
    this.deadTimer = 0;
    this.throwBounceCount = 0;
    this.throwImmunityTimer = 0;
    this.wasHookThrown = false;
    this.thrownDamage = 0;
    this.hasExploded = false;
    this.hasShattered = false;
    this.isFrozenSpiky = false;
    this.isBombArmed = false;
    this.bombFuseRemaining = 0;
    this.bombFuseMax = BOMB_FUSE_DURATION;
    this.bombBeepCursor = 0;
    this.lastTrailPos = new THREE.Vector3(9999, 0, 9999);
    this.trailDropTimer = 0;
    this.killReported = false;
    this.isRemoved = false;
    this.materialsTransferred = false;

    // Combat Charge & Hit-and-Run AI
    this.provoked = this.spec.isHostile;
    this.chargeCooldown = 1.0 + Math.random() * 1.6;
    this.telegraphTimer = 0;
    this.chargeTimer = 0;
    this.chargeDir = new THREE.Vector3();
    this.fleeTimer = 0;
    this.fleeAngleBias = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.45);
    this.staggerTimer = 0;

    // Movement & Organic Anti-Orbit / Spread Steering
    this.gaitPhase = Math.random() * Math.PI * 2;
    this.wanderTarget = new THREE.Vector3();
    this.hasWanderTarget = false;
    this.pauseTimer = 0;
    this.weavePhase = Math.random() * Math.PI * 2;
    this.weaveFreq = 1.1 + Math.random() * 0.85;
    this.weaveBias = (Math.random() - 0.5) * 0.45;
    this.weaveTargetBias = (Math.random() - 0.5) * 0.62;
    this.weaveTimer = 1.0 + Math.random() * 1.8;
    this.flankSign = Math.random() < 0.5 ? 1 : -1;
    this.walkSpeed = this.spec.walkSpeed * (0.94 + Math.random() * 0.14);
    this.runSpeed = this.spec.runSpeed * (0.94 + Math.random() * 0.14);
    this.chargeSpeed = this.spec.chargeSpeed;
    this.fleeSpeed = this.spec.fleeSpeed ?? 9.5;
    this.damage = this.spec.damage; // Exact 25 dmg for Attack Deers!

    this._buildVisuals();
    this._buildShadowAndAura();
  }

  _mesh(geo, mat, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  }

  _buildLeg(x, z, matUpper, matFetlock, matHoof, isBack = false) {
    const hip = new THREE.Group();
    hip.position.set(x, -0.12, z);

    // Muscular low-poly upper thigh/shoulder block
    const upper = this._mesh(new THREE.BoxGeometry(0.122, 0.36, isBack ? 0.145 : 0.128), matUpper);
    upper.position.set(0, -0.17, isBack ? -0.015 : 0);
    upper.rotation.x = isBack ? -0.08 : 0.04;
    hip.add(upper);

    // Subtle geometric knee/hock joint contour
    const joint = this._mesh(new THREE.BoxGeometry(0.094, 0.096, 0.104), matUpper);
    joint.position.set(0, -0.37, isBack ? -0.032 : 0.01);
    hip.add(joint);

    // Slender low-poly cannon bone
    const lower = this._mesh(new THREE.BoxGeometry(0.076, 0.35, 0.084), matUpper);
    lower.position.set(0, -0.56, isBack ? -0.014 : 0.004);
    lower.rotation.x = isBack ? 0.06 : -0.03;
    hip.add(lower);

    // Light fur fetlock tuft right above the hoof
    const fetlock = this._mesh(new THREE.BoxGeometry(0.088, 0.066, 0.096), matFetlock);
    fetlock.position.set(0, -0.715, 0.002);
    hip.add(fetlock);

    // Crisp dark geometric cloven hoof
    const hoof = this._mesh(new THREE.BoxGeometry(0.096, 0.084, 0.126), matHoof);
    hoof.position.set(0, -0.78, 0.02);
    hip.add(hoof);

    return hip;
  }

  _buildVisuals() {
    const {
      matHoof,
      matNose,
      matCut,
      matCollarRed,
      matBellGold,
      matHarnessDark,
      matEyeGlint,
      matEyeSocket,
      matAttackSpike,
      matIceTrim
    } = this.shared;

    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.set(0, 0.94, 0);
    this.root.add(this.bodyPivot);

    // SECTION 1 (Bite 1): Rear Hindquarters + Back Legs + Two-Tone Tail
    this.rearGroup = new THREE.Group();
    this.bodyPivot.add(this.rearGroup);

    const rearBody = this._mesh(new THREE.BoxGeometry(0.46, 0.42, 0.62), this.matCoat);
    rearBody.position.set(0, 0.04, -0.30);
    this.rearGroup.add(rearBody);

    // Low-poly sculpted haunch / upper back contour
    const rearSpine = this._mesh(new THREE.BoxGeometry(0.38, 0.09, 0.52), this.matCoat);
    rearSpine.position.set(0, 0.255, -0.28);
    this.rearGroup.add(rearSpine);

    const rearBelly = this._mesh(new THREE.BoxGeometry(0.38, 0.13, 0.56), this.matBelly);
    rearBelly.position.set(0, -0.14, -0.30);
    this.rearGroup.add(rearBelly);

    // Classic pale low-poly deer rump patch under the tail
    const rumpPatch = this._mesh(new THREE.BoxGeometry(0.32, 0.24, 0.055), this.matBelly);
    rumpPatch.position.set(0, 0.04, -0.60);
    this.rearGroup.add(rumpPatch);

    // Two-tone upturned low-poly reindeer tail (coat top + bright fluffy underside tip!)
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.19, -0.60);
    tailGroup.rotation.x = 0.52;
    const tailUpper = this._mesh(new THREE.BoxGeometry(0.115, 0.12, 0.16), this.matCoat);
    tailUpper.position.set(0, 0.03, -0.05);
    const tailFluff = this._mesh(new THREE.BoxGeometry(0.135, 0.14, 0.15), this.matBelly);
    tailFluff.position.set(0, -0.015, -0.075);
    const tailTip = this._mesh(new THREE.BoxGeometry(0.095, 0.095, 0.10), this.matBelly);
    tailTip.position.set(0, 0.04, -0.145);
    tailTip.rotation.x = 0.35;
    tailGroup.add(tailUpper, tailFluff, tailTip);
    this.rearGroup.add(tailGroup);

    this.backLegL = this._buildLeg(0.165, -0.44, this.matCoat, this.matBelly, matHoof, true);
    this.backLegR = this._buildLeg(-0.165, -0.44, this.matCoat, this.matBelly, matHoof, true);
    this.rearGroup.add(this.backLegL, this.backLegR);

    this.rearCutCap = this._mesh(new THREE.BoxGeometry(0.42, 0.38, 0.04), matCut, false);
    this.rearCutCap.position.set(0, 0.04, 0.01);
    this.rearCutCap.visible = false;
    this.rearGroup.add(this.rearCutCap);

    // Gift-Bomb saddle cleanly strapped onto Bomber Reindeer!
    if (this.variant === 'bomber') {
      const strapRear = this._mesh(new THREE.BoxGeometry(0.49, 0.45, 0.075), matHarnessDark);
      strapRear.position.set(0, 0.05, -0.24);
      const strapFront = this._mesh(new THREE.BoxGeometry(0.49, 0.45, 0.075), matHarnessDark);
      strapFront.position.set(0, 0.05, -0.06);
      this.rearGroup.add(strapRear, strapFront);

      this.giftBombGroup = new THREE.Group();
      this.giftBombGroup.position.set(0, 0.44, -0.15);

      this.giftBoxMat = new THREE.MeshStandardMaterial({
        color: 0xe61c2e,
        emissive: 0x801018,
        emissiveIntensity: 0.65,
        roughness: 0.34
      });
      const box = this._mesh(new THREE.BoxGeometry(0.44, 0.40, 0.44), this.giftBoxMat);
      this.giftBombGroup.add(box);

      const lid = this._mesh(new THREE.BoxGeometry(0.47, 0.075, 0.47), this.giftBoxMat);
      lid.position.y = 0.18;
      this.giftBombGroup.add(lid);

      const ribbonMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
      const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.43, 0.085), ribbonMat);
      const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.43, 0.48), ribbonMat);
      const bowCore = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), ribbonMat);
      bowCore.position.y = 0.25;
      this.giftBombGroup.add(rib1, rib2, bowCore);

      for (let b = 0; b < 4; b++) {
        const ang = (b * Math.PI) / 2 + Math.PI / 4;
        const loop = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.085, 0.065), ribbonMat);
        loop.position.set(Math.cos(ang) * 0.09, 0.275, Math.sin(ang) * 0.09);
        loop.rotation.y = -ang;
        loop.rotation.z = 0.35;
        this.giftBombGroup.add(loop);
      }

      this.rearGroup.add(this.giftBombGroup);
    }

    // SECTION 2 (Bite 2): Front Torso / Chest + Layered Fur Ruff + Front Legs
    this.frontGroup = new THREE.Group();
    this.bodyPivot.add(this.frontGroup);

    const frontBody = this._mesh(new THREE.BoxGeometry(0.48, 0.45, 0.58), this.matCoat);
    frontBody.position.set(0, 0.05, 0.28);
    this.frontGroup.add(frontBody);

    // Subtle proud shoulder withers ridge
    const withers = this._mesh(new THREE.BoxGeometry(0.40, 0.10, 0.42), this.matCoat);
    withers.position.set(0, 0.28, 0.28);
    this.frontGroup.add(withers);

    const frontBelly = this._mesh(new THREE.BoxGeometry(0.38, 0.12, 0.48), this.matBelly);
    frontBelly.position.set(0, -0.145, 0.26);
    this.frontGroup.add(frontBelly);

    // Richer layered low-poly winter chest fur ruff (central puff + upper bib + side mane tufts!)
    const chestRuffCore = this._mesh(new THREE.BoxGeometry(0.41, 0.35, 0.22), this.matBelly);
    chestRuffCore.position.set(0, 0.03, 0.55);
    this.frontGroup.add(chestRuffCore);

    const chestRuffUpper = this._mesh(new THREE.BoxGeometry(0.33, 0.18, 0.17), this.matBelly);
    chestRuffUpper.position.set(0, 0.19, 0.56);
    chestRuffUpper.rotation.x = -0.32;
    this.frontGroup.add(chestRuffUpper);

    const chestRuffLower = this._mesh(new THREE.BoxGeometry(0.28, 0.15, 0.16), this.matBelly);
    chestRuffLower.position.set(0, -0.11, 0.54);
    chestRuffLower.rotation.x = 0.38;
    this.frontGroup.add(chestRuffLower);

    const maneSideL = this._mesh(new THREE.BoxGeometry(0.12, 0.27, 0.22), this.matBelly);
    maneSideL.position.set(0.22, 0.07, 0.48);
    maneSideL.rotation.y = 0.24;
    const maneSideR = this._mesh(new THREE.BoxGeometry(0.12, 0.27, 0.22), this.matBelly);
    maneSideR.position.set(-0.22, 0.07, 0.48);
    maneSideR.rotation.y = -0.24;
    this.frontGroup.add(maneSideL, maneSideR);

    // Variant collar flair nestled neatly at the chest-to-neck junction
    if (this.variant === 'normal') {
      const collar = this._mesh(new THREE.BoxGeometry(0.34, 0.075, 0.30), matCollarRed);
      collar.position.set(0, 0.24, 0.48);
      collar.rotation.x = 0.26;
      const bell = this._mesh(new THREE.OctahedronGeometry(0.055, 0), matBellGold);
      bell.position.set(0, 0.18, 0.64);
      this.frontGroup.add(collar, bell);
    } else if (this.variant === 'attack') {
      const collar = this._mesh(new THREE.BoxGeometry(0.34, 0.08, 0.30), matAttackSpike);
      collar.position.set(0, 0.24, 0.48);
      collar.rotation.x = 0.26;
      this.frontGroup.add(collar);
      for (const sx of [-0.11, 0, 0.11]) {
        const stud = this._mesh(new THREE.ConeGeometry(0.028, 0.085, 4), matAttackSpike);
        stud.rotation.x = Math.PI / 2 + 0.15;
        stud.position.set(sx, 0.21, 0.64);
        this.frontGroup.add(stud);
      }
    } else if (this.variant === 'snow') {
      for (const [cx, cy, cz, rx, rz] of [
        [0, 0.24, 0.61, 0.55, 0],
        [0.18, 0.24, 0.52, 0.25, -0.55],
        [-0.18, 0.24, 0.52, 0.25, 0.55]
      ]) {
        const shard = this._mesh(new THREE.ConeGeometry(0.042, 0.16, 4), matIceTrim);
        shard.position.set(cx, cy, cz);
        shard.rotation.set(rx, 0, rz);
        this.frontGroup.add(shard);
      }
    }

    this.frontCutCap = this._mesh(new THREE.BoxGeometry(0.42, 0.38, 0.04), matCut, false);
    this.frontCutCap.position.set(0, 0.04, -0.01);
    this.frontCutCap.visible = false;
    this.frontGroup.add(this.frontCutCap);

    this.frontNeckCutCap = this._mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.05, 10), matCut, false);
    this.frontNeckCutCap.position.set(0, 0.24, 0.48);
    this.frontNeckCutCap.visible = false;
    this.frontGroup.add(this.frontNeckCutCap);

    this.frontLegL = this._buildLeg(0.17, 0.40, this.matCoat, this.matBelly, matHoof, false);
    this.frontLegR = this._buildLeg(-0.17, 0.40, this.matCoat, this.matBelly, matHoof, false);
    this.frontGroup.add(this.frontLegL, this.frontLegR);

    // SECTION 3 (Bite 3): Sculpted Low-Poly Neck + Head + Snout + Layered Ears + Rich Antlers
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.20, 0.48);
    this.bodyPivot.add(this.headGroup);

    const neck = this._mesh(new THREE.BoxGeometry(0.24, 0.44, 0.24), this.matCoat);
    neck.position.set(0, 0.16, 0.06);
    neck.rotation.x = 0.36;
    this.headGroup.add(neck);

    // Subtle geometric fur mane ridge along back & throat of neck
    const neckMane = this._mesh(new THREE.BoxGeometry(0.11, 0.32, 0.08), this.matBelly);
    neckMane.position.set(0, 0.19, -0.05);
    neckMane.rotation.x = 0.36;
    const neckThroat = this._mesh(new THREE.BoxGeometry(0.16, 0.30, 0.08), this.matBelly);
    neckThroat.position.set(0, 0.13, 0.165);
    neckThroat.rotation.x = 0.36;
    this.headGroup.add(neckMane, neckThroat);

    this.headCutCap = this._mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.04, 10), matCut, false);
    this.headCutCap.position.set(0, -0.04, 0.01);
    this.headCutCap.visible = false;
    this.headGroup.add(this.headCutCap);

    // Refined low-poly skull + sloped forehead crown + tapered bridge & jaw
    const skull = this._mesh(new THREE.BoxGeometry(0.25, 0.23, 0.32), this.matCoat);
    skull.position.set(0, 0.40, 0.17);
    this.headGroup.add(skull);

    const forehead = this._mesh(new THREE.BoxGeometry(0.21, 0.095, 0.22), this.matCoat);
    forehead.position.set(0, 0.515, 0.15);
    forehead.rotation.x = 0.16;
    this.headGroup.add(forehead);

    const snoutUpper = this._mesh(new THREE.BoxGeometry(0.165, 0.12, 0.24), this.matCoat);
    snoutUpper.position.set(0, 0.378, 0.39);
    snoutUpper.rotation.x = 0.08;
    this.headGroup.add(snoutUpper);

    // Lighter sculpted lower muzzle / chin block for cleaner face read
    const snoutLower = this._mesh(new THREE.BoxGeometry(0.135, 0.068, 0.20), this.matBelly);
    snoutLower.position.set(0, 0.308, 0.375);
    this.headGroup.add(snoutLower);

    const noseMat =
      this.variant === 'bomber'
        ? new THREE.MeshBasicMaterial({ color: 0xff3b4e })
        : this.variant === 'attack'
          ? new THREE.MeshBasicMaterial({ color: 0xd91426 })
          : this.variant === 'snow'
            ? new THREE.MeshBasicMaterial({ color: 0x7eeeff })
            : matNose;
    const nose = this._mesh(new THREE.SphereGeometry(0.062, 10, 8), noseMat);
    nose.scale.set(1.06, 0.92, 1.0);
    nose.position.set(0, 0.382, 0.515);
    this.headGroup.add(nose);

    // Distinct expressive eyes with sockets, specular glint (normal) & fierce angled brows (hostile)!
    this.matEye =
      this.variant === 'attack'
        ? new THREE.MeshBasicMaterial({ color: 0xff2238 })
        : this.variant === 'snow'
          ? new THREE.MeshBasicMaterial({ color: 0x8af4ff })
          : this.variant === 'bomber'
            ? new THREE.MeshBasicMaterial({ color: 0xffce2e })
            : new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 0.22 });

    const eyeGeo = new THREE.SphereGeometry(this.variant === 'normal' ? 0.030 : 0.038, 8, 6);
    const socketGeo = new THREE.BoxGeometry(0.022, 0.062, 0.072);
    const browGeo = new THREE.BoxGeometry(0.036, 0.034, 0.11);
    const glintGeo = new THREE.SphereGeometry(0.010, 6, 6);

    for (const side of [1, -1]) {
      const socket = this._mesh(socketGeo, matEyeSocket, false);
      socket.position.set(side * 0.122, 0.442, 0.268);
      this.headGroup.add(socket);

      const eye = new THREE.Mesh(eyeGeo, this.matEye);
      eye.position.set(side * 0.126, 0.442, 0.275);
      this.headGroup.add(eye);

      if (this.variant === 'normal') {
        const glint = new THREE.Mesh(glintGeo, matEyeGlint);
        glint.position.set(side * 0.145, 0.453, 0.292);
        this.headGroup.add(glint);
      }

      const brow = this._mesh(browGeo, this.matCoat);
      brow.position.set(side * 0.124, 0.484, 0.265);
      brow.rotation.x = this.spec.isHostile ? 0.36 : 0.06;
      brow.rotation.z = side * (this.spec.isHostile ? 0.22 : -0.06);
      this.headGroup.add(brow);
    }

    // Pre-built crystalline ice spikes for Snow Deer RMB -> Spiky Frozen Deer transformation!
    if (this.variant === 'snow') {
      this.iceSpikeGroup = new THREE.Group();
      this.iceSpikeGroup.visible = false;
      const spikeGeo = new THREE.ConeGeometry(0.078, 0.48, 5);
      const spikeMat = this.shared.matFrozenSpike;
      const spikePlacements = [
        [0, 0.34, 0.10, 0.0, 0.0],
        [0, 0.32, -0.32, -0.35, 0.0],
        [0.28, 0.16, 0.24, 0.15, -1.15],
        [-0.28, 0.16, 0.24, 0.15, 1.15],
        [0.29, 0.12, -0.25, -0.12, -1.25],
        [-0.29, 0.12, -0.25, -0.12, 1.25],
        [0.24, 0.32, 0.02, 0.0, -0.68],
        [-0.24, 0.32, 0.02, 0.0, 0.68],
        [0, 0.12, 0.64, 1.25, 0.0],
        [0, 0.14, -0.68, -1.25, 0.0],
        [0.18, -0.12, 0.32, 0.45, -1.45],
        [-0.18, -0.12, 0.32, 0.45, 1.45]
      ];
      for (const [sx, sy, sz, rx, rz] of spikePlacements) {
        const sp = new THREE.Mesh(spikeGeo, spikeMat);
        sp.position.set(sx, sy, sz);
        sp.rotation.set(rx, 0, rz);
        sp.castShadow = true;
        this.iceSpikeGroup.add(sp);
      }
      this.bodyPivot.add(this.iceSpikeGroup);
    }

    // Layered geometric deer ears (outer coat wedge + pointed tip + light inner ear recess!)
    const buildEar = (side) => {
      const ear = new THREE.Group();
      ear.position.set(side * 0.148, 0.50, 0.065);
      ear.rotation.set(-0.22, side * 0.28, -side * 0.68);

      const earOuter = this._mesh(new THREE.BoxGeometry(0.064, 0.165, 0.078), this.matCoat);
      earOuter.position.set(0, 0.065, 0);
      const earTip = this._mesh(new THREE.BoxGeometry(0.042, 0.068, 0.050), this.matCoat);
      earTip.position.set(0, 0.165, 0.004);
      const earInner = this._mesh(new THREE.BoxGeometry(0.036, 0.115, 0.024), this.matBelly);
      earInner.position.set(0, 0.068, 0.034);
      ear.add(earOuter, earTip, earInner);
      return ear;
    };
    this.headGroup.add(buildEar(1), buildEar(-1));

    // Richer sweeping multi-branching low-poly reindeer antlers!
    const antlerScale = this.variant === 'attack' ? 1.12 : this.variant === 'snow' ? 1.05 : 1.04;
    const buildAntler = (side) => {
      const ant = new THREE.Group();
      ant.position.set(side * 0.085, 0.535, 0.125);
      ant.rotation.z = -side * 0.26;
      ant.rotation.x = -0.16;
      ant.scale.setScalar(antlerScale);

      // Pedicle base + main sweeping lower beam
      const pedicle = this._mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.10, 6), this.matAntler);
      pedicle.position.y = 0.04;
      ant.add(pedicle);

      const mainBeam = this._mesh(new THREE.CylinderGeometry(0.019, 0.028, 0.42, 6), this.matAntler);
      mainBeam.position.set(side * 0.02, 0.23, -0.02);
      mainBeam.rotation.z = -side * 0.12;
      mainBeam.rotation.x = -0.14;
      ant.add(mainBeam);

      // Signature caribou/reindeer forward-sweeping brow tine over the forehead!
      const browTine = this._mesh(new THREE.CylinderGeometry(0.008, 0.017, 0.26, 5), this.matAntler);
      browTine.position.set(side * -0.01, 0.19, 0.125);
      browTine.rotation.x = 1.08;
      browTine.rotation.z = side * 0.16;
      ant.add(browTine);

      // Sweeping upper beam curving up & forward
      const upperBeam = this._mesh(new THREE.CylinderGeometry(0.013, 0.020, 0.34, 6), this.matAntler);
      upperBeam.position.set(side * 0.11, 0.51, 0.02);
      upperBeam.rotation.z = -side * 0.42;
      upperBeam.rotation.x = 0.24;
      ant.add(upperBeam);

      // Mid forward fork tine
      const tineMidFwd = this._mesh(new THREE.CylinderGeometry(0.007, 0.015, 0.24, 5), this.matAntler);
      tineMidFwd.position.set(side * 0.06, 0.38, 0.11);
      tineMidFwd.rotation.x = 0.78;
      tineMidFwd.rotation.z = -side * 0.22;
      ant.add(tineMidFwd);

      // Outer lateral branch tine
      const tineOuter = this._mesh(new THREE.CylinderGeometry(0.006, 0.014, 0.24, 5), this.matAntler);
      tineOuter.position.set(side * 0.15, 0.41, -0.03);
      tineOuter.rotation.z = -side * 0.92;
      tineOuter.rotation.x = -0.10;
      ant.add(tineOuter);

      // Tall crowning forked tips at top of rack!
      const crownTipFwd = this._mesh(new THREE.ConeGeometry(0.013, 0.22, 5), this.matAntler);
      crownTipFwd.position.set(side * 0.165, 0.70, 0.11);
      crownTipFwd.rotation.x = 0.38;
      crownTipFwd.rotation.z = -side * 0.24;
      ant.add(crownTipFwd);

      const crownTipBack = this._mesh(new THREE.ConeGeometry(0.012, 0.19, 5), this.matAntler);
      crownTipBack.position.set(side * 0.195, 0.67, -0.025);
      crownTipBack.rotation.x = -0.34;
      crownTipBack.rotation.z = -side * 0.55;
      ant.add(crownTipBack);

      return ant;
    };

    this.headGroup.add(buildAntler(1), buildAntler(-1));

    // Sekiro crimson warning glint above antlers during charge telegraph!
    const warnGeo = new THREE.RingGeometry(0.15, 0.29, 4);
    this.warnMat = new THREE.MeshBasicMaterial({
      color: 0xff2838,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.warnGlint = new THREE.Mesh(warnGeo, this.warnMat);
    this.warnGlint.position.set(0, 1.32, 0.25);
    this.warnGlint.visible = false;
    this.headGroup.add(this.warnGlint);
  }

  _buildShadowAndAura() {
    const sGeo = new THREE.PlaneGeometry(1.5, 2.0);
    sGeo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shared.shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.shadow = new THREE.Mesh(sGeo, this.shadowMat);
    this.shadow.renderOrder = 1;
    this.scene.add(this.shadow);

    const auraGeo = new THREE.TorusGeometry(0.78, 0.022, 8, 36);
    auraGeo.rotateX(Math.PI / 2);
    this.auraMat = new THREE.MeshBasicMaterial({
      color: 0xf4c430,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    this.auraRing = new THREE.Mesh(auraGeo, this.auraMat);
    this.auraRing.visible = false;
    this.auraRing.position.set(0, 0.95, 0);
    this.root.add(this.auraRing);
  }

  getCenterWorldPos(target = new THREE.Vector3()) {
    this.root.updateMatrixWorld();
    const localCenter =
      this.bitesRemaining === 1
        ? new THREE.Vector3(0, 1.32, 0.2)
        : this.bitesRemaining === 2
          ? new THREE.Vector3(0, 1.0, 0.28)
          : new THREE.Vector3(0, 0.98, 0.0);
    return target.copy(localCenter).applyMatrix4(this.root.matrixWorld);
  }

  setAuraState(mode, chargeRatio = 0, elapsedTime = 0) {
    if (mode === 'none') {
      this.auraRing.visible = false;
      return;
    }
    this.auraRing.visible = true;
    const scale = this.bitesRemaining === 1 ? 0.58 : this.bitesRemaining === 2 ? 0.82 : 1.0;

    if (mode === 'targeted') {
      this.auraMat.color.setHex(0xffd166);
      this.auraMat.opacity = 0.45 + Math.sin(elapsedTime * 6.0) * 0.14;
      this.auraRing.scale.setScalar(scale * 1.06);
      this.auraRing.rotation.z = elapsedTime * 1.0;
    } else if (mode === 'levitated') {
      this.auraMat.color.setRGB(
        THREE.MathUtils.lerp(0.98, 1.0, chargeRatio),
        THREE.MathUtils.lerp(0.78, 0.18, chargeRatio),
        THREE.MathUtils.lerp(0.24, 0.22, chargeRatio)
      );
      this.auraMat.opacity = 0.62 + chargeRatio * 0.35;
      this.auraRing.scale.setScalar(scale * (1.0 + chargeRatio * 0.24 + Math.sin(elapsedTime * 10) * 0.03));
      this.auraRing.rotation.z = elapsedTime * (2.6 + chargeRatio * 7.0);
    }
  }

  eatNextPiece() {
    if (!this.spec.isEdible || this.bitesRemaining <= 0) return null;
    const biteWorldPos = this.getCenterWorldPos(new THREE.Vector3());

    if (this.bitesRemaining === 3) {
      this.rearGroup.visible = false;
      this.frontCutCap.visible = true;
      this.bitesRemaining = 2;
      this.hp = Math.min(this.hp, 66);
      this.hitFlashTimer = 0.16;
      return {
        biteIndex: 1,
        remaining: 2,
        healAmount: 30,
        label: 'ARKA GÖVDE VE BACAKLAR',
        worldPos: biteWorldPos,
        deer: this
      };
    }

    if (this.bitesRemaining === 2) {
      this.frontGroup.visible = false;
      this.headCutCap.visible = true;
      this.headGroup.position.set(0, 0.05, -0.05);
      this.bitesRemaining = 1;
      this.hp = Math.min(this.hp, 33);
      this.hitFlashTimer = 0.16;
      return {
        biteIndex: 2,
        remaining: 1,
        healAmount: 30,
        label: 'ÖN GÖVDE VE BACAKLAR',
        worldPos: biteWorldPos,
        deer: this
      };
    }

    this.headGroup.visible = false;
    this.auraRing.visible = false;
    this.shadow.visible = false;
    this.warnGlint.visible = false;
    this.bitesRemaining = 0;
    this.hp = 0;
    this.state = 'consumed';
    return {
      biteIndex: 3,
      remaining: 0,
      healAmount: 30,
      label: 'KAFA YENDİ',
      worldPos: biteWorldPos,
      deer: this
    };
  }

  applyDamage(amount, impulseVec = null) {
    if (this.state === 'consumed' || this.isRemoved) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.18;
    this.provoked = true;
    this.chargeCooldown = Math.min(this.chargeCooldown, 0.7);
    this.warnGlint.visible = false;

    if (impulseVec && this.state !== 'levitated') {
      this.velocity.add(impulseVec);
      if (impulseVec.y > 1.5 && (this.state === 'roaming' || this.state === 'telegraph' || this.state === 'staggered')) {
        this.state = 'thrown';
        this.throwBounceCount = 0;
        this.angularVel.set(
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 6
        );
      }
    }

    const killed = this.hp <= 0 && this.state !== 'dead';
    if (killed && this.state !== 'levitated' && this.state !== 'thrown') {
      this.state = 'dead';
      this.deadTimer = 0;
    }
    return killed;
  }

  // Attack Deer Right-Click Split: detaches the live 3D reindeer into 3 independent bloody body parts!
  detachIntoThreeParts() {
    if (!this.spec.canSplit) return null;

    this.rearCutCap.visible = true;
    this.frontCutCap.visible = true;
    this.frontNeckCutCap.visible = true;
    this.headCutCap.visible = true;
    this.warnGlint.visible = false;
    this.auraRing.visible = false;
    this.shadow.visible = false;

    // Reset legs neatly so each severed chunk silhouettes cleanly while hovering & flying
    this.frontLegL.rotation.set(0.25, 0, 0);
    this.frontLegR.rotation.set(-0.15, 0, 0);
    this.backLegL.rotation.set(-0.2, 0, 0);
    this.backLegR.rotation.set(0.18, 0, 0);

    const basePos = this.getCenterWorldPos(new THREE.Vector3());
    const scale = this.spec.scale;
    this.materialsTransferred = true;
    const sharedMatsToCleanup = [this.matCoat, this.matBelly, this.matAntler, this.matEye].filter(Boolean);

    const wrapPart = (group, label, offsetVec, idx) => {
      this.bodyPivot.remove(group);
      const wrapper = new THREE.Group();
      wrapper.name = `SplitPart-${label}-${this.id}`;
      group.position.copy(offsetVec);
      group.rotation.set(0, 0, 0);
      wrapper.add(group);
      wrapper.scale.setScalar(scale);
      wrapper.position.copy(basePos);
      this.scene.add(wrapper);
      return {
        label,
        index: idx,
        mesh: wrapper,
        pos: basePos.clone(),
        vel: new THREE.Vector3(),
        angularVel: new THREE.Vector3(),
        active: true,
        ownedMaterials: idx === 0 ? sharedMatsToCleanup : []
      };
    };

    const partHead = wrapPart(this.headGroup, 'KAFA', new THREE.Vector3(0, -0.34, -0.18), 0);
    const partFront = wrapPart(this.frontGroup, 'ÖN', new THREE.Vector3(0, 0.14, -0.28), 1);
    const partRear = wrapPart(this.rearGroup, 'ARKA', new THREE.Vector3(0, 0.14, 0.30), 2);

    this.bitesRemaining = 0;
    this.hp = 0;
    this.state = 'consumed';

    return [partHead, partFront, partRear];
  }

  // Snow Deer Right-Click: freezes into a gleaming crystalline Spiky Frozen Deer!
  freezeIntoSpikyIce() {
    if (!this.spec.canFreeze || this.isFrozenSpiky) return false;
    this.isFrozenSpiky = true;
    this.matCoat.color.setHex(0x88ebff);
    this.matCoat.emissive.setHex(0x1f82b8);
    this.matCoat.emissiveIntensity = 0.72;
    this.matCoat.roughness = 0.14;
    this.matCoat.metalness = 0.25;
    this.matBelly.color.setHex(0xd8f8ff);
    this.matBelly.emissive.setHex(0x3ba8db);
    this.matBelly.emissiveIntensity = 0.55;
    this.matAntler.color.setHex(0xe8fbff);
    this.matAntler.emissive.setHex(0x4fd4ff);
    this.matAntler.emissiveIntensity = 0.95;
    if (this.iceSpikeGroup) {
      this.iceSpikeGroup.visible = true;
    }
    return true;
  }

  // Explosive Deer Right-Click: arms the 3.0s cookable bomb fuse!
  armBombFuse(duration = BOMB_FUSE_DURATION) {
    if (!this.spec.canArmBomb || this.isBombArmed || this.hasExploded) return false;
    this.isBombArmed = true;
    this.bombFuseMax = duration;
    this.bombFuseRemaining = duration;
    this.bombBeepCursor = 0; // tracks thresholds [2.0, 1.0, 0.6, 0.3]
    return true;
  }

  enterSekiroStagger(awayDir) {
    this.state = 'staggered';
    this.staggerTimer = 1.45;
    this.chargeCooldown = 2.4;
    this.warnGlint.visible = false;
    this.hitFlashTimer = 0.25;
    this.velocity.set(awayDir.x * 8.5, 0, awayDir.z * 8.5);
  }

  enterFleeState() {
    this.state = 'fleeing';
    this.fleeTimer = 1.75 + Math.random() * 0.65;
    this.fleeAngleBias = (Math.random() < 0.5 ? -1 : 1) * (0.18 + Math.random() * 0.42);
    this.chargeCooldown = 1.4 + Math.random() * 1.1;
    this.warnGlint.visible = false;
    this.headGroup.rotation.x = 0;
  }

  placeAt(x, z, yaw, terrain) {
    const y = terrain.getHeightAt(x, z);
    this.position.set(x, y, z);
    this.yaw = yaw;
    this.root.position.copy(this.position);
    this.root.rotation.set(0, this.yaw, 0);
  }

  dispose() {
    if (this.isRemoved) return;
    this.isRemoved = true;
    this.scene.remove(this.root);
    this.scene.remove(this.shadow);
    this.shadowMat.dispose();
    this.auraMat.dispose();
    this.warnMat.dispose();
    if (!this.materialsTransferred) {
      this.matCoat.dispose();
      this.matBelly.dispose();
      this.matAntler.dispose();
      this.matEye?.dispose();
    }
    this.giftBoxMat?.dispose();
  }
}

export class ReindeerEnemySystem {
  constructor(scene, arena, particles, options = {}) {
    this.scene = scene;
    this.terrain = arena;
    this.particles = particles;
    this.onDamageEvent = options.onDamageEvent ?? null;
    this.onImpactAudio = options.onImpactAudio ?? null;
    this.onTelegraphAudio = options.onTelegraphAudio ?? null;
    this.onSekiroParry = options.onSekiroParry ?? null;
    this.onShieldDeflect = options.onShieldDeflect ?? null;
    this.onPlayerAttacked = options.onPlayerAttacked ?? null;
    this.onReindeerKilled = options.onReindeerKilled ?? null;
    this.onDeerCliffFall = options.onDeerCliffFall ?? null;
    this.onBomberDetonate = options.onBomberDetonate ?? null;
    this.onBombTick = options.onBombTick ?? null;
    this.onIceShatter = options.onIceShatter ?? null;
    this.onIceSpikeHit = options.onIceSpikeHit ?? null;
    this.onSnowTrailSlow = options.onSnowTrailSlow ?? null;
    this.onSnowTrailDamage = options.onSnowTrailDamage ?? null;

    this.maxActiveAttackers = 2;
    this.reindeer = [];
    this.snowTrails = [];
    this.iceSpikes = [];
    this.snowTrailDamageTimer = 0;
    this._upVec = new THREE.Vector3(0, 1, 0);
    this._tmpNormal = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpDiff = new THREE.Vector3();
    this._tmpForward = new THREE.Vector3();
    this._tmpCenter = new THREE.Vector3();
    this._camDir = new THREE.Vector3();

    this.shared = {
      matHoof: new THREE.MeshStandardMaterial({
        color: 0x171412,
        roughness: 0.78,
        metalness: 0.1
      }),
      matNose: new THREE.MeshStandardMaterial({
        color: 0x8f1e26,
        emissive: 0x3a070b,
        emissiveIntensity: 0.35,
        roughness: 0.42,
        metalness: 0.1
      }),
      matCut: new THREE.MeshStandardMaterial({
        color: 0x7c1d24,
        roughness: 0.68,
        metalness: 0.05
      }),
      matCollarRed: new THREE.MeshStandardMaterial({
        color: 0xc81a28,
        emissive: 0x260408,
        emissiveIntensity: 0.3,
        roughness: 0.56,
        metalness: 0.08
      }),
      matBellGold: new THREE.MeshStandardMaterial({
        color: 0xf6c844,
        emissive: 0x452d04,
        emissiveIntensity: 0.4,
        roughness: 0.26,
        metalness: 0.86
      }),
      matHarnessDark: new THREE.MeshStandardMaterial({
        color: 0x1a1514,
        roughness: 0.62,
        metalness: 0.16
      }),
      matEyeSocket: new THREE.MeshStandardMaterial({
        color: 0x120f0e,
        roughness: 0.85,
        metalness: 0.05
      }),
      matEyeGlint: new THREE.MeshBasicMaterial({
        color: 0xffffff
      }),
      matAttackSpike: new THREE.MeshStandardMaterial({
        color: 0x36141a,
        emissive: 0x3b070e,
        emissiveIntensity: 0.45,
        roughness: 0.4,
        metalness: 0.55
      }),
      matIceTrim: new THREE.MeshPhysicalMaterial({
        color: 0xbaf6ff,
        emissive: 0x2ec8f2,
        emissiveIntensity: 0.8,
        roughness: 0.12,
        metalness: 0.1,
        clearcoat: 0.8
      }),
      matFrozenSpike: new THREE.MeshPhysicalMaterial({
        color: 0xaaf7ff,
        emissive: 0x3ce0ff,
        emissiveIntensity: 1.55,
        roughness: 0.06,
        metalness: 0.14,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.95
      }),
      matSpikeCore: new THREE.MeshBasicMaterial({
        color: 0xffffff
      }),
      matSpikeHalo: new THREE.MeshBasicMaterial({
        color: 0x66f0ff,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      matSpikeTrail: new THREE.MeshBasicMaterial({
        map: createIceTrailTexture(),
        color: 0xbef9ff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      }),
      spikeProjectileGeo: new THREE.ConeGeometry(0.155, 1.38, 6).rotateX(Math.PI / 2),
      spikeTailGeo: new THREE.ConeGeometry(0.155, 0.44, 6).rotateX(-Math.PI / 2),
      spikeCoreGeo: new THREE.ConeGeometry(0.072, 1.24, 5).rotateX(Math.PI / 2),
      spikeHaloGeo: new THREE.ConeGeometry(0.24, 1.56, 6).rotateX(Math.PI / 2),
      spikeTrailPlaneGeo: (() => {
        const g = new THREE.PlaneGeometry(0.46, 1.0);
        // Orient ribbon along -Z so bright head (uv.y = 1) sits at z = 0 and transparent tail (uv.y = 0) fades to z = -1
        g.rotateX(Math.PI / 2);
        g.translate(0, 0, -0.5);
        return g;
      })(),
      snowTrailGeo: new THREE.PlaneGeometry(SNOW_TRAIL_RADIUS * 2.15, SNOW_TRAIL_RADIUS * 2.15).rotateX(-Math.PI / 2),
      snowTrailTexture: createSnowTrailTexture(),
      shadowTexture: createSoftShadowTex()
    };
  }

  _createGlowingIceSpikeGroup() {
    const group = new THREE.Group();

    // Inner spinning crystal spear head (bright cyan crystal + blazing white core + additive halo!)
    const spear = new THREE.Group();
    const frontCone = new THREE.Mesh(this.shared.spikeProjectileGeo, this.shared.matFrozenSpike);
    frontCone.position.z = 0.25;
    frontCone.castShadow = true;
    spear.add(frontCone);

    const rearCone = new THREE.Mesh(this.shared.spikeTailGeo, this.shared.matFrozenSpike);
    rearCone.position.z = -0.66;
    spear.add(rearCone);

    const core = new THREE.Mesh(this.shared.spikeCoreGeo, this.shared.matSpikeCore);
    core.position.z = 0.22;
    spear.add(core);

    const halo = new THREE.Mesh(this.shared.spikeHaloGeo, this.shared.matSpikeHalo);
    halo.position.z = 0.26;
    halo.renderOrder = 4;
    spear.add(halo);
    group.add(spear);

    // Crossed 3D luminous ribbon trail extending backward along -Z (visible from EVERY viewing angle!)
    const trail = new THREE.Group();
    const hRibbon = new THREE.Mesh(this.shared.spikeTrailPlaneGeo, this.shared.matSpikeTrail);
    hRibbon.renderOrder = 5;
    const vRibbon = new THREE.Mesh(this.shared.spikeTrailPlaneGeo, this.shared.matSpikeTrail);
    vRibbon.rotation.z = Math.PI / 2;
    vRibbon.renderOrder = 5;
    trail.add(hRibbon, vRibbon);
    trail.position.z = -0.35;
    trail.scale.set(1.0, 1.0, 0.45);
    group.add(trail);

    return { group, spear, trail };
  }

  getActiveBombCountdown() {
    let best = null;
    for (const d of this.reindeer) {
      if (!d.isBombArmed || d.hasExploded || d.isRemoved) continue;
      if (!best || d.bombFuseRemaining < best.remaining) {
        best = {
          remaining: Math.max(0, d.bombFuseRemaining),
          max: d.bombFuseMax || BOMB_FUSE_DURATION,
          isHeld: d.state === 'levitated',
          deer: d
        };
      }
    }
    return best;
  }

  getAliveCount() {
    let n = 0;
    for (const d of this.reindeer) {
      if (d.state !== 'dead' && d.state !== 'consumed' && !d.isRemoved) n += 1;
    }
    return n;
  }

  getHostileAliveCount() {
    let n = 0;
    for (const d of this.reindeer) {
      if (d.spec.isHostile && d.state !== 'dead' && d.state !== 'consumed' && !d.isRemoved) n += 1;
    }
    return n;
  }

  getNormalAliveCount() {
    let n = 0;
    for (const d of this.reindeer) {
      if (!d.spec.isHostile && d.state !== 'dead' && d.state !== 'consumed' && !d.isRemoved) n += 1;
    }
    return n;
  }

  splitDeerIntoFloatingParts(deer) {
    if (!deer || !deer.spec.canSplit) return null;
    const center = deer.getCenterWorldPos(new THREE.Vector3());
    const parts = deer.detachIntoThreeParts();
    if (!parts) return null;
    this.notifyKill(deer, 'split');
    this.particles.spawnBloodBurst(center, {
      count: 34,
      speed: 8.4,
      upward: 4.2,
      life: 0.72,
      scale: 1.25
    });
    return parts;
  }

  clearAll() {
    for (const d of this.reindeer) d.dispose();
    this.reindeer.length = 0;
    for (const t of this.snowTrails) {
      this.scene.remove(t.mesh);
      t.mat.dispose();
    }
    this.snowTrails.length = 0;
    for (const sp of this.iceSpikes) {
      this.scene.remove(sp.mesh);
    }
    this.iceSpikes.length = 0;
    this.snowTrailDamageTimer = 0;
  }

  spawnAtPosition(x, z, yaw = 0, { variant = 'normal', statMult = 1.0 } = {}) {
    const deer = new Reindeer(this.scene, this.shared, variant, statMult);
    deer.placeAt(x, z, yaw, this.terrain);
    this.reindeer.push(deer);
    this.particles.spawnBurst(new THREE.Vector3(x, deer.position.y + 0.8, z), {
      count: 14,
      palette:
        variant === 'bomber'
          ? ['red', 'gold', 'white']
          : variant === 'attack'
            ? ['blood', 'red', 'white']
            : variant === 'snow'
              ? ['ice', 'cyan', 'white']
              : ['white', 'ice'],
      speed: 5.5,
      upward: 3.2,
      life: 0.55,
      scale: 1.05
    });
    return deer;
  }

  spawnAtGate(gate, { variant = 'normal', statMult = 1.0 } = {}) {
    const jitter = (Math.random() - 0.5) * 3.4;
    const perpX = -gate.inwardDir.z;
    const perpZ = gate.inwardDir.x;
    const x = gate.position.x + perpX * jitter;
    const z = gate.position.z + perpZ * jitter;
    const yaw = Math.atan2(gate.inwardDir.x, gate.inwardDir.z);
    return this.spawnAtPosition(x, z, yaw, { variant, statMult });
  }

  spawnInFrontOf(playerPos, camera, dist = 8.5, variant = 'normal') {
    camera.getWorldDirection(this._camDir);
    this._camDir.y = 0;
    if (this._camDir.lengthSq() < 0.0001) this._camDir.set(0, 0, -1);
    else this._camDir.normalize();

    const pos = new THREE.Vector3(
      playerPos.x + this._camDir.x * dist,
      0,
      playerPos.z + this._camDir.z * dist
    );
    this.terrain.resolveEntityCollision?.(pos, 0.9, null, false);
    const yaw = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
    return this.spawnAtPosition(pos.x, pos.z, yaw, { variant });
  }

  notifyKill(deer, killerKind = 'combat') {
    if (!deer || deer.killReported) return;
    deer.killReported = true;
    this.onReindeerKilled?.(deer, killerKind);

    // If an ARMED Explosive Deer dies before fuse finishes, detonate immediately!
    if (deer.variant === 'bomber' && deer.isBombArmed && !deer.hasExploded) {
      this.detonateBomber(deer, { enemyDamage: 100, santaDamage: 60, radius: 7.0, isArmedFuse: true });
    }
  }

  // Spiky Frozen Snow Deer impact shatter -> 8 horizontal ice spikes radiating parallel to the ground plane!
  shatterFrozenSnowDeer(deer, impactPos, directHitEntity = null) {
    if (!deer || deer.hasShattered) return;
    deer.hasShattered = true;

    const pos = impactPos ? impactPos.clone() : deer.getCenterWorldPos(new THREE.Vector3());
    const groundY = this.terrain.getHeightAt(pos.x, pos.z);
    // Keep all 8 spikes flying cleanly parallel to the arena horizontal plane at combat chest height!
    const planeY = THREE.MathUtils.clamp(pos.y, groundY + 0.88, groundY + 2.15);

    this.particles.spawnBurst(pos, {
      count: 34,
      palette: ['ice', 'cyan', 'white'],
      speed: 10.5,
      upward: 4.6,
      life: 0.72,
      scale: 1.25
    });
    this.particles.spawnBlastWave(pos, 3.8, 0x6ce8ff);
    this.onIceShatter?.(pos);

    deer.hp = 0;
    deer.state = 'dead';
    deer.deadTimer = 3.85;
    deer.root.visible = false;
    deer.shadow.visible = false;
    this.notifyKill(deer, 'ice_shatter');

    for (let k = 0; k < ICE_SPIKE_COUNT; k++) {
      const angle = k * ((Math.PI * 2) / ICE_SPIKE_COUNT);
      const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)); // Strictly parallel to XZ plane!
      const startPos = new THREE.Vector3(pos.x + dir.x * 0.45, planeY, pos.z + dir.z * 0.45);

      const { group: mesh, spear, trail } = this._createGlowingIceSpikeGroup();
      mesh.position.copy(startPos);
      mesh.lookAt(startPos.clone().add(dir));
      this.scene.add(mesh);

      this.iceSpikes.push({
        mesh,
        spear,
        trail,
        pos: startPos,
        dir,
        distanceTraveled: 0,
        damage: ICE_SPIKE_DAMAGE,
        sourceDeer: deer,
        ignoreDirectEntity: directHitEntity,
        ignoreTimer: 0.06,
        sparkTimer: 0
      });
    }
  }

  _spawnSnowTrailPatch(x, z) {
    const groundY = this.terrain.getHeightAt(x, z);
    const mat = new THREE.MeshBasicMaterial({
      map: this.shared.snowTrailTexture,
      color: 0x9cf0ff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });
    const mesh = new THREE.Mesh(this.shared.snowTrailGeo, mat);
    mesh.position.set(x, groundY + 0.045, z);
    this.terrain.getNormalAt(x, z, this._tmpNormal);
    this._tmpQuat.setFromUnitVectors(this._upVec, this._tmpNormal);
    mesh.quaternion.copy(this._tmpQuat);
    mesh.rotateY(Math.random() * Math.PI * 2);
    mesh.scale.setScalar(0.35);
    mesh.renderOrder = 2;
    this.scene.add(mesh);

    this.snowTrails.push({
      mesh,
      mat,
      x,
      z,
      y: groundY,
      radius: SNOW_TRAIL_RADIUS,
      age: 0,
      maxLife: SNOW_TRAIL_LIFETIME,
      mistTimer: Math.random() * 0.35
    });
  }

  _updateSnowTrails(playerState, dt) {
    const playerPos = playerState.position;
    const playerGroundY = this.terrain.getHeightAt(playerPos.x, playerPos.z);
    const canTouchFloor = !playerState.isDead && playerPos.y <= playerGroundY + 0.95;
    let santaTouchingTrail = false;

    for (let i = this.snowTrails.length - 1; i >= 0; i--) {
      const tr = this.snowTrails[i];
      tr.age += dt;
      if (tr.age >= tr.maxLife) {
        this.scene.remove(tr.mesh);
        tr.mat.dispose();
        this.snowTrails.splice(i, 1);
        continue;
      }

      // Smooth grow-in + frosty vapor + final 0.7s fadeout
      const grow = Math.min(1.0, tr.age / 0.18);
      const remain = tr.maxLife - tr.age;
      const fade = remain < 0.7 ? remain / 0.7 : 1.0;
      tr.mesh.scale.setScalar(0.45 + grow * 0.55);
      tr.mat.opacity = 0.78 * fade;

      tr.mistTimer -= dt;
      if (tr.mistTimer <= 0 && remain > 0.4) {
        tr.mistTimer = 0.42 + Math.random() * 0.35;
        this.particles.spawnBurst(
          new THREE.Vector3(
            tr.x + (Math.random() - 0.5) * 1.1,
            tr.y + 0.14,
            tr.z + (Math.random() - 0.5) * 1.1
          ),
          {
            count: 1,
            palette: ['ice', 'cyan', 'white'],
            speed: 0.7,
            upward: 1.5,
            life: 0.45,
            scale: 0.65
          }
        );
      }

      if (canTouchFloor && !santaTouchingTrail) {
        const dx = playerPos.x - tr.x;
        const dz = playerPos.z - tr.z;
        const hitR = tr.radius + 0.35;
        if (dx * dx + dz * dz <= hitR * hitR) {
          santaTouchingTrail = true;
        }
      }
    }

    if (santaTouchingTrail) {
      this.onSnowTrailSlow?.(0.35);
      this.snowTrailDamageTimer -= dt;
      if (this.snowTrailDamageTimer <= 0) {
        this.snowTrailDamageTimer = SNOW_TRAIL_DOT_INTERVAL;
        if (!playerState.isShieldActive) {
          const hitPos = playerPos.clone().add(new THREE.Vector3(0, 1.05, 0));
          this.onSnowTrailDamage?.(SNOW_TRAIL_DOT_DAMAGE, hitPos);
        }
      }
    } else {
      // Ready to tick briskly upon re-entering a trail without instant spam exploit
      this.snowTrailDamageTimer = Math.min(this.snowTrailDamageTimer, 0.12);
    }
  }

  // Ice spikes from shattered Spiky Frozen Snow Deer: strictly enemy-only (NEVER damages or slows Santa!)
  _updateIceSpikes(dt, monsterSystem) {
    for (let i = this.iceSpikes.length - 1; i >= 0; i--) {
      const sp = this.iceSpikes[i];
      if (sp.ignoreTimer > 0) sp.ignoreTimer = Math.max(0, sp.ignoreTimer - dt);

      const step = ICE_SPIKE_SPEED * dt;
      sp.pos.addScaledVector(sp.dir, step);
      sp.distanceTraveled += step;
      sp.mesh.position.copy(sp.pos);
      if (sp.spear) sp.spear.rotation.z += dt * 15.0;
      if (sp.trail) {
        const trailLen = THREE.MathUtils.clamp(sp.distanceTraveled + 0.4, 0.45, 4.8);
        sp.trail.scale.set(1.0, 1.0, trailLen);
      }

      sp.sparkTimer += dt;
      if (sp.sparkTimer >= 0.024) {
        sp.sparkTimer = 0;
        this.particles.spawnBurst(sp.pos, {
          count: 2,
          palette: ['ice', 'cyan', 'white', 'flashWhite'],
          speed: 2.2,
          upward: 0.9,
          life: 0.34,
          scale: 0.78
        });
      }

      let remove = sp.distanceTraveled >= ICE_SPIKE_RANGE;

      // 1. Hit Reindeer (stops on first enemy hit per spec!)
      if (!remove) {
        for (const deer of this.reindeer) {
          if (
            deer === sp.sourceDeer ||
            (sp.ignoreTimer > 0 && deer === sp.ignoreDirectEntity) ||
            deer.state === 'consumed' ||
            deer.state === 'dead' ||
            deer.isRemoved
          ) {
            continue;
          }
          deer.getCenterWorldPos(this._tmpCenter);
          const dx = sp.pos.x - this._tmpCenter.x;
          const dz = sp.pos.z - this._tmpCenter.z;
          const dy = Math.abs(sp.pos.y - this._tmpCenter.y);
          if (dx * dx + dz * dz < 1.25 * 1.25 && dy < 1.55) {
            const kb = sp.dir.clone().multiplyScalar(7.5);
            kb.y = 2.4;
            const killed = deer.applyDamage(sp.damage, kb);
            if (killed) this.notifyKill(deer, 'ice_spike');

            this.particles.spawnHitImpact(sp.pos, sp.dir, {
              kind: 'ice',
              targetVariant: deer.variant,
              isKill: killed
            });
            this.onIceSpikeHit?.({
              worldPos: sp.pos.clone(),
              amount: sp.damage,
              isBoss: false,
              isKill: killed,
              targetVariant: deer.variant,
              hitDir: sp.dir.clone()
            });
            remove = true;
            break;
          }
        }
      }

      // 2. Hit Krampus Boss (stops on first enemy hit!)
      if (!remove && monsterSystem) {
        for (const boss of monsterSystem.monsters) {
          if (
            (sp.ignoreTimer > 0 && boss === sp.ignoreDirectEntity) ||
            boss.state === 'dead' ||
            boss.isRemoved
          ) {
            continue;
          }
          boss.getCenterWorldPos(this._tmpCenter);
          const dx = sp.pos.x - this._tmpCenter.x;
          const dz = sp.pos.z - this._tmpCenter.z;
          const dy = Math.abs(sp.pos.y - this._tmpCenter.y);
          const hitR = 1.6 * boss.scale + 0.35;
          if (dx * dx + dz * dz < hitR * hitR && dy < 2.6 * boss.scale) {
            const kb = sp.dir.clone().multiplyScalar(2.6);
            const killed = monsterSystem.applyProjectileHit(boss, sp.pos.clone(), sp.damage, kb, {
              kind: 'ice',
              hitDir: sp.dir.clone()
            });
            this.particles.spawnHitImpact(sp.pos, sp.dir, {
              kind: 'ice',
              targetVariant: 'boss',
              isKill: killed
            });
            this.onIceSpikeHit?.({
              worldPos: sp.pos.clone(),
              amount: sp.damage,
              isBoss: true,
              isKill: killed,
              targetVariant: 'boss',
              hitDir: sp.dir.clone()
            });
            remove = true;
            break;
          }
        }
      }

      // 3. Arena wall / pillar impact
      if (!remove) {
        const arenaHit = this.terrain.checkProjectileCollision?.(sp.pos, 0.16);
        if (arenaHit?.hit) {
          this.particles.spawnBurst(sp.pos, {
            count: 8,
            palette: ['ice', 'white'],
            speed: 4.5,
            upward: 2.2,
            life: 0.38,
            scale: 0.72
          });
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(sp.mesh);
        this.iceSpikes.splice(i, 1);
      }
    }
  }

  detonateBomber(deer, opts = {}) {
    if (!deer || deer.hasExploded) return;
    deer.hasExploded = true;
    deer.isBombArmed = false;
    deer.bombFuseRemaining = 0;

    const enemyDamage = opts.enemyDamage ?? 100;
    const santaDamage = opts.santaDamage ?? 60;
    const radius = opts.radius ?? 7.0;
    const blastPos = deer.getCenterWorldPos(new THREE.Vector3());

    this.particles.spawnConfettiBurst(blastPos, {
      count: 64,
      speed: 14.0,
      upward: 7.0,
      life: 1.4,
      scale: 1.45
    });
    this.particles.spawnBurst(blastPos, {
      count: 26,
      palette: ['red', 'gold', 'white', 'amber'],
      speed: 12.0,
      upward: 6.2,
      life: 0.68,
      scale: 1.45
    });
    this.particles.spawnBlastWave(blastPos, radius, 0xff5a18);

    deer.hp = 0;
    deer.state = 'dead';
    deer.deadTimer = 3.85;
    deer.root.visible = false;
    deer.shadow.visible = false;
    this.notifyKill(deer, 'bomber_blast');

    // Damage & knock back all nearby reindeer (excluding self)
    this.applyAreaExplosion(blastPos, radius, enemyDamage, deer);
    this.onBomberDetonate?.(blastPos, radius, enemyDamage, santaDamage, deer);
  }

  applyAreaExplosion(blastPos, radius = 6.2, damage = 115, ignoreDeer = null) {
    let hitCount = 0;
    let killCount = 0;
    for (const deer of this.reindeer) {
      if (deer === ignoreDeer || deer.state === 'consumed' || deer.state === 'dead' || deer.isRemoved) {
        continue;
      }
      const center = deer.getCenterWorldPos(new THREE.Vector3());
      const diff = center.clone().sub(blastPos);
      const dist = diff.length();
      if (dist > radius) continue;

      if (dist < 0.05) diff.set(0, 1, 0);
      else diff.divideScalar(dist);

      const falloff = THREE.MathUtils.clamp(1.0 - (dist / radius) * 0.42, 0.55, 1.0);
      const finalDmg = Math.round(damage * falloff);
      const impulse = new THREE.Vector3(
        diff.x * 16.0 * falloff,
        Math.max(7.5, diff.y * 12.0 + 7.5) * falloff,
        diff.z * 16.0 * falloff
      );

      const killed = deer.applyDamage(finalDmg, impulse);
      if (killed) {
        this.notifyKill(deer, 'explosion');
        killCount += 1;
      }
      hitCount += 1;
      this.onDamageEvent?.({
        worldPos: center,
        amount: finalDmg,
        isFinisher: true,
        isKill: killed
      });
    }
    return { hitCount, killCount };
  }

  checkSwordHits(playerState) {
    if (!playerState.attackIsHitWindow) return;

    const { position, yaw, attackId, attackComboStep = 1, attackDamage, attackIsFinisher } = playerState;
    this._tmpForward.set(Math.sin(yaw), 0, Math.cos(yaw));
    const reach = attackIsFinisher ? 3.5 : 3.05;

    for (const deer of this.reindeer) {
      if (deer.state === 'consumed' || deer.state === 'dead' || deer.state === 'levitated' || deer.isRemoved) {
        continue;
      }
      if (deer.lastHitAttackId === attackId) continue;

      this._tmpDiff.subVectors(deer.position, position);
      const dy = Math.abs(this._tmpDiff.y);
      this._tmpDiff.y = 0;
      const dist = this._tmpDiff.length();
      if (dist > reach || dy > 2.4) continue;

      if (dist > 0.01) {
        this._tmpDiff.divideScalar(dist);
        const dot = this._tmpDiff.dot(this._tmpForward);
        if (dot < 0.12) continue;
      }

      deer.lastHitAttackId = attackId;
      const kbStrength = attackIsFinisher ? 10.0 : 5.4;
      const impulse = new THREE.Vector3(
        this._tmpForward.x * kbStrength,
        attackIsFinisher ? 4.5 : 2.1,
        this._tmpForward.z * kbStrength
      );

      const hitPos = deer.getCenterWorldPos(new THREE.Vector3());
      const killed = deer.applyDamage(attackDamage, impulse);
      if (killed) this.notifyKill(deer, 'sword');

      // Directional strike vector blends forward cleave with lateral swing sweep per combo step
      const sideSign = attackComboStep === 2 ? -1 : attackComboStep === 3 ? 0.35 : 1;
      const rightX = -this._tmpForward.z;
      const rightZ = this._tmpForward.x;
      const hitDir = new THREE.Vector3(
        this._tmpForward.x * 0.85 + rightX * sideSign * (attackIsFinisher ? 0.15 : 0.45),
        attackComboStep === 3 ? 0.32 : attackIsFinisher ? 0.22 : 0.12,
        this._tmpForward.z * 0.85 + rightZ * sideSign * (attackIsFinisher ? 0.15 : 0.45)
      ).normalize();

      this.particles.spawnHitImpact(hitPos, hitDir, {
        kind: 'sword',
        targetVariant: deer.variant,
        comboStep: attackComboStep,
        isFinisher: attackIsFinisher,
        isKill: killed
      });

      this.onImpactAudio?.(attackIsFinisher ? 1.28 : 0.94, {
        kind: 'sword',
        comboStep: attackComboStep,
        isFinisher: attackIsFinisher,
        isKill: killed,
        targetVariant: deer.variant,
        hitDir
      });
      this.onDamageEvent?.({
        worldPos: hitPos,
        amount: attackDamage,
        isFinisher: attackIsFinisher,
        isKill: killed
      });
    }
  }

  getActiveThreats() {
    const list = [];
    for (const d of this.reindeer) {
      if (d.state === 'telegraph' || d.state === 'charging') {
        list.push({ pos: d.position, urgent: d.state === 'charging' });
      }
    }
    return list;
  }

  _countActiveAttackers() {
    let n = 0;
    for (const d of this.reindeer) {
      if (d.state === 'telegraph' || d.state === 'charging') n += 1;
    }
    return n;
  }

  update(playerState, camera, dt, elapsedTime, monsterSystem = null) {
    const playerPos = playerState.position;

    this.checkSwordHits(playerState);
    this._updateSnowTrails(playerState, dt);
    this._updateIceSpikes(dt, monsterSystem);
    let activeAttackers = this._countActiveAttackers();

    for (let i = this.reindeer.length - 1; i >= 0; i--) {
      const deer = this.reindeer[i];

      if (deer.state === 'consumed') {
        this.notifyKill(deer, 'eaten');
        deer.dispose();
        this.reindeer.splice(i, 1);
        continue;
      }

      if (deer.chargeCooldown > 0) {
        deer.chargeCooldown = Math.max(0, deer.chargeCooldown - dt);
      }

      // Tick live 3.0s cookable bomb fuse on armed Explosive Deers (whether held in hook, flying, or on ground!)
      if (deer.isBombArmed && !deer.hasExploded && deer.state !== 'dead') {
        deer.bombFuseRemaining -= dt;
        const beepMarks = [2.0, 1.0, 0.6, 0.3];
        if (
          deer.bombBeepCursor < beepMarks.length &&
          deer.bombFuseRemaining <= beepMarks[deer.bombBeepCursor]
        ) {
          const urgent = deer.bombFuseRemaining <= 1.05;
          deer.bombBeepCursor += 1;
          this.onBombTick?.(urgent);
        }

        if (deer.giftBoxMat) {
          const flashFreq = deer.bombFuseRemaining <= 1.0 ? 28.0 : 14.0;
          const flash = Math.sin(elapsedTime * flashFreq) > 0 ? 1.0 : 0.15;
          deer.giftBoxMat.emissive.setRGB(1.0 * flash, (deer.bombFuseRemaining <= 1.0 ? 0.85 : 0.25) * flash, 0.1 * flash);
          deer.giftBoxMat.emissiveIntensity = 1.6;
        }

        if (deer.bombFuseRemaining <= 0) {
          this.detonateBomber(deer, {
            enemyDamage: 100,
            santaDamage: 60,
            radius: 7.2,
            isArmedFuse: true
          });
          continue;
        }
      } else if (deer.giftBoxMat && deer.state !== 'dead') {
        // Gentle idle pulse on unarmed Explosive Deer gift bomb
        deer.giftBoxMat.emissive.setHex(0x801018);
        deer.giftBoxMat.emissiveIntensity = 0.5 + Math.sin(elapsedTime * 7.5 + deer.id) * 0.35;
      }

      // Snow Deer leaves a 3-second snow trail wherever it runs!
      if (
        deer.variant === 'snow' &&
        !deer.isFrozenSpiky &&
        (deer.state === 'roaming' || deer.state === 'charging' || deer.state === 'fleeing')
      ) {
        deer.trailDropTimer -= dt;
        const dxT = deer.position.x - deer.lastTrailPos.x;
        const dzT = deer.position.z - deer.lastTrailPos.z;
        if (dxT * dxT + dzT * dzT >= 0.92 * 0.92 && deer.trailDropTimer <= 0) {
          deer.lastTrailPos.copy(deer.position);
          deer.trailDropTimer = 0.14;
          this._spawnSnowTrailPatch(deer.position.x, deer.position.z);
        }
      }

      // Hit / stun flash (preserve crystalline frost emissive when frozen spiky!)
      if (!deer.isFrozenSpiky) {
        if (deer.hitFlashTimer > 0) {
          deer.hitFlashTimer = Math.max(0, deer.hitFlashTimer - dt);
          const f = deer.hitFlashTimer / 0.18;
          if (deer.state === 'staggered') {
            deer.matCoat.emissive.setRGB(0.7 * f, 0.5 * f, 0.1 * f);
          } else {
            deer.matCoat.emissive.setRGB(0.7 * f, 0.14 * f, 0.16 * f);
          }
        } else {
          deer.matCoat.emissive.setHex(0x000000);
        }
      }

      if (deer.throwImmunityTimer > 0) {
        deer.throwImmunityTimer = Math.max(0, deer.throwImmunityTimer - dt);
      }

      if (deer.state === 'roaming') {
        const started = this._updateRoaming(
          deer,
          playerPos,
          activeAttackers,
          dt,
          elapsedTime,
          monsterSystem
        );
        if (started) activeAttackers += 1;
      } else if (deer.state === 'telegraph') {
        this._updateTelegraph(deer, playerPos, camera, dt);
      } else if (deer.state === 'charging') {
        this._updateCharging(deer, playerPos, playerState, dt);
      } else if (deer.state === 'fleeing') {
        this._updateFleeing(deer, playerPos, dt, monsterSystem);
      } else if (deer.state === 'staggered') {
        this._updateStaggered(deer, dt);
      } else if (deer.state === 'levitated') {
        deer.warnGlint.visible = false;
        this._updateLevitatedAnim(deer, dt, elapsedTime);
      } else if (deer.state === 'grinch_grabbed') {
        deer.warnGlint.visible = false;
        this._updateLevitatedAnim(deer, dt, elapsedTime);
      } else if (deer.state === 'thrown') {
        deer.warnGlint.visible = false;
        this._updateThrown(deer, dt);
      } else if (deer.state === 'dead') {
        deer.warnGlint.visible = false;
        deer.deadTimer += dt;
        const settle = 1 - Math.exp(-7 * dt);
        deer.bodyPivot.rotation.z = THREE.MathUtils.lerp(deer.bodyPivot.rotation.z, Math.PI * 0.48, settle);
        deer.bodyPivot.rotation.x = THREE.MathUtils.lerp(deer.bodyPivot.rotation.x, 0, settle);
        deer.bodyPivot.position.y = THREE.MathUtils.lerp(deer.bodyPivot.position.y, 0.34, settle);
        const deadGroundY = this.terrain.getHeightAt(deer.position.x, deer.position.z);
        if (deadGroundY > -10) {
          deer.position.y = deadGroundY;
        } else {
          deer.position.y -= 14 * dt;
        }
        deer.root.position.copy(deer.position);

        if (deer.deadTimer > 4.2) {
          deer.dispose();
          this.reindeer.splice(i, 1);
          continue;
        }
      }

      // Hard minimum body non-overlap safety floor (wide spacing is handled by steering separation!)
      if (deer.state === 'roaming' || deer.state === 'staggered' || deer.state === 'fleeing') {
        for (let j = i - 1; j >= 0; j--) {
          const other = this.reindeer[j];
          if (other.state !== 'roaming' && other.state !== 'staggered' && other.state !== 'fleeing') continue;
          const sx = deer.position.x - other.position.x;
          const sz = deer.position.z - other.position.z;
          const d = Math.hypot(sx, sz);
          if (d > 0.001 && d < 1.75) {
            const push = ((1.75 - d) / 1.75) * 4.8 * dt;
            const nx = sx / d;
            const nz = sz / d;
            deer.position.x += nx * push;
            deer.position.z += nz * push;
            other.position.x -= nx * push;
            other.position.z -= nz * push;
          }
        }
      }

      // Ground contact shadow (hidden cleanly when flying over the open cliff abyss!)
      const groundY = this.terrain.getHeightAt(deer.position.x, deer.position.z);
      if (groundY < -10) {
        deer.shadow.visible = false;
      } else {
        deer.shadow.visible = true;
        const liftHeight = Math.max(0, deer.position.y - groundY);
        deer.shadow.position.set(deer.position.x, groundY + 0.03, deer.position.z);
        this.terrain.getNormalAt(deer.position.x, deer.position.z, this._tmpNormal);
        this._tmpQuat.setFromUnitVectors(this._upVec, this._tmpNormal);
        deer.shadow.quaternion.copy(this._tmpQuat);
        const shadowFade = THREE.MathUtils.clamp(0.84 - liftHeight * 0.22, 0.08, 0.84);
        const biteScale = deer.bitesRemaining === 1 ? 0.55 : deer.bitesRemaining === 2 ? 0.78 : 1.0;
        deer.shadow.scale.setScalar((1.0 + liftHeight * 0.16) * biteScale * deer.spec.scale);
        deer.shadowMat.opacity = deer.state === 'dead' ? shadowFade * 0.45 : shadowFade;
      }
    }
  }

  _pickRandomArenaPoint(outVec, avoidPos = null, minAvoidDist = 0) {
    const fallbackMaxR = Math.max(8, (this.terrain.radius ?? 19.2) - 3.5);
    for (let attempt = 0; attempt < 8; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const edgeR = this.terrain.getBoundaryRadiusAt
        ? Math.max(7.5, this.terrain.getBoundaryRadiusAt(ang) - 2.9)
        : fallbackMaxR;
      const r = 2.5 + Math.sqrt(Math.random()) * (edgeR - 2.5);
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      if (avoidPos && minAvoidDist > 0) {
        if (Math.hypot(x - avoidPos.x, z - avoidPos.z) < minAvoidDist) continue;
      }
      outVec.set(x, 0, z);
      return outVec;
    }
    const span = fallbackMaxR * 1.2;
    outVec.set((Math.random() - 0.5) * span, 0, (Math.random() - 0.5) * span);
    return outVec;
  }

  // Wide spatial separation + angular fan-out around Santa so enemies spread over a wide area instead of clumping!
  _computeSpreadSeparation(deer, playerPos, monsterSystem) {
    let sepX = 0;
    let sepZ = 0;
    const isHostile = deer.spec.isHostile;
    const sameGroupRadius = isHostile ? 6.4 : 4.8;
    const crossGroupRadius = 3.2;

    const myAngToPlayer = Math.atan2(deer.position.x - playerPos.x, deer.position.z - playerPos.z);

    for (const other of this.reindeer) {
      if (
        other === deer ||
        other.state === 'dead' ||
        other.state === 'consumed' ||
        other.state === 'levitated' ||
        other.isRemoved
      ) {
        continue;
      }

      const sx = deer.position.x - other.position.x;
      const sz = deer.position.z - other.position.z;
      const d = Math.hypot(sx, sz);
      if (d < 0.001) continue;

      const sameGroup = other.spec.isHostile === isHostile;
      const radius = sameGroup ? sameGroupRadius : crossGroupRadius;

      if (d < radius) {
        const t = (radius - d) / radius;
        const strength = sameGroup ? Math.pow(t, 1.35) * 2.9 : t * 1.1;
        sepX += (sx / d) * strength;
        sepZ += (sz / d) * strength;
      }

      // Extra angular fan-out for hostile deer pursuing Santa along the same lane!
      if (isHostile && sameGroup && d < 12.5) {
        const otherAng = Math.atan2(other.position.x - playerPos.x, other.position.z - playerPos.z);
        let angDiff = myAngToPlayer - otherAng;
        while (angDiff > Math.PI) angDiff -= Math.PI * 2;
        while (angDiff < -Math.PI) angDiff += Math.PI * 2;
        const absAng = Math.abs(angDiff);
        if (absAng < 0.78) {
          // Push tangentially away around Santa so pursuers surround from wider angles
          const fanSign = absAng < 0.05 ? (deer.id > other.id ? 1 : -1) : Math.sign(angDiff);
          const tangX = Math.cos(myAngToPlayer) * fanSign;
          const tangZ = -Math.sin(myAngToPlayer) * fanSign;
          const fanWeight = ((0.78 - absAng) / 0.78) * ((12.5 - d) / 12.5) * 1.45;
          sepX += tangX * fanWeight;
          sepZ += tangZ * fanWeight;
        }
      }
    }

    // Keep hostile deer gently spread away from Krampus Bosses too
    if (isHostile && monsterSystem) {
      for (const boss of monsterSystem.monsters) {
        if (boss.state === 'dead' || boss.isRemoved) continue;
        const sx = deer.position.x - boss.position.x;
        const sz = deer.position.z - boss.position.z;
        const d = Math.hypot(sx, sz);
        const bossSepR = 6.5 * boss.scale;
        if (d > 0.001 && d < bossSepR) {
          const w = Math.pow((bossSepR - d) / bossSepR, 1.3) * 2.2;
          sepX += (sx / d) * w;
          sepZ += (sz / d) * w;
        }
      }
    }

    // Smooth arena wall cushion so spread-out enemies curve organically instead of scraping walls
    const radialDist = Math.hypot(deer.position.x, deer.position.z);
    const wallMargin = (this.terrain.radius ?? 19.2) - 3.4;
    if (radialDist > wallMargin && radialDist > 0.01) {
      const pull = ((radialDist - wallMargin) / 4.0) * 1.9;
      sepX -= (deer.position.x / radialDist) * pull;
      sepZ -= (deer.position.z / radialDist) * pull;
    }

    return { x: sepX, z: sepZ };
  }

  _updateRoaming(deer, playerPos, activeAttackers, dt, elapsedTime, monsterSystem) {
    if (deer.bitesRemaining < 3) {
      deer.state = 'dead';
      deer.deadTimer = 0;
      this.notifyKill(deer, 'eaten_partial');
      return false;
    }

    // Step smooth randomized left/right weave offset
    deer.weaveTimer -= dt;
    if (deer.weaveTimer <= 0) {
      deer.weaveTimer = 1.15 + Math.random() * 1.75;
      deer.weaveTargetBias = (Math.random() - 0.5) * 0.72;
    }
    deer.weaveBias = THREE.MathUtils.lerp(deer.weaveBias, deer.weaveTargetBias, 1 - Math.exp(-2.4 * dt));
    const weaveAngle = THREE.MathUtils.clamp(
      Math.sin(elapsedTime * deer.weaveFreq + deer.weavePhase) * 0.24 + deer.weaveBias * 0.68,
      -0.62,
      0.62
    );

    const dxP = playerPos.x - deer.position.x;
    const dzP = playerPos.z - deer.position.z;
    const distP = Math.hypot(dxP, dzP);
    const sep = this._computeSpreadSeparation(deer, playerPos, monsterSystem);

    // 1. NORMAL DEERS: Passive critters — NEVER chase or attack Santa, spread out smoothly around arena!
    if (!deer.spec.isHostile) {
      if (!deer.hasWanderTarget) {
        this._pickRandomArenaPoint(deer.wanderTarget, playerPos, 6.0);
        deer.hasWanderTarget = true;
      }

      if (distP < 4.2 && deer.pauseTimer <= 0) {
        this._pickRandomArenaPoint(deer.wanderTarget, playerPos, 9.5);
      }

      const toWx = deer.wanderTarget.x - deer.position.x;
      const toWz = deer.wanderTarget.z - deer.position.z;
      const distW = Math.hypot(toWx, toWz);

      if (distW < 2.4) {
        if (deer.pauseTimer <= 0) {
          deer.pauseTimer = 0.55 + Math.random() * 1.1;
          this._pickRandomArenaPoint(deer.wanderTarget, null, 0);
        } else {
          deer.pauseTimer -= dt;
          deer.velocity.x *= Math.exp(-7 * dt);
          deer.velocity.z *= Math.exp(-7 * dt);
          deer.root.position.copy(deer.position);
          return false;
        }
      }

      const baseYaw = Math.atan2(toWx, toWz) + weaveAngle * 0.45;
      const steerX = Math.sin(baseYaw) + sep.x * 0.75;
      const steerZ = Math.cos(baseYaw) + sep.z * 0.75;
      const desiredYaw = Math.atan2(steerX, steerZ);
      const speed = distP < 5.5 ? deer.runSpeed : deer.walkSpeed;
      this._moveGroundedDeer(deer, desiredYaw, speed, dt);
      return false;
    }

    // 2. HOSTILE DEERS (Attack / Snow / Explosive):
    //    Approach Santa organically with randomized left/right weaving & wide peer spacing!
    const inMidRange = distP >= 4.8 && distP <= 15.5;
    const wantsAttack =
      deer.chargeCooldown <= 0 &&
      activeAttackers < this.maxActiveAttackers &&
      inMidRange &&
      playerPos.y < this.terrain.getHeightAt(playerPos.x, playerPos.z) + 2.5;

    if (wantsAttack) {
      deer.state = 'telegraph';
      deer.telegraphTimer = deer.spec.telegraphSec;
      deer.velocity.set(0, 0, 0);
      this.onTelegraphAudio?.();
      return true;
    }

    // Anti-Orbit close-range guard: if Santa steps right onto the deer, bolt back out to mid-range cleanly!
    if (distP < 4.5) {
      deer.enterFleeState();
      deer.fleeTimer = 1.25;
      return false;
    }

    // Primary goal vector: approach Santa while weaving organically left/right
    const toPlayerYaw = Math.atan2(dxP, dzP);
    let goalX = 0;
    let goalZ = 0;

    if (distP > 11.2) {
      // Farther out: close in on Santa along a slightly weaving path
      const approachYaw = toPlayerYaw + weaveAngle;
      goalX = Math.sin(approachYaw) * 1.25;
      goalZ = Math.cos(approachYaw) * 1.25;
    } else {
      // Inside mid-range while waiting for charge slot/CD: gently stalk & weave sideways while maintaining spacing
      const stalkYaw = toPlayerYaw + deer.flankSign * 0.85 + weaveAngle * 0.7;
      goalX = Math.sin(stalkYaw) * 0.95;
      goalZ = Math.cos(stalkYaw) * 0.95;
    }

    // Blend pursuit goal with wide peer separation & angular fan-out!
    const steerX = goalX + sep.x * 1.12;
    const steerZ = goalZ + sep.z * 1.12;
    const desiredYaw =
      steerX * steerX + steerZ * steerZ > 0.0001
        ? Math.atan2(steerX, steerZ)
        : toPlayerYaw + weaveAngle;

    const moveSpeed = distP > 11.2 ? deer.runSpeed : deer.walkSpeed;
    this._moveGroundedDeer(deer, desiredYaw, moveSpeed, dt);
    return false;
  }

  _updateFleeing(deer, playerPos, dt, monsterSystem) {
    deer.fleeTimer -= dt;
    const awayX = deer.position.x - playerPos.x;
    const awayZ = deer.position.z - playerPos.z;
    const distP = Math.hypot(awayX, awayZ) || 1;

    // Run away from Santa while also steering away from nearby peers so fleeing deers scatter wide!
    const baseFleeYaw = Math.atan2(awayX, awayZ) + deer.fleeAngleBias;
    const sep = this._computeSpreadSeparation(deer, playerPos, monsterSystem);
    const steerX = Math.sin(baseFleeYaw) * 1.35 + sep.x * 0.7;
    const steerZ = Math.cos(baseFleeYaw) * 1.35 + sep.z * 0.7;
    const fleeYaw = Math.atan2(steerX, steerZ);

    this._moveGroundedDeer(deer, fleeYaw, deer.fleeSpeed, dt);

    if (deer.fleeTimer <= 0 || distP >= 15.0) {
      deer.state = 'roaming';
      deer.hasWanderTarget = false;
      deer.flankSign = Math.random() < 0.5 ? 1 : -1;
    }
  }

  _updateTelegraph(deer, playerPos, camera, dt) {
    deer.telegraphTimer -= dt;
    const dx = playerPos.x - deer.position.x;
    const dz = playerPos.z - deer.position.z;
    const desiredYaw = Math.atan2(dx, dz);

    let diff = desiredYaw - deer.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    deer.yaw += diff * (1 - Math.exp(-10 * dt));

    deer.root.position.copy(deer.position);
    deer.root.rotation.set(0, deer.yaw, 0);

    const t = 1.0 - Math.max(0, deer.telegraphTimer / deer.spec.telegraphSec);
    deer.headGroup.rotation.x = THREE.MathUtils.lerp(0.1, 0.64, t);
    deer.frontLegR.rotation.x = Math.sin(t * Math.PI * 4) * 0.55;
    deer.frontLegL.rotation.x = -0.18;
    deer.bodyPivot.position.y = 0.90;

    deer.warnGlint.visible = true;
    deer.warnGlint.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 1.25);
    deer.warnMat.opacity = 0.5 + Math.sin(t * Math.PI) * 0.5;
    if (camera) deer.warnGlint.lookAt(camera.position);

    if (deer.telegraphTimer <= 0) {
      deer.warnGlint.visible = false;
      deer.state = 'charging';
      deer.chargeTimer = 0.68;
      const dist = Math.hypot(dx, dz) || 1;
      deer.chargeDir.set(dx / dist, 0, dz / dist);
      deer.yaw = Math.atan2(deer.chargeDir.x, deer.chargeDir.z);
    }
  }

  _updateCharging(deer, playerPos, playerState, dt) {
    deer.chargeTimer -= dt;
    const chargeSpeed = deer.chargeSpeed;

    deer.velocity.x = deer.chargeDir.x * chargeSpeed;
    deer.velocity.z = deer.chargeDir.z * chargeSpeed;
    deer.position.x += deer.velocity.x * dt;
    deer.position.z += deer.velocity.z * dt;

    const col = this.terrain.resolveEntityCollision?.(deer.position, 0.72, deer.velocity, false);
    if (col?.hitWall || col?.hitPillar) {
      // Bonked into pillar/wall -> briefly dizzy!
      deer.enterSekiroStagger(deer.chargeDir.clone().negate().multiplyScalar(0.5));
      return;
    }

    deer.position.y = this.terrain.getHeightAt(deer.position.x, deer.position.z);
    deer.root.position.copy(deer.position);
    deer.root.rotation.set(0, deer.yaw, 0);
    deer.headGroup.rotation.x = 0.68;

    deer.gaitPhase += chargeSpeed * 2.4 * dt;
    const s = Math.sin(deer.gaitPhase) * 0.95;
    deer.frontLegL.rotation.x = s;
    deer.frontLegR.rotation.x = -s;
    deer.backLegL.rotation.x = -s;
    deer.backLegR.rotation.x = s;
    deer.bodyPivot.position.y = 0.92 + Math.abs(Math.sin(deer.gaitPhase)) * 0.08;

    const dx = playerPos.x - deer.position.x;
    const dz = playerPos.z - deer.position.z;
    const dy = Math.abs(playerPos.y - deer.position.y);
    const dist = Math.hypot(dx, dz);

    if (dist < 1.85 && dy < 1.9 && !playerState.isDead) {
      const contactPos = new THREE.Vector3(
        (playerPos.x + deer.position.x) * 0.5,
        playerPos.y + 1.15,
        (playerPos.z + deer.position.z) * 0.5
      );

      if (playerState.isParrying) {
        const awayDir = deer.chargeDir.clone().negate();
        deer.enterSekiroStagger(awayDir);
        this.particles.spawnSekiroSparks(contactPos);
        this.onSekiroParry?.(deer, contactPos);
      } else if (deer.variant === 'bomber') {
        // Explosive Deer explodes on charge contact! Deals 60 dmg + knockback to Santa & nearby deers
        // (Snow Orb Shield negates Santa's damage & shatters via onBomberDetonate!)
        this.detonateBomber(deer, {
          enemyDamage: 60,
          santaDamage: 60,
          radius: 6.8,
          isChargeBlast: true
        });
      } else if (playerState.isShieldActive) {
        // Basic Attack / Snow deer charge blocked cleanly by Mode 4 Snow Orb Shield Dome (0 damage, shield stays up!)
        const awayDir = deer.chargeDir.clone().negate();
        deer.enterSekiroStagger(awayDir);
        this.particles.spawnBurst(contactPos, {
          count: 14,
          palette: ['ice', 'cyan', 'white'],
          speed: 6.4,
          upward: 2.8,
          life: 0.45,
          scale: 0.95
        });
        this.onShieldDeflect?.(deer, contactPos);
      } else {
        const kb = new THREE.Vector3(deer.chargeDir.x * 8.5, 3.2, deer.chargeDir.z * 8.5);
        this.onPlayerAttacked?.(deer.damage, kb, contactPos, deer);
        // Hit! Immediately run away and regroup
        deer.enterFleeState();
      }
      return;
    }

    if (deer.chargeTimer <= 0) {
      // Missed! Immediately run away and start running around again
      deer.enterFleeState();
    }
  }

  _updateStaggered(deer, dt) {
    deer.staggerTimer -= dt;
    const drag = Math.exp(-5.5 * dt);
    deer.velocity.x *= drag;
    deer.velocity.z *= drag;
    deer.position.x += deer.velocity.x * dt;
    deer.position.z += deer.velocity.z * dt;
    this.terrain.resolveEntityCollision?.(deer.position, 0.72, deer.velocity, false);
    deer.position.y = this.terrain.getHeightAt(deer.position.x, deer.position.z);

    deer.root.position.copy(deer.position);
    deer.bodyPivot.rotation.z = Math.sin(deer.staggerTimer * 14) * 0.14;
    deer.headGroup.rotation.x = -0.35 + Math.sin(deer.staggerTimer * 10) * 0.12;
    deer.bodyPivot.position.y = 0.88;

    if (deer.staggerTimer <= 0) {
      deer.bodyPivot.rotation.z = 0;
      deer.headGroup.rotation.x = 0;
      if (deer.spec.isHostile) {
        deer.enterFleeState();
      } else {
        deer.state = 'roaming';
      }
    }
  }

  _moveGroundedDeer(deer, desiredYaw, targetSpeed, dt) {
    let diff = desiredYaw - deer.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    // Anti-Orbit Locomotion:
    // 1. Boost pivot turn rate when sharply misaligned so the deer turns briskly instead of sweeping wide circles.
    // 2. Scale forward speed by heading alignment (cos(diff)) so sharp turns slow down cleanly (zero circling bug!).
    const absDiff = Math.abs(diff);
    const turnRate = THREE.MathUtils.lerp(7.5, 15.5, THREE.MathUtils.clamp((absDiff - 0.35) / 1.15, 0, 1));
    deer.yaw += diff * (1 - Math.exp(-turnRate * dt));

    const alignSpeedFactor = THREE.MathUtils.clamp(0.14 + Math.max(0, Math.cos(diff)) * 0.86, 0.14, 1.0);
    const effectiveSpeed = targetSpeed * alignSpeedFactor;

    const vx = Math.sin(deer.yaw) * effectiveSpeed;
    const vz = Math.cos(deer.yaw) * effectiveSpeed;
    const blend = 1 - Math.exp(-7.5 * dt);
    deer.velocity.x = THREE.MathUtils.lerp(deer.velocity.x, vx, blend);
    deer.velocity.z = THREE.MathUtils.lerp(deer.velocity.z, vz, blend);

    deer.position.x += deer.velocity.x * dt;
    deer.position.z += deer.velocity.z * dt;
    this.terrain.resolveEntityCollision?.(deer.position, 0.72, deer.velocity, false);

    const groundY = this.terrain.getHeightAt(deer.position.x, deer.position.z);
    deer.position.y = groundY;

    deer.root.position.copy(deer.position);
    deer.root.rotation.set(0, deer.yaw, 0);
    deer.bodyPivot.rotation.x = THREE.MathUtils.lerp(deer.bodyPivot.rotation.x, 0, 1 - Math.exp(-8 * dt));
    deer.bodyPivot.rotation.z = THREE.MathUtils.lerp(deer.bodyPivot.rotation.z, 0, 1 - Math.exp(-8 * dt));

    const speed = Math.hypot(deer.velocity.x, deer.velocity.z);
    if (speed > 0.25) {
      deer.gaitPhase += speed * 2.9 * dt;
      const amp = THREE.MathUtils.clamp(speed / 4.2, 0.25, 0.78);
      const s = Math.sin(deer.gaitPhase) * amp;
      const c = Math.sin(deer.gaitPhase + Math.PI * 0.85) * amp;

      deer.frontLegL.rotation.x = s;
      deer.frontLegR.rotation.x = -s;
      deer.backLegL.rotation.x = -c;
      deer.backLegR.rotation.x = c;
      deer.bodyPivot.position.y = 0.94 + Math.abs(Math.sin(deer.gaitPhase)) * 0.06 * amp;
      deer.headGroup.rotation.x = Math.sin(deer.gaitPhase * 2) * 0.05;
    }
  }

  _updateLevitatedAnim(deer, dt, elapsedTime) {
    if (deer.isFrozenSpiky) {
      // Rigid crystalline ice statue when frozen spiky!
      deer.frontLegL.rotation.x = 0.15;
      deer.frontLegR.rotation.x = -0.15;
      deer.backLegL.rotation.x = -0.1;
      deer.backLegR.rotation.x = 0.1;
      deer.headGroup.rotation.x = 0;
      deer.bodyPivot.position.y = 0.94;
      return;
    }
    deer.gaitPhase += dt * 14.0;
    const kick = Math.sin(deer.gaitPhase) * 0.44;
    deer.frontLegL.rotation.x = kick + 0.22;
    deer.frontLegR.rotation.x = -kick + 0.22;
    deer.backLegL.rotation.x = -kick - 0.15;
    deer.backLegR.rotation.x = kick - 0.15;
    deer.headGroup.rotation.x = Math.sin(elapsedTime * 7.0) * 0.14;
    deer.bodyPivot.position.y = 0.94;
  }

  _updateThrown(deer, dt) {
    deer.velocity.y -= 23.0 * dt;
    deer.position.addScaledVector(deer.velocity, dt);

    // Thrown reindeer plunged off the open mountain cliff into the abyss -> clean ring-out kill!
    if (deer.position.y < -15.5) {
      deer.hp = 0;
      deer.state = 'dead';
      deer.deadTimer = 3.8;
      deer.velocity.set(0, -14, 0);
      this.notifyKill(deer, 'cliff_throw');
      this.onDeerCliffFall?.(deer);
      return;
    }

    // Thrown deers CAN fly straight off the open cliff (blockCliff: false), while still slamming into mountain walls & boulders!
    const col = this.terrain.resolveEntityCollision?.(deer.position, 0.72, null, false, {
      blockCliff: false,
      allowBonfireLedge: false
    });
    const speed = deer.velocity.length();
    if ((col?.hitWall || col?.hitPillar) && speed > 6.5) {
      if (deer.isFrozenSpiky) {
        this.shatterFrozenSnowDeer(deer, deer.getCenterWorldPos(new THREE.Vector3()), null);
        return;
      }
      if (speed > 10.5) {
        const wallDmg =
          deer.wasHookThrown && deer.thrownDamage > 0
            ? deer.thrownDamage
            : Math.round(THREE.MathUtils.clamp(speed * 2.1, 28, 95));
        const hitPos = deer.getCenterWorldPos(new THREE.Vector3());
        const killed = deer.applyDamage(wallDmg, null);
        if (killed) this.notifyKill(deer, 'wall_slam');
        const wallDir = deer.velocity.clone().normalize();
        deer.velocity.multiplyScalar(-0.35);
        deer.velocity.y = Math.max(deer.velocity.y, 3.0);
        this.particles.spawnHitImpact(hitPos, wallDir.negate(), {
          kind: 'slam',
          targetVariant: deer.variant,
          isFinisher: true,
          isKill: killed
        });
        this.onImpactAudio?.(1.18, {
          kind: 'slam',
          isFinisher: true,
          isKill: killed,
          targetVariant: deer.variant
        });
        this.onDamageEvent?.({ worldPos: hitPos, amount: wallDmg, isFinisher: true, isKill: killed });
      }
    }

    deer.bodyPivot.rotation.x += deer.angularVel.x * dt;
    deer.bodyPivot.rotation.y += deer.angularVel.y * dt;
    deer.bodyPivot.rotation.z += deer.angularVel.z * dt;
    deer.root.position.copy(deer.position);

    // Bowling through other reindeer!
    if (speed > 6.0 && deer.throwImmunityTimer <= 0) {
      for (const other of this.reindeer) {
        if (other === deer || other.state === 'dead' || other.state === 'consumed' || other.state === 'levitated') {
          continue;
        }
        const dSq = deer.position.distanceToSquared(other.position);
        if (dSq < 1.9 * 1.9) {
          const dmg =
            deer.wasHookThrown && deer.thrownDamage > 0
              ? deer.thrownDamage
              : Math.round(THREE.MathUtils.clamp(speed * 1.9, 32, 95));
          const push = deer.velocity.clone().multiplyScalar(0.65);
          push.y = Math.max(4.5, Math.abs(push.y) * 0.5);

          const otherPos = other.getCenterWorldPos(new THREE.Vector3());
          const killedOther = other.applyDamage(dmg, push);
          if (killedOther) this.notifyKill(other, 'hook_bowling');

          this.onDamageEvent?.({
            worldPos: otherPos,
            amount: dmg,
            isFinisher: dmg >= 45,
            isKill: killedOther
          });

          if (deer.isFrozenSpiky) {
            // Spiky Frozen Snow Deer deals 60 direct dmg AND shatters into 8 horizontal ice spikes!
            this.shatterFrozenSnowDeer(deer, otherPos, other);
            return;
          }

          const killedSelf = deer.applyDamage(Math.round(dmg * 0.45), null);
          if (killedSelf) this.notifyKill(deer, 'hook_bowling');

          this.particles.spawnHitImpact(otherPos, deer.velocity.clone().normalize(), {
            kind: 'slam',
            targetVariant: other.variant,
            isFinisher: true,
            isKill: killedOther || killedSelf
          });
          this.onImpactAudio?.(1.2, {
            kind: 'slam',
            isFinisher: true,
            isKill: killedOther || killedSelf,
            targetVariant: other.variant
          });

          deer.velocity.multiplyScalar(0.45);
          deer.velocity.y = Math.max(deer.velocity.y, 3.2);
          deer.throwImmunityTimer = 0.25;
          break;
        }
      }
    }

    const groundY = this.terrain.getHeightAt(deer.position.x, deer.position.z);
    if (groundY > -10 && deer.position.y <= groundY) {
      deer.position.y = groundY;
      const impactSpeed = Math.abs(deer.velocity.y) + Math.hypot(deer.velocity.x, deer.velocity.z) * 0.65;

      if (deer.isFrozenSpiky && impactSpeed > 5.0) {
        this.shatterFrozenSnowDeer(deer, deer.getCenterWorldPos(new THREE.Vector3()), null);
        return;
      }

      if (impactSpeed > 11.0 && deer.throwBounceCount === 0) {
        const impactDmg =
          deer.wasHookThrown && deer.thrownDamage > 0
            ? deer.thrownDamage
            : Math.round(THREE.MathUtils.clamp((impactSpeed - 8.0) * 2.2, 18, 95));
        const hitPos = deer.getCenterWorldPos(new THREE.Vector3());
        let killedOnSlam = false;
        // Don't kill an armed bomb early on ground bonk so the 3.0s cookable grenade fuse finishes cleanly!
        if (!deer.isBombArmed) {
          killedOnSlam = deer.applyDamage(impactDmg, null);
          if (killedOnSlam) this.notifyKill(deer, 'hook_slam');
          this.onDamageEvent?.({
            worldPos: hitPos,
            amount: impactDmg,
            isFinisher: impactDmg >= 45,
            isKill: killedOnSlam
          });
        }

        this.particles.spawnHitImpact(hitPos, new THREE.Vector3(0, 1, 0), {
          kind: 'slam',
          targetVariant: deer.variant,
          isFinisher: impactDmg >= 45,
          isKill: killedOnSlam
        });
        this.onImpactAudio?.(THREE.MathUtils.clamp(impactSpeed / 24, 0.72, 1.35), {
          kind: 'slam',
          isFinisher: impactDmg >= 45,
          isKill: killedOnSlam,
          targetVariant: deer.variant
        });
      }

      deer.throwBounceCount += 1;
      if (deer.throwBounceCount <= 1 && Math.abs(deer.velocity.y) > 4.5) {
        deer.velocity.y = Math.abs(deer.velocity.y) * 0.34;
        deer.velocity.x *= 0.55;
        deer.velocity.z *= 0.55;
        deer.angularVel.multiplyScalar(0.5);
      } else {
        deer.velocity.set(0, 0, 0);
        deer.angularVel.set(0, 0, 0);
        deer.wasHookThrown = false;
        if (deer.hp <= 0 || deer.bitesRemaining < 3) {
          deer.state = 'dead';
          deer.deadTimer = 0;
          this.notifyKill(deer, 'hook_slam');
        } else {
          deer.bodyPivot.rotation.set(0, 0, 0);
          deer.state = 'roaming';
          deer.chargeCooldown = 1.4;
        }
      }
      deer.root.position.copy(deer.position);
    }
  }
}
