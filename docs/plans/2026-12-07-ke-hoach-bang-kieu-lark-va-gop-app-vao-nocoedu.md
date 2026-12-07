# PLAN-DSC-EDU-14 — NocoEdu: bảng kiểu Larkbase và gộp các app nội bộ về một nơi

- Lập: 07/12/2026, COS Công nghệ. Người duyệt: Thầy Phùng Đức Tường.
- Yêu cầu của Thầy (07/12): (1) lấy điểm mạnh trình bày dạng bảng của NocoBase v2 (gần Larkbase) đưa vào NocoEdu (NocoBase 3); (2) gộp các app đang dùng vào một app NocoEdu cho gọn, dễ đồng bộ.
- Kho: `covuaduongsinh/nocoedu`, bản mẫu `2.0.0-beta.11` (lên production 07/12, container `nocoedu-app:main`).
- **Cập nhật 07/12 (Thầy chốt): làm Phần A (bảng kiểu Lark) trên NocoEdu hiện tại trước. Phần B (gộp app) tạm hoãn, chưa làm gì; xét lại sau khi Phần A chạy ổn.**
- File này không chứa tên, SĐT học viên/phụ huynh hay khóa bí mật.

## 1. Kết luận

| Câu hỏi | Trả lời | Lý do ngắn |
|---|---|---|
| Đưa tính năng NocoBase v2 vào v3? | **Nên làm phần trải nghiệm bảng, không chép kiến trúc v2.** | v2 là no-code (khối giao diện, lược đồ UI lưu trong DB); v3 là app viết code (React + shadcn, `DataTable` + `table-views`). Hai lõi khác hẳn; AGENTS.md của v3 cấm dùng skill v2. Chép lõi v2 sang = tự duy trì một nhánh NocoBase riêng, mỗi lần nâng bản mẫu sẽ vỡ. Cách đúng: làm các thao tác bảng giống Larkbase **trên `DataTable` sẵn có**, tách thành phần dùng chung để mọi màn hưởng. |
| Gộp mọi app vào NocoEdu? | **Nên gộp có chọn lọc:** NocoEdu là *một cửa làm việc nội bộ* và *sổ gốc* của dữ liệu học viên – phụ huynh – học phí – điểm danh. **Không gộp** web công khai, app học cho học viên, máy chủ cờ. | Hiện có 3 "trung tâm" chồng nhau (NocoEdu, 9 app `ds-*` của kho `covuaduongsinh`, dsc.edu.vn/EzyPlatform với dsc-club, EzyCRM, EzyERP thử). Dữ liệu nhập nhiều nơi → lệch. Nhưng web công khai cần SEO/tải cao/bảo mật riêng, không nên nằm chung app quản trị. |

## 2. Hiện trạng (kiểm 07/12/2026)

**Đang chạy trên VPS vmi3411455:** `nocoedu-app:main` (nocoedu.dsc.edu.vn), `dsc-ezyplatform` (dsc.edu.vn), 9 app `ds-*` từ kho `covuaduongsinh`: ops, crm, sale, pair, lms, knowledge, fen2pdf, cms, web.
**Không chạy (chỉ còn mã):** nocofin, NocoCRM, nococoach, nocofen, nocolms, nocotour, nocobookshop, erpchess, accedu.
**Bảng hiện có trong NocoEdu:** lọc, sắp xếp, tìm nhanh, ẩn/hiện cột, kéo rộng cột, phân trang máy chủ, lưu "view" (`table-views`, mới bật cho Học viên và Sổ quỹ), xuất CSV.

## 3. Phần A — Bảng kiểu Larkbase

Nguyên tắc: mở rộng `#components/data-table` (không viết bảng mới); mọi ghi dữ liệu vẫn qua route có kiểm quyền + nhật ký audit; phần thêm để ở `client/components/data-table-plus/` để nâng bản mẫu chỉ phải đối chiếu một chỗ.

| # | Tính năng (như Larkbase) | Có chưa | Ưu tiên |
|---|---|---|---|
| A0 | Đưa màn Lớp, Cần thu sang bảng chung `DataTable` (hiện chưa dùng); Điểm danh giữ màn nhập riêng | Chưa | **Làm đầu tiên** |
| A1 | View lưu sẵn theo người/nhóm, chia sẻ view | Có (`table-views`) – mở rộng cho Lớp, Điểm danh, Phụ huynh, Tuyển sinh | Đợt 1 |
| A2 | **Sửa ô trực tiếp** (chữ, số, ngày, chọn), Enter lưu, Esc hủy, báo lỗi tại ô | Chưa | Đợt 1 |
| A3 | **Nhóm theo cột** (cơ sở, lớp, trạng thái) có thu/mở nhóm, đếm | Chưa | Đợt 1 |
| A4 | **Dòng tổng** cuối cột (tổng tiền, đếm, trung bình), theo bộ lọc | Chưa | Đợt 1 |
| A5 | Ghim tiêu đề khi cuộn (ghim cột trái, mật độ dòng đã có) | Một phần | Đợt 1 |
| A6 | Mở dòng thành ngăn kéo chi tiết (sửa đủ trường, xem lịch sử) | Một phần (trang chi tiết) | Đợt 1 |
| A7 | View **Kanban** (kéo thả trạng thái: tuyển sinh, chăm sóc) | Chưa | Đợt 2 |
| A8 | View **Lịch** (buổi học, giải đấu) | Chưa | Đợt 2 |
| A9 | Dán nhiều ô từ Excel/Lark, chọn vùng ô, sửa hàng loạt | Chưa (có nhập CSV) | Đợt 2 |
| — | Tự tạo bảng/trường mới không cần code (lõi no-code v2) | **Không làm** | Thay bằng: Dev thêm trường theo yêu cầu, 1–2 ngày/lần |

Quy tắc sửa ô (UX 07/12): tiền, học phí, số buổi, cấp độ **không** sửa tại ô; Sổ quỹ chỉ đọc; điện thoại sửa qua form. Trước khi làm A2 phải kiểm có audit ở đường sửa bản ghi.

## 4. Phần B — Gộp app (TẠM HOÃN theo quyết định 07/12)

| App | Việc của nó | Xử lý | Đợt |
|---|---|---|---|
| ds-ops | Học viên, điểm danh, học phí (lộ trình L01–L25) | **Gộp vào NocoEdu.** Dừng thêm tính năng ở ds-ops; mục L còn lại làm trong NocoEdu | 2 |
| ds-crm, NocoCRM | Phụ huynh, khách tiềm năng, chăm sóc | **Gộp** (tín hiệu chăm sóc, gộp trùng) | 2 |
| Larkbase | Nguồn cũ | Chuyển nốt về NocoEdu, tắt 01/01/2027 (đã quyết 29/11) | 2 |
| ds-knowledge, nocofen, nococoach | Kho thế cờ, giáo án | **Gộp** vào mục Chuyên môn (đã có Kiến thức, Chương trình) | 3 |
| nocotour + quản lý giải trong ds-pair | Giải nội bộ | **Gộp phần quản lý**; giữ máy xếp cặp ds-pair làm dịch vụ gọi API | 3 |
| ds-sale, nocobookshop, nocofin | Bán sách, kho, sổ quỹ | **Gộp** (NocoEdu đã có Sách, Phát sách, Sổ quỹ) | 4 |
| ds-fen2pdf | In thế cờ ra PDF | Giữ, gọi API | — |
| ds-lms | App học của học viên | **Giữ riêng** (công khai, tải cao); dùng dữ liệu NocoEdu qua API | — |
| ds-web, ds-cms, dsc.edu.vn | Web công khai, đăng ký sự kiện, mail | **Giữ riêng**; đăng ký trên web đổ về NocoEdu | — |
| dsc-club (EzyPlatform) | Thu học phí, API bot | Cần Thầy chốt (mục 6) | — |
| EzyCRM, EzyERP (PLAN-DSC-INT-10, ERP-13) | CRM email, nhân sự/lương | Cần Thầy chốt (mục 6) | — |
| nocolms, erpchess, accedu | Không chạy | Lưu trữ kho (archive) sau khi lấy ý tưởng | 4 |

Cách gộp mỗi app: (1) đối chiếu dữ liệu & tính năng; (2) làm module trong NocoEdu trên bản thử; (3) nhập dữ liệu, so khớp số lượng/tổng tiền; (4) chạy song song 2 tuần, app cũ chỉ đọc; (5) tắt app cũ, giữ bản sao lưu 3 tháng.

## 5. Lộ trình và phân công

| Đợt | Thời gian | Việc | Ai | Thầy duyệt |
|---|---|---|---|---|
| 0 | 07–09/12 | Kiểm kê dữ liệu thật trong từng app (bảng, số dòng, ai đang nhập); xác nhận sao lưu NocoEdu | Ops | Không |
| 0 | 07–09/12 | So sánh Larkbase ↔ bảng NocoEdu, phác thảo màn Học viên/Học phí kiểu Lark | UX | Không |
| 0 | 07–09/12 | Thử kỹ thuật A2–A5 trên nhánh riêng, không gộp | Dev | Không |
| 0 | 09/12 | Thầy chốt mục 6 | Thầy | **Có** |
| 1 | 09–16/12 | Làm A1–A6 cho Học viên, Học phí, Điểm danh, Lớp; QA kiểm quyền + audit | Dev, QA | Duyệt bản thử → lên thật |
| 2 | 16–27/12 | Gộp ds-ops, ds-crm, phần Larkbase còn lại; A7–A9 | Dev, Ops, QA | Có (mỗi lần lên thật) |
| 3 | 28/12–10/01/2027 | Chuyên môn (thế cờ, giáo án), giải nội bộ | Dev, QA | Có |
| 4 | sau 10/01/2027 | Hiệu sách, kho, sổ quỹ; tắt app cũ | Dev, Ops | Có |

Thầy đang tự làm trên `main` của nocoedu (07/12): đội làm trên nhánh `feat/edu14-*`, gộp qua PR, rebase trước khi gộp.

## 6. Cần Thầy quyết (đề xuất mặc định in đậm)

1. Sổ gốc học viên – phụ huynh – học phí – điểm danh: **NocoEdu**. dsc-club và ds-ops chỉ đọc/đồng bộ từ NocoEdu.
2. EzyCRM: **chỉ dùng gửi email/chiến dịch**, danh bạ đồng bộ một chiều từ NocoEdu (thay cho việc nhập thẳng vào EzyCRM ở PLAN-DSC-INT-10).
3. Nhân sự, chấm công, lương, hợp đồng: **tạm giữ EzyERP ở bản thử**; xét đưa vào NocoEdu ở đợt 4 (NocoBase 3 có sẵn quy trình duyệt). Lý do: không chậm đợt 1–2.
4. Lộ trình L01–L25 của ds-ops: **dừng ở ds-ops**, các mục chưa làm chuyển sang NocoEdu.

## 7. Lên thật và quay lại

- Trước mỗi lần lên thật: sao lưu DB NocoEdu (pg_dump mã hóa) + ghi mã image đang chạy.
- Tính năng mới bật theo quyền/menu; tắt được không cần triển khai lại.
- Quay lại: deploy lại image trước trên Dokploy; migration chỉ thêm (không xóa cột) trong đợt 1–2; nếu DB hỏng thì khôi phục bản sao lưu vừa làm.
- App cũ giữ chạy chỉ đọc 2 tuần sau khi gộp.

## 8. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| NocoBase 3 còn beta, nâng bản mẫu có thể vỡ phần tự thêm | Tách `data-table-plus`; test bảng chạy trong CI; nâng bản mẫu trên nhánh riêng |
| Sửa ô trực tiếp sai dữ liệu tiền | Trường tiền/học phí chỉ sửa qua form có duyệt; audit mọi lần sửa |
| Nhập trùng khi chạy song song | App cũ chỉ đọc trong 2 tuần song song |
| VPS 86% ổ đĩa, tải cao | Ops kiểm trước mỗi đợt; tắt app cũ giải phóng tài nguyên |
| Thầy và đội cùng sửa `main` | Nhánh riêng, PR nhỏ, rebase trước gộp |

## 9. Chi phí

Không mua gì. Dùng VPS hiện có; tắt dần các app `ds-*` sẽ giảm tải.
