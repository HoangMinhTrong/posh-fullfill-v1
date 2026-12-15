// Khung "So design": mở to ảnh mockup và design (Drive) cạnh nhau để kiểm design có đúng với mockup không.
// ← → chuyển đơn, Esc đóng, bấm vào ảnh để phóng to / thu lại, đổi nền design (ô cờ / trắng / đen / màu áo).
import { useEffect, useState } from 'react'
import type { CheckItem } from './designCheckItem'
import { api, isSignedIn } from './google'
import { chartFor } from './colors'

const driveId = (link: string) =>
  link.match(/\/d\/([\w-]{20,})/)?.[1] || link.match(/[?&]id=([\w-]{20,})/)?.[1] || ''

const big = new Map<string, string>() // link → ảnh lớn đã lấy

// Link Drive → ảnh lớn: đã đăng nhập Google thì lấy thumbnailLink qua API (xem được cả file không chia sẻ công khai),
// chưa thì dùng ảnh thumbnail công khai của Drive (cần trình duyệt đang đăng nhập tài khoản xem được file).
async function bigImage(link: string): Promise<string> {
  if (!link) return ''
  const id = driveId(link)
  if (!id) return link // link ảnh thẳng
  if (big.has(link)) return big.get(link)!
  let url = `https://drive.google.com/thumbnail?id=${id}&sz=w1600`
  if (isSignedIn()) {
    try {
      const f = await api(`https://www.googleapis.com/drive/v3/files/${id}?fields=thumbnailLink&supportsAllDrives=true`)
      if (f.thumbnailLink) url = f.thumbnailLink.replace(/=s\d+$/, '=s1600')
    } catch { /* giữ ảnh thumbnail công khai */ }
  }
  big.set(link, url)
  return url
}

type Bg = 'checker' | 'white' | 'black' | 'shirt'

function Pane({ title, src, link, bg, shirt, empty }: { title: string; src: string; link?: string; bg?: Bg; shirt?: string; empty: string }) {
  const [zoom, setZoom] = useState(false)
  const [err, setErr] = useState(false)
  const style = bg === 'shirt' && shirt ? { background: shirt } : undefined
  return (
    <figure className="dc-pane">
      <figcaption>
        <b>{title}</b>
        {link && <a href={link} target="_blank" rel="noreferrer">Mở trên Drive ↗</a>}
      </figcaption>
      <div className={'dc-img ' + (bg ? 'bg-' + bg : '') + (zoom ? ' zoom' : '')} style={style} onClick={() => src && !err && setZoom(!zoom)}>
        {!src ? <span className="dc-empty">{empty}</span>
          : err ? <span className="dc-empty">Không tải được ảnh — bấm "Kết nối Google" hoặc mở trên Drive</span>
          : <img src={src} alt={title} referrerPolicy="no-referrer" onError={() => setErr(true)} />}
      </div>
    </figure>
  )
}

function DesignPane({ title, link, bg, shirt }: { title: string; link: string; bg: Bg; shirt?: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let live = true
    if (link) bigImage(link).then(url => { if (live) setSrc(url) })
    return () => { live = false }
  }, [link])
  return <Pane title={title} src={src} link={link} bg={bg} shirt={shirt} empty={link ? 'Đang tải design…' : 'Chưa có Design MT'} />
}

export default function DesignCheck({ rows, start, onClose }: { rows: CheckItem[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start)
  const [bg, setBg] = useState<Bg | null>(null) // null = tự chọn: màu áo nếu có trong bảng màu, không thì ô cờ
  const r = rows[i]
  const hasBack = !!r?.designMS
  const hasMockBack = !!r?.mockupMS
  const shirt = r ? chartFor(r.type).find((c) => c.name.toLowerCase() === r.color.trim().toLowerCase())?.hex : undefined
  // design in trắng / đen trên nền ô cờ rất khó thấy → mặc định nền màu áo (nhìn như khi in lên áo)
  const bgNow: Bg = bg ?? (shirt ? 'shirt' : 'checker')

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') setI((x) => Math.min(rows.length - 1, x + 1))
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [rows.length, onClose])

  if (!r) return null
  const mockMS = r.mockupMS && driveId(r.mockupMS) ? `https://drive.google.com/thumbnail?id=${driveId(r.mockupMS)}&sz=w1600` : r.mockupMS
  return (
    <div className="dc-bg" onClick={(e) => { e.stopPropagation(); onClose() }}>
      <div className="dc" onClick={(e) => e.stopPropagation()}>
        <header className="dc-head">
          <div className="dc-who">
            <b>{r.buyer || r.key}</b>
            <span className="muted">{r.size} · {r.color || 'chưa có màu'} · {r.type}{r.part ? ` · bundle ${r.part.i}/${r.part.n}` : ''}</span>
            {r.title && <div className="dc-title" title={r.title}>{r.title}</div>}
          </div>
          <div className="dc-tools">
            <span className="muted">Nền design:</span>
            {(['checker', 'white', 'black', 'shirt'] as Bg[]).map((b) => (
              <button key={b} className={'chip' + (bgNow === b ? ' on' : '')} disabled={b === 'shirt' && !shirt} onClick={() => setBg(b)}
                title={b === 'shirt' ? (shirt ? `Màu áo ${r.color} (${shirt})` : 'Chưa có màu áo trong bảng màu') : undefined}>
                {b === 'checker' ? '▦ Ô cờ' : b === 'white' ? '⬜ Trắng' : b === 'black' ? '⬛ Đen' : <><i className="dot" style={{ background: shirt || '#ccc' }} /> Màu áo</>}
              </button>
            ))}
            <span className="dc-nav">
              <button className="btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>←</button>
              <span className="muted">{i + 1}/{rows.length}</span>
              <button className="btn ghost" disabled={i === rows.length - 1} onClick={() => setI(i + 1)}>→</button>
            </span>
            <button className="btn text" onClick={onClose}>✕ Đóng</button>
          </div>
        </header>
        <div className="dc-grid" style={{ gridTemplateColumns: `repeat(${2 + (hasBack ? 1 : 0) + (hasMockBack ? 1 : 0)}, 1fr)` }}>
          <Pane key={"front:" + r.mockupMT} title={hasMockBack ? 'Mockup mặt trước' : 'Mockup'} src={r.mockupMT} empty="Đơn chưa có ảnh mockup" />
          <DesignPane key={"mt:" + r.designMT} title="Design MT" link={r.designMT} bg={bgNow} shirt={shirt} />
          {hasMockBack && <Pane key={"back:" + mockMS} title="Mockup mặt sau" src={mockMS} link={driveId(r.mockupMS) ? r.mockupMS : undefined} empty="Chưa có Mockup MS" />}
          {hasBack && <DesignPane key={"ms:" + r.designMS} title="Design MS" link={r.designMS} bg={bgNow} shirt={shirt} />}
        </div>
        <p className="dc-hint muted">Bấm vào ảnh để phóng to · ← → chuyển đơn · Esc đóng</p>
      </div>
    </div>
  )
}
