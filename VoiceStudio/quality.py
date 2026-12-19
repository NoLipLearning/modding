"""Offline review flags, never a deletion or automatic rejection."""
import os,sys,csv,json,re,hashlib,subprocess,itertools
from pathlib import Path
os.environ['OPENBLAS_NUM_THREADS']='1'
import studio as s
import numpy as np,soundfile as sf
from scipy.signal import resample_poly
s.init()
sys.path.insert(0,str(s.out/'asr'))
from pocketsphinx import Decoder
decoder=Decoder(lm=None,loglevel='ERROR')
digits='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
def words(n):
 if n<20:return digits[n]
 for value,label in [(1000,'thousand'),(100,'hundred')]:
  if n>=value:return words(n//value)+' '+label+(' '+words(n%value) if n%value else '')
 return 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()[n//10]+(' '+words(n%10) if n%10 else '')
def align(a,text):
 t=re.sub(r'\d+',lambda m:words(int(m[0])),text.lower().replace('’',"'"))
 tokens=re.findall(r"[a-z]+(?:'[a-z]+)*",t)
 if not tokens:return ''
 missing=[w for w in tokens if not decoder.lookup_word(w)]
 if missing:return 'check spelling: '+' '.join(missing)
 try:
  decoder.set_align_text(' '.join(tokens))
  decoder.start_utt()
  try:decoder.process_raw((np.clip(a,-1,1)*32767).astype('<i2').tobytes(),False,True)
  finally:decoder.end_utt()
  segments=list(decoder.seg() or [])
  if not segments:return 'alignment failed'
  issues=[]
  for part in segments:
   if part.word.startswith('<'):continue
   word=part.word.split('(')[0]
   phones=(decoder.lookup_word(word) or word).split()
   frames=part.end_frame-part.start_frame+1
   if len(phones)>=4 and frames<=3*len(phones)+1:issues.append('compressed '+word)
   if frames>max(95,24*len(phones)):issues.append('stretched '+word)
  return ', '.join(issues)
 except (ValueError,RuntimeError):return 'alignment failed'
def audio(path):
 x,hz=sf.read(path,dtype='float32')
 return resample_poly(x,16000,hz).astype(np.float32)
def features(x):
 frames=np.lib.stride_tricks.sliding_window_view(x,640)[::160]
 energy=np.sqrt(np.mean(frames**2,axis=1))
 live=energy>max(.002,float(energy.max())*.035)
 if not live.any():raise ValueError('silent')
 gaps=np.diff(np.flatnonzero(live))
 y=frames[live][::2].copy()
 y-=y.mean(axis=1)[:,None]
 power=np.abs(np.fft.rfft(y*np.hanning(640),1280))**2
 corr=np.fft.irfft(power,1280)
 pitch=48+corr[:,48:230].argmax(axis=1)
 periodic=corr[np.arange(len(y)),pitch]>corr[:,0]*.35
 f0=float(np.median(16000/pitch[periodic])) if periodic.sum()>=5 else 0
 bins=np.geomspace(8,501,20).astype(int)
 bands=np.array([np.median(np.log(1e-7+power[:,a:b].mean(axis=1))) for a,b in zip(bins,bins[1:])])
 return f0,bands-bands.mean(),max(gaps,default=1)*.01
def review(j,refs):
 p=s.file(j); x=audio(p);flags=[]
 hz,tone,gap=features(x)
 if gap>1.05:flags.append('long pause')
 if np.mean(np.abs(x)>.997)>.002:flags.append('peak clipping')
 if not s.good(j):flags.append('stale or invalid reference signature')
 if j['actor'] in refs and len(x)>16000:
  def dist(f):
   h,t,_=f
   return np.linalg.norm(t-tone)/4+(abs(np.log2(h/hz))*3 if h and hz else 0)
  d=dist(refs[j['actor']]);nearest=min(refs,key=lambda k:dist(refs[k]))
  if nearest!=j['actor'] and d>2.5 and dist(refs[nearest])<d*.57:flags.append('check actor vs '+nearest)
 issue=align(x,j['spoken'])
 if issue:flags.append(issue)
 return [j['actor'],j['stage'],j['spoken'],round(len(x)/16000,2),round(gap,2),round(hz),'; '.join(flags),str(p)]
def run():
 refs={n:features(audio(s.reference(n))) for n in s.spec if s.valid(s.reference(n))}
 jobs=[j for j in s.rows if s.file(j).is_file() and s.file(j).with_suffix('.sig').exists()]
 if '--limit' in sys.argv:jobs=jobs[:int(sys.argv[sys.argv.index('--limit')+1])]
 rows=[]
 for j in jobs:
  try:rows.append(review(j,refs))
  except Exception as e:rows.append([j['actor'],j['stage'],j['spoken'],0,0,0,'read error '+str(e),str(s.file(j))])
  if len(rows)%50==0:print(len(rows),'/',len(jobs),flush=True)
 with (s.out/'Quality.csv').open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(['Actor','Stage','Line','Seconds','Longest gap','Pitch Hz','Review flags','File'])
  w.writerows(sorted(rows,key=lambda r:not r[6]))
 print(len(rows),'checked,',sum(bool(r[6]) for r in rows),'need review')
if __name__=='__main__':run()
