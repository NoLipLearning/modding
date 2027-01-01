// Converts the rules from TypeScript to C#. `node tools/unity/to-csharp/convert.mjs` (see README.md).
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Types, newMemory, pascal, ident, isValue, opt, req, T } from './types.mjs';
import { Emitter, e, P, unwrap } from './emit.mjs';
import { PATCHES } from './patches.mjs';
import { readSchemas, schemaCode } from './schemas.mjs';
import { print, H, I, i, G, g, L } from './print.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const src = path.resolve(process.env.FROM ?? root);
const out = path.resolve(process.env.OUT ?? path.join(root, 'packages/unity/Assets/Scripts/Rules'));
// The C# is the original by now, and has changes of its own that the TypeScript has not: see "Changed by hand" in rules-check/README.md.
if (!process.env.OUT && !process.argv.includes('--over')) {
  console.error('This would undo the changes made by hand in Rules/. Convert into another folder with OUT=<folder>, or say --over.');
  process.exit(1);
}
const PACKAGES = { shared: 'Shared', sim: '', director: 'Director' };
/** Files written by hand in C# (see Runtime/). */
const HAND = new Set(['sim/src/rng.ts']);
const NS = 'PaidLeave.Sim';

const files = [];
for (const p of Object.keys(PACKAGES))
  (function walk(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const q = path.join(d, f.name);
      if (f.isDirectory()) walk(q);
      else if (q.endsWith('.ts') && !q.endsWith('.d.ts')) files.push(q);
    }
  })(path.join(src, 'packages', p, 'src'));

const base = JSON.parse(fs.readFileSync(path.join(src, 'tsconfig.base.json'), 'utf8')).compilerOptions;
const o = ts.convertCompilerOptionsFromJson(base, src).options;
Object.assign(o, { composite: false, declaration: false, emitDeclarationOnly: false, noEmit: true });
const host = ts.createCompilerHost(o, true);
const readFile = host.getSourceFile;
host.getSourceFile = (f, ...rest) => {
  const mine = PATCHES[path.relative(path.join(src, 'packages'), f)];
  if (!mine) return readFile(f, ...rest);
  let text = fs.readFileSync(f, 'utf8');
  for (const [from, to] of mine) {
    if (from !== null && text.split(from).length !== 2) throw Error(`a patch of ${f} does not fit: ${from}`);
    text = from === null ? text + (typeof to === 'function' ? to(text) : to) : text.replace(from, () => to);
  }
  return ts.createSourceFile(f, text, { languageVersion: o.target ?? ts.ScriptTarget.ESNext }, true);
};
const program = ts.createProgram(files, o, host);
const checker = program.getTypeChecker();
const bad = program.getSemanticDiagnostics();
if (bad.length) throw Error('the TypeScript does not check:\n' + bad.map((b) => b.file?.fileName + ': ' + ts.flattenDiagnosticMessageText(b.messageText, '\n')).join('\n'));

const typeNames = new Set();
for (const f of files)
  for (const s of program.getSourceFile(f).statements)
    if (ts.isTypeAliasDeclaration(s) || ts.isClassDeclaration(s) || ts.isInterfaceDeclaration(s)) typeNames.add(pascal(s.name.text));
const modules = new Map();
const clsNames = new Set(['Js', 'V8', 'Json', 'Schemas', 'Content', 'Rng', 'Math', 'Table', 'Regex', 'Exception', 'Action', 'Func', 'Program', 'String', 'Object', 'Found', 'Pattern', 'Texts', 'Lists', 'ValueLists', 'Schema', 'Problem', 'Checked', 'Fields', 'Ordered', 'JsMap', 'JsSet', 'WeakMap', 'RngRules', 'List', 'Random', 'Type', 'Array', 'Attribute', 'Convert', 'Tuple', 'Version', 'Range', 'Index', 'Buffer', 'Environment', 'Console', 'Lazy', 'Delegate', 'Enum', 'Group', 'Match', 'Capture', 'Half', 'Char', 'Double', 'Single', 'Boolean', 'Action', 'Void', 'Exception', 'TimeZone', 'Progress', 'Activator', 'Uri', 'Nullable', 'Comparer', 'Queue', 'Stack', 'Dictionary']);
for (const f of files) {
  const rel = path.relative(path.join(src, 'packages'), f);
  const [pkg, , ...rest] = rel.split(path.sep);
  let cls = PACKAGES[pkg] + rest.map((x) => pascal(x.replace(/\.ts$/, ''))).join('');
  if (typeNames.has(cls) || clsNames.has(cls)) cls += 'Rules';
  clsNames.add(cls);
  modules.set(f, { f, rel, cls, hand: HAND.has(rel), out: path.join(pascal(pkg), ...rest.map((x) => pascal(x.replace(/\.ts$/, '')))) + '.cs' });
}

const zods = await readSchemas(src);
const memory = newMemory();
let last;
for (let pass = 1; pass <= 14; pass++) {
  memory.changed = false;
  last = run();
  process.stderr.write(`pass ${pass}: ${last.em.errors.length} open questions, ${memory.ifaces.size} interfaces, ${memory.alias.size} joined\n`);
  if (!memory.changed) break;
}
// Names given while the types were still moving are given again, now that they stand still.
for (const [k, to] of memory.alias) if (!last.ty.nodes.has(to)) memory.alias.delete(k);
for (const [k, to] of memory.named) if (!last.ty.nodes.has(to)) memory.named.delete(k);
for (const nd of last.ty.nodes.values()) {
  // Has exactly the fields of a declared type that was only met later on.
  const to = nd.anon && nd.kind === 'cls' && nd.props.size < 5 && !memory.alias.has(nd.key) && memory.named.get(nd.shape);
  if (to && to !== nd.key && !memory.alias.has(to)) memory.alias.set(nd.key, to);
}
last = run();
decideParents(last.ty);
for (let pass = 0; pass < 5; pass++) {
  memory.names.clear();
  last = run();
  const size = memory.alias.size;
  if (size === memory.settled) break;
  memory.settled = size;
}
write(last);

/** The classes that can be handed over where `nd` is asked for. */
function handed(ty, nd) {
  const s = new Set();
  const go = (k) => {
    const x = ty.nodes.get(k);
    if (!x) return;
    const r = ty.real(x);
    if (r === nd || s.has(r)) return;
    s.add(r);
    for (const c of memory.impls.get(r.key) ?? []) go(c);
  };
  for (const c of memory.impls.get(nd.key) ?? []) go(c);
  if (nd.kind === 'union')
    for (const m of nd.members) {
      const r = ty.real(m);
      s.add(r);
      for (const c of memory.impls.get(r.key) ?? []) go(c);
    }
  return [...s];
}

/**
 * TypeScript lets anything with an x and a z be a place. Where it can, C# says so with one class built on
 * another; an interface is left only where a class would need two parents or a field differs.
 */
function decideParents(ty) {
  const BASES = new Set(['XZ', 'Vec3']);
  const line = (k) => {
    const all = [];
    for (; k; k = memory.parent.get(k)) all.push(k);
    return all;
  };
  const sizes = [...memory.ifaces].map((k) => ty.nodes.get(k)).filter((n) => n && ty.real(n) === n && n.kind === 'cls' && !n.hand)
    .map((n) => [n, handed(ty, n).filter((c) => c.kind === 'cls' && ty.covers(c, n))]).sort((a, b) => b[1].length - a[1].length);
  const inIt = (c, n) => [...n.props].every(([k, p]) => c.props.get(k) && !c.props.get(k).getter === !p.getter && ty.str(c.props.get(k).t) === ty.str(p.t));
  for (const [n, all] of sizes) {
    const before = new Map(memory.parent);
    let why;
    let ok = all.length > 0 && BASES.has(ty.nameOf(n));
    for (const c of all) {
      if (!ok) break;
      if (!inIt(c, n)) { ok = false; why = c; break; }
      const l = line(c.key);
      if (l.includes(n.key)) continue;
      // Between which two of its parents does it go?
      let at = 0;
      while (at + 1 < l.length && ty.nodes.get(l[at + 1]).props.size >= n.props.size) at++;
      const child = l[at];
      const above = l[at + 1];
      const own = memory.parent.get(n.key);
      if (above && !inIt(n, ty.nodes.get(above))) { ok = false; break; }
      if (above && own && own !== above && !line(n.key).includes(above)) { ok = false; break; }
      if (child !== c.key && !inIt(ty.nodes.get(child), n)) { ok = false; break; }
      memory.parent.set(child, n.key);
      if (above && !own) memory.parent.set(n.key, above);
      if (line(c.key).length > 12) { ok = false; break; }
    }
    if (ok) memory.bases.add(n.key);
    else {
      memory.parent.clear();
      for (const [k, v] of before) memory.parent.set(k, v);
    }
    if (process.env.WHY) process.stderr.write(`${ok ? 'class' : 'INTERFACE'} ${ty.nameOf(n)} (${[...n.props.keys()].slice(0, 6)}) ${why ? `not ${ty.nameOf(why)}` : ''} <- ${all.map((c) => ty.nameOf(c)).slice(0, 12)}\n`);
  }
}

function run() {
  const ty = new Types(checker, memory, modules, src);
  const em = new Emitter(program, ty, modules);
  for (const n of clsNames) ty.usedNames.set(n, ty.usedNames.get(n) ?? 'a class of its own');
  prescan(ty);
  const result = new Map();
  for (const f of files) {
    const mod = modules.get(f);
    mod.taken = undefined;
    mod.json = undefined;
    if (mod.hand) continue;
    em.mod = mod;
    result.set(mod, moduleCode(em, program.getSourceFile(f), mod));
  }
  const schemas = schemaCode(em, zods, modules, program);
  const types = typeCode(em, ty);
  return { em, ty, result, types, schemas };
}

/** Finds object literals used as tables, and the declared names of types. */
function prescan(ty) {
  // Names first, so that every type is known by the name someone gave it.
  for (const f of files) {
    const sf = program.getSourceFile(f);
    for (const s of sf.statements) {
      if (!ts.isTypeAliasDeclaration(s) || s.typeParameters) continue;
      const t = checker.getTypeAtLocation(s.name);
      const x = checker.getNonNullableType(t);
      if (!(x.flags & (ts.TypeFlags.Object | ts.TypeFlags.Union | ts.TypeFlags.Intersection))) continue;
      if (x.aliasSymbol && !ty.lib(x.aliasSymbol) && !x.aliasTypeArguments?.length) continue;
      if (!ty.aliasName.has(x.id)) ty.aliasName.set(x.id, { name: s.name.text, decl: s });
    }
  }
  if (!memory.scanned) {
    const mark = (t) => {
      if (!t) return;
      for (const x of t.isUnion?.() ? t.types : [t]) {
        const d = x.symbol?.valueDeclaration;
        if (d && ts.isObjectLiteralExpression(d)) memory.dicts.add(ty.declKey(d));
      }
    };
    for (const f of files)
      (function v(n) {
        if (ts.isElementAccessExpression(n) && !ts.isStringLiteral(unwrap(n.argumentExpression))) {
          const kt = checker.getTypeAtLocation(n.argumentExpression);
          if (!(kt.flags & ts.TypeFlags.NumberLike) || checker.getTypeAtLocation(n.expression).symbol?.valueDeclaration) mark(checker.getTypeAtLocation(n.expression));
        }
        if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.InKeyword && !ts.isStringLiteral(n.left)) mark(checker.getTypeAtLocation(n.right));
        if (ts.isCallExpression(n) && /^Object\.(keys|values|entries|hasOwn)$/.test(n.expression.getText())) mark(checker.getTypeAtLocation(n.arguments[0]));
        ts.forEachChild(n, v);
      })(program.getSourceFile(f));
    memory.scanned = true;
  }
  // The random numbers are a class written by hand.
  const rng = [...modules.values()].find((m) => m.rel === 'sim/src/rng.ts');
  const sf = program.getSourceFile(rng.f);
  const d = sf.statements.find((s) => ts.isTypeAliasDeclaration(s));
  const t = checker.getTypeAtLocation(d.name);
  const node = { key: 'N:' + ty.declKey(d), kind: 'cls', hand: true, hint: 'Rng', decl: d, props: new Map(), ts: t, shape: 'rng' };
  memory.names.set(node.key, 'Rng');
  ty.usedNames.set('Rng', node.key);
  ty.nodes.set(node.key, node);
  ty.cache.set(t.id, { done: true, t: { k: 'cls', node } });
  // The biggest families of parts first, so that a pick from one is known as the whole.
  const unions = [...ty.aliasName.keys()].length && files.flatMap((f) => program.getSourceFile(f).statements.filter((s) => ts.isTypeAliasDeclaration(s) && !s.typeParameters).map((s) => ({ s, t: checker.getTypeAtLocation(s.name) }))).filter((x) => x.t.isUnion() && x.t.types.some((y) => y.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)));
  for (const x of unions.sort((a, b) => b.t.types.length - a.t.types.length)) ty.map(x.t, x.s.name.text);
  // Shapes that have a name, in order of the files.
  for (const f of files)
    for (const s of program.getSourceFile(f).statements)
      if (ts.isTypeAliasDeclaration(s) && !s.typeParameters) ty.map(checker.getTypeAtLocation(s.name), s.name.text);
}

function isZod(t) {
  return /^\$?Zod/.test(t.symbol?.name ?? '') || /^\$?Zod/.test(t.aliasSymbol?.name ?? '');
}

function moduleCode(em, sf, mod) {
  const ck = checker;
  const lines = [];
  const setup = [];
  const put = (s, c) => {
    if (lines.length) lines.push('');
    lines.push(...em.comments(s), ...c);
  };
  for (const s of sf.statements) {
    em.ctx = undefined;
    em.inClass = false;
    const pub = s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ? 'public ' : 'internal ';
    if (ts.isFunctionDeclaration(s)) {
      if (!s.body) continue;
      const sig = ck.getSignatureFromDeclaration(s);
      if (isZod(sig.getReturnType()) || sig.getParameters().some((p) => isZod(ck.getTypeOfSymbol(p)))) continue;
      const sm = ck.getSymbolAtLocation(s.name);
      put(s, [em.method(s, em.topName(sm, s), pub + 'static ')]);
      const twin = em.twin(s, em.topName(sm, s), pub + 'static ');
      if (twin) lines.push('', twin);
    } else if (ts.isVariableStatement(s)) {
      const c = [];
      for (const d of s.declarationList.declarations) {
        em.ctx = undefined;
        const tt = ck.getTypeAtLocation(d.name);
        if (isZod(tt)) continue;
        const parts = d.initializer && ts.isObjectLiteralExpression(unwrap(d.initializer)) ? ck.getPropertiesOfType(tt) : [];
        if (parts.length && parts.every((p) => isZod(ck.getTypeOfSymbol(p)))) continue;
        if (ts.isIdentifier(d.name)) {
          const sm = ck.getSymbolAtLocation(d.name);
          const n = em.topName(sm, d);
          if (em.isFnVar(d)) {
            const sig = ck.getSignatureFromDeclaration(unwrap(d.initializer));
            if (isZod(sig.getReturnType()) || sig.getParameters().some((p) => isZod(ck.getTypeOfSymbol(p)))) continue;
            c.push(em.method(unwrap(d.initializer), n, pub + 'static '));
            const twin = em.twin(unwrap(d.initializer), n, pub + 'static ');
            if (twin) c.push('', twin);
            continue;
          }
          const t = em.topType(d, sm);
          const fixed = s.declarationList.flags & ts.NodeFlags.Const;
          em.ctx = em.newCtx(undefined);
          const y = d.initializer ? em.conv(em.x(d.initializer, t), t, d.initializer) : null;
          const lit = fixed && y && !y.nul && (/^-?[\d.]+(e-?\d+)?d?$/i.test(y.c) || /^0x[\da-f]+$/i.test(y.c) || /^"([^"\\]|\\.)*"$/.test(y.c) || /^(true|false)$/.test(y.c));
          c.push(`${pub}${lit ? 'const' : fixed ? 'static readonly' : 'static'} ${em.ty.str(t)} ${n}${y ? ` = ${y.c}` : ''};`);
        } else {
          // const { a, b } = x at the top of a file
          em.ctx = em.newCtx(undefined);
          const x = em.x(d.initializer);
          const v = '_' + d.pos;
          c.push(`static readonly ${em.ty.str(x.t)} ${v} = ${x.c};`);
          d.name.elements.forEach((el, k) => {
            if (ts.isOmittedExpression(el)) return;
            const sm = ck.getSymbolAtLocation(el.name);
            const y = ts.isObjectBindingPattern(d.name) ? em.memberOf(e(v, x.t), (el.propertyName ?? el.name).getText(), el) : e(x.t.k === 'tuple' ? `${v}.Item${k + 1}` : `${v}[${k}]`, x.t.k === 'tuple' ? x.t.els[k] : x.t.el);
            em.symT.set(sm, y.t);
            c.push(`${pub}static readonly ${em.ty.str(y.t)} ${em.topName(sm, el)} = ${y.c};`);
          });
        }
      }
      if (c.length) put(s, c);
    } else if (ts.isClassDeclaration(s)) {
      mod.classes ??= [];
      mod.classes = mod.classes.filter((x) => x.s !== s);
      em.inClass = true;
      mod.classes.push({ s, c: [...em.comments(s), classCode(em, s)] });
      em.inClass = false;
    } else if (ts.isTypeAliasDeclaration(s) || ts.isInterfaceDeclaration(s) || ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) continue;
    else {
      em.ctx = em.newCtx(T.void);
      em.ctx.locals = setup.locals ??= [];
      em.ctx.tmp = setup.tmp ?? 0;
      setup.push(...em.stmts([s]));
      setup.tmp = em.ctx.tmp;
    }
  }
  if (setup.length) lines.push('', `static ${mod.cls}()${H}${em.block(setup)}`);
  const json = [...(mod.json ?? [])].map(([n, j]) => `internal static readonly ${em.ty.str(j.t)} ${n} = Content.Load<${em.ty.str(j.t)}>("${j.f}");`);
  return [...json, ...(json.length && lines.length ? [''] : []), ...lines];
}

function classCode(em, s) {
  const name = pascal(s.name.text);
  const lines = [];
  for (const m of s.members) {
    if (lines.length) lines.push('');
    lines.push(...em.comments(m));
    const pub = m.modifiers?.some((x) => x.kind === ts.SyntaxKind.PrivateKeyword) ? 'private ' : 'public ';
    const st = m.modifiers?.some((x) => x.kind === ts.SyntaxKind.StaticKeyword) ? 'static ' : '';
    em.ctx = undefined;
    if (ts.isPropertyDeclaration(m)) {
      const t = em.typeOf(m);
      lines.push(`${pub}${st}${em.ty.str(t)} ${ident(m.name.text)}${m.initializer ? ` = ${em.as(m.initializer, t)}` : ''};`);
    } else if (ts.isConstructorDeclaration(m)) {
      const own = m.parameters.filter((p) => p.modifiers?.length);
      for (const p of own) lines.push(`public ${em.ty.str(em.typeOf(p))} ${ident(p.name.text)};`);
      let c = em.method(m, name, 'public ').replace(new RegExp(`public \\S+ ${name}\\(`), `public ${name}(`);
      if (own.length) c = c.replace(`{${I}`, `{${I}${H}${own.map((p) => `this.${ident(p.name.text)} = ${ident(p.name.text)};`).join(H)}`);
      lines.push(c);
    } else if (ts.isMethodDeclaration(m)) lines.push(em.method(m, pascal(m.name.text), pub + st));
    else if (ts.isGetAccessor(m)) {
      const c = em.method(m, ident(m.name.text), pub + st);
      lines.push(c.replace('()', '').replace(/\{(.*)\}$/s, (_, b) => `{${I}${H}get${H}{${b}}${i}${H}}`));
    } else em.err(m, 'class member');
  }
  return `public sealed class ${name}${H}${em.block(lines)}`;
}

function typeCode(em, ty) {
  em.ctx = undefined;
  // Everything a used type mentions is used too; what is handed over has to have the fields asked for.
  const nodes = () => [...ty.nodes.values()].filter((n) => ty.real(n) === n && !n.hand && n.kind !== 'native');
  const impls = (nd) => {
    const s = new Set();
    const go = (k) => {
      const x = ty.nodes.get(k);
      if (!x) return;
      const r = ty.real(x);
      if (r === nd || s.has(r)) return;
      s.add(r);
      for (const c of memory.impls.get(r.key) ?? []) go(c);
    };
    for (const c of memory.impls.get(nd.key) ?? []) go(c);
    if (nd.kind === 'union')
      for (const m of nd.members) {
        const r = ty.real(m);
        s.add(r);
        for (const c of memory.impls.get(r.key) ?? []) go(c);
      }
    return [...s].filter((x) => x.kind === 'cls');
  };
  const text = new Map();
  const doneI = new Set();
  let more = true;
  const ifaceOf = new Map(); // class node -> [iface nodes]
  while (more) {
    more = false;
    for (const nd of ty.nodes.values()) if (nd.used) ty.real(nd).used = true;
    for (const nd of nodes()) {
      if (!nd.used || doneI.has(nd)) continue;
      doneI.add(nd);
      more = true;
      for (const p of nd.props.values()) ty.str(p.t);
      if (memory.parent.has(nd.key)) ty.nodes.get(memory.parent.get(nd.key)).used = true;
      if (ty.isIface(nd))
        for (const c of impls(nd)) {
          c.used = true;
          if (!ifaceOf.has(c)) ifaceOf.set(c, []);
          ifaceOf.get(c).push(nd);
        }
    }
  }
  // A shape handed on as another one says so: `interface IA : IB`.
  const above = new Map();
  const reach = (a, b, seen = new Set()) => a === b || (!seen.has(a) && !!seen.add(a) && (above.get(a) ?? []).some((x) => reach(x, b, seen)));
  for (const b of doneI) {
    if (ty.real(b) !== b || !ty.isIface(b)) continue;
    for (const a of doneI) {
      if (a === b || ty.real(a) !== a || !ty.isIface(a) || !ty.covers(a, b)) continue;
      const to = impls(b);
      const from = impls(a).concat(a.kind === 'cls' ? [a] : []);
      if (!from.length || !from.every((x) => to.includes(x) || x === b) || reach(b, a)) continue;
      if (!above.has(a)) above.set(a, []);
      above.get(a).push(b);
    }
  }
  const plumbing = new Map();
  for (const nd of doneI) {
    if (ty.real(nd) !== nd) continue;
    const name = ty.nameOf(nd);
    const d = nd.decl;
    const fields = [...nd.props];
    const c = [];
    const p = [];
    const plain = (k) => ident(k);
    const mine = (k) => (['o', 'k', 'value'].includes(k) ? `this.${k}` : ident(k)); // next to a parameter of that name
    if (nd.kind === 'cls') {
      const doc = d && ts.isTypeAliasDeclaration(d) ? em.comments(d) : [];
      const up = memory.parent.get(nd.key) && ty.real(ty.nodes.get(memory.parent.get(nd.key)));
      const isUp = [...memory.parent.values()].includes(nd.key);
      const rows = fields.filter(([k]) => !up?.props.has(k)).flatMap(([k, q]) => {
        const notes = q.decl && !q.decl.getSourceFile().fileName.includes('node_modules') ? em.comments(q.decl) : [];
        const t = q.getter ? `Func<${ty.str(q.t)}>` : ty.str(q.t);
        const attr = plain(k) !== k && plain(k) !== '@' + k ? [`[JsonName("${k}")]`] : [];
        return [...notes, ...attr, `public ${t} ${plain(k)};`];
      });
      c.push(...doc, `public ${isUp ? '' : 'sealed '}partial class ${name}${H}${em.block(rows)}`);
      // Copies.
      const rowsP = [`public ${name}() { }`];
      const from = new Set([nd]);
      for (const k of memory.copies.get(nd.key) ?? []) if (ty.nodes.get(k)) from.add(ty.real(ty.nodes.get(k)));
      const seen = new Set();
      for (const f of from) {
        const fn = ty.typeName(f);
        for (const tn of f === nd && ty.isIface(f) ? [name, fn] : [fn]) {
          if (seen.has(tn)) continue;
          seen.add(tn);
          const sets = fields.filter(([k]) => f.props.has(k)).map(([k, q]) => {
            const y = em.conv(e(`o.${plain(k)}`, f.props.get(k).t), q.t);
            return isValue(q.t) && !q.t.n && f.props.get(k).t.n ? `${mine(k)} = o.${plain(k)} ?? default;` : `${mine(k)} = ${y.c};`;
          });
          rowsP.push(`public ${name}(${tn} o)${H}${em.block(['if (o == null) return;', ...sets])}`);
        }
      }
      rowsP.push(`public ${up ? 'override ' : isUp ? 'virtual ' : ''}object Copy() => new ${name}(this);`);
      for (const k of memory.assigns.get(nd.key) ?? []) {
        const f = ty.nodes.get(k) && ty.real(ty.nodes.get(k));
        if (!f) continue;
        const sets = fields.filter(([k2]) => f.props.has(k2)).map(([k2, q]) => {
          const fp = f.props.get(k2);
          const y = em.conv(e(`o.${plain(k2)}`, fp.t), q.t);
          return fp.opt || (isValue(fp.t) && fp.t.n && !(isValue(q.t) && q.t.n)) ? `if (o.${plain(k2)} != null) ${mine(k2)} = ${y.c};` : `${mine(k2)} = ${y.c};`;
        });
        const line = `public ${name} Assign(${ty.typeName(f)} o)${H}${em.block(['if (o == null) return this;', ...sets, 'return this;'])}`;
        if (!rowsP.includes(line)) rowsP.push(line);
      }
      const ifs = (ifaceOf.get(nd) ?? []).concat(ty.isIface(nd) ? [nd] : []);
      for (const it of ifs) {
        const iname = ty.typeName(it);
        for (const [k, q] of it.props) {
          const own = nd.props.get(k);
          const t = q.getter ? `Func<${ty.str(q.t)}>` : ty.str(q.t);
          const kinds = ['num', 'str', 'bool', 'cls', 'arr', 'tuple', 'fn'];
          if (!own || (own.t.k !== q.t.k && kinds.includes(own.t.k) && kinds.includes(q.t.k))) {
            rowsP.push(`${t} ${iname}.${plain(k)} { get => default; set => Js.NoField("${name}", "${k}"); }`);
            continue;
          }
          const get = em.conv(e(plain(k), own.t, P.pri, { maybe: !isValue(own.t) }), q.t).c;
          let set = em.conv(e('value', q.t, P.pri, { maybe: !isValue(q.t) }), own.t).c;
          if (isValue(own.t) && !own.t.n && q.t.n) set = 'value.Value';
          rowsP.push(`${t} ${iname}.${plain(k)} { get => ${get}; set => ${mine(k)} = ${set}; }`);
        }
        if (memory.indexed.has(it.key)) rowsP.push(`${ty.str(em.indexType(it))} ${iname}.this[string k] { get => (${ty.str(em.indexType(it))})this.GetField(k); set => this.SetField(k, value); }`);
      }
      if (memory.indexed.has(nd.key)) {
        const v = em.indexType(nd);
        const rowsG = fields.map(([k]) => `case "${k}": return ${mine(k)};`);
        const rowsS = fields.map(([k, q]) => `case "${k}": ${mine(k)} = ${isValue(q.t) && !q.t.n && v.k === q.t.k ? 'value.Value' : v.k === 'obj' && q.t.k !== 'obj' ? `(${ty.str(q.t)})value` : em.conv(e('value', v), q.t).c}; break;`);
        rowsP.push(`public ${ty.str(v)} this[string k]${H}${em.block([
          `get${H}${em.block([`switch (k)${H}${em.block([...rowsG, 'default: return null;'])}`])}`,
          `set${H}${em.block([`switch (k)${H}${em.block([...rowsS, `default: throw new Exception("no field " + k + " on ${name}");`])}`])}`,
        ])}`);
      }
      p.push(`public ${isUp ? '' : 'sealed '}partial class ${name} : ${[up ? ty.nameOf(up) : 'ICopy', ...new Set(ifs.map((x) => ty.typeName(x)))].join(', ')}${H}${em.block(rowsP)}`);
    }
    if (ty.isIface(nd)) {
      const hides = new Set();
      const seenUp = new Set();
      (function up(x) {
        for (const y of above.get(x) ?? [])
          if (!seenUp.has(y)) {
            seenUp.add(y);
            for (const k of y.props.keys()) hides.add(k);
            up(y);
          }
      })(nd);
      const rows = fields.map(([k, q]) => `${hides.has(k) ? 'new ' : ''}${q.getter ? `Func<${ty.str(q.t)}>` : ty.str(q.t)} ${plain(k)} { get; set; }`);
      if (memory.indexed.has(nd.key)) rows.push(`${ty.str(em.indexType(nd))} this[string k] { get; set; }`);
      const tags = nd.kind === 'union' ? [`[OneOf(${impls(nd).map((m) => `typeof(${ty.nameOf(m)})`).join(', ')})]`] : [`[OneOf(typeof(${name}))]`];
      const ups = above.get(nd) ?? [];
      p.push(...tags, `public interface ${ty.typeName(nd)} : ${['ICopy', ...ups.map((x) => ty.typeName(x))].join(', ')}${H}${em.block(rows)}`);
    }
    const mod = (d && modules.get(d.getSourceFile().fileName)) ?? modules.get(path.join(src, 'packages/shared/src/schemas.ts'));
    if (c.length) {
      if (!text.has(mod)) text.set(mod, []);
      text.get(mod).push({ pos: d?.pos ?? 0, c });
    }
    if (!plumbing.has(mod)) plumbing.set(mod, []);
    plumbing.get(mod).push({ pos: d?.pos ?? 0, c: p });
  }
  return { text, plumbing };
}

function write({ em, ty, result, types, schemas }) {
  const using = ['using System;', 'using System.Collections.Generic;', 'using System.Text.RegularExpressions;'];
  for (const d of ['Shared', 'Sim', 'Director', 'Plumbing']) fs.rmSync(path.join(out, d), { recursive: true, force: true });
  let total = 0;
  const file = (rel, body, from) => {
    const at = path.join(out, rel);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    const c = print([`// From packages/${from}`, ...using, '', `namespace ${NS}`, `{${I}`].join(H).replace(new RegExp(`${H}$`), '') + H + body.join(H) + `${i}${H}}`) + '\n';
    total += c.split('\n').length;
    fs.writeFileSync(at, c);
  };
  for (const mod of modules.values()) {
    const body = [];
    const add = (c) => {
      if (body.length) body.push('');
      body.push(...c);
    };
    for (const t of (types.text.get(mod) ?? []).sort((a, b) => a.pos - b.pos)) add(t.c);
    for (const c of mod.classes ?? []) add(c.c);
    const lines = result.get(mod);
    if (lines?.length) add([`public static class ${mod.cls}${H}${em.block(lines)}`]);
    if (body.length) file(mod.out, body, mod.rel);
    const pl = types.plumbing.get(mod);
    if (pl) file(path.join('Plumbing', mod.out.replace(/[\\/]/g, '.')), pl.sort((a, b) => a.pos - b.pos).flatMap((x, k) => (k ? ['', ...x.c] : x.c)), mod.rel);
  }
  file('Shared/ContentSchemas.cs', ['/// <summary>What every file in `content/` and every message between players must look like.</summary>', `public static partial class Schemas${H}${em.block(schemas)}`], 'shared/src/schemas.ts and what it uses');
  fs.writeFileSync('/tmp/w/errors.txt', em.errors.join('\n'));
  fs.writeFileSync('/tmp/w/notes.txt', [...new Set(ty.notes)].join('\n'));
  process.stderr.write(`${total} lines of C#, ${em.errors.length} open questions\n`);
}
void [G, g, L, P, opt, req];

// Unity gives every file an id of its own; made from the path, so it stays the same after every run.
if (!process.env.OUT) {
  const meta = (p) => {
    const id = createHash('md5').update('PaidLeave.Sim/' + path.relative(out, p).split(path.sep).join('/')).digest('hex');
    // The way Unity writes them itself, or it changes them on every machine.
    const kind = fs.statSync(p).isDirectory() ? 'folderAsset: yes\nDefaultImporter' : p.endsWith('.asmdef') ? 'AssemblyDefinitionImporter' : '';
    const text = `fileFormatVersion: 2\nguid: ${id}` + (kind && `\n${kind}:\n  externalObjects: {}\n  userData: \n  assetBundleName: \n  assetBundleVariant: \n`);
    if (!fs.existsSync(p + '.meta') || kind) fs.writeFileSync(p + '.meta', text);
  };
  meta(out);
  for (const x of fs.readdirSync(out, { recursive: true })) if (!x.endsWith('.meta')) meta(path.join(out, x));
}
