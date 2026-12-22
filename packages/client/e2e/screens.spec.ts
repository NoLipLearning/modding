import type { Page } from '@playwright/test';
import { expect, menuTo, openGame, test } from './fixtures';
import { armedRun } from './helpers';

/**
 * One look for every screen (plan W14): each screen at 1280x720 and 1920x1080 has no text that
 * overlaps other text or is cut off, and every screen answers Escape.
 */
async function textProblems(page: Page, root: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const out: string[] = [];
    // Entrance animations (a stamp slamming down) end first: the check is about where things settle.
    for (const a of document.getAnimations())
      if (Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity)) a.finish();
    const box = document.querySelector(sel);
    if (!box) return [`${sel} missing`];
    const leaves: { el: Element; r: DOMRect; text: string }[] = [];
    const tilted = (el: Element): Element | null => {
      for (let e: Element | null = el; e && e !== box; e = e.parentElement)
        if (getComputedStyle(e).transform !== 'none') return e;
      return null;
    };
    const pinned = (el: Element): Element | null => {
      for (let e: Element | null = el; e && e !== box; e = e.parentElement) {
        const p = getComputedStyle(e).position;
        if (p === 'sticky' || p === 'fixed') return e;
      }
      return null;
    };
    for (const el of box.querySelectorAll('*')) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!own) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if ((el as HTMLElement).closest('[hidden]')) continue;
      // Inside a closed fold-out (the summary line itself still counts).
      const fold = el.closest('details:not([open])');
      if (fold && !el.closest('summary')) continue;
      const text = el.textContent!.trim().slice(0, 30);
      // Cut off: wider than its box where the box hides the rest.
      const he = el as HTMLElement;
      if (
        he.scrollWidth > he.clientWidth + 2 &&
        (cs.overflowX === 'hidden' || cs.overflowX === 'clip') &&
        cs.textOverflow !== 'ellipsis'
      )
        out.push(`cut off: "${text}" (${he.scrollWidth} > ${he.clientWidth})`);
      if (r.right > innerWidth + 1 || r.left < -1) out.push(`off screen: "${text}"`);
      leaves.push({ el, r, text });
    }
    for (let i = 0; i < leaves.length; i++)
      for (let j = i + 1; j < leaves.length; j++) {
        const a = leaves[i]!;
        const b = leaves[j]!;
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        // A bar pinned over scrolling content (the review's buttons) covers it; it doesn't mix with it.
        if (pinned(a.el) !== pinned(b.el)) continue;
        // Lines inside one tilted box (a rubber stamp): their square outlines overlap, the text doesn't.
        const ta = tilted(a.el);
        if (ta && ta === tilted(b.el)) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w <= 2 || h <= 2) continue;
        const small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
        if (w * h > Math.max(40, small * 0.2)) out.push(`overlap: "${a.text}" and "${b.text}"`);
      }
    return out;
  }, root);
}

const SCREENS = ['calls', 'real', 'cases', 'coop', 'settings', 'controls', 'personnel', 'locker'] as const;

for (const size of [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
]) {
  test(`every screen at ${size.width}x${size.height}: no overlapping or cut-off text, Escape goes back`, async ({
    page,
    errors,
  }) => {
    test.slow();
    await page.setViewportSize(size);
    await openGame(page);
    const found: string[] = [];
    const check = async (name: string, root: string) => {
      await page.screenshot({ path: `test-results/screen-${size.width}-${name.replace(/\W+/g, '-')}.png` });
      for (const p of await textProblems(page, root)) found.push(`${name}: ${p}`);
    };
    await check('home', '#menu section[data-screen=home]');
    for (const s of SCREENS) {
      await menuTo(page, s);
      await check(s, `#menu section[data-screen=${s}]`);
      if (s === 'settings') {
        await page.locator('#setTabQuick').click();
        await check('settings (quick)', '#menu section[data-screen=settings]');
      }
      for (let k = 0; k < 2; k++) {
        if (await page.locator('#menu section[data-screen=home]').isVisible()) break;
        await page.keyboard.press('Escape');
      }
      await expect(page.locator('#menu section[data-screen=home]')).toBeVisible();
    }
    // The review after a call.
    await armedRun(page);
    await expect(page.locator('#review')).toBeVisible();
    await check('review', '#review');
    expect(found).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('Settings opens on Quick with the six that matter; All settings shows the rest', async ({ page }) => {
  await openGame(page);
  await page.locator('#menu .home [data-go=settings]').click();
  for (const id of ['textScaleSel', 'volumeRange', 'sensRange', 'qualitySel', 'goreFull', 'blurOn'])
    await expect(
      page.locator(`#${id}`).locator('xpath=ancestor::div[contains(@class,"field")]'),
    ).toBeVisible();
  await expect(page.locator('#voiceRange')).toBeHidden();
  await page.locator('#setTabQuick').press('ArrowRight');
  await expect(page.locator('#setTabAll')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#voiceRange')).toBeVisible();
  await page.screenshot({ path: 'test-results/settings-all.png' });
});
