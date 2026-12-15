const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { kindOf, parseP, fmtP } = require('../extension/lister/listing-rules')
const autoDir = process.env.POSH_AUTO_DIR || path.resolve(__dirname, '../../Auto fill')

test('lister: loại áo theo từ khoá trong config (giống posh.py kind_of) + đọc ô giá', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(autoDir, 'posh-data/config.json'), 'utf8')).types
  const cases = {
    'Vintage Floral Zip Hoodie': 'zip_hoodie', 'Cozy Christmas Hoodie': 'hoodie', 'Retro Long Sleeve Tee': 'long_sleeve',
    'Christmas Crewneck in Olive': 'crewneck', 'Fall Pumpkin Sweatshirt': 'sweatshirt', 'Halloween Ghost Graphic Tee': 'tee',
  }
  for (const [t, k] of Object.entries(cases)) assert.equal(kindOf(t, cfg), k, t)
  // config cũ (chưa có match) vẫn chạy luật cũ
  const old = { tee: {}, sweatshirt: {}, hoodie: {} }
  assert.equal(kindOf('Zip Hoodie', old), 'hoodie')
  assert.equal(kindOf('Christmas Crewneck in Olive', old), 'sweatshirt')
  assert.equal(kindOf('Crewneck Tee', old), 'tee')
  assert.equal(parseP('17'), 17); assert.deepEqual(parseP('$40 - 39'), [39, 40]); assert.equal(parseP(''), null); assert.equal(parseP('abc'), undefined)
  assert.equal(fmtP([39, 40]), '39-40'); assert.equal(fmtP(null), '')
  // Python cho cùng kết quả
  const py = require('child_process').execFileSync('python3', ['-c', `
import sys, json; sys.path.insert(0, 'posh-auto/scripts'); import posh
t = json.load(open('posh-data/config.json'))['types']
print(json.dumps({x: posh.kind_of(x, t) for x in ${JSON.stringify(Object.keys(cases))}}))`], { cwd: autoDir }).toString()
  assert.deepEqual(JSON.parse(py), cases)
})
