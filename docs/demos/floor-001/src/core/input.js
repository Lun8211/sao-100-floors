/**
 * Unified Keyboard & Pointer Input Manager with Modal Locking and Focus/Blur Guards.
 * - Blocks movement/combat keys while modals (e.g. `#npc-modal`) are open
 * - Automatically clears held key & drag states on `window.blur` and `document.visibilitychange`
 *   (prevents stuck WASD keys on Alt-Tab or modal focus loss!)
 * - Deterministic `detach()` via `DisposableGroup` (0 leaked listeners)
 */

import { DisposableGroup } from './disposable.js';

/**
 * @typedef {Object} InputHandlers
 * @property {(code: string, event: KeyboardEvent) => void} [onKeyDown]
 * @property {(code: string, event: KeyboardEvent) => void} [onKeyUp]
 * @property {(event: PointerEvent) => void} [onPointerDown]
 * @property {(event: PointerEvent) => void} [onPointerUp]
 * @property {(event: PointerEvent) => void} [onPointerMove]
 * @property {(dx: number, dy: number, event: PointerEvent) => void} [onDrag]
 * @property {(button: number, event: PointerEvent) => void} [onClick]
 * @property {(deltaY: number, event: WheelEvent) => void} [onWheel]
 * @property {() => void} [onEscape]
 * @property {(hidden: boolean) => void} [onVisibilityChange]
 * @property {boolean} [preventContextMenu]
 */

export class InputManager {
  constructor() {
    /** @type {Record<string, boolean>} */
    this.keys = Object.create(null);
    this.modalLocked = false;
    this.isDragging = false;
    this.pointer = { x: 0, y: 0 };

    /** @type {HTMLElement | null} */
    this._target = null;
    /** @type {InputHandlers} */
    this._handlers = {};
    /** @type {(() => void) | null} */
    this._globalOnEscape = null;
    /** @type {((hidden: boolean) => void) | null} */
    this._globalOnVisibilityChange = null;
    this._disposables = new DisposableGroup();
    this._dragStartX = 0;
    this._dragStartY = 0;
    this._dragMoved = false;
    this._downButton = -1;
    this._attached = false;
  }

  /**
   * Attach input listeners to a canvas/container element and window/document guards.
   * Safe to re-attach (detaches previous listeners first).
   *
   * @param {HTMLElement} targetEl
   * @param {InputHandlers} [handlers]
   */
  attach(targetEl, handlers = {}) {
    if (this._attached) {
      this.detach();
    }
    this._target = targetEl;
    this._handlers = handlers || {};
    this._globalOnEscape = this._handlers.onEscape || null;
    this._globalOnVisibilityChange = this._handlers.onVisibilityChange || null;
    this._attached = true;

    const d = this._disposables;

    d.addEventListener(window, 'keydown', (ev) => {
      const e = /** @type {KeyboardEvent} */ (ev);
      const code = e.code;

      if (code === 'Escape') {
        if (this._handlers.onEscape) this._handlers.onEscape();
        if (this._globalOnEscape && this._globalOnEscape !== this._handlers.onEscape) {
          this._globalOnEscape();
        }
        return;
      }

      if (this.modalLocked) return;

      // Ignore typing inside form inputs if any exist
      const tag = e.target instanceof HTMLElement ? e.target.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      this.keys[code] = true;
      if (this._handlers.onKeyDown) {
        this._handlers.onKeyDown(code, e);
      }
    });

    d.addEventListener(window, 'keyup', (ev) => {
      const e = /** @type {KeyboardEvent} */ (ev);
      const code = e.code;
      this.keys[code] = false;
      if (!this.modalLocked && this._handlers.onKeyUp) {
        this._handlers.onKeyUp(code, e);
      }
    });

    // Blur & visibility guards: prevent permanently stuck movement keys!
    d.addEventListener(window, 'blur', () => {
      this.clearKeys();
    });

    d.addEventListener(document, 'visibilitychange', () => {
      if (document.hidden) {
        this.clearKeys();
      }
      if (this._handlers.onVisibilityChange) {
        this._handlers.onVisibilityChange(document.hidden);
      }
      if (
        this._globalOnVisibilityChange &&
        this._globalOnVisibilityChange !== this._handlers.onVisibilityChange
      ) {
        this._globalOnVisibilityChange(document.hidden);
      }
    });

    if (targetEl) {
      d.addEventListener(targetEl, 'contextmenu', (ev) => {
        if (this._handlers.preventContextMenu !== false) {
          ev.preventDefault();
        }
      });

      d.addEventListener(targetEl, 'pointerdown', (ev) => {
        if (this.modalLocked) return;
        const e = /** @type {PointerEvent} */ (ev);
        this.isDragging = true;
        this._downButton = e.button;
        this._dragMoved = false;
        this._dragStartX = e.clientX;
        this._dragStartY = e.clientY;
        this.pointer.x = e.clientX;
        this.pointer.y = e.clientY;
        if (this._handlers.onPointerDown) {
          this._handlers.onPointerDown(e);
        }
      });

      d.addEventListener(targetEl, 'wheel', (ev) => {
        if (this.modalLocked) return;
        const e = /** @type {WheelEvent} */ (ev);
        if (this._handlers.onWheel) {
          this._handlers.onWheel(e.deltaY, e);
        }
      }, { passive: true });
    }

    d.addEventListener(window, 'pointermove', (ev) => {
      const e = /** @type {PointerEvent} */ (ev);
      const dx = e.clientX - this.pointer.x;
      const dy = e.clientY - this.pointer.y;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;

      if (this.modalLocked) return;

      if (this._handlers.onPointerMove) {
        this._handlers.onPointerMove(e);
      }
      if (this.isDragging) {
        if (
          !this._dragMoved &&
          Math.hypot(e.clientX - this._dragStartX, e.clientY - this._dragStartY) > 4
        ) {
          this._dragMoved = true;
        }
        if (this._handlers.onDrag) {
          this._handlers.onDrag(dx, dy, e);
        }
      }
    });

    d.addEventListener(window, 'pointerup', (ev) => {
      const e = /** @type {PointerEvent} */ (ev);
      const wasDragging = this.isDragging;
      const wasClick = wasDragging && !this._dragMoved;
      const btn = this._downButton;
      this.isDragging = false;
      this._downButton = -1;

      if (this.modalLocked) return;

      if (this._handlers.onPointerUp) {
        this._handlers.onPointerUp(e);
      }
      if (wasClick && this._handlers.onClick) {
        this._handlers.onClick(btn, e);
      }
    });
  }

  /**
   * Swap active scene callbacks without detaching global listeners
   * (preserves global `onEscape` and `onVisibilityChange` registered in `attach()`).
   * @param {InputHandlers} handlers
   */
  setHandlers(handlers) {
    this._handlers = handlers || {};
    this.clearKeys();
  }

  /**
   * Lock or unlock movement/combat inputs (e.g. when opening `#npc-modal` or menus).
   * Locking immediately clears all held keys so nothing stays stuck.
   * @param {boolean} locked
   */
  setModalLocked(locked) {
    this.modalLocked = !!locked;
    if (this.modalLocked) {
      this.clearKeys();
    }
  }

  /** @returns {boolean} */
  isModalLocked() {
    return this.modalLocked;
  }

  /**
   * Immediately clear all held key and drag states.
   */
  clearKeys() {
    for (const k in this.keys) {
      this.keys[k] = false;
    }
    this.isDragging = false;
    this._downButton = -1;
  }

  /**
   * Query whether a keyboard `event.code` is currently pressed (always false when modalLocked).
   * @param {string} code
   * @returns {boolean}
   */
  isDown(code) {
    if (this.modalLocked) return false;
    return !!this.keys[code];
  }

  /**
   * Read normalized 2D movement axis (`WASD` + Arrow keys) and sprint modifier.
   * `z = +1` for Forward (`W`/`ArrowUp`), `z = -1` for Backward (`S`/`ArrowDown`),
   * `x = +1` for Right (`D`/`ArrowRight`), `x = -1` for Left (`A`/`ArrowLeft`).
   *
   * @returns {{ x: number, z: number, mag: number, sprint: boolean }}
   */
  getMoveAxis() {
    if (this.modalLocked) {
      return { x: 0, z: 0, mag: 0, sprint: false };
    }
    let x = 0;
    let z = 0;
    if (this.keys.KeyW || this.keys.ArrowUp) z += 1;
    if (this.keys.KeyS || this.keys.ArrowDown) z -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) x += 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) x -= 1;

    const mag = Math.hypot(x, z);
    if (mag > 1) {
      x /= mag;
      z /= mag;
    }
    const sprint = !!(this.keys.ShiftLeft || this.keys.ShiftRight);
    return { x, z, mag: Math.min(1, mag), sprint };
  }

  /**
   * Remove all DOM listeners and reset state.
   */
  detach() {
    this._disposables.dispose();
    this.clearKeys();
    this._target = null;
    this._handlers = {};
    this._globalOnEscape = null;
    this._globalOnVisibilityChange = null;
    this._attached = false;
  }
}
