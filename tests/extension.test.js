// Chạy: node --test tests/   (Node ≥ 18, không cần cài gì)
const test = require('node:test')
const assert = require('node:assert/strict')
const { el, loadPage, loadBackground, flush } = require('./harness')

const ID1 = '6b01706609c3e39838033494'
const ID2 = '6adb90e597098840cffd5b40'
const SHOP = 'trudismith965'

// HTML listing giả, đúng cấu trúc Poshmark: "aggregates":{…"comments":N}, "comments":[{…}]
function listingHtml(id, comments, title = 'Cute Cat Tee | Poshmark') {
  const arr = comments.map((c, i) => ({ id: 'c' + i, comment: c.body, created_at: c.at, creator_username: c.user }))
  return `<html><head><title>${title}</title><meta property="og:title" content="${title.replace(/"/g, '&quot;')}"></head><body>
<script>window.__INITIAL_STATE__={"post":{"id":"${id}","aggregates":{"shares":3,"comments":${arr.length},"likes":2},"comments":${JSON.stringify(arr)}}};(function(){})()</script></body></html>`
}
const fetchFrom = (pages) => async (url) => {
  const id = url.match(/([0-9a-f]{24})/)[1]
  if (!(id in pages)) return { ok: false, status: 404, url, text: async () => 'not found' }
  return { ok: true, status: 200, url: 'https://poshmark.com' + url, text: async () => pages[id] }
}
const inbox = (opts) => loadPage(['msgkit.js', 'inbox.js'], opts).PFInbox._t

/* ---------------- đọc thông báo ---------------- */
test('feedComments: đọc người hỏi, câu hỏi, listing + bundle; bỏ mention, thông báo cũ, không link', () => {
  const items = [
    el({ text: 'pat4m commented "Like Sage Mist"\n\n6 hours ago', links: ['/closet/pat4m', `/listing/:post_title-${ID1}`] }),
    el({ text: 'bob commented “Do you have 3XL? It’s for my “big” brother”\n\n2 days ago', links: ['/closet/bob', `/listing/Cat-Tee-${ID2}`] }),
    el({ text: 'erin commented on their Bundle: "What size is the model wearing?"\n\n1 hour ago', links: ['/closet/erin', `/bundles/${ID2}`, '/closet/erin'] }),
    el({ text: 'zed mentioned you in a comment "look @trudi"\n\n1 hour ago', links: ['/closet/zed', `/listing/x-${ID1}`] }),
    el({ text: 'old commented "hello"\n\nJan 2', links: ['/closet/old', `/listing/x-${ID1}`] }),
    el({ text: 'kim liked your listing\n\n1 hour ago', links: ['/closet/kim', `/listing/x-${ID1}`] }),
    el({ text: 'nolink commented "hi"\n\n1 hour ago', links: ['/closet/nolink'] }),
  ]
  const r = inbox({ items }).feedComments()
  assert.equal(r.length, 3)
  assert.deepEqual({ ...r[0] }, { id: ID1, buyer: 'pat4m', text: 'Like Sage Mist', bundle: false, path: `/listing/x-${ID1}` })
  assert.equal(r[1].buyer, 'bob')
  assert.equal(r[1].text, 'Do you have 3XL? It’s for my “big” brother')
  assert.deepEqual({ ...r[2] }, { id: ID2, buyer: 'erin', text: 'What size is the model wearing?', bundle: true, path: `/bundles/${ID2}` })
})

test('sliceArray: ngoặc và dấu nháy nằm trong chuỗi không làm lệch', () => {
  const t = inbox({})
  const h = 'x"comments":[{"comment":"a ] tricky [ \\"quote\\" ]"},{"comment":"b"}],"next":[1]'
  const s = t.sliceArray(h, h.indexOf('['))
  assert.equal(JSON.parse(s).length, 2)
  assert.equal(JSON.parse(s)[0].comment, 'a ] tricky [ "quote" ]')
  assert.equal(t.sliceArray('[1,[2', 0), null) // HTML cụt → null, không treo
})

/* ---------------- đọc comment listing (không mở trang) ---------------- */
test('readListingFast: khách hỏi sau câu cuối của shop = chưa trả lời; gom theo khách', async () => {
  const pages = { [ID1]: listingHtml(ID1, [
    { user: 'amy', body: 'Size S?', at: '2026-11-28T10:00:00-08:00' },
    { user: SHOP, body: '@amy yes!', at: '2026-11-28T11:00:00-08:00' },
    { user: 'pat4m', body: 'Is this available in other color', at: '2026-11-28T20:07:53-08:00' },
    { user: 'pat4m', body: 'Like Sage Mist &amp; cream', at: '2026-11-28T20:09:39-08:00' },
  ]) }
  const t = inbox({ fetchImpl: fetchFrom(pages) })
  const r = await t.readListingFast(ID1, SHOP, [])
  assert.equal(r.length, 1)
  assert.equal(r[0].buyer, 'pat4m')
  assert.equal(r[0].text, 'Is this available in other color\nLike Sage Mist & cream')
  assert.equal(r[0].title, 'Cute Cat Tee')
  assert.match(r[0].key, new RegExp(`^c:${ID1}:pat4m:`))
})

test('readListingFast: shop đã trả lời hết → không còn mục; tên shop khác hoa/thường vẫn nhận', async () => {
  const pages = { [ID1]: listingHtml(ID1, [
    { user: 'pat4m', body: 'Like Sage Mist', at: '2026-11-28T20:09:39-08:00' },
    { user: 'TrudiSmith965', body: '@pat4m sorry, not available', at: '2026-11-29T02:18:38-08:00' },
  ]) }
  const r = await inbox({ fetchImpl: fetchFrom(pages) }).readListingFast(ID1, SHOP, [])
  assert.equal(r.length, 0)
})

test('readListingFast: thứ tự comment trong HTML lộn xộn vẫn xếp theo thời gian', async () => {
  const pages = { [ID1]: listingHtml(ID1, [
    { user: SHOP, body: '@bob yes', at: '2026-11-29T09:00:00-08:00' },
    { user: 'bob', body: 'Size L?', at: '2026-11-29T08:00:00-08:00' },
  ]) }
  const r = await inbox({ fetchImpl: fetchFrom(pages) }).readListingFast(ID1, SHOP, [])
  assert.equal(r.length, 0)
})

test('readListingFast: listing chưa có comment JSON → dùng câu trong thông báo', async () => {
  const pages = { [ID1]: listingHtml(ID1, []) }
  const feed = [{ id: ID1, buyer: 'pat4m', text: 'Like Sage Mist' }]
  const r = await inbox({ fetchImpl: fetchFrom(pages) }).readListingFast(ID1, SHOP, feed)
  assert.equal(r.length, 1)
  assert.equal(r[0].text, 'Like Sage Mist')
})

test('fetchListing: 404 / trang đăng nhập → báo lỗi (để dùng câu trong thông báo)', async () => {
  const t = inbox({ fetchImpl: fetchFrom({}) })
  await assert.rejects(() => t.fetchListing(ID2), /HTTP 404/)
  const t2 = inbox({ fetchImpl: async () => ({ ok: true, status: 200, url: 'https://poshmark.com/login?x', text: async () => '' }) })
  await assert.rejects(() => t2.fetchListing(ID2), /HTTP/)
})

/* ---------------- phân loại câu ---------------- */
test('COMPLAINT: bắt khiếu nại, không bắt câu hỏi mua hàng', () => {
  const { COMPLAINT } = inbox({})
  for (const s of ["My package hasn't moved in 6 days", 'USPS opened a search ticket', 'The shirt arrived damaged', 'wrong size sent', 'I want a refund', 'still waiting for my order'])
    assert.ok(COMPLAINT.test(s), 'phải bắt: ' + s)
  for (const s of ['Do you have this in 3XL?', 'Love this design!', 'Is this available in other color', 'How do I buy a specific size?'])
    assert.ok(!COMPLAINT.test(s), 'không được bắt: ' + s)
})

test('PROMISE: chỉ ghi việc khi câu trả lời thật sự hứa tạo listing', () => {
  const { PROMISE } = inbox({})
  for (const s of ["We'll make a listing in your size within a few hours!", 'I can create a 2XL listing for you today', "We'll set up a custom listing in Forest Green", "I'll post a new listing for you"])
    assert.ok(PROMISE.test(s), 'phải bắt: ' + s)
  for (const s of ["Feel free to make an offer on this one!", 'Pick your size on this listing and tap Buy Now', 'Thanks for the like! This one runs true to size.', 'You can bundle this one with others'])
    assert.ok(!PROMISE.test(s), 'không được bắt: ' + s)
})

test('RULES: hướng dẫn CSKH có đủ các ý bắt buộc', () => {
  const { RULES } = inbox({})
  for (const k of ['Buy Now', 'bundle', 'offer', 'bảng màu', 'Để người xử lý', '1–3 ngày', 'KHÔNG BAO GIỜ']) assert.ok(RULES.includes(k), 'thiếu: ' + k)
})

test('msgkit.checkText: chặn liên lạc/giao dịch ngoài Poshmark, cho câu bán hàng bình thường', () => {
  const ctx = loadPage(['msgkit.js'])
  const c = ctx.PFMsg.checkText
  assert.ok(c('email me at a@b.com'))
  assert.ok(c('Venmo is fine'))
  assert.ok(c('see www.shop.com'))
  assert.ok(c('find us on Instagram'))
  assert.equal(c("Yes! S–XL are available — pick your size when you tap Buy Now or Add to Bundle 🙂"), '')
  assert.equal(c('Feel free to send an offer, bundle 2+ for our bundle discount!'), '')
})

/* ---------------- báo cáo ---------------- */
test('report: đếm đúng, đổi trạng thái thì hết cần xử lý, dữ liệu rỗng không lỗi', () => {
  const ctx = loadPage(['report-lib.js'])
  const R = ctx.PFReport
  const d = {
    shop: SHOP,
    pfInbox: { lastScan: Date.now(), items: {
      a: { key: 'a', kind: 'message', buyer: 'amy', text: 'never arrived <script>alert(1)</script>', status: 'flagged', found: 1 },
      b: { key: 'b', kind: 'comment', buyer: 'bob', text: 'size?', status: 'new', found: 2 },
      c: { key: 'c', kind: 'comment', buyer: 'cy', text: 'ok', status: 'sent' },
      d: { key: 'd', kind: 'comment', buyer: 'di', text: 'x', status: 'answered' },
      e: { key: 'e', kind: 'comment', buyer: 'ed', text: 'y', status: 'handled' },
    } },
    pfTodo: [{ id: 't', what: 'Tạo listing size riêng', buyer: 'z', done: false }, { id: 'u', what: 'x', buyer: 'w', done: true }],
    pfListLast: { at: 1, ok: 1, total: 2, check: [{ title: 'A' }], failed: [] },
    pfFulfillLast: { at: 1, ok: 1, total: 2, errors: ['o1: quá 60 giây'] },
  }
  const r = R.build(d)
  assert.deepEqual({ ...r.counts }, { red: 1, todo: 1, reply: 1, check: 2 })
  // dữ liệu rỗng không được lỗi
  const empty = R.build({})
  assert.deepEqual({ ...empty.counts }, { red: 0, todo: 0, reply: 0, check: 0 })
})

/* ---------------- background ---------------- */
test('background: bấm icon mở bảng điều khiển; đã mở thì đưa lên trước, không mở cửa sổ mới', async () => {
  const bg = loadBackground({})
  bg.chrome._listeners.clicked[0]()
  await flush()
  assert.match(bg.chrome._win.url, /lister\/lister\.html$/)
  const bg2 = loadBackground({})
  let focused = null
  bg2.chrome.tabs.query = async (q) => { if (q.url) throw new Error('Invalid url pattern'); return [{ id: 7, windowId: 3, url: 'chrome-extension://ext-test/lister/lister.html' }] }
  bg2.chrome.windows.update = async (id) => { focused = id }
  bg2.chrome._listeners.clicked[0]()
  await flush()
  assert.equal(focused, 3)
  assert.equal(bg2.chrome._win, undefined)
})

test('background: số trên icon = tổng việc cần xử lý, đỏ khi có khiếu nại', async () => {
  const bg = loadBackground({})
  await bg.chrome.storage.local.set({ pfInbox: { items: { a: { key: 'a', status: 'flagged', text: 'x', buyer: 'a' }, b: { key: 'b', status: 'new', text: 'y', buyer: 'b' } } } })
  await flush()
  assert.equal(bg.chrome._badge.text, '2')
  assert.equal(bg.chrome._badge.color, '#c4161c')
  await bg.chrome.storage.local.set({ pfInbox: { items: {} } })
  await flush()
  assert.equal(bg.chrome._badge.text, '')
})

test('background: lấy đơn xong ghi pfFulfillLast + lỗi, cập nhật số trên icon (không tự ghi file)', async () => {
  const bg = loadBackground({ shop: SHOP })
  const on = bg.chrome._listeners.message[0]
  on({ type: 'pf-start', shop: SHOP, orders: [{ orderId: 'o1' }] }, { tab: { id: 5 } })
  await flush()
  on({ type: 'pf-error', orderId: 'o1', error: 'Không thấy nút Download label' }, {})
  await flush(); await flush()
  const last = bg.chrome._store.pfFulfillLast
  assert.equal(last.total, 1)
  assert.equal(last.ok, 0)
  assert.match(last.errors[0], /o1: Không thấy nút/)
  assert.ok(bg.chrome._downloads.some((d) => d.filename === `${last.folder}/orders.json` || /orders\.json$/.test(d.filename)))
  assert.ok(!bg.chrome._downloads.some((d) => /^Bao-cao\//.test(d.filename)))
  assert.equal(bg.chrome._badge.text, '1')
})

/* ---------------- cả luồng quét comment ---------------- */
test('scanCommentsFast: mục cũ đã trả lời tay tự đóng, khiếu nại đánh đỏ, câu hỏi mới vào chờ', async () => {
  const pages = {
    [ID1]: listingHtml(ID1, [
      { user: 'pat4m', body: 'Like Sage Mist', at: '2026-11-28T20:09:39-08:00' },
      { user: SHOP, body: '@pat4m sorry', at: '2026-11-29T02:18:38-08:00' },
    ]),
    [ID2]: listingHtml(ID2, [
      { user: 'amy', body: 'Ordered 2 weeks ago and it never arrived', at: '2026-11-29T01:00:00-08:00' },
      { user: 'bob', body: 'Do you have 3XL?', at: '2026-11-29T02:00:00-08:00' },
    ]),
  }
  const items = [
    el({ text: 'pat4m commented "Like Sage Mist"\n\n6 hours ago', links: ['/closet/pat4m', `/listing/x-${ID1}`] }),
    el({ text: 'amy commented "Ordered 2 weeks ago and it never arrived"\n\n2 hours ago', links: ['/closet/amy', `/listing/x-${ID2}`] }),
    el({ text: 'bob commented "Do you have 3XL?"\n\n1 hour ago', links: ['/closet/bob', `/listing/x-${ID2}`] }),
  ]
  const store = { shop: SHOP, pfInbox: { items: { old: { key: 'old', kind: 'comment', buyer: 'pat4m', text: 'Like Sage Mist', status: 'new', listingId: ID1 } } } }
  const ctx = loadPage(['msgkit.js', 'inbox.js'], { store, items, fetchImpl: fetchFrom(pages) })
  const run = { log: [], found: 0 }
  const n = await ctx.PFInbox._t.scanCommentsFast(run)
  assert.equal(n, 3)
  assert.equal(run.listings, 2)
  const box = ctx.chrome._store.pfInbox.items
  assert.equal(box.old.status, 'answered')
  const st = Object.values(box).filter((x) => x.listingId === ID2).map((x) => [x.buyer, x.status]).sort()
  assert.deepEqual(st, [['amy', 'flagged'], ['bob', 'new']])
  // quét lại lần 2: không thêm trùng
  const run2 = { log: [], found: 0 }
  await ctx.PFInbox._t.scanCommentsFast(run2)
  assert.equal(run2.found, 0)
})

test('scanCommentsFast: listing lỗi mạng → vẫn lấy câu trong thông báo, có ghi chú', async () => {
  const items = [el({ text: 'kay commented "Is the print big?"\n\n1 hour ago', links: ['/closet/kay', `/listing/x-${ID2}`] })]
  const ctx = loadPage(['msgkit.js', 'inbox.js'], { store: { shop: SHOP }, items, fetchImpl: async () => { throw new Error('network down') } })
  const run = { log: [], found: 0 }
  await ctx.PFInbox._t.scanCommentsFast(run)
  const x = Object.values(ctx.chrome._store.pfInbox.items)[0]
  assert.equal(x.buyer, 'kay')
  assert.equal(x.status, 'new')
  assert.match(x.note, /chưa kiểm tra/)
  assert.match(run.log[0], /network down/)
})

test('bundle: trang có nhiều mảng comments → chọn đúng hội thoại của bundle, gắn nhãn bundle', async () => {
  const conv = [
    { id: 'a', comment: 'What size is the model wearing? Or is it AI generated?', created_at: '2026-11-29T01:00:00-08:00', creator_username: 'erin' },
    { id: 'b', comment: '@erin Hi! The model is wearing a size L.', created_at: '2026-11-29T02:00:00-08:00', creator_username: SHOP },
    { id: 'c', comment: 'Thats good to hear! Can I get 2XL?', created_at: '2026-11-29T03:00:00-08:00', creator_username: 'erin' },
  ]
  const other = [{ id: 'z', comment: 'unrelated listing chatter', created_at: '2026-11-20T01:00:00-08:00', creator_username: 'zed' }]
  const html = `<script>window.__INITIAL_STATE__={"bundle":{"id":"${ID2}","items":[{"comments":[]},{"comments":${JSON.stringify(other)}}],"comments":${JSON.stringify(conv)}}}</script>`
  const fetchImpl = async (url) => ({ ok: true, status: 200, url: 'https://poshmark.com' + url, text: async () => (url === `/bundles/${ID2}` ? html : '') })
  const t = inbox({ fetchImpl })
  const feed = [{ id: ID2, buyer: 'erin', text: 'Thats good to hear! Can I get 2XL?', bundle: true, path: `/bundles/${ID2}` }]
  const r = await t.readListingFast(ID2, SHOP, feed)
  assert.equal(r.length, 1)
  assert.equal(r[0].text, 'Thats good to hear! Can I get 2XL?')
  assert.equal(r[0].where, 'bundle')
  assert.equal(r[0].url, `/bundles/${ID2}`)
  assert.equal(r[0].title, 'Bundle của @erin')
})

test('RULES: có hướng dẫn riêng cho comment trong bundle', () => {
  assert.match(inbox({}).RULES, /BUNDLE/)
})

test('msgkit: mọi câu mẫu đều qua bộ lọc từ cấm của Poshmark; ghép câu có tên khách + tên áo', async () => {
  const ctx = loadPage(['msgkit.js'])
  const { G, BODY, SUPPORT, CLOSE } = ctx.PFMsg._t
  const all = [...G, ...CLOSE, ...Object.values(BODY).flat(), ...Object.values(SUPPORT).flat()]
  for (const s of all) assert.equal(ctx.PFMsg.checkText(s.replace(/\{\w+\}/g, 'x')), '', 'câu mẫu dính từ cấm: ' + s)
  for (const stage of ['thanks', 'transit', 'delivered', 'complete', 'bundle']) {
    for (let i = 0; i < 25; i++) {
      const t = await ctx.PFMsg.compose(stage, { buyer: 'amy', title: 'Gildan Vintage Raven Gothic Tee Size L', size: i % 2 ? 'L' : '' })
      assert.ok(!/\{\w+\}/.test(t), 'còn chỗ trống chưa điền: ' + t)
      assert.ok(!/the your/i.test(t), 'câu lỗi ngữ pháp: ' + t)
      assert.match(t, /@amy/)
      assert.equal(ctx.PFMsg.checkText(t), '')
    }
  }
})

/* ---------------- lỗi orders.json không được ghi (30-11) ---------------- */
test('lấy đơn: thư mục ngày theo GIỜ VIỆT NAM, không theo múi giờ của trình duyệt', () => {
  const bg = loadBackground({})
  // 30-11 lúc 11:09 giờ VN = 29-11 20:09 giờ Mỹ
  assert.equal(bg.__eval("today(new Date('2026-11-30T04:09:00Z'))"), '30-11-2026')
  assert.equal(bg.__eval("today(new Date('2026-11-29T16:59:00Z'))"), '29-11-2026') // 23:59 VN
  assert.equal(bg.__eval("today(new Date('2026-11-29T17:01:00Z'))"), '30-11-2026') // 00:01 VN
})

test('lấy đơn: service worker bị tắt giữa chừng → thức dậy vẫn làm tiếp và GHI orders.json', async () => {
  const store = { shop: SHOP }
  const bg1 = loadBackground(store)
  const tabs = []
  bg1.chrome.tabs.create = async (o) => { tabs.push(o); return { id: 70 } }
  bg1.chrome._listeners.message[0]({ type: 'pf-start', shop: SHOP, orders: [{ orderId: 'o1', buyer: 'amy' }] }, { tab: { id: 5 } })
  await flush(); await flush()
  // label tải xong trong worker cũ
  let named
  bg1.chrome._listeners.determine[0]({ id: 11, url: 'https://x/label', filename: 'label.pdf' }, (o) => (named = o))
  await flush()
  assert.match(named.filename, /\/trudismith965\/o1\.pdf$/)
  bg1.chrome.downloads.search = async () => [{ filename: '/Users/x/Documents/Fullfill/30-11-2026/trudismith965/o1.pdf' }]
  await bg1.chrome._listeners.dlChanged[0]({ id: 11, state: { current: 'complete' } })
  await flush()
  assert.ok(store.pfJob, 'job phải được lưu lại')
  // … worker bị tắt (khi đang chờ nhắn cảm ơn khách). Worker mới thức dậy vì tin "pf-detail":
  const bg2 = loadBackground(store)
  bg2.chrome._listeners.message[0]({ type: 'pf-detail', detail: { orderId: 'o1', buyer: 'amy', size: 'L' } }, {})
  await flush(); await flush(); await flush()
  const json = bg2.chrome._downloads.find((d) => /orders\.json$/.test(d.filename))
  assert.ok(json, 'phải ghi orders.json')
  const data = JSON.parse(Buffer.from(json.url.split(',')[1], 'base64').toString('utf8'))
  assert.equal(data.orders[0].orderId, 'o1')
  assert.equal(data.orders[0].labelDownloaded, true)
  assert.equal(data.orders[0].size, 'L')
  assert.equal(bg2.chrome._store.pfFulfillLast.ok, 1)
})

/* ---------------- đơn bundle nhiều áo (30-11) ---------------- */
test('trang đơn: đọc đủ từng áo của đơn bundle (tên, size, giá, ảnh); bỏ bản vẽ ẩn', () => {
  const mk = (title, size, img, visible = true) => {
    const block = { innerText: `${title} $28.00 Size: ${size} @mrsevymoncada`, querySelector: (q) => (/img/.test(q) ? { src: img + '?w=100' } : null) }
    const mid = { querySelector: () => null, parentElement: block }
    const leaf = { children: [], innerText: `Size: ${size}`, getClientRects: () => (visible ? [{}] : []), parentElement: mid, querySelector: () => null }
    return leaf
  }
  const leaves = [
    mk('Christmas Nutcracker Sweatshirt Green Ballet Holiday Crewneck', 'L', 'https://x/posts/a/m_1.jpeg'),
    mk('Pastel Nutcracker Ballet Christmas Sweatshirt Sand', 'L', 'https://x/posts/b/m_2.jpeg'),
    mk('Pastel Nutcracker Ballet Christmas Sweatshirt Sand', 'L', 'https://x/posts/b/m_2.jpeg', false), // bản mobile ẩn
  ]
  const doc = { documentElement: { dataset: {} }, body: { innerText: '', appendChild() {} }, getElementById: () => null, querySelector: () => null,
    querySelectorAll: (q) => (q === 'main *' ? [{ children: [1], innerText: 'x' }, ...leaves] : []) }
  const ctx = loadPage(['msgkit.js', 'content.js'], { doc, href: 'https://poshmark.com/feed' })
  const items = ctx.scrapeItems()
  assert.equal(items.length, 2)
  assert.deepEqual({ ...items[0] }, { title: 'Christmas Nutcracker Sweatshirt Green Ballet Holiday Crewneck', size: 'L', price: 28, image: 'https://x/posts/a/m_1.jpeg' })
  assert.equal(items[1].title, 'Pastel Nutcracker Ballet Christmas Sweatshirt Sand')
})

/* ---------------- áo 2 mặt: lấy thêm ảnh mặt sau (1.4.1) ---------------- */
test('trang đơn: áo 2 mặt → imageBack = ảnh kế tiếp (mặt sau riêng) hoặc chính ảnh mockup (chung 1 ảnh); áo 1 mặt → không có', async () => {
  const id = '6ade0866046d1f498949f569'
  const base = `https://di2ponv0v5otw.cloudfront.net/posts/2026/10/25/${id}/`
  const html = (desc) => `<script type="application/ld+json">{"@type":"Product","productID":"${id}","name":"Black Tee","description":"${desc}"}</script>
"pictures":[{"path":"posts\\u002F2026\\u002F10\\u002F25\\u002F${id}\\u002Fm_6ade08784fcf261425ae4aff.jpg"},{"path":"posts\\u002F2026\\u002F10\\u002F25\\u002F${id}\\u002Fm_6ade087a441b19e480b8886c.jpg"}],"x":1`
  let page = ''
  const urls = []
  const fetchImpl = async (u) => { urls.push(u); return { ok: true, text: async () => page } }
  const doc = { documentElement: { dataset: {} }, body: { innerText: '', appendChild() {} }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }
  const ctx = loadPage(['msgkit.js', 'content.js'], { doc, href: 'https://poshmark.com/feed', fetchImpl })
  const front = base + 'm_6ade08784fcf261425ae4aff.jpg'
  // mô tả nói in mặt sau, ảnh mockup có trong listing → ảnh kế tiếp
  page = html('Big graphic on the back')
  let r = await ctx.backImageOf('Black Graphic Tee', front)
  assert.equal(urls[0], '/listing/' + id)
  assert.equal(r.sides, 2); assert.equal(r.imageBack, base + 'm_6ade087a441b19e480b8886c.jpg')
  // ảnh mockup là ảnh bìa (2 mặt chung 1 ảnh, không có trong danh sách) → chính ảnh đó
  const cover = base + 'm_6b0b2e95e912b331cd117e79.jpeg'
  r = await ctx.backImageOf('Black Graphic Tee', cover)
  assert.equal(r.sides, 2); assert.equal(r.imageBack, cover)
  // áo 1 mặt
  page = html('Soft cotton tee')
  r = await ctx.backImageOf('Black Graphic Tee', front)
  assert.equal(r.sides, undefined); assert.equal(r.imageBack, undefined)
  // không đọc được listing nhưng tên ghi 2 mặt → chính ảnh mockup
  page = '<html>lỗi</html>'
  r = await ctx.backImageOf('Front and Back Graphic Tee', front)
  assert.equal(r.imageBack, front)
  // đơn bundle: từng áo
  page = html('Big graphic on the back')
  const d = { title: 'Bundle', image: front, items: [{ title: 'A', image: front }, { title: 'B', image: '' }] }
  await ctx.addBackImages(d)
  assert.equal(d.items[0].imageBack, base + 'm_6ade087a441b19e480b8886c.jpg'); assert.equal(d.items[1].imageBack, undefined)
})

/* ---------------- orders.json bị ghi đè mất đơn cũ khi lấy thêm đơn cùng ngày (07-12) ---------------- */
test('lấy đơn: lượt 2 cùng ngày cùng shop → orders.json GỘP đơn cũ + đơn mới; đơn không tải được label KHÔNG vào orders.json', async () => {
  const store = { shop: SHOP }
  let dl = 100
  // ok = các đơn tải được label; các đơn còn lại báo lỗi
  const runOnce = async (ids, ok = ids) => {
    const bg = loadBackground(store)
    bg.chrome.downloads.search = async () => []
    const on = bg.chrome._listeners.message[0]
    on({ type: 'pf-start', shop: SHOP, orders: ids.map((id) => ({ orderId: id, buyer: 'b' + id })) }, { tab: { id: 5 } })
    await flush(); await flush()
    for (const id of ids) {
      if (ok.includes(id)) {
        const n = ++dl
        bg.chrome._listeners.determine[0]({ id: n, url: 'https://x/label', filename: 'label.pdf' }, () => {})
        await flush()
        await bg.chrome._listeners.dlChanged[0]({ id: n, state: { current: 'complete' } })
        on({ type: 'pf-detail', detail: { orderId: id, buyer: 'b' + id } }, {})
      } else on({ type: 'pf-error', orderId: id, error: 'x' }, {})
      await flush(); await flush(); await flush()
    }
    await flush()
    const json = bg.chrome._downloads.find((d) => /orders\.json$/.test(d.filename))
    return JSON.parse(Buffer.from(json.url.split(',')[1], 'base64').toString('utf8'))
  }
  const d1 = await runOnce(['o1', 'o2', 'o3', 'o4'])
  assert.equal(d1.orders.length, 4)
  const d2 = await runOnce(['o5'])
  assert.deepEqual(d2.orders.map((o) => o.orderId).sort(), ['o1', 'o2', 'o3', 'o4', 'o5'])
  // tải lại đơn đã có: không nhân đôi
  const d3 = await runOnce(['o2'])
  assert.equal(d3.orders.length, 5)
  // đơn lỗi (vd đơn cũ bị quét lại) không lọt vào orders.json
  const d4 = await runOnce(['old1', 'old2', 'o6'], ['o6'])
  assert.deepEqual(d4.orders.map((o) => o.orderId).sort(), ['o1', 'o2', 'o3', 'o4', 'o5', 'o6'])
  assert.ok(d4.orders.every((o) => o.labelDownloaded))
})
