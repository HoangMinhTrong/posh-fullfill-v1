import { orderFormula } from './sheetBundles'
import type { Row, Settings } from './types'
import { missing, prepareWrite, sheetBlocks } from './rows'

export const orderId = (r: Row) => r.order.baseId || r.order.orderId || r.key
export const trackingKey = (s: string) => s.replace(/[\s'-]/g, '').toUpperCase()
const marker = 'Posh Fulfill ID: '
export type SheetState = {
  history: { row: number; buyer: string; date: string; tracking: string; label: string; order: string }[]
  nextRow: number; id: number; revision?: string
  ids: Map<string, number>; trackings: Map<string, number>; buyerDates: Map<string, number>
}
export const revisionName = (id: number) => 'PF_WRITE_V1_' + id
type SheetCell = { formattedValue?: string; note?: string }
export function sheetState(id: number, revision: string | undefined, columns: SheetCell[][]): SheetState {
  const state: SheetState = { history: [], id, revision, nextRow: 1, ids: new Map(), trackings: new Map(), buyerDates: new Map() }
  const [dates, buyers, tracking, labels] = columns
  if (!dates || !buyers || !labels || !tracking) throw new Error('Không đọc được các cột của Sheet.')
  columns.forEach(col => col.forEach((cell, i) => {
    if (cell.formattedValue || cell.note) state.nextRow = Math.max(state.nextRow, i + 2)
  }))
  tracking.forEach(({ formattedValue, note }, i) => {
    if (i > 0 && formattedValue) {
      state.trackings.set(trackingKey(formattedValue), i + 1)
      state.history.push({ row: i + 1, buyer: buyers[i]?.formattedValue ?? '', date: dates[i]?.formattedValue ?? '',
        tracking: formattedValue, label: labels[i]?.formattedValue ?? '', order: note?.startsWith(marker) ? note.slice(marker.length) : '' })
    }
    if (note?.startsWith(marker)) state.ids.set(note.slice(marker.length), i + 1)
  })
  buyers.forEach((cell, i) => {
    const date = dates[i]?.formattedValue
    if (cell.formattedValue && date) state.buyerDates.set(buyerDate(cell.formattedValue, date), i + 1)
  })
  if (state.nextRow === 1) throw new Error('Không xác định được dòng trống. Kiểm tra lại tab Team.')
  state.history.reverse()
  return state
}

function buyerDate(buyer: string, date: string) {
  const [day, month, year] = date.split('/').map(Number)
  return [buyer.trim().toLowerCase(), day, month, year || new Date().getFullYear()].join('|')
}
export function buyerWarning(r: Row, state: SheetState) {
  const row = state.buyerDates.get(buyerDate(r.buyer, r.date.split('-').reverse().join('/')))
  return row ? `@${r.buyer} cùng ngày với dòng ${row}, khác tracking` : ''
}
export function duplicate(r: Row, state: SheetState) {
  const id = state.ids.get(orderId(r))
  const track = state.trackings.get(trackingKey(r.tracking))
  if (id) return `Order ID đã có ở dòng ${id}`
  if (track) return `Tracking đã có ở dòng ${track}`
  return ''
}

export function issue(group: Row[], settings: Settings) {
  const head = group[0]
  if (head.order.part && (group.length !== head.order.part.n ||
    group.some((r, i) => r.order.part?.i !== i + 1 || r.order.part.n !== group.length))) return 'Bundle thiếu áo'
  if (group.some(r => r.done)) return 'Đã ghi'
  if (group.some(r => r.skipped)) return 'Đã có trong Sheet'
  if (new Set(group.map(r => r.labelLink).filter(Boolean)).size > 1 || group.some(r => r.buyer !== head.buyer || r.shop !== head.shop || r.date !== head.date ||
    r.tracking !== head.tracking)) return 'Bundle không khớp thông tin'
  if (group.some(r => !r.buyer.trim() || !trackingKey(r.tracking) || !r.label?.cropped?.length ||
    missing(r, settings).length || [r.cost, r.earning].some(v => v !== '' && (!v.trim() || !Number.isFinite(Number(v.replace(',', '.'))))))) return 'Thiếu hoặc sai thông tin'
  return ''
}

export function planOrders(groups: Row[][], settings: Settings, all = groups) {
  const ids = new Set<string>()
  const repeated = new Set<string>()
  const counts = new Map<string, number>()
  for (const [r] of all) {
    if (ids.has(orderId(r))) repeated.add(orderId(r))
    ids.add(orderId(r))
    const key = trackingKey(r.tracking)
    if (key) counts.set(key, (counts.get(key) || 0) + 1)
  }
  const problems = new Map<string, string>()
  const ready = groups.filter(group => {
    const head = group[0]
    const why = issue(group, settings) || (repeated.has(orderId(head)) ? 'Trùng Order ID' : '') || ((counts.get(trackingKey(head.tracking)) ?? 0) > 1 ? 'Trùng tracking trong danh sách' : '')
    if (why) problems.set(head.key, why)
    return !why
  })
  return { ready, problems, output: prepareWrite(ready.flat()).rows }
}

// Đổi vùng đánh dấu cùng giao dịch với dữ liệu. Hai máy cùng đọc một phiên bản
// không thể cùng thay nó bằng vùng mới có cùng tên.
export function sheetRequests(state: SheetState, rows: Row[], settings: Settings) {
  const { id: sheetId, nextRow } = state
  const requests: unknown[] = []
  if (state.revision) requests.push({ deleteNamedRange: { namedRangeId: state.revision } })
  requests.push({ addNamedRange: { namedRange: { name: revisionName(sheetId), range: {
    sheetId, startRowIndex: nextRow - 1, endRowIndex: nextRow - 1 + rows.length, startColumnIndex: 1, endColumnIndex: 28,
  } } } })
  const cell = (value: string | number) => ({ userEnteredValue: typeof value === 'number' ? { numberValue: value } : { stringValue: value } })
  rows.forEach((r, i) => {
    const n = nextRow + i
    const b = sheetBlocks(r, settings)
    const put = (columnIndex: number, values: unknown[], fields = 'userEnteredValue') =>
      requests.push({ updateCells: { start: { sheetId, rowIndex: n - 1, columnIndex }, rows: [{ values }], fields } })
    const day = Date.parse(r.date + 'T00:00:00Z') / 86400000 + 25569
    if (!Number.isFinite(day)) throw new Error('Ngày đặt hàng không hợp lệ')
    put(1, [cell(b.BG[0])])
    put(2, [{ ...cell(day), userEnteredFormat: { numberFormat: { type: 'DATE', pattern: String(b.BG[1]).split('/').length === 3 ? 'd/m/yyyy' : 'd/m' } } }], 'userEnteredValue,userEnteredFormat.numberFormat')
    put(3, [...b.BG.slice(2).map(cell),
      { userEnteredValue: { formulaValue: orderFormula(n) } },
      cell(b.IK[0]), cell(b.IK[1]), b.IK[2] ? cell(Number(b.IK[2].replace(',', '.'))) : {},
      ...(b.L ? [cell(Number(b.L.replace(',', '.')))] : [])])
    put(13, b.NZ.slice(0, -1).map(cell))
    put(27, [{ ...cell(r.tracking), note: marker + orderId(r) }], 'userEnteredValue,note')
  })
  return requests
}

export const columns = {
  size: ['Size', 48], color: ['Màu', 100], earning: ['Earning', 74], cost: ['Cost', 56],
  type: ['Loại', 130], tech: ['CN in', 56], designMT: ['Design MT', 130], designMS: ['Design MS', 130],
  mockupMS: ['Mockup MS', 130], sleeveL: ['Sleeve Left', 130], sleeveR: ['Sleeve Right', 130],
  variant: ['Variant', 70], note: ['Ghi chú', 110], tracking: ['Tracking', 190],
} as const
export type Column = keyof typeof columns
export const keys = Object.keys(columns) as Column[]
export const filters = { shop: 'Shop', type: 'Loại áo', tech: 'CN in', date: 'Ngày' }
export const statuses = {
  all: 'Tất cả', ready: 'Sẵn sàng', attention: 'Cần xử lý', design: 'Thiếu design', bundle: 'Bundle', done: 'Đã ghi',
}
export type Status = keyof typeof statuses
export const initial = { q: '', status: 'all' as Status, shop: '', type: '', tech: '', date: '', hideDone: false }
export function matches(group: Row[], filter: typeof initial, problems: Map<string, string>) {
  const done = group.every(r => r.done)
  const problem = problems.has(group[0].key) || group.some(r => r.skipped)
  const status = {
    all: true, done, ready: !problem && !done, attention: !done && (problem || group.some(r => r.label?.review)),
    design: group.some(r => !r.designMT || (r.sides === 2 && !r.designMS)),
    bundle: !!group[0].order.part,
  }
  if (!status[filter.status] || (done && filter.hideDone)) return false
  const q = filter.q.trim().toLowerCase()
  return group.some(r => (!filter.shop || r.shop === filter.shop) && (!filter.type || r.type === filter.type)
    && (!filter.tech || r.tech === filter.tech) && (!filter.date || r.date === filter.date)
    && (!q || [r.buyer, r.order.title, r.shop, r.tracking, r.key, orderId(r)].some(v => v?.toLowerCase().includes(q))))
}

export type BulkField = Exclude<Column, 'tracking' | 'earning' | 'mockupMS'>
export function patchItem(r: Row, f: Column, value: string, s: Settings): Row {
  if (r.done) return r
  const next = { ...r, [f]: value }
  if (f === 'color') { next.colorSrc = 'tay'; next.colorHint = '' }
  if (f === 'type') next.typeSrc = 'tay'
  if (f === 'mockupMS') { next.sides = value ? 2 : 1; next.sidesSrc = 'tay' }
  if (f === 'tracking') next.skipped = undefined
  if ((f === 'type' || f === 'size') && (!r.cost || r.cost === s.costs[r.type + '|' + r.size]))
    next.cost = s.costs[next.type + '|' + next.size] ?? ''
  return next
}

// Vùng B:AB có thể có công thức mẫu tại H, L, M. Không ghi đè dữ liệu nhập tay.
export function verifyDestination(first: number, values: unknown[][]) {
  for (const [i, row] of values.entries()) {
    for (const [j, value] of row.entries()) {
      if (value == null || value === '' || j === 11) continue
      if (j === 12 && (value === 1 || value === '1')) continue // N đặt sẵn SL=1
      if ((j === 0 || j === 6 || j === 10) && typeof value === 'string' && value.startsWith('=')) continue
      throw new Error(`Dòng ${first + i} có dữ liệu ở cột ${j < 25 ? String.fromCharCode(66 + j) : j === 25 ? 'AA' : 'AB'}. Kiểm tra trên Sheet trước khi ghi lại.`)
    }
  }
}
