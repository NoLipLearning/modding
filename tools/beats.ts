/**
 * Beat sheet → incident template. Usage:
 *   npm run beats -- docs/beats/<call>.md          check the sheet, show the draft
 *   npm run beats -- docs/beats/<call>.md --write  save content/incidents/<id>.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseBeatSheet } from '../packages/shared/src/beatSheet';

const [file, ...flags] = process.argv.slice(2);
if (!file) {
  console.error('Usage: npm run beats -- docs/beats/<call>.md [--write]');
  process.exit(2);
}
const { incident, notes, errors } = parseBeatSheet(readFileSync(file, 'utf8'));
for (const n of notes) console.log(`note: ${n}`);
for (const e of errors) console.log(`error: ${e}`);
if (errors.length) {
  console.log(`\n${errors.length} problem(s) to fix in ${file}.`);
  process.exit(1);
}
const out = `content/incidents/${String(incident.id)}.json`;
if (flags.includes('--write')) {
  writeFileSync(out, `${JSON.stringify(incident, null, 2)}\n`);
  console.log(`\nSaved ${out}. It shows on the menu as mission ${String(incident.mission)}.`);
} else console.log(`\nThe draft is a valid incident. Run again with --write to save ${out}.`);
