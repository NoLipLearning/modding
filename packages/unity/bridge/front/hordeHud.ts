import { officerName, type World } from '@ci/sim';
import { whichWorld } from './which';

/** The horde's own counter (Hud/HordeHud.cs). Undefined: no horde. */
export function hordeFacts(w: World | null) {
  const h = w?.horde;
  if (!h || !w) return undefined;
  const waves = w.events.filter((e) => e.type === 'hordeWave');
  const last = waves.at(-1);
  return {
    world: whichWorld(w),
    wave: h.wave,
    downed: h.downed,
    /** How often a wave came or was cleared, and the last time of it. */
    waves: waves.length,
    ...(last?.type === 'hordeWave' ? { last: { wave: last.wave, cleared: !!last.cleared } } : {}),
    officers: w.officers.map((o, i) => officerName(o, i)),
    ...(h.downedBy ? { downedBy: w.officers.map((_, i) => h.downedBy![i] ?? 0) } : {}),
    up: w.civilians.filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone').length,
    bodies: w.civilians.filter((c) => c.state === 'down').length,
  };
}
