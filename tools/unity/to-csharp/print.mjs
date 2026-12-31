/* eslint-disable no-control-regex */
// A small line-breaking printer. Code strings carry marks for where a line may be broken.
export const G = '\x01'; // group start
export const g = '\x02'; // group end
export const I = '\x03'; // indent
export const i = '\x04'; // dedent
export const S = '\x05'; // break or nothing
export const L = '\x06'; // break or space
export const H = '\x07'; // always a new line
export const C = '\x0e'; // a comma only when broken
const WIDTH = 120;

// The marks are control characters on purpose.
// eslint-disable-next-line no-control-regex
export const strip = (s) => s.replace(/[\x01-\x05\x0e]/g, '').replace(/[\x06\x07]/g, ' ');

export function print(src) {
  // Which groups hold a forced break (they break too).
  const out = [];
  let col = 0;
  let ind = 0;
  const forced = new Map();
  const ends = new Map();
  const st = [];
  for (let p = 0; p < src.length; p++) {
    const c = src[p];
    if (c === G) st.push(p);
    else if (c === g) {
      const a = st.pop();
      ends.set(a, p);
      if (forced.get(a) && st.length) forced.set(st[st.length - 1], true);
    } else if (c === H && st.length) forced.set(st[st.length - 1], true);
  }
  const mode = [];
  const width = (a, b) => {
    let n = 0;
    for (let p = a; p < b; p++) {
      const c = src[p];
      if (c === H) return Infinity;
      if (c === L) n++;
      else if (c > '\x0e' || c === '\t') n++;
    }
    return n;
  };
  /** Room needed after the group until the next place a line can end. */
  const tail = (p) => {
    let n = 0;
    let depth = 0;
    for (; p < src.length; p++) {
      const c = src[p];
      if (c === H) return n;
      if (c === G) depth++;
      else if (c === g) depth--;
      else if ((c === L || c === S) && depth <= 0 && mode[mode.length - 1 + depth] !== false) return n;
      else if (c > '\x0e') n++;
      if (n > WIDTH) return n;
    }
    return n;
  };
  const nl = () => {
    while (out.length && out[out.length - 1] === ' ') out.pop();
    out.push('\n');
    col = 0;
  };
  const put = (c) => {
    if (col === 0 && c !== '\n') {
      if (c === ' ') return;
      for (let k = 0; k < ind; k++) out.push('    ');
      col = ind * 4;
    }
    out.push(c);
    col++;
  };
  for (let p = 0; p < src.length; p++) {
    const c = src[p];
    switch (c) {
      case G: {
        const e = ends.get(p);
        const start = col === 0 ? ind * 4 : col;
        mode.push(!!forced.get(p) || start + width(p, e) + Math.min(tail(e + 1), 40) > WIDTH);
        break;
      }
      case g:
        mode.pop();
        break;
      case I:
        ind++;
        break;
      case i:
        ind--;
        break;
      case S:
        if (mode[mode.length - 1]) nl();
        break;
      case L:
        if (mode[mode.length - 1]) nl();
        else put(' ');
        break;
      case C:
        if (mode[mode.length - 1]) put(',');
        break;
      case H:
        nl();
        break;
      default:
        put(c);
    }
  }
  return out.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
}
