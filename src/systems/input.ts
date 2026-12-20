interface PointerTrack {
  side: 'left' | 'right';
  coopSlot: 'p1_left' | 'p1_right' | 'p2_left' | 'p2_right';
  startY: number;
  startTime: number;
  swipedUp: boolean;
}

export interface CoopInputFrame {
  p1Lean: number;
  p2Lean: number;
  p1JumpTriggered: boolean;
  p2JumpTriggered: boolean;
  p1JumpHeld: boolean;
  p2JumpHeld: boolean;
}

export class InputSystem {
  private keysLeft = new Set<string>();
  private keysRight = new Set<string>();
  private keysJump = new Set<string>();
  private keysPedal = new Set<string>();
  private keysOneFoot = new Set<string>();
  private unicycleMode = false;
  private isAirborne = false;
  private pedalQueued = false;
  private pedalTouchHeld = false;
  private pedalForced = false;
  private prevGamepadPedal = false;
  private oneFootTouchHeld = false;
  private oneFootForced = false;
  private pointers = new Map<number, PointerTrack>();
  private jumpQueued = false;
  private spinQueued = 0; // -1 left spin, +1 right spin, 0 none
  private lastAirTapDir = 0;
  private lastAirTapTime = 0;
  private p1JumpQueued = false;
  private p2JumpQueued = false;
  private prevGamepadJump = false;
  private prevGamepadSpin = false;
  private prevPad2Jump = false;
  private enabled = false;

  private readonly onKeyDown: (e: KeyboardEvent) => void;
  private readonly onKeyUp: (e: KeyboardEvent) => void;
  private readonly onPointerDown: (e: PointerEvent) => void;
  private readonly onPointerMove: (e: PointerEvent) => void;
  private readonly onPointerUp: (e: PointerEvent) => void;
  private readonly onBlur: () => void;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        if (this.enabled && this.isAirborne && !e.repeat) {
          const now = performance.now();
          if (this.lastAirTapDir === -1 && now - this.lastAirTapTime < 280) {
            this.spinQueued = -1;
            this.lastAirTapDir = 0;
          } else {
            this.lastAirTapDir = -1;
            this.lastAirTapTime = now;
          }
        }
        this.keysLeft.add(e.code);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        if (this.enabled && this.isAirborne && !e.repeat) {
          const now = performance.now();
          if (this.lastAirTapDir === 1 && now - this.lastAirTapTime < 280) {
            this.spinQueued = 1;
            this.lastAirTapDir = 0;
          } else {
            this.lastAirTapDir = 1;
            this.lastAirTapTime = now;
          }
        }
        this.keysRight.add(e.code);
      } else if (e.code === 'KeyQ' || e.code === 'KeyE') {
        if (this.enabled && !e.repeat) {
          this.spinQueued = e.code === 'KeyQ' ? -1 : 1;
        }
      } else if (
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.code === 'KeyS' ||
        e.code === 'ArrowDown'
      ) {
        if (this.enabled && e.code === 'ArrowDown') {
          e.preventDefault();
        }
        this.keysOneFoot.add(e.code);
      } else if (this.unicycleMode && (e.code === 'KeyW' || e.code === 'ArrowUp')) {
        if (this.enabled && e.code === 'ArrowUp') {
          e.preventDefault();
        }
        if (this.enabled && !e.repeat) {
          if (this.isAirborne) {
            // Mid-air W / Up Arrow triggers a Unicycle 360° Flip!
            this.jumpQueued = true;
          } else {
            this.pedalQueued = true;
          }
        }
        this.keysPedal.add(e.code);
      } else if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'KeyW' ||
        e.code === 'KeyF'
      ) {
        if (this.enabled && !e.repeat) {
          this.jumpQueued = true;
          if (e.code === 'KeyW' || e.code === 'Space') {
            this.p1JumpQueued = true;
          }
          if (e.code === 'ArrowUp') {
            this.p2JumpQueued = true;
          }
        }
        if (this.enabled && (e.code === 'Space' || e.code === 'ArrowUp')) {
          e.preventDefault();
        }
        this.keysJump.add(e.code);
      }
    };

    this.onKeyUp = (e: KeyboardEvent) => {
      this.keysLeft.delete(e.code);
      this.keysRight.delete(e.code);
      this.keysJump.delete(e.code);
      this.keysPedal.delete(e.code);
      this.keysOneFoot.delete(e.code);
    };

    const getCoopSlot = (clientX: number): PointerTrack['coopSlot'] => {
      const ratio = clientX / Math.max(1, window.innerWidth);
      if (ratio < 0.25) return 'p1_left';
      if (ratio < 0.5) return 'p1_right';
      if (ratio < 0.75) return 'p2_left';
      return 'p2_right';
    };

    this.onPointerDown = (e: PointerEvent) => {
      if (!this.enabled) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.closest('button') ||
          target.id === 'vr-drag-layer' ||
          target.closest('#vr-spectator-overlay'))
      ) {
        return;
      }
      const side: 'left' | 'right' = e.clientX < window.innerWidth * 0.5 ? 'left' : 'right';
      this.pointers.set(e.pointerId, {
        side,
        coopSlot: getCoopSlot(e.clientX),
        startY: e.clientY,
        startTime: performance.now(),
        swipedUp: false,
      });
    };

    this.onPointerMove = (e: PointerEvent) => {
      const track = this.pointers.get(e.pointerId);
      if (!track) return;
      track.side = e.clientX < window.innerWidth * 0.5 ? 'left' : 'right';
      track.coopSlot = getCoopSlot(e.clientX);
      const dy = track.startY - e.clientY;
      const dtMs = performance.now() - track.startTime;
      if (!track.swipedUp && dy > 44 && dtMs < 360) {
        track.swipedUp = true;
        this.jumpQueued = true;
        if (track.side === 'left') {
          this.p1JumpQueued = true;
        } else {
          this.p2JumpQueued = true;
        }
      }
    };

    this.onPointerUp = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
    };

    this.onBlur = () => {
      this.clear();
    };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('blur', this.onBlur);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  public setAirborne(airborne: boolean): void {
    this.isAirborne = airborne;
    if (!airborne) {
      this.spinQueued = 0;
      this.lastAirTapDir = 0;
    }
  }

  public setUnicycleMode(enabled: boolean): void {
    if (this.unicycleMode !== enabled) {
      this.unicycleMode = enabled;
      if (!enabled) {
        this.keysPedal.clear();
        this.pedalQueued = false;
        this.pedalTouchHeld = false;
        this.pedalForced = false;
      }
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.pointers.clear();
      this.jumpQueued = false;
      this.spinQueued = 0;
      this.p1JumpQueued = false;
      this.p2JumpQueued = false;
      this.pedalQueued = false;
      this.pedalTouchHeld = false;
      this.pedalForced = false;
      this.oneFootTouchHeld = false;
      this.oneFootForced = false;
    }
  }

  public clear(): void {
    this.keysLeft.clear();
    this.keysRight.clear();
    this.keysJump.clear();
    this.keysPedal.clear();
    this.keysOneFoot.clear();
    this.pedalQueued = false;
    this.pedalTouchHeld = false;
    this.pedalForced = false;
    this.oneFootTouchHeld = false;
    this.oneFootForced = false;
    this.pointers.clear();
    this.jumpQueued = false;
    this.spinQueued = 0;
    this.lastAirTapDir = 0;
    this.p1JumpQueued = false;
    this.p2JumpQueued = false;
  }

  public queuePedalPump(): void {
    if (!this.enabled) return;
    this.pedalQueued = true;
  }

  public setPedalTouchHeld(held: boolean): void {
    this.pedalTouchHeld = held;
  }

  public setPedalForced(held: boolean): void {
    this.pedalForced = held;
  }

  public consumePedalPump(): boolean {
    if (!this.enabled || !this.unicycleMode) {
      this.pedalQueued = false;
      this.prevGamepadPedal = false;
      return false;
    }

    let padPedal = false;
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const pad of pads) {
        if (!pad) continue;
        if (pad.buttons[7]?.pressed || pad.buttons[12]?.pressed || pad.buttons[5]?.pressed) {
          padPedal = true;
          break;
        }
      }
    } catch {
      // Ignore gamepad errors
    }
    if (padPedal && !this.prevGamepadPedal) {
      this.pedalQueued = true;
    }
    this.prevGamepadPedal = padPedal;

    if (this.pedalQueued) {
      this.pedalQueued = false;
      return true;
    }
    return false;
  }

  public isPedalHeld(): boolean {
    if (!this.enabled || !this.unicycleMode) return false;
    return this.keysPedal.size > 0 || this.pedalTouchHeld || this.pedalForced || this.prevGamepadPedal;
  }

  public setOneFootTouchHeld(held: boolean): void {
    this.oneFootTouchHeld = held;
  }

  public setOneFootForced(held: boolean): void {
    this.oneFootForced = held;
  }

  public isOneFootHeld(): boolean {
    if (!this.enabled) return false;
    if (this.keysOneFoot.size > 0 || this.oneFootTouchHeld || this.oneFootForced) {
      return true;
    }
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const pad of pads) {
        if (!pad) continue;
        if (
          pad.buttons[2]?.pressed ||
          pad.buttons[3]?.pressed ||
          pad.buttons[6]?.pressed ||
          (!this.unicycleMode && pad.buttons[7]?.pressed) ||
          pad.buttons[13]?.pressed
        ) {
          return true;
        }
      }
    } catch {
      // Ignore gamepad errors
    }
    return false;
  }

  /**
   * Queues a jump (on ground) or mid-air acrobatic flip (while airborne).
   */
  public queueJump(): void {
    if (!this.enabled) return;
    this.jumpQueued = true;
    this.p1JumpQueued = true;
    this.p2JumpQueued = true;
  }

  /**
   * Queues a mid-air 360° spin trick (-1 left, +1 right).
   */
  public queueSpin(dir = 1): void {
    if (!this.enabled) return;
    this.spinQueued = dir < 0 ? -1 : 1;
  }

  public consumeSpinTrigger(): number {
    if (!this.enabled) {
      this.spinQueued = 0;
      this.prevGamepadSpin = false;
      return 0;
    }

    let padSpin = false;
    let padSpinDir = 1;
    if (this.isAirborne) {
      try {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        for (const pad of pads) {
          if (!pad) continue;
          if (pad.buttons[2]?.pressed || pad.buttons[4]?.pressed) {
            padSpin = true;
            padSpinDir = -1;
            break;
          }
          if (pad.buttons[3]?.pressed || pad.buttons[5]?.pressed) {
            padSpin = true;
            padSpinDir = 1;
            break;
          }
        }
      } catch {
        // Ignore gamepad errors
      }
    }
    if (padSpin && !this.prevGamepadSpin) {
      this.spinQueued = padSpinDir;
    }
    this.prevGamepadSpin = padSpin;

    const result = this.spinQueued;
    this.spinQueued = 0;
    return result;
  }

  public consumeJumpTrigger(): boolean {
    if (!this.enabled) {
      this.jumpQueued = false;
      return false;
    }

    // Check hardware gamepad jump button edge-trigger
    let padJump = false;
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const pad of pads) {
        if (!pad) continue;
        if (pad.buttons[0]?.pressed || pad.buttons[1]?.pressed || (!this.unicycleMode && pad.buttons[12]?.pressed)) {
          padJump = true;
          break;
        }
      }
    } catch {
      // Ignore gamepad errors
    }
    if (padJump && !this.prevGamepadJump) {
      this.jumpQueued = true;
    }
    this.prevGamepadJump = padJump;

    if (this.jumpQueued) {
      this.jumpQueued = false;
      return true;
    }
    return false;
  }

  public isJumpHeld(): boolean {
    if (!this.enabled) return false;
    return this.keysJump.size > 0 || this.prevGamepadJump;
  }

  /**
   * Returns lean command in [-1, 1]: -1 = lean left, +1 = lean right, 0 = neutral.
   */
  public getLeanInput(): number {
    if (!this.enabled) return 0;

    let left = this.keysLeft.size > 0;
    let right = this.keysRight.size > 0;

    for (const track of this.pointers.values()) {
      if (track.side === 'left') left = true;
      if (track.side === 'right') right = true;
    }

    let axis = (right ? 1 : 0) - (left ? 1 : 0);

    // Hardware gamepad support
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const pad of pads) {
        if (!pad) continue;
        const stickX = pad.axes[0] ?? 0;
        if (Math.abs(stickX) > 0.18) {
          axis = Math.max(-1, Math.min(1, stickX));
        } else if (pad.buttons[14]?.pressed || pad.buttons[4]?.pressed) {
          axis = -1;
        } else if (pad.buttons[15]?.pressed || pad.buttons[5]?.pressed) {
          axis = 1;
        }
      }
    } catch {
      // Ignore gamepad errors in restricted iframes
    }

    return axis;
  }

  /**
   * Cooperative 2-Player inputs:
   * - P1: A / D (or left-half touch quarters) + W to jump
   * - P2: ArrowLeft / ArrowRight (or right-half touch quarters) + ArrowUp to jump
   * - Also maps Gamepad 0 -> P1 and Gamepad 1 -> P2 if connected.
   */
  public consumeCoopInputs(): CoopInputFrame {
    if (!this.enabled) {
      this.p1JumpQueued = false;
      this.p2JumpQueued = false;
      this.jumpQueued = false;
      return {
        p1Lean: 0,
        p2Lean: 0,
        p1JumpTriggered: false,
        p2JumpTriggered: false,
        p1JumpHeld: false,
        p2JumpHeld: false,
      };
    }

    let p1Left = this.keysLeft.has('KeyA');
    let p1Right = this.keysRight.has('KeyD');
    let p2Left = this.keysLeft.has('ArrowLeft');
    let p2Right = this.keysRight.has('ArrowRight');

    for (const track of this.pointers.values()) {
      if (track.coopSlot === 'p1_left') p1Left = true;
      else if (track.coopSlot === 'p1_right') p1Right = true;
      else if (track.coopSlot === 'p2_left') p2Left = true;
      else if (track.coopSlot === 'p2_right') p2Right = true;
    }

    let p1Lean = (p1Right ? 1 : 0) - (p1Left ? 1 : 0);
    let p2Lean = (p2Right ? 1 : 0) - (p2Left ? 1 : 0);
    let pad1Jump = false;
    let pad2Jump = false;

    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad1 = pads[0];
      if (pad1) {
        const sx = pad1.axes[0] ?? 0;
        if (Math.abs(sx) > 0.18) p1Lean = Math.max(-1, Math.min(1, sx));
        else if (pad1.buttons[14]?.pressed) p1Lean = -1;
        else if (pad1.buttons[15]?.pressed) p1Lean = 1;
        pad1Jump = Boolean(pad1.buttons[0]?.pressed || pad1.buttons[1]?.pressed);
      }
      const pad2 = pads[1];
      if (pad2) {
        const sx = pad2.axes[0] ?? 0;
        if (Math.abs(sx) > 0.18) p2Lean = Math.max(-1, Math.min(1, sx));
        else if (pad2.buttons[14]?.pressed) p2Lean = -1;
        else if (pad2.buttons[15]?.pressed) p2Lean = 1;
        pad2Jump = Boolean(pad2.buttons[0]?.pressed || pad2.buttons[1]?.pressed);
      }
    } catch {
      // Ignore gamepad errors
    }

    if (pad1Jump && !this.prevGamepadJump) this.p1JumpQueued = true;
    if (pad2Jump && !this.prevPad2Jump) this.p2JumpQueued = true;
    this.prevGamepadJump = pad1Jump;
    this.prevPad2Jump = pad2Jump;

    const p1JumpTriggered = this.p1JumpQueued;
    const p2JumpTriggered = this.p2JumpQueued;
    this.p1JumpQueued = false;
    this.p2JumpQueued = false;
    this.jumpQueued = false;

    const p1JumpHeld = this.keysJump.has('KeyW') || this.keysJump.has('Space') || pad1Jump;
    const p2JumpHeld = this.keysJump.has('ArrowUp') || pad2Jump;

    return {
      p1Lean,
      p2Lean,
      p1JumpTriggered,
      p2JumpTriggered,
      p1JumpHeld,
      p2JumpHeld,
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('blur', this.onBlur);
  }
}
