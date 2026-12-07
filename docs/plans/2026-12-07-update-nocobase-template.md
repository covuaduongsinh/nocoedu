# Kế hoạch nâng cấp template NocoBase 3 lên 2.0.0-beta.11

- **Ngày lập:** 07/12/2026
- **Template:** `@nocobase/app-template-default` (dist-tag `latest`)
- **Phiên bản:** `1.0.0-beta.97` (BASE) → `2.0.0-beta.11` (TARGET)
- **Guidance:** `@nocobase/app-skills@0.1.0-beta.80`
- **Nhánh:** `covuaduongsinh/chore-upgrade-nocobase-template`, từ `f330770` trên `main`
- Cách làm theo skill `nocobase-app-upgrade` và kế hoạch `2026-11-18-ke-hoach-upgrade-nocobase-template.md`.

## Chênh lệch chính

- Trang Người dùng, Vai trò và quyền, hộp thư, mẫu thông báo chuyển từ mã của app sang plugin; xoá 58 file bản sao
  (NocoEdu chưa sửa file nào trong số đó).
- Cài đặt hệ thống dùng `defineSystemSettingsRoutes()` và danh mục có sẵn; thêm cài đặt cá nhân (`/me`).
- Đăng ký thêm plugin `agents` và `message-broker`; Foundation đổi cách đăng ký.
- ESLint → oxlint, TypeScript 6 → 7, `pnpm build` chạy qua `scripts/build.mjs`.
- 40 file mới, 78 file template đổi mà NocoEdu chưa sửa (lấy nguyên bản mới), 16 file phải trộn tay.

## File trộn tay

`package.json`, `client/routes.ts`, `client/runtime.ts`, `client/styles.css`, hai file theme, `user-menu.tsx`,
`page-permission-titles.ts`, `server/providers/index.ts`, `config.example.yml`, `AGENTS.md`, `.agents/rules/shell.md`,
4 file test. Ngoài diff template: `client/pages/settings/edu-routes.ts` (chuyển sang API cài đặt mới),
`client/plugins.ts`, `server/plugins.ts`, `cli/plugins.ts`.

## Giữ nguyên

Toàn bộ `server/edu`, `server/routes`, trang `client/pages/edu`, `khoa-tich-hop`, migrations/seeds của NocoEdu,
tên app, màu và font Dương Sinh, `db-postgres` trong `dependencies`. `/khoa-tich-hop` giữ URL và mục trong menu tài
khoản, chưa chuyển sang `/me`.

## Rủi ro

- **DB:** plugin mới/nâng cấp có migration riêng. Trước khi deploy: sao lưu Postgres, chạy
  `db repair --dry-run` và `db apply --dry-run`. Không chạy trên DB thật trong đợt này.
- **Cấu hình:** `config.yml` production có thể cần xem lại theo `config.example.yml`.
- **Quyền:** trang quản trị giờ do plugin cung cấp; cần thử bằng tài khoản thường.
- **Bản beta nhảy major:** cần kiểm tra giao diện trên staging.

## Các bước

1. Áp file template, trộn tay, sửa manifest.
2. `pnpm install`, `pnpm dedupe`, `skills sync` (Node 24, pnpm 11.7.0).
3. `typecheck`, `lint`, `format:check`, `test`, `build`.
4. Đặt `defaultTemplateVersion` = `2.0.0-beta.11` khi đạt, commit, mở PR (không merge).

## Kết quả (07/12/2026, Windows, Node 24.18.0, pnpm 11.7.0)

- `check:packages`, `lint`, `format:check`, `typecheck`, `build` đạt.
- `pnpm test`: 1207/1219 đạt ở lượt đầu. 3 test hỏng do kỳ vọng điều hướng cũ đã sửa và chạy lại đạt. 9 test còn lại
  hỏng do môi trường Windows (`spawn pnpm ENOENT`, `lark-cli` giả là script shell, `internal-packages`); chờ CI Linux.
- Lint mới (oxlint) buộc sửa: `client/pages/edu/kit.ts` và `?.` trước ép kiểu trong vài test server.
- Chưa kiểm: nâng cấp trên DB có dữ liệu, giao diện trên trình duyệt.

## Cập nhật sau khi `main` đổi (07/12/2026)

`main` đã tự nâng cấp lên `2.0.0-beta.11` (`7e3b7f3`) và thêm tính năng mới, xem
`2026-12-07-ke-hoach-upgrade-nocobase-template-2.0.0-beta.11.md`. Khi gộp `main` vào nhánh này, mọi xung đột lấy bản
của `main`. Phần còn lại của nhánh này:

- `package.json`: `lint`/`lint:fix` thêm `--disable-nested-config` để lint ở gốc không nạp cấu hình oxlint của package nội bộ.
- `edu-table-views.ts`, `edu-reminders.ts`: bỏ qua khi runtime không có plugin tương ứng (trước đó app không khởi động được).
- Cập nhật test theo tính năng mới trên `main` (trang MCP server, bảng học viên dùng table views).
