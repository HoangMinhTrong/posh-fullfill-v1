// Posh NFG – Xử lý offer khách gửi (bấm "Xử lý offer khách" trên bảng điều khiển).
// Mở /offers/all_sale_offers?offer_filter=waiting_on_seller#pf-offers-run
//    Quy tắc người dùng (2026-11-25): san = giá listing − $2. Offer ≥ san → Accept; thấp hơn → Counter đúng san.
//    Không bao giờ Decline, không đổi giá, không giảm ship. Offer bundle / không đọc được giá → bỏ qua, ghi báo cáo.
// Trạng thái: <html data-pf-offers-status / data-pf-offers-done>.

;(() => {
  const ORUN = 'pfOffersRun'
  const MAX = 20
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const pause = (a, b) => sleep(a + Math.random() * (b - a))
  const txt = (e) => (e?.innerText || e?.textContent || '').trim()
  const get = async (k, d) => (await chrome.storage.local.get(k))[k] ?? d
  const set = (k, v) => chrome.storage.local.set({ [k]: v })
  const visible = (e) => !!e && e.getClientRects().length > 0
  async function waitFor(fn, ms = 15000, step = 400) { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(step) } return null }
  const blocked = () => /captcha|verify you are human|are you a robot|unusual activity/i.test(document.body?.innerText || '')

  function status(kind, text, done) {
    const d = document.documentElement.dataset
    d[kind + 'Status'] = text
    if (done) d[kind + 'Done'] = '1'
    else delete d[kind + 'Done']
    let box = document.getElementById('pf-offer-box')
    if (!box) {
      box = document.createElement('div')
      box.id = 'pf-offer-box'
      box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483646;max-width:360px;background:#fff;color:#1f1b1a;border:1px solid #ebe6e2;border-left:4px solid #8b1e3f;border-radius:12px;box-shadow:0 10px 30px rgba(31,27,26,.2);padding:10px 12px;font:13px/1.45 -apple-system,Segoe UI,sans-serif;white-space:pre-wrap'
      document.body.appendChild(box)
    }
    box.textContent = '🤝 Xử lý offer\n' + text
  }

  /* ================= Xử lý offer khách gửi ================= */
  const LIST = '/offers/all_sale_offers?offer_filter=waiting_on_seller'
  const money = (s) => Number(String(s).replace(/[$,]/g, ''))
  // Đọc trang /offers/<id>: giá listing + giá cuối của khách
  function readOffer(text) {
    const listed = (text.match(/listed (?:this |the )?item at \$([\d,.]+)/i) || [])[1]
    let last = null
    for (const m of text.matchAll(/(^|\n)\s*([^\n]*?)\b(offered|countered|counteroffered|counter-offered)\s+\$([\d,.]+)/gi)) {
      const who = m[2].trim().toLowerCase()
      if (/^you\b/.test(who)) last = { who: 'you', price: money(m[4]) }
      else last = { who: 'buyer', price: money(m[4]) }
    }
    const bundle = /\bbundle\b|\b\d+ items\b/i.test(text)
    return { listed: listed ? money(listed) : null, last, bundle }
  }
  // quyết định theo quy tắc −$2
  function decide({ listed, last, bundle }) {
    if (bundle) return { act: 'skip', why: 'offer bundle — để người xử lý' }
    if (!listed || !last) return { act: 'skip', why: 'không đọc được giá listing/giá offer' }
    if (last.who !== 'buyer') return { act: 'skip', why: 'đang chờ khách trả lời' }
    const san = Math.round((listed - 2) * 100) / 100
    if (last.price >= san) return { act: 'accept', san, offer: last.price, listed }
    return { act: 'counter', san, offer: last.price, listed }
  }

  async function offersStart() {
    await set(ORUN, { running: true, started: Date.now(), touched: Date.now(), handled: [], skipRows: 0, done: [], skipped: [], err: [] })
    offersList()
  }
  const runOk = (r) => r?.running && Date.now() - (r.touched || r.started) < 10 * 60000

  async function offersList() {
    const run = await get(ORUN, null)
    if (!runOk(run)) return
    status('pfOffers', 'Đang mở danh sách offer cần xử lý…')
    const rows = await waitFor(() => {
      if (/No Offers To Review/i.test(document.body.innerText)) return 'none'
      const r = [...document.querySelectorAll('.active-offers-cta-row__header')].filter(visible)
      return r.length ? r : null
    }, 20000)
    if (!rows || rows === 'none' || run.skipRows >= rows.length || run.done.length + run.skipped.length >= MAX) return offersFinish()
    await pause(1500, 3000)
    run.touched = Date.now()
    run.at = 'posts'
    await set(ORUN, run)
    rows[run.skipRows].click()
  }

  async function offersPosts() {
    const run = await get(ORUN, null)
    if (!runOk(run)) return
    await pause(2000, 3500)
    // các dòng người mua cần mình xử lý
    const cand = await waitFor(() => {
      const els = [...document.querySelectorAll('.d--fl')].filter((e) => visible(e) && /New Offer|Countered|Offer Received/i.test(txt(e)) && txt(e).length < 200)
      return els.length ? els : (document.readyState === 'complete' ? [] : null)
    }, 15000) || []
    // phần tử nhỏ nhất (tránh bấm khung ngoài)
    const rows = cand.filter((e) => !cand.some((o) => o !== e && e.contains(o)))
    const next = rows.find((e) => !run.handled.includes(txt(e).slice(0, 60)))
    if (!next) { run.skipRows++; await set(ORUN, run); location.href = LIST + '#pf-offers-next'; return }
    run.handled.push(txt(next).slice(0, 60))
    run.touched = Date.now()
    await set(ORUN, run)
    next.click()
  }

  async function offersOne() {
    const run = await get(ORUN, null)
    if (!runOk(run)) return
    const S = (t) => status('pfOffers', t)
    await waitFor(() => /listed .*item at \$/i.test(document.body.innerText), 15000)
    await pause(1500, 3000)
    if (blocked()) { run.stop = 'CAPTCHA'; await set(ORUN, run); return offersFinish() }
    const info = readOffer(document.body.innerText)
    const d = decide(info)
    const acc = document.querySelector('button[data-et-name="accept_offer"]')
    const cnt = document.querySelector('button[data-et-name="counter_offer"]')
    const tag = `${location.pathname.split('/').pop().slice(-6)} list $${info.listed ?? '?'} ← khách $${info.last?.price ?? '?'}`
    if (!visible(acc) && !visible(cnt)) d.act = 'skip', d.why = d.why || 'không còn nút Accept/Counter (khách rút / hết hạn)'
    try {
      if (d.act === 'accept') {
        S(`Accept ${tag}…`)
        await acceptOffer(acc)
        run.done.push({ act: 'accept', listed: info.listed, offer: info.last.price, at: Date.now() })
      } else if (d.act === 'counter') {
        S(`Counter $${d.san} ${tag}…`)
        await counterOffer(cnt, d.san)
        run.done.push({ act: 'counter', listed: info.listed, offer: info.last.price, counter: d.san, at: Date.now() })
      } else {
        run.skipped.push({ why: d.why, tag, url: location.pathname })
        if (d.why && !/chờ khách|không còn nút/.test(d.why)) run.skipRows++ // bundle / không đọc được → bỏ hẳn dòng này
      }
    } catch (e) {
      run.err.push(`${tag}: ${e.message}`)
      if (e.stop) { run.stop = e.message; await set(ORUN, run); return offersFinish() }
      run.skipRows++
    }
    run.touched = Date.now()
    await set(ORUN, run)
    await pause(4000, 12000)
    location.href = LIST + '#pf-offers-next'
  }

  const setVal = (el, v) => {
    el.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v))
    for (const n of ['input', 'change', 'blur']) el.dispatchEvent(new Event(n, { bubbles: true }))
  }
  async function counterOffer(btn, san) {
    btn.scrollIntoView({ block: 'center' }); await pause(500, 1200); btn.click()
    const inp = await waitFor(() => [...document.querySelectorAll('input[name="offer"]')].find(visible), 10000)
    if (!inp) throw new Error('không mở được hộp Counter')
    await pause(600, 1400)
    setVal(inp, san)
    await pause(500, 1000)
    if (money(inp.value) !== san) throw new Error(`ô giá counter = ${inp.value}, không phải ${san}`)
    const sub = [...document.querySelectorAll('button[data-et-name="submit"]')].find(visible)
    if (!sub) throw new Error('không thấy nút Submit')
    sub.click()
    const ok = await waitFor(() => new RegExp(`you counter-?offered \\$${san}\\b`, 'i').test(document.body.innerText), 15000)
    if (!ok) throw Object.assign(new Error('đã bấm Counter nhưng chưa thấy "you counteroffered" — kiểm tra tay'), { stop: true })
  }
  async function acceptOffer(btn) {
    btn.scrollIntoView({ block: 'center' }); await pause(500, 1200); btn.click()
    // Poshmark hỏi xác nhận trong trang
    const conf = await waitFor(() => {
      const m = [...document.querySelectorAll('[role=dialog], .modal, .simple-modal')].find(visible)
      if (!m) return null
      return [...m.querySelectorAll('button')].find((b) => visible(b) && (/^(accept|confirm|submit|yes)/i.test(b.getAttribute('data-et-name') || '') || /^(Accept|Yes|Confirm)\b/i.test(txt(b))))
    }, 8000)
    if (conf) { await pause(600, 1400); conf.click() }
    const ok = await waitFor(() => /you accepted|offer accepted|accepted the offer|congratulations|\/order\//i.test(document.body.innerText + location.pathname), 20000)
    if (!ok) throw Object.assign(new Error('đã bấm Accept nhưng chưa thấy xác nhận — kiểm tra tay'), { stop: true })
  }

  async function offersFinish() {
    const run = (await get(ORUN, null)) || {}
    run.running = false
    const a = (run.done || []).filter((x) => x.act === 'accept').length
    const c = (run.done || []).filter((x) => x.act === 'counter').length
    run.summary = `Xong: accept ${a}, counter ${c}, bỏ qua ${(run.skipped || []).length}, lỗi ${(run.err || []).length}.` + (run.stop ? `\n⚠ DỪNG: ${run.stop}` : '')
    await set(ORUN, run)
    const hist = await get('pfOffersHist', [])
    for (const x of run.done || []) hist.push(x)
    await set('pfOffersHist', hist.slice(-300))
    chrome.runtime.sendMessage({ type: 'pf-report-save' }).catch(() => {})
    status('pfOffers', run.summary, true)
  }

  /* ================= điều phối ================= */
  async function route() {
    const p = location.pathname, h = location.hash
    document.documentElement.dataset.pfVersion = chrome.runtime.getManifest().version
    if (p.startsWith('/offers/all_sale_offers')) {
      if (h === '#pf-offers-run' && !document.documentElement.dataset.pfOffersAuto) { document.documentElement.dataset.pfOffersAuto = '1'; return offersStart() }
      if (h === '#pf-offers-next') return offersList()
      return
    }
    const run = await get(ORUN, null)
    if (!runOk(run)) return
    if (/^\/posts\/[0-9a-f]{24}\/active_offers/.test(p)) return offersPosts()
    if (/^\/offers\/[0-9a-f]{24}/.test(p)) return offersOne()
  }
  window.PFOffers = { _t: { readOffer, decide } }

  let last = ''
  setInterval(() => { if (location.href !== last) { last = location.href; route() } }, 1000)
})()
