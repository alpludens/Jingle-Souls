import * as THREE from 'three';

// Zirakzigil Alpine Summit Atmosphere:
// Dramatic emerald-to-violet Aurora Borealis ribbons + bright winter moon + starfield +
// distant monumental snowy mountain peaks rising from a swirling cloud abyss + lightweight snowfall!

const AURORA_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uWaveAmp;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 pos = position;
    // Organic billowing arctic curtain folds swaying gently over the abyss
    float wave =
      sin(uv.x * 10.5 + uTime * 0.42 + uSeed) * uWaveAmp +
      cos(uv.x * 18.0 - uTime * 0.29 + uSeed * 1.45) * (uWaveAmp * 0.52) +
      sin(uv.y * 3.4 + uTime * 0.24 + uSeed) * (uWaveAmp * 0.26);
    float verticalWeight = 0.28 + uv.y * 0.72;
    pos.x += normal.x * wave * verticalWeight;
    pos.z += normal.z * wave * verticalWeight;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const AURORA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uIntensity;
  uniform float uBrightness;
  uniform float uSoftVeil;
  varying vec2 vUv;

  void main() {
    // Crisp, distinct Aurora Borealis vertical curtains with dark starry sky visible between folds!
    float curtainWave = sin(vUv.x * 11.0 + uTime * 0.42 + uSeed) * 0.5 + 0.5;
    float fold1 = sin(vUv.x * 23.0 + uTime * 0.55 + uSeed * 1.3) * 0.5 + 0.5;
    float fold2 = sin(vUv.x * 41.0 - uTime * 0.38 + uSeed * 1.9 + vUv.y * 2.1) * 0.5 + 0.5;
    float fineRays = sin(vUv.x * 78.0 + uTime * 0.85 - vUv.y * 3.2 + uSeed * 2.7) * 0.5 + 0.5;

    // Sharp ribbon mask so gaps drop near zero (no blown-out cyan fog wall!) while peaks shine vividly!
    float macroGap = smoothstep(0.14, 0.84, curtainWave);
    float rays = pow(fold1 * 0.54 + fold2 * 0.30 + fineRays * 0.16, 1.85) * (0.28 + 0.72 * macroGap);

    // Traveling solar-wind shimmer along the ribbon
    float surge = 0.76 + 0.24 * sin(vUv.x * 7.5 - uTime * 0.54 + uSeed * 1.4);

    // Crisp luminous lower arc ribbon tapering gracefully into dark night sky above
    float edgeFade = smoothstep(0.0, 0.13, vUv.x) * (1.0 - smoothstep(0.87, 1.0, vUv.x));
    float bottomFade = smoothstep(0.0, 0.16, vUv.y);
    float lowerArcBoost = exp(-pow((vUv.y - 0.20) * 5.0, 2.0)) * 0.65;
    float topFade = 1.0 - smoothstep(0.26, 0.96, vUv.y);

    // Saturated Arctic Emerald -> Vivid Teal-Cyan -> Rich Aurora Violet (stays crisp under ACESFilmic!)
    vec3 colEmerald = vec3(0.06, 0.98, 0.56);
    vec3 colTeal = vec3(0.08, 0.78, 0.96);
    vec3 colViolet = vec3(0.62, 0.18, 1.0);

    float shift = sin(uTime * 0.26 + vUv.x * 4.2 + uSeed) * 0.12;
    float hMix = clamp(vUv.y + (fold2 - 0.5) * 0.16 + shift, 0.0, 1.0);
    vec3 col = mix(colEmerald, colTeal, smoothstep(0.12, 0.44, hMix));
    col = mix(col, colViolet, smoothstep(0.36, 0.80, hMix));

    float density = (rays * 1.12 + lowerArcBoost * rays * 1.05) * surge;
    float alpha = bottomFade * topFade * edgeFade * density * uBrightness * min(uIntensity, 2.0);
    vec3 finalRgb = col * (0.86 + rays * 0.74) * (0.50 + 0.50 * min(uIntensity, 1.8));
    gl_FragColor = vec4(finalRgb, clamp(alpha, 0.0, 0.78));
  }
`;

function createCloudSeaTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  // Soft layered misty alpine clouds
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 24 + Math.random() * 52;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0.0, 'rgba(138, 174, 218, 0.24)');
    grad.addColorStop(0.55, 'rgba(72, 102, 148, 0.10)');
    grad.addColorStop(1.0, 'rgba(20, 34, 62, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

export class AtmosphereSystem {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.arena = options.arena ?? null;
    this.fogColor = new THREE.Color(options.fogColor ?? 0x091324);
    this.fogDensity = options.fogDensity ?? 0.0074;
    this.snowIntensity = options.snowIntensity ?? 1.0;
    this.torchIntensity = options.torchIntensity ?? 1.0;
    this.auroraIntensity = options.auroraIntensity ?? 1.0;

    this.scene.background = this.fogColor.clone();
    this.fog = new THREE.FogExp2(this.fogColor.getHex(), this.fogDensity);
    this.scene.fog = this.fog;

    // Reusable aurora palette colors for smooth zero-allocation dynamic color cycling
    this._colAuroraEmerald = new THREE.Color(0x1cf2a8);
    this._colAuroraCyan = new THREE.Color(0x28ccff);
    this._colAuroraViolet = new THREE.Color(0x8e5cff);
    this._tmpColor = new THREE.Color();

    // 1. Dark Souls atmospheric night hemisphere fill (deep night shadows with subtle sculpted rock bounce!)
    this.hemiLight = new THREE.HemisphereLight(0x2d667c, 0x152238, 0.62);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    // 2. Crisp winter moon directional shadow key (clean silhouette shadows without washing out contrast)
    const SHADOW_SIZES = { low: 512, medium: 1024, high: 2048 };
    this.shadowQuality = options.shadowQuality in SHADOW_SIZES ? options.shadowQuality : 'medium';
    this._shadowMapSize = SHADOW_SIZES[this.shadowQuality];
    this.keyLight = new THREE.DirectionalLight(0xc2deff, 0.90);
    this.keyLightOffset = new THREE.Vector3(28, 40, 20);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(this._shadowMapSize, this._shadowMapSize);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 120;
    const shadowRadius = 28;
    this.keyLight.shadow.camera.left = -shadowRadius;
    this.keyLight.shadow.camera.right = shadowRadius;
    this.keyLight.shadow.camera.top = shadowRadius;
    this.keyLight.shadow.camera.bottom = -shadowRadius;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.035;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // 3. Cliff-Side (+Z South) Animated Aurora Directional Key & Violet Cross-Rim!
    // Low grazing angle from the open cliff paints snow, boulder facets & character silhouettes with emerald-cyan-violet light!
    this.auroraDirBaseIntensity = 1.32;
    this.auroraDirLight = new THREE.DirectionalLight(0x1ceaa8, this.auroraDirBaseIntensity * this.auroraIntensity);
    this.auroraDirLight.position.set(4, 15, 48);
    this.scene.add(this.auroraDirLight);

    this.auroraVioletBaseIntensity = 0.86;
    this.rimLight = new THREE.DirectionalLight(0x8a58ff, this.auroraVioletBaseIntensity * this.auroraIntensity);
    this.rimLight.position.set(-34, 21, 36);
    this.scene.add(this.rimLight);

    // 4. Mountain-Side (~190 deg North/West/East) High-Contrast Warm Torch & Cave Firelight Pools
    this.warmLights = [];
    const arenaR = options.arenaRadius ?? this.arena?.radius ?? 19.2;
    const torchSpecs = this.arena?.getTorchLightSpecs?.();
    if (torchSpecs && torchSpecs.length > 0) {
      for (const spec of torchSpecs) {
        const pl = new THREE.PointLight(
          spec.color,
          spec.intensity * this.torchIntensity,
          spec.distance,
          spec.decay
        );
        pl.position.copy(spec.position);
        this.scene.add(pl);
        this.warmLights.push({
          light: pl,
          basePos: spec.position.clone(),
          phase: spec.phase,
          baseIntensity: spec.intensity
        });
      }
    } else {
      const caveAngles = [-Math.PI / 2, -Math.PI * 0.80, -Math.PI * 0.20];
      for (let i = 0; i < caveAngles.length; i++) {
        const a = caveAngles[i];
        const pos = new THREE.Vector3(Math.cos(a) * (arenaR - 1.4), 3.8, Math.sin(a) * (arenaR - 1.4));
        const pl = new THREE.PointLight(0xff8428, 100 * this.torchIntensity, 34, 1.42);
        pl.position.copy(pos);
        this.scene.add(pl);
        this.warmLights.push({ light: pl, basePos: pos, phase: i * 1.9, baseIntensity: 100 });
      }
    }

    // 4B. Cliff-Edge (+Z Open Precipice) Localized Aurora Uplight Pools (2 balanced pools for faster PBR shading!)
    this.auroraCliffLights = [];
    const cliffLightDefs = [
      { angle: 0.28 * Math.PI, height: 3.2, outOffset: 2.5, baseIntensity: 102, distance: 38, decay: 1.38, phase: 0.4, hueBias: 0.15 },
      { angle: 0.72 * Math.PI, height: 3.2, outOffset: 2.4, baseIntensity: 106, distance: 38, decay: 1.38, phase: 3.1, hueBias: 0.50 }
    ];
    for (const cl of cliffLightDefs) {
      const edgeR = this.arena?.getBoundaryRadiusAt ? this.arena.getBoundaryRadiusAt(cl.angle) : arenaR;
      const r = edgeR + cl.outOffset;
      const lx = Math.cos(cl.angle) * r;
      const lz = Math.sin(cl.angle) * r;
      const pl = new THREE.PointLight(0x24efb4, cl.baseIntensity * this.auroraIntensity, cl.distance, cl.decay);
      pl.position.set(lx, cl.height, lz);
      this.scene.add(pl);
      this.auroraCliffLights.push({
        light: pl,
        phase: cl.phase,
        hueBias: cl.hueBias,
        baseIntensity: cl.baseIntensity
      });
    }

    // 5. Night sky: starfield + full winter moon + close cliff-rising & overhead Aurora Borealis curtains!
    this.auroraUniforms = [];
    this._buildNightSkyAndAurora();

    // 6. Monumental distant Zirakzigil mountain peaks + aurora-touched abyss cloud sea below cliff!
    this._buildDistantMountainPeaksAndCloudAbyss();

    // 7. Lightweight, crisp snowfall (340 flakes instead of 950 -> smooth 60 FPS with zero clutter!)
    this.snowSpan = 64;
    this.snowHeight = 24;
    this.snowCount = 340;
    this.snow = this._createSnowfall();
    this.scene.add(this.snow);
  }

  _buildNightSkyAndAurora() {
    this.skyGroup = new THREE.Group();

    // Crisp alpine starfield dome
    const starCount = 340;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.14 + Math.random() * 0.86);
      const r = 185;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xeaf4ff,
      size: 0.95,
      transparent: true,
      opacity: 0.85,
      fog: false,
      depthWrite: false
    });
    this.stars = new THREE.Points(starGeo, starMat);
    this.skyGroup.add(this.stars);

    // Bright Full Winter Moon + luminous glacial halo overlooking the abyss
    const moonPos = new THREE.Vector3(68, 96, 62);
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(8.2, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xf4f9ff, fog: false })
    );
    moon.position.copy(moonPos);
    this.skyGroup.add(moon);

    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 128;
    haloCanvas.height = 128;
    const hctx = haloCanvas.getContext('2d');
    const hgrad = hctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    hgrad.addColorStop(0.0, 'rgba(205, 232, 255, 0.62)');
    hgrad.addColorStop(0.38, 'rgba(130, 188, 250, 0.22)');
    hgrad.addColorStop(1.0, 'rgba(80, 120, 200, 0.0)');
    hctx.fillStyle = hgrad;
    hctx.fillRect(0, 0, 128, 128);
    const haloSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(haloCanvas),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    );
    haloSprite.position.copy(moonPos);
    haloSprite.scale.setScalar(50);
    this.skyGroup.add(haloSprite);

    // Cliff-Side (+Z South, CylinderGeometry theta = 0) Crisp Rising Aurora Curtains + High Canopy Arcs!
    // Spaced cleanly so dark starry night sky & jagged distant mountain peaks remain sharp and dramatic (Souls-style!)
    const ribbonSpecs = [
      // Close emerald-cyan curtain sweeping gracefully above the cliff chasm (clear of the 32.5m Bonfire promontory!)
      { radius: 68, baseY: 2, height: 50, arcStart: -Math.PI * 0.44, arcLen: Math.PI * 0.88, seed: 0.2, waveAmp: 4.2, brightness: 0.96, softVeil: 0.0 },
      // Mid-distance grand emerald-violet curtain dancing visibly above & between the distant peaks
      { radius: 112, baseY: 12, height: 64, arcStart: -Math.PI * 0.56, arcLen: Math.PI * 1.12, seed: 2.7, waveAmp: 5.8, brightness: 1.08, softVeil: 0.0 },
      // High overhead sweeping canopy ribbon arching across the starry southern sky
      { radius: 146, baseY: 26, height: 64, arcStart: -Math.PI * 0.62, arcLen: Math.PI * 1.24, seed: 5.4, waveAmp: 6.8, brightness: 0.98, softVeil: 0.0 }
    ];

    for (const spec of ribbonSpecs) {
      const geo = new THREE.CylinderGeometry(
        spec.radius,
        spec.radius,
        spec.height,
        60,
        6,
        true,
        spec.arcStart,
        spec.arcLen
      );
      const uniforms = {
        uTime: { value: 0 },
        uSeed: { value: spec.seed },
        uWaveAmp: { value: spec.waveAmp },
        uIntensity: { value: this.auroraIntensity },
        uBrightness: { value: spec.brightness },
        uSoftVeil: { value: spec.softVeil }
      };
      this.auroraUniforms.push(uniforms);

      const mat = new THREE.ShaderMaterial({
        vertexShader: AURORA_VERTEX_SHADER,
        fragmentShader: AURORA_FRAGMENT_SHADER,
        uniforms,
        transparent: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      });

      const ribbon = new THREE.Mesh(geo, mat);
      ribbon.position.y = spec.baseY + spec.height * 0.5;
      ribbon.frustumCulled = false;
      this.skyGroup.add(ribbon);
    }

    this.scene.add(this.skyGroup);
  }

  _buildDistantMountainPeaksAndCloudAbyss() {
    this.vistaGroup = new THREE.Group();

    const peakMat = new THREE.MeshStandardMaterial({
      color: 0x1c2840,
      roughness: 0.94,
      metalness: 0.05,
      flatShading: true
    });
    const peakSnowMat = new THREE.MeshStandardMaterial({
      color: 0xa6c4e4,
      emissive: 0x102838,
      emissiveIntensity: 0.25,
      roughness: 0.88,
      flatShading: true
    });

    // 16 Monumental Distant Snow-Capped Mountain Peaks (Zirakzigil / Misty Mountains horizon!)
    const peakCount = 16;
    for (let i = 0; i < peakCount; i++) {
      const a = (i / peakCount) * Math.PI * 2 + 0.14;
      const dist = 88 + (i % 3) * 26 + ((i * 7) % 11);
      const h = 58 + ((i * 19) % 44);
      const rad = 22 + ((i * 13) % 16);

      const peakGroup = new THREE.Group();
      peakGroup.position.set(Math.cos(a) * dist, -28 + h * 0.5, Math.sin(a) * dist);
      peakGroup.rotation.y = a + i * 0.7;

      const body = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 6), peakMat);
      peakGroup.add(body);

      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.44, h * 0.44, 6), peakSnowMat);
      snowCap.position.y = h * 0.285;
      peakGroup.add(snowCap);

      this.vistaGroup.add(peakGroup);
    }

    // Two slowly drifting abyss cloud-sea sheets far beneath the cliff edge (subtly catching aurora teal!)
    const cloudTex = createCloudSeaTexture();
    this.cloudLayers = [];
    const layerSpecs = [
      { y: -19.5, radius: 190, opacity: 0.44, speed: 0.012, color: 0x5aa6b8 },
      { y: -28.0, radius: 220, opacity: 0.62, speed: -0.008, color: 0x4c6e98 }
    ];
    for (const ls of layerSpecs) {
      const mat = new THREE.MeshBasicMaterial({
        map: cloudTex,
        color: ls.color,
        transparent: true,
        opacity: ls.opacity,
        depthWrite: false
      });
      const disk = new THREE.Mesh(new THREE.CircleGeometry(ls.radius, 36), mat);
      disk.rotation.x = -Math.PI / 2;
      disk.position.y = ls.y;
      this.vistaGroup.add(disk);
      this.cloudLayers.push({ mesh: disk, speed: ls.speed });
    }

    this.scene.add(this.vistaGroup);
  }

  _createSnowfall() {
    const positions = new Float32Array(this.snowCount * 3);
    const phases = new Float32Array(this.snowCount);
    const speeds = new Float32Array(this.snowCount);

    for (let i = 0; i < this.snowCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * this.snowSpan;
      positions[i * 3 + 1] = Math.random() * this.snowHeight;
      positions[i * 3 + 2] = (Math.random() - 0.5) * this.snowSpan;
      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = 1.45 + Math.random() * 1.75;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.userData.phases = phases;
    geometry.userData.speeds = speeds;

    const snowCanvas = document.createElement('canvas');
    snowCanvas.width = 24;
    snowCanvas.height = 24;
    const sctx = snowCanvas.getContext('2d');
    const grad = sctx.createRadialGradient(12, 12, 1, 12, 12, 11);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.55, 'rgba(220, 238, 255, 0.45)');
    grad.addColorStop(1, 'rgba(210, 230, 255, 0.0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 24, 24);
    const snowTex = new THREE.CanvasTexture(snowCanvas);

    this.snowMat = new THREE.PointsMaterial({
      color: 0xf2f8ff,
      map: snowTex,
      size: 0.21,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      sizeAttenuation: true
    });

    const points = new THREE.Points(geometry, this.snowMat);
    points.frustumCulled = false;
    return points;
  }

  setFogDensity(density) {
    this.fogDensity = density;
    this.fog.density = density;
  }

  setSnowIntensity(intensity) {
    this.snowIntensity = THREE.MathUtils.clamp(intensity, 0, 2.0);
    this.snowMat.opacity = Math.min(0.88, 0.68 * this.snowIntensity);
    this.snow.visible = this.snowIntensity > 0.02;
  }

  setTorchIntensity(intensity) {
    this.torchIntensity = THREE.MathUtils.clamp(intensity, 0, 2.5);
    this.arena?.setTorchIntensity?.(this.torchIntensity);
  }

  setAuroraIntensity(intensity) {
    this.auroraIntensity = THREE.MathUtils.clamp(intensity, 0, 2.5);
    for (const u of this.auroraUniforms) {
      u.uIntensity.value = this.auroraIntensity;
    }
  }

  setShadowQuality(quality) {
    const SHADOW_SIZES = { low: 512, medium: 1024, high: 2048 };
    const normalized = quality in SHADOW_SIZES ? quality : 'medium';
    const nextSize = SHADOW_SIZES[normalized];
    this.shadowQuality = normalized;
    if (this._shadowMapSize === nextSize) return;
    this._shadowMapSize = nextSize;
    this.keyLight.shadow.mapSize.set(nextSize, nextSize);
    if (this.keyLight.shadow.map) {
      this.keyLight.shadow.map.dispose();
      this.keyLight.shadow.map = null;
    }
    this.keyLight.shadow.needsUpdate = true;
  }

  update(playerPosition, elapsedTime, dt) {
    // 1. Update Aurora shader time uniform (pure GPU — zero CPU cost!)
    for (const u of this.auroraUniforms) {
      u.uTime.value = elapsedTime;
    }

    // 2. Slowly swirl cloud abyss layers beneath the mountain cliff
    for (const cl of this.cloudLayers) {
      cl.mesh.rotation.z += cl.speed * dt;
    }

    // 3. Snap directional shadow camera to texel grid around player (clamped Y >= -4 so shadows stay stable while falling)
    const texelSize = (28 * 2) / this._shadowMapSize;
    const clampedY = Math.max(-4, playerPosition.y);
    const snappedX = Math.floor(playerPosition.x / texelSize) * texelSize;
    const snappedY = Math.floor(clampedY / texelSize) * texelSize;
    const snappedZ = Math.floor(playerPosition.z / texelSize) * texelSize;

    this.keyLight.target.position.set(snappedX, snappedY, snappedZ);
    this.keyLight.position.set(
      snappedX + this.keyLightOffset.x,
      snappedY + this.keyLightOffset.y,
      snappedZ + this.keyLightOffset.z
    );
    this.keyLight.target.updateMatrixWorld();

    // 4. Organic multi-harmonic firelight flicker on mountain wall torches & cave braziers
    const tMult = this.torchIntensity;
    for (const w of this.warmLights) {
      const wave =
        Math.sin(elapsedTime * 7.8 + w.phase) * 0.13 +
        Math.cos(elapsedTime * 13.7 + w.phase * 1.4) * 0.07 +
        Math.sin(elapsedTime * 21.3 + w.phase * 0.6) * 0.04;
      w.light.intensity = Math.max(0, w.baseIntensity * (1.0 + wave) * tMult);
      if (w.basePos) {
        w.light.position.set(
          w.basePos.x + Math.sin(elapsedTime * 9.5 + w.phase) * 0.055,
          w.basePos.y + Math.cos(elapsedTime * 12.2 + w.phase) * 0.045,
          w.basePos.z + Math.cos(elapsedTime * 8.4 + w.phase * 1.3) * 0.055
        );
      }
    }

    // 4B. Living cliff-side Aurora lights (shifting emerald -> cyan -> violet waves from the precipice!)
    const aMult = this.auroraIntensity;
    const mainPulse = 1.0 + Math.sin(elapsedTime * 0.62) * 0.15 + Math.cos(elapsedTime * 1.08) * 0.08;
    this.auroraDirLight.intensity = Math.max(0, this.auroraDirBaseIntensity * mainPulse * aMult);
    const dirBlend = Math.sin(elapsedTime * 0.34) * 0.5 + 0.5;
    this.auroraDirLight.color.lerpColors(this._colAuroraEmerald, this._colAuroraCyan, dirBlend * 0.72);

    const rimPulse = 1.0 + Math.sin(elapsedTime * 0.54 + 1.9) * 0.18;
    this.rimLight.intensity = Math.max(0, this.auroraVioletBaseIntensity * rimPulse * aMult);
    const rimBlend = Math.sin(elapsedTime * 0.29 + 1.2) * 0.5 + 0.5;
    this.rimLight.color.lerpColors(this._colAuroraViolet, this._colAuroraCyan, rimBlend * 0.42);

    for (const ac of this.auroraCliffLights) {
      const surge =
        1.0 +
        Math.sin(elapsedTime * 0.75 + ac.phase) * 0.18 +
        Math.cos(elapsedTime * 1.32 + ac.phase * 1.3) * 0.09;
      ac.light.intensity = Math.max(0, ac.baseIntensity * surge * aMult);

      const hueWave = Math.sin(elapsedTime * 0.36 + ac.phase) * 0.5 + 0.5;
      const t = THREE.MathUtils.clamp(hueWave * 0.75 + ac.hueBias * 0.45, 0, 1);
      if (t < 0.55) {
        this._tmpColor.lerpColors(this._colAuroraEmerald, this._colAuroraCyan, t / 0.55);
      } else {
        this._tmpColor.lerpColors(this._colAuroraCyan, this._colAuroraViolet, (t - 0.55) / 0.45);
      }
      ac.light.color.copy(this._tmpColor);
    }

    // 5. Gentle, lightweight alpine snowfall (340 flakes)
    if (this.snow.visible) {
      const pos = this.snow.geometry.attributes.position;
      const phases = this.snow.geometry.userData.phases;
      const speeds = this.snow.geometry.userData.speeds;
      const halfSpan = this.snowSpan * 0.5;
      const speedMult = 0.68 + this.snowIntensity * 0.42;

      for (let i = 0; i < this.snowCount; i++) {
        let x = pos.getX(i) + (Math.sin(elapsedTime * 0.85 + phases[i]) * 0.75 + 0.45) * dt;
        let y = pos.getY(i) - speeds[i] * speedMult * dt;
        let z = pos.getZ(i) + Math.cos(elapsedTime * 0.7 + phases[i]) * 0.62 * dt;

        if (y < -2.0) y += this.snowHeight;
        if (x - playerPosition.x > halfSpan) x -= this.snowSpan;
        else if (x - playerPosition.x < -halfSpan) x += this.snowSpan;
        if (z - playerPosition.z > halfSpan) z -= this.snowSpan;
        else if (z - playerPosition.z < -halfSpan) z += this.snowSpan;

        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
    }
  }
}
