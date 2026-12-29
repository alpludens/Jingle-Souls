import * as THREE from 'three';
import { CandyCaneSword } from './CandyCaneSword.js';
import { AshenClaymoreSword, createEstusFlaskMesh } from './AshenClaymoreSword.js';

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

// Build a Santa Claus FPS arm anchored at the palm/wrist (origin = hand grip, sleeve extends along +Z toward shoulder)
function buildSantaFpArm(side) {
  // side: +1 = right arm, -1 = left arm
  const root = new THREE.Group();

  const matCoat = new THREE.MeshStandardMaterial({
    color: 0xa61626,
    roughness: 0.78,
    metalness: 0.04
  });
  const matCoatDeep = new THREE.MeshStandardMaterial({
    color: 0x6f0d18,
    roughness: 0.86,
    metalness: 0.04
  });
  const matFur = new THREE.MeshStandardMaterial({
    color: 0xf0ece2,
    roughness: 0.94,
    metalness: 0.0
  });
  const matGlove = new THREE.MeshStandardMaterial({
    color: 0x1a1d22,
    roughness: 0.76,
    metalness: 0.14
  });
  const matGoldTrim = new THREE.MeshStandardMaterial({
    color: 0xcfa24e,
    roughness: 0.42,
    metalness: 0.76
  });

  const addMesh = (parent, geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Black leather gloved palm + wrapped fingers + thumb
  const palm = addMesh(root, new THREE.BoxGeometry(0.064, 0.072, 0.088), matGlove);
  palm.position.set(0, -0.005, 0.015);

  const knuckles = addMesh(root, new THREE.BoxGeometry(0.066, 0.044, 0.042), matGlove);
  knuckles.position.set(-side * 0.006, 0.01, -0.032);
  knuckles.rotation.x = 0.25;

  const thumb = addMesh(root, new THREE.CapsuleGeometry(0.015, 0.036, 4, 8), matGlove);
  thumb.position.set(-side * 0.034, 0.022, -0.008);
  thumb.rotation.set(0.75, 0, side * 0.45);

  // Subtle gold glove-cuff buckle accent
  const gloveCuff = addMesh(root, new THREE.CylinderGeometry(0.044, 0.048, 0.045, 12), matGlove);
  gloveCuff.rotation.x = Math.PI / 2;
  gloveCuff.position.set(0, -0.006, 0.072);

  // Plush snow-white Santa fur wrist cuff
  const furCuff = addMesh(root, new THREE.CylinderGeometry(0.062, 0.072, 0.085, 14), matFur);
  furCuff.rotation.x = Math.PI / 2;
  furCuff.position.set(side * 0.004, -0.012, 0.125);

  const furRing = addMesh(root, new THREE.TorusGeometry(0.064, 0.021, 8, 16), matFur);
  furRing.position.set(side * 0.002, -0.010, 0.092);

  const trimBand = addMesh(root, new THREE.TorusGeometry(0.067, 0.0055, 6, 16), matGoldTrim);
  trimBand.position.set(side * 0.006, -0.013, 0.168);

  // Crimson velvet forearm extending back & slightly down-outward toward unseen shoulder
  const forearmPivot = new THREE.Group();
  forearmPivot.position.set(side * 0.006, -0.014, 0.165);
  forearmPivot.rotation.set(-0.14, side * 0.14, 0);
  root.add(forearmPivot);

  const forearm = addMesh(forearmPivot, new THREE.CapsuleGeometry(0.056, 0.25, 6, 12), matCoat);
  forearm.rotation.x = Math.PI / 2;
  forearm.position.set(0, 0, 0.145);

  const elbowFold = addMesh(forearmPivot, new THREE.SphereGeometry(0.058, 10, 8), matCoatDeep);
  elbowFold.position.set(0, -0.006, 0.295);

  const upperSleeve = addMesh(forearmPivot, new THREE.CapsuleGeometry(0.064, 0.26, 6, 12), matCoat);
  upperSleeve.rotation.set(Math.PI / 2 + 0.26, 0, side * -0.18);
  upperSleeve.position.set(side * 0.032, -0.048, 0.43);

  return root;
}

// Build an Ashen Knight FPS armored arm anchored at the gauntlet palm
function buildKnightFpArm(side) {
  // side: +1 = right arm, -1 = left arm
  const root = new THREE.Group();

  const matPlate = new THREE.MeshStandardMaterial({
    color: 0x8c94a0,
    roughness: 0.34,
    metalness: 0.86
  });
  const matBlackIron = new THREE.MeshStandardMaterial({
    color: 0x2a2d34,
    roughness: 0.46,
    metalness: 0.82
  });
  const matChainmail = new THREE.MeshStandardMaterial({
    color: 0x3b3f47,
    roughness: 0.62,
    metalness: 0.72
  });
  const matBronze = new THREE.MeshStandardMaterial({
    color: 0x8a6d48,
    roughness: 0.4,
    metalness: 0.76
  });

  const addMesh = (parent, geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Articulated plated steel gauntlet
  const palm = addMesh(root, new THREE.BoxGeometry(0.064, 0.068, 0.088), matBlackIron);
  palm.position.set(0, -0.006, 0.015);

  const backPlate = addMesh(root, new THREE.BoxGeometry(0.066, 0.022, 0.072), matPlate);
  backPlate.position.set(0, 0.03, 0.014);

  const knuckleGuard = addMesh(root, new THREE.BoxGeometry(0.070, 0.024, 0.030), matPlate);
  knuckleGuard.position.set(-side * 0.004, 0.024, -0.032);
  knuckleGuard.rotation.x = 0.24;

  const fingers = addMesh(root, new THREE.BoxGeometry(0.060, 0.040, 0.036), matBlackIron);
  fingers.position.set(-side * 0.006, -0.002, -0.038);
  fingers.rotation.x = 0.32;

  const thumb = addMesh(root, new THREE.CapsuleGeometry(0.014, 0.034, 4, 8), matPlate);
  thumb.position.set(-side * 0.034, 0.018, -0.008);
  thumb.rotation.set(0.72, 0, side * 0.45);

  // Flared dark iron gauntlet wrist cuff with tarnished bronze trim
  const wristCuff = addMesh(root, new THREE.CylinderGeometry(0.056, 0.046, 0.065, 10), matBlackIron);
  wristCuff.rotation.x = Math.PI / 2;
  wristCuff.position.set(0, -0.006, 0.088);

  const bronzeTrim = addMesh(root, new THREE.TorusGeometry(0.056, 0.006, 6, 14), matBronze);
  bronzeTrim.position.set(0, -0.006, 0.118);

  // Fluted forged steel vambrace extending back toward unseen pauldron
  const forearmPivot = new THREE.Group();
  forearmPivot.position.set(side * 0.006, -0.012, 0.125);
  forearmPivot.rotation.set(-0.14, side * 0.14, 0);
  root.add(forearmPivot);

  const vambrace = addMesh(
    forearmPivot,
    new THREE.CylinderGeometry(0.058, 0.048, 0.24, 10),
    matPlate
  );
  vambrace.rotation.x = Math.PI / 2;
  vambrace.position.set(0, 0, 0.13);

  const vambraceRidge = addMesh(
    forearmPivot,
    new THREE.BoxGeometry(0.014, 0.022, 0.21),
    matBronze
  );
  vambraceRidge.position.set(side * 0.012, 0.048, 0.125);

  const couter = addMesh(forearmPivot, new THREE.OctahedronGeometry(0.056, 1), matBlackIron);
  couter.scale.set(0.95, 0.95, 1.15);
  couter.position.set(side * 0.008, -0.006, 0.27);

  const upperMail = addMesh(forearmPivot, new THREE.CapsuleGeometry(0.058, 0.26, 6, 10), matChainmail);
  upperMail.rotation.set(Math.PI / 2 + 0.26, 0, side * -0.18);
  upperMail.position.set(side * 0.032, -0.048, 0.41);

  return root;
}

export class FirstPersonViewModel {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.characterId = 'santa';
    this.visible = false;

    // Root attached directly to camera so arms & weapons track view with 0-frame lag
    this.root = new THREE.Group();
    this.root.name = 'FirstPersonViewModel';
    this.root.visible = false;
    this.camera.add(this.root);

    // Sway / bob / recoil carrier
    this.swayGroup = new THREE.Group();
    this.root.add(this.swayGroup);

    // ── Santa Claus FPS Rig ──────────────────────────────────────────────────
    this.santaRig = new THREE.Group();
    this.swayGroup.add(this.santaRig);

    this.santaRightHand = new THREE.Group();
    this.santaRightArm = buildSantaFpArm(1);
    this.santaRightHand.add(this.santaRightArm);
    this.santaRig.add(this.santaRightHand);

    this.santaLeftHand = new THREE.Group();
    this.santaLeftArm = buildSantaFpArm(-1);
    this.santaLeftHand.add(this.santaLeftArm);
    this.santaRig.add(this.santaLeftHand);

    this.santaSword = new CandyCaneSword(this.scene);
    this.santaSwordMount = new THREE.Group();
    this.santaSwordMount.position.set(-0.015, 0.01, -0.025);
    this.santaSwordMount.scale.setScalar(0.76);
    this.santaSwordMount.add(this.santaSword.group);
    this.santaRightHand.add(this.santaSwordMount);

    // ── Ashen Knight FPS Rig ─────────────────────────────────────────────────
    this.knightRig = new THREE.Group();
    this.knightRig.visible = false;
    this.swayGroup.add(this.knightRig);

    this.knightRightHand = new THREE.Group();
    this.knightRightArm = buildKnightFpArm(1);
    this.knightRightHand.add(this.knightRightArm);
    this.knightRig.add(this.knightRightHand);

    this.knightLeftHand = new THREE.Group();
    this.knightLeftArm = buildKnightFpArm(-1);
    this.knightLeftHand.add(this.knightLeftArm);
    this.knightRig.add(this.knightLeftHand);

    this.knightSword = new AshenClaymoreSword(this.scene);
    this.knightSwordMount = new THREE.Group();
    this.knightSwordMount.position.set(-0.015, 0.005, -0.02);
    this.knightSwordMount.scale.setScalar(0.74);
    this.knightSwordMount.add(this.knightSword.group);
    this.knightRightHand.add(this.knightSwordMount);

    this.knightEstus = createEstusFlaskMesh();
    this.knightEstus.position.set(0.015, 0.035, -0.045);
    this.knightEstus.rotation.set(0.2, 0.1, -0.22);
    this.knightEstus.scale.setScalar(1.12);
    this.knightLeftHand.add(this.knightEstus);

    // Animation & inertia state
    this.swayX = 0;
    this.swayY = 0;
    this.strafeTilt = 0;
    this.bobTime = 0;
    this.parryBlend = 0;
    this.rifleBlend = 0;
    this.staffBlend = 0;
    this.hookBlend = 0;
    this.dashBlend = 0;
    this.crouchBlend = 0;
    this.estusBlend = 0;
    this.deflectRecoil = 0;
    this.landingDip = 0;
    this._wasGrounded = true;

    // Smooth current hand transforms (right & left)
    this._rPos = new THREE.Vector3(0.30, -0.26, -0.45);
    this._rRot = new THREE.Euler(0, 0, 0, 'YXZ');
    this._lPos = new THREE.Vector3(-0.27, -0.32, -0.42);
    this._lRot = new THREE.Euler(0, 0, 0, 'YXZ');
    this._sRot = new THREE.Euler(0, Math.PI, 0, 'YXZ');

    // Scratch targets
    this._tRPos = new THREE.Vector3();
    this._tRRot = new THREE.Vector3();
    this._tLPos = new THREE.Vector3();
    this._tLRot = new THREE.Vector3();
    this._tSRot = new THREE.Vector3();
  }

  get activeSword() {
    return this.characterId === 'ashen_knight' ? this.knightSword : this.santaSword;
  }

  setCharacter(characterId) {
    const next = characterId === 'ashen_knight' ? 'ashen_knight' : 'santa';
    if (this.characterId === next) return;
    this.santaSword.resetTrail();
    this.knightSword.resetTrail();
    this.characterId = next;
    this.santaRig.visible = next === 'santa';
    this.knightRig.visible = next === 'ashen_knight';
  }

  setVisible(visible) {
    const next = Boolean(visible);
    if (this.visible === next) return;
    this.visible = next;
    this.root.visible = next;
    if (!next) {
      this.santaSword.resetTrail();
      this.knightSword.resetTrail();
      this.knightEstus.visible = false;
    }
  }

  addLookSway(dx, dy) {
    if (!this.visible) return;
    this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 0.00024, -0.055, 0.055);
    this.swayY = THREE.MathUtils.clamp(this.swayY + dy * 0.00020, -0.042, 0.042);
  }

  snapParryPose() {
    this.parryBlend = 0.85;
  }

  triggerParryFlash() {
    this.activeSword.triggerParryFlash();
  }

  fadeParryFlash() {
    this.activeSword.fadeParryFlash();
  }

  triggerSekiroDeflect() {
    this.deflectRecoil = 1.0;
    this.activeSword.triggerSekiroDeflect();
  }

  resetTrail() {
    this.santaSword.resetTrail();
    this.knightSword.resetTrail();
  }

  getMuzzleWorldPos(target = new THREE.Vector3()) {
    this.camera.updateMatrixWorld(true);
    return this.activeSword.getMuzzleWorldPos(target);
  }

  getUCrookWorldPos(target = new THREE.Vector3()) {
    this.camera.updateMatrixWorld(true);
    return this.activeSword.getUCrookWorldPos(target);
  }

  update(playerState, hookState, dt, elapsedTime, rawDt = dt) {
    if (!this.visible) {
      this.santaSword.updateEffects(false, false, dt, this.camera, rawDt);
      this.knightSword.updateEffects(false, false, dt, this.camera, rawDt);
      return;
    }

    const isKnight = this.characterId === 'ashen_knight';
    const mode = isKnight ? 1 : playerState.weaponMode;
    const isHookActive = Boolean(!isKnight && hookState?.isActive);
    const isRifle = mode === 2 && !isHookActive;
    const isStaff = mode === 3 && !isHookActive;
    const isParrying = Boolean(playerState.isParrying && mode === 1 && !isHookActive);
    const isDrinkingEstus = Boolean(isKnight && playerState.isDrinkingEstus);

    // Detect landing dip
    if (!this._wasGrounded && playerState.isGrounded) {
      this.landingDip = 0.052;
    }
    this._wasGrounded = Boolean(playerState.isGrounded);
    this.landingDip = damp(this.landingDip, 0, 12, rawDt);

    // Smooth inertia, sway & stance blends
    this.swayX = damp(this.swayX, 0, 12, rawDt);
    this.swayY = damp(this.swayY, 0, 12, rawDt);
    this.strafeTilt = damp(this.strafeTilt, -(playerState.localMoveX || 0) * 0.055, 10, rawDt);
    this.parryBlend = damp(this.parryBlend, isParrying ? 1 : 0, isParrying ? 34 : 18, rawDt);
    this.rifleBlend = damp(this.rifleBlend, isRifle ? 1 : 0, 14, rawDt);
    this.staffBlend = damp(this.staffBlend, isStaff ? 1 : 0, 14, rawDt);
    this.hookBlend = damp(this.hookBlend, isHookActive ? 1 : 0, 18, rawDt);
    this.dashBlend = damp(this.dashBlend, playerState.isDashing ? 1 : 0, 18, rawDt);
    this.crouchBlend = damp(this.crouchBlend, playerState.isCrouching ? 1 : 0, 12, rawDt);
    this.estusBlend = damp(this.estusBlend, isDrinkingEstus ? 1 : 0, 14, rawDt);
    this.deflectRecoil = damp(this.deflectRecoil, 0, 14, rawDt);

    // Locomotion figure-8 walk/sprint bob
    const speedRatio = playerState.isGrounded
      ? THREE.MathUtils.clamp(playerState.horizontalSpeed / 5.4, 0, 1.6)
      : 0;
    if (speedRatio > 0.06) {
      this.bobTime += dt * (7.2 + (playerState.isSprinting ? 3.2 : 0));
    }
    const bobScale = (1.0 - this.rifleBlend * 0.72) * (1.0 - this.parryBlend * 0.65);
    const bobX = Math.cos(this.bobTime) * 0.016 * speedRatio * bobScale;
    const bobY = Math.abs(Math.sin(this.bobTime)) * -0.018 * speedRatio * bobScale;
    const breathY = Math.sin(elapsedTime * 1.85) * 0.0055 * (1.0 - this.rifleBlend * 0.5);

    this.swayGroup.position.set(
      this.swayX + bobX,
      this.swayY + bobY + breathY - this.landingDip - this.crouchBlend * 0.032 - this.dashBlend * 0.045,
      this.dashBlend * 0.06
    );
    this.swayGroup.rotation.set(
      this.swayY * 1.4 - this.dashBlend * 0.08,
      this.swayX * 1.6,
      this.strafeTilt - this.swayX * 1.2
    );

    // ── Base Idle Sword Stance (Dynamic Two-Handed Souls-FPS Readiness) ──────
    if (isKnight) {
      // Heavy Ashen Claymore held forward-right, angled across upper-left; left armored gauntlet poised to brace hilt
      this._tRPos.set(0.28, -0.27, -0.44);
      this._tRRot.set(0.18, -0.28, 0.24);
      this._tSRot.set(-0.34, Math.PI - 0.14, 0.34);

      this._tLPos.set(-0.22, -0.34, -0.40);
      this._tLRot.set(0.24, 0.42, -0.22);
    } else {
      // Noel Sword Cane held crisp right-foreground; left gloved hand lower-left ready for parry/hook
      this._tRPos.set(0.29, -0.25, -0.44);
      this._tRRot.set(0.16, -0.24, 0.22);
      this._tSRot.set(-0.38, Math.PI - 0.12, 0.30);

      this._tLPos.set(-0.28, -0.33, -0.42);
      this._tLRot.set(0.22, 0.34, -0.18);
    }

    // ── Mode 2: Candy Rifle Stance (Santa) ───────────────────────────────────
    if (this.rifleBlend > 0.005) {
      const recoil = playerState.rifleRecoil || 0;
      const b = this.rifleBlend;
      this._tRPos.lerp(new THREE.Vector3(0.17, -0.19, -0.34 + recoil * 0.085), b);
      this._tRRot.lerp(new THREE.Vector3(0.06 + recoil * 0.14, 0.03, 0.02), b);
      // Point Candy Cane straight down -Z barrel
      this._tSRot.lerp(new THREE.Vector3(-Math.PI * 0.5 + recoil * 0.12, Math.PI, 0), b);

      // Left hand cradles front candy barrel
      this._tLPos.lerp(new THREE.Vector3(0.06, -0.23, -0.58 + recoil * 0.075), b);
      this._tLRot.lerp(new THREE.Vector3(0.18, 0.48, -0.45), b);
    }

    // ── Mode 3: Santa Staff Stance (Elves / Snow Orb Shield) ─────────────────
    if (this.staffBlend > 0.005) {
      const b = this.staffBlend;
      const ch = playerState.isStaffChanneling ? 1 : 0;
      const sh = playerState.isShieldActive ? 1 : 0;
      const pulse = Math.sin(elapsedTime * 7.5) * 0.015 * (ch || sh);

      this._tRPos.lerp(new THREE.Vector3(0.27, -0.28 + ch * 0.05 + pulse, -0.48 - ch * 0.05), b);
      this._tRRot.lerp(new THREE.Vector3(0.12 + ch * 0.14, -0.14, 0.06), b);
      // Flip cane upside-down so U-crook sits at the top crown!
      this._tSRot.lerp(new THREE.Vector3(Math.PI - 0.18 - ch * 0.18, 0.2, 0.05), b);

      // Left hand channels frost / elf magic forward
      this._tLPos.lerp(
        new THREE.Vector3(-0.22 + (ch + sh) * 0.05, -0.26 + (ch + sh) * 0.09 + pulse, -0.46 - (ch + sh) * 0.08),
        b
      );
      this._tLRot.lerp(new THREE.Vector3(0.32 + (ch + sh) * 0.35, 0.28, -0.12 - sh * 0.35), b);
    }

    // ── F-Key Candy Cane Hook Stance (Santa) ─────────────────────────────────
    if (this.hookBlend > 0.005) {
      const b = this.hookBlend;
      const charge = hookState?.isCharging ? hookState.chargeRatio || 0 : 0;
      this._tRPos.lerp(new THREE.Vector3(0.22, -0.22 - charge * 0.04, -0.52 + charge * 0.12), b);
      this._tRRot.lerp(new THREE.Vector3(0.14 + charge * 0.24, -0.08, 0.08), b);
      this._tSRot.lerp(new THREE.Vector3(-Math.PI * 0.44, Math.PI, 0), b);

      this._tLPos.lerp(new THREE.Vector3(-0.18, -0.26, -0.48 - charge * 0.06), b);
      this._tLRot.lerp(new THREE.Vector3(0.36, 0.38, -0.24), b);
    }

    // ── Mode 1: 3-Hit Souls Melee Combo Arcs ─────────────────────────────────
    const isAttacking = Boolean(playerState.isAttacking && mode === 1 && !isHookActive);
    if (isAttacking) {
      const p = THREE.MathUtils.clamp(playerState.attackProgress || 0, 0, 1);
      const step = playerState.attackComboStep || 1;
      // Sharp fast strike curve: quick windup (0..0.22), explosive cleave (0.22..0.56), smooth follow-through/return (0.56..1.0)
      const windup = THREE.MathUtils.smoothstep(p, 0.0, 0.22);
      const swing = THREE.MathUtils.smoothstep(p, 0.18, 0.56);
      const recover = THREE.MathUtils.smoothstep(p, 0.62, 1.0);
      const env = 1.0 - recover;

      if (step === 1) {
        // Combo 1: Right-to-Left Diagonal Cleave across center screen
        const rPosWind = new THREE.Vector3(0.46, -0.10, -0.36);
        const rPosEnd = new THREE.Vector3(-0.34, -0.34, -0.52);
        const pos = rPosWind.clone().lerp(rPosEnd, swing);
        this._tRPos.lerp(pos, windup * env);

        const rRotWind = new THREE.Vector3(0.28, -0.68, -0.52);
        const rRotEnd = new THREE.Vector3(-0.46, 0.96, 1.12);
        const rot = rRotWind.clone().lerp(rRotEnd, swing);
        this._tRRot.lerp(rot, windup * env);

        const sRotWind = new THREE.Vector3(-0.22, Math.PI, -0.28);
        const sRotEnd = new THREE.Vector3(-1.18, Math.PI, 0.72);
        const sRot = sRotWind.clone().lerp(sRotEnd, swing);
        this._tSRot.lerp(sRot, windup * env);

        // Left off-hand counter-balances during slash
        const lPos = new THREE.Vector3(-0.34, -0.36, -0.38).lerp(
          new THREE.Vector3(-0.16, -0.32, -0.46),
          swing
        );
        this._tLPos.lerp(lPos, windup * env);
      } else if (step === 2) {
        // Combo 2: Left-to-Right Rising Backhand Cleave
        const rPosWind = new THREE.Vector3(-0.30, -0.30, -0.40);
        const rPosEnd = new THREE.Vector3(0.44, -0.12, -0.52);
        const pos = rPosWind.clone().lerp(rPosEnd, swing);
        this._tRPos.lerp(pos, windup * env);

        const rRotWind = new THREE.Vector3(-0.32, 0.92, 1.18);
        const rRotEnd = new THREE.Vector3(0.22, -0.82, -0.78);
        const rot = rRotWind.clone().lerp(rRotEnd, swing);
        this._tRRot.lerp(rot, windup * env);

        const sRotWind = new THREE.Vector3(-1.05, Math.PI, 0.65);
        const sRotEnd = new THREE.Vector3(-0.92, Math.PI, -0.85);
        const sRot = sRotWind.clone().lerp(sRotEnd, swing);
        this._tSRot.lerp(sRot, windup * env);

        const lPos = new THREE.Vector3(-0.14, -0.30, -0.46).lerp(
          new THREE.Vector3(-0.34, -0.36, -0.36),
          swing
        );
        this._tLPos.lerp(lPos, windup * env);
      } else {
        // Combo 3: Heavy Two-Handed Overhead Slam Finisher
        const rPosWind = new THREE.Vector3(0.14, 0.16, -0.34);
        const rPosEnd = new THREE.Vector3(-0.08, -0.44, -0.58);
        const pos = rPosWind.clone().lerp(rPosEnd, swing);
        this._tRPos.lerp(pos, windup * env);

        const rRotWind = new THREE.Vector3(0.88, -0.14, 0.10);
        const rRotEnd = new THREE.Vector3(-1.05, 0.28, 0.34);
        const rot = rRotWind.clone().lerp(rRotEnd, swing);
        this._tRRot.lerp(rot, windup * env);

        const sRotWind = new THREE.Vector3(0.12, Math.PI, 0.08);
        const sRotEnd = new THREE.Vector3(-1.38, Math.PI, 0.18);
        const sRot = sRotWind.clone().lerp(sRotEnd, swing);
        this._tSRot.lerp(sRot, windup * env);

        // Both hands drive the heavy overhead slam together
        const lPos = new THREE.Vector3(-0.04, 0.08, -0.36).lerp(
          new THREE.Vector3(-0.20, -0.46, -0.52),
          swing
        );
        this._tLPos.lerp(lPos, windup * env);
        this._tLRot.lerp(new THREE.Vector3(0.65 - swing * 1.4, 0.35, -0.2), windup * env);
      }
    }

    // ── Sekiro Parry Guard (RMB) + Crisp Deflect Recoil ──────────────────────
    if (this.parryBlend > 0.005 || this.deflectRecoil > 0.005) {
      const pb = this.parryBlend;
      const kick = this.deflectRecoil;
      // Bring blade diagonally up-across center screen, left hand reinforcing the guard
      this._tRPos.lerp(new THREE.Vector3(0.18 + kick * 0.04, -0.15 - kick * 0.03, -0.37 + kick * 0.07), pb);
      this._tRRot.lerp(new THREE.Vector3(0.24 - kick * 0.18, 0.34, 0.92 + kick * 0.22), pb);
      this._tSRot.lerp(new THREE.Vector3(-0.18, Math.PI, 0.42), pb);

      this._tLPos.lerp(new THREE.Vector3(-0.11, -0.22 - kick * 0.02, -0.38 + kick * 0.05), pb);
      this._tLRot.lerp(new THREE.Vector3(0.42, 0.56, -0.42), pb);
    }

    // ── Ashen Knight Estus Flask Drink Animation (F) ─────────────────────────
    if (isKnight) {
      this.knightEstus.visible = this.estusBlend > 0.04;
      if (this.estusBlend > 0.005) {
        const p = playerState.estusDrinkProgress || 0;
        const raise = THREE.MathUtils.smoothstep(p, 0.0, 0.28);
        const tilt = THREE.MathUtils.smoothstep(p, 0.24, 0.52) * (1.0 - THREE.MathUtils.smoothstep(p, 0.72, 1.0));
        const b = this.estusBlend;

        // Right arm lowers Claymore out of the center while drinking
        this._tRPos.lerp(new THREE.Vector3(0.36, -0.42, -0.42), b);
        this._tRRot.lerp(new THREE.Vector3(-0.28, -0.22, 0.35), b);

        // Left gauntlet raises glowing Estus Flask up to mouth & tilts
        this._tLPos.lerp(
          new THREE.Vector3(-0.08, -0.22 + raise * 0.16, -0.36 + tilt * 0.08),
          b
        );
        this._tLRot.lerp(
          new THREE.Vector3(0.35 + tilt * 0.65, 0.25, -0.15 - tilt * 0.52),
          b
        );
      }
    } else {
      this.knightEstus.visible = false;
    }

    // Apply fast responsive damping (near-instant during melee combo & parry so hits feel razor sharp)
    const poseLambda = isAttacking || isParrying ? 42 : 20;
    this._rPos.x = damp(this._rPos.x, this._tRPos.x, poseLambda, rawDt);
    this._rPos.y = damp(this._rPos.y, this._tRPos.y, poseLambda, rawDt);
    this._rPos.z = damp(this._rPos.z, this._tRPos.z, poseLambda, rawDt);

    this._rRot.x = damp(this._rRot.x, this._tRRot.x, poseLambda, rawDt);
    this._rRot.y = damp(this._rRot.y, this._tRRot.y, poseLambda, rawDt);
    this._rRot.z = damp(this._rRot.z, this._tRRot.z, poseLambda, rawDt);

    this._lPos.x = damp(this._lPos.x, this._tLPos.x, poseLambda, rawDt);
    this._lPos.y = damp(this._lPos.y, this._tLPos.y, poseLambda, rawDt);
    this._lPos.z = damp(this._lPos.z, this._tLPos.z, poseLambda, rawDt);

    this._lRot.x = damp(this._lRot.x, this._tLRot.x, poseLambda, rawDt);
    this._lRot.y = damp(this._lRot.y, this._tLRot.y, poseLambda, rawDt);
    this._lRot.z = damp(this._lRot.z, this._tLRot.z, poseLambda, rawDt);

    this._sRot.x = damp(this._sRot.x, this._tSRot.x, poseLambda, rawDt);
    this._sRot.y = damp(this._sRot.y, this._tSRot.y, poseLambda, rawDt);
    this._sRot.z = damp(this._sRot.z, this._tSRot.z, poseLambda, rawDt);

    if (isKnight) {
      this.knightRightHand.position.copy(this._rPos);
      this.knightRightHand.rotation.copy(this._rRot);
      this.knightLeftHand.position.copy(this._lPos);
      this.knightLeftHand.rotation.copy(this._lRot);
      this.knightSwordMount.rotation.copy(this._sRot);
    } else {
      this.santaRightHand.position.copy(this._rPos);
      this.santaRightHand.rotation.copy(this._rRot);
      this.santaLeftHand.position.copy(this._lPos);
      this.santaLeftHand.rotation.copy(this._lRot);
      this.santaSwordMount.rotation.copy(this._sRot);
    }

    // Update world matrices before emitting world-space slash ribbon trails & parry glints
    this.camera.updateMatrixWorld(true);
    const emitTrail = Boolean(isAttacking && playerState.attackIsHitWindow);
    this.activeSword.updateEffects(emitTrail, Boolean(playerState.attackIsFinisher), dt, this.camera, rawDt);
  }
}
