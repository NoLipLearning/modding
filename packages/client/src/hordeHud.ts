import type { World } from '@ci/sim';
import type { SimEvent } from '@ci/shared';

/**
 * Plan 13, step 2: the horde arena's own little HUD ("Mandatory Overtime"): the wave, the floor
 * count and the best run on this computer. Never touches the career. `?hordeStats=1` adds the
 * stress counters (people up, bodies, graphics memory).
 */

const BEST_KEY = 'ci.hordeBest';
export type HordeBest = { wave: number; downed: number };

export function hordeBest(): HordeBest {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) ?? '') as HordeBest;
  } catch {
    return { wave: 0, downed: 0 };
  }
}

export function createHordeHud(stats: () => { geometries: number; textures: number } | null) {
  const el = document.createElement('div');
  el.id = 'hordeHud';
  el.style.cssText =
    'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:30;font:600 16px/1.3 sans-serif;' +
    'color:#ffd23f;text-shadow:0 2px 4px #000;text-align:center;pointer-events:none;display:none';
  document.body.append(el);
  const showStats = new URLSearchParams(location.search).has('hordeStats');
  let banner = '';
  let bannerUntil = 0;
  let seen = 0;
  let last: World | null = null;
  let bestWave = 0;
  let previous = '';
  const reset = () => {
    last = null;
    seen = 0;
    banner = '';
    bannerUntil = 0;
    previous = '';
    el.style.display = 'none';
  };
  const onEvent = (e: SimEvent, now: number) => {
    if (e.type !== 'hordeWave') return;
    banner = e.cleared
      ? `Wave ${e.wave} cleared. Hydrate. You are not being paid for this.`
      : `WAVE ${e.wave}`;
    bannerUntil = now + 3;
  };
  return {
    update(w: World | null, now: number) {
      const h = w?.horde;
      if (!h || !w) {
        if (last) reset();
        return;
      }
      if (w !== last) {
        reset();
        last = w;
        bestWave = hordeBest().wave;
        el.style.display = 'block';
      }
      for (; seen < w.events.length; seen++) onEvent(w.events[seen]!, now);
      const lines = [
        `MANDATORY OVERTIME · Wave ${h.wave} · Down ${h.downed} · Best: wave ${bestWave}`,
        now < bannerUntil ? `<span style="font-size:28px">${banner}</span>` : '',
      ];
      if (showStats) {
        const up = w.civilians.filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone').length;
        const bodies = w.civilians.filter((c) => c.state === 'down').length;
        const m = stats();
        lines.push(
          `<span style="font:12px monospace;color:#9f9">up ${up} · bodies ${bodies} · geometries ${m?.geometries ?? '?'} · textures ${m?.textures ?? '?'}</span>`,
        );
      }
      const html = lines.filter(Boolean).join('<br>');
      if (html !== previous) {
        el.innerHTML = html;
        previous = html;
      }
    },
    /** The run is over: keep the best and say how it went. */
    finish(w: World): string {
      reset();
      const h = w.horde!;
      const best = hordeBest();
      const better = h.wave > best.wave || (h.wave === best.wave && h.downed > best.downed);
      if (better) localStorage.setItem(BEST_KEY, JSON.stringify({ wave: h.wave, downed: h.downed }));
      return `Overtime over. Wave ${h.wave}, ${h.downed} on the floor.${better ? ' New personal best.' : ''} HR will be in touch.`;
    },
  };
}
