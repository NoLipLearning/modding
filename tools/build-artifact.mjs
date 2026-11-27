// Turns packages/client/dist into artifact/: a page body (no <html>/<head>/<body> wrappers,
// which the claude.ai artifact host adds itself) plus the built asset files next to it.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'packages/client/dist';
const out = 'artifact';
if (!existsSync(join(dist, 'index.html'))) {
  console.error('Run `npm run build` first: packages/client/dist/index.html is missing.');
  process.exit(1);
}
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const head = html.match(/<head>([\s\S]*?)<\/head>/i)?.[1] ?? '';
const body = html.match(/<body>([\s\S]*?)<\/body>/i)?.[1] ?? '';
const keep = (head.match(/<title>[\s\S]*?<\/title>|<link[\s\S]*?>|<script[\s\S]*?<\/script>/gi) ?? [])
  .map((tag) => tag.replace(/\s+/g, ' '))
  .filter((tag) => !/rel="preconnect"/.test(tag));
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), `${keep.join('\n')}\n${body.trim()}\n`);
// Built scripts and styles, plus everything from public/ (voice clips, sound effects).
for (const entry of readdirSync(dist)) {
  if (entry === 'index.html' || entry === 'packs') continue;
  cpSync(join(dist, entry), join(out, entry), { recursive: true });
}
const files = existsSync(join(out, 'assets')) ? readdirSync(join(out, 'assets')) : [];
console.log(`artifact/index.html + ${files.length} asset file(s): ${files.join(', ')}`);
