import { checkRetry, mergeMessage, mergeRequests, mergeWrittenBundles, preferRealMerge, simulatedRequests } from './sheetBundles'
// Đăng nhập Google (Google Identity Services) → upload label lên Drive, ghi dòng vào Sheet.
import type { Row, Settings } from './types'
import { verifyDestination, revisionName, sheetState, sheetRequests, duplicate, buyerWarning, orderId } from './fulfillment'
import { localISO } from './rows'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
const SCOPES = 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/spreadsheets'

export const googleConfigured = !!CLIENT_ID

declare global {
  interface Window { google?: any }
}

// Phiên Google lưu trên máy này (localStorage) → tải lại trang không phải kết nối lại.
// Google chỉ cấp mã dùng 1 giờ; hết hạn thì lần bấm kế tiếp tự xin mã mới KHÔNG hỏi lại màn hình cho phép
// (popup tự đóng ngay), vì đã nhớ là người dùng từng đồng ý.
const TOKEN_KEY = 'pf:gtoken'
const OK_KEY = 'pf:gconsent'
let token = ''
let expires = 0
let consented = false
try {
  const saved = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null')
  if (saved && saved.expires > Date.now() + 60000) { token = saved.token; expires = saved.expires }
  consented = localStorage.getItem(OK_KEY) === '1'
} catch { /* trình duyệt chặn lưu → như cũ */ }

// Tải sẵn script đăng nhập để popup mở ngay khi bấm nút (tránh bị chặn popup)
export function preloadGoogle() {
  if (CLIENT_ID) loadGis().catch(() => {})
}

function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  return new Promise((res, rej) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.onload = () => res()
    s.onerror = () => rej(new Error('Không tải được Google Sign-In'))
    document.head.appendChild(s)
  })
}

export async function signIn(): Promise<string> {
  if (!CLIENT_ID) throw new Error('Chưa cấu hình VITE_GOOGLE_CLIENT_ID')
  if (token && Date.now() < expires) return token
  await loadGis()
  return new Promise((res, rej) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      callback: (r: any) => {
        if (r.error) return rej(new Error(r.error_description || r.error))
        token = r.access_token
        expires = Date.now() + (Number(r.expires_in) - 60) * 1000
        consented = true
        try {
          localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expires }))
          localStorage.setItem(OK_KEY, '1')
        } catch { /* bỏ qua */ }
        res(token)
      },
      // popup bị chặn hoặc người dùng đóng popup → không treo
      error_callback: (e: any) =>
        rej(new Error(e?.type === 'popup_failed_to_open' ? 'Popup đăng nhập bị chặn, hãy tự bấm lại nút' : e?.type === 'popup_closed' ? 'Đã đóng cửa sổ đăng nhập' : 'Đăng nhập Google lỗi: ' + (e?.type || e))),
    })
    client.requestAccessToken({ prompt: token || consented ? '' : 'consent' })
  })
}

export const isSignedIn = () => !!token && Date.now() < expires

export async function api(url: string, init: RequestInit = {}) {
  const t = await signIn()
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${t}`, ...(init.headers || {}) } })
  if (!r.ok) throw new Error(`Google API ${r.status}: ${(await r.text()).slice(0, 300)}`)
  return r.json()
}

const todayFolderName = () => localISO().split('-').reverse().join('/') // dd/mm/yyyy

export async function ensureDayFolder(parentId: string): Promise<{ id: string; name: string }> {
  const name = todayFolderName() // dd/mm/yyyy
  const q = encodeURIComponent(`'${parentId}' in parents and name='${name}' and mimeType='application/vnd.google-apps.folder' and trashed=false`)
  const found = await api(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`)
  if (found.files?.length) return found.files[0]
  const created = await api('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: [parentId] }),
  })
  return created
}

export async function pdfDigest(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

// Lưu ID Drive trước khi tải để có thể tiếp tục nếu mất phản hồi sau khi gửi PDF.
export async function uploadPdf(folderId: string, name: string, bytes: Uint8Array, key: string): Promise<string> {
  const cacheKey = 'pf:pdf:' + key
  let id = localStorage.getItem(cacheKey)
  if (id) {
    try {
      const file = await api(`https://www.googleapis.com/drive/v3/files/${id}?fields=id,trashed&supportsAllDrives=true`)
      if (!file.trashed) return `https://drive.google.com/file/d/${file.id}/view?usp=sharing`
      id = null
    } catch (error) {
      if (!String(error).includes('Google API 404:')) throw error
    }
  }
  if (!id) {
    const result = await api('https://www.googleapis.com/drive/v3/files/generateIds?count=1&space=drive')
    id = String(result.ids[0])
    localStorage.setItem(cacheKey, id)
  }
  const form = new FormData()
  form.append('metadata', new Blob([JSON.stringify({ id, name, parents: [folderId] })], { type: 'application/json' }))
  form.append('file', new Blob([bytes as BlobPart], { type: 'application/pdf' }))
  const f = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id', {
    method: 'POST',
    body: form,
  })
  return `https://drive.google.com/file/d/${f.id}/view?usp=sharing`
}

const enc = (s: string) => encodeURIComponent(s)
const tab = (s: Settings) => `'${s.tabName.replace(/'/g, "''")}'`

// Đọc dữ liệu và phiên bản trong cùng một phản hồi để tránh dùng phiên bản mới với dòng trống cũ.
export async function readSheetState(s: Settings) {
  const ranges = ['C', 'G', 'AB', 'Q'].map(c => 'ranges=' + enc(tab(s) + '!' + c + ':' + c)).join('&')
  const fields = 'namedRanges(name,namedRangeId),sheets(properties(sheetId),data(startColumn,rowData(values(formattedValue,note))))'
  const res = await api(`https://sheets.googleapis.com/v4/spreadsheets/${s.sheetId}?${ranges}&fields=${fields}`)
  const sheet = res.sheets[0]
  const id = sheet.properties.sheetId
  const revision = res.namedRanges?.find((r: { name: string }) => r.name === revisionName(id))?.namedRangeId
  return sheetState(id, revision, [2, 6, 27, 16].map(c => {
    const data = sheet.data.find((d: { startColumn: number }) => d.startColumn === c)
    if (!data) throw new Error('Thiếu cột khi kiểm tra Sheet')
    return (data.rowData ?? []).map((row: { values?: unknown[] }) => row.values?.[0] ?? {})
  }))
}

export async function writeRows(s: Settings, rows: Row[], merges: { start: number; n: number }[], warned: Set<string>) {
  const state = await readSheetState(s)
  const startRow = state.nextRow
  for (const r of rows) {
    const reason = duplicate(r, state) || (!warned.has(orderId(r)) && buyerWarning(r, state))
    if (reason) throw new Error(reason + '. Sheet vừa thay đổi, bấm ghi lại để đối chiếu.')
  }
  const target = enc(tab(s) + '!B' + startRow + ':AB' + (startRow + rows.length - 1))
  const block = await api(`https://sheets.googleapis.com/v4/spreadsheets/${s.sheetId}/values/${target}?valueRenderOption=FORMULA`)
  verifyDestination(startRow, block.values ?? [])
  const requests = sheetRequests(state, rows, s)
  try {
    await batchUpdate(s, requests)
  } catch (error) {
    throw new Error('Chưa xác nhận được lượt ghi. Bấm ghi lại để kiểm tra trùng và dùng lại label. ' + String(error))
  }
  // Gộp ô bundle là bước phụ: giá trị đã ghi xong rồi, lỗi ở đây không được làm hỏng cả lần ghi
  const simulated = new Set<number>()
  if (!merges.length) return { startRow, simulated, failures: new Map<number, string>() }
  try {
    const id = state.id
    const failures = await mergeWrittenBundles(rows, startRow, merges, async (first, count) => {
      const offset = first - startRow
      const mode = await mergeBundle(s, id, first, rows.slice(offset, offset + count))
      if (mode === 'simulated') simulated.add(first)
    })
    return { startRow, simulated, failures }
  } catch (e) {
    return { startRow, simulated, failures: new Map(merges.map(m => [startRow + m.start, mergeMessage(e)])) }
  }
}

async function sheetTabId(s: Settings): Promise<number> {
  const meta = await api(`https://sheets.googleapis.com/v4/spreadsheets/${s.sheetId}?fields=sheets.properties(sheetId,title)`)
  // So tên tab theo dạng chuẩn hoá: "Trọng" gõ trên Mac có thể là ọ dựng sẵn hoặc o + dấu rời (NFC/NFD), thêm khoảng trắng thừa
  const norm = (t: string) => String(t || '').normalize('NFC').trim().toLowerCase()
  const sh = (meta.sheets || []).find((x: any) => norm(x.properties.title) === norm(s.tabName))
  if (!sh) throw new Error(`Không thấy tab "${s.tabName}" để gộp ô bundle`)
  return sh.properties.sheetId
}

export async function retryBundle(s: Settings, group: Row[]) {
  const first = group[0].sheetRow
  if (!first) throw new Error('Không có số dòng trên Sheet.')
  const id = await sheetTabId(s)
  const range = enc(tab(s) + '!G' + first + ':AB' + (first + group.length - 1))
  const res = await api(`https://sheets.googleapis.com/v4/spreadsheets/${s.sheetId}/values/${range}?valueRenderOption=FORMULA`)
  checkRetry(group, res.values ?? [])
  return mergeBundle(s, id, first, group)
}

async function mergeBundle(s: Settings, id: number, first: number, group: Row[]) {
  return preferRealMerge(
    () => batchUpdate(s, mergeRequests(id, first, group.length)),
    async () => {
      const range = enc(tab(s) + '!G' + first + ':AB' + (first + group.length - 1))
      const fields = 'sheets(data(rowData(values(effectiveValue,effectiveFormat(backgroundColorStyle)))))'
      const result = await api(`https://sheets.googleapis.com/v4/spreadsheets/${s.sheetId}?ranges=${range}&fields=${fields}`)
      const data = result.sheets?.[0]?.data?.[0]?.rowData ?? []
      const grid = data.map((row: { values?: unknown[] }) => row.values ?? [])
      await batchUpdate(s, simulatedRequests(id, first, group, grid))
    },
  )
}

async function batchUpdate(s: Settings, requests: unknown[]) {
  await api(`https://sheets.googleapis.com/v4/spreadsheets/${s.sheetId}:batchUpdate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests }),
  })
}
