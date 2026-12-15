import type { CatalogEntry } from './types'

export const CAT_FIELDS: (keyof CatalogEntry)[] = ['color', 'type', 'tech', 'designMT', 'designMS', 'mockupMS', 'sleeveL', 'sleeveR', 'variant']
export const CAT_LABEL: Record<keyof CatalogEntry, string> = {
  color: 'Màu', type: 'Loại', tech: 'CN in', designMT: 'Design MT', designMS: 'Design MS', mockupMS: 'Mockup MS', sleeveL: 'Sleeve Left', sleeveR: 'Sleeve Right', variant: 'Variant',
}
