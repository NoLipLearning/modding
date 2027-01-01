/* eslint-disable no-control-regex */
// Turns the TypeScript of one module into C#. types.mjs says what the types become.
import ts from 'typescript';
import { T, opt, req, isValue, arr, dict, pascal, ident } from './types.mjs';
import { G, g, I, i, S, L, H, C, strip } from './print.mjs';
import { arrayCall, stringCall, mapCall, staticCall } from './library.mjs';

const K = ts.SyntaxKind;
export const P = { asg: 0, cond: 1, nn: 2, or: 3, and: 4, eq: 8, rel: 9, add: 11, mul: 12, un: 13, pri: 15 };
const BIN = {
  [K.PlusToken]: ['+', P.add], [K.MinusToken]: ['-', P.add], [K.AsteriskToken]: ['*', P.mul],
  [K.SlashToken]: ['/', P.mul], [K.PercentToken]: ['%', P.mul], [K.LessThanToken]: ['<', P.rel],
  [K.GreaterThanToken]: ['>', P.rel], [K.LessThanEqualsToken]: ['<=', P.rel], [K.GreaterThanEqualsToken]: ['>=', P.rel],
}; // prettier-ignore
const BITS = {
  [K.BarToken]: 'Or32', [K.AmpersandToken]: 'And32', [K.CaretToken]: 'Xor32', [K.LessThanLessThanToken]: 'Shl',
  [K.GreaterThanGreaterThanToken]: 'Shr', [K.GreaterThanGreaterThanGreaterThanToken]: 'Ushr',
}; // prettier-ignore
const ASG = {
  [K.PlusEqualsToken]: '+=', [K.MinusEqualsToken]: '-=', [K.AsteriskEqualsToken]: '*=', [K.SlashEqualsToken]: '/=',
  [K.PercentEqualsToken]: '%=', [K.QuestionQuestionEqualsToken]: '??=',
}; // prettier-ignore
const BITASG = {
  [K.BarEqualsToken]: 'Or32', [K.AmpersandEqualsToken]: 'And32', [K.CaretEqualsToken]: 'Xor32',
  [K.LessThanLessThanEqualsToken]: 'Shl', [K.GreaterThanGreaterThanEqualsToken]: 'Shr', [K.GreaterThanGreaterThanGreaterThanEqualsToken]: 'Ushr',
}; // prettier-ignore

export const e = (c, t, p = P.pri, more) => ({ c, t, p, ...more });
export const par = (x, min) => (x.p >= min ? x.c : `(${x.c})`);
export const list = (xs) => (xs.length ? `${G}${I}${S}${xs.join(`,${L}`)}${i}${S}${g}` : '');
export const call = (f, ...args) => `${f}(${list(args)})`;
const NUL = () => e('null', T.nul, P.pri, { nul: true });

const ODD = '[\\\\"\\x00-\\x1f\\u007f-\\u009f\\u2028\\u2029]';
const ESCAPED = new RegExp(ODD, 'g');
export const quote = (s) =>
  '"' +
  s.replace(ESCAPED, (c) =>
    c === '\\' ? '\\\\' : c === '"' ? '\\"' : c === '\n' ? '\\n' : c === '\t' ? '\\t' : c === '\r' ? '\\r'
      : '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) +
  '"'; // prettier-ignore

export function unwrap(n) {
  while (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isNonNullExpression(n))
    n = n.expression;
  return n;
}
const unparen = (n) => {
  while (ts.isParenthesizedExpression(n)) n = n.expression;
  return n;
};

/** Functions called the same as a class they use. */
const RENAME = { 'sim/src/fireCrew.ts:water': 'PumpWater', 'sim/src/driver/ai.ts:unsteady': 'IsUnsteady' };

export class Emitter {
  constructor(program, types, modules) {
    this.pr = program;
    this.ck = program.getTypeChecker();
    this.ty = types;
    this.modules = modules;
    this.names = new Map();
    this.symT = new Map();
    this.sigs = new Map();
    this.ctx = undefined;
    this.errors = [];
  }
  err(n, s) {
    const sf = n.getSourceFile();
    const { line } = sf.getLineAndCharacterOfPosition(n.getStart());
    this.errors.push(`${sf.fileName.replace(/.*packages\//, '')}:${line + 1} ${s}   ${n.getText().slice(0, 70).replace(/\s+/g, ' ')}`);
  }
  tsType(n) {
    return this.ck.getTypeAtLocation(n);
  }
  typeOf(n, hint) {
    return this.ty.map(this.tsType(n), hint);
  }

  // ---- symbols
  sym(id) {
    let s = this.ck.getSymbolAtLocation(id);
    if (id.parent && ts.isShorthandPropertyAssignment(id.parent) && id.parent.name === id)
      s = this.ck.getShorthandAssignmentValueSymbol(id.parent);
    if (s && s.flags & ts.SymbolFlags.Alias) s = this.ck.getAliasedSymbol(s);
    return s;
  }
  static isTop(d) {
    if (ts.isVariableDeclaration(d)) return ts.isVariableStatement(d.parent.parent) && ts.isSourceFile(d.parent.parent.parent);
    if (ts.isBindingElement(d)) {
      let p = d;
      while (ts.isBindingElement(p) || ts.isObjectBindingPattern(p) || ts.isArrayBindingPattern(p)) p = p.parent;
      return ts.isVariableDeclaration(p) && Emitter.isTop(p);
    }
    return ts.isSourceFile(d.parent);
  }
  /** `const f = () => ...`: a method, or a local function. */
  isFnVar(d) {
    if (!d || !ts.isVariableDeclaration(d) || !d.initializer || d.type || !ts.isIdentifier(d.name)) return false;
    if (!(d.parent.flags & ts.NodeFlags.Const)) return false;
    const x = unparen(d.initializer);
    return ts.isArrowFunction(x) || ts.isFunctionExpression(x);
  }
  fnOf(d) {
    if (!d) return;
    if (ts.isFunctionDeclaration(d) || ts.isMethodDeclaration(d) || ts.isConstructorDeclaration(d)) return d;
    if (this.isFnVar(d)) return unparen(d.initializer);
  }
  declOf(s) {
    return s?.valueDeclaration ?? s?.declarations?.[0];
  }
  /** Gives a local variable a name nothing around it uses. */
  declare(s, name, scope) {
    let base = ident(name);
    let n = base;
    const all = this.ctx?.locals ?? [];
    const inside = (a, b) => a.pos <= b.pos && a.end >= b.end && a.getSourceFile() === b.getSourceFile();
    for (let k = 1; all.some((l) => l.name === n && (inside(l.scope, scope) || inside(scope, l.scope))); k++)
      n = base.replace('@', '') + k;
    all.push({ name: n, scope });
    if (s) this.names.set(s, n);
    return n;
  }
  temp(base = 't') {
    this.ctx ??= this.newCtx();
    return base + ++this.ctx.tmp;
  }
  newCtx(ret, outer) {
    return { ret, locals: outer ? outer.locals : [], tmp: 0, outer, get root() { return outer ? outer.root : this; } }; // prettier-ignore
  }
  scopeOf(n) {
    let p = n.parent;
    while (p && !(ts.isBlock(p) || ts.isSourceFile(p) || ts.isCaseBlock(p) || ts.isFunctionLike(p) || ts.isForStatement(p) || ts.isForOfStatement(p) || ts.isForInStatement(p) || ts.isCatchClause(p)))
      p = p.parent;
    return p;
  }
  topName(s, d) {
    const had = this.names.get(s);
    if (had) return had;
    const mod = this.modules.get(d.getSourceFile().fileName);
    let n = s.name;
    if (n === 'default') n = 'Default';
    n = RENAME[`${mod.rel}:${n}`] ?? (this.fnOf(d) || ts.isFunctionDeclaration(d) ? pascal(n) : ident(n));
    if (n === mod.cls) n += '_';
    mod.taken ??= new Set();
    const base = n;
    for (let k = 2; mod.taken.has(n); k++) n = base + k;
    mod.taken.add(n);
    this.names.set(s, n);
    return n;
  }
  /** How C# names what an identifier stands for. */
  ref(id) {
    const s = this.sym(id);
    const d = this.declOf(s);
    if (!d) return id.text;
    const mod = this.modules.get(d.getSourceFile().fileName);
    if (mod && ts.isClassDeclaration(d)) return pascal(s.name);
    if (mod && Emitter.isTop(d)) {
      const n = this.topName(s, d);
      return mod === this.mod && !this.inClass ? n : `${mod.cls}.${n}`;
    }
    if (d.getSourceFile().fileName.endsWith('.json')) return this.jsonRef(s, id, d);
    // A function written further down in the same body.
    if (!this.names.has(s) && mod && this.fnOf(d) && !ts.isMethodDeclaration(d)) return this.declare(s, pascal(id.text), this.scopeOf(d));
    return this.names.get(s) ?? ident(id.text);
  }
  jsonRef(s, id, d) {
    const f = d.getSourceFile().fileName.replace(/.*\/content\//, '');
    const name = 'Json' + pascal(f.replace(/.*\//, '').replace('.json', ''));
    const t = this.typeOf(id, name);
    this.mod.json ??= new Map();
    this.mod.json.set(name, { t, f });
    return name;
  }
  /** The C# type a variable was given. */
  varType(id) {
    const s = this.sym(id);
    const had = this.symT.get(s);
    if (had) return this.ty.fresh(had);
    const d = this.declOf(s);
    if (!d) return this.typeOf(id);
    if (ts.isParameter(d)) {
      const m = this.ty.map(this.ck.getTypeOfSymbol(s), pascal(id.text));
      return d.questionToken ? opt(m) : m;
    }
    if (this.fnOf(d)) {
      const q = this.sigOf(this.fnOf(d));
      return { k: 'fn', params: q.params.map((p) => p.t), ret: q.ret };
    }
    if (ts.isVariableDeclaration(d) && Emitter.isTop(d)) return this.topType(d, s);
    return this.ty.map(this.ck.getTypeOfSymbol(s), pascal(id.text));
  }
  topType(d, s) {
    return this.ty.map(this.ck.getTypeOfSymbol(s ?? this.sym(d.name)), pascal(d.name.text.replace(/^[A-Z0-9_]+$/, (x) => x.toLowerCase().replace(/_(.)/g, (_, c) => c.toUpperCase()))));
  }

  // ---- signatures
  fnName(f) {
    const n = f.name && ts.isIdentifier(f.name) ? f.name.text : ts.isVariableDeclaration(f.parent) && ts.isIdentifier(f.parent.name) ? f.parent.name.text : '';
    return pascal(n);
  }
  literalDefault(x) {
    const u = unwrap(x);
    if (ts.isNumericLiteral(u) || ts.isStringLiteral(u) || u.kind === K.TrueKeyword || u.kind === K.FalseKeyword) return u;
    if (ts.isPrefixUnaryExpression(u) && u.operator === K.MinusToken && ts.isNumericLiteral(u.operand)) return u;
  }
  /** Whether a value can be `undefined` where it stands. */
  mayMiss(n) {
    const t = this.ck.getTypeAtLocation(n);
    return (t.types ?? [t]).some((z) => z.flags & ts.TypeFlags.Undefined);
  }
  sigOf(f) {
    const had = this.sigs.get(f);
    if (had) return had;
    const name = this.fnName(f);
    const last = f.parameters.reduce((a, p, k) => (p.questionToken || p.initializer || p.dotDotDotToken ? a : k), -1);
    const q = { params: [], ret: T.void, last };
    this.sigs.set(f, q);
    f.parameters.forEach((p, k) => {
      const pn = ts.isIdentifier(p.name) ? p.name.text : 'arg';
      let t = this.ty.map(this.tsType(p), name + pascal(pn));
      if (t.k === 'null') t = T.obj;
      const lit = p.initializer && this.literalDefault(p.initializer);
      if (p.initializer && !lit) t = opt(t);
      if (p.questionToken) t = opt(t);
      q.params.push({ t, lit, opt: !!p.questionToken, init: p.initializer, rest: !!p.dotDotDotToken, late: k < last });
    });
    const s = this.ck.getSignatureFromDeclaration(f);
    let r = this.ty.map(s.getReturnType(), name ? name + 'Result' : undefined);
    if (r.k === 'null') r = T.void;
    const pred = this.ck.getTypePredicateOfSignature(s);
    if (pred) r = T.bool;
    q.ret = r;
    return q;
  }

  // ---- conversions
  strict(x) {
    // a?.Count ?? 0 is a whole number to C# as well.
    if (!x.int && x.t.k === 'num' && /\?\.(Count|Length)\b[^.(]*$/.test(x.c)) return e(`(double${x.t.n ? '?' : ''})${par(x, P.un)}`, x.t, P.un);
    return x.int ? e(/^\d+$/.test(x.c) ? x.c + 'd' : `(double)${par(x, P.un)}`, T.num, /^\d+$/.test(x.c) ? P.pri : P.un) : x;
  }
  conv(x, to, n) {
    if (!to || to.k === 'void') return x;
    const ty = this.ty;
    if (x.nul) return e('null', to, P.pri, { nul: true });
    if (x.t.k === 'zod') x = { ...x, t: T.obj };
    const a = x.t;
    if (to.k === 'obj') return a.k === 'obj' ? x : x.fnDecl ? e(`(${ty.str(a)})${par(x, P.un)}`, T.obj, P.un) : { ...this.strict(x), t: T.obj, was: a };
    if (to.k === 'null' || a.k === 'void') return x;
    if (to.k === 'bool' && a.k !== 'bool' && a.k !== 'obj') return this.truth(x, n);
    if (to.k === 'tp') return a.k === 'tp' && a.name === to.name ? x : e(`(${to.name})${a.k === 'tp' || a.k === 'cls' ? '(object)' : ''}${par(x, P.un)}`, to, P.un);
    if (a.k === 'tp') {
      if (a.con && to.k === 'cls') {
        ty.flow(a.con.node, to.node);
        return { ...x, t: to };
      }
      return e(`(${ty.str(to)})(object)${par(x, P.un)}`, to, P.un);
    }
    if (a.k === 'obj' || a.k === 'null') {
      if (x.was && x.was.k === to.k) return this.conv({ ...x, t: x.was, was: undefined }, to, n);
      if (to.k === 'dict' || to.k === 'arr' || to.k === 'cls') {
        if (to.k === 'dict' && to.v.k !== 'obj') return e(call(`Js.TableOf<${ty.str(to.v)}>`, x.c), to);
        if (to.k === 'arr' && to.el.k !== 'obj') return e(call(`Js.ListOf<${ty.str(to.el)}>`, x.c), to);
      }
      // An event read back from a file has plain tables where a class could be one of several.
      if (to.k === 'cls' && to.node.name === 'Hit') return e(call(`Js.FromTable<${ty.str(to)}>`, x.c), to);
      return e(`(${ty.str(to)})${par(x, P.un)}`, to, P.un);
    }
    if (a.k !== to.k) {
      if (to.k === 'arr' && a.k === 'tuple')
        return e(call('Js.List', ...a.els.map((t, k) => this.conv(e(`${par(x, P.pri)}.Item${k + 1}`, t), to.el, n).c)), to);
      if (to.k === 'seq') return { ...x, t: to };
      if (to.k === 'arr' && a.k === 'seq') return this.conv(e(`${par(x, P.pri)}.AsList()`, arr(a.el), P.pri, { fresh: true }), to, n);
      if (to.k === 'arr' && x.flat !== false && ty.same(req(a), req(to.el))) return e(`new ${ty.str(to)} { ${x.c} }`, to);
      if (to.k === 'dict' && a.k === 'cls') {
        const d = a.node.decl;
        if (d && ts.isObjectLiteralExpression(d)) ty.add(ty.m.dicts, ty.declKey(d));
        else {
          ty.add(ty.m.indexed, ty.real(a.node).key);
          return e(call(`Js.ToTable<${ty.str(to.v)}>`, x.c), to);
        }
        return { ...x, t: to };
      }
      if (to.k === 'cls' && a.k === 'dict') {
        const d = to.node.decl;
        if (d && ts.isObjectLiteralExpression(d)) ty.add(ty.m.dicts, ty.declKey(d));
        return e(call(`Js.FromTable<${ty.str(to)}>`, x.c), to);
      }
      if (to.k === 'f64' && a.k === 'arr') return e(`${par(x, P.pri)}.ToArray()`, to);
      if (to.k === 'arr' && a.k === 'f64') return e(`${par(x, P.pri)}.AsList()`, to);
      if (to.k === 'str' && a.k === 'num') return e(call('Js.Str', x.c), to);
      if (n) this.err(n, `cannot turn ${ty.str(a)} into ${ty.str(to)}`);
      return x;
    }
    switch (to.k) {
      case 'num':
      case 'bool':
        if (a.n && !to.n) return a.k === 'bool' ? this.truth(x) : e(`${x.chain ? `(${x.c})` : par(x, P.pri)}.Value`, to);
        return a.n === to.n ? x : { ...x, t: to };
      case 'tuple': {
        if (a.n && !to.n) return this.conv(e(`${par(x, P.pri)}.Value`, req(a)), to, n);
        if (ty.same(req(a), req(to)) || x.tup) return { ...x, t: to };
        if (a.els.length !== to.els.length) return x;
        if (a.n) return x;
        const v = this.temp();
        const parts = a.els.map((t, k) => this.conv(e(`${v}.Item${k + 1}`, t), to.els[k], n).c);
        if (parts[0].split(v).length === 2) {
          parts[0] = parts[0].replace(v, `Js.Let(${x.c}, out var ${v})`);
          return e(`(${parts.join(', ')})`, to, P.pri, { tup: true });
        }
        return e(`Js.Then(Js.Let(${x.c}, out var ${v}), (${parts.join(', ')}))`, to);
      }
      case 'arr': {
        if (ty.same(a.el, to.el) || to.el.k === 'void') return x;
        if (x.empty) return e(`new ${ty.str(to)}()`, to);
        const v = this.ctx ? this.temp('x') : 'x1';
        const c = this.conv(e(v, a.el), to.el, n);
        if (ty.same(a.el, to.el)) return { ...x, t: to };
        if (!x.fresh && n) this.ty.note(`copied list ${ty.str(a)} -> ${ty.str(to)} at ${this.where(n)}`);
        const none = x.t.n || x.maybe || (n && ts.isPropertyAccessExpression(n) && this.mayMiss(n));
        return e(`${par(x, P.pri)}${none ? '?' : ''}.ConvertAll${c.c === v || c.nul || (to.el.k === 'tuple' && c.tup) ? `<${ty.str(to.el)}>` : ''}(${v} => ${c.c})`, to, P.pri, { fresh: true });
      }
      case 'dict': {
        if (ty.same(a.v, to.v)) return x;
        if (x.empty) return e(`new ${ty.str(to)}()`, to);
        const v = this.temp('x');
        const c = this.conv(e(v, a.v), to.v, n);
        if (ty.same(a.v, to.v)) return { ...x, t: to };
        if (n) this.ty.note(`copied table ${ty.str(a)} -> ${ty.str(to)} at ${this.where(n)}`);
        return e(`${par(x, P.pri)}${x.maybe ? '?' : ''}.With${c.c === v ? `<${ty.str(to.v)}>` : ''}(${v} => ${c.c})`, to);
      }
      case 'fn': {
        if (ty.same(a, to)) return x;
        const ps = to.params.map(() => this.temp('a'));
        const own = x.fnDecl && this.sigOf(x.fnDecl).params;
        const drop = own && own.slice(ps.length).every((p) => !p.late && (p.opt || p.init || p.rest));
        const args = a.params.slice(0, drop ? ps.length : undefined).map((p, k) => (k < ps.length ? this.conv(e(ps[k], to.params[k]), p, n).c : isValue(p) && !p.n ? 'default' : 'null'));
        const body = this.conv(e(`${par(x, P.pri)}(${args.join(', ')})`, a.ret), to.ret, n);
        const same = a.params.length === to.params.length && args.every((c, k) => c === ps[k]) && ty.same(a.ret, to.ret);
        if (same) return { ...x, t: to };
        return e(`${ps.length === 1 ? ps[0] : `(${ps.join(', ')})`} => ${to.ret.k !== 'void' ? this.strict(body).c : body.c}`, to, P.asg);
      }
      case 'cls': {
        const s = ty.real(a.node);
        const t = ty.real(to.node);
        if (s === t) return x;
        if (t.kind === 'native' || s.kind === 'native') return x;
        const members = ty.concrete(t);
        const up = t.kind === 'union' ? ty.concrete(s).every((c) => members.includes(c) || members.some((m) => ty.covers(c, m))) : ty.covers(s, t);
        if (up) {
          ty.flow(s, t);
          if (ty.real(s) === ty.real(t)) return { ...x, t: to };
          if (ty.isIface(s) && ty.isIface(t)) return e(`(${ty.str(to)})${par(x, P.un)}`, to, P.un);
          if (ty.builtOn(s, t)) return ty.isIface(s) ? e(`(${ty.str(to)})${par(x, P.un)}`, to, P.un) : { ...x, t: to, up: true };
          if (!ty.isIface(t)) return e(`(${ty.str(to)})${par(x, P.un)}`, to, P.un);
          return { ...x, t: to, up: true };
        }
        ty.flow(t, s);
        return e(`(${ty.str(to)})${par(x, P.un)}`, to, P.un);
      }
    }
    return x;
  }
  where(n) {
    const sf = n.getSourceFile();
    return sf.fileName.replace(/.*packages\//, '') + ':' + (sf.getLineAndCharacterOfPosition(n.getStart()).line + 1);
  }
  /** The code for `n`, as a `want`. */
  as(n, want, min = 0) {
    return par(this.conv(this.x(n, want), want, n), min);
  }
  num(n, min = 0) {
    return this.as(n, T.num, min);
  }
  /** A whole number for an index. */
  ix(n) {
    const x = this.conv(this.x(n, T.num), T.num, n);
    return x.int ? x.c : `(int)${par(x, P.un)}`;
  }

  // ---- truth
  cond(n, min = 0) {
    const x = this.condE(n);
    return par(x, min);
  }
  condE(n) {
    const u = unparen(n);
    if (ts.isPrefixUnaryExpression(u) && u.operator === K.ExclamationToken) return this.notE(u.operand);
    if (ts.isBinaryExpression(u)) {
      const o = u.operatorToken.kind;
      if (o === K.AmpersandAmpersandToken)
        return e(`${this.cond(u.left, P.and)}${L}&& ${this.cond(u.right, P.and + 1)}`, T.bool, P.and);
      if (o === K.BarBarToken) return e(`${this.cond(u.left, P.or)}${L}|| ${this.cond(u.right, P.or + 1)}`, T.bool, P.or);
    }
    if (ts.isBinaryExpression(u) && u.operatorToken.kind === K.QuestionQuestionToken) {
      const a = this.x(u.left);
      if (a.nul) return this.condE(u.right);
      if (a.t.k === 'bool') return a.t.n ? e(`${par(a, P.nn + 1)} ?? ${this.cond(u.right, P.nn)}`, T.bool, P.nn) : a;
      if (!['num', 'str', 'obj', 'tp'].includes(a.t.k)) return e(`${par(this.truth(a), P.or)}${L}|| ${this.cond(u.right, P.or + 1)}`, T.bool, P.or);
    }
    return this.truth(this.x(u), u);
  }
  truth(x, n) {
    switch (x.t.k) {
      case 'bool':
        return x.t.n ? e(`${par(x, P.eq)} == true`, T.bool, P.eq) : x;
      case 'num':
        if (x.int) return e(`${par(x, P.eq)} != 0`, T.bool, P.eq);
        return e(call('Js.Truthy', x.c), T.bool);
      case 'str':
      case 'obj':
      case 'tp':
        return e(call('Js.Truthy', x.c), T.bool);
      case 'void':
        if (n) this.err(n, 'truth of nothing');
        return x;
      default:
        return e(`${par(x, P.eq)} != null`, T.bool, P.eq);
    }
  }
  notE(n) {
    const u = unparen(n);
    if (ts.isPrefixUnaryExpression(u) && u.operator === K.ExclamationToken) return this.condE(u.operand);
    const logic = ts.isBinaryExpression(u) && [K.AmpersandAmpersandToken, K.BarBarToken].includes(u.operatorToken.kind);
    const x = logic ? this.condE(u) : this.x(u);
    if (x.t.k === 'bool') return x.t.n ? e(`${par(x, P.eq)} != true`, T.bool, P.eq) : e(`!${par(x, P.un)}`, T.bool, P.un);
    if (x.t.k === 'num' && x.int) return e(`${par(x, P.eq)} == 0`, T.bool, P.eq);
    if (['num', 'str', 'obj', 'tp'].includes(x.t.k)) return e(`!${call('Js.Truthy', x.c)}`, T.bool, P.un);
    return e(`${par(x, P.eq)} == null`, T.bool, P.eq);
  }

  // ---- expressions
  x(n, want) {
    switch (n.kind) {
      case K.ParenthesizedExpression: {
        const x = this.x(n.expression, want);
        return x.chain ? { ...x, c: `(${x.c})`, p: P.pri, chain: false, maybe: true } : x;
      }
      case K.AsExpression:
      case K.TypeAssertionExpression:
      case K.SatisfiesExpression: {
        const constant = ts.isAsExpression(n) && n.type.getText() === 'const';
        if (constant || ts.isSatisfiesExpression(n)) return this.x(n.expression, want ?? this.typeOf(n));
        const to = this.typeOf(n);
        if (want?.k === 'tuple' && ts.isArrayLiteralExpression(unwrap(n.expression))) return this.x(n.expression, want);
        const js = unwrap(n.expression);
        if (ts.isCallExpression(js) && js.expression.getText() === 'JSON.parse' && to.k !== 'obj') return e(call(`Json.Read<${this.ty.str(to)}>`, this.as(js.arguments[0], T.str)), to);
        const inner = this.x(n.expression, ts.isObjectLiteralExpression(unwrap(n.expression)) || ts.isArrayLiteralExpression(unwrap(n.expression)) ? to : undefined);
        if (to.k === 'obj') return inner;
        return this.conv(inner, isValue(inner.t) && inner.t.n ? opt(to) : to, n);
      }
      case K.NonNullExpression: {
        const x = ts.isElementAccessExpression(unparen(n.expression)) ? this.elem(unparen(n.expression), true) : this.x(n.expression, want);
        const parent = n.parent;
        const lhs = ts.isBinaryExpression(parent) && parent.left === n && (parent.operatorToken.kind === K.EqualsToken || ASG[parent.operatorToken.kind] || BITASG[parent.operatorToken.kind]);
        const step = (ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent)) && [K.PlusPlusToken, K.MinusMinusToken].includes(parent.operator);
        if (lhs || step) return x;
        if (x.t.n) return x.chain ? e(`(${x.c}).Value`, req(x.t)) : this.conv(x, req(x.t), n);
        return { ...x, maybe: false };
      }
      case K.NumericLiteral: {
        const v = Number(n.text.replace(/_/g, ''));
        const raw = n.getText().replace(/_/g, '');
        if (Number.isInteger(v)) {
          if (v <= 0x7fffffff) return e(/^0x/i.test(raw) ? raw : String(v), T.num, P.pri, { int: true, big: v > 40000 });
          return e((/^0x/i.test(raw) ? String(v) : String(v)) + (String(v).includes('e') ? '' : 'd'), T.num);
        }
        return e(/^\./.test(raw) ? '0' + raw : raw, T.num);
      }
      case K.StringLiteral:
      case K.NoSubstitutionTemplateLiteral:
        return e(quote(n.text), T.str);
      case K.TemplateExpression:
        return this.template(n);
      case K.TrueKeyword:
        return e('true', T.bool);
      case K.FalseKeyword:
        if (want && !['bool', 'obj'].includes(want.k)) return NUL();
        return e('false', T.bool);
      case K.NullKeyword:
        return NUL();
      case K.VoidExpression:
        return NUL();
      case K.ThisKeyword:
        return e('this', this.typeOf(n));
      case K.Identifier:
        return this.ident(n);
      case K.RegularExpressionLiteral:
        return e(this.regex(n), T.re);
      case K.ObjectLiteralExpression:
        return this.objLit(n, want);
      case K.ArrayLiteralExpression:
        return this.arrLit(n, want);
      case K.PropertyAccessExpression:
        return this.prop(n);
      case K.ElementAccessExpression:
        return this.elem(n);
      case K.CallExpression:
        return this.callE(n, want);
      case K.NewExpression:
        return this.newE(n, want);
      case K.PrefixUnaryExpression:
        return this.prefix(n);
      case K.PostfixUnaryExpression: {
        const x = this.x(n.operand);
        return e(`${par(x, P.pri)}${n.operator === K.PlusPlusToken ? '++' : '--'}`, x.t, P.pri, { int: x.int });
      }
      case K.ConditionalExpression:
        return this.ternary(n, want);
      case K.BinaryExpression:
        return this.binary(n, want);
      case K.ArrowFunction:
      case K.FunctionExpression:
        return this.lambda(n, want);
      case K.TypeOfExpression:
        return e(call('Js.TypeOf', this.x(n.expression).c), T.str);
      case K.DeleteExpression:
        this.err(n, 'delete as a value');
        return NUL();
      case K.SpreadElement:
        this.err(n, 'spread here');
        return NUL();
    }
    this.err(n, 'cannot write ' + K[n.kind]);
    return e('null', T.nul);
  }
  ident(n) {
    if (n.text === 'undefined') return NUL();
    if (n.text === 'Infinity') return e('double.PositiveInfinity', T.num);
    if (n.text === 'NaN') return e('double.NaN', T.num);
    const s = this.sym(n);
    const d = this.declOf(s);
    const c = this.ref(n);
    const t = this.varType(n);
    if (this.fnOf(d)) return e(c, t, P.pri, { fnDecl: this.fnOf(d) });
    return e(c, t, c.includes(' ') ? P.asg : P.pri, { int: this.ints?.has(s) });
  }
  regex(n) {
    const m = /^\/(.*)\/([a-z]*)$/s.exec(n.text);
    return `Js.Re(@"${m[1].replace(/\\\//g, '/').replace(/"/g, '""')}", "${m[2]}")`;
  }
  strOf(x) {
    if (x.t.k === 'str') return x;
    return e(call('Js.Str', x.c), T.str);
  }
  template(n) {
    let c = '$"' + esc(n.head.text);
    for (const s of n.templateSpans) {
      const x = this.x(s.expression);
      const y = this.strOf(x);
      const code = strip(y.c);
      c += '{' + (/[?:{"]/.test(code) && y.p < P.pri ? `(${code})` : code) + '}' + esc(s.literal.text);
    }
    return e(c + '"', T.str);
    function esc(s) {
      return quote(s).slice(1, -1).replace(/[{}]/g, (c) => c + c);
    }
  }
  prefix(n) {
    switch (n.operator) {
      case K.ExclamationToken:
        return this.notE(n.operand);
      case K.MinusToken: {
        const x = this.conv(this.x(n.operand), T.num, n);
        if (x.c === '0') return e('-0d', T.num, P.un);
        return e(`-${par(x, P.un).replace(/^-/, '(-').replace(/^\(-(.*)$/s, '(-$1)')}`, T.num, P.un, { int: x.int });
      }
      case K.PlusToken: {
        const x = this.x(n.operand);
        return x.t.k === 'num' ? this.conv(x, T.num, n) : e(call('Js.Num', x.c), T.num);
      }
      case K.TildeToken:
        return e(call('Js.Not32', this.num(n.operand)), T.num);
    }
    const x = this.x(n.operand);
    return e(`${n.operator === K.PlusPlusToken ? '++' : '--'}${par(x, P.un)}`, x.t, P.un, { int: x.int });
  }
  /** The type both of two values fit in. */
  join(a, b, n) {
    if (a.nul) return opt(b.t);
    if (b.nul) return opt(a.t);
    if (a.t.k === b.t.k && this.ty.same(req(a.t), req(b.t))) return a.t.n ? a.t : b.t;
    const m = this.typeOf(n);
    return a.t.n || b.t.n ? opt(m) : m;
  }
  ternary(n, want) {
    const c = this.cond(n.condition, P.cond + 1);
    let a = this.x(n.whenTrue, want);
    let b = this.x(n.whenFalse, want);
    const t = want && want.k !== 'obj' && want.k !== 'void' && !(want.k === 'arr' && want.el.k === 'void') ? (isValue(want) && (a.nul || b.nul || a.t.n || b.t.n) ? opt(want) : want) : this.join(a, b, n);
    a = this.conv(a, t, n.whenTrue);
    b = this.conv(b, t, n.whenFalse);
    if (t.k === 'obj') {
      a = this.strict(a.was ? { ...a } : a);
      if (!a.nul) a = e(`(object)${par(a, P.un)}`, t, P.un);
    }
    const name = this.ty.str(t);
    let ac = par(a, P.cond + 1);
    let bc = par(b, P.cond);
    if (a.nul && b.nul) return a;
    if (isValue(t) && t.n) {
      if (a.nul) ac = `(${name})null`;
      else if (b.nul) bc = `(${name})null`;
    } else if (t.k === 'fn' && !a.nul) ac = `(${name})${par(a, P.un)}`;
    else if (t.k === 'cls' && this.ty.isIface(this.ty.real(t.node)) && !a.nul && !/^\(I/.test(ac)) ac = `(${name})${par(a, P.un)}`;
    return e(`${G}${c}${I}${L}? ${ac}${L}: ${bc}${i}${g}`, t, P.cond, { int: a.int && b.int, maybe: true });
  }
  /** Keeps a value for a second use, if working it out again would cost or change something. */
  keep(x) {
    if (/^[\w.@]+$/.test(x.c)) return { first: x, again: x };
    const v = this.temp();
    return { first: e(`Js.Let(${x.c}, out var ${v})`, x.t), again: e(v, x.t) };
  }
  binary(n, want) {
    const o = n.operatorToken.kind;
    if (want?.k === 'bool' && !want.n && [K.QuestionQuestionToken, K.BarBarToken, K.AmpersandAmpersandToken].includes(o) && (this.typeOf(n).k !== 'bool' || this.typeOf(n).n)) return this.condE(n);
    if (o === K.EqualsToken) return this.assign(n);
    if (ASG[o] || BITASG[o] || o === K.BarBarEqualsToken) return this.opAssign(n);
    if (o === K.CommaToken) {
      const l = this.x(n.left);
      const r = this.x(n.right, want);
      return e(call('Js.Then', l.c, r.c), r.t);
    }
    if (o === K.AmpersandAmpersandToken || o === K.BarBarToken) return this.logic(n, want);
    if (o === K.QuestionQuestionToken) {
      const a = this.x(n.left, want);
      const b = this.x(n.right, want && want.k !== 'obj' ? want : a.t);
      if (a.nul) return b;
      let t = this.join(a, b, n);
      if (want && want.k === 'cls') t = want;
      const bn = b.nul || b.t.n;
      if (isValue(t)) t = bn ? opt(t) : req(t);
      if (isValue(a.t) && !a.t.n) return this.conv(a, t, n);
      const ac = this.conv(a, isValue(t) ? opt(t) : t, n.left);
      const bc = this.conv(b, t, n.right);
      if (b.nul) return ac;
      let left = par(ac, P.nn + 1);
      if (t.k === 'cls' && this.ty.isIface(this.ty.real(t.node)) && !/^\(I/.test(left)) left = `(${this.ty.str(t)})${par(ac, P.un)}`;
      if (t.k === 'obj') left = `(object)${par(ac, P.un)}`;
      return e(`${left} ?? ${par(bc, P.nn)}`, t, P.nn, { maybe: bn });
    }
    if ([K.EqualsEqualsEqualsToken, K.ExclamationEqualsEqualsToken, K.EqualsEqualsToken, K.ExclamationEqualsToken].includes(o))
      return this.equal(n, o === K.EqualsEqualsEqualsToken || o === K.EqualsEqualsToken);
    if (o === K.InKeyword) return this.inE(n);
    if (o === K.InstanceOfKeyword) return e(`${this.as(n.left, undefined, P.rel)} is ${n.right.getText().replace('Float64Array', 'double[]').replace('Uint8Array', 'byte[]').replace('Error', 'Exception')}`, T.bool, P.rel);
    if (o === K.AsteriskAsteriskToken) return e(call('V8.Pow', this.num(n.left), this.num(n.right)), T.num);
    if (BITS[o]) return e(call('Js.' + BITS[o], this.num(n.left), this.num(n.right)), T.num);
    const [op, p] = BIN[o];
    const a0 = this.x(n.left);
    const b0 = this.x(n.right);
    if (o === K.PlusToken && (a0.t.k === 'str' || b0.t.k === 'str'))
      return e(`${par(this.strOf(a0), P.add)}${L}+ ${par(this.strOf(b0), P.add + 1)}`, T.str, P.add);
    if (p === P.rel && a0.t.k === 'str') return e(`string.CompareOrdinal(${a0.c}, ${b0.c}) ${op} 0`, T.bool, P.rel);
    let a = this.conv(a0, T.num, n.left);
    let b = this.conv(b0, T.num, n.right);
    let int = a.int && b.int;
    if (int && (o === K.SlashToken || o === K.PercentToken || (o === K.AsteriskToken && (a.big || b.big)))) {
      a = this.strict(a);
      int = false;
    }
    if (p === P.rel) return e(`${par(a, P.rel)} ${op} ${par(b, P.rel + 1)}`, T.bool, P.rel);
    return e(`${par(a, p)} ${op} ${par(b, p + 1)}`, T.num, p, { int });
  }
  logic(n, want) {
    const and = n.operatorToken.kind === K.AmpersandAmpersandToken;
    const t0 = this.typeOf(n);
    if (t0.k === 'bool' && !t0.n && (!want || want.k === 'bool' || want.k === 'obj' || want.k === 'void')) return this.condE(n);
    const a = this.x(n.left, and ? undefined : want);
    const b = this.x(n.right, want);
    const simple = /^[\w.@"-]+$/.test(strip(b.c));
    if (!and) {
      let t = want && want.k !== 'obj' && want.k !== 'void' ? want : this.join(a, b, n);
      if (['num', 'str'].includes(a.t.k)) {
        if (isValue(t)) t = b.t.n || b.nul ? opt(t) : req(t);
        const bc = this.conv(b, t, n.right);
        if (simple && a.t.k === t.k && !b.nul) return e(call('Js.Or', a.c, bc.c), t);
        const k = this.keep(a);
        return e(`Js.Truthy(${k.first.c}) ? ${par(this.conv(k.again, t, n), P.cond + 1)} : ${par(bc, P.cond)}`, t, P.cond);
      }
      if (a.t.k === 'bool') {
        const bc = this.conv(b, t, n.right);
        const k = this.keep(a);
        return e(`${par(this.truth(k.first), P.cond + 1)} ? ${par(this.conv(k.again, t, n), P.cond + 1)} : ${par(bc, P.cond)}`, t, P.cond);
      }
      const ac = this.conv(a, t, n.left);
      let left = par(ac, P.nn + 1);
      if (t.k === 'cls' && this.ty.isIface(this.ty.real(t.node)) && !/^\(I/.test(left)) left = `(${this.ty.str(t)})${par(ac, P.un)}`;
      return e(`${left} ?? ${par(this.conv(b, t, n.right), P.nn)}`, t, P.nn);
    }
    // a && b, where the value matters: b when a holds, else nothing (or 0, "" or false).
    let t = want && want.k !== 'obj' && want.k !== 'void' ? want : a.t.k === b.t.k && !isValue(b.t) ? b.t : a.t.k === b.t.k ? b.t : opt(b.nul ? a.t : b.t);
    if (t.k === 'bool' && b.t.k !== 'bool') return this.condE(n);
    const test = this.condE(n.left);
    const falsy = a.t.k === t.k && a.t.k === 'num' && !a.t.n ? '0' : a.t.k === t.k && a.t.k === 'bool' && !a.t.n ? 'false' : isValue(t) ? `(${this.ty.str(opt(t))})null` : 'null';
    if (/null$/.test(falsy)) t = opt(t);
    const bc = this.conv(b, t, n.right);
    return e(`${par(test, P.cond + 1)} ? ${par(bc, P.cond + 1)} : ${falsy}`, t, P.cond);
  }
  equal(n, yes) {
    const ty = this.ty;
    const op = yes ? '==' : '!=';
    const l = unparen(n.left);
    if (ts.isTypeOfExpression(l) && ts.isStringLiteral(n.right)) {
      const x = this.x(l.expression);
      const kind = { string: 'string', number: 'double', boolean: 'bool' }[n.right.text];
      if (kind) return e(`${par(x, P.rel)} is ${yes ? '' : 'not '}${kind}`, T.bool, P.rel);
      return e(`${yes ? '' : '!'}${call('Js.IsKind', x.c, quote(n.right.text))}`, T.bool, P.un);
    }
    const a = this.x(n.left);
    const b = this.x(n.right, a.t.k === 'str' ? T.str : undefined);
    const out = (c) => e(c, T.bool, P.eq);
    if (a.nul || b.nul) return out(`${par(a, P.eq)} ${op} ${par(b, P.eq + 1)}`);
    if (a.t.k === b.t.k && ['num', 'str', 'bool'].includes(a.t.k)) return out(`${par(a, P.eq)} ${op} ${par(b, P.eq + 1)}`);
    if (a.t.k === 'cls' && b.t.k === 'cls') {
      const s = ty.real(a.t.node);
      const t = ty.real(b.t.node);
      if (s === t || ty.isIface(s) || ty.isIface(t)) return out(`${par(a, P.eq)} ${op} ${par(b, P.eq + 1)}`);
      return e(`${yes ? '' : '!'}${call('ReferenceEquals', a.c, b.c)}`, T.bool, P.un);
    }
    if (a.t.k === 'obj' || b.t.k === 'obj' || a.t.k === 'tp') return e(`${yes ? '' : '!'}${call('Js.Same', this.strict(a).c, this.strict(b).c)}`, T.bool, P.un);
    if (a.t.k === b.t.k && a.t.k !== 'tuple') return out(`${par(a, P.eq)} ${op} ${par(b, P.eq + 1)}`);
    if ([a.t.k, b.t.k].every((k) => ['num', 'str', 'bool'].includes(k))) return e(`${yes ? '' : '!'}Js.Same(${this.strict(a).c}, ${this.strict(b).c})`, T.bool, P.un);
    this.err(n, `compares ${ty.str(a.t)} with ${ty.str(b.t)}`);
    return e(`${yes ? '' : '!'}Js.Same(${a.c}, ${b.c})`, T.bool, P.un);
  }
  inE(n) {
    const key = unwrap(n.left);
    const x = this.bound(this.x(n.right));
    if (x.t.k === 'dict') return e(`${par(x, P.pri)}.Has(${this.as(n.left, T.str)})`, T.bool);
    if (x.t.k === 'cls' && ts.isStringLiteral(key)) {
      const nd = this.ty.real(x.t.node);
      const pr = nd.props.get(key.text);
      if (pr && nd.kind !== 'union') {
        if (!isValue(pr.t) || pr.t.n) return e(`${par(x, P.pri)}.${ident(key.text)} != null`, T.bool, P.eq);
        return e('true', T.bool);
      }
      const ms = this.ty.concrete(nd).filter((m) => m.props.has(key.text));
      if (nd.kind === 'union') {
        if (!ms.length) return e('false', T.bool);
        const c = ms.map((m) => {
          m.used = true;
          return `${par(x, P.rel)} is ${this.ty.nameOf(m)}`;
        });
        return e(c.join(' || '), T.bool, ms.length > 1 ? P.or : P.rel);
      }
      return e(call('Js.HasField', x.c, quote(key.text)), T.bool);
    }
    if (x.t.k === 'obj' || x.t.k === 'tp') return e(call('Js.HasField', x.c, this.as(n.left, T.str)), T.bool);
    this.err(n, 'in');
    return e('false', T.bool);
  }
  lhs(n) {
    const u = unwrap(n);
    if (ts.isElementAccessExpression(u)) return this.elem(u, true);
    return this.x(u);
  }
  assign(n) {
    const u = unwrap(n.left);
    if (ts.isObjectLiteralExpression(u)) {
      const v = this.temp('part');
      const x = this.x(n.right);
      const sets = u.properties.map((p) => {
        const to = this.lhs(ts.isShorthandPropertyAssignment(p) ? p.name : p.initializer);
        return `${to.c} = ${this.conv(this.memberOf(e(v, x.t), this.propName(p), p), to.t, p).c};`;
      });
      return { ...e(v, T.void), stmt: [`var ${v} = ${x.c};`, ...sets].join(H) };
    }
    if (ts.isPropertyAccessExpression(u) && u.name.text === 'length' && ts.isBinaryExpression(unwrap(n.right))) {
      // a.length = b.length = 0
      const r = unwrap(n.right);
      let end = r;
      while (ts.isBinaryExpression(end) && end.operatorToken.kind === K.EqualsToken) end = unwrap(end.right);
      if (end !== r && ts.isNumericLiteral(end)) {
        const y = this.assign(r);
        return { ...y, stmt: `${y.stmt ?? y.c + ';'}${H}${par(this.x(u.expression), P.pri)}.SetLength(${end.text});` };
      }
    }
    if (ts.isArrayLiteralExpression(u)) {
      const left = u.elements.map((x) => this.lhs(x));
      const r = unwrap(n.right);
      const right = ts.isArrayLiteralExpression(r) ? r.elements.map((x, k) => this.as(x, left[k].t)) : null;
      if (!right) {
        const x = this.x(n.right);
        if (x.t.k === 'arr') {
          const v = this.temp('part');
          return { ...e(v, T.void), stmt: [`var ${v} = ${x.c};`, ...left.map((l, k) => `${l.c} = ${this.conv(e(`${v}[${k}]`, x.t.el), l.t, n).c};`)].join(H) };
        }
        return e(`(${left.map((l) => l.c).join(', ')}) = ${x.c}`, T.void, P.asg);
      }
      return e(`(${left.map((l) => l.c).join(', ')}) = (${right.join(', ')})`, T.void, P.asg);
    }
    if (ts.isPropertyAccessExpression(u) && u.name.text === 'length') {
      const x = this.x(u.expression);
      return e(`${par(x, P.pri)}.SetLength(${this.num(n.right)})`, T.void);
    }
    const l = this.lhs(n.left);
    const r = this.conv(this.x(n.right, l.t), l.t, n.right);
    if (ts.isElementAccessExpression(u) && l.list) return e(call(`${l.list}.Put`, l.at, r.c), l.t);
    const cast = l.byte ? `(${l.byte})` : '';
    return e(`${l.c} = ${cast ? cast + par(r, P.un) : r.c}`, l.t, P.asg);
  }
  opAssign(n) {
    const o = n.operatorToken.kind;
    const l = this.lhs(n.left);
    if (BITASG[o]) return e(`${l.c} = ${l.byte ? `(${l.byte})` : ''}${call('Js.' + BITASG[o], this.conv(e(l.c, l.t), T.num).c, this.num(n.right))}`, l.t, P.asg);
    if (o === K.BarBarEqualsToken && l.t.k === 'bool') return e(`${l.c} = ${par(this.truth(l), P.or)} || ${this.cond(n.right, P.or + 1)}`, l.t, P.asg);
    if (o === K.BarBarEqualsToken) return e(`${l.c} = ${call('Js.Or', l.c, this.as(n.right, l.t))}`, l.t, P.asg);
    if (o === K.QuestionQuestionEqualsToken) {
      const r = this.as(n.right, req(l.t));
      // A place past the end of a list is still empty.
      if (l.list) return e(`${l.list}.At(${l.at}) ?? ${l.list}.Put(${l.at}, ${r})`, req(l.t), P.nn);
      return e(`${l.c} ??= ${r}`, req(l.t), P.asg);
    }
    if (l.t.k === 'str') return e(`${l.c} += ${this.strOf(this.x(n.right)).c}`, T.str, P.asg);
    if (l.byte) return e(`${l.c} = (${l.byte})(${l.c} ${ASG[o][0]} ${this.num(n.right, P.un)})`, l.t, P.asg);
    return e(`${l.c} ${ASG[o]} ${this.num(n.right)}`, l.t, P.asg);
  }

  // ---- members
  prop(n) {
    const name = n.name.text;
    const ob = n.expression;
    if (ts.isIdentifier(ob)) {
      if (ob.text === 'Math') return e({ PI: 'Math.PI', E: 'Math.E', SQRT2: '1.4142135623730951', SQRT1_2: '0.7071067811865476', LN2: '0.6931471805599453' }[name] ?? 'Math.' + name, T.num);
      if (ob.text === 'Number')
        return e({ POSITIVE_INFINITY: 'double.PositiveInfinity', NEGATIVE_INFINITY: 'double.NegativeInfinity', MAX_SAFE_INTEGER: '9007199254740991d', EPSILON: '2.220446049250313E-16', MAX_VALUE: 'double.MaxValue' }[name] ?? 'Number.' + name, T.num);
    }
    return this.member(this.x(ob), name, n, !!n.questionDotToken);
  }
  /** What a type parameter is known to have. */
  bound(x) {
    if (x.t.k !== 'tp' || !x.t.con) return x;
    this.ty.add(this.ty.m.ifaces, this.ty.real(x.t.con.node).key);
    return { ...x, t: x.t.con };
  }
  member(x, name, n, q) {
    const ty = this.ty;
    x = this.bound(x);
    const ob = n.expression;
    let chain = q || x.chain;
    const dot = () => (q ? '?.' : '.');
    if (['obj', 'tp', 'null'].includes(x.t.k) || (x.t.k === 'cls' && !ty.real(x.t.node).props.has(name) && ty.real(x.t.node).kind !== 'native')) {
      const was = x;
      const nt = this.typeOf(ob);
      if (nt.k !== 'obj' && nt.k !== 'null') {
        const y = this.conv(x, req(nt), ob);
        if (y.c !== x.c && x.chain && !q) q = true;
        x = { ...y, chain: y.c === was.c ? was.chain : false };
        chain = q || x.chain;
      }
    }
    const c = par(x, P.pri);
    const done = (code, t, more) => e(code, chain && isValue(t) ? opt(t) : t, P.pri, { chain, maybe: chain, ...more });
    switch (x.t.k) {
      case 'cls': {
        const nd = ty.real(x.t.node);
        if (nd.kind === 'native' || nd.hand) {
          const s = this.ck.getSymbolAtLocation(n.name);
          const d = this.declOf(s);
          if (d && (ts.isMethodDeclaration(d) || nd.hand)) return done(`${c}${dot()}${pascal(name)}`, this.typeOf(n), { method: d });
          return done(`${c}${dot()}${ident(name)}`, this.typeOf(n));
        }
        const p = nd.props.get(name);
        if (!p) {
          this.err(n, `no field ${name} on ${ty.str(x.t)}`);
          return e(`${c}.${ident(name)}`, this.typeOf(n));
        }
        if (p.getter) return done(`${c}${dot()}${ident(name)}()`, p.t);
        return done(`${c}${dot()}${ident(name)}`, ty.fresh(p.t));
      }
      case 'dict':
        if (q) return done(`${c}?[${quote(name)}]`, x.t.v);
        return done(`${c}[${quote(name)}]`, x.t.v);
      case 'arr':
      case 'set':
      case 'map':
        if (name === 'length' || name === 'size') return done(`${c}${dot()}Count`, T.num, { int: !chain });
        if (name === 'index') return done(`Js.MatchIndex(${c})`, T.num);
        break;
      case 'str':
      case 'f64':
      case 'u8':
      case 'i32':
        if (name === 'length') return done(`${c}${dot()}Length`, T.num, { int: !chain });
        break;
      case 'err':
        return done(`${c}.${{ message: 'Message', stack: 'StackTrace', name: 'Name' }[name] ?? name}`, T.str);
      case 'tuple':
        if (name === 'length') return e(String(x.t.els.length), T.num, P.pri, { int: true });
        break;
      case 'zod':
        return e('null', T.nul);
    }
    this.err(n, `no .${name} on ${ty.str(x.t)}`);
    return e(`${c}.${name}`, this.typeOf(n));
  }
  elem(n, sure) {
    const ty = this.ty;
    let q = !!n.questionDotToken;
    let x = this.bound(this.x(n.expression));
    if (['obj', 'null'].includes(x.t.k)) {
      const nt = this.typeOf(n.expression);
      if (nt.k !== 'obj' && nt.k !== 'null') {
        if (x.chain) q = true;
        x = { ...this.conv(x, req(nt), n), chain: false };
      }
    }
    const chain = q || x.chain;
    const c = par(x, P.pri);
    const dot = q ? '?.' : '.';
    const done = (code, t, more) => e(code, chain && isValue(t) ? opt(t) : t, P.pri, { chain, maybe: !sure, ...more });
    const arg = n.argumentExpression;
    switch (x.t.k) {
      case 'arr': {
        const has = !(this.tsType(n).flags & ts.TypeFlags.Undefined) && !(this.tsType(n).types ?? []).some((t) => t.flags & ts.TypeFlags.Undefined);
        if ((sure || has) && !chain) return done(`${c}[${this.ix(arg)}]`, x.t.el, { list: c, at: this.num(arg) });
        return done(`${c}${dot}At(${this.num(arg)})`, opt(x.t.el));
      }
      case 'f64':
      case 'u8':
      case 'i32':
        if (sure && !chain) return done(`${c}[${this.ix(arg)}]`, T.num, { byte: { u8: 'byte', i32: 'int' }[x.t.k], int: x.t.k !== 'f64' });
        return done(`${c}${dot}At(${this.num(arg)})`, opt(T.num));
      case 'str':
        return done(`${c}${dot}CharAt(${this.num(arg)})`, T.str);
      case 'tuple': {
        const u = unwrap(arg);
        const at = q || x.chain ? dot : x.t.n ? '.Value.' : '.';
        if (ts.isNumericLiteral(u)) return done(`${c}${at}Item${Number(u.text) + 1}`, x.t.els[Number(u.text)]);
        const el = ty.unify(x.t.els);
        const k = this.x(arg);
        if (ty.same(el, x.t.els[0]) && x.t.els.every((z) => ty.same(z, el)) && x.t.els.length === 2)
          return done(`(${par(this.conv(k, T.num), P.eq)} == 0 ? ${c}.Item1 : ${c}.Item2)`, el);
        this.err(n, 'tuple read with a worked out index');
        return done(`${c}.Item1`, x.t.els[0]);
      }
      case 'dict': {
        let k = this.x(arg);
        if (k.t.k === 'obj' || k.t.k === 'null') k = this.typeOf(arg).k === 'str' ? this.conv(k, T.str, arg) : this.strOf(k);
        return done(`${c}${q ? '?' : ''}[${k.c}]`, x.t.v);
      }
      case 'cls': {
        const u = unwrap(arg);
        const nd = ty.real(x.t.node);
        if (ts.isStringLiteral(u) && nd.props.has(u.text)) return this.member(x, u.text, n, q);
        ty.add(ty.m.indexed, nd.key);
        if (nd.kind === 'union') for (const m of ty.concrete(nd)) ty.add(ty.m.indexed, m.key);
        return done(`${c}${q ? '?' : ''}[${this.as(arg, T.str)}]`, this.indexType(nd));
      }
    }
    this.err(n, `index into ${ty.str(x.t)}`);
    return e(`${c}[${this.x(arg).c}]`, this.typeOf(n));
  }
  indexType(nd) {
    return opt(this.ty.unify([...nd.props.values()].map((p) => p.t)));
  }

  // ---- literals
  arrLit(n, want) {
    const ty = this.ty;
    let t = want && ['arr', 'tuple', 'f64'].includes(want.k) ? want : undefined;
    if (t && t.k === 'arr' && t.el.k === 'void') t = undefined;
    if (want?.k === 'set' || want?.k === 'seq') t = arr(want.el);
    if (!t) {
      t = this.typeOf(n);
      const ctxT = this.ck.getContextualType(n);
      if (ctxT) {
        const m = this.ty.map(ctxT);
        if (['arr', 'tuple'].includes(m.k)) t = m;
      }
    }
    if (t.k === 'tuple') {
      if (n.elements.length !== t.els.length || n.elements.some(ts.isSpreadElement)) {
        if (n.elements.length < t.els.length && !n.elements.some(ts.isSpreadElement)) {
          const cs = t.els.map((x, k) => (n.elements[k] ? this.as(n.elements[k], x) : 'null'));
          return e(`(${list(cs)})`, req(t), P.pri, { tup: true });
        }
        this.err(n, 'tuple of another size');
      }
      const cs = n.elements.map((x, k) => {
        const y = this.conv(this.x(x, t.els[k]), t.els[k], x);
        return y.nul ? `(${ty.str(t.els[k])})null` : this.strict(y).c;
      });
      return e(`(${list(cs)})`, req(t));
    }
    if (t.k === 'f64') t = arr(T.num);
    if (t.k !== 'arr') t = arr(T.obj);
    if (t.el.k === 'null') t = arr(T.obj);
    if (!n.elements.length) return e(`new ${ty.str(t)}()`, t, P.pri, { fresh: true, empty: true });
    // [...a] and [...a, x]
    const first = n.elements[0];
    const cs = [];
    let head = '';
    n.elements.forEach((x, k) => {
      if (ts.isSpreadElement(x)) {
        const inner = this.spreadList(x.expression, t);
        if (x === first && !/^\(?[^?]*\? /.test(strip(inner.c)) && !inner.maybe) head = inner.c;
        else cs.push(`Js.Spread(${inner.c})`);
      } else if (ts.isOmittedExpression(x)) cs.push('default');
      else {
        const y = this.conv(this.x(x, t.el), t.el, x);
        cs.push(par(y, P.cond));
      }
      void k;
    });
    const open = `new ${ty.str(t)}${head ? `(${head})` : ''}`;
    const laid = t.el.k === 'obj' && cs.some((c) => c.startsWith('Js.Spread('));
    if (laid) return e(`Js.Laid(${open}${G} {${I}${L}${cs.join(`,${L}`)}${C}${i}${L}}${g})`, t, P.pri, { fresh: true });
    return e(cs.length ? `${open}${G} {${I}${L}${cs.join(`,${L}`)}${C}${i}${L}}${g}` : head ? open : open + '()', t, P.pri, { fresh: true });
  }
  /** Several values, some of them spread, as one list. */
  arrOf(xs, t) {
    const cs = xs.map((y) => (ts.isSpreadElement(y) ? `Js.Spread(${this.spreadList(y.expression, t).c})` : this.as(y, t.el)));
    const c = `new ${this.ty.str(t)} { ${cs.join(', ')} }`;
    return t.el.k === 'obj' && c.includes('Js.Spread(') ? `Js.Laid(${c})` : c;
  }
  spreadList(n, t) {
    const x = this.x(n, t);
    if (x.t.k === 'seq' || x.t.k === 'set') return x;
    if (x.t.k === 'map') {
      const v = t.k === 'arr' && t.el.k === 'tuple' && t.el.els[1];
      if (v && x.t.v.n && !v.n) return e(`${par(x, P.pri)}.AsList().ConvertAll(x => (x.Item1, x.Item2.Value))`, t, P.pri, { fresh: true });
      return x;
    }
    if (x.t.k === 'str') return e(`Js.Chars(${x.c})`, arr(T.str));
    const y = this.conv(x, t, n);
    return { ...y, maybe: x.maybe && !x.fresh };
  }
  propName(p) {
    const k = p.name;
    if (ts.isIdentifier(k) || ts.isStringLiteral(k) || ts.isNumericLiteral(k) || ts.isPrivateIdentifier(k)) return k.text;
    return null;
  }
  litTarget(n, want) {
    const ty = this.ty;
    const keys = n.properties.filter((p) => !ts.isSpreadAssignment(p)).map((p) => this.propName(p));
    // `...(c ? { r } : {})` may add a field too.
    const maybe = n.properties.filter((p) => ts.isSpreadAssignment(p) && ts.isConditionalExpression(unwrap(p.expression)))
      .flatMap((p) => [unwrap(p.expression).whenTrue, unwrap(p.expression).whenFalse].map(unwrap))
      .filter((o) => ts.isObjectLiteralExpression(o)).flatMap((o) => o.properties.filter((p) => !ts.isSpreadAssignment(p)).map((p) => this.propName(p)));
    const fits = (nd) => [...keys, ...maybe].every((k) => k === null || nd.props.has(k));
    const own = () => {
      const t = this.typeOf(n);
      return t;
    };
    let t = want;
    if (!t || t.k === 'tp' || t.k === 'void') {
      const ct = this.ck.getContextualType(n);
      t = ct ? ty.map(ct) : undefined;
      if (!t || !['cls', 'dict'].includes(t.k)) t = own();
    }
    if (t.k === 'obj') return dict(T.obj);
    if (t.k === 'dict') return t;
    if (t.k !== 'cls') return own();
    const nd = ty.real(t.node);
    if (nd.kind !== 'union') return fits(nd) ? t : own();
    // A union: the part this literal is one of.
    const ot = this.tsType(n);
    const parts = ty.concrete(nd).filter(fits);
    if (parts.length === 1) return { k: 'cls', node: parts[0] };
    const best = parts.find((m) => m.ts && this.ck.isTypeAssignableTo?.(ot, m.ts)) ?? parts.find((m) => [...m.props].every(([k, p]) => p.opt || keys.includes(k)));
    if (best) return { k: 'cls', node: best };
    return own();
  }
  objLit(n, want) {
    const ty = this.ty;
    let t = this.litTarget(n, want);
    if (t.k === 'dict') return this.tableLit(n, t);
    if (t.k === 'tp' && t.con) t = t.con;
    if (t.k !== 'cls') {
      this.err(n, 'literal of ' + ty.str(t));
      return NUL();
    }
    const nd = ty.real(t.node);
    nd.used = true;
    let base;
    const sets = new Map();
    const late = [];
    const o = 'o';
    const o1 = () => (late.o ??= this.temp(o));
    const val = (p, k) => {
      const pt = nd.props.get(k)?.t;
      if (!pt) this.err(p, `no field ${k} on ${ty.str(t)}`);
      if (ts.isShorthandPropertyAssignment(p)) return this.conv(this.ident(p.name), pt, p);
      if (ts.isMethodDeclaration(p)) return this.conv(this.lambda(p, pt), pt, p);
      if (ts.isGetAccessor(p)) return this.lambda(p, { k: 'fn', params: [], ret: pt });
      // `null` for "let go of it", next to leaving it out: an empty text (see `OrNone` in the schemas).
      if ((k === 'face' || k === 'hold') && pt?.k === 'str' && p.initializer.kind === K.NullKeyword) return e('""', T.str);
      return this.conv(this.x(p.initializer, pt), pt, p.initializer);
    };
    for (const p of n.properties) {
      if (!ts.isSpreadAssignment(p)) {
        const k = this.propName(p);
        if (k === null) {
          ty.add(ty.m.indexed, nd.key);
          const at = this.x(p.name.expression).c;
          late.push(`${o1()}[${at}] = ${this.as(p.initializer, this.indexType(nd))};`);
          continue;
        }
        const y = val(p, k);
        if (late.length) late.push(`${o1()}.${ident(k)} = ${y.c};`);
        else {
          sets.delete(k);
          sets.set(k, y);
        }
        continue;
      }
      const s = unwrap(p.expression);
      // ...(when ? { a } : {}) and ...(when && { a })
      const br = this.branches(s);
      if (br) {
        if (!br.a.properties.length && !br.b?.properties.length) continue;
        const has = (q) => q.properties.some((z) => ts.isSpreadAssignment(z));
        if (base || late.length || has(br.a) || (br.b && has(br.b))) {
          const part = (q) => this.lateSets(q, o1(), t, nd, val);
          const a = part(br.a);
          const b = br.b ? part(br.b) : [];
          const c = br.cond();
          if (!a.length) late.push(`if (!(${c.c})) {${I}${H}${b.join(H)}${i}${H}}`);
          else late.push(`if (${c.c}) {${I}${H}${a.join(H)}${i}${H}}${b.length ? ` else {${I}${H}${b.join(H)}${i}${H}}` : ''}`);
          continue;
        }
        const keys = [...new Set([...br.a.properties, ...(br.b?.properties ?? [])].map((z) => this.propName(z)))];
        let c = br.cond();
        let next = c;
        if (keys.length > 1 && /[(]/.test(strip(c.c))) {
          const v = this.temp('when');
          c = e(`Js.Let(${c.c}, out var ${v})`, T.bool);
          next = e(v, T.bool);
        }
        keys.forEach((k, ix) => {
          const pt = nd.props.get(k)?.t ?? T.obj;
          const pick = (q) => {
            const z = q?.properties.find((w) => this.propName(w) === k);
            return z ? val(z, k) : (sets.get(k) ?? e('null', pt, P.pri, { nul: true }));
          };
          const a = pick(br.a);
          const b = pick(br.b);
          let ac = par(a, P.cond + 1);
          if (isValue(pt) && a.nul) ac = `(${ty.str(opt(pt))})null`;
          let bc = par(b, P.cond);
          if (isValue(pt) && b.nul) bc = `(${ty.str(opt(pt))})null`;
          if (pt.k === 'obj' && !a.nul) ac = `(object)${par(a, P.un)}`;
          if (pt.k === 'fn' && !a.nul) ac = `(${ty.str(pt)})${par(a, P.un)}`;
          sets.delete(k);
          sets.set(k, e(`${G}${par(ix ? next : c, P.cond + 1)}${I}${L}? ${ac}${L}: ${bc}${i}${g}`, pt, P.cond));
        });
        continue;
      }
      // ...(a ? { x } : b ? { y } : z): each branch says what it sets, and leaves the rest alone.
      const leaves = (z) => (ts.isConditionalExpression(z) ? [...leaves(unwrap(z.whenTrue)), ...leaves(unwrap(z.whenFalse))] : [z]);
      if (ts.isConditionalExpression(s) && leaves(s).some(ts.isObjectLiteralExpression)) {
        const lay = (z) => {
          if (ts.isObjectLiteralExpression(z)) return this.lateSets(z, o1(), t, nd, val).join(H);
          if (!ts.isConditionalExpression(z)) return this.mergeInto(o1(), t, this.x(z), p);
          const c = this.condE(z.condition).c;
          const [a, b] = [lay(unwrap(z.whenTrue)), lay(unwrap(z.whenFalse))];
          if (!a) return b && `if (!(${c})) {${I}${H}${b}${i}${H}}`;
          return `if (${c}) {${I}${H}${a}${i}${H}}${b && ` else {${I}${H}${b}${i}${H}}`}`;
        };
        late.push(lay(s));
        continue;
      }
      const x = this.x(p.expression);
      if (!base && !sets.size && !late.length) base = x;
      else late.push(this.mergeInto(o1(), t, x, p));
    }
    const name = ty.nameOf(nd);
    let c;
    let head = '';
    if (base) {
      if (base.t.k === 'cls') {
        const b = ty.real(base.t.node);
        if (nd.kind === 'union') {
          this.err(n, 'copies a union into a union');
        }
        ty.addTo(ty.m.copies, nd.key, b.key);
        head = base.c;
      } else if (base.t.k === 'tp') {
        const tp = base.t;
        this.bound(base);
        const now = [...sets].map(([k, y]) => `${o1()}.${ident(k)} = ${y.c};`);
        late.unshift(...now);
        if (!late.length) return e(call('Js.Copy', base.c), tp);
        return this.make(e(call('Js.Copy', base.c), base.t), late, base.t);
      } else if (base.t.k === 'obj' || base.t.k === 'dict') {
        head = base.c;
        this.err(n, 'spreads ' + ty.str(base.t) + ' into ' + name);
      } else this.err(n, 'spreads ' + ty.str(base.t));
    }
    c = `new ${name}(${head})`;
    if (sets.size) {
      const parts = [...sets].map(([k, y]) => `${ident(k)} = ${y.nul ? 'null' : y.c}`);
      c = `new ${name}${head ? `(${head})` : ''}${G} {${I}${L}${parts.join(`,${L}`)}${C}${i}${L}}${g}`;
    }
    const r = e(c, { k: 'cls', node: nd }, P.pri, { lit: true });
    return late.length ? this.make(r, late, r.t) : r;
  }
  make(x, late, t) {
    return e(`Js.Make(${x.c}, ${late.o} =>${H}{${I}${H}${late.join(H)}${i}${H}})`, t, P.pri, { lit: true });
  }
  lateSets(q, o, t, nd, val) {
    return q.properties.map((z) => {
      if (ts.isSpreadAssignment(z)) return this.mergeInto(o, t, this.x(z.expression), z);
      const k = this.propName(z);
      return `${o}.${ident(k)} = ${val(z, k).c};`;
    });
  }
  /** `Object.assign(o, x)` */
  mergeInto(o, t, x, n) {
    const ty = this.ty;
    if (t.k === 'dict') return `${o}.Merge(${x.t.k === 'cls' ? this.conv(x, t, n).c : x.c});`;
    if (x.t.k === 'cls') {
      ty.addTo(ty.m.assigns, ty.real(t.node).key, ty.real(x.t.node).key);
      return `${o}.Assign(${x.c});`;
    }
    this.err(n, 'merges ' + ty.str(x.t));
    return `${o}.Assign(${x.c});`;
  }
  branches(s) {
    if (ts.isConditionalExpression(s)) {
      const a = unwrap(s.whenTrue);
      const b = unwrap(s.whenFalse);
      if (ts.isObjectLiteralExpression(a) && ts.isObjectLiteralExpression(b)) return { cond: () => this.condE(s.condition), a, b };
    }
    if (ts.isBinaryExpression(s) && s.operatorToken.kind === K.AmpersandAmpersandToken) {
      const a = unwrap(s.right);
      if (ts.isObjectLiteralExpression(a)) return { cond: () => this.condE(s.left), a };
    }
  }
  tableLit(n, t) {
    const ty = this.ty;
    const late = [];
    const o1 = () => (late.o ??= this.temp('o'));
    let head = '';
    const parts = [];
    const val = (p) => {
      if (ts.isShorthandPropertyAssignment(p)) return this.conv(this.ident(p.name), t.v, p);
      if (ts.isMethodDeclaration(p)) return this.conv(this.lambda(p, t.v), t.v, p);
      return this.conv(this.x(p.initializer, t.v), t.v, p.initializer);
    };
    const key = (p) => {
      const k = this.propName(p);
      return k !== null ? quote(k) : this.x(p.name.expression).c;
    };
    for (const p of n.properties) {
      if (!ts.isSpreadAssignment(p)) {
        const y = val(p);
        if (late.length) late.push(`${o1()}[${key(p)}] = ${y.c};`);
        else parts.push(`[${key(p)}] = ${y.c}`);
        continue;
      }
      const s = unwrap(p.expression);
      const br = this.branches(s);
      if (br) {
        const put = (q) =>
          (q?.properties ?? []).map((z) =>
            ts.isSpreadAssignment(z) ? this.mergeInto(o1(), t, this.x(z.expression), z) : `${o1()}[${key(z)}] = ${val(z).c};`,
          );
        const a = put(br.a);
        const b = put(br.b);
        late.push(`if (${br.cond().c}) {${I}${H}${a.join(H)}${i}${H}}${b.length ? ` else {${I}${H}${b.join(H)}${i}${H}}` : ''}`);
        continue;
      }
      const x = this.conv(this.x(p.expression, t), t, p);
      if (!head && !parts.length && !late.length) head = x.c;
      else late.push(`${o1()}.Merge(${x.c});`);
    }
    let c = `new ${ty.str(t)}(${head})`;
    if (parts.length) c = `new ${ty.str(t)}${head ? `(${head})` : ''}${G} {${I}${L}${parts.join(`,${L}`)}${C}${i}${L}}${g}`;
    const r = e(c, t, P.pri, { empty: !parts.length && !head && !late.length, fresh: true });
    return late.length ? this.make(r, late, t) : r;
  }

  // ---- functions
  /** Names the parameters and takes apart the ones written as patterns. Returns code for the top of the body. */
  params(f, types, scope) {
    const names = [];
    const top = [];
    f.parameters.forEach((p, k) => {
      const t = types[k];
      if (ts.isIdentifier(p.name)) {
        const s = this.ck.getSymbolAtLocation(p.name);
        const n = this.declare(s, p.name.text, scope);
        this.symT.set(s, t);
        names.push(n);
      } else {
        const n = this.declare(undefined, ts.isObjectBindingPattern(p.name) ? 'arg' : 'pair', scope);
        names.push(n);
        top.push(...this.takeApart(p.name, e(n, t), scope, true));
      }
    });
    return { names, top };
  }
  /** `const { a, b } = x` as separate variables. */
  takeApart(pat, x, scope, inline) {
    const out = [];
    const bind = (name, y, init) => {
      if (init) {
        const d = this.x(init, y.t);
        y = isValue(y.t) && !y.t.n ? y : e(`${par(y, P.nn + 1)} ?? ${par(this.conv(d, req(y.t), init), P.nn)}`, req(y.t), P.nn);
      }
      if (ts.isIdentifier(name)) {
        const s = this.ck.getSymbolAtLocation(name);
        if (inline && !init && !this.assigned(s, scope) && /^[\w.@[\]]+$/.test(y.c)) {
          this.names.set(s, y.c);
          this.symT.set(s, y.t);
          return;
        }
        const n = this.declare(s, name.text, scope);
        this.symT.set(s, y.t);
        out.push(`var ${n} = ${this.strict(y).c};`);
      } else {
        const v = this.temp('part');
        out.push(`var ${v} = ${y.c};`);
        out.push(...this.takeApart(name, e(v, y.t), scope, inline));
      }
    };
    if (ts.isObjectBindingPattern(pat)) {
      for (const el of pat.elements) {
        if (el.dotDotDotToken) {
          const t = this.typeOf(el.name);
          const s = this.ck.getSymbolAtLocation(el.name);
          const n = this.declare(s, el.name.text, scope);
          this.symT.set(s, t);
          if (x.t.k === 'dict') out.push(`var ${n} = ${x.c}.Without(${pat.elements.filter((z) => z !== el).map((z) => quote((z.propertyName ?? z.name).getText())).join(', ')});`);
          else if (t.k !== 'cls' || x.t.k !== 'cls') this.err(el, `rest of ${this.ty.str(x.t)} as ${this.ty.str(t)}`);
          else {
            this.ty.addTo(this.ty.m.copies, this.ty.real(t.node).key, this.ty.real(x.t.node).key);
            this.ty.real(t.node).used = true;
            out.push(`var ${n} = new ${this.ty.nameOf(this.ty.real(t.node))}(${x.c});`);
          }
          continue;
        }
        const key = (el.propertyName ?? el.name).getText().replace(/^['"]|['"]$/g, '');
        if (ts.isIdentifier(el.name) && /^_/.test(el.name.text)) continue;
        const nx = this.memberOf(x, key, el);
        bind(el.name, nx, el.initializer);
      }
    } else {
      pat.elements.forEach((el, k) => {
        if (ts.isOmittedExpression(el)) return;
        if (el.dotDotDotToken) return bind(el.name, e(`${x.c}.Slice(${k})`, x.t));
        let y;
        if (x.t.k === 'tuple') y = e(`${par(x, P.pri)}${x.t.n ? '.Value' : ''}.Item${k + 1}`, x.t.els[k] ?? T.obj);
        else if (x.t.k === 'arr' || x.t.k === 'f64') {
          const tt = this.tsType(el.name);
          const may = !el.initializer ? tt.flags & ts.TypeFlags.Undefined || (tt.types ?? []).some((z) => z.flags & ts.TypeFlags.Undefined) : true;
          const elT = x.t.k === 'f64' ? T.num : x.t.el;
          // `list as [A, B]` is a promise nobody keeps: the list may still be empty.
          const said = pat.parent.initializer && ts.isAsExpression(pat.parent.initializer) && !isValue(elT);
          y = may || said ? e(`${par(x, P.pri)}.At(${k})`, may ? opt(elT) : elT) : e(`${par(x, P.pri)}[${k}]`, elT);
        } else {
          this.err(pat, 'takes apart ' + this.ty.str(x.t));
          y = e('null', T.obj);
        }
        bind(el.name, y, el.initializer);
      });
    }
    return out;
  }
  memberOf(x, key, n) {
    const ty = this.ty;
    x = this.bound(x);
    if (x.t.k === 'cls') {
      const nd = ty.real(x.t.node);
      const p = nd.props.get(key);
      if (p) return e(`${par(x, P.pri)}.${ident(key)}`, ty.fresh(p.t));
    }
    if (x.t.k === 'dict') return e(`${par(x, P.pri)}[${quote(key)}]`, x.t.v);
    if (key === 'length') return e(`${par(x, P.pri)}.Count`, T.num, P.pri, { int: true });
    this.err(n, `takes ${key} from ${ty.str(x.t)}`);
    return e('null', T.obj);
  }
  assigned(s, scope) {
    let hit = false;
    const v = (n) => {
      if (hit) return;
      if (ts.isBinaryExpression(n) && n.operatorToken.kind >= K.FirstAssignment && n.operatorToken.kind <= K.LastAssignment && ts.isIdentifier(unwrap(n.left)) && this.ck.getSymbolAtLocation(unwrap(n.left)) === s) hit = true;
      if ((ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) && ts.isIdentifier(n.operand) && [K.PlusPlusToken, K.MinusMinusToken].includes(n.operator) && this.ck.getSymbolAtLocation(n.operand) === s) hit = true;
      ts.forEachChild(n, v);
    };
    v(scope);
    return hit;
  }
  lambda(n, want) {
    const f = want?.k === 'fn' ? want : undefined;
    const own = this.ck.getSignatureFromDeclaration(n);
    const types = n.parameters.map((p, k) => {
      if (f && k < f.params.length) return f.params[k];
      let t = this.typeOf(p, 'Arg');
      if (p.questionToken || p.initializer) t = opt(t);
      return t;
    });
    let ret = f ? f.ret : this.ty.map(own.getReturnType());
    if (ret.k === 'null') ret = T.void;
    const outer = this.ctx;
    this.ctx = this.newCtx(ret, outer);
    this.ctx.tmp = outer?.tmp ?? 0;
    const { names, top } = this.params(n, types, n);
    if (f) while (names.length < f.params.length) names.push(this.temp('_'));
    const head = names.length === 1 ? names[0] : `(${names.join(', ')})`;
    let c;
    if (ts.isBlock(n.body)) {
      const b = [...top, ...this.stmts(n.body.statements)];
      if (this.falls(n) && ret.k !== 'void') b.push(`return ${isValue(ret) && !ret.n ? 'default' : 'null'};`);
      c = `${head} =>${H}${this.block(b)}`;
    } else if (top.length) {
      const y = this.conv(this.x(n.body, ret), ret, n.body);
      c = `${head} =>${H}${this.block([...top, ret.k === 'void' ? this.exprStmt(n.body) : `return ${this.lamRet(y, ret)};`])}`;
    } else {
      const st = ret.k === 'void' ? this.exprStmt(n.body) : null;
      if (st !== null) {
        c = /^[^;{]*;$/s.test(strip(st)) && !/^(if|for|foreach|while|var) ?\(?/.test(st) ? `${head} => ${st.slice(0, -1)}` : `${head} =>${H}${this.block([st])}`;
      } else {
        const y = this.conv(this.x(n.body, ret), ret, n.body);
        c = `${head} => ${this.lamRet(y, ret)}`;
      }
    }
    const used = this.ctx.tmp;
    this.ctx = outer;
    if (outer) outer.tmp = Math.max(outer.tmp, used);
    return e(c, { k: 'fn', params: f ? f.params : types, ret }, P.asg);
  }
  /** A returned value whose type C# has to work out by itself. */
  lamRet(y, ret) {
    const s = this.strict(y);
    if (y.nul) return `(${this.ty.str(ret)})null`;
    if (ret.n && !y.t.n) return `(${this.ty.str(ret)})${par(s, P.un)}`;
    if (ret.n && /^-?[\w.]+d?$/.test(s.c) && /^-?\d/.test(s.c)) return `(${this.ty.str(ret)})${par(s, P.un)}`;
    if (ret.k === 'tuple' && !y.up && /^\(/.test(s.c) && ret.els.some((t) => t.k === 'obj' || t.n || (t.k === 'cls' && this.ty.isIface(this.ty.real(t.node))))) return `(${this.ty.str(ret)})${par(s, P.un)}`;
    if (ret.k === 'obj' && y.was) return `(object)${par(s, P.un)}`;
    if (ret.k === 'cls' && this.ty.isIface(this.ty.real(ret.node)) && (y.lit || y.up)) return `(${this.ty.str(ret)})${par(s, P.un)}`;
    return s.c;
  }
  falls(f) {
    return !!(f.flags & 1024) || (f.body && ts.isBlock(f.body) && f.body.endFlowNode && !(f.body.statements.length && this.ends(f.body.statements[f.body.statements.length - 1])));
  }
  /** Whether nothing can come after this statement. */
  ends(s) {
    if (!s) return false;
    if (ts.isReturnStatement(s) || ts.isThrowStatement(s) || ts.isBreakStatement(s) || ts.isContinueStatement(s)) return true;
    if (ts.isBlock(s)) return this.ends(s.statements[s.statements.length - 1]);
    if (ts.isIfStatement(s)) return !!s.elseStatement && this.ends(s.thenStatement) && this.ends(s.elseStatement);
    if (ts.isTryStatement(s)) return this.ends(s.tryBlock) && (!s.catchClause || this.ends(s.catchClause.block));
    if (ts.isSwitchStatement(s))
      return s.caseBlock.clauses.some(ts.isDefaultClause) && s.caseBlock.clauses.every((c, k, all) => (c.statements.length ? c.statements.some((z) => ts.isReturnStatement(z) || ts.isThrowStatement(z)) || this.returns(c) : k < all.length - 1));
    if (ts.isWhileStatement(s) || (ts.isForStatement(s) && !s.condition)) return ts.isForStatement(s) || s.expression.kind === K.TrueKeyword;
    return false;
  }
  returns(c) {
    const l = c.statements[c.statements.length - 1];
    return !!l && !ts.isBreakStatement(l) && this.ends(l);
  }
  /** The text of a function: `static double Foo(double a, string b = null)` and its body. */
  method(f, name, mods, generic = '') {
    const q = this.sigOf(f);
    const outer = this.ctx;
    this.ctx = this.newCtx(q.ret, outer);
    if (outer) this.ctx.tmp = outer.tmp;
    const { names, top } = this.params(f, q.params.map((p) => p.t), f);
    const pre = [];
    const ps = f.parameters.map((p, k) => {
      const sp = q.params[k];
      const t = this.ty.str(sp.t);
      if (sp.rest) return `${t} ${names[k]} = null`;
      if (sp.lit) return `${t} ${names[k]}${sp.late ? '' : ` = ${this.as(sp.lit, sp.t)}`}`;
      if (sp.init) {
        const s = ts.isIdentifier(p.name) && this.ck.getSymbolAtLocation(p.name);
        if (isValue(sp.t)) {
          const inner = names[k];
          names[k] = this.declare(undefined, inner.replace('@', '') + 'Given', f);
          pre.push(`${this.ty.str(req(sp.t))} ${inner} = ${names[k]} ?? ${this.as(sp.init, req(sp.t), P.nn)};`);
          if (s) this.symT.set(s, req(sp.t));
        } else pre.push(`${names[k]} ??= ${this.as(sp.init, sp.t)};`);
        return `${t} ${names[k]}${sp.late ? '' : ' = null'}`;
      }
      return `${t} ${names[k]}${sp.opt && !sp.late ? ' = null' : ''}`;
    });
    // Two parameters with the same name can't be in C#.
    const body0 = [...pre, ...top];
    const where = (f.typeParameters ?? [])
      .map((tp) => {
        const m = this.ty.map(this.ck.getTypeAtLocation(tp));
        if (m.k !== 'tp') return '';
        if (m.con) {
          const nd = this.ty.real(m.con.node);
          this.ty.add(this.ty.m.ifaces, nd.key);
          return ` where ${tp.name.text} : ${this.ty.typeName(nd)}`;
        }
        // `T | undefined`: only a class can be nothing without changing its type.
        const rt = this.ck.getSignatureFromDeclaration(f).getReturnType();
        if (rt.isUnion() && rt.types.some((z) => z.symbol?.name === tp.name.text && z.flags & ts.TypeFlags.TypeParameter) && rt.types.some((z) => z.flags & ts.TypeFlags.Undefined)) return ` where ${tp.name.text} : class`;
        return '';
      })
      .join('');
    const gens = (f.typeParameters ?? []).filter((tp) => this.ty.map(this.ck.getTypeAtLocation(tp)).k === 'tp').map((tp) => tp.name.text);
    generic ||= gens.length ? `<${gens.join(', ')}>` : '';
    let ret = this.ty.str(q.ret);
    if (q.ret.k === 'seq' && f.asteriskToken) ret = this.ty.str(q.ret);
    const head = `${mods}${ret} ${name}${generic}(${list(ps)})${where}`;
    let out;
    if (ts.isBlock(f.body)) {
      const b = [...body0, ...this.stmts(f.body.statements)];
      if (this.falls(f) && q.ret.k !== 'void' && !f.asteriskToken) b.push(`return ${isValue(q.ret) && !q.ret.n ? 'default' : q.ret.k === 'tp' ? 'default' : 'null'};`);
      out = `${head}${H}${this.block(b)}`;
    } else if (body0.length) {
      out = `${head}${H}${this.block([...body0, q.ret.k === 'void' ? this.exprStmt(f.body) : `return ${this.as(f.body, q.ret)};`])}`;
    } else if (q.ret.k === 'void') {
      const st = this.exprStmt(f.body);
      out = /^[^;{]*;$/s.test(strip(st)) && !/^(if|for|foreach|while|var) ?\(?/.test(st) ? `${G}${head} =>${I}${L}${st}${i}${g}` : `${head}${H}${this.block([st])}`;
    } else out = `${G}${head} =>${I}${L}${this.as(f.body, q.ret)};${i}${g}`;
    const used = this.ctx.tmp;
    this.ctx = outer;
    if (outer) outer.tmp = Math.max(outer.tmp, used);
    return out;
  }
  /** `T Do<T>(Func<T> run)` also as `void Do(Action run)`, for a `run` that returns nothing. */
  twin(f, name, mods) {
    const q = this.sigOf(f);
    if (f.typeParameters?.length !== 1 || q.ret.k !== 'tp' || q.ret.con) return;
    const at = q.params.findIndex((p) => p.t.k === 'fn' && p.t.ret.k === 'tp');
    if (at < 0 || q.params.some((p, k) => k !== at && this.hasTp(p.t))) return;
    const ns = f.parameters.map((p) => ident(p.name.getText()));
    const run = q.params[at].t;
    const as = run.params.map((_, k) => `a${k + 1}`);
    const ps = q.params.map((p, k) => `${this.ty.str(k === at ? { ...run, ret: T.void } : p.t)} ${ns[k]}`);
    const given = as.length === 1 ? as[0] : `(${as.join(', ')})`;
    return `${mods}void ${name}(${ps.join(', ')}) =>${I}${H}${name}(${ns.map((x, k) => (k === at ? `${given} => { ${x}(${as.join(', ')}); return true; }` : x)).join(', ')});${i}`;
  }
  block(lines) {
    return `{${I}${lines.length ? H : ''}${lines.join(H)}${i}${H}}`;
  }

  // ---- calls
  /** Code for the arguments of a call to one of our own functions. */
  args(n, q, res) {
    const given = n.arguments ?? [];
    const out = [];
    q.params.forEach((p, k) => {
      if (k && given[k - 1] && ts.isSpreadElement(given[k - 1])) return;
      if (p.rest) {
        const rest = given.slice(k);
        if (!rest.length) return;
        const fake = rest.map((a) => (ts.isSpreadElement(a) ? `Js.Spread(${this.spreadList(a.expression, p.t).c})` : this.as(a, p.t.el)));
        out.push(rest.length === 1 && ts.isSpreadElement(rest[0]) ? this.as(rest[0].expression, p.t) : `new ${this.ty.str(p.t)} { ${fake.join(', ')} }`);
        return;
      }
      const a = given[k];
      if (!a) {
        if (p.late || given.length > k) out.push('null');
        return;
      }
      if (ts.isSpreadElement(a)) {
        const x = this.x(a.expression);
        const many = q.params.length - k;
        if (x.t.k !== 'arr' || given.length > k + 1) this.err(a, 'spread argument');
        const keep = this.keep(x);
        for (let j = 0; j < many; j++) out.push(this.conv(e(`${par(j ? keep.again : keep.first, P.pri)}[${j}]`, x.t.el), q.params[k + j].t, a).c);
        return;
      }
      let want = p.t;
      if (this.hasTp(want)) {
        const s = res?.getParameters()[k];
        want = s ? this.ty.map(this.ck.getTypeOfSymbolAtLocation(s, n)) : undefined;
        if (want && !this.hasTp(want)) {
          this.need(p.t, want);
        }
        if (want?.k === 'obj' || want?.k === 'null') want = undefined;
      }
      if (p.lit) {
        const x = this.x(a, want);
        if (x.nul) out.push(this.as(p.lit, p.t));
        else if (isValue(x.t) ? x.t.n : p.t.k === 'str' && (x.maybe || this.mayMiss(a))) out.push(par(e(`${par(x.t.k === 'obj' ? this.conv(x, p.t, a) : x, P.nn + 1)} ?? ${this.as(p.lit, p.t)}`, p.t, P.nn), 0));
        else out.push(this.conv(x, want, a).c);
        return;
      }
      const y = this.conv(this.x(a, want), want, a);
      out.push(this.hasTp(p.t) ? this.strict(y).c : y.c);
    });
    while (out.length && out[out.length - 1] === 'null' && q.params[out.length - 1]?.opt && !q.params[out.length - 1].late) out.pop();
    return out;
  }
  hasTp(t) {
    if (!t) return false;
    if (t.k === 'tp') return true;
    return [t.el, t.v, t.key, t.ret, ...(t.params ?? []), ...(t.els ?? [])].some((x) => x && this.hasTp(x));
  }
  /** What stands in for a type parameter has to have the fields it asks for. */
  need(p, got) {
    if (p.k === 'tp' && p.con && got.k === 'cls') this.ty.flow(got.node, p.con.node);
    if (p.k === 'arr' && got.k === 'arr') this.need(p.el, got.el);
    if (p.k === 'tp' && p.con && got.k === 'cls') this.ty.add(this.ty.m.ifaces, this.ty.real(p.con.node).key);
  }
  callE(n, want) {
    const f = n.expression;
    const q = !!n.questionDotToken;
    if (ts.isPropertyAccessExpression(f)) {
      const ob = f.expression;
      if (ts.isIdentifier(ob) && !this.modules.has(this.declOf(this.sym(ob))?.getSourceFile().fileName)) {
        const r = staticCall(this, n, ob.text, f.name.text, want);
        if (r) return r;
      }
      if (/^Zod|^\$Zod/.test(this.tsType(ob).symbol?.name ?? '')) return this.zodCall(n, ob, f.name.text);
      let x = this.x(ob);
      if (['obj', 'null'].includes(x.t.k)) {
        const nt = this.typeOf(ob);
        if (nt.k !== 'obj') x = this.conv(x, nt, ob);
      }
      const dot = f.questionDotToken ? '?.' : '.';
      const chain = !!f.questionDotToken || x.chain;
      const fin = (r) => (r && chain ? { ...r, chain: true, maybe: true, t: isValue(r.t) ? opt(r.t) : r.t, int: false } : r);
      if (x.t.k === 'arr' || x.t.k === 'f64' || x.t.k === 'u8' || x.t.k === 'i32') return fin(arrayCall(this, n, x, dot, f.name.text, want));
      if (x.t.k === 'seq') return fin(arrayCall(this, n, e(`${par(x, P.pri)}${dot}AsList()`, arr(x.t.el), P.pri, { fresh: true }), '.', f.name.text, want));
      if (x.t.k === 'str') return fin(stringCall(this, n, x, dot, f.name.text));
      if (['map', 'set', 'weak'].includes(x.t.k)) return fin(mapCall(this, n, x, dot, f.name.text, want));
      if (x.t.k === 're') {
        if (f.name.text === 'test') return e(`${par(x, P.pri)}.IsMatch(${this.as(n.arguments[0], T.str)})`, T.bool);
        if (f.name.text === 'exec') return e(call('Js.Exec', x.c, this.as(n.arguments[0], T.str)), { ...arr(T.str), match: true }, P.pri, { maybe: true });
      }
      if (x.t.k === 'num') {
        const a = n.arguments[0];
        if (f.name.text === 'toFixed') return e(call('Js.ToFixed', this.conv(x, T.num, ob).c, a ? this.num(a) : '0'), T.str);
        if (f.name.text === 'toString') return e(a ? call('Js.ToRadix', x.c, this.num(a)) : call('Js.Str', x.c), T.str);
        if (f.name.text === 'toLocaleString') return e(call('Js.Commas', x.c), T.str);
      }
      if (x.t.k === 'cls' && (this.ty.real(x.t.node).kind === 'native' || this.ty.real(x.t.node).hand)) {
        const s = this.ck.getSymbolAtLocation(f.name);
        const d = this.declOf(s);
        const c = `${par(x, P.pri)}${dot}${pascal(f.name.text)}`;
        const res = this.ck.getResolvedSignature(n);
        const sg = d && ts.isMethodDeclaration(d) ? this.sigOf(d) : null;
        const as = sg
          ? this.args(n, sg, res)
          : n.arguments.flatMap((a) => {
              if (!ts.isSpreadElement(a)) {
                const y = this.x(a);
                const nt = this.typeOf(a);
                return [y.t.k === 'obj' && !['obj', 'null'].includes(nt.k) ? this.conv(y, nt, a).c : y.c];
              }
              const y = this.keep(this.x(a.expression));
              return res.getParameters().map((_, j) => `${par(j ? y.again : y.first, P.pri)}[${j}]`);
            });
        const t = sg ? sg.ret : this.ty.map(res.getReturnType());
        return e(call(c, ...as), chain ? opt(t) : t, P.pri, { chain, maybe: chain });
      }
    }
    // One of our own functions, by name.
    if (ts.isIdentifier(f)) {
      const s = this.sym(f);
      const d = this.declOf(s);
      const fn = this.fnOf(d);
      const res = this.ck.getResolvedSignature(n);
      if (fn && this.modules.has(d.getSourceFile().fileName)) {
        const sg = this.sigOf(fn);
        if (/^Zod/.test(res.getReturnType().symbol?.name ?? '')) return NUL();
        const as = this.args(n, sg, res);
        let t = sg.ret;
        if (this.hasTp(t)) {
          t = this.ty.map(res.getReturnType());
          if (sg.ret.k === 'tp' && want && t.k === 'obj') t = want;
        }
        return e(call(fn.body ? this.ref(f) : 'Js.' + pascal(f.text), ...as), t, P.pri, { maybe: true });
      }
      if (!d || !this.modules.has(d.getSourceFile().fileName)) {
        const r = staticCall(this, n, '', f.text, want);
        if (r) return r;
      }
    }
    // A function held in a variable or field.
    let x = this.x(f);
    if (x.t.k !== 'fn') x = this.conv(x, this.ty.map(this.ck.getNonNullableType(this.tsType(f))), f);
    if (x.t.k !== 'fn') {
      this.err(n, 'calls ' + this.ty.str(x.t));
      return e(call(x.c), this.typeOf(n));
    }
    const sp = n.arguments.find(ts.isSpreadElement);
    if (sp) {
      const y = this.keep(this.x(sp.expression));
      if (n.arguments.length > 1) this.err(n, 'spread argument');
      return e(call(par(x, P.pri), ...x.t.params.map((_, j) => `${par(j ? y.again : y.first, P.pri)}[${j}]`)), x.t.ret, P.pri, { maybe: true });
    }
    const as = x.t.params.map((t, k) => (n.arguments[k] ? this.as(n.arguments[k], t) : 'null'));
    const c = ts.isArrowFunction(unwrap(f)) || ts.isFunctionExpression(unwrap(f)) ? `((${this.ty.str(x.t)})(${x.c}))` : par(x, P.pri);
    if (q || x.chain) {
      const t = x.t.ret;
      return e(call(`${c}${q ? '?' : ''}.Invoke`, ...as), isValue(t) ? opt(t) : t, P.pri, { chain: true, maybe: true });
    }
    return e(call(c, ...as), x.t.ret, P.pri, { maybe: true });
  }
  mod2(d) {
    return this.modules.get(d.getSourceFile().fileName);
  }
  zodCall(n, ob, name) {
    const s = ts.isIdentifier(ob) ? ob.text : '?';
    const t = this.typeOf(n);
    if (name === 'parse') return e(call(`Schemas.Parse<${this.ty.str(t)}>`, `Schemas.${s}`, this.as(n.arguments[0], T.obj)), t);
    if (name === 'safeParse') {
      const data = this.ty.map(this.tsType(n));
      return e(call(`Schemas.SafeParse<${this.ty.str(this.zodOut(ob))}>`, `Schemas.${s}`, this.as(n.arguments[0], T.obj)), { ...data, safe: true });
    }
    this.err(n, 'zod ' + name);
    return NUL();
  }
  zodOut(ob) {
    const p = this.ck.getPropertyOfType(this.tsType(ob), '_output');
    return p ? this.ty.map(this.ck.getTypeOfSymbol(p)) : T.obj;
  }
  newE(n, want) {
    const name = n.expression.getText();
    const a = n.arguments ?? [];
    const own = this.typeOf(n);
    const t = want && want.k === own.k ? want : own;
    const ts0 = this.ty.str(t);
    switch (name) {
      case 'Map':
        if (!a.length) return e(`new ${ts0}()`, t, P.pri, { empty: true });
        return e(`new ${ts0}(${this.x(a[0], arr({ k: 'tuple', els: [t.key, t.v] })).c})`, t);
      case 'Set': {
        if (!a.length || a[0].kind === K.NullKeyword) return e(`new ${ts0}()`, t);
        const x = this.x(a[0], arr(t.el));
        return e(`new ${ts0}(${x.t.k === 'str' ? `Js.Chars(${x.c})` : x.t.k === 'arr' ? this.conv(x, arr(t.el), a[0]).c : x.c})`, t);
      }
      case 'WeakMap':
      case 'WeakSet':
        return e(`new ${ts0}()`, t);
      case 'Error':
      case 'TypeError':
      case 'RangeError':
        return e(`new Exception(${a[0] ? this.as(a[0], T.str) : ''})`, T.err);
      case 'Float64Array':
      case 'Uint8Array':
      case 'Uint32Array':
      case 'Int32Array':
      case 'Float32Array': {
        const x = this.x(a[0]);
        const el = { u8: 'byte', i32: 'int' }[own.k] ?? 'double';
        if (x.t.k === 'num') return e(`new ${el}[${this.ix(a[0])}]`, own);
        return e(`${{ u8: 'Js.U8', i32: 'Js.I32' }[own.k] ?? 'Js.F64'}(${x.c})`, own);
      }
      case 'Array':
        return e(call(`Js.Filled<${this.ty.str(t.el)}>`, a[0] ? this.num(a[0]) : '0', 'default'), t, P.pri, { fresh: true });
      case 'RegExp':
        return e(call('Js.Re', this.as(a[0], T.str), a[1] ? this.as(a[1], T.str) : '""'), T.re);
    }
    if (own.k === 'cls') {
      const d = this.declOf(this.sym(n.expression));
      const ctor = d?.members?.find(ts.isConstructorDeclaration);
      const as = ctor ? this.args(n, this.sigOf(ctor)) : [];
      this.ty.real(own.node).used = true;
      return e(call(`new ${this.ty.nameOf(this.ty.real(own.node))}`, ...as), own);
    }
    this.err(n, 'new ' + name);
    return NUL();
  }

  // ---- statements
  comments(n, first) {
    const text = n.getSourceFile().text;
    const out = [];
    for (const r of ts.getLeadingCommentRanges(text, n.getFullStart()) ?? []) {
      if (!first && r.pos === n.getFullStart() && !text.slice(n.getFullStart(), r.pos).includes('\n') && r.pos !== 0 && text[r.pos - 1] !== '\n') {
        // Follows the code before it on the same line.
      }
      const s = text.slice(r.pos, r.end);
      if (/prettier-ignore|eslint-disable|@ts-/.test(s)) continue;
      if (s.startsWith('/**')) {
        const body = s.slice(3, -2).split('\n').map((l) => l.replace(/^\s*\*? ?/, '').trimEnd()).filter((l, k, all) => l || (k && k < all.length - 1));
        const esc = body.map((l) => l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
        if (esc.length === 1) out.push(`/// <summary>${esc[0]}</summary>`);
        else out.push('/// <summary>', ...esc.map((l) => '/// ' + l), '/// </summary>');
      } else if (s.startsWith('/*')) out.push(...s.slice(2, -2).split('\n').map((l) => '// ' + l.replace(/^\s*\*? ?/, '')));
      else out.push(s);
    }
    return out;
  }
  gap(n) {
    // An empty line before this statement in the source is kept.
    const text = n.getSourceFile().text;
    const lead = text.slice(n.getFullStart(), n.getStart());
    return /\n[ \t]*\r?\n/.test(lead);
  }
  stmts(xs) {
    const out = [];
    xs.forEach((s, k) => {
      const c = this.stmt(s);
      if (!c.length) return;
      if (k && this.gap(s)) out.push('');
      const notes = this.comments(s).map((l) => (l.startsWith('/// ') ? '// ' + l.replace(/^\/\/\/ (<\/?summary>)?/, '').replace('</summary>', '') : l)).filter((l) => l.trim() !== '//');
      out.push(...notes, ...c);
    });
    return out;
  }
  body(s) {
    // The part under an if or a loop.
    if (ts.isBlock(s)) return H + this.block(this.stmts(s.statements));
    const c = this.stmt(s);
    if (c.length === 1 && !c[0].includes(H) && !/^(if|for|foreach|while|var) ?\(?/.test(c[0])) return `${I}${L}${c[0]}${i}`;
    return H + this.block(c);
  }
  stmt(s) {
    switch (s.kind) {
      case K.VariableStatement:
        return this.varDecls(s.declarationList);
      case K.ExpressionStatement: {
        const c = this.exprStmt(s.expression);
        return c ? [c] : [];
      }
      case K.IfStatement: {
        let c = `${G}if (${G}${I}${this.cond(s.expression)}${i}${g})${this.body(s.thenStatement)}${g}`;
        if (s.elseStatement) {
          if (ts.isIfStatement(s.elseStatement)) c += H + 'else ' + this.stmt(s.elseStatement).join(H);
          else c += `${H}${G}else${this.body(s.elseStatement)}${g}`;
        }
        return [c];
      }
      case K.ReturnStatement: {
        const r = this.ctx.ret ?? T.void;
        if (this.ctx.iter) return ['yield break;'];
        if (!s.expression) return [r.k === 'void' ? 'return;' : `return ${isValue(r) && !r.n ? 'default' : 'null'};`];
        if (r.k === 'void') {
          const c = this.exprStmt(s.expression);
          return c ? [c, 'return;'] : ['return;'];
        }
        const y = this.conv(this.x(s.expression, r), r, s.expression);
        return [`return ${this.ctx.outer ? this.lamRet(y, r) : y.c};`];
      }
      case K.Block:
        return [this.block(this.stmts(s.statements))];
      case K.ForStatement:
        return this.forStmt(s);
      case K.ForOfStatement:
        return this.forOf(s);
      case K.ForInStatement: {
        const d = s.initializer.declarations[0];
        const x = this.x(s.expression);
        const sm = this.ck.getSymbolAtLocation(d.name);
        const n = this.declare(sm, d.name.text, s);
        this.symT.set(sm, T.str);
        return [`foreach (var ${n} in ${x.t.k === 'dict' && !this.mayMiss(s.expression) ? `${x.c}.Keys()` : `Js.Keys(${x.c})`})${this.body(s.statement)}`];
      }
      case K.WhileStatement:
        return [`${G}while (${this.cond(s.expression)})${this.body(s.statement)}${g}`];
      case K.DoStatement:
        return [`do${this.body(s.statement)}${H}while (${this.cond(s.expression)});`];
      case K.BreakStatement:
        return [s.label ? `goto ${s.label.text}End;` : 'break;'];
      case K.ContinueStatement:
        return [s.label ? `goto ${s.label.text}Next;` : 'continue;'];
      case K.LabeledStatement: {
        const c = this.stmt(s.statement);
        return [...c, `${s.label.text}End:;`];
      }
      case K.SwitchStatement:
        return this.switchStmt(s);
      case K.ThrowStatement:
        return [`throw ${this.x(s.expression).c};`];
      case K.TryStatement: {
        let c = `try${H}${this.block(this.stmts(s.tryBlock.statements))}`;
        if (s.catchClause) {
          const v = s.catchClause.variableDeclaration;
          let n = '';
          if (v) {
            const sm = this.ck.getSymbolAtLocation(v.name);
            n = ' (Exception ' + this.declare(sm, v.name.text, s.catchClause) + ')';
            this.symT.set(sm, T.err);
          }
          c += `${H}catch${n}${H}${this.block(this.stmts(s.catchClause.block.statements))}`;
        }
        if (s.finallyBlock) c += `${H}finally${H}${this.block(this.stmts(s.finallyBlock.statements))}`;
        return [c];
      }
      case K.FunctionDeclaration: {
        const sm = this.ck.getSymbolAtLocation(s.name);
        const n = this.names.get(sm) ?? this.declare(sm, pascal(s.name.text), this.scopeOf(s));
        return [this.method(s, n, '')];
      }
      case K.TypeAliasDeclaration:
      case K.InterfaceDeclaration:
      case K.EmptyStatement:
        return [];
    }
    this.err(s, 'statement ' + K[s.kind]);
    return [];
  }
  exprStmt(x) {
    const u = unparen(x);
    if (ts.isYieldExpression(u) && u.asteriskToken) {
      this.ctx.iter = true;
      const v = this.temp('each');
      return `foreach (var ${v} in ${this.x(u.expression).c}) yield return ${v};`;
    }
    if (ts.isBinaryExpression(u)) {
      const o = u.operatorToken.kind;
      if (o === K.AmpersandAmpersandToken) return `if (${this.cond(u.left)}) ${this.exprStmt(u.right)}`;
      if (o === K.BarBarToken) return `if (${this.notE(u.left).c}) ${this.exprStmt(u.right)}`;
      if (o === K.QuestionQuestionToken) return `if (${this.x(u.left).c} == null) ${this.exprStmt(u.right)}`;
      if (o === K.CommaToken) return this.exprStmt(u.left) + H + this.exprStmt(u.right);
    }
    if (ts.isConditionalExpression(u)) {
      const [yes, no] = [this.exprStmt(u.whenTrue), this.exprStmt(u.whenFalse)];
      if (!yes) return no ? `if (${this.notE(u.condition).c}) ${no}` : this.exprStmt(u.condition);
      return `if (${this.cond(u.condition)}) ${yes}${no ? `${H}else ${no}` : ''}`;
    }
    if (ts.isVoidExpression(u)) return ts.isIdentifier(u.expression) || ts.isNumericLiteral(u.expression) ? '' : this.exprStmt(u.expression);
    if (ts.isNonNullExpression(u) || ts.isAsExpression(u)) return this.exprStmt(u.expression);
    if (ts.isDeleteExpression(u)) return this.del(u);
    if (ts.isYieldExpression(u)) {
      this.ctx.iter = true;
      return `yield return ${this.as(u.expression, this.ctx.ret.el)};`;
    }
    if (u.kind === K.Identifier || u.kind === K.NullKeyword || ts.isObjectLiteralExpression(u) || ts.isLiteralExpression(u)) return '';
    if (ts.isCallExpression(u) && ts.isPropertyAccessExpression(u.expression)) {
      const ob = u.expression.expression;
      if (ob.getText() === 'Object' && u.expression.name.text === 'assign') return this.assignStmt(u);
      const r = this.pushStmt(u);
      if (r) return r;
    }
    const y = this.x(u, T.void);
    if (y.nul) return '';
    if (y.stmt) return y.stmt;
    if (y.p === P.cond || y.p === P.nn || y.p === P.un && !/^(\+\+|--)/.test(y.c) || y.p > P.asg && y.p < P.un) return `Js.Run(${y.c});`;
    return y.c + ';';
  }
  pushStmt(u) {
    const f = u.expression;
    if (f.name.text !== 'push' && f.name.text !== 'unshift') return;
    let x = this.x(f.expression);
    if (x.t.k === 'obj') x = this.conv(x, this.typeOf(f.expression), f);
    if (x.t.k !== 'arr') return;
    const q = f.questionDotToken ? '?.' : '.';
    const c = par(x, P.pri);
    const a = u.arguments;
    if (!a.length) return '';
    const spread = (y) => this.spreadList(y.expression, x.t).c;
    if (f.name.text === 'push') {
      if (a.length > 1 && !/^[\w.@]+$/.test(c)) return `${c}${q}AddRange(new ${this.ty.str(x.t)} { ${a.map((y) => (ts.isSpreadElement(y) ? `Js.Spread(${spread(y)})` : this.as(y, x.t.el))).join(', ')} });`;
      return a.map((y) => (ts.isSpreadElement(y) ? `${c}${q}AddAll(${spread(y)});` : `${c}${q}${call('Add', this.as(y, x.t.el))};`)).join(H);
    }
    if (a.length === 1 && !ts.isSpreadElement(a[0])) return `${c}${q}Insert(0, ${this.as(a[0], x.t.el)});`;
    return `${c}${q}InsertRange(0, new ${this.ty.str(x.t)} { ${a.map((y) => (ts.isSpreadElement(y) ? `Js.Spread(${spread(y)})` : this.as(y, x.t.el))).join(', ')} });`;
  }
  assignStmt(u) {
    const [to, ...from] = u.arguments;
    const x = this.x(to);
    const out = [];
    for (const s of from) {
      const lit = unwrap(s);
      if (ts.isObjectLiteralExpression(lit) && x.t.k === 'cls' && !lit.properties.some(ts.isSpreadAssignment) && /^[\w.@]+$/.test(x.c)) {
        const nd = this.ty.real(x.t.node);
        const rows = lit.properties.map((p) => {
          const k = this.propName(p);
          if (k === null) this.err(p, 'assigns a worked out name');
          const pt = nd.props.get(k)?.t;
          if (!pt) this.err(p, `no field ${k} on ${this.ty.str(x.t)}`);
          return [k, ts.isShorthandPropertyAssignment(p) ? this.conv(this.ident(p.name), pt, p).c : this.as(p.initializer, pt)];
        });
        // The values are all worked out before anything changes.
        const clash = rows.some(([k], j) => rows.slice(j + 1).some(([, c]) => new RegExp(`\\b${k.replace(/\W/g, '.')}\\b`).test(strip(c)) || /\w\(/.test(strip(c))));
        if (clash && rows.length > 1) out.push(`(${rows.map(([k]) => `${x.c}.${ident(k)}`).join(', ')}) = (${rows.map(([, c]) => c).join(', ')});`);
        else for (const [k, c] of rows) out.push(`${x.c}.${ident(k)} = ${c};`);
      } else out.push(this.mergeInto(par(x, P.pri), x.t, this.x(s, ts.isObjectLiteralExpression(lit) ? x.t : undefined), s));
    }
    return out.join(H);
  }
  del(u) {
    const x = unwrap(u.expression);
    if (ts.isElementAccessExpression(x)) {
      const o = this.x(x.expression);
      if (o.t.k === 'dict') {
        const k = this.x(x.argumentExpression);
        return `${par(o, P.pri)}.Remove(${k.t.k === 'obj' ? (this.typeOf(x.argumentExpression).k === 'str' ? this.conv(k, T.str).c : this.strOf(k).c) : k.c});`;
      }
      return `${this.elem(x, true).c} = null;`;
    }
    const o = this.x(x.expression);
    if (o.t.k === 'dict') return `${par(o, P.pri)}.Remove(${quote(x.name.text)});`;
    let p = this.x(x);
    if (x.questionDotToken || o.chain) {
      const k = this.keep({ ...o, chain: false });
      p = this.member(k.again, x.name.text, x, false);
      return `if (${par(k.first, P.eq)} != null) ${p.c} = null;`;
    }
    if (isValue(p.t) && !p.t.n) {
      this.err(u, 'deletes a field that is always there');
      return `${p.c} = default;`;
    }
    return `${p.c} = null;`;
  }
  varDecls(l) {
    const out = [];
    for (const d of l.declarations) {
      const scope = this.scopeOf(d);
      if (!ts.isIdentifier(d.name)) {
        let x = this.x(d.initializer);
        if (ts.isArrayLiteralExpression(unwrap(d.initializer)) && ts.isArrayBindingPattern(d.name)) {
          // const [a, b] = [x, y]
          const els = unwrap(d.initializer).elements;
          if (!els.some(ts.isSpreadElement) && d.name.elements.every((z) => ts.isOmittedExpression(z) || (ts.isIdentifier(z.name) && !z.initializer))) {
            d.name.elements.forEach((el, k) => {
              if (ts.isOmittedExpression(el) || !els[k]) return;
              const s = this.ck.getSymbolAtLocation(el.name);
              const y = this.x(els[k]);
              const n = this.declare(s, el.name.text, scope);
              this.symT.set(s, y.t);
              out.push(`var ${n} = ${this.strict(y).c};`);
            });
            continue;
          }
        }
        if (!/^[\w.@]+$/.test(x.c) && d.name.elements.length > 1) {
          const v = this.temp('part');
          out.push(`var ${v} = ${x.c};`);
          x = e(v, x.t);
        }
        out.push(...this.takeApart(d.name, x, scope, false));
        continue;
      }
      const s = this.ck.getSymbolAtLocation(d.name);
      if (this.isFnVar(d)) {
        const n = this.names.get(s) ?? this.declare(s, pascal(d.name.text), scope);
        out.push(this.method(unparen(d.initializer), n, ''));
        continue;
      }
      out.push(this.varDecl(d, s, scope));
    }
    return out;
  }
  varDecl(d, s, scope) {
    const constant = !!(d.parent.flags & ts.NodeFlags.Const);
    let t = this.ty.map(this.ck.getTypeOfSymbol(s), pascal(d.name.text));
    if (t.k === 'null') t = T.obj;
    const n = this.declare(s, d.name.text, scope);
    if (!d.initializer) {
      // Left empty for now: C# wants a start value.
      const tt = this.ck.getTypeOfSymbol(s);
      const any = tt.flags & ts.TypeFlags.Any;
      if (any) this.err(d, 'a variable with no type');
      this.symT.set(s, t);
      return `${this.ty.str(t)} ${n} = ${isValue(t) && !t.n ? 'default' : 'null'};`;
    }
    const x = this.x(d.initializer, d.type || ts.isObjectLiteralExpression(unwrap(d.initializer)) || ts.isArrayLiteralExpression(unwrap(d.initializer)) || (!constant && t.k !== 'obj') ? t : undefined);
    if (constant && !d.type && !x.nul && x.t.k !== 'null' && x.t.k !== 'fn') t = x.t;
    const y = this.conv(x, t, d.initializer);
    this.symT.set(s, t);
    const auto = !y.nul && !y.int && this.ty.same(y.t, t) && t.k !== 'fn' && !y.up && t.k !== 'obj';
    return `${auto ? 'var' : this.ty.str(t)} ${n} = ${y.c};`;
  }
  /** A counter that is only ever a whole number. */
  whole(s, d, loop) {
    if (!d.initializer) return false;
    const u = unwrap(d.initializer);
    const lit = (z) => ts.isNumericLiteral(z) && Number.isInteger(Number(z.text));
    const start = this.x(d.initializer);
    if (!lit(u) && !start.int) return false;
    let ok = true;
    const v = (n) => {
      if (!ok) return;
      if (ts.isBinaryExpression(n) && n.operatorToken.kind >= K.FirstAssignment && n.operatorToken.kind <= K.LastAssignment && ts.isIdentifier(unwrap(n.left)) && this.ck.getSymbolAtLocation(unwrap(n.left)) === s) {
        const r = unwrap(n.right);
        if (!([K.PlusEqualsToken, K.MinusEqualsToken].includes(n.operatorToken.kind) && lit(r))) ok = false;
      }
      ts.forEachChild(n, v);
    };
    v(loop);
    return ok;
  }
  forStmt(s) {
    let init = '';
    if (s.initializer) {
      if (ts.isVariableDeclarationList(s.initializer)) {
        const ds = s.initializer.declarations;
        const all = ds.map((d) => {
          const sm = this.ck.getSymbolAtLocation(d.name);
          return { d, sm, int: this.whole(sm, d, s) };
        });
        const ints = all.every((a) => a.int);
        const parts = all.map(({ d, sm }) => {
          this.symT.set(sm, T.num);
          this.ints ??= new Set();
          if (ints) this.ints.add(sm);
          else this.ints.delete(sm);
          const t = this.ty.map(this.ck.getTypeOfSymbol(sm));
          if (t.k !== 'num' || t.n) this.symT.set(sm, t);
          const y = this.as(d.initializer, t);
          return { c: `${this.declare(sm, d.name.text, s)} = ${y}`, t };
        });
        const kind = ints ? 'int' : this.ty.str(parts[0].t);
        if (parts.some((p) => this.ty.str(p.t) !== this.ty.str(parts[0].t))) this.err(s, 'loop with two kinds of variables');
        init = `${kind} ${parts.map((p) => p.c).join(', ')}`;
      } else init = this.exprStmt(s.initializer).replace(/;$/, '');
    }
    const step = s.incrementor ? this.exprStmt(s.incrementor).replaceAll(';' + H, ', ').replace(/;$/, '') : '';
    return [`${G}for (${init}; ${s.condition ? this.cond(s.condition) : ''}; ${step})${this.body(s.statement)}${g}`];
  }
  /** Whether running this could add to or take from a list that is being walked. */
  touches(n) {
    let hit = false;
    const v = (z) => {
      if (hit) return;
      if (ts.isCallExpression(z)) {
        const f = z.expression;
        const lib = ts.isPropertyAccessExpression(f) && (['Math', 'Object', 'Number', 'String'].includes(f.expression.getText()) || /^(push|includes|some|every|find|filter|map|has|get|add|at|slice|startsWith|test|join|indexOf|set)$/.test(f.name.text));
        if (!lib) hit = true;
        else if (ts.isPropertyAccessExpression(f) && /^(push|add|set)$/.test(f.name.text) && !ts.isIdentifier(f.expression)) hit = true;
      }
      if (ts.isDeleteExpression(z)) hit = true;
      ts.forEachChild(z, v);
    };
    v(n);
    return hit;
  }
  forOf(s) {
    const src = unwrap(s.expression);
    const x = this.x(s.expression);
    let c = x.c;
    let el;
    const plain = ts.isIdentifier(src) || ts.isPropertyAccessExpression(src);
    switch (x.t.k) {
      case 'arr':
        el = x.t.el;
        if (!x.fresh && plain && this.touches(s.statement)) c = `${par(x, P.pri)}.Each()`;
        break;
      case 'seq':
      case 'set':
        el = x.t.el;
        break;
      case 'map':
        el = { k: 'tuple', els: [x.t.key, x.t.v] };
        break;
      case 'str':
        el = T.str;
        c = `Js.Chars(${x.c})`;
        break;
      case 'f64':
        el = T.num;
        break;
      default:
        this.err(s, 'walks ' + this.ty.str(x.t));
        el = T.obj;
    }
    if (!ts.isVariableDeclarationList(s.initializer)) {
      this.err(s, 'loop into an old variable');
      return [];
    }
    const d = s.initializer.declarations[0];
    if (ts.isIdentifier(d.name)) {
      const sm = this.ck.getSymbolAtLocation(d.name);
      const n = this.declare(sm, d.name.text, s);
      this.symT.set(sm, el);
      if (this.assigned(sm, s.statement)) {
        const v = this.temp('each');
        return [`foreach (var ${v} in ${c})${H}${this.block([`var ${n} = ${v};`, ...(ts.isBlock(s.statement) ? this.stmts(s.statement.statements) : this.stmt(s.statement))])}`];
      }
      return [`${G}foreach (var ${n} in ${c})${this.body(s.statement)}${g}`];
    }
    if (ts.isArrayBindingPattern(d.name) && el.k === 'tuple' && d.name.elements.every((z) => ts.isOmittedExpression(z) || (ts.isIdentifier(z.name) && !z.initializer && !z.dotDotDotToken))) {
      const ns = el.els.map((t, k) => {
        const z = d.name.elements[k];
        if (!z || ts.isOmittedExpression(z)) return '_';
        const sm = this.ck.getSymbolAtLocation(z.name);
        this.symT.set(sm, t);
        return this.declare(sm, z.name.text, s);
      });
      return [`${G}foreach (var (${ns.join(', ')}) in ${c})${this.body(s.statement)}${g}`];
    }
    const v = this.declare(undefined, 'item', s);
    const top = this.takeApart(d.name, e(v, el), s, false);
    return [`foreach (var ${v} in ${c})${H}${this.block([...top, ...(ts.isBlock(s.statement) ? this.stmts(s.statement.statements) : this.stmt(s.statement))])}`];
  }
  switchStmt(s) {
    const x = this.x(s.expression);
    const nums = x.t.k === 'num';
    const cs = [];
    const all = s.caseBlock.clauses;
    // C# wants `default` to come after what falls into it; a `default` in the middle works the same.
    all.forEach((c, k) => {
      for (const l of this.comments(c)) cs.push(l);
      let label;
      if (ts.isDefaultClause(c)) label = 'default:';
      else {
        const y = this.x(c.expression, nums ? T.num : T.str);
        label = `case ${y.c}:`;
        if (!/^(-?[\d.]+d?|"(\\.|[^"\\])*"|true|false)$/.test(y.c)) {
          const v = this.temp('it');
          label = `case var ${v} when ${v} == ${y.c}:`;
        }
      }
      if (!c.statements.length) {
        cs.push(k === all.length - 1 ? `${label}${I}${H}break;${i}` : label);
        return;
      }
      const one = c.statements.length === 1 && ts.isBlock(c.statements[0]) ? c.statements[0].statements : c.statements;
      const b = this.stmts(one);
      const last = c.statements[c.statements.length - 1];
      if (!this.ends(last)) {
        if (k === all.length - 1) b.push('break;');
        else {
          const nx = all[k + 1];
          b.push(ts.isDefaultClause(nx) ? 'goto default;' : `goto case ${this.x(nx.expression).c};`);
        }
      }
      const block = one !== c.statements;
      cs.push(block ? `${label}${H}${this.block(b)}` : `${label}${I}${H}${b.join(H)}${i}`);
    });
    const q = nums && x.t.n ? x.c : x.c;
    return [`switch (${q})${H}${this.block(cs)}`];
  }
}
export { NUL };
