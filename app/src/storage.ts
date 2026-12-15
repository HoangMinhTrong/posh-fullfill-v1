import type { CatalogEntry, Settings } from './types'
import { api, isSignedIn } from './google'
import { COLOR_HEADER, DEFAULT_CHART, chartFromRows, chartToRows, type ColorChart } from './colors'

// Cài đặt + catalog dùng chung cho team, lưu trong 2 tab của file sheet Team:
//   PF_Settings: ô B2 chứa JSON cài đặt
//   PF_Catalog : mỗi dòng 1 listing (sửa tay trong sheet được)
// Chưa đăng nhập Google → dùng bản lưu tạm trong trình duyệt.

export const DEFAULT_SETTINGS: Settings = {
  team: 'Trọng',
  seller: 'Trọng',
  accMap: { danielle78999: 'DE40', trudismith965: 'HT22' },
  sheetId: import.meta.env.VITE_TEAM_SHEET_ID || '',
  tabName: 'Team Trọng',
  driveParentId: import.meta.env.VITE_DRIVE_PARENT_ID || '',
  designRootId: import.meta.env.VITE_DESIGN_ROOT_ID || '',
  defaultTech: '',
  costs: {},
}

// File sheet RIÊNG cho dữ liệu app. Không bao giờ dùng sheet Team (không được phép tạo tab ở đó).
const DATA_SHEET = (import.meta.env.VITE_DATA_SHEET_ID as string | undefined) || ''
const remote = () => !!DATA_SHEET && DATA_SHEET !== DEFAULT_SETTINGS.sheetId && isSignedIn()
const SET_TAB = 'PF_Settings'
const CAT_TAB = 'PF_Catalog'
const COL_TAB = 'PF_Colors' // bảng màu: Loại áo | Mã phôi | Tên màu | Mã màu | Hex (sửa tay trong sheet được)
const CAT_COLS: (keyof CatalogEntry)[] = ['color', 'type', 'tech', 'designMT', 'designMS', 'mockupMS', 'variant', 'sleeveL', 'sleeveR']
const CAT_HEADER = ['Tên listing', 'Màu', 'Loại', 'Công nghệ in', 'Design MT', 'Design MS', 'Mockup MS', 'Variant', 'Sleeve Left', 'Sleeve Right']

// lưu ý: remote() chỉ true khi có VITE_DATA_SHEET_ID riêng
export const storageLabel = () => (remote() ? 'Google Sheet (dùng chung)' : 'Trình duyệt (máy này)')
export const catalogKey = (title: string) => title.trim().toLowerCase().replace(/\s+/g, ' ')

const SHEETS = `https://sheets.googleapis.com/v4/spreadsheets/${DATA_SHEET}`
const r = (range: string) => encodeURIComponent(range)

function cacheGet<T>(k: string): T | null {
  try {
    const raw = localStorage.getItem('pf:' + k)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}
function cacheSet(k: string, v: unknown) {
  try {
    localStorage.setItem('pf:' + k, JSON.stringify(v))
  } catch {
    /* bỏ qua */
  }
}

// Chỉ chạy 1 lần dù được gọi song song (tải settings + catalog cùng lúc)
let tabsPromise: Promise<void> | null = null
function ensureTabs() {
  if (!tabsPromise) tabsPromise = createTabs().catch((e) => { tabsPromise = null; throw e })
  return tabsPromise
}

async function createTabs() {
  const meta = await api(`${SHEETS}?fields=sheets.properties.title`)
  const titles = new Set<string>(meta.sheets.map((s: any) => s.properties.title))
  const missing = [SET_TAB, CAT_TAB, COL_TAB].filter((t) => !titles.has(t))
  if (missing.length) {
    await api(`${SHEETS}:batchUpdate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: missing.map((title) => ({ addSheet: { properties: { title } } })) }),
    })
    const data = []
    if (missing.includes(SET_TAB)) data.push({ range: `${SET_TAB}!A1:B1`, values: [['Cài đặt Posh Fulfill (JSON, app tự ghi)', '']] })
    if (missing.includes(CAT_TAB)) data.push({ range: `${CAT_TAB}!A1:J1`, values: [CAT_HEADER] })
    if (missing.includes(COL_TAB)) data.push({ range: `${COL_TAB}!A1:E1`, values: [COLOR_HEADER] })
    await api(`${SHEETS}/values:batchUpdate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ valueInputOption: 'RAW', data }),
    })
  }
}

export async function loadSettings(): Promise<Settings> {
  let s = cacheGet<Partial<Settings>>('settings')
  if (remote()) {
    await ensureTabs()
    const res = await api(`${SHEETS}/values/${r(SET_TAB + '!B2')}`)
    const raw = res.values?.[0]?.[0]
    if (raw) {
      try {
        s = JSON.parse(raw)
        cacheSet('settings', s)
      } catch {
        /* ô bị sửa hỏng → dùng bản cache */
      }
    }
  }
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) }
}

export async function saveSettings(s: Settings) {
  cacheSet('settings', s)
  if (!remote()) return
  await ensureTabs()
  await api(`${SHEETS}/values/${r(SET_TAB + '!B2')}?valueInputOption=RAW`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ values: [[JSON.stringify(s)]] }),
  })
}

async function readRemoteCatalog(): Promise<Record<string, CatalogEntry>> {
  await ensureTabs()
  const res = await api(`${SHEETS}/values/${r(CAT_TAB + '!A2:J')}`)
  const out: Record<string, CatalogEntry> = {}
  for (const row of (res.values || []) as string[][]) {
    if (!row[0]) continue
    const e = {} as CatalogEntry
    CAT_COLS.forEach((c, i) => (e[c] = row[i + 1] ?? ''))
    out[catalogKey(row[0])] = e
  }
  return out
}

async function writeRemoteCatalog(c: Record<string, CatalogEntry>) {
  const rows = Object.keys(c)
    .sort()
    .map((k) => [k, ...CAT_COLS.map((f) => c[k][f] ?? '')])
  await api(`${SHEETS}/values/${r(CAT_TAB + '!A2:J')}:clear`, { method: 'POST' })
  if (rows.length)
    await api(`${SHEETS}/values/${r(CAT_TAB + '!A2')}?valueInputOption=RAW`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: rows }),
    })
}

export async function loadCatalog(): Promise<Record<string, CatalogEntry>> {
  if (remote()) {
    const c = await readRemoteCatalog()
    cacheSet('catalog', c)
    return c
  }
  return cacheGet<Record<string, CatalogEntry>>('catalog') ?? {}
}

// Ghi 1 listing: đọc bản mới nhất trên sheet rồi gộp, tránh đè thay đổi của người khác
export async function saveCatalogEntry(key: string, entry: CatalogEntry): Promise<Record<string, CatalogEntry>> {
  const local = { ...(cacheGet<Record<string, CatalogEntry>>('catalog') ?? {}), [key]: entry }
  cacheSet('catalog', local)
  if (!remote()) return local
  const merged = { ...(await readRemoteCatalog()), [key]: entry }
  await writeRemoteCatalog(merged)
  cacheSet('catalog', merged)
  return merged
}

export async function deleteCatalogEntry(key: string): Promise<Record<string, CatalogEntry>> {
  const remoteCat = remote() ? await readRemoteCatalog() : cacheGet<Record<string, CatalogEntry>>('catalog') ?? {}
  delete remoteCat[key]
  if (remote()) await writeRemoteCatalog(remoteCat)
  cacheSet('catalog', remoteCat)
  return remoteCat
}

// ---------- Bảng màu ----------
// Chưa có bảng đã lưu → dùng bảng mặc định (chép từ FlashPOD). Lưu = ghi đè cả tab PF_Colors.
export async function loadColors(): Promise<ColorChart> {
  if (remote()) {
    await ensureTabs()
    const res = await api(`${SHEETS}/values/${r(COL_TAB + '!A2:E')}`)
    const c = chartFromRows((res.values || []) as string[][])
    if (c) { cacheSet('colors', c); return c }
  }
  return cacheGet<ColorChart>('colors') ?? DEFAULT_CHART
}

export async function saveColors(c: ColorChart) {
  cacheSet('colors', c)
  if (!remote()) return
  await ensureTabs()
  await api(`${SHEETS}/values/${r(COL_TAB + '!A2:E')}:clear`, { method: 'POST' })
  const rows = chartToRows(c)
  if (rows.length)
    await api(`${SHEETS}/values/${r(COL_TAB + '!A2')}?valueInputOption=RAW`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: rows }),
    })
}

export const resetColors = () => { cacheSet('colors', null); return DEFAULT_CHART }

// Đọc sheet FlashPOD Variant ID (cần tài khoản Google đang kết nối có quyền xem file đó)
export const FLASHPOD_SHEET = import.meta.env.VITE_FLASHPOD_SHEET_ID || ''
export async function readFlashPod(tabs = ['Variant ID - Gildan', 'Variant ID - Comfort Color']): Promise<string[][]> {
  const q = tabs.map((t) => 'ranges=' + r(`'${t}'!A3:D`)).join('&')
  const res = await api(`https://sheets.googleapis.com/v4/spreadsheets/${FLASHPOD_SHEET}/values:batchGet?${q}`)
  return (res.valueRanges || []).flatMap((v: any) => v.values || [])
}
