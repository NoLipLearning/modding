import { clamp } from '@ci/shared';
import type { CommandId } from '@ci/shared';
import { DT, type PlayerInput, type Weapon } from '@ci/sim';

import type { World } from '@ci/sim';
import type { Wheel } from './hud/wheel';
import type { GearPick } from './hud/gear';

/** Holding Q (or the middle mouse button) longer than this opens the wheel; a shorter tap says the chosen quick line. */
const HOLD_MS = 180;
/** Hold L this long for the siren. */
const SIREN_MS = 500;

export type WheelHooks = {
  wheel: Wheel;
  world: () => World | null;
  /** What a tap of Q says: the line chosen under the crosshair. */
  smart: () => CommandId | null;
};

/**
 * Keyboard + mouse → PlayerInput, one per sim tick. Owns the look angles (yaw/pitch).
 * Works without pointer lock (embedded pages often refuse it): unlocked mouse movement and arrow keys still aim.
 */
export function createInput(canvas: HTMLCanvasElement, sens: () => number, wh: WheelHooks) {
  const keys = new Set<string>();
  let aimHeld = false;
  let yaw = Math.PI;
  let pitch = 0;
  let active = false;
  let paused = false;
  let pausedAt = 0;
  let lockGranted = false;
  let showHelp = true;
  const edge = {
    fire: false,
    /** Z: answer the radio (take the call dispatch is offering on a shift). */
    answer: false,
    crouch: false,
    reload: false,
    light: false,
    siren: false,
    aid: false,
    clear: false,
    peek: false,
    kick: false,
  };
  let weapon: Weapon | undefined;
  let command: CommandId | undefined;
  let qHeld = false;
  let qAt = 0;

  let shown = false;
  /** Applies a gear-wheel pick: draw a weapon, holster, or switch the flashlight. */
  const gearPick = (p: GearPick | null) => {
    if (!p) return;
    if ('light' in p) edge.light = true;
    else weapon = p.weapon;
  };
  /** L: a tap switches the flashlight (the light bar in a car); holding it switches the siren. */
  let lHeld = false;
  let lDown = 0;
  let sirenSent = false;
  const lightUp = () => {
    if (!lHeld) return;
    lHeld = false;
    if (!sirenSent) edge.light = true;
  };
  const wheelDown = (at: number) => {
    if (qHeld) return;
    qHeld = true;
    shown = false;
    qAt = at;
  };
  /**
   * Q released. A tap gives the smart default. So does opening the wheel and letting go
   * without touching it (on a slow machine a frame can open the wheel during a tap).
   * Moving the cursor and releasing in the centre cancels; a slice already picked with a
   * click or number key closed the wheel, and nothing more is issued.
   */
  const wheelUp = () => {
    if (!qHeld) return;
    qHeld = false;
    const w = wh.world();
    if (!w) return wh.wheel.close();
    let id: CommandId | null = null;
    if (!shown || (wh.wheel.open && !wh.wheel.touched && wh.wheel.hover === null)) {
      wh.wheel.close();
      id = wh.smart();
    } else if (wh.wheel.open) id = wh.wheel.release(w);
    if (id) command = id;
  };

  const markPaused = () => {
    paused = true;
    pausedAt = performance.now();
  };
  const locked = () => document.pointerLockElement === canvas;
  const requestLock = () => {
    try {
      const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => undefined);
    } catch {
      /* blocked here: keep playing unlocked */
    }
  };
  document.addEventListener('pointerlockchange', () => {
    if (locked() && (!active || paused)) {
      // A lock request can resolve after the call ended or after Esc paused it; never keep the
      // mouse captured on a menu, or the pause screen's buttons can't be clicked.
      document.exitPointerLock();
      return;
    }
    if (locked()) lockGranted = true;
    else if (active && lockGranted) markPaused();
  });
  /** Esc, or a button on the pause screen. Frees the mouse and lets go of every held key. */
  const pause = () => {
    if (!active || paused) return;
    markPaused();
    keys.clear();
    aimHeld = false;
    qHeld = false;
    lHeld = false;
    if (locked()) document.exitPointerLock();
  };
  /** Back into the call; asks for the mouse again, and plays on without it where that is refused. */
  const resume = () => {
    if (!active || !paused) return;
    paused = false;
    requestLock();
  };
  canvas.addEventListener('mousedown', (e) => {
    if (!active) return;
    if (paused) return resume();
    if (!locked()) requestLock();
    if (e.button === 1) {
      e.preventDefault();
      wheelDown(e.timeStamp);
      return;
    }
    if (wh.wheel.gear.open) {
      if (e.button === 0) gearPick(wh.wheel.gear.select());
      return;
    }
    if (wh.wheel.open) {
      const w = wh.world();
      const id = e.button === 0 && w ? wh.wheel.select(w) : null;
      if (id) command = id;
      return;
    }
    if (e.button === 0) edge.fire = true;
    if (e.button === 2) aimHeld = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) aimHeld = false;
    if (e.button === 1) wheelUp();
  });
  window.addEventListener(
    'wheel',
    (e) => {
      if (!active || paused || wh.wheel.open) return;
      wh.wheel.quick.scroll(Math.sign(e.deltaY));
    },
    { passive: true },
  );
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('mousemove', (e) => {
    if (!active || paused) return;
    if (wh.wheel.gear.open) return wh.wheel.gear.move(e.movementX, e.movementY);
    if (wh.wheel.open) return wh.wheel.move(e.movementX, e.movementY);
    const s = 0.0022 * sens();
    yaw -= e.movementX * s;
    pitch = clamp(pitch - e.movementY * s, -1.35, 1.35);
  });
  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.code === 'Tab') {
      e.preventDefault();
      showHelp = !showHelp;
      return;
    }
    if (e.code === 'Escape') {
      // Esc closes an open wheel first; otherwise it pauses (or, on the pause screen, resumes).
      if (e.repeat) return;
      // A browser may report the Esc that freed the mouse after the pause it caused: not a resume.
      if (paused) return performance.now() - pausedAt > 250 ? resume() : undefined;
      if (!wh.wheel.open && !wh.wheel.gear.open) return pause();
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.repeat || paused) return;
    if (e.code === 'KeyT' && !wh.wheel.gear.open) return wheelDown(e.timeStamp);
    if (e.code === 'KeyB' && !wh.wheel.open) return wh.wheel.gear.show();
    if (wh.wheel.gear.open) {
      const m = /^Digit([1-4])$/.exec(e.code);
      if (m) gearPick(wh.wheel.gear.select(Number(m[1]) - 1));
      if (e.code === 'Escape') wh.wheel.gear.close();
      return;
    }
    if (wh.wheel.open) {
      const w = wh.world();
      const m = /^Digit([1-8])$/.exec(e.code);
      if (m && w) {
        const id = wh.wheel.select(w, Number(m[1]) - 1);
        if (id) command = id;
      }
      if (e.code === 'Escape') wh.wheel.close();
      return;
    }
    if (e.code === 'Digit1') weapon = 1;
    if (e.code === 'Digit2') weapon = 2;
    if (e.code === 'Digit3') weapon = 0;
    if (e.code === 'KeyC' || e.code === 'ControlLeft') edge.crouch = true;
    if (e.code === 'KeyR') edge.reload = true;
    if (e.code === 'KeyL') {
      lDown = e.timeStamp;
      lHeld = true;
      sirenSent = false;
    }
    if (e.code === 'KeyF' || e.code === 'KeyH') edge.aid = true;
    if (e.code === 'KeyZ' || e.code === 'Enter') edge.clear = true;
    if (e.code === 'KeyG') edge.peek = true;
    if (e.code === 'KeyV') edge.kick = true;
    if (e.code === 'KeyZ' || e.code === 'KeyY') edge.answer = true;
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'KeyT' && active) wheelUp();
    if (e.code === 'KeyL' && active) lightUp();
    if (e.code === 'KeyB' && active && wh.wheel.gear.open) gearPick(wh.wheel.gear.release());
  });
  window.addEventListener('blur', () => {
    keys.clear();
    qHeld = false;
    lHeld = false;
    wh.wheel.close();
    wh.wheel.gear.close();
    aimHeld = false;
    if (active && lockGranted) markPaused();
  });

  return {
    get paused() {
      return paused;
    },
    get showHelp() {
      return showHelp;
    },
    set showHelp(v: boolean) {
      showHelp = v;
    },
    pause,
    resume,
    begin(startYaw: number) {
      active = true;
      paused = false;
      yaw = startYaw;
      pitch = 0;
      keys.clear();
      aimHeld = false;
      Object.keys(edge).forEach((k) => (edge[k as keyof typeof edge] = false));
      weapon = undefined;
      command = undefined;
      qHeld = false;
      wh.wheel.close();
      wh.wheel.gear.close();
      requestLock();
    },
    end() {
      active = false;
      paused = false;
      if (locked()) document.exitPointerLock();
    },
    /** Per frame: opens the wheel once Q has been held long enough. */
    tick(dt: number) {
      const w = wh.world();
      if (qHeld && !shown && performance.now() - qAt > HOLD_MS) {
        shown = true;
        wh.wheel.show();
      }
      if (lHeld && !sirenSent && performance.now() - lDown > SIREN_MS) {
        sirenSent = true;
        edge.siren = true;
      }
      if (w) wh.wheel.update(w, dt);
    },
    /** Recoil kick when the officer fires (the sim owns spread; the client owns where you look). */
    kick(dPitch: number, dYaw: number) {
      pitch = clamp(pitch + dPitch, -1.35, 1.35);
      yaw += dYaw;
    },
    /** Builds this tick's input and consumes one-shot presses. */
    build(): PlayerInput {
      const turn = 2.2 * DT * sens();
      if (keys.has('ArrowLeft')) yaw += turn;
      if (keys.has('ArrowRight')) yaw -= turn;
      if (keys.has('ArrowUp')) pitch = clamp(pitch + turn * 0.7, -1.35, 1.35);
      if (keys.has('ArrowDown')) pitch = clamp(pitch - turn * 0.7, -1.35, 1.35);
      const inp: PlayerInput = {
        move: {
          x: (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
          z: (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
        },
        yaw,
        pitch,
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        crouchToggle: edge.crouch,
        aim: aimHeld,
        fire: edge.fire,
        reload: edge.reload,
        flashlightToggle: edge.light,
        interact: keys.has('KeyF'),
        aid: edge.aid,
        clear: edge.clear,
        lean: (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0),
        peek: edge.peek,
        kick: edge.kick,
      };
      if (edge.siren) inp.siren = true;
      if (edge.answer) inp.answer = true;
      if (weapon !== undefined) inp.weapon = weapon;
      if (command) inp.command = command;
      Object.keys(edge).forEach((k) => (edge[k as keyof typeof edge] = false));
      weapon = undefined;
      command = undefined;
      return inp;
    },
  };
}
export type Input = ReturnType<typeof createInput>;
