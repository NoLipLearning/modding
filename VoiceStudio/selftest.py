import studio as s,engine as e,tempfile,sys,shutil,json,collections,contextlib,io
from pathlib import Path
s.init()
with tempfile.TemporaryDirectory(dir=s.home) as d:
 e.out=s.out=Path(d)
 def render(p,t,ref=None):
  p.parent.mkdir(parents=True,exist_ok=True)
  shutil.copyfile(ref or s.reference('officer'),p)
 s.take=render
 s.load=lambda:None
 s.lock=lambda:None
 def run(*args):
  sys.argv=['studio.py',*args]
  with contextlib.redirect_stdout(io.StringIO()):s.run()
 run('pilot')
 assert sum(s.good(j) for j in s.rows)==6
 s.load=lambda:sys.exit('resume tried to load model')
 run('pilot')
 s.load=lambda:None
 run('market','--limit','2')
 assert sum(s.good(j) for j in s.rows)==8
 run('draft','--limit','1')
 g=Path(d)/'testgame'
 (g/'tools').mkdir(parents=True)
 (g/'tools/voices.ts').touch()
 (g/'packages/client/public').mkdir(parents=True)
 run('export','--game',str(g))
 assert len(list(g.rglob('*.wav')))==8
 p=next(g.rglob('*.wav'));p.write_bytes(b'test')
 run('export','--game',str(g))
 assert p.read_bytes()==b'test'
 j=next(j for j in s.rows if s.good(j) and j['actor']=='Len-Pike')
 s.file(j).write_bytes(b'bad')
 assert not s.good(j)
 run('pilot')
 assert s.good(j)
 shutil.copyfile(s.reference('driver'),s.reference('Len-Pike'))
 assert not s.good(j)
 print('PASS pilot, resume, limit, draft isolation, export, existing file protection, corruption repair, voice change')
