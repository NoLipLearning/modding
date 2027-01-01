import sys,re,collections;sys.path.insert(0,'/Users/ericballantyne/PaidLeavePD-Unity')
from m1sum import load,name
P=re.compile(r'render/(human|steps|life|body|arm|hand|face|sculpt|skirt|off|hill|viewmodel|dog|held|pose|cloth|hair|gore|taser)')
for d in sys.argv[1:]:
    c,S,N,fr=load(d);ids={n['id']:n for n in c['nodes']};par={k:n['id'] for n in c['nodes'] for k in n.get('children',[])}
    nm={i:name(n,S,N) for i,n in ids.items()};h=collections.Counter(c['samples']);ms=sum(float(r['interval_ms']) for r in fr)/len(fr);tot=sum(h.values());t=collections.Counter()
    for i,v in h.items():
        f=nm[i][0]
        if not re.search(r'bridge/(places|stage|renderer|sums)\.ts|three',f):continue
        k=i;g=None
        while k is not None and g is None:
            a,b=nm[k]
            if b.startswith('m1') and b!='m1go':g=b[2:]
            elif P.search(a):g='people (asked by their own code)'
            k=par.get(k)
        what='placing' if 'places' in f or 'three' in f else 'listing' if 'stage' in f else 'rest'
        t[(g or 'everything else',what)]+=v*ms/tot
    print('%.1f ms a picture, hand-over %.2f'%(ms,sum(t.values())));[print('  %.2f %s, %s'%(v,*k)) for k,v in t.most_common()]
