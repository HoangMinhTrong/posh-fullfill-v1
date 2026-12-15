// Đơn do extension lấy từ Poshmark Seller Hub (orders.json)
export interface PoshOrder {
  orderId: string
  shop: string // closet name, ví dụ danielle78999
  buyer: string
  title: string
  size: string
  price?: number
  earning?: number
  date?: string // ISO yyyy-mm-dd (ngày đặt)
  image?: string
  // Áo 2 mặt (extension ≥ 1.4.1 đọc trang listing): imageBack = ảnh mặt sau riêng, hoặc = image nếu 2 mặt chung 1 ảnh
  sides?: 1 | 2
  imageBack?: string
  status?: string
  // extension ≥ 1.4.4 chỉ ghi đơn đã tải label; bản cũ có thể ghi cả đơn lỗi (false) → app bỏ qua
  labelDownloaded?: boolean
  // Đơn bundle: extension ≥ 1.3.3 ghi từng áo (trang Sales chỉ có "Bundle of X and 1 more item")
  items?: { title: string; size: string; price?: number; image?: string; sides?: 1 | 2; imageBack?: string }[]
  // Do app tách đơn bundle thành từng áo: mã đơn gốc (để gắn label) + áo thứ mấy / tổng số áo
  baseId?: string
  part?: { i: number; n: number }
}

export interface CatalogEntry {
  color: string
  type: string
  tech: string
  designMT: string
  designMS: string
  mockupMS: string
  variant: string
  sleeveL?: string
  sleeveR?: string
}

export interface LabelResult {
  fileName: string
  orderId: string // lấy từ tên file
  tracking: string
  box: [number, number, number, number] // tỉ lệ 0..1
  review: string // lý do cần kiểm tra, '' nếu ổn
  cropped?: Uint8Array // PDF 4x6 đã cắt
  preview?: string // dataURL ảnh nhỏ
}

export interface Row {
  key: string
  order: PoshOrder
  label?: LabelResult
  // các ô sửa được
  shop: string
  buyer: string
  size: string
  color: string
  earning: string
  cost: string
  type: string
  tech: string
  designMT: string
  designMS: string
  mockupMT: string
  mockupMS: string
  sleeveL: string // Sleeve Left (cột X)
  sleeveR: string // Sleeve Right (cột Y)
  variant: string
  note: string
  tracking: string
  date: string // yyyy-mm-dd
  labelLink: string
  sheetRow?: number
  bundleMerged?: boolean | 'simulated'
  done?: boolean
  skipped?: string // lý do không ghi (vd trùng trong sheet)
  designFrom?: number // dòng sheet của đơn cũ đã lấy design
  extraFrom?: number // dòng sheet của đơn cũ đã lấy Sleeve Left/Right, Variant
  // màu: lấy từ đâu ('catalog' | 'tên' | 'ảnh' | 'tên + ảnh' | 'tay'); ảnh chỉ được ghi đè khi chưa có màu chắc chắn
  colorSrc?: string
  colorHint?: string // vd "vải #568B7B → Heather Dark Green"
  // áo in mấy mặt: 2 = có mặt sau (Mockup MS). sidesSrc: 'tên' | 'mô tả' | 'ảnh' | 'sheet' | 'catalog' | 'tay'
  sides?: 1 | 2
  sidesSrc?: string
  twoUpImg?: boolean // ảnh mockup có 2 áo cạnh nhau (trước + sau trong 1 hình); undefined = chưa đo
  typeSrc?: string // loại áo lấy từ đâu: 'tên' | 'mô tả' | 'ảnh' | 'catalog' | 'tay'
  checked?: string // đã đo ảnh / đọc mô tả cho ảnh nào (để không làm lại)
  backPic?: string // ảnh ngay sau ảnh Mockup MT trong listing = ảnh mặt sau (listing 2 mặt ảnh riêng)
}

export interface Settings {
  team: string
  seller: string
  accMap: Record<string, string> // closet → mã acc
  sheetId: string
  tabName: string
  driveParentId: string
  designRootId: string // thư mục designer trả design
  defaultTech: string
  costs: Record<string, string> // "Classic T-Shirt|S" → "5,49"
}
