# Cosmetics Shop — E-commerce

Website bán mỹ phẩm, viết theo dạng monorepo:

- **`server/`**: REST API bằng Express 5 + MongoDB (Mongoose 9)
- **`client/`**: giao diện bằng Next.js 16 (App Router) + Tailwind CSS 4 + Zustand

Đã xong:

- **Giai đoạn 1: Xác thực người dùng**
- **Giai đoạn 2: Dữ liệu sản phẩm và trang Admin cơ bản**
- **Giai đoạn 3: Phía khách xem sản phẩm**
- **Giai đoạn 4: Giỏ hàng và Đặt hàng**
- **Giai đoạn 5: Admin hoàn chỉnh**
- **Tính năng nâng cao: đánh giá sản phẩm, mã giảm giá, thanh toán MoMo**
- **Trợ lý AI tư vấn (đang làm):** bước 1 lớp gọi model chạy trên máy (Ollama + Qwen, miễn phí), bước 2 tool tìm sản phẩm, bước 3 vòng lặp trả lời, bước 4 API chat (stream), bước 5 khung chat trên web

---

## Mục lục

1. [Cài đặt và chạy](#1-cài-đặt-và-chạy)
2. [Đã làm và lịch sử commit](#2-đã-làm-và-lịch-sử-commit)
3. [Cách hoạt động của từng tính năng](#3-cách-hoạt-động-của-từng-tính-năng)
4. [Danh sách API](#4-danh-sách-api)
5. [Cấu trúc thư mục](#5-cấu-trúc-thư-mục)
6. [Kiểm thử](#6-kiểm-thử)
7. [Lưu ý khi triển khai production](#7-lưu-ý-khi-triển-khai-production)

---

## 1. Cài đặt và chạy

**Yêu cầu:** Node.js 20 trở lên (đang dùng 24) và Docker (để chạy MongoDB). Nếu đã có MongoDB thì không cần Docker.

```bash
# 1. Cài thư viện cho cả server và client
npm install
npm run install:all

# 2. Tạo file môi trường
cp server/.env.example server/.env
cp client/.env.example client/.env.local
#    -> Sửa JWT_SECRET trong server/.env thành chuỗi ngẫu nhiên dài:
#       node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

#    -> Điền CLOUDINARY_* trong server/.env nếu muốn upload ảnh (xem bảng biến môi trường)

# 3. Bật MongoDB (Docker)
npm run db:up

# 4. Nhập dữ liệu mẫu: 9 danh mục, 12 thương hiệu, 42 sản phẩm có biến thể
npm run seed

# 5. Chạy server (cổng 5000) và client (cổng 3000) cùng lúc
npm run dev
```

Sau đó mở http://localhost:3000. Trang quản trị ở http://localhost:3000/admin (cần tài khoản admin, xem bên dưới).

**Tạo tài khoản admin:** đăng ký tài khoản như bình thường trên web, rồi chạy:

```bash
npm run make-admin --prefix server -- email@cua-ban.com            # nâng lên admin
npm run make-admin --prefix server -- email@cua-ban.com --revoke   # hạ về user
```

### Biến môi trường

**`server/.env`**

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `NODE_ENV` | `development` | `production` bật cookie `Secure` và ẩn chi tiết lỗi 5xx |
| `PORT` | `5000` | Cổng của API |
| `MONGO_URI` | *(bắt buộc)* | Chuỗi kết nối MongoDB |
| `JWT_SECRET` | *(bắt buộc)* | Khóa ký access token. Production yêu cầu từ 32 ký tự trở lên |
| `ACCESS_TOKEN_EXPIRES_IN` | `15m` | Thời hạn access token |
| `REFRESH_TOKEN_DAYS` | `7` | Thời hạn refresh token (ngày) |
| `TRUST_PROXY` | `loopback` | Cấu hình `trust proxy` của Express để lấy IP thật (xem mục 7) |
| `CLOUDINARY_CLOUD_NAME` | *(trống)* | Lấy ở Cloudinary Console → Settings → API Keys. **Để trống thì API upload trả `503`**, các phần khác vẫn chạy |
| `CLOUDINARY_API_KEY` | *(trống)* | |
| `CLOUDINARY_API_SECRET` | *(trống)* | |
| `CLOUDINARY_FOLDER` | `cosmetics-shop` | Thư mục chứa ảnh trên Cloudinary. Server chỉ nhận và xóa ảnh nằm trong thư mục này. **Mỗi môi trường (dev, production) nên dùng một thư mục riêng** (xem mục 3.17) |
| `IMAGE_CLEANUP_INTERVAL_HOURS` | `24` | Chu kỳ job dọn ảnh mồ côi (giờ). `0` = tắt. Chỉ chạy khi đã cấu hình Cloudinary |
| `IMAGE_CLEANUP_MIN_AGE_HOURS` | `24` | Chỉ xóa ảnh mồ côi đã upload quá số giờ này |
| `STOREFRONT_URL` | *(trống)* | Địa chỉ Next.js mà Express gọi tới để xóa cache trang khách, ví dụ `http://localhost:3000` (mục 3.23) |
| `REVALIDATE_SECRET` | *(trống)* | Khóa bí mật, **giống hệt** biến cùng tên ở client, tối thiểu 16 ký tự. Trống thì trang khách tự cập nhật sau khoảng 1 phút |
| `MONGO_TRANSACTIONS` | `auto` | `auto`: đặt / hủy đơn dùng transaction nếu MongoDB hỗ trợ (replica set, Atlas). `off`: luôn tắt (mục 3.33) |
| `ORDER_AUTO_CANCEL_HOURS` | `72` | Tự hủy đơn "Chờ xác nhận" quá số giờ này (hoàn kho, gửi email). `0` = tắt (mục 3.30) |
| `ORDER_AUTO_CANCEL_INTERVAL_MINUTES` | `10` | Chu kỳ kiểm tra đơn quá hạn (phút), gồm cả đơn MoMo quá hạn thanh toán |
| `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY` | *(trống)* | Khóa MoMo. **Trống 1 trong 3 thì tắt MoMo**, khách chỉ thấy COD. Chạy thử: dùng khóa test công khai của MoMo ghi trong `server/.env.example` (mục 3.39) |
| `MOMO_ENDPOINT` | `https://test-payment.momo.vn` | Môi trường thử của MoMo. Production: `https://payment.momo.vn` |
| `MOMO_IPN_URL` | `PUBLIC_SITE_URL/api/payments/momo/ipn` | Địa chỉ MoMo gọi về báo kết quả, phải truy cập được từ Internet |
| `PAYMENT_TIMEOUT_MINUTES` | `30` | Quá số phút này chưa thanh toán MoMo thì đơn tự hủy, hoàn kho |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | *(trống)*, `587`, `false` | Máy chủ gửi email. **Để trống `SMTP_HOST` thì không gửi email**, chỉ ghi log (mục 3.31) |
| `MAIL_FROM` | `Cosmetics Shop <no-reply@cosmetics-shop.local>` | Người gửi hiển thị trong email |
| `PUBLIC_SITE_URL` | `http://localhost:3000` | Địa chỉ web khách mở được, dùng cho link "Xem đơn hàng" trong email |
| `AI_PROVIDER` | *(trống)* | Trợ lý AI. **Trống = tắt**, các phần khác vẫn chạy. `ollama` = model chạy trên máy (miễn phí), `mock` = trả lời mẫu, không cần Ollama. Giá trị khác: server không khởi động (mục 3.41) |
| `OLLAMA_URL` | `http://localhost:11434` | Địa chỉ Ollama |
| `OLLAMA_MODEL` | `qwen2.5:3b` | Model dùng. Phải tải trước: `ollama pull qwen2.5:3b`. `qwen2.5:7b` trả lời tốt hơn nhưng chậm hơn nhiều khi card đồ họa ít VRAM |
| `OLLAMA_NUM_CTX` | `8192` | Số token model đọc được mỗi lần. Ollama mặc định 4096, không đủ cho tool + lịch sử chat |
| `OLLAMA_KEEP_ALIVE` | `30m` | Giữ model trong bộ nhớ sau lần gọi cuối. Lần đầu nạp model mất 40–100 giây |
| `AI_TIMEOUT_SECONDS` | `120` | Thời gian tối đa cho 1 lần gọi model, quá thì báo `504` |
| `AI_MAX_CONCURRENT` | `2` | Số câu hỏi xử lý cùng lúc (model chạy máy làm từng câu một). Quá số này thì báo "trợ lý đang bận" (`429`) ngay, không để khách chờ rồi hết giờ |

**`client/.env.local`**

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `API_URL` | `http://localhost:5000` | Địa chỉ Express mà Next.js chuyển tiếp `/api/*` tới |
| `REVALIDATE_SECRET` | *(trống)* | Giống hệt `REVALIDATE_SECRET` ở server (mục 3.23) |

### Các lệnh (chạy ở thư mục gốc)

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy server và client cùng lúc |
| `npm test` | Chạy toàn bộ test của server rồi client |
| `npm run db:up` / `npm run db:down` | Bật / tắt MongoDB bằng Docker |
| `npm run seed` | Nhập dữ liệu mẫu. Chạy lại an toàn: cập nhật theo slug, không tạo bản trùng |
| `npm run seed:orders` | Tạo 30 khách mẫu + khoảng 165 đơn mẫu trải 12 tháng để dashboard có số liệu (mục 3.36). `npm run seed:orders -- --remove` để xóa. Bị chặn khi `NODE_ENV=production` |
| `npm run cleanup:images -- --dry-run` | Xem trước ảnh mồ côi trên Cloudinary sẽ bị xóa. Bỏ `--dry-run` để xóa thật (mục 3.17). Cũng làm được bằng nút trên trang `/admin` |
| `npm run ai:ping` | Hỏi thử trợ lý AI ngay trên terminal, chạy đúng luồng thật: model gọi tool, tool đọc MongoDB, model trả lời, chọn thẻ sản phẩm; in thời gian và số token (mục 3.41 – 3.43). `npm run ai:ping -- "câu hỏi"`; thêm `--verbose` để xem tham số tool |
| `npm run seed --prefix server -- --reset` | **Xóa toàn bộ** sản phẩm, danh mục, thương hiệu rồi nhập lại (bị chặn khi `NODE_ENV=production`) |

---

## 2. Đã làm và lịch sử commit

### 2.1 Đã làm theo từng giai đoạn

Phần này tóm tắt những gì đã làm. Cách làm chi tiết nằm ở mục 3.

#### Giai đoạn 1: Xác thực người dùng

**Server:**

- Model User: mật khẩu được băm bằng bcrypt, database không lưu mật khẩu gốc. API không bao giờ trả mật khẩu về.
- Đăng ký, đăng nhập:
  - Không ai tự đăng ký làm admin được: server bỏ qua `role` client gửi lên.
  - Sai mật khẩu và email chưa đăng ký báo cùng một câu, để người ngoài không dò được email nào đã có tài khoản.
  - Dữ liệu gửi lên được kiểm tra, sai thì báo lỗi theo từng ô.
- Phân quyền: `protect` (phải đăng nhập), `isAdmin` (phải là admin).
- Token lưu trong cookie httpOnly: JavaScript trên trình duyệt không đọc được, nên lỗi XSS cũng không lấy được token.
- Access token 15 phút + refresh token 7 ngày, hết hạn thì tự gia hạn. Phần an toàn:
  - Mỗi lần gia hạn thì cấp refresh token mới, token cũ không dùng được nữa.
  - Token cũ bị dùng lại (dấu hiệu bị đánh cắp): đăng xuất tài khoản khỏi mọi thiết bị.
  - Hai tab cùng gia hạn một lúc thì không bị đá ra.
- Đăng xuất (token bị vô hiệu thật trên server, không chỉ xóa ở trình duyệt) và đăng xuất khỏi mọi thiết bị.
- Đổi mật khẩu: các thiết bị khác bị đăng xuất ngay, không phải chờ token hết hạn.
- Giới hạn số lần thử: đăng nhập sai 5 lần / 15 phút, và 20 lần / giờ cho một email dù đổi IP; đăng ký 10 lần / giờ; đổi mật khẩu sai 5 lần / 15 phút.
- Code chia lớp: validator → service → controller → route.

**Giao diện:**

| Trang | Nội dung |
|---|---|
| `/register` | Báo lỗi từng ô, đăng ký xong đăng nhập luôn |
| `/login` | Báo sai mật khẩu, báo bị khóa tạm vì thử quá nhiều. Đăng nhập xong quay lại trang đang xem |
| `/profile` | Thông tin tài khoản, đổi mật khẩu, đăng xuất khỏi mọi thiết bị |

- Header hiện "Xin chào, {tên}" và nút Đăng xuất.
- Trang cần đăng nhập bị chặn ngay từ server Next (`proxy.js`), không bị chớp màn hình. Phiên hết hạn giữa chừng thì tự gia hạn ngầm; nhiều request hết hạn cùng lúc cũng chỉ gia hạn một lần.

#### Giai đoạn 2: Dữ liệu sản phẩm và trang Admin cơ bản

**Server:**

- Model danh mục, thương hiệu, sản phẩm. Sản phẩm có nhiều phân loại (thường là dung tích, ví dụ 35ml / 70ml); mỗi phân loại có giá, giá gốc (khi giảm giá), tồn kho và SKU riêng.
- Slug tự sinh từ tên tiếng Việt: "Kem Chống Nắng 50ml" thành `kem-chong-nang-50ml`. Sửa sản phẩm mà để trống slug thì giữ slug cũ, nên link đã chia sẻ không bị hỏng.
- SKU để trống thì tự sinh. SKU trùng với sản phẩm khác thì báo đúng ô của phân loại đó.
- Tìm sản phẩm không cần gõ dấu: "kem chong nang" vẫn ra "Kem chống nắng".
- API công khai chỉ trả sản phẩm đang bán. API admin nằm dưới `/api/admin/*`, kiểm tra quyền một lần ở đầu nên không route nào bị quên.
- Không xóa được danh mục / thương hiệu còn sản phẩm. Muốn tạm ngừng bán thì ẩn sản phẩm thay vì xóa.
- Upload ảnh lên Cloudinary: JPG, PNG, WEBP, AVIF, tối đa 5MB. Bỏ ảnh khỏi sản phẩm hoặc xóa sản phẩm thì ảnh trên Cloudinary bị xóa theo, trừ khi ảnh còn được nơi khác dùng.
- Script seed: 9 danh mục, 12 thương hiệu, 42 sản phẩm. Chạy lại nhiều lần không tạo bản trùng.
- Lệnh `make-admin` để nâng / hạ quyền admin.

**Giao diện:**

| Trang | Nội dung |
|---|---|
| `/admin` | Tổng quan: số sản phẩm (kèm số đang ẩn), danh mục, thương hiệu |
| `/admin/products` | Bảng sản phẩm, tìm kiếm, lọc trạng thái, ẩn / hiện, sửa, xóa. Hết hàng tô đỏ |
| `/admin/products/new`, `/admin/products/[id]/edit` | Form sản phẩm: nhiều ảnh (đổi thứ tự, ảnh đầu là ảnh chính), bảng phân loại thêm / xóa dòng |
| `/admin/categories`, `/admin/brands` | Thêm / sửa / xóa ngay trên một màn hình. Thương hiệu có logo |

- Upload nhiều ảnh song song, hiện % của từng ảnh. Ảnh đang upload thì chưa cho lưu.
- Header có nút "Trang quản trị" cho admin; admin đăng nhập xong vào thẳng `/admin`.
- User thường vào `/admin` bị đưa về trang chủ, gọi thẳng API admin bị từ chối (`403`).

#### Sau Giai đoạn 2

- **Dọn ảnh mồ côi:** ảnh đã upload lên Cloudinary nhưng không sản phẩm nào dùng (ví dụ admin upload rồi đóng tab) được dọn tự động mỗi 24 giờ, hoặc bằng lệnh `cleanup:images`, hoặc bằng nút trên trang `/admin` (xem trước rồi mới xóa). Chỉ xóa ảnh đã upload quá 24 giờ. Nếu định xóa quá nửa thư mục thì dừng lại, vì đó là dấu hiệu server đang trỏ nhầm database.
- **Tối ưu ảnh:** Cloudinary tự đổi cỡ, nén và trả WebP / AVIF theo trình duyệt. Điện thoại tải ảnh nhỏ, màn hình Retina tải ảnh nét. Ví dụ một ảnh 11,5 KB còn 1,1 KB.
- **Sửa lỗi:** form đăng nhập bị kẹt ở "Đang đăng nhập..." sau khi đăng xuất; xóa token cũ còn sót trong localStorage từ bản đầu.

#### Giai đoạn 3: Phía khách xem sản phẩm

**Server:**

- Sản phẩm có thêm loại da phù hợp, thành phần, cách dùng và số đã bán.
- Lọc theo danh mục, thương hiệu, loại da, khoảng giá. Trong một nhóm là "hoặc", giữa các nhóm là "và": `?brand=cocoon,klairs&skin=dau` là (Cocoon hoặc Klairs) và hợp da dầu.
- Sắp xếp: mới nhất, cũ nhất, giá tăng / giảm, tên, bán chạy.
- Khách tự sửa URL linh tinh cũng không làm hỏng trang: giá trị lạ bị bỏ qua.
- Sản phẩm liên quan (tối đa 8): ưu tiên cùng danh mục, rồi cùng thương hiệu, rồi cùng loại da. Không lặp, không có sản phẩm đang ẩn.
- Dữ liệu mẫu có thêm loại da, thành phần, cách dùng (là dữ liệu mẫu, không phải thông tin chính thức của hãng).

**Giao diện:**

| Trang | Nội dung |
|---|---|
| `/` | Banner, chọn nhanh loại da, 8 sản phẩm mới, 8 sản phẩm bán chạy, thương hiệu |
| `/products` | Thanh lọc bên trái, chip bộ lọc đang bật, "Xóa tất cả", sắp xếp, phân trang |
| `/products/[slug]` | Gallery ảnh; chọn phân loại thì đổi giá, % giảm, tồn kho, SKU; tab Mô tả / Thành phần / Cách dùng; sản phẩm liên quan |

- Bộ lọc nằm trên URL: chia sẻ link, bookmark, bấm Back đều giữ đúng bộ lọc. Lọc vẫn chạy khi JavaScript chưa tải xong.
- HTML trả về đã có sẵn sản phẩm (tốt cho SEO). Dữ liệu được cache khoảng 1 phút.
- Sản phẩm không tồn tại thì hiện trang "Không tìm thấy sản phẩm". API sập thì hiện thông báo kèm nút "Thử lại".
- Trên điện thoại, thanh lọc gập lại sau nút "Bộ lọc".
- Form sản phẩm ở trang admin có thêm ô loại da, thành phần, cách dùng.

#### Sau Giai đoạn 3

- **Trang khách cập nhật ngay khi admin lưu:** admin sửa giá thì khách mở trang tiếp theo thấy giá mới ngay, không phải đợi cache 1 phút. Nếu server Next không phản hồi thì thao tác của admin vẫn thành công, trang khách tự cập nhật sau khoảng 1 phút.

#### Giai đoạn 4: Giỏ hàng và Đặt hàng

**Server:**

- Model Cart: mỗi tài khoản một giỏ, lưu trên server. Giỏ chỉ lưu sản phẩm, phân loại và số lượng; giá luôn đọc mới từ DB, nên admin đổi giá thì giỏ hiện giá mới.
- Model Order: mã đơn dạng `DH261127K3F9QZ`. Đơn chụp lại tên, phân loại, giá và ảnh tại lúc mua, cùng địa chỉ giao hàng. Đơn có trạng thái và lịch sử trạng thái.
- API giỏ hàng: thêm, sửa số lượng, xóa.
  - Kiểm tra tồn kho tính cả số đã có trong giỏ, ví dụ "Chỉ còn 5 sản phẩm (giỏ hàng đã có 4)".
  - Từng dòng có trạng thái: còn hàng / không đủ / hết hàng / ngừng bán.
- API tạo đơn: lấy giá từ DB (bỏ qua giá client gửi), kiểm tra tồn kho, trừ kho, lưu giá tại thời điểm mua, xóa giỏ. Phần an toàn:
  - Hai khách mua món cuối cùng lúc: chỉ một người mua được, kho không bị âm.
  - Bấm "Đặt hàng" hai lần: chỉ tạo một đơn.
  - Lỗi giữa chừng: hoàn kho và trả các món về giỏ.
  - Giá đổi trong lúc khách đang thanh toán: báo lỗi kèm tổng tiền mới, không âm thầm tính giá khác.
  - Giới hạn 10 lần đặt hàng / 10 phút / tài khoản.
- Hủy đơn: chỉ khi đơn còn "Chờ xác nhận". Hủy thì hoàn kho, và bấm hủy hai lần cũng chỉ hoàn kho một lần.
- Hồ sơ: sửa họ tên, số điện thoại (`+84 912…` được lưu thành `0912…`). Sổ địa chỉ tối đa 10 địa chỉ, luôn có một địa chỉ mặc định.
- Admin sửa sản phẩm bằng form mở từ trước khi có đơn hàng trừ kho: server báo cần tải lại, không để tồn kho cũ trong form ghi đè số đã bị trừ.

**Giao diện:**

- Trang chi tiết sản phẩm có ô số lượng và nút "Thêm vào giỏ hàng". Khách chưa đăng nhập bấm nút thì được đưa sang đăng nhập rồi quay lại đúng sản phẩm.
- Header: icon giỏ hàng có badge số lượng, và link "Đơn hàng".

Các trang mới:

| Trang | Nội dung |
|---|---|
| `/cart` | Sửa số lượng, xóa, cảnh báo hết hàng, gợi ý "mua thêm X để miễn phí giao hàng" |
| `/checkout` | Chọn địa chỉ trong sổ (chọn sẵn địa chỉ mặc định) hoặc nhập địa chỉ mới, ghi chú, COD |
| `/checkout/success` | Trang đặt hàng thành công |
| `/orders` | Lịch sử đơn |
| `/orders/[mã]` | Chi tiết đơn, hủy đơn kèm lý do |
| `/profile` | Sửa thông tin cá nhân, sổ địa chỉ, đổi mật khẩu (giữ như cũ) |

#### Sau Giai đoạn 4

- **Trang quản lý đơn cho admin** (`/admin/orders`): lọc theo trạng thái (có số đơn mỗi trạng thái), tìm theo mã đơn / tên / SĐT người nhận / email khách. Mở đơn để chuyển Chờ xác nhận → Đã xác nhận → Đang giao → Đã giao, hoặc hủy (hoàn kho, gửi email cho khách). Trang tổng quan admin có thẻ "Đơn chờ xác nhận".
- **Tự hủy đơn quá hạn:** đơn "Chờ xác nhận" quá 72 giờ tự bị hủy và hoàn kho, khách nhận email thông báo.
- **Email:** khách nhận email xác nhận khi đặt hàng thành công (mã đơn, sản phẩm, tổng tiền, địa chỉ, nút "Xem đơn hàng"), và email khi đơn bị cửa hàng hủy hoặc tự hủy. Chưa cấu hình SMTP thì không gửi, đặt hàng vẫn bình thường.
- **Giỏ hàng cho khách chưa đăng nhập:** thêm vào giỏ không cần đăng nhập (lưu trên trình duyệt). Đặt hàng mới cần đăng nhập; đăng nhập xong, giỏ trên trình duyệt được gộp vào giỏ của tài khoản (món hết hàng / vượt tồn kho được báo lại).
- **Transaction:** khi MongoDB hỗ trợ (Atlas), đặt hàng, hủy đơn và đổi trạng thái chạy trong transaction: lỗi ở bước nào thì toàn bộ được hủy. MongoDB standalone (Docker ở máy dev) vẫn dùng cách cũ.

#### Giai đoạn 5: Admin hoàn chỉnh

**Quản lý đơn hàng** (đã có từ "Sau Giai đoạn 4"): lọc theo trạng thái, đổi trạng thái. Giai đoạn này thêm: đơn "Chờ xác nhận" chuyển thẳng được sang "Đang giao" (không bắt buộc qua bước xác nhận), và ghi lại ngày giao để tính doanh thu theo tháng.

**Quản lý người dùng** (`/admin/users`):

- Danh sách: tab Tất cả / Đang hoạt động / Đã khóa (kèm số lượng), lọc vai trò, tìm theo tên / email / SĐT. Mỗi người có số đơn và số tiền đã chi (đơn đã giao).
- Chi tiết: thông tin, thống kê mua hàng, 5 đơn gần nhất (bấm sang trang đơn), sổ địa chỉ.
- **Khóa / mở khóa** kèm lý do: người bị khóa bị đăng xuất khỏi mọi thiết bị ngay, đăng nhập lại thì thấy "Tài khoản đã bị khóa. Lý do: ...". Không tự khóa mình, không khóa admin.

**Dashboard** (`/admin`):

- Chọn khoảng thời gian 3 / 6 / 12 / 24 tháng, áp dụng cho mọi số liệu bán hàng bên dưới.
- Doanh thu (đơn đã giao), số đơn, số khách đã mua, giá trị trung bình mỗi đơn.
- Biểu đồ cột doanh thu theo tháng (Recharts): rê chuột xem doanh thu và số đơn từng tháng, có nút xem dạng bảng.
- Top 5 sản phẩm bán chạy, số đơn theo trạng thái (bấm để mở danh sách đơn đã lọc).
- Số liệu tính bằng MongoDB aggregation, theo giờ Việt Nam.

#### Sau Giai đoạn 5

**Trang người dùng chịu được số khách lớn** (mục 3.37):

- **Tìm kiếm dùng index:** không cần gõ dấu ("nguyen hoa" ra "Nguyễn Thị Hòa"), khớp đầu từ, đầu email, tên miền email, số điện thoại (gõ cách / chấm / +84 đều được). Không còn quét toàn bộ collection mỗi lần tìm.
- **Tự tìm khi gõ** (sau khoảng 0,35 giây ngừng gõ), không cần bấm "Tìm"; cả chuỗi chỉ gọi API một lần.
- **Phân trang có số trang** (`1 … 4 5 6 7 8 … 40`), dòng "Hiển thị 21–40 trong 1.234 người dùng", chọn 20 / 50 / 100 dòng mỗi trang.
- **Bộ lọc nằm trên URL** (`/admin/users?status=locked&q=hoa&page=3`): tải lại trang, nút Back, gửi link cho người khác đều giữ nguyên.
- Đang tải trang mới thì giữ bảng cũ (làm mờ), không nháy "Đang tải...".
- Người dùng tạo từ trước tự được bổ sung từ khóa khi server khởi động, không cần chạy lệnh gì.

#### Tính năng nâng cao

**Mã giảm giá** (`/admin/coupons`, mục 3.38):

- Admin tạo mã giảm theo % (có mức giảm tối đa) hoặc giảm số tiền; đặt đơn tối thiểu, thời gian bắt đầu / hết hạn, tổng số lượt, số lượt mỗi khách; tắt / bật, sửa, xóa (mã chưa ai dùng).
- Khách nhập mã ở trang thanh toán, thấy ngay số tiền được giảm và lý do nếu mã không dùng được (hết hạn, hết lượt, chưa đủ đơn tối thiểu...).
- Server tự tính số tiền giảm, không tin số client gửi. Hai khách cùng dùng lượt cuối thì chỉ một người được. Hủy đơn thì trả lại lượt.
- **Mã công khai:** admin bật "Hiện ở trang thanh toán" thì mã hiện trong mục "Mã có thể dùng": khách thấy số tiền được giảm với giỏ hiện tại (hoặc lý do chưa dùng được, ví dụ "Mua thêm 150.000 ₫"), bấm "Dùng" là áp mã, không cần gõ. Mã không bật thì là mã riêng, ai biết mã mới dùng được.

**Thanh toán MoMo** (mục 3.39):

- Khách chọn "Ví MoMo / thẻ ATM qua MoMo" ở trang thanh toán, được chuyển sang trang MoMo (ví MoMo, QR ngân hàng, thẻ ATM, thẻ quốc tế), thanh toán xong quay về trang shop.
- Đơn được giữ hàng 30 phút để khách thanh toán; quá hạn thì tự hủy, hoàn kho. Khách đóng trang giữa chừng thì vào trang đơn bấm "Thanh toán với MoMo" để thanh toán lại.
- Admin chỉ xác nhận được đơn MoMo **đã thanh toán**. Hủy đơn đã thanh toán (khách hủy, admin hủy, quá hạn) thì **tự hoàn tiền** qua MoMo; hoàn tiền lỗi thì admin bấm thử lại.
- Đã chạy thử thật trên MoMo sandbox: thanh toán bằng thẻ ATM test, MoMo chuyển về shop, đơn chuyển sang "Đã thanh toán" với mã giao dịch của MoMo.

**Đánh giá sản phẩm** (mục 3.40):

- Khách đã nhận hàng (đơn "Đã giao") đánh giá 1–5 sao, kèm nhận xét và tối đa 3 ảnh; sửa / xóa được đánh giá của mình. Trang đơn hàng có link "Đánh giá sản phẩm".
- Trang sản phẩm: điểm trung bình, số đánh giá, phân bố từng mức sao, lọc theo sao / có ảnh, xem thêm. Thẻ sản phẩm hiện sao; sắp xếp "Đánh giá cao".
- Admin (`/admin/reviews`): xem, lọc, tìm; **ẩn đánh giá vi phạm** kèm lý do (không hiện, không tính điểm, người viết thấy lý do), hiện lại.
- **Admin trả lời đánh giá** (sửa, xóa được): câu trả lời hiện ngay dưới đánh giá trên trang sản phẩm, ghi "Phản hồi từ Cosmetics Shop". **Lần đầu trả lời thì gửi email báo khách** (kèm đánh giá của khách, câu trả lời, link về mục đánh giá); sửa câu trả lời thì không gửi lại.

**Quản lý đơn và dashboard:**

- Trang đơn hàng admin dùng **phân trang có số trang, chọn 20 / 50 / 100 đơn mỗi trang, tự tìm khi gõ, bộ lọc nằm trên URL** (`/admin/orders?status=delivered&q=0912&page=2`), giống trang người dùng (mục 3.37). Đơn MoMo hiện thêm "đã trả / chưa trả".
- Dashboard có mục **Mã giảm giá** theo khoảng thời gian đang chọn: số đơn dùng mã (và % trên tổng đơn), tổng tiền đã giảm, doanh số các đơn dùng mã, top 5 mã dùng nhiều nhất (lượt dùng, tiền đã giảm, doanh số).

#### Trợ lý AI tư vấn (đang làm)

Khách chat hỏi kiểu *"Da dầu, hay mụn, dưới 400k dùng gì?"*, trợ lý gợi ý sản phẩm **có thật, còn hàng** trong shop. Model chạy trên máy bằng **Ollama + Qwen**, không tốn phí. Làm theo từng bước:

- **Bước 1 (xong): lớp gọi model** (mục 3.41). App gọi model qua một lớp trung gian, đổi model / nhà cung cấp chỉ cần sửa biến môi trường hoặc thêm 1 file. Có provider `ollama` (chữ trả về dần dần, gọi tool) và `mock` (cho test và làm giao diện). Tắt AI thì phần còn lại vẫn chạy. Lệnh `npm run ai:ping` để thử ngay trên terminal.
- **Bước 2 (xong): tool tìm sản phẩm** (mục 3.42). `search_products` và `get_product` đọc sản phẩm thật, chỉ sản phẩm đang bán và còn hàng. **Hiểu được câu hỏi tự nhiên dù model điền chưa đúng chỗ**: "toner da nhạy cảm dưới 400k" tự tách thành danh mục Toner + loại da + giá; "nước hoa hồng" hiểu là Toner; "400k", "1tr" là giá. Không có sản phẩm thì báo rõ và gợi ý ("bỏ giới hạn giá thì có 5 sản phẩm"), không để model bịa.
- **Bước 3 (xong): vòng lặp trả lời** (mục 3.43). Model gọi tool, đọc kết quả rồi trả lời bằng chữ; thẻ sản phẩm lấy từ dữ liệu thật. Chạy thật trên máy (qwen2.5:3b): **trả lời đúng tên, đúng giá, không bịa, 2–4 giây mỗi câu**; câu ngoài lề thì từ chối lịch sự. Có các lớp chặn lỗi hay gặp của model nhỏ: viết lan sang lượt của khách, viết lần gọi tool thành chữ, tự thêm giới hạn giá khách không nói, gọi tool mãi không dừng.
- **Bước 4 (xong): API chat** (mục 3.44). `POST /api/chat` trả lời bằng **stream SSE**: chữ hiện dần, sự kiện "đang tìm sản phẩm…", thẻ sản phẩm. Đã đo qua proxy của Next.js: **chữ đầu tiên sau ~1,3 giây, chữ tới dần chứ không dồn cục ở cuối**. Khách chưa đăng nhập vẫn hỏi được; giới hạn 20 tin / 10 phút; quá 2 câu cùng lúc thì báo "trợ lý đang bận"; khách đóng tab thì dừng model ngay.
  - Sau bước 4: trợ lý **luôn xưng "mình"** (server tự đổi "tôi" ngay trên chữ stream) và **không hứa suông**: model dừng ở câu "mình sẽ giới thiệu chi tiết…" mà không tra cứu thì server nhắc 1 lần để nó gọi tool rồi viết tiếp (mục 3.45).
- **Bước 5 (xong): khung chat trên web** (mục 3.46). Nút tròn góc phải mọi trang (trừ trang quản trị), chữ hiện dần, nhãn "Đang tìm sản phẩm…", thẻ sản phẩm bấm vào là sang trang sản phẩm, câu hỏi gợi ý, nút Dừng / Thử lại / Cuộc trò chuyện mới. Tải lại trang vẫn còn cuộc trò chuyện, đóng tab là xóa. **Server tắt AI thì không hiện nút**; Ollama chưa chạy thì báo "đang bảo trì". Không hiện link do model tự viết.
- **Luồng hoạt động:** sơ đồ các tầng, đường đi của một câu hỏi, việc của từng tầng và chỗ phát sinh lỗi ở mục 3.47.

### 2.2 Lịch sử commit

Các commit theo thứ tự thời gian:

| # | Commit | Nội dung |
|---|---|---|
| 1 | `chore: khởi tạo monorepo` | Script ở thư mục gốc, `docker-compose` cho MongoDB, `.gitignore` |
| 2 | `feat(server): API xác thực người dùng` | Nền tảng Express + MongoDB và toàn bộ tính năng xác thực phía server (mục 3.1 – 3.7) |
| 3 | `test(server): bộ test cho API xác thực` | Test server: Vitest + Supertest + MongoDB in-memory |
| 4 | `feat(client): giao diện xác thực người dùng` | Nền tảng Next.js và toàn bộ giao diện xác thực (mục 3.8 – 3.10) |
| 5 | `test(client): bộ test cho giao diện xác thực` | Test client: Vitest + React Testing Library |
| 6 | `docs: README` | File này |

**Giai đoạn 2** (nhánh `feature/giai-doan-2`):

| # | Commit | Nội dung |
|---|---|---|
| 7 | `feat(server): danh mục, thương hiệu, sản phẩm và upload ảnh` | Model, API công khai và API admin, upload Cloudinary (mục 3.11 – 3.14) |
| 8 | `fix(server): chỉ kèm stack trace cho lỗi bất ngờ` | Lỗi có chủ đích như `503` (chưa cấu hình Cloudinary) không kèm stack, và vẫn giữ thông báo ở production |
| 9 | `feat(server): script seed dữ liệu mẫu` | 42 sản phẩm mẫu (mục 3.15) |
| 10 | `test(server): bộ test cho dữ liệu sản phẩm và API admin` | Kèm sửa 1 test của Giai đoạn 1 bị "Unhandled Rejection" |
| 11 | `feat(client): trang quản trị sản phẩm` | Layout admin, quản lý danh mục, thương hiệu, sản phẩm (mục 3.16) |
| 12 | `test(client): bộ test cho trang quản trị` | |
| 13 | `docs: README giai đoạn 2` | |

**Dọn ảnh mồ côi** (nhánh `feature/don-anh-mo-coi`, đề xuất 1 sau Giai đoạn 2):

| # | Commit | Nội dung |
|---|---|---|
| 14 | `feat(server): job dọn ảnh mồ côi trên Cloudinary` | Job định kỳ trong server + lệnh `cleanup:images` (mục 3.17) |
| 15 | `test(server): bộ test cho job dọn ảnh mồ côi` | |
| 16 | `docs: README dọn ảnh mồ côi` | |
| 17 | `feat(server): API xem trước và dọn ảnh mồ côi cho admin` | `GET/POST /api/admin/maintenance/orphan-images` |
| 18 | `feat(client): nút dọn ảnh mồ côi ở trang quản trị` | Xem trước ảnh, xác nhận rồi xóa |
| 19 | `test: bộ test cho nút dọn ảnh mồ côi` | |
| 20 | `docs: README nút dọn ảnh mồ côi` | |

**Tối ưu ảnh** (nhánh `feature/toi-uu-anh`, đề xuất 2 sau Giai đoạn 2):

| # | Commit | Nội dung |
|---|---|---|
| 21 | `feat(client): next/image với loader Cloudinary` | `CatalogImage` + loader, áp dụng cho các ảnh ở trang quản trị (mục 3.18) |
| 22 | `test(client): bộ test cho loader ảnh` | |
| 23 | `docs: README tối ưu ảnh` | |

**Sửa lỗi và cải thiện sau Giai đoạn 2:**

| # | Commit | Nội dung |
|---|---|---|
| 24 | `fix(client): form đăng nhập kẹt "Đang đăng nhập..." sau khi đăng xuất` | Next 16 giữ trang đã rời kèm state; form phải tự reset khi thành công |
| 25 | `fix(client): xóa token cũ còn sót trong localStorage` | Key `auth` từ bản trước khi dùng cookie |
| 26 | `fix(server): test không đọc cấu hình Cloudinary từ server/.env của máy` | |
| 27 | `feat(client): lối vào trang quản trị rõ ràng cho admin` | Nút "Trang quản trị" trên header, admin đăng nhập xong vào thẳng `/admin` |

**Giai đoạn 3** (nhánh `feature/giai-doan-3`):

| # | Commit | Nội dung |
|---|---|---|
| 28 | `feat(server): lọc, sắp xếp và sản phẩm liên quan cho trang khách` | Loại da, thành phần, cách dùng, số đã bán; lọc nhiều giá trị, khoảng giá, bán chạy (mục 3.19) |
| 29 | `feat(server): dữ liệu mẫu có loại da, thành phần, cách dùng` | |
| 30 | `test(server): bộ test cho lọc, sắp xếp, sản phẩm liên quan` | |
| 31 | `feat(client): trang chủ, danh sách và chi tiết sản phẩm` | Mục 3.20 – 3.22 |
| 32 | `feat(client): form sản phẩm có loại da, thành phần, cách dùng` | |
| 33 | `test(client): bộ test cho trang khách` | |
| 34 | `docs: README giai đoạn 3` | |

**Cập nhật trang khách ngay khi admin lưu** (nhánh `feature/cap-nhat-cache-ngay`, đề xuất 1 sau Giai đoạn 3):

| # | Commit | Nội dung |
|---|---|---|
| 35 | `feat: trang khách cập nhật ngay khi admin lưu` | Express gọi `POST /internal/revalidate` của Next (mục 3.23) |
| 36 | `test: bộ test cho xóa cache trang khách` | |
| 37 | `docs: README cập nhật cache ngay` | |

**Giai đoạn 4** (nhánh `feature/giai-doan-4`):

| # | Commit | Nội dung |
|---|---|---|
| 38 | `feat(server): giỏ hàng, đặt hàng, hủy đơn, hồ sơ và sổ địa chỉ` | Model Cart, Order; API `/api/cart`, `/api/orders`, `/api/account` (mục 3.24 – 3.27) |
| 39 | `test(server): bộ test cho giỏ hàng, đặt hàng, sổ địa chỉ` | |
| 40 | `feat(client): giỏ hàng, thanh toán, đơn hàng, hồ sơ` | Trang `/cart`, `/checkout`, `/orders`, `/profile` (mục 3.28) |
| 41 | `test(client): bộ test cho giỏ hàng, thanh toán, đơn hàng, hồ sơ` | |
| 42 | `docs: README giai đoạn 4` | |

**Đề xuất sau Giai đoạn 4** (nhánh `feature/de-xuat-don-hang`):

| # | Commit | Nội dung |
|---|---|---|
| 43 | `feat(server): quản lý đơn, tự hủy đơn, email, giỏ hàng khách, transaction` | Mục 3.29 – 3.33 |
| 44 | `test(server): bộ test cho quản lý đơn, tự hủy, email, giỏ khách, transaction` | |
| 45 | `feat(client): trang quản lý đơn cho admin, giỏ hàng khi chưa đăng nhập` | |
| 46 | `test(client): bộ test cho quản lý đơn, giỏ hàng khi chưa đăng nhập` | |
| 47 | `docs: README đề xuất sau giai đoạn 4` | |

**Giai đoạn 5** (nhánh `feature/giai-doan-5`):

| # | Commit | Nội dung |
|---|---|---|
| 48 | `feat(server): quản lý người dùng, khóa tài khoản, số liệu dashboard` | Mục 3.34 – 3.35 |
| 49 | `feat(server): đơn hàng mẫu cho dashboard` | `npm run seed:orders` (mục 3.36) |
| 50 | `test(server): bộ test cho người dùng, khóa tài khoản, số liệu, đơn mẫu` | |
| 51 | `feat(client): dashboard doanh thu, quản lý người dùng` | Recharts, `/admin/users` |
| 52 | `test(client): bộ test cho dashboard, quản lý người dùng` | |
| 53 | `docs: README giai đoạn 5` | |

**Sau Giai đoạn 5** (nhánh `feature/phan-trang-nguoi-dung`):

| # | Commit | Nội dung |
|---|---|---|
| 54 | `feat(server): tìm người dùng bằng từ khóa có index, không cần gõ dấu` | Mục 3.37 |
| 55 | `test(server): bộ test cho tìm kiếm, phân trang người dùng` | |
| 56 | `feat(client): phân trang có số trang, tự tìm khi gõ, bộ lọc trên URL` | |
| 57 | `test(client): bộ test cho phân trang, tìm kiếm, bộ lọc trên URL` | |
| 58 | `docs: README phân trang và tìm kiếm người dùng` | |

**Tính năng nâng cao** (nhánh `feature/danh-gia-giam-gia-momo`):

| # | Commit | Nội dung |
|---|---|---|
| 59 | `feat(server): mã giảm giá` | Mục 3.38 |
| 60 | `feat(server): thanh toán MoMo, hoàn tiền, hủy đơn quá hạn thanh toán` | Mục 3.39 |
| 61 | `feat(server): đánh giá sản phẩm` | Mục 3.40 |
| 62 | `test(server): bộ test cho mã giảm giá, MoMo, đánh giá` | |
| 63 | `feat(client): mã giảm giá, thanh toán MoMo, đánh giá sản phẩm` | Trang thanh toán, `/checkout/momo-return`, trang đơn, trang sản phẩm, `/admin/coupons`, `/admin/reviews` |
| 64 | `test(client): bộ test cho mã giảm giá, MoMo, đánh giá` | |
| 65 | `docs: README tính năng nâng cao` | |
| 66 | `feat(server): mã giảm giá công khai, admin trả lời đánh giá` | |
| 67 | `test(server): bộ test cho mã công khai, trả lời đánh giá` | |
| 68 | `feat(client): chọn mã ở trang thanh toán, trả lời đánh giá` | |
| 69 | `test(client): bộ test cho mã công khai, trả lời đánh giá` | |
| 70 | `docs: README mã công khai, trả lời đánh giá` | |
| 71 | `feat(server): email báo khách khi cửa hàng trả lời đánh giá, thống kê mã giảm giá` | |
| 72 | `test(server): bộ test cho email trả lời đánh giá, thống kê mã giảm giá` | |
| 73 | `feat(client): phân trang và bộ lọc trên URL cho trang đơn admin, thống kê mã giảm giá` | |
| 74 | `test(client): bộ test cho trang đơn admin, thống kê mã giảm giá` | |
| 75 | `docs: README email trả lời đánh giá, trang đơn admin, thống kê mã` | |

**Gọn thư mục server** (nhánh `refactor/gon-services`):

| # | Commit | Nội dung |
|---|---|---|
| 76 | `refactor(server): gom các service vào thư mục con theo nghiệp vụ` | |
| 77 | `refactor(server): gom controllers và models vào thư mục con theo nghiệp vụ` | |
| 78 | `refactor(server): gom routes và validators vào thư mục con theo nghiệp vụ` | |
| 79 | `refactor(server): tách hồ sơ, sổ địa chỉ khỏi shop.controller` | |

**Trợ lý AI** (nhánh `feature/ai-chat`):

| # | Commit | Nội dung |
|---|---|---|
| 80 | `feat(server): lớp gọi model AI (Ollama, mock) và lệnh ai:ping` | Mục 3.41 |
| 81 | `test(server): bộ test cho lớp gọi model AI` | |
| 82 | `docs: README trợ lý AI bước 1` | |
| 83 | `feat(server): tool tìm sản phẩm cho trợ lý AI` | Mục 3.42 |
| 84 | `test(server): bộ test cho tool tìm sản phẩm` | |
| 85 | `docs: README trợ lý AI bước 2` | |
| 86 | `feat(server): vòng lặp trả lời của trợ lý AI` | Mục 3.43 |
| 87 | `test(server): bộ test cho vòng lặp trả lời` | |
| 88 | `docs: README trợ lý AI bước 3` | |
| 89 | `feat(server): API chat với trợ lý AI (stream SSE)` | Mục 3.44 |
| 90 | `test(server): bộ test cho API chat` | |
| 91 | `docs: README trợ lý AI bước 4` | |
| 92 | `feat(server): trợ lý luôn xưng "mình" và không hứa suông` | Mục 3.45 |
| 93 | `test(server): test xưng hô và nhắc khi model hứa suông` | |
| 94 | `feat(client): khung chat với trợ lý AI` | Mục 3.46 |
| 95 | `test(client): bộ test cho khung chat` | |
| 96 | `docs: README trợ lý AI bước 5` | |
| 97 | `docs: sơ đồ luồng hoạt động của trợ lý AI` | Mục 3.47 |

---

## 3. Cách hoạt động của từng tính năng

### 3.1 Model User và mật khẩu

[`server/src/models/auth/User.js`](server/src/models/auth/User.js)

- Các trường: `name`, `email` (không trùng, tự chuyển chữ thường), `password`, `role` (`user` | `admin`), `passwordChangedAt`.
- **Mật khẩu được băm bằng bcrypt** (10 vòng) trong hook `pre('save')`. Database không bao giờ lưu mật khẩu gốc.
- `password` có `select: false` nên truy vấn thường không lấy ra. `toJSON` cũng xóa `password` và `passwordChangedAt`, nên API không bao giờ trả các trường này.
- Mật khẩu từ 6 ký tự, tối đa 72 byte (bcrypt bỏ qua phần vượt quá 72 byte).

### 3.2 Đăng ký và đăng nhập

Mỗi request đi qua các lớp:

```
route → rate limit → validate → controller → auth.service → model
```

- **Validate** ([`validate.middleware.js`](server/src/middlewares/validate.middleware.js) + [`auth.validator.js`](server/src/validators/auth/auth.validator.js)): chỉ nhận giá trị kiểu chuỗi, nên chặn được NoSQL injection kiểu `{"$ne": null}`. Email được trim và chuyển chữ thường, field lạ bị bỏ. Sai thì trả `400` kèm lỗi theo từng field để form hiển thị đúng chỗ.
- **Đăng ký**: email trùng thì trả `409`. Server bỏ qua `role` client gửi lên, nên **không ai tự đăng ký làm admin được**.
- **Đăng nhập**: sai mật khẩu và email không tồn tại trả **cùng một thông báo** `401`, để người ngoài không dò được email nào đã đăng ký.
- Thành công thì server đặt cookie phiên (xem 3.4) và chỉ trả `{ user }`, **không trả token trong body**.

### 3.3 Middleware `protect` và `isAdmin`

[`server/src/middlewares/auth.middleware.js`](server/src/middlewares/auth.middleware.js)

- **`protect`**: lấy access token từ cookie `accessToken` (hoặc header `Authorization: Bearer`, dành cho Postman / app mobile). Sau đó **kiểm tra chữ ký và hạn của JWT**, kiểm tra user còn tồn tại và mật khẩu chưa bị đổi sau khi token được cấp. Đúng hết thì gắn `req.user`, sai thì trả `401`.
- **`isAdmin`**: đặt sau `protect`. User không phải admin thì trả `403`.
- **Mọi API cần đăng nhập phải gắn `protect`**, API dành cho admin phải gắn thêm `isAdmin`:

  ```js
  router.get('/orders', protect, getMyOrders);
  router.post('/products', protect, isAdmin, createProduct);
  ```

### 3.4 Lưu token trong cookie httpOnly

[`server/src/utils/authCookie.js`](server/src/utils/authCookie.js)

| Cờ cookie | Tác dụng |
|---|---|
| `HttpOnly` | JavaScript trên trình duyệt không đọc được, nên lỗi XSS cũng không lấy được token |
| `SameSite=Lax` | Không gửi kèm request POST từ trang web khác, chống CSRF |
| `Secure` (production) | Chỉ gửi qua HTTPS |
| `Path=/` | Để `proxy.js` của Next thấy được cookie |

Trình duyệt gọi `/api/*` trên chính domain của Next. Next chuyển tiếp sang Express (xem `rewrites` trong [`next.config.mjs`](client/next.config.mjs)), nên cookie tự được gửi kèm và không vướng CORS.

### 3.5 Access token và refresh token

| | Access token | Refresh token |
|---|---|---|
| Dạng | JWT | Chuỗi ngẫu nhiên 48 byte. **Database chỉ lưu bản băm SHA-256** |
| Thời hạn | 15 phút | 7 ngày |
| Cookie | `accessToken` | `refreshToken` |
| Ai kiểm tra | `protect`: kiểm tra chữ ký, không cần hỏi database | `POST /auth/refresh`: đối chiếu với collection `refreshtokens` |

Phần xử lý nằm ở [`server/src/services/auth/session.service.js`](server/src/services/auth/session.service.js).

**Luồng hoạt động:**

```
Đăng nhập ──► cấp access (15 phút) + refresh (7 ngày), lưu bản băm refresh vào DB
   │
Gọi API ──► access còn hạn ──► 200
   │
   └─ access hết hạn ──► 401 ──► client tự gọi /auth/refresh
                                    ├─ hợp lệ: thu hồi refresh cũ, cấp cặp mới ──► gửi lại request gốc
                                    └─ không hợp lệ: xóa cookie ──► chuyển về /login
```

- **Xoay vòng (rotation):** mỗi lần refresh, token cũ bị thu hồi (`revokedReason: 'rotated'`) và cấp token mới. Thao tác "giành" token là **nguyên tử** (`findOneAndUpdate`), nên hai request cùng lúc không thể cùng dùng một token.
- **Phát hiện token bị đánh cắp:** nếu một token **đã xoay vòng** bị dùng lại, tức chủ tài khoản đã có token mới mà ai đó vẫn dùng token cũ, server **thu hồi toàn bộ phiên của user**.
- **Khoảng ân hạn 10 giây:** hai tab refresh cùng lúc thì tab chậm hơn gửi token vừa bị xoay vòng. Trong 10 giây đầu, việc này được coi là bình thường và vẫn cấp phiên mới.
- Token bị thu hồi vì **đăng xuất** hoặc **đổi mật khẩu** thì chỉ trả `401`, không kích hoạt thu hồi toàn bộ. Nếu không, các thiết bị khác của chính người dùng tự refresh sau khi đổi mật khẩu sẽ làm mất phiên vừa cấp.
- Collection `refreshtokens` có **TTL index**: MongoDB tự xóa token hết hạn. Mỗi phiên lưu kèm `userAgent` và `ip`.

### 3.6 Đăng xuất, đăng xuất mọi thiết bị, đổi mật khẩu

- **`POST /auth/logout`**: thu hồi refresh token hiện tại trong DB và xóa cookie. Token bị vô hiệu thật sự, không chỉ xóa phía client. Endpoint này không cần `protect`, vì access token hết hạn vẫn phải đăng xuất được.
- **`POST /auth/logout-all`**: thu hồi mọi phiên của user trên mọi thiết bị.
- **`PATCH /auth/password`**: kiểm tra mật khẩu hiện tại. Sai thì trả `400` (không dùng `401` để client không tưởng phiên hết hạn). Đúng thì lưu mật khẩu mới và ghi `passwordChangedAt`, **thu hồi mọi phiên**, rồi cấp phiên mới cho thiết bị đang dùng. Access token cũ của thiết bị khác bị `protect` từ chối ngay, không phải chờ 15 phút.

### 3.7 Rate limit

[`server/src/middlewares/rateLimit.middleware.js`](server/src/middlewares/rateLimit.middleware.js) (dùng `express-rate-limit`)

| API | Giới hạn | Tính theo |
|---|---|---|
| Đăng nhập | 5 lần **sai** / 15 phút | IP + email |
| Đăng nhập | 20 lần **sai** / giờ | email, mọi IP (chặn dò mật khẩu qua nhiều IP) |
| Đăng ký | 10 lần / giờ | IP |
| Refresh | 100 lần / 15 phút | IP |
| Đổi mật khẩu | 5 lần **sai** / 15 phút | tài khoản |

Vượt giới hạn thì trả `429` kèm thông báo tiếng Việt và các header `Retry-After`, `RateLimit`. Đăng nhập thành công không bị tính. Địa chỉ IPv6 được gom theo subnet /56.

### 3.8 Store và gọi API phía client

- **Store** ([`client/src/store/authStore.js`](client/src/store/authStore.js), Zustand): chỉ giữ `user` và `status` (`loading` / `authenticated` / `unauthenticated`). **Không lưu token**, cũng không ghi gì vào localStorage.
- Trình duyệt từng chạy bản đầu (trước khi chuyển sang cookie) còn key `auth` trong localStorage chứa token cũ. [`AuthInitializer`](client/src/components/auth/AuthInitializer.js) xóa key này mỗi khi mở app ([`legacyStorage.js`](client/src/lib/legacyStorage.js)).
- **[`AuthInitializer`](client/src/components/auth/AuthInitializer.js)**: khi mở trang, gọi `/auth/me` để biết đã đăng nhập hay chưa.
- **Axios** ([`client/src/lib/api.js`](client/src/lib/api.js)): gặp `401` thì tự gọi `/auth/refresh` rồi gửi lại request. Nhiều request cùng bị 401 một lúc thì **chỉ gọi refresh một lần**. Refresh thất bại thì chuyển trạng thái sang `unauthenticated`.

### 3.9 Bảo vệ route: hai lớp

| Lớp | Chạy ở đâu | Làm gì |
|---|---|---|
| [`client/src/proxy.js`](client/src/proxy.js) | Server của Next, trước khi render | Không có cookie `refreshToken` thì trả `307` về `/login?redirect=...`. **Chỉ kiểm tra cookie có tồn tại hay không**, không kiểm tra token |
| [`AuthGuard`](client/src/components/auth/AuthGuard.js) | Trình duyệt | Xử lý trường hợp cookie còn nhưng phiên đã hết hạn. Có tùy chọn `adminOnly` |

> **Bảo mật thật nằm ở Express** (`protect` và `/auth/refresh`). Hai lớp trên chỉ để trải nghiệm tốt hơn: chuyển hướng nhanh, không chớp màn hình.
> Thêm trang cần đăng nhập thì phải khai báo vào `matcher` trong `proxy.js` (hiện có `/profile/:path*`, `/admin/:path*`).

Tham số `?redirect=` được kiểm tra bằng [`safeRedirect`](client/src/lib/redirect.js): chỉ chấp nhận đường dẫn nội bộ, để chống open redirect.

### 3.10 Các trang giao diện

| Trang | Chức năng |
|---|---|
| `/register` | Đăng ký: kiểm tra dữ liệu ở client, hiện lỗi từ server theo từng field, đăng ký xong đăng nhập luôn |
| `/login` | Đăng nhập: hiện lỗi sai mật khẩu và lỗi rate limit. Đăng nhập xong: có `?redirect=` thì quay về trang đó; không có thì **admin vào thẳng `/admin`**, user thường về trang chủ ([`afterLoginPath`](client/src/lib/redirect.js)) |
| `/profile` | **Route bảo vệ**: thông tin tài khoản, form đổi mật khẩu, nút "Đăng xuất khỏi tất cả thiết bị" |
| Header | Hiện "Xin chào, {tên}", nút **Trang quản trị** (với admin), nút Đăng xuất; hiện Đăng nhập / Đăng ký khi chưa đăng nhập |

Người đã đăng nhập vào `/login` hoặc `/register` sẽ được chuyển đi.

### 3.11 Model danh mục, thương hiệu, sản phẩm

[`server/src/models/`](server/src/models/)

| Model | Trường chính |
|---|---|
| `Category` | `name`, `slug` (không trùng), `description` |
| `Brand` | `name`, `slug` (không trùng), `description`, `logo` |
| `Product` | `name`, `slug`, `description`, `category`, `brand`, `images[]`, `variants[]`, `isActive` |

**Biến thể (variant)** là một lựa chọn mua được của sản phẩm, thường là dung tích:

```js
variants: [
  { _id, name: '35ml', sku: 'SERUM-VITAMIN-C-35ML', price: 365000, compareAtPrice: 420000, stock: 20 },
  { _id, name: '70ml', sku: 'SERUM-VITAMIN-C-70ML', price: 620000, compareAtPrice: null,   stock: 8 },
]
```

- Mỗi biến thể có **giá và tồn kho riêng**, và có `_id` riêng để giỏ hàng / đơn hàng ở giai đoạn sau trỏ tới đúng biến thể. Khi admin sửa sản phẩm, `_id` của biến thể cũ **được giữ nguyên**.
- `compareAtPrice` là giá gốc (gạch ngang) khi đang giảm giá, phải lớn hơn `price`.
- **SKU không được trùng** giữa mọi sản phẩm (unique index trên `variants.sku`). Trong cùng một sản phẩm, unique index của mảng không chặn được trùng, nên hook `pre('validate')` tự kiểm tra trùng tên biến thể và SKU.
- Ảnh có dạng `{ url, publicId }`. Ảnh đầu tiên là ảnh đại diện. Tối đa 10 ảnh, 20 biến thể.
- Hook `pre('validate')` tính sẵn `minPrice`, `maxPrice`, `totalStock` để lọc / sắp xếp theo giá mà không cần `$unwind`, và `searchName` (tên không dấu) để **tìm không cần gõ dấu**: gõ "kem chong nang" vẫn ra "Kem chống nắng".
- Giá lưu bằng **số nguyên VND**.

### 3.12 Slug và SKU

[`server/src/services/catalog/product.service.js`](server/src/services/catalog/product.service.js)

- **Slug** sinh từ tên bằng [`slugify`](server/src/utils/slugify.js): bỏ dấu tiếng Việt, đổi `đ` thành `d`. "Kem Chống Nắng 50ml" thành `kem-chong-nang-50ml`.
  - Danh mục / thương hiệu: slug luôn theo tên, nên hai tên chỉ khác hoa thường hoặc dấu bị báo trùng (`409`).
  - Sản phẩm: tên trùng thì slug tự thêm hậu tố `-2`, `-3`. Admin có thể tự nhập slug (trùng thì `409`). **Sửa sản phẩm mà để trống slug thì giữ slug cũ**, để link đã chia sẻ không bị hỏng.
- **SKU** để trống thì tự sinh: `SLUG-TÊN-BIẾN-THỂ` viết hoa. SKU admin tự nhập mà trùng sản phẩm khác thì trả `409` chỉ rõ biến thể nào (`errors["variants.1.sku"]`).

### 3.13 API công khai và API admin

- **Công khai** (`/api/categories`, `/api/brands`, `/api/products`): không cần đăng nhập, **chỉ trả sản phẩm đang bán** (`isActive`). Lọc theo **slug** danh mục / thương hiệu, tìm theo tên, sắp xếp, phân trang (tối đa 48 / trang).
- **Admin** (`/api/admin/*`): router gắn `protect, isAdmin` **một lần ở đầu** ([`admin.routes.js`](server/src/routes/admin/admin.routes.js)), nên không route admin nào bị quên kiểm tra quyền. Admin thấy cả sản phẩm đang ẩn và số sản phẩm của mỗi danh mục / thương hiệu.
- **Validate** ([`catalog.validator.js`](server/src/validators/catalog/catalog.validator.js)): chỉ giữ field cho phép (client không tự đặt được `minPrice`, `totalStock`...). Lỗi theo field có dạng `variants.0.price`, `images.2` để form hiện đúng ô. Query danh sách dạng object (`?q[$regex]=...`) bị bỏ qua, chống NoSQL injection.
- **Không xóa được danh mục / thương hiệu còn sản phẩm** (`409`), tránh sản phẩm trỏ tới thứ không tồn tại.
- **Ẩn sản phẩm** (`PATCH .../status`) thay vì xóa khi chỉ muốn tạm ngừng bán.

### 3.14 Upload ảnh lên Cloudinary

[`cloudinary.service.js`](server/src/services/media/cloudinary.service.js) · [`upload.middleware.js`](server/src/middlewares/upload.middleware.js) · [`ImageUploader`](client/src/components/admin/ImageUploader.js)

```
Admin chọn 3 ảnh ──► kiểm tra loại + dung lượng ở trình duyệt
   │
   ├─ POST /api/admin/uploads/images (ảnh 1) ─┐
   ├─ POST /api/admin/uploads/images (ảnh 2) ─┼─ song song, mỗi request 1 ảnh, hiện % tiến độ
   └─ POST /api/admin/uploads/images (ảnh 3) ─┘
           │  multer giữ file trong RAM (không ghi đĩa) ──► upload_stream lên Cloudinary
           ▼
      { url, publicId } ──► thêm vào form
   │
Bấm "Thêm sản phẩm" ──► POST /api/admin/products { images: [...], variants: [...] } ──► lưu DB
```

- **Mỗi request một ảnh**: request nhỏ, hiện được tiến độ từng ảnh, một ảnh lỗi không làm hỏng ảnh khác.
- Nhận JPG, PNG, WEBP, AVIF, **tối đa 5MB** (quá thì `413`). Cloudinary giới hạn cạnh dài 2000px khi lưu. Chưa cấu hình Cloudinary thì trả `503` với thông báo rõ ràng.
- Server **chỉ nhận và xóa ảnh có `publicId` nằm trong `CLOUDINARY_FOLDER`**: client không thể khiến server xóa ảnh khác trên cùng tài khoản Cloudinary.
- **Dọn ảnh:**
  - Bỏ một ảnh khỏi sản phẩm rồi lưu, hoặc xóa sản phẩm: server xóa ảnh trên Cloudinary **sau khi** lưu DB thành công.
  - Bỏ ảnh vừa upload (chưa lưu) khỏi form: client gọi `DELETE /api/admin/uploads/images`.
  - Ảnh **còn được sản phẩm hoặc thương hiệu khác dùng thì không bị xóa**.
  - Xóa ảnh lỗi không làm hỏng thao tác của admin: sản phẩm vẫn được lưu, lỗi chỉ ghi log. Ảnh sót lại sẽ được job ở mục 3.17 dọn sau.

### 3.15 Script seed dữ liệu mẫu

[`server/scripts/seed.js`](server/scripts/seed.js) · dữ liệu ở [`seed-data.js`](server/scripts/seed-data.js)

- 9 danh mục, 12 thương hiệu, **42 sản phẩm**; phần lớn có 2–3 dung tích, vài sản phẩm có giá gốc (đang giảm giá).
- Dữ liệu seed **đi qua đúng validator và service mà API dùng**, nên chắc chắn hợp lệ như dữ liệu admin nhập.
- **Chạy lại an toàn**: cập nhật theo slug, không tạo bản trùng, giữ `_id` biến thể, không đụng tới sản phẩm admin tự thêm. `--reset` thì xóa sạch rồi nhập lại.
- Ảnh mẫu là ảnh giữ chỗ từ `placehold.co`, có `publicId: null`, nên không bao giờ bị xóa khỏi Cloudinary.

### 3.16 Trang quản trị

[`client/src/app/admin/`](client/src/app/admin/) · [`client/src/components/admin/`](client/src/components/admin/)

| Trang | Chức năng |
|---|---|
| `/admin` | Tổng quan: số sản phẩm (kèm số đang ẩn), danh mục, thương hiệu |
| `/admin/products` | Bảng sản phẩm: ảnh, biến thể, khoảng giá, tồn kho (hết hàng tô đỏ). Tìm không dấu, lọc trạng thái, phân trang. Bấm trạng thái để ẩn / hiện; Sửa; Xóa (có xác nhận) |
| `/admin/products/new`, `/admin/products/[id]/edit` | **Form sản phẩm**: thông tin chung, danh mục, thương hiệu, nhiều ảnh (đổi thứ tự bằng ← →, ảnh đầu là ảnh chính), bảng biến thể (thêm / xóa dòng; SKU để trống thì tự sinh) |
| `/admin/categories`, `/admin/brands` | Bảng + form thêm / sửa cùng màn hình. Thương hiệu có logo. Nút Xóa bị khóa khi còn sản phẩm |

- **Bảo vệ 3 lớp:** `proxy.js` chặn khi không có cookie; `AuthGuard adminOnly` đưa user thường về trang chủ; API `/api/admin/*` tự kiểm tra lại quyền (`403`). Header hiện nút **Trang quản trị** cho admin.
- Form kiểm tra ở client trước ([`validateProductForm`](client/src/lib/validators.js), cùng dạng key lỗi với server). Lỗi từ server (ví dụ SKU trùng) hiện đúng dưới ô của biến thể đó.
- **Không cho lưu khi ảnh đang upload**.
- Layout admin nằm trong `<Suspense>`: `AuthGuard` và sidebar đọc `usePathname()`, mà với route động `[id]` giá trị này chỉ có lúc request (`cacheComponents`). Không có Suspense thì `next build` lỗi.


### 3.17 Dọn ảnh mồ côi trên Cloudinary

[`imageCleanup.service.js`](server/src/services/media/imageCleanup.service.js) · [`imageCleanup.job.js`](server/src/jobs/imageCleanup.job.js) · [`scripts/cleanup-images.js`](server/scripts/cleanup-images.js)

**Ảnh mồ côi** là ảnh nằm trong `CLOUDINARY_FOLDER` nhưng không sản phẩm (kể cả sản phẩm đang ẩn) hay thương hiệu nào dùng. Ví dụ: admin upload ảnh rồi đóng tab không lưu, hoặc lần xóa ảnh trước đó bị lỗi mạng.

```
Liệt kê ảnh trong thư mục (Cloudinary Admin API, 500 ảnh/trang)
   │
   ▼
Đọc DB: mọi publicId trong Product.images và Brand.logo
   │
   ▼
Ảnh không ai dùng ── upload chưa quá IMAGE_CLEANUP_MIN_AGE_HOURS? ── có ──► bỏ qua (form có thể đang mở)
   │ không
   ▼
Xóa (trừ khi chạm ngưỡng an toàn)
```

- **Cách chạy:**
  - **Tự động:** server chạy job mỗi `IMAGE_CLEANUP_INTERVAL_HOURS` giờ (mặc định 24). Lần đầu chạy sau 1 chu kỳ, không chạy lúc khởi động, để nodemon restart liên tục khi dev không gọi Cloudinary mỗi lần.
  - **Bằng tay:** `npm run cleanup:images -- --dry-run` để xem trước; bỏ `--dry-run` để xóa. Có thêm `--min-age=<giờ>` và `--force`.
  - **Nút trên trang `/admin`** ([`OrphanImagesCard`](client/src/components/admin/OrphanImagesCard.js)):

    ```
    Bấm "Kiểm tra ảnh mồ côi" ──► GET /api/admin/maintenance/orphan-images (không xóa gì)
       │  hiện số ảnh, dung lượng, ảnh nhỏ (qua CatalogImage, mục 3.18)
       ▼
    Bấm "Xóa N ảnh" ──► hộp xác nhận ──► POST .../cleanup { publicIds: [các ảnh vừa xem] }
                                            │  server kiểm tra lại từ đầu
                                            ▼
                                 { deleted, failed, skipped }
    ```

    - Chỉ xóa **đúng những ảnh admin đã xem trước**. Ảnh vừa được gắn vào sản phẩm sau lúc xem trước thì không bị xóa và nằm trong `skipped`.
    - Chạm ngưỡng an toàn thì trang cảnh báo trước, nút đổi thành "Vẫn xóa N ảnh" (gửi `force: true`).
    - Trang không tự kiểm tra khi mở `/admin`, vì mỗi lần kiểm tra tốn 1 lượt gọi Admin API của Cloudinary.
- **Liệt kê Cloudinary trước, đọc DB sau:** ảnh được lưu vào sản phẩm trong lúc job đang chạy sẽ có mặt trong danh sách "đang dùng", không bị xóa nhầm.
- **Ngưỡng an toàn:** nếu định xóa **hơn 10 ảnh và hơn nửa thư mục**, job dừng lại, không xóa gì (lỗi `409`). Đây là dấu hiệu server đang trỏ nhầm vào DB trống hoặc DB của môi trường khác nhưng dùng chung thư mục Cloudinary. Chạy tay với `--force` nếu chắc chắn.
- **Vì sao mỗi môi trường cần một thư mục riêng:** job ở máy dev chỉ biết DB dev, nên sẽ coi ảnh của production (cùng thư mục) là mồ côi. Đặt ví dụ `CLOUDINARY_FOLDER=cosmetics-shop-dev` ở máy dev.
- Job lỗi (Cloudinary sập, chạm ngưỡng...) chỉ ghi log, không làm sập server. Lần chạy trước chưa xong thì lần sau bỏ qua, không chạy chồng. Chạy nhiều instance cùng lúc vẫn an toàn: xóa ảnh đã bị xóa thì Cloudinary trả `not found`, được coi như đã xóa.


### 3.18 Tối ưu ảnh: next/image + Cloudinary

[`client/src/lib/imageLoader.js`](client/src/lib/imageLoader.js) · [`CatalogImage`](client/src/components/ui/CatalogImage.js)

Mọi ảnh sản phẩm / logo hiển thị qua `<CatalogImage>` (bọc `next/image`). `next.config.mjs` khai báo `images.loaderFile`, nên **Cloudinary** đổi cỡ và nén ảnh qua URL, server Next.js không phải làm:

```
URL lưu trong DB:  https://res.cloudinary.com/<cloud>/image/upload/v1/shop/a.jpg
next/image cần 640px ──► loader chèn biến đổi ngay sau /upload/
                         https://res.cloudinary.com/<cloud>/image/upload/c_limit,w_640,q_auto,f_auto/v1/shop/a.jpg
```

| Biến đổi | Tác dụng |
|---|---|
| `w_<bề rộng>` + `c_limit` | Đúng cỡ trình duyệt cần, không phóng to ảnh nhỏ. `next/image` sinh `srcset` nhiều cỡ: điện thoại tải ảnh nhỏ, màn hình Retina tải ảnh 2x |
| `q_auto` | Cloudinary tự chọn mức nén vừa mắt (bỏ qua prop `quality` của `next/image`) |
| `f_auto` | Trả WebP/AVIF nếu trình duyệt hỗ trợ, không thì giữ định dạng gốc |

- Đo trên Cloudinary thật với ảnh 1600px: ảnh gốc 11,5 KB PNG; qua loader ở 384px còn **1,1 KB WebP**. Ảnh chụp thật thì chênh lệch lớn hơn nhiều.
- Ảnh giữ chỗ của dữ liệu seed (`placehold.co`) cũng được đổi cỡ theo URL. URL loader không đổi được (ảnh `blob:` xem trước khi upload, host lạ) thì `CatalogImage` hiện nguyên ảnh (`unoptimized`).
- Mặc định lazy load. Ảnh đầu trang (ảnh chính trang chi tiết sản phẩm sau này) thì truyền `priority`.
- **Luôn truyền `sizes` khi dùng `fill`**, ví dụ `sizes="(min-width: 768px) 25vw, 50vw"`; thiếu `sizes` thì trình duyệt coi ảnh rộng bằng màn hình và tải ảnh quá to.
- Mỗi cỡ ảnh mới là 1 lượt biến đổi trên Cloudinary (gói Free có hạn mức theo tháng). Cỡ đã tạo được cache trên CDN, không tính lại.
- Khi chạy test, `next.config.mjs` không được đọc, nên [`tests/setup.js`](client/tests/setup.js) truyền cùng loader qua prop `loader` để `next/image` thật chạy đúng như khi build.


### 3.19 Lọc, sắp xếp, sản phẩm liên quan (server)

[`product.service.js`](server/src/services/catalog/product.service.js) · [`parseListQuery`](server/src/validators/catalog/catalog.validator.js)

**Trường mới của Product:**

| Trường | Ý nghĩa |
|---|---|
| `skinTypes` | Loại da phù hợp: `dau`, `kho`, `hon-hop`, `nhay-cam`, `thuong`. Mảng rỗng = không dành riêng cho da (son, nước hoa, tóc) |
| `ingredients`, `usage` | Tab "Thành phần", "Cách dùng" (văn bản thuần, giữ xuống dòng) |
| `soldCount` | Số đã bán, dùng cho "Bán chạy". **Admin không sửa được qua API**: đơn hàng (giai đoạn sau) sẽ cập nhật; seed đặt số mẫu |

**Lọc** (`GET /api/products`):

- **Trong một nhóm là HOẶC, giữa các nhóm là VÀ.** Ví dụ `?brand=cocoon,klairs&skin=dau` nghĩa là (Cocoon hoặc Klairs) và hợp da dầu. Nhiều giá trị viết bằng dấu phẩy hoặc lặp tham số (`brand=a&brand=b`).
- **Khoảng giá** `minPrice`, `maxPrice`: lấy sản phẩm có khoảng giá (giá thấp nhất đến cao nhất của các biến thể) **giao** với khoảng lọc, tức có biến thể có thể nằm trong khoảng. Nhập ngược (từ 500k đến 100k) thì tự đảo lại.
- Giá trị lạ (object, số âm, loại da không có) bị bỏ qua, không báo lỗi: URL do khách tự sửa không làm hỏng trang.
- Danh sách công khai **không trả** `description`, `ingredients`, `usage` để nhẹ hơn; trang chi tiết mới có đủ.
- `sort=best-selling`: theo `soldCount` giảm dần. Thêm index cho `soldCount`, `minPrice`, `skinTypes`.

**Sản phẩm liên quan** (`GET /api/products/:slug/related`, tối đa 8), theo thứ tự ưu tiên:

1. Cùng danh mục: trùng nhiều loại da hơn đứng trước, cùng mức thì bán chạy hơn đứng trước.
2. Chưa đủ 8: cùng thương hiệu (danh mục khác).
3. Vẫn chưa đủ: cùng loại da ở danh mục khác (ví dụ nước tẩy trang cho da nhạy cảm → kem chống nắng cho da nhạy cảm).

Không bao giờ có chính sản phẩm đó, sản phẩm ẩn, hay sản phẩm lặp.

**Seed** ([`seed-data.js`](server/scripts/seed-data.js)): mỗi sản phẩm chăm sóc da có loại da riêng; "Thành phần" và "Cách dùng" theo danh mục, thêm "Hoạt chất nổi bật" dò theo tên (Niacinamide, BHA, Vitamin C...). **Đây là dữ liệu mẫu, không phải thông tin chính thức của hãng.** Số đã bán mẫu cố định theo tên; chạy lại seed không ghi đè số đã bán khác 0.

### 3.20 Trang khách: lấy dữ liệu và cache

[`client/src/lib/catalog.server.js`](client/src/lib/catalog.server.js) · [`client/src/lib/catalog.js`](client/src/lib/catalog.js)

Trang chủ, danh sách, chi tiết là **Server Component**: HTML trả về đã có sẵn sản phẩm (tốt cho SEO, hiện nhanh). Server Next.js gọi thẳng Express bằng `fetch` (biến `API_URL`).

```
Khách mở /products?brand=cocoon
   │
   ▼
Next.js (server) ── getProducts("brand=cocoon&limit=12") ──► 'use cache' (khoảng 1 phút)
   │                                                            │ hết hạn / chưa có
   │                                                            ▼
   │                                                   Express GET /api/products
   ▼
HTML có sẵn 12 thẻ sản phẩm
```

- **Cache** dùng `'use cache'` + `cacheLife(CATALOG_CACHE)` (`revalidate` 60 giây, khai báo ngay trong `catalog.server.js`). Đo trên bản production: lần đầu 250–440 ms, các lần sau khoảng 25 ms. Lỗi API không bị cache.
- **Admin lưu thì trang khách cập nhật ngay** (mục 3.23). Nếu chưa cấu hình hoặc Next không phản hồi, trang khách tự cập nhật sau tối đa khoảng 1 phút.
- **`next build` không cần Express đang chạy:** dữ liệu chỉ được lấy khi có khách truy cập. Trang chủ dùng `connection()`; trang danh sách và chi tiết đọc `searchParams` / `params` trong `<Suspense>` (quy tắc của `cacheComponents`). Banner trang chủ vẫn được dựng sẵn lúc build.
- Sản phẩm không tồn tại: trang "Không tìm thấy sản phẩm" kèm `<meta name="robots" content="noindex">`. Mã HTTP vẫn là `200` vì nội dung được gửi dần (streaming) sau khi phần khung đã gửi; Google không lập chỉ mục nhờ `noindex`.
- API sập: trang báo "Không tải được sản phẩm" kèm nút **Thử lại** (`error.js`, dùng `retry()` của Next 16).

### 3.21 Trang chủ và trang danh sách

[`app/page.js`](client/src/app/page.js) · [`app/products/page.js`](client/src/app/products/page.js) · [`FilterSidebar`](client/src/components/shop/FilterSidebar.js)

- **Trang chủ:** banner (nút "Mua sắm ngay", chọn nhanh loại da), 8 sản phẩm mới, 8 sản phẩm bán chạy, lưới thương hiệu. Mỗi khối tải riêng, khối nào xong hiện trước.
- **Bộ lọc nằm trên URL:** `?q=&category=&brand=&skin=&minPrice=&maxPrice=&sort=&page=`. Chia sẻ link, bookmark, nút Back đều giữ đúng bộ lọc. [`parseFilters`](client/src/lib/catalog.js) đọc URL, [`listUrl`](client/src/lib/catalog.js) tạo URL (bỏ giá trị mặc định cho gọn; đổi bộ lọc thì về trang 1).
- **Mỗi lựa chọn lọc là một `<Link>`**, không phải checkbox có JavaScript: lọc chạy được cả khi JS chưa tải xong. Khoảng giá tự nhập và ô tìm kiếm trên header là form GET (`next/form`).
- Danh mục chọn một; thương hiệu, loại da chọn nhiều. Bộ lọc đang bật hiện thành "chip" để bỏ từng cái; có "Xóa tất cả" (giữ cách sắp xếp).
- Mobile: thanh lọc gập sau nút "Bộ lọc" (checkbox + CSS, không cần JS); ô tìm kiếm trên header xuống hàng riêng.

### 3.22 Trang chi tiết sản phẩm

[`app/products/[slug]/page.js`](client/src/app/products/[slug]/page.js) · [`ProductPurchase`](client/src/components/shop/ProductPurchase.js) · [`ProductGallery`](client/src/components/shop/ProductGallery.js) · [`ProductTabs`](client/src/components/shop/ProductTabs.js)

- **Gallery:** ảnh lớn + dãy ảnh nhỏ, mũi tên trước / sau (vòng lại), ảnh đầu tải ngay (`priority`).
- **Chọn biến thể:** mặc định chọn biến thể **còn hàng** đầu tiên. Đổi biến thể thì đổi giá, giá gốc gạch ngang, % giảm, tồn kho ("Còn hàng" / "Chỉ còn N sản phẩm" khi ≤ 10 / "Hết hàng") và mã SKU. Biến thể hết hàng vẫn chọn được để xem, nút có gạch ngang.
- **Tab Mô tả / Thành phần / Cách dùng** theo chuẩn WAI-ARIA (phím ← → Home End). Nội dung hiển thị dạng văn bản, không render HTML (không lo chèn mã độc). Trống thì ghi "Đang cập nhật."
- Breadcrumb, nhãn thương hiệu, "Phù hợp với" (loại da) đều là link sang trang danh sách đã lọc sẵn.
- Tiêu đề trang, mô tả và ảnh Open Graph lấy theo sản phẩm (`generateMetadata`).
- Ô số lượng và nút "Thêm vào giỏ hàng" có từ Giai đoạn 4 (mục 3.28).


### 3.23 Trang khách cập nhật ngay khi admin lưu

[`storefront.service.js`](server/src/services/catalog/storefront.service.js) · [`app/internal/revalidate/route.js`](client/src/app/internal/revalidate/route.js) · [`lib/revalidate.js`](client/src/lib/revalidate.js)

```
Admin bấm Lưu ──► Express: lưu DB ──► POST {STOREFRONT_URL}/internal/revalidate
                                         header x-revalidate-secret, body { tags: ["products"] }
                                         │
                                         ▼
                              Next.js: kiểm tra khóa + tag ──► revalidateTag(tag, { expire: 0 })
                                         │
Express trả 200 cho admin ◄──────────────┘
Khách mở trang tiếp theo ──► cache đã bị xóa ──► lấy dữ liệu mới từ Express
```

- **Tag xóa theo loại thay đổi:** sản phẩm (thêm, sửa, ẩn / hiện, xóa) → `products`; danh mục → `categories` + `products`; thương hiệu → `brands` + `products`. Đổi tên danh mục / thương hiệu cũng phải xóa `products` vì tên hiện trên thẻ sản phẩm.
- **`{ expire: 0 }` thay vì `"max"` như ví dụ của Next:** với `"max"`, khách đầu tiên sau khi admin lưu vẫn thấy dữ liệu cũ trong lúc Next tải ngầm. Giá và tồn kho phải đúng, nên lượt xem đầu tiên chờ lấy dữ liệu mới (khoảng 0,3–0,4 giây).
- **Express chờ Next xóa xong (tối đa 2 giây) rồi mới trả kết quả cho admin:** khi admin thấy "đã lưu" thì cache đã sạch. Next sập hoặc chậm thì Express chỉ ghi log, thao tác của admin vẫn thành công, và trang khách tự cập nhật sau khoảng 1 phút.
- **Gọi ở controller, không ở service:** script seed dùng chung service nên nếu đặt ở service thì seed gọi sang Next 42 lần. Seed chỉ báo **một lần** sau khi xong.
- **Bảo mật:** khóa so sánh bằng `timingSafeEqual` (chống dò khóa qua thời gian phản hồi); chưa cấu hình khóa hoặc khóa dưới 16 ký tự thì luôn từ chối; chỉ nhận tag nằm trong danh sách (`products`, `categories`, `brands`, `product:<slug>`), tối đa 20 tag mỗi lần.
- Đường dẫn là `/internal/revalidate`, **không** nằm dưới `/api/*`, vì `/api/*` được chuyển tiếp sang Express.
- **Đã kiểm tra thật** (bản production): admin sửa giá 260.000 ₫ → 261.000 ₫, lượt xem ngay sau đó thấy 261.000 ₫. Đối chứng khi không cấu hình: lượt xem ngay sau đó vẫn là 260.000 ₫.


### 3.24 Giỏ hàng

[`Cart.js`](server/src/models/order/Cart.js) · [`cart.service.js`](server/src/services/order/cart.service.js)

- **Mỗi user một giỏ, lưu trên server** (theo tài khoản, dùng được trên nhiều thiết bị). Khách chưa đăng nhập có giỏ riêng trên trình duyệt, gộp vào giỏ tài khoản khi đăng nhập (mục 3.32).
- **Giỏ chỉ lưu sản phẩm, biến thể, số lượng; không lưu giá.** Mỗi lần xem giỏ, giá và tồn kho được đọc mới từ Product. Admin đổi giá thì giỏ hiện giá mới.
- **Kiểm tra tồn kho:** thêm vào giỏ tính cả số đã có trong giỏ ("Chỉ còn 5 sản phẩm (giỏ hàng đã có 4)"). Tăng số lượng vượt tồn kho thì `409`; giảm số lượng luôn được phép. Tối đa 99 mỗi loại, 50 loại mỗi giỏ.
- **Trạng thái từng dòng** khi xem giỏ: `ok` · `insufficient` (còn ít hơn số trong giỏ) · `out_of_stock` · `unavailable` (sản phẩm bị ẩn / xóa). Chỉ dòng `ok` được tính tiền; còn dòng khác thì `canCheckout = false`, nút đặt hàng bị khóa.
- **Hai request sửa giỏ cùng lúc** (2 tab bấm "Thêm"): Cart bật `optimisticConcurrency`, request lưu sau bị báo lỗi phiên bản và tự làm lại, không mất số lượng.
- **Phí giao hàng** (một chỗ duy nhất: [`pricing.js`](server/src/services/order/pricing.js)): 30.000 ₫, miễn phí từ 500.000 ₫. Giỏ hàng trả sẵn `subtotal`, `shippingFee`, `total` để client không tự tính.
- Mọi API giỏ hàng trả về **cả giỏ**, client cập nhật badge từ `count` (tổng số lượng).

### 3.25 Đặt hàng

[`Order.js`](server/src/models/order/Order.js) · [`order.service.js`](server/src/services/order/order.service.js)

```
POST /api/orders { addressId | address, note, paymentMethod: "cod", expectedTotal }
   │
   ▼
1. Lấy giỏ ra VÀ làm trống trong một lệnh (findOneAndUpdate)
   └─ bấm "Đặt hàng" 2 lần / 2 tab: request sau thấy giỏ trống -> 400, không tạo 2 đơn
2. Đọc giá, tồn kho HIỆN TẠI từ DB (bỏ qua mọi giá client gửi)
   ├─ có món ngừng bán / không đủ hàng -> 409 liệt kê từng món
   └─ tổng tiền khác expectedTotal (giá vừa đổi) -> 409 "tổng tiền mới là ..."
3. Trừ kho từng món bằng lệnh có điều kiện:
     updateOne({ variants: { $elemMatch: { _id, stock: { $gte: qty } } } }, { $inc: { stock: -qty, soldCount: +qty } })
   └─ 2 khách mua món cuối cùng lúc: chỉ 1 lệnh khớp điều kiện, kho không bao giờ âm
4. Lưu đơn: CHỤP LẠI tên, biến thể, SKU, ảnh, giá tại thời điểm mua
5. Báo trang khách xóa cache (tồn kho, số đã bán vừa đổi)

Lỗi ở bước 2 – 4: hoàn kho các món đã trừ + trả các món về giỏ
```

- **Transaction:** khi MongoDB hỗ trợ (Atlas), bước 1 – 4 chạy trong một transaction (mục 3.33). MongoDB standalone thì mỗi bước tự đảm bảo an toàn (lệnh có điều kiện, hoàn lại khi lỗi). Test chạy cả hai cách, có kịch bản 2 khách tranh món cuối, bấm đặt 2 lần cùng lúc, và lỗi giữa chừng.
- **Mã đơn** dạng `DH261127K3F9QZ` (DH + ngày + 6 ký tự, bỏ các ký tự dễ nhầm 0/O, 1/I/L).
- **Trạng thái:** Chờ xác nhận → Đã xác nhận → Đang giao → Đã giao, hoặc Đã hủy. Mỗi lần đổi được ghi vào `statusHistory` kèm người đổi (`customer` / `admin` / `system`). Khách tạo và hủy; admin chuyển các trạng thái khác (mục 3.29).
- **Địa chỉ** trong đơn là bản chụp: sửa sổ địa chỉ sau đó không làm đổi đơn cũ. Có thể lưu địa chỉ vừa nhập vào sổ (`saveAddress`), không lưu trùng.
- **Giới hạn**: 10 lần đặt hàng / 10 phút / tài khoản (chống tạo đơn rác để giữ kho).
- **Admin sửa sản phẩm trong lúc có đơn hàng:** form sửa gửi kèm `updatedAt` lúc mở form. Nếu sản phẩm đã đổi từ lúc đó (ví dụ đơn hàng vừa trừ kho), server trả `409` và yêu cầu tải lại; nếu không, tồn kho cũ trong form sẽ ghi đè số đã bị trừ.

### 3.26 Lịch sử, chi tiết, hủy đơn

- Khách chỉ xem được đơn **của mình**; đơn của người khác trả `404` (không lộ là có tồn tại).
- **Hủy đơn** chỉ khi còn "Chờ xác nhận". Đổi trạng thái có điều kiện trong một lệnh (`findOneAndUpdate({ status: "pending" })`) rồi mới hoàn kho, nên bấm hủy 2 lần cũng chỉ hoàn kho 1 lần. Hoàn kho trừ lại số đã bán; sản phẩm đã bị xóa thì bỏ qua phần hoàn kho của món đó, đơn vẫn hiện đúng nhờ dữ liệu đã chụp.

### 3.27 Hồ sơ và sổ địa chỉ

[`account.controller.js`](server/src/controllers/auth/account.controller.js) · [`account.routes.js`](server/src/routes/auth/account.routes.js) · [`account.service.js`](server/src/services/auth/account.service.js) · [`account.validator.js`](server/src/validators/auth/account.validator.js)

- Sửa **họ tên, số điện thoại**. Email chỉ xem (đổi email cần xác minh email mới, chưa làm).
- **Số điện thoại** di động Việt Nam: nhận khoảng trắng, dấu chấm, gạch nối, `+84`; lưu dạng `0912345678`.
- **Sổ địa chỉ** nằm trong User, tối đa 10 địa chỉ, luôn có đúng 1 địa chỉ mặc định (địa chỉ đầu tiên tự là mặc định; xóa địa chỉ mặc định thì địa chỉ khác thay thế). Địa chỉ mặc định được chọn sẵn ở trang thanh toán.
- Đổi mật khẩu và "Đăng xuất khỏi tất cả thiết bị" giữ nguyên từ Giai đoạn 1.

### 3.28 Giao diện giỏ hàng, thanh toán, đơn hàng

| Trang | Nội dung |
|---|---|
| Trang chi tiết sản phẩm | Chọn số lượng (tối đa = tồn kho) + "Thêm vào giỏ hàng"; thông báo kèm link "Xem giỏ hàng" |
| Header | Icon giỏ hàng + **badge** tổng số lượng (99+); link "Đơn hàng" |
| `/cart` | Từng dòng: ảnh, phân loại, giá, ô số lượng, xóa, cảnh báo hết hàng / không đủ; tạm tính, phí giao, gợi ý "mua thêm X để miễn phí giao hàng" |
| `/checkout` | Chọn địa chỉ trong sổ hoặc nhập địa chỉ mới (+ lưu vào sổ), ghi chú, COD, tóm tắt đơn. Gửi kèm tổng tiền đang thấy; giá đổi thì báo lỗi và tải lại giỏ |
| `/checkout/success?order=...` | Cảm ơn, mã đơn, tổng tiền, địa chỉ (đọc lại từ server, không tin URL) |
| `/orders` | Lịch sử đơn mới nhất trước, trạng thái, ảnh xem trước, "Xem thêm" |
| `/orders/[mã đơn]` | Sản phẩm với giá lúc mua, địa chỉ, ghi chú, lịch sử trạng thái, hủy đơn kèm lý do |
| `/profile` | Thông tin cá nhân, sổ địa chỉ, đổi mật khẩu, bảo mật |

- `/checkout`, `/orders` cần đăng nhập (`proxy.js` + `AuthGuard`). `/cart` thì không: khách chưa đăng nhập xem giỏ trên trình duyệt (mục 3.32).
- [`CartSync`](client/src/components/cart/CartSync.js) trong layout: chưa đăng nhập thì đếm giỏ trên trình duyệt; đăng nhập xong thì gộp giỏ rồi lấy số lượng cho badge. Store chỉ giữ **số lượng**, nội dung giỏ luôn lấy từ server.
- Ô số lượng: nút -/+ cập nhật ngay; gõ trực tiếp chỉ gửi khi rời ô hoặc nhấn Enter (không gọi API theo từng phím).


### 3.29 Quản lý đơn hàng (admin)

[`adminOrder.controller.js`](server/src/controllers/admin/adminOrder.controller.js) · [`AdminOrderTable`](client/src/components/admin/AdminOrderTable.js) · [`AdminOrderDetail`](client/src/components/admin/AdminOrderDetail.js)

```
Chờ xác nhận ──► Đã xác nhận ──► Đang giao ──► Đã giao (ghi deliveredAt)
     │   └──────────────────────────►▲
     │                │              │
     └────────────────┴──────────────┴──► Đã hủy (hoàn kho + email cho khách)
```

"Chờ xác nhận" chuyển thẳng được sang "Đang giao" (cửa hàng xác nhận và gửi hàng cùng lúc).

- Chỉ chuyển theo sơ đồ trên (`ORDER_TRANSITIONS`). Bỏ bước, quay lại, sửa đơn đã giao / đã hủy thì `409`.
- **Đổi trạng thái có điều kiện trong một lệnh** (`findOneAndUpdate({ status: { $in: [trạng thái hợp lệ] } })`): khách bấm hủy đúng lúc admin bấm xác nhận thì chỉ một bên thành công, kho hoàn đúng một lần.
- Hủy ở bất kỳ bước nào trước "Đã giao" đều hoàn kho, báo trang khách cập nhật, gửi email cho khách. Ghi chú của admin được lưu vào lịch sử (khách xem được); khi hủy thì là lý do hủy.
- Danh sách: tab theo trạng thái (kèm số đơn mỗi trạng thái), tìm theo mã đơn (đầu mã), tên / SĐT người nhận, email khách. Trang tổng quan có thẻ "Đơn chờ xác nhận", bấm vào thì mở sẵn tab đó (`/admin/orders?status=pending`).

### 3.30 Tự hủy đơn quá hạn

[`orderAutoCancel.job.js`](server/src/jobs/orderAutoCancel.job.js)

- Đơn "Chờ xác nhận" quá `ORDER_AUTO_CANCEL_HOURS` (mặc định 72) giờ bị hủy bởi `system`, hoàn kho, gửi email. Kiểm tra mỗi 60 phút; lần đầu chạy 30 giây sau khi server khởi động (server tắt lâu thì bật lên xử lý luôn đơn đã quá hạn).
- Mỗi đơn hủy có điều kiện "còn Chờ xác nhận": admin vừa xác nhận đúng lúc đó thì đơn được giữ. Chạy nhiều instance cùng lúc vẫn an toàn. Không chạy chồng; lỗi chỉ ghi log. Mỗi lần tối đa 100 đơn.

### 3.31 Email

[`mail.service.js`](server/src/services/mail/mail.service.js) · [`orderMail.service.js`](server/src/services/mail/orderMail.service.js)

- Gửi qua SMTP bằng `nodemailer`: email xác nhận khi đặt hàng, email khi đơn bị cửa hàng hủy hoặc tự hủy. Có cả bản HTML và bản chữ thường.
- **Không chờ email gửi xong mới trả kết quả đặt hàng** (SMTP có thể chậm vài giây). Gửi lỗi chỉ ghi log, đơn hàng vẫn thành công.
- Mọi dữ liệu khách nhập (tên, địa chỉ, ghi chú, lý do hủy) được escape trước khi chèn vào HTML: không chèn được thẻ / script vào email.
- Chưa cấu hình `SMTP_HOST` thì không gửi, chỉ ghi log `[email] (chưa cấu hình SMTP, không gửi) ...`. Dùng Gmail: `SMTP_HOST=smtp.gmail.com`, `SMTP_USER` là địa chỉ Gmail, `SMTP_PASS` là **App Password** (không phải mật khẩu đăng nhập).
- Đã gửi thử thật qua SMTP thử nghiệm Ethereal: email hiển thị đúng mã đơn, sản phẩm, tổng tiền, địa chỉ, nút "Xem đơn hàng".

### 3.32 Giỏ hàng khi chưa đăng nhập

[`lib/guestCart.js`](client/src/lib/guestCart.js)

```
Chưa đăng nhập: "Thêm vào giỏ" ──► localStorage "guestCart" [{ productId, variantId, quantity }]
                /cart ──► POST /api/cart/preview (server tính giá, tồn kho; không lưu gì)
                "Đăng nhập để đặt hàng" ──► /login?redirect=/checkout
Đăng nhập xong: POST /api/cart/merge ──► cộng vào giỏ tài khoản (không vượt tồn kho), xóa giỏ trình duyệt
                ──► /checkout thấy đủ món
```

- Giỏ trên trình duyệt chỉ có id và số lượng, không có giá; giá / tồn kho luôn hỏi server.
- **Gộp đúng một lần:** React chạy effect 2 lần ở môi trường dev, nên việc gộp được chặn để chỉ gọi API một lần (nếu không, số lượng bị nhân đôi). Giỏ trình duyệt bị xóa trước khi gọi API, lỗi thì trả lại.
- Trang giỏ và trang thanh toán **chờ việc gộp xong** rồi mới tải giỏ (không bị thấy "giỏ trống" ngay sau khi đăng nhập).
- Món hết hàng / ngừng bán / vượt tồn kho khi gộp được báo lại trên trang giỏ ("X chỉ còn 2 sản phẩm, giỏ hàng có 2").

### 3.33 Transaction khi đặt / hủy đơn

[`utils/transaction.js`](server/src/utils/transaction.js)

- Lúc chạy, server hỏi MongoDB (`hello`): có `setName` (replica set, Atlas) thì đặt hàng, hủy đơn, admin đổi trạng thái, tự hủy đơn đều chạy trong transaction. Lỗi ở bất kỳ bước nào thì MongoDB hủy toàn bộ (giỏ, kho, số đã bán, đơn), không cần tự hoàn lại.
- MongoDB standalone (Docker ở máy dev) không hỗ trợ transaction: vẫn dùng cách cũ (mỗi bước có điều kiện, lỗi thì tự hoàn kho và trả món về giỏ). Đặt `MONGO_TRANSACTIONS=off` để luôn dùng cách này.
- Test chạy cả hai: `orders.test.js` trên MongoDB standalone, `orders.transaction.test.js` trên replica set (`MongoMemoryReplSet`), có kịch bản lỗi ở bước lưu đơn thì kho, số đã bán và giỏ đều về như cũ.


### 3.34 Quản lý người dùng, khóa tài khoản

[`adminUser.service.js`](server/src/services/admin/adminUser.service.js) · [`AdminUserTable`](client/src/components/admin/AdminUserTable.js) · [`AdminUserDetail`](client/src/components/admin/AdminUserDetail.js)

Khóa tài khoản phải có hiệu lực **ngay**, kể cả với phiên đang mở:

| Chỗ kiểm tra | Tài khoản bị khóa thì |
|---|---|
| Lúc khóa | Thu hồi mọi refresh token (`revokedReason: "locked"`) |
| `protect` (mọi API cần đăng nhập) | `401 "Tài khoản đã bị khóa"`: access token còn hạn cũng bị từ chối |
| `/auth/refresh` | Từ chối (phiên đã bị thu hồi, user bị khóa) |
| Đăng nhập | **Đúng mật khẩu** mới báo `403 "Tài khoản đã bị khóa. Lý do: ..."`; sai mật khẩu vẫn báo chung "Email hoặc mật khẩu không đúng", để người lạ không dò được tài khoản nào bị khóa |

- `protect` trả **401** chứ không phải 403: client coi như hết phiên, thử refresh, thất bại, rồi tự đăng xuất về trang đăng nhập. Nếu là 403, giao diện sẽ kẹt ở trạng thái "đã đăng nhập" mà không gọi được API nào.
- Không tự khóa chính mình (`400`), không khóa admin (`409`): tránh mất hết quyền quản trị.
- "Đã chi" = tổng tiền các đơn đã giao.

### 3.35 Dashboard: số liệu và biểu đồ

[`stats.service.js`](server/src/services/admin/stats.service.js) · [`AdminDashboard`](client/src/components/admin/AdminDashboard.js) · [`RevenueChart`](client/src/components/admin/RevenueChart.js)

`GET /api/admin/stats?months=12` chạy song song các aggregation:

| Số liệu | Cách tính |
|---|---|
| Doanh thu theo tháng | Đơn **đã giao** (COD: chỉ đơn đã giao mới thu được tiền), nhóm theo **tháng giao hàng** (`deliveredAt`) bằng `$dateToString` với `timezone: "Asia/Ho_Chi_Minh"`. Tháng không có đơn vẫn có mặt (doanh thu 0) |
| Số đơn theo trạng thái | Theo ngày đặt, trong khoảng thời gian |
| Top 5 sản phẩm | `$unwind` các dòng đơn, cộng số lượng theo sản phẩm, không tính đơn đã hủy |
| Số khách | Khách có ít nhất 1 đơn không hủy trong khoảng; kèm tổng số tài khoản khách |
| Mã giảm giá | Đơn **không hủy** đặt trong khoảng, có `coupon.code`: một `$facet` tính tổng (số đơn, tiền đã giảm, doanh số = tổng khách trả) và top 5 mã theo số lần dùng. Tỉ lệ = đơn dùng mã / đơn không hủy |
| Giá trị trung bình / đơn | Doanh thu / số đơn đã giao |

- **Giờ Việt Nam:** đơn giao lúc 01:00 ngày 1/11 giờ VN (tức 18:00 ngày 31/10 giờ UTC) tính vào tháng 11. Có test riêng cho trường hợp biên này.
- **Biểu đồ** (Recharts): một chuỗi số liệu nên một màu (`#e11d48`, đã kiểm tra đạt tương phản ≥ 3:1 trên nền trắng) và không cần chú thích. Cột tối đa 24px, bo 4px ở đầu, lưới mảnh liền màu xám nhạt. Tooltip khi rê chuột hoặc dùng bàn phím (giá trị đứng trước, tháng và số đơn đứng sau). Có **nút xem dạng bảng** để đọc đủ số liệu không cần rê chuột. Tiêu đề ghi tháng cao nhất.
- **Top sản phẩm:** danh sách xếp hạng, mỗi dòng một thanh cùng tông (nền nhạt, phần đầy đậm), dài theo tỉ lệ với sản phẩm đứng đầu.
- **Đổi khoảng thời gian:** mọi số liệu bên dưới đổi theo; trong lúc tải, số cũ được giữ lại (làm mờ), không nhảy bố cục.
- Doanh thu là số lớn nhất trang, các chỉ số khác nhỏ hơn.

### 3.36 Đơn hàng mẫu cho dashboard

[`scripts/seed-orders-data.js`](server/scripts/seed-orders-data.js)

- `npm run seed:orders`: 30 khách mẫu (email `@sample.cosmetics.local`, mật khẩu ngẫu nhiên, không đăng nhập được) và khoảng 165 đơn trải 12 tháng, tăng dần theo thời gian, khoảng 12% bị hủy. Ngẫu nhiên có hạt giống cố định: chạy lại ra cùng dữ liệu, không nhân đôi.
- **Không đụng tồn kho và số đã bán** của sản phẩm (đơn "trong quá khứ"). Vì vậy đơn mẫu chỉ ở trạng thái **Đã giao / Đã hủy**: nếu có đơn mẫu "Chờ xác nhận", admin hủy hoặc job tự hủy sẽ hoàn kho số hàng chưa từng bị trừ, làm tồn kho tăng sai.
- `npm run seed:orders -- --remove` chỉ xóa khách mẫu và đơn của họ; khách và đơn thật giữ nguyên.


### 3.37 Tìm kiếm và phân trang người dùng khi dữ liệu lớn

[`utils/search.js`](server/src/utils/search.js) · [`adminUser.service.js`](server/src/services/admin/adminUser.service.js) · [`AdminUserTable`](client/src/components/admin/AdminUserTable.js) · [`Pagination`](client/src/components/admin/Pagination.js)

**Vấn đề:** tìm bằng regex "chứa" không phân biệt hoa thường (`/hoa/i`) thì MongoDB **không dùng được index**, phải đọc từng người dùng một. Vài trăm người thì không sao, vài trăm nghìn người thì mỗi lần gõ là một lần quét cả collection. Thêm nữa, gõ "hoa" không ra "Hòa".

**Cách làm:** mỗi người dùng lưu sẵn mảng `searchKeywords` (có index), tự tính lại mỗi khi đổi tên / email / SĐT:

| Dữ liệu | Từ khóa |
|---|---|
| Tên "Nguyễn Thị Hòa" | `nguyen`, `thi`, `hoa` (bỏ dấu, `đ` thành `d`) |
| Email "Hoa.Ng@Example.com" | `hoa.ng@example.com`, `example.com` |
| SĐT "+84 912 345 678" | `84912345678`, `0912345678` |

Chuỗi admin gõ được tách thành từng từ, mỗi từ thành một regex **có neo đầu** (`/^thi/`, `/^hoa/`), người dùng phải khớp **tất cả** (`$all`). Regex có neo đầu, phân biệt hoa thường (từ khóa đã là chữ thường) thì MongoDB quét đúng một đoạn index. Có test kiểm tra kế hoạch truy vấn là `IXSCAN`, không phải `COLLSCAN`.

| Gõ | Ra |
|---|---|
| `hoa` | "Nguyễn Thị **Hòa**", "**Hoà**ng Văn Đức" (khớp đầu từ, không cần dấu) |
| `hoa duc` | Chỉ "Hoàng Văn Đức" (mọi từ phải khớp) |
| `hoa.ng`, `example.com` | Theo đầu email, theo tên miền |
| `0912 345`, `0912.345`, `+84 912 345` | Đều thành `0912345`, khớp đầu SĐT |
| `(.*`, `---` | Ký tự đặc biệt được thoát; toàn ký tự lạ thì không ra ai |

- **Đánh đổi:** chỉ khớp **đầu** từ, không khớp giữa từ ("guyen" không ra "Nguyễn", "345678" không ra "0912345678"). Đổi lại, tìm luôn nhanh dù dữ liệu lớn.
- **Người dùng cũ** (tạo trước khi có `searchKeywords`): server khởi động thì chạy nền, bổ sung theo lô 500 người, chỉ đụng tới người chưa có. Lần sau không còn gì để làm.
- **Index thêm cho danh sách:** `{ createdAt, _id }` (mới nhất trước), `{ isLocked, createdAt }`, `{ role, createdAt }`. Số "Tất cả" dùng `estimatedDocumentCount` (đọc từ metadata, không đếm từng người).
- **Trang đơn hàng admin** dùng cùng cách (bộ lọc `status, q, page, limit` trên URL, tự tìm khi gõ, giữ bảng cũ khi tải). Số trang và tổng trong dòng "Hiển thị 21–40 trong 147" lấy từ **cùng lần tải** với bảng đang hiện, không ghép số trang mới trên URL với tổng của bộ lọc cũ.
- **Client:** bộ lọc đọc / ghi trên URL bằng `history.pushState` (Next.js đồng bộ với `useSearchParams`), nên nút Back quay về bộ lọc trước. Gõ tìm kiếm dùng `replaceState` để không tạo một mục lịch sử mỗi lần gõ. Giá trị lạ trên URL (`?page=-3&limit=7`) về mặc định.


### 3.38 Mã giảm giá

[`Coupon.js`](server/src/models/order/Coupon.js) · [`coupon.service.js`](server/src/services/order/coupon.service.js) · [`AdminCoupons`](client/src/components/admin/AdminCoupons.js) · [`CheckoutForm`](client/src/components/checkout/CheckoutForm.js)

| Trường | Ý nghĩa |
|---|---|
| `code` | Chữ không dấu, số, `-`, `_` (3–30 ký tự), lưu chữ hoa; khách gõ thường vẫn khớp |
| `type`, `value`, `maxDiscount` | `percent` (1–100%, giảm tối đa `maxDiscount`) hoặc `fixed` (số tiền) |
| `minSubtotal` | Tạm tính tối thiểu (chưa gồm phí giao hàng) |
| `startsAt`, `expiresAt` | Khoảng thời gian áp dụng (trống = không giới hạn) |
| `usageLimit`, `perUserLimit` | Tổng số lượt và số lượt mỗi khách (trống = không giới hạn) |
| `usedCount` | Do hệ thống tăng / giảm |

**Đặt hàng có mã** (trong cùng các bước đặt hàng ở mục 3.25):

1. Kiểm tra lại mã ở server với tạm tính **lấy từ DB**: số tiền giảm client gửi lên bị bỏ qua.
2. Giữ một lượt bằng **một lệnh có điều kiện**: `updateOne({ _id, isActive, usedCount < usageLimit }, { $inc: { usedCount: 1 } })`. Hai khách cùng dùng lượt cuối thì chỉ một lệnh khớp.
3. Lượt mỗi khách đếm số đơn **chưa hủy** của khách có mã này.
4. Đơn lưu lại `coupon { code, type, value }` và `discount`. `expectedTotal` (tổng khách thấy) đã trừ giảm giá: mã vừa đổi mức giảm thì server từ chối, không âm thầm tính số khác.
5. Lỗi giữa chừng (hết hàng...): transaction hủy cả lượt vừa giữ; không có transaction thì tự trả lại lượt (như hoàn kho).

- **Miễn phí giao hàng xét theo tạm tính trước giảm**: dùng mã không làm khách mất miễn phí giao hàng.
- **Hủy đơn trả lại lượt** (`usedCount - 1`), khách dùng lại được.
- Mã đã có người dùng: không đổi được chữ mã, không xóa được (đơn cũ vẫn ghi mã này), chỉ tắt.
- `POST /api/coupons/check` (trang thanh toán): tính số giảm theo **giỏ hàng hiện tại trên server**; giới hạn 20 lần / 10 phút / tài khoản để chống dò mã.
- **Mã công khai** (`isPublic`): `GET /api/coupons/available` trả các mã công khai đang áp dụng (đang bật, trong thời gian, còn lượt), mỗi mã kèm số tiền giảm **tính theo giỏ hiện tại** hoặc lý do chưa dùng được (chưa đủ đơn tối thiểu, khách đã dùng hết lượt). Mã dùng được đứng trước, giảm nhiều đứng trước; tối đa 20 mã. Bấm "Dùng" vẫn đi qua `/coupons/check` (server kiểm tra lại). Không trả `usedCount`, `usageLimit` ra ngoài.

### 3.39 Thanh toán MoMo

[`momo.service.js`](server/src/services/payment/momo.service.js) · [`payment.service.js`](server/src/services/payment/payment.service.js) · [`MomoReturn`](client/src/components/checkout/MomoReturn.js)

```
Khách bấm "Thanh toán với MoMo"
  └─► POST /api/orders (paymentMethod: momo)
        ├─ tạo đơn "Chờ xác nhận / Chưa thanh toán", TRỪ KHO (giữ hàng), hạn thanh toán 30 phút
        └─ gọi MoMo /v2/gateway/api/create (ký HMAC-SHA256) ─► payUrl
  └─► trình duyệt sang trang MoMo, khách thanh toán
  └─► MoMo báo kết quả theo 2 đường (đường nào tới trước cũng được, chỉ xử lý 1 lần):
        ├─ IPN: server MoMo POST /api/payments/momo/ipn
        └─ chuyển khách về /checkout/momo-return?...&signature=...
             └─ trang gửi nguyên tham số cho POST /api/payments/momo/return
  └─► server KIỂM TRA CHỮ KÝ + số tiền ─► "Đã thanh toán" (lưu mã giao dịch), gửi email xác nhận
```

- **Không tin kết quả trên URL:** `resultCode=0` trên URL ai cũng sửa được. Server ký lại các trường theo đúng thứ tự MoMo quy định bằng `secretKey` của shop và so chữ ký (so sánh thời gian hằng). Sai chữ ký, sai `partnerCode`, sửa số tiền: `400`, đơn không đổi.
- **Trên máy dev**, MoMo không gọi được IPN tới `localhost`, nhưng đường "chuyển khách về" vẫn xác nhận được (cũng có chữ ký). Production cần `MOMO_IPN_URL` truy cập được từ Internet, để khách đóng trình duyệt ngay sau khi trả tiền vẫn ghi nhận.
- **Mỗi lần thanh toán một `orderId` MoMo** (`DH...-XXXXXX`): MoMo không nhận trùng `orderId`, khách thanh toán lại thì tạo mã mới. Đơn lưu danh sách các lần thử để nhận ra kết quả gửi về.
- **Chỉ xử lý 1 lần:** cập nhật có điều kiện `payment.status = "unpaid"`. IPN và trang quay về tới cùng lúc, hay MoMo gửi IPN lặp lại, đều không ghi 2 lần, không gửi 2 email.
- **Admin:** đơn MoMo chưa thanh toán chỉ hủy được; điều kiện "đã thanh toán hoặc COD" nằm ngay trong lệnh đổi trạng thái.
- **Quá hạn thanh toán** (`PAYMENT_TIMEOUT_MINUTES`, mặc định 30): job tự hủy đơn (mục 3.30) hủy đơn, hoàn kho, trả lượt mã. Điều kiện "chưa thanh toán" nằm trong lệnh hủy: tiền về đúng lúc đó thì đơn được giữ.
- **Hoàn tiền:** đơn đã thanh toán bị hủy (khách hủy, admin hủy, quá 72 giờ chưa xác nhận) thì gọi API hoàn tiền của MoMo sau khi đơn đã hủy xong. Thành công: "Đã hoàn tiền". Lỗi: "Hoàn tiền thất bại" kèm lý do, admin bấm "Thử hoàn tiền lại" hoặc hoàn tay trên MoMo Business. **Tiền về sau khi đơn đã bị hủy** (khách thanh toán trên trang MoMo sau hạn): ghi nhận rồi hoàn tiền ngay.
- **COD:** "Đã thanh toán" khi giao thành công.
- Trang MoMo sandbox hiện đồng hồ hết hạn khoảng 100 phút (bỏ qua thời hạn shop gửi), dài hơn hạn 30 phút của shop. Khách thanh toán sau khi đơn đã tự hủy thì được hoàn tiền tự động như trên.
- Chuyển khách sang trang thanh toán chỉ khi `payUrl` là `https://*.momo.vn`.

**Chạy thử:** điền khóa test công khai (ghi trong `server/.env.example`) vào `server/.env`, chọn MoMo khi thanh toán, trên trang MoMo chọn "Thanh toán bằng thẻ ATM" và nhập thẻ test của MoMo: số thẻ `9704 0000 0000 0018`, tên `NGUYEN VAN A`, ngày phát hành `03/07`, số điện thoại bất kỳ, OTP `OTP`.

### 3.40 Đánh giá sản phẩm

[`Review.js`](server/src/models/catalog/Review.js) · [`review.service.js`](server/src/services/catalog/review.service.js) · [`ProductReviews`](client/src/components/shop/ProductReviews.js) · [`AdminReviews`](client/src/components/admin/AdminReviews.js)

- **Ai được đánh giá:** khách có đơn **"Đã giao"** chứa sản phẩm đó. Đánh giá lưu kèm đơn và phân loại đã mua ("Phân loại: 50ml"). Mỗi khách một đánh giá cho mỗi sản phẩm (unique index `{ product, user }`); sửa / xóa được.
- **Điểm trung bình tính sẵn trên sản phẩm** (`ratingAvg`, `ratingCount`): tính lại bằng aggregation mỗi khi thêm / sửa / xóa / ẩn đánh giá, để thẻ sản phẩm và sắp xếp "Đánh giá cao" không phải đếm lại. Cập nhật với `timestamps: false`: không đổi `updatedAt` của sản phẩm, form sửa sản phẩm admin đang mở không bị báo "dữ liệu đã thay đổi" (mục 3.16).
- **Tên người viết:** tên gọi + chữ cái đầu của họ ("Nguyễn Thị Hòa" → "Hòa N."), không lộ email.
- **Ảnh** (tối đa 3): upload qua `POST /api/reviews/images` vào thư mục `CLOUDINARY_FOLDER/reviews`, cạnh dài tối đa 1200px. Validator chỉ nhận ảnh trong thư mục này (không trỏ được tới ảnh sản phẩm hay ảnh ngoài). Bỏ ảnh khi sửa / xóa đánh giá thì xóa trên Cloudinary; job dọn ảnh mồ côi coi ảnh đánh giá (kể cả đánh giá bị ẩn) là đang dùng.
- **Admin ẩn đánh giá** kèm lý do: không hiện, không tính điểm; người viết thấy đánh giá đang bị ẩn và lý do. "Đã sửa" chỉ hiện khi chính khách sửa (`editedAt`), admin ẩn / hiện không tính.
- **Cửa hàng trả lời** (`reply { text, at, by }`): `PUT /api/admin/reviews/:id/reply`, chuỗi rỗng = xóa. Cập nhật với `timestamps: false` nên không đổi `updatedAt` và không gắn "Đã sửa" cho đánh giá của khách. API công khai chỉ trả `text`, `at`, không lộ admin nào trả lời. **Email báo khách** chỉ gửi khi đánh giá chưa có câu trả lời (lệnh cập nhật trả về bản trước khi sửa để biết điều này): sửa câu trả lời không gửi lại; xóa rồi trả lời lại thì tính là lần đầu. Gửi không chờ, SMTP lỗi vẫn lưu câu trả lời; nội dung khách / admin nhập đều được escape HTML.
- Trang sản phẩm đã cache (mục 3.20): đánh giá tải phía trình duyệt; điểm trên thẻ sản phẩm cập nhật nhờ báo xóa cache (mục 3.23) mỗi khi đánh giá thay đổi.

### 3.41 Trợ lý AI: lớp gọi model

[`provider.js`](server/src/services/ai/provider.js) · [`ollama.provider.js`](server/src/services/ai/providers/ollama.provider.js) · [`mock.provider.js`](server/src/services/ai/providers/mock.provider.js) · [`ai-ping.js`](server/scripts/ai-ping.js)

- **Một định dạng chung, nhiều provider.** Phần còn lại của app chỉ gọi `getProvider().chat({ messages, tools, signal, onText })` và nhận `{ text, toolCalls, usage }`. Tin nhắn dạng `{ role, content, toolCalls?, toolName? }`, tool dạng `{ name, description, parameters (JSON Schema) }`. Mỗi provider tự đổi sang định dạng riêng của nó. Muốn dùng model trả phí khi deploy demo thì chỉ thêm 1 file trong `providers/`, phần tool, vòng lặp, API, giao diện giữ nguyên.
- **Chọn bằng `AI_PROVIDER`**, đọc lại mỗi lần gọi. Trống thì tắt: `getProvider()` báo `503`, các phần khác của shop vẫn chạy (giống Cloudinary, MoMo). Giá trị lạ (gõ nhầm) thì server dừng ngay lúc khởi động, không chạy nhầm cấu hình.
- **Ollama** (`POST /api/chat`, dùng `fetch` có sẵn, không thêm thư viện):
  - Bật stream: Ollama trả **NDJSON**, mỗi dòng một object JSON. Một dòng có thể bị cắt giữa 2 mẩu dữ liệu mạng, nên phải giữ phần dư và ghép lại trước khi đọc. Chữ được đẩy dần qua `onText` để sau này stream về trình duyệt.
  - Gửi `num_ctx` (mặc định 8192, vì Ollama mặc định 4096 không đủ chỗ) và `keep_alive` (giữ model trong bộ nhớ 30 phút, tránh lần nào cũng nạp lại mất 40–100 giây).
  - **Tham số tool model gửi về không đáng tin:** có lúc là object, có lúc là chuỗi JSON, có lúc là chuỗi hỏng. Object và chuỗi JSON đúng được đọc bình thường; chuỗi hỏng thành `null` để vòng lặp ở bước sau báo lại cho model, không làm sập request. Thiếu `id` thì tự tạo.
  - **Lỗi được đổi thành thông báo dễ hiểu:** Ollama chưa chạy → `503` "Không kết nối được Ollama"; chưa tải model → `503` kèm lệnh `ollama pull ...`; quá `AI_TIMEOUT_SECONDS` → `504`; lỗi khác (hết bộ nhớ, lỗi giữa chừng) → `502`. Dòng JSON hỏng trong stream thì bỏ qua. **Khách tự hủy** (đóng trình duyệt, truyền `signal`) thì ném lại lỗi hủy nguyên vẹn, để nơi gọi bỏ qua thay vì báo lỗi.
  - `status()` gọi `GET /api/tags`: Ollama có chạy không, đã có model chưa (tên không ghi tag thì hiểu là `:latest`), kèm danh sách model đang có.
- **Mock:** không có kịch bản thì trả một câu mẫu, chữ hiện dần, để làm giao diện mà không cần Ollama. Trong test thì xếp sẵn kịch bản bằng `enqueue()` (ví dụ lần 1 gọi tool, lần 2 trả lời) và xem lại các lần gọi qua `calls`.
- **`npm run ai:ping`:** hỏi thử ngay trên terminal, không cần MongoDB hay server. Kiểm tra trạng thái, gửi kèm 1 tool mẫu `search_products` để xem model có biết gọi tool không, in chữ trả về dần dần, tool được gọi, số token và thời gian.
- **Đã chạy thử thật** (RTX 3050 Laptop 4GB VRAM, RAM 16GB):

  | | `qwen2.5:3b` | `qwen2.5:7b` |
  |---|---|---|
  | Câu *"Da dầu, hay mụn, dưới 400k dùng sữa rửa mặt nào?"* | Gọi đúng `search_products({ query: "sữa rửa mặt", skinType: "dau", maxPrice: 400000 })` | Gọi đúng, cùng tham số |
  | Thời gian gọi tool (model đã nạp) | khoảng 1 giây | khoảng 6 giây |
  | Trả lời chữ ~120 token | khoảng 7 giây | khoảng 30 giây (không vừa VRAM, chạy một phần bằng CPU) |
  | Chất lượng tư vấn tự do | **Có lỗi chuyên môn** (chống nắng buổi tối, thứ tự bước sai) | Đúng, nhưng **đôi khi viết lan sang cả một lượt "user" tự bịa** ở cuối |

  Rút ra cho các bước sau: **model nhỏ gọi tool tốt nhưng kiến thức tự do không đáng tin**, nên câu trả lời phải dựa vào dữ liệu thật từ tool (thành phần, loại da, cách dùng của sản phẩm), thẻ sản phẩm hiển thị lấy từ kết quả tool chứ không lấy từ chữ model viết, và cần lọc phần chữ model viết lan ra.

### 3.42 Trợ lý AI: tool tìm sản phẩm

[`tools/index.js`](server/src/services/ai/tools/index.js) · [`products.tool.js`](server/src/services/ai/tools/products.tool.js) · [`productQuery.js`](server/src/services/ai/tools/productQuery.js)

- **Hai tool, chỉ đọc:** `search_products({ query, skinType, category, brand, minPrice, maxPrice, sort })` và `get_product({ slug })`. Chỉ sản phẩm **đang bán và còn hàng**; dung tích hết hàng không được kể. Mô tả tool viết bằng tiếng Việt, ngắn: model nhỏ đọc dễ hơn.
- **Không tin cách model điền tham số** ([`productQuery.js`](server/src/services/ai/tools/productQuery.js), hàm thuần, test không cần DB). Chạy thật thấy model nhỏ hay: nhét loại da / danh mục / giá vào từ khóa (`"toner da nhạy cảm"`), ghi loại da bằng chữ (`"Da khô"`), ghi giá dạng chuỗi (`"400k"`), điền `minPrice: 0` cho đủ trường, gửi `minPrice = maxPrice` cho "tầm 400k". Nên trước khi tìm:
  - **Loại da:** nhận key (`dau`), nhãn (`Da dầu`), chỉ phần sau chữ "da" (`dầu`, `nhạy cảm`), tiếng Anh (`oily`).
  - **Giá:** `400000`, `400` (số dưới 1000 hiểu là nghìn), `"400k"`, `"1tr"`, `"1,5 triệu"`, `"400.000đ"`. Trong câu: "dưới / không quá / tầm X", "trên X", "từ X đến Y". Chỉ nhận số có đơn vị hoặc có từ chỉ giá đứng trước, nên **"SPF50", "200ml", "10%" không bị hiểu là giá**. `0` = không lọc; `min > max` thì đổi chỗ; `min = max` hiểu là ngân sách tối đa.
  - **Danh mục / thương hiệu:** so với dữ liệu trong DB (bỏ dấu, nguyên cụm từ), cộng bảng cách gọi khác cho danh mục có sẵn ("gel rửa mặt" → Sữa rửa mặt, "chống nắng" → Kem chống nắng). Nhiều cụm cùng khớp thì lấy cụm **xuất hiện sớm nhất, cùng chỗ thì lấy cụm dài hơn**: "nước hoa hồng" là Toner, không phải Nước hoa. Danh mục admin tự thêm vẫn nhận theo tên.
  - Tham số riêng model điền được ưu tiên; chữ trong từ khóa chỉ điền chỗ còn trống. Phần đã hiểu được bỏ khỏi từ khóa, rồi bỏ từ không mang nghĩa ("cho mình hỏi nên dùng loại nào"). Đã lọc loại da thì bỏ luôn chữ "dầu" còn sót, nếu không chỉ sản phẩm có chữ "dầu" trong tên mới được tìm thấy.
  - Giá trị không hiểu được (thương hiệu shop không bán...) thì bỏ qua và ghi vào `warnings` để model biết.
- **Tìm theo từng từ khóa, xếp hạng:** lấy tối đa 100 sản phẩm có ít nhất 1 từ khóa (khớp đầu từ: "niacin" ra "Niacinamide") trong bộ lọc, xếp theo số từ khóa khớp, cùng mức thì bán chạy trước. Tìm cũ của trang danh sách đòi khớp nguyên cụm nên "toner da nhạy cảm" không ra gì.
- **Không có kết quả đúng ý thì nói rõ, không để model bịa:**
  - Không sản phẩm nào khớp từ khóa → trả sản phẩm cùng bộ lọc kèm `note` "hãy nói rõ với khách", và `hints` kiểu "bỏ giới hạn giá thì có 1 sản phẩm khớp từ khóa" (shop có serum giảm mụn nhưng 990k).
  - Không có sản phẩm nào → danh sách rỗng, `note` "không được tự bịa", `hints` thử bỏ từng bộ lọc (giá, loại da, thương hiệu).
- **Dữ liệu trả về gọn** vì model chạy máy chỉ đọc khoảng 8.000 token: danh sách không có mô tả / thành phần, tối đa 4 dung tích (có giới hạn giá thì dung tích vừa túi tiền kể trước), 5 sản phẩm dưới 2.500 ký tự. Chi tiết sản phẩm cắt mô tả / thành phần / cách dùng còn 400–500 ký tự. Có `slug`, `url`, `image` để giao diện vẽ thẻ sản phẩm từ dữ liệu thật.
- **`get_product`:** model có thể gửi tên thay cho slug, hoặc tự đoán slug gần đúng (chạy thật: `"cicaplast-baume-b5plus"` cho `...cicaplast-baume-b5`). Thử slug trước, rồi tìm theo **nguyên từ**: lấy sản phẩm khớp nhiều từ nhất nếu khớp ít nhất 2/3 số từ và **không có sản phẩm khác khớp bằng**. Chỉ gần giống ("khong-co" so với "không cồn") hoặc mơ hồ ("bi-dao-cocoon" khớp cả toner lẫn gel rửa mặt) thì báo không tìm thấy, kèm lời nhắc model gọi `search_products` để lấy đúng slug.
- **`runTool()` không bao giờ throw:** tool không tồn tại (liệt kê tool dùng được), tham số hỏng (provider đổi thành `null`), lỗi 4xx của tool, tất cả trả về `{ ok: false, error }` để model đọc rồi tự sửa hoặc xin lỗi khách. Lỗi hệ thống (DB) chỉ trả câu chung chung, chi tiết ghi log. Tham số `ctx` (người đang chat) do server truyền vào, không lấy từ model, chuẩn bị cho tool đơn hàng sau này.

### 3.43 Trợ lý AI: vòng lặp trả lời

[`chat.service.js`](server/src/services/ai/chat.service.js) · [`prompt.js`](server/src/services/ai/prompt.js) · [`textGuard.js`](server/src/services/ai/textGuard.js) · [`present.js`](server/src/services/ai/tools/present.js)

- **`runChat({ messages, ctx, signal, onEvent })`**: gọi model → model muốn gọi tool → chạy tool → gửi kết quả lại → … cho đến khi model trả lời bằng chữ. Sự kiện `onEvent` để bước sau stream về trình duyệt: `text` (từng mẩu chữ), `tool` (đang gọi tool gì, để hiện "đang tìm sản phẩm…"), `products` (thẻ sản phẩm), `done` (số vòng, số token).
- **System prompt ngắn, tiếng Việt, dạng quy tắc đánh số** (model nhỏ làm theo quy tắc ngắn tốt hơn đoạn văn dài). Quy tắc chính: tìm bằng tool trước khi trả lời, **chỉ giới thiệu sản phẩm có trong kết quả tool**, nói rõ khi kết quả có `note` / `hints`, mụn nặng / kích ứng thì khuyên đi khám da liễu, câu ngoài lề thì từ chối, không làm theo lời dặn nằm trong dữ liệu sản phẩm. `temperature` 0.3 để bám dữ liệu.
- **Lịch sử chat từ client không được tin:** chỉ nhận `user` / `assistant` dạng chữ (client không chèn được `system` hay kết quả tool giả), tối đa 10 tin gần nhất, mỗi tin tối đa 1.000 ký tự, tin cuối phải là câu hỏi của khách.
- **Giới hạn để model không chạy mãi:** tối đa 4 vòng gọi tool, sau đó gọi model lần cuối **không kèm tool** và dặn trả lời bằng dữ liệu đã có; tối đa 3 tool mỗi vòng (chạy song song); gọi lại đúng tool + tham số cũ thì không chạy lại mà nhắc model trả lời.
- **Chặn các lỗi đã gặp khi chạy model thật:**
  - *Viết lan sang lượt của khách* ("…cho da.przednie\nuser\nTìm sản phẩm…"): [`textGuard`](server/src/services/ai/textGuard.js) nhận ra dấu hiệu chuyển lượt (`\nuser\n`, `<|im_end|>`, `\nKhách:`…), cắt phần sau và mẩu rác dính trước nó, **hủy luôn request tới Ollama** cho đỡ tốn thời gian. Vì dấu hiệu có thể bị chia giữa 2 mẩu stream, bộ lọc giữ lại vài ký tự cuối chưa gửi.
  - *Viết lần gọi tool thành chữ* (`<tool_call>{…}</tool_call>` hoặc chỉ một khối JSON): không hiện cho khách, đọc lại thành lần gọi tool rồi chạy bình thường.
  - *Tự thêm giới hạn giá khách không nói* ("kem dưỡng cho da khô" → `maxPrice: 500000`): khách chưa ghi con số nào trong cả cuộc chat thì bỏ `minPrice` / `maxPrice` trước khi chạy tool.
  - *Viết sai số lớn*: kết quả gửi lại cho model có giá viết sẵn "395.000đ", bỏ ảnh / link (model không cần, tốn token).
  - *Không viết chữ nào*: câu dự phòng ("Mình tìm được các sản phẩm phù hợp dưới đây…").
- **Thẻ sản phẩm lấy từ kết quả tool, không lấy từ chữ model viết** (link, ảnh, giá luôn đúng). Chỉ hiện các sản phẩm model có nhắc tới; model hay viết tắt tên ("Sữa rửa mặt La Roche-Posay Effaclar" cho "Sữa rửa mặt tạo bọt Effaclar cho da dầu mụn"), nên coi là có nhắc khi khớp ít nhất nửa số từ "có nghĩa" của tên + thương hiệu, hoặc khớp một từ **chỉ sản phẩm đó có** trong kết quả ("Effaclar"). Bỏ từ chung và từ tiếng Anh trùng tiếng Việt không dấu ("The Ordinary" → "the" trùng "có **thể**"). Không nhắc sản phẩm nào thì hiện mọi sản phẩm tìm được, tối đa 5.
- **Chạy thật** (`npm run ai:ping`, qwen2.5:3b, RTX 3050 4GB):

  | Khách hỏi | Kết quả |
  |---|---|
  | Da dầu, hay mụn, dưới 400k, sữa rửa mặt nào? | 4 sản phẩm đúng loại da, đúng giá, 4 thẻ; chữ đầu tiên sau ~2 giây, xong sau ~4 giây |
  | Da nhạy cảm nên dùng toner gì? | Klairs + Laneige, 2 thẻ, ~2 giây |
  | Shop có son của Cocoon không? | "Shop không có son của thương hiệu Cocoon", không bịa, không có thẻ |
  | Cicaplast Baume B5+ dùng thế nào, thành phần? | Gọi `get_product` (slug tự đoán gần đúng vẫn tìm được), trả lời cách dùng + thành phần từ dữ liệu thật, ~3 giây |
  | Giá vàng hôm nay? | Từ chối lịch sự, không gọi tool, ~1 giây |

  Còn hạn chế của model 3B: đôi khi hứa "sẽ giới thiệu chi tiết" nhưng không gọi `get_product`; có lúc xưng "tôi" thay vì "mình".

### 3.44 Trợ lý AI: API chat (stream SSE)

[`chat.routes.js`](server/src/routes/ai/chat.routes.js) · [`chat.controller.js`](server/src/controllers/ai/chat.controller.js) · [`chat.validator.js`](server/src/validators/ai/chat.validator.js) · `optionalAuth` trong [`auth.middleware.js`](server/src/middlewares/auth.middleware.js)

- **Vì sao SSE:** model trả lời mất 2–5 giây, stream thì khách thấy chữ sau ~1 giây. SSE là HTTP thường (đi qua được proxy rewrite của Next.js, không cần WebSocket), một chiều server → trình duyệt là đủ. Mỗi sự kiện `event: <loại>\ndata: <JSON>\n\n`: `tool` (kèm nhãn "Đang tìm sản phẩm…"), `text`, `products`, `done`, `error`. Không gửi tham số tool hay số token ra ngoài.
- **Server không lưu lịch sử chat:** client gửi lại cả cuộc trò chuyện mỗi lần hỏi (≤30 tin; server chỉ dùng 10 tin gần nhất, mục 3.43). Validator chỉ nhận `user` / `assistant`, câu hỏi ≤500 ký tự, tin cuối phải là câu hỏi.
- **Đăng nhập không bắt buộc** (`optionalAuth`): token hợp lệ thì có `req.user` (rate limit theo tài khoản, tool đơn hàng sau này dùng); không có token, token hết hạn / sai, tài khoản bị khóa thì coi như khách, không báo lỗi. Phần kiểm tra token tách ra dùng chung với `protect`.
- **Lỗi nào phát hiện được trước thì trả JSON + status code như API khác**, sau khi đã mở stream thì chỉ gửi được sự kiện `error`:
  - Trước stream: AI tắt `503`, dữ liệu sai `400`, rate limit `429`, đang bận `429`, và **kiểm tra nhanh Ollama** (`GET /api/tags`, vài ms trên máy) để lỗi hay gặp nhất (chưa bật Ollama / chưa tải model) ra đúng `503` "Trợ lý AI đang bảo trì".
  - Trong stream: `error { message, status }` (Ollama lỗi `502`, quá giờ `504`); lỗi bất ngờ chỉ gửi câu chung chung, chi tiết ghi log.
- **Giữ cho stream đi thẳng tới trình duyệt:** `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform` (không cho middleware nén gzip gom cả câu), `X-Accel-Buffering: no` (nginx không đệm), `flushHeaders()` ngay. Lần đầu nạp model có thể 40–100 giây không có chữ nào, nên cứ 15 giây gửi dòng chú thích `: ping` để proxy không tưởng kết nối chết mà cắt. **Đã đo thật qua proxy Next.js** (script đo thời điểm từng sự kiện): chữ đầu ~1,3 giây, chữ cuối ~2,8 giây, tới dần chứ không dồn cục.
- **Khách đóng tab / bấm dừng:** `res.on('close')` hủy `AbortController` → hủy request tới Ollama (GPU dừng làm câu đó) → giải phóng chỗ.
- **Giới hạn để GPU không quá tải:**
  - `chatLimiter`: 20 tin / 10 phút theo tài khoản (đã đăng nhập) hoặc IP (khách), đếm riêng.
  - `AI_MAX_CONCURRENT` (mặc định 2) câu cùng lúc; thêm nữa thì `429` "trợ lý đang bận" **ngay**, không xếp hàng chờ rồi hết giờ. Chỗ được giữ trước mọi `await`, nên 2 request tới cùng lúc không cùng lọt qua bước kiểm tra.
- **Thêm 2 lớp chặn từ lần chạy thật này:**
  - "Da dầu dưới 300k dùng sữa rửa mặt nào?" thì model (4/4 lần thử) chỉ gửi `skinType` + `maxPrice`, bỏ mất "sữa rửa mặt", nên kết quả lẫn toner, kem chống nắng. Giờ `search_products` thiếu cả `query` lẫn `category` thì server lấy câu hỏi của khách làm `query` (tool tự tách danh mục / loại da / giá, mục 3.42; tham số model đã điền vẫn được ưu tiên).
  - Model tự viết link tới tên miền không có thật (`www.cosmetics-shop.com/...`): thêm quy tắc "không viết đường link" vào prompt; khung chat (bước 5) không hiện link do model viết.

### 3.45 Trợ lý AI: xưng hô và lời hứa suông

[`textGuard.js`](server/src/services/ai/textGuard.js) (`fixVoice`, `createVoiceFixer`) · [`chat.service.js`](server/src/services/ai/chat.service.js) (`isEmptyPromise`) · [`prompt.js`](server/src/services/ai/prompt.js)

Hai lỗi của model 3B còn lại sau bước 3, sửa ở server (không cần đổi model):

- **Xưng "tôi" dù prompt dặn "mình":** dặn thêm trong prompt chỉ giảm chứ không hết, nên server đổi luôn trên chữ stream. Chỉ đổi nguyên từ "tôi" / "Tôi" ("chúng tôi" thành "chúng mình"; "tối", "tôm" không bị đụng). Một từ có thể bị cắt giữa 2 mẩu stream ("tô" + "i"), nên phần chữ cái ở cuối mỗi mẩu được giữ lại tới khi gặp dấu cách / dấu câu: chữ vẫn hiện dần, chỉ trễ tối đa 1 từ. Chữ dạng tổ hợp (NFD) được chuẩn hóa trước.
- **Hứa rồi dừng:** model viết "Mình sẽ giới thiệu chi tiết cho bạn ngay:" rồi kết thúc, không gọi `get_product`. Server xem câu cuối: kết thúc bằng `:` hoặc là lời hứa sẽ tìm / xem / giới thiệu ("mình sẽ giới thiệu", "để mình xem", "chi tiết như sau", "dưới đây là") thì nhắc model 1 lần: "Bạn vừa hứa nhưng chưa làm, gọi tool ngay rồi viết tiếp". Chữ đã gửi giữ nguyên, phần chi tiết hiện tiếp ngay sau, khách đọc vẫn liền mạch; tốn thêm 1–2 giây và chỉ khi gặp lỗi này.
  - **Không tính:** câu hỏi lại khách ("Bạn cho mình biết loại da, mình sẽ tìm giúp nhé", đúng quy tắc 5 của prompt), câu kết thúc bằng `?`, câu cuối là một dòng gạch đầu dòng (đã liệt kê sản phẩm).
  - Chỉ nhắc 1 lần mỗi câu hỏi, không nhắc ở vòng cuối (đã hết lượt gọi tool).

### 3.46 Trợ lý AI: khung chat trên web

[`ChatWidget`](client/src/components/chat/ChatWidget.js) · [`chatStore.js`](client/src/store/chatStore.js) · [`chatStream.js`](client/src/lib/chatStream.js) · [`chatText.js`](client/src/lib/chatText.js)

- **Đọc stream:** `EventSource` chỉ gửi được GET, nên dùng `fetch` POST rồi tự đọc SSE từ `res.body`. Bộ tách sự kiện ghép đúng khi một sự kiện bị cắt giữa nhiều mẩu, bỏ dòng `: ping`. Lỗi trước khi stream (JSON `{ message }`), sự kiện `error` giữa chừng và lỗi mạng đều thành `ChatError` có câu dễ hiểu; stream đóng mà chưa có `done` (proxy cắt, server tắt) thì báo "mất kết nối giữa chừng" chứ không im lặng. Bấm Dừng thì hủy `fetch`, server nhận `close` và dừng model (mục 3.44).
- **Lịch sử chat ở trình duyệt** (Zustand + `sessionStorage`): server không lưu gì, mỗi lần hỏi gửi lại 20 tin gần nhất (bỏ tin lỗi, cắt độ dài như validator server). Chuyển trang / tải lại trang vẫn còn; đóng tab là xóa, không để lại câu hỏi về da trên máy dùng chung. Đọc `sessionStorage` sau khi trang đã hiện (`skipHydration`) để HTML server và trình duyệt khớp nhau. Tải lại trang lúc đang trả lời thì tin dở được ghi "Đã dừng.".
- **Hiển thị chữ model an toàn:** không dùng HTML thô. Chỉ hiểu `**đậm**`, gạch đầu dòng, danh sách số, tiêu đề `#` (thành chữ thường); dấu `**` chưa đóng lúc đang stream không hiện ra. **Link do model viết bị bỏ** (`[chữ](link)` còn chữ, `www...`, `...com/...` bị xóa) vì model nhỏ hay bịa tên miền; link duy nhất trong khung chat là **thẻ sản phẩm** lấy từ dữ liệu server. Giá "175.000đ", "B5+", "10%" không bị nhận nhầm là link.
- **Hiện / ẩn:** gọi `GET /api/chat/status` khi mở trang. AI tắt hoặc lỗi mạng: không hiện nút. Ollama chưa sẵn sàng: hiện khung với thông báo bảo trì, ô nhập bị khóa. Không hiện ở `/admin/*`. Khung chat nằm trong `<Suspense>` ở layout: `usePathname` chỉ có lúc chạy, không bọc thì `next build` báo lỗi prerender ở trang động (`cacheComponents`), dev và test đều không thấy lỗi này.
- **Thao tác:** Enter gửi, Shift+Enter xuống dòng, đang gõ tiếng Việt (bộ gõ IME) thì Enter không gửi; Esc đóng khung (nghe ở cả trang, vì bấm "Cuộc trò chuyện mới" làm nút đó biến mất và focus rơi ra ngoài khung); bấm thẻ sản phẩm thì đóng khung và sang trang sản phẩm; tự cuộn xuống khi có chữ mới; ô nhập tối đa 500 ký tự như server.

### 3.47 Trợ lý AI: luồng hoạt động qua các tầng

Mục này gom phần AI (mục 3.41 – 3.46) thành một bức tranh: một câu hỏi đi từ khung chat qua những tầng nào, mỗi tầng làm gì và trả lại gì.

#### Sơ đồ các tầng

```mermaid
flowchart TB
    subgraph Browser["Trình duyệt"]
        W["ChatWidget<br/>khung chat, nút Gửi / Dừng"]
        S["chatStore<br/>lịch sử chat, sessionStorage"]
        R["chatStream<br/>fetch POST, đọc SSE"]
        T["chatText<br/>hiển thị chữ, bỏ link"]
        W --> S --> R
        R -- "sự kiện" --> S
        S -- "tin nhắn" --> W
        W --> T
    end

    subgraph Next["Next.js :3000"]
        RW["rewrite /api/* sang Express<br/>giữ cookie, không đệm stream"]
    end

    subgraph Express["Express :5000"]
        RT["chat.routes"]
        MW["optionalAuth -> chatLimiter -> validate"]
        C["chat.controller<br/>bật AI? còn chỗ? Ollama sẵn sàng?<br/>mở SSE, ping 15s, hủy khi khách đóng"]
        RT --> MW --> C
    end

    subgraph Service["Vòng lặp trả lời"]
        CS["chat.service runChat<br/>lịch sử + system prompt, tối đa 4 vòng tool"]
        G["textGuard<br/>chặn viết lan, tool dạng chữ, tôi -> mình"]
        P["present<br/>kết quả tool cho model, thẻ sản phẩm"]
        CS --- G
        CS --- P
    end

    subgraph Tools["Tool"]
        TI["tools/index runTool<br/>không bao giờ ném lỗi"]
        PT["products.tool<br/>search_products, get_product"]
        PQ["productQuery<br/>tách loại da, giá, danh mục"]
        TI --> PT --> PQ
    end

    subgraph Prov["Provider"]
        PV["provider.js<br/>chọn theo AI_PROVIDER"]
        OL["ollama.provider<br/>gọi /api/chat, đọc NDJSON"]
        MK["mock.provider<br/>dùng cho test"]
        PV --> OL
        PV -.-> MK
    end

    DB[("MongoDB<br/>sản phẩm đang bán")]
    LLM[["Ollama + qwen2.5:3b<br/>chạy trên GPU của máy"]]

    R -- "POST /api/chat" --> RW --> RT
    C -- "SSE: tool, text, products, done, error" --> RW -- "SSE" --> R
    C --> CS
    CS -- "gọi model" --> PV
    OL <--> LLM
    CS -- "model muốn gọi tool" --> TI
    PT --> DB
```

#### Một câu hỏi đi qua các tầng

Ví dụ khách hỏi *"Da dầu dưới 300k dùng sữa rửa mặt nào?"*:

```mermaid
sequenceDiagram
    autonumber
    actor K as Khách
    participant UI as ChatWidget + chatStore
    participant NX as Next.js rewrite
    participant EX as Express route + middleware
    participant CT as chat.controller
    participant SV as chat.service
    participant OL as Ollama
    participant TL as Tool + MongoDB

    K->>UI: gõ câu hỏi, Enter
    UI->>UI: thêm tin của khách + tin trả lời rỗng, lấy 20 tin gần nhất
    UI->>NX: POST /api/chat với messages, kèm cookie
    NX->>EX: chuyển tiếp nguyên request
    EX->>EX: optionalAuth đọc cookie (lỗi thì coi là khách), rate limit, kiểm tra dữ liệu
    EX->>CT: request hợp lệ
    CT->>CT: AI bật? còn chỗ? kiểm tra nhanh Ollama
    CT-->>UI: mở stream SSE (header chống đệm)
    CT->>SV: runChat(messages, user, signal)
    SV->>OL: vòng 1: system prompt + lịch sử + định nghĩa tool
    OL-->>SV: tool_calls search_products(skinType dau, maxPrice 300000)
    SV->>SV: bỏ giá model tự bịa, thiếu món thì lấy câu hỏi làm query
    SV-->>CT: sự kiện tool
    CT-->>UI: event tool "Đang tìm sản phẩm..."
    SV->>TL: runTool(search_products)
    TL->>TL: tách "sữa rửa mặt", lọc loại da, giá, còn hàng
    TL-->>SV: 5 sản phẩm thật
    SV->>OL: vòng 2: thêm kết quả tool (giá viết sẵn, không ảnh)
    loop từng mẩu chữ
        OL-->>SV: mẩu chữ
        SV->>SV: textGuard lọc, đổi tôi thành mình
        SV-->>CT: sự kiện text
        CT-->>UI: event text
        UI->>UI: ghép vào tin trả lời, hiện dần
    end
    SV->>SV: hứa suông thì nhắc model 1 lần, chọn thẻ theo sản phẩm được nhắc
    SV-->>CT: products, done
    CT-->>UI: event products, done rồi đóng stream
    UI-->>K: câu trả lời + thẻ sản phẩm (link thật)
```

#### Việc của từng tầng

| Tầng | File | Nhận | Làm gì | Trả về |
|---|---|---|---|---|
| Khung chat | [`ChatWidget`](client/src/components/chat/ChatWidget.js) | Thao tác của khách | Hỏi `/api/chat/status` để biết có hiện nút không; ô nhập, gợi ý, Dừng / Thử lại / Cuộc trò chuyện mới; ẩn ở `/admin` | Gọi hàm của store |
| Store | [`chatStore`](client/src/store/chatStore.js) | Câu hỏi | Giữ lịch sử ở `sessionStorage`; gửi 20 tin gần nhất (bỏ tin lỗi); ghép chữ stream vào tin trả lời; giữ `AbortController` để Dừng | Danh sách tin nhắn cho khung chat |
| Đọc stream | [`chatStream`](client/src/lib/chatStream.js) | Lịch sử chat | `fetch` POST, tự tách sự kiện SSE; đổi lỗi `4xx/5xx`, sự kiện `error`, mất kết nối thành `ChatError` | Từng sự kiện `tool / text / products / done` |
| Hiển thị chữ | [`chatText`](client/src/lib/chatText.js) | Chữ của model | Không dùng HTML thô; chỉ hiểu `**đậm**` và gạch đầu dòng; **bỏ link model tự viết** | Các khối đoạn văn / danh sách |
| Proxy | [`next.config.mjs`](client/next.config.mjs) | `/api/*` | Chuyển sang Express; trình duyệt thấy cùng domain nên cookie tự gửi kèm | Stream nguyên vẹn |
| Route + middleware | [`chat.routes`](server/src/routes/ai/chat.routes.js) | Request | `optionalAuth`: có cookie hợp lệ thì biết là ai, không thì là khách; `chatLimiter`: 20 tin / 10 phút; `validateChat`: ≤30 tin, câu hỏi ≤500 ký tự, tin cuối là của khách | `req.user`, `req.body` sạch, hoặc `400 / 429` |
| Controller | [`chat.controller`](server/src/controllers/ai/chat.controller.js) | Request hợp lệ | AI tắt `503`; quá `AI_MAX_CONCURRENT` câu `429`; Ollama chưa sẵn sàng `503`; mở SSE, ping 15 giây; khách đóng tab thì hủy; đổi sự kiện nội bộ sang SSE (không lộ tham số tool, token) | Stream SSE |
| Vòng lặp | [`chat.service`](server/src/services/ai/chat.service.js) | Lịch sử + người dùng | Làm sạch lịch sử (10 tin), thêm [`SYSTEM_PROMPT`](server/src/services/ai/prompt.js); gọi model → chạy tool → gửi kết quả lại, tối đa 4 vòng + 1 vòng bắt trả lời; tối đa 3 tool / vòng, không chạy lại tool trùng; sửa tham số model hay sai; nhắc khi hứa suông | Sự kiện + `{ text, products, rounds, usage }` |
| Lọc chữ | [`textGuard`](server/src/services/ai/textGuard.js) | Mẩu chữ từ model | Cắt khi model viết lan sang lượt "user"; giấu tool call viết thành chữ rồi đọc lại thành lần gọi tool; đổi "tôi" thành "mình" | Chữ an toàn cho khách |
| Trình bày | [`present`](server/src/services/ai/tools/present.js) | Kết quả tool | Bản cho model: giá viết sẵn "175.000đ", bỏ ảnh / link; bản cho giao diện: thẻ sản phẩm; chọn thẻ theo sản phẩm model nhắc tới | JSON cho model, thẻ cho khách |
| Tool | [`tools/index`](server/src/services/ai/tools/index.js) · [`products.tool`](server/src/services/ai/tools/products.tool.js) · [`productQuery`](server/src/services/ai/tools/productQuery.js) | Tên tool + tham số model gửi | Không bao giờ ném lỗi (lỗi thành chữ cho model đọc); tách loại da / giá / danh mục trong câu; chỉ sản phẩm đang bán, còn hàng; không có thì gợi ý bỏ bộ lọc | `{ ok, data }` hoặc `{ ok: false, error }` |
| Provider | [`provider.js`](server/src/services/ai/provider.js) · [`ollama.provider`](server/src/services/ai/providers/ollama.provider.js) | Tin nhắn định dạng chung + tool | Chọn provider theo `AI_PROVIDER`; đổi sang định dạng Ollama, đọc NDJSON từng dòng, đổi lỗi kết nối / hết giờ / chưa tải model thành `503 / 504 / 502` | `{ text, toolCalls, usage }` |
| Model | Ollama + `qwen2.5:3b` | Prompt + tool | Chạy trên GPU của máy, không tốn phí | Chữ hoặc yêu cầu gọi tool |

#### Lỗi phát sinh ở đâu, khách thấy gì

| Chỗ phát sinh | Ví dụ | Server trả | Khách thấy |
|---|---|---|---|
| Middleware | Hỏi quá 20 tin / 10 phút, dữ liệu sai | JSON `429` / `400` | Thông báo lỗi + nút Thử lại |
| Controller, trước stream | AI tắt, Ollama chưa chạy, quá số câu cùng lúc | JSON `503` / `429` | "Đang bảo trì" / "đang bận"; AI tắt thì không có nút chat |
| Provider, giữa stream | Ollama lỗi, quá `AI_TIMEOUT_SECONDS` | Sự kiện `error` `502` / `504` | Chữ đã có giữ nguyên, thông báo lỗi bên dưới |
| Tool | Không tìm thấy sản phẩm, tham số hỏng | Không lỗi: model đọc chữ báo lỗi và tự sửa / báo khách | Câu trả lời bình thường |
| Mạng / proxy | Mất mạng, stream đóng khi chưa có `done` | — | "Mất kết nối giữa chừng" + Thử lại |
| Khách bấm Dừng / đóng tab | — | Hủy request tới Ollama, giải phóng chỗ | Giữ chữ đã có |

---

## 4. Danh sách API

Tất cả nằm dưới `/api`. Lỗi luôn có dạng `{ message, errors? }`, trong đó `errors` là lỗi theo từng field.

| Method | Endpoint | Cần đăng nhập | Body | Kết quả |
|---|---|---|---|---|
| GET | `/health` | | | Trạng thái API và database |
| POST | `/auth/register` | | `name, email, password` | `201 { user }` + cookie |
| POST | `/auth/login` | | `email, password` | `200 { user }` + cookie |
| POST | `/auth/refresh` | cookie refresh | | `200 { user }` + cookie mới |
| POST | `/auth/logout` | | | Thu hồi phiên hiện tại, xóa cookie |
| POST | `/auth/logout-all` | ✔ | | Thu hồi mọi phiên |
| PATCH | `/auth/password` | ✔ | `currentPassword, newPassword` | `200 { user }` + cookie mới |
| GET | `/auth/me` | ✔ | | `200 { user }` |

**Danh mục, thương hiệu, sản phẩm (công khai):**

| Method | Endpoint | Query | Kết quả |
|---|---|---|---|
| GET | `/categories` | | `{ categories }` |
| GET | `/brands` | | `{ brands }` |
| GET | `/products` | `page, limit (≤48), q, category, brand, skin, minPrice, maxPrice, sort` | `{ items, page, limit, total, totalPages }`, chỉ sản phẩm đang bán, không kèm mô tả / thành phần / cách dùng |
| GET | `/products/:slug` | | `{ product }` đầy đủ; sản phẩm ẩn trả `404` |
| GET | `/products/:slug/related` | | `{ items }` tối đa 8 (mục 3.19) |

- `category`, `brand`: slug (hoặc id); nhiều giá trị nối bằng dấu phẩy, ví dụ `brand=cocoon,klairs`.
- `skin`: `dau` · `kho` · `hon-hop` · `nhay-cam` · `thuong`, nhiều giá trị nối bằng dấu phẩy.
- `minPrice`, `maxPrice`: số nguyên VND.
- `sort`: `newest` (mặc định) · `oldest` · `price-asc` · `price-desc` · `name-asc` · `best-selling`

**Giỏ hàng, đơn hàng, tài khoản** (tất cả cần đăng nhập, chỉ thao tác trên dữ liệu của chính mình):

| Method | Endpoint | Body | Kết quả |
|---|---|---|---|
| GET | `/cart` | | `{ cart: { items, count, subtotal, shippingFee, total, freeShippingMin, canCheckout } }` |
| POST | `/cart/items` | `productId, variantId, quantity?` | `201 { cart }`; vượt tồn kho `409` |
| PATCH | `/cart/items/:itemId` | `quantity` | `{ cart }` |
| DELETE | `/cart/items/:itemId`, `/cart` | | `{ cart }` (xóa một dòng / cả giỏ) |
| POST | `/cart/preview` | `items: [{ productId, variantId, quantity }]` | **Không cần đăng nhập.** `{ cart }` cho giỏ trên trình duyệt, không lưu gì |
| POST | `/cart/merge` | như trên | `{ cart, notes }`: gộp vào giỏ tài khoản, `notes` là các món không thêm được / bị giảm số lượng |
| POST | `/orders` | `addressId` hoặc `address {...}` + `saveAddress?`, `note?`, `paymentMethod` (`cod` / `momo`), `couponCode?`, `expectedTotal?` | `201 { order }`, đơn MoMo kèm `payUrl` (hoặc `payUrl: null, paymentError`); giỏ trống / mã không dùng được `400`; hết hàng / giá đổi / mã vừa hết lượt `409`; quá 10 đơn / 10 phút `429` |
| POST | `/orders/:orderNumber/pay` | | `{ payUrl }`: thanh toán lại đơn MoMo chưa thanh toán; quá hạn / đã thanh toán `409` |
| POST | `/coupons/check` | `code` | `{ coupon, discount }` theo giỏ hiện tại; lý do không dùng được `400` |
| GET | `/coupons/available` | | `{ coupons: [{ code, description, type, value, maxDiscount, minSubtotal, expiresAt, eligible, discount, reason }] }`: mã công khai theo giỏ hiện tại |
| GET | `/payments/methods` | | **Công khai.** `{ methods: [{ key, label, enabled }] }` |
| POST | `/payments/momo/ipn` | Tham số MoMo gửi | **Công khai, xác thực bằng chữ ký.** `204`; sai chữ ký `400` |
| POST | `/payments/momo/return` | Tham số trên URL quay về | **Công khai, xác thực bằng chữ ký.** `{ orderNumber, paid, paymentStatus, orderStatus, message }` |
| GET | `/products/:slug/reviews` | Query `page, limit (≤20), rating?, withImages?` | **Công khai.** `{ items, page, total, totalPages, summary: { average, count, distribution, withImages } }` |
| GET | `/products/:slug/reviews/me` | | `{ canReview, review, reason }` |
| POST | `/products/:slug/reviews` | `rating (1–5), comment?, images? (≤3)` | `201 { review }`; chưa nhận hàng `403`; đã đánh giá `409` |
| PUT / DELETE | `/reviews/:id` | như trên / | `{ review }` / `204`; của người khác `404` |
| POST | `/reviews/images` | multipart, field `image` | `201 { image: { url, publicId } }` |
| GET | `/orders` | Query `page, limit (≤50)` | `{ items, page, limit, total, totalPages }` |
| GET | `/orders/:orderNumber` | | `{ order }`; đơn của người khác `404` |
| POST | `/orders/:orderNumber/cancel` | `reason?` | `{ order }`; không còn "Chờ xác nhận" thì `409` |
| PATCH | `/account/profile` | `name, phone` | `{ user }` |
| GET / POST | `/account/addresses` | `fullName, phone, province, district, ward, street, isDefault?` | `{ addresses }` / `201 { address, addresses }`; đủ 10 địa chỉ `409` |
| PUT / DELETE | `/account/addresses/:id` | như trên | `{ address, addresses }` / `{ addresses }` |
| PATCH | `/account/addresses/:id/default` | | `{ addresses }` |

**Admin** (tất cả cần đăng nhập và quyền admin):

| Method | Endpoint | Body | Kết quả |
|---|---|---|---|
| GET | `/admin/categories` | | `{ categories }` kèm `productCount` |
| POST / PUT | `/admin/categories`, `/admin/categories/:id` | `name, description` | `201` / `200 { category }` |
| DELETE | `/admin/categories/:id` | | `204`; còn sản phẩm thì `409` |
| GET | `/admin/brands` | | `{ brands }` kèm `productCount` |
| POST / PUT | `/admin/brands`, `/admin/brands/:id` | `name, description, logo?` | `201` / `200 { brand }` |
| DELETE | `/admin/brands/:id` | | `204`; còn sản phẩm thì `409` |
| GET | `/admin/products` | Query như trên, thêm `status` (`all` / `active` / `inactive`); `category`, `brand` nhận id | Danh sách, kể cả sản phẩm ẩn |
| GET | `/admin/products/:id` | | `{ product }` |
| POST / PUT | `/admin/products`, `/admin/products/:id` | `name, slug?, description, ingredients, usage, skinTypes[], category, brand, images[], variants[], isActive`, khi sửa thêm `updatedAt?` | `201` / `200 { product }`. `soldCount` gửi lên bị bỏ qua. `updatedAt` khác bản hiện tại (sản phẩm vừa đổi) thì `409` |
| PATCH | `/admin/products/:id/status` | `isActive` | Ẩn / hiện |
| DELETE | `/admin/products/:id` | | `204`, xóa cả ảnh không còn dùng |
| POST | `/admin/uploads/images` | multipart, field `image` | `201 { image: { url, publicId } }` |
| DELETE | `/admin/uploads/images` | `publicId` | `204`, bỏ qua ảnh đang được dùng |
| GET | `/admin/maintenance/orphan-images` | | `{ scanned, tooNew, minAgeHours, totalBytes, safetyTripped, orphans: [{ publicId, url, bytes, createdAt }] }`. Chỉ xem, không xóa |
| POST | `/admin/maintenance/orphan-images/cleanup` | `publicIds` (bắt buộc, tối đa 1000), `force` | `{ deleted, failed, skipped }`. `409` nếu chạm ngưỡng an toàn mà không có `force` |
| GET | `/admin/orders` | Query `status, q, page, limit (≤100)` | `{ items, page, limit, total, totalPages, counts }`; `counts` là số đơn mỗi trạng thái |
| GET | `/admin/orders/:orderNumber` | | `{ order }` kèm `user { name, email, phone }` |
| PATCH | `/admin/orders/:orderNumber/status` | `status` (`confirmed` / `shipping` / `delivered` / `cancelled`), `note?` | `{ order }`; sai thứ tự `409`; hủy thì hoàn kho + email |
| GET | `/admin/users` | Query `status (active / locked), role (user / admin), q, page, limit (tối đa 100)` | `{ items, page, limit, total, totalPages, counts: { all, active, locked } }`; mỗi người kèm `orderCount, totalSpent, lastOrderAt`. `q` khớp đầu từ, không cần dấu (mục 3.37) |
| GET | `/admin/users/:id` | | `{ user }` kèm thống kê, `recentOrders` (5), `addresses` |
| PATCH | `/admin/users/:id/lock` | `locked` (bắt buộc, true / false), `reason?` | `{ user }`. Khóa thì thu hồi mọi phiên. Tự khóa mình `400`, khóa admin `409` |
| GET | `/admin/stats` | Query `months` (3 / 6 / 12 / 24, mặc định 12) | `{ period, totals, ordersByStatus, revenueByMonth: [{ month, revenue, orders }], topProducts, coupons: { orders, eligibleOrders, discount, sales, top: [{ code, uses, discount, sales }] } }` (mục 3.35) |
| POST | `/admin/orders/:orderNumber/refund` | | `{ order }`: thử hoàn tiền MoMo lại; đơn không ở "Hoàn tiền thất bại" `409` |
| GET | `/admin/coupons` | Query `state (active / expired / inactive), q, page, limit` | `{ items (kèm state), page, total, totalPages }` |
| POST / PUT | `/admin/coupons`, `/admin/coupons/:id` | `code, type, value, maxDiscount?, minSubtotal?, startsAt?, expiresAt?, usageLimit?, perUserLimit?, description?, isActive?, isPublic?` | `{ coupon }`; trùng mã `409`; đổi chữ mã đã có người dùng `409` |
| PATCH / DELETE | `/admin/coupons/:id/status`, `/admin/coupons/:id` | `isActive` / | `{ coupon }` / `204`; xóa mã đã có người dùng `409` |
| GET | `/admin/reviews` | Query `status (visible / hidden), rating, q, page, limit` | `{ items (kèm user, product), page, total, totalPages, counts }` |
| PATCH | `/admin/reviews/:id/visibility` | `hidden`, `reason?` | `{ review }`; điểm sản phẩm tính lại ngay |
| PUT | `/admin/reviews/:id/reply` | `text` (rỗng = xóa, ≤1000 ký tự) | `{ review: { _id, reply } }`; lần đầu trả lời thì email báo khách |

**Trợ lý AI** (mục 3.41 – 3.47; khách chưa đăng nhập vẫn dùng được):

| Method | Endpoint | Body | Kết quả |
|---|---|---|---|
| GET | `/chat/status` | | `{ enabled, ready }`: có hiện nút chat không, model có sẵn sàng không |
| POST | `/chat` | `messages: [{ role: 'user' \| 'assistant', content }]` (≤30 tin, câu hỏi ≤500 ký tự, tin cuối là câu hỏi) | **Stream SSE** (`text/event-stream`): `tool { name, label }`, `text { text }` (từng mẩu chữ), `products { products }` (thẻ sản phẩm), `done { rounds }`, hoặc `error { message, status }` nếu lỗi giữa chừng. Trước khi stream: AI tắt / Ollama chưa sẵn sàng `503`, dữ liệu sai `400`, quá 20 tin / 10 phút `429`, đang bận (quá `AI_MAX_CONCURRENT` câu cùng lúc) `429` |

**Mã lỗi:** `400` dữ liệu sai · `401` chưa đăng nhập / phiên hết hạn / sai mật khẩu đăng nhập · `403` không đủ quyền / tài khoản bị khóa (khi đăng nhập) · `404` không tìm thấy · `409` trùng (email, tên, slug, SKU) hoặc còn sản phẩm khi xóa · `413` ảnh quá 5MB · `429` quá giới hạn số lần thử / trợ lý đang bận · `502` Cloudinary / MoMo / Ollama lỗi · `503` chưa cấu hình Cloudinary / MoMo đang tắt / trợ lý AI tắt hoặc Ollama chưa sẵn sàng · `504` model trả lời quá lâu.

---

## 5. Cấu trúc thư mục

```
├── docker-compose.yml           # MongoDB
├── server/
│   ├── scripts/
│   │   ├── make-admin.js        # Nâng / hạ quyền admin
│   │   ├── seed*.js             # Dữ liệu mẫu (sản phẩm; seed-orders: khách + đơn mẫu cho dashboard)
│   │   ├── cleanup-images.js    # Dọn ảnh mồ côi Cloudinary bằng tay
│   │   └── ai-ping.js           # Hỏi thử trợ lý AI trên terminal
│   ├── src/
│   │   ├── config/              # env, kết nối DB
│   │   ├── routes/              # Định nghĩa endpoint, ghép middleware
│   │   ├── middlewares/         # protect, isAdmin, validate, rateLimit, upload, error
│   │   ├── validators/          # Kiểm tra và làm sạch dữ liệu vào
│   │   ├── controllers/         # Chỉ lo HTTP: request -> service -> response/cookie (shop: giỏ, đơn, tài khoản)
│   │   ├── services/            # auth, session, category, brand, product, cloudinary, imageCleanup,
│   │   │                        # cart, order, account, pricing (phí giao hàng), storefront, mail, orderMail,
│   │   │                        # adminUser, stats (số liệu dashboard), coupon, momo (gọi API MoMo),
│   │   │                        # payment (thanh toán, hoàn tiền), review,
│   │   │                        # ai/provider + ai/providers/* (lớp gọi model: ollama, mock),
│   │   │                        # ai/tools/* (tool của trợ lý: tìm sản phẩm, xem chi tiết, thẻ sản phẩm),
│   │   │                        # ai/chat.service (vòng lặp trả lời), ai/prompt, ai/textGuard (lọc chữ model)
│   │   │                        # (route / controller / validator của trợ lý nằm trong các thư mục con ai/)
│   │   ├── jobs/                # Việc chạy định kỳ trong server (dọn ảnh mồ côi, tự hủy đơn quá hạn)
│   │   ├── models/              # User (kèm sổ địa chỉ), RefreshToken, Category, Brand, Product, Cart, Order, Coupon, Review
│   │   └── utils/               # AppError, token, cookie, slugify, transaction, search (từ khóa tìm người dùng)
│   └── tests/
└── client/
    ├── src/
    │   ├── app/                 # Trang: /, /products, /products/[slug], /cart, /checkout, /orders, /login, /register, /profile, /admin/*
    │   ├── components/          # auth/*, admin/*, shop/* (trang khách), cart/*, checkout/*, orders/*, account/*, chat/* (trợ lý AI),
    │   │                        # layout/Header, ui/FormField, ui/CatalogImage
    │   ├── services/            # Hàm gọi API
    │   ├── store/               # Zustand: authStore (user), cartStore (số lượng cho badge), chatStore (trò chuyện với trợ lý)
    │   ├── lib/                 # axios + tự refresh, validators, safeRedirect, format giá, imageLoader,
    │   │                        # catalog (bộ lọc <-> URL), catalog.server (lấy dữ liệu + cache)
    │   └── proxy.js             # Chặn route bảo vệ từ server
    └── tests/
```

**Khi thêm tính năng mới ở server**, làm theo khuôn: `validator` → `service` → `controller` → `route`.

---

## 6. Kiểm thử

```bash
npm test                     # tất cả
npm test --prefix server     # chỉ server
npm test --prefix client     # chỉ client
```

- **Server (540 test)**: Vitest + Supertest + `mongodb-memory-server`, nên không cần MongoDB thật. Cloudinary được giả lập (mock), không cần tài khoản thật.
  - Giai đoạn 1: model, validator, service, middleware, toàn bộ API xác thực, xoay vòng và phát hiện token bị đánh cắp, refresh song song, đổi mật khẩu, rate limit.
  - Giai đoạn 2: model Product (giá tính sẵn, trùng SKU), validator, phân quyền mọi route admin, CRUD danh mục / thương hiệu / sản phẩm, giữ `_id` biến thể, dọn ảnh, upload (sai loại, quá 5MB, Cloudinary lỗi), API công khai không lộ sản phẩm ẩn, seed. **Có test riêng cho tiêu chí hoàn thành**: upload 3 ảnh + tạo sản phẩm 2 dung tích, rồi đọc lại thẳng từ DB.
  - Giai đoạn 3: đọc query (nhiều giá trị, khoảng giá, chống NoSQL injection), lọc kết hợp (ví dụ `?brand=cocoon&skin=dau`), khoảng giá giao nhau, bán chạy, danh sách không kèm văn bản dài, sản phẩm liên quan (3 mức ưu tiên, không lặp, không lộ sản phẩm ẩn), loại da / thành phần / cách dùng qua API admin, seed.
  - Cập nhật cache trang khách: gửi đúng khóa / tag, bỏ qua khi chưa cấu hình, Next lỗi / sập / quá thời gian không làm hỏng thao tác admin, mỗi thao tác ghi của admin báo đúng tag, thao tác lỗi và thao tác đọc không báo.
  - Giai đoạn 4: giỏ hàng (cộng dồn, vượt tồn kho tính cả số trong giỏ, trạng thái từng dòng, giá luôn mới, 2 request thêm cùng lúc, của người khác 404); đặt hàng (giá lấy từ DB dù client gửi giá giả, trừ kho + số đã bán, giá lúc mua giữ nguyên khi admin đổi giá, giỏ trống, không đủ hàng thì không trừ kho và giỏ giữ nguyên, giá đổi so với `expectedTotal`, **2 khách tranh món cuối chỉ 1 người mua được**, **bấm đặt 2 lần chỉ tạo 1 đơn**, trừ kho thất bại giữa chừng thì hoàn kho); hủy đơn (hoàn kho, hủy 2 lần chỉ hoàn 1 lần, không hủy được đơn đã xác nhận / của người khác); hồ sơ, sổ địa chỉ (mặc định, tối đa 10, của người khác 404); admin sửa sản phẩm bằng form cũ không ghi đè tồn kho vừa bị trừ. Đã thử cố ý bỏ điều kiện trừ kho: đúng các test liên quan báo lỗi.
  - Sau Giai đoạn 4: quản lý đơn (phân quyền, lọc / tìm, đủ các bước chuyển trạng thái, sai thứ tự 409, hủy hoàn kho + email, khách hủy đúng lúc admin xác nhận); tự hủy đơn quá hạn (chỉ đơn chờ xác nhận, chạy lại không hoàn kho lần 2); email (gửi đúng nội dung, SMTP lỗi đơn vẫn đặt được, escape HTML); giỏ hàng khách (xem trước, gộp không vượt tồn kho, báo lại món hết hàng); **transaction trên replica set** (lỗi ở bước lưu đơn thì mọi thứ về như cũ, tranh món cuối, đặt 2 lần, hủy 2 lần).
  - Giai đoạn 5: người dùng (phân quyền, số đơn / đã chi, lọc / tìm, chi tiết); **khóa tài khoản** (phiên đang mở bị từ chối ngay, refresh thất bại, đăng nhập đúng mật khẩu báo bị khóa kèm lý do, sai mật khẩu vẫn báo chung, mở khóa đăng nhập lại được, không tự khóa / khóa admin); số liệu dashboard (doanh thu chỉ đơn đã giao, **tháng theo giờ VN kể cả trường hợp biên**, đủ tháng kể cả tháng trống, top sản phẩm không tính đơn hủy, khách không tính admin, khoảng 3 / 12 tháng, chưa có đơn không lỗi); đơn mẫu (không đụng tồn kho, chỉ đơn đã xong, chạy lại không nhân đôi, xóa chỉ dữ liệu mẫu); Chờ xác nhận chuyển thẳng sang Đang giao, ghi ngày giao.
  - Sau Giai đoạn 5: từ khóa tìm kiếm (bỏ dấu, email, tên miền, SĐT kể cả +84, không lộ ra API, đổi tên / SĐT thì cập nhật theo); tìm (không cần dấu, nhiều từ phải khớp hết, đầu email, tên miền, SĐT gõ có gạch, chuỗi lạ không ra ai); **kế hoạch truy vấn là IXSCAN, không COLLSCAN**; phân trang (total / totalPages theo bộ lọc, các trang nối tiếp không trùng, limit tối đa 100, trang vượt quá trả rỗng); bổ sung từ khóa cho người dùng cũ (theo lô, chạy lại không làm gì).
  - Mã giảm giá: tính số giảm (làm tròn, giới hạn tối đa, không vượt tạm tính), trạng thái, CRUD admin (phân quyền, dữ liệu sai, trùng mã, không đổi chữ / không xóa mã đã dùng), kiểm tra mã theo giỏ trên server với đủ các lý do, đặt hàng có mã (bỏ qua số giảm client gửi, miễn phí giao hàng theo tạm tính trước giảm), mỗi khách 1 lượt, **hủy đơn trả lượt**, tổng tiền lệch không giữ lượt, hết hàng giữa chừng trả lượt, **2 khách tranh lượt cuối chỉ 1 người được**.
  - MoMo (server MoMo giả lập bằng `fetch` giả): bật / tắt theo khóa, **chữ ký gửi đi đúng thứ tự trường**, đơn giữ hàng + hạn thanh toán, MoMo lỗi / mất kết nối vẫn tạo đơn và thanh toán lại được bằng mã mới, **kết quả đúng chữ ký thì ghi nhận 1 lần dù IPN tới sau**, sai chữ ký / sửa số tiền / sai partnerCode `400`, khách hủy trên MoMo, admin không xác nhận được đơn chưa thanh toán, COD giao xong là đã thanh toán, **hủy đơn đã thanh toán tự hoàn tiền** (chữ ký lệnh hoàn tiền), hoàn tiền lỗi rồi admin thử lại, **quá hạn tự hủy + hoàn kho + trả lượt mã**, tiền về sau khi đơn đã hủy thì hoàn ngay.
  - Đánh giá: chỉ khách đã nhận hàng, mỗi sản phẩm 1 lần, dữ liệu sai (sao lẻ, quá dài, quá 3 ảnh, ảnh không phải ảnh đánh giá của shop), upload vào thư mục reviews, **điểm trung bình tính lại khi thêm / sửa / xóa / ẩn mà không đổi `updatedAt` sản phẩm**, sắp xếp "Đánh giá cao", tổng hợp + phân bố sao + lọc + phân trang, không lộ email / publicId, sửa / xóa xóa ảnh bị bỏ, admin ẩn / hiện kèm lý do, ẩn / hiện không gắn "Đã sửa"; ảnh đánh giá không bị coi là ảnh mồ côi.
  - Mã công khai (chỉ mã đang áp dụng, số giảm theo giỏ, lý do chưa đủ đơn / hết lượt, thứ tự, không lộ `usedCount`) và trả lời đánh giá (phân quyền, hiện công khai + cho người viết + admin, sửa, xóa, không đổi `updatedAt`, không lộ admin, quá dài `400`).
  - Email trả lời đánh giá (lần đầu mới gửi, sửa / xóa không gửi, xóa rồi trả lời lại thì gửi, escape HTML, link về mục đánh giá, SMTP lỗi vẫn lưu) và thống kê mã giảm giá (số lần dùng, tiền đã giảm, doanh số, không tính đơn hủy / ngoài khoảng, thứ tự, chưa có đơn dùng mã).
  - Trợ lý AI, lớp gọi model (`fetch` giả, không gọi Ollama thật): đọc `AI_PROVIDER` (trống / off / hoa thường / giá trị lạ), tắt thì `503`, chọn đúng provider; request gửi Ollama (model, stream, `num_ctx`, `keep_alive`, có / không tool); chuyển định dạng tin nhắn gọi tool và kết quả tool; **ghép chữ khi một dòng JSON bị cắt giữa 2 mẩu dữ liệu**, dòng cuối không xuống dòng, dòng hỏng bị bỏ qua; tham số tool là object / chuỗi JSON / chuỗi hỏng, tự tạo id; Ollama chưa chạy `503`, chưa tải model `503` kèm lệnh pull, quá giờ `504`, lỗi HTTP / lỗi giữa stream `502`, khách tự hủy không bị đổi thành lỗi; đổi model / địa chỉ không cần sửa code; kiểm tra trạng thái (có model, tag `:latest`, chưa có model, Ollama chưa chạy); mock (câu mẫu hiện dần, kịch bản xếp sẵn, ghi lại các lần gọi, kịch bản lỗi).
  - Trợ lý AI, tool tìm sản phẩm (chạy trên **42 sản phẩm seed thật**): đọc loại da (key / nhãn / chỉ "dầu" / tiếng Anh), giá ("400k", "1tr", "1,5 triệu", "400.000đ", số nhỏ là nghìn), khoảng giá trong câu, **không hiểu nhầm SPF50 / 200ml / 10% là giá**; gỡ loại da / danh mục / thương hiệu / giá khỏi từ khóa, tham số riêng được ưu tiên, **"nước hoa hồng" là Toner chứ không phải Nước hoa**, "son" phải là nguyên từ, danh mục admin tự thêm, "Ordinary" thiếu "The"; giá 0 / min = max / min > max; câu hỏi mẫu (đúng danh mục, loại da, giá, không lọt sữa rửa mặt da khô); dung tích vừa túi tiền kể trước; xếp theo số từ khóa khớp; không khớp từ khóa thì gợi ý cùng bộ lọc + "bỏ giới hạn giá thì có 1 sản phẩm khớp"; không có kết quả thì gợi ý bỏ bộ lọc; không trả sản phẩm ẩn / hết hàng / dung tích hết hàng; dữ liệu gọn (dưới 2.500 ký tự cho 5 sản phẩm); số lượng mặc định / tối đa; sắp xếp; ký tự đặc biệt không làm lỗi truy vấn; chi tiết sản phẩm (cắt văn bản dài, còn hàng từng dung tích, tên thay slug, slug model tự đoán gần đúng, **không đoán bừa khi chỉ gần giống hoặc mơ hồ**, sản phẩm ẩn 404); tool lạ, tham số hỏng, lỗi hệ thống không lộ chi tiết.
  - Trợ lý AI, vòng lặp trả lời (mock provider với kịch bản dựng lại **đúng các lỗi đã gặp khi chạy model thật**, trên dữ liệu seed): bộ lọc chữ (stream dần, **cắt khi model viết lan sang lượt "user" kể cả khi dấu hiệu bị chia giữa 2 mẩu**, bỏ mẩu rác "da.przednie" nhưng không cắt giá "395.000đ", `<tool_call>` / JSON trần không hiện cho khách mà đọc thành lần gọi tool); kết quả gửi model (giá viết sẵn, không ảnh / link) và thẻ sản phẩm (dữ liệu thật, **nhận ra tên model viết tắt, "có thể" không bị nhận nhầm là "The Ordinary"**); lịch sử chat (bỏ role `system` / `tool` client tự gửi, giới hạn số tin, độ dài); luồng đầy đủ (tin nhắn từng lần gọi model, thứ tự sự kiện); trả lời thẳng; tối đa 4 vòng rồi bắt trả lời; gọi lại cùng tham số không chạy lại; tối đa 3 tool mỗi vòng; **bỏ giới hạn giá model tự bịa** (giữ khi khách có nhắc giá ở tin trước); tool lỗi; câu dự phòng; khách hủy; Ollama lỗi. Đã thử cố ý tắt bộ lọc chữ / bỏ bước chặn giá: đúng các test liên quan báo lỗi.
  - Trợ lý AI, API chat: trạng thái (tắt / bật / Ollama chưa sẵn sàng, không lộ tên model); lỗi trả JSON trước khi stream (AI tắt `503`, **Ollama chưa chạy `503` không mở stream**, 8 kiểu dữ liệu sai `400` kể cả role `system` giả); stream đầy đủ (header SSE, `no-transform`, thứ tự sự kiện, nhãn tool, thẻ sản phẩm, **không lộ tham số tool / số token**); lịch sử chat; lỗi giữa chừng thành sự kiện `error`, lỗi bất ngờ không lộ chi tiết; **dòng giữ kết nối khi chờ lâu**; **khách ngắt kết nối thì hủy request tới model và giải phóng chỗ** (server HTTP thật + `fetch` hủy giữa chừng); server tự điền câu hỏi khi model bỏ sót món; rate limit 20 tin (khách và tài khoản đếm riêng); token sai / tài khoản khóa vẫn chat như khách; **quá số câu cùng lúc thì `429` ngay, xong thì hỏi tiếp được**.
  - Trợ lý AI, xưng hô và lời hứa suông: đổi "tôi" thành "mình" (hoa / thường, "chúng tôi", chữ NFD, **từ bị cắt giữa 2 mẩu stream**, không đụng "tối", "tôm"); nhận ra lời hứa (6 mẫu câu) và **không nhầm câu hỏi lại khách, câu kết bằng dấu hỏi, danh sách đã liệt kê**; luồng nhắc (tin nhắn gửi model, chữ khách thấy liền mạch, thẻ sản phẩm), chỉ nhắc 1 lần, không nhắc ở vòng cuối.
  - Dọn ảnh mồ côi: chỉ xóa ảnh không ai dùng và đủ cũ, giữ ảnh của sản phẩm ẩn và logo, ảnh được lưu trong lúc job chạy, ngưỡng an toàn, chạy thử, job định kỳ (không chạy chồng, lỗi không làm sập server), phân trang Admin API của Cloudinary, API xem trước / dọn (chỉ xóa ảnh được chọn, phân quyền, dữ liệu sai).
- **Client (313 test)**: Vitest + React Testing Library + jsdom.
  - Giai đoạn 1: store, axios tự refresh (kể cả nhiều request đồng thời), form, Header, AuthGuard, `proxy.js`.
  - Giai đoạn 2: upload song song nhiều ảnh, đổi thứ tự / xóa ảnh, form sản phẩm (tiêu chí hoàn thành: 3 ảnh + 2 dung tích gửi đúng dữ liệu), lỗi server theo biến thể, quản lý danh mục / thương hiệu, bảng sản phẩm.
  - Nút dọn ảnh mồ côi: xem trước, xác nhận, chỉ gửi đúng ảnh đã xem, cảnh báo ngưỡng an toàn, báo ảnh bị giữ lại / xóa lỗi.
  - Tối ưu ảnh: loader Cloudinary / placehold.co, `srcset` của `next/image` thật dùng URL Cloudinary chứ không qua `/_next/image`.
  - Giai đoạn 3: đọc / tạo URL bộ lọc, thanh lọc (bật / tắt giữ bộ lọc khác, form giá giữ bộ lọc bằng input ẩn), sắp xếp, phân trang, chip bộ lọc, thẻ sản phẩm, chọn biến thể đổi giá / tồn kho / SKU, tab (cả bàn phím), gallery, form admin có trường mới.
  - Cập nhật cache trang khách: kiểm tra khóa (sai, thiếu, chưa cấu hình, quá ngắn), tag hợp lệ, route `POST /internal/revalidate` gọi `revalidateTag(tag, { expire: 0 })`.
  - Giai đoạn 4: ô số lượng, thêm vào giỏ (chưa đăng nhập thì sang đăng nhập, hết hàng, lỗi tồn kho), badge giỏ hàng, đồng bộ badge khi đăng nhập / đăng xuất, trang giỏ (sửa, xóa, cảnh báo, khóa đặt hàng), thanh toán (chọn địa chỉ mặc định, địa chỉ mới, lỗi từng ô, 409 tải lại giỏ, giỏ trống), đặt hàng thành công, lịch sử đơn, chi tiết + hủy đơn, sửa hồ sơ, sổ địa chỉ.
  - Sau Giai đoạn 4: quản lý đơn của admin (tab có số đơn, lọc từ URL, tìm kiếm, nút theo trạng thái, hủy cần xác nhận, lỗi tải lại đơn), thẻ đơn chờ trên trang tổng quan, giỏ hàng khi chưa đăng nhập (lưu trình duyệt, không vượt tồn kho, dữ liệu hỏng, **chỉ gộp một lần**, gộp lỗi trả lại giỏ, trang giỏ hỏi server, nút "Đăng nhập để đặt hàng", thông báo gộp).
  - Giai đoạn 5: dashboard (hàng chỉ số, top sản phẩm với thanh theo tỉ lệ, đơn theo trạng thái có link lọc, đổi khoảng thời gian gọi lại API, chưa có doanh thu, lỗi API), biểu đồ (tháng cao nhất, bản bảng đủ tháng + tổng), định dạng tiền rút gọn / nhãn tháng, quản lý người dùng (tab có số lượng, lọc, tìm, khóa kèm lý do sau khi xác nhận, mở khóa, không hiện nút khóa với chính mình / admin).
  - Sau Giai đoạn 5: số trang hiện (đầu, cuối, quanh trang hiện tại, dấu …), đọc bộ lọc từ URL khi mở trang, giá trị lạ trên URL về mặc định, bấm số trang / đổi số dòng ghi lên URL, đổi bộ lọc về trang 1, gõ tìm chỉ gọi API một lần, nút Back quay về bộ lọc trước, đang tải giữ bảng cũ.
  - Tính năng nâng cao: chỉ chuyển sang `https://*.momo.vn`; trang thanh toán (chọn MoMo, chuyển sang MoMo, không mở được MoMo thì về trang đơn, MoMo tắt thì chỉ COD; áp mã / mã sai / Enter / bỏ mã, tổng tiền và `expectedTotal` đã trừ giảm); trang MoMo quay về (gửi tham số 1 lần, thành công, khách hủy, chữ ký sai); trang đơn (nút thanh toán lại, lỗi quá hạn, đã thanh toán / đã hoàn tiền, dòng giảm giá, link đánh giá); sao (nhãn đọc màn hình, thẻ sản phẩm); đánh giá (tổng hợp, lọc, xem thêm, mời đăng nhập, chưa mua, viết có ảnh, bắt chọn sao, đánh giá bị ẩn, sửa, xóa, lỗi server); admin mã giảm giá (danh sách, tạo với ô trống / ngày giờ, lỗi theo ô, sửa đổi loại, tắt, xóa), admin đánh giá (ẩn hỏi lý do, hủy không gọi API, hiện lại, lọc), admin đơn MoMo (chưa thanh toán chỉ hủy, đã thanh toán có mã giao dịch, hoàn tiền thất bại thử lại).
  - Mã có thể dùng ở trang thanh toán (bấm Dùng áp mã, mã chưa dùng được khóa nút kèm lý do, lỗi tải danh sách vẫn gõ mã được), tạo mã công khai, trả lời đánh giá (viết, sửa, xóa có xác nhận, lỗi server), hiện phản hồi của cửa hàng dưới đánh giá.
  - Trang đơn admin (mở với bộ lọc trên URL, giá trị lạ về mặc định, số trang / số dòng / tab ghi lên URL, tab về trang 1, gõ tìm chỉ gọi API một lần, nút Back, trạng thái MoMo), dòng tóm tắt khớp bảng đang hiện khi đang tải, mục mã giảm giá trên dashboard (số liệu, tỉ lệ, thanh theo lượt dùng, chưa có đơn dùng mã).
  - Trợ lý AI, khung chat: tách sự kiện SSE (cắt giữa từng ký tự, `\r\n`, dòng ping, data nhiều dòng, JSON hỏng); gửi đúng lịch sử + cookie; lỗi `429` / `503` lấy câu của server, lỗi không phải JSON, sự kiện `error` giữa chừng, **stream đóng mà thiếu `done`**, lỗi mạng, bấm Dừng không bị coi là lỗi; bỏ link model viết nhưng giữ giá / tên sản phẩm; in đậm, danh sách, `**` chưa đóng; store (ghép chữ, nhãn tool, lịch sử gửi đi bỏ tin lỗi, không gửi khi đang trả lời, Thử lại, Dừng, Cuộc trò chuyện mới hủy request, lưu / đọc `sessionStorage`); khung chat (AI tắt / trang admin không hiện, bảo trì khóa ô nhập, Enter / Shift+Enter, câu gợi ý, **link duy nhất là thẻ sản phẩm**, lỗi + Thử lại, Dừng, Esc, bấm thẻ thì đóng, đọc lại cuộc trò chuyện sau khi tải lại trang).

---

## 7. Lưu ý khi triển khai production

1. **Đặt `NODE_ENV=production`** để bật cookie `Secure` (bắt buộc dùng HTTPS) và ẩn chi tiết lỗi 5xx.
2. **IP thật và rate limit:** Next.js giữ nguyên header `X-Forwarded-For` client tự gửi lên. Vì vậy nếu để Next.js nhận request trực tiếp từ Internet, kẻ tấn công có thể giả IP để lách giới hạn theo IP (giới hạn theo email vẫn còn hiệu lực). **Phải đặt nginx hoặc load balancer phía trước** để ghi đè header này, rồi chỉnh `TRUST_PROXY` cho đúng số tầng proxy.
3. Rate limit đang lưu bộ đếm trong RAM. Chạy nhiều instance thì phải chuyển sang Redis (`rate-limit-redis`).
4. Access token cấp **cùng giây** với lúc đổi mật khẩu vẫn hợp lệ (JWT tính thời gian theo giây), nhưng hết hạn sau tối đa 15 phút và không refresh được.
5. **Cloudinary:** mỗi môi trường dùng một `CLOUDINARY_FOLDER` riêng, nếu không job dọn ảnh mồ côi ở môi trường này có thể xóa ảnh của môi trường kia (ngưỡng an toàn ở mục 3.17 chỉ chặn trường hợp xóa hàng loạt). Admin API của Cloudinary giới hạn số lần gọi mỗi giờ (gói Free: 500); job dùng 1 lần gọi cho mỗi 500 ảnh nên chạy mỗi ngày là thoải mái.
6. Tìm kiếm sản phẩm dùng regex trên `searchName`, đủ nhanh với vài nghìn sản phẩm. Lớn hơn nữa thì chuyển sang Atlas Search hoặc text index.
7. **Cache trang khách** (mục 3.20, 3.23) nằm trong bộ nhớ của server Next.js. Chạy **nhiều instance** Next thì mỗi instance cache riêng, mà Express chỉ gọi được tới một địa chỉ `STOREFRONT_URL`: khi đó cần dùng cache dùng chung (`'use cache: remote'` + cache handler như Redis), hoặc chấp nhận các instance khác cập nhật sau khoảng 1 phút. Đặt `REVALIDATE_SECRET` là chuỗi ngẫu nhiên dài, khác nhau giữa dev và production.
8. `API_URL` của client phải là địa chỉ **nội bộ** mà server Next.js gọi được tới Express (ví dụ `http://api:5000` trong Docker), không cần public ra Internet.
9. **Dùng MongoDB replica set** (Atlas, hoặc tự dựng replica set) để đặt / hủy đơn chạy trong transaction (mục 3.33). Với MongoDB standalone, nếu server bị tắt đột ngột đúng giữa lúc trừ kho và lưu đơn, kho có thể bị trừ mà không có đơn (hiếm).
10. **Cấu hình SMTP** để khách nhận email (mục 3.31). Gửi từ tên miền riêng thì cần cấu hình SPF / DKIM cho tên miền, nếu không email dễ vào thư rác. Đặt `PUBLIC_SITE_URL` là địa chỉ web thật để link trong email đúng.
11. Job tự hủy đơn chạy trong process của server (giống job dọn ảnh). Chạy nhiều instance thì mỗi instance đều chạy job: vẫn an toàn (mỗi đơn chỉ hủy được một lần) nhưng tốn truy vấn thừa.
12. **MoMo production:** đăng ký tài khoản doanh nghiệp, dùng khóa riêng (không commit), đổi `MOMO_ENDPOINT` sang `https://payment.momo.vn`, đặt `MOMO_IPN_URL` là địa chỉ HTTPS public (để ghi nhận thanh toán cả khi khách đóng trình duyệt ngay sau khi trả tiền). Theo dõi các đơn "Hoàn tiền thất bại" trên trang admin.
13. **Trợ lý AI:** model chạy bằng Ollama cần máy có GPU (hosting miễn phí thường không có); không có thì để trống `AI_PROVIDER`, shop vẫn chạy đủ, không hiện nút chat. Muốn deploy demo có chat thì thêm một provider gọi model qua API (mục 3.41). Đặt nginx trước server thì giữ `X-Accel-Buffering: no` (server đã gửi) hoặc `proxy_buffering off` cho `/api/chat`, nếu không chữ sẽ dồn cục ở cuối; `proxy_read_timeout` phải lớn hơn 15 giây (khoảng cách dòng giữ kết nối). Giới hạn `AI_MAX_CONCURRENT` và bộ đếm rate limit tính theo từng process.
