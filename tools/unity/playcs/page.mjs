// The menus' page, for the buttons under the incident video: `node page.mjs`, once before `dotnet run -- traffic-stop 20 video`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { pageData } from '../../../packages/unity/build/page.mjs';
const out = new globalThis.URL('obj/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new globalThis.URL('page.json', out), JSON.stringify(pageData()));
