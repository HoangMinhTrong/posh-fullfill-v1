// Posh NFG – nhắn khách theo đơn (chat "Message Buyer" trên trang đơn).
// 1) Cảm ơn lúc tải label: content.js gọi window.PFOrderMsg.send(orderId, 'thanks', info) trên trang đơn #pf-auto.
// 2) Nhắn theo trạng thái: mở /seller-hub/sales#pf-msg-run (nút trên panel, hoặc lịch tự chạy).
//    Đơn chuyển In Transit → báo đang đi; Delivered → hỏi tình trạng; Order Complete → xin 5 sao + love note.
//    Mỗi trạng thái chỉ nhắn 1 lần / đơn; trạng thái đã qua thì không nhắn bù. Đơn có khiếu nại/inquiry → không nhắn, báo người.
// Trạng thái cho tác vụ theo lịch: <html data-pf-msg-status> / data-pf-msg-done="1".

;(() => {
  const SENT = 'pfMsgSent' // { orderId: { thanks: 'yyyy-mm-dd', transit, delivered, complete } }
  const RUN = 'pfMsgRun'
  const ORDER = ['thanks', 'transit', 'delivered', 'complete']
  const MAX_PER_RUN = 30
  const DAYS_BACK = 14
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const pause = (a, b) => sleep(a + Math.random() * (b - a))
  const txt = (e) => (e?.innerText || e?.textContent || '').trim()
  const today = () => new Date().toISOString().slice(0, 10)
  const get = async (k, d) => (await chrome.storage.local.get(k))[k] ?? d
  const set = (k, v) => chrome.storage.local.set({ [k]: v })
  const ORDER_RE = /\/order\/sales\/([a-f0-9]{24})/i

  function status(text, done) {
    const d = document.documentElement.dataset
    d.pfMsgStatus = text
    if (done) d.pfMsgDone = '1'
    let box = document.getElementById('pf-msg-box')
    if (!box) {
      box = document.createElement('div')
      box.id = 'pf-msg-box'
      box.style.cssText = 'position:fixed;top:80px;right:16px;z-index:2147483647;max-width:360px;background:#fff;color:#222;border:1px solid #ccc;border-radius:10px;padding:8px 12px;font:12px/1.45 -apple-system,Segoe UI,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.18);white-space:pre-wrap'
      document.body.appendChild(box)
    }
    box.textContent = '💬 ' + text
  }

  async function typeInto(el, value) {
    el.focus()
    document.execCommand('selectAll', false)
    document.execCommand('insertText', false, value)
    if (el.value !== value) {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }))
  }

  const chatModal = () => [...document.querySelectorAll('.simple-modal, .modal')].find((m) => m.querySelector('textarea[placeholder*="Send a message" i]'))

  // Mở khung chat của đơn: "Message Buyer" (chưa có hội thoại) hoặc "View Conversation" (đã có)
  async function openChat() {
    let m = chatModal()
    if (m) return m
    let btn
    for (let i = 0; i < 30 && !(btn = document.querySelector('[data-et-name="create_order_chat"], [data-et-name="view_order_chat"]')); i++) await sleep(400)
    if (!btn) throw new Error('không thấy nút Message Buyer / View Conversation')
    btn.click()
    for (let i = 0; i < 25 && !(m = chatModal()); i++) await sleep(400)
    if (!m) throw new Error('không mở được khung chat')
    await sleep(1200)
    return m
  }

  // Đọc hội thoại: [{from:'buyer'|'shop', text}] (chat-bubble-new--receiver = tin của khách)
  function readChat(m) {
    return [...m.querySelectorAll('.chat-bubble-new')].map((b) => ({
      from: /--receiver/.test(b.className) ? 'buyer' : 'shop',
      text: txt(b).replace(/\n?\s*(\d+ (sec|min|hour|day|week|month)s? ago|just now|yesterday)\s*$/i, '').trim(),
    }))
  }

  // Gửi 1 tin vào chat của đơn đang mở. Trả về text đã gửi.
  async function sendOnPage(text) {
    const why = window.PFMsg.checkText(text)
    if (why) throw new Error('câu có nội dung Poshmark không cho phép (' + why + ')')
    const m = await openChat()
    await pause(1200, 2200)
    const ta = m.querySelector('textarea')
    ta.click()
    await typeInto(ta, text)
    await pause(700, 1500)
    const send = m.querySelector('[data-et-name="add_message"]') || [...m.querySelectorAll('.btn, button')].find((b) => txt(b) === 'Send')
    if (!send) throw new Error('không thấy nút Send')
    send.click()
    for (let i = 0; i < 25; i++) {
      await sleep(400)
      if (txt(m).includes(text.slice(0, 35)) && !ta.value) break
    }
    if (!txt(m).includes(text.slice(0, 35))) throw new Error('đã bấm Send nhưng không thấy tin hiện lên')
    await pause(800, 1500)
    m.querySelector('.simple-modal-close, .modal__close-btn')?.click()
    return text
  }

  function pageInfo() {
    // khối sản phẩm: "<tên áo> $15.00 Size: XL @buyer"
    const leaf = [...document.querySelectorAll('main *')].find((e) => !e.children.length && /^Size:/.test(txt(e)))
    const block = (leaf?.parentElement?.parentElement?.innerText || '').replace(/\s+/g, ' ')
    const t = document.querySelector('main')?.innerText || ''
    return {
      buyer: (block.match(/@([\w.-]+)/) || t.match(/@([\w.-]+)/) || [])[1] || '',
      title: block.split(/\s\$\d/)[0].trim(),
      size: ((block.match(/Size:\s*([A-Z0-9]{1,4})\b/) || [])[1] || ''),
    }
  }

  // Có khiếu nại / inquiry / trả hàng → không nhắn tự động
  const hasIssue = () => /(inquiry (was )?(opened|submitted|in progress)|case (is )?open|return request|refund (request|issued)|item not as described|open(ed)? a case)/i.test(document.querySelector('main')?.innerText || '')

  async function sendStage(orderId, stage, info = {}) {
    const sent = await get(SENT, {})
    if (sent[orderId]?.[stage]) return { skipped: 'đã nhắn ' + stage }
    if (hasIssue()) return { skipped: 'đơn có khiếu nại/inquiry — để người xử lý', issue: true }
    const i = { ...pageInfo(), ...Object.fromEntries(Object.entries(info).filter(([, v]) => v)) }
    const text = await window.PFMsg.compose(stage, i)
    await sendOnPage(text)
    const s2 = await get(SENT, {})
    s2[orderId] = { ...(s2[orderId] || {}), [stage]: today() }
    await set(SENT, s2)
    return { text }
  }
  window.PFOrderMsg = { sendStage, sendOnPage, openChat, readChat, chatModal }

  // ---------- lượt nhắn theo trạng thái ----------
  // đơn đã in label mà USPS chưa quét → báo "Cần xử lý" khi quá 3 ngày
  async function notTransit(o, yes) {
    const m = await get('pfNotTransit', {})
    if (yes) m[o.id] = { buyer: o.buyer, title: o.title, date: o.date, checked: Date.now() }
    else if (!m[o.id]) return
    else delete m[o.id]
    await set('pfNotTransit', m)
  }

  function scanSalesRows() {
    const seen = new Map()
    for (const a of document.querySelectorAll('a[href*="/order/sales/"]')) {
      const id = a.getAttribute('href').match(ORDER_RE)?.[1]
      if (!id || seen.has(id)) continue
      const row = a.closest('tr, [role="row"], li, .sales-table__row') || a.parentElement?.parentElement
      const t = (row?.innerText || '').replace(/\s+/g, ' ')
      const st = /Order Complete/i.test(t) ? 'complete' : /\bDelivered\b/i.test(t) ? 'delivered' : /\bShipped\b|In Transit/i.test(t) ? 'shipped' : ''
      const dm = t.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),\s+(\d{4})/i)
      const date = dm ? new Date(`${dm[1]} ${dm[2]}, ${dm[3]}`) : null
      seen.set(id, {
        id, st, date: date ? date.getTime() : 0,
        buyer: (t.match(/@([\w.-]+)/) || [])[1] || '',
        title: t.split(/\sSize:/)[0].trim(),
        size: ((t.match(/Size:\s*([A-Z0-9]{1,4})\b/) || [])[1] || ''),
      })
    }
    return [...seen.values()]
  }

  async function startRun() {
    const cur = await get(RUN, null)
    if (cur?.running && Date.now() - (cur.touched || cur.started) < 10 * 60000) return status('Đang chạy rồi.')
    status('Đang đọc danh sách đơn…')
    for (let i = 0; i < 40 && !document.querySelector('a[href*="/order/sales/"]'); i++) await sleep(500)
    for (let i = 0; i < 3; i++) { window.scrollTo(0, document.body.scrollHeight); await sleep(1000) }
    window.scrollTo(0, 0)
    const sent = await get(SENT, {})
    const since = Date.now() - DAYS_BACK * 86400000
    const later = (id, stage) => ORDER.slice(ORDER.indexOf(stage)).some((s) => sent[id]?.[s])
    const queue = scanSalesRows()
      .filter((o) => o.st && o.date >= since)
      .map((o) => ({ ...o, want: o.st === 'shipped' ? 'transit' : o.st }))
      .filter((o) => !later(o.id, o.want))
      // đơn vừa tải label hôm nay chưa thể đi → bỏ
      .filter((o) => !(o.want === 'transit' && Date.now() - o.date < 86400000))
      .slice(0, MAX_PER_RUN)
    const run = { running: true, queue, i: 0, started: Date.now(), log: [], stats: { sent: 0, skip: 0, err: 0, issue: 0 } }
    await set(RUN, run)
    if (!queue.length) return finish('Không có đơn nào cần nhắn.')
    status(`${queue.length} đơn cần kiểm tra. Bắt đầu…`)
    location.href = `/order/sales/${queue[0].id}#pf-msg`
  }

  async function step(run) {
    const id = location.pathname.match(ORDER_RE)?.[1]
    const o = run.queue[run.i]
    if (!o || id !== o.id) return
    const tag = '@' + (o.buyer || id)
    status(`Đơn ${run.i + 1}/${run.queue.length} ${tag}: đang đọc…`)
    for (let i = 0; i < 40 && !document.querySelector('[data-et-name="create_order_chat"], [data-et-name="view_order_chat"]'); i++) await sleep(500)
    await pause(1500, 2500)
    let stage = o.want
    if (stage === 'transit') {
      // trang Sales chỉ ghi "Shipped" → xem thanh hành trình trên trang đơn
      const cur = txt(document.querySelector('[class*="order-journey__marker--in-progress"] [class*="title"]'))
      const done = [...document.querySelectorAll('[class*="order-journey__marker--completed"] [class*="title"], [class*="order-journey__marker--complete"] [class*="title"]')].map(txt)
      if (!/in transit/i.test(cur) && !done.some((x) => /in transit/i.test(x))) {
        await notTransit(o, true)
        return next(run, `${tag}: chưa In Transit, để lần sau`, 'skip')
      }
    }
    await notTransit(o, false)
    try {
      const r = await sendStage(o.id, stage, { buyer: o.buyer, title: o.title, size: o.size })
      if (r.skipped) return next(run, `${tag}: ${r.skipped}`, r.issue ? 'issue' : 'skip')
      return next(run, `${tag} [${stage}]: ${r.text}`, 'sent')
    } catch (e) {
      return next(run, `${tag}: LỖI ${e.message}`, 'err')
    }
  }

  async function next(run, line, kind) {
    run.touched = Date.now()
    run.log = [...(run.log || []), line].slice(-200)
    run.stats[kind] = (run.stats[kind] || 0) + 1
    run.i++
    await set(RUN, run)
    if (run.i >= run.queue.length) return finish()
    status(`${line}\n→ nghỉ chút rồi sang đơn ${run.i + 1}/${run.queue.length}`)
    await pause(kind === 'sent' ? 20000 : 4000, kind === 'sent' ? 50000 : 8000)
    const again = await get(RUN, null)
    if (!again?.running) return status('Đã dừng.', true)
    location.href = `/order/sales/${run.queue[run.i].id}#pf-msg`
  }

  async function finish(msg) {
    const run = await get(RUN, null)
    const s = run?.stats || {}
    const text = msg || `Xong: nhắn ${s.sent || 0} đơn, bỏ qua ${s.skip || 0}, có khiếu nại ${s.issue || 0}, lỗi ${s.err || 0}.`
    if (run) { run.running = false; run.summary = text; await set(RUN, run) }
    chrome.runtime.sendMessage({ type: 'pf-report-save' }).catch(() => {})
    if (!/\/seller-hub\/sales/.test(location.pathname)) location.href = '/seller-hub/sales#pf-msg-done'
    else status(text + '\n' + (run?.log || []).slice(-15).join('\n'), true)
  }

  async function route() {
    const p = location.pathname
    const run = await get(RUN, null)
    if (p.startsWith('/seller-hub/sales') && location.hash === '#pf-msg-run' && !document.documentElement.dataset.pfMsgAuto) {
      document.documentElement.dataset.pfMsgAuto = '1'
      document.documentElement.dataset.pfVersion = chrome.runtime.getManifest().version
      return startRun()
    }
    if (p.startsWith('/seller-hub/sales') && location.hash === '#pf-msg-done' && run) {
      return status((run.summary || 'Xong.') + '\n' + (run.log || []).slice(-15).join('\n'), true)
    }
    if (ORDER_RE.test(p) && location.hash === '#pf-msg' && run?.running) {
      if (Date.now() - run.started > 3 * 3600000) { run.running = false; await set(RUN, run); return }
      step(run)
    }
  }

  let last = ''
  setInterval(() => { if (location.href !== last) { last = location.href; route() } }, 1000)
})()
