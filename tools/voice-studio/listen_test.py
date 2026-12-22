"""Voices the bar fight test in the Lab of the running Voice Studio, one clip at a time between its own clips."""
import json, os, re, sys, time, urllib.request, wave
from pathlib import Path
import numpy as np
D = json.loads(r'''[
[1, "driver", 0.35, "Get up. Come on, get up, I barely touched you."],
[2, "otherMan", 0.35, "You broke my fucking nose!"],
[3, "driver", 0.35, "It's not broke. You're talking, aren't you?"],
[4, "bartender", 0.35, "Guys. Guys, the cop's here."],
[5, "officer", 0.35, "Okay, you. Come over here and have a seat for me. Not over there. Over here by me."],
[6, "driver", 0.35, "I'm good. I'm fine right here."],
[7, "officer", 0.35, "What happened tonight?"],
[8, "driver", 0.35, "Ask him."],
[9, "officer", 0.35, "I'm gonna talk to him in a minute. Right now I'm talking to you. Have a seat."],
[10, "driver", 0.35, "No, ask him. Ask him where he was Saturday. Go ahead. I already know, I just wanna hear him say it."],
[11, "otherMan", 2, "Oh my God. Is that what this is?"],
[12, "officer", 0.6, "Okay. Where were you Saturday?"],
[13, "otherMan", 0.35, "We went out on the lake. It was nothing. It was like four of us."],
[14, "driver", 0.35, "Five."],
[15, "otherMan", 0.35, "Five of us, okay, and nobody planned it, it was last minute, somebody's uncle had the boat and he goes, do you guys want it or not-"],
[16, "driver", 0, "You had sandwiches! I saw the picture, man! You had the big cooler, the one I bought, you had my fucking cooler, and it's full of sandwiches!"],
[17, "otherMan", 2, "That was Terry's idea."],
[18, "officer", 1, "Hey. Hey, back up. I asked you to sit down. I need you to stay over here with me while I figure this out, alright?"],
[19, "driver", 0.35, "I'm just looking at it. I wanna see if it's broke."],
[20, "otherMan", 0.35, "Don't touch it!"],
[21, "driver", 0.35, "I'm not touching it. Tilt your head up."],
[22, "otherMan", 0.35, "You're supposed to tilt it down."],
[23, "patron", 0.35, "No, he's right, it's down. You pinch it and you lean forward and you just kind of sit there, 'cause if you go back it all runs down your throat."],
[24, "driver", 0.35, "Who the hell are you? Who is she?"],
[25, "patron2", 0.35, "Can we go? You have the keys."],
[26, "patron", 0.35, "One second."],
[27, "officer", 0.6, "So nobody told him you guys were going?"],
[28, "otherMan", 2, "'Cause he gets like this."],
[29, "driver", 0.35, "Like what?"],
[30, "otherMan", 2, "I don't know. Like this. You get a few in you and you, remember Dean's? We had to leave Dean's. Everybody had to get their coats."],
[31, "driver", 0.35, "That was one time."],
[32, "bartender", 0.35, "Hey, who's writing down the stool? Is anybody writing down the stool?"],
[33, "officer", 0.35, "We'll get to the stool."],
[34, "bartender", 0.35, "'Cause the last guy told me fill out the thing online, so I'm sitting here at four in the morning, I fill out the whole thing, I hit submit, and it goes right back to the first page."],
[35, "officer", 0.35, "Okay. Sir, I hear you. Let me get these two sorted out, and then I'll come over there and I'll write down the stool."],
[36, "driver", 0.35, "I didn't touch the stool."],
[37, "bartender", 0.35, "Somebody touched it."],
[38, "patron2", 0.35, "You said one second."],
[39, "lawyer", 0.35, "Don't answer that."],
[40, "officer", 0.35, "I didn't ask him anything."],
[41, "lawyer", 0.35, "Whatever he asks you, you say, I want my lawyer, and that's me, I'm a lawyer. I've got a card. I had a card."],
[42, "driver", 0.35, "How much is that?"],
[43, "lawyer", 0.35, "I do closings. I do houses, mostly. But it's all, you know. It's all the same book."],
[44, "officer", 0.35, "Sir, sit down. Everybody just sit down for me."],
[45, "lawyer", 0.35, "I'm sitting. I am sitting."],
[46, "officer", 0.6, "Do you want him arrested?"],
[47, "otherMan", 0.35, "No. I don't know. What happens if I say yeah?"],
[48, "officer", 0.35, "Then he goes to jail tonight, and you've gotta come down and write out a statement, and then you both get a court date."],
[49, "otherMan", 0.35, "Tonight?"],
[50, "officer", 0.35, "Yeah, tonight."],
[51, "otherMan", 2, "No. No, forget it. He's supposed to open tomorrow, and if he doesn't open then I've gotta open, and I can't, like, breathe."],
[52, "driver", 0.35, "I'm not opening."],
[53, "officer", 0.35, "Okay, well, you're not driving, either. Neither one of you. You got somebody you can call?"],
[54, "otherMan", 0.35, "I'll call Terry."],
[55, "driver", 0.35, "Of course you will."],
[101, "driver", 0.7, "Aah! Aah, my stomach! Oh my God!"],
[102, "driver", 0.7, "He shot me! You see that? He shot me!"],
[103, "driver", 0.7, "Ow! What are you hitting me for? Hit him!"],
[104, "driver", 0.7, "Ah! My mouth! Okay!"],
[105, "driver", 0.7, "Aah! Aah, okay! Okay! Stop!"],
[106, "driver", 0.7, "GAAAH! Fuck! Fuck!"],
[107, "driver", 0.7, "Aah! Aah, that's in my eyes! Who does that?"],
[108, "driver", 0.7, "Get your knee off! Get off my neck, man!"],
[109, "driver", 0.7, "I'm not even fighting you!"],
[110, "driver", 0.7, "I'm going home! I'm just going home!"],
[111, "driver", 0.7, "You think that's funny? You think it's funny?"],
[112, "driver", 0.7, "Okay. Okay, that's it. I'm done."],
[113, "driver", 0.7, "I just wanted to go fishing."],
[114, "driver", 0.7, "What?"],
[115, "driver", 0.7, "No."],
[116, "driver", 0.7, "Hey, I'm talking."],
[117, "driver", 0.7, "So?"],
[118, "driver", 0.7, "Come on, man."],
[119, "driver", 0.7, "Ask him."],
[120, "driver", 0.7, "That's not what happened, that's not-"],
[121, "driver", 0.7, "Five! It was five guys!"],
[122, "driver", 0.7, "Can I talk? Can I say something?"],
[123, "driver", 0.7, "Whoa! What the fuck! Look, look, there's nothing in my hands!"],
[124, "otherMan", 0.7, "Aah! Why me? Why'd you shoot me?"],
[125, "otherMan", 0.7, "Ow! Not the nose! Not the nose!"],
[126, "otherMan", 0.7, "Hey, hey, whoa, I'm sitting! I'm sitting down!"],
[127, "otherMan", 0.7, "Aah! I'm the one who got hit!"],
[128, "otherMan", 0.7, "I can't breathe out of my nose! Hang on!"]
]''')
URL = f'http://127.0.0.1:{os.getenv("PD_PORT", "8766")}/api/'
SR = 48000
def api(name, body=None):
    q = urllib.request.Request(URL + name, data=None if body is None else json.dumps(body).encode())
    return json.loads(urllib.request.urlopen(q, timeout=90).read())
s = api('status'); out = Path(s['out']); box = out / 'listen'; box.mkdir(exist_ok=True)
cfg = {k: s['settings'][k] for k in ('steps', 'cfg') if s['settings'].get(k)}
lab = api('lab'); voices = {v['id'] for v in lab['voices']}
if len(lab['takes']) + len(D) > 200: sys.exit(f'STOP: the Lab already holds {len(lab["takes"])} takes and lists only 200.')
who = lambda w: 'officer' if w == 'officer' else 'person:s-bar-fight' if w == 'driver' else f'person:b-bar-fight-{w}'
missing = {who(l[1]) for l in D} - voices
if missing: print('NO VOICE YET, skipped:', missing, flush=True)
made = box / 'made.json'; got = json.loads(made.read_text('utf-8')) if made.exists() else {}
todo = []
for l in D:
    k = l[1] + '|' + l[3]
    if who(l[1]) not in missing and k not in got and k not in todo: todo.append(k)
for i, k in enumerate(todo, 1):  # one at a time, so his own clicks and job never wait behind a long queue
    w, text = k.split('|', 1); seen = {t['id'] for t in api('lab')['takes']}; t0 = time.time()
    api('lab', dict(ref=who(w), text=text, takes=1, kind='barfight ' + w, **cfg))
    while True:
        time.sleep(.4)
        n = [t for t in api('lab')['takes'] if t['id'] not in seen and t['text'] == text and t['ref'] == who(w)]
        if n: got[k] = n[0]['file']; made.write_text(json.dumps(got), 'utf-8'); break
        if time.time() - t0 > 240: sys.exit(f'STOP: no answer for "{text}" in 4 minutes. Is the studio paused?')
    print(f'{i}/{len(todo)} {w}: {text[:50]}', flush=True)
def load(f):
    with wave.open(str(out / f)) as w: a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768; r = w.getframerate()
    assert r == SR, r
    loud = np.flatnonzero(np.abs(a) > .008); a = a[max(0, loud[0] - 2400):loud[-1] + 3600] if len(loud) else a
    g = min(.1 / (np.sqrt((a ** 2).mean()) + 1e-6), .95 / (np.abs(a).max() + 1e-6)); return a * g
def join(rows, name):
    parts, at, marks = [], 0.0, []
    for l in rows:
        f = got.get(l[1] + '|' + l[3])
        if not f: continue
        a = load(f); parts += [np.zeros(int(l[2] * SR), np.float32), a]; at += l[2]; marks.append((l[0], round(at, 2), round(len(a) / SR, 2))); at += len(a) / SR
    x = (np.concatenate(parts) * 32767).astype(np.int16)
    with wave.open(str(box / name), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(x.tobytes())
    return marks
A = join([l for l in D if l[0] < 100], 'bar-fight-scene.wav'); B = join([l for l in D if l[0] > 100], 'bar-fight-extras.wav')
print('FILES', box, 'scene', round(sum(A[-1][1:]), 1), 's')
try:
    from faster_whisper import WhisperModel
    m = WhisperModel('base.en', device='cpu', compute_type='int8', cpu_threads=4)
except Exception as e: m = None; print(f'WORD CHECK DID NOT RUN ({type(e).__name__}): nobody listened back, so the lines below are neither right nor wrong.')
norm = lambda t: re.sub(r"[^a-z0-9' ]", '', t.lower().replace('-', ' ')).split()
T = {l[0]: l for l in D}
for n, at, secs in A + B:
    l = T[n]; h = ''
    if m:
        a = load(got[l[1] + '|' + l[3]]); a = np.interp(np.arange(0, len(a), 3), np.arange(len(a)), np.convolve(a, np.ones(3) / 3, 'same')).astype(np.float32)
        h = ' '.join(x.text.strip() for x in m.transcribe(a, language='en', condition_on_previous_text=False)[0])
    print(f'#{n} {l[1]} {secs}s {"not checked: " + l[3] if not m else "ok" if norm(h) == norm(l[3]) else "CHECK said: " + l[3] + " || heard: " + h}', flush=True)
print('DONE')
