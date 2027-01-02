// Draws what MarchShots.cs wrote: node march.mjs <folder> [width] -> one picture for each, without Unity.
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const [folder, wide = '640'] = process.argv.slice(2);
const three = new URL('../../../node_modules/three/build/', import.meta.url);
// What is wet is painted with the lines of the game's own shader (LIQUID in Cloud.shader), put into the browser's words.
const cloud = readFileSync(new URL('../../../packages/unity/Assets/Shaders/Resources/Cloud.shader', import.meta.url), 'utf8');
const words = (s) =>
  s
    .replace(/\bfloat([234])\b/g, 'vec$1')
    .replace(/\blerp\b/g, 'mix')
    .replace(/\bfrac\b/g, 'fract')
    .replace(/\bsaturate\(/g, 'sat(')
    .replace(/(?<![\w.])(\d+)(?![\w.])/g, '$1.0');
const between = (a, b) => cloud.slice(cloud.indexOf(a), cloud.indexOf(b));
const liquid = words(between('float Dice(', '// LIQUID') + between('float4 Liquid(', '// END LIQUID').replace(/smoothstep\(/g, 'step_('));
const paint = `precision highp float;varying vec3 ws;varying vec4 q;varying vec4 c;
float sat(float x){return clamp(x,0.,1.);}
float step_(float a,float b,float x){float t=sat((x-a)/(b-a));return t*t*(3.-2.*t);}
${liquid}
void main(){vec2 bend;float shine;vec4 w=Liquid(q.w,q.xy,q.z,c,bend,shine);if(w.a<.004)discard;
vec3 e=normalize(cameraPosition-ws),px=dFdx(ws),py=dFdy(ws),n;float back=0.;vec3 sun=normalize(vec3(-3.,8.,5.));
if(q.w<-3.5){vec3 f=normalize(cross(px,py));if(dot(f,e)<0.)f=-f;n=normalize(f+vec3(bend.x,0.,bend.y));back=pow(1.-sat(dot(n,e)),4.)*.5;shine+=step_(.93,.97,dot(reflect(-e,n),sun))*.9;}
else{vec3 o=normalize(px*dFdx(q.y)+py*dFdy(q.y)+vec3(0.,1e-4,0.));n=normalize(e*.7+o*bend.x+cross(o,e)*bend.y);}
// (About as bright as Unity shows it: measured on a film from the Mac.)
float l=.7*(mix(.55,.95,n.y*.5+.5)+.5*sat(dot(n,sun)*.5+.5));
vec3 k=w.rgb*l+shine*vec3(1.,.93,.82)*l+back*vec3(.6,.75,.95);
gl_FragColor=vec4(pow(k,vec3(.4545))*w.a,w.a);}`;
const page = `<body style="margin:0"><canvas></canvas><script type="module">
import * as T from '/three.module.js';
const W=${+wide},H=Math.round(W*9/16);
const r=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,preserveDrawingBuffer:true});r.setSize(W,H,false);
const s=new T.Scene();s.background=new T.Color(0xa9c4dc);s.add(new T.HemisphereLight(0xffffff,0x777777,2.4));
const d=new T.DirectionalLight(0xffffff,1.6);d.position.set(-3,8,5);s.add(d);
const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
const wetMat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
vertexShader:'attribute vec4 quad;attribute vec4 ink;varying vec3 ws;varying vec4 q;varying vec4 c;void main(){ws=position;q=quad;c=ink;vec3 p=position;if(quad.w<-3.5)p+=normalize(cameraPosition-p)*.14;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',fragmentShader:${JSON.stringify(paint)}});
function wet(f){const n=f.length/12,g=new T.BufferGeometry(),b=new T.InterleavedBuffer(f,12);for(let i=0;i<n;i++)f[i*12]*=-1;
g.setAttribute('position',new T.InterleavedBufferAttribute(b,3,0));g.setAttribute('ink',new T.InterleavedBufferAttribute(b,4,3));g.setAttribute('quad',new T.InterleavedBufferAttribute(b,4,7));
const x=[];for(let i=0;i<n;i+=4)x.push(i,i+1,i+2,i,i+2,i+3);g.setIndex(x);const m=new T.Mesh(g,wetMat);m.frustumCulled=false;return m}
window.draw=async n=>{const f=new Float32Array(await(await fetch('/'+n)).arrayBuffer());
const c=new T.PerspectiveCamera(f[16],W/H,.05,200);c.matrixAutoUpdate=false;c.matrix.fromArray(f.subarray(0,16));c.matrixWorldNeedsUpdate=true;
const g=new T.BufferGeometry(),b=new T.InterleavedBuffer(f.slice(17),6);
g.setAttribute('position',new T.InterleavedBufferAttribute(b,3,0));g.setAttribute('color',new T.InterleavedBufferAttribute(b,3,3));
const q=g.clone();const p=g.attributes.position;const nn=new Float32Array(p.count*3);const A=new T.Vector3,B=new T.Vector3,C=new T.Vector3;
for(let i=0;i<p.count;i+=3){A.fromBufferAttribute(p,i);B.fromBufferAttribute(p,i+1).sub(A);C.fromBufferAttribute(p,i+2).sub(A);B.cross(C).normalize();for(let k=0;k<3;k++)nn.set([B.x,B.y,B.z],(i+k)*3)}
g.setAttribute('normal',new T.BufferAttribute(nn,3));const m=new T.Mesh(g,mat);m.frustumCulled=false;s.add(m);const w=wet(new Float32Array(await(await fetch('/'+n+'w')).arrayBuffer()));s.add(w);r.render(s,c);s.remove(m);s.remove(w);g.dispose();
return r.domElement.toDataURL('image/jpeg',.9)};window.ready=1</script>`;
const server = createServer((q, a) => {
  if (q.url === '/') return a.writeHead(200, { 'content-type': 'text/html' }).end(page);
  const js = q.url.startsWith('/three');
  a.writeHead(200, { 'content-type': js ? 'text/javascript' : 'application/octet-stream' });
  a.end(readFileSync(js ? new URL('.' + q.url, three) : `${folder}/${q.url.slice(1)}`));
}).listen(0);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const tab = await browser.newPage();
tab.on('console', (m) => m.type() === 'error' && console.log(m.text()));
await tab.goto(`http://localhost:${server.address().port}/`);
await tab.waitForFunction('window.ready');
for (const n of readdirSync(folder)
  .filter((n) => n.endsWith('.tri'))
  .sort())
  writeFileSync(
    `${folder}/${n.replace('.tri', '.jpg')}`,
    Buffer.from((await tab.evaluate((n) => globalThis.draw(n), n)).split(',')[1], 'base64'),
  );
await browser.close();
server.close();
