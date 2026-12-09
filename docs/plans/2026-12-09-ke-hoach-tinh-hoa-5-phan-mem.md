# Kế hoạch bổ sung tinh hoa từ 5 phần mềm vào NocoEdu (09/12/2026)

Mã: COS Công nghệ cấp (đề xuất `PLAN-DSC-EDU-TINHHOA`) · Người viết: Trợ lý · Ngày: 2026-12-09 · Trạng thái: **Đã chỉnh theo 3 quyết định của chủ nhân (09/12/2026); chờ Thầy duyệt các câu còn mở (mục 10.2)**.

Gốc đối chiếu: nocoedu `main` `4404a94` (09/12/2026). Năm phần mềm để học, chỉ đọc, bản sao nông đã xoá sau khi đọc: covuaduongsinh `b09ea05`, dsc.edu.vn `f3dc444` cùng mã plugin dsc-club trên máy `2b65d8f`, nocofin `976be2d`, nococoach `b58c9cf`, erpchess `bc34654`. Nội dung tính năng lấy từ 4 báo cáo nghiên cứu (mỗi đợt một báo cáo) đã qua 4 phiếu phản biện; mọi điểm phản biện đã được áp vào bản này. Trợ lý đọc kế hoạch PLAN-DSC-EDU-LOPONE-12 và kế hoạch code L1 trên nhánh `origin/feat/lopone-l1` (chỉ đọc, trạng thái `a126022`, 14 commit, chưa có PR). Theo quyết định của chủ nhân ngày 09/12, LOPONE-12 là **gốc**; kế hoạch này chỉ bổ sung phần LOPONE-12 chưa có (mục 5.5).

Tài liệu gồm 10 mục và 2 phụ lục. Phụ lục A là bảng so sánh tính năng × nền tảng kèm tiêu chí chấm; Phụ lục B là tham chiếu nguồn theo từng tính năng.

---

## Tóm tắt

- **Mục đích:** NocoEdu tự đứng được khi Thầy so sánh 6 nền tảng rồi chốt một. Học ý tưởng của 5 app, viết lại theo quy ước NocoEdu. Không chuyển dữ liệu, không tắt app nào.
- **Ba quyết định của chủ nhân (09/12/2026) đã áp vào bản này:**
  1. **LOPONE-12 là gốc.** Kế hoạch này chỉ bổ sung phần LOPONE-12 chưa có. Các mục trùng đã bỏ hoặc gộp (bảng ở mục 5.5): D3-10 và D1-13 vào L1; D1-02 và D1-05a vào L3; D3-02 vào L7. Các tính năng còn lại dựng trên kết quả của L1 (route `POST /trangChu/homNay`, bảng `eduNgayNghi`, buổi hoãn/hủy) và theo các quyết định U1–U5 của LOPONE-12: cộng buổi theo đợt thu, không hoàn tiền khi nghỉ giữa gói, số phiếu theo bộ đếm của LOPONE.
  2. **Sổ quỹ và lương HLV làm trong NocoEdu** (L2, L5; U5 ngày 07/12). Không còn chỗ nào ghi "để nocofin lo". Giữ ghi chú rủi ro: nocofin nhập `thanhToan` không lọc trạng thái (mục 5.1).
  3. **Lên production:** mọi PR ghi tiền hoặc ghi buổi (kể cả migration đổi `eduThanhToan`, `eduGoiHoc`, `eduDiemDanh`) chỉ **gộp vào `main` sau lượt nhập Lark ngày 31/12/2026**. PR khác gộp bình thường. Mỗi PR có cột "Gộp khi" (ngay / sau 31/12) ở mục 6; quy tắc đầy đủ ở mục 5.6.
- **Điều kiện tiên quyết:** nhánh `feat/lopone-l1` (L1 của LOPONE-12, 14 commit, **chưa có PR**) phải được mở PR và **gộp vào `main` trước Đợt 0**. Lý do ở mục 5.5.
- **Cách làm:** Cách A, tuần tự 4 đợt: Quản lý–học phí–báo cáo → Tuyển sinh–chăm sóc → HLV hằng ngày → Phụ huynh. Mỗi tính năng là một PR nhỏ có test. Trước Đợt 1 có **Đợt 0**: 4 PR nền và sửa lỗi nhỏ.
- **Quy mô sau khi gộp:** 44 tính năng (tính theo mã gốc, cặp a/b tính một) và 58 PR: 42 PR chắc chắn, 16 PR có điều kiện (chỉ làm khi Thầy trả lời câu hỏi mở tương ứng; D4-12 tính là có điều kiện vì đi cùng D4-04). So với bản nháp đầu (48 tính năng, 65 PR) bớt 7 PR: D1-02a, D1-02b, D1-05a, D1-13, D3-02, D3-10 (gộp vào LOPONE-12) và D1-06b (bỏ vì không hoàn tiền). Bỏ 2 tính năng: đồng bộ Lichess và rating Glicko-2.

| Đợt                         | PR chắc chắn | PR có điều kiện | Cộng   |
| --------------------------- | ------------ | --------------- | ------ |
| 0 (nền)                     | 4            | 0               | 4      |
| 1 Quản lý, học phí, báo cáo | 10           | 3               | 13     |
| 2 Tuyển sinh, chăm sóc      | 14           | 2               | 16     |
| 3 HLV dùng hằng ngày        | 6            | 5               | 11     |
| 4 Trải nghiệm phụ huynh     | 8            | 6               | 14     |
| **Tổng**                    | **42**       | **16**          | **58** |

- **Không làm chậm DUO-80:**
  - PR chỉ đọc và PR không ghi tiền hay buổi gộp bình thường.
  - PR ghi tiền hoặc ghi buổi để mở, chưa gộp, tới hết lượt nhập Lark cuối ngày 31/12/2026.
  - Không sửa `server/edu/lark/*` trong 16–31/12.
- **So sánh sau mỗi đợt:** chạy 2 tuần trên bản thật, chấm 9 tiêu chí ở Phụ lục A.2, ghi biên bản `docs/plans/YYYY-MM-DD-ket-qua-so-sanh-dot-<n>.md`.

---

## 1. Bối cảnh và mục đích

CLB đang chạy song song nhiều nền tảng quản lý để **so sánh rồi chốt một nền tảng duy nhất**:

| Nền tảng                                    | Vai trò hiện tại                                                                                                                           |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| nocoedu (NocoBase template `2.0.0-beta.11`) | App học vụ chính. Đang nhận dữ liệu Lark theo DUO-80; HLV điểm danh trên đó từ 01/01/2027                                                  |
| covuaduongsinh (Next.js 15 + Payload 3)     | Monorepo ops/crm/lms/pair/sale/knowledge/fen2pdf. Phủ rộng nhất, nhưng Lark vẫn là gốc, dữ liệu ops chỉ tới 30/05                          |
| dsc.edu.vn (EzyPlatform) + plugin dsc-club  | Gần NocoEdu nhất về nghiệp vụ (FIFO, học bù, bảo lưu, báo cáo nháp rồi công bố)                                                            |
| nocofin (NocoBase 3)                        | Tài chính: sổ quỹ, thu học phí, outbox sang nocoedu. Sổ quỹ và lương HLV hiện cũng làm trong NocoEdu (LOPONE-12 U5); hai nơi thử song song |
| nococoach (NocoBase 3)                      | Học liệu HLV: FEN/PGN, puzzle, link chấm trên máy chủ, in A4, AI nháp                                                                      |
| erpchess (Vite/React + Supabase)            | Thiết kế học phí và tuyển sinh tốt: hoá đơn `/pay/token`, giảm giá, nhắc chống trùng, lead đặt học thử                                     |

NocoEdu đã vững ở lõi học vụ và số buổi:

- học viên, phụ huynh, đồng ý, lên cấp;
- cơ sở, lớp, lịch; điểm danh 6 trạng thái;
- gói buổi trừ theo thứ tự nộp (FIFO); đối soát; tab Cần thu; phiếu báo kỳ học phí;
- chương trình, kỹ năng, ma trận lỗ hổng; các báo cáo;
- sao lưu JSON; bảng dữ liệu kiểu Lark; nhập Lark; webhook NocoCRM; API ext chỉ đọc; MCP; AI chỉ đọc; nhắc việc web push.

NocoEdu còn yếu ở bốn chỗ:

- chứng từ và điều chỉnh tiền, buổi;
- chăm sóc và tuyển sinh có quy trình;
- màn hằng ngày của HLV trên điện thoại;
- toàn bộ trải nghiệm phụ huynh.

**Mục đích của kế hoạch:**

1. Lấp các khoảng trống thật sự cần, để khi so sánh NocoEdu được chấm trên cùng phạm vi nghiệp vụ với các app khác.
2. Giữ NocoEdu tự đứng: không phụ thuộc cứng vào app khác, không bê mã, không chuyển dữ liệu.
3. Sau mỗi đợt có số đo để Thầy quyết đi tiếp, sửa hướng hoặc dừng.

---

## 2. Mục tiêu, Không làm, Chống mục tiêu

### 2.1 Mục tiêu (đo được)

| #   | Mục tiêu                                                                                                    | Cách đo                                                                                                                                                                             |
| --- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Lấp các ô ❌/🟡 của NocoEdu ở Phụ lục A theo đợt (danh sách ở A.4)                                          | Sau mỗi đợt, đếm lại các hàng A–D có bằng chứng (PR, ảnh, test)                                                                                                                     |
| M2  | Mỗi tính năng là một PR nhỏ có test, CI `pnpm check` xanh, chạy cả job Postgres 16 khi chạm phạm vi dữ liệu | 100% PR đã gộp; số PR phải hoàn tác bằng 0                                                                                                                                          |
| M3  | Không làm lệch DUO-80                                                                                       | Không PR nào ghi tiền hoặc ghi buổi nằm trên `main` trước lượt nhập Lark cuối 31/12; lượt đó chạy không lỗi, bảng lệch số dư không phát sinh dòng mới do tính năng của kế hoạch này |
| M4  | Không lộ dữ liệu trẻ em                                                                                     | Bộ test cách ly và phạm vi (theo vai, theo gia đình) xanh; log, web push, MCP, AI không có tên hay SĐT (test riêng)                                                                 |
| M5  | Có biên bản so sánh sau mỗi đợt                                                                             | 4 biên bản, mỗi biên bản chấm đủ 9 tiêu chí của Phụ lục A.2                                                                                                                         |

### 2.2 Không làm

- **Chuyển dữ liệu** giữa các app, hoặc tắt app nào.
- **Do LOPONE-12 làm, không làm lại ở đây:** sổ quỹ, phiếu chi, chuyển quỹ (L2); lương HLV theo buổi cộng thưởng sĩ số (L5); thu học phí nhiều đợt, bảng gói, quà theo gói, biên nhận, hủy phiếu thu (L3); lịch nghỉ, hoãn/hủy buổi, hộp "hôm nay" (L1); bảo lưu, nghỉ hẳn, danh sách chờ (L4); "Hôm nay của tôi" cho HLV (L7). Bảng đối chiếu ở mục 5.5.
- **Ngoài phạm vi cả hai kế hoạch:** báo cáo lãi lỗ, dòng tiền ròng, tài chính giải đấu (hiện ở nocofin `finTournaments`).
- **Tích hợp:** endpoint `tichHop/ghiNhanHocPhi`, `huyHocPhi`, `timHocVien` cho nocofin. Đây là tích hợp, không phải tinh hoa; khi đã chốt nền tảng mới làm, dùng lại service thu đợt của L3 và D1-06a.
- **Học phí, đã có quy tắc hoặc có kế hoạch khác:**
  - chu kỳ học phí có hạn theo ngày;
  - ghim buổi vào kỳ bằng tay;
  - bảo lưu theo khoảng ngày (đã nằm trong LOPONE-12 L4);
  - hoàn tiền khi nghỉ giữa gói (LOPONE-12 mục 7 #2 chốt không hoàn tiền; D1-06b đã bỏ);
  - bảng gói, hủy phiếu, biên nhận, số phiếu (LOPONE-12 L3);
  - trang xem nhật ký kiểm toán;
  - xuất XLSX;
  - ảnh bill đính kèm phiếu thu;
  - đa tiền tệ, hoá đơn điện tử VAT.
- **Tuyển sinh, chăm sóc:**
  - trình dựng landing page, lead magnet;
  - Meta Pixel/CAPI;
  - chat trong app;
  - AI soạn tin win-back;
  - nhãn khách hàng; phân việc tự động.
- **Giải đấu:** bốc thăm Thụy Sĩ trong NocoEdu (dùng ds-pair hoặc Swiss-Manager qua TRF).
- **Học liệu, HLV:**
  - kho puzzle Lichess đầy đủ;
  - trình xem PGN, slide bài giảng, trình chiếu;
  - engine và bàn cờ GPL;
  - token OAuth Lichess;
  - lớp học realtime;
  - kế hoạch buổi riêng cho từng HV;
  - huy hiệu, quà đổi Sao;
  - xuất docx/PDF từ máy chủ;
  - AI soạn bộ bài.
- **Phụ huynh, học viên:**
  - tài khoản phụ huynh bằng mật khẩu, hoặc phụ huynh thành user Better Auth;
  - kênh email cho phụ huynh;
  - tin chăm sóc hay marketing gửi tự động không qua duyệt;
  - chia sẻ phiên đăng nhập giữa các app;
  - tài khoản cho học viên;
  - web push cho phụ huynh.
- **Bỏ theo quyết định 09/12:** D1-06b (không hoàn tiền).
- **Bỏ sau phản biện:** D3-08 (đồng bộ Lichess, thi đua) và D3-09 (rating Glicko-2). Lý do ở mục 6.4.

### 2.3 Chống mục tiêu: những điều khiến kế hoạch thất bại dù phần mềm vẫn chạy

| #   | Điều phải tránh                                                                                                                           | Dấu hiệu sớm                                                               |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| C1  | **Phụ thuộc cứng app khác.** Tính năng chỉ chạy được khi nocofin, NocoCRM, ds-pair hay ds-lms đang chạy                                   | Route gọi HTTP sang app khác trong luồng chính; test cần app khác          |
| C2  | **Bê mã** của 5 app, kể cả mã MIT, hoặc chép chuỗi giao diện và bố cục đặc trưng                                                          | Diff có khối giống hệt nguồn; thiếu NOTICE                                 |
| C3  | **Kéo vào giấy phép copyleft:** chessground, chessops, stockfish, `@lichess-org/pgn-viewer`, tournament-pairings, asset Lichess (AGPL)    | CI chặn license đỏ; `pnpm-lock.yaml` có tên bị cấm                         |
| C4  | **Lộ dữ liệu trẻ em:** HLV thấy lớp khác; phụ huynh thấy con nhà khác; tên hay SĐT trong log, web push, MCP, AI, `/api/ext`               | Test phạm vi thiếu ca "đổi id"; web push có `names`                        |
| C5  | **Làm chậm hoặc hỏng DUO-80:** sửa `import-lark` trong 16–31/12; ghi tiền hoặc buổi gộp vào `main` trước lượt nhập cuối, gây lệch hai lần | PR chạm `server/edu/lark/*` trước 01/01                                    |
| C6  | **Hai cách tính cho cùng một con số:** FIFO, "Cần thu", danh sách trạng thái có mặt hoặc vắng                                             | `<= 2` hoặc `['co_mat','hoc_bu']` viết tay; hàm tính kỳ thứ hai            |
| C7  | **Làm hai lần** với LOPONE-12, PR #61, nocofin                                                                                            | Hai bảng gói, hai sổ hủy phiếu, hai hàng đợi gửi phụ huynh                 |
| C8  | **Sửa số dư ngoài `moveBalance`; sửa hoặc xoá dòng sổ tiền**                                                                              | `updateOne` trên cột tiền hoặc số buổi                                     |
| C9  | **Phình phạm vi:** làm PR cỡ L trước khi câu hỏi mở được trả lời; PR không test                                                           | PR > 1 tính năng; tính năng "có điều kiện" bắt đầu khi chưa có câu trả lời |
| C10 | **So sánh không công bằng:** đo trên dữ liệu khác nhau, chỉ đếm số tính năng                                                              | Biên bản thiếu tiêu chí 2 (đúng số) và 3 (bảo vệ dữ liệu)                  |

---

## 3. Ràng buộc và quy ước NocoEdu phải theo

Các mục dưới đây là **mặc định cho mọi PR**. Phần tính năng ở mục 6 chỉ ghi điểm riêng, không nhắc lại.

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

**Tiền và số buổi**

- Số dư chỉ đổi qua `moveBalance`.
- **Cộng buổi theo đợt thu (LOPONE-12 U1):** buổi của một gói được cộng theo từng đợt thu; mỗi học viên có hai số, "đang học" (`soBuoiConLai`) và "chờ cộng". Mọi tính năng đọc hoặc ghi số buổi dùng service của L3, không viết cách tính thứ hai.
- **Không hoàn tiền khi nghỉ giữa gói** (LOPONE-12 mục 7 #2).
- **Số chứng từ** (phiếu thu, chi, chuyển quỹ, đề nghị thu) cấp bằng bộ đếm an toàn trong transaction của L3 (mục 9.1 #4).
- Quy tắc phân bổ FIFO chỉ nằm ở `server/edu/phan-bo-goi.ts`.
- "Cần thu" một nguồn: `can-thu.ts`, `balanceBand`, `LOW_BALANCE_THRESHOLD`.
- Trạng thái có mặt, vắng, miễn trừ chỉ lấy từ `PRESENT_STATUSES`, `ABSENT_STATUSES`, `FREE_STATUSES` hoặc helper của chúng; không viết danh sách tay.
- Tiền là số nguyên VND; ngày dạng `YYYY-MM-DD` theo giờ Việt Nam; dòng sổ tiền chỉ ghi thêm, hủy bằng thông tin hủy hoặc dòng đảo.

**Dữ liệu trẻ em**

- Lưu tối thiểu: tên và năm sinh. Log và nhật ký chỉ có id và mã.
- Web push chỉ gửi số đếm.
- Bảng nhạy cảm vào danh sách chặn MCP (N-02); không đưa vào `/api/ext` hay 5 AI tool.
- Xuất CSV qua `csvCell` và ghi một dòng `eduXuatDuLieuNhatKy`.
- **Route công khai** là ngoại lệ có chủ đích của `auth.required()`, ghi rõ trong `.agents/rules/edu.md`. Làm theo mẫu `public-shares` của nococoach:
  - `security: []`, `bodyLimit`;
  - `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`;
  - token lưu dạng băm SHA-256;
  - giới hạn tần suất qua helper dùng chung (mục 9.1), IP lấy bằng `Auth.clientAddress` kèm `trustedProxies`;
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

- Mỗi tính năng có kế hoạch riêng `docs/plans/YYYY-MM-DD-ke-hoach-<slug>.md` bằng tiếng Việt, và cập nhật `.agents/rules/edu.md`.
- Mã giữ tiếng Anh; câu chữ giao diện tiếng Việt.

---

## 4. Các cách đã cân nhắc

| Cách                                 | Mô tả                                                                    | Được                                                                                                                                  | Mất                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **A. Tuần tự từng mảng** (được chọn) | Làm hết mảng ưu tiên cao rồi mới sang mảng sau, mỗi tính năng một PR nhỏ | Ưu tiên rõ theo giá trị cho CLB (tiền và báo cáo trước). Ít xung đột `BACKUP_VERSION` và seed quyền. Sau mỗi đợt có thứ đủ trọn để đo | Mảng phụ huynh đến cuối. Vài việc gấp của HLV (dạy thay từ 01/01) bị xếp sau          |
| B. Mỏng trước, sâu sau               | Mỗi mảng làm một bản tối thiểu, rồi quay lại đào sâu                     | Sớm có điểm so sánh ở cả 4 mảng                                                                                                       | Nhiều bản dở, migration phải sửa lại, khó đo "đúng số"; dễ phình phạm vi              |
| C. Bảng so sánh trước                | Chấm hết 6 nền tảng rồi mới quyết làm gì                                 | Quyết định dựa trên số                                                                                                                | NocoEdu bị chấm ở trạng thái thiếu nên thiên lệch; chậm; còn nhiều ô "?" cần Ops kiểm |

**Chọn A**, kèm một bản rút gọn của C làm **Phụ lục A** (bảng so sánh và 9 tiêu chí), cập nhật sau mỗi đợt. Lý do:

- Thầy đã chọn A.
- A giữ được thứ tự giá trị.
- Bảng so sánh vẫn có ngay từ đầu để định hướng, và được chấm lại sau mỗi đợt trên dữ liệu thật.

Để bù chỗ yếu của A, kế hoạch thêm ba ngoại lệ nhỏ có chủ đích (chờ Thầy duyệt ở CH3):

1. **Đợt 0** (4 PR cỡ S) làm ngay.
2. **D3-01a** (đổi GV, dạy thay) kéo lên trước 01/01/2027.
3. **D4-02** (phát hành nhận xét) được phép làm sớm vì độc lập.

---

## 5. Ranh giới và phối hợp

### 5.1 Sổ quỹ, lương HLV và nocofin

- **NocoEdu lo (quyết định 2, theo U5 của LOPONE-12 ngày 07/12):** sổ quỹ, phiếu chi, chuyển quỹ (L2); lương HLV theo buổi cộng thưởng sĩ số, kỳ lương, chi lương thành phiếu chi (L5). Kế hoạch này không làm lại và không đẩy sang nocofin.
- **EzyERP thử song song** (PLAN-DSC-ERP-13): sổ quỹ và bảng lương NocoEdu có nút xuất CSV theo tháng để đối chiếu; sau thời gian thử Thầy chọn một nơi làm sổ gốc (LOPONE-12 U5).
- **Phần học viên của kế hoạch này dựng trên L2 và L3:**
  - đề nghị thu (D1-09a) thu qua service thu đợt của L3 nên tự vào sổ quỹ;
  - đối soát sao kê (D1-08) khớp giao dịch với học viên rồi ghi phiếu thu của L3;
  - doanh thu ghi nhận theo buổi (D1-04b) là báo cáo, không phải căn cứ tính lương (lương do L5 tính từ công).
- **Hợp đồng đọc hiện có:** nocofin đọc `thanhToan`, `goiHoc`, `hocVien`, `coSo`, `lop` qua record API bằng khoá của vai `edu_ke_toan` (nocofin `server/nocoedu/client.ts`, `server/finance/tuition-import.ts`). Vì vậy:
  - Mỗi PR thêm trạng thái hoặc đổi nghĩa cột tiền phải có mục "Tác động lên nocofin" trong mô tả PR.
  - **Không sửa nocofin** trong các PR này, chỉ ghi chú cho lần so sánh.
  - **Rủi ro đã biết, giữ nguyên:** nocofin nhập `thanhToan` **không lọc trạng thái**. Phiếu đã hủy (L3) và gói đã hủy (D1-06a) vì thế vẫn lọt vào báo cáo thu của nocofin cho tới khi nocofin lọc `trangThai='hieu_luc'` và bỏ gói `da_huy`. Thu theo đợt (U1) cũng làm một gói có nhiều dòng `thanhToan`. `thanhTien` giữ nghĩa "số phải thu sau giảm".
- **Endpoint chưa có:** `tichHop/ghiNhanHocPhi`, `huyHocPhi` theo `nocofin/docs/plans/2026-11-22-chuyen-quy-va-hoc-vien.md` **chưa có** trên `main`, nên luồng thu học phí giữa hai app chưa thông. Không làm trong kế hoạch này.
- **Cần Ops xác nhận:** nocofin có đang chạy không. EDU-14 §2 ghi "không chạy (chỉ còn mã)", còn Phụ lục A hàng E10 ghi "production từ 21/11". Phải rõ điểm này trước khi chấm tiêu chí 4.
- **Zalo OA:** kế hoạch nocofin (dòng 102) cũng định "nhắc phụ huynh qua Zalo/SMS". Chỉ **một** app được giữ OA (CH19).

### 5.2 NocoCRM

- Thầy đã chọn làm tuyển sinh và chăm sóc **thẳng trong NocoEdu**.
- Webhook `/edu/crm/lead-sync` được **giữ làm alias** của cổng tiếp nhận mới (D2-03a). Alias không bắt cờ đồng ý vì NocoCRM không gửi dữ liệu này.
- Không đồng bộ dữ liệu sang NocoCRM.
- PR #61 §2 ghi NocoCRM hiện không chạy, nhưng bối cảnh của Thầy nói NocoCRM đang gửi lead: cần Ops xác nhận. Dù thế nào cũng giữ alias.
- Trùng chức năng với ds-crm (Hôm nay, phản ánh, gộp trùng) và EzyCRM: chấp nhận chạy song song để so sánh.
- **L6 của LOPONE-12** (lead chốt ở NocoCRM → danh sách chờ) đi qua cùng cổng tiếp nhận D2-03a, không dựng webhook thứ hai.

### 5.3 DUO-80 (chuyển Larkbase sang NocoEdu)

| Mốc DUO-80                                                                                    | Ràng buộc cho kế hoạch này                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Đợt 1: 10–15/12 nhập Lark                                                                     | L1 đã gộp trước Đợt 0; chỉ làm Đợt 0 và PR không ghi tiền hay buổi                                                                                                                                                       |
| Đợt 1a: 16–31/12, cập nhật Lark hằng tuần đến 31/12                                           | **Không sửa** `server/edu/lark/*`. Nếu cần quy tắc "bỏ qua dòng đã hủy hoặc đã gộp" thì phối hợp DUO-81, không tự sửa                                                                                                    |
| COS Đào tạo hướng dẫn HLV trước 25/12                                                         | N-03 (sửa ngưỡng, đếm có mặt) nên lên production trước 25/12; màn "Hôm nay của tôi" (L7, gồm phần D3-02) làm sau MVP nên HLV dùng tab Điểm danh hiện có (đã cập nhật bởi L1)                                             |
| 31/12: lượt nhập cuối                                                                         | Sau mốc này mới **gộp vào `main`** mọi PR ghi tiền hoặc ghi buổi: D1-01, D1-06a, D1-09a, D2-02a, D2-06, D2-05 và các PR phụ thuộc chúng (danh sách đầy đủ ở mục 5.6); L3 của LOPONE-12 theo lịch riêng (từ khoảng 04/01) |
| 01/01/2027: HLV điểm danh trên NocoEdu                                                        | D3-01a nên có trước mốc này (CH3); nếu chưa có thì QLCS điểm danh hộ                                                                                                                                                     |
| Từ 15/01/2027                                                                                 | D1-10 (ghi danh nhiều lớp), nếu có nhu cầu                                                                                                                                                                               |
| DUO-80 đợt 2: thay 6 tự động hoá Lark bằng bot báo tin                                        | Gộp với D2-08 thành **một** cơ chế nhắc                                                                                                                                                                                  |
| Nhóm C và D của DUO-80 (Tương tác PH, Interaction Lead, Trial lesson, Bài học, Nick Lichess…) | Chỉ xuất lưu trữ. Bảng mới có `externalId` để nhập sau nếu Thầy muốn (CH13)                                                                                                                                              |

### 5.4 PR #61 (PLAN-DSC-EDU-14)

- **Phần A (bảng kiểu Lark):**
  - Danh sách mới dùng `DataTable`/table-views.
  - Theo quy tắc "không sửa tại ô với tiền, học phí, số buổi": mọi thao tác tiền và buổi đi qua form có kiểm quyền và audit.
  - A2 (sửa ô trực tiếp) đụng đường sửa trạng thái HV của D2-06: sửa ô trạng thái sang nghỉ phải mở dialog lý do.
  - A7 (Kanban): D2-02 dùng lại Kanban sẵn có, không viết Kanban mới.
  - A8 (view Lịch): D2-10a không dựng lịch riêng.
- **Phần B (gộp nococoach, ds-knowledge, nocotour vào NocoEdu)** đang hoãn. D3-03, D3-05, D3-06, D3-07 và D2-10b chồng lên đợt 3 của Phần B, nên cần cập nhật PR #61 để không làm hai lần. Bảng Phần B ghi ds-lms "giữ riêng" làm app học viên; điều này đụng D3-06 (CH8).
- EDU-14 đề xuất dồn các mục L chưa làm của ds-ops về NocoEdu. L04, L06, L08 tương ứng D1-01, D1-02, D1-08.

### 5.5 PLAN-DSC-EDU-LOPONE-12 là gốc (quyết định 1, 09/12/2026)

`docs/plans/2026-12-07-ke-hoach-hoc-tu-lopone-dua-vao-nocoedu.md` (Thầy duyệt 07/12, "duyệt luôn và triển khai ngay") và `2026-12-07-ke-hoach-code-lopone12-l1.md` nằm trên nhánh `feat/lopone-l1` (chỉ đọc, không sửa). Phụ lục `2026-12-08-mau-so-quy-tam-thang-1-2027.md` chưa thấy trên nhánh này.

**Nguyên tắc:** LOPONE-12 là gốc. Kế hoạch này chỉ bổ sung phần LOPONE-12 chưa có, dựng trên L1 đã gộp, và theo các quyết định đã chốt của nó:

- U1: cộng buổi theo đợt thu (đợt 1 sau buổi học thử, đợt sau khi số buổi của đợt trước về 0);
- U2: quà gắn gói, người thu không chọn ưu đãi, không ưu đãi thêm trong MVP;
- U3: nội dung biên nhận;
- U4: bảo lưu tối đa 6 tháng, tính cho đợt nộp gần nhất;
- U5: sổ quỹ và lương HLV làm trong NocoEdu, EzyERP thử song song;
- U6: sổ quỹ bắt đầu 01/01/2027;
- mục 7 #2: không hoàn tiền khi nghỉ giữa gói.

#### Điều kiện tiên quyết: L1 gộp trước Đợt 0

- Nhánh `feat/lopone-l1` (14 commit, `a126022`, **chưa có PR**) phải được **mở PR và gộp vào `main` trước Đợt 0**. Nhánh tách từ `main` cũ (`bdbf829`), cần cập nhật theo `main` hiện tại (`4404a94`, đã có DUO-81, PR #69–#73) và rà xung đột, nhất là `server/edu/lark/ghi.ts` và các test điểm danh.
- **Lý do:** L1 viết lại các tệp mà Đợt 0 và các PR sau cùng chạm: `client/pages/edu/home.tsx` (N-04), `client/pages/edu/diem-danh/` (N-03, D2-02a), `server/edu/balance.ts` (D1-01). Mọi đợt sau dựng trên `POST /trangChu/homNay`, bảng `eduNgayNghi`, trạng thái buổi `hoan` và `huy`, bảng `eduDiemDanhNhatKy` của L1.
- **L1 là ngoại lệ có chủ đích của quy tắc "sau 31/12" (mục 5.6):** L1 có 3 migration (`eduDiemDanhNhatKy` mới, cột hoãn/hủy của `eduBuoiHoc`, `eduNgayNghi` mới), không đổi cấu trúc `eduThanhToan`, `eduGoiHoc`, `eduDiemDanh` và không đổi số dư. Lịch gộp L1 theo bản thử Thầy duyệt của LOPONE-12; hai kế hoạch của LOPONE ghi hai mốc khác nhau (22/12 và 29–30/12), COS chốt.

#### Bảng mục trùng → mục LOPONE-12 tương ứng

| Mục của kế hoạch này                            | Mục LOPONE-12 tương ứng                                     | Xử lý                                            | Phần còn lại chuyển cho LOPONE hoặc tính năng khác                                                                                       |
| ----------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| D3-10 Lịch nghỉ lễ, hủy/dời buổi                | L1: `eduNgayNghi`, hoãn/hủy buổi, buổi bù                   | **Bỏ**                                           | Dev L1 và QA kiểm đủ các điểm ghi ở mục D3-10                                                                                            |
| D1-13 Hộp việc cần làm                          | L1: 4 ô "hôm nay", `POST /trangChu/homNay`, checklist cơ sở | **Gộp vào L1**                                   | Ô "dữ liệu cần hoàn thiện" (D1-12) và "đề nghị thu quá hạn" (D1-09a) do PR của hai tính năng đó thêm một dòng đếm vào `/trangChu/homNay` |
| D1-02a Số phiếu, hủy phiếu                      | L3: hủy phiếu thu gần nhất, số phiếu theo bộ đếm (§6)       | **Gộp vào L3**                                   | Danh sách mọi chỗ cộng tiền phải lọc phiếu hủy, lark `ganLai` và `cap-nhat` bỏ qua phiếu hủy, test khôi phục sao lưu (xem mục D1-02a)    |
| D1-02b Biên lai, tiền bằng chữ                  | L3: biên nhận 80 mm và A5, nội dung theo U3                 | **Gộp vào L3**                                   | Bộ test đọc số tiền tiếng Việt (xem mục D1-02b)                                                                                          |
| D1-05a Bảng giá, bán theo bảng giá              | L3: bảng gói có ngày hiệu lực (§6, §7c)                     | **Gộp vào L3**                                   | Tên bảng, chặn nhập giá tự do, chặn ở nhập CSV đa năng (xem mục D1-05a)                                                                  |
| D3-02 "Buổi hôm nay" trên điện thoại            | L7: "Hôm nay của tôi" cho HLV                               | **Gộp vào L7**                                   | Phần bổ sung (lưu một lần, soạn nhanh, nhận xét) ghi ở mục D3-02                                                                         |
| D1-06 Hủy gói, hoàn tiền                        | Mục 7 #2 (không hoàn tiền), L4 (nghỉ hẳn)                   | D1-06a **giữ và sửa** cho khớp U1; D1-06b **bỏ** | Hủy gói chỉ trừ phần buổi đã cộng, bỏ các đợt "chờ cộng"                                                                                 |
| D1-09a, D1-04b, D1-07                           | L3, U1: thu theo đợt, buổi "chờ cộng"                       | **Giữ, sửa cho khớp**                            | D1-09a thu qua service thu đợt của L3; D1-04b tính giá buổi theo đợt; D1-07 tính cả đợt "chờ cộng"                                       |
| D1-08 Đối soát sao kê, D2-09 chi phí chiến dịch | L2: sổ quỹ, phiếu chi                                       | **Giữ, dựng trên L2/L3**                         | D1-08 ghi phiếu thu qua L3 vào quỹ ngân hàng của L2; D2-09 tham chiếu phiếu chi của L2, không dựng bảng chi phí riêng                    |
| D3-01a, D3-01b Đổi GV, giờ dạy                  | L5: công HLV tính từ buổi đã dạy                            | **Giữ, nối với L5**                              | `hlvId` thực dạy là đầu vào của công; đổi GV sau khi kỳ lương khóa bị chặn theo quy tắc của L5                                           |
| D2-03a, D2-02a Cổng tiếp nhận, hẹn học thử      | L4: danh sách chờ; L6: lead chốt → danh sách chờ            | **Phối hợp, không trùng**                        | Một cổng tiếp nhận cho L6 và D2-03a; D2-02a chỉ lo liên hệ đã có lớp để hẹn học thử, danh sách chờ (chưa có lớp) thuộc L4                |
| A6 Bảo lưu                                      | L4                                                          | Ngoài kế hoạch này                               | —                                                                                                                                        |
| Số chứng từ (9.1 #4)                            | §6: bộ đếm an toàn trong transaction                        | **Theo LOPONE**                                  | Ghi chú cho Dev L3 về bộ đếm sau khôi phục (mục 9.1 #4)                                                                                  |

**Hai điều Dev L3 cần biết, phát hiện khi đối chiếu:**

1. LOPONE-12 §6 gọi danh mục gói có ngày hiệu lực là `eduGoiHoc`, nhưng `eduGoiHoc` trong `main` hiện là bảng gói **đã bán** của từng học viên (nocofin đọc, `thanhTien` = "số phải thu sau giảm"). Nên đặt tên khác (gợi ý `eduBangGia`) hoặc ghi rõ nếu mở rộng bảng cũ. Kế hoạch này gọi chung là "bảng gói của L3".
2. Lệnh khôi phục sao lưu không ghi đè dòng trùng id, nên bộ đếm số phiếu có thể thấp hơn số đã khôi phục. Cần một test "khôi phục rồi ghi tiếp vẫn ra đúng số kế tiếp". Quyết định cách đếm theo LOPONE.

**PR #42** (cổng phụ huynh cũ, migration `202611160005`, bảng `eduCongPhuHuynh`) còn mở, lệch xa `main`, và trả cả nhận xét nháp. D4-01 thay thế nó; đề xuất đóng PR #42 (CH22).

Trên máy còn thấy nhánh `feat/edu14-goi-mac-dinh` và `feat/edu14-trang-thai-hoc-vien` (chỉ thấy tên nhánh). Kiểm trùng với L3 (bảng gói) và D2-06 trước khi làm.

### 5.6 Khi nào gộp vào `main` (quyết định 3, 09/12/2026)

- **Ghi tiền:** tạo, sửa, hủy dữ liệu của `eduThanhToan`, `eduGoiHoc`, `eduNopSach`, phiếu thu từ đề nghị thu, sổ quỹ.
- **Ghi buổi:** đổi `soBuoiConLai`, `eduSoDuNhatKy`, `eduDiemDanh` hoặc trạng thái buổi, qua `moveBalance` hoặc `saveAttendanceRow`.
- **Migration đổi cấu trúc** các bảng trên cũng tính là ghi tiền hoặc ghi buổi.
- **PR ghi tiền hoặc ghi buổi chỉ gộp vào `main` sau lượt nhập Lark cuối ngày 31/12/2026.** Trước đó giữ PR mở (có thể ở trạng thái draft), CI xanh, rebase theo `main`; số migration và `BACKUP_VERSION` lấy lúc gộp.
- **PR khác gộp khi xong QA.** PR phụ thuộc một PR "sau 31/12" cũng chờ; cột "Gộp khi" ghi rõ.
- **Chạm `server/edu/lark/*`:** không gộp trước 01/01 (C5), nên các PR đó cũng nằm trong nhóm "sau 31/12".
- **L1 là ngoại lệ có chủ đích** (mục 5.5). L2–L7 của LOPONE-12 theo lịch riêng đã nằm sau 31/12.

| PR chờ tới sau 31/12   | Lý do                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| D1-01                  | ghi buổi (`eduSoDuNhatKy`, `moveBalance`)                                                 |
| D1-06a                 | ghi tiền và buổi (gói `da_huy`, `moveBalance`); sau L3                                    |
| D1-09a                 | ghi tiền và buổi qua service thu đợt của L3; sau L3                                       |
| D1-09b                 | phụ thuộc D1-09a                                                                          |
| D2-06                  | đổi trạng thái học viên, chạm `lark/cap-nhat.ts` và import                                |
| D2-02a, D2-02b         | tạo học viên học thử, sổ điểm danh nhận học viên học thử (`eduDiemDanh`); phụ thuộc D2-06 |
| D2-09                  | phụ thuộc D2-02b                                                                          |
| D2-05                  | chạm `lark/ghi.ts`                                                                        |
| D1-05b, D1-08a, D1-08b | có điều kiện; ghi tiền; sau L3 (D1-08 sau cả L2)                                          |
| D1-06b                 | đã bỏ                                                                                     |
| D1-10                  | có điều kiện; ghi buổi; chỉ sau 15/01/2027                                                |

Thứ tự gộp gợi ý sau 31/12: L3 của LOPONE-12 trước (nền cho phần học phí) → D1-01 → D1-06a → D1-09a (và D1-09b nếu làm) → D2-06 → D2-02a → D2-02b → D2-09 → D2-05, rồi tới các PR có điều kiện.

PR "ngay" nhưng đáng chú ý: D3-01a đổi `eduBuoiHoc.hlvId` (không đổi số buổi, điểm danh hay tiền, không có migration trên các bảng ở trên); D3-03 ghi `eduBuoiHoc.khungBaiId` của buổi dự kiến. Nếu khi làm hai PR này đụng vào số buổi hoặc điểm danh thì chuyển sang "sau 31/12".

---

## 6. Bốn đợt triển khai

**Cách đọc:**

- **Cỡ.** S: một route hoặc một màn, không bảng mới hoặc chỉ thêm cột. M: 1–2 bảng, hoặc thay đổi cắt ngang vừa phải. L: nhiều bảng, bề mặt công khai hoặc đổi phạm vi dữ liệu; nên tách PR.
- **Nhãn:**
  - **[bổ sung sau kiểm tra]**: mục do phản biện phát hiện là còn thiếu;
  - **[chuyển từ Đợt X]**: giữ mã gốc để tra ngược;
  - **[có điều kiện: CHn]**: chỉ làm khi Thầy trả lời câu hỏi mở số n.
  - **[gộp vào Ln]**: mục trùng với LOPONE-12, đã bỏ PR riêng (mục 5.5); giữ mã gốc để tra ngược.
- **Gộp khi.** `ngay`: gộp khi xong QA. `sau 31/12`: ghi tiền hoặc ghi buổi, chỉ gộp vào `main` sau lượt nhập Lark cuối (mục 5.6). `sau Ln`: chờ PR của LOPONE-12 (mục 5.5).
- **Nguồn học** ghi đường dẫn chính; danh sách đủ ở Phụ lục B. Nguồn chỉ để học ý tưởng, viết lại theo quy ước NocoEdu.

### 6.0 Đợt 0 — PR nền và sửa lỗi (làm ngay, song song DUO-80)

**Điều kiện tiên quyết:** `feat/lopone-l1` đã gộp vào `main` (mục 5.5). Thứ tự PR: **N-04 → N-03 → N-01 → N-02**. Cả bốn PR **gộp ngay** (không ghi tiền hay buổi).

#### N-01 · Test chặn: bảng sao lưu, thứ tự FK, dọn liên hệ — S

- **Mục đích:** phản biện Đợt 2 thấy 4 lỗi thứ tự sao lưu hoặc chặn xoá trong thiết kế (D2-02, D2-05, D2-07, D2-10). Bắt các lỗi này tự động cho mọi bảng mới của cả kế hoạch.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/dedupe/refs.ts` (test quét FK thật).
- **Dữ liệu:** không bảng mới. Thêm danh sách loại trừ sao lưu có lý do: mutation receipts, `eduNhapLarkNhatKy`, `eduXuatDuLieuNhatKy`, và các bảng vận hành hoặc đăng nhập về sau.
- **Test:**
  1. Mọi bảng `edu*` được migration tạo ra phải nằm trong `BACKUP_TABLES` hoặc trong danh sách loại trừ.
  2. Quét FK thật (SQLite `pragma foreign_key_list`, Postgres `pg_constraint`): bảng cha đứng trước bảng con; không có FK tự trỏ.
  3. Mọi bảng có FK tới `eduLienHe` (và về sau `eduPhuHuynh`) phải có trong danh sách mà `/lienHe/donQuaHan` (và `/phuHuynh/xoa`) xử lý.
- **Xong khi:** test chạy trong `pnpm check` và job Postgres; cố ý đảo thứ tự hai bảng thì test đỏ.
- **Phụ thuộc:** không.

#### N-02 · Danh sách chặn MCP cho bảng nhạy cảm — S

- **Mục đích:** MCP chung (`packages/app-plugin-mcp-server`, `mcp-generic-tools.ts`) đọc mọi collection mà policy cho phép, còn `DEFAULT_BLOCKED_COLLECTIONS` không chặn bảng edu nào. Vì vậy câu "không đưa qua MCP" ở D2-01, D2-06, D2-07 chưa đúng.
- **Server:** một danh sách chặn mặc định của NocoEdu. Cách gắn (cấu hình plugin hay lớp lọc riêng) do người làm chọn sau khi đọc Skill của plugin. Mỗi PR thêm bảng nhạy cảm phải tự thêm bảng vào danh sách: `eduTuongTac`, `eduPhanAnh`, `eduHocVienTrangThai`, `eduGiaoDichNganHang`, `eduGopTrung`…
- **Test:** người có policy đọc bảng vẫn không đọc được bảng bị chặn qua công cụ MCP.
- **Xong khi:** test đỏ khi bỏ một bảng khỏi danh sách.

#### N-03 · Sửa lỗi nhỏ của màn HLV trước 01/01/2027 — S

- **Phạm vi:**
  1. `client/pages/edu/diem-danh/diem-danh-tab.tsx` viết cứng `num <= 2` (khoảng dòng 957, 1077) → dùng `balanceBand`/`SessionBalanceBadge` (`client/pages/edu/format.ts`, `edu-ui-parts.tsx`).
  2. `/nhanXet/aiGoiY` (`server/routes/edu-nhan-xet.ts`, khoảng dòng 450) đếm có mặt bằng `co_mat|hoc_bu`, bỏ sót `hoc_thu` và `tang` → dùng `isPresentStatus`.
  3. `/nhanXet/lichSuBuoiHoc` (khoảng dòng 397) viết cứng hai trạng thái vắng → dùng `ABSENT_STATUSES`.
- **Test:** `tests/server/edu-nhan-xet.test.ts` (`hoc_thu`, `tang` tính là có mặt); test client của điểm danh dùng ngưỡng chung.
- **Xong khi:** hai tệp không còn ngưỡng hay danh sách trạng thái viết tay; lên production trước 25/12.
- **Phụ thuộc:** L1 đã gộp. L1 sửa `diem-danh-tab.tsx`, nên số dòng ở trên là của bản trước L1 và phải tra lại.

#### N-04 · Sửa lỗi tuyển sinh và nhắc việc đang chạy — S

- **Phạm vi:**
  1. `CallBacks` ở `client/pages/edu/home.tsx` đọc 100 liên hệ đầu tiên rồi lọc ở trình duyệt, nên sót khi danh sách lớn → lọc `ngayNhac ≤ hôm nay` ở máy chủ.
  2. Webhook `lead-sync` nhận `ghiChu` tới 1.000 ký tự cộng tiền tố `[NocoCRM] ` rồi ghi vào cột `string(500)`, nên Postgres báo lỗi khi ghi chú dài hơn khoảng 490 ký tự → cắt có đánh dấu, hoặc kiểm độ dài ở `CrmLeadInput`.
  3. Web push nhắc học phí gửi tên HV (`names`), nhắc tuyển sinh gửi tên phụ huynh; tên hiện cả trên màn hình khoá → **chỉ gửi số đếm** (`server/edu/reminders.ts`).
- **Test:** 150 liên hệ đến hạn vẫn hiện đủ; webhook với ghi chú 1.000 ký tự chạy trên Postgres; nội dung web push không có tên (`tests/server/edu-reminders.test.ts`).
- **Xong khi:** ba lỗi có test tái hiện, chuyển đỏ sang xanh.
- **Phụ thuộc:** L1 đã gộp. L1 viết lại `home.tsx`; nếu `CallBacks` không còn thì bỏ mục 1.

### 6.1 Đợt 1 — Quản lý, học phí, báo cáo

Dựng trên L1 (đã gộp) và, với phần học phí, trên L3 của LOPONE-12. Thứ tự PR: PR không ghi tiền hay buổi trước, PR ghi tiền hoặc buổi sau (cột "Gộp khi"; quy tắc ở mục 5.6).

| #   | PR                                          | Cỡ       | Loại                                           | Gộp khi                 |
| --- | ------------------------------------------- | -------- | ---------------------------------------------- | ----------------------- |
| 1   | D1-12 Dữ liệu cần hoàn thiện                | S–M      | chỉ đọc                                        | ngay                    |
| 2   | D1-03a KPI giữ chân                         | M        | chỉ đọc                                        | ngay                    |
| 3   | D1-04a Phân bổ FIFO theo lô (nền)           | M        | chỉ đọc                                        | ngay                    |
| 4   | D1-04b Doanh thu ghi nhận, học phí chưa dạy | M        | chỉ đọc; đọc đợt thu qua `dotThuCuaGoi`        | ngay                    |
| 5   | D1-03b Tái tục                              | S–M      | chỉ đọc                                        | ngay                    |
| 6   | D1-07 Dự báo thu                            | M        | chỉ đọc; dùng lịch nghỉ L1, bảng gói L3 khi có | ngay                    |
| 7   | D1-11 Phiếu báo hàng loạt                   | S–M      | ghi dấu "đã báo" (`eduPhieuBao`)               | ngay                    |
| 8   | D1-01 Điều chỉnh số buổi                    | M        | ghi buổi                                       | sau 31/12               |
| 9   | D1-06a Hủy gói bán nhầm                     | S–M      | ghi tiền, buổi                                 | sau 31/12 và sau L3     |
| 10  | D1-09a Đề nghị thu nội bộ                   | M        | ghi tiền, buổi (qua L3)                        | sau 31/12 và sau L3     |
| —   | D1-05b Mã ưu đãi                            | M        | có điều kiện: CH5 (mặc định không làm)         | sau 31/12 và sau L3     |
| —   | D1-08a, D1-08b Đối soát sao kê              | L (2 PR) | có điều kiện: CH7                              | sau 31/12, sau L2 và L3 |

**Đã gộp vào LOPONE-12 (không còn PR riêng):** D1-13 → L1; D1-02a, D1-02b, D1-05a → L3. **Đã bỏ:** D1-06b (không hoàn tiền, CH4 đã trả lời). Chi tiết ở mục 5.5.

Đã chuyển: D1-10 (ghi danh nhiều lớp) sang Đợt 3; phần link công khai của D1-09 (D1-09b) sang Đợt 4.

#### D1-12 · Trang "Dữ liệu cần hoàn thiện" — S–M [bổ sung sau kiểm tra]

- **Mục đích:** dọn dữ liệu nhập từ Lark trước khi HLV dùng (rủi ro DUO-80 §7 "phụ huynh thiếu SĐT"), và trước khi mở cổng phụ huynh, OTP hay gửi hàng loạt. Gộp luôn "báo cáo chất lượng dữ liệu phụ huynh" mà phản biện Đợt 4 nêu.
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

#### D1-01 · Điều chỉnh số buổi có lý do, đảo bằng dòng ngược dấu — M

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
  - Cả PR **gộp sau 31/12** (ghi buổi, mục 5.6) nên không cần cờ riêng cho loại `khop_lark`.
- **Client:**
  - Hồ sơ 360°, tab học phí: nút "Điều chỉnh số buổi" (`FormDialog` + `useSubmission`); bảng sổ có nút "Đảo".
  - Báo cáo `soDuAm` thêm liên kết "Mở hồ sơ để điều chỉnh".
  - Form nhắc không ghi tên hay SĐT. Chuỗi trong `edu-copy-dieu-chinh.ts`.
- **Quyền:** action `adjust` đẩy vào grant `edu.soDu` đã có (mẫu `202611110001_edu_hoc_vien_import_grant`). Quản trị và Kế toán: tất cả. QLCS chờ CH6. HLV và `edu_api_doc`: không.
- **Tích hợp:** không; không đưa vào `/api/ext`.
- **Test:**
  - `tests/server/edu-dieu-chinh.test.ts`:
    - 401; 403 với HLV (và QLCS nếu CH6 nói không); 404 khi ngoài phạm vi;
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

#### D1-04a · Phân bổ FIFO theo lô cho toàn CLB (nền) — M

- **Mục đích:** `loadAllocation` (`server/edu/phan-bo-doc.ts:119`) chỉ tính từng HV một. D1-04b, D1-03b, D1-07 và D4-03a cần tính cho cả CLB. Phản biện tách phần này thành PR nền riêng.
- **Học từ:** dsc-club `dsc-club-sdk/.../domain/DscTuitionAllocation.java`; nocoedu `server/edu/phan-bo-goi.ts`, `server/edu/phan-bo-doc.ts`.
- **Server:**
  - Bản theo lô nhận vào một "reader" (policy, hoặc tập `hocVienId` đã kiểm) và tập id HV.
  - Đọc gói, sổ và điểm danh theo lô (mẫu `rowsForStudents`/`readKnown`), rồi gọi đúng quy tắc của `phan-bo-goi.ts`, không viết lại.
  - `loadAllocation` một HV trở thành trường hợp riêng của bản theo lô.
- **Test:** so chéo trên fixture, kết quả theo lô bằng kết quả từng HV; hiệu năng 2.000 HV, 20 lớp, một năm, dưới ngưỡng các test hiệu năng hiện có.
- **Xong khi:** `/hocVien/hoSo360` và `/goiHoc/chiTiet` dùng chung lõi; test hồi quy của hai route này xanh.

#### D1-04b · Doanh thu ghi nhận theo buổi và học phí thu trước chưa dạy — M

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
- **Phụ thuộc:** D1-04a; khớp với L3 khi L3 thêm đợt thu (test của L3 giữ test của D1-04b xanh). **Gộp khi: ngay.**

#### D1-03b · Tỉ lệ tái tục — S–M

- **Định nghĩa:** tái tục = số gói dùng hết trong kỳ (theo phân bổ theo lô) có gói mua tiếp trong ≤ 30 ngày / số gói dùng hết. Các đợt thu của cùng một gói (U1) là một gói, không phải gói mua tiếp.
- **Server:** thêm loại `taiTuc` vào `REPORTS`, gate `edu.goiHoc` + `edu.soDu` view; chia theo tháng và cơ sở.
- **Quyền:** Quản trị, QLCS, Kế toán. HLV nhận 403.
- **Test:** thuần (gói Lark `chuyen_so_du`, gói đã hủy, biên 30 ngày) và route.
- **Xong khi:** số tái tục 12 tháng gần nhất hiện cạnh tỉ lệ giữ chân, có định nghĩa in trên trang.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/kpi/compute.ts` (`computeRenewalRate`).
- **Phụ thuộc:** D1-04a, D1-03a.

#### D1-07 · Dự báo thu và ngày dự kiến hết buổi — M

- **Mục đích:** tab Cần thu chỉ biết hôm nay ai còn ≤ 2 buổi. Thầy cần biết 4–12 tuần tới bao nhiêu HV hết gói và dự kiến thu bao nhiêu.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/operations/debt.ts`, `timetable.ts`, `apps/ops/src/collections/Holidays.ts`; dsc-club `DscBotReports.java` (`isLow`).
- **Server:** `server/edu/du-bao-thu.ts` (thuần). **Dùng lại**, không viết cách tính thứ hai:
  - lô-gic sinh buổi của `/buoiHoc/taoTheoLich` (`datesBetween`/`weekdayOf`);
  - quy tắc giá của `/phieuBao/vietQr`: giá của gói gần nhất có giá; gói Lark giá 0 thì không gợi ý tiền;
  - `DEFAULT_PACKAGE` ở `shared/edu-goi-chuan.ts`, hoặc **bảng gói của L3** khi đã có;
  - **ngày nghỉ của L1** (`eduNgayNghi`; L1 là điều kiện tiên quyết) và buổi `hoan`/`huy`;
  - **số buổi gồm cả đợt "chờ cộng"** (U1): học viên còn đợt chờ cộng thì ngày hết buổi tính tới hết đợt đó, và số tiền dự kiến là tiền của **đợt kế tiếp chưa thu**.

  Route và đầu ra:
  - `POST /hocPhi/duBao {soTuan 1..12, coSoId?, lopId?, trang, limit}`.
  - `/soDu/canhBao` trả thêm `ngayHetBuoi`. HLV xem được ngày; số tiền dự kiến chỉ trả cho người có `edu.goiHoc` + `edu.thanhToan` view.

- **Client:** `/hoc-phi?tab=du-bao` có biểu đồ theo tuần và bảng chi tiết liên kết sang Phiếu báo. Tab Cần thu thêm cột "Dự kiến hết buổi". Trang ghi chú "chưa tính ngày nghỉ" khi cơ sở chưa nhập lịch nghỉ.
- **Quyền:** không seed mới.
- **Test:**
  - Thuần: tuần bắt đầu thứ Hai; lớp không lịch thì ra `null`; lớp 2 buổi/tuần; âm buổi là "quá hạn"; buổi đã sinh sẵn; tháng có 5 tuần.
  - Route: HLV thấy ngày, không thấy tiền.
- **Xong khi:** sau 4 tuần chạy thật, so dự báo tuần 1 với thực tế và ghi tỉ lệ đúng vào biên bản Đợt 1.
- **Phụ thuộc:** L1 (ngày nghỉ); bảng gói của L3 khi đã có. **Gộp khi: ngay.**

#### D1-13 · Hộp "việc cần làm" theo vai trên trang chủ — **đã gộp vào LOPONE-12 L1** [bổ sung sau kiểm tra]

- **Không còn PR riêng.** L1 đã có `POST /trangChu/homNay` (4 ô "hôm nay", lịch hôm nay, checklist cơ sở); làm khối thứ hai sẽ thành hai khối (mục 5.5).
- **Phần còn thiếu ở L1** thêm bằng PR của tính năng nguồn, mỗi lần một dòng đếm vào `/trangChu/homNay`, chỉ trả số đếm, mỗi ô chỉ hiện khi người xem đọc được nguồn:
  - dữ liệu cần hoàn thiện (D1-12);
  - đề nghị thu quá hạn (D1-09a).
- **Học từ:** covuaduongsinh ops `lib/staff-queues.ts` (chỉ trả số đếm, đọc qua quyền của từng bảng).

#### D1-11 · Phiếu báo hàng loạt từ tab Cần thu — S–M [bổ sung sau kiểm tra]

- **Mục đích:** cuối tháng báo cả lớp trong vài phút. Đây là mục I của `2026-11-19-ke-hoach-phieu-bao-ky-hoc-phi.md`, và edu.md:153 ghi rõ chưa làm. Đây cũng là PR 1 của D4-04 cũ, nên Đợt 4 không làm lại.
- **Học từ:** covuaduongsinh `apps/ops/src/collections/TuitionNotices.ts`, `apps/ops/src/lib/payments/notice-idempotency.ts`.
- **Dữ liệu:** không bảng mới; dùng `eduPhieuBao` (chống trùng theo ngày và kỳ).
- **Server:** dùng `/phieuBao/ghi`. Nếu cần thì thêm biến thể hàng loạt (≤ 100 HV) cùng quyền.
- **Client:** chọn nhiều ở tab Cần thu → "in liền nhau" hoặc tải ảnh; chép lời nhắn từng em; đánh dấu "đã báo" hàng loạt. Dùng lại `phieu-bao/model.ts` và `svg.ts`. Nếu muốn tải một tệp zip thì cần thư viện nén MIT, ghim phiên bản và kiểm license; không có thì chỉ làm in liền và tải từng ảnh.
- **Quyền:** như phiếu báo hiện nay (Quản trị, QLCS, Kế toán).
- **Test:** chọn nhiều; không đánh dấu trùng trong cùng ngày và kỳ; HLV không thấy nút.
- **Xong khi:** báo 30 HV mất ≤ 5 phút (đo khi dùng thử); không HV nào bị đánh dấu hai lần.

#### D1-02a · Số phiếu thu và hủy phiếu có lý do — **đã gộp vào LOPONE-12 L3** (M–L)

- **Không còn PR riêng** (mục 5.5). L3 làm hủy **phiếu thu gần nhất của học viên** có lý do, số phiếu bằng bộ đếm an toàn trong transaction, trả lại số buổi đã cộng qua `moveBalance`. Chỉ Quản trị hủy phiếu (LOPONE-12 §7c).
- **Yêu cầu chuyển cho Dev L3** (rút từ thiết kế cũ của D1-02a, còn đúng):
  - Cột mới của `eduThanhToan`: trạng thái `hieu_luc` hoặc `da_huy`, lý do hủy, người hủy, lúc hủy, ảnh chụp gói lúc bán. Khoản cũ và khoản nhập từ Lark để số phiếu null, hiển thị `#id`.
  - Một helper `ACTIVE_PAYMENT` dùng cho **mọi** chỗ cộng tiền, kèm một test liệt kê mọi nơi cộng `eduThanhToan` để không sót: `paidFor` (`edu-hoc-phi.ts`), `doanhThu` (`bao-cao.ts`), `tongDaThanhToan` (`edu-doi-soat.ts`), `cacLanNop` của `hoSo360`, `thanhToanTableSource` (`edu-table-views.ts`), tool AI `edu_can_thu_hoc_phi`, `/hocPhi/xuatCsv`.
  - Hủy đúng một lần: một `UPDATE` có điều kiện, bên thua trả 409; không có "bỏ hủy".
  - `lark/nap-hoc-phi.ts` (`ganLai`) và `lark/cap-nhat.ts` phải bỏ qua dòng `da_huy`: phối hợp DUO-81; chỉ cho hủy khoản có `externalId` sau 31/12.
  - Số phiếu đúng sau khi **khôi phục bản sao lưu** (mục 5.5, điều 2); hai khoản ghi đồng thời không trùng số, trên SQLite và Postgres.
  - Mục "Tác động lên nocofin" trong mô tả PR (mục 5.1).
- **Học từ:** covuaduongsinh `apps/ops/src/collections/Payments.ts`, `apps/ops/src/lib/payments/void.ts`, `apps/ops/src/lib/codes/field.ts`; erpchess `supabase/migrations/20261026000021_billing.sql`; nocofin `database/main/migrations/202611220003_create_tuition.ts`.

#### D1-02b · Biên lai in và số tiền bằng chữ — **đã gộp vào LOPONE-12 L3** (M)

- **Không còn PR riêng.** L3 làm biên nhận khổ 80 mm và A5, nội dung theo U3: họ tên học viên, họ tên phụ huynh, số điện thoại; tên CLB, số phiếu, ngày thu, gói và đợt, số tiền bằng số và bằng chữ, hình thức thu, người thu; dấu "ĐÃ HỦY" khi phiếu đã hủy.
- **Chuyển cho Dev L3:** bộ test đọc số tiền tiếng Việt `server/edu/doc-so-tien.ts` (0; 1.500.000; 5.500.000; số có "linh", "mốt", "lăm"; hàng tỷ); in từng dòng học phí, tiền sách, quà (thành tiền 0 đ) theo LOPONE-12 §7c; gộp dòng tiền sách cùng ngày, cùng học viên.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/payments/receipt-html.ts`, `money-words.ts`, `apps/ops/src/app/phieu-thu/[id]/in/route.ts`.

#### D1-05a · Bảng giá gói và bán gói theo bảng giá — **đã gộp vào LOPONE-12 L3** (M)

- **Không còn PR riêng, và kế hoạch này không tạo `eduBangGia`:** L3 có bảng gói có ngày hiệu lực (LOPONE-12 §6 và §7c: số buổi, học phí, tiền sách, quà, hạn nộp đợt).
- **Chuyển cho Dev L3:**
  - **Tên bảng:** LOPONE-12 §6 gọi danh mục là `eduGoiHoc`, nhưng `eduGoiHoc` hiện là bảng gói **đã bán** của từng học viên (nocofin đọc). Chọn tên khác (gợi ý `eduBangGia`) hoặc ghi rõ nếu mở rộng bảng cũ; giữ nghĩa `thanhTien` = "số phải thu sau giảm".
  - Máy chủ tự tính đơn giá và thành tiền theo bảng gói, bỏ qua tiền do client gửi. Nhập số buổi hay giá tự do chỉ dành cho action riêng `customPrice` (CH5; mặc định không cấp). **Nhập CSV đa năng** (`edu-import-universal.ts`) cũng phải theo bảng gói hoặc cần `customPrice`.
  - Trang `/bang-gia` (nhóm Danh mục, `DataTable`): đề xuất xem cho Quản trị, QLCS, Kế toán; sửa cho Quản trị, Kế toán; HLV không có.
  - Test: gói đã bán không đổi khi đổi bảng giá; người không có `customPrice` không gõ được giá.
- **Học từ:** erpchess `20261026000021_billing.sql` (`plans`, `plan_prices`), `apps/web/src/routes/a.$slug.billing.plans.tsx`; covuaduongsinh `apps/ops/src/collections/TuitionPackages.ts`; nocofin `202611220003_create_tuition.ts`; dsc-club `DscTuitionPackage.java`.

#### D1-06a · Hủy gói bán nhầm — S–M

- **Mục đích:** gói bán nhầm (nhầm HV, nhầm loại gói) hiện không gỡ được. Thầy đã chốt 07/12 (LOPONE-12 mục 7 #2) **không hoàn tiền** khi nghỉ giữa gói, nên chỉ làm phần hủy gói chưa dùng.
- **Đã có sẵn:** trạng thái `da_huy` (gói không hiệu lực thì không có sức chứa, `phan-bo-doc.ts:165`, `phan-bo-goi.ts:124`); mẫu sổ `huy_goi_mo_dau` của `lark/nap-hoc-phi.ts`; hồ sơ 360° đã bỏ gói hủy khỏi các kỳ. Vì vậy chỉ còn route, quyền và UI.
- **Học từ:** covuaduongsinh `apps/ops/src/collections/Refunds.ts`; erpchess `billing.sql` (`void_invoice` chỉ khi hoá đơn đang mở).
- **Server:**
  - `POST /goiHoc/huy {goiHocId, lyDo}`.
  - Điều kiện: gói chưa bị trừ buổi nào (theo phân bổ) **và** mọi phiếu thu của gói đã hủy (L3).
  - Trong một transaction, có mutex theo HV: đặt `da_huy`, gọi `moveBalance(−(số buổi đã cộng của gói), 'huy_goi')` và **bỏ khỏi hàng "chờ cộng"** các đợt chưa cộng (U1). `BalanceReason` thêm `huy_goi`.
  - Chặn gói `lark:*` trước 31/12.
- **Client:** nút "Hủy gói" trên từng kỳ ở hồ sơ 360°, chỉ hiện khi đủ điều kiện.
- **Quyền:** action `void` trên `edu.goiHoc`: Quản trị; Kế toán và QLCS chờ CH6.
- **Tích hợp:** nocofin phải bỏ gói `da_huy` (ghi chú).
- **Test:** gói đã trừ buổi trả 400; còn phiếu hiệu lực trả 400; trạng thái, số dư và dòng sổ ghi cùng transaction; hồi quy phân bổ, phiếu báo, `/goiHoc/chiTiet`.
- **Xong khi:** hủy một gói bán nhầm ≤ 3 chạm sau khi đã hủy phiếu; số dư trở về như trước khi bán.
- **Phụ thuộc:** L3 (hủy phiếu thu, đợt thu). **Gộp khi: sau 31/12 và sau L3.**

#### D1-09a · Phiếu đề nghị thu nội bộ — M

- **Mục đích:** phiếu báo hiện là ảnh PNG gửi tay, không lưu "đề nghị thu" (số tiền, hạn, đã trả chưa). Kế toán không biết đề nghị nào đã được trả. Đây là nền cho D1-08 (khớp theo nội dung chuyển khoản) và D1-09b (link công khai, Đợt 4).
- **Học từ:**
  - erpchess `20261026000021_billing.sql` (`invoices`, `invoice_lines`, `record_payment`, `void_invoice`);
  - covuaduongsinh `apps/ops/src/collections/TuitionNotices.ts`, `apps/ops/src/lib/payments/notice-idempotency.ts`;
  - nocoedu `client/pages/edu/hoc-vien-chi-tiet/phieu-bao/`.
- **Dữ liệu:** bảng `eduDeNghiThu`:
  - `ma` `DN-YYYY-NNNNN` unique, cấp bằng cùng bộ đếm an toàn của L3 (mục 9.1 #4);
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

#### D1-05b · Mã ưu đãi có kiểm soát và báo cáo ưu đãi — M [có điều kiện: CH5]

- **Lý do chờ:** LOPONE-12 U2 (07/12): quà gắn gói, người thu không chọn ưu đãi, không có ưu đãi thêm trong MVP. **Mặc định: không làm** (CH5).
- **Học từ:** erpchess `20261026000021_billing.sql` (`discounts`, `max_uses`, `discount_plans`, `discount_stats`, `private.discount_amount`), `apps/web/src/routes/a.$slug.billing.discounts.tsx`. covuaduongsinh có collection `SaleDiscounts` nhưng chỉ ở mảng bán hàng.
- **Dữ liệu:**
  - `eduUuDai` (`ma` unique null, `ten`, `kieu phan_tram|so_tien`, `giaTri`, `tuNgay`, `denNgay`, `soLanToiDa`, `coSoId` null, `trangThai`);
  - `eduUuDaiBangGia` (unique theo cặp);
  - `eduGoiHoc.uuDaiId`.
- **Server:** `server/edu/uu-dai.ts` (thuần): phần trăm làm tròn xuống tới đồng, số tiền giảm không vượt tạm tính. Kiểm hạn theo giờ VN, cơ sở, gói và số lượt (đếm gói chưa hủy) dưới mutex `edu:uu-dai`. Không dùng được thì trả 400 `EDU_DISCOUNT_NOT_USABLE`. Thêm báo cáo `uuDai`.
- **Test:** hai yêu cầu đồng thời ở lượt cuối thì chỉ một thành công; hết hạn; sai gói; sai cơ sở.
- **Xong khi:** mọi khoản giảm có tên ưu đãi; báo cáo tổng giảm theo tháng khớp tổng `giamGia`.
- **Phụ thuộc:** bảng gói của L3. **Gộp khi: sau 31/12 và sau L3.**

#### D1-08a, D1-08b · Đối soát sao kê chuyển khoản với học viên — L (2 PR) [có điều kiện: CH7]

- **Mục đích:** người thu đang xem thông báo ngân hàng rồi gõ tay, dễ sót, trùng hoặc nhầm HV. Sổ quỹ nằm ở NocoEdu (L2) nên đối soát sao kê khớp với học viên đặt ở đây; chỉ bắt đầu khi Thầy cung cấp định dạng sao kê (CH7).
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

#### D1-06b · Trả buổi chưa học và ghi khoản hoàn — **đã bỏ** [CH4 đã trả lời]

Chủ nhân chốt (quyết định 1, theo LOPONE-12 mục 7 #2): **không hoàn tiền khi nghỉ giữa gói**; nghỉ hẳn còn buổi chỉ có bảo lưu hoặc không hoàn (L4). Không làm PR này. Nếu sau này đổi quyết định thì làm như một phần của L4, không ở kế hoạch này.

### 6.2 Đợt 2 — Tuyển sinh, chăm sóc

Thứ tự PR:

| #   | PR                                             | Cỡ  | Gộp khi   | Ghi chú                                                              |
| --- | ---------------------------------------------- | --- | --------- | -------------------------------------------------------------------- |
| 1   | D2-00 Dọn nền tuyển sinh                       | S   | ngay      | bổ sung sau kiểm tra                                                 |
| 2   | D2-01 Nhật ký tương tác                        | M   | ngay      | nền của cả đợt                                                       |
| 3   | D2-03a Cổng tiếp nhận cho máy chủ gọi          | M   | ngay      | L6 của LOPONE-12 dùng chung cổng này                                 |
| 4   | D2-06 Lý do nghỉ, lịch sử trạng thái, win-back | M+  | sau 31/12 | trước D2-02 vì dùng chung helper trạng thái; chạm `lark/cap-nhat.ts` |
| 5   | D2-02a Hẹn học thử và chuyển liên hệ thành HV  | M–L | sau 31/12 | tạo HV học thử, sổ điểm danh; phụ thuộc D2-06 và L1                  |
| 6   | D2-02b Lịch học thử và báo cáo phễu            | M   | sau 31/12 | phụ thuộc D2-02a                                                     |
| 7   | D2-04 Hàng đợi chăm sóc "Hôm nay"              | L   | ngay      | tín hiệu của D2-06, D2-07 thêm khi các PR đó gộp                     |
| 8   | D2-07 Phản ánh, khiếu nại                      | M   | ngay      |                                                                      |
| 9   | D2-08 Luật nhắc cấu hình được                  | S–M | ngay      | gộp với bot của DUO-80 đợt 2                                         |
| 10  | D2-12 Hồ sơ phụ huynh 360° và điểm rủi ro      | M   | ngay      | bổ sung sau kiểm tra                                                 |
| 11  | D2-13 KPI chăm sóc 8 tuần                      | S–M | ngay      | bổ sung sau kiểm tra; số liệu phần học thử chỉ đủ sau D2-02b         |
| 12  | D2-05 Gộp trùng phụ huynh                      | M–L | sau 31/12 | chạm `lark/ghi.ts`                                                   |
| 13  | D2-09 Quy kết nguồn marketing                  | M   | sau 31/12 | phụ thuộc D2-02b                                                     |
| 14  | D2-10a Sự kiện, đăng ký, danh sách chờ         | M   | ngay      | danh sách chờ của sự kiện, không phải danh sách chờ lớp của L4       |
| —   | D2-03b Trang đăng ký công khai                 | S–M | ngay      | có điều kiện: CH8 (cờ tắt)                                           |
| —   | D2-11 Nhắc sinh nhật nội bộ (chuyển từ D4-08)  | S   | ngay      | có điều kiện: CH12                                                   |

Đã chuyển: D2-10b (bốc thăm, xếp hạng, TRF) sang Đợt 3.

#### D2-00 · Dọn nền tuyển sinh — S [bổ sung sau kiểm tra]

- **Phạm vi:**
  - Gom trạng thái liên hệ đang lặp ở 3 nơi (`LIEN_HE_STATUSES` trong `edu-data.ts:177`, `edu-import-universal.ts:824`, `STATUSES` trong `tuyen-sinh.tsx`) về `shared/edu-lien-he-status.ts`.
  - Kanban `tuyen-sinh.tsx` đang chia cột trên dữ liệu một trang (`usePagedRows`) → đếm theo trạng thái ở máy chủ.
  - Tiêu đề cột và số liệu của Kanban đang viết cứng tiếng Việt → i18n.
- **Test:** 150 liên hệ trải trên nhiều trang vẫn đếm đúng; thêm một trạng thái chỉ cần sửa một tệp.
- **Xong khi:** một nguồn trạng thái duy nhất; Kanban đúng số khi có nhiều trang.

#### D2-01 · Nhật ký tương tác chăm sóc (có điểm hài lòng 1–5) — M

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
- **Quyền:** composite `edu.chamSoc` (view, record) trên `eduTuongTac`, phạm vi theo `coSoId`. Quản trị: tất cả; QLCS: cơ sở mình; Kế toán: view và record trên tất cả. HLV và `edu_api_doc`: không. Vai CSKH riêng: CH11.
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

#### D2-03a · Cổng tiếp nhận đăng ký cho máy chủ gọi — M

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
  - Giới hạn tần suất qua helper dùng chung (mục 9.1): theo IP khách và theo SĐT; vượt thì 429.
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

#### D2-03b · Trang đăng ký công khai trên NocoEdu — S–M [có điều kiện: CH8]

- **Thiết kế:**
  - Trang `/dang-ky` (`auth: optional`, `authz: skip`), bật bằng `EDU_INTAKE_PUBLIC_PAGE`.
  - **Không dùng token.** Chỉ dựa vào honeypot và giới hạn theo IP thật (`Auth.clientAddress` + `trustedProxies`).
  - Không hỏi dữ liệu của trẻ; ô đồng ý kèm phiên bản điều khoản.
  - Captcha (Turnstile) là dịch vụ ngoài, để tuỳ chọn sau.
- **Test:** client (ghim `authz: skip` trong `client-routes.test.ts`); Playwright khổ điện thoại (tuỳ chọn).
- **Phụ thuộc:** D2-03a.

#### D2-06 · Lý do nghỉ, lịch sử trạng thái học viên và danh sách win-back — M+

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
    - **`lark/cap-nhat.ts`** (`nguon=lark`; chỉ sửa sau 01/01, theo 5.3);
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

#### D2-02a · Hẹn học thử và chuyển liên hệ thành học viên + phụ huynh — M–L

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
- **Phối hợp L4:** danh sách chờ lớp (`eduDanhSachCho`) thuộc L4. D2-02a chỉ lo liên hệ đã có lớp để hẹn học thử.
- **Phụ thuộc:** D2-00, D2-01, D2-06; L1 (sổ điểm danh, buổi hoãn/hủy). Chính sách hồ sơ trẻ học thử không đăng ký: CH10.

#### D2-02b · Lịch học thử và báo cáo phễu tuyển sinh — M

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

#### D2-04 · Hàng đợi chăm sóc "Hôm nay" có SLA và điểm ưu tiên — L

- **Mục đích:** một danh sách ưu tiên cho QLCS biết gọi ai trước, đo được tỉ lệ làm trong SLA. Đây là "tinh hoa" của ds-crm.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/crm/care-queues.ts`, `apps/crm/src/lib/care-sla.ts`, `apps/crm/src/lib/queue-priority.ts`, `apps/crm/src/lib/playbooks.ts`, `apps/ops/src/lib/crm/risk.ts`.
- **Dữ liệu:** không bảng mới. Ngưỡng là hằng export ở `server/edu/cham-soc-queue.ts`. "Để sau" là một tương tác có `henLai`.
- **Server:** `computeCareQueue(input, today)` (thuần). Các tín hiệu:
  - `lead_moi` (SLA 24 giờ);
  - `lead_den_hen`;
  - `hoc_thu_chua_ket_qua` (khi có D2-02);
  - **vắng:** dùng lại logic báo cáo `nghiDai` cùng chuỗi vắng tính bằng `ABSENT_STATUSES`; `vang_co_phep` không phá chuỗi; không tính buổi bảo lưu, nghỉ lễ, buổi hoãn/hủy (L1), và dùng cùng ngưỡng với ô "nghỉ nhiều" của L1 (vắng ≥ 3 buổi trong 30 ngày) từ một helper chung;
  - `hv_moi` (14 ngày đầu);
  - `sap_het_buoi`: `needsCollection`, bỏ nếu đã có phiếu báo hoặc tương tác trong 7 ngày; học viên còn đợt "chờ cộng" (U1) không bị tính là sắp hết;
  - **`goi_sau_nhan_xet`** [bổ sung sau kiểm tra]: 14 ngày sau nhận xét tháng, SLA 72 giờ, từ `eduNhanXetThang`;
  - `win_back` (D2-06);
  - `phan_anh_qua_han` (thêm khi D2-07 xong).

  Mục bị loại khi đã có tương tác `chieu=di` sau ngày tín hiệu.

  Route `POST /chamSoc/homNay` và `/chamSoc/dem`:
  - Mỗi nguồn đọc qua policy của nó, theo id HV mà policy trả về; không đưa danh sách id dài vào policy.
  - Chỉ trả SĐT khi có `edu.phuHuynh` view.
  - Mục tiêu < 0,5 giây với 2.000 HV.

- **Client:** trang `/cham-soc`: thẻ theo điểm ưu tiên, có lý do, thời gian quá hạn, nút gọi, Zalo, "Ghi nhanh" và kịch bản mở lời tĩnh (i18n, không dùng LLM). Trang chủ có thẻ đếm.
- **Quyền:** page và composite `edu.chamSoc` view. Kế toán chỉ thấy mục của nguồn họ đọc được. HLV không có trang này ở đợt này.
- **Test:** luật thuần (từng tín hiệu, loại trừ, cooldown, SLA giờ VN); QLCS A không thấy B; không có quyền phụ huynh thì không có SĐT; 150 lead đến hạn đếm đủ; hiệu năng theo mẫu `edu-kien-thuc-perf`.
- **Xong khi:** tỉ lệ việc làm trong SLA đo được theo tuần (đầu vào cho D2-13 và tiêu chí so sánh); trang mở trong mục tiêu thời gian.
- **Phụ thuộc:** D2-01 (bắt buộc). D2-02, D2-06, D2-07 thêm tín hiệu khi có.

#### D2-07 · Phản ánh, khiếu nại có SLA, nguyên nhân gốc và đo hài lòng — M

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

#### D2-08 · Nhắc việc theo luật cấu hình được — S–M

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

#### D2-11 · Nhắc sinh nhật học viên cho nhân viên — S [chuyển từ D4-08; có điều kiện: CH12]

- **Mục đích:** Lark có automation sinh nhật; từ 01/01/2027 Lark chỉ còn để đọc nên nhắc này sẽ mất.
- **Thiết kế:**
  - Một loại nhắc trong `NHAC_REGISTRY` (D2-08), chạy 07:00 giờ VN.
  - Chỉ HV `dang_hoc`; sinh 29/02 thì năm không nhuận nhắc vào 28/02.
  - Người nhận qua `recipientsForBranch`. Nội dung: số lượng, tên gọi ngắn, lớp; **không** có năm sinh.
  - Thẻ trang chủ cho người giữ `edu.hocVien` manage.
  - Cập nhật edu.md về đường đọc ngày-tháng sinh (DS-60 hiện chỉ cho đọc qua `/hocVien/ngaySinh`).
  - Tuỳ chọn sinh nhật HLV.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/crm/care-queues.ts`, `apps/ops/src/collections/Notifications.ts`.
- **Test:** cửa sổ ngày, 29/02, giao năm; QLCS chỉ nhận cơ sở mình; không có năm sinh; chạy lại không gửi lần hai.
- **Xong khi:** đúng danh sách sinh nhật 7 ngày tới trên fixture; nội dung không có năm sinh.
- **Phụ thuộc:** D2-08.

#### D2-12 · Hồ sơ phụ huynh 360° và điểm rủi ro giữ chân — M [bổ sung sau kiểm tra]

- **Học từ:** covuaduongsinh `apps/ops/src/lib/crm/lifecycle.ts` (giai đoạn vòng đời suy từ trạng thái các con, tính khi đọc), `apps/ops/src/lib/crm/risk.ts` (điểm 0–100 kèm lý do).
- **Thiết kế:**
  - Không bảng mới.
  - Điểm rủi ro gồm: vắng, sắp hết buổi, lâu không được chăm sóc, phản ánh đang mở (+20); dùng chung tín hiệu với D2-04.
  - Thêm tab hoặc trang chi tiết phụ huynh.
  - Quyền: `edu.phuHuynh` view + `edu.chamSoc` view; HLV không có.
- **Test:** thuần (từng thành phần điểm, có lý do); phạm vi.
- **Xong khi:** mỗi điểm có lý do hiển thị; QLCS đối chiếu 10 gia đình với cảm nhận thực tế, ghi vào biên bản.
- **Phụ thuộc:** D2-01, D2-04; D2-07 cho phần +20.

#### D2-13 · Báo cáo KPI chăm sóc 8 tuần — S–M [bổ sung sau kiểm tra]

- **Học từ:** covuaduongsinh `apps/ops/src/lib/crm/kpi.ts`.
- **Thiết kế:**
  - Loại báo cáo trong `/baoCao/xem`, chia theo người làm và theo cơ sở:
    - số tương tác đi, tỉ lệ kết nối;
    - tỉ lệ việc làm trong SLA;
    - CSAT;
    - số win-back được ghi công.
  - Quyền theo `edu.chamSoc` view.
- **Xong khi:** một bảng chung thay cho các mảnh rải ở D2-04, D2-06, D2-07; dùng trực tiếp cho biên bản Đợt 2.
- **Phụ thuộc:** D2-01, D2-04, D2-06, D2-07.

#### D2-05 · Gộp trùng phụ huynh, có sổ quyết định và bản ghi bia mộ — M–L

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
  - **Lọc `gopVaoId is null`** ở danh sách, báo cáo và ở import-lark (`ghi.ts` dựng `parentsByPhone`; theo 5.3, chỉ sửa sau 01/01).
  - **Endpoint ext mới, chỉ đọc**, chỉ trả mã của bản giữ (`/api/ext/phuHuynh` hiện chỉ có danh sách).
- **Quyền:** `edu.gopTrung` (view, merge): chỉ Quản trị. Mở cho QLCS: CH6.
- **Test:**
  - gộp chuyển đủ liên kết; dòng đồng ý giữ nguyên và tra được qua chuỗi;
  - gộp lần hai bị từ chối; xem trước cũ thì 409;
  - **quét FK thật** (SQLite, Postgres): đỏ khi có FK mới trỏ tới `eduPhuHuynh` chưa khai trong danh mục;
  - lỗi giữa chừng thì không có gì thay đổi; khôi phục bản sao lưu có bia mộ chạy được trên Postgres.
- **Xong khi:** gộp một cặp ≤ 2 phút, có hai bước xác nhận; ext trả mã bản giữ khi hỏi mã cũ.
- **Phụ thuộc:** D2-01, N-01. **Gộp vào `main` sau lượt nhập Lark cuối 31/12.**

#### D2-09 · Quy kết nguồn marketing: chiến dịch theo UTM, phễu và chi phí ước tính — M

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
- **Phụ thuộc:** D2-02b, D2-03a.

#### D2-10a · Sự kiện: đăng ký có sức chứa, danh sách chờ, check-in, khách thành lead — M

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
  - Danh sách công khai (tuỳ chọn, CH8) chỉ có tên người đã đồng ý. HV lấy theo `eduDongY xep_hang_cong_khai`.
  - Lệ phí không thu trong NocoEdu (nocofin `finTournaments`).
- **Client:** `/su-kien`: danh sách; chi tiết có tab Đăng ký và check-in; in danh sách ký tên A4. Không dựng lịch riêng (PR #61 A8).
- **Quyền:** `edu.suKien` (view, manage, checkIn). HLV: view và check-in sự kiện thuộc cơ sở lớp mình, không thấy SĐT.
- **Test:** hai đăng ký đồng thời vào chỗ cuối ra 1 xác nhận + 1 chờ (chạy cả Postgres); trùng đăng ký; danh sách công khai chỉ có tên đã đồng ý; HLV không thấy SĐT; CSV có log; khôi phục đúng thứ tự.
- **Xong khi:** một sự kiện thật (khai giảng hoặc workshop) chạy trọn từ đăng ký tới check-in trên NocoEdu.
- **Phụ thuộc:** D2-01, D2-03a.

### 6.3 Đợt 3 — HLV dùng hằng ngày

Thứ tự PR:

| #   | PR                                                  | Cỡ  | Gộp khi        | Ghi chú                                   |
| --- | --------------------------------------------------- | --- | -------------- | ----------------------------------------- |
| 1   | D3-01a Đổi GV chính và quyền dạy thay hẹp           | S–M | ngay           | đề xuất kéo lên trước 01/01 (CH3); sau L1 |
| 2   | D3-01b Trợ giảng, đồng dạy, tra cứu giờ dạy         | M   | ngay           | sau D3-01a; nối với công HLV của L5       |
| 3   | D3-05a Gói `edu-chess` và kho bài tập (máy chủ)     | M   | ngay           |                                           |
| 4   | D3-05b Trình soạn thế cờ, bộ bài, nhập CSV/Lichess  | M   | ngay           |                                           |
| 5   | D3-07 In phiếu bài tập A4                           | S   | ngay           |                                           |
| 6   | D3-04a Quy ước kỳ nhận xét và ngữ cảnh đã lọc       | S   | ngay           |                                           |
| —   | D3-03 Khung giáo án theo cấp                        | M   | ngay           | có điều kiện: CH16                        |
| —   | D3-04b AI soạn nháp nhận xét                        | L   | ngay           | có điều kiện: CH17                        |
| —   | D3-06 BTVN qua link, chấm trên máy chủ              | L   | ngay (cờ tắt)  | có điều kiện: CH8                         |
| —   | D1-10 Ghi danh nhiều lớp (chuyển từ Đợt 1)          | L   | sau 15/01/2027 | có điều kiện: CH9; ghi buổi               |
| —   | D2-10b Bốc thăm vòng tròn, xếp hạng, TRF (từ Đợt 2) | M–L | ngay           | có điều kiện: CH14                        |

**Đã gộp vào LOPONE-12 (không còn PR riêng):** D3-02 → L7; D3-10 → L1 (mục 5.5).

**Bỏ sau phản biện:**

- **D3-08 Lichess** (đồng bộ chỉ số, thi đua). Trái kế hoạch DUO-80: "Nick Lichess" thuộc nhóm D, chỉ xuất lưu trữ, 5 dòng. ds-ops đã có tính năng này. Tạo phụ thuộc gọi ra lichess.org và gắn hồ sơ công khai của trẻ với HV thật. Không phải việc hằng ngày của HLV.
- **D3-09 Glicko-2.** Không có bằng chứng nhu cầu ("Biên bản ghi chép ván cờ" có 2 dòng). Thêm việc nhập tay cho HLV, làm nặng màn điện thoại. Nguồn duy nhất là erpchess, mà app này không chạy.

Cả hai chỉ giữ một dòng trong Phụ lục A (hàng C9).

#### D3-01a · Đổi GV chính của buổi và quyền dạy thay hẹp — S–M

- **Mục đích:** từ 01/01/2027 HLV điểm danh trên NocoEdu. HLV hiện chỉ thấy lớp có `eduLop.hlvId` là mình, và không có đường nào đổi GV của buổi (composite `edu.buoiHoc` chỉ có create), nên GV dạy thay không mở được buổi.
- **Học từ:** covuaduongsinh `apps/ops/src/collections/ClassSessions.ts` (`coachThucTe`, `canSetActualTeacher`: chỉ quản lý được đặt), `apps/ops/src/lib/operations/teaching-stats.ts`.
- **Dữ liệu:** không bảng mới; dùng `eduBuoiHoc.hlvId` (GV chính thực dạy).
- **Server:**
  - `POST /buoiHoc/doiGiaoVien {buoiHocId, hlvId, lyDo?}`: chỉ QLCS và Quản trị, có `describeAudit`. Buổi đã điểm danh thì mặc định chặn; Quản trị đổi được kèm lý do, vì việc này đổi lịch sử `/hoSoGv/thuLao`.
  - Kiểm người được gán bằng **hàm dùng chung tách từ kiểm tra `EDU_NOT_A_COACH`** (gán trực tiếp bộ quyền `edu_hlv`), không dùng `eduHoSoGv`.
  - Danh sách GV để chọn: **mở rộng `/diemDanh/giaoVien`**, không thêm route.
  - **Scope mới hẹp** (ví dụ `edu.mySessions`): buổi có `hlvId` = tôi trong cửa sổ `SUBSTITUTE_WINDOW_DAYS` (đề xuất hôm qua tới ngày mai, CH3). Scope này chỉ dùng cho `edu.buoiHoc` view, `edu.diemDanh` view/record và `edu.hocVien` view (danh sách lớp).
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

#### D3-02 · "Buổi hôm nay" trên điện thoại — **đã gộp vào LOPONE-12 L7** (M)

- **Không còn PR riêng.** L7 là trang "Hôm nay của tôi" gọn trên điện thoại cho HLV (lớp hôm nay, điểm danh, công tháng này); D3-02 là cùng một màn (mục 5.5). L7 nằm sau MVP (Thầy xem lại sau L1–L3), nên **từ 01/01/2027 HLV dùng tab Điểm danh hiện có** (đã cập nhật bởi L1 và N-03). Màn lưu một lần trên điện thoại chưa có trước L7.
- **Phần bổ sung đề nghị cho L7** (LOPONE-12 chưa nêu; Dev L7 quyết):
  - **Lưu một lần:** `POST /buoiHoc/luuTron` gộp điểm danh, nội dung buổi, kỹ năng trong một transaction; tách phần thân của `/diemDanh/luu`, `/buoiHoc/noiDung/luu`, `/buoiHoc/kyNang/luu` thành hàm dùng chung; gọi `lockSessionRule`, `saveAttendanceRow`, `refreshTaughtKnowledge`; số dư chỉ đổi qua `moveBalance`; phân giải mọi policy trước; `Idempotency-Key` là tuỳ chọn.
  - **Soạn nhanh:** `POST /buoiHoc/soanGhi {buoiHocId}` gợi ý `keHoachDay` từ `keHoachBuoiSau` của buổi trước cùng lớp và nhận xét gần nhất của từng học viên (đọc theo id mà policy trả về).
  - **Giao diện:** thẻ từng học viên với nút lớn cho 6 trạng thái, công tắc BTVN, ý thức 0–10, thẻ nhận xét nhanh; thanh "Lưu buổi" dính đáy; bản nháp trong `localStorage` theo CH15 (bọc try/catch, xoá khi lưu xong); buổi hoãn/hủy và ngày nghỉ (L1) không hiện để điểm danh; Playwright ở 375, 390, 412 px, hai theme.
  - **Test:** `luuTron` cho cùng số dư và nhật ký với ba route cũ; gửi lại không trừ buổi hai lần; học viên ngoài phạm vi thì 404 cả lô.
- **Xong khi (cho biên bản Đợt 3):** điểm danh và nhận xét một lớp 12 học viên trên 390 px, đo thời gian và số chạm (tiêu chí 5, Phụ lục A.2) và so với tab Điểm danh hiện tại; không tràn ngang.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/operations/session-entry.ts`, `today-classes.ts`, `quick-attendance.ts`, `apps/ops/src/app/actions/buoiHoc.ts`.

#### D3-01b · Trợ giảng, đồng dạy và tra cứu giờ dạy theo vai — M

- **Dữ liệu:** bảng `eduBuoiHocGiaoVien` (`buoiHocId`, `lopId` và `ngay` chép từ buổi, `userId`, `vaiTro chinh|tro_giang`, `nguon lich|day_thay|nhap_lark`, `nguoiGhiId`; unique (`buoiHocId`, `userId`)). Vào `BACKUP_TABLES` sau `eduBuoiHoc`. Bảng `eduLopGiaoVien` có thời hạn: để sau.
- **Server:**
  - Composite mới `edu.giangDay`, chỉ dùng với `needs()`; **không** gắn thêm collection vào `edu.buoiHoc` (composite này đang mở qua record API).
  - Trợ giảng dùng cùng scope hẹp với dạy thay.
  - **Mở rộng `/diemDanh/traCuu` chế độ `giaoVien`** để đọc thêm bảng mới và tách số theo vai. Không thêm báo cáo `soBuoiDay`.
  - `/hoSoGv/chiTietBuoiDay` ghi rõ "chỉ để tham khảo" (lương HLV do L5 tính từ công).
  - Ánh xạ "GV phụ trách (nhiều)" của Lark làm sau 01/01.
- **Tích hợp:** L5 (công HLV) đọc vai trò từ bảng này khi cần tách chính và trợ giảng; chưa mở `/api/ext` mới.
- **Test:** trợ giảng thấy đúng buổi; tra cứu tách theo vai; QLCS gán ngoài cơ sở thì 404.
- **Xong khi:** tra cứu giờ dạy theo GV khớp danh sách buổi đã điểm danh có vai trò.
- **Phụ thuộc:** D3-01a.

#### D3-05a, D3-05b · Thư viện bài tập cờ: thế cờ FEN, puzzle, bộ bài gắn kỹ năng — M + M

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
- **Quyền:** trang và composite `edu.baiTapCo` (view, manage), chỉ dùng với `needs()`. View: Quản trị, QLCS, HLV. Manage: như view, nhưng route kiểm chủ sở hữu khi sửa. Phạm vi chung hay riêng của bài: CH18.
- **Test:**
  - `packages/edu-chess/tests`: FEN đúng/sai, replay, chiếu hết khác lời giải, SVG.
  - Route: lời giải sai luật trả 400; HLV không sửa được bài người khác; xem trước CSV không ghi gì.
  - Bước kiểm license của CI giữ nguyên.
- **Xong khi:** HLV tạo một bộ 10 bài gắn kỹ năng ≤ 15 phút; CI license xanh; bundle trang chính không tăng (lazy-load).
- **Phụ thuộc:** không.

#### D3-07 · In phiếu bài tập A4 từ bộ bài — S

- **Học từ:** nococoach `client/components/print/model.ts`, `print-sheet.tsx`, `client/pages/library/print.tsx`; covuaduongsinh `apps/fen2pdf/src/lib/layout.ts`, `print-model.ts`, `presets.ts`, `board-renderer.ts` (MIT).
- **Thiết kế:**
  - Thư mục `client/pages/edu/bai-tap-co/in-phieu/`.
  - Model thuần: lưới 4/6/9/12 bàn mỗi trang, ghi "Trắng đi" hoặc "Đen đi", dòng để HV ghi lời giải, trang đáp án tuỳ chọn.
  - Bàn vẽ bằng `renderBoardSvg`, màu cố định, `@media print` như `PrintSheet`.
  - Không gọi ds-fen2pdf. Phiếu không có PII nên không ghi nhật ký xuất.
- **Test:** chia trang đúng; thế cờ là thế sau `nuocMoDau`; Playwright chụp khổ A4.
- **Xong khi:** HLV in một phiếu 6 bàn có đáp án từ một bộ bài ≤ 3 chạm.
- **Phụ thuộc:** D3-05a, D3-05b.

#### D3-04a · Quy ước kỳ nhận xét định kỳ và ngữ cảnh đã lọc — S

- **Vấn đề:**
  - `PERIOD_PATTERN` (`server/edu/nhan-xet.ts`) chỉ có K1–K9. Với nhịp "mỗi 5 buổi", HV học 2 buổi một tuần cần khoảng 18 kỳ một năm.
  - Khoá kỳ không mang khoảng buổi. `aiGoiY` và `lichSuBuoiHoc` gọi `monthOf()`, hàm này trả `undefined` với kỳ K và CN, nên lấy 20 buổi gần nhất bất kể kỳ.
- **Thiết kế:**
  - Mở rộng tương thích ngược lên K1–K99 (mục 9.1).
  - Hàm thuần tính khoảng buổi: Kn là các buổi có mặt thứ 5(n−1)+1 đến 5n trong năm; CN là cả năm.
  - Sửa `aiGoiY` và `lichSuBuoiHoc` theo hàm này.
  - Hàm dựng ngữ cảnh ẩn danh: thay họ tên, tên ngắn, biệt danh; lọc số điện thoại khỏi nhận xét buổi do HLV gõ tay.
- **Test:** biên kỳ; kỳ chưa đủ 5 buổi; ngữ cảnh không chứa tên, biệt danh hay SĐT (test chuỗi).
- **Xong khi:** nhận xét K10 trở lên lưu được; lịch sử theo kỳ đúng khoảng buổi.
- **Phụ thuộc:** N-03.

#### D3-10 · Lịch nghỉ lễ và hủy/dời buổi — **đã gộp vào LOPONE-12 L1** [bổ sung sau kiểm tra]

- **Không còn PR riêng.** L1 làm đúng phạm vi này: bảng `eduNgayNghi` (toàn trung tâm hoặc theo cơ sở), buổi hoãn/hủy có lý do và buổi bù; "nghỉ lễ" suy ra khi đọc, không trừ buổi, không điểm danh ngày nghỉ.
- **Dev L1 và QA kiểm đủ các điểm này** (rút từ D3-10):
  - chỉ QLCS và Quản trị được thao tác;
  - không chạm số dư;
  - ngày nghỉ được xử lý nhất quán ở `/buoiHoc/taoTheoLich` và khi đọc (buổi đã sinh sẵn thành "nghỉ lễ");
  - `/trangChu/tomTat` và `/trangChu/homNay` không coi buổi hủy hoặc nghỉ lễ là "chưa điểm danh";
  - D1-07 đọc được lịch nghỉ;
  - trước Tết 2027, buổi rơi vào ngày nghỉ hiện là "nghỉ lễ", không điểm danh và không học viên nào bị trừ buổi vì ngày nghỉ.
- **Học từ:** covuaduongsinh `apps/ops/src/lib/operations/holidays.ts`, `sessions-bulk.ts`, `session-planning.ts`, `apps/ops/src/collections/Holidays.ts`.

#### D3-03 · Khung giáo án theo cấp, áp vào các buổi dự kiến — M [có điều kiện: CH16]

- **Lý do chờ:** bảng "Bài học" của Lark chỉ có 10 dòng; DUO-80 chốt nhóm C chỉ dựng bảng khi phòng Đào tạo cần.
- **Học từ:** covuaduongsinh `apps/ops/src/collections/CurriculumTemplates.ts`, `apps/ops/src/lib/operations/curriculum-templates.ts`, `session-planning.ts`; nococoach `packages/chess-core/src/lesson-plan.ts`.
- **Thiết kế:**
  - Bảng `eduKhungGiaoAn`, `eduKhungBai`, `eduKhungBaiKyNang`; `eduBuoiHoc.khungBaiId` không đặt FK.
  - **v1 không có nhập CSV** (10 bài gõ tay được).
  - Áp khung chỉ vào buổi `du_kien`. HLV chỉ dùng chế độ "điền chỗ trống"; QLCS và Quản trị được ghi đè.
  - Không ghi `eduBuoiHocKyNang` lúc áp: kỹ năng chỉ là "dự kiến", HLV xác nhận ở L7 (phần D3-02) hoặc ở tab Điểm danh hiện có.
  - Action `plan` grant trên `eduBuoiHoc` với scope data duy nhất.
  - Chồng lên "Chuyên môn (giáo án)" của PR #61 Phần B: chốt đây là chỗ giáo án theo lớp.
- **Xong khi:** áp một khung cho một lớp 3 tháng ≤ 2 phút, xem trước đúng; không dòng điểm danh hay số dư nào đổi.

#### D3-04b · AI soạn nháp nhận xét tháng, định kỳ, cuối năm — L [có điều kiện: CH17]

- **Học từ:** nococoach `server/coach/ai-drafts.ts`, `ai-draft-content.ts`, `server/routes/ai-drafts.ts`. Lưu ý `.agents/rules/nococoach.md` ghi chuỗi runner **chưa từng chạy thật** trên máy thật.
- **Hai phương án ngang hàng (CH17):**
  1. Runner chạy trên một máy đã đăng nhập gói thuê bao (mẫu nococoach). Máy tắt thì không chạy.
  2. `OnlineAgent` của `@nocobase/app-plugin-agents` (đã có ở `server/providers/edu-agent.ts`) cùng nhà cung cấp LLM trên VPS (API key).
- **Thiết kế:**
  - Bảng `eduAiNhap` chỉ giữ id và trạng thái, sống 30 phút; **không vào `BACKUP_TABLES`** (theo tiền lệ các bảng nhật ký).
  - Kết quả ghi vào `eduNhanXetThang` với trạng thái `nhap`; không bao giờ đè bản khác `nhap`.
  - Tối đa 3 yêu cầu mở mỗi HLV. Không có AI thì giữ nút "Gợi ý theo mẫu".
  - Chỉ gửi ngữ cảnh đã lọc của D3-04a.
- **Quyền:** `edu.nhanXet write` hiện có.
- **Test:** runner hoặc agent giả lập; nộp sai lược đồ bị từ chối; HV ngoài phạm vi; không đè bản đã duyệt; ngữ cảnh không có PII.
- **Xong khi:** soạn nháp cho một lớp 12 HV; đo tỉ lệ câu HLV giữ nguyên so với bản ghép mẫu, ghi vào biên bản Đợt 3.
- **Phụ thuộc:** D3-04a.

#### D3-06 · Bài tập về nhà qua link riêng từng HV, chấm trên máy chủ — L [có điều kiện: CH8]

- **Lý do chờ:** bảng Phần B của PR #61 ghi ds-lms là "app học của học viên, giữ riêng, dùng dữ liệu NocoEdu qua API". Trong lúc chờ, **v1 = phiếu giấy D3-07 + ô "đã làm BTVN"**.
- **Học từ:**
  - nococoach `server/coach/share-service.ts`, `server/routes/public-shares.ts`, `server/coach/rate-limit.ts`, `database/main/migrations/202611200004_create_share_links.ts`, `client/pages/student/attempt.tsx`;
  - erpchess `20261023000002_assignments_puzzles.sql`;
  - covuaduongsinh `apps/ops/src/lib/operations/puzzle-grading.ts`, `apps/ops/src/collections/PuzzleProgress.ts`.
- **Thiết kế** (đã sửa theo phản biện):
  - Bảng `eduBtvn`, `eduBtvnLink`, `eduBtvnLuotLam`.
  - **Quyền theo mẫu `eduPhieuBao`/`eduBaiKiemTraKyNang`:** đọc theo id `eduBtvn` mà policy trả về; không thêm collection vào `record-access.ts`.
  - **Cột token không vào bản sao lưu** (bỏ `eduBtvnLink` khỏi snapshot; HLV tạo lại link sau khi khôi phục).
  - Giới hạn tần suất qua helper dùng chung (mục 9.1).
  - Trang công khai `/bt/:token` không trả họ tên HV; không lộ lời giải trước khi HV chọn xem; ghi đủ chuỗi nước thử.
  - Ghi rõ ngoại lệ vào edu.md.
- **Xong khi:** nhảy bước bị từ chối; hai nước gửi cùng lúc chỉ ghi một; link sai, hết hạn hay thu hồi đều ra cùng 404; HLV xem "nước sai phổ biến" của cả lớp.
- **Phụ thuộc:** D3-05a, D3-05b.

#### D1-10 · Học viên học thêm lớp phụ (ghi danh nhiều lớp) — L [chuyển từ Đợt 1; có điều kiện: CH9]

- **Học từ:** covuaduongsinh `apps/ops/src/collections/Enrollments.ts`, `apps/ops/src/lib/operations/enrollment.ts`, `student-enrollment.ts`.
- **Thiết kế:**
  - Bảng `eduGhiDanh`; `eduHocVien.lopId` vẫn là "lớp chính"; một ví số buổi cho mỗi HV.
  - Danh sách điểm danh nhận thêm HV có ghi danh còn hiệu lực.
  - **Rủi ro cao ở `record-access.ts`:** edu.md:10 cấm lọc theo id đọc trước, nên phải thiết kế scope qua cột cấu trúc hoặc mẫu đọc theo id đã có.
- **Thời điểm:** chỉ sau 15/01/2027.

#### D2-10b · Bốc thăm vòng tròn Berger, xếp hạng, TRF, FIDE ID — M–L [chuyển từ Đợt 2; có điều kiện: CH14]

- **Học từ:** erpchess `packages/chess-core/src/tournament.ts` (MIT, chỉ học ý tưởng); covuaduongsinh `apps/pair/README.md`.
- **Thiết kế:**
  - Tự viết `berger.ts`, `standings.ts` (điểm, SB, số ván thắng), `trf.ts` (xuất TRF-16 cho Swiss-Manager hoặc ds-pair).
  - Bảng `eduGiaiVan`.
  - Không nhúng bbpPairings, không JaVaFo, không thư viện GPL.
  - Bốc thăm Thụy Sĩ vẫn ngoài phạm vi.
- **Test:** n chẵn và lẻ (có bye); mọi cặp gặp đúng một lần; cân màu; TRF đúng định dạng.

### 6.4 Đợt 4 — Trải nghiệm phụ huynh

Thứ tự PR:

| #   | PR                                                         | Cỡ  | Gộp khi                | Ghi chú                                     |
| --- | ---------------------------------------------------------- | --- | ---------------------- | ------------------------------------------- |
| 1   | D4-02 Phát hành nhận xét tháng                             | S   | ngay                   | độc lập, được phép làm sớm                  |
| 2   | D4-01a Cổng phụ huynh nền: máy chủ và test                 | M   | ngay (cờ tắt)          |                                             |
| 3   | D4-01b Cổng phụ huynh nền: giao diện                       | M   | ngay (cờ tắt)          |                                             |
| 4   | D4-03a Tách dựng hồ sơ và phân bổ thành service dùng chung | M   | ngay                   | nền; phải tính cả "chờ cộng"                |
| 5   | D4-03b Nội dung cổng phụ huynh                             | M   | ngay (cờ tắt)          |                                             |
| 6   | D4-07 Đồng ý trực tuyến                                    | S–M | ngay                   |                                             |
| 7   | D4-05 Yêu cầu gia hạn                                      | M   | ngay                   | chỉ ghi yêu cầu, không tạo gói hay thu tiền |
| 8   | D4-06 Chứng nhận lên cấp và tra cứu công khai              | M–L | ngay (cờ tắt)          |                                             |
| —   | D1-09b Link thanh toán công khai (chuyển từ Đợt 1)         | M   | sau D1-09a (sau 31/12) | có điều kiện: CH8                           |
| —   | D4-09 Kênh Zalo ZNS                                        | M   | ngay                   | có điều kiện: CH19                          |
| —   | D4-10 OTP qua plugin verification                          | S–M | ngay                   | có điều kiện: CH19                          |
| —   | D4-04 Hàng đợi thông báo có duyệt (kênh tự động)           | M–L | ngay                   | có điều kiện: CH19                          |
| —   | D4-11 Tự tạo dòng chờ gửi khi sắp hết buổi                 | S   | ngay                   | có điều kiện: CH19                          |
| —   | D4-12 Dọn lịch sử gửi tin và dữ liệu đăng nhập             | S   | ngay                   | có điều kiện: đi cùng D4-04                 |

Đã chuyển: D4-08 (sinh nhật) sang Đợt 2 thành D2-11. Phần "phiếu báo hàng loạt" của D4-04 đã làm ở D1-11.

**Điều kiện mở cổng cho phụ huynh thật:**

- sau 01/01/2027, khi dữ liệu phụ huynh từ DUO-80 đã ổn định;
- D1-12 không còn nhóm "SĐT dùng chung" chưa rà;
- Thầy duyệt bề mặt công khai (CH8).

#### D4-02 · Phát hành nhận xét tháng cho phụ huynh — S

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
- **Quyền:** action `publish`: Quản trị, QLCS (cơ sở mình). HLV: không (HLV trưởng: CH11).
- **Ghi chú rủi ro (đã sửa):** import-lark ghi khoảng 16 bảng nhưng **không** ghi `eduNhanXetThang`. Unique (`hocVienId`, `thang`, `hlvId`) cho phép nhiều bản mỗi tháng: cổng hiện mọi bản đã phát hành của tháng.
- **Test:** HLV phát hành nhận 403, kể cả qua `updateOne`; QLCS phát hành lớp cơ sở khác thì id rơi vào `khongThay`; thiếu xác nhận 400; sửa sau phát hành 400, thu hồi xong thì sửa được.
- **Xong khi:** QLCS phát hành cả lớp ≤ 3 chạm.
- **Phụ thuộc:** không. Giá trị phụ thuộc việc HLV có viết nhận xét tháng không (CH20).

#### D4-01a, D4-01b · Cổng phụ huynh nền: link riêng, phiên phụ huynh, cách ly giữa các gia đình — M + M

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
- **Phụ thuộc:** N-01. Đóng PR #42: CH22.

#### D4-03a · Tách dựng hồ sơ và phân bổ thành service dùng chung — M

- **Mục đích:** phiên phụ huynh không có policy, mà `loadAllocation` bắt buộc nhận `packagePolicy` và `ledgerPolicy`, còn `/hocVien/hoSo360` (692 dòng) dựng hồ sơ hoàn toàn qua policy nhân viên. edu.md cấm viết cách tính kỳ thứ hai.
- **Thiết kế:**
  - Tách dựng hồ sơ và phân bổ thành service nhận "reader" (dùng lại D1-04a).
  - Chuyển kiểu `Profile`/`Term`/`SessionRow` và `buildNotice` sang `shared/edu-phieu-bao.ts`; client import lại.
- **Test:** đầu ra `/hocVien/hoSo360` không đổi (so chụp); `tests/client/edu-phieu-bao.test.ts` vẫn xanh; so chéo service với route.
- **Xong khi:** không còn cách tính kỳ nào nằm ở client hay ở route cổng.
- **Phụ thuộc:** D1-04a.

#### D4-03b · Nội dung cổng phụ huynh — M

- **Học từ:** covuaduongsinh `apps/web/src/app/[locale]/cong-phu-huynh/tien-do/[studentId]/page.tsx`, `apps/ops/src/lib/parent-portal.ts`, `parent-session-balance.ts`; dsc-club `docs/API.md` mục 2.
- **Server:** `POST /congPhuHuynh/hocVien {hocVienId}` qua `requireChild`, trả các khối:
  - **hồ sơ:** tên gọi ngắn (không trả `hoTen`), cấp và lộ trình 6 cấp, lớp và lịch;
  - **tiến độ:** % kỹ năng đã học của cấp hiện tại, chỉ con số;
  - **học phí:** kỳ hiện tại qua service D4-03a, **không có số tiền**; số buổi hiện hai số "đang học" và "chờ cộng" (U1);
  - **buổi gần đây:** 20 buổi; bỏ `keHoachDay`, `keHoachBuoiSau` và buổi đã hủy. **Điểm ý thức và nhận xét từng buổi ẩn mặc định** (CH20);
  - **nhận xét tháng:** chỉ bản `da_phat_hanh`, mọi bản của tháng;
  - **kiểm tra:** chỉ bài `da_chot`;
  - **lên cấp:** lịch sử, kèm chứng nhận khi có D4-06;
  - **lịch học sắp tới và buổi bị hủy hoặc dời** [bổ sung sau kiểm tra], từ `eduBuoiHoc`, `eduNgayNghi` và `eduLopLich` (L1 đã gộp theo điều kiện tiên quyết).
- **VietQR trên cổng:** chỉ số tài khoản và nội dung `HP <mã>`, **không có số tiền**; hoặc tắt mặc định cho tới khi Thầy và nocofin thống nhất quy ước nội dung chuyển khoản.
- **Client:** `/ph/hoc-vien/:id` gồm các khối Lộ trình, Học phí, Điểm danh gần đây, Nhận xét, Kiểm tra & lên cấp, Lịch sắp tới.
- **Test:** mỗi khối có một test đổi id; nhận xét và bài kiểm tra `nhap` không được trả; quét JSON không có `keHoachDay`, `ghiChuHlv`, `ngaySinh`, `soTien`, `soDienThoai`; số liệu kỳ khớp `hoSo360` (so chéo).
- **Xong khi:** phụ huynh xem số buổi còn ≤ 3 chạm từ link (tiêu chí 5); 3–5 phụ huynh thử thật xác nhận đọc hiểu được.
- **Phụ thuộc:** D4-01a, D4-01b, D4-02, D4-03a.

#### D4-07 · Đồng ý trực tuyến trong cổng, có phiên bản điều khoản — S–M

- **Học từ:** covuaduongsinh `apps/ops/src/lib/promotions/mask-name.ts`; dsc-club `DscEventRegistration.java` (`publicNameConsent`); nocoedu `/dongY/ghiNhan`, `/dongY/rutLai`.
- **Thiết kế:**
  - Văn bản điều khoản có phiên bản đặt trong `server/edu/dieu-khoan.ts`; **chỉ bản tiếng Việt có giá trị pháp lý**, en/zh là bản dịch.
  - Kênh mới `cong_ph_link`, `cong_ph_otp`; người ghi nhận `ph:<id>`.
  - **Có bước "con đã đồng ý" (`treDongY`) cho trẻ từ 7 tuổi**, theo Nghị định 13/2023.
  - **`/dongY/ghiNhan` của nhân viên cũng kiểm `phienBanDieuKhoan`** theo cùng tệp.
  - Đồng ý `cong_khai_ten` chỉ nhận từ phiên OTP, nếu có OTP.
  - Helper `dongYHieuLuc(hocVienId, mucDich)` dùng cho D4-06, báo cáo `thieuDongY` và mọi chỗ công khai.
- **Test:** phụ huynh A ghi cho con B ra 404; phiên bản cũ 400; rút lại không xoá dòng; chuỗi đồng ý → rút → đồng ý đúng trạng thái; `thieuDongY` giảm.
- **Xong khi:** đồng ý qua cổng xuất hiện trong hồ sơ 360° với kênh, thời điểm, phiên bản.
- **Phụ thuộc:** D4-01a, D4-01b.

#### D4-05 · Yêu cầu gia hạn từ phụ huynh và hàng xử lý của nhân viên — M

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

#### D4-06 · Chứng nhận lên cấp có mã tra cứu công khai và bản in A4 kèm QR — M–L

- **Học từ:**
  - covuaduongsinh `apps/ops/src/collections/Certificates.ts`, `apps/ops/src/lib/promotions/certificate-code.ts`, `mask-name.ts`, `apps/ops/src/app/api/certificates/verify/route.ts`, `apps/ops/src/app/(payload)/admin/in-chung-nhan/[ma]/page.tsx`;
  - erpchess `supabase/migrations/20261025000020_certificates.sql`, `apps/site/src/lib/verify.ts`, `apps/site/src/app/verify/[code]/page.tsx`.
- **Thiết kế** (đã sửa theo phản biện):
  - **Không cấp tự động khi HLV bấm lên cấp.** HLV tự xác nhận lên cấp, không bắt buộc bài `len_cap`, có thể ghi lùi ngày. Cấp bằng bước rõ ràng `/chungNhan/cap` do QLCS hoặc Quản trị làm, tuỳ chọn yêu cầu bài `len_cap` đã chốt và đạt. Danh sách "chờ cấp" hiện các lần lên cấp chưa có chứng nhận.
  - Bảng `eduChungNhan` không chụp lại tên HV; vào `BACKUP_TABLES` sau `eduHocVienLenCap`; có `record-access`.
  - Mã sinh bằng `crypto.randomInt` cho từng ký tự, bảng chữ bỏ 0/O/1/I/L.
  - Tra cứu công khai `/chungNhan/traCuu`: giới hạn tần suất, mã sai định dạng hay không tồn tại đều ra cùng 404. **Tên viết tắt mặc định** cho tới khi có D4-07 và đồng ý.
  - **URL trong QR đọc từ cấu hình**, trỏ một domain trung lập (CH21), để mã đã in vẫn tra được nếu cuối cùng không chốt NocoEdu.
  - Thư viện QR **giấy phép MIT**, ghim phiên bản, qua bước chặn license.
  - Thêm `/xac-thuc` vào `client-routes.test.ts`.
- **Quyền:** `edu.chungNhan` (view, manage, revoke): chỉ Quản trị thu hồi; HLV chỉ xem.
- **Test:** mã đúng bảng chữ; cấp đúng một lần (unique theo lần lên cấp); tra cứu sai và không có ra cùng 404; thu hồi hiện `da_thu_hoi`; viết tắt khi chưa có đồng ý; 429.
- **Xong khi:** in một chứng nhận A4, quét QR trên điện thoại ra đúng trang tra cứu.
- **Phụ thuộc:** D4-07 (mềm); CH21.

#### D1-09b · Link thanh toán công khai theo phiếu đề nghị — M [chuyển từ Đợt 1; có điều kiện: CH8]

- **Học từ:** erpchess `apps/site/src/app/pay/[token]/page.tsx` (noindex), `apps/site/src/lib/pay.ts`.
- **Thiết kế:**
  - `eduDeNghiThu` thêm `tokenHash`, `hetHanLuc` (30 ngày). Tạo lại link thì link cũ hết hiệu lực.
  - `GET /thanhToanCongKhai/:token` chỉ trả: tên CLB, mã HV, chữ cái đầu của tên, tên gói, số buổi, số tiền, hạn, trạng thái, tài khoản nhận và QR.
  - Trang `/tt/:token`, khổ 390 px.
- **Gợi ý:** nếu cổng phụ huynh (D4-01, D4-03) đã chạy, Thầy có thể chọn chỉ hiện đề nghị thu như một khối trong cổng, không cần link riêng.
- **Test:** khẳng định không có SĐT, họ tên đầy đủ, ngày sinh; hết hạn; đã hủy; giới hạn tần suất.
- **Phụ thuộc:** D1-09a, D4-01a.

#### D4-09 · Kênh Zalo ZNS dưới dạng dịch vụ SMS của notification-providers — M [có điều kiện: CH19]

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

#### D4-10 · Đăng nhập cổng phụ huynh bằng SĐT + OTP qua plugin verification — S–M [có điều kiện: CH19]

- **Học từ:** covuaduongsinh `apps/ops/src/app/actions/parentAuth.ts`, `apps/ops/src/lib/otp/codes.ts`, `apps/ops/src/lib/otp/provider.ts`; dsc-club `docs/API.md` mục 1.
- **Thiết kế:** **dùng `@nocobase/app-plugin-verification@0.1.0-beta.1`**. Gói đã có trong devDependencies nhưng chưa đăng ký trong `server/plugins.ts`.
  - Đăng ký sau authentication, notification và notification-providers; chạy migration của plugin; cần keyring secrets ổn định.
  - Scene `congPhuHuynh`: audience `public`; `shouldDeliver` tra phụ huynh có liên kết HV (target không hợp lệ vẫn nhận cùng phản hồi); target dạng `+84…`.
  - `/congPhuHuynh/otp/xacNhan` gọi `verification.verify()` rồi tạo phiên gắn **mọi** phụ huynh cùng SĐT.
  - **Không** tự viết bảng OTP hay bảng giới hạn.
- **Điều kiện trước khi bật:** báo cáo "SĐT dùng chung" của D1-12 đã được rà, vì `eduPhuHuynh.soDienThoai` không unique.
- **Test:** SĐT có và không có cho cùng phản hồi; vượt ngưỡng; mã hết hạn hoặc dùng lại bị từ chối; production thiếu kênh thì OTP tắt; không lưu SĐT thô.
- **Phụ thuộc:** D4-01a, D4-09 (hoặc một kênh SMS bất kỳ), D1-12.

#### D4-04 · Hàng đợi thông báo phụ huynh có duyệt (kênh tự động) — M–L [có điều kiện: CH19]

- **Học từ:** covuaduongsinh `apps/ops/src/collections/Notifications.ts`, `apps/ops/src/lib/notifications/send-core.ts`.
- **Phạm vi sau phản biện:**
  - PR 1 (phiếu báo hàng loạt ở client) đã là D1-11.
  - PR này chỉ làm khi có kênh tự động (D4-09): hàng `cho_duyet → da_duyet → dang_gui → da_gui|loi`, gửi qua `send()` kèm `idempotencyKey` `edu-tbph:<id>`, SĐT đọc đúng lúc gửi.
  - **Thiết kế chung một hàng đợi với chăm sóc Đợt 2** (kênh `thu_cong` tương đương "gọi điện"), không làm hai hàng đợi gửi phụ huynh.
  - `onStatusChanged` chạy ngữ cảnh hệ thống, nên phải kiểm rõ gói của kỳ hiện tại trước khi ghi dấu `eduPhieuBao`.
  - Không ghi cứng số `BACKUP_VERSION`.
- **Quyền:** `edu.thongBaoPH` (view, create, approve). Kế toán tạo được nhưng **không duyệt**. Người duyệt có bắt buộc khác người tạo: CH11.
- **Phụ thuộc:** D4-03a, D4-09, D2-01.

#### D4-11 · Tự tạo dòng chờ gửi khi HV chạm "sắp hết" hoặc "vượt gói" — S [bổ sung sau kiểm tra; có điều kiện: CH19]

- **Học từ:** erpchess `20261026000022_notifications.sql` (`reminder_rules.days_before`); covuaduongsinh `Notifications` loại `sap_het_buoi`.
- **Thiết kế:** chạy theo lịch, cửa sổ cấu hình trong `eduLuatNhac` (D2-08), chống tạo lặp theo kỳ. **Chỉ tạo dòng `cho_duyet`**, không gửi thẳng.
- **Phụ thuộc:** D4-04, D2-08.

#### D4-12 · Lịch dọn lịch sử gửi tin và dữ liệu đăng nhập — S [bổ sung sau kiểm tra]

- **Thiết kế:**
  - Đặt hạn lưu cho lịch sử delivery của plugin notification (có SĐT và nội dung tin).
  - Kiểm lịch dọn link, phiên đã có ở D4-01 và phần OTP do plugin verification tự lo.
  - Gom các quy tắc hạn lưu vào edu.md, cạnh quy tắc 365 ngày của `eduLienHe`.
- **Phụ thuộc:** D4-01a, D4-04.

---

## 7. Cách dùng thử và so sánh sau mỗi đợt

**Nhịp:** PR "ngay" xong QA thì gộp và lên production; PR "sau 31/12" để mở tới hết lượt nhập Lark cuối (mục 5.6). Mỗi đợt **dùng thử 2 tuần** trên dữ liệu thật tính từ khi PR cuối của đợt lên production, rồi viết biên bản. Vì thế biên bản Đợt 1 chỉ chấm các PR ghi tiền và buổi sau khi chúng lên production (từ tháng 01/2027); PR chỉ đọc có thể thử sớm hơn. Thầy quyết: đi tiếp, sửa, hay dừng mảng đó vì nền tảng khác tốt hơn rõ.

| Đợt     | Ai thử                                                        | Kịch bản đo chính                                                                                                                                                                                                                                                                              | Tiêu chí (Phụ lục A.2) |
| ------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| 0 + 1   | Thầy, Kế toán, 1 QLCS                                         | (1) Bảng lệch số dư buổi của DUO-80 đợt 1: tỉ lệ HV khớp số buổi còn và tổng thu theo tháng. (2) Thời gian việc cuối tháng: báo phí 30 HV (D1-11), đối chiếu doanh thu thu/ghi nhận (D1-04b). (3) Đối chiếu KPI với dashboard Lark (D1-03a). (4) Tỉ lệ dự báo hết buổi đúng sau 4 tuần (D1-07) | 1 (hàng A), 2, 4, 7    |
| 2       | QLCS 1–2 cơ sở (và CSKH nếu CH11 có)                          | 20 lead thật qua form: thời gian tới cuộc gọi đầu, % việc trong SLA (D2-13), tỉ lệ hẹn → đến → đăng ký (D2-02b), số liên hệ trùng sinh ra (phải bằng 0)                                                                                                                                        | 1 (hàng B), 3, 5       |
| 3       | 2–3 HLV (trong đó 1 lần dạy thay), COS Đào tạo                | Điểm danh và nhận xét một lớp 12 HV trên điện thoại 390 px: thời gian, số chạm, có tràn ngang không (màn lưu một lần là L7; chưa có L7 thì đo tab Điểm danh hiện có làm mốc). Một buổi dạy thay không cần QLCS điểm danh hộ. In một phiếu bài tập                                              | 1 (hàng C), 5          |
| 4       | Thầy, 3–5 phụ huynh tình nguyện (có đồng ý), Ops kiểm bảo mật | Phụ huynh xem số buổi ≤ 3 chạm; tỉ lệ phụ huynh mở link; checklist 8 mục bảo vệ dữ liệu; thử tay đổi id, dùng token hết hạn, gửi dồn                                                                                                                                                           | 1 (hàng D), 3, 5       |
| Mọi đợt | Dev, Ops                                                      | CI xanh; thời gian làm một PR nhỏ có test; sự cố trong 30 ngày; RAM/CPU VPS; số commit                                                                                                                                                                                                         | 4, 6, 7, 8, 9          |

**Quy tắc so sánh công bằng:**

- Chạy **cùng kịch bản** trên các nền tảng có tính năng tương ứng (xem cột Phụ lục A).
- Ở nền tảng khác **chỉ dùng dữ liệu mẫu** hoặc dữ liệu sẵn có của chính nền tảng đó. **Không đưa dữ liệu thật của trẻ sang app khác.**
- Tiêu chí 2 chấm cho NocoEdu và dsc-club trên **cùng** bảng lệch DUO-80.
- Ops điền các ô "?" ở Phụ lục A trước khi chấm tiêu chí 3 và 4.

**Ghi kết quả:**

- `docs/plans/YYYY-MM-DD-ket-qua-so-sanh-dot-<n>.md` trong nocoedu, tiếng Việt, gồm:
  1. danh sách PR đã gộp;
  2. số đo các kịch bản;
  3. bảng điểm 9 tiêu chí × 6 nền tảng theo trọng số ở A.2;
  4. các ô Phụ lục A đã đổi, kèm bằng chứng;
  5. ý kiến người thử;
  6. quyết định của Thầy.
- Cập nhật luôn Phụ lục A của kế hoạch này.

---

## 8. Rủi ro và cách giảm

| #   | Rủi ro                                                                                                                                                                                                      | Cách giảm                                                                                                                                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Lệch với LOPONE-12 (gốc): L1 gộp trễ, hoặc L3 đổi thiết kế (bảng gói, đợt thu) kéo theo D1-09a, D1-04b, D1-07, D1-06a                                                                                       | Bảng mục trùng ở 5.5; mọi PR phụ thuộc ghi rõ "sau Ln"; D1-04b đọc đợt qua một hàm để L3 thêm đợt không phải sửa lại; Dev L3 rà tên bảng `eduGoiHoc`             |
| R2  | Sửa `record-access` (dạy thay, ghi danh nhiều lớp, cổng) làm lộ HV cho người khác                                                                                                                           | Scope hẹp riêng, không mở rộng `MY_CLASSES`; test "quyền thừa" bắt buộc; chạy Postgres; D1-10 để sau cùng                                                        |
| R3  | Bề mặt công khai đầu tiên (cổng, chứng nhận, link thanh toán, BTVN, form) bị dò token hay spam                                                                                                              | Token băm, hạn ngắn, thu hồi, 404 đồng nhất, giới hạn tần suất qua IP thật, `noindex`, `no-store`; bật bằng cờ, mặc định tắt; Thầy duyệt từng bề mặt (CH8)       |
| R4  | Thay đổi cắt ngang mọi chỗ cộng tiền (hủy phiếu ở L3) bị sót                                                                                                                                                | Helper `ACTIVE_PAYMENT` + test liệt kê nguồn; hồi quy báo cáo, đối soát, CSV, AI                                                                                 |
| R5  | Đụng DUO-80 (`import-lark` chế độ cập nhật sửa tiền và ngày của khoản Lark; ghép phụ huynh theo SĐT)                                                                                                        | Không sửa `server/edu/lark/*` trước 01/01; PR ghi tiền hoặc buổi **chưa gộp vào `main`** trước lượt nhập cuối 31/12 (mục 5.6)                                    |
| R6  | Xung đột số `BACKUP_VERSION` và seed giữa nhiều PR song song                                                                                                                                                | Gộp tuần tự theo thứ tự ở mục 6; nâng số lúc gộp; N-01 bắt thứ tự                                                                                                |
| R7  | nocofin nhập `thanhToan` **không lọc trạng thái**: phiếu hủy (L3), gói hủy (D1-06a) và nhiều dòng thu của cùng một gói (thu theo đợt) làm báo cáo nocofin sai khi so sánh                                   | Mục "Tác động lên nocofin" trong mỗi PR; giữ nghĩa cột; chỉ thêm cột                                                                                             |
| R8  | Hiệu năng báo cáo toàn CLB (phân bổ theo lô, KPI, hàng đợi) trên VPS                                                                                                                                        | Test hiệu năng 2.000 HV × 208.000 điểm danh; đọc theo lô id; giới hạn số dòng                                                                                    |
| R9  | Phụ thuộc ngoài (Zalo OA, LLM, lichess.org) không sẵn sàng hoặc tốn phí                                                                                                                                     | Tất cả là tính năng có điều kiện; có đường thủ công thay thế (copy lời nhắn, gợi ý theo mẫu, nhập CSV)                                                           |
| R10 | Văn bản tự do (lý do, ghi chú chăm sóc, phản ánh, nhận xét) chứa thông tin nhạy cảm về trẻ                                                                                                                  | Giới hạn độ dài, nhắc trên form, che trong audit, chặn MCP, không ext/AI; AI chỉ nhận ngữ cảnh đã lọc                                                            |
| R11 | Hai thông tin trái nhau về app khác đang chạy hay không (nocofin, NocoCRM) làm sai tiêu chí 4                                                                                                               | Ops xác nhận trước biên bản Đợt 1                                                                                                                                |
| R12 | Mã chứng nhận đã in không tra được nếu cuối cùng không chốt NocoEdu                                                                                                                                         | URL QR qua cấu hình, domain trung lập chuyển hướng (CH21)                                                                                                        |
| R13 | Thêm việc cho QLCS (phát hành nhận xét, duyệt gửi, hàng đợi)                                                                                                                                                | Thao tác hàng loạt, ≤ 3 chạm; đo trong biên bản; Thầy cân nhắc vai mới (CH11)                                                                                    |
| R14 | Giấy phép: vô tình kéo GPL qua phụ thuộc bắc cầu                                                                                                                                                            | CI chặn license; ghim phiên bản; chỉ dùng danh sách đã kiểm ở D3-05 và thư viện QR MIT                                                                           |
| R15 | Nhiều PR "sau 31/12" (khoảng 10) cùng chờ gộp sau lượt nhập cuối, đúng lúc HLV bắt đầu điểm danh trên NocoEdu (01/01) và L2–L3 của LOPONE-12 chạy (từ khoảng 04/01): xung đột rebase, migration, seed quyền | Giữ PR nhỏ, rebase hằng tuần; số migration và `BACKUP_VERSION` lấy lúc gộp; gộp tuần tự theo thứ tự ở mục 5.6, L3 trước; mỗi PR chạy lại job Postgres sau rebase |
| R16 | L1 chưa có PR và tách từ `main` cũ; điều kiện tiên quyết bị trễ làm trễ cả Đợt 0                                                                                                                            | Mở PR L1 sớm, cập nhật theo `main` (`4404a94`), COS chốt mốc bản thử (22/12 hay 29–30/12)                                                                        |

---

## 9. Quyết định

### 9.1 Trợ lý tự đặt (Thầy rà và sửa nếu không đồng ý)

1. **Đợt 0** (N-01…N-04) là ngoại lệ có chủ đích của Cách A: nhỏ, giảm rủi ro cho mọi đợt, sửa lỗi đang chạy.
2. **Chuyển đợt:**
   - D1-10 sang Đợt 3 (là việc lớp và điểm danh, chưa có bằng chứng nhu cầu);
   - D1-09b sang Đợt 4 (bề mặt công khai cho phụ huynh);
   - D2-10b sang Đợt 3 (quản lý giải);
   - D4-08 sang Đợt 2 thành D2-11 (nhắc nội bộ, thuộc chăm sóc).
3. **Bỏ** D3-08 (Lichess) và D3-09 (Glicko-2), chỉ giữ dòng so sánh.
4. **Số chứng từ cấp theo bộ đếm an toàn trong transaction của LOPONE-12 (§6, L3)**, theo quyết định 1 của chủ nhân; kế hoạch này không dùng cách "số lớn nhất + 1" đã đề xuất ở bản nháp đầu. Mã đề nghị thu `DN-YYYY-NNNNN` dùng cùng cơ chế. Ghi chú cho Dev L3: lệnh khôi phục sao lưu không ghi đè dòng trùng id nên bộ đếm có thể thấp hơn số đã khôi phục, cần test "khôi phục rồi ghi tiếp vẫn đúng số kế tiếp". Tiền tố do L3 chốt, lưu ý không trùng `PT-YYYY-NNNN` của nocofin.
5. **LOPONE-12 là gốc (quyết định 1)**; kế hoạch này theo các quyết định đã duyệt của nó:
   - D1-06 chỉ hủy gói bán nhầm (không hoàn tiền);
   - biên nhận theo U3, do L3 làm;
   - mã ưu đãi chờ, vì U2 (mặc định không làm);
   - chỉ Quản trị hủy phiếu;
   - cộng buổi theo đợt thu (U1);
   - sổ quỹ và lương HLV trong NocoEdu (U5).
6. **Một helper giới hạn tần suất dùng chung** cho mọi route công khai (gợi ý `server/edu/gioi-han.ts`), đặt trên cache của app (`@nocobase/caching`), IP lấy qua `Auth.clientAddress` + `trustedProxies`. Người làm kiểm adapter cache có bền và dùng chung giữa nhiều tiến trình không; nếu không thì chuyển sang bảng DB, và bảng này không vào `BACKUP_TABLES`.
7. **Mọi bề mặt công khai bật bằng biến môi trường, mặc định tắt**, chờ CH8.
8. **Cổng phụ huynh mặc định:** không hiện tiền; không hiện điểm ý thức và nhận xét từng buổi; chỉ hiện nhận xét tháng đã phát hành (mọi bản của tháng); tên gọi ngắn. Thầy đổi ở CH20.
9. **Quy ước kỳ nhận xét:** mở rộng tương thích ngược thành K1–K99; Kn là các buổi có mặt thứ 5(n−1)+1 đến 5n trong năm; CN là cả năm.
10. **Định nghĩa KPI** (đang học, mới, rời, giữ chân, tái tục 30 ngày) như D1-03, in ngay trên trang.
11. **Hạn lưu:** PII của khách dự sự kiện và các bảng có PII mới theo quy tắc 365 ngày như `eduLienHe`.
12. **Dạy thay:** cửa sổ mặc định từ hôm qua tới ngày mai; đổi GV buổi đã điểm danh thì chặn, trừ Quản trị có lý do.
13. **Gộp trùng:** chỉ phụ huynh, chỉ Quản trị, chỉ sau 31/12.
14. **Giữ nghĩa `thanhTien`** là "số phải thu sau giảm"; mọi thay đổi cột tiền chỉ thêm cột.
15. **Thứ tự PR trong mỗi đợt** như các bảng ở mục 6 (PR không ghi tiền hay buổi trước; PR ghi tiền hoặc buổi gộp sau 31/12).
16. **Gộp vào `main` theo mục 5.6** (quyết định 3, 09/12/2026).
17. **Mục trùng với LOPONE-12** đã bỏ hoặc gộp như bảng ở mục 5.5; đề nghị Thầy duyệt bảng đó cùng bản kế hoạch này.

### 9.2 Để người triển khai tự quyết

- Tên migration, tên tệp, tên mã lỗi, tên hằng.
- Chia nhỏ hơn một PR nếu thấy cần, miễn mỗi PR có test và giữ thứ tự phụ thuộc.
- Bố cục giao diện trong khuôn shadcn/ui và token sẵn có.
- Cách đọc theo phạm vi cụ thể cho báo cáo KPI (D1-03a), miễn không lộ tên ngoài phạm vi và ghi rõ trong kế hoạch tính năng.
- Cách gắn danh sách chặn MCP (N-02).
- Dùng `defineSchedule` giờ cố định hay quét định kỳ cho nhắc (D2-08).
- Chọn thư viện nén (D1-11) và thư viện QR (D4-06) trong nhóm giấy phép MIT, có kiểm license.
- Ngưỡng hiệu năng cụ thể, kích thước lô đọc, giới hạn số dòng báo cáo.
- Mô hình lưu phiên phụ huynh nhiều người (tập id hay khoá SĐT), miễn D4-10 dùng được và mỗi request tính lại.
- Chi tiết kịch bản mở lời và câu chữ giao diện, qua người duyệt câu chữ.

---

## 10. Câu hỏi cho Thầy

Chỉ gồm câu làm thay đổi thứ sẽ xây. Đã gộp và khử trùng từ 4 đợt. Ba quyết định ngày 09/12/2026 đã trả lời CH1, CH2, CH4 và một phần CH5, CH6, CH7.

### 10.1 Đã được trả lời

| #   | Câu hỏi (rút gọn)                                                      | Trả lời                                                                                                                                                                     | Áp vào                              |
| --- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| CH1 | Sổ quỹ và lương HLV: NocoEdu (LOPONE-12) hay nocofin?                  | **NocoEdu** (quyết định 2; U5 ngày 07/12): L2 và L5. EzyERP thử song song, Thầy chọn sổ gốc sau. Không còn "để nocofin lo"; giữ ghi chú rủi ro nocofin không lọc trạng thái | 2.2, 5.1, D1-04b, D1-08, D2-09, A.4 |
| CH2 | L1 và L3 của LOPONE-12 còn chạy không, trùng với kế hoạch này thì sao? | **LOPONE-12 là gốc** (quyết định 1). L1 gộp trước Đợt 0. D3-10 và D1-13 vào L1; D1-02, D1-05a vào L3; D3-02 vào L7; phần còn lại dựng trên L1 và theo U1–U5                 | 5.5, 6.1, 6.3                       |
| CH4 | Giữ quyết định 07/12 "không hoàn tiền khi nghỉ giữa gói" không?        | **Giữ** (LOPONE-12 mục 7 #2, theo quyết định 1). D1-06 chỉ còn hủy gói bán nhầm; D1-06b bỏ                                                                                  | D1-06a, D1-06b                      |

### 10.2 Còn mở, kèm mặc định an toàn

Nếu Thầy chưa trả lời, người triển khai dùng cột "Mặc định an toàn".

| #    | Câu hỏi                                                                                                                                                                                                                                        | Đổi gì                                                                | Mặc định an toàn                                                                                     |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| CH3  | Cho kéo **N-03 và D3-01a (đổi GV, dạy thay) lên trước 01/01/2027** (ngoại lệ của Cách A) không? Ai được đổi GV của buổi? GV dạy thay xem lớp trong bao lâu (chỉ ngày dạy, hay từ hôm trước đến hôm sau)?                                       | Lịch Đợt 3; scope dạy thay                                            | Kéo lên; QLCS và Quản trị đổi GV; cửa sổ từ hôm qua tới ngày mai. Nếu chưa kịp thì QLCS điểm danh hộ |
| CH5  | **Đã trả lời một phần:** U2 (07/12) chốt quà gắn gói, không ưu đãi thêm, nên mã ưu đãi (D1-05b) mặc định không làm. **Còn mở:** người bán có được gõ giá hoặc số buổi ngoài bảng gói của L3 (quyền `customPrice`) không?                       | Mở khóa ô giá ở L3; làm D1-05b hay không                              | Không cấp `customPrice`; không làm D1-05b                                                            |
| CH6  | **Đã trả lời một phần:** LOPONE-12 §7c chốt chỉ Quản trị hủy phiếu thu và khóa kỳ lương. **Còn mở:** Quản lý cơ sở có được (a) điều chỉnh số buổi, (c) hủy gói, (d) gộp trùng phụ huynh trong cơ sở mình không? Kế toán có được hủy gói không? | Seed quyền D1-01, D1-06a, D2-05                                       | Chỉ Quản trị                                                                                         |
| CH7  | **Đã trả lời một phần:** sổ quỹ ở NocoEdu (L2) nên đối soát sao kê khớp với học viên đặt ở NocoEdu, không ở nocofin. **Còn mở:** tài khoản nào nhận học phí, sao kê xuất dạng gì (CSV, những cột nào)?                                         | Bộ đọc cột của D1-08                                                  | Chưa làm D1-08 cho tới khi có mẫu sao kê                                                             |
| CH8  | Thầy cho phép **bề mặt công khai** nào (mỗi mục có/không): link cổng phụ huynh (D4-01), tra cứu chứng nhận (D4-06), link thanh toán (D1-09b), trang đăng ký trên NocoEdu (D2-03b), link làm BTVN cho học viên (D3-06, hay đặt ở ds-lms)?       | Bật hay bỏ 5 tính năng; kiến trúc D3-06                               | Làm D4-01 và D4-06 nhưng cờ tắt, chưa bật cho người ngoài; không làm D2-03b, D1-09b, D3-06           |
| CH9  | Hiện có học viên **học hai lớp cùng lúc** không, khoảng bao nhiêu em?                                                                                                                                                                          | Không có thì bỏ D1-10                                                 | Không làm D1-10                                                                                      |
| CH10 | Trẻ **học thử mà không đăng ký**: giữ hồ sơ (tên, năm sinh) mãi ở "Đã nghỉ", hay ẩn danh hoặc xoá sau N ngày (ví dụ 365)?                                                                                                                      | Thêm lệnh dọn và ngoại lệ xoá cứng ở D2-02a                           | Ẩn danh hoặc xoá sau 365 ngày, như liên hệ tuyển sinh                                                |
| CH11 | Có cần **vai mới**: (a) CSKH/lễ tân dùng chăm sóc, phản ánh, tuyển sinh; (b) HLV trưởng duyệt nhận xét và thông báo? Người duyệt có bắt buộc **khác người tạo** không?                                                                         | Seed quyền D2-01, D2-04, D2-07, D4-02, D4-04                          | Không tạo vai mới; QLCS đảm nhiệm; người duyệt có thể trùng người tạo                                |
| CH12 | Có cho dùng **ngày-tháng sinh** để nhắc sinh nhật nội bộ (D2-11), khi DS-60 chỉ cho đọc ngày sinh qua `/hocVien/ngaySinh`? Nhắc cả sinh nhật HLV không?                                                                                        | Làm D2-11 hay không                                                   | Không làm D2-11                                                                                      |
| CH13 | Bảng Lark **"Tương tác PH", "Interaction Lead", "Trial lesson"** chỉ lưu trữ (như DUO-80) hay nhập lịch sử vào bảng mới?                                                                                                                       | Thêm lệnh nhập cho D2-01, D2-02                                       | Chỉ lưu trữ                                                                                          |
| CH14 | **Giải đấu:** NocoEdu chỉ cần đăng ký sự kiện và xuất TRF, hay tự bốc thăm vòng tròn (D2-10b), thậm chí Thụy Sĩ?                                                                                                                               | Làm D2-10b hay không; cỡ                                              | Không làm D2-10b; chỉ đăng ký sự kiện (D2-10a) và xuất CSV                                           |
| CH15 | **Bản nháp điểm danh trên điện thoại** (phần D3-02 của L7): giữ cả nhận xét trong máy HLV tối đa 24 giờ (ghi vào chính sách), hay chấp nhận mất nhận xét khi rớt mạng?                                                                         | Thiết kế `localStorage` của L7                                        | Chỉ giữ trạng thái điểm danh, không giữ nhận xét; xoá ngay khi lưu xong                              |
| CH16 | **Phòng Đào tạo** có cần khung giáo án theo cấp (D3-03) không?                                                                                                                                                                                 | Làm D3-03 hay không                                                   | Không làm D3-03                                                                                      |
| CH17 | **AI soạn nháp nhận xét:** chạy qua runner gói thuê bao trên một máy, hay `OnlineAgent` + API key trên VPS? CLB có đồng ý gửi nhận xét đã ẩn tên ra dịch vụ AI không?                                                                          | Làm D3-04b hay không, và kiến trúc                                    | Không làm D3-04b; giữ nút "Gợi ý theo mẫu"                                                           |
| CH18 | Bài HLV soạn trong **thư viện bài tập** là của chung toàn CLB ngay khi lưu, hay riêng của HLV tới khi chia sẻ?                                                                                                                                 | Phạm vi dữ liệu D3-05                                                 | Riêng của HLV tới khi chia sẻ                                                                        |
| CH19 | CLB đã có **Zalo OA** xác thực doanh nghiệp chưa, và **app nào** (NocoEdu, nocofin hay covuaduongsinh) được giữ OA?                                                                                                                            | Chưa có OA hoặc không giao cho NocoEdu: bỏ D4-09, D4-10, D4-04, D4-11 | Không làm D4-09, D4-10, D4-04, D4-11; báo phụ huynh bằng gửi tay (D1-11)                             |
| CH20 | Cổng phụ huynh có hiện **số tiền học phí**, **nhận xét từng buổi chưa duyệt**, **điểm ý thức** không? HLV có thật sự viết **nhận xét tháng** không?                                                                                            | Nội dung D4-03b; mức ưu tiên D4-02                                    | Không hiện tiền, điểm ý thức, nhận xét từng buổi; chỉ nhận xét tháng đã phát hành                    |
| CH21 | **Chứng nhận:** tên đầy đủ cần mục đích đồng ý mới `cong_khai_ten`, hay dùng `xep_hang_cong_khai` hiện có? Ai ký? Tiền tố mã (covuaduongsinh đã dùng `DSC-<CAP>-<NĂM>-…`)? Domain cho QR (đề xuất `dsc.edu.vn/xac-thuc` chuyển hướng)?         | D4-06, D4-07                                                          | Tên viết tắt; tiền tố `DSC-<CAP>-<NĂM>-`; chưa in chứng nhận cho tới khi có domain QR                |
| CH22 | **Đóng PR #42** để D4-01 thay thế không?                                                                                                                                                                                                       | Tránh hai thiết kế cổng                                               | Chưa đóng; D4-01 dựng mới, không dùng lại mã của PR #42                                              |

---

## Phụ lục A. So sánh tính năng của 6 nền tảng quản lý CLB

Mã đã đọc (bản sao nông, đọc xong đã xoá): nocoedu `4404a94` (09/12), covuaduongsinh `b09ea05` (27/11), dsc.edu.vn `f3dc444` (08/12), dsc-club bản trên máy `2b65d8f` (08/12, chỉ đọc), nocofin `976be2d` (22/11), nococoach `b58c9cf` (20/11), erpchess `bc34654` (02/11).

Ký hiệu: ✅ có đầy đủ · 🟡 có một phần · ❌ không có · ? chưa kiểm được.

### A.1 Bảng so sánh tính năng × nền tảng

#### A. Quản lý, học phí, báo cáo (Đợt 1)

| #   | Tính năng                                                        | nocoedu | covuaduongsinh | dsc.edu.vn (dsc-club) | nocofin | nococoach | erpchess | Bằng chứng / ghi chú                                                                                                                                                                                         |
| --- | ---------------------------------------------------------------- | ------- | -------------- | --------------------- | ------- | --------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1  | Cơ sở, lớp, lịch lớp, học viên và phụ huynh liên kết nhiều-nhiều | ✅      | ✅             | 🟡                    | ❌      | ❌        | ✅       | nocoedu `eduCoSo/eduLop/eduLopLich/eduHocVienPhuHuynh`, `/buoiHoc/taoTheoLich`. dsc-club ghi lịch dạng chữ (bot báo `unreadableSchedules`). nocofin chỉ giữ mã học viên.                                     |
| A2  | Ngày nghỉ lễ chặn sinh buổi                                      | ❌      | ✅             | ❌                    | ❌      | ❌        | ?        | covua có `holidays` và `timetable.ts`. Không tìm thấy ở nocoedu và dsc-club.                                                                                                                                 |
| A3  | Điểm danh nhiều trạng thái kèm loại buổi                         | ✅      | 🟡             | ✅                    | ❌      | ❌        | ✅       | covua có 3 trạng thái `co_mat/vang/phep`. erpchess có `present/late/absent/excused`.                                                                                                                         |
| A4  | Gói buổi, tự trừ theo thứ tự nộp (FIFO)                          | ✅      | ✅             | ✅                    | ❌      | ❌        | 🟡       | erpchess có `plans.sessions` nhưng không trừ theo điểm danh. covua tính trong `session-balance.ts`.                                                                                                          |
| A5  | Học bù, học thử, buổi tặng, test không trừ buổi                  | ✅      | 🟡             | ✅                    | ❌      | ❌        | ❌       | covua không có loại buổi; phải cộng/trừ tay bằng `session-adjustments` (chỉ thêm dòng, có lý do).                                                                                                            |
| A6  | Bảo lưu theo khoảng ngày                                         | ❌      | 🟡             | ✅                    | ❌      | ❌        | ❌       | dsc-club có `dscclub_freezes`. covua chỉ có `ngayNghi/ngayQuayLai` (tạm nghỉ).                                                                                                                               |
| A7  | Ghi nhận thu học phí, phiếu thu có mã                            | ✅      | ✅             | ✅                    | ✅      | ❌        | ✅       | covua mã `PT-{CS}-YYYYMM-NNNN`. nocofin tách THU-HP-CLB và THU-BAN-SACH. erpchess mã `HD-YYYY-NNNN`.                                                                                                         |
| A8  | Danh sách cần thu và nhắc thu                                    | ✅      | ✅             | ✅                    | ❌      | ❌        | ✅       | nocoedu: tab Cần thu và web push `edu.tuition-collection-due`. dsc-club: bấm "Chép tin" rồi "Đã nhắc". erpchess: `reminder_rules` và `reminder_sent` chống nhắc trùng (pg_cron).                             |
| A9  | Phiếu báo hoặc hoá đơn có VietQR                                 | 🟡      | ✅             | ❌                    | ❌      | ❌        | ✅       | nocoedu có `/thanhToan/vietQr` và ảnh phiếu báo gửi tay, chưa bật. covua có `tuition-notices` và `payments/vietqr.ts`. erpchess tự sinh mã EMVCo kèm CRC.                                                    |
| A10 | Bảng giá gói và giảm giá/mã khuyến mãi                           | 🟡      | 🟡             | 🟡                    | 🟡      | ❌        | ✅       | nocoedu chỉ có ưu đãi tiền sách. covua chỉ giảm giá ở POS sách. nocofin có `finTuitionPackages`, không cho sửa giá trên form. erpchess có `discounts` (phần trăm hoặc số tiền, số lượt, thời hạn, thống kê). |
| A11 | Đối soát với sao kê ngân hàng                                    | ❌      | ✅             | ❌                    | ❌      | ❌        | ❌       | covua có `bank-transactions` và `reconcile-rules`. "Đối soát" của nocoedu là khớp buổi với gói, không phải sao kê.                                                                                           |
| A12 | Sổ quỹ, thu chi, chuyển quỹ, huỷ phiếu                           | 🟡      | ✅             | ❌                    | ✅      | ❌        | ❌       | nocoedu chỉ có "Sổ thu chi" của khoản thu. nocofin có `finTransfers` và xuất Excel. covua có `fund-accounts`, `expenses` có duyệt, `refunds`.                                                                |
| A13 | Thù lao HLV                                                      | 🟡      | ✅             | ❌                    | 🟡      | ❌        | ❌       | nocoedu có `thuLaoMotBuoi` nhưng chưa chi trả. Bước 2d của nocofin chưa làm. covua có `payroll.ts`.                                                                                                          |
| A14 | Báo cáo vận hành và KPI theo vai trò                             | ✅      | ✅             | 🟡                    | 🟡      | ❌        | 🟡       | covua có `kpi/forRole.ts`. dsc-club chỉ báo cáo qua bot API (`low-sessions`, `absent`, `revenue/by-package`). nocofin chỉ báo cáo tiền. erpchess có báo cáo theo học viên và thống kê 7 ngày.                |
| A15 | Bảng dữ liệu kiểu Larkbase (view, lọc, sửa tại ô)                | ✅      | 🟡             | ✅                    | ❌      | ❌        | ❌       | nocoedu dùng table-views. Lưới kiểu Larkbase của dsc-club lên production 08/12. covua chỉ có danh sách của Payload admin.                                                                                    |
| A16 | Nhập/xuất CSV hoặc Excel                                         | ✅      | ✅             | 🟡                    | ✅      | 🟡        | 🟡       | covua nhập CSV/XLSX có bước xem trước. nocofin nhập CSV, xuất Excel. dsc-club chỉ xuất CSV đăng ký sự kiện. nococoach chỉ nhập puzzle.                                                                       |
| A17 | Sách: danh mục, phát sách, tiền sách                             | ✅      | ✅             | ✅                    | 🟡      | ❌        | ❌       | covua có thêm POS `sale`. nocofin chỉ có khoản mục "Bán sách".                                                                                                                                               |

#### B. Tuyển sinh, chăm sóc (Đợt 2)

| #   | Tính năng                                                                               | nocoedu | covuaduongsinh | dsc.edu.vn (dsc-club) | nocofin | nococoach | erpchess | Bằng chứng / ghi chú                                                                                                                                                                                 |
| --- | --------------------------------------------------------------------------------------- | ------- | -------------- | --------------------- | ------- | --------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Lead/liên hệ có trạng thái phễu                                                         | 🟡      | ✅             | 🟡                    | ❌      | ❌        | ✅       | `eduLienHe` của nocoedu có 4 trạng thái và kênh, không có người phụ trách. dsc: form gửi vào EzySupport/EzyCRM, mới là bản thử. erpchess: `new/contacted/trial/won/lost` kèm `assigned_to`.          |
| B2  | Ngày nhắc gọi lại có thông báo                                                          | ✅      | ✅             | ?                     | ❌      | ❌        | ❌       | nocoedu có `ngayNhac` và push `edu.admissions-due`. covua có `care-queues` và `care-sla`.                                                                                                            |
| B3  | Hẹn học thử gắn lịch HLV                                                                | 🟡      | 🟡             | 🟡                    | ❌      | ❌        | ✅       | erpchess có `schedule_trial` tạo `calendar_events` loại `trial`. nocoedu chỉ có loại buổi "học thử" khi điểm danh.                                                                                   |
| B4  | Chuyển lead thành phụ huynh và học viên, ghi danh luôn                                  | ❌      | ✅             | ?                     | ❌      | ❌        | ✅       | covua `leads/convert.ts` giữ dữ liệu lead và cho ghi danh lớp tuỳ chọn. nocoedu chỉ đổi trạng thái sang `da_chot`.                                                                                   |
| B5  | Thu lead từ web/landing, ghi nguồn UTM                                                  | 🟡      | ✅             | 🟡                    | ❌      | ❌        | ?        | nocoedu nhận lead qua webhook NocoCRM (`EDU_CRM_WEBHOOK_TOKEN`). covua có `landing-pages`, `attribution`, chi phí trên mỗi lead. dsc.edu.vn có `/tuyen-sinh`, mới là bản thử.                        |
| B6  | Nhật ký tương tác, chăm sóc phụ huynh                                                   | ❌      | ✅             | 🟡                    | ❌      | ❌        | 🟡       | covua có `care-interactions`. dsc: EzyCRM kèm tin Zalo, bản thử (CRM-11/12). erpchess: chat giữa nhân viên và phụ huynh. Bảng "Tương tác PH" của Lark chưa có chỗ trong nocoedu (nhóm C của DUO-80). |
| B7  | Chăm sóc nâng cao: nguy cơ nghỉ học, chiến dịch giữ chân, khảo sát, phản ánh, gộp trùng | ❌      | ✅             | 🟡                    | ❌      | ❌        | ❌       | covua có `churn.ts`, `risk`, `care-campaigns`, `survey-responses`, `complaints`, `dedupe-decisions`. dsc mới ghép phụ huynh Zalo với học viên trên bản thử.                                          |
| B8  | Sự kiện, workshop, giải: đăng ký online, sức chứa, danh sách chờ                        | ❌      | ✅             | ✅                    | 🟡      | ❌        | 🟡       | dsc-club xuất CSV cho Swiss-Manager. covua có thêm app bốc thăm `pair`. nocofin chỉ có ngân sách giải. erpchess chỉ có giải online trong app.                                                        |

#### C. HLV dùng hằng ngày (Đợt 3)

| #   | Tính năng                                                                              | nocoedu | covuaduongsinh | dsc.edu.vn (dsc-club) | nocofin | nococoach | erpchess | Bằng chứng / ghi chú                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------- | ------- | -------------- | --------------------- | ------- | --------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Một màn "Buổi học hôm nay" gom điểm danh, nhận xét, nội dung, làm cho điện thoại trước | 🟡      | ✅             | 🟡                    | ❌      | ❌        | 🟡       | covua có `today-classes.ts` và `quick-attendance.ts`. nocoedu tách Điểm danh và `noi-dung-buoi` thành hai chỗ.                                                                     |
| C2  | Nhận xét buổi và nhận xét kỳ có gợi ý                                                  | ✅      | ✅             | ✅                    | ❌      | ❌        | ?        | `/nhanXet/aiGoiY` của nocoedu chỉ ghép câu mẫu, không gọi mô hình. covua dùng AI `session_feedback_suggest` và các nút gợi ý nhanh.                                                |
| C3  | Chương trình, kỹ năng, ma trận lỗ hổng                                                 | ✅      | ✅             | 🟡                    | ❌      | ❌        | ?        | dsc-club đánh dấu bài theo cấp (Đã học/Đã nắm/Cần ôn) và tính phần trăm, không có ma trận.                                                                                         |
| C4  | Kế hoạch buổi, giáo án, áp khung giáo trình                                            | 🟡      | ✅             | 🟡                    | ❌      | ✅        | ?        | nocoedu chỉ có 4 cột nội dung buổi. nococoach có `lessonPlan` (hoạt động, số phút, liên kết học liệu). covua có `curriculum-templates` và kế hoạch riêng cho từng học viên.        |
| C5  | Kiểm tra lên cấp, duyệt hai người, giấy chứng nhận                                     | 🟡      | ✅             | 🟡                    | ❌      | ❌        | 🟡       | nocoedu có bài kiểm tra và lịch sử lên cấp, chưa có duyệt và chứng nhận. covua có `promotions` và `certificates`, tra mã công khai có che tên. erpchess chỉ có chứng chỉ khoá học. |
| C6  | Học liệu FEN/PGN, chú thích, trình chiếu, in A4/Word                                   | ❌      | ✅             | ❌                    | ❌      | ✅        | 🟡       | nococoach có `libraryItems` 6 loại, `/present`, in A4 và xuất .docx. covua có `knowledge` và `fen2pdf`. erpchess có studies và kho ván cờ; chưa thấy in phiếu.                     |
| C7  | Kho puzzle, bài tập chấm trên máy chủ                                                  | ❌      | ✅             | ❌                    | ❌      | ✅        | ✅       | nococoach dùng `puzzleBank` (Lichess, CC0) và `judgeMove`. erpchess có `submit-attempt`. covua có `puzzle-grading.ts`.                                                             |
| C8  | Lớp online thời gian thực, chat lớp                                                    | ❌      | ❌             | ?                     | ❌      | ❌        | ✅       | erpchess có classroom realtime, tự điểm danh khi vào phòng, token LiveKit.                                                                                                         |
| C9  | Rating nội bộ, Lichess, thi đua                                                        | ❌      | ✅             | 🟡                    | ❌      | ❌        | ✅       | covua đồng bộ Lichess và trao huy hiệu. erpchess có Glicko-2 và FIDE. dsc-club chỉ lưu link Lichess khi điểm danh.                                                                 |

#### D. Trải nghiệm phụ huynh (Đợt 4)

| #   | Tính năng                                                 | nocoedu | covuaduongsinh | dsc.edu.vn (dsc-club) | nocofin | nococoach | erpchess | Bằng chứng / ghi chú                                                                                                                                                                     |
| --- | --------------------------------------------------------- | ------- | -------------- | --------------------- | ------- | --------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Cổng phụ huynh: số buổi còn, điểm danh, nhận xét, gia hạn | ❌      | ✅             | 🟡                    | ❌      | ❌        | ✅       | covua đăng nhập OTP, chỉ xem con mình, có `renewal-requests`. dsc-club đã có API `/me/children/*`, trang web vẫn là khung "sắp ra mắt". erpchess dùng vai trò `parent` qua RLS.          |
| D2  | Báo cáo tiến bộ định kỳ, soạn nháp rồi công bố            | 🟡      | ✅             | ✅                    | ❌      | ❌        | 🟡       | nocoedu có nhận xét tháng và xuất văn bản, chưa có kênh công bố. dsc-club chỉ lấy test đã công bố, in ra PDF.                                                                            |
| D3  | App di động cho phụ huynh/học viên                        | ❌      | 🟡             | ❌                    | ❌      | ❌        | ✅       | App Expo của covua có luyện tập, tin, sự kiện, thế cờ. erpchess có Expo và Tauri (hoá đơn, thông báo, chat).                                                                             |
| D4  | Link thanh toán công khai                                 | 🟡      | 🟡             | ❌                    | ❌      | ❌        | ✅       | erpchess có `/pay/[token]`, token 128 bit, `noindex`. nocoedu và covua chỉ có ảnh/phiếu báo VietQR.                                                                                      |
| D5  | Thông báo tới phụ huynh: trong app, push, email, Zalo     | ❌      | 🟡             | 🟡                    | ❌      | ❌        | ✅       | Push của nocoedu chỉ tới nhân viên, Zalo gửi tay. covua dùng email là kênh chính thức, ZNS chờ OA. dsc gửi qua EzyMail khi đã cấu hình SMTP. erpchess có chuông realtime và `email_log`. |
| D6  | Học sinh làm bài qua link, không cần tài khoản            | ❌      | ❌             | ❌                    | ❌      | ✅        | 🟡       | nococoach dùng token 24 byte, chỉ lưu SHA-256 và bản niêm phong. erpchess bắt buộc có tài khoản.                                                                                         |

#### E. Nền tảng

| #   | Tính năng                                    | nocoedu | covuaduongsinh | dsc.edu.vn (dsc-club) | nocofin | nococoach | erpchess | Bằng chứng / ghi chú                                                                                                                                                                                                                                                    |
| --- | -------------------------------------------- | ------- | -------------- | --------------------- | ------- | --------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Phân quyền theo vai trò và phạm vi cơ sở/lớp | ✅      | ✅             | 🟡                    | ✅      | ✅        | ✅       | nocoedu có 5 bộ quyền và `record-access`. covua có 7 vai trò và giới hạn theo cơ sở. dsc-club chỉ có 2 quyền (quản lý; HLV lớp mình). erpchess dùng RLS 4 vai trò, có test pgTAP.                                                                                       |
| E2  | Sao lưu và khôi phục                         | ✅      | ?              | 🟡                    | ❌      | ❌        | ?        | nocoedu xuất/nhập JSON ngay trong app (`BACKUP_TABLES`). dsc (A6): rclone mã hoá lên Drive, đang chờ cấp quyền. nocofin và nococoach không có trong app. Tài liệu sao lưu của erpchess viết cho Supabase cloud, nay đã chuyển sang tự cài.                              |
| E3  | Nhập dữ liệu từ Larkbase                     | ✅      | 🟡             | 🟡                    | 🟡      | ❌        | ❌       | nocoedu có lệnh `edu import-lark` và chế độ cập nhật theo mã Lark (DUO-81). dsc mới nhập 99 học viên và 7 lớp (B6, một phần). nocofin chỉ nhập phiếu cũ bằng CSV.                                                                                                       |
| E4  | API ngoài, webhook, MCP                      | ✅      | ✅             | 🟡                    | 🟡      | 🟡        | 🟡       | nocoedu có API ext chỉ đọc, webhook và plugin MCP. covua có `@ds/mcp` 24 công cụ (11 công cụ ghi). dsc-club có bot API chỉ GET; không cấp MCP của EzyPlatform vì nó đọc được token admin. nocofin có client gọi nocoedu kèm outbox.                                     |
| E5  | AI                                           | 🟡      | ✅             | ❌                    | ❌      | 🟡        | ❌       | nocoedu có 5 tool AI chỉ đọc. covua có 8 tác vụ AI và RAG pgvector. nococoach soạn nháp qua runner Claude Code, chưa chạy thật trên máy thật.                                                                                                                           |
| E6  | Đa ngôn ngữ                                  | ✅      | 🟡             | 🟡                    | ✅      | ✅        | ✅       | Ba app NocoBase có vi/en/zh. covua dùng next-intl vi/en cho web. dsc-club có `messages_vi`. erpchess có vi/en và kiểm khoá.                                                                                                                                             |
| E7  | Nhân viên dùng trên điện thoại               | 🟡      | ✅             | ?                     | ✅      | ?         | ✅       | nocofin đã kiểm ở 390 px. nocoedu chỉ có dạng thẻ của DataTable theo template, chưa có kiểm di động riêng.                                                                                                                                                              |
| E8  | Bảo vệ dữ liệu trẻ em                        | ✅      | ✅             | ✅                    | ✅      | ✅        | 🟡       | nocoedu chỉ lưu năm sinh, không ảnh, log không PII, audit che SĐT, xoá liên hệ quá 365 ngày. dsc-club ẩn danh theo yêu cầu. erpchess lưu tên và tuổi trẻ ngay ở lead.                                                                                                   |
| E9  | Nhật ký kiểm toán (audit)                    | ✅      | ✅             | 🟡                    | ?       | ?         | ?        | nocoedu dùng `@nocobase/audit` ghi JSONL. covua có `audit-logs`. dsc chỉ có nhật ký quản trị của nền tảng.                                                                                                                                                              |
| E10 | Đang chạy thật với dữ liệu thật              | 🟡      | 🟡             | 🟡                    | ✅      | ?         | 🟡       | nocoedu có dữ liệu đã nhập, HLV điểm danh trên đó từ 01/01/2027. covua: web chạy từ 07/10, dữ liệu ops chỉ tới 30/05, Lark vẫn là gốc. dsc-club lên production 29/11 nhưng chưa tạo vai trò nhân viên. nocofin chạy production từ 21/11. erpchess tự cài, 13 tài khoản. |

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

1. **nocoedu đã vững ở phần lõi học vụ và số buổi** (A1–A9, A15–A17, E1–E4, E8). Năm khoảng trống rõ nhất của Đợt 1:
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
5. **nococoach giữ mảng học liệu và puzzle của HLV** (link chấm trên máy chủ, in A4/Word, trình chiếu). Theo nguyên tắc nocoedu tự đứng được, Đợt 3 chỉ nên học cách làm link không cần tài khoản và in A4, không dựng lại thư viện học liệu.
6. **Một điểm cần lưu ý khi so "đang chạy":** nocofin đã có outbox gửi học phí sang nocoedu, nhưng nocoedu (main `4404a94`) **chưa có** `tichHop/ghiNhanHocPhi` / `huyHocPhi` theo hợp đồng trong `nocofin/docs/plans/2026-11-22-chuyen-quy-va-hoc-vien.md`. Luồng thu học phí giữa hai app vì thế chưa thông.
7. **Mảng phụ huynh (Đợt 4) là chỗ nocoedu yếu nhất** (D1, D3, D5 đều ❌). Các bản để tham khảo: covua (OTP), dsc-club (API `/me/children/*`) và erpchess (vai trò parent qua RLS, chuông realtime).
8. **Những ô "?" cần Ops kiểm trên máy chủ**, vì đọc mã không ra được: sao lưu của covuaduongsinh và erpchess, production của nococoach, audit của nocofin/nococoach/erpchess. Nên điền trước khi chấm tiêu chí 3 và 4.

### A.4 Ô của NocoEdu mà kế hoạch này nhắm đổi

| Hàng                         | Hiện tại | Sau đợt                                                            | Bằng tính năng                                   | Ghi chú                                       |
| ---------------------------- | -------- | ------------------------------------------------------------------ | ------------------------------------------------ | --------------------------------------------- |
| A2 Ngày nghỉ lễ              | ❌       | ✅ (khi L1 gộp, trước Đợt 0)                                       | LOPONE-12 L1                                     | Điều kiện tiên quyết (mục 5.5)                |
| A6 Bảo lưu                   | ❌       | —                                                                  | LOPONE-12 L4                                     | Ngoài kế hoạch này                            |
| A9 Phiếu báo, hoá đơn VietQR | 🟡       | ✅ (Đợt 1)                                                         | D1-09a, D1-11; biên nhận: LOPONE-12 L3           |                                               |
| A10 Bảng giá, giảm giá       | 🟡       | ✅ khi L3 có bảng gói (ưu đãi thêm: mặc định không làm)            | LOPONE-12 L3; D1-05b nếu có                      | CH5                                           |
| A11 Đối soát sao kê          | ❌       | ✅ nếu làm D1-08 (sổ quỹ ở NocoEdu); giữ ❌ nếu chưa có mẫu sao kê | D1-08                                            | CH7                                           |
| A12, A13 Sổ quỹ, thù lao     | 🟡       | ✅ khi L2 và L5 xong                                               | LOPONE-12 L2, L5                                 | Ngoài kế hoạch này; thử song song EzyERP (U5) |
| A14 KPI theo vai             | ✅       | ✅ (thêm giữ chân, tái tục, ghi nhận, dự báo)                      | D1-03, D1-04, D1-07; 4 ô "hôm nay": LOPONE-12 L1 |                                               |
| B1, B3, B4, B5, B6           | 🟡/❌    | ✅ (Đợt 2)                                                         | D2-00…D2-03, D2-09                               |                                               |
| B7 Chăm sóc nâng cao         | ❌       | ✅ (Đợt 2)                                                         | D2-04…D2-07, D2-12, D2-13                        |                                               |
| B8 Sự kiện                   | ❌       | ✅ (Đợt 2)                                                         | D2-10a                                           |                                               |
| C1 Buổi hôm nay              | 🟡       | ✅ (L1, L7 và D3-01a)                                              | LOPONE-12 L1, L7; D3-01a                         |                                               |
| C4 Giáo án                   | 🟡       | ✅ nếu có D3-03                                                    | D3-03                                            | CH16                                          |
| C5 Chứng nhận                | 🟡       | ✅ (Đợt 4)                                                         | D4-06                                            | Duyệt hai người: ngoài phạm vi                |
| C6 Học liệu, in              | ❌       | 🟡 (FEN, in A4; không PGN, trình chiếu)                            | D3-05, D3-07                                     |                                               |
| C7 Bài tập chấm máy chủ      | ❌       | ✅ nếu có D3-06; 🟡 nếu chỉ thư viện                               | D3-05, D3-06                                     | CH8                                           |
| C9 Rating, Lichess           | ❌       | Giữ ❌                                                             | —                                                | Đã bỏ D3-08, D3-09                            |
| D1 Cổng phụ huynh            | ❌       | ✅ (Đợt 4)                                                         | D4-01, D4-03, D4-05                              | CH8                                           |
| D2 Báo cáo công bố           | 🟡       | ✅ (Đợt 4)                                                         | D4-02                                            |                                               |
| D4 Link thanh toán           | 🟡       | ✅ nếu có D1-09b                                                   | D1-09b                                           | CH8                                           |
| D5 Thông báo phụ huynh       | ❌       | ✅ nếu có OA; 🟡 với gửi tay hàng loạt                             | D1-11, D4-04, D4-09                              | CH19                                          |
| D6 Làm bài qua link          | ❌       | ✅ nếu có D3-06                                                    | D3-06                                            | CH8                                           |
| E7 Di động cho nhân viên     | 🟡       | ✅ (L7)                                                            | LOPONE-12 L7 (Playwright 375–412 px)             |                                               |

### A.5 Ghi chú sau kiểm tra

- **A10:** covuaduongsinh có collection `SaleDiscounts` (phần trăm hoặc số tiền, thời hạn, giới hạn lượt, giảm tối đa), nhưng chỉ ở mảng bán hàng, chưa áp cho học phí. Vì vậy ô 🟡 là đúng.
- **E10:** EDU-14 §2 ghi nocofin "không chạy (chỉ còn mã)", trái với ô ✅. Ops xác nhận trước khi chấm tiêu chí 4.
- **C9:** giữ nguyên để so sánh. NocoEdu chủ động không làm (mục 6.3).

---

## Phụ lục B. Tham chiếu nguồn theo tính năng

Đường dẫn tương đối theo gốc từng repo. "ops" là `covuaduongsinh/apps/ops`. Tất cả chỉ để học ý tưởng.

| Mã                        | Nguồn học                                                                                                                                                                                                                                                                                                                                                                                  | Chỗ NocoEdu liên quan                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N-01                      | covuaduongsinh `apps/ops/src/lib/dedupe/refs.ts`                                                                                                                                                                                                                                                                                                                                           | `tests/server/edu-crm-backup.test.ts`, `BACKUP_TABLES`, `/lienHe/donQuaHan`                                                                                            |
| N-02                      | —                                                                                                                                                                                                                                                                                                                                                                                          | `packages/app-plugin-mcp-server`, `mcp-generic-tools.ts`                                                                                                               |
| N-03                      | —                                                                                                                                                                                                                                                                                                                                                                                          | `client/pages/edu/diem-danh/diem-danh-tab.tsx`, `server/routes/edu-nhan-xet.ts`, `client/pages/edu/format.ts`, `edu-ui-parts.tsx`                                      |
| N-04                      | —                                                                                                                                                                                                                                                                                                                                                                                          | `client/pages/edu/home.tsx`, `server/routes/edu-crm-backup.ts`, `server/edu/reminders.ts`                                                                              |
| D1-01                     | ops `src/collections/SessionAdjustments.ts`, `src/access/index.ts`; dsc-club `docs/huong-dan-nhan-vien.md`                                                                                                                                                                                                                                                                                 | `server/edu/balance.ts`, `phan-bo-goi.ts`, `permissions.ts`, `bao-cao.ts`                                                                                              |
| D1-02a (gộp vào L3)       | ops `src/collections/Payments.ts`, `src/lib/payments/void.ts`, `src/lib/codes/field.ts`; erpchess `supabase/migrations/20261026000021_billing.sql`; nocofin `database/main/migrations/202611220003_create_tuition.ts`                                                                                                                                                                      | `server/routes/edu-hoc-phi.ts`, `bao-cao.ts`, `edu-doi-soat.ts`, `edu-table-views.ts`, `edu-import-universal.ts`, `server/edu/lark/nap-hoc-phi.ts`, `lark/cap-nhat.ts` |
| D1-02b (gộp vào L3)       | ops `src/lib/payments/receipt-html.ts`, `money-words.ts`, `src/app/phieu-thu/[id]/in/route.ts`                                                                                                                                                                                                                                                                                             | `client/pages/edu/hoc-vien-chi-tiet/in-phieu.tsx`                                                                                                                      |
| D1-03a/b                  | ops `src/lib/kpi/compute.ts`, `forRole.ts`, `report.ts`; dsc-club `.../bot/DscBotReports.java`                                                                                                                                                                                                                                                                                             | `server/edu/bao-cao.ts`, `so-du.ts`, `client/pages/edu/bao-cao.tsx`, `home.tsx`                                                                                        |
| D1-04a/b                  | ops `src/lib/operations/teaching-stats.ts`, `src/lib/kpi/compute.ts`; dsc-club `DscBotReports.java`, `.../domain/DscTuitionAllocation.java`                                                                                                                                                                                                                                                | `server/edu/phan-bo-goi.ts`, `phan-bo-doc.ts`, `bao-cao.ts`                                                                                                            |
| D1-05a/b (05a gộp vào L3) | erpchess `20261026000021_billing.sql`, `apps/web/src/routes/a.$slug.billing.plans.tsx`, `a.$slug.billing.discounts.tsx`; ops `src/collections/TuitionPackages.ts`; nocofin `202611220003_create_tuition.ts`, `docs/plans/2026-11-22-chuyen-quy-va-hoc-vien.md`; dsc-club `.../entity/DscTuitionPackage.java`                                                                               | `shared/edu-goi-chuan.ts`, `server/routes/edu-hoc-phi.ts`, `edu-data.ts`, `edu-import-universal.ts`                                                                    |
| D1-06a/b (06b đã bỏ)      | ops `src/collections/Refunds.ts`, `src/lib/kpi/compute.ts`; erpchess `20261026000021_billing.sql`; nocofin `docs/plans/2026-11-22-chuyen-quy-va-hoc-vien.md`                                                                                                                                                                                                                               | `server/edu/lark/nap-hoc-phi.ts`, `phan-bo-goi.ts`, `phan-bo-doc.ts`                                                                                                   |
| D1-07                     | ops `src/lib/operations/debt.ts`, `timetable.ts`, `src/collections/Holidays.ts`, `src/app/api/cron/notify-low-sessions`; dsc-club `DscBotReports.java`                                                                                                                                                                                                                                     | `server/edu/can-thu.ts`, `so-du.ts`, `reminders.ts`, `server/routes/edu-hoc-phi.ts`                                                                                    |
| D1-08a/b                  | ops `src/collections/BankTransactions.ts`, `src/lib/bank/reconcile-rules.ts`, `reconcile.ts`, `src/lib/imports/bank-transactions.ts`; covuaduongsinh `docs/BanGiao_DotL08-L25_26-11-26.md`                                                                                                                                                                                                 | `server/edu/so-du.ts` (`vietQrUrl`), `client/pages/edu/hoc-phi.tsx`                                                                                                    |
| D1-09a/b                  | erpchess `20261026000021_billing.sql`, `apps/site/src/app/pay/[token]/page.tsx`, `apps/site/src/lib/pay.ts`; ops `src/collections/TuitionNotices.ts`, `src/lib/payments/notice-idempotency.ts`                                                                                                                                                                                             | `client/pages/edu/hoc-vien-chi-tiet/phieu-bao/`, `server/routes/edu-phieu-bao.ts`                                                                                      |
| D1-10                     | ops `src/collections/Enrollments.ts`, `src/lib/operations/enrollment.ts`, `student-enrollment.ts`; nocofin `docs/plans/2026-11-22-chuyen-quy-va-hoc-vien.md`                                                                                                                                                                                                                               | `server/edu/record-access.ts`, `eduHocVien.lopId`                                                                                                                      |
| D1-11                     | ops `src/collections/TuitionNotices.ts`, `src/lib/payments/notice-idempotency.ts`                                                                                                                                                                                                                                                                                                          | `docs/plans/2026-11-19-ke-hoach-phieu-bao-ky-hoc-phi.md` mục I, `phieu-bao/model.ts`, `svg.ts`                                                                         |
| D1-12                     | ops `lib/operations/hygiene.ts`                                                                                                                                                                                                                                                                                                                                                            | `server/edu/bao-cao.ts`                                                                                                                                                |
| D1-13 (gộp vào L1)        | ops `lib/staff-queues.ts`                                                                                                                                                                                                                                                                                                                                                                  | `/trangChu/tomTat` (`server/routes/edu-bao-cao.ts`)                                                                                                                    |
| D2-00                     | —                                                                                                                                                                                                                                                                                                                                                                                          | `edu-data.ts`, `edu-import-universal.ts`, `client/pages/edu/tuyen-sinh.tsx`                                                                                            |
| D2-01                     | ops `src/collections/CareInteractions.ts`, `src/lib/crm/interactions.ts`, `src/collections/Leads.ts`, `src/collections/SurveyResponses.ts`; covuaduongsinh `apps/crm/src/app/actions/ghiNhanCham.ts`; erpchess `supabase/migrations/20261026000023_leads_chat.sql`                                                                                                                         | `server/routes/edu-lien-he.ts`, `tuyen-sinh.tsx`, `hoc-vien-chi-tiet/`                                                                                                 |
| D2-02a/b                  | ops `src/lib/leads/convert.ts`, `src/app/api/crm/leads/[id]/convert/route.ts`, `…/class-options/route.ts`, `…/stage/route.ts`, `src/lib/crm/leads.ts`; erpchess `20261026000023_leads_chat.sql`                                                                                                                                                                                            | `shared/edu-hoc-vien-status.ts`, `diem-danh-tab.tsx`, `edu-actions.ts`                                                                                                 |
| D2-03a/b                  | ops `src/lib/leads/web-submit.ts`, `src/lib/marketing/attribution.ts`, `src/lib/rate-limit.ts`; dsc-club `dsc-club-web-plugin/.../web/service/WebDscEventService.java`                                                                                                                                                                                                                     | `server/routes/edu-crm-backup.ts`, `server/config/api.ts`                                                                                                              |
| D2-04                     | ops `src/lib/crm/care-queues.ts`, `risk.ts`, `onboarding.ts`; covuaduongsinh `apps/crm/src/lib/care-sla.ts`, `queue-priority.ts`, `playbooks.ts`, `apps/crm/src/app/hom-nay`                                                                                                                                                                                                               | `server/edu/reminders.ts`, `can-thu.ts`, `bao-cao.ts` (`nghiDai`), `home.tsx`                                                                                          |
| D2-05                     | ops `src/lib/dedupe/keys.ts`, `refs.ts`, `service.ts`, `scope.ts`, `src/collections/DedupeDecisions.ts`; covuaduongsinh `apps/crm/src/app/nghi-trung/gop`                                                                                                                                                                                                                                  | `server/routes/edu-actions.ts`, `server/edu/import-web.ts`, `server/edu/lark/ghi.ts`                                                                                   |
| D2-06                     | ops `src/collections/Students.ts`, `src/lib/students/churn.ts`, `src/lib/crm/care-queues.ts`, `kpi.ts`, `update-student-churn.ts`                                                                                                                                                                                                                                                          | `server/edu/sua-ban-ghi.ts`, `edu-data.ts`, `edu-import-universal.ts`, `import-web.ts`, `lark/cap-nhat.ts`                                                             |
| D2-07                     | ops `src/collections/Complaints.ts`, `src/lib/crm/complaints.ts`, `src/collections/SurveyResponses.ts`, `src/lib/crm/surveys.ts`, `kpi.ts`; covuaduongsinh `apps/crm/src/app/phan-anh`                                                                                                                                                                                                     | —                                                                                                                                                                      |
| D2-08                     | erpchess `supabase/migrations/20261026000022_notifications.sql`; ops `src/lib/crm/notifications.ts`                                                                                                                                                                                                                                                                                        | `server/edu/reminders.ts`, `server/providers/edu-reminders.ts`                                                                                                         |
| D2-09                     | ops `src/collections/MarketingCampaigns.ts`, `src/collections/Leads.ts`, `src/lib/marketing/performance.ts`, `link-lead.ts`, `attribution.ts`; covuaduongsinh `apps/crm/src/app/bao-cao/marketing`                                                                                                                                                                                         | `tuyen-sinh.tsx`                                                                                                                                                       |
| D2-10a/b                  | dsc-club `dsc-club-sdk/.../domain/DscRegistrationRules.java`, `.../entity/DscEventSetting.java`, `WebDscEventService.java`; ops `src/lib/events/registration.ts`, `lead-from-registration.ts`, `src/collections/TournamentRegistrations.ts`; covuaduongsinh `apps/pair/README.md`; erpchess `packages/chess-core/src/tournament.ts`                                                        | `server/routes/edu-actions.ts` (`DongYInput`)                                                                                                                          |
| D2-11                     | ops `src/lib/crm/care-queues.ts`, `src/collections/Notifications.ts`                                                                                                                                                                                                                                                                                                                       | `server/edu/reminders.ts`, `server/providers/edu-reminders.ts`                                                                                                         |
| D2-12                     | ops `src/lib/crm/lifecycle.ts`, `risk.ts`                                                                                                                                                                                                                                                                                                                                                  | —                                                                                                                                                                      |
| D2-13                     | ops `src/lib/crm/kpi.ts`                                                                                                                                                                                                                                                                                                                                                                   | `server/edu/bao-cao.ts`                                                                                                                                                |
| D3-01a/b                  | ops `src/collections/ClassSessions.ts`, `Classes.ts`, `src/lib/operations/teaching-stats.ts`; nocoedu `docs/lark/schema.md`                                                                                                                                                                                                                                                                | `server/edu/record-access.ts`, `permissions.ts`, `edu-doi-soat.ts`, `edu-ho-so-gv.ts`, `server/edu/lark/ghi.ts`                                                        |
| D3-02 (gộp vào L7)        | ops `src/lib/operations/session-entry.ts`, `today-classes.ts`, `quick-attendance.ts`, `src/app/actions/buoiHoc.ts`                                                                                                                                                                                                                                                                         | `diem-danh-tab.tsx`, `edu-hoc-phi.ts`, `edu-noi-dung-buoi.ts`, `edu-bao-cao.ts`                                                                                        |
| D3-03                     | ops `src/collections/CurriculumTemplates.ts`, `src/lib/operations/curriculum-templates.ts`, `session-planning.ts`; nococoach `packages/chess-core/src/lesson-plan.ts`                                                                                                                                                                                                                      | migration `202611180004_create_edu_kien_thuc.ts`                                                                                                                       |
| D3-04a/b                  | nococoach `server/coach/ai-drafts.ts`, `ai-draft-content.ts`, `server/routes/ai-drafts.ts`, `.agents/rules/nococoach.md`                                                                                                                                                                                                                                                                   | `server/routes/edu-nhan-xet.ts`, `server/edu/nhan-xet.ts`, `server/providers/edu-agent.ts`                                                                             |
| D3-05a/b                  | nococoach `packages/chess-core/src/fen.ts`, `puzzle.ts`, `svg.ts`, `content.ts`, `NOTICE`, `client/components/chess/chess-board.tsx`, `database/main/migrations/202611200001_create_library_items.ts`; erpchess `supabase/migrations/20261023000002_assignments_puzzles.sql`; ops `src/collections/Puzzles.ts`, `PuzzleSets.ts`, `PuzzleSetItems.ts`, `src/lib/imports/puzzles-lichess.ts` | `.github/workflows/ds-check.yml`                                                                                                                                       |
| D3-06                     | nococoach `server/coach/share-service.ts`, `server/routes/public-shares.ts`, `server/coach/rate-limit.ts`, `database/main/migrations/202611200004_create_share_links.ts`, `client/pages/student/attempt.tsx`; erpchess `20261023000002_assignments_puzzles.sql`; ops `src/lib/operations/puzzle-grading.ts`, `src/collections/PuzzleProgress.ts`                                           | `eduBuoiHoc.giaoBtvn`, `eduDiemDanh.daLamBtvn`                                                                                                                         |
| D3-07                     | nococoach `client/components/print/model.ts`, `print-sheet.tsx`, `client/pages/library/print.tsx`; covuaduongsinh `apps/fen2pdf/src/lib/layout.ts`, `print-model.ts`, `presets.ts`, `board-renderer.ts`                                                                                                                                                                                    | `client/pages/edu/hoc-vien-chi-tiet/in-phieu.tsx`                                                                                                                      |
| D3-10 (gộp vào L1)        | ops `src/lib/operations/holidays.ts`, `sessions-bulk.ts`, `session-planning.ts`, `src/collections/Holidays.ts`                                                                                                                                                                                                                                                                             | LOPONE-12 L1                                                                                                                                                           |
| D4-01a/b                  | nocoedu PR #42 (`server/routes/edu-cong-phu-huynh.ts`, `server/edu/cong-phu-huynh.ts`, `client/pages/ph/index.tsx`); ops `src/access/parents.ts`, `src/lib/parent-portal.ts`, `tests/int/parent-isolation-attack.int.spec.ts`; dsc-club `.../web/service/WebDscPortalService.java`; nococoach `server/routes/public-shares.ts`                                                             | `client/routes.ts`, `server/edu/record-access.ts`, `edu-actions.ts` (`/phuHuynh/xoa`)                                                                                  |
| D4-02                     | ops `src/lib/progress-reports/publish.ts`, `src/collections/ProgressReports.ts`, `src/components/admin/progress-reports/PublishQueueClient.tsx`; dsc-club `docs/API.md` mục 2                                                                                                                                                                                                              | `server/routes/edu-nhan-xet.ts`                                                                                                                                        |
| D4-03a/b                  | covuaduongsinh `apps/web/src/app/[locale]/cong-phu-huynh/tien-do/[studentId]/page.tsx`; ops `src/lib/parent-portal.ts`, `parent-session-balance.ts`; dsc-club `docs/API.md` mục 2                                                                                                                                                                                                          | `server/routes/edu-ho-so.ts`, `phieu-bao/model.ts`, `server/edu/phan-bo-doc.ts`, `edu-kiem-tra.ts`, `edu-phieu-bao.ts`                                                 |
| D4-04                     | ops `src/collections/Notifications.ts`, `src/lib/notifications/send-core.ts`; Skill `@nocobase/app-plugin-notification` (`references/sending-notifications.md`)                                                                                                                                                                                                                            | `server/config/notification.ts`                                                                                                                                        |
| D4-05                     | ops `src/lib/renewals/submit.ts`, `process.ts`, `src/collections/RenewalRequests.ts`, `src/access/parents.ts`, `src/components/parent-portal/RenewalRequestButton.tsx`                                                                                                                                                                                                                     | `server/edu/can-thu.ts`                                                                                                                                                |
| D4-06                     | ops `src/collections/Certificates.ts`, `src/lib/promotions/certificate-code.ts`, `mask-name.ts`, `src/app/api/certificates/verify/route.ts`, `src/app/(payload)/admin/in-chung-nhan/[ma]/page.tsx`; erpchess `supabase/migrations/20261025000020_certificates.sql`, `apps/site/src/lib/verify.ts`, `apps/site/src/app/verify/[code]/page.tsx`                                              | `server/routes/edu-actions.ts` (`/hocVien/lenCap`), `edu-kiem-tra.ts`                                                                                                  |
| D4-07                     | ops `src/lib/promotions/mask-name.ts`, `src/app/api/certificates/verify/route.ts`; dsc-club `dsc-club-sdk/.../entity/DscEventRegistration.java`                                                                                                                                                                                                                                            | `server/routes/edu-actions.ts` (`/dongY/*`), `server/edu/bao-cao.ts`                                                                                                   |
| D4-09                     | ops `src/lib/notifications/zalo-provider.ts`, `token.ts`, `src/lib/otp/zalo-provider.ts`; Skill notification (`references/channel-and-provider-extensions.md`), notification-providers (`references/sms.md`)                                                                                                                                                                               | `server/config/notification.ts`, `server/config/secrets.ts`                                                                                                            |
| D4-10                     | ops `src/app/actions/parentAuth.ts`, `src/lib/otp/codes.ts`, `provider.ts`; dsc-club `docs/API.md` mục 1; `@nocobase/app-plugin-verification`                                                                                                                                                                                                                                              | `server/plugins.ts`, `server/config/auth.ts`                                                                                                                           |
| D4-11                     | erpchess `20261026000022_notifications.sql`; ops `src/collections/Notifications.ts`                                                                                                                                                                                                                                                                                                        | `eduLuatNhac` (D2-08)                                                                                                                                                  |
| D4-12                     | —                                                                                                                                                                                                                                                                                                                                                                                          | edu.md (quy tắc hạn lưu)                                                                                                                                               |
