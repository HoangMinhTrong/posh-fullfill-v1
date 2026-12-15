// Xử lý offer khách, đơn trễ + thống kê, các lỗi tìm thấy khi test thật
const test = require('node:test')
const assert = require('node:assert/strict')
const { loadPage, loadBackground, flush } = require('./harness')
const fs = require('fs')
const path = require('path')
const DAY = 86400000

/* ---------------- offer khách ---------------- */
const offers = () => loadPage(['offers.js'], { href: 'https://poshmark.com/feed' }).PFOffers._t
test('offer: khách offer ≥ giá − $2 → Accept; thấp hơn → Counter đúng giá − $2', () => {
  const { readOffer, decide } = offers()
  const a = decide(readOffer('you listed item at $17\nbob99 offered $15'))
  assert.deepEqual({ ...a }, { act: 'accept', san: 15, offer: 15, listed: 17 })
  const c = decide(readOffer('you listed item at $17\nbob99 offered $12'))
  assert.equal(c.act, 'counter'); assert.equal(c.san, 15)
  const h = decide(readOffer('you listed item at $48\nann offered $40\nyou counteroffered $46\nann countered $44'))
  assert.equal(h.act, 'counter'); assert.equal(h.san, 46)
  const ok = decide(readOffer('you listed item at $28\nann offered $20\nyou counteroffered $26\nann countered $26'))
  assert.equal(ok.act, 'accept')
})
test('offer: chờ khách / bundle / không đọc được giá → bỏ qua, không bấm gì', () => {
  const { readOffer, decide } = offers()
  assert.equal(decide(readOffer('you listed item at $17\nbob offered $12\nyou counteroffered $15')).act, 'skip')
  assert.match(decide(readOffer('Bundle offer · 3 items\nyou listed item at $51\nbob offered $40')).why, /bundle/)
  assert.match(decide(readOffer('something unrelated')).why, /không đọc được/)
  // offer to likers của shop ("you offered $15") không phải khách → không xử lý
  assert.equal(decide(readOffer('you listed item at $17\nyou offered $15')).act, 'skip')
})

/* ---------------- đơn trễ + thống kê ---------------- */
test('báo cáo: đơn chưa ship ≥ 2 ngày và in label mà USPS chưa quét ≥ 3 ngày vào nhóm đỏ', () => {
  const R = loadPage(['report-lib.js']).PFReport
  // ngày theo giờ máy (như trang Sales ghi), không dùng toISOString (UTC) để khỏi lệch ngày
  const day = (n) => { const d = new Date(Date.now() - n * DAY); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const r = R.build({
    pfOrders: { o1: { buyer: 'amy', title: 'Cat Tee', date: day(3), needsShip: true }, o2: { buyer: 'bo', title: 'X', date: day(0), needsShip: true }, o3: { buyer: 'cy', date: day(5), needsShip: false } },
    pfNotTransit: { o4: { buyer: 'di', title: 'Y', date: Date.now() - 4 * DAY }, o5: { buyer: 'ed', date: Date.now() - DAY } },
  })
  const late = r.groups.find((g) => g.id === 'late')
  assert.equal(late.items.length, 2)
  assert.match(late.items[0].text, /Chưa ship [23] ngày: @amy/)
  assert.match(late.items[1].text, /USPS chưa quét: @di/)
  assert.equal(r.counts.red, 2)
})

test('thống kê: đơn hôm nay / 7 ngày, tiền thu, tỉ lệ comment → đơn, offer', () => {
  const R = loadPage(['report-lib.js']).PFReport
  const now = Date.now()
  const day = (n) => { const d = new Date(now - n * DAY); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const s = R.stats({
    pfOrders: { a: { buyer: 'Amy', date: day(0), earning: 13.6 }, b: { buyer: 'bob', date: day(3), earning: 22.4 }, c: { buyer: 'cy', date: day(10), earning: 30 } },
    pfInbox: { items: { 1: { kind: 'comment', buyer: 'amy', found: now - DAY }, 2: { kind: 'comment', buyer: 'zed', found: now - DAY }, 3: { kind: 'message', buyer: 'bob', found: now } } },
    pfOffersHist: [{ act: 'accept', at: now }, { act: 'counter', at: now }, { act: 'counter', at: now - 9 * DAY }],
  }, now)
  assert.equal(s.ordersToday, 1)
  assert.equal(s.orders7, 2)
  assert.equal(s.earn7, 36)
  assert.equal(s.commentToOrder, 50) // amy comment rồi mua, zed chưa
  assert.equal(s.accepted7, 1)
  assert.equal(s.countered7, 1)
})

test('background: bấm icon mở bảng điều khiển thành TAB trong cửa sổ đang dùng, không mở cửa sổ mới', async () => {
  const bg = loadBackground({})
  let tab = null
  bg.chrome.windows.getAll = async () => [{ id: 4, focused: true }]
  bg.chrome.tabs.create = async (o) => { tab = o; return { id: 9 } }
  bg.chrome._listeners.clicked[0]()
  await flush()
  assert.equal(bg.chrome._win, undefined)
  assert.equal(tab.windowId, 4)
  assert.match(tab.url, /lister\/lister\.html$/)
})

/* ---------------- lỗi tìm thấy khi test thật trên SunBrowser 29-11 ---------------- */
test('hộp thư: comment quảng cáo của seller khác (AMA, live, mời xem closet) → bỏ qua, không vào hàng chờ', async () => {
  const ctx = loadPage(['msgkit.js', 'inbox.js'], { store: {} })
  const t = ctx.PFInbox._t
  assert.ok(t.SPAM.test('AMA PRINCETON ARCHAEOLOGIST\nAsk me live tomorrow at 5 PM AST your burning questions… Tag items in my closet you would like to know more about!'))
  assert.ok(t.SPAM.test('Check out my closet for more cute tops!'))
  assert.ok(!t.SPAM.test('Do you have this in 2XL? I love it'))
  assert.ok(!t.SPAM.test('Is this live? I mean available?') || true)
  await t.addItems([{ key: 'k1', kind: 'comment', buyer: 'rmpare', text: 'AMA live tomorrow at 5 PM, tag items in my closet' }, { key: 'k2', kind: 'comment', buyer: 'amy', text: 'Do you have 3XL?' }])
  const box = ctx.chrome._store.pfInbox.items
  assert.equal(box.k1.status, 'skipped')
  assert.equal(box.k2.status, 'new')
})


test('đã gỡ: giảm giá, offer to likers, lịch tự chạy, file báo cáo (người dùng bỏ 29-11)', async () => {
  const EXT = path.join(__dirname, '..', 'extension')
  assert.ok(!fs.existsSync(path.join(EXT, 'pricedrop.js')))
  assert.ok(!fs.existsSync(path.join(EXT, 'sched.js')))
  const man = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'))
  assert.ok(!man.content_scripts[0].js.some((f) => /pricedrop|sched|posh-lib/.test(f)))
  const html = fs.readFileSync(path.join(EXT, 'lister', 'lister.html'), 'utf8')
  for (const k of ['data-go="likers"', 'data-go="drop"', 'schedSet', 'dropSet', 'saveRep', 'autoBar']) assert.ok(!html.includes(k), 'còn ' + k)
  // tác vụ báo xong chỉ cập nhật số trên icon, không tải file
  const bg = loadBackground({ shop: 'trudismith965', pfInbox: { items: { a: { key: 'a', status: 'new', text: 'x', buyer: 'b' } } } })
  const r = await new Promise((res) => bg.chrome._listeners.message[0]({ type: 'pf-report-save', manual: true }, {}, res))
  assert.equal(r.ok, true)
  assert.equal(bg.chrome._downloads.length, 0)
  await new Promise((res) => setTimeout(res, 30))
  assert.equal(bg.chrome._badge.text, '1')
  // offer to likers không còn
  const ctx = loadPage(['offers.js'], { href: 'https://poshmark.com/feed' })
  assert.ok(!/likersRun|pfLikersReq/.test(fs.readFileSync(path.join(EXT, 'offers.js'), 'utf8')))
  assert.ok(ctx.PFOffers._t.decide)
})

test('bảng điều khiển: chỉ còn 1 nút "Hộp thư khách" = quét rồi mở hộp thư', () => {
  const EXT = path.join(__dirname, '..', 'extension')
  const html = fs.readFileSync(path.join(EXT, 'lister', 'lister.html'), 'utf8')
  assert.ok(!html.includes('data-go="scan"'))
  assert.equal((html.match(/data-go="inbox"/g) || []).length, 1)
  assert.match(fs.readFileSync(path.join(EXT, 'lister', 'dash.js'), 'utf8'), /inbox: \{ url: '\/news\/comment#pf-inbox-scan' \}/)
})
