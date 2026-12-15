// Đo ảnh mockup: có 2 áo đứng cạnh nhau (mặt trước + mặt sau trong 1 hình) không, và áo có khoá kéo (hoodie zip) không.
// Hàm thuần (chỉ nhận mảng điểm ảnh RGBA) để chạy được trong test Node.

type Px = Uint8ClampedArray | number[]

const d2 = (px: Px, i: number, c: number[]) => {
  const r = px[i] - c[0], g = px[i + 1] - c[1], b = px[i + 2] - c[2]
  return r * r + g * g + b * b
}

export interface GarmentInfo {
  twoUp: boolean // 2 áo cạnh nhau trong 1 hình
  zip: boolean // thấy đường khoá kéo dọc giữa thân áo
  spans: [number, number][] // vị trí từng áo theo chiều ngang (tỉ lệ 0..1)
  why: string // số đo, để ghi chú khi rê chuột
}

// Lưới ô vuông: ô nào phần lớn giống màu vải = 1
function fabricGrid(px: Px, w: number, h: number, fab: number[], B: number, tol: number) {
  const gw = Math.floor(w / B), gh = Math.floor(h / B), t2 = tol * tol
  const m = new Uint8Array(gw * gh)
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    let n = 0
    for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) if (d2(px, ((gy * B + y) * w + gx * B + x) * 4, fab) < t2) n++
    m[gy * gw + gx] = n * 2 >= B * B ? 1 : 0
  }
  return { m, gw, gh }
}

export function garmentInfo(px: Px, w: number, h: number, fab: number[] | null): GarmentInfo | null {
  if (!fab || w < 60 || h < 60) return null
  // --- 2 áo cạnh nhau: dáng áo ở nửa trái giống dáng áo ở nửa phải khi DỊCH sang (2 áo giống nhau),
  // còn 1 áo ở giữa thì nửa trái chỉ giống nửa phải khi LẬT gương. Nền cùng màu vải (áo kem trên nền kem) → không đo được.
  const { m, gw, gh } = fabricGrid(px, w, h, fab, 4, 42)
  const half = Math.floor(gw / 2), ya = Math.floor(gh * 0.1), yb = Math.floor(gh * 0.9)
  let ti = 0, tu = 0, mi = 0, mu = 0
  for (let y = ya; y < yb; y++) for (let x = 0; x < half; x++) {
    const a = m[y * gw + x], t = m[y * gw + x + half], r = m[y * gw + gw - 1 - x]
    ti += a & t; tu += a | t; mi += a & r; mu += a | r
  }
  let edge = 0, edgeN = 0
  for (let x = 0; x < gw; x++) for (let y = 0; y < Math.max(1, Math.round(gh * 0.06)); y++) { edge += m[y * gw + x]; edgeN++ }
  const trans = tu ? ti / tu : 0, mirror = mu ? mi / mu : 0, bg = edge / Math.max(1, edgeN)
  const twoUp = bg < 0.5 && trans >= 0.6 && mirror > 0 && trans / mirror >= 0.9
  const garments: [number, number][] = twoUp ? [[0, Math.floor(w / 2)], [Math.ceil(w / 2), w]] : [[0, w]]

  // --- khoá kéo: 1 đường mảnh dọc giữa thân áo, khác màu vải, hai bên sát nó vẫn là vải, kéo dài phần lớn thân dưới
  const t2in = 30 * 30, t2out = 48 * 48
  const off = Math.max(3, Math.round(w * 0.025))
  const y0 = Math.floor(h * 0.42), y1 = Math.ceil(h * 0.78)
  let best = 0
  for (const [a, b] of garments) {
    const c = (a + b) / 2, half = (b - a) * 0.12
    for (let x = Math.max(off, Math.floor(c - half)); x <= Math.min(w - off - 1, Math.ceil(c + half)); x++) {
      // đếm trên MỌI hàng của dải (không bỏ hàng có hình in) → mép hình in nằm giữa áo không bị tính là khoá kéo
      let hit = 0
      const near = Math.max(2, Math.round(off / 2))
      for (let y = y0; y < y1; y++) {
        const row = y * w
        const fabAt = (dx: number) => d2(px, (row + x + dx) * 4, fab) < t2in
        if (!fabAt(-off) || !fabAt(off) || !fabAt(-near - 1) || !fabAt(near + 1)) continue
        // đường kéo rộng 1-3 điểm ảnh: lấy điểm khác vải nhất quanh x
        let m = 0
        for (let j = -1; j <= 1; j++) m = Math.max(m, d2(px, (row + x + j) * 4, fab))
        if (m > t2out) hit++
      }
      best = Math.max(best, hit / (y1 - y0))
    }
  }
  const zip = best >= 0.5
  return { twoUp, zip, spans: garments.map(([a, b]) => [a / w, b / w]), why: `dịch ${trans.toFixed(2)} lật ${mirror.toFixed(2)} nền ${bg.toFixed(2)}; khoá ${best.toFixed(2)}` }
}
