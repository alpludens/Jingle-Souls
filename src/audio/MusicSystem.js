// Adaptive 3-Phase Christmas Souls Boss Music Engine (v2 — 150 BPM Dark Aggressive Strings)
// "Dance of the Sugar Plum Fairy — Bloodborne Nightmare" (E minor / Phrygian, 150 BPM, 32 bars = 51.200s)
//
// Three sample-locked, equal-loudness (-14.0 LUFS) full-mix parallel tracks with constant-power crossfades
// (ZERO decibel volume jump when Boss arrives or enters Phase 2 — intensity escalates purely via
// frantic violin trills, ferocious 16th-note string staccatos, and dark gothic choir!):
//   - wave  : Fast dark Sugar Plum (Celesta + Harpsichord) + Aggressive Staccato Strings + Eerie Violin Trills
//   - boss1 : Same loudness, continuous shrieking Violin Half-Step Trills + 16th String Assault + Dark Choir/Brass
//   - boss2 : Same loudness, unhinged Dual-Octave Stereo Violin Trill Frenzy + All-String 16th Assault + Soprano Choir
// Plus 3 equal-loudness orchestral one-shot stingers (Boss Enter, Phase 2 Shift, Boss Victory).

import TUNING_DEFAULTS from '../config/tuning.json';

const LOOP_DURATION_SEC = 51.2;

const STEM_URLS = {
  wave: '/audio/stem_wave_base.webm',
  boss1: '/audio/stem_boss_phase1.webm',
  boss2: '/audio/stem_boss_phase2.webm'
};

const STINGER_URLS = {
  bossEnter: '/audio/stinger_boss_enter.webm',
  phase2: '/audio/stinger_phase2.webm',
  victory: '/audio/stinger_victory.webm'
};

// Strictly mutually exclusive 1-of-3 active mixes (each mastered to exact -14.0 LUFS)
const PHASE_GAINS = {
  wave: { wave: 1.0, boss1: 0.0, boss2: 0.0 },
  boss1: { wave: 0.0, boss1: 1.0, boss2: 0.0 },
  boss2: { wave: 0.0, boss1: 0.0, boss2: 1.0 }
};

function buildConstantPowerCurve(fromGain, toGain, steps = 32) {
  const curve = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    // Equal-power cos/sin law so g_out^2 + g_in^2 = 1.0 throughout the crossfade (0.0 dB bump or dip!)
    if (toGain > fromGain) {
      curve[i] = fromGain + (toGain - fromGain) * Math.sin(t * Math.PI * 0.5);
    } else if (toGain < fromGain) {
      curve[i] = toGain + (fromGain - toGain) * Math.cos(t * Math.PI * 0.5);
    } else {
      curve[i] = toGain;
    }
  }
  return curve;
}

export class MusicSystem {
  constructor(ambientAudio, options = {}) {
    this.ambientAudio = ambientAudio;
    this.ctx = null;

    this.enabled = options.enabled ?? TUNING_DEFAULTS.music_enabled;
    this.volume = options.volume ?? TUNING_DEFAULTS.music_volume; // 0.0 .. 1.0

    // State machine
    this.overrideMode = 'auto'; // 'auto' | 'wave' | 'boss1' | 'boss2'
    this.autoPhase = 'wave';
    this.activePhase = 'wave';
    this.bossEnteredPhase2 = false;
    this.hadActiveBoss = false;
    this.isPlaying = false;
    this.isPlayerDead = false;
    this.isToolboxOpen = false;
    this.stingerDuckUntil = 0;

    // Web Audio nodes
    this.graphInitialized = false;
    this.loopsStarted = false;
    this.isLoading = false;
    this.isReady = false;
    this.loadError = null;

    this.rawBytes = new Map();
    this.stemBuffers = {};
    this.stingerBuffers = {};
    this.stemSources = {};
    this.stemGains = {};

    this.musicFilter = null;
    this.duckGain = null;
    this.stingerGain = null;
    this.masterGain = null;
    this.compressor = null;
    this.loopAnchorTime = 0;

    this.onStateChange = null;

    // Start prefetching compressed audio files immediately on page boot
    this._prefetchPromise = this._prefetchAllRawBytes();
  }

  async _prefetchAllRawBytes() {
    const entries = [
      ...Object.entries(STEM_URLS).map(([k, url]) => [`stem:${k}`, url]),
      ...Object.entries(STINGER_URLS).map(([k, url]) => [`stinger:${k}`, url])
    ];

    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
          const buf = await res.arrayBuffer();
          this.rawBytes.set(key, buf);
        } catch (err) {
          console.warn(`[MusicSystem] Prefetch failed for ${url}:`, err);
          this.loadError = err;
        }
      })
    );
  }

  _ensureContextAndGraph() {
    if (this.graphInitialized) return true;

    this.ambientAudio?.unlock();
    const ctx = this.ambientAudio?.ctx;
    if (!ctx) return false;
    this.ctx = ctx;

    // Protective ceiling limiter so stingers + loop transitions never spike in dB
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -12;
    this.compressor.knee.value = 10;
    this.compressor.ratio.value = 4.0;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.16;
    this.compressor.connect(ctx.destination);

    // Master music volume (controlled by Pause slider & toggle)
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this._computeMasterGainValue();
    this.masterGain.connect(this.compressor);

    // Pause / Death / Stinger ducking gain + atmospheric low-pass door filter
    this.duckGain = ctx.createGain();
    this.duckGain.gain.value = 1.0;
    this.duckGain.connect(this.masterGain);

    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 20000;
    this.musicFilter.Q.value = 0.7;
    this.musicFilter.connect(this.duckGain);

    // Per-phase gain faders (all routed cleanly into musicFilter)
    for (const key of ['wave', 'boss1', 'boss2']) {
      const g = ctx.createGain();
      g.gain.value = 0.0;
      g.connect(this.musicFilter);
      this.stemGains[key] = g;
    }

    // Stinger bus calibrated so stingers match loop loudness without volume spikes
    this.stingerGain = ctx.createGain();
    this.stingerGain.gain.value = 0.82;
    this.stingerGain.connect(this.masterGain);

    this.graphInitialized = true;
    return true;
  }

  _computeMasterGainValue() {
    if (!this.enabled) return 0.0;
    const v = Math.max(0, Math.min(1, this.volume));
    // Smooth musical volume taper with generous headroom for game SFX
    return v * v * 0.56;
  }

  async unlockAndStart() {
    if (!this._ensureContextAndGraph()) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (this.loopsStarted) {
      this._applyMixTargets(0.45, false);
      return;
    }
    if (this.isLoading) return;
    this.isLoading = true;

    try {
      await this._prefetchPromise;
      await this._decodeAllBuffers();
      this._startSynchronizedLoops();
      this.isReady = true;
      this._applyMixTargets(0.75, true);
      this.onStateChange?.();
    } catch (err) {
      console.error('[MusicSystem] Audio init error:', err);
      this.loadError = err;
    } finally {
      this.isLoading = false;
    }
  }

  async _decodeAllBuffers() {
    const decodeOne = async (key, url) => {
      let bytes = this.rawBytes.get(key);
      if (!bytes) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
        bytes = await res.arrayBuffer();
      }
      return this.ctx.decodeAudioData(bytes.slice(0));
    };

    const [waveBuf, boss1Buf, boss2Buf, enterBuf, p2Buf, vicBuf] = await Promise.all([
      decodeOne('stem:wave', STEM_URLS.wave),
      decodeOne('stem:boss1', STEM_URLS.boss1),
      decodeOne('stem:boss2', STEM_URLS.boss2),
      decodeOne('stinger:bossEnter', STINGER_URLS.bossEnter).catch(() => null),
      decodeOne('stinger:phase2', STINGER_URLS.phase2).catch(() => null),
      decodeOne('stinger:victory', STINGER_URLS.victory).catch(() => null)
    ]);

    this.stemBuffers = { wave: waveBuf, boss1: boss1Buf, boss2: boss2Buf };
    this.stingerBuffers = { bossEnter: enterBuf, phase2: p2Buf, victory: vicBuf };
  }

  _startSynchronizedLoops() {
    if (this.loopsStarted || !this.ctx) return;

    const startAt = this.ctx.currentTime + 0.06;
    this.loopAnchorTime = startAt;

    for (const key of ['wave', 'boss1', 'boss2']) {
      const buf = this.stemBuffers[key];
      if (!buf) continue;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = 0.0;
      src.loopEnd = Math.min(LOOP_DURATION_SEC, buf.duration);
      src.connect(this.stemGains[key]);
      src.start(startAt);
      this.stemSources[key] = src;
    }

    this.loopsStarted = true;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this._computeMasterGainValue(), this.ctx.currentTime, 0.12);
    }
    this.onStateChange?.();
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, Number(volume) || 0));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this._computeMasterGainValue(), this.ctx.currentTime, 0.08);
    }
    this.onStateChange?.();
  }

  setPhaseOverride(mode) {
    if (!['auto', 'wave', 'boss1', 'boss2'].includes(mode)) return;
    const prevPhase = this.activePhase;
    this.overrideMode = mode;
    this.activePhase = mode === 'auto' ? this.autoPhase : mode;

    if (!this.loopsStarted) {
      this.unlockAndStart();
    } else if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (prevPhase !== this.activePhase) {
      this._applyMixTargets(0.75, true);
    }
    this.onStateChange?.();
  }

  setToolboxOpen(isOpen) {
    this.isToolboxOpen = Boolean(isOpen);
    this._applyMixTargets(0.25, false);
  }

  updateGameState({ isPlaying, isPlayerDead, bossSnapshots = [] }) {
    const playChanged = this.isPlaying !== Boolean(isPlaying);
    const deadChanged = this.isPlayerDead !== Boolean(isPlayerDead);
    this.isPlaying = Boolean(isPlaying);
    this.isPlayerDead = Boolean(isPlayerDead);

    // Evaluate automatic adaptive phase from live Grinch boss status
    let minBossHpRatio = Infinity;
    let aliveBossCount = 0;
    for (const b of bossSnapshots) {
      if (b && b.state !== 'dead' && b.hp > 0) {
        aliveBossCount += 1;
        const r = b.hp / Math.max(1, b.maxHp);
        if (r < minBossHpRatio) minBossHpRatio = r;
      }
    }

    let nextAutoPhase = 'wave';
    if (aliveBossCount > 0) {
      if (minBossHpRatio <= 0.5) {
        if (!this.bossEnteredPhase2) {
          this.bossEnteredPhase2 = true;
          if (this.overrideMode === 'auto') {
            this.playStinger('phase2', { duckSec: 1.0, duckLevel: 0.48 });
          }
        }
        nextAutoPhase = 'boss2';
      } else if (this.bossEnteredPhase2 && minBossHpRatio < 0.65) {
        nextAutoPhase = 'boss2';
      } else {
        this.bossEnteredPhase2 = false;
        nextAutoPhase = 'boss1';
      }
      this.hadActiveBoss = true;
    } else {
      this.bossEnteredPhase2 = false;
      this.hadActiveBoss = false;
      nextAutoPhase = 'wave';
    }

    const autoChanged = nextAutoPhase !== this.autoPhase;
    this.autoPhase = nextAutoPhase;

    const resolvedPhase = this.overrideMode === 'auto' ? this.autoPhase : this.overrideMode;
    const phaseChanged = resolvedPhase !== this.activePhase;
    this.activePhase = resolvedPhase;

    if (phaseChanged || playChanged || deadChanged) {
      const fadeDur = phaseChanged ? (resolvedPhase === 'wave' ? 1.25 : 0.8) : 0.25;
      this._applyMixTargets(fadeDur, phaseChanged);
      if (phaseChanged || autoChanged) {
        this.onStateChange?.();
      }
    } else if (this.ctx && this.stingerDuckUntil > 0 && this.ctx.currentTime >= this.stingerDuckUntil) {
      this.stingerDuckUntil = 0;
      this._applyMixTargets(0.45, false);
    }
  }

  onBossArrived() {
    this.bossEnteredPhase2 = false;
    this.hadActiveBoss = true;
    if (this.overrideMode === 'auto') {
      this.autoPhase = 'boss1';
      this.activePhase = 'boss1';
      this._applyMixTargets(0.75, true);
      this.onStateChange?.();
    }
    this.playStinger('bossEnter', { duckSec: 1.35, duckLevel: 0.48 });
  }

  onBossDefeated() {
    this.bossEnteredPhase2 = false;
    this.playStinger('victory', { duckSec: 3.1, duckLevel: 0.30 });
  }

  onRestartRun() {
    this.bossEnteredPhase2 = false;
    this.hadActiveBoss = false;
    this.isPlayerDead = false;
    this.stingerDuckUntil = 0;
    if (this.overrideMode === 'auto') {
      this.autoPhase = 'wave';
      this.activePhase = 'wave';
    }
    this._applyMixTargets(0.65, true);
    this.onStateChange?.();
  }

  playStinger(name, { duckSec = 1.1, duckLevel = 0.48, gain = 1.0 } = {}) {
    if (!this.enabled || this.volume <= 0.001) return;
    if (!this._ensureContextAndGraph()) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const buf = this.stingerBuffers[name];
    if (!buf) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.stingerGain);
    src.start(now);

    if (duckSec > 0 && this.duckGain) {
      const baseDuck = this._computeEnvironmentDuck();
      const targetDuck = Math.min(baseDuck, duckLevel);
      this.duckGain.gain.cancelScheduledValues(now);
      this.duckGain.gain.setTargetAtTime(targetDuck, now, 0.06);
      this.stingerDuckUntil = now + duckSec;
    }
  }

  _computeEnvironmentDuck() {
    if (this.isPlayerDead) return 0.22;
    if (!this.isPlaying && !this.isToolboxOpen) return 0.42;
    return 1.0;
  }

  _computeFilterCutoff() {
    if (this.isPlayerDead) return 560;
    if (!this.isPlaying && !this.isToolboxOpen) return 1150;
    return 20000;
  }

  _applyMixTargets(durationSec = 0.75, updateStems = true) {
    if (!this.graphInitialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const profile = PHASE_GAINS[this.activePhase] ?? PHASE_GAINS.wave;

    if (updateStems) {
      const dur = Math.max(0.08, durationSec);
      for (const key of ['wave', 'boss1', 'boss2']) {
        const gNode = this.stemGains[key];
        if (!gNode) continue;
        const targetVal = profile[key];
        const currentVal = gNode.gain.value;
        gNode.gain.cancelScheduledValues(now);
        if (Math.abs(targetVal - currentVal) < 0.002) {
          gNode.gain.setValueAtTime(targetVal, now);
        } else {
          const curve = buildConstantPowerCurve(currentVal, targetVal, 32);
          gNode.gain.setValueCurveAtTime(curve, now, dur);
        }
      }
    }

    this.musicFilter?.frequency.setTargetAtTime(this._computeFilterCutoff(), now, 0.22);

    if (now >= this.stingerDuckUntil) {
      this.duckGain?.gain.setTargetAtTime(this._computeEnvironmentDuck(), now, 0.24);
    }

    this.masterGain?.gain.setTargetAtTime(this._computeMasterGainValue(), now, 0.12);
  }

  getSnapshot() {
    let loopProgress = 0;
    if (this.loopsStarted && this.ctx) {
      const elapsed = Math.max(0, this.ctx.currentTime - this.loopAnchorTime);
      loopProgress = (elapsed % LOOP_DURATION_SEC) / LOOP_DURATION_SEC;
    }
    return {
      isReady: this.isReady,
      isLoading: this.isLoading,
      loopsStarted: this.loopsStarted,
      enabled: this.enabled,
      volume: this.volume,
      overrideMode: this.overrideMode,
      autoPhase: this.autoPhase,
      activePhase: this.activePhase,
      loopProgress
    };
  }
}
