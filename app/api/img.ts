// Tải ảnh mockup Poshmark qua cùng tên miền của app để trình duyệt đọc được màu vải (cloudfront không cho trang khác đọc điểm ảnh).
// Nằm sau cổng đăng nhập (middleware.ts). Chỉ cho ảnh của Poshmark.
const ALLOW = /^https:\/\/di2ponv0v5otw\.cloudfront\.net\/posts\//

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams.get('u') || ''
  if (!ALLOW.test(u)) return new Response('Không cho phép', { status: 400 })
  const r = await fetch(u)
  if (!r.ok) return new Response('Không tải được ảnh', { status: 502 })
  return new Response(r.body, {
    headers: { 'content-type': r.headers.get('content-type') || 'image/jpeg', 'cache-control': 'private, max-age=86400' },
  })
}
