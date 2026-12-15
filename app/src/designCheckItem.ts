import type { Row } from './types'

// Một đơn cần so: lấy từ bảng fulfill (Row) hoặc từ dòng sheet trong "Điền design còn thiếu"
export interface CheckItem {
  key: string; buyer: string; size: string; color: string; type: string; title?: string
  mockupMT: string; mockupMS: string; designMT: string; designMS: string; part?: { i: number; n: number }
}
export const rowToCheck = (r: Row): CheckItem => ({
  key: r.key, buyer: r.buyer, size: r.size, color: r.color, type: r.type, title: r.order.title,
  mockupMT: r.mockupMT || r.order.image || '', mockupMS: r.mockupMS, designMT: r.designMT, designMS: r.designMS, part: r.order.part,
})
