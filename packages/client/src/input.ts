import { clamp } from '@ci/shared';
import {
  DT,
  gunsIn,
  isAsk,
  nextTrunkGun,
  trunkCar,
  type LineId,
  type LongGunId,
  type PlayerInput,
  type Weapon,
} from '@ci/sim';

import type { World } from '@ci/sim';
import type { Wheel } from './hud/wheel';
import type { GearPick } from './hud/gear';
import { longGunUnlocked, pepperUnlocked } from './cosmetics';
import { isKey, type Action, type KeyMap } from './keys';

/** Player choices that change how input is read (settings: keys, invert look, aim toggle). */
export type InputPrefs = { keys: KeyMap; invertY: boolean; aimToggle: boolean };

/** Holding Q (or the middle mouse button) longer than this opens the wheel; a shorter tap says the chosen quick line. */
const HOLD_MS = 180;
/** Held this long and let go without touching the wheel: the line is said firmly. */
const FIRM_MS = 350;
/** Hold L this long for the siren. */
const SIREN_MS = 500;

export type WheelHooks = {
  wheel: Wheel;
  world: () => World | null;
  /** What a tap of Q says: the line chosen under the crosshair. */
  smart: () => LineId | null;
  /** Space: skip the dispatch radio line being spoken (true when one was skipped). */
  skip: () => boolean;
};

/**
 * Keyboard + mouse → PlayerInput, one per sim tick. Owns the look angles (yaw/pitch).
 * Works without pointer lock (embedded pages often refuse it): unlocked mouse movement and arrow keys still aim.
 */
export function createInput(
  canvas: HTMLCanvasElement,
  sens: () => number,
  wh: WheelHooks,
  prefs: () => InputPrefs,
) {
  const is = (a: Action, code: string) => isKey(prefs().keys, a, code);
  /** Is any key for this action held down? */
  const held = (a: Action) => {
    for (const k of keys) if (is(a, k)) return true;
    return false;
  };
  const keys = new Set<string>();
  /** Space is down and was not used to skip a radio line. */
  let jumpHeld = false;
  let aimHeld = false;
  let yaw = Math.PI;
  let pitch = 0;
  let active = false;
  let paused = false;
  let pausedAt = 0;
  let lockGranted = false;
  let showHelp = true;
  let showNotes = false;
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
    carRadio: false,
  };
  /** O: the car horn. Client-only (not in the sim input), so it never touches co-op sync. */
  let hornPressed = false;
  let weapon: Weapon | undefined;
  let trunkGun: LongGunId | 'return' | undefined;
  let command: LineId | undefined;
  let spoken: LineId | undefined;
  let qHeld = false;
  let qAt = 0;

  let shown = false;
  /** The line going out was held a moment longer (said firmly). */
  let firm = false;
  /** Applies a gear-wheel pick: draw a weapon, holster, or switch the flashlight. */
  const gearPick = (p: GearPick | null) => {
    if (!p) return;
    if ('light' in p) edge.light = true;
    else if (p.weapon === 4) gearLongGun();
    else if (p.weapon !== 3 || pepperUnlocked()) weapon = p.weapon;
  };
  /** H: at a patrol car's trunk, take, swap or put back a long gun; anywhere else, draw or sling it. */
  const longGunKey = () => {
    const w = wh.world();
    if (!w) return;
    const o = w.officer;
    const car = trunkCar(w, o);
    if (car) {
      const ids = gunsIn(car, w.equipment).map((g) => g.id);
      trunkGun = nextTrunkGun(o.longGun?.id, ids, longGunUnlocked) ?? undefined;
    } else if (o.longGun) weapon = o.weapon === 4 ? 0 : 4;
  };
  /** The gear wheel's long-gun slice: at the trunk with none carried it takes one; otherwise it draws yours. */
  const gearLongGun = () => {
    const w = wh.world();
    if (!w) return;
    if (!w.officer.longGun) longGunKey();
    else weapon = 4;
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
   * without touching it (on a slow machine a frame can open the wheel during a tap); held a
   * moment longer than that, the same line is said firmly.
   * Moving the cursor and releasing in the centre cancels; a slice already picked with a
   * click or number key closed the wheel, and nothing more is issued.
   */
  const wheelUp = (at: number) => {
    if (!qHeld) return;
    qHeld = false;
    const w = wh.world();
    if (!w) return wh.wheel.close();
    let id: LineId | null = null;
    if (!shown || (wh.wheel.open && !wh.wheel.touched && wh.wheel.hover === null)) {
      wh.wheel.close();
      id = wh.smart();
      // Timed from the key going down to the key coming up as the browser stamped them, so a slow
      // frame in between cannot turn a tap into a firm order.
      firm = shown && at - qAt >= FIRM_MS;
    } else if (wh.wheel.open) id = wh.wheel.release(w);
    if (id) command = id;
  };

  const markPaused = () => {
    paused = true;
    pausedAt = performance.now();
  };
  const locked = () => document.pointerLockElement === canvas;
  /**
   * While a lock request is out (at most this long) and just after it is granted, the mouse does not turn the
   * view: catching it jumps the cursor from the Play button to the middle of the picture, told before or after
   * the lock depending on the machine, and the shift then started looking at the floor. If the lock is refused
   * (an embedded page) the mouse aims freely again at once.
   * Counted in drawn pictures' time, not by the clock: a slow computer spends seconds building the shift before
   * its first picture, and a mouse moved meanwhile left the officer looking at the ceiling.
   */
  const LOCK_WAIT = 0.25;
  const CAUGHT_WAIT = 0.1;
  let lockWait = 0;
  const lockRefused = () => (lockWait = 0);
  document.addEventListener('pointerlockerror', lockRefused);
  const requestLock = () => {
    lockWait = LOCK_WAIT;
    try {
      const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(lockRefused);
    } catch {
      lockRefused(); /* blocked here: keep playing unlocked */
    }
  };
  document.addEventListener('pointerlockchange', () => {
    if (locked() && (!active || paused)) {
      // A lock request can resolve after the call ended or after Esc paused it; never keep the
      // mouse captured on a menu, or the pause screen's buttons can't be clicked.
      document.exitPointerLock();
      return;
    }
    if (locked()) {
      lockGranted = true;
      lockWait = Math.max(lockWait, CAUGHT_WAIT);
    } else if (active && lockGranted) markPaused();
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
    if (e.button === 2) aimHeld = prefs().aimToggle ? !aimHeld : true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2 && !prefs().aimToggle) aimHeld = false;
    if (e.button === 1) wheelUp(e.timeStamp);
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
    if (lockWait > 0) return;
    if (wh.wheel.gear.open) return wh.wheel.gear.move(e.movementX, e.movementY);
    if (wh.wheel.open) return wh.wheel.move(e.movementX, e.movementY);
    const s = 0.0022 * sens();
    yaw -= e.movementX * s;
    pitch = clamp(pitch - e.movementY * s * (prefs().invertY ? -1 : 1), -1.35, 1.35);
  });
  window.addEventListener('keydown', (e) => {
    if (!active) return;
    // Typing in a text box (the pause screen's bug report) is not playing.
    if ((e.target as HTMLElement | null)?.closest?.('input, textarea')) return;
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
    // Space jumps; standing still while dispatch talks, it skips the radio line instead.
    if (e.code === 'Space') {
      // (At the wheel of a moving car it is the handbrake, whatever is on the radio.)
      const w = wh.world();
      const rolling =
        !!w?.officer.seated &&
        w.cars.some(
          (c) =>
            Math.abs(c.speed) > 2 && Math.hypot(c.pos.x - w.officer.pos.x, c.pos.z - w.officer.pos.z) < 2,
        );
      const still = !rolling && !['forward', 'back', 'left', 'right'].some((a) => held(a as Action));
      jumpHeld = !(still && wh.skip());
      return;
    }
    if (is('talk', e.code) && !wh.wheel.gear.open) return wheelDown(e.timeStamp);
    if (is('gear', e.code) && !wh.wheel.open) return wh.wheel.gear.show();
    if (wh.wheel.gear.open) {
      const m = /^Digit([1-6])$/.exec(e.code);
      if (m) gearPick(wh.wheel.gear.select(Number(m[1]) - 1));
      if (e.code === 'Escape') wh.wheel.gear.close();
      return;
    }
    if (wh.wheel.open) {
      const w = wh.world();
      const m = /^Digit([1-9])$/.exec(e.code);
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
    if (e.code === 'Digit4' && pepperUnlocked()) weapon = 3;
    if (e.code === 'Digit5') weapon = 4;
    if (is('longGun', e.code) && !e.repeat) longGunKey();
    if (is('crouch', e.code)) edge.crouch = true;
    if (is('reload', e.code)) edge.reload = true;
    if (is('light', e.code)) {
      lDown = e.timeStamp;
      lHeld = true;
      sirenSent = false;
    }
    // Eric (Dec 18): render aid has its own key, the medical one (tap: aid them, hold: bandage yourself).
    // It used to fire on the use key too, so cuffing a bleeding suspect also patched him up.
    if (is('bandage', e.code) && !e.repeat) edge.aid = true;
    if (is('codeFour', e.code)) edge.clear = true;
    if (is('peek', e.code)) edge.peek = true;
    if (is('kick', e.code)) edge.kick = true;
    if (is('answer', e.code)) edge.answer = true;
    if (is('carRadio', e.code) && !e.repeat) edge.carRadio = true;
    if (is('horn', e.code) && !e.repeat) hornPressed = true;
    if (is('notes', e.code) && !e.repeat) {
      showNotes = !showNotes;
      // The notebook sits where the help list does: opening it puts the list away.
      if (showNotes) showHelp = false;
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space') jumpHeld = false;
    if (is('talk', e.code) && active) wheelUp(e.timeStamp);
    if (is('light', e.code) && active) lightUp();
    if (is('gear', e.code) && active && wh.wheel.gear.open) gearPick(wh.wheel.gear.release());
  });
  window.addEventListener('blur', () => {
    keys.clear();
    jumpHeld = false;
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
    get showNotes() {
      return showNotes;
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
      trunkGun = undefined;
      spoken = undefined;
      command = undefined;
      // Keys still down when the last call ended: their release was not heard here.
      jumpHeld = false;
      lHeld = false;
      hornPressed = false;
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
      // One slow picture counts as a short one.
      lockWait -= Math.min(dt, 0.05);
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
    /** True once per press of the horn key. */
    takeHorn(): boolean {
      const h = hornPressed;
      hornPressed = false;
      return h;
    },
    /** Recoil kick when the officer fires (the sim owns spread; the client owns where you look). */
    kick(dPitch: number, dYaw: number) {
      pitch = clamp(pitch + dPitch, -1.35, 1.35);
      yaw += dYaw;
    },
    /** Turns the view to a heading the sim chose (getting into a car faces the windshield). */
    face(newYaw: number, newPitch = 0) {
      yaw = newYaw;
      pitch = newPitch;
    },
    /** A line said out loud (voice control): goes out with the next tick, like a wheel pick. */
    say(id: LineId, spokenAlready = false): void {
      if (!command && spokenAlready) spoken = id;
      command ??= id;
    },
    /** Answers the radio (voice control: "copy", "en route"). */
    answerRadio(): void {
      edge.answer = true;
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
          x: (held('right') ? 1 : 0) - (held('left') ? 1 : 0),
          z: (held('forward') ? 1 : 0) - (held('back') ? 1 : 0),
        },
        yaw,
        pitch,
        sprint: held('sprint'),
        crouchToggle: edge.crouch,
        aim: aimHeld,
        fire: edge.fire,
        reload: edge.reload,
        flashlightToggle: edge.light,
        interact: held('use'),
        aid: edge.aid,
        clear: edge.clear,
        lean: (held('leanRight') ? 1 : 0) - (held('leanLeft') ? 1 : 0),
        peek: edge.peek,
        kick: edge.kick,
      };
      if (held('bandage')) inp.bandage = true;
      if (held('shove')) inp.shove = true;
      if (jumpHeld) inp.jump = true;
      if (showNotes) inp.notes = true;
      // Held Backspace: the ride-along does its current step for you.
      if (keys.has('Backspace')) inp.skipStep = true;
      if (edge.siren) inp.siren = true;
      if (edge.answer) inp.answer = true;
      if (edge.carRadio) inp.carRadio = true;
      if (weapon !== undefined) inp.weapon = weapon;
      if (trunkGun) inp.trunkGun = trunkGun;
      // A story line goes out as a question; anything else is an order.
      if (command && isAsk(command)) inp.ask = command.slice(4);
      else if (command) inp.command = command;
      if (inp.ask && spoken === command) inp.spokenAsk = true;
      if (command && firm) inp.firm = true;
      firm = false;
      Object.keys(edge).forEach((k) => (edge[k as keyof typeof edge] = false));
      weapon = undefined;
      trunkGun = undefined;
      spoken = undefined;
      command = undefined;
      return inp;
    },
  };
}
export type Input = ReturnType<typeof createInput>;
