"""Regression tests for the one-command comparison. Run with python test_compare.py."""
from contextlib import redirect_stdout
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import compare


class ReportTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory(dir=compare.HERE)
        cls.addClassCleanup(tmp.cleanup)
        cls.root = Path(tmp.name)
        compare.stage(cls.root)
        cls.tape = cls.root / 'bot.json'
        # Record the reference game's QA bot, including the state-dependent actions.
        subprocess.run(['node', '--import', 'tsx', '--input-type=module', '-e', """
            import { CATALOG } from './packages/sim/test/content.ts';
            import { createWorld, step } from './packages/sim/src/world.ts';
            import { chaosBot } from './packages/sim/src/chaos.ts';
            import { writeFileSync } from 'node:fs';
            const call = 'traffic-stop', seed = 7;
            const incident = CATALOG.incidents.find(x => x.id === call);
            const world = createWorld(CATALOG.levels[incident.level], incident, {seed, driverMode:'random'});
            const bot = chaosBot(seed), inputs = [];
            for (let i = 0; i < 5; i++) {
                const frame = bot(world, 0);
                inputs.push(structuredClone(frame));
                step(world, frame);
            }
            writeFileSync('bot.json', JSON.stringify({call, seed, inputs}));
        """], cwd=cls.root, check=True)

    def test_reject_wrong_tape(self):
        for call, seed in [('bank-heist', 7), ('traffic-stop', 1)]:
            with self.assertRaisesRegex(ValueError, 'mismatch'):
                compare.validate(self.tape.read_bytes(), call, seed)

    @unittest.skipUnless(importlib.util.find_spec('PIL'), 'Pillow required')
    def test_image_io_only(self):
        # Exercise the PNG reader with a repository asset. No gameplay comparison.
        icon = compare.ROOT / 'packages/desktop/build/icon.png'
        meta = dict(call='traffic-stop', seed=7, ticks=5,
                    inputSha256=compare.hashlib.sha256(self.tape.read_bytes()).hexdigest())
        side = dict(meta, tick=3, camera='bodycam', file=str(icon))
        manifest = self.root / 'pair.json'
        out = self.root / 'images'
        out.mkdir()
        manifest.write_text(json.dumps(dict(reference=side, candidate=side)))
        self.assertEqual(compare.pictures(manifest, meta, out)['tick'], 3)
        self.assertEqual((out / 'candidate.png').read_bytes(), icon.read_bytes())
        manifest.write_text(json.dumps(dict(reference=side, candidate=dict(side, tick=4))))
        with self.assertRaises(ValueError):
            compare.pictures(manifest, meta, out)
        (self.root / 'broken.png').write_bytes(icon.read_bytes()[:8])
        manifest.write_text(json.dumps(dict(reference=side, candidate=dict(side, file='broken.png'))))
        with self.assertRaises(OSError):
            compare.pictures(manifest, meta, out)

    def test_report(self):
        out = self.root / 'match'
        with redirect_stdout(io.StringIO()):
            self.assertEqual(compare.compare('traffic-stop', 7, self.tape, out), 0)
        report = json.loads((out / 'report.json').read_bytes())
        self.assertIsNone(report['firstDifference'])
        self.assertEqual(report['ticks'], 5)
        self.assertIn('Hybrid', (out / 'report.html').read_text())
        with self.assertRaises(FileExistsError):
            compare.compare('traffic-stop', 7, self.tape, out)

    def test_first_divergence(self):
        measure = compare.measure

        def change_candidate(command, cwd, **kwargs):
            result = measure(command, cwd, **kwargs)
            if command[-1] == 'emit-profile':
                path = cwd / 'trace/native.json'
                rows = json.loads(path.read_bytes())
                for tick in (3, 4):
                    rows[tick]['yaw'] += 0.125
                path.write_text(json.dumps(rows))
            return result

        out = self.root / 'divergent'
        with patch.object(compare, 'measure', change_candidate), redirect_stdout(io.StringIO()):
            self.assertEqual(compare.compare('traffic-stop', 7, self.tape, out), 1)
        diff = json.loads((out / 'report.json').read_bytes())['firstDifference']
        self.assertEqual(diff['tick'], 3)
        self.assertRegex(diff['detail'], r'\.yaw expected .+ got .+')


if __name__ == '__main__':
    unittest.main()
