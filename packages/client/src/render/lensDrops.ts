import { hitPass } from './hitPass';

/**
 * Blood on the bodycam lens. A round that hits flesh within arm's reach of the camera throws a few
 * drops onto the glass; each one runs down, leaves a thin streak and fades. They are drawn by the
 * bodycam pass, so they show in play and in the incident video alike. Nothing here touches the sim.
 */
export const LENS_DROPS = 6;
/** How close (metres, camera to wound) a hit has to be to reach the lens. */
export const LENS_RANGE = 1.5;
/** Seconds a drop stays on the glass. The last few are the fade. */
export const LENS_LIFE = 9;

export type LensDrops = {
  /** Four numbers per drop for the shader: x, y (0-1, y up), radius, age in seconds (-1 = none). */
  readonly data: Float32Array;
  /** A flesh hit `dist` metres from the camera. `seed` picks where the drops land. */
  hit(dist: number, seed: number): number;
  update(dt: number): void;
  reset(): void;
  count(): number;
};

const rnd = (seed: number, i: number): number => {
  let h = (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** `amount`: the gore setting, 0 (off) to 1 and above. */
export function createLensDrops(amount: () => number): LensDrops {
  const data = new Float32Array(LENS_DROPS * 4);
  const reset = () => {
    for (let i = 0; i < LENS_DROPS; i++) data[i * 4 + 3] = -1;
  };
  if (hitPass) return inUnity(hitPass, amount, data);
  reset();
  return {
    data,
    hit(dist, seed) {
      if (amount() <= 0 || dist > LENS_RANGE) return 0;
      // Closer is messier: two drops at arm's length, up to four point blank.
      const n = Math.max(1, Math.round((2 + 2 * (1 - dist / LENS_RANGE)) * Math.min(1, amount())));
      for (let k = 0; k < n; k++) {
        // Reuse the oldest slot (an empty one counts as oldest).
        let slot = 0;
        let oldest = -Infinity;
        for (let i = 0; i < LENS_DROPS; i++) {
          const age = data[i * 4 + 3]!;
          const rank = age < 0 ? Infinity : age;
          if (rank > oldest) {
            oldest = rank;
            slot = i;
          }
        }
        data[slot * 4] = 0.12 + rnd(seed, k * 3) * 0.76;
        data[slot * 4 + 1] = 0.3 + rnd(seed, k * 3 + 1) * 0.6;
        data[slot * 4 + 2] = 0.012 + rnd(seed, k * 3 + 2) * 0.016;
        data[slot * 4 + 3] = 0;
      }
      return n;
    },
    update(dt) {
      for (let i = 0; i < LENS_DROPS; i++) {
        const a = data[i * 4 + 3]!;
        if (a < 0) continue;
        data[i * 4 + 3] = a + dt >= LENS_LIFE ? -1 : a + dt;
      }
    },
    reset,
    count: () => shownIn(data),
  };
}

function shownIn(data: Float32Array): number {
  let n = 0;
  for (let i = 0; i < LENS_DROPS; i++) if (data[i * 4 + 3]! >= 0) n++;
  return n;
}
/** The Unity version keeps them in C# (LensDrops.cs); the numbers for the lens come back into the same list. */
function inUnity(pass: NonNullable<typeof hitPass>, amount: () => number, data: Float32Array): LensDrops {
  const a = pass.data;
  const mine = pass.run(0, 0, 1)[0]!;
  const ask = (op: number, given: number): number => {
    a[0] = mine;
    pass.run(op, given, 25);
    for (let i = 0; i < data.length; i++) data[i] = a[i + 1]!;
    return a[0]!;
  };
  ask(3, 1);
  return {
    data,
    hit(dist, seed) {
      if (amount() <= 0 || dist > LENS_RANGE) return 0;
      [a[1], a[2], a[3]] = [dist, seed, amount()];
      return ask(1, 4);
    },
    update(dt) {
      if (!shownIn(data)) return;
      a[1] = dt;
      ask(2, 2);
    },
    reset: () => void ask(3, 1),
    count: () => shownIn(data),
  };
}

/** The shader half: `lensBlood(uv)` gives 0-1 cover at a screen point. Needs uRes. */
export const LENS_GLSL = /* glsl */ `
uniform vec4 uDrops[${LENS_DROPS}];
float lensBlood(vec2 uv){
  float m=0.,a=uRes.x/uRes.y;
  for(int i=0;i<${LENS_DROPS};i++){
    vec4 d=uDrops[i];
    if(d.w<0.)continue;
    float run=d.z*9.*(1.-exp(-d.w*.3));
    float hy=d.y-run;
    vec2 p=vec2((uv.x-d.x)*a,uv.y-hy);
    float blob=smoothstep(d.z,d.z*.45,length(p*vec2(1.,.8)));
    float ty=clamp((uv.y-hy)/max(run,1e-4),0.,1.);
    float trail=step(hy,uv.y)*step(uv.y,d.y+d.z*.5)*smoothstep(d.z*.5*(1.-ty*.65),0.,abs(p.x));
    float fade=1.-smoothstep(${(LENS_LIFE - 3).toFixed(1)},${LENS_LIFE.toFixed(1)},d.w);
    m=max(m,max(blob,trail*.5)*fade);
  }
  return m;
}`;
