// Design: nhớ design của đơn cũ (theo mã listing) + chọn file design designer trả về Drive.
import type { Settings } from './types'
import { api } from './google'

const enc = (s: string) => encodeURIComponent(s)
const tab = (s: Settings) => `'${s.tabName.replace(/'/g, "''")}'`
const SHEETS = (s: Settings) => `https://sheets.googleapis.com/v4/spreadsheets/${s.sheetId}`

// Mã listing Poshmark nằm trong link ảnh: .../posts/2026/11/06/<listingId>/m_xxx.jpeg
export const listingIdOf = (url?: string) => url?.match(/\/posts\/\d{4}\/\d\d\/\d\d\/([a-f0-9]{24})\//i)?.[1]?.toLowerCase() || ''

// mt/ms: link Design MT/MS (có thể trống); mockMS: Mockup MS của đơn cũ ('' = 1 mặt; = Mockup MT nếu 2 mặt chung 1 hình)
export type DesignPair = {
  mt: string; ms: string; row: number; two: boolean; mockMS: string; mockMT: string
  // X Sleeve Left, Y Sleeve Right, Z Variant: lấy giá trị mới nhất không trống của mẫu đó
  sleeveL: string; sleeveR: string; variant: string; extraRow: number
}

const isLink = (x: string) => /^https?:\/\//.test(x)

// Đọc S (Design MT), T (Design MS), U (Mockup MT), V (Mockup MS), W (Image MT), X (Sleeve Left), Y (Sleeve Right), Z (Variant)
// của cả tab → mã listing → dữ liệu mới nhất của mẫu đó
export async function readDesignHistory(s: Settings): Promise<Map<string, DesignPair>> {
  const res = await api(`${SHEETS(s)}/values/${enc(tab(s) + '!S:Z')}`)
  const map = new Map<string, DesignPair>()
  ;(res.values || []).forEach((r: string[], i: number) => {
    const [mt = '', ms = '', mock = '', mockMS = '', , sl = '', sr = '', variant = ''] = r.map((x) => String(x ?? '').trim())
    const id = listingIdOf(mock)
    if (!id) return
    const extra = isLink(sl) || isLink(sr) || !!variant
    if (!(isLink(mt) || isLink(mockMS) || extra)) return
    const prev = map.get(id)
    // dòng sau ghi đè dòng trước = mới nhất (nhưng không xoá dữ liệu cũ nếu dòng mới để trống)
    map.set(id, {
      mt: isLink(mt) ? mt : prev?.mt || '', ms: isLink(ms) ? ms : isLink(mt) ? '' : prev?.ms || '',
      row: isLink(mt) ? i + 1 : prev?.row || 0,
      two: isLink(ms) || isLink(mockMS) || !!prev?.two,
      mockMS: isLink(mockMS) ? mockMS : prev?.mockMS || '', mockMT: mock,
      sleeveL: isLink(sl) ? sl : prev?.sleeveL || '',
      sleeveR: isLink(sr) ? sr : prev?.sleeveR || '',
      variant: variant || prev?.variant || '',
      extraRow: extra ? i + 1 : prev?.extraRow || 0,
    })
  })
  return map
}

export type SheetOrder = {
  row: number
  date: string
  seller: string
  buyer: string
  size: string
  color: string
  type: string
  mockup: string
  designMT: string
  designMS: string
  tech: string // cột R Công nghệ in = xưởng (MK / OP / DTG…)
}

// Các dòng gần đây (mặc định 400 dòng cuối) còn trống Design MT hoặc MS
export async function readPendingDesignRows(s: Settings, lookback = 400): Promise<SheetOrder[]> {
  const head = await api(`${SHEETS(s)}/values/${enc(tab(s) + '!C:C')}`)
  const C: string[] = (head.values || []).map((x: string[]) => x[0] ?? '')
  let last = C.length
  while (last > 1 && !C[last - 1]) last--
  const from = Math.max(2, last - lookback + 1)
  const res = await api(`${SHEETS(s)}/values/${enc(`${tab(s)}!C${from}:U${last}`)}`)
  const out: SheetOrder[] = []
  let prevBuyer = ''
  ;(res.values || []).forEach((r: string[], i: number) => {
    // C=0 D=1 E=2 F=3 G=4 H=5 I=6 J=7 K=8 L=9 M=10 N=11 O=12 P=13 Q=14 R=15 S=16 T=17 U=18
    const o: SheetOrder = {
      row: from + i, date: r[0] || '', seller: r[2] || '', buyer: r[4] || '', size: r[6] || '', color: r[7] || '',
      type: r[13] || '', designMT: r[16] || '', designMS: r[17] || '', mockup: r[18] || '', tech: (r[15] || '').trim(),
    }
    // áo 2..n của đơn bundle: ô Buyer (G) đã gộp nên trống → lấy buyer của dòng trên
    if (!o.buyer && o.size && o.date && prevBuyer) o.buyer = prevBuyer
    prevBuyer = o.buyer
    if (o.buyer && !o.designMT) out.push(o)
  })
  return out.reverse() // mới nhất lên đầu
}

export type DesignFile = { id: string; name: string; thumb: string; folder: string; modified: string; link: string }

async function listChildren(folderId: string, onlyFolders = false) {
  const q = enc(`'${folderId}' in parents and trashed=false` + (onlyFolders ? ` and mimeType='application/vnd.google-apps.folder'` : ''))
  const out: any[] = []
  let page = ''
  do {
    const r = await api(
      `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1000&orderBy=modifiedTime desc&fields=nextPageToken,files(id,name,mimeType,modifiedTime,createdTime,thumbnailLink)&supportsAllDrives=true&includeItemsFromAllDrives=true${page ? '&pageToken=' + page : ''}`,
    )
    out.push(...(r.files || []))
    page = r.nextPageToken || ''
  } while (page)
  return out
}

const isFolder = (f: any) => f.mimeType === 'application/vnd.google-apps.folder'
const isImage = (f: any) => /^image\//.test(f.mimeType) || /\.(png|jpe?g|webp|psd|ai|pdf)$/i.test(f.name)

// File design mới: quét thư mục gốc → thư mục tháng → các thư mục ngày sửa gần đây nhất
export async function listRecentDesigns(rootId: string, days = 4): Promise<DesignFile[]> {
  const since = Date.now() - days * 86400000
  const files: DesignFile[] = []
  const push = (f: any, folder: string) => files.push(toFile(f, folder))
  // Ngày sửa của thư mục không đổi khi thêm file bên trong → nhận thư mục theo TÊN
  const now = new Date()
  const wantMonths = new Set<number>()
  for (let i = 0; i <= days; i++) wantMonths.add(new Date(Date.now() - i * 86400000).getMonth() + 1)
  const folderWanted = (name: string) => {
    const month = name.match(/th[aá]ng\s*(\d{1,2})/i)
    if (month) return wantMonths.has(+month[1])
    const dm = name.match(/^\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})(?:\s*[-/.]\s*(\d{2,4}))?/)
    if (dm) {
      const d = +dm[1], m = +dm[2]
      let y = dm[3] ? +(dm[3].length === 2 ? '20' + dm[3] : dm[3]) : now.getFullYear()
      if (!dm[3] && m > now.getMonth() + 1) y-- // vd tháng 12 khi đang tháng 1
      const t = new Date(y, m - 1, d).getTime()
      return t >= since - 86400000 && t <= Date.now() + 86400000
    }
    return true // thư mục tên lạ (vd tên designer, tên người): vẫn xem
  }
  const visit = async (folderId: string, name: string, depth: number) => {
    const kids = await listChildren(folderId)
    const sub: Promise<void>[] = []
    for (const f of kids) {
      if (isFolder(f)) {
        if (depth < 4 && (folderWanted(f.name) || Date.parse(f.modifiedTime) >= since)) sub.push(visit(f.id, f.name, depth + 1))
      } else if (isImage(f) && addedAt(f) >= since) push(f, name)
    }
    await Promise.all(sub)
  }
  await visit(rootId, 'Gốc', 0)
  return files.sort((a, b) => b.modified.localeCompare(a.modified))
}

// Ngày file vào Drive: tải lên giữ nguyên ngày sửa trên máy designer → lấy ngày mới hơn giữa tạo/sửa
const addedAt = (f: any) => Math.max(Date.parse(f.createdTime || '') || 0, Date.parse(f.modifiedTime || '') || 0)

function toFile(f: any, folder: string): DesignFile {
  return {
    id: f.id, name: f.name, folder, modified: new Date(addedAt(f)).toISOString(),
    thumb: f.thumbnailLink ? f.thumbnailLink.replace(/=s\d+$/, '=s400') : '',
    link: `https://drive.google.com/file/d/${f.id}/view?usp=drive_link`,
  }
}

// Tìm theo tên trên cả Drive (không giới hạn ngày / số tầng thư mục)
const folderInfo = new Map<string, Promise<{ name: string; parent: string }>>()
const getFolder = (id: string) => {
  if (!folderInfo.has(id))
    folderInfo.set(id, api(`https://www.googleapis.com/drive/v3/files/${id}?fields=name,parents&supportsAllDrives=true`)
      .then((r: any) => ({ name: r.name || '', parent: r.parents?.[0] || '' }))
      .catch(() => ({ name: '', parent: '' })))
  return folderInfo.get(id)!
}
// file có nằm (ở bất kỳ tầng nào) trong thư mục gốc design không → trả về tên thư mục chứa nó
async function insideRoot(parent: string, rootId: string): Promise<string | null> {
  let id = parent, first = ''
  for (let i = 0; i < 8 && id; i++) {
    if (id === rootId) return first || 'Gốc'
    const f = await getFolder(id)
    if (!first) first = f.name
    id = f.parent
  }
  return null
}

export async function searchDesigns(text: string, rootId: string): Promise<DesignFile[]> {
  const t = text.trim().replace(/\\/g, '').replace(/'/g, "\\'")
  if (t.length < 2) return []
  const q = enc(`name contains '${t}' and trashed=false and (mimeType contains 'image/' or mimeType='application/pdf' or name contains '.psd')`)
  const r = await api(
    `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=60&orderBy=modifiedTime desc&fields=files(id,name,mimeType,modifiedTime,createdTime,thumbnailLink,parents)&supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives`,
  )
  const out = await Promise.all((r.files || []).map(async (f: any) => {
    const folder = rootId ? await insideRoot(f.parents?.[0] || '', rootId) : 'Drive'
    return folder == null ? null : toFile(f, folder)
  }))
  return out.filter(Boolean) as DesignFile[]
}

// "GTA 6 ms.png" → mặt sau của "GTA 6"
const base = (name: string) => name.replace(/\.[a-z0-9]+$/i, '').trim().toLowerCase()
export const isBack = (name: string) => /(^|\s|[-_])ms$/i.test(name.replace(/\.[a-z0-9]+$/i, '').trim())
export const frontBase = (name: string) => base(name).replace(/(\s|[-_])+ms$/i, '').trim()

// Chọn 1 file → trả về cặp MT/MS (tự ghép file " ms" cùng tên)
export function pairFor(file: DesignFile, all: DesignFile[]): { mt?: DesignFile; ms?: DesignFile } {
  const b = frontBase(file.name)
  const front = isBack(file.name) ? all.find((f) => !isBack(f.name) && frontBase(f.name) === b) : file
  const back = isBack(file.name) ? file : all.find((f) => isBack(f.name) && frontBase(f.name) === b)
  return { mt: front, ms: back }
}

// Ghi đúng ô S/T của các dòng
export async function writeDesigns(s: Settings, updates: { row: number; mt: string; ms: string }[]) {
  // chỉ ghi ô có giá trị — không xoá ô đang có sẵn
  const data = updates.flatMap((u) => [
    ...(u.mt ? [{ range: `${tab(s)}!S${u.row}`, values: [[u.mt]] }] : []),
    ...(u.ms ? [{ range: `${tab(s)}!T${u.row}`, values: [[u.ms]] }] : []),
  ])
  if (!data.length) return
  await api(`${SHEETS(s)}/values:batchUpdate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ valueInputOption: 'RAW', data }),
  })
}
