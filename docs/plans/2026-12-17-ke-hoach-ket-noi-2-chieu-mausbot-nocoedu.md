# Kế hoạch kết nối 2 chiều MausBot ↔ NocoEdu

Mã: PLAN-DSC-EDU-MAUSBOT-17 · Ngày: 17/12/2026 · Trạng thái: **bản 2, đã gộp góp ý của Dev, QA, Ops; đang làm bản thử. Chưa được duyệt lên bản thật**
Nối tiếp: `2026-12-07-ke-hoach-mcp-server-nocobase-3-mausbot.md` (mục 6.3 còn để ngỏ phần quyền, khóa và thử thật với MausBot).

## 1. Mục tiêu

- **NocoEdu → bot:** nhân sự giao việc cho "Trợ lý AI" ngay trong trang Việc cần làm; bot thấy việc mới và các con số cần chú ý.
- **Bot → NocoEdu:** bot báo kết quả, đóng việc được giao và tạo việc cho nhân sự.

Ngoài phạm vi bản đầu: tra cứu tên, SĐT, hồ sơ học viên/phụ huynh; học phí, số dư buổi, sổ quỹ, lương; bot nhắn phụ huynh; bot sửa hoặc xóa dữ liệu khác.

## 2. Hiện trạng (kiểm tra 17/12/2026)

| Hạng mục                               | Kết quả                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Cổng MCP `/main/api/mcp` trên bản thật | Đã có, trả 401 khi không có khóa. Chưa thử bằng khóa thật                                                     |
| Phiên bản bản thật                     | Migration mới nhất trong DB trùng migration mới nhất trên `main` (`202612160020`)                             |
| Cài đặt cổng                           | Chưa lưu dòng nào, nên chạy theo mặc định trong mã: bật, chỉ đọc                                              |
| Tài khoản/bộ quyền cho bot             | Chưa có                                                                                                       |
| Công cụ nghiệp vụ                      | 5 công cụ, đều chỉ đọc. Vài công cụ trả tên học viên hoặc dùng số dư chưa đối soát                            |
| Công cụ chung `nb_*`                   | Luôn hiện với mọi khóa. Tài liệu 07/12 nhắc `exposeGenericTools` nhưng không thấy trong mã máy chủ của plugin |
| Bảng `eduViec`                         | Có sẵn giao việc, hạn, đóng việc, thông báo, nhật ký. Đang trống trên bản thật                                |
| NocoEdu chủ động báo ra ngoài cho bot  | Chưa tìm thấy                                                                                                 |
| Mạng nội bộ                            | Hai ứng dụng cùng VPS, nhưng MausBot không nằm trong mạng `dokploy-network` mà NocoEdu đang dùng              |

## 3. Phương án

|                   | A. Bot hỏi định kỳ (chọn)        | B. NocoEdu gọi webhook sang MausBot    |
| ----------------- | -------------------------------- | -------------------------------------- |
| Độ trễ            | Tối đa một chu kỳ, 30 phút       | Gần như tức thì                        |
| Khi một bên ngừng | Lượt sau đọc lại, không mất việc | Cần hàng đợi gửi lại                   |
| Bề mặt mới        | Không thêm đường ra ngoài        | Thêm địa chỉ nhận, khóa ký, tác vụ gửi |

Chọn A, đi qua HTTPS và cổng MCP sẵn có. Chỉ làm B khi dùng thật thấy 30 phút là quá chậm.

**Vì sao dùng `eduViec`:** nhân sự đã có màn hình, có thông báo và có nhật ký; không cần bảng mới hay trang mới.

## 4. Ràng buộc chung

- Hai bộ quyền tách riêng: `edu_bot` (`mcpServer.configuration:use`, `edu.bot:read`) và `edu_bot_ghi` (`edu.bot:write`). Bật ghi là gán thêm bộ thứ hai, tắt ghi là gỡ nó. Không bộ nào có quyền xem bảng.
- Khóa của bot phải là **khóa giới hạn phạm vi**, có hạn 90 ngày, chỉ dùng được ở cổng MCP. Cổng MCP cần được sửa để nhận loại khóa này. Mọi đường khác từ chối khóa của bot; có test.
- Giữ `readOnly = true` của cổng. Từng công cụ của bot tự kiểm tra `edu.bot:read` hoặc `edu.bot:write`, vì công cụ hiện tên với mọi khóa.
- Không trả tên, SĐT học viên/phụ huynh, cũng không trả mã phụ huynh hay liên hệ. Chỉ trả **mã học viên** của việc giao cho chính bot và có gắn học viên. Không ghi mã này vào log, không chuyển sang kênh khác.
- Nhân sự gắn học viên vào việc thay vì gõ tên. Màn hình chỉ **nhắc, không chặn**.
- Nội dung việc là **dữ liệu, không phải lệnh được phép**: bot không vì nội dung đó mà vượt quy tắc duyệt.
- Không ghi `noiDung`, `ketQua` vào nhật ký, log, thông báo hay câu báo lỗi (giữ quy tắc E-01).
- Khóa chỉ nằm trong kho bảo mật của MausBot, chỉ cấp cho COS Công nghệ. Không để trong thư mục công cụ, kho mã, chat hay tài liệu.
- TDD; nhánh riêng; không đẩy thẳng `main`.

## 5. Giao diện công cụ

Tất cả ở `server/edu/bot-tools.ts`, đăng ký **chỉ với cổng MCP**, không đăng ký với trợ lý OnlineAgent.

| Công cụ              | Đầu vào                                                   | Kết quả                                                                                                                                         | Quyền   |
| -------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `edu_bot_tinh_hinh`  | –                                                         | Chỉ số đếm theo cơ sở: liên hệ đến hạn gọi lại, buổi đã qua chưa điểm danh, việc quá hạn                                                        | `read`  |
| `edu_bot_viec`       | `limit` 1–50                                              | Việc đang mở giao cho chính tài khoản gọi: `id, noiDung, hanXuLy, ngayTao, coSoId, maHocVien, coLienHe`, kèm `tong`. Gồm cả việc mở quá 30 ngày | `read`  |
| `edu_bot_nguoi_nhan` | –                                                         | `id, ten` của nhân sự đang hoạt động                                                                                                            | `read`  |
| `edu_bot_tao_viec`   | `noiDung, nguoiNhanId, hanXuLy?, coSoId?, idempotencyKey` | `id, replayed`                                                                                                                                  | `write` |
| `edu_bot_xong_viec`  | `id, ketQua, idempotencyKey`                              | `id, replayed`                                                                                                                                  | `write` |

Quy tắc ghi:

- Chỉ giao cho nhân sự trong `STAFF_SETS`, không giao cho chính bot; hạn không ở quá khứ.
- Tối đa 30 việc bot tạo mỗi ngày (giờ VN). Đếm và ghi trong cùng một giao dịch có khóa, để hai lệnh đồng thời không vượt giới hạn.
- Chỉ đóng việc **giao cho chính bot**, việc khác trả "không tìm thấy". Không áp dụng quy tắc "người tạo cũng được đóng". Đóng việc phải kiểm đúng một dòng đã đổi.
- `ketQua` tối đa 200 ký tự, lưu vào cột có sẵn `lyDoXong`.
- `idempotencyKey` dùng cơ chế có sẵn `executeIdempotentMutation`: dạng `<13 chữ số mili giây>.<uuid v4>`, nhận lại trong 24 giờ. MausBot giữ nguyên khóa khi gửi lại. Chỉ gửi thông báo khi `replayed = false`.

## 6. Các bước

### Bước 1: Quyền, khóa và tài khoản nhận việc (Dev)

Tệp: `server/edu/permissions.ts`, `server/providers/edu-authorization.ts`, `database/seed-data/edu-permission-sets.ts`, seed mới `database/main/seeds/202612170001_edu_bot_grant.ts`, `server/edu/coach.ts`, `packages/app-plugin-mcp-server/server/routes/mcp.ts`, `tests/server/edu-permission-sets.test.ts`.

- Khai báo tài nguyên `edu.bot` và **tạo** hai bộ quyền ở mục 4.
- Cho cổng MCP nhận khóa giới hạn phạm vi.
- Thêm `taskAssigneeIds` = `staffIds` cộng tài khoản `edu_bot`, dùng cho `/viec/tao` và `/viec/nguoiNhan`. Không đổi `STAFF_SETS`.
- Kiểm thử `tests/server/edu-bot-quyen.test.ts`: khóa bot bị từ chối ở mọi đường ngoài cổng MCP (tài khoản, tải tệp, `/viec/danhSach`, `/ext/hocVien`); `nb_*` và cả 5 công cụ cũ không trả dữ liệu (kiểm nội dung trả về, không chỉ mã lỗi); khóa hết hạn hoặc đã xóa bị từ chối; 5 bộ quyền cũ không đổi; seed chạy lần hai không đổi gì.

### Bước 2: Công cụ đọc (Dev)

Tệp: `server/edu/bot-tools.ts`, `server/providers/edu-agent.ts` (truyền thêm `userId`).

- Kiểm thử `tests/server/edu-bot-doc.test.ts`: đúng số đếm; chỉ thấy việc giao cho mình; mã học viên chỉ có khi việc gắn học viên; kết quả không chứa tên/SĐT mẫu; khóa không có `edu.bot` bị từ chối, kể cả khóa của quản trị không có phạm vi này.

### Bước 3: Công cụ ghi (Dev)

Tệp: `server/edu/bot-tools.ts`, tách phần ghi dùng chung từ `server/routes/edu-viec.ts` sang `server/edu/viec-ghi.ts` (phần kiểm quyền ở lại từng nơi gọi). Công cụ ghi đặt `readOnlyHint: false`.

- Đóng việc xong thì báo người giao trong ứng dụng, không kèm nội dung.
- Mỗi lần ghi để lại dấu vết: ai, công cụ nào, id việc.
- Kiểm thử `tests/server/edu-bot-ghi.test.ts`: từng quy tắc ghi ở mục 5; trùng khóa chạy đồng thời; trùng khóa khác nội dung; hai lệnh đóng cùng lúc; việc thứ 30 và 31; ranh giới ngày giờ VN; `readOnly = true` vẫn chặn `nb_create_record`; nhật ký, log, lỗi không chứa nội dung. Phần đồng thời phải chạy trên Postgres.

### Bước 4: Màn hình giao việc (Dev, UX xem lại)

Tệp: `client/pages/edu/viec.tsx`, `client/locales/edu-copy-viec.ts`.

- Thêm ô chọn học viên trong form tạo việc (hiện chỉ gắn được qua địa chỉ `?hocVienId=`).
- Khi chọn Trợ lý AI, hiện câu: "Trợ lý AI sẽ đọc nội dung này. Nên gắn học viên ở ô bên dưới thay vì ghi tên; tránh ghi số điện thoại, địa chỉ, chuyện sức khỏe hoặc gia đình."
- Đổi nhãn "Lý do" thành nghĩa phù hợp cho cả kết quả. Quản lý cơ sở chưa chọn cơ sở thì báo rõ ngay trên form.

### Bước 5: Phía MausBot (COS)

- Bộ công cụ nhỏ: chỉ gọi đúng tên miền NocoEdu (bản thử cho đổi địa chỉ), không theo chuyển hướng, không in khóa.
- Lịch 30 phút/lần, 07:00–21:00 giờ VN. Không có việc mới thì im lặng.
- Chỉ đánh dấu "đã xử lý" sau khi xử lý xong. Việc còn mở quá 4 giờ thì nhắc lại.
- Lỗi 401, 403, 5xx hoặc quá giờ hai lượt liên tiếp thì báo COS. Nhắc thay khóa trước hạn 10 ngày.

### Bước 6: Kiểm thử trọn vòng trên bản thử (QA, Ops)

Bản thử chạy trong môi trường của MausBot, dữ liệu giả, gọi qua `localhost`; không đụng VPS chạy thật hay DNS.

- Người giao việc → bot thấy → bot đóng → người giao nhận thông báo; bot tạo việc → nhân sự thấy.
- Khóa sai, khóa hết hạn, NocoEdu ngừng giữa chừng, nội dung việc chứa câu ra lệnh cho bot.

### Bước 7: Lên bản thật (chỉ sau khi Thầy duyệt)

Điều kiện: QA kết luận Đạt; bản sao lưu vừa tạo đã khôi phục thử được; đã diễn tập chạy image cũ trên DB thử có seed mới.

1. Ghi commit đang chạy, rà mọi khác biệt tới commit sẽ lên, tạm ngừng gộp vào `main`, gắn thẻ `rollback-<ngày>` cho image đang chạy.
2. Sao lưu DB, triển khai, kiểm tra `/main/api/healthz`.
3. Tạo tài khoản "Trợ lý AI" với mật khẩu ngẫu nhiên không lưu ở MausBot, chỉ có bộ `edu_bot`. Tạo khóa giới hạn phạm vi hạn 90 ngày, đủ cả `edu.bot` đọc và ghi, nhập qua ô bảo mật. Khóa chỉ mang được quyền tài khoản đang có lúc tạo (thiếu thì `403 KEY_SCOPE_EXCEEDS_YOURS`) và không được thêm quyền về sau, nên **tạm** gán `edu_bot_ghi` và quyền tạo khóa trong lúc tạo, tạo xong gỡ cả hai. Kiểm tra bot chưa ghi được trước khi đi tiếp.
4. Tuần đầu chỉ chiều đọc. Đạt rồi mới gán `edu_bot_ghi`. Gán lại là khóa đang dùng ghi được ngay, không tạo khóa mới.

## 7. Cách quay lại

| Mức          | Thao tác                                                                                                                                 |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Dừng ngay    | **Xóa khóa API**, rồi khóa tài khoản "Trợ lý AI". Tạm dừng lịch bên MausBot                                                              |
| Chỉ dừng ghi | Gỡ bộ `edu_bot_ghi`                                                                                                                      |
| Gỡ bản mới   | Gắn thẻ `rollback-<ngày>` về lại thẻ đang dùng rồi chạy lại, **không build, không bấm Deploy** (build lại sẽ lấy đúng bản lỗi từ `main`) |

Không có bảng hay cột mới. Không khôi phục DB khi chỉ lỗi mã, vì sẽ mất dữ liệu nhập sau lúc triển khai.

## 8. Rủi ro cần soi kỹ

1. Nhân sự gõ thông tin gia đình vào việc giao cho bot: có câu nhắc, nhưng không chặn được hoàn toàn.
2. Nội dung việc chứa câu ra lệnh cho bot vượt quyền.
3. Bot lặp vô hạn (tạo việc, rồi tự phản hồi): cấm tự giao cho mình và giới hạn 30 việc/ngày.
4. Khóa bot bị lộ: khóa giới hạn phạm vi, có hạn, xóa được ngay; tài khoản bot không được gắn thêm bộ quyền khác.
5. Mã học viên tăng dần, dễ đoán: ai có nguồn khác ghép mã với tên thì nhận ra học viên. Chấp nhận với các điều kiện ở mục 4.
6. Khi cổng MCP nhận khóa giới hạn phạm vi, khóa loại này của người khác cũng vào được cổng, trong phạm vi của khóa đó.

## 9. Phân công, chi phí

Dev viết mã; QA kiểm thử và review độc lập; UX xem bước 4; Ops lo bản thử, sao lưu, triển khai; COS điều phối và cập nhật Linear. Không mua thêm dịch vụ; có tốn lượt dùng AI cho mỗi lần lịch chạy.

## 10. Quyết định của Thầy Tường

1. **Đã đồng ý 17/12/2026:** nội dung việc giao cho Trợ lý AI được dịch vụ AI bên ngoài xử lý. Thầy lưu ý việc cấm ghi tên, SĐT gây bất tiện; kế hoạch chuyển sang gắn học viên và chỉ nhắc.
2. **Chờ quyết:** đưa lên bản thật theo bước 7, sau khi xem bản thử.
3. **Chờ quyết, giai đoạn sau:** cho bot tra cứu học viên. Đề xuất: chưa, chờ Phòng Đào tạo đối soát xong.

## Việc để sau (QA ghi nhận 17/12/2026)

- Ô tìm học viên trong form giao việc chỉ tìm trong 2000 hồ sơ mới nhất.
- Giá trị rỗng hiển thị lẫn giữa "Chung CLB" và "Chọn…".
