import studio as s,engine as e,ctypes,time,traceback,os
s.init()
s.lock()
skip=s.read('repo-clips')
jobs=[j for j in s.rows if j['bank']+'/'+j['key'] not in skip]
assert len(jobs)==1505
stop=s.out/'pause.txt'
def check():
 if stop.exists():s.log('Paused. Remove pause.txt to resume.');raise SystemExit()
def main():
 check()
 ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)
 pending=[j for st in ['market','core','radio','draft'] for j in jobs if j['stage']==st and not s.good(j)]
 missing=[n for n in s.spec if not s.valid(s.reference(n))]
 if any(s.spec[n][0]=='Existing' for n in missing):raise RuntimeError('Original reference missing')
 s.log(f'Work batch: {len(pending)} pending, {len(missing)} new voices, {len(skip)} skipped from game index. PID {os.getpid()}')
 if not pending and not missing:return
 s.load()
 start=time.monotonic()
 failed=[]
 count=0
 def make(n):
  if s.valid(s.reference(n)):return
  style,t=s.spec[n]
  s.log('Creating voice '+n)
  s.take(s.reference(n),f'({style}){t}')
 for i,j in enumerate(pending,1):
  check()
  try:
   p=s.file(j);v=j['actor']
   s.log(f'{i}/{len(pending)} {j["stage"]} {v} | {j["spoken"]}')
   make(v)
   sig=s.stamp(j)
   if p.exists():
    b=s.out/'Previous'/j['bank']/(p.stem+'-'+s.digest(p)[:12]+'.wav')
    b.parent.mkdir(parents=True,exist_ok=True)
    if not b.exists():s.shutil.copyfile(p,b)
   s.take(p,j['spoken'],s.reference(v))
   p.with_suffix('.sig').write_text(sig)
   if not s.good(j):raise ValueError('verification failed')
   count+=1
   eta=(time.monotonic()-start)/i*(len(pending)-i)
   s.log(f'Saved {len(jobs)-len(pending)+count}/{len(jobs)} | {100*(len(jobs)-len(pending)+count)/len(jobs):.1f}% | ETA {eta/60:.0f} min | {len(failed)} errors')
   if i%50==0:s.listen()
  except Exception:
   failed.append(i);s.log(traceback.format_exc())
   if len(failed)>=3 and failed[-3]==i-2:raise
 for n in missing:check();make(n)
 s.listen()
 if failed:raise RuntimeError('Retrying missing takes')
 s.log('Complete. All 1505 takes saved, including 516 drafts.')
for attempt in range(3):
 try:main();break
 except Exception:
  s.log(traceback.format_exc())
  if attempt==2:raise
  if hasattr(e,'model'):del e.model
  import gc
  gc.collect()
  if hasattr(e,'torch'):e.torch.cuda.empty_cache()
  time.sleep(15)
