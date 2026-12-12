# Kế hoạch tính năng chọn buổi học đưa vào kỳ nộp học phí (2026-12-12)

Trạng thái: **Đã hoàn thành triển khai và kiểm thử tự động (12/12/2026)**.

## 1. Bối cảnh và hiện trạng

Hiện tại trong NocoEdu, việc xác định một buổi học (`eduDiemDanh`) thuộc kỳ nộp học phí nào (`eduGoiHoc`) đang được tính hoàn toàn tự động theo thứ tự **vào trước ra trước (FIFO)** khi đọc (`server/edu/phan-bo-goi.ts` và `server/edu/phan-bo-doc.ts`), **chưa lưu cột gắn kỳ trên từng buổi điểm danh** và **chưa có tính năng chọn một hoặc nhiều buổi học để đưa vào một kỳ nộp học phí bất kỳ**.

Trong thực tế vận hành và đối soát với phụ huynh:

- Nhiều học viên có nhiều kỳ học phí, cần chọn rõ 1 hoặc nhiều buổi học thuộc đúng kỳ nộp học phí tương ứng (ví dụ: chuyển buổi từ kỳ này sang kỳ khác, đưa buổi vượt gói vào một kỳ cụ thể, hoặc đối soát lại buổi tồn của từng kỳ như cách bảng `Deal HP` trên Lark trước đây hoạt động).
- Khi buổi học được đưa vào đúng kỳ, **số buổi đã học (`daDung`)** và **số buổi tồn (`conLai = soBuoi - daDung`)** của kỳ học phí đó mới phản ánh chính xác thực tế.

## 2. Mục tiêu và nguyên tắc thiết kế

1. **Cho phép chọn 1 hoặc nhiều buổi học đưa vào bất kỳ kỳ nộp học phí nào đang hiệu lực** của cùng học viên, hoặc **trả về tự động (FIFO)** khi không muốn gắn tay nữa.
2. **Tương thích hoàn toàn với dữ liệu và quy trình hiện có**:
   - Mọi buổi điểm danh mặc định có `goiHocId = null` → tiếp tục tự động phân bổ theo FIFO như hiện nay, không bắt buộc nhân sự phải gắn tay từng buổi hằng ngày.
   - Các buổi đã được gắn tay (`goiHocId` khác `null`) sẽ được **ưu tiên tính vào đúng kỳ đã chọn trước**; các buổi chưa gắn tay (`goiHocId = null`) tiếp tục phân bổ FIFO vào phần chỗ còn trống của các kỳ theo thứ tự thời gian.
3. **Tính buổi tồn chính xác và giữ nguyên bất biến số dư**:
   - Với mỗi kỳ: `daDung = tổng số buổi gắn tay vào kỳ + tổng số buổi FIFO lấp vào kỳ`, `conLai (buổi tồn) = soBuoi - daDung`.
   - Nếu người dùng chủ động gắn nhiều buổi hơn `soBuoi` của kỳ đó để đối soát, hệ thống cảnh báo rõ trên giao diện và cho phép lưu (`conLai` sẽ âm, phản ánh đúng số buổi học vượt của riêng kỳ đó); FIFO không bao giờ tự đổ thêm vào kỳ đã đủ hoặc vượt `soBuoi`.
   - Tổng bất biến toàn học viên luôn được bảo toàn: $\sum \text{conLai}_i - \text{vuotSoDu} = \text{soBuoiConLai}$.
   - Không làm thay đổi `eduHocVien.soBuoiConLai` hay ghi thêm dòng thừa vào `eduSoDuNhatKy`, vì việc gắn buổi vào kỳ nào chỉ phân bổ các buổi đã trừ vào từng kỳ học phí chứ không cộng/trừ thêm tổng buổi của học viên.
4. **Ràng buộc nghiệp vụ chặt chẽ**:
   - Chỉ gắn buổi có trừ buổi (`soBuoiDaTru > 0`). Các buổi không trừ buổi (`hoc_thu`, `tang`, `vang_co_phep` không trừ…) không thuộc kỳ nào và bị từ chối ở cả giao diện lẫn máy chủ (`EDU_SESSION_NOT_DEDUCTED`).
   - Buổi học và kỳ học phí phải thuộc **cùng một học viên** và kỳ phải đang ở trạng thái **`hieu_luc`**.
   - Nếu một kỳ sau này bị hủy (`trangThai !== 'hieu_luc'`), thuật toán phân bổ tự động bỏ qua gắn tay cũ trỏ tới kỳ đã hủy và trả buổi đó về FIFO để không làm mất buổi trừ.

## 3. Thiết kế cơ sở dữ liệu

- Migration mới: `database/main/migrations/202612120001_edu_diem_danh_goi_hoc.ts`
  - Thêm cột `goiHocId` (`integer`, `nullable: true`) vào bảng `eduDiemDanh`.
  - Thêm chỉ mục `ix_edu_diem_danh_goi_hoc` trên `eduDiemDanh(goiHocId)`.
  - `down()` xóa chỉ mục và xóa cột `goiHocId`.
- Không thêm ràng buộc khóa ngoại vật lý để giữ nguyên thứ tự bảng trong `BACKUP_TABLES` (`eduDiemDanh` đứng trước `eduGoiHoc`) và tương thích ngược hoàn toàn với mọi tệp sao lưu JSON hiện có; tính toàn vẹn được kiểm tra chặt trong giao dịch ở tầng máy chủ.
- Không đưa `goiHocId` vào `FIELDS.diemDanh.write` để tránh ghi trực tiếp qua Record API bỏ qua kiểm tra cùng học viên / trạng thái kỳ / buổi có trừ.

## 4. Thiết kế máy chủ (API & phân bổ)

### 4.1 Thuật toán phân bổ (`server/edu/phan-bo-goi.ts` và `server/edu/phan-bo-doc.ts`)

- `DeductionInput` thêm trường tùy chọn `goiHocId?: number | null`.
- `Allocation` thêm cờ tùy chọn `ganTay?: boolean`.
- `fromLedger` nhận thêm bảng ánh xạ `pinnedPackage?: ReadonlyMap<number, number>` (từ `eduDiemDanh.goiHocId` đọc trong `sessionsOf`).
- `allocateFifo` chạy hai lượt:
  1. **Lượt 1 (Gắn tay):** với các lần trừ có `goiHocId` trỏ tới kỳ đang hiệu lực, cộng trực tiếp vào `used[target]` và đẩy vào `taken[target]` với `ganTay: true`.
  2. **Lượt 2 (Tự động FIFO):** với các lần trừ còn lại, lấp vào kỳ sớm nhất còn chỗ (`used[cursor] < soBuoi`); dư đưa vào `vuotSoDu`.
  3. Sắp xếp lại `cacLanTru` trong từng kỳ theo thứ tự thời gian buổi học (`thoiDiem`, `thuTu`) để danh sách buổi trong kỳ và phiếu báo phụ huynh luôn gọn theo ngày.

### 4.2 Endpoint mới: `POST /goiHoc/ganBuoiHoc` (`server/routes/edu-hoc-phi.ts`)

- **Quyền:** `needs('edu.goiHoc', 'manage')` + bắt buộc có quyền `view` trên `edu.hocVien`, `edu.diemDanh`, `edu.soDu` (kiểm tra phạm vi dữ liệu cho từng bản ghi: học viên, gói học, từng dòng điểm danh).
  - Quản trị, Kế toán: dùng cho mọi học viên.
  - Quản lý cơ sở: chỉ dùng cho học viên/gói/điểm danh trong cơ sở mình quản lý (ngoài phạm vi trả `404`).
  - HLV: bị từ chối `403` (không xem/quản lý học phí).
  - Không cần thêm permission set hay seed quyền mới.
- **Kiểm toán:** gắn `describeAudit({ resource: 'eduDiemDanh', action: 'assignSessionsToPackage', resolveTargets: auditedTargets })`.
- **Đầu vào:**
  ```json
  {
    "hocVienId": 7,
    "goiHocId": 42,
    "diemDanhIds": [21, 22],
    "boGanIds": [20]
  }
  ```
  - `goiHocId`: `id` của kỳ đích hoặc `null` (trả các buổi trong `diemDanhIds` về tự động FIFO).
  - `diemDanhIds`: danh sách ID điểm danh cần gắn vào `goiHocId` (hoặc gỡ về `null`), tối đa 200.
  - `boGanIds` (tùy chọn): danh sách ID điểm danh cần gỡ gắn tay về `null` trong cùng một giao dịch (dùng cho hộp thoại "Chọn buổi cho kỳ" khi vừa chọn thêm vừa bỏ chọn buổi đã gắn tay), không được trùng với `diemDanhIds`. Tổng `diemDanhIds.length + boGanIds.length >= 1`.
- **Đầu ra:**
  - `hocVienId`, `goiHocId`, `soBuoiGan`, `soBuoiBoGan`, và thông tin cập nhật tức thì của kỳ đích (`ky`: `{ goiHocId, soBuoi, daDung, conLai }` nếu `goiHocId !== null`).

### 4.3 Cập nhật dữ liệu trả về của các API đọc

- `POST /hocVien/hoSo360` (`server/routes/edu-ho-so.ts`):
  - Mỗi dòng `buoiHoc[]` trả thêm `goiHocId: number | null` (kỳ thực tế đang tính) và `ganTayGoiHocId: number | null` (khác `null` nếu đang gắn tay).
  - Mỗi kỳ trong `hocPhi.cacKy[]` trả thêm `soBuoiGanTay: number`.
- `POST /goiHoc/chiTiet` (`server/routes/edu-hoc-phi.ts`):
  - Mỗi buổi trong `cacBuoi[]` trả thêm `ganTay: boolean`.

## 5. Thiết kế giao diện (Quick change theo `ui-workflow.md`)

Mở rộng trang **Hồ sơ học viên 360°** (`/hoc-vien/:id`) tại hai điểm thao tác tự nhiên nhất, dùng lại các thành phần sẵn có (`Table`, `Checkbox`, `Dialog`, `StatusBadge`, `Button`, `SelectField`):

1. **Tab "Buổi học" (`client/pages/edu/hoc-vien-chi-tiet/buoi-hoc.tsx`) — chọn từ danh sách buổi:**
   - Khi người dùng có quyền `edu.goiHoc` `manage` và học viên có ít nhất 1 kỳ học phí thật (`goiHocId !== null`):
     - Thêm cột hộp kiểm chọn từng buổi (chỉ bật với buổi có `soBuoiDaTru > 0`; buổi không trừ buổi bị khóa kèm chú thích) và hộp kiểm chọn tất cả buổi hợp lệ trên trang hiện tại. Giữ lựa chọn khi chuyển trang / lọc để chọn nhiều buổi dễ dàng.
     - Thanh thao tác hàng loạt khi đã chọn ≥ 1 buổi: hiển thị `Đã chọn N buổi`, nút **Đưa vào kỳ học phí**, nút **Trả về tự động** (khi có ít nhất 1 buổi đang gắn tay), và **Bỏ chọn**.
     - Hộp thoại **Đưa buổi học vào kỳ học phí** (`AssignSessionsToTermDialog` trong `gan-ky-dialog.tsx`): chọn kỳ đích (hoặc tự động FIFO), xem trước trực tiếp `Đã học` và **Buổi tồn** dự kiến của kỳ đích (cảnh báo nếu vượt buổi khiến buổi tồn âm).
     - Cột **Thuộc kỳ** hiển thị thêm nhãn nhỏ `Gắn tay` khi buổi đó được gắn thủ công.
2. **Tab "Học phí" (`client/pages/edu/hoc-vien-chi-tiet/hoc-phi.tsx`) — chọn từ từng kỳ nộp học phí:**
   - Bổ sung cột **Buổi tồn** (`term.conLai`) ngay cạnh cột **Đã học** trong bảng "Các kỳ học phí" (tô nổi bật theo trạng thái tồn âm / sắp hết / còn nhiều).
   - Mỗi kỳ thật (`term.goiHocId !== null`) có thêm nút **Chọn buổi** (khi có quyền quản lý gói) mở hộp thoại **Chọn buổi học cho kỳ** (`PickTermSessionsDialog`):
     - Thanh tổng quan cập nhật trực tiếp: `Số buổi của kỳ` · `Đã học dự kiến` · **`Buổi tồn dự kiến`**.
     - Bộ lọc nhanh (`Tất cả`, `Đang ở kỳ này`, `Chưa gắn tay / Vượt gói`, `Ở kỳ khác`) và danh sách cuộn được các buổi có trừ buổi kèm trạng thái hiện tại (`Gắn tay`, `Tự động`, `Vượt gói`).
     - Lưu một lần duy nhất cả buổi mới chọn gắn vào kỳ lẫn buổi đã bỏ gắn tay khỏi kỳ.
3. **Phiếu báo phụ huynh (`phieu-bao/model.ts`) & Tổng quan (`tong-quan.tsx`):**
   - Cập nhật kiểm tra `term.conLai <= 0` để xử lý mượt trường hợp kỳ bị gắn vượt buổi (buổi tồn âm), tô màu `text-destructive` cho buổi tồn âm trên Tổng quan.
4. **Bố cục điện thoại:**
   - Thanh chọn hàng loạt và bộ lọc tự xuống dòng (`flex-wrap`), danh sách buổi trong hộp thoại cuộn dọc gọn trong `max-h-[85vh]` để chân hộp thoại (Hủy / Lưu) luôn hiện trên màn hình 375×667.

## 6. Kế hoạch kiểm thử và xác minh

1. **Migration test:** bổ sung ca kiểm thử `up`/`down` cho `202612120001_edu_diem_danh_goi_hoc` trong `tests/database/edu-migrations.test.ts`.
2. **Unit test phân bổ:** bổ sung các ca gắn tay 1 buổi / nhiều buổi, gắn vượt số buổi (buổi tồn âm + giữ nguyên bất biến số dư), kỳ bị hủy rơi về FIFO, sắp xếp theo ngày trong `tests/server/edu-phan-bo-goi.test.ts`.
3. **Integration test máy chủ:** bổ sung `tests/server/edu-gan-buoi-ky.test.ts` kiểm tra đủ: 401 chưa đăng nhập, 403 HLV, 404 ngoài phạm vi cơ sở (Quản lý cơ sở), Kế toán/Quản trị gắn thành công, từ chối buổi không trừ / khác học viên / kỳ đã hủy, cập nhật chính xác `daDung` và `conLai` (buổi tồn) trong `/goiHoc/ganBuoiHoc`, `/goiHoc/chiTiet` và `/hocVien/hoSo360`, đồng thời kiểm tra gỡ gắn tay (`goiHocId: null` và `boGanIds`).
4. **Component test giao diện:** mở rộng `tests/client/edu-detail.test.tsx` kiểm tra chọn nhiều buổi ở Tab Buổi học đưa vào kỳ, cột Buổi tồn và hộp thoại Chọn buổi ở Tab Học phí, và ẩn nút/checkbox với người không có quyền `edu.goiHoc` `manage`.
5. **Kiểm tra tĩnh:** `oxlint`, `prettier --check`, `tsc --noEmit`, `tests/server/edu-backup-guard.test.ts`, `tests/project/agents-md.test.ts`.

## 7. Kết quả triển khai và kiểm thử

| Hạng mục kiểm tra                                                                                                                 | Kết quả           |
| --------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `tests/database/edu-migrations.test.ts` (28 ca, gồm `202612120001_edu_diem_danh_goi_hoc` up/down)                                 | 28/28 qua         |
| `tests/server/edu-phan-bo-goi.test.ts` (thuật toán phân bổ gắn tay + FIFO + bảo toàn số dư)                                       | 10/10 qua         |
| `tests/server/edu-gan-buoi-ky.test.ts` (401/403/404, Kế toán/Quản trị/Quản lý cơ sở, validation, gắn/bỏ gắn)                      | 3/3 qua           |
| `tests/server/edu-goi-hoc-chi-tiet.test.ts`, `edu-ho-so.test.ts`, `edu-backup-guard.test.ts`                                      | qua toàn bộ       |
| `tests/client/edu-detail.test.tsx` (chọn nhiều buổi ở Tab Buổi học, cột Buổi tồn + hộp thoại Chọn buổi ở Tab Học phí, phân quyền) | 13/13 qua         |
| `tests/client/edu-phieu-bao.test.ts`, `tests/project/agents-md.test.ts`                                                           | 12/12 và 3/3 qua  |
| `pnpm typecheck` (`tsc -b`), `oxlint --type-aware --deny-warnings`, `prettier --check`                                            | 0 lỗi, 0 cảnh báo |

**Chưa kiểm trên trình duyệt thật / PostgreSQL:** kiểm thử trực quan trên trình duyệt (điện thoại 375px / 412px, giao diện sáng/tối) và chạy migration trên PostgreSQL production cần thực hiện khi khởi chạy ứng dụng có phiên đăng nhập thật.
