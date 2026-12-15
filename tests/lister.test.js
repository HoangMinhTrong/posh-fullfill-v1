const test = require('node:test')
const assert = require('node:assert/strict')
const { createReservations } = require('../extension/lister/reservations')
const { parseListings, pickPrice, twoSided, kindOf, parseP, fmtP } = require('../extension/lister/listing-rules')

test('lister: giá Hoodie lấy 1 số trong khoảng, áo 2 mặt dùng price2 (giống posh.py)', () => {
  const hoodie = { price: [39, 40], price2: [42, 43] }
  for (let i = 0; i < 50; i++) {
    const p1 = pickPrice(hoodie, { title: 'Cozy Hoodie', desc: 'front print' })
    assert.ok(Number.isInteger(p1) && p1 >= 39 && p1 <= 40, `1 mặt: ${p1}`)
    const p2 = pickPrice(hoodie, { title: 'Cozy Hoodie', desc: 'Design on the back too' })
    assert.ok(Number.isInteger(p2) && p2 >= 42 && p2 <= 43, `2 mặt: ${p2}`)
  }
  assert.equal(pickPrice({ price: 17 }, { title: 'Tee' }), 17)
  assert.equal(pickPrice({ price: 28 }, { title: 'Sweatshirt front and back' }), 28)
  assert.equal(twoSided({ title: 'Double-Sided Hoodie' }), true)
})

test('lister: chọn mẫu tự trả chỗ giữ của chính shop từ lượt cũ đã chết, giữ nguyên lượt còn sống', async () => {
  const file = {
    k1: { status: 'reserved', shop: 'trudi', run: 'dead1' },
    k2: { status: 'reserved', shop: 'trudi', run: 'alive' },
    k3: { shop: 'trudi', title: 'đã đăng', url: 'u' },
    k4: { status: 'check', shop: 'trudi', run: 'dead1' },
    k5: { status: 'reserved', shop: 'trudi', run: 'mine' },
  }
  class BC { constructor() { BC.all.push(this); this.l = [] } addEventListener(_, f) { this.l.push(f) } removeEventListener(_, f) { this.l = this.l.filter((x) => x !== f) }
    postMessage(d) { for (const o of BC.all) if (o !== this) { o.onmessage && o.onmessage({ data: d }); o.l.forEach((f) => f({ data: d })) } } }
  BC.all = []
  // một tab khác của profile đang chạy lượt 'alive'
  const other = new BC(); other.onmessage = (e) => { if (e.data.q === 'runs') other.postMessage({ run: 'alive' }) }
  const S = { shop: 'trudi', run: 'mine', running: false, items: [{ status: 'pending' }] }
  const writeOwn = async (fn) => fn(file)
  const sleep = () => new Promise((r) => setTimeout(r, 5))
  // profile khác cùng tên shop: còn mới (k6) thì giữ, quá 15 phút không gia hạn (k7) thì xoá
  const old = new Date(Date.now() - 20 * 60e3).toISOString(), fresh = new Date().toISOString()
  file.k6 = { status: 'reserved', shop: 'trudi', run: 'other', prof: 'B', at: fresh }
  file.k7 = { status: 'reserved', shop: 'trudi', run: 'other2', prof: 'B', at: old }
  file.k8 = { status: 'reserved', shop: 'trudi', run: 'dead2', prof: 'A', at: fresh }
  const PROF = Promise.resolve('A')
  const { dropDeadOwn } = createReservations({ S, writeOwn, sleep, channel: new BC(), PROF })
  assert.equal(await dropDeadOwn(), 3)
  assert.deepEqual(Object.keys(file).sort(), ['k2', 'k3', 'k4', 'k5', 'k6'])
})

test('listing cũ giữ ảnh theo thứ tự, giới hạn ba tag', () => {
  const [item] = parseListings('===== a.jpg + b.jpg =====\nTiêu đề: Tee\nMô tả:\nBlue\nTag: a,b,c,d', 'day')
  assert.equal(item.key, 'day|a.jpg+b.jpg')
  assert.deepEqual(item.tags, ['a', 'b', 'c'])
})

test('listing mới phân biệt mẫu chung, mẫu riêng và design nhiều bộ', () => {
  const items = parseListings([
    'Design: d1\nShop: shop1\nImages: a.jpg\nTitle: A',
    'Design: D1\nShop: General\nImages: b.jpg\nTitle: B',
    'Design: d2\nImages: c.jpg\nTitle: C',
    'Title: Missing images',
  ].join('\n\n'), 'day')
  assert.deepEqual(items.map(x => [x.design, x.only]), [['D1', 'shop1'], ['D1', null], [null, null]])
})

test('trang đăng listing nạp đủ script và khai báo các hàm trước khi dùng', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const vm = require('node:vm')
  const dir = path.resolve(__dirname, '../extension/lister')
  const html = fs.readFileSync(path.join(dir, 'lister.html'), 'utf8')
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1])
  const main = scripts.indexOf('lister.js')
  assert.ok(main > 0)
  const context = vm.createContext({ window: {} })
  for (const file of scripts) {
    const script = new vm.Script(fs.readFileSync(path.join(dir, file), 'utf8'), { filename: file })
    if (scripts.indexOf(file) < main) script.runInContext(context)
  }
  for (const name of ['parseListings', 'kindOf', 'pickPrice', 'createReservations', 'rnd']) {
    assert.equal(vm.runInContext('typeof ' + name, context), 'function', name)
  }
})
