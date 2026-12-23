import { crittersLeft, type World } from '@ci/sim';

/** How many raccoons are left, at the top of the picture, once they have had enough of you. */
export function createRaccoonHud() {
  const el = document.createElement('div');
  el.id = 'raccoonHud';
  el.style.cssText =
    'position:fixed;top:92px;left:50%;transform:translateX(-50%);z-index:30;font:700 20px/1.25 sans-serif;' +
    'color:#ffd23f;text-shadow:0 2px 4px #000;text-align:center;pointer-events:none;display:none';
  document.body.append(el);
  let shown = '';
  return {
    update(w: World | null) {
      const k = w?.critters;
      const left = w ? crittersLeft(w) : 0;
      const text = k?.flood && left > 0 ? `${left} raccoon${left === 1 ? '' : 's'} left` : '';
      if (text === shown) return;
      shown = text;
      el.textContent = text;
      if (text) {
        const tip = document.createElement('div');
        tip.style.cssText = 'font-size:13px;color:#fff';
        tip.textContent = 'Ammo and bandages are at your car';
        el.append(tip);
      }
      el.style.display = text ? 'block' : 'none';
    },
  };
}
