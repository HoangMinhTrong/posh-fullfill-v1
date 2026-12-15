import { useState } from 'react'
import type { Row, Settings } from './types'
import { initial, keys, matches, planOrders, type Column } from './fulfillment'
import { orderGroups } from './rows'

export const defaultLayout = { hidden: [] as Column[], pin: '' as Column | '', hideDone: false }
function readLayout() {
  try {
    const data = JSON.parse(localStorage.getItem('pf:layout') || '{}')
    return { hidden: keys.filter(k => data.hidden?.includes(k)), pin: keys.find(k => k === data.pin) ?? '' as const, hideDone: data.hideDone === true }
  } catch { return defaultLayout }
}

export function useOrders(rows: Row[], settings: Settings) {
  const [layout, setLayout] = useState(readLayout)
  const [query, setQuery] = useState(initial)
  const [selected, select] = useState<string[]>([])
  const [folded, fold] = useState<string[]>([])
  const groups = orderGroups(rows)
  const { problems: allProblems } = planOrders(groups, settings)
  const filter = { ...query, hideDone: layout.hideDone }
  const visible = groups.filter(g => matches(g, filter, allProblems))
  const editable = visible.flat().filter(r => !r.done && !folded.includes(r.order.baseId || r.key))
  const checked = editable.filter(r => selected.includes(r.key))
  const shown = keys.filter(k => !layout.hidden.includes(k))
  const pin = layout.pin
  const fields = pin && shown.includes(pin) ? [pin, ...shown.filter(k => k !== pin)] : shown
  function configure(change: Partial<typeof layout>) {
    const next = { ...layout, ...change }
    setLayout(next)
    try { localStorage.setItem('pf:layout', JSON.stringify(next)) } catch { /* dùng tạm trong phiên */ }
  }
  function search(change: Partial<typeof query>) {
    setQuery({ ...query, ...change })
    select([])
    if (change.status === 'done') configure({ hideDone: false })
  }
  return { groups, allProblems, visible, editable, checked, fields, layout, configure, search,
    query, selected, select, folded, fold, ...planOrders(visible, settings, groups) }
}

export type OrderView = ReturnType<typeof useOrders>
