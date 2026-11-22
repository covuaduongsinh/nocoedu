# Trang "Khoá tích hợp" — mỗi người tự quản lý API key của mình (2026-11-22)

## 1. Bối cảnh

nocofin (https://nocofin.dsc.edu.vn, cùng VPS) sẽ đọc học viên, gói buổi, thanh toán và số buổi dạy của HLV từ
nocoedu qua header `x-api-key`, sau này ghi gói + thanh toán. Plugin `@nocobase/app-plugin-api-keys` đã đăng ký (server
`server/plugins.ts` + `apiKey()` trong `server/config/auth.ts`; client `client/plugins.ts` + `apiKeyClient()` trong
`client/config/auth.ts`) nhưng app chưa có trang quản lý key — trước đây phải gọi API từ console trình duyệt.

## 2. Đã làm

| Tệp                                                        | Nội dung                                                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `client/pages/khoa-tich-hop/index.tsx`                     | Trang: danh sách (bảng trên máy tính, thẻ trên điện thoại), nút tạo, thu hồi                      |
| `client/pages/khoa-tich-hop/dialogs.tsx`                   | Hộp tạo khoá, hộp "Đã tạo khoá" (hiện key đúng một lần), hộp xác nhận thu hồi                     |
| `client/pages/khoa-tich-hop/api-keys.ts`                   | Hàm thuần: trạng thái, giới hạn thời hạn, chuẩn hoá danh sách, mã lỗi                             |
| `client/routes.ts`                                         | Route `/khoa-tich-hop` (`auth: 'required'`, `authz: 'skip'`, breadcrumb, không có trong sidebar)  |
| `client/layouts/components/user-menu.tsx`                  | Mục "Khoá tích hợp" trong menu tài khoản                                                          |
| `client/locales/edu-copy-khoa-tich-hop.ts`                 | Chữ hiển thị vi-VN / en-US / zh-CN                                                                |
| `server/config/auth.ts`                                    | `hooks.before`: chặn `/list-sessions` khi có `x-api-key` (403 `API_KEY_SESSION_FORBIDDEN`)        |
| `tests/client/khoa-tich-hop.test.tsx`                      | Test trang trên máy chủ thật: tạo → hiện một lần → danh sách không lộ key → thu hồi → 401         |
| `tests/server/edu-khoa-tich-hop.test.ts`                   | Test API: key = chủ key trên `POST /api/coSo/findMany`; key không quản lý được key; thu hồi → 401 |
| `tests/client/user-menu.test.tsx`, `client-routes.test.ts` | Mục menu mở đúng trang; ghim route mới                                                            |
| `tests/fixtures/khoa-tich-hop.{html,tsx}`                  | Trang mẫu không cần máy chủ, để chụp ảnh / xem giao diện                                          |

Quy tắc:

- Chỉ dùng client API Key của Better Auth (`useAuthenticationClient().apiKey.list/create/delete` →
  `/api/auth/api-key/*`). Không ghi bảng `apikey`, không tự lưu key.
- Các endpoint này chỉ thao tác trên key của chính người gọi và từ chối request mang key (403) — trang không cần quyền
  trang riêng, mọi người đã đăng nhập đều mở được.
- Thời hạn 1–365 ngày (mặc định 365) hoặc "Không hết hạn" (bỏ `expiresIn`; cấu hình `apiKey()` hiện tại cho phép).
- Thu hồi = xoá key (`/api-key/delete`); key đã thu hồi nhận 401.

**Vì sao chặn `/list-sessions`:** skill `nocobase-app-plugin-api-keys` ("What a key can reach") cảnh báo: key không có
phạm vi (scope) gọi được `/list-sessions`, lấy được token phiên; vì app bật `bearer()`, token đó dùng làm
`Authorization: Bearer` thành phiên đăng nhập đầy đủ (tạo key mới, đổi mật khẩu…). Key cho nocofin không có scope, nên
đóng đường này bằng hook là bắt buộc trước khi phát key thật.

## 3. Đề xuất (chưa làm): trang quản trị xem/thu hồi key của mọi người

Nên có, vì khi khoá hoặc đổi người phụ trách một tài khoản dịch vụ, quản trị viên cần thấy và thu hồi key mà không cần
đăng nhập bằng tài khoản đó. Hướng làm:

- Một module trong **System settings** (danh mục "Người dùng & quyền"), không thêm mục sidebar; tab "Khoá tích hợp"
  trong trang chi tiết người dùng (`client/pages/settings/user-detail.tsx`) và/hoặc một danh sách toàn hệ thống.
- Route máy chủ riêng `server/routes/` (`/api/apiKeyAdmin/...`): `auth.required()` + `requireSignInSession()` + kiểm
  tra quyền rõ ràng (một settings action mới, chỉ quản trị viên), đọc danh sách qua `ApiKeyService` (`get`) hoặc truy vấn
  chỉ-đọc các cột an toàn (id, tên, `start`, ngày, `lastRequest`, chủ key) — không bao giờ cột `key`; thu hồi bằng
  `ApiKeyService.remove(id)`. Ghi nhật ký ai thu hồi key của ai.
- Lưu ý hiện có sẵn: **khoá (disable) người dùng** đã vô hiệu mọi key của người đó ngay lập tức.

## 4. Hướng dẫn tạo key cho `nocofin-service` sau khi deploy

1. Quản trị viên: **System settings → Người dùng** → tạo người dùng `nocofin-service` (email riêng, mật khẩu mạnh, lưu
   trong trình quản lý mật khẩu). Gán **đúng** bộ quyền đã chọn (xem lưu ý dưới) qua giao diện gán quyền — không gán cho
   `authenticated:*` hay `member`.
2. Đăng xuất, đăng nhập bằng `nocofin-service` (cửa sổ ẩn danh cho tiện).
3. Menu tài khoản (ảnh đại diện góc trên phải) → **Khoá tích hợp** → **Tạo khoá**. Tên: ví dụ
   `nocofin production – đọc học viên, gói, thanh toán`; thời hạn 365 ngày (khuyến nghị) hoặc "Không hết hạn".
4. Bấm **Sao chép** trong hộp "Đã tạo khoá", dán ngay vào biến môi trường của nocofin (ví dụ `NOCOEDU_API_KEY` trên
   Dokploy của nocofin). Đóng hộp là không xem lại được.
5. Kiểm tra từ VPS:
   `curl -s -o /dev/null -w '%{http_code}\n' -X POST -H "x-api-key: $NOCOEDU_API_KEY" -H 'content-type: application/json' -d '{}' https://<địa chỉ nocoedu>/api/coSo/findMany`
   → `200`. (Đừng dán key vào lệnh lưu lịch sử shell; dùng biến môi trường.)
6. Đăng xuất `nocofin-service`. Khi cần đổi key: tạo key mới → cập nhật nocofin → thu hồi key cũ trên cùng trang.

**Cần quyết trước khi phát key thật:** `.agents/rules/edu.md` (Data owner) hiện quy định app khác chỉ đọc qua
`GET /api/ext/*` bằng key của tài khoản dịch vụ chỉ có `edu_api_doc`. Cấp `edu_ke_toan` thì key đọc được mọi thứ kế toán
thấy qua API nội bộ (gồm dữ liệu học viên/phụ huynh), rộng hơn quy tắc đó. Hai hướng: (a) mở rộng `/api/ext/*` cho
gói, thanh toán, số buổi dạy với tập trường tối thiểu; hoặc (b) chấp nhận `edu_ke_toan` và sửa quy tắc Data owner cho
khớp, ghi rõ lý do.

## 5. Kiểm tra đã chạy

- `tsc --noEmit` (client, node, server), `eslint` và `prettier --check` trên các tệp đã đổi.
- `vitest`: `tests/client/khoa-tich-hop.test.tsx`, `tests/server/edu-khoa-tich-hop.test.ts`,
  `tests/server/edu-api-key.test.ts`, `tests/server/session-isolation.test.ts`,
  `tests/server/authorization-assignment-safety.test.ts`, `tests/client/user-menu*.test.tsx`,
  `tests/client/client-routes.test.ts`, `page-permission-*`, `app-locale-coverage`, `layout-i18n`, `client-shell`,
  `header-hover`, `client-auth`, `edu-sao-luu`, `tests/project/agents-md.test.ts`.
- Ảnh: trang mẫu dựng tĩnh bằng Vite, chụp bằng Edge ở 1280 px và 390 px (không tràn ngang, không lỗi JS).

## 6. Kết quả triển khai (2026-11-22, ~16:40 giờ VN)

- PR #58 qua CI (`check`, `postgres`), merge thành `main@bfd17a6`.
- Sao lưu: `/root/backups/nocoedu-20261122-truoc-khoa-tich-hop/` — `nocoedu.dump` (711 KB), `storage.tgz` (14,6 MB);
  image cũ tag `nocoedu-app:rollback-20261122`. Log build: `/root/backups/redeploy-khoa-tich-hop.log`.
- Build `nocoedu-app:main` từ `bfd17a6` trên VPS, thay container `app` (CSDL giữ nguyên); healthy sau ~55 giây, log
  không có dòng lỗi. Không có migration mới (bảng `apikey` đã có từ trước).
- Ngay sau khi thay container, Traefik trả 404 "page not found" trong khoảng một phút rồi tự định tuyến lại; app trong
  container trả 200 suốt thời gian đó.
- Dữ liệu giữ nguyên: 174 học viên, 8 lớp, 0 API key (trước và sau).
- Kiểm tra trên `https://nocoedu.dsc.edu.vn/main`: `/api/healthz` 200, `/khoa-tich-hop` 200; `POST /api/coSo/findMany`
  không key → 401; key không tồn tại → 403 `INVALID_API_KEY` (lỗi của Better Auth cho key sai định dạng/không có);
  `/api/auth/api-key/list` bằng key → 403; `/api/auth/list-sessions` bằng key → 403 `API_KEY_SESSION_FORBIDDEN`,
  không key → 401.
- Chưa kiểm trên bản thật: tạo/thu hồi một key thật qua giao diện (làm khi tạo key cho `nocofin-service`, bước 4 mục 4;
  sau khi thu hồi, key đó phải nhận 401).

Hoàn tác nếu cần: `docker tag nocoedu-app:rollback-20261122 nocoedu-app:main` rồi
`docker compose -p compose-synthesize-online-firewall-897jlk up -d app` trong thư mục compose.
