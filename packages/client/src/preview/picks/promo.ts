// PREVIEW ONLY: the promotion card at the end of a shift, today's and with the new joke.
import '../../ui/styles.css';
import { xpBlock } from '../../ui/xp';
import { NEW } from './kit';

export const promo = {
  promo() {
    document.body.style.cssText = 'background:#0b0f16;margin:0;padding:28px;color:#e8ecf2';
    const b = xpBlock({
      xp: 74,
      parts: [
        ['Nobody died', 40],
        ['Found the right house', 20],
        ['Kept both shoes', 14],
      ],
      from: 3,
      to: 4,
      total: 652,
    });
    b.style.width = '640px';
    if (NEW) {
      const s = b.querySelector('.rankStamp')!;
      s.querySelector('small')!.textContent = 'PROMOTED.';
      s.querySelector('em')!.textContent = 'Nobody else applied.';
    }
    document.body.append(b);
  },
};
