import { fabricColor } from './colors'
import { garmentInfo, type GarmentInfo } from './garment'

// Đọc ảnh mockup (qua /api/img cùng tên miền, nên canvas đọc được điểm ảnh): màu vải + có 2 áo / khoá kéo không
export interface ImageInfo { fabric: number[] | null; garment: GarmentInfo | null }
const infoCache = new Map<string, Promise<ImageInfo | null>>()
export function imageInfo(url: string): Promise<ImageInfo | null> {
  if (!infoCache.has(url)) {
    infoCache.set(url, (async () => {
      const res = await fetch('/api/img?u=' + encodeURIComponent(url))
      if (!res.ok) return null
      const bmp = await createImageBitmap(await res.blob())
      const w = Math.min(300, bmp.width), h = Math.round((bmp.height * w) / bmp.width)
      const cv = document.createElement('canvas')
      cv.width = w; cv.height = h
      const ctx = cv.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(bmp, 0, 0, w, h)
      const px = ctx.getImageData(0, 0, w, h).data
      const fabric = fabricColor(px, w, h)
      return { fabric, garment: garmentInfo(px, w, h, fabric) }
    })().catch(() => null))
  }
  return infoCache.get(url)!
}
export const imageFabric = (url: string) => imageInfo(url).then((i) => i?.fabric ?? null)

// Tên + mô tả + ảnh của listing (api/listing.ts đọc trang Poshmark)
export interface ListingInfo { id: string; title: string; desc: string; pictures: string[] }
const listingCache = new Map<string, Promise<ListingInfo | null>>()
export function listingInfo(id: string): Promise<ListingInfo | null> {
  if (!listingCache.has(id)) {
    listingCache.set(id, fetch('/api/listing?id=' + id).then((r) => (r.ok ? r.json() : null)).catch(() => null))
  }
  return listingCache.get(id)!
}


// Ảnh người dùng tải lên (tab Bảng màu) → màu vải
export async function fileFabric(file: Blob): Promise<number[] | null> {
  const bmp = await createImageBitmap(file)
  const w = Math.min(300, bmp.width), h = Math.round((bmp.height * w) / bmp.width)
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0, w, h)
  return fabricColor(ctx.getImageData(0, 0, w, h).data, w, h)
}
