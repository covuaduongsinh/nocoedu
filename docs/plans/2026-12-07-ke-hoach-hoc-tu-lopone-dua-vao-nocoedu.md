# Kế hoạch học tinh hoa LopOne đưa vào NocoEdu (07/12/2026)

Mã: PLAN-DSC-EDU-LOPONE-12 · Người viết: RE – Khảo sát & Đặc tả (phòng Công nghệ) · Trạng thái: **ĐÃ DUYỆT – Thầy Tường duyệt 07/12/2026, lệnh "duyệt luôn và triển khai ngay"**. Cập nhật 07/12/2026: Thầy đã chốt 7 câu hỏi L0 (xem mục 7); UX đã phác màn MVP; COS Công nghệ đã duyệt kèm 4 điểm sửa (đã sửa). Thầy đã chốt U1–U6 chiều 07/12 (mục 7b) và gửi lại bảng 3 gói học phí hiện hành (mục 7c). Thầy duyệt toàn bộ kế hoạch tối 07/12/2026 (không chờ lượt duyệt 20:00) và cho triển khai ngay: Dev bắt đầu L1 ngay, L2 + L3 theo thứ tự ở mục 5; L4–L7 Thầy xem lại sau MVP. Mỗi giai đoạn vẫn qua QA và Thầy duyệt trước khi lên production.

Tài liệu gồm hai phần. Phần I đặc tả những gì LopOne làm, viết bằng lời của DSC. Phần II là kế hoạch đưa các ý hay vào NocoEdu theo đúng mô hình đang chạy của CLB: số buổi còn lại và các gói buổi trừ dần.

---

## Phần I. Đặc tả khảo sát

### 1. Mục tiêu và đối tượng khảo sát

| Mục          | Nội dung                                                                                                                                                                                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Đối tượng    | LopOne, phần mềm quản lý trung tâm/lớp học dạng SaaS của CTCP Giáo dục ANNA (MST 4201960825)                                                                                                                                                                      |
| Bản quan sát | Tenant `covuaduongsinh.lopone.com` của chính DSC (Thầy đã đăng ký và đăng nhập). Bundle web `assets/pages-6c1a623538a4/index-D383TMNH.js` (~9,4 MB). Hướng dẫn công khai tại `lopone.com/huong-dan/` (bài viết tháng 10–11/2026)                                  |
| Ngày xem     | 07/12/2026                                                                                                                                                                                                                                                        |
| Cách xem     | Chỉ xem như người dùng bình thường: màn hình Tổng quan trên Chrome của Thầy, file JS/cấu hình mà trang tự tải, các bài hướng dẫn công khai. Không tạo hay sửa dữ liệu trên LopOne, không gọi API ngoài luồng dùng bình thường, không vượt đăng nhập hay Turnstile |
| Mục tiêu     | Rút ra những quy tắc nghiệp vụ và cách tổ chức đáng học, để NocoEdu tự làm phiên bản của DSC. **Không** chuyển CLB sang LopOne và **không** chép giao diện                                                                                                        |

Lưu ý: trên LopOne, tenant của DSC mới xong 1/8 bước khởi tạo (chỉ có Cơ sở) nên gần như chưa có dữ liệu. Các màn hình lớp, học phí, sổ quỹ, chấm công chưa xem được khi có dữ liệu thật. Phần mô tả các màn đó dựa trên bundle và hướng dẫn công khai, và được ghi mức chắc chắn ở mục 3.

### 2. Tính năng

#### 2.1 Kiến trúc tổng thể

- **Một ứng dụng React (SPA) cho mỗi trung tâm**, chạy trên tên miền con `<tên>.lopone.com`. Đăng nhập qua Supabase Auth (`auth.lopone.com`) có Google và Cloudflare Turnstile.
- **Một cổng lệnh duy nhất** (`/api/workspace-command`). Mỗi lệnh có tên dạng `<mô-đun>.command.<hành-động>`, kèm:
  - `operationId` để chống ghi trùng: gửi lại thì trả về kết quả cũ (`replayed`).
  - Chế độ `dispatch` / `resume` / `reconcile` / `abandon`.
  - Schema cho yêu cầu, kết quả thành công và kết quả lỗi, được kiểm ở cả trình duyệt (AJV).
- Dữ liệu đọc đi qua `<mô-đun>.read.<x>` và `bootstrap.*`. Múi giờ cố định `Asia/Ho_Chi_Minh`, tiền tệ VND.
- **Hai loại tài khoản:**
  - Chủ trung tâm (owner).
  - Nhân viên (staff), cấp quyền qua "mẫu vai trò". Có sẵn hai mẫu: nhân viên và giáo viên.
- Nhân viên có các màn hình gọn riêng: điểm danh hôm nay, chấm công hôm nay, thống kê công của mình, sổ đầu bài.
- **Kết nối AI qua MCP, chỉ đọc**, để trợ lý AI tra cứu dữ liệu trung tâm.

#### 2.2 Khởi tạo trung tâm: 8 bước

Một thanh tiến độ 8 bước: Trung tâm → Cơ sở → Trình độ → Chương trình → Ca học → Phòng học → Nhân sự → Lớp học. Các bước làm theo thứ tự nào cũng được, và trang luôn nhắc "bước nên làm tiếp" cùng những thứ còn thiếu để mở được lớp đầu tiên.

Danh mục nền:

- **Chương trình:** học phí mặc định, số buổi mỗi khóa, số phút mỗi buổi.
- **Ca học:** khung giờ cố định, độ dài bằng một buổi; tạo xong không sửa giờ; nhiều lớp dùng chung.
- **Phòng học.**
- **Trình độ.**
- **Cơ sở:** một cơ sở được đặt làm mặc định.
- **Ngày nghỉ của trung tâm:** tạo được và hủy được.
- **Khuyến mãi.**
- **Mẫu bảng lương.**
- **Mẫu in.**

Mọi danh mục dùng cặp lệnh lưu trữ/khôi phục (`archive`/`activate`) thay cho xóa.

#### 2.3 Lớp học và lịch

- Lịch tuần của lớp là danh sách bộ (thứ, ca, phòng). Ngày khai giảng đã chốt thì không đổi.
- Lớp đã có điểm danh hoặc học phí chỉ đổi được ca và phòng, theo chế độ `metadata_only`. Muốn đổi lịch gốc phải chọn `baseline_reset`.
- Lịch từng ngày được sinh từ lịch tuần trừ ngày nghỉ của trung tâm.
- **Buổi học có loại:**
  - thường;
  - học bù;
  - phụ đạo;
  - học thử;
  - tạo tay.
- **Buổi học có trạng thái:**
  - đã lên lịch;
  - đã dạy;
  - hủy;
  - hoãn;
  - vô hiệu.
- **Điểm danh có 5 trạng thái:**
  - có mặt;
  - nghỉ có phép;
  - nghỉ không phép;
  - đi muộn;
  - chưa điểm danh.
- Không điểm danh cho ngày tương lai. Giáo viên chỉ điểm danh được buổi của hôm nay.
- **Nghỉ có phép có tùy chọn "kéo dài kỳ"**: kỳ học phí được nối thêm một buổi để bù.
- Buổi rơi vào ngày nghỉ của trung tâm thì không điểm danh và không trừ.

#### 2.4 Học phí theo kỳ

- **Kỳ** = N buổi (lấy từ chương trình), đếm trên lịch của lớp.
  - Ngày kết thúc kỳ tự lùi ra nếu trong kỳ có ngày nghỉ của trung tâm.
  - Kỳ sau bắt đầu ở buổi kế tiếp.
- Ngày vào lớp phải trùng một buổi học của lớp và không sớm hơn ngày khai giảng.
- Đơn giá một buổi = học phí khóa / số buổi.
- **Đóng nhiều khóa một lần** = học phí × số khóa. Có thể áp **một** khuyến mãi:
  - giảm theo % tổng hoặc trừ một số tiền cố định, áp một lần;
  - điều kiện là đóng trước từ K khóa trở lên;
  - khuyến mãi do chủ tạo; khi không dùng nữa thì ẩn, không xóa.
- **Đóng thiếu sẽ tự thành công nợ.** Thu nợ có hai cách:
  - Thu riêng, được thu từng phần.
  - Gộp vào lần thu kỳ mới. Khi gộp chỉ gộp khoản nợ cũ nhất, và phải thu đủ cả hai.
  - Tên chế độ trong lệnh: `new_period`, `debt_only`, `new_period_plus_open_debts`.
- Số dư đầu kỳ (khi chuyển từ hệ thống cũ sang) được ghi là đã đóng nhưng **không** vào sổ quỹ.
- Hình thức thu: tiền mặt, chuyển khoản, POS. Mọi lần thu tự sinh phiếu thu trong sổ quỹ.
- **In phiếu:** mẫu in theo loại chứng từ và khổ giấy (80 mm máy in nhiệt, A5, A4).
- **Hủy:** chỉ hủy được **phiếu thu gần nhất** của học viên, phải ghi lý do, và hủy thì kéo theo bút toán sổ quỹ.

#### 2.5 Vòng đời học viên (phần đáng học nhất)

Mọi thao tác đổi trạng thái đều **tính trước, cho xem kết quả, rồi mới xác nhận**. Kết quả quyết toán có một trong ba dạng: **vừa đủ**, **còn tiền** hoặc **thiếu tiền**.

| Thao tác                     | Quy tắc                                                                                                                                                                                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bảo lưu**                  | Chỉ khi kỳ hiện tại đã đóng đủ. Số buổi đã dùng đếm theo **lịch lớp** đến trước ngày bảo lưu, không đếm theo điểm danh. Số buổi đóng băng = buổi của kỳ − buổi đã dùng; tiền giữ lại = buổi đóng băng × đơn giá. Ngày bảo lưu lùi tối đa 15 ngày. Không hoàn tác được, chỉ có thể "học lại" |
| **Học lại sau bảo lưu**      | Vào lại lớp cũ hoặc lớp khác cùng cơ sở. Tiền đóng băng quy đổi lại theo đơn giá của lớp mới                                                                                                                                                                                                |
| **Chuyển lớp**               | Cùng cơ sở, chỉ sang lớp đang chạy. Tính lại theo lịch. Có 4 trường hợp tiền: chưa đóng; đã đóng và vừa đủ; đã đóng và còn dư; đã đóng và thiếu. Chưa đóng thì chỉ được chuyển trong 15 ngày đầu và khi đã học tối đa 3 buổi                                                                |
| **Chuyển ca / chuyển số dư** | Chuyển phần học phí còn lại sang ca khác                                                                                                                                                                                                                                                    |
| **Nghỉ hẳn**                 | So buổi đã dùng × đơn giá với số đã đóng để ra một trong ba kết quả trên. Không đụng sổ quỹ và không hoàn tác; nếu hoàn tiền thì lập phiếu chi riêng. Muốn quay lại phải đi qua danh sách chờ                                                                                               |
| **Danh sách chờ**            | Có 3 nguồn: nhập tay, lead từ CRM, học viên nghỉ. Nhận đặt cọc. Xếp vào lớp có thể kèm trừ cọc                                                                                                                                                                                              |

Mỗi phép tính lưu kèm phiên bản công thức (`unpaid_v1`, `fully_paid_v1`, `partial_paid_v1`, `frozen_credit_v1`), nên sau này đổi công thức không làm sai số liệu cũ.

#### 2.6 Sổ quỹ

- **Có nhiều quỹ**, chia theo loại: tiền mặt, ngân hàng, ví điện tử.
- **Phiếu thu:**
  - sinh tự động từ học phí;
  - hoặc lập tay cho tiền tài liệu và các khoản thu khác.
- **Phiếu chi** có danh mục: chi phí vận hành, lương giáo viên, lương nhân viên, mua sách, chi khác.
- **Chuyển tiền giữa các quỹ.**
- **Bút toán không bao giờ sửa**: chỉ có hai trạng thái _đã ghi_ và _đã hủy_. Hủy phải có lý do.

#### 2.7 Chấm công và lương giáo viên

- **Chấm công:**
  - Giáo viên tự chấm công trong ngày.
  - Quản lý thêm hoặc chỉnh công, có chọn lý do: quên chấm, giáo viên nước ngoài, đối soát, khác.
- **Kỳ lương:**
  - Tính lương = số phút / 60 × đơn giá giờ.
  - Bundle có dấu vết các cách tính khác (lương cố định, % theo số học viên, bậc theo sĩ số, có tính buổi vắng), nhưng hướng dẫn chỉ nói tới lương theo giờ.
  - Khóa kỳ (`payroll.finalize`) xong là chốt, không làm lại được.
- **Chi lương** (`payroll.payout.post`):
  - Mỗi giáo viên được chi từ một quỹ.
  - Quỹ phải đủ số dư.
  - Mỗi lần chi tự sinh phiếu chi trong sổ quỹ.

#### 2.8 CRM tuyển sinh

- **Lead:**
  - Có nguồn, ghi chú chăm sóc, bảng Kanban theo giai đoạn.
  - Khi chốt, lead được đẩy thẳng vào danh sách chờ (giai đoạn `won_waitlisted`).
- **Việc cần làm:**
  - Có 4 khung xem: của tôi, quá hạn, đến hạn hôm nay, cả nhóm.
  - Có vai trò chủ / quản lý / sale.
- Có hộp thư đến, báo cáo và trang cài đặt CRM.

#### 2.9 Trang Tổng quan "hôm nay"

Bốn chỉ số:

- điểm danh hôm nay;
- đến hạn học phí;
- đóng thiếu học phí;
- học viên nghỉ nhiều.

Dưới đó là lịch học hôm nay. Khi chưa có dữ liệu, mỗi ô nói rõ "sẽ hiện khi nào" thay vì để trống.

#### 2.10 Khác

- Thông báo đẩy về thiết bị (iOS/Android) và qua Telegram.
- Gói thuê bao theo số học viên đang học:

  | Gói    | Số học viên | Giá                                        |
  | ------ | ----------- | ------------------------------------------ |
  | Free   | 100         | miễn phí                                   |
  | Plus   | 200         | 400k/tháng nếu trả năm, 500k nếu trả tháng |
  | Pro    | 300         | 560k / 699k                                |
  | Growth | 600         | 1,12 tr / 1,4 tr                           |

  Gói Plus là mức DSC sẽ phải trả nếu dùng thẳng LopOne.

### 3. Bằng chứng và mức chắc chắn

| #   | Điều quan sát                                                                                                                                                         | Nguồn                                                                         | Mức chắc chắn                                                                                   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| B1  | Cổng lệnh một đầu, lệnh `module.command.action`, `operationId`, `replayed`, các chế độ dispatch/resume/reconcile/abandon, schema AJV                                  | `config.local.js` (`__WORKSPACE_PUBLIC_CONFIG__`), bundle `index-D383TMNH.js` | Cao                                                                                             |
| B2  | Danh sách mô-đun, lệnh và route (`/crm/*`, `/settings/*`, `/students/active, paused, left`, `/placement-waitlist`, `/cashbook`, `/teacher-timekeeping/*`, `/staff/*`) | Bundle                                                                        | Cao                                                                                             |
| B3  | Bộ trạng thái điểm danh/buổi học, loại buổi, chính sách `session_date_lte_today`                                                                                      | Bundle                                                                        | Cao                                                                                             |
| B4  | Lớp có dữ liệu chỉ sửa được ca/phòng (`metadata_only` / `baseline_reset`)                                                                                             | Bundle và hướng dẫn                                                           | Cao                                                                                             |
| B5  | 4 trường hợp tiền khi chuyển lớp, 3 kết quả quyết toán, phiên bản công thức                                                                                           | Tên trường và enum trong bundle                                               | Cao về tên; **trung bình** về công thức chi tiết (suy từ hướng dẫn, chưa thử trên dữ liệu thật) |
| B6  | Quy tắc bảo lưu (đếm theo lịch, lùi tối đa 15 ngày, phải đóng đủ, không hoàn tác)                                                                                     | Hướng dẫn công khai                                                           | Cao                                                                                             |
| B7  | Quy tắc chuyển lớp khi chưa đóng (≤ 15 ngày, ≤ 3 buổi)                                                                                                                | Hướng dẫn công khai                                                           | Cao                                                                                             |
| B8  | Kỳ = N buổi trên lịch, tự lùi theo ngày nghỉ                                                                                                                          | Hướng dẫn công khai                                                           | Cao                                                                                             |
| B9  | Thu nợ riêng/gộp, gộp thì chỉ gộp nợ cũ nhất và phải thu đủ                                                                                                           | Hướng dẫn và enum `targetMode`                                                | Cao                                                                                             |
| B10 | Khuyến mãi một lần, theo % hoặc số tiền, điều kiện ≥ K khóa                                                                                                           | Hướng dẫn                                                                     | Cao                                                                                             |
| B11 | Sổ quỹ nhiều quỹ, bút toán không sửa, hủy có lý do                                                                                                                    | Hướng dẫn và bundle                                                           | Cao                                                                                             |
| B12 | Lương theo giờ, khóa kỳ không làm lại, chi lương vào sổ quỹ                                                                                                           | Hướng dẫn; bundle có thêm `fixed_salary`, `student_percent`, `student_ranges` | Cao cho cách tính theo giờ; **chưa biết** các cách tính khác có bật cho người dùng hay không    |
| B13 | Màn Tổng quan với 8 bước, 4 chỉ số, lịch hôm nay                                                                                                                      | Ảnh chụp màn hình Chrome của Thầy, 07/12/2026                                 | Cao                                                                                             |
| B14 | Giao diện thực của các màn lớp, học phí, sổ quỹ, chấm công khi có dữ liệu                                                                                             | —                                                                             | **Chưa quan sát trực tiếp** (tenant trống)                                                      |
| B15 | Kết nối AI qua MCP chỉ đọc; thông báo Telegram                                                                                                                        | Bundle                                                                        | Trung bình                                                                                      |

Tệp thô dùng khi khảo sát (bundle, cấu hình, 1.941 chuỗi tiếng Việt để hiểu quy tắc) nằm trong thư mục làm việc riêng của RE, **không** đưa vào repo NocoEdu.

---

## Phần II. Kế hoạch đưa vào NocoEdu

### 4. So sánh và đề xuất

Nguyên tắc chọn ý: **giữ mô hình số buổi của DSC**. Mô hình hiện có:

- `eduHocVien.soBuoiConLai`;
- gói buổi trừ theo vào trước ra trước (`phan-bo-goi.ts`);
- sổ `eduSoDuNhatKy`;
- bảng học phí chuẩn 150k/buổi với 3 gói 10/20/40 buổi, Thầy chốt ngày 29/11/2026 và gửi lại ngày 07/12/2026 (chi tiết ở mục 7c).

Kỳ học phí kiểu LopOne gắn với lịch lớp. DSC bán gói buổi, nên **không chuyển sang mô hình đó**; chỉ lấy những quy tắc áp được lên số buổi.

| Mảng                     | LopOne                                             | NocoEdu hiện có                                                                                                                                                    | Đề xuất                                                                                                                                                                                                                                                                                    |
| ------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tổng quan hôm nay        | 4 chỉ số, lịch hôm nay, checklist 8 bước           | Trang chủ, tab "Cần thu" (`can-thu.ts`), báo cáo số dư âm                                                                                                          | **Thêm**: 4 ô "hôm nay" (điểm danh, sắp hết buổi/vượt gói, còn nợ, nghỉ nhiều) và lịch hôm nay; checklist khởi tạo cơ sở mới (hợp với dự án mở cơ sở Thành Công)                                                                                                                           |
| Ngày nghỉ trung tâm      | Lịch nghỉ, tự bỏ buổi, kỳ tự lùi                   | Không có (`eduLopLich` chỉ có `thu`)                                                                                                                               | **Thêm** lịch nghỉ theo cơ sở hoặc toàn trung tâm. Buổi rơi vào ngày nghỉ hiện là "nghỉ lễ", không trừ buổi, không điểm danh                                                                                                                                                               |
| Khóa điểm danh tương lai | Có; GV chỉ điểm danh hôm nay                       | Chưa rõ                                                                                                                                                            | **Thêm** quy tắc: không điểm danh ngày tương lai. HLV được sửa điểm danh, **chưa giới hạn số ngày** (Thầy chốt 07/12); mọi lần sửa ghi lại ai sửa, lúc nào, giá trị cũ. Khi kỳ lương đã khóa (L5) thì không sửa được buổi trong kỳ đó                                                      |
| Loại buổi                | thường/bù/phụ đạo/thử/tay                          | Trạng thái `hoc_bu`, học thử, buổi tặng (PR #56)                                                                                                                   | Đã đủ phần lớn. **Thêm "hoãn/hủy buổi" ở mức buổi** (Thầy chốt 07/12): HLV ốm, sửa chữa trung tâm, HLV đi công tác… Buổi hoãn/hủy không trừ buổi của học viên, không tính công HLV, ghi lý do; tùy chọn tạo buổi bù                                                                        |
| Công nợ, thu từng phần   | Đóng thiếu → nợ; thu riêng hoặc gộp                | `eduThanhToan` gắn gói; chưa có khái niệm nợ tiền                                                                                                                  | **Thêm**: số phải thu của gói, số đã thu, còn nợ; thu nhiều lần cho một gói; danh sách nợ                                                                                                                                                                                                  |
| Khuyến mãi               | %, số tiền, điều kiện ≥ K khóa, ẩn không xóa       | Giá gói cố định                                                                                                                                                    | **Thêm** quà theo gói (Thầy chốt U2: quà gắn với gói học), đúng bảng giá 29/11: gói 20 tặng bộ cờ, gói 40 tặng domino và miễn sách. Quà tự đi kèm khi bán gói, lưu ảnh chụp giá trị lúc bán. Khuyến mãi riêng ngoài gói: ngoài MVP                                                         |
| Sổ quỹ                   | Nhiều quỹ, thu/chi/chuyển, bút toán không sửa      | Tab tên "Sổ quỹ" trong `client/pages/edu/hoc-phi.tsx` thực chất chỉ là danh sách `eduThanhToan`, có view lưu sẵn (theo COS Công nghệ đối chiếu bản main `bdbf829`) | **Thêm mới** sổ quỹ thật (giá trị lớn nhất, xem GĐ L2). L2 thay hoặc đổi tên tab hiện có, giữ nguyên các view đã lưu                                                                                                                                                                       |
| In phiếu                 | Mẫu theo loại chứng từ × khổ 80mm/A5/A4            | Phiếu báo kỳ A4 (`in-phieu.tsx`)                                                                                                                                   | **Thêm** biên nhận thu tiền khổ 80 mm và A5, dùng mẫu của DSC (Navy #2B3990, Green #F5A623). Thông tin khách in: họ tên học viên, họ tên phụ huynh, số điện thoại (Thầy chốt U3)                                                                                                           |
| Hủy phiếu                | Chỉ hủy phiếu gần nhất, có lý do                   | Không có thao tác hủy thanh toán                                                                                                                                   | **Thêm** hủy phiếu thu gần nhất, có lý do. Hủy kéo theo hủy bút toán quỹ và trả lại số buổi đã cộng qua `moveBalance`                                                                                                                                                                      |
| Bảo lưu                  | Đóng băng tiền, học lại quy đổi                    | Chỉ có trạng thái học viên                                                                                                                                         | **Thêm** bảo lưu theo số buổi: đóng băng `soBuoiConLai`, **tối đa 6 tháng, tính cho đợt nộp gần nhất** (Thầy chốt U4), không trừ buổi trong thời gian bảo lưu. **Không bắt buộc** gói đóng đủ; nếu còn nợ thì màn bảo lưu hiện nhắc "nên đóng đủ" và khoản nợ giữ nguyên (Thầy chốt 07/12) |
| Chuyển lớp               | Quyết toán 4 trường hợp                            | `/hocVien/chuyenLop` có sẵn, số buổi đi theo học viên                                                                                                              | Đã đủ, vì mô hình số buổi không phải quy đổi. Chỉ cần thêm màn **xem trước** khi chuyển sang lớp có đơn giá khác (nếu sau này có)                                                                                                                                                          |
| Nghỉ hẳn có quyết toán   | 3 kết quả, không hoàn tác                          | Đổi trạng thái `da_nghi`                                                                                                                                           | **Thêm** màn nghỉ hẳn có xem trước. Còn buổi thì **chỉ có 2 lựa chọn: chuyển sang bảo lưu (tối đa 6 tháng) hoặc không hoàn** (Thầy chốt 07/12). **Không hoàn tiền**, nên không sinh phiếu chi                                                                                              |
| Danh sách chờ            | 3 nguồn, đặt cọc, xếp lớp trừ cọc                  | Liên hệ (`eduLienHe`), webhook NocoCRM                                                                                                                             | **Thêm** danh sách chờ theo cơ sở/trình độ. **Chưa thu cọc** (Thầy chốt 07/12), nên không nối sổ quỹ; để sẵn chỗ thêm cọc sau                                                                                                                                                              |
| Chấm công, lương HLV     | Theo giờ, khóa kỳ, chi vào sổ quỹ                  | `eduHoSoGv.thuLaoMotBuoi`                                                                                                                                          | **Thêm** công HLV tính từ các buổi đã dạy (có sẵn trong điểm danh). **Lương theo buổi** (`thuLaoMotBuoi`) **+ thưởng theo sĩ số** (Thầy chốt 07/12), mức thưởng theo bậc do Thầy nhập. Chỉnh tay có lý do, khóa kỳ lương, chi lương thành phiếu chi                                        |
| CRM                      | Lead, Kanban, việc, lead chốt → danh sách chờ      | NocoCRM riêng + webhook `lead-sync`                                                                                                                                | **Không làm lại CRM** trong NocoEdu. Chỉ thêm: lead "chốt" ở NocoCRM → vào danh sách chờ của NocoEdu                                                                                                                                                                                       |
| Màn hình cho HLV         | Điểm danh hôm nay, chấm công hôm nay, công của tôi | Trang điểm danh chung                                                                                                                                              | **Thêm** trang "Hôm nay của tôi" gọn trên điện thoại: lớp hôm nay, điểm danh, công tháng này                                                                                                                                                                                               |
| Chống ghi trùng          | `operationId`, phát lại kết quả                    | Có migration `mutation_receipts`                                                                                                                                   | **Áp dụng bắt buộc** cho mọi thao tác tiền mới (thu, hủy, chi, chi lương)                                                                                                                                                                                                                  |
| AI đọc dữ liệu           | MCP chỉ đọc                                        | Kế hoạch MCP server 07/12/2026                                                                                                                                     | Đã có kế hoạch riêng, không làm lại                                                                                                                                                                                                                                                        |

### 5. Phạm vi và các giai đoạn

Thứ tự ưu tiên theo lợi ích cho CLB và độ phụ thuộc. Ước lượng tính bằng ngày công Dev, chưa gồm UX/QA. QA cộng khoảng 30%.

| GĐ     | Tên                               | Nội dung                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Ước lượng          | Phụ thuộc |
| ------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | --------- |
| **L0** | Chốt quy tắc với Thầy             | Trả lời các câu hỏi ở mục 7. UX phác màn Tổng quan, Sổ quỹ, biên nhận 80 mm                                                                                                                                                                                                                                                                                                                                                                                                           | 1–2 ngày (RE + UX) | —         |
| **L1** | Hôm nay, lịch nghỉ, hoãn/hủy buổi | 4 ô "hôm nay" + lịch hôm nay; lịch nghỉ trung tâm, buổi nghỉ lễ không trừ; **hoãn/hủy từng buổi có lý do, không trừ buổi, tùy chọn tạo buổi bù**; khóa điểm danh tương lai, nhật ký sửa điểm danh; checklist khởi tạo cơ sở                                                                                                                                                                                                                                                           | 6–8                | L0        |
| **L2** | Sổ quỹ                            | **DSC chưa có quỹ nào**: thêm bước tạo quỹ ban đầu và ngày bắt đầu sổ **01/01/2027** (Thầy chốt U6), số dư đầu từng quỹ do Thầy nhập. **Nhập bù tháng 1/2027**: phiếu thu sinh lại từ `eduThanhToan` tháng 1, phiếu chi và chuyển quỹ nhập từ sổ tạm, có xem trước. Bảng quỹ (tiền mặt / ngân hàng / ví), danh mục thu-chi; phiếu thu tự sinh từ `eduThanhToan`; phiếu chi, chuyển quỹ; hủy có lý do, không sửa; số dư từng quỹ; báo cáo thu-chi tháng; vai trò `edu_ke_toan` quản lý | 9–12               | L0        |
| **L3** | Thu học phí nâng cao              | Số phải thu/đã thu/còn nợ theo gói; thu nhiều đợt, **cộng buổi theo đợt** (đợt 1 sau buổi học thử, đợt sau khi buổi của đợt trước về 0, xem U1); quà theo gói; biên nhận 80 mm/A5; hủy phiếu thu gần nhất                                                                                                                                                                                                                                                                             | 7–9                | L2        |
| **L4** | Vòng đời học viên                 | Bảo lưu theo số buổi (tối đa 6 tháng tính cho đợt nộp gần nhất, không bắt buộc đóng đủ); nghỉ hẳn có xem trước (bảo lưu hoặc không hoàn); danh sách chờ không cọc; xếp lớp từ danh sách chờ                                                                                                                                                                                                                                                                                           | 6–8                | L3        |
| **L5** | Công và lương HLV                 | Công tự tính từ buổi đã dạy; lương theo buổi + bảng bậc thưởng theo sĩ số; chỉnh tay có lý do; kỳ lương, khóa kỳ; chi lương thành phiếu chi                                                                                                                                                                                                                                                                                                                                           | 7–10               | L2        |
| **L6** | Nối NocoCRM → danh sách chờ       | Lead chốt → danh sách chờ, qua webhook hiện có                                                                                                                                                                                                                                                                                                                                                                                                                                        | 2–3                | L4        |
| **L7** | "Hôm nay của tôi" cho HLV         | Trang gọn trên điện thoại                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 3–4                | L1, L5    |

**Tổng:** khoảng 40–55 ngày công Dev, cộng QA (sau khi Thầy chốt 07/12: L1 thêm hoãn/hủy buổi, L4 bỏ phần cọc, L5 thêm thưởng sĩ số; chiều 07/12 chốt U1–U6 nên L2 thêm nhập bù tháng 1, L3 thêm cộng buổi theo đợt). MVP L1–L3 khoảng 22–29 ngày. Mỗi giai đoạn tách thành các PR nhỏ theo quy trình superpowers: thiết kế → test trước → code → QA → Thầy duyệt trước khi lên production.

**MVP đề xuất: L1 + L2 + L3.** Ba giai đoạn này cho Thầy thấy tiền vào/ra từng quỹ, ai còn nợ, hôm nay cần làm gì. Đây là những thứ CLB đang thiếu nhất khi rời Larkbase ngày 01/01/2027.

**Lịch dự kiến** (COS Công nghệ xếp ngày 07/12, ước tính, đã cộng QA khoảng 30%, chưa hỏi lại Dev). Dev đang làm PLAN-DSC-EDU-14 Phần A (đợt 0: 07–09/12, đợt 1: 09–16/12).

| GĐ      | Dev bắt đầu                                                           | Có bản thử để Thầy duyệt                     |
| ------- | --------------------------------------------------------------------- | -------------------------------------------- |
| L1      | 17/12/2026                                                            | khoảng 29–30/12/2026                         |
| L2 + L3 | khoảng 04/01/2027, sau khi xong phần dữ liệu tiền của PLAN-DSC-INT-10 | khoảng đầu tháng 2/2027, rồi nhập bù tháng 1 |
| L4–L7   | Thầy xem lại sau MVP                                                  | —                                            |

L1 không đụng tiền nên làm trước. U5 đã chốt (làm ở cả NocoEdu và EzyERP để thử song song) nên L2 và L5 không còn bị chặn. **Tháng 1/2027 chưa có sổ quỹ trên NocoEdu:** học phí vẫn ghi vào `eduThanhToan` như hiện nay; phiếu chi và chuyển quỹ ghi tạm trên Lark Sheet theo mẫu cột của sổ quỹ (RE soạn mẫu trước 31/12), rồi nhập bù khi L2 lên. L2 thay luôn phần "sổ quỹ" ở đợt 4 Phần B của PLAN-DSC-EDU-14, không làm hai lần.

### 6. Hướng kỹ thuật (để Dev và COS cân nhắc, Dev quyết cuối)

- **Bảng mới, tên gợi ý:**
  - `eduNgayNghi` (ngày, cơ sở nullable, lý do, trạng thái);
  - `eduQuy` (tên, loại, cơ sở, trạng thái);
  - `eduSoQuy` (bút toán: quỹ, loại thu/chi/chuyển, danh mục, số tiền, ngày, nguồn, `trangThai` = `da_ghi` | `da_huy`, lý do hủy, người tạo);
  - `eduGoiHoc` (danh mục gói có ngày hiệu lực: số buổi, học phí, tiền sách, quà và giá trị quà; thay cho `eduUuDai`. Dev kiểm danh mục gói đang có trong NocoEdu trước, có thì mở rộng);
  - `eduDanhSachCho`;
  - `eduBaoLuu`;
  - `eduChamCong`;
  - `eduKyLuong`.
- **Quy tắc tiền:**
  - Tiền là số nguyên VND.
  - Mọi thay đổi tiền hoặc số buổi đi qua một route có tên, trong một transaction; không cho `updateOne` sửa trường tiền (cùng nguyên tắc với `moveBalance`).
  - Bút toán chỉ thêm, không sửa, không xóa.
  - Hủy là thêm thông tin hủy, không xóa dòng.
- **Xem trước rồi xác nhận** cho mọi thao tác quyết toán. Dùng lại mẫu `xemTruoc` / `xacNhan` đã có ở phần nhập CSV.
- **Chống ghi trùng** bằng `mutation_receipts` (đã có migration `202611020002_create_mutation_receipts.ts`), **bắt buộc** cho mọi thao tác tiền.
- **Số phiếu** (thu, chi, chuyển quỹ) sinh bằng bộ đếm an toàn trong transaction, không lấy số lớn nhất rồi cộng 1.
- **Lấy lại quy tắc đã thiết kế ở ds-ops, không thiết kế lại:** L06 (hủy phiếu có lý do, mã phiếu tăng tự động, chụp lại gói lúc bán), L08 (đối soát chuyển khoản), L09a (quỹ, chuyển quỹ chỉ ghi thêm, số dư chạy theo dòng).
- Lưu **phiên bản quy tắc** trên mỗi quyết toán và mỗi gói bán kèm quà, giống `lockSessionRule` đang chốt quy tắc trừ buổi.
- **Quyền:**
  - Thêm composite `edu.soQuy` (`view` / `manage` / `void`) và `edu.luong` (`view` / `manage` / `finalize`).
  - Kế toán quản lý sổ quỹ. Chỉ Quản trị khóa kỳ lương và hủy phiếu.
  - HLV không thấy tiền.
- Ngày theo `YYYY-MM-DD`, múi giờ Việt Nam, như quy ước hiện có.

### 7. Quyết định của Thầy (chốt 07/12/2026, GĐ L0)

| #   | Câu hỏi               | Thầy chốt                                                                        | Ảnh hưởng tới kế hoạch                                                         |
| --- | --------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1   | Bảo lưu học viên      | Tối đa **6 tháng**. **Không bắt buộc** gói đóng đủ; khuyên phụ huynh nên đóng đủ | L4: màn bảo lưu hiện nhắc nếu còn nợ; nợ giữ nguyên, số buổi đóng băng         |
| 2   | Nghỉ hẳn còn buổi     | **Chỉ bảo lưu hoặc không hoàn**; không hoàn tiền                                 | L4: bỏ phiếu chi hoàn tiền; màn nghỉ hẳn có 2 lựa chọn                         |
| 3   | Lương HLV             | **Theo buổi**, **có thưởng thêm theo sĩ số**                                     | L5: dùng `thuLaoMotBuoi` + bảng bậc thưởng theo sĩ số                          |
| 4   | Quỹ                   | **DSC chưa có quỹ nào**                                                          | L2: thêm bước tạo quỹ ban đầu và ngày bắt đầu sổ                               |
| 5   | Danh sách chờ thu cọc | **Chưa thu cọc**                                                                 | L4, L6: danh sách chờ không nối sổ quỹ                                         |
| 6   | HLV sửa điểm danh     | **Được sửa, chưa quy định số ngày**                                              | L1: không giới hạn ngày, nhưng ghi nhật ký sửa; L5: khóa kỳ lương thì chặn sửa |
| 7   | Hoãn/hủy cả buổi      | **Cần**, ví dụ HLV ốm, sửa chữa trung tâm, HLV đi công tác; **không trừ buổi**   | L1: thêm hoãn/hủy từng buổi có lý do, tùy chọn buổi bù                         |

**Mặc định RE đề xuất cho các chi tiết còn lại** (Thầy sửa khi duyệt, không chặn việc phác màn):

- **Hết 6 tháng bảo lưu mà chưa đi học lại:** báo trước 14 ngày cho quản lý cơ sở; hết hạn thì số buổi còn lại hết hiệu lực (không hoàn), quản lý có thể gia hạn có ghi lý do.
- **Thưởng sĩ số:** tính trên số học viên **có mặt** của từng buổi; bảng bậc dạng "từ N học viên → thưởng X đ/buổi", mức N và X do Thầy nhập; đổi bảng thì chỉ áp từ kỳ lương sau.
- **Quỹ khởi đầu gợi ý:** 1 quỹ tiền mặt cho mỗi cơ sở + 1 quỹ tài khoản ngân hàng của CLB. Sổ bắt đầu **01/01/2027** (Thầy chốt U6). Số dư đầu = tiền mặt đếm thực tế ở từng cơ sở và số dư ngân hàng cuối ngày 31/12/2026.
- **Buổi hoãn/hủy:** không tính công HLV; nếu tạo buổi bù thì HLV dạy bù được tính công như buổi thường.

### 7b. Kết quả phác màn của UX (07/12/2026) và điểm cần chốt thêm

Bản phác tĩnh: file HTML `2026-12-07-mockup-lopone12-L1-L3.html` (đã gửi kèm cho COS và Thầy; dữ liệu mẫu, nút không bấm được). Gồm: Hôm nay cho quản lý và HLV, hộp thoại hoãn/hủy buổi, lịch nghỉ; khởi tạo sổ quỹ, sổ quỹ, phiếu chi, chuyển quỹ, hủy bút toán; thu học phí nhiều lần, xem trước, danh sách nợ, biên nhận 80 mm và A5, hủy phiếu thu gần nhất; bảo lưu và nghỉ hẳn. RE đã đối chiếu: số liệu mẫu sổ quỹ cộng khớp (số dư đầu 17.000.000 + thu 9.500.000 − chi 600.000 = 25.900.000), HLV không thấy tiền, không có chữ, tên hay hình của LopOne.

**Thầy đã chốt chiều 07/12/2026** (ảnh hưởng tiền, số buổi và lịch). Cột cuối là cách RE hiểu và làm chi tiết; chỗ nào hiểu sai Thầy sửa khi duyệt.

| #   | Điểm                                       | Thầy chốt                                                                                                        | Cách làm chi tiết (RE đề xuất)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1  | Đóng tiền nhiều đợt thì cộng buổi lúc nào? | **Đợt 1:** cộng buổi sau buổi học test/học thử. **Đợt 2 trở đi:** cộng buổi khi số buổi tồn của đợt trước bằng 0 | Mỗi đợt thu ghi số buổi của đợt = phần **học phí** của đợt ÷ 150.000 đ, làm tròn xuống; đợt cuối nhận phần buổi còn lại của gói. Tiền sách trừ trước ở đợt 1. Gói 40 có quy tắc riêng: nộp trước 3.000.000, trong 7 ngày phải nộp đủ, quá hạn thì chuyển thành gói 20 (mục 7c). Tiền vào quỹ và giảm nợ ngay lúc thu; còn buổi thì nằm ở mục **"đã đóng, chờ cộng"**. Đợt 1: buổi học thử không trừ gói; khi buổi học thử được điểm danh (hoặc đã học thử từ trước) thì tự cộng. Đợt sau: khi `soBuoiConLai` về 0 thì `moveBalance` tự cộng đợt kế tiếp, ghi nhật ký. Nếu lúc thu số buổi đã ≤ 0 (học vượt) thì cộng ngay và bù phần âm. Hủy đợt chưa cộng: bỏ khỏi hàng chờ. Hủy đợt đã cộng: trừ lại số buổi của đợt, hiện cảnh báo nếu ra âm. Màn học viên và biên nhận hiện "đang học: X buổi · chờ cộng: Y buổi" |
| U2  | Quà tặng                                   | **Gắn với gói học**                                                                                              | Quà và miễn sách tự đi kèm khi bán gói theo bảng ở mục 7c; người thu **không chọn** ưu đãi (bỏ ô "chọn tối đa 1 ưu đãi" ở màn phác 3.1). Không có ưu đãi thêm trong MVP. Miễn sách áp ngay vào giá. Quà hiện vật (bộ cờ, domino) trao khi gói đã đóng đủ, đánh dấu "đã trao"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| U3  | Thông tin in trên biên nhận                | **Họ tên học viên, họ tên phụ huynh, số điện thoại**                                                             | Biên nhận in thêm phần bắt buộc của chứng từ: tên CLB, số phiếu, ngày thu, gói và đợt, số tiền (số và chữ), hình thức thu, người thu. Không in địa chỉ cơ sở, mã số thuế, số buổi còn lại. UX bỏ dòng "Số buổi còn lại" khỏi bản phác                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| U4  | Hạn bảo lưu 6 tháng                        | **Tính cho đợt nộp gần nhất**                                                                                    | Tổng thời gian bảo lưu từ đợt nộp gần nhất tới nay ≤ 6 tháng (cộng dồn nếu bảo lưu nhiều lần). Nộp đợt mới thì tính lại từ đầu. Số buổi đóng băng gồm cả buổi "chờ cộng"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| U5  | Sổ quỹ và lương HLV đặt ở đâu              | **Cả NocoEdu và EzyERP**, vì đang thử cả hai                                                                     | L2 và L5 làm trong NocoEdu như kế hoạch; EzyERP thử song song theo PLAN-DSC-ERP-13. Để không nhập tay hai lần, sổ quỹ và bảng lương NocoEdu có nút xuất CSV theo tháng để đối chiếu với EzyERP. Sau thời gian thử Thầy chọn một nơi làm sổ gốc (COS đề xuất mốc chọn)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| U6  | Ngày bắt đầu sổ quỹ                        | **01/01/2027**                                                                                                   | Bản thử L2 có khoảng đầu tháng 2, nên tháng 1 phải nhập bù: phiếu thu sinh lại từ `eduThanhToan` tháng 1; phiếu chi, chuyển quỹ lấy từ sổ tạm Lark Sheet. Màn nhập bù có xem trước, chạy một lần, rồi Quản trị khóa sổ tháng 1. Nợ của gói bán trước 01/01/2027 ghi "đã thu trước ngày bắt đầu sổ", không sinh bút toán quỹ                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

### 7c. Bảng gói học phí hiện hành (Thầy gửi lại 07/12/2026)

Thầy gửi kèm ảnh thông báo học phí của CLB; số liệu trùng bảng chốt 29/11/2026. Thầy ghi "thời điểm hiện tại", nên bảng này sẽ còn đổi.

| Gói     | Học phí                                          | Đơn giá/buổi | Tiền sách                                  | Quà tặng                              | Tổng phải thu |
| ------- | ------------------------------------------------ | ------------ | ------------------------------------------ | ------------------------------------- | ------------- |
| 10 buổi | 1.500.000                                        | 150.000      | 200.000                                    | —                                     | **1.700.000** |
| 20 buổi | 3.000.000                                        | 150.000      | 200.000                                    | 1 bộ cờ vua thi đấu (trị giá 200.000) | **3.200.000** |
| 40 buổi | 5.500.000 (giá gốc 6.000.000, tiết kiệm 500.000) | 137.500      | Miễn (sách theo lộ trình, trị giá 300.000) | 1 bộ domino cờ vua (trị giá 100.000)  | **5.500.000** |

Mỗi buổi học 1 giờ 15 phút (theo thông báo).

**Cách đưa vào NocoEdu (RE đề xuất, Thầy sửa nếu sai):**

- **Bảng gói là danh mục có ngày hiệu lực.** Quản trị sửa trên màn cài đặt, không cần sửa code. Đổi giá thì thêm dòng giá mới áp dụng từ ngày X. Gói đã bán giữ nguyên học phí, tiền sách, quà lúc bán (ảnh chụp gói lúc bán, theo L06).
- **Mỗi gói tách 2 khoản phải thu: học phí và tiền sách.** Sổ quỹ ghi 2 danh mục thu riêng, "Học phí" và "Tiền sách", để doanh thu sách tách khỏi học phí.
- **Thu nhiều đợt:** tiền đợt 1 trừ tiền sách trước (sách phát khi bắt đầu học), phần còn lại mới tính buổi.
  - Gói 20 nộp đợt 1 1.700.000 = 200.000 tiền sách + 1.500.000 học phí = 10 buổi; đợt 2 1.500.000 = 10 buổi.
  - Phần lẻ không đủ một buổi chưa cộng buổi; đợt cuối nhận đủ số buổi còn lại của gói.
- **Gói 40 nộp 2 đợt (Thầy chốt 07/12/2026):** nộp trước 3.000.000, chậm nhất 1 tuần phải nộp đủ 2.500.000 còn lại; nếu không thì chỉ tính là mua gói 20 buổi.
  - Đợt 1 (3.000.000) được 20 buổi; đợt 2 (2.500.000) được nốt 20 buổi. Tổng 40 buổi, 5.500.000; không có tiền lẻ.
  - Hạn đợt 2 = ngày nộp đợt 1 + 7 ngày, hiện trên màn thu tiền, biên nhận đợt 1 và danh sách công nợ. Trang Hôm nay nhắc từ 2 ngày trước hạn.
  - Quá hạn chưa nộp đủ: hệ thống **không tự chuyển**; gói hiện ở mục "gói 40 quá hạn" để quản lý bấm **Chuyển thành gói 20** (có xem trước). 3.000.000 đã nộp thành học phí gói 20; quà đổi từ domino sang bộ cờ vua; phụ huynh phải nộp thêm 200.000 tiền sách như gói 20 thường (Thầy chốt 07/12/2026). Ghi nhật ký người chuyển, ngày chuyển.
  - Sau khi đã chuyển, phụ huynh muốn học tiếp thì mua gói mới theo bảng giá lúc đó.
  - Đã quá hạn nhưng quản lý **chưa bấm chuyển** mà phụ huynh nộp đủ 2.500.000: vẫn tính gói 40 (cộng nốt 20 buổi, giữ quà domino và miễn sách); nút chuyển biến mất. (Thầy đồng ý 07/12/2026.)
  - Đợt 1 của gói 40 phải **đúng 3.000.000**. Phụ huynh nộp ít hơn thì bán như gói 20 (hoặc gói 10), sau đó nâng gói khi nộp thêm. (Thầy đồng ý 07/12/2026.)
  - Gói 10 và 20 nộp nhiều đợt: **không có hạn nộp** (Thầy chốt 07/12/2026). Hạn 7 ngày chỉ áp cho gói 40; số ngày hạn lưu trong bảng gói (gói 40 = 7, gói 10/20 để trống).
- **Quà và miễn sách không phải tiền thu**, nên không sinh bút toán quỹ. Gói vẫn lưu giá trị quà (200.000 / 100.000) và giá trị sách được miễn (300.000) để báo cáo chi phí quà tặng theo tháng. Theo dõi tồn kho bộ cờ, domino: ngoài MVP.
- **Biên nhận in từng dòng:**
  - học phí gói N buổi (đợt k);
  - tiền sách, hoặc "Miễn tiền sách (trị giá 300.000)";
  - quà tặng: tên quà, trị giá, thành tiền 0 đ;
  - tổng tiền đợt này, đã thu, còn nợ.
  - "Tiết kiệm 500.000" của gói 40 chỉ là dòng hiển thị, không phải bút toán.

**RE chốt theo mặc định** (COS xem, Thầy sửa nếu muốn):

- Quỹ ngân hàng: 1 quỹ chung cả CLB; thêm quỹ khác được.
- Quyền: kế toán và quản lý cơ sở được thu học phí (đúng cơ sở mình); kế toán lập phiếu chi và chuyển quỹ; chỉ Quản trị hủy phiếu và khóa kỳ lương; HLV không thấy tiền. Tiền mặt do quản lý cơ sở thu chỉ vào quỹ tiền mặt của cơ sở đó. Quản trị **khóa sổ tháng**: phiếu trong tháng đã khóa không hủy được, chỉ sửa bằng phiếu điều chỉnh có lý do (COS Công nghệ bổ sung 07/12).
- Chặn mọi phiếu chi và chuyển quỹ vượt số dư quỹ, không chỉ chi lương.
- Số dư đầu nhập sai sau khi khóa: sửa bằng phiếu điều chỉnh có lý do, chỉ Quản trị.
- Nợ của gói bán trước ngày bắt đầu sổ: nhập "đã thu trước ngày bắt đầu sổ" cho từng gói, **không** sinh bút toán quỹ. UX phác thêm màn này trong L3.
- Hoãn = có học bù; Hủy = không học bù. Chỉ quản lý được hoãn/hủy, HLV không. Buổi đã điểm danh thì không hoãn/hủy được.
- Ngưỡng trang Hôm nay: "sắp hết buổi" là còn ≤ 2 buổi; "nghỉ nhiều" là vắng ≥ 3 buổi trong 30 ngày (không tính buổi bảo lưu, nghỉ lễ, buổi hủy). Để thành cài đặt.
- Lịch nghỉ chỉ tạo hoặc hủy từ hôm nay trở đi.
- "Phiếu thu gần nhất" tính theo học viên. Hủy phiếu khi quà đã trao thì chỉ nhắc thu lại quà, hệ thống không tự xử lý.
- Nghỉ hẳn khi còn nợ: nợ giữ nguyên trong danh sách nợ.
- Báo phụ huynh khi hoãn/hủy buổi: ngoài MVP, làm cùng kênh email/Zalo OA của PLAN-DSC-INT-10.

### 8. Rủi ro

| Rủi ro                                                                                    | Cách giảm                                                                                                                                        |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Lẫn hai mô hình (kỳ theo lịch và số buổi), làm sai số buổi còn lại                        | Không đưa "kỳ theo lịch" vào. Mọi quy tắc mới quy về số buổi, và chỉ `moveBalance` được đổi số buổi                                              |
| Sai tiền khi thu nhiều lần hoặc hủy                                                       | Test trước cho từng trường hợp (vừa đủ / dư / thiếu, hủy rồi thu lại). Đối soát tổng sổ quỹ với `eduThanhToan` hằng tháng                        |
| Trùng việc với kế hoạch đang chạy (rời Larkbase 01/01/2027, MCP, EzyCRM)                  | COS xếp lịch. Đề xuất làm L2–L3 sau khi xong phần dữ liệu tiền của PLAN-DSC-INT-10                                                               |
| Thử song song sổ quỹ và lương ở cả NocoEdu và EzyERP (U5): nhập hai lần, hai sổ lệch nhau | Xuất CSV theo tháng để đối chiếu; đặt mốc Thầy chọn một sổ gốc; trong thời gian thử, NocoEdu ghi tự động từ học phí và điểm danh nên ít nhập tay |
| Tháng 1/2027 ghi tạm ngoài NocoEdu rồi nhập bù (U6)                                       | Mẫu sổ tạm cùng cột với sổ quỹ; màn nhập bù có xem trước và tổng kiểm; khóa sổ tháng 1 ngay sau khi nhập                                         |
| Dữ liệu tiền lịch sử chưa sạch (58 gói giá 0, số dư âm)                                   | Sổ quỹ bắt đầu từ 01/01/2027 có số dư đầu kỳ. Không sinh phiếu thu ngược cho dữ liệu trước 01/01/2027                                            |
| Máy chủ 6 nhân hay quá tải                                                                | Báo cáo đọc theo trang, có giới hạn (`readAllRows`), không tính lại toàn bộ khi mở trang                                                         |
| Phạm vi phình                                                                             | Làm MVP L1–L3, rồi Thầy xem lại trước khi mở L4–L7                                                                                               |

### 9. Ghi chú pháp lý

- Điều khoản sử dụng của LopOne (`lopone.com/dieu-khoan-su-dung/`, xem ngày 07/12/2026):
  - có điều cấm sao chép hoặc khai thác trái phép sản phẩm;
  - tên, giao diện và tài liệu được bảo hộ;
  - **không có điều riêng cấm dịch ngược hay xem mã phía trình duyệt**.
- Khảo sát chỉ xem những gì trình duyệt của người dùng đã đăng nhập tự tải, trên tenant của chính DSC. Không vượt Turnstile, không gọi API ngoài luồng dùng bình thường, không tạo hay sửa dữ liệu.
- Tài liệu này **mô tả hành vi bằng lời của DSC**. Tên lệnh và tên trường được nhắc chỉ để làm bằng chứng.
- **Dev không được:**
  - chép mã, chuỗi giao diện, bố cục đặc trưng, biểu tượng hay tài liệu hướng dẫn của LopOne vào NocoEdu;
  - dùng tên "LopOne" trong sản phẩm.
- Quy tắc nghiệp vụ (cách tính tiền, bảo lưu, sổ quỹ) là ý tưởng và quy trình kinh doanh phổ biến, không phải đối tượng bản quyền. DSC tự cài đặt theo chính sách của mình.
- Dữ liệu học viên và phụ huynh của DSC **không** được nhập vào LopOne trong quá trình khảo sát.

### 10. Kiểm chứng khi làm (cho QA)

- **Mỗi GĐ:**
  - test server cho từng quy tắc tiền và số buổi, chạy trên cả SQLite và PostgreSQL;
  - kiểm quyền: HLV không thấy tiền, Quản lý cơ sở chỉ thấy cơ sở mình.
- **L2:** tổng số dư các quỹ = tổng thu − tổng chi ± chuyển, trên dữ liệu mẫu. Hủy phiếu không làm mất dòng. Gửi đồng thời hai lần hủy cùng một phiếu thì chỉ một lần thành công. Tạo phiếu đồng thời không bị trùng số. Tháng đã khóa sổ thì không hủy được phiếu.
- **L2:** nhập bù tháng 1: tổng phiếu thu sinh lại bằng tổng `eduThanhToan` tháng 1; chạy lại lần hai không sinh thêm dòng.
- **L3:** thu thiếu thì ra nợ đúng số. Thu nốt thì nợ về 0. Hủy phiếu gần nhất thì số buổi và quỹ trở về như trước. Đợt 1 chỉ cộng buổi sau buổi học thử; đợt 2 thu khi còn buổi thì nằm "chờ cộng", tự cộng đúng một lần khi số buổi về 0 (kể cả khi hai buổi được điểm danh cùng lúc); thu lúc số buổi âm thì cộng ngay và bù âm. Gói 10/20/40 tính đúng tổng 1.700.000 / 3.200.000 / 5.500.000; đợt 1 trừ tiền sách trước rồi mới tính buổi; gói 40 nộp 3.000.000 được 20 buổi, nộp đủ trong 7 ngày được 40 buổi; quá hạn chuyển gói 20 thì đúng học phí 3.000.000, quà bộ cờ, nợ tiền sách 200.000, và gói chỉ chuyển khi quản lý bấm; quá hạn mà nộp đủ trước khi bấm chuyển thì vẫn là gói 40; màn thu tiền không cho đợt 1 gói 40 khác 3.000.000; quà và miễn sách không sinh bút toán quỹ; đổi bảng giá không làm đổi gói đã bán.
- **L1:** buổi hoãn/hủy và buổi nghỉ lễ không trừ `soBuoiConLai` của ai; sửa điểm danh cũ để lại nhật ký đúng giá trị cũ/mới.
- **L4:** bảo lưu khi còn nợ thì nợ giữ nguyên; bảo lưu quá 6 tháng tính từ đợt nộp gần nhất bị chặn, nộp đợt mới thì được bảo lưu lại; nghỉ hẳn không sinh phiếu chi nào.
- **L5:** khóa kỳ lương rồi thì không sửa được công và điểm danh trong kỳ. Thưởng sĩ số đúng bậc ở các mốc biên (N−1, N, N+1). Chi lương khi quỹ không đủ thì bị chặn.

### File sẽ chạm (dự kiến)

- `database/main/migrations/` (bảng mới);
- `server/routes/edu-so-quy.ts`, `edu-luong.ts`, `edu-vong-doi.ts` (mới);
- `server/edu/balance.ts` (bảo lưu);
- `server/edu/can-thu.ts` (nợ tiền);
- `server/edu/permissions.ts` và seed quyền;
- `client/pages/edu/` (Tổng quan, Sổ quỹ, Lương, Danh sách chờ, Hôm nay của tôi);
- `client/routes.ts`, locales;
- `.agents/rules/edu.md` (ghi quy tắc mới).
