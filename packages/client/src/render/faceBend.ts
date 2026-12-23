/**
 * The rubber head: the same squash, stretch, jaw swing and cheeks for everything on it (skin, hair,
 * beard, hat, glasses, the drawn face), worked out on the graphics card so a crowd costs nothing.
 */
import * as THREE from 'three';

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
  p.y+=sq*.011*c; p.z+=(sq*.012+puff*.016)*c; p.x+=s*(sq*.007+puff*.024)*c;
  p.z+=brow*.008*exp(-pow((y-.235)/.02,2.))*front*(1.-smoothstep(.08,.115,ax));
  p.z+=pucker*.014*bG(vec2(x,y),vec2(0.,${MOUTH_Y}),.035)*front;
  float up=smoothstep(-.05,.03,y), th=mix(1.,1./sqrt(st),up);
  p.y=mix(p.y,p.y*st,up); p.x*=th; p.z*=th;
  p.x+=wob*sin(y*42.-tm*70.)*up;
  p.z+=lean*max(0.,y)*max(0.,y)*4.;
  return p;
}`;
export function createBend() {
  const A = { value: new THREE.Vector4(0, 1, 0, 0) },
    B = { value: new THREE.Vector4() },
    C = { value: new THREE.Vector4() };
  return {
    /** Everything under the head joint bends with it. `head` is the space the numbers above are in. */
    wear(meshes: THREE.Mesh[], head: THREE.Mesh) {
      head.updateWorldMatrix(true, false);
      const inv = head.matrixWorld.clone().invert();
      for (const m of meshes) {
        m.updateWorldMatrix(true, false);
        const to = { value: inv.clone().multiply(m.matrixWorld) };
        const from = { value: to.value.clone().invert() };
        const dress = (src: THREE.Material) => {
          const mat = src.clone();
          const before = src.onBeforeCompile,
            key = src.customProgramCacheKey();
          mat.onBeforeCompile = (s, r) => {
            before.call(mat, s, r);
            Object.assign(s.uniforms, { uBendA: A, uBendB: B, uBendC: C, uToHead: to, uFromHead: from });
            s.vertexShader =
              GLSL +
              '\n' +
              s.vertexShader
                .replace(
                  '#include <beginnormal_vertex>',
                  `vec3 bP=(uToHead*vec4(position,1.)).xyz, bQ=bendHead(bP);
vec3 objectNormal=normal;
{ vec3 n=normalize(mat3(uToHead)*normal), a=normalize(abs(n.y)<.9?cross(n,vec3(0.,1.,0.)):cross(n,vec3(1.,0.,0.))), b=cross(n,a);
  vec3 u=bendHead(bP+a*.002)-bQ, v=bendHead(bP+b*.002)-bQ;
  objectNormal=normalize(transpose(mat3(uToHead))*cross(u,v)); }`,
                )
                .replace(
                  '#include <begin_vertex>',
                  '#include <begin_vertex>\ntransformed+=(uFromHead*vec4(bQ,1.)).xyz-(uFromHead*vec4(bP,1.)).xyz;',
                );
            if (!s.vertexShader.includes('vec3 objectNormal=normal'))
              s.vertexShader = s.vertexShader.replace(
                'transformed+=',
                'vec3 bP=(uToHead*vec4(position,1.)).xyz, bQ=bendHead(bP);\ntransformed+=',
              );
          };
          mat.customProgramCacheKey = () => key + '/bend';
          return mat;
        };
        m.material = Array.isArray(m.material) ? m.material.map(dress) : dress(m.material);
        m.frustumCulled = false;
      }
    },
    set(b: Bend) {
      A.value.set(b.jaw, b.st, b.sq, b.brow);
      B.value.set(b.wob, b.t % 100, b.puffL, b.puffR);
      C.value.set(b.pucker, b.lean, 0, 0);
    },
  };
}
