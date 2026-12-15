// Posh NFG – Auto follow.
// 1) Lượt chạy riêng: mở /news/follow#pf-follow-run (nút "Auto follow" trên bảng điều khiển hoặc lịch).
//    Gom người từ News › Follows (follow lại người đã follow shop), News › Shares (người share listing của shop)
//    và tuỳ chọn News › Likes, trong N ngày gần đây. Không tìm được ai mới thì vào từng áo của shop, mở popup "N like this" và bấm Follow từng người like. Bỏ shop của mình + người đã follow. Mở từng closet, bấm Follow.
// 2) Đi kèm community share: khi thư viện posh-auto (PA.csTick) đang share closet của ai đó (sessionStorage 'cs'),
//    extension tự follow luôn người đó (bật/tắt trong Cài đặt).
// Giới hạn: mỗi lượt + mỗi ngày, nghỉ ngẫu nhiên như người thật, gặp captcha / "limit" thì DỪNG.
// Trạng thái cho tác vụ theo lịch: <html data-pf-follow-status> và data-pf-follow-done="1".

;(() => {
  const KEY = 'pfFollow' // { opts, done: { user: 'yyyy-mm-dd' }, day: { date, n } }
  const RUN = 'pfFollowRun' // { running, phase, queue, i, started, touched, stats, log, summary, stop }
  const DEF = { followers: true, sharers: true, likers: false, perRun: 40, perDay: 120, days: 3, withShare: true, skip: ['trudismith965', 'danielle78999'] }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const pause = (a, b) => sleep(a + Math.random() * (b - a))
  const txt = (e) => (e?.innerText || e?.textContent || '').trim()
  const get = async (k, d) => (await chrome.storage.local.get(k))[k] ?? d
  const set = (k, v) => chrome.storage.local.set({ [k]: v })
  const today = () => new Date().toISOString().slice(0, 10)
  const visible = (e) => !!e && e.getClientRects().length > 0
  const me = () => (document.querySelector('header a[href^="/closet/"]')?.getAttribute('href') || '').split('/closet/')[1]?.split(/[/?#]/)[0] || ''
  const closetOf = (p) => (p.match(/^\/closet\/([^/?#]+)/) || [])[1] || ''
  async function waitFor(fn, ms = 10000, step = 300) { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(step) } return null }

  async function state() {
    const s = await get(KEY, {})
    s.opts = { ...DEF, ...(s.opts || {}) }
    s.done ||= {}
    if (!s.day || s.day.date !== today()) s.day = { date: today(), n: 0 }
    return s
  }

  function status(text, done) {
    const d = document.documentElement.dataset
    d.pfFollowStatus = text
    if (done) d.pfFollowDone = '1'
    else delete d.pfFollowDone
    let box = document.getElementById('pf-follow-box')
    if (!box) {
      box = document.createElement('div')
      box.id = 'pf-follow-box'
      box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483646;max-width:340px;background:#fff;color:#1f1b1a;border:1px solid #ebe6e2;border-left:4px solid #8b1e3f;border-radius:12px;box-shadow:0 10px 30px rgba(31,27,26,.2);padding:10px 12px;font:13px/1.45 -apple-system,Segoe UI,sans-serif;white-space:pre-wrap'
      document.body.appendChild(box)
    }
    box.textContent = '👥 Auto follow\n' + text
  }

  // dừng khi Poshmark chặn
  const blocked = () => {
    if (/captcha/i.test(location.href) || document.querySelector('iframe[src*="captcha" i], [class*="captcha" i]')) return 'CAPTCHA'
    const m = [...document.querySelectorAll('[role=dialog], .modal, .simple-modal')].find((x) => visible(x) && /limit|too many|try again later|slow down|temporarily/i.test(txt(x)))
    return m ? 'Poshmark báo giới hạn: ' + txt(m).slice(0, 80) : ''
  }

  // ---------- trên closet: đang follow chưa, bấm Follow ----------
  const followBtn = () => [...document.querySelectorAll('button[data-et-name="follow_user"]')].find(visible)
  const isFollowing = () => [...document.querySelectorAll('.follow__dropdown__selector, [data-et-name="unfollow_user"]')].some((e) => visible(e) && /following/i.test(txt(e)))
  async function followHere() {
    const s0 = await waitFor(() => (isFollowing() ? 'already' : followBtn() ? 'can' : blocked() ? 'blocked' : ''), 12000)
    if (!s0) return { r: 'err', why: 'không thấy nút Follow' }
    if (s0 === 'blocked') return { r: 'stop', why: blocked() }
    if (s0 === 'already') return { r: 'already' }
    await pause(1200, 3500) // xem closet chút như người thật
    if (Math.random() < 0.5) { window.scrollBy(0, 300 + Math.random() * 500); await pause(800, 2000); window.scrollTo(0, 0); await pause(500, 1200) }
    const b = followBtn()
    if (!b) return isFollowing() ? { r: 'already' } : { r: 'err', why: 'nút Follow biến mất' }
    b.scrollIntoView({ block: 'center' })
    await pause(300, 900)
    b.click()
    const ok = await waitFor(() => isFollowing() || blocked(), 8000)
    const bl = blocked()
    if (bl) return { r: 'stop', why: bl }
    return ok ? { r: 'followed' } : { r: 'err', why: 'bấm rồi nhưng chưa thấy "Following"' }
  }

  // ---------- gom người từ News ----------
  const dateOk = (s, days) => {
    if (/ago|now|yesterday/i.test(s)) { const n = +(s.match(/(\d+)\s*day/) || [])[1] || (/yesterday/i.test(s) ? 1 : 0); return n <= days }
    const m = s.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})/i)
    if (!m) return true
    let d = new Date(`${m[1]} ${m[2]}, ${new Date().getFullYear()}`)
    if (d > Date.now() + 86400000) d = new Date(`${m[1]} ${m[2]}, ${new Date().getFullYear() - 1}`)
    return Date.now() - d.getTime() <= (days + 1) * 86400000
  }
  const PATTERN = { follow: /is following you/i, share: /shared your listing/i, like: /liked your listing/i }
  function feedUsers(kind, days) {
    const out = []
    for (const it of document.querySelectorAll('.news-feed__item')) {
      const t = txt(it)
      if (!PATTERN[kind].test(t) || !dateOk(t, days)) continue
      const u = closetOf(it.querySelector('a[href^="/closet/"]')?.getAttribute('href') || '')
      if (u) out.push(u)
    }
    return out
  }
  async function loadFeed(days) {
    await waitFor(() => document.querySelector('.news-feed__item'), 15000)
    let n = 0
    for (let i = 0; i < 5; i++) {
      const items = document.querySelectorAll('.news-feed__item')
      if (items.length === n || !dateOk(txt(items[items.length - 1]), days)) break
      n = items.length
      window.scrollTo(0, document.body.scrollHeight)
      await pause(1000, 1800)
    }
  }

  const PAGES = [['followers', '/news/follow', 'follow'], ['sharers', '/news/share', 'share'], ['likers', '/news/like', 'like']]

  async function start() {
    const cur = await get(RUN, null)
    if (cur?.running && ['follow', 'likes'].includes(cur.phase) && Date.now() - (cur.touched || cur.started) < 15 * 60000) return status('Đang chạy rồi.')
    const s = await state()
    const pages = PAGES.filter(([k]) => s.opts[k])
    if (!pages.length) return finish('Chưa bật nguồn nào (Cài đặt › Auto follow).')
    const run = { running: true, phase: 'collect', pages: pages.map((p) => p[0]), p: 0, found: [], queue: [], i: 0, started: Date.now(), touched: Date.now(), stats: { followed: 0, already: 0, err: 0 }, log: [] }
    await set(RUN, run)
    // đang đứng đúng trang đầu thì đọc luôn (đổi URL y hệt sẽ không tải lại trang)
    if (location.pathname === pages[0][1]) return collectStep(run)
    go(pages[0][1] + '#pf-follow-run')
  }
  const go = (u) => { location.href = u }

  async function collectStep(run) {
    const s = await state()
    const [k, path, kind] = PAGES.find((p) => p[0] === run.pages[run.p])
    if (location.pathname !== path) return go(path + '#pf-follow-run')
    status(`Đang đọc ${path}…`)
    await loadFeed(s.opts.days)
    const users = feedUsers(kind, s.opts.days)
    run.found.push(...users)
    run.log.push(`${k}: ${new Set(users).size} người trong ${s.opts.days} ngày`)
    run.p++
    run.touched = Date.now()
    if (run.p < run.pages.length) {
      await set(RUN, run)
      await pause(1500, 3000)
      return go(PAGES.find((p) => p[0] === run.pages[run.p])[1] + '#pf-follow-run')
    }
    // xếp hàng: bỏ trùng, bỏ shop mình, bỏ người đã follow
    const mine = new Set([me(), ...s.opts.skip].filter(Boolean).map((x) => x.toLowerCase()))
    const room = Math.max(0, Math.min(s.opts.perRun, s.opts.perDay - s.day.n))
    run.queue = [...new Set(run.found)].filter((u) => !mine.has(u.toLowerCase()) && !s.done[u.toLowerCase()]).slice(0, room)
    // không có ai mới từ follow/share → vào từng áo của shop, follow người like ngay trong popup "N like this"
    if (!run.queue.length && room) {
      run.phase = 'likes'
      run.log.push('Không có ai mới → follow người like từng áo')
      await set(RUN, run)
      await pause(1500, 3000)
      return go(`/closet/${me()}#pf-follow-likes`)
    }
    run.log.push(`Cần follow: ${run.queue.length} (còn ${s.opts.perDay - s.day.n}/${s.opts.perDay} lượt hôm nay)`)
    run.phase = 'follow'
    await set(RUN, run)
    if (!run.queue.length) return finish(room ? 'Không có ai mới để follow.' : `Hôm nay đã follow đủ ${s.opts.perDay}.`)
    status(`${run.queue.length} người cần follow. Bắt đầu…`)
    await pause(1500, 3000)
    go(`/closet/${run.queue[0]}#pf-follow`)
  }

  async function followStep(run) {
    const u = run.queue[run.i]
    if (!u || closetOf(location.pathname).toLowerCase() !== u.toLowerCase()) return
    status(`${run.i + 1}/${run.queue.length} @${u}…`)
    const r = await followHere()
    const s = await state()
    if (r.r === 'followed') { run.stats.followed++; s.done[u.toLowerCase()] = today(); s.day.n++ }
    else if (r.r === 'already') { run.stats.already++; s.done[u.toLowerCase()] = s.done[u.toLowerCase()] || today() }
    else if (r.r === 'err') { run.stats.err++; run.log.push(`@${u}: ${r.why}`) }
    await set(KEY, s)
    run.i++
    run.touched = Date.now()
    if (r.r === 'stop') { run.stop = r.why; await set(RUN, run); return finish() }
    if (run.stats.err >= 5 && run.stats.err > run.stats.followed) { run.stop = 'lỗi liên tiếp nhiều, dừng để kiểm tra'; await set(RUN, run); return finish() }
    await set(RUN, run)
    if (run.i >= run.queue.length || s.day.n >= s.opts.perDay) return finish()
    // nhịp người thật: 4–10 s, thỉnh thoảng nghỉ dài
    await pause(4000, 10000)
    if (run.i % 10 === 0) { status(`Nghỉ chút… (${run.i}/${run.queue.length})`); await pause(20000, 45000) }
    const again = await get(RUN, null)
    if (!again?.running) return status('Đã dừng.', true)
    go(`/closet/${run.queue[run.i]}#pf-follow`)
  }

  // ---------- người like từng áo (popup "N like this" trên trang listing) ----------
  async function likesList(run) {
    status('Đang lấy danh sách áo của shop…')
    await waitFor(() => document.querySelector('a[href^="/listing/"]'), 15000)
    for (let i = 0; i < 2; i++) { window.scrollTo(0, document.body.scrollHeight); await pause(1200, 2000) }
    // shortcut: chỉ ~3 trang closet đầu (áo mới nhất), áo cũ hơn bỏ qua
    run.listings = [...new Set([...document.querySelectorAll('a[href^="/listing/"]')].map((a) => a.getAttribute('href').split(/[?#]/)[0]))]
    run.li = 0
    run.touched = Date.now()
    await set(RUN, run)
    if (!run.listings.length) return finish('Không có ai mới để follow (không đọc được áo trong closet).')
    go(run.listings[0] + '#pf-follow-likes')
  }

  async function likesStep(run) {
    const s = await state()
    const mine = new Set([me(), ...s.opts.skip].filter(Boolean).map((x) => x.toLowerCase()))
    const full = () => run.stats.followed >= s.opts.perRun || s.day.n >= s.opts.perDay
    status(`Áo ${run.li + 1}/${run.listings.length}: mở danh sách like…`)
    const cnt = await waitFor(() => document.querySelector('[data-et-name="like_count"]') || (document.querySelector('.listing__like-unit') && 'none'), 12000)
    if (cnt && cnt !== 'none') {
      await pause(1000, 2500)
      cnt.click()
      await waitFor(() => document.querySelector('.likes-modal-v2 .follow-list__item'), 10000)
      await pause(800, 1500)
      for (const it of document.querySelectorAll('.likes-modal-v2 .follow-list__item')) {
        if (full()) break
        const u = closetOf(it.querySelector('a[href^="/closet/"]')?.getAttribute('href') || '').toLowerCase()
        const b = it.querySelector('button[data-et-name="follow_user"]')
        if (!u || mine.has(u) || s.done[u]) continue
        if (!b || !/^follow$/i.test(txt(b))) { s.done[u] ||= today(); run.stats.already++; continue }
        b.scrollIntoView({ block: 'center' })
        await pause(2500, 7000)
        b.click()
        const btnText = () => txt(it.querySelector('.follow__action__button button') || b)
        await waitFor(() => !/^follow$/i.test(btnText()) || blocked(), 6000)
        const bl = blocked()
        if (bl) { run.stop = bl; await set(KEY, s); await set(RUN, run); return finish() }
        if (/^follow$/i.test(btnText())) { run.stats.err++; run.log.push(`@${u}: bấm rồi nhưng chưa thấy "Following"`) }
        else { run.stats.followed++; s.done[u] = today(); s.day.n++; if (run.stats.followed % 10 === 0) { await set(KEY, s); status(`Nghỉ chút… (đã follow ${run.stats.followed})`); await pause(20000, 45000) } }
        await set(KEY, s)
        if (!(await get(RUN, null))?.running) return status('Đã dừng.', true)
        run.touched = Date.now()
        await set(RUN, run)
        status(`Áo ${run.li + 1}/${run.listings.length}: đã follow ${run.stats.followed}`)
        if (run.stats.err >= 5 && run.stats.err > run.stats.followed) { run.stop = 'lỗi liên tiếp nhiều, dừng để kiểm tra'; await set(RUN, run); return finish() }
      }
    }
    run.li++
    run.touched = Date.now()
    await set(RUN, run)
    if (full() || run.li >= run.listings.length) return finish()
    await pause(3000, 7000)
    const again = await get(RUN, null)
    if (!again?.running) return status('Đã dừng.', true)
    go(run.listings[run.li] + '#pf-follow-likes')
  }

  async function finish(msg) {
    const run = (await get(RUN, null)) || { stats: {}, log: [] }
    const st = run.stats || {}
    const text = msg || `Xong: follow ${st.followed || 0} người, đã follow sẵn ${st.already || 0}, lỗi ${st.err || 0}.` + (run.stop ? `\n⚠ DỪNG: ${run.stop}` : '')
    run.running = false
    run.summary = text
    await set(RUN, run)
    chrome.runtime.sendMessage({ type: 'pf-report-save' }).catch(() => {})
    status(text + (run.log?.length ? '\n' + run.log.slice(-6).join('\n') : ''), true)
  }

  // ---------- đi kèm community share (posh-auto PA.csTick) ----------
  async function withCommunityShare() {
    let cs
    try { cs = JSON.parse(sessionStorage.getItem('cs') || 'null') } catch { cs = null }
    if (!cs || cs.stop || !Array.isArray(cs.users)) return
    const u = closetOf(location.pathname)
    if (!u || (cs.users[cs.idx] || '').toLowerCase() !== u.toLowerCase()) return
    const s = await state()
    if (!s.opts.withShare || s.done[u.toLowerCase()] || s.day.n >= s.opts.perDay) return
    if (s.opts.skip.map((x) => x.toLowerCase()).includes(u.toLowerCase()) || u === me()) return
    await pause(2500, 6000)
    const r = await followHere()
    const s2 = await state()
    if (r.r === 'followed') { s2.done[u.toLowerCase()] = today(); s2.day.n++ }
    if (r.r === 'already') s2.done[u.toLowerCase()] = s2.done[u.toLowerCase()] || today()
    s2.shareLog = [...(s2.shareLog || []), `${today()} @${u}: ${r.r}${r.why ? ' ' + r.why : ''}`].slice(-50)
    await set(KEY, s2)
  }

  // ---------- điều phối ----------
  async function route() {
    const h = location.hash
    const run = await get(RUN, null)
    document.documentElement.dataset.pfVersion = chrome.runtime.getManifest().version
    const stale = run?.running && Date.now() - (run.touched || run.started) > 15 * 60000
    if (h === '#pf-follow-run') {
      if (!run?.running || run.phase !== 'collect' || stale) {
        if (document.documentElement.dataset.pfFollowAuto) return
        document.documentElement.dataset.pfFollowAuto = '1'
        return start()
      }
      return collectStep(run)
    }
    if (h === '#pf-follow' && run?.running && run.phase === 'follow') return followStep(run)
    if (h === '#pf-follow-likes' && run?.running && run.phase === 'likes' && !stale) return location.pathname.startsWith('/listing/') ? likesStep(run) : likesList(run)
    if (closetOf(location.pathname) && !h) return withCommunityShare()
  }
  window.PFFollow = { start: () => go('/news/follow#pf-follow-run'), _t: { feedUsers, dateOk, followHere, state, DEF, withCommunityShare, collectStep, likesList, likesStep } }

  let last = ''
  setInterval(() => { if (location.href !== last) { last = location.href; route() } }, 1000)
})()
