import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import TUNING_DEFAULTS from '../config/tuning.json';

const MODEL_URL = '/models/grinch_boss.glb';
// Royal purple fur palette override (linear RGB) applied to Grinch's 4 fur/skin materials
const GRINCH_FUR_COLORS = {
  Mat_FurGreen: [0.24, 0.042, 0.52],
  Mat_FurLime: [0.42, 0.11, 0.76],
  Mat_FurMossDark: [0.095, 0.018, 0.21],
  Mat_EyeSocketDark: [0.042, 0.008, 0.09]
};
const JUMP_LANDING_BASE_RADIUS = 5.5; // Expanded AoE radius (previously 4.0) for Move 2 jump attack
const JUMP_RING_FILL_RINGS = 6;
const JUMP_RING_SEGS = 44;
const SLAM_CONE_BASE_RADIUS = 14.8; // 2x range (previously 7.4) for Move 4 120-degree frontal slam cone
const SLAM_CONE_HALF_ANGLE = Math.PI / 3; // +/-60 deg => 120-degree frontal cone
const SLAM_CONE_RINGS = 8;
const SLAM_CONE_SEGS = 36;
const SLAM_EDGE_SEGS = 10;

function createPolarGridGeometry(rings, segs) {
  const vertCount = (rings + 1) * (segs + 1);
  const positions = new Float32Array(vertCount * 3);
  const indices = [];
  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = (r + 1) * stride + s;
      const c = (r + 1) * stride + s + 1;
      const d = r * stride + s + 1;
      indices.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth01(v) {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(v) {
  const t = clamp01(v);
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(v) {
  const t = clamp01(v);
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) * 0.5;
}

function easeOutBack(v, overshoot = 1.35) {
  const t = clamp01(v) - 1;
  return 1 + (overshoot + 1) * t * t * t + overshoot * t * t;
}

function lerp3(a, b, t, out) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
  return out;
}

function createBossShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size * 0.46);
  grad.addColorStop(0.0, 'rgba(6, 10, 18, 0.62)');
  grad.addColorStop(0.55, 'rgba(6, 10, 18, 0.28)');
  grad.addColorStop(1.0, 'rgba(6, 10, 18, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createEyeHaloTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.56)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

let NEXT_MONSTER_ID = 1;

export class GreenMonster {
  constructor(scene, templateGltf, shadowTexture, eyeHaloTexture, options = {}) {
    this.id = NEXT_MONSTER_ID++;
    this.scene = scene;

    this.label = options.label ?? 'GRINCH';
    this.tier = options.tier ?? 1;
    this.scale = options.scale ?? 1.0;
    this.maxHp = options.maxHp ?? 666;
    this.hp = this.maxHp;
    this.moveSpeed = options.moveSpeed ?? 5.4;

    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.airOffsetY = 0;

    // Organic weave state for slow stalk walking
    this.weavePhase = Math.random() * Math.PI * 2;
    this.weaveFreq = 0.8 + Math.random() * 0.5;
    this.weaveBias = 0;
    this.weaveTargetBias = (Math.random() - 0.5) * 0.45;
    this.weaveTimer = 1.4;

    // 8-Move Grinch Boss AI State Machine:
    // 'roar' | 'idle' | 'move_walk' | 'move_backdash' |
    // 'move1_combo' | 'move2_jump' | 'move3_dash' | 'move4_slam' | 'move5_grab' |
    // 'move_heal' | 'stunned' | 'stagger' | 'dead'
    this.state = 'roar';
    this.subPhase = 'main';
    this.stateTimer = 0;
    this.decisionCooldown = 0.35;
    this.lastHitAttackId = -1;
    this.hitFlashTimer = 0;
    this.stepAccum = 0;
    this.deadTimer = 0;
    this.killReported = false;
    this.isRemoved = false;

    // Move-specific tracking
    this.activePrompt = null; // 'heavy' | 'unparryable' | 'grab' | 'heal' | null
    this.promptProgress = 0; // 0..1 linear ramp from attack prompt start to strike/snatch moment
    this.grabPromptElapsed = 0;
    this.comboStep = 1; // 1 (right basic 20) -> 2 (left basic 20) -> 3 (both heavy 40 unrollable)
    this.comboParryCount = 0;
    this.attackDidHit = false;
    this.attackDidWhoosh = false;

    this.jumpStartPos = new THREE.Vector3();
    this.jumpTargetPos = new THREE.Vector3();

    this.dashChainCount = 0;
    this.dashDir = new THREE.Vector3(0, 0, 1);
    this.dashAttackLocked = false; // Must pick another move after finishing Move 3 before picking Move 3 again!

    // Move 5 Grab Attack tracking
    this.grabAttackLocked = false; // Prevent back-to-back consecutive grab loops
    this.grabbedPlayer = null;
    this.grabRolledByPlayer = false;
    this.grabThrowDir = new THREE.Vector3(0, 0, 1);
    this.grabThrowReleased = false;

    this.walkMinDuration = 3.0;
    this.backDashDir = new THREE.Vector3(0, 0, -1);

    // Burst damage tracker (increases Move 2 Backward Dash likelihood on rapid damage!)
    this.recentDamageLog = []; // [{ time, amount }]

    // Healing Move tracker: requires <50% HP, Santa not in melee, >= 3 distinct moves selected before
    this.distinctMovesSinceHeal = new Set();
    this.healTargetDeer = null;
    this.grabbedDeer = null;

    this.root = new THREE.Group();
    this.root.name = `GrinchBoss-${this.id}`;
    this.scene.add(this.root);

    this.model = SkeletonUtils.clone(templateGltf.scene);
    this.model.scale.setScalar(this.scale);

    this.flashMaterials = [];
    this.bones = {};
    this._boneList = [];
    this._baseBoneQuats = {};
    this._basePelvisPos = new THREE.Vector3();
    this._hasBasePose = false;
    this._fromBoneQuats = {};
    this._prevBoneQuats = {};
    this._fromPelvisPos = new THREE.Vector3();
    this._prevPelvisPos = new THREE.Vector3();
    this._hasPrevPose = false;
    this._lastPoseKey = '';
    this._poseBlendTime = 0;
    this._poseBlendDur = 0;
    this.staggerDuration = 0.85;
    this.vfxApexFired = false;
    this.vfxDustAccum = 0;
    this.vfxTrailAccum = 0;

    this.model.traverse((obj) => {
      if (obj.isBone) {
        this.bones[obj.name] = obj;
        this._boneList.push(obj);
        this._baseBoneQuats[obj.name] = obj.quaternion.clone();
        this._fromBoneQuats[obj.name] = new THREE.Quaternion();
        this._prevBoneQuats[obj.name] = new THREE.Quaternion();
      }
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;

        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => this._cloneMat(m));
        } else if (obj.material) {
          obj.material = this._cloneMat(obj.material);
        }
      }
    });
    this.root.add(this.model);

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    this.activeActionName = null;
    for (const clip of templateGltf.animations || []) {
      const action = this.mixer.clipAction(clip);
      this.actions[clip.name] = action;
    }

    // Contact shadow on snow floor
    const sGeo = new THREE.PlaneGeometry(3.2, 3.2);
    sGeo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.shadow = new THREE.Mesh(sGeo, this.shadowMat);
    this.shadow.renderOrder = 1;
    this.scene.add(this.shadow);

    // Glowing fiery amber eye halo (parented directly to Head bone so it tracks crouches & rears!)
    this.baseEyeColor = new THREE.Color(this.tier >= 2 ? 0xff4818 : 0xff9b24);
    this.eyeHaloMat = new THREE.SpriteMaterial({
      map: eyeHaloTexture,
      color: this.baseEyeColor.clone(),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.eyeHalo = new THREE.Sprite(this.eyeHaloMat);
    if (this.bones.Head) {
      this.eyeHalo.position.set(0, 0.14, 0.34);
      this.eyeHalo.scale.setScalar(1.05);
      this.bones.Head.add(this.eyeHalo);
      this._eyeHaloOnHead = true;
    } else {
      this.eyeHalo.position.set(0, 3.05 * this.scale, 0.52 * this.scale);
      this.eyeHalo.scale.setScalar(1.05 * this.scale);
      this.root.add(this.eyeHalo);
      this._eyeHaloOnHead = false;
    }

    // Subtle additive claw-glow halos attached to HandR & HandL for crisp wind-up telegraphing!
    this.handHaloMatR = new THREE.SpriteMaterial({
      map: eyeHaloTexture,
      color: 0xffaa2b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.handHaloR = new THREE.Sprite(this.handHaloMatR);
    this.handHaloR.visible = false;
    this.handHaloR.position.set(0, 0.32, 0);
    this.handHaloR.scale.setScalar(1.1);
    if (this.bones.HandR) this.bones.HandR.add(this.handHaloR);

    this.handHaloMatL = new THREE.SpriteMaterial({
      map: eyeHaloTexture,
      color: 0xffaa2b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.handHaloL = new THREE.Sprite(this.handHaloMatL);
    this.handHaloL.visible = false;
    this.handHaloL.position.set(0, 0.32, 0);
    this.handHaloL.scale.setScalar(1.1);
    if (this.bones.HandL) this.bones.HandL.add(this.handHaloL);

    // 3D Orbiting Golden Stun Stars Ring (visible during 4.0s all-3-parried stun!)
    this.stunStarsGroup = new THREE.Group();
    this.stunStarsGroup.position.set(0, 3.65 * this.scale, 0);
    this.stunStarsGroup.visible = false;
    const starGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.matStunStar = new THREE.MeshBasicMaterial({ color: 0xffe04a });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const st = new THREE.Mesh(starGeo, this.matStunStar);
      st.position.set(Math.cos(a) * 0.82, 0, Math.sin(a) * 0.82);
      this.stunStarsGroup.add(st);
    }
    this.root.add(this.stunStarsGroup);

    // 3D Terrain-Conforming Floor Landing Ring (#e3eb00 ring for Move 2 Jump Attack!)
    this.groundRingGroup = new THREE.Group();
    this.groundRingGroup.visible = false;
    this.matLandingOuter = new THREE.MeshBasicMaterial({
      color: 0xe3eb00,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.matLandingFill = new THREE.MeshBasicMaterial({
      color: 0xc8d400,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.groundOuterGeo = createPolarGridGeometry(1, JUMP_RING_SEGS);
    this.groundFillGeo = createPolarGridGeometry(JUMP_RING_FILL_RINGS, JUMP_RING_SEGS);
    this.groundRingGeos = [this.groundOuterGeo, this.groundFillGeo];

    const outerRing = new THREE.Mesh(this.groundOuterGeo, this.matLandingOuter);
    const fillDisk = new THREE.Mesh(this.groundFillGeo, this.matLandingFill);
    outerRing.frustumCulled = false;
    fillDisk.frustumCulled = false;

    this.groundRingGroup.add(outerRing, fillDisk);
    this.groundRingGroup.renderOrder = 3;
    this.scene.add(this.groundRingGroup);

    // 3D 120-Degree Terrain-Conforming Frontal Slam Cone Telegraph (Move 4: 1.2s wind-up, +/-60 deg around +Z!)
    this.slamConeGroup = new THREE.Group();
    this.slamConeGroup.visible = false;

    this.matSlamConeBorder = new THREE.MeshBasicMaterial({
      color: 0xff8c24,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.matSlamConeBase = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.matSlamConeFill = new THREE.MeshBasicMaterial({
      color: 0xff3b18,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    this.slamBaseGeo = createPolarGridGeometry(SLAM_CONE_RINGS, SLAM_CONE_SEGS);
    this.slamFillGeo = createPolarGridGeometry(SLAM_CONE_RINGS, SLAM_CONE_SEGS);
    this.slamArcGeo = createPolarGridGeometry(1, SLAM_CONE_SEGS);
    this.slamLeftEdgeGeo = createPolarGridGeometry(SLAM_EDGE_SEGS, 1);
    this.slamRightEdgeGeo = createPolarGridGeometry(SLAM_EDGE_SEGS, 1);
    this.slamConeGeos = [
      this.slamBaseGeo,
      this.slamFillGeo,
      this.slamArcGeo,
      this.slamLeftEdgeGeo,
      this.slamRightEdgeGeo
    ];

    const baseSectorMesh = new THREE.Mesh(this.slamBaseGeo, this.matSlamConeBase);
    const outerArcMesh = new THREE.Mesh(this.slamArcGeo, this.matSlamConeBorder);
    const leftEdge = new THREE.Mesh(this.slamLeftEdgeGeo, this.matSlamConeBorder);
    const rightEdge = new THREE.Mesh(this.slamRightEdgeGeo, this.matSlamConeBorder);
    this.slamConeFillMesh = new THREE.Mesh(this.slamFillGeo, this.matSlamConeFill);

    for (const m of [baseSectorMesh, outerArcMesh, leftEdge, rightEdge, this.slamConeFillMesh]) {
      m.frustumCulled = false;
    }

    this.slamConeGroup.add(baseSectorMesh, outerArcMesh, leftEdge, rightEdge, this.slamConeFillMesh);
    this.slamConeGroup.renderOrder = 3;
    this.scene.add(this.slamConeGroup);

    this.playClip('Roar', { loop: false, fade: 0.05 });
  }

  updateGroundRing(terrain, centerPos, radius) {
    const cx = centerPos.x;
    const cz = centerPos.z;
    const sampleFloor = (wx, wz) =>
      terrain.getFloorHeightAt ? terrain.getFloorHeightAt(wx, wz) : terrain.getHeightAt(wx, wz);
    const rawCenterY = sampleFloor(cx, cz);
    const baseY = rawCenterY > -10 ? rawCenterY : centerPos.y;

    const sampleLocalY = (lx, lz, yOff) => {
      const rawY = sampleFloor(cx + lx, cz + lz);
      return (rawY > -10 ? rawY : baseY) + yOff;
    };

    const innerR = Math.max(0.1, radius * 0.85);

    const writeAnnulus = (geo, minR, maxR, rings, yOff) => {
      const attr = geo.attributes.position;
      const arr = attr.array;
      let idx = 0;
      for (let r = 0; r <= rings; r++) {
        const rad = minR + (maxR - minR) * (r / rings);
        for (let s = 0; s <= JUMP_RING_SEGS; s++) {
          const theta = (s / JUMP_RING_SEGS) * Math.PI * 2;
          const lx = Math.cos(theta) * rad;
          const lz = Math.sin(theta) * rad;
          arr[idx++] = lx;
          arr[idx++] = sampleLocalY(lx, lz, yOff);
          arr[idx++] = lz;
        }
      }
      attr.needsUpdate = true;
    };

    writeAnnulus(this.groundFillGeo, 0, innerR, JUMP_RING_FILL_RINGS, 0.08);
    writeAnnulus(this.groundOuterGeo, innerR, radius, 1, 0.11);

    this.groundRingGroup.visible = true;
    this.groundRingGroup.position.set(cx, 0, cz);
    this.groundRingGroup.scale.setScalar(1);
  }

  updateSlamCone(terrain, radius, chargeRatio) {
    const px = this.position.x;
    const pz = this.position.z;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const sampleFloor = (wx, wz) =>
      terrain.getFloorHeightAt ? terrain.getFloorHeightAt(wx, wz) : terrain.getHeightAt(wx, wz);
    const rawCenterY = sampleFloor(px, pz);
    const coneBaseY = rawCenterY > -10 ? rawCenterY : this.position.y;

    const sampleLocalY = (lx, lz, yOff) => {
      const wx = px + lx * cosY + lz * sinY;
      const wz = pz - lx * sinY + lz * cosY;
      const rawY = sampleFloor(wx, wz);
      return (rawY > -10 ? rawY : coneBaseY) + yOff;
    };

    const borderW = Math.min(radius * 0.12, 0.52 * this.scale);
    const edgeHalfW = Math.min(radius * 0.04, 0.14 * this.scale);
    const fillRadius = (0.12 + 0.88 * chargeRatio) * Math.max(0.2, radius - borderW * 0.85);

    const writeSector = (geo, minR, maxR, rings, yOff) => {
      const attr = geo.attributes.position;
      const arr = attr.array;
      let idx = 0;
      for (let r = 0; r <= rings; r++) {
        const rad = minR + (maxR - minR) * (r / rings);
        for (let s = 0; s <= SLAM_CONE_SEGS; s++) {
          const alpha = -SLAM_CONE_HALF_ANGLE + (2 * SLAM_CONE_HALF_ANGLE) * (s / SLAM_CONE_SEGS);
          const lx = rad * Math.sin(alpha);
          const lz = rad * Math.cos(alpha);
          arr[idx++] = lx;
          arr[idx++] = sampleLocalY(lx, lz, yOff);
          arr[idx++] = lz;
        }
      }
      attr.needsUpdate = true;
    };

    const writeEdge = (geo, alpha, yOff) => {
      const attr = geo.attributes.position;
      const arr = attr.array;
      const dirX = Math.sin(alpha);
      const dirZ = Math.cos(alpha);
      const perpX = Math.cos(alpha) * edgeHalfW;
      const perpZ = -Math.sin(alpha) * edgeHalfW;
      let idx = 0;
      for (let r = 0; r <= SLAM_EDGE_SEGS; r++) {
        const rad = radius * (r / SLAM_EDGE_SEGS);
        const cx = dirX * rad;
        const cz = dirZ * rad;
        const lx0 = cx - perpX;
        const lz0 = cz - perpZ;
        arr[idx++] = lx0;
        arr[idx++] = sampleLocalY(lx0, lz0, yOff);
        arr[idx++] = lz0;
        const lx1 = cx + perpX;
        const lz1 = cz + perpZ;
        arr[idx++] = lx1;
        arr[idx++] = sampleLocalY(lx1, lz1, yOff);
        arr[idx++] = lz1;
      }
      attr.needsUpdate = true;
    };

    writeSector(this.slamBaseGeo, 0, radius, SLAM_CONE_RINGS, 0.08);
    writeSector(this.slamFillGeo, 0, fillRadius, SLAM_CONE_RINGS, 0.11);
    writeSector(this.slamArcGeo, Math.max(0.1, radius - borderW), radius, 1, 0.13);
    writeEdge(this.slamLeftEdgeGeo, SLAM_CONE_HALF_ANGLE, 0.13);
    writeEdge(this.slamRightEdgeGeo, -SLAM_CONE_HALF_ANGLE, 0.13);

    this.slamConeGroup.visible = true;
    this.slamConeGroup.position.set(px, 0, pz);
    this.slamConeGroup.rotation.set(0, this.yaw, 0);
    this.slamConeGroup.scale.setScalar(1);
    this.matSlamConeFill.opacity = 0.26 + 0.36 * chargeRatio;
  }

  _cloneMat(srcMat) {
    const cloned = srcMat.clone();
    const purpleRgb = GRINCH_FUR_COLORS[cloned.name];
    if (purpleRgb && cloned.color) {
      cloned.color.setRGB(purpleRgb[0], purpleRgb[1], purpleRgb[2], THREE.LinearSRGBColorSpace);
    }
    const isEmissiveProp =
      cloned.name?.includes('EyeGlow') ||
      cloned.name?.includes('Pupil') ||
      cloned.name?.includes('FrostIce');
    if (!isEmissiveProp && cloned.emissive) {
      cloned.userData.baseEmissive = cloned.emissive.clone();
      this.flashMaterials.push(cloned);
    }
    return cloned;
  }

  setScale(newScale) {
    this.scale = newScale;
    this.model.scale.setScalar(newScale);
    if (!this._eyeHaloOnHead) {
      this.eyeHalo.position.set(0, 3.05 * newScale, 0.52 * newScale);
      this.eyeHalo.scale.setScalar(1.35 * newScale);
    }
    this.stunStarsGroup.position.set(0, 3.65 * newScale, 0);
  }

  getBoneWorldPos(name, target = new THREE.Vector3()) {
    const bone = this.bones[name];
    if (bone) {
      return bone.getWorldPosition(target);
    }
    return this.getCenterWorldPos(target);
  }

  playClip(name, { loop = true, fade = 0.18, timeScale = 1.0 } = {}) {
    const next = this.actions[name];
    if (!next) return;
    if (this.activeActionName === name && loop) {
      next.timeScale = timeScale;
      return;
    }

    const prev = this.activeActionName ? this.actions[this.activeActionName] : null;
    next.reset();
    next.timeScale = timeScale;
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.play();

    if (prev && prev !== next) {
      prev.crossFadeTo(next, fade, false);
    }
    this.activeActionName = name;
  }

  getCenterWorldPos(target = new THREE.Vector3()) {
    return target.set(
      this.position.x,
      this.position.y + this.airOffsetY + 1.95 * this.scale,
      this.position.z
    );
  }

  getHeadWorldPos(target = new THREE.Vector3()) {
    return target.set(
      this.position.x,
      this.position.y + this.airOffsetY + 4.15 * this.scale,
      this.position.z
    );
  }

  getRecentDamage(now) {
    let sum = 0;
    for (let i = this.recentDamageLog.length - 1; i >= 0; i--) {
      if (now - this.recentDamageLog[i].time > 3.0) {
        this.recentDamageLog.splice(i, 1);
      } else {
        sum += this.recentDamageLog[i].amount;
      }
    }
    return sum;
  }

  releaseGrabbedDeer() {
    if (this.grabbedDeer) {
      if (this.grabbedDeer.state === 'grinch_grabbed') {
        this.grabbedDeer.state = 'roaming';
        this.grabbedDeer.velocity.set(0, 0, 0);
      }
      this.grabbedDeer = null;
    }
    this.healTargetDeer = null;
  }

  releaseGrabbedPlayer() {
    if (this.grabbedPlayer) {
      this.grabbedPlayer.releaseFromBossGrab?.();
      this.grabbedPlayer = null;
    }
  }

  applyDamage(amount, impulseVec = null, now = performance.now() * 0.001) {
    if (this.state === 'dead' || this.isRemoved) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.2;
    this.recentDamageLog.push({ time: now, amount });

    if (
      impulseVec &&
      this.state !== 'move2_jump' &&
      this.state !== 'move3_dash' &&
      this.state !== 'move5_grab'
    ) {
      this.velocity.add(impulseVec);
    }

    if (this.hp <= 0) {
      this.releaseGrabbedDeer();
      this.releaseGrabbedPlayer();
      this.state = 'dead';
      this.stateTimer = 0;
      this.deadTimer = 0;
      this.airOffsetY = 0;
      this.activePrompt = null;
      this.promptProgress = 0;
      this.grabPromptElapsed = 0;
      this.eyeHalo.visible = false;
      this.handHaloR.visible = false;
      this.handHaloL.visible = false;
      this.stunStarsGroup.visible = false;
      this.groundRingGroup.visible = false;
      this.slamConeGroup.visible = false;
      this.playClip('Death', { loop: false, fade: 0.14 });
      return true;
    }
    return false;
  }

  enterStunned(duration = 4.0) {
    if (this.state === 'dead' || this.isRemoved) return;
    this.releaseGrabbedDeer();
    this.releaseGrabbedPlayer();
    this.state = 'stunned';
    this.subPhase = 'main';
    this.stateTimer = duration;
    this.activePrompt = null;
    this.promptProgress = 0;
    this.grabPromptElapsed = 0;
    this.airOffsetY = 0;
    this.groundRingGroup.visible = false;
    this.slamConeGroup.visible = false;
    this.hitFlashTimer = 0.35;
    this.playClip('Idle', { loop: true, fade: 0.15, timeScale: 0.38 });
  }

  triggerStagger(duration = 0.85, pushVec = null, options = {}) {
    if (this.state === 'dead' || this.state === 'stunned' || this.isRemoved) return;
    const { force = false } = options;
    // Do not interrupt Grinch mid-jump, mid-dash, or mid-grab on light stagger (except forced interrupts like parry/heal!)
    if (!force && (this.state === 'move2_jump' || this.state === 'move3_dash' || this.state === 'move5_grab')) return;
    this.releaseGrabbedDeer();
    this.releaseGrabbedPlayer();
    this.state = 'stagger';
    this.subPhase = 'main';
    this.stateTimer = duration;
    this.staggerDuration = Math.max(0.2, duration);
    this.activePrompt = null;
    this.promptProgress = 0;
    this.grabPromptElapsed = 0;
    this.airOffsetY = 0;
    this.groundRingGroup.visible = false;
    this.slamConeGroup.visible = false;
    this.hitFlashTimer = 0.26;
    if (pushVec) this.velocity.add(pushVec);
    this.playClip('Idle', { loop: true, fade: 0.12, timeScale: 0.5 });
  }

  dispose() {
    if (this.isRemoved) return;
    this.isRemoved = true;
    this.releaseGrabbedDeer();
    this.releaseGrabbedPlayer();
    this.mixer.stopAllAction();
    this.scene.remove(this.root);
    this.scene.remove(this.shadow);
    this.scene.remove(this.groundRingGroup);
    this.scene.remove(this.slamConeGroup);
    this.shadowMat.dispose();
    this.eyeHaloMat.dispose();
    this.handHaloMatR.dispose();
    this.handHaloMatL.dispose();
    this.matStunStar.dispose();
    this.matLandingOuter.dispose();
    this.matLandingFill.dispose();
    this.matSlamConeBorder.dispose();
    this.matSlamConeBase.dispose();
    this.matSlamConeFill.dispose();
    this.groundRingGeos?.forEach((g) => g.dispose());
    this.slamConeGeos?.forEach((g) => g.dispose());
    this.model.traverse((obj) => {
      if (obj.isMesh) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else if (obj.material) {
          obj.material.dispose();
        }
      }
    });
  }
}

export class GrinchBossSystem {
  constructor(scene, arena, particles, reindeerSystem, options = {}) {
    this.scene = scene;
    this.terrain = arena;
    this.particles = particles;
    this.reindeerSystem = reindeerSystem;

    this.onDamageEvent = options.onDamageEvent ?? null;
    this.onBossStrikePlayer = options.onBossStrikePlayer ?? null;
    this.onBossEvent = options.onBossEvent ?? null;
    this.onAudioEvent = options.onAudioEvent ?? null;
    this.onStatusChange = options.onStatusChange ?? null;
    this.onBossKilled = options.onBossKilled ?? null;

    this.monsters = [];
    this.config = {
      scale: TUNING_DEFAULTS.spawner_monsterScale,
      spawnDistance: TUNING_DEFAULTS.spawner_spawnDistance,
      maxHp: TUNING_DEFAULTS.spawner_monsterMaxHp,
      moveSpeed: TUNING_DEFAULTS.spawner_monsterSpeed,
      aiEnabled: TUNING_DEFAULTS.spawner_monsterAiEnabled
    };

    this.templateGltf = null;
    this.isLoaded = false;
    this.loadError = null;
    this._loadPromise = null;

    this.shadowTexture = createBossShadowTexture();
    this.eyeHaloTexture = createEyeHaloTexture();
    this._upVec = new THREE.Vector3(0, 1, 0);
    this._tmpNormal = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpDiff = new THREE.Vector3();
    this._tmpForward = new THREE.Vector3();
    this._camDir = new THREE.Vector3();

    // Scratch math objects for zero-allocation character-space procedural posing
    this._qParent = new THREE.Quaternion();
    this._qParentInv = new THREE.Quaternion();
    this._qBoneModel = new THREE.Quaternion();
    this._qDelta = new THREE.Quaternion();
    this._qTarget = new THREE.Quaternion();
    this._eul = new THREE.Euler(0, 0, 0, 'YXZ');
    this._vY = new THREE.Vector3();
    this._vX = new THREE.Vector3();
    this._vZ = new THREE.Vector3();
    this._vHint = new THREE.Vector3();
    this._mBasis = new THREE.Matrix4();
    this._boneChain = [];
    this._vfxPosA = new THREE.Vector3();
    this._vfxPosB = new THREE.Vector3();
    this._vArrA = [0, 0, 0];
    this._vArrB = [0, 0, 0];
    this._vArrC = [0, 0, 0];

    this.preload();
  }

  getAliveCount() {
    let n = 0;
    for (const m of this.monsters) {
      if (m.state !== 'dead' && !m.isRemoved) n += 1;
    }
    return n;
  }

  getActiveThreats() {
    const list = [];
    for (const m of this.monsters) {
      if (
        m.state === 'move1_combo' ||
        m.state === 'move2_jump' ||
        m.state === 'move3_dash' ||
        m.state === 'move4_slam' ||
        m.state === 'move5_grab'
      ) {
        list.push({ pos: m.position, urgent: true });
      }
    }
    return list;
  }

  preload() {
    if (this._loadPromise) return this._loadPromise;
    const loader = new GLTFLoader();
    this._loadPromise = new Promise((resolve, reject) => {
      loader.load(
        MODEL_URL,
        (gltf) => {
          this.templateGltf = gltf;
          this.isLoaded = true;
          this.loadError = null;
          this.onStatusChange?.({ loaded: true, count: this.monsters.length });
          resolve(gltf);
        },
        undefined,
        (err) => {
          console.error('[GrinchBossSystem] Failed to load GLB:', err);
          this.loadError = err;
          this.onStatusChange?.({ loaded: false, error: err, count: this.monsters.length });
          reject(err);
        }
      );
    });
    return this._loadPromise;
  }

  updateConfig(partial) {
    Object.assign(this.config, partial);
    for (const m of this.monsters) {
      if (partial.scale !== undefined) m.setScale(this.config.scale);
      if (partial.moveSpeed !== undefined) m.moveSpeed = this.config.moveSpeed;
    }
  }

  async _createBossAt(sx, sz, yaw, overrides = {}) {
    if (!this.isLoaded) await this.preload();
    if (!this.templateGltf) return null;

    const pos = new THREE.Vector3(sx, 0, sz);
    this.terrain.resolveEntityCollision?.(pos, 1.3 * (overrides.scale ?? this.config.scale), null, false);
    const sy = this.terrain.getHeightAt(pos.x, pos.z);

    const boss = new GreenMonster(this.scene, this.templateGltf, this.shadowTexture, this.eyeHaloTexture, {
      label: overrides.label ?? 'GRINCH',
      tier: overrides.tier ?? 1,
      scale: overrides.scale ?? this.config.scale,
      maxHp: overrides.maxHp ?? this.config.maxHp,
      moveSpeed: overrides.moveSpeed ?? this.config.moveSpeed
    });

    boss.position.set(pos.x, sy, pos.z);
    boss.yaw = yaw;
    boss.root.position.copy(boss.position);
    boss.root.rotation.set(0, boss.yaw, 0);

    this.monsters.push(boss);

    this.particles.spawnBurst(new THREE.Vector3(pos.x, sy + 0.8, pos.z), {
      count: 32,
      palette: ['ice', 'white', 'purple', 'violet', 'red', 'gold'],
      speed: 8.0,
      upward: 4.8,
      life: 0.8,
      scale: 1.65
    });
    this.onAudioEvent?.('roar', boss);
    this.onStatusChange?.({ loaded: true, count: this.monsters.length });
    return boss;
  }

  async spawnAtGate(gate, overrides = {}) {
    const yaw = Math.atan2(gate.inwardDir.x, gate.inwardDir.z);
    return this._createBossAt(gate.position.x, gate.position.z, yaw, overrides);
  }

  async spawnInFrontOf(playerPos, camera, overrides = {}) {
    camera.getWorldDirection(this._camDir);
    this._camDir.y = 0;
    if (this._camDir.lengthSq() < 0.0001) this._camDir.set(0, 0, -1);
    else this._camDir.normalize();

    const dist = overrides.spawnDistance ?? this.config.spawnDistance;
    const sx = playerPos.x + this._camDir.x * dist;
    const sz = playerPos.z + this._camDir.z * dist;
    const yaw = Math.atan2(playerPos.x - sx, playerPos.z - sz);
    return this._createBossAt(sx, sz, yaw, overrides);
  }

  clearAll() {
    for (const m of this.monsters) m.dispose();
    this.monsters.length = 0;
    this.onStatusChange?.({ loaded: this.isLoaded, count: 0 });
  }

  _reportKill(boss) {
    if (!boss || boss.killReported) return;
    boss.killReported = true;
    this.onBossKilled?.(boss);
  }

  // Called by CandyCaneHookSystem when Santa hooks the Normal Deer that Grinch is currently grabbing/eating!
  interruptHealByDeer(deer) {
    for (const boss of this.monsters) {
      if (boss.state === 'move_heal' && (boss.grabbedDeer === deer || boss.healTargetDeer === deer)) {
        boss.grabbedDeer = null;
        boss.healTargetDeer = null;
        boss.activePrompt = null;
        boss.promptProgress = 0;
        boss.state = 'stagger';
        boss.subPhase = 'main';
        boss.stateTimer = 1.65;
        boss.staggerDuration = 1.65;
        boss.hitFlashTimer = 0.32;
        boss.distinctMovesSinceHeal.clear();
        boss.playClip('Idle', { loop: true, fade: 0.12, timeScale: 0.45 });

        const pos = boss.getCenterWorldPos(new THREE.Vector3());
        this.particles.spawnBurst(pos, {
          count: 24,
          palette: ['gold', 'red', 'lime', 'white'],
          speed: 7.5,
          upward: 4.0,
          life: 0.6,
          scale: 1.2
        });
        this.onAudioEvent?.('roar', boss);
        this.onBossEvent?.({ kind: 'heal_interrupted', worldPos: pos, boss });
        return true;
      }
    }
    return false;
  }

  applyProjectileHit(boss, hitPos, damage, impulseVec, meta = {}) {
    if (!boss || boss.state === 'dead' || boss.isRemoved) return false;
    const killed = boss.applyDamage(damage, impulseVec);
    if (killed) this._reportKill(boss);
    if (!meta.skipAudio || killed) {
      this.onAudioEvent?.(killed ? 'death' : 'hit', boss, meta.intensity ?? 0.92, {
        ...meta,
        isKill: killed,
        isBoss: true,
        targetVariant: 'boss'
      });
    }
    this.onDamageEvent?.({
      worldPos: hitPos,
      amount: damage,
      isFinisher: Boolean(meta.isFinisher),
      isKill: killed,
      boss
    });
    return killed;
  }

  applyAreaExplosion(blastPos, radius = 6.5, damage = 100) {
    let hitCount = 0;
    let killCount = 0;
    for (const boss of this.monsters) {
      if (boss.state === 'dead' || boss.isRemoved) continue;
      const bossCenter = boss.getCenterWorldPos(new THREE.Vector3());
      const diff = bossCenter.clone().sub(blastPos);
      const dist = diff.length();
      const effectiveR = radius + 1.15 * boss.scale;
      if (dist > effectiveR) continue;

      const falloff = THREE.MathUtils.clamp(1.0 - (dist / effectiveR) * 0.35, 0.6, 1.0);
      const finalDmg = Math.round(damage * falloff);
      const push = diff.setY(0).normalize().multiplyScalar(5.8 * falloff);
      const killed = boss.applyDamage(finalDmg, push);
      if (killed) {
        this._reportKill(boss);
        killCount += 1;
      } else if (finalDmg >= 90 && boss.state === 'move_walk') {
        boss.triggerStagger(0.7, push.clone().multiplyScalar(0.3));
      }
      hitCount += 1;

      this.onAudioEvent?.(killed ? 'death' : 'bell', boss, 1.25, {
        kind: 'slam',
        isFinisher: true,
        isKill: killed,
        isBoss: true,
        targetVariant: 'boss'
      });
      this.onDamageEvent?.({
        worldPos: bossCenter,
        amount: finalDmg,
        label: `-${finalDmg} BOOM!`,
        isFinisher: true,
        isKill: killed,
        boss
      });
    }
    return { hitCount, killCount };
  }

  _checkSwordHits(playerState) {
    if (!playerState.attackIsHitWindow) return;

    const {
      position,
      yaw,
      attackId,
      attackComboStep = 1,
      attackDamage,
      attackIsFinisher,
      attackReach,
      swordOnly
    } = playerState;
    this._tmpForward.set(Math.sin(yaw), 0, Math.cos(yaw));

    for (const boss of this.monsters) {
      if (boss.state === 'dead' || boss.isRemoved) continue;
      if (boss.lastHitAttackId === attackId) continue;

      const baseReach = Number.isFinite(attackReach)
        ? attackReach + 0.10
        : attackIsFinisher
          ? 3.6
          : 3.15;
      const hitReach = baseReach + 1.15 * boss.scale;
      this._tmpDiff.subVectors(boss.position, position);
      const dy = Math.abs(this._tmpDiff.y);
      this._tmpDiff.y = 0;
      const dist = this._tmpDiff.length();
      if (dist > hitReach || dy > 3.8 * boss.scale) continue;

      if (dist > 0.01) {
        this._tmpDiff.divideScalar(dist);
        if (this._tmpDiff.dot(this._tmpForward) < 0.08) continue;
      }

      boss.lastHitAttackId = attackId;
      const kbStrength = attackIsFinisher ? 4.8 : 1.8;
      const impulse = new THREE.Vector3(
        this._tmpForward.x * kbStrength,
        0,
        this._tmpForward.z * kbStrength
      );

      const hitPos = boss.getCenterWorldPos(new THREE.Vector3());
      hitPos.y += (Math.random() - 0.5) * 0.6;
      // Pull contact slightly toward Santa so sparks & cleave flash read cleanly on Grinch's front torso!
      hitPos.addScaledVector(this._tmpForward, -0.55 * boss.scale);
      const killed = boss.applyDamage(attackDamage, impulse);
      if (killed) {
        this._reportKill(boss);
      } else if (swordOnly && attackIsFinisher && boss.state === 'move_heal') {
        // Sword-only Dark Souls character counterplay: Combo 3 Heavy Finisher shatters Grinch's heal!
        if (boss.grabbedDeer && boss.grabbedDeer.state === 'levitated') {
          boss.grabbedDeer.state = 'idle';
          boss.grabbedDeer.velocity.set(this._tmpForward.x * 4, 2.5, this._tmpForward.z * 4);
        }
        boss.grabbedDeer = null;
        boss.healTargetDeer = null;
        boss.activePrompt = null;
        boss.promptProgress = 0;
        boss.state = 'stagger';
        boss.subPhase = 'main';
        boss.stateTimer = 1.65;
        boss.staggerDuration = 1.65;
        boss.hitFlashTimer = 0.34;
        boss.distinctMovesSinceHeal.clear();
        boss.playClip('Idle', { loop: true, fade: 0.12, timeScale: 0.45 });
        this.onBossEvent?.({ kind: 'heal_interrupted', worldPos: hitPos, boss });
      }

      const sideSign = attackIsFinisher ? 0.35 : attackComboStep === 2 ? -1 : 1;
      const rightX = -this._tmpForward.z;
      const rightZ = this._tmpForward.x;
      const hitDir = new THREE.Vector3(
        this._tmpForward.x * 0.8 + rightX * sideSign * (attackIsFinisher ? 0.15 : 0.5),
        attackIsFinisher ? 0.24 : 0.18,
        this._tmpForward.z * 0.8 + rightZ * sideSign * (attackIsFinisher ? 0.15 : 0.5)
      ).normalize();

      this.particles.spawnHitImpact(hitPos, hitDir, {
        kind: 'sword',
        targetVariant: 'boss',
        comboStep: attackComboStep,
        isFinisher: attackIsFinisher,
        isKill: killed
      });

      this.onAudioEvent?.(killed ? 'death' : 'hit', boss, attackIsFinisher ? 1.32 : 1.0, {
        kind: 'sword',
        comboStep: attackComboStep,
        isFinisher: attackIsFinisher,
        isKill: killed,
        isBoss: true,
        targetVariant: 'boss',
        hitDir
      });
      this.onDamageEvent?.({
        worldPos: hitPos,
        amount: attackDamage,
        isFinisher: attackIsFinisher,
        isKill: killed,
        boss
      });
    }
  }

  _checkThrownReindeerHits() {
    if (!this.reindeerSystem) return;
    for (const deer of this.reindeerSystem.reindeer) {
      if (deer.state !== 'thrown' || deer.throwImmunityTimer > 0) continue;
      const speed = deer.velocity.length();
      if (speed < 8.5) continue;

      for (const boss of this.monsters) {
        if (boss.state === 'dead' || boss.isRemoved) continue;
        const bossCenter = boss.getCenterWorldPos(new THREE.Vector3());
        const hitRadius = 1.7 * boss.scale;
        if (deer.position.distanceTo(bossCenter) > hitRadius + 0.95) continue;

        const dmg =
          deer.wasHookThrown && deer.thrownDamage > 0
            ? deer.thrownDamage
            : Math.round(THREE.MathUtils.clamp(speed * 2.5, 65, 130));
        const push = deer.velocity.clone().setY(0).normalize().multiplyScalar(5.5);
        const killed = boss.applyDamage(dmg, push);
        if (killed) {
          this._reportKill(boss);
        }

        if (deer.isFrozenSpiky) {
          this.onDamageEvent?.({
            worldPos: bossCenter,
            amount: dmg,
            label: `-${dmg} BUZ PATLAMASI!`,
            isFinisher: true,
            isKill: killed,
            boss
          });
          this.reindeerSystem.shatterFrozenSnowDeer(deer, bossCenter, boss);
          break;
        }

        deer.velocity.multiplyScalar(-0.42);
        deer.velocity.y = 5.5;
        deer.throwImmunityTimer = 0.45;
        if (!deer.isBombArmed) {
          const deerKilled = deer.applyDamage(55, null);
          if (deerKilled) this.reindeerSystem.notifyKill(deer, 'boss_slam');
        }

        this.particles.spawnHitImpact(bossCenter, push, {
          kind: 'slam',
          targetVariant: 'boss',
          isFinisher: true,
          isKill: killed
        });
        this.onAudioEvent?.(killed ? 'death' : 'bell', boss, 1.32, {
          kind: 'slam',
          isFinisher: true,
          isKill: killed,
          isBoss: true,
          targetVariant: 'boss'
        });
        this.onDamageEvent?.({
          worldPos: bossCenter,
          amount: dmg,
          label: `-${dmg} SLAM!`,
          isFinisher: true,
          isKill: killed,
          boss
        });
        break;
      }
    }
  }

  _findNearestEdibleDeer(bossPos) {
    if (!this.reindeerSystem) return null;
    let best = null;
    let bestDist = Infinity;
    for (const deer of this.reindeerSystem.reindeer) {
      if (
        !deer.spec?.isEdible ||
        deer.state === 'dead' ||
        deer.state === 'consumed' ||
        deer.state === 'levitated' ||
        deer.state === 'grinch_grabbed' ||
        deer.isRemoved
      ) {
        continue;
      }
      const d = deer.position.distanceTo(bossPos);
      if (d < bestDist) {
        bestDist = d;
        best = deer;
      }
    }
    return best;
  }

  // Unified Strike Resolution against Santa respecting ALL Grinch Defense Rules:
  // - Basic attacks (Move 1 hits 1-2, Move 3 dash, Move 4 slam): Parryable, Shieldable (shield stays up!), Rollable
  // - Heavy Unrollable (Move 1 hit 3): Parryable (3/3 -> 4s Stun!), Shieldable (breaks Snow Orb!), CANNOT BE ROLLED!
  // - Unparryable Jump (Move 2): CANNOT BE PARRIED!, Rollable (Shift Dash!), Shieldable (breaks Snow Orb!)
  _resolveStrikeOnPlayer(boss, playerState, playerController, { damage, kind, knockback, impactPos }) {
    if (playerState.isDead) return 'none';

    const canParry = kind !== 'unparryable_jump';
    const isHeavyShieldBreak = kind === 'heavy_unrollable' || kind === 'unparryable_jump';
    const ignoreDashInvuln = kind === 'heavy_unrollable';

    // 1. Check Mode 1 Sekiro Parry (blocked on Unparryable Jump!)
    if (canParry && playerState.isParrying) {
      playerController.onSuccessfulSekiroParry();
      this.particles.spawnSekiroSparks(impactPos);
      this.onBossStrikePlayer?.({
        outcome: 'parried',
        worldPos: impactPos,
        damage: 0,
        kind,
        boss
      });
      return 'parried';
    }

    // 2. Check Mode 4 Snow Orb Shield Dome!
    if (playerState.isShieldActive) {
      if (isHeavyShieldBreak) {
        this.onBossStrikePlayer?.({
          outcome: 'shield_break',
          worldPos: impactPos,
          damage: 0,
          kind,
          boss
        });
        return 'shield_break';
      } else {
        this.onBossStrikePlayer?.({
          outcome: 'shield_block',
          worldPos: impactPos,
          damage: 0,
          kind,
          boss
        });
        return 'shield_block';
      }
    }

    // 3. Apply incoming damage (respects Shift Dash i-frames EXCEPT when ignoreDashInvuln is true!)
    const applied = playerController.applyIncomingDamage(damage, knockback, { ignoreDashInvuln });
    if (!applied) {
      return 'dodged';
    }

    this.particles.spawnBurst(impactPos, {
      count: isHeavyShieldBreak ? 26 : 18,
      palette: isHeavyShieldBreak ? ['red', 'gold', 'white'] : ['red', 'white', 'ice'],
      speed: isHeavyShieldBreak ? 8.8 : 7.0,
      upward: 3.6,
      life: 0.55
    });
    this.onBossStrikePlayer?.({
      outcome: 'hit',
      worldPos: impactPos,
      damage,
      kind,
      boss
    });
    return 'hit';
  }

  // Intelligent 7-Move Grinch Boss AI Selector (heavily favors Attack Moves; Movement Moves rarer)
  _chooseNextMove(boss, playerPos, distToPlayer, now) {
    const sc = boss.scale;
    const meleeRange = 4.8 * sc;
    const midRangeMax = 11.8 * sc;
    const inMelee = distToPlayer <= meleeRange;
    const inMid = distToPlayer > meleeRange && distToPlayer <= midRangeMax;
    const isFar = distToPlayer > midRangeMax;

    // 1. Check Healing Move Eligibility:
    //    - Below half HP (< 50%)
    //    - Santa is NOT in melee range
    //    - Selected at least 3 different moves beforehand
    //    - An edible Normal Deer is alive in the arena
    if (
      boss.hp < boss.maxHp * 0.5 &&
      !inMelee &&
      boss.distinctMovesSinceHeal.size >= 3
    ) {
      const edible = this._findNearestEdibleDeer(boss.position);
      if (edible && Math.random() < 0.58) {
        this._startMove(boss, 'move_heal', playerPos, { edibleDeer: edible });
        return;
      }
    }

    // Build weighted pool strongly prioritizing Attack Moves while keeping Movement Moves rarer
    // (Backdash likelihood still ramps up noticeably when Grinch takes heavy rapid burst damage!)
    const recentDmg = boss.getRecentDamage(now);
    const burstBackdashBonus = Math.max(0, recentDmg - 25) * 0.48;
    const backDashWeight = (inMelee ? 5 : inMid ? 3 : 1) + burstBackdashBonus;
    const choices = [];

    if (inMelee) {
      choices.push({ move: 'move1_combo', weight: 50 });
      choices.push({ move: 'move4_slam', weight: 28 });
      if (!boss.grabAttackLocked) {
        choices.push({ move: 'move5_grab', weight: 24 });
      }
      choices.push({ move: 'move_backdash', weight: backDashWeight });
    } else if (inMid) {
      if (!boss.dashAttackLocked) {
        choices.push({ move: 'move3_dash', weight: 48 });
      }
      if (!boss.grabAttackLocked) {
        choices.push({ move: 'move5_grab', weight: 30 });
      }
      choices.push({ move: 'move4_slam', weight: distToPlayer <= SLAM_CONE_BASE_RADIUS * sc ? 28 : 18 });
      choices.push({ move: 'move_walk', weight: 9 });
      choices.push({ move: 'move_backdash', weight: backDashWeight });
    } else if (isFar) {
      choices.push({ move: 'move2_jump', weight: 78 });
      if (distToPlayer <= (SLAM_CONE_BASE_RADIUS + 0.6) * sc) {
        choices.push({ move: 'move4_slam', weight: 24 });
      }
      choices.push({ move: 'move_walk', weight: 13 });
      choices.push({ move: 'move_backdash', weight: Math.max(0.5, backDashWeight * 0.22) });
    }

    let totalW = 0;
    for (const c of choices) totalW += c.weight;
    let pick = Math.random() * totalW;
    let chosen = choices[0].move;
    for (const c of choices) {
      pick -= c.weight;
      if (pick <= 0) {
        chosen = c.move;
        break;
      }
    }

    this._startMove(boss, chosen, playerPos);
  }

  _startMove(boss, moveName, playerPos, extra = {}) {
    boss.state = moveName;
    boss.stateTimer = 0;
    boss.attackDidHit = false;
    boss.attackDidWhoosh = false;
    boss.activePrompt = null;
    boss.promptProgress = 0;
    boss.grabPromptElapsed = 0;
    boss.groundRingGroup.visible = false;
    boss.slamConeGroup.visible = false;

    if (moveName !== 'move_heal') {
      boss.distinctMovesSinceHeal.add(moveName);
    }
    if (moveName !== 'move3_dash') {
      boss.dashAttackLocked = false;
    }
    if (moveName !== 'move5_grab') {
      boss.grabAttackLocked = false;
    }

    if (moveName === 'move1_combo') {
      boss.subPhase = 'hit1';
      boss.comboStep = 1;
      boss.comboParryCount = 0;
      boss.playClip('Idle', { loop: true, fade: 0.12, timeScale: 0.7 });
    } else if (moveName === 'move2_jump') {
      boss.subPhase = 'windup';
      boss.activePrompt = 'unparryable';
      boss.promptProgress = 0;
      boss.jumpStartPos.copy(boss.position);
      boss.jumpTargetPos.set(playerPos.x, 0, playerPos.z);
      this.terrain.clampInsideMainArena?.(boss.jumpTargetPos, 1.65);
      boss.playClip('Idle', { loop: true, fade: 0.12, timeScale: 0.6 });
      this.onAudioEvent?.('roar', boss);
    } else if (moveName === 'move3_dash') {
      boss.subPhase = 'windup';
      boss.dashChainCount = 1;
      boss.playClip('Idle', { loop: true, fade: 0.1, timeScale: 0.75 });
    } else if (moveName === 'move4_slam') {
      boss.subPhase = 'windup';
      boss.playClip('Idle', { loop: true, fade: 0.14, timeScale: 0.6 });
    } else if (moveName === 'move5_grab') {
      boss.subPhase = 'windup';
      boss.activePrompt = 'grab';
      boss.promptProgress = 0;
      boss.grabPromptElapsed = 0;
      boss.grabRolledByPlayer = false;
      boss.grabThrowReleased = false;
      boss.grabbedPlayer = null;
      boss.playClip('Idle', { loop: true, fade: 0.10, timeScale: 0.85 });
      this.onAudioEvent?.('grab_warn', boss);
    } else if (moveName === 'move_walk') {
      boss.subPhase = 'walk';
      boss.walkMinDuration = 3.0 + Math.random() * 0.7;
      boss.playClip('Walk', { loop: true, fade: 0.18, timeScale: 1.08 });
    } else if (moveName === 'move_backdash') {
      boss.subPhase = 'dash';
      const awayX = boss.position.x - playerPos.x;
      const awayZ = boss.position.z - playerPos.z;
      const d = Math.hypot(awayX, awayZ) || 1;
      boss.backDashDir.set(awayX / d, 0, awayZ / d);
      boss.playClip('Idle', { loop: true, fade: 0.08, timeScale: 0.9 });
      this.onAudioEvent?.('attack', boss);
      this.particles.spawnBurst(boss.position.clone().add(new THREE.Vector3(0, 0.4, 0)), {
        count: 14,
        palette: ['white', 'ice'],
        speed: 6.5,
        upward: 2.2,
        life: 0.45
      });
    } else if (moveName === 'move_heal') {
      boss.subPhase = 'run_to_deer';
      boss.healTargetDeer = extra.edibleDeer;
      boss.grabbedDeer = null;
      boss.playClip('Walk', { loop: true, fade: 0.14, timeScale: 1.95 });
    }
  }

  _finishMove(boss, cooldown = 0.28) {
    boss.releaseGrabbedPlayer();
    boss.state = 'idle';
    boss.subPhase = 'main';
    boss.stateTimer = 0;
    boss.decisionCooldown = cooldown;
    boss.activePrompt = null;
    boss.promptProgress = 0;
    boss.grabPromptElapsed = 0;
    boss.airOffsetY = 0;
    boss.groundRingGroup.visible = false;
    boss.slamConeGroup.visible = false;
    boss.playClip('Idle', { loop: true, fade: 0.18, timeScale: 1.0 });
  }

  // Computes a bone's orientation in Character/Model Space (Root -> ... -> bone, ignoring boss.yaw)
  _getModelQuat(bone, outQuat) {
    const chain = this._boneChain;
    chain.length = 0;
    let cur = bone;
    while (cur && cur.isBone) {
      chain.push(cur);
      cur = cur.parent;
    }
    outQuat.identity();
    for (let i = chain.length - 1; i >= 0; i--) {
      outQuat.multiply(chain[i].quaternion);
    }
    return outQuat;
  }

  // Rotates a bone by Character-Space Euler angles (YXZ: +pitch=forward, +yaw=left, -yaw=right, +roll=right-tilt)
  _rotateBoneChar(bones, name, pitchX = 0, yawY = 0, rollZ = 0) {
    const bone = bones[name];
    if (!bone || (pitchX === 0 && yawY === 0 && rollZ === 0)) return;
    this._eul.set(pitchX, yawY, rollZ, 'YXZ');
    this._qDelta.setFromEuler(this._eul);
    if (bone.parent && bone.parent.isBone) {
      this._getModelQuat(bone.parent, this._qParent);
      this._qParentInv.copy(this._qParent).invert();
      this._qTarget.copy(this._qParentInv).multiply(this._qDelta).multiply(this._qParent).multiply(bone.quaternion);
      bone.quaternion.copy(this._qTarget);
    } else {
      bone.quaternion.premultiply(this._qDelta);
    }
  }

  // Aims a bone's local +Y axis toward Character-Space (tx,ty,tz) with +X aligned toward (hx,hy,hz), blended by [0..1]
  _aimBoneChar(bones, name, tx, ty, tz, hx, hy, hz, blend = 1.0) {
    const bone = bones[name];
    if (!bone || blend <= 0.0001) return;

    const yAxis = this._vY.set(tx, ty, tz);
    if (yAxis.lengthSq() < 1e-6) return;
    yAxis.normalize();

    const hint = this._vHint.set(hx, hy, hz);
    const zAxis = this._vZ.crossVectors(hint, yAxis);
    if (zAxis.lengthSq() < 1e-5) {
      // Fallback perpendicular axis when hint is collinear with yAxis
      hint.set(0, 0, Math.abs(yAxis.z) < 0.85 ? -1 : 0);
      if (hint.lengthSq() < 0.5) hint.set(0, 1, 0);
      zAxis.crossVectors(hint, yAxis);
    }
    zAxis.normalize();
    const xAxis = this._vX.crossVectors(yAxis, zAxis).normalize();

    this._mBasis.makeBasis(xAxis, yAxis, zAxis);
    this._qTarget.setFromRotationMatrix(this._mBasis);

    if (bone.parent && bone.parent.isBone) {
      this._getModelQuat(bone.parent, this._qParent);
      this._qBoneModel.copy(this._qParent).multiply(bone.quaternion);
    } else {
      this._qBoneModel.copy(bone.quaternion);
    }

    if (blend < 0.9999) {
      this._qBoneModel.slerp(this._qTarget, clamp01(blend));
    } else {
      this._qBoneModel.copy(this._qTarget);
    }

    if (bone.parent && bone.parent.isBone) {
      this._qParentInv.copy(this._qParent).invert();
      bone.quaternion.copy(this._qParentInv).multiply(this._qBoneModel);
    } else {
      bone.quaternion.copy(this._qBoneModel);
    }
  }

  // Procedural Skeletal Bone Poses in Character Space layered cleanly on top of GLB Idle/Walk clips!
  // Uses exact GLTF-sanitized bone names (UpperArmR, ForearmR, HandR, ThighL, ShinL, CapeUpper, etc.)
  // plus smooth zero-allocation quaternion crossfading across state transitions.
  _applyProceduralBonePose(boss, dt, elapsedTime) {
    const b = boss.bones;
    if (!b || !b.Chest) return;

    const poseKey = `${boss.state}:${boss.subPhase}`;
    if (boss._lastPoseKey !== poseKey) {
      const prevKey = boss._lastPoseKey;
      boss._lastPoseKey = poseKey;
      boss.vfxApexFired = false;
      boss.vfxDustAccum = 0;
      boss.vfxTrailAccum = 0;

      if (boss._hasPrevPose) {
        for (let k = 0; k < boss._boneList.length; k++) {
          const bn = boss._boneList[k];
          boss._fromBoneQuats[bn.name].copy(boss._prevBoneQuats[bn.name]);
        }
        boss._fromPelvisPos.copy(boss._prevPelvisPos);

        // Keep direct windup -> explosive-strike transitions razor sharp (already analytically continuous!)
        const isInstantSnap =
          (prevKey === 'move4_slam:windup' && poseKey === 'move4_slam:slam') ||
          (prevKey === 'move3_dash:windup' && poseKey === 'move3_dash:dash');
        const isFastSnap =
          (prevKey === 'move2_jump:airborne' && poseKey === 'move2_jump:land') ||
          (prevKey === 'move3_dash:dash' && poseKey === 'stagger:main') ||
          (prevKey === 'move5_grab:run' && poseKey === 'move5_grab:reach') ||
          (prevKey === 'move5_grab:reach' && poseKey === 'move5_grab:hold_throw');
        boss._poseBlendDur = isInstantSnap ? 0.0 : isFastSnap ? 0.055 : 0.14;
        boss._poseBlendTime = 0;
      }
    }

    const rot = (name, rx = 0, ry = 0, rz = 0) => this._rotateBoneChar(b, name, rx, ry, rz);
    const aim = (name, dir, hint, blend = 1.0) =>
      this._aimBoneChar(b, name, dir[0], dir[1], dir[2], hint[0], hint[1], hint[2], blend);
    const shiftPelvis = (dx = 0, dy = 0, dz = 0) => {
      if (!b.Pelvis) return;
      b.Pelvis.position.x += dx;
      b.Pelvis.position.y += dy;
      b.Pelvis.position.z += dz;
    };
    const crouchLegs = (amt, rExtra = 0, lExtra = 0) => {
      const rT = -0.68 * amt + rExtra;
      const rS = 1.15 * amt - rExtra * 0.45;
      const lT = -0.68 * amt + lExtra;
      const lS = 1.15 * amt - lExtra * 0.45;
      rot('ThighR', rT, 0, -0.10 * amt);
      rot('ShinR', rS, 0, 0);
      rot('FootR', -(rT + rS) * 0.85, 0, 0);
      rot('ThighL', lT, 0, 0.10 * amt);
      rot('ShinL', lS, 0, 0);
      rot('FootL', -(lT + lS) * 0.85, 0, 0);
    };
    const swayCape = (pitch, yaw = 0) => {
      rot('CapeUpper', pitch * 0.48, yaw * 0.4, 0);
      rot('CapeMid', pitch * 0.42, yaw * 0.45, 0);
      rot('CapeLower', pitch * 0.36, yaw * 0.5, 0);
    };
    const swayBells = (pitch, roll = 0) => {
      rot('BellL', pitch, 0, roll);
      rot('BellC', pitch * 0.85, 0, -roll * 0.7);
      rot('BellR', pitch, 0, roll * 1.1);
    };

    const A = this._vArrA;
    const B = this._vArrB;
    const C = this._vArrC;

    if (boss.state === 'stunned') {
      // Deep defeated dizzy slump for 4.0s: buckled knees, low hunched back, dangling pendulum arms!
      const sway = Math.sin(elapsedTime * 4.4);
      const nod = Math.sin(elapsedTime * 2.9);
      const blendIn = smooth01(Math.min(1, (4.0 - Math.max(0, boss.stateTimer)) / 0.25));
      shiftPelvis(sway * 0.08 * blendIn, -0.26 * blendIn, 0.06 * blendIn);
      crouchLegs(0.55 * blendIn);
      rot('Pelvis', 0.14 * blendIn, sway * 0.08 * blendIn, sway * 0.06 * blendIn);
      rot('Spine', 0.40 * blendIn, sway * 0.10 * blendIn, sway * 0.14 * blendIn);
      rot('Chest', 0.36 * blendIn, sway * 0.12 * blendIn, sway * 0.18 * blendIn);
      rot('Neck', 0.18 * blendIn, 0, 0);
      rot('Head', 0.42 * blendIn + nod * 0.14, sway * 0.28, sway * 0.16);
      rot('Jaw', 0.46 * blendIn + Math.abs(nod) * 0.14, 0, 0);
      swayCape(-0.28 * blendIn, sway * 0.22);
      swayBells(-0.35 * blendIn, sway * 0.35);

      const armSwing = sway * 0.22;
      aim('UpperArmR', [-0.22 + armSwing, -0.94, 0.26], [1, 0, 0], blendIn);
      aim('ForearmR', [-0.14 + armSwing * 1.3, -0.96, 0.22], [1, 0, 0], blendIn);
      aim('HandR', [-0.10 + armSwing * 1.4, -0.97, 0.18], [1, 0, 0], blendIn);
      aim('UpperArmL', [0.22 + armSwing, -0.94, 0.26], [1, 0, 0], blendIn);
      aim('ForearmL', [0.14 + armSwing * 1.3, -0.96, 0.22], [1, 0, 0], blendIn);
      aim('HandL', [0.10 + armSwing * 1.4, -0.97, 0.18], [1, 0, 0], blendIn);
    } else if (boss.state === 'stagger') {
      // Sharp recoil flinch: thrown back with arms flung wide open in shock, then recovers
      const totalDur = Math.max(0.25, boss.staggerDuration || 0.85);
      const progress = clamp01(1 - boss.stateTimer / totalDur);
      const flinch = progress < 0.28 ? easeOutCubic(progress / 0.28) : 1 - smooth01((progress - 0.28) / 0.72);
      shiftPelvis(0, -0.10 * flinch, -0.22 * flinch);
      crouchLegs(0.24 * flinch);
      rot('Pelvis', -0.14 * flinch, 0.12 * flinch, 0);
      rot('Spine', -0.28 * flinch, 0.10 * flinch, 0);
      rot('Chest', -0.34 * flinch, 0.12 * flinch, 0);
      rot('Head', -0.32 * flinch, -0.16 * flinch, 0.14 * flinch);
      rot('Jaw', 0.68 * flinch, 0, 0);
      swayCape(0.55 * flinch, 0.15 * flinch);
      swayBells(0.45 * flinch, 0.22 * flinch);

      aim('UpperArmR', [-0.88, 0.26, 0.40], [0.4, 0.8, 0.4], flinch);
      aim('ForearmR', [-0.82, 0.46, 0.34], [0.4, 0.8, 0.4], flinch);
      aim('UpperArmL', [0.88, 0.26, 0.40], [0.4, -0.8, 0.4], flinch);
      aim('ForearmL', [0.82, 0.46, 0.34], [0.4, -0.8, 0.4], flinch);
    } else if (boss.state === 'move1_combo') {
      const t = boss.stateTimer;

      if (boss.subPhase === 'hit1') {
        // ============================================================
        // NORMAL SWING 1 (Right Arm): Deep Right Coil ("gerine gerine") -> Massive Cross-Body Cleave!
        // Windup 0.00..0.60s (apex hold 0.48..0.60s), Cleave 0.60..0.80s, Follow-through 0.80..1.10s
        // ============================================================
        if (t < 0.60) {
          const coil = easeInOutQuad(t / 0.48);
          const apexT = clamp01((t - 0.48) / 0.12);
          const extraPull = Math.sin(apexT * Math.PI * 0.5) * 0.08;
          const tremble = apexT > 0 ? Math.sin(elapsedTime * 42) * 0.04 * apexT : 0;
          const k = coil + extraPull;

          shiftPelvis(-0.08 * coil, -0.16 * coil, -0.12 * coil);
          crouchLegs(0.36 * coil, 0.24 * coil, -0.14 * coil);
          rot('Pelvis', 0.08 * coil, -0.22 * k, 0.05 * coil);
          rot('Spine', -0.14 * k, -0.30 * k, 0.06 * coil + tremble);
          rot('Chest', -0.18 * k, -0.38 * k, 0.08 * coil - tremble);
          // Eyes stay locked onto Santa over Grinch's left shoulder!
          rot('Neck', 0.08 * coil, 0.34 * k, 0);
          rot('Head', 0.12 * coil, 0.48 * k, -0.08 * coil);
          rot('Jaw', 0.62 * coil, 0, 0);
          rot('ShoulderR', -0.14 * k, -0.46 * k, -0.28 * k);
          rot('ShoulderL', 0.08 * coil, 0.24 * coil, 0.10 * coil);
          swayCape(0.34 * coil, -0.50 * coil);
          swayBells(-0.22 * coil, -0.35 * coil);

          // Right Arm draws WIDE OUT & COCKS HIGH BEHIND SHOULDER (predatory bent elbow, not stiff straight arm!)
          const blend = smooth01(t / 0.22);
          if (coil < 0.5) {
            const s = coil / 0.5;
            lerp3([-0.55, -0.45, 0.70], [-0.92, 0.20, -0.34], s, A);
            lerp3([-0.30, -0.30, 0.90], [-0.72, 0.54, -0.44], s, B);
            lerp3([-0.20, -0.20, 0.95], [-0.52, 0.42, -0.74], s, C);
          } else {
            const s = (coil - 0.5) / 0.5;
            lerp3([-0.92, 0.20, -0.34], [-0.78, 0.36, -0.51], s, A);
            lerp3([-0.72, 0.54, -0.44], [-0.36, 0.72, -0.59], s, B);
            lerp3([-0.52, 0.42, -0.74], [-0.12, 0.38, -0.92], s, C);
          }
          A[2] -= extraPull * 0.26;
          B[1] += extraPull * 0.20;
          B[2] -= extraPull * 0.24;
          aim('UpperArmR', A, [0.25, 0.90, 0.35], blend);
          aim('ForearmR', B, [0.30, 0.85, 0.42], blend);
          aim('HandR', C, [0.20, 0.92, 0.32], blend);
          rot('WristChainR', -0.45 * coil, -0.45 * coil, 0);

          // Left Arm tucked forward-low across torso for coiled predator balance
          aim('UpperArmL', [0.46, -0.44, 0.77], [0.6, 0.7, 0.3], blend);
          aim('ForearmL', [-0.22, -0.06, 0.97], [0.4, 0.85, 0.2], blend);
        } else {
          const strikeE = easeOutCubic((t - 0.60) / 0.20);
          const rec = t < 0.88 ? 1.0 : 1.0 - smooth01((t - 0.88) / 0.22);

          shiftPelvis(
            (-0.08 + 0.18 * strikeE) * rec,
            (-0.16 - 0.06 * strikeE) * rec,
            (-0.12 + 0.36 * strikeE) * rec
          );
          crouchLegs((0.36 + 0.12 * strikeE) * rec, (0.24 - 0.46 * strikeE) * rec, (-0.14 + 0.36 * strikeE) * rec);
          rot('Pelvis', (0.08 + 0.14 * strikeE) * rec, (-0.24 + 0.48 * strikeE) * rec, (0.05 - 0.14 * strikeE) * rec);
          rot('Spine', (-0.15 + 0.42 * strikeE) * rec, (-0.32 + 0.66 * strikeE) * rec, (0.06 - 0.16 * strikeE) * rec);
          rot('Chest', (-0.19 + 0.44 * strikeE) * rec, (-0.41 + 0.80 * strikeE) * rec, (0.08 - 0.18 * strikeE) * rec);
          rot('Neck', (-0.16 * strikeE) * rec, (0.37 - 0.56 * strikeE) * rec, 0);
          rot('Head', (-0.24 * strikeE) * rec, (0.52 - 0.72 * strikeE) * rec, 0);
          rot('Jaw', (0.62 - 0.14 * strikeE) * rec, 0, 0);
          rot('ShoulderR', (-0.15 + 0.36 * strikeE) * rec, (-0.50 + 0.94 * strikeE) * rec, (-0.30 + 0.44 * strikeE) * rec);
          swayCape((0.34 + 0.48 * strikeE) * rec, (-0.50 + 1.15 * strikeE) * rec);
          swayBells((-0.22 + 0.72 * strikeE) * rec, (-0.35 + 0.85 * strikeE) * rec);

          // Huge circular front-cleave arc from cocked-right-back -> straight front -> far across left!
          if (strikeE < 0.45) {
            const s = strikeE / 0.45;
            lerp3([-0.78, 0.36, -0.54], [-0.36, 0.04, 0.93], s, A);
            lerp3([-0.36, 0.72, -0.61], [-0.22, 0.02, 0.97], s, B);
            lerp3([-0.12, 0.38, -0.92], [-0.12, -0.02, 0.99], s, C);
          } else {
            const s = (strikeE - 0.45) / 0.55;
            lerp3([-0.36, 0.04, 0.93], [0.64, -0.18, 0.74], s, A);
            lerp3([-0.22, 0.02, 0.97], [0.78, -0.20, 0.59], s, B);
            lerp3([-0.12, -0.02, 0.99], [0.85, -0.22, 0.48], s, C);
          }
          aim('UpperArmR', A, [0.15, 0.95, 0.20], rec);
          aim('ForearmR', B, [0.15, 0.95, 0.20], rec);
          aim('HandR', C, [0.10, 0.96, 0.18], rec);
          rot('WristChainR', (0.65 * strikeE) * rec, (0.75 * strikeE) * rec, 0);

          // Left arm pulls back to counterbalance the massive right-arm follow-through
          aim('UpperArmL', [0.76, -0.24, -0.60], [0.4, 0.85, 0.3], strikeE * rec);
          aim('ForearmL', [0.68, -0.34, -0.65], [0.4, 0.85, 0.3], strikeE * rec);
        }
      } else if (boss.subPhase === 'hit2') {
        // ============================================================
        // NORMAL SWING 2 (Left Icicle Arm): Deep Left Coil -> Huge Left-to-Right Cleave!
        // Windup 0.00..0.58s (apex hold 0.46..0.58s), Cleave 0.58..0.78s, Follow-through 0.78..1.08s
        // ============================================================
        if (t < 0.58) {
          const coil = easeInOutQuad(t / 0.46);
          const apexT = clamp01((t - 0.46) / 0.12);
          const extraPull = Math.sin(apexT * Math.PI * 0.5) * 0.08;
          const tremble = apexT > 0 ? Math.sin(elapsedTime * 42) * 0.04 * apexT : 0;
          const k = coil + extraPull;

          shiftPelvis(0.08 * coil, -0.16 * coil, -0.12 * coil);
          crouchLegs(0.36 * coil, -0.14 * coil, 0.24 * coil);
          rot('Pelvis', 0.08 * coil, 0.24 * k, -0.05 * coil);
          rot('Spine', -0.14 * k, 0.32 * k, -0.06 * coil + tremble);
          rot('Chest', -0.18 * k, 0.40 * k, -0.08 * coil - tremble);
          // Eyes counter-turn RIGHT to stay locked onto Santa!
          rot('Neck', 0.08 * coil, -0.36 * k, 0);
          rot('Head', 0.12 * coil, -0.50 * k, 0.08 * coil);
          rot('Jaw', 0.62 * coil, 0, 0);
          rot('ShoulderL', -0.14 * k, 0.46 * k, 0.28 * k);
          rot('ShoulderR', 0.08 * coil, -0.24 * coil, -0.10 * coil);
          swayCape(0.34 * coil, 0.50 * coil);
          swayBells(-0.22 * coil, 0.35 * coil);

          const blend = smooth01(t / 0.20);
          if (coil < 0.5) {
            const s = coil / 0.5;
            lerp3([0.55, -0.55, 0.62], [0.92, 0.22, -0.32], s, A);
            lerp3([0.36, -0.50, 0.78], [0.72, 0.56, -0.42], s, B);
            lerp3([0.26, -0.45, 0.85], [0.52, 0.44, -0.73], s, C);
          } else {
            const s = (coil - 0.5) / 0.5;
            lerp3([0.92, 0.22, -0.32], [0.78, 0.38, -0.50], s, A);
            lerp3([0.72, 0.56, -0.42], [0.36, 0.72, -0.59], s, B);
            lerp3([0.52, 0.44, -0.73], [0.12, 0.38, -0.92], s, C);
          }
          A[2] -= extraPull * 0.26;
          B[1] += extraPull * 0.20;
          B[2] -= extraPull * 0.24;
          aim('UpperArmL', A, [0.25, -0.90, 0.35], blend);
          aim('ForearmL', B, [0.30, -0.85, 0.42], blend);
          aim('HandL', C, [0.20, -0.92, 0.32], blend);

          // Right Arm braced forward-across torso
          aim('UpperArmR', [-0.46, -0.42, 0.78], [0.6, -0.7, 0.3], blend);
          aim('ForearmR', [0.22, -0.06, 0.97], [0.4, -0.85, 0.2], blend);
        } else {
          const strikeE = easeOutCubic((t - 0.58) / 0.20);
          const rec = t < 0.86 ? 1.0 : 1.0 - smooth01((t - 0.86) / 0.22);

          shiftPelvis(
            (0.08 - 0.18 * strikeE) * rec,
            (-0.16 - 0.06 * strikeE) * rec,
            (-0.12 + 0.36 * strikeE) * rec
          );
          crouchLegs((0.36 + 0.12 * strikeE) * rec, (-0.14 + 0.36 * strikeE) * rec, (0.24 - 0.46 * strikeE) * rec);
          rot('Pelvis', (0.08 + 0.14 * strikeE) * rec, (0.26 - 0.50 * strikeE) * rec, (-0.05 + 0.14 * strikeE) * rec);
          rot('Spine', (-0.15 + 0.42 * strikeE) * rec, (0.34 - 0.68 * strikeE) * rec, (-0.06 + 0.16 * strikeE) * rec);
          rot('Chest', (-0.19 + 0.44 * strikeE) * rec, (0.43 - 0.82 * strikeE) * rec, (-0.08 + 0.18 * strikeE) * rec);
          rot('Neck', (-0.16 * strikeE) * rec, (-0.39 + 0.58 * strikeE) * rec, 0);
          rot('Head', (-0.24 * strikeE) * rec, (-0.54 + 0.74 * strikeE) * rec, 0);
          rot('Jaw', (0.62 - 0.14 * strikeE) * rec, 0, 0);
          rot('ShoulderL', (-0.15 + 0.36 * strikeE) * rec, (0.50 - 0.94 * strikeE) * rec, (0.30 - 0.44 * strikeE) * rec);
          swayCape((0.34 + 0.48 * strikeE) * rec, (0.50 - 1.15 * strikeE) * rec);
          swayBells((-0.22 + 0.72 * strikeE) * rec, (0.35 - 0.85 * strikeE) * rec);

          if (strikeE < 0.45) {
            const s = strikeE / 0.45;
            lerp3([0.78, 0.38, -0.53], [0.36, 0.04, 0.93], s, A);
            lerp3([0.36, 0.72, -0.61], [0.22, 0.02, 0.97], s, B);
            lerp3([0.12, 0.38, -0.92], [0.12, -0.02, 0.99], s, C);
          } else {
            const s = (strikeE - 0.45) / 0.55;
            lerp3([0.36, 0.04, 0.93], [-0.64, -0.18, 0.74], s, A);
            lerp3([0.22, 0.02, 0.97], [-0.78, -0.20, 0.59], s, B);
            lerp3([0.12, -0.02, 0.99], [-0.85, -0.22, 0.48], s, C);
          }
          aim('UpperArmL', A, [0.15, -0.95, 0.20], rec);
          aim('ForearmL', B, [0.15, -0.95, 0.20], rec);
          aim('HandL', C, [0.10, -0.96, 0.18], rec);

          aim('UpperArmR', [-0.76, -0.24, -0.60], [0.4, -0.85, 0.3], strikeE * rec);
          aim('ForearmR', [-0.68, -0.34, -0.65], [0.4, -0.85, 0.3], strikeE * rec);
        }
      } else if (boss.subPhase === 'hit3_heavy') {
        // ============================================================
        // HEAVY HIT 3 (Unrollable Double-Arm Bear-Crush):
        // Wide Winged Beast Rear-Back (0..0.92s) -> Violent Forward X-Clap Crush (0.92..1.16s)!
        // Visually distinct from Slam (wide flared chest-open spread vs Slam's slow straight-overhead lift!)
        // ============================================================
        if (t < 0.92) {
          const rise = easeInOutQuad(t / 0.74);
          const holdT = clamp01((t - 0.74) / 0.18);
          const tremble = holdT > 0 ? Math.sin(elapsedTime * 46) * 0.055 * holdT : 0;
          const k = rise + holdT * 0.08;

          shiftPelvis(0, 0.05 * rise - 0.03 * holdT, -0.18 * k);
          crouchLegs(-0.10 * rise);
          rot('Pelvis', -0.12 * k, 0, tremble * 0.5);
          rot('Spine', -0.28 * k, 0, tremble);
          rot('Chest', -0.36 * k, 0, -tremble);
          rot('Neck', -0.14 * k, 0, 0);
          rot('Head', -0.22 * k, tremble * 1.4, 0);
          rot('Jaw', 0.88 * rise, 0, 0);
          rot('ShoulderR', -0.22 * k, -0.48 * k, -0.36 * k);
          rot('ShoulderL', -0.22 * k, 0.48 * k, 0.36 * k);
          swayCape(0.62 * k, tremble * 1.5);
          swayBells(-0.42 * k, tremble * 2.5);

          const blend = smooth01(t / 0.24);
          lerp3([-0.55, -0.50, 0.66], [-0.90, 0.36, -0.24 - holdT * 0.14], rise, A);
          lerp3([-0.30, -0.35, 0.88], [-0.76, 0.54, -0.34 - holdT * 0.16], rise, B);
          lerp3([-0.20, -0.25, 0.94], [-0.64, 0.48, -0.58], rise, C);
          aim('UpperArmR', A, [0.3, 0.92, 0.2], blend);
          aim('ForearmR', B, [0.25, 0.94, 0.2], blend);
          aim('HandR', C, [0.2, 0.95, 0.2], blend);

          aim('UpperArmL', [-A[0], A[1], A[2]], [0.3, -0.92, 0.2], blend);
          aim('ForearmL', [-B[0], B[1], B[2]], [0.25, -0.94, 0.2], blend);
          aim('HandL', [-C[0], C[1], C[2]], [0.2, -0.95, 0.2], blend);
          rot('WristChainR', -0.55 * k, 0, -0.35 * k);
        } else {
          const crushE = easeOutCubic((t - 0.92) / 0.16);
          const rec = t < 1.24 ? 1.0 : 1.0 - smooth01((t - 1.24) / 0.38);

          shiftPelvis(0, (0.04 - 0.36 * crushE) * rec, (-0.20 + 0.56 * crushE) * rec);
          crouchLegs(0.66 * crushE * rec);
          rot('Pelvis', (-0.12 + 0.34 * crushE) * rec, 0, 0);
          rot('Spine', (-0.30 + 0.78 * crushE) * rec, 0, 0);
          rot('Chest', (-0.38 + 0.86 * crushE) * rec, 0, 0);
          rot('Head', (-0.24 + 0.46 * crushE) * rec, 0, 0);
          rot('Jaw', (0.88 - 0.22 * crushE) * rec, 0, 0);
          rot('ShoulderR', (-0.24 + 0.58 * crushE) * rec, (-0.52 + 1.04 * crushE) * rec, 0);
          rot('ShoulderL', (-0.24 + 0.58 * crushE) * rec, (0.52 - 1.04 * crushE) * rec, 0);
          swayCape((0.66 - 1.18 * crushE) * rec, 0);
          swayBells((-0.44 + 1.10 * crushE) * rec, 0);

          // Explosive twin-arm forward X-clap crush!
          if (crushE < 0.45) {
            const s = crushE / 0.45;
            lerp3([-0.90, 0.36, -0.38], [-0.55, -0.05, 0.83], s, A);
            lerp3([-0.76, 0.54, -0.50], [-0.30, -0.10, 0.95], s, B);
            lerp3([-0.64, 0.48, -0.58], [-0.15, -0.14, 0.98], s, C);
          } else {
            const s = (crushE - 0.45) / 0.55;
            lerp3([-0.55, -0.05, 0.83], [-0.18, -0.30, 0.94], s, A);
            lerp3([-0.30, -0.10, 0.95], [0.34, -0.32, 0.88], s, B);
            lerp3([-0.15, -0.14, 0.98], [0.46, -0.34, 0.82], s, C);
          }
          aim('UpperArmR', A, [0.4, 0.9, 0.1], rec);
          aim('ForearmR', B, [0.3, 0.94, 0.1], rec);
          aim('HandR', C, [0.3, 0.94, 0.1], rec);

          aim('UpperArmL', [-A[0], A[1] - 0.06, A[2]], [0.4, -0.9, 0.1], rec);
          aim('ForearmL', [-B[0], B[1] - 0.08, B[2]], [0.3, -0.94, 0.1], rec);
          aim('HandL', [-C[0], C[1] - 0.08, C[2]], [0.3, -0.94, 0.1], rec);
        }
      }
    } else if (boss.state === 'move2_jump') {
      const t = boss.stateTimer;

      if (boss.subPhase === 'windup') {
        // Deep primal predator crouch: pelvis low, arms swept far back like coiled springs!
        const k = easeInOutQuad(t / 0.58);
        const holdT = clamp01((t - 0.58) / 0.14);
        const tremble = holdT > 0 ? Math.sin(elapsedTime * 44) * 0.04 * holdT : 0;

        shiftPelvis(0, -0.40 * k, -0.14 * k);
        crouchLegs(0.92 * k);
        rot('Pelvis', 0.22 * k, 0, tremble);
        rot('Spine', 0.42 * k, 0, -tremble);
        rot('Chest', 0.38 * k, 0, tremble);
        rot('Neck', -0.32 * k, 0, 0);
        rot('Head', -0.40 * k, 0, 0);
        rot('Jaw', 0.65 * k, 0, 0);
        rot('ShoulderR', 0.24 * k, -0.25 * k, 0);
        rot('ShoulderL', 0.24 * k, 0.25 * k, 0);
        swayCape(0.45 * k, 0);
        swayBells(-0.45 * k, tremble * 3);

        const blend = smooth01(t / 0.22);
        aim('UpperArmR', [-0.56, -0.38, -0.73], [1, 0, 0], blend);
        aim('ForearmR', [-0.46, -0.30, -0.84], [1, 0, 0], blend);
        aim('HandR', [-0.42, -0.26, -0.87], [1, 0, 0], blend);
        aim('UpperArmL', [0.56, -0.38, -0.73], [1, 0, 0], blend);
        aim('ForearmL', [0.46, -0.30, -0.84], [1, 0, 0], blend);
        aim('HandL', [0.42, -0.26, -0.87], [1, 0, 0], blend);
      } else if (boss.subPhase === 'airborne') {
        // Explosive skyward launch with twin fists towering overhead -> meteor dive!
        const p = clamp01(t / 0.78);
        const dive = smooth01((p - 0.52) / 0.48);

        shiftPelvis(0, 0.12 * (1 - dive) - 0.10 * dive, 0.14 * dive);
        // Legs dynamically tucked while soaring, bracing downward for landing!
        rot('ThighR', -0.68 + dive * 0.42, 0, -0.16);
        rot('ShinR', 1.20 - dive * 0.52, 0, 0);
        rot('ThighL', -0.52 + dive * 0.34, 0, 0.16);
        rot('ShinL', 1.02 - dive * 0.46, 0, 0);

        rot('Pelvis', -0.14 + dive * 0.34, 0, 0);
        rot('Spine', -0.24 + dive * 0.60, 0, 0);
        rot('Chest', -0.30 + dive * 0.64, 0, 0);
        rot('Head', -0.16 + dive * 0.28, 0, 0);
        rot('Jaw', 0.80, 0, 0);
        rot('ShoulderR', -0.22 + dive * 0.18, 0, -0.52 + dive * 0.16);
        rot('ShoulderL', -0.22 + dive * 0.18, 0, 0.52 - dive * 0.16);
        swayCape(-0.55 + dive * 1.10, 0);
        swayBells(0.45 - dive * 0.90, 0);

        // Both fists raised high overhead in flight, starting to hammer forward on descent!
        lerp3([-0.34, 0.91, -0.20], [-0.26, 0.66, 0.70], dive, A);
        lerp3([-0.20, 0.96, 0.16], [-0.18, 0.38, 0.91], dive, B);
        lerp3([-0.14, 0.84, 0.52], [-0.14, 0.12, 0.98], dive, C);
        aim('UpperArmR', A, [1, 0, 0], 1.0);
        aim('ForearmR', B, [1, 0, 0], 1.0);
        aim('HandR', C, [1, 0, 0], 1.0);
        aim('UpperArmL', [-A[0], A[1], A[2]], [1, 0, 0], 1.0);
        aim('ForearmL', [-B[0], B[1], B[2]], [1, 0, 0], 1.0);
        aim('HandL', [-C[0], C[1], C[2]], [1, 0, 0], 1.0);
      } else {
        // Crashing superhero-monster crater smash & heavy stand-up recovery
        const impact = easeOutCubic(t / 0.09);
        const rec = t < 0.24 ? 1.0 : 1.0 - smooth01((t - 0.24) / 0.34);

        shiftPelvis(0, (-0.10 - 0.32 * impact) * rec, (0.14 + 0.18 * impact) * rec);
        crouchLegs((0.40 + 0.55 * impact) * rec);
        rot('Pelvis', (0.20 + 0.14 * impact) * rec, 0, 0);
        rot('Spine', (0.34 + 0.22 * impact) * rec, 0, 0);
        rot('Chest', (0.32 + 0.24 * impact) * rec, 0, 0);
        rot('Head', (0.18 * impact) * rec, 0, 0);
        rot('Jaw', 0.58 * rec, 0, 0);
        swayCape((-0.55 - 0.45 * impact) * rec, 0);
        swayBells((-0.55 * impact) * rec, 0);

        lerp3([-0.26, 0.50, 0.82], [-0.26, -0.68, 0.68], impact, A);
        lerp3([-0.18, 0.20, 0.96], [-0.20, -0.84, 0.50], impact, B);
        lerp3([-0.14, 0.0, 0.99], [-0.16, -0.90, 0.40], impact, C);
        aim('UpperArmR', A, [1, 0, 0], rec);
        aim('ForearmR', B, [1, 0, 0], rec);
        aim('HandR', C, [1, 0, 0], rec);
        aim('UpperArmL', [-A[0], A[1], A[2]], [1, 0, 0], rec);
        aim('ForearmL', [-B[0], B[1], B[2]], [1, 0, 0], rec);
        aim('HandL', [-C[0], C[1], C[2]], [1, 0, 0], rec);
      }
    } else if (boss.state === 'move3_dash') {
      const t = boss.stateTimer;

      if (boss.subPhase === 'windup') {
        // ============================================================
        // DASH WIND-UP (0.68s): ENTIRE BODY COILED BACK FROM THE RIGHT ARM!
        // ("tüm vücuduyla sağ kolundan geri doğru gerilsin")
        // ============================================================
        const coil = easeInOutQuad(t / 0.52);
        const holdT = clamp01((t - 0.52) / 0.16);
        const extraPull = Math.sin(holdT * Math.PI * 0.5) * 0.09;
        const tremble = holdT > 0 ? Math.sin(elapsedTime * 48) * 0.04 * holdT : 0;
        const k = coil + extraPull;

        // Low sprinter crouch leaning weight far back onto rear right leg
        shiftPelvis(-0.10 * coil, -0.30 * coil, -0.22 * k);
        // Asymmetric sprinter lunge: Left foot planted forward, Right leg braced far behind!
        crouchLegs(0.62 * coil, 0.52 * coil, -0.24 * coil);

        // Strong grounded full-body right-side torque (~ -56 deg total torso twist!)
        rot('Pelvis', 0.18 * coil, -0.28 * k, 0.06 * coil);
        rot('Spine', 0.22 * coil, -0.32 * k, 0.08 * coil + tremble);
        rot('Chest', 0.20 * coil, -0.38 * k, 0.10 * coil - tremble);
        // Head stays dead-locked glaring straight forward at Santa over left shoulder!
        rot('Neck', -0.20 * coil, 0.38 * k, 0);
        rot('Head', -0.18 * coil, 0.56 * k, -0.10 * coil);
        rot('Jaw', 0.66 * coil, 0, 0);

        // Right shoulder pulled WAY BACK behind torso; Left shoulder driven forward
        rot('ShoulderR', -0.10 * k, -0.58 * k, -0.20 * k);
        rot('ShoulderL', 0.12 * coil, 0.44 * coil, 0.08 * coil);
        swayCape(0.45 * coil, -0.78 * coil);
        swayBells(-0.32 * coil, -0.45 * coil);

        const blend = smooth01(t / 0.20);
        // Right Arm coiled WAY BACK behind right hip/shoulder with a menacing panther-claw elbow bend!
        if (coil < 0.45) {
          const s = coil / 0.45;
          lerp3([-0.52, -0.55, 0.65], [-0.84, 0.08, -0.53], s, A);
          lerp3([-0.26, -0.35, 0.90], [-0.62, -0.26, -0.74], s, B);
          lerp3([-0.18, -0.25, 0.95], [-0.46, -0.28, -0.84], s, C);
        } else {
          const s = (coil - 0.45) / 0.55;
          lerp3([-0.84, 0.08, -0.53], [-0.54, 0.30, -0.79], s, A);
          lerp3([-0.62, -0.26, -0.74], [-0.22, -0.28, -0.93], s, B);
          lerp3([-0.46, -0.28, -0.84], [-0.14, -0.34, -0.93], s, C);
        }
        A[2] -= extraPull * 0.20;
        B[2] -= extraPull * 0.22;
        aim('UpperArmR', A, [0.3, 0.94, 0.15], blend);
        aim('ForearmR', B, [0.25, 0.95, 0.15], blend);
        aim('HandR', C, [0.2, 0.96, 0.15], blend);
        rot('WristChainR', -0.65 * k, -0.55 * k, 0);

        // Left Arm bent into a low predatory guard claw pointing forward at Santa!
        aim('UpperArmL', [0.44, -0.38, 0.81], [0.5, 0.85, 0.15], blend);
        aim('ForearmL', [-0.28, 0.06, 0.96], [0.4, 0.90, 0.15], blend);
        aim('HandL', [-0.34, -0.04, 0.94], [0.4, 0.90, 0.15], blend);
      } else if (boss.subPhase === 'dash') {
        // Explosive forward blitz: full-body uncoil whipping right arm all the way across front!
        const slashE = easeOutCubic(t / 0.24);
        const glide = clamp01((t - 0.24) / 0.26);

        shiftPelvis((-0.10 + 0.22 * slashE), -0.26 + glide * 0.05, -0.24 + 0.54 * slashE);
        crouchLegs(0.56, 0.52 - 0.88 * slashE, -0.24 + 0.68 * slashE);
        rot('Pelvis', 0.28, -0.31 + 0.58 * slashE, 0.06 - 0.16 * slashE);
        rot('Spine', 0.34, -0.35 + 0.72 * slashE, 0.08 - 0.18 * slashE);
        rot('Chest', 0.32, -0.42 + 0.86 * slashE, 0.10 - 0.20 * slashE);
        rot('Neck', -0.30, 0.42 - 0.58 * slashE, 0);
        rot('Head', -0.30, 0.62 - 0.78 * slashE, 0);
        rot('Jaw', 0.78, 0, 0);
        rot('ShoulderR', 0.16 * slashE, -0.62 + 1.18 * slashE, 0);
        rot('ShoulderL', -0.10, 0.44 - 0.88 * slashE, 0);
        // Cape streams almost horizontally straight behind the blazing dash!
        swayCape(0.95 + glide * 0.25, -0.78 + 1.38 * slashE);
        swayBells(0.85, -0.45 + 1.05 * slashE);

        if (slashE < 0.42) {
          const s = slashE / 0.42;
          lerp3([-0.54, 0.30, -0.79], [-0.90, 0.04, 0.42], s, A);
          lerp3([-0.22, -0.28, -0.93], [-0.74, 0.02, 0.67], s, B);
          lerp3([-0.14, -0.34, -0.93], [-0.62, 0.00, 0.78], s, C);
        } else {
          const s = (slashE - 0.42) / 0.58;
          lerp3([-0.90, 0.04, 0.42], [0.54, -0.08, 0.84], s, A);
          lerp3([-0.74, 0.02, 0.67], [0.72, -0.12, 0.68], s, B);
          lerp3([-0.62, 0.00, 0.78], [0.80, -0.16, 0.58], s, C);
        }
        aim('UpperArmR', A, [0.15, 0.96, 0.15], 1.0);
        aim('ForearmR', B, [0.15, 0.96, 0.15], 1.0);
        aim('HandR', C, [0.10, 0.97, 0.15], 1.0);
        rot('WristChainR', 0.85 * slashE, 0.90 * slashE, 0);

        // Left arm sweeps back behind hip to sell high-speed forward blitz
        aim('UpperArmL', [0.72, -0.22, -0.66], [0.3, 0.9, 0.2], slashE);
        aim('ForearmL', [0.64, -0.30, -0.70], [0.3, 0.9, 0.2], slashE);
      } else {
        // Skid-braking whip turn: leans back against momentum, arms flaring out to stabilize!
        const r = 1.0 - smooth01(t / 0.42);
        shiftPelvis(0, -0.18 * r, 0.16 * r);
        crouchLegs(0.40 * r, -0.26 * r, 0.24 * r);
        rot('Pelvis', -0.18 * r, 0.28 * r, -0.10 * r);
        rot('Spine', -0.24 * r, 0.30 * r, -0.12 * r);
        rot('Chest', -0.22 * r, 0.34 * r, -0.12 * r);
        rot('Head', 0.14 * r, -0.38 * r, 0);
        swayCape(-0.55 * r, 0.60 * r);
        swayBells(-0.48 * r, 0.48 * r);

        aim('UpperArmR', [-0.82, 0.08, 0.56], [0.3, 0.9, 0.2], r);
        aim('ForearmR', [-0.74, 0.24, 0.63], [0.3, 0.9, 0.2], r);
        aim('UpperArmL', [0.84, 0.10, -0.52], [0.3, -0.9, 0.2], r);
        aim('ForearmL', [0.76, 0.22, -0.61], [0.3, -0.9, 0.2], r);
      }
    } else if (boss.state === 'move4_slam') {
      const t = boss.stateTimer;

      if (boss.subPhase === 'windup') {
        // ============================================================
        // SLAM WIND-UP (1.20s): SLOW, HEAVY, TOWERING OVERHEAD RAISE!
        // ("slam attackte ellerini kollarıyla beraber kafasının üstüne doğru yavaşça kaldırsın")
        // Continuous slow heave across 0.00..0.96s -> quivering overhead apex 0.96..1.20s!
        // ============================================================
        const lift = easeInOutQuad(t / 0.96);
        const holdT = clamp01((t - 0.96) / 0.24);
        const dip = Math.sin(clamp01(t / 0.26) * Math.PI) * 0.10;
        const tremble = holdT > 0 ? Math.sin(elapsedTime * 46) * 0.05 * holdT : Math.sin(elapsedTime * 22) * 0.015 * lift;
        const extraArch = Math.sin(holdT * Math.PI * 0.5) * 0.06;

        // Slight gather dip at start, then rises TALL while keeping feet firmly planted on the snow!
        shiftPelvis(0, -dip + 0.06 * lift, -0.10 * (lift + extraArch));
        crouchLegs(0.24 * dip - 0.12 * lift);
        rot('Pelvis', -0.10 * (lift + extraArch), 0, tremble * 0.35);
        rot('Spine', -0.22 * (lift + extraArch), 0, tremble);
        rot('Chest', -0.28 * (lift + extraArch), 0, -tremble);
        rot('Neck', -0.14 * lift, 0, 0);
        // Head tilts slightly back as he lifts arms, then glares straight down at Santa at apex!
        rot('Head', (-0.22 * lift + 0.14 * holdT), 0, tremble * 0.8);
        rot('Jaw', 0.84 * lift, 0, 0);

        // Shoulders shrug high upward to maximize overhead reach!
        rot('ShoulderR', -0.16 * lift, -0.10 * lift, -0.62 * lift);
        rot('ShoulderL', -0.16 * lift, 0.10 * lift, 0.62 * lift);
        swayCape(0.46 * lift + 0.12 * holdT, tremble * 1.4);
        swayBells(-0.34 * lift, tremble * 2.5);

        // Both arms sweep WIDE OUTWARD and SLOWLY CLIMB STRAIGHT UP HIGH DIRECTLY OVER HIS HEAD!
        const blend = smooth01(t / 0.22);
        if (lift < 0.45) {
          const s = lift / 0.45;
          lerp3([-0.46, -0.82, 0.34], [-0.86, 0.38, 0.34], s, A);
          lerp3([-0.24, -0.58, 0.78], [-0.74, 0.60, 0.30], s, B);
          lerp3([-0.16, -0.48, 0.86], [-0.64, 0.70, 0.32], s, C);
        } else {
          const s = (lift - 0.45) / 0.55;
          lerp3([-0.86, 0.38, 0.34], [-0.18, 0.98, 0.04 - extraArch * 0.5], s, A);
          lerp3([-0.74, 0.60, 0.30], [0.14, 0.97, 0.20 - extraArch * 0.4], s, B);
          lerp3([-0.64, 0.70, 0.32], [0.16, 0.82, 0.55], s, C);
        }
        // Subtle muscular quiver at overhead apex
        A[0] += tremble * 0.6;
        B[0] += tremble * 0.8;

        // Both palms face inward/forward with identical xHint=[1,0,0] overhead!
        aim('UpperArmR', A, [1, 0, 0], blend);
        aim('ForearmR', B, [1, 0, 0], blend);
        aim('HandR', C, [1, 0, 0], blend);

        aim('UpperArmL', [-A[0] + tremble * 0.6, A[1], A[2]], [1, 0, 0], blend);
        aim('ForearmL', [-B[0] + tremble * 0.8, B[1], B[2]], [1, 0, 0], blend);
        aim('HandL', [-C[0], C[1], C[2]], [1, 0, 0], blend);
        rot('WristChainR', -0.42 * lift, 0, tremble * 3.5);
      } else {
        // ============================================================
        // SLAM CRASH (0.00..0.11s explosive vertical smash -> 0.11..0.28s crater hold -> 0.28..0.62s stand up)
        // ============================================================
        const smashE = easeOutCubic(t / 0.11);
        const recoilBounce = t > 0.11 && t < 0.28 ? Math.sin(((t - 0.11) / 0.17) * Math.PI) * 0.06 : 0;
        const rec = t < 0.28 ? 1.0 : 1.0 - smooth01((t - 0.28) / 0.34);

        shiftPelvis(0, (0.06 - 0.44 * smashE + recoilBounce) * rec, (-0.11 + 0.42 * smashE) * rec);
        crouchLegs((-0.12 + 0.96 * smashE - recoilBounce * 1.2) * rec);
        rot('Pelvis', (-0.11 + 0.34 * smashE) * rec, 0, 0);
        rot('Spine', (-0.23 + 0.72 * smashE - recoilBounce) * rec, 0, 0);
        rot('Chest', (-0.30 + 0.82 * smashE - recoilBounce) * rec, 0, 0);
        rot('Neck', (0.12 * smashE) * rec, 0, 0);
        rot('Head', (-0.08 + 0.34 * smashE) * rec, 0, 0);
        rot('Jaw', (0.84 - 0.18 * smashE) * rec, 0, 0);
        rot('ShoulderR', (-0.16 + 0.50 * smashE) * rec, 0, (-0.62 + 0.72 * smashE) * rec);
        rot('ShoulderL', (-0.16 + 0.50 * smashE) * rec, 0, (0.62 - 0.72 * smashE) * rec);
        // Cape whips high up over hunched back from the sudden vertical crash!
        swayCape((0.58 - 1.50 * smashE) * rec, 0);
        swayBells((-0.34 + 1.15 * smashE) * rec, 0);

        // Two-segment circular overhead-to-floor chop (always sweeps through FRONT, never through chest!)
        if (smashE < 0.45) {
          const s = smashE / 0.45;
          lerp3([-0.18, 0.98, 0.01], [-0.24, 0.22, 0.94], s, A);
          lerp3([0.14, 0.97, 0.18], [-0.14, 0.04, 0.99], s, B);
          lerp3([0.16, 0.82, 0.55], [-0.10, -0.14, 0.98], s, C);
        } else {
          const s = (smashE - 0.45) / 0.55;
          lerp3([-0.24, 0.22, 0.94], [-0.24, -0.68, 0.69], s, A);
          lerp3([-0.14, 0.04, 0.99], [-0.12, -0.85, 0.51], s, B);
          lerp3([-0.10, -0.14, 0.98], [-0.08, -0.90, 0.42], s, C);
        }
        aim('UpperArmR', A, [1, 0, 0], rec);
        aim('ForearmR', B, [1, 0, 0], rec);
        aim('HandR', C, [1, 0, 0], rec);
        aim('UpperArmL', [-A[0], A[1], A[2]], [1, 0, 0], rec);
        aim('ForearmL', [-B[0], B[1], B[2]], [1, 0, 0], rec);
        aim('HandL', [-C[0], C[1], C[2]], [1, 0, 0], rec);
        rot('WristChainR', (0.75 * smashE) * rec, 0, 0);
      }
    } else if (boss.state === 'move5_grab') {
      const t = boss.stateTimer;

      if (boss.subPhase === 'windup') {
        // ============================================================
        // GRAB WIND-UP (0.42s): Opens BOTH arms wide sideways in an unmistakable grab stance!
        // ============================================================
        const open = easeOutBack(t / 0.34, 0.9);
        const k = clamp01(t / 0.34);
        const tremble = t > 0.24 ? Math.sin(elapsedTime * 44) * 0.035 : 0;

        shiftPelvis(0, -0.18 * k, -0.06 * k);
        crouchLegs(0.42 * k);
        rot('Pelvis', 0.12 * k, 0, tremble * 0.5);
        rot('Spine', 0.18 * k, 0, tremble);
        rot('Chest', 0.16 * k, 0, -tremble);
        rot('Neck', -0.14 * k, 0, 0);
        rot('Head', -0.16 * k, 0, 0);
        rot('Jaw', 0.76 * k, 0, 0);
        rot('ShoulderR', 0.06 * k, -0.26 * k, -0.24 * k);
        rot('ShoulderL', 0.06 * k, 0.26 * k, 0.24 * k);
        swayCape(0.42 * k, tremble * 1.4);
        swayBells(-0.34 * k, tremble * 2.2);

        const blend = smooth01(t / 0.16);
        lerp3([-0.55, -0.58, 0.60], [-0.96, 0.12, 0.24], clamp01(open), A);
        lerp3([-0.34, -0.45, 0.82], [-0.92, 0.15, 0.36], clamp01(open), B);
        lerp3([-0.24, -0.35, 0.90], [-0.84, 0.12, 0.52], clamp01(open), C);
        aim('UpperArmR', A, [0.2, 0.95, 0.2], blend);
        aim('ForearmR', B, [0.2, 0.95, 0.2], blend);
        aim('HandR', C, [0.15, 0.96, 0.2], blend);

        aim('UpperArmL', [-A[0], A[1], A[2]], [0.2, -0.95, 0.2], blend);
        aim('ForearmL', [-B[0], B[1], B[2]], [0.2, -0.95, 0.2], blend);
        aim('HandL', [-C[0], C[1], C[2]], [0.15, -0.96, 0.2], blend);
      } else if (boss.subPhase === 'run') {
        // ============================================================
        // GRAB RUN: Predatory sprint straight at Santa with BOTH arms flung wide sideways!
        // Layered cleanly over fast Walk clip so legs pump furiously while arms stay wide open!
        // ============================================================
        const stride = Math.sin(elapsedTime * 12.5);
        const bob = Math.abs(stride) * 0.06;

        rot('Spine', 0.26, stride * 0.09, stride * 0.06);
        rot('Chest', 0.24, stride * 0.11, -stride * 0.05);
        rot('Neck', -0.18, -stride * 0.10, 0);
        rot('Head', -0.26, -stride * 0.12, 0);
        rot('Jaw', 0.72 + bob * 1.4, 0, 0);
        rot('ShoulderR', 0.10, -0.24, -0.20);
        rot('ShoulderL', 0.10, 0.24, 0.20);
        swayCape(0.86 + bob * 1.8, stride * 0.26);
        swayBells(0.55, stride * 0.42);

        const armPump = stride * 0.10;
        aim('UpperArmR', [-0.95, 0.10 + bob, 0.28 + armPump], [0.2, 0.96, 0.2], 1.0);
        aim('ForearmR', [-0.90, 0.12 + bob, 0.42 + armPump], [0.2, 0.96, 0.2], 1.0);
        aim('HandR', [-0.82, 0.10 + bob, 0.56 + armPump], [0.15, 0.96, 0.2], 1.0);

        aim('UpperArmL', [0.95, 0.10 + bob, 0.28 - armPump], [0.2, -0.96, 0.2], 1.0);
        aim('ForearmL', [0.90, 0.12 + bob, 0.42 - armPump], [0.2, -0.96, 0.2], 1.0);
        aim('HandL', [0.82, 0.10 + bob, 0.56 - armPump], [0.15, -0.96, 0.2], 1.0);
      } else if (boss.subPhase === 'reach') {
        // ============================================================
        // GRAB REACH (0.56s): Explosive forward right-arm snatch lunge!
        // ============================================================
        const lungeE = easeOutCubic(t / 0.24);
        const extend = smooth01(t / 0.20);

        shiftPelvis(0.10 * lungeE, -0.22 * lungeE, 0.34 * lungeE);
        crouchLegs(0.48 * lungeE, -0.34 * lungeE, 0.46 * lungeE);
        rot('Pelvis', 0.20 * lungeE, 0.24 * lungeE, -0.06 * lungeE);
        rot('Spine', 0.30 * lungeE, 0.34 * lungeE, -0.08 * lungeE);
        rot('Chest', 0.32 * lungeE, 0.44 * lungeE, -0.08 * lungeE);
        // Eyes stay dead-locked straight onto Santa!
        rot('Neck', -0.20 * lungeE, -0.34 * lungeE, 0);
        rot('Head', -0.24 * lungeE, -0.44 * lungeE, 0);
        rot('Jaw', 0.85, 0, 0);
        rot('ShoulderR', 0.24 * lungeE, 0.58 * lungeE, 0.14 * lungeE);
        rot('ShoulderL', -0.10 * lungeE, -0.48 * lungeE, 0.18 * lungeE);
        swayCape(0.92 * lungeE, 0.52 * lungeE);
        swayBells(0.72 * lungeE, 0.55 * lungeE);

        // Right arm darts from wide sideways straight forward to snatch Santa!
        lerp3([-0.95, 0.12, 0.28], [-0.18, 0.08, 0.98], extend, A);
        lerp3([-0.90, 0.14, 0.42], [-0.08, 0.04, 0.99], extend, B);
        lerp3([-0.82, 0.12, 0.56], [-0.04, 0.02, 1.00], extend, C);
        aim('UpperArmR', A, [0.15, 0.96, 0.15], 1.0);
        aim('ForearmR', B, [0.15, 0.96, 0.15], 1.0);
        aim('HandR', C, [0.10, 0.97, 0.15], 1.0);
        rot('WristChainR', 0.55 * lungeE, 0.35 * lungeE, 0);

        // Left arm whips back behind hip to maximize right-arm forward reach!
        lerp3([0.95, 0.12, 0.28], [0.76, -0.16, -0.63], extend, A);
        lerp3([0.90, 0.14, 0.42], [0.68, -0.24, -0.69], extend, B);
        aim('UpperArmL', A, [0.3, -0.92, 0.2], 1.0);
        aim('ForearmL', B, [0.3, -0.92, 0.2], 1.0);
      } else if (boss.subPhase === 'hold_throw') {
        // ============================================================
        // GRAB SUCCESS -> CINEMATIC HOIST (0..0.38s) -> DEEP WIND-BACK (0.38..0.80s)
        // -> EXPLOSIVE FORWARD HURL (0.80..0.98s) -> FOLLOW-THROUGH (0.98..1.32s)
        // ============================================================
        if (t < 0.38) {
          // 1. Snatch & Hoist Santa high into the air in Grinch's giant right fist!
          const lift = easeOutCubic(t / 0.32);
          shiftPelvis(-0.04 * lift, -0.06 * (1 - lift) + 0.06 * lift, 0.18 * (1 - lift));
          crouchLegs(0.26 * (1 - lift));
          rot('Pelvis', 0.12 * (1 - lift) - 0.08 * lift, 0.18 * (1 - lift) - 0.10 * lift, 0);
          rot('Spine', 0.22 * (1 - lift) - 0.18 * lift, 0.24 * (1 - lift) - 0.12 * lift, 0);
          rot('Chest', 0.24 * (1 - lift) - 0.22 * lift, 0.30 * (1 - lift) - 0.16 * lift, 0);
          rot('Head', -0.24 * lift, -0.14 * (1 - lift) + 0.14 * lift, 0);
          rot('Jaw', 0.88, 0, 0);
          rot('ShoulderR', -0.16 * lift, 0.20 * (1 - lift) - 0.22 * lift, -0.42 * lift);
          swayCape(0.45 * lift, -0.25 * lift);
          swayBells(-0.32 * lift, -0.22 * lift);

          lerp3([-0.18, 0.08, 0.98], [-0.36, 0.78, 0.50], lift, A);
          lerp3([-0.08, 0.04, 0.99], [-0.20, 0.90, 0.38], lift, B);
          lerp3([-0.04, 0.02, 1.00], [-0.14, 0.88, 0.45], lift, C);
          aim('UpperArmR', A, [0.3, 0.92, 0.2], 1.0);
          aim('ForearmR', B, [0.3, 0.92, 0.2], 1.0);
          aim('HandR', C, [0.25, 0.94, 0.2], 1.0);

          aim('UpperArmL', [0.84, 0.18, 0.50], [0.3, -0.92, 0.2], 1.0);
          aim('ForearmL', [0.76, 0.36, 0.54], [0.3, -0.92, 0.2], 1.0);
        } else if (t < 0.80) {
          // 2. Deep menacing full-body right-side wind-back (coiling up to hurl Santa!)
          const coil = easeInOutQuad((t - 0.38) / 0.34);
          const holdT = clamp01((t - 0.72) / 0.08);
          const tremble = Math.sin(elapsedTime * 46) * (0.02 + 0.035 * holdT);
          const k = coil + holdT * 0.06;

          shiftPelvis(-0.10 * k, 0.06 - 0.18 * k, -0.20 * k);
          crouchLegs(0.36 * k, 0.34 * k, -0.18 * k);
          rot('Pelvis', -0.08 + 0.14 * k, -0.10 - 0.24 * k, 0.06 * k);
          rot('Spine', -0.18 - 0.08 * k, -0.12 - 0.32 * k, 0.08 * k + tremble);
          rot('Chest', -0.22 - 0.10 * k, -0.16 - 0.42 * k, 0.10 * k - tremble);
          // Eyes stay locked forward toward the throw target!
          rot('Neck', 0.06 * k, 0.36 * k, 0);
          rot('Head', -0.24 + 0.26 * k, 0.14 + 0.52 * k, -0.08 * k);
          rot('Jaw', 0.92, 0, 0);
          rot('ShoulderR', -0.16 - 0.10 * k, -0.22 - 0.46 * k, -0.42 - 0.16 * k);
          rot('ShoulderL', 0.12 * k, 0.36 * k, 0.10 * k);
          swayCape(0.45 + 0.22 * k, -0.25 - 0.52 * k);
          swayBells(-0.32 - 0.16 * k, -0.22 - 0.38 * k);

          lerp3([-0.36, 0.78, 0.50], [-0.82, 0.48, -0.32 - holdT * 0.12], coil, A);
          lerp3([-0.20, 0.90, 0.38], [-0.66, 0.60, -0.45 - holdT * 0.14], coil, B);
          lerp3([-0.14, 0.88, 0.45], [-0.54, 0.56, -0.62], coil, C);
          aim('UpperArmR', A, [0.3, 0.92, 0.2], 1.0);
          aim('ForearmR', B, [0.25, 0.94, 0.2], 1.0);
          aim('HandR', C, [0.2, 0.95, 0.2], 1.0);

          // Left arm points forward like a javelin thrower sighting his target!
          lerp3([0.84, 0.18, 0.50], [0.24, 0.10, 0.96], coil, A);
          lerp3([0.76, 0.36, 0.54], [-0.04, 0.06, 0.99], coil, B);
          aim('UpperArmL', A, [0.4, -0.88, 0.2], 1.0);
          aim('ForearmL', B, [0.3, -0.92, 0.2], 1.0);
        } else {
          // 3. Explosive forward hurl (0.80..0.98s) & heavy follow-through recovery (0.98..1.32s)!
          const hurlE = easeOutCubic((t - 0.80) / 0.18);
          const rec = t < 1.02 ? 1.0 : 1.0 - smooth01((t - 1.02) / 0.30);

          shiftPelvis(
            (-0.10 + 0.24 * hurlE) * rec,
            (-0.12 - 0.12 * hurlE) * rec,
            (-0.20 + 0.62 * hurlE) * rec
          );
          crouchLegs((0.36 + 0.18 * hurlE) * rec, (0.34 - 0.68 * hurlE) * rec, (-0.18 + 0.54 * hurlE) * rec);
          rot('Pelvis', (0.06 + 0.20 * hurlE) * rec, (-0.34 + 0.68 * hurlE) * rec, (0.06 - 0.16 * hurlE) * rec);
          rot('Spine', (-0.26 + 0.68 * hurlE) * rec, (-0.44 + 0.88 * hurlE) * rec, (0.08 - 0.18 * hurlE) * rec);
          rot('Chest', (-0.32 + 0.76 * hurlE) * rec, (-0.58 + 1.10 * hurlE) * rec, (0.10 - 0.20 * hurlE) * rec);
          rot('Neck', (-0.10 * hurlE) * rec, (0.36 - 0.62 * hurlE) * rec, 0);
          rot('Head', (0.02 - 0.12 * hurlE) * rec, (0.66 - 0.92 * hurlE) * rec, 0);
          rot('Jaw', (0.92 - 0.28 * hurlE) * rec, 0, 0);
          rot('ShoulderR', (-0.26 + 0.62 * hurlE) * rec, (-0.68 + 1.36 * hurlE) * rec, (-0.58 + 0.72 * hurlE) * rec);
          rot('ShoulderL', (0.12 - 0.24 * hurlE) * rec, (0.36 - 0.88 * hurlE) * rec, 0);
          swayCape((0.67 + 0.52 * hurlE) * rec, (-0.77 + 1.50 * hurlE) * rec);
          swayBells((-0.48 + 1.24 * hurlE) * rec, (-0.60 + 1.28 * hurlE) * rec);

          if (hurlE < 0.42) {
            const s = hurlE / 0.42;
            lerp3([-0.82, 0.48, -0.44], [-0.22, 0.28, 0.93], s, A);
            lerp3([-0.66, 0.60, -0.59], [-0.10, 0.22, 0.97], s, B);
            lerp3([-0.54, 0.56, -0.62], [-0.04, 0.18, 0.98], s, C);
          } else {
            const s = (hurlE - 0.42) / 0.58;
            lerp3([-0.22, 0.28, 0.93], [0.46, -0.20, 0.86], s, A);
            lerp3([-0.10, 0.22, 0.97], [0.64, -0.24, 0.73], s, B);
            lerp3([-0.04, 0.18, 0.98], [0.74, -0.26, 0.62], s, C);
          }
          aim('UpperArmR', A, [0.2, 0.95, 0.2], rec);
          aim('ForearmR', B, [0.2, 0.95, 0.2], rec);
          aim('HandR', C, [0.15, 0.96, 0.2], rec);
          rot('WristChainR', (0.85 * hurlE) * rec, (0.85 * hurlE) * rec, 0);

          aim('UpperArmL', [0.78, -0.20, -0.58], [0.3, -0.9, 0.2], hurlE * rec);
          aim('ForearmL', [0.70, -0.30, -0.64], [0.3, -0.9, 0.2], hurlE * rec);
        }
      } else {
        // WHIFF RECOVERY (0.58s): Overextended missed grab stumble -> stand back up
        const r = 1.0 - smooth01(t / 0.58);
        shiftPelvis(0.08 * r, -0.20 * r, 0.28 * r);
        crouchLegs(0.44 * r, -0.24 * r, 0.34 * r);
        rot('Pelvis', 0.22 * r, 0.20 * r, 0);
        rot('Spine', 0.34 * r, 0.28 * r, 0);
        rot('Chest', 0.34 * r, 0.34 * r, 0);
        rot('Head', -0.18 * r, -0.32 * r, 0);
        rot('Jaw', 0.45 * r, 0, 0);
        swayCape(-0.38 * r, 0.40 * r);
        swayBells(-0.32 * r, 0.32 * r);

        aim('UpperArmR', [-0.16, -0.14, 0.98], [0.2, 0.95, 0.2], r);
        aim('ForearmR', [-0.06, -0.20, 0.98], [0.2, 0.95, 0.2], r);
        aim('HandR', [-0.04, -0.22, 0.97], [0.2, 0.95, 0.2], r);
        aim('UpperArmL', [0.72, -0.22, -0.66], [0.3, -0.9, 0.2], r);
        aim('ForearmL', [0.64, -0.30, -0.70], [0.3, -0.9, 0.2], r);
      }
    } else if (boss.state === 'move_backdash') {
      // Athletic airborne backward vault: legs tucked, torso leaning into hop, arms flung defensively forward!
      const p = clamp01(boss.stateTimer / 0.38);
      const vault = Math.sin(p * Math.PI);
      shiftPelvis(0, -0.16 * vault, -0.12 * vault);
      rot('ThighR', -0.72 * vault, 0, -0.16 * vault);
      rot('ShinR', 1.15 * vault, 0, 0);
      rot('ThighL', -0.62 * vault, 0, 0.16 * vault);
      rot('ShinL', 1.02 * vault, 0, 0);
      rot('Pelvis', 0.16 * vault, 0, 0);
      rot('Spine', 0.32 * vault, 0, 0);
      rot('Chest', 0.28 * vault, 0, 0);
      rot('Head', -0.26 * vault, 0, 0);
      rot('Jaw', 0.38 * vault, 0, 0);
      // Cape billows forward toward Santa as Grinch jets backward!
      swayCape(-0.82 * vault, 0);
      swayBells(-0.62 * vault, 0);

      aim('UpperArmR', [-0.62, -0.12, 0.78], [0.4, 0.85, 0.3], vault);
      aim('ForearmR', [-0.40, 0.18, 0.90], [0.3, 0.90, 0.2], vault);
      aim('UpperArmL', [0.62, -0.12, 0.78], [0.4, -0.85, 0.3], vault);
      aim('ForearmL', [0.40, 0.18, 0.90], [0.3, -0.90, 0.2], vault);
    } else if (boss.state === 'move_heal' && boss.subPhase === 'eating') {
      // Hunched primal feast: clutching kicking deer in both claws & vigorously chomping!
      const chomp = Math.pow(Math.abs(Math.sin(elapsedTime * 8.8)), 0.75);
      const blend = smooth01(boss.stateTimer / 0.22);
      shiftPelvis(0, -0.18 * blend, 0.10 * blend);
      crouchLegs(0.32 * blend);
      rot('Spine', (0.30 + chomp * 0.08) * blend, 0, 0);
      rot('Chest', (0.28 + chomp * 0.10) * blend, 0, 0);
      rot('Head', (0.28 + chomp * 0.24) * blend, Math.sin(elapsedTime * 4.4) * 0.12, 0);
      rot('Jaw', (0.14 + chomp * 0.82) * blend, 0, 0);
      swayCape(-0.18 * blend, 0);

      const lift = chomp * 0.10;
      aim('UpperArmR', [-0.34, -0.36 + lift, 0.87], [1, 0, 0], blend);
      aim('ForearmR', [0.34, 0.16 + lift, 0.92], [0.5, 0.8, 0.2], blend);
      aim('HandR', [0.46, 0.20 + lift, 0.86], [0.5, 0.8, 0.2], blend);
      aim('UpperArmL', [0.34, -0.36 + lift, 0.87], [1, 0, 0], blend);
      aim('ForearmL', [-0.34, 0.16 + lift, 0.92], [0.5, -0.8, 0.2], blend);
      aim('HandL', [-0.46, 0.20 + lift, 0.86], [0.5, -0.8, 0.2], blend);
    }

    // Smooth crossfade from previous pose whenever state/subPhase transitions!
    if (boss._poseBlendDur > 0 && boss._poseBlendTime < boss._poseBlendDur) {
      boss._poseBlendTime += dt;
      const alpha = smooth01(boss._poseBlendTime / boss._poseBlendDur);
      for (let k = 0; k < boss._boneList.length; k++) {
        const bn = boss._boneList[k];
        this._qTarget.copy(bn.quaternion);
        bn.quaternion.copy(boss._fromBoneQuats[bn.name]).slerp(this._qTarget, alpha);
      }
      if (b.Pelvis) {
        b.Pelvis.position.lerpVectors(boss._fromPelvisPos, b.Pelvis.position, alpha);
      }
    }

    // Snapshot final posed transforms for next frame's potential crossfade
    for (let k = 0; k < boss._boneList.length; k++) {
      const bn = boss._boneList[k];
      boss._prevBoneQuats[bn.name].copy(bn.quaternion);
    }
    if (b.Pelvis) {
      boss._prevPelvisPos.copy(b.Pelvis.position);
    }
    boss._hasPrevPose = true;
  }

  // Subtle bone-anchored telegraph VFX: glowing hands at apex, snow kick-up during Dash/Jump coil, claw slash trails!
  _updatePoseVfx(boss, dt, elapsedTime) {
    const basePulse = 1.0 + Math.sin(elapsedTime * 5.8 + boss.id) * 0.14;
    let eyeScale = 1.05 * basePulse;
    let eyeOpacity = 0.82;
    let eyeColorHex = null;

    let handRInt = 0;
    let handRColor = 0xffaa2b;
    let handLInt = 0;
    let handLColor = 0xffaa2b;

    const t = boss.stateTimer;
    const sc = boss.scale;

    if (boss.state === 'move4_slam') {
      if (boss.subPhase === 'windup') {
        const charge = clamp01(t / 1.2);
        const apex = smooth01((t - 0.65) / 0.35);
        handRInt = apex * (0.85 + Math.sin(elapsedTime * 34) * 0.15);
        handLInt = handRInt;
        handRColor = 0xff8c1a;
        handLColor = 0xff8c1a;
        eyeScale = (1.35 + 0.85 * apex) * basePulse;
        eyeOpacity = 0.85 + 0.15 * apex;
        eyeColorHex = 0xffb830;

        // One-shot overhead apex flare burst right as both hands reach towering peak!
        if (!boss.vfxApexFired && t >= 0.94) {
          boss.vfxApexFired = true;
          boss.getBoneWorldPos('HandR', this._vfxPosA);
          boss.getBoneWorldPos('HandL', this._vfxPosB);
          this.particles.spawnBurst(this._vfxPosA, {
            count: 7,
            palette: ['gold', 'amber', 'flashWhite'],
            speed: 3.6,
            upward: 2.2,
            life: 0.36,
            scale: 0.95 * sc
          });
          this.particles.spawnBurst(this._vfxPosB, {
            count: 7,
            palette: ['gold', 'amber', 'flashWhite'],
            speed: 3.6,
            upward: 2.2,
            life: 0.36,
            scale: 0.95 * sc
          });
        }
        // Light snow swirl gathering under his rising stance
        boss.vfxDustAccum += dt * (3 + 7 * charge);
        if (boss.vfxDustAccum >= 1) {
          boss.vfxDustAccum -= 1;
          this._vfxPosA.set(
            boss.position.x + (Math.random() - 0.5) * 1.6 * sc,
            boss.position.y + 0.25,
            boss.position.z + (Math.random() - 0.5) * 1.6 * sc
          );
          this.particles.spawnBurst(this._vfxPosA, {
            count: 1,
            palette: ['white', 'ice', 'amber'],
            speed: 1.8,
            upward: 3.4,
            life: 0.42,
            scale: 0.75 * sc
          });
        }
      } else if (t < 0.22) {
        const fade = 1 - t / 0.22;
        handRInt = fade * 0.9;
        handLInt = fade * 0.9;
        handRColor = 0xff6210;
        handLColor = 0xff6210;
      }
    } else if (boss.state === 'move3_dash') {
      if (boss.subPhase === 'windup') {
        const coil = smooth01((t - 0.16) / 0.40);
        handRInt = coil * (0.9 + Math.sin(elapsedTime * 38) * 0.1);
        handRColor = 0xeb8900;
        eyeScale = (1.35 + 0.65 * coil) * basePulse;
        eyeColorHex = 0xeb8900;

        // Scraping snow dust kicking up from braced sprinter feet!
        if (t >= 0.14 && t <= 0.65) {
          boss.vfxDustAccum += dt * 15;
          if (boss.vfxDustAccum >= 1) {
            boss.vfxDustAccum -= 1;
            boss.getBoneWorldPos('FootR', this._vfxPosA);
            this._vfxPosA.y = boss.position.y + 0.15;
            this.particles.spawnBurst(this._vfxPosA, {
              count: 2,
              palette: ['white', 'ice'],
              speed: 3.8,
              upward: 1.9,
              life: 0.38,
              scale: 0.85 * sc
            });
          }
        }
        if (!boss.vfxApexFired && t >= 0.50) {
          boss.vfxApexFired = true;
          boss.getBoneWorldPos('HandR', this._vfxPosA);
          this.particles.spawnBurst(this._vfxPosA, {
            count: 8,
            palette: ['dashOrange', 'gold', 'flashWhite'],
            speed: 4.2,
            upward: 1.8,
            life: 0.34,
            scale: 0.95 * sc
          });
        }
      } else if (boss.subPhase === 'dash') {
        const fade = 1 - clamp01(t / 0.42);
        handRInt = 0.85 * fade;
        handRColor = 0xeb8900;
        eyeScale = 1.75 * basePulse;
        eyeColorHex = 0xeb8900;

        // Claw slash sparks + snow wake during the explosive dash!
        boss.vfxTrailAccum += dt * 36;
        while (boss.vfxTrailAccum >= 1) {
          boss.vfxTrailAccum -= 1;
          boss.getBoneWorldPos('HandR', this._vfxPosA);
          this.particles.spawnBurst(this._vfxPosA, {
            count: 1,
            palette: ['dashOrange', 'gold', 'white'],
            speed: 2.6,
            upward: 1.2,
            life: 0.28,
            scale: 0.9 * sc
          });
        }
      }
    } else if (boss.state === 'move1_combo') {
      if (boss.subPhase === 'hit1') {
        if (t < 0.60) {
          const glow = smooth01((t - 0.24) / 0.30);
          handRInt = glow * 0.78;
          handRColor = 0xffb326;
          if (!boss.vfxApexFired && t >= 0.48) {
            boss.vfxApexFired = true;
            boss.getBoneWorldPos('HandR', this._vfxPosA);
            this.particles.spawnBurst(this._vfxPosA, {
              count: 6,
              palette: ['gold', 'flashWhite', 'amber'],
              speed: 3.4,
              upward: 1.5,
              life: 0.30,
              scale: 0.85 * sc
            });
          }
        } else if (t < 0.84) {
          handRInt = 0.85 * (1 - (t - 0.60) / 0.24);
          handRColor = 0xff9420;
          boss.vfxTrailAccum += dt * 40;
          while (boss.vfxTrailAccum >= 1) {
            boss.vfxTrailAccum -= 1;
            boss.getBoneWorldPos('HandR', this._vfxPosA);
            this.particles.spawnBurst(this._vfxPosA, {
              count: 1,
              palette: ['gold', 'amber', 'white'],
              speed: 2.5,
              upward: 1.0,
              life: 0.26,
              scale: 0.85 * sc
            });
          }
        }
      } else if (boss.subPhase === 'hit2') {
        if (t < 0.58) {
          const glow = smooth01((t - 0.22) / 0.30);
          handLInt = glow * 0.80;
          handLColor = 0x7ce6ff;
          if (!boss.vfxApexFired && t >= 0.46) {
            boss.vfxApexFired = true;
            boss.getBoneWorldPos('HandL', this._vfxPosB);
            this.particles.spawnBurst(this._vfxPosB, {
              count: 6,
              palette: ['ice', 'cyan', 'flashWhite'],
              speed: 3.4,
              upward: 1.5,
              life: 0.30,
              scale: 0.85 * sc
            });
          }
        } else if (t < 0.82) {
          handLInt = 0.85 * (1 - (t - 0.58) / 0.24);
          handLColor = 0x9ef0ff;
          boss.vfxTrailAccum += dt * 40;
          while (boss.vfxTrailAccum >= 1) {
            boss.vfxTrailAccum -= 1;
            boss.getBoneWorldPos('HandL', this._vfxPosB);
            this.particles.spawnBurst(this._vfxPosB, {
              count: 1,
              palette: ['ice', 'white', 'gold'],
              speed: 2.5,
              upward: 1.0,
              life: 0.26,
              scale: 0.85 * sc
            });
          }
        }
      } else if (boss.subPhase === 'hit3_heavy') {
        if (t < 0.92) {
          const glow = smooth01((t - 0.35) / 0.45);
          handRInt = glow * (0.95 + Math.sin(elapsedTime * 36) * 0.1);
          handLInt = handRInt;
          handRColor = 0xeb8900;
          handLColor = 0xeb8900;
          eyeScale = (1.35 + 0.95 * glow) * basePulse;
          eyeOpacity = 0.95;
          eyeColorHex = 0xeb8900;
          if (!boss.vfxApexFired && t >= 0.72) {
            boss.vfxApexFired = true;
            boss.getBoneWorldPos('HandR', this._vfxPosA);
            boss.getBoneWorldPos('HandL', this._vfxPosB);
            this.particles.spawnBurst(this._vfxPosA, {
              count: 8,
              palette: ['dashOrange', 'gold', 'flashWhite'],
              speed: 4.0,
              upward: 2.0,
              life: 0.34,
              scale: 1.0 * sc
            });
            this.particles.spawnBurst(this._vfxPosB, {
              count: 8,
              palette: ['dashOrange', 'gold', 'flashWhite'],
              speed: 4.0,
              upward: 2.0,
              life: 0.34,
              scale: 1.0 * sc
            });
          }
        } else if (t < 1.18) {
          const fade = 1 - (t - 0.92) / 0.26;
          handRInt = fade * 0.95;
          handLInt = fade * 0.95;
          handRColor = 0xeb8900;
          handLColor = 0xeb8900;
          boss.vfxTrailAccum += dt * 36;
          while (boss.vfxTrailAccum >= 1) {
            boss.vfxTrailAccum -= 1;
            boss.getBoneWorldPos('HandR', this._vfxPosA);
            boss.getBoneWorldPos('HandL', this._vfxPosB);
            this.particles.spawnBurst(this._vfxPosA, {
              count: 1,
              palette: ['dashOrange', 'gold'],
              speed: 2.8,
              upward: 1.0,
              life: 0.25,
              scale: 0.95 * sc
            });
            this.particles.spawnBurst(this._vfxPosB, {
              count: 1,
              palette: ['dashOrange', 'gold'],
              speed: 2.8,
              upward: 1.0,
              life: 0.25,
              scale: 0.95 * sc
            });
          }
        }
      }
    } else if (boss.state === 'move2_jump') {
      if (boss.subPhase === 'windup') {
        const coil = smooth01(t / 0.55);
        handRInt = coil * 0.72;
        handLInt = coil * 0.72;
        handRColor = 0xe3eb00;
        handLColor = 0xe3eb00;
        eyeScale = (1.35 + 0.7 * coil) * basePulse;
        eyeColorHex = 0xe3eb00;
        if (t >= 0.34) {
          boss.vfxDustAccum += dt * 14;
          if (boss.vfxDustAccum >= 1) {
            boss.vfxDustAccum -= 1;
            this._vfxPosA.set(
              boss.position.x + (Math.random() - 0.5) * 1.4 * sc,
              boss.position.y + 0.16,
              boss.position.z + (Math.random() - 0.5) * 1.4 * sc
            );
            this.particles.spawnBurst(this._vfxPosA, {
              count: 2,
              palette: ['white', 'ice', 'neonYellow'],
              speed: 3.6,
              upward: 2.1,
              life: 0.36,
              scale: 0.85 * sc
            });
          }
        }
      } else if (boss.subPhase === 'airborne') {
        handRInt = 0.88;
        handLInt = 0.88;
        handRColor = 0xe3eb00;
        handLColor = 0xe3eb00;
        eyeScale = 1.95 * basePulse;
        eyeColorHex = 0xe3eb00;
      }
    } else if (boss.state === 'move5_grab') {
      if (boss.subPhase === 'windup' || boss.subPhase === 'run') {
        const pulse = 0.82 + Math.sin(elapsedTime * 34) * 0.18;
        const ramp = boss.subPhase === 'windup' ? smooth01(t / 0.26) : 1.0;
        handRInt = ramp * pulse * 0.92;
        handLInt = ramp * pulse * 0.82;
        handRColor = 0xff0820;
        handLColor = 0xd9041c;
        eyeScale = (1.35 + 0.80 * ramp) * basePulse;
        eyeOpacity = 0.95;
        eyeColorHex = 0xff0820;

        // Kicked-up snow & crimson sparks during his open-arms sprint!
        if (boss.subPhase === 'run') {
          boss.vfxDustAccum += dt * 18;
          if (boss.vfxDustAccum >= 1) {
            boss.vfxDustAccum -= 1;
            this._vfxPosA.set(
              boss.position.x + (Math.random() - 0.5) * 1.4 * sc,
              boss.position.y + 0.18,
              boss.position.z + (Math.random() - 0.5) * 1.4 * sc
            );
            this.particles.spawnBurst(this._vfxPosA, {
              count: 2,
              palette: ['white', 'ice', 'bloodBright'],
              speed: 4.2,
              upward: 2.2,
              life: 0.36,
              scale: 0.85 * sc
            });
          }
        }
      } else if (boss.subPhase === 'reach') {
        // Intense crimson focus into the reaching RIGHT HAND!
        const fade = t < 0.44 ? 1.0 : 1.0 - clamp01((t - 0.44) / 0.12);
        handRInt = 1.05 * fade;
        handRColor = 0xff0018;
        handLInt = 0.15 * fade;
        handLColor = 0xd9041c;
        eyeScale = 2.05 * basePulse;
        eyeOpacity = 0.98;
        eyeColorHex = 0xff0018;

        if (!boss.vfxApexFired && t >= 0.04) {
          boss.vfxApexFired = true;
          boss.getBoneWorldPos('HandR', this._vfxPosA);
          this.particles.spawnBurst(this._vfxPosA, {
            count: 9,
            palette: ['bloodBright', 'red', 'blood', 'flashWhite'],
            speed: 4.5,
            upward: 1.8,
            life: 0.32,
            scale: 1.0 * sc
          });
        }
        if (t < 0.44) {
          boss.vfxTrailAccum += dt * 42;
          while (boss.vfxTrailAccum >= 1) {
            boss.vfxTrailAccum -= 1;
            boss.getBoneWorldPos('HandR', this._vfxPosA);
            this.particles.spawnBurst(this._vfxPosA, {
              count: 1,
              palette: ['bloodBright', 'red', 'blood'],
              speed: 2.8,
              upward: 1.2,
              life: 0.26,
              scale: 0.95 * sc
            });
          }
        }
      } else if (boss.subPhase === 'hold_throw') {
        const preRelease = t < 0.88;
        const fade = preRelease ? 1.0 : 1.0 - clamp01((t - 0.88) / 0.32);
        handRInt = (0.95 + Math.sin(elapsedTime * 36) * 0.12) * fade;
        handRColor = 0xff0820;
        eyeScale = (1.35 + 0.85 * fade) * basePulse;
        eyeColorHex = 0xff0820;
      }
    }

    // Apply Eye Halo dynamic surge (remember: eyeHalo on Head bone inherits boss.scale automatically!)
    const eyeScaleMul = boss._eyeHaloOnHead ? 1.0 : sc;
    boss.eyeHalo.scale.setScalar(eyeScale * eyeScaleMul);
    boss.eyeHaloMat.opacity = eyeOpacity;
    if (eyeColorHex !== null) {
      boss.eyeHaloMat.color.setHex(eyeColorHex);
    } else {
      boss.eyeHaloMat.color.copy(boss.baseEyeColor);
    }

    // Apply Hand Halos (parented to HandR / HandL so they inherit boss.scale automatically)
    if (handRInt > 0.02) {
      boss.handHaloR.visible = true;
      boss.handHaloMatR.color.setHex(handRColor);
      boss.handHaloMatR.opacity = clamp01(handRInt) * 0.88;
      boss.handHaloR.scale.setScalar(0.85 + handRInt * 0.95);
    } else {
      boss.handHaloR.visible = false;
    }

    if (handLInt > 0.02) {
      boss.handHaloL.visible = true;
      boss.handHaloMatL.color.setHex(handLColor);
      boss.handHaloMatL.opacity = clamp01(handLInt) * 0.88;
      boss.handHaloL.scale.setScalar(0.85 + handLInt * 0.95);
    } else {
      boss.handHaloL.visible = false;
    }

    // Keep golden stun stars centered right above Grinch's actual slumped Head bone!
    if (boss.state === 'stunned' && boss.bones.Head) {
      boss.getBoneWorldPos('Head', this._vfxPosA);
      boss.root.worldToLocal(this._vfxPosA);
      boss.stunStarsGroup.position.set(
        this._vfxPosA.x,
        this._vfxPosA.y + 0.72 * sc,
        this._vfxPosA.z
      );
    }
  }

  update(playerState, playerController, dt, elapsedTime) {
    if (this.monsters.length === 0) return [];

    this._checkSwordHits(playerState);
    this._checkThrownReindeerHits();

    const playerPos = playerState.position;
    const now = performance.now() * 0.001;
    const hudBossSnapshots = [];

    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const boss = this.monsters[i];

      // Restore pristine GLB base pose before AnimationMixer runs so Three.js PropertyMixer's
      // constant-track skip optimization NEVER accumulates procedural bone offsets across frames!
      if (boss._hasBasePose) {
        for (let k = 0; k < boss._boneList.length; k++) {
          const bn = boss._boneList[k];
          bn.quaternion.copy(boss._baseBoneQuats[bn.name]);
        }
        if (boss.bones.Pelvis) {
          boss.bones.Pelvis.position.copy(boss._basePelvisPos);
        }
      }

      boss.mixer.update(dt);

      // Snapshot fresh AnimationMixer base pose before procedural bone layering
      for (let k = 0; k < boss._boneList.length; k++) {
        const bn = boss._boneList[k];
        boss._baseBoneQuats[bn.name].copy(bn.quaternion);
      }
      if (boss.bones.Pelvis) {
        boss._basePelvisPos.copy(boss.bones.Pelvis.position);
      }
      boss._hasBasePose = true;

      // Damage flash decay
      if (boss.hitFlashTimer > 0) {
        boss.hitFlashTimer = Math.max(0, boss.hitFlashTimer - dt);
        const f = boss.hitFlashTimer / 0.2;
        for (const m of boss.flashMaterials) {
          m.emissive.setRGB(0.75 * f, 0.14 * f, 0.08 * f);
        }
      } else {
        for (const m of boss.flashMaterials) {
          if (m.userData.baseEmissive) m.emissive.copy(m.userData.baseEmissive);
          else m.emissive.setHex(0x000000);
        }
      }

      // Spin 3D golden stun stars when stunned!
      if (boss.state === 'stunned') {
        boss.stunStarsGroup.visible = true;
        boss.stunStarsGroup.rotation.y = elapsedTime * 4.5;
      } else {
        boss.stunStarsGroup.visible = false;
      }

      if (boss.velocity.lengthSq() > 0.001) {
        boss.position.x += boss.velocity.x * dt;
        boss.position.z += boss.velocity.z * dt;
        boss.velocity.multiplyScalar(Math.exp(-8.5 * dt));
      }

      const dx = playerPos.x - boss.position.x;
      const dz = playerPos.z - boss.position.z;
      const distToPlayer = Math.hypot(dx, dz);
      const desiredYaw = Math.atan2(dx, dz);

      if (boss.state === 'dead') {
        boss.deadTimer += dt;
        boss.airOffsetY = 0;
        boss.groundRingGroup.visible = false;
        boss.slamConeGroup.visible = false;
        if (boss.deadTimer > 6.5) {
          boss.dispose();
          this.monsters.splice(i, 1);
          this.onStatusChange?.({ loaded: this.isLoaded, count: this.monsters.length });
          continue;
        }
      } else if (boss.state === 'roar') {
        boss.stateTimer += dt;
        boss.yaw = normalizeAngle(
          boss.yaw + normalizeAngle(desiredYaw - boss.yaw) * (1 - Math.exp(-5.0 * dt))
        );
        if (boss.stateTimer >= 1.32) {
          this._finishMove(boss, 0.20);
        }
      } else if (boss.state === 'stunned') {
        // 4.0-second Stunned Idle after all 3 Move-1 combo hits are parried!
        boss.stateTimer -= dt;
        if (boss.stateTimer <= 0) {
          this._finishMove(boss, 0.28);
        }
      } else if (boss.state === 'stagger') {
        boss.stateTimer -= dt;
        if (boss.stateTimer <= 0) {
          this._finishMove(boss, 0.24);
        }
      } else if (!this.config.aiEnabled || playerState.isDead) {
        boss.activePrompt = null;
        boss.promptProgress = 0;
        boss.grabPromptElapsed = 0;
        boss.groundRingGroup.visible = false;
        boss.slamConeGroup.visible = false;
        if (boss.state !== 'idle') {
          boss.releaseGrabbedDeer();
          boss.releaseGrabbedPlayer();
          boss.state = 'idle';
          boss.playClip('Idle', { loop: true, fade: 0.25 });
        }
      } else if (boss.state === 'idle') {
        boss.decisionCooldown -= dt;
        boss.yaw = normalizeAngle(
          boss.yaw + normalizeAngle(desiredYaw - boss.yaw) * (1 - Math.exp(-9.0 * dt))
        );
        if (boss.decisionCooldown <= 0) {
          this._chooseNextMove(boss, playerPos, distToPlayer, now);
        }
      } else if (boss.state === 'move1_combo') {
        // ============================================================
        // ATTACK MOVE 1: 3-Hit Melee Combo (Right 20 -> Left 20 -> Both Heavy 40 Unrollable!)
        // ============================================================
        boss.stateTimer += dt;
        const sc = boss.scale;
        const strikeRange = 4.4 * sc;

        if (boss.subPhase === 'hit1' || boss.subPhase === 'hit2') {
          const isHit1 = boss.subPhase === 'hit1';
          const windEnd = isHit1 ? 0.60 : 0.58;
          const hitEnd = isHit1 ? 0.80 : 0.78;
          const chainAt = isHit1 ? 0.94 : 0.92;
          const endAt = isHit1 ? 1.10 : 1.08;

          if (boss.stateTimer < windEnd) {
            boss.yaw = normalizeAngle(
              boss.yaw + normalizeAngle(desiredYaw - boss.yaw) * (1 - Math.exp(-8.0 * dt))
            );
          }
          if (!boss.attackDidWhoosh && boss.stateTimer >= windEnd) {
            boss.attackDidWhoosh = true;
            this.onAudioEvent?.('attack', boss);
          }
          if (!boss.attackDidHit && boss.stateTimer >= windEnd && boss.stateTimer <= hitEnd) {
            const fwdX = Math.sin(boss.yaw);
            const fwdZ = Math.cos(boss.yaw);
            const dot = distToPlayer > 0.01 ? (dx * fwdX + dz * fwdZ) / distToPlayer : 1.0;
            if (distToPlayer <= strikeRange && Math.abs(playerPos.y - boss.position.y) < 3.2 * sc && dot > 0.05) {
              boss.attackDidHit = true;
              const impactPos = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
              const kb = new THREE.Vector3(fwdX * 9.0, 3.2, fwdZ * 9.0);
              const res = this._resolveStrikeOnPlayer(boss, playerState, playerController, {
                damage: 20,
                kind: 'basic',
                knockback: kb,
                impactPos
              });
              if (res === 'parried') {
                boss.comboParryCount += 1;
              }
            }
          }

          if (boss.stateTimer >= chainAt) {
            const chainReach = (isHit1 ? 5.1 : 5.4) * sc;
            if (distToPlayer <= chainReach) {
              boss.subPhase = isHit1 ? 'hit2' : 'hit3_heavy';
              boss.comboStep = isHit1 ? 2 : 3;
              boss.stateTimer = 0;
              boss.attackDidHit = false;
              boss.attackDidWhoosh = false;
              if (!isHit1) {
                // Entering 3rd Hit: Heavy Attack -> show bright Red Exclamation/Sword visual prompt!
                boss.activePrompt = 'heavy';
                boss.promptProgress = 0;
                this.onAudioEvent?.('heavy_warn', boss);
              }
            } else if (boss.stateTimer >= endAt) {
              this._finishMove(boss, 0.28);
            }
          }
        } else if (boss.subPhase === 'hit3_heavy') {
          const windEnd = 0.92;
          const hitEnd = 1.16;
          const endAt = 1.62;
          if (boss.stateTimer < hitEnd) {
            boss.activePrompt = 'heavy';
            boss.promptProgress = clamp01(boss.stateTimer / windEnd);
          } else {
            boss.activePrompt = null;
            boss.promptProgress = 0;
          }

          if (boss.stateTimer < windEnd * 0.85) {
            boss.yaw = normalizeAngle(
              boss.yaw + normalizeAngle(desiredYaw - boss.yaw) * (1 - Math.exp(-5.5 * dt))
            );
          }
          if (!boss.attackDidWhoosh && boss.stateTimer >= windEnd) {
            boss.attackDidWhoosh = true;
            this.onAudioEvent?.('attack', boss);
          }
          if (!boss.attackDidHit && boss.stateTimer >= windEnd && boss.stateTimer <= hitEnd) {
            const fwdX = Math.sin(boss.yaw);
            const fwdZ = Math.cos(boss.yaw);
            const dot = distToPlayer > 0.01 ? (dx * fwdX + dz * fwdZ) / distToPlayer : 1.0;
            if (distToPlayer <= 4.9 * sc && Math.abs(playerPos.y - boss.position.y) < 3.4 * sc && dot > -0.05) {
              boss.attackDidHit = true;
              const impactPos = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
              const kb = new THREE.Vector3(fwdX * 13.5, 5.2, fwdZ * 13.5);
              const res = this._resolveStrikeOnPlayer(boss, playerState, playerController, {
                damage: 40,
                kind: 'heavy_unrollable',
                knockback: kb,
                impactPos
              });
              if (res === 'parried') {
                boss.comboParryCount += 1;
                if (boss.comboParryCount >= 3) {
                  // ALL 3 COMBO HITS PARRIED -> 4.0-SECOND STUNNED IDLE!!
                  boss.enterStunned(4.0);
                  this.onBossEvent?.({
                    kind: 'triple_parry_stun',
                    worldPos: boss.getHeadWorldPos(new THREE.Vector3()),
                    boss
                  });
                }
              }
            }
          }
          if (boss.state === 'move1_combo' && boss.stateTimer >= endAt) {
            this._finishMove(boss, 0.36);
          }
        }
      } else if (boss.state === 'move2_jump') {
        // ============================================================
        // ATTACK MOVE 2: Gap-Closing Jump Attack (35 dmg, UNPARRYABLE! Must Roll or Shield!)
        // ============================================================
        boss.stateTimer += dt;
        const sc = boss.scale;
        const landingRadius = JUMP_LANDING_BASE_RADIUS * sc;
        const jumpWindupDur = 0.72;
        const jumpFlightDur = 0.78;
        const jumpTotalDur = jumpWindupDur + jumpFlightDur;

        if (boss.subPhase === 'windup') {
          boss.activePrompt = 'unparryable';
          boss.promptProgress = clamp01(boss.stateTimer / jumpTotalDur);
          boss.yaw = normalizeAngle(
            boss.yaw + normalizeAngle(desiredYaw - boss.yaw) * (1 - Math.exp(-9.0 * dt))
          );
          boss.jumpTargetPos.set(playerPos.x, 0, playerPos.z);
          this.terrain.clampInsideMainArena?.(boss.jumpTargetPos, 1.65);

          // Show pulsing terrain-conforming #e3eb00 landing ring on floor!
          boss.matLandingOuter.color.setHex(0xe3eb00);
          boss.matLandingFill.color.setHex(0xc8d400);
          const pulse = 0.88 + Math.sin(elapsedTime * 16) * 0.12;
          boss.updateGroundRing(this.terrain, boss.jumpTargetPos, landingRadius * pulse);

          if (boss.stateTimer >= jumpWindupDur) {
            boss.subPhase = 'airborne';
            boss.stateTimer = 0;
            boss.jumpStartPos.copy(boss.position);
            this.onAudioEvent?.('attack', boss);
            this.particles.spawnBurst(boss.position.clone().add(new THREE.Vector3(0, 0.4, 0)), {
              count: 22,
              palette: ['white', 'ice', 'neonYellow'],
              speed: 8.5,
              upward: 4.5,
              life: 0.55
            });
          }
        } else if (boss.subPhase === 'airborne') {
          const flightDur = jumpFlightDur;
          const p = Math.min(1, boss.stateTimer / flightDur);
          boss.activePrompt = 'unparryable';
          boss.promptProgress = clamp01((jumpWindupDur + boss.stateTimer) / jumpTotalDur);

          // Gently track Santa during early ascent, lock landing spot on descent so Santa can dodge!
          if (p < 0.34) {
            boss.jumpTargetPos.x = THREE.MathUtils.lerp(boss.jumpTargetPos.x, playerPos.x, 1 - Math.exp(-4.0 * dt));
            boss.jumpTargetPos.z = THREE.MathUtils.lerp(boss.jumpTargetPos.z, playerPos.z, 1 - Math.exp(-4.0 * dt));
            this.terrain.clampInsideMainArena?.(boss.jumpTargetPos, 1.65);
          }

          boss.position.x = THREE.MathUtils.lerp(boss.jumpStartPos.x, boss.jumpTargetPos.x, p);
          boss.position.z = THREE.MathUtils.lerp(boss.jumpStartPos.z, boss.jumpTargetPos.z, p);
          boss.airOffsetY = Math.sin(p * Math.PI) * 8.4;

          boss.updateGroundRing(this.terrain, boss.jumpTargetPos, landingRadius * (0.7 + 0.3 * p));

          if (p >= 1) {
            // CRASHING LANDING IMPACT!
            boss.airOffsetY = 0;
            boss.subPhase = 'land';
            boss.stateTimer = 0;
            boss.activePrompt = null;
            boss.promptProgress = 0;
            boss.groundRingGroup.visible = false;

            const landPos = boss.position.clone().add(new THREE.Vector3(0, 0.35, 0));
            this.particles.spawnBlastWave(landPos, landingRadius * 1.15, 0xe3eb00);
            this.particles.spawnBurst(landPos, {
              count: 44,
              palette: ['white', 'ice', 'neonYellow', 'gold'],
              speed: 13.5,
              upward: 5.8,
              life: 0.76,
              scale: 1.42
            });
            this.onAudioEvent?.('slam', boss);

            const landDist = Math.hypot(playerPos.x - boss.position.x, playerPos.z - boss.position.z);
            if (landDist <= landingRadius && Math.abs(playerPos.y - boss.position.y) < 3.4 * sc) {
              const awayX = (playerPos.x - boss.position.x) / (landDist || 1);
              const awayZ = (playerPos.z - boss.position.z) / (landDist || 1);
              const kb = new THREE.Vector3(awayX * 14.0, 6.2, awayZ * 14.0);
              this._resolveStrikeOnPlayer(boss, playerState, playerController, {
                damage: 35,
                kind: 'unparryable_jump',
                knockback: kb,
                impactPos: playerPos.clone().add(new THREE.Vector3(0, 1.15, 0))
              });
            }
          }
        } else {
          if (boss.stateTimer >= 0.58) {
            this._finishMove(boss, 0.32);
          }
        }
      } else if (boss.state === 'move3_dash') {
        // ============================================================
        // ATTACK MOVE 3: Mid-Range Dash Attack (25 dmg; stops in place on parry, continues past Santa & chains up to 3x otherwise!)
        // ============================================================
        boss.stateTimer += dt;
        const sc = boss.scale;

        if (boss.subPhase === 'windup') {
          boss.yaw = normalizeAngle(
            boss.yaw + normalizeAngle(desiredYaw - boss.yaw) * (1 - Math.exp(-11.0 * dt))
          );
          if (boss.stateTimer >= 0.68) {
            boss.subPhase = 'dash';
            boss.stateTimer = 0;
            boss.attackDidHit = false;
            boss.dashDir.set(Math.sin(boss.yaw), 0, Math.cos(boss.yaw)).normalize();
            this.onAudioEvent?.('attack', boss);
            this.particles.spawnBurst(boss.position.clone().add(new THREE.Vector3(0, 0.7, 0)), {
              count: 16,
              palette: ['white', 'ice', 'dashOrange'],
              speed: 7.5,
              upward: 2.2,
              life: 0.45
            });
          }
        } else if (boss.subPhase === 'dash') {
          const dashDur = 0.50;
          const dashSpd = 25.5;
          const hitRadius = 2.45 * sc;
          const stepDist = dashSpd * dt;
          const prevX = boss.position.x;
          const prevZ = boss.position.z;
          const nextX = prevX + boss.dashDir.x * stepDist;
          const nextZ = prevZ + boss.dashDir.z * stepDist;

          // Swept segment-to-player check so high-speed dash never tunnels past Santa
          const toPx = playerPos.x - prevX;
          const toPz = playerPos.z - prevZ;
          const proj = toPx * boss.dashDir.x + toPz * boss.dashDir.z;
          const clampedProj = THREE.MathUtils.clamp(proj, 0, stepDist);
          const closestX = prevX + boss.dashDir.x * clampedProj;
          const closestZ = prevZ + boss.dashDir.z * clampedProj;
          const closestDist = Math.hypot(playerPos.x - closestX, playerPos.z - closestZ);

          // Clip check as Grinch rockets at Santa (halts in place on parry; continues past otherwise!)
          let parriedDash = false;
          if (!boss.attackDidHit && closestDist <= hitRadius && Math.abs(playerPos.y - boss.position.y) < 3.0 * sc) {
            boss.attackDidHit = true;
            const kb = new THREE.Vector3(boss.dashDir.x * 11.5, 4.0, boss.dashDir.z * 11.5);
            const res = this._resolveStrikeOnPlayer(boss, playerState, playerController, {
              damage: 25,
              kind: 'basic',
              knockback: kb,
              impactPos: playerPos.clone().add(new THREE.Vector3(0, 1.15, 0))
            });

            if (res === 'parried') {
              parriedDash = true;
              const prevDist = Math.hypot(toPx, toPz);
              if (prevDist > hitRadius) {
                const perpSq = Math.max(0, prevDist * prevDist - proj * proj);
                const entryDist = Math.max(0, proj - Math.sqrt(Math.max(0, hitRadius * hitRadius - perpSq)));
                const clampedEntry = Math.min(stepDist, entryDist);
                boss.position.x = prevX + boss.dashDir.x * clampedEntry;
                boss.position.z = prevZ + boss.dashDir.z * clampedEntry;
              }
              boss.velocity.set(0, 0, 0);
              boss.dashChainCount = 0;
              boss.dashAttackLocked = true;
              boss.triggerStagger(0.85, null, { force: true });
              this.particles.spawnBurst(boss.position.clone().add(new THREE.Vector3(0, 0.3, 0)), {
                count: 14,
                palette: ['white', 'ice', 'gold'],
                speed: 5.8,
                upward: 1.8,
                life: 0.42
              });
            }
          }

          if (!parriedDash) {
            boss.position.x = nextX;
            boss.position.z = nextZ;

            if (boss.stateTimer >= dashDur) {
              boss.subPhase = 'turn';
              boss.stateTimer = 0;
              this.particles.spawnBurst(boss.position.clone().add(new THREE.Vector3(0, 0.3, 0)), {
                count: 12,
                palette: ['white', 'ice'],
                speed: 5.5,
                upward: 1.6,
                life: 0.4
              });
            }
          }
        } else if (boss.subPhase === 'turn') {
          // Stop, whip around toward Santa, and chain up to 3 times if still in mid-range!
          boss.yaw = normalizeAngle(
            boss.yaw + normalizeAngle(desiredYaw - boss.yaw) * (1 - Math.exp(-12.0 * dt))
          );
          if (boss.stateTimer >= 0.42) {
            const stillMidRange = distToPlayer > 3.8 * sc && distToPlayer <= 15.2 * sc;
            if (boss.dashChainCount < 3 && stillMidRange) {
              boss.dashChainCount += 1;
              boss.subPhase = 'windup';
              boss.stateTimer = 0;
              boss.attackDidHit = false;
            } else {
              boss.dashAttackLocked = true; // Must pick another move before Move 3 can be selected again!
              this._finishMove(boss, 0.34);
            }
          }
        }
      } else if (boss.state === 'move4_slam') {
        // ============================================================
        // ATTACK MOVE 4: 1.2s Wind-Up 120-Degree Front Cone Slam (35 dmg, NOT heavy per A3!)
        // ============================================================
        boss.stateTimer += dt;
        const sc = boss.scale;
        const windupDur = 1.2;
        const slamConeRadius = SLAM_CONE_BASE_RADIUS * sc;
        const coneCosHalfAngle = 0.5; // cos(60 deg) => exact 120-degree front cone!

        if (boss.subPhase === 'windup') {
          // Track Santa for first 0.78s, then lock cone angle for final 0.42s so Santa can react!
          if (boss.stateTimer < 0.78) {
            boss.yaw = normalizeAngle(
              boss.yaw + normalizeAngle(desiredYaw - boss.yaw) * (1 - Math.exp(-6.5 * dt))
            );
          }

          const chargeRatio = Math.min(1, boss.stateTimer / windupDur);
          boss.updateSlamCone(this.terrain, slamConeRadius, chargeRatio);

          if (boss.stateTimer >= windupDur) {
            boss.subPhase = 'slam';
            boss.stateTimer = 0;
            boss.slamConeGroup.visible = false;
            this.onAudioEvent?.('slam', boss);

            const fwdX = Math.sin(boss.yaw);
            const fwdZ = Math.cos(boss.yaw);
            const sampleFloor = (wx, wz) =>
              this.terrain.getFloorHeightAt
                ? this.terrain.getFloorHeightAt(wx, wz)
                : this.terrain.getHeightAt(wx, wz);
            const rawConeBaseY = sampleFloor(boss.position.x, boss.position.z);
            const coneBaseY = rawConeBaseY > -10 ? rawConeBaseY : boss.position.y;

            // Visual impact bursts fanned cleanly across both near and far tiers of the 2x 120-degree frontal cone!
            const burstRows = [
              { distFrac: 0.36, angles: [-0.58, 0, 0.58], count: 11, speed: 9.2, scale: 1.25 },
              { distFrac: 0.78, angles: [-0.84, -0.30, 0.30, 0.84], count: 11, speed: 10.6, scale: 1.35 }
            ];
            for (const row of burstRows) {
              for (const ang of row.angles) {
                const a = boss.yaw + ang;
                const bx = boss.position.x + Math.sin(a) * slamConeRadius * row.distFrac;
                const bz = boss.position.z + Math.cos(a) * slamConeRadius * row.distFrac;
                const rawBy = sampleFloor(bx, bz);
                const by = rawBy > -10 ? rawBy : coneBaseY;
                const burstOrigin = new THREE.Vector3(bx, by + 0.35, bz);
                this.particles.spawnBurst(burstOrigin, {
                  count: row.count,
                  palette: ['white', 'ice', 'gold', 'amber'],
                  speed: row.speed,
                  upward: 5.0,
                  life: 0.66,
                  scale: row.scale
                });
              }
            }
            for (const wave of [
              { distFrac: 0.34, waveRadius: slamConeRadius * 0.34 },
              { distFrac: 0.72, waveRadius: slamConeRadius * 0.42 }
            ]) {
              const wx = boss.position.x + fwdX * slamConeRadius * wave.distFrac;
              const wz = boss.position.z + fwdZ * slamConeRadius * wave.distFrac;
              const rawWy = sampleFloor(wx, wz);
              const wy = rawWy > -10 ? rawWy : coneBaseY;
              this.particles.spawnBlastWave(new THREE.Vector3(wx, wy + 0.35, wz), wave.waveRadius, 0xff7b24);
            }

            // 120-degree front cone hit detection (+/-60 deg from boss.yaw, dot >= 0.5)
            const toPx = playerPos.x - boss.position.x;
            const toPz = playerPos.z - boss.position.z;
            const distFromApex = Math.hypot(toPx, toPz);
            const dotFwd = distFromApex > 0.001 ? (toPx * fwdX + toPz * fwdZ) / distFromApex : 1.0;
            const inFrontCone = distFromApex <= slamConeRadius && dotFwd >= coneCosHalfAngle;
            const rawPlayerFloorY = sampleFloor(playerPos.x, playerPos.z);
            const targetFloorY = rawPlayerFloorY > -10 ? rawPlayerFloorY : coneBaseY;

            if (inFrontCone && Math.abs(playerPos.y - targetFloorY) < 3.4 * sc) {
              const pushX = distFromApex > 0.05 ? toPx / distFromApex : fwdX;
              const pushZ = distFromApex > 0.05 ? toPz / distFromApex : fwdZ;
              const kb = new THREE.Vector3(pushX * 12.0, 4.8, pushZ * 12.0);
              this._resolveStrikeOnPlayer(boss, playerState, playerController, {
                damage: 35,
                kind: 'basic', // NOT a heavy attack (per A3: Snow Orb blocks without breaking!)
                knockback: kb,
                impactPos: playerPos.clone().add(new THREE.Vector3(0, 1.15, 0))
              });
            }
          }
        } else if (boss.stateTimer >= 0.62) {
          this._finishMove(boss, 0.30);
        }
      } else if (boss.state === 'move5_grab') {
        // ============================================================
        // ATTACK MOVE 5 (Non-Far Only): Unparryable & Unshieldable Grab Attack!
        // Opens arms wide -> sprints at Santa -> reaches with right arm in melee range
        // MUST BE ROLLED (Shift Dash). Never misses walking/parrying/shielding Santa!
        // On Grab: Hoists & winds back Santa -> hurls far forwards -> 60 DMG on wall/boulder slam!
        // ============================================================
        boss.stateTimer += dt;
        const sc = boss.scale;
        const grabWindupDur = 0.42;
        const grabMinRunDur = 0.14;
        const grabReachDist = 4.45 * sc;
        const grabChargeSpd = 12.2 * (0.85 + 0.15 * sc);
        const grabSnatchStart = 0.20;
        const grabSnatchEnd = 0.44;

        if (boss.subPhase === 'windup') {
          boss.activePrompt = 'grab';
          boss.grabPromptElapsed += dt;
          const remWindup = Math.max(0, grabWindupDur - boss.stateTimer);
          const estRun = Math.max(grabMinRunDur, Math.max(0, distToPlayer - grabReachDist) / grabChargeSpd);
          const remTotal = remWindup + estRun + grabSnatchStart;
          const rawP = remTotal > 0.0001 ? boss.grabPromptElapsed / (boss.grabPromptElapsed + remTotal) : 1;
          boss.promptProgress = clamp01(Math.max(boss.promptProgress, rawP));

          boss.yaw = normalizeAngle(
            boss.yaw + normalizeAngle(desiredYaw - boss.yaw) * (1 - Math.exp(-12.5 * dt))
          );
          if (boss.stateTimer >= grabWindupDur) {
            boss.subPhase = 'run';
            boss.stateTimer = 0;
            boss.stepAccum = 0;
            boss.playClip('Walk', { loop: true, fade: 0.10, timeScale: 2.35 });
          }
        } else if (boss.subPhase === 'run') {
          boss.activePrompt = 'grab';
          boss.grabPromptElapsed += dt;

          // Direct pursuit vector + smooth tangential boulder steering so Grinch never snags on rocks!
          let steerX = distToPlayer > 0.01 ? dx / distToPlayer : Math.sin(boss.yaw);
          let steerZ = distToPlayer > 0.01 ? dz / distToPlayer : Math.cos(boss.yaw);

          if (this.terrain.pillars) {
            for (const p of this.terrain.pillars) {
              const bx = boss.position.x - p.x;
              const bz = boss.position.z - p.z;
              const bd = Math.hypot(bx, bz);
              const avoidR = p.radius + 1.15 * sc + 1.65;
              if (bd > 0.001 && bd < avoidR) {
                const nx = bx / bd;
                const nz = bz / bd;
                const w = ((avoidR - bd) / avoidR) * 2.4;
                steerX += nx * w;
                steerZ += nz * w;
              }
            }
          }

          const steerYaw = Math.atan2(steerX, steerZ);
          boss.yaw = normalizeAngle(
            boss.yaw + normalizeAngle(steerYaw - boss.yaw) * (1 - Math.exp(-14.5 * dt))
          );

          // Fast charge (~12.2 m/s, >2x Santa's walk speed) so Santa cannot outrun by walking!
          boss.position.x += Math.sin(boss.yaw) * grabChargeSpd * dt;
          boss.position.z += Math.cos(boss.yaw) * grabChargeSpd * dt;

          const postRunDist = Math.hypot(playerPos.x - boss.position.x, playerPos.z - boss.position.z);
          const remRun = Math.max(
            Math.max(0, grabMinRunDur - boss.stateTimer),
            Math.max(0, postRunDist - grabReachDist) / grabChargeSpd
          );
          const remTotal = remRun + grabSnatchStart;
          const rawP = remTotal > 0.0001 ? boss.grabPromptElapsed / (boss.grabPromptElapsed + remTotal) : 1;
          boss.promptProgress = clamp01(Math.max(boss.promptProgress, rawP));

          boss.stepAccum += dt * (grabChargeSpd / 2.2);
          if (boss.stepAccum >= 0.56) {
            boss.stepAccum = 0;
            this.onAudioEvent?.('step', boss);
          }

          // Enter right-arm reach as soon as Santa is in melee range (after brief minimum run step)
          if (distToPlayer <= grabReachDist && boss.stateTimer >= grabMinRunDur) {
            boss.subPhase = 'reach';
            boss.stateTimer = 0;
            boss.attackDidWhoosh = false;
            boss.grabRolledByPlayer = false;
            boss.playClip('Idle', { loop: true, fade: 0.08, timeScale: 0.9 });
          } else if (boss.stateTimer >= 2.65) {
            // Safety fallback if Santa rocket-jumped / grappled completely away
            boss.subPhase = 'whiff';
            boss.stateTimer = 0;
            boss.activePrompt = null;
            boss.promptProgress = 0;
            boss.playClip('Idle', { loop: true, fade: 0.14, timeScale: 0.85 });
          }
        } else if (boss.subPhase === 'reach') {
          if (boss.stateTimer < grabSnatchEnd) {
            boss.activePrompt = 'grab';
            boss.grabPromptElapsed += dt;
            if (boss.stateTimer >= grabSnatchStart) {
              boss.promptProgress = 1;
            } else {
              const remReach = Math.max(0, grabSnatchStart - boss.stateTimer);
              const rawP = boss.grabPromptElapsed / (boss.grabPromptElapsed + remReach);
              boss.promptProgress = clamp01(Math.max(boss.promptProgress, rawP));
            }
          } else {
            boss.activePrompt = null;
            boss.promptProgress = 0;
          }

          // If Santa uses Shift Roll while Grinch reaches in close range, Grinch locks forward & whiffs!
          if ((playerState.hasDashInvuln || playerState.isDashing) && distToPlayer <= 6.2 * sc) {
            boss.grabRolledByPlayer = true;
          }

          if (!boss.grabRolledByPlayer) {
            // Relentless tracking & lunge so non-rolling Santa CANNOT walk/strafe out of the grab!
            boss.yaw = normalizeAngle(
              boss.yaw + normalizeAngle(desiredYaw - boss.yaw) * (1 - Math.exp(-18.5 * dt))
            );
            const lungeSpd = boss.stateTimer < 0.22 ? 11.5 : 8.8;
            if (distToPlayer > 1.75 * sc) {
              boss.position.x += Math.sin(boss.yaw) * lungeSpd * dt;
              boss.position.z += Math.cos(boss.yaw) * lungeSpd * dt;
            }
          } else {
            // Whiffed forward momentum along locked yaw past Santa's dodge-roll!
            const whiffSpd = Math.max(0, 8.2 * (1.0 - boss.stateTimer / 0.56));
            boss.position.x += Math.sin(boss.yaw) * whiffSpd * dt;
            boss.position.z += Math.cos(boss.yaw) * whiffSpd * dt;
          }

          if (!boss.attackDidWhoosh && boss.stateTimer >= 0.20) {
            boss.attackDidWhoosh = true;
            this.onAudioEvent?.('attack', boss);
          }

          // Active Right-Arm Grab Snatch Window (0.20s..0.44s):
          // CANNOT be parried, CANNOT be shielded (shatters Snow Orb + grabs straight through!), MUST BE ROLLED!
          if (
            boss.stateTimer >= 0.20 &&
            boss.stateTimer <= 0.44 &&
            !boss.grabRolledByPlayer &&
            !playerState.hasDashInvuln &&
            !playerState.isDashing &&
            !playerState.isDead &&
            !playerController.victoryProtected
          ) {
            const curDx = playerPos.x - boss.position.x;
            const curDz = playerPos.z - boss.position.z;
            const curDist = Math.hypot(curDx, curDz);
            const fwdX = Math.sin(boss.yaw);
            const fwdZ = Math.cos(boss.yaw);
            const dot = curDist > 0.01 ? (curDx * fwdX + curDz * fwdZ) / curDist : 1.0;

            if (curDist <= 4.75 * sc && Math.abs(playerPos.y - boss.position.y) < 3.6 * sc && dot > -0.15) {
              const brokeShield = Boolean(playerState.isShieldActive);
              const impactPos = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));

              boss.grabThrowDir.set(fwdX, 0, fwdZ).normalize();
              boss.subPhase = 'hold_throw';
              boss.stateTimer = 0;
              boss.activePrompt = null;
              boss.promptProgress = 0;
              boss.grabThrowReleased = false;
              boss.grabbedPlayer = playerController;
              boss.playClip('Idle', { loop: true, fade: 0.08, timeScale: 0.8 });

              playerController.enterBossGrab(boss);

              this.particles.spawnBurst(impactPos, {
                count: 24,
                palette: ['bloodBright', 'red', 'blood', 'white'],
                speed: 7.8,
                upward: 3.8,
                life: 0.52,
                scale: 1.15
              });
              this.onAudioEvent?.('grab_catch', boss);
              this.onBossEvent?.({
                kind: 'grab_caught',
                worldPos: impactPos,
                boss,
                brokeShield
              });
            }
          }

          if (boss.subPhase === 'reach' && boss.stateTimer >= 0.56) {
            boss.subPhase = 'whiff';
            boss.stateTimer = 0;
            boss.activePrompt = null;
            boss.promptProgress = 0;
            boss.playClip('Idle', { loop: true, fade: 0.14, timeScale: 0.85 });
            if (boss.grabRolledByPlayer) {
              this.onBossEvent?.({
                kind: 'grab_dodged',
                worldPos: playerPos.clone().add(new THREE.Vector3(0, 1.5, 0)),
                boss
              });
            }
          }
        } else if (boss.subPhase === 'hold_throw') {
          // Dramatic hoist (0..0.38s) -> deep right wind-back (0.38..0.80s) -> explosive forward hurl (0.86s)!
          boss.activePrompt = null;
          boss.promptProgress = 0;

          if (!boss.grabThrowReleased && boss.stateTimer >= 0.86) {
            boss.grabThrowReleased = true;
            const heldPlayer = boss.grabbedPlayer;
            boss.grabbedPlayer = null;

            const releasePos = new THREE.Vector3(
              boss.position.x + boss.grabThrowDir.x * (2.0 * sc),
              boss.position.y + 1.85 * sc,
              boss.position.z + boss.grabThrowDir.z * (2.0 * sc)
            );

            // Keep release point safely inside the mountain wall (never clamp on the open cliff side!)
            const relAngle = Math.atan2(releasePos.z, releasePos.x);
            if (this.terrain.isMountainWallAngle?.(relAngle)) {
              const maxR = this.terrain.getBoundaryRadiusAt(relAngle) - 0.96;
              const curR = Math.hypot(releasePos.x, releasePos.z);
              if (curR > maxR && curR > 0.001) {
                const s = maxR / curR;
                releasePos.x *= s;
                releasePos.z *= s;
              }
            }
            // If release point overlaps a boulder, nudge slightly outside so velocity immediately triggers boulder slam!
            if (this.terrain.pillars) {
              for (const p of this.terrain.pillars) {
                if (releasePos.y >= p.topY + 0.15) continue;
                const pdx = releasePos.x - p.x;
                const pdz = releasePos.z - p.z;
                const minD = p.radius + 0.52;
                const dSq = pdx * pdx + pdz * pdz;
                if (dSq < minD * minD) {
                  const d = Math.sqrt(dSq) || 0.001;
                  releasePos.x = p.x + (pdx / d) * minD;
                  releasePos.z = p.z + (pdz / d) * minD;
                }
              }
            }

            if (heldPlayer) {
              heldPlayer.launchFromBossThrow(boss.grabThrowDir, {
                releasePos,
                horizSpeed: 29.5,
                vertSpeed: 6.2,
                wallDamage: 60
              });
            }

            this.particles.spawnBlastWave(releasePos, 2.4 * sc, 0xff0820);
            this.particles.spawnBurst(releasePos, {
              count: 26,
              palette: ['white', 'ice', 'bloodBright', 'red'],
              speed: 10.5,
              upward: 4.0,
              life: 0.58,
              scale: 1.2
            });
            this.onAudioEvent?.('grab_throw', boss);
            this.onBossEvent?.({
              kind: 'grab_thrown',
              worldPos: releasePos.clone(),
              boss
            });
          }

          if (boss.stateTimer >= 1.32) {
            boss.grabAttackLocked = true;
            this._finishMove(boss, 0.34);
          }
        } else {
          // Whiff recovery (0.58s) after Santa rolls the grab
          if (boss.stateTimer < 0.18) {
            const slideSpd = 3.2 * (1.0 - boss.stateTimer / 0.18);
            boss.position.x += Math.sin(boss.yaw) * slideSpd * dt;
            boss.position.z += Math.cos(boss.yaw) * slideSpd * dt;
          }
          if (boss.stateTimer >= 0.58) {
            boss.grabAttackLocked = true;
            this._finishMove(boss, 0.32);
          }
        }
      } else if (boss.state === 'move_walk') {
        // ============================================================
        // MOVEMENT MOVE 1: Slow Stalk Walk toward Santa (>= 3.0s OR until in melee range!)
        // ============================================================
        boss.stateTimer += dt;
        const meleeRange = 4.4 * boss.scale;

        boss.weaveTimer -= dt;
        if (boss.weaveTimer <= 0) {
          boss.weaveTimer = 1.4 + Math.random() * 1.8;
          boss.weaveTargetBias = (Math.random() - 0.5) * 0.46;
        }
        boss.weaveBias = THREE.MathUtils.lerp(boss.weaveBias, boss.weaveTargetBias, 1 - Math.exp(-2.0 * dt));
        const weaveFade = THREE.MathUtils.clamp((distToPlayer - 4.8) / 6.0, 0, 1);
        const weaveAngle =
          (Math.sin(elapsedTime * boss.weaveFreq + boss.weavePhase) * 0.16 + boss.weaveBias * 0.45) *
          weaveFade;

        let steerX = Math.sin(desiredYaw + weaveAngle);
        let steerZ = Math.cos(desiredYaw + weaveAngle);

        // Wide multi-boss separation
        for (let j = 0; j < this.monsters.length; j++) {
          if (i === j) continue;
          const other = this.monsters[j];
          if (other.state === 'dead') continue;
          const sx = boss.position.x - other.position.x;
          const sz = boss.position.z - other.position.z;
          const d = Math.hypot(sx, sz);
          const softSepR = 9.5 * Math.max(boss.scale, other.scale);
          if (d > 0.001 && d < softSepR) {
            const w = Math.pow((softSepR - d) / softSepR, 1.4) * 2.2;
            steerX += (sx / d) * w;
            steerZ += (sz / d) * w;
          }
        }

        const steerYaw = Math.atan2(steerX, steerZ);
        const yawDiff = normalizeAngle(steerYaw - boss.yaw);
        const turnRate = THREE.MathUtils.lerp(6.5, 13.0, THREE.MathUtils.clamp((Math.abs(yawDiff) - 0.35) / 1.1, 0, 1));
        boss.yaw = normalizeAngle(boss.yaw + yawDiff * (1 - Math.exp(-turnRate * dt)));

        const alignFactor = THREE.MathUtils.clamp(0.14 + Math.max(0, Math.cos(yawDiff)) * 0.86, 0.14, 1.0);
        const slowSpeed = boss.moveSpeed * 0.64 * (0.8 + 0.2 * boss.scale) * alignFactor;
        boss.position.x += Math.sin(boss.yaw) * slowSpeed * dt;
        boss.position.z += Math.cos(boss.yaw) * slowSpeed * dt;

        boss.stepAccum += dt * (slowSpeed / 2.0);
        if (boss.stepAccum >= 0.65) {
          boss.stepAccum = 0;
          this.onAudioEvent?.('step', boss);
        }

        if (distToPlayer <= meleeRange || boss.stateTimer >= boss.walkMinDuration) {
          this._finishMove(boss, 0.14);
        }
      } else if (boss.state === 'move_backdash') {
        // ============================================================
        // MOVEMENT MOVE 2: Backward Dash (higher likelihood after taking rapid burst damage!)
        // ============================================================
        boss.stateTimer += dt;
        const dur = 0.38;
        const p = Math.min(1, boss.stateTimer / dur);
        const spd = 20.5 * (1.0 - p * 0.45);
        boss.position.x += boss.backDashDir.x * spd * dt;
        boss.position.z += boss.backDashDir.z * spd * dt;
        boss.airOffsetY = Math.sin(p * Math.PI) * 1.15;
        boss.yaw = normalizeAngle(
          boss.yaw + normalizeAngle(desiredYaw - boss.yaw) * (1 - Math.exp(-10.0 * dt))
        );

        if (p >= 1) {
          boss.airOffsetY = 0;
          this._finishMove(boss, 0.18);
        }
      } else if (boss.state === 'move_heal') {
        // ============================================================
        // HEALING MOVE: Sprint to Edible Normal Deer, Grab & Eat (+100 HP)
        // Interruptible by Santa hooking the grabbed deer with Mode 2 Hook!
        // ============================================================
        if (boss.subPhase === 'run_to_deer') {
          const deer = boss.healTargetDeer;
          if (
            !deer ||
            deer.state === 'dead' ||
            deer.state === 'consumed' ||
            deer.state === 'levitated' ||
            deer.isRemoved
          ) {
            this._finishMove(boss, 0.3);
          } else {
            const toDx = deer.position.x - boss.position.x;
            const toDz = deer.position.z - boss.position.z;
            const dDeer = Math.hypot(toDx, toDz);
            const deerYaw = Math.atan2(toDx, toDz);
            boss.yaw = normalizeAngle(
              boss.yaw + normalizeAngle(deerYaw - boss.yaw) * (1 - Math.exp(-12.0 * dt))
            );

            if (dDeer <= 2.35 * boss.scale) {
              // Grabbed the Normal Deer -> start 2.4s interruptible chomp channel!
              boss.subPhase = 'eating';
              boss.stateTimer = 0;
              boss.grabbedDeer = deer;
              boss.activePrompt = 'heal';
              deer.state = 'grinch_grabbed';
              deer.velocity.set(0, 0, 0);
              boss.playClip('Idle', { loop: true, fade: 0.14, timeScale: 0.9 });
              this.onBossEvent?.({
                kind: 'heal_start',
                worldPos: boss.getHeadWorldPos(new THREE.Vector3()),
                boss
              });
            } else {
              const sprintSpd = 9.2;
              boss.position.x += Math.sin(boss.yaw) * sprintSpd * dt;
              boss.position.z += Math.cos(boss.yaw) * sprintSpd * dt;
              boss.stepAccum += dt * 3.8;
              if (boss.stepAccum >= 0.6) {
                boss.stepAccum = 0;
                this.onAudioEvent?.('step', boss);
              }
            }
          }
        } else if (boss.subPhase === 'eating') {
          boss.stateTimer += dt;
          boss.activePrompt = 'heal';
          const deer = boss.grabbedDeer;
          if (!deer || deer.state !== 'grinch_grabbed' || deer.isRemoved) {
            // Interrupted externally (e.g. deer killed or hooked!)
            boss.releaseGrabbedDeer();
            this._finishMove(boss, 0.4);
          } else {
            // Hold the Normal Deer kicking right in Grinch's claws in front of his mouth!
            const fwdX = Math.sin(boss.yaw);
            const fwdZ = Math.cos(boss.yaw);
            deer.position.set(
              boss.position.x + fwdX * 1.35 * boss.scale,
              boss.position.y + 1.55 * boss.scale + Math.sin(elapsedTime * 11) * 0.08,
              boss.position.z + fwdZ * 1.35 * boss.scale
            );
            deer.root.position.copy(deer.position);
            deer.yaw = boss.yaw + Math.PI * 0.5;
            deer.root.rotation.set(0, deer.yaw, 0);

            // Emit inviting emerald heal sparkles + bite crumbs so Santa spots it immediately!
            if (Math.random() < dt * 8.0) {
              this.particles.spawnBurst(deer.getCenterWorldPos(new THREE.Vector3()), {
                count: 2,
                palette: ['lime', 'green', 'red'],
                speed: 2.8,
                upward: 2.2,
                life: 0.45,
                scale: 0.85
              });
            }

            if (boss.stateTimer >= 2.40) {
              // Finished eating -> +100 HP Heal!
              deer.state = 'consumed';
              boss.grabbedDeer = null;
              boss.healTargetDeer = null;
              boss.distinctMovesSinceHeal.clear();

              const before = boss.hp;
              boss.hp = Math.min(boss.maxHp, boss.hp + 100);
              const gained = boss.hp - before;

              const healPos = boss.getCenterWorldPos(new THREE.Vector3());
              this.particles.spawnBurst(healPos, {
                count: 30,
                palette: ['lime', 'green', 'gold', 'white'],
                speed: 7.5,
                upward: 5.0,
                life: 0.75,
                scale: 1.25
              });
              this.onAudioEvent?.('heal', boss);
              this.onBossEvent?.({ kind: 'healed', amount: gained, worldPos: healPos, boss });
              this._finishMove(boss, 0.45);
            }
          }
        }
      }

      // Apply procedural bone animations for every move cleanly on top of GLB base clip!
      if (boss.state !== 'dead' && boss.state !== 'roar') {
        this._applyProceduralBonePose(boss, dt, elapsedTime);
      } else {
        boss._hasPrevPose = false;
        boss._lastPoseKey = `${boss.state}:${boss.subPhase}`;
      }

      // Enforce Colosseum walls & pillar collision
      this.terrain.resolveEntityCollision?.(boss.position, 1.15 * boss.scale, boss.velocity, false);

      const groundY = this.terrain.getHeightAt(boss.position.x, boss.position.z);
      boss.position.y = groundY;
      boss.root.position.set(boss.position.x, groundY + boss.airOffsetY, boss.position.z);
      boss.root.rotation.set(0, boss.yaw, 0);

      if (boss.state !== 'dead') {
        boss.root.updateMatrixWorld(true);
        this._updatePoseVfx(boss, dt, elapsedTime);

        // Lock grabbed Santa directly to Grinch's giant right hand bone with zero frame lag!
        if (
          boss.state === 'move5_grab' &&
          boss.subPhase === 'hold_throw' &&
          boss.grabbedPlayer &&
          !boss.grabThrowReleased
        ) {
          boss.getBoneWorldPos('HandR', this._vfxPosA);
          // Offset downward slightly so Grinch's right fist clutches Santa's chest/torso cleanly
          this._vfxPosA.y = Math.max(boss.position.y + 0.35, this._vfxPosA.y - 0.88);
          boss.grabbedPlayer.updateBossGrabPose(this._vfxPosA, boss.yaw + Math.PI);
        }
      }

      boss.shadow.position.set(boss.position.x, groundY + 0.035, boss.position.z);
      this.terrain.getNormalAt(boss.position.x, boss.position.z, this._tmpNormal);
      this._tmpQuat.setFromUnitVectors(this._upVec, this._tmpNormal);
      boss.shadow.quaternion.copy(this._tmpQuat);
      const airShadowScale = THREE.MathUtils.clamp(1.0 + boss.airOffsetY * 0.14, 1.0, 2.2);
      boss.shadow.scale.setScalar(boss.scale * airShadowScale);
      boss.shadowMat.opacity =
        boss.state === 'dead'
          ? Math.max(0.0, 0.72 * (1.0 - Math.max(0, boss.deadTimer - 4.0) / 2.5))
          : THREE.MathUtils.clamp(0.9 - boss.airOffsetY * 0.06, 0.25, 0.9);

      if (boss.state !== 'dead') {
        hudBossSnapshots.push({
          id: boss.id,
          label: boss.label,
          hp: boss.hp,
          maxHp: boss.maxHp,
          headPos: boss.getHeadWorldPos(new THREE.Vector3()),
          state: boss.state,
          prompt: boss.activePrompt, // 'heavy' | 'unparryable' | 'grab' | 'heal' | null
          promptProgress: boss.promptProgress // 0..1 linear ramp to strike/snatch moment (attack prompts)
        });
      }
    }

    return hudBossSnapshots;
  }
}
