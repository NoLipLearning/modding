import process from 'node:process';
import { doorSegment } from '../sim/src/doors.ts';
import { CATALOG } from '../sim/test/content.ts';
import { levelGeometry,normalize,sub } from '@ci/shared';
import { createRng } from '../sim/src/rng.ts';
import { findPath,walkable,clearSpot } from '../sim/src/nav.ts';
import { boxesNearRay } from '../sim/src/colliderGrid.ts';
import { wallBetween,lineOfSight } from '../sim/src/raycast.ts';
import { walkStep } from '../sim/src/walk.ts';
import { noteNoise,reactStep,crowdPose } from '../sim/src/crowd.ts';
import { writeFileSync } from 'node:fs';
const rng=createRng(7);
const level=CATALOG.levels[CATALOG.incidents.find(x=>x.id==='traffic-stop').level];
const {solids,colliders}=levelGeometry(level);
const bounds=level.bounds;
const doors=(level.doors??[]).map((def,i)=>({open:false,locked:false,angle:i%2*.4}));
const panels=doors.map((d,i)=>{const def=level.doors[i];const [a,b]=doorSegment(def,d.angle);return {a,b,gate:def.kind==="gate"};});
const world={level,site:null,doors,cars:[],events:[],seed:7};
const point=()=>({x:rng.range(bounds.minX-1,bounds.maxX+1),y:rng.range(.1,2),z:rng.range(bounds.minZ-1,bounds.maxZ+1)});
const queries=Array.from({length:64},()=>{
  const a=point(),b=point(),dir=normalize(sub(b,a)),path=findPath(level,a,b);
  const pos={...a};
  const step=walkStep(world,pos,globalThis.structuredClone(path??[]),1.5,.3);
  return {a,b,path,clear:clearSpot(level,a),free:walkable(level,a,b),
    indices:boxesNearRay(colliders,a,dir,100),wall:wallBetween(world,a,b),line:lineOfSight(world,a,b),pos,step};
});
const crowds=[];
for(const seed of [1,7,11]){
  const walkers=Array.from({length:15},(_,i)=>({pos:{x:i*1.9,y:0,z:1},yaw:0,phase:0}));
  const w={...world,seed,walkers,events:[]};
  const frames=[];
  for(let i=0;i<360;i++){
    if(i===0||i===90)w.events.push({type:'shot',from:{x:0,z:0}});
    noteNoise(w);
    frames.push({rng:w.crowd.rng,people:walkers.map(p=>{
      const active=reactStep(w,p);
      return {active,pos:{...p.pos},yaw:p.yaw,phase:p.phase,pose:crowdPose(p)??null,
        mode:p.react?.mode??null,t:p.react?.t??null,delay:p.react?.delay??null};
    })});
  }
  crowds.push({seed,frames});
}
writeFileSync(process.argv[2],JSON.stringify({bounds,solids,colliders,panels,queries,crowds}));
