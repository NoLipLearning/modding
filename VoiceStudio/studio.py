from engine import *
import argparse,html
def read(n):return json.loads((home/(n+'.json')).read_text(encoding='utf8'))
voices,rows=read('voices'),read('jobs')
spec={n:(s,t) for n,s,t in voices}
def reference(n):
 if spec[n][0]=='Existing':return root/'GameBatch'/'references'/(n+'.wav')
 return out/'References'/(n+'.wav')
def file(j):
 return out/('Drafts' if j['stage']=='draft' else 'mine')/j['bank']/(j['key']+'.wav')
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def stamp(j):
 return hashlib.sha256((j['actor']+digest(reference(j['actor']))+j['spoken']).encode()).hexdigest()
def good(j):
 p=file(j)
 try:return valid(p) and p.with_suffix('.sig').read_text()==stamp(j)
 except OSError:return False
def listen():
 esc=html.escape
 page=['<meta charset=utf-8><title>PD • Casting</title><style>body{background:#122025;color:#f8eedb;font:16px system-ui;max-width:910px;margin:4% auto}section{display:grid;grid-template-columns:1fr 1fr;gap:12px}article{background:#203438;padding:16px;border-radius:9px}b{color:#ffc166}audio{width:100%}@media(max-width:690px){section{display:block}}</style><h1>Paid Leave PD / Casting</h1><p>Refresh after generating more voices. The first player is the reference. A second player appears when a line is ready.</p><section>']
 for n,s,t in voices[6:]+voices[:6]:
  page.append(f'<article><b>{esc(n)}</b><p>{esc(s)}</p>')
  p=reference(n)
  if valid(p):page.append(f'<audio controls preload="none" src="{esc(p.as_uri())}"></audio>')
  for j in rows:
   if j['actor']==n and good(j):
    page.append(f'<p>{esc(j["spoken"])}</p><audio controls preload="none" src="{esc(file(j).as_uri())}"></audio>');break
  page.append('</article>')
 (out/'Listen.html').write_text(''.join(page)+'</section>',encoding='utf8')
def run():
 ap=argparse.ArgumentParser()
 ap.add_argument('mode',nargs='?',default='preview',choices=['status','preview','market','core','radio','draft','all','production','pilot','listen','export'])
 ap.add_argument('--limit',type=int)
 ap.add_argument('--game',type=Path)
 args=ap.parse_args()
 mode=args.mode
 init()
 if len(set((j['bank'],j['key']) for j in rows))!=len(rows):raise ValueError('Duplicate clip keys')
 for j in rows:
  if j['bank'] not in [v[0] for v in voices[:6]] or j['actor'] not in spec or not re.fullmatch('[a-z0-9-]+',j['key']):raise ValueError(j)
 if mode=='listen':
  listen();os.startfile(out/'Listen.html');return
 if mode=='status':
  log(f'References ready {sum(valid(reference(v)) for v in spec)}/{len(spec)}')
  for stage in ['market','core','radio','draft']:
   js=[j for j in rows if j['stage']==stage]
   log(f'{stage}: {sum(map(good,js))}/{len(js)} saved')
  return
 lock()
 if mode=='export':
  g=args.game
  if not g or not (g/'tools/voices.ts').exists() or not (g/'packages/client/public').exists():raise SystemExit('Use export --game PATH to the game checkout.')
  copied=0
  for j in rows:
   if j['stage']=='draft' or not good(j):continue
   p=file(j);dest=g/'packages/client/public/voice/mine'/j['bank']/p.name
   dest.parent.mkdir(parents=True,exist_ok=True)
   if any(dest.parent.glob(dest.stem+'.*')):
    log('Already exists, skipped '+p.name);continue
   tmp=dest.with_suffix('.part')
   with tmp.open('xb') as f:f.write(p.read_bytes())
   tmp.rename(dest);copied+=1
  log(f'Added {copied} WAVs. Run npm run voices -- --index and npm run line-lengths in the checkout.');return
 def beat():
  while True:
   time.sleep(30);print(time.strftime('%H:%M:%S'), 'Still working. Ctrl+C pauses.',flush=True)
 threading.Thread(target=beat,daemon=True).start()
 stages=['market','core','radio','draft']
 if mode=='production':stages=stages[:3]
 elif mode=='pilot':stages=['market']
 elif mode=='preview':stages=[]
 elif mode!='all':stages=[mode]
 jobs=[j for stage in stages for j in rows if j['stage']==stage]
 market=[n for n,_,_ in voices[6:12]]
 if mode=='pilot':jobs=[next(j for j in jobs if j['actor']==n and j['spoken'] not in spec[n][1]) for n in market]
 if args.limit:
  if args.limit<1:raise SystemExit('Use a positive limit')
  jobs=[j for j in jobs if not good(j)][:args.limit]
 need=set(spec) if mode in ('all','preview') else {j['actor'] for j in jobs}
 missing=[n for n in spec if n in need and not valid(reference(n))]
 for n in missing:
  if spec[n][0]=='Existing':raise SystemExit('Missing original reference '+str(reference(n)))
 pending=[j for j in jobs if not good(j)]
 log(f'{mode}: {len(missing)} references to create. {len(jobs)-len(pending)}/{len(jobs)} lines ready. {len(pending)} remaining.')
 if not missing and not pending:listen();return
 load()
 for i,n in enumerate(missing,1):
  s,t=spec[n];log(f'Reference {i}/{len(missing)}: {n}')
  take(reference(n),f'({s}){t}')
  listen()
 start=time.monotonic()
 for i,j in enumerate(pending,1):
  p=file(j);v=j['actor']
  log(f'{i}/{len(pending)} {v} | {j["spoken"]}')
  if p.exists():
   backup=out/'Previous'/j['bank']/(p.stem+'-'+digest(p)[:12]+'.wav')
   backup.parent.mkdir(parents=True,exist_ok=True)
   if not backup.exists():shutil.copyfile(p,backup)
  sig=stamp(j)
  take(p,j['spoken'],reference(v))
  p.with_suffix('.sig').write_text(sig)
  eta=(time.monotonic()-start)/i*(len(pending)-i)
  log(f'Saved {i}/{len(pending)} | ETA {eta/60:.1f} min | {shutil.disk_usage(out).free/1e9:.1f} GB free')
 listen()
 log('Finished. Listen at '+str(out/'Listen.html'))
if __name__=='__main__':
 try:run()
 except KeyboardInterrupt:print('Paused. Repeat the command to resume.');sys.exit(130)
 except Exception:
  log(traceback.format_exc());sys.exit(1)
