"""A person's voice as a small card of traits, and the VoxCPM2 voice-design prompt built from it.

Eric's Redo notes are complaints ("too robot", "needs to sound mor authoriave"). A voice model cannot act on a
complaint: told "too robot" it only hears "robot". So a note never goes into a prompt. It is read into trait changes
with a small table (typos allowed), Eric sees the new card, and the prompt is written from the card alone: short,
positive, and always ending with natural human speech.

Pure Python, no model: tested by test_traits.py (python -m unittest discover tools/voice-studio).
"""
from __future__ import annotations

import difflib
import re

AGES = ['kid', 'teen', '20s', '30s', '40s', '50s', '60s+']
PITCHES = ['low', 'mid', 'high']
TEXTURES = ['smooth', 'raspy', 'breathy', 'nasal', 'gravelly', 'warm']
ENERGIES = ['calm', 'relaxed', 'lively', 'excited', 'manic']
PACES = ['slow', 'unhurried', 'conversational', 'quick', 'fast']
SEXES = ['m', 'f']
FIELDS = dict(age=AGES, pitch=PITCHES, texture=TEXTURES, energy=ENERGIES, pace=PACES)
DEFAULT = dict(age='40s', pitch='mid', texture='warm', energy='relaxed', pace='conversational')
# The ending every prompt has: what Eric wants most (36 of his first 50 redos said "too robot").
HUMAN = 'speaking like a real person in an everyday conversation, natural and uneven, with small breaths'

# Words of a hand-written direction (voices.json) that say something about a trait.
_AGE_WORDS = [(r'\b(kid|child|little (boy|girl)|young (boy|girl))\b', 'kid'), (r'\bteen', 'teen'),
              (r'\b(twenties|about twenty|twenty|young (man|woman)|college)\b', '20s'), (r'\bthirt', '30s'),
              (r'\b(fort|middle-aged|middle aged)', '40s'), (r'\bfift', '50s'),
              (r'\b(sixt|sevent|eight|old (man|woman|lady)|elderly|older|grandm|grandp)', '60s+')]
_TEXTURE_WORDS = [(r'gravel', 'gravelly'), (r'rasp|smoker|husky|hoarse', 'raspy'), (r'breath|whisper|airy', 'breathy'),
                  (r'nasal|whin', 'nasal'), (r'smooth|polished|silk', 'smooth'), (r'warm|soft|kind|gentle|tender', 'warm')]
_PITCH_WORDS = [(r'\b(deep|low|booming|bass)', 'low'), (r'\b(high|thin|squeak|bright|light|girlish|shrill)', 'high')]
_ENERGY_WORDS = [(r'hyper|manic|unhinged|frantic|crazy', 'manic'), (r'excit|stressed|panick|theatrical|showy', 'excited'),
                 (r'chatty|cheerful|lively|friendly|bubbly|perky', 'lively'),
                 (r'calm|mellow|laid-back|easygoing|bored|flat|sleepy|tired|dazed|serious', 'calm')]
_PACE_WORDS = [(r'very fast|rapid|tripping', 'fast'), (r'\b(fast|quick|clipped|rushed)', 'quick'),
               (r'drawl|drag|slow', 'slow'), (r'unhurried|measured|deliberate', 'unhurried')]
ATTITUDES = ['authoritative', 'smug', 'stubborn', 'nervous', 'nerdy', 'hippie', 'scary', 'menacing', 'wimpy', 'sulky',
             'friendly', 'fussy', 'guilty', 'cheerful', 'serious', 'kind', 'tired', 'grumpy', 'bossy', 'sarcastic',
             'shy', 'confident', 'dry', 'cocky', 'sweet', 'mean', 'drunk', 'stoned', 'paranoid', 'polite', 'rude',
             'flirty', 'bored', 'angry', 'scared', 'tough', 'country', 'southern', 'firm', 'commanding', 'caring']
_ROLE_WORDS = r'(police veteran|police officer|cop|broadcaster|surfer|streamer|nurse|doctor|paramedic|trucker|preacher|' \
              r'lawyer|bartender|clerk|teacher|coach|mechanic|farmer|biker|cowboy|salesman|reporter|soldier)'


def _first(text: str, table, default):
    return next((v for k, v in table if re.search(k, text)), default)


def from_desc(desc: str, sex: str = 'either', role: str = '') -> dict:
    """A starting card from a person's written direction and the game's sex (the body decides, never the words)."""
    d = (desc or '').lower()
    if sex not in SEXES:
        sex = 'f' if re.search(r'\b(woman|girl|lady|her|she|mother|mom|grandma)\b', d) else 'm'
    attitude = [w for w in ATTITUDES if re.search(rf'\b{w}', d)]
    if re.search(r'african american|\bblack\b', d):
        attitude.append('African American')
    role = role or (m[1] if (m := re.search(_ROLE_WORDS, d)) else '')
    return clean(dict(sex=sex, age=_first(d, _AGE_WORDS, '40s'), pitch=_first(d, _PITCH_WORDS, 'mid'),
                      texture=_first(d, _TEXTURE_WORDS, 'warm'), energy=_first(d, _ENERGY_WORDS, 'relaxed'),
                      pace=_first(d, _PACE_WORDS, 'conversational'), attitude=attitude[:4], role=role))


def clean(t: dict, sex: str | None = None) -> dict:
    """A card with only known values (from the page or an old file). sex: the game's body, which always wins."""
    t = dict(t or {})
    out = {k: (t.get(k) if t.get(k) in opts else DEFAULT[k]) for k, opts in FIELDS.items()}
    out['sex'] = sex if sex in SEXES else t.get('sex') if t.get('sex') in SEXES else 'm'
    att = t.get('attitude') or []
    if isinstance(att, str):
        att = re.split(r'[,;/]+', att)
    words = [re.sub(r'[^\w\s\'-]', '', str(w)).strip()[:24] for w in att]
    out['attitude'] = list(dict.fromkeys(w for w in words if w))[:5]
    out['role'] = re.sub(r'[^\w\s\'-]', '', str(t.get('role') or '')).strip()[:40]
    out['expressive'] = bool(t.get('expressive'))
    return out


def _who(t: dict) -> str:
    f = t['sex'] == 'f'
    if t['age'] == 'kid':
        return 'young girl' if f else 'young boy'
    if t['age'] == 'teen':
        return 'teenage girl' if f else 'teenage boy'
    n = {'20s': 'twenties', '30s': 'thirties', '40s': 'forties', '50s': 'fifties', '60s+': 'sixties'}[t['age']]
    return f'{"woman" if f else "man"} in {"her" if f else "his"} {n}'


def build_prompt(traits: dict, role: str = '') -> str:
    """The voice-design words for VoxCPM2: who, how the voice sounds, how they talk, and natural human speech last.
    Built from the card only, so nothing Eric typed as a complaint can reach the model."""
    t = clean(traits)
    role = clean(dict(role=role or t['role']))['role']
    att = ', '.join(t['attitude'])
    who = f'{att + " " if att else ""}{_who(t)}{", a " + role if role else ""}'
    article = 'An' if who[0].lower() in 'aeiou' else 'A'
    pitch = {'low': 'low, deep', 'mid': 'medium-pitched', 'high': 'high, light'}[t['pitch']]
    energy = {'calm': 'calm', 'relaxed': 'relaxed', 'lively': 'lively and upbeat', 'excited': 'excited and animated',
              'manic': 'wild, loud and manic'}[t['energy']]
    pace = {'slow': 'talking slowly', 'unhurried': 'unhurried', 'conversational': 'with loose, uneven conversational pacing',
            'quick': 'talking quickly', 'fast': 'talking very fast'}[t['pace']]
    extra = ', expressive and full of feeling' if t['expressive'] else ''
    return f'{article} {who} with a {pitch}, {t["texture"]} voice, {energy}{extra}, {pace}, {HUMAN}'


# ---------------------------------------------------------------------- a Redo note to card changes
def _step(opts: list, v: str, d: int) -> str:
    return opts[max(0, min(len(opts) - 1, opts.index(v) + d))]


def _natural(t):  # "too robot": the commonest note by far
    t.update(texture='warm', pace='conversational', expressive=True)
    if t['energy'] == 'calm':
        t['energy'] = 'relaxed'


def _add(t, *words):
    t['attitude'] = list(dict.fromkeys([*t['attitude'], *words]))[-5:]


def _drop(t, *words):
    t['attitude'] = [w for w in t['attitude'] if w not in words]


# Each entry: the words it answers to (a typo of one is enough), what "more" of it does, and what "too much / less /
# not" of it does (None: the same). Keys are matched whole or fuzzily, never as a piece of another word.
RULES: list[tuple[tuple[str, ...], object, object]] = [
    (('robot', 'robotic', 'robots', 'mechanical', 'monotone', 'ai', 'synthetic', 'computer', 'fake', 'flat', 'stiff', 'boring'),
     _natural, None),
    (('scary', 'scarier', 'menacing', 'creepy', 'threatening', 'intimidating', 'evil'),
     lambda t: (t.update(pitch='low', texture='gravelly', pace='slow'), _add(t, 'menacing')),
     lambda t: (t.update(pitch=_step(PITCHES, t['pitch'], 1)), _drop(t, 'menacing', 'scary'), _add(t, 'friendly'))),
    (('wimpy', 'wimp', 'timid', 'weak', 'meek', 'shy'),
     lambda t: (t.update(pitch='high', texture='breathy', energy='calm'), _add(t, 'thin', 'hesitant')),
     lambda t: (_drop(t, 'thin', 'hesitant', 'wimpy'), _add(t, 'confident'))),
    (('authoritative', 'authority', 'commanding', 'boss', 'bossy', 'firm', 'stern', 'tough', 'cop'),
     lambda t: (t.update(pitch='low', energy='calm', pace='unhurried'), _add(t, 'firm', 'steady', 'authoritative')),
     lambda t: (_drop(t, 'firm', 'steady', 'authoritative'), _add(t, 'easygoing'))),
    (('nerdy', 'nerd', 'geeky', 'geek', 'dorky'),
     lambda t: (t.update(texture='nasal', pace='quick'), _add(t, 'nerdy')), lambda t: _drop(t, 'nerdy')),
    (('hippie', 'hippy', 'stoner', 'stoned', 'mellow', 'chill'),
     lambda t: (t.update(energy='calm', pace='slow', texture='warm'), _add(t, 'mellow', 'hippie')),
     lambda t: (_drop(t, 'mellow', 'hippie', 'stoned'), t.update(pace='conversational'))),
    (('crazy', 'insane', 'unhinged', 'manic', 'hyper', 'wild'),
     lambda t: (t.update(energy='manic', pace='fast'), _add(t, 'unhinged')),
     lambda t: (t.update(energy='relaxed'), _drop(t, 'unhinged'))),
    (('raspy', 'rasp', 'raspier', 'hoarse', 'husky', 'smoker', 'gravelly', 'gravel', 'rough', 'rougher'),
     lambda t: t.update(texture='raspy'), lambda t: t.update(texture='smooth')),
    (('smooth', 'smoother', 'clear', 'clean'), lambda t: t.update(texture='smooth'), lambda t: t.update(texture='raspy')),
    (('nasal', 'nasally', 'whiny'), lambda t: t.update(texture='nasal'), lambda t: t.update(texture='warm')),
    (('breathy', 'airy', 'whispery'), lambda t: t.update(texture='breathy'), lambda t: t.update(texture='smooth')),
    (('warm', 'warmer', 'soothing', 'caring', 'kind', 'gentle', 'soft', 'softer'),
     lambda t: (t.update(texture='warm'), _add(t, 'caring')), lambda t: (_drop(t, 'caring'), _add(t, 'dry'))),
    (('deep', 'deeper', 'low', 'lower', 'bass'), lambda t: t.update(pitch=_step(PITCHES, t['pitch'], -1)),
     lambda t: t.update(pitch=_step(PITCHES, t['pitch'], 1))),
    (('high', 'higher', 'squeaky', 'shrill', 'light'), lambda t: t.update(pitch=_step(PITCHES, t['pitch'], 1)),
     lambda t: t.update(pitch=_step(PITCHES, t['pitch'], -1))),
    (('fast', 'faster', 'quick', 'quicker', 'rushed'), lambda t: t.update(pace=_step(PACES, t['pace'], 1)),
     lambda t: t.update(pace=_step(PACES, t['pace'], -1))),
    (('slow', 'slower', 'sluggish', 'draggy'), lambda t: t.update(pace=_step(PACES, t['pace'], -1)),
     lambda t: t.update(pace=_step(PACES, t['pace'], 1))),
    (('loud', 'louder', 'energetic', 'excited', 'lively', 'livelier', 'upbeat', 'happy', 'happier'),
     lambda t: t.update(energy=_step(ENERGIES, t['energy'], 1)), lambda t: t.update(energy=_step(ENERGIES, t['energy'], -1))),
    (('quiet', 'quieter', 'calm', 'calmer', 'relaxed', 'chiller'), lambda t: t.update(energy=_step(ENERGIES, t['energy'], -1)),
     lambda t: t.update(energy=_step(ENERGIES, t['energy'], 1))),
    (('angry', 'angrier', 'mad', 'aggressive', 'mean'), lambda t: (_add(t, 'angry'), t.update(energy=_step(ENERGIES, t['energy'], 1))),
     lambda t: (_drop(t, 'angry', 'mean'), t.update(energy='calm'))),
    (('stranger', 'distant', 'guarded', 'cold'), lambda t: _add(t, 'distant', 'guarded'), lambda t: (_drop(t, 'distant', 'guarded'), _add(t, 'friendly'))),
    (('black', 'african', 'ghetto', 'hood'), lambda t: _add(t, 'African American'), lambda t: _drop(t, 'African American')),
    (('southern', 'country', 'redneck', 'twang'), lambda t: _add(t, 'Southern'), lambda t: _drop(t, 'Southern', 'country')),
    (('old', 'older', 'elderly', 'mature', 'grandpa', 'grandma'), lambda t: t.update(age=_step(AGES, t['age'], 1)),
     lambda t: t.update(age=_step(AGES, t['age'], -1))),
    (('young', 'younger', 'youthful'), lambda t: t.update(age=_step(AGES, t['age'], -1) if t['age'] not in ('kid', 'teen') else t['age']),
     lambda t: t.update(age=_step(AGES, t['age'], 1))),
    (('kid', 'child', 'little', 'boy', 'girl'), None, None),  # the age and sex words: handled below
    (('teen', 'teenager', 'teenage'), None, None),
    (('man', 'male', 'guy', 'dude', 'woman', 'female', 'lady'), None, None),
]
_KEYS = {k: i for i, (ks, _, _) in enumerate(RULES) for k in ks}
_NOTHING = re.compile(r"^\s*(idk|i ?dunno|dunno|i don'?t know|not sure|unknown|\?+|meh|bad|nope|no|redo|again|wrong|"
                      r"just (bad|wrong|off)|don'?t like( it)?|not (it|right|good)|try again|something else|off)\s*[.!]*\s*$")
_LESS = re.compile(r"\b(too|to(?! (sound|be|have|make|get|go|seem)\b)|less|not|no|never|stop|isn'?t|shouldn'?t|without|tone down)\b|n't\b")


def _word(w: str) -> str | None:
    """The table key a word means, allowing a typo ("authoriave", "scarry", "robtic"); short words must be exact."""
    if w in _KEYS:
        return w
    if len(w) < 4:
        return None
    m = difflib.get_close_matches(w, list(_KEYS), n=1, cutoff=0.8 if len(w) > 5 else 0.86)
    return m[0] if m else None


def note_to_traits(note: str, traits: dict, sex: str = 'either') -> tuple[dict, list[str], bool]:
    """Eric's Redo note read as changes to the card. Returns the new card, a plain list of what changed, and
    unknown=True when nothing in the note could be read (then nothing changes: the three new tries will differ anyway).
    sex: the game's body. When it is a man or a woman, a note never changes it."""
    t = clean(traits, sex if sex in SEXES else None)
    before = dict(t)
    n = (note or '').lower().strip()
    if not n or _NOTHING.match(n):
        return t, [], True
    seen = False
    for part in re.split(r'[,;.!]|\bbut\b|\band\b|\balso\b', n):
        words = re.findall(r"[a-z']+", part)
        if not words:
            continue
        less = bool(_LESS.search(part)) and not re.search(r'\b(more|enough)\b', part)
        if re.search(r'\bcrazy\s+uncle\b', part):
            t.update(energy='manic', pace='fast', age='50s' if AGES.index(t['age']) < 4 else t['age'])
            _add(t, 'loud', 'unhinged')
            seen = True
            continue
        done: set[int] = set()
        for w in words:
            k = _word(w)
            if not k:
                continue
            i = _KEYS[k]
            if i in done:
                continue
            done.add(i)
            seen = True
            if k in ('kid', 'child', 'little'):
                t['age'] = 'kid'
            elif k in ('teen', 'teenager', 'teenage'):
                t['age'] = 'teen'
            elif k in ('boy', 'girl'):
                if sex not in SEXES:
                    t['sex'] = 'f' if k == 'girl' else 'm'
                if t['age'] not in ('kid', 'teen'):
                    t['age'] = 'teen'
            elif k in ('man', 'male', 'guy', 'dude', 'woman', 'female', 'lady'):
                if sex not in SEXES:
                    t['sex'] = 'f' if k in ('woman', 'female', 'lady') else 'm'
            else:
                more, fewer = RULES[i][1], RULES[i][2]
                (fewer if less and fewer else more)(t)
        if 'young' in words and any(_word(w) in ('woman', 'man', 'girl', 'boy', 'lady', 'guy') for w in words) and t['age'] not in ('kid', 'teen'):
            t['age'] = '20s'
    if sex in SEXES:
        t['sex'] = sex
    return t, describe_changes(before, t), not seen


def describe_changes(a: dict, b: dict) -> list[str]:
    out = []
    for k in ('sex', 'age', 'pitch', 'texture', 'energy', 'pace'):
        if a.get(k) != b.get(k):
            v = {'m': 'man', 'f': 'woman'}.get(b[k], b[k]) if k == 'sex' else b[k]
            out.append(f'{k}: {v}')
    if b.get('expressive') and not a.get('expressive'):
        out.append('more expressive')
    add = [w for w in b.get('attitude', []) if w not in a.get('attitude', [])]
    gone = [w for w in a.get('attitude', []) if w not in b.get('attitude', [])]
    if add:
        out.append('+ ' + ', '.join(add))
    if gone:
        out.append('- ' + ', '.join(gone))
    return out


def variants(traits: dict, n: int = 3) -> list[dict]:
    """Three slightly different cards for "pick 1 of 3": the card itself, a livelier one, a looser and warmer one.
    Sex and age never change."""
    t = clean(traits)
    a = dict(t, energy=_step(ENERGIES, t['energy'], 1), expressive=True)
    b = dict(t, pace=_step(PACES, t['pace'], -1) if t['pace'] != 'slow' else 'unhurried',
             texture='warm' if t['texture'] != 'warm' else 'breathy')
    return [t, a, b][:max(1, n)]
