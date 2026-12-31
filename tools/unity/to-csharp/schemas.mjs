// The schemas of `content/`, read from zod itself and written as C# (what each word means: Runtime/Schemas.cs).
import ts from 'typescript';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { pascal, T } from './types.mjs';
import { quote, unwrap } from './emit.mjs';
import { G, g, I, i, L, S } from './print.mjs';

const FILES = ['shared/src/schemas.ts', 'shared/src/stage.ts', 'shared/src/scene.ts', 'shared/src/dialogue.ts', 'shared/src/personality.ts', 'shared/src/generator.ts', 'sim/src/net.ts'];
const ROOTS = ['LevelSchema', 'IncidentSchema', 'SituationSchema', 'WalkOnPoolSchema', 'CommonDialogueSchema', 'PersonalitiesFileSchema', 'HooksFileSchema', 'StorySchema', 'WireInputSchema', 'ClientMsgSchema'];

/** Every schema the TypeScript gives a name, by that name. */
export async function readSchemas(src) {
  const at = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'schemas-')), 'all.mjs');
  await build({
    stdin: { contents: FILES.map((f, k) => `export * as m${k} from './packages/${f}';`).join('\n'), resolveDir: src },
    bundle: true, format: 'esm', platform: 'node', outfile: at, logLevel: 'error', tsconfig: path.join(src, 'tsconfig.base.json'),
    plugins: [{
      name: 'export all',
      setup(b) {
        b.onLoad({ filter: /\.ts$/ }, (a) => {
          const text = fs.readFileSync(a.path, 'utf8');
          return { loader: 'ts', contents: FILES.some((f) => a.path.endsWith(f)) ? text.replace(/^const (\w+)/gm, 'export const $1') : text };
        });
      },
    }],
  });
  const all = await import(pathToFileURL(at).href);
  fs.rmSync(path.dirname(at), { recursive: true });
  const names = new Map();
  FILES.forEach((f, k) => {
    for (const [n, s] of Object.entries(all['m' + k])) if (s?._zod?.def && !names.has(s)) names.set(s, n);
  });
  return names;
}

export function schemaCode(em, names, modules, program) {
  // The checks written as functions, by what they say when it is wrong.
  const checks = new Map();
  for (const mod of modules.values()) {
    if (!FILES.includes(mod.rel)) continue;
    (function v(n) {
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ['refine', 'superRefine', 'transform'].includes(n.expression.name.text)) {
        const [f, m] = n.arguments;
        const kind = n.expression.name.text;
        const key = kind !== 'refine' ? `${kind} ${mod.rel}` : m ? unwrap(m).text : /COMMAND_TEXT/.test(f.getText()) ? 'a known order' : 'a name';
        checks.set(key, { f, mod });
      }
      ts.forEachChild(n, v);
    })(program.getSourceFile(mod.f));
  }
  const lambda = (key, ret) => {
    const c = checks.get(key);
    if (!c) throw Error('no check ' + key);
    em.mod = c.mod;
    em.inClass = true;
    em.ctx = undefined;
    const t = em.typeOf(c.f.parameters[0]);
    const x = em.lambda(c.f, { k: 'fn', params: [t], ret });
    em.inClass = false;
    return { t: em.ty.str(t), c: x.c };
  };
  const paramOf = (key) => em.ty.str(em.typeOf(checks.get(key).f.parameters[0]));
  const lines = [];
  const done = new Map();
  const busy = new Set();
  const taken = new Set();
  const list = (f, xs) => `${G}${f}(${I}${S}${xs.join(`,${L}`)}${i}${S})${g}`;
  const num = (x) => (Number.isInteger(x) ? String(x) : String(x));
  const bounds = (cs, names2) => {
    const out = [];
    for (const c of cs) for (const [k, v] of Object.entries(names2(c) ?? {})) if (v !== undefined) out.push(`${k}: ${v}`);
    return out;
  };
  function ref(s) {
    const n = names.get(s);
    if (n === undefined) return body(s);
    if (busy.has(s)) return `Later(() => ${done.get(s)})`;
    if (done.has(s)) return done.get(s);
    let id = pascal(n);
    if (!/Schema$/.test(id)) id = id.replace(/S$/, '') + 'Schema';
    const base = id;
    for (let k = 2; taken.has(id); k++) id = base.replace(/Schema$/, k + 'Schema');
    taken.add(id);
    done.set(s, id);
    busy.add(s);
    const c = body(s);
    busy.delete(s);
    lines.push('', `${ROOTS.includes(n) ? 'public ' : ''}static readonly Schema ${id} = ${c};`);
    return id;
  }
  function body(s) {
    const d = s._zod.def;
    const cs = (d.checks ?? []).map((c) => c._zod.def);
    let c = plain(s, d, cs.filter((x) => !x.fn));
    for (const x of cs.filter((y) => y.check === 'custom' && y.fn)) {
      if (x.error) c = check(c, x.error({}));
      else if (d.type === 'pipe') c = check(c, 'a name');
      else if (d.type === 'string') c = check(c, 'a known order');
      else throw Error('a check without words');
    }
    return c;
  }
  function check(c, key) {
    const f = lambda(key, T.bool);
    return list(`Check<${f.t}>`, [c, f.c, quote(['a name', 'a known order'].includes(key) ? 'Invalid input' : key)]);
  }
  function plain(s, d, cs) {
    switch (d.type) {
      case 'string':
        return `Text(${bounds(cs, (c) => ({
          min_length: () => ({ least: c.minimum }), max_length: () => ({ most: c.maximum }),
          string_format: () => ({ like: `@"${c.pattern.source.replace(/"/g, '""')}"` }),
        })[c.check]()).join(', ')})`;
      case 'number': {
        const whole = d.format || cs.some((c) => c.check === 'number_format');
        return `${whole ? 'Whole' : 'Number'}(${bounds(cs.filter((c) => c.check !== 'number_format'), (c) => ({
          greater_than: () => ({ [c.inclusive ? 'from' : 'over']: num(c.value) }), less_than: () => ({ [c.inclusive ? 'to' : 'under']: num(c.value) }),
        })[c.check]()).join(', ')})`;
      }
      case 'boolean':
        return 'Bool()';
      case 'unknown':
      case 'any':
        return 'Any()';
      case 'enum':
      case 'literal':
        return list('OneOf', (d.values ?? Object.values(d.entries)).map((v) => (typeof v === 'string' ? quote(v) : String(v))));
      case 'optional':
        return `Opt(${ref(d.innerType)})`;
      case 'nullable':
        return `OrNone(${ref(d.innerType)})`;
      case 'default':
        return `Default(${ref(d.innerType)}, ${quote(JSON.stringify(d.defaultValue))})`;
      case 'array':
        return `List(${[ref(d.element), ...bounds(cs, (c) => ({ min_length: () => ({ least: c.minimum }), max_length: () => ({ most: c.maximum }), length_equals: () => ({ least: c.length, most: c.length }) })[c.check]())].join(', ')})`;
      case 'tuple':
        if (d.rest) throw Error('open tuple');
        return list('Tuple', d.items.map(ref));
      case 'object': {
        const kind = !d.catchall ? 'Object' : d.catchall._zod.def.type === 'never' ? 'Strict' : 'Loose';
        let c = list(kind, Object.entries(d.shape).map(([k, v]) => `(${quote(k)}, ${ref(v)})`));
        // The two long checks say everything that is wrong at once.
        if (cs.length) {
          const scene = !!d.shape.nodes;
          const key = `superRefine shared/src/${scene ? 'scene' : 'schemas'}.ts`;
          c = list(`Faults<${scene ? 'SceneScript' : paramOf(key)}>`, [c, scene ? 'SharedSchemas.ScriptFaults' : 'SharedSchemas.IncidentFaults']);
        }
        return c;
      }
      case 'record':
        return `${d.partial || d.keyType._zod.def.type !== 'enum' ? 'Partial' : 'Record'}(${ref(d.keyType)}, ${ref(d.valueType)})`;
      case 'union':
        return d.discriminator ? list('By', [quote(d.discriminator), ...d.options.map(ref)]) : list('Union', d.options.map(ref));
      case 'intersection':
        return list('And', [ref(d.left), ref(d.right)]);
      case 'lazy':
        return ref(d.getter());
      case 'pipe': {
        if (d.out._zod.def.type !== 'transform') throw Error('pipe');
        return list('Clean', [ref(d.in), lambda('transform sim/src/net.ts', T.str).c]);
      }
    }
    throw Error('schema of a ' + d.type);
  }
  const by = new Map([...names].map(([s, n]) => [n, s]));
  for (const r of ROOTS) {
    if (!by.has(r)) throw Error('no schema ' + r);
    ref(by.get(r));
  }
  return lines.slice(1);
}
