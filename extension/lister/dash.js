// Bảng điều khiển "Hôm nay": việc cần xử lý (report-lib.js), nút chạy nhanh, lần chạy gần nhất.
// Tab "Đăng listing" và "Cài đặt" do lister.js điều khiển (giữ nguyên id phần tử).

;(() => {
  const $ = (id) => document.getElementById(id)
  const { esc, ago } = window.PFReport
  $('ver').textContent = 'v' + chrome.runtime.getManifest().version

  /* ---------- tab ---------- */
  const tabs = [...document.querySelectorAll('nav button')]
  function show(name) {
    tabs.forEach((b) => b.classList.toggle('on', b.dataset.tab === name))
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.id === 'tab-' + name))
    try { localStorage.setItem('pf-tab', name) } catch { /* không sao */ }
  }
  tabs.forEach((b) => (b.onclick = () => show(b.dataset.tab)))
  try { const t = localStorage.getItem('pf-tab'); if (t && $('tab-' + t)) show(t) } catch { /* không sao */ }

  /* ---------- báo cáo ---------- */
  const LEVEL_TILE = [['red', 'red', 'Khẩn: khiếu nại, đơn trễ', 'late'], ['todo', 'amber', 'Đã hứa khách', 'todo'], ['reply', 'amber', 'Chưa trả lời', 'reply'], ['check', 'blue', 'Cần kiểm tra', 'listing']]
  let last = null
  async function refresh() {
    const d = await window.PFReport.load()
    const r = window.PFReport.build(d)
    last = r
    $('shopChip').textContent = r.shop || 'chưa biết shop'
    const total = r.counts.red + r.counts.todo + r.counts.reply + r.counts.check
    $('badge').textContent = total || ''
    $('repAt').textContent = total ? `${total} việc` : ''
    $('tiles').innerHTML = LEVEL_TILE.map(([k, lv, name, g]) =>
      `<button class="tile ${lv} ${r.counts[k] ? '' : 'zero'}" data-jump="${g}"><b>${r.counts[k]}</b><span>${name}</span></button>`).join('')
    const groups = r.groups.filter((g) => g.items.length)
    $('groups').innerHTML = groups.length
      ? groups.map((g) => `<details class="grp ${g.level}" id="g-${g.id}" ${g.level === 'red' || g.id === 'todo' || g.items.length <= 5 ? 'open' : ''}>
          <summary>${esc(g.title)}<span class="n">${g.items.length}</span></summary>
          ${g.items.map((x) => `<div class="it"><div class="tx">${esc(x.text)}${x.sub ? `<div class="s">${esc(x.sub)}</div>` : ''}</div>
            ${x.url ? `<a href="${esc(x.url)}" target="_blank">Mở</a>` : ''}
            ${x.todo ? `<button class="lnk" data-done="${esc(x.key)}">✓ Xong</button>` : ''}
            ${!x.todo && x.key && g.id === 'complaint' ? `<button class="lnk" data-handled="${esc(x.key)}">✓ Đã xử lý</button>` : ''}
          </div>`).join('')}
        </details>`).join('')
      : `<div class="allok" style="margin-top:10px">🎉 Không có gì cần xử lý.</div>`
    if (r.stats) renderStats(r.stats)
    $('runs').innerHTML = r.runs.map((x) => `<div class="run"><b>${esc(x.name)}</b><span>${esc(ago(x.at))}${x.text ? ' — ' + esc(x.text.split('\n')[0]) : ''}</span></div>`).join('')
  }
  window.PFDash = { refresh }

  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-jump],[data-done],[data-handled]')
    if (!t) return
    if (t.dataset.jump) {
      const alt = { late: ['late', 'complaint'], listing: ['listing', 'fulfill', 'auto'] }[t.dataset.jump] || [t.dataset.jump]
      const g = alt.map((x) => $('g-' + x)).find(Boolean)
      if (g) { g.open = true; g.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
    }
    if (t.dataset.done) {
      const { pfTodo = [] } = await chrome.storage.local.get('pfTodo')
      for (const x of pfTodo) if (x.id === t.dataset.done) { x.done = true; x.doneAt = Date.now() }
      await chrome.storage.local.set({ pfTodo })
    }
    if (t.dataset.handled) {
      const { pfInbox = { items: {} } } = await chrome.storage.local.get('pfInbox')
      if (pfInbox.items[t.dataset.handled]) pfInbox.items[t.dataset.handled].status = 'handled'
      await chrome.storage.local.set({ pfInbox })
    }
  })
  $('refresh').onclick = refresh
  chrome.storage.onChanged.addListener((c) => {
    if (['shop', 'pfInbox', 'pfTodo', 'pfFulfillLast', 'pfMsgRun', 'pfBundleRun', 'pfListLast', 'pfInboxRun', 'pfFollowRun', 'pfFollow', 'pfOrders', 'pfNotTransit', 'pfOffersRun'].some((k) => k in c)) refresh()
  })

  /* ---------- việc nhanh ---------- */
  const GO = {
    fulfill: { url: '/seller-hub/sales#pf-auto-run', ask: 'Tải label MỌI đơn chưa ship và nhắn cảm ơn khách?\nLưu ý: tải label = Poshmark chuyển đơn sang Shipped.' },
    fulfillNt: { url: '/seller-hub/sales#pf-auto-run-nothanks', ask: 'Tải label MỌI đơn chưa ship, KHÔNG nhắn cảm ơn?\nLưu ý: tải label = Poshmark chuyển đơn sang Shipped.' },
    inbox: { url: '/news/comment#pf-inbox-scan' }, // quét xong tự mở hộp thư (/news#pf-inbox)
    msg: { url: '/seller-hub/sales#pf-msg-run', ask: 'Nhắn khách các đơn 14 ngày gần đây theo trạng thái (đang đi / đã giao / hoàn tất)?\nMỗi trạng thái chỉ nhắn 1 lần mỗi đơn.' },
    bundle: { url: '/bundles/sell#pf-bundle-run', ask: 'Chạy bundle + offer cho khách like nhiều áo?' },
    follow: { url: '/news/follow#pf-follow-run' },
    offers: { url: '/offers/all_sale_offers?offer_filter=waiting_on_seller#pf-offers-run', ask: 'Xử lý offer khách đang chờ: Accept nếu chỉ thấp hơn giá listing ≤ $2, còn lại Counter giá − $2?' },
  }
  document.querySelectorAll('[data-go]').forEach((b) => (b.onclick = async () => {
    const g = GO[b.dataset.go]
    if (g.ask && !confirm(g.ask)) return
    const w = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null)
    await chrome.tabs.create({ url: 'https://poshmark.com' + g.url, active: true, ...(w ? { windowId: w.id } : {}) })
    if (w) chrome.windows.update(w.id, { focused: true })
  }))

  document.addEventListener('click', (e) => { const t = e.target.closest('[data-tabgo]'); if (t) show(t.dataset.tabgo) })

  /* ---------- thống kê ---------- */
  function renderStats(s) {
    const tile = (v, l) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`
    $('stats').innerHTML = tile(s.ordersToday, 'Đơn hôm nay') + tile(s.orders7, 'Đơn 7 ngày') + tile('$' + s.earn7, 'Thu về 7 ngày') +
      tile(s.commentToOrder == null ? '—' : s.commentToOrder + '%', 'Comment → đơn (30 ngày)')
    $('stats2').textContent = `Offer 7 ngày: accept ${s.accepted7}, counter ${s.countered7} · Follow hôm nay ${s.followsToday} người`
  }

  /* ---------- cài đặt auto follow ---------- */
  const FDEF = { followers: true, sharers: true, likers: false, perRun: 40, perDay: 120, days: 3, withShare: true }
  async function loadFollow() {
    const { pfFollow = {} } = await chrome.storage.local.get('pfFollow')
    const o = { ...FDEF, ...(pfFollow.opts || {}) }
    document.querySelectorAll('[data-fo]').forEach((i) => { if (i.type === 'checkbox') i.checked = !!o[i.dataset.fo]; else i.value = o[i.dataset.fo] })
    const n = pfFollow.day?.date === new Date().toISOString().slice(0, 10) ? pfFollow.day.n : 0
    $('folSt').textContent = `Hôm nay đã follow ${n}/${o.perDay} · tổng đã follow ${Object.keys(pfFollow.done || {}).length} người`
    $('folHint').textContent = `Hôm nay ${n}/${o.perDay} · follow lại người follow / share shop`
  }
  document.querySelectorAll('[data-fo]').forEach((i) => (i.onchange = async () => {
    const { pfFollow = {} } = await chrome.storage.local.get('pfFollow')
    const o = { ...FDEF, ...(pfFollow.opts || {}) }
    const k = i.dataset.fo
    if (i.type === 'checkbox') o[k] = i.checked
    else { const lim = { perRun: [1, 100], perDay: [1, 300], days: [1, 14] }[k]; o[k] = Math.min(lim[1], Math.max(lim[0], Math.round(+i.value) || FDEF[k])); i.value = o[k] }
    pfFollow.opts = o
    await chrome.storage.local.set({ pfFollow })
  }))
  chrome.storage.onChanged.addListener((c) => { if ('pfFollow' in c) loadFollow() })
  loadFollow()

  refresh()
  setTimeout(() => { if (/chưa|cần cấp/.test($('dataSt').textContent + $('assetSt').textContent)) $('setupHint').hidden = false }, 1500)
  setInterval(refresh, 60000) // cập nhật chữ "x phút trước"
})()
