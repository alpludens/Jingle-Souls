import './toolbox.css';
import TUNING_DEFAULTS from '../config/tuning.json';

const GAME_LOGO_CONCEPTS = [
  {
    id: 'bonfire_blade',
    code: '#1',
    label: 'Bonfire Blade',
    caption: '#1 · BONFIRE + EĞRİ KILIÇ',
    squareSrc: '/logos/bonfire-blade.png',
    cutoutSrc: '/logos/bonfire-blade-cutout.png'
  },
  {
    id: 'antler_crown',
    code: '#2',
    label: 'Antler Crown',
    caption: '#2 · BOYNUZ TAÇ + RÜN HALKASI',
    squareSrc: '/logos/antler-crown.png',
    cutoutSrc: '/logos/antler-crown-cutout.png'
  },
  {
    id: 'dark_bell',
    code: '#4',
    label: 'Dark Bell',
    caption: '#4 · KARANLIK ÇATLAK ÇAN',
    squareSrc: '/logos/dark-bell.png',
    cutoutSrc: '/logos/dark-bell-cutout.png'
  }
];

const OVERRIDE_STORAGE_KEY = 'jingle_souls_tuning_overrides_v1';
const SOURCE_HASH = JSON.stringify(TUNING_DEFAULTS);

let savedDefaults = { ...TUNING_DEFAULTS };
let liveMath = { ...TUNING_DEFAULTS };
let hasLocalOverrides = false;

// In production / packaged builds (where tuning.json cannot be written directly),
// apply local overrides ONLY if they belong to the same tuning.json version hash.
// In Vite dev mode, tuning.json is always the single authoritative source of truth.
if (!import.meta.env?.DEV) {
  try {
    const raw = localStorage.getItem(OVERRIDE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        parsed.sourceHash === SOURCE_HASH &&
        parsed.overrides &&
        typeof parsed.overrides === 'object'
      ) {
        savedDefaults = { ...TUNING_DEFAULTS, ...parsed.overrides };
        liveMath = { ...savedDefaults };
        hasLocalOverrides = Object.keys(parsed.overrides).length > 0;
      }
    }
  } catch {
    // Ignore storage errors
  }
}

// Crisp 14px minimalist line icons (Lucide-inspired)
const ICONS = {
  sliders: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square" stroke-linejoin="miter"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/></svg>`,
  swords: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square" stroke-linejoin="miter"><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" y1="19" x2="19" y2="13"/><line x1="16" y1="16" x2="20" y2="20"/><line x1="19" y1="21" x2="21" y2="19"/></svg>`,
  clock: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square" stroke-linejoin="miter"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`,
  shield: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square" stroke-linejoin="miter"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/></svg>`,
  skull: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square" stroke-linejoin="miter"><path d="M12 3a8 8 0 0 0-8 8c0 2.9 1.6 5.1 3 6v4h10v-4c1.4-.9 3-3.1 3-6a8 8 0 0 0-8-8z"/><circle cx="9" cy="11" r="1.2"/><circle cx="15" cy="11" r="1.2"/></svg>`,
  plus: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  skip: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>`,
  rotateCcw: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>`,
  trash: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14H5V6"/><path d="M8 6V4h8v2"/></svg>`,
  layers: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square" stroke-linejoin="miter"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>`,
  maximize: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`,
  ruler: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M3 17l14-14 4 4-14 14H3v-4z"/><line x1="9" y1="11" x2="11" y2="13"/><line x1="13" y1="7" x2="15" y2="9"/></svg>`,
  heart: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M12 21s-7-4.5-9-9.2C1.6 8.5 3.6 5 7 5c2 0 3.7 1.1 5 2.8C13.3 6.1 15 5 17 5c3.4 0 5.4 3.5 4 6.8-2 4.7-9 9.2-9 9.2z"/></svg>`,
  gauge: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M3 17a9 9 0 1 1 18 0"/><line x1="12" y1="17" x2="16.5" y2="11.5"/></svg>`,
  cpu: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><rect x="6" y="6" width="12" height="12"/><line x1="9" y1="2" x2="9" y2="6"/><line x1="15" y1="2" x2="15" y2="6"/><line x1="9" y1="18" x2="9" y2="22"/><line x1="15" y1="18" x2="15" y2="22"/><line x1="2" y1="9" x2="6" y2="9"/><line x1="2" y1="15" x2="6" y2="15"/><line x1="18" y1="9" x2="22" y2="9"/><line x1="18" y1="15" x2="22" y2="15"/></svg>`,
  camera: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M23 19H1V7h5l2-3h8l2 3h5v12z"/><circle cx="12" cy="13" r="3.5"/></svg>`,
  eye: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="2.8"/></svg>`,
  crosshair: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><circle cx="12" cy="12" r="8"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg>`,
  moveVertical: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><polyline points="8 7 12 3 16 7"/><polyline points="8 17 12 21 16 17"/><line x1="12" y1="3" x2="12" y2="21"/></svg>`,
  sun: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/><line x1="4.9" y1="4.9" x2="7.1" y2="7.1"/><line x1="16.9" y1="16.9" x2="19.1" y2="19.1"/><line x1="19.1" y1="4.9" x2="16.9" y2="7.1"/><line x1="7.1" y1="16.9" x2="4.9" y2="19.1"/></svg>`,
  flame: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M12 2c3 4 6 7 6 12a6 6 0 1 1-12 0c0-2.8 1.5-5.2 3.2-7.3.4 1.8 1.4 2.8 2.8 2.8 0-2.5-.5-5 0-7.5z"/></svg>`,
  sparkles: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6z"/></svg>`,
  cloud: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M6 19h13a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 9.1 9.4 4.2 4.2 0 0 0 6 19z"/></svg>`,
  snowflake: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="5" y1="5" x2="19" y2="19"/><line x1="19" y1="5" x2="5" y2="19"/></svg>`,
  music: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  volume: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5.5a9 9 0 0 1 0 13"/></svg>`,
  waves: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M2 12h3l2-6 4 12 3-9 2 3h6"/></svg>`,
  play: `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  zap: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  footprints: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M7 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M17 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/></svg>`,
  globe: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a13 13 0 0 1 0 18 13 13 0 0 1 0-18z"/></svg>`,
  badge: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><polygon points="12 2 15 8 22 9 17 14 18 21 12 18 6 21 7 14 2 9 9 8 12 2"/></svg>`,
  image: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><rect x="3" y="3" width="18" height="18"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
  save: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M19 21H5V3h11l3 3v15z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
  copy: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><rect x="9" y="9" width="12" height="12"/><path d="M5 15H3V3h12v2"/></svg>`,
  close: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  fileJson: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M14 2H6v20h12V8l-4-6z"/><polyline points="14 2 14 8 18 8"/></svg>`,
  compass: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><circle cx="12" cy="12" r="9"/><polygon points="16 8 14 14 8 16 10 10 16 8"/></svg>`,
  radio: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4"/><path d="M7.8 16.2a6 6 0 0 1 0-8.4"/><path d="M19.1 4.9a10 10 0 0 1 0 14.2"/><path d="M4.9 19.1a10 10 0 0 1 0-14.2"/></svg>`,
  box: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M21 16V8l-9-5-9 5v8l9 5 9-5z"/><polyline points="3.3 7 12 12 20.7 7"/><line x1="12" y1="22" x2="12" y2="12"/></svg>`
};

function setSliderProgress(inputEl) {
  const min = parseFloat(inputEl.min);
  const max = parseFloat(inputEl.max);
  const val = parseFloat(inputEl.value);
  const ratio = max > min ? Math.max(0, Math.min(1, (val - min) / (max - min))) : 0;
  inputEl.style.setProperty('--slider-progress-ratio', ratio.toFixed(4));
  inputEl.classList.toggle('slider-at-zero', ratio <= 0.0001);
}

function buildSectionHeader(title, icon, rightHtml = '') {
  return `
    <div class="dev-toolbox-section-header">
      <span class="dev-toolbox-section-title">
        <span class="dev-toolbox-section-icon">${icon}</span>
        <span>${title}</span>
      </span>
      ${rightHtml}
    </div>
  `;
}

function buildSliderRow({ id, label, icon, min, max, step, value, format }) {
  const formatted = format ? format(value) : String(value);
  return `
    <div class="dev-toolbox-row">
      <div class="dev-toolbox-label-group">
        <label class="dev-toolbox-label" for="${id}">
          ${icon ? `<span class="dev-toolbox-opt-icon">${icon}</span>` : ''}
          <span>${label}</span>
        </label>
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

function buildCheckboxRow({ id, label, icon, checked }) {
  return `
    <div class="dev-toolbox-row dev-toolbox-checkbox-row">
      <label class="dev-toolbox-checkbox-label" for="${id}">
        <span class="dev-toolbox-checkbox-left">
          ${icon ? `<span class="dev-toolbox-opt-icon">${icon}</span>` : ''}
          <span>${label}</span>
        </span>
        <input type="checkbox" id="${id}" ${checked ? 'checked' : ''} />
      </label>
    </div>
  `;
}

function wireSlider(container, { id, key, format, onChange, onDirtyChange }) {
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
    onDirtyChange?.();
  });

  return sync;
}

function buildDetailFooterHTML() {
  return `
    <div class="dev-toolbox-footer">
      <span class="dev-toolbox-footer-meta" id="dtb-footer-meta">
        ${ICONS.fileJson}
        <span>src/config/tuning.json</span>
      </span>
      <div class="dev-toolbox-footer-actions">
        <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-reset-btn">
          ${ICONS.rotateCcw}
          <span>Sıfırla</span>
        </button>
        <button type="button" class="dev-toolbox-btn btn-primary" id="dtb-save-btn">
          ${ICONS.save}
          <span>Kaydet</span>
        </button>
      </div>
    </div>
  `;
}

export function initDeveloperToolbox(app) {
  let isOpen = false;
  let activeModuleId = 'arena';
  let isAbComparing = false;
  let compareSnapshotB = null;
  let compareKeys = null;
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

    if (
      app.postProcessing &&
      shouldApply([
        'shader_bloomEnabled',
        'shader_bloomStrength',
        'shader_chromaticEnabled',
        'shader_chromaticStrength',
        'shader_ditherEnabled',
        'shader_ditherStrength'
      ])
    ) {
      const shaderPatch = {
        bloomEnabled: Boolean(state.shader_bloomEnabled),
        bloomStrength: Number(state.shader_bloomStrength),
        chromaticEnabled: Boolean(state.shader_chromaticEnabled),
        chromaticStrength: Number(state.shader_chromaticStrength),
        ditherEnabled: Boolean(state.shader_ditherEnabled),
        ditherStrength: Number(state.shader_ditherStrength)
      };
      Object.assign(app.settings, shaderPatch);
      app.postProcessing.updateConfig(shaderPatch);
      app.hud?.syncShaderControls?.(shaderPatch);
    }

    if (state.gfx_resolutionScale !== undefined && shouldApply(['gfx_resolutionScale'])) {
      app.setResolutionScale?.(state.gfx_resolutionScale);
      app.hud?.syncGraphicsControls?.({ resolutionScale: state.gfx_resolutionScale });
    }
    if (state.gfx_shadowQuality !== undefined && shouldApply(['gfx_shadowQuality'])) {
      app.setShadowQuality?.(state.gfx_shadowQuality);
      app.hud?.syncGraphicsControls?.({ shadowQuality: state.gfx_shadowQuality });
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

    const variantId = state.logo_variant || 'dark_bell';
    const frameMode = state.logo_frame === 'medallion' ? 'medallion' : 'floating';
    const sizePx = Number.isFinite(Number(state.logo_size)) ? Number(state.logo_size) : 220;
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

  const CATEGORIES = [
    { id: 'gameplay', label: 'Oynanış' },
    { id: 'visuals', label: 'Görsel & Kamera' },
    { id: 'audio', label: 'Ses' },
    { id: 'interface', label: 'Arayüz' }
  ];

  const TOOLBOX_MODULES = [
    // ── OYNANIŞ ───────────────────────────────────────────────────────────────
    {
      id: 'arena',
      category: 'gameplay',
      title: 'Arena & Dalgalar',
      subtitle: 'Oyun modu, boss zamanlaması ve hızlı akış kontrolleri',
      icon: ICONS.swords,
      keys: ['wave_firstBossDelay', 'wave_bossInterval', 'wave_godMode'],
      init(container, api) {
        const isSandbox = app.gameMode === 'sandbox';
        const isKnight = app.characterId === 'ashen_knight';
        const fmtSec = (v) =>
          `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')} (${Math.round(v)}sn)`;

        container.innerHTML = `
          <div class="dev-toolbox-body">
            <div class="dev-toolbox-section">
              ${buildSectionHeader(
                'Karakter',
                ICONS.shield,
                `<span class="dev-toolbox-status-pill" id="dtb-wd-char-pill">${isKnight ? 'KÜLLÜ ŞÖVALYE' : 'SANTA CLAUS'}</span>`
              )}
              <div class="dev-toolbox-action-row">
                <button type="button" class="dev-toolbox-btn ${isKnight ? 'btn-secondary' : 'btn-accent'}" id="dtb-wd-char-santa">
                  ${ICONS.sparkles}
                  <span>Santa Claus</span>
                </button>
                <button type="button" class="dev-toolbox-btn ${isKnight ? 'btn-accent' : 'btn-secondary'}" id="dtb-wd-char-knight">
                  ${ICONS.swords}
                  <span>Küllü Şövalye</span>
                </button>
              </div>
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader(
                'Arena Modu',
                ICONS.compass,
                `<span class="dev-toolbox-status-pill" id="dtb-wd-mode-pill">${isSandbox ? 'TEST ARENASI' : '5 DALGA'}</span>`
              )}
              <div class="dev-toolbox-action-row">
                <button type="button" class="dev-toolbox-btn ${isSandbox ? 'btn-secondary' : 'btn-accent'}" id="dtb-wd-mode-endless">
                  ${ICONS.swords}
                  <span>5 Dalga Arenası</span>
                </button>
                <button type="button" class="dev-toolbox-btn ${isSandbox ? 'btn-accent' : 'btn-secondary'}" id="dtb-wd-mode-sandbox">
                  ${ICONS.box}
                  <span>Boş Test Arenası</span>
                </button>
              </div>
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Dalga & Boss Zamanlaması', ICONS.clock)}
              ${buildSliderRow({
                id: 'dtb-wd-first',
                label: 'İlk Boss Gecikmesi',
                icon: ICONS.clock,
                min: 10,
                max: 300,
                step: 5,
                value: liveMath.wave_firstBossDelay,
                format: fmtSec
              })}
              ${buildSliderRow({
                id: 'dtb-wd-interval',
                label: 'Boss Tekrar Aralığı',
                icon: ICONS.rotateCcw,
                min: 30,
                max: 600,
                step: 15,
                value: liveMath.wave_bossInterval,
                format: fmtSec
              })}
              ${buildCheckboxRow({
                id: 'dtb-wd-god',
                label: 'Ölümsüzlük (God Mode)',
                icon: ICONS.shield,
                checked: liveMath.wave_godMode
              })}
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Canlı Kontroller', ICONS.zap)}
              <div class="dev-toolbox-action-stack">
                <button type="button" class="dev-toolbox-btn btn-spawn-hero" id="dtb-wd-trigger-boss">
                  ${ICONS.skull}
                  <span>Şimdi Boss Çağır</span>
                </button>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-wd-next-wave">
                    ${ICONS.skip}
                    <span>Sonraki Dalga</span>
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-wd-restart">
                    ${ICONS.rotateCcw}
                    <span>Koşuyu Sıfırla</span>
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
          format: fmtSec,
          onChange: () => applyLiveMathToGame(liveMath, ['wave_firstBossDelay']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncInt = wireSlider(container, {
          id: 'dtb-wd-interval',
          key: 'wave_bossInterval',
          format: fmtSec,
          onChange: () => applyLiveMathToGame(liveMath, ['wave_bossInterval']),
          onDirtyChange: api.refreshDirtyIndicators
        });

        const charPill = container.querySelector('#dtb-wd-char-pill');
        const charSantaBtn = container.querySelector('#dtb-wd-char-santa');
        const charKnightBtn = container.querySelector('#dtb-wd-char-knight');

        const refreshCharUi = () => {
          const knight = app.characterId === 'ashen_knight';
          if (charPill) charPill.textContent = knight ? 'KÜLLÜ ŞÖVALYE' : 'SANTA CLAUS';
          charSantaBtn?.classList.toggle('btn-accent', !knight);
          charSantaBtn?.classList.toggle('btn-secondary', knight);
          charKnightBtn?.classList.toggle('btn-accent', knight);
          charKnightBtn?.classList.toggle('btn-secondary', !knight);
        };

        charSantaBtn?.addEventListener('click', () => {
          app.setCharacter?.('santa', { silent: true });
          refreshCharUi();
          api.showToast('Karakter: Santa Claus');
        });
        charKnightBtn?.addEventListener('click', () => {
          app.setCharacter?.('ashen_knight', { silent: true });
          refreshCharUi();
          api.showToast('Karakter: Küllü Şövalye (Saf Kılıç)');
        });

        const modePill = container.querySelector('#dtb-wd-mode-pill');
        const modeEndlessBtn = container.querySelector('#dtb-wd-mode-endless');
        const modeSandboxBtn = container.querySelector('#dtb-wd-mode-sandbox');

        const refreshModeUi = () => {
          const sandbox = app.gameMode === 'sandbox';
          if (modePill) modePill.textContent = sandbox ? 'TEST ARENASI' : '5 DALGA';
          modeEndlessBtn?.classList.toggle('btn-accent', !sandbox);
          modeEndlessBtn?.classList.toggle('btn-secondary', sandbox);
          modeSandboxBtn?.classList.toggle('btn-accent', sandbox);
          modeSandboxBtn?.classList.toggle('btn-secondary', !sandbox);
        };

        modeEndlessBtn?.addEventListener('click', () => {
          app.startMode?.('endless');
          refreshModeUi();
          api.showToast('5 Dalga Arenasına geçildi');
        });
        modeSandboxBtn?.addEventListener('click', () => {
          app.startMode?.('sandbox');
          refreshModeUi();
          api.showToast('Boş Test Arenasına geçildi');
        });

        const godBox = container.querySelector('#dtb-wd-god');
        godBox.addEventListener('change', () => {
          liveMath.wave_godMode = godBox.checked;
          applyLiveMathToGame(liveMath, ['wave_godMode']);
          api.refreshDirtyIndicators();
        });

        container.querySelector('#dtb-wd-trigger-boss').addEventListener('click', async () => {
          await app.waveDirector?.triggerBossNow();
          api.showToast('Boss dalgası tetiklendi');
        });
        container.querySelector('#dtb-wd-next-wave').addEventListener('click', () => {
          if (app.waveDirector?.isSandbox?.()) {
            api.showToast('Boş Test Arenasında dalga akışı kapalı');
            return;
          }
          const advanced = app.waveDirector?.skipToNextWave();
          api.showToast(
            advanced
              ? `Dalga ${app.waveDirector.wave}/${app.waveDirector.maxWaves} başlatıldı`
              : 'Zaten son dalgadasın (5/5)'
          );
        });
        container.querySelector('#dtb-wd-restart').addEventListener('click', () => {
          app.restartRun?.();
          api.showToast('Arena koşusu sıfırlandı');
        });

        api.wireDetailFooter(container, this);

        return () => {
          syncFirst?.(liveMath.wave_firstBossDelay);
          syncInt?.(liveMath.wave_bossInterval);
          if (godBox) godBox.checked = Boolean(liveMath.wave_godMode);
          refreshModeUi();
          refreshCharUi();
        };
      }
    },
    {
      id: 'spawner',
      category: 'gameplay',
      title: 'Düşman Spawner',
      subtitle: 'Grinch ve geyik türlerini oluşturma, boss parametreleri',
      icon: ICONS.layers,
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
              ${buildSectionHeader(
                'Varlık Oluştur',
                ICONS.skull,
                `<span class="dev-toolbox-value-tag" id="dtb-spawner-count">Aktif Boss: ${count}</span>`
              )}

              <div class="dev-toolbox-status-bar">
                <span class="dev-toolbox-status-left">
                  ${ICONS.box}
                  <span>grinch_boss.glb</span>
                </span>
                <span class="dev-toolbox-status-pill" id="dtb-spawner-glb-status">${isReady ? 'HAZIR' : 'YÜKLENİYOR'}</span>
              </div>

              <div class="dev-toolbox-action-stack">
                <button type="button" class="dev-toolbox-btn btn-spawn-hero" id="dtb-spawn-green-monster">
                  ${ICONS.plus}
                  <span>Grinch Boss Oluştur (666 HP)</span>
                </button>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-spawn-attack-deer">
                    ${ICONS.plus}
                    <span>Saldırı Geyiği (50)</span>
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-spawn-snow-deer">
                    ${ICONS.plus}
                    <span>Kar Geyiği (30)</span>
                  </button>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-spawn-reindeer">
                    ${ICONS.plus}
                    <span>Patlayıcı Geyik (60)</span>
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-spawn-normal-deer">
                    ${ICONS.plus}
                    <span>Normal Geyik (40)</span>
                  </button>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-clear-monsters">
                    ${ICONS.trash}
                    <span>Bossları Temizle</span>
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-clear-all">
                    ${ICONS.trash}
                    <span>Arenayı Temizle</span>
                  </button>
                </div>
              </div>
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Grinch Parametreleri', ICONS.sliders)}
              ${buildSliderRow({
                id: 'dtb-sp-scale',
                label: 'Boss Ölçeği',
                icon: ICONS.maximize,
                min: 0.4,
                max: 2.0,
                step: 0.05,
                value: liveMath.spawner_monsterScale,
                format: (v) => `${v.toFixed(2)}x (~${(v * 3.85).toFixed(1)}m)`
              })}
              ${buildSliderRow({
                id: 'dtb-sp-dist',
                label: 'Doğma Mesafesi',
                icon: ICONS.ruler,
                min: 4.0,
                max: 22.0,
                step: 0.5,
                value: liveMath.spawner_spawnDistance,
                format: (v) => `${v.toFixed(1)} m`
              })}
              ${buildSliderRow({
                id: 'dtb-sp-hp',
                label: 'Maksimum Can',
                icon: ICONS.heart,
                min: 100,
                max: 2000,
                step: 50,
                value: liveMath.spawner_monsterMaxHp,
                format: (v) => `${Math.round(v)} HP`
              })}
              ${buildSliderRow({
                id: 'dtb-sp-speed',
                label: 'Hareket Hızı',
                icon: ICONS.gauge,
                min: 0.5,
                max: 10.0,
                step: 0.1,
                value: liveMath.spawner_monsterSpeed,
                format: (v) => `${v.toFixed(1)} m/s`
              })}
              ${buildCheckboxRow({
                id: 'dtb-sp-ai',
                label: 'Boss Yapay Zekası (Takip & Saldırı)',
                icon: ICONS.cpu,
                checked: liveMath.spawner_monsterAiEnabled
              })}
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const countEl = container.querySelector('#dtb-spawner-count');
        const statusEl = container.querySelector('#dtb-spawner-glb-status');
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
          if (countEl) countEl.textContent = `Aktif Boss: ${active}`;
          if (statusEl) {
            statusEl.textContent = app.monsters?.loadError
              ? 'YÜKLEME HATASI'
              : app.monsters?.isLoaded
                ? 'HAZIR'
                : 'YÜKLENİYOR';
          }
        };

        spawnMonsterBtn.addEventListener('click', async () => {
          spawnMonsterBtn.disabled = true;
          try {
            const boss = await app.spawnGreenMonster();
            refreshStatus();
            if (boss) api.showToast(`Grinch #${boss.id} oluşturuldu (${boss.maxHp} HP)`);
          } catch (err) {
            api.showToast(`Hata: ${err?.message || 'GLB yüklenemedi'}`);
          } finally {
            spawnMonsterBtn.disabled = false;
          }
        });

        spawnAttackDeerBtn.addEventListener('click', () => {
          app.spawnReindeerAhead?.(liveMath.spawner_spawnDistance, 'attack');
          api.showToast('Saldırı Geyiği oluşturuldu');
        });
        spawnSnowDeerBtn.addEventListener('click', () => {
          app.spawnReindeerAhead?.(liveMath.spawner_spawnDistance, 'snow');
          api.showToast('Kar Geyiği oluşturuldu');
        });
        spawnNormalDeerBtn.addEventListener('click', () => {
          app.spawnReindeerAhead?.(liveMath.spawner_spawnDistance, 'normal');
          api.showToast('Normal Geyik oluşturuldu');
        });
        spawnDeerBtn.addEventListener('click', () => {
          app.spawnReindeerAhead?.(liveMath.spawner_spawnDistance, 'bomber');
          api.showToast('Patlayıcı Geyik oluşturuldu');
        });

        clearBtn.addEventListener('click', () => {
          const prev = app.monsters?.monsters?.length ?? 0;
          app.monsters?.clearAll();
          if (prev > 0) app.music?.onRestartRun?.();
          refreshStatus();
          api.showToast(prev > 0 ? `${prev} boss temizlendi` : 'Aktif boss yok');
        });

        clearAllBtn?.addEventListener('click', () => {
          app.clearArenaEntities?.({ silent: true });
          refreshStatus();
          api.showToast('Tüm arena varlıkları temizlendi');
        });

        const syncScale = wireSlider(container, {
          id: 'dtb-sp-scale',
          key: 'spawner_monsterScale',
          format: (v) => `${v.toFixed(2)}x (~${(v * 3.85).toFixed(1)}m)`,
          onChange: () => applyLiveMathToGame(liveMath, ['spawner_monsterScale']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncDist = wireSlider(container, {
          id: 'dtb-sp-dist',
          key: 'spawner_spawnDistance',
          format: (v) => `${v.toFixed(1)} m`,
          onChange: () => applyLiveMathToGame(liveMath, ['spawner_spawnDistance']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncHp = wireSlider(container, {
          id: 'dtb-sp-hp',
          key: 'spawner_monsterMaxHp',
          format: (v) => `${Math.round(v)} HP`,
          onChange: () => applyLiveMathToGame(liveMath, ['spawner_monsterMaxHp']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncSpeed = wireSlider(container, {
          id: 'dtb-sp-speed',
          key: 'spawner_monsterSpeed',
          format: (v) => `${v.toFixed(1)} m/s`,
          onChange: () => applyLiveMathToGame(liveMath, ['spawner_monsterSpeed']),
          onDirtyChange: api.refreshDirtyIndicators
        });

        aiCheckbox.addEventListener('change', () => {
          liveMath.spawner_monsterAiEnabled = aiCheckbox.checked;
          applyLiveMathToGame(liveMath, ['spawner_monsterAiEnabled']);
          api.refreshDirtyIndicators();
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

    // ── GÖRSEL & KAMERA ───────────────────────────────────────────────────────
    {
      id: 'camera',
      category: 'visuals',
      title: 'Kamera & Kilit',
      subtitle: 'Omuz yüksekliği, görüş açısı (FOV) ve hedef kilidi takibi',
      icon: ICONS.camera,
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
        const formatBaseFov = (v) => `${Math.round(v)}°`;
        const formatFovOffset = (v) => {
          const d = Math.round(v);
          const sign = d > 0 ? '+' : '';
          const eff = Math.round(
            Math.max(32, Math.min(110, (liveMath.atmo_cameraFov ?? 60) + d))
          );
          return `${sign}${d}° (${eff}°)`;
        };
        const formatRotateSpeed = (v) => {
          if (v >= 24.99) return 'ANLIK';
          if (v <= 4.5) return `${v.toFixed(1)} (Yumuşak)`;
          if (v <= 10.0) return `${v.toFixed(1)} (Dengeli)`;
          return `${v.toFixed(1)} (Keskin)`;
        };
        const formatMaxTurn = (v) => (v >= 719.5 ? 'LİMİTSİZ' : `${Math.round(v)}°/sn`);
        const formatPercent = (v) => `${Math.round(v * 100)}%`;
        const formatMeters = (v) => `${Number(v).toFixed(1)} m`;

        container.innerHTML = `
          <div class="dev-toolbox-body">
            <div class="dev-toolbox-section">
              ${buildSectionHeader(
                'Kamera Perspektifi (V)',
                ICONS.camera,
                `<span class="dev-toolbox-status-pill" id="dtb-cam-persp-pill">TPS</span>`
              )}
              <div class="dev-toolbox-action-row">
                <button type="button" class="dev-toolbox-btn btn-accent" data-cam-persp="tps">
                  ${ICONS.camera}
                  <span>3. Şahıs (TPS)</span>
                </button>
                <button type="button" class="dev-toolbox-btn btn-secondary" data-cam-persp="fps">
                  ${ICONS.eye}
                  <span>1. Şahıs (FPS)</span>
                </button>
              </div>
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader(
                'Duruş Önizleme',
                ICONS.eye,
                `<span class="dev-toolbox-status-pill" id="dtb-cam-stance-pill">OTO</span>`
              )}
              <div class="dev-toolbox-status-bar">
                <span class="dev-toolbox-status-left" id="dtb-cam-live-state">AKTİF: NORMAL</span>
                <span class="dev-toolbox-value-tag" id="dtb-cam-live-readout">60° · 1.62m</span>
              </div>
              <div class="dev-toolbox-action-stack">
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-accent" data-cam-preview="auto">
                    ${ICONS.compass}
                    <span>Otomatik (Canlı)</span>
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-cam-preview="normal">
                    ${ICONS.camera}
                    <span>Normal</span>
                  </button>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-cam-preview="aim">
                    ${ICONS.crosshair}
                    <span>Nişan</span>
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-cam-preview="lockon">
                    ${ICONS.eye}
                    <span>Kilitli</span>
                  </button>
                </div>
              </div>
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Kamera Yüksekliği', ICONS.moveVertical)}
              ${buildSliderRow({
                id: 'dtb-cam-normal-h',
                label: 'Normal Yükseklik',
                icon: ICONS.moveVertical,
                min: 0.8,
                max: 3.2,
                step: 0.02,
                value: liveMath.cam_normalHeight,
                format: formatHeight
              })}
              ${buildSliderRow({
                id: 'dtb-cam-lockon-h',
                label: 'Kilitlenme Yüksekliği',
                icon: ICONS.crosshair,
                min: 0.8,
                max: 3.5,
                step: 0.02,
                value: liveMath.cam_lockOnHeight,
                format: formatHeight
              })}
              ${buildSliderRow({
                id: 'dtb-cam-aim-h',
                label: 'Nişan Yüksekliği',
                icon: ICONS.eye,
                min: 0.8,
                max: 3.2,
                step: 0.02,
                value: liveMath.cam_aimHeight,
                format: formatHeight
              })}
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Görüş Açısı (FOV)', ICONS.maximize)}
              ${buildSliderRow({
                id: 'dtb-cam-base-fov',
                label: 'Temel FOV',
                icon: ICONS.camera,
                min: 45,
                max: 95,
                step: 1,
                value: liveMath.atmo_cameraFov,
                format: formatBaseFov
              })}
              ${buildSliderRow({
                id: 'dtb-cam-lockon-fov',
                label: 'Kilitlenme FOV Farkı',
                icon: ICONS.crosshair,
                min: -25,
                max: 25,
                step: 1,
                value: liveMath.cam_lockOnFovDelta,
                format: formatFovOffset
              })}
              ${buildSliderRow({
                id: 'dtb-cam-aim-fov',
                label: 'Nişan FOV Farkı',
                icon: ICONS.eye,
                min: -25,
                max: 25,
                step: 1,
                value: liveMath.cam_aimFovDelta,
                format: formatFovOffset
              })}
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Kilitlenme Takibi', ICONS.crosshair)}
              ${buildSliderRow({
                id: 'dtb-cam-lock-speed',
                label: 'Takip Hızı',
                icon: ICONS.gauge,
                min: 1.5,
                max: 25.0,
                step: 0.5,
                value: liveMath.cam_lockOnRotateSpeed,
                format: formatRotateSpeed
              })}
              ${buildSliderRow({
                id: 'dtb-cam-lock-maxturn',
                label: 'Maks. Dönüş Limiti',
                icon: ICONS.rotateCcw,
                min: 60,
                max: 720,
                step: 15,
                value: liveMath.cam_lockOnMaxTurnDeg,
                format: formatMaxTurn
              })}
              ${buildSliderRow({
                id: 'dtb-cam-lock-closedamp',
                label: 'Yakın Mesafe Yumuşatma',
                icon: ICONS.sliders,
                min: 0,
                max: 0.9,
                step: 0.05,
                value: liveMath.cam_lockOnCloseDamp,
                format: formatPercent
              })}
              ${buildSliderRow({
                id: 'dtb-cam-lock-closerad',
                label: 'Yakın Mesafe Eşiği',
                icon: ICONS.ruler,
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

        const perspPill = container.querySelector('#dtb-cam-persp-pill');
        const perspBtns = Array.from(container.querySelectorAll('[data-cam-persp]'));
        const stancePill = container.querySelector('#dtb-cam-stance-pill');
        const liveStateEl = container.querySelector('#dtb-cam-live-state');
        const liveReadoutEl = container.querySelector('#dtb-cam-live-readout');
        const previewBtns = Array.from(container.querySelectorAll('[data-cam-preview]'));

        const STANCE_TR = {
          auto: 'OTO',
          normal: 'NORMAL',
          aim: 'NİŞAN',
          lockon: 'KİLİTLİ'
        };

        const refreshCameraStatus = () => {
          const tel = app.shoulderCamera?.getTelemetry?.();
          const persp = tel?.perspective ?? app.settings?.cameraPerspective ?? 'tps';
          if (perspPill) perspPill.textContent = persp === 'fps' ? 'FPS' : 'TPS';
          for (const btn of perspBtns) {
            const selected = btn.dataset.camPersp === persp;
            btn.classList.toggle('btn-accent', selected);
            btn.classList.toggle('btn-secondary', !selected);
          }
          const preview = tel?.previewStance ?? 'auto';
          if (stancePill) {
            stancePill.textContent = preview === 'auto' ? 'OTO' : `ÖNİZLEME: ${STANCE_TR[preview] || preview}`;
          }
          for (const btn of perspBtns) {
          btn.addEventListener('click', () => {
            const mode = btn.dataset.camPersp;
            app.setCameraPerspective?.(mode, { silent: true });
            refreshCameraStatus();
            api.showToast(mode === 'fps' ? 'Kamera: 1. Şahıs (FPS)' : 'Kamera: 3. Şahıs (TPS)');
          });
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
              ? 'KİLİTLİ + NİŞAN'
              : effLocked
                ? 'KİLİTLİ'
                : effAim
                  ? 'NİŞAN'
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
            liveStateEl.textContent = `AKTİF: ${stateName}${distTag}`;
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
          },
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncLockOnH = wireSlider(container, {
          id: 'dtb-cam-lockon-h',
          key: 'cam_lockOnHeight',
          format: formatHeight,
          onChange: () => {
            applyLiveMathToGame(liveMath, ['cam_lockOnHeight']);
            refreshCameraStatus();
          },
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncAimH = wireSlider(container, {
          id: 'dtb-cam-aim-h',
          key: 'cam_aimHeight',
          format: formatHeight,
          onChange: () => {
            applyLiveMathToGame(liveMath, ['cam_aimHeight']);
            refreshCameraStatus();
          },
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncLockOnFov = wireSlider(container, {
          id: 'dtb-cam-lockon-fov',
          key: 'cam_lockOnFovDelta',
          format: formatFovOffset,
          onChange: () => {
            applyLiveMathToGame(liveMath, ['cam_lockOnFovDelta']);
            refreshCameraStatus();
          },
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncAimFov = wireSlider(container, {
          id: 'dtb-cam-aim-fov',
          key: 'cam_aimFovDelta',
          format: formatFovOffset,
          onChange: () => {
            applyLiveMathToGame(liveMath, ['cam_aimFovDelta']);
            refreshCameraStatus();
          },
          onDirtyChange: api.refreshDirtyIndicators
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
          },
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncRotateSpeed = wireSlider(container, {
          id: 'dtb-cam-lock-speed',
          key: 'cam_lockOnRotateSpeed',
          format: formatRotateSpeed,
          onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnRotateSpeed']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncMaxTurn = wireSlider(container, {
          id: 'dtb-cam-lock-maxturn',
          key: 'cam_lockOnMaxTurnDeg',
          format: formatMaxTurn,
          onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnMaxTurnDeg']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncCloseDamp = wireSlider(container, {
          id: 'dtb-cam-lock-closedamp',
          key: 'cam_lockOnCloseDamp',
          format: formatPercent,
          onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnCloseDamp']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncCloseRadius = wireSlider(container, {
          id: 'dtb-cam-lock-closerad',
          key: 'cam_lockOnCloseRadius',
          format: formatMeters,
          onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnCloseRadius']),
          onDirtyChange: api.refreshDirtyIndicators
        });

        for (const btn of perspBtns) {
          btn.addEventListener('click', () => {
            const mode = btn.dataset.camPersp;
            app.setCameraPerspective?.(mode, { silent: true });
            refreshCameraStatus();
            api.showToast(mode === 'fps' ? 'Kamera: 1. Şahıs (FPS)' : 'Kamera: 3. Şahıs (TPS)');
          });
        }

        for (const btn of previewBtns) {
          btn.addEventListener('click', () => {
            const stance = btn.dataset.camPreview;
            app.shoulderCamera?.setPreviewStance?.(stance);
            refreshCameraStatus();
            api.showToast(`Kamera önizleme: ${STANCE_TR[stance] || stance}`);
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
    {
      id: 'atmosphere',
      category: 'visuals',
      title: 'Atmosfer & Işık',
      subtitle: 'Meşale, aurora, sis yoğunluğu, kar yağışı ve pozlama',
      icon: ICONS.sun,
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
              ${buildSectionHeader('Arena Işıkları', ICONS.flame)}
              ${buildSliderRow({
                id: 'dtb-atmo-torch',
                label: 'Dağ Meşalesi Işığı',
                icon: ICONS.flame,
                min: 0,
                max: 2.5,
                step: 0.05,
                value: liveMath.atmo_torchIntensity,
                format: (v) => `${Math.round(v * 100)}%`
              })}
              ${buildSliderRow({
                id: 'dtb-atmo-aurora',
                label: 'Uçurum Aurora Işığı',
                icon: ICONS.sparkles,
                min: 0,
                max: 2.5,
                step: 0.05,
                value: liveMath.atmo_auroraIntensity,
                format: (v) => `${Math.round(v * 100)}%`
              })}
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Kış Gecesi Ortamı', ICONS.snowflake)}
              ${buildSliderRow({
                id: 'dtb-atmo-fog',
                label: 'Gece Sisi Yoğunluğu',
                icon: ICONS.cloud,
                min: 0.002,
                max: 0.032,
                step: 0.001,
                value: liveMath.atmo_fogDensity,
                format: (v) => v.toFixed(3)
              })}
              ${buildSliderRow({
                id: 'dtb-atmo-snow',
                label: 'Kar Yağışı Yoğunluğu',
                icon: ICONS.snowflake,
                min: 0,
                max: 2.0,
                step: 0.1,
                value: liveMath.atmo_snowIntensity,
                format: (v) => `${Math.round(v * 100)}%`
              })}
              ${buildSliderRow({
                id: 'dtb-atmo-exp',
                label: 'Ton Pozlaması (Exposure)',
                icon: ICONS.sun,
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
          onChange: () => applyLiveMathToGame(liveMath, ['atmo_torchIntensity']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncAurora = wireSlider(container, {
          id: 'dtb-atmo-aurora',
          key: 'atmo_auroraIntensity',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['atmo_auroraIntensity']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncFog = wireSlider(container, {
          id: 'dtb-atmo-fog',
          key: 'atmo_fogDensity',
          format: (v) => v.toFixed(3),
          onChange: () => applyLiveMathToGame(liveMath, ['atmo_fogDensity']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncSnow = wireSlider(container, {
          id: 'dtb-atmo-snow',
          key: 'atmo_snowIntensity',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['atmo_snowIntensity']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncExp = wireSlider(container, {
          id: 'dtb-atmo-exp',
          key: 'atmo_exposure',
          format: (v) => `${v.toFixed(2)}x`,
          onChange: () => applyLiveMathToGame(liveMath, ['atmo_exposure']),
          onDirtyChange: api.refreshDirtyIndicators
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

    {
      id: 'shaders',
      category: 'visuals',
      title: 'Shader & Post-FX',
      subtitle: 'Bloom, Chromatic Aberration ve Bayer 4×4 Retro Dither',
      icon: ICONS.sparkles,
      keys: [
        'shader_bloomEnabled',
        'shader_bloomStrength',
        'shader_chromaticEnabled',
        'shader_chromaticStrength',
        'shader_ditherEnabled',
        'shader_ditherStrength',
        'gfx_resolutionScale',
        'gfx_shadowQuality'
      ],
      init(container, api) {
        container.innerHTML = `
          <div class="dev-toolbox-body">
            <div class="dev-toolbox-section">
              ${buildSectionHeader('Bloom (Işık Parlaması)', ICONS.sun)}
              ${buildCheckboxRow({
                id: 'dtb-sh-bloom-on',
                label: 'Bloom Aktif',
                icon: ICONS.sparkles,
                checked: liveMath.shader_bloomEnabled
              })}
              ${buildSliderRow({
                id: 'dtb-sh-bloom-str',
                label: 'Bloom Yoğunluğu',
                icon: ICONS.sun,
                min: 0.05,
                max: 1.5,
                step: 0.01,
                value: liveMath.shader_bloomStrength,
                format: (v) => `${Math.round(v * 100)}%`
              })}
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Chromatic Aberration', ICONS.layers)}
              ${buildCheckboxRow({
                id: 'dtb-sh-ca-on',
                label: 'Chromatic Aberration Aktif',
                icon: ICONS.eye,
                checked: liveMath.shader_chromaticEnabled
              })}
              ${buildSliderRow({
                id: 'dtb-sh-ca-str',
                label: 'Ayrışma Yoğunluğu',
                icon: ICONS.layers,
                min: 0.05,
                max: 1.5,
                step: 0.01,
                value: liveMath.shader_chromaticStrength,
                format: (v) => `${Math.round(v * 100)}%`
              })}
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Dither (Bayer 4×4 Retro)', ICONS.box)}
              ${buildCheckboxRow({
                id: 'dtb-sh-dither-on',
                label: 'Retro Bayer Dither Aktif',
                icon: ICONS.box,
                checked: liveMath.shader_ditherEnabled
              })}
              ${buildSliderRow({
                id: 'dtb-sh-dither-str',
                label: 'Retro Doku Yoğunluğu',
                icon: ICONS.sliders,
                min: 0.1,
                max: 1.0,
                step: 0.01,
                value: liveMath.shader_ditherStrength,
                format: (v) => `${Math.round(v * 100)}%`
              })}
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Performans & Kalite', ICONS.gauge)}
              <div class="dev-toolbox-row">
                <div class="dev-toolbox-label-group">
                  <span class="dev-toolbox-label">
                    <span class="dev-toolbox-opt-icon">${ICONS.maximize}</span>
                    <span>Çözünürlük Ölçeği (DPR)</span>
                  </span>
                  <span class="dev-toolbox-value-tag" id="dtb-gfx-res-val">${Number(liveMath.gfx_resolutionScale).toFixed(2)}x</span>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-dtb-res="0.85">0.85x</button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-dtb-res="1.25">1.25x</button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-dtb-res="1.5">1.5x</button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-dtb-res="2">2.0x</button>
                </div>
              </div>
              <div class="dev-toolbox-row">
                <div class="dev-toolbox-label-group">
                  <span class="dev-toolbox-label">
                    <span class="dev-toolbox-opt-icon">${ICONS.layers}</span>
                    <span>Gölge Haritası</span>
                  </span>
                  <span class="dev-toolbox-value-tag" id="dtb-gfx-shd-val">${liveMath.gfx_shadowQuality}</span>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-dtb-shd="low">512</button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-dtb-shd="medium">1024</button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-dtb-shd="high">2048</button>
                </div>
              </div>
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const bloomCb = container.querySelector('#dtb-sh-bloom-on');
        const caCb = container.querySelector('#dtb-sh-ca-on');
        const ditherCb = container.querySelector('#dtb-sh-dither-on');

        const syncBloomStr = wireSlider(container, {
          id: 'dtb-sh-bloom-str',
          key: 'shader_bloomStrength',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['shader_bloomStrength']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncCaStr = wireSlider(container, {
          id: 'dtb-sh-ca-str',
          key: 'shader_chromaticStrength',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['shader_chromaticStrength']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncDitherStr = wireSlider(container, {
          id: 'dtb-sh-dither-str',
          key: 'shader_ditherStrength',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['shader_ditherStrength']),
          onDirtyChange: api.refreshDirtyIndicators
        });

        bloomCb?.addEventListener('change', () => {
          liveMath.shader_bloomEnabled = Boolean(bloomCb.checked);
          applyLiveMathToGame(liveMath, ['shader_bloomEnabled']);
          api.refreshDirtyIndicators();
        });
        caCb?.addEventListener('change', () => {
          liveMath.shader_chromaticEnabled = Boolean(caCb.checked);
          applyLiveMathToGame(liveMath, ['shader_chromaticEnabled']);
          api.refreshDirtyIndicators();
        });
        ditherCb?.addEventListener('change', () => {
          liveMath.shader_ditherEnabled = Boolean(ditherCb.checked);
          applyLiveMathToGame(liveMath, ['shader_ditherEnabled']);
          api.refreshDirtyIndicators();
        });

        const resBtns = Array.from(container.querySelectorAll('[data-dtb-res]'));
        const resValEl = container.querySelector('#dtb-gfx-res-val');
        const shdBtns = Array.from(container.querySelectorAll('[data-dtb-shd]'));
        const shdValEl = container.querySelector('#dtb-gfx-shd-val');

        const syncPerfButtons = () => {
          const curRes = Number(liveMath.gfx_resolutionScale) || 1.25;
          if (resValEl) resValEl.textContent = `${curRes.toFixed(2).replace(/\.00$/, '.0')}x`;
          for (const b of resBtns) {
            const v = parseFloat(b.dataset.dtbRes);
            b.classList.toggle('is-active-mode', Math.abs(v - curRes) < 0.02);
          }
          const curShd = liveMath.gfx_shadowQuality || 'medium';
          const shdLabels = { low: '512', medium: '1024', high: '2048' };
          if (shdValEl) shdValEl.textContent = shdLabels[curShd] || '1024';
          for (const b of shdBtns) {
            b.classList.toggle('is-active-mode', b.dataset.dtbShd === curShd);
          }
        };
        syncPerfButtons();

        for (const b of resBtns) {
          b.addEventListener('click', () => {
            liveMath.gfx_resolutionScale = parseFloat(b.dataset.dtbRes);
            applyLiveMathToGame(liveMath, ['gfx_resolutionScale']);
            syncPerfButtons();
            api.refreshDirtyIndicators();
          });
        }
        for (const b of shdBtns) {
          b.addEventListener('click', () => {
            liveMath.gfx_shadowQuality = b.dataset.dtbShd;
            applyLiveMathToGame(liveMath, ['gfx_shadowQuality']);
            syncPerfButtons();
            api.refreshDirtyIndicators();
          });
        }

        api.wireDetailFooter(container, this);

        return () => {
          if (bloomCb) bloomCb.checked = Boolean(liveMath.shader_bloomEnabled);
          if (caCb) caCb.checked = Boolean(liveMath.shader_chromaticEnabled);
          if (ditherCb) ditherCb.checked = Boolean(liveMath.shader_ditherEnabled);
          syncBloomStr?.(liveMath.shader_bloomStrength);
          syncCaStr?.(liveMath.shader_chromaticStrength);
          syncDitherStr?.(liveMath.shader_ditherStrength);
          syncPerfButtons();
        };
      }
    },

    // ── SES ───────────────────────────────────────────────────────────────────
    {
      id: 'music',
      category: 'audio',
      title: 'Müzik & Fazlar',
      subtitle: 'Adaptif Sugar Plum Souls OST, canlı faz geçişi ve stinger’lar',
      icon: ICONS.music,
      keys: ['music_volume', 'music_enabled'],
      init(container, api) {
        const PHASE_LABELS = {
          wave: 'DALGA · SUGAR PLUM',
          boss1: 'BOSS FAZ 1 · KATEDRAL',
          boss2: 'BOSS FAZ 2 · ≤50% HP'
        };

        container.innerHTML = `
          <div class="dev-toolbox-body">
            <div class="dev-toolbox-section">
              ${buildSectionHeader(
                'Sugar Plum Souls OST',
                ICONS.music,
                `<span class="dev-toolbox-value-tag" id="dtb-music-mode-tag">OTO</span>`
              )}

              <div class="dev-toolbox-status-bar">
                <span class="dev-toolbox-status-left" id="dtb-music-phase-text">DALGA · SUGAR PLUM</span>
                <span class="dev-toolbox-status-pill" id="dtb-music-state-pill">HAZIR</span>
              </div>

              ${buildSliderRow({
                id: 'dtb-music-vol',
                label: 'Müzik Ses Seviyesi',
                icon: ICONS.volume,
                min: 0,
                max: 1,
                step: 0.05,
                value: liveMath.music_volume,
                format: (v) => `${Math.round(v * 100)}%`
              })}

              ${buildCheckboxRow({
                id: 'dtb-music-enabled',
                label: 'Boss Müziği Aktif',
                icon: ICONS.music,
                checked: liveMath.music_enabled
              })}
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Canlı Faz Geçişi', ICONS.radio)}
              <div class="dev-toolbox-action-stack">
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-music-phase="auto">
                    ${ICONS.compass}
                    <span>Otomatik (Adaptif)</span>
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-music-phase="wave">
                    ${ICONS.music}
                    <span>Dalga Müziği</span>
                  </button>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-music-phase="boss1">
                    ${ICONS.swords}
                    <span>Boss Faz 1</span>
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" data-music-phase="boss2">
                    ${ICONS.flame}
                    <span>Boss Faz 2</span>
                  </button>
                </div>
              </div>
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Orkestra Stinger’lar', ICONS.zap)}
              <div class="dev-toolbox-action-stack">
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-stg-enter">
                    ${ICONS.play}
                    <span>Boss Giriş</span>
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-stg-p2">
                    ${ICONS.play}
                    <span>Faz 2 Geçiş</span>
                  </button>
                </div>
                <div class="dev-toolbox-action-row">
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-stg-victory">
                    ${ICONS.play}
                    <span>Boss Zaferi</span>
                  </button>
                  <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-sfx-santa-hohoho">
                    ${ICONS.play}
                    <span>Santa Ho Ho Ho</span>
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
        const enabledBox = container.querySelector('#dtb-music-enabled');
        const phaseBtns = Array.from(container.querySelectorAll('[data-music-phase]'));

        const refreshMusicUI = () => {
          const snap = app.music?.getSnapshot();
          if (!snap) return;
          if (modeTag) {
            modeTag.textContent = snap.overrideMode === 'auto' ? 'OTO' : 'MANUEL';
          }
          if (phaseText) {
            phaseText.textContent = PHASE_LABELS[snap.activePhase] ?? snap.activePhase;
          }
          if (statePill) {
            statePill.textContent = snap.loopsStarted
              ? 'CANLI SENKRON'
              : snap.isLoading
                ? 'ÇÖZÜMLENİYOR'
                : 'HAZIR';
          }
          for (const btn of phaseBtns) {
            const isSelected = btn.dataset.musicPhase === snap.overrideMode;
            btn.classList.toggle('btn-accent', isSelected);
            btn.classList.toggle('btn-secondary', !isSelected);
          }
        };

        const syncVol = wireSlider(container, {
          id: 'dtb-music-vol',
          key: 'music_volume',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['music_volume']),
          onDirtyChange: api.refreshDirtyIndicators
        });

        enabledBox.addEventListener('change', () => {
          liveMath.music_enabled = enabledBox.checked;
          applyLiveMathToGame(liveMath, ['music_enabled']);
          api.refreshDirtyIndicators();
        });

        for (const btn of phaseBtns) {
          btn.addEventListener('click', () => {
            const mode = btn.dataset.musicPhase;
            app.music?.setPhaseOverride(mode);
            refreshMusicUI();
            api.showToast(`Müzik fazı: ${btn.textContent.trim()}`);
          });
        }

        container.querySelector('#dtb-stg-enter').addEventListener('click', () => {
          app.music?.unlockAndStart();
          app.music?.playStinger('bossEnter', { duckSec: 1.15, duckLevel: 0.68 });
          api.showToast('Stinger: Boss Giriş');
        });
        container.querySelector('#dtb-stg-p2').addEventListener('click', () => {
          app.music?.unlockAndStart();
          app.music?.playStinger('phase2', { duckSec: 0.8, duckLevel: 0.72 });
          api.showToast('Stinger: Faz 2 Geçiş');
        });
        container.querySelector('#dtb-stg-victory').addEventListener('click', () => {
          app.music?.unlockAndStart();
          app.music?.playStinger('victory', { duckSec: 3.0, duckLevel: 0.35 });
          api.showToast('Stinger: Boss Zaferi');
        });
        container.querySelector('#dtb-sfx-santa-hohoho').addEventListener('click', () => {
          app.audio?.unlock();
          app.audio?.playSantaHoHoHo();
          api.showToast('Ses: Santa Ho Ho Ho!');
        });

        api.wireDetailFooter(container, this);
        refreshMusicUI();

        return () => {
          syncVol?.(liveMath.music_volume);
          if (enabledBox) enabledBox.checked = Boolean(liveMath.music_enabled);
          refreshMusicUI();
        };
      }
    },
    {
      id: 'sfx',
      category: 'audio',
      title: 'SFX & Ses Paneli',
      subtitle: 'Organik Foley seviyesi, yankı ayarı ve ses efektleri testi',
      icon: ICONS.volume,
      keys: ['sfx_volume', 'sfx_roomReverb', 'sfx_enabled'],
      init(container, api) {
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
            icon: ICONS.swords,
            items: [
              {
                id: 'slash',
                label: 'Kılıç Kombo 1-3',
                run: (a) => {
                  comboPreview = (comboPreview % 3) + 1;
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
                label: 'Sekiro Deflect',
                accent: true,
                run: (a) => {
                  a.playSekiroParry();
                  return 'Sekiro Çelik Deflect';
                }
              },
              {
                id: 'hit_sword',
                label: 'Kılıç Darbe',
                run: (a) => {
                  a.playHit(1.0, { kind: 'sword', comboStep: 2 });
                  return 'Kılıç Darbesi';
                }
              },
              {
                id: 'hit_finisher',
                label: 'Ağır Finisher',
                run: (a) => {
                  a.playHit(1.3, { kind: 'sword', comboStep: 3, isFinisher: true });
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
            icon: ICONS.skull,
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
            icon: ICONS.footprints,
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
            icon: ICONS.zap,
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
            label: 'Dünya',
            icon: ICONS.globe,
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
                label: 'Süt Grace Çanı',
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
              ${buildSectionHeader(
                'Sekiro Foley SFX',
                ICONS.volume,
                `<span class="dev-toolbox-status-pill" id="dtb-sfx-state-pill">YÜKLENİYOR</span>`
              )}

              ${buildSliderRow({
                id: 'dtb-sfx-vol',
                label: 'SFX Ses Seviyesi',
                icon: ICONS.volume,
                min: 0,
                max: 1.3,
                step: 0.05,
                value: liveMath.sfx_volume,
                format: (v) => `${Math.round(v * 100)}%`
              })}

              ${buildSliderRow({
                id: 'dtb-sfx-reverb',
                label: 'Taş Avlu Yankısı (Reverb)',
                icon: ICONS.waves,
                min: 0,
                max: 0.85,
                step: 0.02,
                value: liveMath.sfx_roomReverb,
                format: (v) => `${Math.round(v * 100)}%`
              })}

              ${buildCheckboxRow({
                id: 'dtb-sfx-enabled',
                label: 'Organik Foley SFX Aktif',
                icon: ICONS.volume,
                checked: liveMath.sfx_enabled
              })}
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader(
                'SFX Dinleme Paneli',
                ICONS.waves,
                `<span class="dev-toolbox-value-tag">TIKLA &amp; ÇAL</span>`
              )}
              <div class="dev-toolbox-sfx-tabs" id="dtb-sfx-tabs">
                ${SFX_CATEGORIES.map(
                  (cat) => `
                    <button
                      type="button"
                      class="dev-toolbox-sfx-tab ${cat.id === activeSfxTab ? 'is-active' : ''}"
                      data-sfx-tab="${cat.id}"
                    >
                      ${cat.icon}
                      <span>${cat.label}</span>
                    </button>
                  `
                ).join('')}
              </div>
              <div class="dev-toolbox-sfx-grid" id="dtb-sfx-grid"></div>
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const sfxStatePill = container.querySelector('#dtb-sfx-state-pill');
        const sfxEnabledBox = container.querySelector('#dtb-sfx-enabled');
        const sfxTabBtns = Array.from(container.querySelectorAll('[data-sfx-tab]'));
        const sfxGrid = container.querySelector('#dtb-sfx-grid');

        const refreshSfxPill = () => {
          const s = app.audio?.getSnapshot?.();
          if (!s || !sfxStatePill) return;
          if (s.allLoaded) {
            sfxStatePill.textContent = `${s.loadedCount}/${s.totalCount} HAZIR`;
          } else if (s.loadedCount > 0) {
            sfxStatePill.textContent = `${s.loadedCount}/${s.totalCount} YÜKLEME`;
          } else {
            sfxStatePill.textContent = `0/${s.totalCount} BEKLEME`;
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
                >
                  ${ICONS.play}
                  <span>${item.label}</span>
                </button>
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

        const syncSfxVol = wireSlider(container, {
          id: 'dtb-sfx-vol',
          key: 'sfx_volume',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['sfx_volume']),
          onDirtyChange: api.refreshDirtyIndicators
        });

        const syncSfxReverb = wireSlider(container, {
          id: 'dtb-sfx-reverb',
          key: 'sfx_roomReverb',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['sfx_roomReverb']),
          onDirtyChange: api.refreshDirtyIndicators
        });

        sfxEnabledBox.addEventListener('change', () => {
          liveMath.sfx_enabled = sfxEnabledBox.checked;
          applyLiveMathToGame(liveMath, ['sfx_enabled']);
          api.refreshDirtyIndicators();
        });

        api.wireDetailFooter(container, this);
        renderSfxGrid();
        refreshSfxPill();

        return () => {
          syncSfxVol?.(liveMath.sfx_volume);
          syncSfxReverb?.(liveMath.sfx_roomReverb);
          if (sfxEnabledBox) sfxEnabledBox.checked = Boolean(liveMath.sfx_enabled);
          refreshSfxPill();
        };
      }
    },

    // ── ARAYÜZ ────────────────────────────────────────────────────────────────
    {
      id: 'logo',
      category: 'interface',
      title: 'Oyun Logosu',
      subtitle: 'Ana menü amblemi, çerçeve stili, boyut ve parlama ayarı',
      icon: ICONS.badge,
      keys: ['logo_variant', 'logo_frame', 'logo_size', 'logo_glow'],
      init(container, api) {
        container.innerHTML = `
          <div class="dev-toolbox-body">
            <div class="dev-toolbox-section">
              ${buildSectionHeader(
                'Aktif Amblem Önizleme',
                ICONS.image,
                `<span class="dev-toolbox-status-pill" id="dtb-logo-code-pill">#4</span>`
              )}
              <div class="dev-toolbox-logo-stage">
                <div class="dev-toolbox-logo-stage-frame" id="dtb-logo-stage-frame">
                  <img class="dev-toolbox-logo-stage-img" id="dtb-logo-stage-img" src="/logos/dark-bell-cutout.png" alt="Logo önizleme" draggable="false" />
                </div>
                <div class="dev-toolbox-logo-stage-caption" id="dtb-logo-stage-caption">#4 · KARANLIK ÇATLAK ÇAN</div>
              </div>
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Logo Konsepti Seç', ICONS.badge)}
              <div class="dev-toolbox-logo-grid">
                ${GAME_LOGO_CONCEPTS.map(
                  (c) => `
                    <button type="button" class="dev-toolbox-logo-card" data-logo-variant="${c.id}">
                      <img class="dev-toolbox-logo-thumb" src="${c.squareSrc}" alt="${c.label}" draggable="false" />
                      <span class="dev-toolbox-logo-card-title">${c.label}</span>
                      <span class="dev-toolbox-logo-card-sub">Konsept ${c.code}</span>
                    </button>
                  `
                ).join('')}
              </div>
              <button type="button" class="dev-toolbox-btn btn-secondary" data-logo-variant="classic" id="dtb-logo-classic-btn">
                ${ICONS.sparkles}
                <span>Klasik SVG Arma</span>
              </button>
            </div>

            <div class="dev-toolbox-section">
              ${buildSectionHeader('Menü Sunumu', ICONS.sliders)}
              <div class="dev-toolbox-action-row">
                <button type="button" class="dev-toolbox-btn btn-secondary" data-logo-frame="floating">
                  ${ICONS.layers}
                  <span>Yüzen Kesim</span>
                </button>
                <button type="button" class="dev-toolbox-btn btn-secondary" data-logo-frame="medallion">
                  ${ICONS.badge}
                  <span>Altın Madalyon</span>
                </button>
              </div>
              ${buildSliderRow({
                id: 'dtb-logo-size',
                label: 'Menü Logo Boyutu',
                icon: ICONS.maximize,
                min: 80,
                max: 220,
                step: 4,
                value: liveMath.logo_size,
                format: (v) => `${Math.round(v)}px`
              })}
              ${buildSliderRow({
                id: 'dtb-logo-glow',
                label: 'Aura Parlaması',
                icon: ICONS.sparkles,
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
          const variantId = liveMath.logo_variant || 'dark_bell';
          const frameMode = liveMath.logo_frame === 'medallion' ? 'medallion' : 'floating';
          const concept = getSelectedLogoConcept(variantId);

          if (concept) {
            if (codePill) codePill.textContent = `KONSEPT ${concept.code}`;
            if (stageCaption) stageCaption.textContent = concept.caption;
            if (stageFrame) {
              stageFrame.style.display = 'flex';
              stageFrame.classList.toggle('is-medallion', frameMode === 'medallion');
            }
            if (stageImg) {
              stageImg.src = frameMode === 'medallion' ? concept.squareSrc : concept.cutoutSrc;
            }
          } else {
            if (codePill) codePill.textContent = 'KLASİK';
            if (stageCaption) stageCaption.textContent = 'ORİJİNAL MİNİMAL SVG ARMA';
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
            api.refreshDirtyIndicators();
            const concept = getSelectedLogoConcept(nextVariant);
            api.showToast(concept ? `Logo: ${concept.code} ${concept.label}` : 'Logo: Klasik SVG Arma');
          });
        }

        for (const btn of frameBtns) {
          btn.addEventListener('click', () => {
            liveMath.logo_frame = btn.dataset.logoFrame;
            applyLiveMathToGame(liveMath, ['logo_frame']);
            refreshLogoUI();
            api.refreshDirtyIndicators();
            api.showToast(
              liveMath.logo_frame === 'medallion' ? 'Çerçeve: Altın Madalyon' : 'Çerçeve: Yüzen Kesim'
            );
          });
        }

        const syncSize = wireSlider(container, {
          id: 'dtb-logo-size',
          key: 'logo_size',
          format: (v) => `${Math.round(v)}px`,
          onChange: () => applyLiveMathToGame(liveMath, ['logo_size']),
          onDirtyChange: api.refreshDirtyIndicators
        });
        const syncGlow = wireSlider(container, {
          id: 'dtb-logo-glow',
          key: 'logo_glow',
          format: (v) => `${Math.round(v * 100)}%`,
          onChange: () => applyLiveMathToGame(liveMath, ['logo_glow']),
          onDirtyChange: api.refreshDirtyIndicators
        });

        api.wireDetailFooter(container, this);
        refreshLogoUI();

        return () => {
          syncSize?.(liveMath.logo_size);
          syncGlow?.(liveMath.logo_glow);
          refreshLogoUI();
        };
      }
    }
  ];

  // Build Split-Pane Minimalist Light DOM
  const modal = document.createElement('div');
  modal.id = 'dev-toolbox-modal';
  modal.className = 'dev-toolbox-modal';
  modal.lang = 'tr';
  modal.style.top = '64px';
  modal.style.right = '24px';
  modal.innerHTML = `
    <div class="dev-toolbox-header" id="dev-toolbox-drag-handle">
      <div class="dev-toolbox-title-group">
        <span class="dev-toolbox-brand-icon">${ICONS.sliders}</span>
        <span class="dev-toolbox-title">Geliştirici Araç Kutusu</span>
        <span class="dev-toolbox-key-badge" title="Aç / Kapat kısayolu">T</span>
        <span class="dev-toolbox-ab-badge" id="dtb-ab-badge" style="display:none;">A · KAYITLI</span>
      </div>
      <div class="dev-toolbox-header-actions">
        <button type="button" class="dev-toolbox-icon-btn dev-toolbox-ab-btn" id="dtb-ab-compare-btn" title="Kayıtlı değerlerle karşılaştırmak için basılı tut (veya Alt)">A/B</button>
        <button type="button" class="dev-toolbox-icon-btn" id="dtb-copy-json-btn" title="Mevcut ayarları JSON olarak kopyala">
          ${ICONS.copy}
          <span>JSON</span>
        </button>
        <button type="button" class="dev-toolbox-close-btn" id="dtb-close-btn" title="Kapat (T / Esc)">
          ${ICONS.close}
        </button>
      </div>
    </div>

    <div class="dev-toolbox-shell">
      <aside class="dev-toolbox-sidebar" id="dtb-sidebar" aria-label="Araç Kutusu Kategorileri"></aside>
      <section class="dev-toolbox-pane" id="dtb-pane">
        <div class="dev-toolbox-pane-header">
          <div class="dev-toolbox-pane-heading">
            <span class="dev-toolbox-pane-icon" id="dtb-pane-icon"></span>
            <div class="dev-toolbox-pane-title-wrap">
              <div class="dev-toolbox-pane-title" id="dtb-pane-title"></div>
              <div class="dev-toolbox-pane-subtitle" id="dtb-pane-subtitle"></div>
            </div>
          </div>
        </div>
        <div id="dtb-pane-content" style="display:flex; flex-direction:column; flex:1; min-height:0; overflow:hidden;"></div>
      </section>
    </div>

    <div class="dev-toolbox-toast" id="dtb-toast" style="opacity:0;"></div>
  `;

  document.body.appendChild(modal);

  const dragHandle = modal.querySelector('#dev-toolbox-drag-handle');
  const abBtn = modal.querySelector('#dtb-ab-compare-btn');
  const abBadge = modal.querySelector('#dtb-ab-badge');
  const copyJsonBtn = modal.querySelector('#dtb-copy-json-btn');
  const closeBtn = modal.querySelector('#dtb-close-btn');
  const sidebarEl = modal.querySelector('#dtb-sidebar');
  const paneIconEl = modal.querySelector('#dtb-pane-icon');
  const paneTitleEl = modal.querySelector('#dtb-pane-title');
  const paneSubtitleEl = modal.querySelector('#dtb-pane-subtitle');
  const paneContentEl = modal.querySelector('#dtb-pane-content');
  const toastEl = modal.querySelector('#dtb-toast');

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.style.opacity = '0';
    }, 1800);
  }

  function isModuleDirty(mod) {
    return mod.keys.some((k) => liveMath[k] !== savedDefaults[k]);
  }

  function refreshDirtyIndicators() {
    sidebarEl.querySelectorAll('.dev-toolbox-nav-item').forEach((btn) => {
      const mod = TOOLBOX_MODULES.find((m) => m.id === btn.dataset.moduleId);
      if (!mod) return;
      btn.classList.toggle('is-dirty', isModuleDirty(mod));
    });
  }

  function renderSidebar() {
    sidebarEl.innerHTML = CATEGORIES.map((cat) => {
      const mods = TOOLBOX_MODULES.filter((m) => m.category === cat.id);
      if (!mods.length) return '';
      return `
        <div class="dev-toolbox-nav-group">
          <div class="dev-toolbox-nav-group-label">${cat.label}</div>
          ${mods
            .map(
              (mod) => `
                <button
                  type="button"
                  class="dev-toolbox-nav-item ${mod.id === activeModuleId ? 'is-active' : ''} ${isModuleDirty(mod) ? 'is-dirty' : ''}"
                  data-module-id="${mod.id}"
                >
                  <span class="dev-toolbox-nav-item-main">
                    <span class="dev-toolbox-nav-icon">${mod.icon}</span>
                    <span class="dev-toolbox-nav-label">${mod.title}</span>
                  </span>
                  <span class="dev-toolbox-dirty-dot" title="Kaydedilmemiş değişiklik"></span>
                </button>
              `
            )
            .join('')}
        </div>
      `;
    }).join('');

    sidebarEl.querySelectorAll('.dev-toolbox-nav-item').forEach((btn) => {
      btn.addEventListener('click', () => openModule(btn.dataset.moduleId));
    });
  }

  function startAbCompare() {
    if (!isOpen || isAbComparing) return;
    const activeMod = TOOLBOX_MODULES.find((m) => m.id === activeModuleId);
    compareKeys = activeMod ? [...activeMod.keys] : Object.keys(TUNING_DEFAULTS);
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
    const footerMeta = container.querySelector('#dtb-footer-meta');

    if (footerMeta && !import.meta.env?.DEV) {
      footerMeta.innerHTML = `${ICONS.fileJson}<span>${hasLocalOverrides ? 'Yerel kayıt aktif' : 'tuning.json (salt okunur)'}</span>`;
    }

    resetBtn?.addEventListener('click', () => {
      stopAbCompare();
      for (const k of mod.keys) {
        if (k in savedDefaults) liveMath[k] = savedDefaults[k];
      }
      applyLiveMathToGame(liveMath, mod.keys);
      activeDetailRefresh?.();
      refreshDirtyIndicators();
      showToast(`${mod.title} sıfırlandı`);
    });

    saveBtn?.addEventListener('click', async () => {
      stopAbCompare();
      for (const k of mod.keys) {
        savedDefaults[k] = liveMath[k];
      }

      let savedToJson = false;
      try {
        const res = await fetch('/__toolbox/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ defaults: savedDefaults })
        });
        savedToJson = res.ok;
      } catch {
        savedToJson = false;
      }

      if (savedToJson) {
        // Clear any stale local override since tuning.json now holds the canonical values
        try {
          localStorage.removeItem(OVERRIDE_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
        hasLocalOverrides = false;
        refreshDirtyIndicators();
        showToast('tuning.json dosyasına kaydedildi');
      } else {
        // Fallback for production/Electron build where dev server is not running
        const overrides = {};
        for (const [k, v] of Object.entries(savedDefaults)) {
          if (v !== TUNING_DEFAULTS[k]) overrides[k] = v;
        }
        try {
          if (Object.keys(overrides).length > 0) {
            localStorage.setItem(
              OVERRIDE_STORAGE_KEY,
              JSON.stringify({ sourceHash: SOURCE_HASH, overrides })
            );
            hasLocalOverrides = true;
          } else {
            localStorage.removeItem(OVERRIDE_STORAGE_KEY);
            hasLocalOverrides = false;
          }
        } catch {
          // Ignore storage errors
        }
        refreshDirtyIndicators();
        showToast('Yerel depolamaya kaydedildi');
      }
    });
  }

  const moduleApi = { showToast, wireDetailFooter, refreshDirtyIndicators };

  function openModule(moduleId) {
    const resolvedId =
      moduleId === 'wave_director'
        ? 'arena'
        : moduleId === 'camera_lockon'
          ? 'camera'
          : moduleId === 'game_logo'
            ? 'logo'
            : moduleId;
    const mod = TOOLBOX_MODULES.find((m) => m.id === resolvedId) || TOOLBOX_MODULES[0];
    if (!mod) return;

    stopAbCompare();
    if (activeModuleId === 'camera' && mod.id !== 'camera') {
      app.shoulderCamera?.setPreviewStance?.('auto');
    }

    activeModuleId = mod.id;
    paneIconEl.innerHTML = mod.icon;
    paneTitleEl.textContent = mod.title;
    paneSubtitleEl.textContent = mod.subtitle;

    sidebarEl.querySelectorAll('.dev-toolbox-nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.moduleId === mod.id);
    });

    paneContentEl.innerHTML = '';
    activeDetailRefresh = mod.init(paneContentEl, moduleApi) || null;
    refreshDirtyIndicators();
  }

  function openToolbox() {
    if (isOpen) return;
    isOpen = true;
    modal.style.display = 'flex';
    if (!sidebarEl.childElementCount) {
      renderSidebar();
    }
    if (!paneContentEl.childElementCount) {
      openModule(activeModuleId);
    } else {
      activeDetailRefresh?.();
      refreshDirtyIndicators();
    }
    app.input?.setToolboxOpen(true);
    app.music?.setToolboxOpen(true);
  }

  function closeToolbox({ fromEscape = false } = {}) {
    if (!isOpen) return;
    stopAbCompare();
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

  closeBtn.addEventListener('click', () => closeToolbox());

  copyJsonBtn.addEventListener('click', async () => {
    const jsonText = JSON.stringify(liveMath, null, 2);
    try {
      await navigator.clipboard.writeText(jsonText);
      showToast('Ayarlar JSON olarak kopyalandı');
    } catch {
      showToast('Pano erişimi başarısız');
    }
  });

  abBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    startAbCompare();
  });
  window.addEventListener('pointerup', stopAbCompare);
  window.addEventListener('pointercancel', stopAbCompare);
  window.addEventListener('blur', stopAbCompare);

  // Draggable header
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

  // Only ignore keyboard shortcuts when typing in text inputs (not range sliders or checkboxes)
  const isTextEditable = (target) => {
    if (!target) return false;
    const tag = target.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return true;
    if (tag === 'INPUT') {
      const type = String(target.type || '').toLowerCase();
      return !['range', 'checkbox', 'radio', 'button', 'submit', 'reset'].includes(type);
    }
    return false;
  };

  window.addEventListener(
    'keydown',
    (e) => {
      if (isTextEditable(e.target)) return;

      const isToggleKey =
        e.code === 'KeyT' && !e.ctrlKey && !e.metaKey && !e.altKey;

      if (isToggleKey) {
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
        if (!e.repeat) closeToolbox({ fromEscape: true });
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
      if (isOpen && activeModuleId === 'arena') {
        activeDetailRefresh?.();
      }
    },
    syncCharacter: () => {
      if (isOpen && activeModuleId === 'arena') {
        activeDetailRefresh?.();
      }
    },
    setGodMode: (enabled) => {
      liveMath.wave_godMode = Boolean(enabled);
      if (isOpen && activeModuleId === 'arena') {
        activeDetailRefresh?.();
      }
      refreshDirtyIndicators();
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
      if (changedKeys.length > 0) {
        if (isOpen && activeModuleId) {
          const activeMod = TOOLBOX_MODULES.find((m) => m.id === activeModuleId);
          if (activeMod && changedKeys.some((k) => activeMod.keys.includes(k))) {
            activeDetailRefresh?.();
          }
        }
        refreshDirtyIndicators();
      }
    }
  };
}
