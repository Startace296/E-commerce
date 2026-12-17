# Cosmetics Shop

Website bán mỹ phẩm: khách xem và lọc sản phẩm, đặt hàng, thanh toán MoMo, đánh giá sản phẩm và hỏi trợ lý AI để được gợi ý sản phẩm. Chủ shop quản lý sản phẩm, đơn hàng, khách hàng, mã giảm giá và xem doanh thu trên trang quản trị.

- **`server/`**: API bằng Express 5 + MongoDB
- **`client/`**: giao diện bằng Next.js 16 + Tailwind CSS 4

---

## Mục lục

1. [Tính năng](#1-tính-năng)
2. [Cài đặt và chạy](#2-cài-đặt-và-chạy)
3. [Hướng dẫn sử dụng](#3-hướng-dẫn-sử-dụng)
4. [Cấu hình](#4-cấu-hình)
5. [Các lệnh](#5-các-lệnh)
6. [Lưu ý khi triển khai](#6-lưu-ý-khi-triển-khai)

---

## 1. Tính năng

### Dành cho khách hàng

**Xem và tìm sản phẩm**

- Trang chủ có banner, chọn nhanh theo loại da, sản phẩm mới, sản phẩm bán chạy và các thương hiệu.
- Lọc theo danh mục, thương hiệu, loại da, khoảng giá; sắp xếp theo mới nhất, giá, tên, bán chạy, đánh giá cao.
- Tìm không cần gõ dấu: "kem chong nang" vẫn ra "Kem chống nắng".
- Bộ lọc nằm trên đường link, nên có thể gửi link, lưu bookmark hoặc bấm Back mà vẫn giữ đúng kết quả.
- Trang sản phẩm có nhiều ảnh, chọn dung tích thì đổi giá và tồn kho, có tab Mô tả / Thành phần / Cách dùng và gợi ý sản phẩm liên quan.

**Giỏ hàng và đặt hàng**

- Thêm vào giỏ không cần đăng nhập. Khi đăng nhập, giỏ trên trình duyệt được gộp vào giỏ của tài khoản.
- Giỏ hàng báo ngay khi sản phẩm hết hàng hoặc không đủ số lượng, và gợi ý "mua thêm X để được miễn phí giao hàng".
- Thanh toán khi nhận hàng (COD) hoặc qua **MoMo** (ví MoMo, QR ngân hàng, thẻ ATM, thẻ quốc tế).
- Nhập mã giảm giá, hoặc chọn trong danh sách "Mã có thể dùng" và thấy ngay số tiền được giảm.
- Nhận email xác nhận khi đặt hàng thành công.

**Đơn hàng và tài khoản**

- Xem lịch sử và chi tiết đơn, theo dõi trạng thái: Chờ xác nhận → Đã xác nhận → Đang giao → Đã giao.
- Hủy đơn khi đơn còn "Chờ xác nhận". Đơn MoMo đã thanh toán được tự hoàn tiền khi bị hủy.
- Sửa thông tin cá nhân, lưu tối đa 10 địa chỉ giao hàng, đổi mật khẩu, đăng xuất khỏi mọi thiết bị.
- Quên mật khẩu: nhận link đặt lại qua email, dùng được một lần trong 30 phút.
- Đăng ký xong cần bấm link xác thực trong email rồi mới đặt hàng được. Nhập sai email thì sửa lại ngay ở trang tài khoản hoặc trang thanh toán.

**Đánh giá sản phẩm**

- Khách đã nhận hàng đánh giá 1–5 sao, viết nhận xét và đính kèm tối đa 3 ảnh.
- Trang sản phẩm hiện điểm trung bình, số lượt đánh giá theo từng mức sao, lọc theo số sao hoặc đánh giá có ảnh.
- Phản hồi của cửa hàng hiện ngay dưới đánh giá, và khách được báo qua email.

**Trợ lý AI tư vấn**

- Nút chat tròn ở góc phải mọi trang. Khách hỏi tự nhiên, ví dụ *"Da dầu, hay mụn, dưới 400k dùng sữa rửa mặt nào?"*.
- Trợ lý chỉ gợi ý sản phẩm **có thật và còn hàng** trong shop, kèm thẻ sản phẩm bấm vào là sang trang sản phẩm.
- Chữ hiện dần khi trợ lý đang trả lời; có câu hỏi gợi ý, nút Dừng, Thử lại và Cuộc trò chuyện mới.
- Cuộc trò chuyện còn nguyên khi chuyển trang hoặc tải lại trang, và bị xóa khi đóng tab.
- Model chạy ngay trên máy bằng Ollama nên không tốn phí.

### Dành cho quản trị viên (`/admin`)

| Trang | Làm được gì |
|---|---|
| **Tổng quan** | Doanh thu, số đơn, số khách, giá trị trung bình mỗi đơn; biểu đồ doanh thu theo tháng; top 5 sản phẩm bán chạy; thống kê mã giảm giá. Chọn xem 3 / 6 / 12 / 24 tháng |
| **Sản phẩm** | Thêm, sửa, ẩn / hiện, xóa sản phẩm. Upload nhiều ảnh, mỗi sản phẩm có nhiều dung tích với giá và tồn kho riêng |
| **Danh mục, Thương hiệu** | Thêm, sửa, xóa ngay trên một màn hình; thương hiệu có logo |
| **Đơn hàng** | Lọc theo trạng thái, tìm theo mã đơn / tên / số điện thoại / email; chuyển trạng thái đơn, hủy đơn, thử hoàn tiền MoMo lại khi lỗi |
| **Người dùng** | Xem số đơn và số tiền đã chi của từng khách, sổ địa chỉ, đơn gần nhất; khóa / mở khóa tài khoản kèm lý do |
| **Mã giảm giá** | Giảm theo % hoặc theo số tiền; đặt đơn tối thiểu, thời hạn, số lượt dùng; chọn hiện mã ở trang thanh toán hoặc để làm mã riêng |
| **Đánh giá** | Xem, lọc, ẩn đánh giá vi phạm kèm lý do, trả lời đánh giá |

Ngoài ra:

- Khách thấy ngay giá và thông tin mới sau khi admin lưu sản phẩm.
- Đơn "Chờ xác nhận" quá 72 giờ và đơn MoMo quá 30 phút chưa thanh toán được tự hủy, hoàn lại kho.
- Ảnh đã upload nhưng không sản phẩm nào dùng được dọn tự động mỗi ngày, hoặc dọn bằng nút trên trang Tổng quan.

### An toàn

- Mật khẩu được mã hóa; phiên đăng nhập lưu trong cookie mà JavaScript không đọc được.
- Giới hạn số lần đăng nhập sai, đăng ký, gửi email quên mật khẩu / xác thực, đặt hàng và số tin nhắn gửi trợ lý AI.
- Giá, tiền giảm và tồn kho luôn do server tính. Hai khách mua món cuối cùng lúc thì chỉ một người mua được; bấm "Đặt hàng" hai lần chỉ tạo một đơn.
- Kết quả thanh toán MoMo được kiểm tra chữ ký, không sửa được bằng cách đổi đường link.
- API và trang web có header bảo mật (helmet, CSP): chặn script từ tên miền lạ và chặn nhúng shop vào trang khác.

---

## 2. Cài đặt và chạy

**Cần có:** Node.js 20 trở lên và Docker (để chạy MongoDB). Đã có MongoDB thì không cần Docker.

```bash
# 1. Cài thư viện
npm install
npm run install:all

# 2. Tạo file cấu hình
cp server/.env.example server/.env
cp client/.env.example client/.env.local
#    Sửa JWT_SECRET trong server/.env thành một chuỗi ngẫu nhiên dài, ví dụ tạo bằng:
#    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# 3. Bật MongoDB
npm run db:up

# 4. Nhập dữ liệu mẫu: 9 danh mục, 16 thương hiệu, 51 sản phẩm
npm run seed

# 5. Chạy web (cổng 3000) và API (cổng 5000)
npm run dev
```

Mở http://localhost:3000 để vào shop.

**Tạo tài khoản quản trị:** đăng ký một tài khoản trên web, rồi chạy:

```bash
npm run make-admin --prefix server -- email@cua-ban.com            # cấp quyền admin
npm run make-admin --prefix server -- email@cua-ban.com --revoke   # bỏ quyền admin
```

Đăng nhập lại bằng tài khoản đó sẽ vào thẳng trang quản trị http://localhost:3000/admin.

**Muốn dashboard có số liệu để xem thử:** chạy `npm run seed:orders` để tạo 30 khách và khoảng 165 đơn mẫu trải đều 12 tháng. Xóa bằng `npm run seed:orders -- --remove`.

Shop chạy được ngay sau các bước trên. Upload ảnh, email, MoMo và trợ lý AI là phần tùy chọn, bật bằng cách điền cấu hình ở [mục 4](#4-cấu-hình). Chưa cấu hình phần nào thì phần đó tự tắt, các phần khác vẫn chạy bình thường.

---

## 3. Hướng dẫn sử dụng

### Mua hàng

1. Vào **Sản phẩm**, dùng thanh lọc bên trái (trên điện thoại: nút "Bộ lọc") để chọn loại da, thương hiệu, khoảng giá.
2. Mở sản phẩm, chọn dung tích và số lượng, bấm **Thêm vào giỏ hàng**.
3. Vào **Giỏ hàng** (biểu tượng trên đầu trang) để sửa số lượng, rồi bấm **Đặt hàng**. Chưa đăng nhập thì shop đưa sang trang đăng nhập rồi quay lại.
4. Ở trang **Thanh toán**: chọn địa chỉ có sẵn hoặc nhập địa chỉ mới, nhập hoặc chọn mã giảm giá, chọn COD hoặc MoMo.
5. Theo dõi đơn ở mục **Đơn hàng**. Đơn MoMo chưa thanh toán xong thì vào trang đơn bấm **Thanh toán với MoMo** để thanh toán lại.
6. Khi đơn đã giao, bấm **Đánh giá sản phẩm** trong trang đơn để viết đánh giá.

### Hỏi trợ lý AI

Bấm nút chat ở góc phải, gõ câu hỏi rồi Enter (Shift+Enter để xuống dòng). Nên nói rõ loại da, loại sản phẩm và mức giá để được gợi ý đúng hơn. Bấm vào thẻ sản phẩm trong câu trả lời để mở trang sản phẩm đó.

Trợ lý chỉ trả lời về sản phẩm và cách chăm sóc da; câu hỏi ngoài lề sẽ được từ chối.

### Quản lý shop

- **Xử lý đơn:** vào **Đơn hàng**, mở đơn và bấm nút chuyển trạng thái tiếp theo. Đơn MoMo chỉ xác nhận được khi khách đã thanh toán. Hủy đơn thì kho được hoàn lại và khách nhận email.
- **Thêm sản phẩm:** vào **Sản phẩm → Thêm sản phẩm**. Ảnh đầu tiên là ảnh chính, dùng nút mũi tên trên mỗi ảnh để đổi thứ tự. Mỗi dòng trong bảng phân loại là một dung tích với giá, giá gốc và tồn kho riêng. Để tạm ngừng bán, hãy ẩn sản phẩm thay vì xóa.
- **Tạo mã giảm giá:** vào **Mã giảm giá**. Bật "Hiện ở trang thanh toán" để khách thấy và bấm dùng ngay; không bật thì chỉ ai biết mã mới dùng được.
- **Khóa tài khoản:** vào **Người dùng**, mở người dùng và bấm **Khóa tài khoản**. Người đó bị đăng xuất khỏi mọi thiết bị ngay và thấy lý do khi đăng nhập lại.

---

## 4. Cấu hình

Các cấu hình nằm trong `server/.env` (xem mẫu ở `server/.env.example`). Chỉ cần sửa những dòng liên quan đến phần muốn bật.

### Cơ bản

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `MONGO_URI` | *(bắt buộc)* | Địa chỉ MongoDB |
| `JWT_SECRET` | *(bắt buộc)* | Chuỗi bí mật để ký phiên đăng nhập. Khi chạy thật cần từ 32 ký tự trở lên |
| `PORT` | `5000` | Cổng của API |
| `NODE_ENV` | `development` | Đặt `production` khi chạy thật |
| `PUBLIC_SITE_URL` | `http://localhost:3000` | Địa chỉ web của shop, dùng cho đường link trong email |

### Upload ảnh (Cloudinary)

Điền `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (lấy ở Cloudinary Console → Settings → API Keys). Chưa điền thì không upload được ảnh. Mỗi môi trường (máy dev, web thật) nên dùng một `CLOUDINARY_FOLDER` riêng.

### Email (SMTP)

Điền `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` và `MAIL_FROM` (tên người gửi). Chưa điền thì shop không gửi email: đặt hàng vẫn bình thường, không đòi xác thực email, và chức năng quên mật khẩu báo chưa hỗ trợ.

Link trong email dùng `PUBLIC_SITE_URL`, nên khi chạy thật phải đặt đúng tên miền của shop. Tài khoản đăng ký trước khi có tính năng xác thực không phải xác thực lại.

### Thanh toán MoMo

Điền `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`. Thiếu một trong ba thì khách chỉ thấy COD.

**Chạy thử:** dùng khóa test công khai của MoMo có sẵn trong `server/.env.example`. Khi thanh toán, trên trang MoMo chọn "Thanh toán bằng thẻ ATM" và nhập thẻ test:

| Số thẻ | Tên | Ngày phát hành | OTP |
|---|---|---|---|
| `9704 0000 0000 0018` | `NGUYEN VAN A` | `03/07` | `OTP` |

### Trợ lý AI (Ollama)

1. Cài [Ollama](https://ollama.com), rồi tải model: `ollama pull qwen2.5:3b`
2. Trong `server/.env` đặt `AI_PROVIDER=ollama`.
3. Chạy `npm run ai:ping` để hỏi thử ngay trên terminal.

Để trống `AI_PROVIDER` thì trợ lý tắt và nút chat không hiện. Đặt `AI_PROVIDER=mock` để thử giao diện chat mà không cần Ollama.

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `OLLAMA_MODEL` | `qwen2.5:3b` | Model dùng. `qwen2.5:7b` trả lời tốt hơn nhưng chậm hơn nhiều trên máy ít VRAM |
| `OLLAMA_URL` | `http://localhost:11434` | Địa chỉ Ollama |
| `AI_MAX_CONCURRENT` | `2` | Số câu hỏi xử lý cùng lúc; nhiều hơn thì khách thấy "trợ lý đang bận" |

Lần đầu hỏi sau khi bật máy có thể mất 40–100 giây để nạp model; các câu sau thường trả lời trong vài giây.

### Log và theo dõi lỗi

Server ghi log ra màn hình: dễ đọc khi dev, JSON khi `NODE_ENV=production`. Mỗi request có một mã (`requestId`), trả về ở header `X-Request-Id`; khi gặp lỗi 500, mã này cũng nằm trong phản hồi để tìm đúng dòng log.

| Muốn xem | Lọc theo |
|---|---|
| Thanh toán MoMo (mọi lần MoMo báo kết quả, kể cả bị từ chối) | `area` = `momo` |
| Hoàn tiền | `area` = `momo-refund` |
| Job tự hủy đơn | `area` = `order-auto-cancel` |
| Gửi email | `area` = `email` |

Muốn được báo khi có lỗi, tạo tài khoản [Sentry](https://sentry.io) với 2 project (Express và Next.js), rồi điền:

| Biến | File | Ý nghĩa |
|---|---|---|
| `SENTRY_DSN` | `server/.env` | Lỗi của API, MoMo, hoàn tiền, job, email |
| `NEXT_PUBLIC_SENTRY_DSN` | `client/.env.local` | Lỗi trên trình duyệt và Next.js. Đổi thì phải build lại |
| `LOG_LEVEL` | `server/.env` | `debug`, `info`, `warn`, `error` |

Để trống thì Sentry tắt, log vẫn ghi. Mật khẩu, token, cookie, nội dung request và tham số URL không được ghi log hay gửi đi.

### Các cấu hình khác

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `ORDER_AUTO_CANCEL_HOURS` | `72` | Tự hủy đơn "Chờ xác nhận" quá số giờ này. `0` = tắt |
| `PAYMENT_TIMEOUT_MINUTES` | `30` | Tự hủy đơn MoMo chưa thanh toán quá số phút này |
| `IMAGE_CLEANUP_INTERVAL_HOURS` | `24` | Chu kỳ dọn ảnh không dùng. `0` = tắt |
| `STOREFRONT_URL`, `REVALIDATE_SECRET` | *(trống)* | Điền để khách thấy thay đổi của admin ngay lập tức (ví dụ `http://localhost:3000` và một chuỗi ngẫu nhiên từ 16 ký tự). `REVALIDATE_SECRET` phải giống hệt trong `client/.env.local`. Để trống thì trang khách tự cập nhật sau khoảng 1 phút |

---

## 5. Các lệnh

Chạy ở thư mục gốc:

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy web và API |
| `npm run db:up` / `npm run db:down` | Bật / tắt MongoDB |
| `npm run seed` | Nhập dữ liệu sản phẩm mẫu (chạy lại không tạo bản trùng) |
| `npm run seed:orders` | Tạo khách và đơn mẫu cho dashboard. Thêm `-- --remove` để xóa |
| `npm run cleanup:images -- --dry-run` | Xem trước ảnh không dùng sẽ bị xóa. Bỏ `--dry-run` để xóa thật |
| `npm run ai:ping -- "câu hỏi"` | Hỏi thử trợ lý AI trên terminal |
| `npm test` | Chạy toàn bộ test |
| `npm run lint` | Kiểm tra lỗi code bằng ESLint (server và client) |

Mỗi pull request và mỗi lần push vào `main`, GitHub Actions tự chạy lint, test và build (`.github/workflows/ci.yml`).

---

## 6. Lưu ý khi triển khai

- Đặt `NODE_ENV=production` và chạy web qua **HTTPS**.
- Điền `SENTRY_DSN` để được báo khi MoMo, hoàn tiền hoặc job tự hủy đơn gặp lỗi.
- Đặt `PUBLIC_SITE_URL` là tên miền của shop (ví dụ `https://shop.com`). Để trống hoặc để `localhost` thì server không khởi động.
- Đặt nginx hoặc load balancer phía trước, rồi chỉnh `TRUST_PROXY` cho đúng, để giới hạn số lần thử tính đúng theo IP của khách.
- Nên dùng MongoDB Atlas (hoặc replica set) để đặt / hủy đơn an toàn hơn khi server gặp sự cố.
- Cấu hình SMTP với tên miền riêng (kèm SPF / DKIM) để email không vào thư rác.
- Dùng ảnh từ một tên miền mới (ngoài Cloudinary và placehold.co) thì thêm tên miền đó vào `client/security-headers.mjs`, nếu không trình duyệt sẽ chặn ảnh.
- **MoMo thật:** đăng ký tài khoản doanh nghiệp, đổi `MOMO_ENDPOINT` sang `https://payment.momo.vn` và đặt `MOMO_IPN_URL` là một địa chỉ HTTPS public. Thường xuyên xem các đơn "Hoàn tiền thất bại" trên trang quản trị.
- **Trợ lý AI** cần máy có card đồ họa để chạy Ollama. Hosting không có GPU thì để trống `AI_PROVIDER`, shop vẫn chạy đủ, chỉ không có nút chat. Nếu đặt nginx trước server, tắt `proxy_buffering` cho `/api/chat` để chữ hiện dần thay vì hiện một lần ở cuối.
