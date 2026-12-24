/**
 * What plays behind the menu: other officers' cameras, cut together with a burst of static. The scenes
 * are staged for the menu and filmed ahead of time (`preview/menuFilm.ts`, `tools/film-menu.mjs`), so
 * the title screen loads no extra levels and tells nobody how the calls themselves go. Anywhere a film
 * won't play, or motion is switched off, the 3D scene behind it shows as it always has.
 */
export type Film = { file: string; unit: string; place: string };
export const FILMS: readonly Film[] = [
  { file: 'raccoons', unit: 'Unit 9', place: 'Hatchery Lane · Church service' },
  { file: 'funeral', unit: 'Unit 7', place: 'Sunset Trailer Court · Loss of steak' },
  { file: 'dance', unit: 'Unit 3', place: 'The Anchor · Bar fight, ongoing' },
  { file: 'chase', unit: 'Unit 12', place: 'Church Road · High-speed pursuit' },
];

/** The raccoons open the night; after that, everything once in a random order, never one twice running. */
export function createOrder<T>(all: readonly T[], random: () => number = Math.random): () => T {
  let left: T[] = [];
  let last: T | undefined;
  return () => {
    if (last === undefined) {
      left = all.slice(1);
      return (last = all[0]!);
    }
    if (!left.length) left = [...all];
    const may = left.length > 1 || left[0] !== last ? left.filter((x) => x !== last) : left;
    const next = may[Math.floor(random() * may.length)]!;
    left.splice(left.indexOf(next), 1);
    return (last = next);
  };
}

const STATIC_MS = 320;

export type Backdrop = {
  /** Plays while the menu is up, stops when it is not. */
  show(on: boolean): void;
  /** A film is covering the 3D scene, so that need not be drawn. */
  readonly covering: boolean;
};

export function bindBackdrop(enabled: boolean): Backdrop {
  const root = document.getElementById('backdrop')!;
  const tag = document.getElementById('liveTag')!;
  const videos = [...root.querySelectorAll('video')];
  const snow = root.querySelector('canvas')!;
  const ink = snow.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const pick = createOrder(FILMS);
  const queued = new Map<HTMLVideoElement, Film>();
  let on = false;
  let front = 0;
  let covering = false;
  let failed = 0;
  let snowing = 0;

  const load = (v: HTMLVideoElement) => {
    const film = pick();
    queued.set(v, film);
    v.preload = 'auto';
    v.src = `./menu/${film.file}.webm`;
  };
  const uncover = () => {
    covering = false;
    root.hidden = tag.hidden = true;
    for (const v of videos) v.pause();
  };
  function burst(): void {
    clearInterval(snowing);
    if (!ink) return;
    const from = performance.now();
    snow.classList.add('on');
    const draw = () => {
      if (performance.now() - from > STATIC_MS) {
        clearInterval(snowing);
        snow.classList.remove('on');
        return;
      }
      const img = ink.createImageData(snow.width, snow.height);
      const band = Math.random() * snow.height;
      for (let i = 0; i < img.data.length; i += 4) {
        const row = Math.floor(i / 4 / snow.width);
        const c = Math.random() * (Math.abs(row - band) < 7 ? 255 : 150);
        img.data[i] = img.data[i + 1] = img.data[i + 2] = c;
        img.data[i + 3] = 255;
      }
      ink.putImageData(img, 0, 0);
    };
    draw();
    snowing = window.setInterval(draw, 40);
  }
  /** Cuts to the film waiting in `videos[i]`, and gets the one after it ready. */
  function cutTo(i: number): void {
    const v = videos[i]!;
    v.play().then(
      () => {
        if (!on) return v.pause();
        front = i;
        failed = 0;
        const film = queued.get(v)!;
        root.hidden = tag.hidden = false;
        root.dataset.film = film.file;
        videos.forEach((o, k) => o.classList.toggle('on', k === i));
        document.getElementById('liveUnit')!.textContent = film.unit;
        document.getElementById('livePlace')!.textContent = film.place;
        if (covering) burst();
        covering = true;
        const other = videos[1 - i]!;
        other.pause();
        load(other);
      },
      // Refused or interrupted (a hidden tab, a browser that can't): the 3D scene takes over.
      () => {
        if (on) uncover();
      },
    );
  }
  videos.forEach((v, i) => {
    v.muted = true;
    v.addEventListener('ended', () => {
      if (on && i === front) cutTo(1 - i);
    });
    v.addEventListener('error', () => {
      if (!v.getAttribute('src')) return;
      // One bad file is skipped; if none of them load, stop asking.
      if (++failed < FILMS.length) {
        load(v);
        if (on && i === front) cutTo(i);
      } else {
        uncover();
      }
    });
  });

  return {
    show(next) {
      if (next === on) return;
      on = next;
      if (!on || !enabled || still.matches || failed >= FILMS.length) return uncover();
      const v = videos[front]!;
      if (!queued.has(v)) load(v);
      cutTo(front);
    },
    get covering() {
      return covering;
    },
  };
}
