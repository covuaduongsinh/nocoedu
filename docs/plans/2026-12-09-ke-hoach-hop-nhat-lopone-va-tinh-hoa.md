# Kế hoạch hợp nhất LOPONE-12 và tinh hoa 5 phần mềm cho NocoEdu (09/12/2026)

Mã: `PLAN-DSC-EDU-HOPNHAT` · Người viết: Trợ lý · Ngày: 2026-12-09 · Trạng thái: **Chủ nhân đã duyệt gộp hai kế hoạch thành MỘT và đồng ý cả 29 đề xuất (09/12/2026); chờ Thầy Tường đọc bản viết lại này**. Thay hoàn toàn nội dung kế hoạch "tinh hoa 5 phần mềm" trước đó (PR #74).

Gốc đối chiếu: nocoedu `main` `4404a94` (09/12/2026) và nhánh `origin/feat/lopone-l1` `a126022` (14 commit, chưa có PR). Năm phần mềm để học, chỉ đọc: covuaduongsinh `b09ea05`, dsc.edu.vn `f3dc444` cùng mã plugin dsc-club `2b65d8f`, nocofin `976be2d`, nococoach `b58c9cf`, erpchess `bc34654`. Hai kế hoạch gốc của LOPONE-12 được đưa nguyên văn vào `docs/plans/` cùng PR này:

- `2026-12-07-ke-hoach-hoc-tu-lopone-dua-vao-nocoedu.md` (đặc tả khảo sát, các quyết định L0, U1–U6, bảng gói mục 7c);
- `2026-12-07-ke-hoach-code-lopone12-l1.md` (kế hoạch code L1).

Tài liệu tự đứng được: người làm không cần mở bản cũ của kế hoạch "tinh hoa" để biết việc gì làm trước, ai làm, khi nào gộp. Khi cần chi tiết nghiệp vụ gốc của L1–L7 thì đọc hai tệp trên; mọi chỗ hai tệp đó và tài liệu này khác nhau thì **tài liệu này thắng** (đã ghi rõ ở mục 2.1).

Tài liệu gồm 10 mục và 2 phụ lục. Phụ lục A là bảng so sánh tính năng × 8 nền tảng kèm 9 tiêu chí chấm; Phụ lục B là tham chiếu nguồn theo tính năng.

---

## Tóm tắt

- **Mục đích:** đây là một cuộc **thử nghiệm so sánh** để Thầy chốt **một** nền tảng duy nhất, mốc chốt **cuối tháng 3/2027 hoặc sau**. NocoEdu được làm tới mức đứng ngang các nền tảng khác trên cùng phạm vi nghiệp vụ, rồi chấm điểm. Không chuyển dữ liệu giữa các app, không tắt app nào.
- **Cấu trúc:** LOPONE-12 là **xương sống tiền và buổi** (sổ quỹ, thu học phí nhiều đợt, bảo lưu, lương HLV). Phần "tinh hoa" bổ sung báo cáo, tuyển sinh và chăm sóc, màn HLV, cổng phụ huynh, cộng thêm luật chung và khung chấm so sánh. Hai kế hoạch trùng nhau đã gộp thành **năm giai đoạn GĐ0–GĐ5**.
- **Hai luồng song song, gộp tuần tự:** luồng **Tiền** (sổ quỹ, thu học phí, lương, bảo lưu, đối soát) và luồng **Còn lại** (báo cáo, tuyển sinh, HLV, phụ huynh). Mỗi PR có nhãn **Gộp khi**: `[ngay]`, `[sau 31/12]` hoặc `[chờ Thầy]` (PR trang công khai); L1 và L1-KH là ngoại lệ `[ngoại lệ]` có quyết định (mục 4.4).
- **Không làm lệch DUO-80:** PR ghi tiền hoặc ghi buổi chỉ gộp vào `main` sau lượt nhập Lark cuối ngày 31/12/2026; không sửa `server/edu/lark/*` trong 16–31/12 (cửa sổ cấm này thống nhất ở mọi chỗ trong tài liệu). L1 (đã code, đã qua QA) gộp **muộn nhất 21/12** để lên production lượt thứ Ba 22/12, trước buổi tập huấn 25/12; **nút hoãn/hủy và lịch nghỉ chỉ mở từ 01/01**.
- **Quy mô:** 68 hạng mục và 74 PR (một _hạng mục_ là một tiêu đề `####` ở mục 6, mã gốc L-x, D-x, N-x; một tiêu đề có thể gồm 2–3 PR a/b/c), trong đó 66 PR chắc chắn và 8 PR có điều kiện (chỉ làm sau khi chốt nền tảng hoặc khi có đủ đầu vào). Luồng Tiền 21 PR chắc chắn, luồng Còn lại 45 PR chắc chắn.

| Giai đoạn                     | PR chắc chắn luồng Tiền | PR chắc chắn luồng Còn lại | PR có điều kiện | Cộng   |
| ----------------------------- | ----------------------- | -------------------------- | --------------- | ------ |
| GĐ0 Dọn nền                   | 0                       | 6                          | 1               | 7      |
| GĐ1 Trước 01/01               | 0                       | 3                          | 0               | 3      |
| GĐ2 Quản lý, học phí, báo cáo | 18                      | 5                          | 0               | 23     |
| GĐ3 Tuyển sinh, chăm sóc      | 3                       | 18                         | 0               | 21     |
| GĐ4 HLV                       | 0                       | 5                          | 1               | 6      |
| GĐ5 Phụ huynh                 | 0                       | 8                          | 6               | 14     |
| **Tổng**                      | **21**                  | **45**                     | **8**           | **74** |

- **Ba việc có hạn cứng:** (1) L1 gộp muộn nhất 21/12 và lên production 22/12 để tập huấn HLV 25/12; (2) N-03 (sửa ngưỡng điểm danh, đếm có mặt) lên production trước 25/12; (3) D3-01a (đổi giáo viên, dạy thay) gộp muộn nhất 28/12, lên production 29/12, có trước 01/01.
- **Việc cần Thầy cung cấp** (có hạn, mục 7.1): số dư cuối ngày 31/12, bảng thưởng sĩ số, xác nhận thù lao đang lưu, dòng tiêu đề cột sao kê, danh sách gói nợ dở do kế toán nhập.
- **Việc Ops** (mục 7.2): kiểm nocofin và NocoCRM còn chạy không; chuyển hướng `nocoedu.dsc.edu.vn` về `/main/`.
- **Chấm so sánh cuối mỗi tháng**, không dừng 2 tuần sau mỗi giai đoạn.

---

## 1. Bối cảnh và mục đích

CLB đang chạy song song nhiều nền tảng quản lý để **so sánh rồi chốt một nền tảng duy nhất**:

| Nền tảng                                    | Vai trò hiện tại                                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| nocoedu (NocoBase template `2.0.0-beta.11`) | App học vụ chính. Đang nhận dữ liệu Lark theo DUO-80; HLV điểm danh trên đó từ 01/01/2027. Sổ quỹ và lương HLV làm tại đây (U5) |
| covuaduongsinh (Next.js 15 + Payload 3)     | Monorepo ops/crm/lms/pair/sale/knowledge/fen2pdf. Phủ rộng nhất, nhưng Lark vẫn là gốc, dữ liệu ops chỉ tới 30/05               |
| dsc.edu.vn (EzyPlatform) + plugin dsc-club  | Gần NocoEdu nhất về nghiệp vụ (FIFO, học bù, bảo lưu, báo cáo nháp rồi công bố)                                                 |
| nocofin (NocoBase 3)                        | Tài chính cũ: sổ quỹ, thu học phí, outbox sang nocoedu. Còn chạy hay không do Ops kiểm (mục 7.2)                                |
| nococoach (NocoBase 3)                      | Học liệu HLV: FEN/PGN, puzzle, link chấm trên máy chủ, in A4, AI nháp                                                           |
| erpchess (Vite/React + Supabase)            | Thiết kế học phí và tuyển sinh tốt: hoá đơn `/pay/token`, giảm giá, nhắc chống trùng, lead đặt học thử                          |
| EzyERP, EzyCRM                              | Đang thử song song theo U5 và INT-10. Chưa có dữ liệu chấm; để "?" ở Phụ lục A tới khi có                                       |

NocoEdu đã vững ở lõi học vụ và số buổi: học viên, phụ huynh, đồng ý, lên cấp; cơ sở, lớp, lịch; điểm danh 6 trạng thái; gói buổi trừ theo thứ tự nộp (FIFO); đối soát; tab Cần thu; phiếu báo kỳ học phí; chương trình, kỹ năng, ma trận lỗ hổng; sao lưu JSON; bảng dữ liệu kiểu Lark; nhập Lark; webhook NocoCRM; API ext chỉ đọc; MCP; AI chỉ đọc; nhắc việc web push.

NocoEdu còn yếu ở bốn chỗ: chứng từ và điều chỉnh tiền, buổi (sổ quỹ, hủy phiếu, thu nhiều đợt, bảo lưu); chăm sóc và tuyển sinh có quy trình; màn hằng ngày của HLV trên điện thoại; toàn bộ trải nghiệm phụ huynh.

**Mục đích của kế hoạch:**

1. Lấp các khoảng trống thật sự cần, để khi so sánh NocoEdu được chấm trên cùng phạm vi nghiệp vụ với các nền tảng khác.
2. Giữ NocoEdu tự đứng: không phụ thuộc cứng vào app khác, không bê mã, không chuyển dữ liệu.
3. Có số đo sau mỗi tháng để Thầy quyết đi tiếp, sửa hướng hoặc dừng. **Mốc chốt một nền tảng: cuối tháng 3/2027 hoặc sau.** Vì mốc này đủ muộn, phần HLV (GĐ4) và phụ huynh (GĐ5) được làm đầy đủ; nếu Thầy chốt sớm hơn thì GĐ4–GĐ5 bị cắt (mục 6.0).

---

## 2. Quan hệ với các kế hoạch và việc đang chạy

### 2.1 PLAN-DSC-EDU-LOPONE-12 là xương sống

- Thầy duyệt 07/12/2026 ("duyệt luôn và triển khai ngay"). L1 đã code, có test, qua QA; L2–L7 chưa làm.
- **Giữ nguyên:** bảy câu L0 (mục 7 của kế hoạch LOPONE), các quyết định **U1–U6** (mục 7b), **bảng gói 7c** (gói 10/20/40 buổi), **luật gói 40** (nộp trước 3.000.000, 7 ngày nộp đủ 2.500.000, quá hạn quản lý bấm "Chuyển thành gói 20"), **không hoàn tiền** khi nghỉ giữa gói (mục 7 #2).
- Tóm các quyết định đó để người làm khỏi mở lại:
  - **U1** cộng buổi theo đợt thu: đợt 1 cộng sau buổi học thử; đợt sau cộng khi số buổi của đợt trước về 0; mỗi học viên có hai số "đang học" và "chờ cộng".
  - **U2** quà gắn gói, người thu không chọn ưu đãi, không có ưu đãi thêm.
  - **U3** biên nhận in họ tên học viên, họ tên phụ huynh, số điện thoại.
  - **U4** bảo lưu tối đa 6 tháng, tính cho đợt nộp gần nhất.
  - **U5** sổ quỹ và lương HLV làm ở NocoEdu, EzyERP thử song song, có nút xuất CSV theo tháng.
  - **U6** sổ quỹ bắt đầu 01/01/2027.
- **Điểm khác với bản LOPONE gốc (tài liệu này thắng):**
  - Lịch: L1 gộp 18–21/12 (muộn nhất 21/12, lên production 22/12); L2-1…L2-3 và L3-1…L3-3 (a, b, c) code trong tháng 12 và gộp 02–08/01, L3-4 và L3-5 gộp 09–15/01 (quyết định 1 và 2).
  - Tên bảng danh mục gói: **`eduBangGia`**, không dùng `eduGoiHoc` (trên `main`, `eduGoiHoc` là bảng gói **đã bán** của từng học viên và nocofin đang đọc).
  - L2, L3 tách nhiều PR nhỏ (mục 6.3).
  - Danh sách chờ lớp **là** trạng thái `cho_xep_lop` đã có, bảo lưu là **bản ghi riêng** (quyết định 16).
  - L6 (lead chốt → danh sách chờ) đi qua cổng tiếp nhận D2-03a, không dựng webhook thứ hai.
  - L7 gộp với D3-02 thành một màn.
  - Ranh giới cũ giao sổ quỹ và thù lao HLV sang nocofin **bỏ**: sổ quỹ và lương làm trong NocoEdu.
  - Thu tiền sách theo gói kể cả tái tục, ghi vào `eduNopSach` (quyết định 10).
  - Gói ngoài bảng chỉ Quản trị tạo (quyết định 11).

### 2.2 DUO-80 (chuyển Larkbase sang NocoEdu)

| Mốc DUO-80                                                                                   | Ràng buộc cho kế hoạch này                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Đợt 1: nhập production 10–15/12                                                              | Chỉ **gộp** Đợt 0 (GĐ0) và PR không ghi tiền, không ghi buổi; PR tiền (L2, L3, D1-01) chỉ code và giữ PR nháp, chưa gộp. L1 rebase xong và qua QA trong giai đoạn này                                 |
| Đợt 1a: 16–31/12, cập nhật Lark hằng tuần                                                    | **Không sửa** `server/edu/lark/*` trong 16–31/12. PR tách `ke-hoach.ts` (L1-KH, nhãn `[ngoại lệ]`) chỉ gộp **trước lượt dry-run mà Thầy duyệt bảng lệch** (hạn tạm 12/12, mục 6.1); quá mốc đó thì bỏ |
| COS Đào tạo hướng dẫn HLV 25/12                                                              | L1 và N-03 đã lên production; tập huấn trên bản đã gộp, nút hoãn/hủy chưa mở                                                                                                                          |
| 31/12: lượt nhập cuối                                                                        | Sau mốc này mới gộp mọi PR ghi tiền hoặc ghi buổi. Thầy chốt **số dư cuối ngày 31/12** (đếm tiền mặt từng cơ sở, số dư ngân hàng) để nhập khi L2 lên                                                  |
| 01/01/2027: HLV điểm danh trên NocoEdu                                                       | L1 và D3-01a có trước mốc này; nút hoãn/hủy buổi và lịch nghỉ mở từ 01/01                                                                                                                             |
| DUO-80 đợt 2: thay 6 tự động hoá Lark bằng bot báo tin                                       | Gộp với D2-08 thành **một** cơ chế nhắc, không dựng cơ chế thứ hai                                                                                                                                    |
| Nhóm C và D của DUO-80 (Tương tác PH, Interaction Lead, Trial lesson, Bài học, Nick Lichess) | Chỉ xuất lưu trữ. Bảng mới có `externalId` để nhập sau nếu cần                                                                                                                                        |

Nhập Lark (`lark/ghi.ts`, `lark/cap-nhat.ts`) ghi thẳng điểm danh và số buổi, **không** đi qua `lockSessionRule`; vì vậy L1 không làm đổi số buổi đã nhập, với điều kiện phần `ke-hoach.ts` được tách ra.

### 2.3 EDU-14 (PR #61) và PR #42

- **PR #61 (PLAN-DSC-EDU-14) đóng**, phần còn lại gộp vào kế hoạch này (quyết định 8):
  - Phần A còn lại (Kanban, Lịch, bảng kiểu Lark): làm khi cần ở GĐ3, dùng lại `DataTable`/table-views, **không sửa tại ô** với tiền, học phí, số buổi; sửa ô trạng thái sang nghỉ phải mở hộp thoại lý do (D2-06).
  - Phần B (gộp nococoach, ds-knowledge, nocotour): thay bằng GĐ4 (D3-05, D3-07 và D3-06 có điều kiện).
  - L2 thay phần "sổ quỹ" ở đợt 4 Phần B của EDU-14.
  - Các nhánh `feat/edu14-goi-mac-dinh` và `feat/edu14-trang-thai-hoc-vien` đã gộp vào `main` qua PR #66 (`7dbc802`, `e75502f`); không còn lo trùng nhánh.
- **PR #42** (cổng phụ huynh cũ, còn lộ nhận xét nháp) **đóng** (quyết định 29); D4-01 làm lại theo thiết kế mới.

### 2.4 nocofin, NocoCRM, EzyERP

- **nocofin:** không sửa trong các PR này. **Rủi ro giữ nguyên:** nocofin nhập `thanhToan` **không lọc trạng thái**, nên phiếu đã hủy (L3-2), gói đã hủy (D1-06a) và nhiều dòng thu của cùng một gói (thu theo đợt) lọt vào báo cáo thu của nocofin cho tới khi nocofin lọc `trangThai='hieu_luc'` và bỏ gói `da_huy`. Mỗi PR đổi nghĩa cột tiền có mục "Tác động lên nocofin" trong mô tả. `thanhTien` giữ nghĩa "số phải thu sau giảm". Các endpoint `tichHop/ghiNhanHocPhi`, `huyHocPhi` **không làm** (không phải tinh hoa, chỉ làm khi chốt nền tảng).
- **NocoCRM:** làm tuyển sinh và chăm sóc thẳng trong NocoEdu; webhook `/edu/crm/lead-sync` giữ làm **alias** của cổng tiếp nhận D2-03a (alias không bắt cờ đồng ý). Dù NocoCRM còn chạy hay không thì alias vẫn giữ.
- **EzyERP, EzyCRM:** thử song song. Không đồng bộ dữ liệu; sổ quỹ và bảng lương NocoEdu có nút xuất CSV theo tháng (L2-3, L5-2) để đối chiếu.
- **Zalo OA:** chưa giao cho NocoEdu; gửi tin phụ huynh bằng tay tới khi chốt nền tảng (quyết định 27).

### 2.5 Ngoài phạm vi

- Chuyển dữ liệu giữa các app; tắt app nào.
- Báo cáo lãi lỗ, dòng tiền ròng, tài chính giải đấu.
- Chuyển lớp sang lớp có đơn giá khác, khuyến mãi ngoài gói, tồn kho quà, tự động báo phụ huynh khi hoãn/hủy (chờ kênh Zalo).
- Học phí: chu kỳ theo hạn ngày, ghim buổi vào kỳ bằng tay, xuất XLSX, ảnh bill đính kèm, đa tiền tệ, hóa đơn điện tử VAT.
- Tuyển sinh: trình dựng landing page, Meta Pixel/CAPI, chat trong app, AI soạn tin win-back, phân việc tự động.
- Giải đấu: bốc thăm trong NocoEdu (chỉ đăng ký và xuất TRF; quyết định 21).
- Học liệu: kho puzzle Lichess đầy đủ, trình xem PGN, engine và bàn cờ GPL, đồng bộ Lichess, rating Glicko-2, lớp học realtime, huy hiệu, xuất docx/PDF từ máy chủ, AI soạn bộ bài.
- Phụ huynh: tài khoản bằng mật khẩu, email cho phụ huynh, tin tự động không qua duyệt, web push cho phụ huynh, tài khoản học viên.

---

## 3. Quyết định đã chốt ngày 09/12/2026

Chủ nhân đồng ý **hết 29 đề xuất** (mọi đáp án ⭐). Cột cuối ghi hạng mục bị tác động.

### 3.1 Bảng 29 quyết định

| #   | Quyết định                                                                                                                                                                                                                                       | Tác động                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| 1   | **L1** (hôm nay, lịch nghỉ, hoãn/hủy buổi, đã code) gộp **muộn nhất 21/12** (cửa sổ 18–21/12) để lên production lượt 22/12, trước tập huấn 25/12; nút hoãn/hủy và lịch nghỉ **mở từ 01/01**. Ngoại lệ có chủ đích của luật chờ sau 31/12         | L1, L1-KH, N-03, N-04 (rebase), D3-01a, tập huấn 25/12                             |
| 2   | Sổ quỹ và thu học phí nhiều đợt **code ngay tháng 12**; **L2-1…L2-3 và L3-1…L3-3 (a, b, c) gộp 02–08/01** (L2-1 muộn nhất 04/01 để lên production 05/01), **L3-4 và L3-5 gộp 09–15/01**; Thầy chốt **số dư cuối ngày 31/12** và nhập trước 08/01 | L2-1…L2-3, L3-1…L3-5, D1-01, D1-06a, D1-09a, D1-04b, D1-07                         |
| 3   | Mốc chốt một nền tảng: **cuối 3/2027 hoặc sau**                                                                                                                                                                                                  | Phạm vi GĐ4, GĐ5; lịch chấm so sánh                                                |
| 4   | PR không đụng tiền, số buổi: **trợ lý gộp khi kiểm tra đạt, Thầy duyệt theo đợt**. PR tiền, số buổi, trang công khai luôn chờ Thầy (trang công khai mang nhãn `[chờ Thầy]`)                                                                      | Nhịp gộp mọi PR `[ngay]` và `[chờ Thầy]` (mục 4.4, 4.5)                            |
| 5   | Lên bản chạy thật **theo lịch cố định mỗi tuần, thứ Ba** (22/12, 29/12, 05/01, 12/01, …), tránh lượt nhập Lark, 25/12 và 31/12                                                                                                                   | Mục 4.5                                                                            |
| 6   | Sau mỗi giai đoạn **làm liền, chấm so sánh cuối mỗi tháng** (không dừng 2 tuần)                                                                                                                                                                  | Mục 4.7                                                                            |
| 7   | Bảng chấm so sánh **thêm EzyERP và EzyCRM**, giữ trọng số đề xuất                                                                                                                                                                                | Phụ lục A                                                                          |
| 8   | EDU-14: **gộp phần còn lại vào kế hoạch mới, đóng PR #61**                                                                                                                                                                                       | Mục 2.3                                                                            |
| 9   | Gói nhập từ Lark đang nợ dở: **giữ số buổi đã cộng, chỉ ghi "còn nợ", kế toán nhập**                                                                                                                                                             | L3-3b, D1-04b, D1-07                                                               |
| 10  | Tiền sách 200.000đ: **thu theo gói, kể cả tái tục**; ghi vào `eduNopSach`                                                                                                                                                                        | L3-1, L3-3c                                                                        |
| 11  | Gói ngoài 3 gói chuẩn (tặng, học bổng, giảm anh em, kèm riêng): **chỉ Quản trị tạo, ghi lý do; khóa giá gõ tay**                                                                                                                                 | L3-1                                                                               |
| 12  | Sửa sai: **hủy phiếu thu, hủy gói, gộp trùng phụ huynh chỉ Quản trị; Quản trị và Kế toán được sửa số buổi**                                                                                                                                      | L3-2, D1-06a, D1-01, D2-05                                                         |
| 13  | Lương HLV: **chạy thử song song tháng 1, chính thức từ tháng 2**. Cần Thầy gửi bảng thưởng sĩ số và xác nhận thù lao đang lưu                                                                                                                    | L5-1, L5-2                                                                         |
| 14  | Trợ giảng: **thù lao riêng mỗi buổi** (cột `eduHoSoGv.thuLaoTroGiang`); **thưởng sĩ số chỉ cho HLV chính**                                                                                                                                       | D3-01b (đi trước L5-1), L5-1                                                       |
| 15  | Tự khớp sao kê ngân hàng: **có, 1 tài khoản** (Thầy gửi dòng tiêu đề cột sao kê)                                                                                                                                                                 | D1-08a, D1-08b                                                                     |
| 16  | **"Chờ xếp lớp" chính là danh sách chờ**; bảo lưu là **bản ghi riêng** có ngày bắt đầu và hạn; em đang "tạm nghỉ" **không tự thành bảo lưu**                                                                                                     | L4-1, L4-3, D2-06, L6                                                              |
| 17  | Bảo lưu làm **tháng 2**; **báo trước 14 ngày, quá hạn mất buổi**                                                                                                                                                                                 | L4-1, L4-2                                                                         |
| 18  | Vai mới: **chưa cần**, quản lý cơ sở kiêm; người duyệt có thể là người viết                                                                                                                                                                      | Seed quyền D2-01, D2-04, D2-07, D4-02                                              |
| 19  | Trẻ học thử không đăng ký: **ẩn tên sau 365 ngày**                                                                                                                                                                                               | D2-02a                                                                             |
| 20  | Học viên học 2 lớp cùng lúc: **không có, bỏ phần này**                                                                                                                                                                                           | D1-10 bỏ                                                                           |
| 21  | Giải đấu nội bộ: **chỉ đăng ký và xuất file TRF** cho phần mềm xếp cặp                                                                                                                                                                           | D2-10a, D2-10b (rút gọn)                                                           |
| 22  | Nhắc nhân viên chúc sinh nhật: **có, chỉ học viên** (không HLV)                                                                                                                                                                                  | D2-11                                                                              |
| 23  | Khung giáo án theo cấp gắn vào buổi: **chưa cần**                                                                                                                                                                                                | D3-03 bỏ                                                                           |
| 24  | AI soạn nháp nhận xét tháng: **chưa làm**                                                                                                                                                                                                        | D3-04b bỏ                                                                          |
| 25  | Trang ai có link là xem được: **mở dần sau 01/01, Thầy duyệt từng trang**                                                                                                                                                                        | D2-03b, D2-10a (phần công khai), D3-06, D4-01, D4-03b, D4-05, D4-06, D4-07, D1-09b |
| 26  | Cổng phụ huynh hiện: **số buổi, lịch, nhận xét tháng đã duyệt; không hiện tiền**                                                                                                                                                                 | D4-03b, D4-02                                                                      |
| 27  | Zalo OA: **chưa giao, gửi tay tới khi chốt nền tảng**                                                                                                                                                                                            | D4-09, D4-10, D4-04, D4-11, D4-12 ra khỏi phạm vi                                  |
| 28  | Chứng nhận lên cấp có mã tra cứu: **tên viết tắt, Thầy ký**                                                                                                                                                                                      | D4-06, D4-07                                                                       |
| 29  | Cổng phụ huynh cũ (PR #42): **đóng, làm lại theo thiết kế mới**                                                                                                                                                                                  | D4-01a, D4-01b                                                                     |

### 3.2 Mặc định trợ lý tự quyết (đã nằm trong quyết định "Em tự quyết")

- **Hai luồng song song** (Tiền / Còn lại), gộp tuần tự (mục 4.6).
- **Điểm danh offline chỉ lưu tạm điểm danh**, không lưu nhận xét trong máy HLV (L7).
- **Bài tập HLV soạn là riêng** tới khi chia sẻ (D3-05a, D3-05b).
- **Các mặc định nhỏ LOPONE-12 đã duyệt giữ nguyên:** hoãn có học bù, hủy không bù, chỉ quản lý được hoãn/hủy; buổi đã điểm danh không hoãn/hủy được; "sắp hết buổi" khi còn ≤ 2 buổi, "nghỉ nhiều" khi vắng ≥ 3 buổi trong 30 ngày; 1 quỹ ngân hàng chung + 1 quỹ tiền mặt mỗi cơ sở; chặn chi và chuyển quỹ vượt số dư; Quản trị khóa sổ tháng, sửa bằng phiếu điều chỉnh có lý do; hết 6 tháng bảo lưu báo trước 14 ngày; thưởng sĩ số tính theo học viên có mặt, bảng bậc đổi chỉ áp từ kỳ sau; buổi hoãn/hủy không tính công HLV.
- **Ops kiểm** nocofin và NocoCRM còn chạy không (mục 7.2).
- **Mặc định nghiệp vụ bổ sung:**
  - học viên cũ tái tục không có buổi học thử thì **đợt 1 cộng buổi ngay**;
  - công HLV tháng 12 vẫn tính như cũ từ dữ liệu Lark; L5 bắt đầu từ kỳ tháng 1;
  - gói đã bán giữ giá cũ khi đổi bảng giá;
  - báo phụ huynh khi hoãn/hủy buổi: chép lời nhắn gửi tay tới khi có kênh gửi;
  - đổi giáo viên (D3-01a): QLCS và Quản trị đổi được; GV dạy thay thấy lớp từ hôm qua tới ngày mai; buổi đã điểm danh chỉ Quản trị đổi, kèm lý do.
- **Người làm tự quyết:** tên bảng, migration, mã lỗi; cách khóa nút hoãn/hủy tới 01/01; tiền tố số phiếu (gợi ý `BL` biên lai, `DN` đề nghị thu; không trùng `PT-` của nocofin); helper giới hạn tần suất; thư viện QR và nén giấy phép MIT; ngưỡng hiệu năng.

---

## 4. Luật chung

### 4.1 Luật tiền (rút từ LOPONE-12 mục 6)

- **Tiền là số nguyên VND**; ngày dạng `YYYY-MM-DD`, múi giờ Việt Nam.
- Mọi thay đổi tiền hoặc số buổi đi qua **một route có tên, trong một transaction**; không cho `updateOne` sửa trường tiền hoặc số buổi. **`moveBalance` là nơi duy nhất đổi số buổi.**
- **Bút toán chỉ thêm, không sửa, không xóa.** Hủy là thêm thông tin hủy (lý do bắt buộc), hoặc thêm dòng đảo. Sửa sai sau khóa sổ bằng phiếu điều chỉnh.
- **Chống ghi trùng** bằng `mutation_receipts` (đã có migration `202611020002_create_mutation_receipts.ts`), bắt buộc cho mọi thao tác tiền mới: thu, hủy, chi, chi lương.
- **Số chứng từ** (phiếu thu, chi, chuyển quỹ, đề nghị thu) cấp bằng **bộ đếm an toàn trong transaction**, không lấy "số lớn nhất + 1". Lệnh khôi phục sao lưu không ghi đè dòng trùng id nên bộ đếm có thể thấp hơn số đã khôi phục: mọi PR cấp số phải có test **"khôi phục sao lưu rồi ghi tiếp vẫn ra đúng số kế tiếp"**, và test hai ghi đồng thời không trùng số, chạy cả SQLite và Postgres.
- **Phiên bản quy tắc** lưu trên mỗi quyết toán và mỗi gói bán kèm quà (như `lockSessionRule` chốt quy tắc trừ buổi).
- **Xem trước rồi xác nhận** cho mọi thao tác quyết toán (mẫu `xemTruoc` / `xacNhan` của nhập CSV).
- **HLV không thấy tiền.** Quản lý cơ sở chỉ thấy cơ sở mình; tiền mặt do quản lý cơ sở thu chỉ vào quỹ tiền mặt cơ sở đó.
- **Cộng buổi theo đợt thu (U1)**; không hoàn tiền khi nghỉ giữa gói.
- Quy tắc phân bổ FIFO chỉ nằm ở `server/edu/phan-bo-goi.ts`; "Cần thu" một nguồn `can-thu.ts`, `balanceBand`, `LOW_BALANCE_THRESHOLD`; trạng thái có mặt, vắng, miễn trừ chỉ lấy từ `PRESENT_STATUSES`, `ABSENT_STATUSES`, `FREE_STATUSES`.

### 4.2 Quy ước NocoEdu (mặc định cho mọi PR)

**Nền tảng và chỗ đặt mã**

- NocoBase template `2.0.0-beta.11`, TypeScript, pnpm, Node 24.
- Mã nghiệp vụ nằm ở:
  - `database/main/migrations/`;
  - `server/routes/edu-*.ts` (route) và `server/edu/*.ts` (quy tắc thuần, có test riêng);
  - `client/pages/edu/`; quyền trang khai báo ở `client/routes.ts` dạng `edu.<id>`;
  - `server/edu/permissions.ts`, `server/edu/record-access.ts`.
- Đọc Skill của plugin trước khi tự làm thứ plugin đã có (AGENTS.md). Không viết cứng base path (`/main`).

**Dữ liệu**

- Migration chỉ thêm và luôn có `down`. Tên dạng `<YYYYMMDDnnnn>_<mô tả>`; số ngày lấy lúc làm.
- **Bảng nghiệp vụ mới:**
  - vào `BACKUP_TABLES` trong cùng PR, **bảng cha đứng trước bảng con** (lệnh khôi phục chèn theo đúng thứ tự, FK không hoãn được);
  - thêm một dòng `everyTable` trong `tests/server/edu-crm-backup.test.ts`;
  - nâng `BACKUP_VERSION` **lúc gộp** (không ghi cứng số trong kế hoạch; PR gộp sau rebase lấy số kế tiếp).
- **Bảng vận hành, nhật ký, thông tin đăng nhập** (giới hạn tần suất, link, phiên, token, hàng đợi AI) không vào `BACKUP_TABLES`. Ghi lý do trong comment và trong danh sách loại trừ của N-01.
- Không dùng FK tự trỏ; khi cần thì dùng cột số có index (xem D2-05).

**Route và quyền**

- Mỗi route có `auth.required()` + `needs()`, `apiValidator`, `describeRoute`. Route ghi có `describeAudit`, che trường nhạy cảm (SĐT, token, nội dung tự do).
- Ghi qua Repository có `Idempotency-Key` cho `createOne/updateOne/deleteOne`. Với action tuỳ biến, key là **tuỳ chọn** (opt-in theo `SubmissionProvider`); bản thân thao tác phải idempotent theo trạng thái.
- **Phân giải mọi policy trước** `database.transaction`, tránh treo SQLite.
- **Composite quyền:**
  - Composite dùng với `authorizeRepository` có đúng **một collection và một scope**.
  - Composite nhiều collection chỉ dùng với `needs()`.
  - Grant mới đi qua seed mới; generator bỏ action đó khỏi seed `…0002`.
  - Thêm action vào composite đã có thì đẩy vào grant sẵn có, theo mẫu `202611110001_edu_hoc_vien_import_grant`.
- **Bảng mới có phạm vi** thì thêm vào `SCOPED_COLLECTIONS` và resolver trong `record-access.ts`, lọc bằng **cột cấu trúc** (ví dụ `coSoId`). Không lọc theo id đọc trước trong cùng request (edu.md:10).

**Dữ liệu trẻ em**

- Lưu tối thiểu: tên và năm sinh. Log và nhật ký chỉ có id và mã.
- Web push chỉ gửi số đếm.
- Bảng nhạy cảm vào danh sách chặn MCP (N-02); không đưa vào `/api/ext` hay 5 AI tool.
- Xuất CSV qua `csvCell` và ghi một dòng `eduXuatDuLieuNhatKy`.
- **Route công khai** là ngoại lệ có chủ đích của `auth.required()`, ghi rõ trong `.agents/rules/edu.md`. Làm theo mẫu `public-shares` của nococoach:
  - `security: []`, `bodyLimit`;
  - `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`;
  - token lưu dạng băm SHA-256;
  - giới hạn tần suất qua helper dùng chung (mục 10), IP lấy bằng `Auth.clientAddress` kèm `trustedProxies`;
  - sai, hết hạn, thu hồi đều trả cùng một 404.

**Giao diện**

- shadcn/ui và token Tailwind ngữ nghĩa; đủ hai theme.
- Ảnh hoặc bản in rời app (phiếu báo, biên lai, chứng nhận, phiếu bài tập) dùng bảng màu cố định, là ngoại lệ đã có tiền lệ.
- Chuỗi trong `client/locales/edu-copy-*.ts`, đủ vi/en/zh.
- Danh sách mới dùng `DataTable`/table-views (PR #61 Phần A). **Không sửa tại ô** với tiền, học phí, số buổi.

**Gửi tin**

- Luôn qua plugin notification: `send()` kèm `idempotencyKey`, `sendTransient()` cho mã một lần, các registry để thêm kênh. Không tự viết bộ gửi.

**Kiểm thử và CI**

- Test ở `tests/{client,server,database,playwright}`.
- Mỗi migration có test up/down/up trong `tests/database/edu-migrations.test.ts`.
- Seed quyền có test trong `edu-permission-sets.test.ts`; quyền trang ghim trong `client-routes.test.ts`.
- File test server mới chạm phạm vi dữ liệu thì thêm vào job Postgres trong `ds-check.yml`.
- CI `pnpm check`: oxlint deny-warnings, prettier, tsc, vitest, build; chặn license copyleft.
- Phụ thuộc mới ghim phiên bản chính xác, đã phát hành ít nhất 2 tuần.

**Tài liệu**

- Kế hoạch riêng `docs/plans/YYYY-MM-DD-ke-hoach-<slug>.md` bằng tiếng Việt **chỉ cho PR cỡ L, PR tiền và trang công khai**; PR khác mô tả trong thân PR. Mọi PR cập nhật `.agents/rules/edu.md` khi đổi quy tắc.
- Mã giữ tiếng Anh; câu chữ giao diện tiếng Việt.

### 4.3 Chống mục tiêu: những điều khiến kế hoạch thất bại dù phần mềm vẫn chạy

| #   | Điều phải tránh                                                                                                                           | Dấu hiệu sớm                                                               |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| C1  | **Phụ thuộc cứng app khác.** Tính năng chỉ chạy được khi nocofin, NocoCRM, ds-pair hay ds-lms đang chạy                                   | Route gọi HTTP sang app khác trong luồng chính; test cần app khác          |
| C2  | **Bê mã** của 5 app, kể cả mã MIT, hoặc chép chuỗi giao diện và bố cục đặc trưng                                                          | Diff có khối giống hệt nguồn; thiếu NOTICE                                 |
| C3  | **Kéo vào giấy phép copyleft:** chessground, chessops, stockfish, `@lichess-org/pgn-viewer`, tournament-pairings, asset Lichess (AGPL)    | CI chặn license đỏ; `pnpm-lock.yaml` có tên bị cấm                         |
| C4  | **Lộ dữ liệu trẻ em:** HLV thấy lớp khác; phụ huynh thấy con nhà khác; tên hay SĐT trong log, web push, MCP, AI, `/api/ext`               | Test phạm vi thiếu ca "đổi id"; web push có `names`                        |
| C5  | **Làm chậm hoặc hỏng DUO-80:** sửa `import-lark` trong 16–31/12; ghi tiền hoặc buổi gộp vào `main` trước lượt nhập cuối, gây lệch hai lần | PR chạm `server/edu/lark/*` trong 16–31/12 (trừ L1-KH gộp trước dry-run)   |
| C6  | **Hai cách tính cho cùng một con số:** FIFO, "Cần thu", danh sách trạng thái có mặt hoặc vắng                                             | `<= 2` hoặc `['co_mat','hoc_bu']` viết tay; hàm tính kỳ thứ hai            |
| C7  | **Làm hai lần** với LOPONE-12 (nay là một kế hoạch), PR #61, nocofin                                                                      | Hai bảng gói, hai sổ hủy phiếu, hai hàng đợi gửi phụ huynh                 |
| C8  | **Sửa số dư ngoài `moveBalance`; sửa hoặc xoá dòng sổ tiền**                                                                              | `updateOne` trên cột tiền hoặc số buổi                                     |
| C9  | **Phình phạm vi:** làm PR cỡ L trước khi câu hỏi mở được trả lời; PR không test                                                           | PR > 1 tính năng; tính năng "có điều kiện" bắt đầu khi chưa có câu trả lời |
| C10 | **So sánh không công bằng:** đo trên dữ liệu khác nhau, chỉ đếm số tính năng                                                              | Biên bản thiếu tiêu chí 2 (đúng số) và 3 (bảo vệ dữ liệu)                  |

### 4.4 Nhãn Gộp khi

| Nhãn          | Nghĩa                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[ngay]`      | Gộp vào `main` khi QA đạt. Dùng cho PR **chỉ đọc**, PR không ghi tiền và không ghi buổi, PR sửa lỗi; **không** dùng cho trang công khai (nhãn `[chờ Thầy]`)                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `[sau 31/12]` | PR **ghi tiền** (`eduThanhToan`, `eduGoiHoc`, `eduNopSach`, sổ quỹ, phiếu thu từ đề nghị thu), **ghi buổi** (`soBuoiConLai`, `eduSoDuNhatKy`, `eduDiemDanh`, trạng thái buổi, qua `moveBalance` hoặc `saveAttendanceRow`), migration đổi cấu trúc các bảng đó, hoặc chạm `server/edu/lark/*`. Mở PR nháp, giữ CI xanh, rebase hằng tuần, **chỉ gộp sau lượt nhập Lark cuối ngày 31/12/2026**                                                                                                                                                                                       |
| `[ngoại lệ]`  | Chỉ L1 và L1-KH. **L1:** gộp **muộn nhất 21/12** (cửa sổ 18–21/12) theo quyết định 1, để lên production lượt 22/12; có 3 migration (`eduDiemDanhNhatKy` mới, cột hoãn/hủy của `eduBuoiHoc`, `eduNgayNghi` mới), **không** đổi cấu trúc `eduThanhToan`, `eduGoiHoc`, `eduDiemDanh` và không đổi số dư; nút hoãn/hủy và lịch nghỉ mở từ 01/01. **L1-KH** (có điều kiện): chạm `server/edu/lark/ke-hoach.ts` nên đáng lẽ là `[sau 31/12]`, nhưng chỉ gộp **trước lượt dry-run mà Thầy duyệt bảng lệch** (hạn tạm 12/12, trước cửa sổ cấm 16–31/12); quá mốc đó thì bỏ, không gộp muộn |
| `[chờ Thầy]`  | PR **trang công khai** (cổng phụ huynh, đăng ký học thử, đăng ký sự kiện công khai, chứng nhận, link thanh toán, BTVN qua link). Trợ lý **không tự gộp** dù kiểm tra đạt: PR gộp khi Thầy duyệt PR (quyết định 4); sau khi gộp trang vẫn **tắt bằng cờ**, chỉ bật khi Thầy duyệt từng trang (T7, quyết định 25). Ghép được với `[sau 31/12]` khi PR cũng ghi tiền (D1-09b). Dùng thay cho `[ngay]` ở các PR này                                                                                                                                                                    |
| `sau Xn`      | Ghi thêm khi PR phụ thuộc PR khác; gộp tuần tự theo thứ tự ở mục 5                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

PR phụ thuộc một PR `[sau 31/12]` cũng chờ. PR mà khi làm lại chạm số buổi hoặc điểm danh thì chuyển sang `[sau 31/12]`. `[ngay]` không bao giờ dùng cho trang công khai.

### 4.5 Cách gộp và lên production

- **PR không đụng tiền, số buổi** (nhãn `[ngay]`): **trợ lý gộp khi kiểm tra đạt** (CI xanh gồm job Postgres khi chạm dữ liệu, test phạm vi, mô tả PR có mục tác động). **Thầy duyệt theo đợt**: một lần xem cho cả nhóm PR đã gộp trong tuần, qua bản chạy thử, không duyệt từng PR.
- **PR tiền, số buổi và trang công khai luôn chờ Thầy duyệt** trước khi gộp: gồm mọi PR `[sau 31/12]`, `[ngoại lệ]` và mọi PR `[chờ Thầy]` (cổng phụ huynh, đăng ký học thử, tra chứng nhận, link thanh toán, BTVN qua link). Duyệt PR để được gộp vào `main` (cờ tắt) khác với duyệt trang để được bật cờ (T7).
- **Gộp vào `main` khác với lên production.** Repo chỉ có CI `ds-check.yml`, không tự triển khai. **Lên production thứ Ba hằng tuần** (15/12, 22/12, 29/12, 05/01, 12/01, 19/01, …), gom mọi PR đã gộp trước lượt đó; PR kịp một lượt thứ Ba nếu gộp muộn nhất hết thứ Hai. Hạn cứng: **L1 gộp muộn nhất 21/12** (lên 22/12, trước tập huấn 25/12); D3-01a gộp muộn nhất 28/12 (lên 29/12, trước 01/01); **L2-1 gộp muộn nhất 04/01** (lên 05/01, để Thầy nhập số dư đầu quỹ trước 08/01). **Tránh** ngày chạy lượt nhập Lark, ngày 25/12 và ngày 31/12; lượt gần các ngày đó dời sang ngày làm việc kế tiếp.
- Ngoại lệ ngoài lịch: sửa lỗi nghiêm trọng, do COS và Thầy chấp thuận từng lần.
- **Mọi trang công khai bật bằng biến môi trường, mặc định tắt; mở dần sau 01/01, Thầy duyệt từng trang** (quyết định 25). Cổng phụ huynh chỉ mở sau khi D1-12 rà xong các số điện thoại dùng chung.
- Số migration và `BACKUP_VERSION` **lấy lúc gộp**, gộp tuần tự, mỗi PR rebase và chạy lại job Postgres.

### 4.6 Hai luồng song song

- **Luồng Tiền:** L2, L3, D1-01, D1-06a, D1-09a, D1-08, D3-01b (đi trước L5), L5, L4, D1-09b. Mọi PR ghi tiền hoặc số buổi theo hồ sơ học viên.
- **Luồng Còn lại:** tài liệu, Đợt 0, L1, báo cáo, tuyển sinh, chăm sóc, HLV, phụ huynh.
- Hai luồng code song song, nhưng **gộp tuần tự một PR một lần** theo thứ tự ở mục 5, để tránh đụng nhau ở `BACKUP_VERSION`, seed quyền và `record-access.ts`. Hai luồng là mặc định của trợ lý; ba luồng trở lên không dùng.
- Cột "Luồng" ở mỗi hạng mục và bảng thứ tự PR ở mục 5 cho biết ai làm gì.

### 4.7 Chấm so sánh

- **Cuối mỗi tháng** (31/01, 28/02, 31/03, rồi mỗi tháng nếu chưa chốt) viết biên bản `docs/plans/YYYY-MM-DD-ket-qua-so-sanh-thang-<n>.md`, tiếng Việt, gồm: danh sách PR đã gộp trong tháng; số đo kịch bản; bảng điểm 9 tiêu chí × 8 nền tảng (Phụ lục A.2); các ô Phụ lục A đã đổi, kèm bằng chứng; ý kiến người thử; quyết định của Thầy (đi tiếp, sửa hướng, dừng mảng đó).
- **Quy tắc công bằng:** chạy cùng kịch bản trên các nền tảng có tính năng tương ứng; ở nền tảng khác chỉ dùng dữ liệu mẫu hoặc dữ liệu sẵn có của nền tảng đó, **không đưa dữ liệu thật của trẻ sang app khác**; tiêu chí 2 chấm cho NocoEdu và dsc-club trên cùng bảng lệch của DUO-80; Ops điền các ô "?" ở Phụ lục A trước khi chấm tiêu chí 3 và 4.
- **Quy tắc đo theo lịch production:** biên bản tháng chỉ đo PR đã lên production trước ngày chốt tháng (thứ Ba hằng tuần, mục 4.5); số đo của PR gộp sau lượt production cuối tháng chuyển sang biên bản tháng kế.
- **Kịch bản đo theo tháng:**

| Biên bản              | Ai thử                                                        | Kịch bản đo chính                                                                                                                                                                                                                                                                                                                                                                                                                      | Tiêu chí      |
| --------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Tháng 1 (31/01)       | Thầy, Kế toán, 1 QLCS                                         | Bảng lệch số dư buổi của DUO-80; tổng thu theo tháng khớp sổ quỹ; báo phí 30 HV (D1-11); đối chiếu KPI với dashboard Lark (D1-03a); thu nhiều đợt đúng U1; điểm danh trên điện thoại từ 01/01; dự báo hết buổi (D1-07) khớp bảng tay cho 20 HV                                                                                                                                                                                         | 1, 2, 4, 7    |
| Tháng 2 (28/02)       | QLCS 1–2 cơ sở                                                | Chỉ đo PR đã lên production trước 28/02 (lượt 16/02 và 23/02): 20 lead thật qua form (D2-03a/b, sau khi Thầy duyệt trang), thời gian tới cuộc gọi đầu, liên hệ trùng sinh ra (phải bằng 0); lương tháng 1 chạy thử so với bảng tay; bảo lưu một ca thật (L4-1). **Chưa đo ở tháng này:** % việc trong SLA (D2-13, lên 23/02, mới vài ngày dữ liệu) và tỉ lệ hẹn → đến → đăng ký (D2-02a/b, lên 02/03); hai số này vào biên bản tháng 3 | 1, 3, 5       |
| Tháng 3 (31/03)       | 2–3 HLV (có 1 lần dạy thay), COS Đào tạo, QLCS                | Điểm danh và nhận xét một lớp 12 HV trên điện thoại 390 px: thời gian, số chạm, tràn ngang; một buổi dạy thay không cần QLCS điểm danh hộ; in một phiếu bài tập; **chuyển từ tháng 2:** % việc chăm sóc trong SLA (D2-13, sau 4 tuần chạy thật) và tỉ lệ hẹn → đến → đăng ký (D2-02b)                                                                                                                                                  | 1, 3, 5       |
| Tháng 4 (nếu làm GĐ5) | Thầy, 3–5 phụ huynh tình nguyện (có đồng ý), Ops kiểm bảo mật | Phụ huynh xem số buổi ≤ 3 chạm; tỉ lệ mở link; checklist 8 mục bảo vệ dữ liệu; thử tay đổi id, dùng token hết hạn, gửi dồn                                                                                                                                                                                                                                                                                                             | 1, 3, 5       |
| Mọi tháng             | Dev, Ops                                                      | CI xanh; thời gian làm một PR nhỏ có test; sự cố trong 30 ngày; RAM/CPU VPS; số commit                                                                                                                                                                                                                                                                                                                                                 | 4, 6, 7, 8, 9 |

---

## 5. Lịch tổng và thứ tự PR theo luồng

**Cách đọc.** Cỡ: S một route hoặc một màn, không bảng mới hoặc chỉ thêm cột; M 1–2 bảng hoặc thay đổi cắt ngang vừa phải; L nhiều bảng, bề mặt công khai hoặc đổi phạm vi dữ liệu. Mốc ngày là **dự kiến**, tính từ 09/12/2026; sai lệch được cập nhật trong biên bản tháng. Lịch lên production: mục 4.5.

| Giai đoạn | Thời gian                                                                                       | Nội dung chính                                                                                                                | Điều kiện kết thúc                                      |
| --------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| GĐ0       | 09–17/12                                                                                        | Dọn nền: tài liệu, Đợt 0 (N-01…N-04), L1 mở PR và rebase; bản thử L1 16–17/12                                                 | Đợt 0 gộp (N-02 xong 17/12); L1 qua QA lại              |
| GĐ1       | 18–31/12                                                                                        | L1 gộp 18–21/12 (lên production 22/12); đổi GV; báo cáo chỉ đọc; **code luồng Tiền** (PR nháp `[sau 31/12]`)                  | L1 trên production 22/12, trước 25/12; PR tiền sẵn sàng |
| GĐ2       | 02/01 – 13/02/2027 (phần chính tới 30/01; D1-09a và đối soát sao kê D1-08a/b kéo sang 03–13/02) | Gộp luồng Tiền: sổ quỹ, thu học phí, điều chỉnh, hủy gói, trợ giảng, lương HLV, đề nghị thu, đối soát sao kê; báo cáo học phí | Sổ quỹ chạy thật từ 01/01; biên bản tháng 1 (31/01)     |
| GĐ3       | Tháng 2/2027                                                                                    | Tuyển sinh, chăm sóc, bảo lưu, học thử, sự kiện                                                                               | Biên bản tháng 2                                        |
| GĐ4       | Tháng 3/2027                                                                                    | HLV: "Hôm nay của tôi", kỳ nhận xét, thư viện bài tập, in phiếu                                                               | Biên bản tháng 3                                        |
| GĐ5       | Tháng 3–4/2027, **chỉ khi còn trước ngày chốt nền tảng**                                        | Phụ huynh: nhận xét tháng, cổng, đồng ý trực tuyến, gia hạn, chứng nhận                                                       | Biên bản tháng 4 hoặc quyết định chốt                   |

### 5.1 Thứ tự PR luồng Tiền (gộp theo thứ tự này)

| Thứ tự | PR                                                             | Gộp khi       | Mốc gộp                                                             | Phụ thuộc                        |
| ------ | -------------------------------------------------------------- | ------------- | ------------------------------------------------------------------- | -------------------------------- |
| 1      | L2-1 Sổ quỹ: quỹ, ngày bắt đầu sổ, phiếu thu tự sinh, nhập bù  | `[sau 31/12]` | code 10–31/12; gộp 02–04/01 (muộn nhất 04/01, lên production 05/01) | sau 31/12                        |
| 2      | L2-2 Sổ quỹ: phiếu chi, chuyển quỹ, hủy bút toán               | `[sau 31/12]` | code tháng 12; gộp 04–05/01                                         | sau L2-1                         |
| 3      | L2-3 Sổ quỹ: khóa sổ tháng, báo cáo thu-chi, CSV đối chiếu     | `[sau 31/12]` | code tháng 12; gộp 05–06/01                                         | sau L2-2                         |
| 4      | L3-1 Bảng giá `eduBangGia` và gói ngoài bảng                   | `[sau 31/12]` | code từ 14/12; gộp 06/01                                            | sau L2-3                         |
| 5      | L3-2 Số phiếu thu, hủy phiếu, `ACTIVE_PAYMENT`                 | `[sau 31/12]` | code tháng 12; gộp 06–07/01                                         | sau L3-1                         |
| 6      | L3-3a Thu nhiều đợt và "chờ cộng" (service `thuDot`)           | `[sau 31/12]` | code tháng 12; gộp 07/01                                            | sau L3-2                         |
| 7      | L3-3b Nợ, danh sách nợ, nhập "còn nợ" cho gói Lark             | `[sau 31/12]` | code tháng 12; gộp 07–08/01                                         | sau L3-3a                        |
| 8      | L3-3c Tiền sách vào `eduNopSach`                               | `[sau 31/12]` | code tháng 12; gộp 08/01                                            | sau L3-3a                        |
| 9      | L3-4 Gói 40, quà gắn gói, miễn sách                            | `[sau 31/12]` | gộp 09–12/01                                                        | sau L3-3a                        |
| 10     | L3-5 Biên nhận 80 mm và A5, tiền bằng chữ                      | `[sau 31/12]` | gộp 12–15/01                                                        | sau L3-3c                        |
| 11     | D3-01b Trợ giảng, thù lao trợ giảng, đồng dạy, tra cứu giờ dạy | `[sau 31/12]` | gộp 20–21/01 (đi trước L5-1)                                        | sau D3-01a; cần T3               |
| 12     | D1-01 Điều chỉnh số buổi có lý do, đảo bằng dòng ngược dấu     | `[sau 31/12]` | code tháng 12; gộp 21–23/01                                         | sau L1; sau L3                   |
| 13     | D1-06a Hủy gói bán nhầm                                        | `[sau 31/12]` | gộp 23–26/01                                                        | sau L3-2, L3-3a, L3-3b           |
| 14     | L5-1 Công HLV tính từ buổi đã dạy                              | `[sau 31/12]` | gộp 26–28/01                                                        | sau L2-2, D3-01a, D3-01b; cần T3 |
| 15     | L5-2 Kỳ lương, thưởng sĩ số, khóa kỳ, chi lương                | `[sau 31/12]` | gộp 28–30/01; thử tháng 1, chính thức từ tháng 2                    | sau L5-1; cần T2                 |
| 16     | D1-09a Phiếu đề nghị thu nội bộ                                | `[sau 31/12]` | gộp 30/01–03/02                                                     | sau L3-3a                        |
| 17     | D1-08a Đối soát sao kê: nhập và danh sách                      | `[sau 31/12]` | 04–10/02 (kéo sang đầu tháng 2)                                     | sau L3-3a; cần T4                |
| 18     | D1-08b Đối soát sao kê: khớp và xác nhận                       | `[sau 31/12]` | 10–13/02                                                            | sau D1-08a, D1-09a               |
| 19     | L4-1 Bảo lưu theo số buổi (bản ghi riêng)                      | `[sau 31/12]` | 10–17/02                                                            | sau D2-06, L3-3a, L3-3b          |
| 20     | L4-2 Nghỉ hẳn có xem trước                                     | `[sau 31/12]` | 17–19/02                                                            | sau L4-1                         |
| 21     | L4-3 Danh sách chờ (`cho_xep_lop`) và xếp lớp                  | `[sau 31/12]` | 19–24/02                                                            | sau L4-2, D2-03a                 |

Hạn cứng: L2-1 gộp muộn nhất 04/01 để lên lượt production 05/01, Thầy nhập số dư đầu quỹ trước 08/01. D3-01b đứng trước L5-1 vì L5-1 đọc vai chính/trợ giảng và thù lao trợ giảng từ đó (lần chạy thử lương tháng 1 cần cả hai).

### 5.2 Thứ tự PR luồng Còn lại (gộp theo thứ tự này)

| Thứ tự | PR                                                                     | Gộp khi       | Mốc gộp                                                                                                                 | Phụ thuộc                             |
| ------ | ---------------------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 1      | T-00 Tài liệu: kế hoạch hợp nhất và hai kế hoạch LOPONE-12             | `[ngay]`      | 09–11/12 (PR #74)                                                                                                       | —                                     |
| 2      | N-04 Sửa lỗi tuyển sinh và nhắc việc đang chạy                         | `[ngay]`      | 10–11/12                                                                                                                | làm từ `main`; L1 rebase sau          |
| 3      | N-03 Sửa lỗi nhỏ của màn HLV                                           | `[ngay]`      | 11–14/12; lên production trước 25/12                                                                                    | làm từ `main`; L1 rebase sau          |
| 4      | N-01 Test chặn: bảng sao lưu, thứ tự FK, dọn liên hệ                   | `[ngay]`      | 14–16/12                                                                                                                | —                                     |
| 5      | N-02 Danh sách chặn MCP cho bảng nhạy cảm                              | `[ngay]`      | 16–17/12                                                                                                                | —                                     |
| 6      | L1 Hôm nay, lịch nghỉ, hoãn/hủy buổi                                   | `[ngoại lệ]`  | mở PR và rebase 10–15/12; bản thử 16–17/12; gộp 18–21/12 (muộn nhất 21/12, lên production 22/12); nút hoãn/hủy mở 01/01 | sau N-03, N-04                        |
| 7      | D3-01a Đổi GV chính và quyền dạy thay hẹp                              | `[ngay]`      | code 17–21/12; gộp 22–23/12 (muộn nhất 28/12, lên production 29/12)                                                     | sau L1 (đã gộp)                       |
| 8      | D1-12 Dữ liệu cần hoàn thiện                                           | `[ngay]`      | code từ 18/12; gộp 23–26/12                                                                                             | sau L1 (ô đếm vào `/trangChu/homNay`) |
| 9      | D1-03a KPI giữ chân theo tháng                                         | `[ngay]`      | code từ 18/12; gộp 26–28/12 (lên production 29/12)                                                                      | —                                     |
| 10     | D1-04a Phân bổ FIFO theo lô cho toàn CLB (nền)                         | `[ngay]`      | 02–09/01 (dời từ tháng 12)                                                                                              | —                                     |
| 11     | D1-11 Phiếu báo hàng loạt từ tab Cần thu                               | `[ngay]`      | 09–13/01 (dời từ tháng 12)                                                                                              | —                                     |
| 12     | D1-03b Tỉ lệ tái tục                                                   | `[ngay]`      | 12–16/01 (dời từ tháng 12)                                                                                              | sau D1-04a, D1-03a                    |
| 13     | D1-04b Doanh thu ghi nhận theo buổi, học phí thu trước chưa dạy        | `[ngay]`      | 19–23/01                                                                                                                | sau D1-04a, L3-3a                     |
| 14     | D1-07 Dự báo thu và ngày dự kiến hết buổi                              | `[ngay]`      | 23–25/01 (lên production 26/01, kịp biên bản tháng 1)                                                                   | sau L1, L3-1, L3-3a, L3-3b            |
| 15     | D2-00 Dọn nền tuyển sinh                                               | `[ngay]`      | 01–03/02                                                                                                                | —                                     |
| 16     | D2-01 Nhật ký tương tác chăm sóc                                       | `[ngay]`      | 03–05/02                                                                                                                | sau D2-00                             |
| 17     | D2-06 Lý do nghỉ, lịch sử trạng thái, win-back                         | `[sau 31/12]` | 05–09/02                                                                                                                | sau D2-01                             |
| 18     | D2-03a Cổng tiếp nhận đăng ký (gồm L6)                                 | `[ngay]`      | 09–11/02                                                                                                                | sau D2-01                             |
| 19     | D2-03b Trang đăng ký công khai (cờ tắt)                                | `[chờ Thầy]`  | 11–13/02; gộp khi Thầy duyệt PR; mở trang khi Thầy duyệt trang (T7)                                                     | sau D2-03a                            |
| 20     | D2-04a Hàng đợi chăm sóc "Hôm nay": luật SLA và route                  | `[ngay]`      | 13–15/02                                                                                                                | sau D2-01                             |
| 21     | D2-07 Phản ánh, khiếu nại có SLA                                       | `[ngay]`      | 15–16/02                                                                                                                | sau D2-01                             |
| 22     | D2-08 Luật nhắc cấu hình được                                          | `[ngay]`      | 16–17/02                                                                                                                | gộp với bot DUO-80 đợt 2              |
| 23     | D2-04b Hàng đợi chăm sóc "Hôm nay": trang `/cham-soc`                  | `[ngay]`      | 17–19/02                                                                                                                | sau D2-04a                            |
| 24     | D2-12 Hồ sơ phụ huynh 360° và điểm rủi ro                              | `[ngay]`      | 19–21/02                                                                                                                | sau D2-01, D2-04a, D2-07              |
| 25     | D2-13 KPI chăm sóc 8 tuần                                              | `[ngay]`      | 20–22/02 (kịp lượt production 23/02)                                                                                    | sau D2-04a, D2-06, D2-07              |
| 26     | D2-02a Hẹn học thử và chuyển liên hệ thành học viên                    | `[sau 31/12]` | 21–24/02                                                                                                                | sau D2-06, L4-1, L1                   |
| 27     | D2-11 Nhắc sinh nhật học viên cho nhân viên                            | `[ngay]`      | 22–23/02                                                                                                                | sau D2-08                             |
| 28     | D2-10a Sự kiện: đăng ký có sức chứa, check-in (phần đăng ký công khai) | `[chờ Thầy]`  | 23–25/02; gộp khi Thầy duyệt PR                                                                                         | sau D2-01, D2-03a                     |
| 29     | D2-02b Lịch học thử và báo cáo phễu                                    | `[sau 31/12]` | 24–26/02                                                                                                                | sau D2-02a                            |
| 30     | D2-10b Xuất file TRF cho giải đấu                                      | `[ngay]`      | 25–26/02                                                                                                                | sau D2-10a                            |
| 31     | D2-09 Quy kết nguồn marketing                                          | `[sau 31/12]` | 26–28/02                                                                                                                | sau D2-02b, D2-03a, L2-2              |
| 32     | D2-05 Gộp trùng phụ huynh                                              | `[sau 31/12]` | 27–28/02                                                                                                                | sau D2-01, N-01                       |
| 33     | D3-04a Quy ước kỳ nhận xét và ngữ cảnh đã lọc                          | `[ngay]`      | 02–06/03                                                                                                                | sau N-03                              |
| 34     | L7 "Hôm nay của tôi" cho HLV (gồm D3-02)                               | `[sau 31/12]` | 02–15/03                                                                                                                | sau L5-2, D3-01a                      |
| 35     | D3-05a Thư viện bài tập cờ: máy chủ                                    | `[ngay]`      | 03–12/03                                                                                                                | —                                     |
| 36     | D3-05b Thư viện bài tập cờ: trình soạn                                 | `[ngay]`      | 10–20/03                                                                                                                | sau D3-05a                            |
| 37     | D3-07 In phiếu bài tập A4                                              | `[ngay]`      | 18–24/03                                                                                                                | sau D3-05b                            |
| 38     | D4-02 Phát hành nhận xét tháng                                         | `[ngay]`      | 03/2027 (được làm sớm)                                                                                                  | —                                     |
| 39     | D4-03a Tách dựng hồ sơ và phân bổ thành service dùng chung             | `[ngay]`      | 03/2027                                                                                                                 | sau D1-04a                            |
| 40     | D4-01a Cổng phụ huynh nền: máy chủ và test                             | `[chờ Thầy]`  | 03–04/2027; cờ tắt                                                                                                      | sau N-01                              |
| 41     | D4-01b Cổng phụ huynh nền: giao diện                                   | `[chờ Thầy]`  | 03–04/2027; cờ tắt                                                                                                      | sau D4-01a                            |
| 42     | D4-03b Nội dung cổng phụ huynh (không tiền)                            | `[chờ Thầy]`  | 04/2027; cờ tắt                                                                                                         | sau D4-01b, D4-02, D4-03a             |
| 43     | D4-07 Đồng ý trực tuyến trong cổng                                     | `[chờ Thầy]`  | 04/2027                                                                                                                 | sau D4-01b                            |
| 44     | D4-05 Yêu cầu gia hạn từ phụ huynh                                     | `[chờ Thầy]`  | 04/2027                                                                                                                 | sau D4-03b                            |
| 45     | D4-06 Chứng nhận lên cấp có mã tra cứu                                 | `[chờ Thầy]`  | 04/2027; cờ tắt                                                                                                         | sau D4-07                             |

### 5.3 Mười PR đầu tiên của mỗi luồng

**Luồng Tiền** (10 PR đầu tiên theo thứ tự gộp):

1. **L2-1** Sổ quỹ: quỹ, ngày bắt đầu sổ, phiếu thu tự sinh, nhập bù — [sau 31/12], code 10–31/12; gộp 02–04/01 (muộn nhất 04/01, lên production 05/01)
2. **L2-2** Sổ quỹ: phiếu chi, chuyển quỹ, hủy bút toán — [sau 31/12], code tháng 12; gộp 04–05/01
3. **L2-3** Sổ quỹ: khóa sổ tháng, báo cáo thu-chi, CSV đối chiếu — [sau 31/12], code tháng 12; gộp 05–06/01
4. **L3-1** Bảng giá `eduBangGia` và gói ngoài bảng — [sau 31/12], code từ 14/12; gộp 06/01
5. **L3-2** Số phiếu thu, hủy phiếu, `ACTIVE_PAYMENT` — [sau 31/12], code tháng 12; gộp 06–07/01
6. **L3-3a** Thu nhiều đợt và "chờ cộng" — [sau 31/12], code tháng 12; gộp 07/01
7. **L3-3b** Nợ, danh sách nợ, nhập "còn nợ" — [sau 31/12], code tháng 12; gộp 07–08/01
8. **L3-3c** Tiền sách vào `eduNopSach` — [sau 31/12], code tháng 12; gộp 08/01
9. **L3-4** Gói 40, quà gắn gói, miễn sách — [sau 31/12], gộp 09–12/01
10. **L3-5** Biên nhận 80 mm và A5, tiền bằng chữ — [sau 31/12], gộp 12–15/01

**Luồng Còn lại** (10 PR đầu tiên theo thứ tự gộp):

1. **T-00** Tài liệu: kế hoạch hợp nhất và hai kế hoạch LOPONE-12 — [ngay], 09–11/12 (PR #74)
2. **N-04** Sửa lỗi tuyển sinh và nhắc việc đang chạy — [ngay], 10–11/12
3. **N-03** Sửa lỗi nhỏ của màn HLV — [ngay], 11–14/12; lên production trước 25/12
4. **N-01** Test chặn: bảng sao lưu, thứ tự FK, dọn liên hệ — [ngay], 14–16/12
5. **N-02** Danh sách chặn MCP cho bảng nhạy cảm — [ngay], 16–17/12
6. **L1** Hôm nay, lịch nghỉ, hoãn/hủy buổi — [ngoại lệ], mở PR và rebase 10–15/12; bản thử 16–17/12; gộp 18–21/12 (muộn nhất 21/12, lên production 22/12); nút hoãn/hủy mở 01/01
7. **D3-01a** Đổi GV chính và quyền dạy thay hẹp — [ngay], gộp 22–23/12; lên production 29/12
8. **D1-12** Dữ liệu cần hoàn thiện — [ngay], gộp 23–26/12
9. **D1-03a** KPI giữ chân theo tháng — [ngay], gộp 26–28/12
10. **D1-04a** Phân bổ FIFO theo lô cho toàn CLB (nền) — [ngay], 02–09/01 (dời từ tháng 12)

Ghi chú: `L1-KH` (có điều kiện, `[ngoại lệ]`) chen vào luồng Còn lại, trước N-01, chỉ nếu gộp được **trước lượt dry-run mà Thầy duyệt bảng lệch** (DUO-80 đặt dry-run trong 10–15/12; Ops báo ngày thật ở việc T9; hạn tạm 12/12); quá mốc đó thì bỏ. Không tính vào 10 PR trên.

---

## 6. Các giai đoạn

### 6.0 Cách đọc và phạm vi theo mốc chốt

- **Mốc chốt một nền tảng: cuối 3/2027 hoặc sau.** GĐ0–GĐ4 làm hết trước mốc; GĐ5 (phụ huynh) làm khi còn trước ngày chốt, nếu chốt sớm hơn thì GĐ4–GĐ5 bị cắt từ cuối lên (mục 9, R18).
- Mỗi hạng mục có cùng các trường: mã (giữ mã L-x/D-x gốc để tra ngược), mục đích, nguồn học hỏi, dữ liệu, server, client, quyền, test, tiêu chí "xong khi", và dòng **Kế hoạch** gồm cỡ, luồng (Tiền hay Còn lại), nhãn Gộp khi, mốc ngày, phụ thuộc. Hạng mục tên **có điều kiện** chỉ làm sau khi chốt nền tảng hoặc khi có đầu vào.
- **Cách đếm:** một _hạng mục_ là một tiêu đề `####` ở mục 6 (mã gốc L-x, D-x, N-x; tiêu đề a/b/c gộp 2–3 PR cùng mã); một _PR_ là mỗi mã có hậu tố a, b, c hoặc mỗi hạng mục không hậu tố. Tài liệu có 68 hạng mục và 74 PR (66 chắc chắn, 8 có điều kiện).
- Nguồn học hỏi ghi đường dẫn chính; danh sách đủ ở Phụ lục B. Nguồn chỉ để học ý tưởng, viết lại theo quy ước NocoEdu (không bê mã, không chép giao diện).
- Sau mỗi GĐ có **biên bản so sánh cuối tháng** (mục 4.7), không dừng chờ.

### 6.1 GĐ0 — Dọn nền (09–17/12)

Song song DUO-80 đợt 1 (nhập production 10–15/12). **N-03 và N-04 làm từ `main`, không chờ L1; L1 rebase sau.** Thứ tự PR: T-00 → N-04 → N-03 → N-01 → N-02, trong khi L1 mở PR và rebase. Ops: chuyển hướng `nocoedu.dsc.edu.vn` về `/main/`, kiểm nocofin (mục 7.2). Mọi PR trừ L1 và L1-KH (cả hai `[ngoại lệ]`) gộp `[ngay]`.

| #   | PR                                                         | Cỡ  | Luồng   | Gộp khi      | Mốc                                                                                                                     | Phụ thuộc                    |
| --- | ---------------------------------------------------------- | --- | ------- | ------------ | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| 1   | T-00 Tài liệu: kế hoạch hợp nhất và hai kế hoạch LOPONE-12 | S   | Còn lại | `[ngay]`     | 09–11/12 (PR #74)                                                                                                       | —                            |
| 2   | N-04 Sửa lỗi tuyển sinh và nhắc việc đang chạy             | S   | Còn lại | `[ngay]`     | 10–11/12                                                                                                                | làm từ `main`; L1 rebase sau |
| 3   | N-03 Sửa lỗi nhỏ của màn HLV                               | S   | Còn lại | `[ngay]`     | 11–14/12; lên production trước 25/12                                                                                    | làm từ `main`; L1 rebase sau |
| 4   | N-01 Test chặn: bảng sao lưu, thứ tự FK, dọn liên hệ       | S   | Còn lại | `[ngay]`     | 14–16/12                                                                                                                | —                            |
| 5   | N-02 Danh sách chặn MCP cho bảng nhạy cảm                  | S   | Còn lại | `[ngay]`     | 16–17/12                                                                                                                | —                            |
| 6   | L1 Hôm nay, lịch nghỉ, hoãn/hủy buổi                       | L   | Còn lại | `[ngoại lệ]` | mở PR và rebase 10–15/12; bản thử 16–17/12; gộp 18–21/12 (muộn nhất 21/12; lên production 22/12); nút hoãn/hủy mở 01/01 | sau N-03, N-04               |
| 7   | L1-KH Tách `lark/ke-hoach.ts` khỏi L1 (có điều kiện)       | S   | Còn lại | `[ngoại lệ]` | 10–12/12; hạn gộp: trước lượt dry-run (tạm 12/12), quá hạn thì bỏ                                                       | — (chỉ gộp trước dry-run)    |

#### T-00 · Tài liệu: kế hoạch hợp nhất và hai kế hoạch LOPONE-12 — S

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 09–11/12 (PR #74) · Phụ thuộc: —

- **Mục đích:** đưa vào `main` đủ ba tài liệu để mọi người đọc cùng một nguồn: kế hoạch này, kế hoạch đặc tả LOPONE-12 và kế hoạch code L1. Chỉ tài liệu, không mang mã.
- **Nguồn học hỏi:** không (tài liệu nội bộ).
- **Dữ liệu, server, client:** không.
- **Quyền:** không.
- **Test:** `prettier --check` cho ba tệp; kiểm liên kết giữa các tài liệu.
- **Xong khi:** PR này (#74) được Thầy đọc và gộp; hai tệp LOPONE-12 giống nguyên văn bản trên `origin/feat/lopone-l1`.

#### N-04 · Sửa lỗi tuyển sinh và nhắc việc đang chạy — S

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 10–11/12 · Phụ thuộc: làm từ `main`; L1 rebase sau

- **Phạm vi:**
  1. `CallBacks` ở `client/pages/edu/home.tsx` đọc 100 liên hệ đầu tiên rồi lọc ở trình duyệt, nên sót khi danh sách lớn → lọc `ngayNhac ≤ hôm nay` ở máy chủ.
  2. Webhook `lead-sync` nhận `ghiChu` tới 1.000 ký tự cộng tiền tố `[NocoCRM] ` rồi ghi vào cột `string(500)`, nên Postgres báo lỗi khi ghi chú dài hơn khoảng 490 ký tự → cắt có đánh dấu, hoặc kiểm độ dài ở `CrmLeadInput`.
  3. Web push nhắc học phí gửi tên HV (`names`), nhắc tuyển sinh gửi tên phụ huynh; tên hiện cả trên màn hình khoá → **chỉ gửi số đếm** (`server/edu/reminders.ts`).
- **Test:** 150 liên hệ đến hạn vẫn hiện đủ; webhook với ghi chú 1.000 ký tự chạy trên Postgres; nội dung web push không có tên (`tests/server/edu-reminders.test.ts`).
- **Xong khi:** ba lỗi có test tái hiện, chuyển đỏ sang xanh.
- **Phụ thuộc:** không; làm từ `main`, gộp trước L1. L1 viết lại `home.tsx` nên **L1 rebase sau**; nếu sau rebase `CallBacks` không còn thì bỏ mục 1 khỏi diff của L1.

#### N-03 · Sửa lỗi nhỏ của màn HLV — S

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 11–14/12; lên production trước 25/12 · Phụ thuộc: làm từ `main`; L1 rebase sau

- **Phạm vi:**
  1. `client/pages/edu/diem-danh/diem-danh-tab.tsx` viết cứng `num <= 2` (khoảng dòng 957, 1077) → dùng `balanceBand`/`SessionBalanceBadge` (`client/pages/edu/format.ts`, `edu-ui-parts.tsx`).
  2. `/nhanXet/aiGoiY` (`server/routes/edu-nhan-xet.ts`, khoảng dòng 450) đếm có mặt bằng `co_mat|hoc_bu`, bỏ sót `hoc_thu` và `tang` → dùng `isPresentStatus`.
  3. `/nhanXet/lichSuBuoiHoc` (khoảng dòng 397) viết cứng hai trạng thái vắng → dùng `ABSENT_STATUSES`.
- **Test:** `tests/server/edu-nhan-xet.test.ts` (`hoc_thu`, `tang` tính là có mặt); test client của điểm danh dùng ngưỡng chung.
- **Xong khi:** hai tệp không còn ngưỡng hay danh sách trạng thái viết tay; lên production trước 25/12.
- **Phụ thuộc:** không; làm từ `main`, gộp trước L1 để lên production trước 25/12. Số dòng ở trên là của `main`; L1 sửa `diem-danh-tab.tsx` nên **L1 rebase sau** và giữ phần sửa của N-03.

#### N-01 · Test chặn: bảng sao lưu, thứ tự FK, dọn liên hệ — S

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 14–16/12 · Phụ thuộc: —

- **Mục đích:** phản biện thấy 4 lỗi thứ tự sao lưu hoặc chặn xoá trong thiết kế (D2-02, D2-05, D2-07, D2-10). Bắt các lỗi này tự động cho mọi bảng mới của cả kế hoạch.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/dedupe/refs.ts` (test quét FK thật).
- **Dữ liệu:** không bảng mới. Thêm danh sách loại trừ sao lưu có lý do: mutation receipts, `eduNhapLarkNhatKy`, `eduXuatDuLieuNhatKy`, và các bảng vận hành hoặc đăng nhập về sau.
- **Test:**
  1. Mọi bảng `edu*` được migration tạo ra phải nằm trong `BACKUP_TABLES` hoặc trong danh sách loại trừ.
  2. Quét FK thật (SQLite `pragma foreign_key_list`, Postgres `pg_constraint`): bảng cha đứng trước bảng con; không có FK tự trỏ.
  3. Mọi bảng có FK tới `eduLienHe` (và về sau `eduPhuHuynh`) phải có trong danh sách mà `/lienHe/donQuaHan` (và `/phuHuynh/xoa`) xử lý.
- **Xong khi:** test chạy trong `pnpm check` và job Postgres; cố ý đảo thứ tự hai bảng thì test đỏ.
- **Phụ thuộc:** không.

#### N-02 · Danh sách chặn MCP cho bảng nhạy cảm — S

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 16–17/12 · Phụ thuộc: —

- **Mục đích:** MCP chung (`packages/app-plugin-mcp-server`, `mcp-generic-tools.ts`) đọc mọi collection mà policy cho phép, còn `DEFAULT_BLOCKED_COLLECTIONS` không chặn bảng edu nào. Vì vậy câu "không đưa qua MCP" ở D2-01, D2-06, D2-07 chưa đúng.
- **Server:** một danh sách chặn mặc định của NocoEdu. Cách gắn (cấu hình plugin hay lớp lọc riêng) do người làm chọn sau khi đọc Skill của plugin. Mỗi PR thêm bảng nhạy cảm phải tự thêm bảng vào danh sách: `eduTuongTac`, `eduPhanAnh`, `eduHocVienTrangThai`, `eduGiaoDichNganHang`, `eduGopTrung`…
- **Test:** người có policy đọc bảng vẫn không đọc được bảng bị chặn qua công cụ MCP.
- **Xong khi:** test đỏ khi bỏ một bảng khỏi danh sách.

#### L1 · Hôm nay, lịch nghỉ, hoãn/hủy buổi — L

- **Kế hoạch:** Cỡ L · Luồng Còn lại · Gộp khi `[ngoại lệ]` · Mốc mở PR và rebase 10–15/12; bản thử 16–17/12; gộp 18–21/12 (muộn nhất 21/12; lên production 22/12); nút hoãn/hủy mở 01/01 · Phụ thuộc: sau N-03, N-04

- **Mục đích:** bốn ô "hôm nay" (điểm danh, sắp hết buổi/vượt gói, còn nợ, nghỉ nhiều) cùng lịch hôm nay; lịch nghỉ trung tâm (buổi rơi vào ngày nghỉ không trừ, không điểm danh); **hoãn/hủy từng buổi có lý do** (hoãn có học bù, hủy không bù; không trừ buổi, không tính công HLV); khóa điểm danh ngày tương lai; nhật ký sửa điểm danh (ai sửa, lúc nào, giá trị cũ); checklist khởi tạo cơ sở mới. L1 cũng là nơi D1-12 và D1-09a thêm ô đếm của mình (mỗi PR một dòng đếm vào route).
- **Nguồn học hỏi:** LopOne qua đặc tả LOPONE-12 §2.3, §2.9 (chỉ học quy tắc, không chép giao diện). Kế hoạch code: `2026-12-07-ke-hoach-code-lopone12-l1.md`.
- **Dữ liệu:** ba migration: bảng `eduDiemDanhNhatKy` (mới), cột hoãn/hủy và trạng thái `hoan`, `huy` của `eduBuoiHoc`, bảng `eduNgayNghi` (mới; ngày, cơ sở nullable, lý do, trạng thái). Không đổi cấu trúc `eduThanhToan`, `eduGoiHoc`, `eduDiemDanh`.
- **Server:** route `POST /trangChu/homNay` (4 ô, lịch hôm nay, checklist); route hoãn/hủy buổi và buổi bù; route lịch nghỉ (tạo, hủy từ hôm nay trở đi); sửa `saveAttendanceRow` để chặn ngày tương lai và ghi nhật ký.
- **Client:** trang chủ "Hôm nay", hộp thoại hoãn/hủy, màn lịch nghỉ, màn nhật ký sửa điểm danh.
- **Khóa tới 01/01:** nút hoãn/hủy buổi và màn lịch nghỉ **chỉ mở từ 01/01/2027** (để không lệch với các lượt nhập Lark hằng tuần); cách khóa (cờ cấu hình hay kiểm ngày) do người làm chọn, có test.
- **Quyền:** chỉ quản lý cơ sở (trong cơ sở mình) và Quản trị được hoãn/hủy và tạo lịch nghỉ; HLV không; buổi đã điểm danh không hoãn/hủy được. HLV vẫn không thấy tiền ở các ô "hôm nay".
- **Test:** theo kế hoạch code L1: buổi hoãn/hủy và buổi nghỉ lễ không trừ `soBuoiConLai` của ai; sửa điểm danh cũ để lại nhật ký đúng giá trị cũ/mới; không điểm danh ngày tương lai; ô "hôm nay" đúng ngưỡng ≤ 2 buổi và ≥ 3 buổi vắng trong 30 ngày (không tính buổi hủy, nghỉ lễ); phạm vi theo cơ sở; chạy cả SQLite và Postgres.
- **Xong khi:** Thầy duyệt bản thử; HLV tập huấn 25/12 dùng được tab Điểm danh mới; sau 01/01 nút hoãn/hủy mở và một buổi hoãn có học bù chạy trọn.
- **Vì sao là ngoại lệ của luật `[sau 31/12]`:** theo định nghĩa ở mục 4.4 L1 chạm `eduBuoiHoc` và `saveAttendanceRow`, nên thuộc nhóm ghi buổi. Nhưng L1 không đổi số buổi đã nhập từ Lark (nhập Lark ghi thẳng, không qua `lockSessionRule`), và phần dễ lệch nhất (nút hoãn/hủy, lịch nghỉ) bị khóa tới 01/01. Thiệt hại nếu gộp muộn: HLV phải học lại màn mới giữa lúc bắt đầu điểm danh trên NocoEdu.
- **Cỡ:** 14 commit, khoảng 41 tệp; là PR duy nhất cỡ L trong các PR chắc chắn (D3-06 cỡ L là PR có điều kiện, chưa làm tới khi chốt nền tảng). QA theo từng commit trong danh sách của kế hoạch code L1.
- **Việc rebase:** nhánh tách từ `main` cũ, chậm 15 commit so với `main` `4404a94`; xung đột dự kiến ở `edu-permission-sets.ts` và `lark/ke-hoach.ts`. **N-03 và N-04 làm từ `main` và gộp trước; L1 rebase sau** (không chờ L1 như bản nháp cũ).

#### L1-KH · Tách `lark/ke-hoach.ts` khỏi L1 — S [có điều kiện]

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngoại lệ]` · Mốc 10–12/12; hạn gộp: trước lượt dry-run mà Thầy duyệt bảng lệch (tạm 12/12), quá hạn thì bỏ · Phụ thuộc: — · **có điều kiện**

- **Mục đích:** phần của L1 sửa `ke-hoach.ts` chạm đúng thư mục `server/edu/lark/*`, mà luật C5 cấm sửa trong 16–31/12. Tách ra PR riêng để L1 không mang rủi ro này.
- **Nguồn học hỏi:** diff của L1 trên `ke-hoach.ts`.
- **Dữ liệu, client, quyền:** không.
- **Server:** thay đổi tối thiểu: bỏ qua dòng Lark có ngày tương lai khi dựng kế hoạch nhập.
- **Test:** test `ke-hoach` hiện có, thêm ca ngày tương lai.
- **Điều kiện:** chỉ gộp nếu kịp **trước lượt dry-run mà Thầy duyệt bảng lệch** (và trước lượt `--commit` đầu của DUO-80). Kế hoạch DUO-80 đặt dry-run trong 10–15/12; Ops báo ngày dry-run thật (việc T9), hạn gộp là hết ngày trước đó, tạm lấy **12/12**. **Không kịp thì bỏ** (L1 bỏ phần này, vì bảng lệch đã duyệt sẽ không còn đúng nếu đổi sau; cửa sổ cấm sửa `lark/*` 16–31/12 vẫn nguyên).
- **Xong khi:** PR gộp trước lượt dry-run (tạm 12/12), hoặc đóng với ghi chú "bỏ".

### 6.2 GĐ1 — Trước 01/01 (18–31/12)

- **L1** (đã mở ở GĐ0): bản thử → Thầy duyệt → **gộp 18–21/12 (muộn nhất 21/12)**, lên production lượt thứ Ba 22/12, tập huấn HLV 25/12. Nút hoãn/hủy và lịch nghỉ mở từ 01/01.
- **D3-01a** đổi giáo viên, dạy thay: có trước 01/01.
- **Báo cáo chỉ đọc `[ngay]`:** D1-12 (thêm một ô đếm vào Hôm nay của L1), D1-03a KPI tháng (thay dashboard Lark trước khi Lark chỉ đọc). D1-04a, D1-03b, D1-11 **dời sang tháng 1** để giữ sức cho luồng Tiền.
- **Luồng Tiền code trong tháng 12, giữ PR nháp `[sau 31/12]`:** L2-1…L2-3 (sổ quỹ), L3-1…L3-5 (thu học phí; L3-3 tách a, b, c), D1-01. Không gộp vào `main` trước lượt nhập cuối 31/12; rebase hằng tuần. PR đã tính vào GĐ2 (nơi gộp).
- **Không sửa `server/edu/lark/*` trong 16–31/12.**
- **Thầy chốt số dư cuối ngày 31/12** (đếm tiền mặt từng cơ sở, số dư ngân hàng; việc T1).

| #   | PR                                        | Cỡ  | Luồng   | Gộp khi  | Mốc                                               | Phụ thuộc                             |
| --- | ----------------------------------------- | --- | ------- | -------- | ------------------------------------------------- | ------------------------------------- |
| 1   | D3-01a Đổi GV chính và quyền dạy thay hẹp | S–M | Còn lại | `[ngay]` | code 17–21/12; gộp 22–23/12; lên production 29/12 | sau L1                                |
| 2   | D1-12 Dữ liệu cần hoàn thiện              | S–M | Còn lại | `[ngay]` | code từ 18/12; gộp 23–26/12                       | sau L1 (ô đếm vào `/trangChu/homNay`) |
| 3   | D1-03a KPI giữ chân theo tháng            | M   | Còn lại | `[ngay]` | code từ 18/12; gộp 26–28/12 (lên 29/12)           | —                                     |

#### D3-01a · Đổi GV chính và quyền dạy thay hẹp — S–M

- **Kế hoạch:** Cỡ S–M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc code 17–21/12; gộp 22–23/12 (muộn nhất 28/12); lên production 29/12 · Phụ thuộc: sau L1 (đã gộp)

- **Mục đích:** từ 01/01/2027 HLV điểm danh trên NocoEdu. HLV hiện chỉ thấy lớp có `eduLop.hlvId` là mình, và không có đường nào đổi GV của buổi (composite `edu.buoiHoc` chỉ có create), nên GV dạy thay không mở được buổi.
- **Học từ:** covuaduongsinh `apps/ops/src/collections/ClassSessions.ts` (`coachThucTe`, `canSetActualTeacher`: chỉ quản lý được đặt), `apps/ops/src/lib/operations/teaching-stats.ts`.
- **Dữ liệu:** không bảng mới; dùng `eduBuoiHoc.hlvId` (GV chính thực dạy).
- **Server:**
  - `POST /buoiHoc/doiGiaoVien {buoiHocId, hlvId, lyDo?}`: chỉ QLCS và Quản trị, có `describeAudit`. Buổi đã điểm danh thì mặc định chặn; Quản trị đổi được kèm lý do, vì việc này đổi lịch sử `/hoSoGv/thuLao`.
  - Kiểm người được gán bằng **hàm dùng chung tách từ kiểm tra `EDU_NOT_A_COACH`** (gán trực tiếp bộ quyền `edu_hlv`), không dùng `eduHoSoGv`.
  - Danh sách GV để chọn: **mở rộng `/diemDanh/giaoVien`**, không thêm route.
  - **Scope mới hẹp** (ví dụ `edu.mySessions`): buổi có `hlvId` = tôi trong cửa sổ `SUBSTITUTE_WINDOW_DAYS` (hôm qua tới ngày mai, mặc định đã chốt). Scope này chỉ dùng cho `edu.buoiHoc` view, `edu.diemDanh` view/record và `edu.hocVien` view (danh sách lớp).
  - **Giữ nguyên `MY_CLASSES`**, để GV dạy thay không nhận các quyền khác của lớp: nhận xét, nhóm, kiểm tra, kỹ năng, lên cấp, số dư. Nếu authorization không gộp được hai scope trong một grant thì route kiểm thêm.
- **Quyền:** action `assignTeacher` trên `edu.buoiHoc` (một collection, scope data): Quản trị: tất cả; QLCS: cơ sở mình. HLV: không.
- **Test:**
  - GV dạy thay thấy buổi và danh sách lớp trong cửa sổ, ngoài cửa sổ thì 404;
  - **bị 403/404 ở `/nhanXet/luu`, `/kiemTra/*`, `/hocVien/chuyenNhom`, `/lenCap`**;
  - HLV gọi đổi GV nhận 403;
  - record API `buoiHoc/findMany` vẫn chạy;
  - `edu-scope.test.ts`; job Postgres.
- **Xong khi:** QLCS gán dạy thay ≤ 3 chạm; GV dạy thay điểm danh được trên điện thoại; test chặn quyền thừa xanh.
- **Cách tạm nếu chưa xong trước 01/01:** QLCS điểm danh hộ (scope `edu.myBranches` đã cho phép).
- **Tích hợp với L5:** `hlvId` thực dạy là đầu vào công HLV của L5 (L5 tính công từ buổi đã dạy). Buổi hoãn/hủy (L1) không đổi được GV; đổi GV sau khi kỳ lương đã khóa bị chặn theo quy tắc khóa kỳ của L5.
- **Phụ thuộc:** L1 đã gộp.

#### D1-12 · Dữ liệu cần hoàn thiện — S–M

- **Kế hoạch:** Cỡ S–M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc code từ 18/12; gộp 23–26/12 · Phụ thuộc: sau L1 (ô đếm vào `/trangChu/homNay`)
- **Theo quyết định 09/12:** Quyết định 25: dữ liệu "SĐT dùng chung" phải rà xong trước khi mở cổng phụ huynh.

- **Mục đích:** dọn dữ liệu nhập từ Lark trước khi HLV dùng (rủi ro DUO-80 §7 "phụ huynh thiếu SĐT"), và trước khi mở cổng phụ huynh, OTP hay gửi hàng loạt. Gộp luôn "báo cáo chất lượng dữ liệu phụ huynh" mà phản biện nêu.
- **Học từ:** covuaduongsinh ops `lib/operations/hygiene.ts` (siết mềm, không khoá schema).
- **Dữ liệu:** không bảng mới.
- **Server:** loại báo cáo `duLieuThieu` trong `/baoCao/xem`. Trả số đếm và tối đa 50 dòng mẫu cho mỗi nhóm:
  - HV đang học thiếu phụ huynh có SĐT;
  - HV `cho_xep_lop` quá N ngày;
  - gói giá 0 hoặc "chưa rõ tiền";
  - thanh toán không gắn gói (`goiHocId` null);
  - số dư âm chưa có phiếu báo;
  - **một SĐT dùng cho nhiều phụ huynh của các HV khác nhau** (điều kiện trước D4-10);
  - HV chưa có `lienHeChinh`;
  - phụ huynh chưa liên kết HV.

  Mỗi nhóm đọc qua policy của bảng nguồn.

  Tổng số đếm của các nhóm cũng hiện thành một ô trên `POST /trangChu/homNay` (L1), qua một dòng đếm thêm vào route đó (D1-13 đã gộp vào L1).

- **Client:** tab trong `/bao-cao`; mỗi dòng có liên kết mở đúng màn sửa.
- **Quyền:** không thêm. Nhóm nào cần dữ liệu người xem không có quyền đọc (ví dụ nhóm SĐT cần `edu.phuHuynh` view) thì bị ẩn.
- **Test:** đếm đúng trên fixture; QLCS chỉ thấy cơ sở mình; HLV không thấy nhóm có SĐT; log không có PII.
- **Xong khi:** chạy trên bản thật sau DUO-80 đợt 1 ra số cho từng nhóm; mỗi liên kết mở đúng bản ghi; thời gian đáp ứng trong ngưỡng của các test hiệu năng hiện có (2.000 HV).

#### D1-03a · KPI giữ chân theo tháng — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc code từ 18/12; gộp 26–28/12 (lên production 29/12) · Phụ thuộc: —

- **Mục đích:** thay dashboard 8 biểu đồ của Lark (DUO-80 §2) trước khi Lark chỉ còn để đọc từ 01/01/2027. Cũng là chỉ số quản trị để so sánh giữa các nền tảng.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/kpi/compute.ts`, `apps/ops/src/lib/kpi/forRole.ts`.
- **Dữ liệu:** không có migration. Đọc `eduDiemDanh`, `eduBuoiHoc` (index `ix_edu_buoi_hoc_ngay`), `eduLop`.
- **Server:**
  - Thêm helper trong `so-du.ts`: `PRESENT_STATUSES` trừ `FREE_STATUSES`.
  - `server/edu/kpi.ts` (thuần) định nghĩa các chỉ số:
    - **Đang học** trong tháng M: có ít nhất một buổi có mặt.
    - **Mới:** buổi có mặt đầu tiên rơi vào M. Bỏ qua ở tháng đầu tiên có dữ liệu để không ra "mới" ảo.
    - **Rời:** buổi có mặt cuối cùng rơi vào M và không có mặt trong 30 ngày sau. Chưa đủ 30 ngày thì ghi "chưa chốt".
    - **Giữ chân** = |đang học M−1 ∩ đang học M| / |đang học M−1|.
  - Chia theo **cơ sở và lớp của buổi học** (`eduBuoiHoc.lopId → eduLop.coSoId`), không theo cơ sở hiện tại của HV. Cách đọc theo phạm vi do người làm chốt và ghi trong kế hoạch tính năng: đếm theo buổi thuộc policy `edu.buoiHoc` của người xem, còn danh sách chi tiết chỉ gồm HV người xem thấy.
  - Route `POST /baoCao/kpi {tuThang, denThang (≤ 24 tháng), coSoId?}`. Đếm theo lô id (mẫu `runsOf`/`inRanges` của `/diemDanh/traCuu`). Xuất CSV qua `/baoCao/xuatCsv`.
- **Client:**
  - Tab "Quản trị" ở `/bao-cao?tab=quan-tri`: thẻ KPI và biểu đồ echarts (đã có, Apache-2.0), định nghĩa in dưới mỗi thẻ.
  - Trang chủ có thẻ "Giữ chân tháng" cho người có quyền.
  - Chuỗi trong `edu-copy-kpi.ts`.
- **Quyền:** cần `edu.diemDanh` view + `edu.buoiHoc` view. Quản trị và Kế toán xem tất cả, QLCS xem cơ sở mình. **HLV không xem** (403).
- **Test:**
  - `tests/server/edu-kpi-rules.test.ts`: biên tháng theo giờ VN; học thử và buổi tặng không thành "mới"; "chưa chốt"; tháng đầu không có "mới".
  - `tests/server/edu-kpi.test.ts`: HLV nhận 403; khoảng quá 24 tháng nhận 400; QLCS chỉ thấy cơ sở mình.
  - Hiệu năng với 2.000 HV × 208.000 điểm danh, theo mẫu `edu-diem-danh-tra-cuu`.
  - Test client của tab mới.
- **Xong khi:** 24 tháng 2024–2026 hiện trong ngưỡng hiệu năng; Thầy đối chiếu 3 tháng với dashboard Lark và mọi chênh lệch đều có giải thích ghi trong biên bản.

### 6.3 GĐ2 — Quản lý, học phí, báo cáo (02/01 – 13/02)

Gộp **luồng Tiền** theo thứ tự ở mục 5.1: **L2-1…L2-3 và L3-1, L3-2, L3-3a/b/c gộp 02–08/01** (đã code xong trong tháng 12; L2-1 gộp muộn nhất 04/01 để lên production 05/01; **Thầy nhập số dư đầu quỹ trước 08/01**; sổ tạm Lark Sheet bỏ), **L3-4 và L3-5 gộp 09–15/01**, rồi D3-01b (trợ giảng, đứng trước L5), D1-01, D1-06a, L5-1, L5-2, D1-09a và D1-08a/b (kéo sang 04–13/02). Luồng **Còn lại** làm báo cáo học phí chỉ đọc. Sau L3-3: D1-04b doanh thu ghi nhận theo buổi (giá buổi theo đợt), D1-07 dự báo thu (tính cả "chờ cộng" và lịch nghỉ). **Lương tháng 1 chạy thử song song, chính thức từ tháng 2.** Biên bản so sánh tháng 1 vào 31/01, chỉ đo PR đã lên production trước ngày đó.

| #   | PR                                                              | Cỡ  | Luồng   | Gộp khi       | Mốc                                                                 | Phụ thuộc                        |
| --- | --------------------------------------------------------------- | --- | ------- | ------------- | ------------------------------------------------------------------- | -------------------------------- |
| 1   | L2-1 Sổ quỹ: quỹ, ngày bắt đầu sổ, phiếu thu tự sinh, nhập bù   | M   | Tiền    | `[sau 31/12]` | code 10–31/12; gộp 02–04/01 (muộn nhất 04/01; lên production 05/01) | sau 31/12                        |
| 2   | L2-2 Sổ quỹ: phiếu chi, chuyển quỹ, hủy bút toán                | M   | Tiền    | `[sau 31/12]` | code tháng 12; gộp 04–05/01                                         | sau L2-1                         |
| 3   | L2-3 Sổ quỹ: khóa sổ tháng, báo cáo thu-chi, CSV đối chiếu      | M   | Tiền    | `[sau 31/12]` | code tháng 12; gộp 05–06/01                                         | sau L2-2                         |
| 4   | L3-1 Bảng giá `eduBangGia` và gói ngoài bảng                    | M   | Tiền    | `[sau 31/12]` | code từ 14/12; gộp 06/01                                            | sau L2-3                         |
| 5   | L3-2 Số phiếu thu, hủy phiếu, `ACTIVE_PAYMENT`                  | M   | Tiền    | `[sau 31/12]` | code tháng 12; gộp 06–07/01                                         | sau L3-1                         |
| 6   | L3-3a Thu nhiều đợt và "chờ cộng" (service `thuDot`)            | M   | Tiền    | `[sau 31/12]` | code tháng 12; gộp 07/01                                            | sau L3-2                         |
| 7   | L3-3b Nợ, danh sách nợ, nhập "còn nợ" cho gói Lark              | M   | Tiền    | `[sau 31/12]` | code tháng 12; gộp 07–08/01                                         | sau L3-3a                        |
| 8   | L3-3c Tiền sách vào `eduNopSach`                                | S   | Tiền    | `[sau 31/12]` | code tháng 12; gộp 08/01                                            | sau L3-3a                        |
| 9   | L3-4 Gói 40, quà gắn gói, miễn sách                             | M   | Tiền    | `[sau 31/12]` | gộp 09–12/01                                                        | sau L3-3a                        |
| 10  | L3-5 Biên nhận 80 mm và A5, tiền bằng chữ                       | M   | Tiền    | `[sau 31/12]` | gộp 12–15/01                                                        | sau L3-3c                        |
| 11  | D3-01b Trợ giảng, thù lao trợ giảng, đồng dạy, tra cứu giờ dạy  | M   | Tiền    | `[sau 31/12]` | gộp 20–21/01 (đi trước L5-1)                                        | sau D3-01a; cần T3               |
| 12  | D1-01 Điều chỉnh số buổi có lý do, đảo bằng dòng ngược dấu      | M   | Tiền    | `[sau 31/12]` | code tháng 12; gộp 21–23/01                                         | sau L1; sau L3                   |
| 13  | D1-06a Hủy gói bán nhầm                                         | S–M | Tiền    | `[sau 31/12]` | gộp 23–26/01                                                        | sau L3-2, L3-3a, L3-3b           |
| 14  | L5-1 Công HLV tính từ buổi đã dạy                               | M   | Tiền    | `[sau 31/12]` | gộp 26–28/01                                                        | sau L2-2, D3-01a, D3-01b; cần T3 |
| 15  | L5-2 Kỳ lương, thưởng sĩ số, khóa kỳ, chi lương                 | M   | Tiền    | `[sau 31/12]` | gộp 28–30/01; thử tháng 1, chính thức từ tháng 2                    | sau L5-1; cần T2                 |
| 16  | D1-09a Phiếu đề nghị thu nội bộ                                 | M   | Tiền    | `[sau 31/12]` | gộp 30/01–03/02                                                     | sau L3-3a                        |
| 17  | D1-08a Đối soát sao kê: nhập và danh sách                       | M   | Tiền    | `[sau 31/12]` | 04–10/02 (kéo sang đầu tháng 2)                                     | sau L3-3a; cần T4                |
| 18  | D1-08b Đối soát sao kê: khớp và xác nhận                        | M   | Tiền    | `[sau 31/12]` | 10–13/02                                                            | sau D1-08a, D1-09a               |
| 19  | D1-04a Phân bổ FIFO theo lô cho toàn CLB (nền)                  | M   | Còn lại | `[ngay]`      | 02–09/01 (dời từ tháng 12)                                          | —                                |
| 20  | D1-11 Phiếu báo hàng loạt từ tab Cần thu                        | S–M | Còn lại | `[ngay]`      | 09–13/01 (dời từ tháng 12)                                          | —                                |
| 21  | D1-03b Tỉ lệ tái tục                                            | S–M | Còn lại | `[ngay]`      | 12–16/01 (dời từ tháng 12)                                          | sau D1-04a, D1-03a               |
| 22  | D1-04b Doanh thu ghi nhận theo buổi, học phí thu trước chưa dạy | M   | Còn lại | `[ngay]`      | 19–23/01                                                            | sau D1-04a, L3-3a                |
| 23  | D1-07 Dự báo thu và ngày dự kiến hết buổi                       | M   | Còn lại | `[ngay]`      | 23–25/01 (lên production 26/01, kịp biên bản tháng 1)               | sau L1, L3-1, L3-3a, L3-3b       |

#### L2-1 · Sổ quỹ: quỹ, ngày bắt đầu sổ, phiếu thu tự sinh, nhập bù — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc code 10–31/12; gộp 02–04/01 (muộn nhất 04/01; lên production 05/01) · Phụ thuộc: sau 31/12

- **Mục đích:** **DSC chưa có quỹ nào.** Bước tạo quỹ ban đầu và ngày bắt đầu sổ **01/01/2027** (U6); số dư đầu từng quỹ do Thầy nhập (đếm tiền mặt từng cơ sở và số dư ngân hàng cuối ngày 31/12). Phiếu thu sinh tự động từ `eduThanhToan`.
- **Nguồn học hỏi:** LopOne qua LOPONE-12 §2.6; quy tắc ds-ops đã thiết kế L06, L08, L09a (hủy phiếu có lý do, quỹ, chuyển quỹ chỉ ghi thêm, số dư chạy theo dòng); nocofin `database/main/migrations/202611220003_create_tuition.ts` (chỉ đọc ý tưởng).
- **Dữ liệu:** `eduQuy` (tên, loại `tien_mat | ngan_hang | vi`, `coSoId` null cho quỹ chung, trạng thái); `eduSoQuy` (quỹ, loại `thu | chi | chuyen`, danh mục, `soTien` > 0, ngày, nguồn và id nguồn, `trangThai` = `da_ghi | da_huy`, lý do hủy, người tạo, số chứng từ); cài đặt ngày bắt đầu sổ. Hai bảng vào `BACKUP_TABLES` (quỹ trước sổ). **Bộ đếm số chứng từ** (helper dùng chung, mục 4.1) ra đời ở PR này; L3-2 dùng lại cho phiếu thu.
- **Server:** tạo quỹ ban đầu và số dư đầu (một lần, Quản trị); sinh phiếu thu từ `eduThanhToan` **từ ngày bắt đầu sổ**, hai danh mục thu riêng "Học phí" và "Tiền sách"; thanh toán trước 01/01 không sinh bút toán. **Màn nhập bù:** khi L2 lên, các khoản thu từ 01/01 tới ngày lên sinh lại từ `eduThanhToan`, phiếu chi những ngày đầu nhập tay; có xem trước, chạy một lần, chạy lại không sinh thêm dòng.
- **Client:** màn khởi tạo sổ quỹ (tạo quỹ, nhập số dư đầu), danh sách quỹ và số dư. Đổi tên tab "Sổ quỹ" hiện có ở `hoc-phi.tsx` (thực chất là danh sách `eduThanhToan`), **giữ nguyên các view đã lưu**.
- **Quyền:** composite `edu.soQuy` (`view | manage | void`); vai có sẵn `edu_ke_toan` quản lý sổ quỹ (không thêm vai mới, quyết định 18); chỉ Quản trị hủy; HLV không thấy; quản lý cơ sở chỉ thấy quỹ cơ sở mình.
- **Test:** tổng số dư các quỹ = số dư đầu + thu − chi ± chuyển; nhập bù: tổng phiếu thu sinh lại bằng tổng `eduThanhToan` từ 01/01, chạy lần hai không thêm dòng; thanh toán trước 01/01 không sinh bút toán; test bộ đếm (khôi phục sao lưu, đồng thời); migration up/down; sao lưu đúng thứ tự; phạm vi theo cơ sở.
- **Xong khi:** Thầy tạo quỹ và nhập số dư đầu trên bản thật (sau lượt production 05/01, trước 08/01); sổ có phiếu thu tự sinh khớp `eduThanhToan` từ 01/01.

#### L2-2 · Sổ quỹ: phiếu chi, chuyển quỹ, hủy bút toán — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc code tháng 12; gộp 04–05/01 · Phụ thuộc: sau L2-1

- **Mục đích:** ghi tay các khoản chi và chuyển tiền giữa quỹ; hủy có lý do.
- **Nguồn học hỏi:** như L2-1.
- **Dữ liệu:** thêm danh mục chi (chi phí vận hành, lương giáo viên, lương nhân viên, mua sách, chi khác); không bảng mới.
- **Server:** `phieuChi`, `chuyenQuy`, `huyButToan` (lý do 5..500 ký tự, chỉ Quản trị); **chặn mọi phiếu chi và chuyển quỹ vượt số dư quỹ**; hủy bằng thông tin hủy, không xóa dòng; hai yêu cầu hủy đồng thời chỉ một thắng; số chứng từ qua bộ đếm; `mutation_receipts`.
- **Client:** màn lập phiếu chi, chuyển quỹ; nút hủy có lý do; danh sách bút toán có lọc.
- **Quyền:** Kế toán lập phiếu chi và chuyển quỹ; chỉ Quản trị hủy.
- **Test:** chặn chi vượt số dư; hủy hai lần đồng thời; hủy không làm mất dòng; số phiếu không trùng khi ghi đồng thời; phạm vi theo cơ sở (tiền mặt cơ sở nào vào quỹ cơ sở đó).
- **Xong khi:** kế toán lập một phiếu chi và một chuyển quỹ trên bản thật, số dư các quỹ khớp tay.

#### L2-3 · Sổ quỹ: khóa sổ tháng, báo cáo thu-chi, CSV đối chiếu — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc code tháng 12; gộp 05–06/01 · Phụ thuộc: sau L2-2

- **Mục đích:** chốt tháng và đối chiếu với EzyERP (U5).
- **Nguồn học hỏi:** LOPONE-12 §6, §7c; ds-ops L09a.
- **Dữ liệu:** trạng thái khóa tháng; phiếu điều chỉnh có lý do (loại bút toán điều chỉnh).
- **Server:** `khoaSoThang` (Quản trị): phiếu trong tháng đã khóa không hủy được, chỉ sửa bằng phiếu điều chỉnh; sửa số dư đầu sau khóa bằng phiếu điều chỉnh (chỉ Quản trị); báo cáo thu-chi tháng, số dư từng quỹ; **xuất CSV theo tháng** qua `csvCell` kèm một dòng `eduXuatDuLieuNhatKy`.
- **Client:** màn báo cáo thu-chi; nút khóa tháng; nút xuất CSV.
- **Quyền:** `edu.soQuy` thêm `lock`/`export` cho Quản trị và Kế toán (xuất); HLV không.
- **Test:** tháng đã khóa thì không hủy được phiếu; phiếu điều chỉnh đúng dấu; tổng báo cáo = tổng bút toán; CSV đúng cột và có log.
- **Xong khi:** khóa được tháng 01/2027; CSV tháng đưa được sang EzyERP đối chiếu; sổ tạm Lark Sheet bỏ.

#### L3-1 · Bảng giá `eduBangGia` và gói ngoài bảng — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc code từ 14/12; gộp 06/01 · Phụ thuộc: sau L2-3

- **Mục đích:** thay giá viết cứng (`STANDARD_PACKAGES` ở `shared/edu-goi-chuan.ts`) bằng **danh mục gói có ngày hiệu lực**, Quản trị sửa trên màn cài đặt, không cần sửa mã. Gộp phần D1-05a của kế hoạch tinh hoa.
- **Nguồn học hỏi:** LOPONE-12 §6, §7c; erpchess `supabase/migrations/20261026000021_billing.sql` (`plans`, `plan_prices`); covuaduongsinh `apps/ops/src/collections/TuitionPackages.ts`; dsc-club `DscTuitionPackage.java`; ds-ops L06 (chụp gói lúc bán).
- **Dữ liệu:** bảng **`eduBangGia`** (không dùng tên `eduGoiHoc`, vốn là bảng gói đã bán; nocofin đọc): số buổi, học phí, tiền sách, quà và giá trị quà, giá trị sách được miễn, số ngày hạn nộp đợt (gói 40 = 7; gói 10 và 20 để trống), `tuNgay`, trạng thái. Gói đã bán giữ **ảnh chụp** học phí, tiền sách, quà lúc bán. Seed ba gói theo mục 7c của LOPONE-12 (10 buổi 1.500.000 + sách 200.000; 20 buổi 3.000.000 + sách 200.000 + bộ cờ trị giá 200.000; 40 buổi 5.500.000, miễn sách trị giá 300.000, bộ domino trị giá 100.000).
- **Server:** máy chủ **tự tính** đơn giá và thành tiền theo bảng giá, bỏ qua tiền do client gửi. **Gói ngoài ba gói chuẩn** (tặng, học bổng, giảm anh em, kèm riêng, giá khác theo cơ sở): **chỉ Quản trị tạo, bắt ghi lý do**; **người thu không gõ giá tay** (action `customPrice` không cấp cho ai). Nhập CSV đa năng (`edu-import-universal.ts`) cũng phải theo bảng giá. `shared/edu-goi-chuan.ts` đọc từ bảng thay cho hằng số.
- **Client:** trang `/bang-gia` (nhóm Danh mục, `DataTable`): xem cho Quản trị, QLCS, Kế toán; sửa cho Quản trị; HLV không có.
- **Quyền:** `edu.bangGia` (`view | manage`); `manage` chỉ Quản trị.
- **Test:** gói đã bán không đổi khi đổi bảng giá; người thu không gõ được giá; gói ngoài bảng thiếu lý do trả 400; nhập CSV đa năng bị chặn giá tự do; migration up/down; sao lưu.
- **Xong khi:** Quản trị đổi giá một gói từ ngày X, gói bán sau đó dùng giá mới, gói cũ giữ giá cũ.

#### L3-2 · Số phiếu thu, hủy phiếu, `ACTIVE_PAYMENT` — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc code tháng 12; gộp 06–07/01 · Phụ thuộc: sau L3-1

- **Mục đích:** mỗi lần thu có số phiếu; hủy được **phiếu thu gần nhất của học viên** có lý do. Gộp phần D1-02a của kế hoạch tinh hoa.
- **Nguồn học hỏi:** covuaduongsinh `apps/ops/src/collections/Payments.ts`, `apps/ops/src/lib/payments/void.ts`, `apps/ops/src/lib/codes/field.ts`; erpchess `billing.sql` (`void_invoice`); nocofin `202611220003_create_tuition.ts`.
- **Dữ liệu:** cột mới của `eduThanhToan`: `soPhieu`, trạng thái `hieu_luc | da_huy`, lý do hủy, người hủy, lúc hủy, ảnh chụp gói lúc bán. Khoản cũ và khoản nhập từ Lark để số phiếu null, hiển thị `#id`.
- **Server:**
  - Số phiếu bằng bộ đếm an toàn của L2-1 (tiền tố do người làm chốt; gợi ý `BL`).
  - **`ACTIVE_PAYMENT`**: một helper dùng cho **mọi** chỗ cộng tiền, kèm test liệt kê mọi nơi cộng `eduThanhToan` để không sót: `paidFor` (`edu-hoc-phi.ts`), `doanhThu` (`bao-cao.ts`), `tongDaThanhToan` (`edu-doi-soat.ts`), `cacLanNop` của `hoSo360`, `thanhToanTableSource` (`edu-table-views.ts`), tool AI `edu_can_thu_hoc_phi`, `/hocPhi/xuatCsv`.
  - Hủy đúng một lần: một `UPDATE` có điều kiện, bên thua trả 409; không có "bỏ hủy". Hủy kéo theo hủy bút toán quỹ và trả lại số buổi đã cộng qua `moveBalance`.
  - `lark/nap-hoc-phi.ts` (`ganLai`) và `lark/cap-nhat.ts` phải bỏ qua dòng `da_huy`: phối hợp DUO-81; chỉ cho hủy khoản có `externalId` sau 31/12.
  - Mục "Tác động lên nocofin" trong mô tả PR (mục 2.4).
- **Client:** nút "Hủy phiếu" ở hồ sơ 360° và tab thanh toán; dấu "ĐÃ HỦY".
- **Quyền:** **chỉ Quản trị hủy phiếu** (quyết định 12).
- **Test:** hủy kéo quỹ và số buổi về như trước; hủy hai lần đồng thời; mọi chỗ cộng tiền lọc phiếu hủy; số phiếu đúng sau **khôi phục sao lưu**; hai khoản đồng thời không trùng số, trên SQLite và Postgres; `lark/cap-nhat` bỏ qua phiếu hủy.
- **Xong khi:** hủy một phiếu thật ≤ 3 chạm; báo cáo, đối soát, CSV, AI không còn đếm phiếu hủy.

#### L3-3a, L3-3b, L3-3c · Thu nhiều đợt, nợ, tiền sách — M + M + S

- **Kế hoạch:**
  - L3-3a (thu nhiều đợt và "chờ cộng"): Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc code tháng 12; gộp 07/01 · Phụ thuộc: sau L3-2
  - L3-3b (nợ, danh sách nợ, nhập "còn nợ"): Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc code tháng 12; gộp 07–08/01 · Phụ thuộc: sau L3-3a
  - L3-3c (tiền sách vào `eduNopSach`): Cỡ S · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc code tháng 12; gộp 08/01 · Phụ thuộc: sau L3-3a
- **Cách tách:** bản L3-3 cũ cỡ L gom 5 tính năng (trái C9). Ba PR gộp liên tiếp trong 07–08/01 và lên production cùng lượt 12/01; mỗi PR có test riêng và xanh khi đứng một mình.

- **Mục đích:** số phải thu, đã thu, còn nợ theo gói; thu nhiều lần cho một gói; **cộng buổi theo đợt (U1)**; danh sách nợ; tiền sách thu theo gói **kể cả tái tục** và ghi vào `eduNopSach` (quyết định 10).
- **Nguồn học hỏi:** LOPONE-12 §2.4, §7b (U1), §7c; erpchess `billing.sql` (`record_payment`).
- **Dữ liệu:**
  - **L3-3a:** bảng các đợt thu của gói (đợt thứ mấy, số tiền học phí, tiền sách, số buổi của đợt, trạng thái `cho_cong | da_cong | da_huy`); `dotThuCuaGoi` là hàm đọc duy nhất.
  - **L3-3b:** cột "đã thu trước ngày bắt đầu sổ" cho gói cũ.
  - **L3-3c:** không bảng mới (dùng `eduNopSach` đã có).
- **Server:**
  - **L3-3a, service `thuDot`** (nguồn duy nhất của mọi đường thu: màn thu, đề nghị thu D1-09a, đối soát sao kê D1-08): phiếu thu có số, ghi đợt, buổi vào "chờ cộng" hoặc cộng ngay theo U1, vào sổ quỹ L2; phần tiền sách ghi sổ ở L3-3c.
  - **L3-3a, chia buổi:** đợt 1 trừ tiền sách trước, phần còn lại ÷ 150.000 đ làm tròn xuống, đợt cuối nhận số buổi còn lại; buổi cộng sau buổi học thử (học viên cũ tái tục không có buổi học thử thì cộng ngay). Đợt sau: khi `soBuoiConLai` về 0, `moveBalance` tự cộng đợt kế tiếp (đúng một lần, kể cả khi hai buổi điểm danh cùng lúc), ghi nhật ký; nếu lúc thu số buổi đã ≤ 0 thì cộng ngay và bù phần âm. Hủy đợt chưa cộng: bỏ khỏi hàng chờ; hủy đợt đã cộng: trừ lại số buổi, cảnh báo nếu ra âm.
  - **L3-3a:** gói 10 và 20 nộp nhiều đợt không có hạn nộp.
  - **L3-3b, gói nợ dở nhập từ Lark (quyết định 9):** **giữ số buổi đã cộng**, chỉ ghi "còn nợ"; kế toán nhập số còn nợ (màn nhập, có xem trước); thu nốt **không cộng thêm buổi**; gói 40 bán trước không áp hạn 7 ngày; không sinh bút toán quỹ cho phần "đã thu trước ngày bắt đầu sổ".
  - **L3-3b:** `/can-thu.ts` thêm số phải thu, đã thu, còn nợ; danh sách nợ.
  - **L3-3c, tiền sách:** một dòng danh mục "Tiền sách" riêng ở sổ quỹ và ghi vào `eduNopSach`, tái tục vẫn thu (quyết định 10).
- **Client:** L3-3a: màn thu tiền nhiều đợt có xem trước; màn học viên hiện "đang học: X buổi · chờ cộng: Y buổi" (biên nhận hiện hai số này từ L3-5). L3-3b: danh sách nợ; màn nhập "còn nợ".
- **Quyền:** Kế toán và quản lý cơ sở (đúng cơ sở mình) được thu học phí; kế toán nhập "còn nợ"; HLV không thấy tiền.
- **Test:**
  - **L3-3a:** đợt 1 chỉ cộng buổi sau buổi học thử; đợt 2 thu khi còn buổi thì "chờ cộng", tự cộng đúng một lần khi về 0; thu lúc số buổi âm thì cộng ngay và bù âm; hai thu đồng thời cùng gói.
  - **L3-3b:** thu thiếu ra nợ đúng số, thu nốt về 0; gói nợ dở giữ số buổi và thu nốt không cộng buổi.
  - **L3-3c:** tiền sách vào `eduNopSach` kể cả tái tục.
- **Xong khi:** một gói 20 nộp hai đợt chạy trọn (đợt 1 1.700.000 → 10 buổi, đợt 2 1.500.000 → 10 buổi) (L3-3a); kế toán nhập xong danh sách gói nợ dở (L3-3b); mỗi lần thu có dòng sách đúng (L3-3c).

#### L3-4 · Gói 40, quà gắn gói, miễn sách — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc gộp 09–12/01 · Phụ thuộc: sau L3-3a

- **Mục đích:** luật gói 40 (U1, 7c) và quà gắn gói (U2).
- **Nguồn học hỏi:** LOPONE-12 §7c.
- **Dữ liệu:** trạng thái gói 40 (`dang_nop_dot_2`, `qua_han`, `da_chuyen_goi_20`); hạn nộp đợt 2 = ngày nộp đợt 1 + 7 ngày; cờ quà "đã trao".
- **Server:**
  - **Đợt 1 của gói 40 phải đúng 3.000.000**; nộp ít hơn thì bán như gói 20 hoặc 10, sau đó nâng gói khi nộp thêm.
  - Đợt 1 được 20 buổi, đợt 2 (2.500.000) được nốt 20 buổi.
  - Quá hạn: hệ thống **không tự chuyển**; gói hiện ở mục "gói 40 quá hạn"; quản lý bấm **Chuyển thành gói 20** (có xem trước): 3.000.000 đã nộp thành học phí gói 20, quà đổi từ domino sang bộ cờ, phụ huynh nộp thêm 200.000 tiền sách, ghi người chuyển và ngày chuyển. Quá hạn nhưng phụ huynh nộp đủ 2.500.000 trước khi bấm chuyển thì **vẫn là gói 40**; nút chuyển biến mất.
  - Quà và miễn sách **không phải tiền thu**, không sinh bút toán quỹ; gói lưu giá trị quà (200.000 và 100.000) và giá trị sách miễn (300.000) để báo cáo chi phí quà theo tháng. Quà hiện vật đánh dấu "đã trao" khi gói đã đóng đủ. Hủy phiếu khi quà đã trao thì chỉ nhắc thu lại quà.
  - Trang Hôm nay (L1) nhắc từ 2 ngày trước hạn.
- **Client:** màn thu hiện hạn đợt 2; mục "gói 40 quá hạn" với nút chuyển; đánh dấu quà đã trao.
- **Quyền:** chỉ quản lý cơ sở và Quản trị bấm chuyển gói.
- **Test:** gói 40 nộp 3.000.000 → 20 buổi; đủ trong 7 ngày → 40 buổi; quá hạn chuyển gói 20 đúng học phí 3.000.000, quà bộ cờ, nợ sách 200.000, chỉ khi bấm; quá hạn mà nộp đủ trước khi chuyển thì vẫn gói 40; đợt 1 khác 3.000.000 bị chặn; quà và miễn sách không sinh bút toán.
- **Xong khi:** các ca trên chạy trọn trên bản thử; báo cáo chi phí quà theo tháng có số.

#### L3-5 · Biên nhận 80 mm và A5, tiền bằng chữ — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc gộp 12–15/01 · Phụ thuộc: sau L3-3c

- **Mục đích:** in biên nhận thu tiền theo mẫu DSC. Gộp phần D1-02b của kế hoạch tinh hoa.
- **Nguồn học hỏi:** covuaduongsinh `apps/ops/src/lib/payments/receipt-html.ts`, `money-words.ts`, `apps/ops/src/app/phieu-thu/[id]/in/route.ts`; LOPONE-12 §4 (mẫu in), §7b (U3).
- **Dữ liệu:** không bảng mới.
- **Server/Client:** biên nhận khổ 80 mm (máy in nhiệt) và A5, mẫu màu DSC (Navy `#2B3990`, Green `#F5A623`, ngoại lệ bảng màu cố định của bản in). Nội dung theo U3: họ tên học viên, họ tên phụ huynh, số điện thoại; tên CLB, số phiếu, ngày thu, gói và đợt, số tiền bằng số và bằng chữ, hình thức thu (tiền mặt, chuyển khoản, POS), người thu. Không in địa chỉ cơ sở, mã số thuế, số buổi còn lại. In từng dòng: học phí gói N buổi (đợt k), tiền sách hoặc "Miễn tiền sách (trị giá 300.000)", quà (tên quà, trị giá, thành tiền 0 đ), tổng đợt, đã thu, còn nợ. "Tiết kiệm 500.000" của gói 40 chỉ là dòng hiển thị. Dấu "ĐÃ HỦY" khi phiếu hủy.
- **Quyền:** như thu tiền.
- **Test:** bộ test đọc số tiền tiếng Việt `server/edu/doc-so-tien.ts` (0; 1.500.000; 5.500.000; số có "linh", "mốt", "lăm"; hàng tỷ); biên nhận không lộ dữ liệu ngoài phạm vi; gộp dòng tiền sách cùng ngày, cùng học viên.
- **Xong khi:** in thử một biên nhận 80 mm và một A5 đúng nội dung U3.

#### D1-01 · Điều chỉnh số buổi có lý do, đảo bằng dòng ngược dấu — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc code tháng 12; gộp 21–23/01 · Phụ thuộc: sau L1; sau L3
- **Theo quyết định 09/12:** Quyết định 12: Quản trị và Kế toán được sửa số buổi; QLCS không. Code trong tháng 12, gộp sau L3 (xem mục 5.1).

- **Mục đích:** các ca cần điều chỉnh:
  - tặng buổi;
  - sửa nhầm (từ 01/01/2027 HLV điểm danh trên NocoEdu);
  - khớp bảng lệch **sau** lượt nhập Lark cuối.

  Hiện chỉ sửa được bằng DB. Không dùng cho 103 HV giữ số dư cũ: Thầy đã chốt ngày 13/11 xử lý nhóm này như nợ buổi (edu.md:28). Câu "đã có thao tác điều chỉnh" ở `2026-11-13-ke-hoach-phat-trien-nocoedu.md` §A2 là thông tin cũ: không route nào ghi `dieu_chinh`.

- **Học từ:** covuaduongsinh `apps/ops/src/collections/SessionAdjustments.ts` (chỉ ghi thêm, hủy bằng dòng đảo dấu), `apps/ops/src/access/index.ts`; dsc-club `docs/huong-dan-nhan-vien.md`.
- **Dữ liệu:** migration `<ngày>_edu_so_du_dieu_chinh` sửa `eduSoDuNhatKy`:
  - `loaiDieuChinh` string(32) null: `tang_buoi|sua_nham|khop_lark|khac`;
  - `daoNguocId` int null, kèm unique `uq_edu_so_du_dao_nguoc`;
  - lý do lưu ở một **cột mới không nằm trong `FIELDS.soDuNhatKy.read`**. Lý do: HLV có `edu.soDu` view theo lớp, nên đọc được mọi trường đọc qua `/api/soDuNhatKy/findMany`.

  `BalanceReason` thêm `dieu_chinh`.

- **Server:**
  - `moveBalance` (`balance.ts`) thêm tham số ghi chú.
  - Quy tắc thuần ở `server/edu/dieu-chinh.ts`. Route ở `server/routes/edu-dieu-chinh.ts`:
    - `POST /soDu/dieuChinh {hocVienId, thayDoi (±1..100, khác 0), loai, lyDo 5..500}`.
    - `POST /soDu/daoNguoc {id, lyDo}`: chỉ đảo dòng có `lyDo='dieu_chinh'` và `goiHocId` null. Đảo lần hai trả 409 `EDU_ALREADY_REVERSED`.
    - `POST /soDu/nhatKy {hocVienId}`: đầu ra mới cho bảng sổ (loại, người làm, lúc làm); lý do chỉ trả cho người có `adjust`.
  - Sửa `fromLedger` (`phan-bo-goi.ts:89–105`), vẫn là nơi duy nhất giữ quy tắc: **cặp dòng có `daoNguocId` khử nhau**, không vào phân bổ. Thêm `daoNguocId` vào `LedgerRowInput`, `FIELDS.soDuNhatKy.read` và `loadAllocation`.
  - Điều chỉnh chỉ đổi số buổi "đang học"; hàng "chờ cộng" của L3 (U1) không bị đụng.
  - Cả PR **gộp sau 31/12** (ghi buổi, mục 4.4) nên không cần cờ riêng cho loại `khop_lark`.
- **Client:**
  - Hồ sơ 360°, tab học phí: nút "Điều chỉnh số buổi" (`FormDialog` + `useSubmission`); bảng sổ có nút "Đảo".
  - Báo cáo `soDuAm` thêm liên kết "Mở hồ sơ để điều chỉnh".
  - Form nhắc không ghi tên hay SĐT. Chuỗi trong `edu-copy-dieu-chinh.ts`.
- **Quyền:** action `adjust` đẩy vào grant `edu.soDu` đã có (mẫu `202611110001_edu_hoc_vien_import_grant`). Quản trị và Kế toán: tất cả. QLCS: không (quyết định 12). HLV và `edu_api_doc`: không.
- **Tích hợp:** không; không đưa vào `/api/ext`.
- **Test:**
  - `tests/server/edu-dieu-chinh.test.ts`:
    - 401; 403 với HLV và QLCS; 404 khi ngoài phạm vi;
    - số dư và dòng sổ ghi trong cùng một transaction;
    - đảo lần hai trả 409; hai yêu cầu đồng thời trả `EDU_BALANCE_CONFLICT`;
    - HLV gọi `soDuNhatKy/findMany` không thấy lý do.
  - `edu-phan-bo-goi.test.ts`: điều chỉnh +5 rồi đảo −5 thì `conLai` của từng kỳ y như trước.
  - `edu-so-du-rules`, migration up/down, `edu-permission-sets`, test client hồ sơ 360°.
- **Xong khi:**
  - một điều chỉnh mất ≤ 4 chạm từ báo cáo `soDuAm`;
  - sau cặp điều chỉnh–đảo, số dư, phiếu báo và `/goiHoc/chiTiet` không đổi;
  - test xanh trên SQLite và Postgres 16.
- **Phụ thuộc:** L1 đã gộp (cùng chạm `balance.ts`). **Gộp khi: sau 31/12.**

#### D1-06a · Hủy gói bán nhầm — S–M

- **Kế hoạch:** Cỡ S–M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc gộp 23–26/01 · Phụ thuộc: sau L3-2, L3-3a, L3-3b
- **Theo quyết định 09/12:** Quyết định 12: **chỉ Quản trị** hủy gói. Hủy chỉ trừ phần buổi đã cộng, bỏ các đợt "chờ cộng"; gói nợ dở nhập từ Lark chỉ hủy được khi chưa có buổi bị trừ.

- **Mục đích:** gói bán nhầm (nhầm HV, nhầm loại gói) hiện không gỡ được. Thầy đã chốt 07/12 (LOPONE-12 mục 7 #2) **không hoàn tiền** khi nghỉ giữa gói, nên chỉ làm phần hủy gói chưa dùng.
- **Đã có sẵn:** trạng thái `da_huy` (gói không hiệu lực thì không có sức chứa, `phan-bo-doc.ts:165`, `phan-bo-goi.ts:124`); mẫu sổ `huy_goi_mo_dau` của `lark/nap-hoc-phi.ts`; hồ sơ 360° đã bỏ gói hủy khỏi các kỳ. Vì vậy chỉ còn route, quyền và UI.
- **Học từ:** covuaduongsinh `apps/ops/src/collections/Refunds.ts`; erpchess `billing.sql` (`void_invoice` chỉ khi hoá đơn đang mở).
- **Server:**
  - `POST /goiHoc/huy {goiHocId, lyDo}`.
  - Điều kiện: gói chưa bị trừ buổi nào (theo phân bổ) **và** mọi phiếu thu của gói đã hủy (L3).
  - Trong một transaction, có mutex theo HV: đặt `da_huy`, gọi `moveBalance(−(số buổi đã cộng của gói), 'huy_goi')` và **bỏ khỏi hàng "chờ cộng"** các đợt chưa cộng (U1). `BalanceReason` thêm `huy_goi`.
  - Chặn gói `lark:*` trước 31/12.
- **Client:** nút "Hủy gói" trên từng kỳ ở hồ sơ 360°, chỉ hiện khi đủ điều kiện.
- **Quyền:** action `void` trên `edu.goiHoc`: Quản trị; Kế toán và QLCS không (quyết định 12).
- **Tích hợp:** nocofin phải bỏ gói `da_huy` (ghi chú).
- **Test:** gói đã trừ buổi trả 400; còn phiếu hiệu lực trả 400; trạng thái, số dư và dòng sổ ghi cùng transaction; hồi quy phân bổ, phiếu báo, `/goiHoc/chiTiet`.
- **Xong khi:** hủy một gói bán nhầm ≤ 3 chạm sau khi đã hủy phiếu; số dư trở về như trước khi bán.
- **Phụ thuộc:** L3 (hủy phiếu thu, đợt thu). **Gộp khi: sau 31/12 và sau L3.**

#### L5-1 · Công HLV tính từ buổi đã dạy — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc gộp 26–28/01 · Phụ thuộc: sau L2-2, D3-01a, D3-01b; cần T3

- **Mục đích:** công tự tính từ các buổi đã dạy (có sẵn trong điểm danh), không HLV tự chấm công.
- **Nguồn học hỏi:** LOPONE-12 §2.7; `eduHoSoGv.thuLaoMotBuoi` (`/hoSoGv/thuLao`).
- **Dữ liệu:** bảng `eduChamCong` (HLV, buổi, vai trò chính/trợ giảng, đơn giá áp dụng, nguồn); chỉnh tay có lý do chọn sẵn (quên chấm, giáo viên nước ngoài, đối soát, khác).
- **Server:** công = buổi đã dạy theo `hlvId` thực dạy (D3-01a); **buổi hoãn/hủy không tính công**; buổi dạy bù được tính như buổi thường; trợ giảng tính theo **thù lao riêng mỗi buổi** (`eduHoSoGv.thuLaoTroGiang`; vai chính hay trợ giảng đọc từ `eduBuoiHocGiaoVien`; cả hai do D3-01b thêm và gộp **trước** PR này), không hưởng thưởng sĩ số. **Công tháng 12 tính như cũ từ dữ liệu Lark; L5 bắt đầu từ kỳ tháng 1.**
- **Client:** màn công tháng; chỉnh tay có lý do.
- **Quyền:** `edu.luong` (`view | manage | finalize`); HLV chỉ xem công của mình, không thấy tiền người khác.
- **Test:** công đúng theo buổi đã dạy; buổi hoãn/hủy không tính; chỉnh tay có lý do và lưu vết; HLV không thấy công người khác.
- **Xong khi:** công tháng 1 tính ra khớp bảng tay của COS Đào tạo, gồm cả công trợ giảng.
- **Cần từ Thầy:** xác nhận thù lao mỗi buổi đang lưu còn đúng và mức thù lao riêng cho trợ giảng (mục 7.1, T3).

#### L5-2 · Kỳ lương, thưởng sĩ số, khóa kỳ, chi lương — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc gộp 28–30/01; thử tháng 1, chính thức từ tháng 2 · Phụ thuộc: sau L5-1; cần T2

- **Mục đích:** lương HLV **theo buổi + thưởng theo sĩ số** (L0 #3), kỳ lương, khóa kỳ, chi lương thành phiếu chi trong sổ quỹ.
- **Nguồn học hỏi:** LOPONE-12 §2.7, §7.
- **Dữ liệu:** `eduKyLuong` (kỳ, trạng thái mở/khóa); bảng bậc thưởng "từ N học viên có mặt thì thêm X đ/buổi"; phiếu chi lương liên kết sổ quỹ.
- **Server:** thưởng tính trên số học viên **có mặt** của từng buổi, thưởng chỉ cho HLV chính; đổi bảng bậc thì chỉ áp từ kỳ sau; **khóa kỳ lương** (chỉ Quản trị) chặn sửa công và điểm danh trong kỳ; chi lương từ một quỹ, **quỹ phải đủ số dư**, mỗi lần chi tự sinh phiếu chi; xuất CSV theo tháng cho EzyERP. **Chạy thử song song tháng 1; chính thức từ tháng 2** (quyết định 13).
- **Client:** màn kỳ lương, bảng bậc, nút khóa kỳ, nút chi.
- **Quyền:** Quản trị khóa kỳ; Kế toán chi theo quyền sổ quỹ; HLV không thấy.
- **Test:** thưởng đúng ở mốc biên (N−1, N, N+1); khóa kỳ rồi không sửa được công và điểm danh trong kỳ; chi khi quỹ không đủ bị chặn; trợ giảng không có thưởng.
- **Xong khi:** lương tháng 1 chạy thử cho kết quả đối chiếu được với bảng tay; chính thức từ tháng 2 nếu kết quả khớp.
- **Cần từ Thầy:** bảng thưởng sĩ số (mục 7.1).

#### D1-09a · Phiếu đề nghị thu nội bộ — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc gộp 30/01–03/02 · Phụ thuộc: sau L3-3a
- **Theo quyết định 09/12:** Thu qua service `thuDot` của L3-3a, thêm ô "đề nghị thu quá hạn" vào Hôm nay của L1.

- **Mục đích:** phiếu báo hiện là ảnh PNG gửi tay, không lưu "đề nghị thu" (số tiền, hạn, đã trả chưa). Kế toán không biết đề nghị nào đã được trả. Đây là nền cho D1-08 (khớp theo nội dung chuyển khoản) và D1-09b (link công khai, GĐ5).
- **Học từ:**
  - erpchess `20261026000021_billing.sql` (`invoices`, `invoice_lines`, `record_payment`, `void_invoice`);
  - covuaduongsinh `apps/ops/src/collections/TuitionNotices.ts`, `apps/ops/src/lib/payments/notice-idempotency.ts`;
  - nocoedu `client/pages/edu/hoc-vien-chi-tiet/phieu-bao/`.
- **Dữ liệu:** bảng `eduDeNghiThu`:
  - `ma` `DN-YYYY-NNNNN` unique, cấp bằng cùng bộ đếm an toàn của L3 (mục 4.1);
  - `hocVienId`, `coSoId`, `bangGoiId` null (bảng gói của L3), `dotThu` (đợt thứ mấy của gói);
  - `tenGoi`, `soBuoi` (số buổi của đợt), `donGia`, `giamGia`, `soTien` (tiền của đợt), `tienSach`, `hanNop` null (gói 40, đợt 2: ngày nộp đợt 1 cộng 7 ngày, theo L3);
  - `noiDungCk` unique, dạng `HP <maHV> <maDN>`;
  - `trangThai mo|da_thu|da_huy|het_han`;
  - `goiHocId` null, `thanhToanId` null, `nguoiTaoId`, `createdAt`.

  **Không có token** (token thuộc D1-09b). Bảng vào `BACKUP_TABLES`.

- **Server:**
  - `/deNghiThu/tao`: tính tiền **một đợt thu** theo bảng gói của L3 (tiền sách trừ trước ở đợt 1; gói 40 đợt 1 đúng 3.000.000), hoặc theo quy tắc `/phieuBao/vietQr` khi gói chưa có trong bảng gói. Dùng lại `model.ts` của phiếu báo để không có hai cách tính.
  - `/deNghiThu/danhSach`, `/deNghiThu/huy`.
  - `/deNghiThu/xacNhanDaThu {id, hinhThuc, ngay}`: gọi **service thu đợt của L3** trong một transaction (phiếu thu có số, ghi đợt, tiền sách, buổi vào "chờ cộng" hoặc cộng ngay theo U1, vào sổ quỹ L2). **Không tự gọi `moveBalance(mua_goi)`** và không tạo gói riêng nếu đợt này thuộc gói đã có. Chỉ chạy từ trạng thái `mo`; gọi lại không tạo thêm gì.
  - **Thống nhất nội dung chuyển khoản** bắt đầu bằng `HP <maHV>`. Hiện có ba dạng: `/thanhToan/vietQr` dùng `<ma> G<goiHocId>`, `/phieuBao/vietQr` dùng `HP <ma>`, `hoc-phi.tsx:613` gợi ý `HP <ma> <soBuoi>B`. Ghi quy ước vào edu.md để nocofin dùng chung khi so sánh.
- **Client:** tab "Đề nghị thu" ở `/hoc-phi`; nút "Tạo đề nghị thu" trong dialog phiếu báo; ảnh phiếu báo in mã DN cùng VietQR với nội dung chuẩn.
- **Quyền:** composite `edu.deNghiThu` (view/manage): Quản trị và Kế toán xem tất cả, QLCS xem cơ sở mình. Xác nhận đã thu cần thêm `edu.goiHoc` manage + `edu.thanhToan` manage. HLV không có.
- **Test:** xác nhận hai lần chỉ tạo một phiếu thu và một đợt; đợt 1 cộng buổi sau buổi học thử, đợt 2 vào "chờ cộng" (U1); hủy; phạm vi; tiền sách; migration; sao lưu.
- **Xong khi:** mọi đề nghị có trạng thái; xác nhận tạo đúng 1 phiếu thu, 1 đợt (và 1 dòng sách ở đợt 1); `/trangChu/homNay` đếm được đề nghị quá hạn.
- **Phụ thuộc:** L3 (phiếu thu có số, thu theo đợt, bảng gói). **Gộp khi: sau 31/12 và sau L3** (ghi tiền và buổi).

#### D3-01b · Trợ giảng, đồng dạy, tra cứu giờ dạy — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc gộp 20–21/01 (đi trước L5-1) · Phụ thuộc: sau D3-01a; cần T3 (mức thù lao trợ giảng)
- **Theo quyết định 09/12:** Quyết định 14: trợ giảng có **thù lao riêng mỗi buổi**, lưu ở cột mới `eduHoSoGv.thuLaoTroGiang` (Thầy gửi mức: việc T3); **thưởng sĩ số chỉ cho HLV chính**. PR này đi **trước** L5-1 để lần chạy thử lương tháng 1 đã có sẵn vai chính/trợ giảng và thù lao trợ giảng làm nguồn dữ liệu. Vì là đầu vào của lương nên PR mang nhãn `[sau 31/12]` và chờ Thầy duyệt (không phải `[ngay]`).

- **Dữ liệu:** bảng `eduBuoiHocGiaoVien` (`buoiHocId`, `lopId` và `ngay` chép từ buổi, `userId`, `vaiTro chinh|tro_giang`, `nguon lich|day_thay|nhap_lark`, `nguoiGhiId`; unique (`buoiHocId`, `userId`)). Vào `BACKUP_TABLES` sau `eduBuoiHoc`. Bảng `eduLopGiaoVien` có thời hạn: để sau. **Cột mới `eduHoSoGv.thuLaoTroGiang`** (số nguyên VND, null = chưa đặt): thù lao một buổi của trợ giảng; chỉ Quản trị và Kế toán đọc và sửa, HLV không đọc (không vào `/api/ext` hay MCP).
- **Server:**
  - Composite mới `edu.giangDay`, chỉ dùng với `needs()`; **không** gắn thêm collection vào `edu.buoiHoc` (composite này đang mở qua record API).
  - Trợ giảng dùng cùng scope hẹp với dạy thay.
  - **Mở rộng `/diemDanh/traCuu` chế độ `giaoVien`** để đọc thêm bảng mới và tách số theo vai. Không thêm báo cáo `soBuoiDay`.
  - `/hoSoGv/chiTietBuoiDay` ghi rõ "chỉ để tham khảo" (lương HLV do L5 tính từ công).
  - Ánh xạ "GV phụ trách (nhiều)" của Lark làm sau 01/01.
- **Tích hợp:** L5-1 (đi sau PR này) đọc vai trò từ `eduBuoiHocGiaoVien` để tách chính và trợ giảng, và đọc `thuLaoTroGiang` làm đơn giá trợ giảng; chưa mở `/api/ext` mới.
- **Test:** trợ giảng thấy đúng buổi; tra cứu tách theo vai; QLCS gán ngoài cơ sở thì 404; HLV không đọc được `thuLaoTroGiang`; migration up/down.
- **Xong khi:** tra cứu giờ dạy theo GV khớp danh sách buổi đã điểm danh có vai trò; L5-1 có đủ vai chính/trợ giảng và thù lao trợ giảng để chạy thử tháng 1.
- **Phụ thuộc:** D3-01a. L5-1 phụ thuộc PR này (không còn chiều ngược lại).

#### D1-08a, D1-08b · Đối soát sao kê chuyển khoản với học viên — M + M

- **Kế hoạch:**
  - D1-08a: Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc 04–10/02 (kéo sang đầu tháng 2) · Phụ thuộc: sau L3-3a; cần T4
  - D1-08b: Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc 10–13/02 · Phụ thuộc: sau D1-08a, D1-09a
- **Theo quyết định 09/12:** Quyết định 15: **một** tài khoản nhận học phí; mở rộng nhiều tài khoản chỉ khi Thầy đổi quyết định.

- **Mục đích:** người thu đang xem thông báo ngân hàng rồi gõ tay, dễ sót, trùng hoặc nhầm HV. Sổ quỹ nằm ở NocoEdu (L2) nên đối soát sao kê khớp với học viên đặt ở đây; chỉ bắt đầu code khi Thầy gửi dòng tiêu đề cột của sao kê, một tài khoản (quyết định 15; việc T4).
- **Học từ:** covuaduongsinh `apps/ops/src/collections/BankTransactions.ts`, `apps/ops/src/lib/bank/reconcile-rules.ts`, `apps/ops/src/lib/bank/reconcile.ts`, `apps/ops/src/lib/imports/bank-transactions.ts`.
- **Dữ liệu:** bảng `eduGiaoDichNganHang`:
  - `taiKhoan`: khoá tài khoản nhận, lấy từ env; **không lưu số tài khoản người gửi**;
  - `maThamChieu`, `ngay`, `soTien` > 0;
  - `noiDung` ≤ 500 ký tự, đã che mọi dãy ≥ 9 chữ số;
  - `trangThai chua_khop|da_khop|lech_tien|bo_qua`;
  - `hocVienIdGoiY`; `thanhToanId` unique; `nopSachId` null;
  - `nguoiXuLyId`, `xuLyLuc`, `lyDo`;
  - unique (`taiKhoan`, `maThamChieu`).

  Bảng đứng sau `eduThanhToan` trong `BACKUP_TABLES` và vào danh sách chặn MCP.

- **Server:** `server/edu/sao-ke.ts` (thuần) đọc tiền kiểu VN và ngày `dd/mm/yyyy`, trích mã `HS\d{5}`, `G\d+`, mã DN, che số dài, rồi gợi ý `exact|choose|mismatch|none`.
  - **D1-08a (nhập và danh sách):**
    - `/saoKe/nhap/xemTruoc`: CSV gửi trong JSON, ≤ 512K ký tự, ≤ 5.000 dòng, có ánh xạ cột; không ghi gì.
    - `/saoKe/nhap/xacNhan`: bỏ dòng trùng; ghi một dòng `eduNhapLarkNhatKy` với `nguon='sao_ke'`, chỉ có số đếm.
    - `/saoKe/danhSach`.
  - **D1-08b (khớp và xác nhận):**
    - `/saoKe/xacNhan {giaoDichId, goiHocId, tachSach?}`: gọi service thu đợt của L3 (phiếu thu có số, vào quỹ ngân hàng của L2). Khi tổng khớp thì tách thêm tiền sách, để lần chuyển gồm học phí và tiền sách không rơi vào `lech_tien`.
    - `/saoKe/khopCoSan`.
    - `/saoKe/boQua`, `/saoKe/boKhop`: bắt lý do 5..500 ký tự.
    - Thứ tự khoá cố định: gói rồi giao dịch.
    - Hủy phiếu thu (L3) nhả khớp trong cùng transaction.
- **Client:** trang `/doi-soat-ngan-hang` (`DataTable`, tab theo trạng thái), nhập qua `generic-import-dialog`, xác nhận hàng loạt ≤ 100 dòng loại `exact`.
- **Quyền:** composite `edu.saoKe` (view/import/match): chỉ Quản trị và Kế toán, vì một sao kê chứa giao dịch của mọi cơ sở.
- **Tích hợp:** chỉ nhận CSV. **Không** dùng gói `xlsx` (bản 0.18.5 trên npm có lỗ hổng đã biết). **Không** gọi API ngân hàng, Casso hay SePay.
- **Test:** nhập lại không tạo trùng; hai lần xác nhận đồng thời chỉ một thắng; lệch tiền cần lý do; hủy phiếu nhả khớp; QLCS và HLV nhận 403; tách học phí + sách đúng tổng.
- **Xong khi:** trên một tháng sao kê thật, đo tỉ lệ gợi ý `exact` và thời gian đối soát so với gõ tay, ghi vào biên bản.
- **Phụ thuộc:** L2 (sổ quỹ), L3 (phiếu thu, đợt); D1-09a (mã DN). **Gộp khi: sau 31/12.**

#### D1-04a · Phân bổ FIFO theo lô cho toàn CLB (nền) — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 02–09/01 (dời từ tháng 12) · Phụ thuộc: —
- **Theo quyết định 09/12:** Dời sang tháng 1 để giữ sức cho L2 và L3 (đề xuất sửa sau phản biện).

- **Mục đích:** `loadAllocation` (`server/edu/phan-bo-doc.ts:119`) chỉ tính từng HV một. D1-04b, D1-03b, D1-07 và D4-03a cần tính cho cả CLB. Phản biện tách phần này thành PR nền riêng.
- **Học từ:** dsc-club `dsc-club-sdk/.../domain/DscTuitionAllocation.java`; nocoedu `server/edu/phan-bo-goi.ts`, `server/edu/phan-bo-doc.ts`.
- **Server:**
  - Bản theo lô nhận vào một "reader" (policy, hoặc tập `hocVienId` đã kiểm) và tập id HV.
  - Đọc gói, sổ và điểm danh theo lô (mẫu `rowsForStudents`/`readKnown`), rồi gọi đúng quy tắc của `phan-bo-goi.ts`, không viết lại.
  - `loadAllocation` một HV trở thành trường hợp riêng của bản theo lô.
- **Test:** so chéo trên fixture, kết quả theo lô bằng kết quả từng HV; hiệu năng 2.000 HV, 20 lớp, một năm, dưới ngưỡng các test hiệu năng hiện có.
- **Xong khi:** `/hocVien/hoSo360` và `/goiHoc/chiTiet` dùng chung lõi; test hồi quy của hai route này xanh.

#### D1-11 · Phiếu báo hàng loạt từ tab Cần thu — S–M

- **Kế hoạch:** Cỡ S–M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 09–13/01 (dời từ tháng 12) · Phụ thuộc: —
- **Theo quyết định 09/12:** Dời sang tháng 1 (như D1-04a). Là kênh báo phụ huynh chính tới khi chốt nền tảng: **gửi tay** (quyết định 27).

- **Mục đích:** cuối tháng báo cả lớp trong vài phút. Đây là mục I của `2026-11-19-ke-hoach-phieu-bao-ky-hoc-phi.md`, và edu.md:153 ghi rõ chưa làm. Đây cũng là PR 1 của D4-04 cũ, nên GĐ5 không làm lại.
- **Học từ:** covuaduongsinh `apps/ops/src/collections/TuitionNotices.ts`, `apps/ops/src/lib/payments/notice-idempotency.ts`.
- **Dữ liệu:** không bảng mới; dùng `eduPhieuBao` (chống trùng theo ngày và kỳ).
- **Server:** dùng `/phieuBao/ghi`. Nếu cần thì thêm biến thể hàng loạt (≤ 100 HV) cùng quyền.
- **Client:** chọn nhiều ở tab Cần thu → "in liền nhau" hoặc tải ảnh; chép lời nhắn từng em; đánh dấu "đã báo" hàng loạt. Dùng lại `phieu-bao/model.ts` và `svg.ts`. Nếu muốn tải một tệp zip thì cần thư viện nén MIT, ghim phiên bản và kiểm license; không có thì chỉ làm in liền và tải từng ảnh.
- **Quyền:** như phiếu báo hiện nay (Quản trị, QLCS, Kế toán).
- **Test:** chọn nhiều; không đánh dấu trùng trong cùng ngày và kỳ; HLV không thấy nút.
- **Xong khi:** báo 30 HV mất ≤ 5 phút (đo khi dùng thử); không HV nào bị đánh dấu hai lần.

#### D1-03b · Tỉ lệ tái tục — S–M

- **Kế hoạch:** Cỡ S–M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 12–16/01 (dời từ tháng 12) · Phụ thuộc: sau D1-04a, D1-03a
- **Theo quyết định 09/12:** Dời sang tháng 1 (như D1-04a).

- **Định nghĩa:** tái tục = số gói dùng hết trong kỳ (theo phân bổ theo lô) có gói mua tiếp trong ≤ 30 ngày / số gói dùng hết. Các đợt thu của cùng một gói (U1) là một gói, không phải gói mua tiếp.
- **Server:** thêm loại `taiTuc` vào `REPORTS`, gate `edu.goiHoc` + `edu.soDu` view; chia theo tháng và cơ sở.
- **Quyền:** Quản trị, QLCS, Kế toán. HLV nhận 403.
- **Test:** thuần (gói Lark `chuyen_so_du`, gói đã hủy, biên 30 ngày) và route.
- **Xong khi:** số tái tục 12 tháng gần nhất hiện cạnh tỉ lệ giữ chân, có định nghĩa in trên trang.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/kpi/compute.ts` (`computeRenewalRate`).
- **Phụ thuộc:** D1-04a, D1-03a.

#### D1-04b · Doanh thu ghi nhận theo buổi, học phí thu trước chưa dạy — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 19–23/01 · Phụ thuộc: sau D1-04a, L3-3a

- **Mục đích:** báo cáo `doanhThu` hiện là tiền thu theo tháng × cơ sở; gói 40 buổi thu một lần làm tháng đó phình lên. Hai con số còn thiếu:
  - doanh thu theo buổi đã dạy, chia theo cơ sở, lớp, HLV;
  - tiền đã thu cho các buổi chưa dạy (nghĩa vụ với phụ huynh).

  Không nền tảng nào khác có chỉ số này.

- **Học từ:** covuaduongsinh `apps/ops/src/lib/operations/teaching-stats.ts`, `apps/ops/src/lib/kpi/compute.ts` (`computeCashflowByLocation`); dsc-club `DscBotReports.java` (`revenueByPackage`).
- **Server:** `server/edu/doanh-thu-ghi-nhan.ts` (thuần).
  - **Giá một buổi tính theo từng đợt thu (U1):** phần **học phí** của đợt (không gồm tiền sách; quà và miễn sách không phải tiền thu) chia số buổi của đợt, chia nguyên; phần dư dồn vào các buổi đầu của đợt. Gói chưa có đợt (dữ liệu cũ, trước L3) coi là một đợt duy nhất bằng `thanhTien` toàn gói. Vì thế gói 40 buổi nộp hai đợt có giá buổi khác nhau giữa đợt 1 (3.000.000 / 20) và đợt 2 (2.500.000 / 20). Đọc đợt qua hàm `dotThuCuaGoi` để L3 thêm đợt mà không phải sửa lại.
  - Gói giá 0 (Lark "chưa rõ") gom vào nhóm "chưa rõ giá", chỉ đếm buổi. Dòng `dieu_chinh` dương tính giá 0.
  - **Nghĩa vụ theo từng gói** = max(0, học phí đã thu − giá trị các buổi đã dạy theo FIFO). Tính trên tiền đã thu, không trên giá bán. **Tiền của các đợt "chờ cộng" tính vào nghĩa vụ** (đã thu, chưa dạy).
  - Hai báo cáo mới: `doanhThuGhiNhan {tuThang, denThang, nhom: coSo|lop|hlv}` và `hocPhiChuaDay {ngay}`. `doanhThu` thêm cột "Ghi nhận".
  - Vượt `MAX_REPORT_ROWS` thì trả `EDU_REPORT_TOO_LARGE`.
  - Loại phiếu đã hủy khi L3 đã có (hủy phiếu thu gần nhất).
- **Client:** hai loại báo cáo trong `bao-cao.tsx`; cột chồng Thu/Ghi nhận theo tháng; bảng theo lớp hoặc HLV. Trang ghi rõ: **"không phải căn cứ tính lương HLV (lương do L5 tính từ công)"**.
- **Quyền:** gate `edu.thanhToan`, cần thêm `goiHoc`, `soDu`, `diemDanh`, `buoiHoc` view. Quản trị và Kế toán xem tất cả. QLCS xem cơ sở mình, **không có chiều HLV**. HLV nhận 403.
- **Test:**
  - Thuần: chia nguyên khớp tổng; gói giá 0; điều chỉnh; gói thu thiếu thì nghĩa vụ ≤ đã thu; gói 40 nộp hai đợt (3.000.000 + 2.500.000) ghi nhận đúng tổng 5.500.000; đợt "chờ cộng" tính vào nghĩa vụ.
  - Route: phạm vi, xuất CSV có ghi log.
  - Hiệu năng.
- **Xong khi:**
  - mỗi gói dùng hết có tổng ghi nhận = `thanhTien`;
  - nghĩa vụ không bao giờ vượt số đã thu;
  - Kế toán đối chiếu một tháng thật, ghi kết quả vào biên bản.
- **Phụ thuộc:** D1-04a; dữ liệu đợt thu lấy từ L3-3a (đã gộp trước); D1-04b tự viết test với dữ liệu đợt thu đó, L3-3 không phải giữ test của PR này. **Gộp khi: ngay, sau L3-3a.** Gói nhập từ Lark còn nợ dở coi là một đợt duy nhất (giữ số buổi đã cộng; quyết định 9).

#### D1-07 · Dự báo thu và ngày dự kiến hết buổi — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc gộp 23–25/01 (lên production 26/01, kịp biên bản tháng 1) · Phụ thuộc: sau L1, L3-1, L3-3a, L3-3b

- **Mục đích:** tab Cần thu chỉ biết hôm nay ai còn ≤ 2 buổi. Thầy cần biết 4–12 tuần tới bao nhiêu HV hết gói và dự kiến thu bao nhiêu.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/operations/debt.ts`, `timetable.ts`, `apps/ops/src/collections/Holidays.ts`; dsc-club `DscBotReports.java` (`isLow`).
- **Server:** `server/edu/du-bao-thu.ts` (thuần). **Dùng lại**, không viết cách tính thứ hai:
  - lô-gic sinh buổi của `/buoiHoc/taoTheoLich` (`datesBetween`/`weekdayOf`);
  - quy tắc giá của `/phieuBao/vietQr`: giá của gói gần nhất có giá; gói Lark giá 0 thì không gợi ý tiền;
  - `DEFAULT_PACKAGE` ở `shared/edu-goi-chuan.ts`, hoặc **bảng gói của L3** khi đã có;
  - **ngày nghỉ của L1** (`eduNgayNghi`; PR này đi sau L1) và buổi `hoan`/`huy`;
  - **số buổi gồm cả đợt "chờ cộng"** (U1): học viên còn đợt chờ cộng thì ngày hết buổi tính tới hết đợt đó, và số tiền dự kiến là tiền của **đợt kế tiếp chưa thu**.

  Route và đầu ra:
  - `POST /hocPhi/duBao {soTuan 1..12, coSoId?, lopId?, trang, limit}`.
  - `/soDu/canhBao` trả thêm `ngayHetBuoi`. HLV xem được ngày; số tiền dự kiến chỉ trả cho người có `edu.goiHoc` + `edu.thanhToan` view.

- **Client:** `/hoc-phi?tab=du-bao` có biểu đồ theo tuần và bảng chi tiết liên kết sang Phiếu báo. Tab Cần thu thêm cột "Dự kiến hết buổi". Trang ghi chú "chưa tính ngày nghỉ" khi cơ sở chưa nhập lịch nghỉ.
- **Quyền:** không seed mới.
- **Test:**
  - Thuần: tuần bắt đầu thứ Hai; lớp không lịch thì ra `null`; lớp 2 buổi/tuần; âm buổi là "quá hạn"; buổi đã sinh sẵn; tháng có 5 tuần.
  - Route: HLV thấy ngày, không thấy tiền.
- **Xong khi:** dự báo hiện đúng cho mọi HV đang học trên bản thật; Kế toán đối chiếu tay 20 HV sắp hết buổi, mọi chênh lệch trên 1 buổi đều có giải thích, ghi vào biên bản tháng 1. Độ đúng sau 4 tuần chạy thật (dự báo tuần 1 so với thực tế) ghi vào biên bản tháng 2.
- **Phụ thuộc:** L1 (ngày nghỉ); bảng gói của L3 khi đã có. **Gộp khi: ngay.**

### 6.4 GĐ3 — Tuyển sinh, chăm sóc (tháng 2)

Chuỗi dựa nhau theo thứ tự gộp: D2-00 → D2-01 → D2-06 (một helper đổi trạng thái, lịch sử trạng thái) → L4-1…L4-3 (bảo lưu, nghỉ hẳn, danh sách chờ) → D2-02a → D2-02b → D2-09 → D2-05; D2-02a chỉ mở sau khi L4-1 đã gộp (cửa sổ 21–24/02). Song song, gộp theo ngày ở bảng dưới: D2-03a (cổng tiếp nhận của L6), D2-04a/b, D2-07, D2-08, D2-12, D2-13, D2-10a/b, D2-11, D2-03b. D2-08 mở rộng bot DUO-80 đợt 2, không dựng cơ chế thứ hai. D2-03b và D2-10a (phần đăng ký công khai) mang nhãn `[chờ Thầy]`. Phần còn lại của EDU-14 Phần A (Kanban, Lịch) làm dùng lại trong các PR này, không dựng mới. Biên bản so sánh tháng 2 vào 28/02, chỉ đo PR đã lên production trước ngày đó: D2-02a/b (lên 02/03) không kịp nên chỉ số phễu hẹn → đến → đăng ký chuyển sang biên bản tháng 3.

| #   | PR                                                                     | Cỡ  | Luồng   | Gộp khi       | Mốc                                    | Phụ thuộc                |
| --- | ---------------------------------------------------------------------- | --- | ------- | ------------- | -------------------------------------- | ------------------------ |
| 1   | D2-00 Dọn nền tuyển sinh                                               | S   | Còn lại | `[ngay]`      | 01–03/02                               | —                        |
| 2   | D2-01 Nhật ký tương tác chăm sóc                                       | M   | Còn lại | `[ngay]`      | 03–05/02                               | sau D2-00                |
| 3   | D2-06 Lý do nghỉ, lịch sử trạng thái, win-back                         | M+  | Còn lại | `[sau 31/12]` | 05–09/02                               | sau D2-01                |
| 4   | D2-03a Cổng tiếp nhận đăng ký (gồm L6)                                 | M   | Còn lại | `[ngay]`      | 09–11/02                               | sau D2-01                |
| 5   | D2-03b Trang đăng ký công khai (cờ tắt)                                | S–M | Còn lại | `[chờ Thầy]`  | 11–13/02; mở trang khi Thầy duyệt (T7) | sau D2-03a               |
| 6   | L4-1 Bảo lưu theo số buổi (bản ghi riêng)                              | M   | Tiền    | `[sau 31/12]` | 10–17/02                               | sau D2-06, L3-3a, L3-3b  |
| 7   | D2-04a Hàng đợi chăm sóc "Hôm nay": luật SLA và route                  | M   | Còn lại | `[ngay]`      | 13–15/02                               | sau D2-01                |
| 8   | D2-07 Phản ánh, khiếu nại có SLA                                       | M   | Còn lại | `[ngay]`      | 15–16/02                               | sau D2-01                |
| 9   | D2-08 Luật nhắc cấu hình được                                          | S–M | Còn lại | `[ngay]`      | 16–17/02                               | gộp với bot DUO-80 đợt 2 |
| 10  | L4-2 Nghỉ hẳn có xem trước                                             | S–M | Tiền    | `[sau 31/12]` | 17–19/02                               | sau L4-1                 |
| 11  | D2-04b Hàng đợi chăm sóc "Hôm nay": trang `/cham-soc`                  | M   | Còn lại | `[ngay]`      | 17–19/02                               | sau D2-04a               |
| 12  | D2-12 Hồ sơ phụ huynh 360° và điểm rủi ro                              | M   | Còn lại | `[ngay]`      | 19–21/02                               | sau D2-01, D2-04a, D2-07 |
| 13  | L4-3 Danh sách chờ (`cho_xep_lop`) và xếp lớp                          | M   | Tiền    | `[sau 31/12]` | 19–24/02                               | sau L4-2, D2-03a         |
| 14  | D2-13 KPI chăm sóc 8 tuần                                              | S–M | Còn lại | `[ngay]`      | 20–22/02 (kịp lượt production 23/02)   | sau D2-04a, D2-06, D2-07 |
| 15  | D2-02a Hẹn học thử và chuyển liên hệ thành học viên                    | M–L | Còn lại | `[sau 31/12]` | 21–24/02                               | sau D2-06, L4-1, L1      |
| 16  | D2-11 Nhắc sinh nhật học viên cho nhân viên                            | S   | Còn lại | `[ngay]`      | 22–23/02                               | sau D2-08                |
| 17  | D2-10a Sự kiện: đăng ký có sức chứa, check-in (phần đăng ký công khai) | M   | Còn lại | `[chờ Thầy]`  | 23–25/02                               | sau D2-01, D2-03a        |
| 18  | D2-02b Lịch học thử và báo cáo phễu                                    | M   | Còn lại | `[sau 31/12]` | 24–26/02                               | sau D2-02a               |
| 19  | D2-10b Xuất file TRF cho giải đấu                                      | S   | Còn lại | `[ngay]`      | 25–26/02                               | sau D2-10a               |
| 20  | D2-09 Quy kết nguồn marketing                                          | M   | Còn lại | `[sau 31/12]` | 26–28/02                               | sau D2-02b, D2-03a, L2-2 |
| 21  | D2-05 Gộp trùng phụ huynh                                              | M–L | Còn lại | `[sau 31/12]` | 27–28/02                               | sau D2-01, N-01          |

#### D2-00 · Dọn nền tuyển sinh — S

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 01–03/02 · Phụ thuộc: —

- **Phạm vi:**
  - Gom trạng thái liên hệ đang lặp ở 3 nơi (`LIEN_HE_STATUSES` trong `edu-data.ts:177`, `edu-import-universal.ts:824`, `STATUSES` trong `tuyen-sinh.tsx`) về `shared/edu-lien-he-status.ts`.
  - Kanban `tuyen-sinh.tsx` đang chia cột trên dữ liệu một trang (`usePagedRows`) → đếm theo trạng thái ở máy chủ.
  - Tiêu đề cột và số liệu của Kanban đang viết cứng tiếng Việt → i18n.
- **Test:** 150 liên hệ trải trên nhiều trang vẫn đếm đúng; thêm một trạng thái chỉ cần sửa một tệp.
- **Xong khi:** một nguồn trạng thái duy nhất; Kanban đúng số khi có nhiều trang.

#### D2-01 · Nhật ký tương tác chăm sóc — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 03–05/02 · Phụ thuộc: sau D2-00
- **Theo quyết định 09/12:** Quyết định 18: không thêm vai CSKH; QLCS kiêm; người duyệt có thể là người viết.

- **Mục đích:** `eduLienHe.ghiChu` (500 ký tự) bị ghi đè mỗi lần; phụ huynh đang học không có chỗ ghi chăm sóc. Đây là nền cho hàng đợi, KPI, win-back và đo hài lòng.
- **Học từ:** covuaduongsinh `apps/ops/src/collections/CareInteractions.ts`, `apps/ops/src/lib/crm/interactions.ts`, `apps/crm/src/app/actions/ghiNhanCham.ts`, `apps/ops/src/collections/SurveyResponses.ts`.
- **Dữ liệu:** migration `<ngày>_create_edu_tuong_tac`, bảng `eduTuongTac`:
  - `coSoId` not null (cột cấu trúc để phân phạm vi);
  - `lienHeId`, `phuHuynhId`, `hocVienId` (đều null; bắt buộc có liên hệ hoặc phụ huynh);
  - `kenh goi_dien|zalo|gap_mat|tin_nhan|khac`, `chieu di|den`;
  - `ketQua ket_noi|khong_nghe|hen_goi_lai|tu_choi|khac`;
  - `loai cham_soc|tu_van|khao_sat|nhac_hoc_phi|khac`;
  - `diemHaiLong` 1–5, chỉ khi `loai=khao_sat`;
  - `noiDung` ≤ 1.000 ký tự, `ngay`, `gio`, `henLai`;
  - `nguoiGhiId` do máy chủ đặt;
  - `externalId` null (không bao giờ là chuỗi rỗng).

  Bảng chỉ ghi thêm. Thứ tự sao lưu: sau `eduLienHe`; D2-07 sẽ dời `eduPhanAnh` lên trước bảng này.

- **Server:** `server/routes/edu-tuong-tac.ts`, quy tắc thuần ở `server/edu/tuong-tac.ts`.
  - `POST /tuongTac/ghi`: kiểm đối tượng qua policy của nó (`edu.tuyenSinh`, `edu.phuHuynh`, `edu.hocVien`), ngoài phạm vi trả 404.
  - `coSoId` suy từ liên hệ hoặc HV. Phụ huynh có con ở nhiều cơ sở thì **người ghi chọn** trong các cơ sở thuộc phạm vi của mình, không lấy "con đầu tiên".
  - **Mọi tương tác đi** đổi liên hệ `moi → dang_cham_soc`. Có `henLai` thì cập nhật `ngayNhac` trong cùng transaction.
  - `POST /tuongTac/danhSach {…, trang, limit ≤ 50}`.
  - **Xoá:** `/lienHe/donQuaHan`, nút xoá liên hệ và `/phuHuynh/xoa` phải xoá các dòng `eduTuongTac` liên quan **trước**, trong cùng transaction (ghi chú dữ liệu cá nhân theo cùng hạn 365 ngày). Ghi ngoại lệ này vào edu.md.
  - `describeAudit` che `noiDung`.
- **Client:**
  - `client/pages/edu/tuong-tac/`: `QuickLogDialog` (3 chạm) và `Timeline`.
  - **Dựng thêm Sheet chi tiết liên hệ** ở `tuyen-sinh.tsx` (trang chưa có ngăn kéo).
  - Khối "Lịch sử chăm sóc" ở tab phụ huynh của hồ sơ 360° và ở trang phụ huynh.
  - Nút gọi `tel:` và Zalo (`https://zalo.me/`). Form nhắc "không ghi sức khoẻ, hoàn cảnh gia đình". Chuỗi trong `edu-copy-cham-soc.ts`.
- **Quyền:** composite `edu.chamSoc` (view, record) trên `eduTuongTac`, phạm vi theo `coSoId`. Quản trị: tất cả; QLCS: cơ sở mình; Kế toán: view và record trên tất cả. HLV và `edu_api_doc`: không. Không có vai CSKH riêng; QLCS kiêm (quyết định 18).
- **Tích hợp:** không; thêm `eduTuongTac` vào danh sách chặn MCP (N-02).
- **Test:**
  - `tests/server/edu-tuong-tac.test.ts`:
    - QLCS cơ sở A không đọc, không ghi được cơ sở B (404); HLV nhận 403;
    - `nguoiGhiId` do client gửi bị bỏ qua;
    - `henLai` cập nhật `ngayNhac` cùng transaction; điểm ngoài khảo sát trả 400;
    - **`donQuaHan` chạy được khi liên hệ có tương tác**, trên SQLite và Postgres;
    - MCP không đọc được bảng.
  - Test luật thuần và test client.
- **Xong khi:** ghi một tương tác ≤ 3 chạm; dòng thời gian hiện ở liên hệ, phụ huynh và hồ sơ 360°; N-01 xanh.
- **Phụ thuộc:** D2-00, N-01, N-02.

#### D2-06 · Lý do nghỉ, lịch sử trạng thái, win-back — M+

- **Kế hoạch:** Cỡ M+ · Luồng Còn lại · Gộp khi `[sau 31/12]` · Mốc 05–09/02 · Phụ thuộc: sau D2-01
- **Theo quyết định 09/12:** Quyết định 16: `tam_nghi` chỉ là trạng thái do người chọn, **không** tự thành bảo lưu. Bảo lưu là bản ghi riêng (L4-1). Helper trạng thái ở PR này là đường duy nhất đổi trạng thái, L4 dùng lại.

- **Mục đích:** biết vì sao HV nghỉ và nghỉ từ khi nào; đo tỉ lệ rời bỏ theo lý do; có danh sách "mới nghỉ ≤ 30 ngày" để kéo lại.
- **Học từ:** covuaduongsinh `apps/ops/src/collections/Students.ts`, `apps/ops/src/lib/students/churn.ts`, `apps/ops/src/lib/crm/care-queues.ts` (`winbackBucket`), `apps/ops/src/lib/crm/kpi.ts`, `apps/ops/src/lib/crm/update-student-churn.ts`.
- **Phối hợp:** kiểm nhánh `feat/edu14-trang-thai-hoc-vien` và PR #61 A2 (sửa ô) trước khi làm. Sửa ô trạng thái sang nghỉ phải mở dialog lý do.
- **Dữ liệu:**
  - Bảng `eduHocVienTrangThai`, chỉ ghi thêm, theo mẫu `eduHocVienChuyenNhom`: `hocVienId`, `tuTrangThai`, `denTrangThai`, `lyDo`, `ghiChu` ≤ 500, `ngay`, `nguon giao_dien|nhap|lark|he_thong`, `nguoiThucHienId`.
  - Danh sách lý do ở `shared/edu-ly-do-nghi.ts`, có thêm `khong_dang_ky_sau_hoc_thu`.
  - Ngày nghỉ và ngày quay lại tính từ lịch sử, không thêm cột vào `eduHocVien`.
  - Thứ tự sao lưu: sau `eduHocVienChuyenNhom`.
- **Server:**
  - **Một helper chung** ghi trạng thái kèm dòng lịch sử, trong cùng transaction. Mọi đường đổi trạng thái đều đi qua helper này:
    - `/hocVien/suaO`;
    - `updateOne` (`checkUpdate` trong `sua-ban-ghi.ts`);
    - **`/hocVien/chuyenLop`** (`statusWithClass` đổi `cho_xep_lop → dang_hoc`);
    - **nhập CSV đa năng**, **`import-web.ts`**;
    - **`lark/cap-nhat.ts`** (`nguon=lark`; chỉ gộp sau 31/12, ngoài cửa sổ cấm sửa `lark/*` 16–31/12 (mục 2.2));
    - D2-02 `batDauHoc`.
  - Chuyển sang `tam_nghi` hoặc `da_nghi` qua giao diện bắt buộc có lý do, thiếu thì 400 `EDU_REASON_REQUIRED`.
  - `server/edu/roi-bo.ts` (thuần): nhóm win-back và ghi công quay lại.
  - Hai báo cáo: `roiBo` (tháng × lý do × cơ sở) và `quayLai`. Cấp tín hiệu `win_back` cho D2-04.
- **Client:** dialog đổi trạng thái bắt chọn lý do; hồ sơ 360° có bảng "Lịch sử trạng thái"; hai báo cáo mới.
- **Quyền:** ghi theo `edu.hocVien` manage như hiện nay. Đọc lịch sử qua composite mới `edu.trangThaiHv` view: Quản trị, QLCS (cơ sở mình), Kế toán. **HLV không đọc**, vì lý do "không tiến bộ" liên quan trực tiếp đến HLV. Không đưa vào ext, MCP hay AI.
- **Test:**
  - **Liệt kê đủ các đường đổi trạng thái** (gồm `chuyenLop`, nhập CSV đa năng, cập nhật Lark): mỗi đường để lại đúng một dòng lịch sử.
  - Thiếu lý do trả 400; transaction rollback thì mất cả hai; HLV nhận 403; báo cáo đúng số.
- **Xong khi:** test liệt kê đường xanh; báo cáo rời bỏ chạy trên dữ liệu thật (dữ liệu nhập từ DUO-80 hiện là "không rõ").
- **Phụ thuộc:** D2-01.

#### L4-1 · Bảo lưu theo số buổi (bản ghi riêng) — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc 10–17/02 · Phụ thuộc: sau D2-06, L3-3a, L3-3b

- **Mục đích:** đóng băng `soBuoiConLai` khi phụ huynh xin nghỉ tạm, tối đa **6 tháng tính cho đợt nộp gần nhất** (U4), không bắt buộc gói đóng đủ (nếu còn nợ thì nhắc "nên đóng đủ", nợ giữ nguyên).
- **Nguồn học hỏi:** LOPONE-12 §2.5; dsc-club (bảo lưu); ds-ops.
- **Dữ liệu:** bảng **`eduBaoLuu`** (bản ghi riêng): học viên, ngày bắt đầu, hạn cuối, số buổi đóng băng (gồm cả "chờ cộng"), trạng thái `dang_bao_luu | da_hoc_lai | het_han`, lý do, người làm. **Trạng thái `tam_nghi` của học viên không tự thành bảo lưu** (nhập từ Lark có nhiều em tạm nghỉ, không đóng băng buổi, không có ngày bắt đầu) (quyết định 16).
- **Server:** xem trước rồi xác nhận; tổng thời gian bảo lưu từ đợt nộp gần nhất ≤ 6 tháng (cộng dồn nếu bảo lưu nhiều lần, nộp đợt mới tính lại); không trừ buổi trong thời gian bảo lưu; học lại sau bảo lưu về lớp cũ hoặc lớp khác cùng cơ sở. **Báo trước 14 ngày** cho quản lý cơ sở (một dòng đếm vào `/trangChu/homNay`); **quá hạn mà chưa học lại thì mất buổi** (không hoàn, không có gia hạn) (quyết định 17).
- **Client:** màn bảo lưu có xem trước; nhắc hạn; nút học lại.
- **Quyền:** quản lý cơ sở (cơ sở mình) và Quản trị; HLV không.
- **Test:** bảo lưu khi còn nợ thì nợ giữ nguyên; quá 6 tháng tính từ đợt nộp gần nhất bị chặn; nộp đợt mới thì bảo lưu lại được; số đóng băng gồm buổi chờ cộng; `tam_nghi` không sinh bảo lưu; quá hạn mất buổi đúng một lần; cộng dồn nhiều lần.
- **Xong khi:** một ca bảo lưu thật chạy từ lúc xin tới lúc học lại.

#### L4-2 · Nghỉ hẳn có xem trước — S–M

- **Kế hoạch:** Cỡ S–M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc 17–19/02 · Phụ thuộc: sau L4-1

- **Mục đích:** nghỉ hẳn khi còn buổi chỉ có **hai lựa chọn: chuyển sang bảo lưu hoặc không hoàn**; **không hoàn tiền**, không sinh phiếu chi.
- **Nguồn học hỏi:** LOPONE-12 §2.5, mục 7 #2.
- **Dữ liệu:** dùng `eduBaoLuu` và lịch sử trạng thái của D2-06.
- **Server:** màn nghỉ hẳn có xem trước; nợ còn lại giữ nguyên trong danh sách nợ; muốn quay lại thì đi qua danh sách chờ (L4-3).
- **Client:** hộp thoại nghỉ hẳn, bắt chọn lý do (D2-06).
- **Quyền:** quản lý cơ sở và Quản trị.
- **Test:** nghỉ hẳn không sinh phiếu chi; còn nợ thì nợ giữ nguyên; lựa chọn "bảo lưu" tạo đúng một `eduBaoLuu`.
- **Xong khi:** nghỉ hẳn còn buổi ≤ 3 chạm, hai lựa chọn rõ ràng.

#### L4-3 · Danh sách chờ (`cho_xep_lop`) và xếp lớp — M

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc 19–24/02 · Phụ thuộc: sau L4-2, D2-03a

- **Mục đích:** **"Chờ xếp lớp" chính là danh sách chờ** (quyết định 16): xem theo cơ sở và trình độ, biết nguồn và ngày vào chờ, xếp lớp từ danh sách. **Chưa thu cọc**, nên không nối sổ quỹ.
- **Nguồn học hỏi:** LOPONE-12 §2.5, §2.8.
- **Dữ liệu:** không dựng danh sách riêng; thêm thông tin chờ (nguồn `nhap_tay | lead_chot | quay_lai_sau_nghi`, ngày vào chờ, trình độ và cơ sở mong muốn) vào bảng phụ nhỏ hoặc cột mới, người làm chọn.
- **Server:** màn danh sách chờ; xếp lớp từ danh sách (đổi `cho_xep_lop → dang_hoc` qua helper trạng thái D2-06); nguồn **lead chốt từ NocoCRM** vào danh sách chờ qua cổng tiếp nhận D2-03a (đây là L6, không webhook thứ hai).
- **Client:** trang danh sách chờ có lọc; nút xếp lớp.
- **Quyền:** quản lý cơ sở và Quản trị; D2-03a nhận lead qua khóa riêng.
- **Test:** lead chốt từ NocoCRM vào đúng danh sách chờ; xếp lớp đổi đúng trạng thái và ghi lịch sử; phạm vi theo cơ sở.
- **Xong khi:** lead thật qua cổng tiếp nhận hiện trong danh sách chờ và xếp được vào lớp.

#### D2-03a · Cổng tiếp nhận đăng ký (gồm L6) — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 09–11/02 · Phụ thuộc: sau D2-01
- **Theo quyết định 09/12:** **Đây là cổng của L6** (lead chốt ở NocoCRM → danh sách chờ, L4-3); giữ alias `/edu/crm/lead-sync`, không dựng webhook thứ hai.

- **Mục đích:** webhook hiện tại mỗi lần gọi chèn một dòng, không chống trùng, không kiểm SĐT; thiếu cơ sở thì rơi về cơ sở có id nhỏ nhất; không lưu đồng ý, không lưu UTM. Cần một cửa vào an toàn để mọi form (dsc.edu.vn, landing, NocoCRM) đổ về NocoEdu.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/leads/web-submit.ts` (`clientIpFor`, so sánh thời gian hằng), `apps/ops/src/lib/marketing/attribution.ts`, `apps/ops/src/lib/rate-limit.ts`; dsc-club `WebDscEventService.java` (honeypot `website`, `ipHash`).
- **Dữ liệu:** migration `<ngày>_edu_lien_he_nguon` thêm vào `eduLienHe`:
  - `nguon` (`website|facebook|zalo|gioi_thieu|su_kien|nococrm|khac`; giữ `kenh` cũ);
  - `utmSource`, `utmMedium`, `utmCampaign`, `utmContent`;
  - `trangDich` (chỉ đường dẫn, bỏ query);
  - `dongYLienHeLuc`, `phienBanDieuKhoan`;
  - `khoaTiepNhan` unique (khoá idempotency do nguồn gửi).
- **Server:** `server/routes/edu-tiep-nhan.ts`, `server/edu/tiep-nhan.ts` (thuần).
  - `POST /edu/tiepNhan/dangKy` **chỉ cho máy chủ gọi**:
    - header `x-edu-intake-token` so sánh thời gian hằng; chưa cấu hình thì 403;
    - IP khách lấy từ header **chỉ khi token đúng**;
    - `bodyLimit` 8 KB; honeypot bị điền thì trả 200 mà không ghi;
    - zod: SĐT qua `normalizePhone`, `coSoMa` (không nhận id), đồng ý bắt buộc.
  - Giới hạn tần suất qua helper dùng chung (mục 10): theo IP khách và theo SĐT; vượt thì 429.
  - **Chống trùng:** cùng SĐT, cùng cơ sở, có liên hệ đang mở trong 90 ngày thì không tạo mới, chỉ ghi `eduTuongTac` `chieu=den` và đặt `ngayNhac` = hôm nay. Phản hồi luôn `{ok:true}`.
  - Không xác định được cơ sở thì dùng `EDU_INTAKE_DEFAULT_CO_SO`; không có thì 400.
  - **Alias `/edu/crm/lead-sync`** gọi cùng service, **không bắt đồng ý** (`dongYLienHeLuc` null).
  - `describeAudit` che SĐT; log chỉ có số đếm và mã lý do.
- **Client:**
  - `tuyen-sinh.tsx` hiện nguồn và UTM.
  - Hộp "Tích hợp" hướng dẫn endpoint mới cho **phía máy chủ** web; không bao giờ đặt token trong mã chạy trên trình duyệt, không hiện secret.
  - Chuỗi trong `edu-copy-tuyen-sinh.ts`.
- **Quyền:** endpoint bảo vệ bằng token trong cấu hình triển khai (không để trong repo, không có giá trị mặc định). Xem liên hệ vẫn qua `edu.tuyenSinh` view.
- **Tích hợp:** dsc.edu.vn, landing, NocoCRM gọi bằng token. Gắn form vào dsc.edu.vn là việc của repo EzyPlatform, ngoài phạm vi; ở đây chỉ có hướng dẫn. Không gửi dữ liệu cho Meta hay Google.
- **Phối hợp L6:** L6 của LOPONE-12 (lead chốt → danh sách chờ của L4) dùng chính cổng này và alias `lead-sync`; không dựng webhook thứ hai.
- **Test:** chưa cấu hình 403; token sai 401; honeypot 200 không ghi; thiếu đồng ý hoặc SĐT sai 400; gửi lặp ra 1 liên hệ + 1 tương tác; idempotent theo `khoaTiepNhan`; 429; webhook cũ vẫn chạy; log không có SĐT.
- **Xong khi:** gửi 100 yêu cầu cùng SĐT chỉ tạo 1 liên hệ; vượt ngưỡng nhận 429; alias cũ không hồi quy.
- **Phụ thuộc:** D2-01.

#### D2-02a · Hẹn học thử và chuyển liên hệ thành học viên — M–L

- **Kế hoạch:** Cỡ M–L · Luồng Còn lại · Gộp khi `[sau 31/12]` · Mốc 21–24/02 · Phụ thuộc: sau D2-06, L4-1, L1

- **Mục đích:** phễu tuyển sinh đang đứt: liên hệ sang `da_chot` nhưng không sinh HV, nhân viên phải gõ lại tên và SĐT. Học thử chưa có lịch hẹn gắn liên hệ, chưa có kết quả.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/leads/convert.ts`, `apps/ops/src/app/api/crm/leads/[id]/convert/route.ts`, `apps/ops/src/lib/crm/leads.ts`; erpchess `supabase/migrations/20261026000023_leads_chat.sql` (`schedule_trial`).
- **Dữ liệu:** migration `<ngày>_edu_hoc_thu`.
  - `eduLienHe` thêm: `hocVienId` (khoá idempotent), `phuHuynhId`, `nguoiPhuTrachId`, `lyDoKhongChot`, `chuyenDoiLuc`. Trạng thái `hen_hoc_thu` thêm ở `shared/edu-lien-he-status.ts` (D2-00).
  - Bảng `eduHocThu`: `lienHeId` null, `hocVienId`, `lopId`, `coSoId` (lấy từ lớp), `ngay`, `gio`, `trangThai da_hen|huy`, `ketQua dang_ky|can_nhac|khong_dang_ky`, `nhanXetNgan` ≤ 500, `nguoiTaoId`, `externalId`; unique (`hocVienId`, `ngay`).
  - **Thứ tự sao lưu: sau `eduLienHe`.** `donQuaHan` đặt `eduHocThu.lienHeId` về null.
  - "Đã đến hay vắng" tính khi đọc từ `eduDiemDanh`, không lưu.
- **Server:** `server/routes/edu-hoc-thu.ts`, `server/edu/hoc-thu.ts`.
  - `POST /lienHe/henHocThu`: cần `edu.tuyenSinh` + `edu.hocVien` + `edu.phuHuynh` manage. Phân giải policy trước, rồi một transaction trong mutex `edu:chuyen-doi`:
    - dùng lại HV nếu đã có; nếu chưa thì tạo HV `hoc_thu`, **`levelKey` và `levelOrder` lấy từ `eduLop`** (các cột NOT NULL), `soBuoiConLai = 0`;
    - phụ huynh: dùng lại theo `normalizePhone`, chỉ phụ huynh người gọi đang thấy;
    - ghi `eduDongY` mục đích `hoc_tap`;
    - tạo `eduHocThu` và ghi `eduTuongTac`;
    - mã HS/PH qua `tempCode → codeFromId`.
  - **Sổ điểm danh** (`diem-danh-tab.tsx` dòng 161 chỉ tải `trangThai: 'dang_hoc'`) tải thêm HV `hoc_thu` có `eduHocThu` đúng ngày đó. `/diemDanh/luu` nhận các HV này.
  - `POST /hocVien/batDauHoc` đổi `hoc_thu → dang_hoc` và liên hệ sang `da_chot`, **qua helper trạng thái của D2-06**. Do người bấm, không tự đổi khi bán gói.
- **Client:**
  - Cột Kanban "Hẹn học thử".
  - Form hẹn: tên con, năm sinh, lớp và khung giờ từ `eduLopLich`, ô đồng ý.
  - Thẻ liên hệ có liên kết sang hồ sơ 360° sau khi đã chuyển đổi.
  - Sổ điểm danh có nhãn "Học thử".
- **Quyền:** composite `edu.hocThu` (view, manage, ghiNhanXet). QLCS: cơ sở mình. HLV: view và `ghiNhanXet` cho lớp mình, **không thấy liên hệ và SĐT**. Kế toán: không.
- **Test:**
  - gọi hai lần ra 1 HV + 1 PH; SĐT trùng phụ huynh cùng cơ sở thì dùng lại; phụ huynh chỉ có ở cơ sở khác thì tạo mới và không lộ gì;
  - lớp ngoài phạm vi 404; `eduDongY` được ghi; số dư không đổi;
  - **điểm danh học thử thì thành "đã đến"**;
  - HLV không thấy SĐT; mã tạm ≤ 32 ký tự trên Postgres.
- **Xong khi:** từ liên hệ tới HV có lịch học thử ≤ 1 phút, không gõ lại tên và SĐT; HV học thử có trong sổ điểm danh đúng ngày.
- **Phối hợp L4:** danh sách chờ là học viên `cho_xep_lop` (L4-3, quyết định 16), không có bảng riêng. D2-02a chỉ lo liên hệ đã có lớp để hẹn học thử.
- **Phụ thuộc:** D2-00, D2-01, D2-06, L4-1; L1 (sổ điểm danh, buổi hoãn/hủy). Trẻ học thử không đăng ký: **ẩn tên sau 365 ngày** (quyết định 19), lệnh dọn hồ sơ nằm ở PR này.

#### D2-02b · Lịch học thử và báo cáo phễu — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[sau 31/12]` · Mốc 24–26/02 (lên production 02/03; chỉ số phễu đo ở biên bản tháng 3) · Phụ thuộc: sau D2-02a

- **Server:**
  - `POST /hocThu/danhSach {tuNgay, denNgay, coSoId?, lopId?}`: HLV chỉ thấy lớp mình, không có SĐT.
  - `POST /hocThu/ketQua`: HLV ghi nhận xét, QL ghi kết quả; `khong_dang_ky` đòi lý do.
  - Loại báo cáo `pheuTuyenSinh` (mới → đã liên hệ → hẹn → đến → đăng ký), theo cơ sở, kênh, tháng và lý do không chốt.
  - Cập nhật `findDueAdmissionsByBranch` (`reminders.ts`) cho trạng thái mới.
- **Client:**
  - Trang `/hoc-thu` (nhóm Hằng ngày): lịch theo tuần, tham số `?tuan=&coSo=` trên URL.
  - Dialog bán gói có nút "Chuyển sang Đang học" khi HV đang `hoc_thu`. Tách khỏi D2-02a vì chạm màn học phí.
- **Test:** phễu khớp số đếm tay trên fixture; HLV chỉ thấy lớp mình.
- **Xong khi:** Thầy đọc được tỉ lệ học thử → đăng ký theo cơ sở và kênh.
- **Phụ thuộc:** D2-02a.

#### D2-04a, D2-04b · Hàng đợi chăm sóc "Hôm nay" có SLA — M + M

- **Kế hoạch:**
  - D2-04a (luật thuần `computeCareQueue`, route `/chamSoc/homNay` và `/chamSoc/dem`): Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 13–15/02 · Phụ thuộc: sau D2-01
  - D2-04b (trang `/cham-soc`, thẻ đếm ở trang chủ): Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 17–19/02 · Phụ thuộc: sau D2-04a
- **Cách tách:** bản D2-04 cũ cỡ L gom luật, route và trang (trái C9). D2-04a có test luật và route đứng một mình; D2-04b chỉ thêm giao diện.
- **Theo quyết định 09/12:** Quyết định 18: QLCS kiêm chăm sóc, không thêm vai.

- **Mục đích:** một danh sách ưu tiên cho QLCS biết gọi ai trước, đo được tỉ lệ làm trong SLA. Đây là "tinh hoa" của ds-crm.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/crm/care-queues.ts`, `apps/crm/src/lib/care-sla.ts`, `apps/crm/src/lib/queue-priority.ts`, `apps/crm/src/lib/playbooks.ts`, `apps/ops/src/lib/crm/risk.ts`.
- **Dữ liệu:** không bảng mới. Ngưỡng là hằng export ở `server/edu/cham-soc-queue.ts`. "Để sau" là một tương tác có `henLai`.
- **Server (D2-04a):** `computeCareQueue(input, today)` (thuần). Các tín hiệu:
  - `lead_moi` (SLA 24 giờ);
  - `lead_den_hen`;
  - `hoc_thu_chua_ket_qua` (khi có D2-02);
  - **vắng:** dùng lại logic báo cáo `nghiDai` cùng chuỗi vắng tính bằng `ABSENT_STATUSES`; `vang_co_phep` không phá chuỗi; không tính buổi bảo lưu, nghỉ lễ, buổi hoãn/hủy (L1), và dùng cùng ngưỡng với ô "nghỉ nhiều" của L1 (vắng ≥ 3 buổi trong 30 ngày) từ một helper chung;
  - `hv_moi` (14 ngày đầu);
  - `sap_het_buoi`: `needsCollection`, bỏ nếu đã có phiếu báo hoặc tương tác trong 7 ngày; học viên còn đợt "chờ cộng" (U1) không bị tính là sắp hết;
  - **`goi_sau_nhan_xet`**: 14 ngày sau nhận xét tháng, SLA 72 giờ, từ `eduNhanXetThang`;
  - `win_back` (D2-06);
  - `phan_anh_qua_han` (thêm khi D2-07 xong).

  Mục bị loại khi đã có tương tác `chieu=di` sau ngày tín hiệu.

  Route `POST /chamSoc/homNay` và `/chamSoc/dem`:
  - Mỗi nguồn đọc qua policy của nó, theo id HV mà policy trả về; không đưa danh sách id dài vào policy.
  - Chỉ trả SĐT khi có `edu.phuHuynh` view.
  - Mục tiêu < 0,5 giây với 2.000 HV.

- **Client (D2-04b):** trang `/cham-soc`: thẻ theo điểm ưu tiên, có lý do, thời gian quá hạn, nút gọi, Zalo, "Ghi nhanh" và kịch bản mở lời tĩnh (i18n, không dùng LLM). Trang chủ có thẻ đếm.
- **Quyền:** page và composite `edu.chamSoc` view. Kế toán chỉ thấy mục của nguồn họ đọc được. HLV không có trang này ở đợt này.
- **Test:** luật thuần (từng tín hiệu, loại trừ, cooldown, SLA giờ VN); QLCS A không thấy B; không có quyền phụ huynh thì không có SĐT; 150 lead đến hạn đếm đủ; hiệu năng theo mẫu `edu-kien-thuc-perf`.
- **Xong khi:** tỉ lệ việc làm trong SLA đo được theo tuần (đầu vào cho D2-13 và tiêu chí so sánh); trang mở trong mục tiêu thời gian.
- **Phụ thuộc:** D2-01 (bắt buộc). D2-02, D2-06, D2-07 thêm tín hiệu khi có; D2-04b sau D2-04a.

#### D2-07 · Phản ánh, khiếu nại có SLA — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 15–16/02 · Phụ thuộc: sau D2-01
- **Theo quyết định 09/12:** Quyết định 18: QLCS kiêm xử lý phản ánh.

- **Học từ:** covuaduongsinh `apps/ops/src/collections/Complaints.ts`, `apps/ops/src/lib/crm/complaints.ts`, `apps/ops/src/collections/SurveyResponses.ts`, `apps/ops/src/lib/crm/kpi.ts`.
- **Dữ liệu:**
  - Bảng `eduPhanAnh`: `ma` `PA00001`, `coSoId`, `phuHuynhId`, `hocVienId`, `lopId`, `kenh`, `noiDung` ≤ 2.000, `mucDo`, `trangThai`, `nguyenNhan`, `nguoiPhuTrachId`, `hanXuLy` (máy chủ tính), `cachGiaiQuyet`, `giaiQuyetLuc`, `nangCapLuc`, …
  - `eduTuongTac` thêm `phanAnhId`.
  - **Dời `eduPhanAnh` lên trước `eduTuongTac`** trong `BACKUP_TABLES` ngay trong PR này, kèm test khôi phục trên Postgres.
  - Thêm `eduPhanAnh` vào danh sách chặn MCP.
- **Server:**
  - SLA theo mức độ: 48/72/120/168 giờ.
  - Sang `da_giai_quyet` thì bắt buộc có cách giải quyết; chỉ Quản trị hoặc QL được hạ mức nghiêm trọng.
  - `/phanAnh/thongKe` trả số theo nguyên nhân, tỉ lệ đúng hạn và CSAT.
  - Cấp tín hiệu `phan_anh_qua_han` cho D2-04 và một loại nhắc cho D2-08.
- **Client:** trang `/phan-anh` có huy hiệu quá hạn, chi tiết kèm dòng thời gian, nút "Hỏi hài lòng". Hồ sơ 360° có nhãn "Có phản ánh đang mở".
- **Quyền:** `edu.phanAnh`: Quản trị: tất cả; QLCS: cơ sở mình; Kế toán: chỉ xem. **HLV không có**, vì phản ánh có thể nói về chính HLV.
- **Test:** phạm vi; SLA; thiếu cách giải quyết 400; hạ mức sai quyền 403; khảo sát gắn `phanAnhId`; khôi phục Postgres đúng thứ tự.
- **Xong khi:** mọi phản ánh có hạn; báo cáo tỉ lệ đúng hạn và CSAT chạy; HLV không thấy.
- **Phụ thuộc:** D2-01.

#### D2-08 · Luật nhắc cấu hình được — S–M

- **Kế hoạch:** Cỡ S–M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 16–17/02 · Phụ thuộc: gộp với bot DUO-80 đợt 2

- **Mục đích:** Quản trị tự bật, tắt nhắc và chọn mốc ngày, không cần sửa mã. Phản biện đã thu nhỏ thiết kế:
  - `reminders.ts` **đã** truyền `idempotencyKey` và đã có test chống gửi trùng, nên **không cần** bảng "đã gửi";
  - trang Scheduled tasks của plugin scheduler đã có tạm dừng và tiếp tục.
- **Học từ:** erpchess `supabase/migrations/20261026000022_notifications.sql` (`reminder_rules`); covuaduongsinh `apps/ops/src/lib/crm/notifications.ts`.
- **Dữ liệu:** bảng `eduLuatNhac` (`loai` unique, `batDat`, `mocNgay` 0–30 tối đa 5 mốc, `gioGui`, `nguoiNhan`, người và lúc cập nhật). Loại không có dòng nào thì dùng mặc định trong mã, đúng hành vi hiện tại. Bảng vào `BACKUP_TABLES`.
- **Server:**
  - `NHAC_REGISTRY`: mỗi loại có `timDoiTuong`, `noiDung` (chỉ số đếm hoặc mã) và người nhận (`recipientsForBranch`).
  - Chống trùng bằng `idempotencyKey` `${loai}:${doiTuong}:${moc}:${ngay}`.
  - Lịch giờ cố định qua `defineSchedule`, theo mặc định của người làm.
  - Route `/luatNhac/danhSach`, `/luatNhac/luu`, `/luatNhac/xemTruoc`.
  - Lõi làm trước; mỗi loại nhắc mới (học thử, chăm sóc, phản ánh, sinh nhật) thêm vào khi tính năng nguồn của nó xong.
  - **Gộp với bot báo tin của DUO-80 đợt 2.**
- **Client:** trang `/settings/nhac-viec` (`defineSystemSettingsRoutes`). Chuỗi trong `edu-copy-nhac-viec.ts`.
- **Quyền:** `edu.luatNhac` view/manage, chỉ Quản trị.
- **Test:** không có luật nào thì gửi y như hai nhắc cũ; mốc `[1,0]` gửi đúng hai ngày; chạy lại không trùng; tắt loại thì 0 thông báo; nội dung không có tên hay SĐT.
- **Xong khi:** Quản trị đổi mốc mà không cần deploy; hồi quy nhắc cũ xanh.
- **Phụ thuộc:** không bắt buộc (N-04 nên xong trước).

#### D2-12 · Hồ sơ phụ huynh 360° và điểm rủi ro — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 19–21/02 · Phụ thuộc: sau D2-01, D2-04a, D2-07

- **Học từ:** covuaduongsinh `apps/ops/src/lib/crm/lifecycle.ts` (giai đoạn vòng đời suy từ trạng thái các con, tính khi đọc), `apps/ops/src/lib/crm/risk.ts` (điểm 0–100 kèm lý do).
- **Thiết kế:**
  - Không bảng mới.
  - Điểm rủi ro gồm: vắng, sắp hết buổi, lâu không được chăm sóc, phản ánh đang mở (+20); dùng chung tín hiệu với D2-04.
  - Thêm tab hoặc trang chi tiết phụ huynh.
  - Quyền: `edu.phuHuynh` view + `edu.chamSoc` view; HLV không có.
- **Test:** thuần (từng thành phần điểm, có lý do); phạm vi.
- **Xong khi:** mỗi điểm có lý do hiển thị; QLCS đối chiếu 10 gia đình với cảm nhận thực tế, ghi vào biên bản.
- **Phụ thuộc:** D2-01, D2-04a, D2-07 (gộp sau cả hai; D2-07 cho phần +20).

#### D2-13 · KPI chăm sóc 8 tuần — S–M

- **Kế hoạch:** Cỡ S–M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 20–22/02 (kịp lượt production 23/02) · Phụ thuộc: sau D2-04a, D2-06, D2-07

- **Học từ:** covuaduongsinh `apps/ops/src/lib/crm/kpi.ts`.
- **Thiết kế:**
  - Loại báo cáo trong `/baoCao/xem`, chia theo người làm và theo cơ sở:
    - số tương tác đi, tỉ lệ kết nối;
    - tỉ lệ việc làm trong SLA;
    - CSAT;
    - số win-back được ghi công.
  - Quyền theo `edu.chamSoc` view.
- **Xong khi:** một bảng chung thay cho các mảnh rải ở D2-04, D2-06, D2-07; dùng trực tiếp cho biên bản tháng 2.
- **Phụ thuộc:** D2-01, D2-04, D2-06, D2-07.

#### D2-09 · Quy kết nguồn marketing — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[sau 31/12]` · Mốc 26–28/02 · Phụ thuộc: sau D2-02b, D2-03a, L2-2

- **Học từ:** covuaduongsinh `apps/ops/src/collections/MarketingCampaigns.ts`, `apps/ops/src/lib/marketing/performance.ts`, `link-lead.ts`, `attribution.ts`.
- **Dữ liệu:**
  - Bảng `eduChienDich` (`ma`, `ten`, `utmCampaign` unique chữ thường, `kenh`, `coSoId` null, `batDau`, `ketThuc`, `trangThai`).
  - **Một ô `chiPhiUocTinh`** ghi rõ "ước tính để đo", và **`maPhieuChi`**: chuỗi tham chiếu tới phiếu chi trong sổ quỹ của L2 (không FK). Khi L2 có, chi phí thực của chiến dịch lấy từ phiếu chi đó.
  - **Bỏ bảng chi phí theo kỳ**, vì đó là sổ chi thứ hai, trùng sổ quỹ của L2.
  - `eduLienHe.chienDichId`.
- **Server:**
  - `server/edu/marketing.ts` (thuần): phễu theo cửa sổ ngày; chia cho 0 ra `null`; nhóm "chưa quy kết".
  - `POST /marketing/hieuQua`, `POST /marketing/xuatCsv` (ghi log).
  - D2-03a tự gắn `chienDichId` theo `utmCampaign`, không phân biệt hoa thường.
- **Client:** `/marketing`: bảng chiến dịch, báo cáo hiệu quả (chi phí cho mỗi lead, mỗi học thử, mỗi đăng ký, đều ghi là ước tính), công cụ dựng link có UTM.
- **Quyền:** `edu.marketing`: Quản trị: view, manage; QLCS: view chiến dịch của cơ sở mình hoặc toàn CLB; Kế toán: view.
- **Test:** thuần; QLCS B không thấy lead A; gắn theo UTM; CSV không có tên.
- **Xong khi:** Thầy xem được lead, học thử, đăng ký theo chiến dịch trong 30/90/180 ngày.
- **Phụ thuộc:** D2-02b, D2-03a, L2-2.

#### D2-05 · Gộp trùng phụ huynh — M–L

- **Kế hoạch:** Cỡ M–L · Luồng Còn lại · Gộp khi `[sau 31/12]` · Mốc 27–28/02 · Phụ thuộc: sau D2-01

- **Mục đích:** quy tắc hiện tại ghi "an administrator merges them" nhưng chưa có công cụ. Phụ huynh trùng làm phiếu báo, đồng ý và lịch sử chăm sóc bị chia đôi. Mức cần thiết thấp hơn mô tả ban đầu (import-lark đã ghép theo SĐT, Quản trị tạo phụ huynh cùng SĐT thì dùng lại), nên xếp sau D2-06 và D2-07. **Bỏ việc gộp liên hệ tuyển sinh** vì D2-03a đã chống trùng.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/dedupe/keys.ts`, `refs.ts`, `service.ts`, `scope.ts`, `apps/ops/src/collections/DedupeDecisions.ts`.
- **Dữ liệu:**
  - `eduPhuHuynh` thêm **`gopVaoId` integer có index, không đặt FK** (FK tự trỏ làm hỏng khôi phục trên Postgres) và `gopLuc`.
  - Bảng `eduGopTrung` (sổ gộp hoặc "không trùng", có ảnh chụp chứa SĐT, chỉ Quản trị đọc), vào danh sách chặn MCP.
- **Server:**
  - Danh mục tham chiếu với chiến lược cho từng bảng:
    - `eduHocVienPhuHuynh`: chuyển sang bản giữ, bỏ dòng trùng;
    - `eduDongY`: giữ nguyên dòng (là bằng chứng), tra theo chuỗi `gopVaoId`;
    - `eduTuongTac` và các bảng mới: chuyển sang bản giữ.
  - Route `/gopTrung/danhSach`, `/xemTruoc`, `/gop`, `/khongTrung`. Lệnh gộp chạy trong mutex, một transaction; bản ghi đổi sau khi xem trước thì 409 `EDU_MERGE_STALE`.
  - **Lọc `gopVaoId is null`** ở danh sách, báo cáo và ở import-lark (`ghi.ts` dựng `parentsByPhone`; chỉ gộp sau 31/12, ngoài cửa sổ cấm sửa `lark/*` 16–31/12 (mục 2.2)).
  - **Endpoint ext mới, chỉ đọc**, chỉ trả mã của bản giữ (`/api/ext/phuHuynh` hiện chỉ có danh sách).
- **Quyền:** `edu.gopTrung` (view, merge): chỉ Quản trị. Không mở cho QLCS (quyết định 12).
- **Test:**
  - gộp chuyển đủ liên kết; dòng đồng ý giữ nguyên và tra được qua chuỗi;
  - gộp lần hai bị từ chối; xem trước cũ thì 409;
  - **quét FK thật** (SQLite, Postgres): đỏ khi có FK mới trỏ tới `eduPhuHuynh` chưa khai trong danh mục;
  - lỗi giữa chừng thì không có gì thay đổi; khôi phục bản sao lưu có bia mộ chạy được trên Postgres.
- **Xong khi:** gộp một cặp ≤ 2 phút, có hai bước xác nhận; ext trả mã bản giữ khi hỏi mã cũ.
- **Phụ thuộc:** D2-01, N-01. **Gộp vào `main` sau lượt nhập Lark cuối 31/12.**

#### D2-10a · Sự kiện: đăng ký có sức chứa, check-in — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[chờ Thầy]` · Mốc 23–25/02; gộp khi Thầy duyệt PR (phần đăng ký công khai) · Phụ thuộc: sau D2-01, D2-03a

- **Học từ:**
  - dsc-club `DscRegistrationRules.java`, `WebDscEventService.java`, `DscEventSetting.java`;
  - covuaduongsinh `apps/ops/src/lib/events/registration.ts`, `lead-from-registration.ts`, `apps/ops/src/collections/TournamentRegistrations.ts`.
- **Dữ liệu:**
  - `eduSuKien`.
  - `eduSuKienDangKy` (`coSoId`, `hocVienId`/`lienHeId` null, `hoTenThamGia` chỉ cho khách, `namSinh`, `fideId` null, `soNguoi`, `trangThai xac_nhan|cho_suat|da_den|huy`, `congKhaiTen`, `khoaTrung` unique theo sự kiện).
  - `eduSuKienDangKy` **đứng sau `eduLienHe`** trong `BACKUP_TABLES`; `donQuaHan` đặt `lienHeId` về null.
  - **Lệnh dọn PII của khách** sau sự kiện (mặc định 365 ngày như liên hệ, Thầy xem lại).
- **Server:**
  - `server/edu/su-kien.ts` (thuần): mở/đóng theo hạn và hạn riêng cho khách; xác nhận hay chờ, không tách nhóm; đẩy người chờ lên khi có người hủy.
  - `/suKien/dangKy` chạy dưới mutex `edu:su-kien` và kiểm lại sau khi ghi.
  - Đăng ký từ web đi qua D2-03a với `loai=su_kien`; khách tạo lead `nguon=su_kien`.
  - Danh sách công khai (trang công khai: Thầy duyệt, quyết định 25) chỉ có tên người đã đồng ý. HV lấy theo `eduDongY xep_hang_cong_khai`.
  - Tài chính giải đấu ngoài phạm vi (mục 2.5).
- **Client:** `/su-kien`: danh sách; chi tiết có tab Đăng ký và check-in; in danh sách ký tên A4. Không dựng lịch riêng (PR #61 A8).
- **Quyền:** `edu.suKien` (view, manage, checkIn). HLV: view và check-in sự kiện thuộc cơ sở lớp mình, không thấy SĐT.
- **Test:** hai đăng ký đồng thời vào chỗ cuối ra 1 xác nhận + 1 chờ (chạy cả Postgres); trùng đăng ký; danh sách công khai chỉ có tên đã đồng ý; HLV không thấy SĐT; CSV có log; khôi phục đúng thứ tự.
- **Xong khi:** một sự kiện thật (khai giảng hoặc workshop) chạy trọn từ đăng ký tới check-in trên NocoEdu.
- **Phụ thuộc:** D2-01, D2-03a.

#### D2-10b · Xuất file TRF cho giải đấu — S

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 25–26/02 · Phụ thuộc: sau D2-10a

- **Mục đích:** NocoEdu chỉ **đăng ký sự kiện (D2-10a) và xuất file TRF** cho phần mềm xếp cặp (Swiss-Manager, ds-pair); không bốc thăm vòng tròn, không xếp hạng trong NocoEdu.
- **Nguồn học hỏi:** erpchess `packages/chess-core/src/tournament.ts` (MIT, chỉ học ý tưởng định dạng TRF); covuaduongsinh `apps/pair/README.md`.
- **Dữ liệu:** dùng `eduSuKienDangKy`; `fideId` đã có ở D2-10a.
- **Server:** `server/edu/trf.ts` (thuần) xuất TRF-16 từ danh sách đăng ký đã xác nhận; qua `csvCell`-tương đương cho tệp văn bản và ghi một dòng `eduXuatDuLieuNhatKy`.
- **Client:** nút "Xuất TRF" ở trang sự kiện.
- **Quyền:** như `edu.suKien` (xuất: Quản trị, QLCS).
- **Test:** TRF đúng định dạng trên ca có và không có FIDE ID; chỉ người đã xác nhận; có log xuất.
- **Xong khi:** một sự kiện thật xuất TRF mở được ở phần mềm xếp cặp.
- **Không làm:** bốc thăm vòng tròn Berger, xếp hạng, bốc thăm Thụy Sĩ (bỏ cả `eduGiaiVan`).

#### D2-11 · Nhắc sinh nhật học viên cho nhân viên — S

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 22–23/02 · Phụ thuộc: sau D2-08
- **Theo quyết định 09/12:** Quyết định 22: **chỉ học viên**, không nhắc sinh nhật HLV. Là PR chắc chắn (không còn điều kiện).

- **Mục đích:** Lark có automation sinh nhật; từ 01/01/2027 Lark chỉ còn để đọc nên nhắc này sẽ mất.
- **Thiết kế:**
  - Một loại nhắc trong `NHAC_REGISTRY` (D2-08), chạy 07:00 giờ VN.
  - Chỉ HV `dang_hoc`; sinh 29/02 thì năm không nhuận nhắc vào 28/02.
  - Người nhận qua `recipientsForBranch`. Nội dung: số lượng, tên gọi ngắn, lớp; **không** có năm sinh.
  - Thẻ trang chủ cho người giữ `edu.hocVien` manage.
  - Cập nhật edu.md về đường đọc ngày-tháng sinh (DS-60 hiện chỉ cho đọc qua `/hocVien/ngaySinh`).
- **Học từ:** covuaduongsinh `apps/ops/src/lib/crm/care-queues.ts`, `apps/ops/src/collections/Notifications.ts`.
- **Test:** cửa sổ ngày, 29/02, giao năm; QLCS chỉ nhận cơ sở mình; không có năm sinh; chạy lại không gửi lần hai.
- **Xong khi:** đúng danh sách sinh nhật 7 ngày tới trên fixture; nội dung không có năm sinh.
- **Phụ thuộc:** D2-08.

#### D2-03b · Trang đăng ký công khai (cờ tắt) — S–M

- **Kế hoạch:** Cỡ S–M · Luồng Còn lại · Gộp khi `[chờ Thầy]` · Mốc 11–13/02; gộp khi Thầy duyệt PR, mở trang khi Thầy duyệt trang (T7) · Phụ thuộc: sau D2-03a
- **Theo quyết định 09/12:** Quyết định 25: làm xong ở trạng thái **cờ tắt**, mở khi Thầy duyệt trang (việc T7).

- **Thiết kế:**
  - Trang `/dang-ky` (`auth: optional`, `authz: skip`), bật bằng `EDU_INTAKE_PUBLIC_PAGE`.
  - **Không dùng token.** Chỉ dựa vào honeypot và giới hạn theo IP thật (`Auth.clientAddress` + `trustedProxies`).
  - Không hỏi dữ liệu của trẻ; ô đồng ý kèm phiên bản điều khoản.
  - Captcha (Turnstile) là dịch vụ ngoài, để tuỳ chọn sau.
- **Test:** client (ghim `authz: skip` trong `client-routes.test.ts`); Playwright khổ điện thoại (tuỳ chọn).
- **Phụ thuộc:** D2-03a.

### 6.5 GĐ4 — HLV dùng hằng ngày (tháng 3)

L7 gộp D3-02: một màn "Hôm nay của tôi" trên điện thoại, lưu một lần, có công tháng này từ L5. Còn kỳ nhận xét D3-04a, thư viện bài tập D3-05a/b và in phiếu D3-07. **Bỏ D3-03, D3-04b** (khung giáo án, AI soạn nháp). D3-06 chỉ làm sau khi chốt nền tảng hoặc khi Thầy duyệt trang. Biên bản so sánh tháng 3 vào 31/03.

| #   | PR                                                    | Cỡ  | Luồng   | Gộp khi       | Mốc                                                          | Phụ thuộc        |
| --- | ----------------------------------------------------- | --- | ------- | ------------- | ------------------------------------------------------------ | ---------------- |
| 1   | L7 "Hôm nay của tôi" cho HLV (gồm D3-02)              | M   | Còn lại | `[sau 31/12]` | 02–15/03                                                     | sau L5-2, D3-01a |
| 2   | D3-04a Quy ước kỳ nhận xét và ngữ cảnh đã lọc         | S   | Còn lại | `[ngay]`      | 02–06/03                                                     | sau N-03         |
| 3   | D3-05a Thư viện bài tập cờ: máy chủ                   | M   | Còn lại | `[ngay]`      | 03–12/03                                                     | —                |
| 4   | D3-05b Thư viện bài tập cờ: trình soạn                | M   | Còn lại | `[ngay]`      | 10–20/03                                                     | sau D3-05a       |
| 5   | D3-07 In phiếu bài tập A4                             | S   | Còn lại | `[ngay]`      | 18–24/03                                                     | sau D3-05b       |
| 6   | D3-06 BTVN qua link, chấm trên máy chủ (có điều kiện) | L   | Còn lại | `[chờ Thầy]`  | sau khi chốt nền tảng hoặc khi Thầy duyệt trang (T7); cờ tắt | sau D3-05b       |

#### L7 · "Hôm nay của tôi" cho HLV (gồm D3-02) — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[sau 31/12]` · Mốc 02–15/03 · Phụ thuộc: sau L5-2, D3-01a

- **Mục đích:** trang "Hôm nay của tôi" gọn trên điện thoại cho HLV (lớp hôm nay, điểm danh, công tháng này), **gộp D3-02** thành một màn. Có phần **công tháng này từ L5** nên là PR ghi buổi (`[sau 31/12]`, sau L5-2). Từ 01/01 tới lúc L7 lên, HLV dùng tab Điểm danh hiện có (đã cập nhật bởi L1 và N-03).
- **Phần bổ sung đề nghị cho L7** (LOPONE-12 chưa nêu; Dev L7 quyết):
  - **Lưu một lần:** `POST /buoiHoc/luuTron` gộp điểm danh, nội dung buổi, kỹ năng trong một transaction; tách phần thân của `/diemDanh/luu`, `/buoiHoc/noiDung/luu`, `/buoiHoc/kyNang/luu` thành hàm dùng chung; gọi `lockSessionRule`, `saveAttendanceRow`, `refreshTaughtKnowledge`; số dư chỉ đổi qua `moveBalance`; phân giải mọi policy trước; `Idempotency-Key` là tuỳ chọn.
  - **Soạn nhanh:** `POST /buoiHoc/soanGhi {buoiHocId}` gợi ý `keHoachDay` từ `keHoachBuoiSau` của buổi trước cùng lớp và nhận xét gần nhất của từng học viên (đọc theo id mà policy trả về).
  - **Giao diện:** thẻ từng học viên với nút lớn cho 6 trạng thái, công tắc BTVN, ý thức 0–10, thẻ nhận xét nhanh; thanh "Lưu buổi" dính đáy; bản nháp trong `localStorage` **chỉ lưu tạm điểm danh, không lưu nhận xét** (mặc định đã chốt; bọc try/catch, xoá khi lưu xong); buổi hoãn/hủy và ngày nghỉ (L1) không hiện để điểm danh; Playwright ở 375, 390, 412 px, hai theme.
  - **Test:** `luuTron` cho cùng số dư và nhật ký với ba route cũ; gửi lại không trừ buổi hai lần; học viên ngoài phạm vi thì 404 cả lô.
- **Xong khi (cho biên bản tháng 3):** điểm danh và nhận xét một lớp 12 học viên trên 390 px, đo thời gian và số chạm (tiêu chí 5, Phụ lục A.2) và so với tab Điểm danh hiện tại; không tràn ngang.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/operations/session-entry.ts`, `today-classes.ts`, `quick-attendance.ts`, `apps/ops/src/app/actions/buoiHoc.ts`.

#### D3-04a · Quy ước kỳ nhận xét và ngữ cảnh đã lọc — S

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 02–06/03 · Phụ thuộc: sau N-03

- **Vấn đề:**
  - `PERIOD_PATTERN` (`server/edu/nhan-xet.ts`) chỉ có K1–K9. Với nhịp "mỗi 5 buổi", HV học 2 buổi một tuần cần khoảng 18 kỳ một năm.
  - Khoá kỳ không mang khoảng buổi. `aiGoiY` và `lichSuBuoiHoc` gọi `monthOf()`, hàm này trả `undefined` với kỳ K và CN, nên lấy 20 buổi gần nhất bất kể kỳ.
- **Thiết kế:**
  - Mở rộng tương thích ngược lên K1–K99 (mục 10).
  - Hàm thuần tính khoảng buổi: Kn là các buổi có mặt thứ 5(n−1)+1 đến 5n trong năm; CN là cả năm.
  - Sửa `aiGoiY` và `lichSuBuoiHoc` theo hàm này.
  - Hàm dựng ngữ cảnh ẩn danh: thay họ tên, tên ngắn, biệt danh; lọc số điện thoại khỏi nhận xét buổi do HLV gõ tay.
- **Test:** biên kỳ; kỳ chưa đủ 5 buổi; ngữ cảnh không chứa tên, biệt danh hay SĐT (test chuỗi).
- **Xong khi:** nhận xét K10 trở lên lưu được; lịch sử theo kỳ đúng khoảng buổi.
- **Phụ thuộc:** N-03.

#### D3-05a, D3-05b · Thư viện bài tập cờ: thế cờ FEN, puzzle, bộ bài gắn kỹ năng — M + M

- **Kế hoạch:**
  - D3-05a: Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 03–12/03 · Phụ thuộc: —
  - D3-05b: Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 10–20/03 · Phụ thuộc: sau D3-05a
- **Theo quyết định 09/12:** Bài HLV soạn **riêng** tới khi chia sẻ (mặc định đã chốt).

- **Mục đích:** nền cho phiếu in A4 (D3-07) và BTVN qua link (D3-06). Gắn bài với `eduKyNang` để giao đúng vào lỗ hổng kiến thức; nococoach và erpchess không có ma trận kỹ năng nên không làm được việc này.
- **Học từ:**
  - nococoach `packages/chess-core/src/fen.ts`, `puzzle.ts`, `svg.ts`, `content.ts`, `packages/chess-core/NOTICE`, `client/components/chess/chess-board.tsx`;
  - erpchess `supabase/migrations/20261023000002_assignments_puzzles.sql`;
  - covuaduongsinh `apps/ops/src/collections/Puzzles.ts`, `PuzzleSets.ts`, `PuzzleSetItems.ts`, `apps/ops/src/lib/imports/puzzles-lichess.ts`.
- **D3-05a (máy chủ):**
  - Gói nội bộ `packages/edu-chess` (check, lint, test riêng; không import riêng cho DOM hay Node): `checkFen`, `parseUci`, `replayPuzzle`, `judgeMove` (chấp nhận nước chiếu hết khác lời giải), `renderBoardSvg` (màu in cố định).
  - Bảng `eduBaiTapCo`, `eduBoBaiTap`, `eduBoBaiTapMuc`; chỉ ẩn, không xoá; vào `BACKUP_TABLES`.
  - Route `/baiTapCo/*`, `/boBaiTap/*`: máy chủ kiểm FEN và tính hợp lệ của lời giải.
  - `/kienThuc/loHong` trả thêm số bài có sẵn cho mỗi kỹ năng đang là lỗ hổng.
- **D3-05b (client):**
  - Trang `/bai-tap-co` (nhóm Chuyên môn, `DataTable`, lazy-load).
  - Trình soạn: bàn cờ kéo thả, dán FEN, ghi lời giải bằng cách đi nước; trình soạn bộ bài.
  - Nhập CSV (`xemTruoc`/`xacNhan`, ≤ 3.000 dòng).
  - Nhập theo mã Lichess (`https://lichess.org/api/puzzle/{id}`, dữ liệu CC0, gọi tuần tự, gặp 429 thì dừng; chỉ khi người dùng bấm).
- **Giấy phép** (đã kiểm trên npm 09/12/2026):
  - Được dùng: `chess.js` 1.4.0 (BSD-2-Clause); `react-chessboard` 5.12.1 (MIT; phụ thuộc `@dnd-kit/core` 6.3.1 và `@dnd-kit/modifiers` 9.0.0 đều MIT; peer React 19); bộ quân chessnut (Apache-2.0, kèm NOTICE). Thay thế được bằng `cm-chessboard` 8.x (MIT).
  - **Cấm:** chessground, chessops, stockfish, `@lichess-org/pgn-viewer`, asset lấy từ lila (AGPL). Không đọc mã GPL để chép.
- **Quyền:** trang và composite `edu.baiTapCo` (view, manage), chỉ dùng với `needs()`. View: Quản trị, QLCS, HLV. Manage: như view, nhưng route kiểm chủ sở hữu khi sửa. Bài HLV soạn là **riêng** của HLV tới khi chia sẻ (mặc định đã chốt); route kiểm chủ sở hữu.
- **Test:**
  - `packages/edu-chess/tests`: FEN đúng/sai, replay, chiếu hết khác lời giải, SVG.
  - Route: lời giải sai luật trả 400; HLV không sửa được bài người khác; xem trước CSV không ghi gì.
  - Bước kiểm license của CI giữ nguyên.
- **Xong khi:** HLV tạo một bộ 10 bài gắn kỹ năng ≤ 15 phút; CI license xanh; bundle trang chính không tăng (lazy-load).
- **Phụ thuộc:** không.

#### D3-07 · In phiếu bài tập A4 — S

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 18–24/03 · Phụ thuộc: sau D3-05b

- **Học từ:** nococoach `client/components/print/model.ts`, `print-sheet.tsx`, `client/pages/library/print.tsx`; covuaduongsinh `apps/fen2pdf/src/lib/layout.ts`, `print-model.ts`, `presets.ts`, `board-renderer.ts` (MIT).
- **Thiết kế:**
  - Thư mục `client/pages/edu/bai-tap-co/in-phieu/`.
  - Model thuần: lưới 4/6/9/12 bàn mỗi trang, ghi "Trắng đi" hoặc "Đen đi", dòng để HV ghi lời giải, trang đáp án tuỳ chọn.
  - Bàn vẽ bằng `renderBoardSvg`, màu cố định, `@media print` như `PrintSheet`.
  - Không gọi ds-fen2pdf. Phiếu không có PII nên không ghi nhật ký xuất.
- **Test:** chia trang đúng; thế cờ là thế sau `nuocMoDau`; Playwright chụp khổ A4.
- **Xong khi:** HLV in một phiếu 6 bàn có đáp án từ một bộ bài ≤ 3 chạm.
- **Phụ thuộc:** D3-05a, D3-05b.

#### D3-06 · BTVN qua link, chấm trên máy chủ — L [có điều kiện]

- **Kế hoạch:** Cỡ L · Luồng Còn lại · Gộp khi `[chờ Thầy]` · Mốc sau khi chốt nền tảng hoặc khi Thầy duyệt trang (T7); cờ tắt · Phụ thuộc: sau D3-05b · **có điều kiện**
- **Theo quyết định 09/12:** Có điều kiện: là trang công khai, Thầy duyệt từng trang (quyết định 25) và chỉ làm khi cần; v1 là phiếu giấy D3-07.

- **Lý do chờ:** bảng Phần B của PR #61 ghi ds-lms là "app học của học viên, giữ riêng, dùng dữ liệu NocoEdu qua API". Trong lúc chờ, **v1 = phiếu giấy D3-07 + ô "đã làm BTVN"**.
- **Học từ:**
  - nococoach `server/coach/share-service.ts`, `server/routes/public-shares.ts`, `server/coach/rate-limit.ts`, `database/main/migrations/202611200004_create_share_links.ts`, `client/pages/student/attempt.tsx`;
  - erpchess `20261023000002_assignments_puzzles.sql`;
  - covuaduongsinh `apps/ops/src/lib/operations/puzzle-grading.ts`, `apps/ops/src/collections/PuzzleProgress.ts`.
- **Thiết kế** (đã sửa theo phản biện):
  - Bảng `eduBtvn`, `eduBtvnLink`, `eduBtvnLuotLam`.
  - **Quyền theo mẫu `eduPhieuBao`/`eduBaiKiemTraKyNang`:** đọc theo id `eduBtvn` mà policy trả về; không thêm collection vào `record-access.ts`.
  - **Cột token không vào bản sao lưu** (bỏ `eduBtvnLink` khỏi snapshot; HLV tạo lại link sau khi khôi phục).
  - Giới hạn tần suất qua helper dùng chung (mục 10).
  - Trang công khai `/bt/:token` không trả họ tên HV; không lộ lời giải trước khi HV chọn xem; ghi đủ chuỗi nước thử.
  - Ghi rõ ngoại lệ vào edu.md.
- **Xong khi:** nhảy bước bị từ chối; hai nước gửi cùng lúc chỉ ghi một; link sai, hết hạn hay thu hồi đều ra cùng 404; HLV xem "nước sai phổ biến" của cả lớp.
- **Phụ thuộc:** D3-05a, D3-05b.

### 6.6 GĐ5 — Trải nghiệm phụ huynh (tháng 3–4, chỉ khi còn trước ngày chốt)

**Điều kiện mở cổng cho phụ huynh thật:** sau 01/01/2027; D1-12 không còn nhóm "SĐT dùng chung" chưa rà; Thầy duyệt trang (quyết định 25). **Bỏ khỏi phạm vi, có điều kiện sau khi chốt nền tảng:** D4-09 (Zalo ZNS), D4-10 (OTP), D4-04 (hàng đợi thông báo), D4-11, D4-12 (quyết định 27: gửi tay); D1-09b (link thanh toán công khai). Đóng PR #42.

| #   | PR                                                                 | Cỡ  | Luồng   | Gộp khi       | Mốc                            | Phụ thuộc                 |
| --- | ------------------------------------------------------------------ | --- | ------- | ------------- | ------------------------------ | ------------------------- |
| 1   | D4-02 Phát hành nhận xét tháng                                     | S   | Còn lại | `[ngay]`      | 03/2027 (được làm sớm)         | —                         |
| 2   | D4-03a Tách dựng hồ sơ và phân bổ thành service dùng chung         | M   | Còn lại | `[ngay]`      | 03/2027                        | sau D1-04a                |
| 3   | D4-01a Cổng phụ huynh nền: máy chủ và test                         | M   | Còn lại | `[chờ Thầy]`  | 03–04/2027; cờ tắt             | sau N-01                  |
| 4   | D4-01b Cổng phụ huynh nền: giao diện                               | M   | Còn lại | `[chờ Thầy]`  | 03–04/2027; cờ tắt             | sau D4-01a                |
| 5   | D4-03b Nội dung cổng phụ huynh (không tiền)                        | M   | Còn lại | `[chờ Thầy]`  | 04/2027; cờ tắt                | sau D4-01b, D4-02, D4-03a |
| 6   | D4-07 Đồng ý trực tuyến trong cổng                                 | S–M | Còn lại | `[chờ Thầy]`  | 04/2027                        | sau D4-01b                |
| 7   | D4-05 Yêu cầu gia hạn từ phụ huynh                                 | M   | Còn lại | `[chờ Thầy]`  | 04/2027                        | sau D4-03b                |
| 8   | D4-06 Chứng nhận lên cấp có mã tra cứu                             | M–L | Còn lại | `[chờ Thầy]`  | 04/2027; cờ tắt                | sau D4-07                 |
| 9   | D1-09b Link thanh toán công khai theo phiếu đề nghị (có điều kiện) | M   | Tiền    | `[sau 31/12]` | sau khi chốt nền tảng; cờ tắt  | sau D1-09a, D4-01a        |
| 10  | D4-09 Kênh Zalo ZNS (có điều kiện)                                 | M   | Còn lại | `[ngay]`      | sau khi chốt nền tảng và có OA | —                         |
| 11  | D4-10 OTP qua plugin verification (có điều kiện)                   | S–M | Còn lại | `[ngay]`      | sau khi chốt nền tảng          | sau D4-01a, D4-09, D1-12  |
| 12  | D4-04 Hàng đợi thông báo phụ huynh có duyệt (có điều kiện)         | M–L | Còn lại | `[ngay]`      | sau khi chốt nền tảng          | sau D4-03a, D4-09, D2-01  |
| 13  | D4-11 Tự tạo dòng chờ gửi khi sắp hết buổi (có điều kiện)          | S   | Còn lại | `[ngay]`      | sau khi chốt nền tảng          | sau D4-04, D2-08          |
| 14  | D4-12 Dọn lịch sử gửi tin và dữ liệu đăng nhập (có điều kiện)      | S   | Còn lại | `[ngay]`      | sau khi chốt nền tảng          | sau D4-01a, D4-04         |

#### D4-02 · Phát hành nhận xét tháng — S

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 03/2027 (được làm sớm) · Phụ thuộc: —
- **Theo quyết định 09/12:** Quyết định 18: không có vai HLV trưởng; QLCS phát hành. Cần Thầy xác nhận HLV có thật sự viết nhận xét tháng (việc T6).

- **Mục đích:** phụ huynh chỉ thấy bản đã duyệt. Đây là điều kiện để cổng không lộ bản nháp (lỗi có ở PR #42).
- **Học từ:** covuaduongsinh `apps/ops/src/lib/progress-reports/publish.ts`, `apps/ops/src/collections/ProgressReports.ts`, `apps/ops/src/components/admin/progress-reports/PublishQueueClient.tsx`; dsc-club `docs/API.md` mục 2.
- **Dữ liệu:** `eduNhanXetThang` thêm `phatHanhLuc`, `nguoiPhatHanhId`; trạng thái `nhap|da_phat_hanh`; index (`trangThai`, `thang`). Hai cột cho phép null, nên không bắt buộc nâng phiên bản sao lưu (chỉ cập nhật dòng round-trip).
- **Server:**
  - `/nhanXet/choPhatHanh`.
  - `/nhanXet/phatHanh {ids ≤ 200, xacNhan: true}`, idempotent.
  - `/nhanXet/thuHoiPhatHanh`.
  - `/nhanXet/luu` từ chối sửa bản đã phát hành (400 `EDU_COMMENT_PUBLISHED`).
  - **Bỏ `trangThai` khỏi field grant của `edu.nhanXet write`**, để chỉ action `publish` đổi được trạng thái.
- **Client:** tab "Chờ phát hành" ở `/nhan-xet`, chọn nhiều, hộp xác nhận; nhãn trạng thái ở hồ sơ 360°.
- **Quyền:** action `publish`: Quản trị, QLCS (cơ sở mình). HLV: không (không có vai HLV trưởng; quyết định 18).
- **Ghi chú rủi ro (đã sửa):** import-lark ghi khoảng 16 bảng nhưng **không** ghi `eduNhanXetThang`. Unique (`hocVienId`, `thang`, `hlvId`) cho phép nhiều bản mỗi tháng: cổng hiện mọi bản đã phát hành của tháng.
- **Test:** HLV phát hành nhận 403, kể cả qua `updateOne`; QLCS phát hành lớp cơ sở khác thì id rơi vào `khongThay`; thiếu xác nhận 400; sửa sau phát hành 400, thu hồi xong thì sửa được.
- **Xong khi:** QLCS phát hành cả lớp ≤ 3 chạm.
- **Phụ thuộc:** không. Giá trị phụ thuộc việc HLV có viết nhận xét tháng không (việc T6).

#### D4-03a · Tách dựng hồ sơ và phân bổ thành service dùng chung — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc 03/2027 · Phụ thuộc: sau D1-04a

- **Mục đích:** phiên phụ huynh không có policy, mà `loadAllocation` bắt buộc nhận `packagePolicy` và `ledgerPolicy`, còn `/hocVien/hoSo360` (692 dòng) dựng hồ sơ hoàn toàn qua policy nhân viên. edu.md cấm viết cách tính kỳ thứ hai.
- **Thiết kế:**
  - Tách dựng hồ sơ và phân bổ thành service nhận "reader" (dùng lại D1-04a).
  - Chuyển kiểu `Profile`/`Term`/`SessionRow` và `buildNotice` sang `shared/edu-phieu-bao.ts`; client import lại.
- **Test:** đầu ra `/hocVien/hoSo360` không đổi (so chụp); `tests/client/edu-phieu-bao.test.ts` vẫn xanh; so chéo service với route.
- **Xong khi:** không còn cách tính kỳ nào nằm ở client hay ở route cổng.
- **Phụ thuộc:** D1-04a.

#### D4-01a, D4-01b · Cổng phụ huynh nền: link riêng, phiên phụ huynh, cách ly giữa các gia đình — M + M

- **Kế hoạch:**
  - D4-01a: Cỡ M · Luồng Còn lại · Gộp khi `[chờ Thầy]` · Mốc 03–04/2027; cờ tắt · Phụ thuộc: sau N-01
  - D4-01b: Cỡ M · Luồng Còn lại · Gộp khi `[chờ Thầy]` · Mốc 03–04/2027; cờ tắt · Phụ thuộc: sau D4-01a
- **Theo quyết định 09/12:** Quyết định 25 và 29: đóng PR #42; cổng **mở sau 01/01, Thầy duyệt**, sau khi D1-12 rà xong SĐT dùng chung. Đăng nhập chỉ bằng link riêng (OTP D4-10 ra khỏi phạm vi, quyết định 27).

- **Học từ:**
  - nocoedu PR #42, nhánh `claude/keen-wozniak-sajmjv` (chỉ để tham khảo thiết kế);
  - covuaduongsinh `apps/ops/src/access/parents.ts`, `apps/ops/src/lib/parent-portal.ts`, `apps/ops/tests/int/parent-isolation-attack.int.spec.ts`;
  - dsc-club `WebDscPortalService.java` (`requireChild`);
  - nococoach `server/routes/public-shares.ts`.
- **Dữ liệu:** migration mới (không dùng lại tên migration hay bảng của PR #42).
  - `eduLinkPhuHuynh`: token băm, hạn 90 ngày, thu hồi, số lần mở.
  - `eduPhienPhuHuynh`: hạn 30 ngày, nguồn `link|otp`. **Mô hình phiên phải hỗ trợ nhiều phụ huynh** (một tập `phuHuynhId`, hoặc khoá SĐT rồi tính lại ở mỗi request) để D4-10 dùng được.
  - Cả hai **không vào `BACKUP_TABLES`** (có trong danh sách loại trừ N-01).
- **Server (D4-01a):**
  - `server/edu/gia-dinh.ts` là **nguồn duy nhất** của tập con mà phiên được xem; liên kết được kiểm lại ở mỗi request.
  - `requireChild` trả 404 y như HV không tồn tại.
  - Route nhân viên `/congPhuHuynh/taoLink` (link mới thu hồi link cũ; token chỉ hiện một lần), `/thuHoi`, `/danhSach`, có `describeAudit` che token.
  - Route công khai `/congPhuHuynh/moLink` (token trong body), `/dangXuat`, `/tongQuan`.
  - **Cookie** HttpOnly, Secure, SameSite=Strict, **path tính theo base path lúc chạy**, không viết cứng.
  - IP qua `Auth.clientAddress` + `trustedProxies`; bộ đếm qua helper dùng chung trên cache.
  - Cập nhật `record-access.ts` cho `eduLinkPhuHuynh` (theo `phuHuynhId`).
  - **`/phuHuynh/xoa`** xoá link và phiên, hoặc từ chối khi còn tham chiếu.
  - Lịch dọn link và phiên hết hạn.
- **Client (D4-01b):**
  - Route `/ph` (`auth: optional`, `authz: skip`, ngoài shell). Token đọc từ `#fragment` rồi xoá bằng `history.replaceState`. Ưu tiên điện thoại.
  - Phía nhân viên: nút "Link cổng phụ huynh" ở tab phụ huynh của hồ sơ 360° và trang phụ huynh; sao chép lời nhắn Zalo qua `copyText()`.
  - Thêm `/ph` vào `client-routes.test.ts`.
- **Quyền:** `edu.congPhuHuynh` (view, manage): Quản trị: tất cả; QLCS: cơ sở mình; Kế toán: view. HLV: không. Phụ huynh không phải user: quyền nằm ở phiên.
- **Test:**
  - Bộ tấn công cách ly theo tinh thần 22 kịch bản của covuaduongsinh:
    - phiên A đổi id sang con B thì 404 ở mọi route;
    - gỡ liên kết là mất quyền ngay;
    - token sai, hết hạn hay thu hồi ra cùng 404 và cùng thân lỗi.
  - 429; cờ cookie; quét JSON không có `ngaySinh`, `soDienThoai`, `ghiChuHlv`.
  - Hai bảng không nằm trong `BACKUP_TABLES`.
  - Playwright 375 px, hai theme.
- **Xong khi:** bộ test cách ly xanh trên SQLite và Postgres; QLCS tạo và gửi link ≤ 3 chạm.
- **Phụ thuộc:** N-01. Đóng PR #42 (quyết định 29).

#### D4-03b · Nội dung cổng phụ huynh (không tiền) — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[chờ Thầy]` · Mốc 04/2027; cờ tắt · Phụ thuộc: sau D4-01b, D4-02, D4-03a
- **Theo quyết định 09/12:** Quyết định 26: **không hiện tiền** (không số tiền còn nợ, không VietQR); hiện số buổi, lịch, nhận xét tháng đã duyệt.

- **Học từ:** covuaduongsinh `apps/web/src/app/[locale]/cong-phu-huynh/tien-do/[studentId]/page.tsx`, `apps/ops/src/lib/parent-portal.ts`, `parent-session-balance.ts`; dsc-club `docs/API.md` mục 2.
- **Server:** `POST /congPhuHuynh/hocVien {hocVienId}` qua `requireChild`, trả các khối **trong phạm vi quyết định 26 (số buổi, lịch, nhận xét tháng đã duyệt)**:
  - **hồ sơ:** tên gọi ngắn (không trả `hoTen`), lớp và lịch;
  - **số buổi:** kỳ hiện tại qua service D4-03a, **không có số tiền**; số buổi hiện hai số "đang học" và "chờ cộng" (U1);
  - **buổi gần đây:** 20 buổi; bỏ `keHoachDay`, `keHoachBuoiSau` và buổi đã hủy. **Điểm ý thức và nhận xét từng buổi không hiện** (quyết định 26);
  - **nhận xét tháng:** chỉ bản `da_phat_hanh`, mọi bản của tháng;
  - **lịch học sắp tới và buổi bị hủy hoặc dời**, từ `eduBuoiHoc`, `eduNgayNghi` và `eduLopLich` (PR này đi sau L1);
  - **Cần Thầy xác nhận thêm (việc T7), chưa làm nếu chưa có xác nhận:** % kỹ năng đã học của cấp hiện tại và lộ trình 6 cấp, kết quả kiểm tra (chỉ bài `da_chot`), lịch sử lên cấp kèm chứng nhận (D4-06). Các khối này ngoài danh sách quyết định 26.
- **Không có VietQR và không có số tiền trên cổng** (quyết định 26).
- **Client:** `/ph/hoc-vien/:id` gồm các khối Số buổi, Điểm danh gần đây, Nhận xét, Lịch sắp tới; khối Lộ trình và Kiểm tra & lên cấp chỉ thêm khi Thầy xác nhận (T7).
- **Test:** mỗi khối có một test đổi id; nhận xét `nhap` không được trả; quét JSON không có `keHoachDay`, `ghiChuHlv`, `ngaySinh`, `soTien`, `soDienThoai`; số liệu kỳ khớp `hoSo360` (so chéo).
- **Xong khi:** phụ huynh xem số buổi còn ≤ 3 chạm từ link (tiêu chí 5); 3–5 phụ huynh thử thật xác nhận đọc hiểu được.
- **Phụ thuộc:** D4-01a, D4-01b, D4-02, D4-03a.

#### D4-07 · Đồng ý trực tuyến trong cổng — S–M

- **Kế hoạch:** Cỡ S–M · Luồng Còn lại · Gộp khi `[chờ Thầy]` · Mốc 04/2027 · Phụ thuộc: sau D4-01b

- **Học từ:** covuaduongsinh `apps/ops/src/lib/promotions/mask-name.ts`; dsc-club `DscEventRegistration.java` (`publicNameConsent`); nocoedu `/dongY/ghiNhan`, `/dongY/rutLai`.
- **Thiết kế:**
  - Văn bản điều khoản có phiên bản đặt trong `server/edu/dieu-khoan.ts`; **chỉ bản tiếng Việt có giá trị pháp lý**, en/zh là bản dịch.
  - Kênh mới `cong_ph_link` (`cong_ph_otp` chỉ thêm nếu D4-10 được làm sau khi chốt nền tảng); người ghi nhận `ph:<id>`.
  - **Có bước "con đã đồng ý" (`treDongY`) cho trẻ từ 7 tuổi**, theo Nghị định 13/2023.
  - **`/dongY/ghiNhan` của nhân viên cũng kiểm `phienBanDieuKhoan`** theo cùng tệp.
  - Không có đồng ý `cong_khai_ten`: chứng nhận chỉ ghi tên viết tắt (quyết định 28), nên PR này không cần nhánh OTP.
  - Helper `dongYHieuLuc(hocVienId, mucDich)` dùng cho D4-06, báo cáo `thieuDongY` và mọi chỗ công khai.
- **Test:** phụ huynh A ghi cho con B ra 404; phiên bản cũ 400; rút lại không xoá dòng; chuỗi đồng ý → rút → đồng ý đúng trạng thái; `thieuDongY` giảm.
- **Xong khi:** đồng ý qua cổng xuất hiện trong hồ sơ 360° với kênh, thời điểm, phiên bản.
- **Phụ thuộc:** D4-01a, D4-01b.

#### D4-05 · Yêu cầu gia hạn từ phụ huynh — M

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[chờ Thầy]` · Mốc 04/2027 · Phụ thuộc: sau D4-03b

- **Học từ:** covuaduongsinh `apps/ops/src/lib/renewals/submit.ts`, `process.ts`, `apps/ops/src/collections/RenewalRequests.ts`, `apps/ops/src/access/parents.ts`, `apps/ops/src/components/parent-portal/RenewalRequestButton.tsx`.
- **Thiết kế:**
  - Bảng `eduYeuCauGiaHan`, vào `BACKUP_TABLES`.
  - Route cổng `/congPhuHuynh/giaHan`: điều kiện "đến hạn" dùng `needsCollection` và `balanceBand`, không viết ngưỡng mới. Đang có yêu cầu mở thì 409. Kiểm và ghi trong mutex.
  - Route nhân viên `/giaHan/xuLy`: duyệt chỉ là ghi nhận, **không tạo gói hay thanh toán**. Gói và đợt thu vẫn tạo qua màn thu học phí của L3.
  - Thêm `record-access` (`coSoId`), `describeAudit`; `/phuHuynh/xoa` từ chối khi còn yêu cầu.
  - Thông báo trong app cho nhân viên chỉ có mã HS và tên gọi.
- **Quyền:** `edu.giaHan` (view, process): Quản trị, QLCS (cơ sở mình), Kế toán.
- **Test:** đổi id ra 404; chưa đến hạn 400; gửi hai lần (kể cả đồng thời) ra 409; chốt yêu cầu không đổi số dư, không thêm gói hay thanh toán.
- **Xong khi:** mọi yêu cầu có người xử lý trong hàng của cơ sở; không yêu cầu nào bị trùng.
- **Phụ thuộc:** D4-01a, D4-03b.

#### D4-06 · Chứng nhận lên cấp có mã tra cứu — M–L

- **Kế hoạch:** Cỡ M–L · Luồng Còn lại · Gộp khi `[chờ Thầy]` · Mốc 04/2027; cờ tắt · Phụ thuộc: sau D4-07
- **Theo quyết định 09/12:** Quyết định 28: tên viết tắt, Thầy ký; mã tra cứu qua `dsc.edu.vn/xac-thuc`.

- **Học từ:**
  - covuaduongsinh `apps/ops/src/collections/Certificates.ts`, `apps/ops/src/lib/promotions/certificate-code.ts`, `mask-name.ts`, `apps/ops/src/app/api/certificates/verify/route.ts`, `apps/ops/src/app/(payload)/admin/in-chung-nhan/[ma]/page.tsx`;
  - erpchess `supabase/migrations/20261025000020_certificates.sql`, `apps/site/src/lib/verify.ts`, `apps/site/src/app/verify/[code]/page.tsx`.
- **Thiết kế** (đã sửa theo phản biện):
  - **Không cấp tự động khi HLV bấm lên cấp.** HLV tự xác nhận lên cấp, không bắt buộc bài `len_cap`, có thể ghi lùi ngày. Cấp bằng bước rõ ràng `/chungNhan/cap` do QLCS hoặc Quản trị làm, tuỳ chọn yêu cầu bài `len_cap` đã chốt và đạt. Danh sách "chờ cấp" hiện các lần lên cấp chưa có chứng nhận.
  - Bảng `eduChungNhan` không chụp lại tên HV; vào `BACKUP_TABLES` sau `eduHocVienLenCap`; có `record-access`.
  - Mã sinh bằng `crypto.randomInt` cho từng ký tự, bảng chữ bỏ 0/O/1/I/L.
  - Tra cứu công khai `/chungNhan/traCuu`: giới hạn tần suất, mã sai định dạng hay không tồn tại đều ra cùng 404. **Tên viết tắt, Thầy ký** (quyết định 28); không có nhánh tên đầy đủ.
  - **URL trong QR đọc từ cấu hình**, trỏ `dsc.edu.vn/xac-thuc` chuyển hướng (quyết định 28), để mã đã in vẫn tra được nếu cuối cùng không chốt NocoEdu.
  - Thư viện QR **giấy phép MIT**, ghim phiên bản, qua bước chặn license.
  - Thêm `/xac-thuc` vào `client-routes.test.ts`.
- **Quyền:** `edu.chungNhan` (view, manage, revoke): chỉ Quản trị thu hồi; HLV chỉ xem.
- **Test:** mã đúng bảng chữ; cấp đúng một lần (unique theo lần lên cấp); tra cứu sai và không có ra cùng 404; thu hồi hiện `da_thu_hoi`; luôn viết tắt; 429.
- **Xong khi:** in một chứng nhận A4, quét QR trên điện thoại ra đúng trang tra cứu.
- **Phụ thuộc:** D4-07 (mềm); việc T8.

#### D1-09b · Link thanh toán công khai theo phiếu đề nghị — M [có điều kiện]

- **Kế hoạch:** Cỡ M · Luồng Tiền · Gộp khi `[sau 31/12]` · Mốc sau khi chốt nền tảng; cờ tắt · Phụ thuộc: sau D1-09a, D4-01a · **có điều kiện**
- **Theo quyết định 09/12:** Có điều kiện: trang công khai có số tiền, cổng phụ huynh không hiện tiền (quyết định 26) nên đây là trang riêng, Thầy duyệt (quyết định 25).

- **Học từ:** erpchess `apps/site/src/app/pay/[token]/page.tsx` (noindex), `apps/site/src/lib/pay.ts`.
- **Thiết kế:**
  - `eduDeNghiThu` thêm `tokenHash`, `hetHanLuc` (30 ngày). Tạo lại link thì link cũ hết hiệu lực.
  - `GET /thanhToanCongKhai/:token` chỉ trả: tên CLB, mã HV, chữ cái đầu của tên, tên gói, số buổi, số tiền, hạn, trạng thái, tài khoản nhận và QR.
  - Trang `/tt/:token`, khổ 390 px.
- **Gợi ý:** nếu cổng phụ huynh (D4-01, D4-03) đã chạy, Thầy có thể chọn chỉ hiện đề nghị thu như một khối trong cổng, không cần link riêng.
- **Test:** khẳng định không có SĐT, họ tên đầy đủ, ngày sinh; hết hạn; đã hủy; giới hạn tần suất.
- **Phụ thuộc:** D1-09a, D4-01a.

#### D4-09 · Kênh Zalo ZNS — M [có điều kiện]

- **Kế hoạch:** Cỡ M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc sau khi chốt nền tảng và có OA · Phụ thuộc: — · **có điều kiện**
- **Theo quyết định 09/12:** **Ra khỏi phạm vi** (quyết định 27: gửi tin tay); giữ thiết kế để dùng lại nếu sau khi chốt nền tảng giao Zalo OA cho NocoEdu.

- **Học từ:**
  - covuaduongsinh `apps/ops/src/lib/notifications/zalo-provider.ts`, `apps/ops/src/lib/notifications/token.ts`, `apps/ops/src/lib/otp/zalo-provider.ts`;
  - Skill của plugin: `@nocobase/app-plugin-notification` (`references/channel-and-provider-extensions.md`), notification-providers (`references/sms.md`).
- **Thiết kế:**
  - Đăng ký dịch vụ `zalo-zns` qua `smsProviderRegistryToken.register({service, validate, summarize, create: {send({phone, templateId, params})}})`. Có sẵn phân loại lỗi `SMS_*`, settings chỉ hiện "đã đặt hay chưa", và tích hợp thẳng với plugin verification (D4-10).
  - Bảng refresh token mã hoá qua `server/config/secrets.ts`, không vào `BACKUP_TABLES`.
  - Lỗi token thì làm mới và thử lại đúng 1 lần. Không log SĐT hay token.
  - Chưa có OA thì có thể đăng ký SMS brandname Việt Nam theo cùng cơ chế.
- **Ràng buộc:** chỉ **một** app giữ OA. covuaduongsinh đã dùng OA; nocofin định nhắc phụ huynh qua Zalo/SMS. Hai app cùng làm mới token sẽ làm hỏng nhau.
- **Test:** fetch giả lập; làm mới đúng 1 lần; hai lần làm mới đồng thời không giẫm nhau; log sạch; thiếu biến môi trường thì từ chối lúc khởi động.
- **Phụ thuộc:** không (D4-04 tự động và D4-10 phụ thuộc vào D4-09).

#### D4-10 · OTP qua plugin verification — S–M [có điều kiện]

- **Kế hoạch:** Cỡ S–M · Luồng Còn lại · Gộp khi `[ngay]` · Mốc sau khi chốt nền tảng · Phụ thuộc: sau D4-01a, D4-09, D1-12 · **có điều kiện**
- **Theo quyết định 09/12:** **Ra khỏi phạm vi** (quyết định 27); giữ thiết kế để dùng lại sau khi chốt nền tảng.

- **Học từ:** covuaduongsinh `apps/ops/src/app/actions/parentAuth.ts`, `apps/ops/src/lib/otp/codes.ts`, `apps/ops/src/lib/otp/provider.ts`; dsc-club `docs/API.md` mục 1.
- **Thiết kế:** **dùng `@nocobase/app-plugin-verification@0.1.0-beta.1`**. Gói đã có trong devDependencies nhưng chưa đăng ký trong `server/plugins.ts`.
  - Đăng ký sau authentication, notification và notification-providers; chạy migration của plugin; cần keyring secrets ổn định.
  - Scene `congPhuHuynh`: audience `public`; `shouldDeliver` tra phụ huynh có liên kết HV (target không hợp lệ vẫn nhận cùng phản hồi); target dạng `+84…`.
  - `/congPhuHuynh/otp/xacNhan` gọi `verification.verify()` rồi tạo phiên gắn **mọi** phụ huynh cùng SĐT.
  - **Không** tự viết bảng OTP hay bảng giới hạn.
- **Điều kiện trước khi bật:** báo cáo "SĐT dùng chung" của D1-12 đã được rà, vì `eduPhuHuynh.soDienThoai` không unique.
- **Test:** SĐT có và không có cho cùng phản hồi; vượt ngưỡng; mã hết hạn hoặc dùng lại bị từ chối; production thiếu kênh thì OTP tắt; không lưu SĐT thô.
- **Phụ thuộc:** D4-01a, D4-09 (hoặc một kênh SMS bất kỳ), D1-12.

#### D4-04 · Hàng đợi thông báo phụ huynh có duyệt — M–L [có điều kiện]

- **Kế hoạch:** Cỡ M–L · Luồng Còn lại · Gộp khi `[ngay]` · Mốc sau khi chốt nền tảng · Phụ thuộc: sau D4-03a, D4-09, D2-01 · **có điều kiện**
- **Theo quyết định 09/12:** **Ra khỏi phạm vi** (quyết định 27); giữ thiết kế để dùng lại sau khi chốt nền tảng.

- **Học từ:** covuaduongsinh `apps/ops/src/collections/Notifications.ts`, `apps/ops/src/lib/notifications/send-core.ts`.
- **Phạm vi sau phản biện:**
  - PR 1 (phiếu báo hàng loạt ở client) đã là D1-11.
  - PR này chỉ làm khi có kênh tự động (D4-09): hàng `cho_duyet → da_duyet → dang_gui → da_gui|loi`, gửi qua `send()` kèm `idempotencyKey` `edu-tbph:<id>`, SĐT đọc đúng lúc gửi.
  - **Thiết kế chung một hàng đợi với chăm sóc GĐ3** (kênh `thu_cong` tương đương "gọi điện"), không làm hai hàng đợi gửi phụ huynh.
  - `onStatusChanged` chạy ngữ cảnh hệ thống, nên phải kiểm rõ gói của kỳ hiện tại trước khi ghi dấu `eduPhieuBao`.
  - Không ghi cứng số `BACKUP_VERSION`.
- **Quyền:** `edu.thongBaoPH` (view, create, approve). Kế toán tạo được nhưng **không duyệt**. Người duyệt có thể trùng người tạo (quyết định 18).
- **Phụ thuộc:** D4-03a, D4-09, D2-01.

#### D4-11 · Tự tạo dòng chờ gửi khi sắp hết buổi — S [có điều kiện]

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc sau khi chốt nền tảng · Phụ thuộc: sau D4-04, D2-08 · **có điều kiện**
- **Theo quyết định 09/12:** **Ra khỏi phạm vi** (quyết định 27); giữ thiết kế để dùng lại sau khi chốt nền tảng.

- **Học từ:** erpchess `20261026000022_notifications.sql` (`reminder_rules.days_before`); covuaduongsinh `Notifications` loại `sap_het_buoi`.
- **Thiết kế:** chạy theo lịch, cửa sổ cấu hình trong `eduLuatNhac` (D2-08), chống tạo lặp theo kỳ. **Chỉ tạo dòng `cho_duyet`**, không gửi thẳng.
- **Phụ thuộc:** D4-04, D2-08.

#### D4-12 · Dọn lịch sử gửi tin và dữ liệu đăng nhập — S [có điều kiện]

- **Kế hoạch:** Cỡ S · Luồng Còn lại · Gộp khi `[ngay]` · Mốc sau khi chốt nền tảng · Phụ thuộc: sau D4-01a, D4-04 · **có điều kiện**
- **Theo quyết định 09/12:** **Ra khỏi phạm vi** (quyết định 27); đi cùng D4-04.

- **Thiết kế:**
  - Đặt hạn lưu cho lịch sử delivery của plugin notification (có SĐT và nội dung tin).
  - Kiểm lịch dọn link, phiên đã có ở D4-01 và phần OTP do plugin verification tự lo.
  - Gom các quy tắc hạn lưu vào edu.md, cạnh quy tắc 365 ngày của `eduLienHe`.
- **Phụ thuộc:** D4-01a, D4-04.

---

## 7. Việc cần Thầy cung cấp và việc Ops

### 7.1 Việc cần Thầy cung cấp (kèm hạn)

| #   | Việc                                                                                                                                       | Hạn                                                                                                          | Chặn                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| T1  | **Số dư cuối ngày 31/12/2026**: đếm tiền mặt từng cơ sở và số dư tài khoản ngân hàng; nhập vào NocoEdu sau lượt production có L2-1 (05/01) | 31/12 chốt, 08/01 nhập                                                                                       | L2-1 (số dư đầu từng quỹ)                                         |
| T2  | **Bảng thưởng sĩ số**: dạng "từ N học viên có mặt thì thêm X đồng mỗi buổi"                                                                | 10/01/2027                                                                                                   | L5-2                                                              |
| T3  | **Xác nhận thù lao mỗi buổi đang lưu** (`eduHoSoGv.thuLaoMotBuoi`) còn đúng; **mức thù lao riêng cho trợ giảng**                           | 10/01/2027                                                                                                   | L5-1, D3-01b                                                      |
| T4  | **Dòng tiêu đề cột của sao kê ngân hàng** (1 tài khoản nhận học phí; chỉ cần dòng tiêu đề, không cần số liệu thật)                         | 10/01/2027                                                                                                   | D1-08a, D1-08b                                                    |
| T5  | **Danh sách gói nợ dở nhập từ Lark** do **kế toán** nhập "còn nợ" (số buổi giữ nguyên) sau khi màn nhập của L3-3b lên                      | 3 ngày làm việc sau khi L3-3b lên (dự kiến 15/01)                                                            | Báo cáo nợ, D1-04b, D1-07 cho gói cũ                              |
| T6  | Xác nhận **HLV có thật sự viết nhận xét tháng không** (cổng phụ huynh dựa vào đó)                                                          | 15/02/2027                                                                                                   | Mức ưu tiên D4-02, D4-03b                                         |
| T7  | **Duyệt từng trang công khai** khi mở (cổng phụ huynh, đăng ký học thử, tra chứng nhận): mỗi trang một lần duyệt, sau 01/01                | Khi từng trang sẵn sàng                                                                                      | D2-03b, D2-10a (danh sách công khai), D3-06, D4-01, D4-06, D1-09b |
| T8  | Chữ ký của Thầy trên mẫu chứng nhận (tên viết tắt) và domain tra cứu `dsc.edu.vn/xac-thuc`                                                 | Trước khi in chứng nhận                                                                                      | D4-06                                                             |
| T9  | **Duyệt bảng lệch** của DUO-80 sau lượt dry-run (đã có trong lịch DUO-80)                                                                  | Theo DUO-80; Ops báo ngày dry-run thật (DUO-80 ghi 10–15/12), hạn gộp L1-KH là hết ngày trước đó (tạm 12/12) | L1-KH                                                             |

### 7.2 Việc Ops

| #   | Việc                                                                                                                                                                                                                                                        | Hạn                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| O1  | **Kiểm nocofin và NocoCRM còn chạy không.** `nocofin.dsc.edu.vn` trả 404 ở mọi đường đã thử; tài liệu cũ ghi hai điều trái nhau (EDU-14 "không chạy", bảng so sánh "production từ 21/11"). Nếu nocofin còn đọc `thanhToan` thì phiếu hủy lọt báo cáo bên đó | Trước biên bản tháng 1       |
| O2  | **Chuyển hướng `nocoedu.dsc.edu.vn` về `/main/`**: trang gốc trả 404 nhưng `https://nocoedu.dsc.edu.vn/main/` trả 200 (app chạy ở đường `/main/`)                                                                                                           | Trước 25/12                  |
| O3  | Điền các ô "?" ở Phụ lục A (sao lưu của covuaduongsinh và erpchess, production của nococoach, audit của nocofin/nococoach/erpchess; dữ liệu của EzyERP và EzyCRM)                                                                                           | Trước biên bản tháng 1       |
| O4  | Chốt **ngày lên production cố định** mỗi tuần (đề xuất thứ Ba) và kiểm lịch lượt nhập Lark để tránh                                                                                                                                                         | Trước 15/12 (lượt đầu 22/12) |
| O5  | Giữ tên miền QR `dsc.edu.vn/xac-thuc` chuyển hướng được tới nền tảng nào cuối cùng được chọn                                                                                                                                                                | Trước khi in chứng nhận      |

---

## 8. Mục bỏ và gộp

| Mục                                                                                                    | Xử lý                                                   | Lý do                                                                                |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| D3-10 (lịch nghỉ, hủy/dời buổi)                                                                        | Bỏ                                                      | L1 đã code `eduNgayNghi`, hoãn/hủy và buổi bù                                        |
| D1-13 (hộp việc cần làm)                                                                               | Gộp vào L1                                              | L1 có `POST /trangChu/homNay`; D1-12, D1-09a, L4-1 tự thêm ô đếm của mình            |
| D1-02a (số phiếu, hủy phiếu)                                                                           | Gộp vào L3-2                                            | Giữ phần bổ sung: helper `ACTIVE_PAYMENT`, test liệt kê chỗ cộng tiền                |
| D1-02b (biên lai, tiền bằng chữ)                                                                       | Gộp vào L3-5                                            | Giữ bộ test đọc số tiền tiếng Việt                                                   |
| D1-05a (bảng giá)                                                                                      | Gộp vào L3-1                                            | Giữ chặn giá tự do ở nhập CSV đa năng                                                |
| D3-02 (Buổi hôm nay trên điện thoại)                                                                   | Gộp vào L7                                              | Chỉ một màn                                                                          |
| D1-06b (trả buổi chưa học, hoàn tiền)                                                                  | Bỏ                                                      | Thầy chốt 07/12: không hoàn tiền khi nghỉ giữa gói                                   |
| D1-05b (mã ưu đãi)                                                                                     | Bỏ                                                      | U2 chốt quà gắn gói, không ưu đãi thêm. Hỏi lại khi có nhu cầu                       |
| D3-08 (đồng bộ Lichess), D3-09 (rating Glicko-2)                                                       | Bỏ                                                      | Đã bỏ sau phản biện của kế hoạch tinh hoa                                            |
| L6 (webhook riêng đưa lead NocoCRM vào danh sách chờ)                                                  | Gộp vào D2-03a                                          | Giữ alias `lead-sync`; một cổng tiếp nhận                                            |
| Ranh giới cũ giao sổ quỹ, phiếu chi, thù lao HLV sang nocofin, cùng các endpoint `tichHop` cho nocofin | Bỏ                                                      | Quyết định 09/12: làm trong NocoEdu                                                  |
| Cấp số phiếu "số lớn nhất + 1" của kế hoạch tinh hoa cũ                                                | Bỏ                                                      | Theo bộ đếm an toàn của LOPONE-12 §6, thêm test khôi phục sao lưu                    |
| Tên `eduGoiHoc` cho danh mục gói                                                                       | Đổi tên thành `eduBangGia`                              | Trên `main`, `eduGoiHoc` là bảng gói đã bán và nocofin đang đọc                      |
| L2 và L3 phụ thuộc "dữ liệu tiền của PLAN-DSC-INT-10"                                                  | Bỏ                                                      | DUO-80 đã đưa tiền Lark vào NocoEdu; INT-10 chạy song song và chỉ đọc                |
| Nhập bù tháng 1 từ sổ tạm Lark Sheet (L2)                                                              | Thu nhỏ                                                 | Chỉ nhập tay vài ngày đầu tháng 1 có xem trước; mẫu sổ tạm 08/12 không có trong repo |
| Nhịp "dừng 2 tuần dùng thử sau mỗi đợt"                                                                | Thay                                                    | Biên bản so sánh cuối mỗi tháng (quyết định 6)                                       |
| Yêu cầu mỗi tính năng một file kế hoạch riêng                                                          | Rút gọn                                                 | Chỉ viết cho PR cỡ L, PR tiền và trang công khai; PR khác mô tả trong thân PR        |
| Lo ngại trùng nhánh `feat/edu14-goi-mac-dinh`, `feat/edu14-trang-thai-hoc-vien`                        | Bỏ                                                      | Cả hai đã gộp vào `main` qua PR #66                                                  |
| Lịch L1 tự mâu thuẫn (17/12 hay 08/12; bản thử 22/12 hay 29–30/12)                                     | Bỏ                                                      | Thay bằng quyết định 1 (gộp 18–21/12)                                                |
| Phụ lục `2026-12-08-mau-so-quy-tam-thang-1-2027.md`                                                    | Không dùng                                              | Không có trong repo; sổ quỹ chạy từ 01/01 nên không cần sổ tạm                       |
| File phác màn UX v5                                                                                    | Không dùng                                              | Chưa có trong repo; duyệt L1 trực tiếp trên bản thử                                  |
| Zalo OA, kênh Zalo ZNS, OTP, hàng đợi thông báo tự động (D4-09, D4-10, D4-04, D4-11, D4-12)            | Ra khỏi phạm vi, **có điều kiện sau khi chốt nền tảng** | Quyết định 27: gửi tay. Thiết kế giữ ở mục 6.6 để dùng lại                           |
| D1-10 (ghi danh nhiều lớp)                                                                             | Bỏ                                                      | Quyết định 20: không có học viên học hai lớp cùng lúc                                |
| D3-03 (khung giáo án theo cấp)                                                                         | Bỏ                                                      | Quyết định 23: chưa cần                                                              |
| D3-04b (AI soạn nháp nhận xét)                                                                         | Bỏ                                                      | Quyết định 24: chưa làm                                                              |
| Bốc thăm vòng tròn, xếp hạng giải (phần còn lại của D2-10b)                                            | Bỏ                                                      | Quyết định 21: chỉ đăng ký và xuất TRF                                               |
| PR #74 (kế hoạch tinh hoa cũ)                                                                          | Thay nội dung                                           | Không gộp riêng; thay bằng kế hoạch hợp nhất này                                     |
| PR #61 (EDU-14), PR #42 (cổng phụ huynh cũ)                                                            | Đóng                                                    | Quyết định 8 và 29                                                                   |

---

## 9. Rủi ro và cách giảm

| #   | Rủi ro                                                                                                                                                                                   | Cách giảm                                                                                                                                                       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | L1 gộp gấp (18–21/12) sát tập huấn 25/12, sót lỗi; L1 lớn (41 tệp) rebase xung đột                                                                                                       | Mở PR L1 ngay 10/12; rebase trên `main` sau N-03, N-04; QA lại; bản thử cho Thầy 16–17/12; nút hoãn/hủy khóa tới 01/01; tách L1-KH                              |
| R2  | PR tiền gộp dồn trong 02/01–13/02 (L2 và L3 trong 02–15/01, phần còn lại tới 13/02) đúng lúc HLV bắt đầu điểm danh (01/01) và các lượt nhập Lark: xung đột rebase, migration, seed quyền | PR nhỏ (L2 3 PR, L3 5 PR), rebase hằng tuần; số migration và `BACKUP_VERSION` lấy lúc gộp; gộp tuần tự; job Postgres sau mỗi rebase                             |
| R3  | Lệch số dư vì hai cách cộng buổi (cũ cộng đủ ngay, mới theo đợt) khi chuyển giữa chừng                                                                                                   | Gói nhập từ Lark **giữ số buổi đã cộng**, chỉ ghi "còn nợ" (quyết định 9); U1 chỉ áp cho gói mới sau L3-3a; test thu nốt gói cũ không cộng thêm buổi            |
| R4  | Thay đổi cắt ngang mọi chỗ cộng tiền (hủy phiếu ở L3-2) bị sót                                                                                                                           | Helper `ACTIVE_PAYMENT` + test liệt kê nguồn; hồi quy báo cáo, đối soát, CSV, AI                                                                                |
| R5  | nocofin nhập `thanhToan` không lọc trạng thái nên phiếu hủy, gói hủy và nhiều dòng thu của một gói làm báo cáo nocofin sai                                                               | Mục "Tác động lên nocofin" trong mỗi PR; giữ nghĩa cột, chỉ thêm cột; Ops kiểm nocofin còn chạy không (O1)                                                      |
| R6  | Đụng DUO-80: `import-lark` cập nhật tiền và ngày khoản Lark; ghép phụ huynh theo SĐT                                                                                                     | Không sửa `server/edu/lark/*` trong 16–31/12; PR ghi tiền/buổi chưa gộp trước lượt nhập cuối 31/12; L1-KH chỉ gộp trước dry-run (hạn tạm 12/12, quá hạn thì bỏ) |
| R7  | Số dư đầu quỹ sai hoặc nhập muộn so với 01/01                                                                                                                                            | Thầy chốt số dư cuối 31/12 (T1); màn nhập bù có xem trước và tổng kiểm; sửa bằng phiếu điều chỉnh, chỉ Quản trị; khóa sổ tháng 1 sau khi nhập                   |
| R8  | Sửa `record-access` (dạy thay, cổng) làm lộ học viên cho người khác                                                                                                                      | Scope hẹp riêng, không mở rộng `MY_CLASSES`; test "quyền thừa" bắt buộc; chạy Postgres                                                                          |
| R9  | Bề mặt công khai đầu tiên (cổng, chứng nhận, link thanh toán, BTVN, form) bị dò token hay spam                                                                                           | Token băm, hạn ngắn, thu hồi, 404 đồng nhất, giới hạn tần suất qua IP thật, `noindex`, `no-store`; cờ tắt mặc định; Thầy duyệt từng trang (quyết định 25)       |
| R10 | Hiệu năng báo cáo toàn CLB (phân bổ theo lô, KPI, hàng đợi) trên VPS 6 nhân                                                                                                              | Test hiệu năng 2.000 HV × 208.000 điểm danh; đọc theo lô id; giới hạn số dòng                                                                                   |
| R11 | Văn bản tự do (lý do, ghi chú chăm sóc, phản ánh, nhận xét) chứa thông tin nhạy cảm về trẻ                                                                                               | Giới hạn độ dài, nhắc trên form, che trong audit, chặn MCP, không ext/AI                                                                                        |
| R12 | Bảo lưu bị hiểu nhầm là `tam_nghi` làm hàng trăm em đang tạm nghỉ (nhập từ Lark) bị tính hạn 6 tháng rồi mất buổi                                                                        | Bảo lưu là bản ghi riêng; `tam_nghi` không tự thành bảo lưu; test (L4-1)                                                                                        |
| R13 | Hai thông tin trái nhau về app khác đang chạy hay không (nocofin, NocoCRM) làm sai tiêu chí 4                                                                                            | Ops xác nhận trước biên bản tháng 1                                                                                                                             |
| R14 | Mã chứng nhận đã in không tra được nếu cuối cùng không chốt NocoEdu                                                                                                                      | URL QR trỏ `dsc.edu.vn/xac-thuc` chuyển hướng, đọc từ cấu hình                                                                                                  |
| R15 | Thêm việc cho QLCS (kiêm CSKH, phát hành nhận xét, hàng đợi); người duyệt có thể là người viết nên mất một lớp kiểm                                                                      | Thao tác hàng loạt, ≤ 3 chạm, đo trong biên bản; xem lại vai mới nếu quá tải; nhận xét gửi phụ huynh vẫn qua bước phát hành riêng                               |
| R16 | Giấy phép: vô tình kéo GPL qua phụ thuộc bắc cầu                                                                                                                                         | CI chặn license; ghim phiên bản; chỉ dùng danh sách đã kiểm ở D3-05 và thư viện QR MIT                                                                          |
| R17 | Bảng chấm so sánh sai trọng số hoặc thiếu dữ liệu EzyERP, EzyCRM làm quyết định lệch                                                                                                     | Giữ trọng số đề xuất, ghi "?" tới khi có dữ liệu; Ops điền ô "?"; biên bản tháng nêu rõ ô chưa có chứng cứ                                                      |
| R18 | Chốt nền tảng sớm hơn 3/2027 làm phần HLV, phụ huynh dở dang                                                                                                                             | GĐ4, GĐ5 độc lập, mỗi PR đứng được riêng; cờ tắt; cắt từ cuối GĐ5 trở lên                                                                                       |

---

## 10. Quyết định để người triển khai tự quyết

- Tên migration, tên tệp, tên mã lỗi, tên hằng; tiền tố số phiếu (không trùng `PT-` của nocofin).
- Chia nhỏ hơn một PR nếu thấy cần, miễn mỗi PR có test và giữ thứ tự phụ thuộc.
- Bố cục giao diện trong khuôn shadcn/ui và token sẵn có.
- Cách khóa nút hoãn/hủy và lịch nghỉ tới 01/01 (L1).
- Cách đọc theo phạm vi cụ thể cho báo cáo KPI (D1-03a), miễn không lộ tên ngoài phạm vi.
- Cách gắn danh sách chặn MCP (N-02); helper giới hạn tần suất dùng chung (gợi ý `server/edu/gioi-han.ts`, đặt trên cache `@nocobase/caching`; nếu adapter không bền hoặc không dùng chung giữa tiến trình thì chuyển sang bảng DB, không vào `BACKUP_TABLES`).
- Thông tin chờ của danh sách chờ lớp: bảng phụ hay cột mới (L4-3).
- Dùng `defineSchedule` giờ cố định hay quét định kỳ cho nhắc (D2-08).
- Thư viện nén (D1-11) và thư viện QR (D4-06) trong nhóm giấy phép MIT, có kiểm license.
- Ngưỡng hiệu năng, kích thước lô đọc, giới hạn số dòng báo cáo.
- Mô hình lưu phiên phụ huynh nhiều người (tập id hay khoá SĐT), miễn mỗi request tính lại.
- Chi tiết kịch bản mở lời và câu chữ giao diện, qua người duyệt câu chữ.

**Mặc định nghiệp vụ khác của tài liệu cũ giữ nguyên:** quy ước kỳ nhận xét mở rộng tương thích ngược thành K1–K99 (Kn là các buổi có mặt thứ 5(n−1)+1 đến 5n trong năm; CN là cả năm); định nghĩa KPI (đang học, mới, rời, giữ chân, tái tục 30 ngày) in ngay trên trang; PII mới theo hạn lưu 365 ngày như `eduLienHe`; gộp trùng chỉ phụ huynh, chỉ Quản trị.

---

## Phụ lục A. So sánh tính năng của 8 nền tảng quản lý CLB

Mã đã đọc (bản sao nông, đọc xong đã xoá): nocoedu `4404a94` (09/12), covuaduongsinh `b09ea05` (27/11), dsc.edu.vn `f3dc444` (08/12), dsc-club bản trên máy `2b65d8f` (08/12, chỉ đọc), nocofin `976be2d` (22/11), nococoach `b58c9cf` (20/11), erpchess `bc34654` (02/11).

Ký hiệu: ✅ có đầy đủ · 🟡 có một phần · ❌ không có · ? chưa kiểm được. **EzyERP và EzyCRM** là hai cột mới (quyết định 7): để "?" cho tới khi Ops có dữ liệu kiểm; trọng số 9 tiêu chí giữ như đề xuất.

### A.1 Bảng so sánh tính năng × nền tảng

#### A. Quản lý, học phí, báo cáo (GĐ2)

| #   | Tính năng                                                        | nocoedu | covuaduongsinh | dsc.edu.vn (dsc-club) | nocofin | nococoach | erpchess | EzyERP | EzyCRM | Bằng chứng / ghi chú                                                                                                                                                                                         |
| --- | ---------------------------------------------------------------- | ------- | -------------- | --------------------- | ------- | --------- | -------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1  | Cơ sở, lớp, lịch lớp, học viên và phụ huynh liên kết nhiều-nhiều | ✅      | ✅             | 🟡                    | ❌      | ❌        | ✅       | ?      | ?      | nocoedu `eduCoSo/eduLop/eduLopLich/eduHocVienPhuHuynh`, `/buoiHoc/taoTheoLich`. dsc-club ghi lịch dạng chữ (bot báo `unreadableSchedules`). nocofin chỉ giữ mã học viên.                                     |
| A2  | Ngày nghỉ lễ chặn sinh buổi                                      | ❌      | ✅             | ❌                    | ❌      | ❌        | ?        | ?      | ?      | covua có `holidays` và `timetable.ts`. Không tìm thấy ở nocoedu và dsc-club.                                                                                                                                 |
| A3  | Điểm danh nhiều trạng thái kèm loại buổi                         | ✅      | 🟡             | ✅                    | ❌      | ❌        | ✅       | ?      | ?      | covua có 3 trạng thái `co_mat/vang/phep`. erpchess có `present/late/absent/excused`.                                                                                                                         |
| A4  | Gói buổi, tự trừ theo thứ tự nộp (FIFO)                          | ✅      | ✅             | ✅                    | ❌      | ❌        | 🟡       | ?      | ?      | erpchess có `plans.sessions` nhưng không trừ theo điểm danh. covua tính trong `session-balance.ts`.                                                                                                          |
| A5  | Học bù, học thử, buổi tặng, test không trừ buổi                  | ✅      | 🟡             | ✅                    | ❌      | ❌        | ❌       | ?      | ?      | covua không có loại buổi; phải cộng/trừ tay bằng `session-adjustments` (chỉ thêm dòng, có lý do).                                                                                                            |
| A6  | Bảo lưu theo khoảng ngày                                         | ❌      | 🟡             | ✅                    | ❌      | ❌        | ❌       | ?      | ?      | dsc-club có `dscclub_freezes`. covua chỉ có `ngayNghi/ngayQuayLai` (tạm nghỉ).                                                                                                                               |
| A7  | Ghi nhận thu học phí, phiếu thu có mã                            | ✅      | ✅             | ✅                    | ✅      | ❌        | ✅       | ?      | ?      | covua mã `PT-{CS}-YYYYMM-NNNN`. nocofin tách THU-HP-CLB và THU-BAN-SACH. erpchess mã `HD-YYYY-NNNN`.                                                                                                         |
| A8  | Danh sách cần thu và nhắc thu                                    | ✅      | ✅             | ✅                    | ❌      | ❌        | ✅       | ?      | ?      | nocoedu: tab Cần thu và web push `edu.tuition-collection-due`. dsc-club: bấm "Chép tin" rồi "Đã nhắc". erpchess: `reminder_rules` và `reminder_sent` chống nhắc trùng (pg_cron).                             |
| A9  | Phiếu báo hoặc hoá đơn có VietQR                                 | 🟡      | ✅             | ❌                    | ❌      | ❌        | ✅       | ?      | ?      | nocoedu có `/thanhToan/vietQr` và ảnh phiếu báo gửi tay, chưa bật. covua có `tuition-notices` và `payments/vietqr.ts`. erpchess tự sinh mã EMVCo kèm CRC.                                                    |
| A10 | Bảng giá gói và giảm giá/mã khuyến mãi                           | 🟡      | 🟡             | 🟡                    | 🟡      | ❌        | ✅       | ?      | ?      | nocoedu chỉ có ưu đãi tiền sách. covua chỉ giảm giá ở POS sách. nocofin có `finTuitionPackages`, không cho sửa giá trên form. erpchess có `discounts` (phần trăm hoặc số tiền, số lượt, thời hạn, thống kê). |
| A11 | Đối soát với sao kê ngân hàng                                    | ❌      | ✅             | ❌                    | ❌      | ❌        | ❌       | ?      | ?      | covua có `bank-transactions` và `reconcile-rules`. "Đối soát" của nocoedu là khớp buổi với gói, không phải sao kê.                                                                                           |
| A12 | Sổ quỹ, thu chi, chuyển quỹ, huỷ phiếu                           | 🟡      | ✅             | ❌                    | ✅      | ❌        | ❌       | ?      | ?      | nocoedu chỉ có "Sổ thu chi" của khoản thu. nocofin có `finTransfers` và xuất Excel. covua có `fund-accounts`, `expenses` có duyệt, `refunds`.                                                                |
| A13 | Thù lao HLV                                                      | 🟡      | ✅             | ❌                    | 🟡      | ❌        | ❌       | ?      | ?      | nocoedu có `thuLaoMotBuoi` nhưng chưa chi trả. Bước 2d của nocofin chưa làm. covua có `payroll.ts`.                                                                                                          |
| A14 | Báo cáo vận hành và KPI theo vai trò                             | ✅      | ✅             | 🟡                    | 🟡      | ❌        | 🟡       | ?      | ?      | covua có `kpi/forRole.ts`. dsc-club chỉ báo cáo qua bot API (`low-sessions`, `absent`, `revenue/by-package`). nocofin chỉ báo cáo tiền. erpchess có báo cáo theo học viên và thống kê 7 ngày.                |
| A15 | Bảng dữ liệu kiểu Larkbase (view, lọc, sửa tại ô)                | ✅      | 🟡             | ✅                    | ❌      | ❌        | ❌       | ?      | ?      | nocoedu dùng table-views. Lưới kiểu Larkbase của dsc-club lên production 08/12. covua chỉ có danh sách của Payload admin.                                                                                    |
| A16 | Nhập/xuất CSV hoặc Excel                                         | ✅      | ✅             | 🟡                    | ✅      | 🟡        | 🟡       | ?      | ?      | covua nhập CSV/XLSX có bước xem trước. nocofin nhập CSV, xuất Excel. dsc-club chỉ xuất CSV đăng ký sự kiện. nococoach chỉ nhập puzzle.                                                                       |
| A17 | Sách: danh mục, phát sách, tiền sách                             | ✅      | ✅             | ✅                    | 🟡      | ❌        | ❌       | ?      | ?      | covua có thêm POS `sale`. nocofin chỉ có khoản mục "Bán sách".                                                                                                                                               |

#### B. Tuyển sinh, chăm sóc (GĐ3)

| #   | Tính năng                                                                               | nocoedu | covuaduongsinh | dsc.edu.vn (dsc-club) | nocofin | nococoach | erpchess | EzyERP | EzyCRM | Bằng chứng / ghi chú                                                                                                                                                                                 |
| --- | --------------------------------------------------------------------------------------- | ------- | -------------- | --------------------- | ------- | --------- | -------- | ------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Lead/liên hệ có trạng thái phễu                                                         | 🟡      | ✅             | 🟡                    | ❌      | ❌        | ✅       | ?      | ?      | `eduLienHe` của nocoedu có 4 trạng thái và kênh, không có người phụ trách. dsc: form gửi vào EzySupport/EzyCRM, mới là bản thử. erpchess: `new/contacted/trial/won/lost` kèm `assigned_to`.          |
| B2  | Ngày nhắc gọi lại có thông báo                                                          | ✅      | ✅             | ?                     | ❌      | ❌        | ❌       | ?      | ?      | nocoedu có `ngayNhac` và push `edu.admissions-due`. covua có `care-queues` và `care-sla`.                                                                                                            |
| B3  | Hẹn học thử gắn lịch HLV                                                                | 🟡      | 🟡             | 🟡                    | ❌      | ❌        | ✅       | ?      | ?      | erpchess có `schedule_trial` tạo `calendar_events` loại `trial`. nocoedu chỉ có loại buổi "học thử" khi điểm danh.                                                                                   |
| B4  | Chuyển lead thành phụ huynh và học viên, ghi danh luôn                                  | ❌      | ✅             | ?                     | ❌      | ❌        | ✅       | ?      | ?      | covua `leads/convert.ts` giữ dữ liệu lead và cho ghi danh lớp tuỳ chọn. nocoedu chỉ đổi trạng thái sang `da_chot`.                                                                                   |
| B5  | Thu lead từ web/landing, ghi nguồn UTM                                                  | 🟡      | ✅             | 🟡                    | ❌      | ❌        | ?        | ?      | ?      | nocoedu nhận lead qua webhook NocoCRM (`EDU_CRM_WEBHOOK_TOKEN`). covua có `landing-pages`, `attribution`, chi phí trên mỗi lead. dsc.edu.vn có `/tuyen-sinh`, mới là bản thử.                        |
| B6  | Nhật ký tương tác, chăm sóc phụ huynh                                                   | ❌      | ✅             | 🟡                    | ❌      | ❌        | 🟡       | ?      | ?      | covua có `care-interactions`. dsc: EzyCRM kèm tin Zalo, bản thử (CRM-11/12). erpchess: chat giữa nhân viên và phụ huynh. Bảng "Tương tác PH" của Lark chưa có chỗ trong nocoedu (nhóm C của DUO-80). |
| B7  | Chăm sóc nâng cao: nguy cơ nghỉ học, chiến dịch giữ chân, khảo sát, phản ánh, gộp trùng | ❌      | ✅             | 🟡                    | ❌      | ❌        | ❌       | ?      | ?      | covua có `churn.ts`, `risk`, `care-campaigns`, `survey-responses`, `complaints`, `dedupe-decisions`. dsc mới ghép phụ huynh Zalo với học viên trên bản thử.                                          |
| B8  | Sự kiện, workshop, giải: đăng ký online, sức chứa, danh sách chờ                        | ❌      | ✅             | ✅                    | 🟡      | ❌        | 🟡       | ?      | ?      | dsc-club xuất CSV cho Swiss-Manager. covua có thêm app bốc thăm `pair`. nocofin chỉ có ngân sách giải. erpchess chỉ có giải online trong app.                                                        |

#### C. HLV dùng hằng ngày (GĐ4)

| #   | Tính năng                                                                              | nocoedu | covuaduongsinh | dsc.edu.vn (dsc-club) | nocofin | nococoach | erpchess | EzyERP | EzyCRM | Bằng chứng / ghi chú                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------- | ------- | -------------- | --------------------- | ------- | --------- | -------- | ------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Một màn "Buổi học hôm nay" gom điểm danh, nhận xét, nội dung, làm cho điện thoại trước | 🟡      | ✅             | 🟡                    | ❌      | ❌        | 🟡       | ?      | ?      | covua có `today-classes.ts` và `quick-attendance.ts`. nocoedu tách Điểm danh và `noi-dung-buoi` thành hai chỗ.                                                                     |
| C2  | Nhận xét buổi và nhận xét kỳ có gợi ý                                                  | ✅      | ✅             | ✅                    | ❌      | ❌        | ?        | ?      | ?      | `/nhanXet/aiGoiY` của nocoedu chỉ ghép câu mẫu, không gọi mô hình. covua dùng AI `session_feedback_suggest` và các nút gợi ý nhanh.                                                |
| C3  | Chương trình, kỹ năng, ma trận lỗ hổng                                                 | ✅      | ✅             | 🟡                    | ❌      | ❌        | ?        | ?      | ?      | dsc-club đánh dấu bài theo cấp (Đã học/Đã nắm/Cần ôn) và tính phần trăm, không có ma trận.                                                                                         |
| C4  | Kế hoạch buổi, giáo án, áp khung giáo trình                                            | 🟡      | ✅             | 🟡                    | ❌      | ✅        | ?        | ?      | ?      | nocoedu chỉ có 4 cột nội dung buổi. nococoach có `lessonPlan` (hoạt động, số phút, liên kết học liệu). covua có `curriculum-templates` và kế hoạch riêng cho từng học viên.        |
| C5  | Kiểm tra lên cấp, duyệt hai người, giấy chứng nhận                                     | 🟡      | ✅             | 🟡                    | ❌      | ❌        | 🟡       | ?      | ?      | nocoedu có bài kiểm tra và lịch sử lên cấp, chưa có duyệt và chứng nhận. covua có `promotions` và `certificates`, tra mã công khai có che tên. erpchess chỉ có chứng chỉ khoá học. |
| C6  | Học liệu FEN/PGN, chú thích, trình chiếu, in A4/Word                                   | ❌      | ✅             | ❌                    | ❌      | ✅        | 🟡       | ?      | ?      | nococoach có `libraryItems` 6 loại, `/present`, in A4 và xuất .docx. covua có `knowledge` và `fen2pdf`. erpchess có studies và kho ván cờ; chưa thấy in phiếu.                     |
| C7  | Kho puzzle, bài tập chấm trên máy chủ                                                  | ❌      | ✅             | ❌                    | ❌      | ✅        | ✅       | ?      | ?      | nococoach dùng `puzzleBank` (Lichess, CC0) và `judgeMove`. erpchess có `submit-attempt`. covua có `puzzle-grading.ts`.                                                             |
| C8  | Lớp online thời gian thực, chat lớp                                                    | ❌      | ❌             | ?                     | ❌      | ❌        | ✅       | ?      | ?      | erpchess có classroom realtime, tự điểm danh khi vào phòng, token LiveKit.                                                                                                         |
| C9  | Rating nội bộ, Lichess, thi đua                                                        | ❌      | ✅             | 🟡                    | ❌      | ❌        | ✅       | ?      | ?      | covua đồng bộ Lichess và trao huy hiệu. erpchess có Glicko-2 và FIDE. dsc-club chỉ lưu link Lichess khi điểm danh.                                                                 |

#### D. Trải nghiệm phụ huynh (GĐ5)

| #   | Tính năng                                                 | nocoedu | covuaduongsinh | dsc.edu.vn (dsc-club) | nocofin | nococoach | erpchess | EzyERP | EzyCRM | Bằng chứng / ghi chú                                                                                                                                                                     |
| --- | --------------------------------------------------------- | ------- | -------------- | --------------------- | ------- | --------- | -------- | ------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Cổng phụ huynh: số buổi còn, điểm danh, nhận xét, gia hạn | ❌      | ✅             | 🟡                    | ❌      | ❌        | ✅       | ?      | ?      | covua đăng nhập OTP, chỉ xem con mình, có `renewal-requests`. dsc-club đã có API `/me/children/*`, trang web vẫn là khung "sắp ra mắt". erpchess dùng vai trò `parent` qua RLS.          |
| D2  | Báo cáo tiến bộ định kỳ, soạn nháp rồi công bố            | 🟡      | ✅             | ✅                    | ❌      | ❌        | 🟡       | ?      | ?      | nocoedu có nhận xét tháng và xuất văn bản, chưa có kênh công bố. dsc-club chỉ lấy test đã công bố, in ra PDF.                                                                            |
| D3  | App di động cho phụ huynh/học viên                        | ❌      | 🟡             | ❌                    | ❌      | ❌        | ✅       | ?      | ?      | App Expo của covua có luyện tập, tin, sự kiện, thế cờ. erpchess có Expo và Tauri (hoá đơn, thông báo, chat).                                                                             |
| D4  | Link thanh toán công khai                                 | 🟡      | 🟡             | ❌                    | ❌      | ❌        | ✅       | ?      | ?      | erpchess có `/pay/[token]`, token 128 bit, `noindex`. nocoedu và covua chỉ có ảnh/phiếu báo VietQR.                                                                                      |
| D5  | Thông báo tới phụ huynh: trong app, push, email, Zalo     | ❌      | 🟡             | 🟡                    | ❌      | ❌        | ✅       | ?      | ?      | Push của nocoedu chỉ tới nhân viên, Zalo gửi tay. covua dùng email là kênh chính thức, ZNS chờ OA. dsc gửi qua EzyMail khi đã cấu hình SMTP. erpchess có chuông realtime và `email_log`. |
| D6  | Học sinh làm bài qua link, không cần tài khoản            | ❌      | ❌             | ❌                    | ❌      | ✅        | 🟡       | ?      | ?      | nococoach dùng token 24 byte, chỉ lưu SHA-256 và bản niêm phong. erpchess bắt buộc có tài khoản.                                                                                         |

#### E. Nền tảng

| #   | Tính năng                                    | nocoedu | covuaduongsinh | dsc.edu.vn (dsc-club) | nocofin | nococoach | erpchess | EzyERP | EzyCRM | Bằng chứng / ghi chú                                                                                                                                                                                                                                                    |
| --- | -------------------------------------------- | ------- | -------------- | --------------------- | ------- | --------- | -------- | ------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Phân quyền theo vai trò và phạm vi cơ sở/lớp | ✅      | ✅             | 🟡                    | ✅      | ✅        | ✅       | ?      | ?      | nocoedu có 5 bộ quyền và `record-access`. covua có 7 vai trò và giới hạn theo cơ sở. dsc-club chỉ có 2 quyền (quản lý; HLV lớp mình). erpchess dùng RLS 4 vai trò, có test pgTAP.                                                                                       |
| E2  | Sao lưu và khôi phục                         | ✅      | ?              | 🟡                    | ❌      | ❌        | ?        | ?      | ?      | nocoedu xuất/nhập JSON ngay trong app (`BACKUP_TABLES`). dsc (A6): rclone mã hoá lên Drive, đang chờ cấp quyền. nocofin và nococoach không có trong app. Tài liệu sao lưu của erpchess viết cho Supabase cloud, nay đã chuyển sang tự cài.                              |
| E3  | Nhập dữ liệu từ Larkbase                     | ✅      | 🟡             | 🟡                    | 🟡      | ❌        | ❌       | ?      | ?      | nocoedu có lệnh `edu import-lark` và chế độ cập nhật theo mã Lark (DUO-81). dsc mới nhập 99 học viên và 7 lớp (B6, một phần). nocofin chỉ nhập phiếu cũ bằng CSV.                                                                                                       |
| E4  | API ngoài, webhook, MCP                      | ✅      | ✅             | 🟡                    | 🟡      | 🟡        | 🟡       | ?      | ?      | nocoedu có API ext chỉ đọc, webhook và plugin MCP. covua có `@ds/mcp` 24 công cụ (11 công cụ ghi). dsc-club có bot API chỉ GET; không cấp MCP của EzyPlatform vì nó đọc được token admin. nocofin có client gọi nocoedu kèm outbox.                                     |
| E5  | AI                                           | 🟡      | ✅             | ❌                    | ❌      | 🟡        | ❌       | ?      | ?      | nocoedu có 5 tool AI chỉ đọc. covua có 8 tác vụ AI và RAG pgvector. nococoach soạn nháp qua runner Claude Code, chưa chạy thật trên máy thật.                                                                                                                           |
| E6  | Đa ngôn ngữ                                  | ✅      | 🟡             | 🟡                    | ✅      | ✅        | ✅       | ?      | ?      | Ba app NocoBase có vi/en/zh. covua dùng next-intl vi/en cho web. dsc-club có `messages_vi`. erpchess có vi/en và kiểm khoá.                                                                                                                                             |
| E7  | Nhân viên dùng trên điện thoại               | 🟡      | ✅             | ?                     | ✅      | ?         | ✅       | ?      | ?      | nocofin đã kiểm ở 390 px. nocoedu chỉ có dạng thẻ của DataTable theo template, chưa có kiểm di động riêng.                                                                                                                                                              |
| E8  | Bảo vệ dữ liệu trẻ em                        | ✅      | ✅             | ✅                    | ✅      | ✅        | 🟡       | ?      | ?      | nocoedu chỉ lưu năm sinh, không ảnh, log không PII, audit che SĐT, xoá liên hệ quá 365 ngày. dsc-club ẩn danh theo yêu cầu. erpchess lưu tên và tuổi trẻ ngay ở lead.                                                                                                   |
| E9  | Nhật ký kiểm toán (audit)                    | ✅      | ✅             | 🟡                    | ?       | ?         | ?        | ?      | ?      | nocoedu dùng `@nocobase/audit` ghi JSONL. covua có `audit-logs`. dsc chỉ có nhật ký quản trị của nền tảng.                                                                                                                                                              |
| E10 | Đang chạy thật với dữ liệu thật              | 🟡      | 🟡             | 🟡                    | ✅      | ?         | 🟡       | ?      | ?      | nocoedu có dữ liệu đã nhập, HLV điểm danh trên đó từ 01/01/2027. covua: web chạy từ 07/10, dữ liệu ops chỉ tới 30/05, Lark vẫn là gốc. dsc-club lên production 29/11 nhưng chưa tạo vai trò nhân viên. nocofin chạy production từ 21/11. erpchess tự cài, 13 tài khoản. |

### A.2 Bảng tiêu chí chấm

Thang 0–5 cho mỗi tiêu chí; tổng điểm = Σ (điểm × trọng số) / 5.

| #   | Tiêu chí                             | Trọng số | Cách đo                                                                                                                                                                                                                                                    |
| --- | ------------------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Độ phủ nghiệp vụ CLB                 | 25%      | Tính trên các hàng A–D ở bảng trên: ✅ = 1, 🟡 = 0,5. Nhân hệ số theo đợt ưu tiên (A ×1,5; B ×1,2; C ×1; D ×0,8), rồi quy về thang 0–5.                                                                                                                    |
| 2   | Số buổi và số tiền tính đúng         | 15%      | Chạy trên cùng tập dữ liệu Lark (bảng lệch số dư buổi của DUO-80 đợt 1): tỷ lệ học viên khớp số buổi còn và tổng thu theo tháng. Từ 99% trở lên được 5 điểm.                                                                                               |
| 3   | Bảo vệ dữ liệu trẻ em và bảo mật     | 15%      | Checklist 8 mục: lưu tối thiểu, quyền theo cơ sở/lớp, log không PII, audit, ẩn danh/xoá theo yêu cầu, hạn lưu, sao lưu mã hoá, khoá/token không lộ. Mỗi mục đạt được 0,625 điểm.                                                                           |
| 4   | Độ ổn định, đang chạy thật           | 10%      | Có production với dữ liệu thật; số người dùng hằng tuần; số sự cố hoặc lỗi hệ thống trong 30 ngày; đã thử khôi phục từ bản sao lưu chưa.                                                                                                                   |
| 5   | Trải nghiệm di động (HLV, phụ huynh) | 10%      | Đo trên điện thoại 390 px: thời gian và số chạm để điểm danh và nhận xét một lớp 12 học viên; không tràn ngang; phụ huynh xem được số buổi trong 3 chạm trở xuống.                                                                                         |
| 6   | Chi phí vận hành                     | 8%       | Tiền máy chủ và giấy phép mỗi tháng, RAM/CPU trên VPS, số giờ bảo trì mỗi tháng (nâng cấp nền tảng, sửa lỗi).                                                                                                                                              |
| 7   | Dễ sửa và mở rộng                    | 7%       | Thời gian làm xong một PR nhỏ có test (đo trên 3 tính năng mẫu); CI có xanh và đủ lint/tsc/test/build không; độ phủ test; đội và agent đã quen stack chưa.                                                                                                 |
| 8   | Khả năng tích hợp                    | 5%       | Có API có xác thực và Idempotency-Key, webhook, MCP an toàn (giới hạn theo từng công cụ), nhập Lark, xuất CSV, kết nối tài chính (nocofin).                                                                                                                |
| 9   | Độ sống của repo                     | 5%       | Số commit trong 30 ngày và ngày commit cuối (hiện tại: nocoedu 09/12, dsc-club/dsc.edu.vn 08/12, covuaduongsinh 27/11, nocofin 22/11, nococoach 20/11, erpchess 02/11); PR đang mở; nền tảng gốc có bản ổn định chưa (nocoedu đang dùng template beta.11). |

### A.3 Nhận xét chính

1. **nocoedu đã vững ở phần lõi học vụ và số buổi** (A1–A9, A15–A17, E1–E4, E8). Năm khoảng trống rõ nhất của nhóm A:
   - **bảo lưu** (đã có ở dsc-club; LOPONE-12 L4 làm);
   - **ngày nghỉ lễ** (covua; LOPONE-12 L1 làm);
   - **giảm giá và hoá đơn có link thanh toán** (erpchess);
   - **đối soát sao kê** (covua);
   - **báo cáo KPI theo vai trò** (covua).
2. **covuaduongsinh phủ rộng nhất nên là kho ý tưởng chính**, nhưng không phải hệ đang vận hành: tài liệu của chính repo ghi Lark vẫn là gốc, dữ liệu ops chỉ tới 30/05. Nên học:
   - màn "Buổi học hôm nay";
   - chuyển lead thành học viên kèm ghi danh;
   - hàng đợi chăm sóc và SLA;
   - thăng cấp có duyệt kèm chứng nhận tra mã công khai;
   - đối soát sao kê.
3. **dsc-club gần nocoedu nhất về nghiệp vụ** (FIFO, học bù, bảo lưu, báo cáo nháp rồi công bố, API cổng phụ huynh, ẩn danh theo yêu cầu). Đây là đối thủ trực tiếp khi chốt một nền tảng. Nên chấm tiêu chí 2 cho cả hai trên cùng bảng lệch DUO-80.
4. **erpchess có thiết kế học phí và tuyển sinh tốt nhất để học:** VietQR kèm `/pay/token`, giảm giá có số lượt và thống kê, quy tắc nhắc chống trùng, lead đặt học thử thẳng vào lịch. Tuy vậy repo đứng từ 02/11 và chỉ có dữ liệu thử.
5. **nococoach giữ mảng học liệu và puzzle của HLV** (link chấm trên máy chủ, in A4/Word, trình chiếu). Theo nguyên tắc nocoedu tự đứng được, GĐ4 chỉ nên học cách làm link không cần tài khoản và in A4, không dựng lại thư viện học liệu.
6. **Một điểm cần lưu ý khi so "đang chạy":** nocofin đã có outbox gửi học phí sang nocoedu, nhưng nocoedu (main `4404a94`) **chưa có** `tichHop/ghiNhanHocPhi` / `huyHocPhi` theo hợp đồng trong `nocofin/docs/plans/2026-11-22-chuyen-quy-va-hoc-vien.md`. Luồng thu học phí giữa hai app vì thế chưa thông.
7. **Mảng phụ huynh (GĐ5) là chỗ nocoedu yếu nhất** (D1, D3, D5 đều ❌). Các bản để tham khảo: covua (OTP), dsc-club (API `/me/children/*`) và erpchess (vai trò parent qua RLS, chuông realtime).
8. **Những ô "?" cần Ops kiểm trên máy chủ**, vì đọc mã không ra được: sao lưu của covuaduongsinh và erpchess, production của nococoach, audit của nocofin/nococoach/erpchess. Nên điền trước khi chấm tiêu chí 3 và 4.

### A.4 Ô của NocoEdu mà kế hoạch này nhắm đổi

| Hàng                         | Hiện tại | Sau giai đoạn                                   | Bằng tính năng                       | Ghi chú                         |
| ---------------------------- | -------- | ----------------------------------------------- | ------------------------------------ | ------------------------------- |
| A2 Ngày nghỉ lễ              | ❌       | ✅ (L1, GĐ0–GĐ1)                                | L1                                   | Nút mở từ 01/01                 |
| A6 Bảo lưu                   | ❌       | ✅ (GĐ3)                                        | L4-1, L4-2                           | Bản ghi riêng, quá hạn mất buổi |
| A9 Phiếu báo, hoá đơn VietQR | 🟡       | ✅ (GĐ2)                                        | D1-09a, D1-11; biên nhận: L3-5       | Gửi tay (quyết định 27)         |
| A10 Bảng giá, giảm giá       | 🟡       | ✅ bảng giá và quà gắn gói; ưu đãi thêm: bỏ     | L3-1, L3-4                           | U2; D1-05b bỏ                   |
| A11 Đối soát sao kê          | ❌       | ✅ (1 tài khoản)                                | D1-08a, D1-08b                       | Chờ tiêu đề cột (T4)            |
| A12, A13 Sổ quỹ, thù lao     | 🟡       | ✅ khi L2 và L5 xong                            | L2-1…L2-3, L5-1, L5-2                | Thử song song EzyERP (U5)       |
| A14 KPI theo vai             | ✅       | ✅ (thêm giữ chân, tái tục, ghi nhận, dự báo)   | D1-03, D1-04, D1-07; ô "hôm nay": L1 |                                 |
| B1, B3, B4, B5, B6           | 🟡/❌    | ✅ (GĐ3)                                        | D2-00…D2-03, D2-09                   |                                 |
| B7 Chăm sóc nâng cao         | ❌       | ✅ (GĐ3)                                        | D2-04…D2-07, D2-12, D2-13            |                                 |
| B8 Sự kiện                   | ❌       | ✅ đăng ký, check-in, TRF; giữ ❌ bốc thăm      | D2-10a, D2-10b                       | Quyết định 21                   |
| C1 Buổi hôm nay              | 🟡       | ✅ (L1, L7, D3-01a)                             | L1, L7, D3-01a                       |                                 |
| C4 Giáo án                   | 🟡       | Giữ 🟡                                          | —                                    | D3-03 bỏ (quyết định 23)        |
| C5 Chứng nhận                | 🟡       | ✅ (GĐ5)                                        | D4-06                                | Tên viết tắt, Thầy ký           |
| C6 Học liệu, in              | ❌       | 🟡 (FEN, in A4; không PGN, trình chiếu)         | D3-05, D3-07                         |                                 |
| C7 Bài tập chấm máy chủ      | ❌       | 🟡 (thư viện); ✅ chỉ nếu làm D3-06             | D3-05, D3-06 (có điều kiện)          |                                 |
| C9 Rating, Lichess           | ❌       | Giữ ❌                                          | —                                    | Đã bỏ D3-08, D3-09              |
| D1 Cổng phụ huynh            | ❌       | ✅ (GĐ5, không hiện tiền)                       | D4-01, D4-03, D4-05                  | Quyết định 25, 26               |
| D2 Báo cáo công bố           | 🟡       | ✅ (GĐ5)                                        | D4-02                                |                                 |
| D4 Link thanh toán           | 🟡       | ✅ nếu làm D1-09b (có điều kiện)                | D1-09b                               |                                 |
| D5 Thông báo phụ huynh       | ❌       | 🟡 (gửi tay hàng loạt); ✅ chỉ nếu giao Zalo OA | D1-11; D4-04, D4-09 (có điều kiện)   | Quyết định 27                   |
| D6 Làm bài qua link          | ❌       | ✅ chỉ nếu làm D3-06                            | D3-06 (có điều kiện)                 |                                 |
| E7 Di động cho nhân viên     | 🟡       | ✅ (L7)                                         | L7 (Playwright 375–412 px)           |                                 |

### A.5 Ghi chú sau kiểm tra

- **A10:** covuaduongsinh có collection `SaleDiscounts` (phần trăm hoặc số tiền, thời hạn, giới hạn lượt, giảm tối đa), nhưng chỉ ở mảng bán hàng, chưa áp cho học phí. Vì vậy ô 🟡 là đúng.
- **E10:** EDU-14 §2 ghi nocofin "không chạy (chỉ còn mã)", trái với ô ✅. Ops xác nhận trước khi chấm tiêu chí 4.
- **C9:** giữ nguyên để so sánh. NocoEdu chủ động không làm (mục 8).

---

## Phụ lục B. Tham chiếu nguồn theo tính năng

Đường dẫn tương đối theo gốc từng repo. "ops" là `covuaduongsinh/apps/ops`. Tất cả chỉ để học ý tưởng.

| Mã                                   | Nguồn học                                                                                                                                                                                                                                                                                                                                                                                  | Chỗ NocoEdu liên quan                                                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N-01                                 | covuaduongsinh `apps/ops/src/lib/dedupe/refs.ts`                                                                                                                                                                                                                                                                                                                                           | `tests/server/edu-crm-backup.test.ts`, `BACKUP_TABLES`, `/lienHe/donQuaHan`                                                                                            |
| N-02                                 | —                                                                                                                                                                                                                                                                                                                                                                                          | `packages/app-plugin-mcp-server`, `mcp-generic-tools.ts`                                                                                                               |
| N-03                                 | —                                                                                                                                                                                                                                                                                                                                                                                          | `client/pages/edu/diem-danh/diem-danh-tab.tsx`, `server/routes/edu-nhan-xet.ts`, `client/pages/edu/format.ts`, `edu-ui-parts.tsx`                                      |
| N-04                                 | —                                                                                                                                                                                                                                                                                                                                                                                          | `client/pages/edu/home.tsx`, `server/routes/edu-crm-backup.ts`, `server/edu/reminders.ts`                                                                              |
| D1-01                                | ops `src/collections/SessionAdjustments.ts`, `src/access/index.ts`; dsc-club `docs/huong-dan-nhan-vien.md`                                                                                                                                                                                                                                                                                 | `server/edu/balance.ts`, `phan-bo-goi.ts`, `permissions.ts`, `bao-cao.ts`                                                                                              |
| D1-02a (gộp vào L3)                  | ops `src/collections/Payments.ts`, `src/lib/payments/void.ts`, `src/lib/codes/field.ts`; erpchess `supabase/migrations/20261026000021_billing.sql`; nocofin `database/main/migrations/202611220003_create_tuition.ts`                                                                                                                                                                      | `server/routes/edu-hoc-phi.ts`, `bao-cao.ts`, `edu-doi-soat.ts`, `edu-table-views.ts`, `edu-import-universal.ts`, `server/edu/lark/nap-hoc-phi.ts`, `lark/cap-nhat.ts` |
| D1-02b (gộp vào L3)                  | ops `src/lib/payments/receipt-html.ts`, `money-words.ts`, `src/app/phieu-thu/[id]/in/route.ts`                                                                                                                                                                                                                                                                                             | `client/pages/edu/hoc-vien-chi-tiet/in-phieu.tsx`                                                                                                                      |
| D1-03a/b                             | ops `src/lib/kpi/compute.ts`, `forRole.ts`, `report.ts`; dsc-club `.../bot/DscBotReports.java`                                                                                                                                                                                                                                                                                             | `server/edu/bao-cao.ts`, `so-du.ts`, `client/pages/edu/bao-cao.tsx`, `home.tsx`                                                                                        |
| D1-04a/b                             | ops `src/lib/operations/teaching-stats.ts`, `src/lib/kpi/compute.ts`; dsc-club `DscBotReports.java`, `.../domain/DscTuitionAllocation.java`                                                                                                                                                                                                                                                | `server/edu/phan-bo-goi.ts`, `phan-bo-doc.ts`, `bao-cao.ts`                                                                                                            |
| D1-05a/b (05a gộp vào L3)            | erpchess `20261026000021_billing.sql`, `apps/web/src/routes/a.$slug.billing.plans.tsx`, `a.$slug.billing.discounts.tsx`; ops `src/collections/TuitionPackages.ts`; nocofin `202611220003_create_tuition.ts`, `docs/plans/2026-11-22-chuyen-quy-va-hoc-vien.md`; dsc-club `.../entity/DscTuitionPackage.java`                                                                               | `shared/edu-goi-chuan.ts`, `server/routes/edu-hoc-phi.ts`, `edu-data.ts`, `edu-import-universal.ts`                                                                    |
| D1-06a/b (06b đã bỏ)                 | ops `src/collections/Refunds.ts`, `src/lib/kpi/compute.ts`; erpchess `20261026000021_billing.sql`; nocofin `docs/plans/2026-11-22-chuyen-quy-va-hoc-vien.md`                                                                                                                                                                                                                               | `server/edu/lark/nap-hoc-phi.ts`, `phan-bo-goi.ts`, `phan-bo-doc.ts`                                                                                                   |
| D1-07                                | ops `src/lib/operations/debt.ts`, `timetable.ts`, `src/collections/Holidays.ts`, `src/app/api/cron/notify-low-sessions`; dsc-club `DscBotReports.java`                                                                                                                                                                                                                                     | `server/edu/can-thu.ts`, `so-du.ts`, `reminders.ts`, `server/routes/edu-hoc-phi.ts`                                                                                    |
| D1-08a/b                             | ops `src/collections/BankTransactions.ts`, `src/lib/bank/reconcile-rules.ts`, `reconcile.ts`, `src/lib/imports/bank-transactions.ts`; covuaduongsinh `docs/BanGiao_DotL08-L25_26-11-26.md`                                                                                                                                                                                                 | `server/edu/so-du.ts` (`vietQrUrl`), `client/pages/edu/hoc-phi.tsx`                                                                                                    |
| D1-09a/b                             | erpchess `20261026000021_billing.sql`, `apps/site/src/app/pay/[token]/page.tsx`, `apps/site/src/lib/pay.ts`; ops `src/collections/TuitionNotices.ts`, `src/lib/payments/notice-idempotency.ts`                                                                                                                                                                                             | `client/pages/edu/hoc-vien-chi-tiet/phieu-bao/`, `server/routes/edu-phieu-bao.ts`                                                                                      |
| D1-10 (đã bỏ, quyết định 20)         | ops `src/collections/Enrollments.ts`, `src/lib/operations/enrollment.ts`, `student-enrollment.ts`; nocofin `docs/plans/2026-11-22-chuyen-quy-va-hoc-vien.md`                                                                                                                                                                                                                               | `server/edu/record-access.ts`, `eduHocVien.lopId`                                                                                                                      |
| D1-11                                | ops `src/collections/TuitionNotices.ts`, `src/lib/payments/notice-idempotency.ts`                                                                                                                                                                                                                                                                                                          | `docs/plans/2026-11-19-ke-hoach-phieu-bao-ky-hoc-phi.md` mục I, `phieu-bao/model.ts`, `svg.ts`                                                                         |
| D1-12                                | ops `lib/operations/hygiene.ts`                                                                                                                                                                                                                                                                                                                                                            | `server/edu/bao-cao.ts`                                                                                                                                                |
| D1-13 (gộp vào L1)                   | ops `lib/staff-queues.ts`                                                                                                                                                                                                                                                                                                                                                                  | `/trangChu/tomTat` (`server/routes/edu-bao-cao.ts`)                                                                                                                    |
| D2-00                                | —                                                                                                                                                                                                                                                                                                                                                                                          | `edu-data.ts`, `edu-import-universal.ts`, `client/pages/edu/tuyen-sinh.tsx`                                                                                            |
| D2-01                                | ops `src/collections/CareInteractions.ts`, `src/lib/crm/interactions.ts`, `src/collections/Leads.ts`, `src/collections/SurveyResponses.ts`; covuaduongsinh `apps/crm/src/app/actions/ghiNhanCham.ts`; erpchess `supabase/migrations/20261026000023_leads_chat.sql`                                                                                                                         | `server/routes/edu-lien-he.ts`, `tuyen-sinh.tsx`, `hoc-vien-chi-tiet/`                                                                                                 |
| D2-02a/b                             | ops `src/lib/leads/convert.ts`, `src/app/api/crm/leads/[id]/convert/route.ts`, `…/class-options/route.ts`, `…/stage/route.ts`, `src/lib/crm/leads.ts`; erpchess `20261026000023_leads_chat.sql`                                                                                                                                                                                            | `shared/edu-hoc-vien-status.ts`, `diem-danh-tab.tsx`, `edu-actions.ts`                                                                                                 |
| D2-03a/b                             | ops `src/lib/leads/web-submit.ts`, `src/lib/marketing/attribution.ts`, `src/lib/rate-limit.ts`; dsc-club `dsc-club-web-plugin/.../web/service/WebDscEventService.java`                                                                                                                                                                                                                     | `server/routes/edu-crm-backup.ts`, `server/config/api.ts`                                                                                                              |
| D2-04a/b                             | ops `src/lib/crm/care-queues.ts`, `risk.ts`, `onboarding.ts`; covuaduongsinh `apps/crm/src/lib/care-sla.ts`, `queue-priority.ts`, `playbooks.ts`, `apps/crm/src/app/hom-nay`                                                                                                                                                                                                               | `server/edu/reminders.ts`, `can-thu.ts`, `bao-cao.ts` (`nghiDai`), `home.tsx`                                                                                          |
| D2-05                                | ops `src/lib/dedupe/keys.ts`, `refs.ts`, `service.ts`, `scope.ts`, `src/collections/DedupeDecisions.ts`; covuaduongsinh `apps/crm/src/app/nghi-trung/gop`                                                                                                                                                                                                                                  | `server/routes/edu-actions.ts`, `server/edu/import-web.ts`, `server/edu/lark/ghi.ts`                                                                                   |
| D2-06                                | ops `src/collections/Students.ts`, `src/lib/students/churn.ts`, `src/lib/crm/care-queues.ts`, `kpi.ts`, `update-student-churn.ts`                                                                                                                                                                                                                                                          | `server/edu/sua-ban-ghi.ts`, `edu-data.ts`, `edu-import-universal.ts`, `import-web.ts`, `lark/cap-nhat.ts`                                                             |
| D2-07                                | ops `src/collections/Complaints.ts`, `src/lib/crm/complaints.ts`, `src/collections/SurveyResponses.ts`, `src/lib/crm/surveys.ts`, `kpi.ts`; covuaduongsinh `apps/crm/src/app/phan-anh`                                                                                                                                                                                                     | —                                                                                                                                                                      |
| D2-08                                | erpchess `supabase/migrations/20261026000022_notifications.sql`; ops `src/lib/crm/notifications.ts`                                                                                                                                                                                                                                                                                        | `server/edu/reminders.ts`, `server/providers/edu-reminders.ts`                                                                                                         |
| D2-09                                | ops `src/collections/MarketingCampaigns.ts`, `src/collections/Leads.ts`, `src/lib/marketing/performance.ts`, `link-lead.ts`, `attribution.ts`; covuaduongsinh `apps/crm/src/app/bao-cao/marketing`                                                                                                                                                                                         | `tuyen-sinh.tsx`                                                                                                                                                       |
| D2-10a/b                             | dsc-club `dsc-club-sdk/.../domain/DscRegistrationRules.java`, `.../entity/DscEventSetting.java`, `WebDscEventService.java`; ops `src/lib/events/registration.ts`, `lead-from-registration.ts`, `src/collections/TournamentRegistrations.ts`; covuaduongsinh `apps/pair/README.md`; erpchess `packages/chess-core/src/tournament.ts`                                                        | `server/routes/edu-actions.ts` (`DongYInput`)                                                                                                                          |
| D2-11                                | ops `src/lib/crm/care-queues.ts`, `src/collections/Notifications.ts`                                                                                                                                                                                                                                                                                                                       | `server/edu/reminders.ts`, `server/providers/edu-reminders.ts`                                                                                                         |
| D2-12                                | ops `src/lib/crm/lifecycle.ts`, `risk.ts`                                                                                                                                                                                                                                                                                                                                                  | —                                                                                                                                                                      |
| D2-13                                | ops `src/lib/crm/kpi.ts`                                                                                                                                                                                                                                                                                                                                                                   | `server/edu/bao-cao.ts`                                                                                                                                                |
| D3-01a/b                             | ops `src/collections/ClassSessions.ts`, `Classes.ts`, `src/lib/operations/teaching-stats.ts`; nocoedu `docs/lark/schema.md`                                                                                                                                                                                                                                                                | `server/edu/record-access.ts`, `permissions.ts`, `edu-doi-soat.ts`, `edu-ho-so-gv.ts`, `server/edu/lark/ghi.ts`                                                        |
| D3-02 (gộp vào L7)                   | ops `src/lib/operations/session-entry.ts`, `today-classes.ts`, `quick-attendance.ts`, `src/app/actions/buoiHoc.ts`                                                                                                                                                                                                                                                                         | `diem-danh-tab.tsx`, `edu-hoc-phi.ts`, `edu-noi-dung-buoi.ts`, `edu-bao-cao.ts`                                                                                        |
| D3-03 (đã bỏ, quyết định 23)         | ops `src/collections/CurriculumTemplates.ts`, `src/lib/operations/curriculum-templates.ts`, `session-planning.ts`; nococoach `packages/chess-core/src/lesson-plan.ts`                                                                                                                                                                                                                      | migration `202611180004_create_edu_kien_thuc.ts`                                                                                                                       |
| D3-04a (D3-04b đã bỏ, quyết định 24) | nococoach `server/coach/ai-drafts.ts`, `ai-draft-content.ts`, `server/routes/ai-drafts.ts`, `.agents/rules/nococoach.md`                                                                                                                                                                                                                                                                   | `server/routes/edu-nhan-xet.ts`, `server/edu/nhan-xet.ts`, `server/providers/edu-agent.ts`                                                                             |
| D3-05a/b                             | nococoach `packages/chess-core/src/fen.ts`, `puzzle.ts`, `svg.ts`, `content.ts`, `NOTICE`, `client/components/chess/chess-board.tsx`, `database/main/migrations/202611200001_create_library_items.ts`; erpchess `supabase/migrations/20261023000002_assignments_puzzles.sql`; ops `src/collections/Puzzles.ts`, `PuzzleSets.ts`, `PuzzleSetItems.ts`, `src/lib/imports/puzzles-lichess.ts` | `.github/workflows/ds-check.yml`                                                                                                                                       |
| D3-06                                | nococoach `server/coach/share-service.ts`, `server/routes/public-shares.ts`, `server/coach/rate-limit.ts`, `database/main/migrations/202611200004_create_share_links.ts`, `client/pages/student/attempt.tsx`; erpchess `20261023000002_assignments_puzzles.sql`; ops `src/lib/operations/puzzle-grading.ts`, `src/collections/PuzzleProgress.ts`                                           | `eduBuoiHoc.giaoBtvn`, `eduDiemDanh.daLamBtvn`                                                                                                                         |
| D3-07                                | nococoach `client/components/print/model.ts`, `print-sheet.tsx`, `client/pages/library/print.tsx`; covuaduongsinh `apps/fen2pdf/src/lib/layout.ts`, `print-model.ts`, `presets.ts`, `board-renderer.ts`                                                                                                                                                                                    | `client/pages/edu/hoc-vien-chi-tiet/in-phieu.tsx`                                                                                                                      |
| D3-10 (gộp vào L1)                   | ops `src/lib/operations/holidays.ts`, `sessions-bulk.ts`, `session-planning.ts`, `src/collections/Holidays.ts`                                                                                                                                                                                                                                                                             | LOPONE-12 L1                                                                                                                                                           |
| D4-01a/b                             | nocoedu PR #42 (`server/routes/edu-cong-phu-huynh.ts`, `server/edu/cong-phu-huynh.ts`, `client/pages/ph/index.tsx`); ops `src/access/parents.ts`, `src/lib/parent-portal.ts`, `tests/int/parent-isolation-attack.int.spec.ts`; dsc-club `.../web/service/WebDscPortalService.java`; nococoach `server/routes/public-shares.ts`                                                             | `client/routes.ts`, `server/edu/record-access.ts`, `edu-actions.ts` (`/phuHuynh/xoa`)                                                                                  |
| D4-02                                | ops `src/lib/progress-reports/publish.ts`, `src/collections/ProgressReports.ts`, `src/components/admin/progress-reports/PublishQueueClient.tsx`; dsc-club `docs/API.md` mục 2                                                                                                                                                                                                              | `server/routes/edu-nhan-xet.ts`                                                                                                                                        |
| D4-03a/b                             | covuaduongsinh `apps/web/src/app/[locale]/cong-phu-huynh/tien-do/[studentId]/page.tsx`; ops `src/lib/parent-portal.ts`, `parent-session-balance.ts`; dsc-club `docs/API.md` mục 2                                                                                                                                                                                                          | `server/routes/edu-ho-so.ts`, `phieu-bao/model.ts`, `server/edu/phan-bo-doc.ts`, `edu-kiem-tra.ts`, `edu-phieu-bao.ts`                                                 |
| D4-04                                | ops `src/collections/Notifications.ts`, `src/lib/notifications/send-core.ts`; Skill `@nocobase/app-plugin-notification` (`references/sending-notifications.md`)                                                                                                                                                                                                                            | `server/config/notification.ts`                                                                                                                                        |
| D4-05                                | ops `src/lib/renewals/submit.ts`, `process.ts`, `src/collections/RenewalRequests.ts`, `src/access/parents.ts`, `src/components/parent-portal/RenewalRequestButton.tsx`                                                                                                                                                                                                                     | `server/edu/can-thu.ts`                                                                                                                                                |
| D4-06                                | ops `src/collections/Certificates.ts`, `src/lib/promotions/certificate-code.ts`, `mask-name.ts`, `src/app/api/certificates/verify/route.ts`, `src/app/(payload)/admin/in-chung-nhan/[ma]/page.tsx`; erpchess `supabase/migrations/20261025000020_certificates.sql`, `apps/site/src/lib/verify.ts`, `apps/site/src/app/verify/[code]/page.tsx`                                              | `server/routes/edu-actions.ts` (`/hocVien/lenCap`), `edu-kiem-tra.ts`                                                                                                  |
| D4-07                                | ops `src/lib/promotions/mask-name.ts`, `src/app/api/certificates/verify/route.ts`; dsc-club `dsc-club-sdk/.../entity/DscEventRegistration.java`                                                                                                                                                                                                                                            | `server/routes/edu-actions.ts` (`/dongY/*`), `server/edu/bao-cao.ts`                                                                                                   |
| D4-09                                | ops `src/lib/notifications/zalo-provider.ts`, `token.ts`, `src/lib/otp/zalo-provider.ts`; Skill notification (`references/channel-and-provider-extensions.md`), notification-providers (`references/sms.md`)                                                                                                                                                                               | `server/config/notification.ts`, `server/config/secrets.ts`                                                                                                            |
| D4-10                                | ops `src/app/actions/parentAuth.ts`, `src/lib/otp/codes.ts`, `provider.ts`; dsc-club `docs/API.md` mục 1; `@nocobase/app-plugin-verification`                                                                                                                                                                                                                                              | `server/plugins.ts`, `server/config/auth.ts`                                                                                                                           |
| D4-11                                | erpchess `20261026000022_notifications.sql`; ops `src/collections/Notifications.ts`                                                                                                                                                                                                                                                                                                        | `eduLuatNhac` (D2-08)                                                                                                                                                  |
| D4-12                                | —                                                                                                                                                                                                                                                                                                                                                                                          | edu.md (quy tắc hạn lưu)                                                                                                                                               |
