import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYS, isKey, keyLabel, rebind, resolveKeys } from '../src/keys';
import { withKeys } from '../src/hud/hud';

describe('keys', () => {
  it('answering dispatch and Code 4 are different keys by default', () => {
    expect(DEFAULT_KEYS.answer).not.toBe(DEFAULT_KEYS.codeFour);
  });
  it('a rebind that takes another action key swaps the two', () => {
    const own = rebind({}, 'crouch', 'KeyQ');
    const map = resolveKeys(own);
    expect(map.crouch).toBe('KeyQ');
    expect(map.leanLeft).toBe('KeyC');
  });
  it('keeps only what differs from the defaults, and ignores reserved or unknown keys', () => {
    expect(rebind({}, 'reload', 'KeyR')).toEqual({});
    expect(resolveKeys({ reload: 'Escape', nonsense: 'KeyP' }).reload).toBe('KeyR');
  });
  it('Space skips the radio and cannot be bound to anything else', () => {
    expect(resolveKeys({ crouch: 'Space' }).crouch).toBe(DEFAULT_KEYS.crouch);
  });
  it('default extras (Enter for Code 4) only apply while the default key is kept', () => {
    expect(isKey(DEFAULT_KEYS, 'codeFour', 'Enter')).toBe(true);
    const moved = resolveKeys({ codeFour: 'KeyX' });
    expect(isKey(moved, 'codeFour', 'Enter')).toBe(false);
    expect(isKey(moved, 'codeFour', 'KeyX')).toBe(true);
  });
  it('a default extra gives way when the player binds that key to something else', () => {
    const map = resolveKeys({ use: 'ControlLeft' });
    expect(isKey(map, 'use', 'ControlLeft')).toBe(true);
    expect(isKey(map, 'crouch', 'ControlLeft')).toBe(false);
    expect(isKey(map, 'crouch', 'KeyC')).toBe(true);
  });
  it('labels and prompts show the player keys', () => {
    expect(keyLabel('ShiftLeft')).toBe('Shift');
    const map = resolveKeys({ use: 'KeyX', kick: 'KeyK' });
    expect(withKeys('F  Open door   G  Peek   V  Kick', map)).toBe('X  Open door   G  Peek   K  Kick');
    expect(withKeys('Hold F to handcuff', map)).toBe('Hold X to handcuff');
  });
});
