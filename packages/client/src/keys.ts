/**
 * Rebindable keys. Each action has a default key (a KeyboardEvent.code); the player's own choices in
 * settings override it. A few actions keep a fixed second key (Enter for Code 4, Ctrl for crouch).
 */
export const ACTIONS = [
  ['forward', 'Move forward', 'KeyW'],
  ['back', 'Move back', 'KeyS'],
  ['left', 'Move left', 'KeyA'],
  ['right', 'Move right', 'KeyD'],
  ['sprint', 'Sprint', 'ShiftLeft'],
  ['crouch', 'Crouch', 'KeyC'],
  ['leanLeft', 'Lean left', 'KeyQ'],
  ['leanRight', 'Lean right', 'KeyE'],
  ['use', 'Use (doors, cuff, search)', 'KeyF'],
  ['peek', 'Peek door', 'KeyG'],
  ['kick', 'Kick door', 'KeyV'],
  ['talk', 'Talk (tap) / wheel (hold)', 'KeyT'],
  ['gear', 'Gear wheel (hold)', 'KeyB'],
  ['light', 'Flashlight (hold: siren)', 'KeyL'],
  ['reload', 'Reload', 'KeyR'],
  ['codeFour', 'Code 4, scene clear', 'KeyZ'],
  ['answer', 'Answer dispatch', 'KeyY'],
  ['notes', 'Notebook', 'KeyJ'],
  ['bandage', 'Medical: tap to render aid, hold to bandage yourself', 'KeyX'],
  ['longGun', 'Long gun (at the trunk: take, swap, put back)', 'KeyH'],
  ['carRadio', 'Car radio (in a patrol car)', 'KeyK'],
  ['horn', 'Car horn (in a car; heard by you)', 'KeyO'],
  ['shove', 'Shove (click with nothing drawn: punch)', 'KeyU'],
  ['mic', 'Mic mode: hold to talk (solo; on co-op calls N is the radio)', 'KeyN'],
] as const;

export type Action = (typeof ACTIONS)[number][0];
export type KeyMap = Record<Action, string>;

const EXTRA: Partial<Record<Action, readonly string[]>> = {
  codeFour: ['Enter'],
  crouch: ['ControlLeft'],
  sprint: ['ShiftRight'],
};
/** Keys the game uses for something fixed (pause, help, skip radio, wheel slots, co-op mic, the dev menu); not rebindable. */
export const RESERVED = new Set([
  'Escape',
  'Tab',
  'Space',
  'Enter',
  'Backspace',
  'Backquote',
  'KeyN',
  'KeyM',
  // The bug report, and the browser's own keys (reload, full screen, developer tools).
  'F5',
  'F8',
  'F11',
  'F12',
  'MetaLeft',
  'MetaRight',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `Digit${n}`),
]);

export const DEFAULT_KEYS = Object.fromEntries(ACTIONS.map(([a, , k]) => [a, k])) as KeyMap;

/** May the player bind `action` to `code`? Fixed keys are out, except an action's own default (the mic's N). */
export const canBind = (action: Action, code: string): boolean =>
  !RESERVED.has(code) || DEFAULT_KEYS[action] === code;

/** The full map: defaults with the player's choices on top (unknown actions ignored). */
export function resolveKeys(own: Partial<Record<string, string>>): KeyMap {
  const map = { ...DEFAULT_KEYS };
  for (const [a] of ACTIONS) {
    const k = own[a];
    if (k && !RESERVED.has(k)) map[a] = k;
  }
  return map;
}

/**
 * True when `code` triggers `action` in this map. A fixed second key gives way once the player
 * binds it to another action, so it never does two jobs.
 */
export function isKey(map: KeyMap, action: Action, code: string): boolean {
  if (map[action] === code) return true;
  if (map[action] !== DEFAULT_KEYS[action] || !EXTRA[action]?.includes(code)) return false;
  return !ACTIONS.some(([a]) => map[a] === code);
}

/**
 * Gives `action` the key `code`. If another action had that key, the two swap, so no key ever does
 * two jobs. Returns the new set of choices to save (only what differs from the defaults).
 */
export function rebind(
  own: Partial<Record<string, string>>,
  action: Action,
  code: string,
): Partial<Record<string, string>> {
  const map = resolveKeys(own);
  const other = ACTIONS.find(([a]) => a !== action && map[a] === code)?.[0];
  if (other) {
    // The key given up may be one only this action can have (the mic's N): the other one then gets
    // its own default if that is free, else the first letter nobody uses.
    const spare = [
      map[action],
      DEFAULT_KEYS[other],
      ...'PIOUQWERTYASDFGHJKLZXCVB'.split('').map((l) => `Key${l}`),
    ];
    map[other] = spare.find(
      (c) =>
        c !== code &&
        canBind(other, c) &&
        !ACTIONS.some(([a]) => a !== other && a !== action && map[a] === c),
    )!;
  }
  map[action] = code;
  const out: Partial<Record<string, string>> = {};
  for (const [a] of ACTIONS) if (map[a] !== DEFAULT_KEYS[a]) out[a] = map[a];
  return out;
}

/** A short name for a key code, for the screen: KeyW -> W, ShiftLeft -> Shift, Digit5 -> 5. */
export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  const named: Record<string, string> = {
    ShiftLeft: 'Shift',
    ShiftRight: 'Right Shift',
    ControlLeft: 'Ctrl',
    ControlRight: 'Right Ctrl',
    AltLeft: 'Alt',
    AltRight: 'Right Alt',
    Space: 'Space',
    Backquote: '`',
    CapsLock: 'Caps Lock',
  };
  return named[code] ?? code.replace(/^Arrow/, '').replace(/(Left|Right)$/, ' $1');
}
