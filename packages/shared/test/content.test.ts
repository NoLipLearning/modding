import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import level from '../../../content/levels/route9.json';
import incident from '../../../content/incidents/traffic-stop.json';
import ragdoll from '../../../content/physics/ragdoll.json';
import { buildCatalog, IncidentSchema, LevelSchema, RagdollStylesSchema } from '../src/index';

describe('content files', () => {
  test('route9 level parses and has the required points', () => {
    const parsed = LevelSchema.parse(level);
    for (const p of ['playerStart', 'driverSeat', 'driverStand', 'driverDoor']) {
      expect(parsed.points[p], p).toBeDefined();
    }
  });

  test('city-kit models in route9 name a model, and every building has player collision', () => {
    const parsed = LevelSchema.parse(level);
    const models = parsed.props.filter((p) => p.kind === 'model');
    expect(models.length).toBeGreaterThan(0);
    for (const m of models) expect(typeof m.params?.model, JSON.stringify(m.pos)).toBe('string');
    for (const b of models.filter((m) => String(m.params?.model).startsWith('Building_'))) {
      const covered = parsed.solids.some(
        (s) => b.pos.x >= s.minX && b.pos.x <= s.maxX && b.pos.z >= s.minZ && b.pos.z <= s.maxZ,
      );
      expect(covered, `solid for building at z=${b.pos.z}`).toBe(true);
    }
  });

  test('traffic-stop incident parses and intent odds sum to 1', () => {
    const parsed = IncidentSchema.parse(incident);
    const sum = parsed.intents.fight + parsed.intents.comply + parsed.intents.flee;
    expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
    expect(parsed.asHappened.intent).toBe('fight');
  });

  test("every incident has a finished intro narration in the department's name", () => {
    const dir = (name: string) => new URL(`../../../content/${name}/`, import.meta.url);
    const files = (name: string) =>
      readdirSync(dir(name))
        .filter((n) => n.endsWith('.json'))
        .map((f) => JSON.parse(readFileSync(new URL(f, dir(name)), 'utf8')) as unknown);
    // The catalog: every call, the ones the call generator builds from other calls included.
    for (const { id, intro } of buildCatalog(files('levels'), files('incidents')).incidents) {
      expect(intro, id).toMatch(/^Paid Leave Police Department\. Critical incident briefing\. \w/);
      expect(intro, id).not.toMatch(/\.\.\.|"/);
    }
  });

  test('a level missing playerStart is rejected', () => {
    const broken = JSON.parse(JSON.stringify(level)) as { points: Record<string, unknown> };
    delete broken.points.playerStart;
    expect(LevelSchema.safeParse(broken).success).toBe(false);
  });

  test('intent odds that do not sum to 1 are rejected', () => {
    const broken = JSON.parse(JSON.stringify(incident)) as { intents: { fight: number } };
    broken.intents.fight = 0.9;
    expect(IncidentSchema.safeParse(broken).success).toBe(false);
  });
  describe('ragdoll styles', () => {
    const styles = () => RagdollStylesSchema.parse(ragdoll);

    test('ragdoll.json parses', () => {
      expect(() => styles()).not.toThrow();
    });

    test('impulse and limitLoose strictly increase realistic < floppy < ridiculous', () => {
      const s = styles();
      expect(s.realistic.impulse).toBeLessThan(s.floppy.impulse);
      expect(s.floppy.impulse).toBeLessThan(s.ridiculous.impulse);
      expect(s.realistic.limitLoose).toBeLessThan(s.floppy.limitLoose);
      expect(s.floppy.limitLoose).toBeLessThan(s.ridiculous.limitLoose);
    });

    test('only ridiculous has reduced gravity', () => {
      const s = styles();
      expect(s.ridiculous.gravity).toBeLessThan(1);
      expect(s.realistic.gravity).toBeGreaterThanOrEqual(1);
    });

    test('every damping is in (0, 1)', () => {
      for (const st of Object.values(styles())) {
        expect(st.damping).toBeGreaterThan(0);
        expect(st.damping).toBeLessThan(1);
      }
    });

    test('a style missing maxSpeed is rejected', () => {
      const broken = JSON.parse(JSON.stringify(ragdoll)) as { floppy: Record<string, unknown> };
      delete broken.floppy.maxSpeed;
      expect(RagdollStylesSchema.safeParse(broken).success).toBe(false);
    });
  });
});
