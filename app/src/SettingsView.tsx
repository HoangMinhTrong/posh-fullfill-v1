import { useState } from 'react'
import type { Settings } from './types'
import { googleConfigured } from './google'

const kvToText = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n')
const textToKv = (t: string) =>
  Object.fromEntries(t.split('\n').map((l) => l.split('=').map((x) => x.trim())).filter((p) => p.length === 2 && p[0]))

export function SettingsView({ settings, onSave }: { settings: Settings; onSave: (s: Settings) => void }) {
  const [s, setS] = useState(settings)
  const [acc, setAcc] = useState(kvToText(settings.accMap))
  const [costs, setCosts] = useState(kvToText(settings.costs))
  const field = (k: keyof Settings, label: string, hint = '') => (
    <label className="field"><span>{label}</span><input value={String(s[k])} onChange={(e) => setS({ ...s, [k]: e.target.value })} />{hint && <small>{hint}</small>}</label>
  )
  return (
    <main className="page narrow">
      <div className="page-head">
        <div>
          <h2>Cài đặt</h2>
          <p className="muted">Dùng chung cho cả team — sửa cẩn thận.</p>
        </div>
      </div>
      <section className="card form-card">
        <h3>Ghi vào sheet</h3>
        <div className="grid2">
          {field('team', 'Team', 'Cột D')}
          {field('tabName', 'Tên tab ghi đơn', 'Tab trong sheet Team')}
        </div>
        {field('defaultTech', 'Công nghệ in mặc định', 'vd DTG — để trống nếu không có')}
        <p className="note">👤 Cột <b>Seller</b> lấy theo tên của từng người (bấm tên ở góc phải trên để đổi), không đặt ở đây.</p>
        {field('sheetId', 'ID Google Sheet')}
        {field('driveParentId', 'ID thư mục Poshmark trên Drive', 'App tự tạo thư mục con theo ngày (dd/mm/yyyy) bên trong và lưu label vào đó')}
        {field('designRootId', 'ID thư mục designer trả design', 'Nút "Điền design" tìm file mới trong thư mục này (kể cả thư mục tháng / ngày bên trong)')}
      </section>
      <section className="card form-card">
        <h3>Shop & mã acc</h3>
        <label className="field"><span>Mỗi dòng: <code>tên shop=MÃ</code></span><textarea rows={4} value={acc} onChange={(e) => setAcc(e.target.value)} /></label>
      </section>
      <section className="card form-card">
        <h3>Giá vốn</h3>
        <label className="field"><span>Mỗi dòng: <code>Loại|Size=giá</code> — vd <code>Classic T-Shirt|M=5,49</code></span><textarea rows={8} value={costs} onChange={(e) => setCosts(e.target.value)} /></label>
      </section>
      <div className="save-bar">
        <span className="muted small">Google: {googleConfigured ? 'đã cấu hình' : 'chưa cấu hình'}</span>
        <button className="btn primary" onClick={() => onSave({ ...s, accMap: textToKv(acc), costs: textToKv(costs) })}>Lưu cài đặt</button>
      </div>
    </main>
  )
}
