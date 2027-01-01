// What is different when the browser game's own files are bundled for Unity: three swaps, everything else is as it stands.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));

/** content.ts, unchanged: Vite's `import.meta.glob` becomes the list of files Vite would put there. */
export const content = {
  name: 'content',
  setup(b) {
    b.onLoad({ filter: /[\\/]client[\\/]src[\\/]content\.ts$/ }, ({ path }) => {
      const files = [];
      const text = readFileSync(path, 'utf8').replace(
        /import\.meta\.glob<unknown>\(\s*'([^'*]+)\*\.json',\s*\{[^}]*\}\s*\)/g,
        (_, dir) =>
          `{${readdirSync(resolve(dirname(path), dir))
            .filter((f) => f.endsWith('.json'))
            .sort()
            .map((f) => `${JSON.stringify(dir + f)}: file${files.push(dir + f)}`)
            .join()}}`,
      );
      if (!files.length || text.includes('import.meta.glob'))
        throw new Error('content.ts asks for its files in a new way');
      return {
        // As one string each: an engine reads that faster than the same thing written out as code.
        contents:
          files
            .map((f, i) => {
              const all = JSON.stringify(JSON.parse(readFileSync(resolve(dirname(path), f), 'utf8')));
              return `const file${i + 1} = JSON.parse(${JSON.stringify(all)});`;
            })
            .join('\n') + text,
        loader: 'ts',
        resolveDir: dirname(path),
      };
    });
  },
};
/** The buttons under the incident video are a web page's in the browser; here they are painted (bridge/videoBar.ts). */
export const bar = {
  name: 'bar',
  setup(b) {
    b.onResolve({ filter: /\/ui\/videoControls$/ }, ({ importer }) =>
      /[\\/]video[\\/]player\.ts$/.test(importer)
        ? { path: resolve(here, '../bridge/videoBar.ts') }
        : undefined,
    );
  },
};
/** In the whole game they are a web page's, or part of the page in C# (bridge/front/videoControls.ts). */
export const controls = {
  name: 'controls',
  setup(b) {
    b.onResolve({ filter: /\/ui\/videoControls$/ }, ({ importer }) =>
      /[\\/]video[\\/]player\.ts$/.test(importer)
        ? { path: resolve(here, '../bridge/front/videoControls.ts') }
        : undefined,
    );
  },
};
/** A call's display goes to C# when Unity has one there: bridge/front/display.ts is between play.ts and the old one. */
export const display = {
  name: 'display',
  setup(b) {
    b.onResolve({ filter: /^\.\/hud\/(hud|draw)$/ }, ({ importer, path }) =>
      importer
        .replaceAll('\\', '/')
        .endsWith(path === './hud/hud' ? '/client/src/play.ts' : '/client/src/app.ts')
        ? { path: resolve(here, '../bridge/front/display.ts') }
        : undefined,
    );
  },
};
/**
 * carGlass.ts lists the cars standing about afresh for every line of sight, hundreds of times a picture. The rules stay as they
 * are; here the last list is handed out again for as long as nothing it was made of has changed.
 */
export const cars = {
  name: 'cars',
  setup(b) {
    b.onLoad({ filter: /[\\/]sim[\\/]src[\\/]carGlass\.ts$/ }, ({ path }) => {
      const text = readFileSync(path, 'utf8');
      const mine = 'function carsNow(world: Place, boxes: readonly Box[])';
      if (text.split(mine).length !== 2) throw new Error('carGlass.ts lists its cars in a new way');
      return {
        contents: `${text.replace(mine, 'function carsAfresh(world: Place, boxes: readonly Box[])')}
let kept: ReturnType<typeof carsAfresh> | null = null;
let of: unknown[] = [];
const seen: unknown[] = [];
let standing: { of: unknown; n: number; props: Place['level']['props'] } | null = null;
function carsNow(world: Place, boxes: readonly Box[]) {
  const all = world.level.props;
  if (standing?.of !== all || standing.n !== all.length)
    standing = { of: all, n: all.length, props: all.filter((p) => p.kind === 'car') };
  seen.length = 0;
  seen.push(world.level, all, all.length, boxes, boxes.length);
  for (const p of standing.props) seen.push(p, p.pos.x, p.pos.y, p.pos.z, p.rotY, p.params);
  for (const v of world.cars)
    seen.push(v, v.id, v.pos.x, v.pos.y, v.pos.z, v.yaw, v.color, v.suv, v.police, v.ambulance, v.engine, v.hirail);
  if (!kept || of.length !== seen.length || seen.some((x, i) => x !== of[i])) {
    of = seen.slice();
    kept = carsAfresh(world, boxes);
  }
  return kept;
}
`,
        loader: 'ts',
        resolveDir: dirname(path),
      };
    });
  },
};
/** The still part of a place is drawn from C#: bridge/town.ts stands before render/levelView.ts. */
export const town = {
  name: 'town',
  setup(b) {
    b.onResolve({ filter: /[\\/]levelView$/ }, ({ importer }) =>
      /[\\/]client[\\/]src[\\/]views\.ts$/.test(importer)
        ? { path: resolve(here, '../bridge/town.ts') }
        : undefined,
    );
  },
};
