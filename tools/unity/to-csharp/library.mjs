// What the built-in JavaScript functions become.
import ts from 'typescript';
import { T, opt, req, isValue, arr, dict } from './types.mjs';
import { e, par, call, P, unwrap } from './emit.mjs';

const v8 = { sin: 'Sin', cos: 'Cos', tan: 'Tan', atan2: 'Atan2', atan: 'Atan', asin: 'Asin', acos: 'Acos', exp: 'Exp', log: 'Log', log2: 'Log2', log10: 'Log10', pow: 'Pow', hypot: 'Hypot', cbrt: 'Cbrt', sinh: 'Sinh', cosh: 'Cosh', tanh: 'Tanh' }; // prettier-ignore
const sys = { abs: 'Math.Abs', floor: 'Math.Floor', ceil: 'Math.Ceiling', sqrt: 'Math.Sqrt', trunc: 'Math.Truncate', sign: 'Js.Sign', round: 'Js.Round', imul: 'Js.Imul', fround: 'Js.Fround' }; // prettier-ignore

/** Writes a callback for a list of `el`; it may take the place in the list as well. */
function cb(em, n, el, ret, extra = []) {
  const u = unwrap(n);
  const params = [...extra, el];
  if (ts.isIdentifier(u) && u.text === 'Boolean') return { c: 'x => ' + em.truth(e('x', el)).c, two: false, ret: T.bool };
  if (ts.isIdentifier(u) && (u.text === 'Number' || u.text === 'String')) return { c: `x => Js.${u.text === 'Number' ? 'Num' : 'Str'}(x)`, two: false, ret: u.text === 'Number' ? T.num : T.str };
  let count = params.length;
  if (ts.isArrowFunction(u) || ts.isFunctionExpression(u)) count = u.parameters.length;
  else {
    const x = em.x(n);
    // The place in the list goes along to a named function too, if it takes one: `list.map(place)`.
    if (x.t.k === 'fn') count = Math.min(x.t.params.length, x.t.params[params.length]?.k === 'num' ? params.length + 1 : params.length);
  }
  const two = count > params.length;
  const want = { k: 'fn', params: two ? [...params, T.num] : params, ret };
  const x = em.conv(em.x(n, want), want, n);
  // A function kept in a variable is a Func, which a List's own methods don't take.
  const kept = !ts.isArrowFunction(u) && !ts.isFunctionExpression(u) && !x.fnDecl && !/^(\([\w@, ]*\)|[\w@]+) =>/.test(x.c);
  if (kept) x.c = two ? `(x, i) => ${par(x, P.pri)}(x, i)` : `x => ${par(x, P.pri)}(x)`;
  return { c: x.c, two, ret, x };
}

export function arrayCall(em, n, x, dot, name, want) {
  const ty = em.ty;
  const a = n.arguments;
  const c = par(x, P.pri);
  const nums = x.t.k !== 'arr';
  const el = nums ? T.num : x.t.el;
  const at = `${c}${dot}`;
  const m = (f, ...args) => call(at + f, ...args);
  const place = () => em.typeOf(n);
  switch (name) {
    case 'map': {
      let r = want?.k === 'arr' && want.el.k !== 'void' ? want.el : undefined;
      if (!r || r.k === 'obj') {
        const t = place();
        r = t.k === 'arr' ? t.el : T.obj;
      }
      const f = cb(em, a[0], el, r);
      if (r.k === 'null') r = T.obj;
      const typed = isValue(r) && r.n ? `<${ty.str(el)}, ${ty.str(r)}>` : '';
      return e(m(f.two || nums ? 'Map' + typed : 'ConvertAll' + (typed ? `<${ty.str(r)}>` : ''), f.c), arr(r), P.pri, { fresh: true });
    }
    case 'filter': {
      const f = cb(em, a[0], el, T.bool);
      const r = e(m(f.two || nums ? 'Filter' : 'FindAll', f.c), arr(el), P.pri, { fresh: true });
      const t = place();
      if (t.k === 'arr' && t.el.k !== 'obj' && el.k !== 'obj' && !ty.same(t.el, el) && !(el.k === 'cls' && ty.real(t.el.node ?? el.node) === ty.real(el.node))) return em.conv(r, t, n);
      if (t.k === 'arr' && el.k === 'obj' && t.el.k !== 'obj') return em.conv(r, t, n);
      return r;
    }
    case 'some':
    case 'every': {
      const f = cb(em, a[0], el, T.bool);
      return e(m(name === 'some' ? (f.two || nums ? 'Some' : 'Exists') : f.two || nums ? 'Every' : 'TrueForAll', f.c), T.bool);
    }
    case 'find':
    case 'findLast': {
      const f = cb(em, a[0], el, T.bool);
      const r = e(m((f.two || nums || isValue(el) ? 'First' : 'Find') + (name === 'findLast' ? 'Last' : ''), f.c), opt(el), P.pri, { maybe: true });
      const t = place();
      if (t.k === 'cls' && el.k === 'cls' && ty.real(t.node) !== ty.real(el.node)) return em.conv(r, t, n);
      return r;
    }
    case 'findIndex':
    case 'findLastIndex': {
      const f = cb(em, a[0], el, T.bool);
      return e(m(name === 'findIndex' ? (f.two || nums ? 'IndexWhere' : 'FindIndex') : 'FindLastIndex', f.c), T.num, P.pri, { int: true });
    }
    case 'forEach': {
      const f = cb(em, a[0], el, T.void);
      return e(m('ForAll', f.c), T.void);
    }
    case 'flatMap': {
      let r = want?.k === 'arr' && want.el.k !== 'void' && want.el.k !== 'obj' ? want.el : undefined;
      if (!r) {
        const t = place();
        r = t.k === 'arr' ? t.el : T.obj;
      }
      const f = cb(em, a[0], el, arr(r));
      return e(m('FlatMap', f.c), arr(r), P.pri, { fresh: true });
    }
    case 'flat': {
      const inner = el.k === 'arr' ? el.el : el.k === 'tuple' ? ty.unify(el.els) : T.obj;
      if (el.k === 'tuple') return e(m('ConvertAll', `x => ${call(`Js.List<${ty.str(inner)}>`, ...el.els.map((t, k) => em.conv(e(`x.Item${k + 1}`, t), inner, n).c))}`) + '.Flat()', arr(inner), P.pri, { fresh: true });
      return e(m('Flat'), arr(inner), P.pri, { fresh: true });
    }
    case 'reduce': {
      const t = a[1] && ts.isObjectLiteralExpression(unwrap(a[1])) ? place() : a[1] ? req(place()) : el;
      if (!a[1]) {
        const f = cb(em, a[0], el, el, [el]);
        return e(m('Reduce', f.c), el);
      }
      const f = cb(em, a[0], el, t, [t]);
      const s = em.strict(em.conv(em.x(a[1], t), t, a[1]));
      return e(m('Reduce', s.nul ? `(${ty.str(t)})null` : s.c, f.c), t);
    }
    case 'includes': {
      const y = em.conv(em.x(a[0], el), el, a[0]);
      return e(m('Contains', y.c), T.bool);
    }
    case 'indexOf':
    case 'lastIndexOf':
      return e(m(name === 'indexOf' ? 'IndexOf' : 'LastIndexOf', em.as(a[0], el)), T.num, P.pri, { int: true });
    case 'join':
      return e(m('Join', a[0] ? em.as(a[0], T.str) : '","'), T.str);
    case 'slice':
      return e(m('Slice', ...a.map((y) => em.num(y))) , x.t.k === 'arr' ? arr(el) : x.t, P.pri, { fresh: true });
    case 'splice':
      return e(m('Splice', ...a.slice(0, 2).map((y) => em.num(y)), ...(a.length > 2 ? [em.arrOf(a.slice(2), x.t)] : [])), arr(el), P.pri, { fresh: true });
    case 'concat':
      return e(m('Concat', ...a.map((y) => em.as(y, arr(el)))), arr(el), P.pri, { fresh: true });
    case 'sort':
      if (!a[0]) return e(m('SortJs'), x.t, P.pri, { fresh: x.fresh });
      return e(m('SortJs', cb(em, a[0], el, T.num, [el]).c), x.t, P.pri, { fresh: x.fresh });
    case 'reverse':
      return e(m('Reversed'), x.t, P.pri, { fresh: x.fresh });
    case 'at':
      if (/^-\d$/.test(a[0].getText())) return e(m('FromEnd', a[0].getText().slice(1)), opt(el), P.pri, { maybe: true });
      return e(m('At', em.num(a[0])), opt(el), P.pri, { maybe: true });
    case 'pop':
    case 'shift':
      return e(m(name === 'pop' ? 'Pop' : 'Shift'), opt(el), P.pri, { maybe: true });
    case 'push':
      return e(m('Push', ...a.map((y) => em.as(y, el))), T.num);
    case 'fill':
      return e(m('Fill', em.as(a[0], el), ...a.slice(1).map((y) => em.num(y))), x.t, P.pri, { fresh: true });
    case 'set':
      return e(m('Set', em.x(a[0]).c, ...a.slice(1).map((y) => em.num(y))), T.void);
    case 'entries':
      return e(m('Entries'), arr({ k: 'tuple', els: [T.num, el] }), P.pri, { fresh: true });
    case 'keys':
      return e(m('Places'), arr(T.num), P.pri, { fresh: true });
    case 'values':
      return x;
  }
  em.err(n, 'list.' + name);
  return e('null', T.nul);
}

export function stringCall(em, n, x, dot, name) {
  const a = n.arguments;
  const m = (f, ...args) => call(`${par(x, P.pri)}${dot}${f}`, ...args);
  const s = (k) => em.as(a[k], T.str);
  const nums = () => a.map((y) => em.num(y));
  switch (name) {
    case 'startsWith':
      return e(m('Starts', s(0), ...a.slice(1).map((y) => em.num(y))), T.bool);
    case 'endsWith':
      return e(m('Ends', s(0)), T.bool);
    case 'includes':
      return e(m('Contains', s(0)), T.bool);
    case 'indexOf':
      return e(m('IndexIn', s(0), ...a.slice(1).map((y) => em.num(y))), T.num);
    case 'lastIndexOf':
      return e(m('LastIndexIn', s(0)), T.num);
    case 'slice':
      return e(m('Slice', ...nums()), T.str);
    case 'substring':
      return e(m('Cut', ...nums()), T.str);
    case 'toLowerCase':
      return e(m('ToLowerInvariant'), T.str);
    case 'toUpperCase':
      return e(m('ToUpperInvariant'), T.str);
    case 'trim':
      return e(m('Trim'), T.str);
    case 'trimEnd':
      return e(m('TrimEnd'), T.str);
    case 'trimStart':
      return e(m('TrimStart'), T.str);
    case 'charAt':
      return e(m('CharOr', em.num(a[0])), T.str);
    case 'charCodeAt':
      return e(m('CodeAt', a[0] ? em.num(a[0]) : '0'), T.num);
    case 'codePointAt':
      return e(m('PointAt', a[0] ? em.num(a[0]) : '0'), T.num);
    case 'repeat':
      return e(m('Repeat', em.num(a[0])), T.str);
    case 'padStart':
      return e(m('PadLeft', em.ix(a[0]), ...(a[1] ? [s(1).replace(/^"(.*)"$/, "'$1'")] : [])), T.str);
    case 'padEnd':
      return e(m('PadRight', em.ix(a[0])), T.str);
    case 'toString':
      return x;
    case 'localeCompare':
      return e(call('Js.Compare', x.c, s(0)), T.num);
    case 'split': {
      const y = em.x(a[0]);
      return e(m('SplitBy', y.c, ...a.slice(1).map((z) => em.num(z))), arr(T.str), P.pri, { fresh: true });
    }
    case 'match':
      return e(call('Js.Match', x.c, em.x(a[0]).c), { ...arr(T.str), match: true }, P.pri, { maybe: true });
    case 'matchAll':
      return e(call('Js.MatchAll', x.c, em.x(a[0]).c), arr({ ...arr(T.str), match: true }), P.pri, { fresh: true });
    case 'replace':
    case 'replaceAll': {
      const re = em.x(a[0]);
      const f = unwrap(a[1]);
      if (ts.isArrowFunction(f)) {
        const w = { k: 'fn', params: f.parameters.map((q) => (em.typeOf(q).k === 'num' ? T.num : T.str)), ret: T.str };
        return e(m(name === 'replace' ? 'Replace1' : 'ReplaceAll', re.c, em.x(a[1], w).c), T.str);
      }
      return e(m(name === 'replace' ? 'Replace1' : 'ReplaceAll', re.c, s(1)), T.str);
    }
  }
  em.err(n, 'string.' + name);
  return e('null', T.nul);
}

export function mapCall(em, n, x, dot, name) {
  const a = n.arguments;
  const c = `${par(x, P.pri)}${dot}`;
  const key = x.t.k === 'set' ? x.t.el : x.t.key;
  switch (name) {
    case 'get':
      return e(call(c + 'Get', em.as(a[0], key)), x.t.v, P.pri, { maybe: true });
    case 'set':
      return e(call(c + 'Set', em.as(a[0], key), em.as(a[1], x.t.v)), x.t);
    case 'has':
      return e(call(c + 'Has', em.as(a[0], key)), T.bool);
    case 'add':
      return e(call(c + 'Add', em.as(a[0], key)), x.t);
    case 'delete':
      return e(call(c + 'Delete', em.as(a[0], key)), T.bool);
    case 'clear':
      return e(c + 'Clear()', T.void);
    case 'keys':
      return e(c + 'Keys()', { k: 'seq', el: key });
    case 'values':
      return e(c + (x.t.k === 'set' ? 'Items()' : 'Values()'), { k: 'seq', el: x.t.k === 'set' ? key : x.t.v });
    case 'entries':
      return e(x.c, { k: 'seq', el: { k: 'tuple', els: [key, x.t.v] } }, x.p);
    case 'forEach': {
      const w = { k: 'fn', params: x.t.k === 'set' ? [key] : [x.t.v, key], ret: T.void };
      return e(call(c + 'ForAll', em.as(a[0], w)), T.void);
    }
  }
  em.err(n, 'map.' + name);
  return e('null', T.nul);
}

export function staticCall(em, n, ob, name, want) {
  const a = n.arguments;
  const ty = em.ty;
  const place = () => em.typeOf(n);
  if (ob === 'Math') {
    if (name === 'max' || name === 'min') {
      const f = name === 'max' ? 'Max' : 'Min';
      if (a.some(ts.isSpreadElement)) {
        if (a.length === 1) return e(call('Js.' + f, em.spreadList(a[0].expression, arr(T.num)).c), T.num);
        return e(call('Js.' + f, em.arrOf(a, arr(T.num))), T.num);
      }
      const xs = a.map((y) => em.conv(em.x(y), T.num, y));
      if (!xs.length) return e(f === 'Max' ? 'double.NegativeInfinity' : 'double.PositiveInfinity', T.num);
      // Whole numbers stay whole only when they all are.
      if (xs.every((y) => y.int)) xs[0] = em.strict(xs[0]);
      return e(xs.map((y) => y.c).reduce((p, q) => call('Math.' + f, p, q)), T.num);
    }
    if (name === 'random') em.err(n, 'Math.random in the rules');
    if (name === 'hypot' && a.some(ts.isSpreadElement)) return e(call('V8.HypotOf', em.arrOf(a, arr(T.num))), T.num);
    if (v8[name]) return e(call('V8.' + v8[name], ...a.map((y) => em.num(y))), T.num);
    if (sys[name]) {
      const x = em.strict(em.conv(em.x(a[0]), T.num, a[0]));
      return e(call(sys[name], x.c, ...a.slice(1).map((y) => em.num(y))), T.num);
    }
  }
  if (ob === 'Number') {
    if (name === 'isFinite') return e(call('Js.IsFinite', em.x(a[0]).c), T.bool);
    if (name === 'isInteger') return e(call('Js.IsInteger', em.x(a[0]).c), T.bool);
    if (name === 'isNaN') return e(call('double.IsNaN', em.num(a[0])), T.bool);
    if (name === 'parseFloat') return e(call('Js.ParseFloat', em.as(a[0], T.str)), T.num);
    if (name === 'parseInt') return e(call('Js.ParseInt', em.as(a[0], T.str)), T.num);
  }
  if (ob === '') {
    if (name === 'Number') return e(call('Js.Num', em.x(a[0]).c), T.num);
    if (name === 'String') return e(call('Js.Str', em.x(a[0]).c), T.str);
    if (name === 'Boolean') return em.condE(a[0]);
    if (name === 'parseInt') return e(call('Js.ParseInt', ...a.map((y, k) => (k ? em.num(y) : em.as(y, T.str)))), T.num);
    if (name === 'parseFloat') return e(call('Js.ParseFloat', em.as(a[0], T.str)), T.num);
    if (name === 'isNaN') return e(call('double.IsNaN', em.num(a[0])), T.bool);
    if (name === 'structuredClone') {
      const x = em.x(a[0]);
      return e(call('Js.DeepCopy', x.c), x.t);
    }
  }
  if (ob === 'Array') {
    if (name === 'isArray') return e(call('Js.IsList', em.x(a[0]).c), T.bool);
    if (name === 'from') return arrayFrom(em, n, want);
    if (name === 'of') return e(em.arrOf(a, place()), place(), P.pri, { fresh: true });
  }
  if (ob === 'Float64Array' && name === 'from') return e(call('Js.F64', em.x(a[0], arr(T.num)).c), { k: 'f64' });
  if (ob === 'Uint8Array' && name === 'from') return e(call('Js.U8', em.x(a[0], arr(T.num)).c), { k: 'u8' });
  if (ob === 'JSON') {
    if (name === 'stringify') return e(call('Json.Write', em.x(a[0]).c, ...(a[2] ? [em.num(a[2])] : []), ...(a[1] && !/Array/.test(a[1].getText()) && a[1].kind !== ts.SyntaxKind.NullKeyword ? [em.x(a[1]).c] : [])), T.str);
    if (name === 'parse') return e(call('Json.Read', em.as(a[0], T.str)), T.obj);
  }
  if (ob === 'String' && name === 'fromCharCode') return e(call('Js.FromCode', em.num(a[0])), T.str);
  if (ob === 'Object') {
    if (name === 'is') {
      const u = unwrap(a[1]);
      if (ts.isPrefixUnaryExpression(u)) return e(call('Js.IsNegativeZero', em.num(a[0])), T.bool);
      return e(call('Js.Same', em.x(a[0]).c, em.x(a[1]).c), T.bool);
    }
    if (name === 'freeze') return em.x(a[0], want);
    if (name === 'fromEntries') {
      const t = want?.k === 'dict' ? want : place();
      const d = t.k === 'dict' ? t : t.k === 'cls' ? dict(T.obj) : dict(T.obj);
      const x = em.x(a[0], arr({ k: 'tuple', els: [T.str, d.v] }));
      if (x.t.k === 'arr' && x.t.el.k === 'arr') return e(`new ${ty.str(dict(x.t.el.el))}(${x.c}.ConvertAll(pair => (${x.t.el.el.k === 'str' ? 'pair[0]' : 'Js.Str(pair[0])'}, pair[1])))`, dict(x.t.el.el));
      if (x.t.k === 'arr' && x.t.el.k === 'tuple') return e(`new ${ty.str(dict(x.t.el.els[1]))}(${x.c})`, dict(x.t.el.els[1]));
      return e(`new ${ty.str(d)}(${x.c})`, d);
    }
    if (name === 'assign') {
      const x = em.x(a[0], want);
      const late = [];
      late.o = em.temp('o');
      for (const s of a.slice(1)) {
        const lit = unwrap(s);
        if (ts.isObjectLiteralExpression(lit) && x.t.k === 'cls' && !lit.properties.some(ts.isSpreadAssignment)) {
          const nd = ty.real(x.t.node);
          for (const p of lit.properties) {
            const k = em.propName(p);
            late.push(`${late.o}.${k} = ${ts.isShorthandPropertyAssignment(p) ? em.conv(em.ident(p.name), nd.props.get(k)?.t, p).c : em.as(p.initializer, nd.props.get(k)?.t)};`);
          }
        } else late.push(em.mergeInto(late.o, x.t, em.x(s, ts.isObjectLiteralExpression(lit) ? x.t : undefined), s));
      }
      return em.make(x, late, x.t);
    }
    const x = em.x(a[0]);
    if (name === 'hasOwn') {
      const k = em.as(a[1], T.str);
      if (x.t.k === 'dict') return e(`${par(x, P.pri)}.Has(${k})`, T.bool);
      return e(call('Js.HasField', x.c, k), T.bool);
    }
    if (['keys', 'values', 'entries'].includes(name)) {
      let y = x;
      if (y.t.k === 'obj') y = em.conv(y, em.typeOf(a[0]).k === 'dict' ? em.typeOf(a[0]) : dict(T.obj), a[0]);
      if (y.t.k === 'dict') {
        const v = y.t.v;
        const c = par(y, P.pri);
        if (name === 'keys') return e(c + '.Keys()', arr(T.str), P.pri, { fresh: true });
        if (name === 'values') return e(c + '.Values()', arr(v), P.pri, { fresh: true });
        return e(c + '.Entries()', arr({ k: 'tuple', els: [T.str, v] }), P.pri, { fresh: true });
      }
      if (y.t.k === 'cls') {
        const nd = ty.real(y.t.node);
        for (const m of ty.concrete(nd)) ty.add(ty.m.indexed, m.key);
        const v = em.indexType(nd);
        if (name === 'keys') return e(call('Js.Keys', y.c), arr(T.str), P.pri, { fresh: true });
        if (name === 'values') return e(call(`Js.Values<${ty.str(v)}>`, y.c), arr(v), P.pri, { fresh: true });
        return e(call(`Js.Entries<${ty.str(v)}>`, y.c), arr({ k: 'tuple', els: [T.str, v] }), P.pri, { fresh: true });
      }
    }
  }
  if (ob === 'performance' || ob === 'Date' || ob === 'console') {
    em.err(n, ob + '.' + name);
    return e('0', T.num);
  }
}

function arrayFrom(em, n, want) {
  const a = n.arguments;
  const ty = em.ty;
  const u = unwrap(a[0]);
  let t = want?.k === 'arr' && want.el.k !== 'obj' && want.el.k !== 'void' ? want : em.typeOf(n);
  if (t.k !== 'arr') t = arr(T.obj);
  if (ts.isObjectLiteralExpression(u)) {
    const len = u.properties[0];
    const c = ts.isShorthandPropertyAssignment(len) ? em.conv(em.ident(len.name), T.num).c : em.num(len.initializer);
    if (!a[1]) return e(call(`Js.Filled<${ty.str(t.el)}>`, c, 'default'), t, P.pri, { fresh: true });
    const f = unwrap(a[1]);
    const k = ts.isArrowFunction(f) ? f.parameters.length : 2;
    const x = em.x(a[1], { k: 'fn', params: [T.obj, T.num].slice(0, Math.max(k, 0)), ret: t.el });
    return e(call(`Js.Range<${ty.str(t.el)}>`, c, x.c), t, P.pri, { fresh: true });
  }
  const x = em.x(a[0]);
  if (a[1]) {
    const el = x.t.k === 'str' ? T.str : x.t.k === 'f64' ? T.num : (x.t.el ?? { k: 'tuple', els: [x.t.key, x.t.v] });
    const f = cb(em, a[1], el, t.el);
    return e(call(`Js.From<${ty.str(el)}, ${ty.str(t.el)}>`, x.t.k === 'str' ? `Js.Chars(${x.c})` : x.c, f.c), t, P.pri, { fresh: true });
  }
  const el = x.t.k === 'str' ? T.str : x.t.k === 'f64' || x.t.k === 'u8' ? T.num : (x.t.el ?? { k: 'tuple', els: [x.t.key, x.t.v] });
  return em.conv(e(x.t.k === 'str' ? `Js.Chars(${x.c})` : x.t.k === 'u8' ? `Js.Bytes(${x.c})` : `${par(x, P.pri)}.AsList()`, arr(el), P.pri, { fresh: true }), t, n);
}
