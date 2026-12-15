const rnd = (a, b) => a + Math.random() * (b - a)
// "39" → 39, "39-40" → [39, 40]; rỗng → null; sai → undefined
const parseP = (v) => {
  const t = String(v ?? '').replace(/\$/g, '').trim()
  if (!t) return null
  const m = t.match(/^(\d+)(?:\s*[-–~]\s*(\d+))?$/)
  if (!m) return undefined
  const a = +m[1], b = m[2] != null ? +m[2] : a
  return a === b ? a : [Math.min(a, b), Math.max(a, b)]
}
const fmtP = (p) => (p == null ? '' : Array.isArray(p) ? (p[0] === p[1] ? `${p[0]}` : `${p[0]}-${p[1]}`) : `${p}`)

/* ---------- đọc listings.txt (giống posh.py parse_listings) ---------- */
function parseListings(text, dayName) {
  const items = []
  text = text.normalize('NFC')
  if (!/^\s*=====/m.test(text)) return parseNew(text, dayName)
  for (const blk of ('\n' + text.normalize('NFC')).split(/\n(?======)/)) {
    const m = blk.match(/^\s*=====\s*(.+?)\s*=====/)
    if (!m) continue
    const imgs = m[1].split('+').map((x) => x.trim()).filter(Boolean)
    const title = ((blk.match(/Ti[eê]u đ[eề]:\s*(.+)/) || [])[1] || '').trim()
    let desc = ((blk.match(/M[oô] t[aả]:\s*\n([\s\S]+?)\n\s*\n?Tag:/) || [])[1] || '').trim()
    const tags = ((blk.match(/Tag:\s*(.+)/) || [])[1] || '').split(',').map((t) => t.trim()).filter(Boolean)
    desc = desc.replace(/[;,]?\s*(the\s+)?exact (words|text|lettering)\s*:?\s*/gi, ' and the words ').replace(/\s{2,}/g, ' ').trim()
    // 'Design: D007' = nhiều bộ mockup của cùng một mẫu hot, mỗi bộ cho một shop (giống posh.py)
    const design = ((blk.match(/^\s*Design:\s*(\S.*?)\s*$/m) || [])[1] || '').trim().toUpperCase() || null
    if (title && imgs.length) items.push({ key: `${dayName}|${imgs.join('+')}`, imgs, title, desc, tags: tags.slice(0, 3), design })
  }
  return items
}
// kiểu mới (giống posh.py _parse_new): khối 'Design: / Shop: / Variant: / Images: / Title: / Tags: / Description: / Color:'
// Shop: <tên shop> = chỉ shop đó được chọn; General = shop nào cũng được. Ảnh nằm cạnh listings.txt hoặc trong thư mục con tên Shop.
function parseNew(text, dayName) {
  const out = []
  for (const blk of text.split(/\n\s*\n/)) {
    const f = {}
    for (const line of blk.split('\n')) {
      const m = line.match(/^\s*(Design|Shop|Variant|Images|Title|Tags|Description|Color)\s*:\s*(.*)$/i)
      if (m) f[m[1].toLowerCase()] = m[2].trim()
    }
    const imgs = (f.images || '').split(/[\s+,]+/).filter(Boolean)
    if (!f.title || !imgs.length) continue
    const desc = (f.description || '').replace(/[;,]?\s*(the\s+)?exact (words|text|lettering)\s*:?\s*/gi, ' and the words ').replace(/\s{2,}/g, ' ').trim()
    const sub = f.shop || null
    out.push({ key: `${dayName}|${imgs.join('+')}`, imgs, title: f.title, desc,
      tags: (f.tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 3),
      design: (f.design || '').toUpperCase() || null, sub, only: sub && sub.toLowerCase() !== 'general' ? sub : null })
  }
  // kiểu mới bộ nào cũng có Design: chỉ design có từ 2 bộ trở lên mới là mẫu hot (mỗi shop một bộ)
  const n = {}
  for (const it of out) if (it.design) n[it.design] = (n[it.design] || 0) + 1
  for (const it of out) if (it.design && n[it.design] < 2) it.design = null
  return out
}
// loại áo theo tiêu đề (giống posh.py kind_of): duyệt config.types theo thứ tự, loại đầu tiên có một từ khoá
// trong `match` nằm trong tiêu đề; loại có match rỗng = mặc định. Config cũ chưa có `match` dùng luật cũ.
const kindOf = (t, types) => {
  const s = (t || '').toLowerCase(), ks = Object.keys(types || {})
  if (ks.some((k) => Array.isArray(types[k].match))) {
    let dflt = null
    for (const k of ks) {
      const m = (types[k].match || []).map((x) => String(x).toLowerCase().trim()).filter(Boolean)
      if (!m.length) { dflt = dflt || k; continue }
      if (m.some((w) => s.includes(w))) return k
    }
    return dflt || ks[ks.length - 1]
  }
  if (/hoodie/.test(s)) return 'hoodie'
  if (/sweatshirt|crewneck sweat|pullover/.test(s)) return 'sweatshirt'
  if (/crewneck/.test(s) && !/\b(tee|t-shirt|tshirt|shirt)\b/.test(s)) return 'sweatshirt'
  return 'tee'
}
// giống posh.py two_sided / pick_price: price/price2 là số hoặc [min, max]; price2 dành cho áo in 2 mặt
const twoSided = (it) => /two-sided|double-sided|2-sided|front and back|on the back|back print/i.test(`${it.title} ${it.desc || ''}`)
const pickPrice = (ty, it) => {
  const p = ty.price2 != null && twoSided(it) ? ty.price2 : ty.price
  return Array.isArray(p) ? Math.floor(rnd(p[0], p[1] + 1)) : p
}

// Chrome nạp script trực tiếp. Node dùng cùng các hàm này trong kiểm thử.
if (typeof module !== 'undefined') {
  module.exports = { parseListings, kindOf, parseP, fmtP, pickPrice, twoSided }
}
