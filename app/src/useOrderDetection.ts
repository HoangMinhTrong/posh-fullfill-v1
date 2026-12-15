import { useEffect, useRef, useEffectEvent, type Dispatch, type SetStateAction, type RefObject } from 'react'
import type { Row, Settings } from './types'
import { applySignals, isTwoSidedText, isZipText, pictureAfter } from './rows'
import { pickColor } from './colors'
import { listingIdOf } from './designs'
import { imageFabric, imageInfo, listingInfo } from './fabric'

export function useOrderDetection(
  rows: Row[],
  setRows: Dispatch<SetStateAction<Row[]>>,
  rowsRef: RefObject<Row[]>,
  settingsRef: RefObject<Settings>,
  onLog: (message: string) => void,
) {
  const addLog = useEffectEvent(onLog)
  // Tự chọn màu theo ảnh mockup cho dòng chưa có màu chắc chắn (ảnh tải qua /api/img vì Poshmark chặn đọc ảnh từ trang khác)
  const colorTried = useRef(new Set<string>())
  useEffect(() => {
    for (const r of rows) {
      if (r.done || !r.order.image || (r.colorSrc && r.colorSrc !== 'tên')) continue
      const k = r.key + '|' + r.order.image
      if (colorTried.current.has(k)) continue
      colorTried.current.add(k)
      imageFabric(r.order.image)
        .then((fab) => {
          const p = pickColor(r.order.title, r.type, fab)
          if (!p) return
          setRows((rs) => rs.map((x) => {
            if (x.key !== r.key || x.done || (x.colorSrc && x.colorSrc !== 'tên')) return x
            return { ...x, color: p.color.name, colorSrc: p.src, colorHint: p.fabric ? `vải ${p.fabric} → ${p.color.name} (${p.color.hex})` : '' }
          }))
          if (p.src !== 'tên' || r.color !== p.color.name) addLog(`Tự chọn màu ${p.color.name} cho @${r.buyer || r.key} (theo ${p.src})`)
        })
        .catch(() => {})
    }
  }, [rows, setRows, rowsRef, settingsRef])

  // Áo 2 mặt / hoodie zip: đọc mô tả listing trên Poshmark + đo ảnh mockup (mỗi dòng 1 lần)
  const detectTried = useRef(new Set<string>())
  useEffect(() => {
    for (const r of rows) {
      if (r.done || !r.order.image) continue
      const k = r.key + '|' + r.order.image
      if (detectTried.current.has(k)) continue
      detectTried.current.add(k)
      const who = '@' + (r.buyer || r.key)
      const apply = (g: Parameters<typeof applySignals>[1]) => {
        const x = rowsRef.current.find((y) => y.key === r.key)
        if (x) {
          const y = applySignals(x, g, settingsRef.current.costs)
          const msg = (y.sides === 2 && x.sides !== 2 ? ` 2 mặt (theo ${g.src})` : '') + (y.type !== x.type ? ` loại ${y.type} (theo ${g.src})` : '')
          if (msg) addLog(`Tự nhận${msg} cho ${who}`)
        }
        setRows((rs) => rs.map((y) => (y.key === r.key ? applySignals(y, g, settingsRef.current.costs) : y)))
      }
      const id = listingIdOf(r.order.image)
      if (id) listingInfo(id).then((li) => {
        if (!li) return
        const text = `${li.title}\n${li.desc}`
        apply({ src: 'mô tả', twoSided: isTwoSidedText(text), zip: isZipText(text), hoodieText: /hoodie|hooded/i.test(text), backPic: pictureAfter(r.order.image || '', li.pictures || []) })
      })
      imageInfo(r.order.image).then((ii) => {
        const g = ii?.garment
        if (g) apply({ src: 'ảnh', twoSided: g.twoUp, zip: g.zip, twoUpImg: g.twoUp })
      })
    }
  }, [rows, setRows, rowsRef, settingsRef])
}
