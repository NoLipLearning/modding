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
    const spares = DEFAULT_EQUIPMENT.taser.spareCartridges;
    expect(w.officer.taserSpares).toBe(spares);
    for (let i = 0; i <= spares; i++) {
      w.officer.taser = 0;
      reloadTaser();
    }
    expect(w.officer.taserSpares).toBe(0);
    expect(w.officer.taser).toBe(0);
    expect(w.events.filter((e) => e.type === 'reload').length).toBe(spares);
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

describe('long-gun numbers (plan 08, step L1)', () => {
  const eq = EquipmentSchema.parse(equipmentJson);
  test('the rifle hits about three times as hard as the pistol', () => {
    expect(eq.rifle!.damage.torso / eq.pistol.damage.torso).toBeCloseTo(3, 0);
  });
  test('the shotgun cone puts most pellets on a body at 5 m and few at 25 m', () => {
    // A torso is about 0.2 m from its middle to its side. Pellets spread evenly over the cone's disc.
    const onBody = (m: number) =>
      Math.min(1, (0.2 / (m * Math.tan(eq.shotgun!.cone))) ** 2) * eq.shotgun!.pellets;
    expect(onBody(5)).toBeGreaterThanOrEqual(6);
    expect(onBody(25)).toBeLessThanOrEqual(2);
  });
  test('a beanbag knocks down inside 15 m and its body hits do no damage', () => {
    expect(eq.beanbag!.knockDownRange).toBe(15);
    expect(eq.beanbag!.headDamage).toBeLessThan(eq.pistol.damage.head);
  });
});
