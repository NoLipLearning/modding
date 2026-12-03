import * as THREE from 'three';

/**
 * Small repeating textures for the world (siding, shingles, paving slabs, painted lines, chain link),
 * each built once and shared. Texture coordinates are in metres and each texture's `repeat` turns a
 * tile into its real size, so the geometry stays plain.
 */
let aniso = 4;
/** Sets the anisotropy new textures get (the renderer's maximum, passed in by the level builder). */
export function setWorldAniso(a: number): void {
  aniso = a;
}

const cache = new Map<string, THREE.Texture>();
function once(key: string, make: () => THREE.Texture): THREE.Texture {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
}

function canvasTex(w: number, h: number, tile: number, paint: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.repeat.set(1 / tile, 1 / tile);
  return t;
}

/** Lap siding: boards 0.2 m tall, lit on top, shadowed under the lip. Tile is 0.8 m. */
export function sidingTex(): THREE.Texture {
  return once('siding', () =>
    canvasTex(128, 128, 0.8, (x) => {
      for (let i = 0; i < 4; i++) {
        const y = i * 32;
        const g = x.createLinearGradient(0, y, 0, y + 32);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.7, '#e2e2e2');
        g.addColorStop(0.88, '#b4b4b4');
        g.addColorStop(1, '#7c7c7c');
        x.fillStyle = g;
        x.fillRect(0, y, 128, 32);
        x.fillStyle = 'rgba(40,40,40,.5)';
        x.fillRect(0, y + 29, 128, 3);
        x.fillStyle = 'rgba(60,60,60,.3)';
        x.fillRect(((i * 53) % 100) + 14, y, 2, 29);
      }
    }),
  );
}

/** Roof shingles: four courses of staggered tabs. Tile is 0.8 m. */
export function shingleTex(): THREE.Texture {
  return once('shingle', () =>
    canvasTex(128, 128, 0.8, (x) => {
      x.fillStyle = '#d4d4d4';
      x.fillRect(0, 0, 128, 128);
      for (let row = 0; row < 4; row++) {
        const y = row * 32;
        const off = row % 2 ? 32 : 0;
        for (let k = -1; k < 3; k++) {
          const tone = 205 + ((row * 7 + k * 13 + 40) % 5) * 11;
          x.fillStyle = `rgb(${tone},${tone},${tone})`;
          x.fillRect(off + k * 64 + 1, y, 62, 29);
          x.fillStyle = 'rgba(30,30,30,.55)';
          x.fillRect(off + k * 64, y, 2, 30);
        }
        x.fillStyle = 'rgba(20,20,20,.6)';
        x.fillRect(0, y + 29, 128, 3);
      }
    }),
  );
}

/** Concrete paving slabs with joints on two edges. Tile is 1.5 m. */
export function slabTex(): THREE.Texture {
  return once('slab', () =>
    canvasTex(128, 128, 1.5, (x) => {
      x.fillStyle = '#e4e2dc';
      x.fillRect(0, 0, 128, 128);
      const r = (n: number) => (((Math.sin(n * 91.7) * 43758.5) % 1) + 1) % 1;
      for (let i = 0; i < 90; i++) {
        x.fillStyle = `rgba(90,86,80,${0.05 + r(i) * 0.07})`;
        x.fillRect(r(i + 3) * 128, r(i + 7) * 128, 2 + r(i + 9) * 4, 2);
      }
      x.fillStyle = '#8d8a84';
      x.fillRect(0, 0, 128, 4);
      x.fillRect(0, 0, 4, 128);
      x.fillStyle = 'rgba(255,255,255,.35)';
      x.fillRect(4, 4, 124, 2);
    }),
  );
}

/** Chain-link diamonds on transparent. Tile is 0.16 m. */
export function chainTex(): THREE.Texture {
  return once('chain', () =>
    canvasTex(32, 32, 0.16, (x) => {
      x.clearRect(0, 0, 32, 32);
      x.strokeStyle = '#d6dadf';
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(32, 32);
      x.moveTo(32, 0);
      x.lineTo(0, 32);
      x.stroke();
    }),
  );
}

/**
 * A painted line across a 0.5 m strip, white with alpha so mip-mapping fades it out with distance
 * (a hairline plane aliases into bright dashes otherwise). `dash` paints half of each 6 m.
 */
export function lineTex(dash: boolean): THREE.Texture {
  return once(dash ? 'dash' : 'line', () => {
    const w = 16;
    const h = 64;
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const on = !dash || y < h / 2;
        const a = on ? (x >= 6 && x < 10 ? 255 : x === 5 || x === 10 ? 110 : 0) : 0;
        data.set([255, 255, 255, a], (y * w + x) * 4);
      }
    const t = new THREE.DataTexture(data, w, h);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = aniso;
    t.needsUpdate = true;
    return t;
  });
}

/** A line texture clone repeating every 6 m over `len` metres of strip. */
export function lineRun(dash: boolean, len: number): THREE.Texture {
  const t = lineTex(dash).clone();
  t.repeat.set(1, len / 6);
  t.needsUpdate = true;
  return t;
}
