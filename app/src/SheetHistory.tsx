import { useState } from 'react'
import type { Settings } from './types'
import type { SheetState } from './fulfillment'
import { readSheetState } from './google'

export default function SheetHistory({ settings }: { settings: Settings }) {
  const [sheet, setSheet] = useState<SheetState>()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [limit, setLimit] = useState(30)
  async function load() {
    setStatus('Đang đọc Sheet…')
    try {
      setSheet(await readSheetState(settings))
      setStatus('')
    } catch (e) { setStatus(String(e)) }
  }
  const list = sheet?.history.filter(x => [x.date, x.order, x.tracking, x.buyer].some(v => v.toLowerCase().includes(q.trim().toLowerCase()))) ?? []
  return <details className="sheet-history" onToggle={e => { if (e.currentTarget.open && !sheet) void load() }}>
    <summary>Lịch sử fulfill · {settings.tabName}</summary>
    <div className="tool-line">
      <input className="grow" placeholder="Tìm khách, ngày, mã đơn hoặc tracking" value={q} onChange={e => { setQ(e.target.value); setLimit(30) }} />
      <button className="btn ghost" onClick={load}>Tải lại</button>
      <span>{status || list.length + ' dòng có tracking'}</span>
    </div>
    {sheet && <div className="table-wrap"><table><thead><tr>
      {['Dòng', 'Ngày', 'Khách', 'Order ID', 'Tracking', 'Label'].map(h => <th key={h}>{h}</th>)}
    </tr></thead><tbody>{list.slice(0, limit).map(x =>
      <tr key={x.row}>
        <td><a href={`https://docs.google.com/spreadsheets/d/${settings.sheetId}/edit#gid=${sheet.id}&range=G${x.row}`} target="_blank" rel="noreferrer">{x.row}</a></td>
        <td>{x.date}</td><td>{x.buyer}</td><td>{x.order || '—'}</td><td>{x.tracking}</td>
        <td>{x.label.startsWith('https://drive.google.com/') && <a href={x.label} target="_blank" rel="noreferrer">PDF ↗</a>}</td>
      </tr>)}</tbody></table>
      {list.length > limit && <button className="btn text" onClick={() => setLimit(limit + 30)}>Xem thêm</button>}
    </div>}
  </details>
}
