# Chạy: python3 -m unittest discover -s tests -p 'test_*.py'
# Kiểm thử plugin pod-mockup: bỏ áo đã làm, áo làm lại phải đổi màu, lịch sử ghi màu.
import json, os, subprocess, sys, tempfile, unittest
from pathlib import Path

BUILD_DIR = os.environ.get('POSH_BUILD_DIR', os.path.join(os.path.dirname(__file__), '..', '..', 'Build Tool'))
TOOL = os.path.join(BUILD_DIR, 'pod-mockup', 'skills', 'pod-mockup', 'scripts', 'mockup_tools.py')

def run(*args):
    out = subprocess.run([sys.executable, TOOL, *args], capture_output=True, text=True)
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout)

class T(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = tmp.name
        self.day = os.path.join(self.root, '30-11-2026')
        os.makedirs(os.path.join(self.day, 'refs'))
        Path(os.path.join(self.day, 'refs', 'a.jpg')).write_bytes(b'\xff\xd8\xff' + b'0' * 50)
        hist = [{'url': 'u-old', 'title': 'Old Cat Tee', 'day': '28-11-2026', 'images': [], 'color': 'Black', 'color_code': 'BLACK', 'design_key': 'img:aaa'}]

        items = [
            {'source': 'poshmark', 'shop': 's', 'title': 'Old Cat Tee', 'url': 'u-new-clone', 'design_key': 'img:aaa', 'image': 'x', 'ref_image': 'refs/a.jpg'},
            {'source': 'poshmark', 'shop': 's', 'title': 'Hot Dog Tee', 'url': 'u-hot', 'design_key': 'img:bbb', 'repeat': True, 'image': 'x', 'ref_image': 'refs/a.jpg'},
            {'source': 'poshmark', 'shop': 's', 'title': 'Brand New Frog Tee', 'url': 'u-frog', 'design_key': 'img:ccc', 'image': 'x', 'ref_image': 'refs/a.jpg'},
        ]
        hist.append({'url': 'u-hot-old', 'title': 'Hot Dog Tee', 'day': '27-11-2026', 'images': [], 'color': 'Sand', 'color_code': 'SAND', 'design_key': 'img:bbb'})
        Path(self.root, 'pod-mockup-history.json').write_text(json.dumps(hist))
        Path(self.day, 'data.json').write_text(json.dumps({'items': items}))

    def test_plan_bo_ao_da_lam_va_lam_lai_doi_mau(self):
        r = run('plan', '--day', self.day)
        titles = {t['title']: t for t in r['todo']}
        self.assertNotIn('Old Cat Tee', titles, 'áo đã làm (cùng ảnh bìa, link Sold khác) phải bị bỏ')
        self.assertEqual(sorted(titles['Hot Dog Tee']['avoid_colors']), ['SAND', 'Sand'])
        self.assertNotIn('avoid_colors', titles['Brand New Frog Tee'])
        self.assertEqual(r['skipped'], 1)

    def test_blank_tranh_mau_cu(self):
        a = run('blank', '--root', self.root, '--type', 'tee', '--hex', '#25282A')
        self.assertEqual(a['color_code'], 'BLACK')
        b = run('blank', '--root', self.root, '--type', 'tee', '--hex', '#25282A', '--avoid', 'Black')
        self.assertNotEqual(b['color_code'], 'BLACK')
        self.assertNotIn('BLACK', [x['color_code'] for x in b['alternatives']])
        c = run('blank', '--root', self.root, '--type', 'tee', '--hex', '#25282A', '--avoid', 'BLACK')
        self.assertNotEqual(c['color_code'], 'BLACK')

if __name__ == '__main__':
    unittest.main()
