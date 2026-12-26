import * as THREE from 'three';
import type { SmokeLook } from './smokeEye';
import { renderTime } from './timeOfDay';
import { OUTLINE_HEX } from './style';
import type { LensMuck } from '@ci/sim';
import { LENS_DROPS, LENS_GLSL } from './lensDrops';
import { MAX_CUTS } from './waterCuts';

/** The colour of what is on the glass. */
const MUCK_COL: Record<LensMuck['what'], [number, number, number]> = {
  dye: [0.87, 0.07, 0.47],
  sugar: [0.96, 0.95, 0.92],
};

/** How strongly the chest camera's lens bends the picture (the video overlay bends its marks the same). */
export const LENS_K = 0.34;

const QUAD_VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

/** Chest-camera look: fisheye, chromatic edges, bloom, laggy exposure, compression smear, grain, vignette. */
const POST_FS = /* glsl */ `
uniform sampler2D tScene,tDepth;uniform vec2 uRes,uTexel;uniform float uNear,uFar,uOutline;uniform vec3 uOutlineCol;uniform float uTime,uExposure,uDistort,uBlock,uRoll,uDamage,uGrain,uFlash,uRecon,uFade,uBloom,uBloomCut,uMip,uSat,uTrip,uWet,uSmoke;uniform vec3 uSmokeCol;uniform vec2 uSmokeLens;uniform mat4 uSmokeEye;uniform vec4 uSmokeBanks[4];uniform vec4 uCutFrom[${MAX_CUTS}];uniform vec4 uCutTo[${MAX_CUTS}];
varying vec2 vUv;
${LENS_GLSL}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 barrel(vec2 uv,float k){vec2 p=uv-.5;float a=uRes.x/uRes.y;p.x*=a;float r2=dot(p,p);p*=(1.+k*r2)/(1.+k*.5);p.x/=a;return p+.5;}
float lz(vec2 uv){float zn=texture2D(tDepth,uv).x*2.-1.;return 2.*uNear*uFar/(uFar+uNear-zn*(uFar-uNear));}
/* Thin depth-edge outline: the far side of a depth jump, found with a second difference of linear depth
   (flat ground at a grazing angle has none), relative to the nearer surface so distance does not matter. */
/* Something all over the glass (sim muck.ts): blobs, drops and runs, with gaps to peep through. */
uniform vec4 uMuck;
uniform float uDust;
float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
/* How thick it lies: big blobs thrown at the lens, small drops between, and runs coming down off them. */
float muckAt(vec2 p){
  float h=0.;
  for(int o=0;o<3;o++){
    float g=o==0?1.6:o==1?3.7:8.5;
    vec2 q=p*g+float(o)*17.3+vec2(soft(p*g*2.1),soft(p*g*2.1+31.))*.45;
    vec2 c=floor(q);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 k=c+vec2(float(x),float(y));
      float r=hash(k+3.1);
      if(r<(o==0?.12:.45))continue;
      vec2 d=q-k-vec2(hash(k),hash(k+9.7))*.7-.15;
      float size=(o==0?.62:.36)*(.55+.6*r);
      h=max(h,1.-length(d)/size);
      // It runs down the glass.
      if(o<2)h=max(h,(1.-abs(d.x+.03*sin(q.y*9.))/(size*.16))*step(d.y,0.)*smoothstep(-1.25*r,-.9*r,d.y)*.7);
    }
  }
  return h;
}
/* x: how much of the picture is lost, y: its light. It clears from the thin places first. */
vec2 muck(vec2 uv){
  vec2 p=vec2(uv.x*uRes.x/uRes.y,uv.y);
  float gone=1.-uMuck.w,h=muckAt(p);
  float a=smoothstep(gone*.9,gone*.9+.12,h);
  float lit=(muckAt(p+vec2(-.006,.008))-h)*-6.;
  return vec2(a,clamp(.62+.3*h+lit,.3,1.25));
}
/* The same for powder: soft drifts with a grain in them, loose specks round the edges, and no shine. */
vec2 powder(vec2 uv){
  vec2 p=vec2(uv.x*uRes.x/uRes.y,uv.y);
  float gone=1.-uMuck.w;
  float drift=soft(p*2.6+4.)*.5+soft(p*6.3+11.)*.3+soft(p*17.)*.2;
  float grain=soft(p*150.),fine=soft(p*320.+7.);
  float thick=drift+.12*(1.-uv.y)-.36-gone*.7;
  float a=smoothstep(-.06,.2,thick+(grain-.5)*.22);
  float speck=step(.83+gone*.17,soft(p*70.+40.))*step(.25,drift);
  return vec2(max(a,speck*.9),.8+.12*grain+.1*fine+.1*drift);
}
float outline(vec2 uv){
  vec2 t=uTexel;
  float c=lz(uv),l=lz(uv-vec2(t.x,0.)),r=lz(uv+vec2(t.x,0.)),u=lz(uv+vec2(0.,t.y)),d=lz(uv-vec2(0.,t.y));
  float zn=min(min(min(c,l),min(r,u)),d);
  float e=max(-(l+r-2.*c),-(u+d-2.*c))/zn;
  return smoothstep(.07,.14,e)*(1.-smoothstep(45.,110.,zn));
}
/* Smoke lying over the ground (smokeEye.ts): a low dome round each fire, thickest in the middle. What is
   seen through it is lost by how much of it the eye looks through, from inside or from down the road, and
   the ink lines go with it. In soft steps, like the solid puffs that roll about in it. */
float smoke(vec2 uv){
  vec3 v=vec3((uv.x*2.-1.)*uSmokeLens.x,(uv.y*2.-1.)*uSmokeLens.y,-1.);
  vec3 dir=mat3(uSmokeEye)*v;vec3 eye=uSmokeEye[3].xyz;
  float far=min(lz(uv),90.),sum=0.;
  for(int i=0;i<4;i++){
    vec4 b=uSmokeBanks[i];
    if(b.z<=0.)continue;
    vec3 size=vec3(b.z,min(5.5,b.z*.7),b.z);
    vec3 o=(eye-vec3(b.x,0.,b.y))/size,d=dir/size;
    float dd=dot(d,d),od=dot(o,d),oo=dot(o,o),q=od*od-dd*(oo-1.);
    if(q<=0.)continue;
    q=sqrt(q);
    float t0=max(0.,(-od-q)/dd),t1=min(far,(-od+q)/dd);
    if(t1<=t0)continue;
    sum+=((1.-oo)*(t1-t0)-od*(t1*t1-t0*t0)-dd*(t1*t1*t1-t0*t0*t0)/3.)*length(dir)*b.w;
  }
  vec2 s=uv*vec2(uRes.x/uRes.y,1.)*3.;
  float roll=sin(s.x*1.3+uTime*.35+sin(s.y*1.7-uTime*.22)*1.4)*.5+sin(s.y*2.3-uTime*.3+sin(s.x*2.1+uTime*.17))*.5;
  float k=1.-exp(-sum*(.36+.08*roll));
  k=min(.93,mix(k,floor(k*7.+.5)/7.,.5));
  /* A hose slits it open: how near this line of sight passes each length of water. */
  vec3 rd=normalize(dir);float seen=far*length(dir)+1.5,open=0.;
  for(int i=0;i<${MAX_CUTS};i++){
    vec4 a=uCutFrom[i];
    if(a.w<=0.)continue;
    vec3 ba=uCutTo[i].xyz-a.xyz,oa=eye-a.xyz;
    float bb=dot(ba,ba),bd=dot(ba,rd),bo=dot(ba,oa),od=dot(oa,rd),w=bb-bd*bd;
    float s1=clamp(w>1e-4?(bo-bd*od)/w:0.,0.,1.);
    float t1=max(0.,s1*bd-od);
    if(t1>seen)continue;
    s1=clamp((bo+t1*bd)/max(bb,1e-4),0.,1.);
    float m=length(oa+rd*t1-ba*s1)/a.w;
    open=max(open,1.-smoothstep(.35,1.25,m+.16*roll));
  }
  return k*(1.-.88*open);
}
/* The powder (sim/src/trip.ts): the picture breathes and swims, and every colour slides round the wheel,
   in slow bands that follow light and dark. Slow on purpose: nothing here flickers. */
vec2 swim(vec2 uv){
  vec2 p=uv-.5;
  float r=length(p);
  p*=1.-.05*uTrip*(1.+sin(uTime*1.1-r*7.))*smoothstep(0.,.35,r+.1);
  float a=.05*uTrip*sin(uTime*.7+r*5.);
  p=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
  p+=uTrip*vec2(sin(uv.y*8.+uTime*1.5)+.5*sin(uv.y*19.-uTime*2.1),cos(uv.x*7.+uTime*1.2)+.5*cos(uv.x*17.+uTime*1.9))*.0075;
  return p+.5;
}
vec3 hue(vec3 c,float a){vec3 k=vec3(.57735);return c*cos(a)+cross(k,c)*sin(a)+k*dot(k,c)*(1.-cos(a));}
vec3 S(vec2 uv){return texture2D(tScene,uv).rgb;}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 uv=vUv;
  if(uTrip>0.)uv=swim(uv);
  uv.x+=uRoll*(uv.y-.5);
  float beads=0.;
  if(uWet>0.){
    /* Hosed: water sheeting down the glass, then beads that bend what is behind them, then gone. */
    float run=sin(vUv.x*34.+sin(vUv.y*9.+uTime*5.)*1.6)*sin(vUv.x*13.-uTime*1.3);
    uv.x+=run*.02*uWet*uWet;
    uv.y+=(.5+.5*run)*.035*uWet*uWet;
    vec2 cell=vec2(uRes.x/uRes.y,1.)*vec2(9.);
    vec2 id=floor(vUv*cell);vec2 q0=fract(vUv*cell)-.5;
    float h1=hash(id+3.),h2=hash(id+17.);
    q0-=vec2(h1-.5,h2-.5)*.5;
    float rad=.34*smoothstep(1.-uWet*1.1,1.6-uWet*1.1,hash(id+41.)+.25);
    float in0=1.-smoothstep(rad*.75,rad+.001,length(q0));
    if(rad>.02){uv-=q0*in0*.16;beads=in0*smoothstep(.0,.34,-(q0.x*.5-q0.y*.8)/max(rad,.05)*.34);}
  }
  vec2 blk=floor(uv*uRes/8.);
  float bh=hash(blk+floor(uTime*24.));
  float bAmt=uBlock*step(.62,bh);
  uv=mix(uv,(blk+.5)*8./uRes,bAmt*.7);
  float k=uDistort;
  vec2 uG=barrel(uv,k);
  float split=.035+.09*uTrip;
  vec3 c=vec3(S(barrel(uv,k*(1.+split))).r,S(uG).g,S(barrel(uv,k*(1.-split))).b);
  if(uTrip>0.){
    /* Two ghosts of the scene drifting round it. */
    vec2 g=vec2(cos(uTime*.9),sin(uTime*1.1))*.014*uTrip;
    c=mix(c,(S(uG+g)+S(uG-g))*.5,min(.45,.4*uTrip));
  }
  /* Glow around bright things: two blurred copies of the scene (uMip keeps their size the same at any scene resolution). */
  vec3 b1=texture2D(tScene,uG,3.2+uMip).rgb;vec3 b2=texture2D(tScene,uG,4.8+uMip).rgb;float l1=dot(b1,vec3(.299,.587,.114)),l2=dot(b2,vec3(.299,.587,.114));vec3 bl=b1*(max(l1-.5-uBloomCut,0.)/max(l1,1e-3))*.3+b2*(max(l2-.4-uBloomCut,0.)/max(l2,1e-3))*.32;
  c+=bl*uBloom;
  c*=uExposure*(1.+uFlash*2.5);
  c=aces(c);
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,mix(uSat,.3,uRecon));
  c*=mix(vec3(.97,1.02,.99),vec3(.78,.9,1.12),uRecon);
  c=pow(c,vec3(1./2.2));
  c=(c-.5)*1.08+.5;
  if(uTrip>0.){
    vec2 w=vUv-.5;
    float turn=uTime*.7+l*3.+length(w)*7.+1.1*sin(w.x*8.+uTime*.6)+1.1*cos(w.y*9.-uTime*.5);
    float grey=dot(c,vec3(.299,.587,.114));
    vec3 v=mix(vec3(grey),c,1.6);
    /* A little more contrast, so faces stay readable under the colour. */
    v=(v-.42)*1.12+.42;
    /* Greys have no hue to turn, so they take a tint of their own. */
    vec3 tint=.5+.5*cos(turn+vec3(0.,2.1,4.2));
    v=mix(v,grey*(.45+1.05*tint),.4);
    c=mix(c,clamp(hue(v,1.15*sin(turn*.8)),0.,1.),min(.85,uTrip));
  }
  c=mix(c,uOutlineCol,outline(uG)*uOutline);
  if(uSmoke>0.){
    float k=smoke(uG);
    // Flames show through it: they are the one thing in there that gives off light.
    k*=1.-.7*smoothstep(.5,.85,c.r-c.b)*smoothstep(.8,1.,c.r);
    c=mix(c,uSmokeCol,k);
  }
  float g=hash(gl_FragCoord.xy+fract(uTime*7.)*91.)-.5;
  c+=g*uGrain*(1.15-l);
  c=floor(c*60.)/60.;
  vec2 q=vUv-.5;
  float vig=smoothstep(.95,.28,length(q*vec2(1.1,1.)));
  c*=mix(1.,vig,mix(.85,.25,uRecon));
  if(uG.x<0.||uG.x>1.||uG.y<0.||uG.y>1.)c=vec3(0.);
  float e=smoothstep(.2,.75,length(q));
  c=mix(c,vec3(.32,0.,0.),clamp(uDamage,0.,1.)*e*.85);
  c+=beads*.22*min(1.,uWet*2.);
  c=mix(c,vec3(.36,.015,.02)*(.45+.8*l),lensBlood(vUv)*.88*(1.-uRecon));
  if(uMuck.w>0.){vec2 m=uDust>.5?powder(vUv):muck(vUv);c=mix(c,uMuck.rgb*m.y,m.x*.97*(1.-uRecon));}
  c*=1.-uFade;
  gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`;

const LUM_FS = /* glsl */ `
uniform sampler2D tScene;varying vec2 vUv;void main(){vec3 c=vec3(0.);
for(int i=0;i<4;i++)for(int j=0;j<4;j++){vec2 o=(vec2(float(i),float(j))-1.5)/vec2(64.,36.);c+=texture2D(tScene,vUv+o).rgb;}
c/=16.;float l=dot(c,vec3(.2126,.7152,.0722));gl_FragColor=vec4(vec3(clamp(sqrt(l/8.),0.,1.)),1.);}`;

export type PostParams = {
  damage: number;
  angVel: number;
  rollShutter: number;
  /** 0-1: comfort setting scaling the lens warp (1 when left out). */
  fx?: number;
  flash: number;
  recon: boolean;
  fade: number;
  /** How hard the powder is working: 0 not at all, about 0.7 through the call, over 1 as it lands. */
  trip?: number;
  /** 0-1: how wet the lens is, hosed by the fire department. */
  wet?: number;
  /** Something all over the glass (sim muck.ts); none when left out. */
  muck?: LensMuck | null;
  /** The smoke lying about, and the camera looking into it (smokeEye.ts); none when left out. */
  smoke?: SmokeLook | null;
  /** Blood on the lens (lensDrops data); none when left out. */
  drops?: Float32Array;
};

export type BodycamPass = {
  material: THREE.ShaderMaterial;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  setUniforms(p: PostParams, exposure: number, bloom: boolean): void;
  /** Depth-edge outline inputs: the camera's clip planes and the scene target's size. */
  setDepth(near: number, far: number, width: number, height: number): void;
  /** Drops any in-flight or stored measurement (new scene). */
  resetExposure(): void;
  /**
   * Samples scene brightness and moves exposure the way a cheap sensor does: fast down, slow up.
   * The read-back is asynchronous where WebGL2 allows, so the CPU never waits on the GPU for it.
   */
  measureExposure(renderer: THREE.WebGLRenderer, exposure: number, dt: number): number;
};

export function createBodycamPass(
  sceneTexture: THREE.Texture,
  depthTexture: THREE.Texture,
  w: number,
  h: number,
): BodycamPass {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: sceneTexture },
      tDepth: { value: depthTexture },
      uTexel: { value: new THREE.Vector2(1 / w, 1 / h) },
      uNear: { value: 0.03 },
      uFar: { value: 400 },
      uOutline: { value: 1 },
      uOutlineCol: { value: new THREE.Color(OUTLINE_HEX).convertLinearToSRGB() },
      uRes: { value: new THREE.Vector2(w, h) },
      uTime: { value: 0 },
      uExposure: { value: 1.6 },
      uDistort: { value: LENS_K },
      uBlock: { value: 0 },
      uRoll: { value: 0 },
      uDamage: { value: 0 },
      uGrain: { value: 0.09 },
      uFlash: { value: 0 },
      uRecon: { value: 0 },
      uFade: { value: 0 },
      uBloom: { value: 1 },
      uBloomCut: { value: 0 },
      uMip: { value: 0 },
      uSat: { value: 0.86 },
      uTrip: { value: 0 },
      uWet: { value: 0 },
      uSmoke: { value: 0 },
      uSmokeCol: { value: new THREE.Color() },
      uMuck: { value: new THREE.Vector4() },
      uDust: { value: 0 },
      uSmokeLens: { value: new THREE.Vector2() },
      uSmokeEye: { value: new THREE.Matrix4() },
      uCutFrom: { value: Array.from({ length: MAX_CUTS }, () => new THREE.Vector4()) },
      uCutTo: { value: Array.from({ length: MAX_CUTS }, () => new THREE.Vector4()) },
      uSmokeBanks: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
      uDrops: { value: Array.from({ length: LENS_DROPS }, () => new THREE.Vector4(0, 0, 0, -1)) },
    },
    vertexShader: QUAD_VS,
    fragmentShader: POST_FS,
    depthTest: false,
    depthWrite: false,
  });
  const lumMat = new THREE.ShaderMaterial({
    uniforms: { tScene: { value: sceneTexture } },
    vertexShader: QUAD_VS,
    fragmentShader: LUM_FS,
    depthTest: false,
    depthWrite: false,
  });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  const lumScene = new THREE.Scene();
  lumScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lumMat));
  const lumRT = new THREE.WebGLRenderTarget(16, 9, { type: THREE.UnsignedByteType });
  const lumBuf = new Uint8Array(16 * 9 * 4);
  let frame = 0;
  let pending = false;
  let generation = 0;
  let latestTarget: number | null = null;
  const targetFromPixels = (buf: Uint8Array): number => {
    let sum = 0;
    let wsum = 0;
    for (let y = 0; y < 9; y++)
      for (let x = 0; x < 16; x++) {
        const v = buf[(y * 16 + x) * 4]! / 255;
        const l = v * v * 8;
        const wt = 1.6 - Math.hypot((x - 7.5) / 8, (y - 4) / 4.5);
        sum += Math.log(l + 0.002) * wt;
        wsum += wt;
      }
    return Math.min(4, Math.max(0.35, 0.11 / Math.exp(sum / wsum)));
  };

  return {
    material,
    scene,
    camera,
    setUniforms(p, exposure, bloom) {
      const u = material.uniforms;
      u.uTime!.value = performance.now() / 1000;
      u.uExposure!.value = exposure;
      u.uDamage!.value = p.damage;
      u.uBlock!.value = p.recon ? 0 : Math.min(0.55, Math.max(0, p.angVel * 0.05 - 0.18));
      u.uRoll!.value = p.recon ? 0 : p.rollShutter;
      u.uFlash!.value = p.flash;
      u.uRecon!.value = p.recon ? 1 : 0;
      u.uDistort!.value = p.recon ? 0 : LENS_K * (p.fx ?? 1);
      // The grade is tuned for night; by day the sensor is less noisy and only real highlights bloom.
      const time = renderTime();
      const pale = time === 'day' ? 1 : time === 'dusk' ? 0.72 : 0.44;
      (u.uSmokeCol!.value as THREE.Color).setRGB(0.71 * pale, 0.72 * pale, 0.73 * pale);
      u.uGrain!.value = p.recon ? 0.03 : time === 'day' ? 0.03 : time === 'dusk' ? 0.045 : 0.055;
      u.uBloomCut!.value = time === 'day' ? 0.45 : time === 'dusk' ? 0.15 : 0;
      // Colour: a cheap sensor washes out in the dark and holds its colour in sunlight.
      u.uSat!.value = time === 'day' ? 0.97 : time === 'dusk' ? 0.92 : 0.86;
      u.uFade!.value = p.fade;
      // The comfort setting calms the swimming, but the colours never go quite back.
      u.uTrip!.value = p.recon ? 0 : (p.trip ?? 0) * (0.35 + 0.65 * (p.fx ?? 1));
      u.uWet!.value = p.recon ? 0 : (p.wet ?? 0);
      const muck = p.recon ? null : p.muck;
      if (muck) (u.uMuck!.value as THREE.Vector4).set(...MUCK_COL[muck.what], muck.k);
      else (u.uMuck!.value as THREE.Vector4).w = 0;
      u.uDust!.value = muck?.what === 'sugar' ? 1 : 0;
      u.uSmoke!.value = p.smoke ? 1 : 0;
      if (p.smoke) {
        u.uSmokeLens!.value = p.smoke.lens;
        u.uSmokeEye!.value = p.smoke.eye;
        u.uSmokeBanks!.value = p.smoke.banks;
        u.uCutFrom!.value = p.smoke.from;
        u.uCutTo!.value = p.smoke.to;
      }
      u.uBloom!.value = bloom ? 1 : 0;
      (u.uDrops!.value as THREE.Vector4[]).forEach((v, i) =>
        p.drops ? v.fromArray(p.drops, i * 4) : v.set(0, 0, 0, -1),
      );
    },
    setDepth(near, far, width, height) {
      const u = material.uniforms;
      u.uNear!.value = near;
      u.uFar!.value = far;
      (u.uTexel!.value as THREE.Vector2).set(1 / width, 1 / height);
      u.uMip!.value = Math.log2(height / h);
    },
    resetExposure() {
      generation++;
      latestTarget = null;
    },
    measureExposure(renderer, exposure, dt) {
      const step = frame++ % 4 === 0;
      const asyncRead =
        renderer.capabilities.isWebGL2 &&
        typeof (renderer as { readRenderTargetPixelsAsync?: unknown }).readRenderTargetPixelsAsync ===
          'function';
      // Without async readback the stall is unavoidable, so sample far less often.
      const sample = asyncRead ? step : frame % 16 === 1;
      if (sample && !pending) {
        renderer.setRenderTarget(lumRT);
        renderer.render(lumScene, camera);
        if (asyncRead) {
          pending = true;
          const gen = generation;
          renderer
            .readRenderTargetPixelsAsync(lumRT, 0, 0, 16, 9, lumBuf)
            .then(() => {
              if (gen === generation) latestTarget = targetFromPixels(lumBuf);
            })
            .catch(() => {})
            .finally(() => {
              pending = false;
            });
        } else {
          renderer.readRenderTargetPixels(lumRT, 0, 0, 16, 9, lumBuf);
          latestTarget = targetFromPixels(lumBuf);
        }
      }
      if (!step || latestTarget === null) return exposure;
      const rate = latestTarget < exposure ? 2.8 : 0.75;
      return exposure + (latestTarget - exposure) * (1 - Math.exp(-rate * dt * 4));
    },
  };
}
