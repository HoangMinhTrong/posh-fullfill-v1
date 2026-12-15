// Tự chọn màu áo theo bảng màu FlashPOD (chart-data.ts), ưu tiên màu giống nhất:
//   1. Tên listing có đúng tên màu trong bảng của loại áo đó ("… Sand", "Forest Green …") → lấy luôn.
//   2. Còn lại: đo màu vải trên ảnh mockup → màu gần nhất trong bảng. Tên listing có từ chung
//      ("Green", "Blue", "Cream"…) thì chỉ so trong nhóm màu đó.
//   3. Không đọc được ảnh → nhóm màu theo tên (nếu có) thì để trống cho người chọn, còn không thì để trống.
import { CHART, STYLE, COLOR_WORDS, COLOR_SPECIAL, type ChartColor } from './chart-data'

export type { ChartColor }

// Bảng màu đang dùng: mặc định (chart-data.ts), thay bằng bảng đã lưu (tab PF_Colors) khi app nạp xong.
export interface ColorChart { styles: Record<string, string>; colors: Record<string, ChartColor[]> }
export const DEFAULT_CHART: ColorChart = { styles: { ...STYLE }, colors: CHART }
let active: ColorChart = DEFAULT_CHART
export const setChart = (c: ColorChart) => { active = c }
export const getChart = () => active

export function chartFor(type: string): ChartColor[] {
  if (!active.colors[type] && /hoodie/i.test(type)) return active.colors['Hoodie'] || CHART['Hoodie']
  return active.colors[type] || active.colors['Classic T-Shirt'] || CHART['Classic T-Shirt']
}

// HEATHERDARKGREEN_GD / "ASH GREY_GD" → "Heather Dark Green" / "Ash Grey"
const WORDS = [...COLOR_WORDS].sort((a, b) => b.length - a.length)
export function humanColor(code: string): string {
  const raw = code.toUpperCase().replace(/_(GD|CC|BC|CT)$/, '').trim()
  if (COLOR_SPECIAL[raw.replace(/\s+/g, '')]) return COLOR_SPECIAL[raw.replace(/\s+/g, '')]
  const out: string[] = []
  for (const part of raw.split(/[\s_]+/).filter(Boolean)) {
    let p = part
    while (p) {
      const w = WORDS.find((x) => p.startsWith(x))
      if (!w) { out.push(p); break } // từ lạ: giữ nguyên phần còn lại
      out.push(w); p = p.slice(w.length)
    }
  }
  return out.map((w) => w[0] + w.slice(1).toLowerCase()).join(' ')
}

// Đọc các dòng [Style Code, Product Type, Color Code, Hex] của sheet FlashPOD Variant ID → bảng màu theo loại áo.
// Phôi đã có loại áo trong bảng hiện tại thì cập nhật đúng loại đó; phôi mới thành loại "<mã> <Product Type>".
export function chartFromFlashPod(rows: string[][], base: ColorChart = active): ColorChart {
  const typeOf: Record<string, string> = {}
  for (const [t, st] of Object.entries(base.styles)) typeOf[st.toUpperCase()] = t
  const colors: Record<string, ChartColor[]> = {}
  const styles: Record<string, string> = {}
  for (const r of rows) {
    const [style, product, code, hex] = (r || []).map((x) => String(x ?? '').trim())
    if (!style || !code || !/^#?[0-9a-f]{6}$/i.test(hex || '')) continue
    const t = typeOf[style.toUpperCase()] || `${style} ${product.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}`.trim()
    styles[t] = style
    ;(colors[t] ||= []).push({ name: humanColor(code), code: code.replace(/\s+/g, ''), hex: '#' + hex.replace('#', '').toUpperCase() })
  }
  return { styles, colors }
}

// Bảng màu ⇄ dòng sheet PF_Colors: Loại áo | Mã phôi | Tên màu | Mã màu | Hex
export const COLOR_HEADER = ['Loại áo', 'Mã phôi', 'Tên màu', 'Mã màu', 'Hex']
export function chartToRows(c: ColorChart): string[][] {
  const out: string[][] = []
  for (const [t, list] of Object.entries(c.colors)) for (const x of list) out.push([t, c.styles[t] || '', x.name, x.code, x.hex])
  return out
}
export function chartFromRows(rows: string[][]): ColorChart | null {
  const colors: Record<string, ChartColor[]> = {}
  const styles: Record<string, string> = {}
  for (const r of rows) {
    const [t, st, name, code, hex] = (r || []).map((x) => String(x ?? '').trim())
    if (!t || !name || !/^#?[0-9a-f]{6}$/i.test(hex || '')) continue
    if (st) styles[t] = st
    ;(colors[t] ||= []).push({ name, code: code || name.toUpperCase().replace(/\s+/g, ''), hex: '#' + hex.replace('#', '').toUpperCase() })
  }
  return Object.keys(colors).length ? { styles, colors } : null
}

const norm = (s: string) => ' ' + s.toLowerCase().replace(/gray/g, 'grey').replace(/[^a-z0-9]+/g, ' ').trim() + ' '

// 1. đúng tên màu trong bảng (ưu tiên tên dài nhất, và tên nằm gần cuối tiêu đề)
export function colorFromTitle(title: string, type: string): ChartColor | null {
  const t = norm(title)
  let best: ChartColor | null = null
  let score = -1
  for (const c of chartFor(type)) {
    const n = norm(c.name)
    const i = t.lastIndexOf(n)
    if (i < 0) continue
    const s = n.length * 1000 + i
    if (s > score) { best = c; score = s }
  }
  return best
}

// nhóm màu theo từ chung trong tiêu đề → lọc ứng viên theo tên màu trong bảng
const FAMILY: [RegExp, RegExp][] = [
  [/\b(green|olive|sage|mint|emerald|teal|kelly|jade|moss|forest)\b/, /green|kiwi|lime|mint|sage|moss|jade|reef|seafoam|spruce|bay|aquatic/i],
  [/\b(blue|navy|denim|teal|cobalt|sky|aqua)\b/, /blue|navy|denim|jean|sapphire|cobalt|sky|royal|chambray|lagoon|topaz|midnight|indigo|aquatic|seafoam|spruce|dusk/i],
  [/\b(red|burgundy|wine|maroon|crimson|cherry|scarlet)\b/, /red|maroon|garnet|crimson|brick|wine|vineyard|chili|berry|watermelon/i],
  [/\b(pink|rose|blush|fuchsia|magenta)\b/, /pink|rose|azalea|heliconia|blossom|crunchberry|melon|cantaloupe|watermelon|berry/i],
  [/\b(grey|charcoal|heather|graphite|slate|ash)\b/, /grey|charcoal|heather|graphite|gravel|tweed|granite|pepper/i],
  [/\b(black)\b/, /^black$|graphite|pepper/i],
  [/\b(white)\b/, /white|natural|ivory/i],
  [/\b(cream|beige|tan|oatmeal|ivory|natural|sand|khaki|bone)\b/, /sand|natural|ivory|off white|khaki|sandstone|butter|banana|yellow haze/i],
  [/\b(brown|chocolate|coffee|mocha|espresso)\b/, /brown|chocolate|espresso|khaki|sandstone|yam/i],
  [/\b(purple|lavender|lilac|violet|plum|orchid)\b/, /purple|lilac|violet|orchid|grape|vineyard|wine|navy/i],
  [/\b(orange|rust|pumpkin|coral|peach|terracotta)\b/, /orange|sunset|tangerine|yam|terracotta|melon|cantaloupe|chili/i],
  [/\b(yellow|gold|mustard|butter|lemon)\b/, /yellow|gold|daisy|mustard|butter|banana|lemon/i],
]
export function familyCandidates(title: string, type: string): ChartColor[] | null {
  const t = norm(title)
  const out = new Set<ChartColor>()
  for (const [word, names] of FAMILY) if (word.test(t)) for (const c of chartFor(type)) if (names.test(c.name)) out.add(c)
  return out.size ? [...out] : null
}

// ---------- so màu (Lab, giảm trọng số độ sáng vì ảnh mockup hay sáng/tối hơn vải thật) ----------
export const hexToRgb = (h: string): [number, number, number] => {
  const s = h.replace('#', '')
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]
}
export const rgbToHex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
function lab([r, g, b]: number[]) {
  const lin = (u: number) => { u /= 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4 }
  const R = lin(r), G = lin(g), B = lin(b)
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]
}
export function colorDistance(a: number[], b: number[]) {
  const A = lab(a), B = lab(b)
  return Math.hypot((A[0] - B[0]) * 0.5, A[1] - B[1], A[2] - B[2])
}
export function nearest(rgb: number[], list: ChartColor[]): { color: ChartColor; d: number } {
  let best = list[0], d = Infinity
  for (const c of list) { const x = colorDistance(rgb, hexToRgb(c.hex)); if (x < d) { d = x; best = c } }
  return { color: best, d }
}

// ---------- màu vải trên ảnh ----------
// Lấy vùng giữa ảnh (áo thường ở giữa), gom màu theo ô 16 mức/kênh, lấy nhóm đông nhất rồi trung bình nhóm đó.
// Hình in nhiều màu nên mỗi màu ít điểm; nền và da nằm ra ngoài vùng giữa nhiều hơn.
export function fabricColor(px: Uint8ClampedArray | number[], w: number, h: number): [number, number, number] | null {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>()
  const x0 = Math.floor(w * 0.22), x1 = Math.ceil(w * 0.78), y0 = Math.floor(h * 0.25), y1 = Math.ceil(h * 0.82)
  const step = Math.max(1, Math.floor(Math.min(w, h) / 120))
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const i = (y * w + x) * 4
      const r = px[i], g = px[i + 1], b = px[i + 2]
      const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
      const o = buckets.get(k) || { n: 0, r: 0, g: 0, b: 0 }
      o.n++; o.r += r; o.g += g; o.b += b
      buckets.set(k, o)
    }
  }
  // gộp ô kề nhau với ô đông nhất (vải có bóng/nếp nhăn nên màu trải qua vài ô)
  let top: number | null = null, topN = 0
  for (const [k, o] of buckets) if (o.n > topN) { topN = o.n; top = k }
  if (top == null) return null
  const tr = top >> 8, tg = (top >> 4) & 15, tb = top & 15
  let n = 0, r = 0, g = 0, b = 0
  for (const [k, o] of buckets) {
    if (Math.abs((k >> 8) - tr) <= 1 && Math.abs(((k >> 4) & 15) - tg) <= 1 && Math.abs((k & 15) - tb) <= 1) { n += o.n; r += o.r; g += o.g; b += o.b }
  }
  return [r / n, g / n, b / n]
}

export interface Pick { color: ChartColor; src: 'tên' | 'ảnh' | 'tên + ảnh'; fabric?: string; d?: number }

// chọn màu: tên đúng → tên; có ảnh → gần nhất (trong nhóm màu của tiêu đề nếu có)
export function pickColor(title: string, type: string, fabric?: number[] | null): Pick | null {
  const exact = colorFromTitle(title, type)
  // chữ màu trong tên thường đúng; nhưng "Black Cat Tee" có thể là áo màu kem → ảnh khác xa thì tin ảnh
  if (exact && (!fabric || colorDistance(fabric, hexToRgb(exact.hex)) <= 30)) return { color: exact, src: 'tên' }
  if (!fabric) return null
  const fam = familyCandidates(title, type)
  const { color, d } = nearest(fabric, fam || chartFor(type))
  return { color, src: fam ? 'tên + ảnh' : 'ảnh', fabric: rgbToHex(fabric), d: Math.round(d * 10) / 10 }
}
