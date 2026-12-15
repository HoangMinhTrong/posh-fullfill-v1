import type { Row } from './types'

// Đọc đệ quy thư mục được kéo thả
export async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  const out: File[] = []
  const walk = async (entry: any): Promise<void> => {
    if (entry.isFile) {
      out.push(await new Promise<File>((res, rej) => entry.file(res, rej)))
    } else if (entry.isDirectory) {
      const reader = entry.createReader()
      let batch: any[]
      do {
        batch = await new Promise<any[]>((res, rej) => reader.readEntries(res, rej))
        for (const e of batch) await walk(e)
      } while (batch.length)
    }
  }
  const entries = Array.from(dt.items).map((i) => i.webkitGetAsEntry?.()).filter(Boolean)
  if (entries.length) for (const e of entries) await walk(e)
  else out.push(...Array.from(dt.files))
  return out
}

export function download(name: string, data: BlobPart, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export const labelName = (r: Row) => `${r.buyer || 'unknown'}_${r.tracking || r.key}.pdf`
