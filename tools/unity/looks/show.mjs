// Draws what Program.cs wrote down, in a browser without a window: node tools/unity/looks/show.mjs <folder>
// Same lights and toon steps as the game by day; not its outlines, fog or shadows on people. For looking at shapes, not for judging the light.
import { readFileSync, readdirSync } from 'node:fs';
import { URL } from 'node:url';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [dir, ...only] = process.argv.slice(2);
const three = new URL('../../../node_modules/three/build/', import.meta.url);
const page = `<!doctype html><style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
const un=(s,T)=>{const b=Uint8Array.from(atob(s),c=>c.charCodeAt(0));return new T(b.buffer)};
window.draw=async(name)=>{
 const s=await (await fetch('/'+name+'.json')).json();
 const r=window.r??=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 r.setSize(s.w,s.h);r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;document.body.replaceChildren(r.domElement);
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x9fb8cc);
 const cam=new THREE.PerspectiveCamera(s.fov,s.w/s.h,.05,300);cam.position.set(...s.eye);cam.lookAt(...s.to);
 scene.add(new THREE.HemisphereLight(0xcfe0ff,0x6a6257,1.9));
 const sun=new THREE.DirectionalLight(0xfff0d8,2.6);sun.position.set(s.eye[0]+4,9,s.eye[2]+1);sun.target.position.set(...s.to);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
 Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9});sun.shadow.normalBias=.04;scene.add(sun,sun.target);
 const gr=new THREE.DataTexture(new Uint8Array([22,22,22,255,140,140,140,255,210,210,210,255]),3,1);gr.minFilter=gr.magFilter=THREE.NearestFilter;gr.needsUpdate=true;
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshToonMaterial({color:0x6b6d70,gradientMap:gr}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;if(!s.meshes.some(m=>m.ground))scene.add(ground);
 const tex={};
 const colour=new Set(['fillStyle','strokeStyle','shadowColor']),word=new Set(['lineCap','lineJoin','globalCompositeOperation','font','textAlign','textBaseline','filter']);
 for(const [id,p] of Object.entries(s.pages)){
  const c=document.createElement('canvas');c.width=p.w;c.height=p.h;const x=c.getContext('2d');const o=p.orders;
  for(let i=0;i<o.length;){const k=s.names[o[i]],n=o[i+1],a=o.slice(i+2,i+2+n);i+=2+n;
   if(k==='size')continue;
   if(colour.has(k)){if(n===1)x[k]=s.words[a[0]];else{const l=-a[0],q=a.slice(1,1+l);const g=l===4?x.createLinearGradient(...q):x.createRadialGradient(...q);for(let j=1+l;j<n;j+=2)g.addColorStop(a[j],s.words[a[j+1]]);x[k]=g}}
   else if(word.has(k))x[k]=s.words[a[0]];
   else if(k==='fillText'||k==='strokeText')x[k](s.words[a[0]],a[1],a[2],a[3]||p.w*.9);
   else if(k==='fill'||k==='clip')x[k](a[0]?'evenodd':'nonzero');
   else if(typeof x[k]==='function'){if(k==='putImageData'||k==='drawImage')continue;x[k](...a)}
   else x[k]=a[0];}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.wrapS=t.wrapT=THREE.RepeatWrapping;tex[id]=t}
 for(const m of s.meshes){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(un(m.p,Float32Array),3));
  if(m.n)g.setAttribute('normal',new THREE.BufferAttribute(un(m.n,Float32Array),3));
  if(m.c)g.setAttribute('color',new THREE.BufferAttribute(un(m.c,Float32Array),m.cs));
  if(m.uv)g.setAttribute('uv',new THREE.BufferAttribute(un(m.uv,Float32Array),2));
  g.setIndex(new THREE.BufferAttribute(un(m.i,Uint32Array),1));if(!m.n)g.computeVertexNormals();
  const o={vertexColors:!!m.c,transparent:m.clear,opacity:m.op,side:m.side,depthWrite:!m.clear,map:tex[m.page]??null};
  const mat=m.basic?new THREE.MeshBasicMaterial(o):new THREE.MeshToonMaterial({...o,gradientMap:gr});
  if(!m.basic)mat.flatShading=m.flat;
  if(mat.map&&(m.rep[0]!==1||m.rep[1]!==1)){mat.map=mat.map.clone();mat.map.repeat.set(...m.rep)}
  if(m.color)mat.color.setRGB(...m.color);if(m.glow&&mat.emissive){mat.emissive.setRGB(...m.glow);mat.emissiveIntensity=m.lit}
  // Glow tinted by the painted corners (self in Paints.cs), without it a dark glove comes out white.
  if(m.c&&m.self?.[0]&&mat.emissive)mat.onBeforeCompile=(h)=>{h.fragmentShader=h.fragmentShader.replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=vColor.rgb;')};
  const q=new THREE.Mesh(g,mat);q.castShadow=m.shadow;q.receiveShadow=!m.clear;q.renderOrder=m.order;q.frustumCulled=false;scene.add(q)}
 r.render(scene,cam);return true};
window.ready=true</script>`;
const server = createServer((q, a) => {
  const u = q.url.slice(1);
  if (!u) return a.setHeader('content-type', 'text/html'), a.end(page);
  a.setHeader('content-type', u.endsWith('.js') ? 'text/javascript' : 'application/json');
  try { a.end(readFileSync(u.endsWith('.js') ? new URL(u, three) : join(dir, u))); } catch { a.statusCode = 404; a.end(); } // prettier-ignore
}).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1100 } });
p.on('pageerror', (e) => console.error(e.message));
p.on('console', (m) => m.type() === 'error' && console.error(m.text()));
await p.goto(`http://localhost:${server.address().port}/`);
await p.waitForFunction('window.ready');
for (const f of readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))) {
  if (only.length && !only.includes(f)) continue;
  await p.evaluate((n) => globalThis.draw(n), f);
  await p.locator('canvas').screenshot({ path: join(dir, f + '.png') });
  console.log(join(dir, f + '.png'));
}
await b.close();
server.close();
