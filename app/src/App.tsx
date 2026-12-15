import { mergeMessage } from './sheetBundles'
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CatalogEntry, LabelResult, PoshOrder, Row, Settings } from './types'
import { catalogKey, loadCatalog, loadSettings, saveCatalogEntry, deleteCatalogEntry, saveSettings, storageLabel, DEFAULT_SETTINGS, loadColors, saveColors, resetColors, readFlashPod } from './storage'
import { processLabel } from './label'
import { buildRow, expandOrder, orderGroups, mergeBundleCell, bundleTotal, editBundle, type SharedField, missing, prepareWrite, toCSV, toTSV, applySignals, sidesPatch, ZIP_TYPE } from './rows'
import { chartFor, setChart, chartFromFlashPod, DEFAULT_CHART, type ColorChart } from './colors'
import ColorsView from './ColorsView'
import { CAT_FIELDS } from './catalogFields'
import { CatalogView } from './CatalogView'
import { SettingsView } from './SettingsView'
import { NameModal, Steps, Stat, GoogleIcon } from './FulfillUI'
import { filesFromDrop, download, labelName } from './files'
import { useOrderDetection } from './useOrderDetection'
import { loadRows, saveRows } from './persist'
import { googleConfigured, preloadGoogle, signIn, isSignedIn, ensureDayFolder, uploadPdf, readSheetState, isDuplicate, writeRows, retryBundle } from './google'
import { readDesignHistory, listingIdOf, type DesignPair } from './designs'
import DesignPicker from './DesignPicker'
import DesignCheck from './DesignCheck'
import { rowToCheck } from './designCheckItem'
import './App.css'

type Tab = 'fulfill' | 'catalog' | 'colors' | 'settings'
type Toast = { id: number; text: string; kind: 'ok' | 'bad' | 'info' }
type Ask = { title: string; body: React.ReactNode; ok: string; resolve: (v: boolean) => void }

export default function App() {
  const [tab, setTab] = useState<Tab>('fulfill')
  const [check, setCheck] = useState<number | null>(null) // khung so design: chỉ số dòng đang xem
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS)
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [catalog, setCatalog] = useState<Record<string, CatalogEntry>>({})
  const [rows, setRows] = useState<Row[]>([])
  const rowsRef = useRef<Row[]>([])
  useLayoutEffect(() => {
    settingsRef.current = settings
    rowsRef.current = rows
  }, [settings, rows])
  const [busy, setBusy] = useState('')
  const [log, setLog] = useState<string[]>([])
  const [drag, setDrag] = useState(false)
  const [signedIn, setSignedIn] = useState(isSignedIn())
  const [colorChart, setColorChart] = useState<ColorChart>(DEFAULT_CHART)
  const applyChart = (c: ColorChart) => { setChart(c); setColorChart(c) }
  const [toasts, setToasts] = useState<Toast[]>([])
  const [ask, setAsk] = useState<Ask | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  // Tên người dùng (cột Seller) — riêng từng máy, không dùng chung
  const [me, setMe] = useState<string>(() => { try { return localStorage.getItem('pf:me') || '' } catch { return '' } })
  const [askName, setAskName] = useState(!me)
  const [picker, setPicker] = useState(false)
  // Design của đơn cũ: mã listing → link Design MT/MS mới nhất trong sheet
  const history = useRef<Map<string, DesignPair> | null>(null)
  const withHistory = (r: Row, map = history.current): Row => {
    if (!map || r.done) return r
    const h = map.get(listingIdOf(r.order.image))
    if (!h) return r
    let out = r
    if (!r.designMT && h.mt) out = { ...out, designMT: h.mt, designMS: r.designMS || h.ms, designFrom: h.row }
    // tay áo + variant của đơn cũ cùng mẫu: chỉ điền ô đang trống
    const extra: Partial<Row> = {}
    if (!r.sleeveL && h.sleeveL) extra.sleeveL = h.sleeveL
    if (!r.sleeveR && h.sleeveR) extra.sleeveR = h.sleeveR
    if (!r.variant && h.variant) extra.variant = h.variant
    if (Object.keys(extra).length) out = { ...out, ...extra, extraFrom: h.extraRow }
    // đơn cũ cùng mẫu đã ghi 2 mặt → đơn này cũng 2 mặt; ảnh mặt sau riêng (khác Mockup MT cũ) thì dùng lại
    const back = h.mockMS && h.mockMS !== h.mockMT ? h.mockMS : ''
    if (h.two) out = applySignals(out, { twoSided: true, src: 'sheet', backImage: back }, settingsRef.current.costs)
    return out
  }
  const saveMe = (name: string) => {
    const n = name.trim()
    if (!n) return
    setMe(n)
    try { localStorage.setItem('pf:me', n) } catch { /* bỏ qua */ }
    setAskName(false)
    toast(`Xin chào ${n}! Đơn bạn ghi sẽ có Seller = ${n}`, 'ok')
  }

  const toast = (text: string, kind: Toast['kind'] = 'info') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, text, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500)
  }
  const addLog = (m: string) => {
    setLog((l) => [`${new Date().toLocaleTimeString('vi-VN')}  ${m}`, ...l].slice(0, 200))
    if (m.startsWith('⚠')) toast(m.replace(/^⚠\s*/, ''), 'bad')
    else if (m.startsWith('✅')) toast(m.replace(/^✅\s*/, ''), 'ok')
  }
  const confirmBox = (title: string, body: React.ReactNode, ok = 'Đồng ý') =>
    new Promise<boolean>((resolve) => setAsk({ title, body, ok, resolve }))

  const reloadData = () =>
    Promise.all([loadSettings(), loadCatalog(), loadColors().then(applyChart).catch(() => {})]).then(([s, c]) => {
      setSettings(s)
      setCatalog(c)
      // điền catalog vào các đơn đang mở (chỉ ô còn trống)
      setRows((rs) => rs.map((r) => {
        const e = c[catalogKey(r.order.title)]
        if (!e || r.done) return r
        const patch: Partial<Row> = {}
        for (const f of CAT_FIELDS) if (!r[f] && e[f]) (patch as any)[f] = e[f]
        // màu đã nhớ trong catalog thắng màu tự đoán (trừ khi người dùng đã tự sửa)
        if (e.color && r.colorSrc !== 'tay' && r.colorSrc !== 'catalog') { patch.color = e.color; patch.colorSrc = 'catalog'; patch.colorHint = '' }
        return { ...r, ...patch }
      }))
      return c
    })

  // Danh sách đơn được lưu trong trình duyệt (IndexedDB): tải lại trang / đóng tab vẫn còn, tới khi bấm "Xoá danh sách"
  const restoreHistory = useEffectEvent(loadHistory)
  const restored = useRef(false)
  useEffect(() => {
    preloadGoogle()
    loadRows()
      .then((saved) => {
        if (saved?.length) {
          setRows((rs) => (rs.length ? rs : saved))
          addLog(`Mở lại ${saved.length} dòng đơn đã lưu trên máy này`)
        }
      })
      .catch(() => {})
      .finally(() => { restored.current = true })
    reloadData().catch((e) => addLog('⚠ ' + e.message))
    // còn phiên Google (lưu trên máy) → nạp luôn lịch sử design, không cần bấm Kết nối lại
    if (isSignedIn()) restoreHistory().catch(() => {})
  }, [])
  useEffect(() => {
    if (!restored.current) return
    const t = setTimeout(() => saveRows(rows).catch(() => {}), 400)
    return () => clearTimeout(t)
  }, [rows])

  useOrderDetection(rows, setRows, rowsRef, settingsRef, addLog)

  async function loadHistory() {
    const map = await readDesignHistory(settings)
    history.current = map
    setRows((rs) => rs.map((r) => withHistory(r, map)))
    return map
  }

  async function login() {
    try {
      await signIn()
      setSignedIn(isSignedIn())
      const c = await reloadData()
      const h = await loadHistory()
      addLog(`✅ Đã kết nối Google · nhớ design của ${h.size} mẫu đã bán`)
      void c
    } catch (e) {
      addLog('⚠ ' + (e as Error).message)
    }
  }

  async function ingest(files: File[]) {
    const jsons = files.filter((f) => f.name.toLowerCase().endsWith('.json'))
    const pdfs = files.filter((f) => f.name.toLowerCase().endsWith('.pdf'))
    if (!jsons.length && !pdfs.length) return addLog('⚠ Không thấy file đơn (.json) hay label (.pdf) nào trong thứ vừa thả')
    const orders: PoshOrder[] = []
    for (const j of jsons) {
      try {
        const data = JSON.parse(await j.text())
        orders.push(...(Array.isArray(data) ? data : data.orders || []))
        // extension < 0.1.3 có lỗi đọc nhầm buyer (vd "Problems") → nhắc kiểm tra
        const v = String(data?.extVersion || '0').split('.').map(Number)
        if ((v[0] || 0) * 10000 + (v[1] || 0) * 100 + (v[2] || 0) < 103)
          addLog(`⚠ ${j.name} tạo từ extension bản cũ — kiểm tra kỹ tên khách trước khi ghi`)
      } catch {
        addLog(`⚠ ${j.name}: không đọc được file đơn`)
      }
    }
    // đơn extension KHÔNG tải được label (thường là đơn cũ đã ship hôm trước, bị quét lại) → bỏ, không đưa vào bảng
    const noLabel = orders.filter((o) => o && o.labelDownloaded === false)
    if (noLabel.length) {
      addLog(`Bỏ qua ${noLabel.length} đơn chưa tải label trong orders.json: ${noLabel.map((o) => '@' + o.buyer).join(', ')}`)
      orders.splice(0, orders.length, ...orders.filter((o) => !(o && o.labelDownloaded === false)))
    }
    const byId = new Map<string, Row>(rows.map((r) => [r.key, r]))
    for (const o of orders.flatMap((x) => (x && x.orderId ? expandOrder(x) : []))) {
      if (!o.orderId) continue
      const prev = byId.get(o.orderId)
      const row = buildRow(o, catalog, settings)
      byId.set(o.orderId, prev ? { ...row, label: prev.label, tracking: prev.tracking || row.tracking } : row)
    }
    setRows(Array.from(byId.values()))
    if (orders.length) {
      const bundles = orders.filter((o) => (o.items?.length || 0) > 1)
      addLog(`Đã nạp ${orders.length} đơn` + (bundles.length ? ` (${bundles.length} đơn bundle → tách thành ${bundles.reduce((s, o) => s + (o.items?.length || 0), 0)} dòng, dùng chung label)` : ''))
    }
    if (history.current) setRows((rs) => rs.map((r) => withHistory(r)))

    let i = 0
    for (const f of pdfs) {
      setBusy(`Đang đọc label ${++i}/${pdfs.length}`)
      try {
        const lab: LabelResult = await processLabel(f)
        const key = lab.orderId || f.name
        setRows((rs) => {
          // đơn bundle: mọi dòng có cùng mã đơn gốc dùng chung label này
          const hit = (r: Row) => r.key === key || r.order.baseId === key
          if (rs.some(hit)) return rs.map((r) => (hit(r) ? { ...r, label: lab, tracking: lab.tracking || r.tracking } : r))
          // label không có trong orders.json → tạo dòng trống để nhập tay
          const empty = buildRow({ orderId: key, shop: '', buyer: '', title: '', size: '' }, catalog, settings)
          return [...rs, { ...empty, label: lab, tracking: lab.tracking }]
        })
        addLog(`${f.name}: ${lab.tracking || 'chưa có tracking'}${lab.review ? ' — ' + lab.review : ''}`)
      } catch (e) {
        addLog(`⚠ ${f.name}: ${(e as Error).message}`)
      }
    }
    setBusy('')
    if (pdfs.length) toast(`Đã đọc xong ${pdfs.length} label`, 'ok')
  }

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  // Ghi nhớ catalog theo tên listing khi rời ô
  function remember(r: Row) {
    if (!r.order.title) return
    const k = catalogKey(r.order.title)
    const entry: CatalogEntry = { color: r.color, type: r.type, tech: r.tech, designMT: r.designMT, designMS: r.designMS, mockupMS: r.mockupMS, sleeveL: r.sleeveL, sleeveR: r.sleeveR, variant: r.variant }
    const prev = catalog[k]
    if (prev && CAT_FIELDS.every((f) => prev[f] === entry[f])) return
    setCatalog({ ...catalog, [k]: entry })
    saveCatalogEntry(k, entry).then(setCatalog).catch((e) => addLog('⚠ Lưu catalog: ' + e.message))
  }

  const active = rows.filter((r) => !r.done)
  const ready = useMemo(() => active.filter((r) => missing(r, settings).length === 0), [active, settings])
  const doneCount = rows.length - active.length
  const out: Settings = { ...settings, seller: me || settings.seller }
  const step = !rows.length ? 1 : active.length ? 2 : 3

  async function pushGoogle() {
    if (!ready.length) return
    if (!me) return setAskName(true)
    try {
      setBusy('Đang kết nối Google…')
      await signIn()
      setSignedIn(true)
      setBusy('Đang đọc sheet…')
      if (!history.current) await loadHistory()
      const state = await readSheetState(settings)
      const todo0: Row[] = []
      for (const r0 of ready) {
        const r = withHistory(r0)
        const dup = isDuplicate(r, state)
        if (dup) { addLog(`Bỏ qua ${r.buyer}: ${dup}`); update(r.key, { skipped: `Đã có trong sheet (${dup})` }) }
        else todo0.push(r)
      }
      // bundle: ghi liền các áo, tổng tiền ở dòng đầu, gộp ô; áo nào còn thiếu thông tin thì giữ cả đơn lại
      const { rows: todo, held, merges } = prepareWrite(todo0)
      for (const b of new Set(held.map((r) => r.buyer))) addLog(`Chưa ghi bundle của ${b}: còn áo thiếu thông tin — điền đủ mọi áo rồi ghi lại`)
      setBusy('')
      if (!todo.length) return toast(held.length ? 'Bundle còn áo thiếu thông tin — điền đủ rồi ghi lại' : 'Các đơn này đều đã có trong sheet, không cần ghi nữa', 'info')
      const ok = await confirmBox(
        `Ghi ${todo.length} đơn vào sheet?`,
        <>
          <p>Label sẽ được tải lên Drive và ghi vào tab <b>{settings.tabName}</b>, bắt đầu từ <b>dòng {state.nextRow}</b>, Seller = <b>{out.seller}</b>.</p>
          <ul className="confirm-list">
            {todo.map((r) => (
              <li key={r.key}><b>{r.buyer}</b><span>{r.size} · {r.color}{r.order.part ? ` · bundle ${r.order.part.i}/${r.order.part.n}` : ''}</span><code>{r.tracking}</code></li>
            ))}
          </ul>
        </>,
        `Ghi ${todo.length} đơn`,
      )
      if (!ok) return addLog('Đã huỷ ghi')
      setBusy('Đang tạo thư mục Drive hôm nay…')
      const folder = await ensureDayFolder(settings.driveParentId)
      addLog(`Thư mục Drive: ${folder.name}`)
      const withLinks: Row[] = []
      const linkOf = new Map<string, string>() // đơn bundle: tải label 1 lần cho cả đơn
      for (const r of todo) {
        setBusy(`Đang tải label lên Drive ${withLinks.length + 1}/${todo.length}…`)
        const base = r.order.baseId || r.key
        const link = r.labelLink || linkOf.get(base) || (await uploadPdf(folder.id, labelName(r), r.label!.cropped!))
        linkOf.set(base, link)
        withLinks.push({ ...r, labelLink: link })
        update(r.key, { labelLink: link })
      }
      setBusy('Đang ghi sheet…')
      const { failures, simulated } = await writeRows(out, state.nextRow, withLinks, merges)
      withLinks.forEach((r, i) => update(r.key, {
        done: true, skipped: undefined, sheetRow: state.nextRow + i, labelLink: r.labelLink,
        bundleMerged: r.order.part?.i === 1 ? (simulated.has(state.nextRow + i) ? 'simulated' : !failures.has(state.nextRow + i)) : undefined,
      }))
      addLog(`✅ Đã ghi ${withLinks.length} dòng vào "${settings.tabName}" từ dòng ${state.nextRow}`)
      for (const first of simulated) addLog(`Bundle dòng ${first} đã gộp giả lập trên Sheet.`)
      for (const [first, reason] of failures) {
        addLog(`⚠ Bundle dòng ${first} đã ghi, chưa gộp ô. ${reason}`)
      }
    } catch (e) {
      addLog('⚠ ' + (e as Error).message)
    }
    setBusy('')
  }

  async function retryMerge(group: Row[]) {
    setBusy('Đang kiểm tra bundle trên Sheet…')
    try {
      const mode = await retryBundle(settings, group)
      if (mode === 'simulated') {
        update(group[0].key, { bundleMerged: 'simulated' })
        addLog('✅ Sheet chưa cho gộp thật. Đã gộp giả lập và giữ nguyên dữ liệu.')
        return
      }
      update(group[0].key, { bundleMerged: true })
      addLog(`✅ Đã gộp bundle từ dòng ${group[0].sheetRow} trên Sheet`)
    } catch (error) {
      addLog('⚠ ' + mergeMessage(error))
    } finally {
      setBusy('')
    }
  }

  async function removeRow(r: Row) {
    if (!r.done && !(await confirmBox('Xoá đơn này?', <p>Xoá <b>@{r.buyer || r.key}</b>{r.order.title ? <> – {r.order.title.slice(0, 60)}</> : null} khỏi danh sách (không ảnh hưởng sheet).</p>, 'Xoá'))) return
    setRows((rs) => rs.filter((x) => x.key !== r.key))
  }

  async function clearList() {
    if (active.length && !(await confirmBox('Xoá danh sách?', <p>Còn <b>{active.length} đơn chưa ghi</b>. Xoá khỏi màn hình này (không ảnh hưởng sheet).</p>, 'Xoá'))) return
    setRows([])
  }

  return (
    <div className="app">
      {Object.keys(colorChart.colors).map((t) => (
        <datalist key={t} id={'chart-' + t}>{chartFor(t).map((c) => <option key={c.code} value={c.name} />)}</datalist>
      ))}
      <header className="topbar">
        <div className="brand">
          <img className="logo" src="/logo.svg" alt="Posh Fulfill" />
          <div>
            <div className="brand-name">Posh Fulfill</div>
            <div className="brand-sub">NFG</div>
          </div>
        </div>
        <nav className="tabs">
          {(['fulfill', 'catalog', 'colors', 'settings'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {t === 'fulfill' ? 'Fulfill' : t === 'catalog' ? <>Mẫu đã nhớ <span className="count">{Object.keys(catalog).length}</span></> : t === 'colors' ? '🎨 Bảng màu' : 'Cài đặt'}
            </button>
          ))}
        </nav>
        <div className="top-right">
          <ThemeToggle />
          <button className="chip me" onClick={() => setAskName(true)} title="Bấm để đổi tên">👤 {me || 'Chưa đặt tên'}</button>
          {signedIn ? (
            <span className="chip ok" title={storageLabel()}><span className="dot" />Đã kết nối Google</span>
          ) : (
            googleConfigured && <button className="btn soft" onClick={login}><GoogleIcon /> Kết nối Google</button>
          )}
          <a className="btn text logout" href="/__logout">Đăng xuất</a>
        </div>
      </header>

      {tab === 'fulfill' && (
        <main className="page">
          <div className="page-top">
            <Steps step={step} />
            <button className="btn soft" onClick={async () => {
              if (!me) return setAskName(true)
              try { await signIn(); setSignedIn(true); setPicker(true) } catch (e) { addLog('⚠ ' + (e as Error).message) }
            }} disabled={!googleConfigured}>🎨 Điền design còn thiếu</button>
          </div>

          <label
            className={'dropzone' + (drag ? ' drag' : '') + (rows.length ? ' compact' : '')}
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={async (e) => { e.preventDefault(); setDrag(false); ingest(await filesFromDrop(e.dataTransfer)) }}
          >
            <input ref={fileInput} type="file" multiple accept=".pdf,.json" hidden onChange={(e) => { if (e.target.files) ingest(Array.from(e.target.files)); e.target.value = '' }} />
            <div className="drop-icon">📂</div>
            <div>
              <div className="drop-title">{rows.length ? 'Thả thêm thư mục đơn' : 'Kéo thư mục ngày vào đây'}</div>
              <div className="drop-sub">Mở <b>Documents → Fullfill</b>, kéo thư mục ngày (vd <code>26-11-2026</code>) thả vào ô này · hoặc <u>bấm để chọn file</u></div>
            </div>
          </label>

          {busy && <div className="busy"><span className="spinner" />{busy}</div>}

          {rows.length > 0 && (
            <>
              <div className="stats">
                <Stat label="Tổng đơn" value={rows.length} />
                <Stat label="Sẵn sàng ghi" value={ready.length} tone="ok" />
                <Stat label="Còn thiếu thông tin" value={active.length - ready.length} tone={active.length - ready.length ? 'warn' : undefined} />
                <Stat label="Đã ghi vào sheet" value={doneCount} tone="done" />
              </div>

              <div className="actionbar">
                <button className="btn primary big" onClick={pushGoogle} disabled={!googleConfigured || !ready.length || !!busy}>
                  ⬆ Ghi {ready.length || ''} đơn vào Sheet
                </button>
                {active.length > ready.length && <span className="hint">Điền các ô <span className="need-dot" /> đỏ để ghi nốt {active.length - ready.length} đơn</span>}
                <span className="grow" />
                <button className="btn ghost" onClick={() => ready.forEach((r, i) => setTimeout(() => download(labelName(r), r.label!.cropped! as BlobPart, 'application/pdf'), i * 300))} disabled={!ready.length}>🖨 Tải label</button>
                <button className="btn ghost" onClick={() => { navigator.clipboard.writeText(toTSV(ready, out)); toast(`Đã copy ${ready.length} dòng — dán vào cột B`, 'ok') }} disabled={!ready.length}>📋 Copy</button>
                <button className="btn ghost" onClick={() => download(`fulfill_${Date.now()}.csv`, toCSV(ready, out), 'text/csv')} disabled={!ready.length}>⬇ CSV</button>
                <button className="btn text" onClick={clearList}>Xoá danh sách</button>
              </div>

              <div className="card table-card">
                <div className="table-wrap">
                  <table className="orders">
                    <thead>
                      <tr>
                        <th className="sticky">Đơn hàng</th><th>Trạng thái</th><th>Size</th><th>Màu</th><th>Earning</th><th>Cost</th><th>Loại</th><th>CN in</th>
                        <th>Design MT</th><th>Design MS</th><th>Mockup MS</th><th>Sleeve Left</th><th>Sleeve Right</th><th>Variant</th><th>Ghi chú</th><th>Tracking</th><th />
                      </tr>
                    </thead>
                    <tbody>
                      {orderGroups(rows).flatMap(group => group.map((r, index) => {
                        const bundle = group.length > 1 && group.every(x => x.done === r.done)
                        const same = (field: keyof Row) => bundle && group.every(x => x[field] === r[field])
                        const sharedOrder = same('buyer') && same('shop') && same('date')
                        const edit = (field: SharedField, value: string) =>
                          setRows(rs => editBundle(rs, group, field, value))
                        const miss = missing(r, settings)
                        const cell = (f: keyof Row, w = 80, required = false, ph = '') => {
                          const merged = mergeBundleCell(group, f)
                          if (merged && index > 0) return null
                          const value = merged && (f === 'earning' || f === 'cost') ? bundleTotal(group, f) : String(r[f] ?? '')
                          return (
                            <td rowSpan={merged ? group.length : 1} className={merged ? 'bundle-cell' : undefined}>
                              <input
                                style={{ width: w }}
                                className={'cell' + (required && !value ? ' need' : '')}
                                value={value}
                                placeholder={ph}
                                disabled={r.done}
                                list={f === 'color' ? 'chart-' + (colorChart.colors[r.type] ? r.type : 'Classic T-Shirt') : undefined}
                                title={f === 'color' && r.colorSrc ? `Màu lấy theo ${r.colorSrc}${r.colorHint ? ': ' + r.colorHint : ''}` : undefined}
                                onChange={(e) => merged && (f === 'earning' || f === 'tracking') ? edit(f, e.target.value) : update(r.key, {
                                  [f]: e.target.value,
                                  ...(f === 'color' ? { colorSrc: 'tay', colorHint: '' } : {}),
                                  ...(f === 'type' ? { typeSrc: 'tay' } : {}),
                                  ...(f === 'mockupMS' ? { sides: e.target.value ? 2 : 1, sidesSrc: 'tay' } : {}),
                                } as Partial<Row>)}
                                onBlur={() => remember(rows.find((x) => x.key === r.key)!)}
                              />
                            </td>
                          )
                        }
                        return (
                          <tr key={r.key} className={r.done ? 'is-done' : ''}>
                            <td className="sticky">
                              <div className="order">
                                <div className="thumbs">
                                  {r.order.image ? <img className="prod" src={r.order.image} alt="" /> : <div className="prod empty">👕</div>}
                                  {(!same('labelLink') || index === 0) && r.label?.preview && <img className="lbl" src={r.label.preview} alt="label" title={r.label.fileName} />}
                                </div>
                                <div className="order-info">
                                  {bundle && <span className="tag bundle-tag">Bundle {r.order.part?.i}/{r.order.part?.n}</span>}
                                  {(!sharedOrder || index === 0) && <>
                                    <input placeholder="Tên khách" className={'cell buyer' + (r.buyer ? '' : ' need')} value={r.buyer} disabled={r.done} onChange={(e) => sharedOrder ? edit('buyer', e.target.value) : update(r.key, { buyer: e.target.value })} />
                                    <div className="meta">
                                      {r.shop ? <span className="tag">{settings.accMap[r.shop] ?? '?'}</span> : null}
                                      {r.shop ? <span>{r.shop}</span> : <input placeholder="shop" className="cell need" style={{ width: 110 }} value={r.shop} onChange={(e) => sharedOrder ? edit('shop', e.target.value) : update(r.key, { shop: e.target.value })} />}
                                      <span>· {r.date.split('-').reverse().slice(0, 2).join('/')}</span>
                                    </div>
                                  </>}
                                  <div className="title" title={r.order.title}>{r.order.title || <i>{r.key}</i>}</div>
                                </div>
                              </div>
                            </td>
                            <td>
                              {r.done ? (
                                <span className="badge done">✓ Dòng {r.sheetRow}{r.labelLink && (!same('labelLink') || index === 0) && <> · <a href={r.labelLink} target="_blank">label</a></>}</span>
                              ) : r.skipped ? (
                                <span className="badge bad" title={r.skipped}>Đã có trong sheet</span>
                              ) : miss.length ? (
                                <span className="badge warn" title={'Thiếu: ' + miss.join(', ')}>Thiếu {miss.join(', ')}</span>
                              ) : (
                                <span className="badge ok">Sẵn sàng</span>
                              )}
                              {bundle && index === 0 && r.done && r.bundleMerged !== true && group.length === r.order.part?.n && (
                                <div>
                                  {r.bundleMerged === 'simulated' && <div className="sub-ok">Đã gộp giả lập</div>}
                                  {r.bundleMerged === false && <div className="sub-warn">Đã ghi, chưa gộp ô trên Sheet</div>}
                                  <button className="btn ghost small-btn" disabled={!!busy}
                                    title="Đóng chế độ xem bộ lọc đã sắp xếp trước khi thử lại. Không ghi thêm dòng."
                                    onClick={() => retryMerge(group)}>{r.bundleMerged === 'simulated' ? 'Thử gộp thật' : 'Gộp lại trên Sheet'}</button>
                                </div>
                              )}
                              {r.label?.review && !r.done && <div className="sub-warn" title={r.label.review}>⚠ Xem lại label</div>}
                              {!r.done && r.order.image && (
                                <div className="sides-row">
                                  <button
                                    className={'chip-sides' + (r.sides === 2 ? ' two' : '')}
                                    title={(r.sides === 2 ? `2 mặt — Mockup MS ${r.mockupMS === r.mockupMT ? '= Mockup MT (2 mặt chung 1 hình)' : r.mockupMS === r.backPic ? 'là ảnh kế tiếp trong listing (mặt sau)' : 'là ảnh mặt sau riêng'}` : '1 mặt') + (r.sidesSrc ? ` · nhận theo ${r.sidesSrc}` : '') + ' · bấm để đổi'}
                                    onClick={() => update(r.key, sidesPatch(r, r.sides === 2 ? 1 : 2, 'tay'))}
                                  >{r.sides === 2 ? '◧ 2 mặt' : '▢ 1 mặt'}</button>
                                  {r.type === ZIP_TYPE && <span className="chip-zip" title={`Hoodie zip${r.typeSrc ? ' · nhận theo ' + r.typeSrc : ''}`}>🤐 Zip</span>}
                                </div>
                              )}
                              {!r.done && r.sides === 2 && r.twoUpImg === false && !r.backPic && r.mockupMS === r.mockupMT && r.sidesSrc !== 'tay' && (
                                <div className="sub-warn" title="Listing là áo 2 mặt nhưng ảnh mockup chỉ thấy 1 áo — Mockup MS đang tạm = Mockup MT, dán ảnh mặt sau nếu có">⚠ Ảnh 1 áo — xem Mockup MS</div>
                              )}
                              {(r.designMT || r.designMS) && <button className="btn ghost small-btn dc-row-btn" title="Mở to mockup và design cạnh nhau" onClick={() => setCheck(rows.indexOf(r))}>🔍 So design</button>}
                              {r.designFrom && !r.done && <div className="sub-ok" title="Lấy link Design MT/MS từ đơn cũ cùng mẫu">🎨 Design từ đơn cũ (dòng {r.designFrom})</div>}
                              {r.extraFrom && !r.done && <div className="sub-ok" title="Lấy Sleeve Left/Right, Variant từ đơn cũ cùng mẫu">💪 Tay áo/Variant từ đơn cũ (dòng {r.extraFrom})</div>}
                            </td>
                            {cell('size', 48, true)}
                            {cell('color', 100, true, 'vd Black')}
                            {cell('earning', 74, !r.order.part || r.order.part.i === 1)}
                            {cell('cost', 56)}
                            {cell('type', 130)}
                            {cell('tech', 56)}
                            {cell('designMT', 130, false, 'link')}
                            {cell('designMS', 130, false, 'link')}
                            {cell('mockupMS', 130, false, 'link')}
                            {cell('sleeveL', 130, false, 'link')}
                            {cell('sleeveR', 130, false, 'link')}
                            {cell('variant', 70)}
                            {cell('note', 110)}
                            {cell('tracking', 190, true)}
                            <td><button className="btn text danger" title="Xoá dòng này khỏi danh sách" disabled={!!busy} onClick={() => removeRow(r)}>✕</button></td>
                          </tr>
                        )
                      }))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {!rows.length && !busy && (
            <div className="howto">
              <div className="howto-item"><span>1</span><div><b>Lấy đơn trong SunBrowser</b><p>Poshmark → Seller Hub → Sales → khung Posh Fulfill → Quét đơn → Tải label.</p></div></div>
              <div className="howto-item"><span>2</span><div><b>Kéo thư mục ngày vào ô trên</b><p>Máy tự đọc label, tracking và điền thông tin đơn.</p></div></div>
              <div className="howto-item"><span>3</span><div><b>Bấm "Ghi vào Sheet"</b><p>Label lên Drive, đơn vào tab Team. Xong!</p></div></div>
            </div>
          )}

          {log.length > 0 && (
            <details className="card log">
              <summary>Nhật ký hoạt động <span className="count">{log.length}</span></summary>
              <pre>{log.join('\n')}</pre>
            </details>
          )}
        </main>
      )}

      {tab === 'catalog' && <CatalogView
          catalog={catalog}
          onEdit={(k, e) => { setCatalog({ ...catalog, [k]: e }); saveCatalogEntry(k, e).then(setCatalog).catch((x) => addLog('⚠ ' + x.message)) }}
          onDelete={async (k) => {
            if (await confirmBox('Xoá mẫu này?', <p>Xoá <b>{k}</b> khỏi danh sách mẫu đã nhớ.</p>, 'Xoá'))
              deleteCatalogEntry(k).then(setCatalog).catch((x) => addLog('⚠ ' + x.message))
          }}
        />}
      {tab === 'colors' && <ColorsView
          chart={colorChart}
          canSync={signedIn}
          storage={storageLabel()}
          onSave={async (c) => {
            applyChart(c)
            try { await saveColors(c); toast('Đã lưu bảng màu', 'ok') } catch (e) { addLog('⚠ Lưu bảng màu: ' + (e as Error).message) }
          }}
          onSync={async () => {
            try {
              const rows = await readFlashPod()
              const c = chartFromFlashPod(rows, colorChart)
              const n = Object.values(c.colors).reduce((s, l) => s + l.length, 0)
              if (!n) { addLog('⚠ Sheet FlashPOD không có dòng màu nào'); return null }
              addLog(`Đọc được ${n} màu / ${Object.keys(c.colors).length} loại áo từ FlashPOD — xem lại rồi bấm Lưu bảng màu`)
              return { styles: { ...colorChart.styles, ...c.styles }, colors: { ...colorChart.colors, ...c.colors } }
            } catch (e) { addLog('⚠ Đọc FlashPOD: ' + (e as Error).message); return null }
          }}
          onReset={async () => { const c = resetColors(); applyChart(c); await saveColors(c).catch((e) => addLog('⚠ ' + e.message)); toast('Đã khôi phục bảng màu mặc định', 'ok') }}
        />}
      {tab === 'settings' && <SettingsView key={JSON.stringify(settings)} settings={settings} onSave={(s) => { setSettings(s); saveSettings(s).then(() => toast('Đã lưu cài đặt', 'ok')).catch((e) => addLog('⚠ ' + e.message)) }} />}

      {ask && (
        <div className="modal-bg" onClick={() => { ask.resolve(false); setAsk(null) }}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{ask.title}</h3>
            <div className="modal-body">{ask.body}</div>
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => { ask.resolve(false); setAsk(null) }}>Huỷ</button>
              <button className="btn primary" autoFocus onClick={() => { ask.resolve(true); setAsk(null) }}>{ask.ok}</button>
            </div>
          </div>
        </div>
      )}

      {check !== null && <DesignCheck rows={rows.map(rowToCheck)} start={check} onClose={() => setCheck(null)} />}
      {picker && <DesignPicker settings={settings} me={me} onClose={() => setPicker(false)} onDone={(n) => { setPicker(false); addLog(`✅ Đã điền design cho ${n} đơn trong sheet`) }} onError={(m) => addLog('⚠ ' + m)} />}
      {askName && <NameModal current={me} onSave={saveMe} onClose={me ? () => setAskName(false) : undefined} />}

      <div className="toasts">
        {toasts.map((t) => <div key={t.id} className={'toast ' + t.kind}><span className="t-ico">{t.kind === 'ok' ? '✓' : t.kind === 'bad' ? '!' : 'i'}</span><span>{t.text}</span></div>)}
      </div>
    </div>
  )
}


function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  function toggle() {
    const theme = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('pf:theme', theme) } catch { /* Vẫn đổi được màu trong phiên này. */ }
    setDark(!dark)
  }
  return (
    <button className="chip theme-toggle" type="button" onClick={toggle}
      aria-label="Chế độ tối" aria-pressed={dark} title={dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}>
      {dark ? '☀ Sáng' : '☾ Tối'}
    </button>
  )
}
