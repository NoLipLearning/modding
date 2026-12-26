import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildCatalog,
  EquipmentSchema,
  RagdollStylesSchema,
  type Catalog,
  type Equipment,
  type Incident,
  type RagdollStyle,
} from '@ci/shared';

/** The repository's content/ folder, next to packages/. */
export const CONTENT_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../../content');

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const folder = (dir: string, name: string) =>
  readdirSync(join(dir, name))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => readJson(join(dir, name, f)));

export type Content = {
  catalog: Catalog;
  /** The Real Calls (content/real): a room can play one, but no patrol shift or call list picks one up. */
  real: readonly Incident[];
  equipment: Equipment;
  ragdolls: Record<'realistic' | 'floppy' | 'ridiculous', RagdollStyle>;
};

/**
 * Every level and incident, checked the same way the browser checks them. `dir` is the content
 * folder; the desktop app passes its own copy (plan D5).
 */
export function loadContent(dir: string = CONTENT_DIR): Content {
  return {
    catalog: buildCatalog(folder(dir, 'levels'), folder(dir, 'incidents')),
    real: buildCatalog(folder(dir, 'levels'), folder(dir, 'real')).incidents,
    equipment: EquipmentSchema.parse(readJson(join(dir, 'equipment/default.json'))),
    ragdolls: RagdollStylesSchema.parse(readJson(join(dir, 'physics/ragdoll.json'))),
  };
}
