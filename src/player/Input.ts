import type { MoveInput } from './PlayerController';

/** Physical key positions, so movement works on QWERTY, AZERTY and other layouts. */
const KEYS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'],
};
const PITCH_LIMIT = 1.5;

/** Reads keyboard and mouse while the player controls the character. */
export class Input {
  yaw = 0;
  pitch = 0;
  sensitivity = 1;
  active = false;
  onUse: () => void = () => {};
  /** The left button of the mouse. */
  onClick: () => void = () => {};
  onBag: () => void = () => {};
  onPhone: () => void = () => {};
  onFill: () => void = () => {};
  onGauges: () => void = () => {};
  onSetDown: () => void = () => {};
  onCraft: () => void = () => {};
  /** X: packs up the workbench in view, or sets one up. */
  onPack: () => void = () => {};
  /** R: turns what is about to be built. */
  onTurn: () => void = () => {};
  /** A number key: the tool on that place of the belt, counted from 0. */
  onBelt: (place: number) => void = () => {};
  /** The wheel: the next or the previous tool. */
  onNextTool: (step: 1 | -1) => void = () => {};
  private wheeled = 0;
  /** Called when the mouse is caught or released. */
  onLockChange: (locked: boolean) => void = () => {};
  private readonly down = new Set<string>();
  private crouch = false;
  /** Until when a short press still counts, however slow the pictures are. */
  private jumpUntil = 0;

  constructor(private readonly view: HTMLElement) {
    addEventListener('keydown', (event) => {
      if (!this.active || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code.startsWith('Arrow') || event.code === 'Space' || event.code === 'Tab') event.preventDefault();
      this.down.add(event.code);
      if (event.repeat) return;
      if (event.code === 'KeyC') this.crouch = !this.crouch;
      if (event.code === 'Space') {
        // Whoever crouches gets up first.
        if (this.crouch) { this.crouch = false; this.down.delete('Space'); } else this.jumpUntil = performance.now() + 60;
      }
      if (event.code === 'KeyE') this.onUse();
      if (event.code === 'KeyP') this.onPhone();
      if (event.code === 'KeyF') this.onFill();
      if (event.code === 'KeyG') this.onSetDown();
      if (event.code === 'KeyB') this.onCraft();
      if (event.code === 'KeyX') this.onPack();
      if (event.code === 'KeyR') this.onTurn();
      if (event.code === 'KeyH') this.onGauges();
      if (/^Digit[1-6]$/.test(event.code)) this.onBelt(Number(event.code[5]) - 1);
      if (event.code === 'Tab' || event.code === 'KeyI') this.onBag();
    });
    addEventListener('keyup', (event) => this.down.delete(event.code));
    addEventListener('blur', () => this.down.clear());
    addEventListener('mousemove', (event) => {
      if (this.active && this.locked) this.turn(event.movementX, event.movementY);
    });
    // One step for each notch, however finely a touchpad counts.
    addEventListener('wheel', (event) => {
      if (!this.active || !this.locked || !event.deltaY || performance.now() < this.wheeled) return;
      this.wheeled = performance.now() + 160;
      this.onNextTool(event.deltaY > 0 ? 1 : -1);
    }, { passive: true });
    addEventListener('mousedown', (event) => {
      if (!this.active || event.button !== 0) return;
      if (this.locked) this.onClick(); else this.lock();
    });
    document.addEventListener('pointerlockchange', () => this.onLockChange(this.locked));
  }

  get locked(): boolean { return document.pointerLockElement === this.view; }

  /** The browser may refuse, for example just after Esc. A click on the view tries again. */
  lock(): void {
    try {
      Promise.resolve(this.view.requestPointerLock() as unknown).catch(() => {});
    } catch { /* Older browsers throw instead. */ }
  }

  release(): void {
    this.down.clear();
    if (this.locked) document.exitPointerLock();
  }

  get crouching(): boolean { return this.crouch; }

  reset(yaw: number, pitch = 0, crouch = false): void {
    this.yaw = yaw;
    this.pitch = pitch;
    this.crouch = crouch;
    this.down.clear();
    this.jumpUntil = 0;
  }

  turn(x: number, y: number): void {
    // Some browsers report one huge jump after the mouse is caught.
    if (Math.abs(x) > 400 || Math.abs(y) > 400) return;
    const scale = 0.0021 * this.sensitivity;
    this.yaw -= x * scale;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - y * scale));
  }

  get move(): MoveInput {
    const held = (codes: string[]) => Number(codes.some((code) => this.down.has(code)));
    return {
      side: held(KEYS.right) - held(KEYS.left),
      forward: held(KEYS.forward) - held(KEYS.back),
      run: held(KEYS.run) === 1,
      crouch: this.crouch,
      jump: this.down.has('Space') || performance.now() < this.jumpUntil,
    };
  }
}
