import * as THREE from 'three';

// Mode 3: Gandalf Christmas Staff Combat System
// - LMB (No Cooldown, Holdable): Santa points the staff forward (moves slower) and summons
//   little 3D Christmas elves at 2 elves/sec (every 0.50s). Elves fly medium range (17.5m) with
//   gentle homing toward the targeted enemy, deal 15 damage on hit, then disappear.
// - RMB (5.0s Cooldown, Hold to maintain): Santa raises the staff above his head and invokes a
//   Christmas Snow Orb shield dome. Basic attacks (Reindeer charges) deal 0 damage and bounce off.
//   Heavy attacks (Krampus Boss claw, Bomber detonation) are negated and shatter the shield,
//   starting the 5.0s cooldown. Releasing RMB also drops the shield and starts the 5.0s cooldown.

const ELF_SPAWN_INTERVAL = 0.50; // 2 elves per second
const ELF_DAMAGE = 15;
const ELF_SPEED = 18.5;
const ELF_MAX_RANGE = 17.5;
const ELF_HOMING_TURN_RATE = 4.6;
const SHIELD_COOLDOWN = 5.0;
const SHIELD_RADIUS = 1.62;

const GLASS_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const GLASS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uBlend;
  uniform float uDeflectFlash;
  uniform vec3 uDeflectDir;
  uniform float uIsFront;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) {
      N = -N;
    }

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.9);
    float edgeRim = pow(1.0 - ndotv, 6.2);

    // Reflected ray for alpine night sky, winter moon & aurora glass reflections
    vec3 R = reflect(-V, N);

    // Winter moon directional highlight (aligned with AtmosphereSystem key light)
    vec3 moonDir = normalize(vec3(28.0, 40.0, 20.0));
    vec3 halfMoon = normalize(moonDir + V);
    float specSharp = pow(max(dot(N, halfMoon), 0.0), 120.0);
    float specCrescent = pow(max(dot(N, halfMoon), 0.0), 26.0);
    float specBroad = pow(max(dot(N, halfMoon), 0.0), 10.0);

    // Secondary hollow-glass refraction catchlight on opposite curve
    vec3 backLightDir = normalize(vec3(-26.0, -14.0, -22.0));
    vec3 halfBack = normalize(backLightDir + V);
    float specSecondary = pow(max(dot(N, halfBack), 0.0), 22.0);

    // Subtle curved Aurora Borealis reflection gliding across the blown glass
    float az = atan(R.z, R.x);
    float auroraBand = smoothstep(0.02, 0.42, R.y) * (1.0 - smoothstep(0.55, 0.94, R.y));
    float auroraWave = 0.5 + 0.5 * sin(az * 2.5 + uTime * 0.42 + R.y * 3.8);
    float auroraShimmer = 0.5 + 0.5 * cos(az * 4.5 - uTime * 0.31 + R.y * 5.2);
    vec3 colEmerald = vec3(0.32, 0.94, 0.84);
    vec3 colViolet = vec3(0.64, 0.52, 1.0);
    vec3 auroraCol = mix(colEmerald, colViolet, smoothstep(0.18, 0.72, R.y));
    float auroraAmt = auroraBand * (0.55 * auroraWave + 0.45 * auroraShimmer);

    // Soft condensation frost where the lower glass curve meets the snow swirl
    float baseFrost = smoothstep(-0.52, -1.06, vLocalPos.y);
    float frostSheen = baseFrost * (0.45 + 0.55 * fresnel);

    // Smooth crystal wave shimmer radiating from deflect impact side
    vec3 localDir = normalize(vLocalPos);
    vec3 hitDir = normalize(uDeflectDir);
    float hitDot = clamp(dot(localDir, hitDir), -1.0, 1.0);
    float hitAngle = acos(hitDot) / 3.14159265;
    float wavePos = (1.0 - uDeflectFlash) * 0.92;
    float impactRing = exp(-pow((hitAngle - wavePos) * 8.0, 2.0)) * uDeflectFlash;
    float impactSpot = pow(max(hitDot, 0.0), 3.5) * uDeflectFlash;
    float impactTotal = impactRing * 0.65 + impactSpot * 0.85;

    if (uIsFront > 0.5) {
      // Crystal-clear outer glass wall: transparent center, crisp Fresnel rim + moon glints
      vec3 glassTint = vec3(0.76, 0.92, 1.0);
      vec3 rimHighlight = vec3(0.95, 0.99, 1.0);
      vec3 col = mix(glassTint, rimHighlight, edgeRim);

      col += auroraCol * auroraAmt * (0.10 + 0.38 * fresnel);
      col += vec3(1.0, 0.995, 1.0) * (specSharp * 1.25 + specCrescent * 0.42 + specBroad * 0.16);
      col += vec3(0.76, 0.93, 1.0) * specSecondary * (0.26 + 0.32 * fresnel);
      col = mix(col, vec3(0.90, 0.97, 1.0), frostSheen * 0.32);
      col += vec3(0.86, 0.97, 1.0) * impactTotal * 0.95;

      float alpha =
        0.036 +
        fresnel * 0.42 +
        edgeRim * 0.36 +
        specSharp * 0.85 +
        specCrescent * 0.24 +
        specBroad * 0.09 +
        specSecondary * 0.10 +
        frostSheen * 0.20 +
        impactTotal * 0.34;
      alpha = clamp(alpha, 0.0, 0.92) * uBlend;

      gl_FragColor = vec4(col, alpha);
    } else {
      // Subtle concave inner glass back-wall depth behind the swirling snowflakes
      vec3 innerCol = vec3(0.66, 0.86, 0.98);
      innerCol += auroraCol * auroraAmt * 0.22;
      innerCol += vec3(0.85, 0.96, 1.0) * (specSecondary * 0.32 + impactTotal * 0.45);

      float alpha =
        0.018 +
        fresnel * 0.17 +
        edgeRim * 0.12 +
        specSecondary * 0.09 +
        impactTotal * 0.12;
      alpha = clamp(alpha, 0.0, 0.42) * uBlend;

      gl_FragColor = vec4(innerCol, alpha);
    }
  }
`;

const WIND_RIBBON_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WIND_RIBBON_FRAGMENT_SHADER = /* glsl */ `
  uniform float uFlowTime;
  uniform float uBlend;
  uniform float uShake;
  uniform float uSpeed;
  uniform float uPhase;

  varying vec2 vUv;

  void main() {
    float endFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);

    // Monotonic flowing curved gust packet sweeping seamlessly along the ribbon arc
    float flow = fract(vUv.x * 1.05 - uFlowTime * uSpeed + uPhase);
    float gust = smoothstep(0.0, 0.22, flow) * (1.0 - smoothstep(0.28, 0.94, flow));

    float flow2 = fract(vUv.x * 1.05 - uFlowTime * uSpeed + uPhase + 0.52);
    float gust2 = smoothstep(0.0, 0.24, flow2) * (1.0 - smoothstep(0.32, 0.90, flow2)) * 0.42;

    float across = sin(vUv.y * 3.14159265);
    float core = pow(max(across, 0.0), 2.1);
    float strands = 0.58 + 0.42 * sin(vUv.y * 12.56637 + vUv.x * 5.0 - uFlowTime * 2.4);
    float edgeWisp =
      pow(max(across, 0.0), 1.35) *
      (0.45 + 0.55 * sin(vUv.y * 6.28318 - vUv.x * 3.5 + uFlowTime * 1.8));

    float shape = core * strands * 0.72 + edgeWisp * 0.28;
    float alpha = endFade * (gust + gust2) * shape * (0.24 + uShake * 0.17) * uBlend;
    if (alpha < 0.004) discard;

    vec3 col = mix(vec3(0.76, 0.93, 1.0), vec3(0.98, 0.995, 1.0), core);
    gl_FragColor = vec4(col, alpha);
  }
`;

const BASE_SWIRL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BASE_SWIRL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uFlowTime;
  uniform float uBlend;
  uniform float uShake;
  uniform float uGroundFade;

  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float theta = atan(p.y, p.x);

    // Organic logarithmic snow-wind spirals hugging the ground beneath the glass dome
    float spiral1 = sin(theta * 3.0 - r * 8.5 - uFlowTime * 2.1) * 0.5 + 0.5;
    float spiral2 = sin(theta * 5.0 - r * 13.0 - uFlowTime * 3.1 + 1.4) * 0.5 + 0.5;
    float spiral3 = sin(theta * 2.0 - r * 5.0 - uFlowTime * 1.35 + 2.8) * 0.5 + 0.5;
    float wisps = pow(spiral1 * 0.52 + spiral2 * 0.30 + spiral3 * 0.18, 1.65);

    float outerFade = 1.0 - smoothstep(0.62, 0.98, r);
    float innerSoft = smoothstep(0.06, 0.42, r);
    float contactBand = exp(-pow((r - 0.72) * 5.2, 2.0));
    float centerMist = (1.0 - smoothstep(0.0, 0.68, r)) * 0.16;

    // Fine frost ice glints caught in the swirling floor draft
    float glint = pow(
      max(0.0, sin(theta * 14.0 - r * 26.0 - uFlowTime * 3.4) * cos(r * 22.0 + theta * 7.0)),
      6.0
    );

    float intensity =
      wisps * innerSoft * outerFade * 0.56 +
      contactBand * (0.26 + wisps * 0.48) * outerFade +
      centerMist +
      glint * outerFade * innerSoft * 0.42;

    float alpha = clamp(intensity * (0.70 + uShake * 0.46), 0.0, 0.84) * uBlend * uGroundFade;
    if (alpha < 0.004) discard;

    vec3 frostBlue = vec3(0.62, 0.88, 1.0);
    vec3 snowWhite = vec3(0.95, 0.99, 1.0);
    vec3 col = mix(frostBlue, snowWhite, clamp(wisps * 0.75 + contactBand * 0.45 + glint, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

const SNOWFLAKE_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aVariant;
  attribute float aRot;
  attribute float aSpin;
  attribute float aPhase;

  uniform float uSpinTime;
  uniform float uPointScale;
  uniform float uBlend;

  varying float vVariant;
  varying float vRot;
  varying float vPhase;
  varying float vRadialFade;

  void main() {
    vVariant = aVariant;
    vRot = aRot + aSpin * uSpinTime;
    vPhase = aPhase;

    float distFromCenter = length(position);
    vRadialFade = 1.0 - smoothstep(1.42, 1.56, distFromCenter);

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float ptSize = aSize * uPointScale / max(0.75, -mvPosition.z);
    gl_PointSize = clamp(ptSize * (0.72 + 0.28 * uBlend), 3.0, 62.0);
  }
`;

const SNOWFLAKE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uSnowAtlas;
  uniform float uTime;
  uniform float uBlend;
  uniform float uShake;

  varying float vVariant;
  varying float vRot;
  varying float vPhase;
  varying float vRadialFade;

  void main() {
    vec2 centered = gl_PointCoord - 0.5;
    float s = sin(vRot);
    float c = cos(vRot);
    vec2 rotated = vec2(
      centered.x * c - centered.y * s,
      centered.x * s + centered.y * c
    ) + 0.5;

    if (rotated.x < 0.02 || rotated.x > 0.98 || rotated.y < 0.02 || rotated.y > 0.98) {
      discard;
    }

    float idx = floor(vVariant + 0.5);
    float colIdx = mod(idx, 2.0);
    float rowIdx = floor(idx * 0.5);
    vec2 atlasUv = (vec2(colIdx, rowIdx) + rotated) * 0.5;

    vec4 tex = texture2D(uSnowAtlas, atlasUv);
    float sparkle = 0.84 + 0.16 * sin(uTime * 3.6 + vPhase);
    float alpha = tex.a * (0.88 + uShake * 0.12) * vRadialFade * uBlend;
    if (alpha < 0.02) discard;

    vec3 tint = mix(vec3(0.86, 0.95, 1.0), vec3(1.0, 1.0, 1.0), sparkle);
    gl_FragColor = vec4(tex.rgb * tint * (0.95 + uShake * 0.18), alpha);
  }
`;

function createSoftGlowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.42, 'rgba(215, 244, 255, 0.85)');
  grad.addColorStop(1.0, 'rgba(160, 225, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// 2x2 Procedural Crystalline Snowflake Sprite Atlas (4 distinct winter snow crystal forms)
function createSnowflakeAtlasTexture() {
  const cell = 128;
  const canvas = document.createElement('canvas');
  canvas.width = cell * 2;
  canvas.height = cell * 2;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const drawCenterGlow = (cx, cy, r, alpha) => {
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    g.addColorStop(0.0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.55, `rgba(215, 242, 255, ${alpha * 0.35})`);
    g.addColorStop(1.0, 'rgba(180, 230, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };

  // Cell (0, 0): Classic 6-branched dendritic crystal snowflake
  {
    const cx = cell * 0.5;
    const cy = cell * 0.5;
    drawCenterGlow(cx, cy, 40, 0.45);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -44);
      ctx.stroke();

      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(-10, -27);
      ctx.moveTo(0, -18);
      ctx.lineTo(10, -27);

      ctx.moveTo(0, -30);
      ctx.lineTo(-8, -38);
      ctx.moveTo(0, -30);
      ctx.lineTo(8, -38);

      ctx.moveTo(0, -39);
      ctx.lineTo(-4, -44);
      ctx.moveTo(0, -39);
      ctx.lineTo(4, -44);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Cell (1, 0): Crisp 6-pointed star frost crystal with alternating minor rays
  {
    const cx = cell * 1.5;
    const cy = cell * 0.5;
    drawCenterGlow(cx, cy, 38, 0.55);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, -45);
      ctx.lineTo(5.5, -14);
      ctx.lineTo(0, 0);
      ctx.lineTo(-5.5, -14);
      ctx.closePath();
      ctx.fill();

      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(3.2, -9);
      ctx.lineTo(0, 0);
      ctx.lineTo(-3.2, -9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // Cell (0, 1): Hexagonal lacy ice-plate crystal
  {
    const cx = cell * 0.5;
    const cy = cell * 1.5;
    drawCenterGlow(cx, cy, 42, 0.42);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(248, 253, 255, 0.95)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.4;

    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      const px = Math.cos(a) * 18;
      const py = Math.sin(a) * 18;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(0, -43);
      ctx.stroke();

      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(-11, -33);
      ctx.moveTo(0, -26);
      ctx.lineTo(11, -33);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Cell (1, 1): Soft blown snow powder tuft / crystal flurry speck
  {
    const cx = cell * 1.5;
    const cy = cell * 1.5;
    drawCenterGlow(cx, cy, 34, 0.92);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -24);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Smooth tapered 3D curved wind ribbon hugging the interior curvature of the glass globe
function createCurvedWindRibbonGeometry({
  radius = 1.24,
  startAngle = 0,
  arcLen = Math.PI * 1.28,
  yStart = -0.68,
  yEnd = 0.68,
  waveAmp = 0.18,
  waveCycles = 1.5,
  maxWidth = 0.15,
  twistAmp = 0.28,
  steps = 52
}) {
  const controlPts = [];
  const controlCount = 16;
  const maxInnerR = SHIELD_RADIUS - 0.13;

  for (let i = 0; i <= controlCount; i++) {
    const t = i / controlCount;
    const angle = startAngle + t * arcLen;
    const baseY = THREE.MathUtils.lerp(yStart, yEnd, t);
    const waveY = Math.sin(t * Math.PI * 2.0 * waveCycles) * waveAmp * Math.sin(t * Math.PI);
    const y = THREE.MathUtils.clamp(baseY + waveY, -0.96, maxInnerR - 0.12);
    const radialBreath = 1.0 + Math.sin(t * Math.PI * 2.0) * 0.06;
    const maxAtY = Math.sqrt(Math.max(0.08, maxInnerR * maxInnerR - y * y));
    const r = Math.min(radius * radialBreath, maxAtY);
    controlPts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }

  const curve = new THREE.CatmullRomCurve3(controlPts, false, 'centripetal', 0.5);
  const positions = new Float32Array((steps + 1) * 2 * 3);
  const uvs = new Float32Array((steps + 1) * 2 * 2);
  const indices = [];

  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const rad = new THREE.Vector3();
  const side = new THREE.Vector3();

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPoint(t, pt);
    curve.getTangent(t, tan).normalize();
    rad.copy(pt).normalize();
    side.crossVectors(tan, rad);
    if (side.lengthSq() < 0.0001) side.set(0, 1, 0);
    else side.normalize();

    // Gentle aerodynamic twist so the curved breeze reads cleanly from every camera angle
    const twist = Math.sin(t * Math.PI * 2.0) * twistAmp;
    side.addScaledVector(rad, twist).normalize();

    const halfW = maxWidth * 0.5 * Math.pow(Math.max(0.001, Math.sin(t * Math.PI)), 0.65);

    const vIdx = i * 2;
    positions[vIdx * 3] = pt.x - side.x * halfW;
    positions[vIdx * 3 + 1] = pt.y - side.y * halfW;
    positions[vIdx * 3 + 2] = pt.z - side.z * halfW;
    uvs[vIdx * 2] = t;
    uvs[vIdx * 2 + 1] = 0;

    positions[(vIdx + 1) * 3] = pt.x + side.x * halfW;
    positions[(vIdx + 1) * 3 + 1] = pt.y + side.y * halfW;
    positions[(vIdx + 1) * 3 + 2] = pt.z + side.z * halfW;
    uvs[(vIdx + 1) * 2] = t;
    uvs[(vIdx + 1) * 2 + 1] = 1;

    if (i < steps) {
      const a = vIdx;
      const b = vIdx + 1;
      const c = vIdx + 2;
      const d = vIdx + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class StaffWeaponSystem {
  constructor(scene, arena, reindeerSystem, monsterSystem, particles, callbacks = {}) {
    this.scene = scene;
    this.arena = arena;
    this.reindeerSystem = reindeerSystem;
    this.monsterSystem = monsterSystem;
    this.particles = particles;
    this.callbacks = callbacks;

    // Elf channel state
    this.elves = [];
    this.isChanneling = false;
    this.elfSpawnTimer = 0;

    // Snow Orb Shield Dome state
    this.isShieldActive = false;
    this.shieldCooldown = 0;
    this.shieldBrokenLock = false; // Require fresh RMB press after heavy break
    this.shieldDeflectFlash = 0;
    this.shieldShake = 0;
    this.shieldDeflectDir = new THREE.Vector3(0, 0.25, 1).normalize();
    this.windFlowTime = 0;
    this.baseSwirlTime = 0;
    this.snowSpinTime = 0;
    this.orbBlend = 0;

    // Scratch vectors
    this._camDir = new THREE.Vector3();
    this._toTarget = new THREE.Vector3();
    this._targetCenter = new THREE.Vector3();
    this._desiredDir = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._localHitDir = new THREE.Vector3();

    this._initElfAssets();
    this._buildSnowOrbVisuals();
  }

  _initElfAssets() {
    // Shared geometries for lightweight 3D Christmas Elves
    this.geoTunic = new THREE.ConeGeometry(0.11, 0.25, 10);
    this.geoHead = new THREE.SphereGeometry(0.075, 10, 8);
    this.geoHat = new THREE.ConeGeometry(0.082, 0.21, 10);
    this.geoHatRim = new THREE.TorusGeometry(0.076, 0.018, 6, 14);
    this.geoPom = new THREE.SphereGeometry(0.028, 8, 6);
    this.geoEar = new THREE.ConeGeometry(0.022, 0.075, 6);
    this.geoArm = new THREE.CapsuleGeometry(0.024, 0.09, 4, 6);
    this.geoBoot = new THREE.BoxGeometry(0.045, 0.045, 0.09);
    this.geoBelt = new THREE.CylinderGeometry(0.088, 0.095, 0.035, 10);
    this.geoAura = new THREE.SphereGeometry(0.24, 12, 10);

    this.matElfGreen = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      emissive: 0x0a4f22,
      emissiveIntensity: 0.45,
      roughness: 0.48,
      metalness: 0.08
    });
    this.matElfRed = new THREE.MeshStandardMaterial({
      color: 0xd91c2e,
      emissive: 0x5c0c14,
      emissiveIntensity: 0.42,
      roughness: 0.45,
      metalness: 0.08
    });
    this.matElfSkin = new THREE.MeshStandardMaterial({
      color: 0xffd5b8,
      emissive: 0x452818,
      emissiveIntensity: 0.2,
      roughness: 0.65
    });
    this.matElfWhite = new THREE.MeshStandardMaterial({
      color: 0xf7fbff,
      emissive: 0x3b4858,
      emissiveIntensity: 0.3,
      roughness: 0.8
    });
    this.matElfGold = new THREE.MeshStandardMaterial({
      color: 0xffcf40,
      emissive: 0x8f6206,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.72
    });
    this.matElfAura = new THREE.MeshBasicMaterial({
      color: 0x5ef29c,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
  }

  _createElfMesh() {
    const root = new THREE.Group();

    // Inner figure tilted Superman-style forward along +Z
    const body = new THREE.Group();
    body.rotation.x = Math.PI * 0.38;
    root.add(body);

    const tunic = new THREE.Mesh(this.geoTunic, this.matElfGreen);
    tunic.position.y = 0.0;
    body.add(tunic);

    const belt = new THREE.Mesh(this.geoBelt, this.matElfRed);
    belt.position.y = -0.02;
    body.add(belt);

    const head = new THREE.Mesh(this.geoHead, this.matElfSkin);
    head.position.y = 0.18;
    body.add(head);

    // Pointy Elf Ears
    const earL = new THREE.Mesh(this.geoEar, this.matElfSkin);
    earL.position.set(0.085, 0.185, 0);
    earL.rotation.z = -1.25;
    body.add(earL);

    const earR = new THREE.Mesh(this.geoEar, this.matElfSkin);
    earR.position.set(-0.085, 0.185, 0);
    earR.rotation.z = 1.25;
    body.add(earR);

    // Iconic pointy Christmas Elf Hat with white trim + golden pom-pom
    const hatRim = new THREE.Mesh(this.geoHatRim, this.matElfWhite);
    hatRim.rotation.x = Math.PI / 2;
    hatRim.position.y = 0.235;
    body.add(hatRim);

    const hat = new THREE.Mesh(this.geoHat, this.matElfRed);
    hat.position.set(0, 0.33, -0.025);
    hat.rotation.x = -0.24;
    body.add(hat);

    const pom = new THREE.Mesh(this.geoPom, this.matElfGold);
    pom.position.set(0, 0.435, -0.055);
    body.add(pom);

    // Outstretched flying arms
    const armL = new THREE.Mesh(this.geoArm, this.matElfGreen);
    armL.position.set(0.09, 0.13, 0.06);
    armL.rotation.x = -0.7;
    armL.rotation.z = -0.25;
    body.add(armL);

    const armR = new THREE.Mesh(this.geoArm, this.matElfGreen);
    armR.position.set(-0.09, 0.13, 0.06);
    armR.rotation.x = -0.7;
    armR.rotation.z = 0.25;
    body.add(armR);

    // Little boots trailing behind
    const bootL = new THREE.Mesh(this.geoBoot, this.matElfRed);
    bootL.position.set(0.048, -0.15, -0.01);
    body.add(bootL);

    const bootR = new THREE.Mesh(this.geoBoot, this.matElfRed);
    bootR.position.set(-0.048, -0.15, -0.01);
    body.add(bootR);

    // Soft festive magical aura around the elf
    const aura = new THREE.Mesh(this.geoAura, this.matElfAura);
    root.add(aura);

    return root;
  }

  _buildSnowOrbVisuals() {
    this.orbGroup = new THREE.Group();
    this.orbGroup.name = 'ChristmasSnowOrbShield';
    this.orbGroup.visible = false;
    this.scene.add(this.orbGroup);

    // 1. High-Smoothness Blown-Glass Sphere (Back inner shell + Front crystal Fresnel glass — zero wireframe!)
    const domeGeo = new THREE.SphereGeometry(SHIELD_RADIUS, 64, 48);

    this.glassBackUniforms = {
      uTime: { value: 0 },
      uBlend: { value: 0 },
      uDeflectFlash: { value: 0 },
      uDeflectDir: { value: this.shieldDeflectDir },
      uIsFront: { value: 0.0 }
    };
    this.matOrbBackGlass = new THREE.ShaderMaterial({
      vertexShader: GLASS_VERTEX_SHADER,
      fragmentShader: GLASS_FRAGMENT_SHADER,
      uniforms: this.glassBackUniforms,
      transparent: true,
      side: THREE.BackSide,
      depthWrite: false
    });
    this.orbBackGlassMesh = new THREE.Mesh(domeGeo, this.matOrbBackGlass);
    this.orbBackGlassMesh.renderOrder = 3;
    this.orbGroup.add(this.orbBackGlassMesh);

    this.glassFrontUniforms = {
      uTime: { value: 0 },
      uBlend: { value: 0 },
      uDeflectFlash: { value: 0 },
      uDeflectDir: { value: this.shieldDeflectDir },
      uIsFront: { value: 1.0 }
    };
    this.matOrbFrontGlass = new THREE.ShaderMaterial({
      vertexShader: GLASS_VERTEX_SHADER,
      fragmentShader: GLASS_FRAGMENT_SHADER,
      uniforms: this.glassFrontUniforms,
      transparent: true,
      side: THREE.FrontSide,
      depthWrite: false
    });
    this.orbFrontGlassMesh = new THREE.Mesh(domeGeo, this.matOrbFrontGlass);
    this.orbFrontGlassMesh.renderOrder = 7;
    this.orbGroup.add(this.orbFrontGlassMesh);

    // 2. Organic Ground Frost & Swirling Snow Mist at Santa's Feet (replaces mechanical rings)
    this.baseSwirlUniforms = {
      uFlowTime: { value: 0 },
      uBlend: { value: 0 },
      uShake: { value: 0 },
      uGroundFade: { value: 1.0 }
    };
    const baseSwirlMat = new THREE.ShaderMaterial({
      vertexShader: BASE_SWIRL_VERTEX_SHADER,
      fragmentShader: BASE_SWIRL_FRAGMENT_SHADER,
      uniforms: this.baseSwirlUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.orbBaseSwirlMesh = new THREE.Mesh(
      new THREE.CircleGeometry(SHIELD_RADIUS * 1.08, 48),
      baseSwirlMat
    );
    this.orbBaseSwirlMesh.rotation.x = -Math.PI / 2;
    this.orbBaseSwirlMesh.position.y = -1.005;
    this.orbBaseSwirlMesh.renderOrder = 4;
    this.orbGroup.add(this.orbBaseSwirlMesh);

    // 3. Curved Translucent Wind Ribbons Flowing Gracefully Inside the Glass Sphere
    this.windRibbons = [];
    const ribbonSpecs = [
      { radius: 1.38, startAngle: 0.0, arcLen: Math.PI * 1.45, yStart: -0.78, yEnd: 0.56, waveAmp: 0.22, waveCycles: 1.4, maxWidth: 0.16, speed: 0.44, rotSpeed: 0.52, tiltX: 0.18, tiltZ: -0.14 },
      { radius: 1.24, startAngle: 1.35, arcLen: Math.PI * 1.38, yStart: -0.52, yEnd: 0.84, waveAmp: 0.20, waveCycles: 1.6, maxWidth: 0.14, speed: 0.52, rotSpeed: 0.64, tiltX: -0.22, tiltZ: 0.16 },
      { radius: 1.42, startAngle: 2.65, arcLen: Math.PI * 1.32, yStart: 0.48, yEnd: -0.62, waveAmp: 0.24, waveCycles: 1.3, maxWidth: 0.15, speed: 0.40, rotSpeed: 0.46, tiltX: 0.24, tiltZ: 0.19 },
      { radius: 1.12, startAngle: 3.9, arcLen: Math.PI * 1.48, yStart: -0.72, yEnd: 0.42, waveAmp: 0.18, waveCycles: 1.8, maxWidth: 0.12, speed: 0.58, rotSpeed: 0.72, tiltX: -0.15, tiltZ: -0.24 },
      { radius: 1.32, startAngle: 5.1, arcLen: Math.PI * 1.26, yStart: -0.18, yEnd: 0.96, waveAmp: 0.17, waveCycles: 1.5, maxWidth: 0.13, speed: 0.48, rotSpeed: 0.58, tiltX: 0.30, tiltZ: -0.10 },
      { radius: 1.04, startAngle: 0.75, arcLen: Math.PI * 1.22, yStart: 0.78, yEnd: -0.34, waveAmp: 0.21, waveCycles: 1.4, maxWidth: 0.11, speed: 0.55, rotSpeed: -0.36, tiltX: -0.28, tiltZ: 0.20 },
      { radius: 1.44, startAngle: 2.05, arcLen: Math.PI * 1.36, yStart: -0.84, yEnd: -0.08, waveAmp: 0.15, waveCycles: 1.7, maxWidth: 0.17, speed: 0.46, rotSpeed: 0.68, tiltX: 0.10, tiltZ: 0.12 },
      { radius: 1.28, startAngle: 4.45, arcLen: Math.PI * 1.18, yStart: 0.16, yEnd: 1.06, waveAmp: 0.14, waveCycles: 1.2, maxWidth: 0.12, speed: 0.50, rotSpeed: 0.60, tiltX: -0.20, tiltZ: -0.18 }
    ];

    for (let i = 0; i < ribbonSpecs.length; i++) {
      const spec = ribbonSpecs[i];
      const geo = createCurvedWindRibbonGeometry(spec);
      const uniforms = {
        uFlowTime: { value: 0 },
        uBlend: { value: 0 },
        uShake: { value: 0 },
        uSpeed: { value: spec.speed },
        uPhase: { value: (i / ribbonSpecs.length) * 1.0 + 0.13 }
      };
      const mat = new THREE.ShaderMaterial({
        vertexShader: WIND_RIBBON_VERTEX_SHADER,
        fragmentShader: WIND_RIBBON_FRAGMENT_SHADER,
        uniforms,
        transparent: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(spec.tiltX, 0, spec.tiltZ);
      mesh.renderOrder = 5;
      this.orbGroup.add(mesh);
      this.windRibbons.push({ mesh, uniforms, rotSpeed: spec.rotSpeed });
    }

    // 4. Crystalline 6-Pointed Snowflakes Carried by a Curved 3D Wind Vortex Inside the Glass!
    this.snowCount = 156;
    this.snowData = [];
    this.snowPositions = new Float32Array(this.snowCount * 3);
    const snowSizes = new Float32Array(this.snowCount);
    const snowVariants = new Float32Array(this.snowCount);
    const snowRots = new Float32Array(this.snowCount);
    const snowSpins = new Float32Array(this.snowCount);
    const snowPhases = new Float32Array(this.snowCount);

    const maxSnowR = SHIELD_RADIUS - 0.14;
    for (let i = 0; i < this.snowCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const y = -0.92 + Math.random() * 2.28;
      const shellR = Math.sqrt(Math.max(0.08, maxSnowR * maxSnowR - y * y));
      const targetR = THREE.MathUtils.clamp(0.68 + Math.random() * (maxSnowR - 0.72), 0.42, shellR);
      const r = Math.min(targetR, shellR);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;

      const swirlSpeed = 1.65 + Math.random() * 1.65;
      const dirSign = i % 7 === 0 ? -0.65 : 1.0; // Predominant curved wind flow with subtle counter-eddies
      const vx = -Math.sin(angle) * swirlSpeed * dirSign;
      const vz = Math.cos(angle) * swirlSpeed * dirSign;
      const vy = (Math.random() - 0.45) * 0.65;

      this.snowData.push({
        x,
        y,
        z,
        vx,
        vy,
        vz,
        targetR,
        swirlSpeed: swirlSpeed * dirSign,
        tiltX: (Math.random() - 0.5) * 0.58,
        tiltZ: (Math.random() - 0.5) * 0.58,
        gustPhase: Math.random() * Math.PI * 2,
        gustFreq: 1.05 + Math.random() * 1.25,
        verticalBias: (Math.random() - 0.46) * 0.42
      });

      this.snowPositions[i * 3] = x;
      this.snowPositions[i * 3 + 1] = y;
      this.snowPositions[i * 3 + 2] = z;

      // Mix crisp larger 6-pointed crystal flakes with fine wind-swept snow powder
      const isPowder = i % 4 === 3;
      snowSizes[i] = isPowder ? 0.055 + Math.random() * 0.045 : 0.095 + Math.random() * 0.072;
      snowVariants[i] = i % 4;
      snowRots[i] = Math.random() * Math.PI * 2;
      snowSpins[i] = (Math.random() - 0.5) * 3.6;
      snowPhases[i] = Math.random() * Math.PI * 2;
    }

    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSizes, 1));
    snowGeo.setAttribute('aVariant', new THREE.BufferAttribute(snowVariants, 1));
    snowGeo.setAttribute('aRot', new THREE.BufferAttribute(snowRots, 1));
    snowGeo.setAttribute('aSpin', new THREE.BufferAttribute(snowSpins, 1));
    snowGeo.setAttribute('aPhase', new THREE.BufferAttribute(snowPhases, 1));

    this.snowAtlasTex = createSnowflakeAtlasTexture();
    this.snowUniforms = {
      uSnowAtlas: { value: this.snowAtlasTex },
      uTime: { value: 0 },
      uSpinTime: { value: 0 },
      uPointScale: { value: 750.0 },
      uBlend: { value: 0 },
      uShake: { value: 0 }
    };
    const snowMat = new THREE.ShaderMaterial({
      vertexShader: SNOWFLAKE_VERTEX_SHADER,
      fragmentShader: SNOWFLAKE_FRAGMENT_SHADER,
      uniforms: this.snowUniforms,
      transparent: true,
      depthWrite: false
    });
    this.orbSnowPoints = new THREE.Points(snowGeo, snowMat);
    this.orbSnowPoints.renderOrder = 6;
    this.orbGroup.add(this.orbSnowPoints);

    // 5. Staff Tip Magic Glow Sprite (uses dedicated soft radial glow texture)
    this.staffGlowTex = createSoftGlowTexture();
    this.staffGlowMat = new THREE.SpriteMaterial({
      map: this.staffGlowTex,
      color: 0x66ffaa,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.staffGlow = new THREE.Sprite(this.staffGlowMat);
    this.staffGlow.scale.setScalar(0.52);
    this.staffGlow.visible = false;
    this.scene.add(this.staffGlow);
  }

  _injectSnowGlobeShake(localHitDir) {
    // Shakes the interior snow violently like a real glass snow globe hit by an impact!
    for (let i = 0; i < this.snowCount; i++) {
      const s = this.snowData[i];
      const rHoriz = Math.hypot(s.x, s.z) || 0.01;
      const tangX = -s.z / rHoriz;
      const tangZ = s.x / rHoriz;
      const swirlKick = 3.2 + Math.random() * 3.4;
      const pushKick = 1.6 + Math.random() * 2.2;
      s.vx += tangX * swirlKick - localHitDir.x * pushKick + (Math.random() - 0.5) * 2.6;
      s.vy += 1.8 + Math.random() * 3.2 - localHitDir.y * 1.1;
      s.vz += tangZ * swirlKick - localHitDir.z * pushKick + (Math.random() - 0.5) * 2.6;
    }
  }

  _updateInteriorSnowflakes(dt, elapsedTime) {
    const stepDt = Math.min(dt, 0.05);
    const maxR = SHIELD_RADIUS - 0.13;
    const minY = -0.96;
    const speedBoost = 1.0 + this.shieldShake * 2.15;
    const steerLambda = 3.1 + this.shieldShake * 0.9;
    const steerBlend = 1 - Math.exp(-steerLambda * stepDt);

    // Slowly precessing tilted wind vortex axis so snowfall arcs gracefully across the dome
    const precA = elapsedTime * 0.32;
    const baseTiltX = Math.cos(precA) * 0.28;
    const baseTiltZ = Math.sin(precA) * 0.28;

    for (let i = 0; i < this.snowCount; i++) {
      const s = this.snowData[i];

      // Individual curved wind stream axis (tilted helical airflow)
      let ax = baseTiltX + s.tiltX;
      let ay = 1.0;
      let az = baseTiltZ + s.tiltZ;
      const aLen = Math.hypot(ax, ay, az);
      ax /= aLen;
      ay /= aLen;
      az /= aLen;

      // Tangential swirl direction = axis x pos
      let tx = ay * s.z - az * s.y;
      let ty = az * s.x - ax * s.z;
      let tz = ax * s.y - ay * s.x;
      const tLen = Math.hypot(tx, ty, tz) || 0.01;
      tx /= tLen;
      ty /= tLen;
      tz /= tLen;

      const azim = Math.atan2(s.z, s.x);
      const waveY =
        Math.sin(azim * 2.0 + elapsedTime * 1.65 + s.gustPhase) * 0.85 +
        Math.cos(s.x * 1.85 - elapsedTime * 1.15 + s.gustPhase) * 0.45 +
        s.verticalBias;

      // Convective snow-globe draft: rises gently near outer rim, arches gracefully overhead
      const rHoriz = Math.hypot(s.x, s.z) || 0.01;
      const convectiveY = (rHoriz > 1.02 ? 0.38 : -0.24) + (s.y < -0.62 ? 0.95 : 0.0);

      // Gentle radial breathing keeps snowflakes curving through the glass interior
      const desiredR = THREE.MathUtils.clamp(
        s.targetR + Math.sin(elapsedTime * s.gustFreq + s.gustPhase) * 0.24,
        0.58,
        maxR - 0.04
      );
      const radialPull = (desiredR - rHoriz) * 1.75;
      const radX = s.x / rHoriz;
      const radZ = s.z / rHoriz;

      const windMag = s.swirlSpeed * speedBoost;
      const targetVx = tx * windMag + radX * radialPull;
      const targetVy = ty * windMag + (waveY + convectiveY) * (0.85 + this.shieldShake * 0.65);
      const targetVz = tz * windMag + radZ * radialPull;

      s.vx = THREE.MathUtils.lerp(s.vx, targetVx, steerBlend);
      s.vy = THREE.MathUtils.lerp(s.vy, targetVy, steerBlend);
      s.vz = THREE.MathUtils.lerp(s.vz, targetVz, steerBlend);

      s.x += s.vx * stepDt;
      s.y += s.vy * stepDt;
      s.z += s.vz * stepDt;

      // Floor snow swirl bounce: lift gently back into an upward curved draft
      if (s.y < minY) {
        s.y = minY + 0.02;
        s.vy = Math.abs(s.vy) * 0.45 + 0.85 + this.shieldShake * 1.4;
      }

      // Smooth spherical glass-wall gliding (project velocity onto tangent plane of glass dome)
      const dist = Math.hypot(s.x, s.y, s.z);
      if (dist > maxR) {
        const invD = 1 / dist;
        const nx = s.x * invD;
        const ny = s.y * invD;
        const nz = s.z * invD;
        s.x = nx * maxR;
        s.y = ny * maxR;
        s.z = nz * maxR;

        const outDot = s.vx * nx + s.vy * ny + s.vz * nz;
        if (outDot > 0) {
          s.vx -= nx * outDot * 1.15;
          s.vy -= ny * outDot * 1.15;
          s.vz -= nz * outDot * 1.15;
        }
      }

      this.snowPositions[i * 3] = s.x;
      this.snowPositions[i * 3 + 1] = s.y;
      this.snowPositions[i * 3 + 2] = s.z;
    }

    this.orbSnowPoints.geometry.attributes.position.needsUpdate = true;
  }

  clearAll() {
    for (const e of this.elves) this.scene.remove(e.mesh);
    this.elves.length = 0;
    this.isChanneling = false;
    this.elfSpawnTimer = 0;
    this.isShieldActive = false;
    this.shieldCooldown = 0;
    this.shieldBrokenLock = false;
    this.shieldDeflectFlash = 0;
    this.shieldShake = 0;
    this.orbBlend = 0;
    this.orbGroup.visible = false;
    this.staffGlow.visible = false;
  }

  onSecondaryReleased() {
    this.shieldBrokenLock = false;
    if (this.isShieldActive) {
      this._deactivateShield(true);
    }
  }

  lockShieldUntilRelease() {
    this.shieldBrokenLock = true;
  }

  forceStopActive(startShieldCooldown = true) {
    this.isChanneling = false;
    if (this.isShieldActive) {
      this._deactivateShield(startShieldCooldown);
    }
  }

  _deactivateShield(startCooldown = true) {
    if (!this.isShieldActive) return;
    this.isShieldActive = false;
    if (startCooldown) {
      this.shieldCooldown = SHIELD_COOLDOWN;
    }
    this.callbacks.onShieldDown?.();
  }

  // Called when a BASIC attack (Reindeer charge) strikes the Snow Orb Shield -> 0 damage, stays UP!
  triggerBasicDeflect(contactPos) {
    if (!this.isShieldActive) return;
    this.shieldDeflectFlash = 1.0;
    this.shieldShake = 1.0;

    if (contactPos) {
      this._localHitDir.subVectors(contactPos, this.orbGroup.position);
      if (this._localHitDir.lengthSq() > 0.001) {
        this._localHitDir.normalize();
      } else {
        this._localHitDir.set(0, 0.25, 1).normalize();
      }
      this.shieldDeflectDir.copy(this._localHitDir);
    }

    this._injectSnowGlobeShake(this.shieldDeflectDir);
    this.particles.spawnFrostDeflect(contactPos ?? this.orbGroup.position, this.shieldDeflectDir);
    this.callbacks.onShieldDeflect?.(contactPos);
  }

  // Called when a HEAVY attack (Krampus Boss claw or Bomber blast) hits the Snow Orb Shield:
  // negates the attack's effect & shatters the shield -> starts 5.0s cooldown!
  breakShield(impactPos, sourceLabel = 'AĞIR DARBE') {
    if (!this.isShieldActive) return false;

    this.isShieldActive = false;
    this.shieldBrokenLock = true;
    this.shieldCooldown = SHIELD_COOLDOWN;
    this.shieldShake = 0;
    this.shieldDeflectFlash = 0;
    this.orbBlend = 0;
    this.orbGroup.visible = false;

    const shatterCenter = this.orbGroup.position.clone();
    this.particles.spawnGlassShatter(shatterCenter, SHIELD_RADIUS, impactPos);

    this.callbacks.onShieldBreak?.(impactPos ?? shatterCenter, sourceLabel);
    return true;
  }

  _acquireElfTarget(camera, originPos) {
    camera.getWorldDirection(this._camDir).normalize();
    let best = null;
    let bestScore = -Infinity;

    // Scan Reindeer
    for (const deer of this.reindeerSystem.reindeer) {
      if (deer.state === 'consumed' || deer.state === 'dead' || deer.isRemoved) continue;
      deer.getCenterWorldPos(this._targetCenter);
      this._toTarget.subVectors(this._targetCenter, originPos);
      const dist = this._toTarget.length();
      if (dist < 0.8 || dist > ELF_MAX_RANGE + 5.0) continue;

      this._toTarget.divideScalar(dist);
      const dot = this._toTarget.dot(this._camDir);
      if (dot < 0.72) continue;

      const score = dot * 3.0 - dist / (ELF_MAX_RANGE + 5.0);
      if (score > bestScore) {
        bestScore = score;
        best = { kind: 'reindeer', entity: deer };
      }
    }

    // Scan Krampus Bosses
    if (this.monsterSystem) {
      for (const boss of this.monsterSystem.monsters) {
        if (boss.state === 'dead' || boss.isRemoved) continue;
        boss.getCenterWorldPos(this._targetCenter);
        this._toTarget.subVectors(this._targetCenter, originPos);
        const dist = this._toTarget.length();
        if (dist < 1.0 || dist > ELF_MAX_RANGE + 7.0) continue;

        this._toTarget.divideScalar(dist);
        const dot = this._toTarget.dot(this._camDir);
        if (dot < 0.70) continue;

        const score = dot * 3.0 - dist / (ELF_MAX_RANGE + 7.0);
        if (score > bestScore) {
          bestScore = score;
          best = { kind: 'boss', entity: boss };
        }
      }
    }

    return best;
  }

  _isTargetValid(targetRef) {
    if (!targetRef || !targetRef.entity) return false;
    const ent = targetRef.entity;
    if (targetRef.kind === 'reindeer') {
      return ent.state !== 'consumed' && ent.state !== 'dead' && !ent.isRemoved;
    }
    if (targetRef.kind === 'boss') {
      return ent.state !== 'dead' && !ent.isRemoved;
    }
    return false;
  }

  _spawnElf(staffTipPos, camera) {
    camera.getWorldDirection(this._camDir).normalize();
    const targetRef = this._acquireElfTarget(camera, staffTipPos);

    // Initial launch direction toward reticle/target with subtle lively festive spread
    const dir = this._camDir.clone();
    if (targetRef) {
      targetRef.entity.getCenterWorldPos(this._targetCenter);
      const aimVec = this._targetCenter.clone().sub(staffTipPos);
      if (aimVec.lengthSq() > 0.1) {
        dir.copy(aimVec.normalize());
      }
    }
    dir.x += (Math.random() - 0.5) * 0.06;
    dir.y += (Math.random() - 0.5) * 0.05;
    dir.z += (Math.random() - 0.5) * 0.06;
    dir.normalize();

    const mesh = this._createElfMesh();
    mesh.position.copy(staffTipPos);
    mesh.lookAt(staffTipPos.clone().add(dir));
    this.scene.add(mesh);

    this.elves.push({
      mesh,
      pos: staffTipPos.clone(),
      dir,
      targetRef,
      distanceTraveled: 0,
      age: 0,
      wobblePhase: Math.random() * Math.PI * 2,
      sparkTimer: 0
    });

    this.particles.spawnBurst(staffTipPos, {
      count: 6,
      palette: ['lime', 'gold', 'white'],
      speed: 3.6,
      upward: 1.5,
      life: 0.34,
      scale: 0.75
    });

    this.callbacks.onElfCast?.();
  }

  update(playerState, activeInput, staffTipPos, camera, dt, elapsedTime, isHookActive = false) {
    this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
    this.elfSpawnTimer = Math.max(0, this.elfSpawnTimer - dt);
    this.shieldDeflectFlash = Math.max(0, this.shieldDeflectFlash - dt * 2.4);
    this.shieldShake = Math.max(0, this.shieldShake - dt * 0.85);

    const inStaffMode = playerState.weaponMode === 3 && !playerState.isDead && !isHookActive;

    if (isHookActive && activeInput.secondaryHeld) {
      this.shieldBrokenLock = true;
    }

    // 1. Handle Snow Orb Shield activation (RMB held in Mode 3)
    if (inStaffMode && activeInput.secondaryHeld) {
      if (!this.isShieldActive && !this.shieldBrokenLock && this.shieldCooldown <= 0.01) {
        this.isShieldActive = true;
        this.isChanneling = false;
        this.callbacks.onShieldUp?.();
      }
    } else if (this.isShieldActive) {
      // Released RMB, left Mode 3, or activated Hook -> drop shield & start 5.0s cooldown!
      this._deactivateShield(true);
    }

    if (!activeInput.secondaryHeld) {
      this.shieldBrokenLock = false;
    }

    // 2. Handle LMB Elf Channeling (no cooldown, 2 elves/sec while held, disabled while shielding)
    if (inStaffMode && activeInput.primaryHeld && !this.isShieldActive) {
      this.isChanneling = true;
      if (this.elfSpawnTimer <= 0) {
        this._spawnElf(staffTipPos, camera);
        this.elfSpawnTimer = ELF_SPAWN_INTERVAL;
      }
    } else {
      this.isChanneling = false;
    }

    // 3. Update Snow Orb Shield Visuals & Swirling Snowflakes
    const targetOrbBlend = this.isShieldActive ? 1.0 : 0.0;
    this.orbBlend = THREE.MathUtils.lerp(
      this.orbBlend,
      targetOrbBlend,
      1 - Math.exp(-(this.isShieldActive ? 16.0 : 14.0) * dt)
    );

    if (this.orbBlend > 0.02) {
      this.orbGroup.visible = true;
      const orbCenterY = playerState.position.y + 1.06;
      this.orbGroup.position.set(
        playerState.position.x,
        orbCenterY,
        playerState.position.z
      );
      const pulse = 1.0 + Math.sin(elapsedTime * 3.4) * 0.008 + this.shieldDeflectFlash * 0.045;
      this.orbGroup.scale.setScalar(this.orbBlend * pulse);

      // Advance monotonic shader flow timers (prevents backward jumps as shake decays!)
      this.windFlowTime += dt * (1.0 + this.shieldShake * 1.9);
      this.baseSwirlTime += dt * (1.0 + this.shieldShake * 1.85);
      this.snowSpinTime += dt * (1.0 + this.shieldShake * 2.4);

      // Update Crystal Glass Back & Front Shell Uniforms
      this.glassBackUniforms.uTime.value = elapsedTime;
      this.glassBackUniforms.uBlend.value = this.orbBlend;
      this.glassBackUniforms.uDeflectFlash.value = this.shieldDeflectFlash;

      this.glassFrontUniforms.uTime.value = elapsedTime;
      this.glassFrontUniforms.uBlend.value = this.orbBlend;
      this.glassFrontUniforms.uDeflectFlash.value = this.shieldDeflectFlash;

      // Ground Frost & Snow Swirl hugs actual terrain height and fades gracefully when airborne
      const groundY = this.arena.getHeightAt(playerState.position.x, playerState.position.z);
      const heightAboveGround = Math.max(0, playerState.position.y - groundY);
      const groundFade = 1.0 - THREE.MathUtils.smoothstep(heightAboveGround, 0.25, 1.35);
      this.orbBaseSwirlMesh.visible = groundFade > 0.02;
      this.orbBaseSwirlMesh.position.y = THREE.MathUtils.clamp(
        groundY - orbCenterY + 0.055,
        -1.52,
        -0.75
      );
      this.baseSwirlUniforms.uFlowTime.value = this.baseSwirlTime;
      this.baseSwirlUniforms.uBlend.value = this.orbBlend;
      this.baseSwirlUniforms.uShake.value = this.shieldShake;
      this.baseSwirlUniforms.uGroundFade.value = groundFade;

      // Animate Curved Translucent Wind Ribbons inside the glass sphere
      const ribbonSpinMult = 1.0 + this.shieldShake * 2.1;
      for (let i = 0; i < this.windRibbons.length; i++) {
        const r = this.windRibbons[i];
        r.mesh.rotation.y += r.rotSpeed * ribbonSpinMult * dt;
        r.uniforms.uFlowTime.value = this.windFlowTime;
        r.uniforms.uBlend.value = this.orbBlend;
        r.uniforms.uShake.value = this.shieldShake;
      }

      // Animate Crystalline Snowflakes along Curved 3D Wind Vortex Trajectories
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const halfFovRad = THREE.MathUtils.degToRad((camera?.fov ?? 60) * 0.5);
      const focalHeight = (window.innerHeight * dpr) / (2 * Math.tan(halfFovRad));
      this.snowUniforms.uTime.value = elapsedTime;
      this.snowUniforms.uSpinTime.value = this.snowSpinTime;
      this.snowUniforms.uPointScale.value = focalHeight;
      this.snowUniforms.uBlend.value = this.orbBlend;
      this.snowUniforms.uShake.value = this.shieldShake;
      this._updateInteriorSnowflakes(dt, elapsedTime);
    } else {
      this.orbGroup.visible = false;
    }

    // 4. Staff Crook Tip Magic Glow
    if (inStaffMode && (this.isChanneling || this.isShieldActive)) {
      this.staffGlow.visible = true;
      this.staffGlow.position.copy(staffTipPos);
      this.staffGlowMat.color.setHex(this.isShieldActive ? 0x8be9ff : 0x5ef29c);
      this.staffGlowMat.opacity = 0.65 + Math.sin(elapsedTime * 11.0) * 0.22;
      this.staffGlow.scale.setScalar((this.isShieldActive ? 0.68 : 0.48) + Math.sin(elapsedTime * 9.0) * 0.08);
    } else {
      this.staffGlow.visible = false;
    }

    // 5. Step Active Flying Christmas Elves
    for (let i = this.elves.length - 1; i >= 0; i--) {
      const elf = this.elves[i];
      elf.age += dt;
      elf.wobblePhase += dt * 13.0;

      // Gentle homing steering toward targeted enemy
      if (this._isTargetValid(elf.targetRef)) {
        elf.targetRef.entity.getCenterWorldPos(this._targetCenter);
        this._desiredDir.subVectors(this._targetCenter, elf.pos);
        const distToT = this._desiredDir.length();
        if (distToT > 0.05) {
          this._desiredDir.divideScalar(distToT);
          const turnBlend = 1 - Math.exp(-ELF_HOMING_TURN_RATE * dt);
          elf.dir.lerp(this._desiredDir, turnBlend).normalize();
        }
      }

      const stepDist = ELF_SPEED * dt;
      elf.pos.addScaledVector(elf.dir, stepDist);
      elf.distanceTraveled += stepDist;

      // Playful festive hover wobble
      const bobY = Math.sin(elf.wobblePhase) * 0.06;
      elf.mesh.position.set(elf.pos.x, elf.pos.y + bobY, elf.pos.z);
      this._lookTarget.copy(elf.mesh.position).add(elf.dir);
      elf.mesh.lookAt(this._lookTarget);
      elf.mesh.rotateZ(Math.sin(elf.wobblePhase * 0.7) * 0.25);

      // Trailing sparkle dust
      elf.sparkTimer += dt;
      if (elf.sparkTimer >= 0.055) {
        elf.sparkTimer = 0;
        this.particles.spawnBurst(elf.pos, {
          count: 1,
          palette: ['lime', 'gold', 'white'],
          speed: 1.4,
          upward: 0.6,
          life: 0.28,
          scale: 0.52
        });
      }

      let remove = false;

      // Hit check: Reindeer
      for (const deer of this.reindeerSystem.reindeer) {
        if (deer.state === 'consumed' || deer.state === 'dead' || deer.isRemoved) continue;
        deer.getCenterWorldPos(this._targetCenter);
        if (elf.pos.distanceToSquared(this._targetCenter) < 1.18 * 1.18) {
          const kb = elf.dir.clone().multiplyScalar(2.6);
          kb.y = 1.0;
          const killed = deer.applyDamage(ELF_DAMAGE, kb);
          if (killed) this.reindeerSystem.notifyKill(deer, 'elf');

          this.particles.spawnHitImpact(elf.pos, elf.dir, {
            kind: 'elf',
            targetVariant: deer.variant,
            isKill: killed
          });
          this.callbacks.onElfHit?.({
            worldPos: elf.pos.clone(),
            amount: ELF_DAMAGE,
            isKill: killed,
            isBoss: false,
            targetVariant: deer.variant,
            hitDir: elf.dir.clone()
          });
          remove = true;
          break;
        }
      }

      // Hit check: Krampus Bosses
      if (!remove && this.monsterSystem) {
        for (const boss of this.monsterSystem.monsters) {
          if (boss.state === 'dead' || boss.isRemoved) continue;
          boss.getCenterWorldPos(this._targetCenter);
          const hitR = 1.55 * boss.scale + 0.35;
          if (elf.pos.distanceToSquared(this._targetCenter) < hitR * hitR) {
            const kb = elf.dir.clone().setY(0).normalize().multiplyScalar(1.1);
            const killed = this.monsterSystem.applyProjectileHit(boss, elf.pos.clone(), ELF_DAMAGE, kb, {
              kind: 'elf',
              skipAudio: true,
              hitDir: elf.dir.clone()
            });
            this.particles.spawnHitImpact(elf.pos, elf.dir, {
              kind: 'elf',
              targetVariant: 'boss',
              isKill: killed
            });
            this.callbacks.onElfHit?.({
              worldPos: elf.pos.clone(),
              amount: ELF_DAMAGE,
              isBoss: true,
              isKill: killed,
              targetVariant: 'boss',
              hitDir: elf.dir.clone()
            });
            remove = true;
            break;
          }
        }
      }

      // Medium range expiration or arena wall/floor hit -> disappear cleanly!
      if (!remove) {
        const groundY = this.arena.getHeightAt(elf.pos.x, elf.pos.z);
        const arenaHit = this.arena.checkProjectileCollision?.(elf.pos, 0.16);
        if (elf.distanceTraveled >= ELF_MAX_RANGE || elf.pos.y <= groundY + 0.08 || arenaHit?.hit) {
          this.particles.spawnBurst(elf.pos, {
            count: 6,
            palette: ['white', 'lime', 'gold'],
            speed: 2.8,
            upward: 1.4,
            life: 0.32,
            scale: 0.62
          });
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(elf.mesh);
        this.elves.splice(i, 1);
      }
    }

    return {
      isChanneling: this.isChanneling,
      isShieldActive: this.isShieldActive,
      shieldReady: this.shieldCooldown <= 0.01 && !this.isShieldActive,
      shieldCooldownRemaining: this.shieldCooldown,
      shieldCooldownRatio: this.isShieldActive
        ? 1.0
        : THREE.MathUtils.clamp(1.0 - this.shieldCooldown / SHIELD_COOLDOWN, 0, 1),
      activeElfCount: this.elves.length
    };
  }
}
