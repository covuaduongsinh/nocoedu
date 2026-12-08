# PLAN-DSC-EDU-15 — Chuyển Larkbase sang NocoEdu (DUO-80)

- Ngày lập: 08/12/2026 · Người lập: COS Công nghệ · Người duyệt: Thầy Tường
- Trạng thái: **Thầy duyệt kế hoạch và lệnh triển khai lúc 13:06 UTC 08/12. Đang làm đợt 0 (DUO-81 Dev, DUO-82 Ops).**
- Linear: [DUO-80](https://linear.app/duongsinhchess/issue/DUO-80)
- Đầu vào: kiểm kê Larkbase của RE ngày 08/12 (`kiem-ke-larkbase-2026-12-08.md`, chỉ ghi cấu trúc và số dòng, không có dữ liệu học viên)

## 1. Mục tiêu

Larkbase gói miễn phí giới hạn 2.000 dòng/bảng. Thay Larkbase bằng **NocoEdu (NocoBase, tự cài trên VPS, không giới hạn dòng)**. Từ **01/01/2027 Larkbase chỉ còn để đọc**. Lark Messenger, Lark Sheet và các tiện ích khác của Lark vẫn dùng tiếp.

Vì sao chọn NocoBase mà không chọn NocoDB, Baserow hay Teable: bản miễn phí của NocoBase có phân quyền đến từng cột và có quy trình tự động. Phòng cũng đang làm NocoEdu trên nền này, nên không phải giữ thêm một hệ thống nữa (đã tư vấn Thầy ngày 08/12).

## 2. Hiện trạng (kiểm kê 08/12)

- Đọc được **6 Base, 46 bảng**. Có 1 Base bị từ chối quyền (mã `XKrLbcnh…`) và có thể còn Base chưa tìm ra.
- **2 bảng đã vượt 2.000 dòng:** `2026 Nhận xét mỗi buổi` 3.004 dòng và `2025 Nhận xét mỗi buổi` 2.525 dòng. Các bảng còn lại đều dưới 1.200 dòng.
- Chưa thấy bảng nào bị chặn thêm dòng. Chưa rõ vì sao vượt 2.000 mà vẫn ghi được, nên cần quản trị viên Lark xem gói. Không coi đây là điều chắc chắn.
- Base chính là **Quản lý CLB** (21 bảng). Ngoài ra có HRM-ATS (19 bảng, có vẻ là bản mẫu), Quà đổi Sao, và 3 checklist sự kiện đã qua.
- NocoEdu đã có lệnh `edu import-lark` cho lớp, học viên, phụ huynh, gói học, thanh toán, sách và điểm danh 2024–2026. **Lệnh chỉ thêm dòng mới, không cập nhật dòng đã nhập.**
- Base CLB đang bật 6 tự động hóa gửi tin hoặc email Lark, có 1 dashboard với 8 biểu đồ, và 5 vai trò phân quyền.

## 3. Phạm vi chuyển

| Nhóm                          | Bảng                                                                                            | Cách làm                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| A. Có sẵn lệnh nhập           | LopHoc, HocVien, Contact, Deal HP, Tổng Deal, Sách, Từng lần phát sách, Nhận xét 2024/2025/2026 | Nhập bằng `import-lark`, đối chiếu số                                         |
| B. Có bảng, chưa có lệnh nhập | GiaoVien (17 dòng), Lead (7 dòng)                                                               | Nhập tay hoặc Dev viết lệnh nhỏ                                               |
| C. Chưa có chỗ                | Tương tác PH, Interaction Lead, Trial lesson, Đánh giá định kỳ (2 bảng), Bài học, Danh sách Quà | Mặc định: **xuất lưu trữ**; chỉ dựng bảng mới khi phòng Đào tạo cần dùng tiếp |
| D. Không chuyển               | Deal book, Nick Lichess, 3 checklist sự kiện, HRM-ATS                                           | Xuất lưu trữ trước 31/12                                                      |

## 4. Các đợt

| Đợt | Thời gian     | Việc                                                                                                                                                                                                  | Người làm                       |
| --- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| 0   | 09–10/12      | Xuất `.base` và Excel mọi Base làm mốc, mã hóa, lưu ngoài kho mã. Dev thêm chế độ **cập nhật theo mã Lark** cho `import-lark`: dòng đã có thì cập nhật, không xóa. Viết kiểm thử                      | Ops, Dev, QA                    |
| 1   | 10–15/12      | Chạy `--dry-run` trên production → gửi Thầy bảng lệch số dư buổi → Thầy duyệt → `--commit` theo thứ tự: LopHoc → HocVien, Contact → Deal HP → điểm danh 2026, 2025, 2024 → Tổng Deal, Sách, Phát sách | Dev, Ops; Thầy duyệt            |
| 1a  | 16–31/12      | HLV vẫn điểm danh trên Larkbase. Mỗi tuần chạy lại `import-lark` ở chế độ cập nhật để NocoEdu bám theo Larkbase. Mỗi lượt đều có sao lưu và bảng lệch                                                 | Dev, Ops                        |
| 1b  | từ 01/01/2027 | HLV điểm danh và nhận xét trực tiếp trên NocoEdu. Ngừng thêm dòng vào Larkbase                                                                                                                        | COS Đào tạo báo HLV trước 25/12 |
| 2   | 16–24/12      | GiaoVien, Lead. Thay 6 tự động hóa đang bật bằng quy trình NocoEdu và bot báo tin                                                                                                                     | Dev, Ops                        |
| 3   | 25–31/12      | Xuất lưu trữ nhóm C, D. Tối 31/12 chạy lượt cập nhật cuối và đối chiếu. **01/01/2027 chuyển Larkbase sang chỉ đọc**                                                                                   | Ops, QA                         |

## 5. Thầy đã chốt (08/12/2026)

1. Dòng đã nhập từ tháng 11: **cập nhật theo mã Lark**, không xóa đi nhập lại. Dev thêm chế độ cập nhật cho `import-lark`.
2. HLV bắt đầu điểm danh trên NocoEdu từ **01/01/2027**. Trong tháng 12, NocoEdu được cập nhật từ Larkbase mỗi tuần (đợt 1a).
3. HRM-ATS (Base tuyển dụng, có vẻ là bản mẫu do Yspace cài 11/08/2026): Thầy chốt 08/12 **chưa cần**, chỉ xuất lưu trữ, không chuyển.
4. Phần "Larkbase sang EzyCRM" của PLAN-DSC-INT-10 **vẫn chạy song song** để thử 2 hướng. Hai hướng chỉ đọc Larkbase nên không ghi đè lên nhau. Chọn nơi gốc sau khi có kết quả thử; từ 01/01/2027 Larkbase không có dòng mới nên EzyCRM cần nguồn khác (NocoEdu hoặc nhập tay).
5. 3 quy tắc nhập trong `server/edu/lark/chua-xac-nhan.ts`: Thầy chưa trả lời, **giữ mặc định hiện tại** cho lượt nhập thử; trước lượt `--commit` đầu tiên sẽ hỏi lại cùng bảng lệch.

## 6. Chi phí

Không phát sinh. NocoBase bản miễn phí chạy trên VPS sẵn có. Chỉ khi cần plugin thương mại mới phát sinh gói Standard 800 USD trả một lần; lúc đó sẽ trình đề xuất riêng.

## 7. Rủi ro và cách xử lý

- **Số dư buổi lệch** (NocoEdu tính lại từ gói trừ điểm danh): Thầy xem bảng lệch trước khi nhập thật. Không nhập thật khi chưa duyệt.
- **Mất dòng do phụ huynh thiếu SĐT** (lệnh nhập bỏ qua): xuất danh sách bị bỏ để phòng Đào tạo bổ sung.
- **Larkbase chặn ghi trước 01/01/2027** (rủi ro cao hơn vì HLV vẫn ghi vào `2026 Nhận xét`, đã 3.004 dòng): Ops kiểm mỗi tuần. Nếu bị chặn, trình Thầy chọn: (a) đưa HLV sang NocoEdu sớm, hoặc (b) tạm tách bảng mới trên Lark cho phần còn lại của tháng 12 rồi nhập thêm bảng đó.
- **Còn Base chưa tìm ra:** COS Đào tạo và quản trị viên Lark rà lại trước 20/12.
- **Dữ liệu cá nhân:** bản sao lưu mã hóa, không đưa vào kho mã hay bản thử công khai.

## 8. Cách quay lại

- Trước mỗi lần `--commit`, Ops sao lưu cơ sở dữ liệu NocoEdu. Lỗi thì khôi phục bản đó.
- Larkbase giữ nguyên, không xóa gì. Đến 15/01/2027 vẫn mở ghi lại được nếu cần.
- Bản xuất `.base` và Excel ở đợt 0 là mốc gốc.

## 9. Xong khi

- Bảng nhóm A và B có trên NocoEdu, số dòng và số dư khớp hoặc đã được Thầy chấp nhận phần lệch.
- HLV điểm danh trên NocoEdu, không còn ai ghi vào Larkbase.
- Có bản lưu trữ của mọi Base. Larkbase chỉ đọc từ 01/01/2027.
