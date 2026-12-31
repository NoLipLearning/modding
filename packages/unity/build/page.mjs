// The browser game's own menu page for bridge/game.ts: the screens out of index.html as a tree, and styles.css as a list of
// rules. Nothing is copied by hand, so a change there is a change here with the next build.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { page } from './said.mjs';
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
/** A style sheet as [selectors, @media, [name, value, !important]]; of an animation, `@keyframes name`, only how it ends. */
export function rules(css) {
  const out = [];
  postcss.parse(css).walkRules((r) => {
    const over = [];
    for (let p = r.parent; p.type !== 'root'; p = p.parent) over.push(p);
    const says = r.nodes
      .filter((d) => d.type === 'decl')
      .map((d) => [d.prop, d.value.replace(/\s+/g, ' '), !!d.important]);
    if (over[0]?.name === 'keyframes') {
      if (/^(to|100%)$/.test(r.selector)) out.push([`@keyframes ${over[0].params}`, '', says]);
    } else if (over.every((p) => p.name === 'media'))
      out.push([r.selector, over.map((p) => p.params).join(' and '), says]);
  });
  return out;
}

/** The whole page as `{ html, sheets }`, but for its scripts and the picture the game is drawn on. */
export function pageData() {
  const body = find(tree(page(readFileSync(`${client}/index.html`, 'utf8'))), (e) => e[0] === 'body');
  if (!body) throw new Error('index.html has no body');
  const read = (f) => rules(readFileSync(f, 'utf8'));
  return {
    html: body[2].filter((e) => !['boot', 'screen'].includes(e[1]?.id)),
    sheets: [
      read(`${here}/../bridge/ui/browser.css`),
      read(`${client}/src/ui/styles.css`),
      read(`${here}/../bridge/ui/menus.css`),
    ],
  };
}
/** `import { html, sheets } from 'the-page'` */
export const thePage = () => ({
  name: 'the-page',
  setup(b) {
    b.onResolve({ filter: /^the-page$/ }, () => ({ path: 'the-page', namespace: 'page' }));
    b.onLoad({ filter: /./, namespace: 'page' }, () => {
      const { html, sheets } = pageData();
      return {
        contents: `export const html = ${JSON.stringify(html)}, sheets = ${JSON.stringify(sheets)};`,
        loader: 'js',
      };
    });
  },
});
