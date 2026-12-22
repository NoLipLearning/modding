"""Voice cards and prompts: python -m unittest discover tools/voice-studio"""
import json
import re
import unittest
from pathlib import Path

import traits as T

HERE = Path(__file__).parent
DIRECTIONS = json.loads((HERE / 'voices.json').read_text(encoding='utf8'))
# Real Redo notes from Eric's first casting session (actors.json, Dec 21), typos kept.
NOTES = ['too robot', 'to robot', 'Too robot', 'needs to sound mor authoriave', 'needs to sound more black. ghetto, but caring and soothing',
         'scarier', 'too much rasp', 'idk', 'wimpy', 'nerdy', 'like a hippie', 'crazy uncle', 'young girl', 'a kid', 'robtic']


class Prompt(unittest.TestCase):
    def test_never_contains_the_note(self):
        for pid, desc in list(DIRECTIONS.items())[:40]:
            for note in NOTES:
                t, _, _ = T.note_to_traits(note, T.from_desc(desc, 'm'), 'm')
                p = T.build_prompt(t).lower()
                if " " in note.strip():  # a one-word note like "nerdy" may rightly become that word
                    self.assertNotIn(note.lower(), p, (pid, note))
                for bad in ('robot', 'robtic', 'too ', 'idk', 'mor ', 'authoriave', 'ghetto', 'needs to', 'scarier'):
                    self.assertNotIn(bad, p, (pid, note, p))

    def test_always_ends_human(self):
        for desc in DIRECTIONS.values():
            self.assertTrue(T.build_prompt(T.from_desc(desc)).endswith(T.HUMAN))

    def test_short(self):
        for desc in DIRECTIONS.values():
            self.assertLess(len(T.build_prompt(T.from_desc(desc, 'm')).split()), 60)

    def test_gender_respected(self):
        for desc in DIRECTIONS.values():
            for sex, word in (('m', r'\b(man|boy)\b'), ('f', r'\b(woman|girl)\b')):
                p = T.build_prompt(T.from_desc(desc, sex))
                self.assertRegex(p, word)
                self.assertNotRegex(p, {'m': r'\b(woman|girl|her)\b', 'f': r'\b(man|boy|his)\b'}[sex])

    def test_a_note_cannot_change_the_games_sex(self):
        t = T.from_desc('A gruff man in his fifties', 'm')
        for note in ('young girl', 'make her a woman', 'should be female'):
            self.assertEqual(T.note_to_traits(note, t, 'm')[0]['sex'], 'm')
        self.assertEqual(T.note_to_traits('young girl', t, 'either')[0]['sex'], 'f')

    def test_age(self):
        self.assertIn('teenage boy', T.build_prompt(T.from_desc('A bored teenage boy', 'm')))
        self.assertIn('woman in her sixties', T.build_prompt(T.from_desc('An elderly lady', 'f')))
        self.assertIn('young girl', T.build_prompt(dict(sex='f', age='kid')))

    def test_old_actor_without_traits(self):
        self.assertTrue(T.build_prompt({}).startswith('A man in his forties'))
        self.assertEqual(T.clean({'age': 'ancient', 'pitch': 7, 'attitude': 'scary, <b>'})['attitude'], ['scary', 'b'])


class Notes(unittest.TestCase):
    base = T.from_desc('A smug man in his forties with a smooth, booming voice', 'm')

    def note(self, n, base=None):
        return T.note_to_traits(n, base or self.base, 'm')

    def test_robot(self):
        for n in ('too robot', 'to robot', 'robotic', 'robtic', 'sounds like AI', 'Too robot.'):
            t, ch, unknown = self.note(n)
            self.assertFalse(unknown, n)
            self.assertEqual((t['texture'], t['pace'], t['expressive']), ('warm', 'conversational', True), n)
            self.assertNotEqual(t['energy'], 'calm')

    def test_scary(self):
        for n in ('scarier', 'scary', 'scarrier', 'make him scary'):
            t = self.note(n)[0]
            self.assertEqual((t['pitch'], t['texture'], t['pace']), ('low', 'gravelly', 'slow'), n)
            self.assertIn('menacing', t['attitude'])

    def test_wimpy_authoritative(self):
        t = self.note('wimpy')[0]
        self.assertEqual(t['pitch'], 'high')
        self.assertIn('hesitant', t['attitude'])
        for n in ('needs to sound mor authoriave', 'more authoritative', 'not enough authority'):
            t = self.note(n)[0]
            self.assertEqual(t['pitch'], 'low', n)
            self.assertIn('firm', t['attitude'], n)

    def test_rasp(self):
        self.assertEqual(self.note('too much rasp', dict(self.base, texture='raspy'))[0]['texture'], 'smooth')
        self.assertEqual(self.note('more raspy')[0]['texture'], 'raspy')

    def test_age_words(self):
        self.assertEqual(self.note('a kid')[0]['age'], 'kid')
        self.assertEqual(self.note('young girl')[0]['age'], 'teen')
        self.assertEqual(self.note('too old')[0]['age'], '30s')
        self.assertEqual(T.note_to_traits('a young woman', T.from_desc('', 'f'), 'f')[0]['age'], '20s')

    def test_more_words(self):
        self.assertIn('nerdy', self.note('nerdy')[0]['attitude'])
        self.assertIn('hippie', self.note('like a hippie')[0]['attitude'])
        self.assertEqual(self.note('crazy uncle')[0]['energy'], 'manic')
        self.assertIn('African American', self.note('needs to sound more black')[0]['attitude'])
        self.assertIn('guarded', self.note('neeeds to sound more like a stranger')[0]['attitude'])

    def test_unknown_changes_nothing(self):
        for n in ('idk', "i don't know", '', '?', 'meh', 'dont like it'):
            t, ch, unknown = self.note(n)
            self.assertTrue(unknown, n)
            self.assertEqual(ch, [])
            self.assertEqual(t, T.clean(self.base, 'm'))

    def test_every_real_note_is_read(self):
        for n in NOTES:
            if n != 'idk':
                self.assertFalse(self.note(n)[2], n)


class Variants(unittest.TestCase):
    def test_three_differ_but_keep_who(self):
        t = T.from_desc('A nervous young woman with a thin voice', 'f')
        v = T.variants(t)
        self.assertEqual(len(v), 3)
        self.assertEqual(len({T.build_prompt(x) for x in v}), 3)
        for x in v:
            self.assertEqual((x['sex'], x['age']), (t['sex'], t['age']))


if __name__ == '__main__':
    unittest.main()
