import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { PDFDocument, degrees } from 'pdf-lib'
import { readBarcodes, prepareZXingModule } from 'zxing-wasm/reader'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import type { LabelResult } from './types'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
prepareZXingModule({ overrides: { locateFile: (p: string) => (p.endsWith('.wasm') ? wasmUrl : p) } })

const ORDER_RE = /[a-f0-9]{24}/i

// Tracking USPS 20/22 số hoặc UPS 1Z. Mã vạch IMpb có tiền tố 420+ZIP, bỏ đi.
export function parseTracking(raw: string): string {
  const s = raw.replace(/[^0-9A-Z]/gi, '').toUpperCase()
  const ups = s.match(/1Z[A-Z0-9]{16}/)
  if (ups) return ups[0]
  const m = s.match(/(9[2-5]\d{20}|9[2-5]\d{18})$/)
  return m ? m[1] : ''
}

// Port từ Cut Label cropper.detect: tìm khung kín tỉ lệ 2:3 lớn nhất.
function detect(gray: Uint8Array, w: number, h: number): { box: [number, number, number, number]; review: string } {
  const mask = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) mask[i] = gray[i] < 210 ? 1 : 0
  const seen = new Uint8Array(w * h)
  const stack = new Int32Array(w * h)
  const cands: { area: number; b: [number, number, number, number] }[] = []
  for (let start = 0; start < w * h; start++) {
    if (!mask[start] || seen[start]) continue
    let sp = 0
    stack[sp++] = start
    seen[start] = 1
    let x0 = w, y0 = h, x1 = 0, y1 = 0
    while (sp) {
      const p = stack[--sp]
      const x = p % w, y = (p / w) | 0
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      if (x > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[sp++] = p - 1 }
      if (x < w - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[sp++] = p + 1 }
      if (y > 0 && mask[p - w] && !seen[p - w]) { seen[p - w] = 1; stack[sp++] = p - w }
      if (y < h - 1 && mask[p + w] && !seen[p + w]) { seen[p + w] = 1; stack[sp++] = p + w }
    }
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1
    if (cw * ch < w * h * 0.12) continue
    const ratio = Math.min(cw, ch) / Math.max(cw, ch)
    if (Math.abs(ratio / (2 / 3) - 1) > 0.08) continue
    // đủ 4 cạnh
    const strip = Math.max(2, Math.round(Math.min(cw, ch) * 0.008))
    const side = (horiz: boolean, from: number) => {
      let hit = 0
      const len = horiz ? cw : ch
      for (let i = 0; i < len; i++) {
        let any = false
        for (let s = 0; s < strip && !any; s++) {
          const x = horiz ? x0 + i : from + s
          const y = horiz ? from + s : y0 + i
          any = mask[y * w + x] === 1
        }
        if (any) hit++
      }
      return hit / len
    }
    const sides = [side(true, y0), side(true, y1 - strip + 1), side(false, x0), side(false, x1 - strip + 1)]
    if (Math.min(...sides) > 0.8) cands.push({ area: cw * ch, b: [x0, y0, x1 + 1, y1 + 1] })
  }
  let box: [number, number, number, number]
  let review = ''
  if (cands.length) {
    cands.sort((a, b) => b.area - a.area)
    box = cands[0].b
    const ambiguous = cands.slice(1).some(({ b }) => b[0] >= box[2] || b[2] <= box[0] || b[1] >= box[3] || b[3] <= box[1])
    if (ambiguous) review = 'Có nhiều khung label trên trang'
  } else {
    let x0 = w, y0 = h, x1 = -1, y1 = -1
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
    }
    if (x1 < 0) return { box: [0, 0, 1, 1], review: 'Trang trống' }
    box = [x0, y0, x1 + 1, y1 + 1]
    review = 'Không thấy khung kín, cắt theo biên nội dung'
  }
  const [a, b, c, d] = box
  const ratio = Math.min(c - a, d - b) / Math.max(c - a, d - b)
  if (Math.abs(ratio / (2 / 3) - 1) > 0.025) review = (review ? review + ' · ' : '') + 'tỷ lệ khác 4×6'
  return { box: [a / w, b / h, c / w, d / h], review }
}

async function cropPdf(bytes: ArrayBuffer, pageIndex: number, box: [number, number, number, number]) {
  const src = await PDFDocument.load(bytes)
  const out = await PDFDocument.create()
  const page = src.getPage(pageIndex)
  const { width: W, height: H } = page.getSize()
  // pdf-lib dùng gốc toạ độ dưới-trái
  const left = box[0] * W, right = box[2] * W
  const bottom = H - box[3] * H, top = H - box[1] * H
  const embedded = await out.embedPage(page, { left, right, bottom, top })
  const np = out.addPage([288, 432])
  const cw = right - left, ch = top - bottom
  if (cw > ch) {
    // label nằm ngang → xoay 90°
    np.drawPage(embedded, { x: 288, y: 0, width: 432, height: 288, rotate: degrees(90) })
  } else {
    np.drawPage(embedded, { x: 0, y: 0, width: 288, height: 432 })
  }
  return out.save()
}

export async function processLabel(file: File): Promise<LabelResult> {
  const bytes = await file.arrayBuffer()
  const orderId = file.name.match(ORDER_RE)?.[0]?.toLowerCase() ?? ''
  const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise
  const page = await doc.getPage(1)
  const base = page.getViewport({ scale: 1 })
  const scale = Math.min(2.5, 1800 / Math.max(base.width, base.height))
  const vp = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(vp.width)
  canvas.height = Math.round(vp.height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const gray = new Uint8Array(canvas.width * canvas.height)
  for (let i = 0; i < gray.length; i++) {
    const d = img.data
    gray[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000
  }
  const { box, review } = detect(gray, canvas.width, canvas.height)
  const reasons: string[] = review ? [review] : []

  // Đọc mã vạch tracking trong vùng label, render độ phân giải cao hơn cho chắc
  const px = box.map((v, i) => Math.round(v * (i % 2 ? canvas.height : canvas.width)))
  const crop = ctx.getImageData(px[0], px[1], Math.max(1, px[2] - px[0]), Math.max(1, px[3] - px[1]))
  let tracking = ''
  try {
    // thử nhiều độ phân giải: ảnh render từ PDF có thể mờ ở độ phân giải thấp
    const boxW = (box[2] - box[0]) * base.width, boxH = (box[3] - box[1]) * base.height
    for (const target of [0, 1600, 2400, 1100]) {
      let data: ImageData = crop
      if (target) {
        const sc = target / Math.min(boxW, boxH)
        const v = page.getViewport({ scale: sc, offsetX: -box[0] * base.width * sc, offsetY: -box[1] * base.height * sc })
        const c = document.createElement('canvas')
        c.width = Math.round(boxW * sc); c.height = Math.round(boxH * sc)
        const cx = c.getContext('2d', { willReadFrequently: true })!
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height)
        await page.render({ canvasContext: cx, viewport: v, canvas: c }).promise
        data = cx.getImageData(0, 0, c.width, c.height)
      }
      const results = await readBarcodes(data, { formats: ['Code128'], tryHarder: true, maxNumberOfSymbols: 4 })
      for (const r of results) {
        const t = parseTracking(r.text)
        if (t) { tracking = t; break }
      }
      if (tracking) break
    }
  } catch (e) {
    reasons.push('Lỗi đọc mã vạch: ' + (e as Error).message)
  }
  if (!tracking) reasons.push('Không đọc được tracking, nhập tay')
  if (doc.numPages > 1) reasons.push(`PDF có ${doc.numPages} trang, chỉ lấy trang 1`)
  if (!orderId) reasons.push('Tên file không chứa Order ID')

  const cropped = await cropPdf(bytes, 0, box)

  // ảnh xem trước nhỏ
  const pv = document.createElement('canvas')
  const pw = 160, ph = Math.round((160 * crop.height) / crop.width)
  pv.width = pw; pv.height = ph
  const tmp = document.createElement('canvas')
  tmp.width = crop.width; tmp.height = crop.height
  tmp.getContext('2d')!.putImageData(crop, 0, 0)
  pv.getContext('2d')!.drawImage(tmp, 0, 0, pw, ph)

  return { fileName: file.name, orderId, tracking, box, review: reasons.join(' · '), cropped, preview: pv.toDataURL('image/png') }
}
