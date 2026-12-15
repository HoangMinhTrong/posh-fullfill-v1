// Posh NFG – Hộp thư khách (comment + tin nhắn đơn hàng) để AI (Claude / GPT) trả lời.
// Quét:  mở /news/comment#pf-inbox-scan → đọc thông báo News › Comments (có sẵn câu khách viết + listing),
//        rồi tải ngầm từng listing (fetch, KHÔNG mở trang) đọc danh sách comment JSON để biết shop đã trả lời chưa.
//        Sau đó News › Orders ("sent you a message") → mở đơn đọc chat như cũ.
// Bảng:  /news#pf-inbox → mỗi mục 1 ô trả lời (DOM thường, AI đọc/điền được). Dữ liệu máy đọc: <script id="pf-inbox-data">.
// Gửi:   bấm "Gửi tất cả câu đã điền" → extension tự đăng comment (@khách …) hoặc gửi tin trong chat đơn.
// Khiếu nại / trả hàng / hàng chậm / hỏng… → đánh dấu đỏ, KHÔNG gửi, để người xử lý.
// Trạng thái cho tác vụ theo lịch: <html data-pf-inbox-status> và data-pf-inbox-done="1".

;(() => {
  const BOX = 'pfInbox' // { items: { key: item }, lastScan }
  const RUN = 'pfInboxRun' // { mode: 'scan'|'send', queue: [...], i, started, touched, log }
  const DAYS_BACK = 14
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const pause = (a, b) => sleep(a + Math.random() * (b - a))
  const txt = (e) => (e?.innerText || e?.textContent || '').trim()
  const get = async (k, d) => (await chrome.storage.local.get(k))[k] ?? d
  const set = (k, v) => chrome.storage.local.set({ [k]: v })
  const hash = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36) }
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const me = () => (document.querySelector('header a[href^="/closet/"]')?.getAttribute('href') || '').split('/closet/')[1]?.split(/[/?#]/)[0] || ''

  const COMPLAINT = /\b(never (got|received|arrived|came)|not (received|arrived|delivered)|hasn'?t (moved|arrived|come|been delivered)|has not (moved|arrived)|where is my|still (waiting|haven'?t)|missing|lost|stolen|search ticket|damaged|broken|ripped|torn|hole|stain|defect|faded|peel|crack|shrunk|wrong (size|item|color|colour|shirt|order|design)|not as described|poor quality|bad quality|refund|return|cancel|scam|fake|disappointed|upset|terrible|awful|report|complain|dispute|late|delay(ed)?|taking (so|too) long)\b/i

  // Comment quảng cáo của seller khác (Posh Show, AMA, mời share/follow, giới thiệu closet) → bỏ qua, không trả lời
  const SPAM = /\b(AMA|ask me (anything|live)|posh ?show|(go(ing)?|be) live (today|tonight|tomorrow|at)|live (today|tonight|tomorrow) at|tag items in my closet|(check|visit|come see|stop by|shop) (out )?my closet|follow (me|back)|f4f|s4s|share (for|4) share|share ?game|(posh|closet) (party|clear ?out) (host|alert)|join (me|my show))\b/i

  // ---------- hiển thị ----------
  function status(text, done) {
    const d = document.documentElement.dataset
    d.pfInboxStatus = text
    if (done) d.pfInboxDone = '1'
    else delete d.pfInboxDone
    const el = document.getElementById('pf-inbox-status')
    if (el) el.textContent = text
  }

  const RULES = `Hướng dẫn cho AI (Claude / GPT) — vai CHUYÊN GIA CHĂM SÓC KHÁCH: trả lời để khách MUA, không chỉ để trả lời.

CÔNG THỨC MỖI CÂU (tiếng Anh, 1–3 câu, ≤ 280 ký tự, giọng người bán thật, ấm áp):
1) Chào + cảm ơn ngắn, gọi đúng tên khách (comment: extension tự thêm @tên nếu thiếu).
2) Trả lời ĐÚNG câu hỏi, cụ thể (size, màu, chất liệu, thời gian ship).
3) Một bước tiếp theo DỄ LÀM để chốt: chọn size rồi Buy Now / Add to Bundle, gửi offer, hoặc bundle thêm áo. Chỉ 1 lời mời, không ép.
Mỗi câu viết riêng, không lặp mẫu, không copy câu khách. Tối đa 1 emoji (🙂 ❤️ 🎄), có thể không dùng.

TÌNH HUỐNG HAY GẶP:
- Hỏi còn size / mua size nào: "Yes! S–XL are available — just pick your size when you tap Buy Now or Add to Bundle." Hỏi tư vấn size: Gildan unisex, form rộng hơn áo nữ; thích ôm thì lấy nhỏ hơn 1 size, xem bảng size trong ảnh.
- Hỏi giá / mặc cả: cảm ơn + mời "feel free to send an offer, we'll do our best"; gợi ý bundle 2+ áo được giảm thêm và tiết kiệm ship. KHÔNG tự hứa con số giá.
- Thích nhiều áo / hỏi ship chung: mời bundle ("bundle 2+ and you get our bundle discount + one shipping fee").
- Hỏi khi nào nhận: in theo đơn, gửi trong 1–3 ngày làm việc, USPS thường 3–7 ngày tới nơi. Cần gấp cho dịp lễ → khuyên đặt sớm.
- Hỏi màu khác: CHỈ hứa nếu màu có trong bảng màu Gildan (G5000 tee / G18000 sweatshirt / G18500 hoodie) — không chắc thì KHÔNG hứa, bấm "Để người xử lý". Màu có → "we can make a listing in <color> for you within a few hours" (extension tự ghi vào việc cần làm).
- Size ngoài S–XL (2XL, 3XL…) hoặc mẫu riêng: hứa tạo listing riêng trong vài giờ (tự ghi việc cần làm).
- Hỏi chất liệu: Gildan cotton (tee 100% cotton, sweatshirt/hoodie 50/50), in bền, giặt mặt trái nước lạnh.
- Comment trong BUNDLE (where = bundle): khách đang gom áo = sắp mua. Trả lời đúng câu hỏi + nhắc nhẹ bundle đang được giảm giá, 1 phí ship, "send an offer on the bundle anytime". Chốt ấm áp, không ép.
- Khen áo / chỉ like: cảm ơn chân thành + nhắc có đủ size, có thể bundle.
- Comment mơ hồ ("Like Sage Mist"): hỏi lại nhẹ nhàng để hiểu ý, rồi mới hứa.

KHÔNG BAO GIỜ: email, số điện thoại, link, PayPal/Venmo/Zelle/Cash App, mạng xã hội, sàn khác, giao dịch ngoài Poshmark, hứa hoàn tiền/đổi trả, hứa giá cụ thể, hứa màu không có trong bảng màu, nói xấu shop khác.
Mục ĐỎ (khiếu nại / hàng chậm / hỏng / trả hàng) để TRỐNG — người xử lý. Câu hỏi không chắc đúng (số đo cụ thể listing không ghi) → bấm "Để người xử lý".`

  async function renderPanel() {
    let host = document.getElementById('pf-inbox')
    if (!host) {
      host = document.createElement('div')
      host.id = 'pf-inbox'
      host.style.cssText = 'position:fixed;inset:70px 16px 16px auto;width:min(560px,calc(100vw - 32px));z-index:2147483646;background:#f4f1ee;color:#1f1b1a;border:1px solid #ebe6e2;border-radius:16px;box-shadow:0 12px 40px rgba(31,27,26,.22);font:13.5px/1.5 -apple-system,Segoe UI,sans-serif;display:flex;flex-direction:column;overflow:hidden'
      document.body.appendChild(host)
    }
    const box = await get(BOX, { items: {} })
    const items = Object.values(box.items).sort((a, b) => (b.found || 0) - (a.found || 0))
    const open = items.filter((x) => x.status === 'new')
    const red = items.filter((x) => x.status === 'flagged')
    const done = items.filter((x) => x.status === 'sent').slice(0, 15)
    const card = (x) => `
      <div class="pf-item" data-key="${esc(x.key)}" style="border:1px solid #ebe6e2;border-left:4px solid ${x.status === 'flagged' ? '#c4161c' : x.status === 'sent' ? '#1a7f37' : '#b25e00'};background:#fff;border-radius:12px;padding:10px 12px;margin:0 0 8px">
        <div style="display:flex;gap:6px;align-items:baseline;flex-wrap:wrap"><span style="font-size:11.5px;font-weight:700;border-radius:999px;padding:1px 8px;background:${x.kind === 'comment' ? '#eaf0fc;color:#2b59c3' : '#f7e8ed;color:#8b1e3f'}">${x.where === 'bundle' ? 'Bundle' : x.kind === 'comment' ? 'Comment' : 'Tin nhắn'}</span> <b>@${esc(x.buyer)}</b> <span style="color:#7a726e;font-size:12px;flex:1;min-width:0">${esc(x.title || '')}</span>
          ${x.url ? `<a href="${esc(x.url)}" target="_blank" style="color:#8b1e3f;font-weight:600;font-size:12.5px;text-decoration:none">Mở ↗</a>` : ''}</div>
        <div class="pf-q" style="margin:6px 0;white-space:pre-wrap">${esc(x.text)}</div>${x.note ? `<div style="color:#7a726e;font-size:12px">${esc(x.note)}</div>` : ''}
        ${x.status === 'flagged'
          ? `<div style="color:#c4161c;font-weight:600">⚠ Cần người xử lý: ${esc(x.flag || 'khiếu nại')}</div>`
          : x.status === 'sent'
            ? `<div style="color:#1a7f37">✓ Đã trả lời: ${esc(x.reply)}</div>`
            : `<textarea class="pf-reply" data-key="${esc(x.key)}" rows="2" placeholder="Câu trả lời (tiếng Anh)…" style="width:100%;box-sizing:border-box;font:inherit;padding:7px 9px;border:1px solid #ebe6e2;background:#faf8f6;border-radius:9px">${esc(x.reply || '')}</textarea>
             <div style="display:flex;gap:6px;margin-top:6px"><button class="pf-flag pf-b" data-key="${esc(x.key)}">⚑ Để người xử lý</button><button class="pf-skip pf-b" data-key="${esc(x.key)}">Bỏ qua</button></div>`}
      </div>`
    host.innerHTML = `
      <style>#pf-inbox .pf-b{font:inherit;font-size:12.5px;font-weight:600;padding:5px 11px;border-radius:8px;border:1px solid #ebe6e2;background:#fff;color:#1f1b1a;cursor:pointer}#pf-inbox .pf-b:hover{background:#faf8f6}</style>
      <div style="display:flex;align-items:center;gap:10px;padding:12px 14px;background:#fff;border-bottom:1px solid #ebe6e2">
        <span style="width:30px;height:30px;border-radius:9px;background:linear-gradient(135deg,#8b1e3f,#d0587e);color:#fff;display:grid;place-items:center;font-weight:800;font-size:10px">NFG</span>
        <div style="line-height:1.25"><b>Hộp thư khách</b><div style="font-size:12px;color:#7a726e"><span style="color:#b25e00;font-weight:600">${open.length} chờ trả lời</span> · <span style="color:#c4161c;font-weight:600">${red.length} cần người</span></div></div><span style="flex:1"></span>
        <button id="pf-inbox-scan" class="pf-b">↻ Quét lại</button><button id="pf-inbox-close" class="pf-b">✕</button>
      </div>
      <div style="overflow:auto;flex:1;padding:12px 14px">
        <pre id="pf-inbox-status" style="white-space:pre-wrap;margin:0 0 10px;color:#7a726e;font:12px/1.45 -apple-system,Segoe UI,sans-serif;background:#fff;border:1px solid #ebe6e2;border-radius:10px;padding:8px 10px"></pre>
        ${open.length ? `<button id="pf-inbox-send" style="width:100%;margin:0 0 12px;padding:10px;border-radius:10px;border:0;background:linear-gradient(135deg,#8b1e3f,#b23a60);color:#fff;font:inherit;font-weight:700;cursor:pointer">✉ Gửi tất cả câu đã điền</button>` : ''}
        ${red.map(card).join('')}
        ${open.map(card).join('') || '<div style="background:#e8f5ec;color:#1a7f37;font-weight:600;border-radius:10px;padding:10px 12px;margin:0 0 8px">🎉 Không có câu hỏi nào đang chờ.</div>'}
        ${done.length ? '<div style="margin:14px 0 6px;color:#7a726e;font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.04em">Đã trả lời gần đây</div>' + done.map(card).join('') : ''}
        <details style="margin-top:10px"><summary style="cursor:pointer;color:#555">Hướng dẫn cho AI</summary><pre style="white-space:pre-wrap;font:12px/1.45 inherit">${esc(RULES)}</pre></details>
      </div>
`
    // dữ liệu cho AI đọc (JSON thuần, không mã hoá HTML)
    const data = document.createElement('script')
    data.type = 'application/json'
    data.id = 'pf-inbox-data'
    data.textContent = JSON.stringify({ shop: me(), rules: RULES, items: items.map(({ key, kind, where, buyer, title, text, status, flag, url }) => ({ key, kind, where: where || (kind === 'comment' ? 'listing' : 'order'), buyer, title, text, status, flag, url })) }).replace(/<\//g, '<\\/')
    host.appendChild(data)
    // ô trả lời → lưu ngay (AI điền xong là có)
    host.querySelectorAll('.pf-reply').forEach((ta) => {
      ta.addEventListener('input', () => saveReply(ta.dataset.key, ta.value))
      ta.addEventListener('change', () => saveReply(ta.dataset.key, ta.value))
    })
    host.querySelectorAll('.pf-flag').forEach((b) => (b.onclick = () => setStatus(b.dataset.key, 'flagged', 'đánh dấu tay')))
    host.querySelectorAll('.pf-skip').forEach((b) => (b.onclick = () => setStatus(b.dataset.key, 'skipped')))
    host.querySelector('#pf-inbox-close').onclick = () => host.remove()
    host.querySelector('#pf-inbox-scan').onclick = () => { location.href = '/news/comment#pf-inbox-scan' }
    const sendBtn = host.querySelector('#pf-inbox-send')
    if (sendBtn) sendBtn.onclick = () => startSend()
  }

  async function saveReply(key, reply) {
    const box = await get(BOX, { items: {} })
    if (box.items[key]) { box.items[key].reply = reply; await set(BOX, box) }
  }
  async function setStatus(key, st, flag) {
    const box = await get(BOX, { items: {} })
    if (!box.items[key]) return
    box.items[key].status = st
    if (flag) box.items[key].flag = flag
    await set(BOX, box)
    renderPanel()
  }

  // ---------- QUÉT ----------
  const dateOk = (s) => {
    // "Nov 13", "3 hours ago", "2 days ago"
    if (/ago|now|yesterday/i.test(s)) { const n = +(s.match(/(\d+)\s*day/) || [])[1] || 0; return n <= DAYS_BACK }
    const m = s.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})/i)
    if (!m) return true
    let d = new Date(`${m[1]} ${m[2]}, ${new Date().getFullYear()}`)
    if (d > Date.now() + 86400000) d = new Date(`${m[1]} ${m[2]}, ${new Date().getFullYear() - 1}`)
    return Date.now() - d.getTime() <= DAYS_BACK * 86400000
  }

  async function waitFor(fn, tries = 40, ms = 500) { for (let i = 0; i < tries; i++) { const v = fn(); if (v) return v; await sleep(ms) } return null }

  // cuộn để thông báo cũ hơn tải thêm (tối đa vài lần, dừng khi đã quá DAYS_BACK)
  async function loadFeed() {
    await waitFor(() => document.querySelector('.news-feed__item'), 20)
    let n = 0
    for (let i = 0; i < 6; i++) {
      const items = document.querySelectorAll('.news-feed__item')
      if (items.length === n || !dateOk(txt(items[items.length - 1]))) break
      n = items.length
      window.scrollTo(0, document.body.scrollHeight)
      await sleep(1200)
    }
    window.scrollTo(0, 0)
  }
  // thông báo comment: "pat4m commented "Like Sage Mist"  6 hours ago"
  function feedComments() {
    const out = []
    for (const it of document.querySelectorAll('.news-feed__item')) {
      const t = txt(it)
      // "X commented …" trên listing của shop, hoặc "X commented on their Bundle" (khách đang gom áo = khách nóng).
      // "mentioned you" ở listing người khác thì bỏ (không phải khách hỏi mình).
      if (!/\bcommented\b/i.test(t) || /mentioned you/i.test(t)) continue
      if (!dateOk(t)) continue
      const bundle = /commented on (their|your|a) Bundle/i.test(t)
      const href = it.querySelector(bundle ? 'a[href*="/bundles/"]' : 'a[href*="/listing/"]')?.getAttribute('href') || ''
      const id = href.match(/([0-9a-f]{24})/)?.[1]
      const buyer = (it.querySelector('a[href^="/closet/"]')?.getAttribute('href') || '').split('/closet/')[1]?.split(/[/?#]/)[0] || t.split(/\s/)[0]
      const text = (t.match(/commented[^"“]*["“]([\s\S]*)["”]/i) || [])[1] || ''
      if (id) out.push({ id, buyer, text: text.trim(), bundle, path: bundle ? `/bundles/${id}` : `/listing/x-${id}` })
    }
    return out
  }
  // đọc mảng "comments":[…] trong HTML listing (đếm ngoặc, bỏ qua chuỗi)
  function sliceArray(h, at) {
    let d = 0, inS = false, e = false
    for (let j = at; j < h.length; j++) {
      const c = h[j]
      if (inS) { if (e) e = false; else if (c === '\\') e = true; else if (c === '"') inS = false; continue }
      if (c === '"') inS = true
      else if (c === '[') d++
      else if (c === ']') { d--; if (!d) return h.slice(at, j + 1) }
    }
    return null
  }
  const deEnt = (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value }
  // Trang có thể có nhiều mảng "comments" (bundle: mỗi áo một mảng rỗng + mảng hội thoại của bundle).
  // Chọn mảng chứa câu khách trong thông báo; không có thì mảng dài nhất.
  const normT = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  async function fetchListing(id, path = `/listing/x-${id}`, hints = []) {
    const res = await fetch(path, { credentials: 'include' })
    const h = await res.text()
    if (!res.ok || /captcha/i.test(res.url) || /\/login/.test(res.url)) throw new Error('HTTP ' + res.status)
    const arrays = []
    for (let at = h.indexOf('"comments":['); at >= 0; at = h.indexOf('"comments":[', at + 12)) {
      try { const a = JSON.parse(sliceArray(h, at + 11) || '[]'); if (Array.isArray(a) && a.length && a[0] && 'comment' in a[0]) arrays.push(a) } catch { /* mảng hỏng: bỏ */ }
    }
    const want = hints.map(normT).filter((x) => x.length >= 3)
    const arr = arrays.find((a) => a.some((c) => want.some((w) => normT(deEnt(c.comment)).includes(w.slice(0, 60))))) ||
      arrays.sort((a, b) => b.length - a.length)[0] || []
    const title = deEnt(((h.match(/<meta[^>]+property="og:title"[^>]+content="([^"]*)"/) || h.match(/<title>([^<]*)<\/title>/) || [])[1] || '').replace(/\s*\|\s*Poshmark.*$/i, '').trim())
    return {
      title,
      comments: arr.map((c) => ({ user: c.creator_username || '', body: deEnt(c.comment || ''), at: Date.parse(c.created_at) || 0 })).sort((a, b) => a.at - b.at),
    }
  }
  // comment của khách sau comment cuối của shop = chưa trả lời
  async function readListingFast(id, shop, feed) {
    const f0 = feed[0] || {}
    const r = await fetchListing(id, f0.path, feed.map((f) => f.text))
    const comments = r.comments
    const title = f0.bundle ? `Bundle của @${f0.buyer}` : r.title
    const lastShop = comments.map((x) => x.user.toLowerCase()).lastIndexOf(shop.toLowerCase())
    const pending = comments.slice(lastShop + 1).filter((x) => x.user && x.user.toLowerCase() !== shop.toLowerCase() && x.body)
    const byBuyer = new Map()
    for (const x of pending) byBuyer.set(x.user, [...(byBuyer.get(x.user) || []), x.body])
    // thông báo có mà JSON chưa có (Poshmark trả chậm) → vẫn lấy câu trong thông báo
    if (!comments.length) for (const f of feed) byBuyer.set(f.buyer, [...(byBuyer.get(f.buyer) || []), f.text])
    return [...byBuyer].map(([buyer, texts]) => ({
      key: 'c:' + id + ':' + buyer + ':' + hash(texts.join('|')),
      kind: 'comment', buyer, title, text: texts.join('\n'), listingId: id, url: f0.path || `/listing/x-${id}`, ...(f0.bundle ? { where: 'bundle' } : {}),
    }))
  }
  async function scanCommentsFast(run) {
    await loadFeed()
    const shop = me() || (await get('shop', ''))
    const feed = feedComments()
    const byListing = new Map()
    for (const f of feed) byListing.set(f.id, [...(byListing.get(f.id) || []), f])
    const ids = [...byListing.keys()]
    run.listings = ids.length
    let i = 0
    for (const id of ids) {
      i++
      status(`Đọc comment listing ${i}/${ids.length} (từ thông báo, không mở trang)…`)
      let found
      try {
        if (!shop) throw new Error('không biết tên shop')
        found = await readListingFast(id, shop, byListing.get(id))
      } catch (e) {
        // không đọc được listing → dùng thẳng câu trong thông báo, ghi chú để người xem
        run.log.push(`listing ${id}: ${e.message} → lấy câu trong thông báo`)
        found = byListing.get(id).filter((f) => f.text).map((f) => ({
          key: 'c:' + id + ':' + f.buyer + ':' + hash(f.text), kind: 'comment', buyer: f.buyer, title: '', text: f.text,
          listingId: id, url: f.path, note: 'chưa kiểm tra shop đã trả lời chưa', ...(f.bundle ? { where: 'bundle', title: `Bundle của @${f.buyer}` } : {}),
        }))
      }
      run.found += await addItems(found)
      // mục cũ mà shop đã trả lời (trả tay trên app) → tự đóng
      if (found && !found.some((x) => x.note)) await closeAnswered(id, found.map((x) => x.key))
      await pause(700, 1600)
    }
    return feed.length
  }
  async function closeAnswered(listingId, stillOpen) {
    const box = await get(BOX, { items: {} })
    let ch = false
    for (const x of Object.values(box.items)) {
      if (x.listingId === listingId && x.status === 'new' && !stillOpen.includes(x.key)) { x.status = 'answered'; ch = true }
    }
    if (ch) await set(BOX, box)
  }
  async function scanNewsOrders() {
    await waitFor(() => document.querySelector('.news-feed__item'), 20)
    const orders = new Set()
    for (const it of document.querySelectorAll('.news-feed__item')) {
      const t = txt(it)
      if (!/sent you a message/i.test(t) || !dateOk(t)) continue
      const id = (it.querySelector('a[href*="/order/sales/"]')?.getAttribute('href') || '').match(/([0-9a-f]{24})/)?.[1]
      if (id) orders.add(id)
    }
    return [...orders].map((id) => ({ type: 'order', id }))
  }

  async function addItems(list) {
    const box = await get(BOX, { items: {} })
    let added = 0
    for (const x of list) {
      if (box.items[x.key]) continue // đã có (đang chờ / đã trả lời / bỏ qua)
      if (SPAM.test(x.text)) { box.items[x.key] = { ...x, status: 'skipped', flag: 'quảng cáo/spam', found: Date.now() }; continue }
      const flag = COMPLAINT.test(x.text) ? (x.text.match(COMPLAINT) || [])[0] : ''
      box.items[x.key] = { ...x, status: flag ? 'flagged' : 'new', flag: flag ? `có từ "${flag}" (khiếu nại/hàng chậm/trả hàng?)` : '', found: Date.now() }
      added++
    }
    await set(BOX, box)
    return added
  }

  // listing: comment của khách sau comment cuối của shop = chưa trả lời
  async function readListing(id) {
    await waitFor(() => document.querySelector('.comment-item__container, textarea[placeholder*="comment" i]'), 30)
    await sleep(1200)
    const shop = me()
    const seen = new Set()
    const list = []
    for (const c of document.querySelectorAll('.comment-item__container')) {
      const user = txt(c.querySelector('.comment-item__username')) || txt(c).split(/\s/)[0]
      const body = txt(c).replace(user, '').replace(/\s*(Nov|Dec|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct) \d{1,2}\s*Reply\s*$/i, '').replace(/\s*\d+\s*\w+ ago\s*Reply\s*$/i, '').replace(/\s*Reply\s*$/i, '').trim()
      const k = user + '|' + body
      if (seen.has(k)) continue // trang vẽ 2 lần (desktop/mobile)
      seen.add(k)
      list.push({ user, body })
    }
    const title = (document.title.split('|').slice(-2, -1)[0] || '').trim()
    const lastShop = list.map((x) => x.user).lastIndexOf(shop)
    const pending = list.slice(lastShop + 1).filter((x) => x.user && x.user !== shop)
    const byBuyer = new Map()
    for (const x of pending) byBuyer.set(x.user, [...(byBuyer.get(x.user) || []), x.body])
    return [...byBuyer].map(([buyer, texts]) => ({
      key: 'c:' + id + ':' + buyer + ':' + hash(texts.join('|')),
      kind: 'comment', buyer, title, text: texts.join('\n'), listingId: id, url: location.pathname,
    }))
  }

  // đơn: tin của khách sau tin cuối của shop = chưa trả lời
  async function readOrder(id) {
    const m = await window.PFOrderMsg.openChat()
    await sleep(1500)
    const chat = window.PFOrderMsg.readChat(m)
    m.querySelector('.simple-modal-close, .modal__close-btn')?.click()
    const lastShop = chat.map((x) => x.from).lastIndexOf('shop')
    const pending = chat.slice(lastShop + 1).filter((x) => x.from === 'buyer' && x.text)
    if (!pending.length) return []
    const block = (([...document.querySelectorAll('main *')].find((e) => !e.children.length && /^Size:/.test(txt(e)))?.parentElement?.parentElement?.innerText) || '').replace(/\s+/g, ' ')
    const buyer = (block.match(/@([\w.-]+)/) || [])[1] || ''
    const text = pending.map((x) => x.text).join('\n')
    return [{ key: 'm:' + id + ':' + hash(text), kind: 'message', buyer, title: block.split(/\s\$\d/)[0].trim(), text, orderId: id, url: location.pathname }]
  }

  async function startScan() {
    const cur = await get(RUN, null)
    if (cur?.running && Date.now() - (cur.touched || cur.started) < 10 * 60000) return status('Đang chạy rồi.')
    await set(RUN, { running: true, mode: 'scan', phase: 'comments', queue: [], i: 0, started: Date.now(), touched: Date.now(), found: 0, log: [] })
    if (location.pathname !== '/news/comment') { location.href = '/news/comment#pf-inbox-scan'; return }
    scanStep()
  }

  async function scanStep() {
    const run = await get(RUN, null)
    if (!run?.running || run.mode !== 'scan') return
    run.touched = Date.now()
    const p = location.pathname
    if (run.phase === 'comments' && p === '/news/comment') {
      status('Đang đọc thông báo News › Comments…')
      const n = await scanCommentsFast(run)
      run.log.push(`Thông báo comment: ${n} trong ${DAYS_BACK} ngày, ${run.listings} listing.`)
      run.phase = 'orders'
      await set(RUN, run)
      location.href = '/news/order#pf-inbox-scan'
      return
    }
    if (run.phase === 'orders' && p === '/news/order') {
      status('Đang đọc News › Orders (tin nhắn khách)…')
      run.queue.push(...(await scanNewsOrders()))
      run.phase = 'visit'
      await set(RUN, run)
      return visitNext(run)
    }
    if (run.phase === 'visit') {
      const q = run.queue[run.i]
      const id = p.match(/([0-9a-f]{24})/)?.[1]
      if (!q || id !== q.id) return
      status(`Đang đọc ${q.type === 'listing' ? 'comment listing' : 'tin nhắn đơn'} ${run.i + 1}/${run.queue.length}…`)
      try {
        const found = q.type === 'listing' ? await readListing(q.id) : await readOrder(q.id)
        run.found += await addItems(found)
      } catch (e) { run.log.push(`${q.type} ${q.id}: lỗi ${e.message}`) }
      run.i++
      await set(RUN, run)
      await pause(1500, 3500)
      return visitNext(run)
    }
  }

  async function visitNext(run) {
    const q = run.queue[run.i]
    if (!q) {
      run.running = false
      await set(RUN, run)
      const box = await get(BOX, { items: {} })
      box.lastScan = Date.now()
      await set(BOX, box)
      const all = Object.values(box.items)
      run.summary = `Quét xong: ${run.listings || 0} listing có comment + ${run.queue.length} đơn có tin nhắn, thêm ${run.found} mục mới. Đang chờ trả lời: ${all.filter((x) => x.status === 'new').length}, cần người: ${all.filter((x) => x.status === 'flagged').length}.`
      await set(RUN, run)
      chrome.runtime.sendMessage({ type: 'pf-report-save' }).catch(() => {})
      location.href = '/news#pf-inbox'
      return
    }
    location.href = q.type === 'listing' ? `/listing/x-${q.id}#pf-inbox-scan` : `/order/sales/${q.id}#pf-inbox-scan`
  }

  // ---------- GỬI ----------
  async function startSend() {
    const box = await get(BOX, { items: {} })
    // lấy câu đang có trong ô (phòng AI điền mà chưa kích hoạt sự kiện)
    document.querySelectorAll('#pf-inbox .pf-reply').forEach((ta) => { if (box.items[ta.dataset.key]) box.items[ta.dataset.key].reply = ta.value })
    await set(BOX, box)
    const queue = Object.values(box.items).filter((x) => x.status === 'new' && (x.reply || '').trim()).map((x) => x.key)
    if (!queue.length) return status('Chưa có câu trả lời nào được điền.', true)
    await set(RUN, { running: true, mode: 'send', queue, i: 0, started: Date.now(), touched: Date.now(), sent: 0, err: 0, log: [] })
    sendNext()
  }

  async function sendNext() {
    const run = await get(RUN, null)
    const box = await get(BOX, { items: {} })
    const key = run.queue[run.i]
    if (!key) {
      run.running = false
      run.summary = `Gửi xong: ${run.sent} câu, lỗi ${run.err}.` + (run.log.length ? '\n' + run.log.join('\n') : '')
      await set(RUN, run)
      chrome.runtime.sendMessage({ type: 'pf-report-save' }).catch(() => {})
      location.href = '/news#pf-inbox'
      return
    }
    const x = box.items[key]
    location.href = (x.kind === 'comment' ? x.url || `/listing/x-${x.listingId}` : `/order/sales/${x.orderId}`) + '#pf-inbox-send'
  }

  async function sendStep() {
    const run = await get(RUN, null)
    if (!run?.running || run.mode !== 'send') return
    const box = await get(BOX, { items: {} })
    const key = run.queue[run.i]
    const x = box.items[key]
    const id = location.pathname.match(/([0-9a-f]{24})/)?.[1]
    if (!x || id !== (x.listingId || x.orderId)) return
    run.touched = Date.now()
    status(`Đang gửi ${run.i + 1}/${run.queue.length} cho @${x.buyer}…`)
    try {
      let reply = x.reply.trim()
      const why = window.PFMsg.checkText(reply)
      if (why) throw Object.assign(new Error('câu trả lời có ' + why), { flag: true })
      if (x.kind === 'comment') {
        if (!reply.toLowerCase().startsWith('@' + x.buyer.toLowerCase())) reply = '@' + x.buyer + ' ' + reply
        await postComment(reply)
      } else {
        await window.PFOrderMsg.sendOnPage(reply)
      }
      x.status = 'sent'; x.reply = reply; x.sentAt = Date.now()
      run.sent++
      await addTodo(x)
    } catch (e) {
      run.err++
      run.log.push(`@${x.buyer}: ${e.message}`)
      if (e.flag) { x.status = 'flagged'; x.flag = e.message }
    }
    box.items[key] = x
    await set(BOX, box)
    run.i++
    await set(RUN, run)
    await pause(8000, 20000)
    sendNext()
  }

  // câu trả lời hứa làm listing riêng (size/màu) → ghi vào việc cần làm trong báo cáo
  const PROMISE = /\b(make|create|set up|put up|post)\b[^.!?]{0,40}\blisting\b|\blisting (in|for|with) your\b|\b(custom|new|separate|special) listing\b/i
  async function addTodo(x) {
    if (!PROMISE.test(x.reply || '')) return
    const todo = await get('pfTodo', [])
    if (todo.some((t) => t.id === x.key)) return
    const what = /colou?r/i.test(x.text + x.reply) ? 'Tạo listing màu riêng' : /\bsize|xl|xxl|2x|3x|small|medium|large\b/i.test(x.text + x.reply) ? 'Tạo listing size riêng' : 'Tạo listing riêng'
    todo.push({ id: x.key, what, buyer: x.buyer, title: x.title, text: x.text, reply: x.reply, url: x.url, at: Date.now(), done: false })
    await set('pfTodo', todo)
  }

  async function postComment(text) {
    const ta = await waitFor(() => [...document.querySelectorAll('textarea')].find((t) => /comment/i.test(t.placeholder || '') && t.getClientRects().length), 30)
    if (!ta) throw new Error('không thấy ô comment')
    ta.scrollIntoView({ block: 'center' })
    ta.click()
    await pause(500, 1000)
    ta.focus()
    document.execCommand('selectAll', false)
    document.execCommand('insertText', false, text)
    if (ta.value !== text) {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, text)
      ta.dispatchEvent(new Event('input', { bubbles: true }))
    }
    await pause(600, 1200)
    const form = ta.closest('form') || document
    const send = [...form.querySelectorAll('button')].find((b) => txt(b) === 'Send' && b.getClientRects().length)
    if (!send) throw new Error('không thấy nút Send')
    send.click()
    for (let i = 0; i < 25; i++) {
      await sleep(400)
      if ([...document.querySelectorAll('.comment-item__container')].some((c) => txt(c).includes(text.slice(0, 40)))) return
    }
    throw new Error('không thấy comment hiện lên')
  }

  // ---------- điều phối ----------
  async function route() {
    const h = location.hash
    const p = location.pathname
    if (h === '#pf-inbox-scan') {
      const run = await get(RUN, null)
      if (p === '/news/comment' && !(run?.running && run.mode === 'scan' && run.phase !== 'comments')) {
        if (!document.documentElement.dataset.pfInboxAuto) {
          document.documentElement.dataset.pfInboxAuto = '1'
          document.documentElement.dataset.pfVersion = chrome.runtime.getManifest().version
          if (!(run?.running && run.mode === 'scan')) return startScan()
        }
      }
      return scanStep()
    }
    if (h === '#pf-inbox-send') return sendStep()
    if (h === '#pf-inbox' && p.startsWith('/news')) {
      document.documentElement.dataset.pfVersion = chrome.runtime.getManifest().version
      await renderPanel()
      const run = await get(RUN, null)
      status(run?.summary || 'Sẵn sàng.', !run?.running)
    }
  }
  window.PFInbox = { open: () => { location.href = '/news#pf-inbox' }, _t: { SPAM, feedComments, sliceArray, fetchListing, readListingFast, scanCommentsFast, addItems, PROMISE, COMPLAINT, RULES } } // _t: cho bộ kiểm thử

  let last = ''
  setInterval(() => { if (location.href !== last) { last = location.href; route() } }, 1000)
})()
