// 5-Wave Christmas Colosseum Campaign & Wave-5 Grinch Boss Director
// - Waves 1-4: 3 Normal Deers in the outer ring + 3 Attack Deers in the middle
// - Timed reinforcements (active waves):
//     * Every 10s: 1 Attack Deer in a random place
//     * Every 20s: 1 Snow Deer in the middle
//     * Every 40s: 1 Explosive Deer in the middle
// - Total alive deer cap: max 8 deers in the arena, reduced to 4 whenever Grinch is present
// - Waves 1-4 completion: a wave ends ONLY when no one except Santa remains (0 alive deers & 0 alive bosses)
// - Final Wave (Wave 5): GRINCH BOSS arrives (666 HP). Defeating Grinch ends the campaign in victory!

import TUNING_DEFAULTS from '../config/tuning.json';

export const MAX_WAVES = 5;

const BOSS_TITLES = [
  'GRINCH',
  'ELDER GRINCH',
  'FROSTBLOOD GRINCH',
  'OMEGA GRINCH'
];

const NON_BOSS_START_NORMAL = 3;
const NON_BOSS_START_ATTACK = 3;
const BOSS_WAVE_START_NORMAL = 2; // Keeps Grinch Healing Move & Santa bites active while leaving room under the 4-deer cap

const ATTACK_DEER_INTERVAL = 10.0;
const SNOW_DEER_INTERVAL = 20.0;
const EXPLOSIVE_DEER_INTERVAL = 40.0;

const MAX_DEERS_NORMAL = 8;
const MAX_DEERS_WITH_GRINCH = 4;

export class WaveDirector {
  constructor(arena, reindeerSystem, monsterSystem, callbacks = {}) {
    this.arena = arena;
    this.reindeerSystem = reindeerSystem;
    this.monsterSystem = monsterSystem;
    this.callbacks = callbacks;

    // 5-Wave Campaign with Grinch Final Boss on Wave 5 (plus 'sandbox' test mode)
    this.mode = 'endless'; // 'endless' (5-wave campaign) | 'sandbox'
    this.maxWaves = MAX_WAVES;
    this.bossWaveInterval = MAX_WAVES;
    this.firstBossDelay = TUNING_DEFAULTS.wave_firstBossDelay; // Kept for legacy toolbox slider compatibility
    this.bossInterval = TUNING_DEFAULTS.wave_bossInterval;
    this.lastPlayerPos = null;

    this.reset();
  }

  setMode(mode) {
    this.mode = mode === 'sandbox' ? 'sandbox' : 'endless';
  }

  isSandbox() {
    return this.mode === 'sandbox';
  }

  reset(mode = null) {
    if (mode !== null && mode !== undefined) {
      this.setMode(mode);
    }
    this.survivalTime = 0;
    this.wave = 0;
    this.kills = 0;
    this.bossKills = 0;
    this.score = 0;
    this.bossTier = 0;
    this.nextBossWave = this.maxWaves;
    this.victoryTriggered = false;

    // Wave state machine: 'intermission' | 'active' | 'victory' | 'sandbox'
    this.phase = this.mode === 'sandbox' ? 'sandbox' : 'intermission';
    this.intermissionTimer = 1.6;
    this.gateCursor = 0;
    this.bossSpawnPending = false;

    // Active-wave periodic reinforcement timers
    this.attackSpawnTimer = 0;
    this.snowSpawnTimer = 0;
    this.explosiveSpawnTimer = 0;
  }

  setTimers({ firstBossDelay, bossInterval } = {}) {
    if (firstBossDelay !== undefined && Number.isFinite(firstBossDelay)) {
      this.firstBossDelay = Math.max(10, firstBossDelay);
    }
    if (bossInterval !== undefined && Number.isFinite(bossInterval)) {
      this.bossInterval = Math.max(30, bossInterval);
    }
  }

  isGrinchPresent() {
    return this.bossSpawnPending || this.monsterSystem.getAliveCount() > 0;
  }

  getCurrentDeerCap() {
    return this.isGrinchPresent() ? MAX_DEERS_WITH_GRINCH : MAX_DEERS_NORMAL;
  }

  onReindeerKilled(deer) {
    this.kills += 1;
    const pts =
      deer?.variant === 'bomber'
        ? 160
        : deer?.variant === 'snow'
          ? 130
          : deer?.variant === 'attack'
            ? 120
            : 50;
    this.score += pts;
  }

  onBossKilled(boss) {
    this.bossKills += 1;
    this.kills += 1;
    this.score += 500 * (boss?.tier ?? 1);

    const isFinalBossVictory =
      this.mode !== 'sandbox' &&
      this.wave >= this.maxWaves &&
      !this.victoryTriggered;

    if (isFinalBossVictory) {
      this.victoryTriggered = true;
      this.phase = 'victory';
      this.intermissionTimer = 0;
      this._resetPeriodicTimers();
      this.score += 200 * this.wave;
      this.callbacks.onBossDefeated?.(boss, { isFinalVictory: true });
      this.callbacks.onCampaignVictory?.(this.getSnapshot(), boss);
      return;
    }

    this.callbacks.onBossDefeated?.(boss, { isFinalVictory: false });
  }

  _trySpawnDeer(variant, zone, { slotIndex = null, slotCount = 1, baseAngle = 0 } = {}) {
    const aliveDeers = this.reindeerSystem.getAliveCount();
    const cap = this.getCurrentDeerCap();
    if (aliveDeers >= cap) {
      return null;
    }

    const avoidPos = this.lastPlayerPos;
    let spot;
    if (zone === 'outer_ring') {
      spot = this.arena.getOuterRingSpawn({ slotIndex, slotCount, baseAngle, avoidPos });
    } else if (zone === 'middle') {
      spot = this.arena.getMiddleSpawn({ slotIndex, slotCount, baseAngle, avoidPos });
    } else {
      spot = this.arena.getRandomArenaSpawn({ avoidPos });
    }

    return this.reindeerSystem.spawnAtPosition(spot.position.x, spot.position.z, spot.yaw, {
      variant,
      statMult: 1.0
    });
  }

  _resetPeriodicTimers() {
    this.attackSpawnTimer = 0;
    this.snowSpawnTimer = 0;
    this.explosiveSpawnTimer = 0;
  }

  _startNextWave() {
    if (this.phase === 'victory' || this.wave >= this.maxWaves) {
      return;
    }

    this.wave += 1;
    this.phase = 'active';
    this._resetPeriodicTimers();

    // Scale max simultaneous charging hostile deer cleanly with wave
    this.reindeerSystem.maxActiveAttackers = Math.min(3, 1 + Math.floor((this.wave + 1) / 3));

    const isBossWave = this.wave === this.maxWaves;
    if (isBossWave) {
      this.nextBossWave = this.maxWaves;
      this.triggerBossNow();
      return;
    }

    // Non-boss wave start (Waves 1-4):
    // 3 Normal Deers summoned in the outer ring + 3 Attack Deers summoned in the middle (subject to deer cap)
    const outerBaseAngle = Math.random() * Math.PI * 2;
    for (let k = 0; k < NON_BOSS_START_NORMAL; k++) {
      this._trySpawnDeer('normal', 'outer_ring', {
        slotIndex: k,
        slotCount: NON_BOSS_START_NORMAL,
        baseAngle: outerBaseAngle
      });
    }

    const middleBaseAngle = outerBaseAngle + Math.PI / 3;
    for (let k = 0; k < NON_BOSS_START_ATTACK; k++) {
      this._trySpawnDeer('attack', 'middle', {
        slotIndex: k,
        slotCount: NON_BOSS_START_ATTACK,
        baseAngle: middleBaseAngle
      });
    }

    const isPreBossWave = this.wave === this.maxWaves - 1;
    const subtitle =
      this.wave === 1
        ? '3 NORMAL (DIŞ HALKA) · 3 SALDIRI (ORTA) · ARENAYI TEMİZLE!'
        : isPreBossWave
          ? 'SON DALGADA GRINCH GELİYOR! · 10s/20s/40s TAKVİYE'
          : '3 NORMAL + 3 SALDIRI · 10s SALDIRI · 20s KAR · 40s PATLAYICI';

    this.callbacks.onWaveStart?.({
      wave: this.wave,
      maxWaves: this.maxWaves,
      count: this.reindeerSystem.getAliveCount(),
      subtitle
    });
  }

  skipToNextWave() {
    if (this.mode === 'sandbox' || this.phase === 'victory' || this.wave >= this.maxWaves) {
      return false;
    }
    this._startNextWave();
    return true;
  }

  async triggerBossNow() {
    this.bossTier += 1;
    this.bossSpawnPending = true;

    const tier = this.bossTier;
    const label =
      tier <= BOSS_TITLES.length ? BOSS_TITLES[tier - 1] : `GRINCH MK.${tier}`;
    const scale = Math.min(1.42, 1.0 + (tier - 1) * 0.14);
    // Exact 666 HP at Wave 5 (Tier 1), scaling cleanly for Wave 10, 15...
    const maxHp = 666 + (tier - 1) * 334;
    const moveSpeed = Math.min(7.2, 5.4 + (tier - 1) * 0.52);

    const gateIdx = (this.gateCursor++) % 4;
    const gate = this.arena.getGateSpawn(gateIdx);
    this.arena.pulseGateGlow(gateIdx);

    try {
      if (this.monsterSystem.getAliveCount() < 3) {
        await this.monsterSystem.spawnAtGate(gate, {
          label,
          tier,
          scale,
          maxHp,
          moveSpeed
        });
      }

      // In Endless mode, place 2 Normal Deers in the outer ring (strictly under the 4-deer Grinch cap)
      // so Grinch's Healing Move & Santa's healing bites remain playable alongside timed reinforcements
      if (this.mode !== 'sandbox') {
        const baseAngle = Math.random() * Math.PI * 2;
        for (let k = 0; k < BOSS_WAVE_START_NORMAL; k++) {
          this._trySpawnDeer('normal', 'outer_ring', {
            slotIndex: k,
            slotCount: BOSS_WAVE_START_NORMAL,
            baseAngle
          });
        }
      }

      this.callbacks.onBossArrived?.({
        tier,
        label,
        gateName: gate.name,
        maxHp
      });
    } finally {
      this.bossSpawnPending = false;
    }
  }

  update(dt, isPlaying, isPlayerDead, playerPos = null) {
    if (playerPos) {
      this.lastPlayerPos = playerPos;
    }

    if (!isPlaying || isPlayerDead) {
      return this.getSnapshot();
    }

    // Campaign already won after defeating Grinch on Wave 5: freeze timer & wave spawns
    if (this.phase === 'victory') {
      return this.getSnapshot();
    }

    this.survivalTime += dt;

    // Empty Test Arena (Sandbox): zero automatic waves, deer, or boss spawns
    if (this.mode === 'sandbox') {
      return this.getSnapshot();
    }

    // 1. Step Intermission or Active Wave
    if (this.phase === 'intermission') {
      this.intermissionTimer -= dt;
      if (this.intermissionTimer <= 0) {
        this._startNextWave();
      }
      return this.getSnapshot();
    }

    if (this.phase === 'active') {
      // Wait for async boss GLB spawn before evaluating clear/timed spawns
      if (this.bossSpawnPending) {
        return this.getSnapshot();
      }

      const aliveDeersBefore = this.reindeerSystem.getAliveCount();
      const aliveBosses = this.monsterSystem.getAliveCount();

      // Waves 1-4 are over once no one except Santa remains in the arena!
      // Wave 5 NEVER advances to Wave 6 (ends in victory as soon as Grinch falls).
      if (aliveDeersBefore === 0 && aliveBosses === 0) {
        if (this.wave >= this.maxWaves) {
          this._resetPeriodicTimers();
          return this.getSnapshot();
        }
        this.phase = 'intermission';
        this.intermissionTimer = 3.8;
        this._resetPeriodicTimers();
        this.score += 200 * this.wave;
        this.callbacks.onWaveCleared?.({
          wave: this.wave,
          maxWaves: this.maxWaves,
          healBonus: 15
        });
        return this.getSnapshot();
      }

      // 2. Periodic Timed Reinforcements (subject to total deer cap: 8, or 4 if Grinch is present)
      // Priority on simultaneous ticks (20s, 40s...): Explosive (40s) -> Snow (20s) -> Attack (10s)
      this.attackSpawnTimer += dt;
      this.snowSpawnTimer += dt;
      this.explosiveSpawnTimer += dt;

      while (this.explosiveSpawnTimer >= EXPLOSIVE_DEER_INTERVAL) {
        this.explosiveSpawnTimer -= EXPLOSIVE_DEER_INTERVAL;
        this._trySpawnDeer('bomber', 'middle');
      }

      while (this.snowSpawnTimer >= SNOW_DEER_INTERVAL) {
        this.snowSpawnTimer -= SNOW_DEER_INTERVAL;
        this._trySpawnDeer('snow', 'middle');
      }

      while (this.attackSpawnTimer >= ATTACK_DEER_INTERVAL) {
        this.attackSpawnTimer -= ATTACK_DEER_INTERVAL;
        this._trySpawnDeer('attack', 'random');
      }
    }

    return this.getSnapshot();
  }

  getSnapshot() {
    const aliveDeers = this.reindeerSystem.getAliveCount();
    const aliveHostileDeer = this.reindeerSystem.getHostileAliveCount();
    const aliveNormalDeer = this.reindeerSystem.getNormalAliveCount();
    const aliveBosses = this.monsterSystem.getAliveCount();
    const totalRemaining = aliveDeers + aliveBosses;

    return {
      mode: this.mode,
      wave: this.wave,
      maxWaves: this.maxWaves,
      isVictory: this.phase === 'victory',
      phase: this.phase,
      intermissionTimer: Math.max(0, this.intermissionTimer),
      survivalTime: this.survivalTime,
      nextBossWave: this.nextBossWave,
      bossTier: this.bossTier,
      activeBossCount: aliveBosses,
      deerCap: this.getCurrentDeerCap(),
      aliveDeers,
      enemiesRemaining: totalRemaining,
      totalActiveEntities: totalRemaining,
      normalDeerCount: aliveNormalDeer,
      hostileDeerCount: aliveHostileDeer,
      attackSpawnRemaining: Math.max(0, ATTACK_DEER_INTERVAL - this.attackSpawnTimer),
      snowSpawnRemaining: Math.max(0, SNOW_DEER_INTERVAL - this.snowSpawnTimer),
      explosiveSpawnRemaining: Math.max(0, EXPLOSIVE_DEER_INTERVAL - this.explosiveSpawnTimer),
      kills: this.kills,
      bossKills: this.bossKills,
      score: this.score
    };
  }
}
