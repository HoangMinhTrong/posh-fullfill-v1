// Web app: tách đơn bundle (app/src/rows.ts) — dịch TS bằng typescript có sẵn trong app/node_modules
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const os = require('os')

// Node ≥ 22.18 / 24 đọc thẳng file .ts (bỏ phần khai báo kiểu). Chép rows.ts ra thư mục tạm, thay './storage'
// (cần Google API) bằng bản giả chỉ có catalogKey.
let R, C, G, L, F
test.before(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-rows-'))
  const SRC = path.join(__dirname, '..', 'app', 'src')
  const fix = (t) => t
    .replace("from './rows'", "from './rows.ts'")
    .replace("from './sheetBundles'", "from './sheetBundles.ts'")
    .replace(/from '\.\/storage'/, "from './storage-stub.mjs'")
    .replace(/from '\.\/types'/, "from './types-stub.mjs'")
    .replace(/from '\.\/colors'/, "from './colors.ts'")
    .replace(/from '\.\/chart-data'/, "from './chart-data.ts'")
  for (const f of ['rows.ts', 'colors.ts', 'chart-data.ts', 'garment.ts', 'fulfillment.ts', 'sheetBundles.ts']) fs.writeFileSync(path.join(dir, f), fix(fs.readFileSync(path.join(SRC, f), 'utf8')))
  fs.writeFileSync(path.join(dir, 'storage-stub.mjs'), 'export const catalogKey = (t) => String(t).toLowerCase()\n')
  fs.writeFileSync(path.join(dir, 'types-stub.mjs'), 'export {}\n')
  const url = (f) => require('url').pathToFileURL(path.join(dir, f)).href
  F = await import(url('fulfillment.ts'))
  R = await import(url('rows.ts'))
  C = await import(url('colors.ts'))
  G = await import(url('garment.ts'))
  L = await import(require('url').pathToFileURL(path.join(__dirname, '..', 'app', 'api', 'listing.ts')).href)
})
const S = { team: 'Trọng', seller: 'Trọng', accMap: { trudismith965: 'HT22' }, costs: {}, defaultTech: 'DTG' }

// đơn thật 30-11: @mrsevymoncada bundle 2 sweatshirt, $42, tiền về $33.60
const BUNDLE = {
  orderId: '6b0cf8c56dfd9bef912304db', shop: 'trudismith965', buyer: 'mrsevymoncada',
  title: 'Bundle of Christmas Nutcracker and 1 more item', size: 'L', price: 42, earning: 33.6, date: '2026-11-29',
  image: 'https://x/posts/a/m_1.jpeg',
  items: [
    { title: 'Christmas Nutcracker Sweatshirt Green Ballet Holiday Crewneck', size: 'L', price: 28, image: 'https://x/posts/a/m_1.jpeg' },
    { title: 'Pastel Nutcracker Ballet Christmas Sweatshirt Sand', size: 'L', price: 28, image: 'https://x/posts/b/m_2.jpeg' },
  ],
}

test('bundle 2 áo → 2 dòng: đúng tên/size/ảnh từng áo, tiền về tổng ở dòng đầu, chung mã đơn gốc', () => {
  const parts = R.expandOrder(BUNDLE)
  assert.equal(parts.length, 2)
  assert.equal(parts[0].orderId, BUNDLE.orderId) // dòng đầu giữ mã đơn (label khớp theo mã này)
  assert.equal(parts[1].orderId, BUNDLE.orderId + '~2')
  assert.ok(parts.every((p) => p.baseId === BUNDLE.orderId))
  assert.equal(parts[0].title, 'Christmas Nutcracker Sweatshirt Green Ballet Holiday Crewneck')
  assert.equal(parts[1].title, 'Pastel Nutcracker Ballet Christmas Sweatshirt Sand')
  assert.equal(parts[1].image, 'https://x/posts/b/m_2.jpeg')
  assert.deepEqual(parts.map((p) => p.earning), [33.6, undefined])
  const rows = parts.map((p) => R.buildRow(p, {}, S))
  assert.deepEqual(rows.map((r) => r.type), ['Sweatshirt', 'Sweatshirt'])
  // tên có đúng tên màu trong bảng ("Sand") → lấy luôn; "Green" chung chung → để trống, app đo màu ảnh
  assert.deepEqual(rows.map((r) => r.color), ['', 'Sand'])
  assert.deepEqual(rows.map((r) => r.colorSrc), ['', 'tên'])
  assert.deepEqual(rows.map((r) => r.note), ['Bundle 1/2', 'Bundle 2/2'])
  assert.deepEqual(rows.map((r) => r.mockupMT), ['https://x/posts/a/m_1.jpeg', 'https://x/posts/b/m_2.jpeg'])
})

test('ghi bundle: dòng đầu Earning tổng + Cost cộng mọi áo, dòng sau trống, gộp ô; đơn thường giữ nguyên', () => {
  const S2 = { ...S, costs: { 'Classic T-Shirt|L': '5,49', 'Comfort color T-shirt|L': '9,49' } }
  const o = { ...BUNDLE, earning: 28.56, items: [{ title: 'Tee A Comfort Colors', size: 'L', price: 17 }, { title: 'Tee B', size: 'L', price: 17 }] }
  const b = R.expandOrder(o).map((p) => R.buildRow(p, {}, S2))
  assert.deepEqual(b.map((r) => r.earning), ['28.56', ''])
  assert.ok(!R.missing({ ...b[1], label: {}, tracking: '1', color: 'Black' }, S2).includes('earning'), 'dòng 2 không cần earning')
  const single = R.buildRow({ orderId: 'z', shop: 'trudismith965', buyer: 'solo', title: 'Cat Tee', size: 'M', earning: 13.6 }, {}, S2)
  // áo 2 đứng trước áo 1, đơn thường xen giữa → bundle được xếp liền, đúng thứ tự
  const out = R.prepareWrite([b[1], single, b[0]])
  assert.equal(out.rows[0].key, b[0].key)
  assert.equal(out.rows[1].key, b[1].key)
  assert.equal(out.rows[2].key, 'z')
  assert.deepEqual(out.merges, [{ start: 0, n: 2 }])
  assert.deepEqual(out.rows.map((r) => [r.earning, r.cost]), [['28.56', '14.98'], ['', ''], ['13.6', '']])
  assert.equal(R.sheetBlocks(out.rows[0], S2).L, '14,98')
  assert.equal(R.sheetBlocks(out.rows[1], S2).L, '')
  // danh sách lưu từ bản cũ (đã chia tiền 2 dòng) → cộng lại đúng tổng
  const old = R.prepareWrite([{ ...b[0], earning: '16.8' }, { ...b[1], earning: '16.8' }])
  assert.equal(old.rows[0].earning, '33.6')
  // thiếu 1 áo (chưa sẵn sàng) → giữ cả bundle, không ghi lẻ
  const part = R.prepareWrite([b[0], single])
  assert.deepEqual(part.rows.map((r) => r.key), ['z'])
  assert.deepEqual(part.held.map((r) => r.key), [b[0].key])
  assert.deepEqual(part.merges, [])
})

test('đơn thường / file json cũ không có items → giữ nguyên như trước', () => {
  const o = { orderId: 'x1', shop: 's', buyer: 'b', title: 'Cat Tee Black', size: 'M', earning: 13.6 }
  assert.deepEqual(R.expandOrder(o), [o])
  const one = R.expandOrder({ ...o, title: 'Bundle of Cat Tee and 0 more', items: [{ title: 'Cat Tee Black', size: 'XL', price: 17 }] })
  assert.equal(one.length, 1)
  assert.equal(one[0].orderId, 'x1')
  assert.equal(one[0].size, 'XL')
  assert.equal(one[0].part, undefined)
  assert.equal(R.buildRow(one[0], {}, S).note, '')
})

/* ---------------- tự chọn màu theo bảng màu (30-11) ---------------- */
test('màu: đúng tên trong bảng của loại áo → lấy luôn (tên dài, gần cuối thắng; gray = grey)', () => {
  assert.equal(C.pickColor('Funny Cat Tee Forest Green', 'Classic T-Shirt').color.name, 'Forest Green')
  assert.equal(C.pickColor('Halloween Sweatshirt Sport Gray', 'Sweatshirt').color.name, 'Sport Grey')
  assert.equal(C.pickColor('Black Cat Pumpkin Tee Orange', 'Classic T-Shirt').color.name, 'Orange')
  assert.equal(C.pickColor('Vintage Tee Heather Dark Green', 'Classic T-Shirt'), null) // G5000 không có màu này
  assert.equal(C.pickColor('Comfort Colors Tee Seafoam', 'Comfort color T-shirt').color.code, 'SEAFOAM_CC')
  assert.equal(C.pickColor('Plain Graphic Tee', 'Classic T-Shirt'), null)
})

test('màu: đo vải trên ảnh → màu gần nhất (đơn thật @mrsevymoncada: xanh → Heather Dark Green, kem → Sand)', () => {
  const g = C.pickColor('Christmas Nutcracker Sweatshirt Green Ballet Holiday Crewneck', 'Sweatshirt', C.hexToRgb('#568B7B'))
  assert.equal(g.color.name, 'Heather Dark Green')
  assert.equal(g.src, 'tên + ảnh')
  assert.equal(C.pickColor('Christmas Nutcracker Ballet Crewneck', 'Sweatshirt', C.hexToRgb('#568B7B')).color.name, 'Heather Dark Green')
  assert.equal(C.pickColor('Pastel Nutcracker Ballet Christmas Sweatshirt', 'Sweatshirt', C.hexToRgb('#D6C8BB')).color.name, 'Sand')
  // "Black Cat Tee" nhưng ảnh là áo kem → tin ảnh, không lấy Black
  const b = C.pickColor('Black Cat Halloween Tee', 'Classic T-Shirt', C.hexToRgb('#E8D9C2'))
  assert.notEqual(b.color.name, 'Black')
  // "Black" và ảnh đúng là đen → giữ theo tên
  assert.equal(C.pickColor('Black Cat Halloween Tee', 'Classic T-Shirt', C.hexToRgb('#2A2C2E')).color.name, 'Black')
})

test('màu vải: lấy màu chiếm nhiều nhất vùng giữa ảnh, bỏ qua hình in và nền', () => {
  const w = 100, h = 100, px = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    let c = [86, 139, 123] // vải xanh, có chút bóng
    if (x < 15 || x > 85) c = [240, 238, 235] // nền tường trắng hai bên
    else if (x > 40 && x < 60 && y > 35 && y < 60) c = [(x * 37) % 255, (y * 53) % 255, ((x + y) * 29) % 255] // hình in nhiều màu
    else if ((x + y) % 7 === 0) c = [70, 120, 105] // nếp nhăn
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255
  }
  const f = C.fabricColor(px, w, h)
  assert.ok(C.colorDistance(f, [86, 139, 123]) < 6, 'màu vải đo được: ' + C.rgbToHex(f))
})

/* ---------------- bảng màu sửa được (30-11) ---------------- */
test('bảng màu: tách mã FlashPOD thành tên đọc được', () => {
  assert.equal(C.humanColor('HEATHERDARKGREEN_GD'), 'Heather Dark Green')
  assert.equal(C.humanColor('ASH GREY_GD'), 'Ash Grey')
  assert.equal(C.humanColor('SORANGE_GD'), 'S Orange')
  assert.equal(C.humanColor('CHALKYMINT_CC'), 'Chalky Mint')
  assert.equal(C.humanColor('SAGEMISTXYZ_CC'), 'Sage Mistxyz') // từ lạ: không mất chữ
})

test('bảng màu: đọc dòng sheet FlashPOD → đúng loại áo; phôi mới thành loại mới; dòng hỏng bị bỏ', () => {
  const rows = [
    ['G18000', 'SWEATSHIRT', 'HEATHERDARKGREEN_GD', '#43695B'],
    ['G18000', 'SWEATSHIRT', 'SAND_GD', '#cabfad'],
    ['C1566', 'SWEATSHIRT', 'SAGE_CC', '#3E4827'],
    ['B3001', 'TSHIRT', 'HEATHERMAUVE_BC', '#C59899'],
    [], ['G5000', 'TSHIRT', 'BAD', 'not-a-hex'],
  ]
  const c = C.chartFromFlashPod(rows, C.DEFAULT_CHART)
  assert.deepEqual(c.colors['Sweatshirt'].map((x) => x.name), ['Heather Dark Green', 'Sand'])
  assert.equal(c.colors['Sweatshirt'][1].hex, '#CABFAD')
  assert.equal(c.colors['Comfort color Sweatshirt'][0].code, 'SAGE_CC')
  assert.ok(c.colors['B3001 Tshirt'], 'phôi mới thành loại áo mới')
  assert.equal(c.styles['B3001 Tshirt'], 'B3001')
  assert.ok(!c.colors['Classic T-Shirt'], 'dòng hex hỏng bị bỏ')
})

test('bảng màu: ghi ra dòng sheet PF_Colors rồi đọc lại y nguyên; bảng đã lưu được dùng để tự chọn màu', () => {
  const rows = C.chartToRows(C.DEFAULT_CHART)
  assert.deepEqual([...rows[0]].length, 5)
  const back = C.chartFromRows(rows)
  assert.deepEqual(JSON.parse(JSON.stringify(back)), JSON.parse(JSON.stringify(C.DEFAULT_CHART)))
  assert.equal(C.chartFromRows([['', '', '', '', '']]), null)
  // thêm màu "Sage Mist" cho tee → tên listing có Sage Mist được nhận
  const custom = { styles: C.DEFAULT_CHART.styles, colors: { ...C.DEFAULT_CHART.colors, 'Classic T-Shirt': [...C.DEFAULT_CHART.colors['Classic T-Shirt'], { name: 'Sage Mist', code: 'SAGEMIST', hex: '#A3B19B' }] } }
  C.setChart(custom)
  try {
    assert.equal(C.pickColor('Cat Tee Sage Mist', 'Classic T-Shirt').color.name, 'Sage Mist')
  } finally { C.setChart(C.DEFAULT_CHART) }
  assert.equal(C.pickColor('Cat Tee Sage Mist', 'Classic T-Shirt'), null)
})

// ---- áo 2 mặt / hoodie zip ----
test('2 mặt theo chữ: tên + mô tả listing thật; không nhầm back to school / throwback / laid-back', () => {
  const yes = [
    'Olivia Rodrigo Hoodie The Unraveled Tour 2 Sided Zip Up Gildan Black',
    'Weezer Pinkerton Snowy Mountain Doublesided Black Zipup Hoodie',
    'Black hoodie with blue Freya Skye chest lettering and a large Stars Align Tour 26 portrait and tour-date graphic on the back.',
    'Black full-zip hoodie with a pink OR chest monogram and looping floral Unraveled Tour artwork across the back.',
    'with a relaxed fit. Eye-catching back print and playful front',
    'tyle image and scripted name. Back displays tour listings',
    'Black tee featuring front portrait and back tour date design. Soft cotton',
    'name text on the front. The back features large lyrics',
    'Black Freya Skye tee with chest logo and Stars Align typography on back. Soft cotton feel',
    'Rock tee, front and back print',
  ]
  for (const t of yes) assert.ok(R.isTwoSidedText(t), t)
  const no = ['Back To School Teacher Tee', 'Throwback 90s Graphic Tee', 'Laid-back Beach Sweatshirt', 'Back in Black Rock Tee',
    'Cream Green Frog Graphic Tshirt', 'Looking for a different size? Feel free to message us anytime', 'Get back to work funny shirt']
  for (const t of no) assert.ok(!R.isTwoSidedText(t), t)
})

test('hoodie zip theo tên: Zip Up / Zipup / Full Zip → "Zip Hoodie Gildan 18600"; hoodie thường giữ Hoodie', () => {
  assert.equal(R.guessType('Olivia Rodrigo Unraveled Tour Black Pink Graphic Zipup Hoodie'), R.ZIP_TYPE)
  assert.equal(R.guessType('Olivia Rodrigo Hoodie The Unraveled Tour 2 Sided Zip Up Gildan Black'), R.ZIP_TYPE)
  assert.equal(R.guessType('Olivia Rodrigo The Unraveled Tour Floral Black Zip Hoodie'), R.ZIP_TYPE)
  assert.equal(R.guessType('Black Full-Zip Hooded Sweatshirt'), R.ZIP_TYPE)
  assert.equal(R.guessType('Freya Skye Stars Align Tour 26 Black Graphic Pullover Hoodie'), 'Hoodie')
  assert.equal(R.guessType('Zip Code 90210 Graphic Tee'), 'Classic T-Shirt')
  // bảng màu zip chưa có → dùng bảng Hoodie
  assert.equal(C.chartFor(R.ZIP_TYPE), C.chartFor('Hoodie'))
})

test('dòng đơn: tên có 2 Sided → 2 mặt, Mockup MS = Mockup MT; bấm tay đổi qua lại', () => {
  const o = { orderId: 'a1', shop: 'trudismith965', buyer: 'x', title: 'Rush Shirt Fifty Something Tour 2 Sided Rock Concert Dates Graphic Gildan Black', size: 'M', image: 'https://di2ponv0v5otw.cloudfront.net/posts/2026/11/28/6b0b2e46885bcad21703039c/m_1.jpeg' }
  const r = R.buildRow(o, {}, S)
  assert.equal(r.sides, 2); assert.equal(r.sidesSrc, 'tên'); assert.equal(r.mockupMS, o.image)
  const one = { ...r, ...R.sidesPatch(r, 1, 'tay') }
  assert.equal(one.sides, 1); assert.equal(one.mockupMS, '')
  // đã bấm tay 1 mặt → tín hiệu tự động không đè
  assert.equal(R.applySignals(one, { twoSided: true, src: 'ảnh' }, {}).sides, 1)
  const plain = R.buildRow({ ...o, title: 'Freya Skye Stars Align Tour 26 Black Graphic Pullover Hoodie' }, {}, S)
  assert.equal(plain.sides, 1); assert.equal(plain.mockupMS, '')
})

test('gộp tín hiệu: mô tả/ảnh/sheet nâng lên 2 mặt; ảnh mặt sau của đơn cũ thắng MS = MT; zip đổi loại + tính lại Cost', () => {
  const costs = { 'Hoodie|M': '12,5', [R.ZIP_TYPE + '|M']: '15,2' }
  const o = { orderId: 'a2', shop: 's', buyer: 'b', title: 'Freya Skye Stars Align Tour 26 Black Graphic Pullover Hoodie', size: 'M', image: 'https://x/m_1.jpg' }
  const r = R.buildRow(o, {}, { ...S, costs })
  assert.equal(r.type, 'Hoodie'); assert.equal(r.cost, '12,5')
  const a = R.applySignals(r, { twoSided: true, src: 'mô tả' }, costs)
  assert.equal(a.sides, 2); assert.equal(a.sidesSrc, 'mô tả'); assert.equal(a.mockupMS, o.image)
  const b = R.applySignals(a, { twoSided: true, src: 'sheet', backImage: 'https://x/m_back.jpg' }, costs)
  assert.equal(b.mockupMS, 'https://x/m_back.jpg')
  // ảnh không thấy 2 áo → không hạ xuống 1 mặt, chỉ ghi nhận để cảnh báo
  const c = R.applySignals(b, { twoSided: false, twoUpImg: false, src: 'ảnh' }, costs)
  assert.equal(c.sides, 2); assert.equal(c.twoUpImg, false)
  // ảnh thấy khoá kéo trên hoodie → zip, Cost theo giá zip
  const z = R.applySignals(r, { zip: true, src: 'ảnh' }, costs)
  assert.equal(z.type, R.ZIP_TYPE); assert.equal(z.cost, '15,2'); assert.equal(z.typeSrc, 'ảnh')
  // ảnh thấy "khoá kéo" trên áo thun → bỏ qua (chỉ tin trên hoodie)
  const tee = R.buildRow({ ...o, title: 'Cream Green Frog Graphic Tshirt' }, {}, { ...S, costs })
  assert.equal(R.applySignals(tee, { zip: true, src: 'ảnh' }, costs).type, 'Classic T-Shirt')
  // loại đã sửa tay → không đổi
  assert.equal(R.applySignals({ ...r, typeSrc: 'tay' }, { zip: true, src: 'mô tả', hoodieText: true }, costs).type, 'Hoodie')
})

function bmp(name) {
  const b = require('zlib').gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures', 'mockup', name + '.bmp.gz')))
  const off = b.readUInt32LE(10), w = b.readInt32LE(18), hh = b.readInt32LE(22), bytes = b.readUInt16LE(28) / 8
  const h = Math.abs(hh), stride = Math.ceil((w * bytes) / 4) * 4, px = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    const sy = hh > 0 ? h - 1 - y : y
    for (let x = 0; x < w; x++) {
      const i = off + sy * stride + x * bytes, o = (y * w + x) * 4
      px[o] = b[i + 2]; px[o + 1] = b[i + 1]; px[o + 2] = b[i]; px[o + 3] = 255
    }
  }
  return { px, w, h }
}

test('đo ảnh mockup thật: 2 áo trong 1 hình, khoá kéo; áo 1 mặt không bị nhận nhầm', () => {
  const info = (n) => { const { px, w, h } = bmp(n); return G.garmentInfo(px, w, h, C.fabricColor(px, w, h)) }
  const freya = info('hai-mat-freya') // đúng mẫu trong hình người dùng gửi (đơn @david_s6237)
  assert.ok(freya.twoUp, freya.why); assert.ok(!freya.zip, freya.why)
  const z2 = info('hai-mat-zip')
  assert.ok(z2.twoUp, z2.why); assert.ok(z2.zip, z2.why)
  const z1 = info('zip-1-ao')
  assert.ok(!z1.twoUp, z1.why); assert.ok(z1.zip, z1.why)
  for (const n of ['tee-in-giua', 'tee-den', 'tee-kem-nen-kem']) {
    const g = info(n)
    assert.ok(!g.twoUp && !g.zip, n + ': ' + g.why)
  }
})

test('đọc trang listing Poshmark: lấy đúng mô tả của listing (bỏ mô tả khác trên trang) + ảnh', () => {
  const id = '6b0b2e46885bcad21703039c'
  const html = `<script type="application/ld+json">{"@type":"Product","productID":"aaaaaaaaaaaaaaaaaaaaaaaa","name":"Khác","description":"Your new badge"}</script>
<script data-vmid="ldjson-schema-listing" type="application/ld+json">{"@context":"https://schema.org/","@type":"Product","sku":"${id}","productID":"${id}","name":"Freya Skye Stars Align Tour 26 Black Graphic Pullover Hoodie","description":"Black hoodie with a large Stars Align Tour 26 graphic on the back &amp; more."}</script>
"pictures":[{"id":"p1","path":"posts\\u002F2026\\u002F11\\u002F28\\u002F${id}\\u002Fm_p1.jpg"},{"id":"p2","path":"posts\\u002F2026\\u002F11\\u002F28\\u002F${id}\\u002Fm_p2.jpg"}],"x":1`
  const li = L.parseListing(id, html)
  assert.equal(li.title, 'Freya Skye Stars Align Tour 26 Black Graphic Pullover Hoodie')
  assert.ok(li.desc.endsWith('on the back & more.'))
  assert.equal(li.pictures.length, 2)
  assert.equal(li.pictures[1], `https://di2ponv0v5otw.cloudfront.net/posts/2026/11/28/${id}/m_p2.jpg`)
  assert.equal(L.parseListing(id, '<html>listing đã xoá</html>'), null)
})

test('2 mặt ảnh riêng: Mockup MS = ảnh kế tiếp trong listing; ảnh bìa (2 áo chung 1 hình) → giữ MS = MT', () => {
  const base = 'https://di2ponv0v5otw.cloudfront.net/posts/2026/10/25/6ade0866046d1f498949f569/'
  // đơn thật: Freya Stars Align tee (sheet ghi tay MS = ảnh thứ 2 của listing)
  const pics = ['6ade08784fcf261425ae4aff', '6ade087a441b19e480b8886c', '6ade087caaaaaaaaaaaaaaaa'].map((p) => base + 'm_' + p + '.jpg')
  const mt = base + 'l_wp_6ade08784fcf261425ae4aff.webp'
  assert.equal(R.pictureAfter(mt, pics), pics[1])
  assert.equal(R.pictureAfter(base + 'm_6b0b2e95e912b331cd117e79.jpeg', pics), '') // ảnh bìa, không có trong danh sách
  assert.equal(R.pictureAfter(pics[2], pics), '') // ảnh cuối
  const r = R.buildRow({ orderId: 'a3', shop: 's', buyer: 'b', title: 'Gildan Black Freya Skye Stars Align Tour 226 Tee', size: 'L', image: mt }, {}, S)
  assert.equal(r.sides, 1)
  // mô tả "typography on back" + ảnh kế tiếp
  const a = R.applySignals(r, { src: 'mô tả', twoSided: true, backPic: pics[1] }, {})
  assert.equal(a.sides, 2); assert.equal(a.mockupMS, pics[1])
  // ảnh kế tiếp tới trước, dấu hiệu 2 mặt tới sau (ảnh / sheet) → vẫn dùng ảnh kế tiếp
  const b0 = R.applySignals(r, { src: 'mô tả', twoSided: false, backPic: pics[1] }, {})
  assert.equal(b0.sides, 1); assert.equal(b0.mockupMS, '')
  assert.equal(R.applySignals(b0, { src: 'sheet', twoSided: true }, {}).mockupMS, pics[1])
  // bấm tay 1 → 2 mặt cũng dùng ảnh kế tiếp
  const one = { ...a, ...R.sidesPatch(a, 1, 'tay') }
  assert.equal(one.mockupMS, '') // ảnh do app tự điền → bấm 1 mặt thì bỏ
  assert.equal(R.sidesPatch({ ...a, mockupMS: 'https://drive/tay' }, 1, 'tay').mockupMS, 'https://drive/tay') // link dán tay giữ nguyên
  const fresh = { ...b0, ...R.sidesPatch(b0, 2, 'tay') }
  assert.equal(fresh.mockupMS, pics[1])
})

test('2 mặt chung 1 hình: không lấy ảnh kế tiếp (size chart) làm Mockup MS, dù ảnh đo tới trước hay sau', () => {
  const base = 'https://di2ponv0v5otw.cloudfront.net/posts/2026/12/01/6b0b2e46885bcad21703039c/'
  const pics = ['6b0b2e95e912b331cd117e79', '6b0b2e97aaaaaaaaaaaaaaaa'].map((p) => base + 'm_' + p + '.jpg') // ảnh 2 = size chart
  const mt = base + 'l_wp_6b0b2e95e912b331cd117e79.webp'
  const r = R.buildRow({ orderId: 'a4', shop: 's', buyer: 'b', title: 'Gildan Black Graphic Tee', size: 'L', image: mt }, {}, S)
  // mô tả tới trước (kèm ảnh kế tiếp), đo ảnh tới sau
  const a = R.applySignals(r, { src: 'mô tả', twoSided: true, backPic: pics[1] }, {})
  assert.equal(a.mockupMS, pics[1])
  const b = R.applySignals(a, { src: 'ảnh', twoSided: true, twoUpImg: true }, {})
  assert.equal(b.sides, 2); assert.equal(b.mockupMS, mt)
  // đo ảnh tới trước, mô tả tới sau
  const c = R.applySignals(r, { src: 'ảnh', twoSided: true, twoUpImg: true }, {})
  assert.equal(c.mockupMS, mt)
  assert.equal(R.applySignals(c, { src: 'mô tả', twoSided: true, backPic: pics[1] }, {}).mockupMS, mt)
  // bấm tay 1 → 2 mặt cũng giữ MS = MT
  const one = { ...b, ...R.sidesPatch(b, 1, 'tay') }
  assert.equal(R.sidesPatch(one, 2, 'tay').mockupMS, mt)
  // ảnh 1 áo → vẫn lấy ảnh kế tiếp (mặt sau riêng)
  assert.equal(R.applySignals(a, { src: 'ảnh', twoSided: false, twoUpImg: false }, {}).mockupMS, pics[1])
})

test('orders.json có imageBack (extension 1.4.1): mặt sau riêng → Mockup MS = ảnh đó; chung 1 ảnh → MS = MT', () => {
  const mt = 'https://di2ponv0v5otw.cloudfront.net/posts/2026/10/25/6ade0866046d1f498949f569/m_6ade08784fcf261425ae4aff.jpg'
  const back = 'https://di2ponv0v5otw.cloudfront.net/posts/2026/10/25/6ade0866046d1f498949f569/m_6ade087a441b19e480b8886c.jpg'
  const o = { orderId: 'b1', shop: 's', buyer: 'b', title: 'Gildan Black Graphic Tee', size: 'L', image: mt }
  const a = R.buildRow({ ...o, sides: 2, imageBack: back }, {}, S)
  assert.equal(a.sides, 2); assert.equal(a.sidesSrc, 'mô tả'); assert.equal(a.mockupMS, back); assert.equal(a.backPic, back)
  const b = R.buildRow({ ...o, sides: 2, imageBack: mt }, {}, S)
  assert.equal(b.sides, 2); assert.equal(b.mockupMS, mt); assert.equal(b.backPic, undefined)
  assert.equal(R.buildRow(o, {}, S).sides, 1)
  // đo ảnh thấy 2 áo chung 1 hình → bỏ ảnh kế tiếp
  assert.equal(R.applySignals(a, { src: 'ảnh', twoSided: true, twoUpImg: true }, {}).mockupMS, mt)
  // bundle: mỗi áo giữ ảnh mặt sau của riêng nó
  const parts = R.expandOrder({ ...o, items: [{ title: 'A', size: 'L', image: mt, sides: 2, imageBack: back }, { title: 'B', size: 'M', image: back }] })
  assert.equal(parts[0].imageBack, back); assert.equal(parts[1].imageBack, undefined); assert.equal(parts[1].sides, undefined)
})

test('bảng bundle: gom theo mã đơn, không gom khách mua hai đơn, giữ thứ tự gốc', () => {
  const [a, b] = R.expandOrder(BUNDLE).map(o => R.buildRow(o, {}, S))
  const other = R.buildRow({ ...BUNDLE, orderId: 'other', items: [] }, {}, S)
  const rows = [b, other, a]
  const groups = R.orderGroups(rows)
  assert.deepEqual(groups, [[a, b], [other]])
  assert.deepEqual(rows, [b, other, a])
  assert.equal(R.bundleTotal(groups[0], 'earning'), '33.6')
  for (const field of ['tracking', 'buyer', 'shop']) {
    const edited = R.editBundle(rows, groups[0], field, 'new')
    assert.deepEqual(edited.map(x => x[field]), ['new', other[field], 'new'])
  }
})

test('bảng bundle: sửa tổng earning cũ không cộng trùng, cost từng áo vẫn riêng', () => {
  const rows = R.expandOrder(BUNDLE).map((o, i) => ({
    ...R.buildRow(o, {}, S), earning: '21.08', cost: i ? '9,49' : '5,49',
  }))
  assert.equal(R.bundleTotal(rows, 'earning'), '42.16')
  assert.equal(R.bundleTotal(rows, 'cost'), '14.98')
  const edited = R.editBundle(rows, rows, 'earning', '44,25')
  assert.deepEqual(edited.map(x => x.earning), ['44,25', ''])
  assert.deepEqual(edited.map(x => x.cost), ['5,49', '9,49'])
  assert.deepEqual(R.prepareWrite(edited).rows.map(x => x.earning), ['44.25', ''])
  const done = edited.map(x => ({ ...x, done: true }))
  assert.deepEqual(R.editBundle(done, done, 'earning', '0'), done)
})

test('gộp ô bundle: chỉ gộp thuộc tính áo trùng nhau khi đã ghi, giữ riêng design', () => {
  const rows = R.expandOrder(BUNDLE).map(o => ({ ...R.buildRow(o, {}, S), color: 'Black', tracking: '123' }))
  const done = rows.map(x => ({ ...x, done: true }))
  for (const field of ['earning', 'tracking']) assert.equal(R.mergeBundleCell(rows, field), true)
  for (const field of ['size', 'color', 'tech', 'cost', 'type']) {
    assert.equal(R.mergeBundleCell(rows, field), false)
    assert.equal(R.mergeBundleCell(done, field), true)
  }
  for (const field of ['size', 'color', 'tech', 'type', 'tracking']) {
    assert.equal(R.mergeBundleCell([done[0], { ...done[1], [field]: 'different' }], field), false)
  }
  assert.equal(R.mergeBundleCell(done, 'designMT'), false)
  assert.equal(R.mergeBundleCell([done[0], rows[1]], 'earning'), false)
  assert.equal(R.mergeBundleCell([rows[0]], 'earning'), false)
})

test('Sheet: chỉ gộp sáu cột bundle, không tháo gộp cột khác', async () => {
  const { mergeRequests, mergeMessage } = await import('../app/src/sheetBundles.ts')
  const requests = mergeRequests(15, 1790, 2)
  const ranges = requests.filter(x => x.mergeCells).map(x => x.mergeCells.range)
  assert.deepEqual(ranges.map(x => x.startColumnIndex), [6, 7, 10, 11, 16, 27])
  assert.ok(ranges.every(x => x.sheetId === 15 && x.startRowIndex === 1789 && x.endRowIndex === 1791))
  assert.ok(!requests.some(x => x.unmergeCells))
  assert.match(mergeMessage(new Error('Cannot merge vertically in a sorted filter view')), /Gộp lại/)
})

test('Sheet: thử lại kiểm tra từng dòng và không xoá tiền, công thức hay label khác', async () => {
  const { checkRetry, orderFormula } = await import('../app/src/sheetBundles.ts')
  const group = R.expandOrder(BUNDLE).map((o, i) => ({
    ...R.buildRow(o, {}, S), done: true, sheetRow: 1790 + i, labelLink: 'pdf', tracking: '000123',
  }))
  const values = group.map(r => {
    const cells = Array(22).fill('')
    cells[0] = r.buyer
    cells[1] = orderFormula(r.sheetRow)
    cells[4] = r.earning
    cells[10] = r.labelLink
    cells[21] = r.tracking
    return cells
  })
  assert.doesNotThrow(() => checkRetry(group, values))
  for (const col of [0, 1, 4, 5, 10, 21]) {
    const changed = structuredClone(values)
    changed[1][col] = col === 5 ? 0 : 'other'
    assert.throws(() => checkRetry(group, changed))
  }
  assert.throws(() => checkRetry(group, []))
  assert.throws(() => checkRetry(group.slice().reverse(), values))
})

test('Sheet: filter chặn bundle đầu, bundle sau vẫn gộp, label khác nhau giữ nguyên', async () => {
  const { mergeWrittenBundles } = await import('../app/src/sheetBundles.ts')
  const row = { tracking: '000123', labelLink: 'pdf' }
  const calls = []
  const failures = await mergeWrittenBundles(
    [row, row, row, row, row, { ...row, labelLink: 'other' }], 1790,
    [0, 2, 4].map(start => ({ start, n: 2 })),
    async first => {
      calls.push(first)
      if (first === 1790) throw new Error('sorted filter view')
    },
  )
  assert.deepEqual(calls, [1790, 1792])
  assert.match(failures.get(1790), /Gộp lại/)
  assert.match(failures.get(1794), /không khớp/)
  assert.equal(failures.size, 2)
})

test('giao diện mặc định sáng, đăng nhập và app chỉ dùng tối khi đã chọn', () => {
  const vm = require('node:vm')
  const scripts = file => [...fs.readFileSync(path.join(__dirname, '../app', file), 'utf8')
    .matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])
  const login = scripts('middleware.ts')
  const [app] = scripts('index.html')
  const store = new Map()
  function open(code) {
    const button = { setAttribute() {} }
    const documentElement = { dataset: {} }
    vm.runInNewContext(code, {
      document: { documentElement, getElementById: () => button },
      localStorage: { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) },
    })
    return { button, dark: documentElement.dataset.theme === 'dark' }
  }
  const page = open(login.join('\n'))
  assert.equal(page.dark, false)
  assert.equal(open(app).dark, false)
  page.button.onclick()
  assert.equal(open(app).dark, true)
  assert.equal(open(login.join('\n')).dark, true)
  page.button.onclick()
  assert.equal(open(app).dark, false)
})

test('bundle ưu tiên gộp thật, chỉ chạy giả lập khi lỗi và báo nếu cả hai thất bại', async () => {
  const { preferRealMerge } = await import('../app/src/sheetBundles.ts')
  const calls = []
  const simulate = async () => { calls.push('format') }
  assert.equal(await preferRealMerge(async () => { calls.push('merge') }, simulate), 'real')
  assert.deepEqual(calls, ['merge'])
  const blocked = async () => { calls.push('blocked'); throw new Error('sorted filter view') }
  assert.equal(await preferRealMerge(blocked, simulate), 'simulated')
  assert.deepEqual(calls, ['merge', 'blocked', 'format'])
  await assert.rejects(preferRealMerge(blocked, async () => { throw new Error('protected') }), /protected/)
})

test('gộp giả lập chỉ định dạng sáu cột, giữ dòng đầu, công thức và dữ liệu tiền', async () => {
  const { simulatedRequests } = await import('../app/src/sheetBundles.ts')
  const row = { buyer: 'buyer', labelLink: 'pdf', tracking: '000123' }
  const group = [row, row, row]
  const green = { rgbColor: { green: 0.5 } }
  const grid = group.map(() => {
    const cells = Array.from({ length: 22 }, () => ({}))
    for (const [i, value] of [[0, 'buyer'], [1, 'ID'], [10, 'pdf'], [21, '000123']])
      cells[i] = { effectiveValue: { stringValue: value } }
    return cells
  })
  grid[0][1].effectiveFormat = { backgroundColorStyle: green }
  const requests = simulatedRequests(7, 1790, group, grid)
  const borders = requests.filter(r => r.updateBorders).map(r => r.updateBorders)
  assert.deepEqual(borders.map(b => b.range.startColumnIndex), [6, 7, 10, 11, 16, 27])
  assert.ok(borders.every(b => b.innerHorizontal.style === 'NONE' && b.range.startRowIndex === 1789 && b.range.endRowIndex === 1792))
  const formats = requests.filter(r => r.repeatCell).map(r => r.repeatCell)
  assert.equal(formats.length + borders.length, requests.length)
  assert.ok(formats.every(f => f.fields.startsWith('userEnteredFormat.')))
  const hidden = formats.filter(f => f.fields.endsWith('numberFormat'))
  assert.deepEqual(hidden.map(f => f.range.startColumnIndex), [6, 7, 16, 27])
  assert.ok(hidden.every(f => f.range.startRowIndex === 1790 && f.range.endRowIndex === 1792))
  assert.deepEqual(formats.find(f => f.range.startColumnIndex === 7).cell.userEnteredFormat.backgroundColorStyle, green)
  assert.throws(() => simulatedRequests(7, 1790, group, grid.slice(1)))
  for (const i of [0, 1, 10, 21]) {
    const moved = structuredClone(grid)
    moved[1][i].effectiveValue.stringValue = 'different'
    assert.throws(() => simulatedRequests(7, 1790, group, moved))
  }
})

const demoRows = () => R.expandOrder(BUNDLE).map((o, i) => ({
  ...R.buildRow(o, {}, S), cost: i ? '9,49' : '5,49', color: 'Black',
  tracking: '000123', label: { cropped: new Uint8Array([1]) },
}))
function demoSheet(revision) {
  const cells = (...values) => values.map(formattedValue => ({ formattedValue }))
  return F.sheetState(7, revision, [
    cells('Date', '29/11/2026'), cells('Buyer', BUNDLE.buyer),
    [{ formattedValue: 'Tracking' }, { formattedValue: '000 123', note: 'Posh Fulfill ID: old' }],
    cells('Label', 'pdf', '', 'other-pdf'),
  ])
}
test('1.5: chặn theo ID gốc hoặc tracking, cùng khách cùng ngày chỉ cảnh báo', () => {
  const state = demoSheet()
  const row = demoRows()[0]
  assert.equal(state.nextRow, 5)
  assert.equal(state.history[0].order, 'old')
  assert.equal(state.history[0].label, 'pdf')
  assert.match(F.duplicate(row, state), /Tracking/)
  const next = { ...row, tracking: '456' }
  assert.equal(F.duplicate(next, state), '')
  assert.match(F.buyerWarning(next, state), /cùng ngày/)
  assert.equal(F.buyerWarning({ ...next, date: '2025-11-29' }, state), '')
  assert.match(F.duplicate({ ...next, order: { ...next.order, baseId: 'old' } }, state), /Order ID/)
})
test('1.5: từng lượt ghi thay đúng phiên bản trong cùng batch, giữ ROI, công thức và tracking có số 0', () => {
  const rows = R.prepareWrite(demoRows()).rows
  const requests = F.sheetRequests(demoSheet('old-revision'), rows, S)
  assert.deepEqual(requests[0], { deleteNamedRange: { namedRangeId: 'old-revision' } })
  const named = requests[1].addNamedRange.namedRange
  assert.equal(named.name, F.revisionName(7))
  assert.equal(named.range.startRowIndex, 4)
  assert.equal(named.range.endRowIndex, 6)
  assert.ok(F.sheetRequests(demoSheet(), rows, S)[0].addNamedRange)
  const updates = requests.slice(2).map(x => x.updateCells)
  const at = (i,c) => updates.find(x => x.start.rowIndex === i && x.start.columnIndex === c).rows[0].values
  assert.equal(at(4,27)[0].userEnteredValue.stringValue, '000123')
  assert.equal(at(4,27)[0].note, 'Posh Fulfill ID: ' + BUNDLE.orderId)
  assert.match(at(4,3)[4].userEnteredValue.formulaValue, /SUBSTITUTE\(G5/)
  assert.equal(at(4,3)[8].userEnteredValue.numberValue, 14.98)
  assert.deepEqual(at(5,3)[7], {})
  assert.equal(at(5,3).length, 8)
  assert.ok(updates.every(x => x.start.columnIndex > 12 || x.start.columnIndex + x.rows[0].values.length <= 12))
})
test('1.5: bundle có đúng một label và một tổng khi xuất, giữ cả đơn nếu thiếu một áo', () => {
  const rows = demoRows()
  const plan = F.planOrders([rows], S)
  assert.equal(plan.ready.length, 1)
  assert.equal(plan.output.length, 2)
  assert.deepEqual(plan.output.map(r => [r.earning, r.cost]), [['33.6','14.98'],['','']])
  assert.equal(F.planOrders([rows.slice(1)], S).output.length, 0)
  for (const change of [{ color: '' }, { tracking: 'other' }, { label: {} }, { cost: 'abc' }, { done: true }])
    assert.equal(F.planOrders([[rows[0], { ...rows[1], ...change }]], S).ready.length, 0)
})
test('1.5: trùng trong cùng lượt bị chặn kể cả khi lọc ẩn đơn kia', () => {
  const rows = demoRows()
  const other = [{ ...rows[0], key: 'other', order: { orderId: 'other' } }]
  assert.equal(F.planOrders([rows], S, [rows, other]).ready.length, 0)
  assert.equal(F.planOrders([rows], S, [rows, rows]).ready.length, 0)
})
test('1.6: tìm theo ID, tracking, tên mẫu và lọc không làm tách bundle', () => {
  const group = demoRows()
  const show = change => F.matches(group, { ...F.initial, ...change }, new Map())
  for (const q of [BUNDLE.orderId, BUNDLE.buyer.toUpperCase(), '00123', 'Pastel']) assert.ok(show({ q }))
  assert.ok(show({ status: 'bundle', type: 'Sweatshirt', shop: BUNDLE.shop, date: BUNDLE.date }))
  assert.ok(show({ status: 'design' }))
  assert.equal(show({ tech: 'invalid' }), false)
  assert.equal(show({ status: 'done' }), false)
  assert.equal(F.matches(group.map(r => ({ ...r, done: true })), { ...F.initial, hideDone: true }, new Map()), false)
})
test('1.6: sửa hàng loạt bảo vệ dòng đã ghi, giữ cost nhập tay và đánh dấu màu thủ công', () => {
  const [r] = demoRows()
  const done = { ...r, done: true }
  assert.equal(F.patchItem(done, 'tech', 'ABC', S), done)
  assert.equal(F.patchItem(r, 'color', 'Red', S).colorSrc, 'tay')
  assert.equal(F.patchItem(r, 'type', 'Hoodie', S).cost, r.cost)
  assert.equal(F.patchItem({ ...r, cost: '' }, 'type', 'Hoodie', { ...S, costs: { 'Hoodie|L': '12' } }).cost, '12')
})

test('1.5: bảo vệ dữ liệu nhập tay dù các cột xác định dòng trống chưa có nội dung', () => {
  const row = Array(27).fill('')
  row[6] = '=F10'
  row[10] = '=L9'
  row[11] = 'ROI'
  row[12] = 1
  assert.doesNotThrow(() => F.verifyDestination(10, [row]))
  for (const j of [0,6,10,12,13,25,26]) {
    const changed = [...row]
    changed[j] = 0
    assert.throws(() => F.verifyDestination(10, [row, changed]), /Dòng 11/)
  }
})
