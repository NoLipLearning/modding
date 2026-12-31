/* global MutationObserver, setInterval, setTimeout */
/** The page itself: everything of index.html in both, and what happens when things in it are pressed, changed and moved about. */
import { dice, old, pageData, told } from '../old.mjs';

export async function ask() {
  const { dom, canvas, web } = await old({ page: true });
  const { body } = dom;
  const page = pageData();
  const d = dice(3);
  const heard = [];
  const all = [...body.all()];
  all.forEach((e, i) => {
    for (const t of ['click', 'input', 'change', 'focus', 'blur'])
      e.addEventListener(t, () => heard.push(`${t} ${i}`));
  });
  let n = 0;
  void all[5].attrs; // the watch below tells once for all changes at a time
  new MutationObserver(() => heard.push('watch')).observe(all[5], {
    attributes: true,
    attributeFilter: ['class'],
  });
  setInterval(() => heard.push(`every ${++n}`), 300);
  setTimeout(() => heard.push('once'), 700);
  const steps = [];
  const seen = [];
  for (let i = 0; i < 900; i++) {
    const [how, at, to] = [d.pick(['press', 'click', 'class', 'hide', 'move', 'clone', 'text', 'value', 'html', 'ring', 'before', 'focus']), d.int(all.length), d.int(all.length)]; // prettier-ignore
    steps.push([how, at, to]);
    const [e, f] = [all[at], all[to]];
    if (how === 'press') e.press();
    if (how === 'click') e.click();
    if (how === 'class') e.classList.toggle(d.pick(['on']));
    if (how === 'class') all[5].classList.toggle('x');
    if (how === 'hide') e.hidden = !e.hidden;
    if (how === 'move' && !e.contains(f) && !e.canvas) f.append(e);
    if (how === 'before' && !e.contains(f) && f.parent) f.before(e);
    if (how === 'clone' && e.childNodes.length < 5) f.after(e.cloneNode(true));
    if (how === 'text' && !e.children.length) e.textContent = `text ${i}`;
    if (how === 'value' && e.tag === 'input') e.value = String(i);
    if (how === 'html' && !e.children.length) e.innerHTML = `a &amp; b<br><b style="color: red">${i}</b> c`;
    if (how === 'focus') e.focus();
    await null;
    await null;
    if (how === 'ring') web.ring(i / 10);
    await null;
    await null;
    seen.push(heard.splice(0).join(', '));
  }
  return {
    text: JSON.stringify({ page, steps }),
    want: { seen, end: told(body, canvas.ORDERS) },
  };
}
