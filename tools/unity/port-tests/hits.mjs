import { performance } from 'node:perf_hooks';
import { pinned, stats } from './frozen.mjs';
import * as T from 'three';
pinned({
  "packages/client/src/render/pellets.ts": "6d20fa8092a839875000be14f179cd9c8206ea56e8acd9edf8f742b5415cd62e",
  "packages/client/src/render/pelletStreaks.ts": "62a975b6868fee29e7d6c6d9a1bbe12016773a479fffa9c1186755d4d3cea568",
  "packages/client/src/render/carPanes.ts": "0ee32c996d4982fe4effd6085a1524314d17911e01c3afae3efe01bafc16b7a1",
  "packages/client/src/render/clothHoles.ts": "68be43168601a26c4b98b0f2f7d38ca622ea7350eabd8f37247f389fa0b3ae7f",
  "packages/client/src/render/dents.ts": "a1a7c92e60ceff4a5f6ee0a6f0971d4e2c39408d0687ecff7de93d369ab3944b",
  "packages/client/src/render/faceBend.ts": "2da95b8fd7ad72bcc81db0d5fc537c706e14c456520b90608e9234e8c4f426f8",
  "packages/client/src/render/goreStyle.ts": "39543492eb0761b5a62d42805401cdcdca1b757c27199591933fa0a4b3ab4033",
  "packages/client/src/render/elsewhere.ts": "c0bb1711e6254f5bfde5bd329af004f9399d48d500df11566110afc8e64f578e",
  "packages/sim/src/carGlass.ts": "d20bdbd5b73e0949dcddebf62d571cc0ddcdd47c7069afdc6a525070321ecb01",
  "packages/sim/src/shotgun.ts": "2fe9b415fbe2cbe8dc076acb0e6820b11ae2253f8b378f8f2e82c113701c0509"
});
const render = '../../../packages/client/src/render/';
const { pelletShots } = await import(render+'pellets.ts');
const { createPelletStreaks } = await import(render+'pelletStreaks.ts');
const { paneMiddles, paneSetter } = await import(render+'carPanes.ts');
const { asCloth, pierce } = await import(render+'clothHoles.ts');
const { bend } = await import(render+'dents.ts');
const { createWorld, GLAZING, freshGun } = await import('@ci/sim');
const { fireShotgun } = await import('../../../packages/sim/src/shotgun.ts');
const { CATALOG } = await import('../../../packages/sim/test/content.ts');
const scene = new T.Scene(), pool = createPelletStreaks(scene);
const shots = [];
let ms = 0;
for (const seed of [1,7,11]) {
  const call = CATALOG.incidents.find(c=>c.id==='traffic-stop');
  const w = createWorld(CATALOG.levels[call.level],call,{seed,driverMode:'random'});
  w.officer.longGun = freshGun('shotgun',w.equipment);
  const eye = new T.Vector3().copy(w.officer.pos);
  eye.y += 1.65;
  const dir = new T.Vector3().copy(w.driver.pos);
  dir.y += 1;
  fireShotgun(w,eye,dir.sub(eye).normalize());
  const e = w.events.find(e=>e.type==='shot' && e.pellets?.length);
  const others = pelletShots(e);
  const frames = [];
  for (let i=0;i<20;i++) {
    const start = performance.now();
    if (i<5) pool.shot(e);
    else pool.update(1/30);
    ms += performance.now()-start;
    frames.push(Array.from(scene.children[0].instanceMatrix.array));
  }
  shots.push({e,si:others.map(p=>p.si),frames});
}
stats(ms);
const glass=[];
for (const [type,g] of Object.entries(GLAZING)) {
  const mids = Object.fromEntries(paneMiddles(type));
  const row={g,mids};
  if (g.front) {
    const a=g.front.lo, b=g.front.hi;
    const vertices=[-1,...a.slice().reverse(),1,...a.slice().reverse(),1,...b.slice().reverse(),
      -1,...a.slice().reverse(),1,...b.slice().reverse(),-1,...b.slice().reverse()];
    const mesh=new T.Mesh(new T.BufferGeometry());
    mesh.geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    mesh.userData.part='glass';
    const group=new T.Group(), glint=new T.Group();
    glint.userData.part='glint';
    group.add(mesh,glint);
    const set=paneSetter(group,type);
    row.states=[0,1,3,2,0].map(mask=>{
      set(mask);
      return {mask,glint:glint.visible,vertices:Array.from(mesh.geometry.attributes.position.array)};
    });
  }
  glass.push(row);
}
const box=new T.Mesh(new T.BoxGeometry(1,1,.25),new T.MeshBasicMaterial());
asCloth(box);
const cloth=[];
for(let i=0;i<7;i++){
  const x=(i-3)*.09;
  pierce(box,new T.Vector3(x,0,0),new T.Vector3(0,0,1),.01,.04);
  const h=box.userData.holes;
  cloth.push({x,count:h.count.value,slots:h.at.flatMap(v=>v.toArray())});
}
const geometry=new T.BoxGeometry(1.8,1.1,4.6,10,8,24);
geometry.translate(0,.8,0);
const dents=[{x:.8,z:2.3,deep:.6},{x:-.9,z:.2,deep:.8},{x:0,z:-2.1,deep:1}];
const result=bend(geometry,new T.Matrix4(),dents);
console.log(JSON.stringify({shots,glass,cloth,dents,initial:Array.from(geometry.attributes.position.array),bent:Array.from(result.attributes.position.array)}));
