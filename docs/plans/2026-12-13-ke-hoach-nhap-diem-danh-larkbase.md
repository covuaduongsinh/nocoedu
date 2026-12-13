# Kế hoạch triển khai: Công cụ nhập kết quả điểm danh trực tiếp từ file Lark Base (`.base`)

- **Ngày lập:** 2026-12-13
- **Phạm vi:** Nhập kết quả điểm danh trực tiếp từ tệp `.base` xuất từ Lark Base với màn hình chọn bảng, bộ lọc, xem trước trực quan (diff & tác động số dư buổi) và chọn lọc dòng trước khi xác nhận nhập vào NocoEdu.
- **Trạng thái:** Đã chốt thiết kế — tiến hành triển khai.

---

## 1. Bối cảnh & Mục tiêu

NocoEdu hiện đã có lệnh CLI `edu import-lark` đọc Lark Base qua API và hộp thoại nhập CSV cơ bản. Tuy nhiên, quản trị viên và quản lý cơ sở cần một công cụ trực quan ngay trên giao diện web để:

1. Chọn trực tiếp file `.base` xuất từ Lark Base (định dạng JSON chứa `gzipSnapshot` nén, giữ nguyên toàn bộ bảng, `fieldMap`, `recordMap` và mã `rec...` khớp với `externalId` trong NocoEdu).
2. Tự động nhận diện các bảng điểm danh (`<năm> Nhận xét mỗi buổi`) hoặc cho chọn bảng bất kỳ trong file, lọc theo **khoảng ngày** và **lớp**.
3. Xem trước trực quan kết quả trước khi ghi: phân loại **Sẽ nhập mới / Sẽ cập nhật (diff cũ → mới) / Lỗi & cảnh báo / Bỏ qua** và **Tác động số dư buổi (`soBuoiConLai`)** của từng học viên.
4. Cho phép bật/tắt chế độ cập nhật dòng Lark (mặc định tắt — chỉ nhập mới; **không bao giờ ghi đè dòng HLV chấm tay trên NocoEdu**) và tích bỏ chọn từng dòng trước khi bấm **Xác nhận nhập**.

---

## 2. Kiến trúc tổng thể (Phương án 1 — Stateless Hybrid)

### 2.1. Giải nén `.base` phía trình duyệt + Payload tối thiểu

- **Module thuần dùng chung:** `shared/edu-lark-base.ts`
  - Nhận đối tượng JSON đã giải nén từ `gzipSnapshot` (độc lập DOM/Node, dùng chung cho cả trình duyệt và unit test / server).
  - Gộp/khử trùng các chunk trùng `table.meta.id`.
  - Giải mã đầy đủ các kiểu cột thực tế trong `.base`:
    - `type 1` (text segments) → chuỗi ghép
    - `type 2` (number) → số
    - `type 3 / 4` (single/multi select `opt...`) → tra cứu nhãn qua `field.property.options`
    - `type 5` (date ms) → số ms / ngày `YYYY-MM-DD` (múi giờ Việt Nam `Asia/Ho_Chi_Minh`, tránh lệch UTC)
    - `type 7` (checkbox) → boolean
    - `type 18 / 21` (link `rec...`) → giữ cả mảng `recordIds` lẫn danh sách tên hiển thị tra cứu từ bảng đích (`LopHoc`, `HocVien`...)
    - `type 1005` (auto-number) → ghép `sequence`/`number` thành chuỗi mã học viên
  - Tự động nhận diện các bảng điểm danh (khớp `/^\d{4} Nhận xét mỗi buổi$/u` hoặc có đủ các cột ngày học + học viên + lớp + có mặt).
- **Trình duyệt (`client/pages/edu/diem-danh/lark-base-reader.ts`):**
  - Đọc file `.base` (giới hạn 25 MB), kiểm tra hỗ trợ `DecompressionStream('gzip')`, giải nén `gzipSnapshot` hoàn toàn trong RAM của trình duyệt.
  - Chỉ gửi lên server **đúng các dòng điểm danh sau khi lọc** (tối đa 5.000 dòng/lượt) cùng thông tin tra cứu tối thiểu (`lopRecordId`, `lopTen`, `hocVienRecordId`, `hocVienMa`, `hocVienTen`). Các bảng khác (`Contact`, `Deal HP`, `Tổng Deal`...) không bao giờ rời khỏi máy người dùng.

### 2.2. Phân quyền & Phạm vi dữ liệu

- **Vị trí giao diện:** Tab thứ 3 **"Nhập từ Lark Base"** trong `/diem-danh?tab=nhap-lark` (`client/pages/edu/diem-danh/index.tsx`).
- **Quyền truy cập:** Yêu cầu đồng thời `edu.diemDanh` (`record`), `edu.buoiHoc` (`manage`) và `edu.hocVien` (`import`).
  - **Quản trị (`edu_quan_tri`):** Toàn bộ cơ sở.
  - **Quản lý cơ sở (`edu_quan_ly_co_so`):** Chỉ các lớp, buổi học, học viên thuộc phạm vi cơ sở được giao (`MY_BRANCHES`); lớp/học viên ngoài cơ sở bị báo không tìm thấy (không lộ thông tin cơ sở khác).
  - **HLV (`edu_hlv`) & Kế toán (`edu_ke_toan`):** Ẩn tab trên giao diện và bị từ chối `403` trên API.

---

## 3. Thiết kế Backend & Hợp đồng API

### 3.1. Endpoints (`server/routes/edu-nhap-lark-base.ts`)

Đăng ký vào `server/routes/index.ts`, có `auth.required()`, kiểm tra đủ 3 quyền trên, validate bằng `apiValidator()` và khai báo `describeRoute()`.

1. `POST /diemDanh/nhapLarkBase/xemTruoc`
   - **Input:**
     ```ts
     {
       baseTen?: string;
       bangTen: string;
       capNhatDongLark?: boolean; // mặc định false
       dong: Array<{
         recordId: string;
         ngay: string | null;          // YYYY-MM-DD hoặc text ngày
         lopRecId?: string | null;
         lopTen?: string | null;
         hocVienRecId?: string | null;
         hocVienMa?: string | null;
         hocVienTen?: string | null;
         coMatRaw: string | number | boolean | null;
         lamBtvnRaw?: string | number | boolean | null;
         yThucRaw?: string | number | null;
         nhanXet?: string | null;
         keHoachDay?: string | null;
         kienThucMoi?: string | null;
         giaoBtvn?: string | null;
         keHoachBuoiSau?: string | null;
       }>; // 1..5000 dòng
     }
     ```
   - **Behavior:** Chỉ đọc qua policy của người gọi, không ghi DB. Trả về:
     - `tongKet`: `{ tongDong, moi, capNhat, boQua, loi, buoiMoi, soHocVienDoiSoDu }`
     - `cacDong`: danh sách dòng đã đối chiếu gồm `recordId`, `phanLoai` (`moi | cap_nhat | bo_qua | loi`), `maLoi`/`lyDoBoQua`, thông tin lớp/học viên/buổi khớp được, trạng thái điểm danh chuẩn hóa, `buoiMoi: boolean`, `thayDoiSoBuoi` (số buổi trừ tăng/giảm của riêng dòng này), và mảng `khacBiet` (`{ truong, truoc, sau }`) nếu là `cap_nhat`.
     - `tacDongSoDu`: danh sách học viên có thay đổi số dư (`hocVienId`, `ma`, `hoTen`, `lopTen`, `soBuoiTruoc`, `thayDoi`, `soBuoiSau`, `canhBao`).

2. `POST /diemDanh/nhapLarkBase/xacNhan`
   - **Input:** Giống `/xemTruoc` + `selectedRecordIds: string[]` (tập con các `recordId` người dùng giữ tích chọn).
   - **Behavior:**
     - Chạy dưới khóa đồng thời `edu:nhap-lark-base` (`concurrency.createSynchronous`, tránh bấm đúp/tranh chấp số dư).
     - Tính lại kế hoạch từ trạng thái CSDL mới nhất ngay trong transaction (chống dữ liệu cũ từ lúc preview).
     - Lọc chỉ xử lý các dòng có `recordId` nằm trong `selectedRecordIds` và phân loại hợp lệ (`moi`, hoặc `cap_nhat` khi `capNhatDongLark = true`).
     - Tạo các `eduBuoiHoc` còn thiếu trong phạm vi người gọi (`trangThai = 'da_diem_danh'`, giờ lấy từ `eduLopLich` theo thứ hoặc `00:00–00:00`, ghi `lockSessionRule`).
     - Ghi từng dòng điểm danh bằng `saveAttendanceRow` (`server/edu/balance.ts`) để đảm bảo tính số dư qua `moveBalance`, ghi `eduSoDuNhatKy`, `eduDiemDanhNhatKy`, đồng bộ `syncAttendancePoints`.
     - Ghi bổ sung các cột không nằm trong `FIELDS.diemDanh.write`:
       - `eduDiemDanh.externalId = rec...` (cho dòng mới tạo; dòng cập nhật vốn đã có `externalId` của Lark).
       - `eduDiemDanh.yThucDiem` (nếu Lark có giá trị hợp lệ 0–10).
       - 4 cột nội dung buổi học của `eduBuoiHoc` (`keHoachDay`, `kienThucMoi`, `giaoBtvn`, `keHoachBuoiSau`) khi có nội dung không rỗng.
     - Ghi 1 dòng nhật ký vào `eduNhapLarkNhatKy` (`tongKet.nguon = 'lark_base_diem_danh'`, **chỉ chứa số đếm và mã lỗi**, không bao giờ lưu tên/SĐT học viên).
     - Trả về tóm tắt kết quả: `{ buoiDaTao, diemDanhMoi, diemDanhCapNhat, boQua, loi, hocVienDoiSoDu, tuNgay, denNgay }`.

### 3.2. Quy tắc nghiệp vụ chi tiết (`server/edu/lark-base-diem-danh.ts`)

- **Ghép lớp:** `externalId === lopRecId` → fallback tên lớp chuẩn hóa (NFC, trim, lowercase, gom khoảng trắng) trong phạm vi người gọi.
- **Ghép học viên:** `externalId === hocVienRecId` → `externalCode === hocVienMa` → tên chuẩn hóa trong lớp đã khớp (nếu có >1 học viên trùng tên trong lớp → lỗi `AMBIGUOUS_STUDENT`).
- **Trạng thái điểm danh:** tái sử dụng `attendanceFromCode` (`1` → `co_mat`, `0`/`FALSE` → `vang_co_phep` theo quy tắc hiện tại của `ATTENDANCE_CODES`; mở rộng nhận biết chuỗi chuẩn hóa nếu có trong bảng điểm danh: `co_mat`, `vang_co_phep`, `vang_khong_phep`, `hoc_bu`, `hoc_thu`, `tang`).
- **Bảo vệ dòng HLV chấm tay:** Nếu `(buoiHocId, hocVienId)` đã có trong `eduDiemDanh` và `externalId === null` (tức HLV chấm trực tiếp trên NocoEdu) → luôn phân loại `bo_qua` với mã `MANUAL_ATTENDANCE_PROTECTED`, không bao giờ ghi đè dù bật `capNhatDongLark`.
- **Dòng lịch sử `tinhVaoSoDu = false`:** Nếu cập nhật dòng cũ có `tinhVaoSoDu = false`, `saveAttendanceRow` giữ nguyên `soBuoiDaTru` và không làm dịch chuyển số dư; mô phỏng ở bước xem trước áp dụng đúng quy tắc này để số dự kiến khớp 100% với số ghi thật.
- **Trùng dòng trong cùng file:** Nếu 2 dòng trong file trỏ cùng `(lopId, ngay, hocVienId)` → dòng sau (hoặc cả nhóm nếu khác giá trị) báo lỗi `DUPLICATE_IN_FILE`.

---

## 4. Thiết kế Giao diện trực quan (Frontend)

### 4.1. Cấu trúc tệp

- `client/pages/edu/diem-danh/index.tsx`: thêm tab `nhap-lark` khi người dùng thỏa đủ 3 quyền (`useCan`).
- `client/pages/edu/diem-danh/lark-base-reader.ts`: đọc file `.base` bằng `DecompressionStream('gzip')`, gọi `shared/edu-lark-base.ts`, trích xuất payload tối giản theo bảng và bộ lọc.
- `client/pages/edu/diem-danh/nhap-lark-base-tab.tsx`: giao diện 3 bước + màn hình xem trước 5 tab + thanh xác nhận cố định + hộp thoại xác nhận cuối + giao diện thẻ trên điện thoại.
- `client/locales/edu-copy.ts`: bổ sung đầy đủ chuỗi i18n (`vi-VN`, `en-US`, `zh-CN`) dưới nhóm `edu.diemDanh.larkImport.*`.

### 4.2. Trải nghiệm người dùng

1. **Bước 1 — Chọn file `.base`:** Vùng kéo-thả / chọn tệp `.base`, hiển thị tên Base, dung lượng, số bảng, nút đổi file.
2. **Bước 2 — Chọn bảng & Bộ lọc:**
   - Chọn bảng (tự chọn bảng điểm danh năm mới nhất, gắn badge gợi ý cho bảng điểm danh).
   - Chọn khoảng ngày (`DatePicker` chuẩn `client/components/date-picker.tsx`) + nút nhanh (_7 ngày gần nhất / Tháng này / Toàn bộ bảng_).
   - Lọc theo lớp trong bảng.
   - Công tắc **"Cập nhật dòng đã nhập từ Lark nếu có thay đổi"** (mặc định tắt).
   - Nút **"Xem trước dữ liệu"** (`PendingButton`).
3. **Bước 3 — Xem trước trực quan:**
   - Hàng thẻ KPI tóm tắt (bấm vào thẻ chuyển thẳng tới tab tương ứng).
   - 5 tab: **Sẽ nhập mới**, **Sẽ cập nhật (diff)**, **Tác động số dư buổi**, **Lỗi & cảnh báo**, **Đã có / Bỏ qua**.
   - Tích chọn/bỏ chọn từng dòng hoặc chọn tất cả trong tab _Sẽ nhập mới_ và _Sẽ cập nhật_; tab **Tác động số dư buổi** tự tính lại theo thời gian thực khi người dùng tích/bỏ chọn dòng.
   - Thanh xác nhận dính đáy màn hình + hộp thoại xác nhận cuối trước khi gọi `/xacNhan`.
   - Sau khi nhập thành công: hiển thị thẻ tổng kết số buổi tạo mới, số dòng thêm/cập nhật và nút mở nhanh sang tab **Sổ điểm danh** với đúng khoảng ngày vừa nhập.
   - Mobile (`< md`): chuyển bảng thành thẻ dọc rõ ràng, dễ thao tác chạm.

---

## 5. Kế hoạch kiểm thử & Xác minh

1. **Unit test bộ giải mã `.base`** (`tests/server/edu-lark-base-parser.test.ts`):
   - Giải mã JSON snapshot hợp lệ, gộp chunk trùng `tableId`, giải mã đủ kiểu ô (`text`, `number`, `select`, `date`, `checkbox`, `link`, `auto-number`), nhận diện bảng điểm danh, bắt lỗi file sai cấu trúc.
2. **Server integration test** (`tests/server/edu-nhap-lark-base.test.ts`):
   - Phân quyền 4 vai trò: Admin (200), Quản lý cơ sở (200 trong cơ sở, lớp ngoài cơ sở báo `UNKNOWN_CLASS`), HLV (403), Kế toán (403).
   - `/xemTruoc` không tạo/sửa bất kỳ bản ghi nào trong CSDL.
   - Nhập mới: tạo `eduBuoiHoc` (`da_diem_danh`, `lockSessionRule`), tạo `eduDiemDanh` (kèm `externalId`, `yThucDiem`), cập nhật 4 cột nội dung buổi, trừ đúng `soBuoiConLai`, ghi `eduSoDuNhatKy` + `eduNhapLarkNhatKy` (không chứa PII).
   - Bỏ chọn một phần dòng (`selectedRecordIds`): chỉ nhập đúng dòng được chọn.
   - Nhập lại lần 2: chế độ mặc định bỏ qua 100% (idempotent); bật `capNhatDongLark` chỉ cập nhật dòng có thay đổi và ghi `eduDiemDanhNhatKy` + điều chỉnh chênh lệch số dư.
   - Bảo vệ tuyệt đối dòng HLV chấm tay (`externalId = null`): luôn phân loại `bo_qua` (`MANUAL_ATTENDANCE_PROTECTED`), không ghi đè.
   - Dòng lỗi (thiếu ngày, trạng thái lạ, trùng dòng trong file, trùng tên học viên mơ hồ).
3. **Client test** (`tests/client/edu-nhap-lark-base.test.tsx`):
   - Ẩn tab với HLV/Kế toán; hiện tab với Admin/Quản lý cơ sở.
   - Luồng tải file `.base` giả lập (gzipped snapshot) → chọn bảng → lọc → xem trước 5 tab → bỏ chọn dòng thấy số đếm & tác động số dư cập nhật → xác nhận nhập → hiện kết quả thành công.
4. **Kiểm tra chất lượng phạm vi thay đổi:**
   - Chạy vitest trên 3 file test mới + test liên quan (`edu-diem-danh.test.tsx`, `client-routes.test.ts`).
   - Chạy `oxlint`, `tsc --noEmit` và script kiểm tra UI components cho các tệp bị chạm.
