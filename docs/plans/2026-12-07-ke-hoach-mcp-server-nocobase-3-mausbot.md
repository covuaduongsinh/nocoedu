# Kế hoạch xây dựng & triển khai MCP Server hoàn chỉnh cho NocoBase 3 (kết nối OpenMausBot)

Ngày lập: 2026-12-07  
Phạm vi áp dụng: Nền tảng **NocoBase 3** nói chung (đóng gói thành plugin tái sử dụng dưới `packages/`) và tích hợp thực tế cho ứng dụng **NocoEdu** (`D:\code\nocoedu`), tối ưu để kết nối với **OpenMausBot** (`milind-soni/OpenMausBot`).

---

## 1. Bối cảnh & Quyết định kiến trúc

### 1.1. Vì sao không dùng `nocobase/mcp-server-nocobase`

Repo `nocobase/mcp-server-nocobase` chỉ mới ở trạng thái khởi tạo ban đầu (`chore: init`, 12/2024), chưa có trên npm và không phù hợp cho NocoBase 3 + OpenMausBot vì:

- Dùng `@nocobase/sdk` (`^1.4.3`) và `client.resource('swagger').get()` (endpoint kiểu NocoBase 1.x/2.x), không tương thích trực tiếp với NocoBase 3 (REST OpenAPI 3.1 `/api/swagger`, xác thực `x-api-key` qua `@nocobase/app-plugin-api-keys`).
- Tải toàn bộ Swagger spec rồi convert hàng trăm/nghìn endpoint thành MCP tools ngay lúc khởi động (`stdio`), dễ vượt quá **timeout 8 giây** khi OpenMausBot kiểm tra kết nối command server và làm phình danh sách tool trong context của model.

### 1.2. Kiến trúc mục tiêu: 1 Lõi nghiệp vụ — 2 Giao thức kết nối

Để dùng được cho mọi kịch bản (kết nối từ xa qua VPS/Docker lẫn chạy cục bộ qua command) mà không nhân đôi logic phân quyền:

1. **Lõi chính — NocoBase 3 Plugin (`packages/app-plugin-mcp-server`)**:
   - Chạy trực tiếp bên trong runtime Hono của NocoBase 3, cung cấp endpoint **Streamable HTTP** tại `/api/mcp`.
   - Xác thực qua `x-api-key` (`@nocobase/app-plugin-api-keys`) kết hợp `auth.required()`, `authorization.middleware()` và `Repository.withPolicy(policy)` (`@nocobase/authorization`).
   - Hỗ trợ **Extension Token (`mcpServerToken`)** để ứng dụng chủ (như NocoEdu) hoặc các plugin khác đăng ký thêm domain tools mà không sửa lõi plugin.
2. **Cầu nối mỏng tùy chọn — `stdio` Bridge (`packages/mcp-nocobase3-stdio`)**:
   - Chỉ đóng vai trò proxy nhẹ chuyển tiếp JSON-RPC giữa `StdioServerTransport` và endpoint `/api/mcp` của NocoBase 3.
   - Đọc `NOCOBASE_URL` và `NOCOBASE_API_KEY` từ biến môi trường (`env`), khởi động dưới 1 giây (đáp ứng dễ dàng giới hạn 8 giây của OpenMausBot).

### 1.3. Khuyến nghị chế độ kết nối với OpenMausBot

Theo thiết kế của OpenMausBot (`docs/custom-mcp-servers.md`):

- **Chế độ ưu tiên — URL (`type: "http"`, Streamable HTTP)**: OpenMausBot giữ nguyên payload trả về từ URL server (không bị cắt bởi `OMB_MCP_RESULT_BUDGET`), không cần cài source/Node riêng trên máy client khi NocoBase chạy trên VPS/Docker, cấu hình header `x-api-key` write-only trong UI.
- **Chế độ dự phòng — Command (`stdio` bridge)**: Dùng khi phát triển local hoặc môi trường bắt buộc `stdio`. OpenMausBot tự áp dụng `OMB_MCP_RESULT_BUDGET` (mặc định 8.000 ký tự) + JMESPath `query_result` shaping, nên mọi tool trả danh sách đều phải phân trang gọn.

---

## 2. Thiết kế Bộ Tool, Bảo mật & Tương thích NocoBase 3

### 2.1. Danh sách MCP Tools chuẩn cho NocoBase 3

Thay vì sinh tool bừa bãi từ toàn bộ Swagger, thiết kế **9 generic tools** rõ ràng + cơ chế **domain tools** mở rộng:

| Nhóm              | Tên tool                 | Loại       | Mô tả & Cơ chế thực thi                                                                                                                                                               |
| :---------------- | :----------------------- | :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Schema**        | `nb_list_collections`    | Read       | Liệt kê danh sách collections mà user của `x-api-key` được phép xem (lọc qua `authz.database` + `databaseManagerToken`).                                                              |
| **Schema**        | `nb_describe_collection` | Read       | Trả về cấu trúc fields, kiểu dữ liệu, enum, quan hệ, ràng buộc của 1 collection (ẩn các field bị policy cấm đọc).                                                                     |
| **Data (Read)**   | `nb_query_records`       | Read       | Truy vấn bản ghi qua `database.repository(name).withPolicy(policy)`, hỗ trợ `filter`, `sort`, `fields`, `appends`, `page`, `pageSize` (mặc định 20, tối đa 50).                       |
| **Data (Read)**   | `nb_get_record`          | Read       | Đọc chi tiết 1 bản ghi theo `id` (string để bảo toàn Snowflake ID) qua `withPolicy(policy)`.                                                                                          |
| **Data (Write)**  | `nb_create_record`       | Write      | Tạo mới 1 bản ghi qua `withPolicy(policy)` trong transaction; tự sinh hoặc nhận `idempotencyKey` tương thích `SubmissionProvider`; hỗ trợ `dryRun`.                                   |
| **Data (Write)**  | `nb_update_record`       | Write      | Cập nhật bản ghi theo `id` qua `withPolicy(policy)` + `idempotencyKey` + `dryRun`.                                                                                                    |
| **Data (Write)**  | `nb_delete_record`       | Write      | Xóa bản ghi theo `id` qua `withPolicy(policy)` + `idempotencyKey`; mặc định khóa nếu chưa bật cờ `allowDelete`.                                                                       |
| **API Discovery** | `nb_list_api_endpoints`  | Read       | Đọc có lọc & phân trang từ OpenAPI `/api/swagger` (cache trong bộ nhớ, lọc theo `tag`, `method`, `pathPrefix`) để không tràn context.                                                 |
| **API Call**      | `nb_call_api`            | Read/Write | Gọi endpoint REST `/api/...` nằm trong **allowlist** (chặn tuyệt đối `/api/auth/*`, `/api/apiKeys/*`, `/api/systemApiKeys/*`, `/api/users/*` nhạy cảm), chuyển tiếp danh tính caller. |

### 2.2. Tích hợp Domain Tools cho NocoEdu (qua `mcpServerToken`)

Tái sử dụng trực tiếp lõi truy vấn & che PII từ `server/providers/edu-agent.ts` (không nhân đôi code bằng cách tách helper dùng chung cho cả `OnlineAgent` nội bộ và MCP Server):

- `edu_tim_hoc_vien`
- `edu_tra_cuu_lop`
- `edu_tuyen_sinh_han`
- `edu_can_thu_hoc_phi`
- `edu_bao_cao_tong_hop`

Mỗi tool vẫn chạy qua `policiesForAuthz` và `maskPhone` theo đúng quyền cơ sở / lớp / tài chính gắn với tài khoản sở hữu `x-api-key`.

### 2.3. Bảo mật, Phân quyền & Audit

1. **Xác thực & Chặn leo thang phiên**:
   - Dùng `auth.required()` với header `x-api-key` từ `@nocobase/app-plugin-api-keys`.
   - Giữ nguyên cơ chế `refuseApiKeySessionLeaks` trong `server/config/auth.ts` (`PATHS_REFUSED_TO_API_KEYS` chặn `/list-sessions`).
   - Khuyến nghị tạo **Scoped API Key** (gắn `permissions` format 2 tối thiểu cho bot, thay vì key toàn quyền admin).
2. **Quyền dùng MCP riêng (`mcp.server`)**:
   - Đăng ký capability/settings permission trong `@nocobase/app-plugin-authorization` để chỉ những vai trò/tài khoản được cấp quyền mới gọi được `/api/mcp`, tránh mọi user có API key đều mặc định mở được MCP.
   - Bổ sung công tắc cấu hình chế độ **Read-only** vs **Allow mutations** ở cấp server/plugin.
3. **Tương thích OpenMausBot Permission Cards**:
   - OpenMausBot mặc định hiển thị thẻ xác nhận **Allow / Deny** cho custom MCP servers khi bot gọi tool. Đặt tên tool rõ nghĩa (`nb_create_record`, `nb_delete_record`...), mô tả ngắn gọn tác động ghi/xóa trong `description` để người vận hành duyệt chính xác trên giao diện OpenMausBot.
   - Tên MCP server trong OpenMausBot đặt là `nocoedu` hoặc `nocobase-app` (tránh các tên dành riêng của OpenMausBot như `computer`, `agents`, `browser`, `data`, `phone`, `composio`, `dweb`, `ogb`).
4. **Audit Logging (`@nocobase/audit`)**:
   - Ghi nhận mọi `tools/call` (đặc biệt write tools và `nb_call_api`) kèm `requestId`, `userId`, `toolName`, `collection`, `status`, `durationMs` và áp dụng quy tắc redact PII (`soDienThoai`, `zalo`, `ngaySinh`, `password`, `token`, `secret`, `key`).
5. **Chế độ Transport Stateless/Session trên Streamable HTTP**:
   - Triển khai Streamable HTTP theo mode **stateless per-request** (hoặc session cache có fallback sạch) bằng `@modelcontextprotocol/sdk` trên Web Standard `Request`/`Response` của Hono, giúp chạy ổn định sau reverse proxy (Nginx / Traefik / Cloudflare / Dokploy) và multi-worker mà không lỗi mất session memory.

---

## 3. Lộ trình triển khai theo từng Phase

### Phase 0 — Khảo sát kỹ thuật & Khởi tạo Workspace Package

- **Mục tiêu**: Chốt cấu trúc package nội bộ theo quy tắc `.agents/rules/workspace.md` và `.agents/skills/nocobase-app-plugin-development/SKILL.md`.
- **Công việc**:
  1. Kiểm tra tương thích `@modelcontextprotocol/sdk` (phiên bản hỗ trợ `WebStandardStreamableHTTPServerTransport` trên Node `>=24`).
  2. Khởi tạo local plugin `packages/app-plugin-mcp-server` (khai báo `server`, `client`, `cli` nếu cần) trong workspace `packages/*` đã khai báo ở `pnpm-workspace.yaml`.
  3. Thiết lập `tsconfig.json`, `oxlint`, `prettier`, script `check` cho package mới (theo yêu cầu `pnpm check` của workspace).
  4. Tạo sẵn **Scoped API Key** thử nghiệm trong môi trường dev cho tài khoản bot.
- **Tiêu chí hoàn thành**: `pnpm install` sạch lockfile; `pnpm --filter @nocobase/app-plugin-mcp-server check` pass.

### Phase 1 — Core MCP Server & Streamable HTTP Transport (`/api/mcp`)

- **Mục tiêu**: Dựng khung MCP Server chạy được bên trong NocoBase 3 và trả lời handshake MCP chuẩn.
- **Công việc**:
  1. Xây dựng `McpServerService` + `mcpServerToken` quản lý đăng ký tool/resource/prompt động và cấu hình runtime (`readOnly`, `allowedCollections`, `blockedPaths`, `maxPageSize`).
  2. Viết route `/api/mcp` (`POST`, `GET`, `DELETE` theo chuẩn MCP Streamable HTTP):
     - Gắn `auth.required()` + `authorization.middleware()` + kiểm tra quyền sử dụng MCP.
     - Trả JSON-RPC / SSE trực tiếp qua transport của `@modelcontextprotocol/sdk`, không bị bọc nhầm vào `{ data }` hay phá stream bởi error/response wrapper.
     - Bổ sung `describeRoute()` / `apiValidator()` cho các endpoint quản trị phụ trợ (nếu có `/api/mcpServer/...`), tuân thủ quy tắc camelCase của NocoBase 3.
  3. Viết bài test tích hợp dùng `createAppTest()` từ `@nocobase/app-testing/server` kiểm tra:
     - `401` khi thiếu/sai `x-api-key`.
     - `403` khi user không có quyền MCP.
     - `200` với luồng `initialize` → `notifications/initialized` → `tools/list`.
- **Tiêu chí hoàn thành**: Gọi thử `/api/mcp` bằng curl hoặc MCP Inspector với `x-api-key` thực hiện được handshake và liệt kê tools.

### Phase 2 — Triển khai 9 Generic NocoBase 3 Tools (Schema, Policy-bound CRUD, OpenAPI, Audit)

- **Mục tiêu**: Đầy đủ năng lực đọc/ghi dữ liệu và khám phá API an toàn trên mọi app NocoBase 3.
- **Công việc**:
  1. Cài đặt nhóm Schema tools (`nb_list_collections`, `nb_describe_collection`) đọc metadata từ `databaseManagerToken` và lọc theo `authz.database`.
  2. Cài đặt nhóm Data tools (`nb_query_records`, `nb_get_record`, `nb_create_record`, `nb_update_record`, `nb_delete_record`):
     - Chuẩn hóa ID dạng chuỗi (tránh mất chính xác Snowflake ID).
     - Chuyển đổi `filter`/`sort` JSON sang `@nocobase/repository-input` (`buildFilter`, `buildSort`).
     - Bắt buộc qua `database.repository(collection).withPolicy(policy)` và xử lý lỗi chuẩn (`403`, `404`, `409` unique/version conflict, `400` invalid input).
     - Tích hợp `idempotencyKey` cho các thao tác ghi tương thích `SubmissionProvider`.
  3. Cài đặt `nb_list_api_endpoints` (cache OpenAPI 3.1 từ router/swagger nội bộ) và `nb_call_api` (dispatch nội bộ kèm allowlist/denylist nghiêm ngặt).
  4. Tích hợp `@nocobase/audit` để ghi log mọi `tools/call` có redact dữ liệu nhạy cảm.
  5. Viết test đầy đủ:
     - Row-level & field-level policy enforcement (tài khoản bị giới hạn phạm vi không thể đọc/ghi bản ghi ngoài phạm vi).
     - Idempotency replay trên `nb_create_record` / `nb_update_record`.
     - Chặn `nb_call_api` gọi vào `/api/auth/list-sessions`, `/api/apiKeys/*`, `/api/users/*`.
- **Tiêu chí hoàn thành**: Toàn bộ test suite của Phase 2 pass trên cả SQLite/Postgres test fixture.

### Phase 3 — Tích hợp NocoEdu Domain Tools & Giao diện cấu hình System Settings

- **Mục tiêu**: Đưa nghiệp vụ NocoEdu lên MCP và cung cấp màn hình quản trị trong NocoBase 3 System Settings.
- **Công việc**:
  1. Refactor `server/providers/edu-agent.ts` tách phần định nghĩa + logic thực thi 5 tool (`edu_tim_hoc_vien`, `edu_tra_cuu_lop`, `edu_tuyen_sinh_han`, `edu_can_thu_hoc_phi`, `edu_bao_cao_tong_hop`) ra module dùng chung, đăng ký đồng thời vào `agentsToken` và `mcpServerToken`.
  2. Tạo trang quản trị plugin trong **System Settings** (khai báo qua `defineSystemSettingsRoutes()` dưới `/settings`, dùng shadcn/ui + semantic tokens, i18n `vi-VN`, `en-US`, `zh-CN` và các ngôn ngữ plugin yêu cầu):
     - Xem trạng thái MCP endpoint (`/api/mcp`), danh sách tools đang bật.
     - Bật/tắt chế độ Read-only, cho phép `nb_create/update/delete`, allowlist cho `nb_call_api`.
     - Trình tạo nhanh đoạn JSON cấu hình để copy dán thẳng vào OpenMausBot (chỉ chèn placeholder `YOUR_NOCOBASE_API_KEY`, không lưu/hiển thị secret cũ).
  3. Đăng ký `packages/app-plugin-mcp-server` vào `server/plugins.ts`, `client/plugins.ts`, `client/routes.ts` (nếu cần), chạy `pnpm nocobase skills sync` nếu plugin cung cấp Skill.
- **Tiêu chí hoàn thành**: Trang Settings hiển thị tốt trên desktop và mobile; cả `OnlineAgent` nội bộ và MCP endpoint dùng chung logic không trùng lặp.

### Phase 4 — Thin `stdio` Bridge CLI (hỗ trợ OpenMausBot `Run a command`)

- **Mục tiêu**: Hỗ trợ kết nối qua `stdio` cho máy local hoặc các MCP client chỉ nhận command.
- **Công việc**:
  1. Tạo package `packages/mcp-nocobase3-stdio` (hoặc binary export trong `packages/app-plugin-mcp-server`) dùng `StdioServerTransport` + `StreamableHTTPClientTransport` (hoặc HTTP client nhẹ) trỏ tới `NOCOBASE_URL` với header `x-api-key: ${NOCOBASE_API_KEY}`.
  2. Đảm bảo không in bất kỳ log rác nào ra `stdout` (mọi log chẩn đoán đi qua `stderr`), thời gian sẵn sàng handshake < 1s.
  3. Viết test kiểm tra spawn process qua `stdio` kết nối vào test server NocoBase 3 (`createTestApp()`).
- **Tiêu chí hoàn thành**: Binary chạy ổn định với `node dist/stdio.js` và vượt qua kiểm tra timeout 8s của OpenMausBot.

### Phase 5 — Kiểm thử End-to-End với OpenMausBot & Triển khai Production

- **Mục tiêu**: Kết nối thực tế thành công với OpenMausBot ở cả môi trường local và production (sau reverse proxy).
- **Công việc**:
  1. **Cấu hình trên OpenMausBot** (`Plugins → MCP servers → Add server`):
     - **Cách A — Streamable HTTP (Khuyên dùng)**:
       ```json
       {
         "mcpServers": {
           "nocoedu": {
             "type": "http",
             "url": "https://<domain-cua-ban>/api/mcp",
             "headers": {
               "x-api-key": "YOUR_NOCOBASE_API_KEY"
             }
           }
         }
       }
       ```
       _(Nếu đặt sau Cloudflare Access, thêm `CF-Access-Client-Id` và `CF-Access-Client-Secret` vào `headers` theo hướng dẫn của OpenMausBot.)_
     - **Cách B — Local `stdio` bridge**:
       ```json
       {
         "mcpServers": {
           "nocoedu": {
             "command": "node",
             "args": [
               "D:/duong-dan-toi/packages/mcp-nocobase3-stdio/dist/index.js"
             ],
             "env": {
               "NOCOBASE_URL": "http://127.0.0.1:13000/api/mcp",
               "NOCOBASE_API_KEY": "YOUR_NOCOBASE_API_KEY"
             }
           }
         }
       }
       ```
  2. **Kiểm tra Reverse Proxy / Production**:
     - Đảm bảo Nginx / Traefik / Cloudflare không timeout hoặc buffer response của `/api/mcp` (`proxy_buffering off` với SSE/stream).
     - Kiểm tra `api.bodyLimit` và `api.timeout` trong `config.yml` phù hợp với giới hạn timeout gọi MCP cấu hình trên OpenMausBot.
  3. **Kịch bản nghiệm thu E2E trên OpenMausBot**:
     - Thêm server trong OpenMausBot → báo `Connected: X tools`.
     - Gán quyền truy cập server cho 1 bot trong OpenMausBot (**Bot access**).
     - Test truy vấn đọc (`edu_tim_hoc_vien`, `nb_query_records`) với Scoped API Key bị giới hạn cơ sở → xác nhận dữ liệu trả về đúng phạm vi.
     - Test thao tác ghi (`nb_create_record` / `nb_update_record`) → xác nhận OpenMausBot bật Permission Card hỏi Allow/Deny, ghi thành công xuống DB và có bản ghi trong `logs/audit.jsonl`.
  4. **Kiểm tra chất lượng mã nguồn**:
     - Chạy `pnpm check:packages`, `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, bộ `vitest` liên quan và `pnpm build`.

---

## 4. Rủi ro & Biện pháp kiểm soát

| Rủi ro                                                                      | Tác động   | Cách phòng tránh                                                                                                                                                        |
| :-------------------------------------------------------------------------- | :--------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lộ dữ liệu hoặc ghi nhầm ngoài phạm vi khi bot dùng API key admin           | Cao        | Bắt buộc dùng **Scoped API Key**; mọi truy vấn đi qua `withPolicy(policy)`; mặc định bật `readOnly` và chỉ mở mutation theo cấu hình + Permission Card của OpenMausBot. |
| Reverse proxy (Traefik/Nginx/Cloudflare) ngắt hoặc buffer stream `/api/mcp` | Trung bình | Dùng Streamable HTTP mode **stateless** (không phụ thuộc sticky session in-memory) và cấu hình tắt buffering cho `/api/mcp`.                                            |
| Payload JSON trả về quá lớn làm tràn context hoặc bị OpenMausBot cắt        | Trung bình | Giới hạn `pageSize` tối đa 50, hỗ trợ chọn `fields`, mặc định trả summary gọn nhẹ.                                                                                      |
| OpenMausBot test timeout 8s với server `stdio`                              | Trung bình | Không parse toàn bộ Swagger khi khởi động process `stdio`; giữ binary tối giản, khởi động < 500ms.                                                                      |
| Trùng lặp logic giữa `OnlineAgent` nội bộ và MCP Server                     | Thấp       | Tách domain tools trong `server/providers/edu-agent.ts` thành module dùng chung cho cả 2 kênh.                                                                          |

---

## 5. Sản phẩm bàn giao dự kiến

1. Plugin `packages/app-plugin-mcp-server` (hoàn chỉnh cho mọi app NocoBase 3, có tài liệu README, tests, System Settings UI).
2. Bridge `packages/mcp-nocobase3-stdio` (gọn nhẹ, hỗ trợ kết nối `stdio`).
3. Tích hợp 5 domain tools NocoEdu dùng chung lõi với `server/providers/edu-agent.ts`.
4. Tài liệu hướng dẫn tạo Scoped API Key và kết nối vào OpenMausBot (URL & stdio).

---

## 6. Trạng thái triển khai & Kiểm thử (Đã hoàn tất)

### 6.1. Thành phần đã xây dựng

1. **Plugin `@nocobase/app-plugin-mcp-server` (`packages/app-plugin-mcp-server/`)**:
   - Streamable HTTP MCP endpoint không trạng thái tại `POST | GET | DELETE /api/mcp` dùng `WebStandardStreamableHTTPServerTransport`, xác thực `x-api-key` + quyền `settings` (`mcpServer.configuration`: `read`, `configure`, `use`).
   - Cấu hình lưu DB qua migration `database/migrations/202612070001_mcp_server_settings.ts` và API `/api/mcpServer/configuration` (`GET | PUT`), `/api/mcpServer/tools` (`GET`).
   - 9 generic tools (`nb_list_collections`, `nb_describe_collection`, `nb_query_records`, `nb_get_record`, `nb_create_record`, `nb_update_record`, `nb_delete_record`, `nb_list_api_endpoints`, `nb_call_api`) gắn `withPolicy(policy)` và hỗ trợ `idempotencyKey`.
   - Service extension token `mcpServerServiceToken` + skill đồng bộ `.agents/skills/nocobase-app-plugin-mcp-server/SKILL.md`.
2. **Bridge `stdio` (`packages/mcp-nocobase3-stdio/`)**:
   - CLI `mcp-nocobase3-stdio` forward `StdioServerTransport` ↔ `StreamableHTTPClientTransport` bằng `NOCOBASE_URL` và `NOCOBASE_API_KEY`.
3. **Tích hợp NocoEdu & Trang cấu hình System Settings**:
   - Tách 5 domain tools đọc (`edu_tim_hoc_vien`, `edu_tra_cuu_lop`, `edu_tuyen_sinh_han`, `edu_can_thu_hoc_phi`, `edu_bao_cao_tong_hop`) ra `server/edu/agent-tools.ts`, chia sẻ giữa `server/providers/edu-agent.ts` (`OnlineAgent`) và MCP Server (`mcpServerServiceToken`).
   - Thêm màn hình quản trị `/settings/mcp-server` (`client/pages/settings/mcp-server.tsx`, `client/pages/settings/edu-routes.ts`, `client/locales/edu-copy-mcp-server.ts`) để bật/tắt server, chỉnh `readOnly` / `exposeGenericTools` / danh sách collections / pageSize / timeout, xem danh sách tools và copy nhanh cấu hình cho OpenMausBot.

### 6.2. Kết quả kiểm thử & build đã chạy (Node v24.18.0)

- `pnpm check:packages`: **Pass** cho cả `packages/app-plugin-mcp-server` (oxlint 47 files, prettier, tsc, 4 files / 5 tests vitest, build) và `packages/mcp-nocobase3-stdio` (oxlint 5 files, prettier, tsc, 1 file / 4 tests vitest, build).
- Root NocoEdu:
  - `oxlint --type-aware --deny-warnings` (8 files đã chỉnh) và `pnpm typecheck`: **Pass** (0 errors, 0 warnings).
  - Node tests (`tests/project/agents-md.test.ts`, `tests/server/edu-agent.test.ts`, `tests/server/edu-mcp.test.ts`): **3 files / 5 tests Pass**.
  - Client tests (`tests/client/page-permission-titles.test.ts` — **7 tests Pass**; `tests/client/mcp-server-settings.test.tsx --pool=threads` — **2 tests Pass**).
- Production build (`pnpm build` + `prune-dist-artifacts.mjs` + `verify-server-deps.mjs`): `dist/` (`client`, `server`, `cli`, `vendor/@nocobase/app-plugin-mcp-server`, `variables.json`, `package.json`) hoàn chỉnh và xác minh đủ 34 production packages.
  - _Lưu ý Windows_: ở lần chạy `pnpm build`, bước `prune-dist-artifacts.mjs` gặp 1 lỗi `EPERM` tạm thời trên `@agentclientprotocol/sdk/dist/examples/http-client.d.ts` (do file lock/Defender khi vừa materialize hardlink); chạy lại `prune-dist-artifacts.mjs` + `verify-server-deps.mjs` hoàn tất sạch với exit code `0`.
- Database migration check (`node dist/cli/index.js db apply --dry-run --json` và `pnpm exec nocobase db apply --dry-run --json`): nhận diện chính xác `202612070001_mcp_server_settings` đang chờ áp dụng lên database `main`.

### 6.3. Lưu ý triển khai thực tế

1. Chạy `pnpm nocobase db apply` (dưới Node 24) để áp dụng migration `202612070001_mcp_server_settings` vào DB trước khi chạy server.
2. Tạo Permission Set hoặc cấp quyền action `use` trên `settings` resource `mcpServer.configuration` + quyền đọc/ghi collection tương ứng cho vai trò của bot, rồi tạo **Scoped API Key** gán với người dùng/vai trò đó (5 `EDU_PERMISSION_SETS` mặc định của NocoEdu được giữ nguyên không thay đổi).
3. Chưa chạy kiểm thử E2E trực tiếp với ứng dụng desktop OpenMausBot trong phiên làm việc này (cần test kết nối URL `/api/mcp` hoặc `stdio` trên máy có OpenMausBot chạy).
