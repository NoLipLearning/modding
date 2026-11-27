import { describe, expect, test } from 'vitest';
import { EquipmentSchema } from '@ci/shared';
import equipmentJson from '../../../content/equipment/default.json';
import { DEFAULT_EQUIPMENT, emptyInput, step } from '../src/index';
import { aimAndFire, driverReady, makeWorld, run } from './helpers';

describe('equipment data', () => {
  test('the sim defaults equal content/equipment/default.json', () => {
    expect(EquipmentSchema.parse(equipmentJson)).toEqual(DEFAULT_EQUIPMENT);
  });

  test('magazine size and spare mags come from the data', () => {
    const eq = JSON.parse(JSON.stringify(DEFAULT_EQUIPMENT)) as typeof DEFAULT_EQUIPMENT;
    eq.pistol.magSize = 6;
    eq.pistol.mags = 1;
    const w = makeWorld({ equipment: eq });
    expect(w.officer.ammo).toBe(6);
    w.officer.weapon = 1;
    w.officer.ammo = 0;
    step(w, { ...emptyInput(w), reload: true });
    run(w, 2);
    expect(w.officer.ammo).toBe(6);
    expect(w.officer.mags).toBe(0);
    w.officer.ammo = 0;
    step(w, { ...emptyInput(w), reload: true });
    run(w, 2);
    expect(w.officer.ammo).toBe(0);
  });

  test('taser cartridges run out after the spares are used', () => {
    const w = makeWorld();
    const reloadTaser = () => {
      step(w, { ...emptyInput(w), weapon: 2, reload: true });
      run(w, 2.2, { weapon: 2 });
    };
    expect(w.officer.taserSpares).toBe(2);
    for (let i = 0; i < 3; i++) {
      w.officer.taser = 0;
      reloadTaser();
    }
    expect(w.officer.taserSpares).toBe(0);
    expect(w.officer.taser).toBe(0);
    expect(w.events.filter((e) => e.type === 'reload').length).toBe(2);
  });

  test('damage per zone comes from the data', () => {
    const eq = JSON.parse(JSON.stringify(DEFAULT_EQUIPMENT)) as typeof DEFAULT_EQUIPMENT;
    eq.pistol.damage.torso = 1;
    const w = driverReady('fight', 'armed', { equipment: eq });
    const hp0 = w.driver.hp;
    aimAndFire(w);
    const hit = w.events.find((e) => e.type === 'shot' && e.by === 'officer');
    if (hit?.type === 'shot' && hit.hit?.kind === 'driver' && hit.hit.zone === 'torso')
      expect(hp0 - w.driver.hp).toBe(1);
  });

  test('a call starts holstered, and raising your hands draws the pistol', () => {
    const w = makeWorld();
    expect(w.officer.weapon).toBe(0);
    step(w, { ...emptyInput(w), aim: true });
    expect(w.officer.weapon).toBe(1);
    step(w, { ...emptyInput(w), weapon: 2 });
    step(w, { ...emptyInput(w), aim: true });
    expect(w.officer.weapon).toBe(2);
  });
});
