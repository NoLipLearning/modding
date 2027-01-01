import csv,json,sys,glob,re,collections,bisect
def load(d):
    c=json.load(open(d+'/busy.cpuprofile',encoding='utf-8-sig'));S=[];N=[]
    for l in open(d+'/modules.tsv',encoding='utf-8-sig'):
        n,p=l.rstrip('\n').split('\t');S.append(int(n));N.append(p)
    fr=list(csv.DictReader(open(d+'/frames.csv',encoding='utf-8-sig')))
    return c,S,N,fr
def name(n,S,N):
    f=n['callFrame'];fn=f['functionName']
    if fn in('(idle)','(program)','(garbage collector)','(root)'):return fn,fn
    if not f['url'].replace('\\','/').endswith('game.js'):return '[runtime]',fn
    i=bisect.bisect_right(S,f['lineNumber'])-1
    return (N[i] if i>=0 else '?'),fn
def run(d,top=26):
    c,S,N,fr=load(d);ids={n['id']:n for n in c['nodes']};par={k:n['id'] for n in c['nodes'] for k in n.get('children',[])}
    hits=collections.Counter(c['samples']);tot=sum(hits.values());idle=0
    own=collections.Counter();inc=collections.Counter();fn=collections.Counter()
    nm={i:name(n,S,N) for i,n in ids.items()}
    for i,h in hits.items():
        f,g=nm[i]
        if f=='(idle)':idle+=h
        own[f]+=h;fn[f.split('/')[-1]+':'+g]+=h;seen=set();k=i
        while k is not None:
            if nm[k][0] not in seen:seen.add(nm[k][0]);inc[nm[k][0]]+=h
            k=par.get(k)
    ms=lambda v:0
    iv=sorted(float(r['interval_ms']) for r in fr);dr=sorted(float(r['draw_ms']) for r in fr);n=len(fr)
    print(d[-8:],'frames',n,'ticks',fr[0]['tick'],fr[-1]['tick'],'interval mean %.2f p95 %.2f | draw mean %.2f p95 %.2f'%(sum(iv)/n,iv[int(n*.95)],sum(dr)/n,dr[int(n*.95)]))
    for k in('v8_used_bytes','managed_bytes','unity_allocated_bytes'):
        v=[int(r[k])/1048576 for r in fr if r[k]];print('  ',k,'%.0f -> %.0f, peak %.0f MB'%(v[0],v[-1],max(v)))
    per=sum(iv)/tot
    busy=1-idle/tot;print('   idle %.0f%%'%(100*idle/tot))
    print('   OWN ms/frame');[print('   %6.3f %s'%(v*per/n,k)) for k,v in own.most_common(top)]
    print('   INCL ms/frame');[print('   %6.3f %s'%(v*per/n,k)) for k,v in inc.most_common(top+14)]
    print('   FN');[print('   %6.3f %s'%(v*per/n,k)) for k,v in fn.most_common(top)]
if __name__=='__main__':
    for d in sys.argv[1:]:run(d)
