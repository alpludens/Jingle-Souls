import * as THREE from 'three';

// Zirakzigil Mountain Peak Arena (Gandalf vs Balrog / Dark Souls 3 Iudex Gundyr inspired):
// - Organic near-circular mountain summit plateau with snow-covered cracked ancient stone ruins
// - 6 procedurally sculpted irregular craggy alpine boulders (replacing uniform pillars)
// - Half-crescent (~190 deg) unclimbable/unjumpable mountain rock wall with 3 carved cave spawn portals
// - Wide open (~170 deg) cliff precipice dropping into the cloud abyss:
//     * Invisible cliff wall keeps Grinch & live AI deers safely on the summit
//     * Santa & thrown deers can fall/fly straight off the cliff into the abyss!
// - External cliffside promontory (falez çıkıntı) connected by a narrow stone causeway,
//   housing the Gingerbread Man "Site of Grace" Bonfire with swirling creamy milk VFX!

export const ARENA_RADIUS = 19.2;

const MOUNTAIN_WALL_CENTER = -Math.PI / 2; // North (-Z)
const MOUNTAIN_WALL_HALF_SPAN = (95 * Math.PI) / 180; // ~190 deg total mountain wall, ~170 deg open cliff!
const ABYSS_FLOOR_Y = -60.0;

// Cliffside Bonfire Promontory orientation (Southeast cliffside)
const BONFIRE_ANGLE = 0.27 * Math.PI; // ~48.6 deg (Southeast, cleanly on the open cliff side!)
const BONFIRE_BRIDGE_HALF_W = 1.95;
const BONFIRE_BRIDGE_LEN = 5.6;
const BONFIRE_PAD_OFFSET = 7.8; // Distance beyond main cliff rim to center of promontory pad
const BONFIRE_PAD_RADIUS = 4.25;

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function createMountainSnowFloorTexture(radius = ARENA_RADIUS) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Moonlit alpine snow base
  ctx.fillStyle = '#cfddf0';
  ctx.fillRect(0, 0, size, size);

  // Wind-swept snow streaks & frost texture
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 0.8 + Math.random() * 2.6;
    const bright = Math.random() > 0.44;
    ctx.fillStyle = bright
      ? `rgba(244, 250, 255, ${0.14 + Math.random() * 0.16})`
      : `rgba(118, 144, 178, ${0.10 + Math.random() * 0.14})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cracked ancient flagstone seams & weathered basalt peeking through snow
  ctx.strokeStyle = 'rgba(54, 68, 92, 0.28)';
  ctx.lineWidth = 1.6;
  const cell = 64;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const shift = ((y / cell) % 2) * 32;
      const sx = (x + shift) % size;
      // Only expose weathered stone patches organically (~55% of slabs)
      if (((x * 13 + y * 7) % 11) < 6) {
        ctx.fillStyle = 'rgba(72, 86, 110, 0.14)';
        ctx.fillRect(sx + 3, y + 3, cell - 6, cell - 6);
        ctx.strokeRect(sx + 2, y + 2, cell - 4, cell - 4);
        // Jagged crack inside slab
        ctx.beginPath();
        ctx.moveTo(sx + 10, y + 14);
        ctx.lineTo(sx + 28, y + 30);
        ctx.lineTo(sx + 48, y + 22);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const repeatCount = Math.max(5, Math.round(7.5 * (radius / 19.2)));
  tex.repeat.set(repeatCount, repeatCount);
  tex.anisotropy = 8;
  return tex;
}

function createAlpineRockTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2a3344';
  ctx.fillRect(0, 0, size, size);

  // Stratified alpine slate / basalt layers + frosted crevices
  for (let i = 0; i < 620; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 10 + Math.random() * 44;
    const h = 3 + Math.random() * 14;
    const shade = 28 + Math.floor(Math.random() * 38);
    ctx.fillStyle = `rgb(${shade}, ${shade + 7}, ${shade + 19})`;
    ctx.fillRect(x, y, w, h);
  }

  // Crisp frost dust veins
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = `rgba(205, 226, 248, ${0.06 + Math.random() * 0.14})`;
    ctx.fillRect(x, y, 8 + Math.random() * 26, 2 + Math.random() * 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function createFireGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 248, 200, 0.92)');
  grad.addColorStop(0.22, 'rgba(255, 178, 66, 0.62)');
  grad.addColorStop(0.54, 'rgba(255, 92, 18, 0.24)');
  grad.addColorStop(0.82, 'rgba(180, 38, 6, 0.06)');
  grad.addColorStop(1.0, 'rgba(120, 20, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEmberSparkTexture() {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0.0, 'rgba(255, 255, 230, 1.0)');
  grad.addColorStop(0.4, 'rgba(255, 176, 64, 0.85)');
  grad.addColorStop(1.0, 'rgba(255, 72, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Deterministic irregular rock mesh builder (craggy flat-shaded alpine stone with snow-capped top!)
function createDeformedBoulderGeometry(seed, rx, ry, rz, detail = 2) {
  const geo = new THREE.IcosahedronGeometry(1.0, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const n1 = Math.sin(vx * 3.1 + seed * 1.7) * Math.cos(vy * 2.8 - seed * 0.9) * Math.sin(vz * 3.4 + seed);
    const n2 = Math.cos((vx + vz) * 5.2 + seed * 2.3) * Math.sin(vy * 4.7 + seed * 1.3);
    const n3 = Math.sin((vx - vy) * 2.2 - vz * 2.9 + seed * 3.1);
    const disp = 1.0 + n1 * 0.24 + n2 * 0.11 + n3 * 0.13;

    // Flatten the bottom slightly so boulder embeds firmly in the snowy peak
    const yScaled = vy < -0.25 ? vy * 0.72 : vy;
    pos.setXYZ(i, vx * rx * disp, yScaled * ry * disp, vz * rz * disp);
  }
  pos.needsUpdate = true;
  const flatGeo = geo.toNonIndexed();
  flatGeo.computeVertexNormals();
  geo.dispose();
  return flatGeo;
}

function createSnowCapGeometry(seed, rx, ry, rz) {
  const geo = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    if (vy < 0.08) {
      // Collapse underside tight inside rock so only top snow crust peeks out cleanly
      pos.setXYZ(i, vx * rx * 0.65, 0.05 * ry, vz * rz * 0.65);
    } else {
      const n1 = Math.sin(vx * 3.1 + seed * 1.7) * Math.cos(vy * 2.8 - seed * 0.9) * Math.sin(vz * 3.4 + seed);
      const n2 = Math.cos((vx + vz) * 5.2 + seed * 2.3) * Math.sin(vy * 4.7 + seed * 1.3);
      const disp = 1.03 + n1 * 0.23 + n2 * 0.09;
      pos.setXYZ(i, vx * rx * disp, vy * ry * disp + 0.06, vz * rz * disp);
    }
  }
  pos.needsUpdate = true;
  const flatGeo = geo.toNonIndexed();
  flatGeo.computeVertexNormals();
  geo.dispose();
  return flatGeo;
}

export class ArenaSystem {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.radius = options.radius ?? ARENA_RADIUS;
    this.pillarRingRadius = this.radius * 0.54;
    this.pillarRadius = 1.55;
    this.group = new THREE.Group();
    this.group.name = 'ZirakzigilMountainPeakArena';
    this.scene.add(this.group);

    this.pillars = []; // Irregular deformed boulders (compatible collision interface!)
    this.gates = [];
    this.flameMeshes = [];
    this.flameHalos = [];
    this.torchFlameAnchors = [];
    this.torchLightSpecs = [];
    this.torchIntensity = 1.0;
    this.emberData = [];
    this.emberPoints = null;
    this.gateGlows = [];

    // Bonfire Cliffside Promontory geometry anchor
    this.bonfireAngle = BONFIRE_ANGLE;
    this.bonfireDirX = Math.cos(BONFIRE_ANGLE);
    this.bonfireDirZ = Math.sin(BONFIRE_ANGLE);
    this.bonfirePerpX = -this.bonfireDirZ;
    this.bonfirePerpZ = this.bonfireDirX;
    this.bonfireEdgeR = this.getBoundaryRadiusAt(BONFIRE_ANGLE);
    this.bonfirePadCenterDist = this.bonfireEdgeR + BONFIRE_PAD_OFFSET;
    this.bonfirePadCenter = new THREE.Vector3(
      this.bonfireDirX * this.bonfirePadCenterDist,
      -0.25,
      this.bonfireDirZ * this.bonfirePadCenterDist
    );
    this.bonfirePos = new THREE.Vector3(
      this.bonfireDirX * (this.bonfirePadCenterDist + 0.6),
      -0.25,
      this.bonfireDirZ * (this.bonfirePadCenterDist + 0.6)
    );
    this.bonfirePulseTimer = 0;
    this.bonfireMotes = [];
    this.bonfireRibbons = [];

    this._initMaterials();
    this._buildFloorAndCliffSkirt();
    this._buildAncientRuinsFloorDetails();
    this._buildMountainWallAndCaveGates();
    this._buildMountainWallTorches();
    this._buildTorchEmbers();
    this._buildIrregularBoulders();
    this._buildBonfireCliffOutcropAndGingerbreadShrine();
  }

  _initMaterials() {
    this.snowFloorTex = createMountainSnowFloorTexture(this.radius);
    this.rockTex = createAlpineRockTexture();

    this.matSnow = new THREE.MeshStandardMaterial({
      map: this.snowFloorTex,
      color: 0xdce9fa,
      roughness: 0.88,
      metalness: 0.04
    });

    this.matSnowCap = new THREE.MeshStandardMaterial({
      color: 0xeaf3ff,
      roughness: 0.86,
      metalness: 0.03,
      flatShading: true
    });

    this.matRock = new THREE.MeshStandardMaterial({
      map: this.rockTex,
      color: 0x4b5870,
      roughness: 0.90,
      metalness: 0.08,
      flatShading: true
    });

    this.matRockDark = new THREE.MeshStandardMaterial({
      map: this.rockTex,
      color: 0x2b3446,
      roughness: 0.92,
      metalness: 0.10,
      flatShading: true
    });

    this.matRuinStone = new THREE.MeshStandardMaterial({
      map: this.rockTex,
      color: 0x5c6980,
      roughness: 0.86,
      metalness: 0.12
    });

    this.matCliffIce = new THREE.MeshStandardMaterial({
      color: 0x9ac8eb,
      emissive: 0x163858,
      emissiveIntensity: 0.28,
      roughness: 0.34,
      metalness: 0.18,
      flatShading: true
    });

    this.matGold = new THREE.MeshStandardMaterial({
      color: 0xe6bc4c,
      emissive: 0x473008,
      emissiveIntensity: 0.32,
      roughness: 0.38,
      metalness: 0.62
    });

    this.matIron = new THREE.MeshStandardMaterial({
      color: 0x1a202c,
      roughness: 0.58,
      metalness: 0.72
    });

    this.matCharredWood = new THREE.MeshStandardMaterial({
      color: 0x2b1b12,
      roughness: 0.92,
      metalness: 0.08
    });

    this.matEmberCoal = new THREE.MeshStandardMaterial({
      color: 0x451206,
      emissive: 0xff5a12,
      emissiveIntensity: 2.1,
      roughness: 0.75,
      flatShading: true
    });

    this.fireGlowTex = createFireGlowTexture();
    this.emberTex = createEmberSparkTexture();
  }

  // Organic Dark Souls 3 Iudex Gundyr near-circular mountain peak boundary radius at polar angle
  getBoundaryRadiusAt(angle) {
    return (
      this.radius *
      (1.0 +
        0.072 * Math.sin(angle * 2 + 0.45) +
        0.054 * Math.cos(angle * 3 - 0.85) +
        0.030 * Math.sin(angle * 5 + 1.15))
    );
  }

  // True on the ~190-degree North/West/East half-crescent mountain wall, false on the ~170-degree open cliff
  isMountainWallAngle(angle) {
    const diff = Math.abs(normalizeAngle(angle - MOUNTAIN_WALL_CENTER));
    return diff <= MOUNTAIN_WALL_HALF_SPAN;
  }

  // Evaluate local coordinates relative to the Southeast cliffside Gingerbread Man Bonfire outcrop
  _getBonfireLocalCoords(x, z) {
    const u = x * this.bonfireDirX + z * this.bonfireDirZ;
    const v = x * this.bonfirePerpX + z * this.bonfirePerpZ;
    return { u, v };
  }

  isOnBonfireBridge(x, z, margin = 0) {
    const { u, v } = this._getBonfireLocalCoords(x, z);
    const uMin = this.bonfireEdgeR - 2.6;
    const uMax = this.bonfireEdgeR + BONFIRE_BRIDGE_LEN + 0.8;
    const halfW = BONFIRE_BRIDGE_HALF_W - margin;
    return u >= uMin && u <= uMax && Math.abs(v) <= Math.max(0.2, halfW);
  }

  isOnBonfirePad(x, z, margin = 0) {
    const dx = x - this.bonfirePadCenter.x;
    const dz = z - this.bonfirePadCenter.z;
    const r = Math.max(0.3, BONFIRE_PAD_RADIUS - margin);
    return dx * dx + dz * dz <= r * r;
  }

  isOnBonfireLedge(x, z, margin = 0) {
    return this.isOnBonfireBridge(x, z, margin) || this.isOnBonfirePad(x, z, margin);
  }

  isInsideMainPlateau(x, z, margin = 0) {
    const r = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    return r <= this.getBoundaryRadiusAt(a) - margin;
  }

  isNearBonfire(pos, maxDist = 3.6) {
    if (!pos) return false;
    const dx = pos.x - this.bonfirePos.x;
    const dz = pos.z - this.bonfirePos.z;
    const dy = Math.abs(pos.y - this.bonfirePos.y);
    return dx * dx + dz * dz <= maxDist * maxDist && dy < 3.0;
  }

  getBonfireWorldPos(target = new THREE.Vector3()) {
    return target.copy(this.bonfirePos);
  }

  // Exact respawn spot on the cliffside Gingerbread Man Bonfire promontory
  getBonfireRespawnSpot() {
    const distFromCenter = this.bonfirePadCenterDist - 1.55;
    const x = this.bonfireDirX * distFromCenter;
    const z = this.bonfireDirZ * distFromCenter;
    const y = this.getFloorHeightAt(x, z);
    // Face directly inward toward the main arena (across the causeway)
    const lookYaw = Math.atan2(-x, -z);
    // Camera yaw convention: yaw=0 looks along -Z, so cameraYaw = atan2(dx, dz) + PI?
    // Verify: ShoulderCamera forward = (-sin(camYaw), 0, -cos(camYaw)).
    // To look along (-bonfireDirX, -bonfireDirZ), we want sin(camYaw)=bonfireDirX, cos(camYaw)=bonfireDirZ => camYaw = atan2(bonfireDirX, bonfireDirZ)
    const cameraYaw = Math.atan2(this.bonfireDirX, this.bonfireDirZ);
    return {
      position: new THREE.Vector3(x, y, z),
      yaw: lookYaw,
      cameraYaw
    };
  }

  triggerBonfireMilkPulse(strength = 1.0) {
    this.bonfirePulseTimer = Math.max(this.bonfirePulseTimer, 1.55 * strength);
  }

  // Clamp any world position safely inside the main summit plateau (for Boss jumps & AI spawn safety)
  clampInsideMainArena(vec, margin = 1.4) {
    const r = Math.hypot(vec.x, vec.z);
    const a = Math.atan2(vec.z, vec.x);
    const maxR = this.getBoundaryRadiusAt(a) - margin;
    if (r > maxR && r > 0.001) {
      const s = maxR / r;
      vec.x *= s;
      vec.z *= s;
    }
    vec.y = this.getFloorHeightAt(vec.x, vec.z);
    return vec;
  }

  // Analytical floor height: main snowy peak + subtle center ruin elevation + Bonfire causeway/pad + ABYSS drop!
  getFloorHeightAt(x, z) {
    const r = Math.hypot(x, z);
    const angle = Math.atan2(z, x);
    const edgeR = this.getBoundaryRadiusAt(angle);

    // 1. Main mountain plateau
    if (r <= edgeR) {
      let centerMound = 0;
      if (r < 6.8) {
        const t = 1.0 - r / 6.8;
        centerMound = t * t * (3.0 - 2.0 * t) * 0.34;
      }
      // Subtle rocky rise only along the mountain wall base (NOT the cliff edge!)
      const wallBias = this.isMountainWallAngle(angle)
        ? THREE.MathUtils.smoothstep(r, edgeR - 3.4, edgeR) * 0.55
        : -THREE.MathUtils.smoothstep(r, edgeR - 1.8, edgeR) * 0.16;
      const micro =
        (Math.sin(x * 0.21) * Math.cos(z * 0.19) + Math.sin((x - z) * 0.13) * 0.5) * 0.09;
      return centerMound + wallBias + micro;
    }

    // 2. Cliffside causeway & Gingerbread Man Bonfire promontory
    if (this.isOnBonfireLedge(x, z, 0)) {
      const { u } = this._getBonfireLocalCoords(x, z);
      const t = THREE.MathUtils.clamp((u - (this.bonfireEdgeR - 0.6)) / BONFIRE_BRIDGE_LEN, 0, 1);
      const baseDrop = THREE.MathUtils.lerp(-0.08, -0.26, t);
      const micro = Math.sin(x * 0.5 + z * 0.4) * 0.03;
      return baseDrop + micro;
    }

    // 3. Mountain wall side outside plateau: solid ground height (never reachable past mountain barrier)
    if (this.isMountainWallAngle(angle)) {
      return 0.55;
    }

    // 4. Open Cliff Abyss! Drops steeply into the cloud sea so Santa & thrown deers plummet down!
    return ABYSS_FLOOR_Y;
  }

  // Compatible TerrainSystem interface: returns floor height (and climbable boulder top if sampling above)
  getHeightAt(x, z, referenceY = null) {
    const floorY = this.getFloorHeightAt(x, z);
    if (referenceY !== null && floorY > -10) {
      for (const p of this.pillars) {
        const dx = x - p.x;
        const dz = z - p.z;
        if (dx * dx + dz * dz <= (p.radius + 0.28) * (p.radius + 0.28)) {
          if (referenceY >= p.topY - 0.62) {
            return p.topY;
          }
        }
      }
    }
    return floorY;
  }

  getNormalAt(x, z, target = new THREE.Vector3(), referenceY = null) {
    if (referenceY !== null) {
      for (const p of this.pillars) {
        const dx = x - p.x;
        const dz = z - p.z;
        if (dx * dx + dz * dz <= (p.radius + 0.28) * (p.radius + 0.28) && referenceY >= p.topY - 0.62) {
          return target.set(0, 1, 0);
        }
      }
    }
    if (this.getFloorHeightAt(x, z) < -10) {
      return target.set(0, 1, 0);
    }
    const eps = 0.35;
    const hL = this.getFloorHeightAt(x - eps, z);
    const hR = this.getFloorHeightAt(x + eps, z);
    const hD = this.getFloorHeightAt(x, z - eps);
    const hU = this.getFloorHeightAt(x, z + eps);
    if (hL < -10 || hR < -10 || hD < -10 || hU < -10) {
      return target.set(0, 1, 0);
    }
    return target.set(hL - hR, 2.0 * eps, hD - hU).normalize();
  }

  // Differential Arena Collision:
  // - 6 Irregular Boulders: solid for all (top climbable when allowClimbPillarTop = true)
  // - ~190 deg Mountain Wall: SOLID & UNCLIMBABLE/UNJUMPABLE for ALL entities at ANY height!
  // - ~170 deg Open Cliff:
  //     * blockCliff = true (default: Grinch & live AI deers) -> INVISIBLE CLIFF WALL prevents falling!
  //     * blockCliff = false (Santa & thrown deers) -> NO invisible wall; can walk/fly straight off!
  //     * If Santa is already falling below cliff lip (y < -0.85), prevent clipping inward under the summit rock!
  resolveEntityCollision(
    position,
    radius = 0.5,
    velocity = null,
    allowClimbPillarTop = false,
    options = {}
  ) {
    const blockCliff = options.blockCliff ?? true;
    const allowBonfireLedge = options.allowBonfireLedge ?? false;
    const strictPillarHeight = options.strictPillarHeight ?? false;
    let hitWall = false;
    let hitPillar = false;
    let impactNormalX = 0;
    let impactNormalZ = 0;

    // 1. Irregular Mountain Boulders collision (only when near summit height)
    if (position.y > -2.5) {
      for (const p of this.pillars) {
        if (strictPillarHeight) {
          if (position.y >= p.topY + 0.15) continue;
        } else if (allowClimbPillarTop && position.y >= p.topY - 0.52) {
          continue;
        }
        const dx = position.x - p.x;
        const dz = position.z - p.z;
        const minDist = p.radius + radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.001;
          const nx = dx / dist;
          const nz = dz / dist;
          position.x = p.x + nx * minDist;
          position.z = p.z + nz * minDist;
          if (velocity) {
            const vn = velocity.x * nx + velocity.z * nz;
            if (vn < 0) {
              velocity.x -= nx * vn;
              velocity.z -= nz * vn;
            }
          }
          hitPillar = true;
          impactNormalX = nx;
          impactNormalZ = nz;
        }
      }

      // Small collider around the Gingerbread Man Bonfire effigy trunk itself (so Santa walks around, not through it)
      if (allowBonfireLedge) {
        const bdx = position.x - this.bonfirePos.x;
        const bdz = position.z - this.bonfirePos.z;
        const bMin = 0.58 + radius;
        const bDistSq = bdx * bdx + bdz * bdz;
        if (bDistSq < bMin * bMin) {
          const d = Math.sqrt(bDistSq) || 0.001;
          const nx = bdx / d;
          const nz = bdz / d;
          position.x = this.bonfirePos.x + nx * bMin;
          position.z = this.bonfirePos.z + nz * bMin;
        }
      }
    }

    // 2. Perimeter Boundary (Organic Mountain Wall vs Open Cliff)
    const distFromCenter = Math.hypot(position.x, position.z);
    const angle = Math.atan2(position.z, position.x);
    const edgeR = this.getBoundaryRadiusAt(angle);
    const isMountain = this.isMountainWallAngle(angle);

    if (isMountain) {
      // Unclimbable, unjumpable sheer mountain rock wall (blocks at ALL vertical heights!)
      const maxR = edgeR - radius - 0.42;
      if (distFromCenter > maxR && distFromCenter > 0.001) {
        const nx = position.x / distFromCenter;
        const nz = position.z / distFromCenter;
        position.x = nx * maxR;
        position.z = nz * maxR;
        if (velocity) {
          const vn = velocity.x * nx + velocity.z * nz;
          if (vn > 0) {
            velocity.x -= nx * vn;
            velocity.z -= nz * vn;
          }
        }
        hitWall = true;
        impactNormalX = -nx;
        impactNormalZ = -nz;
      }
    } else if (blockCliff) {
      // INVISIBLE CLIFF WALL for Grinch & live AI Reindeer (prevents falling off the precipice!)
      const maxR = edgeR - radius - 0.55;
      if (distFromCenter > maxR && distFromCenter > 0.001) {
        const nx = position.x / distFromCenter;
        const nz = position.z / distFromCenter;
        position.x = nx * maxR;
        position.z = nz * maxR;
        if (velocity) {
          const vn = velocity.x * nx + velocity.z * nz;
          if (vn > 0) {
            velocity.x -= nx * vn;
            velocity.z -= nz * vn;
          }
        }
        hitWall = true;
        impactNormalX = -nx;
        impactNormalZ = -nz;
      }
    } else if (position.y < -0.9) {
      // Santa (or thrown deer) already dropped below the cliff rim -> keep outside vertical cliff face so they don't clip under floor!
      const minAbyssR = edgeR + radius + 0.12;
      const onLedge = allowBonfireLedge && this.isOnBonfireLedge(position.x, position.z, -radius);
      if (!onLedge && distFromCenter < minAbyssR && distFromCenter > 0.001) {
        const nx = position.x / distFromCenter;
        const nz = position.z / distFromCenter;
        position.x = nx * minAbyssR;
        position.z = nz * minAbyssR;
        if (velocity) {
          const vn = velocity.x * nx + velocity.z * nz;
          if (vn < 0) {
            velocity.x -= nx * vn;
            velocity.z -= nz * vn;
          }
        }
      }
    }

    return { hitWall, hitPillar, normalX: impactNormalX, normalZ: impactNormalZ };
  }

  // Check projectile hit against boulders or the ~190 deg mountain wall (open cliff lets shots fly out into sky!)
  checkProjectileCollision(pos, projRadius = 0.2) {
    // 1. Irregular boulders
    for (const p of this.pillars) {
      if (pos.y <= p.topY + projRadius && pos.y >= -1.0) {
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const hitR = p.radius + projRadius;
        if (dx * dx + dz * dz <= hitR * hitR) {
          return { hit: true, kind: 'pillar', normal: new THREE.Vector3(dx, 0, dz).normalize() };
        }
      }
    }

    // 2. Mountain rock wall (~190 deg only; projectiles fly freely over the cliff side!)
    const r = Math.hypot(pos.x, pos.z);
    const a = Math.atan2(pos.z, pos.x);
    const edgeR = this.getBoundaryRadiusAt(a);
    if (this.isMountainWallAngle(a) && r >= edgeR - projRadius - 0.3 && pos.y < 32.0) {
      return {
        hit: true,
        kind: 'wall',
        normal: new THREE.Vector3(-pos.x / (r || 1), 0, -pos.z / (r || 1))
      };
    }

    return { hit: false };
  }

  // Camera collision: respects boulders & ~190 deg mountain wall while freely hanging over the open cliff & Bonfire ledge!
  resolveCameraPosition(origin, desiredPos, outPos = new THREE.Vector3()) {
    outPos.copy(desiredPos);

    // 1. Pull camera in front of any irregular boulder intersecting sightline
    const segX = outPos.x - origin.x;
    const segZ = outPos.z - origin.z;
    const segLenSq = segX * segX + segZ * segZ;
    if (segLenSq > 0.0001) {
      for (const p of this.pillars) {
        if (origin.y > p.topY + 0.5 && outPos.y > p.topY + 0.5) continue;
        const pr = p.radius + 0.42;
        const fx = origin.x - p.x;
        const fz = origin.z - p.z;
        const b = 2 * (fx * segX + fz * segZ);
        const c = fx * fx + fz * fz - pr * pr;
        const disc = b * b - 4 * segLenSq * c;
        if (disc >= 0) {
          const sqrtD = Math.sqrt(disc);
          const t1 = (-b - sqrtD) / (2 * segLenSq);
          if (t1 > 0.05 && t1 < 1.0) {
            const safeT = Math.max(0.18, t1 - 0.06);
            outPos.lerpVectors(origin, desiredPos, safeT);
          }
        }
      }
    }

    // 2. Clamp ONLY against the ~190 deg mountain wall (never clamp on the open cliff side!)
    const cr = Math.hypot(outPos.x, outPos.z);
    const ca = Math.atan2(outPos.z, outPos.x);
    if (this.isMountainWallAngle(ca)) {
      const camMaxR = this.getBoundaryRadiusAt(ca) - 0.85;
      if (cr > camMaxR && outPos.y < 24.0 && cr > 0.001) {
        const s = camMaxR / cr;
        outPos.x *= s;
        outPos.z *= s;
      }
    }

    // 3. Floor clearance only when over solid summit/ledge terrain
    const floorY = this.getFloorHeightAt(outPos.x, outPos.z);
    if (floorY > -10 && outPos.y < floorY + 0.42) {
      outPos.y = floorY + 0.42;
    }

    return outPos;
  }

  // Return spawn point & inward facing direction for one of the 3 carved Mountain Cave Portals
  getGateSpawn(gateIndex = 0) {
    const gate = this.gates[((gateIndex % this.gates.length) + this.gates.length) % this.gates.length];
    return {
      position: gate.spawnPos.clone(),
      inwardDir: gate.inwardDir.clone(),
      angle: gate.angle,
      name: gate.name
    };
  }

  pulseGateGlow(gateIndex) {
    const entry = this.gateGlows[gateIndex % this.gateGlows.length];
    if (entry) {
      entry.flash = 1.0;
    }
  }

  _isSpotClearOfPillars(x, z, clearance = 1.2) {
    for (const p of this.pillars) {
      const dx = x - p.x;
      const dz = z - p.z;
      const minD = p.radius + clearance;
      if (dx * dx + dz * dz < minD * minD) return false;
    }
    return true;
  }

  _finalizeZoneSpawn(x, z, faceTarget = null) {
    const pos = new THREE.Vector3(x, 0, z);
    this.clampInsideMainArena(pos, 1.5);
    this.resolveEntityCollision(pos, 0.85, null, false, { blockCliff: true });
    pos.y = this.getFloorHeightAt(pos.x, pos.z);
    const yaw = faceTarget
      ? Math.atan2(faceTarget.x - pos.x, faceTarget.z - pos.z)
      : Math.atan2(-pos.x, -pos.z);
    return { position: pos, yaw };
  }

  getOuterRingSpawn({ slotIndex = null, slotCount = 1, baseAngle = 0, avoidPos = null, minAvoidDist = 3.2 } = {}) {
    const baseA =
      slotIndex !== null && slotCount > 0
        ? baseAngle + (slotIndex / slotCount) * Math.PI * 2
        : Math.random() * Math.PI * 2;

    let bestX = Math.cos(baseA) * (this.radius * 0.72);
    let bestZ = Math.sin(baseA) * (this.radius * 0.72);
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < 20; attempt++) {
      const angleOffset =
        attempt === 0
          ? (Math.random() - 0.5) * 0.28
          : (Math.random() - 0.5) * (slotIndex !== null ? 1.0 : Math.PI * 2);
      const a = baseA + angleOffset;
      const edgeR = this.getBoundaryRadiusAt(a);
      const innerR = Math.min(edgeR - 4.0, this.radius * 0.56);
      const outerR = Math.max(innerR + 1.0, edgeR - 2.3);
      const r = THREE.MathUtils.lerp(innerR, outerR, Math.random());
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!this._isSpotClearOfPillars(x, z, 1.15)) continue;

      const dAvoid = avoidPos ? Math.hypot(x - avoidPos.x, z - avoidPos.z) : 999;
      if (dAvoid >= minAvoidDist) {
        return this._finalizeZoneSpawn(x, z, avoidPos);
      }
      if (dAvoid > bestScore) {
        bestScore = dAvoid;
        bestX = x;
        bestZ = z;
      }
    }

    return this._finalizeZoneSpawn(bestX, bestZ, avoidPos);
  }

  getMiddleSpawn({ slotIndex = null, slotCount = 1, baseAngle = 0, avoidPos = null, minAvoidDist = 2.8 } = {}) {
    const maxR = Math.max(3.6, Math.min(6.0, this.radius * 0.34));
    const minR = slotCount > 1 ? 2.2 : 0.8;
    const baseA =
      slotIndex !== null && slotCount > 0
        ? baseAngle + (slotIndex / slotCount) * Math.PI * 2
        : Math.random() * Math.PI * 2;

    let bestX = Math.cos(baseA) * Math.max(minR, 3.0);
    let bestZ = Math.sin(baseA) * Math.max(minR, 3.0);
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < 20; attempt++) {
      const a =
        slotIndex !== null && slotCount > 1 && attempt < 6
          ? baseA + (Math.random() - 0.5) * (attempt === 0 ? 0.25 : 0.7)
          : Math.random() * Math.PI * 2;
      const r = THREE.MathUtils.lerp(minR, maxR, Math.sqrt(Math.random()));
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!this._isSpotClearOfPillars(x, z, 1.15)) continue;

      const dAvoid = avoidPos ? Math.hypot(x - avoidPos.x, z - avoidPos.z) : 999;
      if (dAvoid >= minAvoidDist) {
        return this._finalizeZoneSpawn(x, z, avoidPos);
      }
      if (dAvoid > bestScore) {
        bestScore = dAvoid;
        bestX = x;
        bestZ = z;
      }
    }

    return this._finalizeZoneSpawn(bestX, bestZ, avoidPos);
  }

  getRandomArenaSpawn({ avoidPos = null, minAvoidDist = 3.5 } = {}) {
    const minR = 1.6;
    let bestX = this.radius * 0.45;
    let bestZ = 0;
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < 24; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const maxR = Math.max(minR + 2.0, this.getBoundaryRadiusAt(a) - 2.4);
      const r = Math.sqrt(minR * minR + Math.random() * (maxR * maxR - minR * minR));
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!this._isSpotClearOfPillars(x, z, 1.15)) continue;

      const dAvoid = avoidPos ? Math.hypot(x - avoidPos.x, z - avoidPos.z) : 999;
      if (dAvoid >= minAvoidDist) {
        return this._finalizeZoneSpawn(x, z, avoidPos);
      }
      if (dAvoid > bestScore) {
        bestScore = dAvoid;
        bestX = x;
        bestZ = z;
      }
    }

    return this._finalizeZoneSpawn(bestX, bestZ, avoidPos);
  }

  // =========================================================================
  // 3D GEOMETRY BUILDERS — ZIRAKZIGIL MOUNTAIN SUMMIT
  // =========================================================================

  _buildFloorAndCliffSkirt() {
    // 1. Polar radial mesh following getBoundaryRadiusAt(angle) EXACTLY so the snow terminates right at the cliff rim!
    const radialRings = 24;
    const angularSegs = 88;
    const positions = [];
    const uvs = [];
    const indices = [];

    // Center vertex (index 0)
    const cY = this.getFloorHeightAt(0, 0);
    positions.push(0, cY, 0);
    uvs.push(0.5, 0.5);

    for (let ring = 1; ring <= radialRings; ring++) {
      const frac = ring / radialRings;
      for (let seg = 0; seg < angularSegs; seg++) {
        const a = (seg / angularSegs) * Math.PI * 2;
        const r = this.getBoundaryRadiusAt(a) * frac;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const y = this.getFloorHeightAt(x, z);
        positions.push(x, y, z);
        uvs.push(0.5 + x / (this.radius * 2.1), 0.5 + z / (this.radius * 2.1));
      }
    }

    // Center fan
    for (let seg = 0; seg < angularSegs; seg++) {
      const next = (seg + 1) % angularSegs;
      indices.push(0, 1 + next, 1 + seg);
    }
    // Concentric rings
    for (let ring = 1; ring < radialRings; ring++) {
      const rowA = 1 + (ring - 1) * angularSegs;
      const rowB = 1 + ring * angularSegs;
      for (let seg = 0; seg < angularSegs; seg++) {
        const next = (seg + 1) % angularSegs;
        indices.push(rowA + seg, rowA + next, rowB + next);
        indices.push(rowA + seg, rowB + next, rowB + seg);
      }
    }

    const floorGeo = new THREE.BufferGeometry();
    floorGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    floorGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    floorGeo.setIndex(indices);
    floorGeo.computeVertexNormals();

    const floorMesh = new THREE.Mesh(floorGeo, this.matSnow);
    floorMesh.receiveShadow = true;
    this.group.add(floorMesh);

    // 2. Sheer Craggy Mountain Cliff Underside Skirt plunging 32m into the cloud abyss!
    const skirtTiers = [
      { yOff: 0.0, rMult: 1.0, jitter: 0.0 },
      { yOff: -2.2, rMult: 1.02, jitter: 0.55 },
      { yOff: -7.5, rMult: 0.96, jitter: 1.25 },
      { yOff: -16.5, rMult: 1.09, jitter: 2.1 },
      { yOff: -32.0, rMult: 1.32, jitter: 3.2 }
    ];
    const skirtPos = [];
    const skirtUv = [];
    const skirtIdx = [];
    const skirtSegs = 72;

    for (let t = 0; t < skirtTiers.length; t++) {
      const tier = skirtTiers[t];
      for (let s = 0; s <= skirtSegs; s++) {
        const a = (s / skirtSegs) * Math.PI * 2;
        const edgeR = this.getBoundaryRadiusAt(a);
        const crag =
          tier.jitter *
          (Math.sin(a * 7 + t * 2.1) * 0.55 + Math.cos(a * 13 - t * 1.4) * 0.45);
        const r = edgeR * tier.rMult + crag;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const rimY = t === 0 ? this.getFloorHeightAt(Math.cos(a) * (edgeR - 0.1), Math.sin(a) * (edgeR - 0.1)) : tier.yOff;
        skirtPos.push(x, rimY, z);
        skirtUv.push((s / skirtSegs) * 14, t * 1.2);
      }
    }

    const rowStride = skirtSegs + 1;
    for (let t = 0; t < skirtTiers.length - 1; t++) {
      for (let s = 0; s < skirtSegs; s++) {
        const a = t * rowStride + s;
        const b = a + 1;
        const c = (t + 1) * rowStride + s;
        const d = c + 1;
        skirtIdx.push(a, b, d);
        skirtIdx.push(a, d, c);
      }
    }

    const skirtGeo = new THREE.BufferGeometry();
    skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeo.setAttribute('uv', new THREE.Float32BufferAttribute(skirtUv, 2));
    skirtGeo.setIndex(skirtIdx);
    const flatSkirt = skirtGeo.toNonIndexed();
    flatSkirt.computeVertexNormals();
    skirtGeo.dispose();

    const skirtMesh = new THREE.Mesh(flatSkirt, this.matRockDark);
    skirtMesh.receiveShadow = true;
    this.group.add(skirtMesh);

    // 3. Natural jagged cliff-edge rim stones & icicle ledges along the ~170 deg open precipice
    const cliffSegs = 28;
    for (let i = 0; i < cliffSegs; i++) {
      const t = i / (cliffSegs - 1);
      // Span open cliff from +95 deg (measured from -PI/2 => +5 deg) to +175 deg
      const a = THREE.MathUtils.lerp(0.06 * Math.PI, 0.94 * Math.PI, t);
      // Leave clean opening for the Bonfire causeway bridge!
      if (Math.abs(normalizeAngle(a - this.bonfireAngle)) < 0.12) continue;

      const edgeR = this.getBoundaryRadiusAt(a);
      const sx = Math.cos(a) * (edgeR - 0.12);
      const sz = Math.sin(a) * (edgeR - 0.12);
      const sy = this.getFloorHeightAt(sx * 0.96, sz * 0.96);

      // Low jutting cliff lip rock slab (visual cue of precipice, low enough never to snag Santa!)
      const lipGeo = createDeformedBoulderGeometry(200 + i * 3.7, 1.35 + (i % 3) * 0.25, 0.52, 0.85, 1);
      const lip = new THREE.Mesh(lipGeo, i % 4 === 0 ? this.matCliffIce : this.matRock);
      lip.position.set(sx, sy - 0.34, sz);
      lip.rotation.y = -a + (i % 2 === 0 ? 0.2 : -0.25);
      lip.receiveShadow = true;
      this.group.add(lip);
    }
  }

  _buildAncientRuinsFloorDetails() {
    // Weathered broken Gundyr/Zirakzigil ancient stone ring & cracked flagstones peeking from the summit snow
    const centerY = this.getFloorHeightAt(0, 0);

    // Broken partial ancient stone ring segments around center (not a pristine circle — weathered ruins!)
    const ringArcs = [
      { start: 0.15, len: 1.05, rIn: 4.3, rOut: 5.1 },
      { start: 1.75, len: 1.35, rIn: 4.35, rOut: 5.05 },
      { start: 3.55, len: 0.92, rIn: 4.25, rOut: 5.12 },
      { start: 4.88, len: 1.12, rIn: 4.32, rOut: 5.02 }
    ];
    for (const arc of ringArcs) {
      const geo = new THREE.RingGeometry(arc.rIn, arc.rOut, 18, 1, arc.start, arc.len);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, this.matRuinStone);
      m.position.y = centerY - 0.14;
      m.receiveShadow = true;
      this.group.add(m);
    }

    // Center fractured ancient stone medallion (subtle, snow-dusted)
    const centerSlab = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.65, 0.18, 9), this.matRuinStone);
    centerSlab.position.set(0, centerY - 0.04, 0);
    centerSlab.receiveShadow = true;
    this.group.add(centerSlab);

    const runeRing = new THREE.Mesh(new THREE.RingGeometry(1.75, 1.96, 24), this.matGold);
    runeRing.rotation.x = -Math.PI / 2;
    runeRing.position.set(0, centerY + 0.06, 0);
    this.group.add(runeRing);

    // Scattered cracked ancient flagstones embedded flush across the arena snow
    const slabs = [
      { x: -3.2, z: 3.6, w: 2.4, d: 1.7, rot: 0.42 },
      { x: 4.6, z: 2.2, w: 2.1, d: 1.9, rot: -0.35 },
      { x: -5.4, z: -2.8, w: 2.8, d: 1.6, rot: 0.88 },
      { x: 2.8, z: -6.2, w: 2.5, d: 1.8, rot: 0.18 },
      { x: 7.4, z: 6.4, w: 2.3, d: 1.5, rot: -0.62 },
      { x: -1.8, z: 9.2, w: 2.6, d: 1.7, rot: 0.25 },
      { x: -7.8, z: 5.4, w: 2.2, d: 1.6, rot: -0.95 },
      { x: 8.6, z: -3.4, w: 2.4, d: 1.8, rot: 0.55 }
    ];
    for (const s of slabs) {
      const sy = this.getFloorHeightAt(s.x, s.z);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.16, s.d), this.matRuinStone);
      slab.position.set(s.x, sy - 0.04, s.z);
      slab.rotation.set((Math.random() - 0.5) * 0.04, s.rot, (Math.random() - 0.5) * 0.04);
      slab.receiveShadow = true;
      this.group.add(slab);
    }

    // Two weathered broken ancient ruin arch stubs flanking the mountain ridge (pure atmosphere!)
    const ruinStubs = [
      { angle: -Math.PI * 0.16, leanZ: 0.14, h: 4.8 },
      { angle: -Math.PI * 0.84, leanZ: -0.18, h: 5.2 }
    ];
    for (const stub of ruinStubs) {
      const r = this.getBoundaryRadiusAt(stub.angle) + 0.5;
      const rx = Math.cos(stub.angle) * r;
      const rz = Math.sin(stub.angle) * r;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.82, stub.h, 7), this.matRuinStone);
      col.position.set(rx, stub.h * 0.5 - 0.2, rz);
      col.rotation.set(0.08, stub.angle, stub.leanZ);
      col.castShadow = true;
      col.receiveShadow = true;
      this.group.add(col);
    }
  }

  _buildMountainWallAndCaveGates() {
    // 3 Carved Mountain Cave Spawn Gates along the ~190 deg North/Northwest/Northeast rock wall!
    const gateDefs = [
      { name: 'KUZEY ZİRVE GEÇİDİ', angle: -Math.PI / 2 },
      { name: 'BATI MAĞARA YARIĞI', angle: -Math.PI * 0.80 },
      { name: 'DOĞU BUZUL GEÇİDİ', angle: -Math.PI * 0.20 }
    ];

    // 1. Towering Jagged Unclimbable Mountain Wall Crags (~190 degrees: -185 deg to +5 deg)
    const wallCragCount = 34;
    for (let i = 0; i < wallCragCount; i++) {
      const t = i / (wallCragCount - 1);
      const a = MOUNTAIN_WALL_CENTER - MOUNTAIN_WALL_HALF_SPAN + t * (MOUNTAIN_WALL_HALF_SPAN * 2);

      // Leave clear cave doorway widths for the 3 spawn portals, while placing huge peaks ABOVE them!
      let nearGate = false;
      for (const g of gateDefs) {
        if (Math.abs(normalizeAngle(a - g.angle)) < 0.14) {
          nearGate = true;
          break;
        }
      }

      const edgeR = this.getBoundaryRadiusAt(a);
      // Taper towering peak height slightly right at the cliff transition tips, massive in the center!
      const centerWeight = Math.sin(t * Math.PI);
      const baseH = 9.5 + centerWeight * 14.5 + ((i * 7) % 5) * 1.4;
      const radW = 2.6 + (i % 3) * 0.65;
      const radD = 2.4 + ((i + 1) % 3) * 0.6;

      if (!nearGate) {
        const cragGeo = createDeformedBoulderGeometry(10 + i * 2.9, radW, baseH * 0.58, radD, 2);
        const crag = new THREE.Mesh(cragGeo, i % 3 === 0 ? this.matRock : this.matRockDark);
        const cx = Math.cos(a) * (edgeR + 1.85);
        const cz = Math.sin(a) * (edgeR + 1.85);
        crag.position.set(cx, baseH * 0.42 - 1.2, cz);
        crag.rotation.y = -a + (i % 2 === 0 ? 0.3 : -0.3);
        crag.castShadow = true;
        crag.receiveShadow = true;
        this.group.add(crag);

        // Snow ledge cap on top of each mountain crag
        const snowGeo = createSnowCapGeometry(10 + i * 2.9, radW * 0.95, baseH * 0.56, radD * 0.95);
        const snowCap = new THREE.Mesh(snowGeo, this.matSnowCap);
        snowCap.position.copy(crag.position);
        snowCap.rotation.copy(crag.rotation);
        snowCap.receiveShadow = true;
        this.group.add(snowCap);
      }

      // Secondary towering back-ridge mountain spires rising high behind the entire crescent wall (unmistakable Zirakzigil wall!)
      if (i % 2 === 0) {
        const spireH = 17.0 + centerWeight * 19.0 + ((i * 11) % 6) * 2.0;
        const spireGeo = createDeformedBoulderGeometry(75 + i * 4.1, 4.4, spireH * 0.62, 4.0, 2);
        const spire = new THREE.Mesh(spireGeo, this.matRockDark);
        spire.position.set(
          Math.cos(a) * (edgeR + 6.4),
          spireH * 0.44 - 2.0,
          Math.sin(a) * (edgeR + 6.4)
        );
        spire.rotation.y = -a;
        this.group.add(spire);

        const spireSnow = new THREE.Mesh(
          createSnowCapGeometry(75 + i * 4.1, 4.2, spireH * 0.60, 3.8),
          this.matSnowCap
        );
        spireSnow.position.copy(spire.position);
        spireSnow.rotation.copy(spire.rotation);
        this.group.add(spireSnow);
      }
    }

    // 2. Build the 3 Carved Ancient Mountain Cave Spawn Portals
    for (let gi = 0; gi < gateDefs.length; gi++) {
      const g = gateDefs[gi];
      const edgeR = this.getBoundaryRadiusAt(g.angle);
      const gx = Math.cos(g.angle) * (edgeR + 0.6);
      const gz = Math.sin(g.angle) * (edgeR + 0.6);
      const gy = this.getFloorHeightAt(Math.cos(g.angle) * (edgeR - 0.4), Math.sin(g.angle) * (edgeR - 0.4));

      const gateGroup = new THREE.Group();
      gateGroup.position.set(gx, gy, gz);
      gateGroup.rotation.y = -g.angle - Math.PI / 2;

      // Craggy carved rock pillars flanking the cave mouth
      for (const side of [-1, 1]) {
        const pierGeo = createDeformedBoulderGeometry(300 + gi * 17 + side * 5, 1.35, 3.6, 1.45, 2);
        const pier = new THREE.Mesh(pierGeo, this.matRock);
        pier.position.set(side * 3.15, 2.9, 0.2);
        pier.castShadow = true;
        pier.receiveShadow = true;
        gateGroup.add(pier);

        // Weathered iron brazier torch on each cave entrance
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6), this.matIron);
        stand.position.set(side * 2.65, 1.1, 1.25);
        gateGroup.add(stand);

        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.22, 0.38, 7), this.matIron);
        bowl.position.set(side * 2.65, 2.25, 1.25);
        gateGroup.add(bowl);

        const coals = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), this.matEmberCoal);
        coals.position.set(side * 2.65, 2.42, 1.25);
        coals.scale.set(1.1, 0.55, 1.1);
        gateGroup.add(coals);

        this._attachLayeredFlame(
          gateGroup,
          new THREE.Vector3(side * 2.65, 2.48, 1.25),
          1.12,
          gi * 2.1 + side * 1.3
        );
      }

      // Massive overhanging crag arch above cave mouth
      const lintelGeo = createDeformedBoulderGeometry(350 + gi * 13, 4.8, 2.1, 2.2, 2);
      const lintel = new THREE.Mesh(lintelGeo, this.matRockDark);
      lintel.position.set(0, 6.4, -0.3);
      lintel.castShadow = true;
      gateGroup.add(lintel);

      const lintelSnow = new THREE.Mesh(
        createSnowCapGeometry(350 + gi * 13, 4.6, 2.0, 2.1),
        this.matSnowCap
      );
      lintelSnow.position.copy(lintel.position);
      gateGroup.add(lintelSnow);

      // Dark abyssal cavern interior + subtle glowing spawn portal mist
      const caveBack = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 5.4, 0.6),
        new THREE.MeshBasicMaterial({ color: 0x050912 })
      );
      caveBack.position.set(0, 2.6, -1.6);
      gateGroup.add(caveBack);

      const mistMat = new THREE.MeshBasicMaterial({
        color: 0x4ef5b8, // Aurora emerald-teal spawn mist pulse!
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mistPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 4.9), mistMat);
      mistPlane.position.set(0, 2.5, -0.6);
      gateGroup.add(mistPlane);
      this.gateGlows.push({ mat: mistMat, flash: 0 });

      this.group.add(gateGroup);

      // Register spawn point just inside the arena in front of this mountain cave portal
      const spawnR = edgeR - 2.2;
      const sx = Math.cos(g.angle) * spawnR;
      const sz = Math.sin(g.angle) * spawnR;
      this.gates.push({
        name: g.name,
        angle: g.angle,
        spawnPos: new THREE.Vector3(sx, this.getFloorHeightAt(sx, sz), sz),
        inwardDir: new THREE.Vector3(-Math.cos(g.angle), 0, -Math.sin(g.angle)).normalize()
      });
    }
  }

  // Multi-layered Souls torch flame (outer amber tongue + mid flame + bright core + additive glow halo)
  _attachLayeredFlame(parent, localPos, scale = 1.0, phase = 0) {
    const flameRoot = new THREE.Group();
    flameRoot.position.copy(localPos);

    const outerGeo = new THREE.ConeGeometry(0.24 * scale, 0.84 * scale, 7);
    outerGeo.translate(0, 0.38 * scale, 0);
    const outerMesh = new THREE.Mesh(
      outerGeo,
      new THREE.MeshBasicMaterial({
        color: 0xff6214,
        transparent: true,
        opacity: 0.88,
        depthWrite: false
      })
    );
    flameRoot.add(outerMesh);

    const midGeo = new THREE.ConeGeometry(0.17 * scale, 0.64 * scale, 6);
    midGeo.translate(0, 0.29 * scale, 0);
    const midMesh = new THREE.Mesh(
      midGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffa62e,
        transparent: true,
        opacity: 0.94,
        depthWrite: false
      })
    );
    midMesh.rotation.y = 0.55;
    flameRoot.add(midMesh);

    const coreGeo = new THREE.ConeGeometry(0.095 * scale, 0.42 * scale, 6);
    coreGeo.translate(0, 0.20 * scale, 0);
    const coreMesh = new THREE.Mesh(
      coreGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfff2b2,
        transparent: true,
        opacity: 0.98
      })
    );
    flameRoot.add(coreMesh);

    const haloMat = new THREE.SpriteMaterial({
      map: this.fireGlowTex,
      color: 0xffb35c,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(0, 0.36 * scale, 0);
    const baseHaloScale = 2.65 * scale;
    halo.scale.setScalar(baseHaloScale);
    flameRoot.add(halo);

    parent.add(flameRoot);

    this.flameMeshes.push({
      group: flameRoot,
      outer: outerMesh,
      mid: midMesh,
      core: coreMesh,
      phase,
      baseScale: scale
    });
    this.flameHalos.push({
      sprite: halo,
      mat: haloMat,
      baseScale: baseHaloScale,
      baseOpacity: 0.78,
      phase
    });

    return flameRoot;
  }

  _buildMountainWallTorches() {
    // 10 Angled Wall-Mounted Sconce Torches (Aplik Tarzı) driven directly into the ~190 deg mountain rock crags
    // Spaced cleanly between & outside the 3 carved cave entrances (-0.80 PI, -0.50 PI, -0.20 PI)
    const sconceDefs = [
      { angle: -0.985 * Math.PI, height: 2.85, tilt: 0.62, scale: 1.16 },
      { angle: -0.895 * Math.PI, height: 3.45, tilt: 0.56, scale: 1.18 },
      { angle: -0.715 * Math.PI, height: 3.05, tilt: 0.60, scale: 1.16 },
      { angle: -0.645 * Math.PI, height: 3.75, tilt: 0.54, scale: 1.22 },
      { angle: -0.575 * Math.PI, height: 2.95, tilt: 0.62, scale: 1.15 },
      { angle: -0.425 * Math.PI, height: 2.95, tilt: 0.60, scale: 1.15 },
      { angle: -0.355 * Math.PI, height: 3.70, tilt: 0.54, scale: 1.22 },
      { angle: -0.285 * Math.PI, height: 3.10, tilt: 0.62, scale: 1.16 },
      { angle: -0.105 * Math.PI, height: 3.40, tilt: 0.58, scale: 1.18 },
      { angle: -0.015 * Math.PI, height: 2.80, tilt: 0.62, scale: 1.16 }
    ];

    const ringGeo = new THREE.TorusGeometry(0.115, 0.026, 6, 12);
    const prongGeo = new THREE.BoxGeometry(0.032, 0.34, 0.032);

    for (let i = 0; i < sconceDefs.length; i++) {
      const def = sconceDefs[i];
      const edgeR = this.getBoundaryRadiusAt(def.angle);
      const wallR = edgeR - 0.08;
      const wx = Math.cos(def.angle) * wallR;
      const wz = Math.sin(def.angle) * wallR;
      const floorY = this.getFloorHeightAt(
        Math.cos(def.angle) * (edgeR - 0.6),
        Math.sin(def.angle) * (edgeR - 0.6)
      );
      const wy = floorY + def.height;

      // Local +Z points strictly INWARD toward arena center (0, wy, 0)
      const sconceGroup = new THREE.Group();
      sconceGroup.position.set(wx, wy, wz);
      sconceGroup.rotation.y = Math.atan2(-Math.cos(def.angle), -Math.sin(def.angle));

      // Craggy stone rock-socket outcrop so the wall mount always seats solidly into rock
      const rockBoss = new THREE.Mesh(
        createDeformedBoulderGeometry(720 + i * 7.3, 0.72, 0.85, 0.68, 1),
        i % 2 === 0 ? this.matRock : this.matRockDark
      );
      rockBoss.position.set(0, -0.08, -0.34);
      rockBoss.receiveShadow = true;
      sconceGroup.add(rockBoss);

      // Forged iron backplate & driven rock pitons
      const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.76, 0.09), this.matIron);
      backPlate.position.set(0, -0.02, 0.06);
      sconceGroup.add(backPlate);

      const upperStrut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.36), this.matIron);
      upperStrut.position.set(0, 0.24, 0.22);
      sconceGroup.add(upperStrut);

      const lowerStrut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.24), this.matIron);
      lowerStrut.position.set(0, -0.22, 0.16);
      sconceGroup.add(lowerStrut);

      // Angled wooden & wrought-iron torch jutting inward into the arena
      const torchPivot = new THREE.Group();
      torchPivot.position.set(0, -0.26, 0.24);
      torchPivot.rotation.x = def.tilt; // Positive X tilts local +Y forward along +Z (inward!)

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.082, 0.052, 1.56, 7),
        this.matCharredWood
      );
      shaft.position.y = 0.76;
      shaft.castShadow = true;
      torchPivot.add(shaft);

      // Wrought-iron clamping collars along the shaft
      for (const bandY of [0.34, 0.86, 1.34]) {
        const collar = new THREE.Mesh(ringGeo, this.matIron);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = bandY;
        torchPivot.add(collar);
      }

      // Flared iron fire-basket & 4 wrought prongs cradling glowing coals
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.23, 0.11, 0.30, 7),
        this.matIron
      );
      cup.position.y = 1.52;
      torchPivot.add(cup);

      for (let p = 0; p < 4; p++) {
        const pa = (p / 4) * Math.PI * 2 + Math.PI / 4;
        const prong = new THREE.Mesh(prongGeo, this.matIron);
        prong.position.set(Math.cos(pa) * 0.21, 1.72, Math.sin(pa) * 0.21);
        prong.rotation.z = -Math.cos(pa) * 0.18;
        prong.rotation.x = Math.sin(pa) * 0.18;
        torchPivot.add(prong);
      }

      const coals = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), this.matEmberCoal);
      coals.position.y = 1.66;
      torchPivot.add(coals);

      // Counter-rotate flame root so flames rise vertically straight toward the sky!
      const uprightFlameMount = new THREE.Group();
      uprightFlameMount.position.set(0, 1.70, 0);
      uprightFlameMount.rotation.x = -def.tilt;
      this._attachLayeredFlame(uprightFlameMount, new THREE.Vector3(0, 0, 0), def.scale, i * 1.67 + 0.4);
      torchPivot.add(uprightFlameMount);

      sconceGroup.add(torchPivot);
      this.group.add(sconceGroup);
    }

    // Bake exact world positions of ALL flames (6 cave braziers + 10 wall sconces) for embers
    this.group.updateMatrixWorld(true);
    const tmpPos = new THREE.Vector3();
    for (const fm of this.flameMeshes) {
      fm.group.getWorldPosition(tmpPos);
      this.torchFlameAnchors.push(tmpPos.clone());
    }

    // Build 7 evenly-spaced high-contrast PointLight specs across the ~190 deg mountain arc
    // (4 wall-sconce cluster lights + 3 carved cave mouth lights = seamless Souls firelight coverage!)
    const lightDefs = [
      { angle: -0.94 * Math.PI, height: 3.7, inward: 1.55, color: 0xff7820, intensity: 112, distance: 34, decay: 1.42 },
      { angle: -0.80 * Math.PI, height: 3.6, inward: 1.45, color: 0xff8c30, intensity: 96, distance: 32, decay: 1.42 },
      { angle: -0.645 * Math.PI, height: 4.1, inward: 1.65, color: 0xff7820, intensity: 122, distance: 35, decay: 1.40 },
      { angle: -0.50 * Math.PI, height: 3.8, inward: 1.50, color: 0xff8e34, intensity: 102, distance: 33, decay: 1.42 },
      { angle: -0.355 * Math.PI, height: 4.0, inward: 1.65, color: 0xff7820, intensity: 122, distance: 35, decay: 1.40 },
      { angle: -0.20 * Math.PI, height: 3.6, inward: 1.45, color: 0xff8c30, intensity: 96, distance: 32, decay: 1.42 },
      { angle: -0.06 * Math.PI, height: 3.6, inward: 1.55, color: 0xff7820, intensity: 112, distance: 34, decay: 1.42 }
    ];

    for (let i = 0; i < lightDefs.length; i++) {
      const ld = lightDefs[i];
      const edgeR = this.getBoundaryRadiusAt(ld.angle);
      const r = edgeR - ld.inward;
      const x = Math.cos(ld.angle) * r;
      const z = Math.sin(ld.angle) * r;
      const y = this.getFloorHeightAt(x, z) + ld.height;
      this.torchLightSpecs.push({
        position: new THREE.Vector3(x, y, z),
        color: ld.color,
        intensity: ld.intensity,
        distance: ld.distance,
        decay: ld.decay,
        phase: i * 1.85 + 0.3
      });
    }
  }

  _buildTorchEmbers() {
    if (this.torchFlameAnchors.length === 0) return;

    const embersPerTorch = 10;
    const totalEmbers = this.torchFlameAnchors.length * embersPerTorch;
    const positions = new Float32Array(totalEmbers * 3);
    const colors = new Float32Array(totalEmbers * 3);

    for (let t = 0; t < this.torchFlameAnchors.length; t++) {
      const anchor = this.torchFlameAnchors[t];
      for (let e = 0; e < embersPerTorch; e++) {
        const idx = t * embersPerTorch + e;
        const maxAge = 1.35 + Math.random() * 1.45;
        const age = Math.random() * maxAge;
        this.emberData.push({
          anchor,
          age,
          maxAge,
          speedY: 1.35 + Math.random() * 1.45,
          swirlPhase: Math.random() * Math.PI * 2,
          swirlFreq: 2.2 + Math.random() * 2.4,
          swirlAmp: 0.22 + Math.random() * 0.36,
          driftX: (Math.random() - 0.5) * 0.48 + 0.14,
          driftZ: (Math.random() - 0.5) * 0.48 + 0.18
        });

        positions[idx * 3] = anchor.x;
        positions[idx * 3 + 1] = anchor.y;
        positions[idx * 3 + 2] = anchor.z;
        colors[idx * 3] = 1.0;
        colors[idx * 3 + 1] = 0.65;
        colors[idx * 3 + 2] = 0.15;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.emberMat = new THREE.PointsMaterial({
      size: 0.22,
      map: this.emberTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true
    });

    this.emberPoints = new THREE.Points(geo, this.emberMat);
    this.emberPoints.frustumCulled = false;
    this.group.add(this.emberPoints);
  }

  getTorchLightSpecs() {
    return this.torchLightSpecs;
  }

  setTorchIntensity(intensity) {
    this.torchIntensity = THREE.MathUtils.clamp(intensity, 0, 2.5);
    if (this.matEmberCoal) {
      this.matEmberCoal.emissiveIntensity = 0.35 + 1.75 * this.torchIntensity;
    }
    if (this.emberMat) {
      this.emberMat.opacity = Math.min(1.0, 0.92 * Math.min(1.2, this.torchIntensity));
    }
    if (this.emberPoints) {
      this.emberPoints.visible = this.torchIntensity > 0.03;
    }
  }

  _buildIrregularBoulders() {
    // 6 organically placed deformed snow-capped mountain boulders (replacing the 4 uniform Colosseum pillars!)
    // Varied shapes, sizes, heights, and jagged alpine profiles — keeping center, caves, and Bonfire causeway clean!
    const boulderSpecs = [
      { x: -8.8, z: -5.6, rx: 1.85, ry: 2.05, rz: 1.55, colR: 1.72, topH: 3.55, rotY: 0.4, seed: 11 },
      { x: 9.2, z: -5.2, rx: 1.65, ry: 2.25, rz: 1.45, colR: 1.58, topH: 3.95, rotY: 1.8, seed: 23 },
      { x: -10.4, z: 3.4, rx: 1.55, ry: 1.55, rz: 1.35, colR: 1.45, topH: 2.65, rotY: 2.6, seed: 37 },
      { x: 7.4, z: 1.2, rx: 1.42, ry: 1.35, rz: 1.62, colR: 1.48, topH: 2.25, rotY: 0.95, seed: 51 },
      { x: -3.4, z: 10.6, rx: 1.50, ry: 1.12, rz: 1.25, colR: 1.35, topH: 1.85, rotY: 1.2, seed: 67 },
      { x: 1.6, z: -10.8, rx: 1.72, ry: 1.75, rz: 1.42, colR: 1.55, topH: 3.05, rotY: 3.4, seed: 83 }
    ];

    for (let i = 0; i < boulderSpecs.length; i++) {
      const b = boulderSpecs[i];
      const baseY = this.getFloorHeightAt(b.x, b.z);
      const bGroup = new THREE.Group();
      bGroup.position.set(b.x, baseY, b.z);
      bGroup.rotation.y = b.rotY;

      // Primary craggy boulder body
      const rockGeo = createDeformedBoulderGeometry(b.seed, b.rx, b.ry, b.rz, 2);
      const rockMesh = new THREE.Mesh(rockGeo, i % 2 === 0 ? this.matRock : this.matRockDark);
      rockMesh.position.y = b.ry * 0.72;
      rockMesh.castShadow = true;
      rockMesh.receiveShadow = true;
      bGroup.add(rockMesh);

      // Snow crust clinging to upper slopes
      const capGeo = createSnowCapGeometry(b.seed, b.rx * 0.98, b.ry * 0.96, b.rz * 0.98);
      const capMesh = new THREE.Mesh(capGeo, this.matSnowCap);
      capMesh.position.y = b.ry * 0.73;
      capMesh.receiveShadow = true;
      bGroup.add(capMesh);

      // Secondary wedged companion rock shard at base for extra asymmetric organic silhouette
      const shardGeo = createDeformedBoulderGeometry(b.seed + 9, b.rx * 0.48, b.ry * 0.42, b.rz * 0.48, 1);
      const shard = new THREE.Mesh(shardGeo, i % 3 === 0 ? this.matCliffIce : this.matRockDark);
      shard.position.set(b.rx * 0.62, b.ry * 0.25, -b.rz * 0.35);
      shard.rotation.set(0.18, 0.8, -0.22);
      shard.castShadow = true;
      shard.receiveShadow = true;
      bGroup.add(shard);

      this.group.add(bGroup);

      this.pillars.push({
        x: b.x,
        z: b.z,
        radius: b.colR,
        baseY,
        topY: baseY + b.topH
      });
    }
  }

  _buildBonfireCliffOutcropAndGingerbreadShrine() {
    // External cliffside promontory (falez çıkıntı) connected via a snowy rock bridge on the Southeast cliff!
    const ledgeGroup = new THREE.Group();
    const dirX = this.bonfireDirX;
    const dirZ = this.bonfireDirZ;

    // 1. Narrow Snowy Stone Causeway (Bridge) bridging cliff rim -> Bonfire promontory
    const bridgeCenterDist = this.bonfireEdgeR + BONFIRE_BRIDGE_LEN * 0.5 - 0.8;
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(dirX * bridgeCenterDist, -0.18, dirZ * bridgeCenterDist);
    bridgeGroup.rotation.y = -this.bonfireAngle + Math.PI / 2;

    const bridgeSlab = new THREE.Mesh(
      new THREE.BoxGeometry(BONFIRE_BRIDGE_HALF_W * 2.0, 0.55, BONFIRE_BRIDGE_LEN + 2.2),
      this.matRuinStone
    );
    bridgeSlab.position.y = -0.28;
    bridgeSlab.castShadow = true;
    bridgeSlab.receiveShadow = true;
    bridgeGroup.add(bridgeSlab);

    const bridgeSnow = new THREE.Mesh(
      new THREE.BoxGeometry(BONFIRE_BRIDGE_HALF_W * 1.84, 0.08, BONFIRE_BRIDGE_LEN + 2.1),
      this.matSnowCap
    );
    bridgeSnow.position.y = 0.02;
    bridgeSnow.receiveShadow = true;
    bridgeGroup.add(bridgeSnow);

    // Jagged rocky bridge underside tapering into the abyss
    const bridgeUnder = new THREE.Mesh(
      createDeformedBoulderGeometry(501, BONFIRE_BRIDGE_HALF_W * 1.15, 2.8, BONFIRE_BRIDGE_LEN * 0.55, 1),
      this.matRockDark
    );
    bridgeUnder.position.y = -2.4;
    bridgeGroup.add(bridgeUnder);

    // Low weathered guide stones flanking the bridge entry so Santa immediately spots the Site of Grace path!
    for (const side of [-1, 1]) {
      const marker = new THREE.Mesh(
        createDeformedBoulderGeometry(510 + side * 3, 0.36, 0.72, 0.36, 1),
        this.matRuinStone
      );
      marker.position.set(side * (BONFIRE_BRIDGE_HALF_W + 0.12), 0.32, -BONFIRE_BRIDGE_LEN * 0.44);
      marker.castShadow = true;
      bridgeGroup.add(marker);

      // Soft warm cream lantern orb on bridge entry stones
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff3d4 })
      );
      bead.position.set(side * (BONFIRE_BRIDGE_HALF_W + 0.12), 0.92, -BONFIRE_BRIDGE_LEN * 0.44);
      bridgeGroup.add(bead);
    }

    ledgeGroup.add(bridgeGroup);

    // 2. Cliffside Promontory Outcrop (Circular rocky spire jutting dramatically over the abyss!)
    const padGroup = new THREE.Group();
    padGroup.position.copy(this.bonfirePadCenter);

    const padTop = new THREE.Mesh(
      new THREE.CylinderGeometry(BONFIRE_PAD_RADIUS, BONFIRE_PAD_RADIUS * 0.92, 0.55, 18),
      this.matRock
    );
    padTop.position.y = -0.28;
    padTop.castShadow = true;
    padTop.receiveShadow = true;
    padGroup.add(padTop);

    const padSnow = new THREE.Mesh(
      new THREE.CylinderGeometry(BONFIRE_PAD_RADIUS * 0.95, BONFIRE_PAD_RADIUS * 0.98, 0.08, 18),
      this.matSnow
    );
    padSnow.position.y = 0.0;
    padSnow.receiveShadow = true;
    padGroup.add(padSnow);

    // Deep inverted rocky pinnacle cone plunging down from the falez promontory into the clouds!
    const pinnacle = new THREE.Mesh(
      new THREE.ConeGeometry(BONFIRE_PAD_RADIUS * 1.04, 18.0, 12),
      this.matRockDark
    );
    pinnacle.rotation.x = Math.PI;
    pinnacle.position.y = -9.4;
    padGroup.add(pinnacle);

    ledgeGroup.add(padGroup);

    // 3. KURABİYE ADAM "SITE OF GRACE" BONFIRE SHRINE!
    const shrine = new THREE.Group();
    shrine.position.copy(this.bonfirePos);
    shrine.rotation.y = -this.bonfireAngle - Math.PI / 2;

    // Ancient stone bonfire ring + shimmering creamy MILK pool at base!
    const milkPoolMat = new THREE.MeshStandardMaterial({
      color: 0xfffcf2,
      emissive: 0xfff1d6,
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.05
    });
    this.bonfireMilkPoolMat = milkPoolMat;
    this.bonfireMilkPool = new THREE.Mesh(new THREE.CircleGeometry(1.18, 24), milkPoolMat);
    this.bonfireMilkPool.rotation.x = -Math.PI / 2;
    this.bonfireMilkPool.position.y = 0.055;
    shrine.add(this.bonfireMilkPool);

    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const st = new THREE.Mesh(
        createDeformedBoulderGeometry(600 + k * 2, 0.26, 0.18, 0.22, 1),
        this.matRuinStone
      );
      st.position.set(Math.cos(a) * 1.24, 0.12, Math.sin(a) * 1.24);
      st.rotation.y = a;
      shrine.add(st);
    }

    // Sculpted 3D GINGERBREAD MAN (Kurabiye Adam) planted like a coiled Site of Grace effigy!
    const cookieGroup = new THREE.Group();
    cookieGroup.position.set(0, 0.12, 0);
    cookieGroup.rotation.z = -0.07; // Subtle iconic bonfire-sword tilt!

    const matCookie = new THREE.MeshStandardMaterial({
      color: 0xa8642c,
      emissive: 0x3b1c06,
      emissiveIntensity: 0.28,
      roughness: 0.78,
      metalness: 0.04
    });
    const matIcing = new THREE.MeshStandardMaterial({
      color: 0xfffdf8,
      emissive: 0xfff2d6,
      emissiveIntensity: 0.55,
      roughness: 0.35
    });
    const matGumRed = new THREE.MeshStandardMaterial({
      color: 0xe62438,
      emissive: 0x6b0c16,
      emissiveIntensity: 0.4,
      roughness: 0.35
    });
    const matGumGreen = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x0b5224,
      emissiveIntensity: 0.4,
      roughness: 0.35
    });

    // Legs
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.28, 6, 10), matCookie);
      leg.position.set(side * 0.17, 0.22, 0);
      leg.rotation.z = side * 0.14;
      leg.scale.set(1, 1, 0.52);
      leg.castShadow = true;
      cookieGroup.add(leg);

      // Ankle icing cuff
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.022, 6, 12), matIcing);
      cuff.position.set(side * 0.20, 0.14, 0);
      cuff.rotation.x = Math.PI / 2;
      cuff.scale.set(1, 0.58, 1);
      cookieGroup.add(cuff);
    }

    // Torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.36, 8, 12), matCookie);
    torso.position.set(0, 0.66, 0);
    torso.scale.set(1.05, 1.0, 0.46);
    torso.castShadow = true;
    cookieGroup.add(torso);

    // Outstretched welcoming arms
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.30, 6, 10), matCookie);
      arm.position.set(side * 0.38, 0.78, 0);
      arm.rotation.z = side * 1.18;
      arm.scale.set(1, 1, 0.50);
      arm.castShadow = true;
      cookieGroup.add(arm);

      const wrist = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.02, 6, 12), matIcing);
      wrist.position.set(side * 0.46, 0.81, 0);
      wrist.rotation.y = Math.PI / 2;
      wrist.scale.set(0.58, 1, 1);
      cookieGroup.add(wrist);
    }

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), matCookie);
    head.position.set(0, 1.14, 0);
    head.scale.set(1.0, 0.96, 0.48);
    head.castShadow = true;
    cookieGroup.add(head);

    // Icing eyes, cheerful smile, bowtie & gumdrop buttons (visible on BOTH front & back!)
    for (const faceZ of [0.125, -0.125]) {
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), matIcing);
        eye.position.set(side * 0.085, 1.18, faceZ);
        cookieGroup.add(eye);
      }
      const smile = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.017, 6, 12, Math.PI), matIcing);
      smile.position.set(0, 1.10, faceZ);
      smile.rotation.z = Math.PI;
      cookieGroup.add(smile);

      const btn1 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), matGumRed);
      btn1.position.set(0, 0.76, faceZ);
      cookieGroup.add(btn1);

      const btn2 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), matGumGreen);
      btn2.position.set(0, 0.58, faceZ);
      cookieGroup.add(btn2);
    }

    // Little golden Site-of-Grace halo crown floating above Gingerbread Man's head!
    this.bonfireHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.028, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xfff5d4 })
    );
    this.bonfireHalo.rotation.x = Math.PI / 2;
    this.bonfireHalo.position.set(0, 1.54, 0);
    cookieGroup.add(this.bonfireHalo);

    shrine.add(cookieGroup);
    this.bonfireCookieGroup = cookieGroup;

    // Swirling Creamy Milk Grace Light Ribbons & Floating Milk Droplet Motes!
    this.bonfireRibbonMat = new THREE.MeshBasicMaterial({
      color: 0xfffaf0,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22 + r * 0.16, 0.65 + r * 0.14, 2.2 + r * 0.45, 10, 1, true),
        this.bonfireRibbonMat
      );
      rib.position.y = 1.15 + r * 0.25;
      shrine.add(rib);
      this.bonfireRibbons.push({ mesh: rib, speed: (r % 2 === 0 ? 1 : -1) * (1.1 + r * 0.45), baseScale: 1.0 });
    }

    const moteGeo = new THREE.SphereGeometry(0.055, 6, 5);
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0xfffdf5,
      transparent: true,
      opacity: 0.88
    });
    for (let m = 0; m < 16; m++) {
      const mote = new THREE.Mesh(moteGeo, moteMat);
      shrine.add(mote);
      this.bonfireMotes.push({
        mesh: mote,
        angle: (m / 16) * Math.PI * 2,
        radius: 0.35 + (m % 4) * 0.24,
        speed: 0.6 + (m % 5) * 0.22,
        phase: (m / 16) * 3.0
      });
    }

    // Warm creamy-gold beacon PointLight lighting up the cliffside Gingerbread Man Site of Grace!
    this.bonfireLight = new THREE.PointLight(0xfff1d2, 26, 20, 1.45);
    this.bonfireLight.position.set(0, 1.85, 0);
    shrine.add(this.bonfireLight);

    ledgeGroup.add(shrine);
    this.group.add(ledgeGroup);
  }

  update(elapsedTime, dt = 0.016) {
    // 1. Animate layered mountain wall sconce flames, cave brazier flames & glow halos
    const tVis = THREE.MathUtils.clamp(this.torchIntensity, 0, 2.5);
    const flameAmp = tVis <= 0.02 ? 0.001 : 0.62 + 0.38 * Math.min(1.65, tVis);

    for (const f of this.flameMeshes) {
      const flick1 = Math.sin(elapsedTime * 11.4 + f.phase) * 0.16;
      const flick2 = Math.cos(elapsedTime * 18.7 + f.phase * 1.4) * 0.10;
      const gust = Math.sin(elapsedTime * 4.3 + f.phase * 0.7) * 0.09;
      const scaleY = (0.94 + flick1 + flick2) * flameAmp;
      const scaleXZ = (0.94 + (flick1 - flick2) * 0.35) * flameAmp;

      f.outer.scale.set(scaleXZ, scaleY, scaleXZ);
      f.outer.rotation.z = gust + flick2 * 0.65;
      f.outer.rotation.x = Math.cos(elapsedTime * 6.2 + f.phase) * 0.08;

      f.mid.scale.set(scaleXZ * 0.96, scaleY * (1.02 - flick2 * 0.4), scaleXZ * 0.96);
      f.mid.rotation.z = -gust * 0.8 + flick1 * 0.5;

      const coreScale = (0.92 + Math.sin(elapsedTime * 16.5 + f.phase) * 0.12) * flameAmp;
      f.core.scale.set(coreScale, coreScale * 1.04, coreScale);
      f.group.visible = tVis > 0.02;
    }

    for (const h of this.flameHalos) {
      const pulse = 1.0 + Math.sin(elapsedTime * 9.8 + h.phase) * 0.10 + Math.cos(elapsedTime * 16.3 + h.phase) * 0.06;
      h.sprite.scale.setScalar(h.baseScale * pulse * (0.55 + 0.45 * Math.min(1.6, tVis)));
      h.mat.opacity = Math.min(0.95, h.baseOpacity * (0.86 + (pulse - 1.0) * 1.2) * Math.min(1.4, tVis));
    }

    // 1B. Update rising glowing torch ember sparks (1 single draw call!)
    if (this.emberPoints && this.emberPoints.visible) {
      const posAttr = this.emberPoints.geometry.attributes.position;
      const colAttr = this.emberPoints.geometry.attributes.color;
      for (let i = 0; i < this.emberData.length; i++) {
        const em = this.emberData[i];
        em.age += dt;
        if (em.age >= em.maxAge) {
          em.age -= em.maxAge;
        }
        const life = em.age / em.maxAge;
        const rise = em.age * em.speedY;
        const swirl = em.swirlAmp * (0.25 + life * 0.95);
        const ex =
          em.anchor.x +
          Math.sin(elapsedTime * em.swirlFreq + em.swirlPhase) * swirl +
          em.driftX * em.age;
        const ey = em.anchor.y + 0.24 + rise;
        const ez =
          em.anchor.z +
          Math.cos(elapsedTime * em.swirlFreq * 0.85 + em.swirlPhase) * swirl +
          em.driftZ * em.age;
        posAttr.setXYZ(i, ex, ey, ez);

        // Fade smoothly from incandescent gold -> fiery orange -> dying red ash
        const fade = Math.sin(Math.min(1, life) * Math.PI);
        const r = Math.min(1.0, (1.0 - life * 0.22) * fade * 1.35);
        const g = Math.max(0.0, (0.82 - life * 0.68) * fade * 1.2);
        const b = Math.max(0.0, (0.34 - life * 0.34) * fade);
        colAttr.setXYZ(i, r, g, b);
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }

    // 2. Decay aurora spawn mist pulses inside mountain caves
    for (const g of this.gateGlows) {
      if (g.flash > 0) {
        g.flash = Math.max(0, g.flash - dt * 1.15);
      }
      g.mat.opacity = 0.14 + Math.sin(elapsedTime * 2.2) * 0.04 + g.flash * 0.56;
    }

    // 3. Animate Gingerbread Man "Site of Grace" Bonfire & creamy milk aura!
    if (this.bonfirePulseTimer > 0) {
      this.bonfirePulseTimer = Math.max(0, this.bonfirePulseTimer - dt);
    }
    const pulseBoost = Math.min(1, this.bonfirePulseTimer / 1.2);

    if (this.bonfireHalo) {
      this.bonfireHalo.position.y = 1.54 + Math.sin(elapsedTime * 3.2) * 0.05;
      this.bonfireHalo.scale.setScalar(1.0 + pulseBoost * 0.45);
    }

    if (this.bonfireMilkPool && this.bonfireMilkPoolMat) {
      const milkBreath = 1.0 + Math.sin(elapsedTime * 2.6) * 0.03 + pulseBoost * 0.34;
      this.bonfireMilkPool.scale.setScalar(milkBreath);
      this.bonfireMilkPoolMat.emissiveIntensity = 0.68 + Math.sin(elapsedTime * 3.4) * 0.12 + pulseBoost * 1.15;
    }

    if (this.bonfireRibbonMat) {
      this.bonfireRibbonMat.opacity = 0.24 + Math.sin(elapsedTime * 2.8) * 0.06 + pulseBoost * 0.44;
    }

    for (const r of this.bonfireRibbons) {
      r.mesh.rotation.y += r.speed * (1 + pulseBoost * 2.2) * dt;
      const sx = 1.0 + pulseBoost * 0.48;
      const sy = 1.0 + pulseBoost * 0.72;
      r.mesh.scale.set(sx, sy, sx);
    }

    for (const m of this.bonfireMotes) {
      const h = ((elapsedTime * m.speed * (1 + pulseBoost * 1.6) + m.phase) % 2.9);
      const a = m.angle + elapsedTime * (0.95 + pulseBoost * 1.8);
      const rad = m.radius * (1.0 - h * 0.16) * (1 + pulseBoost * 0.35);
      m.mesh.position.set(Math.cos(a) * rad, 0.16 + h, Math.sin(a) * rad);
      const fade = Math.sin(Math.min(1, h / 2.9) * Math.PI);
      m.mesh.scale.setScalar(0.55 + fade * (0.75 + pulseBoost * 0.65));
    }

    if (this.bonfireLight) {
      this.bonfireLight.intensity =
        24 +
        Math.sin(elapsedTime * 5.2) * 2.8 +
        Math.cos(elapsedTime * 9.1) * 1.4 +
        pulseBoost * 34;
    }
  }
}
