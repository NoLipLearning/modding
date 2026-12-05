/**
 * Co-op on your own network (plan D5). The desktop app can run the co-op server itself; friends
 * on the same Wi-Fi join with one code that holds both where the host's computer is and the room.
 *
 * A network code is 7 letters and digits (the host's address on the network and its port) followed
 * by the usual 4-letter room code, written like `ABCD-EFG-WXYZ`.
 */

/** No I, O, 0 or 1: they are too easy to misread aloud. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** The first port the app tries; the code holds how far past it the server landed (0 to 3). */
export const LAN_PORT = 8787;
export const LAN_PORT_TRIES = 4;
const NET_LEN = 7;
const ROOM_LEN = 4;

export type LanHost = { ip: string; port: number };

/** The 7-character part for a host, or '' when the address or port can't be written as one. */
export function encodeLan(h: LanHost): string {
  const parts = h.ip.split('.').map(Number);
  const off = h.port - LAN_PORT;
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return '';
  if (!Number.isInteger(off) || off < 0 || off >= LAN_PORT_TRIES) return '';
  let v = (((parts[0]! * 256 + parts[1]!) * 256 + parts[2]!) * 256 + parts[3]!) * LAN_PORT_TRIES + off;
  let out = '';
  for (let i = 0; i < NET_LEN; i++) {
    out = LETTERS[v % 32]! + out;
    v = Math.floor(v / 32);
  }
  return out;
}

/** The host a 7-character part names, or null when it is not one. */
export function decodeLan(net: string): LanHost | null {
  if (net.length !== NET_LEN) return null;
  let v = 0;
  for (const ch of net) {
    const d = LETTERS.indexOf(ch);
    if (d < 0) return null;
    v = v * 32 + d;
  }
  const off = v % LAN_PORT_TRIES;
  let ip = Math.floor(v / LAN_PORT_TRIES);
  if (ip >= 2 ** 32) return null;
  const parts: number[] = [];
  for (let i = 0; i < 4; i++) {
    parts.unshift(ip % 256);
    ip = Math.floor(ip / 256);
  }
  return { ip: parts.join('.'), port: LAN_PORT + off };
}

/** How a network code is shown: `ABCD-EFG-WXYZ`. */
export function lanCode(h: LanHost, room: string): string {
  const net = encodeLan(h);
  return net ? `${net.slice(0, 4)}-${net.slice(4)}-${room.toUpperCase()}` : '';
}

/**
 * What the player typed into Join: a plain 4-letter room code (the online game), a network code
 * (a host on this network and its room), or neither. Dashes, spaces and letter case don't matter.
 */
export function readJoinCode(text: string): { room: string; host: LanHost | null } | null {
  const t = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (t.length === ROOM_LEN) return /^[A-Z]{4}$/.test(t) ? { room: t, host: null } : null;
  if (t.length !== NET_LEN + ROOM_LEN) return null;
  const host = decodeLan(t.slice(0, NET_LEN));
  const room = t.slice(NET_LEN);
  return host && /^[A-Z]{4}$/.test(room) ? { room, host } : null;
}

/** The co-op server address for a host on this network. */
export const lanWs = (h: LanHost): string => `ws://${h.ip}:${h.port}/ws`;
/** The page friends without the app can open in a browser to join `room`. */
export const lanPage = (h: LanHost, room: string): string => `http://${h.ip}:${h.port}/?room=${room}`;
