const buildDir = process.env.POSH_BUILD_DIR || require('path').resolve(__dirname, '../../Build Tool')
// Chống trùng áo giữa các ngày (extension POD Data – pod-data-extension/background.js)
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const vm = require('vm')

const src = fs.readFileSync(path.join(buildDir, 'pod-data-extension', 'background.js'), 'utf8')
const ctx = { chrome: { runtime: { onMessage: { addListener() {} }, getURL: (p) => p }, storage: { local: { get: async () => ({}) } } }, console, Date, Math, JSON, URL, setTimeout }
vm.createContext(ctx)
vm.runInContext(src + '\n;globalThis.__t={designKeys,pickFresh,remember,normTitle}', ctx)
const { designKeys, pickFresh, remember } = ctx.__t

const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10)
const posh = (id, title, sold = 1) => ({ title, image: `https://di2ponv0v5otw.cloudfront.net/posts/2026/11/01/x/l_${id}.jpg`, sold_count: sold })

test('designKeys: cùng ảnh bìa = cùng áo (dù link Sold khác); tiêu đề ngắn chung chung không dùng làm key', () => {
  const a = designKeys(posh('6afa5697221dcb724e419f45', 'Fa La La Singing Christmas Dogs Graphic Tee'))
  assert.ok(a.includes('img:6afa5697221dcb724e419f45'))
  assert.ok(a.some((k) => k.startsWith('t:')))
  assert.ok(!designKeys({ title: 'Christmas Cat Sweatshirt' }).some((k) => k.startsWith('t:')))
  assert.ok(designKeys({ title: 'x', image: 'https://i.etsystatic.com/il_fullxfull.7189375156_i74o.jpg', listing_id: 99 }).includes('etsy:99'))
})

test('pickFresh: áo mới trước, bù bằng áo xếp sau; lặp tối đa theo ngân sách cả lượt, chỉ áo bán chạy', () => {
  const ranked = ['a', 'b', 'c', 'd', 'e', 'f'].map((x, i) => posh(x.repeat(24).slice(0, 24).replace(/[^0-9a-f]/g, 'a'), `Design ${x} unique long title words`, 3 - (i % 3)))
  // đánh dấu 3 áo đầu đã lấy hôm qua
  let seen = remember({}, ranked.slice(0, 3), '28-11-2026')
  const p = pickFresh(ranked, 3, seen, { repeatDays: 7 }, { left: 0 })
  assert.deepEqual([...p.items.map((x) => x.title[7])], ['d', 'e', 'f'])
  assert.equal(p.skippedOld, 3)
  // thiếu áo mới → lặp (budget 1), có ghi chú đổi màu
  const budget = { left: 1 }
  const p2 = pickFresh(ranked.slice(0, 4), 3, seen, { repeatDays: 7 }, budget)
  assert.equal(p2.items.length, 2)
  assert.equal(p2.items.filter((x) => x.repeat).length, 1)
  assert.match(p2.items.find((x) => x.repeat).repeat_note, /MÀU ÁO KHÁC/)
  assert.equal(budget.left, 0)
  // repeatDays = 0 → tắt chống trùng
  assert.equal(pickFresh(ranked, 3, seen, { repeatDays: 0 }, { left: 0 }).items[0].title[7], 'a')
})

test('pickFresh: áo bán 1 lần không được lặp; áo lấy quá N ngày trước coi như mới', () => {
  const it = posh('b'.repeat(24), 'Slow seller long unique title here', 1)
  const seen = remember({}, [it], '20-11-2026')
  for (const k in seen) seen[k].last = day(1)
  assert.equal(pickFresh([it], 1, seen, { repeatDays: 7 }, { left: 5 }).items.length, 0)
  for (const k in seen) seen[k].last = day(10)
  assert.equal(pickFresh([it], 1, seen, { repeatDays: 7 }, { left: 0 }).items.length, 1)
})

test('remember: gộp ngày, giữ ngày đầu, xoá mục quá 60 ngày', () => {
  const it = posh('c'.repeat(24), 'Remember me long unique title here')
  let s = remember({}, [it], '27-11-2026')
  s = remember(s, [it], '28-11-2026')
  const v = s['img:' + 'c'.repeat(24)]
  assert.equal(v.first, '27-11-2026')
  assert.deepEqual([...v.days], ['27-11-2026', '28-11-2026'])
  s.old = { last: day(70) }
  assert.ok(!('old' in remember(s, [], 'x')))
})

test('seen-seed.json: hợp lệ và có các áo 27–29/11', () => {
  const seed = JSON.parse(fs.readFileSync(path.join(buildDir, 'pod-data-extension', 'seen-seed.json'), 'utf8'))
  assert.ok(Object.keys(seed).length > 50)
  assert.ok(Object.values(seed).every((v) => v.first && v.last && Array.isArray(v.days)))
})

test('markHot: mẫu hot có mã Design, nhân thành mỗi shop của mình một dòng CSV với gợi ý mockup khác nhau', () => {
  const c2 = { chrome: ctx.chrome, console, Date, Math, JSON, URL, setTimeout }
  vm.createContext(c2)
  vm.runInContext(src + '\n;globalThis.__h={markHot,csvRows,toCsv}', c2)
  const { markHot, csvRows, toCsv } = c2.__h
  const cfg = { myShops: 'shopA\nshopB, shopC', hotSold: 5, hotConv: 8, hotMax: 2, minSold: 10 }
  const rows = [
    { rank: 1, source: 'poshmark', title: 'Hot posh', sold_count: 7 },
    { rank: 2, source: 'poshmark', title: 'Cold posh', sold_count: 2 },
    { rank: 3, source: 'etsy', title: 'Hot etsy', conversion_pct: 12, sales: 40 },
    { rank: 4, source: 'etsy', title: 'Etsy few sales', conversion_pct: 30, sales: 3 },
    { rank: 5, source: 'poshmark', title: 'Hot posh 2', sold_count: 9 },
  ]
  const hot = markHot(rows, cfg, '09-12-2026')
  // tối đa 2, Poshmark trước, bán nhiều nhất trước
  assert.deepEqual(hot.map((r) => r.design), ['D0912-05', 'D0912-01'])
  assert.ok(!rows[1].hot && !rows[2].hot && !rows[3].hot)
  const out = csvRows(rows)
  assert.equal(out.length, 5 - 2 + 2 * 3)
  const v = out.filter((r) => r.design === 'D0912-01')
  assert.deepEqual(v.map((r) => r.shop_cua_toi), ['shopA', 'shopB', 'shopC'])
  assert.deepEqual(v.map((r) => r.bien_the), ['1/3', '2/3', '3/3'])
  assert.equal(new Set(v.map((r) => r.goi_y_mockup.split(';')[0])).size, 3)
  assert.match(toCsv(out).split('\n')[0], /^.?rank,design,bien_the,shop_cua_toi,goi_y_mockup,/)
  // Etsy hot khi còn chỗ
  const r2 = rows.map((r) => ({ ...r, hot: undefined, design: undefined, variants: undefined }))
  assert.deepEqual(markHot(r2, { ...cfg, hotMax: 5 }, '09-12-2026').map((r) => r.design), ['D0912-05', 'D0912-01', 'D0912-03'])
  // ít hơn 2 shop của mình hoặc hotMax 0 → tắt
  assert.equal(markHot(r2, { ...cfg, myShops: 'shopA' }, '09-12-2026').length, 0)
  assert.equal(markHot(r2, { ...cfg, hotMax: 0 }, '09-12-2026').length, 0)
})
