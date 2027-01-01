// Works out which C# type each TypeScript type becomes. See README.md for the rules.
import ts from 'typescript';
import path from 'node:path';

export const T = {
  num: { k: 'num' },
  bool: { k: 'bool' },
  str: { k: 'str' },
  obj: { k: 'obj' },
  void: { k: 'void' },
  nul: { k: 'null' },
  re: { k: 're' },
  err: { k: 'err' },
};
export const opt = (t) => (['num', 'bool', 'tuple'].includes(t.k) && !t.n ? { ...t, n: true } : t);
export const req = (t) => (t.n ? { ...t, n: false } : t);
export const isValue = (t) => ['num', 'bool', 'tuple'].includes(t.k);
export const arr = (el) => ({ k: 'arr', el });
export const dict = (v) => ({ k: 'dict', v: opt(v) });
export const pascal = (s) =>
  s
    .replace(/[^A-Za-z0-9_]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''))
    .replace(/^_+/, '')
    .replace(/^./, (c) => c.toUpperCase());

const KEYWORDS = new Set(
  ('abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event ' +
    'explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null ' +
    'object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string ' +
    'struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while').split(' '),
);
export const ident = (s) => {
  const x = s.replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1');
  return KEYWORDS.has(x) ? '@' + x : x || '_';
};

/** `memory` is carried from one pass to the next until nothing changes. */
export const newMemory = () => ({
  ifaces: new Set(),
  impls: new Map(), // node key -> Set of node keys
  alias: new Map(), // literal shape key -> node key it is made as
  dicts: new Set(), // declarations (file:pos) of object literals used as tables
  indexed: new Set(), // node keys read with a computed key
  named: new Map(), // shape -> node key of a declared type
  parent: new Map(), // node key -> the class it is built on
  bases: new Set(), // shared shapes that became a class
  names: new Map(), // node key -> C# name
  hints: new Map(), // node key -> the name someone gave it
  written: new Set(), // shapes someone wrote out as a type
  copies: new Map(), // node key -> Set of node keys it is copied from
  assigns: new Map(),
  changed: false,
});

export class Types {
  constructor(checker, memory, modules, root) {
    this.ck = checker;
    this.m = memory;
    this.modules = modules;
    this.root = root;
    this.cache = new Map();
    this.nodes = new Map(); // key -> node
    this.aliasName = new Map(); // type id -> { name, decl }
    this.familyBy = new Map(); // generic alias -> flat union node
    this.family = new Map(); // type id -> flat union node
    this.usedNames = new Map();
    for (const [k, n] of memory.names) this.usedNames.set(n, k);
    // What was learned about a class goes for the one it was joined with.
    for (const k of [...memory.ifaces]) memory.ifaces.add(this.last(k));
    for (const [k, all] of [...memory.impls])
      if (this.last(k) !== k) {
        if (!memory.impls.has(this.last(k))) memory.impls.set(this.last(k), new Set());
        for (const c of all) memory.impls.get(this.last(k)).add(c);
      }
    this.notes = [];
  }
  note(s) {
    this.notes.push(s);
  }
  add(set, v) {
    if (!set.has(v)) {
      set.add(v);
      this.m.changed = true;
    }
  }
  addTo(map, k, v) {
    let s = map.get(k);
    if (!s) map.set(k, (s = new Set()));
    this.add(s, v);
  }

  // ---- printing
  str(t) {
    const q = t.n ? '?' : '';
    switch (t.k) {
      case 'num':
        return 'double' + q;
      case 'bool':
        return 'bool' + q;
      case 'str':
        return 'string';
      case 'obj':
      case 'null':
        return 'object';
      case 'void':
        return 'void';
      case 're':
        return 'Regex';
      case 'err':
        return 'Exception';
      case 'arr':
        return `List<${this.str(t.el)}>`;
      case 'seq':
        return `IEnumerable<${this.str(t.el)}>`;
      case 'f64':
        return 'double[]';
      case 'u8':
        return 'byte[]';
      case 'i32':
        return 'int[]';
      case 'dict':
        return `Table<${this.str(t.v)}>`;
      case 'map':
        return `JsMap<${this.str(t.key)}, ${this.str(t.v)}>`;
      case 'set':
        return `JsSet<${this.str(t.el)}>`;
      case 'weak':
        return `WeakMap<${this.str(t.key)}, ${this.str(t.v)}>`;
      case 'tuple':
        return `(${t.els.map((e, i) => this.str(e) + (t.names?.[i] ? ' ' + t.names[i] : '')).join(', ')})${q}`;
      case 'fn': {
        const ps = t.params.map((p) => this.str(p));
        if (t.ret.k === 'void') return ps.length ? `Action<${ps.join(', ')}>` : 'Action';
        return `Func<${[...ps, this.str(t.ret)].join(', ')}>`;
      }
      case 'tp':
        return t.name;
      case 'cls':
        return this.typeName(t.node);
      case 'zod':
        return 'object';
    }
    throw Error('no C# for ' + t.k);
  }
  last(key) {
    for (let i = 0; i < 20 && this.m.alias.get(key) && this.m.alias.get(key) !== key; i++) key = this.m.alias.get(key);
    return key;
  }
  isIface(node) {
    return node.kind === 'union' || ((this.m.ifaces.has(node.key) || this.m.ifaces.has(this.last(node.key))) && !this.m.bases.has(this.last(node.key)));
  }
  /** Is `s` a class built on `t`? */
  builtOn(s, t) {
    for (let k = this.m.parent.get(s.key); k; k = this.m.parent.get(k)) if (k === t.key) return true;
    return false;
  }
  typeName(node) {
    node.used = true;
    return this.isIface(node) ? 'I' + this.nameOf(node) : this.nameOf(node);
  }
  nameOf(node) {
    // Joined with one that isn't seen yet in this pass: that one's name.
    const key = this.last(node.key);
    const had = this.m.names.get(key) ?? this.m.names.get(node.key);
    if (had) return had;
    let base = pascal(this.m.hints.get(key) ?? (node.hint || 'Shape')) || 'Shape';
    if (/^[A-Z]\d?$/.test(base) && node.decl) base = (this.moduleOf(node.decl)?.cls ?? '') + 'Shape'; // a type parameter's name
    let n = base;
    const mod = node.decl ? this.moduleOf(node.decl) : undefined;
    if (this.usedNames.has(n) && mod && !node.anon) n = mod.cls + base;
    for (let i = 2; this.usedNames.has(n); i++) n = base + i;
    this.usedNames.set(n, key);
    this.m.names.set(key, n);
    this.m.changed = true;
    return n;
  }
  moduleOf(d) {
    return this.modules.get(d.getSourceFile().fileName);
  }
  key(t) {
    switch (t.k) {
      case 'arr':
      case 'set':
      case 'seq':
        return `${t.k}<${this.key(t.el)}>`;
      case 'dict':
        return `dict<${this.key(t.v)}>`;
      case 'map':
      case 'weak':
        return `${t.k}<${this.key(t.key)},${this.key(t.v)}>`;
      case 'tuple':
        return `(${t.els.map((e) => this.key(e)).join()})`;
      case 'fn':
        return `fn(${t.params.map((e) => this.key(e)).join()})${this.key(t.ret)}`;
      case 'cls':
        return '#' + this.real(t.node).key;
      case 'tp':
        return 'tp:' + t.name;
    }
    return t.k;
  }
  same(a, b) {
    return a === b || (!!a.n === !!b.n && this.str(a) === this.str(b));
  }
  real(node) {
    let n = node;
    for (let i = 0; i < 20; i++) {
      const to = this.m.alias.get(n.key);
      if (!to || !this.nodes.get(to) || to === n.key) return n;
      n = this.nodes.get(to);
    }
    return n;
  }

  // ---- mapping
  declKey(d) {
    return path.relative(this.root, d.getSourceFile().fileName) + ':' + d.pos;
  }
  map(t, hint) {
    const c = this.cache.get(t.id);
    if (c && c.done) return this.fresh(c.t);
    if (c) return c.t ?? T.obj;
    const slot = { done: false, t: undefined };
    this.cache.set(t.id, slot);
    const r = this.map1(t, hint, slot);
    slot.t = r;
    slot.done = true;
    return this.fresh(r);
  }
  fresh(t) {
    if (t.k === 'cls') {
      const r = this.real(t.node);
      return r === t.node ? t : { ...t, node: r };
    }
    return t;
  }
  map1(t, hint, slot) {
    const F = ts.TypeFlags;
    const f = t.flags;
    if (f & (F.Any | F.Unknown | F.NonPrimitive)) return T.obj;
    if (f & F.Never) return T.obj;
    if (f & (F.Void)) return T.void;
    if (f & (F.Undefined | F.Null)) return T.nul;
    if (f & F.BooleanLike) return T.bool;
    if (f & F.NumberLike && !(f & F.Union && t.types.some((x) => !(x.flags & F.NumberLike)))) return T.num;
    if (f & (F.StringLike | F.Index | F.TemplateLiteral | F.StringMapping) && !(f & F.Union)) return T.str;
    if (f & F.Union) return this.union(t, hint, slot);
    if (f & F.TypeParameter) {
      if (t.isThisType) return this.map(this.ck.getBaseConstraintOfType(t));
      const con = this.ck.getBaseConstraintOfType(t);
      if (con && !(con.flags & F.Unknown)) {
        const m = this.map(con, t.symbol?.name);
        if (m.k !== 'cls') return m;
        return { k: 'tp', name: t.symbol.name, con: m };
      }
      return { k: 'tp', name: t.symbol?.name ?? 'T' };
    }
    if (f & (F.IndexedAccess | F.Conditional | F.Substitution)) {
      if (t.aliasSymbol?.name === 'Extract' && t.checkType) return this.map(t.checkType, hint);
      const b = this.ck.getBaseConstraintOfType(t);
      return b && b !== t ? this.map(b, hint) : T.obj;
    }
    if (f & F.Intersection) {
      const tp = t.types.find((x) => x.flags & F.TypeParameter);
      if (tp) return this.map(tp, hint);
    }
    if (f & (F.Object | F.Intersection)) return this.object(t, hint, slot);
    this.note('unknown type ' + this.ck.typeToString(t));
    return T.obj;
  }
  unify(list, hint) {
    const xs = [];
    let nul = false;
    for (const t of list) {
      if (t.k === 'null' || t.k === 'void') nul = true;
      else {
        if (t.n) nul = true;
        if (!xs.some((x) => this.key(x) === this.key(t))) xs.push(req(t));
      }
    }
    if (!xs.length) return T.nul;
    let r;
    if (xs.length === 1) r = xs[0];
    else if (xs.every((x) => x.k === 'cls')) r = { k: 'cls', node: this.unionNode(xs.map((x) => x.node), hint) };
    else if (xs.every((x) => x.k === 'arr')) {
      const els = xs.filter((x) => x.el.k !== 'null').map((x) => x.el);
      const el = els.length === 0 ? T.obj : this.unify(els, hint);
      r = arr(el);
    } else if (xs.every((x) => x.k === 'dict')) r = dict(this.unify(xs.map((x) => x.v), hint));
    else if (xs.every((x) => x.k === 'fn')) r = xs.reduce((a, b) => (a.params.length >= b.params.length ? a : b));
    else if (xs.every((x) => x.k === 'tuple' && x.els.length === xs[0].els.length))
      r = { k: 'tuple', els: xs[0].els.map((_, i) => this.unify(xs.map((x) => x.els[i]), hint)) };
    else r = T.obj;
    return nul ? opt(r) : r;
  }
  union(t, hint, slot) {
    const F = ts.TypeFlags;
    const name = t.aliasSymbol && !this.lib(t.aliasSymbol) ? t.aliasSymbol.name : this.aliasName.get(t.id)?.name;
    const parts = t.types.filter((x) => !(x.flags & (F.Undefined | F.Null | F.Void)));
    const nul = parts.length < t.types.length;
    const wrap = (x) => (nul ? opt(x) : x);
    if (!parts.length) return T.nul;
    if (parts.every((x) => x.flags & F.BooleanLike)) return wrap(T.bool);
    if (parts.every((x) => x.flags & F.NumberLike)) return wrap(T.num);
    if (parts.every((x) => x.flags & (F.StringLike | F.Index | F.TemplateLiteral))) return wrap(T.str);
    if (parts.length > 1 && parts.every((x) => x.flags & (F.Object | F.Intersection) && this.plain(x))) {
      // One class for a union whose parts have no name of their own.
      const fam = parts.map((x) => this.familyOf(x));
      if (fam[0] && fam.every((x) => x === fam[0])) return { k: 'cls', node: fam[0] };
      if ((parts.length > 12 || parts.every((x) => !this.ownName(x))) && fam.every((x) => !x)) {
        const node = this.flat(t, parts, name, hint);
        return wrap({ k: 'cls', node });
      }
    }
    if (slot) slot.t = T.obj;
    return wrap(this.unify(parts.map((x) => this.map(x, name ?? hint)), name ?? hint));
  }
  lib(sym) {
    const d = sym.declarations?.[0];
    return !d || !this.modules.has(d.getSourceFile().fileName);
  }
  /** An object with fields: not an array, function, table or built-in. */
  plain(t) {
    const m = this.shapeKind(t);
    return m === 'cls';
  }
  ownName(t) {
    if (t.aliasSymbol && !this.lib(t.aliasSymbol) && !t.aliasTypeArguments?.length) return t.aliasSymbol.name;
    if (t.symbol && t.symbol.flags & (ts.SymbolFlags.Class | ts.SymbolFlags.Interface) && !this.lib(t.symbol))
      return t.symbol.name;
    return this.aliasName.get(t.id)?.name;
  }
  shapeKind(t) {
    const ck = this.ck;
    if (ck.isArrayType(t) || ck.isTupleType(t)) return 'arr';
    const s = t.symbol;
    if (s && this.lib(s) && LIBS[s.name] && !(t.aliasSymbol && !this.lib(t.aliasSymbol) && t.flags & ts.TypeFlags.Intersection)) return LIBS[s.name];
    if (s && /^Zod|^\$Zod/.test(s.name)) return 'zod';
    if (t.getCallSignatures().length) return 'fn';
    if (t.aliasSymbol?.name === 'Record' && this.lib(t.aliasSymbol)) return 'dict';
    if (['Partial', 'Readonly', 'Required'].includes(t.aliasSymbol?.name) && t.aliasTypeArguments?.length === 1) {
      const a = t.aliasTypeArguments[0];
      if (a.flags & ts.TypeFlags.Object && this.shapeKind(a) === 'dict') return 'dict';
    }
    if (ck.getIndexInfosOfType(t).length) return 'dict';
    const d = s?.valueDeclaration ?? s?.declarations?.[0];
    if (d && ts.isObjectLiteralExpression(d) && this.m.dicts.has(this.declKey(d))) return 'dict';
    return 'cls';
  }
  object(t, hint, slot) {
    const ck = this.ck;
    if (ck.isArrayType(t)) return arr(this.map(ck.getTypeArguments(t)[0], hint));
    if (ck.isTupleType(t)) {
      const els = ck.getTypeArguments(t).map((x, i) => {
        const m = this.map(x, hint);
        return t.target.elementFlags[i] & ts.ElementFlags.Optional ? opt(m) : m;
      });
      if (!els.length) return arr(T.obj);
      if (t.target.elementFlags.some((x) => x & ts.ElementFlags.Variable)) return arr(this.unify(els, hint));
      if (els.every((x) => this.key(req(x)) === this.key(req(els[0])))) return arr(this.unify(els, hint));
      if (els.length > 7) return arr(this.unify(els, hint));
      return { k: 'tuple', els };
    }
    const kind = this.shapeKind(t);
    const args = () => (t.aliasTypeArguments && !t.target ? t.aliasTypeArguments : ck.getTypeArguments(t));
    switch (kind) {
      case 'fn': {
        const s = t.getCallSignatures()[0];
        return this.sig(s, hint);
      }
      case 'map':
        return { k: 'map', key: this.map(args()[0], hint), v: opt(this.map(args()[1], hint)) };
      case 'weak':
        return { k: 'weak', key: this.map(args()[0], hint), v: opt(this.map(args()[1], hint)) };
      case 'set':
        return { k: 'set', el: this.map(args()[0], hint) };
      case 'seq':
        return { k: 'seq', el: this.map(args()[0], hint) };
      case 'match':
        return { k: 'arr', el: T.str, match: true };
      case 'f64':
      case 'u8':
      case 'i32':
      case 're':
      case 'err':
      case 'zod':
        return { k: kind };
      case 'dict': {
        const infos = ck.getIndexInfosOfType(t);
        const vs = ck.getPropertiesOfType(t).map((p) => this.map(this.propType(p), hint ? hint + 'Entry' : p.name));
        for (const i of infos) vs.push(this.map(i.type, hint));
        const v = vs.length ? this.unify(vs, hint) : T.obj;
        return dict(v.k === 'null' ? T.obj : v);
      }
    }
    // A class.
    const fam = this.familyOf(t);
    if (fam) return { k: 'cls', node: fam };
    const own = this.ownName(t);
    const sym = t.aliasSymbol && !this.lib(t.aliasSymbol) ? t.aliasSymbol : t.symbol;
    if (own) {
      const d = this.aliasName.get(t.id)?.decl ?? sym?.declarations?.[0];
      const key = 'N:' + (d ? this.declKey(d) : own);
      let node = this.nodes.get(key);
      if (!node) {
        node = { key, kind: 'cls', hint: own, decl: d, props: new Map(), anon: false, ts: t };
        if (t.symbol && t.symbol.flags & ts.SymbolFlags.Class) node.kind = 'native';
        this.nodes.set(key, node);
        this.m.hints.set(key, own);
        slot.t = { k: 'cls', node };
        slot.done = true;
        this.fill(node, t);
        const shape = this.shapeOf(node);
        node.shape = shape;
        const first = this.m.named.get(shape);
        if (node.kind === 'cls' && shape !== '') {
          if (!first) {
            this.m.named.set(shape, key);
            this.m.changed = true;
          } else if (first !== key && this.m.alias.get(key) !== first && !this.m.alias.has(first)) {
            this.m.alias.set(key, first);
            this.m.changed = true;
          }
        }
      }
      return { k: 'cls', node };
    }
    const d = t.symbol?.declarations?.[0];
    const temp = { key: '', kind: 'cls', hint: hint ?? 'Shape', decl: d, props: new Map(), anon: true, ts: t };
    this.fill(temp, t);
    if (!temp.props.size && !(d && ts.isObjectLiteralExpression(d))) return T.obj;
    return { k: 'cls', node: this.settle(temp, d && !ts.isObjectLiteralExpression(d)) };
  }
  /** Finds the class with the same fields, or keeps this one as a new one. */
  settle(temp, written) {
    const shape = this.shapeOf(temp);
    const to = this.m.named.get(shape);
    if (to && this.nodes.has(to)) {
      this.widen(this.nodes.get(to), temp);
      return this.nodes.get(to);
    }
    const key = 'A:' + shape;
    if (written) this.add(this.m.written, key);
    const had = this.nodes.get(key);
    if (had) {
      this.widen(had, temp);
      return had;
    }
    temp.key = key;
    temp.shape = shape;
    this.nodes.set(key, temp);
    return temp;
  }
  widen(node, by) {
    for (const [k, p] of by.props) {
      const q = node.props.get(k);
      if (!q) continue;
      if (p.t.n && !q.t.n) q.t = opt(q.t);
      if (p.opt) q.opt = true;
    }
  }
  shapeOf(node) {
    return [...node.props]
      .map(([k, p]) => k + (p.t.n ? '?' : ':') + this.key(req(p.t)))
      .sort()
      .join(';');
  }
  propType(p) {
    return this.ck.getTypeOfSymbol(p);
  }
  fill(node, t) {
    for (const p of this.ck.getPropertiesOfType(t)) {
      const name = p.name;
      if (name.startsWith('__@')) continue;
      const pt = this.propType(p);
      const d = p.valueDeclaration ?? p.declarations?.[0];
      let m = this.map(pt, (node.anon && node.hint === 'Shape' ? '' : node.hint) + pascal(name));
      const isOpt = !!(p.flags & ts.SymbolFlags.Optional);
      if (isOpt) m = opt(m);
      if (m.k === 'null' || m.k === 'void') m = T.obj;
      const getter = d && ts.isGetAccessor(d) && !(t.symbol?.flags & ts.SymbolFlags.Class);
      node.props.set(name, { t: m, opt: isOpt, decl: d, getter });
    }
  }
  familyOf(t) {
    if (this.family.has(t.id)) return this.family.get(t.id);
    if (t.isIntersection?.()) return t.types.map((x) => this.familyOf(x)).find(Boolean);
    return t.aliasSymbol && this.familyBy.get(t.aliasSymbol);
  }
  flat(t, parts, name, hint) {
    const node = {
      key: '',
      kind: 'cls',
      hint: name ?? hint ?? 'Shape',
      props: new Map(),
      anon: !name,
      flat: true,
      decl: t.aliasSymbol && !this.lib(t.aliasSymbol) ? t.aliasSymbol.declarations[0] : this.aliasName.get(t.id)?.decl,
      ts: t,
    };
    if (name) {
      node.key = 'N:' + (node.decl ? this.declKey(node.decl) : name);
      if (this.nodes.has(node.key)) return this.nodes.get(node.key);
      this.nodes.set(node.key, node);
      // Its own fields may mention it.
      const slot = this.cache.get(t.id);
      if (slot && !slot.done) slot.t = { k: 'cls', node };
      for (const x of parts) this.family.set(x.id, node);
      // Every `E<…>` is an event, also one made later on.
      const by = parts[0].aliasSymbol;
      if (by && parts.filter((x) => x.aliasSymbol === by).length > 5) this.familyBy.set(by, node);
    }
    const seen = new Map();
    for (const x of parts)
      for (const p of this.ck.getPropertiesOfType(x)) {
        let m = this.map(this.propType(p), node.hint + pascal(p.name));
        const isOpt = !!(p.flags & ts.SymbolFlags.Optional);
        if (isOpt) m = opt(m);
        const s = seen.get(p.name) ?? { ts: [], opt: false, n: 0, decl: p.valueDeclaration ?? p.declarations?.[0] };
        s.ts.push(m);
        s.opt ||= isOpt;
        s.n++;
        seen.set(p.name, s);
      }
    for (const [k, s] of seen) {
      let m = this.unify(s.ts, node.hint + pascal(k));
      const some = s.n < parts.length || s.opt;
      if (some) m = opt(m);
      if (m.k === 'null' || m.k === 'void') m = T.obj;
      if (m.k === 'obj' && s.ts.some((x) => x.k !== 'obj'))
        this.note(`mixed field ${node.hint}.${k}: ${[...new Set(s.ts.map((x) => this.str(x)))].join(' | ')}`);
      node.props.set(k, { t: m, opt: some, decl: s.decl });
    }
    if (name) {
      node.shape = this.shapeOf(node);
      if (!this.m.named.has(node.shape)) {
        this.m.named.set(node.shape, node.key);
        this.m.changed = true;
      }
      return node;
    }
    const lits = parts.every((x) => x.symbol?.declarations?.[0] && ts.isObjectLiteralExpression(x.symbol.declarations[0]));
    return this.settle(node, !lits);
  }
  unionNode(list, hint) {
    const members = new Set();
    for (const n of list) {
      const r = this.real(n);
      if (r.kind === 'union') for (const m of r.members) members.add(this.real(m));
      else members.add(r);
    }
    if (members.size === 1) return [...members][0];
    const ms = [...members];
    // Shapes nobody named: one class with all the fields.
    if (ms.every((m) => m.anon)) {
      const node = { key: '', kind: 'cls', hint: hint ?? ms[0].hint, props: new Map(), anon: true, flat: true, decl: ms[0].decl };
      const names = new Set(ms.flatMap((m) => [...m.props.keys()]));
      for (const k of names) {
        const ps = ms.map((m) => m.props.get(k)).filter(Boolean);
        const some = ps.length < ms.length || ps.some((p) => p.opt);
        let m = this.unify(ps.map((p) => p.t), node.hint + pascal(k));
        if (some) m = opt(m);
        if (m.k === 'null') m = T.obj;
        node.props.set(k, { t: m, opt: some, decl: ps[0].decl });
      }
      const got = this.settle(node, ms.some((m) => this.m.written.has(m.key)));
      for (const m of ms) if (m !== got && !this.m.written.has(m.key)) this.makeAs(m, got);
      return got;
    }
    const key = 'U:' + ms.map((m) => m.key).sort().join('|');
    let node = this.nodes.get(key);
    if (!node) {
      node = {
        key,
        kind: 'union',
        members: ms,
        props: new Map(),
        anon: true,
        hint: ms.length <= 3 ? ms.map((m) => this.nameOf(m)).sort().join('Or') : (hint ?? 'Any'),
        decl: ms[0].decl,
      };
      this.nodes.set(key, node);
      for (const k of ms[0].props.keys()) {
        const ps = ms.map((m) => m.props.get(k));
        if (ps.some((p) => !p)) continue;
        const m = this.unify(ps.map((p) => p.t), node.hint + pascal(k));
        node.props.set(k, { t: ps.some((p) => p.t.n) ? opt(m) : m, opt: ps.some((p) => p.opt) });
      }
    }
    return node;
  }
  makeAs(s, t) {
    if (s === t || this.m.alias.has(s.key)) return;
    if (this.m.alias.get(t.key) === s.key) return;
    this.m.alias.set(s.key, t.key);
    this.m.changed = true;
  }
  sig(s, hint) {
    const params = s.getParameters().map((p) => {
      const d = p.valueDeclaration;
      let m = this.map(this.propType(p), (hint ?? '') + pascal(p.name));
      if (d && ts.isParameter(d) && (d.questionToken || d.initializer)) m = opt(m);
      return m;
    });
    const r = this.map(s.getReturnType(), hint ? hint + 'Result' : undefined);
    return { k: 'fn', params, ret: r.k === 'null' ? T.void : r };
  }

  // ---- flows
  concrete(node) {
    const r = this.real(node);
    return r.kind === 'union' ? r.members.map((m) => this.real(m)) : [r];
  }
  covers(big, small) {
    for (const [k, p] of small.props) if (!big.props.has(k) && !p.opt) return false;
    return true;
  }
  /** An `S` is handed over where a `T` is asked for. */
  flow(sn, tn) {
    const s = this.real(sn);
    const t = this.real(tn);
    if (s === t) return;
    if (t.kind === 'union') {
      for (const c of this.concrete(s)) {
        if (t.members.some((m) => this.real(m) === c)) continue;
        // A shape written on the spot becomes the part it fits.
        const fit = t.members.map((m) => this.real(m)).find((m) => this.subset(c, m) && this.covers(c, m));
        if (c.anon && fit && !this.m.written.has(c.key) && !this.m.impls.get(c.key)) this.makeAs(c, fit);
        else this.addTo(this.m.impls, t.key, c.key);
      }
      return;
    }
    if (s.anon && s.kind === 'cls' && !this.m.written.has(s.key) && !this.m.impls.get(s.key) && this.subset(s, t)) {
      this.makeAs(s, t);
      return;
    }
    this.add(this.m.ifaces, t.key);
    for (const c of this.concrete(s)) if (c !== t) this.addTo(this.m.impls, t.key, c.key);
  }
  subset(s, t) {
    for (const k of s.props.keys()) if (!t.props.has(k)) return false;
    return true;
  }
}

const LIBS = {
  Map: 'map',
  ReadonlyMap: 'map',
  WeakMap: 'weak',
  Set: 'set',
  ReadonlySet: 'set',
  WeakSet: 'set',
  Float64Array: 'f64',
  Float32Array: 'f64',
  Uint8Array: 'u8',
  Int32Array: 'i32',
  Uint32Array: 'i32',
  ArrayLike: 'f64',
  RegExp: 're',
  RegExpExecArray: 'match',
  RegExpMatchArray: 'match',
  Error: 'err',
  Generator: 'seq',
  Iterable: 'seq',
  IterableIterator: 'seq',
  Iterator: 'seq',
  ArrayIterator: 'seq',
  MapIterator: 'seq',
  SetIterator: 'seq',
  RegExpStringIterator: 'seq',
};
