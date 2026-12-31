/**
 * Water lying on the ground that really flows: a square of cells, each with a depth, joined to its
 * four neighbours by pipes (the "virtual pipes" way of doing shallow water). Pour some in and it
 * spreads, runs downhill, piles up against walls, sloshes back and settles into puddles.
 *
 * It knows nothing about fire, hoses or three.js, so anything wet can use it: give it a floor (a creek
 * bed is a floor with a groove in it), walls, and somewhere for water to come in (`add`). Drawing it is
 * `waterSurface.ts`. Only looks depend on it: nothing in the rules reads it, so co-op can't be put out
 * of step by it, and it costs nothing at all while the ground is dry.
 */
export type WaterOpts = {
  /** Cells along each side. */
  n?: number;
  /** Size of a cell, metres. */
  cell?: number;
  /** Metres of depth lost each second (soaking in, drains, drying). 0 keeps it for ever. */
  drain?: number;
  /** Water this thin clings to the ground instead of flowing, which is what gives a puddle an edge. */
  film?: number;
};

/** The Unity version works out how it runs and its whole surface in C# (WaterHost.cs), from the same list of depths. Never in a browser. */
type Host = {
  Make(n: number, cell: number, drain: number, film: number, depth: Float32Array): number;
  Place(pool: number, x: number, z: number, floor: Float32Array, wall: Uint8Array): void;
  Push(pool: number, poured: boolean, x: number, z: number, speed: number): void;
  /** 1: something moved, 2: there is still water, or both added up. */
  Step(pool: number, poured: boolean, dt: number): number;
  Surface(pool: number, lift: number, r: number, g: number, b: number): void;
  Draw(pool: number): void;
  Seen(pool: number, matrix: Float64Array): void;
};
export const waterHost = (globalThis as unknown as { hosts?: { water?: Host } }).hosts?.water;

const G = 9.81;
/** How much of its speed the water keeps from one step to the next. */
const KEEP = 0.965;
export const STEP = 1 / 30;

export class WaterGrid {
  readonly n: number;
  readonly cell: number;
  readonly depth: Float32Array;
  readonly floor: Float32Array;
  readonly wall: Uint8Array;
  /** How fast each cell is moving, metres a second or so (for foam). */
  readonly rush: Float32Array;
  /** The corner (lowest x and z) of the square, in the world. */
  x0 = 0;
  z0 = 0;
  private readonly fx: Float32Array;
  private readonly fz: Float32Array;
  private readonly share: Float32Array;
  private readonly drain: number;
  private readonly film: number;
  private left = 0;
  private wet = false;
  /** Its number in C#, and whether some was poured in that C# does not know of yet. */
  readonly pool: number;
  private poured = false;

  constructor(o: WaterOpts = {}) {
    this.n = o.n ?? 64;
    this.cell = o.cell ?? 0.3;
    this.drain = o.drain ?? 0.00012;
    this.film = o.film ?? 0.005;
    const c = this.n * this.n;
    this.depth = new Float32Array(c);
    this.floor = new Float32Array(c);
    this.rush = new Float32Array(c);
    this.wall = new Uint8Array(c);
    this.fx = new Float32Array(c);
    this.fz = new Float32Array(c);
    this.share = new Float32Array(c);
    this.pool = waterHost?.Make(this.n, this.cell, this.drain, this.film, this.depth) ?? -1;
  }

  /** Dry, and laid out again round (x, z). `floor` is the height of the ground, `wall` where water can't go. */
  place(
    x: number,
    z: number,
    floor: (x: number, z: number) => number = () => 0,
    wall: (x: number, z: number) => boolean = () => false,
  ): void {
    const { n, cell } = this;
    this.x0 = x - (n * cell) / 2;
    this.z0 = z - (n * cell) / 2;
    for (const a of [this.depth, this.rush, this.fx, this.fz]) a.fill(0);
    this.wet = false;
    this.left = 0;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const [px, pz] = [this.x0 + (i + 0.5) * cell, this.z0 + (j + 0.5) * cell];
        this.floor[j * n + i] = floor(px, pz);
        this.wall[j * n + i] = wall(px, pz) ? 1 : 0;
      }
    this.poured = false;
    waterHost?.Place(this.pool, x, z, this.floor, this.wall);
  }

  private at(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / this.cell);
    const j = Math.floor((z - this.z0) / this.cell);
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i;
  }

  /** Pours in `litres` at (x, z), spread over a patch about `r` metres across. Water aimed at a wall or off the edge is lost. */
  add(x: number, z: number, litres: number, r = 0): void {
    const m3 = litres / 1000 / (this.cell * this.cell);
    const spots =
      r > 0
        ? [
            [0, 0],
            [r, 0],
            [-r, 0],
            [0, r],
            [0, -r],
          ]
        : [[0, 0]];
    for (const [dx, dz] of spots) {
      const c = this.at(x + dx!, z + dz!);
      if (c < 0 || this.wall[c]) continue;
      this.depth[c]! += m3 / spots.length;
      this.wet = this.poured = true;
    }
  }

  /** Something lands in it or treads in it: shoves water outwards. */
  push(x: number, z: number, speed: number): void {
    const c = this.at(x, z);
    const { n } = this;
    if (c < 0 || this.depth[c]! < this.film) return;
    const [i, j] = [c % n, Math.floor(c / n)];
    if (i < 1 || j < 1 || i > n - 2 || j > n - 2) return;
    if (waterHost) {
      waterHost.Push(this.pool, this.poured, x, z, speed);
      this.poured = false;
      return;
    }
    const f = speed * this.depth[c]! * this.cell;
    this.fx[c]! += f;
    this.fx[c - 1]! -= f;
    this.fz[c]! += f;
    this.fz[c - n]! -= f;
  }

  depthAt(x: number, z: number): number {
    const c = this.at(x, z);
    return c < 0 ? 0 : this.depth[c]!;
  }

  /** Everything in it, litres. */
  volume(): number {
    let s = 0;
    for (const d of this.depth) s += d;
    return s * this.cell * this.cell * 1000;
  }

  get dry(): boolean {
    return !this.wet;
  }

  /** Moves on by `dt` seconds, in even steps. True when anything changed. */
  update(dt: number): boolean {
    if (!this.wet) return false;
    if (waterHost) {
      const said = waterHost.Step(this.pool, this.poured, dt);
      this.poured = false;
      this.wet = said > 1;
      return said % 2 === 1;
    }
    this.left = Math.min(this.left + dt, STEP * 4);
    let moved = false;
    while (this.left >= STEP) {
      this.left -= STEP;
      this.step();
      moved = true;
    }
    return moved;
  }

  private step(): void {
    const { n, cell, depth, floor, wall, fx, fz, share, film, rush } = this;
    const area = cell * cell;
    const pull = STEP * G * cell;
    // 1. The pipes: water is pushed towards the lower surface. Nothing crosses a wall or the edge.
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const c = j * n + i;
        const h = floor[c]! + depth[c]!;
        for (let k = 0; k < 2; k++) {
          const flow = k ? fz : fx;
          const d = k ? c + n : c + 1;
          if ((k ? j : i) === n - 1 || wall[c] || wall[d]) {
            flow[c] = 0;
            continue;
          }
          const f = flow[c]! * KEEP + pull * (h - floor[d]! - depth[d]!) * Math.min(cell, 0.25);
          // It only comes out of a cell that has more than a film in it.
          flow[c] = depth[f > 0 ? c : d]! > film ? f : 0;
        }
      }
    // 2. No cell gives away more than it has.
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const c = j * n + i;
        const out =
          Math.max(0, fx[c]!) +
          Math.max(0, fz[c]!) +
          (i ? Math.max(0, -fx[c - 1]!) : 0) +
          (j ? Math.max(0, -fz[c - n]!) : 0);
        const has = Math.max(0, depth[c]! - film) * area;
        share[c] = out * STEP > has ? has / (out * STEP) : 1;
      }
    for (let c = 0; c < n * n; c++) {
      if (fx[c]) fx[c]! *= share[fx[c]! > 0 ? c : c + 1]!;
      if (fz[c]) fz[c]! *= share[fz[c]! > 0 ? c : c + n]!;
    }
    // 3. Move it.
    let any = false;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const c = j * n + i;
        const w = i ? fx[c - 1]! : 0;
        const u = j ? fz[c - n]! : 0;
        const d = Math.max(0, depth[c]! + ((w + u - fx[c]! - fz[c]!) * STEP) / area - this.drain * STEP);
        depth[c] = d;
        const v = d > film ? Math.hypot(w + fx[c]!, u + fz[c]!) / 2 / (cell * d) : 0;
        rush[c]! += (Math.min(3, v) - rush[c]!) * 0.2;
        if (d > 0) any = true;
      }
    if (!any) {
      this.wet = false;
      for (const a of [rush, fx, fz]) a.fill(0);
    }
  }
}
