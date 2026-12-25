/**
 * The rubber head: the same squash, stretch, jaw swing and cheeks for everything on it (skin, hair,
 * beard, hat, glasses, the drawn face), worked out on the graphics card so a crowd costs nothing.
 */
import * as THREE from 'three';
import { noSelfShadow } from './bodyLight';

export const MOUTH_Y = 0.072;
export type Bend = {
  jaw: number;
  st: number;
  sq: number;
  brow: number;
  wob: number;
  t: number;
  puffL: number;
  puffR: number;
  pucker: number;
  lean: number;
  /** The top of the head left behind to one side (and, `lean`, front to back). */
  sway: number;
  /** Cheeks and jowls left behind, up or down. */
  flap: number;
};
const GLSL = /* glsl */ `
uniform vec4 uBendA, uBendB, uBendC; uniform mat4 uToHead, uFromHead;
float bG(vec2 p, vec2 c, float r){ vec2 d=p-c; return exp(-dot(d,d)/(r*r)); }
vec3 bendHead(vec3 p){
  float jaw=uBendA.x, st=uBendA.y, sq=uBendA.z, brow=uBendA.w, wob=uBendB.x, tm=uBendB.y, pucker=uBendC.x, lean=uBendC.y;
  float x=p.x, y=p.y, ax=abs(p.x), s=p.x<0.?-1.:1.;
  float front=smoothstep(-.05,.05,p.z);
  float wj=(1.-smoothstep(${(MOUTH_Y - 0.02).toFixed(4)},${(MOUTH_Y + 0.012).toFixed(4)},y))*front*smoothstep(-.075,-.015,y);
  p.y-=jaw*wj; p.z-=jaw*.28*wj; p.x*=1.-.8*jaw*wj;
  float c=bG(vec2(ax,y),vec2(.066,.115),.046)*front, puff=x<0.?uBendB.w:uBendB.z;
  p.y+=sq*.011*c; p.z+=(sq*.012+puff*.016)*c; p.x+=s*(sq*.007+puff*.024)*c; p.y+=uBendC.w*c; p.x+=uBendC.z*.6*c;
  p.z+=brow*.006*exp(-pow((y-.235)/.026,2.))*front*(1.-smoothstep(.03,.1,ax));
  p.z+=pucker*.014*bG(vec2(x,y),vec2(0.,${MOUTH_Y}),.035)*front;
  float up=smoothstep(-.05,.03,y), th=mix(1.,1./sqrt(st),up);
  p.y=mix(p.y,p.y*st,up); p.x*=th; p.z*=th;
  p.x+=wob*sin(y*42.-tm*70.)*up;
  p.z+=lean*max(0.,y)*max(0.,y)*4.; p.x+=uBendC.z*max(0.,y)*max(0.,y)*4.;
  return p;
}`;

/** The numbers one bent material reads, kept with it for as long as the game runs. */
type Bent = {
  mat: THREE.Material;
  from: THREE.Material;
  a: { value: THREE.Vector4 };
  b: { value: THREE.Vector4 };
  c: { value: THREE.Vector4 };
  to: { value: THREE.Matrix4 };
  back: { value: THREE.Matrix4 };
};
/**
 * Bent copies nobody is wearing just now, by the material they copy. They are handed on rather than
 * thrown away: a body that comes and goes builds nothing, and its shader is never built a second time.
 */
const spare = new WeakMap<THREE.Material, Bent[]>();
const straight = new WeakMap<THREE.Material, THREE.Material>();
/** The material a bent one was made from (any other: itself). Change that one, and the bend goes on top of it. */
export const unbent = <T extends THREE.Material>(m: T): T => (straight.get(m) as T | undefined) ?? m;
let built = 0;
/** For tests: how many bent materials have ever been made. */
export const bentMade = (): number => built;

function bent(src: THREE.Material): Bent {
  const free = spare.get(src)?.pop();
  if (free) return free;
  built++;
  const mat = src.clone();
  straight.set(mat, src);
  const k: Bent = {
    mat,
    from: src,
    a: { value: new THREE.Vector4(0, 1, 0, 0) },
    b: { value: new THREE.Vector4() },
    c: { value: new THREE.Vector4() },
    to: { value: new THREE.Matrix4() },
    back: { value: new THREE.Matrix4() },
  };
  const before = src.onBeforeCompile;
  const key = src.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    Object.assign(s.uniforms, { uBendA: k.a, uBendB: k.b, uBendC: k.c, uToHead: k.to, uFromHead: k.back });
    // Worked out at the very top: a plain (unlit) material skips the part about normals altogether.
    s.vertexShader =
      GLSL +
      '\n' +
      s.vertexShader
        .replace('void main() {', 'void main() {\nvec3 bP=(uToHead*vec4(position,1.)).xyz, bQ=bendHead(bP);')
        .replace(
          '#include <beginnormal_vertex>',
          `vec3 objectNormal=normal;
{ vec3 n=normalize(mat3(uToHead)*normal), a=normalize(abs(n.y)<.9?cross(n,vec3(0.,1.,0.)):cross(n,vec3(1.,0.,0.))), b=cross(n,a);
  vec3 u=bendHead(bP+a*.002)-bQ, v=bendHead(bP+b*.002)-bQ;
  objectNormal=normalize(transpose(mat3(uToHead))*cross(u,v)); }`,
        )
        .replace('#include <shadowmap_vertex>', noSelfShadow('#include <shadowmap_vertex>'))
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed+=(uFromHead*vec4(bQ,1.)).xyz-(uFromHead*vec4(bP,1.)).xyz;',
        );
  };
  mat.customProgramCacheKey = () => key + '/bend';
  return k;
}

const smooth = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** The same bend as the shader's, for the few places that need to know where a spot on the head has gone. */
export function bendPoint(b: Bend, p: THREE.Vector3): THREE.Vector3 {
  const x = p.x;
  const y = p.y;
  const ax = Math.abs(x);
  const s = x < 0 ? -1 : 1;
  const bump = (px: number, cy: number, cx: number, r: number) =>
    Math.exp(-((px - cx) ** 2 + (y - cy) ** 2) / (r * r));
  const front = smooth(-0.05, 0.05, p.z);
  const wj = (1 - smooth(MOUTH_Y - 0.02, MOUTH_Y + 0.012, y)) * front * smooth(-0.075, -0.015, y);
  p.y -= b.jaw * wj;
  p.z -= b.jaw * 0.28 * wj;
  p.x *= 1 - 0.8 * b.jaw * wj;
  const c = bump(ax, 0.115, 0.066, 0.046) * front;
  const puff = x < 0 ? b.puffR : b.puffL;
  p.y += b.sq * 0.011 * c;
  p.z += (b.sq * 0.012 + puff * 0.016) * c;
  p.x += (s * (b.sq * 0.007 + puff * 0.024) + b.sway * 0.6) * c;
  p.y += b.flap * c;
  p.z += b.brow * 0.006 * Math.exp(-(((y - 0.235) / 0.026) ** 2)) * front * (1 - smooth(0.03, 0.1, ax));
  p.z += b.pucker * 0.014 * bump(x, MOUTH_Y, 0, 0.035) * front;
  const up = smooth(-0.05, 0.03, y);
  const th = 1 + (1 / Math.sqrt(b.st) - 1) * up;
  p.y += p.y * (b.st - 1) * up;
  p.x = p.x * th + b.wob * Math.sin(y * 42 - (b.t % 100) * 70) * up;
  p.x += b.sway * Math.max(0, y) ** 2 * 4;
  p.z = p.z * th + b.lean * Math.max(0, y) ** 2 * 4;
  return p;
}

const _head = new THREE.Matrix4();
const isMesh = (o: THREE.Object3D): o is THREE.Mesh => (o as THREE.Mesh).isMesh;
export function createBend() {
  const worn = new Map<THREE.Mesh, Bent[]>();
  const put = (m: THREE.Mesh, list: Bent[]) => {
    const on = Array.isArray(m.material) ? m.material : [m.material];
    // Whoever changed the material since keeps their change.
    if (list.every((k, i) => on[i] === k.mat)) {
      m.material = Array.isArray(m.material) ? list.map((k) => k.from) : list[0]!.from;
    }
    for (const k of list) {
      const l = spare.get(k.from);
      if (l) l.push(k);
      else spare.set(k.from, [k]);
    }
    worn.delete(m);
  };
  const fit = (m: THREE.Mesh, list: Bent[], inv: THREE.Matrix4) => {
    m.updateWorldMatrix(true, false);
    for (const k of list) {
      k.to.value.copy(inv).multiply(m.matrixWorld);
      k.back.value.copy(k.to.value).invert();
    }
  };
  return {
    /**
     * Everything hanging off `neck` bends with the head from now on: skin, hair, beard, hat, glasses,
     * whatever a wound is made of. What has left it since (a hat shot off) goes back to its own stiff
     * self. Called every picture; costs nothing when nothing came or went.
     */
    dress(neck: THREE.Object3D, head: THREE.Object3D, refit = false) {
      let inv: THREE.Matrix4 | undefined;
      const frame = () => {
        if (!inv) {
          head.updateWorldMatrix(true, false);
          inv = _head.copy(head.matrixWorld).invert();
        }
        return inv;
      };
      for (const [m, list] of worn) {
        let o: THREE.Object3D | null = m;
        while (o && o !== neck) o = o.parent;
        if (!o) put(m, list);
        else if (refit) fit(m, list, frame());
      }
      neck.traverse((m) => {
        if (!isMesh(m) || m.userData.stiff) return;
        const list = worn.get(m);
        const on = Array.isArray(m.material) ? m.material : [m.material];
        if (list && list.length === on.length && list.every((k, i) => k.mat === on[i])) return;
        if (list) put(m, list);
        const now = (Array.isArray(m.material) ? m.material : [m.material]).map(bent);
        worn.set(m, now);
        m.material = Array.isArray(m.material) ? now.map((k) => k.mat) : now[0]!.mat;
        fit(m, now, frame());
      });
    },
    set(b: Bend) {
      for (const list of worn.values())
        for (const k of list) {
          k.a.value.set(b.jaw, b.st, b.sq, b.brow);
          k.b.value.set(b.wob, b.t % 100, b.puffL, b.puffR);
          k.c.value.set(b.pucker, b.lean, b.sway, b.flap);
        }
    },
    /** Hands every bent material back for the next body. */
    undress() {
      for (const [m, list] of worn) put(m, list);
    },
    worn: () => worn.size,
  };
}
