// Posh NFG – Bundle cho khách like (Seller Hub › Shoppers + My Bundles).
// Mở /shoppers/likers?action=addLikesToBundle#pf-shop-run (nút "Chạy bundle" hoặc lịch 13h chuyển tới đây).
// Sắp xếp Most Likes, lấy mọi khách like ≥ N áo, chia nhóm:
//   1. Khách MỚI (chưa từng được comment): tick cả nhóm → Add Likes To Bundle → Add Comment To Bundle (1 câu chung).
//   2. Khách CŨ: tick cả nhóm → Add Likes To Bundle (gom thêm áo mới like). Không comment lại.
//   3. Offer: mở từng bundle (My Bundles › Sell) — chưa có offer / offer đã hết hạn → gửi offer giá mua ngay giảm X%.
//      (Send Bundle Offer hàng loạt của Poshmark không nhận bundle có áo chưa chọn size, nên offer phải gửi từng bundle.)
// Xong: lưu tóm tắt vào pfBundleRun, quay về /bundles/sell#pf-bundle-done (bundles.js hiện kết quả).

;(() => {
  const RUN = 'pfShopRun'
  const SUMMARY = 'pfBundleRun'
  const OPTS = 'pfBundleOpts'
  const COMMENTED = 'pfBundleCommented' // { shop: { user: 'yyyy-mm-dd' } }
  const OLD_LEDGER = 'pfBundleDone'
  const DEF = { pct: 10, minLikes: 2 }
  const MAX = 60
  const LIKERS = '/shoppers/likers?action=addLikesToBundle'
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const pause = (a, b) => sleep(a + Math.random() * (b - a))
  const txt = (e) => (e?.innerText || e?.textContent || '').trim()
  const today = () => new Date().toISOString().slice(0, 10)
  const get = async (k, d) => (await chrome.storage.local.get(k))[k] ?? d
  const set = (k, v) => chrome.storage.local.set({ [k]: v })
  const me = () => (document.querySelector('header a[href^="/closet/"]')?.getAttribute('href') || '').split('/closet/')[1]?.split(/[/?#]/)[0] || ''
  const visible = (e) => !!e && e.getClientRects().length > 0
  async function waitFor(fn, ms = 15000, step = 300) { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(step) } return null }
  const modalText = (re) => [...document.querySelectorAll('.simple-modal, .modal, [role=dialog]')].find((m) => visible(m) && re.test(txt(m)))
  const btnIn = (root, label) => [...(root || document).querySelectorAll('button, .btn, a')].find((b) => txt(b) === label && visible(b))

  const GENERIC = [
    "Hi there! I noticed you liked a few pieces from my closet, so I bundled them up for you 🎁 Pick your sizes at checkout and keep an eye out for a special offer!",
    "Hey! Your favorites from my closet are all in one bundle now 💕 One shipping fee for everything, and I'm sending you a little discount too. Happy shopping!",
    "Hello! Thanks so much for the likes ✨ I put them together in a bundle and sent you a deal. Feel free to ask about sizing anytime!",
    "Hi! I gathered the items you liked into a bundle and sent you my best price 😊 Sizes can be chosen at checkout. Have a lovely day!",
    "Hey there! Bundling saves on shipping, so I added your likes to one bundle with an offer for you 🛍️ Any questions, just comment here!",
    "Hi! Your bundle is ready and there's a special discount waiting for you 💝 Let me know if you'd like to swap anything or need measurements!",
  ]

  function status(text, done) {
    const d = document.documentElement.dataset
    d.pfBundleStatus = text
    if (done) d.pfBundleDone = '1'
    let box = document.getElementById('pf-shop-box')
    if (!box) {
      box = document.createElement('div')
      box.id = 'pf-shop-box'
      box.style.cssText = 'position:fixed;top:80px;right:16px;z-index:2147483647;max-width:360px;background:#fff;color:#222;border:1px solid #ccc;border-radius:10px;padding:8px 12px;font:12px/1.45 -apple-system,Segoe UI,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.18);white-space:pre-wrap'
      document.body.appendChild(box)
    }
    box.textContent = '🎁 ' + text
  }

  // ---------- Likers ----------
  function rows() {
    return [...document.querySelectorAll('.my-customers__list-item')].map((r) => {
      const user = (txt(r).match(/@([\w.-]+)/) || [])[1] || ''
      // khung số hiển thị đảo ngược: số đầu trong DOM = like (♡), rồi comment, rồi số áo trong bundle
      const nums = [...r.querySelectorAll('.fd--rr > div')].map(txt).filter((x) => /^\d+$/.test(x)).map(Number)
      const box = r.closest('.ps--r.width--100') || r.parentElement
      return { user, likes: nums[0] || 0, inBundle: nums[2] || 0, el: r, cb: box?.querySelector('.my-customers__checkbox') }
    }).filter((x) => x.user)
  }
  async function sortMostLikes() {
    if (/Most Likes/i.test(txt(document.querySelector('.dropdown__selector--select-tag .filter__dropdown-menu')))) return
    document.querySelector('.dropdown__selector--select-tag .filter__dropdown-menu, .dropdown__selector--select-tag')?.click()
    await sleep(600)
    const link = document.querySelector('.dropdown__link[data-et-prop-sort_by="most_likes"]') || [...document.querySelectorAll('.dropdown__link')].find((l) => txt(l) === 'Most Likes')
    link?.click()
    await sleep(3000)
  }
  async function loadEnough(min) {
    let last = -1
    for (let i = 0; i < 20; i++) {
      const r = rows()
      if (r.length && r[r.length - 1].likes < min) break
      if (r.length === last) break
      last = r.length
      window.scrollTo(0, document.body.scrollHeight)
      await sleep(1500)
    }
    window.scrollTo(0, 0)
  }
  const isChecked = (cb) => cb && cb.children.length > 0

  async function openList(run) {
    await waitFor(() => document.querySelector('.my-customers__list-item'), 20000)
    await sleep(1500)
    await sortMostLikes()
    await loadEnough(run.opts.minLikes)
  }

  // tick 1 nhóm → Add Likes To Bundle → (comment chung)
  async function likesGroup(users, withComment, run) {
    const label = withComment ? 'khách mới' : 'khách cũ'
    const want = new Set(users)
    for (const r of rows()) {
      if (!want.has(r.user) || !r.cb || !(r.likes > r.inBundle || withComment)) continue
      if (!isChecked(r.cb)) { r.cb.click(); await pause(120, 350) }
    }
    await sleep(800)
    const picked = rows().filter((r) => want.has(r.user) && isChecked(r.cb)).map((r) => r.user)
    if (!picked.length) { run.log.push(`Nhóm ${label}: không có ai cần gom thêm áo.`); return picked }
    status(`Nhóm ${label}: Add Likes To Bundle cho ${picked.length} khách…`)
    btnIn(document, 'Add Likes To Bundle')?.click()
    let m = await waitFor(() => modalText(/Likes added to \d+ Bundle|No likes|perform another action/i), 120000, 500)
    if (!m) throw new Error('không thấy xác nhận Add Likes To Bundle')
    run.log.push(`Nhóm ${label}: tick ${picked.length} → ${(txt(m).match(/Likes added to \d+ Bundles?/i) || ['Add Likes xong'])[0]}.`)
    if (withComment) {
      try {
        await pause(800, 1500)
        const cBtn = btnIn(m, 'Add Comment To Bundle')
        if (!cBtn) throw new Error('không thấy nút Add Comment To Bundle')
        cBtn.click()
        const ta = await waitFor(() => [...document.querySelectorAll('main textarea')].find(visible), 15000)
        if (!ta) throw new Error('không thấy ô comment')
        const text = GENERIC[Math.floor(Math.random() * GENERIC.length)]
        ta.focus()
        document.execCommand('insertText', false, text)
        if (ta.value !== text) {
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, text)
          ta.dispatchEvent(new Event('input', { bubbles: true }))
        }
        await pause(700, 1400)
        const sub = await waitFor(() => { const b = btnIn(ta.closest('form') || document, 'Submit'); return b && !b.disabled ? b : null }, 8000)
        if (!sub) throw new Error('nút Submit comment chưa bấm được')
        sub.click()
        m = await waitFor(() => modalText(/Comment Added to \d+ Bundle|No comments|not been added/i), 180000, 500)
        const nC = +(txt(m).match(/Comment Added to (\d+)/i) || [])[1] || 0
        run.stats.comment += nC
        run.log.push(`Nhóm ${label}: comment chung gửi được ${nC} bundle.`)
        if (nC > 0) {
          const c = await get(COMMENTED, {})
          c[run.shop] = { ...(c[run.shop] || {}), ...Object.fromEntries(picked.map((u) => [u, today()])) }
          await set(COMMENTED, c)
        }
      } catch (e) { run.log.push(`Nhóm ${label}: comment lỗi: ${e.message}`); run.stats.err++ }
    }
    btnIn(m, 'Return to My Shoppers')?.click()
    return picked
  }

  // ---------- My Bundles › Sell: link bundle theo tên khách ----------
  async function mapBundles(users) {
    await waitFor(() => [...document.querySelectorAll('main a')].some((a) => /VIEW BUNDLE/i.test(txt(a))), 20000)
    const want = new Set(users)
    const found = () => {
      const map = {}
      for (const a of document.querySelectorAll('main .bundles__item--inner a')) {
        if (!/VIEW BUNDLE/i.test(txt(a))) continue
        const inner = a.closest('.bundles__item--inner')
        const user = txt(inner).split('\n').map((s) => s.trim()).find((s) => /^[\w.-]{3,}$/.test(s)) || ''
        const id = (a.getAttribute('href') || '').match(/^\/bundles\/([0-9a-f]{24})/)?.[1]
        if (user && id && want.has(user) && !map[user]) map[user] = id
      }
      return map
    }
    let map = found()
    for (let i = 0; i < 15 && Object.keys(map).length < want.size; i++) {
      window.scrollTo(0, document.body.scrollHeight)
      await sleep(1500)
      map = found()
    }
    return map
  }

  async function sendOffer(pct) {
    btnIn(document.querySelector('main'), 'Offer').click()
    const m = await waitFor(() => modalText(/Make an Offer/i), 10000)
    if (!m) throw new Error('không mở được hộp Offer')
    await sleep(800)
    const t = txt(m)
    // Poshmark 12-2026 ghi 'Buy Now: $34' (trước là 'Buy Now Price $34')
    const buy = Number(((t.match(/Buy Now(?:\s*Price)?\s*:?\s*\$\s*([\d,.]+)/i) || t.match(/Bundle Price\s*:?\s*\$\s*([\d,.]+)/i) || [])[1] || '').replace(/,/g, ''))
    if (!buy) throw new Error('không đọc được giá bundle')
    const offer = Math.floor(buy * (1 - pct / 100))
    const inp = m.querySelector('input[name=offer]')
    inp.focus()
    document.execCommand('selectAll', false)
    document.execCommand('insertText', false, String(offer))
    if (inp.value !== String(offer)) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, String(offer))
      inp.dispatchEvent(new Event('input', { bubbles: true }))
    }
    inp.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }))
    const earn = await waitFor(() => (m.querySelector('input[name=sellerEarnings]')?.value || '').trim(), 8000)
    if (!earn) throw new Error('Poshmark không nhận giá offer')
    await pause(600, 1200)
    btnIn(m, 'Submit').click()
    if (!(await waitFor(() => [...document.querySelectorAll('main button')].some((b) => txt(b) === 'View Offer'), 15000))) throw new Error('gửi offer không thành công')
    return { buy, offer, earn }
  }

  // ---------- điều phối ----------
  function goLikers() {
    if (location.pathname === '/shoppers/likers' && location.hash === '#pf-shop-run') location.reload()
    else location.href = LIKERS + '#pf-shop-run'
  }

  async function phase(run) {
    run.shop = run.shop || me()
    const p = location.pathname
    if (p === '/shoppers/likers' && ['plan', 'fresh', 'old'].includes(run.phase)) {
      await openList(run)
      if (run.phase === 'plan') {
        status('Đọc danh sách khách like…')
        const all = rows().filter((r) => r.likes >= run.opts.minLikes).slice(0, MAX).map((r) => r.user)
        const c = await get(COMMENTED, {})
        const old = await get(OLD_LEDGER, {})
        const known = new Set([...Object.keys(c[run.shop] || {}), ...Object.keys(old[run.shop] || {})])
        run.all = all
        run.fresh = all.filter((u) => !known.has(u))
        run.old = all.filter((u) => known.has(u))
        run.log.push(`${all.length} khách like ≥ ${run.opts.minLikes} áo: ${run.fresh.length} mới, ${run.old.length} đã comment trước đây.`)
        run.phase = run.fresh.length ? 'fresh' : 'old'
      }
      try {
        if (run.phase === 'fresh') { await likesGroup(run.fresh, true, run); run.phase = 'old' }
        else if (run.phase === 'old') { await likesGroup(run.old, false, run); run.phase = 'map' }
      } catch (e) { run.log.push(`LỖI ${e.message}`); run.stats.err++; run.phase = run.phase === 'fresh' ? 'old' : 'map' }
      run.touched = Date.now()
      await set(RUN, run)
      await pause(3000, 6000)
      if (run.phase === 'map') location.href = '/bundles/sell#pf-shop-run'
      else goLikers()
      return
    }
    if (p === '/bundles/sell' && run.phase === 'map') {
      status('Tìm bundle của từng khách để gửi offer…')
      const map = await mapBundles(run.all)
      run.queue = run.all.filter((u) => map[u]).map((u) => ({ user: u, id: map[u] }))
      const missing = run.all.filter((u) => !map[u])
      if (missing.length) run.log.push(`Không thấy bundle của: ${missing.map((u) => '@' + u).join(', ')}`)
      run.phase = 'offer'
      run.i = 0
      await set(RUN, run)
      if (!run.queue.length) return finish(run)
      location.href = `/bundles/${run.queue[0].id}#pf-shop-run`
      return
    }
    if (/^\/bundles\/[0-9a-f]{24}/.test(p) && run.phase === 'offer') {
      const q = run.queue[run.i]
      if (!q || !p.includes(q.id)) return
      status(`Offer ${run.i + 1}/${run.queue.length} @${q.user}…`)
      try {
        await waitFor(() => [...document.querySelectorAll('main button')].some((b) => /^(Offer|View Offer)$/.test(txt(b))), 20000)
        await sleep(1000)
        if ([...document.querySelectorAll('main button')].some((b) => txt(b) === 'View Offer')) run.stats.keep++
        else {
          const o = await sendOffer(run.opts.pct)
          run.stats.offer++
          run.log.push(`@${q.user}: offer $${o.offer} (mua ngay $${o.buy}, nhận ${o.earn})`)
        }
      } catch (e) { run.stats.err++; run.log.push(`@${q.user}: LỖI offer: ${e.message}`) }
      run.i++
      run.touched = Date.now()
      await set(RUN, run)
      if (run.i >= run.queue.length) return finish(run)
      await pause(3000, 7000)
      const again = await get(RUN, null)
      if (!again?.running) return status('Đã dừng.', true)
      location.href = `/bundles/${run.queue[run.i].id}#pf-shop-run`
    }
  }

  async function start(auto) {
    const opts = { ...DEF, ...(await get(OPTS, {})) }
    // khách đã được comment ở các lượt trước (bản 0.7.x ghi trong nhật ký) → vào sổ để không comment lại
    const prev = await get(RUN, null)
    const pshop = prev?.shop || me()
    if (prev?.log?.length && pshop) {
      const c = await get(COMMENTED, {})
      for (const l of prev.log) {
        const u = (l.match(/^@([\w.-]+):.*(\+ comment|đã có comment)/) || [])[1]
        if (u) c[pshop] = { ...(c[pshop] || {}), [u]: c[pshop]?.[u] || today() }
      }
      await set(COMMENTED, c)
    }
    await set(RUN, { running: true, auto, opts, phase: 'plan', all: [], fresh: [], old: [], queue: [], i: 0, started: Date.now(), touched: Date.now(), log: [], stats: { offer: 0, keep: 0, comment: 0, err: 0 } })
    await set(SUMMARY, { running: false, summary: 'Đang chạy…', started: Date.now(), log: [] })
    location.href = LIKERS + '#pf-shop-run'
  }

  async function finish(run) {
    const s = run.stats
    const summary = `Xong: ${run.fresh.length} khách mới + ${run.old.length} khách cũ — gửi offer ${s.offer}, offer còn hạn ${s.keep}, comment ${s.comment}, lỗi ${s.err}.`
    run.running = false
    await set(RUN, run)
    await set(SUMMARY, { running: false, summary, log: run.log, started: run.started })
    chrome.runtime.sendMessage({ type: 'pf-report-save' }).catch(() => {})
    status(summary)
    await sleep(1500)
    location.href = '/bundles/sell#pf-bundle-done'
  }

  let busy = false
  async function route() {
    if (busy || location.hash !== '#pf-shop-run') return
    const run = await get(RUN, null)
    if (!run?.running) return
    if (Date.now() - (run.touched || run.started) > 20 * 60000) { run.running = false; await set(RUN, run); return status('Lượt trước bị ngắt quá lâu, đã dừng.', true) }
    run.touched = Date.now()
    busy = true
    try { await phase(run) } finally { busy = false }
  }

  window.PFShoppers = { start }

  let last = ''
  setInterval(() => { if (location.href !== last) { last = location.href; route() } }, 1000)
})()
