import './toolbox.css';

/* @TOOLBOX_DEFAULT_MATH_START */
const DEFAULT_MATH = {
  "wave_firstBossDelay": 105,
  "wave_bossInterval": 300,
  "wave_godMode": false,
  "spawner_monsterScale": 1,
  "spawner_spawnDistance": 12.0,
  "spawner_monsterMaxHp": 666,
  "spawner_monsterSpeed": 5.4,
  "spawner_monsterAiEnabled": true,
  "atmo_fogDensity": 0.0074,
  "atmo_snowIntensity": 1.0,
  "atmo_torchIntensity": 1.0,
  "atmo_auroraIntensity": 1.0,
  "atmo_exposure": 1.12,
  "atmo_cameraFov": 60,
  "cam_normalHeight": 1.62,
  "cam_lockOnHeight": 1.62,
  "cam_aimHeight": 1.52,
  "cam_lockOnFovDelta": 0,
  "cam_aimFovDelta": -4,
  "cam_lockOnRotateSpeed": 12.5,
  "cam_lockOnMaxTurnDeg": 270,
  "cam_lockOnCloseDamp": 0.6,
  "cam_lockOnCloseRadius": 4.5,
  "music_volume": 0.75,
  "music_enabled": true,
  "sfx_volume": 0.85,
  "sfx_roomReverb": 0.32,
  "sfx_enabled": true,
  "logo_variant": "bonfire_blade",
  "logo_frame": "floating",
  "logo_size": 148,
  "logo_glow": 1.0
};
/* @TOOLBOX_DEFAULT_MATH_END */

const GAME_LOGO_CONCEPTS = [
  {
    id: 'bonfire_blade',
    code: '#1',
    label: 'Bonfire Blade',
    caption: '#1 · BONFIRE + CURVED BLADE',
    squareSrc: '/logos/bonfire-blade.png',
    cutoutSrc: '/logos/bonfire-blade-cutout.png'
  },
  {
    id: 'antler_crown',
    code: '#2',
    label: 'Antler Crown',
    caption: '#2 · ANTLER CROWN + RUNE RING',
    squareSrc: '/logos/antler-crown.png',
    cutoutSrc: '/logos/antler-crown-cutout.png'
  },
  {
    id: 'dark_bell',
    code: '#4',
    label: 'Dark Bell',
    caption: '#4 · DARK CRACKED RELIC BELL',
    squareSrc: '/logos/dark-bell.png',
    cutoutSrc: '/logos/dark-bell-cutout.png'
  }
];

const STORAGE_FALLBACK_KEY = 'gamejam_dev_toolbox_defaults_v5';

let liveMath = { ...DEFAULT_MATH };
let savedDefaults = { ...DEFAULT_MATH };

try {
  const raw = localStorage.getItem(STORAGE_FALLBACK_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      savedDefaults = { ...DEFAULT_MATH, ...parsed };
      liveMath = { ...savedDefaults };
    }
  }
} catch {
  // Ignore storage errors
}

function setSliderProgress(inputEl) {
  const min = parseFloat(inputEl.min);
  const max = parseFloat(inputEl.max);
  const val = parseFloat(inputEl.value);
  const ratio = max > min ? Math.max(0, Math.min(1, (val - min) / (max - min))) : 0;
  inputEl.style.setProperty('--slider-progress-ratio', ratio.toFixed(4));
  inputEl.classList.toggle('slider-at-zero', ratio <= 0.0001);
}

function buildSliderRow({ id, label, min, max, step, value, format }) {
  const formatted = format ? format(value) : String(value);
  return `
    <div class="dev-toolbox-row">
      <div class="dev-toolbox-label-group">
        <label class="dev-toolbox-label" for="${id}">${label}</label>
        <span class="dev-toolbox-value-tag" id="${id}-val">${formatted}</span>
      </div>
      <input
        class="dev-toolbox-slider"
        type="range"
        id="${id}"
        min="${min}"
        max="${max}"
        step="${step}"
        value="${value}"
      />
    </div>
  `;
}

function wireSlider(container, { id, key, format, onChange }) {
  const inputEl = container.querySelector(`#${id}`);
  const valEl = container.querySelector(`#${id}-val`);
  if (!inputEl) return null;

  const sync = (val) => {
    inputEl.value = String(val);
    if (valEl) valEl.textContent = format ? format(val) : String(val);
    setSliderProgress(inputEl);
  };

  sync(liveMath[key]);

  inputEl.addEventListener('input', () => {
    const num = parseFloat(inputEl.value);
    liveMath[key] = num;
    if (valEl) valEl.textContent = format ? format(num) : String(num);
    setSliderProgress(inputEl);
    onChange?.(num);
  });

  return sync;
}

function buildDetailFooterHTML() {
  return `
    <div class="dev-toolbox-footer">
      <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-reset-btn">Reset</button>
      <button type="button" class="dev-toolbox-btn btn-accent" id="dtb-save-btn">Save</button>
    </div>
  `;
}

export function initDeveloperToolbox(app) {
  let isOpen = false;
  let activeModuleId = null;
  let isAbComparing = false;
  let compareSnapshotB = null;
  let compareKeys = null;
  let pendingDeleteModuleId = null;
  let toastTimer = null;
  let activeDetailRefresh = null;

  function applyLiveMathToGame(state, onlyKeys = null) {
    const keySet = onlyKeys ? new Set(onlyKeys) : null;
    const shouldApply = (keys) => !keySet || keys.some((k) => keySet.has(k));

    if (shouldApply(['wave_firstBossDelay', 'wave_bossInterval'])) {
      app.waveDirector?.setTimers({
        firstBossDelay: state.wave_firstBossDelay,
        bossInterval: state.wave_bossInterval
      });
    }
    if (app.player && shouldApply(['wave_godMode'])) {
      app.player.godMode = Boolean(state.wave_godMode);
    }

    if (
      shouldApply([
        'spawner_monsterScale',
        'spawner_spawnDistance',
        'spawner_monsterMaxHp',
        'spawner_monsterSpeed',
        'spawner_monsterAiEnabled'
      ])
    ) {
      app.monsters?.updateConfig({
        scale: state.spawner_monsterScale,
        spawnDistance: state.spawner_spawnDistance,
        maxHp: state.spawner_monsterMaxHp,
        moveSpeed: state.spawner_monsterSpeed,
        aiEnabled: Boolean(state.spawner_monsterAiEnabled)
      });
    }

    if (app.atmosphere && state.atmo_fogDensity !== undefined && shouldApply(['atmo_fogDensity'])) {
      app.settings.fogDensity = state.atmo_fogDensity;
      app.atmosphere.setFogDensity(state.atmo_fogDensity);
      if (app.hud) {
        app.hud.settings.fogDensity = state.atmo_fogDensity;
        if (app.hud.fogSlider) app.hud.fogSlider.value = String(state.atmo_fogDensity);
        if (app.hud.fogVal) app.hud.fogVal.textContent = Number(state.atmo_fogDensity).toFixed(3);
      }
    }
    if (
      app.atmosphere &&
      state.atmo_snowIntensity !== undefined &&
      shouldApply(['atmo_snowIntensity'])
    ) {
      app.settings.snowIntensity = state.atmo_snowIntensity;
      app.atmosphere.setSnowIntensity(state.atmo_snowIntensity);
      if (app.hud) {
        app.hud.settings.snowIntensity = state.atmo_snowIntensity;
        if (app.hud.snowSlider) app.hud.snowSlider.value = String(state.atmo_snowIntensity);
        if (app.hud.snowVal) {
          app.hud.snowVal.textContent = `${Math.round(state.atmo_snowIntensity * 100)}%`;
        }
      }
    }
    if (
      app.atmosphere &&
      state.atmo_torchIntensity !== undefined &&
      shouldApply(['atmo_torchIntensity'])
    ) {
      app.settings.torchIntensity = state.atmo_torchIntensity;
      app.atmosphere.setTorchIntensity(state.atmo_torchIntensity);
    }
    if (
      app.atmosphere &&
      state.atmo_auroraIntensity !== undefined &&
      shouldApply(['atmo_auroraIntensity'])
    ) {
      app.settings.auroraIntensity = state.atmo_auroraIntensity;
      app.atmosphere.setAuroraIntensity(state.atmo_auroraIntensity);
    }
    if (app.renderer && state.atmo_exposure !== undefined && shouldApply(['atmo_exposure'])) {
      app.renderer.toneMappingExposure = state.atmo_exposure;
    }
    if (
      app.shoulderCamera &&
      shouldApply([
        'atmo_cameraFov',
        'cam_normalHeight',
        'cam_lockOnHeight',
        'cam_aimHeight',
        'cam_lockOnFovDelta',
        'cam_aimFovDelta',
        'cam_lockOnRotateSpeed',
        'cam_lockOnMaxTurnDeg',
        'cam_lockOnCloseDamp',
        'cam_lockOnCloseRadius'
      ])
    ) {
      app.shoulderCamera.updateConfig({
        baseFov: state.atmo_cameraFov,
        normalHeight: state.cam_normalHeight,
        lockOnHeight: state.cam_lockOnHeight,
        aimHeight: state.cam_aimHeight,
        lockOnFovDelta: state.cam_lockOnFovDelta,
        aimFovDelta: state.cam_aimFovDelta,
        lockOnRotateSpeed: state.cam_lockOnRotateSpeed,
        lockOnMaxTurnDeg: state.cam_lockOnMaxTurnDeg,
        lockOnCloseDamp: state.cam_lockOnCloseDamp,
        lockOnCloseRadius: state.cam_lockOnCloseRadius
      });
    }
    if (app.music && state.music_volume !== undefined && shouldApply(['music_volume'])) {
      app.settings.musicVolume = state.music_volume;
      app.music.setVolume(state.music_volume);
      if (app.hud) {
        app.hud.settings.musicVolume = state.music_volume;
        if (app.hud.musicSlider) {
          app.hud.musicSlider.value = String(state.music_volume);
          if (app.hud.musicVal) {
            app.hud.musicVal.textContent = `${Math.round(state.music_volume * 100)}%`;
          }
        }
      }
    }
    if (app.music && state.music_enabled !== undefined && shouldApply(['music_enabled'])) {
      app.settings.musicEnabled = Boolean(state.music_enabled);
      app.music.setEnabled(Boolean(state.music_enabled));
      if (app.hud) {
        app.hud.settings.musicEnabled = Boolean(state.music_enabled);
        if (app.hud.musicToggle) {
          app.hud.musicToggle.checked = Boolean(state.music_enabled);
        }
      }
    }
    if (app.audio && state.sfx_volume !== undefined && shouldApply(['sfx_volume'])) {
      app.audio.setSfxVolume(state.sfx_volume);
    }
    if (app.audio && state.sfx_roomReverb !== undefined && shouldApply(['sfx_roomReverb'])) {
      app.audio.setRoomReverb(state.sfx_roomReverb);
    }
    if (app.audio && state.sfx_enabled !== undefined && shouldApply(['sfx_enabled'])) {
      app.settings.audioEnabled = Boolean(state.sfx_enabled);
      app.audio.setEnabled(Boolean(state.sfx_enabled));
      if (app.hud) {
        app.hud.settings.audioEnabled = Boolean(state.sfx_enabled);
        if (app.hud.audioToggle) {
          app.hud.audioToggle.checked = Boolean(state.sfx_enabled);
        }
      }
    }

    if (shouldApply(['logo_variant', 'logo_frame', 'logo_size', 'logo_glow'])) {
      applyGameLogoToDom(state);
    }
  }

  function getSelectedLogoConcept(variantId) {
    return GAME_LOGO_CONCEPTS.find((c) => c.id === variantId) || null;
  }

  function applyGameLogoToDom(state) {
    const crestEl = document.getElementById('menu-crest');
    const imgEl = document.getElementById('menu-logo-img');
    const faviconEl = document.getElementById('app-favicon');
    const rootStyle = document.documentElement.style;

    const variantId = state.logo_variant || 'bonfire_blade';
    const frameMode = state.logo_frame === 'medallion' ? 'medallion' : 'floating';
    const sizePx = Number.isFinite(Number(state.logo_size)) ? Number(state.logo_size) : 148;
    const glowVal = Number.isFinite(Number(state.logo_glow)) ? Number(state.logo_glow) : 1.0;

    rootStyle.setProperty('--menu-logo-size', `${Math.round(sizePx)}px`);
    rootStyle.setProperty('--menu-logo-glow', glowVal.toFixed(2));

    const concept = getSelectedLogoConcept(variantId);
    if (crestEl) {
      crestEl.dataset.logoMode = concept ? 'emblem' : 'classic';
      crestEl.dataset.logoFrame = frameMode;
    }
    if (imgEl && concept) {
      const nextSrc = frameMode === 'medallion' ? concept.squareSrc : concept.cutoutSrc;
      if (imgEl.getAttribute('src') !== nextSrc) {
        imgEl.setAttribute('src', nextSrc);
      }
    }
    if (faviconEl && concept) {
      if (faviconEl.getAttribute('href') !== concept.squareSrc) {
        faviconEl.setAttribute('href', concept.squareSrc);
      }
    }
  }

  applyLiveMathToGame(liveMath);

  const TOOLBOX_MODULES = [
    /* @TOOLBOX_MODULE_START:game_logo */
    {
      id: 'game_logo',
      title: 'Game Logo Concepts',
      icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>`,
      keys: ['logo_variant', 'logo_frame', 'logo_size', 'logo_glow'],
      init(container, api) {
        container.innerHTML = `
          <div class="dev-toolbox-body">
            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Active Emblem Preview</span>
                <span class="dev-toolbox-status-pill" id="dtb-logo-code-pill">#1</span>
              </div>
              <div class="dev-toolbox-logo-stage">
                <div class="dev-toolbox-logo-stage-frame" id="dtb-logo-stage-frame">
                  <img class="dev-toolbox-logo-stage-img" id="dtb-logo-stage-img" src="/logos/bonfire-blade-cutout.png" alt="Logo preview" draggable="false" />
                </div>
                <div class="dev-toolbox-logo-stage-caption" id="dtb-logo-stage-caption">#1 · BONFIRE + CURVED BLADE</div>
              </div>
            </div>

            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Select Logo Concept</span>
              </div>
              <div class="dev-toolbox-logo-grid">
                ${GAME_LOGO_CONCEPTS.map(
                  (c) => `
                    <button type="button" class="dev-toolbox-logo-card" data-logo-variant="${c.id}">
                      <img class="dev-toolbox-logo-thumb" src="${c.squareSrc}" alt="${c.label}" draggable="false" />
                      <span class="dev-toolbox-logo-card-title">${c.label}</span>
                      <span class="dev-toolbox-logo-card-sub">Concept ${c.code}</span>
                    </button>
                  `
                ).join('')}
              </div>
              <button type="button" class="dev-toolbox-btn btn-secondary" data-logo-variant="classic" id="dtb-logo-classic-btn">
                Fallback: Classic SVG Crest
              </button>
            </div>

            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Menu Presentation</span>
              </div>
              <div class="dev-toolbox-action-row">
                <button type="button" class="dev-toolbox-btn btn-secondary" data-logo-frame="floating">
                  Floating Cutout
                </button>
                <button type="button" class="dev-toolbox-btn btn-secondary" data-logo-frame="medallion">
                  Gold Medallion
                </button>
              </div>
              ${buildSliderRow({
                id: 'dtb-logo-size',
                label: 'Menu Logo Size',
                min: 80,
                max: 220,
                step: 4,
                value: liveMath.logo_size,
                format: (v) => `${Math.round(v)}px`
              })}
              ${buildSliderRow({
                id: 'dtb-logo-glow',
                label: 'Aura Glow',
                min: 0,
                max: 1.5,
                step: 0.05,
                value: liveMath.logo_glow,
                format: (v) => `${Math.round(v * 100)}%`
              })}
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const codePill = container.querySelector('#dtb-logo-code-pill');
        const stageFrame = container.querySelector('#dtb-logo-stage-frame');
        const stageImg = container.querySelector('#dtb-logo-stage-img');
        const stageCaption = container.querySelector('#dtb-logo-stage-caption');
        const variantBtns = Array.from(container.querySelectorAll('[data-logo-variant]'));
        const frameBtns = Array.from(container.querySelectorAll('[data-logo-frame]'));

        const refreshLogoUI = () => {
          const variantId = liveMath.logo_variant || 'bonfire_blade';
          const frameMode = liveMath.logo_frame === 'medallion' ? 'medallion' : 'floating';
          const concept = getSelectedLogoConcept(variantId);

          if (concept) {
            if (codePill) codePill.textContent = `CONCEPT ${concept.code}`;
            if (stageCaption) stageCaption.textContent = concept.caption;
            if (stageFrame) {
              stageFrame.style.display = 'flex';
              stageFrame.classList.toggle('is-medallion', frameMode === 'medallion');
            }
            if (stageImg) {
              stageImg.src = frameMode === 'medallion' ? concept.squareSrc : concept.cutoutSrc;
            }
          } else {
            if (codePill) codePill.textContent = 'CLASSIC';
            if (stageCaption) stageCaption.textContent = 'ORIGINAL MINIMAL SVG CREST';
            if (stageFrame) stageFrame.style.display = 'none';
          }

          for (const btn of variantBtns) {
            const selected = btn.dataset.logoVariant === variantId;
            if (btn.classList.contains('dev-toolbox-logo-card')) {
              btn.classList.toggle('is-selected', selected);
            } else {
              btn.classList.toggle('btn-accent', selected);
              btn.classList.toggle('btn-secondary', !selected);
            }
          }

          for (const btn of frameBtns) {
            const selected = btn.dataset.logoFrame === frameMode;
            btn.classList.toggle('btn-accent', selected);
            btn.classList.toggle('btn-secondary', !selected);
          }
        };

        for (const btn of variantBtns) {
          btn.addEventListener('click', () => {
            const nextVariant = btn.dataset.logoVariant;
            liveMath.logo_variant = nextVariant;
            applyLiveMathToGame(liveMath, ['logo_variant']);
            refreshLogoUI();
            const concept = getSelectedLogoConcept(nextVariant);
            api.showToast(concept ? `Logo: ${concept.code} ${concept.label}` : 'Logo: Classic SVG Crest');
          });
        }

        for (const btn of frameBtns) {
          btn.addEventListener('click', () => {
            liveMath.logo_frame = btn.dataset.logoFrame;
            applyLiveMathToGame(liveMath, ['logo_frame']);
            refreshLogoUI();
            api.showToast(
              liveMath.logo_frame === 'medallion' ? 'Frame: Gold Medallion' : 'Frame: Floating Cutout'
            );
          });
        }

        const syncSize = wireSlider(container, {
          id: 'dtb-logo-size',
          key: 'logo_size',
          format: (v) => `${Math.round(v)}px`,
          onChange: () => applyLiveMathToGame(liveMath, ['logo_size'])
        });
        const syncGlow = wireSlider(container, {
          id: 'dtb-logo-glow',
          key: 'logo_glow',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['logo_glow'])
        });

        api.wireDetailFooter(container, this);
        refreshLogoUI();

        return () => {
          syncSize?.(liveMath.logo_size);
          syncGlow?.(liveMath.logo_glow);
          refreshLogoUI();
        };
      }
    },
    /* @TOOLBOX_MODULE_END:game_logo */
    /* @TOOLBOX_MODULE_START:wave_director */
    {
      id: 'wave_director',
      title: 'Wave & Boss Director',
      icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
      keys: ['wave_firstBossDelay', 'wave_bossInterval', 'wave_godMode'],
      init(container, api) {
        const isSandbox = app.gameMode === 'sandbox';
        container.innerHTML = `
          <div class="dev-toolbox-body">
            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Arena Mode</span>
                <span class="dev-toolbox-status-pill" id="dtb-wd-mode-pill">${isSandbox ? 'TEST ARENA' : '5-WAVE'}</span>
              </div>
              <div class="dev-toolbox-action-row">
                <button type="button" class="dev-toolbox-btn ${isSandbox ? 'btn-secondary' : 'btn-accent'}" id="dtb-wd-mode-endless">
                  5-Wave Arena
                </button>
                <button type="button" class="dev-toolbox-btn ${isSandbox ? 'btn-accent' : 'btn-secondary'}" id="dtb-wd-mode-sandbox">
                  Empty Test Arena
                </button>
              </div>
            </div>

            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">5-Wave Boss Schedule</span>
              </div>
              ${buildSliderRow({
                id: 'dtb-wd-first',
                label: 'First Boss Delay',
                min: 10,
                max: 300,
                step: 5,
                value: liveMath.wave_firstBossDelay,
                format: (v) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')} (${Math.round(v)}s)`
              })}
              ${buildSliderRow({
                id: 'dtb-wd-interval',
                label: 'Boss Repeat Interval',
                min: 30,
                max: 600,
                step: 15,
                value: liveMath.wave_bossInterval,
                format: (v) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')} (${Math.round(v)}s)`
              })}
              <div class="dev-toolbox-row dev-toolbox-checkbox-row">
                <label class="dev-toolbox-checkbox-label">
                  <input type="checkbox" id="dtb-wd-god" ${liveMath.wave_godMode ? 'checked' : ''} />
                  <span>God Mode (No HP Loss)</span>
                </label>
              </div>
            </div>

            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Live Controls</span>
              </div>
              <div class="dev-toolbox-action-stack">
                <button type="button" class="dev-toolbox-btn btn-spawn-hero" id="dtb-wd-trigger-boss">
                  + Trigger Boss Now
                </button>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-wd-next-wave">
                    Next Wave
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-wd-restart">
                    Restart Run
                  </button>
                </div>
              </div>
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const syncFirst = wireSlider(container, {
          id: 'dtb-wd-first',
          key: 'wave_firstBossDelay',
          format: (v) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')} (${Math.round(v)}s)`,
          onChange: () => applyLiveMathToGame(liveMath, ['wave_firstBossDelay'])
        });
        const syncInt = wireSlider(container, {
          id: 'dtb-wd-interval',
          key: 'wave_bossInterval',
          format: (v) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')} (${Math.round(v)}s)`,
          onChange: () => applyLiveMathToGame(liveMath, ['wave_bossInterval'])
        });

        const modePill = container.querySelector('#dtb-wd-mode-pill');
        const modeEndlessBtn = container.querySelector('#dtb-wd-mode-endless');
        const modeSandboxBtn = container.querySelector('#dtb-wd-mode-sandbox');

        const refreshModeUi = () => {
          const sandbox = app.gameMode === 'sandbox';
          if (modePill) modePill.textContent = sandbox ? 'TEST ARENA' : '5-WAVE';
          modeEndlessBtn?.classList.toggle('btn-accent', !sandbox);
          modeEndlessBtn?.classList.toggle('btn-secondary', sandbox);
          modeSandboxBtn?.classList.toggle('btn-accent', sandbox);
          modeSandboxBtn?.classList.toggle('btn-secondary', !sandbox);
        };

        modeEndlessBtn?.addEventListener('click', () => {
          app.startMode?.('endless');
          refreshModeUi();
          api.showToast('Switched to 5-Wave Arena');
        });
        modeSandboxBtn?.addEventListener('click', () => {
          app.startMode?.('sandbox');
          refreshModeUi();
          api.showToast('Switched to Empty Test Arena');
        });

        const godBox = container.querySelector('#dtb-wd-god');
        godBox.addEventListener('change', () => {
          liveMath.wave_godMode = godBox.checked;
          applyLiveMathToGame(liveMath, ['wave_godMode']);
        });

        container.querySelector('#dtb-wd-trigger-boss').addEventListener('click', async () => {
          await app.waveDirector?.triggerBossNow();
          api.showToast('Boss wave triggered!');
        });
        container.querySelector('#dtb-wd-next-wave').addEventListener('click', () => {
          if (app.waveDirector?.isSandbox?.()) {
            api.showToast('Waves disabled in Empty Test Arena');
            return;
          }
          const advanced = app.waveDirector?.skipToNextWave();
          api.showToast(advanced ? `Skipped to Wave ${app.waveDirector.wave}/${app.waveDirector.maxWaves}` : 'Already on final Wave 5/5');
        });
        container.querySelector('#dtb-wd-restart').addEventListener('click', () => {
          app.restartRun?.();
          api.showToast('Arena run restarted');
        });

        api.wireDetailFooter(container, this);

        return () => {
          syncFirst?.(liveMath.wave_firstBossDelay);
          syncInt?.(liveMath.wave_bossInterval);
          if (godBox) godBox.checked = Boolean(liveMath.wave_godMode);
          refreshModeUi();
        };
      }
    },
    /* @TOOLBOX_MODULE_END:wave_director */
    /* @TOOLBOX_MODULE_START:spawner */
    {
      id: 'spawner',
      title: 'Spawner',
      icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`,
      keys: [
        'spawner_monsterScale',
        'spawner_spawnDistance',
        'spawner_monsterMaxHp',
        'spawner_monsterSpeed',
        'spawner_monsterAiEnabled'
      ],
      init(container, api) {
        const isReady = Boolean(app.monsters?.isLoaded);
        const count = app.monsters?.monsters?.length ?? 0;

        container.innerHTML = `
          <div class="dev-toolbox-body">
            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Entities</span>
                <span class="dev-toolbox-value-tag" id="dtb-spawner-count">Active: ${count}</span>
              </div>

              <div class="dev-toolbox-status-bar">
                <span>green_monster.glb</span>
                <span class="dev-toolbox-status-pill" id="dtb-spawner-glb-status">${isReady ? 'GLB READY' : 'LOADING...'}</span>
              </div>

              <div class="dev-toolbox-status-bar">
                <span id="dtb-spawner-mode-label">Mode: ${app.gameMode === 'sandbox' ? 'Empty Test Arena' : '5-Wave Arena'}</span>
                <button type="button" class="dev-toolbox-mini-btn" id="dtb-spawner-mode-toggle">
                  ${app.gameMode === 'sandbox' ? 'To 5-Wave' : 'Test Arena'}
                </button>
              </div>

              <div class="dev-toolbox-action-stack">
                <button type="button" class="dev-toolbox-btn btn-spawn-hero" id="dtb-spawn-green-monster">
                  + Spawn Grinch (666 HP)
                </button>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-spawn-attack-deer">
                    + Attack (50)
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-spawn-snow-deer">
                    + Snow (30)
                  </button>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-spawn-reindeer">
                    + Explosive (60)
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-spawn-normal-deer">
                    + Normal (40)
                  </button>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-clear-monsters">
                    Clear Bosses
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-clear-all">
                    Clear All
                  </button>
                </div>
              </div>
            </div>

            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Grinch Tuning</span>
              </div>
              ${buildSliderRow({
                id: 'dtb-sp-scale',
                label: 'Monster Scale',
                min: 0.4,
                max: 2.0,
                step: 0.05,
                value: liveMath.spawner_monsterScale,
                format: (v) => `${v.toFixed(2)}x (~${(v * 3.85).toFixed(1)}m)`
              })}
              ${buildSliderRow({
                id: 'dtb-sp-dist',
                label: 'Spawn Distance',
                min: 4.0,
                max: 22.0,
                step: 0.5,
                value: liveMath.spawner_spawnDistance,
                format: (v) => `${v.toFixed(1)} m`
              })}
              ${buildSliderRow({
                id: 'dtb-sp-hp',
                label: 'Boss Max HP',
                min: 100,
                max: 2000,
                step: 50,
                value: liveMath.spawner_monsterMaxHp,
                format: (v) => `${Math.round(v)} HP`
              })}
              ${buildSliderRow({
                id: 'dtb-sp-speed',
                label: 'Move Speed',
                min: 0.5,
                max: 10.0,
                step: 0.1,
                value: liveMath.spawner_monsterSpeed,
                format: (v) => `${v.toFixed(1)} m/s`
              })}
              <div class="dev-toolbox-row dev-toolbox-checkbox-row">
                <label class="dev-toolbox-checkbox-label">
                  <input type="checkbox" id="dtb-sp-ai" ${liveMath.spawner_monsterAiEnabled ? 'checked' : ''} />
                  <span>Enable Boss AI (Chase &amp; Attack)</span>
                </label>
              </div>
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const countEl = container.querySelector('#dtb-spawner-count');
        const statusEl = container.querySelector('#dtb-spawner-glb-status');
        const modeLabelEl = container.querySelector('#dtb-spawner-mode-label');
        const modeToggleBtn = container.querySelector('#dtb-spawner-mode-toggle');
        const spawnMonsterBtn = container.querySelector('#dtb-spawn-green-monster');
        const spawnAttackDeerBtn = container.querySelector('#dtb-spawn-attack-deer');
        const spawnSnowDeerBtn = container.querySelector('#dtb-spawn-snow-deer');
        const spawnNormalDeerBtn = container.querySelector('#dtb-spawn-normal-deer');
        const spawnDeerBtn = container.querySelector('#dtb-spawn-reindeer');
        const clearBtn = container.querySelector('#dtb-clear-monsters');
        const clearAllBtn = container.querySelector('#dtb-clear-all');
        const aiCheckbox = container.querySelector('#dtb-sp-ai');

        const refreshStatus = () => {
          const active = app.monsters?.monsters?.length ?? 0;
          if (countEl) countEl.textContent = `Active: ${active}`;
          if (statusEl) {
            statusEl.textContent = app.monsters?.loadError
              ? 'LOAD ERROR'
              : app.monsters?.isLoaded
                ? 'GLB READY'
                : 'LOADING...';
          }
          const sandbox = app.gameMode === 'sandbox';
          if (modeLabelEl) {
            modeLabelEl.textContent = `Mode: ${sandbox ? 'Empty Test Arena' : '5-Wave Arena'}`;
          }
          if (modeToggleBtn) {
            modeToggleBtn.textContent = sandbox ? 'To 5-Wave' : 'Test Arena';
          }
        };

        modeToggleBtn?.addEventListener('click', () => {
          const next = app.gameMode === 'sandbox' ? 'endless' : 'sandbox';
          app.startMode?.(next);
          refreshStatus();
          api.showToast(next === 'sandbox' ? 'Switched to Empty Test Arena' : 'Switched to 5-Wave Arena');
        });

        spawnMonsterBtn.addEventListener('click', async () => {
          spawnMonsterBtn.disabled = true;
          try {
            const boss = await app.spawnGreenMonster();
            refreshStatus();
            if (boss) api.showToast(`Spawned Grinch #${boss.id} (${boss.maxHp} HP)`);
          } catch (err) {
            api.showToast(`Spawn error: ${err?.message || 'GLB load failed'}`);
          } finally {
            spawnMonsterBtn.disabled = false;
          }
        });

        spawnAttackDeerBtn.addEventListener('click', () => {
          app.spawnReindeerAhead?.(liveMath.spawner_spawnDistance, 'attack');
          api.showToast('Spawned Attack Deer (50 HP)');
        });

        spawnSnowDeerBtn.addEventListener('click', () => {
          app.spawnReindeerAhead?.(liveMath.spawner_spawnDistance, 'snow');
          api.showToast('Spawned Snow Deer (30 HP)');
        });

        spawnNormalDeerBtn.addEventListener('click', () => {
          app.spawnReindeerAhead?.(liveMath.spawner_spawnDistance, 'normal');
          api.showToast('Spawned Normal Deer (40 HP)');
        });

        spawnDeerBtn.addEventListener('click', () => {
          app.spawnReindeerAhead?.(liveMath.spawner_spawnDistance, 'bomber');
          api.showToast('Spawned Explosive Deer (60 HP)');
        });

        clearBtn.addEventListener('click', () => {
          const prev = app.monsters?.monsters?.length ?? 0;
          app.monsters?.clearAll();
          if (prev > 0) app.music?.onRestartRun?.();
          refreshStatus();
          api.showToast(prev > 0 ? `Cleared ${prev} boss(es)` : 'No active bosses');
        });

        clearAllBtn?.addEventListener('click', () => {
          app.clearArenaEntities?.({ silent: true });
          refreshStatus();
          api.showToast('Cleared all arena entities');
        });

        const syncScale = wireSlider(container, {
          id: 'dtb-sp-scale',
          key: 'spawner_monsterScale',
          format: (v) => `${v.toFixed(2)}x (~${(v * 3.85).toFixed(1)}m)`,
          onChange: () => applyLiveMathToGame(liveMath, ['spawner_monsterScale'])
        });
        const syncDist = wireSlider(container, {
          id: 'dtb-sp-dist',
          key: 'spawner_spawnDistance',
          format: (v) => `${v.toFixed(1)} m`,
          onChange: () => applyLiveMathToGame(liveMath, ['spawner_spawnDistance'])
        });
        const syncHp = wireSlider(container, {
          id: 'dtb-sp-hp',
          key: 'spawner_monsterMaxHp',
          format: (v) => `${Math.round(v)} HP`,
          onChange: () => applyLiveMathToGame(liveMath, ['spawner_monsterMaxHp'])
        });
        const syncSpeed = wireSlider(container, {
          id: 'dtb-sp-speed',
          key: 'spawner_monsterSpeed',
          format: (v) => `${v.toFixed(1)} m/s`,
          onChange: () => applyLiveMathToGame(liveMath, ['spawner_monsterSpeed'])
        });

        aiCheckbox.addEventListener('change', () => {
          liveMath.spawner_monsterAiEnabled = aiCheckbox.checked;
          applyLiveMathToGame(liveMath, ['spawner_monsterAiEnabled']);
        });

        api.wireDetailFooter(container, this);

        return () => {
          syncScale?.(liveMath.spawner_monsterScale);
          syncDist?.(liveMath.spawner_spawnDistance);
          syncHp?.(liveMath.spawner_monsterMaxHp);
          syncSpeed?.(liveMath.spawner_monsterSpeed);
          if (aiCheckbox) aiCheckbox.checked = Boolean(liveMath.spawner_monsterAiEnabled);
          refreshStatus();
        };
      }
    },
    /* @TOOLBOX_MODULE_END:spawner */
    /* @TOOLBOX_MODULE_START:camera_lockon */
    {
      id: 'camera_lockon',
      title: 'Camera & Lock-On',
      icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
      keys: [
        'cam_normalHeight',
        'cam_lockOnHeight',
        'cam_aimHeight',
        'atmo_cameraFov',
        'cam_lockOnFovDelta',
        'cam_aimFovDelta',
        'cam_lockOnRotateSpeed',
        'cam_lockOnMaxTurnDeg',
        'cam_lockOnCloseDamp',
        'cam_lockOnCloseRadius'
      ],
      init(container, api) {
        const formatHeight = (v) => `${Number(v).toFixed(2)} m`;
        const formatBaseFov = (v) => `${Math.round(v)} deg`;
        const formatFovOffset = (v) => {
          const d = Math.round(v);
          const sign = d > 0 ? '+' : '';
          const eff = Math.round(
            Math.max(32, Math.min(110, (liveMath.atmo_cameraFov ?? 60) + d))
          );
          return `${sign}${d} deg (${eff}°)`;
        };
        const formatRotateSpeed = (v) => {
          if (v >= 24.99) return 'INSTANT';
          if (v <= 4.5) return `${v.toFixed(1)} (Smooth)`;
          if (v <= 10.0) return `${v.toFixed(1)} (Balanced)`;
          return `${v.toFixed(1)} (Snappy)`;
        };
        const formatMaxTurn = (v) => (v >= 719.5 ? 'UNCAP' : `${Math.round(v)} deg/s`);
        const formatPercent = (v) => `${Math.round(v * 100)}%`;
        const formatMeters = (v) => `${Number(v).toFixed(1)} m`;

        container.innerHTML = `
          <div class="dev-toolbox-body">
            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Stance Preview</span>
                <span class="dev-toolbox-status-pill" id="dtb-cam-stance-pill">AUTO</span>
              </div>
              <div class="dev-toolbox-status-bar">
                <span id="dtb-cam-live-state">ACTIVE: NORMAL</span>
                <span class="dev-toolbox-value-tag" id="dtb-cam-live-readout">60° · 1.62m</span>
              </div>
              <div class="dev-toolbox-action-stack">
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-accent" data-cam-preview="auto">
                    Auto (Live)
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-cam-preview="normal">
                    Normal
                  </button>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-cam-preview="aim">
                    Aim
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-cam-preview="lockon">
                    Lock-On
                  </button>
                </div>
              </div>
            </div>

            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Camera Height</span>
              </div>
              ${buildSliderRow({
                id: 'dtb-cam-normal-h',
                label: 'Normal Height',
                min: 0.8,
                max: 3.2,
                step: 0.02,
                value: liveMath.cam_normalHeight,
                format: formatHeight
              })}
              ${buildSliderRow({
                id: 'dtb-cam-lockon-h',
                label: 'Lock-On Height',
                min: 0.8,
                max: 3.5,
                step: 0.02,
                value: liveMath.cam_lockOnHeight,
                format: formatHeight
              })}
              ${buildSliderRow({
                id: 'dtb-cam-aim-h',
                label: 'Aim Height',
                min: 0.8,
                max: 3.2,
                step: 0.02,
                value: liveMath.cam_aimHeight,
                format: formatHeight
              })}
            </div>

            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Field of View (FOV)</span>
              </div>
              ${buildSliderRow({
                id: 'dtb-cam-base-fov',
                label: 'Normal Base FOV',
                min: 45,
                max: 95,
                step: 1,
                value: liveMath.atmo_cameraFov,
                format: formatBaseFov
              })}
              ${buildSliderRow({
                id: 'dtb-cam-lockon-fov',
                label: 'Lock-On FOV Offset',
                min: -25,
                max: 25,
                step: 1,
                value: liveMath.cam_lockOnFovDelta,
                format: formatFovOffset
              })}
              ${buildSliderRow({
                id: 'dtb-cam-aim-fov',
                label: 'Aim FOV Offset',
                min: -25,
                max: 25,
                step: 1,
                value: liveMath.cam_aimFovDelta,
                format: formatFovOffset
              })}
            </div>

            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Lock-On Rotation</span>
              </div>
              ${buildSliderRow({
                id: 'dtb-cam-lock-speed',
                label: 'Tracking Speed',
                min: 1.5,
                max: 25.0,
                step: 0.5,
                value: liveMath.cam_lockOnRotateSpeed,
                format: formatRotateSpeed
              })}
              ${buildSliderRow({
                id: 'dtb-cam-lock-maxturn',
                label: 'Max Turn Rate Cap',
                min: 60,
                max: 720,
                step: 15,
                value: liveMath.cam_lockOnMaxTurnDeg,
                format: formatMaxTurn
              })}
              ${buildSliderRow({
                id: 'dtb-cam-lock-closedamp',
                label: 'Close-Range Softening',
                min: 0,
                max: 0.9,
                step: 0.05,
                value: liveMath.cam_lockOnCloseDamp,
                format: formatPercent
              })}
              ${buildSliderRow({
                id: 'dtb-cam-lock-closerad',
                label: 'Close-Range Distance',
                min: 1.5,
                max: 8.0,
                step: 0.5,
                value: liveMath.cam_lockOnCloseRadius,
                format: formatMeters
              })}
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const stancePill = container.querySelector('#dtb-cam-stance-pill');
        const liveStateEl = container.querySelector('#dtb-cam-live-state');
        const liveReadoutEl = container.querySelector('#dtb-cam-live-readout');
        const previewBtns = Array.from(container.querySelectorAll('[data-cam-preview]'));

        const refreshCameraStatus = () => {
          const tel = app.shoulderCamera?.getTelemetry?.();
          const preview = tel?.previewStance ?? 'auto';
          if (stancePill) {
            stancePill.textContent = preview === 'auto' ? 'AUTO' : `PREVIEW: ${preview.toUpperCase()}`;
          }
          for (const btn of previewBtns) {
            const selected = btn.dataset.camPreview === preview;
            btn.classList.toggle('btn-accent', selected);
            btn.classList.toggle('btn-secondary', !selected);
          }

          let effLocked = false;
          let effAim = false;
          if (preview === 'lockon') effLocked = true;
          else if (preview === 'aim') effAim = true;
          else if (preview === 'auto') {
            effLocked = Boolean(tel?.isLockedOn);
            effAim = Boolean(app.player?.weaponMode === 2 || (tel?.aimBlend ?? 0) > 0.5);
          }

          const stateName =
            effLocked && effAim
              ? 'LOCK-ON + AIM'
              : effLocked
                ? 'LOCK-ON'
                : effAim
                  ? 'AIM'
                  : 'NORMAL';
          const effHeight =
            liveMath.cam_normalHeight +
            (effLocked ? liveMath.cam_lockOnHeight - liveMath.cam_normalHeight : 0) +
            (effAim ? liveMath.cam_aimHeight - liveMath.cam_normalHeight : 0);
          const effFov = Math.max(
            32,
            Math.min(
              110,
              liveMath.atmo_cameraFov +
                (effLocked ? liveMath.cam_lockOnFovDelta : 0) +
                (effAim ? liveMath.cam_aimFovDelta : 0)
            )
          );

          if (liveStateEl) {
            const distTag =
              tel?.lastLockDistance != null ? ` · ${tel.lastLockDistance.toFixed(1)}m` : '';
            liveStateEl.textContent = `ACTIVE: ${stateName}${distTag}`;
          }
          if (liveReadoutEl) {
            liveReadoutEl.textContent = `${Math.round(effFov)}° · ${effHeight.toFixed(2)}m`;
          }
        };

        const syncNormalH = wireSlider(container, {
          id: 'dtb-cam-normal-h',
          key: 'cam_normalHeight',
          format: formatHeight,
          onChange: () => {
            applyLiveMathToGame(liveMath, ['cam_normalHeight']);
            refreshCameraStatus();
          }
        });
        const syncLockOnH = wireSlider(container, {
          id: 'dtb-cam-lockon-h',
          key: 'cam_lockOnHeight',
          format: formatHeight,
          onChange: () => {
            applyLiveMathToGame(liveMath, ['cam_lockOnHeight']);
            refreshCameraStatus();
          }
        });
        const syncAimH = wireSlider(container, {
          id: 'dtb-cam-aim-h',
          key: 'cam_aimHeight',
          format: formatHeight,
          onChange: () => {
            applyLiveMathToGame(liveMath, ['cam_aimHeight']);
            refreshCameraStatus();
          }
        });
        const syncLockOnFov = wireSlider(container, {
          id: 'dtb-cam-lockon-fov',
          key: 'cam_lockOnFovDelta',
          format: formatFovOffset,
          onChange: () => {
            applyLiveMathToGame(liveMath, ['cam_lockOnFovDelta']);
            refreshCameraStatus();
          }
        });
        const syncAimFov = wireSlider(container, {
          id: 'dtb-cam-aim-fov',
          key: 'cam_aimFovDelta',
          format: formatFovOffset,
          onChange: () => {
            applyLiveMathToGame(liveMath, ['cam_aimFovDelta']);
            refreshCameraStatus();
          }
        });
        const syncBaseFov = wireSlider(container, {
          id: 'dtb-cam-base-fov',
          key: 'atmo_cameraFov',
          format: formatBaseFov,
          onChange: () => {
            applyLiveMathToGame(liveMath, ['atmo_cameraFov']);
            syncLockOnFov?.(liveMath.cam_lockOnFovDelta);
            syncAimFov?.(liveMath.cam_aimFovDelta);
            refreshCameraStatus();
          }
        });
        const syncRotateSpeed = wireSlider(container, {
          id: 'dtb-cam-lock-speed',
          key: 'cam_lockOnRotateSpeed',
          format: formatRotateSpeed,
          onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnRotateSpeed'])
        });
        const syncMaxTurn = wireSlider(container, {
          id: 'dtb-cam-lock-maxturn',
          key: 'cam_lockOnMaxTurnDeg',
          format: formatMaxTurn,
          onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnMaxTurnDeg'])
        });
        const syncCloseDamp = wireSlider(container, {
          id: 'dtb-cam-lock-closedamp',
          key: 'cam_lockOnCloseDamp',
          format: formatPercent,
          onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnCloseDamp'])
        });
        const syncCloseRadius = wireSlider(container, {
          id: 'dtb-cam-lock-closerad',
          key: 'cam_lockOnCloseRadius',
          format: formatMeters,
          onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnCloseRadius'])
        });

        for (const btn of previewBtns) {
          btn.addEventListener('click', () => {
            const stance = btn.dataset.camPreview;
            app.shoulderCamera?.setPreviewStance?.(stance);
            refreshCameraStatus();
            api.showToast(`Camera preview: ${stance.toUpperCase()}`);
          });
        }

        api.wireDetailFooter(container, this);
        refreshCameraStatus();

        return () => {
          syncNormalH?.(liveMath.cam_normalHeight);
          syncLockOnH?.(liveMath.cam_lockOnHeight);
          syncAimH?.(liveMath.cam_aimHeight);
          syncBaseFov?.(liveMath.atmo_cameraFov);
          syncLockOnFov?.(liveMath.cam_lockOnFovDelta);
          syncAimFov?.(liveMath.cam_aimFovDelta);
          syncRotateSpeed?.(liveMath.cam_lockOnRotateSpeed);
          syncMaxTurn?.(liveMath.cam_lockOnMaxTurnDeg);
          syncCloseDamp?.(liveMath.cam_lockOnCloseDamp);
          syncCloseRadius?.(liveMath.cam_lockOnCloseRadius);
          refreshCameraStatus();
        };
      }
    },
    /* @TOOLBOX_MODULE_END:camera_lockon */
    /* @TOOLBOX_MODULE_START:atmosphere */
    {
      id: 'atmosphere',
      title: 'Atmosphere & Lighting',
      icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/></svg>`,
      keys: [
        'atmo_fogDensity',
        'atmo_snowIntensity',
        'atmo_torchIntensity',
        'atmo_auroraIntensity',
        'atmo_exposure'
      ],
      init(container, api) {
        container.innerHTML = `
          <div class="dev-toolbox-body">
            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Arena Lighting</span>
              </div>
              ${buildSliderRow({
                id: 'dtb-atmo-torch',
                label: 'Mountain Torch Light',
                min: 0,
                max: 2.5,
                step: 0.05,
                value: liveMath.atmo_torchIntensity,
                format: (v) => `${Math.round(v * 100)}%`
              })}
              ${buildSliderRow({
                id: 'dtb-atmo-aurora',
                label: 'Cliff Aurora Light',
                min: 0,
                max: 2.5,
                step: 0.05,
                value: liveMath.atmo_auroraIntensity,
                format: (v) => `${Math.round(v * 100)}%`
              })}
            </div>
            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Winter Night Arena</span>
              </div>
              ${buildSliderRow({
                id: 'dtb-atmo-fog',
                label: 'Night Fog Density',
                min: 0.002,
                max: 0.032,
                step: 0.001,
                value: liveMath.atmo_fogDensity,
                format: (v) => v.toFixed(3)
              })}
              ${buildSliderRow({
                id: 'dtb-atmo-snow',
                label: 'Snowfall Intensity',
                min: 0,
                max: 2.0,
                step: 0.1,
                value: liveMath.atmo_snowIntensity,
                format: (v) => `${Math.round(v * 100)}%`
              })}
              ${buildSliderRow({
                id: 'dtb-atmo-exp',
                label: 'Tone Exposure',
                min: 0.6,
                max: 1.8,
                step: 0.02,
                value: liveMath.atmo_exposure,
                format: (v) => `${v.toFixed(2)}x`
              })}
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const syncTorch = wireSlider(container, {
          id: 'dtb-atmo-torch',
          key: 'atmo_torchIntensity',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['atmo_torchIntensity'])
        });
        const syncAurora = wireSlider(container, {
          id: 'dtb-atmo-aurora',
          key: 'atmo_auroraIntensity',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['atmo_auroraIntensity'])
        });
        const syncFog = wireSlider(container, {
          id: 'dtb-atmo-fog',
          key: 'atmo_fogDensity',
          format: (v) => v.toFixed(3),
          onChange: () => applyLiveMathToGame(liveMath, ['atmo_fogDensity'])
        });
        const syncSnow = wireSlider(container, {
          id: 'dtb-atmo-snow',
          key: 'atmo_snowIntensity',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['atmo_snowIntensity'])
        });
        const syncExp = wireSlider(container, {
          id: 'dtb-atmo-exp',
          key: 'atmo_exposure',
          format: (v) => `${v.toFixed(2)}x`,
          onChange: () => applyLiveMathToGame(liveMath, ['atmo_exposure'])
        });

        api.wireDetailFooter(container, this);

        return () => {
          syncTorch?.(liveMath.atmo_torchIntensity);
          syncAurora?.(liveMath.atmo_auroraIntensity);
          syncFog?.(liveMath.atmo_fogDensity);
          syncSnow?.(liveMath.atmo_snowIntensity);
          syncExp?.(liveMath.atmo_exposure);
        };
      }
    },
    /* @TOOLBOX_MODULE_END:atmosphere */
    /* @TOOLBOX_MODULE_START:music */
    {
      id: 'music',
      title: 'Audio & Sekiro SFX',
      icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
      keys: ['music_volume', 'music_enabled', 'sfx_volume', 'sfx_roomReverb', 'sfx_enabled'],
      init(container, api) {
        const PHASE_LABELS = {
          wave: 'DALGA · SUGAR PLUM',
          boss1: 'BOSS FAZ 1 · KATEDRAL',
          boss2: 'BOSS FAZ 2 · ≤50% HP'
        };

        let comboPreview = 0;
        let bitePreview = 0;
        let grabToggle = false;
        let lockToggle = true;
        let bombToggle = false;
        let rocketToggle = false;
        let activeSfxTab = 'combat';

        const SFX_CATEGORIES = [
          {
            id: 'combat',
            label: 'Kılıç',
            items: [
              {
                id: 'slash',
                label: 'Kılıç Kombo 1-4',
                run: (a) => {
                  comboPreview = (comboPreview % 4) + 1;
                  a.playSlash(comboPreview);
                  return `Kılıç Savurma #${comboPreview}`;
                }
              },
              {
                id: 'parry_guard',
                label: 'Parry Guard',
                run: (a) => {
                  a.playParry();
                  return 'Parry Stance Guard';
                }
              },
              {
                id: 'sekiro_parry',
                label: 'SEKIRO DEFLECT',
                accent: true,
                run: (a) => {
                  a.playSekiroParry();
                  return 'Sekiro Steel Deflect!';
                }
              },
              {
                id: 'hit_sword',
                label: 'Kılıç Darbe',
                run: (a) => {
                  a.playHit(1.0, { kind: 'sword', comboStep: 2 });
                  return 'Kılıç Et/Zırh Darbesi';
                }
              },
              {
                id: 'hit_finisher',
                label: 'Ağır Finisher',
                run: (a) => {
                  a.playHit(1.3, { kind: 'sword', comboStep: 4, isFinisher: true });
                  return 'Ağır Finisher Darbe';
                }
              },
              {
                id: 'kill_normal',
                label: 'Kill Onayı',
                run: (a) => {
                  a.playKillConfirm(false, 'sword');
                  return 'Deathblow / Kill Onayı';
                }
              },
              {
                id: 'kill_boss',
                label: 'Boss Deathblow',
                run: (a) => {
                  a.playKillConfirm(true, 'sword');
                  return 'Boss Deathblow Gong';
                }
              },
              {
                id: 'player_dmg',
                label: 'Hasar Al',
                run: (a) => {
                  a.playPlayerDamage();
                  return 'Santa Hasar Darbesi';
                }
              }
            ]
          },
          {
            id: 'boss',
            label: 'Boss',
            items: [
              {
                id: 'boss_roar',
                label: 'Grinch Kükreme',
                accent: true,
                run: (a) => {
                  a.playMonsterRoar();
                  return 'Grinch Boss Kükreme';
                }
              },
              {
                id: 'boss_step',
                label: 'Ağır Boss Adım',
                run: (a) => {
                  a.playMonsterStep(1.25);
                  return 'Grinch Ağır Adım';
                }
              },
              {
                id: 'boss_atk',
                label: 'Pençe Savurma',
                run: (a) => {
                  a.playMonsterAttack();
                  return 'Grinch Pençe Savurma';
                }
              },
              {
                id: 'boss_bell',
                label: 'Paslı Bronz Çan',
                run: (a) => {
                  a.playMonsterBellJingle(0.95);
                  return 'Grinch Bronz Boyun Çanı';
                }
              },
              {
                id: 'peril_heavy',
                label: 'Ağır Peril (!)',
                run: (a) => {
                  a.playHeavyWarning();
                  return 'Sekiro Ağır Peril Uyarısı';
                }
              },
              {
                id: 'peril_grab',
                label: 'Yakalama Peril',
                run: (a) => {
                  a.playGrabWarning();
                  return 'Grinch Yakalama Peril';
                }
              },
              {
                id: 'grab_alt',
                label: 'Yakala / Fırlat',
                run: (a) => {
                  grabToggle = !grabToggle;
                  if (grabToggle) {
                    a.playGrabCatch();
                    return 'Grinch Yakalama';
                  }
                  a.playGrabThrow();
                  return 'Grinch Fırlatma';
                }
              },
              {
                id: 'boss_slam',
                label: 'Zıplama Slam',
                run: (a) => {
                  a.playBossSlam();
                  return 'Grinch Zıplama Slam';
                }
              },
              {
                id: 'wall_slam',
                label: 'Duvar Çarpma',
                run: (a) => {
                  a.playWallSlam();
                  return 'Kaya / Duvar Çarpma';
                }
              },
              {
                id: 'boss_death',
                label: 'Boss Ölüm',
                run: (a) => {
                  a.playMonsterDeath();
                  return 'Grinch Boss Ölüm';
                }
              }
            ]
          },
          {
            id: 'move',
            label: 'Hareket',
            items: [
              {
                id: 'step_snow',
                label: 'Kar / Çakıl Adım',
                run: (a) => {
                  a.playFootstep(0.9, false, false);
                  return 'Kar / Çakıl Ayak Sesi';
                }
              },
              {
                id: 'step_land',
                label: 'Ağır İniş',
                run: (a) => {
                  a.playFootstep(1.15, false, true);
                  return 'Ağır Kar İnişi';
                }
              },
              {
                id: 'dash',
                label: 'Dash / Pelerin',
                run: (a) => {
                  a.playDash();
                  return 'Pelerin Dash';
                }
              },
              {
                id: 'hook_launch',
                label: 'Kanca Fırlat',
                run: (a) => {
                  a.playHookLaunch();
                  return 'Kanca Zincir Fırlat';
                }
              },
              {
                id: 'hook_latch',
                label: 'Kanca Sapla',
                run: (a) => {
                  a.playHookLatch('boss');
                  return 'Demir Kanca Saplama';
                }
              },
              {
                id: 'hook_reel',
                label: 'Zincir Çek',
                run: (a) => {
                  a.playHookReel();
                  return 'Vinç / Zincir Çekme';
                }
              },
              {
                id: 'bite',
                label: 'Isırık 1-3',
                run: (a) => {
                  bitePreview = (bitePreview % 3) + 1;
                  a.playBite(bitePreview);
                  return `Organik Isırık #${bitePreview}`;
                }
              },
              {
                id: 'blood_split',
                label: 'Kan Parçala',
                run: (a) => {
                  a.playBloodSplit();
                  return 'Kanlı Parçalama';
                }
              }
            ]
          },
          {
            id: 'weapons',
            label: 'Silah',
            items: [
              {
                id: 'sniper_fire',
                label: 'Sniper Ateş',
                run: (a) => {
                  a.playSniperBlast(0, 0.7);
                  return 'Sniper Barut Patlaması';
                }
              },
              {
                id: 'sniper_hit',
                label: 'Sniper Darbe',
                run: (a) => {
                  a.playHit(1.25, { kind: 'sniper' });
                  return 'Sniper Kemik Darbesi';
                }
              },
              {
                id: 'candy_fire',
                label: 'Şeker Tüfeği',
                run: (a) => {
                  a.playCandyPop();
                  return 'Şeker Tüfeği Ateş';
                }
              },
              {
                id: 'candy_hit',
                label: 'Şeker Darbe',
                run: (a) => {
                  a.playHit(1.0, { kind: 'candy' });
                  return 'Sert Şeker Darbesi';
                }
              },
              {
                id: 'rocket_alt',
                label: 'Roket / Patlama',
                run: (a) => {
                  rocketToggle = !rocketToggle;
                  if (rocketToggle) {
                    a.playRocketLaunch();
                    return 'Roket Fırlatma';
                  }
                  a.playRocketExplosion();
                  return 'Roket / Bomba Patlama';
                }
              },
              {
                id: 'bomb_tick',
                label: 'Bomba Saat Tik',
                run: (a) => {
                  bombToggle = !bombToggle;
                  a.playBombTick(bombToggle);
                  return bombToggle ? 'Acil Mekanik Tik' : 'Mekanik Saat Tik';
                }
              },
              {
                id: 'ice_freeze',
                label: 'Buz Donma',
                run: (a) => {
                  a.playIceFreeze();
                  return 'Buz Çatlama / Donma';
                }
              },
              {
                id: 'ice_shatter',
                label: 'Buz Parçala',
                run: (a) => {
                  a.playIceShatter();
                  return 'Buz / Cam Patlaması';
                }
              },
              {
                id: 'elf_cast',
                label: 'Elf Büyü At',
                run: (a) => {
                  a.playElfCast();
                  return 'Elf Kristal Büyü';
                }
              },
              {
                id: 'elf_hit',
                label: 'Elf Darbe',
                run: (a) => {
                  a.playElfHit({});
                  return 'Elf Kristal Darbe';
                }
              },
              {
                id: 'shield_up',
                label: 'Kar Kalkanı Aç',
                run: (a) => {
                  a.playShieldUp();
                  return 'Kar Küresi Kalkanı';
                }
              },
              {
                id: 'shield_deflect',
                label: 'Kalkan Blok',
                run: (a) => {
                  a.playShieldDeflect();
                  return 'Kristal Kalkan Blok';
                }
              },
              {
                id: 'shield_break',
                label: 'Kalkan Kırıl',
                run: (a) => {
                  a.playShieldBreak();
                  return 'Kar Kalkanı Parçalanma';
                }
              },
              {
                id: 'telegraph',
                label: 'Geyik Uyarı',
                run: (a) => {
                  a.playTelegraphWarning();
                  return 'Çelik Parıltı Uyarısı';
                }
              }
            ]
          },
          {
            id: 'world',
            label: 'Dünya/UI',
            items: [
              {
                id: 'wave_horn',
                label: 'Dalga Borusu',
                run: (a) => {
                  a.playWaveHorn(false);
                  return 'Kolezyum Savaş Borusu';
                }
              },
              {
                id: 'boss_horn',
                label: 'Boss Borusu',
                accent: true,
                run: (a) => {
                  a.playWaveHorn(true);
                  return 'Boss Savaş Borusu';
                }
              },
              {
                id: 'milk_grace',
                label: 'Süt Site of Grace',
                run: (a) => {
                  a.playMilkGrace(true);
                  return 'Süt Grace Çanı';
                }
              },
              {
                id: 'lock_on',
                label: 'Lock-On / Off',
                run: (a) => {
                  a.playLockOn(lockToggle);
                  const msg = lockToggle ? 'Lock-On Kilidi' : 'Lock-On Bırak';
                  lockToggle = !lockToggle;
                  return msg;
                }
              },
              {
                id: 'ui_hover',
                label: 'Menü Hover',
                run: (a) => {
                  a.playMenuHover();
                  return 'Parşömen Hover';
                }
              },
              {
                id: 'ui_confirm',
                label: 'Menü Onay',
                run: (a) => {
                  a.playMenuConfirm();
                  return 'Souls Gong Onay';
                }
              },
              {
                id: 'ui_back',
                label: 'Menü Geri',
                run: (a) => {
                  a.playMenuBack();
                  return 'Ahşap / Taş Geri';
                }
              },
              {
                id: 'santa_vo',
                label: 'Santa Ho Ho Ho',
                run: (a) => {
                  a.playSantaHoHoHo();
                  return 'Santa Ho Ho Ho!';
                }
              }
            ]
          }
        ];

        container.innerHTML = `
          <div class="dev-toolbox-body">
            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Sekiro CC0 Foley SFX</span>
                <span class="dev-toolbox-status-pill" id="dtb-sfx-state-pill">LOADING</span>
              </div>

              ${buildSliderRow({
                id: 'dtb-sfx-vol',
                label: 'SFX Volume',
                min: 0,
                max: 1.3,
                step: 0.05,
                value: liveMath.sfx_volume,
                format: (v) => `${Math.round(v * 100)}%`
              })}

              ${buildSliderRow({
                id: 'dtb-sfx-reverb',
                label: 'Stone Courtyard Reverb',
                min: 0,
                max: 0.85,
                step: 0.02,
                value: liveMath.sfx_roomReverb,
                format: (v) => `${Math.round(v * 100)}%`
              })}

              <div class="dev-toolbox-row dev-toolbox-checkbox-row">
                <label class="dev-toolbox-checkbox-label">
                  <input type="checkbox" id="dtb-sfx-enabled" ${liveMath.sfx_enabled ? 'checked' : ''} />
                  <span>Enable Organic Foley SFX</span>
                </label>
              </div>
            </div>

            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">SFX Audition Soundboard</span>
                <span class="dev-toolbox-value-tag">CLICK TO PLAY</span>
              </div>
              <div class="dev-toolbox-sfx-tabs" id="dtb-sfx-tabs">
                ${SFX_CATEGORIES.map(
                  (cat) => `
                    <button
                      type="button"
                      class="dev-toolbox-sfx-tab ${cat.id === activeSfxTab ? 'is-active' : ''}"
                      data-sfx-tab="${cat.id}"
                    >${cat.label}</button>
                  `
                ).join('')}
              </div>
              <div class="dev-toolbox-sfx-grid" id="dtb-sfx-grid"></div>
            </div>

            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Sugar Plum Souls OST</span>
                <span class="dev-toolbox-value-tag" id="dtb-music-mode-tag">AUTO</span>
              </div>

              <div class="dev-toolbox-status-bar">
                <span id="dtb-music-phase-text">DALGA · SUGAR PLUM</span>
                <span class="dev-toolbox-status-pill" id="dtb-music-state-pill">LOADING</span>
              </div>

              ${buildSliderRow({
                id: 'dtb-music-vol',
                label: 'Music Volume',
                min: 0,
                max: 1,
                step: 0.05,
                value: liveMath.music_volume,
                format: (v) => `${Math.round(v * 100)}%`
              })}

              <div class="dev-toolbox-row dev-toolbox-checkbox-row">
                <label class="dev-toolbox-checkbox-label">
                  <input type="checkbox" id="dtb-music-enabled" ${liveMath.music_enabled ? 'checked' : ''} />
                  <span>Enable Boss Soundtrack</span>
                </label>
              </div>
            </div>

            <div class="dev-toolbox-section">
              <div class="dev-toolbox-section-header">
                <span class="dev-toolbox-section-title">Live Phase & Stingers</span>
              </div>
              <div class="dev-toolbox-action-stack">
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-music-phase="auto">
                    Auto (Adaptive)
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-music-phase="wave">
                    Dalga (Wave)
                  </button>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-music-phase="boss1">
                    Boss Faz 1
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-music-phase="boss2">
                    Boss Faz 2
                  </button>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-stg-enter">
                    Boss Enter
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-stg-p2">
                    Phase 2 Shift
                  </button>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-stg-victory">
                    Boss Victory
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-sfx-santa-hohoho">
                    Santa Ho Ho Ho
                  </button>
                </div>
              </div>
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const modeTag = container.querySelector('#dtb-music-mode-tag');
        const phaseText = container.querySelector('#dtb-music-phase-text');
        const statePill = container.querySelector('#dtb-music-state-pill');
        const sfxStatePill = container.querySelector('#dtb-sfx-state-pill');
        const enabledBox = container.querySelector('#dtb-music-enabled');
        const sfxEnabledBox = container.querySelector('#dtb-sfx-enabled');
        const phaseBtns = Array.from(container.querySelectorAll('[data-music-phase]'));
        const sfxTabBtns = Array.from(container.querySelectorAll('[data-sfx-tab]'));
        const sfxGrid = container.querySelector('#dtb-sfx-grid');

        const refreshSfxPill = () => {
          const s = app.audio?.getSnapshot?.();
          if (!s || !sfxStatePill) return;
          if (s.allLoaded) {
            sfxStatePill.textContent = `${s.loadedCount}/${s.totalCount} READY`;
          } else if (s.loadedCount > 0) {
            sfxStatePill.textContent = `${s.loadedCount}/${s.totalCount} LOAD`;
          } else {
            sfxStatePill.textContent = `0/${s.totalCount} IDLE`;
          }
        };

        const renderSfxGrid = () => {
          const cat = SFX_CATEGORIES.find((c) => c.id === activeSfxTab) ?? SFX_CATEGORIES[0];
          for (const btn of sfxTabBtns) {
            btn.classList.toggle('is-active', btn.dataset.sfxTab === cat.id);
          }
          if (!sfxGrid) return;
          sfxGrid.innerHTML = cat.items
            .map(
              (item) => `
                <button
                  type="button"
                  class="dev-toolbox-btn ${item.accent ? 'btn-accent' : 'btn-secondary'} dev-toolbox-sfx-btn"
                  data-sfx-item="${item.id}"
                >${item.label}</button>
              `
            )
            .join('');

          for (const btn of sfxGrid.querySelectorAll('[data-sfx-item]')) {
            btn.addEventListener('click', async () => {
              const item = cat.items.find((x) => x.id === btn.dataset.sfxItem);
              if (!item || !app.audio) return;
              await app.audio.ensureReady?.();
              const label = item.run(app.audio);
              refreshSfxPill();
              api.showToast(`SFX: ${label}`);
            });
          }
        };

        for (const tabBtn of sfxTabBtns) {
          tabBtn.addEventListener('click', () => {
            activeSfxTab = tabBtn.dataset.sfxTab;
            renderSfxGrid();
          });
        }

        const refreshMusicUI = () => {
          refreshSfxPill();
          const snap = app.music?.getSnapshot();
          if (!snap) return;
          if (modeTag) {
            modeTag.textContent = snap.overrideMode === 'auto' ? 'AUTO' : 'MANUAL';
          }
          if (phaseText) {
            phaseText.textContent = PHASE_LABELS[snap.activePhase] ?? snap.activePhase;
          }
          if (statePill) {
            statePill.textContent = snap.loopsStarted
              ? 'LIVE SYNC'
              : snap.isLoading
                ? 'DECODING...'
                : 'READY';
          }
          for (const btn of phaseBtns) {
            const isSelected = btn.dataset.musicPhase === snap.overrideMode;
            btn.classList.toggle('btn-accent', isSelected);
            btn.classList.toggle('btn-secondary', !isSelected);
          }
        };

        const syncSfxVol = wireSlider(container, {
          id: 'dtb-sfx-vol',
          key: 'sfx_volume',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['sfx_volume'])
        });

        const syncSfxReverb = wireSlider(container, {
          id: 'dtb-sfx-reverb',
          key: 'sfx_roomReverb',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['sfx_roomReverb'])
        });

        const syncVol = wireSlider(container, {
          id: 'dtb-music-vol',
          key: 'music_volume',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['music_volume'])
        });

        sfxEnabledBox.addEventListener('change', () => {
          liveMath.sfx_enabled = sfxEnabledBox.checked;
          applyLiveMathToGame(liveMath, ['sfx_enabled']);
        });

        enabledBox.addEventListener('change', () => {
          liveMath.music_enabled = enabledBox.checked;
          applyLiveMathToGame(liveMath, ['music_enabled']);
        });

        for (const btn of phaseBtns) {
          btn.addEventListener('click', () => {
            const mode = btn.dataset.musicPhase;
            app.music?.setPhaseOverride(mode);
            refreshMusicUI();
            api.showToast(`Music phase: ${mode.toUpperCase()}`);
          });
        }

        container.querySelector('#dtb-stg-enter').addEventListener('click', () => {
          app.music?.unlockAndStart();
          app.music?.playStinger('bossEnter', { duckSec: 1.15, duckLevel: 0.68 });
          api.showToast('Stinger: Boss Enter');
        });
        container.querySelector('#dtb-stg-p2').addEventListener('click', () => {
          app.music?.unlockAndStart();
          app.music?.playStinger('phase2', { duckSec: 0.8, duckLevel: 0.72 });
          api.showToast('Stinger: Phase 2 Shift');
        });
        container.querySelector('#dtb-stg-victory').addEventListener('click', () => {
          app.music?.unlockAndStart();
          app.music?.playStinger('victory', { duckSec: 3.0, duckLevel: 0.35 });
          api.showToast('Stinger: Boss Victory');
        });
        container.querySelector('#dtb-sfx-santa-hohoho').addEventListener('click', () => {
          app.audio?.unlock();
          app.audio?.playSantaHoHoHo();
          api.showToast('SFX: Santa Ho Ho Ho!');
        });

        api.wireDetailFooter(container, this);
        renderSfxGrid();
        refreshMusicUI();

        return () => {
          syncSfxVol?.(liveMath.sfx_volume);
          syncSfxReverb?.(liveMath.sfx_roomReverb);
          syncVol?.(liveMath.music_volume);
          if (sfxEnabledBox) sfxEnabledBox.checked = Boolean(liveMath.sfx_enabled);
          if (enabledBox) enabledBox.checked = Boolean(liveMath.music_enabled);
          refreshMusicUI();
        };
      }
    }
    /* @TOOLBOX_MODULE_END:music */
  ];

  // Build single-window canonical DOM
  const modal = document.createElement('div');
  modal.id = 'dev-toolbox-modal';
  modal.className = 'dev-toolbox-modal';
  modal.lang = 'en';
  modal.style.top = '72px';
  modal.style.right = '24px';
  modal.innerHTML = `
    <div class="dev-toolbox-header" id="dev-toolbox-drag-handle">
      <div class="dev-toolbox-title-group">
        <button type="button" class="dev-toolbox-back-btn" id="dtb-back-btn" title="Back to Hub" style="display:none;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <span class="dev-toolbox-title" id="dtb-header-title">Developer Toolbox</span>
        <span class="dev-toolbox-ab-badge" id="dtb-ab-badge" style="display:none;">A · ORIGINAL</span>
      </div>
      <div class="dev-toolbox-header-actions">
        <button type="button" class="dev-toolbox-icon-btn dev-toolbox-ab-btn" id="dtb-ab-compare-btn" title="Hold (or Alt) to peek original values">A/B</button>
        <button type="button" class="dev-toolbox-delete-btn" id="dtb-delete-module-btn" title="Delete Module" style="display:none;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
        </button>
        <button type="button" class="dev-toolbox-close-btn" id="dtb-close-btn" title="Close Toolbox">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>
      </div>
    </div>

    <div id="dtb-view-hub" class="dev-toolbox-view">
      <div class="dev-toolbox-hub-body">
        <div class="dev-toolbox-hub-list" id="dtb-hub-list"></div>
      </div>
    </div>

    <div id="dtb-view-detail" class="dev-toolbox-view" style="display:none;"></div>

    <div class="dev-toolbox-toast" id="dtb-toast" style="opacity:0;"></div>
  `;

  const confirmOverlay = document.createElement('div');
  confirmOverlay.id = 'dtb-confirm-overlay';
  confirmOverlay.className = 'dev-toolbox-confirm-overlay';
  confirmOverlay.innerHTML = `
    <div class="dev-toolbox-confirm-dialog">
      <div class="dev-toolbox-confirm-header">
        <span class="dev-toolbox-confirm-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>
        </span>
        <span class="dev-toolbox-confirm-title">Delete Module</span>
      </div>
      <div class="dev-toolbox-confirm-message" id="dtb-confirm-message">Remove this module permanently?</div>
      <div class="dev-toolbox-confirm-actions">
        <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-confirm-cancel">Cancel</button>
        <button type="button" class="dev-toolbox-btn btn-accent" id="dtb-confirm-ok">Delete</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  document.body.appendChild(confirmOverlay);

  const dragHandle = modal.querySelector('#dev-toolbox-drag-handle');
  const backBtn = modal.querySelector('#dtb-back-btn');
  const titleEl = modal.querySelector('#dtb-header-title');
  const abBtn = modal.querySelector('#dtb-ab-compare-btn');
  const abBadge = modal.querySelector('#dtb-ab-badge');
  const deleteBtn = modal.querySelector('#dtb-delete-module-btn');
  const closeBtn = modal.querySelector('#dtb-close-btn');
  const hubView = modal.querySelector('#dtb-view-hub');
  const hubList = modal.querySelector('#dtb-hub-list');
  const detailView = modal.querySelector('#dtb-view-detail');
  const toastEl = modal.querySelector('#dtb-toast');
  const confirmMsg = confirmOverlay.querySelector('#dtb-confirm-message');
  const confirmCancel = confirmOverlay.querySelector('#dtb-confirm-cancel');
  const confirmOk = confirmOverlay.querySelector('#dtb-confirm-ok');

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.style.opacity = '0';
    }, 1800);
  }

  function startAbCompare() {
    if (!isOpen || isAbComparing) return;
    const activeMod = activeModuleId
      ? TOOLBOX_MODULES.find((m) => m.id === activeModuleId)
      : null;
    compareKeys = activeMod ? [...activeMod.keys] : Object.keys(DEFAULT_MATH);
    isAbComparing = true;
    compareSnapshotB = { ...liveMath };
    for (const k of compareKeys) {
      if (k in savedDefaults) liveMath[k] = savedDefaults[k];
    }
    applyLiveMathToGame(liveMath, compareKeys);
    activeDetailRefresh?.();
    modal.classList.add('is-ab-comparing');
    abBtn.classList.add('is-ab-active');
    abBadge.style.display = 'inline-flex';
  }

  function stopAbCompare() {
    if (!isAbComparing) return;
    isAbComparing = false;
    const keysToRestore = compareKeys;
    compareKeys = null;
    if (compareSnapshotB) {
      liveMath = { ...compareSnapshotB };
      compareSnapshotB = null;
      applyLiveMathToGame(liveMath, keysToRestore);
      activeDetailRefresh?.();
    }
    modal.classList.remove('is-ab-comparing');
    abBtn.classList.remove('is-ab-active');
    abBadge.style.display = 'none';
  }

  function wireDetailFooter(container, mod) {
    const resetBtn = container.querySelector('#dtb-reset-btn');
    const saveBtn = container.querySelector('#dtb-save-btn');

    resetBtn?.addEventListener('click', () => {
      stopAbCompare();
      for (const k of mod.keys) {
        if (k in savedDefaults) liveMath[k] = savedDefaults[k];
      }
      applyLiveMathToGame(liveMath, mod.keys);
      activeDetailRefresh?.();
      showToast(`Reset ${mod.title}`);
    });

    saveBtn?.addEventListener('click', async () => {
      stopAbCompare();
      for (const k of mod.keys) {
        savedDefaults[k] = liveMath[k];
      }
      try {
        localStorage.setItem(STORAGE_FALLBACK_KEY, JSON.stringify(savedDefaults));
      } catch {
        // Ignore storage errors
      }

      try {
        const res = await fetch('/__toolbox/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ defaults: savedDefaults })
        });
        showToast(res.ok ? 'Saved to source' : 'Saved locally');
      } catch {
        showToast('Saved locally');
      }
    });
  }

  const moduleApi = { showToast, wireDetailFooter };

  function renderHub() {
    stopAbCompare();
    app.shoulderCamera?.setPreviewStance?.('auto');
    activeModuleId = null;
    activeDetailRefresh = null;
    titleEl.textContent = 'Developer Toolbox';
    backBtn.style.display = 'none';
    deleteBtn.style.display = 'none';
    hubView.style.display = 'flex';
    detailView.style.display = 'none';
    detailView.innerHTML = '';

    if (TOOLBOX_MODULES.length === 0) {
      hubList.innerHTML = `<div class="dev-toolbox-empty">No modules installed.</div>`;
      return;
    }

    hubList.innerHTML = TOOLBOX_MODULES.map(
      (mod) => `
        <div class="dev-toolbox-hub-card" data-module-id="${mod.id}">
          <div class="dev-toolbox-hub-card-left">
            <div class="dev-toolbox-hub-card-icon">${mod.icon}</div>
            <div class="dev-toolbox-hub-card-title">${mod.title}</div>
          </div>
          <div class="dev-toolbox-hub-card-right">
            <span class="dev-toolbox-hub-card-arrow">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m9 18 6-6-6-6"/></svg>
            </span>
          </div>
        </div>
      `
    ).join('');

    hubList.querySelectorAll('.dev-toolbox-hub-card').forEach((card) => {
      card.addEventListener('click', () => openModule(card.dataset.moduleId));
    });
  }

  function openModule(moduleId) {
    const mod = TOOLBOX_MODULES.find((m) => m.id === moduleId);
    if (!mod) return;
    stopAbCompare();
    activeModuleId = mod.id;
    titleEl.textContent = mod.title;
    backBtn.style.display = 'inline-flex';
    deleteBtn.style.display = 'inline-flex';
    hubView.style.display = 'none';
    detailView.style.display = 'flex';
    detailView.innerHTML = '';
    activeDetailRefresh = mod.init(detailView, moduleApi) || null;
  }

  function openDeleteConfirm(moduleId) {
    const mod = TOOLBOX_MODULES.find((m) => m.id === moduleId);
    if (!mod) return;
    pendingDeleteModuleId = moduleId;
    confirmMsg.textContent = `Permanently delete "${mod.title}" from the Developer Toolbox?`;
    confirmOverlay.style.display = 'flex';
  }

  function closeDeleteConfirm() {
    pendingDeleteModuleId = null;
    confirmOverlay.style.display = 'none';
  }

  confirmCancel.addEventListener('click', closeDeleteConfirm);
  confirmOk.addEventListener('click', async () => {
    const targetId = pendingDeleteModuleId;
    closeDeleteConfirm();
    if (!targetId) return;

    const idx = TOOLBOX_MODULES.findIndex((m) => m.id === targetId);
    if (idx !== -1) TOOLBOX_MODULES.splice(idx, 1);

    try {
      await fetch('/__toolbox/delete-module', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId: targetId })
      });
    } catch {
      // Ignore outside dev server
    }

    renderHub();
    showToast(`Deleted module: ${targetId}`);
  });

  function openToolbox() {
    if (isOpen) return;
    isOpen = true;
    modal.style.display = 'flex';
    if (!activeModuleId) renderHub();
    else activeDetailRefresh?.();
    app.input?.setToolboxOpen(true);
    app.music?.setToolboxOpen(true);
  }

  function closeToolbox({ fromEscape = false } = {}) {
    if (!isOpen) return;
    stopAbCompare();
    closeDeleteConfirm();
    app.shoulderCamera?.setPreviewStance?.('auto');
    isOpen = false;
    modal.style.display = 'none';
    app.input?.setToolboxOpen(false, { fromEscape });
    app.music?.setToolboxOpen(false);
  }

  function toggleToolbox() {
    if (isOpen) closeToolbox();
    else openToolbox();
  }

  backBtn.addEventListener('click', renderHub);
  closeBtn.addEventListener('click', closeToolbox);
  deleteBtn.addEventListener('click', () => {
    if (activeModuleId) openDeleteConfirm(activeModuleId);
  });

  abBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    startAbCompare();
  });
  window.addEventListener('pointerup', stopAbCompare);
  window.addEventListener('pointercancel', stopAbCompare);
  window.addEventListener('blur', stopAbCompare);

  let dragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  dragHandle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true;
    modal.classList.add('is-dragging');
    const rect = modal.getBoundingClientRect();
    modal.style.left = `${rect.left}px`;
    modal.style.top = `${rect.top}px`;
    modal.style.right = 'auto';
    dragOffsetX = e.clientX - rect.left;
    dragOffsetY = e.clientY - rect.top;
    dragHandle.setPointerCapture?.(e.pointerId);
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const maxX = Math.max(12, window.innerWidth - modal.offsetWidth - 12);
    const maxY = Math.max(12, window.innerHeight - 64);
    const nx = Math.max(12, Math.min(maxX, e.clientX - dragOffsetX));
    const ny = Math.max(12, Math.min(maxY, e.clientY - dragOffsetY));
    modal.style.left = `${nx}px`;
    modal.style.top = `${ny}px`;
  });

  window.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    modal.classList.remove('is-dragging');
  });

  const isEditable = (target) => {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  };

  window.addEventListener(
    'keydown',
    (e) => {
      if (isEditable(e.target)) return;

      const isConsoleKey =
        e.code === 'Backquote' ||
        (e.code === 'IntlBackslash' &&
          (e.key === '"' || e.key === 'é' || e.key === '`' || e.key === '~'));

      if (isConsoleKey) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) toggleToolbox();
        return;
      }

      if (e.key === 'Alt' && isOpen) {
        startAbCompare();
        return;
      }

      if (e.code === 'Escape' && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        if (confirmOverlay.style.display === 'flex') closeDeleteConfirm();
        else if (activeModuleId) renderHub();
        else closeToolbox({ fromEscape: true });
      }
    },
    true
  );

  window.addEventListener('keyup', (e) => {
    if (e.key === 'Alt') stopAbCompare();
  });

  app.monsters &&
    (app.monsters.onStatusChange = () => {
      if (isOpen && activeModuleId === 'spawner') {
        activeDetailRefresh?.();
      }
    });

  app.music &&
    (app.music.onStateChange = () => {
      if (isOpen && activeModuleId === 'music') {
        activeDetailRefresh?.();
      }
    });

  return {
    open: openToolbox,
    close: closeToolbox,
    toggle: toggleToolbox,
    openModule,
    isOpen: () => isOpen,
    syncMode: () => {
      if (isOpen && (activeModuleId === 'wave_director' || activeModuleId === 'spawner')) {
        activeDetailRefresh?.();
      }
    },
    setGodMode: (enabled) => {
      liveMath.wave_godMode = Boolean(enabled);
      if (isOpen && activeModuleId === 'wave_director') {
        activeDetailRefresh?.();
      }
    },
    syncExternalSettings: (patch = {}) => {
      if (!patch || typeof patch !== 'object') return;
      const changedKeys = [];
      for (const [k, v] of Object.entries(patch)) {
        if (k in liveMath && liveMath[k] !== v) {
          liveMath[k] = v;
          changedKeys.push(k);
        }
      }
      if (changedKeys.length > 0 && isOpen && activeModuleId) {
        const activeMod = TOOLBOX_MODULES.find((m) => m.id === activeModuleId);
        if (activeMod && changedKeys.some((k) => activeMod.keys.includes(k))) {
          activeDetailRefresh?.();
        }
      }
    }
  };
}
