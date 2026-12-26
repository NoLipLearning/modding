import type { MissionPick } from '@ci/sim';

/** Your seat in a co-op room, kept in this browser tab so that a page reload can take it back.
 *  `lobby`: you were in the room's lobby, not on a call. */
export type SavedSeat = {
  code: string;
  name: string;
  key: string;
  lobby: boolean;
  at: number;
  /** What the room plays and who is in it, host first: enough to open it again after a server restart. */
  mission?: MissionPick;
  names?: string[];
};

const KEY = 'plpd.seat';
/** As long as the server keeps an empty room (EMPTY_TICKS in the server's room.ts). */
export const SEAT_MS = 10 * 60 * 1000;

// Some pages (a private window, a sandboxed frame) have no storage: then a reload starts afresh.
const store = (): Storage | null => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
};

export function saveSeat(seat: Omit<SavedSeat, 'at'>, now = Date.now()): void {
  try {
    store()?.setItem(KEY, JSON.stringify({ ...seat, at: now }));
  } catch {
    // Full or refused: nothing to do about it.
  }
}

export function clearSeat(): void {
  try {
    store()?.removeItem(KEY);
  } catch {
    // As above.
  }
}

export function savedSeat(now = Date.now()): SavedSeat | null {
  try {
    const s = JSON.parse(store()?.getItem(KEY) ?? 'null') as SavedSeat | null;
    return s?.code && s.name && s.key && now - s.at < SEAT_MS ? s : null;
  } catch {
    return null;
  }
}

/** A secret for one seat (`crypto.randomUUID` is missing on plain http pages, such as a Wi-Fi game). */
export function newKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
}

/** The same seat for a tab opened later: you left, or closed this one. Only one tab ever gets it. */
const LEFT = 'plpd.seatLeft';
const shared = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

/** You are leaving (the button, or the tab closes): typing the same name again finds your officer. */
export function keepForLater(seat: Omit<SavedSeat, 'at'> | null = savedSeat(), now = Date.now()): void {
  if (!seat?.code || !seat.name || !seat.key) return;
  try {
    shared()?.setItem(LEFT, JSON.stringify({ ...seat, at: now }));
  } catch {
    // Full or refused: they get a new officer.
  }
}

/** The secret of the seat left in room `code` under `name` ("Officer" may have been "Officer 2" there), once. */
export function takeLeft(code: string, name: string, now = Date.now()): string | null {
  try {
    const s = JSON.parse(shared()?.getItem(LEFT) ?? 'null') as SavedSeat | null;
    if (!s || s.code !== code || now - s.at >= SEAT_MS) return null;
    if (s.name !== name && !(s.name.startsWith(`${name} `) && /^\d+$/.test(s.name.slice(name.length + 1))))
      return null;
    shared()?.removeItem(LEFT);
    return s.key;
  } catch {
    return null;
  }
}
