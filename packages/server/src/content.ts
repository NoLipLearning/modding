import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildCatalog,
  EquipmentSchema,
  RagdollStylesSchema,
  type Catalog,
  type Equipment,
  type RagdollStyle,
} from '@ci/shared';

/** The repository's content/ folder, next to packages/. */
export const CONTENT_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../../content');

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const folder = (name: string) =>
  readdirSync(join(CONTENT_DIR, name))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => readJson(join(CONTENT_DIR, name, f)));

export type Content = {
  catalog: Catalog;
  equipment: Equipment;
  ragdolls: Record<'realistic' | 'floppy' | 'ridiculous', RagdollStyle>;
};

/** Every level and incident, checked the same way the browser checks them. */
export function loadContent(): Content {
  return {
    catalog: buildCatalog(folder('levels'), folder('incidents')),
    equipment: EquipmentSchema.parse(readJson(join(CONTENT_DIR, 'equipment/default.json'))),
    ragdolls: RagdollStylesSchema.parse(readJson(join(CONTENT_DIR, 'physics/ragdoll.json'))),
  };
}
