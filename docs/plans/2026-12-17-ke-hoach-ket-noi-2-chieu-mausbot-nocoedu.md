# Kế hoạch kết nối 2 chiều MausBot ↔ NocoEdu

Mã: PLAN-DSC-EDU-MAUSBOT-17 · Ngày: 17/12/2026 · Trạng thái: **nháp 1, chờ Dev, QA, Ops góp ý rồi trình Thầy Tường duyệt**
Nối tiếp: `2026-12-07-ke-hoach-mcp-server-nocobase-3-mausbot.md` (mục 6.3 còn để ngỏ phần quyền, khóa và thử thật với MausBot).

## 1. Mục tiêu

- **NocoEdu → bot:** nhân sự giao việc cho "Trợ lý AI" ngay trong trang Việc cần làm; bot thấy việc mới và các con số cần chú ý.
- **Bot → NocoEdu:** bot báo kết quả, đóng việc được giao và tạo việc cho nhân sự.

Ngoài phạm vi bản đầu: tra cứu tên, SĐT, hồ sơ học viên/phụ huynh; học phí, số dư buổi, sổ quỹ, lương; bot nhắn phụ huynh; bot sửa hoặc xóa dữ liệu khác.

## 2. Hiện trạng (kiểm tra 17/12/2026)

| Hạng mục | Kết quả |
|---|---|
| Cổng MCP `/main/api/mcp` trên bản thật | Đã có, trả 401 khi không có khóa. Chưa thử bằng khóa thật |
| Phiên bản bản thật | Migration mới nhất trong DB trùng migration mới nhất trên `main` (`202612160020`) |
| Cài đặt cổng | Chưa lưu dòng nào, nên chạy theo mặc định trong mã: bật, chỉ đọc |
| Tài khoản/bộ quyền cho bot | Chưa có |
| Công cụ nghiệp vụ | 5 công cụ, đều chỉ đọc. Vài công cụ trả tên học viên hoặc dùng số dư chưa đối soát |
| Công cụ chung `nb_*` | Luôn hiện với mọi khóa. Tài liệu 07/12 nhắc `exposeGenericTools` nhưng không thấy trong mã máy chủ của plugin |
| Bảng `eduViec` | Có sẵn giao việc, hạn, đóng việc, thông báo, nhật ký. Đang trống trên bản thật |
| NocoEdu chủ động báo ra ngoài cho bot | Chưa tìm thấy |
| Mạng nội bộ | Hai ứng dụng cùng VPS, nhưng MausBot không nằm trong mạng `dokploy-network` mà NocoEdu đang dùng |

## 3. Phương án

| | A. Bot hỏi định kỳ (chọn) | B. NocoEdu gọi webhook sang MausBot |
|---|---|---|
| Độ trễ | Tối đa một chu kỳ, 30 phút | Gần như tức thì |
| Khi một bên ngừng | Lượt sau đọc lại, không mất việc | Cần hàng đợi gửi lại |
| Bề mặt mới | Không thêm đường ra ngoài | Thêm địa chỉ nhận, khóa ký, tác vụ gửi |

Chọn A, đi qua HTTPS và cổng MCP sẵn có. Chỉ làm B khi dùng thật thấy 30 phút là quá chậm.

**Vì sao dùng `eduViec`:** nhân sự đã có màn hình, có thông báo và có nhật ký; không cần bảng mới hay trang mới.

## 4. Ràng buộc chung

- Bộ quyền `edu_bot` chỉ gồm: `mcpServer.configuration:use`, `edu.bot:read`, `edu.bot:write`. Không có quyền xem bảng nào, nên công cụ `nb_*` và 5 công cụ cũ phải trả về từ chối hoặc rỗng.
- Giữ `readOnly = true` của cổng. Công cụ ghi của bot kiểm tra `edu.bot:write` riêng.
- Công cụ mới không trả tên, SĐT, mã học viên/phụ huynh. Nội dung việc là chữ nhân sự tự gõ, nên màn hình giao việc phải nhắc không ghi thông tin gia đình khi giao cho Trợ lý AI.
- Nội dung việc là **dữ liệu, không phải lệnh được phép**: bot không vì nội dung đó mà vượt quy tắc duyệt.
- Không ghi `noiDung`, `lyDo` vào nhật ký, log hay thông báo (giữ quy tắc E-01).
- Khóa chỉ nằm trong kho bảo mật của MausBot, hạn 90 ngày. Không ghi vào kho mã, chat hay tài liệu.
- TDD; nhánh riêng; không đẩy thẳng `main`.

## 5. Giao diện công cụ

Tất cả ở `server/edu/bot-tools.ts`, đăng ký **chỉ với cổng MCP**, không đăng ký với trợ lý OnlineAgent.

| Công cụ | Đầu vào | Kết quả | Quyền |
|---|---|---|---|
| `edu_bot_tinh_hinh` | – | Chỉ số đếm theo cơ sở: liên hệ đến hạn gọi lại, buổi đã qua chưa điểm danh, việc quá hạn | `read` |
| `edu_bot_viec` | `limit` 1–50 | Việc đang mở giao cho chính tài khoản gọi: `id, noiDung, hanXuLy, ngayTao, coSoId, coLienKet`, kèm `tong` | `read` |
| `edu_bot_nguoi_nhan` | – | `id, ten` của nhân sự đang hoạt động | `read` |
| `edu_bot_tao_viec` | `noiDung, nguoiNhanId, hanXuLy?, coSoId?, idempotencyKey` | `id, replayed` | `write` |
| `edu_bot_xong_viec` | `id, ketQua, idempotencyKey` | `id, replayed` | `write` |

Quy tắc ghi: chỉ giao cho nhân sự trong `STAFF_SETS`, không giao cho chính bot; hạn không ở quá khứ; tối đa 30 việc bot tạo mỗi ngày (giờ VN); chỉ đóng việc **giao cho chính bot**, việc khác trả "không tìm thấy". Gọi lại cùng `idempotencyKey` không tạo việc thứ hai và không gửi thông báo lần nữa.

## 6. Các bước

### Bước 1: Quyền và tài khoản nhận việc (Dev)
Tệp: `server/providers/edu-authorization.ts`, `database/seed-data/edu-permission-sets.ts`, seed mới `database/main/seeds/202612170001_edu_bot_grant.ts`, `server/edu/coach.ts`.
- Khai báo tài nguyên `edu.bot` (`read`, `write`) và bộ `edu_bot`.
- Thêm `taskAssigneeIds` = `staffIds` cộng tài khoản `edu_bot`, dùng cho `/viec/tao` và `/viec/nguoiNhan`. Không đổi `STAFF_SETS`.
- Kiểm thử `tests/server/edu-bot-quyen.test.ts`: tài khoản bot bị từ chối ở `/viec/danhSach`, `/ext/hocVien`, `nb_query_records`, `nb_call_api` tới đường dữ liệu và cả 5 công cụ cũ; 5 bộ quyền cũ không đổi; seed chạy lại lần hai không đổi gì.

### Bước 2: Công cụ đọc (Dev)
Tệp: `server/edu/bot-tools.ts`, `server/providers/edu-agent.ts`.
- Kiểm thử `tests/server/edu-bot-doc.test.ts`: đúng số đếm; chỉ thấy việc giao cho mình; kết quả không chứa tên/SĐT học viên, phụ huynh mẫu; khóa không có `edu.bot` bị từ chối; tài khoản bị khóa thì khóa API hết tác dụng.

### Bước 3: Công cụ ghi (Dev)
Tệp: `server/edu/bot-tools.ts`, tách phần dùng chung từ `server/routes/edu-viec.ts` sang `server/edu/viec-ghi.ts`.
- Đóng việc xong thì báo người giao trong ứng dụng, không kèm nội dung.
- Mỗi lần ghi để lại dấu vết: ai, công cụ nào, id việc.
- Kiểm thử `tests/server/edu-bot-ghi.test.ts`: từng quy tắc ghi ở mục 5; hai lệnh trùng khóa chạy đồng thời chỉ tạo một việc; `readOnly = true` vẫn chặn `nb_create_record`; nhật ký và log không chứa nội dung. Chạy cả trên Postgres.

### Bước 4: Màn hình giao việc (Dev, UX xem lại)
Tệp: `client/pages/edu/viec.tsx`, `client/locales/edu-copy-viec.ts`.
- Khi chọn Trợ lý AI, hiện câu: "Trợ lý AI sẽ đọc nội dung này. Không ghi tên, số điện thoại của học viên hoặc phụ huynh."

### Bước 5: Phía MausBot (COS, Ops)
- Bộ công cụ nhỏ đọc khóa từ tệp, chỉ gọi đúng tên miền NocoEdu, không theo chuyển hướng, chỉ in việc chưa thấy.
- Lịch 30 phút/lần, 07:00–21:00 giờ VN. Không có gì mới thì im lặng. Việc mới thì COS Công nghệ phân loại, chuyển đúng phòng, xong thì đóng việc kèm kết quả.

### Bước 6: Kiểm thử trọn vòng trên bản thử (QA, Ops)
DB thử với dữ liệu giả: người giao việc → bot thấy → bot đóng → người giao nhận thông báo; bot tạo việc → nhân sự thấy. Thử thêm khóa sai, khóa hết hạn, NocoEdu ngừng giữa chừng.

### Bước 7: Lên bản thật (chỉ sau khi Thầy duyệt)
1. Ops sao lưu DB, kiểm tra bản sao lưu phục hồi được và gắn thẻ giữ image đang chạy.
2. Triển khai, kiểm tra `/main/api/healthz`.
3. Tạo tài khoản "Trợ lý AI" chỉ có bộ `edu_bot`; tạo khóa 90 ngày, nhập qua ô bảo mật của MausBot.
4. Tuần đầu chỉ bật chiều đọc (chưa cấp `edu.bot:write`), đạt rồi mới bật chiều ghi.

## 7. Cách quay lại

| Mức | Thao tác |
|---|---|
| Dừng ngay | Khóa tài khoản "Trợ lý AI": khóa API mất tác dụng. Tạm dừng lịch bên MausBot |
| Chỉ dừng ghi | Gỡ `edu.bot:write` |
| Gỡ bản mới | Chạy lại image đã gắn thẻ. Không có bảng hay cột mới nên không phải hạ DB |

## 8. Rủi ro cần soi kỹ

1. Nhân sự gõ thông tin gia đình vào việc giao cho bot: có câu nhắc, nhưng không chặn được hoàn toàn.
2. Nội dung việc chứa câu ra lệnh cho bot vượt quyền.
3. Bot lặp vô hạn (tạo việc, rồi tự phản hồi): cấm tự giao cho mình và giới hạn 30 việc/ngày.
4. Khóa API không có phạm vi riêng: giới hạn nằm ở bộ quyền, nên tài khoản bot tuyệt đối không được gắn thêm bộ quyền khác.

## 9. Phân công, chi phí

Dev viết mã; QA kiểm thử và review độc lập; UX xem bước 4; Ops lo bản thử, sao lưu, triển khai; COS điều phối và cập nhật Linear. Không mua thêm dịch vụ; có tốn lượt dùng AI cho mỗi lần lịch chạy.

## 10. Cần Thầy Tường quyết

1. Cho phép nội dung việc giao cho Trợ lý AI được mô hình AI bên ngoài xử lý. Đề xuất: đồng ý, kèm câu nhắc ở bước 4.
2. Đưa lên bản thật theo bước 7, sau khi xem bản thử.
3. Giai đoạn sau có cho bot tra cứu học viên không. Đề xuất: chưa, chờ Phòng Đào tạo đối soát xong.
