// Posh NFG – Bundle cho khách like nhiều áo
// Trang My Bundles → Sell (/bundles/sell): bấm "Chạy bundle" (hoặc mở /bundles/sell#pf-bundle-run để tự chạy theo lịch).
// Với từng bundle: thêm hết áo khách đã like → gửi offer (giá mua ngay giảm thêm X%, không giảm ship) → comment thân thiện.
// Mỗi lần thêm áo, Poshmark tải lại trang → trạng thái lưu trong chrome.storage để chạy tiếp.
// Trạng thái cho tác vụ theo lịch đọc ở <html data-pf-bundle-status> và data-pf-bundle-done="1".

;(() => {
  const KEY = 'pfBundleRun'
  const LEDGER = 'pfBundleDone' // { shop: { buyer: 'yyyy-mm-dd' } }
  const OPTS = 'pfBundleOpts' // { pct, minLikes }
  const DEF = { pct: 10, minLikes: 2 }
  const REDO_DAYS = 7
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const pause = (a, b) => sleep(a + Math.random() * (b - a))
  const txt = (e) => (e?.innerText || e?.textContent || '').trim()
  const today = () => new Date().toISOString().slice(0, 10)
  const store = {
    get: async (k, d) => (await chrome.storage.local.get(k))[k] ?? d,
    set: (k, v) => chrome.storage.local.set({ [k]: v }),
  }

  const COMMENTS = [
    "Hi @{b}! I gathered all the pieces you liked into one bundle and sent you a special offer 🎁 Happy to help with sizing anytime!",
    "Hey @{b} 👋 I noticed you liked a few of my items, so I bundled them up with an extra discount just for you. Let me know if you have any questions!",
    "Hi @{b}! Thanks so much for the likes 💕 I put them together in a bundle and sent you a little deal. Feel free to pick your sizes!",
    "Hello @{b}! Your favorites are all here in one bundle, plus a special offer to save you more 😊 Just ask if you need measurements!",
    "Hi @{b}! Bundling saves you on shipping, so I added everything you liked and sent an offer too 🛍️ Let me know what sizes you'd like!",
    "Hey @{b}! I love your taste ✨ I bundled the items you liked and sent you my best price. Any questions, I'm here!",
    "Hi @{b}! Just sent you an offer on the items you liked, all in one bundle 🎉 Choose the sizes you want and you're all set!",
    "Hello @{b} 😊 Thanks for checking out my closet! I made you a bundle of your likes with an extra discount. Happy shopping!",
    "Hi @{b}! Here's a bundle of everything you liked with a special offer inside 💝 Let me know if you'd like to swap or remove anything!",
    "Hey @{b}! Your likes are bundled and discounted just for you 🙌 One shipping fee for everything. Reach out with any questions!",
    "Hi @{b}! I saw you liked several pieces, so I put together this bundle and sent you a sweet deal 🍭 Sizes can be picked at checkout!",
    "Hello @{b}! Thank you for the love on my listings 🌸 I bundled them for you and sent an offer. Hope you enjoy them!",
    "Hi @{b}! Bundle ready with all your favorites plus an exclusive offer 😍 Let me know if you need help choosing a size!",
    "Hey @{b} 💫 I combined the items you liked and sent a discounted offer. It's a great time to grab them together!",
    "Hi @{b}! Thanks for the likes! Everything's in one bundle now with a special price for you 🎁 Any questions, just comment here!",
  ]

  // ---------- trạng thái hiển thị ----------
  let ui = null
  function status(text, done) {
    const d = document.documentElement.dataset
    d.pfBundleStatus = text
    if (done) d.pfBundleDone = '1'
    if (ui) ui.querySelector('#st').textContent = text
  }
  async function log(line) {
    const run = await store.get(KEY, null)
    if (!run) return
    run.log = [...(run.log || []), line].slice(-200)
    await store.set(KEY, run)
  }

  function detectShop() {
    const t = document.title.match(/@([\w.-]+)\s*-\s*@/) // "@shop - @buyer Bundle on Poshmark"
    if (t) return t[1]
    const a = document.querySelector('header a[href*="/closet/"], nav a[href*="/closet/"]')
    return a ? a.getAttribute('href').split('/closet/')[1].split(/[/?#]/)[0] : ''
  }

  // ---------- trang danh sách /bundles/sell ----------
  async function collectBundles() {
    const hasList = () => [...document.querySelectorAll('main a')].some((a) => /VIEW BUNDLE/i.test(txt(a)))
    for (let i = 0; i < 40 && !hasList(); i++) await sleep(500)
    let last = -1
    for (let i = 0; i < 15; i++) {
      const n = document.querySelectorAll('main a').length
      if (n === last) break
      last = n
      window.scrollTo(0, document.body.scrollHeight)
      await sleep(1200)
    }
    window.scrollTo(0, 0)
    const out = []
    for (const a of document.querySelectorAll('main a')) {
      if (!/VIEW BUNDLE/i.test(txt(a))) continue
      const id = (a.getAttribute('href') || '').match(/^\/bundles\/([a-f0-9]{24})/)?.[1]
      if (id && !out.some((x) => x.id === id)) out.push({ id })
    }
    return out
  }

  // Từ 0.7.0: làm qua Seller Hub › Shoppers › Likers (phủ cả khách chỉ like, chưa có bundle) — xem shoppers.js
  async function start(auto) {
    if (window.PFShoppers) return window.PFShoppers.start(!!auto)
    status('Thiếu shoppers.js — cài lại extension.', true)
  }

  async function next(run, line, kind) {
    if (line) run.log = [...(run.log || []), line].slice(-200)
    if (kind) run.stats[kind] = (run.stats[kind] || 0) + 1
    run.touched = Date.now()
    run.i++
    run.adds = 0
    await store.set(KEY, run)
    if (run.i >= run.queue.length) return finish()
    status(`${line || ''} → nghỉ chút rồi sang bundle ${run.i + 1}/${run.queue.length}`)
    await pause(15000, 40000) // nhịp như người thật
    const again = await store.get(KEY, null)
    if (!again?.running) return status('Đã dừng.', true)
    location.href = `/bundles/${run.queue[run.i]}#pf-bundle`
  }

  async function finish(msg) {
    const run = await store.get(KEY, null)
    const s = run?.stats || {}
    const text = msg || `Xong: gửi offer ${s.offer || 0} khách, bỏ qua ${s.skip || 0}, lỗi ${s.err || 0}.`
    if (run) { run.running = false; run.summary = text; await store.set(KEY, run) }
    chrome.runtime.sendMessage({ type: 'pf-report-save' }).catch(() => {})
    if (!location.pathname.startsWith('/bundles/sell')) location.href = '/bundles/sell#pf-bundle-done'
    else status(text, true)
  }

  // ---------- trang 1 bundle ----------
  const widget = () => document.querySelector('.likes-widget__bundle-desktop, [class*=likes-widget]')
  const addBtns = () => [...(widget()?.querySelectorAll('[data-et-name="add_to_bundle"]') || [])]
  const visible = (e) => !!e && e.getClientRects().length > 0
  const modalWith = (re) => [...document.querySelectorAll('.simple-modal, .modal')].find((m) => visible(m) && re.test(txt(m)))

  async function typeInto(input, value) {
    input.focus()
    input.select?.()
    document.execCommand('selectAll', false)
    document.execCommand('insertText', false, value)
    if (input.value !== value) {
      const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set
      set.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
    }
    input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }))
  }

  async function sendOffer(pct) {
    const btn = [...document.querySelectorAll('main button')].find((b) => txt(b) === 'Offer')
    if (!btn) throw new Error('không thấy nút Offer')
    btn.click()
    let m
    for (let i = 0; i < 20 && !(m = modalWith(/Make an Offer/i)); i++) await sleep(300)
    if (!m) throw new Error('không mở được hộp Offer')
    await sleep(800)
    const t = txt(m)
    // Poshmark 12-2026 ghi 'Buy Now: $34' (trước là 'Buy Now Price $34')
    const buy = Number((t.match(/Buy Now(?:\s*Price)?\s*:?\s*\$\s*([\d,.]+)/i) || t.match(/Bundle Price\s*:?\s*\$\s*([\d,.]+)/i) || [])[1]?.replace(/,/g, ''))
    if (!buy) throw new Error('không đọc được giá bundle')
    const offer = Math.floor(buy * (1 - pct / 100))
    if (!(offer > 0 && offer < buy)) throw new Error('giá offer không hợp lệ')
    const inp = m.querySelector('input[name=offer]')
    await typeInto(inp, String(offer))
    // chờ Poshmark tính "Your Earnings" = đã nhận số
    const earn = m.querySelector('input[name=sellerEarnings]')
    for (let i = 0; i < 25 && !(earn?.value || '').trim(); i++) await sleep(300)
    if (!(earn?.value || '').trim()) throw new Error('Poshmark không nhận giá offer')
    await pause(600, 1400)
    const submit = [...m.querySelectorAll('button')].find((b) => txt(b) === 'Submit')
    submit.click()
    for (let i = 0; i < 30; i++) {
      await sleep(400)
      if ([...document.querySelectorAll('main button')].some((b) => txt(b) === 'View Offer')) return { buy, offer, earn: earn.value }
      const err = modalWith(/Make an Offer/i)?.querySelector('.form__error, [class*=error]')
      if (err && txt(err)) throw new Error('Poshmark báo: ' + txt(err))
    }
    throw new Error('gửi offer xong nhưng không thấy "View Offer"')
  }

  async function postComment(text) {
    const box = [...document.querySelectorAll('textarea, input')].find((e) => /Add your comment/i.test(e.placeholder || ''))
    if (!box) throw new Error('không thấy ô comment')
    box.scrollIntoView({ block: 'center' })
    await pause(500, 1000)
    box.click()
    await typeInto(box, text)
    await pause(500, 1200)
    const send = [...(box.closest('form') || document).querySelectorAll('button')].find((b) => txt(b) === 'Send')
    if (!send) throw new Error('không thấy nút Send')
    send.click()
    for (let i = 0; i < 20; i++) {
      await sleep(400)
      if (modalWith(/Comment posting is temporarily restricted|under Review/i)) throw new Error('Poshmark đang tạm khoá comment của shop')
      if (document.body.innerText.includes(text.slice(0, 40))) return
    }
    throw new Error('không thấy comment hiện lên')
  }

  async function processBundle(run) {
    const id = location.pathname.match(/^\/bundles\/([a-f0-9]{24})/)?.[1]
    if (id !== run.queue[run.i]) return // trang khác, không phải lượt này
    status(`Bundle ${run.i + 1}/${run.queue.length}: đang đọc…`)
    for (let i = 0; i < 40 && !document.querySelector('main button'); i++) await sleep(500)
    await pause(1500, 2500)

    const shop = detectShop()
    const buyer = (document.title.match(/-\s*@([\w.-]+)\s+Bundle/i) || [])[1] || ''
    const tag = '@' + (buyer || id)
    const ledger = await store.get(LEDGER, {})
    const doneAt = ledger[shop]?.[buyer]
    if (doneAt && (Date.now() - Date.parse(doneAt)) / 86400000 < REDO_DAYS) return next(run, `${tag}: đã làm ngày ${doneAt}, bỏ qua`, 'skip')
    if ([...document.querySelectorAll('main button')].some((b) => txt(b) === 'View Offer')) return next(run, `${tag}: đang có offer, bỏ qua`, 'skip')
    // shop đã comment trong bundle này rồi → không làm lại
    const shopCommented = [...document.querySelectorAll('main a')].some((a) => txt(a) === shop && a.closest('[class*=comment]'))
    if (shop && shopCommented) return next(run, `${tag}: shop đã comment trước đó, bỏ qua`, 'skip')

    // số áo khách quan tâm = áo đã like (gồm cả áo đã nằm trong bundle) hoặc số áo khách tự gom vào bundle, lấy số lớn hơn
    const likedTiles = widget()?.querySelectorAll('.tile-grid-redesign').length || 0
    const inBundle = +((document.querySelector('main')?.innerText || '').match(/\((\d+) items?\)/i)?.[1] || 0)
    const liked = Math.max(likedTiles, inBundle)
    if (liked < run.opts.minLikes) return next(run, `${tag}: ${likedTiles} áo like, ${inBundle} áo trong bundle (< ${run.opts.minLikes}), bỏ qua`, 'skip')

    // 1) thêm từng áo đã like (mỗi lần Poshmark tải lại trang)
    const adds = addBtns()
    if (adds.length && run.adds < 40) {
      status(`${tag}: thêm áo vào bundle (còn ${adds.length})…`)
      run.adds++
      run.touched = Date.now()
      await store.set(KEY, run)
      adds[0].scrollIntoView({ block: 'center' })
      await pause(800, 1800)
      adds[0].click()
      // nếu Poshmark không tải lại trang thì tự xử lý tiếp
      await sleep(6000)
      const again = await store.get(KEY, null)
      if (again?.running && again.i === run.i) processBundle(again)
      return
    }

    // 2) offer + 3) comment
    try {
      status(`${tag}: gửi offer giảm thêm ${run.opts.pct}%…`)
      const o = await sendOffer(run.opts.pct)
      ledger[shop] = { ...(ledger[shop] || {}), [buyer]: today() }
      await store.set(LEDGER, ledger)
      await pause(2000, 4000)
      let note = ''
      try {
        status(`${tag}: comment…`)
        const c = window.PFMsg ? await window.PFMsg.compose('bundle', { buyer }) : COMMENTS[Math.floor(Math.random() * COMMENTS.length)].replace('{b}', buyer)
        await postComment(c)
      } catch (e) { note = ` (comment lỗi: ${e.message})` }
      return next(run, `${tag}: ${liked} áo, offer $${o.offer} (mua ngay $${o.buy}, nhận ${o.earn})${note}`, 'offer')
    } catch (e) {
      return next(run, `${tag}: LỖI ${e.message}`, 'err')
    }
  }

  // ---------- panel trên trang My Bundles ----------
  async function panel() {
    if (document.getElementById('pf-bundle-panel')) return
    const host = document.createElement('div')
    host.id = 'pf-bundle-panel'
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647'
    const box = host.attachShadow({ mode: 'open' })
    const opts = { ...DEF, ...(await store.get(OPTS, {})) }
    box.innerHTML = `
      <style>
        :host{all:initial}
        .w{width:340px;box-sizing:border-box;background:#fff;color:#222;border:1px solid #ccc;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.2);font:13px/1.45 -apple-system,Segoe UI,sans-serif}
        header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #eee;font-weight:600}
        .b{padding:10px 12px;display:grid;gap:8px}
        .r{display:flex;gap:6px;align-items:center}
        input{width:52px;font:inherit;padding:3px 6px;border:1px solid #ccc;border-radius:6px}
        button{font:inherit;padding:6px 10px;border-radius:8px;border:1px solid #ccc;background:#fff;color:#222;cursor:pointer}
        button.p{background:#5b4cf0;color:#fff;border-color:#5b4cf0;flex:1}
        .m{color:#777;font-size:12px}
        pre{white-space:pre-wrap;margin:0;max-height:180px;overflow:auto;font:12px/1.4 -apple-system,Segoe UI,sans-serif;color:#444}
      </style>
      <div class="w">
        <header>🎁 Bundle khách like <span style="flex:1"></span><button id="min">–</button></header>
        <div class="b" id="body">
          <div class="r">Từ <input id="ml" type="number" min="2" value="${opts.minLikes}"> áo (like hoặc trong bundle) · offer giảm thêm <input id="pct" type="number" min="1" max="50" value="${opts.pct}">%</div>
          <div class="m">Hàng loạt qua Seller Hub › Shoppers › Likers: Add Likes To Bundle + 1 comment chung cho khách mới; khách cũ chỉ gom thêm áo. Offer gửi từng bundle (chưa có / hết hạn mới gửi). Offer chỉ chọn được 10 / 15 / 20%, tính trên giá bundle đã gồm giảm giá bundle của shop. Không giảm ship.</div>
          <div class="r"><button id="go" class="p">Chạy bundle</button><button id="stop">Dừng</button></div>
          <pre id="st"></pre>
          <pre id="lg" class="m"></pre>
        </div>
      </div>`
    document.body.appendChild(host)
    ui = box
    box.querySelector('#min').onclick = () => { const b = box.querySelector('#body'); b.style.display = b.style.display === 'none' ? '' : 'none' }
    const save = () => store.set(OPTS, { pct: Math.min(50, Math.max(1, +box.querySelector('#pct').value || DEF.pct)), minLikes: Math.max(2, +box.querySelector('#ml').value || DEF.minLikes) })
    box.querySelector('#pct').onchange = save
    box.querySelector('#ml').onchange = save
    box.querySelector('#go').onclick = async () => {
      await save()
      if (!confirm('Chạy bundle cho khách like nhiều áo (Seller Hub › Shoppers)?\nSẽ tạo bundle, gửi offer và comment thật.')) return
      start(false)
    }
    box.querySelector('#stop').onclick = async () => {
      const run = await store.get(KEY, null)
      if (run) { run.running = false; await store.set(KEY, run) }
      status('Đã dừng.', true)
    }
    const run = await store.get(KEY, null)
    if (run) {
      box.querySelector('#st').textContent = run.running ? `Đang chạy: bundle ${run.i + 1}/${run.queue.length}` : run.summary || ''
      box.querySelector('#lg').textContent = (run.log || []).slice(-12).join('\n')
    }
  }

  // ---------- điều phối ----------
  async function route() {
    const p = location.pathname
    const run = await store.get(KEY, null)
    if (p.startsWith('/bundles/sell')) {
      panel()
      if (location.hash === '#pf-bundle-run' && !document.documentElement.dataset.pfBundleAuto) {
        document.documentElement.dataset.pfBundleAuto = '1'
        document.documentElement.dataset.pfVersion = chrome.runtime.getManifest().version
        if (run?.running && Date.now() - run.started > 3 * 3600000) { run.running = false; await store.set(KEY, run) } // lượt cũ bị treo
        start(true)
      } else if (location.hash === '#pf-bundle-done' && run) status(run.summary || 'Xong.', true)
      return
    }
    if (/^\/bundles\/[a-f0-9]{24}/.test(p) && run?.running) {
      if (Date.now() - run.started > 3 * 3600000) { run.running = false; await store.set(KEY, run); return }
      processBundle(run)
    }
  }

  let lastUrl = ''
  setInterval(() => {
    if (location.href === lastUrl) return
    lastUrl = location.href
    route()
  }, 1000)
})()
