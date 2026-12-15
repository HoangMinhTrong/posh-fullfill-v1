// Posh NFG – Danh sách "Cần xử lý" + thống kê cho bảng điều khiển và số trên icon (không ghi file).
// Chỉ đọc chrome.storage.local; không sửa gì trên Poshmark.
// Nguồn: pfInbox (hộp thư), pfTodo (việc đã hứa khách), pfFulfillLast (lấy đơn), pfMsgRun (nhắn trạng thái),
//        pfBundleRun (bundle/offer), pfListLast (đăng listing), pfInboxRun (lượt quét/gửi hộp thư).

;(function (root) {
  const KEYS = ['shop', 'pfInbox', 'pfTodo', 'pfFulfillLast', 'pfMsgRun', 'pfBundleRun', 'pfListLast', 'pfInboxRun', 'pfFollowRun', 'pfFollow',
    'pfOrders', 'pfNotTransit', 'pfOffersRun', 'pfOffersHist']
  const DAY = 86400000
  const ageDays = (t, now = Date.now()) => { const ms = typeof t === 'number' ? t : Date.parse(t); return ms ? Math.floor((now - ms) / DAY) : 0 }
  const localDay = (t) => { const x = new Date(typeof t === 'number' ? t : Date.parse(t) || 0); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
  // ngày đơn 'YYYY-MM-DD' (trang Sales) hoặc số ms → ms giữa ngày (tránh lệch múi giờ)
  const orderMs = (d) => (typeof d === 'number' ? d : /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? Date.parse(d + 'T12:00:00') : Date.parse(d) || 0)

  // Thống kê nhanh
  function stats(d, now = Date.now()) {
    const orders = Object.values(d.pfOrders || {})
    const today = localDay(now)
    const in7 = orders.filter((o) => now - orderMs(o.date) < 7 * DAY)
    const earn7 = in7.reduce((s, o) => s + (Number(o.earning) || 0), 0)
    const buyers30 = new Set(orders.filter((o) => now - orderMs(o.date) < 30 * DAY).map((o) => (o.buyer || '').toLowerCase()).filter(Boolean))
    const commenters = new Set(Object.values(d.pfInbox?.items || {}).filter((x) => x.kind === 'comment' && now - (x.found || 0) < 30 * DAY).map((x) => (x.buyer || '').toLowerCase()).filter(Boolean))
    const conv = [...commenters].filter((u) => buyers30.has(u)).length
    const off7 = (d.pfOffersHist || []).filter((x) => now - (x.at || 0) < 7 * DAY)
    return {
      ordersToday: orders.filter((o) => localDay(orderMs(o.date)) === today).length,
      orders7: in7.length,
      earn7: Math.round(earn7 * 100) / 100,
      commenters: commenters.size,
      commentToOrder: commenters.size ? Math.round((conv / commenters.size) * 100) : null,
      commentBuyers: conv,
      accepted7: off7.filter((x) => x.act === 'accept').length,
      countered7: off7.filter((x) => x.act === 'counter').length,
      followsToday: d.pfFollow?.day?.date === new Date(now).toISOString().slice(0, 10) ? d.pfFollow.day.n : 0,
    }
  }
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const ago = (t) => {
    if (!t) return 'chưa chạy'
    const m = Math.round((Date.now() - (typeof t === 'number' ? t : Date.parse(t))) / 60000)
    if (m < 1) return 'vừa xong'
    if (m < 60) return `${m} phút trước`
    if (m < 1440) return `${Math.round(m / 60)} giờ trước`
    return `${Math.round(m / 1440)} ngày trước`
  }
  const P = 'https://poshmark.com'
  const abs = (u) => (!u ? '' : /^https?:/.test(u) ? u : P + u)

  async function load() {
    return chrome.storage.local.get(KEYS)
  }

  // → { shop, at, counts, groups: [{ id, title, level: 'red'|'amber'|'blue'|'green', items: [{ text, sub, url, key }] }], runs: [...] }
  function build(d) {
    const items = Object.values(d.pfInbox?.items || {})
    const red = items.filter((x) => x.status === 'flagged').sort((a, b) => (b.found || 0) - (a.found || 0))
    const open = items.filter((x) => x.status === 'new').sort((a, b) => (b.found || 0) - (a.found || 0))
    const todo = (d.pfTodo || []).filter((x) => !x.done)
    const list = d.pfListLast || {}
    const ful = d.pfFulfillLast || {}
    const msg = d.pfMsgRun || {}
    const bun = d.pfBundleRun || {}
    const issues = (msg.log || []).filter((l) => /khiếu nại|inquiry|return/i.test(l))
    const groups = []

    groups.push({
      id: 'complaint', level: 'red', title: 'Khiếu nại / hàng chậm / trả hàng — người xử lý',
      empty: 'Không có khiếu nại nào.',
      items: [
        ...red.map((x) => ({ key: x.key, text: `@${x.buyer}: “${x.text.slice(0, 220)}”`, sub: `${x.where === 'bundle' ? 'Comment bundle' : x.kind === 'comment' ? 'Comment' : 'Tin nhắn đơn'} · ${x.title || ''} · ${x.flag || ''}`, url: abs(x.url) })),
        ...issues.map((l) => ({ text: l, sub: 'Nhắn trạng thái: đơn có inquiry/khiếu nại, chưa nhắn' })),
      ],
    })
    // đơn trễ: chưa tải label ≥ 2 ngày, hoặc in label rồi mà USPS chưa quét ≥ 3 ngày (Poshmark phạt khi gửi trễ)
    const late = [
      ...Object.entries(d.pfOrders || {}).filter(([, o]) => o.needsShip && ageDays(orderMs(o.date)) >= 2)
        .map(([id, o]) => ({ text: `Chưa ship ${ageDays(orderMs(o.date))} ngày: @${o.buyer} – ${(o.title || '').slice(0, 60)}`, sub: 'Chưa tải label — chạy "Lấy đơn & tải label" hoặc mở đơn', url: abs('/order/sales/' + id) })),
      ...Object.entries(d.pfNotTransit || {}).filter(([, o]) => ageDays(orderMs(o.date)) >= 3)
        .map(([id, o]) => ({ text: `In label ${ageDays(orderMs(o.date))} ngày, USPS chưa quét: @${o.buyer} – ${(o.title || '').slice(0, 60)}`, sub: 'Kiểm tra gói đã gửi chưa / đã quét ở bưu cục chưa', url: abs('/order/sales/' + id) })),
    ]
    groups.push({ id: 'late', level: 'red', title: 'Đơn trễ — gửi ngay để tránh bị phạt', empty: 'Không có đơn trễ.', items: late })
    groups.push({
      id: 'todo', level: 'amber', title: 'Đã hứa khách — cần làm',
      empty: 'Không có việc nào đã hứa.',
      items: todo.map((x) => ({ key: x.id, todo: true, text: `${x.what} cho @${x.buyer}`, sub: `Khách: “${(x.text || '').slice(0, 160)}” · Đã trả lời: “${(x.reply || '').slice(0, 160)}”`, url: abs(x.url) })),
    })
    groups.push({
      id: 'reply', level: 'amber', title: 'Khách hỏi chưa trả lời',
      empty: d.pfInbox?.lastScan ? 'Đã trả lời hết.' : 'Chưa quét hộp thư lần nào.',
      items: open.map((x) => ({ key: x.key, text: `@${x.buyer}: “${x.text.slice(0, 220)}”`, sub: `${x.where === 'bundle' ? 'Comment bundle' : x.kind === 'comment' ? 'Comment' : 'Tin nhắn đơn'} · ${x.title || ''}${x.note ? ' · ' + x.note : ''}`, url: abs(x.url) })),
    })
    groups.push({
      id: 'listing', level: 'blue', title: 'Đăng listing — cần kiểm tra',
      empty: list.at ? 'Lượt đăng gần nhất không có lỗi.' : 'Chưa đăng lượt nào bằng extension.',
      items: [
        ...(list.check || []).map((x) => ({ text: `Kiểm tra closet: “${x.title}”`, sub: x.note || 'đã bấm List nhưng không chắc đã lên — đừng đăng lại trước khi xem closet' })),
        ...(list.failed || []).map((x) => ({ text: `Chưa đăng: “${x.title}”`, sub: x.note })),
      ],
    })
    groups.push({
      id: 'fulfill', level: 'blue', title: 'Lấy đơn & label — lỗi',
      empty: ful.at ? 'Lượt gần nhất không có lỗi.' : 'Chưa lấy đơn lần nào.',
      items: (ful.errors || []).map((e) => ({ text: e, sub: 'Mở đơn trên Seller Hub để tải label tay' })),
    })

    const fol = d.pfFollowRun || {}
    const offr = d.pfOffersRun || {}
    const auto = [
      ...(fol.stop ? [{ text: `Auto follow dừng: ${fol.stop}`, sub: 'Mở Poshmark xem có captcha/giới hạn không, chờ vài giờ rồi chạy lại' }] : []),
      ...(offr.stop ? [{ text: `Xử lý offer dừng: ${offr.stop}`, sub: 'Mở Offers › Action Needed kiểm tra offer đó' }] : []),
      ...(offr.running ? [] : (offr.skipped || []).filter((x) => /bundle|không đọc/.test(x.why)).map((x) => ({ text: `Offer cần người: ${x.why}`, sub: x.tag, url: abs(x.url) }))),
      ...(offr.err || []).map((e) => ({ text: `Offer lỗi: ${e}` })),
    ]
    if (auto.length) groups.push({ id: 'auto', level: 'blue', title: 'Tác vụ tự động cần xem', empty: '', items: auto })
    const runs = [
      { id: 'fulfill', name: 'Lấy đơn & tải label', at: ful.at, text: ful.at ? `${ful.ok}/${ful.total} label${ful.folder ? ' → ' + ful.folder : ''}` : '' },
      { id: 'inbox', name: 'Hộp thư khách', at: d.pfInbox?.lastScan, text: d.pfInboxRun?.summary || '' },
      { id: 'msg', name: 'Nhắn theo trạng thái', at: msg.started, text: msg.running ? 'Đang chạy…' : msg.summary || '' },
      { id: 'bundle', name: 'Bundle + offer', at: bun.started, text: bun.summary || '' },
      { id: 'follow', name: 'Auto follow', at: fol.started, text: fol.running ? 'Đang chạy…' : [(fol.summary || '').split('\n')[0], d.pfFollow?.day?.date === new Date().toISOString().slice(0, 10) ? `hôm nay ${d.pfFollow.day.n} người` : ''].filter(Boolean).join(' · ') },
      { id: 'offers', name: 'Xử lý offer khách', at: offr.started, text: offr.running ? 'Đang chạy…' : (offr.summary || '').split('\n')[0] },
      { id: 'list', name: 'Đăng listing', at: list.at, text: list.at ? `Đăng ${list.ok}/${list.total} mẫu (${list.shop || ''})` : '' },
    ]
    const n = (id) => groups.find((g) => g.id === id)?.items.length || 0
    const counts = { red: n('complaint') + n('late'), todo: n('todo'), reply: n('reply'), check: n('listing') + n('fulfill') + n('auto') }
    return { shop: d.shop || '', at: Date.now(), counts, groups, runs, stats: stats(d) }
  }

  root.PFReport = { load, build, ago, esc, stats }
})(typeof self !== 'undefined' ? self : window)
