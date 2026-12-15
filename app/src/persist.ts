// Lưu danh sách đơn đang làm trong trình duyệt (IndexedDB, chứa được cả label PDF đã cắt).
// Tải lại trang / đóng tab mở lại vẫn còn; chỉ mất khi bấm "Xoá danh sách" hoặc xoá dữ liệu trình duyệt.
import type { Row } from './types'

const DB = 'posh-fulfill'
const STORE = 'kv'

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((res, rej) => {
    const transaction = db.transaction(STORE, mode)
    const q = fn(transaction.objectStore(STORE))
    transaction.oncomplete = () => { db.close(); res(q.result) }
    transaction.onabort = () => { db.close(); rej(transaction.error ?? new Error('Không lưu được dữ liệu trên máy')) }
  })
}

export async function loadRows(): Promise<Row[] | null> {
  const v = await tx<{ rows: Row[]; savedAt: number } | undefined>('readonly', (s) => s.get('rows'))
  return v?.rows || null
}
export async function saveRows(rows: Row[]) {
  await tx('readwrite', (s) => s.put({ rows, savedAt: Date.now() }, 'rows'))
}
