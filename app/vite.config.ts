import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { LISTING_ID, fetchListing } from './api/listing.ts'

// Chạy thử trên máy (npm run dev): giả lập hàm Vercel api/img.ts để đo màu ảnh mockup như bản thật.
const devImageProxy = (): Plugin => ({
  name: 'dev-api-img',
  configureServer(server) {
    server.middlewares.use('/api/img', async (req, res) => {
      const u = new URL(req.url || '', 'http://x').searchParams.get('u') || ''
      if (!/^https:\/\/di2ponv0v5otw\.cloudfront\.net\/posts\//.test(u)) { res.statusCode = 400; return res.end('Không cho phép') }
      const r = await fetch(u)
      res.statusCode = r.status
      res.setHeader('content-type', r.headers.get('content-type') || 'image/jpeg')
      res.end(Buffer.from(await r.arrayBuffer()))
    })
    // giả lập api/listing.ts
    server.middlewares.use('/api/listing', async (req, res) => {
      const id = new URL(req.url || '', 'http://x').searchParams.get('id') || ''
      if (!LISTING_ID.test(id)) { res.statusCode = 400; return res.end('Mã listing không hợp lệ') }
      const info = await fetchListing(id).catch(() => null)
      res.statusCode = info ? 200 : 404
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(info))
    })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), devImageProxy()],
})
