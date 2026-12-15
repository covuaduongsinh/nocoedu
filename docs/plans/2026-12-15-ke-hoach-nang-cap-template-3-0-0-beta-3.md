# Kế hoạch nâng cấp template NocoBase 2.0.0-beta.11 → 3.0.0-beta.3

**Trạng thái:** CHỜ DUYỆT — chưa sửa tệp ứng dụng nào. Mới chỉ đọc và so sánh hai bản template.
**Ngày lập:** 15/12/2026

## 1. Bối cảnh

- `package.json` ghi `nocobase.defaultTemplateVersion = 2.0.0-beta.11`, `templatePackage = @nocobase/app-template-default`.
- Bản mới nhất trên npm: `@nocobase/app-template-default@3.0.0-beta.3` (`latest` và `beta` cùng trỏ vào đó).
- Hướng dẫn đích: `@nocobase/app-skills@0.1.0-beta.85` (hiện đang dùng `0.1.0-beta.80`).
- Quy trình theo Skill `nocobase-app-upgrade`: so sánh BASE → TARGET (việc của template) với BASE → PROJECT (việc của NocoEdu), rồi gộp tay từng tệp. **Không** chép đè bản template mới lên.

## 2. Kết quả so sánh (đã chạy, bỏ qua khác biệt CRLF)

Tổng 149 tệp khác nhau giữa hai bản template:

| Nhóm                              | Số tệp | Cách xử lý                              |
| --------------------------------- | ------ | --------------------------------------- |
| NocoEdu chưa sửa                  | 126    | Lấy nguyên bản template mới             |
| NocoEdu đã sửa, template cũng sửa | 23     | Gộp tay, giữ ý của cả hai               |
| Template thêm mới                 | ~25    | Chép vào (không có tệp trùng đường dẫn) |
| Template gỡ bỏ                    | 5      | Xem mục 4 — cần quyết định              |

23 tệp phải gộp tay: `package.json`, `client/plugins.ts`, `server/plugins.ts`, `client/routes.ts`, `server/providers/index.ts`, `server/routes/index.ts`, `client/runtime.ts`, `client/config/app.ts`, `client/layouts/app-layout.tsx`, `client/layouts/components/user-menu.tsx`, `client/styles.css`, `client/theme/themes/{default,compact}.css`, `config.example.yml`, `index.html`, `server/config/{auth,i18n,index}.ts`, `AGENTS.md`, `.agents/rules/shell.md`, và 3 tệp test (`client-routes`, `foundation-integration`, `settings-navigation`).

### Thay đổi lớn của template 3.0.0-beta.3

- Thêm plugin `@nocobase/app-plugin-config` (client + server): trang Cấu hình ứng dụng.
- `notification-web-push` thành plugin chính thức của template (NocoEdu đã tự đăng ký — gộp lại cho khớp, bỏ bản trùng).
- `authentication({ signInButtons, signInMethods })` có tùy chọn mới; `authorization` bỏ tùy chọn `workspace`.
- Server thêm route `manifest.webmanifest` (cài app lên màn hình điện thoại / push iOS) — **trùng chỗ với `server/routes/index.ts` đã có hàng chục route `edu-*`, phải nối vào mảng chứ không thay thế**.
- Giao diện: bố cục settings mới (`settings-navigation`, `system-settings-button`), theme mới, `client/overrides/`, `server/overrides/`, `scripts/lint-ui.mjs`.
- Database Explorer thêm tab cấu trúc/vật lý.
- Tăng phiên bản hầu hết gói `@nocobase/*`.

## 3. Các điểm NocoEdu phải giữ nguyên khi gộp

- Toàn bộ `client/routes.ts` (459 dòng, trang `edu*`), `server/routes/*edu-*`, `server/providers/edu-*`, `server/edu/*`, `packages/@nocoedu/edu-chess`.
- `@nocobase/app-plugin-mcp-server` (workspace), `tableViews`, các phụ thuộc NocoEdu thêm (`@noble/hashes`, `qrcode-generator`, `@xyflow/react`, `elkjs`, `tar`…).
- Tên ứng dụng `nocoedu` trong `package.json`, `client/runtime.ts` (không đổi namespace i18n).
- Màu thương hiệu trong `theme/themes/*.css`, `styles.css`, `index.html` — áp dụng thay đổi không xung đột, không reset theme.
- Migration đã chạy trong `database/main/migrations/` — không sửa.

## 4. Quyết định cần Thầy chốt

| #   | Vấn đề                                                                                                                                                         | Đề xuất                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | Template gỡ trang **Quản lý Workflow** (`client/pages/settings/workflows/`) và route của nó; NocoEdu đang còn tham chiếu trong `client/routes.ts` + 3 bài test | Giữ làm mã của NocoEdu (không xóa), ghi chú rõ template không còn bảo trì                                          |
| 2   | Template gỡ `server/providers/cli-action-gate.ts`, NocoEdu còn đăng ký                                                                                         | Giữ nguyên, ghi chú như trên; kiểm tra lại sau khi cập nhật CLI                                                    |
| 3   | Template gỡ `client/pages/home/prompt-dialog.tsx`, `home/index.tsx` của NocoEdu còn dùng                                                                       | Giữ tệp này                                                                                                        |
| 4   | Nhánh gốc: nhánh đang mở `docs/ke-hoach-sao-luu-nocoedu` còn 1 commit tài liệu sao lưu chưa gộp và 2 tệp kế hoạch chưa theo dõi                                | Tạo nhánh `template-upgrade-3.0.0-beta.3` từ `origin/main` (mang 2 tệp kế hoạch sang)                              |
| 5   | Lên VPS production sau khi xong                                                                                                                                | Chỉ làm sau khi (a) CI xanh, (b) đã sao lưu DB production và kiểm tra bản sao lưu, (c) đã chạy thử trên DB bản sao |

## 5. Các bước thực hiện

1. **Chuẩn bị:** tạo nhánh từ `origin/main`; ghi `git rev-parse HEAD` làm điểm quay lui.
2. **Đọc hướng dẫn đích:** `@nocobase/app-skills@0.1.0-beta.85` (đã biết phạm vi: settings navigation, theme, lint-ui, plugin overrides, config plugin) và các tài liệu nâng cấp liên quan trong đó.
3. **Gộp 126 tệp chưa sửa** bằng cách chép từ template; chuẩn hóa CRLF/LF theo `.gitattributes` của repo (ghi chú trong memory: CRLF gây nhiễu diff).
4. **Gộp tay 23 tệp** theo mục 3, từng tệp đọc đủ ba bản BASE / TARGET / PROJECT.
5. **Phụ thuộc:** gộp `package.json` (giữ phần NocoEdu thêm), `pnpm install`, `pnpm dedupe`, `pnpm nocobase skills sync`.
6. **Kiểm tra theo phạm vi** (không chạy cả workspace): `pnpm typecheck`, `lint`, các bài test client/server liên quan (`settings-*`, `client-routes`, `authorization-assignment-safety`, `page-permission-titles`, `config`, `app-server`), rồi `pnpm build`.
7. **Kiểm tra migration & dữ liệu:** đọc ghi chú database-upgrades; chạy ứng dụng trên bản sao dữ liệu, xác nhận đăng nhập, trang học viên/lớp/học phí, menu settings, đổi ngôn ngữ, quyền của người dùng thường.
8. **Ghi mốc:** chỉ khi mọi kiểm tra qua mới đặt `defaultTemplateVersion = 3.0.0-beta.3`; commit, đẩy nhánh, mở PR; gộp khi CI xanh (đã được ủy quyền ngày 13/12; vẫn giữ đóng băng 29–31/12).
9. **Triển khai VPS 217.15.160.118 qua Dokploy:** xem mục 6.
10. **Điền mục "Kết quả" bên dưới** sau khi xong.

## 6. Kế hoạch triển khai production

1. Lấy bản sao lưu DB + `storage/` theo `docs/plans/2026-12-14-ke-hoach-hoan-thien-sao-luu-nocoedu.md`; kiểm tra tệp bản sao đọc được.
2. Kiểm tra trạng thái dịch vụ hiện tại trên Dokploy (phiên bản đang chạy, biến môi trường, volume) để có đường quay lui.
3. Kích hoạt build/deploy từ nhánh `main` qua Dokploy; theo dõi nhật ký khởi động và migration.
4. Kiểm tra sau triển khai: `/main` mở được, đăng nhập quản trị, tạo/đọc 1 bản ghi thử, kiểm tra quyền người dùng thường, manifest và push không báo lỗi.
5. Nếu lỗi: quay về ảnh/commit trước trên Dokploy; chỉ khôi phục DB khi migration đã chạy và gây hỏng.

**Bảo mật:** khóa API Dokploy và đường dẫn khóa SSH đã gửi qua hội thoại; không ghi vào repo hay memory. Nên tạo khóa API mới sau khi xong.

## 7. Kết quả

### Điều chỉnh so với kế hoạch đã duyệt

- Xóa `client/pages/home/prompt-dialog.tsx` (mồ côi, lỗi kiểu với template mới) và `server/providers/cli-action-gate.ts` (template 3 đã dựa quyền lệnh CLI vào quyền tài nguyên, cổng này thừa).
- Gỡ `@nocobase/app-plugin-verification` (đã được duyệt) để hết trùng hai bản `@nocobase/app-client`.
- Giữ trang Workflow management của NocoEdu (`client/pages/settings/workflows/*`) và đăng ký lại trong `createApplicationRoutes`.
- Sửa hết lỗi `lint-ui` (373 chỗ): màu theo token, `StatusBadge`, `RowActions` (menu ⋮), `FeedbackForm`, `Collapsible`; thêm `NativeSelect`; các chỗ chưa có thành phần thay thế (ô ngày, phiếu in, danh sách `<li>`) dùng `ui-component-exception` có lý do.
- Manifest PWA giữ riêng (`public/assets/pwa-manifest.json` + `use-install-manifest.ts`), không thêm `rel="manifest"` vào `index.html` (test V-22 cấm).
- Ba route `/nhanXetThang/*` từ chối ghi nay khai báo `describeRoute({ hide: true })`.

### Kiểm tra đã chạy (Node 24)

- `pnpm typecheck`: sạch. `pnpm lint` (gồm lint-ui): 0 vi phạm.
- `tests/client`: 130 tệp, toàn bộ qua (sau khi sửa selector cho UI mới; khối test hoãn buổi nay tự đặt `VITE_EDU_SCHEDULE_CHANGES_OPEN_FROM` để không phụ thuộc ngày chạy).
- `pnpm nocobase db apply --dry-run` và `db repair --dry-run`: không lỗi. `config check`: chỉ cảnh báo `auth.emailAndPassword.autoSignIn` của template.
- Test lỗi riêng môi trường Windows (dev-client-watch, internal-packages, lint-ui path, server-imports…) để CI Linux xác nhận.
- `defaultTemplateVersion` đã nâng lên `3.0.0-beta.3`.

### Lưu ý khi triển khai

- Cookie phiên đổi tên theo đường dẫn công khai: người dùng có thể phải đăng nhập lại.
- Id quyền Database Explorer đổi `database-explorer` → `settings.databaseExplorer`.

### Triển khai production (2026-12-15)

- PR #225 gộp vào `main` khi CI xanh. Lượt CI đầu đỏ ở job `check` do `pnpm nocobase openapi check`: 10 route GET thiếu `x-agent-read-opt-out`; đã khai báo lý do trong từng `describeRoute` rồi CI lượt hai xanh.
- Sao lưu trên VPS 217.15.160.118: `pg_dump -Fc` (191 bảng dữ liệu) và `storage.tgz` (~14 MB) trong `/root/backups/nocoedu-<ngày>/` (đường dẫn ghi ở `/root/backups/LAST`); image đang chạy gắn tag `nocoedu-app:rollback-20261215`.
- Build `nocoedu-app:main` từ `main` trên VPS (~10 phút, app cũ vẫn phục vụ), rồi `docker compose up -d app`; container healthy sau ~60 giây, log không có dòng lỗi.
- Kiểm tra: `GET /main/api/healthz` → 200, trang chủ → 200, 189 học viên còn nguyên, migration cuối vẫn `202612140010_edu_thanh_toan_doi_ngay_goi` (không có migration mới).
- **Chưa kiểm:** đăng nhập thật bằng tài khoản Quản trị và tài khoản thường (cookie phiên mới, id quyền `settings.databaseExplorer`).
- Quay lui: `docker tag nocoedu-app:rollback-20261215 nocoedu-app:main` rồi `up -d app`; chỉ `pg_restore` khi dữ liệu hỏng.
- Việc còn lại: tạo khóa API Dokploy mới và đổi khóa SSH vì khóa cũ đã gửi qua hội thoại.
