"""Compile the installed index, simulator line list, actor map and pending scripts."""
from pathlib import Path
import json,csv,re,argparse,collections
import studio as s
def key(t):
 n=re.sub('[^a-z0-9]+',' ',t.lower().replace("'","").replace('’','')).strip()
 h=2166136261
 for c in n:h=((h^ord(c))*16777619)&0xffffffff
 return ('-'.join(n.split()[:6])[:40].rstrip('-') or 'line')+'-'+('%08x'%h)[:6]
def compile(game,observed=None):
 def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
 installed=read(game/'packages/client/public/voice/index.json')['clips']
 existing=read(game/'content/voices/lines.json')
 rows={};unresolved=[]
 def add(a,b,t,source,variant=False,stage='production',spoken=None):
  if a not in s.spec or b not in list(s.spec)[:6] or '{' in t or not t.strip():
   unresolved.append([a,b,t,source]);return
  k=key(t);base=b+'/'+k;route=('cast/'+a+'/' if variant else '')+base
  x=dict(actor=a,bank=b,key=k,text=t,spoken=spoken or t,source=source,route=route,stage=stage)
  rows[route]=x
 for x in existing:
  assert x['key']==key(x['text'])
  add(x['voice'],x['voice'],x['text'],'simulation')
 for j in s.rows:add(j['actor'],j['bank'],j['text'],j['evidence'],False,j['stage'],j['spoken'])
 def route(a,b,t,src):
  old=rows.get(b+'/'+key(t))
  if old and old['actor']==a and old['stage']!='draft' and src!='reaction':return
  add(a,b,t,src,src=='reaction' or a!=b or bool(old and old['actor']!=a))
 for item in s.read('voice-map'):
  route(item['actor'],item['bank'],item['text'],item['source'])
 if observed:
  for l in read(observed):
   if l.get('kind') in ('mumble','clip','browserVoice') and l.get('text'):
    route(l.get('actor') or l['speaker'],l['speaker'],l['text'],'observed')
 pending=[]
 current={j['bank']+'/'+j['key'] for j in s.rows}
 for k,x in rows.items():
  x['status']='installed' if k in installed else 'draft' if x['stage']=='draft' else 'batch' if k in current else 'supplement'
  if x['status']=='supplement':pending.append(x)
 for k in installed.keys()-rows.keys():
  rows[k]=dict(actor='',bank=k.split('/')[-2],key=k.split('/')[-1],text='',spoken='',source='index only',route=k,stage='unmapped',status='installed')
 with (s.home/'Unified.csv').open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(next(iter(rows.values()))));w.writeheader();w.writerows(rows.values())
 with (s.home/'Unresolved.csv').open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(['Actor','Bank','Text','Source']);w.writerows(unresolved)
 priority=['context','reaction','partner','supervisor','shared','observed','route']
 pending.sort(key=lambda j:priority.index(j['source']) if j['source'] in priority else len(priority))
 (s.home/'supplement.json').write_text(json.dumps(pending,indent=1),encoding='utf8')
 print(len(rows),'catalog entries',collections.Counter(x['status'] for x in rows.values()),len(unresolved),'unresolved')
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('--game',type=Path,default=s.home.parent)
 p.add_argument('--observed',type=Path)
 a=p.parse_args();compile(a.game,a.observed)
