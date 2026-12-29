// Pointer Lock + Keyboard & Mouse input controller with clean pause/resume lifecycle

const ESCAPE_UNLOCK_COOLDOWN_MS = 1320;
const MAX_LOCK_RETRY_ATTEMPTS = 3;

function detectWindowsPlatform() {
  if (typeof navigator === 'undefined') return false;
  const platform =
    navigator.userAgentData?.platform ||
    navigator.platform ||
    navigator.userAgent ||
    '';
  return /win/i.test(platform);
}

export class InputManager {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.state = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      sprint: false,
      aim: false,
      primaryHeld: false,
      secondaryHeld: false
    };

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.sensitivity = 1.0;
    this.isPointerLocked = false;
    this.isUnadjustedMovementActive = false;
    this.isActive = false; // true while playing (not paused in ESC menu)
    this.isToolboxOpen = false;
    this._isWindows = detectWindowsPlatform();
    // On Windows, request raw WM_INPUT pointer lock to bypass SetCursorPos warp snaps,
    // OS mouse acceleration ("Enhance pointer precision"), and fractional DPI scaling jitter.
    // Keep macOS on standard pointer lock to preserve native Mac mouse/trackpad feel.
    this._useUnadjustedMovement = this._isWindows;
    this._wasActiveBeforeToolbox = false;
    this._suppressNextUnlockPause = false;
    this._escapeHeld = false;
    this._ignoreEscapeUntilRelease = false;
    this._ignoreEscapeUntilMs = 0;
    this._pendingPointerLockOnEscapeRelease = false;
    this._lastUserUnlockMs = 0;
    this._retryTimerId = null;
    this._retryAttempts = 0;
    this._lockRequestSeq = 0;
    this._lockPromisePending = false;
    this._hasFallbackCursorPos = false;
    this.isDraggingFallback = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;

    // Post-lock / viewport transition settle & adaptive Windows Chromium snap-spike filter state
    this._lockSettleUntilMs = 0;
    this._dropNextLockedMove = false;
    this._settleEventsRemaining = 0;
    this._recentMoveMag = 0;
    this._lastValidDx = 0;
    this._lastValidDy = 0;
    this._lastValidMoveTs = 0;

    this._bindEvents();
    this._syncCursorVisibility();
  }

  setSensitivity(value) {
    if (Number.isFinite(value)) {
      this.sensitivity = Math.min(2.5, Math.max(0.3, value));
    }
  }

  _resetLookFilter() {
    this._recentMoveMag = 0;
    this._lastValidDx = 0;
    this._lastValidDy = 0;
    this._lastValidMoveTs = 0;
  }

  _armPointerLockSettle({ dropFirst = true, settleMs = 140, settleEvents = 2 } = {}) {
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this._resetLookFilter();
    this._dropNextLockedMove = dropFirst;
    this._settleEventsRemaining = settleEvents;
    this._lockSettleUntilMs = performance.now() + settleMs;
  }

  _isUnadjustedUnsupportedError(err) {
    const name = String(err?.name || '');
    const msg = String(err?.message || '');
    return (
      name === 'NotSupportedError' ||
      name === 'TypeError' ||
      /unadjusted|not supported|option/i.test(msg)
    );
  }

  _bindEvents() {
    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onWindowBlur);
    window.addEventListener('focus', this._onViewportTransition);
    window.addEventListener('resize', this._onViewportTransition);

    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    document.addEventListener('pointerlockerror', this._onPointerLockError);
    document.addEventListener('fullscreenchange', this._onViewportTransition);

    this.canvas.addEventListener('mousedown', this._onMouseDown);
    this.canvas.addEventListener('auxclick', this._onAuxClick);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('mousemove', this._onMouseMove, { passive: true });
    window.addEventListener('wheel', this._onWheel, { passive: true });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('contextmenu', this._onContextMenu);
  }

  _getDesktopBridge() {
    if (typeof window === 'undefined') return null;
    const bridge = window.jingleDesktop;
    return bridge && typeof bridge.requestPointerLock === 'function' ? bridge : null;
  }

  _syncCursorVisibility() {
    if (typeof document === 'undefined' || !document.body) return;
    const gameplayActive = Boolean(this.isActive && !this.isToolboxOpen);
    document.body.classList.toggle('is-gameplay-active', gameplayActive);
  }

  _cancelLockRetry() {
    if (this._retryTimerId !== null) {
      clearTimeout(this._retryTimerId);
      this._retryTimerId = null;
    }
    this._retryAttempts = 0;
    this._lockPromisePending = false;
  }

  _scheduleLockRetry(delayMs) {
    if (this._retryTimerId !== null) {
      clearTimeout(this._retryTimerId);
    }
    const seq = this._lockRequestSeq;
    this._retryTimerId = setTimeout(() => {
      this._retryTimerId = null;
      if (seq !== this._lockRequestSeq) return;
      if (!this.isActive || this.isToolboxOpen || this.isPointerLocked) return;
      this._requestCanvasPointerLock({ preferDesktopBridge: true, resetRetries: false });
    }, Math.max(50, Math.ceil(delayMs)));
  }

  _markPointerLocked() {
    const wasLocked = this.isPointerLocked;
    this.isPointerLocked = true;
    this._hasFallbackCursorPos = false;
    this._cancelLockRetry();
    this._pendingPointerLockOnEscapeRelease = false;
    if (!wasLocked) {
      this._armPointerLockSettle({ dropFirst: true, settleMs: 140, settleEvents: 2 });
    }
    this._syncCursorVisibility();
  }

  _handlePointerLockFailure(err, { usedDesktopBridge = false, seq } = {}) {
    if (seq !== undefined && seq !== this._lockRequestSeq) return;
    if (!this.isActive || this.isToolboxOpen || this.isPointerLocked) return;
    if (document.pointerLockElement === this.canvas) {
      this._markPointerLocked();
      return;
    }

    const desktop = this._getDesktopBridge();
    const now = performance.now();
    const elapsedSinceUnlock = this._lastUserUnlockMs > 0 ? now - this._lastUserUnlockMs : Infinity;
    const errMsg = String(err?.message || '');
    const inEscapeCooldown =
      elapsedSinceUnlock < ESCAPE_UNLOCK_COOLDOWN_MS || /exited the lock/i.test(errMsg);

    // If direct call lacked user activation (e.g. Escape key or async exit) outside cooldown,
    // immediately escalate to Electron's userGesture-backed pointer lock bridge.
    if (!usedDesktopBridge && !inEscapeCooldown && desktop && this._retryAttempts === 0) {
      this._retryAttempts += 1;
      this._requestCanvasPointerLock({ preferDesktopBridge: true, resetRetries: false });
      return;
    }

    // Chromium enforces a ~1.25s cooldown after ESC exits pointer lock.
    // Schedule a single clean retry right after the cooldown clears (avoiding rate-limit spam).
    if (inEscapeCooldown && this._retryAttempts < MAX_LOCK_RETRY_ATTEMPTS) {
      const waitMs =
        this._retryAttempts === 0
          ? Math.max(120, ESCAPE_UNLOCK_COOLDOWN_MS - Math.min(elapsedSinceUnlock, ESCAPE_UNLOCK_COOLDOWN_MS) + 30)
          : 260;
      this._retryAttempts += 1;
      this._scheduleLockRetry(waitMs);
      return;
    }

    // Brief single fallback retry in Electron if window focus/transition was settling
    if (desktop && this._retryAttempts < 2) {
      this._retryAttempts += 1;
      this._scheduleLockRetry(180);
    }
  }

  _requestCanvasPointerLock({ preferDesktopBridge = false, resetRetries = false } = {}) {
    if (!this.isActive || this.isToolboxOpen) return;

    if (document.pointerLockElement === this.canvas) {
      this._markPointerLocked();
      return;
    }

    if (resetRetries) {
      this._cancelLockRetry();
    } else if (this._retryTimerId !== null) {
      clearTimeout(this._retryTimerId);
      this._retryTimerId = null;
    }

    const seq = ++this._lockRequestSeq;
    const desktop = this._getDesktopBridge();

    if (preferDesktopBridge && desktop) {
      this._lockPromisePending = true;
      Promise.resolve()
        .then(() => desktop.requestPointerLock())
        .then((res) => {
          if (seq !== this._lockRequestSeq) return;
          this._lockPromisePending = false;
          if (res?.ok || document.pointerLockElement === this.canvas) {
            if (typeof res?.unadjusted === 'boolean') {
              this.isUnadjustedMovementActive = res.unadjusted;
              if (this._useUnadjustedMovement && !res.unadjusted) {
                this._useUnadjustedMovement = false;
              }
            }
            if (document.pointerLockElement === this.canvas) {
              this._markPointerLocked();
            }
            return;
          }
          this._handlePointerLockFailure(res, { usedDesktopBridge: true, seq });
        })
        .catch((err) => {
          if (seq !== this._lockRequestSeq) return;
          this._lockPromisePending = false;
          this._handlePointerLockFailure(err, { usedDesktopBridge: true, seq });
        });
      return;
    }

    if (typeof this.canvas?.requestPointerLock !== 'function') {
      return;
    }

    const attemptNativeLock = (useUnadjusted) => {
      try {
        const result = useUnadjusted
          ? this.canvas.requestPointerLock({ unadjustedMovement: true })
          : this.canvas.requestPointerLock();
        if (result && typeof result.then === 'function') {
          this._lockPromisePending = true;
          result.then(
            () => {
              if (seq !== this._lockRequestSeq) return;
              this._lockPromisePending = false;
              this.isUnadjustedMovementActive = useUnadjusted;
              if (document.pointerLockElement === this.canvas) {
                this._markPointerLocked();
              }
            },
            (err) => {
              if (seq !== this._lockRequestSeq) return;
              this._lockPromisePending = false;
              if (useUnadjusted && this._isUnadjustedUnsupportedError(err)) {
                this._useUnadjustedMovement = false;
                this.isUnadjustedMovementActive = false;
                attemptNativeLock(false);
                return;
              }
              this._handlePointerLockFailure(err, { usedDesktopBridge: false, seq });
            }
          );
        } else {
          this.isUnadjustedMovementActive = useUnadjusted;
        }
      } catch (err) {
        this._lockPromisePending = false;
        if (useUnadjusted && this._isUnadjustedUnsupportedError(err)) {
          this._useUnadjustedMovement = false;
          this.isUnadjustedMovementActive = false;
          attemptNativeLock(false);
          return;
        }
        this._handlePointerLockFailure(err, { usedDesktopBridge: false, seq });
      }
    };

    attemptNativeLock(this._useUnadjustedMovement);
  }

  requestPlay({ deferPointerLock = false } = {}) {
    const wasActive = this.isActive;
    this.isActive = true;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this._resetLookFilter();
    this._hasFallbackCursorPos = false;
    this._syncCursorVisibility();

    if (!wasActive) {
      this.callbacks.onPlayStateChange?.(true);
    }

    if (this.isToolboxOpen) {
      this._wasActiveBeforeToolbox = true;
      this._syncCursorVisibility();
      return;
    }

    if (deferPointerLock) {
      this._pendingPointerLockOnEscapeRelease = true;
      return;
    }

    // Explicit non-Escape play/resume clears any stale Escape-held state
    this._escapeHeld = false;
    this._pendingPointerLockOnEscapeRelease = false;
    this._requestCanvasPointerLock({ preferDesktopBridge: false, resetRetries: true });
  }

  requestPause(suppressOverlayCallback = false) {
    this.isActive = false;
    this._pendingPointerLockOnEscapeRelease = false;
    this._cancelLockRetry();
    this._syncCursorVisibility();
    this.clearInputs();
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      if (suppressOverlayCallback) {
        this._suppressNextUnlockPause = true;
      }
      try {
        document.exitPointerLock();
      } catch {
        this._suppressNextUnlockPause = false;
      }
    }
    if (!suppressOverlayCallback) {
      this.callbacks.onPlayStateChange?.(false);
    }
  }

  setToolboxOpen(open, { fromEscape = false } = {}) {
    const next = Boolean(open);
    if (this.isToolboxOpen === next) return;
    this.isToolboxOpen = next;
    this._syncCursorVisibility();

    if (next) {
      this._wasActiveBeforeToolbox = this.isActive;
      this._pendingPointerLockOnEscapeRelease = false;
      this._cancelLockRetry();
      this.clearInputs();
      if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
        this._suppressNextUnlockPause = true;
        try {
          document.exitPointerLock();
        } catch {
          this._suppressNextUnlockPause = false;
        }
      }
    } else if (this._wasActiveBeforeToolbox) {
      this._wasActiveBeforeToolbox = false;
      if (fromEscape) {
        this._escapeHeld = true;
        this.requestPlay({ deferPointerLock: true });
      } else {
        this.requestPlay();
      }
    }
  }

  clearInputs() {
    this.state.forward = false;
    this.state.backward = false;
    this.state.left = false;
    this.state.right = false;
    this.state.sprint = false;
    this.state.aim = false;
    this.state.primaryHeld = false;
    this.state.secondaryHeld = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this._resetLookFilter();
    this.isDraggingFallback = false;
    this._hasFallbackCursorPos = false;
  }

  consumeLookDelta() {
    const dx = this.lookDeltaX;
    const dy = this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { dx, dy };
  }

  _isTypingInInput(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  _tryLockOnGameplayGesture() {
    if (!this.isActive || this.isToolboxOpen || this.isPointerLocked) return;
    if (this._pendingPointerLockOnEscapeRelease || this._escapeHeld || this._lockPromisePending) return;
    const elapsed = this._lastUserUnlockMs > 0 ? performance.now() - this._lastUserUnlockMs : Infinity;
    if (elapsed < ESCAPE_UNLOCK_COOLDOWN_MS) return;
    this._requestCanvasPointerLock({ preferDesktopBridge: false, resetRetries: false });
  }

  _onKeyDown = (e) => {
    if (this.isToolboxOpen) return;

    if (e.code === 'Escape') {
      e.preventDefault();
      if (e.repeat || this._escapeHeld) {
        this._escapeHeld = true;
        return;
      }
      this._escapeHeld = true;

      // Ignore any trailing non-repeat Escape keydown fired right after pointer lock exited on the same press
      if (this._ignoreEscapeUntilRelease && performance.now() < this._ignoreEscapeUntilMs) {
        return;
      }
      this._ignoreEscapeUntilRelease = false;

      // If paused / in menu, let menu subviews or title screen consume ESC first
      if (!this.isActive) {
        if (this.callbacks.onMenuEscape?.()) {
          return;
        }
        if (!this._isTypingInInput(e.target) && (this.callbacks.canResume ? this.callbacks.canResume() : true)) {
          this.requestPlay({ deferPointerLock: true });
        }
      } else if (!this.isPointerLocked) {
        this.requestPause();
      }
      return;
    }

    if (!this.isActive) return;

    // Any real gameplay keypress is a valid browser user activation — re-lock immediately if still unlocked
    if (!e.repeat && !this.isPointerLocked) {
      this._tryLockOnGameplayGesture();
    }

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.state.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.state.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.state.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.state.right = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        if (!e.repeat) this.callbacks.onDash?.();
        break;
      case 'Space':
        e.preventDefault();
        if (!e.repeat) this.callbacks.onJump?.();
        break;
      case 'KeyC':
      case 'ControlLeft':
      case 'ControlRight':
        if (!e.repeat) this.callbacks.onToggleCrouch?.();
        break;
      case 'KeyQ':
      case 'Tab':
        e.preventDefault();
        if (!e.repeat) this.callbacks.onToggleShoulder?.();
        break;
      case 'KeyV':
        if (!e.repeat) this.callbacks.onTogglePerspective?.();
        break;
      case 'KeyH':
        if (!e.repeat) this.callbacks.onToggleReticle?.();
        break;
      case 'KeyE':
        if (!e.repeat) this.callbacks.onInteract?.();
        break;
      case 'KeyF':
        if (!e.repeat) this.callbacks.onTriggerHook?.();
        break;
      case 'Digit1':
        if (!e.repeat) this.callbacks.onSelectMode?.(1);
        break;
      case 'Digit2':
        if (!e.repeat) this.callbacks.onSelectMode?.(2);
        break;
      case 'Digit3':
        if (!e.repeat) this.callbacks.onSelectMode?.(3);
        break;
      case 'KeyB':
        if (!e.repeat) this.callbacks.onSandboxSpawnBoss?.();
        break;
      case 'KeyN':
        if (!e.repeat) this.callbacks.onSandboxSpawnNormalDeer?.();
        break;
      case 'KeyX':
        if (!e.repeat) this.callbacks.onSandboxClearArena?.();
        break;
      case 'KeyR':
        if (!e.repeat) this.callbacks.onSandboxFullHeal?.();
        break;
      case 'KeyG':
        if (!e.repeat) this.callbacks.onSandboxToggleGodMode?.();
        break;
      default:
        break;
    }
  };

  _onKeyUp = (e) => {
    if (e.code === 'Escape') {
      this._escapeHeld = false;
      this._ignoreEscapeUntilRelease = false;
      if (this._pendingPointerLockOnEscapeRelease) {
        this._pendingPointerLockOnEscapeRelease = false;
        if (this.isActive && !this.isToolboxOpen && !this.isPointerLocked) {
          // Escape keyup has no browser user activation; prefer Electron's userGesture bridge when available
          this._requestCanvasPointerLock({ preferDesktopBridge: true, resetRetries: true });
        }
      }
      return;
    }

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.state.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.state.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.state.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.state.right = false;
        break;
      default:
        break;
    }
  };

  _onAuxClick = (e) => {
    if (e.button === 1) {
      e.preventDefault();
    }
  };

  _onMouseDown = (e) => {
    if (this.isToolboxOpen) return;
    this._escapeHeld = false;

    if (e.button === 1) {
      e.preventDefault();
      if (this.isActive) {
        this.callbacks.onToggleLockOn?.();
        if (!this.isPointerLocked) {
          this._requestCanvasPointerLock({ preferDesktopBridge: false, resetRetries: true });
        }
      }
      return;
    }

    if (!this.isActive) {
      if (e.button === 0 && (this.callbacks.canResume ? this.callbacks.canResume() : true)) {
        this.requestPlay();
      }
      return;
    }

    if (e.button === 2) {
      e.preventDefault();
      this.state.aim = true;
      this.state.secondaryHeld = true;
      this.callbacks.onSecondaryDown?.();
      if (!this.isPointerLocked) {
        this._requestCanvasPointerLock({ preferDesktopBridge: false, resetRetries: true });
      }
      return;
    }

    if (e.button === 0) {
      this.state.primaryHeld = true;
      this.callbacks.onPrimaryDown?.();
      if (!this.isPointerLocked) {
        // Re-attempt pointer lock immediately on left click while keeping look responsive
        this._requestCanvasPointerLock({ preferDesktopBridge: false, resetRetries: true });
        this.isDraggingFallback = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this._hasFallbackCursorPos = true;
      }
    }
  };

  _onMouseUp = (e) => {
    if (e.button === 2) {
      this.state.aim = false;
      this.state.secondaryHeld = false;
      if (this.isActive) {
        this.callbacks.onSecondaryUp?.();
      }
    }
    if (e.button === 0) {
      this.state.primaryHeld = false;
      if (this.isActive) {
        this.callbacks.onPrimaryUp?.();
      }
      this.isDraggingFallback = false;
    }
  };

  _onWheel = (e) => {
    if (!this.isActive) return;
    if (Math.abs(e.deltaY) < 4) return;
    this.callbacks.onScrollMode?.(e.deltaY > 0 ? 1 : -1);
  };

  _handleLockedMouseMove(e) {
    const mx = e.movementX;
    const my = e.movementY;
    if (!Number.isFinite(mx) || !Number.isFinite(my) || (mx === 0 && my === 0)) {
      return;
    }

    const now = performance.now();
    const sens = Math.min(2.5, Math.max(0.3, this.sensitivity || 1.0));
    const effX = mx * sens;
    const effY = my * sens;
    const effMag = Math.hypot(effX, effY);

    // 1. Post-lock / viewport-transition settle guard:
    // Windows frequently emits a cursor-to-center warp delta on the very first event(s)
    // right after pointer lock engages, resizes, or toggles fullscreen.
    if (this._dropNextLockedMove) {
      this._dropNextLockedMove = false;
      if (now < this._lockSettleUntilMs || effMag > 35) {
        return;
      }
    }

    if (this._settleEventsRemaining > 0 && now < this._lockSettleUntilMs) {
      this._settleEventsRemaining -= 1;
      if (effMag > 55) {
        return;
      }
    }

    // Decay recent motion envelope smoothly while resting so fast flicks stay unobstructed
    // while isolated Windows Chromium spike packets are caught tightly.
    if (this._lastValidMoveTs > 0) {
      const idleMs = Math.max(0, now - this._lastValidMoveTs);
      this._recentMoveMag *= Math.exp(-idleMs / 80);
    }

    // 2. Hard sanity ceiling — reject the ENTIRE corrupted event on both axes together
    if (Math.abs(effX) > 280 || Math.abs(effY) > 220 || effMag > 320) {
      return;
    }

    // 3. Opposite-direction cursor-warp bounce-back filter (classic Windows SetCursorPos snap)
    if (this._lastValidMoveTs > 0 && now - this._lastValidMoveTs < 55) {
      const prevMag = Math.hypot(this._lastValidDx, this._lastValidDy);
      if (prevMag >= 8) {
        const dot = effX * this._lastValidDx + effY * this._lastValidDy;
        if (dot < -0.5 * prevMag * effMag && effMag > Math.max(75, prevMag * 2.8)) {
          return;
        }
      }
    }

    // 4. Adaptive discontinuous teleport-snap filter (sensitivity/DPI invariant)
    const dynamicMax = Math.max(125, this._recentMoveMag * 4.5 + 40);
    if (effMag > dynamicMax) {
      return;
    }

    const attack = effMag > this._recentMoveMag ? 0.65 : 0.25;
    this._recentMoveMag += (effMag - this._recentMoveMag) * attack;
    this._lastValidDx = effX;
    this._lastValidDy = effY;
    this._lastValidMoveTs = now;

    this.lookDeltaX += mx;
    this.lookDeltaY += my;
  }

  _onMouseMove = (e) => {
    if (!this.isActive || this.isToolboxOpen) return;

    const isLocked = this.isPointerLocked && document.pointerLockElement === this.canvas;
    if (isLocked) {
      this._handleLockedMouseMove(e);
      return;
    }

    // Do not mix unlocked cursor deltas while a pointer lock request is actively resolving
    if (this._lockPromisePending) {
      this._hasFallbackCursorPos = false;
      return;
    }

    // Seamless unlocked look fallback during any brief post-ESC cooldown
    if (!this._hasFallbackCursorPos) {
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this._hasFallbackCursorPos = true;
      return;
    }

    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;

    if (Math.hypot(dx, dy) < 160) {
      this.lookDeltaX += dx;
      this.lookDeltaY += dy;
    }
  };

  _onViewportTransition = () => {
    if (this.isPointerLocked && document.pointerLockElement === this.canvas) {
      this._armPointerLockSettle({ dropFirst: true, settleMs: 130, settleEvents: 2 });
    }
  };

  _onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.canvas;
    const wasLocked = this.isPointerLocked;

    if (locked) {
      this._markPointerLocked();
      return;
    }

    this.isPointerLocked = false;
    this._hasFallbackCursorPos = false;
    this.isUnadjustedMovementActive = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this._resetLookFilter();

    if (this._suppressNextUnlockPause || this.isToolboxOpen) {
      this._suppressNextUnlockPause = false;
      this._syncCursorVisibility();
      return;
    }

    // When user exits pointer lock with ESC, automatically pause & open settings overlay
    if (wasLocked && !locked && this.isActive) {
      this.isActive = false;
      this._lastUserUnlockMs = performance.now();
      this._pendingPointerLockOnEscapeRelease = false;
      this._cancelLockRetry();
      this._ignoreEscapeUntilRelease = true;
      this._ignoreEscapeUntilMs = this._lastUserUnlockMs + 250;
      this._syncCursorVisibility();
      this.clearInputs();
      this.callbacks.onPlayStateChange?.(false);
    }
  };

  _onPointerLockError = () => {
    // Avoid double-handling when requestPointerLock() already returned a rejecting Promise
    if (this._lockPromisePending) return;
    this._handlePointerLockFailure(new Error('pointerlockerror'), {
      usedDesktopBridge: false,
      seq: this._lockRequestSeq
    });
  };

  _onContextMenu = (e) => {
    if (this.isActive && !this.isToolboxOpen) {
      e.preventDefault();
    }
  };

  _onWindowBlur = () => {
    this._escapeHeld = false;
    this._ignoreEscapeUntilRelease = false;
    this._pendingPointerLockOnEscapeRelease = false;
    this._cancelLockRetry();
    this.clearInputs();
  };
}
