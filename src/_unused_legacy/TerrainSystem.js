import * as THREE from 'three';
import { SeededNoise2D } from './Noise.js';

const CHUNK_SIZE = 32;
const CHUNK_SEGMENTS = 32; // 1.0m exact vertex grid
const CELL_SIZE = CHUNK_SIZE / CHUNK_SEGMENTS;
const ACTIVE_RADIUS = 5; // 11x11 chunks = 352m x 352m seamless streaming world

export class TerrainSystem {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.seed = options.seed ?? 'VR-2008';
    this.amplitude = options.amplitude ?? 12.5;
    this.gridIntensity = options.gridIntensity ?? 0.75;
    this.fogColor = new THREE.Color(options.fogColor ?? 0xf3f5f8);

    this.noise = new SeededNoise2D(this.seed);
    this.group = new THREE.Group();
    this.group.name = 'ProceduralTerrain';
    this.scene.add(this.group);

    this.chunks = new Map();
    this.lastCenterCx = null;
    this.lastCenterCz = null;

    this.uniforms = {
      uGridIntensity: { value: this.gridIntensity },
      uFogColorCustom: { value: this.fogColor.clone() },
      uHeightFogStrength: { value: 0.28 },
      uAmplitude: { value: this.amplitude },
      uPlayerPos: { value: new THREE.Vector3() }
    };

    this.material = this._createTerrainMaterial();
  }

  _createTerrainMaterial() {
    const material = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.96,
      metalness: 0.0
    });

    material.onBeforeCompile = (shader) => {
      shader.uniforms.uGridIntensity = this.uniforms.uGridIntensity;
      shader.uniforms.uFogColorCustom = this.uniforms.uFogColorCustom;
      shader.uniforms.uHeightFogStrength = this.uniforms.uHeightFogStrength;
      shader.uniforms.uAmplitude = this.uniforms.uAmplitude;
      shader.uniforms.uPlayerPos = this.uniforms.uPlayerPos;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vTerrainWorldPos;
          varying vec3 vTerrainWorldNormal;`
        )
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec4 terrainWp = modelMatrix * vec4(transformed, 1.0);
          vTerrainWorldPos = terrainWp.xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uGridIntensity;
          uniform vec3 uFogColorCustom;
          uniform float uHeightFogStrength;
          uniform float uAmplitude;
          uniform vec3 uPlayerPos;
          varying vec3 vTerrainWorldPos;
          varying vec3 vTerrainWorldNormal;

          float vrGridLine(vec2 coord, float spacing, float thickness) {
            vec2 p = coord / spacing;
            vec2 deriv = max(fwidth(p), vec2(0.0001));
            vec2 grid = abs(fract(p - 0.5) - 0.5) / deriv;
            float line = min(grid.x, grid.y);
            return 1.0 - smoothstep(thickness * 0.5, thickness * 0.5 + 1.0, line);
          }

          float vrContourLine(float h, float spacing, float thickness) {
            float p = h / spacing;
            float deriv = max(fwidth(p), 0.0001);
            float dist = abs(fract(p - 0.5) - 0.5) / deriv;
            return 1.0 - smoothstep(thickness * 0.5, thickness * 0.5 + 1.0, dist);
          }

          float vrHash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 wNormal = normalize(vTerrainWorldNormal);
          float slope = 1.0 - clamp(wNormal.y, 0.0, 1.0);
          float camDist = length(vTerrainWorldPos - cameraPosition);

          // High-key matte white base with crisp architectural slope shading so rolling hills read cleanly
          vec3 crestWhite = vec3(0.965, 0.974, 0.984);
          vec3 slopeCool = vec3(0.755, 0.790, 0.830);
          float slopeMix = smoothstep(0.015, 0.36, slope);
          vec3 baseTone = mix(crestWhite, slopeCool, slopeMix * 0.88);

          // Elevation tonal gradient (valleys subtly cooler misty silver, ridges crisp luminous white)
          float elevNorm = clamp((vTerrainWorldPos.y / max(uAmplitude, 1.0)) * 0.55 + 0.5, 0.0, 1.0);
          baseTone *= mix(0.915, 1.02, elevNorm);

          // Subtle chalk/matte micro-grain close to camera
          float grain = (vrHash(floor(vTerrainWorldPos.xz * 7.0)) - 0.5) * 0.016;
          baseTone += grain * (1.0 - smoothstep(8.0, 34.0, camDist));

          // Anti-aliased MGS4 Virtual Range world-space grid & topographic contours
          float distFadeFine = 1.0 - smoothstep(16.0, 56.0, camDist);
          float distFadeMajor = 1.0 - smoothstep(32.0, 115.0, camDist);

          float minorGrid = vrGridLine(vTerrainWorldPos.xz, 2.0, 0.75) * distFadeFine;
          float majorGrid = vrGridLine(vTerrainWorldPos.xz, 10.0, 1.25) * distFadeMajor;
          float minorContour = vrContourLine(vTerrainWorldPos.y, 1.5, 0.75) * distFadeFine;
          float majorContour = vrContourLine(vTerrainWorldPos.y, 4.5, 1.2) * distFadeMajor;

          // Subtle calibration crosshair ticks at 10m intersections
          vec2 cellFract = abs(fract(vTerrainWorldPos.xz / 10.0 - 0.5) - 0.5) * 10.0;
          float crossMask = (step(cellFract.x, 0.42) * step(cellFract.y, 0.07) +
                             step(cellFract.y, 0.42) * step(cellFract.x, 0.07));
          float crossTick = clamp(crossMask, 0.0, 1.0) * distFadeFine;

          vec3 minorLineColor = vec3(0.62, 0.67, 0.73);
          vec3 majorLineColor = vec3(0.42, 0.49, 0.56);
          vec3 contourColor = vec3(0.47, 0.54, 0.61);

          float gi = uGridIntensity;
          baseTone = mix(baseTone, minorLineColor, minorGrid * 0.34 * gi);
          baseTone = mix(baseTone, contourColor, minorContour * 0.36 * gi);
          baseTone = mix(baseTone, majorLineColor, majorGrid * 0.52 * gi);
          baseTone = mix(baseTone, majorLineColor, majorContour * 0.52 * gi);
          baseTone = mix(baseTone, vec3(0.24, 0.30, 0.36), crossTick * 0.45 * gi);

          diffuseColor.rgb = baseTone;`
        )
        .replace(
          '#include <fog_fragment>',
          `#include <fog_fragment>
          // Ethereal low-valley white mist layered softly over standard exponential fog
          float valleyFactor = 1.0 - smoothstep(-uAmplitude * 0.65, uAmplitude * 0.45, vTerrainWorldPos.y);
          float distFactor = smoothstep(8.0, 62.0, length(vTerrainWorldPos - cameraPosition));
          float mistMix = clamp(valleyFactor * distFactor * uHeightFogStrength, 0.0, 0.72);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColorCustom, mistMix);`
        );
    };

    material.customProgramCacheKey = () => 'mgs4-vr-terrain-v1';
    return material;
  }

  sampleRawHeight(x, z) {
    const nx = x + this.noise.offsetX;
    const nz = z + this.noise.offsetZ;

    // Gentle domain warp for natural sweeping hill lines
    const warpX = this.noise.fbm(nx * 0.0085, nz * 0.0085, 2) * 18.0;
    const warpZ = this.noise.fbm((nx + 97.3) * 0.0085, (nz - 61.7) * 0.0085, 2) * 18.0;

    // Rolling macro hills
    const macro = this.noise.fbm((nx + warpX) * 0.014, (nz + warpZ) * 0.014, 4, 2.05, 0.49);

    // Subtle ridge crests to make horizon silhouettes clearly legible through dense fog
    const ridges = this.noise.ridged((nx - warpZ * 0.45) * 0.0115, (nz + warpX * 0.45) * 0.0115, 3, 2.0, 0.48);

    // Medium undulating bumps for tactile traversal
    const microHills = this.noise.fbm(nx * 0.042, nz * 0.042, 3, 2.1, 0.46);

    const combined = macro * 0.64 + ridges * 0.30 + microHills * 0.18;
    let h = combined * this.amplitude;

    // Soften immediate spawn pad around (0, 0) slightly while keeping organic surround
    const distFromOriginSq = x * x + z * z;
    if (distFromOriginSq < 144.0) {
      const t = Math.sqrt(distFromOriginSq) / 12.0;
      const smooth = t * t * (3.0 - 2.0 * t);
      const centerBase = this.noise.fbm(this.noise.offsetX * 0.0115, this.noise.offsetZ * 0.0115, 3) * this.amplitude * 0.35;
      h = centerBase + (h - centerBase) * (0.28 + 0.72 * smooth);
    }

    return h;
  }

  // Exact triangle-interpolated height matching PlaneGeometry's triangulation (0.000m foot offset)
  getHeightAt(x, z) {
    const gx = Math.floor(x / CELL_SIZE) * CELL_SIZE;
    const gz = Math.floor(z / CELL_SIZE) * CELL_SIZE;
    const fx = (x - gx) / CELL_SIZE;
    const fz = (z - gz) / CELL_SIZE;

    const h00 = this.sampleRawHeight(gx, gz);
    const h10 = this.sampleRawHeight(gx + CELL_SIZE, gz);
    const h01 = this.sampleRawHeight(gx, gz + CELL_SIZE);
    const h11 = this.sampleRawHeight(gx + CELL_SIZE, gz + CELL_SIZE);

    // Three.js PlaneGeometry rotated -PI/2 around X splits quads along (0,0)-(1,1) diagonal
    if (fx <= fz) {
      return h00 + fz * (h01 - h00) + fx * (h11 - h01);
    }
    return h00 + fx * (h10 - h00) + fz * (h11 - h10);
  }

  getNormalAt(x, z, target = new THREE.Vector3()) {
    const eps = 0.35;
    const hL = this.getHeightAt(x - eps, z);
    const hR = this.getHeightAt(x + eps, z);
    const hD = this.getHeightAt(x, z - eps);
    const hU = this.getHeightAt(x, z + eps);
    return target.set(hL - hR, 2.0 * eps, hD - hU).normalize();
  }

  _chunkKey(cx, cz) {
    return `${cx},${cz}`;
  }

  _createChunk(cx, cz) {
    const geometry = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, CHUNK_SEGMENTS, CHUNK_SEGMENTS);
    geometry.rotateX(-Math.PI / 2);

    this._populateChunkGeometry(geometry, cx, cz);

    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();

    this.group.add(mesh);
    return { cx, cz, mesh, geometry };
  }

  _populateChunkGeometry(geometry, cx, cz) {
    const pos = geometry.attributes.position;
    const worldOffsetX = cx * CHUNK_SIZE;
    const worldOffsetZ = cz * CHUNK_SIZE;

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = worldOffsetX + lx;
      const wz = worldOffsetZ + lz;
      pos.setY(i, this.sampleRawHeight(wx, wz));
    }

    pos.needsUpdate = true;

    // Compute exact continuous analytical normals across chunk seams (zero seam shading artifacts!)
    const normals = geometry.attributes.normal;
    const eps = 0.5;
    for (let i = 0; i < pos.count; i++) {
      const wx = worldOffsetX + pos.getX(i);
      const wz = worldOffsetZ + pos.getZ(i);
      const hL = this.sampleRawHeight(wx - eps, wz);
      const hR = this.sampleRawHeight(wx + eps, wz);
      const hD = this.sampleRawHeight(wx, wz - eps);
      const hU = this.sampleRawHeight(wx, wz + eps);
      const nx = hL - hR;
      const ny = 2.0 * eps;
      const nz = hD - hU;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      normals.setXYZ(i, nx * invLen, ny * invLen, nz * invLen);
    }
    normals.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  update(playerPosition) {
    this.uniforms.uPlayerPos.value.copy(playerPosition);

    const centerCx = Math.round(playerPosition.x / CHUNK_SIZE);
    const centerCz = Math.round(playerPosition.z / CHUNK_SIZE);

    if (centerCx === this.lastCenterCx && centerCz === this.lastCenterCz) {
      return;
    }

    this.lastCenterCx = centerCx;
    this.lastCenterCz = centerCz;

    const needed = new Set();
    for (let dz = -ACTIVE_RADIUS; dz <= ACTIVE_RADIUS; dz++) {
      for (let dx = -ACTIVE_RADIUS; dx <= ACTIVE_RADIUS; dx++) {
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const key = this._chunkKey(cx, cz);
        needed.add(key);
        if (!this.chunks.has(key)) {
          this.chunks.set(key, this._createChunk(cx, cz));
        }
      }
    }

    for (const [key, chunk] of this.chunks) {
      if (!needed.has(key)) {
        this.group.remove(chunk.mesh);
        chunk.geometry.dispose();
        this.chunks.delete(key);
      }
    }
  }

  setGridIntensity(value) {
    this.gridIntensity = value;
    this.uniforms.uGridIntensity.value = value;
  }

  setFogColor(color) {
    this.fogColor.copy(color);
    this.uniforms.uFogColorCustom.value.copy(color);
  }

  rebuild({ seed = this.seed, amplitude = this.amplitude } = {}) {
    const seedChanged = seed !== this.seed;
    this.seed = seed;
    this.amplitude = amplitude;
    this.uniforms.uAmplitude.value = amplitude;

    if (seedChanged) {
      this.noise = new SeededNoise2D(this.seed);
    }

    for (const chunk of this.chunks.values()) {
      this._populateChunkGeometry(chunk.geometry, chunk.cx, chunk.cz);
    }
  }
}
