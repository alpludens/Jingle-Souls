import * as THREE from 'three';

// Midnight Christmas Colosseum HUD Controller:
// Compass, Wave/Enemies/Time/Boss-Countdown/Score strip, Wave & Boss banners,
// Candy Cane Hook target & 3-bite indicator, Santa HP, Rocket cooldown, 1/2/3 Weapon slots,
// Off-screen directional threat arrow, World-projected Boss HP & Damage popups, Pause & Game Over overlays.

const COMPASS_TICK_DEG = 5;
const COMPASS_TICK_PX = 18;
const COMPASS_FULL_TICKS = 360 / COMPASS_TICK_DEG;
const COMPASS_FULL_PX = COMPASS_FULL_TICKS * COMPASS_TICK_PX;
const CHARGE_CIRCUMFERENCE = 2 * Math.PI * 22;
const BOMB_RING_CIRCUMFERENCE = 2 * Math.PI * 26;
const ABILITY_RING_CIRCUMFERENCE = 2 * Math.PI * 28;

const WEAPON_TITLES = {
  1: '1 · NOEL SWORD CANE',
  2: '2 · CANDY RIFLE',
  3: '3 · SANTA STAFF'
};

const ABILITY_SVGS = {
  slash: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 23 C10 14 16 8 24 4"/><path d="M9 22 L22 9"/><path d="M16 21 C20 19 23 15 24 10" stroke-width="1.6" opacity="0.65"/></svg>`,
  parry: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4 L22 8 L21 16 C20 20 17 23 14 25 C11 23 8 20 7 16 L6 8 Z"/><path d="M14 9 L14 19 M10 14 L18 14" stroke-width="1.9"/></svg>`,
  empty: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M8 14 L20 14" opacity="0.65"/></svg>`,
  hook: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22 L16 12"/><path d="M16 12 C19.5 8.5 23 11 21.5 15 C20.5 17 18.5 17.5 17 16.5"/><circle cx="17" cy="16.5" r="1.4" fill="currentColor" stroke="none"/></svg>`,
  throw: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21 C10 13 15 9 22 7"/><path d="M16 6 L23 7 L20 13"/><circle cx="7" cy="21" r="2" fill="currentColor" stroke="none"/></svg>`,
  sniper: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"><circle cx="14" cy="14" r="8"/><path d="M14 3 L14 9 M14 19 L14 25 M3 14 L9 14 M19 14 L25 14"/><circle cx="14" cy="14" r="2" fill="currentColor" stroke="none"/></svg>`,
  eat: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 23 C14 23 5 17.5 5 11.2 C5 8.2 7.4 6 10.2 6 C12 6 13.3 7 14 8.2 C14.7 7 16 6 17.8 6 C20.6 6 23 8.2 23 11.2 C23 17.5 14 23 14 23 Z"/><path d="M14 11 L14 17 M11 14 L17 14" stroke-width="1.9"/></svg>`,
  split: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4 L14 24" stroke-dasharray="3 2.5"/><path d="M9 10 L4 14 L9 18"/><path d="M19 10 L24 14 L19 18"/></svg>`,
  freeze: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3 L14 25 M3 14 L25 14 M6.2 6.2 L21.8 21.8 M21.8 6.2 L6.2 21.8"/><circle cx="14" cy="14" r="2.8" fill="currentColor" stroke="none"/></svg>`,
  bomb: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="16.5" r="7.5"/><path d="M17.5 10.5 L20 8 C21.5 6.5 23 7 24 6"/><path d="M22 3.5 L22.5 5.5 M25 8.5 L23 8" stroke-width="1.8"/></svg>`,
  candy: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"><rect x="8.5" y="9.5" width="11" height="9" rx="4.5" transform="rotate(-32 14 14)"/><path d="M5 17 L8.5 16.5 L7.5 20.5 Z"/><path d="M23 11 L19.5 11.5 L20.5 7.5 Z"/></svg>`,
  rocket: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 5 C21 5 23 7 23 10 L14 19 L9 14 L18 5 Z"/><path d="M9 14 L5 15 L8 19 L9 23 L14 19"/><path d="M5 23 L8 20" stroke-width="2.3"/></svg>`,
  elves: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 19 C9 12 13 7 20 5 L18 19 Z"/><path d="M5 19 L19 19" stroke-width="2.5"/><circle cx="21.5" cy="5.5" r="1.8" fill="currentColor" stroke="none"/><path d="M7 9 L9 9 M8 8 L8 10 M22 14 L24 14 M23 13 L23 15" stroke-width="1.6"/></svg>`,
  snow_orb: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"><path d="M6 19 A8.5 8.5 0 1 1 22 19"/><path d="M5 20 L23 20 L21.5 24 L6.5 24 Z"/><circle cx="11" cy="11" r="1.1" fill="currentColor" stroke="none"/><circle cx="16.5" cy="9.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="14.5" cy="14.5" r="1.2" fill="currentColor" stroke="none"/></svg>`,
  estus: `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4 L17 4 M12 4 L12 8 L8.5 12.5 C7.5 14 7.5 17 8.5 19 L10.5 23 L17.5 23 L19.5 19 C20.5 17 20.5 14 19.5 12.5 L16 8 L16 4"/><path d="M9.5 16.5 Q14 14.5 18.5 16.5 L17 22 L11 22 Z" fill="currentColor" opacity="0.55" stroke="none"/><path d="M14 10.5 L14 13.5" stroke-width="1.7"/></svg>`
};

// Text-free iconic overhead prompts for Grinch Boss telegraphs
const BOSS_PROMPT_SVGS = {
  // Move 1 Hit 3 (Heavy Unrollable Attack): bold #eb8900 amber-orange diamond with exclamation
  heavy: `<svg viewBox="0 0 48 48" fill="none"><polygon points="24,3 45,24 24,45 3,24" fill="rgba(118,56,0,0.92)" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/><path d="M24 12 L24 28" stroke="#fff5e0" stroke-width="4.8" stroke-linecap="round"/><circle cx="24" cy="35.5" r="2.8" fill="#fff5e0"/></svg>`,
  // Move 2 (Unparryable Jump Attack): electric #e3eb00 spiked peril starburst with crossed-out blade
  unparryable: `<svg viewBox="0 0 48 48" fill="none"><polygon points="24,2 29.5,12.5 41,8 36,19.5 46,25 35.5,30 39.5,41.5 28.5,36.5 24,46 19.5,36.5 8.5,41.5 12.5,30 2,25 12,19.5 7,8 18.5,12.5" fill="rgba(74,78,0,0.92)" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M16 32 L32 16" stroke="#fffef0" stroke-width="3.2" stroke-linecap="round"/><path d="M28 15 L33 15 L33 20" stroke="#fffef0" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 14 L34 34" stroke="#e3eb00" stroke-width="4.4" stroke-linecap="round"/></svg>`,
  // Move 5 (Unparryable & Unshieldable Grab Attack): deep crimson claw-grip octagon (MUST ROLL!)
  grab: `<svg viewBox="0 0 48 48" fill="none"><polygon points="15,4 33,4 44,15 44,33 33,44 15,44 4,33 4,15" fill="rgba(116,4,16,0.94)" stroke="currentColor" stroke-width="3.0" stroke-linejoin="round"/><path d="M13 21 C12 13 16 10 19 16 L19 25" stroke="#ffe8eb" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 24 L24 11 C24 9.5 27 10 27 14 L27 24" stroke="#ffe8eb" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M35 21 C36 13 32 10 29 16 L29 25" stroke="#ffe8eb" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 25 C14 33 19 37 24 37 C29 37 34 33 34 25" stroke="#ff475a" stroke-width="3.6" stroke-linecap="round"/><circle cx="24" cy="29.5" r="2.6" fill="#ff0820"/></svg>`,
  // Healing Move (Interruptible by F Hook): bright emerald circle + bold cross
  heal: `<svg viewBox="0 0 48 48" fill="none"><circle cx="24" cy="24" r="19" fill="rgba(10,74,34,0.9)" stroke="currentColor" stroke-width="3.2"/><path d="M24 13 L24 35 M13 24 L35 24" stroke="#eafff1" stroke-width="5.2" stroke-linecap="round"/></svg>`
};

const CARDINAL_LABELS = {
  0: 'N',
  45: 'NE',
  90: 'E',
  135: 'SE',
  180: 'S',
  225: 'SW',
  270: 'W',
  315: 'NW'
};

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export class HudController {
  constructor(initialSettings, callbacks) {
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.gameMode = 'endless'; // 'endless' | 'sandbox'
    this.characterId = 'santa'; // 'santa' | 'ashen_knight'
    this.hasStartedOnce = false;
    this.menuView = 'main'; // 'main' | 'settings' | 'controls'
    this.activeSettingsTab = 'general'; // 'general' | 'shaders'
    this.selectedMenuIndex = 0;
    this.movedTime = 0;
    this.toastTimer = 0;
    this.bannerTimer = 0;
    this.damageFlashTimer = 0;
    this.milkVeilTimer = 0;
    this.popups = [];
    this.bossBars = new Map();
    this.soulsBossBars = new Map();
    this.santaHpPct = 100;
    this.santaHpTrailPct = 100;
    this.santaHpTrailDelay = 0;
    this._projVec = new THREE.Vector3();
    this._camFwd = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._toThreat = new THREE.Vector3();

    // HUD elements
    this.hudEl = document.getElementById('hud');
    this.compassTrack = document.getElementById('compass-track');
    this.compassFrame = this.compassTrack.parentElement;
    this.headingEl = document.getElementById('hud-heading');

    this.arenaStatusBar = document.getElementById('arena-status-bar');
    this.waveKickerEl = document.getElementById('hud-wave-kicker');
    this.waveEl = document.getElementById('hud-wave');
    this.enemiesKickerEl = document.getElementById('hud-enemies-kicker');
    this.enemiesEl = document.getElementById('hud-enemies');
    this.timeEl = document.getElementById('hud-time');
    this.bossTimerWrap = document.getElementById('hud-boss-timer-wrap');
    this.bossTimerEl = document.getElementById('hud-boss-timer');
    this.scoreKickerEl = document.getElementById('hud-score-kicker');
    this.scoreEl = document.getElementById('hud-score');
    this.sandboxHintsBar = document.getElementById('sandbox-hints-bar');
    this.sandboxHintGod = document.getElementById('sandbox-hint-god');

    this.waveBannerEl = document.getElementById('wave-banner');
    this.waveBannerKicker = document.getElementById('wave-banner-kicker');
    this.waveBannerTitle = document.getElementById('wave-banner-title');
    this.waveBannerSub = document.getElementById('wave-banner-sub');

    this.reticleEl = document.getElementById('reticle');
    this.hookChargeArc = document.getElementById('hook-charge-arc');
    this.dangerIndicatorEl = document.getElementById('danger-indicator');
    this.parryFlashEl = document.getElementById('parry-flash-ring');
    this.hookWidgetEl = document.getElementById('hook-widget');
    this.hookPromptEl = document.getElementById('hook-prompt');
    this.hookSubhintEl = document.getElementById('hook-subhint');
    this.bitePips = Array.from(document.querySelectorAll('.bite-pip'));
    this.bossBarsLayer = document.getElementById('boss-bars-layer');
    this.soulsBossDock = document.getElementById('souls-boss-dock');
    this.floatingLayer = document.getElementById('floating-layer');
    this.toastEl = document.getElementById('hud-toast');
    this.bonfirePromptEl = document.getElementById('bonfire-prompt');
    this.bonfirePromptTextEl = document.getElementById('bonfire-prompt-text');
    this.damageVignetteEl = document.getElementById('damage-vignette');
    this.frostVignetteEl = document.getElementById('frost-vignette');
    this.milkVeilEl = document.getElementById('milk-veil');
    this.bombCountdownEl = document.getElementById('bomb-countdown');
    this.bombRingArcEl = document.getElementById('bomb-ring-arc');
    this.bombTimerValEl = document.getElementById('bomb-timer-val');
    this.lockonMarkerEl = document.getElementById('lockon-marker');
    this.hintsEl = document.getElementById('hud-hints');

    this.santaHpWrap = document.getElementById('santa-hp-wrap');
    this.hpLabelEl = document.getElementById('hud-hp-label');
    this.hpBarTrail = document.getElementById('hp-bar-trail');
    this.hpBarFill = document.getElementById('hp-bar-fill');
    this.hpValEl = document.getElementById('hud-hp');
    this.hpMaxEl = document.getElementById('hud-hp-max');
    this.weaponActiveLabel = document.getElementById('weapon-active-label');
    this.modeSlotEls = Array.from(document.querySelectorAll('.weapon-slot'));
    this.stanceEl = document.getElementById('hud-stance');
    this.shoulderEl = document.getElementById('hud-shoulder');
    this.killsBadgeEl = document.getElementById('hud-kills-badge');

    // Bottom-Center Circular Ability Orbs
    this.abPrimary = {
      root: document.getElementById('ab-primary'),
      ring: document.getElementById('ab-primary-ring'),
      icon: document.getElementById('ab-primary-icon'),
      cd: document.getElementById('ab-primary-cd'),
      name: document.getElementById('ab-primary-name'),
      lastIconKey: null
    };
    this.abSecondary = {
      root: document.getElementById('ab-secondary'),
      ring: document.getElementById('ab-secondary-ring'),
      icon: document.getElementById('ab-secondary-icon'),
      cd: document.getElementById('ab-secondary-cd'),
      name: document.getElementById('ab-secondary-name'),
      lastIconKey: null
    };
    this.abHook = {
      root: document.getElementById('ab-hook'),
      ring: document.getElementById('ab-hook-ring'),
      icon: document.getElementById('ab-hook-icon'),
      cd: document.getElementById('ab-hook-cd'),
      name: document.getElementById('ab-hook-name'),
      lastIconKey: 'hook'
    };
    this.abDash = {
      root: document.getElementById('ab-dash'),
      ring: document.getElementById('ab-dash-ring'),
      cd: document.getElementById('ab-dash-cd')
    };
    this.abLock = {
      root: document.getElementById('ab-lockon'),
      ring: document.getElementById('ab-lockon-ring'),
      cd: document.getElementById('ab-lockon-cd'),
      name: document.getElementById('ab-lockon-name')
    };

    // Full-Screen Frameless Title / Pause Menu & Subviews
    this.overlayEl = document.getElementById('overlay');
    this.menuStageEl = document.getElementById('menu-stage');
    this.menuTaglineEl = document.getElementById('menu-tagline');
    this.playBtn = document.getElementById('btn-play');
    this.startSandboxBtn = document.getElementById('btn-start-sandbox');
    this.resumeBtn = document.getElementById('btn-resume');
    this.resumeLabel = document.getElementById('btn-resume-label');
    this.restartPauseBtn = document.getElementById('btn-restart-pause');
    this.switchModeBtn = document.getElementById('btn-switch-mode');
    this.switchModeLabel = document.getElementById('btn-switch-mode-label');
    this.openSettingsBtn = document.getElementById('btn-open-settings');
    this.openControlsBtn = document.getElementById('btn-open-controls');
    this.returnTitleBtn = document.getElementById('btn-return-title');
    this.settingsViewEl = document.getElementById('menu-view-settings');
    this.controlsViewEl = document.getElementById('menu-view-controls');
    this.settingsBackBtn = document.getElementById('btn-settings-back');
    this.controlsBackBtn = document.getElementById('btn-controls-back');
    this.charCardBtns = Array.from(document.querySelectorAll('#character-selector .char-card'));
    this.menuItems = Array.from(document.querySelectorAll('#menu-view-main .menu-item'));

    this.fogSlider = document.getElementById('slider-fog');
    this.fogVal = document.getElementById('val-fog');
    this.snowSlider = document.getElementById('slider-snow');
    this.snowVal = document.getElementById('val-snow');
    this.sensSlider = document.getElementById('slider-sens');
    this.sensVal = document.getElementById('val-sens');
    this.musicSlider = document.getElementById('slider-music');
    this.musicVal = document.getElementById('val-music');
    this.reticleToggle = document.getElementById('toggle-reticle');
    this.hudToggle = document.getElementById('toggle-hud');
    this.audioToggle = document.getElementById('toggle-audio');
    this.musicToggle = document.getElementById('toggle-music');
    this.resetDefaultsBtn = document.getElementById('btn-reset-defaults');

    // Settings Tabs & Shader Controls
    this.settingsTabBtns = Array.from(document.querySelectorAll('[data-settings-tab]'));
    this.settingsTabPanels = Array.from(document.querySelectorAll('[data-settings-panel]'));
    this.shaderActiveCountEl = document.getElementById('shader-active-count');

    this.shaderBloomCard = document.getElementById('shader-card-bloom');
    this.shaderBloomToggle = document.getElementById('toggle-shader-bloom');
    this.shaderBloomSlider = document.getElementById('slider-shader-bloom');
    this.shaderBloomVal = document.getElementById('val-shader-bloom');

    this.shaderChromaticCard = document.getElementById('shader-card-chromatic');
    this.shaderChromaticToggle = document.getElementById('toggle-shader-chromatic');
    this.shaderChromaticSlider = document.getElementById('slider-shader-chromatic');
    this.shaderChromaticVal = document.getElementById('val-shader-chromatic');

    this.shaderDitherCard = document.getElementById('shader-card-dither');
    this.shaderDitherToggle = document.getElementById('toggle-shader-dither');
    this.shaderDitherSlider = document.getElementById('slider-shader-dither');
    this.shaderDitherVal = document.getElementById('val-shader-dither');

    // Performance & Quality Controls
    this.resScaleBtns = Array.from(document.querySelectorAll('[data-res-scale]'));
    this.resScaleVal = document.getElementById('val-res-scale');
    this.shadowQualityBtns = Array.from(document.querySelectorAll('[data-shadow-quality]'));
    this.shadowQualityVal = document.getElementById('val-shadow-quality');

    // Game Over Overlay
    this.gameoverEl = document.getElementById('gameover-overlay');
    this.gameoverTitleEl = document.getElementById('gameover-title');
    this.gameoverKickerEl = document.getElementById('gameover-kicker');
    this.gameoverSubtitleEl = document.getElementById('gameover-subtitle');
    this.goWaveLabelEl = document.getElementById('go-wave-label');
    this.goTimeEl = document.getElementById('go-time');
    this.goWaveEl = document.getElementById('go-wave');
    this.goKillsEl = document.getElementById('go-kills');
    this.goBossesEl = document.getElementById('go-bosses');
    this.goScoreEl = document.getElementById('go-score');
    this.goRetryBtn = document.getElementById('btn-gameover-retry');
    this.goRetryLabelEl = document.getElementById('btn-gameover-retry-label');
    this.goSwitchModeBtn = document.getElementById('btn-gameover-switch-mode');

    // Full-Screen Christmas Celebration Victory Overlay
    this.victoryEl = document.getElementById('victory-overlay');
    this.victoryCanvas = document.getElementById('victory-fx-canvas');
    this.vicTimeEl = document.getElementById('vic-time');
    this.vicWavesEl = document.getElementById('vic-waves');
    this.vicKillsEl = document.getElementById('vic-kills');
    this.vicScoreEl = document.getElementById('vic-score');
    this.vicReplayBtn = document.getElementById('btn-victory-replay');
    this._victoryFxRaf = 0;
    this._victoryFxLastTime = 0;
    this._victoryParticles = [];
    this._victoryResizeHandler = null;

    this._buildCompassStrip();
    this._syncControlsFromSettings();
    this._bindEvents();
    this._syncMenuPresentation();
  }

  _buildCompassStrip() {
    const frag = document.createDocumentFragment();
    for (let loop = 0; loop < 3; loop++) {
      for (let i = 0; i < COMPASS_FULL_TICKS; i++) {
        const deg = i * COMPASS_TICK_DEG;
        const tick = document.createElement('div');
        tick.className = 'compass-tick';

        const cardinal = CARDINAL_LABELS[deg];
        if (cardinal) {
          tick.classList.add('is-cardinal');
          const lbl = document.createElement('span');
          lbl.className = 'compass-label';
          lbl.textContent = cardinal;
          tick.appendChild(lbl);
        } else if (deg % 15 === 0) {
          tick.classList.add('is-major');
          const lbl = document.createElement('span');
          lbl.className = 'compass-label';
          lbl.textContent = String(deg).padStart(3, '0');
          tick.appendChild(lbl);
        }
        frag.appendChild(tick);
      }
    }
    this.compassTrack.appendChild(frag);
  }

  _syncControlsFromSettings() {
    this.fogSlider.value = String(this.settings.fogDensity);
    this.fogVal.textContent = this.settings.fogDensity.toFixed(3);

    this.snowSlider.value = String(this.settings.snowIntensity);
    this.snowVal.textContent = `${Math.round(this.settings.snowIntensity * 100)}%`;

    this.sensSlider.value = String(this.settings.sensitivity);
    this.sensVal.textContent = `${this.settings.sensitivity.toFixed(2)}×`;

    if (this.musicSlider) {
      const mVol = this.settings.musicVolume ?? 0.75;
      this.musicSlider.value = String(mVol);
      if (this.musicVal) this.musicVal.textContent = `${Math.round(mVol * 100)}%`;
    }

    this.reticleToggle.checked = this.settings.showReticle;
    this.reticleEl.classList.toggle('is-hidden', !this.settings.showReticle);

    this.hudToggle.checked = this.settings.showHud;
    this.hudEl.classList.toggle('is-hidden', !this.settings.showHud);

    this.audioToggle.checked = this.settings.audioEnabled;
    if (this.musicToggle) {
      this.musicToggle.checked = this.settings.musicEnabled ?? false;
    }

    this.syncShaderControls(this.settings);
    this.syncGraphicsControls(this.settings);
  }

  setSettingsTab(tabId, { playSound = false } = {}) {
    const next = tabId === 'shaders' ? 'shaders' : 'general';
    const changed = next !== this.activeSettingsTab;
    this.activeSettingsTab = next;

    for (const btn of this.settingsTabBtns) {
      const active = btn.dataset.settingsTab === next;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    for (const panel of this.settingsTabPanels) {
      const active = panel.dataset.settingsPanel === next;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    }

    if (playSound && changed) {
      this.callbacks.onMenuHover?.();
    }
  }

  syncShaderControls(patch = {}) {
    if (patch.bloomEnabled !== undefined) this.settings.bloomEnabled = Boolean(patch.bloomEnabled);
    if (patch.bloomStrength !== undefined) this.settings.bloomStrength = Number(patch.bloomStrength);
    if (patch.chromaticEnabled !== undefined) {
      this.settings.chromaticEnabled = Boolean(patch.chromaticEnabled);
    }
    if (patch.chromaticStrength !== undefined) {
      this.settings.chromaticStrength = Number(patch.chromaticStrength);
    }
    if (patch.ditherEnabled !== undefined) {
      this.settings.ditherEnabled = Boolean(patch.ditherEnabled);
    }
    if (patch.ditherStrength !== undefined) {
      this.settings.ditherStrength = Number(patch.ditherStrength);
    }

    const bloomOn = Boolean(this.settings.bloomEnabled ?? true);
    const bloomStr = Number.isFinite(this.settings.bloomStrength) ? this.settings.bloomStrength : 0.38;
    if (this.shaderBloomToggle) this.shaderBloomToggle.checked = bloomOn;
    if (this.shaderBloomCard) this.shaderBloomCard.classList.toggle('is-enabled', bloomOn);
    if (this.shaderBloomSlider) {
      this.shaderBloomSlider.value = String(bloomStr);
      this.shaderBloomSlider.disabled = !bloomOn;
    }
    if (this.shaderBloomVal) this.shaderBloomVal.textContent = `${Math.round(bloomStr * 100)}%`;

    const chromaticOn = Boolean(this.settings.chromaticEnabled ?? false);
    const chromaticStr = Number.isFinite(this.settings.chromaticStrength)
      ? this.settings.chromaticStrength
      : 0.45;
    if (this.shaderChromaticToggle) this.shaderChromaticToggle.checked = chromaticOn;
    if (this.shaderChromaticCard) this.shaderChromaticCard.classList.toggle('is-enabled', chromaticOn);
    if (this.shaderChromaticSlider) {
      this.shaderChromaticSlider.value = String(chromaticStr);
      this.shaderChromaticSlider.disabled = !chromaticOn;
    }
    if (this.shaderChromaticVal) {
      this.shaderChromaticVal.textContent = `${Math.round(chromaticStr * 100)}%`;
    }

    const ditherOn = Boolean(this.settings.ditherEnabled ?? false);
    const ditherStr = Number.isFinite(this.settings.ditherStrength)
      ? this.settings.ditherStrength
      : 0.55;
    if (this.shaderDitherToggle) this.shaderDitherToggle.checked = ditherOn;
    if (this.shaderDitherCard) this.shaderDitherCard.classList.toggle('is-enabled', ditherOn);
    if (this.shaderDitherSlider) {
      this.shaderDitherSlider.value = String(ditherStr);
      this.shaderDitherSlider.disabled = !ditherOn;
    }
    if (this.shaderDitherVal) this.shaderDitherVal.textContent = `${Math.round(ditherStr * 100)}%`;

    const activeCount = (bloomOn ? 1 : 0) + (chromaticOn ? 1 : 0) + (ditherOn ? 1 : 0);
    if (this.shaderActiveCountEl) {
      this.shaderActiveCountEl.textContent = String(activeCount);
      this.shaderActiveCountEl.classList.toggle('is-zero', activeCount === 0);
    }
  }

  syncGraphicsControls(patch = {}) {
    if (patch.resolutionScale !== undefined) {
      this.settings.resolutionScale = Number(patch.resolutionScale);
    }
    if (patch.shadowQuality !== undefined) {
      this.settings.shadowQuality = patch.shadowQuality;
    }

    const scale = Number.isFinite(this.settings.resolutionScale)
      ? this.settings.resolutionScale
      : 1.25;
    if (this.resScaleVal) {
      this.resScaleVal.textContent = `${scale.toFixed(2).replace(/\.00$/, '.0')}×`;
    }
    for (const btn of this.resScaleBtns) {
      const btnVal = parseFloat(btn.dataset.resScale);
      btn.classList.toggle('is-active', Math.abs(btnVal - scale) < 0.02);
    }

    const shadowQ =
      this.settings.shadowQuality === 'low' || this.settings.shadowQuality === 'high'
        ? this.settings.shadowQuality
        : 'medium';
    const shadowLabels = { low: '512', medium: '1024', high: '2048' };
    if (this.shadowQualityVal) {
      this.shadowQualityVal.textContent = shadowLabels[shadowQ];
    }
    for (const btn of this.shadowQualityBtns) {
      btn.classList.toggle('is-active', btn.dataset.shadowQuality === shadowQ);
    }
  }

  _getVisibleMenuItems() {
    const mode = this.hasStartedOnce ? 'pause' : 'title';
    return this.menuItems.filter((item) => {
      const ctx = item.dataset.context;
      return ctx === 'both' || ctx === mode;
    });
  }

  _setSelectedMenuIndex(nextIndex, { playSound = false } = {}) {
    const visible = this._getVisibleMenuItems();
    if (visible.length === 0) return;

    const normalized = ((nextIndex % visible.length) + visible.length) % visible.length;
    const changed = normalized !== this.selectedMenuIndex;
    this.selectedMenuIndex = normalized;

    for (const item of this.menuItems) {
      item.classList.remove('is-selected');
    }
    const activeItem = visible[normalized];
    if (activeItem) {
      activeItem.classList.add('is-selected');
    }

    if (playSound && changed) {
      this.callbacks.onMenuHover?.();
    }
  }

  _syncMenuPresentation() {
    const mode = this.hasStartedOnce ? 'pause' : 'title';
    this.overlayEl.dataset.mode = mode;
    this.overlayEl.dataset.view = this.menuView;
    this.overlayEl.classList.toggle('is-title', mode === 'title');
    this.overlayEl.classList.toggle('is-pause', mode === 'pause');

    if (this.settingsViewEl) {
      this.settingsViewEl.setAttribute('aria-hidden', String(this.menuView !== 'settings'));
    }
    if (this.controlsViewEl) {
      this.controlsViewEl.setAttribute('aria-hidden', String(this.menuView !== 'controls'));
    }

    if (this.menuTaglineEl) {
      if (mode === 'title') {
        this.menuTaglineEl.textContent = 'KIŞ GECESİ KOLEZYUMU';
      } else {
        this.menuTaglineEl.textContent =
          this.gameMode === 'sandbox'
            ? 'DURAKLATILDI · TEST ARENASI'
            : 'DURAKLATILDI · 5 DALGA ARENA';
      }
    }

    this._setSelectedMenuIndex(this.selectedMenuIndex, { playSound: false });
  }

  setMenuView(view) {
    const next = view === 'settings' || view === 'controls' ? view : 'main';
    if (this.menuView === next) return;
    this.menuView = next;
    this._syncMenuPresentation();
    if (next === 'main') {
      // Blur any subview slider/button so ArrowUp/Down immediately navigates the main list
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }
  }

  isOverlayVisible() {
    return this.overlayEl.classList.contains('is-visible');
  }

  isTitleScreenActive() {
    return this.isOverlayVisible() && !this.hasStartedOnce;
  }

  isSubviewOpen() {
    return this.isOverlayVisible() && this.menuView !== 'main';
  }

  handleEscapeKey() {
    if (!this.isOverlayVisible()) return false;
    if (this.menuView !== 'main') {
      this.callbacks.onMenuBack?.();
      this.setMenuView('main');
      return true;
    }
    if (!this.hasStartedOnce) {
      // Stay cleanly on Title Screen when pressing ESC
      return true;
    }
    return false;
  }

  returnToTitleScreen() {
    this.hasStartedOnce = false;
    this.menuView = 'main';
    this.selectedMenuIndex = 0;
    this.bannerTimer = 0;
    this.toastTimer = 0;
    this.waveBannerEl?.classList.remove('is-visible');
    this.toastEl?.classList.remove('is-visible');
    this.gameoverEl?.classList.remove('is-visible');
    this.hideVictory();
    this._syncMenuPresentation();
    this.overlayEl.classList.add('is-visible');
    this.hudEl?.classList.add('is-menu-hidden');
  }

  _bindEvents() {
    this.playBtn?.addEventListener('click', () => {
      this.callbacks.onMenuConfirm?.();
      this.callbacks.onPlay?.();
    });

    this.startSandboxBtn?.addEventListener('click', () => {
      this.callbacks.onMenuConfirm?.();
      this.callbacks.onStartSandbox?.();
    });

    this.resumeBtn?.addEventListener('click', () => {
      this.callbacks.onMenuConfirm?.();
      this.callbacks.onResume?.();
    });

    this.restartPauseBtn?.addEventListener('click', () => {
      this.callbacks.onMenuConfirm?.();
      this.callbacks.onRestartRun?.();
    });

    this.switchModeBtn?.addEventListener('click', () => {
      this.callbacks.onMenuConfirm?.();
      const target = this.gameMode === 'sandbox' ? 'endless' : 'sandbox';
      this.callbacks.onSwitchMode?.(target);
    });

    this.openSettingsBtn?.addEventListener('click', () => {
      this.callbacks.onMenuConfirm?.();
      this.setMenuView('settings');
    });

    this.openControlsBtn?.addEventListener('click', () => {
      this.callbacks.onMenuConfirm?.();
      this.setMenuView('controls');
    });

    this.returnTitleBtn?.addEventListener('click', () => {
      this.callbacks.onMenuBack?.();
      this.callbacks.onReturnToTitle?.();
    });

    this.settingsBackBtn?.addEventListener('click', () => {
      this.callbacks.onMenuBack?.();
      this.setMenuView('main');
    });

    this.controlsBackBtn?.addEventListener('click', () => {
      this.callbacks.onMenuBack?.();
      this.setMenuView('main');
    });

    for (const card of this.charCardBtns) {
      card.addEventListener('click', () => {
        const id = card.dataset.character;
        if (!id || id === this.characterId) return;
        this.callbacks.onMenuConfirm?.();
        this.callbacks.onSelectCharacter?.(id);
      });
    }

    this.settingsViewEl?.addEventListener('click', (e) => {
      if (e.target === this.settingsViewEl) {
        this.callbacks.onMenuBack?.();
        this.setMenuView('main');
      }
    });

    this.controlsViewEl?.addEventListener('click', (e) => {
      if (e.target === this.controlsViewEl) {
        this.callbacks.onMenuBack?.();
        this.setMenuView('main');
      }
    });

    // Clicking empty backdrop resumes ONLY on Pause root (never accidentally starts from Title Screen)
    this.overlayEl.addEventListener('click', (e) => {
      if (
        (e.target === this.overlayEl || e.target === this.menuStageEl) &&
        this.hasStartedOnce &&
        this.menuView === 'main'
      ) {
        this.callbacks.onResume?.();
      }
    });

    // Synchronize mouse hover & focus with Souls keyboard selection highlight
    for (const item of this.menuItems) {
      item.addEventListener('mouseenter', () => {
        if (!this.isOverlayVisible() || this.menuView !== 'main') return;
        const visible = this._getVisibleMenuItems();
        const idx = visible.indexOf(item);
        if (idx !== -1) {
          this._setSelectedMenuIndex(idx, { playSound: true });
        }
      });
      item.addEventListener('focus', () => {
        if (!this.isOverlayVisible() || this.menuView !== 'main') return;
        const visible = this._getVisibleMenuItems();
        const idx = visible.indexOf(item);
        if (idx !== -1) {
          this._setSelectedMenuIndex(idx, { playSound: false });
        }
      });
    }

    this.goRetryBtn?.addEventListener('click', () => {
      this.callbacks.onRestartRun?.({ fromDeath: true });
    });

    this.goSwitchModeBtn?.addEventListener('click', () => {
      const target = this.gameMode === 'sandbox' ? 'endless' : 'sandbox';
      this.callbacks.onSwitchMode?.(target);
    });

    this.vicReplayBtn?.addEventListener('click', () => {
      this.callbacks.onRestartRun?.({ fromVictory: true });
    });

    window.addEventListener('keydown', (e) => {
      if (this.callbacks.isToolboxOpen?.()) return;

      if (e.code === 'Enter' && this.gameoverEl.classList.contains('is-visible')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.callbacks.onRestartRun?.({ fromDeath: true });
        return;
      }
      if (e.code === 'Enter' && this.victoryEl?.classList.contains('is-visible')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.callbacks.onRestartRun?.({ fromVictory: true });
        return;
      }

      // Keyboard navigation for Souls Title & Pause Menu
      if (!this.isOverlayVisible() || this.menuView !== 'main') return;

      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this._setSelectedMenuIndex(this.selectedMenuIndex - 1, { playSound: true });
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        this._setSelectedMenuIndex(this.selectedMenuIndex + 1, { playSound: true });
      } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') {
        if (this.charCardBtns.length > 1) {
          e.preventDefault();
          const nextId = this.characterId === 'santa' ? 'ashen_knight' : 'santa';
          this.callbacks.onMenuHover?.();
          this.callbacks.onSelectCharacter?.(nextId);
        }
      } else if (e.code === 'Enter' || e.code === 'Space') {
        const visible = this._getVisibleMenuItems();
        const active = visible[this.selectedMenuIndex];
        if (active) {
          e.preventDefault();
          e.stopImmediatePropagation();
          active.click();
        }
      }
    });

    this.fogSlider.addEventListener('input', () => {
      const val = parseFloat(this.fogSlider.value);
      this.settings.fogDensity = val;
      this.fogVal.textContent = val.toFixed(3);
      this.callbacks.onFogChange?.(val);
    });

    this.snowSlider.addEventListener('input', () => {
      const val = parseFloat(this.snowSlider.value);
      this.settings.snowIntensity = val;
      this.snowVal.textContent = `${Math.round(val * 100)}%`;
      this.callbacks.onSnowChange?.(val);
    });

    this.sensSlider.addEventListener('input', () => {
      const val = parseFloat(this.sensSlider.value);
      this.settings.sensitivity = val;
      this.sensVal.textContent = `${val.toFixed(2)}×`;
      this.callbacks.onSensitivityChange?.(val);
    });

    this.musicSlider?.addEventListener('input', () => {
      const val = parseFloat(this.musicSlider.value);
      this.settings.musicVolume = val;
      if (this.musicVal) this.musicVal.textContent = `${Math.round(val * 100)}%`;
      this.callbacks.onMusicVolumeChange?.(val);
    });

    this.reticleToggle.addEventListener('change', () => {
      this.setReticleVisible(this.reticleToggle.checked);
    });

    this.hudToggle.addEventListener('change', () => {
      this.settings.showHud = this.hudToggle.checked;
      this.hudEl.classList.toggle('is-hidden', !this.settings.showHud);
    });

    this.audioToggle.addEventListener('change', () => {
      this.settings.audioEnabled = this.audioToggle.checked;
      this.callbacks.onAudioChange?.(this.settings.audioEnabled);
    });

    this.musicToggle?.addEventListener('change', () => {
      this.settings.musicEnabled = this.musicToggle.checked;
      this.callbacks.onMusicEnabledChange?.(this.settings.musicEnabled);
    });

    for (const btn of this.settingsTabBtns) {
      btn.addEventListener('click', () => {
        this.setSettingsTab(btn.dataset.settingsTab, { playSound: true });
      });
    }

    this.shaderBloomToggle?.addEventListener('change', () => {
      const enabled = this.shaderBloomToggle.checked;
      this.syncShaderControls({ bloomEnabled: enabled });
      this.callbacks.onShaderChange?.({ bloomEnabled: enabled });
    });

    this.shaderBloomSlider?.addEventListener('input', () => {
      const strength = parseFloat(this.shaderBloomSlider.value);
      this.syncShaderControls({ bloomStrength: strength });
      this.callbacks.onShaderChange?.({ bloomStrength: strength });
    });

    this.shaderChromaticToggle?.addEventListener('change', () => {
      const enabled = this.shaderChromaticToggle.checked;
      this.syncShaderControls({ chromaticEnabled: enabled });
      this.callbacks.onShaderChange?.({ chromaticEnabled: enabled });
    });

    this.shaderChromaticSlider?.addEventListener('input', () => {
      const strength = parseFloat(this.shaderChromaticSlider.value);
      this.syncShaderControls({ chromaticStrength: strength });
      this.callbacks.onShaderChange?.({ chromaticStrength: strength });
    });

    this.shaderDitherToggle?.addEventListener('change', () => {
      const enabled = this.shaderDitherToggle.checked;
      this.syncShaderControls({ ditherEnabled: enabled });
      this.callbacks.onShaderChange?.({ ditherEnabled: enabled });
    });

    this.shaderDitherSlider?.addEventListener('input', () => {
      const strength = parseFloat(this.shaderDitherSlider.value);
      this.syncShaderControls({ ditherStrength: strength });
      this.callbacks.onShaderChange?.({ ditherStrength: strength });
    });

    for (const btn of this.resScaleBtns) {
      btn.addEventListener('click', () => {
        const scale = parseFloat(btn.dataset.resScale);
        if (!Number.isFinite(scale)) return;
        this.syncGraphicsControls({ resolutionScale: scale });
        this.callbacks.onMenuHover?.();
        this.callbacks.onResolutionScaleChange?.(scale);
      });
    }

    for (const btn of this.shadowQualityBtns) {
      btn.addEventListener('click', () => {
        const quality = btn.dataset.shadowQuality;
        if (!quality) return;
        this.syncGraphicsControls({ shadowQuality: quality });
        this.callbacks.onMenuHover?.();
        this.callbacks.onShadowQualityChange?.(quality);
      });
    }

    this.resetDefaultsBtn.addEventListener('click', () => {
      const defaults = this.callbacks.onResetDefaults?.();
      if (defaults) {
        this.settings = { ...defaults };
        this._syncControlsFromSettings();
      }
    });
  }

  setCharacter(characterId = 'santa', profile = null) {
    this.characterId = characterId === 'ashen_knight' ? 'ashen_knight' : 'santa';
    const isSwordOnly = Boolean(profile?.swordOnly ?? this.characterId === 'ashen_knight');
    const displayName = profile?.name ?? (isSwordOnly ? 'KÜLLÜ ŞÖVALYE' : 'SANTA CLAUS');

    this.hudEl?.classList.toggle('is-sword-only', isSwordOnly);
    if (this.hpLabelEl) {
      this.hpLabelEl.textContent = displayName;
    }
    if (this.gameoverTitleEl) {
      this.gameoverTitleEl.textContent = isSwordOnly ? 'KÜLLÜ ŞÖVALYE DÜŞTÜ' : 'SANTA YENİLDİ';
    }
    if (this.bonfirePromptTextEl) {
      this.bonfirePromptTextEl.textContent = isSwordOnly
        ? 'BONFIRE · ATEŞTE DİNLEN (CAN & ESTUS YENİLE)'
        : 'KURABİYE ADAM BONFIRE · SÜT LÜTFU (CAN YENİLE)';
    }

    for (const card of this.charCardBtns) {
      const selected = card.dataset.character === this.characterId;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-checked', String(selected));
    }
  }

  setGameMode(mode) {
    this.gameMode = mode === 'sandbox' ? 'sandbox' : 'endless';
    const isSandbox = this.gameMode === 'sandbox';

    this.hudEl?.classList.toggle('is-sandbox', isSandbox);
    this.arenaStatusBar?.classList.toggle('is-sandbox', isSandbox);
    this.sandboxHintsBar?.classList.toggle('is-visible', isSandbox);

    if (this.waveKickerEl) this.waveKickerEl.textContent = isSandbox ? 'MOD' : 'DALGA';
    if (this.enemiesKickerEl) this.enemiesKickerEl.textContent = isSandbox ? 'AKTİF' : 'DÜŞMAN';
    if (this.scoreKickerEl) this.scoreKickerEl.textContent = isSandbox ? 'GOD' : 'SKOR';
    this.waveEl?.classList.toggle('stat-sandbox', isSandbox);
    this.waveEl?.classList.toggle('stat-gold', !isSandbox);

    if (this.switchModeLabel) {
      this.switchModeLabel.textContent = isSandbox
        ? '5 DALGA ARENAYA GEÇ'
        : 'TEST ARENASINA GEÇ';
    } else if (this.switchModeBtn) {
      this.switchModeBtn.textContent = isSandbox
        ? '5 DALGA ARENAYA GEÇ'
        : 'TEST ARENASINA GEÇ';
    }

    if (this.goSwitchModeBtn) {
      this.goSwitchModeBtn.textContent = isSandbox
        ? '5 DALGA ARENAYA GEÇ'
        : 'TEST ARENASINA GEÇ';
    }

    this._syncMenuPresentation();
  }

  setOverlayVisible(visible) {
    if (!visible) {
      this.hasStartedOnce = true;
      this.menuView = 'main';
      if (this.resumeLabel) this.resumeLabel.textContent = 'DEVAM ET';
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    } else {
      this.menuView = 'main';
      this.selectedMenuIndex = 0;
    }
    this._syncMenuPresentation();
    this.overlayEl.classList.toggle('is-visible', visible);
    this.hudEl?.classList.toggle('is-menu-hidden', visible);
  }

  showGameOver(stats) {
    const isSandbox = (stats?.mode ?? this.gameMode) === 'sandbox';
    const isCliff = stats?.deathCause === 'cliff';
    this.overlayEl.classList.remove('is-visible');
    if (this.gameoverKickerEl) {
      this.gameoverKickerEl.textContent = isCliff
        ? 'UÇURUMDAN DÜŞTÜN'
        : isSandbox
          ? 'TEST ARENASI'
          : 'ZİRVEDE DÜŞTÜN';
    }
    if (this.gameoverSubtitleEl) {
      this.gameoverSubtitleEl.textContent = isCliff
        ? "Karlı zirvenin uçurumundan düştün · Kurabiye Adam Bonfire'ında yeniden doğ:"
        : isSandbox
          ? "Kurabiye Adam Bonfire'ında yeniden canlanıp devam edebilirsin:"
          : "Kurabiye Adam Bonfire'ında yeniden doğ — hayatta kalma özetin:";
    }
    if (this.goWaveLabelEl) {
      this.goWaveLabelEl.textContent = isSandbox ? 'ARENA MODU' : 'ULAŞILAN DALGA';
    }
    if (this.goRetryLabelEl) {
      this.goRetryLabelEl.textContent = "KURABİYE BONFIRE'DA CANLAN";
    }
    if (this.goSwitchModeBtn) {
      this.goSwitchModeBtn.textContent = isSandbox
        ? '5 DALGA ARENAYA GEÇ'
        : 'BOŞ TEST ARENASINA GEÇ';
    }

    const maxWaves = stats?.maxWaves ?? 5;
    this.goTimeEl.textContent = formatClock(stats.survivalTime ?? 0);
    this.goWaveEl.textContent = isSandbox ? 'TEST' : `${Math.min(maxWaves, Math.max(1, stats.wave ?? 1))}/${maxWaves}`;
    this.goKillsEl.textContent = String(stats.kills ?? 0);
    this.goBossesEl.textContent = String(stats.bossKills ?? 0);
    this.goScoreEl.textContent = String(stats.score ?? 0);
    this.gameoverEl.classList.add('is-visible');
  }

  hideGameOver() {
    this.gameoverEl.classList.remove('is-visible');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  showVictory(stats = {}) {
    this.overlayEl.classList.remove('is-visible');
    this.gameoverEl.classList.remove('is-visible');
    this.waveBannerEl.classList.remove('is-visible');
    this.bannerTimer = 0;

    const maxWaves = stats.maxWaves ?? 5;
    const completedWaves = Math.min(maxWaves, Math.max(maxWaves, stats.wave ?? maxWaves));
    if (this.vicTimeEl) this.vicTimeEl.textContent = formatClock(stats.survivalTime ?? 0);
    if (this.vicWavesEl) this.vicWavesEl.textContent = `${completedWaves} / ${maxWaves}`;
    if (this.vicKillsEl) this.vicKillsEl.textContent = String(stats.kills ?? 0);
    if (this.vicScoreEl) this.vicScoreEl.textContent = String(stats.score ?? 0);

    this.victoryEl?.classList.add('is-visible');
    this._startVictoryFx();
  }

  hideVictory() {
    this.victoryEl?.classList.remove('is-visible');
    this._stopVictoryFx();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  _startVictoryFx() {
    this._stopVictoryFx();
    const canvas = this.victoryCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const CONFETTI_PALETTE = ['#f7c948', '#fff4c2', '#e11d48', '#22c55e', '#67d8ff', '#fb923c'];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    this._victoryResizeHandler = resize;
    window.addEventListener('resize', resize);

    const w = window.innerWidth;
    const h = window.innerHeight;
    const particles = [];

    const makeConfetti = (spawnAtTop = false) => ({
      kind: 'confetti',
      x: Math.random() * w,
      y: spawnAtTop ? -12 - Math.random() * 80 : Math.random() * h * 0.9 - h * 0.25,
      vx: (Math.random() - 0.5) * 44,
      vy: 48 + Math.random() * 82,
      w: 6 + Math.random() * 6,
      h: 3.5 + Math.random() * 3.5,
      color: CONFETTI_PALETTE[Math.floor(Math.random() * CONFETTI_PALETTE.length)],
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 6.5,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleSpeed: 2.0 + Math.random() * 2.8,
      alpha: 0.78 + Math.random() * 0.22
    });

    const makeSnow = (spawnAtTop = false) => ({
      kind: 'snow',
      x: Math.random() * w,
      y: spawnAtTop ? -8 - Math.random() * 40 : Math.random() * h,
      vx: (Math.random() - 0.5) * 24,
      vy: 24 + Math.random() * 46,
      r: 1.4 + Math.random() * 2.6,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleSpeed: 1.1 + Math.random() * 1.6,
      alpha: 0.35 + Math.random() * 0.5
    });

    // Celebratory initial golden/festive confetti burst + continuous gentle snow
    for (let i = 0; i < 88; i++) particles.push(makeConfetti(false));
    for (let i = 0; i < 64; i++) particles.push(makeSnow(false));

    // Radial celebratory pop near upper-center on reveal
    for (let i = 0; i < 42; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 95 + Math.random() * 210;
      particles.push({
        kind: 'confetti',
        x: w * 0.5 + (Math.random() - 0.5) * 140,
        y: h * 0.36 + (Math.random() - 0.5) * 60,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 90,
        w: 7 + Math.random() * 6,
        h: 4 + Math.random() * 3.5,
        color: CONFETTI_PALETTE[Math.floor(Math.random() * CONFETTI_PALETTE.length)],
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 9,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleSpeed: 2.6 + Math.random() * 2.5,
        alpha: 0.95,
        isBurst: true
      });
    }

    this._victoryParticles = particles;
    this._victoryFxLastTime = performance.now();

    const tick = (now) => {
      this._victoryFxRaf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this._victoryFxLastTime) * 0.001);
      this._victoryFxLastTime = now;

      const cw = window.innerWidth;
      const ch = window.innerHeight;
      ctx.clearRect(0, 0, cw, ch);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.wobblePhase += p.wobbleSpeed * dt;

        if (p.kind === 'snow') {
          p.x += (p.vx + Math.sin(p.wobblePhase) * 18) * dt;
          p.y += p.vy * dt;
          if (p.y > ch + 10) {
            p.y = -8;
            p.x = Math.random() * cw;
          }
          if (p.x < -12) p.x = cw + 12;
          if (p.x > cw + 12) p.x = -12;

          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = '#eef6ff';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          if (p.isBurst) {
            p.vy += 190 * dt;
            p.vx *= Math.exp(-1.5 * dt);
            p.vy = Math.min(p.vy, 145);
          }
          p.x += (p.vx + Math.sin(p.wobblePhase) * 28) * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;

          if (p.y > ch + 22) {
            if (p.isBurst) {
              particles.splice(i, 1);
              continue;
            }
            Object.assign(p, makeConfetti(true));
          }
          if (p.x < -24) p.x = cw + 24;
          if (p.x > cw + 24) p.x = -24;

          const tilt = Math.cos(p.wobblePhase * 1.4);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.scale(1, Math.max(0.24, Math.abs(tilt)));
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
          ctx.restore();
        }
      }
    };

    this._victoryFxRaf = requestAnimationFrame(tick);
  }

  _stopVictoryFx() {
    if (this._victoryFxRaf) {
      cancelAnimationFrame(this._victoryFxRaf);
      this._victoryFxRaf = 0;
    }
    if (this._victoryResizeHandler) {
      window.removeEventListener('resize', this._victoryResizeHandler);
      this._victoryResizeHandler = null;
    }
    this._victoryParticles.length = 0;
    if (this.victoryCanvas) {
      const ctx = this.victoryCanvas.getContext('2d');
      ctx?.clearRect(0, 0, this.victoryCanvas.width, this.victoryCanvas.height);
    }
  }

  setReticleVisible(visible) {
    this.settings.showReticle = Boolean(visible);
    this.reticleToggle.checked = this.settings.showReticle;
    this.reticleEl.classList.toggle('is-hidden', !this.settings.showReticle);
  }

  toggleReticle() {
    this.setReticleVisible(!this.settings.showReticle);
  }

  triggerParryFlash() {
    this.parryFlashEl.classList.remove('is-flashing', 'is-sekiro');
    void this.parryFlashEl.offsetWidth;
    this.parryFlashEl.classList.add('is-flashing');
  }

  triggerSekiroParryFlash() {
    this.parryFlashEl.classList.remove('is-flashing', 'is-sekiro');
    void this.parryFlashEl.offsetWidth;
    this.parryFlashEl.classList.add('is-sekiro');
  }

  triggerDamageFlash() {
    this.damageFlashTimer = 0.24;
    this.damageVignetteEl?.classList.add('is-flashing');
  }

  triggerMilkVeil(strong = false) {
    if (!this.milkVeilEl) return;
    this.milkVeilTimer = strong ? 0.55 : 0.34;
    this.milkVeilEl.classList.remove('is-active', 'is-strong');
    void this.milkVeilEl.offsetWidth;
    this.milkVeilEl.classList.add(strong ? 'is-strong' : 'is-active');
  }

  showWaveBanner(title, subtitle = '', { kicker = 'YILBAŞI KOLEZYUMU', isBoss = false, duration = 2.9 } = {}) {
    this.waveBannerKicker.textContent = kicker;
    this.waveBannerTitle.textContent = title;
    this.waveBannerSub.textContent = subtitle;
    this.waveBannerEl.classList.toggle('is-boss', isBoss);
    this.waveBannerEl.classList.add('is-visible');
    this.bannerTimer = duration;
  }

  showToast(message, duration = 1.6) {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('is-visible');
    this.toastTimer = duration;
  }

  spawnFloatingText(worldPos, text, variant = 'normal') {
    const el = document.createElement('div');
    const modClass =
      variant === 'finisher'
        ? ' is-finisher'
        : variant === 'bite'
          ? ' is-bite'
          : variant === 'parry'
            ? ' is-parry'
            : variant === 'heal'
              ? ' is-heal'
              : variant === 'shield'
                ? ' is-shield'
                : '';
    el.className = `dmg-popup${modClass}`;
    el.textContent = text;
    this.floatingLayer.appendChild(el);

    this.popups.push({
      el,
      worldPos: worldPos.clone(),
      age: 0,
      maxLife: variant === 'bite' || variant === 'parry' || variant === 'shield' ? 1.1 : 0.85,
      jitterX: (Math.random() - 0.5) * 26
    });
  }

  clearPopupsAndBossBars() {
    for (const p of this.popups) p.el.remove();
    this.popups.length = 0;
    for (const entry of this.bossBars.values()) entry.el.remove();
    this.bossBars.clear();
    for (const entry of this.soulsBossBars.values()) entry.el.remove();
    this.soulsBossBars.clear();
    this.soulsBossDock?.classList.remove('is-visible', 'is-multi');
    this.hudEl?.classList.remove('has-boss');
    this.santaHpPct = 100;
    this.santaHpTrailPct = 100;
    this.santaHpTrailDelay = 0;
    if (this.hpBarTrail) this.hpBarTrail.style.width = '100%';
  }

  _updateAbilityOrb(orb, { iconKey, label, ratio = 1, cdSeconds = 0, state = 'ready', tint = '' }) {
    if (!orb?.root) return;
    if (iconKey && orb.icon && orb.lastIconKey !== iconKey) {
      orb.icon.innerHTML = ABILITY_SVGS[iconKey] ?? ABILITY_SVGS.empty;
      orb.lastIconKey = iconKey;
    }
    if (label !== undefined && orb.name && orb.name.textContent !== label) {
      orb.name.textContent = label;
    }

    const clampedRatio = THREE.MathUtils.clamp(ratio, 0, 1);
    const dashOffset = ABILITY_RING_CIRCUMFERENCE * (1.0 - clampedRatio);
    if (orb.ring) {
      orb.ring.style.strokeDashoffset = dashOffset.toFixed(2);
    }

    orb.root.classList.toggle('is-ready', state === 'ready');
    orb.root.classList.toggle('is-cooldown', state === 'cooldown');
    orb.root.classList.toggle('is-active', state === 'active');
    orb.root.classList.toggle('is-disabled', state === 'disabled');
    orb.root.classList.toggle('is-frost', tint === 'frost');
    orb.root.classList.toggle('is-crimson', tint === 'crimson');
    orb.root.classList.toggle('is-ember', tint === 'ember');

    if (orb.cd) {
      const txt = state === 'cooldown' && cdSeconds > 0.04 ? `${cdSeconds.toFixed(1)}s` : '';
      if (orb.cd.textContent !== txt) orb.cd.textContent = txt;
    }
  }

  update(
    playerState,
    hookState,
    weaponState,
    staffState,
    waveState,
    camera,
    cameraYaw,
    shoulderSide,
    dt,
    bossSnapshots = [],
    threats = [],
    bombCountdown = null,
    lockTargetPos = null,
    nearBonfire = false
  ) {
    // 1. Compass scrolling
    let deg = ((-cameraYaw * 180) / Math.PI) % 360;
    if (deg < 0) deg += 360;

    const frameHalf = this.compassFrame.clientWidth * 0.5;
    const tickOffsetPx = (deg / COMPASS_TICK_DEG) * COMPASS_TICK_PX;
    const translateX = frameHalf - (COMPASS_FULL_PX + tickOffsetPx + COMPASS_TICK_PX * 0.5);
    this.compassTrack.style.transform = `translate3d(${translateX.toFixed(1)}px, 0, 0)`;

    const roundedDeg = Math.round(deg) % 360;
    this.headingEl.textContent = `${String(roundedDeg).padStart(3, '0')}°`;

    // 2. Arena Wave, Enemies, Survival Clock, Boss Countdown & Score (adapts for Test Arena Sandbox!)
    if (waveState) {
      const isSandbox = waveState.mode === 'sandbox';
      const bossActive = waveState.activeBossCount > 0;

      this.timeEl.textContent = formatClock(waveState.survivalTime);
      this.killsBadgeEl.textContent = `LEŞ: ${waveState.kills}`;

      if (isSandbox) {
        this.waveEl.textContent = 'TEST ARENA';
        this.enemiesEl.textContent = String(waveState.totalActiveEntities ?? waveState.enemiesRemaining);
        this.bossTimerWrap.classList.toggle('is-boss-active', bossActive);
        this.bossTimerWrap.classList.remove('is-boss-urgent', 'is-boss-cleared');
        this.bossTimerEl.textContent = bossActive ? `${waveState.activeBossCount} AKTİF` : 'YOK';

        const godOn = Boolean(playerState.godMode);
        this.scoreEl.textContent = godOn ? 'AÇIK' : 'KAPALI';
        this.scoreEl.classList.toggle('stat-god-on', godOn);
        this.sandboxHintGod?.classList.toggle('is-active', godOn);
      } else {
        const maxWaves = waveState.maxWaves ?? 5;
        const currentWave = Math.min(maxWaves, Math.max(1, waveState.wave));
        const bossCleared = Boolean(waveState.isVictory);
        this.waveEl.textContent = `${currentWave}/${maxWaves}`;
        this.enemiesEl.textContent = String(waveState.enemiesRemaining);
        this.scoreEl.textContent = String(waveState.score);
        this.scoreEl.classList.remove('stat-god-on');

        const nextBossWave = waveState.nextBossWave ?? maxWaves;
        const urgent = !bossActive && !bossCleared && waveState.wave >= nextBossWave - 1;
        this.bossTimerWrap.classList.toggle('is-boss-active', bossActive);
        this.bossTimerWrap.classList.toggle('is-boss-urgent', urgent);
        this.bossTimerWrap.classList.toggle('is-boss-cleared', bossCleared);
        this.bossTimerEl.textContent = bossCleared
          ? 'YENİLDİ!'
          : bossActive
            ? 'AKTİF!'
            : `DALGA ${nextBossWave}`;
      }
    }

    // 3. Santa HP Bar + Classic Souls Delayed Amber Chip-Damage Trail
    const maxHp = Math.max(1, playerState.maxHp);
    const hpPct = Math.max(0, Math.min(100, (playerState.hp / maxHp) * 100));
    if (hpPct < this.santaHpPct - 0.05) {
      this.santaHpTrailDelay = 0.34;
    } else if (hpPct > this.santaHpTrailPct) {
      this.santaHpTrailPct = hpPct;
      this.santaHpTrailDelay = 0;
    }
    this.santaHpPct = hpPct;

    if (this.santaHpTrailPct > hpPct) {
      if (this.santaHpTrailDelay > 0) {
        this.santaHpTrailDelay = Math.max(0, this.santaHpTrailDelay - dt);
      } else {
        const drainRate = Math.max(24, (this.santaHpTrailPct - hpPct) * 3.4);
        this.santaHpTrailPct = Math.max(hpPct, this.santaHpTrailPct - drainRate * dt);
      }
    }

    const isLowHp = hpPct <= 30;
    this.hpBarFill.style.width = `${hpPct.toFixed(1)}%`;
    this.hpBarFill.classList.toggle('is-low', isLowHp);
    this.santaHpWrap?.classList.toggle('is-low', isLowHp);
    if (this.hpBarTrail) {
      this.hpBarTrail.style.width = `${this.santaHpTrailPct.toFixed(1)}%`;
    }
    this.hpValEl.textContent = String(Math.ceil(playerState.hp));
    if (this.hpMaxEl) {
      this.hpMaxEl.textContent = String(Math.ceil(maxHp));
    }

    // 4. Bottom-Left Weapon Mode Icon Highlight (1 / 2 / 3) & Active Weapon Title
    const mode = playerState.weaponMode;
    const isSwordOnly = Boolean(playerState.swordOnly);
    for (const el of this.modeSlotEls) {
      const m = Number(el.dataset.mode);
      el.classList.toggle('is-active', m === mode);
    }
    if (this.weaponActiveLabel) {
      const title = isSwordOnly
        ? 'ASHEN CLAYMORE · BÜYÜK KILIÇ'
        : WEAPON_TITLES[mode] ?? WEAPON_TITLES[1];
      if (this.weaponActiveLabel.textContent !== title) {
        this.weaponActiveLabel.textContent = title;
      }
    }

    // 5. Bottom-Center Circular Ability Orbs with Radial Ring Cooldowns (LMB, RMB, F, SHIFT, MMB)
    // 5A. Primary (LMB)
    if (hookState?.isHoldingParts) {
      this._updateAbilityOrb(this.abPrimary, {
        iconKey: 'sniper',
        label: 'SNIPER×3',
        ratio: hookState.isCharging ? hookState.chargeRatio : 1,
        state: 'active',
        tint: 'crimson'
      });
    } else if (hookState?.isHolding) {
      this._updateAbilityOrb(this.abPrimary, {
        iconKey: 'throw',
        label: hookState.heldIsFrozenSpiky ? 'BUZ AT' : 'FIRLAT',
        ratio: hookState.isCharging ? hookState.chargeRatio : 1,
        state: hookState.isCharging ? 'active' : 'ready',
        tint: hookState.heldIsFrozenSpiky ? 'frost' : ''
      });
    } else if (mode === 1) {
      this._updateAbilityOrb(this.abPrimary, {
        iconKey: 'slash',
        label: playerState.isAttacking
          ? playerState.attackIsFinisher
            ? 'BİTİRİCİ'
            : `KOMBO ${playerState.attackComboStep}/3`
          : 'KESİŞ',
        ratio: 1,
        state: playerState.isAttacking ? 'active' : 'ready',
        tint: playerState.attackIsFinisher ? 'crimson' : ''
      });
    } else if (mode === 2) {
      const ready = weaponState?.fireReady ?? true;
      this._updateAbilityOrb(this.abPrimary, {
        iconKey: 'candy',
        label: 'ŞEKER',
        ratio: weaponState?.fireCooldownRatio ?? 1,
        cdSeconds: weaponState?.fireCooldownRemaining ?? 0,
        state: ready ? 'ready' : 'cooldown'
      });
    } else if (mode === 3) {
      this._updateAbilityOrb(this.abPrimary, {
        iconKey: 'elves',
        label: 'ELFLER',
        ratio: 1,
        state: staffState?.isChanneling ? 'active' : 'ready'
      });
    }

    // 5B. Secondary (RMB)
    if (hookState?.isHoldingParts) {
      this._updateAbilityOrb(this.abSecondary, {
        iconKey: 'split',
        label: 'AYRILDI',
        ratio: 0,
        state: 'disabled'
      });
    } else if (hookState?.isHolding) {
      if (hookState.heldVariant === 'normal') {
        this._updateAbilityOrb(this.abSecondary, {
          iconKey: 'eat',
          label: 'YE +30',
          ratio: 1,
          state: 'ready'
        });
      } else if (hookState.heldVariant === 'attack') {
        this._updateAbilityOrb(this.abSecondary, {
          iconKey: 'split',
          label: 'PARÇALA',
          ratio: 1,
          state: 'active',
          tint: 'crimson'
        });
      } else if (hookState.heldVariant === 'snow') {
        this._updateAbilityOrb(this.abSecondary, {
          iconKey: 'freeze',
          label: hookState.heldIsFrozenSpiky ? 'DONDU' : 'BUZLA',
          ratio: 1,
          state: hookState.heldIsFrozenSpiky ? 'disabled' : 'active',
          tint: 'frost'
        });
      } else if (hookState.heldVariant === 'bomber') {
        this._updateAbilityOrb(this.abSecondary, {
          iconKey: 'bomb',
          label: hookState.heldIsBombArmed ? `${hookState.heldBombFuse.toFixed(1)}s` : 'BOMBA KUR',
          ratio: hookState.heldIsBombArmed ? hookState.heldBombFuse / 3.0 : 1,
          state: 'active',
          tint: 'crimson'
        });
      }
    } else if (mode === 1) {
      const parrying = Boolean(playerState.isParrying);
      const parryCd = playerState.parryCooldownRemaining ?? 0;
      const parryReady = parryCd <= 0.01 && !parrying;
      const parryRatio = playerState.parryTimeRatio ?? THREE.MathUtils.clamp(playerState.parryTimeRemaining, 0, 1);
      this._updateAbilityOrb(this.abSecondary, {
        iconKey: 'parry',
        label: 'PARRY',
        ratio: parrying ? parryRatio : playerState.parryCooldownRatio ?? 1,
        cdSeconds: parryCd,
        state: parrying ? 'active' : parryReady ? 'ready' : 'cooldown'
      });
    } else if (mode === 2) {
      const rktReady = Boolean(weaponState?.rocketReady);
      this._updateAbilityOrb(this.abSecondary, {
        iconKey: 'rocket',
        label: 'ROKET',
        ratio: weaponState?.rocketCooldownRatio ?? 1,
        cdSeconds: weaponState?.rocketCooldownRemaining ?? 0,
        state: rktReady ? 'ready' : 'cooldown'
      });
    } else if (mode === 3) {
      const shdActive = Boolean(staffState?.isShieldActive);
      const shdReady = Boolean(staffState?.shieldReady);
      this._updateAbilityOrb(this.abSecondary, {
        iconKey: 'snow_orb',
        label: 'KAR KÜRESİ',
        ratio: shdActive ? 1 : staffState?.shieldCooldownRatio ?? 1,
        cdSeconds: staffState?.shieldCooldownRemaining ?? 0,
        state: shdActive ? 'active' : shdReady ? 'ready' : 'cooldown',
        tint: shdActive ? 'frost' : ''
      });
    }

    // 5C. Universal F Ability: Extending Candy Cane Hook (Santa) OR Dark Souls Estus Flask (Ashen Knight)
    if (isSwordOnly) {
      const charges = playerState.estusCharges ?? 0;
      const maxCharges = Math.max(1, playerState.estusMax ?? 5);
      const isDrinking = Boolean(playerState.isDrinkingEstus);
      const cdRem = playerState.estusCooldownRemaining ?? 0;
      const hasCharges = charges > 0;
      this._updateAbilityOrb(this.abHook, {
        iconKey: 'estus',
        label: isDrinking ? 'İÇİLİYOR' : `ESTUS ${charges}/${maxCharges}`,
        ratio: isDrinking
          ? 1
          : !hasCharges
            ? 0
            : cdRem > 0.05
              ? playerState.estusCooldownRatio ?? 1
              : charges / maxCharges,
        cdSeconds: hasCharges && !isDrinking ? cdRem : 0,
        state: isDrinking
          ? 'active'
          : !hasCharges
            ? 'disabled'
            : cdRem > 0.05
              ? 'cooldown'
              : 'ready',
        tint: hasCharges ? 'ember' : ''
      });
    } else {
      const hookActive = Boolean(hookState?.isActive);
      const hookReady = Boolean(hookState?.hookReady);
      const hookHolding = Boolean(hookState?.isHolding || hookState?.isHoldingParts);
      const hookLabel = hookHolding
        ? 'BIRAK'
        : hookState?.isGrappling
          ? 'GRAPPLE'
          : hookActive
            ? 'AKTİF'
            : 'KANCA';
      this._updateAbilityOrb(this.abHook, {
        iconKey: 'hook',
        label: hookLabel,
        ratio: hookActive ? 1 : hookState?.hookCooldownRatio ?? 1,
        cdSeconds: hookState?.hookCooldownRemaining ?? 0,
        state: hookActive ? 'active' : hookReady ? 'ready' : 'cooldown',
        tint: hookHolding ? 'crimson' : ''
      });
    }

    // 5D. Universal Dodge Dash (SHIFT)
    const dashCd = playerState.dashCooldownRemaining ?? 0;
    const dashReady = dashCd <= 0.01 && !playerState.isDashing;
    this._updateAbilityOrb(this.abDash, {
      ratio: playerState.isDashing ? 1 : playerState.dashCooldownRatio ?? 1,
      cdSeconds: dashCd,
      state: playerState.isDashing ? 'active' : dashReady ? 'ready' : 'cooldown',
      tint: playerState.isDashing ? 'frost' : ''
    });

    // 5D. Universal Target Lock-On (MMB)
    const isLocked = Boolean(lockTargetPos && !playerState.isDead);
    this._updateAbilityOrb(this.abLock, {
      label: isLocked ? 'KİLİTLİ' : 'KİLİT',
      ratio: 1,
      state: isLocked ? 'active' : 'ready',
      tint: isLocked ? 'crimson' : ''
    });

    // 6. Stance Badge
    let stanceLabel = 'STD';
    if (playerState.isGrabbedByBoss) {
      stanceLabel = 'GRABBED!';
    } else if (playerState.isBossThrown) {
      stanceLabel = 'THROWN!';
    } else if (hookState?.isGrappling) {
      stanceLabel = 'GRAPPLE';
    } else if (hookState?.state === 'bursting') {
      stanceLabel = 'SNIPER!';
    } else if (hookState?.isHoldingParts) {
      stanceLabel = hookState.isCharging
        ? `SNIPER·${Math.round(hookState.chargeRatio * 100)}%`
        : 'BURST·3';
    } else if (hookState?.isHolding) {
      stanceLabel = hookState.isCharging
        ? `FLING·${Math.round(hookState.chargeRatio * 100)}%`
        : `HOOK·${hookState.bitesRemaining}/3`;
    } else if (hookState?.isActive) {
      stanceLabel = 'HOOK';
    } else if (playerState.isDrinkingEstus) {
      stanceLabel = 'ESTUS';
    } else if (playerState.isDashing) {
      stanceLabel = 'DASH';
    } else if (playerState.isShieldActive) {
      stanceLabel = 'SNOW·ORB';
    } else if (playerState.isStaffChanneling) {
      stanceLabel = 'ELF·CAST';
    } else if (playerState.isAttacking) {
      stanceLabel = playerState.attackIsFinisher ? 'FINISH' : `LGT·${playerState.attackComboStep}`;
    } else if (playerState.isParrying) {
      stanceLabel = 'PARRY';
    } else if (playerState.isRocketJumping) {
      stanceLabel = 'RKT·JMP';
    } else if (!playerState.isGrounded) {
      stanceLabel = 'AIR';
    } else if (playerState.weaponMode === 3) {
      stanceLabel = 'STAFF';
    } else if (playerState.weaponMode === 2) {
      stanceLabel = 'RIFLE';
    } else if (playerState.isGuarding) {
      stanceLabel = 'GUARD';
    } else if (playerState.isCrouching) {
      stanceLabel = 'CRH';
    } else if (playerState.isSprinting) {
      stanceLabel = 'SPR';
    }

    if (this.stanceEl.textContent !== stanceLabel) {
      this.stanceEl.textContent = stanceLabel;
    }
    this.stanceEl.classList.toggle(
      'is-highlight',
      Boolean(
        playerState.isGrabbedByBoss ||
          playerState.isBossThrown ||
          hookState?.isActive ||
          playerState.isAttacking ||
          playerState.isParrying ||
          playerState.isRocketJumping ||
          playerState.isDashing ||
          playerState.isShieldActive ||
          playerState.isStaffChanneling
      )
    );

    const shoulderText = shoulderSide >= 0 ? 'SHD:R' : 'SHD:L';
    if (this.shoulderEl.textContent !== shoulderText) {
      this.shoulderEl.textContent = shoulderText;
    }

    // 7. Reticle & Circular 1.0s Hook Fling Charge Ring
    this.reticleEl.classList.toggle('is-aiming', playerState.isAiming);
    this.reticleEl.classList.toggle('is-sprinting', playerState.isSprinting && !playerState.isAiming);
    this.reticleEl.classList.toggle('is-hook-active', Boolean(hookState?.isHolding));
    this.reticleEl.classList.toggle(
      'is-hook-locked',
      Boolean(hookState?.hasTarget && hookState?.hookReady && !hookState?.isHolding && !hookState?.isActive)
    );
    this.reticleEl.classList.toggle(
      'is-hook-max',
      Boolean(hookState?.isCharging && hookState.chargeRatio >= 0.96)
    );

    if (hookState?.isHolding) {
      const offset = CHARGE_CIRCUMFERENCE * (1.0 - hookState.chargeRatio);
      this.hookChargeArc.style.strokeDashoffset = offset.toFixed(2);
    } else {
      this.hookChargeArc.style.strokeDashoffset = CHARGE_CIRCUMFERENCE.toFixed(2);
    }

    // 8. Off-screen Directional Threat Arrow (prevents 360-degree blindside hits!)
    let bestOffscreenAngle = null;
    let bestUrgentScore = -Infinity;
    if (threats.length > 0 && !playerState.isDead) {
      camera.getWorldDirection(this._camFwd);
      this._camFwd.y = 0;
      this._camFwd.normalize();
      this._camRight.set(-this._camFwd.z, 0, this._camFwd.x);

      for (const th of threats) {
        this._toThreat.subVectors(th.pos, playerState.position);
        this._toThreat.y = 0;
        const dist = this._toThreat.length();
        if (dist < 0.5 || dist > 26) continue;
        this._toThreat.divideScalar(dist);

        const fwdDot = this._toThreat.dot(this._camFwd);
        if (fwdDot > 0.62) continue; // Already clearly inside forward screen view!

        const rightDot = this._toThreat.dot(this._camRight);
        const score = (th.urgent ? 25 : 10) - dist;
        if (score > bestUrgentScore) {
          bestUrgentScore = score;
          bestOffscreenAngle = Math.atan2(rightDot, fwdDot); // 0 = up, +PI/2 = right, PI = down
        }
      }
    }

    if (bestOffscreenAngle !== null) {
      this.dangerIndicatorEl.classList.add('is-visible');
      this.dangerIndicatorEl.style.transform = `rotate(${(bestOffscreenAngle * 180) / Math.PI}deg)`;
    } else {
      this.dangerIndicatorEl.classList.remove('is-visible');
    }

    // 9. Candy Cane Hook Target / Holding & 3-Bite / Sniper Burst Widget (Santa only)
    if (isSwordOnly) {
      this.hookWidgetEl.classList.remove('is-visible', 'is-holding', 'is-compact', 'is-cooldown');
    } else if (hookState?.isHoldingParts) {
      this.hookWidgetEl.classList.add('is-visible', 'is-holding');
      this.hookWidgetEl.classList.remove('is-compact', 'is-cooldown');
      this.hookPromptEl.textContent = hookState.isCharging
        ? `SNIPER BURST ŞARJI · ${Math.round(hookState.chargeRatio * 100)}% (3×20 DMG)`
        : 'SNIPER BURST HAZIR · 3 KANLI PARÇA (3×20 DMG)';
      this.hookSubhintEl.textContent =
        "LMB BASILI TUT (1s) & BIRAK: 3'LÜ SERİ SNIPER ATIŞI! · F: BIRAK";

      for (const pip of this.bitePips) {
        pip.classList.remove('is-eaten');
      }
    } else if (hookState?.isHolding) {
      this.hookWidgetEl.classList.add('is-visible', 'is-holding');
      this.hookWidgetEl.classList.remove('is-compact', 'is-cooldown');
      const isBomber = hookState.heldVariant === 'bomber';
      const isAttack = hookState.heldVariant === 'attack';
      const isSnow = hookState.heldVariant === 'snow';
      const throwDmg = hookState.bitesRemaining * 20;
      const speedLabel =
        hookState.bitesRemaining === 1
          ? 'HIZLI'
          : hookState.bitesRemaining === 2
            ? 'ORTA'
            : 'AĞIR';
      if (isAttack) {
        this.hookPromptEl.textContent = hookState.isCharging
          ? `FIRLATMA ŞARJI · ${Math.round(hookState.chargeRatio * 100)}% (${throwDmg} DMG · ${speedLabel})`
          : 'SALDIRI GEYİĞİ KANCADA · PARÇALA VEYA FIRLAT';
        this.hookSubhintEl.textContent =
          'RMB: 3 PARÇAYA AYIR (SNIPER BURST!) · LMB (1s): BÜTÜN FIRLAT (60 DMG) · F: BIRAK';
      } else if (isSnow) {
        if (hookState.heldIsFrozenSpiky) {
          this.hookPromptEl.textContent = hookState.isCharging
            ? `DONMUŞ DİKENLİ ŞARJ · ${Math.round(hookState.chargeRatio * 100)}% (8×25 BUZ DİKENİ!)`
            : 'DONMUŞ DİKENLİ GEYİK HAZIR! (8 BUZ DİKENİ)';
          this.hookSubhintEl.textContent =
            'LMB BASILI TUT (1s): FIRLAT · ÇARPINCA 8 YÖNE BUZ DİKENİ SAÇAR! · F: BIRAK';
        } else {
          this.hookPromptEl.textContent = hookState.isCharging
            ? `FIRLATMA ŞARJI · ${Math.round(hookState.chargeRatio * 100)}% (${throwDmg} DMG · ${speedLabel})`
            : 'KAR GEYİĞİ KANCADA · BUZLA VEYA FIRLAT';
          this.hookSubhintEl.textContent =
            'RMB: DİKENLİ BUZ GEYİĞİNE ÇEVİR (8 DİKEN!) · LMB (1s): FIRLAT · F: BIRAK';
        }
      } else if (isBomber) {
        if (hookState.heldIsBombArmed) {
          this.hookPromptEl.textContent = `BOMBA KURULU! (${hookState.heldBombFuse.toFixed(1)}s) · HEMEN FIRLAT!`;
          this.hookSubhintEl.textContent =
            'LMB BASILI TUT (1s): PİŞMİŞ BOMBAYI FIRLAT (100 DMG!) · ELİNDE PATLAMADAN AT!';
        } else {
          this.hookPromptEl.textContent = hookState.isCharging
            ? `FIRLATMA ŞARJI · ${Math.round(hookState.chargeRatio * 100)}% (60 DMG)`
            : 'PATLAYICI GEYİK KANCADA · FİTİLİ KUR!';
          this.hookSubhintEl.textContent =
            'RMB: 3.0s BOMBA FİTİLİNİ KUR · LMB (1s): FIRLAT · F: BIRAK';
        }
      } else {
        this.hookPromptEl.textContent = hookState.isCharging
          ? `FIRLATMA ŞARJI · ${Math.round(hookState.chargeRatio * 100)}% (${throwDmg} DMG · ${speedLabel})`
          : `NORMAL GEYİK · ${hookState.bitesRemaining}/3 PARÇA (${throwDmg} DMG · ${speedLabel})`;
        this.hookSubhintEl.textContent = `LMB BASILI TUT (1s): FIRLAT (${throwDmg} DMG) · RMB: PARÇA YE (+30 HP) · F: BIRAK`;
      }

      const eatenCount = 3 - hookState.bitesRemaining;
      for (const pip of this.bitePips) {
        const idx = Number(pip.dataset.bite);
        pip.classList.toggle('is-eaten', idx <= eatenCount);
      }
    } else if (hookState?.hasTarget && !hookState?.isActive && !playerState.isDead) {
      this.hookWidgetEl.classList.add('is-visible', 'is-compact');
      this.hookWidgetEl.classList.remove('is-holding');
      const onCd = !hookState.hookReady && hookState.hookCooldownRemaining > 0.05;
      this.hookWidgetEl.classList.toggle('is-cooldown', onCd);
      this.hookPromptEl.textContent = onCd
        ? `[F] KANCA · ${hookState.hookCooldownRemaining.toFixed(1)}s`
        : '[F] KANCA';
    } else {
      this.hookWidgetEl.classList.remove('is-visible', 'is-holding', 'is-compact', 'is-cooldown');
    }

    // 9B. Frost Chill Screen-Edge Vignette & Gingerbread Man Site of Grace Prompt
    this.frostVignetteEl?.classList.toggle('is-active', Boolean(playerState.isFrostSlowed && !playerState.isDead));
    this.bonfirePromptEl?.classList.toggle(
      'is-visible',
      Boolean(nearBonfire && !playerState.isDead && !hookState?.isHolding)
    );

    // 9C. Armed Explosive Deer 3.0s On-Screen Bomb Countdown
    if (this.bombCountdownEl) {
      if (bombCountdown && bombCountdown.remaining > 0) {
        this.bombCountdownEl.classList.add('is-visible');
        this.bombCountdownEl.classList.toggle('is-urgent', bombCountdown.remaining <= 1.05);
        this.bombTimerValEl.textContent = `${bombCountdown.remaining.toFixed(1)}s`;
        const ratio = THREE.MathUtils.clamp(bombCountdown.remaining / Math.max(0.1, bombCountdown.max), 0, 1);
        const offset = BOMB_RING_CIRCUMFERENCE * (1.0 - ratio);
        this.bombRingArcEl.style.strokeDashoffset = offset.toFixed(2);
      } else {
        this.bombCountdownEl.classList.remove('is-visible', 'is-urgent');
      }
    }

    // 10. Timers (Toast, Wave Banner, Damage Vignette)
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('is-visible');
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.waveBannerEl.classList.remove('is-visible');
    }

    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer -= dt;
      if (this.damageFlashTimer <= 0) this.damageVignetteEl?.classList.remove('is-flashing');
    }

    if (this.milkVeilTimer > 0) {
      this.milkVeilTimer -= dt;
      if (this.milkVeilTimer <= 0) {
        this.milkVeilEl?.classList.remove('is-active', 'is-strong');
      }
    }

    // 11. World-projected floating damage / heal / parry popups & Lock-On Diamond Marker
    const w = window.innerWidth;
    const h = window.innerHeight;

    if (this.lockonMarkerEl) {
      if (lockTargetPos && !playerState.isDead) {
        this._projVec.copy(lockTargetPos).project(camera);
        if (this._projVec.z <= 1 && this._projVec.z >= -1) {
          const lx = (this._projVec.x * 0.5 + 0.5) * w;
          const ly = (-this._projVec.y * 0.5 + 0.5) * h;
          this.lockonMarkerEl.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0) translate(-50%, -50%)`;
          this.lockonMarkerEl.classList.add('is-visible');
        } else {
          this.lockonMarkerEl.classList.remove('is-visible');
        }
      } else {
        this.lockonMarkerEl.classList.remove('is-visible');
      }
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.age += dt;
      if (p.age >= p.maxLife) {
        p.el.remove();
        this.popups.splice(i, 1);
        continue;
      }

      const t = p.age / p.maxLife;
      this._projVec.copy(p.worldPos);
      this._projVec.y += t * 0.95;
      this._projVec.project(camera);

      if (this._projVec.z > 1) {
        p.el.style.opacity = '0';
        continue;
      }

      const sx = (this._projVec.x * 0.5 + 0.5) * w + p.jitterX;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h - t * 26;
      const opacity = t < 0.7 ? 1.0 : 1.0 - (t - 0.7) / 0.3;

      p.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      p.el.style.opacity = opacity.toFixed(2);
    }

    // 12A. Cinematic Bottom-Center Souls Boss Health Bar Dock (up to 3 active bosses)
    const dockedBossIds = new Set();
    if (this.soulsBossDock) {
      const dockedList = bossSnapshots.slice(0, 3);
      for (const b of dockedList) {
        dockedBossIds.add(b.id);
        let sEntry = this.soulsBossBars.get(b.id);
        const pct = Math.max(0, Math.min(100, (b.hp / Math.max(1, b.maxHp)) * 100));
        if (!sEntry) {
          const el = document.createElement('div');
          el.className = 'souls-boss-bar';
          el.innerHTML = `
            <div class="souls-boss-head">
              <div class="souls-boss-name-wrap">
                <span class="souls-boss-name"></span>
                <span class="souls-boss-state">SERSEMLEDİ</span>
              </div>
              <div class="souls-boss-numbers">
                <span class="souls-boss-burst"></span>
                <span class="souls-boss-hp-text"></span>
              </div>
            </div>
            <div class="souls-boss-frame">
              <div class="souls-boss-track">
                <div class="souls-boss-trail"></div>
                <div class="souls-boss-fill"></div>
                <div class="souls-boss-notches" aria-hidden="true">
                  <span></span><span></span><span></span>
                </div>
              </div>
            </div>
          `;
          this.soulsBossDock.appendChild(el);
          sEntry = {
            el,
            nameEl: el.querySelector('.souls-boss-name'),
            burstEl: el.querySelector('.souls-boss-burst'),
            hpTextEl: el.querySelector('.souls-boss-hp-text'),
            trailEl: el.querySelector('.souls-boss-trail'),
            fillEl: el.querySelector('.souls-boss-fill'),
            lastHp: b.hp,
            trailPct: pct,
            trailDelay: 0,
            burstAccum: 0,
            burstTimer: 0
          };
          this.soulsBossBars.set(b.id, sEntry);
        }

        const hpDelta = sEntry.lastHp - b.hp;
        if (hpDelta > 0.4) {
          sEntry.trailDelay = 0.38;
          sEntry.burstAccum += hpDelta;
          sEntry.burstTimer = 1.65;
        } else if (b.hp > sEntry.lastHp + 0.4) {
          sEntry.trailPct = Math.max(sEntry.trailPct, pct);
          sEntry.burstAccum = 0;
          sEntry.burstTimer = 0;
        }
        sEntry.lastHp = b.hp;

        if (sEntry.trailPct > pct) {
          if (sEntry.trailDelay > 0) {
            sEntry.trailDelay = Math.max(0, sEntry.trailDelay - dt);
          } else {
            const drain = Math.max(20, (sEntry.trailPct - pct) * 3.1);
            sEntry.trailPct = Math.max(pct, sEntry.trailPct - drain * dt);
          }
        } else {
          sEntry.trailPct = pct;
        }

        if (sEntry.burstTimer > 0) {
          sEntry.burstTimer -= dt;
          if (sEntry.burstTimer <= 0) {
            sEntry.burstAccum = 0;
          }
        }

        const rawLabel = b.label ?? 'GRINCH';
        const displayTitle = rawLabel.includes('·') ? rawLabel : `${rawLabel} · KIŞIN HIRSIZI`;
        if (sEntry.nameEl.textContent !== displayTitle) {
          sEntry.nameEl.textContent = displayTitle;
        }

        sEntry.fillEl.style.width = `${pct.toFixed(2)}%`;
        sEntry.trailEl.style.width = `${sEntry.trailPct.toFixed(2)}%`;
        sEntry.hpTextEl.textContent = `${Math.ceil(b.hp)} / ${b.maxHp}`;

        const showBurst = sEntry.burstAccum >= 1 && sEntry.burstTimer > 0;
        sEntry.burstEl.classList.toggle('is-visible', showBurst);
        if (showBurst) {
          sEntry.burstEl.textContent = `-${Math.round(sEntry.burstAccum)}`;
        }

        sEntry.el.classList.toggle('is-low', pct <= 30);
        sEntry.el.classList.toggle('is-stunned', b.state === 'stunned');
      }

      for (const [id, sEntry] of this.soulsBossBars.entries()) {
        if (!dockedBossIds.has(id)) {
          sEntry.el.remove();
          this.soulsBossBars.delete(id);
        }
      }

      const hasBoss = dockedList.length > 0;
      this.soulsBossDock.classList.toggle('is-visible', hasBoss);
      this.soulsBossDock.classList.toggle('is-multi', dockedList.length > 1);
      this.hudEl?.classList.toggle('has-boss', hasBoss);
    }

    // 12B. World-projected Boss Overhead Peril Icons (+ compact fallback card if >3 bosses)
    if (this.bossBarsLayer) {
      const seenIds = new Set();
      for (const b of bossSnapshots) {
        seenIds.add(b.id);
        let entry = this.bossBars.get(b.id);
        if (!entry) {
          const el = document.createElement('div');
          el.className = 'boss-hp-card';
          el.innerHTML = `
            <div class="boss-prompt-badge"></div>
            <div class="boss-hp-head">
              <span class="boss-hp-name"></span>
              <span class="boss-hp-val"></span>
            </div>
            <div class="boss-hp-track">
              <div class="boss-hp-fill"></div>
            </div>
          `;
          this.bossBarsLayer.appendChild(el);
          entry = {
            el,
            promptEl: el.querySelector('.boss-prompt-badge'),
            lastPrompt: null,
            lastPromptP: null,
            nameEl: el.querySelector('.boss-hp-name'),
            valEl: el.querySelector('.boss-hp-val'),
            fillEl: el.querySelector('.boss-hp-fill')
          };
          this.bossBars.set(b.id, entry);
        }

        const isDocked = dockedBossIds.has(b.id);
        entry.el.classList.toggle('is-prompt-only', isDocked);

        this._projVec.copy(b.headPos).project(camera);
        if (this._projVec.z > 1 || this._projVec.z < -1) {
          entry.el.style.opacity = '0';
          continue;
        }

        const sx = (this._projVec.x * 0.5 + 0.5) * w;
        const sy = (-this._projVec.y * 0.5 + 0.5) * h;
        const pct = Math.max(0, Math.min(1, b.hp / Math.max(1, b.maxHp)));

        entry.el.style.opacity = '1';
        entry.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        if (!isDocked) {
          entry.nameEl.textContent = b.label ?? 'GRINCH';
          entry.fillEl.style.width = `${(pct * 100).toFixed(1)}%`;
          entry.valEl.textContent = `${Math.ceil(b.hp)}/${b.maxHp}`;
        }
        entry.el.classList.toggle('is-low', pct <= 0.3);
        entry.el.classList.toggle('is-stunned', b.state === 'stunned');

        const promptKey = b.prompt ?? null;
        if (entry.lastPrompt !== promptKey) {
          entry.lastPrompt = promptKey;
          entry.promptEl.innerHTML = promptKey ? (BOSS_PROMPT_SVGS[promptKey] ?? '') : '';
        }
        const isAttackPrompt =
          promptKey === 'heavy' || promptKey === 'unparryable' || promptKey === 'grab';
        entry.promptEl.classList.toggle('is-ramping', isAttackPrompt);
        entry.promptEl.classList.toggle('is-heavy', promptKey === 'heavy');
        entry.promptEl.classList.toggle('is-unparryable', promptKey === 'unparryable');
        entry.promptEl.classList.toggle('is-grab', promptKey === 'grab');
        entry.promptEl.classList.toggle('is-heal', promptKey === 'heal');

        if (isAttackPrompt) {
          const pStr = THREE.MathUtils.clamp(b.promptProgress ?? 1, 0, 1).toFixed(3);
          if (entry.lastPromptP !== pStr) {
            entry.lastPromptP = pStr;
            entry.promptEl.style.setProperty('--prompt-p', pStr);
          }
        } else if (entry.lastPromptP !== null) {
          entry.lastPromptP = null;
          entry.promptEl.style.removeProperty('--prompt-p');
        }
      }

      for (const [id, entry] of this.bossBars.entries()) {
        if (!seenIds.has(id)) {
          entry.el.remove();
          this.bossBars.delete(id);
        }
      }
    }

    if (playerState.horizontalSpeed > 0.5) {
      this.movedTime += dt;
      if (this.movedTime > 6.0 && this.hintsEl && !this.hintsEl.classList.contains('is-dimmed')) {
        this.hintsEl.classList.add('is-dimmed');
      }
    }
  }
}
