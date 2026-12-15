// Cổng đăng nhập chạy trên máy chủ Vercel (Routing Middleware).
// Chưa đăng nhập → không tải được trang hay file nào của app.
// Tài khoản/mật khẩu nằm trong biến môi trường Vercel (PF_USER, PF_PASS), không nằm trong code.
import { next } from '@vercel/functions/middleware'

export const config = { matcher: '/:path*' }

// Logo nhúng thẳng (trang đăng nhập chưa tải được file tĩnh)
const LOGO = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"> <defs> <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"> <stop offset="0" stop-color="#5b4cf0"/> <stop offset="1" stop-color="#8b5cf6"/> </linearGradient> </defs> <rect width="128" height="128" rx="30" fill="url(#g)"/> <path d="M44 30 L55 25 Q64 34 73 25 L84 30 L101 46 L89 59 L84 55 L84 98 Q84 102 80 102 L48 102 Q44 102 44 98 L44 55 L39 59 L27 46 Z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/> <path d="M55 25 Q64 36 73 25" fill="none" stroke="#c9c2ff" stroke-width="4" stroke-linecap="round"/> <circle cx="94" cy="92" r="22" fill="#22c55e" stroke="#fff" stroke-width="5"/> <path d="M83 92 H104 M96 84 L104 92 L96 100" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/> </svg>`)

const COOKIE = 'pf_session'
const MAX_AGE = 60 * 60 * 24 * 30 // 30 ngày

async function sign(value: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('')
}

// so sánh không lộ thời gian
function same(a: string, b: string) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

function getCookie(req: Request, name: string) {
  const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'))
  return m ? decodeURIComponent(m[1]) : ''
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

function loginPage(error = '', user = '') {
  return new Response(
    `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="${LOGO}">
<script>
      try {
        if (localStorage.getItem('pf:theme') === 'dark') document.documentElement.dataset.theme = 'dark'
      } catch {}
    </script>
<title>Đăng nhập · Posh Fulfill</title><meta name="robots" content="noindex,nofollow">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light;--bg:#f4f5fb;--card:#fff;--text:#161827;--muted:#6b6f85;--line:#e4e6f0;--brand:#5b4cf0;--brand2:#8b5cf6;--bad:#e5484d}
:root[data-theme="dark"]{color-scheme:dark;--bg:#0e0f16;--card:#171926;--text:#eceef6;--muted:#9a9eb5;--line:#272a3b}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;background:var(--bg);
background-image:radial-gradient(900px 500px at 10% -10%,rgba(91,76,240,.18),transparent 60%),radial-gradient(700px 400px at 110% 110%,rgba(139,92,246,.16),transparent 60%);
font-family:'Be Vietnam Pro',system-ui,sans-serif;color:var(--text)}
.card{width:100%;max-width:380px;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:32px 28px;box-shadow:0 20px 60px rgba(30,20,90,.12)}
.logo{width:48px;height:48px;border-radius:14px;display:block;margin-bottom:18px;box-shadow:0 8px 20px rgba(91,76,240,.35)}
h1{font-size:22px;margin:0 0 4px}p{margin:0 0 24px;color:var(--muted);font-size:14px}
label{display:block;font-size:13px;font-weight:600;margin:0 0 6px}
input{width:100%;font:inherit;font-size:15px;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:transparent;color:var(--text);margin-bottom:16px;outline:none;transition:border .15s,box-shadow .15s}
input:focus{border-color:var(--brand);box-shadow:0 0 0 4px rgba(91,76,240,.15)}
button{width:100%;font:inherit;font-weight:600;font-size:15px;padding:12px;border:0;border-radius:12px;color:#fff;cursor:pointer;background:linear-gradient(135deg,var(--brand),var(--brand2));box-shadow:0 8px 20px rgba(91,76,240,.3)}
button:hover{filter:brightness(1.05)}
.err{background:rgba(229,72,77,.1);color:var(--bad);border-radius:10px;padding:10px 12px;font-size:13px;margin-bottom:16px}
#theme{float:right;width:auto;padding:7px 12px;background:var(--card);color:var(--text);border:1px solid var(--line);box-shadow:none;font-size:13px}
</style></head><body>
<form class="card" method="post" action="/__login">
<button type="button" id="theme" aria-label="Chế độ tối">☾ Tối</button>
<script>
  const toggle = document.getElementById('theme')
  const root = document.documentElement
  function refreshTheme() {
    const dark = root.dataset.theme === 'dark'
    toggle.textContent = dark ? '☀ Sáng' : '☾ Tối'
    toggle.setAttribute('aria-pressed', String(dark))
  }
  toggle.onclick = () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
    try { localStorage.setItem('pf:theme', root.dataset.theme) } catch {}
    refreshTheme()
  }
  refreshTheme()
</script>
<img class="logo" src="${LOGO}" alt=""><h1>Posh Fulfill</h1><p>Đăng nhập để tiếp tục</p>
${error ? `<div class="err">${esc(error)}</div>` : ''}
<label for="u">Tài khoản</label><input id="u" name="user" autocomplete="username" required value="${esc(user)}" autofocus>
<label for="p">Mật khẩu</label><input id="p" name="pass" type="password" autocomplete="current-password" required>
<button type="submit">Đăng nhập</button>
</form></body></html>`,
    { status: error ? 401 : 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } },
  )
}

export default async function middleware(req: Request) {
  const USER = process.env.PF_USER
  const PASS = process.env.PF_PASS
  const SECRET = process.env.PF_SECRET
  if (!USER || !PASS || !SECRET) return new Response('App chưa được cấu hình đăng nhập.', { status: 503 })

  const url = new URL(req.url)
  const token = await sign(USER, SECRET + PASS) // đổi mật khẩu → mọi phiên cũ hết hạn

  if (url.pathname === '/__logout') {
    return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } })
  }

  if (url.pathname === '/__login' && req.method === 'POST') {
    const form = await req.formData()
    const user = String(form.get('user') || '').trim()
    const pass = String(form.get('pass') || '')
    if (same(user.toLowerCase(), USER.toLowerCase()) && same(pass, PASS)) {
      return new Response(null, {
        status: 303,
        headers: { location: '/', 'set-cookie': `${COOKIE}=${token}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax` },
      })
    }
    await new Promise((r) => setTimeout(r, 800)) // làm chậm đoán mật khẩu
    return loginPage('Sai tài khoản hoặc mật khẩu.', user)
  }

  if (same(getCookie(req, COOKIE), token)) return next()
  return loginPage()
}
