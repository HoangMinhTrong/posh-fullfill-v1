import { useState } from 'react'
import type { CatalogEntry } from './types'

import { CAT_FIELDS, CAT_LABEL } from './catalogFields'

export function CatalogView({ catalog, onEdit, onDelete }: { catalog: Record<string, CatalogEntry>; onEdit: (k: string, e: CatalogEntry) => void; onDelete: (k: string) => void }) {
  const [q, setQ] = useState('')
  const keys = Object.keys(catalog).filter((k) => k.includes(q.toLowerCase())).sort()
  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h2>Mẫu đã nhớ</h2>
          <p className="muted">Khi bạn điền màu / loại / design cho một đơn, máy nhớ lại theo tên listing. Lần sau gặp mẫu đó sẽ tự điền.</p>
        </div>
        <div className="search"><span>🔍</span><input placeholder="Tìm tên listing…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      {keys.length === 0 ? (
        <div className="empty-state card"><div className="empty-icon">🗂️</div><b>Chưa có mẫu nào</b><p className="muted">Mẫu sẽ tự xuất hiện ở đây khi bạn fulfill đơn đầu tiên.</p></div>
      ) : (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead><tr><th className="sticky">Tên listing</th>{CAT_FIELDS.map((f) => <th key={f}>{CAT_LABEL[f]}</th>)}<th /></tr></thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k}>
                    <td className="sticky"><div className="title wide" title={k}>{k}</div></td>
                    {CAT_FIELDS.map((f) => (
                      <td key={f}>
                        <input className="cell" style={{ width: f.startsWith('design') || f.startsWith('sleeve') || f === 'mockupMS' ? 140 : 100 }} defaultValue={catalog[k][f]}
                          onBlur={(e) => e.target.value !== catalog[k][f] && onEdit(k, { ...catalog[k], [f]: e.target.value })} />
                      </td>
                    ))}
                    <td><button className="btn text danger" onClick={() => onDelete(k)}>Xoá</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  )
}
