// The browser game's own menu page for bridge/menus.ts: the screens out of index.html as a tree, and styles.css as a list of
// rules. Nothing is copied by hand, so a change there is a change here with the next build.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const client = resolve(here, '../../client');
const need = createRequire(resolve(here, '../../../x.js'));
const postcss = need('postcss');

const EMPTY = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'source', 'wbr']);
const SIGNS = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0', middot: '·', hellip: '…', mdash: '—', ndash: '–', times: '×', rarr: '→', larr: '←', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' }; // prettier-ignore
const text = (s) =>
  s.replace(/&(#x?)?(\w+);/g, (all, n, w) => {
    if (n) return String.fromCodePoint(parseInt(w, n === '#x' ? 16 : 10));
    if (!(w in SIGNS)) throw new Error(`index.html has a sign nobody told page.mjs about: ${all}`);
    return SIGNS[w];
  });
/** A page as [tag, attributes, what is inside]. */
export function tree(html) {
  const top = ['', {}, []];
  const open = [top];
  const piece = /<!--[^]*?-->|<!doctype[^>]*>|<(script|style)\b[^]*?<\/\1\s*>|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[\w:@-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|[^<]+/gi; // prettier-ignore
  let at = 0;
  for (const m of html.matchAll(piece)) {
    if (m.index !== at) throw new Error(`index.html: cannot read ${html.slice(at, at + 60)}`);
    at += m[0].length;
    const [all, , end, tag, attrs, closed] = m;
    if (end) {
      if (open.at(-1)[0] !== end) throw new Error(`index.html: </${end}> closes <${open.at(-1)[0]}>`);
      open.pop();
    } else if (tag) {
      const is = {};
      for (const [, k, a, b, c] of attrs.matchAll(/([\w:@-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))
        is[k] = text(a ?? b ?? c ?? '');
      const e = [tag, is, []];
      open.at(-1)[2].push(e);
      if (!closed && !EMPTY.has(tag)) open.push(e);
    } else if (all[0] !== '<') open.at(-1)[2].push(text(all));
  }
  if (at !== html.length || open.length > 1) throw new Error(`index.html ends inside <${open.at(-1)[0]}>`);
  return top[2];
}
function find(nodes, is) {
  for (const n of nodes) {
    if (typeof n === 'string') continue;
    const f = is(n) ? n : find(n[2], is);
    if (f) return f;
  }
  return null;
}
/** A style sheet as [selectors, @media, [name, value, !important]]. */
export function rules(css) {
  const out = [];
  postcss.parse(css).walkRules((r) => {
    const over = [];
    for (let p = r.parent; p.type !== 'root'; p = p.parent) over.push(p);
    if (over.some((p) => p.name !== 'media')) return; // the steps of an animation, or something newer
    out.push([
      r.selector,
      over.map((p) => p.params).join(' and '),
      r.nodes
        .filter((d) => d.type === 'decl')
        .map((d) => [d.prop, d.value.replace(/\s+/g, ' '), !!d.important]),
    ]);
  });
  return out;
}

/** `import { html, sheets } from 'the-page'`. */
export const thePage = (screens) => ({
  name: 'the-page',
  setup(b) {
    b.onResolve({ filter: /^the-page$/ }, () => ({ path: 'the-page', namespace: 'page' }));
    b.onLoad({ filter: /./, namespace: 'page' }, () => {
      const all = tree(readFileSync(`${client}/index.html`, 'utf8'));
      const menu = find(all, (e) => e[1].id === 'menu');
      const some = screens.map((s) => {
        const e = find(menu[2], (e) => e[1]['data-screen'] === s);
        if (!e) throw new Error(`index.html has no ${s} screen`);
        return e;
      });
      // What the title screen's button says is written by the lobby, too.
      const html = [
        [menu[0], menu[1], some],
        ['span', { id: 'coopNavNote', hidden: '' }, []],
      ];
      const read = (f) => rules(readFileSync(f, 'utf8'));
      const sheets = [
        read(`${here}/../bridge/ui/browser.css`),
        read(`${client}/src/ui/styles.css`),
        read(`${here}/../bridge/ui/menus.css`),
      ];
      return {
        contents: `export const html = ${JSON.stringify(html)}, sheets = ${JSON.stringify(sheets)};`,
        loader: 'js',
      };
    });
  },
});
