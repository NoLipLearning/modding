// Turns a model file of the browser game into C# on the look-alike of three.js (Assets/Scripts/Three).
//   node tools/unity/convert/convert.mjs FILE.ts CLASS [NAMESPACE] [ROOT ...]  (C# on stdout, what it could not do on stderr)
// Without roots everything exported is taken, and whatever that needs. What it can't do stays as /*? ... ?*/ to be finished by hand.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
const ts = createRequire(import.meta.url)('typescript');
const S = ts.SyntaxKind;
const home = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const dir = path.join(home, 'packages/client/src/render/');
const [file, cls, space = 'Items', ...roots] = process.argv.slice(2);
/** Where the things of other files are in C#: file name to class. */
const HOMES = JSON.parse(fs.readFileSync(new URL('./homes.json', import.meta.url), 'utf8'));
const program = ts.createProgram([dir + file], { target: 99, module: 99, moduleResolution: 100, strict: true, noUncheckedIndexedAccess: true, skipLibCheck: true, types: [], lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'], baseUrl: home, noEmit: true }); // prettier-ignore
const ck = program.getTypeChecker();
const sf = program.getSourceFile(dir + file);
const src = sf.text;
const warn = [];
const F = ts.TypeFlags;
const up = (s) => (s[0] === '_' ? s : s[0].toUpperCase() + s.slice(1));
const camel = (s) => (/^[A-Z][A-Z0-9_]*$/.test(s) ? s : up(s));
const KW = new Set('long in out base fixed params string double lock object ref event is as float int this operator checked default internal'.split(' ')); // prettier-ignore
const ident = (s) => (KW.has(s) ? '@' + s : s);
const line = (n) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
const bad = (n, why) => (warn.push(`${file}:${n === sf ? '' : line(n)} ${why ?? S[n.kind]}: ${n === sf ? '' : n.getText().slice(0, 100).replace(/\s+/g, ' ')}`), n === sf ? 'object' : `/*? ${n.getText().replace(/\*\//g, '* /')} ?*/`); // prettier-ignore
const wraps = (e) =>
  ts.isParenthesizedExpression(e) ||
  ts.isNonNullExpression(e) ||
  ts.isAsExpression(e) ||
  ts.isSatisfiesExpression(e);
const strip = (e) => { while (e && wraps(e)) e = e.expression; return e; }; // prettier-ignore
const intVars = new Set();
const sym = (n) => ck.getSymbolAtLocation(n);
const realSym = (e) => { let s = sym(e); if (s && s.flags & ts.SymbolFlags.Alias) s = ck.getAliasedSymbol(s); return s; }; // prettier-ignore
const declOf = (e) => realSym(e)?.valueDeclaration;
const typeOf = (e) => ck.getTypeAtLocation(e);
const nn = (t) => ck.getNonNullableType(t);
const isNum = (t) =>
  !!(nn(t).flags & F.NumberLike) || (nn(t).isUnion() && nn(t).types.every((q) => q.flags & F.NumberLike));
const isBool = (t) =>
  !!(nn(t).flags & F.BooleanLike) || (nn(t).isUnion() && nn(t).types.every((q) => q.flags & F.BooleanLike));
const isStr = (t) =>
  !!(nn(t).flags & F.StringLike) || (nn(t).isUnion() && nn(t).types.every((q) => q.flags & F.StringLike));
const canMiss = (t) => t.isUnion() && t.types.some((q) => q.flags & (F.Undefined | F.Null));
const isHex = (e) => {
  e = strip(e);
  if (!e) return false;
  if (ts.isNumericLiteral(e)) return /^0x/i.test(e.getText());
  if (ts.isConditionalExpression(e)) return isHex(e.whenTrue) || isHex(e.whenFalse);
  if (ts.isElementAccessExpression(e)) { const a = strip(e.expression); if (ts.isArrayLiteralExpression(a)) return isHex(a.elements[0]); const d = declOf(a), i = d && strip(d.initializer); return !!i && ts.isArrayLiteralExpression(i) && !!i.elements[0] && isHex(i.elements[0]); } // prettier-ignore
  if (ts.isIdentifier(e)) return intVars.has(sym(e)) && COLOR.test(e.text);
  return false;
};
const isInt = (e) => {
  e = strip(e);
  if (!e) return false;
  if (ts.isNumericLiteral(e)) return !/[.e]/i.test(e.getText()) || /^0x/i.test(e.getText());
  if (ts.isPrefixUnaryExpression(e)) return isInt(e.operand);
  if (ts.isIdentifier(e)) return intVars.has(sym(e));
  if (ts.isBinaryExpression(e)) return [S.PercentToken, S.PlusToken, S.MinusToken, S.AsteriskToken, S.GreaterThanGreaterThanToken, S.GreaterThanGreaterThanGreaterThanToken].includes(e.operatorToken.kind) && isInt(e.left) && isInt(e.right); // prettier-ignore
  if (ts.isConditionalExpression(e)) return isInt(e.whenTrue) && isInt(e.whenFalse);
  if (ts.isElementAccessExpression(e)) return isHex(e);
  if (ts.isPropertyAccessExpression(e)) return e.name.text === 'count' || e.name.text === 'length';
  return false;
};
const COLOR =
  /^(hex|dark|coat|web|ink|cloth|tint|w0|color|deep|c0|shell|trim|wool|red|rim|deepHex|light|pale)$/;
const COUNT = /^(i|j|n|seg|cols|rows|sides|cuts)$/;
const isTHREE = (t) => { const d = (t.symbol?.declarations ?? [])[0]; return !!d && /@types\/three|three\/(src|examples)/.test(d.getSourceFile().fileName); }; // prettier-ignore
/** Types with fields that C# has as a class by name. */
const NAMED = { ...HOMES.types };
function csType(t, name = '', init) {
  const s = t.aliasSymbol?.name ?? t.symbol?.name;
  if (t.isUnion() && canMiss(t)) { const inner = csType(nn(t), name, init); return /^(double|int|bool)$|^\(/.test(inner) ? inner + '?' : inner; } // prettier-ignore
  if (isNum(t)) return (init && isHex(init)) || COLOR.test(name) || COUNT.test(name) ? 'int' : 'double';
  if (isStr(t)) return 'string';
  if (isBool(t)) return 'bool';
  if (t.flags & F.Void) return 'void';
  if (s && NAMED[s]) return NAMED[s];
  if (ck.isTupleType(t))
    return (
      '(' +
      ck
        .getTypeArguments(t)
        .map((q) => csType(q))
        .join(', ') +
      ')'
    );
  if (ck.isArrayType(t)) return `List<${csType(ck.getTypeArguments(t)[0])}>`;
  if (isTHREE(t) || (t.isIntersection?.() && t.types.some(isTHREE))) { const q = isTHREE(t) ? t.symbol.name : t.types.find(isTHREE).symbol.name; return /Geometry$/.test(q) ? 'BufferGeometry' : q === 'Object3DEventMap' ? 'Object3D' : q === 'Vector3Like' ? 'Vector3' : q; } // prettier-ignore
  const sig = t.getCallSignatures();
  if (sig.length) { const p = sig[0].getParameters().map((q) => csType(ck.getTypeOfSymbolAtLocation(q, q.valueDeclaration), q.name)); const r = csType(ck.getReturnTypeOfSignature(sig[0])); return r === 'void' ? (p.length ? `Action<${p.join(', ')}>` : 'Action') : `Func<${[...p, r].join(', ')}>`; } // prettier-ignore
  if (s === 'Set') return `JsSet<${csType(ck.getTypeArguments(t)[0])}>`;
  if (s === 'Map' || s === 'Record' || t.getStringIndexType()) { const a = s === 'Map' ? ck.getTypeArguments(t) : null; return `${a ? 'JsMap' : 'Table'}<${a ? csType(a[0]) : 'string'}, ${csType(a ? a[1] : t.getStringIndexType() ?? t.aliasTypeArguments?.[1])}>`; } // prettier-ignore
  if (s === 'Float32Array') return 'float[]';
  if (s && s !== '__object' && s !== '__type') return s;
  return bad(sf, 'type ' + ck.typeToString(t).slice(0, 120) + ' ' + name);
}
const num = (e) => { const s = e.getText().replace(/_/g, ''); return /^0x/i.test(s) ? s.toLowerCase() : s.replace(/\.$/, ''); }; // prettier-ignore
const dbl = (e) => { const s = strip(e); return ts.isNumericLiteral(s) && isInt(s) ? num(s) + '.0' : x(e); }; // prettier-ignore
const cond = (e) => {
  const s = strip(e);
  if (ts.isBinaryExpression(s) && [S.AmpersandAmpersandToken, S.BarBarToken].includes(s.operatorToken.kind))
    return x(e);
  const t = typeOf(e);
  if (isBool(t)) return canMiss(t) ? `${x(e)} == true` : x(e);
  if (isNum(t)) return `${x(e)} ${canMiss(t) ? 'is { } and not 0' : '!= 0'}`;
  if (isStr(t)) return `!string.IsNullOrEmpty(${x(e)})`;
  return `${x(e)} != null`;
};
const DEF = { Cylinder: 3, Cone: 2, Sphere: 1, Torus: 2, Circle: 1, Capsule: 2, Tube: 1 };
const tupleLen = (e) => { const t = nn(typeOf(e)); return ck.isTupleType(t) ? ck.getTypeArguments(t).length : 0; }; // prettier-ignore
const args = (l) =>
  l.map((a) => {
    if (!ts.isSpreadElement(a)) return x(a);
    const n = tupleLen(a.expression);
    if (!n) return bad(a);
    const b = x(a.expression);
    return [...Array(n)].map((_, i) => `${b}.Item${i + 1}`).join(', ');
  }).join(', '); // prettier-ignore
const isTuple = (e) => { const c = ck.getContextualType(e); return !!c && ck.isTupleType(nn(c)); }; // prettier-ignore
let ind = 0;
const pad = () => '    '.repeat(ind);
const dblLit = (q) =>
  isInt(q) && !isHex(q)
    ? ts.isNumericLiteral(strip(q)) || ts.isPrefixUnaryExpression(strip(q))
      ? x(q) + '.0'
      : x(q)
    : x(q);
function arrOf(e) {
  e = strip(e);
  const el = e.elements.map(strip);
  if (el.length && el.every(ts.isArrayLiteralExpression)) {
    const n = el[0].elements.length;
    const T = [...Array(n)].map((_, i) => { const c = el.map((r) => strip(r.elements[i])); return c.every((q) => q && ts.isStringLiteral(q)) ? 'string' : c.every((q) => isHex(q)) ? 'int' : c.every((q) => q && isNum(typeOf(q))) ? 'double' : csType(typeOf(c[0])); }); // prettier-ignore
    return { t: T, s: n === 1 ? `new[] { ${el.map((r) => x(r.elements[0])).join(', ')} }` : `new (${T.join(', ')})[] { ${el.map((r) => `(${r.elements.map(x).join(', ')})`).join(', ')} }` }; // prettier-ignore
  }
  const allNum = el.length && el.every((q) => isNum(typeOf(q)));
  if (el.every(isInt)) return { int: true, s: `new[] { ${el.map(x).join(', ')} }` };
  return { s: allNum ? `new[] { ${el.map(dblLit).join(', ')} }` : `new[] { ${el.map(x).join(', ')} }` };
}
const FN = HOMES.functions;
const homeOf = (f) => HOMES.files[path.basename(f)];
function outer(n) {
  const d = declOf(n);
  if (!d) return null;
  const f = d.getSourceFile();
  if (f === sf) return null;
  const nm = realSym(n).name;
  if (FN[nm]) return FN[nm];
  const h = homeOf(f.fileName);
  const fn = typeOf(n).getCallSignatures().length > 0;
  return `${h === undefined ? bad(n, 'home of ' + path.basename(f.fileName)) + '.' : h ? h + '.' : ''}${fn ? up(nm) : camel(nm)}`;
}
const isFn = (e) => typeOf(e).getCallSignatures().length > 0;
/** A function or a constant at the top of the file, by its C# name. */
const topName = (e) => {
  const d = declOf(e);
  const fn = d && (ts.isFunctionDeclaration(d) || (ts.isVariableDeclaration(d) && d.initializer && (ts.isArrowFunction(strip(d.initializer)) || ts.isFunctionExpression(strip(d.initializer))))); // prettier-ignore
  return fn ? up(e.text) : null;
};
const literalOf = (e, t) => {
  // an object with named fields
  const T = csType(t);
  const cap = !/Options$|Material$/.test(T);
  return `new ${T.replace(/\?$/, '')} { ${e.properties.map((p) => {
    if (ts.isSpreadAssignment(p)) return bad(p);
    if (ts.isShorthandPropertyAssignment(p)) return `${ident(p.name.text)} = ${ident(p.name.text)}`;
    if (ts.isMethodDeclaration(p)) return `${p.name.text} = ${lambda(p)}`;
    void cap;
    return `${ident(p.name.text)} = ${x(p.initializer)}`;
  }).join(', ')} }`; // prettier-ignore
};
function x(e) {
  switch (e.kind) {
    case S.NumericLiteral:
      return num(e);
    case S.StringLiteral:
    case S.NoSubstitutionTemplateLiteral:
      return JSON.stringify(e.text);
    case S.TemplateExpression:
      return (
        '$"' +
        e.head.text +
        e.templateSpans
          .map(
            (s) =>
              `{${ts.isConditionalExpression(strip(s.expression)) ? `(${x(s.expression)})` : x(s.expression)}}${s.literal.text}`,
          )
          .join('') +
        '"'
      );
    case S.TrueKeyword:
      return 'true';
    case S.FalseKeyword:
      return 'false';
    case S.NullKeyword:
      return 'null';
    case S.ThisKeyword:
      return 'this';
    case S.ParenthesizedExpression: {
      const i = x(e.expression);
      return wraps(e.expression) && !ts.isAsExpression(e.expression)
        ? i
        : /^\([^()]*\)$/.test(i)
          ? i
          : `(${i})`;
    }
    case S.NonNullExpression:
    case S.SatisfiesExpression:
      return x(e.expression);
    case S.AsExpression: {
      const t = typeOf(e);
      if (e.type.getText() === 'const' || !isTHREE(t) || /Material$/.test(t.symbol.name))
        return x(e.expression);
      const T = csType(t);
      return T === csType(typeOf(e.expression)) || T === 'BufferGeometry'
        ? x(e.expression)
        : `((${T})${x(e.expression)})`;
    }
    case S.Identifier: {
      if (e.text === 'undefined') return 'null';
      if (e.text === 'Infinity') return 'double.PositiveInfinity';
      const o = outer(e);
      if (o) return o;
      const d = declOf(e);
      if (d && !ts.isParameter(d)) {
        const n = topName(e);
        if (n) return n;
      }
      return ident(e.text);
    }
    case S.PrefixUnaryExpression:
      if (e.operator === S.ExclamationToken) {
        const c = cond(e.operand);
        return / (!= null)$/.test(c) && !/&&|\|\|/.test(c)
          ? c.replace(/!= null$/, '== null')
          : /^[\w.@]+$/.test(c) || /^\(.*\)$/.test(c)
            ? '!' + c
            : `!(${c})`;
      }
      return (
        { [S.MinusToken]: '-', [S.PlusToken]: '+', [S.PlusPlusToken]: '++', [S.MinusMinusToken]: '--' }[
          e.operator
        ] + x(e.operand)
      );
    case S.PostfixUnaryExpression:
      return x(e.operand) + (e.operator === S.PlusPlusToken ? '++' : '--');
    case S.ConditionalExpression:
      return `${cond(e.condition)} ? ${x(e.whenTrue)} : ${x(e.whenFalse)}`;
    case S.BinaryExpression: {
      const o = e.operatorToken.getText(),
        l = e.left,
        r = e.right;
      if (o === '**')
        return ts.isNumericLiteral(strip(r)) && num(strip(r)) === '2' && ts.isIdentifier(strip(l))
          ? `${x(l)} * ${x(l)}`
          : `Math.Pow(${x(l)}, ${x(r)})`;
      if (o === '/')
        return isInt(l) && isInt(r)
          ? ts.isNumericLiteral(strip(r))
            ? `${x(l)} / ${dbl(r)}`
            : `(double)${x(l)} / ${x(r)}`
          : `${x(l)} / ${x(r)}`;
      if (o === '=' && ts.isArrayLiteralExpression(l))
        return `(${l.elements.map(x).join(', ')}) = ${ts.isArrayLiteralExpression(strip(r)) ? `(${strip(r).elements.map(x).join(', ')})` : x(r)}`;
      if (o === '=' && ts.isElementAccessExpression(l)) return `${x(l)} = ${x(r)}`;
      if (o === '&&' || o === '||')
        return isBool(typeOf(e)) ||
          ts.isIfStatement(e.parent) ||
          ts.isPrefixUnaryExpression(e.parent) ||
          ts.isConditionalExpression(e.parent) ||
          ts.isParenthesizedExpression(e.parent)
          ? `${cond(l)} ${o} ${cond(r)}`
          : o === '||' && (isNum(typeOf(e)) || isStr(typeOf(e)))
            ? `Js.Or(${x(l)}, ${x(r)})`
            : bad(e, 'value of ' + o);
      if (o === '>>>') return `(int)((uint)${x(l)} >> ${x(r)})`;
      if (o === '??' && isNum(typeOf(e))) return `${x(l)} ?? ${x(r)}`;
      if (o === 'instanceof') return `${x(l)} is ${r.getText().replace('THREE.', '')}`;
      if (o === ',') return bad(e);
      return `${x(l)} ${{ '===': '==', '!==': '!=' }[o] ?? o} ${x(r)}`;
    }
    case S.ArrayLiteralExpression: {
      if (isTuple(e))
        return `(${e.elements.some(ts.isSpreadElement) ? args(e.elements) : e.elements.map(x).join(', ')})`;
      const c = ck.getContextualType(e);
      if (e.elements.some(ts.isSpreadElement))
        return `Js.Cat<${csType(ck.getTypeArguments(typeOf(e))[0])}>(${e.elements.map((q) => (ts.isSpreadElement(q) ? x(q.expression) : `new[] { ${x(q)} }`)).join(', ')})`;
      const p = e.parent;
      if (c && ck.isArrayType(nn(c)) && !(ts.isElementAccessExpression(p) || ts.isForOfStatement(p)))
        return `new ${csType(nn(c))} { ${e.elements.map(x).join(', ')} }`
          .replace('{  }', '()')
          .replace(/> \(\)$/, '>()');
      if (!e.elements.length && ck.isArrayType(typeOf(e))) return bad(e);
      return arrOf(e).s;
    }
    case S.ElementAccessExpression: {
      const b = strip(e.expression),
        i = strip(e.argumentExpression),
        t = nn(typeOf(b));
      if (ck.isTupleType(t) && ts.isNumericLiteral(i)) return `${x(b)}.Item${+i.text + 1}`;
      if (!isNum(typeOf(i))) return `${x(b)}[${x(i)}]`;
      if (ck.isTupleType(t) && !ts.isArrayLiteralExpression(b)) return bad(e);
      return `${ts.isArrayLiteralExpression(b) ? arrOf(b).s : x(b)}[${isInt(i) ? x(i) : `(int)(${x(i)})`}]`;
    }
    case S.PropertyAccessExpression: {
      const t = e.expression.getText(),
        n = e.name.text;
      if (t === 'Math') return n === 'PI' ? 'Math.PI' : bad(e);
      if (t === 'THREE')
        return (
          {
            DoubleSide: 'Side.Double',
            BackSide: 'Side.Back',
            FrontSide: 'Side.Front',
            AdditiveBlending: 'Blending.Additive',
            NormalBlending: 'Blending.Normal',
          }[n] ?? bad(e)
        );
      if (n === 'length') {
        const T = nn(typeOf(e.expression));
        return `${x(e.expression)}.${ck.isArrayType(T) && !declOf(strip(e.expression)) ? 'Count' : isStr(T) || csType(T).endsWith('[]') || ARR.has(realSym(strip(e.expression))) ? 'Length' : 'Count'}`;
      }
      const q = e.questionDotToken ? '?' : '';
      if (t.startsWith('THREE.MathUtils')) return bad(e);
      return `${x(e.expression)}${q}.${isFn(e) && !/^(onBeforeRender|update|make|hold)$/.test(n) ? up(n) : ident(n)}`;
    }
    case S.NewExpression: {
      const n = e.expression.getText().replace('THREE.', ''),
        a = e.arguments ?? [];
      if (n === 'Map' || n === 'Set') return `new ${csType(typeOf(e))}()`;
      if (n === 'Float32Array') return `new float[${x(a[0])}]`;
      if (/Material$/.test(n))
        return `new ${n} ${a.length && ts.isObjectLiteralExpression(strip(a[0])) ? literalOf(strip(a[0]), typeOf(e)).replace(/^new \w+ /, '') : a.length ? bad(a[0]) : '{ }'}`;
      if (n === 'ExtrudeGeometry') {
        const o = strip(a[1]);
        return `new ExtrudeGeometry(${x(a[0])}, new ExtrudeOptions ${o && ts.isObjectLiteralExpression(o) ? `{ ${o.properties.map((p) => (ts.isPropertyAssignment(p) ? `${p.name.text} = ${x(p.initializer)}` : p.name ? p.name.text + ' = ' + p.name.text : bad(p))).join(', ')} }` : bad(e)})`;
      }
      return `new ${{ PartKit: 'PartKit', Parts: 'Parts' }[n] ?? n}(${args(a)})`;
    }
    case S.CallExpression:
      return call(e);
    case S.ArrowFunction:
    case S.FunctionExpression:
      return lambda(e);
    case S.ObjectLiteralExpression: {
      const c = ck.getContextualType(e);
      if (c && !c.isUnion?.()) {
        const n = c.aliasSymbol?.name ?? c.symbol?.name;
        if (n && n !== '__type' && n !== '__object') return literalOf(e, c);
      }
      if (c && canMiss(c)) {
        const q = nn(c),
          n = q.aliasSymbol?.name ?? q.symbol?.name;
        if (n && n !== '__type') return literalOf(e, q);
      }
      return bad(e);
    }
  }
  return bad(e);
}
const ARR = new Set();
const chainNL = (e) => src.slice(e.expression.expression.end, e.expression.name.getStart()).includes('\n');
const SMALL = { castShadow: 1 };
void DEF;
void SMALL;
function call(e) {
  const f = e.expression,
    a = e.arguments;
  if (ts.isPropertyAccessExpression(f)) {
    const o = f.expression.getText(),
      n = f.name.text;
    if (o === 'Math') {
      if (n === 'hypot') return `Js.Hypot(${args(a)})`;
      if (n === 'round') return `Math.Floor(${x(a[0])} + 0.5)`;
      if (n === 'floor' || n === 'ceil') return `Math.${n === 'ceil' ? 'Ceiling' : 'Floor'}(${x(a[0])})`;
      if ((n === 'max' || n === 'min') && a.length > 2)
        return a.slice(1).reduce((s, q) => `${s}, ${x(q)}`, `Js.${up(n)}(${x(a[0])}`) + ')';
      return `Math.${up(n)}(${args(a)})`;
    }
    if (o === 'THREE.MathUtils')
      return n === 'clamp'
        ? `Math.Max(${x(a[1])}, Math.Min(${x(a[2])}, ${x(a[0])}))`
        : n === 'smoothstep'
          ? `Smooth(${args(a)})`
          : bad(e);
    if (o === 'Array' && n === 'from' && a.length === 2) {
      const l = strip(a[0]);
      if (ts.isObjectLiteralExpression(l))
        return `Js.From(${x(l.properties[0].initializer)}, ${lambda(a[1])})`;
    }
    if (o === 'Object' && n === 'keys') return `Js.Keys(${x(a[0])})`;
    if (o === 'Object' && n === 'values') return `Js.Values(${x(a[0])})`;
    if (o === 'Array' || o === 'Object') return bad(e);
    const NL = chainNL(e);
    let com = '';
    if (NL) {
      const m = (src.slice(f.expression.end, f.name.getStart()).match(/\/\/[^\n]*/g) ?? []).filter(
        (q) => !/prettier/.test(q),
      );
      com = m.map((q) => `\n${pad()}    ${q}`).join('');
    }
    const b = x(f.expression),
      T = nn(typeOf(f.expression));
    const list = ck.isArrayType(T) || ck.isTupleType(T),
      map = T.symbol?.name === 'Map';
    let nm = up(n);
    if (list) {
      if (n === 'push')
        return a.length === 1 && !ts.isSpreadElement(a[0])
          ? `${b}.Add(${x(a[0])})`
          : a.length === 1
            ? `${b}.AddRange(${x(a[0].expression)})`
            : `${b}.AddRange(${arrOf({ kind: S.ArrayLiteralExpression, elements: a }).s})`;
      if (
        n === 'forEach' &&
        ts.isArrowFunction(a[0]) &&
        a[0].parameters.length === 1 &&
        !ts.isStatement(e.parent.parent)
      )
        nm = 'ForEach';
      if (n === 'includes') nm = 'Has';
      if (n === 'map') nm = 'Map';
      if (n === 'some') nm = 'Some';
      if (n === 'every') nm = 'Every';
      if (n === 'find') nm = 'Find';
      if (n === 'filter') nm = 'Filter';
      if (['reduce', 'sort'].includes(n)) return bad(e);
    }
    const q = f.questionDotToken ? '?' : '';
    if (n === 'set' && ts.isIdentifier(strip(f.expression)) === false && /\.color$|\.emissive$/.test(o))
      nm = 'Set';
    const s = `${b}${com}${NL ? `\n${pad()}    ` : ''}${q}.${nm}(${args(a)})`;
    if (
      (n === 'add' || n === 'clone' || n === 'remove') &&
      isTHREE(T) &&
      !ts.isExpressionStatement(e.parent) &&
      ['Group', 'Mesh'].includes(csType(T))
    )
      return `((${csType(T)})${s})`;
    return s;
  }
  if (ts.isIdentifier(f)) {
    const d = declOf(f);
    if (f.text === 'Number' || f.text === 'String') return x(a[0]);
    if (f.text === 'mergeGeometries') return `BufferGeometry.Merge(${args(a)})`;
    if (d && ts.isParameter(d)) return `${ident(f.text)}(${args(a)})`;
    return `${x(f)}(${args(a)})`;
  }
  return bad(e);
}
const unpack = (ps) =>
  ps
    .filter((p) => ts.isArrayBindingPattern(p.name))
    .map(
      (p) =>
        `var (${p.name.elements.map((q) => (ts.isOmittedExpression(q) ? '_' : ident(q.name.text))).join(', ')}) = t${ps.indexOf(p)};`,
    );
const params = (ps) =>
  ps.map((p, k) => {
    const init = p.initializer, nm = ts.isIdentifier(p.name) ? p.name.text : 't' + k;
    let T = csType(typeOf(p), nm, init);
    if (T === 'int' && ts.isIdentifier(p.name)) intVars.add(sym(p.name));
    let d = '';
    if (init) d = ts.isArrayLiteralExpression(strip(init)) ? ' = default' : ` = ${x(init)}`;
    else if (p.questionToken) { if (T.startsWith('(')) { T = T.replace(/\?$/, ''); d = ' = default'; } else d = ' = null'; }
    if (p.questionToken && isTHREE(nn(typeOf(p)))) T = T.replace(/\?$/, '');
    return `${T} ${ident(nm)}${d}`;
  }).join(', '); // prettier-ignore
function lambda(fn) {
  const nms = fn.parameters.map((p, i) => (ts.isIdentifier(p.name) ? ident(p.name.text) : 't' + i));
  for (const p of fn.parameters)
    if (ts.isIdentifier(p.name) && isNum(typeOf(p)) && ['i', 'j'].includes(p.name.text))
      intVars.add(sym(p.name));
  const h = `${nms.length === 1 ? nms[0] : `(${nms.join(', ')})`} => `,
    u = unpack(fn.parameters);
  if (ts.isBlock(fn.body)) return h.trimEnd() + '\n' + block(fn.body, u);
  if (u.length) {
    ind++;
    const s = `${h.trimEnd()}\n${pad().slice(4)}{\n${pad()}${u.join(' ')}\n${pad()}return ${x(fn.body)};\n${pad().slice(4)}}`;
    ind--;
    return s;
  }
  return h + x(fn.body);
}
function block(b, first = []) {
  const o = pad() + '{\n';
  ind++;
  const s = first.map((q) => pad() + q + '\n').join('') + b.statements.map(stmt).join('');
  ind--;
  return o + s + pad() + '}';
}
const comments = (n) =>
  (ts.getLeadingCommentRanges(src, n.getFullStart()) ?? []).map((c) => src.slice(c.pos, c.end)).filter((c) => !/prettier|eslint/.test(c))
    .map((c) => (c.startsWith('/*') ? c.replace(/^\/\*\*?\s*|\s*\*\/$/g, '').split('\n').map((l) => l.replace(/^\s*\*\s?/, '').trim()).filter(Boolean).map((l) => pad() + '/// ' + l + '\n').join('') : pad() + c + '\n')).join(''); // prettier-ignore
const body = (s) => { if (ts.isBlock(s)) return block(s) + '\n'; ind++; const r = stmt(s); ind--; return r; }; // prettier-ignore
function varDecl(d) {
  const i = d.initializer && strip(d.initializer);
  const konst = d.parent.flags & ts.NodeFlags.Const;
  if (ts.isArrayBindingPattern(d.name)) {
    const names = d.name.elements.map((q) => (ts.isOmittedExpression(q) ? null : q.name));
    if (ts.isArrayLiteralExpression(i)) {
      const hx = i.elements.map((q) => isHex(q));
      names.forEach((n, k) => hx[k] && n && intVars.add(sym(n)));
      if (i.elements.every((q) => isNum(typeOf(q))))
        return `${hx.every(Boolean) ? 'int' : 'double'} ${names.map((n, k) => `${ident(n.text)} = ${x(i.elements[k])}`).join(', ')};`;
      return names.map((n, k) => `var ${ident(n.text)} = ${x(i.elements[k])};`).join(' ');
    }
    return `var (${names.map((n) => (n ? ident(n.text) : '_')).join(', ')}) = ${x(i)};`;
  }
  if (ts.isObjectBindingPattern(d.name)) {
    if (ts.isIdentifier(i) || ts.isPropertyAccessExpression(i))
      return `var (${d.name.elements.map((q) => ident(q.name.text)).join(', ')}) = (${d.name.elements.map((q) => `${x(i)}.${ident((q.propertyName ?? q.name).text)}`).join(', ')});`;
    return bad(d);
  }
  const n = d.name.text;
  if (i && (ts.isArrowFunction(i) || ts.isFunctionExpression(i))) return func(up(n), i, '');
  const t = typeOf(d.name);
  if (isNum(t) && !canMiss(t)) {
    const int = i && (isHex(i) || (isInt(i) && (COUNT.test(n) || konst)));
    if (int) intVars.add(sym(d.name));
    return `${int ? 'int' : 'double'} ${ident(n)}${i ? ` = ${x(i)}` : ''};`;
  }
  if (i && ts.isArrayLiteralExpression(i) && i.elements.length) {
    if (ck.isTupleType(nn(t))) return `${csType(nn(t))} ${ident(n)} = (${i.elements.map(x).join(', ')});`;
    const A = arrOf(i);
    ARR.add(sym(d.name));
    return `var ${ident(n)} = ${A.s};`;
  }
  if (i && ts.isArrayLiteralExpression(i)) return `var ${ident(n)} = new ${csType(t)}();`;
  if (!i) return `${csType(t)} ${ident(n)}${canMiss(t) ? ' = null' : ''};`;
  if (!konst && /^(BufferGeometry|Group|Object3D|Material|Vector3)$/.test(csType(t)))
    return `${csType(t)} ${ident(n)} = ${x(i)};`;
  if (i.kind === S.NullKeyword) return `${csType(t)} ${ident(n)} = null;`;
  return `var ${ident(n)} = ${x(i)};`;
}
const retType = (fn) => { const t = ck.getReturnTypeOfSignature(ck.getSignatureFromDeclaration(fn)); return csType(t); }; // prettier-ignore
function func(name, fn, mod) {
  const ps = params(fn.parameters),
    u = unpack(fn.parameters),
    T = retType(fn);
  if (ts.isBlock(fn.body)) return `${mod}${T} ${name}(${ps})\n${block(fn.body, u)}`;
  ind++;
  const s = u.length ? `${mod}${T} ${name}(${ps})\n${pad().slice(4)}{\n${pad()}${u.join(' ')}\n${pad()}${T === 'void' ? '' : 'return '}${x(fn.body)};\n${pad().slice(4)}}` : `${mod}${T} ${name}(${ps}) =>\n${pad()}${x(fn.body)};`; // prettier-ignore
  ind--;
  return s.replace(/ =>\n\s+(?=[^\n]{1,90}$)/, ' => ');
}
function stmt(s) {
  const c = comments(s),
    p = pad();
  switch (s.kind) {
    case S.VariableStatement:
      return c + s.declarationList.declarations.map((d) => p + varDecl(d) + '\n').join('');
    case S.ExpressionStatement: {
      const e = strip(s.expression);
      // A list walked with its counter.
      if (
        ts.isCallExpression(e) &&
        ts.isPropertyAccessExpression(e.expression) &&
        e.expression.name.text === 'forEach' &&
        ts.isArrowFunction(e.arguments[0]) &&
        ck.isArrayType(nn(typeOf(e.expression.expression)))
      ) {
        const fn = e.arguments[0],
          [a, i] = fn.parameters,
          l = x(e.expression.expression);
        const nm = ts.isIdentifier(a.name)
          ? ident(a.name.text)
          : `(${a.name.elements?.map((q) => ident(q.name.text)).join(', ')})`;
        if (i) intVars.add(sym(i.name));
        const inner = ts.isBlock(fn.body)
          ? fn.body.statements
              .map((q) => {
                ind++;
                const r = stmt(q);
                ind--;
                return r;
              })
              .join('')
          : `${p}    ${x(fn.body)};\n`;
        if (i) {
          const k = i.name.text;
          return `${c}${p}for (var ${k} = 0; ${k} < ${l}.${ARR.has(realSym(strip(e.expression.expression))) ? 'Length' : 'Count'}; ${k}++)\n${p}{\n${p}    var ${nm} = ${l}[${k}];\n${inner}${p}}\n`;
        }
        return `${c}${p}foreach (var ${nm} in ${l})\n${p}{\n${inner}${p}}\n`;
      }
      if (ts.isBinaryExpression(e) && e.operatorToken.kind === S.AmpersandAmpersandToken)
        return `${c}${p}if (${cond(e.left)}) ${x(e.right)};\n`;
      return c + p + x(e) + ';\n';
    }
    case S.ReturnStatement: {
      const e = s.expression && strip(s.expression);
      if (e && ts.isObjectLiteralExpression(e)) {
        const t = ck.getContextualType(e);
        const n = t?.aliasSymbol?.name ?? t?.symbol?.name;
        if (!n || /^__/.test(n))
          return (
            c +
            p +
            `return (${e.properties.map((q) => (ts.isPropertyAssignment(q) ? x(q.initializer) : q.name ? ident(q.name.text) : bad(q))).join(', ')});\n`
          );
      }
      return c + p + (e ? `return ${x(e)};` : 'return;') + '\n';
    }
    case S.IfStatement: return c + p + `if (${cond(s.expression)})\n` + body(s.thenStatement) + (s.elseStatement ? p + (ts.isIfStatement(s.elseStatement) ? 'else ' + stmt(s.elseStatement).trimStart() : 'else\n' + body(s.elseStatement)) : ''); // prettier-ignore
    case S.ContinueStatement:
      return p + 'continue;\n';
    case S.BreakStatement:
      return p + 'break;\n';
    case S.EmptyStatement:
      return '';
    case S.Block:
      return c + block(s) + '\n';
    case S.WhileStatement:
      return c + p + `while (${cond(s.expression)})\n` + body(s.statement);
    case S.SwitchStatement: {
      let o = c + p + `switch (${x(s.expression)})\n${p}{\n`;
      ind++;
      for (const q of s.caseBlock.clauses) {
        o += comments(q) + pad() + (ts.isDefaultClause(q) ? 'default:' : `case ${x(q.expression)}:`) + '\n';
        ind++;
        const st =
          q.statements.length === 1 && ts.isBlock(q.statements[0])
            ? q.statements[0].statements
            : q.statements;
        const decl = st.some(ts.isVariableStatement);
        if (st.length) {
          if (decl) {
            o += pad().slice(4) + '{\n';
          }
          o += st.map(stmt).join('');
          const l = st[st.length - 1];
          if (![S.BreakStatement, S.ReturnStatement, S.ContinueStatement].includes(l.kind))
            o += pad() + 'break;\n';
          if (decl) o += pad().slice(4) + '}\n';
        }
        ind--;
      }
      ind--;
      return o + p + '}\n';
    }
    case S.ForStatement: {
      const d = s.initializer?.declarations ?? [];
      const steps = /\+\+|--|[+-]= ?\d+$/.test(s.incrementor?.getText() ?? '');
      for (const q of d) if (q.initializer && isInt(q.initializer) && steps) intVars.add(sym(q.name));
      const int = d.every((q) => isInt(q.initializer)) && steps;
      return c + p + `for (${int && d.length === 1 ? 'var' : int ? 'int' : 'double'} ${d.map((q) => `${ident(q.name.text)} = ${x(q.initializer)}`).join(', ')}; ${x(s.condition)}; ${x(s.incrementor)})\n` + body(s.statement); // prettier-ignore
    }
    case S.ForOfStatement: {
      const d = s.initializer.declarations[0],
        ex = strip(s.expression);
      const nm = ts.isArrayBindingPattern(d.name) ? (d.name.elements.length === 1 ? ident(d.name.elements[0].name.text) : `(${d.name.elements.map((q) => (ts.isOmittedExpression(q) ? '_' : ident(q.name.text))).join(', ')})`) : ts.isIdentifier(d.name) ? ident(d.name.text) : bad(d); // prettier-ignore
      if (ts.isArrayLiteralExpression(ex) && !ex.elements.some(ts.isSpreadElement)) {
        const A = arrOf(ex);
        if (ts.isArrayBindingPattern(d.name))
          d.name.elements.forEach((q, i) => A.t?.[i] === 'int' && q.name && intVars.add(sym(q.name)));
        else if (A.int) intVars.add(sym(d.name));
        return c + p + `foreach (var ${nm} in ${A.s})\n` + body(s.statement);
      }
      return c + p + `foreach (var ${nm} in ${x(ex)})\n` + body(s.statement);
    }
    case S.FunctionDeclaration:
      return c + p + func(up(s.name.text), s, '') + '\n';
  }
  return c + p + bad(s) + '\n';
}
// The top of the file: what the roots need.
const tops = new Map();
for (const s of sf.statements) {
  if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name)) tops.set(d.name.text, s); // prettier-ignore
  if (ts.isFunctionDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isClassDeclaration(s))
    tops.set(s.name.text, s);
}
const exported = (s) => s.modifiers?.some((m) => m.kind === S.ExportKeyword);
const need = new Set();
const visit = (n) => { if (ts.isIdentifier(n) && tops.has(n.text)) { const d = realSym(n)?.declarations?.[0]; if (d && d.getSourceFile() === sf && !ts.isParameter(d)) want(n.text); } ts.forEachChild(n, visit); }; // prettier-ignore
const want = (n) => { const s = tops.get(n); if (!s) return void warn.push('no root ' + n); if (need.has(s)) return; need.add(s); visit(s); }; // prettier-ignore
if (roots.length) roots.forEach(want);
else for (const [n, s] of tops) if (exported(s) && !/_PIECES$/.test(n)) want(n);
for (const s of need) if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) { const i = d.initializer && strip(d.initializer); if (i && (isHex(i) || (isInt(i) && isNum(typeOf(d.name))))) intVars.add(sym(d.name)); if (i && ts.isArrayLiteralExpression(i) && !ck.isTupleType(typeOf(d.name))) ARR.add(sym(d.name)); } // prettier-ignore
ind = 2;
let out = '',
  before = '';
const tableName = (n) => HOMES.names[n] ?? camel(n);
void tableName;
for (const s of sf.statements) {
  if (!need.has(s)) continue;
  const big = !ts.isVariableStatement(s) || /\n/.test(s.getText());
  if (out && (big || before)) out += '\n';
  before = big;
  if (ts.isFunctionDeclaration(s)) { out += comments(s) + pad() + func(up(s.name.text), s, 'public static ') + '\n'; continue; } // prettier-ignore
  if (ts.isTypeAliasDeclaration(s)) {
    if (NAMED[s.name.text]) continue;
    if (!ts.isTypeLiteralNode(s.type)) {
      if (!ts.isUnionTypeNode(s.type) && !ts.isTupleTypeNode(s.type)) bad(s);
      continue;
    }
    out += comments(s) + `${pad()}public sealed class ${s.name.text}\n${pad()}{\n`;
    ind++;
    for (const m of s.type.members)
      out += comments(m) + `${pad()}public ${csType(typeOf(m), m.name.text)} ${ident(m.name.text)};\n`;
    ind--;
    out += pad() + '}\n';
    continue;
  }
  if (ts.isClassDeclaration(s)) { out += pad() + bad(s) + '\n'; continue; } // prettier-ignore
  for (const d of s.declarationList.declarations) {
    const n = d.name.text,
      i = d.initializer && strip(d.initializer),
      c = comments(s),
      C = camel(n);
    const konst = s.declarationList.flags & ts.NodeFlags.Const;
    const ro = konst ? 'public static readonly' : 'static';
    if (i && ts.isArrowFunction(i)) { out += c + pad() + func(up(n), i, 'public static ') + '\n'; continue; } // prettier-ignore
    const t = typeOf(d.name);
    if (
      i &&
      ts.isObjectLiteralExpression(i) &&
      i.properties.length &&
      i.properties.every(
        (q) => ts.isMethodDeclaration(q) || ts.isSpreadAssignment(q) || (q.name && isFn(q.name)),
      )
    ) {
      out += `${c}${pad()}public static readonly Table<Func<Group>> ${C} = new Table<Func<Group>>\n${pad()}{\n`;
      ind++;
      const spreads = [];
      for (const q of i.properties) {
        if (ts.isSpreadAssignment(q)) { spreads.push(x(q.expression)); continue; } // prettier-ignore
        const k = JSON.stringify(q.name.text);
        out += comments(q);
        if (ts.isShorthandPropertyAssignment(q)) { const sy = ck.getShorthandAssignmentValueSymbol(q); const o = sy.flags & ts.SymbolFlags.Alias ? ck.getAliasedSymbol(sy) : sy; const f = o.valueDeclaration.getSourceFile(); out += `${pad()}[${k}] = ${f === sf ? '' : homeOf(f.fileName) + '.'}${up(q.name.text)},\n`; continue; } // prettier-ignore
        const fn = ts.isMethodDeclaration(q) ? q : strip(q.initializer);
        let v;
        if (!ts.isArrowFunction(fn) && !ts.isMethodDeclaration(fn)) v = x(fn);
        else if (ts.isBlock(fn.body)) v = '() =>\n' + block(fn.body);
        else { ind++; v = `() =>\n${pad()}${x(fn.body)}`; ind--; } // prettier-ignore
        out += `${pad()}[${k}] = ${v.replace(/^\(\) =>\n\s+(?=[^\n]*$)/, '() => ')},\n`;
      }
      ind--;
      out += pad() + '};\n';
      if (spreads.length) warn.push(`${file}: ${C} also holds ${spreads.join(', ')}`);
      continue;
    }
    if (
      i &&
      ts.isObjectLiteralExpression(i) &&
      i.properties.some(
        (q) =>
          ts.isPropertyAssignment(q) &&
          ts.isObjectLiteralExpression(strip(q.initializer)) &&
          strip(q.initializer).properties.some((w) => w.name?.text === 'make'),
      )
    ) {
      out += `${c}${pad()}public static readonly Table<Worn> ${C} = new Table<Worn>\n${pad()}{\n`;
      ind++;
      for (const q of i.properties) {
        if (ts.isSpreadAssignment(q)) { warn.push(`${file}: ${C} also holds ${x(q.expression)}`); continue; } // prettier-ignore
        const o = strip(q.initializer);
        if (!ts.isObjectLiteralExpression(o)) { out += `${pad()}[${JSON.stringify(q.name.text)}] = ${x(o)},\n`; continue; } // prettier-ignore
        out += comments(q) + `${pad()}[${JSON.stringify(q.name.text)}] = new Worn\n${pad()}{\n`;
        ind++;
        for (const w of o.properties) {
          const k = w.name.text,
            v = ts.isPropertyAssignment(w) ? strip(w.initializer) : w;
          let r;
          if (ts.isMethodDeclaration(w) || ts.isArrowFunction(v)) { const fn = v; const nms = fn.parameters.map((p, z) => (ts.isIdentifier(p.name) ? ident(p.name.text) : 't' + z)); if (k === 'make' && !nms.length) nms.push('_'); const h = nms.length === 1 ? nms[0] : `(${nms.join(', ')})`; if (ts.isBlock(fn.body)) r = `${h} =>\n${block(fn.body)}`; else { ind++; r = `${h} =>\n${pad()}${x(fn.body)}`; ind--; } } // prettier-ignore
          else if (k === 'make') { const n = typeOf(v).getCallSignatures()[0].getParameters().length; r = n ? x(v) : `_ => ${x(v)}()`; } // prettier-ignore
          else r = x(v);
          out += `${pad()}${k} = ${r.replace(/ =>\n\s+(?=[^\n]{1,90}$)/, ' => ')},\n`;
        }
        ind--;
        out += pad() + '},\n';
      }
      ind--;
      out += pad() + '};\n';
      continue;
    }
    if (isNum(t) && !canMiss(t)) { const v = i ? x(i) : '0'; const calls = /Math\.(?!PI)|\w\(/.test(v); const o = /\b[A-Z][a-z]\w*\./.test(v.replace(/Math\.PI/g, '')); out += c + pad() + `${konst && !calls && !o ? 'public const' : ro} ${i && (isHex(i) || isInt(i)) ? 'int' : 'double'} ${C} = ${v};\n`; continue; } // prettier-ignore
    if (isStr(t)) { out += c + pad() + `${konst ? 'public const' : ro} string ${C} = ${x(i)};\n`; continue; } // prettier-ignore
    if (i && ts.isArrayLiteralExpression(i) && !ck.isTupleType(nn(t))) { const A = arrOf(i); out += c + pad() + `${ro} ${A.t && A.t.length > 1 ? `(${A.t.join(', ')})[]` : A.int ? 'int[]' : i.elements[0] && ts.isStringLiteral(strip(i.elements[0])) ? 'string[]' : isNum(typeOf(i.elements[0])) ? 'double[]' : csType(typeOf(i.elements[0])) + '[]'} ${C} = ${A.s};\n`; continue; } // prettier-ignore
    if (i && ts.isObjectLiteralExpression(i) && i.properties.every((q) => ts.isPropertyAssignment(q) && isNum(typeOf(q.initializer)) && ts.isIdentifier(q.name))) { // a handful of named numbers
      out += c + pad() + `public static readonly (${i.properties.map((q) => 'double ' + ident(q.name.text)).join(', ')}) ${C} = (${i.properties.map((q) => x(q.initializer)).join(', ')});\n`; continue; } // prettier-ignore
    out +=
      c +
      pad() +
      `${ro} ${csType(t)} ${C}${i && i.kind !== S.NullKeyword ? ` = ${ck.isTupleType(nn(t)) && ts.isArrayLiteralExpression(i) ? `(${i.elements.map(x).join(', ')})` : x(i)}` : ''};\n`;
  }
}
const first = sf.statements.find((s) => !ts.isImportDeclaration(s));
void first;
process.stdout.write(`using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

namespace PaidLeave.${space}
{
    /// As \`render/${file}\`.
    public static class ${cls}
    {
${out}    }
}
`);
console.error(warn.join('\n'));
