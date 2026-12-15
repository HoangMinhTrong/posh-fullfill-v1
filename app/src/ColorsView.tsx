// Tab "Bảng màu": xem ô màu theo loại áo, so màu (hex / ảnh), sửa / thêm / xoá màu và loại áo,
// cập nhật lại từ sheet FlashPOD. Lưu ở tab PF_Colors của file dữ liệu app (dùng chung cả team).
import { useEffect, useMemo, useState } from 'react'
import { colorDistance, hexToRgb, rgbToHex, type ChartColor, type ColorChart } from './colors'
import { imageFabric, fileFabric } from './fabric'

const HEX = /^#?[0-9a-f]{6}$/i
const normHex = (h: string) => '#' + h.replace('#', '').toUpperCase()
// chữ đen hay trắng trên ô màu
const ink = (hex: string) => { const [r, g, b] = hexToRgb(hex); return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#1a1a1a' : '#fff' }

export default function ColorsView({ chart, canSync, storage, onSave, onSync, onReset }: {
  chart: ColorChart
  canSync: boolean
  storage: string
  onSave: (c: ColorChart) => Promise<void>
  onSync: () => Promise<ColorChart | null>
  onReset: () => Promise<void>
}) {
  const [draft, setDraft] = useState<ColorChart>(chart)
  const [type, setType] = useState(Object.keys(chart.colors)[0] || '')
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState(false)
  const [busy, setBusy] = useState('')
  const [probe, setProbe] = useState<{ rgb: number[]; from: string } | null>(null)
  const [hexIn, setHexIn] = useState('')
  const [urlIn, setUrlIn] = useState('')
  const [newColor, setNewColor] = useState({ name: '', hex: '#888888' })
  const dirty = JSON.stringify(draft) !== JSON.stringify(chart)
  useEffect(() => { if (!dirty) setDraft(chart) }, [chart]) // eslint-disable-line
  const types = Object.keys(draft.colors)
  useEffect(() => { if (!draft.colors[type] && types.length) setType(types[0]) }, [draft]) // eslint-disable-line

  const list = useMemo(() => draft.colors[type] ?? [], [draft.colors, type])
  const shown = list.filter((c) => (c.name + ' ' + c.code + ' ' + c.hex).toLowerCase().includes(q.toLowerCase()))
  const ranked = useMemo(() => probe
    ? [...list].map((c) => ({ c, d: colorDistance(probe.rgb, hexToRgb(c.hex)) })).sort((a, b) => a.d - b.d).slice(0, 6)
    : [], [probe, list])

  const setList = (l: ChartColor[]) => setDraft({ ...draft, colors: { ...draft.colors, [type]: l } })
  const patch = (i: number, p: Partial<ChartColor>) => setList(list.map((c, j) => (j === i ? { ...c, ...p } : c)))

  async function measureUrl() {
    if (!urlIn.trim()) return
    setBusy('Đang đo màu ảnh…')
    const f = await imageFabric(urlIn.trim())
    setBusy('')
    if (f) setProbe({ rgb: f, from: 'ảnh (link)' })
    else alert('Không đọc được ảnh. Dùng link ảnh Poshmark (di2ponv0v5otw.cloudfront.net/posts/…) hoặc tải ảnh lên.')
  }
  async function measureFile(file?: File) {
    if (!file) return
    setBusy('Đang đo màu ảnh…')
    const f = await fileFabric(file).catch(() => null)
    setBusy('')
    if (f) setProbe({ rgb: f, from: 'ảnh ' + file.name })
  }
  function addColor() {
    const name = newColor.name.trim()
    if (!name || !HEX.test(newColor.hex)) return
    setList([...list, { name, hex: normHex(newColor.hex), code: name.toUpperCase().replace(/\s+/g, '') }])
    setNewColor({ name: '', hex: '#888888' })
  }
  function addType() {
    const name = prompt('Tên loại áo mới (vd "Comfort color Sweatshirt", "Bella Canvas Tee"):')?.trim()
    if (!name || draft.colors[name]) return
    const style = prompt('Mã phôi (vd C1566, B3001) — có thể để trống:')?.trim() || ''
    setDraft({ styles: { ...draft.styles, [name]: style }, colors: { ...draft.colors, [name]: [] } })
    setType(name)
    setEdit(true)
  }
  function removeType() {
    if (!confirm(`Xoá cả loại áo "${type}" (${list.length} màu) khỏi bảng màu?`)) return
    const { [type]: _a, ...colors } = draft.colors
    const { [type]: _b, ...styles } = draft.styles
    void _a; void _b
    setDraft({ styles, colors })
  }
  async function save() {
    setBusy('Đang lưu bảng màu…')
    try { await onSave(draft); setEdit(false) } finally { setBusy('') }
  }
  async function sync() {
    setBusy('Đang đọc sheet FlashPOD…')
    try { const c = await onSync(); if (c) { setDraft(c); setEdit(true) } } finally { setBusy('') }
  }

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h2>Bảng màu</h2>
          <p className="muted">Màu phôi theo từng loại áo — dùng để tự chọn màu khi fulfill. Lưu ở: <b>{storage}</b>{storage.startsWith('Google') ? ' (tab PF_Colors, sửa tay trong sheet cũng được)' : ''}.</p>
        </div>
        <div className="search"><span>🔍</span><input placeholder="Tìm màu…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>

      <div className="color-types">
        {types.map((t) => (
          <button key={t} className={'chip type' + (t === type ? ' on' : '')} onClick={() => setType(t)}>
            {t} <span className="muted">{draft.styles[t] || ''} · {draft.colors[t].length}</span>
          </button>
        ))}
        {edit && <button className="chip type add" onClick={addType}>＋ Loại áo</button>}
      </div>

      <section className="card compare">
        <h3>So màu</h3>
        <div className="compare-row">
          <label className="pick"><input type="color" value={probe ? rgbToHex(probe.rgb).toLowerCase() : '#888888'} onChange={(e) => setProbe({ rgb: hexToRgb(e.target.value), from: 'bảng chọn màu' })} /></label>
          <input className="cell" style={{ width: 110 }} placeholder="#568B7B" value={hexIn} onChange={(e) => setHexIn(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && HEX.test(hexIn.trim()) && setProbe({ rgb: hexToRgb(normHex(hexIn.trim())), from: 'mã hex' })} />
          <button className="btn ghost" disabled={!HEX.test(hexIn.trim())} onClick={() => setProbe({ rgb: hexToRgb(normHex(hexIn.trim())), from: 'mã hex' })}>So</button>
          <span className="muted">hoặc</span>
          <input className="cell" style={{ flex: 1, minWidth: 180 }} placeholder="Link ảnh mockup Poshmark" value={urlIn} onChange={(e) => setUrlIn(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && measureUrl()} />
          <button className="btn ghost" onClick={measureUrl}>Đo ảnh</button>
          <label className="btn ghost">Tải ảnh lên<input type="file" accept="image/*" hidden onChange={(e) => measureFile(e.target.files?.[0])} /></label>
        </div>
        {busy && <p className="muted">{busy}</p>}
        {probe && (
          <div className="compare-out">
            <div className="probe" style={{ background: rgbToHex(probe.rgb), color: ink(rgbToHex(probe.rgb)) }}>
              <b>{rgbToHex(probe.rgb)}</b><small>{probe.from}</small>
            </div>
            <span className="arrow">→</span>
            {ranked.map(({ c, d }, i) => (
              <div key={c.code + i} className={'near' + (i === 0 ? ' best' : '')} title={`Độ lệch ${d.toFixed(1)}`}>
                <span className="sw" style={{ background: c.hex }} />
                <b>{c.name}</b>
                <small>{c.hex} · lệch {d.toFixed(1)}{i === 0 ? ' · giống nhất' : ''}</small>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="color-actions">
        {!edit ? (
          <button className="btn ghost" onClick={() => setEdit(true)}>✏️ Sửa bảng màu</button>
        ) : (
          <>
            <button className="btn primary" disabled={!dirty || !!busy} onClick={save}>💾 Lưu bảng màu</button>
            <button className="btn ghost" onClick={() => { setDraft(chart); setEdit(false) }}>Huỷ</button>
            <button className="btn text danger" onClick={removeType}>Xoá loại "{type}"</button>
          </>
        )}
        <span className="grow" />
        <button className="btn soft" disabled={!canSync || !!busy} title={canSync ? 'Đọc lại sheet FlashPOD Variant ID (Gildan + Comfort Color)' : 'Cần Kết nối Google'} onClick={sync}>⟳ Cập nhật từ FlashPOD</button>
        <button className="btn text" onClick={async () => { if (confirm('Khôi phục bảng màu mặc định (bản chép ngày 30-11-2026)?')) { await onReset(); setEdit(false) } }}>Khôi phục mặc định</button>
      </div>
      {dirty && <p className="note">Có thay đổi chưa lưu — bấm <b>Lưu bảng màu</b>.</p>}

      <div className="swatches">
        {shown.map((c) => {
          const i = list.indexOf(c)
          return (
            <div key={c.code + i} className="swatch card">
              <div className="sw-color" style={{ background: c.hex, color: ink(c.hex) }}>{c.hex}</div>
              {edit ? (
                <div className="sw-edit">
                  <input className="cell" value={c.name} onChange={(e) => patch(i, { name: e.target.value })} />
                  <div className="sw-hex">
                    <input type="color" value={c.hex.toLowerCase()} onChange={(e) => patch(i, { hex: normHex(e.target.value) })} />
                    <input className="cell" value={c.hex} onChange={(e) => HEX.test(e.target.value) && patch(i, { hex: normHex(e.target.value) })} />
                    <button className="btn text danger" title="Xoá màu" onClick={() => setList(list.filter((_, j) => j !== i))}>✕</button>
                  </div>
                </div>
              ) : (
                <div className="sw-info" onClick={() => navigator.clipboard?.writeText(c.name)} title="Bấm để copy tên màu">
                  <b>{c.name}</b><small>{c.code}</small>
                </div>
              )}
            </div>
          )
        })}
        {edit && (
          <div className="swatch card add">
            <div className="sw-color" style={{ background: HEX.test(newColor.hex) ? newColor.hex : '#888', color: ink(HEX.test(newColor.hex) ? newColor.hex : '#888888') }}>Màu mới</div>
            <div className="sw-edit">
              <input className="cell" placeholder="Tên màu, vd Sage Mist" value={newColor.name} onChange={(e) => setNewColor({ ...newColor, name: e.target.value })} />
              <div className="sw-hex">
                <input type="color" value={newColor.hex.toLowerCase()} onChange={(e) => setNewColor({ ...newColor, hex: e.target.value })} />
                <input className="cell" value={newColor.hex} onChange={(e) => setNewColor({ ...newColor, hex: e.target.value })} />
                <button className="btn primary" disabled={!newColor.name.trim() || !HEX.test(newColor.hex)} onClick={addColor}>Thêm</button>
              </div>
            </div>
          </div>
        )}
      </div>
      {!shown.length && !edit && <p className="muted">Không có màu nào khớp.</p>}
    </main>
  )
}
