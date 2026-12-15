import type { CatalogEntry, PoshOrder, Row, Settings } from './types'
import { catalogKey } from './storage'
import { pickColor } from './colors'

const COLORS = [
  'Sport Grey', 'Sport Gray', 'Dark Heather', 'Military Green', 'Forest Green', 'Light Blue', 'Light Pink', 'Royal Blue',
  'Irish Green', 'Ash Grey', 'Heather Grey', 'Black', 'White', 'Navy', 'Maroon', 'Sand', 'Ivory', 'Pepper', 'Charcoal',
  'Natural', 'Red', 'Pink', 'Purple', 'Orange', 'Yellow', 'Daisy', 'Brown', 'Olive', 'Moss', 'Khaki', 'Blue Jean',
  'Washed Denim', 'Chambray', 'Berry', 'Crimson', 'Watermelon', 'Butter', 'Seafoam', 'Sage', 'Grey', 'Gray', 'Green', 'Blue',
]

// Tên loại hoodie zip như team đang ghi trong sheet
export const ZIP_TYPE = 'Zip Hoodie Gildan 18600'
// "Zip Up", "Zipup", "Zip-Up", "Full Zip", "Zipper", "zip hoodie" (không bắt "zipcode")
export const isZipText = (t: string) => /\bzip(?:[\s-]?up|per|ped)?\b|\bfull[\s-]?zip/i.test(t)
// Áo in 2 mặt: tên ("2 Sided", "Doublesided", "Front and Back") hoặc mô tả ("graphic on the back", "back print",
// "The back features", "across the back", "front portrait and back tour date design"…). Không bắt "back to school", "throwback", "laid-back".
export const isTwoSidedText = (t: string) =>
  /\b(?:2|two|double)[\s-]?sided\b|\bdoublesided\b|\bfront\s*(?:and|&|\+|\/)\s*back\b|\bback\s+(?:print|design|graphic|artwork|side|features|displays|shows|has)\b|\b(?:on|across|to)\s+(?:the\s+)?back\b(?!\s+(?:to|in)\b)|\bprinted\s+back\b|\bfront\b[^.]{0,60}\band\s+back\b/i.test(t)

export function guessType(title: string): string {
  const t = title.toLowerCase()
  if (/hoodie|hooded|jacket/.test(t) && isZipText(t)) return ZIP_TYPE
  if (/hoodie|hooded/.test(t)) return 'Hoodie'
  if (/sweatshirt|crewneck|crew neck/.test(t)) return 'Sweatshirt'
  if (/comfort colou?rs?/.test(t)) return 'Comfort color T-shirt'
  return 'Classic T-Shirt'
}

export function guessColor(title: string): string {
  const t = title.toLowerCase()
  // ưu tiên màu nằm cuối tên listing
  let best = '', pos = -1
  for (const c of COLORS) {
    const i = t.lastIndexOf(c.toLowerCase())
    if (i >= 0 && (i > pos || (i === pos && c.length > best.length))) { best = c; pos = i }
  }
  return best
}

// Đơn bundle nhiều áo → mỗi áo một dòng (size, màu, design riêng), dùng chung label + tracking.
// Giống cách team ghi tay: dòng đầu giữ TỔNG tiền về của đơn, các dòng sau để trống (khi ghi sheet sẽ gộp ô).
export function expandOrder(o: PoshOrder): PoshOrder[] {
  const items = (o.items || []).filter((x) => x && x.title)
  if (items.length === 0) return [o]
  if (items.length === 1) {
    const it = items[0]
    const own = !!it.image && it.image !== o.image // áo có ảnh riêng → dùng thông tin 2 mặt của áo đó
    return [{ ...o, title: it.title || o.title, size: it.size || o.size, image: it.image || o.image,
      sides: own ? it.sides : it.sides ?? o.sides, imageBack: own ? it.imageBack : it.imageBack ?? o.imageBack }]
  }
  return items.map((it, i) => ({
    ...o,
    orderId: i === 0 ? o.orderId : `${o.orderId}~${i + 1}`,
    baseId: o.orderId,
    part: { i: i + 1, n: items.length },
    title: it.title,
    size: it.size,
    price: it.price ?? o.price,
    image: it.image || o.image,
    sides: it.sides,
    imageBack: it.imageBack,
    earning: i === 0 ? o.earning : undefined,
  }))
}

const num = (v: string) => { const n = Number(String(v).replace(',', '.')); return v === '' || !isFinite(n) ? 0 : n }

// Dùng cùng thứ tự cho bảng và Sheet, không thay đổi danh sách gốc.
export function orderGroups(rows: Row[]): Row[][] {
  const groups = new Map<string, Row[]>()
  for (const r of rows) {
    const id = r.order.part && r.order.baseId
    const key = id ? 'bundle:' + id : 'row:' + r.key
    const group = groups.get(key)
    if (group) group.push(r)
    else groups.set(key, [r])
  }
  return Array.from(groups.values(), group =>
    group.sort((a, b) => (a.order.part?.i ?? 0) - (b.order.part?.i ?? 0)))
}

// Dữ liệu cũ có thể đã chia earning ra nhiều áo.
export function bundleTotal(group: Row[], field: 'earning' | 'cost'): string {
  const values = group.map(r => r[field]).filter(v => v !== '')
  if (!values.length) return ''
  if (values.length === 1) return values[0]
  return String(Math.round(values.reduce((sum, v) => sum + num(v), 0) * 100) / 100)
}

// Khi còn sửa, từng áo có thể đổi size, màu, loại, công nghệ in và chi phí độc lập.
export function mergeBundleCell(group: Row[], field: keyof Row): boolean {
  const first = group[0]
  if (group.length < 2 || !group.every(r => r.done === first.done)) return false
  if (field === 'earning' || (first.done && field === 'cost')) return true
  if (field !== 'tracking' && !(first.done && ['size', 'color', 'type', 'tech'].includes(field))) return false
  return group.every(r => r[field] === first[field])
}

export type SharedField = 'buyer' | 'shop' | 'tracking' | 'earning'

export function editBundle(rows: Row[], group: Row[], field: SharedField, value: string): Row[] {
  const keys = new Set(group.map(r => r.key))
  return rows.map(r => keys.has(r.key) && !r.done
    ? { ...r, skipped: field === 'tracking' ? undefined : r.skipped, [field]: field === 'earning' && r.key !== group[0].key ? '' : value }
    : r)
}

// Xếp các dòng sắp ghi: áo của cùng một bundle nằm liền nhau theo thứ tự 1..n.
// Bundle chưa đủ áo sẵn sàng → giữ lại cả đơn (không ghi lẻ từng áo).
// Dòng đầu bundle: Earning tổng + Cost = cộng cost mọi áo; dòng sau Earning/Cost trống.
// merges: vị trí (tính từ 0 trong danh sách trả về) + số dòng của mỗi bundle, để gộp ô G/H/K/L/Q/AB.
export function prepareWrite(todo: Row[]): { rows: Row[]; held: Row[]; merges: { start: number; n: number }[] } {
  const rows: Row[] = [], held: Row[] = [], merges: { start: number; n: number }[] = []
  for (const g of orderGroups(todo)) {
    const n = g[0].order.part?.n
    if (!n) { rows.push(...g); continue }
    if (g.length < n) { held.push(...g); continue }
    const rawEarning = bundleTotal(g, 'earning')
    const earning = rawEarning === '' ? '' : String(Math.round(num(rawEarning) * 100) / 100)
    const total = num(bundleTotal(g, 'cost'))
    merges.push({ start: rows.length, n })
    g.forEach((r, i) => rows.push({
      ...r,
      earning: i === 0 ? earning : '',
      cost: i === 0 ? (total ? String(Math.round(total * 100) / 100) : '') : '',
    }))
  }
  return { rows, held, merges }
}

export function buildRow(order: PoshOrder, cat: Record<string, CatalogEntry>, s: Settings): Row {
  const c = cat[catalogKey(order.title)]
  const type = c?.type || guessType(order.title)
  const twoName = isTwoSidedText(order.title)
  const two = twoName || order.sides === 2 // extension đã đọc mô tả listing
  // ảnh mặt sau riêng do extension lấy (= ảnh mockup thì là 2 mặt chung 1 ảnh)
  const back = order.imageBack && order.imageBack !== order.image ? order.imageBack : ''
  const size = order.size || ''
  // màu: catalog (đã nhớ) → đúng tên màu trong bảng ở tiêu đề → để trống, App đo màu ảnh sau
  const byName = c?.color ? null : pickColor(order.title, type)
  return {
    key: order.orderId,
    order,
    shop: order.shop,
    buyer: order.buyer,
    size,
    color: c?.color || byName?.color.name || '',
    colorSrc: c?.color ? 'catalog' : byName ? 'tên' : '',
    earning: order.earning != null ? String(order.earning) : '',
    cost: s.costs[`${type}|${size}`] ?? '',
    type,
    tech: c?.tech || s.defaultTech,
    designMT: c?.designMT || '',
    designMS: c?.designMS || '',
    mockupMT: order.image || '',
    mockupMS: c?.mockupMS || (two ? back || order.image || '' : ''),
    sides: c?.mockupMS || two ? 2 : 1,
    sidesSrc: c?.mockupMS ? 'catalog' : twoName ? 'tên' : two ? 'mô tả' : '',
    ...(back ? { backPic: back } : {}),
    typeSrc: c?.type ? 'catalog' : 'tên',
    sleeveL: c?.sleeveL || '',
    sleeveR: c?.sleeveR || '',
    variant: c?.variant || '',
    note: order.part ? `Bundle ${order.part.i}/${order.part.n}` : '',
    tracking: '',
    date: order.date || localISO(),
    labelLink: '',
  }
}

// Số dạng VN: 13.6 → "13,6"
export const vnNum = (v: string) => {
  const n = Number(String(v).replace(',', '.'))
  return v === '' || !isFinite(n) ? '' : String(Math.round(n * 100) / 100).replace('.', ',')
}

export const localISO = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const dmy = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d}/${m}/${y}`
}

export function missing(r: Row, s: Settings): string[] {
  const m: string[] = []
  if (!r.label) m.push('label')
  if (!r.tracking) m.push('tracking')
  if (!s.accMap[r.shop]) m.push('mã acc')
  if (!r.size) m.push('size')
  if (!r.color) m.push('màu')
  if (!r.earning && !(r.order.part && r.order.part.i > 1)) m.push('earning') // bundle: tiền về tổng nằm ở dòng đầu
  return m
}

// Các khối ô ghi vào sheet (bỏ H = công thức, M = ROI)
export function sheetBlocks(r: Row, s: Settings) {
  const [y, month] = r.date.split('-').map(Number)
  // cùng năm hiện tại → "d/m" như các dòng cũ; khác năm → "d/m/yyyy" để không lệch năm
  const date = y === new Date().getFullYear() ? dmy(r.date).replace(/\/\d{4}$/, '') : dmy(r.date)
  return {
    BG: [month, date, s.team, s.seller, s.accMap[r.shop] ?? r.shop, r.buyer],
    IK: [r.size, r.color, vnNum(r.earning)],
    L: vnNum(r.cost),
    // N..AB (từ 08-12-2026 sheet thêm X Sleeve Left, Y Sleeve Right → Variant Z, Note AA, Tracking AB)
    NZ: [1, '', r.type, r.labelLink, r.tech, r.designMT, r.designMS, r.mockupMT, r.mockupMS, '', r.sleeveL || '', r.sleeveR || '', r.variant, r.note, r.tracking ? "'" + r.tracking : ''],
  }
}

// Dòng đầy đủ B..AB (H để trống) dùng cho CSV / copy
export function fullLine(r: Row, s: Settings): (string | number)[] {
  const b = sheetBlocks(r, s)
  return [...b.BG, '', ...b.IK, b.L, '', ...b.NZ.slice(0, -1), r.tracking]
}

export const HEADER = ['Month', 'Date', 'Team', 'Seller', 'Tên acc', 'ID Cus.', 'ID Order', 'Size', 'Color', 'Earning', 'Cost', 'ROI', 'SL', 'Trạng thái', 'Loại', 'Label', 'Công Nghệ IN', 'Design MT', 'Design MS', 'Mockup MT', 'Mockup MS', 'Image MT', 'Sleeve Left', 'Sleeve Right', 'Variant', 'Note đơn', 'Tracking']

export function toCSV(rows: Row[], s: Settings) {
  const esc = (v: string | number) => {
    const t = String(v)
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  return '﻿' + [HEADER, ...rows.map((r) => fullLine(r, s))].map((l) => l.map(esc).join(',')).join('\n')
}

export const toTSV = (rows: Row[], s: Settings) =>
  rows.map((r) => fullLine(r, s).map((v) => String(v).replace(/[\t\n]/g, ' ')).join('\t')).join('\n')

// ---- Áo 2 mặt / hoodie zip: gộp các dấu hiệu (tên, mô tả listing, ảnh mockup, đơn cũ trong sheet, bấm tay) ----
// Thứ tự tin: bấm tay > catalog > dấu hiệu tự động. Tự động chỉ NÂNG 1 → 2 mặt, không tự hạ xuống 1.

// Đổi số mặt. 2 mặt mà chưa có Mockup MS → dùng ảnh mặt sau của đơn cũ nếu có, không thì = Mockup MT (2 mặt chung 1 hình).
// Ảnh kế tiếp trong listing chỉ là mặt sau khi ảnh mockup KHÔNG có 2 áo chung 1 hình
// (chung 1 hình thì ảnh kế tiếp thường là size chart / color chart → không lấy).
const backPicOf = (r: Row) => (r.twoUpImg ? '' : r.backPic || '')

export function sidesPatch(r: Row, n: 1 | 2, src: string, backImage = ''): Partial<Row> {
  if (n === 2) return { sides: 2, sidesSrc: src, mockupMS: r.mockupMS || backImage || backPicOf(r) || r.mockupMT }
  // về 1 mặt: bỏ Mockup MS do app tự điền (= MT hoặc ảnh kế tiếp trong listing); link dán tay thì giữ
  return { sides: 1, sidesSrc: src, mockupMS: r.mockupMS === r.mockupMT || (!!r.backPic && r.mockupMS === r.backPic) ? '' : r.mockupMS }
}

// Đổi loại áo; Cost tự tính lại nếu đang là giá tự điền (trống hoặc đúng giá của loại cũ)
export function typePatch(r: Row, type: string, src: string, costs: Record<string, string>): Partial<Row> {
  const auto = !r.cost || r.cost === (costs[`${r.type}|${r.size}`] ?? '')
  return { type, typeSrc: src, ...(auto ? { cost: costs[`${type}|${r.size}`] ?? '' } : {}) }
}

const locked = (src?: string) => src === 'tay' || src === 'catalog'

export interface Signals {
  twoSided?: boolean // có dấu hiệu 2 mặt
  zip?: boolean // có dấu hiệu hoodie zip
  src: string // 'mô tả' | 'ảnh' | 'sheet'
  backImage?: string // ảnh mặt sau (Mockup MS của đơn cũ cùng mẫu)
  backPic?: string // ảnh ngay sau Mockup MT trong listing (xem pictureAfter)
  twoUpImg?: boolean
  hoodieText?: boolean // mô tả/tên nói là hoodie (để nâng loại lên zip khi tên không ghi hoodie)
}

export function applySignals(r: Row, g: Signals, costs: Record<string, string>): Row {
  if (r.done) return r
  let out: Row = g.twoUpImg !== undefined ? { ...r, twoUpImg: g.twoUpImg } : r
  if (g.backPic && !out.backPic) out = { ...out, backPic: g.backPic }
  if (g.twoSided && out.sides !== 2 && !locked(out.sidesSrc)) out = { ...out, ...sidesPatch(out, 2, g.src, g.backImage) }
  // có ảnh mặt sau riêng (đơn cũ cùng mẫu, hoặc ảnh kế tiếp trong listing) → thay cho bản tự điền = Mockup MT
  const back = g.backImage || backPicOf(out)
  if (back && out.sides === 2 && out.mockupMS === out.mockupMT && out.sidesSrc !== 'tay') out = { ...out, mockupMS: back }
  // đo ảnh tới sau và thấy 2 áo chung 1 hình → bỏ ảnh kế tiếp đã lỡ điền, Mockup MS = Mockup MT
  if (out.twoUpImg && out.backPic && out.mockupMS === out.backPic && out.sides === 2 && out.sidesSrc !== 'tay') out = { ...out, mockupMS: out.mockupMT }
  if (g.zip && out.type !== ZIP_TYPE && !locked(out.typeSrc)) {
    const hoodie = /hoodie/i.test(out.type) || (g.hoodieText && g.src !== 'ảnh')
    if (hoodie) out = { ...out, ...typePatch(out, ZIP_TYPE, g.src, costs) }
  }
  return out
}

// Mã ảnh Poshmark (24 ký tự hex) trong link: .../m_<mã>.jpeg, l_wp_<mã>.webp
const picId = (u: string) => u.match(/_([a-f0-9]{24})\.[a-z]+(?:$|\?)/i)?.[1]?.toLowerCase() || ''
// Listing 2 mặt ảnh riêng: ảnh mặt sau là ảnh NGAY SAU ảnh Mockup MT (khớp 7/7 đơn team ghi tay).
// Ảnh Mockup MT không có trong danh sách (là ảnh bìa — kiểu 2 áo chung 1 hình) → '' (giữ MS = MT).
export function pictureAfter(image: string, pictures: string[]): string {
  const id = picId(image)
  if (!id) return ''
  const i = pictures.findIndex((p) => picId(p) === id)
  return i >= 0 && i + 1 < pictures.length ? pictures[i + 1] : ''
}
