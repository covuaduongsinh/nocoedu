# Kế hoạch bật Audit Logging, Table Views, AI Agent & Web Push cho NocoEdu (`2.0.0-beta.11`)

Ngày lập: 2026-12-07  
Nhánh triển khai: `feat/nocoedu-v2-capabilities` (sync từ & merge về `main`, đẩy lên `origin/main`)

## Mục tiêu & Phạm vi

Triển khai đầy đủ 4 năng lực mới từ đợt nâng cấp `2.0.0-beta.11` cho NocoEdu kèm sửa `config.yml` cục bộ và kiểm tra DB:

1. **Sửa `config.yml` cục bộ & kiểm tra DB (Phase 0)**:
   - Sửa khóa lỗi thời `realtime.adapter: inMemory` thành `realtime: { broker: { adapter: inMemory } }`.
   - Bổ sung cấu hình mẫu/cục bộ cho `audit` (file JSONL + xoay vòng + che PII), `push` (khóa VAPID `privateKey` + `contact`), và `notification.channels.webPush` (`{ type: 'web-push' }`).
   - Chạy kiểm tra CLI (`config check`, `db repair --dry-run --json`, `db apply --dry-run --json`) với Node `v24.14.0`.

2. **Bật Audit Logging (`@nocobase/audit`) (Phase 1)**:
   - Cập nhật `defineAuditConfig(...)` trong `server/config/index.ts` với cấu hình che trường nhạy cảm mặc định (`soDienThoai`, `zalo`, `password`, `token`, `secret`, `key`, `privateKey`).
   - Bật trong `config.yml` (`audit.enabled: true`, `autoDetect: true`, `captureBody: false`, `transports.file` ghi `logs/audit.jsonl`, `maxFileSizeMB: 50`, `retentionDays: 180`).
   - Gắn `describeAudit(...)` cho các route ghi/xóa/tài chính nhạy cảm trong `server/routes/edu-hoc-phi.ts`, `server/routes/edu-actions.ts`, `server/routes/edu-crm-backup.ts`.
   - Kiểm thử unit/route trong `tests/server/edu-audit.test.ts`.

3. **Cấu hình Table Views (`@nocobase/app-plugin-table-views`) cho Học viên & Học phí (Phase 2)**:
   - Đồng bộ nâng cấp `client/components/data-table/{index.ts,data-table.tsx,conditions.tsx}`, khóa i18n `dataTable.*` trong `client/locales/system/{en-US.ts,zh-CN.ts}`, và test fixture `tests/fixtures/data-table-baseline.ts`, `tests/client/data-table*.test.tsx` từ bản mẫu `2.0.0-beta.11`.
   - Đăng ký plugin `table-views` (`pnpm nocobase plugin register table-views`), chạy migration của plugin (`pnpm nocobase db apply`), và đăng ký `registerTableViewPermissions` trong `EduAuthorizationProvider` (hoặc provider riêng) không làm thay đổi 5 permission sets đã seed sẵn ngoài quyền hợp lệ.
   - Khai báo nguồn bảng (`defineTableSource`) và route phân trang/lọc/sắp xếp theo chính sách dữ liệu NocoEdu (`policiesOf`):
     - `edu.hocVien` (`GET /api/hocVien/bang`) — hỗ trợ lọc theo mã, họ tên, cơ sở, lớp, cấp độ, trạng thái, sắp xếp, tìm kiếm nhanh & xuất CSV.
     - `edu.thanhToan` (`GET /api/thanhToan/bang`) — sổ thu chi (CashBook) trên trang Học phí hỗ trợ lọc theo tháng/hình thức/nguồn/ngày thu/số tiền, sắp xếp, xuất CSV & tùy chỉnh cột/view cá nhân và default view cho mọi người.
   - Nâng cấp `client/pages/edu/hoc-vien.tsx` (chế độ bảng) và tab **Sổ thu chi** trong `client/pages/edu/hoc-phi.tsx` dùng `useTableViews` + `DataTable`, giữ nguyên toàn bộ thao tác nghiệp vụ hiện hữu (chế độ lưới thẻ học viên, tab thu ngân, tab cần thu, VietQR, phiếu báo, nhập/xuất CSV).
   - Bổ sung i18n đầy đủ (`vi-VN`, `en-US`, `zh-CN`) và kiểm thử `tests/client/data-table*.test.tsx`, `tests/client/edu-hoc-vien.test.tsx`, `tests/client/edu-hoc-phi.test.tsx`, `tests/server/edu-table-views.test.ts`.

4. **Thiết lập AI Agent (`@nocobase/app-plugin-agents`) — Tra cứu & Tổng hợp báo cáo (Phase 3)**:
   - Tạo `server/providers/edu-agent.ts` đăng ký với `agentsToken.onlineAgent.configurator`:
     - Nhóm tool **chỉ đọc** (read-only), dùng `OnlineAgentToolContext.authorization` kết hợp `policiesOf` / `policyOf` của NocoEdu để giới hạn đúng phạm vi cơ sở / lớp / học viên / tài chính mà người dùng hiện tại được xem:
       - `edu_tim_hoc_vien`: tìm học viên, lớp, số buổi còn lại, tình trạng đóng phí (ẩn số liệu phí nếu caller không có quyền `edu.thanhToan` / `edu.soDu`).
       - `edu_tra_cuu_lop`: danh sách lớp, cơ sở, lịch học, sĩ số.
       - `edu_diem_danh_gan_day`: tổng hợp điểm danh gần đây theo lớp hoặc học viên.
       - `edu_tuyen_sinh_han`: danh sách liên hệ tuyển sinh đang chăm sóc / đến hạn.
       - `edu_bao_cao_tong_hop`: chạy báo cáo tổng hợp (`siSo`, `chuyenCan`, `sapHetBuoi`, `soDuAm`, `thieuDongY`, `nghiDai`, `doanhThu`, `loHongKienThuc`) với cùng kiểm tra quyền của `/baoCao/:loai`.
     - Đăng ký scope `edu-tro-ly` và hướng dẫn mặc định (`registerOnlineAgentGlobalScope`) hướng dẫn trợ lý trả lời tiếng Việt, chỉ dùng dữ liệu từ tool được cấp quyền, không tự suy diễn số liệu.
   - Kiểm thử phân quyền & output JSON an toàn trong `tests/server/edu-agent.test.ts`.

5. **Bật Web Push nhắc việc (`@nocobase/app-plugin-notification-web-push` + `scheduler`) (Phase 4)**:
   - Đăng ký plugin `notification-web-push` (`pnpm nocobase plugin register notification-web-push`), chạy migration, nối `push: pushConfig` vào `server/config/index.ts`, và gọi `unsubscribeDevice` khi người dùng đăng xuất trong `client/layouts/components/user-menu.tsx`.
   - Tạo `server/edu/reminders.ts` + `server/providers/edu-reminders.ts`:
     - Đăng ký 2 loại thông báo với `notificationTemplateRegistryToken` (`channels: { 'in-app': 'required', 'web-push': 'on' }`, đa ngôn ngữ `vi-VN`, `en-US`, `zh-CN`):
       1. `edu.admissions-due`: **Nhắc việc tuyển sinh đến hạn** (`eduLienHe` có `ngayNhac <= hôm nay` và `trangThai` thuộc `['moi', 'dang_cham_soc']`).
       2. `edu.tuition-collection-due`: **Danh sách học phí cần thu** (`eduHocVien` đạt điều kiện `needsCollection`).
     - Xác định người nhận theo đúng phạm vi NocoEdu (chỉ quản lý cơ sở `eduCoSoQuanLy` của `coSoId` liên quan và người dùng giữ permission set `edu_quan_tri`, tuyệt đối không gửi `*`), dùng `idempotencyKey` theo ngày để chống gửi trùng khi job chạy lại.
     - Đăng ký target `app.edu-reminders` và lịch cron hàng ngày (`Asia/Ho_Chi_Minh`) qua `schedulerServiceToken`, đồng bộ qua `pnpm nocobase scheduler sync --json`.
   - Kiểm thử lọc bản ghi đến hạn, phân quyền người nhận, idempotency và gửi `notify()` trong `tests/server/edu-reminders.test.ts`.

## Kiến trúc thực thi & Kiểm chứng thực tế

- **Phase 0 (`config.yml` & DB):**
  - Đã chuyển `realtime.adapter: inMemory` thành `realtime: { broker: { adapter: inMemory } }`, bật `audit` (`logs/audit.jsonl`, `autoDetect: true`, `captureBody: false`), thêm `push` (khóa VAPID P-256) và kênh `notification.channels.webPush: { type: 'web-push' }` trong `config.yml`.
  - Đã chạy `pnpm nocobase config check`, `pnpm nocobase db repair --force --json`, `pnpm nocobase db apply --json` (áp dụng migration `table-views` và `202610240051_web_push_subscriptions`), và `pnpm nocobase scheduler sync --json`.
- **Phase 1 (`@nocobase/audit`):**
  - Bổ sung cấu hình che PII (`soDienThoai`, `zalo`, `ngaySinh`, `password`, `token`, `secret`, `key`) trong `server/config/index.ts`.
  - Gắn `describeAudit(...)` cho các endpoint ghi/xuất/nhập nhạy cảm trong `server/routes/edu-hoc-phi.ts`, `server/routes/edu-actions.ts`, `server/routes/edu-crm-backup.ts`.
- **Phase 2 (`@nocobase/app-plugin-table-views`):**
  - Cập nhật `client/components/data-table/*` (bao gồm `conditions.tsx`), khóa i18n `dataTable.*` (`en-US`, `zh-CN`, `vi-VN`), fixture `tests/fixtures/data-table-baseline.ts` và đăng ký plugin `table-views`.
  - Khai báo `hocVienTableSource` và `thanhToanTableSource` trong `shared/edu-table-sources.ts`, đăng ký qua `server/providers/edu-table-views.ts` (`registerTableViewPermissions` + `operationTableViewAccess`), mở endpoint `GET /api/hocVien/bang` và `GET /api/thanhToan/bang` trong `server/routes/edu-table-views.ts`, và tích hợp `useTableViews` + `DataTable` vào `client/pages/edu/hoc-vien.tsx` và tab Sổ quỹ của `client/pages/edu/hoc-phi.tsx`.
- **Phase 3 (`@nocobase/app-plugin-agents`):**
  - Trích `generateEduReport` vào `server/edu/bao-cao.ts` và đăng ký 5 tool chỉ đọc (`edu_tim_hoc_vien`, `edu_tra_cuu_lop`, `edu_tuyen_sinh_han`, `edu_can_thu_hoc_phi`, `edu_bao_cao_tong_hop`) cùng scope `edu-tro-ly` và global instructions qua `server/providers/edu-agent.ts`.
- **Phase 4 (`@nocobase/app-plugin-notification-web-push` + `scheduler`):**
  - Đăng ký `notification-web-push`, gắn `pushConfig` vào `server/config/index.ts`, gọi `unsubscribeDevice` khi đăng xuất trong `client/layouts/components/user-menu.tsx`.
  - Đăng ký 2 notification kinds (`edu.admissions-due`, `edu.tuition-collection-due` với `in-app: required`, `web-push: on`) và lịch chạy hằng ngày `08:00` & `08:30` (`Asia/Ho_Chi_Minh`) qua `server/edu/reminders.ts` và `server/providers/edu-reminders.ts`.
- **Phase 5 (Kiểm định & Đồng bộ GitHub):**
  - `pnpm lint` (scoped & root `oxlint --type-aware --deny-warnings`), `pnpm check:packages`, `pnpm typecheck`, `verify-server-deps.mjs` (34/34 server dependencies), và 22 file kiểm thử (`107` tests gồm `edu-audit`, `edu-table-views`, `edu-agent`, `edu-reminders`, `edu-bao-cao`, `edu-permission-sets`, `authorization-assignment-safety`, `data-table*`, `edu-hoc-vien`, `edu-hoc-phi`, `edu-mcp`, `mcp-server-settings`, cùng các test `tests/project/`).
