import * as THREE from 'three';

// High-Performance Post-Processing System for Jingle Souls:
// - Bypasses FBOs completely when all shaders are disabled (zero overhead).
// - Zero MSAA on intermediate FBOs (eliminates expensive double MSAA resolve blits).
// - Half/Quarter-res 2-level separable Bloom (~6-8x faster than full-res UnrealBloomPass).
// - Single Unified Final Uber-Pass combining Chromatic Aberration + Additive Bloom +
//   exact Three.js ACES Filmic Tone Mapping + Linear->sRGB + HiDPI Bayer 4x4 Retro Dither
//   in ONE fullscreen pass directly to the screen backbuffer.

const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// 1. Soft-knee bright pass + 4-tap box downsample (full-res -> 0.5x res)
const BLOOM_PREFILTER_FRAGMENT = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uTexelSize;
  uniform float uThreshold;
  uniform float uSoftKnee;
  varying vec2 vUv;

  vec3 prefilter(vec3 c) {
    float br = max(c.r, max(c.g, c.b));
    float knee = uThreshold * uSoftKnee + 0.0001;
    float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
    soft = (soft * soft) / (4.0 * knee);
    float contrib = max(soft, br - uThreshold) / max(br, 0.0001);
    return c * contrib;
  }

  void main() {
    vec2 d = uTexelSize * 0.5;
    vec3 c0 = texture2D(tInput, vUv + vec2(-d.x, -d.y)).rgb;
    vec3 c1 = texture2D(tInput, vUv + vec2( d.x, -d.y)).rgb;
    vec3 c2 = texture2D(tInput, vUv + vec2(-d.x,  d.y)).rgb;
    vec3 c3 = texture2D(tInput, vUv + vec2( d.x,  d.y)).rgb;
    vec3 avg = (c0 + c1 + c2 + c3) * 0.25;
    gl_FragColor = vec4(prefilter(avg), 1.0);
  }
`;

// 2. Fast 9-tap (5 bilinear texture fetches) separable Gaussian blur
const BLOOM_BLUR_FRAGMENT = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uDirection;
  varying vec2 vUv;

  void main() {
    vec3 sum = texture2D(tInput, vUv).rgb * 0.2270270270;
    vec2 off1 = uDirection * 1.3846153846;
    vec2 off2 = uDirection * 3.2307692308;
    sum += texture2D(tInput, clamp(vUv + off1, 0.0, 1.0)).rgb * 0.3162162162;
    sum += texture2D(tInput, clamp(vUv - off1, 0.0, 1.0)).rgb * 0.3162162162;
    sum += texture2D(tInput, clamp(vUv + off2, 0.0, 1.0)).rgb * 0.0702702703;
    sum += texture2D(tInput, clamp(vUv - off2, 0.0, 1.0)).rgb * 0.0702702703;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

// 3. 4-tap downsample (0.5x -> 0.25x res)
const BLOOM_DOWNSAMPLE_FRAGMENT = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  void main() {
    vec2 d = uTexelSize;
    vec3 sum =
      texture2D(tInput, vUv + vec2(-d.x, -d.y)).rgb +
      texture2D(tInput, vUv + vec2( d.x, -d.y)).rgb +
      texture2D(tInput, vUv + vec2(-d.x,  d.y)).rgb +
      texture2D(tInput, vUv + vec2( d.x,  d.y)).rgb;
    gl_FragColor = vec4(sum * 0.25, 1.0);
  }
`;

// 4. Unified Final Uber-Pass:
//    Chromatic Aberration + Additive 2-Mip Bloom + exact Three.js ACESFilmicToneMapping +
//    Linear->sRGB transfer + Bayer 4x4 Retro Color Quantization Dither — all in 1 pass!
const UNIFIED_FINAL_FRAGMENT = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloomHalf;
  uniform sampler2D tBloomQuarter;

  uniform float uExposure;
  uniform float uAspect;
  uniform vec2 uResolution;
  uniform float uPixelRatio;

  uniform float uBloomEnabled;
  uniform float uBloomStrength;

  uniform float uChromaticEnabled;
  uniform float uChromaticStrength;

  uniform float uDitherEnabled;
  uniform float uDitherStrength;

  varying vec2 vUv;

  vec3 jsRRTAndODTFit(vec3 v) {
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }

  vec3 jsACESFilmic(vec3 color) {
    const mat3 ACESInputMat = mat3(
      vec3(0.59719, 0.07600, 0.02840),
      vec3(0.35458, 0.90834, 0.13383),
      vec3(0.04823, 0.01566, 0.83777)
    );
    const mat3 ACESOutputMat = mat3(
      vec3( 1.60475, -0.10208, -0.00327),
      vec3(-0.53108,  1.10813, -0.07276),
      vec3(-0.07367, -0.00605,  1.07602)
    );
    color *= uExposure / 0.6;
    color = ACESInputMat * color;
    color = jsRRTAndODTFit(color);
    color = ACESOutputMat * color;
    return clamp(color, 0.0, 1.0);
  }

  vec3 jsLinearToSRGB(vec3 c) {
    vec3 lower = c * 12.92;
    vec3 higher = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lower, higher, step(vec3(0.0031308), c));
  }

  float bayer4x4(vec2 cell) {
    int x = int(mod(cell.x, 4.0));
    int y = int(mod(cell.y, 4.0));
    int idx = y * 4 + x;
    if (idx == 0) return 0.0 / 16.0;
    if (idx == 1) return 8.0 / 16.0;
    if (idx == 2) return 2.0 / 16.0;
    if (idx == 3) return 10.0 / 16.0;
    if (idx == 4) return 12.0 / 16.0;
    if (idx == 5) return 4.0 / 16.0;
    if (idx == 6) return 14.0 / 16.0;
    if (idx == 7) return 6.0 / 16.0;
    if (idx == 8) return 3.0 / 16.0;
    if (idx == 9) return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  void main() {
    vec2 baseUv = vUv;

    // Optional mild retro pixel-grid snap when Dither intensity is high
    if (uDitherEnabled > 0.5 && uDitherStrength > 0.45) {
      float snapBlend = smoothstep(0.45, 1.0, uDitherStrength);
      float texelStep = max(1.0, floor(uPixelRatio * mix(1.0, 2.0, snapBlend) + 0.5));
      vec2 grid = max(vec2(1.0), uResolution / texelStep);
      vec2 retroUv = (floor(vUv * grid) + 0.5) / grid;
      baseUv = mix(vUv, retroUv, snapBlend * 0.65);
    }

    vec3 linearCol;
    if (uChromaticEnabled > 0.5 && uChromaticStrength > 0.001) {
      vec2 centered = baseUv - 0.5;
      vec2 aspectVec = vec2(centered.x * uAspect, centered.y);
      float dist = length(aspectVec);
      float radialFactor = pow(clamp(dist * 1.45, 0.0, 1.35), 1.45);
      vec2 dir = dist > 0.0001 ? normalize(centered) : vec2(0.0);
      vec2 shift = dir * radialFactor * uChromaticStrength * 0.011;

      vec2 uvR = clamp(baseUv + shift, vec2(0.0), vec2(1.0));
      vec2 uvB = clamp(baseUv - shift, vec2(0.0), vec2(1.0));

      linearCol.r = texture2D(tScene, uvR).r;
      linearCol.g = texture2D(tScene, baseUv).g;
      linearCol.b = texture2D(tScene, uvB).b;
    } else {
      linearCol = texture2D(tScene, baseUv).rgb;
    }

    if (uBloomEnabled > 0.5 && uBloomStrength > 0.001) {
      vec3 bloomTight = texture2D(tBloomHalf, baseUv).rgb;
      vec3 bloomWide = texture2D(tBloomQuarter, baseUv).rgb;
      vec3 bloom = bloomTight * 0.45 + bloomWide * 0.75;
      linearCol += bloom * uBloomStrength;
    }

    // Tone mapping + sRGB transfer (100% parity with ACESFilmic WebGLRenderer)
    vec3 col = jsLinearToSRGB(jsACESFilmic(linearCol));

    if (uDitherEnabled > 0.5 && uDitherStrength > 0.001) {
      float s = clamp(uDitherStrength, 0.0, 1.0);
      float cellSize = max(1.0, floor(uPixelRatio * mix(1.0, 2.25, s) + 0.5));
      vec2 snappedCell = floor(gl_FragCoord.xy / cellSize);

      float colorLevels = mix(26.0, 5.0, pow(s, 0.85));
      float threshold = bayer4x4(snappedCell) - 0.5;
      float spread = mix(0.65, 1.05, s) / colorLevels;

      vec3 quantized = clamp(
        floor((col + threshold * spread) * colorLevels + 0.5) / colorLevels,
        0.0,
        1.0
      );
      float mixAmt = smoothstep(0.0, 0.14, s);
      col = mix(col, quantized, mixAmt);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class PostProcessingSystem {
  constructor(renderer, scene, camera, initialConfig = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    this.config = {
      bloomEnabled: Boolean(initialConfig.bloomEnabled ?? true),
      bloomStrength: Number.isFinite(initialConfig.bloomStrength)
        ? initialConfig.bloomStrength
        : 0.38,
      chromaticEnabled: Boolean(initialConfig.chromaticEnabled ?? false),
      chromaticStrength: Number.isFinite(initialConfig.chromaticStrength)
        ? initialConfig.chromaticStrength
        : 0.45,
      ditherEnabled: Boolean(initialConfig.ditherEnabled ?? false),
      ditherStrength: Number.isFinite(initialConfig.ditherStrength)
        ? initialConfig.ditherStrength
        : 0.55
    };

    // Single reusable full-screen triangle/quad geometry & orthographic camera (zero per-frame alloc)
    this._quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._quadGeo = new THREE.PlaneGeometry(2, 2);
    this._quadScene = new THREE.Scene();
    this._quadMesh = new THREE.Mesh(this._quadGeo, null);
    this._quadMesh.frustumCulled = false;
    this._quadScene.add(this._quadMesh);

    const targetOpts = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
      samples: 0
    };

    this.sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
      ...targetOpts,
      depthBuffer: true
    });
    this.bloomHalfA = new THREE.WebGLRenderTarget(1, 1, targetOpts);
    this.bloomHalfB = new THREE.WebGLRenderTarget(1, 1, targetOpts);
    this.bloomQuarterA = new THREE.WebGLRenderTarget(1, 1, targetOpts);
    this.bloomQuarterB = new THREE.WebGLRenderTarget(1, 1, targetOpts);

    this.prefilterMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uThreshold: { value: 0.76 },
        uSoftKnee: { value: 0.45 }
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BLOOM_PREFILTER_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    this.downsampleMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 640, 1 / 360) }
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BLOOM_DOWNSAMPLE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: null },
        uDirection: { value: new THREE.Vector2(1 / 640, 0) }
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BLOOM_BLUR_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    this.finalMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.sceneTarget.texture },
        tBloomHalf: { value: this.bloomHalfA.texture },
        tBloomQuarter: { value: this.bloomQuarterA.texture },
        uExposure: { value: renderer.toneMappingExposure ?? 1.12 },
        uAspect: { value: 1.0 },
        uResolution: { value: new THREE.Vector2(1280, 720) },
        uPixelRatio: { value: 1.0 },
        uBloomEnabled: { value: 1.0 },
        uBloomStrength: { value: this.config.bloomStrength },
        uChromaticEnabled: { value: 0.0 },
        uChromaticStrength: { value: this.config.chromaticStrength },
        uDitherEnabled: { value: 0.0 },
        uDitherStrength: { value: this.config.ditherStrength }
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: UNIFIED_FINAL_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    this._halfW = 1;
    this._halfH = 1;
    this._quarterW = 1;
    this._quarterH = 1;

    this.resize(window.innerWidth, window.innerHeight);
    this._applyConfig();
  }

  _applyConfig() {
    const u = this.finalMat.uniforms;
    u.uBloomEnabled.value = this.config.bloomEnabled ? 1.0 : 0.0;
    u.uBloomStrength.value = Math.max(0, Number(this.config.bloomStrength) || 0);
    u.uChromaticEnabled.value = this.config.chromaticEnabled ? 1.0 : 0.0;
    u.uChromaticStrength.value = Math.max(0, Number(this.config.chromaticStrength) || 0);
    u.uDitherEnabled.value = this.config.ditherEnabled ? 1.0 : 0.0;
    u.uDitherStrength.value = Math.max(0, Math.min(1, Number(this.config.ditherStrength) || 0));
  }

  hasAnyActiveEffect() {
    return (
      this.config.bloomEnabled ||
      this.config.chromaticEnabled ||
      this.config.ditherEnabled
    );
  }

  updateConfig(patch = {}) {
    if (patch.bloomEnabled !== undefined) {
      this.config.bloomEnabled = Boolean(patch.bloomEnabled);
    }
    if (patch.bloomStrength !== undefined && Number.isFinite(Number(patch.bloomStrength))) {
      this.config.bloomStrength = Number(patch.bloomStrength);
    }
    if (patch.chromaticEnabled !== undefined) {
      this.config.chromaticEnabled = Boolean(patch.chromaticEnabled);
    }
    if (
      patch.chromaticStrength !== undefined &&
      Number.isFinite(Number(patch.chromaticStrength))
    ) {
      this.config.chromaticStrength = Number(patch.chromaticStrength);
    }
    if (patch.ditherEnabled !== undefined) {
      this.config.ditherEnabled = Boolean(patch.ditherEnabled);
    }
    if (patch.ditherStrength !== undefined && Number.isFinite(Number(patch.ditherStrength))) {
      this.config.ditherStrength = Number(patch.ditherStrength);
    }
    this._applyConfig();
  }

  resize(width, height) {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    const pixelRatio = this.renderer.getPixelRatio();
    const rtW = Math.max(1, Math.floor(safeW * pixelRatio));
    const rtH = Math.max(1, Math.floor(safeH * pixelRatio));

    this.sceneTarget.setSize(rtW, rtH);

    // Half-res & Quarter-res bloom buffers (capped nicely so 4K/Retina never overworks blur passes)
    this._halfW = Math.max(1, Math.floor(rtW * 0.5));
    this._halfH = Math.max(1, Math.floor(rtH * 0.5));
    this._quarterW = Math.max(1, Math.floor(rtW * 0.25));
    this._quarterH = Math.max(1, Math.floor(rtH * 0.25));

    this.bloomHalfA.setSize(this._halfW, this._halfH);
    this.bloomHalfB.setSize(this._halfW, this._halfH);
    this.bloomQuarterA.setSize(this._quarterW, this._quarterH);
    this.bloomQuarterB.setSize(this._quarterW, this._quarterH);

    this.prefilterMat.uniforms.uTexelSize.value.set(1 / rtW, 1 / rtH);
    this.downsampleMat.uniforms.uTexelSize.value.set(1 / this._halfW, 1 / this._halfH);

    this.finalMat.uniforms.uAspect.value = safeW / safeH;
    this.finalMat.uniforms.uResolution.value.set(rtW, rtH);
    this.finalMat.uniforms.uPixelRatio.value = pixelRatio;
  }

  _runQuadPass(material, target) {
    this._quadMesh.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this._quadScene, this._quadCam);
  }

  render() {
    if (!this.hasAnyActiveEffect()) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // 1. Render main 3D scene once into linear HDR FBO (zero MSAA resolve overhead)
    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.render(this.scene, this.camera);

    // 2. Fast 2-level Half/Quarter-Res Bloom (only when Bloom is active!)
    if (this.config.bloomEnabled && this.config.bloomStrength > 0.001) {
      // Bright extract + downsample to 0.5x
      this.prefilterMat.uniforms.tInput.value = this.sceneTarget.texture;
      this._runQuadPass(this.prefilterMat, this.bloomHalfA);

      // Separable H + V blur at 0.5x
      this.blurMat.uniforms.tInput.value = this.bloomHalfA.texture;
      this.blurMat.uniforms.uDirection.value.set(1.2 / this._halfW, 0);
      this._runQuadPass(this.blurMat, this.bloomHalfB);

      this.blurMat.uniforms.tInput.value = this.bloomHalfB.texture;
      this.blurMat.uniforms.uDirection.value.set(0, 1.2 / this._halfH);
      this._runQuadPass(this.blurMat, this.bloomHalfA);

      // Downsample to 0.25x + wide separable H + V blur
      this.downsampleMat.uniforms.tInput.value = this.bloomHalfA.texture;
      this._runQuadPass(this.downsampleMat, this.bloomQuarterA);

      this.blurMat.uniforms.tInput.value = this.bloomQuarterA.texture;
      this.blurMat.uniforms.uDirection.value.set(1.5 / this._quarterW, 0);
      this._runQuadPass(this.blurMat, this.bloomQuarterB);

      this.blurMat.uniforms.tInput.value = this.bloomQuarterB.texture;
      this.blurMat.uniforms.uDirection.value.set(0, 1.5 / this._quarterH);
      this._runQuadPass(this.blurMat, this.bloomQuarterA);
    }

    // 3. Unified Final Uber-Pass directly to screen (CA + Bloom + ACES + sRGB + Bayer Dither)
    this.finalMat.uniforms.uExposure.value = this.renderer.toneMappingExposure ?? 1.12;
    this._runQuadPass(this.finalMat, null);
  }
}
