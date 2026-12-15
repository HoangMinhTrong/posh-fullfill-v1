import { useState } from 'react'
import { defaultLayout, type OrderView } from './useOrders'
import { columns, filters, initial, keys, matches, statuses, type BulkField, type Column, type Status } from './fulfillment'
export function OrderTools({ view: v, apply }: { view: OrderView; apply: (field: BulkField, value: string) => void }) {
  const [field, setField] = useState<BulkField>('tech')
  const [value, setValue] = useState('')
  const rows = v.groups.flat()
  const counts = (key: Status) => v.groups.filter(g => matches(g, { ...initial, status: key }, v.allProblems)).length
  const total = rows.reduce((sum, r) => sum + (Number(r.earning.replace(',', '.')) || 0), 0)
  return <section className="order-tools">
    <div className="stats">
      {(Object.keys(statuses) as Status[]).map(key =>
        <button type="button" key={key} aria-pressed={v.query.status === key}
          className={'stat ' + (({ ready: 'ok', attention: 'warn', done: 'done' } as Record<string,string>)[key] || '')}
          onClick={() => {
            if (key === 'all') v.configure({ hideDone: false })
            v.search({ ...initial, status: key })
          }}>
          <span className="stat-value">{counts(key)}</span>
          <span className="stat-label">{statuses[key]}</span>
        </button>)}
    </div>
    <div className="tool-line">
      <strong>{v.visible.length}/{v.groups.length} đơn hiển thị</strong>
      <span className="muted">Toàn bộ · {rows.length} sản phẩm · {v.groups.filter(g => g.some(r => r.label)).length} label · ${total.toFixed(2)} Earning</span>
    </div>
    <div className="tool-line">
      <input className="grow" type="search" placeholder="Khách, tracking, Order ID, tên áo…" value={v.query.q} onChange={e => v.search({ q: e.target.value })} />
      {(Object.keys(filters) as (keyof typeof filters)[]).map(k =>
        <select key={k} aria-label={filters[k]} value={v.query[k]} onChange={e => v.search({ [k]: e.target.value })}>
          <option value="">{filters[k]}</option>
          {[...new Set(rows.map(r => r[k]).filter(Boolean))].sort().map(x => <option key={x}>{x}</option>)}
        </select>)}
      <label><input type="checkbox" checked={v.layout.hideDone} onChange={e => {
        v.configure({ hideDone: e.target.checked })
        if (v.query.status === 'done') v.search({ status: 'all' })
      }} /> Ẩn đã ghi</label>
      <button className="btn text" onClick={() => { v.search(initial); v.configure({ hideDone: false }) }}>Bỏ lọc</button>
      <details className="column-menu">
        <summary className="btn ghost">Cột hiển thị</summary>
        <div className="card">
          <select aria-label="Ghim cột" value={v.layout.pin} onChange={e => v.configure({ pin: e.target.value as Column | '' })}>
            <option value="">Chỉ ghim đơn hàng</option>
            {v.fields.map(k => <option key={k} value={k}>Ghim {columns[k][0]}</option>)}
          </select>
          {keys.map(k => <label key={k}><input type="checkbox" checked={v.fields.includes(k)}
            onChange={e => v.configure({ hidden: e.target.checked ? v.layout.hidden.filter(x => x !== k) : [...v.layout.hidden, k],
              pin: v.layout.pin === k ? '' : v.layout.pin })} /> {columns[k][0]}</label>)}
          <button className="btn text" onClick={() => v.configure(defaultLayout)}>Khôi phục mặc định</button>
        </div>
      </details>
    </div>
    {v.checked.length > 0 && <div className="tool-line bulk">
      <strong>{v.checked.length} áo đã chọn</strong>
      <select aria-label="Trường sửa hàng loạt" value={field} onChange={e => { setField(e.target.value as BulkField); setValue('') }}>
        {keys.filter(k => !['tracking','earning','mockupMS'].includes(k)).map(k => <option key={k} value={k}>{columns[k][0]}</option>)}
      </select>
      <input placeholder="Giá trị mới" value={value} onChange={e => setValue(e.target.value)} />
      <button className="btn primary" disabled={!value.trim()} onClick={() => apply(field, value.trim())}>Áp dụng</button>
      <button className="btn text" onClick={() => v.select([])}>Bỏ chọn</button>
    </div>}
  </section>
}
