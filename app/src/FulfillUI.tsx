import { useState } from 'react'

export function NameModal({ current, onSave, onClose }: { current: string; onSave: (n: string) => void; onClose?: () => void }) {
  const [v, setV] = useState(current)
  return (
    <div className="modal-bg" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); onSave(v) }}>
        <div className="modal-emoji">👋</div>
        <h3>{current ? 'Đổi tên của bạn' : 'Bạn là ai?'}</h3>
        <div className="modal-body">
          <p>Tên này sẽ được ghi vào cột <b>Seller</b> cho các đơn bạn fulfill. Chỉ lưu trên máy này, mỗi người một tên.</p>
          <input className="name-input" autoFocus placeholder="Ví dụ: Như" value={v} onChange={(e) => setV(e.target.value)} />
        </div>
        <div className="modal-actions">
          {onClose && <button type="button" className="btn ghost" onClick={onClose}>Huỷ</button>}
          <button type="submit" className="btn primary" disabled={!v.trim()}>Lưu tên</button>
        </div>
      </form>
    </div>
  )
}

export function Steps({ step }: { step: number }) {
  const items = ['Kéo thư mục đơn', 'Kiểm tra & điền ô đỏ', 'Ghi vào Sheet']
  return (
    <ol className="steps">
      {items.map((t, i) => (
        <li key={t} className={i + 1 < step ? 'past' : i + 1 === step ? 'now' : ''}>
          <span className="num">{i + 1 < step ? '✓' : i + 1}</span>{t}
        </li>
      ))}
    </ol>
  )
}

export function Stat({ label, value, tone }: { label: string; value: number; tone?: 'ok' | 'warn' | 'done' }) {
  return (
    <div className={'stat ' + (tone ?? '')}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}

export function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}
