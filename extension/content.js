// Posh NFG – content script
// 1) Trang Seller Hub → Sales: hiện bảng "Lấy đơn" để chọn đơn mới và chạy.
// 2) Trang /order/sales/<id>#pf-auto (hoặc #pf-auto-nothanks = không nhắn cảm ơn): tự bấm Download label + gửi chi tiết đơn về background.

const ORDER_RE = /\/order\/sales\/([a-f0-9]{24})/i
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
function toISO(text) {
  if (!text) return ''
  let m = text.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i)
  if (m) return `${m[3]}-${String(MONTHS[m[1].toLowerCase().slice(0, 3)]).padStart(2, '0')}-${m[2].padStart(2, '0')}`
  m = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/)
  if (m) {
    const y = m[3].length === 2 ? '20' + m[3] : m[3]
    return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  }
  return ''
}
const money = (s) => (s ? Number(s.replace(/[$,]/g, '')) : undefined)
const cleanImg = (src) => (src || '').split('?')[0]

function detectShop() {
  // closet của tài khoản đang đăng nhập (menu người dùng), fallback giá trị đã lưu
  const a = document.querySelector('a[href*="/closet/"][class*="user"], header a[href*="/closet/"], nav a[href*="/closet/"]')
  return a ? a.getAttribute('href').split('/closet/')[1].split(/[/?#]/)[0] : ''
}

// ---------- Trang Sales ----------
function scanSales() {
  const seen = new Map()
  for (const a of document.querySelectorAll('a[href*="/order/sales/"]')) {
    const id = a.getAttribute('href').match(ORDER_RE)?.[1]
    if (!id || seen.has(id)) continue
    const row = a.closest('tr, [role="row"], li, .sales-table__row') || a.parentElement?.parentElement
    const text = row?.innerText || a.innerText
    const amounts = [...text.matchAll(/\$\s?[\d,]+(?:\.\d{1,2})?/g)].map((x) => money(x[0]))
    const img = row?.querySelector('img[src*="/posts/"]')
    const titleEl = row?.querySelector('a[href*="/listing/"]') || a
    // Dòng còn nút "Download label" = đơn chưa ship
    const needsShip = !!row && [...row.querySelectorAll('button, [role=button], a')].some((b) => /download\s*label/i.test(b.innerText || ''))
    seen.set(id, {
      orderId: id,
      buyer: (text.match(/@([\w.-]+)/) || [])[1] || '',
      title: (titleEl.innerText || titleEl.getAttribute('title') || '').trim().split('\n')[0],
      size: ((text.match(/Size:?\s*([^\n|]+)/i) || [])[1] || '').trim(),
      price: amounts[0],
      earning: amounts.length > 1 ? amounts[amounts.length - 1] : undefined,
      date: toISO(text),
      image: cleanImg(img?.src),
      status: needsShip ? 'Cần ship' : (text.match(/\b(Sold|Shipped|In Transit|Delivered|Order Complete|Cancelled|Canceled)/i) || [])[0] || 'Không có nút Download label',
      needsShip,
    })
  }
  return [...seen.values()]
}

// Đơn mà extension ĐÃ tải label ở lượt trước (pfOrders[id].labelAt) vẫn có thể còn nút "Download label" trên trang Sales
// tới khi bưu điện quét → không coi là "Cần ship" nữa, để lượt sau không tải lại và không lọt vào orders.json ngày mới.
async function markDownloaded(list) {
  const { pfOrders = {} } = await chrome.storage.local.get('pfOrders')
  for (const o of list) {
    const at = pfOrders[o.orderId]?.labelAt
    if (at && o.needsShip) {
      o.needsShip = false
      o.labelAt = at
      o.status = `Đã tải label ${new Date(at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`
    }
  }
  return list
}

// Ghi đơn thấy trên trang Sales → nhắc đơn trễ + thống kê (giữ 60 ngày)
async function recordOrders(list) {
  if (!list.length) return
  const { pfOrders = {} } = await chrome.storage.local.get('pfOrders')
  const now = Date.now()
  for (const o of list) {
    const prev = pfOrders[o.orderId] || {}
    pfOrders[o.orderId] = { ...prev, buyer: o.buyer, title: o.title, date: o.date || prev.date, price: o.price, earning: o.earning, status: o.status, needsShip: o.needsShip, seen: now }
  }
  for (const [k, v] of Object.entries(pfOrders)) if (now - (Date.parse(v.date) || v.seen || now) > 60 * 86400000) delete pfOrders[k]
  await chrome.storage.local.set({ pfOrders })
}

function panel() {
  if (document.getElementById('pf-panel')) return
  const host = document.createElement('div')
  host.id = 'pf-panel'
  host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647'
  const box = host.attachShadow({ mode: 'open' })
  box.innerHTML = `
    <style>
      :host{all:initial}
      .wrap{width:380px;max-height:70vh;display:flex;flex-direction:column;box-sizing:border-box;
        background:#fff;color:#222;border:1px solid #ebe6e2;border-radius:16px;box-shadow:0 12px 40px rgba(31,27,26,.22);font:13px/1.4 -apple-system,Segoe UI,sans-serif}
      header{display:flex;gap:8px;align-items:center;padding:10px 12px;border-bottom:1px solid #eee;font-weight:600}
      .body{overflow:auto;padding:8px 12px;flex:1;min-height:40px}
      label.o{display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-bottom:1px solid #f3f3f3;cursor:pointer}
      label.o input{width:16px;height:16px;margin:2px 0 0;flex:none}
      .muted{color:#888;font-size:12px}
      button{font:inherit;padding:5px 10px;border-radius:8px;border:1px solid #ccc;background:#fff;color:#222;cursor:pointer;white-space:nowrap}
      button:disabled{opacity:.45;cursor:not-allowed}
      button.p{background:#8b1e3f;color:#fff;border-color:#8b1e3f}
      footer{padding:8px 12px;border-top:1px solid #eee;display:grid;gap:6px}
      .r{display:flex;gap:6px;align-items:center}
      .r input{flex:1;min-width:0;font:inherit;padding:4px 6px;border:1px solid #ccc;border-radius:6px}
      .r button.p{flex:1}
      pre{white-space:pre-wrap;margin:0;font:12px/1.4 -apple-system,Segoe UI,sans-serif;color:#444}
    </style>
    <div class="wrap">
    <header><span style="width:24px;height:24px;border-radius:7px;background:linear-gradient(135deg,#8b1e3f,#d0587e);color:#fff;display:grid;place-items:center;font-size:8.5px;font-weight:800">NFG</span>Posh NFG <span style="flex:1"></span><button id="pf-dash" title="Mở bảng điều khiển (việc cần xử lý, đăng listing)">🏠 Bảng điều khiển</button><button id="pf-min">–</button></header>
    <div class="body"><div class="muted">Bấm "Quét đơn" để tìm đơn chưa ship trên trang này.</div></div>
    <footer>
      <div class="r">Shop <input type="text" id="pf-shop" placeholder="closet name"><button id="pf-diag" title="Chỉ đọc trang, không tải gì">Copy chẩn đoán</button></div>
      <div class="r">Ngày <input type="date" id="pf-date" title="Chỉ quét đơn của ngày này. Để trống = mọi đơn trên trang"><button id="pf-date-clear" title="Bỏ chọn ngày = quét mọi ngày">✕</button><button id="pf-scan" class="p">Quét đơn</button></div>
      <div class="r"><button id="pf-all" disabled style="flex:1">☑ Tick tất cả</button><button id="pf-none" disabled style="flex:1">☐ Bỏ tick tất cả</button></div>
      <div class="r"><button id="pf-run" class="p" disabled style="flex:1" title="Tải label các đơn đã tick rồi nhắn cảm ơn khách">Tải label + cảm ơn</button><button id="pf-run-nt" disabled style="flex:1" title="Chỉ tải label, không nhắn gì cho khách">Tải label, không cảm ơn</button></div>
      <div class="r"><button id="pf-msgrun" style="flex:1">💬 Nhắn theo trạng thái</button><button id="pf-inboxbtn" style="flex:1">📥 Hộp thư khách</button></div>
      <pre id="pf-status"></pre>
    </footer>
    </div>`
  document.body.appendChild(host)
  const body = box.querySelector('.body')
  const shopInput = box.querySelector('#pf-shop')
  chrome.storage.local.get('shop').then(({ shop }) => { shopInput.value = detectShop() || shop || '' })
  box.querySelector('#pf-dash').onclick = () => chrome.runtime.sendMessage({ type: 'pf-open-dash' })
  box.querySelector('#pf-min').onclick = () => { body.style.display = body.style.display === 'none' ? '' : 'none' }

  box.querySelector('#pf-diag').onclick = async () => {
    const st = box.querySelector('#pf-status')
    const links = [...document.querySelectorAll('a[href*="/order/sales/"]')]
    const firstRow = links[0]?.closest('tr, [role="row"], li') || links[0]?.parentElement?.parentElement?.parentElement
    const btns = [...document.querySelectorAll('button, [role=button]')].map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 40)
    const html = (firstRow?.outerHTML || '')
      .replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>')
      .replace(/\s(style|data-v-[\w-]+)="[^"]*"/g, '')
      .slice(0, 6000)
    const report = [
      'PF-DIAG v' + chrome.runtime.getManifest().version,
      'url: ' + location.pathname,
      'shop detect: ' + detectShop(),
      'closet links: ' + [...document.querySelectorAll('a[href*="/closet/"]')].slice(0, 5).map((a) => a.getAttribute('href')).join(' '),
      'order links: ' + links.length + ' → ' + links.slice(0, 5).map((a) => a.getAttribute('href')).join(' '),
      'scan: ' + JSON.stringify(scanSales().slice(0, 3), null, 1),
      'buttons: ' + btns.join(' | '),
      'row text: ' + (firstRow?.innerText || '').slice(0, 800),
      'row html: ' + html,
    ].join('\n')
    try { await navigator.clipboard.writeText(report); st.textContent = 'Đã copy chẩn đoán — dán vào chat với Claude.' }
    catch { st.textContent = report }
  }

  box.querySelector('#pf-msgrun').onclick = () => {
    if (!confirm('Nhắn khách các đơn 14 ngày gần đây theo trạng thái (đang đi / đã giao / hoàn tất)?\nMỗi trạng thái chỉ nhắn 1 lần mỗi đơn.')) return
    if (!location.pathname.startsWith('/seller-hub/sales')) location.href = '/seller-hub/sales#pf-msg-run'
    else location.hash = 'pf-msg-run'
  }

  box.querySelector('#pf-inboxbtn').onclick = () => { location.href = '/news#pf-inbox' }

  let orders = []
  const dateInput = box.querySelector('#pf-date')
  const statusEl = box.querySelector('#pf-status')
  chrome.storage.local.get('pfScanDate').then(({ pfScanDate }) => { if (pfScanDate) dateInput.value = pfScanDate })
  dateInput.onchange = () => chrome.storage.local.set({ pfScanDate: dateInput.value })
  box.querySelector('#pf-date-clear').onclick = () => { dateInput.value = ''; chrome.storage.local.set({ pfScanDate: '' }) }
  const dmy = (iso) => (iso ? iso.split('-').reverse().join('/') : '')

  const boxes = () => [...body.querySelectorAll('input[type=checkbox]')]
  const countPicked = () => {
    const n = boxes().filter((c) => c.checked).length
    setRunBtns(!n)
    return n
  }
  body.addEventListener('change', (e) => {
    if (e.target.matches('input[type=checkbox]')) statusEl.textContent = `Đã tick ${countPicked()}/${boxes().length} đơn.`
  })
  const tickAll = (on) => { boxes().forEach((c) => { c.checked = on }); statusEl.textContent = `Đã tick ${countPicked()}/${boxes().length} đơn.` }
  box.querySelector('#pf-all').onclick = () => tickAll(true)
  box.querySelector('#pf-none').onclick = () => tickAll(false)

  box.querySelector('#pf-scan').onclick = async () => {
    const day = dateInput.value // yyyy-mm-dd hoặc ''
    statusEl.textContent = day ? `Đang quét đơn ngày ${dmy(day)}…` : 'Đang quét đơn…'
    // cuộn để trang tải thêm dòng; chọn ngày cũ thì cuộn tới khi thấy đơn cũ hơn ngày đó (tối đa ~20 lần)
    let last = -1
    for (let i = 0; i < (day ? 20 : 3); i++) {
      window.scrollTo(0, document.body.scrollHeight); await sleep(800)
      if (!day) continue
      const seen = scanSales()
      const dates = seen.map((o) => o.date).filter(Boolean).sort()
      if (dates.length && dates[0] < day) break
      if (i >= 2 && seen.length === last) break // trang không tải thêm nữa
      last = seen.length
    }
    window.scrollTo(0, 0)
    const all = await markDownloaded(scanSales()).catch(() => scanSales())
    recordOrders(all).catch(() => {})
    orders = day ? all.filter((o) => o.date === day) : all
    box.querySelector('#pf-all').disabled = box.querySelector('#pf-none').disabled = !orders.length
    if (!orders.length) {
      body.innerHTML = `<div class="muted">${all.length ? `Không có đơn nào ngày ${dmy(day)} (${all.length} đơn trên trang).` : 'Không thấy đơn nào. Hãy mở trang Seller Hub → Sales.'}</div>`
      statusEl.textContent = ''
      setRunBtns(true)
      return
    }
    body.innerHTML = orders.map((o, i) => `
      <label class="o"><input type="checkbox" data-i="${i}" ${o.needsShip ? 'checked' : ''}>
        <span><b>@${o.buyer || '?'}</b> · ${o.size || '?'} · ${o.earning != null ? '$' + o.earning : ''}<br>
        <span class="muted">${dmy(o.date) || '?'} · ${o.status || 'không rõ trạng thái'} · ${o.title.slice(0, 50)}</span></span></label>`).join('')
    const n = orders.filter((o) => o.needsShip).length
    statusEl.textContent = `${day ? `Ngày ${dmy(day)}: ` : ''}${orders.length} đơn, ${n} đơn chưa ship (đã tick).`
    countPicked()
  }

  const setRunBtns = (dis) => { box.querySelector('#pf-run').disabled = dis; box.querySelector('#pf-run-nt').disabled = dis }
  const runPicked = (thanks) => {
    const picked = [...body.querySelectorAll('input[type=checkbox]:checked')].map((c) => orders[+c.dataset.i])
    if (!picked.length) return
    const shop = shopInput.value.trim()
    if (!shop) { box.querySelector('#pf-status').textContent = 'Nhập tên shop (closet) trước.'; return }
    if (!confirm(`Tải label cho ${picked.length} đơn — ${thanks ? 'CÓ nhắn cảm ơn khách' : 'KHÔNG nhắn cảm ơn'}?\nLưu ý: tải label = Poshmark chuyển đơn sang Shipped.`)) return
    chrome.storage.local.set({ shop })
    setRunBtns(true)
    chrome.runtime.sendMessage({ type: 'pf-start', shop, thanks, orders: picked.map((o) => ({ ...o, shop })) })
  }
  box.querySelector('#pf-run').onclick = () => runPicked(true)
  box.querySelector('#pf-run-nt').onclick = () => runPicked(false)

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type !== 'pf-progress') return
    box.querySelector('#pf-status').textContent = msg.text
    autoStatus(msg.text, msg.done)
    if (msg.done) setRunBtns(false)
  })
}

// ---------- Chế độ tự chạy (cho tác vụ theo lịch của Claude) ----------
// Mở /seller-hub/sales#pf-auto-run → tự quét, tải label MỌI đơn chưa ship (không hỏi confirm, vì Claude không được bấm hộp
// alert/confirm của trình duyệt). Trạng thái ghi vào <html data-pf-status> / data-pf-done để đọc từ trang:
//   document.documentElement.dataset.pfStatus, .pfDone ('1' khi xong), .pfCount (số đơn đã gửi đi tải)
function autoStatus(text, done) {
  const d = document.documentElement.dataset
  d.pfStatus = text
  if (done) d.pfDone = '1'
}
// #pf-auto-run = tải + nhắn cảm ơn (lịch tự chạy dùng cái này); #pf-auto-run-nothanks = chỉ tải label.
async function autoRun(thanks = true) {
  const d = document.documentElement.dataset
  if (d.pfAuto) return
  d.pfAuto = '1'; d.pfThanks = thanks ? '1' : '0'; d.pfVersion = chrome.runtime.getManifest().version
  autoStatus('Đang quét đơn…')
  // chờ bảng Sales hiện ra (trang SPA tải chậm)
  for (let i = 0; i < 40 && !document.querySelector('a[href*="/order/sales/"]'); i++) await sleep(500)
  for (let i = 0; i < 3; i++) { window.scrollTo(0, document.body.scrollHeight); await sleep(900) }
  window.scrollTo(0, 0)
  const all = await markDownloaded(scanSales()).catch(() => scanSales())
  await recordOrders(all).catch(() => {})
  const picked = all.filter((o) => o.needsShip)
  const { shop: saved } = await chrome.storage.local.get('shop')
  const shop = detectShop() || saved || ''
  d.pfShop = shop; d.pfCount = String(picked.length)
  if (!shop) return autoStatus('LỖI: không biết tên shop (closet).', true)
  if (!picked.length) return autoStatus(`Không có đơn mới (${all.length} đơn trên trang, 0 chưa ship).`, true)
  chrome.storage.local.set({ shop })
  autoStatus(`Bắt đầu tải ${picked.length} label${thanks ? '' : ' (không nhắn cảm ơn)'}: ${picked.map((o) => '@' + o.buyer).join(', ')}`)
  chrome.runtime.sendMessage({ type: 'pf-start', shop, thanks, orders: picked.map((o) => ({ ...o, shop })) })
}

// ---------- Trang đơn: tự tải label ----------
function findByText(root, selector, re) {
  return [...root.querySelectorAll(selector)].find((el) => re.test((el.innerText || '').trim()))
}

// Từng áo trong đơn (đơn bundle có nhiều áo; trang Sales chỉ ghi "Bundle of X and 1 more item").
// Mỗi áo là một khối "Tên áo $28.00 Size: L @buyer" có ảnh riêng. Chỉ lấy khối đang hiển thị (trang có thể vẽ 2 bản).
function scrapeItems() {
  const items = []
  const leaves = [...document.querySelectorAll('main *')].filter((e) => !e.children.length && /^Size:/.test((e.innerText || '').trim()) && e.getClientRects().length)
  for (const leaf of leaves) {
    let c = leaf
    for (let i = 0; i < 6 && c && !c.querySelector('img'); i++) c = c.parentElement
    if (!c) continue
    const text = (c.innerText || '').replace(/\s+/g, ' ').trim()
    const size = ((leaf.innerText || '').match(/Size:?\s*(.+)/i) || [])[1]?.trim() || ''
    const title = text.split(/\s\$\d/)[0].trim()
    const price = money((text.match(/\$[\d,]+(?:\.\d{1,2})?/) || [])[0])
    const img = c.querySelector('img[src*="/posts/"]') || c.querySelector('img')
    if (title) items.push({ title, size, price, image: cleanImg(img?.src) })
  }
  return items
}

function scrapeOrder(id) {
  const t = document.body.innerText
  const img = document.querySelector('img[src*="/posts/"]')
  const title = document.querySelector('a[href*="/listing/"]')
  const get = (re) => (t.match(re) || [])[1]
  return {
    orderId: id,
    buyer: get(/(?:Buyer|Sold to)[^@\n]{0,20}@([\w.-]+)/i) || '',
    title: (title?.innerText || '').trim().split('\n')[0],
    size: (get(/Size:?\s*([^\n|]+)/i) || '').trim(),
    price: money(get(/(?:Price|Order Total|Total)[:\s]*(\$[\d,.]+)/i)),
    earning: money(get(/(?:Your )?Earnings?[:\s]*(\$[\d,.]+)/i)),
    date: toISO(get(/(?:Order Date|Ordered|Sold on|Date)[:\s]*([^\n]+)/i) || ''),
    image: cleanImg(img?.src),
    items: scrapeItems(),
  }
}

// ---------- Áo 2 mặt: lấy thêm ảnh mặt sau ----------
// Giống isTwoSidedText của web app (app/src/rows.ts) — sửa một chỗ thì sửa cả chỗ kia.
const TWO_SIDED = /\b(?:2|two|double)[\s-]?sided\b|\bdoublesided\b|\bfront\s*(?:and|&|\+|\/)\s*back\b|\bback\s+(?:print|design|graphic|artwork|side|features|displays|shows|has)\b|\b(?:on|across|to)\s+(?:the\s+)?back\b(?!\s+(?:to|in)\b)|\bprinted\s+back\b|\bfront\b[^.]{0,60}\band\s+back\b/i
const listingIdOf = (u) => (u || '').match(/\/posts\/\d{4}\/\d\d\/\d\d\/([a-f0-9]{24})\//i)?.[1]?.toLowerCase() || ''
const picId = (u) => (u || '').match(/_([a-f0-9]{24})\.[a-z]+(?:$|\?)/i)?.[1]?.toLowerCase() || ''

// Tên + mô tả + danh sách ảnh của listing, đọc từ HTML trang listing (khối ld+json Product + "pictures":[…])
function parseListingHtml(id, html) {
  let title = '', desc = ''
  for (const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1])
      if (j && j['@type'] === 'Product' && String(j.productID || j.sku || '').toLowerCase() === id) { title = j.name || ''; desc = j.description || ''; break }
    } catch { /* khối khác */ }
  }
  const pictures = []
  const i = html.indexOf('"pictures":[')
  if (i >= 0) {
    const seg = html.slice(i, i + 20000), end = seg.indexOf(']')
    for (const p of (end > 0 ? seg.slice(0, end) : seg).matchAll(/"path":"([^"]+)"/g)) {
      const path = p[1].replace(/\\u002F/g, '/')
      if (path.includes(id)) pictures.push('https://di2ponv0v5otw.cloudfront.net/' + path)
    }
  }
  return { title, desc, pictures }
}

// Áo 2 mặt → { sides: 2, imageBack }: mặt sau là ảnh riêng → ảnh NGAY SAU ảnh mockup trong listing;
// 2 mặt chung 1 ảnh (ảnh mockup là ảnh bìa, không có trong danh sách, hoặc là ảnh cuối) → chính ảnh mockup.
// Áo 1 mặt / không đọc được listing mà tên không nói 2 mặt → {}.
async function backImageOf(title, image) {
  let info = { title: '', desc: '', pictures: [] }
  const id = listingIdOf(image)
  if (id) try {
    const r = await Promise.race([fetch('/listing/' + id, { credentials: 'include' }), sleep(10000).then(() => null)])
    if (r && r.ok) info = parseListingHtml(id, await r.text())
  } catch { /* mạng lỗi → chỉ dựa vào tên */ }
  if (!TWO_SIDED.test(`${title}\n${info.title}\n${info.desc}`)) return {}
  const pid = picId(image), k = pid ? info.pictures.findIndex((p) => picId(p) === pid) : -1
  const next = k >= 0 && k + 1 < info.pictures.length ? info.pictures[k + 1] : ''
  return { sides: 2, imageBack: next || image }
}

async function addBackImages(detail) {
  if (detail.image) Object.assign(detail, await backImageOf(detail.title, detail.image))
  for (const it of detail.items || []) if (it.image) Object.assign(it, await backImageOf(it.title, it.image))
}

async function autoDownload(id, thanks = true) {
  try {
    let btn
    for (let i = 0; i < 30 && !btn; i++) {
      btn = findByText(document, 'span[role=button], button, a', /^download$/i)
      if (!btn) await sleep(500)
    }
    const detail = scrapeOrder(id)
    if (!btn) throw new Error('Không thấy nút Download label (đơn đã ship hoặc trang đổi giao diện)')
    btn.click()
    let confirmBtn
    for (let i = 0; i < 20 && !confirmBtn; i++) {
      await sleep(400)
      const dlg = document.querySelector('[role=dialog], .modal, [class*="modal"]')
      if (dlg) confirmBtn = findByText(dlg, 'button, span[role=button], a', /^download$/i)
    }
    if (confirmBtn) confirmBtn.click()
    // nhắn cảm ơn khách (mỗi khách một câu khác nhau); lỗi nhắn không chặn việc tải label
    if (!thanks) detail.thanksMsg = 'không nhắn (chọn tải không cảm ơn)'
    else try {
      await sleep(2500)
      if (window.PFOrderMsg) {
        const r = await Promise.race([
          window.PFOrderMsg.sendStage(id, 'thanks', { buyer: detail.buyer, title: detail.title, size: detail.size }),
          sleep(35000).then(() => ({ skipped: 'quá 35 giây' })),
        ])
        detail.thanksMsg = r.text ? 'đã nhắn cảm ơn' : r.skipped || ''
      }
    } catch (e) { detail.thanksMsg = 'lỗi nhắn cảm ơn: ' + e.message }
    try { await addBackImages(detail) } catch { /* không chặn việc lấy đơn */ }
    chrome.runtime.sendMessage({ type: 'pf-detail', detail })
  } catch (e) {
    chrome.runtime.sendMessage({ type: 'pf-error', orderId: id, error: e.message })
  }
}

const id0 = location.pathname.match(ORDER_RE)?.[1]
if (id0 && /^#pf-auto(-nothanks)?$/.test(location.hash)) {
  autoDownload(id0, location.hash === '#pf-auto')
} else {
  // Poshmark là SPA: theo dõi đổi URL để hiện panel khi vào Seller Hub / Sales
  const check = () => {
    const p = location.pathname
    const want = p.startsWith('/seller-hub') || p.startsWith('/order/sales')
    const el = document.getElementById('pf-panel')
    if (want && !el) panel()
    if (!want && el) el.remove()
    if (p.startsWith('/seller-hub/sales') && /^#pf-auto-run(-nothanks)?$/.test(location.hash)) autoRun(location.hash === '#pf-auto-run')
  }
  check()
  setInterval(check, 1500)
}
