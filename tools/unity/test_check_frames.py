import json
from pathlib import Path
import tempfile
import unittest
from PIL import Image, ImageDraw
from check_frames import compare


class FrameChecks(unittest.TestCase):
    def test_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            rows = []
            for i in range(1, 8):
                name = f'seed12-gun-{i:04d}'
                ref = Image.new('RGB', (320, 180), '#245670')
                ref.save(folder/(name+'.png'))
                rows.append(dict(file=name+'.png', tick=i, hash='12abc'))
                if i == 2:
                    continue
                if i == 3:
                    ImageDraw.Draw(ref).rectangle((20, 20, 39, 39), fill='white')
                if i == 4:
                    ref = ref.resize((200, 150))
                if i in (5, 6):
                    ref.save(folder/(name+'-bad.jpg'))
                    if i == 5:
                        continue
                if i == 7:
                    ref.paste('red', (0, 0, 160, 180))
                ref.save(folder/(name+'-12abc.jpg'))
            m = folder/'seed12-gun.json'
            m.write_text(json.dumps(rows))
            result = compare(m, folder, folder/'result')
            self.assertEqual([r['status'] for r in result],
                             ['pass', 'missing', 'review', 'size mismatch', 'state mismatch', 'ambiguous', 'review'])
            m.write_text(json.dumps([rows[0],rows[0]]))
            with self.assertRaises(ValueError):
                compare(m, folder, folder/'result')


if __name__ == '__main__':
    unittest.main()
