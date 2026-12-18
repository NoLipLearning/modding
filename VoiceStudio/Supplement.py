"""Render the actor-specific supplement only after the main job releases the GPU."""
import argparse,re,shutil
from pathlib import Path
import studio as s
p=argparse.ArgumentParser()
p.add_argument('--export',type=Path)
p.add_argument('--limit',type=int)
p.add_argument('--status',action='store_true')
a=p.parse_args()
s.init()
def dest(j):
 route=j['route']
 if not re.fullmatch(r'(cast/[A-Za-z0-9-]+/)?[a-z]+/[a-z0-9-]+',route):raise ValueError(route)
 return s.out/'Extra'/(route+'.wav')
def ready(j):
 f=dest(j)
 return s.valid(f) and f.with_suffix('.sig').exists() and s.valid(s.reference(j['actor'])) and f.with_suffix('.sig').read_text()==s.stamp(j)
jobs=s.read('supplement')
pending=[j for j in jobs if not ready(j)]
print(len(jobs)-len(pending),'ready;',len(pending),'remaining',flush=True)
if a.status:raise SystemExit
s.lock()
if a.export:
 root=a.export/'packages/client/public/voice'
 if not (root/'index.json').exists():raise SystemExit('Pass the game checkout to --export')
 for j in jobs:
  if not ready(j):continue
  f=dest(j)
  path=root/('' if j['route'].startswith('cast/') else 'mine')/(j['route']+'.wav')
  if any(path.parent.glob(path.stem+'.*')):continue
  path.parent.mkdir(parents=True,exist_ok=True)
  with path.open('xb') as out:out.write(f.read_bytes())
 print('Run npm run voices -- --index and npm run line-lengths from the game checkout.')
elif pending:
 pending=pending[:a.limit]
 if any(not s.valid(s.reference(j['actor'])) for j in pending):raise SystemExit('Finish the references first.')
 s.load()
 for n,j in enumerate(pending,1):
  if (s.out/'pause.txt').exists():break
  f=dest(j)
  s.log(f"{n}/{len(pending)} | {j['actor']} | {j['spoken']}")
  sig=s.stamp(j)
  if f.exists():shutil.copyfile(f,f.with_suffix('.'+s.digest(f)[:12]+'.bak'))
  s.take(f,j['spoken'],s.reference(j['actor']))
  f.with_suffix('.sig').write_text(sig)
