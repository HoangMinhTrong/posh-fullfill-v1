// Mỗi tab có một kênh riêng. Hỏi các tab cùng profile trước khi trả mẫu.
function createReservations({ S, PROF, writeOwn, readJson, ownName, sleep, channel }) {
  const OTHER_GRACE = 15 * 60e3 // chỗ giữ của profile KHÁC cùng tên shop: chỉ coi là chết khi 15 phút không gia hạn
  const bc = channel
  if (bc) bc.onmessage = (e) => {
    if (e.data?.q === 'runs' && S.run && (S.running || S.items.some((x) => x.status === 'pending'))) bc.postMessage({ run: S.run })
  }
  async function liveRuns() {
    const live = new Set()
    if (S.run && (S.running || S.items.some((x) => x.status === 'pending'))) live.add(S.run)
    if (!bc) return live
    const h = (e) => { if (e.data?.run) live.add(e.data.run) }
    bc.addEventListener('message', h)
    bc.postMessage({ q: 'runs' })
    await sleep(500)
    bc.removeEventListener('message', h)
    return live
  }
  async function dropDeadOwn() {
    const live = await liveRuns(), me = await PROF
    let n = 0
    await writeOwn((o) => {
      for (const k of Object.keys(o)) {
        const v = o[k]
        if (v?.status !== 'reserved' || v.shop !== S.shop || live.has(v.run)) continue
        const mine = !v.prof || v.prof === me
        if (mine || !(Date.now() - Date.parse(v.at) < OTHER_GRACE)) { delete o[k]; n++ }
      }
    })
    return n
  }
  // profile KHÁC cũng đang để shop này (chỗ giữ còn mới trong file của shop này) → 2 SunBrowser ghi đè file của nhau
  async function otherProfileSameShop() {
    const me = await PROF, o = await readJson(S.data, ownName(), {})
    return Object.values(o).some((v) => v?.status === 'reserved' && v.prof && v.prof !== me && Date.now() - Date.parse(v.at) < OTHER_GRACE)
  }

  return { dropDeadOwn, otherProfileSameShop }
}

if (typeof module !== 'undefined') module.exports = { createReservations }
