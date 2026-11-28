export class Input {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.keys = new Set();
    this.mouse = { left: false, right: false };
    this.locked = false;
    this.enabled = false;
    this.wheel = 0;

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
      if (this.keys.has(e.code)) return;
      this.keys.add(e.code);
      if (this.handlers.onKey) this.handlers.onKey(e.code, e);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.left = false; this.mouse.right = false; });

    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (e.button === 0) { this.mouse.left = true; if (this.handlers.onMinePress) this.handlers.onMinePress(); }
      if (e.button === 2) { this.mouse.right = true; if (this.handlers.onPlacePress) this.handlers.onPlacePress(); }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.handlers.onWheel) this.handlers.onWheel(Math.sign(e.deltaY));
    }, { passive: false });

    document.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.handlers.onLook) return;
      const scale = this.handlers.sensitivity || 0.0022;
      this.handlers.onLook(e.movementX * scale, e.movementY * scale);
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (this.handlers.onLockChange) this.handlers.onLockChange(this.locked);
    });
  }

  requestLock() {
    if (document.pointerLockElement !== this.canvas) {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    }
  }

  releaseLock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  down(code) { return this.keys.has(code); }
  axis(neg, pos) { return (this.down(pos) ? 1 : 0) - (this.down(neg) ? 1 : 0); }

  moveVector() {
    return {
      forward: this.axis('KeyS', 'KeyW') || this.axis('ArrowDown', 'ArrowUp'),
      strafe: this.axis('KeyA', 'KeyD') || this.axis('ArrowLeft', 'ArrowRight'),
      jump: this.down('Space'),
      sprint: this.down('ShiftLeft') || this.down('ShiftRight'),
    };
  }
}
