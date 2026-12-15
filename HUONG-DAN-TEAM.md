# 📦 Posh Fulfill — Hướng dẫn cài & dùng

Fulfill đơn Poshmark trong vài cú bấm: **extension** lấy đơn + tải label, **web app** cắt label, đọc tracking, upload Drive và ghi sheet Team.

| Thành phần | Chạy ở đâu | Làm gì |
|---|---|---|
| Extension **Posh Fulfill** | SunBrowser (profile của shop) | Quét đơn chưa ship, tải label, lưu thông tin đơn |
| Web app **https://posh-fulfill.vercel.app** | Chrome thường | Cắt label 4×6, đọc tracking, upload Drive, ghi sheet |
| File **Posh Fulfill Data** | Google Sheet | Catalog (màu, design…) + cài đặt dùng chung cả team |

---

## 1. Trước khi bắt đầu (gửi admin)

Gửi admin **email Google** bạn sẽ dùng để đăng nhập app. Admin sẽ:

- [ ] Thêm email vào **Test users** của Google Cloud (không có bước này sẽ bị lỗi *403 access_denied*)
- [ ] Chia sẻ file **Posh Fulfill Data** — quyền *Người chỉnh sửa*
- [ ] Chia sẻ thư mục Drive **Poshmark** và sheet **Team** — quyền *Người chỉnh sửa*
- [ ] Gửi bạn file **PoshFulfill-extension-0.2.1.zip**

---

## 2. Cài đặt (mỗi máy làm 1 lần)

### Bước 1 — Giải nén extension
1. Tải file `PoshFulfill-extension-0.2.1.zip` về.
2. Bấm đúp để giải nén → được thư mục **PoshFulfill-extension**.
3. Chuyển thư mục này vào **Documents** (đừng để ở Downloads, lỡ xoá là extension mất).

### Bước 2 — Đặt thư mục tải về của SunBrowser
Làm cho **từng profile shop**:
1. Mở profile shop trong SunBrowser, gõ vào thanh địa chỉ: `chrome://settings/downloads`
2. **Location** → **Change** → tạo/chọn thư mục **Documents/Fullfill**
3. **Tắt** "Ask where to save each file before downloading"

> 💡 Label và thông tin đơn sẽ tự vào `Documents/Fullfill/<ngày>/<tên shop>/`

### Bước 3 — Cài extension vào SunBrowser
Làm cho **từng profile shop**:
1. Gõ `chrome://extensions`
2. Bật **Developer mode** (góc phải trên)
3. Bấm **Load unpacked** → chọn thư mục **Documents/PoshFulfill-extension**
4. Thấy thẻ **Posh Fulfill – Lấy đơn**, phiên bản **0.2.1** là xong

### Bước 4 — Đăng nhập web app
1. Mở **https://posh-fulfill.vercel.app** bằng **Chrome thường**
2. Bấm **Đăng nhập Google** (góc phải trên) → chọn email đã gửi admin
3. Gặp *"Google hasn't verified this app"* → bấm **Continue**, tick đủ quyền **Drive** và **Sheets**
4. Góc trên hiện **"Lưu: Google Sheet (dùng chung)"** là thành công

---

## 3. Dùng hằng ngày

### A. Lấy đơn & tải label — trong SunBrowser
1. Mở profile shop → vào **https://poshmark.com/seller-hub/sales**
2. Góc phải dưới có bảng **Posh Fulfill** → kiểm tra ô **Shop** đúng tên closet
3. Bấm **Quét đơn** → đơn chưa ship được tick sẵn (ghi "Cần ship")
4. Bỏ tick đơn nào chưa muốn ship → bấm **Tải label đã chọn** → **OK**
5. Chờ đến khi bảng báo **"Xong: N/N label"** và đường dẫn thư mục

> ⚠️ **Tải label = Poshmark chuyển đơn sang Shipped.** Chỉ tick đơn thật sự sẽ gửi.
> Làm lần lượt cho từng shop — các shop cùng ngày vào chung thư mục ngày.

### B. Fulfill — trong web app (Chrome)
1. Mở **https://posh-fulfill.vercel.app**, **Đăng nhập Google** nếu chưa
2. Mở Finder → **Documents/Fullfill** → **kéo cả thư mục ngày** (vd `26-11-2026`) vào ô **"Kéo thư mục đơn vào đây"**
3. Chờ app cắt label + đọc tracking (vài giây/đơn)
4. Kiểm tra bảng:
   - Ô **viền đỏ** = còn thiếu → điền vào (màu, size…)
   - Lần đầu gặp mẫu mới: điền **Màu / Loại / CN in / Design MT / MS** → app **tự nhớ**, lần sau tự điền
5. Bấm **Upload Drive + ghi Sheet** → đọc kỹ hộp xác nhận (số dòng, buyer, tracking) → **OK**
6. Dòng chuyển mờ, có **✓ dòng XXXX · label** là xong

### App tự điền gì?

| Cột sheet | Lấy từ |
|---|---|
| Month, Date | Ngày đặt đơn |
| Team, Seller | Cài đặt |
| Tên acc | Shop → mã acc (vd danielle78999 = DE40) |
| ID Cus. | Buyer trên Poshmark |
| ID Order | Công thức của sheet (app tự ghi) |
| Size, Earning | Poshmark |
| Color | Catalog → nếu chưa có thì đoán từ tên listing |
| Cost | Bảng giá vốn trong Cài đặt (Loại + Size) |
| Loại | Catalog → hoặc đoán từ tên (Hoodie / Sweatshirt / Classic T-Shirt) |
| Label | Link file label trên Drive (thư mục `dd/mm/yyyy`) |
| CN in, Design MT/MS, Mockup MS, Variant | Catalog |
| Mockup MT | Ảnh listing Poshmark |
| Tracking | Đọc từ mã vạch label |

---

## 4. Các nút khác trong web app

**Web 1.6.0** · Tải lại trang trên các máy trước khi làm chung. Khi gặp lỗi, dùng **Thử lại** trên cùng trình duyệt. Nếu cùng khách mua nhiều đơn trong ngày, so tracking ở bước xác nhận. Nếu app báo trùng, mở **Lịch sử fulfill** để xem dòng gốc.

**Bộ lọc quyết định các đơn được ghi và xuất**. Một áo khớp thì bảng hiện cả bundle. Ô chọn đầu dòng chỉ dùng cho sửa hàng loạt. Cột hiển thị cho phép ẩn bớt cột hoặc ghim thêm một cột cạnh Đơn hàng. Xoá toàn bộ danh sách áp dụng cả với các đơn bị ẩn.

| Nút | Dùng khi |
|---|---|
| **Copy dòng** | Muốn tự dán vào sheet (dán vào cột B) |
| **Tải CSV** | Cần file CSV các đơn đủ thông tin |
| **Tải label đã cắt** | Muốn in label 4×6 ngay |
| **Xoá danh sách** | Làm lượt mới |
| Tab **Catalog** | Xem/sửa/xoá mẫu đã nhớ (cũng sửa được trong tab `PF_Catalog` của file Posh Fulfill Data) |
| Tab **Cài đặt** | Mã acc theo shop, giá vốn, sheet/Drive đích — **dùng chung cả team, sửa cẩn thận** |

---

## 5. Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Không thấy bảng Posh Fulfill trên Poshmark | Kiểm tra đang ở trang Seller Hub → Sales; vào `chrome://extensions` bấm ⟳ Reload, tải lại trang |
| Quét đơn không ra đơn | Cuộn trang Sales cho hiện hết đơn rồi quét lại |
| Báo "quá 60 giây chưa tải được label" | Mở đơn đó trên Poshmark, tải label tay, bỏ file vào đúng thư mục ngày/shop |
| Bảng báo ⚠ "Chưa vào Documents/Fullfill" | Làm lại **Bước 2** (thư mục tải về) cho profile đó |
| Đăng nhập báo **403 access_denied** | Nhờ admin thêm email vào Test users |
| Đăng nhập báo **no registered origin** | Báo admin (lỗi cấu hình Google) |
| Popup đăng nhập không mở | Cho phép popup cho posh-fulfill.vercel.app, bấm lại |
| Label "⚠ kiểm tra" / không đọc được tracking | Mở label xem, gõ tracking tay vào ô Tracking |
| ⚠ "Không ghi: tracking đã có ở dòng…" | Đơn đã ghi rồi — không cần làm gì |
| ⚠ "tạo từ extension bản cũ" | Reload extension (mục 6) rồi tải lại đơn |
| Ô ID Order (cột H) báo lỗi | Copy ô H dòng trên dán xuống, báo admin |

---

## 6. Cập nhật extension
Khi admin gửi bản mới:
1. Giải nén, **thay** thư mục **Documents/PoshFulfill-extension** bằng bản mới
2. SunBrowser → `chrome://extensions` → bấm **⟳ Reload** trên thẻ Posh Fulfill (mỗi profile)
3. Kiểm tra số phiên bản đã đổi

Web app tự cập nhật — chỉ cần tải lại trang (**Cmd+Shift+R**).
