# PLAN-DSC-EDU-LOPONE-12 · L1 – Kế hoạch code (07/12/2026)

Đầu bài: `2026-12-07-ke-hoach-hoc-tu-lopone-dua-vao-nocoedu.md` (mục 5, 7, 7b, 10). Nhánh `feat/lopone-l1`, tách từ `main` `bdbf829`.

**Mục tiêu:** màn "Hôm nay", lịch nghỉ, hoãn/hủy buổi, khóa điểm danh tương lai, nhật ký sửa điểm danh, checklist cơ sở.

**Ràng buộc:** test trước; chạy trên SQLite và PostgreSQL; chỉ `moveBalance` đổi `soBuoiConLai`; HLV không thấy tiền; quản lý chỉ thấy cơ sở mình; chữ giao diện nằm trong `client/locales`; không đưa lên production khi Thầy chưa duyệt bản thử.

## Thiết kế

- Mọi đường ghi điểm danh (điểm danh, sửa nhanh đối soát, nhập CSV) đi qua `saveAttendanceRow` (`server/edu/balance.ts`). Chốt chặn đặt ở đó; đường nhập Lark (`server/edu/lark/ghi.ts`) kiểm riêng.
- Ngày tương lai tính theo `todayVn()`.
- Hoãn/hủy: `eduBuoiHoc.trangThai` thêm `hoan`, `huy`; thêm `lyDoNghi`, `nguoiNghiId`, `nghiLuc`, `buoiBuChoId`. Buổi đã điểm danh thì không cho hoãn/hủy (mặc định, tránh hoàn buổi ngầm).
- Lịch nghỉ: bảng `eduNgayNghi` (`ngay`, `coSoId` null = toàn trung tâm, `lyDo`, `trangThai`). "Nghỉ lễ" suy ra khi đọc, không sửa dòng buổi học, nên gỡ ngày nghỉ là buổi trở lại bình thường. Thêm ngày nghỉ trùng buổi đã điểm danh thì từ chối và liệt kê buổi.
- Buổi bù: buổi mới `loai = 'bu'`, trỏ `buoiBuChoId`; ngày và giờ phải khác buổi đã có (khóa duy nhất `lopId, ngay, gioBatDau`).
- Nhật ký sửa: bảng chỉ ghi thêm `eduDiemDanhNhatKy` (điểm danh, giá trị cũ/mới của trạng thái, BTVN, nhận xét, người sửa, lúc sửa).

## Các việc (mỗi việc: test đỏ → code → test xanh → commit)

| #   | Việc                                                                                          | Tệp chính                                                                     | Test                                                                                               |
| --- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1   | Khóa điểm danh buổi tương lai (`EDU_SESSION_IN_FUTURE`)                                       | `server/edu/balance.ts`, `server/edu/lark/ghi.ts`                             | `tests/server/edu-diem-danh.test.ts`: ngày mai bị từ chối, số buổi giữ nguyên; hôm nay được        |
| 2   | Nhật ký sửa điểm danh                                                                         | migration mới, `balance.ts`, route đọc                                        | sửa `co_mat` → `vang_co_phep` ghi đúng cũ/mới; lưu không đổi gì thì không ghi                      |
| 3   | Hoãn/hủy buổi + buổi bù                                                                       | migration, `server/routes/edu-buoi-nghi.ts`, `permissions.ts`, seed quyền mới | thiếu lý do bị từ chối; buổi hoãn/hủy không điểm danh được, không trừ buổi; ngoài cơ sở bị chặn    |
| 4   | Lịch nghỉ                                                                                     | migration, `server/routes/edu-lich-nghi.ts`, trang lịch nghỉ                  | nghỉ toàn trung tâm và theo cơ sở; điểm danh ngày nghỉ bị từ chối; gỡ ngày nghỉ thì điểm danh được |
| 5   | 4 ô "hôm nay" + lịch hôm nay                                                                  | `server/routes/edu-hom-nay.ts`, `client/pages/edu/home.tsx`                   | số đúng theo phạm vi; HLV không nhận trường tiền                                                   |
| 6   | Giao diện hoãn/hủy, trạng thái buổi, khóa nút tương lai                                       | `client/pages/edu/diem-danh/`                                                 | `tests/client/edu-diem-danh.test.tsx`                                                              |
| 7   | Checklist khởi tạo cơ sở (tính từ dữ liệu, không lưu cờ)                                      | `home.tsx`, route hôm nay                                                     | cơ sở trống: chưa bước nào đạt                                                                     |
| 8   | Quy tắc mới vào `.agents/rules/edu.md`; lint, typecheck, build, test; bản thử dữ liệu giả; QA |                                                                               |                                                                                                    |

Ô "còn nợ" cần dữ liệu công nợ của L3: ở L1 dùng danh sách "Cần thu" đang có (mặc định).

**Còn thiếu:** file phác màn của UX (`2026-12-07-mockup-lopone12-L1-L3.html`, bản v5) chưa có trong kho. Cần trước việc 4–7; việc 1–3 phía máy chủ không phụ thuộc.

## Mốc

- Bắt đầu code: 08/12/2026, sau khi đóng PR nháp thứ hai của PLAN-DSC-EDU-14.
- Xong code: 17/12/2026 (8 ngày công, lấy cận trên).
- Bản thử cho Thầy duyệt (sau QA): 22/12/2026.
