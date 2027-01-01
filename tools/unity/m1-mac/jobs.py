import sys,re,collections;sys.path.insert(0,'/Users/ericballantyne/PaidLeavePD-Unity')
from m1sum import load,name
R=[('hand-over to Unity',r'bridge/(places|stage|renderer|sums)\.ts|three'),('small C# calls',r'viewPass'),
('C# parts, their TS side',r'bridge/(faceMotion|balance|cars|carPieces|carWheels|crumple|flecks|billows|limp|grip|tug|clipping|replayCamera)'),
('A8 hud, menus, page',r'client/src/(hud|ui|input|menus|settings|hordeHud|loadouts)|bridge/(ui/|page|hud|menu)'),('A4 sound',r'client/src/audio|bridge/(sound|voice|record)|client/src/(voice|radio)'),
('A9 camera, video',r'client/src/(camera|video)'),('A10 net, mic',r'client/src/(net|mic)'),
('A6 people',r'render/(human|steps|life|body|arm|hand|face|sculpt|skirt|off|people|pose|held|gest|cloth|hair|wound|gore|hill|jiggle|look|rag|doll|limb|stump|hold|finger|elbow|knee|loose|neck|head|eye|k9|dog|raccoon|person|cuff|grab|npc|viewmodel|taser)|views\.ts|taserScene'),
('A5 fire, smoke',r'render/(flame|fire|smoke|dye|tyreSmoke)'),('A7 town, cars, other drawing',r'client/src/render/'),('client, the rest',r'client/src'),
('rules: sight and shooting (B2)',r'sim/src/(raycast|sight|combat|rifle|shotgun|colliderGrid|carGlass|bleed|wound|hit|damage)'),('rules: people (B3, B5)',r'sim/src/(skeleton|ragdoll|driver|civilians|brain|crowd|walk|doors|suspects|player|personalSpace|bodies|poses?)'),('rules: cars (B4)',r'sim/src/(vehicle|traffic|car|drive|pursuit|stopCar)'),('rules: the rest',r'sim/src|shared/src|director/src')]
rows=collections.OrderedDict();heads=[]
for d in sys.argv[1:]:
    c,S,N,fr=load(d);ids={n['id']:n for n in c['nodes']};h=collections.Counter(c['samples']);tot=sum(h.values());ms=sum(float(r['interval_ms']) for r in fr)/len(fr)
    s=collections.Counter()
    for i,v in h.items():
        f=name(ids[i],S,N)[0];s[next((k for k,p in R if re.search(p,f)),'engine, waiting, other')]+=v*ms/tot
    rows[d]=s;heads.append('%.1f'%ms)
print('%-34s'%'ms a picture',*heads)
for k in [r[0] for r in R]+['engine, waiting, other']:print('%-34s'%k,*['%.2f'%rows[d][k] for d in rows])
