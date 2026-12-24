import { bodyLit } from '../bodyLight';
import * as THREE from 'three';
import { SOAK_SECONDS, type Soak } from './carve';
import { Slot } from './palette';
import { holeStyle, proTune } from '../goreStyle';

// Small fixed shader budget per affected segment. Extremely busy parts keep the
// vertex-colour implementation, including their entire stain history.
export const MAX_DETAIL = 8;
export function supportsDetail(count: number) {
  return count > 0 && count <= MAX_DETAIL && holeStyle() === 'pro' && !proTune().flat && !proTune().comic;
}
export function fabricMask(slots: Float32Array) {
  const fabric = new Set<number>([
    Slot.top,
    Slot.topDark,
    Slot.topRing,
    Slot.bottom,
    Slot.bottomHem,
    Slot.bottomSeam,
    Slot.vest,
    Slot.wear,
    Slot.wearDark,
    Slot.wearLight,
    Slot.wearAccent,
    Slot.rim,
    Slot.rimDark,
  ]);
  const mask = new Float32Array(slots.length / 3);
  for (let i = 0; i < mask.length; i++) {
    const a = fabric.has(slots[3 * i]!) ? 1 : 0,
      b = fabric.has(slots[3 * i + 1]!) ? 1 : 0;
    mask[i] = a + (b - a) * slots[3 * i + 2]!;
  }
  return mask;
}
export function createDetail(
  base: THREE.MeshToonMaterial,
  dress: (m: THREE.MeshToonMaterial) => void = () => {},
) {
  const material = base.clone();
  const centers = Array.from({ length: MAX_DETAIL }, () => new THREE.Vector4(0, 0, 0, -1));
  const sizes = new Float32Array(MAX_DETAIL).fill(1);
  const count = { value: 0 },
    gravity = new THREE.Vector3(0, -1, 0);
  material.customProgramCacheKey = () => 'pd-cloth-flow-3';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.pdCenters = { value: centers };
    shader.uniforms.pdSize = { value: sizes };
    shader.uniforms.pdCount = count;
    shader.uniforms.pdDown = { value: gravity };
    shader.uniforms.pdWidth = { value: proTune().stain };
    shader.vertexShader =
      'attribute float pdMask; varying vec3 pdHere; varying float pdCloth;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n pdHere=position; pdCloth=pdMask;',
      );
    shader.fragmentShader =
      header +
      shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + effect);
  };
  bodyLit(material);
  dress(material); // the cloth under the blood
  return {
    material,
    update(soaks: readonly Soak[], t: number, down: THREE.Vector3) {
      gravity.copy(down);
      count.value = Math.min(soaks.length, MAX_DETAIL);
      for (let i = 0; i < count.value; i++) {
        const s = soaks[i]!;
        sizes[i] = s.size ?? 1;
        centers[i]!.set(s.x, s.y, s.z, t < s.t0 ? -1 : Math.min(1, (t - s.t0) / SOAK_SECONDS));
      }
    },
  };
}
const header = `
varying vec3 pdHere;
varying float pdCloth;
uniform vec4 pdCenters[${MAX_DETAIL}];
uniform float pdSize[${MAX_DETAIL}];
uniform int pdCount;
uniform vec3 pdDown;
uniform float pdWidth;
float pdHash(vec2 p) {
 vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
 q+=dot(q,q.yzx+19.19);
 return fract((q.x+q.y)*q.z);
}
float pdNoise(vec2 p){
 vec2 cell=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(pdHash(cell),pdHash(cell+vec2(1,0)),u.x),
 mix(pdHash(cell+vec2(0,1)),pdHash(cell+vec2(1,1)),u.x),u.y);
}
`;
const effect = `
{
 vec2 uv=pdHere.xy+pdHere.z*vec2(.73,.47);
 float coarse=pdNoise(uv*63.)-.5;
 float grain=pdNoise(uv*267.)-.5;
 float core=0.,wick=0.,wet=0.,rim=0.,glint=0.;
 vec3 axis=abs(pdDown.x)<.8?vec3(1,0,0):vec3(0,1,0);
 vec3 across=normalize(axis-pdDown*dot(axis,pdDown));
 for(int j=0;j<${MAX_DETAIL};j++){
  if(j>=pdCount)break;
  vec4 mark=pdCenters[j]; if(mark.w<0.)continue;
  vec3 delta=(pdHere-mark.xyz)/pdSize[j];
  float along=dot(delta,pdDown);
  float x=dot(delta,across);
  float depth=abs(dot(delta,cross(pdDown,across)));
  if(depth>.16||along<-.16||along>.46||abs(x)>.21)continue;
  float age=sqrt(mark.w);
  float seed=pdHash(mark.xy*87.+mark.z*27.);
  float d=length(vec3(x,along*(along>0.?.86:1.25),depth));
  float ragged=coarse*.017+grain*.007+.008*sin(55.*x+21.*along+seed*10.);
  core=max(core,1.-smoothstep(.027,.055,d+ragged*.55));
  float radius=(.055+age*(.048+.021*seed))*pdWidth;
  float edge=d+ragged;
  wick=max(wick,1.-smoothstep(radius*.8,radius*1.22,edge));
  wet=max(wet,1.-smoothstep(radius*.61,radius*.99,edge));
  rim=max(rim,1.-smoothstep(.042,.065,edge));
  if(along<.012||depth>.105)continue;
  float zfade=1.-smoothstep(.055,.105,depth);
  float drift=.008*sin(23.*along+seed*25.)+.003*sin(61.*along+seed*11.);
  for(int k=0;k<3;k++){
   float lane=float(k)-1.;
   float phase=fract(seed+float(k)*.327);
   float span=(.03+age*(.264+.052*seed))*(1.-abs(lane)*(.22+.52*phase));
   if(along>span+.016)continue;
   float rel=clamp(along/span,0.,1.);
   float offset=lane*(.036+.023*phase)+drift*(1.-.35*lane)+.003*sin(along*41.+phase*14.);
   float lateral=x-offset;
   float width=(.009-.004*abs(lane))*(1.-.55*rel)*(1.+.22*sin(73.*along+phase*9.));
   float tip=length(vec2(lateral,(along-span)*.63))-.009*(1.-abs(lane)*.45);
   float flow=min(tip,max(abs(lateral)-width,along-span));
   float uneven=flow+.003*coarse+.0018*grain;
   wick=max(wick,(1.-smoothstep(.001,.014,uneven))*zfade);
   wet=max(wet,(1.-smoothstep(-.002,.003,uneven))*zfade);
   glint=max(glint,(1.-smoothstep(0.,.0016,abs(lateral+.52*width)))*smoothstep(.25,.8,rel)*zfade*(1.-smoothstep(span-.004,span,along)));
  }
 }
 float mask=smoothstep(.03,.73,pdCloth);
 vec3 base=diffuseColor.rgb;
 vec3 dye=mix(base,base*vec3(.26,.06,.08)+vec3(.042,.001,.004),wick*mask);
 vec3 wine=mix(vec3(.145,.004,.009),vec3(.034,.001,.003),rim);
 wine*=1.+.22*coarse+.18*grain;
 diffuseColor.rgb=mix(dye,wine,wet*mask*.98)+vec3(.18,.026,.017)*glint*wet*mask;
 float absorb=core*(.85-.12*grain);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.009,.0004,.001),absorb);
}
`;
