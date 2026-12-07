# Kế hoạch Nâng cấp Template NocoBase 3 lên 2.0.0-beta.11

- **Ngày lập:** 07/12/2026
- **Registry:** `https://registry.npmjs.org` (public release)
- **Channel:** `latest` (tương ứng `beta` = `2.0.0-beta.11`)
- **Template Package:** `@nocobase/app-template-default`
- **Phiên bản hiện tại (BASE):** `1.0.0-beta.97` (`sha512-lcf8X3Bo3ndzpo8IRBW3xljc0LvZ1ipkpULl6Xqg7zFa2ELQy19grqGk+CuQpJdpv2qVsy2az13GYC9PjSq07Q==`)
- **Phiên bản mục tiêu (TARGET):** `2.0.0-beta.11` (`sha512-9Uh8/+Lks8Sr0heRlkWAiqo7QCLR+AOdjEKlW1lXAHh9KUTDZgTlyHOaT+67PILEziizZGOvTE1SULSVvVc5Ig==`)
- **Target Guidance Package:** `@nocobase/app-skills@0.1.0-beta.80` (`sha512-5PzNHTNRGLScZmd0ZbCziTtCBMeH5An0xHtikkFS8o+JttXenvwfY9kQ8IX90kyvhoq0NYl1Wp/hz/skwewn2w==`)
- **Git Checkpoint (`main`):** `f330770cf728b82aa8bc6208d9aceb875f79b3cf`
- **Git Branch nâng cấp:** `template-upgrade-2.0.0-beta.11`
- **Remote GitHub:** `https://github.com/covuaduongsinh/nocoedu.git`

---

## 1. Mục tiêu và Nguyên tắc

### 1.1. Mục tiêu

- Nâng cấp NocoBase Core / App Template từ `1.0.0-beta.97` lên `2.0.0-beta.11` theo quy trình 3 chiều (BASE → TARGET → PROJECT) của `nocobase-app-upgrade` phiên bản target (`@nocobase/app-skills@0.1.0-beta.80`).
- Cập nhật các thay đổi lớn trong bản `2.0.0-beta.11`:
  - **System Settings & Personal Settings mới:**
    - Chuyển sang `defineSystemSettingsRoutes()` và các nhóm danh mục dựng sẵn (`SYSTEM_SETTINGS_CATEGORIES`: `account`, `automation`, `messages`, `ai`, `data`, `system`, `other`), có nút Back và Settings menu theo danh mục.
    - Thêm **Personal Settings** (`/me`, trang Language & appearance, mục đầu tiên trong account menu).
    - **Users** (`@nocobase/app-plugin-users`), **Roles & Permissions** (`@nocobase/app-plugin-authorization`), **Inbox & Notification settings** (`@nocobase/app-plugin-notification-in-app`, `@nocobase/app-plugin-notification`) nay do plugin cung cấp trực tiếp — loại bỏ các bản copy cũ chưa sửa đổi trong template để tránh trùng route.
    - Thêm **Workflow management** (`/settings/workflows`) và **Header actions** đăng ký tập trung (`client/header-actions.ts`).
  - **Agents, Message Broker & Audit:**
    - Kích hoạt `@nocobase/app-plugin-agents`, `@nocobase/app-plugin-message-broker`, `@nocobase/audit`, `server/config/agents.ts`, `server/config/message-broker.ts`, `server/providers/cli-action-gate.ts`, `server/providers/conversation-sharing.ts`.
  - **Tooling & TypeScript 7 + Oxlint:**
    - Chuyển linter từ `eslint` (`eslint.config.js`) sang `oxlint` + `oxlint-tsgolint` (`oxlint.config.ts`).
    - Nâng `typescript` lên `^7.0.2`, cập nhật `scripts/build.mjs`, `tsconfig*.json`, `Dockerfile` (bổ sung client tools cho `nocobase backup`).
  - **Preinstalled plugins & Database drivers:**
    - Thêm các plugin cài sẵn trong `devDependencies` (`@nocobase/app-plugin-table-views`, `@nocobase/app-plugin-notification-web-push`, `@nocobase/app-plugin-verification`, `@nocobase/app-plugin-knowledge`, `@nocobase/agent-runner`, `@nocobase/app-cli-client`, `@nocobase/markdown-mermaid`, các DB drivers chưa dùng).
    - **Tuân thủ `table-settings-upgrade.md`:** chỉ thêm `@nocobase/app-plugin-table-views` vào `devDependencies`, KHÔNG đăng ký plugin và KHÔNG merge các extension point của `DataTable` (`conditions.tsx`, thay đổi `data-table.tsx`/`index.ts`, key `dataTable.*` mới và test `data-table*.test.tsx` tương ứng).
    - **Tuân thủ `preinstalled-plugins-and-database-drivers`:** giữ cả `@nocobase/db-sqlite` (môi trường local/test) và `@nocobase/db-postgres` (môi trường production) trong `dependencies`.
- Bảo toàn 100% tính năng nghiệp vụ NocoEdu, bộ giao diện thương hiệu (font Roboto, màu navy `#2b3990`, gold `#f5a623`, `@media print`), mục **Khoá tích hợp** (`/khoa-tich-hop`) trong account menu, trang **Sao lưu** (`/settings/sao-luu`, quyền `edu.heThong`), và toàn bộ migrations/seeds/dữ liệu.
- Lưu quy ước đặt kế hoạch tại `/docs/plans` vào `.agents/rules/plans.md` và liên kết trong `AGENTS.md`.
- Đồng bộ sạch lên nhánh `main` ở local và đẩy lên GitHub.

### 1.2. Đánh giá ảnh hưởng & Gói bị gỡ/chuyển

- `@nocobase/app-plugin-knowledge`: chuyển từ `dependencies` sang `devDependencies` (preinstalled, chưa đăng ký ở `client/plugins.ts` và `server/plugins.ts`; 0 tham chiếu trong mã nguồn NocoEdu).
- `@nocobase/db-sqlite`: TARGET chuyển sang `devDependencies`, nhưng NocoEdu **giữ trong `dependencies`** cùng `@nocobase/db-postgres` vì dùng SQLite cho dev/test và PostgreSQL cho production.
- `eslint` & `eslint.config.js`: thay bằng `oxlint` + `oxlint-tsgolint` + `oxlint.config.ts`. Kiểm tra 1 comment `eslint-disable-next-line` tại `client/pages/edu/hoc-vien-chi-tiet/phieu-bao/image.ts`.
- 58 file template bị gỡ bỏ: toàn bộ 58 file đều **nguyên bản theo BASE (UNTOUCHED)** và không có file nghiệp vụ NocoEdu nào import trực tiếp.

---

## 2. Phân loại Thay đổi 3 chiều (BASE `1.0.0-beta.97` → TARGET `2.0.0-beta.11`)

### 2.1. File thêm mới từ TARGET (38 file áp dụng, 2 file bỏ qua theo `table-settings-upgrade.md`)

- **Áp dụng (38 file):**
  - Shell, Personal settings & Settings redirects: `client/header-actions.ts`, `client/layouts/components/personal-settings-identity.tsx`, `client/layouts/components/settings-back.tsx`, `client/layouts/components/use-locale-change.ts`, `client/lib/settings-redirects.ts`, `client/pages/me/appearance.tsx`, `client/pages/me/personal-settings-home.tsx`, `client/pages/me/routes.ts`, `client/routing/personal-settings-dialog.tsx`, `client/routing/settings-redirect.tsx`, `client/routing/settings-shell.ts`.
  - Home, Permissions & Workflows: `client/pages/home/capabilities.ts`, `client/pages/home/prompt-dialog.tsx`, `client/pages/settings/permission-catalog.ts`, `client/pages/settings/workflows/definitions.tsx`, `client/pages/settings/workflows/executions.tsx`, `client/pages/settings/workflows/routes.ts`.
  - Build/Lint & Server: `oxlint.config.ts`, `scripts/build.mjs`, `server/config/agents.ts`, `server/config/message-broker.ts`, `server/providers/cli-action-gate.ts`, `server/providers/conversation-sharing.ts`.
  - Tests & Helpers: `tests/client/authentication-settings-navigation.test.ts`, `tests/client/data-rules-address.test.tsx`, `tests/client/header-actions.test.tsx`, `tests/client/personal-appearance.test.tsx`, `tests/client/personal-settings-navigation.test.ts`, `tests/client/settings-draft-guard.test.tsx`, `tests/fixtures/navigation-badges.html`, `tests/fixtures/navigation-badges.tsx`, `tests/helpers/plugin-routes.ts`, `tests/playwright/navigation-badges.test.ts`, `tests/project/runtime-modules.test.ts`, `tests/server/authorization-rule-audit.test.ts`, `tests/server/cli-actions.test.ts`, `tests/server/message-broker.test.ts`, `tests/server/repository-audit.test.ts`.
- **Bỏ qua (2 file, theo `table-settings-upgrade.md`):**
  - `client/components/data-table/conditions.tsx`
  - `tests/fixtures/data-table-baseline.ts`

### 2.2. File gỡ bỏ từ TARGET (58 file — toàn bộ UNTOUCHED)

- Inbox & Notification template copies (chuyển về plugin): `client/extensions/nocobase-inbox/*` (13 file), `client/pages/inbox.tsx`, `client/pages/settings/notification-routes.ts`, `client/pages/settings/notification-templates.tsx`, `server/providers/notification-management.ts`, `tests/client/inbox.test.tsx`, `tests/client/notification-template-address.test.tsx`, `tests/server/notification-templates.test.ts`.
- Users & Permission copies (chuyển về plugin): `client/components/default-access-editor.tsx`, `client/components/permission-editor.tsx`, `client/components/permission-filter.tsx`, `client/pages/settings/{default-access*,page-permissions.ts,permission-filters.tsx,permission-management-page.tsx,permissions-model.ts,role-form.tsx,roles.tsx,routes.ts,user-detail.tsx,user-form.tsx,users.tsx}` và 17 file test/fixture tương ứng.
- Config & Linter cũ: `eslint.config.js`, `server/config/foundation.ts`, `server/config/knowledge.ts`.

### 2.3. File UNTOUCHED bởi người dùng (78 file — 74 cập nhật trực tiếp, 4 giữ nguyên theo `table-settings-upgrade.md`)

- **Giữ nguyên (4 file theo `table-settings-upgrade.md`):**
  - `client/components/data-table/data-table.tsx`
  - `client/components/data-table/index.ts`
  - `tests/client/data-table.test.tsx`
  - `tests/client/data-table-cards.test.tsx`
- **Cập nhật có chọn lọc (2 file locale):**
  - `client/locales/system/en-US.ts` và `client/locales/system/zh-CN.ts`: cập nhật theo TARGET nhưng không thêm nhóm key `dataTable` mới của `table-views` (giữ khớp `table-settings-upgrade.md`).
- **Cập nhật trực tiếp theo TARGET (72 file còn lại):** bao gồm `client/plugins.ts`, `server/plugins.ts`, `cli/plugins.ts`, `Dockerfile`, `README.MD`, `tsconfig*.json`, `client/layouts/*`, `client/routing/*`, `client/pages/home/*`, `client/pages/settings/{database-explorer/*,permission-workspace.ts,settings-home.tsx,shell-routes.ts}`, `server/app.ts`, `server/config/*`, `.agents/rules/{build-and-deploy,components,notification-templates,workspace}.md`, và các file test core.

### 2.4. File BOTH CHANGED cần 3-Way Merge (16 file + 1 file nghiệp vụ cần cập nhật)

1. `package.json`: Cập nhật deps/devDeps/scripts/files theo TARGET; giữ `name`, `displayName`, `version`, `packageManager`, giữ cả `@nocobase/db-sqlite` và `@nocobase/db-postgres` trong `dependencies`; giữ `defaultTemplateVersion: "1.0.0-beta.97"` cho tới khi mọi kiểm tra đạt.
2. `client/routes.ts`: Giữ toàn bộ routes NocoEdu + `/khoa-tich-hop` + `eduSettingsRoutes`; gỡ `inbox` (plugin sở hữu), `systemSettingsRoutes` và `includeNotificationTemplateRoutes`; thêm `personalSettingsRoutes`, `workflowSettingsRoutes`.
3. `client/pages/settings/edu-routes.ts` _(file nghiệp vụ NocoEdu)_: Chuyển từ `defineAppRoutes` + `parent: 'settingsSystem'` sang `defineSystemSettingsRoutes` + `parent: SYSTEM_SETTINGS_CATEGORIES.system`, giữ nguyên `name: 'edu-sao-luu'`, `path: '/sao-luu'`, `authz: edu.heThong`.
4. `client/runtime.ts`: Giữ `packageName: 'nocoedu'`, thêm `headerActions` và `headerActionOverrides`.
5. `client/pages/settings/page-permission-titles.ts`: Đổi import `PagePermissionTitles` sang `@nocobase/app-plugin-authorization/client/settings`, gỡ `notificationTemplate`, giữ `'edu-phuHuynh': 'edu.nav.phuHuynh'`.
6. `client/layouts/components/user-menu.tsx`: Đặt `Personal settings` ở vị trí đầu tiên (theo TARGET), giữ mục `Khoá tích hợp` (`/khoa-tich-hop`) ngay phía dưới.
7. `client/styles.css`: Gộp các rule padding mới cho `.app-navigation` của TARGET và giữ nguyên block `@media print` cho `[data-print-sheet]` của NocoEdu.
8. `client/theme/themes/compact.css` & `client/theme/themes/default.css`: Bảo toàn 100% tùy biến màu/font của NocoEdu, bổ sung token `--app-content-max-width: 1440px`.
9. `config.example.yml`: Gộp toàn bộ bổ sung mới của TARGET (`audit`, `client.personalSettings`, `notification.sms`, `backup`, `mail`), giữ ghi chú NocoEdu PostgreSQL.
10. `server/providers/index.ts`: Thay `NotificationManagementProvider` bằng `ConversationSharingProvider` và `CliActionGateProvider`, giữ toàn bộ 4 provider NocoEdu (`EduAuthorizationProvider`, `EduSampleDataProvider`, `EduLarkMappingProvider`, `EduNhomMacDinhProvider`).
11. `AGENTS.md`: Cập nhật theo TARGET, giữ liên kết tới `.agents/rules/edu.md` và thêm `.agents/rules/plans.md` (<= 32 KB).
12. `.agents/rules/shell.md`: Cập nhật mô tả Personal settings, header actions và Plugins page, giữ ghi chú `/khoa-tich-hop` trong Account menu.
13. `tests/client/client-routes.test.ts`: Cập nhật theo cấu trúc route mới (dùng `tests/helpers/plugin-routes.ts` + plugin-owned routes), giữ kiểm tra toàn bộ routes NocoEdu và `edu-sao-luu`.
14. `tests/client/foundation-integration.test.ts`: Cập nhật theo cấu trúc Settings/Plugins mới của TARGET, giữ kiểm tra `edu-sao-luu`.
15. `tests/client/settings-navigation.test.ts`: Cập nhật sang built-in categories (`systemSettings.*`), giữ kiểm tra sidebar 6 nhóm NocoEdu và `edu-sao-luu`.
16. `tests/client/user-menu.test.tsx`: Gộp cả 2 test: `Personal settings` là mục đầu tiên VÀ mục `Integration keys` mở `/khoa-tich-hop`.

---

## 3. Các bước Triển khai & Kiểm thử

- [x] **Bước 1:** Ghi nhận checkpoint (`f330770`), tạo nhánh `template-upgrade-2.0.0-beta.11`, tải và kiểm chứng integrity các tarball BASE, TARGET và `@nocobase/app-skills@0.1.0-beta.80`.
- [x] **Bước 2:** Phân tích 3 chiều và lập kế hoạch lưu tại `docs/plans/2026-12-07-ke-hoach-upgrade-nocobase-template-2.0.0-beta.11.md`; tạo quy tắc `.agents/rules/plans.md`.
- [x] **Bước 3:** Áp dụng thêm 38 file mới, gỡ 58 file template cũ, cập nhật 74 file untouched (giữ nguyên DataTable theo `table-settings-upgrade.md`).
- [x] **Bước 4:** Thực hiện 3-way merge cho 16 file thay đổi ở cả hai phía + cập nhật `client/pages/settings/edu-routes.ts` và sửa 30 lỗi lint strict của Oxlint (1 dòng tại `client/pages/edu/kit.ts` và 29 biểu thức optional chaining trong 5 file test server).
- [x] **Bước 5:** Chạy `pnpm install`, `pnpm dedupe`, `pnpm nocobase skills sync` (với Node `v24.14.0`), `pnpm nocobase plugin inspect table-views` (khớp, chưa đăng ký), `pnpm nocobase config check --no-connect` (phát hiện lưu ý `realtime.adapter` → `realtime.broker.adapter` ở file `config.yml` cục bộ).
- [x] **Bước 6:** Kiểm thử chất lượng đạt:
  - `pnpm check:packages`: passed
  - `pnpm lint` (`oxlint --type-aware --deny-warnings`): **0 warnings, 0 errors** trên 663 file
  - `pnpm typecheck` (`tsc -b` TypeScript 7): passed
  - Tests client/server/project trọng điểm: `client-routes`, `settings-navigation`, `foundation-integration`, `user-menu`, `page-permission-titles`, `app-locale-coverage`, `authentication-settings-navigation`, `header-actions`, `personal-appearance`, `personal-settings-navigation`, `settings-draft-guard`, `edu-sao-luu`, `edu-home`, `khoa-tich-hop`, `data-table`, `data-table-cards`, `theme-tokens`, `database-explorer`, `agents-md`, `config-example`, `plugin-commands`, `runtime-modules`, `internal-packages`, `authorization-assignment-safety`, `app-server` (28/28), `cli-actions`, `message-broker`, `repository-audit`, `authorization-rule-audit` đều **passed**. _(Ghi chú môi trường Windows: `tests/project/server-imports.test.ts` gặp `spawn pnpm ENOENT` do `execFile('pnpm')` trên Windows và `tests/project/dev-client-watch.test.ts` gặp khóa quyền ghi tạm của esbuild trong `acp-temp`.)_
  - `pnpm build`: **passed** (`dist/client`, `dist/server`, `dist/cli`, `dist/variables.json`, `dist/package.json`); xác nhận `dist/package.json` giữ đủ `@nocobase/db-sqlite` & `@nocobase/db-postgres`, không đưa các plugin cài sẵn (`table-views`, `knowledge`, `notification-web-push`) vào bản production.
- [x] **Bước 7:** Cập nhật `nocobase.defaultTemplateVersion` thành `"2.0.0-beta.11"`, kiểm tra format và kiểm tra cuối cùng.
- [x] **Bước 8:** Commit trên nhánh nâng cấp, merge vào `main`, đẩy lên `origin/main` trên GitHub và dọn nhánh tạm.

---

## 3.1. Hành động thủ công cần lưu ý cho môi trường chạy thực tế (`config.yml` & Node.js)

1. **Cập nhật `config.yml` (local & VPS production):**
   - `pnpm nocobase config check --no-connect` báo lỗi cấu hình cũ: `realtime.adapter` cần chuyển sang `realtime.broker.adapter` (ví dụ `realtime: { broker: { adapter: inMemory } }`, xem `config.example.yml`). File `config.yml` được gitignore và chứa secrets nên không tự động ghi đè.
   - Kiểm tra thêm cảnh báo `auth.emailAndPassword.autoSignIn` nếu có bật đăng ký công khai.
2. **Phiên bản Node.js trên máy local:**
   - NocoBase 3 (`2.0.0-beta.11`) yêu cầu **Node.js >= 24.0.0**. Trên máy local hiện có sẵn Node `24.14.0` tại `%LOCALAPPDATA%\pnpm\nodejs\24.14.0`, cần kích hoạt Node 24 làm mặc định (ví dụ qua `fnm`) khi chạy `pnpm dev` / `pnpm build`.
3. **Kiểm tra Database trước khi khởi chạy dữ liệu thật:**
   - Sau khi sửa `realtime.broker.adapter` trong `config.yml`, chạy `pnpm nocobase db repair --dry-run --json` và `pnpm nocobase db apply --dry-run --json` trên bản sao lưu database trước khi khởi chạy runtime mới.

---

## 4. Phương án Rollback

Nếu có sự cố trong quá trình nâng cấp hoặc vận hành sau nâng cấp:

- **Mã nguồn:** `git checkout main` (quay về checkpoint `f330770cf728b82aa8bc6208d9aceb875f79b3cf`) hoặc `git revert -m 1 <merge-commit>` sau khi đã merge vào `main`, sau đó chạy lại `pnpm install && pnpm nocobase skills sync`.
- **Cơ sở dữ liệu:** Không có migration mới do NocoEdu thêm; trước khi chạy trên dữ liệu thật cần kiểm tra `db repair --dry-run --json` và `db apply --dry-run --json` và sao lưu database trước khi khởi chạy runtime mới.
