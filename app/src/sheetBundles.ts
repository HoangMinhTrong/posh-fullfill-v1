import type { Row } from './types'

export const orderFormula = (n: number) =>
  `=F${n}&"_"&SUBSTITUTE(G${n};"_";"")&"_"&TEXT(C${n};"DDMMYY")`

// Không bỏ gộp cả vùng B:AB vì có thể ảnh hưởng các cột khác của team.
export function mergeRequests(sheetId: number, first: number, count: number) {
  return [6, 7, 10, 11, 16, 27].flatMap(c => {
    const range = { sheetId, startRowIndex: first - 1, endRowIndex: first - 1 + count,
      startColumnIndex: c, endColumnIndex: c + 1 }
    return [
      { mergeCells: { range, mergeType: 'MERGE_ALL' } },
      { repeatCell: { range, cell: { userEnteredFormat: { verticalAlignment: 'MIDDLE' } }, fields: 'userEnteredFormat.verticalAlignment' } },
    ]
  })
}

export function mergeMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return /filter|bộ lọc|bộ lọc/i.test(message)
    ? 'Đóng chế độ xem bộ lọc đã sắp xếp trong Sheet rồi bấm Gộp lại. Không cần ghi lại đơn.'
    : message
}

// G:AB, đọc dạng FORMULA để tránh xoá công thức riêng của team ở dòng dưới.
export function checkRetry(group: Row[], values: unknown[][]) {
  const first = group[0]
  if (!first?.sheetRow || !first.order.baseId || !first.labelLink || !first.tracking ||
      group.length < 2 || group.length !== first.order.part?.n || values.length !== group.length)
    throw new Error('Thiếu dòng hoặc thông tin bundle. Kiểm tra lại trên Sheet.')
  for (const [i, row] of group.entries()) {
    const n = first.sheetRow + i
    const cells = values[i]
    if (!row.done || row.sheetRow !== n || row.order.baseId !== first.order.baseId ||
        row.order.part?.i !== i + 1 || row.labelLink !== first.labelLink || row.tracking !== first.tracking ||
        row.buyer !== first.buyer || cells[0] !== first.buyer || cells[10] !== first.labelLink ||
        String(cells[21]) !== first.tracking)
      throw new Error(`Dòng ${n} không còn khớp hoặc đã gộp. Kiểm tra khách, label và tracking trên Sheet.`)
    if (i && ((cells[1] && String(cells[1]).replaceAll(',', ';') !== orderFormula(n)) ||
        [cells[4], cells[5]].some(v => v != null && v !== '')))
      throw new Error(`Dòng ${n} có dữ liệu riêng ở H, K hoặc L. Giữ nguyên để tránh mất dữ liệu.`)
  }
}

// Tách từng yêu cầu để lỗi bộ lọc của một bundle không chặn các bundle còn lại.
export async function mergeWrittenBundles(
  rows: Row[], start: number, bundles: { start: number; n: number }[],
  merge: (first: number, count: number) => Promise<void>,
) {
  const failures = new Map<number, string>()
  for (const m of bundles) {
    const first = start + m.start
    const group = rows.slice(m.start, m.start + m.n)
    const head = group[0]
    if (group.length !== m.n || !head?.labelLink || !head.tracking ||
        group.some(r => r.buyer !== head.buyer || r.shop !== head.shop || r.date !== head.date ||
          r.tracking !== head.tracking || r.labelLink !== head.labelLink)) {
      failures.set(first, 'Thông tin chung giữa các áo không khớp. Đã giữ riêng từng dòng.')
      continue
    }
    try {
      await merge(first, m.n)
    } catch (error) {
      failures.set(first, mergeMessage(error))
    }
  }
  return failures
}
