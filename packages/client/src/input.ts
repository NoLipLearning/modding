import { clamp } from '@ci/shared';
import type { CommandId } from '@ci/shared';
import { DT, type PlayerInput, type Weapon } from '@ci/sim';

const COMMAND_KEYS: Record<string, CommandId> = { KeyQ: 'hands', KeyE: 'ground', KeyG: 'drop', KeyT: 'out' };

/**
 * Keyboard + mouse → PlayerInput, one per sim tick. Owns the look angles (yaw/pitch).
 * Works without pointer lock (embedded pages often refuse it): unlocked mouse movement and arrow keys still aim.
 */
export function createInput(canvas: HTMLCanvasElement, sens: () => number) {
  const keys = new Set<string>();
  let aimHeld = false;
  let yaw = Math.PI;
  let pitch = 0;
  let active = false;
  let paused = false;
  let lockGranted = false;
  let showHelp = true;
  const edge = { fire: false, crouch: false, reload: false, light: false, aid: false, clear: false };
  let weapon: Weapon | undefined;
  let command: CommandId | undefined;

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
    if (locked() && !active) {
      // A lock request can resolve after the call ended; never keep the mouse captured on menus.
      document.exitPointerLock();
      return;
    }
    if (locked()) lockGranted = true;
    else if (active && lockGranted) paused = true;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (!active) return;
    if (paused) {
      paused = false;
      requestLock();
      return;
    }
    if (!locked()) requestLock();
    if (e.button === 0) edge.fire = true;
    if (e.button === 2) aimHeld = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) aimHeld = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('mousemove', (e) => {
    if (!active || paused) return;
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
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.repeat || paused) return;
    const cmd = COMMAND_KEYS[e.code];
    if (cmd) command = cmd;
    if (e.code === 'Digit1') weapon = 1;
    if (e.code === 'Digit2') weapon = 2;
    if (e.code === 'Digit3') weapon = 0;
    if (e.code === 'KeyC') edge.crouch = true;
    if (e.code === 'KeyR') edge.reload = true;
    if (e.code === 'KeyF') edge.light = true;
    if (e.code === 'KeyH') edge.aid = true;
    if (e.code === 'Enter') edge.clear = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => {
    keys.clear();
    aimHeld = false;
    if (active && lockGranted) paused = true;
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
      requestLock();
    },
    end() {
      active = false;
      paused = false;
      if (locked()) document.exitPointerLock();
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
        interact: keys.has('KeyX'),
        aid: edge.aid,
        clear: edge.clear,
      };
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
