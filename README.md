# Cosmetics Shop — E-commerce

Website bán mỹ phẩm, viết theo dạng monorepo:

- **`server/`**: REST API bằng Express 5 + MongoDB (Mongoose 9)
- **`client/`**: giao diện bằng Next.js 16 (App Router) + Tailwind CSS 4 + Zustand

Hiện đã xong **Giai đoạn 1: Xác thực người dùng**.

---

## Mục lục

1. [Cài đặt và chạy](#1-cài-đặt-và-chạy)
2. [Lịch sử commit và tính năng](#2-lịch-sử-commit-và-tính-năng)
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

# 3. Bật MongoDB (Docker)
npm run db:up

# 4. Chạy server (cổng 5000) và client (cổng 3000) cùng lúc
npm run dev
```

Sau đó mở http://localhost:3000.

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

**`client/.env.local`**

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `API_URL` | `http://localhost:5000` | Địa chỉ Express mà Next.js chuyển tiếp `/api/*` tới |

### Các lệnh (chạy ở thư mục gốc)

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy server và client cùng lúc |
| `npm test` | Chạy toàn bộ test của server rồi client |
| `npm run db:up` / `npm run db:down` | Bật / tắt MongoDB bằng Docker |

---

## 2. Lịch sử commit và tính năng

Các commit theo thứ tự thời gian:

| # | Commit | Nội dung |
|---|---|---|
| 1 | `chore: khởi tạo monorepo` | Script ở thư mục gốc, `docker-compose` cho MongoDB, `.gitignore` |
| 2 | `feat(server): API xác thực người dùng` | Nền tảng Express + MongoDB và toàn bộ tính năng xác thực phía server (mục 3.1 – 3.7) |
| 3 | `test(server): bộ test cho API xác thực` | Test server: Vitest + Supertest + MongoDB in-memory |
| 4 | `feat(client): giao diện xác thực người dùng` | Nền tảng Next.js và toàn bộ giao diện xác thực (mục 3.8 – 3.10) |
| 5 | `test(client): bộ test cho giao diện xác thực` | Test client: Vitest + React Testing Library |
| 6 | `docs: README` | File này |

Các tính năng của Giai đoạn 1 được xây theo thứ tự sau:

1. **Đăng ký / đăng nhập**: model User, JWT, bcrypt
2. **Middleware phân quyền**: `protect` (đã đăng nhập), `isAdmin` (là admin)
3. **Giao diện**: trang Đăng ký, Đăng nhập, Header hiển thị tên và nút Đăng xuất, route bảo vệ
4. **Chuyển token từ localStorage sang cookie httpOnly**, kèm `proxy.js` chặn route bảo vệ ngay từ server
5. **Access token + refresh token**: xoay vòng (rotation), phát hiện token bị đánh cắp, đăng xuất mọi thiết bị
6. **Đổi mật khẩu**: thu hồi mọi phiên cũ
7. **Rate limit**: chống dò mật khẩu và spam
8. **Tách lớp service**: controller chỉ lo HTTP, nghiệp vụ nằm trong service

---

## 3. Cách hoạt động của từng tính năng

### 3.1 Model User và mật khẩu

[`server/src/models/User.js`](server/src/models/User.js)

- Các trường: `name`, `email` (không trùng, tự chuyển chữ thường), `password`, `role` (`user` | `admin`), `passwordChangedAt`.
- **Mật khẩu được băm bằng bcrypt** (10 vòng) trong hook `pre('save')`. Database không bao giờ lưu mật khẩu gốc.
- `password` có `select: false` nên truy vấn thường không lấy ra. `toJSON` cũng xóa `password` và `passwordChangedAt`, nên API không bao giờ trả các trường này.
- Mật khẩu từ 6 ký tự, tối đa 72 byte (bcrypt bỏ qua phần vượt quá 72 byte).

### 3.2 Đăng ký và đăng nhập

Mỗi request đi qua các lớp:

```
route → rate limit → validate → controller → auth.service → model
```

- **Validate** ([`validate.middleware.js`](server/src/middlewares/validate.middleware.js) + [`auth.validator.js`](server/src/validators/auth.validator.js)): chỉ nhận giá trị kiểu chuỗi, nên chặn được NoSQL injection kiểu `{"$ne": null}`. Email được trim và chuyển chữ thường, field lạ bị bỏ. Sai thì trả `400` kèm lỗi theo từng field để form hiển thị đúng chỗ.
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

Phần xử lý nằm ở [`server/src/services/session.service.js`](server/src/services/session.service.js).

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
> Thêm trang cần đăng nhập thì phải khai báo vào `matcher` trong `proxy.js` (ví dụ `/orders/:path*`, `/admin/:path*`).

Tham số `?redirect=` được kiểm tra bằng [`safeRedirect`](client/src/lib/redirect.js): chỉ chấp nhận đường dẫn nội bộ, để chống open redirect.

### 3.10 Các trang giao diện

| Trang | Chức năng |
|---|---|
| `/register` | Đăng ký: kiểm tra dữ liệu ở client, hiện lỗi từ server theo từng field, đăng ký xong đăng nhập luôn |
| `/login` | Đăng nhập: hiện lỗi sai mật khẩu và lỗi rate limit, quay về trang `?redirect=` sau khi đăng nhập |
| `/profile` | **Route bảo vệ**: thông tin tài khoản, form đổi mật khẩu, nút "Đăng xuất khỏi tất cả thiết bị" |
| Header | Hiện "Xin chào, {tên}", nhãn Admin, nút Đăng xuất; hiện Đăng nhập / Đăng ký khi chưa đăng nhập |

Người đã đăng nhập vào `/login` hoặc `/register` sẽ được chuyển đi.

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

**Mã lỗi:** `400` dữ liệu sai · `401` chưa đăng nhập / phiên hết hạn / sai mật khẩu đăng nhập · `403` không đủ quyền · `409` email trùng · `429` quá giới hạn số lần thử.

---

## 5. Cấu trúc thư mục

```
├── docker-compose.yml           # MongoDB
├── server/
│   ├── scripts/make-admin.js    # Nâng / hạ quyền admin
│   ├── src/
│   │   ├── config/              # env, kết nối DB
│   │   ├── routes/              # Định nghĩa endpoint, ghép middleware
│   │   ├── middlewares/         # protect, isAdmin, validate, rateLimit, error
│   │   ├── validators/          # Kiểm tra và làm sạch dữ liệu vào
│   │   ├── controllers/         # Chỉ lo HTTP: request -> service -> response/cookie
│   │   ├── services/            # Nghiệp vụ (auth) và quản lý phiên (session)
│   │   ├── models/              # User, RefreshToken
│   │   └── utils/               # AppError, token, cookie
│   └── tests/
└── client/
    ├── src/
    │   ├── app/                 # Trang: /, /login, /register, /profile
    │   ├── components/          # auth/*, layout/Header
    │   ├── services/            # Hàm gọi API
    │   ├── store/               # Zustand store
    │   ├── lib/                 # axios + tự refresh, validators, safeRedirect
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

- **Server (97 test)**: Vitest + Supertest + `mongodb-memory-server`, nên không cần MongoDB thật. Bao gồm model, validator, service, middleware, toàn bộ API, xoay vòng và phát hiện token bị đánh cắp, request refresh song song, đổi mật khẩu, rate limit.
- **Client (66 test)**: Vitest + React Testing Library + jsdom. Bao gồm store, axios tự refresh (kể cả nhiều request đồng thời), form, Header, AuthGuard, `proxy.js`.

---

## 7. Lưu ý khi triển khai production

1. **Đặt `NODE_ENV=production`** để bật cookie `Secure` (bắt buộc dùng HTTPS) và ẩn chi tiết lỗi 5xx.
2. **IP thật và rate limit:** Next.js giữ nguyên header `X-Forwarded-For` client tự gửi lên. Vì vậy nếu để Next.js nhận request trực tiếp từ Internet, kẻ tấn công có thể giả IP để lách giới hạn theo IP (giới hạn theo email vẫn còn hiệu lực). **Phải đặt nginx hoặc load balancer phía trước** để ghi đè header này, rồi chỉnh `TRUST_PROXY` cho đúng số tầng proxy.
3. Rate limit đang lưu bộ đếm trong RAM. Chạy nhiều instance thì phải chuyển sang Redis (`rate-limit-redis`).
4. Access token cấp **cùng giây** với lúc đổi mật khẩu vẫn hợp lệ (JWT tính thời gian theo giây), nhưng hết hạn sau tối đa 15 phút và không refresh được.
