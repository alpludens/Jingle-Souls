import * as THREE from 'three';
import { ArenaSystem, ARENA_RADIUS } from './world/ArenaSystem.js';
import { AtmosphereSystem } from './world/AtmosphereSystem.js';
import { ParticleBursts } from './world/ParticleBursts.js';
import { ReindeerEnemySystem } from './world/ReindeerEnemySystem.js';
import { GrinchBossSystem } from './world/GrinchBossSystem.js';
import { WaveDirector } from './world/WaveDirector.js';
import { SantaCharacterModel } from './player/SantaCharacterModel.js';
import { AshenKnightCharacterModel } from './player/AshenKnightCharacterModel.js';
import { FirstPersonViewModel } from './player/FirstPersonViewModel.js';
import { PlayerController, CHARACTER_PROFILES } from './player/PlayerController.js';
import { CandyCaneHookSystem } from './player/CandyCaneHookSystem.js';
import { CandyRifleSystem } from './combat/CandyRifleSystem.js';
import { SantaStaffSystem } from './combat/SantaStaffSystem.js';
import { ShoulderCamera } from './camera/ShoulderCamera.js';
import { InputManager } from './input/InputManager.js';
import { HudController } from './ui/HudController.js';
import { DashStreakOverlay } from './ui/DashStreakOverlay.js';
import { initDeveloperToolbox } from './ui/developerToolbox.js';
import { SoundEffectsSystem } from './audio/SoundEffectsSystem.js';
import { MusicSystem } from './audio/MusicSystem.js';
import { PostProcessingSystem } from './visuals/PostProcessingSystem.js';
import TUNING_DEFAULTS from './config/tuning.json';

const DEFAULT_SETTINGS = {
  fogDensity: TUNING_DEFAULTS.atmo_fogDensity,
  snowIntensity: TUNING_DEFAULTS.atmo_snowIntensity,
  torchIntensity: TUNING_DEFAULTS.atmo_torchIntensity,
  auroraIntensity: TUNING_DEFAULTS.atmo_auroraIntensity,
  sensitivity: 1.0,
  cameraPerspective: 'tps',
  showReticle: true,
  showHud: true,
  audioEnabled: TUNING_DEFAULTS.sfx_enabled,
  musicEnabled: TUNING_DEFAULTS.music_enabled,
  musicVolume: TUNING_DEFAULTS.music_volume,
  bloomEnabled: TUNING_DEFAULTS.shader_bloomEnabled,
  bloomStrength: TUNING_DEFAULTS.shader_bloomStrength,
  chromaticEnabled: TUNING_DEFAULTS.shader_chromaticEnabled,
  chromaticStrength: TUNING_DEFAULTS.shader_chromaticStrength,
  ditherEnabled: TUNING_DEFAULTS.shader_ditherEnabled,
  ditherStrength: TUNING_DEFAULTS.shader_ditherStrength,
  resolutionScale: TUNING_DEFAULTS.gfx_resolutionScale,
  shadowQuality: TUNING_DEFAULTS.gfx_shadowQuality
};

const MODE_LABELS = {
  1: 'MOD 1: NOEL SWORD CANE (30/45 DMG · RMB SEKIRO PARRY)',
  2: 'MOD 2: CANDY RIFLE (LMB 10 DMG · RMB 100 DMG ROKET JUMP)',
  3: 'MOD 3: SANTA STAFF (LMB NOEL ELFLERİ · RMB KAR KÜRESİ KALKANI)'
};

class JingleSoulsApp {
  constructor() {
    this.settings = { ...DEFAULT_SETTINGS };
    this.gameMode = 'endless'; // 'endless' (5-wave campaign) | 'sandbox'
    this.characterId = 'santa'; // 'santa' | 'ashen_knight'
    this._sandboxBossSpawning = false;
    this.isVictoryPending = false;
    this.victoryDelayTimer = 0;
    this.victoryBurstTimer = 0;
    this.victoryBossPos = new THREE.Vector3();
    this.isVictory = false;
    this.victorySnapshot = null;
    this.canvas = document.getElementById('game-canvas');
    this._caneTipPos = new THREE.Vector3();
    this._uCrookPos = new THREE.Vector3();
    this._lockWorldPos = new THREE.Vector3();
    this._lockCamDir = new THREE.Vector3();
    this._lockToEnt = new THREE.Vector3();
    this.lockTarget = null; // { kind: 'reindeer' | 'boss', entity }
    this.lastHookState = {
      state: 'idle',
      isActive: false,
      isHolding: false,
      isGrappling: false,
      hasTarget: false,
      targetKind: null,
      targetHp: 0,
      isCharging: false,
      chargeRatio: 0,
      bitesRemaining: 0,
      heldVariant: null,
      throwAnimTimer: 0,
      biteAnimTimer: 0,
      hookReady: true,
      hookCooldownRemaining: 0,
      hookCooldownRatio: 1
    };

    this._initRenderer();
    this._initWorld();
    this._initSystems();
    this._bindResize();

    this.clock = new THREE.Clock();
    this._lastFrameTimeMs = 0;
    this.elapsedTime = 0;
    this.hitStopTimer = 0;
    this.hitStopCooldown = 0;

    window.__VR_GAME__ = this;
    requestAnimationFrame(this._animate);
  }

  triggerHitStop(duration = 0.03, { force = false } = {}) {
    if (duration <= 0 || this.player?.isDead || this.isVictory) return;
    if (!force && this.hitStopCooldown > 0 && duration <= this.hitStopTimer) return;
    if (!force && this.hitStopCooldown > 0 && this.hitStopTimer <= 0) return;
    this.hitStopTimer = Math.max(this.hitStopTimer, duration);
    this.hitStopCooldown = Math.max(this.hitStopCooldown, duration + 0.095);
  }

  _computeEffectivePixelRatio(scaleCap = this.settings.resolutionScale) {
    const deviceDpr = window.devicePixelRatio || 1;
    const cap = Number.isFinite(Number(scaleCap)) ? Number(scaleCap) : 1.25;
    if (cap < 1.0) {
      return Math.max(0.5, Math.min(deviceDpr, 1.0) * cap);
    }
    return Math.max(0.5, Math.min(deviceDpr, cap));
  }

  setResolutionScale(scaleCap) {
    const cap = Number.isFinite(Number(scaleCap)) ? Number(scaleCap) : 1.25;
    this.settings.resolutionScale = cap;
    this.renderer.setPixelRatio(this._computeEffectivePixelRatio(cap));
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.postProcessing?.resize(w, h);
  }

  setShadowQuality(quality) {
    const normalized = quality === 'low' || quality === 'high' ? quality : 'medium';
    this.settings.shadowQuality = normalized;
    this.atmosphere?.setShadowQuality?.(normalized);
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(this._computeEffectivePixelRatio(this.settings.resolutionScale));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = TUNING_DEFAULTS.atmo_exposure;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      TUNING_DEFAULTS.atmo_cameraFov,
      window.innerWidth / window.innerHeight,
      0.06,
      260
    );
    this.scene.add(this.camera);

    this.postProcessing = new PostProcessingSystem(this.renderer, this.scene, this.camera, {
      bloomEnabled: this.settings.bloomEnabled,
      bloomStrength: this.settings.bloomStrength,
      chromaticEnabled: this.settings.chromaticEnabled,
      chromaticStrength: this.settings.chromaticStrength,
      ditherEnabled: this.settings.ditherEnabled,
      ditherStrength: this.settings.ditherStrength
    });
  }

  _initWorld() {
    this.arena = new ArenaSystem(this.scene, { radius: ARENA_RADIUS });

    this.atmosphere = new AtmosphereSystem(this.scene, {
      arena: this.arena,
      fogColor: 0x091324,
      fogDensity: this.settings.fogDensity,
      snowIntensity: this.settings.snowIntensity,
      torchIntensity: this.settings.torchIntensity,
      auroraIntensity: this.settings.auroraIntensity,
      shadowQuality: this.settings.shadowQuality,
      arenaRadius: ARENA_RADIUS
    });

    this.particles = new ParticleBursts(this.scene);
  }

  _initSystems() {
    this.audio = new SoundEffectsSystem();
    this.audio.setEnabled(this.settings.audioEnabled);

    this.dashStreaks = new DashStreakOverlay(document.getElementById('dash-streaks-canvas'));

    this.music = new MusicSystem(this.audio, {
      enabled: this.settings.musicEnabled,
      volume: this.settings.musicVolume
    });

    this.player = new PlayerController(this.arena, {
      onSlashStart: (comboStep) => {
        this.audio.playSlash(comboStep, { heavy: this.characterId === 'ashen_knight' });
      },
      onEstusStart: ({ chargesRemaining, maxCharges }) => {
        this.audio.playEstusDrink();
        const origin = this.player.position.clone().add(new THREE.Vector3(0, 1.05, 0));
        this.particles.spawnBurst(origin, {
          count: 26,
          palette: ['amber', 'gold', 'white'],
          speed: 3.6,
          upward: 4.8,
          life: 0.85,
          scale: 1.05
        });
        this.particles.spawnBlastWave(this.player.position.clone().add(new THREE.Vector3(0, 0.35, 0)), 2.2, 0xffa62b);
        this.hud.showToast(`ESTUS İKSİRİ (${chargesRemaining}/${maxCharges})`, 1.35);
      },
      onParryStart: () => {
        this.audio.playParry();
        this.character.snapParryPose();
        this.character.sword.triggerParryFlash();
        this.fpViewModel?.snapParryPose();
        this.fpViewModel?.triggerParryFlash();
        this.hud.triggerParryFlash();
      },
      onParryEnd: () => {
        this.character.sword.fadeParryFlash();
        this.fpViewModel?.fadeParryFlash();
      },
      onPlayerDamaged: (amount, _hp, _ko, meta = {}) => {
        if (meta.isDoT) {
          this.audio.playFrostTick();
          this.shoulderCamera.addShake(0.05);
        } else if (meta.isWallSlam) {
          this.hud.triggerDamageFlash();
        } else {
          this.audio.playPlayerDamage();
          this.hud.triggerDamageFlash();
          this.shoulderCamera.addShake(Math.min(0.45, amount * 0.015));
        }
      },
      onBossWallSlam: ({ damage, kind, worldPos }) => {
        this.audio.playWallSlam();
        this.audio.playPlayerDamage();
        this.shoulderCamera.addShake(0.58);
        this.particles.spawnBlastWave(worldPos, 3.6, 0xff4218);
        this.particles.spawnBurst(worldPos, {
          count: 34,
          palette: ['red', 'white', 'ice', 'brown', 'amber'],
          speed: 11.5,
          upward: 5.5,
          life: 0.72,
          scale: 1.35
        });
        const label = kind === 'boulder' ? `-${damage} KAYA!` : `-${damage} DUVAR!`;
        this.hud.spawnFloatingText(worldPos, label, 'finisher');
        this.hud.showToast(
          kind === 'boulder'
            ? `KAYAYA ÇARPTIN! (-${damage} HP)`
            : `DAĞ DUVARINA ÇARPTIN! (-${damage} HP)`,
          1.9
        );
      },
      onPlayerHealed: (gained) => {
        const pos = this.player.position.clone().add(new THREE.Vector3(0, 1.9, 0));
        this.hud.spawnFloatingText(pos, `+${gained} HP`, 'heal');
      },
      onPlayerDeath: (meta = {}) => {
        if (this.isVictoryPending || this.isVictory) return;
        this.lockTarget = null;
        this.dashStreaks?.reset();
        this.hook.releaseGently(false);
        this.staffWeapon.forceStopActive(false);
        this.audio.playMonsterRoar();
        this.input.requestPause(true);
        const snap = this.waveDirector.getSnapshot();
        this.hud.showGameOver({ ...snap, deathCause: meta?.cause ?? 'combat' });
      },
      onDashStart: (pos, dir) => {
        this.audio.playDash();
        this.dashStreaks?.trigger(dir, this.camera);
        const trailOrigin = pos.clone().add(new THREE.Vector3(0, 0.85, 0));
        this.particles.spawnBurst(trailOrigin, {
          count: 14,
          palette: ['white', 'ice', 'cyan'],
          speed: 5.5,
          upward: 1.8,
          life: 0.36,
          scale: 0.85
        });
        this.particles.spawnConfettiCone(trailOrigin, dir.clone().negate(), {
          count: 8,
          spread: 0.45,
          speed: 7.5
        });
      }
    });

    const charCallbacks = {
      onFootstep: (intensity, isCrouched, isLanding) => {
        this.audio.playFootstep(intensity, isCrouched, isLanding);
      }
    };
    this.characters = {
      santa: new SantaCharacterModel(this.scene, charCallbacks),
      ashen_knight: new AshenKnightCharacterModel(this.scene, charCallbacks)
    };
    this.characters.ashen_knight.setVisible(false);
    this.character = this.characters[this.characterId];

    this.reindeer = new ReindeerEnemySystem(this.scene, this.arena, this.particles, {
      onDamageEvent: ({ worldPos, amount, isFinisher }) => {
        this.hud.spawnFloatingText(
          worldPos,
          `-${amount}`,
          isFinisher ? 'finisher' : 'normal'
        );
      },
      onImpactAudio: (intensity, meta = {}) => {
        this.audio.playHit(intensity, meta);
        const isFinisher = Boolean(meta.isFinisher);
        const isKill = Boolean(meta.isKill);
        const isSlam = meta.kind === 'slam';
        const shake = isFinisher ? 0.24 : isSlam ? 0.2 : isKill ? 0.16 : 0.1;
        const fovKick = isFinisher ? 1.85 : isSlam ? 1.35 : isKill ? 1.2 : 0.65;
        this.shoulderCamera.addImpactPunch(shake, fovKick, meta.hitDir ?? null);
        const stopDur = isKill
          ? isFinisher
            ? 0.074
            : 0.048
          : isFinisher
            ? 0.064
            : isSlam
              ? 0.042
              : 0.028;
        this.triggerHitStop(stopDur, { force: isFinisher || isKill });
      },
      onTelegraphAudio: () => {
        this.audio.playTelegraphWarning();
      },
      onSekiroParry: (_deer, contactPos) => {
        this.player.onSuccessfulSekiroParry();
        this.audio.playSekiroParry();
        this.character.sword.triggerSekiroDeflect();
        this.fpViewModel?.triggerSekiroDeflect();
        this.hud.triggerSekiroParryFlash();
        this.hud.spawnFloatingText(contactPos, 'PARRY!', 'parry');
        this.shoulderCamera.addImpactPunch(0.24, 1.5);
        this.triggerHitStop(0.055, { force: true });
      },
      onShieldDeflect: (_deer, contactPos) => {
        this.staffWeapon.triggerBasicDeflect(contactPos);
      },
      onPlayerAttacked: (dmg, knockback, contactPos) => {
        const applied = this.player.applyIncomingDamage(dmg, knockback);
        if (applied) {
          this.hud.spawnFloatingText(contactPos, `-${dmg}`, 'finisher');
        }
      },
      onReindeerKilled: (deer) => {
        this.waveDirector.onReindeerKilled(deer);
      },
      onDeerCliffFall: () => {
        this.hud.showToast('GEYİK UÇURUMDAN FIRLATILDI!', 1.5);
      },
      onSnowTrailSlow: (duration) => {
        this.player.applyFrostSlow(duration);
      },
      onSnowTrailDamage: (dmg, hitPos) => {
        if (this.player.applyDoTDamage(dmg)) {
          this.hud.spawnFloatingText(hitPos, `-${dmg} DON!`, 'shield');
        }
      },
      onIceShatter: () => {
        this.audio.playIceShatter();
        this.shoulderCamera.addImpactPunch(0.28, 1.5);
        this.triggerHitStop(0.042, { force: true });
      },
      onIceSpikeHit: ({ worldPos, amount, isBoss, isKill, targetVariant, hitDir }) => {
        if (!isBoss) {
          this.audio.playHit(1.0, { kind: 'ice', isKill, targetVariant });
          this.shoulderCamera.addImpactPunch(isKill ? 0.15 : 0.08, isKill ? 1.05 : 0.45, hitDir ?? null);
          if (isKill) this.triggerHitStop(0.042, { force: true });
          this.hud.spawnFloatingText(worldPos, `-${amount} BUZ!`, 'shield');
        }
      },
      onBombTick: (urgent) => {
        this.audio.playBombTick(urgent);
      },
      onBomberDetonate: (blastPos, radius, enemyDamage, santaDamage = 60, deer = null) => {
        this.monsters.applyAreaExplosion(blastPos, radius, enemyDamage);
        this.audio.playRocketExplosion();
        this.shoulderCamera.addShake(0.44);
        this.hud.showToast('PATLAYICI GEYİK PATLADI!', 1.5);

        // If Santa was holding the armed bomb when it exploded in his hands, release immediately + 3s CD
        if (deer && this.hook.heldDeer === deer) {
          this.hook.heldDeer = null;
          this.hook.lockedTarget = null;
          this.hook.targetKind = null;
          this.hook.isCharging = false;
          this.hook.chargeTime = 0;
          this.hook.state = 'idle';
          this.hook.hookCooldown = 3.0;
          this.hook._hideVisuals();
        }

        // Heavy explosion interacts with Santa (60 dmg + knockback, OR breaks Mode 4 Snow Orb Shield!)
        const santaCenter = this.player.position.clone().add(new THREE.Vector3(0, 1.0, 0));
        const distToSanta = santaCenter.distanceTo(blastPos);
        if (!this.player.isDead && distToSanta <= radius) {
          if (this.staffWeapon.isShieldActive) {
            this.staffWeapon.breakShield(santaCenter, 'PATLAYICI GEYİK');
          } else if (!this.player.isParrying) {
            const away = santaCenter.clone().sub(blastPos);
            away.y = 0;
            if (away.lengthSq() > 0.001) away.normalize();
            else away.set(0, 0, 1);
            const kb = new THREE.Vector3(away.x * 16.0, 7.2, away.z * 16.0);
            const applied = this.player.applyIncomingDamage(santaDamage, kb);
            if (applied) {
              this.hud.spawnFloatingText(santaCenter, `-${santaDamage} PATLAMA!`, 'finisher');
            }
          }
        }
      }
    });

    this.monsters = new GrinchBossSystem(this.scene, this.arena, this.particles, this.reindeer, {
      onDamageEvent: ({ worldPos, amount, label, isFinisher, isKill, boss }) => {
        this.hud.spawnFloatingText(
          worldPos,
          label ?? `-${amount}`,
          isFinisher ? 'finisher' : 'normal'
        );
        const isCampaignFinalKill =
          isKill &&
          this.gameMode !== 'sandbox' &&
          this.waveDirector.wave >= this.waveDirector.maxWaves;
        if (isKill && !isCampaignFinalKill) {
          this.hud.showToast(`${boss?.label ?? 'GRINCH'} ALT EDİLDİ!`, 2.2);
        }
      },
      onBossKilled: (boss) => {
        this.waveDirector.onBossKilled(boss);
        this.player.heal(25);
      },
      onBossStrikePlayer: ({ outcome, worldPos, damage, kind }) => {
        if (outcome === 'parried') {
          this.audio.playSekiroParry();
          this.audio.playMonsterBellJingle(0.95);
          this.character.sword.triggerSekiroDeflect();
          this.fpViewModel?.triggerSekiroDeflect();
          this.hud.triggerSekiroParryFlash();
          this.hud.spawnFloatingText(worldPos, 'PARRY!', 'parry');
          this.shoulderCamera.addImpactPunch(0.26, 1.7);
          this.triggerHitStop(0.058, { force: true });
        } else if (outcome === 'shield_block') {
          this.staffWeapon.triggerBasicDeflect(worldPos);
        } else if (outcome === 'shield_break') {
          const src = kind === 'unparryable_jump' ? 'GRINCH ZIPLAMA' : 'GRINCH AĞIR DARBESİ';
          this.staffWeapon.breakShield(worldPos, src);
        } else if (outcome === 'blocked') {
          this.audio.playHit(0.95);
          this.hud.spawnFloatingText(worldPos, `BLOK -${damage}`, 'normal');
        } else {
          this.audio.playHit(1.35);
          const tag =
            kind === 'heavy_unrollable'
              ? `-${damage} AĞIR!`
              : kind === 'unparryable_jump'
                ? `-${damage} ZIPLAMA!`
                : `-${damage} PENÇE!`;
          this.hud.spawnFloatingText(worldPos, tag, 'finisher');
        }
      },
      onBossEvent: ({ kind, worldPos, amount, brokeShield }) => {
        if (kind === 'triple_parry_stun') {
          this.audio.playSekiroParry();
          this.audio.playMonsterRoar();
          this.shoulderCamera.addShake(0.38);
          this.hud.spawnFloatingText(worldPos, '3/3 PARRY · STUN!', 'parry');
          this.hud.showToast('GRINCH 4 SANİYE SERSEMLEDİ!', 2.5);
        } else if (kind === 'grab_caught') {
          if (brokeShield && this.staffWeapon.isShieldActive) {
            this.staffWeapon.breakShield(worldPos, 'GRINCH YAKALAMA');
          } else {
            this.staffWeapon.forceStopActive(false);
          }
          if (this.hook.isActive) {
            this.hook.releaseGently(false);
          }
          this.shoulderCamera.addShake(0.30);
          this.hud.triggerDamageFlash();
          this.hud.spawnFloatingText(worldPos, 'YAKALANDIN!', 'finisher');
          this.hud.showToast(
            brokeShield
              ? 'KAR KÜRESİ DELİNDİ · GRINCH SENİ YAKALADI!'
              : 'GRINCH SENİ YAKALADI! · SHIFT İLE KAÇIN!',
            1.8
          );
        } else if (kind === 'grab_thrown') {
          this.shoulderCamera.addShake(0.38);
          this.hud.showToast('GRINCH SENİ FIRLATTI!', 1.5);
        } else if (kind === 'grab_dodged') {
          this.hud.spawnFloatingText(worldPos, 'SIYRILDI!', 'parry');
        } else if (kind === 'heal_start') {
          this.hud.showToast(
            this.player.swordOnly
              ? 'GRINCH GEYİK YİYOR! · AĞIR KOMBO (3. VURUŞ) İLE KES!'
              : 'GRINCH GEYİK YİYOR! · F KANCA İLE KES!',
            2.3
          );
        } else if (kind === 'heal_interrupted') {
          this.hud.spawnFloatingText(worldPos, 'İYİLEŞME KESİLDİ!', 'parry');
          this.hud.showToast('GRINCH İYİLEŞMESİ ENGELLENDİ!', 1.9);
        } else if (kind === 'healed') {
          const gained = amount ?? 100;
          this.hud.spawnFloatingText(worldPos, `+${gained} HP`, 'heal');
          this.hud.showToast(`GRINCH GEYİK YEDİ (+${gained} HP)!`, 1.7);
        }
      },
      onAudioEvent: (kind, boss, intensity = 1.0, meta = {}) => {
        if (kind === 'roar') {
          this.audio.playMonsterRoar();
          this.shoulderCamera?.addShake(0.32);
        } else if (kind === 'heavy_warn') {
          this.audio.playHeavyWarning();
        } else if (kind === 'grab_warn') {
          this.audio.playGrabWarning();
        } else if (kind === 'grab_catch') {
          this.audio.playGrabCatch();
        } else if (kind === 'grab_throw') {
          this.audio.playGrabThrow();
        } else if (kind === 'slam') {
          this.audio.playBossSlam();
          this.shoulderCamera?.addShake(0.38);
        } else if (kind === 'heal') {
          this.audio.playBite(3);
        } else if (kind === 'step') this.audio.playMonsterStep(boss?.scale ?? 1.0);
        else if (kind === 'attack') this.audio.playMonsterAttack();
        else if (kind === 'hit') {
          const hitMeta = { ...meta, isBoss: true, targetVariant: 'boss' };
          this.audio.playHit(intensity, hitMeta);
          this.audio.playMonsterBellJingle(hitMeta.isFinisher ? 0.72 : 0.42);
          if (hitMeta.kind === 'sword') {
            this.shoulderCamera.addImpactPunch(
              hitMeta.isFinisher ? 0.28 : 0.13,
              hitMeta.isFinisher ? 2.1 : 0.85,
              hitMeta.hitDir ?? null
            );
            this.triggerHitStop(hitMeta.isFinisher ? 0.068 : 0.032, {
              force: Boolean(hitMeta.isFinisher)
            });
          } else if (hitMeta.kind === 'ice') {
            this.shoulderCamera.addImpactPunch(0.11, 0.6, hitMeta.hitDir ?? null);
          }
        } else if (kind === 'bell') {
          this.audio.playHit(intensity, { kind: 'slam', ...meta, isBoss: true, targetVariant: 'boss' });
          this.audio.playMonsterBellJingle(1.1);
          this.shoulderCamera.addImpactPunch(0.28, 1.9);
          this.triggerHitStop(0.055, { force: true });
        } else if (kind === 'death') {
          this.audio.playMonsterDeath();
          this.audio.playKillConfirm(true, meta.kind ?? 'sword');
          this.shoulderCamera.addImpactPunch(0.36, 2.6, meta.hitDir ?? null);
          this.triggerHitStop(0.095, { force: true });
        }
      }
    });

    // Extending Candy Cane Hook (replaces Telekinesis!)
    this.hook = new CandyCaneHookSystem(
      this.scene,
      this.reindeer,
      this.monsters,
      this.arena,
      this.particles,
      {
        onHookLaunch: () => {
          this.audio.playHookLaunch();
        },
        onHookLatch: (kind) => {
          this.audio.playHookLatch(kind);
          if (kind === 'boss') {
            this.audio.playMonsterBellJingle(0.8);
            this.shoulderCamera.addImpactPunch(0.24, 1.5);
            this.triggerHitStop(0.045, { force: true });
          } else {
            this.shoulderCamera.addImpactPunch(0.09, 0.55);
          }
        },
        onHookReel: () => {
          this.audio.playHookReel();
        },
        onBossHooked: (boss, hitPos, killed) => {
          this.hud.spawnFloatingText(hitPos, '-35 GRAPPLE!', 'parry');
          if (killed) {
            this.audio.playKillConfirm(true, 'grapple');
            this.triggerHitStop(0.09, { force: true });
            this.monsters._reportKill(boss);
          }
        },
        onThrow: (charge) => {
          this.audio.playTelekinesisThrow(charge);
        },
        onBite: (res) => {
          this.audio.playBite(res.biteIndex);
          this.player.heal(res.healAmount);
          this.hud.spawnFloatingText(res.worldPos, `ISIRIK ${res.biteIndex}/3`, 'bite');
          this.hud.showToast(`ISIRIK ${res.biteIndex}/3 · ${res.label} (+${res.healAmount} HP)`, 1.45);
        },
        onAttackDeerSplit: (_parts, splitPos) => {
          this.audio.playBloodSplit();
          this.shoulderCamera.addShake(0.24);
          this.hud.spawnFloatingText(splitPos, '3 PARÇAYA AYRILDI!', 'finisher');
          this.hud.showToast("SALDIRI GEYİĞİ PARÇALANDI · LMB İLE 3'LÜ SNIPER BURST!", 1.8);
        },
        onSnowDeerFrozen: (_deer, freezePos) => {
          this.audio.playIceFreeze();
          this.shoulderCamera.addShake(0.14);
          this.hud.spawnFloatingText(freezePos, 'DONMUŞ DİKENLİ!', 'shield');
          this.hud.showToast('KAR GEYİĞİ DONDU · LMB FIRLAT (ÇARPMA = 8 BUZ DİKENİ!)', 1.8);
        },
        onBombArmed: (_deer, armPos) => {
          this.audio.playBombTick(false);
          this.shoulderCamera.addShake(0.12);
          this.hud.spawnFloatingText(armPos, 'FİTİL KURULDU · 3.0s!', 'finisher');
          this.hud.showToast('BOMBA KURULDU (3.0s) · PATLAMADAN LMB İLE FIRLAT!', 1.7);
        },
        onCannotEat: () => {
          this.hud.showToast('SADECE NORMAL GEYİK YENEBİLİR · LMB İLE FIRLAT!', 1.4);
        },
        onSniperShot: (shotIndex, charge) => {
          this.audio.playSniperBlast(shotIndex, charge);
          this.shoulderCamera.addShake(0.22 + charge * 0.14);
        },
        onSniperHit: ({ worldPos, amount, isBoss, isKill, targetVariant, hitDir }) => {
          this.audio.playHit(1.28, { kind: 'sniper', isBoss, isKill, targetVariant });
          if (isBoss && !isKill) {
            this.audio.playMonsterBellJingle(0.55);
          }
          this.shoulderCamera.addImpactPunch(isKill ? 0.24 : 0.16, isKill ? 1.6 : 1.0, hitDir ?? null);
          this.triggerHitStop(isKill ? (isBoss ? 0.09 : 0.055) : 0.038, { force: Boolean(isKill) });
          if (!isBoss) {
            this.hud.spawnFloatingText(worldPos, `-${amount} SNIPER!`, 'finisher');
          }
        }
      }
    );

    // Mode 3: Candy Rifle + TF2 Rocket Jump (damages both Reindeer & Krampus!)
    this.candyWeapon = new CandyRifleSystem(
      this.scene,
      this.arena,
      this.reindeer,
      this.monsters,
      this.particles,
      {
        onCandyFired: () => {
          this.audio.playCandyPop();
          this.player.applyRifleRecoil(0.32);
        },
        onCandyHit: ({ worldPos, amount, isKill, isBoss, targetVariant, hitDir }) => {
          this.audio.playHit(0.95, { kind: 'candy', isKill, isBoss, targetVariant });
          if (isBoss && !isKill) {
            this.audio.playMonsterBellJingle(0.32);
          }
          this.shoulderCamera.addImpactPunch(isKill ? 0.14 : 0.05, isKill ? 0.95 : 0.3, hitDir ?? null);
          if (isKill) {
            this.triggerHitStop(isBoss ? 0.09 : 0.04, { force: true });
          }
          if (!isBoss) {
            this.hud.spawnFloatingText(worldPos, `-${amount}`, 'normal');
          }
        },
        onRocketFired: () => {
          this.audio.playRocketLaunch();
          this.player.applyRifleRecoil(0.92);
        },
        onRocketExplode: (_blastPos, launchedSanta, summary = {}) => {
          this.audio.playRocketExplosion();
          if ((summary.killCount ?? 0) > 0) {
            this.audio.playKillConfirm(Boolean(summary.killedBoss), 'rocket');
          }
          this.shoulderCamera.addImpactPunch(launchedSanta ? 0.34 : 0.26, launchedSanta ? 2.2 : 1.5);
          if ((summary.hitCount ?? 0) > 0) {
            this.triggerHitStop(summary.killCount > 0 ? 0.058 : 0.036, { force: true });
          }
        }
      }
    );

    // Mode 4: Gandalf Christmas Staff (LMB Homing Christmas Elves + RMB Snow Orb Shield Dome)
    this.staffWeapon = new SantaStaffSystem(
      this.scene,
      this.arena,
      this.reindeer,
      this.monsters,
      this.particles,
      {
        onElfCast: () => {
          this.audio.playElfCast();
        },
        onElfHit: ({ worldPos, amount, isBoss, isKill, targetVariant, hitDir }) => {
          this.audio.playElfHit({ isKill, isBoss, targetVariant });
          if (isBoss && !isKill) {
            this.audio.playMonsterBellJingle(0.28);
          }
          this.shoulderCamera.addImpactPunch(isKill ? 0.12 : 0.04, isKill ? 0.85 : 0.22, hitDir ?? null);
          if (isKill) {
            this.triggerHitStop(isBoss ? 0.085 : 0.036, { force: true });
          }
          if (!isBoss) {
            this.hud.spawnFloatingText(worldPos, `-${amount}`, 'normal');
          }
        },
        onShieldUp: () => {
          this.audio.playShieldUp();
        },
        onShieldDeflect: (contactPos) => {
          this.audio.playShieldDeflect();
          this.hud.spawnFloatingText(contactPos, 'KAR KÜRESİ BLOK!', 'shield');
          this.shoulderCamera.addShake(0.12);
        },
        onShieldBreak: (impactPos, sourceLabel) => {
          this.audio.playShieldBreak();
          this.hud.spawnFloatingText(impactPos, 'KALKAN KIRILDI!', 'shield');
          this.hud.showToast(`${sourceLabel} ENGELLENDİ · KAR KÜRESİ KIRILDI (5s CD)`, 1.9);
          this.shoulderCamera.addShake(0.32);
        }
      }
    );

    // 5-Wave Campaign & Wave-5 Grinch Final Boss Director (666 HP on Final Wave 5!)
    this.waveDirector = new WaveDirector(this.arena, this.reindeer, this.monsters, {
      onWaveStart: ({ wave, maxWaves, subtitle }) => {
        this.audio.playWaveHorn(false);
        this.hud.showWaveBanner(`DALGA ${wave}/${maxWaves ?? 5}`, subtitle, {
          kicker: 'YILBAŞI KOLEZYUMU',
          isBoss: false,
          duration: 2.6
        });
      },
      onWaveCleared: ({ wave, maxWaves, healBonus }) => {
        this.player.heal(healBonus);
        const estusGained = this.player.swordOnly ? this.player.refillEstus(1) : 0;
        const estusNote = estusGained > 0 ? ` · +${estusGained} ESTUS` : '';
        this.hud.showToast(`DALGA ${wave}/${maxWaves ?? 5} TEMİZLENDİ · +${healBonus} HP${estusNote}`, 2.2);
      },
      onBossArrived: ({ label, gateName, maxHp }) => {
        this.audio.playWaveHorn(true);
        this.music.onBossArrived();
        this.shoulderCamera.addShake(0.42);
        this.hud.showWaveBanner(label, `${gateName} AÇILDI · ${maxHp} HP`, {
          kicker: this.gameMode === 'sandbox' ? 'BOSS GELDİ!' : 'FİNAL DALGASI · 5/5',
          isBoss: true,
          duration: 3.4
        });
      },
      onBossDefeated: (boss, meta = {}) => {
        this.music.onBossDefeated();
        if (!meta?.isFinalVictory) {
          this.hud.showWaveBanner('BOSS ALT EDİLDİ!', `${boss.label} YENİLDİ · +25 HP`, {
            kicker: 'ZAFER',
            isBoss: false,
            duration: 2.4
          });
        }
      },
      onCampaignVictory: (snapshot, boss) => {
        this._beginCampaignVictory(snapshot, boss);
      }
    });

    this.shoulderCamera = new ShoulderCamera(this.camera, this.arena);
    this.shoulderCamera.setSensitivity(this.settings.sensitivity);
    this.shoulderCamera.setPerspective(this.settings.cameraPerspective);
    this.shoulderCamera.snapToPlayer(this.player.position);

    this.fpViewModel = new FirstPersonViewModel(this.scene, this.camera);
    this.fpViewModel.setCharacter(this.characterId);

    this.hud = new HudController(this.settings, {
      onPlay: () => {
        if (this.player.isDead || this.isVictory) return;
        if (this.gameMode !== 'endless') {
          this.startMode('endless');
          return;
        }
        this.audio.unlock();
        this.music.unlockAndStart();
        this.input.requestPlay();
      },
      onResume: () => {
        if (this.player.isDead || this.isVictory) return;
        this.audio.unlock();
        this.music.unlockAndStart();
        this.input.requestPlay();
      },
      onStartSandbox: () => {
        this.startMode('sandbox');
      },
      onSwitchMode: (targetMode) => {
        this.startMode(targetMode);
      },
      onRestartRun: (opts = {}) => {
        this.restartRun(null, opts);
      },
      onReturnToTitle: () => {
        this.returnToTitleScreen();
      },
      onSelectCharacter: (characterId) => {
        this.setCharacter(characterId);
      },
      onMenuHover: () => {
        this.audio.playMenuHover();
      },
      onMenuConfirm: () => {
        this.audio.playMenuConfirm();
      },
      onMenuBack: () => {
        this.audio.playMenuBack();
      },
      isToolboxOpen: () => Boolean(this.input?.isToolboxOpen),
      onFogChange: (density) => {
        this.settings.fogDensity = density;
        this.atmosphere.setFogDensity(density);
        this.toolbox?.syncExternalSettings?.({ atmo_fogDensity: density });
      },
      onSnowChange: (intensity) => {
        this.settings.snowIntensity = intensity;
        this.atmosphere.setSnowIntensity(intensity);
        this.toolbox?.syncExternalSettings?.({ atmo_snowIntensity: intensity });
      },
      onSensitivityChange: (sens) => {
        this.settings.sensitivity = sens;
        this.shoulderCamera.setSensitivity(sens);
        this.input?.setSensitivity?.(sens);
      },
      onCameraPerspectiveChange: (mode) => {
        this.setCameraPerspective(mode, { silent: true });
      },
      onAudioChange: (enabled) => {
        this.settings.audioEnabled = enabled;
        this.audio.setEnabled(enabled);
        this.toolbox?.syncExternalSettings?.({ sfx_enabled: Boolean(enabled) });
      },
      onMusicVolumeChange: (volume) => {
        this.settings.musicVolume = volume;
        this.music.setVolume(volume);
        this.toolbox?.syncExternalSettings?.({ music_volume: volume });
      },
      onMusicEnabledChange: (enabled) => {
        this.settings.musicEnabled = enabled;
        this.music.setEnabled(enabled);
        this.toolbox?.syncExternalSettings?.({ music_enabled: Boolean(enabled) });
      },
      onShaderChange: (patch = {}) => {
        const toolboxPatch = {};
        if (patch.bloomEnabled !== undefined) {
          this.settings.bloomEnabled = Boolean(patch.bloomEnabled);
          toolboxPatch.shader_bloomEnabled = this.settings.bloomEnabled;
        }
        if (patch.bloomStrength !== undefined) {
          this.settings.bloomStrength = Number(patch.bloomStrength);
          toolboxPatch.shader_bloomStrength = this.settings.bloomStrength;
        }
        if (patch.chromaticEnabled !== undefined) {
          this.settings.chromaticEnabled = Boolean(patch.chromaticEnabled);
          toolboxPatch.shader_chromaticEnabled = this.settings.chromaticEnabled;
        }
        if (patch.chromaticStrength !== undefined) {
          this.settings.chromaticStrength = Number(patch.chromaticStrength);
          toolboxPatch.shader_chromaticStrength = this.settings.chromaticStrength;
        }
        if (patch.ditherEnabled !== undefined) {
          this.settings.ditherEnabled = Boolean(patch.ditherEnabled);
          toolboxPatch.shader_ditherEnabled = this.settings.ditherEnabled;
        }
        if (patch.ditherStrength !== undefined) {
          this.settings.ditherStrength = Number(patch.ditherStrength);
          toolboxPatch.shader_ditherStrength = this.settings.ditherStrength;
        }
        this.postProcessing?.updateConfig(patch);
        this.toolbox?.syncExternalSettings?.(toolboxPatch);
      },
      onResolutionScaleChange: (scaleCap) => {
        this.setResolutionScale(scaleCap);
        this.toolbox?.syncExternalSettings?.({ gfx_resolutionScale: this.settings.resolutionScale });
      },
      onShadowQualityChange: (quality) => {
        this.setShadowQuality(quality);
        this.toolbox?.syncExternalSettings?.({ gfx_shadowQuality: this.settings.shadowQuality });
      },
      onResetDefaults: () => {
        this.settings = { ...DEFAULT_SETTINGS };
        this.atmosphere.setFogDensity(this.settings.fogDensity);
        this.atmosphere.setSnowIntensity(this.settings.snowIntensity);
        this.atmosphere.setTorchIntensity(this.settings.torchIntensity);
        this.atmosphere.setAuroraIntensity(this.settings.auroraIntensity);
        this.setShadowQuality(this.settings.shadowQuality);
        this.setResolutionScale(this.settings.resolutionScale);
        this.shoulderCamera.setSensitivity(this.settings.sensitivity);
        this.input?.setSensitivity?.(this.settings.sensitivity);
        this.setCameraPerspective(this.settings.cameraPerspective, { silent: true });
        this.audio.setEnabled(this.settings.audioEnabled);
        this.music.setEnabled(this.settings.musicEnabled);
        this.music.setVolume(this.settings.musicVolume);
        this.postProcessing?.updateConfig({
          bloomEnabled: this.settings.bloomEnabled,
          bloomStrength: this.settings.bloomStrength,
          chromaticEnabled: this.settings.chromaticEnabled,
          chromaticStrength: this.settings.chromaticStrength,
          ditherEnabled: this.settings.ditherEnabled,
          ditherStrength: this.settings.ditherStrength
        });
        this.toolbox?.syncExternalSettings?.({
          atmo_fogDensity: this.settings.fogDensity,
          atmo_snowIntensity: this.settings.snowIntensity,
          atmo_torchIntensity: this.settings.torchIntensity,
          atmo_auroraIntensity: this.settings.auroraIntensity,
          sfx_enabled: Boolean(this.settings.audioEnabled),
          music_enabled: Boolean(this.settings.musicEnabled),
          music_volume: this.settings.musicVolume,
          shader_bloomEnabled: Boolean(this.settings.bloomEnabled),
          shader_bloomStrength: this.settings.bloomStrength,
          shader_chromaticEnabled: Boolean(this.settings.chromaticEnabled),
          shader_chromaticStrength: this.settings.chromaticStrength,
          shader_ditherEnabled: Boolean(this.settings.ditherEnabled),
          shader_ditherStrength: this.settings.ditherStrength,
          gfx_resolutionScale: this.settings.resolutionScale,
          gfx_shadowQuality: this.settings.shadowQuality
        });
        return this.settings;
      }
    });

    this.input = new InputManager(this.canvas, {
      canResume: () =>
        this.hud.hasStartedOnce &&
        !this.player.isDead &&
        !this.isVictory &&
        !this.hud.isSubviewOpen(),
      onMenuEscape: () => this.hud.handleEscapeKey(),
      onPlayStateChange: (isPlaying) => {
        if (isPlaying) {
          this.audio.unlock();
          this.music.unlockAndStart();
        } else {
          this.hook.isCharging = false;
          this.hook.chargeTime = 0;
          this.player.endParry({ applyCooldown: false, force: true, clearBuffer: true });
          this.staffWeapon.forceStopActive(false);
        }
        if (!this.player.isDead && !this.isVictory && !this.isVictoryPending) {
          this.hud.setOverlayVisible(!isPlaying);
        }
      },
      onJump: () => this.player.queueJump(),
      onDash: () => this.player.triggerDash(),
      onToggleLockOn: () => this._toggleLockOn(),
      onPrimaryDown: () => {
        if (this.player.isDead || this.isVictory || this.player.isGrabbedByBoss || this.player.isBossThrown) return;
        if (this.hook.isHolding) {
          this.hook.startThrowCharge();
        } else if (this.hook.isActive) {
          // Hook is mid-flight / reeling / bursting / grappling
        } else if (this.player.weaponMode === 2) {
          this.candyWeapon.tryFireCandy(this._getCaneTipPos(), this.camera);
        } else if (this.player.weaponMode === 3) {
          // Mode 3 Staff LMB elf channeling runs continuously via activeInput.primaryHeld
        } else {
          this.player.triggerAttack();
        }
      },
      onPrimaryUp: () => {
        if (this.hook.isCharging) {
          this.hook.releaseThrow(this.camera);
        }
      },
      onSecondaryDown: () => {
        if (this.player.isDead || this.isVictory || this.player.isGrabbedByBoss) return;
        if (this.player.isBossThrown) {
          if (this.player.weaponMode === 1) {
            this.player.triggerParry({ isHookActive: this.hook.isActive });
          }
          return;
        }
        if (this.hook.isHolding) {
          this.staffWeapon.lockShieldUntilRelease();
          this.hook.triggerBite();
        } else if (this.hook.isActive) {
          // Buffer Mode 1 parry if RMB is pressed right as hook returns
          if (this.player.weaponMode === 1) {
            this.player.triggerParry({ isHookActive: true });
          }
        } else if (this.player.weaponMode === 2) {
          this.candyWeapon.tryFireCandyRocket(this._getCaneTipPos(), this.camera);
        } else if (this.player.weaponMode === 3) {
          if (!this.staffWeapon.isShieldActive && this.staffWeapon.shieldCooldown > 0.05) {
            this.hud.showToast(
              `KAR KÜRESİ HAZIRLANIYOR (${this.staffWeapon.shieldCooldown.toFixed(1)}s)`,
              0.9
            );
          }
        } else if (this.player.weaponMode === 1) {
          this.player.triggerParry({ isHookActive: false });
        }
      },
      onSecondaryUp: () => {
        this.player.releaseParry();
        this.staffWeapon.onSecondaryReleased();
      },
      onTriggerHook: () => {
        if (this.player.isDead || this.isVictory || this.player.isGrabbedByBoss || this.player.isBossThrown) return;
        if (this.player.swordOnly) {
          this._triggerEstusFlask();
          return;
        }
        if (this.hook.isHolding) {
          this.hook.releaseGently(true);
          return;
        }
        this._launchCaneHook();
      },
      onInteract: () => {
        if (this.player.isDead || this.isVictory || this.player.isGrabbedByBoss || this.player.isBossThrown) return;
        if (this.hook.isHolding) {
          this.hook.releaseGently(true);
        } else if (this.arena.isNearBonfire(this.player.position)) {
          this._interactWithBonfire();
        }
      },
      onSelectMode: (modeNum) => {
        if (this.player.swordOnly) return;
        this._switchWeaponMode(modeNum);
      },
      onScrollMode: (delta) => {
        if (this.player.swordOnly) return;
        const order = [1, 2, 3];
        const idx = order.indexOf(this.player.weaponMode);
        const next = order[(idx + (delta > 0 ? 1 : -1) + order.length) % order.length];
        this._switchWeaponMode(next);
      },
      onToggleCrouch: () => this.player.toggleCrouch(),
      onToggleShoulder: () => {
        if (!this.shoulderCamera.isFirstPersonActive()) {
          this.shoulderCamera.toggleShoulder();
        }
      },
      onTogglePerspective: () => this.toggleCameraPerspective(),
      onToggleReticle: () => this.hud.toggleReticle(),
      onSandboxSpawnBoss: () => this.spawnSandboxBoss(),
      onSandboxSpawnNormalDeer: () => this.spawnSandboxNormalDeer(),
      onSandboxClearArena: () => {
        if (this.gameMode === 'sandbox' && !this.player.isDead) {
          this.clearArenaEntities();
        }
      },
      onSandboxFullHeal: () => this.sandboxFullHeal(),
      onSandboxToggleGodMode: () => {
        if (this.gameMode === 'sandbox' && !this.player.isDead) {
          this.toggleGodMode();
        }
      }
    });
    this.input.setSensitivity(this.settings.sensitivity);

    this.toolbox = initDeveloperToolbox(this);
    this.hud.setGameMode(this.gameMode);
    this.hud.setCharacter(this.characterId, this.player.characterProfile);
    this.toolbox?.syncMode?.(this.gameMode);
    this.toolbox?.syncCharacter?.(this.characterId);
  }

  setCharacter(characterId, { silent = false } = {}) {
    const targetId = CHARACTER_PROFILES[characterId] ? characterId : 'santa';
    const changed = targetId !== this.characterId;
    this.characterId = targetId;

    // Cleanly cancel non-sword abilities when swapping to sword-only Ashen Knight
    if (CHARACTER_PROFILES[targetId].swordOnly) {
      this.hook.releaseGently(false);
      this.hook.reset();
      this.candyWeapon.clearAll();
      this.staffWeapon.forceStopActive(false);
      this.staffWeapon.clearAll();
    }

    const profile = this.player.setCharacterProfile(targetId);

    const isFpsActive = Boolean(this.shoulderCamera?.isFirstPersonActive?.());
    for (const [id, model] of Object.entries(this.characters)) {
      const isTarget = id === targetId;
      model.setVisible(isTarget && !isFpsActive);
      if (isTarget) {
        model.syncRootTransform(this.player.position, this.player.lowerYaw);
        model.sword.resetTrail();
      }
    }
    this.character = this.characters[targetId];
    this.fpViewModel?.setCharacter(targetId);
    this.hud.setCharacter(targetId, profile);
    this.toolbox?.syncCharacter?.(targetId);

    if (changed && !silent && this.input.isActive) {
      this.hud.showToast(`KARAKTER: ${profile.name} (${profile.weaponName})`, 1.7);
    }
  }

  setCameraPerspective(mode = 'tps', { silent = false } = {}) {
    const next = mode === 'fps' ? 'fps' : 'tps';
    const changed = next !== this.settings.cameraPerspective;
    this.settings.cameraPerspective = next;
    this.shoulderCamera?.setPerspective(next);
    this.hud?.syncCameraPerspective?.(next);
    this.character?.sword?.resetTrail?.();
    this.fpViewModel?.resetTrail?.();

    if (changed && !silent && this.input?.isActive) {
      this.hud?.showToast(
        next === 'fps' ? 'KAMERA: 1. ŞAHIS (FPS)' : 'KAMERA: 3. ŞAHIS (TPS)',
        1.3
      );
    }
  }

  toggleCameraPerspective() {
    const next = this.settings.cameraPerspective === 'fps' ? 'tps' : 'fps';
    this.setCameraPerspective(next);
  }

  _triggerEstusFlask() {
    const res = this.player.triggerEstus();
    if (!res.ok) {
      if (res.reason === 'empty') {
        this.hud.showToast('ESTUS İKSİRİ TÜKENDİ · MILKFIRE (E) İLE DOLDUR', 1.5);
      } else if (res.reason === 'full') {
        this.hud.showToast('CANIN ZATEN TAMAMEN DOLU', 1.1);
      }
    }
  }

  _getCaneTipPos() {
    if (this.shoulderCamera?.isFirstPersonActive?.() && this.fpViewModel) {
      return this.fpViewModel.getMuzzleWorldPos(this._caneTipPos);
    }
    return this.character.sword.getMuzzleWorldPos(this._caneTipPos);
  }

  _getUCrookPos() {
    if (this.shoulderCamera?.isFirstPersonActive?.() && this.fpViewModel) {
      return this.fpViewModel.getUCrookWorldPos(this._uCrookPos);
    }
    return this.character.sword.getUCrookWorldPos(this._uCrookPos);
  }

  _launchCaneHook() {
    if (this.player.swordOnly) return;
    if (this.hook.isActive) return;
    if (this.hook.hookCooldown > 0.05) {
      this.hud.showToast(`KANCA BEKLEMEDE (${this.hook.hookCooldown.toFixed(1)}s)`, 0.85);
      return;
    }
    this.player.cancelActiveSwordAction();
    if (this.staffWeapon.isShieldActive || this.staffWeapon.isChanneling) {
      this.staffWeapon.forceStopActive(true);
    }
    this.hook.triggerHook(this.camera, this._getUCrookPos());
  }

  _switchWeaponMode(modeNum) {
    if (this.player.swordOnly) return;
    if (modeNum !== 1 && modeNum !== 2 && modeNum !== 3) {
      return;
    }
    if (this.hook.isHolding) {
      this.hook.releaseGently(true);
    }
    if (this.player.weaponMode === 3 && modeNum !== 3) {
      this.staffWeapon.forceStopActive(true);
    }
    if (this.player.setWeaponMode(modeNum)) {
      this.hud.showToast(MODE_LABELS[modeNum], 1.45);
    }
  }

  _isLockTargetValid(ref) {
    if (!ref || !ref.entity) return false;
    const ent = ref.entity;
    if (ref.kind === 'reindeer') {
      if (ent.state === 'dead' || ent.state === 'consumed' || ent.state === 'levitated' || ent.isRemoved) {
        return false;
      }
      if (this.hook.heldDeer === ent || this.hook.lockedTarget === ent) return false;
    } else if (ref.kind === 'boss') {
      if (ent.state === 'dead' || ent.isRemoved) return false;
    }
    const center = ent.getCenterWorldPos(this._lockToEnt);
    return center.distanceTo(this.player.position) <= 38.0;
  }

  _findBestLockOnTarget({ autoSwitch = false, excludeEntity = null } = {}) {
    const maxRange = 32.0;
    this.camera.getWorldDirection(this._lockCamDir).normalize();

    let bestHostile = null;
    let bestHostileScore = -Infinity;
    let bestNormal = null;
    let bestNormalScore = -Infinity;

    // 1. Scan Krampus Bosses (always hostile priority)
    for (const boss of this.monsters.monsters) {
      if (boss === excludeEntity || boss.state === 'dead' || boss.isRemoved) continue;
      boss.getCenterWorldPos(this._lockToEnt);
      const toCam = this._lockToEnt.clone().sub(this.camera.position);
      const dist = this._lockToEnt.distanceTo(this.player.position);
      if (dist > maxRange || dist < 0.8) continue;
      const dot = toCam.normalize().dot(this._lockCamDir);
      if (!autoSwitch && dot < 0.60) continue;

      const score = autoSwitch
        ? -dist + dot * 4.0
        : dot * 3.4 - dist / maxRange + 0.15;
      if (score > bestHostileScore) {
        bestHostileScore = score;
        bestHostile = { kind: 'boss', entity: boss };
      }
    }

    // 2. Scan Reindeer (Hostile Attack/Snow/Explosive prioritized; Normal Deer fallback on manual lock!)
    for (const deer of this.reindeer.reindeer) {
      if (
        deer === excludeEntity ||
        deer === this.hook.heldDeer ||
        deer === this.hook.lockedTarget ||
        deer.state === 'dead' ||
        deer.state === 'consumed' ||
        deer.state === 'levitated' ||
        deer.isRemoved
      ) {
        continue;
      }
      deer.getCenterWorldPos(this._lockToEnt);
      const toCam = this._lockToEnt.clone().sub(this.camera.position);
      const dist = this._lockToEnt.distanceTo(this.player.position);
      if (dist > maxRange || dist < 0.8) continue;
      const dot = toCam.normalize().dot(this._lockCamDir);

      if (deer.spec.isHostile) {
        if (!autoSwitch && dot < 0.60) continue;
        const score = autoSwitch ? -dist + dot * 3.5 : dot * 3.2 - dist / maxRange;
        if (score > bestHostileScore) {
          bestHostileScore = score;
          bestHostile = { kind: 'reindeer', entity: deer };
        }
      } else if (!autoSwitch && dist <= 26.0 && dot >= 0.78) {
        const score = dot * 3.0 - dist / 26.0;
        if (score > bestNormalScore) {
          bestNormalScore = score;
          bestNormal = { kind: 'reindeer', entity: deer };
        }
      }
    }

    return bestHostile ?? bestNormal;
  }

  _toggleLockOn() {
    if (this.player.isDead || this.isVictory) return;
    if (this.lockTarget) {
      this.lockTarget = null;
      this.audio.playLockOn(false);
      return;
    }
    const candidate = this._findBestLockOnTarget({ autoSwitch: false });
    if (candidate) {
      this.lockTarget = candidate;
      this.audio.playLockOn(true);
    }
  }

  startMode(mode = 'endless') {
    this.gameMode = mode === 'sandbox' ? 'sandbox' : 'endless';
    this.restartRun(this.gameMode);
  }

  returnToTitleScreen() {
    this.isVictoryPending = false;
    this.victoryDelayTimer = 0;
    this.victoryBurstTimer = 0;
    this.isVictory = false;
    this.victorySnapshot = null;

    this.audio.stopSantaHoHoHo();
    this.clearArenaEntities({ silent: true });
    this.dashStreaks?.reset();
    this.player.resetRun({ atBonfire: false });
    this.character.sword.resetTrail();
    this.fpViewModel?.resetTrail();

    this.gameMode = 'endless';
    this.waveDirector.reset('endless');
    this.shoulderCamera.yaw = 0;
    this.shoulderCamera.pitch = -0.14;
    this.shoulderCamera.snapToPlayer(this.player.position);

    this.hud.setGameMode('endless');
    this.toolbox?.syncMode?.('endless');
    this.hud.returnToTitleScreen();
    this.input.requestPause(true);
  }

  clearArenaEntities({ silent = false } = {}) {
    this.hitStopTimer = 0;
    this.hitStopCooldown = 0;
    this.lockTarget = null;
    this.hook.reset();
    this.candyWeapon.clearAll();
    this.staffWeapon.clearAll();
    this.reindeer.clearAll();
    this.monsters.clearAll();
    this.hud.clearPopupsAndBossBars();
    this.music?.onRestartRun?.();
    if (!silent) {
      this.hud.showToast('ARENA TEMİZLENDİ', 1.3);
    }
  }

  async spawnSandboxBoss() {
    if (this.gameMode !== 'sandbox' || this.player.isDead || this._sandboxBossSpawning) return null;
    this._sandboxBossSpawning = true;
    try {
      const boss = await this.spawnGreenMonster();
      if (boss) {
        this.hud.showToast(`${boss.label} SPAWNLANDI (${boss.maxHp} HP)`, 1.6);
      }
      return boss;
    } catch (err) {
      this.hud.showToast(`BOSS YÜKLENEMEDİ: ${err?.message || 'HATA'}`, 1.8);
      return null;
    } finally {
      this._sandboxBossSpawning = false;
    }
  }

  spawnSandboxNormalDeer() {
    if (this.gameMode !== 'sandbox' || this.player.isDead) return null;
    const dist = Math.min(10.0, this.monsters?.config?.spawnDistance ?? 8.5);
    const deer = this.spawnReindeerAhead(dist, 'normal');
    if (deer) {
      this.hud.showToast('NORMAL GEYİK SPAWNLANDI (40 HP)', 1.3);
    }
    return deer;
  }

  sandboxFullHeal() {
    if (this.gameMode !== 'sandbox' || this.player.isDead) return;
    this.player.frostSlowTimer = 0;
    this.player.refillEstus();
    const gained = this.player.heal(this.player.maxHp);
    const charName = this.player.characterProfile?.name ?? 'SANTA';
    if (gained > 0) {
      this.hud.showToast(`${charName} CANI FULLENDİ (+${Math.round(gained)} HP)`, 1.3);
    } else {
      this.hud.showToast(`${charName} CANI ZATEN FULL (${this.player.maxHp} HP)`, 1.1);
    }
  }

  toggleGodMode() {
    const next = !this.player.godMode;
    this.player.godMode = next;
    this.toolbox?.setGodMode?.(next);
    this.hud.showToast(next ? 'GOD MODE: AÇIK (HASARSIZ)' : 'GOD MODE: KAPALI', 1.4);
  }

  _interactWithBonfire() {
    if (this.player.isDead || !this.arena.isNearBonfire(this.player.position)) return;
    const gained = this.player.triggerBonfireRest();
    const bonfirePos = this.arena.getBonfireWorldPos(new THREE.Vector3());
    this.arena.triggerBonfireMilkPulse(1.2);
    this.particles.spawnMilkGraceVortex(bonfirePos, { intensity: 1.15 });
    this.particles.spawnMilkGraceVortex(this.player.position, { intensity: 1.05 });
    this.audio.playMilkGrace(false);
    this.hud.triggerMilkVeil(false);
    this.shoulderCamera.addShake(0.08);
    const bonfireNote = this.player.swordOnly
      ? gained > 0
        ? `MILKFIRE · +${Math.round(gained)} HP & ESTUS (${this.player.estusCharges}/${this.player.estusMax})`
        : `MILKFIRE · CAN DOLU & ESTUS (${this.player.estusCharges}/${this.player.estusMax})`
      : gained > 0
        ? `KURABİYE ADAM MILKFIRE · +${Math.round(gained)} HP YENİLENDİ`
        : 'KURABİYE ADAM MILKFIRE · CAN TAMAMEN DOLU';
    this.hud.showWaveBanner(
      this.player.swordOnly ? 'ATEŞTE DİNLENİLDİ' : 'MILKFIRE',
      bonfireNote,
      {
        kicker: 'MILKFIRE',
        isBoss: false,
        duration: 2.2
      }
    );
  }

  _beginCampaignVictory(snapshot, boss) {
    if (this.isVictoryPending || this.isVictory) return;

    this.isVictoryPending = true;
    this.victoryDelayTimer = 2.0;
    this.victoryBurstTimer = 0.28;
    this.victorySnapshot = snapshot;
    this.player.victoryProtected = true;

    if (boss && typeof boss.getCenterWorldPos === 'function') {
      boss.getCenterWorldPos(this.victoryBossPos);
    } else {
      this.victoryBossPos.copy(this.player.position).add(new THREE.Vector3(0, 2.0, 0));
    }

    // Release active hook / lock-on / projectiles and dissolve remaining deers cleanly
    this.lockTarget = null;
    this.hook.reset();
    this.candyWeapon.clearAll();
    this.staffWeapon.forceStopActive(false);

    const deerPos = new THREE.Vector3();
    for (const deer of this.reindeer.reindeer) {
      if (deer && deer.state !== 'dead' && !deer.isRemoved) {
        deer.getCenterWorldPos(deerPos);
        this.particles.spawnBurst(deerPos, {
          count: 14,
          palette: ['white', 'ice', 'gold'],
          speed: 5.5,
          upward: 3.6,
          life: 0.7,
          scale: 1.0
        });
      }
    }
    this.reindeer.clearAll();

    // Grand 3D confetti & golden spark celebration during Grinch's ~2s death animation
    this.particles.spawnConfettiBurst(this.victoryBossPos, {
      count: 78,
      speed: 12.5,
      upward: 8.5,
      life: 2.2,
      scale: 1.55
    });
    this.particles.spawnSekiroSparks(this.victoryBossPos);
    this.particles.spawnBlastWave(this.victoryBossPos, 9.2, 0xf5c542);

    const santaCelebrationPos = this.player.position.clone().add(new THREE.Vector3(0, 2.4, 0));
    this.particles.spawnConfettiBurst(santaCelebrationPos, {
      count: 40,
      speed: 7.5,
      upward: 5.8,
      life: 2.0,
      scale: 1.25
    });

    this.shoulderCamera.addShake(0.28);
    this.hud.showWaveBanner('GRINCH DEFEATED!', 'CHRISTMAS IS SAVED', {
      kicker: 'VICTORY · WAVE 5/5',
      isBoss: false,
      duration: 2.1
    });
  }

  restartRun(modeOverride = null, { fromDeath = false } = {}) {
    const respawnAtBonfire = Boolean(fromDeath || this.player.isDead);
    if (modeOverride !== null && modeOverride !== undefined) {
      this.gameMode = modeOverride === 'sandbox' ? 'sandbox' : 'endless';
    }
    this.isVictoryPending = false;
    this.victoryDelayTimer = 0;
    this.victoryBurstTimer = 0;
    this.isVictory = false;
    this.victorySnapshot = null;
    this.hitStopTimer = 0;
    this.hitStopCooldown = 0;

    this.audio.unlock();
    this.audio.stopSantaHoHoHo();
    this.music.unlockAndStart();
    this.music.onRestartRun();
    this.lockTarget = null;
    this.dashStreaks?.reset();
    this.hud.hideGameOver();
    this.hud.hideVictory();
    this.hud.setOverlayVisible(false);
    this.hud.clearPopupsAndBossBars();

    this.hook.reset();
    this.candyWeapon.clearAll();
    this.staffWeapon.clearAll();
    this.reindeer.clearAll();
    this.monsters.clearAll();
    const bonfireSpot = this.player.resetRun({ atBonfire: respawnAtBonfire });
    this.character.sword.resetTrail();
    this.fpViewModel?.resetTrail();

    if (bonfireSpot) {
      this.shoulderCamera.yaw = bonfireSpot.cameraYaw;
      this.shoulderCamera.pitch = -0.14;
      this.shoulderCamera.snapToPlayer(this.player.position);

      // Creamy Milky Respawn Animation & Site of Grace VFX at Gingerbread Man Bonfire!
      const bonfirePos = this.arena.getBonfireWorldPos(new THREE.Vector3());
      this.arena.triggerBonfireMilkPulse(1.55);
      this.particles.spawnMilkGraceVortex(bonfirePos, { intensity: 1.35 });
      this.particles.spawnMilkGraceVortex(this.player.position, { intensity: 1.45 });
      this.audio.playMilkGrace(true);
      this.hud.triggerMilkVeil(true);
      this.hud.showWaveBanner(
        'MILKFIRE İLE CANLANDIN',
        'KURABİYE ADAM MILKFIRE · KÖPRÜDEN ZİRVEYE DÖN',
        {
          kicker: 'MILKFIRE',
          isBoss: false,
          duration: 2.6
        }
      );
    } else {
      this.shoulderCamera.yaw = 0;
      this.shoulderCamera.pitch = -0.14;
      this.shoulderCamera.snapToPlayer(this.player.position);
    }

    this.waveDirector.reset(this.gameMode);
    this.hud.setGameMode(this.gameMode);
    this.toolbox?.syncMode?.(this.gameMode);
    this.input.requestPlay();

    if (this.gameMode === 'sandbox' && !bonfireSpot) {
      this.hud.showWaveBanner(
        'BOŞ TEST ARENASI',
        'B: BOSS · N: NORMAL GEYİK · X: TEMİZLE · R: CAN · G: GOD',
        {
          kicker: 'SANDBOX MODU',
          isBoss: false,
          duration: 3.1
        }
      );
    }
  }

  async spawnGreenMonster(overrides = {}) {
    this.audio.unlock();
    this.audio.stopSantaHoHoHo();
    this.music.unlockAndStart();
    const boss = await this.monsters.spawnInFrontOf(this.player.position, this.camera, overrides);
    if (boss) this.music.onBossArrived();
    return boss;
  }

  spawnReindeerAhead(dist = 8.5, variant = 'normal') {
    return this.reindeer.spawnInFrontOf(this.player.position, this.camera, dist, variant);
  }

  _bindResize() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(this._computeEffectivePixelRatio(this.settings.resolutionScale));
      this.renderer.setSize(w, h);
      this.postProcessing?.resize(w, h);
      this.dashStreaks?.resize(w, h);
    });
  }

  _animate = (frameTimeMs) => {
    requestAnimationFrame(this._animate);

    const nowMs =
      typeof frameTimeMs === 'number' && Number.isFinite(frameTimeMs)
        ? frameTimeMs
        : performance.now();
    const rawDt =
      this._lastFrameTimeMs > 0
        ? Math.min(Math.max((nowMs - this._lastFrameTimeMs) * 0.001, 0.0005), 0.05)
        : Math.min(this.clock.getDelta(), 0.05);
    this._lastFrameTimeMs = nowMs;
    let dt = rawDt;
    let vfxDt = rawDt;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      dt = rawDt * 0.06;
      vfxDt = rawDt * 0.32;
    }
    if (this.hitStopCooldown > 0) {
      this.hitStopCooldown = Math.max(0, this.hitStopCooldown - rawDt);
    }
    this.elapsedTime += rawDt;

    // 0. Validate active Middle-Click Lock-On target BEFORE applying free-look deltas
    // so the exact frame lock-on activates never fights a stray mouse delta!
    let lockTargetPos = null;
    if (this.lockTarget) {
      if (!this._isLockTargetValid(this.lockTarget)) {
        const oldEnt = this.lockTarget.entity;
        const wasHooked = oldEnt === this.hook.heldDeer || oldEnt === this.hook.lockedTarget;
        this.lockTarget = wasHooked
          ? null
          : this._findBestLockOnTarget({ autoSwitch: true, excludeEntity: oldEnt });
      }
      if (this.lockTarget) {
        lockTargetPos = this.lockTarget.entity.getCenterWorldPos(this._lockWorldPos);
      }
    }

    const { dx, dy } = this.input.consumeLookDelta();
    if (this.input.isActive && !this.player.isDead && !this.isVictory && !lockTargetPos) {
      if (dx !== 0 || dy !== 0) {
        this.shoulderCamera.applyLookDelta(dx, dy);
        if (this.shoulderCamera.isFirstPersonActive()) {
          this.fpViewModel?.addLookSway(dx, dy);
        }
      }
    }

    const playerLockedOut = this.player.isGrabbedByBoss || this.player.isBossThrown;
    const activeInput =
      this.input.isActive && !this.player.isDead && !this.isVictory && !playerLockedOut
        ? this.input.state
        : {
            forward: false,
            backward: false,
            left: false,
            right: false,
            sprint: false,
            aim: false,
            primaryHeld: false,
            secondaryHeld: false
          };

    // 1. Update Santa locomotion & combat state
    const playerState = this.player.update(
      activeInput,
      this.shoulderCamera.yaw,
      this.shoulderCamera.pitch,
      dt,
      {
        isHookActive: this.hook.isActive,
        isGrappling: this.hook.isGrappling,
        isStaffChanneling: this.staffWeapon.isChanneling,
        isShieldActive: this.staffWeapon.isShieldActive,
        lockTargetPos,
        rawDt
      }
    );

    // 2. Update arena animations & camera (camera always updates at rawDt so shake & aim stay buttery during hit-stop!)
    this.arena.update(this.elapsedTime, dt);
    this.shoulderCamera.update(playerState, rawDt, this.elapsedTime, lockTargetPos, {
      isTitleScreen: this.hud.isTitleScreenActive()
    });

    // 3. Update active character rig (TPS full body OR FPS camera-space arms & sword) for 0-frame-lag weapon anchors!
    const isFpsActive = this.shoulderCamera.isFirstPersonActive();
    if (isFpsActive) {
      if (this.character.root.visible) {
        this.character.setVisible(false);
      }
      this.character.syncRootTransform(this.player.position, this.player.lowerYaw);
      this.fpViewModel.setVisible(true);
      this.fpViewModel.update(playerState, this.lastHookState, dt, this.elapsedTime, rawDt);
    } else {
      this.fpViewModel.setVisible(false);
      if (!this.character.root.visible) {
        this.character.setVisible(true);
      }
      this.character.update(playerState, this.lastHookState, dt, this.camera, rawDt);
    }
    const caneTipPos = this._getCaneTipPos();
    const uCrookPos = this._getUCrookPos();

    // 4. Mode 2 Candy Rifle Autofire when holding LMB
    if (
      activeInput.primaryHeld &&
      playerState.weaponMode === 2 &&
      !this.hook.isActive &&
      !playerState.isDead &&
      !this.isVictory
    ) {
      this.candyWeapon.tryFireCandy(caneTipPos, this.camera);
    }

    // 5. Step Mode 3 Staff (Elves + Snow Orb Shield), F-Key Candy Cane Hook, Candy Rifle, Wave Director, Enemies & Particles
    const staffState = this.staffWeapon.update(
      playerState,
      activeInput,
      uCrookPos,
      this.camera,
      dt,
      this.elapsedTime,
      this.hook.isActive
    );
    playerState.isShieldActive = staffState.isShieldActive;
    playerState.isStaffChanneling = staffState.isChanneling;

    const hookState = playerState.swordOnly
      ? {
          state: 'idle',
          isActive: false,
          isHolding: false,
          isHoldingParts: false,
          isGrappling: false,
          hasTarget: false,
          targetKind: null,
          targetHp: 0,
          isCharging: false,
          chargeRatio: 0,
          bitesRemaining: 0,
          heldVariant: null,
          throwAnimTimer: 0,
          biteAnimTimer: 0,
          hookReady: false,
          hookCooldownRemaining: 0,
          hookCooldownRatio: 1
        }
      : this.hook.update(
          playerState,
          this.player,
          uCrookPos,
          this.camera,
          dt,
          this.elapsedTime
        );
    this.lastHookState = hookState;

    // Emit rising golden-amber Estus ember motes while drinking Estus Flask
    if (playerState.isDrinkingEstus && Math.random() < dt * 26) {
      const ePos = this.player.position.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 0.75, 0.45 + Math.random() * 1.15, (Math.random() - 0.5) * 0.75)
      );
      this.particles.spawnBurst(ePos, {
        count: 1,
        palette: ['amber', 'gold', 'white'],
        speed: 1.4,
        upward: 2.9,
        life: 0.52,
        scale: 0.85
      });
    }

    const weaponState = this.candyWeapon.update(this.player, dt);
    const waveState = this.waveDirector.update(
      dt,
      this.input.isActive,
      playerState.isDead,
      this.player.position
    );

    this.reindeer.update(playerState, this.camera, dt, this.elapsedTime, this.monsters);
    const bossSnapshots = this.monsters.update(playerState, this.player, dt, this.elapsedTime);

    // Zero-frame-lag transform weld when Santa is hoisted in Grinch's giant right hand!
    if (this.player.isGrabbedByBoss) {
      this.character.syncRootTransform(this.player.position, this.player.lowerYaw);
    } else if (this.player.isBossThrown && Math.random() < dt * 34) {
      const trailPos = this.player.position.clone().add(new THREE.Vector3(0, 0.95, 0));
      this.particles.spawnBurst(trailPos, {
        count: 1,
        palette: ['white', 'ice'],
        speed: 3.2,
        upward: 1.4,
        life: 0.34,
        scale: 0.95
      });
    }
    const bombCountdown = this.reindeer.getActiveBombCountdown();
    // Emit trailing creamy milk droplets around Santa throughout the 1.65s Bonfire respawn / rest animation!
    if ((playerState.respawnAnimRatio > 0.05 || playerState.bonfireRestRatio > 0.1) && Math.random() < dt * 22) {
      const mPos = this.player.position.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.25 + Math.random() * 1.2, (Math.random() - 0.5) * 1.1)
      );
      this.particles.spawnBurst(mPos, {
        count: 2,
        palette: ['milk', 'milkCream', 'milkGold'],
        speed: 1.8,
        upward: 3.2,
        life: 0.65,
        scale: 1.05
      });
    }
    // 5B. Step ~2.0s post-Grinch-kill celebration beat before opening Full-Screen Victory Overlay
    if (this.isVictoryPending) {
      this.victoryDelayTimer -= dt;
      this.victoryBurstTimer -= dt;
      if (this.victoryBurstTimer <= 0) {
        this.victoryBurstTimer = 0.34;
        const burstPos = this.victoryBossPos.clone().add(
          new THREE.Vector3((Math.random() - 0.5) * 4.5, 1.0 + Math.random() * 2.2, (Math.random() - 0.5) * 4.5)
        );
        this.particles.spawnConfettiBurst(burstPos, {
          count: 26,
          speed: 8.5,
          upward: 6.2,
          life: 1.6,
          scale: 1.35
        });
      }
      if (this.victoryDelayTimer <= 0) {
        this.isVictoryPending = false;
        this.isVictory = true;
        this.lockTarget = null;
        this.hook.releaseGently(false);
        this.staffWeapon.forceStopActive(false);
        this.input.requestPause(true);
        this.audio.playSantaHoHoHo();
        this.hud.showVictory(this.victorySnapshot ?? waveState);
      }
    }

    this.particles.update(vfxDt);

    // 6. Atmosphere, Wind & Adaptive Christmas Souls Boss Music
    this.atmosphere.update(playerState.position, this.elapsedTime, rawDt);
    this.audio.updateWind(playerState.horizontalSpeed, playerState.position.y);
    this.music.updateGameState({
      isPlaying: this.input.isActive,
      isPlayerDead: playerState.isDead,
      bossSnapshots
    });

    // 7. Collect active off-screen threats for directional HUD warning indicator
    const threats = [
      ...this.reindeer.getActiveThreats(),
      ...this.monsters.getActiveThreats()
    ];

    const nearBonfire = this.arena.isNearBonfire(this.player.position);

    this.hud.update(
      playerState,
      hookState,
      weaponState,
      staffState,
      waveState,
      this.camera,
      this.shoulderCamera.yaw,
      this.shoulderCamera.targetShoulderSide,
      rawDt,
      bossSnapshots,
      threats,
      bombCountdown,
      lockTargetPos,
      nearBonfire
    );

    this.dashStreaks?.update(rawDt);

    this.postProcessing.render();
  };
}

new JingleSoulsApp();
