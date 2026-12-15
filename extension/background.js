// Điều phối: mở từng đơn trong tab mới (Poshmark chặn tải file thứ 2 trong cùng tab),
// trang đơn tự bấm Download label + gửi chi tiết về đây; label lưu vào <dd-mm-yyyy>/<shop>/<order_id>.pdf (trong ~/Documents/Fullfill),
// cuối cùng ghi orders.json vào cùng thư mục.

importScripts('report-lib.js')

let job = null // { folder, orders: Map, queue: [], current, tabId, timer, panelTab }

// dd-mm-yyyy theo GIỜ VIỆT NAM (SunBrowser/AdsPower để múi giờ Mỹ nên new Date() lệch ngày, ví dụ 30-11 thành 29-11)
const today = (d = new Date()) => {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(d)
  const g = (t) => p.find((x) => x.type === t).value
  return `${g('day')}-${g('month')}-${g('year')}`
}

// ---------- Giữ lượt lấy đơn khi service worker bị tắt ----------
// MV3 tắt service worker sau ~30 giây không có sự kiện. Mỗi đơn có lúc chờ lâu hơn thế (nhắn cảm ơn khách tới 35 giây)
// → trước đây biến job mất giữa chừng, không bao giờ tới bước ghi orders.json. Giờ: lưu job vào storage.session sau
// mỗi bước, khôi phục khi service worker thức dậy, và giữ nó thức (gọi API nhẹ mỗi 20 giây) trong lúc đang chạy.
let keepAlive = null
function startKeepAlive() {
  if (!keepAlive) keepAlive = setInterval(() => chrome.runtime.getPlatformInfo().catch(() => {}), 20000)
}
function stopKeepAlive() { clearInterval(keepAlive); keepAlive = null }
const store = () => chrome.storage.session || chrome.storage.local
async function saveJob() {
  if (!job) return store().remove('pfJob')
  const { timer, ...j } = job
  await store().set({ pfJob: { ...j, orders: [...job.orders], downloadIds: [...job.downloadIds], labelOk: [...job.labelOk], detailOk: [...job.detailOk], savedAt: Date.now() } })
}
async function restoreJob() {
  if (job) return
  const { pfJob } = await store().get('pfJob')
  if (!pfJob || Date.now() - (pfJob.touched || pfJob.savedAt || 0) > 30 * 60000) return
  job = { ...pfJob, orders: new Map(pfJob.orders), downloadIds: new Map(pfJob.downloadIds), labelOk: new Set(pfJob.labelOk), detailOk: new Set(pfJob.detailOk) }
  startKeepAlive()
  // hẹn giờ 60 giây của đơn đang làm cũng mất khi worker tắt → đặt lại theo thời gian còn lại
  if (job.current) {
    const left = Math.max(1000, 60000 - (Date.now() - (job.currentAt || Date.now())))
    job.timer = setTimeout(() => { if (!job) return; job.errors.push(`${job.current}: quá 60 giây chưa tải được label`); next() }, left)
    maybeNext(job.current)
  } else if (!job.queue.length) finish()
}
const ready = restoreJob().catch(() => {})
// Thư mục tải về của SunBrowser đặt = ~/Documents/Fullfill → file vào ~/Documents/Fullfill/<dd-mm-yyyy>/<shop>/

function report(msg) {
  if (job?.panelTab) chrome.tabs.sendMessage(job.panelTab, { type: 'pf-progress', ...msg }).catch(() => {})
}

let pendingJson = null // tên đích của orders.json (download data: URL bị trình duyệt đặt tên "download.json")
chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  // chờ khôi phục job (worker có thể vừa thức dậy vì chính lượt tải này)
  ready.then(() => {
    if (pendingJson && (item.byExtensionId === chrome.runtime.id || item.url.startsWith('data:application/json'))) {
      suggest({ filename: pendingJson, conflictAction: 'overwrite' })
      pendingJson = null
      return
    }
    if (job?.current && /\.pdf$/i.test(item.filename)) {
      job.downloadIds.set(item.id, job.current)
      saveJob()
      suggest({ filename: `${job.folder}/${job.current}.pdf`, conflictAction: 'overwrite' })
      return
    }
    suggest()
  })
  return true // gọi suggest sau (bất đồng bộ)
})

chrome.downloads.onChanged.addListener(async (d) => {
  await ready
  if (!job || !d.state || d.state.current !== 'complete') return
  const id = job.downloadIds.get(d.id)
  if (id && id === job.current) {
    // ghi lại đường dẫn thật để báo người dùng (trước khi chuyển đơn tiếp theo)
    try {
      const [it] = await chrome.downloads.search({ id: d.id })
      if (it?.filename && job) job.savedPath = it.filename
    } catch { /* bỏ qua */ }
    if (!job) return
    job.labelOk.add(id)
    await saveJob()
    maybeNext(id)
  }
})

function maybeNext(id) {
  // xong khi đã có label + chi tiết đơn
  if (!job || job.current !== id) return
  if (!job.labelOk.has(id) || !job.detailOk.has(id)) return
  next()
}

async function next() {
  if (!job) return
  clearTimeout(job.timer)
  if (job.tabId) chrome.tabs.remove(job.tabId).catch(() => {})
  job.tabId = null
  const id = job.queue.shift()
  job.current = id || null
  job.currentAt = Date.now()
  job.touched = Date.now()
  await saveJob()
  if (!id) return finish()
  report({ text: `Đang tải label ${job.total - job.queue.length}/${job.total}: ${id}` })
  const tab = await chrome.tabs.create({ url: `https://poshmark.com/order/sales/${id}#pf-auto${job.thanks === false ? '-nothanks' : ''}`, active: false })
  if (!job) return
  job.tabId = tab.id
  saveJob()
  job.timer = setTimeout(() => {
    job.errors.push(`${id}: quá 60 giây chưa tải được label`)
    next()
  }, 60000)
}

async function finish() {
  if (!job) return
  // orders.json CHỈ ghi đơn đã tải được label ở lượt này (đơn lỗi chỉ báo trong phần "Lỗi", không lọt sang web app)
  const fresh = [...job.orders.values()].filter((o) => job.labelOk.has(o.orderId)).map((o) => ({ ...o, labelDownloaded: true }))
  // Extension không đọc được file orders.json đã có trên máy → nhớ các đơn đã ghi của từng thư mục trong storage
  // và GỘP: lượt sau cùng thư mục (cùng ngày, cùng shop) giữ đơn cũ + thêm đơn mới, không ghi đè mất đơn cũ.
  const orders = await mergeFolderOrders(job.folder, fresh)
  const json = JSON.stringify({ extVersion: chrome.runtime.getManifest().version, shop: job.shop, exportedAt: new Date().toISOString(), orders }, null, 2)
  const url = 'data:application/json;base64,' + btoa(unescape(encodeURIComponent(json)))
  pendingJson = `${job.folder}/orders.json`
  await chrome.downloads.download({ url, filename: pendingJson, conflictAction: 'overwrite', saveAs: false })
  const savedDir = job.savedPath ? job.savedPath.replace(/[\\/][^\\/]+$/, '') : ''
  // đơn đã tải label = đã chuyển Shipped
  const { pfOrders = {} } = await chrome.storage.local.get('pfOrders')
  for (const id of job.labelOk) if (pfOrders[id]) Object.assign(pfOrders[id], { needsShip: false, status: 'Shipped', labelAt: Date.now() })
  await chrome.storage.local.set({ pfOrders })
  await chrome.storage.local.set({ pfFulfillLast: { at: Date.now(), shop: job.shop, total: job.total, ok: job.labelOk.size, folder: savedDir || job.folder, errors: job.errors } })
  report({
    done: true,
    text: `Xong: ${job.labelOk.size}/${job.total} label.\nThư mục: ${savedDir || job.folder}` +
      (savedDir && !/\/Documents\/Fullfill\//.test(savedDir) ? `\n⚠ Chưa vào Documents/Fullfill — đổi thư mục tải về của SunBrowser thành Documents/Fullfill.` : '') +
      (job.errors.length ? `\nLỗi:\n${job.errors.join('\n')}` : ''),
  })
  job = null
  stopKeepAlive()
  await saveJob()
  updateBadge()
}

async function mergeFolderOrders(folder, fresh) {
  const { pfFolderOrders = {} } = await chrome.storage.local.get('pfFolderOrders')
  const prev = (pfFolderOrders[folder]?.orders || []).filter((o) => o.labelDownloaded)
  const byId = new Map(prev.map((o) => [o.orderId, o]))
  for (const o of fresh) {
    const old = byId.get(o.orderId)
    // đơn tải lại: lấy dữ liệu mới nhưng không mất trạng thái đã có label của lần trước
    byId.set(o.orderId, old ? { ...old, ...o, labelDownloaded: !!(o.labelDownloaded || old.labelDownloaded) } : o)
  }
  const orders = [...byId.values()]
  pfFolderOrders[folder] = { at: Date.now(), orders }
  // chỉ giữ 14 ngày gần nhất
  for (const [k, v] of Object.entries(pfFolderOrders)) if (Date.now() - (v.at || 0) > 14 * 86400000) delete pfFolderOrders[k]
  await chrome.storage.local.set({ pfFolderOrders })
  return orders
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (/^pf-(start|detail|error)$/.test(msg.type)) { ready.then(() => onJobMessage(msg, sender)); return }
  if (msg.type === 'pf-open-dash') { openDash(); return }
  // các tác vụ báo "xong" → chỉ cập nhật số việc cần xử lý trên icon (không còn ghi file báo cáo)
  if (msg.type === 'pf-report-save') { updateBadge(); reply({ ok: true }); return }
})

function onJobMessage(msg, sender) {
  if (msg.type === 'pf-start') {
    if (job) return report({ text: 'Đang chạy một lượt khác, chờ xong đã.' })
    job = {
      shop: msg.shop,
      thanks: msg.thanks !== false,
      folder: `${today()}/${msg.shop || 'shop'}`,
      orders: new Map(msg.orders.map((o) => [o.orderId, o])),
      queue: msg.orders.map((o) => o.orderId),
      total: msg.orders.length,
      current: null,
      tabId: null,
      panelTab: sender.tab?.id,
      downloadIds: new Map(),
      labelOk: new Set(),
      detailOk: new Set(),
      errors: [],
      touched: Date.now(),
    }
    startKeepAlive()
    next()
  }
  if (msg.type === 'pf-detail' && job) {
    const prev = job.orders.get(msg.detail.orderId) || {}
    // Dữ liệu trang Sales là chuẩn; trang đơn chỉ điền ô còn trống
    const merged = { ...prev }
    for (const [k, v] of Object.entries(msg.detail)) if (v !== '' && v != null && (merged[k] === '' || merged[k] == null)) merged[k] = v
    job.orders.set(msg.detail.orderId, merged)
    job.detailOk.add(msg.detail.orderId)
    job.touched = Date.now()
    saveJob().then(() => maybeNext(msg.detail.orderId))
  }
  if (msg.type === 'pf-error' && job && msg.orderId === job.current) {
    job.errors.push(`${msg.orderId}: ${msg.error}`)
    next()
  }
}

// ---------- Đăng listing ----------
// Bấm icon extension → mở (hoặc đưa lên trước) cửa sổ bảng điều khiển.
chrome.action.onClicked.addListener(() => openDash())
async function openDash() {
  const url = chrome.runtime.getURL('lister/lister.html')
  // không dùng mẫu URL chrome-extension:// trong tabs.query (có trình duyệt báo lỗi mẫu) → lọc tay
  const t = (await chrome.tabs.query({})).find((x) => (x.url || x.pendingUrl || '').startsWith(url))
  if (t) {
    await chrome.windows.update(t.windowId, { focused: true })
    return chrome.tabs.update(t.id, { active: true })
  }
  // mở thành TAB trong cửa sổ đang dùng (không mở cửa sổ mới)
  const wins = await chrome.windows.getAll({ windowTypes: ['normal'] }).catch(() => [])
  const w = wins.find((x) => x.focused) || wins[0]
  if (w) return chrome.tabs.create({ windowId: w.id, url, active: true })
  chrome.windows.create({ url })
}

// ---------- Số trên icon = việc cần xử lý (khiếu nại đỏ, còn lại cam) ----------
async function updateBadge() {
  try {
    const c = PFReport.build(await PFReport.load()).counts
    const n = c.red + c.todo + c.reply + c.check
    await chrome.action.setBadgeText({ text: n ? String(Math.min(n, 99)) : '' })
    await chrome.action.setBadgeBackgroundColor({ color: c.red ? '#c4161c' : '#b25e00' })
    await chrome.action.setTitle({ title: n ? `Posh NFG – ${n} việc cần xử lý` : 'Posh NFG – mở bảng điều khiển' })
  } catch { /* không sao */ }
}
chrome.storage.onChanged.addListener((c) => {
  if (['pfInbox', 'pfTodo', 'pfFulfillLast', 'pfMsgRun', 'pfListLast', 'pfFollowRun'].some((k) => k in c)) updateBadge()
})
chrome.runtime.onStartup.addListener(updateBadge)
chrome.runtime.onInstalled.addListener(updateBadge)

// gỡ báo thức của bản cũ (1.2.x có lịch tự chạy)
chrome.alarms?.clearAll?.()
