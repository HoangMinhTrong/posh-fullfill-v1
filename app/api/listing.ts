// Tên + mô tả listing Poshmark theo mã listing (để biết áo 2 mặt / hoodie zip). Nằm sau cổng đăng nhập (middleware.ts).
// Đọc tên + mô tả + ảnh của 1 listing Poshmark từ HTML trang listing (không cần đăng nhập).
// Dùng chung cho hàm Vercel api/listing.ts và bản chạy thử (vite.config.ts).
export interface ListingInfo { id: string; title: string; desc: string; pictures: string[] }

export const LISTING_ID = /^[a-f0-9]{24}$/i

export function parseListing(id: string, html: string): ListingInfo | null {
  // khối ld+json "Product" có đúng mã listing → tên + mô tả của CHÍNH listing đó (trang còn mô tả của thứ khác)
  let title = '', desc = ''
  for (const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1])
      if (j && j['@type'] === 'Product' && String(j.productID || j.sku || '').toLowerCase() === id.toLowerCase()) {
        title = j.name || ''
        desc = j.description || ''
        break
      }
    } catch { /* khối khác */ }
  }
  if (!title && !desc) return null
  // ảnh: "pictures":[{"path":"posts/.../m_<pic>.jpg"}, …]
  const pictures: string[] = []
  const i = html.indexOf('"pictures":[')
  if (i >= 0) {
    const seg = html.slice(i, i + 20000)
    const end = seg.indexOf(']')
    for (const p of (end > 0 ? seg.slice(0, end) : seg).matchAll(/"path":"([^"]+)"/g)) {
      const path = p[1].replace(/\\u002F/g, '/')
      if (path.includes(id)) pictures.push('https://di2ponv0v5otw.cloudfront.net/' + path)
    }
  }
  return { id, title: decode(title), desc: decode(desc), pictures }
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')

export async function fetchListing(id: string): Promise<ListingInfo | null> {
  const r = await fetch('https://poshmark.com/listing/' + id, { headers: { 'user-agent': 'Mozilla/5.0', 'accept-language': 'en-US' } })
  if (!r.ok) return null
  return parseListing(id, await r.text())
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id') || ''
  if (!LISTING_ID.test(id)) return new Response('Mã listing không hợp lệ', { status: 400 })
  const info = await fetchListing(id).catch(() => null)
  return new Response(JSON.stringify(info), {
    status: info ? 200 : 404,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, max-age=3600' },
  })
}
