/**
 * Plays a menu the way a player does, for parts of check.mjs: presses, fields, keys, time. Every step is written down for
 * UiPlay.cs, which does the same to the C# page, and after each one both tell what they were asked to watch.
 */
import { pageData, told } from './old.mjs';

/** `old`: what `old({ page: true })` gave. `watch`: selectors, each told whole when it changed. `own`: what a step that only this part knows does. */
export function play(old, { watch, own = {}, day = Date.UTC(2026, 11, 31, 22, 30) }) {
  const { dom, canvas, web } = old;
  const g = globalThis;
  const page = pageData();
  let now = 0;
  g.Date = class extends Date {
    constructor(...a) {
      super(...(a.length ? a : [day + now]));
    }
    static now = () => day + now;
  };
  // Somewhere to copy to, that fails when it is told to.
  let deaf = false;
  g.hosts = {
    menu: {
      Copy(s) {
        if (deaf) throw new Error('no');
        log.push(`copied ${s}`);
      },
    },
  };
  const log = [];
  const steps = [];
  const seen = [];
  const was = new Map();
  const settle = async () => {
    for (let i = 0; i < 30; i++) await null;
  };
  /** Does one step, and writes down what came of it. */
  async function act(how, ...a) {
    steps.push([how, ...a]);
    const at = () => dom.root.querySelectorAll(a[0])[a[1]];
    try {
      if (how === 'press') at().press();
      else if (how === 'tell') at().tell(a[2]);
      else if (how === 'set') {
        at().value = a[2];
        at().tell('input');
        at().tell('change');
      } else if (how === 'focus') at().focus();
      else if (how === 'blur') dom.page.focus?.blur();
      else if (how === 'hide') at().hidden = a[2];
      else if (how === 'key') g.document.activeElement.tell('keydown', { code: a[0], key: a[1], shiftKey: a[2], repeat: false }); // prettier-ignore
      else if (how === 'ring') web.ring((now += a[0]) / 1000);
      else if (how === 'deaf') deaf = a[0];
      else if (how === 'store') a[1] === null ? localStorage.removeItem(a[0]) : localStorage.setItem(a[0], a[1]);
      else await own[how](...a);
    } catch (e) {
      throw new Error(`step ${steps.length} ${JSON.stringify(steps.at(-1)).slice(0, 300)}`, { cause: e });
    }
    await settle();
    const saw = { log: log.splice(0), focus: focused() };
    for (const sel of watch) {
      const is = JSON.stringify(dom.root.querySelectorAll(sel).map((e) => told(e, canvas.ORDERS)));
      if (is !== was.get(sel)) saw[sel] = JSON.parse(is);
      was.set(sel, is);
    }
    const kept = JSON.stringify(localStorage.all());
    if (kept !== was.get('')) saw.kept = JSON.parse(kept);
    was.set('', kept);
    seen.push(saw);
  }
  const focused = () => {
    const f = dom.page.focus;
    return f ? `${f.tag} ${f.id} ${f.className} ${f.textContent.slice(0, 40)}` : '';
  };
  return {
    act,
    log,
    /** How many there are now. */
    count: (sel) => dom.root.querySelectorAll(sel).length,
    /** One of these, by chance; nothing happens when there is none. */
    async any(d, how, sel, ...more) {
      const n = dom.root.querySelectorAll(sel).length;
      if (n) await act(how, sel, d.int(n), ...more);
    },
    done: () => ({ text: JSON.stringify({ page, day, watch, steps }), want: seen }),
  };
}
