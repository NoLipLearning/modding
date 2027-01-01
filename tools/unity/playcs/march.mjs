// Draws what MarchShots.cs wrote: node march.mjs <folder> [width] -> one picture for each, without Unity.
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const [folder, wide = '640'] = process.argv.slice(2);
const three = new URL('../../../node_modules/three/build/', import.meta.url);
const page = `<body style="margin:0"><canvas></canvas><script type="module">
import * as T from '/three.module.js';
const W=${+wide},H=Math.round(W*9/16);
const r=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,preserveDrawingBuffer:true});r.setSize(W,H,false);
const s=new T.Scene();s.background=new T.Color(0xa9c4dc);s.add(new T.HemisphereLight(0xffffff,0x777777,2.4));
const d=new T.DirectionalLight(0xffffff,1.6);d.position.set(-3,8,5);s.add(d);
const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
window.draw=async n=>{const f=new Float32Array(await(await fetch('/'+n)).arrayBuffer());
const c=new T.PerspectiveCamera(f[16],W/H,.05,200);c.matrixAutoUpdate=false;c.matrix.fromArray(f.subarray(0,16));c.matrixWorldNeedsUpdate=true;
const g=new T.BufferGeometry(),b=new T.InterleavedBuffer(f.slice(17),6);
g.setAttribute('position',new T.InterleavedBufferAttribute(b,3,0));g.setAttribute('color',new T.InterleavedBufferAttribute(b,3,3));
const q=g.clone();const p=g.attributes.position;const nn=new Float32Array(p.count*3);const A=new T.Vector3,B=new T.Vector3,C=new T.Vector3;
for(let i=0;i<p.count;i+=3){A.fromBufferAttribute(p,i);B.fromBufferAttribute(p,i+1).sub(A);C.fromBufferAttribute(p,i+2).sub(A);B.cross(C).normalize();for(let k=0;k<3;k++)nn.set([B.x,B.y,B.z],(i+k)*3)}
g.setAttribute('normal',new T.BufferAttribute(nn,3));const m=new T.Mesh(g,mat);m.frustumCulled=false;s.add(m);r.render(s,c);s.remove(m);g.dispose();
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
