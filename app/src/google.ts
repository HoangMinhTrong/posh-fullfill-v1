import { checkRetry, mergeMessage, mergeRequests, mergeWrittenBundles, orderFormula, preferRealMerge, simulatedRequests } from './sheetBundles'
// Đăng nhập Google (Google Identity Services) → upload label lên Drive, ghi dòng vào Sheet.
import type { Row, Settings } from './types'
import { sheetBlocks, localISO } from './rows'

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

export async function uploadPdf(folderId: string, name: string, bytes: Uint8Array): Promise<string> {
  const form = new FormData()
  form.append('metadata', new Blob([JSON.stringify({ name, parents: [folderId] })], { type: 'application/json' }))
  form.append('file', new Blob([bytes as BlobPart], { type: 'application/pdf' }))
  const f = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id', {
    method: 'POST',
    body: form,
  })
  return `https://drive.google.com/file/d/${f.id}/view?usp=sharing`
}

const enc = (s: string) => encodeURIComponent(s)
const tab = (s: Settings) => `'${s.tabName.replace(/'/g, "''")}'`

// Đọc C, G, AB (tracking) để tìm dòng trống đầu tiên và đơn đã có (trùng tracking hoặc buyer+ngày)
export async function readSheetState(s: Settings) {
  const res = await api(
    `https://sheets.googleapis.com/v4/spreadsheets/${s.sheetId}/values:batchGet?ranges=${enc(tab(s) + '!C:C')}&ranges=${enc(tab(s) + '!G:G')}&ranges=${enc(tab(s) + '!AB:AB')}`,
  )
  const [C, G, Z] = res.valueRanges.map((v: any) => (v.values || []).map((x: string[]) => x[0] ?? ''))
  let last = 0
  for (let i = 0; i < Math.max(C.length, G.length); i++) if ((C[i] ?? '') !== '' || (G[i] ?? '') !== '') last = i + 1
  const trackings = new Map<string, number>()
  Z.forEach((z: string, i: number) => { if (z) trackings.set(z.replace(/\D/g, ''), i + 1) })
  const buyerDates = new Map<string, number>()
  for (let i = 0; i < G.length; i++) if (G[i]) buyerDates.set(`${G[i].toLowerCase()}|${C[i]}`, i + 1)
  return { nextRow: last + 1, trackings, buyerDates }
}

export function isDuplicate(r: Row, st: Awaited<ReturnType<typeof readSheetState>>) {
  if (r.tracking && st.trackings.has(r.tracking)) return `tracking đã có ở dòng ${st.trackings.get(r.tracking)}`
  const [y, m, d] = r.date.split('-').map(Number)
  void y
  const k = `${r.buyer.toLowerCase()}|${d}/${m}`
  if (st.buyerDates.has(k)) return `buyer + ngày đã có ở dòng ${st.buyerDates.get(k)}`
  return ''
}

// merges: các bundle (vị trí trong rows + số dòng) → gộp ô Buyer, ID Order, Earning, Cost, Label, Tracking như team ghi tay
export async function writeRows(s: Settings, startRow: number, rows: Row[], merges: { start: number; n: number }[] = []) {
  const data: { range: string; values: unknown[][] }[] = []
  rows.forEach((r, i) => {
    const n = startRow + i
    const b = sheetBlocks(r, s)
    data.push({ range: `${tab(s)}!B${n}:G${n}`, values: [b.BG] })
    // ID Order: ghi lại đúng công thức của sheet (phòng khi công thức ở dòng này bị mất)
    data.push({ range: `${tab(s)}!H${n}`, values: [[orderFormula(n)]] })
    data.push({ range: `${tab(s)}!I${n}:K${n}`, values: [b.IK] })
    if (b.L) data.push({ range: `${tab(s)}!L${n}`, values: [[b.L]] })
    data.push({ range: `${tab(s)}!N${n}:AB${n}`, values: [b.NZ] })
  })
  await api(`https://sheets.googleapis.com/v4/spreadsheets/${s.sheetId}/values:batchUpdate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data }),
  })
  // Gộp ô bundle là bước phụ: giá trị đã ghi xong rồi, lỗi ở đây không được làm hỏng cả lần ghi
  const simulated = new Set<number>()
  if (!merges.length) return { simulated, failures: new Map<number, string>() }
  try {
    const id = await sheetTabId(s)
    const failures = await mergeWrittenBundles(rows, startRow, merges, async (first, count) => {
      const offset = first - startRow
      const mode = await mergeBundle(s, id, first, rows.slice(offset, offset + count))
      if (mode === 'simulated') simulated.add(first)
    })
    return { simulated, failures }
  } catch (e) {
    return { simulated, failures: new Map(merges.map(m => [startRow + m.start, mergeMessage(e)])) }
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
    () => formatBundle(s, mergeRequests(id, first, group.length)),
    async () => {
      const range = enc(tab(s) + '!G' + first + ':AB' + (first + group.length - 1))
      const fields = 'sheets(data(rowData(values(effectiveValue,effectiveFormat(backgroundColorStyle)))))'
      const result = await api(`https://sheets.googleapis.com/v4/spreadsheets/${s.sheetId}?ranges=${range}&fields=${fields}`)
      const data = result.sheets?.[0]?.data?.[0]?.rowData ?? []
      const grid = data.map((row: { values?: unknown[] }) => row.values ?? [])
      await formatBundle(s, simulatedRequests(id, first, group, grid))
    },
  )
}

async function formatBundle(s: Settings, requests: unknown[]) {
  await api(`https://sheets.googleapis.com/v4/spreadsheets/${s.sheetId}:batchUpdate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests }),
  })
}
