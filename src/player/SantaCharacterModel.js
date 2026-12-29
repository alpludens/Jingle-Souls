import * as THREE from 'three';
import { CandyCaneSword } from './CandyCaneSword.js';

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

const LEG_THIGH_LEN = 0.41;
const LEG_SHIN_LEN = 0.40;
const LEG_HIP_DROP = 0.04;
const LEG_BOOT_SOLE = 0.0745;

// Analytical 2-bone leg IK in the sagittal (Y, Z) plane so both boots plant cleanly on the ground.
function solveSagittalLegIK(verticalDrop, forwardOffset) {
  const maxReach = LEG_THIGH_LEN + LEG_SHIN_LEN - 0.004;
  const minReach = Math.abs(LEG_THIGH_LEN - LEG_SHIN_LEN) + 0.04;
  const d = THREE.MathUtils.clamp(Math.hypot(verticalDrop, forwardOffset), minReach, maxReach);
  const cosKnee = THREE.MathUtils.clamp(
    (d * d - LEG_THIGH_LEN * LEG_THIGH_LEN - LEG_SHIN_LEN * LEG_SHIN_LEN) /
      (2 * LEG_THIGH_LEN * LEG_SHIN_LEN),
    -1,
    1
  );
  const kneeX = Math.acos(cosKnee);
  const alpha = Math.atan2(forwardOffset, verticalDrop);
  const cosBeta = THREE.MathUtils.clamp(
    (d * d + LEG_THIGH_LEN * LEG_THIGH_LEN - LEG_SHIN_LEN * LEG_SHIN_LEN) /
      (2 * d * LEG_THIGH_LEN),
    -1,
    1
  );
  const beta = Math.acos(cosBeta);
  const hipX = -(alpha + beta);
  return { hipX, kneeX };
}

function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.06,
    size * 0.5,
    size * 0.5,
    size * 0.48
  );
  grad.addColorStop(0.0, 'rgba(15, 22, 30, 0.42)');
  grad.addColorStop(0.45, 'rgba(15, 22, 30, 0.20)');
  grad.addColorStop(1.0, 'rgba(15, 22, 30, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createSantaCapeTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Rich royal crimson velvet base with subtle vertical drape shading
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#9e0e1b');
  grad.addColorStop(0.18, '#c81625');
  grad.addColorStop(0.76, '#bf1321');
  grad.addColorStop(0.84, '#a10f1b');
  grad.addColorStop(1.0, '#f5f7fb');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical velvet fold luster bands
  for (let x = 0; x < w; x += 2) {
    const u = x / w;
    const wave = Math.sin(u * Math.PI * 10) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(255, 210, 215, ${0.018 + wave * 0.032})`;
    ctx.fillRect(x, 0, 2, h * 0.84);
  }

  // Soft velvet grain
  for (let i = 0; i < 900; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h * 0.84;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(40,0,8,0.05)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Thin snow-white fur piping along left and right cape borders
  const sideFurW = 9;
  const leftGrad = ctx.createLinearGradient(0, 0, sideFurW, 0);
  leftGrad.addColorStop(0.0, '#f7f9fc');
  leftGrad.addColorStop(0.7, '#eef2f7');
  leftGrad.addColorStop(1.0, 'rgba(238,242,247,0.0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, sideFurW, h);

  const rightGrad = ctx.createLinearGradient(w, 0, w - sideFurW, 0);
  rightGrad.addColorStop(0.0, '#f7f9fc');
  rightGrad.addColorStop(0.7, '#eef2f7');
  rightGrad.addColorStop(1.0, 'rgba(238,242,247,0.0)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(w - sideFurW, 0, sideFurW, h);

  // Gleaming festive gold ornamental band above the white fur hem
  const goldY = Math.round(h * 0.815);
  const goldH = Math.round(h * 0.042);
  const goldGrad = ctx.createLinearGradient(0, goldY, 0, goldY + goldH);
  goldGrad.addColorStop(0.0, '#b8821c');
  goldGrad.addColorStop(0.45, '#ffe078');
  goldGrad.addColorStop(1.0, '#c68d20');
  ctx.fillStyle = goldGrad;
  ctx.fillRect(sideFurW - 2, goldY, w - (sideFurW - 2) * 2, goldH);

  // Subtle repeating gold diamond motif inside the ribbon
  ctx.fillStyle = '#fff3b8';
  for (let x = 16; x < w - 16; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, goldY + 2);
    ctx.lineTo(x + 4, goldY + goldH * 0.5);
    ctx.lineTo(x, goldY + goldH - 2);
    ctx.lineTo(x - 4, goldY + goldH * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  // Thick plush white fur hem along bottom edge with soft scalloped boundary
  const furTop = Math.round(h * 0.86);
  ctx.fillStyle = '#f5f8fc';
  ctx.fillRect(0, furTop, w, h - furTop);
  for (let x = 0; x <= w; x += 10) {
    ctx.beginPath();
    ctx.arc(x, furTop + 2, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f7f9fd';
    ctx.fill();
  }
  for (let i = 0; i < 420; i++) {
    const fx = Math.random() * w;
    const fy = furTop - 2 + Math.random() * (h - furTop + 2);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(180, 198, 222, 0.28)' : 'rgba(255, 255, 255, 0.48)';
    ctx.fillRect(fx, fy, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// World-space Verlet cloth simulation for Santa's knee-length fur-trimmed flowing cape.
// Combines heavy lined-velvet dynamics (partial root-motion carry, exponential drag) with
// a strict back-hemisphere clearance shield, vertical anti-flip cap, and continuous 3D
// plush fur hem bolster so the cape billows heroically without ever clipping or flipping.
class SantaCapeCloth {
  constructor(scene, matFur) {
    this.scene = scene;
    this.cols = 9;
    this.rows = 13;
    this.count = this.cols * this.rows;
    this.length = 0.88;
    this.topHalfWidth = 0.21;
    this.bottomHalfWidth = 0.38;

    this.pos = new Float32Array(this.count * 3);
    this.prev = new Float32Array(this.count * 3);
    this.pinCurr = new Float32Array(this.cols * 3);
    this.pinPrev = new Float32Array(this.cols * 3);

    // Local shoulder pin offsets in chestGroup space (sculpted drapery pleats behind shoulders)
    this.pinLocal = [];
    for (let c = 0; c < this.cols; c++) {
      const s = (c / (this.cols - 1)) * 2 - 1; // -1 (right) to +1 (left)
      const pleatZ = Math.cos(c * Math.PI * 0.5) * 0.014;
      const x = s * this.topHalfWidth;
      const y = 0.272 - s * s * 0.022;
      const z = -0.178 + s * s * 0.052 + pleatZ;
      this.pinLocal.push(new THREE.Vector3(x, y, z));
    }

    // Precompute exact rest distances from gracefully arched A-line reference cape with subtle pleats
    const refPos = [];
    for (let r = 0; r < this.rows; r++) {
      const v = r / (this.rows - 1);
      const halfW = THREE.MathUtils.lerp(
        this.topHalfWidth,
        this.bottomHalfWidth,
        Math.pow(v, 0.88)
      );
      for (let c = 0; c < this.cols; c++) {
        const s = (c / (this.cols - 1)) * 2 - 1;
        const archLen = this.length * (1.0 - s * s * 0.075);
        const pleat = Math.cos(c * Math.PI * 0.5) * (0.014 + v * 0.018);
        const x = s * halfW;
        const y = -v * archLen;
        const z = -v * 0.09 + s * s * 0.048 * (1 - v * 0.5) + pleat;
        refPos.push(new THREE.Vector3(x, y, z));
      }
    }

    this.constraints = [];
    const addLink = (a, b, stiffness) => {
      const dist = refPos[a].distanceTo(refPos[b]);
      this.constraints.push({ a, b, rest: dist, stiffness });
    };

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        if (r + 1 < this.rows) addLink(i, i + this.cols, 1.0); // Vertical structural
        if (c + 1 < this.cols) addLink(i, i + 1, 0.86); // Horizontal structural
        if (r + 1 < this.rows && c + 1 < this.cols) {
          addLink(i, i + this.cols + 1, 0.48); // Shear diag 1
          addLink(i + 1, i + this.cols, 0.48); // Shear diag 2
        }
        if (r + 2 < this.rows) addLink(i, i + this.cols * 2, 0.46); // Heavy velvet vertical bend
        if (c + 2 < this.cols) addLink(i, i + 2, 0.34); // Heavy velvet horizontal bend
      }
    }

    // Build smooth indexed BufferGeometry
    const geo = new THREE.BufferGeometry();
    const uvs = new Float32Array(this.count * 2);
    for (let r = 0; r < this.rows; r++) {
      const v = 1.0 - r / (this.rows - 1);
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        uvs[idx * 2] = c / (this.cols - 1);
        uvs[idx * 2 + 1] = v;
      }
    }

    const indices = [];
    for (let r = 0; r < this.rows - 1; r++) {
      for (let c = 0; c < this.cols - 1; c++) {
        const i0 = r * this.cols + c;
        const i1 = i0 + 1;
        const i2 = i0 + this.cols;
        const i3 = i2 + 1;
        indices.push(i0, i1, i2);
        indices.push(i1, i3, i2);
      }
    }

    this.posAttr = new THREE.BufferAttribute(this.pos, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this.texture = createSantaCapeTexture();
    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      roughness: 0.74,
      metalness: 0.05,
      emissive: 0x280409,
      emissiveIntensity: 0.36,
      side: THREE.DoubleSide
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'SantaFlowingCape';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);

    // Continuous 3D plush snow-white fur bolster tube seamlessly tracing the bottom hem!
    this.hemCurvePts = 17;
    this.hemRadSegs = 8;
    const hemVertCount = this.hemCurvePts * this.hemRadSegs;
    this.hemPos = new Float32Array(hemVertCount * 3);
    const hemIndices = [];
    for (let i = 0; i < this.hemCurvePts - 1; i++) {
      for (let j = 0; j < this.hemRadSegs; j++) {
        const jNext = (j + 1) % this.hemRadSegs;
        const a = i * this.hemRadSegs + j;
        const b = a + this.hemRadSegs;
        const c = i * this.hemRadSegs + jNext;
        const d = c + this.hemRadSegs;
        hemIndices.push(a, c, b);
        hemIndices.push(c, d, b);
      }
    }
    const hemGeo = new THREE.BufferGeometry();
    this.hemPosAttr = new THREE.BufferAttribute(this.hemPos, 3);
    this.hemPosAttr.setUsage(THREE.DynamicDrawUsage);
    hemGeo.setAttribute('position', this.hemPosAttr);
    hemGeo.setIndex(hemIndices);
    hemGeo.computeVertexNormals();

    this.hemFurMesh = new THREE.Mesh(hemGeo, matFur);
    this.hemFurMesh.name = 'SantaCapeFurHem';
    this.hemFurMesh.castShadow = true;
    this.hemFurMesh.receiveShadow = true;
    this.hemFurMesh.frustumCulled = false;
    this.scene.add(this.hemFurMesh);

    this._hemSamples = Array.from({ length: this.hemCurvePts }, () => new THREE.Vector3());
    this._hemTang = new THREE.Vector3();
    this._hemN1 = new THREE.Vector3();
    this._hemN2 = new THREE.Vector3();
    this._upRef = new THREE.Vector3(0, 1, 0);

    this.initialized = false;
    this.prevCenter = new THREE.Vector3();
    this.currCenter = new THREE.Vector3();
    this.worldVel = new THREE.Vector3();
    this._moveDelta = new THREE.Vector3();
    this._aeroVel = new THREE.Vector3();
    this._tmpVec = new THREE.Vector3();
    this._tmpBack = new THREE.Vector3();
    this._tmpPelvisBack = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
    this._chestSpine = new THREE.Vector3();
    this._pelvisSpine = new THREE.Vector3();
    this._lowerSpine = new THREE.Vector3();
  }

  _updateWorldPins(chestGroup) {
    for (let c = 0; c < this.cols; c++) {
      this._tmpVec.copy(this.pinLocal[c]).applyMatrix4(chestGroup.matrixWorld);
      this.pinCurr[c * 3] = this._tmpVec.x;
      this.pinCurr[c * 3 + 1] = this._tmpVec.y;
      this.pinCurr[c * 3 + 2] = this._tmpVec.z;
    }
    const mid = Math.floor(this.cols / 2) * 3;
    this.currCenter.set(this.pinCurr[mid], this.pinCurr[mid + 1], this.pinCurr[mid + 2]);
  }

  _resetToRestPose(chestGroup) {
    this._tmpBack.set(0, 0, -1).transformDirection(chestGroup.matrixWorld);
    this._tmpBack.y = 0;
    if (this._tmpBack.lengthSq() < 0.0001) this._tmpBack.set(0, 0, -1);
    else this._tmpBack.normalize();
    this._tmpRight.set(-this._tmpBack.z, 0, this._tmpBack.x);

    for (let c = 0; c < this.cols; c++) {
      this.pinPrev[c * 3] = this.pinCurr[c * 3];
      this.pinPrev[c * 3 + 1] = this.pinCurr[c * 3 + 1];
      this.pinPrev[c * 3 + 2] = this.pinCurr[c * 3 + 2];
    }

    for (let r = 0; r < this.rows; r++) {
      const v = r / (this.rows - 1);
      const halfW = THREE.MathUtils.lerp(
        this.topHalfWidth,
        this.bottomHalfWidth,
        Math.pow(v, 0.88)
      );
      for (let c = 0; c < this.cols; c++) {
        const s = (c / (this.cols - 1)) * 2 - 1;
        const archLen = this.length * (1.0 - s * s * 0.075);
        const pleat = Math.cos(c * Math.PI * 0.5) * (0.014 + v * 0.02);
        const backOff = 0.05 + v * 0.14 + pleat;

        const px =
          this.currCenter.x + this._tmpRight.x * (s * halfW) + this._tmpBack.x * backOff;
        const py = this.pinCurr[c * 3 + 1] - v * archLen;
        const pz =
          this.currCenter.z + this._tmpRight.z * (s * halfW) + this._tmpBack.z * backOff;

        const idx = (r * this.cols + c) * 3;
        this.pos[idx] = px;
        this.pos[idx + 1] = py;
        this.pos[idx + 2] = pz;
        this.prev[idx] = px;
        this.prev[idx + 1] = py;
        this.prev[idx + 2] = pz;
      }
    }
    this.prevCenter.copy(this.currCenter);
    this.initialized = true;
  }

  _updateHemFurTube() {
    const bottomRowOffset = (this.rows - 1) * this.cols;
    const maxCol = this.cols - 1;

    for (let i = 0; i < this.hemCurvePts; i++) {
      const t = (i / (this.hemCurvePts - 1)) * maxCol;
      const c0 = Math.min(maxCol, Math.floor(t));
      const c1 = Math.min(maxCol, c0 + 1);
      const frac = t - c0;
      const i0 = (bottomRowOffset + c0) * 3;
      const i1 = (bottomRowOffset + c1) * 3;
      this._hemSamples[i].set(
        THREE.MathUtils.lerp(this.pos[i0], this.pos[i1], frac),
        THREE.MathUtils.lerp(this.pos[i0 + 1], this.pos[i1 + 1], frac),
        THREE.MathUtils.lerp(this.pos[i0 + 2], this.pos[i1 + 2], frac)
      );
    }

    for (let i = 0; i < this.hemCurvePts; i++) {
      const pCurr = this._hemSamples[i];
      const pPrev = this._hemSamples[Math.max(0, i - 1)];
      const pNext = this._hemSamples[Math.min(this.hemCurvePts - 1, i + 1)];
      this._hemTang.subVectors(pNext, pPrev);
      if (this._hemTang.lengthSq() < 1e-8) this._hemTang.set(1, 0, 0);
      else this._hemTang.normalize();

      this._hemN1.crossVectors(this._hemTang, this._upRef);
      if (this._hemN1.lengthSq() < 1e-4) {
        this._hemN1.set(0, 0, 1);
      } else {
        this._hemN1.normalize();
      }
      this._hemN2.crossVectors(this._hemTang, this._hemN1).normalize();

      const edgeU = i / (this.hemCurvePts - 1);
      const endTaper =
        edgeU < 0.08
          ? 0.52 + (edgeU / 0.08) * 0.48
          : edgeU > 0.92
            ? 0.52 + ((1 - edgeU) / 0.08) * 0.48
            : 1.0;
      const radius = 0.036 * endTaper;

      for (let j = 0; j < this.hemRadSegs; j++) {
        const ang = (j / this.hemRadSegs) * Math.PI * 2;
        const ca = Math.cos(ang) * radius;
        const sa = Math.sin(ang) * radius * 0.92;
        const vIdx = (i * this.hemRadSegs + j) * 3;
        this.hemPos[vIdx] = pCurr.x + this._hemN1.x * ca + this._hemN2.x * sa;
        this.hemPos[vIdx + 1] = pCurr.y + this._hemN1.y * ca + this._hemN2.y * sa;
        this.hemPos[vIdx + 2] = pCurr.z + this._hemN1.z * ca + this._hemN2.z * sa;
      }
    }

    this.hemPosAttr.needsUpdate = true;
    this.hemFurMesh.geometry.computeVertexNormals();
  }

  update(rig, simState, dt) {
    const safeDt = THREE.MathUtils.clamp(dt, 0.001, 0.033);
    this._updateWorldPins(rig.chestGroup);

    const movedDist = this.initialized ? this.currCenter.distanceTo(this.prevCenter) : 999;
    if (!this.initialized || movedDist > 1.45) {
      this._resetToRestPose(rig.chestGroup);
    }

    // Frame shoulder displacement & world velocity (clamped so bursts remain smooth & controllable)
    this._moveDelta.subVectors(this.currCenter, this.prevCenter);
    this.worldVel.copy(this._moveDelta).divideScalar(safeDt);
    const rawSpeed = this.worldVel.length();
    if (rawSpeed > 26.0) {
      this.worldVel.multiplyScalar(26.0 / rawSpeed);
    }

    // Blended torso + pelvis horizontal back direction so clearance plane aligns cleanly with Santa's whole body
    this._tmpBack.set(0, 0, -1).transformDirection(rig.chestGroup.matrixWorld);
    this._tmpBack.y = 0;
    this._tmpPelvisBack.set(0, 0, -1).transformDirection(rig.pelvis.matrixWorld);
    this._tmpPelvisBack.y = 0;
    this._tmpBack.multiplyScalar(0.65).addScaledVector(this._tmpPelvisBack, 0.35);
    if (this._tmpBack.lengthSq() < 0.0001) this._tmpBack.set(0, 0, -1);
    else this._tmpBack.normalize();
    this._tmpRight.set(-this._tmpBack.z, 0, this._tmpBack.x);

    // Spine centerline anchors for smooth body-clearance pushout (never clips red coat or white coat hem!)
    this._chestSpine.set(0, 0.14, 0.01).applyMatrix4(rig.chestGroup.matrixWorld);
    this._pelvisSpine.set(0, 0.0, 0.01).applyMatrix4(rig.pelvis.matrixWorld);
    this._lowerSpine.set(0, -0.34, 0.0).applyMatrix4(rig.pelvis.matrixWorld);

    const {
      time,
      horizontalSpeed,
      dashBlend,
      airBlend,
      slashW,
      turnRate,
      groundHeight
    } = simState;

    const speedFactor = THREE.MathUtils.clamp(horizontalSpeed / 6.5, 0, 1.45);
    const activeBillow = Math.max(speedFactor * 0.78, dashBlend * 1.15, airBlend * 0.9);

    // Gentle arctic mountain summit breeze tuned for heavy lined velvet
    const windBack = 1.9 + Math.sin(time * 1.1) * 0.55 + Math.cos(time * 0.72) * 0.3;
    const windSide = Math.sin(time * 0.85) * 0.65 + Math.cos(time * 1.55) * 0.32;

    // Partial root-motion carry-over prevents violent dash whiplash while keeping weighty heroic trail
    const excessSpeedBlend = THREE.MathUtils.clamp((rawSpeed - 6.0) / 10.0, 0, 1);
    const followRatio = Math.min(
      0.72,
      0.20 + Math.max(dashBlend * 0.44, excessSpeedBlend * 0.44)
    );

    const substeps = 3;
    const subDt = safeDt / substeps;
    const subDt2 = subDt * subDt;
    const subCarryX = (this._moveDelta.x * followRatio) / substeps;
    const subCarryY = (this._moveDelta.y * followRatio) / substeps;
    const subCarryZ = (this._moveDelta.z * followRatio) / substeps;

    // Framerate-independent heavy velvet damping (settles cleanly after dashes & sudden stops)
    const dragRate = 6.4 + dashBlend * 3.6 + excessSpeedBlend * 2.0;
    const damping = Math.exp(-dragRate * subDt);
    const maxSubStepMove = 9.5 * subDt;
    const maxSubStepMoveSq = maxSubStepMove * maxSubStepMove;
    const floorY = groundHeight > -10 ? groundHeight + 0.075 : -999;
    const shoulderY = this.currCenter.y;

    const bx = this._tmpBack.x;
    const bz = this._tmpBack.z;
    const rx = this._tmpRight.x;
    const rz = this._tmpRight.z;

    // Cap velocity fed into aerodynamic push/lift so dash bursts stream dramatically without flipping
    this._aeroVel.copy(this.worldVel);
    const aeroSpeed = this._aeroVel.length();
    if (aeroSpeed > 11.0) {
      this._aeroVel.multiplyScalar(11.0 / aeroSpeed);
    }

    const fwdDot = Math.max(0, -(this._aeroVel.x * bx + this._aeroVel.z * bz));
    const sideDot = this._aeroVel.x * rx + this._aeroVel.z * rz;
    const trailingPush = windBack + fwdDot * 1.85 + dashBlend * 9.5 + slashW * 3.0;
    const liftBoost = Math.min(fwdDot * 0.45 + dashBlend * 4.4 + airBlend * 3.6, 6.2);
    const lateralStream =
      windSide -
      THREE.MathUtils.clamp(sideDot * 0.48, -3.5, 3.5) -
      THREE.MathUtils.clamp(turnRate * 0.36, -2.2, 2.2);

    for (let step = 0; step < substeps; step++) {
      const alpha = (step + 1) / substeps;

      // 1. Verlet integration for all free cloth vertices
      for (let r = 1; r < this.rows; r++) {
        const v = r / (this.rows - 1);
        const aeroW = 0.22 + v * 0.78;
        // Heavy lined velvet gravity with extra bottom-hem weight for plush fur trim
        const gravityY = -(25.5 + v * 11.5);

        for (let c = 0; c < this.cols; c++) {
          const s = (c / (this.cols - 1)) * 2 - 1;
          const idx = (r * this.cols + c) * 3;
          const x = this.pos[idx] + subCarryX;
          const y = this.pos[idx + 1] + subCarryY;
          const z = this.pos[idx + 2] + subCarryZ;
          const prevX = this.prev[idx] + subCarryX;
          const prevY = this.prev[idx + 1] + subCarryY;
          const prevZ = this.prev[idx + 2] + subCarryZ;

          let vx = (x - prevX) * damping;
          let vy = (y - prevY) * damping;
          let vz = (z - prevZ) * damping;
          const vSq = vx * vx + vy * vy + vz * vz;
          if (vSq > maxSubStepMoveSq) {
            const sc = maxSubStepMove / Math.sqrt(vSq);
            vx *= sc;
            vy *= sc;
            vz *= sc;
          }

          this.prev[idx] = x;
          this.prev[idx + 1] = y;
          this.prev[idx + 2] = z;

          // Lush heavy-velvet traveling wave ripples flowing from shoulders down to the fur hem
          const waveFreq = 4.2 + activeBillow * 3.4;
          const ripple =
            Math.sin(time * waveFreq - r * 0.56 + c * 0.58) * (0.75 + activeBillow * 1.95) +
            Math.cos(time * (waveFreq * 0.68) - r * 0.34 - c * 0.70) * (0.42 + activeBillow * 1.05);

          const edgeFlare = s * (0.45 + activeBillow * 1.15) * v;
          const lateralFlutter =
            Math.sin(time * (3.4 + activeBillow * 2.2) - r * 0.42 + c * 0.80) *
            (0.32 + activeBillow * 0.78);

          const backForce = (trailingPush + ripple) * aeroW;
          const sideForce = (lateralStream + lateralFlutter + edgeFlare) * aeroW;

          const ax = bx * backForce + rx * sideForce;
          const ay = gravityY + liftBoost * aeroW + Math.abs(ripple) * 0.10 * activeBillow * aeroW;
          const az = bz * backForce + rz * sideForce;

          this.pos[idx] = x + vx + ax * subDt2;
          this.pos[idx + 1] = y + vy + ay * subDt2;
          this.pos[idx + 2] = z + vz + az * subDt2;
        }
      }

      // 2. Pin top shoulder row smoothly along substep interpolation
      for (let c = 0; c < this.cols; c++) {
        const idx = c * 3;
        this.pos[idx] = THREE.MathUtils.lerp(this.pinPrev[idx], this.pinCurr[idx], alpha);
        this.pos[idx + 1] = THREE.MathUtils.lerp(
          this.pinPrev[idx + 1],
          this.pinCurr[idx + 1],
          alpha
        );
        this.pos[idx + 2] = THREE.MathUtils.lerp(
          this.pinPrev[idx + 2],
          this.pinCurr[idx + 2],
          alpha
        );
        this.prev[idx] = this.pos[idx];
        this.prev[idx + 1] = this.pos[idx + 1];
        this.prev[idx + 2] = this.pos[idx + 2];
      }

      // 3. Constraint relaxation + strict back-hemisphere shield & vertical anti-flip cap
      const constraintCount = this.constraints.length;
      for (let iter = 0; iter < 6; iter++) {
        for (let k = 0; k < constraintCount; k++) {
          const link = this.constraints[k];
          const a3 = link.a * 3;
          const b3 = link.b * 3;
          const dx = this.pos[b3] - this.pos[a3];
          const dy = this.pos[b3 + 1] - this.pos[a3 + 1];
          const dz = this.pos[b3 + 2] - this.pos[a3 + 2];
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq < 1e-9) continue;
          const dist = Math.sqrt(dSq);
          const diff = ((dist - link.rest) / dist) * link.stiffness;

          const aPinned = link.a < this.cols;
          const bPinned = link.b < this.cols;
          if (aPinned && bPinned) continue;
          if (aPinned) {
            this.pos[b3] -= dx * diff;
            this.pos[b3 + 1] -= dy * diff;
            this.pos[b3 + 2] -= dz * diff;
          } else if (bPinned) {
            this.pos[a3] += dx * diff;
            this.pos[a3 + 1] += dy * diff;
            this.pos[a3 + 2] += dz * diff;
          } else {
            const half = diff * 0.5;
            this.pos[a3] += dx * half;
            this.pos[a3 + 1] += dy * half;
            this.pos[a3 + 2] += dz * half;
            this.pos[b3] -= dx * half;
            this.pos[b3 + 1] -= dy * half;
            this.pos[b3 + 2] -= dz * half;
          }
        }

        // Strict Back-Hemisphere Shield + Vertical Anti-Flip + Lateral Cone Bounds
        for (let r = 1; r < this.rows; r++) {
          const v = r / (this.rows - 1);
          let sx;
          let sz;
          if (v < 0.5) {
            const tv = v * 2.0;
            sx = THREE.MathUtils.lerp(this._chestSpine.x, this._pelvisSpine.x, tv);
            sz = THREE.MathUtils.lerp(this._chestSpine.z, this._pelvisSpine.z, tv);
          } else {
            const tv = (v - 0.5) * 2.0;
            sx = THREE.MathUtils.lerp(this._pelvisSpine.x, this._lowerSpine.x, tv);
            sz = THREE.MathUtils.lerp(this._pelvisSpine.z, this._lowerSpine.z, tv);
          }

          // Cleanly clears Santa's red coat, black belt & white coat hem torus (radius ~0.255)
          const minBack = 0.215 + Math.sin(Math.min(1.0, v * 1.35) * Math.PI * 0.5) * 0.068;
          const maxSide =
            THREE.MathUtils.lerp(this.topHalfWidth, this.bottomHalfWidth, Math.pow(v, 0.88)) +
            v * 0.30;
          const maxY = shoulderY - v * 0.14 + 0.015;

          for (let c = 0; c < this.cols; c++) {
            const idx = (r * this.cols + c) * 3;
            let px = this.pos[idx];
            let py = this.pos[idx + 1];
            let pz = this.pos[idx + 2];

            const ox = px - sx;
            const oz = pz - sz;
            const backProj = ox * bx + oz * bz;
            const sideProj = ox * rx + oz * rz;
            let clamped = false;

            if (backProj < minBack) {
              const push = minBack - backProj;
              px += bx * push;
              pz += bz * push;
              clamped = true;
            }

            if (sideProj > maxSide) {
              const pull = sideProj - maxSide;
              px -= rx * pull;
              pz -= rz * pull;
              clamped = true;
            } else if (sideProj < -maxSide) {
              const pull = -maxSide - sideProj;
              px += rx * pull;
              pz += rz * pull;
              clamped = true;
            }

            if (py > maxY) {
              py = maxY;
              clamped = true;
            }

            if (py < floorY) {
              py = floorY;
              clamped = true;
            }

            if (clamped) {
              this.pos[idx] = px;
              this.pos[idx + 1] = py;
              this.pos[idx + 2] = pz;
              this.prev[idx] = THREE.MathUtils.lerp(this.prev[idx], px, 0.28);
              this.prev[idx + 1] = THREE.MathUtils.lerp(this.prev[idx + 1], py, 0.28);
              this.prev[idx + 2] = THREE.MathUtils.lerp(this.prev[idx + 2], pz, 0.28);
            }
          }
        }
      }
    }

    // Store current anchors for next frame's substep interpolation
    this.pinPrev.set(this.pinCurr);
    this.prevCenter.copy(this.currCenter);

    // Sync GPU buffers & smooth shading normals
    this.posAttr.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this._updateHemFurTube();
  }
}

export class SantaCharacterModel {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.onFootstep = options.onFootstep ?? null;

    this.root = new THREE.Group();
    this.root.name = 'TacticalSanta';
    this.scene.add(this.root);

    // Animation state accumulators
    this.walkPhase = 0;
    this.lastStepHalf = 0;
    this.turnStepBlend = 0;
    this.turnStepPhase = 0;
    this.lastTurnStepHalf = 0;
    this.wasTurnInPlace = false;
    this.crouchBlend = 0;
    this.guardBlend = 0;
    this.parryBlend = 0;
    this.hookBlend = 0;
    this.rifleBlend = 0;
    this.staffBlend = 0;
    this.staffCastBlend = 0;
    this.staffShieldBlend = 0;
    this.sprintBlend = 0;
    this.dashBlend = 0;
    this.airBlend = 0;
    this.grabbedBlend = 0;
    this.thrownBlend = 0;
    this.landCompression = 0;
    this.breathTime = 0;
    this.bankAngle = 0;
    this.wasGrounded = true;

    // Spring-damper state for Santa's bouncy floppy hat tail & pom-pom
    this.hatSpringX = 0;
    this.hatSpringZ = 0;
    this.hatVelX = 0;
    this.hatVelZ = 0;
    this._prevRootPos = new THREE.Vector3();
    this._hatInitialized = false;

    this._tmpGripVec = new THREE.Vector3();
    this._tmpSwordEuler = new THREE.Euler(0, 0, 0, 'XYZ');
    this._rifleBasisX = new THREE.Vector3();
    this._rifleBasisY = new THREE.Vector3();
    this._rifleBasisZ = new THREE.Vector3();
    this._rifleBasisMat = new THREE.Matrix4();
    this._rifleWorldQuat = new THREE.Quaternion();
    this._rifleParentQuat = new THREE.Quaternion();
    this._rifleLocalQuat = new THREE.Quaternion();
    this._baseSwordQuat = new THREE.Quaternion();
    this._rifleGripVec = new THREE.Vector3();
    this._worldUp = new THREE.Vector3(0, 1, 0);

    // Classic Santa Material Palette (vivid festive crimson, snow-white fur, warm skin, black leather & gleaming gold)
    this.matSantaCrimson = new THREE.MeshStandardMaterial({
      color: 0xcf1826,
      emissive: 0x280408,
      emissiveIntensity: 0.34,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide
    });
    this.matSantaRedDeep = new THREE.MeshStandardMaterial({
      color: 0xaa111e,
      emissive: 0x1e0306,
      emissiveIntensity: 0.3,
      roughness: 0.82,
      metalness: 0.04
    });
    this.matSantaTrim = new THREE.MeshStandardMaterial({
      color: 0xf7f9fc,
      emissive: 0x1e2530,
      emissiveIntensity: 0.28,
      roughness: 0.94,
      metalness: 0.0
    });
    this.matBeard = new THREE.MeshStandardMaterial({
      color: 0xfafbfd,
      emissive: 0x1d232c,
      emissiveIntensity: 0.24,
      roughness: 0.9,
      metalness: 0.0
    });
    this.matDark = new THREE.MeshStandardMaterial({
      color: 0x16181e,
      roughness: 0.46,
      metalness: 0.18
    });
    this.matGold = new THREE.MeshStandardMaterial({
      color: 0xf5c542,
      emissive: 0x422a04,
      emissiveIntensity: 0.36,
      roughness: 0.28,
      metalness: 0.84
    });
    this.matSkin = new THREE.MeshStandardMaterial({
      color: 0xf0be9c,
      emissive: 0x221008,
      emissiveIntensity: 0.16,
      roughness: 0.72,
      metalness: 0.02
    });
    this.matRosy = new THREE.MeshStandardMaterial({
      color: 0xe67e72,
      emissive: 0x2a0b09,
      emissiveIntensity: 0.18,
      roughness: 0.64,
      metalness: 0.02
    });
    this.matEyeDark = new THREE.MeshStandardMaterial({
      color: 0x171a22,
      roughness: 0.18,
      metalness: 0.2
    });
    this.matSolidEye = new THREE.MeshStandardMaterial({
      color: 0x62a4cf,
      emissive: 0x285675,
      emissiveIntensity: 0.68,
      roughness: 0.24,
      metalness: 0.62
    });

    this._buildContactShadow();
    this._buildRig();
    this.capeCloth = new SantaCapeCloth(this.scene, this.matSantaTrim);
  }

  _buildContactShadow() {
    const geo = new THREE.PlaneGeometry(1.18, 1.18);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.contactShadow = new THREE.Mesh(geo, mat);
    this.contactShadow.renderOrder = 1;
    this.scene.add(this.contactShadow);
    this._upVec = new THREE.Vector3(0, 1, 0);
    this._shadowQuat = new THREE.Quaternion();
  }

  _mesh(geo, mat, castShadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    return m;
  }

  _buildRig() {
    // Pelvis / root motion hub — Classic Santa Coat Skirt + Thick Black Leather Belt & Gold Buckle
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.89, 0);
    this.pelvis.rotation.order = 'YXZ';
    this.root.add(this.pelvis);

    // Fuller crimson lower coat skirt wrapping smoothly around Santa's hips
    const coatSkirt = this._mesh(
      new THREE.CylinderGeometry(0.185, 0.228, 0.23, 14),
      this.matSantaCrimson
    );
    coatSkirt.scale.set(1.06, 1.0, 0.92);
    coatSkirt.position.set(0, -0.025, 0.01);
    this.pelvis.add(coatSkirt);

    // Plush snow-white fur trim around bottom edge of Santa's coat
    const coatHemTrim = this._mesh(
      new THREE.TorusGeometry(0.215, 0.036, 10, 22),
      this.matSantaTrim
    );
    coatHemTrim.rotation.x = Math.PI / 2;
    coatHemTrim.scale.set(1.06, 0.92, 1.0);
    coatHemTrim.position.set(0, -0.135, 0.01);
    this.pelvis.add(coatHemTrim);

    // Lower front white fur placket continuity down the coat skirt
    const skirtPlacket = this._mesh(new THREE.BoxGeometry(0.068, 0.20, 0.042), this.matSantaTrim);
    skirtPlacket.position.set(0, -0.035, 0.188);
    this.pelvis.add(skirtPlacket);

    // Iconic thick black leather Santa belt around the jolly waist
    const beltBand = this._mesh(
      new THREE.CylinderGeometry(0.202, 0.202, 0.088, 16),
      this.matDark
    );
    beltBand.scale.set(1.06, 1.0, 0.94);
    beltBand.position.set(0, 0.072, 0.012);
    this.pelvis.add(beltBand);

    // Large hollow-frame gleaming GOLD Santa belt buckle on the front!
    const buckleGroup = new THREE.Group();
    buckleGroup.position.set(0, 0.072, 0.198);
    const bTop = this._mesh(new THREE.BoxGeometry(0.118, 0.022, 0.028), this.matGold);
    bTop.position.y = 0.042;
    const bBot = this._mesh(new THREE.BoxGeometry(0.118, 0.022, 0.028), this.matGold);
    bBot.position.y = -0.042;
    const bLeft = this._mesh(new THREE.BoxGeometry(0.022, 0.106, 0.028), this.matGold);
    bLeft.position.x = 0.048;
    const bRight = this._mesh(new THREE.BoxGeometry(0.022, 0.106, 0.028), this.matGold);
    bRight.position.x = -0.048;
    const bProng = this._mesh(new THREE.BoxGeometry(0.055, 0.015, 0.022), this.matGold);
    bProng.position.set(-0.016, 0, 0.004);
    const bKeeper = this._mesh(new THREE.BoxGeometry(0.022, 0.098, 0.032), this.matGold);
    bKeeper.position.set(0.082, 0, -0.008);
    buckleGroup.add(bTop, bBot, bLeft, bRight, bProng, bKeeper);
    this.pelvis.add(buckleGroup);

    // Gold belt studs on sides & back so the classic belt gleams even when cape billows up
    for (const [sx, sz, ry] of [
      [0.21, 0.01, Math.PI / 2],
      [-0.21, 0.01, -Math.PI / 2],
      [0, -0.175, 0]
    ]) {
      const stud = this._mesh(new THREE.BoxGeometry(0.024, 0.076, 0.022), this.matGold);
      stud.position.set(sx, 0.072, sz);
      stud.rotation.y = ry;
      this.pelvis.add(stud);
    }

    // Lower Spine / Waist (fuller jolly Santa belly!)
    this.spine = new THREE.Group();
    this.spine.position.set(0, 0.08, 0);
    this.spine.rotation.order = 'YXZ';
    this.pelvis.add(this.spine);

    const abdomen = this._mesh(
      new THREE.CylinderGeometry(0.188, 0.194, 0.23, 14),
      this.matSantaCrimson
    );
    abdomen.scale.set(1.06, 1.0, 0.94);
    abdomen.position.set(0, 0.115, 0.014);
    this.spine.add(abdomen);

    // Jolly rounded Santa belly fullness in front above the belt
    const bellyCurve = this._mesh(new THREE.SphereGeometry(0.178, 14, 12), this.matSantaCrimson);
    bellyCurve.scale.set(1.08, 0.88, 0.92);
    bellyCurve.position.set(0, 0.10, 0.042);
    this.spine.add(bellyCurve);

    const bellyPlacket = this._mesh(new THREE.BoxGeometry(0.068, 0.21, 0.042), this.matSantaTrim);
    bellyPlacket.position.set(0, 0.115, 0.194);
    this.spine.add(bellyPlacket);

    // Upper Torso / Chest (Full Classic Red Santa Coat — NO tactical vest or backpack!)
    this.chestGroup = new THREE.Group();
    this.chestGroup.position.set(0, 0.20, 0);
    this.chestGroup.rotation.order = 'YXZ';
    this.spine.add(this.chestGroup);

    const chest = this._mesh(
      new THREE.CylinderGeometry(0.205, 0.192, 0.29, 14),
      this.matSantaCrimson
    );
    chest.scale.set(1.10, 1.0, 0.84);
    chest.position.set(0, 0.145, 0.008);
    this.chestGroup.add(chest);

    const chestRounding = this._mesh(new THREE.SphereGeometry(0.195, 14, 10), this.matSantaCrimson);
    chestRounding.scale.set(1.12, 0.78, 0.82);
    chestRounding.position.set(0, 0.17, 0.015);
    this.chestGroup.add(chestRounding);

    // Front plush white fur center placket + gleaming gold coat buttons
    const chestPlacket = this._mesh(new THREE.BoxGeometry(0.072, 0.27, 0.045), this.matSantaTrim);
    chestPlacket.position.set(0, 0.14, 0.168);
    this.chestGroup.add(chestPlacket);

    for (const btnY of [0.06, 0.145, 0.225]) {
      const btn = this._mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.018, 10), this.matGold);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0.056, btnY, 0.178);
      this.chestGroup.add(btn);
    }

    // Sculpted cozy snow-white fur shoulder capelet sloping organically around neck & shoulders
    const mantleRing = this._mesh(
      new THREE.TorusGeometry(0.165, 0.052, 10, 22),
      this.matSantaTrim
    );
    mantleRing.rotation.x = Math.PI / 2 + 0.14;
    mantleRing.scale.set(1.18, 0.90, 0.90);
    mantleRing.position.set(0, 0.285, -0.015);
    this.chestGroup.add(mantleRing);

    // Organic rounded fur puffs gently sloping down across back cape attachment
    const mantlePuffCoords = [
      [-0.19, 0.258, -0.075, 0.056],
      [-0.12, 0.278, -0.145, 0.060],
      [-0.045, 0.288, -0.168, 0.062],
      [0.045, 0.288, -0.168, 0.062],
      [0.12, 0.278, -0.145, 0.060],
      [0.19, 0.258, -0.075, 0.056],
      [-0.12, 0.282, 0.088, 0.050],
      [0.12, 0.282, 0.088, 0.050]
    ];
    for (const [mx, my, mz, mr] of mantlePuffCoords) {
      const puff = this._mesh(new THREE.SphereGeometry(mr, 10, 8), this.matSantaTrim);
      puff.scale.set(1.08, 0.76, 0.96);
      puff.position.set(mx, my, mz);
      this.chestGroup.add(puff);
    }

    // Ornate gold cape clasps & connecting chain across front collar
    const claspL = this._mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.016, 10), this.matGold);
    claspL.rotation.x = Math.PI / 2;
    claspL.position.set(0.10, 0.272, 0.148);
    const claspR = this._mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.016, 10), this.matGold);
    claspR.rotation.x = Math.PI / 2;
    claspR.position.set(-0.10, 0.272, 0.148);
    const claspChain = this._mesh(
      new THREE.TorusGeometry(0.095, 0.0085, 6, 14, Math.PI),
      this.matGold
    );
    claspChain.rotation.z = Math.PI;
    claspChain.scale.set(1.02, 0.36, 1.0);
    claspChain.position.set(0, 0.272, 0.152);
    this.chestGroup.add(claspL, claspR, claspChain);

    // High plush white fleece collar
    const collar = this._mesh(
      new THREE.CylinderGeometry(0.118, 0.145, 0.068, 14),
      this.matSantaTrim
    );
    collar.position.set(0, 0.312, 0.0);
    this.chestGroup.add(collar);

    // Head Group: Warm Santa Face + Fluffy White Hair + Lush Beard & Mustache + Subtle Solid Eye + Big Floppy Santa Hat!
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.34, 0.01);
    this.headGroup.rotation.order = 'YXZ';
    this.chestGroup.add(this.headGroup);

    const neck = this._mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.08, 10), this.matSkin);
    neck.position.y = 0.03;
    this.headGroup.add(neck);

    // Warm classic Santa head
    const head = this._mesh(new THREE.SphereGeometry(0.106, 16, 14), this.matSkin);
    head.position.set(0, 0.16, 0.008);
    head.scale.set(0.98, 1.04, 1.03);
    this.headGroup.add(head);

    // Cute warm-toned Santa ears
    const earL = this._mesh(new THREE.SphereGeometry(0.024, 8, 6), this.matSkin);
    earL.scale.set(0.55, 1.1, 0.85);
    earL.position.set(0.102, 0.158, 0.002);
    const earR = this._mesh(new THREE.SphereGeometry(0.024, 8, 6), this.matSkin);
    earR.scale.set(0.55, 1.1, 0.85);
    earR.position.set(-0.102, 0.158, 0.002);
    this.headGroup.add(earL, earR);

    // Rosy Santa nose & warm winter cheeks
    const santaNose = this._mesh(new THREE.SphereGeometry(0.025, 10, 8), this.matRosy);
    santaNose.scale.set(1.06, 0.92, 1.12);
    santaNose.position.set(0, 0.148, 0.114);
    this.headGroup.add(santaNose);

    const cheekL = this._mesh(new THREE.SphereGeometry(0.024, 8, 6), this.matRosy);
    cheekL.scale.set(1.1, 0.72, 0.55);
    cheekL.position.set(0.056, 0.138, 0.092);
    const cheekR = this._mesh(new THREE.SphereGeometry(0.024, 8, 6), this.matRosy);
    cheekR.scale.set(1.1, 0.72, 0.55);
    cheekR.position.set(-0.056, 0.138, 0.092);
    this.headGroup.add(cheekL, cheekR);

    // Right eye (warm expressive Santa eye + white glint)
    const rightEye = this._mesh(new THREE.SphereGeometry(0.015, 8, 8), this.matEyeDark, false);
    rightEye.position.set(-0.038, 0.174, 0.099);
    const rightGlint = this._mesh(new THREE.SphereGeometry(0.005, 6, 6), this.matBeard, false);
    rightGlint.position.set(-0.034, 0.178, 0.111);
    this.headGroup.add(rightEye, rightGlint);

    // Subtle Solid Eye ocular piece gently kept over Santa's left eye (+X)
    const solidEyeFrame = this._mesh(new THREE.BoxGeometry(0.054, 0.030, 0.020), this.matDark);
    solidEyeFrame.position.set(0.040, 0.174, 0.100);
    const solidEyeLens = this._mesh(new THREE.BoxGeometry(0.040, 0.018, 0.024), this.matSolidEye);
    solidEyeLens.position.set(0.040, 0.174, 0.102);
    const solidEyeStrap = this._mesh(new THREE.BoxGeometry(0.068, 0.012, 0.012), this.matDark);
    solidEyeStrap.position.set(0.075, 0.176, 0.072);
    solidEyeStrap.rotation.y = -0.68;
    this.headGroup.add(solidEyeFrame, solidEyeLens, solidEyeStrap);

    // Bushy snowy-white Santa eyebrows!
    const browGeo = new THREE.CapsuleGeometry(0.012, 0.034, 4, 8);
    const browL = this._mesh(browGeo, this.matBeard);
    browL.rotation.z = Math.PI / 2 - 0.12;
    browL.position.set(0.040, 0.200, 0.102);
    const browR = this._mesh(browGeo, this.matBeard);
    browR.rotation.z = Math.PI / 2 + 0.12;
    browR.position.set(-0.040, 0.200, 0.102);
    this.headGroup.add(browL, browR);

    // Iconic lush sweeping white handlebar mustache!
    const stacheGeo = new THREE.CapsuleGeometry(0.022, 0.052, 5, 10);
    const stacheL = this._mesh(stacheGeo, this.matBeard);
    stacheL.position.set(0.046, 0.116, 0.116);
    stacheL.rotation.set(0.18, -0.35, 1.24);
    const stacheR = this._mesh(stacheGeo, this.matBeard);
    stacheR.position.set(-0.046, 0.116, 0.116);
    stacheR.rotation.set(0.18, 0.35, -1.24);
    const stacheCenter = this._mesh(new THREE.SphereGeometry(0.026, 8, 8), this.matBeard);
    stacheCenter.scale.set(1.4, 0.85, 0.9);
    stacheCenter.position.set(0, 0.124, 0.114);
    this.headGroup.add(stacheL, stacheR, stacheCenter);

    // Full multi-layered fluffy Santa beard (cheek sideburns -> full jaw -> chest-draping beard!)
    const beardLayers = [
      // Cheek sideburns (even visible peeking out from rear 3/4 angles!)
      [0.088, 0.128, 0.052, 0.044, 0.9, 1.25, 0.9],
      [-0.088, 0.128, 0.052, 0.044, 0.9, 1.25, 0.9],
      // Main full upper beard cushion
      [0, 0.075, 0.096, 0.082, 1.26, 1.0, 0.82],
      // Sculpted mid-beard volume puffs
      [0.052, 0.042, 0.098, 0.062, 1.0, 1.15, 0.82],
      [-0.052, 0.042, 0.098, 0.062, 1.0, 1.15, 0.82],
      // Full rounded lower chest beard + jolly soft tip
      [0, -0.008, 0.106, 0.074, 1.05, 1.24, 0.78],
      [0, -0.062, 0.102, 0.052, 0.92, 1.18, 0.72]
    ];
    for (const [bx, by, bz, br, sx, sy, sz] of beardLayers) {
      const tuft = this._mesh(new THREE.SphereGeometry(br, 10, 8), this.matBeard);
      tuft.scale.set(sx, sy, sz);
      tuft.position.set(bx, by, bz);
      this.headGroup.add(tuft);
    }

    // Fluffy snow-white Santa hair peeking cleanly from under the back & sides of the hat!
    const hairBackCoords = [
      [0, 0.135, -0.092, 0.048],
      [0.056, 0.138, -0.075, 0.044],
      [-0.056, 0.138, -0.075, 0.044],
      [0.092, 0.155, -0.035, 0.038],
      [-0.092, 0.155, -0.035, 0.038]
    ];
    for (const [hx, hy, hz, hr] of hairBackCoords) {
      const hairTuft = this._mesh(new THREE.SphereGeometry(hr, 8, 6), this.matBeard);
      hairTuft.scale.set(1.12, 0.92, 0.85);
      hairTuft.position.set(hx, hy, hz);
      this.headGroup.add(hairTuft);
    }

    // Iconic Oversized Classic Santa Hat with Plush Fluffy Brim & Spring-Swaying Drooping Pom-Pom Tail!
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.205, 0.002);
    hatGroup.rotation.x = -0.16;
    this.headGroup.add(hatGroup);

    // Thick plush fur hat cuff
    const brimBase = this._mesh(
      new THREE.TorusGeometry(0.112, 0.031, 10, 22),
      this.matSantaTrim
    );
    brimBase.rotation.x = Math.PI / 2;
    hatGroup.add(brimBase);

    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const tuft = this._mesh(new THREE.SphereGeometry(0.033, 8, 6), this.matSantaTrim);
      tuft.position.set(Math.cos(ang) * 0.112, (i % 2) * 0.005, Math.sin(ang) * 0.112);
      tuft.scale.set(1.12, 0.94, 1.12);
      hatGroup.add(tuft);
    }

    // Tall lush crimson crown arching organically backward & slightly to the right for iconic silhouette!
    const hatCrownBase = this._mesh(
      new THREE.CylinderGeometry(0.088, 0.114, 0.135, 14),
      this.matSantaCrimson
    );
    hatCrownBase.position.set(-0.008, 0.072, -0.012);
    hatCrownBase.rotation.set(-0.20, 0, 0.16);
    hatGroup.add(hatCrownBase);

    const hatCrownMid = this._mesh(
      new THREE.CylinderGeometry(0.058, 0.090, 0.155, 14),
      this.matSantaCrimson
    );
    hatCrownMid.position.set(-0.042, 0.158, -0.048);
    hatCrownMid.rotation.set(-0.62, 0, 0.42);
    hatGroup.add(hatCrownMid);

    // Smooth bend joint sphere connecting mid crown into the swinging tail
    const hatBend = this._mesh(new THREE.SphereGeometry(0.058, 12, 10), this.matSantaCrimson);
    hatBend.position.set(-0.078, 0.202, -0.088);
    hatGroup.add(hatBend);

    // Dynamic drooping Santa hat tail + big fluffy white pom-pom (dangles cleanly past right ear/shoulder!)
    this.hoodTail = new THREE.Group();
    this.hoodTail.position.set(-0.080, 0.202, -0.090);
    hatGroup.add(this.hoodTail);

    const tailCone = this._mesh(
      new THREE.ConeGeometry(0.056, 0.30, 12),
      this.matSantaCrimson
    );
    tailCone.rotation.set(-Math.PI * 0.84, 0, 0.38);
    tailCone.position.set(-0.056, -0.118, -0.058);
    this.hoodTail.add(tailCone);

    const pomPomGroup = new THREE.Group();
    pomPomGroup.position.set(-0.112, -0.242, -0.115);
    const pomCore = this._mesh(new THREE.SphereGeometry(0.062, 12, 10), this.matSantaTrim);
    pomPomGroup.add(pomCore);
    for (const [px, py, pz] of [
      [0.026, 0.018, 0.015],
      [-0.025, 0.012, -0.018],
      [0.008, -0.025, 0.022],
      [-0.016, -0.016, -0.022]
    ]) {
      const pFluff = this._mesh(new THREE.SphereGeometry(0.038, 8, 6), this.matSantaTrim);
      pFluff.position.set(px, py, pz);
      pomPomGroup.add(pFluff);
    }
    this.hoodTail.add(pomPomGroup);

    // Build Arms (character faces +Z -> left is +X, right is -X)
    const leftArm = this._buildArm(1);
    this.leftShoulder = leftArm.shoulder;
    this.leftElbow = leftArm.elbow;
    this.leftHand = leftArm.hand;
    this.chestGroup.add(this.leftShoulder);

    const rightArm = this._buildArm(-1);
    this.rightShoulder = rightArm.shoulder;
    this.rightElbow = rightArm.elbow;
    this.rightHand = rightArm.hand;
    this.chestGroup.add(this.rightShoulder);

    // Mount Mode 1 Noel Sword Cane (held from its curved 'U' handguard!)
    this.sword = new CandyCaneSword(this.scene);
    this.sword.group.position.set(-0.01, -0.04, 0.02);
    this.rightHand.add(this.sword.group);

    // Build Legs
    const leftLeg = this._buildLeg(1);
    this.leftHip = leftLeg.hip;
    this.leftKnee = leftLeg.knee;
    this.leftAnkle = leftLeg.ankle;
    this.pelvis.add(this.leftHip);

    const rightLeg = this._buildLeg(-1);
    this.rightHip = rightLeg.hip;
    this.rightKnee = rightLeg.knee;
    this.rightAnkle = rightLeg.ankle;
    this.pelvis.add(this.rightHip);
  }

  _buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.242, 0.23, 0);

    // Full classic crimson coat shoulder & sleeve
    const deltoid = this._mesh(new THREE.SphereGeometry(0.078, 12, 10), this.matSantaCrimson);
    shoulder.add(deltoid);

    const upperArm = this._mesh(
      new THREE.CapsuleGeometry(0.058, 0.19, 5, 10),
      this.matSantaCrimson
    );
    upperArm.position.set(0, -0.14, 0);
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);

    const elbowFold = this._mesh(new THREE.SphereGeometry(0.052, 8, 8), this.matSantaRedDeep);
    elbow.add(elbowFold);

    const forearm = this._mesh(
      new THREE.CapsuleGeometry(0.050, 0.18, 5, 10),
      this.matSantaCrimson
    );
    forearm.position.set(0, -0.13, 0);
    elbow.add(forearm);

    // Plush flared snow-white fur wrist cuff
    const cuffCore = this._mesh(
      new THREE.CylinderGeometry(0.060, 0.068, 0.068, 12),
      this.matSantaTrim
    );
    cuffCore.position.set(0, -0.215, 0);
    elbow.add(cuffCore);

    const cuffRing = this._mesh(
      new THREE.TorusGeometry(0.056, 0.020, 8, 14),
      this.matSantaTrim
    );
    cuffRing.rotation.x = Math.PI / 2;
    cuffRing.position.set(0, -0.235, 0);
    elbow.add(cuffRing);

    const hand = new THREE.Group();
    hand.position.set(0, -0.26, 0);
    elbow.add(hand);

    // Sturdy black leather Santa gloves
    const glove = this._mesh(new THREE.BoxGeometry(0.058, 0.088, 0.072), this.matDark);
    glove.position.set(0, -0.03, 0.01);
    hand.add(glove);

    return { shoulder, elbow, hand };
  }

  _buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.108, -0.04, 0);
    hip.rotation.order = 'YXZ';

    // Classic crimson Santa trousers (no grey tactical suit or holsters!)
    const thigh = this._mesh(new THREE.CapsuleGeometry(0.078, 0.27, 6, 10), this.matSantaCrimson);
    thigh.position.set(0, -0.20, 0);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0);
    hip.add(knee);

    const kneeCloth = this._mesh(new THREE.SphereGeometry(0.066, 10, 8), this.matSantaRedDeep);
    knee.add(kneeCloth);

    // Upper red trouser leg tucked into tall black Santa winter boots
    const upperShin = this._mesh(
      new THREE.CapsuleGeometry(0.060, 0.12, 5, 10),
      this.matSantaCrimson
    );
    upperShin.position.set(0, -0.08, 0);
    knee.add(upperShin);

    // Prominent snow-white fur boot-top cuff (super clear Santa silhouette from behind!)
    const bootFurCuff = this._mesh(
      new THREE.TorusGeometry(0.064, 0.025, 8, 16),
      this.matSantaTrim
    );
    bootFurCuff.rotation.x = Math.PI / 2;
    bootFurCuff.position.set(0, -0.155, 0);
    knee.add(bootFurCuff);

    const bootFurCollar = this._mesh(
      new THREE.CylinderGeometry(0.072, 0.068, 0.056, 12),
      this.matSantaTrim
    );
    bootFurCollar.position.set(0, -0.16, 0);
    knee.add(bootFurCollar);

    // Tall glossy-matte black leather winter boot shaft
    const bootUpperShaft = this._mesh(
      new THREE.CylinderGeometry(0.062, 0.056, 0.23, 10),
      this.matDark
    );
    bootUpperShaft.position.set(0, -0.285, 0);
    knee.add(bootUpperShaft);

    // Subtle gleaming gold side buckle on outer side of each winter boot
    const bootBuckle = this._mesh(new THREE.BoxGeometry(0.016, 0.036, 0.044), this.matGold);
    bootBuckle.position.set(side * 0.062, -0.215, 0.005);
    knee.add(bootBuckle);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.40, 0);
    knee.add(ankle);

    const bootLower = this._mesh(new THREE.CylinderGeometry(0.058, 0.060, 0.09, 10), this.matDark);
    bootLower.position.set(0, -0.01, 0);
    ankle.add(bootLower);

    const bootFoot = this._mesh(new THREE.BoxGeometry(0.102, 0.068, 0.23), this.matDark);
    bootFoot.position.set(0, -0.042, 0.058);
    ankle.add(bootFoot);

    const bootToe = this._mesh(new THREE.SphereGeometry(0.051, 8, 6), this.matDark);
    bootToe.scale.set(0.98, 0.66, 1.05);
    bootToe.position.set(0, -0.042, 0.168);
    ankle.add(bootToe);

    return { hip, knee, ankle };
  }

  _evaluateSlashPose(comboStep, p) {
    // Mode 1: 3 Light attacks (0.50s each) + 1 Heavy Finisher (0.75s)
    const isFinisher = comboStep === 4;
    const windEnd = isFinisher ? 0.26 : 0.20;
    const strikeEnd = isFinisher ? 0.68 : 0.64;

    let weight = 0;
    let swing = 0;

    if (p < windEnd) {
      weight = THREE.MathUtils.smoothstep(p, 0.0, windEnd);
      swing = 0.0;
    } else if (p < strikeEnd) {
      weight = 1.0;
      swing = easeOutQuart((p - windEnd) / (strikeEnd - windEnd));
    } else {
      weight = 1.0 - THREE.MathUtils.smoothstep(p, strikeEnd + 0.05, 1.0);
      swing = 1.0;
    }

    let start;
    let end;

    if (comboStep === 1) {
      // Light 1 (30 dmg, 0.50s): Right-to-left diagonal forward cleave
      start = {
        spineX: -0.05,
        spineY: -0.44,
        rShX: -2.05,
        rShY: -0.58,
        rShZ: -0.56,
        rElbX: -0.34,
        lShX: -0.52,
        lShY: -0.32,
        lShZ: 0.24,
        lElbX: -0.78,
        swX: 2.24,
        swY: -0.25,
        swZ: -0.18
      };
      end = {
        spineX: 0.22,
        spineY: 0.56,
        rShX: -0.74,
        rShY: 0.78,
        rShZ: 0.24,
        rElbX: -0.18,
        lShX: 0.22,
        lShY: 0.28,
        lShZ: 0.34,
        lElbX: -0.45,
        swX: 2.46,
        swY: 0.28,
        swZ: 0.24
      };
    } else if (comboStep === 2) {
      // Light 2 (30 dmg, 0.50s): Left-to-right rising diagonal slash
      start = {
        spineX: 0.18,
        spineY: 0.52,
        rShX: -0.72,
        rShY: 0.82,
        rShZ: 0.28,
        rElbX: -0.28,
        lShX: 0.18,
        lShY: 0.25,
        lShZ: 0.30,
        lElbX: -0.55,
        swX: 2.45,
        swY: 0.32,
        swZ: 0.26
      };
      end = {
        spineX: -0.06,
        spineY: -0.56,
        rShX: -1.96,
        rShY: -0.68,
        rShZ: -0.64,
        rElbX: -0.18,
        lShX: -0.48,
        lShY: -0.38,
        lShZ: 0.36,
        lElbX: -0.68,
        swX: 2.18,
        swY: -0.32,
        swZ: -0.28
      };
    } else if (comboStep === 3) {
      // Light 3 (30 dmg, 0.50s): Fast horizontal wide sweep across front
      start = {
        spineX: 0.08,
        spineY: -0.58,
        rShX: -1.42,
        rShY: -0.76,
        rShZ: -0.78,
        rElbX: -0.22,
        lShX: -0.38,
        lShY: -0.28,
        lShZ: 0.35,
        lElbX: -0.62,
        swX: 2.38,
        swY: -0.36,
        swZ: -0.32
      };
      end = {
        spineX: 0.14,
        spineY: 0.68,
        rShX: -1.26,
        rShY: 0.96,
        rShZ: 0.42,
        rElbX: -0.14,
        lShX: 0.34,
        lShY: 0.36,
        lShZ: 0.38,
        lElbX: -0.42,
        swX: 2.48,
        swY: 0.38,
        swZ: 0.36
      };
    } else {
      // Hit 4 Finisher (45 dmg, 0.75s): Heavy dramatic overhead-to-forward slamming cleave
      start = {
        spineX: -0.28,
        spineY: -0.30,
        rShX: -2.72,
        rShY: -0.14,
        rShZ: -0.22,
        rElbX: -0.44,
        lShX: -1.35,
        lShY: -0.38,
        lShZ: 0.18,
        lElbX: -0.88,
        swX: 2.32,
        swY: 0.0,
        swZ: 0.06
      };
      end = {
        spineX: 0.42,
        spineY: 0.48,
        rShX: -0.48,
        rShY: 0.46,
        rShZ: 0.16,
        rElbX: -0.12,
        lShX: 0.44,
        lShY: 0.34,
        lShZ: 0.42,
        lElbX: -0.52,
        swX: 2.52,
        swY: 0.22,
        swZ: 0.22
      };
    }

    const mix = (k) => THREE.MathUtils.lerp(start[k], end[k], swing);
    return {
      weight,
      isFinisher,
      isEmittingTrail: p >= windEnd - 0.02 && p <= strikeEnd + 0.04,
      spineX: mix('spineX'),
      spineY: mix('spineY'),
      rShX: mix('rShX'),
      rShY: mix('rShY'),
      rShZ: mix('rShZ'),
      rElbX: mix('rElbX'),
      lShX: mix('lShX'),
      lShY: mix('lShY'),
      lShZ: mix('lShZ'),
      lElbX: mix('lElbX'),
      swX: mix('swX'),
      swY: mix('swY'),
      swZ: mix('swZ')
    };
  }

  syncRootTransform(position, lowerYaw = null) {
    this.root.position.copy(position);
    if (lowerYaw !== null && Number.isFinite(lowerYaw)) {
      this.root.rotation.y = lowerYaw;
    }
    this.root.updateMatrixWorld(true);
  }

  snapParryPose() {
    this.guardBlend = Math.max(this.guardBlend, 0.58);
    this.parryBlend = Math.max(this.parryBlend, 0.68);
  }

  update(state, hookState, dt, camera, rawDt = dt) {
    const {
      position,
      groundHeight,
      groundNormal,
      yaw,
      lowerYaw: stateLowerYaw,
      waistYaw: stateWaistYaw,
      turnInPlaceActive,
      turnInPlaceDir,
      turnInPlaceRate,
      horizontalSpeed,
      isGrounded,
      isCrouching,
      isSprinting,
      isDashing,
      isGrabbedByBoss = false,
      isBossThrown = false,
      isGuarding,
      isParrying,
      isStaffChanneling,
      isShieldActive,
      weaponMode,
      rifleRecoil,
      isAttacking,
      attackComboStep,
      attackProgress,
      aimPitch,
      turnRate,
      localMoveX,
      localMoveZ,
      respawnAnimRatio = 0,
      bonfireRestRatio = 0
    } = state;

    const lowerYaw = stateLowerYaw ?? yaw;
    const waistYaw = stateWaistYaw ?? 0;

    const hookCharge = hookState?.chargeRatio ?? 0;
    const hookThrowTimer = hookState?.throwAnimTimer ?? 0;
    const hookBiteTimer = hookState?.biteAnimTimer ?? 0;

    const isHookActive = Boolean(hookState?.isActive);
    const isHookPosing = isHookActive || hookThrowTimer > 0;
    const isHookMode = isHookPosing;
    const isRifleMode = weaponMode === 2 && !isHookPosing;
    const isStaffMode = weaponMode === 3 && !isHookPosing;
    const recoil = rifleRecoil ?? 0;

    // Position & lower-body facing (upper body twists onto aimYaw via spine + chestGroup)
    this.root.position.copy(position);
    this.root.rotation.y = lowerYaw;

    // Ground-hugging contact shadow aligned to slope normal (hidden over abyss cliff!)
    if (groundHeight < -10) {
      this.contactShadow.visible = false;
    } else {
      this.contactShadow.visible = true;
      const heightAboveGround = Math.max(0, position.y - groundHeight);
      this.contactShadow.position.set(position.x, groundHeight + 0.025, position.z);
      this._shadowQuat.setFromUnitVectors(this._upVec, groundNormal);
      this.contactShadow.quaternion.copy(this._shadowQuat);
      const shadowScale = THREE.MathUtils.clamp(1.0 + heightAboveGround * 0.22, 1.0, 1.85);
      this.contactShadow.scale.set(shadowScale, 1, shadowScale);
      this.contactShadow.material.opacity = THREE.MathUtils.clamp(
        0.88 - heightAboveGround * 0.32,
        0.12,
        0.88
      );
    }

    if (isGrounded && !this.wasGrounded) {
      this.landCompression = 0.14;
      if (this.onFootstep) {
        this.onFootstep(1.15, isCrouching, true);
      }
    }
    this.wasGrounded = isGrounded;
    this.landCompression = damp(this.landCompression, 0, 12, dt);

    // Souls Site-of-Grace kneeling -> rising blend during milky respawn & Bonfire rest!
    const graceKneel = Math.max(
      THREE.MathUtils.smoothstep(respawnAnimRatio, 0.08, 0.85),
      Math.sin(bonfireRestRatio * Math.PI) * 0.92
    );

    // Smooth stance blends (guard & parry run on rawDt so parry snaps visually even during hit-stop!)
    this.crouchBlend = damp(this.crouchBlend, Math.max(isCrouching ? 1 : 0, graceKneel), 10, dt);
    const wantsGuard = isGuarding && !isAttacking && !isHookMode && !isRifleMode && !isStaffMode;
    const wantsParry = isParrying && !isRifleMode && !isHookActive && !isStaffMode;
    this.guardBlend = damp(
      this.guardBlend,
      wantsGuard ? 1 : 0,
      wantsGuard ? 85 : 36,
      rawDt
    );
    this.parryBlend = damp(
      this.parryBlend,
      wantsParry ? 1 : 0,
      wantsParry ? 95 : 40,
      rawDt
    );
    this.hookBlend = damp(this.hookBlend, isHookMode ? 1 : 0, 15, dt);
    this.rifleBlend = damp(this.rifleBlend, isRifleMode ? 1 : 0, 14, dt);
    this.staffBlend = damp(this.staffBlend, isStaffMode ? 1 : 0, 14, dt);
    this.staffCastBlend = damp(this.staffCastBlend, isStaffMode && isStaffChanneling ? 1 : 0, 16, dt);
    this.staffShieldBlend = damp(this.staffShieldBlend, isStaffMode && isShieldActive ? 1 : 0, 16, dt);
    this.sprintBlend = damp(this.sprintBlend, isSprinting ? 1 : 0, 9, dt);
    this.dashBlend = damp(this.dashBlend, isDashing ? 1 : 0, 20, dt);
    this.airBlend = damp(this.airBlend, isGrounded ? 0 : 1, 10, dt);
    this.grabbedBlend = damp(this.grabbedBlend, isGrabbedByBoss ? 1 : 0, 22, dt);
    this.thrownBlend = damp(this.thrownBlend, isBossThrown ? 1 : 0, 18, dt);
    this.breathTime += dt;

    // Stride phase
    const strideFreq = isCrouching ? 3.5 : isSprinting ? 2.15 : 2.35;
    if (isGrounded && horizontalSpeed > 0.18) {
      this.walkPhase += horizontalSpeed * strideFreq * dt;

      const currentHalf = Math.floor((this.walkPhase + Math.PI * 0.5) / Math.PI);
      if (currentHalf !== this.lastStepHalf) {
        this.lastStepHalf = currentHalf;
        if (this.onFootstep) {
          const intensity = isCrouching ? 0.42 : isSprinting ? 1.0 : 0.72;
          this.onFootstep(intensity, isCrouching, false);
        }
      }
    } else if (!isGrounded) {
      this.walkPhase += dt * 1.4;
    }

    const activeMove = isGrounded ? THREE.MathUtils.clamp(horizontalSpeed / 1.4, 0, 1) : 0;
    const moveBlend = THREE.MathUtils.smoothstep(activeMove, 0.0, 0.45);
    const cycle = this.walkPhase;
    const sinC = Math.sin(cycle);
    const cosC = Math.cos(cycle);
    const doubleBob = Math.abs(sinC);

    // Turn-in-place step phase & subtle footstep trigger
    const turningIdle = Boolean(turnInPlaceActive) && isGrounded && activeMove < 0.2;
    if (turningIdle && !this.wasTurnInPlace) {
      // Lead with the foot on the turn side (left for +1/CCW, right for -1/CW)
      this.turnStepPhase = (turnInPlaceDir ?? 1) >= 0 ? 0.18 : Math.PI + 0.18;
      this.lastTurnStepHalf = Math.floor(this.turnStepPhase / Math.PI);
    }
    this.wasTurnInPlace = turningIdle;
    this.turnStepBlend = damp(this.turnStepBlend, turningIdle ? 1 : 0, turningIdle ? 16 : 12, dt);

    if (turningIdle) {
      const stepRate = Math.max(Math.abs(turnInPlaceRate ?? 0) * 3.1, 5.2);
      this.turnStepPhase += stepRate * dt;
      const currentTurnHalf = Math.floor(this.turnStepPhase / Math.PI);
      if (currentTurnHalf !== this.lastTurnStepHalf) {
        this.lastTurnStepHalf = currentTurnHalf;
        if (this.onFootstep) {
          this.onFootstep(isCrouching ? 0.24 : 0.38, isCrouching, false);
        }
      }
    }

    // Analytical athletic stance (bent knees ~29–33°, left leg forward, right leg braced back)
    const stanceDropH = THREE.MathUtils.lerp(0.762, 0.505, this.crouchBlend);
    const stanceLeftZ = THREE.MathUtils.lerp(0.165, 0.185, this.crouchBlend);
    const stanceRightZ = THREE.MathUtils.lerp(-0.125, -0.14, this.crouchBlend);
    const idleLeftIK = solveSagittalLegIK(stanceDropH, stanceLeftZ);
    const idleRightIK = solveSagittalLegIK(stanceDropH, stanceRightZ);
    const idlePelvisY = LEG_HIP_DROP + stanceDropH + LEG_BOOT_SOLE;

    // Walk / run baseline keeps a subtle athletic knee bend instead of stiff straight legs
    const walkBaseHipFlex = THREE.MathUtils.lerp(-0.26, -0.94, this.crouchBlend);
    const walkBaseKneeBend = THREE.MathUtils.lerp(0.52, 1.72, this.crouchBlend);
    const walkPelvisY =
      LEG_HIP_DROP +
      LEG_THIGH_LEN * Math.cos(walkBaseHipFlex) +
      LEG_SHIN_LEN * Math.cos(walkBaseHipFlex + walkBaseKneeBend) +
      LEG_BOOT_SOLE;

    const fkPelvisY = THREE.MathUtils.lerp(idlePelvisY, walkPelvisY, moveBlend);

    const walkBob =
      (doubleBob - 0.5) *
      THREE.MathUtils.lerp(0.055, 0.105, this.sprintBlend) *
      activeMove *
      (1.0 - this.guardBlend * 0.45);
    const idleBreath = Math.sin(this.breathTime * 2.1) * 0.008 * (1 - activeMove);
    const turnBob = -Math.abs(Math.sin(this.turnStepPhase)) * 0.018 * this.turnStepBlend;
    this.pelvis.position.y = fkPelvisY + walkBob + idleBreath + turnBob - this.landCompression;
    this.pelvis.position.x = Math.cos(this.turnStepPhase) * 0.022 * this.turnStepBlend;

    const targetBank =
      THREE.MathUtils.clamp(-turnRate * 0.045, -0.14, 0.14) * activeMove * (1 - this.guardBlend);
    this.bankAngle = damp(this.bankAngle, targetBank, 9, dt);
    const struggleWiggle = Math.sin(this.breathTime * 17.5) * 0.14 * this.grabbedBlend;
    this.pelvis.rotation.x = -0.16 * this.grabbedBlend - 0.62 * this.thrownBlend;
    this.pelvis.rotation.z = this.bankAngle + struggleWiggle;
    const pelvisYawWalk = sinC * 0.06 * activeMove * (1 - this.guardBlend * 0.7);
    const pelvisYawTurn = Math.sin(this.turnStepPhase) * 0.055 * this.turnStepBlend;
    const pelvisYawTotal = pelvisYawWalk + pelvisYawTurn;
    this.pelvis.rotation.y = pelvisYawTotal;

    // Evaluate active 4-hit Mode 1 slash pose
    const slash = isAttacking ? this._evaluateSlashPose(attackComboStep, attackProgress) : null;
    const slashW = slash ? slash.weight : 0;

    // Bite chomp lean when eating a hooked reindeer piece
    const biteLean = Math.sin(Math.min(1, hookBiteTimer * 4.5) * Math.PI) * 0.24;

    // Upper body posture + always-on aim yaw & pitch tracking
    const aimFocus = Math.max(this.guardBlend, this.rifleBlend, this.hookBlend, this.staffCastBlend);
    const crouchLean = 0.34 * this.crouchBlend;
    const stanceForwardLean = 0.055 * (1 - this.crouchBlend) * (1 - activeMove);
    const sprintLean = 0.24 * this.sprintBlend * activeMove * (1 - this.rifleBlend * 0.5);
    const dashLean = 0.36 * this.dashBlend;
    const walkLean = 0.06 * activeMove * (1 - this.sprintBlend);
    const aimSpinePitch = -aimPitch * THREE.MathUtils.lerp(0.24, 0.38, aimFocus);
    const hookSpineY = (isHookActive ? -0.18 - hookCharge * 0.38 : 0) + (hookThrowTimer > 0 ? 0.42 : 0);

    const baseSpineX =
      crouchLean +
      stanceForwardLean +
      sprintLean +
      dashLean +
      walkLean +
      aimSpinePitch +
      0.08 * this.guardBlend -
      0.12 * this.staffShieldBlend +
      0.08 * this.staffCastBlend -
      recoil * 0.16 * this.rifleBlend +
      biteLean +
      Math.sin(this.breathTime * 2.1) * 0.012;

    // Orthodox bladed upper-body poise pairing with left-leg-forward stance
    const freeBladedYaw = -0.14 * (1 - aimFocus) * (1 - this.sprintBlend * 0.75);
    const poseSpineBaseY =
      freeBladedYaw +
      -sinC * 0.07 * activeMove * (1 - aimFocus * 0.85) +
      this.guardBlend * -0.22 +
      this.rifleBlend * -0.26 +
      this.staffCastBlend * -0.18 +
      hookSpineY * this.hookBlend;

    const totalSpineX = slash
      ? THREE.MathUtils.lerp(baseSpineX, crouchLean * 0.65 + slash.spineX, slashW)
      : baseSpineX;
    const poseSpineY = slash
      ? THREE.MathUtils.lerp(poseSpineBaseY, slash.spineY, slashW)
      : poseSpineBaseY;

    // Waist twist keeps upper body locked to aimYaw; overflow past ±68° rolls smoothly into head yaw
    const maxTorsoTwist = 1.187; // ~68 deg
    const maxHeadExtraYaw = 0.84; // ~48 deg
    const clampedWaistYaw = THREE.MathUtils.clamp(waistYaw, -maxTorsoTwist, maxTorsoTwist);
    const headOverflowYaw = THREE.MathUtils.clamp(
      waistYaw - clampedWaistYaw,
      -maxHeadExtraYaw,
      maxHeadExtraYaw
    );
    const torsoAimYaw = clampedWaistYaw - pelvisYawTotal;

    this.spine.rotation.x = totalSpineX * 0.45;
    this.spine.rotation.y = torsoAimYaw * 0.42 + poseSpineY * 0.35;

    this.chestGroup.rotation.x = totalSpineX * 0.55;
    this.chestGroup.rotation.y = torsoAimYaw * 0.58 + poseSpineY * 0.65;

    // Head stabilization + always-on vertical & horizontal aim lock
    const headPitchFactor = THREE.MathUtils.lerp(0.52, 0.44, aimFocus);
    this.headGroup.rotation.x = THREE.MathUtils.clamp(
      -crouchLean * 0.65 -
        stanceForwardLean * 0.7 -
        sprintLean * 0.55 -
        aimPitch * headPitchFactor +
        biteLean * 0.8,
      -0.88,
      0.82
    );
    const headCounterPoseY = -(
      freeBladedYaw +
      this.guardBlend * -0.22 +
      this.rifleBlend * -0.26 +
      this.staffCastBlend * -0.18 +
      hookSpineY * 0.55 * this.hookBlend
    );
    this.headGroup.rotation.y = THREE.MathUtils.lerp(
      headCounterPoseY + headOverflowYaw,
      -poseSpineY * 0.55 + headOverflowYaw,
      slashW
    );

    // Spring-damper physics for Santa's floppy pom-pom hat tail (bounces with steps, turns, jumps & dashes!)
    const hatDt = THREE.MathUtils.clamp(dt, 0.001, 0.033);
    if (!this._hatInitialized) {
      this._prevRootPos.copy(position);
      this._hatInitialized = true;
    }
    const vertVel = (position.y - this._prevRootPos.y) / hatDt;
    this._prevRootPos.copy(position);

    const hatTargetX =
      activeMove * (0.28 + this.sprintBlend * 0.34) +
      this.dashBlend * 0.52 +
      THREE.MathUtils.clamp(-vertVel * 0.05, -0.32, 0.42) +
      Math.sin(this.breathTime * 3.8 + cycle) * (0.04 + activeMove * 0.14);
    const hatTargetZ =
      -this.bankAngle * 1.6 -
      THREE.MathUtils.clamp(turnRate * 0.055, -0.35, 0.35) -
      poseSpineY * 0.22 +
      Math.cos(this.breathTime * 2.9) * (0.03 + activeMove * 0.08);

    const kSpring = 46.0;
    const kDamp = 8.4;
    this.hatVelX += ((hatTargetX - this.hatSpringX) * kSpring - this.hatVelX * kDamp) * hatDt;
    this.hatVelZ += ((hatTargetZ - this.hatSpringZ) * kSpring - this.hatVelZ * kDamp) * hatDt;
    this.hatSpringX = THREE.MathUtils.clamp(this.hatSpringX + this.hatVelX * hatDt, -0.45, 0.92);
    this.hatSpringZ = THREE.MathUtils.clamp(this.hatSpringZ + this.hatVelZ * hatDt, -0.62, 0.62);

    this.hoodTail.rotation.x = this.hatSpringX;
    this.hoodTail.rotation.z = this.hatSpringZ;

    // Legs kinematics: Athletic split stance + turn-in-place pivot steps + tactical strafe/walk/sprint
    const turnSin = Math.sin(this.turnStepPhase);
    const lTurnLift = Math.max(0, turnSin) * this.turnStepBlend;
    const rTurnLift = Math.max(0, -turnSin) * this.turnStepBlend;
    const lTurnShift =
      Math.cos(this.turnStepPhase) * 0.08 * this.turnStepBlend * (turnInPlaceDir || 1);
    const rTurnShift = -lTurnShift;

    const lHipIdle = idleLeftIK.hipX - lTurnLift * 0.28 - lTurnShift;
    const lKneeIdle = idleLeftIK.kneeX + lTurnLift * 0.54;
    const rHipIdle = idleRightIK.hipX - rTurnLift * 0.28 - rTurnShift;
    const rKneeIdle = idleRightIK.kneeX + rTurnLift * 0.54;

    const strideDir = localMoveZ < -0.25 ? -1 : 1;
    const lateralStrafeExcess = THREE.MathUtils.clamp(
      Math.abs(localMoveX) - Math.abs(localMoveZ),
      0,
      1
    );
    const fwdStrideScale = THREE.MathUtils.lerp(1.0, 0.54, lateralStrafeExcess);
    const strafeBias =
      THREE.MathUtils.clamp(localMoveX, -1, 1) * (1 - this.sprintBlend * 0.65) * 0.30;
    const strideAmp =
      THREE.MathUtils.lerp(0.50, 0.86, this.sprintBlend) *
      THREE.MathUtils.lerp(1.0, 0.76, this.crouchBlend) *
      fwdStrideScale *
      activeMove;

    const lSwing = sinC * strideAmp * strideDir;
    const lLift = Math.max(0, cosC * strideDir) * activeMove;
    const lHipWalk = walkBaseHipFlex - lSwing - lLift * 0.16;
    const lKneeWalk =
      walkBaseKneeBend +
      Math.max(
        0.04,
        lLift * THREE.MathUtils.lerp(0.64, 1.08, this.sprintBlend) + Math.max(0, -lSwing) * 0.34
      );

    const rSwing = -sinC * strideAmp * strideDir;
    const rLift = Math.max(0, -cosC * strideDir) * activeMove;
    const rHipWalk = walkBaseHipFlex - rSwing - rLift * 0.16;
    const rKneeWalk =
      walkBaseKneeBend +
      Math.max(
        0.04,
        rLift * THREE.MathUtils.lerp(0.64, 1.08, this.sprintBlend) + Math.max(0, -rSwing) * 0.34
      );

    const lHipGround = THREE.MathUtils.lerp(lHipIdle, lHipWalk, moveBlend);
    const lKneeGround = THREE.MathUtils.lerp(lKneeIdle, lKneeWalk, moveBlend);
    const rHipGround = THREE.MathUtils.lerp(rHipIdle, rHipWalk, moveBlend);
    const rKneeGround = THREE.MathUtils.lerp(rKneeIdle, rKneeWalk, moveBlend);

    const lHipAir = -0.45;
    const lKneeAir = 0.82;
    const rHipAir = -0.18;
    const rKneeAir = 0.52;

    const stanceAttitude = (1 - moveBlend * 0.75) * (1 - this.airBlend);
    const hipSplayZ = THREE.MathUtils.lerp(0.072, 0.095, this.crouchBlend) * stanceAttitude;

    this.leftHip.rotation.x =
      THREE.MathUtils.lerp(lHipGround, lHipAir, this.airBlend) - this.landCompression * 2.2;
    this.leftKnee.rotation.x =
      THREE.MathUtils.lerp(lKneeGround, lKneeAir, this.airBlend) + this.landCompression * 3.8;
    this.leftHip.rotation.y = 0.06 * stanceAttitude;
    this.leftHip.rotation.z = hipSplayZ + strafeBias * sinC * 0.65;
    const lAnkleFlat = THREE.MathUtils.lerp(0.96 - lTurnLift * 0.45, 0.55, moveBlend);
    this.leftAnkle.rotation.x = -(this.leftHip.rotation.x + this.leftKnee.rotation.x) * lAnkleFlat;
    this.leftAnkle.rotation.z = -this.leftHip.rotation.z * (1 - this.airBlend);

    this.rightHip.rotation.x =
      THREE.MathUtils.lerp(rHipGround, rHipAir, this.airBlend) - this.landCompression * 2.2;
    this.rightKnee.rotation.x =
      THREE.MathUtils.lerp(rKneeGround, rKneeAir, this.airBlend) + this.landCompression * 3.8;
    this.rightHip.rotation.y = -0.22 * stanceAttitude;
    this.rightHip.rotation.z = -hipSplayZ - strafeBias * sinC * 0.65;
    const rAnkleFlat = THREE.MathUtils.lerp(0.96 - rTurnLift * 0.45, 0.55, moveBlend);
    this.rightAnkle.rotation.x = -(this.rightHip.rotation.x + this.rightKnee.rotation.x) * rAnkleFlat;
    this.rightAnkle.rotation.z = -this.rightHip.rotation.z * (1 - this.airBlend);

    // Layer dangling/struggling kicks (Grabbed) & splayed flying ragdoll pose (Thrown) onto legs
    const ragdollLegW = Math.max(this.grabbedBlend, this.thrownBlend);
    if (ragdollLegW > 0.005) {
      const kick = Math.sin(this.breathTime * 19.0);
      const gLHip = -0.35 + kick * 0.48;
      const gLKnee = 0.72 + Math.max(0, -kick) * 0.65;
      const gRHip = -0.35 - kick * 0.48;
      const gRKnee = 0.72 + Math.max(0, kick) * 0.65;

      const tLHip = -0.58;
      const tLKnee = 0.95;
      const tRHip = -0.26;
      const tRKnee = 0.62;

      const useGrab = this.grabbedBlend >= this.thrownBlend;
      this.leftHip.rotation.x = THREE.MathUtils.lerp(this.leftHip.rotation.x, useGrab ? gLHip : tLHip, ragdollLegW);
      this.leftKnee.rotation.x = THREE.MathUtils.lerp(this.leftKnee.rotation.x, useGrab ? gLKnee : tLKnee, ragdollLegW);
      this.leftHip.rotation.z = THREE.MathUtils.lerp(this.leftHip.rotation.z, 0.22, ragdollLegW);
      this.rightHip.rotation.x = THREE.MathUtils.lerp(this.rightHip.rotation.x, useGrab ? gRHip : tRHip, ragdollLegW);
      this.rightKnee.rotation.x = THREE.MathUtils.lerp(this.rightKnee.rotation.x, useGrab ? gRKnee : tRKnee, ragdollLegW);
      this.rightHip.rotation.z = THREE.MathUtils.lerp(this.rightHip.rotation.z, -0.22, ragdollLegW);
    }

    // =========================================================================
    // ARMS, U-HANDGUARD SWORD CANE & TELEKINESIS LEFT-HAND CASTING
    // =========================================================================
    const armSwing = sinC * THREE.MathUtils.lerp(0.36, 0.72, this.sprintBlend) * activeMove;

    // 1. One-handed sword carry (held from the U-handguard, blade trailing sleekly down/back)
    const rShCarryX =
      0.16 -
      aimPitch * 0.12 +
      this.sprintBlend * 0.24 * activeMove +
      armSwing * 0.32 -
      this.crouchBlend * 0.28 -
      this.airBlend * 0.18;
    const rShCarryY = -0.16 - this.sprintBlend * 0.14 * activeMove;
    const rShCarryZ = -0.26 - this.crouchBlend * 0.10 - this.sprintBlend * 0.08 * activeMove;
    const rElbCarryX = -0.34 - this.crouchBlend * 0.24 - this.sprintBlend * 0.16 * activeMove;

    const swCarryX =
      THREE.MathUtils.lerp(4.22, 4.56, this.crouchBlend) - this.sprintBlend * 0.14 * activeMove;
    const swCarryY = 0.28;
    const swCarryZ = 0.34 + this.sprintBlend * 0.12 * activeMove;

    // 2. RMB Parry / Guard stance (blade held cleanly UP & FORWARD, parry snaps crisply across center)
    const parrySnap = this.parryBlend;
    const rShGuardX = -1.04 - aimPitch * 0.35 - parrySnap * 0.22;
    const rShGuardY = 0.08 + parrySnap * 0.42;
    const rShGuardZ = -0.24 + parrySnap * 0.34;
    const rElbGuardX = -0.68 - parrySnap * 0.28;

    const swGuardX = 2.18 - parrySnap * 0.18;
    const swGuardY = 0.15 + parrySnap * 0.22;
    const swGuardZ = -0.28 - parrySnap * 0.42;

    let rShX = THREE.MathUtils.lerp(rShCarryX, rShGuardX, this.guardBlend);
    let rShY = THREE.MathUtils.lerp(rShCarryY, rShGuardY, this.guardBlend);
    let rShZ = THREE.MathUtils.lerp(rShCarryZ, rShGuardZ, this.guardBlend);
    let rElbX = THREE.MathUtils.lerp(rElbCarryX, rElbGuardX, this.guardBlend);

    let swX = THREE.MathUtils.lerp(swCarryX, swGuardX, this.guardBlend);
    let swY = THREE.MathUtils.lerp(swCarryY, swGuardY, this.guardBlend);
    let swZ = THREE.MathUtils.lerp(swCarryZ, swGuardZ, this.guardBlend);

    // Left arm: Free swing -> Guard balance -> Telekinesis extended palm!
    const lShCarryX = -0.20 - armSwing * 0.78 - this.crouchBlend * 0.18 - this.airBlend * 0.35;
    const lShCarryY = 0.06 * (1 - activeMove);
    const lShCarryZ = 0.16 + this.crouchBlend * 0.08;
    const lElbCarryX = -0.44 - Math.max(0, armSwing) * 0.48 - this.sprintBlend * 0.52 * activeMove;

    const lShGuardX = -0.96 - aimPitch * 0.32;
    const lShGuardY = -0.38;
    const lShGuardZ = 0.28;
    const lElbGuardX = -1.04;

    let lShX = THREE.MathUtils.lerp(lShCarryX, lShGuardX, this.guardBlend);
    let lShY = THREE.MathUtils.lerp(lShCarryY, lShGuardY, this.guardBlend);
    let lShZ = THREE.MathUtils.lerp(lShCarryZ, lShGuardZ, this.guardBlend);
    let lElbX = THREE.MathUtils.lerp(lElbCarryX, lElbGuardX, this.guardBlend);

    // 2B. Mode 2 / Active Candy Cane Hook Pose:
    // Santa holds the cane from its POINTY END so the curved 'U' hook extends straight forward (+Z)!
    const hookThrowKick = hookThrowTimer > 0 ? Math.min(1, hookThrowTimer * 4.2) : 0;
    const hookPitch = aimPitch * 0.68;
    const rShHookX = -1.26 - hookPitch - hookCharge * 0.40 + hookThrowKick * 0.46;
    const rShHookY = 0.06 - hookCharge * 0.34 + hookThrowKick * 0.52;
    const rShHookZ = -0.08 - hookCharge * 0.16;
    const rElbHookX = -0.31 - hookCharge * 0.42;

    // Total X (-1.57 + 6.28 = +4.71 = -PI/2): cane's -Y ('U' hook end!) aims dead-straight forward (+Z)!
    const swHookX = 6.28 - hookCharge * 0.20 + hookThrowKick * 0.26;
    const swHookY = 0.0;
    const swHookZ = 0.04;

    const lShHookX = -0.78 - hookPitch * 0.45 + hookCharge * 0.25;
    const lShHookY = -0.28;
    const lShHookZ = 0.24;
    const lElbHookX = -0.72 - hookCharge * 0.35;

    rShX = THREE.MathUtils.lerp(rShX, rShHookX, this.hookBlend);
    rShY = THREE.MathUtils.lerp(rShY, rShHookY, this.hookBlend);
    rShZ = THREE.MathUtils.lerp(rShZ, rShHookZ, this.hookBlend);
    rElbX = THREE.MathUtils.lerp(rElbX, rElbHookX, this.hookBlend);

    swX = THREE.MathUtils.lerp(swX, swHookX, this.hookBlend);
    swY = THREE.MathUtils.lerp(swY, swHookY, this.hookBlend);
    swZ = THREE.MathUtils.lerp(swZ, swHookZ, this.hookBlend);

    lShX = THREE.MathUtils.lerp(lShX, lShHookX, this.hookBlend);
    lShY = THREE.MathUtils.lerp(lShY, lShHookY, this.hookBlend);
    lShZ = THREE.MathUtils.lerp(lShZ, lShHookZ, this.hookBlend);
    lElbX = THREE.MathUtils.lerp(lElbX, lElbHookX, this.hookBlend);

    // 3. Mode 2 (Candy Rifle): Cane shouldered straight forward along aimed direction,
    // right hand on rear grip, left hand on foregrip, curved 'U' buttstock tucked to right shoulder.
    const riflePitch = aimPitch * 0.62;
    const rShRifleX = -0.52 - riflePitch - this.crouchBlend * 0.24 - recoil * 0.14;
    const rShRifleY = 0.34;
    const rShRifleZ = 0.24;
    const rElbRifleX = -1.74 + recoil * 0.14;

    const lShRifleX = -1.45 - riflePitch - this.crouchBlend * 0.28 - recoil * 0.12;
    const lShRifleY = -0.10;
    const lShRifleZ = -0.66;
    const lElbRifleX = -0.22;

    rShX = THREE.MathUtils.lerp(rShX, rShRifleX, this.rifleBlend);
    rShY = THREE.MathUtils.lerp(rShY, rShRifleY, this.rifleBlend);
    rShZ = THREE.MathUtils.lerp(rShZ, rShRifleZ, this.rifleBlend);
    rElbX = THREE.MathUtils.lerp(rElbX, rElbRifleX, this.rifleBlend);

    const rifleLeftW = this.rifleBlend * (1.0 - this.hookBlend);
    lShX = THREE.MathUtils.lerp(lShX, lShRifleX, rifleLeftW);
    lShY = THREE.MathUtils.lerp(lShY, lShRifleY, rifleLeftW);
    lShZ = THREE.MathUtils.lerp(lShZ, lShRifleZ, rifleLeftW);
    lElbX = THREE.MathUtils.lerp(lElbX, lElbRifleX, rifleLeftW);

    // 3B. Mode 4 (Staff): Santa holds the cane from its lower middle like Gandalf's staff ('U' rising above his head!)
    //   - Idle/Walk: tall upright wizard staff
    //   - LMB Channeling: points staff forward to summon little Christmas elves
    //   - RMB Shield Dome: raises staff high above head invoking the Snow Orb!
    const staffPitch = aimPitch * 0.62;
    const staffBob = Math.sin(this.breathTime * 2.4) * 0.03;

    let rShStaffX = -0.62 + staffBob;
    let rShStaffY = 0.08;
    let rShStaffZ = -0.22;
    let rElbStaffX = -0.95;
    let swStaffX = 4.71; // armX (-1.57) + 4.71 = +PI -> 'U' crook rises vertically UP above head!
    let swStaffY = Math.PI; // Crook curves forward like Gandalf's staff
    let swStaffZ = 0.0;

    let lShStaffX = lShCarryX * 0.7 - 0.18;
    let lShStaffY = 0.05;
    let lShStaffZ = 0.20;
    let lElbStaffX = lElbCarryX * 0.7 - 0.25;

    // Layer LMB Elf Channeling pose (point staff straight forward!)
    const castW = this.staffCastBlend;
    if (castW > 0.001) {
      const castOsc = Math.sin(this.breathTime * 11.0) * 0.035;
      rShStaffX = THREE.MathUtils.lerp(rShStaffX, -1.35 - staffPitch + castOsc, castW);
      rShStaffY = THREE.MathUtils.lerp(rShStaffY, 0.04, castW);
      rShStaffZ = THREE.MathUtils.lerp(rShStaffZ, -0.10, castW);
      rElbStaffX = THREE.MathUtils.lerp(rElbStaffX, -0.22, castW);
      swStaffX = THREE.MathUtils.lerp(swStaffX, 6.28, castW); // Points 'U' crook straight forward (+Z)!

      lShStaffX = THREE.MathUtils.lerp(lShStaffX, -1.04 - staffPitch * 0.5, castW);
      lShStaffY = THREE.MathUtils.lerp(lShStaffY, -0.26, castW);
      lShStaffZ = THREE.MathUtils.lerp(lShStaffZ, 0.28, castW);
      lElbStaffX = THREE.MathUtils.lerp(lElbStaffX, -0.62, castW);
    }

    // Layer RMB Snow Orb Shield pose (raise staff triumphantly above head!)
    const shdW = this.staffShieldBlend;
    if (shdW > 0.001) {
      rShStaffX = THREE.MathUtils.lerp(rShStaffX, -2.68, shdW);
      rShStaffY = THREE.MathUtils.lerp(rShStaffY, 0.14, shdW);
      rShStaffZ = THREE.MathUtils.lerp(rShStaffZ, -0.18, shdW);
      rElbStaffX = THREE.MathUtils.lerp(rElbStaffX, -0.26, shdW);
      swStaffX = THREE.MathUtils.lerp(swStaffX, 6.08, shdW); // Total X ~= +PI -> tall upright overhead!

      lShStaffX = THREE.MathUtils.lerp(lShStaffX, -2.36, shdW);
      lShStaffY = THREE.MathUtils.lerp(lShStaffY, -0.18, shdW);
      lShStaffZ = THREE.MathUtils.lerp(lShStaffZ, 0.34, shdW);
      lElbStaffX = THREE.MathUtils.lerp(lElbStaffX, -0.44, shdW);
    }

    rShX = THREE.MathUtils.lerp(rShX, rShStaffX, this.staffBlend);
    rShY = THREE.MathUtils.lerp(rShY, rShStaffY, this.staffBlend);
    rShZ = THREE.MathUtils.lerp(rShZ, rShStaffZ, this.staffBlend);
    rElbX = THREE.MathUtils.lerp(rElbX, rElbStaffX, this.staffBlend);

    swX = THREE.MathUtils.lerp(swX, swStaffX, this.staffBlend);
    swY = THREE.MathUtils.lerp(swY, swStaffY, this.staffBlend);
    swZ = THREE.MathUtils.lerp(swZ, swStaffZ, this.staffBlend);

    lShX = THREE.MathUtils.lerp(lShX, lShStaffX, this.staffBlend);
    lShY = THREE.MathUtils.lerp(lShY, lShStaffY, this.staffBlend);
    lShZ = THREE.MathUtils.lerp(lShZ, lShStaffZ, this.staffBlend);
    lElbX = THREE.MathUtils.lerp(lElbX, lElbStaffX, this.staffBlend);

    // 4. Layer 4-hit Mode 1 Slash Combo over arms & sword
    if (slash) {
      rShX = THREE.MathUtils.lerp(rShX, slash.rShX, slashW);
      rShY = THREE.MathUtils.lerp(rShY, slash.rShY, slashW);
      rShZ = THREE.MathUtils.lerp(rShZ, slash.rShZ, slashW);
      rElbX = THREE.MathUtils.lerp(rElbX, slash.rElbX, slashW);

      lShX = THREE.MathUtils.lerp(lShX, slash.lShX, slashW);
      lShY = THREE.MathUtils.lerp(lShY, slash.lShY, slashW);
      lShZ = THREE.MathUtils.lerp(lShZ, slash.lShZ, slashW);
      lElbX = THREE.MathUtils.lerp(lElbX, slash.lElbX, slashW);

      swX = THREE.MathUtils.lerp(swX, slash.swX, slashW);
      swY = THREE.MathUtils.lerp(swY, slash.swY, slashW);
      swZ = THREE.MathUtils.lerp(swZ, slash.swZ, slashW);
    }

    // 5. Layer helpless flailing arms when Grabbed or Hurled through the air by Grinch!
    const ragdollArmW = Math.max(this.grabbedBlend, this.thrownBlend);
    if (ragdollArmW > 0.005) {
      const flail = Math.sin(this.breathTime * 18.0) * 0.28 * this.grabbedBlend;
      rShX = THREE.MathUtils.lerp(rShX, -2.05 + flail, ragdollArmW);
      rShY = THREE.MathUtils.lerp(rShY, -0.24, ragdollArmW);
      rShZ = THREE.MathUtils.lerp(rShZ, -0.68, ragdollArmW);
      rElbX = THREE.MathUtils.lerp(rElbX, -0.52, ragdollArmW);

      lShX = THREE.MathUtils.lerp(lShX, -2.05 - flail, ragdollArmW);
      lShY = THREE.MathUtils.lerp(lShY, 0.24, ragdollArmW);
      lShZ = THREE.MathUtils.lerp(lShZ, 0.68, ragdollArmW);
      lElbX = THREE.MathUtils.lerp(lElbX, -0.52, ragdollArmW);
    }

    this.rightShoulder.rotation.set(rShX, rShY, rShZ);
    this.rightElbow.rotation.x = rElbX;

    this.leftShoulder.rotation.set(lShX, lShY, lShZ);
    this.leftElbow.rotation.x = lElbX;

    // Dynamically elongate staff slightly in Mode 3 so the Gandalf 'U' crook towers clearly above Santa's head
    const staffScaleY = THREE.MathUtils.lerp(1.0, 1.32, this.staffBlend);
    this.sword.group.scale.set(1.0, staffScaleY, 1.0);

    // Anchor exact grip point on the cane directly into Santa's gloved palm:
    // - Mode 1 (Sword): gripY = 0.0 (inside 'U' handguard)
    // - Hook (F):       gripY = 1.06 (held from the pointy end -> 'U' hook aims forward!)
    // - Mode 3 (Staff): gripY = 0.78 (held from lower middle -> 'U' towers above head!)
    const activeGripY = this.hookBlend * 1.06 + this.staffBlend * (0.78 * staffScaleY);
    this._tmpSwordEuler.set(swX, swY, swZ, 'XYZ');
    this._baseSwordQuat.setFromEuler(this._tmpSwordEuler);
    this._tmpGripVec.set(0, activeGripY, 0).applyQuaternion(this._baseSwordQuat);

    const anchorPosX = -0.01 - this._tmpGripVec.x;
    const anchorPosY = -0.04 - this._tmpGripVec.y;
    const anchorPosZ = 0.02 - this._tmpGripVec.z;

    // Sync upper skeleton world matrices BEFORE aligning the Rifle in world space and updating cloth
    this.root.updateMatrixWorld(true);

    const rifleAimW = this.rifleBlend * (1.0 - ragdollArmW);
    if (rifleAimW > 0.0005) {
      // Lock Candy Rifle barrel (+Y of cane) dead-straight along aimed direction (aimYaw, aimPitch)
      // with curved 'U' buttstock (+Z of cane) hanging straight down against right shoulder.
      const aimYaw = state.aimYaw ?? yaw;
      const effPitch = THREE.MathUtils.clamp(aimPitch + recoil * 0.12, -1.25, 1.35);
      const cosP = Math.cos(effPitch);
      const sinP = Math.sin(effPitch);
      this._rifleBasisY
        .set(Math.sin(aimYaw) * cosP, sinP, Math.cos(aimYaw) * cosP)
        .normalize();
      this._rifleBasisX.crossVectors(this._worldUp, this._rifleBasisY);
      if (this._rifleBasisX.lengthSq() < 1e-6) {
        this._rifleBasisX.set(Math.cos(aimYaw), 0, -Math.sin(aimYaw));
      } else {
        this._rifleBasisX.normalize();
      }
      this._rifleBasisZ.crossVectors(this._rifleBasisX, this._rifleBasisY).normalize();
      this._rifleBasisMat.makeBasis(this._rifleBasisX, this._rifleBasisY, this._rifleBasisZ);
      this._rifleWorldQuat.setFromRotationMatrix(this._rifleBasisMat);

      this.rightHand.getWorldQuaternion(this._rifleParentQuat);
      this._rifleLocalQuat.copy(this._rifleParentQuat).invert().multiply(this._rifleWorldQuat);

      if (rifleAimW >= 0.9995) {
        this.sword.group.quaternion.copy(this._rifleLocalQuat);
      } else {
        this.sword.group.quaternion.copy(this._baseSwordQuat).slerp(this._rifleLocalQuat, rifleAimW);
      }

      // Anchor rear barrel (y = 0.22 + recoil kickback) inside right gloved palm so 'U' buttstock tucks to shoulder
      const rifleGripY = 0.22 + recoil * 0.09;
      this._rifleGripVec.set(0, rifleGripY, 0).applyQuaternion(this._rifleLocalQuat);
      const riflePosX = -0.01 - this._rifleGripVec.x;
      const riflePosY = -0.04 - this._rifleGripVec.y;
      const riflePosZ = 0.02 - this._rifleGripVec.z;

      this.sword.group.position.set(
        THREE.MathUtils.lerp(anchorPosX, riflePosX, rifleAimW),
        THREE.MathUtils.lerp(anchorPosY, riflePosY, rifleAimW),
        THREE.MathUtils.lerp(anchorPosZ, riflePosZ, rifleAimW)
      );
    } else {
      this.sword.group.quaternion.copy(this._baseSwordQuat);
      this.sword.group.position.set(anchorPosX, anchorPosY, anchorPosZ);
    }

    this.sword.group.updateMatrixWorld(true);
    this.capeCloth.update(
      this,
      {
        time: this.breathTime,
        horizontalSpeed,
        dashBlend: this.dashBlend,
        airBlend: this.airBlend,
        slashW,
        turnRate,
        groundHeight
      },
      dt
    );

    this.sword.updateEffects(
      Boolean(slash && slash.isEmittingTrail),
      Boolean(slash && slash.isFinisher),
      dt,
      camera,
      rawDt
    );
  }
}
