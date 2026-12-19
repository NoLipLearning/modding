import { expect, test, vi } from 'vitest';
import { createHordeHud } from '../src/hordeHud';
import type { World } from '@ci/sim';

test('a steady wave leaves the HUD alone and a new run drops the old banner', () => {
  let writes = 0;
  let html = '';
  const el = {
    style: {},
    set innerHTML(value: string) {
      writes++;
      html = value;
    },
  };
  const getItem = vi.fn(() => null);
  vi.stubGlobal('document', { createElement: () => el, body: { append() {} } });
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('localStorage', { getItem });
  try {
    const hud = createHordeHud(() => null);
    const world = {
      horde: { wave: 2, downed: 4 },
      civilians: [],
      officers: [{}],
      events: [{ type: 'hordeWave', wave: 2 }],
    } as unknown as World;
    for (let i = 0; i < 1800; i++) hud.update(world, i / 60);
    expect(writes).toBe(2);
    expect(getItem).toHaveBeenCalledTimes(1);
    world.horde!.downed++;
    hud.update(world, 31);
    expect(html).toContain('Down 5');
    hud.update({ ...world, events: [] }, 0);
    expect(html).not.toContain('WAVE 2');
    hud.update(null, 0);
    expect(el.style).toHaveProperty('display', 'none');
  } finally {
    vi.unstubAllGlobals();
  }
});
