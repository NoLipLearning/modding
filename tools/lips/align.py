"""Step 1 of 2 for the lip model: where every sound is in a wide spread of the game's recordings.

  pip install pocketsphinx && python3 tools/lips/align.py /tmp/truth.json    (from the repo root, about a minute)
  npx tsx tools/lips/train.ts /tmp/truth.json packages/client/src/audio/lipModel.json

Only needed if the lips get worse on new voices: train.ts says how the model in the game does on them first.
"""
import json, re, random, subprocess, glob, os, sys
from multiprocessing import Pool
import pocketsphinx as ps
R='packages/client/public/voice/'
text={l['key']:l['text'] for l in json.load(open('content/voices/lines.json'))}
md=ps.get_model_path();D={}
for l in open(md+'/en-us/cmudict-en-us.dict'):
    w,*p=l.split(); D.setdefault(re.sub(r'\(\d+\)','',w),p)
def words(t): return re.findall(r"[a-z']+",re.sub(r'\*[^*]*\*',' ',t.lower().replace('’',"'")).replace('-',' '))
random.seed(5);pick=[]
idx=json.load(open(R+'index.json'))['clips']
pools={}
for f in glob.glob(R+'cast/**/*.m4a',recursive=True): pools.setdefault(f[len(R):].split('/')[1],[]).append((f[len(R):],re.sub(r'-t\d+$','',os.path.basename(f)[:-4])))
for k,u in idx.items(): pools.setdefault('v-'+k.split('/')[0],[]).append((u,re.sub(r'-t\d+$','',k.split('/')[-1])))
for who,fs in sorted(pools.items()):
    ok=[]
    for u,k in sorted(fs):
        t=text.get(k)
        if not t or re.search(r'[0-9]|([aeiou])\1\1',t.lower()): continue
        w=[x.strip("'") if x not in D else x for x in words(t)]
        if len(w)>1 and all(x in D for x in w): ok.append((u,t,w))
    random.shuffle(ok);pick+=[(who,)+o for o in ok[:60 if who.startswith('v-') else 16]]
def one(a):
    who,u,t,w=a
    pcm=subprocess.run(['ffmpeg','-v','error','-i',R+u,'-ac','1','-ar','16000','-f','s16le','-'],capture_output=True).stdout
    global d
    try: d
    except NameError: d=ps.Decoder(lm=None,loglevel='FATAL')
    try:
        d.set_align_text(' '.join(w)); d.start_utt(); d.process_raw(pcm,full_utt=True); d.end_utt()
        if not d.hyp(): return
        d.set_alignment(); d.start_utt(); d.process_raw(pcm,full_utt=True); d.end_utt()
        return u,dict(text=t,file=u,who=who,words=[[x.name,x.start,x.duration] for x in d.get_alignment()],phones=[[p.name,p.start,p.duration] for x in d.get_alignment() for p in x])
    except Exception: return
if __name__=='__main__':
    with Pool(4) as p: r=dict(x for x in p.imap_unordered(one,pick,8) if x)
    json.dump(r,open(sys.argv[1],'w'));print(len(pools),len(pick),len(r))
