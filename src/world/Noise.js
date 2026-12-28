// Deterministic seeded 2D gradient noise + multi-octave terrain FBM

export function hashSeed(seedInput) {
  const str = String(seedInput ?? 'VR-04').trim() || 'VR-04';
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createPRNG(seedNumber) {
  let a = seedNumber >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateRandomSeedCode() {
  const prefixes = ['VR', 'NM', 'FO', 'SH', 'OT', 'MS'];
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

export class SeededNoise2D {
  constructor(seedInput) {
    this.seedString = String(seedInput ?? 'VR-2008');
    this.seed = hashSeed(this.seedString);
    const rand = createPRNG(this.seed);

    // Permutation table (512 entries)
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }

    this.perm = new Uint8Array(512);
    this.gradX = new Float32Array(256);
    this.gradY = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const angle = rand() * Math.PI * 2;
      this.gradX[i] = Math.cos(angle);
      this.gradY[i] = Math.sin(angle);
    }
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
    }

    // Domain offset so distinct seeds start in varied topographic formations
    this.offsetX = (rand() - 0.5) * 4000;
    this.offsetZ = (rand() - 0.5) * 4000;
  }

  static fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  static lerp(a, b, t) {
    return a + t * (b - a);
  }

  noise2D(x, y) {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    const xf = x - X;
    const yf = y - Y;

    const xi = X & 255;
    const yi = Y & 255;

    const u = SeededNoise2D.fade(xf);
    const v = SeededNoise2D.fade(yf);

    const perm = this.perm;
    const gx = this.gradX;
    const gy = this.gradY;

    const aa = perm[perm[xi] + yi];
    const ab = perm[perm[xi] + yi + 1];
    const ba = perm[perm[xi + 1] + yi];
    const bb = perm[perm[xi + 1] + yi + 1];

    const x1 = SeededNoise2D.lerp(
      gx[aa] * xf + gy[aa] * yf,
      gx[ba] * (xf - 1) + gy[ba] * yf,
      u
    );
    const x2 = SeededNoise2D.lerp(
      gx[ab] * xf + gy[ab] * (yf - 1),
      gx[bb] * (xf - 1) + gy[bb] * (yf - 1),
      u
    );

    return SeededNoise2D.lerp(x1, x2, v);
  }

  fbm(x, y, octaves = 4, lacunarity = 2.05, gain = 0.48) {
    let sum = 0;
    let amp = 1.0;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.noise2D(x * freq, y * freq);
      norm += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / norm;
  }

  ridged(x, y, octaves = 3, lacunarity = 2.1, gain = 0.5) {
    let sum = 0;
    let amp = 1.0;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      const n = 1.0 - Math.abs(this.noise2D(x * freq, y * freq));
      sum += amp * n * n;
      norm += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return (sum / norm) * 2.0 - 1.0;
  }
}
