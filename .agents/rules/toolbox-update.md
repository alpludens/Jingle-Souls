---
trigger: glob
globs: "**/src/**, **/index.html, **/public/audio/**, **/public/logos/**, **/public/models/**"
description: Keep the Jingle Souls Developer Toolbox (src/ui/developerToolbox.js) and src/config/tuning.json synchronized whenever game source files or assets are modified.
---

# Jingle Souls — Developer Toolbox Synchronization Rule

Whenever you modify game systems, gameplay mechanics, entities, audio/SFX, camera, lighting/atmosphere, waves/modes, weapons, or UI/branding in this repository, you MUST audit and update the Developer Toolbox so that every control, preview, spawner, soundboard button, and saved default stays 100% aligned with the actual game code.

## 1. Mandatory Sync Checklist on Game Changes

Before finishing any task that touches `src/**`, `index.html`, or game assets (`public/audio/**`, `public/logos/**`, `public/models/**`), check and update the following:

- **Changed Defaults, Ranges, or Mechanics**:
  - Update [src/config/tuning.json](../../src/config/tuning.json) as the single source of truth whenever a tunable parameter's default value changes.
  - Ensure game subsystems read their initial values from `src/config/tuning.json` rather than drifting with separate hardcoded numbers.
  - Update slider `min`, `max`, `step`, and value formatting in [src/ui/developerToolbox.js](../../src/ui/developerToolbox.js) if the effective range or unit changed.
- **Removed or Renamed Features**:
  - Remove or rename any obsolete keys in `src/config/tuning.json`, dead branches in `applyLiveMathToGame()`, and broken/stale buttons, toggles, or labels in `src/ui/developerToolbox.js`. Never leave non-functional toolbox controls behind.
- **Added Features, Entities, Audio, or Parameters**:
  - **Enemies / Bosses / Modes**: Add or update spawn buttons, HP labels, status indicators, and mode toggles under **Oynanış** (*Arena & Dalgalar* / *Düşman Spawner*).
  - **Camera / Atmosphere / Lighting**: Add or update sliders and stance previews under **Görsel & Kamera** (*Kamera & Kilit* / *Atmosfer & Işık*).
  - **Music / Stingers / SFX**: Add or update phase buttons, stinger triggers, or audition soundboard entries under **Ses** (*Müzik & Fazlar* / *SFX & Ses Paneli*).
  - **Logos / Menu Branding**: Update logo concepts, preview captions, and presentation controls under **Arayüz** (*Oyun Logosu*).
  - **New Gameplay Domains** (e.g., player movement or weapon tuning): Add a dedicated module in the appropriate sidebar category rather than dumping unrelated controls into existing panels.
- **Two-Way State Sync**:
  - If an option can also be modified from the HUD Settings menu or keyboard shortcuts (e.g., fog, snow, audio, music, God Mode, arena mode), keep `syncExternalSettings()`, `syncMode()`, and `setGodMode()` in `src/main.js` and `src/ui/developerToolbox.js` synchronized.
- **Persistence Integrity**:
  - Keep `vite.config.js` (`/__toolbox/save`) compatible with `src/config/tuning.json`. Do not store tuning defaults back inside `.js` source files.

## 2. Toolbox UI & UX Standards

When adding or updating toolbox options, preserve the established design system in [src/ui/developerToolbox.js](../../src/ui/developerToolbox.js) and [src/ui/toolbox.css](../../src/ui/toolbox.css):

- **Theme & Geometry**: Minimalist flat light theme with sharp `0px` corners (no rounded window or control corners, except explicit circular previews like the medallion logo frame).
- **Language & Icons**: Use clear, consistent Turkish labels across all categories, sections, buttons, and toasts, and attach a matching minimal inline SVG icon to every new section, slider, checkbox, and button.
- **Shortcut**: Keep `T` as the open/close toggle shortcut (and keep `index.html` shortcut hints aligned if keybindings change).

## 3. Scope Discipline (Avoid Unnecessary Bloat)

- Pure internal refactors, performance fixes, or bug fixes that do not alter tunable parameters, entities, audio assets, or observable behaviors do **not** require inventing artificial toolbox controls — only verify that existing toolbox hooks still work after the change.
- Run `npm run build` after updating both game code and toolbox files to verify there are no broken imports or JSON mismatches.
