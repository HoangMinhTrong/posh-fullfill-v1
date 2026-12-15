import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import type { Settings } from './types'
import DesignCheck from './DesignCheck'
import type { CheckItem } from './designCheckItem'
import {
  readPendingDesignRows, readDesignHistory, listRecentDesigns, searchDesigns, pairFor, writeDesigns, listingIdOf, isBack,
  type SheetOrder, type DesignFile,
} from './designs'

type Pick = { mt?: { link: string; thumb?: string; name: string }; ms?: { link: string; thumb?: string; name: string }; from?: string }

const fileThumb = (f?: DesignFile) => (f ? { link: f.link, thumb: f.thumb, name: f.name } : undefined)

export default function DesignPicker({ settings, me, onClose, onDone, onError }: {
  settings: Settings; me: string; onClose: () => void; onDone: (n: number) => void; onError: (m: string) => void
}) {
  const [loading, setLoading] = useState('Đang đọc sheet và thư mục design…')
  const [orders, setOrders] = useState<SheetOrder[]>([])
  const [files, setFiles] = useState<DesignFile[]>([])
  const [picks, setPicks] = useState<Record<number, Pick>>({})
  const [selected, setActive] = useState<number | null>(null)
  const [mine, setMine] = useState(true)
  const [days, setDays] = useState(4)
  const [q, setQ] = useState('')
  const [saving, setSaving] = useState(false)
  const [found, setFound] = useState<DesignFile[]>([])
  const [searching, setSearching] = useState(false)
  const [check, setCheck] = useState<number | null>(null) // khung so design: vị trí trong checkList

  const reportError = useEffectEvent(onError)
  const closePicker = useEffectEvent(onClose)

  // gõ tên → tìm thẳng trên Drive (file cũ hoặc nằm sâu vẫn ra)
  useEffect(() => {
    if (q.trim().length < 2) return
    let stop = false
    const t = setTimeout(async () => {
      setSearching(true)
      try { const r = await searchDesigns(q, settings.designRootId); if (!stop) setFound(r) } catch (e) { if (!stop) reportError((e as Error).message) }
      if (!stop) setSearching(false)
    }, 400)
    return () => { stop = true; clearTimeout(t) }
  }, [q, settings.designRootId])

  useEffect(() => {
    let stop = false
    ;(async () => {
      try {
        const [rows, hist, fs] = await Promise.all([readPendingDesignRows(settings), readDesignHistory(settings), listRecentDesigns(settings.designRootId, days)])
        if (stop) return
        // đơn cùng mẫu đã có design trước đó → điền sẵn
        const pre: Record<number, Pick> = {}
        for (const o of rows) {
          const h = hist.get(listingIdOf(o.mockup))
          if (h && h.mt && h.row < o.row) pre[o.row] = { mt: { link: h.mt, name: `Đơn cũ dòng ${h.row}` }, ms: h.ms ? { link: h.ms, name: `Đơn cũ dòng ${h.row}` } : undefined, from: `dòng ${h.row}` }
        }
        setOrders(rows)
        setFiles(fs)
        setPicks((p) => ({ ...pre, ...p }))
        setLoading('')
      } catch (e) {
        if (stop) return
        reportError((e as Error).message)
        closePicker()
      }
    })()
    return () => { stop = true }
  }, [days, settings])

  const shown = useMemo(() => orders.filter((o) => !mine || !me || o.seller.trim().toLowerCase() === me.trim().toLowerCase()), [orders, mine, me])
  const active = shown.some(o => o.row === selected)
    ? selected
    : shown.find(o => !picks[o.row])?.row ?? shown[0]?.row ?? null

  const usedBy = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const o of orders) {
      const p = picks[o.row]
      for (const x of [p?.mt, p?.ms]) if (x) m.set(x.link, [...(m.get(x.link) || []), o.buyer])
    }
    return m
  }, [picks, orders])

  const allFiles = useMemo(() => [...files, ...found.filter((f) => !files.some((x) => x.id === f.id))], [files, found])
  const visibleFiles = allFiles.filter((f) => !q || f.name.toLowerCase().includes(q.toLowerCase()))

  function choose(f: DesignFile) {
    if (active == null) return
    const { mt, ms } = pairFor(f, allFiles)
    const cur = orders.find((o) => o.row === active)!
    const pick: Pick = { mt: fileThumb(mt) ?? picks[active]?.mt, ms: fileThumb(ms) ?? picks[active]?.ms }
    // các đơn khác cùng mẫu (cùng mã listing) chưa có design → gán luôn
    const lid = listingIdOf(cur.mockup)
    const next = { ...picks, [active]: pick }
    if (lid) for (const o of orders) if (o.row !== active && !next[o.row] && listingIdOf(o.mockup) === lid) next[o.row] = { ...pick, from: `cùng mẫu với ${cur.buyer}` }
    setPicks(next)
    const after = shown.find((o) => o.row !== active && !next[o.row])
    setActive(after?.row ?? active)
  }

  const clear = (row: number) => setPicks((p) => { const c = { ...p }; delete c[row]; return c })
  const count = Object.keys(picks).filter((r) => orders.some((o) => o.row === +r)).length

  async function save() {
    setSaving(true)
    try {
      const updates = orders
        .filter((o) => picks[o.row])
        .map((o) => ({ row: o.row, mt: picks[o.row].mt?.link || '', ms: o.designMS ? '' : picks[o.row].ms?.link || '' }))
      await writeDesigns(settings, updates)
      onDone(updates.length)
    } catch (e) {
      onError((e as Error).message)
      setSaving(false)
    }
  }

  const cur = orders.find((o) => o.row === active)

  // đơn đã có design (chọn trong cửa sổ này hoặc có sẵn trong sheet) → so với mockup
  const checkList: (CheckItem & { row: number })[] = shown
    .map((o) => {
      const p = picks[o.row]
      return {
        row: o.row, key: String(o.row), buyer: o.buyer, size: o.size, color: o.color, type: o.type, title: `Dòng ${o.row} · ${o.date} · ${o.seller}`,
        mockupMT: o.mockup, mockupMS: '', designMT: p?.mt?.link || o.designMT, designMS: p?.ms?.link || o.designMS,
      }
    })
    .filter((x) => x.designMT || x.designMS)
  const openCheck = (row: number) => { const i = checkList.findIndex((x) => x.row === row); if (i >= 0) setCheck(i) }

  return (
    <div className="modal-bg picker-bg">
      <div className="picker">
        <header className="picker-head">
          <div>
            <h3>🎨 Điền design còn thiếu</h3>
            <p className="muted small">Chọn một đơn bên trái → bấm đúng ảnh design bên phải. File có chữ <b>ms</b> là mặt sau, tự ghép cặp với mặt trước cùng tên.</p>
          </div>
          <button className="btn text" onClick={onClose}>✕ Đóng</button>
        </header>

        {loading ? (
          <div className="picker-loading"><span className="spinner" />{loading}</div>
        ) : (
          <div className="picker-body">
            <aside className="picker-orders">
              <div className="picker-tools">
                <b>{shown.length} đơn thiếu design</b>
                {me && <label className="toggle"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Chỉ đơn của {me}</label>}
              </div>
              {shown.length === 0 && <div className="empty-state"><div className="empty-icon">🎉</div><b>Không còn đơn nào thiếu design</b></div>}
              {shown.map((o) => {
                const p = picks[o.row]
                return (
                  <div key={o.row} className={'po' + (o.row === active ? ' on' : '') + (p ? ' has' : '')} onClick={() => setActive(o.row)}>
                    {o.mockup ? <img className="po-img" src={o.mockup} alt="" /> : <div className="po-img empty">👕</div>}
                    <div className="po-info">
                      <b>{o.buyer}{o.tech && <span className={'xuong x-' + o.tech.toLowerCase().replace(/[^a-z0-9]/g, '')} title={'Xưởng / công nghệ in: ' + o.tech}>{o.tech}</span>}</b>
                      <span className="muted small">Dòng {o.row} · {o.date} · {o.seller}</span>
                      <span className="small">{[o.type, o.size, o.color].filter(Boolean).join(' · ')}</span>
                      {p?.from && <span className="sub-ok">↺ {p.from}</span>}
                    </div>
                    <div className="po-slots">
                      <Slot label="MT" v={p?.mt} />
                      <Slot label="MS" v={p?.ms ?? (o.designMS ? { link: o.designMS, name: 'đã có' } : undefined)} />
                      {checkList.some((x) => x.row === o.row) && <button className="btn ghost small-btn" title="So design với mockup" onClick={(e) => { e.stopPropagation(); openCheck(o.row) }}>🔍 So</button>}
                      {p && <button className="btn text small-btn" onClick={(e) => { e.stopPropagation(); clear(o.row) }}>Bỏ</button>}
                    </div>
                  </div>
                )
              })}
            </aside>

            <section className="picker-files">
              <div className="picker-tools">
                <div className="search"><span>🔍</span><input placeholder="Tìm tên file design…" value={q} onChange={(e) => {
                  setQ(e.target.value)
                  setFound([])
                  setSearching(false)
                }} /></div>
                <select className="days" value={days} onChange={(e) => {
                  setLoading('Đang đọc sheet và thư mục design…')
                  setDays(+e.target.value)
                }}>
                  {[2, 4, 7, 14, 30].map((d) => <option key={d} value={d}>File trong {d} ngày</option>)}
                </select>
              </div>
              {cur && (
                <div className="picker-target">
                  {cur.mockup && <img src={cur.mockup} alt="" />}
                  <div>Đang chọn design cho <b>{cur.buyer}</b>{cur.tech && <span className={'xuong x-' + cur.tech.toLowerCase().replace(/[^a-z0-9]/g, '')}>{cur.tech}</span>} <span className="muted">· {[cur.size, cur.color].filter(Boolean).join(' · ')}</span></div>
                  <span className="grow" />
                  <button className="btn primary" disabled={!checkList.some((x) => x.row === cur.row)} onClick={() => openCheck(cur.row)}
                    title={checkList.some((x) => x.row === cur.row) ? 'Mở to mockup và design cạnh nhau' : 'Chọn design cho đơn này trước'}>🔍 So design</button>
                </div>
              )}
              {searching && <div className="muted small"><span className="spinner" /> Đang tìm trên Drive…</div>}
              {visibleFiles.length === 0 && !searching && <div className="empty-state"><div className="empty-icon">🗂️</div><b>Không thấy file design nào</b><p className="muted">Thử chọn "File trong 7 ngày" hoặc kiểm tra designer đã trả file chưa.</p></div>}
              <div className="file-grid">
                {visibleFiles.map((f) => {
                  const users = usedBy.get(f.link)
                  return (
                    <button key={f.id} className={'df' + (users ? ' used' : '')} onClick={() => choose(f)} disabled={active == null} title={f.name}>
                      <div className="df-img">{f.thumb ? <img src={f.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span>🖼️</span>}</div>
                      <div className="df-name">{isBack(f.name) && <span className="tag">MS</span>}{f.name}</div>
                      <div className="df-meta muted">{f.folder}{users && <> · ✓ {users.join(', ')}</>}</div>
                    </button>
                  )
                })}
              </div>
            </section>
          </div>
        )}

        {check !== null && checkList.length > 0 && <DesignCheck rows={checkList} start={Math.min(check, checkList.length - 1)} onClose={() => setCheck(null)} />}
        <footer className="picker-foot">
          <span className="muted small">Chỉ ghi vào cột <b>Design MT</b> (S) và <b>Design MS</b> (T) của các dòng đã chọn — không đụng cột khác.</span>
          <span className="grow" />
          <button className="btn ghost" onClick={onClose}>Huỷ</button>
          <button className="btn primary" disabled={!count || saving} onClick={save}>{saving ? 'Đang lưu…' : `Lưu ${count} đơn vào sheet`}</button>
        </footer>
      </div>
    </div>
  )
}

function Slot({ label, v }: { label: string; v?: { link: string; thumb?: string; name: string } }) {
  return (
    <a className={'slot' + (v ? ' filled' : '')} href={v?.link} target="_blank" onClick={(e) => e.stopPropagation()} title={v?.name || `Chưa có ${label}`}>
      {v?.thumb ? <img src={v.thumb} alt="" referrerPolicy="no-referrer" /> : <span>{v ? '✓' : label}</span>}
      <i>{label}</i>
    </a>
  )
}
