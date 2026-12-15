// Cửa sổ "Đăng listing": đọc thư mục ngày (listings.txt + ảnh mockup), chọn N mẫu chưa đăng,
// rồi lần lượt mở /create-listing ở cửa sổ chính, tải 5 ảnh, điền form bằng posh-lib.js (giống skill
// posh-auto:dang-listing), tự kiểm tra, bấm List, lấy URL trên closet và ghi vào posh-data/ledger.json
// (dùng chung với plugin posh-auto để hai bên không đăng trùng).

const $ = (id) => document.getElementById(id)
// Đếm giờ bằng Worker: tab bảng điều khiển bị ẩn thì setTimeout bị Chrome hãm còn 1 lần/phút
// (nghỉ 66s thành ~66 phút); Worker không bị hãm. Không tạo được Worker thì dùng setTimeout.
const sleep = (() => {
  let wk = null, n = 0
  const wait = new Map()
  try {
    wk = new Worker('timer-worker.js')
    wk.onmessage = (e) => { const r = wait.get(e.data); wait.delete(e.data); if (r) r() }
  } catch { wk = null }
  return (ms) => new Promise((r) => {
    if (!wk) return setTimeout(r, ms)
    const id = ++n
    wait.set(id, r)
    wk.postMessage({ id, ms })
  })
})()
const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const log = (s) => { const el = $('log'); el.textContent += `[${new Date().toLocaleTimeString()}] ${s}\n`; el.scrollTop = el.scrollHeight }

/* ---------- lưu handle thư mục (IndexedDB) ---------- */
const db = new Promise((res, rej) => {
  const r = indexedDB.open('pf-lister', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('kv')
  r.onsuccess = () => res(r.result)
  r.onerror = () => rej(r.error)
})
const kv = {
  get: async (k) => new Promise((res) => { db.then((d) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined) }) }),
  set: async (k, v) => new Promise((res) => { db.then((d) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res() }) }),
}

const S = { data: null, imgs: {}, day: null, cfg: null, ledger: {}, shop: '', items: [], running: false, stop: false }

async function perm(h, mode, ask) {
  if (!h) return false
  const o = { mode }
  if ((await h.queryPermission(o)) === 'granted') return true
  return ask ? (await h.requestPermission(o)) === 'granted' : false
}
async function fileIn(dir, name) {
  try { return await (await dir.getFileHandle(name)).getFile() } catch { return null }
}
async function readJson(dir, name, d) {
  const f = await fileIn(dir, name)
  if (!f) return d
  try { return JSON.parse(await f.text()) } catch { return d }
}
async function writeJson(dir, name, v) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable()
  await w.write(JSON.stringify(v, null, 1))
  await w.close()
}

/* ---------- cài đặt ---------- */
async function loadData(ask) {
  if (!(await perm(S.data, 'readwrite', ask))) { $('dataSt').textContent = S.data ? 'cần cấp lại quyền: bấm lại nút' : 'chưa chọn'; return false }
  S.cfg = await readJson(S.data, 'config.json', null)
  if (!S.cfg) { $('dataSt').innerHTML = '<span class="err">không thấy config.json, chọn đúng thư mục posh-data</span>'; return false }
  S.ledger = await readJson(S.data, 'ledger.json', {})
  $('dataSt').innerHTML = `<span class="ok">${S.data.name}</span> · sổ đã đăng ${Object.keys(S.ledger).length} mẫu`
  const sel = $('shop'), cur = S.shop || sel.value
  sel.innerHTML = Object.keys(S.cfg.shops).map((s) => `<option>${s}</option>`).join('')
  if (cur && S.cfg.shops[cur]) sel.value = cur
  S.shop = sel.value
  renderPrices()
  return true
}
// ảnh của shop: người dùng tự chọn từng file (size/color áo thun, size/color sweatshirt, thank-you),
// lưu handle theo từng shop trong IndexedDB (khoá imgs:<shop>)
const SLOTS = [
  ['teeSize', 'Size chart áo thun'], ['teeColor', 'Color chart áo thun'],
  ['sweatSize', 'Size chart sweatshirt/hoodie'], ['sweatColor', 'Color chart sweatshirt/hoodie'],
  ['thanks', 'Ảnh thank-you'],
]
const CHARTS = { tee: ['teeSize', 'teeColor'], sweat: ['sweatSize', 'sweatColor'] }
function renderSlots() {
  $('imgSlots').innerHTML = SLOTS.map(([k, lb]) => {
    const h = S.imgs[k]
    return `<div class="lb">${lb}</div><div class="v"><button class="btn" data-slot="${k}">🖼️&nbsp;Chọn ảnh</button>` +
      `<span class="${h ? 'ok' : 'mut'}">${h ? h.name : 'chưa chọn'}</span></div>`
  }).join('')
}
async function loadImgs() { S.imgs = (S.shop && (await kv.get('imgs:' + S.shop))) || {}; renderSlots() }
async function checkAssets(ask) {
  if (!S.cfg) return false
  const miss = SLOTS.filter(([k]) => !S.imgs[k]).map(([, lb]) => lb.toLowerCase())
  if (miss.length) { $('assetSt').innerHTML = `<span class="err">${S.shop}: chưa chọn ${miss.join(', ')}</span>`; return false }
  const lost = []
  for (const [k, lb] of SLOTS) {
    const h = S.imgs[k]
    if (!(await perm(h, 'read', ask))) { lost.push(lb.toLowerCase()); continue }
    try { await h.getFile() } catch { lost.push(lb.toLowerCase() + ' (file đã bị xoá/đổi chỗ)') }
  }
  $('assetSt').innerHTML = lost.length
    ? `<span class="err">${S.shop}: cần chọn lại hoặc cấp lại quyền: ${lost.join(', ')}</span>`
    : `<span class="ok">${S.shop}</span>: đủ size chart, color chart, thank-you`
  return !lost.length
}

$('pickData').onclick = async () => {
  try { S.data = await showDirectoryPicker({ id: 'posh-data', mode: 'readwrite' }) } catch { return }
  await kv.set('data', S.data)
  if (await loadData(true)) { await loadImgs(); await checkAssets(false) }
}
$('shop').onchange = async () => { S.shop = $('shop').value; await kv.set('shop', S.shop); await loadImgs(); checkAssets(false) }
// thêm shop mới vào config.json (cùng dạng shop cũ để posh.py không lỗi; đường dẫn ảnh cho /dang-listing của Claude để trống)
function showAddShop(on) {
  $('addShopRow').hidden = !on
  if (on) { $('newShop').value = ''; $('newShop').focus(); $('addShopSt').textContent = '' }
}
$('addShopBtn').onclick = () => {
  if (!S.cfg) return ($('addShopSt').innerHTML = '<span class="err">Chọn thư mục posh-data trước.</span>')
  showAddShop($('addShopRow').hidden)
}
$('addShopNo').onclick = () => showAddShop(false)
$('newShop').onkeydown = (e) => { if (e.key === 'Enter') $('addShopOk').click(); if (e.key === 'Escape') showAddShop(false) }
$('addShopOk').onclick = async () => {
  const st = $('addShopSt')
  const name = $('newShop').value.trim().replace(/^@/, '').replace(/^.*poshmark\.com\/closet\//i, '').replace(/[/?#].*$/, '')
  if (!/^[A-Za-z0-9_.-]{2,40}$/.test(name)) return (st.innerHTML = '<span class="err">Tên shop chỉ gồm chữ, số, dấu _ . - (đúng như trên Poshmark, không dấu cách).</span>')
  if (!(await perm(S.data, 'readwrite', true))) return (st.innerHTML = '<span class="err">Chưa có quyền ghi thư mục posh-data.</span>')
  const fresh = await readJson(S.data, 'config.json', null) // đọc lại để không ghi đè phần khác của config
  if (!fresh) return (st.innerHTML = '<span class="err">Không đọc được config.json.</span>')
  fresh.shops ||= {}
  const dup = Object.keys(fresh.shops).find((s) => s.toLowerCase() === name.toLowerCase())
  if (dup) return (st.innerHTML = `<span class="err">Shop ${esc(dup)} đã có trong danh sách.</span>`)
  const tpl = Object.values(fresh.shops)[0] || {}
  fresh.shops[name] = {
    browser_hint: '',
    assets: '',
    tee: tpl.tee || ['Gildan 5000 Size.png', 'Gildan 5000 Color.png'],
    sweat: tpl.sweat || ['Gildan 18000 Size.png', 'Gildan 18000 Color.png'],
    thanks: tpl.thanks || 'Thanks.png',
  }
  await writeJson(S.data, 'config.json', fresh)
  S.shop = name
  await kv.set('shop', name)
  await loadData(false)
  await loadImgs(); await checkAssets(false)
  showAddShop(false)
  st.innerHTML = `<span class="ok">Đã thêm shop ${esc(name)}</span> · giờ bấm "Chọn ảnh" cho đủ 5 ô bên dưới.`
}
$('imgSlots').onclick = async (e) => {
  const k = e.target.closest('[data-slot]')?.dataset.slot
  if (!k) return
  let h
  try {
    [h] = await showOpenFilePicker({ id: 'shop-imgs', types: [{ description: 'Ảnh', accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp'] } }] })
  } catch { return }
  S.shop = $('shop').value
  S.imgs[k] = h
  await kv.set('imgs:' + S.shop, S.imgs); await kv.set('shop', S.shop)
  renderSlots()
  await checkAssets(true)
}

/* ---------- giá theo loại áo (ghi vào config.json, dùng chung với posh.py) ---------- */
const SUBS = ['Tees - Short Sleeve', 'Tees - Long Sleeve', 'Sweatshirts & Hoodies', 'Tank Tops', 'Muscle Tees', 'Crop Tops', 'Tunics', 'Blouses']
const LABELS = { tee: 'T-shirt', sweatshirt: 'Sweatshirt', hoodie: 'Hoodie' }
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
function priceRow(k, ty) {
  const subs = SUBS.includes(ty.sub) || !ty.sub ? SUBS : [ty.sub, ...SUBS]
  return `<tr data-k="${esc(k)}">
    <td><input type="text" data-f="label" value="${esc(ty.label || LABELS[k] || k)}" style="width:130px"></td>
    <td><input type="text" data-f="match" value="${esc((ty.match || []).join(', '))}" placeholder="(mặc định)" style="width:160px"></td>
    <td><input type="text" data-f="price" value="${fmtP(ty.price)}" placeholder="17 / 39-40" style="width:64px"></td>
    <td><input type="text" data-f="price2" value="${fmtP(ty.price2)}" placeholder="= 1 mặt" style="width:64px"></td>
    <td><input type="text" data-f="orig" value="${fmtP(ty.orig)}" style="width:64px"></td>
    <td><select data-f="sub">${subs.map((x) => `<option${x === ty.sub ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></td>
    <td><select data-f="charts"><option value="tee"${ty.charts === 'tee' ? ' selected' : ''}>áo thun</option><option value="sweat"${ty.charts === 'sweat' ? ' selected' : ''}>sweat/hoodie</option></select></td>
    <td style="white-space:nowrap"><button class="btn sm" data-mv="-1" title="Lên">↑</button><button class="btn sm" data-mv="1" title="Xuống">↓</button><button class="btn sm" data-del title="Xoá">🗑</button></td>
  </tr>`
}
function renderPrices() {
  if (!$('ptBody')) return
  const ts = S.cfg?.types
  $('priceSet').hidden = !ts
  if (!ts) return
  $('ptBody').innerHTML = Object.entries(ts).map(([k, ty]) => priceRow(k, ty)).join('')
  $('priceSt').textContent = Object.values(ts).some((t) => Array.isArray(t.match)) ? '' : 'Config cũ: bấm Lưu một lần để bật từ khoá nhận diện.'
}
// Bảng đang hiện → object types theo đúng thứ tự dòng; lỗi thì trả { err }
function readPriceTable(old) {
  const out = {}, used = new Set()
  for (const tr of $('ptBody').querySelectorAll('tr')) {
    const f = (n) => tr.querySelector(`[data-f="${n}"]`).value
    const label = f('label').trim()
    if (!label) return { err: 'Có dòng chưa có tên loại áo.' }
    let k = tr.dataset.k
    if (!k) {
      const base = label.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'loai'
      k = base; for (let i = 2; used.has(k) || (old[k] && !tr.dataset.k); i++) k = `${base}_${i}`
    }
    used.add(k)
    const price = parseP(f('price')), price2 = parseP(f('price2')), orig = parseP(f('orig'))
    if (price == null || price === undefined) return { err: `${label}: giá 1 mặt phải là số (17) hoặc khoảng (39-40).` }
    if (price2 === undefined) return { err: `${label}: giá 2 mặt phải là số hoặc khoảng, hoặc để trống.` }
    if (orig == null || orig === undefined) return { err: `${label}: cần giá gốc (original price), ví dụ 32-34.` }
    const ty = { ...(old[k] || {}), label, match: f('match').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean),
      price, orig: Array.isArray(orig) ? orig : [orig, orig], sub: f('sub'), charts: f('charts') }
    if (price2 == null) delete ty.price2; else ty.price2 = price2
    out[k] = ty
  }
  if (!Object.keys(out).length) return { err: 'Cần ít nhất 1 loại áo.' }
  if (!Object.values(out).some((t) => !t.match.length)) return { err: 'Cần 1 loại để trống từ khoá làm loại mặc định (thường là T-shirt).' }
  return { types: out }
}
$('ptBody')?.addEventListener('click', (e) => {
  const b = e.target.closest('button'), tr = b?.closest('tr')
  if (!tr) return
  if (b.dataset.del != null) { if (confirm(`Xoá loại "${tr.querySelector('[data-f=label]').value}"?`)) tr.remove() }
  else if (b.dataset.mv === '-1' && tr.previousElementSibling) tr.parentNode.insertBefore(tr, tr.previousElementSibling)
  else if (b.dataset.mv === '1' && tr.nextElementSibling) tr.parentNode.insertBefore(tr.nextElementSibling, tr)
  $('priceSt').textContent = 'Chưa lưu.'
})
$('ptBody')?.addEventListener('input', () => { $('priceSt').textContent = 'Chưa lưu.' })
$('addType')?.addEventListener('click', () => {
  $('ptBody').insertAdjacentHTML('beforeend', priceRow('', { label: '', match: [], sub: 'Sweatshirts & Hoodies', charts: 'sweat' }))
  $('ptBody').lastElementChild.querySelector('[data-f=label]').focus()
})
$('savePrice')?.addEventListener('click', async () => {
  if (!(await perm(S.data, 'readwrite', true))) return ($('priceSt').innerHTML = '<span class="err">Chưa có quyền ghi thư mục posh-data.</span>')
  const fresh = await readJson(S.data, 'config.json', null) // đọc lại để không ghi đè phần khác của config
  if (!fresh) return ($('priceSt').innerHTML = '<span class="err">Không đọc được config.json.</span>')
  const r = readPriceTable(fresh.types || {})
  if (r.err) return ($('priceSt').innerHTML = `<span class="err">${esc(r.err)}</span>`)
  fresh.types = r.types
  await writeJson(S.data, 'config.json', fresh)
  S.cfg = fresh
  renderPrices()
  $('priceSt').innerHTML = `<span class="ok">Đã lưu ${new Date().toLocaleTimeString()}</span> · áp dụng cho lượt chọn mẫu tiếp theo (cả /dang-listing của Claude).`
})

$('pickDay').onclick = async () => {
  try { S.day = await showDirectoryPicker({ id: 'pod-day' }) } catch { return }
  await kv.set('day', S.day)
  await showDay()
}
// listings.txt nằm trong thư mục đã chọn, trong mockup/, hoặc sâu thêm một tầng (POD-Data/<x>/mockup/POD-33).
// Nhiều file thì dùng file mới nhất đọc ra được mẫu. Trả { dir, all } (all đã gắn it.dir = thư mục chứa ảnh), null nếu không có file nào.
async function loadListings() {
  const bases = [S.day]
  try { bases.push(await S.day.getDirectoryHandle('mockup')) } catch { /* không có */ }
  const cands = []
  for (const b of bases) {
    const subs = [b]
    for await (const [name, h] of b.entries()) if (h.kind === 'directory' && name !== 'mockup' && !/^[._]/.test(name)) subs.push(h)
    for (const d of subs) { const f = await fileIn(d, 'listings.txt'); if (f) cands.push({ dir: d, f }) }
  }
  if (!cands.length) return null
  cands.sort((a, b) => b.f.lastModified - a.f.lastModified)
  let first = null
  for (const c of cands) {
    const all = parseListings(await c.f.text(), S.day.name)
    if (!first) first = { dir: c.dir, all }
    if (all.length) { await attachDirs(c.dir, all); return { dir: c.dir, all } }
  }
  return first
}
// thư mục chứa ảnh của từng bộ: cạnh listings.txt, thư mục con tên Shop, hoặc bất kỳ thư mục con nào; thiếu thì để dir gốc
async function attachDirs(dir, all) {
  const subs = {}
  for await (const [name, h] of dir.entries()) if (h.kind === 'directory') subs[name] = h
  for (const it of all) {
    it.dir = dir
    if (await fileIn(dir, it.imgs[0])) continue
    const order = [subs[it.sub], ...Object.values(subs)].filter(Boolean)
    for (const d of order) if (await fileIn(d, it.imgs[0])) { it.dir = d; break }
  }
}
// "🔥 hot: D001 3 bộ (đã có: trudismith965)" cho dòng trạng thái thư mục ngày
function hotSummary(all) {
  const hot = {}
  for (const it of all) if (it.design) (hot[it.design] ||= []).push(it)
  const t = Object.entries(hot).map(([d, xs]) => {
    const has = [...designShops(d)]
    return `${esc(d)} ${xs.length} bộ${has.length ? ` (đã có: ${esc(has.join(', '))})` : ''}`
  }).join('; ')
  return t ? ` · 🔥 hot: ${t}` : ''
}
async function showDay() {
  // tên thư mục là mã nhận mẫu (<tên>|IMG_a+IMG_b): 'mockup' thì ngày nào cũng trùng tên → chọn thư mục cha
  if (S.day.name.toLowerCase() === 'mockup') { $('daySt').innerHTML = '<span class="err">đừng chọn thẳng thư mục "mockup" – chọn thư mục cha chứa nó (vd POD-Data/15-12-2026)</span>'; return }
  const L = await loadListings()
  if (!L) { $('daySt').innerHTML = '<span class="err">thư mục này không có listings.txt (ở gốc, trong mockup/ hoặc thư mục con)</span>'; return }
  if (S.data && S.shop && (await perm(S.data, 'readwrite', false))) await dropDeadOwn().catch(() => 0)
  await readAll()
  const all = L.all
  const why = all.map((it) => taken(it))
  const held = why.filter((w) => /giữ|kiểm tra/.test(w)).length
  $('daySt').innerHTML = `<span class="ok">${S.day.name}</span> · ${all.length} mẫu, ${why.filter((w) => !w).length} còn chọn được` +
    (held ? ` (${held} đang giữ cho shop khác)` : '') + hotSummary(all)
}
/* ---------- giữ chỗ (chạy song song 2 shop không trùng mẫu) ----------
   Trình duyệt không khoá được file, nên 2 profile cùng sửa ledger.json sẽ đè mất dòng của nhau.
   Vì vậy mỗi shop CHỈ GHI file riêng posh-data/ext-<shop>.json; khi đọc thì gộp:
     ledger.json (posh.py + bản cũ) + mọi ext-*.json + plan-*.json (skill posh-auto đang giữ, status 'pending').
   Một dòng (key → …):
     { shop, title, url, date }                 đã đăng (cũng ghi thêm vào ledger.json cho tương thích)
     { status:'reserved', shop, title, run, since, at }  đang giữ cho một lượt đăng; at = lần gia hạn gần nhất (hết hạn sau RES_TTL)
     { status:'check', … }                      đã bấm List nhưng không chắc đã lên: chặn mãi tới khi người kiểm tra
     { status:'defect', … }                     mẫu lỗi, không đăng
   Hai shop cùng giữ một mẫu: chỗ giữ có since sớm hơn thắng (bằng nhau thì so run), bên kia tự nhả.
   posh.py pick cũng đọc ext-*.json nên Claude tránh được các mẫu này. */
const RES_TTL = 6 * 3600e3, PLAN_TTL = 24 * 3600e3
const ownName = () => `ext-${S.shop}.json`
const expired = (v) => v?.status === 'reserved' && !(Date.now() - Date.parse(v.at) < RES_TTL)
const isMe = (c) => c.src === ownName() && c.status === 'reserved' && c.run === S.run
const beats = (o, me) => o.status !== 'reserved' || o.since < me.since || (o.since === me.since && o.run < me.run)
const reason = (c) => c.status === 'reserved' ? (c.src === 'plan' ? `Claude đang giữ cho ${c.shop}` : `đang giữ cho ${c.shop}`)
  : c.status === 'check' ? 'chờ kiểm tra tay' : c.status || 'đã đăng'
// đọc mọi nguồn → S.claims: key → [dòng], S.byTitle: tiêu đề → [dòng]
async function readAll() {
  const claims = {}, byTitle = {}, designs = {}
  const add = (k, v, src) => {
    if (!v || expired(v)) return
    const c = { ...v, src, key: k }
    ;(claims[k] ||= []).push(c)
    if (v.title) (byTitle[norm(v.title)] ||= []).push(c)
    if (v.design) (designs[v.design] ||= []).push(c)
  }
  const led = await readJson(S.data, 'ledger.json', {})
  for (const k in led) add(k, led[k], 'ledger')
  for await (const [name, h] of S.data.entries()) {
    if (h.kind !== 'file') continue
    let o
    try { o = JSON.parse(await (await h.getFile()).text()) } catch { continue } // file đang ghi dở / hỏng: lần đọc sau sẽ thấy
    if (/^ext-.+\.json$/.test(name)) for (const k in o) add(k, o[k], name)
    else if (/^plan-.+\.json$/.test(name) && Date.now() - Date.parse(o.created) < PLAN_TTL) // kế hoạch cũ bỏ dở không giữ mãi
      for (const it of o.items || []) if (it.status === 'pending') add(it.key, { status: 'reserved', shop: o.shop, title: it.title, design: it.design || undefined, run: '', since: '', at: new Date().toISOString() }, 'plan')
  }
  S.claims = claims; S.byTitle = byTitle; S.designs = designs
  S.ledger = led
}
function owner(it) {
  const cs = [...(S.claims[it.key] || []), ...(S.byTitle[norm(it.title)] || []).filter((c) => c.key !== it.key)]
  const me = cs.find(isMe), others = cs.filter((c) => !isMe(c))
  if (!me) return { mine: false, why: others.length ? reason(others[0]) : '' }
  const b = others.find((o) => beats(o, me))
  return b ? { mine: false, why: reason(b) } : { mine: true, why: '' }
}
// lý do mẫu không chọn được ('' = trống hoặc đang là của mình)
const taken = (it) => (it.only && it.only !== S.shop ? `dành cho ${it.only}` : owner(it).why)
const free = (it) => !taken(it)

/* ---------- mẫu hot (dòng Design:) ----------
   Một design có nhiều bộ mockup khác nhau; mỗi shop chỉ nhận MỘT bộ của mỗi design. Bộ có ảnh quá giống
   bộ mà shop khác đã lấy (cùng thư mục ngày) thì chặn, để người làm lại mockup. Ngưỡng: config.similar_max. */
const dmark = (it) => (it.design ? { design: it.design } : {})
// các shop (trừ lượt đang chạy của mình) đã đăng / đang giữ / chờ kiểm tra một bộ của design này
const designShops = (d) => new Set((S.designs?.[d] || []).filter((c) => !isMe(c)).map((c) => c.shop).filter(Boolean))
const HASH = new Map()
async function dhash(dir, name) {
  const k = `${dir.name}/${name}`
  if (HASH.has(k)) return HASH.get(k)
  let v = null
  try {
    const f = await fileIn(dir, name)
    const bm = await createImageBitmap(f, { resizeWidth: 9, resizeHeight: 8, resizeQuality: 'high' })
    const cv = new OffscreenCanvas(9, 8), cx = cv.getContext('2d')
    cx.drawImage(bm, 0, 0); bm.close?.()
    const px = cx.getImageData(0, 0, 9, 8).data
    const g = (x, y) => { const i = (y * 9 + x) * 4; return 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2] }
    v = []
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) v.push(g(x, y) > g(x + 1, y) ? 1 : 0)
  } catch { v = null }
  HASH.set(k, v)
  return v
}
// khoảng cách nhỏ nhất giữa ảnh của hai bộ (0 = y hệt, ảnh khác mẫu thường > 15); null = không đọc được
async function setDistance(a, b) {
  let best = null
  for (const x of a.imgs) for (const y of b.imgs) {
    const hx = await dhash(a.dir, x), hy = await dhash(b.dir, y)
    if (!hx || !hy) continue
    let d = 0
    for (let i = 0; i < 64; i++) d += hx[i] !== hy[i]
    best = best == null ? d : Math.min(best, d)
  }
  return best
}
// lý do một bộ hot không chọn được cho shop này ('' = được)
async function hotBlock(it, all, chosen) {
  if (!it.design) return ''
  if (chosen.has(it.design)) return 'đã chọn một bộ khác của design này'
  if (designShops(it.design).has(S.shop)) return `${S.shop} đã có design ${it.design}`
  const max = +(S.cfg?.similar_max ?? 10)
  for (const o of all) {
    if (o.design !== it.design || o.key === it.key) continue
    if (!(S.claims[o.key] || []).some((c) => !isMe(c))) continue // chỉ so với bộ shop khác đã lấy
    const d = await setDistance(it, o)
    if (d != null && d <= max) return `ảnh quá giống bộ ${o.imgs.join('+')} (khoảng cách ${d}) – làm lại mockup`
  }
  return ''
}
// ghi file riêng của shop này (chỉ profile này ghi, các lần ghi nối đuôi nhau)
let chain = Promise.resolve()
function writeOwn(fn) {
  const p = chain.then(async () => {
    const o = await readJson(S.data, ownName(), {})
    for (const k of Object.keys(o)) if (expired(o[k])) delete o[k]
    fn(o)
    await writeJson(S.data, ownName(), o)
  })
  chain = p.catch(() => {})
  return p
}
const release = (keys) => writeOwn((o) => { for (const k of keys) if (o[k]?.status === 'reserved' && o[k].run === S.run) delete o[k] })
// Lượt bị bỏ dở (đóng tab, reload extension…) không kịp trả mẫu → chỗ giữ của chính shop này kẹt 6 giờ.
// Hỏi các tab bảng điều khiển khác của profile này lượt nào còn sống; chỗ giữ của shop mình thuộc lượt
// đã chết thì xoá luôn. (Shop kia ghi file riêng ext-<shop kia>.json nên không bị đụng tới.)
// mã riêng của profile SunBrowser này (mỗi profile có chrome.storage riêng) → biết chỗ giữ nào do chính máy này ghi
const PROF = (async () => {
  try {
    let { pfProf } = await chrome.storage.local.get('pfProf')
    if (!pfProf) { pfProf = Math.random().toString(36).slice(2, 10); await chrome.storage.local.set({ pfProf }) }
    return pfProf
  } catch { return '' }
})()
const { dropDeadOwn, otherProfileSameShop } = createReservations({
  S, PROF, writeOwn, readJson, ownName, sleep,
  channel: typeof BroadcastChannel === 'function' ? new BroadcastChannel('pf-lister') : null,
})

/* ---------- chọn mẫu ---------- */
$('plan').onclick = async () => {
  if (!(await loadData(true))) return log('Chưa chọn posh-data.')
  if (!(await checkAssets(true))) return log('Chưa chọn đủ ảnh của shop (size, color, thank-you).')
  if (!S.day || !(await perm(S.day, 'read', true))) return log('Chưa chọn thư mục mockup.')
  const L = await loadListings()
  if (!L) return log('Thư mục đã chọn không có listings.txt.')
  const c = S.cfg
  // chọn lại: trả các mẫu đang giữ của lần chọn trước
  const old = S.items.filter((x) => x.status === 'pending').map((x) => x.key)
  if (old.length) await release(old)
  S.items = []; render(); $('start').disabled = true
  if (await otherProfileSameShop().catch(() => false))
    log(`⚠ Một SunBrowser KHÁC cũng đang để "Shop của profile này" = ${S.shop}. Mở tab Cài đặt ở profile kia và chọn đúng shop của nó, không thì 2 bên xoá chỗ giữ của nhau.`)
  const freed = await dropDeadOwn().catch(() => 0)
  if (freed) log(`Đã trả lại ${freed} mẫu bị giữ từ lượt trước bị bỏ dở (đóng tab / reload extension).`)
  S.run = `${S.shop}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  await readAll()
  const all = L.all
  const n = Math.max(1, +$('n').value || 1)
  const bad = new Set() // thiếu ảnh
  S.items = []
  // chọn → giữ chỗ → đọc lại; mẫu nào profile kia giữ trước trong cùng lúc thì bỏ và tự chọn bù (tối đa 4 lượt)
  for (let round = 0; round < 4 && S.items.length < n; round++) {
    if (round) await sleep(rnd(800, 2500)) // lệch nhịp với profile kia
    const have = new Set(S.items.map((x) => x.key))
    const pool = all.filter((it) => !have.has(it.key) && !bad.has(it.key) && free(it)).sort(() => Math.random() - 0.5)
      .sort((a, b) => !!b.design - !!a.design) // bộ hot lên đầu (sort ổn định nên vẫn ngẫu nhiên trong từng nhóm)
    const pick = []
    const chosen = new Set(S.items.map((x) => x.design).filter(Boolean))
    for (const it of pool) {
      if (S.items.length + pick.length >= n) break
      const hb = await hotBlock(it, all, chosen)
      if (hb) { if (!round && /quá giống/.test(hb)) log(`Bỏ qua "${it.title}": ${hb}`); continue }
      if (it.design) chosen.add(it.design)
      const miss = []
      for (const f of it.imgs) if (!(await fileIn(it.dir, f))) miss.push(f)
      if (miss.length) { bad.add(it.key); log(`Bỏ qua "${it.title}": thiếu ảnh ${miss.join(', ')}`); continue }
      const k = kindOf(it.title, c.types), ty = c.types[k]
      pick.push({
        ...it, type: k, sides: twoSided(it) ? 2 : 1, status: 'pending',
        photos: [...it.imgs.map((f) => [it.dir, f]), ...CHARTS[ty.charts].map((k) => S.imgs[k]), S.imgs.thanks],
        fill: { title: it.title, desc: it.desc, cat: c.category, sub: ty.sub, sizes: c.sizes, cond: c.condition, brand: c.brand, tags: it.tags,
          price: pickPrice(ty, it), orig: Math.floor(rnd(ty.orig[0], ty.orig[1] + 1)) },
      })
    }
    if (!pick.length) break
    const now = new Date().toISOString(), prof = await PROF
    await writeOwn((o) => { for (const it of pick) o[it.key] = { status: 'reserved', shop: S.shop, title: it.title, ...dmark(it), run: S.run, since: now, at: now, prof } })
    await sleep(rnd(500, 1000)) // chờ profile kia kịp ghi rồi mới so
    await readAll()
    const all2 = [...S.items, ...pick], keep = all2.filter((it) => owner(it).mine), lost = all2.filter((it) => !owner(it).mine)
    if (lost.length) await release(lost.map((x) => x.key))
    S.items = keep
  }
  render()
  $('start').disabled = !S.items.length
  log(S.items.length >= n ? `Đã chọn và giữ ${S.items.length} mẫu cho ${S.shop}.`
    : S.items.length ? `Chỉ còn ${S.items.length} mẫu chọn được (bạn nhập ${n}) → đã chọn và giữ hết ${S.items.length} mẫu đó cho ${S.shop}.`
    : `Không còn mẫu nào chọn được cho ${S.shop} trong thư mục này.`)
  showDay()
}
function render() {
  $('list').innerHTML = S.items.map((it) =>
    `<li class="${it.status === 'listed' ? 'done' : it.status === 'failed' ? 'fail' : it.status === 'running' ? 'cur' : ''}">[${S.cfg?.types?.[it.type]?.label || it.type}${it.sides === 2 ? ' 2 mặt' : ''} $${it.fill.price}${it.design ? ` 🔥${it.design}` : ''}] ${it.title}${it.note ? ` – ${it.note}` : ''}</li>`).join('')
}

/* ---------- điều khiển tab Poshmark ---------- */
let tabId = null
const exec = async (func, args = []) => (await chrome.scripting.executeScript({ target: { tabId }, func, args }))[0]?.result
const injectLib = () => chrome.scripting.executeScript({ target: { tabId }, files: ['lister/posh-lib.js'] })
async function waitLoaded(ms = 60000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const t = await chrome.tabs.get(tabId).catch(() => null)
    if (!t) throw new Error('tab Poshmark đã bị đóng')
    if (t.status === 'complete') return t
    await sleep(700)
  }
  throw new Error('trang tải quá lâu')
}
async function go(url) {
  // mẫu sau: đổi trang ngay trong tab đăng, KHÔNG kéo tab lên trước → bạn ở tab nào cũng được
  if (tabId && (await chrome.tabs.get(tabId).catch(() => null))) await chrome.tabs.update(tabId, { url })
  else {
    const w = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null)
    tabId = (await chrome.tabs.create({ url, active: true, ...(w ? { windowId: w.id } : {}) })).id
  }
  // không cho Chrome tự tắt (discard) tab đăng khi nó nằm ở nền
  await chrome.tabs.update(tabId, { autoDiscardable: false }).catch(() => {})
  await sleep(1500)
  await waitLoaded()
  await sleep(rnd(3000, 6000))
  await injectLib()
}
const readB64 = (file) => new Promise((res, rej) => {
  const r = new FileReader()
  r.onload = () => res(String(r.result).split(',')[1])
  r.onerror = () => rej(r.error)
  r.readAsDataURL(file)
})

// chạy trong trang: đưa ảnh vào ô chọn file của form
function pageUpload(files) {
  const inp = document.querySelector('[data-test="img-file-input"], #img-file-input, input[name="img-file-input"]') ||
    [...document.querySelectorAll('input[type=file]')].find((i) => /image/.test(i.accept || '')) || document.querySelector('input[type=file]')
  if (!inp) return 'no file input'
  const dt = new DataTransfer()
  for (const f of files) {
    const bin = atob(f.b64), u = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
    dt.items.add(new File([u], f.name, { type: f.type || 'image/jpeg' }))
  }
  inp.files = dt.files
  inp.dispatchEvent(new Event('input', { bubbles: true }))
  inp.dispatchEvent(new Event('change', { bubbles: true }))
  return 'ok ' + files.length
}

async function waitJob(maxMs) {
  const end = Date.now() + maxMs
  while (Date.now() < end) {
    await sleep(rnd(5000, 8000))
    if (await exec(() => window.PA.captcha())) throw new Error('CAPTCHA')
    const s = JSON.parse((await exec(() => window.PA.st())) || '{}')
    if (s.done) return s
  }
  throw new Error('điền form quá lâu')
}

function problems(s, it) {
  const p = [], d = it.fill, c = s.check || {}
  if (s.err) p.push(s.err)
  if (s.miss?.length) p.push('thiếu ' + s.miss.join(', '))
  if (String(c.price) !== String(d.price)) p.push(`giá ${c.price}`)
  if (String(c.orig) !== String(d.orig)) p.push(`giá gốc ${c.orig}`)
  const want = Object.values(d.sizes).map(String).sort().join(','), got = (c.qty || '').split(',').filter(Boolean).sort().join(',')
  if (got !== want) p.push(`số lượng ${c.qty || 'trống'}`)
  if (!/women/i.test(c.sel || '') || !/tops/i.test(c.sel || '')) p.push('danh mục')
  if (c.imgs && c.imgs < it.photos.length) p.push(`ảnh ${c.imgs}/${it.photos.length}`)
  return p
}

async function findOnCloset(title) {
  for (let i = 0; i < 2; i++) {
    await sleep(rnd(4000, 7000))
    await injectLib()
    const u = await exec((t) => window.PA.found(t), [title])
    if (u && u !== 'not found') return u
    await sleep(10000)
    await chrome.tabs.reload(tabId)
    await sleep(1500); await waitLoaded()
  }
  return null
}

async function listOne(it) {
  await go('https://poshmark.com/create-listing')
  const who = await exec(() => window.PA.closet())
  if (who && who !== S.shop) throw Object.assign(new Error(`profile này đang đăng nhập ${who}, không phải ${S.shop}`), { fatal: true })
  if (/\/login/.test((await chrome.tabs.get(tabId)).url)) throw Object.assign(new Error('chưa đăng nhập Poshmark'), { fatal: true })

  const files = []
  for (const p of it.photos) {
    // [thư mục, tên] cho ảnh mockup; file handle cho ảnh của shop
    const f = Array.isArray(p) ? await fileIn(p[0], p[1]) : await p.getFile()
    if (!f) throw new Error('không đọc được ảnh ' + (Array.isArray(p) ? p[1] : p.name))
    files.push({ name: f.name, type: f.type, b64: await readB64(f) })
  }
  const up = await exec(pageUpload, [files])
  if (!/^ok/.test(up)) throw new Error('không tải được ảnh: ' + up)
  log(`  đã đưa ${files.length} ảnh, đang điền form…`)
  await sleep(rnd(2500, 4500))

  await exec((d) => window.PA.run('fill', d), [it.fill])
  const s = await waitJob(5 * 60000)
  const p = problems(s, it)
  if (p.length) throw new Error('form chưa đúng: ' + p.join('; '))

  log('  form đúng, bấm List…')
  await exec(() => window.PA.run('publish'))
  const end = Date.now() + 90000
  let url = '', warn = ''
  while (Date.now() < end) {
    await sleep(2000)
    url = (await chrome.tabs.get(tabId)).url || ''
    if (/\/closet\/|\/listing\//.test(url)) break
    const st = JSON.parse((await exec(() => window.PA && window.PA.st()).catch(() => null)) || '{}')
    if (st.err) throw new Error('đăng lỗi: ' + st.err)
    if (st.warn) warn = st.warn
  }
  if (!/\/closet\/|\/listing\//.test(url)) {
    warn = (await exec(() => window.PA && window.PA.warn && window.PA.warn()).catch(() => '')) || warn
    // Poshmark hiện cảnh báo thay vì đăng: ghi nguyên văn để biết từ nào bị chặn, rồi làm mẫu tiếp theo
    if (warn) throw Object.assign(new Error('Poshmark cảnh báo, chưa đăng: ' + warn), { maybeListed: true, warn })
    throw Object.assign(new Error('bấm List xong nhưng trang không chuyển – kiểm tra closet trước khi đăng lại'), { fatal: true, maybeListed: true })
  }
  await waitLoaded()
  if (/\/listing\//.test(url)) return url.split('?')[0]
  // không đăng lại khi chưa tìm trên closet: có thể đã đăng rồi
  const found = await findOnCloset(it.title)
  if (!found) throw Object.assign(new Error('không thấy listing trên closet – kiểm tra tay trước khi đăng lại'), { fatal: true, maybeListed: true })
  return found
}

const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const markLedger = async (it, url) => {
  const v = { shop: S.shop, title: it.title, url, date: ymd(), ...dmark(it) }
  await writeOwn((o) => { o[it.key] = v })
  // ghi thêm vào ledger.json cho công cụ cũ; có bị đè thì ext-<shop>.json vẫn giữ bản đúng
  try { const led = await readJson(S.data, 'ledger.json', {}); led[it.key] = v; await writeJson(S.data, 'ledger.json', led) } catch { /* không sao */ }
}
// đã bấm List mà không chắc đã lên → chặn mãi tới khi người kiểm tra
const markCheck = (it, note) => writeOwn((o) => { o[it.key] = { status: 'check', shop: S.shop, title: it.title, ...dmark(it), note, date: ymd() } })
// trước mỗi mẫu: gia hạn chỗ giữ các mẫu còn lại, rồi xem mẫu này còn là của mình không
// trả '' nếu mẫu vẫn là của mình, còn không thì lý do
async function stillMine(it, rest) {
  const now = new Date().toISOString(), prof = await PROF
  await writeOwn((o) => { for (const x of rest) if (o[x.key]?.run === S.run) o[x.key].at = now })
  await readAll()
  let w = owner(it)
  if (!w.mine && !w.why) {
    // chỗ giữ của mình bị mất (file bị ghi đè) nhưng không ai khác giữ/đăng mẫu này → giữ lại rồi làm tiếp
    await writeOwn((o) => { o[it.key] = { status: 'reserved', shop: S.shop, title: it.title, ...dmark(it), run: S.run, since: now, at: now, prof } })
    await readAll()
    w = owner(it)
  }
  return w.mine ? '' : (w.why || 'mất chỗ giữ')
}

$('start').onclick = async () => {
  if (S.running) return
  // xin lại quyền trong lúc còn cú bấm của người dùng
  if (!(await perm(S.data, 'readwrite', true)) || !(await checkAssets(true)) || !(await perm(S.day, 'read', true))) return log('Chưa đủ quyền đọc/ghi thư mục.')
  S.running = true; S.stop = false
  $('start').disabled = true; $('stop').disabled = false; $('plan').disabled = true
  const todo = S.items.filter((x) => x.status === 'pending')
  let ok = 0, failRow = 0
  const pause = S.cfg.listing_pause_s || [30, 90]
  for (let i = 0; i < todo.length; i++) {
    const it = todo[i]
    const why = await stillMine(it, todo.slice(i))
    if (why) {
      it.status = 'failed'; it.note = `${why}, bỏ qua`; render()
      log(`${i + 1}/${todo.length} bỏ qua "${it.title}": ${it.note}`)
      continue
    }
    it.status = 'running'; render()
    log(`${i + 1}/${todo.length} ${it.title}`)
    try {
      const url = await listOne(it)
      try { await markLedger(it, url) } catch (x) {
        throw Object.assign(new Error(`ĐÃ ĐĂNG ${url} nhưng không ghi được ledger (${x})`), { fatal: true, maybeListed: true })
      }
      it.status = 'listed'; it.note = ''; ok++; failRow = 0
      log(`  ✅ ${url}`)
    } catch (e) {
      it.status = 'failed'; it.note = String(e.message || e).slice(0, e.warn ? 420 : 120)
      log(`  ❌ ${it.note}`)
      // có thể đã lên Poshmark → giữ ở trạng thái chờ kiểm tra; còn lại thì trả mẫu cho lần sau
      await (e.maybeListed ? markCheck(it, it.note) : release([it.key])).catch((x) => log('  ⚠ không ghi được ledger: ' + x))
      failRow++
      if (e.message === 'CAPTCHA') { log('Gặp CAPTCHA: DỪNG. Bạn tự xử lý trên trang rồi chạy lại.'); S.stop = true }
      else if (e.fatal) S.stop = true
      else if (failRow >= 2) { log('Lỗi 2 mẫu liên tiếp: dừng để kiểm tra.'); S.stop = true }
    }
    render()
    if (S.stop || i === todo.length - 1) break
    const w = Math.round(rnd(pause[0], pause[1]))
    log(`  nghỉ ${w}s…`)
    for (let k = 0; k < w && !S.stop; k++) await sleep(1000)
  }
  // dừng giữa chừng: trả các mẫu chưa làm, rồi bỏ chúng khỏi danh sách (chọn lại mới giữ lại được)
  const left = S.items.filter((x) => x.status === 'pending')
  if (left.length) {
    await release(left.map((x) => x.key)).catch(() => {})
    for (const x of left) { x.status = 'failed'; x.note = 'chưa đăng, đã trả lại' }
    render()
  }
  log(`Xong: đăng ${ok}/${todo.length}.` + (S.stop ? ' (đã dừng)' : ''))
  // cho bảng "Hôm nay" + file báo cáo
  const bad = todo.filter((x) => x.status === 'failed')
  await chrome.storage.local.set({ pfListLast: { at: Date.now(), shop: S.shop, ok, total: todo.length,
    check: bad.filter((x) => /kiểm tra|cảnh báo/.test(x.note || '')).map((x) => ({ title: x.title, note: x.note })),
    failed: bad.filter((x) => !/kiểm tra|cảnh báo|đã trả lại|bỏ qua/.test(x.note || '')).map((x) => ({ title: x.title, note: x.note })) } })
  chrome.runtime.sendMessage({ type: 'pf-report-save' }).catch(() => {})
  window.PFDash?.refresh()
  S.running = false
  $('stop').disabled = true; $('plan').disabled = false
  $('start').disabled = !S.items.some((x) => x.status === 'pending')
}
$('stop').onclick = () => { S.stop = true; log('Sẽ dừng sau mẫu đang làm.') }
// lỡ đóng cửa sổ khi đang chạy: hỏi lại (mẫu đang giữ sẽ tự nhả sau 6 giờ)
window.addEventListener('beforeunload', (e) => { if (S.running) { e.preventDefault(); e.returnValue = '' } })

/* ---------- mở lại ---------- */
;(async () => {
  S.data = await kv.get('data'); S.day = await kv.get('day'); S.shop = (await kv.get('shop')) || ''
  if (await loadData(false)) { await loadImgs(); await checkAssets(false) }
  if (S.day && (await perm(S.day, 'read', false))) showDay()
  else if (S.day) $('daySt').textContent = `${S.day.name} (bấm "Chọn thư mục mockup" để cấp lại quyền)`
})()
