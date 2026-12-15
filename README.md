# Posh NFG (extension) + Posh Fulfill (web app)

Extension **Posh NFG** (tên cũ Posh Fulfill, đổi ở 1.0.0): lấy đơn & tải label, đăng listing, hộp thư khách (comment listing + bundle + tin nhắn đơn), nhắn theo trạng thái, bundle + offer, **auto follow** (follow lại người follow/share/like shop; tự follow khi community share bằng posh-auto), danh sách "Cần xử lý" + thống kê trong bảng điều khiển và số trên icon.

## Auto follow (1.1.0)
Bảng điều khiển → **Auto follow**, hoặc mở `https://poshmark.com/news/follow#pf-follow-run` (dùng được cho lịch tự chạy; trạng thái ở `<html data-pf-follow-status / data-pf-follow-done>`). Cài đặt ở tab ⚙️: nguồn (người follow / share / like), mỗi lượt 40, mỗi ngày 120, trong 3 ngày. Khi skill posh-auto chạy community share, extension tự follow closet đang được share. Gặp captcha hoặc thông báo giới hạn là tự dừng và báo trong "Cần xử lý".

## Bấm để chạy (1.3.0)
Không còn lịch tự chạy, giảm giá listing, offer to likers hay file báo cáo (người dùng bỏ 29-11-2026). Mọi việc bấm ở bảng điều khiển › **Việc nhanh**: Lấy đơn & tải label · Quét hộp thư · Mở hộp thư · Nhắn theo trạng thái · Bundle + offer · Xử lý offer khách (giá listing − $2: ≥ thì Accept, < thì Counter) · Auto follow. Danh sách "Cần xử lý" (khiếu nại, đơn trễ, đã hứa khách, chưa trả lời…) và thống kê xem ngay trong bảng điều khiển + số trên icon, không ghi file.

## Phát triển v1

Thư mục chính là `~/Documents/posh-fullfill-v1` (web 1.6.0, extension Posh NFG 1.4.9). Xem [bản đồ mã nguồn](AGENTS.md) để tìm file theo chức năng và [hướng dẫn vận hành](HUONG-DAN-TEAM.md) cho team.

Dùng Node 24. Chạy tại thư mục gốc, cài phụ thuộc bằng `npm --prefix app ci` trên máy mới. Cấu hình riêng đặt trong `app/.env.local` theo `app/.env.example`.

| Lệnh | Phạm vi |
| --- | --- |
| `npm run dev` | Mở web app cục bộ |
| `npm test` | Test nội bộ web và extension |
| `npm run check` | Test nội bộ, lint và build web |
| `npm run check:all` | Thêm kiểm thử tích hợp với Python 3, POD Data, pod-mockup và posh-auto |

Test tích hợp tìm `pod-data-extension` và `pod-mockup` trong `../Build Tool`, tìm `posh-data` và `posh-auto` trong `../Auto fill`. Có thể đặt `POSH_BUILD_DIR` và `POSH_AUTO_DIR` bằng đường dẫn tuyệt đối để thay đổi hai vị trí này.

## Luồng xử lý đơn

Tự fulfill đơn Poshmark: **extension (SunBrowser)** lấy đơn + tải label → **web app (Chrome)** cắt label 4×6, đọc tracking từ mã vạch, điền catalog → upload Drive + ghi tab Team.

```
SunBrowser: Seller Hub → Sales → panel "Posh Fulfill" → Quét đơn → Tải label đã chọn
   ⇒ ~/Documents/Fullfill/<dd-mm-yyyy>/<shop>/  (orders.json + <order_id>.pdf)
Chrome: web app → kéo thả thư mục ngày (cả 2 shop một lần) → sửa ô đỏ (lần đầu) → Upload Drive + ghi Sheet
```

## 1. Cài extension vào SunBrowser (mỗi profile shop)
1. Mở `chrome://extensions` trong profile SunBrowser của shop → bật **Developer mode**.
2. **Load unpacked** → chọn thư mục `extension/`.
3. SunBrowser → Settings → Downloads → Location = `~/Documents/Fullfill` (mỗi profile, 1 lần).
4. Mở `https://poshmark.com/seller-hub/sales` → góc phải dưới có panel **Posh Fulfill**.

## 2. Web app
Bản online: **https://posh-fulfill.vercel.app** (Vercel project `posh-fulfill`).

### Đăng nhập (cổng chặn)
`app/middleware.ts` (Vercel Routing Middleware) chặn mọi trang/file khi chưa đăng nhập. Tài khoản/mật khẩu nằm ở biến môi trường Vercel `PF_USER`, `PF_PASS` (không có trong code), `PF_SECRET` ký cookie. Đổi mật khẩu: `vercel env rm PF_PASS` rồi `vercel env add PF_PASS production` và deploy lại — mọi phiên cũ tự hết hạn. Chạy local (`npm run dev`) không có cổng này.

### Chạy local
```bash
cd app && npm install && npm run dev
```
Cần `app/.env.local` với `VITE_GOOGLE_CLIENT_ID=...`.

### Lưu catalog + cài đặt
**Không bao giờ tạo tab trong sheet Team** (không được phép).
- Mặc định: lưu trong trình duyệt của từng máy.
- Dùng chung cho team: tạo 1 file sheet riêng, đặt `VITE_DATA_SHEET_ID=<id file đó>` (Vercel env + `.env.local`); app tự tạo tab `PF_Catalog` (mỗi dòng 1 listing, sửa tay được) và `PF_Settings` trong file đó.

### Google OAuth (đã làm)
Project Google Cloud `posh-fulfill`, chế độ Testing, bật Drive API + Sheets API.
- *Authorized JavaScript origins*: `http://localhost:5181`, `https://posh-fulfill.vercel.app`
- Thành viên mới: thêm email vào **Test users**.

### Deploy web app

Chạy `npm run check:all` từ thư mục gốc trước khi push. Khi GitHub nhận push lên `main`, Vercel tự build thư mục `app/` của dự án `posh-fulfill`. Kiểm tra mã commit và trạng thái Ready trong [Deployments](https://vercel.com/miu-f949/posh-fulfill/deployments) rồi mở [web app](https://posh-fulfill.vercel.app). Extension được cập nhật riêng trong SunBrowser.

### Chế độ tự chạy (0.3.2, cho tác vụ theo lịch của Claude)
Mở `https://poshmark.com/seller-hub/sales#pf-auto-run` → extension tự quét và tải label **mọi đơn chưa ship** (không hỏi `confirm()`, vì Claude không được bấm hộp alert/confirm của trình duyệt). Trạng thái đọc ở `document.documentElement.dataset`: `pfVersion`, `pfShop`, `pfCount`, `pfStatus`, `pfDone='1'` khi xong. Tác vụ `poshmark-fulfill` (9h30) dùng chế độ này; phần web app (Kết nối Google → kéo thư mục → Ghi) vẫn do người làm.

## 3. Đăng listing (extension 0.3.1)
Bấm **icon Posh Fulfill** trên thanh extension của SunBrowser → mở cửa sổ **Đăng listing** (để mở trong lúc chạy).

Lần đầu mỗi profile:
1. **Chọn thư mục posh-data** = `~/Documents/Auto fill/posh-data` (đọc `config.json`: giá, size, ảnh chart; ghi `ledger.json` dùng chung với plugin posh-auto → không đăng trùng dù đăng bằng extension hay Claude).
2. Chọn **shop của profile** → **Chọn thư mục ảnh shop** (`HT22` cho trudismith965, `DE40` cho danielle78999). Phải hiện "đủ size chart, color chart, thank-you".

Mỗi lần đăng:
1. **Chọn thư mục ngày** dd-mm-yyyy (vd `Downloads/POD-Data/27-11-2026`; `listings.txt` ở gốc hoặc trong `mockup/`).
2. Nhập số mẫu → **Chọn ngẫu nhiên** (bỏ mẫu đã có trong ledger, theo key `<ngày>|<ảnh>` hoặc trùng tiêu đề).
3. **Bắt đầu đăng**: mỗi mẫu mở `/create-listing` ở cửa sổ chính → 5 ảnh (2 mockup → size chart → color chart → thank-you) → điền form bằng `lister/posh-lib.js` (bản copy từ plugin posh-auto) → tự kiểm tra (giá, giá gốc, số lượng S3/M5/L5/XL3, danh mục) → List → tìm URL trên closet → ghi ledger → nghỉ ngẫu nhiên `listing_pause_s`.
- **Chạy song song 2 shop được** (mỗi profile một cửa sổ, cùng thư mục ngày). Mỗi shop chỉ ghi file riêng `posh-data/ext-<shop>.json` (trình duyệt không khoá được file, 2 profile cùng sửa `ledger.json` sẽ đè nhau); khi đọc thì gộp `ledger.json` + mọi `ext-*.json` + `plan-*.json` (chỗ giữ của skill posh-auto, < 24 giờ).
  - Bấm **Chọn ngẫu nhiên** = giữ chỗ ngay (`status:'reserved'`, `since`, `at`). Hai shop giữ trùng một mẫu: `since` sớm hơn thắng, bên kia tự nhả và tự chọn bù (tối đa 4 lượt).
  - Trước mỗi mẫu kiểm tra lại + gia hạn `at`; chỗ giữ quá 6 giờ (lỡ đóng cửa sổ) coi như trống. Lỗi/dừng → trả mẫu. Đã bấm List mà không chắc đã lên → `status:'check'`, chặn mãi tới khi người kiểm tra (xoá dòng đó trong `ext-<shop>.json` nếu listing chưa lên).
  - Đăng xong ghi `ext-<shop>.json` và ghi thêm vào `ledger.json`. `posh.py pick` (posh-auto) đọc cả `ext-*.json`.
- Dừng ngay khi gặp CAPTCHA, sai shop, không thấy listing sau khi List (kiểm tra tay trước khi đăng lại), hoặc 2 mẫu lỗi liên tiếp.
- Sửa `posh-lib.js` trong plugin posh-auto thì copy lại vào `extension/lister/`.

## Cột ghi vào sheet
B Month · C Date · D Team · E Seller · F Tên acc · G ID Cus. · H công thức ID Order (app ghi lại đúng công thức) · I Size · J Color · K Earning · L Cost (nếu có) · (M ROI, không ghi) · N SL=1 · P Loại · Q Label · R Công nghệ in · S/T Design MT/MS · U Mockup MT (ảnh listing) · V Mockup MS · W Image MT để trống · X Sleeve Left · Y Sleeve Right · Z Variant · AA Note · AB Tracking (đổi từ Z sang AB ngày 08-12-2026).

## Web 1.5.0 — ghi và phục hồi

- App xét các cột C, G, Q và AB, đọc lại trước khi ghi và kiểm tra vùng B:AB. Cột M giữ nguyên. App cho phép công thức mẫu B/H/L và SL = 1 ở N.
- Mỗi lần ghi thay vùng có tên `PF_WRITE_V1_<sheetId>` trong cùng yêu cầu batchUpdate với dữ liệu. Dành tên này cho app. Khi hai máy cùng dùng phiên bản mới, lượt ghi gặp xung đột cần thử lại. Sửa tay và phiên bản cũ không tham gia cơ chế này.
- Order ID gốc nằm trong ghi chú AB của đơn mới. Đơn cũ chưa có ghi chú được đối chiếu bằng tracking. Trùng tên khách và ngày sẽ hiện cảnh báo lúc xác nhận.
- Thử lại trên cùng trình duyệt để dùng lại PDF. App lưu trạng thái trong IndexedDB, giữ ID Drive theo đơn, tracking và dấu kiểm tra PDF trên máy.
- Thống kê, tải PDF, CSV, Copy và ghi Sheet xét cả bundle. Thiếu một áo thì giữ cả đơn.

## Web 1.6.0 — thao tác với bảng

Chọn thẻ thống kê, tìm theo tên khách, tracking, Order ID hoặc tiêu đề. Lọc thêm theo shop, loại áo, công nghệ và ngày. Kết quả giữ cả bundle. Các nút ghi và xuất áp dụng cho đơn đủ điều kiện đang lọc. Ô chọn dùng để sửa hàng loạt. Bấm nhãn Bundle để thu gọn, Enter hoặc Shift+Enter để chuyển ô. Cột hiển thị và tuỳ chọn ẩn đơn đã ghi lưu theo trình duyệt. Mở Lịch sử fulfill để xem các dòng có tracking trên Sheet.
