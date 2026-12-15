// Auto follow (extension/follow.js)
const test = require('node:test')
const assert = require('node:assert/strict')
const { el, loadPage, flush } = require('./harness')

const today = () => new Date().toISOString().slice(0, 10)
// trang closet giả: nút Follow → bấm → hiện "Following"; có thể giả captcha / hộp báo giới hạn
function closetDoc({ following = false, noButton = false, limitAfterClick = false, captcha = false } = {}) {
  const st = { following, clicked: 0, limit: false }
  const vis = () => [{}]
  const btn = { innerText: 'Follow', getClientRects: vis, scrollIntoView() {}, click() { st.clicked++; if (limitAfterClick) st.limit = true; else st.following = true } }
  const sel = { innerText: 'Following', getClientRects: vis }
  const modal = { innerText: "You've reached the follow limit, try again later", getClientRects: vis }
  return {
    _st: st,
    documentElement: { dataset: {} },
    body: { appendChild() {}, scrollHeight: 0 },
    getElementById: () => null,
    createElement: () => ({ style: {} }),
    querySelector: (q) => (/captcha/.test(q) && captcha ? {} : q.startsWith('header a') ? { getAttribute: () => '/closet/trudismith965' } : null),
    querySelectorAll: (q) => {
      if (q === 'button[data-et-name="follow_user"]') return noButton || st.following ? [] : [btn]
      if (q.startsWith('.follow__dropdown__selector')) return st.following ? [sel] : []
      if (q.startsWith('[role=dialog]')) return st.limit ? [modal] : []
      return []
    },
  }
}
const page = (opts = {}) => loadPage(['follow.js'], { href: 'https://poshmark.com/closet/bob', ...opts })

test('feedUsers: lấy đúng người theo loại thông báo và trong N ngày', () => {
  const items = [
    el({ text: 'mirsplace is following you 31 mins ago', links: ['/closet/mirsplace', '/closet/mirsplace'] }),
    el({ text: 'moda911 is following you 2 days ago', links: ['/closet/moda911'] }),
    el({ text: 'oldie is following you 9 days ago', links: ['/closet/oldie'] }),
    el({ text: 'authentic77 shared your listing an hour ago', links: ['/closet/authentic77', '/listing/x-6b01706609c3e39838033494'] }),
    el({ text: 'cady liked your listing 2 hours ago', links: ['/closet/cady'] }),
  ]
  const t = loadPage(['follow.js'], { items }).PFFollow._t
  assert.deepEqual([...t.feedUsers('follow', 3)], ['mirsplace', 'moda911'])
  assert.deepEqual([...t.feedUsers('share', 3)], ['authentic77'])
  assert.deepEqual([...t.feedUsers('like', 3)], ['cady'])
  assert.ok(t.dateOk('yesterday', 1) && !t.dateOk('5 days ago', 3))
})

test('followHere: bấm Follow → thấy "Following" = đã follow', async () => {
  const doc = closetDoc()
  const r = await page({ doc }).PFFollow._t.followHere()
  assert.equal(r.r, 'followed')
  assert.equal(doc._st.clicked, 1)
})

test('followHere: đã follow sẵn thì KHÔNG bấm (bấm nữa = unfollow)', async () => {
  const doc = closetDoc({ following: true })
  const r = await page({ doc }).PFFollow._t.followHere()
  assert.equal(r.r, 'already')
  assert.equal(doc._st.clicked, 0)
})

test('followHere: Poshmark báo giới hạn / captcha → DỪNG', async () => {
  const r = await page({ doc: closetDoc({ limitAfterClick: true }) }).PFFollow._t.followHere()
  assert.equal(r.r, 'stop')
  assert.match(r.why, /giới hạn/)
  const r2 = await page({ doc: closetDoc({ captcha: true, noButton: true }) }).PFFollow._t.followHere()
  assert.equal(r2.r, 'stop')
})

test('state: sang ngày mới thì đếm lại, giữ tuỳ chọn người dùng', async () => {
  const store = { pfFollow: { opts: { perDay: 50 }, day: { date: '2020-01-01', n: 99 }, done: { a: '2020-01-01' } } }
  const s = await page({ store }).PFFollow._t.state()
  assert.equal(s.day.n, 0)
  assert.equal(s.day.date, today())
  assert.equal(s.opts.perDay, 50)
  assert.equal(s.opts.perRun, 40)
  assert.equal(s.done.a, '2020-01-01')
})

test('đi kèm community share: follow đúng người đang được share, ghi sổ, không follow lại', async () => {
  const doc = closetDoc()
  const ctx = page({ doc, session: { cs: JSON.stringify({ users: ['alice', 'bob'], idx: 1, stop: null }) } })
  await ctx.PFFollow._t.withCommunityShare()
  assert.equal(doc._st.clicked, 1)
  const s = ctx.chrome._store.pfFollow
  assert.equal(s.done.bob, today())
  assert.equal(s.day.n, 1)
  // lần 2 (đã có trong sổ) → không bấm
  const doc2 = closetDoc()
  const ctx2 = page({ doc: doc2, store: { pfFollow: s }, session: { cs: JSON.stringify({ users: ['alice', 'bob'], idx: 1 }) } })
  await ctx2.PFFollow._t.withCommunityShare()
  assert.equal(doc2._st.clicked, 0)
})

test('đi kèm community share: không follow khi đang share người khác, đã tắt tuỳ chọn, hoặc hết lượt ngày', async () => {
  const cs = (idx) => ({ cs: JSON.stringify({ users: ['alice', 'bob'], idx }) })
  const d1 = closetDoc(); await page({ doc: d1, session: cs(0) }).PFFollow._t.withCommunityShare(); assert.equal(d1._st.clicked, 0)
  const d2 = closetDoc(); await page({ doc: d2, session: cs(1), store: { pfFollow: { opts: { withShare: false } } } }).PFFollow._t.withCommunityShare(); assert.equal(d2._st.clicked, 0)
  const d3 = closetDoc(); await page({ doc: d3, session: cs(1), store: { pfFollow: { opts: { perDay: 5 }, day: { date: today(), n: 5 } } } }).PFFollow._t.withCommunityShare(); assert.equal(d3._st.clicked, 0)
  const d4 = closetDoc(); await page({ doc: d4 }).PFFollow._t.withCommunityShare(); assert.equal(d4._st.clicked, 0) // không có community share
})

test('xếp hàng follow: bỏ trùng, bỏ 2 shop mình, bỏ người đã follow, cắt theo lượt còn lại trong ngày', async () => {
  const items = ['amy', 'amy', 'danielle78999', 'bob', 'cy', 'dan', 'eve'].map((u) => el({ text: `${u} is following you 1 hour ago`, links: ['/closet/' + u] }))
  const store = { pfFollow: { opts: { perRun: 10, perDay: 5 }, day: { date: today(), n: 2 }, done: { bob: '2026-11-01' } } }
  const ctx = loadPage(['follow.js'], { items, store, href: 'https://poshmark.com/news/follow#pf-follow-run' })
  const run = { running: true, phase: 'collect', pages: ['followers'], p: 0, found: [], queue: [], i: 0, stats: { followed: 0, already: 0, err: 0 }, log: [] }
  await ctx.PFFollow._t.collectStep(run)
  const saved = ctx.chrome._store.pfFollowRun
  assert.deepEqual([...saved.queue], ['amy', 'cy', 'dan']) // còn 3 lượt hôm nay (5 - 2)
  assert.equal(saved.phase, 'follow')
  await flush()
  assert.match(ctx.location.href, /\/closet\/amy#pf-follow$/)
})

test('follow/share không còn ai mới → chuyển sang follow người like từng áo', async () => {
  const items = [el({ text: 'bob is following you 1 hour ago', links: ['/closet/bob'] })]
  const ctx = loadPage(['follow.js'], { items, store: { pfFollow: { done: { bob: '2026-11-01' } } }, href: 'https://poshmark.com/news/follow#pf-follow-run' })
  const run = { running: true, phase: 'collect', pages: ['followers'], p: 0, found: [], queue: [], i: 0, stats: { followed: 0, already: 0, err: 0 }, log: [] }
  await ctx.PFFollow._t.collectStep(run)
  assert.equal(ctx.chrome._store.pfFollowRun.phase, 'likes')
  await flush()
  assert.match(ctx.location.href, /\/closet\/[^#]*#pf-follow-likes$/)
})

// trang listing giả: nút "N like this" → popup Like có từng dòng người like + nút Follow
function listingDoc(users) {
  const vis = () => [{}]
  const rows = users.map(([u, following]) => {
    const btn = { innerText: following ? 'Following' : 'Follow', getClientRects: vis, scrollIntoView() {}, click() { btn.innerText = 'Following' } }
    const a = { getAttribute: () => '/closet/' + u }
    return { _btn: btn, querySelector: (q) => (q.startsWith('a[href') ? a : q.includes('button') ? btn : null) }
  })
  let open = false
  const count = { click() { open = true } }
  return {
    _rows: rows,
    documentElement: { dataset: {} },
    body: { appendChild() {}, scrollHeight: 0 },
    getElementById: () => null,
    createElement: () => ({ style: {} }),
    querySelector: (q) => (q === '[data-et-name="like_count"]' ? count : q === '.likes-modal-v2 .follow-list__item' ? (open ? rows[0] : null) : q.startsWith('header a') ? { getAttribute: () => '/closet/trudismith965' } : null),
    querySelectorAll: (q) => (q === '.likes-modal-v2 .follow-list__item' && open ? rows : []),
  }
}

test('likesStep: mở popup like, follow người chưa follow, bỏ shop mình / đã follow / đã có trong sổ, dừng khi đủ lượt', async () => {
  const doc = listingDoc([['amy', false], ['danielle78999', false], ['bob', true], ['cy', false], ['dan', false], ['old', false]])
  const store = { pfFollow: { opts: { perRun: 2 }, done: { old: '2026-11-01' } } }
  const ctx = loadPage(['follow.js'], { doc, store, href: 'https://poshmark.com/listing/x-1#pf-follow-likes' })
  const run = { running: true, phase: 'likes', listings: ['/listing/x-1', '/listing/y-2'], li: 0, stats: { followed: 0, already: 0, err: 0 }, log: [] }
  ctx.chrome._store.pfFollowRun = run
  await ctx.PFFollow._t.likesStep(run)
  const clicked = doc._rows.map((r, i) => [i, r._btn.innerText])
  assert.deepEqual(clicked.map((x) => x[1]), ['Following', 'Follow', 'Following', 'Following', 'Follow', 'Follow'])
  const s = ctx.chrome._store.pfFollow
  assert.equal(s.day.n, 2)
  assert.ok(s.done.amy && s.done.cy && s.done.bob && !s.done.dan)
  assert.equal(ctx.chrome._store.pfFollowRun.running, false) // đủ perRun → kết thúc
})
