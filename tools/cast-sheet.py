#!/usr/bin/env python3
"""
Builds the voice cast sheet's data (packages/client/public/cast/cast.json): every character who speaks,
the calls they show up on, a short description, and each of their lines with the clip the game plays now
and which voice model made it. The page itself is packages/client/public/cast/index.html.

Run from the repo root after lines or clips change:  python3 tools/cast-sheet.py

How a line finds its speaker: its text is looked up in the content files (an incident's suspect lines,
a named bystander's "say" list, a traffic-stop personality, ...) and then in the code's own strings.
A line built at run time from pieces (a search answer plus a personality's reaction) is matched to the
personality whose piece it contains, otherwise it goes to the shared suspect answers.
"""
import collections
import glob
import json
import re
import zlib

ROOT = '.'
OUT = 'packages/client/public/cast/cast.json'

lines = json.load(open('content/voices/lines.json'))
clips = json.load(open('packages/client/public/voice/index.json'))['clips']


def norm(s):
    return re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()


def model_of(path):
    if path.startswith('vox/'):
        return 'vox'
    if path.startswith('mine/'):
        return 'eric'
    return 'kokoro'


# The Kokoro voice each role was made with (tools/make-voices-kokoro.py) and the VoxCPM reference voice.
KOKORO = {
    'officer': 'am_michael',
    'dispatch': 'af_sarah',
    'driver': 'am_fenrir',
    'civilian': 'af_bella',
    'medic': 'am_eric',
    'narrator': 'am_onyx',
}
ROLE_NAME = {
    'officer': 'the officer voice',
    'dispatch': 'the dispatch voice',
    'driver': 'the one suspect voice',
    'civilian': 'the one bystander voice',
    'medic': 'the medic voice',
    'narrator': 'the narrator voice',
}

# ---------- where every string lives ----------
jsrc = collections.defaultdict(list)


def walk(o, path, f):
    if isinstance(o, dict):
        for k, v in o.items():
            walk(v, path + [k], f)
    elif isinstance(o, list):
        for i, v in enumerate(o):
            walk(v, path + [i], f)
    elif isinstance(o, str) and len(o) > 3:
        jsrc[norm(o)].append((f, path))


for f in sorted(glob.glob('content/**/*.json', recursive=True)):
    if '/voices/' in f:
        continue
    walk(json.load(open(f)), [], f)

tsrc = collections.defaultdict(list)
LIT = re.compile(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`")
for f in sorted(glob.glob('packages/*/src/**/*.ts', recursive=True)):
    t = open(f).read()
    for m in LIT.finditer(t):
        s = next(g for g in m.groups() if g is not None).replace("\\'", "'")
        if len(s) > 3:
            tsrc[norm(re.sub(r'\$\{[^}]*\}', ' ', s))].append(f.split('/src/')[-1])

# ---------- the incidents ----------
incidents = {}
for f in sorted(glob.glob('content/incidents/*.json')):
    if f.endswith('walk-ons.json'):
        continue
    d = json.load(open(f))
    civs = d.get('civilians') or []
    if isinstance(civs, dict):
        civs = [dict(v, id=k) for k, v in civs.items() if isinstance(v, dict)]
    d['_civs'] = [c for c in civs if isinstance(c, dict)]
    d.setdefault('id', f.split('/')[-1][:-5])
    incidents[d['id'] if False else f.split('/')[-1][:-5]] = d


def caller(d):
    for r in (d.get('briefing') or {}).get('rows', []):
        if r.get('k') == 'Caller':
            return r['v']
    return None


def title(d):
    return d.get('title') or d['id']


personalities = json.load(open('content/dialogue/personalities.json'))['personalities']
pers_bits = []  # (normalized piece, personality id)
for p in personalities:
    for k, arr in p.get('lines', {}).items():
        for s in arr if isinstance(arr, list) else []:
            if len(norm(s)) > 12:
                pers_bits.append((norm(s), p['id']))

# ---------- characters ----------
chars = collections.OrderedDict()


def char(cid, **kw):
    if cid not in chars:
        chars[cid] = dict(id=cid, lines=[], calls=[], **kw)
    return chars[cid]


DEPT = [
    ('officer', 'You (Officer, Unit 12)', 'officer',
     "The player's own voice: commands, radio calls, room clears and small talk. Both co-op partners hear this voice.",
     'Every call'),
    ('dispatch', 'Dispatch', 'dispatch',
     'The dispatcher. Sends every call, reads plates and warrants, and keeps up a dry running commentary on the department.',
     'Every call, every shift'),
    ('dale', 'Dale (your partner on the radio)', 'civilian',
     'Your partner. Chimes in on the radio after calls. He borrows the bystander voice, pitched down to sound like a man.',
     'Between calls on patrol shifts'),
    ('dozer', 'Sgt. Dozer', 'dispatch',
     'The sergeant who rides along on your first shift and gives one short tip at a time. Tired, unimpressed, secretly kind.',
     'First shift and the ride-along'),
    ('radio-units', 'Other units on the radio (Unit 14 and co.)', 'civilian',
     'The other patrol cars: pursuit updates and radio chatter. Uses the bystander voice.',
     'Pursuits and spike-strip runs'),
    ('unit14', 'Officer from Unit 14', 'civilian',
     'The other officer who turns up on a call to help. Easygoing, a little slow, says what he sees.',
     'Calls where a second car comes'),
    ('medic', 'Medics', 'medic', 'The ambulance crew: arrive, check the patient, call it or clear.', 'Any call where someone is hurt'),
    ('narrator', 'Narrator', 'narrator',
     'The voice of the critical-incident video and the radio ads (Gary Pruitt, Attorney at Law; Honest Dale\'s Used Cars).',
     'Incident videos and the car radio'),
]
for cid, name, voice, bio, where in DEPT:
    c = char(cid, group='dept', name=name, voice=voice, bio=bio, where=where, slot=cid, sex='m' if voice != 'dispatch' else 'f')
    c['calls'] = []
chars['dispatch']['sex'] = 'f'
chars['dozer']['sex'] = 'm'
chars['unit14']['slot'] = 'unit14'

PHONES = {
    'mom': "the nervous driver's mother. Worried, bossy, loves him, will not hang up.",
    'dad': "the bored teenager's father. Woken up, gruff, thinks his car was stolen.",
    'gloria': "a church lady in her sixties whose car was taken. Annoyed, polite, mostly wants her dish back.",
}

for p in personalities:
    greet = (p.get('lines', {}).get('greet') or [''])[0]
    char('p-' + p['id'], group='stop', name=p['name'].strip('"').replace('"', ''), voice='driver',
         bio=p.get('vibe', ''), quote=greet, where='Traffic stops (Route 9 and patrol stops)',
         slot='traffic-stop/driver', sex='m', look={'incident': 'traffic-stop', 'who': 'driver', 'seed': 3 + len(chars)})

for iid, d in incidents.items():
    role = (d.get('roles') or {}).get('driver') or {}
    if iid == 'traffic-stop':
        # The drivers' own cards are above; what is left is whoever they have on the phone.
        for sc in d.get('scenes') or []:
            for st in (st for n in sc['nodes'] for st in n['steps'] if str(st.get('who')).startswith('phone:') and 'say' in st):
                who = st['who']
                char(f"b-{iid}-{who.replace(':', '-')}", group='bystander', name=f'{who[6:].title()} (on the phone)',
                     voice='civilian', call=title(d), bio='A voice out of a phone: ' + PHONES.get(who[6:], 'someone the driver knows.'),
                     quote=st['say'], where=title(d), slot=f'{iid}/{who}', sex='m' if who == 'phone:dad' else 'f')
    if iid in ('traffic-stop',):
        continue
    label = role.get('label') or ('Driver' if iid.startswith('aftermath-') else 'Suspect')
    names = ((d.get('story') or {}).get('vars') or {}).get('first')
    agit = (d.get('lines') or {}).get('agit') or []
    c = char('s-' + iid, group='suspect', name=label, voice='driver', call=title(d),
             bio=caller(d) or '', quote=agit[0] if agit else '', where=title(d), slot=iid + '/driver', sex=(role.get('look') or {}).get('sex') or 'm',
             look={'incident': iid, 'who': 'driver', 'seed': 7},
             extras=len(role.get('extras') or (d.get('roles') or {}).get('extras') or []),
             names=names[:8] if names and not role.get('label', '').split(' ')[0] in (names or []) else None,
             case=iid.startswith('case-') or d.get('case', False))
    # A second suspect who has a part in the call's conversation is somebody of his own, with his own voice.
    spoken = {}
    for sc in d.get('scenes') or []:
        for n in sc['nodes']:
            for st in n['steps']:
                if 'say' in st:
                    spoken.setdefault(st['who'], st['say'] if isinstance(st['say'], str) else st['say'][0])
    for who, first in spoken.items():
        if re.fullmatch(r'extra\d', who):
            ex = ((d.get('roles') or {}).get('extras') or [])[int(who[5:]) - 1:]
            char(f's-{iid}-{who}', group='suspect', name=(ex[0].get('label') if ex else None) or f'{label} {int(who[5:]) + 1}',
                 voice='driver', call=title(d), bio='With the main suspect.', quote=first, where=title(d), slot=f'{iid}/{who}',
                 sex=((ex[0].get('look') or {}).get('sex') if ex else None) or 'm',
                 look={'incident': iid, 'who': who, 'seed': 7})
        elif who.startswith('phone:'):
            char(f"b-{iid}-{who.replace(':', '-')}", group='bystander', name=f'{who[6:].title()} (on the phone)', voice='civilian',
                 call=title(d), bio='A voice out of a phone.', quote=first, where=title(d), slot=f'{iid}/{who}', sex='either')
    for civ in d['_civs']:
        say = civ.get('say') or ([spoken[civ['id']]] if civ['id'] in spoken else [])
        char('b-' + iid + '-' + civ['id'], group='bystander', name=civ.get('name') or re.sub(r'\d+$', '', civ['id']).title(), voice='civilian',
             call=title(d), bio='', quote=say[0] if say else '', where=title(d), slot=iid + '/' + civ['id'],
             sex=civ.get('sex') or (civ.get('look') or {}).get('sex') or 'either',
             look={'incident': iid, 'who': 'civ:' + civ['id'], 'seed': 7})

# The fire department: the same twelve come to every fire (packages/sim/src/fireCrewLines.ts), in crew order.
FIRE_CREW = [  # name, sex, how the voice should sound, a line of theirs
    ('Fire Captain', 'm', 'A heavy man of fifty with a big gravelly bark, used to a megaphone', 'Go, go, go, go!'),
    ('First Hose', 'm', 'A man of thirty, loud and cocky, cracking under pressure', "I got it! I got it! I don't got it!"),
    ('Behind First Hose', 'f', 'A strong woman of thirty-five, bossy and straining', 'Hold it! Hold it down!'),
    ('Second Hose', 'f', 'A cheerful woman of twenty-five who shouts sorry at everyone', 'Get out of the way! Get out of the way!'),
    ('Behind Second Hose', 'm', 'A grumpy man of forty-five, fed up and wet', "I'm right behind you!"),
    ('Loose Hose', 'm', 'A big man of twenty-two, terrified, voice breaking', 'Turn it off! Turn it off!'),
    ('Wrong Bucket', 'm', 'A lanky easygoing man of thirty, out of breath, slow to realise', 'Where do we fill these?'),
    ('Other Bucket', 'f', 'A quick, high-strung woman of thirty, hopping mad', 'Hot! Hot! Hot! Hot!'),
    ('Extinguisher', 'm', 'A nasal man of forty, confused and choking', 'Pull the pin! I pulled the pin!'),
    ('Panicking Firefighter', 'm', 'A young man of twenty, hysterical, high voice, never seen a fire', "Holy shit, it's a fire!"),
    ('Axe', 'f', 'A tough woman of forty, far too excited about her axe', "I'm going in!"),
    ('Latecomer', 'm', 'A sleepy man of twenty-eight who has just run a mile', 'Hold on! My boots!'),
]
for i, (name, sex, hint, quote) in enumerate(FIRE_CREW):
    char(f'b-fire-{i}', group='bystander', name=name, voice='civilian', call='Fire department', hint=hint,
         bio='One of the twelve who come to every fire.', quote=quote, where='Any fire', slot=f'fire/{i}', sex=sex)

WALKONS = json.load(open('content/incidents/walk-ons.json'))['walkOns']
for w in WALKONS:
    say = w.get('say') or []
    char('w-' + w['id'], group='walkon', name=w.get('name') or w['id'], voice='civilian', bio=w.get('gag', ''),
         quote=say[0] if say else '', where='Any call (about 1 in %d calls)' % round(1 / w['chance']) if w.get('chance') else 'Any call',
         slot='walkon/' + w['id'], sex=w.get('sex') or 'either', look={'incident': 'walk-ons', 'who': 'walkon:' + w['id'], 'seed': 7})

SHARED = [
    ('x-suspect-yelps', 'Any suspect: shouts and yelps', 'driver', 'Short spoken yelps any suspect makes when hit, tased, cuffed or bitten (on top of your recorded grunts).'),
    ('x-suspect-chat', 'Any suspect: small talk and check-ins', 'driver', 'Answers any suspect can give when you chat, ask how they are doing, or ask about their day.'),
    ('x-suspect-answers', 'Any suspect: search and question answers', 'driver', 'What any suspect says when you ask about an item you found, their name, or where they are going.'),
    ('x-bystander-crowd', 'Any bystander: crowd lines', 'civilian', 'What any bystander shouts when guns come out, when they film, or when they see something odd.'),
]
for cid, name, voice, bio in SHARED:
    char(cid, group='shared', name=name, voice=voice, bio=bio, where='Any call', slot=None, sex='either')

# ---------- give every line to someone ----------
PERS_IDS = {p['id'] for p in personalities}


def by_json(voice, f, path):
    base = f.split('/')[-1][:-5]
    if '/incidents/' in f and base in incidents:
        d = incidents[base]
        if voice == 'driver':
            return 's-' + base
        if voice == 'civilian':
            if path and path[0] == 'civilians':
                civs = d['_civs']
                key = path[1]
                if isinstance(key, int) and key < len(civs):
                    return 'b-' + base + '-' + civs[key]['id']
                if isinstance(key, str):
                    return 'b-' + base + '-' + key
            if d['_civs']:
                return 'b-' + base + '-' + d['_civs'][0]['id']
            return 'x-bystander-crowd'
        if voice == 'dispatch':
            return 'dozer' if base == 'ride-along' else 'dispatch'
        return {'officer': 'officer', 'medic': 'medic', 'narrator': 'narrator'}.get(voice)
    if base == 'walk-ons' and path and path[0] == 'walkOns' and voice == 'civilian':
        return 'w-' + WALKONS[path[1]]['id']
    if base == 'personalities' and voice == 'driver' and path and isinstance(path[1], int):
        return 'p-' + personalities[path[1]]['id']
    if base == 'afterCall':
        return 'dale' if voice == 'civilian' else 'dispatch'
    if voice == 'driver':
        if base in ('checkins', 'continuations', 'quickReplies', 'hooks'):
            return 'x-suspect-chat'
        return 'x-suspect-answers'
    if voice == 'civilian':
        return 'x-bystander-crowd'
    return None


def by_ts(voice, f):
    if voice == 'driver':
        if 'yelps' in f:
            return 'x-suspect-yelps'
        if 'personal' in f or 'checkin' in f or 'talk' in f or 'unasked' in f:
            return 'x-suspect-chat'
        return 'x-suspect-answers'
    if voice == 'civilian':
        if 'pursuit' in f or 'spikes' in f or 'chase' in f:
            return 'radio-units'
        if 'rideAlong' in f or 'drives' in f or 'banter' in f:
            return 'dale'
        return 'x-bystander-crowd'
    if voice == 'dispatch':
        if 'firstShift' in f or 'rideAlong' in f:
            return 'dozer'
        return 'dispatch'
    return None


FALLBACK = {'officer': 'officer', 'dispatch': 'dispatch', 'medic': 'medic', 'narrator': 'narrator',
            'civilian': 'radio-units', 'driver': 'x-suspect-answers'}

# Clips the game has that the line list doesn't name yet (the newest calls' VoxCPM lines): find their text
# by working out the clip name of every string in the content and the code, the way lineKey does.
def line_key(t):
    n = re.sub(r'[^a-z0-9]+', ' ', re.sub(r"[’']", '', t.lower())).strip()
    h = 2166136261
    for ch in n:
        h = ((h ^ ord(ch)) * 16777619) & 0xffffffff
    slug = '-'.join(n.split(' ')[:6])[:40].rstrip('-') or 'line'
    return f"{slug}-{format(h, '08x')[:6]}"


listed = {l['voice'] + '/' + l['key'] for l in lines}
every = set()
for f in glob.glob('content/**/*.json', recursive=True):
    def grab(o):
        if isinstance(o, dict):
            for v in o.values():
                grab(v)
        elif isinstance(o, list):
            for v in o:
                grab(v)
        elif isinstance(o, str):
            every.add(o)
    grab(json.load(open(f)))
for f in glob.glob('packages/*/src/**/*.ts', recursive=True):
    for m in LIT.finditer(open(f).read()):
        every.add(next(g for g in m.groups() if g is not None).replace("\\'", "'"))
by_key = {line_key(t): t for t in every}
for k in sorted(clips):
    if k in listed:
        continue
    v, key = k.split('/', 1)
    text = by_key.get(key) or (' '.join(key.split('-')[:-1]).capitalize() + '…')
    lines.append({'voice': v, 'key': key, 'text': text})

def slot_card(slot):
    """Whose card a scene's speaker is on ("shoplifter/extra1", "bar-fight/otherMan")."""
    inc, _, who = slot.partition('/')
    if '#' in who:
        return 'p-' + who.split('#')[1]
    if 'unit14' in (inc, who):
        return 'unit14'
    if inc == 'walkon':
        return 'w-' + who
    if who == 'driver':
        return 's-' + inc
    return ('s-' if who.startswith('extra') else 'b-') + inc + '-' + who.replace(':', '-')


for ln in lines:
    v, n = ln['voice'], norm(ln['text'])
    # A line out of a conversation says itself who says it; two people can share one ("Okay.").
    owners = [c for c in map(slot_card, ln.get('slots') or []) if c in chars]
    if owners:
        path = clips.get(v + '/' + ln['key'])
        for who in owners:
            chars[who]['lines'].append({'t': ln['text'], 'k': v + '/' + ln['key'], 'v': v,
                                        'u': path, 'm': model_of(path) if path else 'none'})
        continue
    who = None
    for f, path in jsrc.get(n, []):
        who = by_json(v, f, path)
        if who:
            break
    if not who and n in tsrc:
        who = by_ts(v, tsrc[n][0])
    if not who and v == 'driver':
        for bit, pid in pers_bits:
            if bit in n:
                who = 'p-' + pid
                break
    if not who and v == 'civilian' and n.startswith('all units'):
        who = 'radio-units'
    who = who if who in chars else FALLBACK[v]
    path = clips.get(v + '/' + ln['key'])
    chars[who]['lines'].append({'t': ln['text'], 'k': v + '/' + ln['key'], 'v': v,
                                'u': path, 'm': model_of(path) if path else 'none'})

# How often each line is said, from a bot playing every call (tools/line-counts.ts), so each card can put
# the lines a player hears most first. Counted per person, plus a total for the shared cards.
def slot_owner(slot):
    if slot == 'officer':
        return 'officer'
    if slot in ('dispatch', 'medic'):
        return slot
    if slot.startswith('radio:'):
        return 'radio-units'
    inc, _, rest = slot.partition('/')
    pers = None
    if '#' in rest:
        rest, pers = rest.split('#')
    if inc == 'traffic-stop' and pers:
        return 'p-' + pers
    if f's-{inc}-{rest}' in chars:
        return f's-{inc}-{rest}'
    if rest == 'driver' or rest.startswith('extra'):
        return 's-' + inc
    if 'w-' + rest in chars:
        return 'w-' + rest
    return 'b-' + inc + '-' + rest


said = collections.defaultdict(collections.Counter)  # character -> line -> times
total = collections.Counter()
plays = 0
try:
    lc = json.load(open('.voices-cache/line-counts.json'))
    plays = lc['plays']
    for slot, per in lc['counts'].items():
        owner = slot_owner(slot)
        for k, n in per.items():
            said[owner][k] += n
            total[k] += n
except FileNotFoundError:
    # No fresh count here: keep the numbers the sheet already has (a new line simply has none yet).
    print('no .voices-cache/line-counts.json: keeping the counts in the old sheet; `npx tsx tools/line-counts.ts` makes fresh ones')
    old = json.load(open(OUT))
    plays = old['summary'].get('plays', 0)
    for c in old['characters']:
        for l in c['lines']:
            if l.get('n'):
                said[c['id']][l['k']] = l['n']
                if c['group'] in ('shared', 'dept'):
                    total[l['k']] = l['n']

line_by_key = {}
for c in chars.values():
    for l in c['lines']:
        line_by_key[l['k']] = l
for c in chars.values():
    own = {l['k'] for l in c['lines']}
    mine = said.get(c['id'], collections.Counter())
    for l in c['lines']:
        n = mine.get(l['k']) or (total.get(l['k']) if c['group'] in ('shared', 'dept') else 0)
        if n:
            l['n'] = n
    # Shared lines this person really says go on their card too, so it shows what they sound like.
    if c['group'] != 'shared':
        for k, n in mine.most_common():
            if k not in own and k in line_by_key and n >= 2:
                c['lines'].append(dict(line_by_key[k], n=n, shared=1))
    c['lines'].sort(key=lambda l: -l.get('n', 0))


# The officer is heard all game, so his lines are sorted into kinds to compare like with like.
def officer_kind(t):
    if t.endswith(' clear!'):
        return 'Clearing rooms'
    if t.startswith(('Unit 12', 'Dispatch,')) or 'requesting' in t:
        return 'On the radio'
    if re.match(r"(Your (license|ID) says|This car's registered|That's not what this says)", t):
        return 'Catching lies'
    if t.endswith('!'):
        return 'Shouted orders'
    if t.endswith('?'):
        return 'Questions'
    return 'Talking'


for l in chars['officer']['lines']:
    l['c'] = officer_kind(l['t'])

# Drop the people with nothing to say, and add how many share each voice.
out = [c for c in chars.values() if c['lines']]
share = collections.Counter(c['voice'] for c in out)
for c in out:
    c['kokoro'] = KOKORO[c['voice']]
    c['voiceName'] = ROLE_NAME[c['voice']]
    c['sharing'] = share[c['voice']] - 1
    m = collections.Counter(l['m'] for l in c['lines'])
    c['models'] = dict(m)
    voices = collections.Counter(l['v'] for l in c['lines'])
    if len(voices) > 1:
        c['voices'] = dict(voices)
    # Bystanders get a one-line description from their call.
    if c['group'] == 'bystander' and not c['bio']:
        inc = incidents[c['slot'].split('/')[0]]
        c['bio'] = f"At {inc.get('place') or title(inc)}." + (f" The call: {caller(inc)}." if caller(inc) else '')
    for k in [k for k, v in c.items() if v in (None, '', [])]:
        del c[k]

# Calls that use the traffic-stop personalities.
summary = {
    'plays': plays,
    'characters': len(out),
    'lines': sum(len(c['lines']) for c in out),
    'models': dict(collections.Counter(l['m'] for c in out for l in c['lines'])),
    'version': zlib.crc32(json.dumps(out, sort_keys=True).encode()) & 0xffffffff,
}
json.dump({'summary': summary, 'characters': out}, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)
print(json.dumps(summary))
groups = collections.Counter(c['group'] for c in out)
print(dict(groups))
