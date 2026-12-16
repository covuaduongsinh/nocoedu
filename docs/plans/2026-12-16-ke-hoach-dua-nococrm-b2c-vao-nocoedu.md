# Kế hoạch đưa phần B2C của NocoCRM vào NocoEdu (16/12/2026)

Mã: `PLAN-DSC-EDU-NOCOCRM-B2C` · Ngày: 2026-12-16 · Trạng thái: **CHỜ THẦY DUYỆT** — mới khảo sát và viết kế hoạch, chưa sửa mã tính năng, chưa động tới VPS/production.

Gốc đối chiếu (chỉ đọc):

- **NocoCRM upstream** (`github.com/nocobase/NocoCRM`, nhánh `main`): commit `60c88152d080e9f5eaf3aad92e4f1893b34d04f3` (15/12/2026), `package.json` ghi `crm` phiên bản `1.0.0-beta.103`. Cùng họ NocoBase 3 với NocoEdu, cùng cách đặt mã (`server/providers`, `server/routes`, `client/pages`, migration `database/main/migrations`).
- **NocoEdu** `main` `d938c9f` (PR #227, 15/12/2026), template `3.0.0-beta.3`.
- **Bản nococrm cũ của Thầy** (`D:/code/nococrm`, chỉ đọc, không sửa): `1.0.0-beta.89` + 15 commit tuỳ biến ngày 04/11–23/11/2026 (nhánh `main`, `081a798`).

---

## Tóm tắt

- **Kết luận chính:** NocoEdu đã có sẵn phần lớn "xương" B2C mà NocoCRM có: liên hệ tuyển sinh có bảng Kanban, nhật ký chăm sóc, hẹn học thử, hàng đợi chăm sóc "Hôm nay" có SLA, phễu tuyển sinh, KPI chăm sóc, chiến dịch marketing, việc cần làm, luật nhắc, danh sách chờ xếp lớp. Vì vậy kế hoạch này **không dựng lại một CRM thứ hai** mà chỉ bổ sung những chỗ NocoEdu còn thiếu.
- **NocoCRM là CRM B2B** ("open-source B2B sales CRM"): trục của nó là công ty, người liên hệ trong công ty, cơ hội có số tiền, báo giá/hợp đồng, phê duyệt điều khoản, tín hiệu công ty. Phần này **bỏ**.
- **Cái đáng lấy** (đã chuyển sang ngữ cảnh CLB cờ vua): (1) việc cần làm gắn thẳng vào liên hệ tuyển sinh; (2) dòng thời gian hợp nhất của một liên hệ; (3) tìm nhanh toàn hệ thống; (4) báo cáo phễu sâu hơn; (5) kho lead theo cơ sở (**Thầy đã chốt làm**, 16/12/2026); (6) chuyển các liên hệ còn mở từ nococrm cũ sang NocoEdu (**Thầy đã chốt làm**, 16/12/2026); (7) nhóm trợ lý AI cho tuyển sinh (có điều kiện, cần Thầy quyết); (8) phê duyệt ưu đãi học phí (có điều kiện).
- **Quy mô:** 8 giai đoạn, mỗi giai đoạn một PR được, làm theo thứ tự G1 → G6. Sáu giai đoạn đầu **không còn phải chờ ai**: G1–G4 nhỏ và không đụng tiền, số buổi hay `server/edu/lark/*`; G5 (kho lead) và G6 (chuyển dữ liệu nococrm cũ) đã được Thầy chốt ngày 16/12/2026. Hai giai đoạn sau (G7 trợ lý AI, G8 duyệt ưu đãi học phí) là **có điều kiện**, chỉ làm khi Thầy trả lời Q3–Q5 ở mục 6.
- **Dữ liệu:** Thầy đã chốt **có chuyển** các liên hệ còn mở từ nococrm cũ (G6, mục 5.6): trích CSV từ **bản sao** của dữ liệu cũ, thử khô, đối chiếu số lượng, không tạo trùng liên hệ đã có. **Chạy thật trên production chỉ khi Thầy duyệt** kết quả thử khô.
- **Mười một câu hỏi** nằm ở mục 6. Ngày 16/12/2026 Thầy đã chốt Q2 (làm kho lead) và Q8 (chuyển dữ liệu); chín câu còn lại giữ đề xuất mặc định.

---

## 1. Bối cảnh và nguyên tắc

- Thầy trước đây tách nhiều app NocoBase (nocoedu, nococrm, nocofin…). Hướng hiện nay là gộp về NocoEdu cho gọn và đồng bộ dữ liệu dễ. Quyết định 09/12/2026 (`2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`, mục 2.4) đã ghi: _"NocoCRM: làm tuyển sinh và chăm sóc thẳng trong NocoEdu"_; webhook `/edu/crm/lead-sync` giữ làm alias của cổng tiếp nhận. Kế hoạch này là bước kế tiếp của quyết định đó: học thêm từ NocoCRM upstream.
- Thầy đang thử song song nhiều nền tảng rồi mới chốt một (mốc cuối 3/2027 hoặc sau, quyết định 3). Vì thế mỗi giai đoạn nhỏ, tự đứng được, có thể bỏ mà không để lại nợ.
- **Chỉ B2C:** khách là cá nhân (phụ huynh, học viên). Không công ty, không tài khoản doanh nghiệp, không nhiều người liên hệ trong một công ty, không báo giá/hợp đồng B2B.
- **Không làm trùng:** tính năng nào NocoEdu đã có thì giữ nguyên, ghi rõ "Đã có" ở bảng ánh xạ.
- **Lấy ý, không chép mã.** NocoCRM đặt tên và mô hình theo `crm*` bằng tiếng Anh, khác hẳn quy ước `edu*` tiếng Việt của NocoEdu (cột `hoTen`, `trangThai`, ngày `YYYY-MM-DD` dạng chuỗi, `coSoId` làm phạm vi). Chép mã sẽ kéo theo lệch quy ước và lệch quyền. Cách làm: đọc ý tưởng và thuật toán ở upstream, viết lại theo quy ước NocoEdu (`.agents/rules/edu.md`, mục 4.2 của kế hoạch 09/12).
- **Giấy phép:** NocoCRM theo NocoBase License (`LICENSE.txt` của upstream, cập nhật 16/11/2026). Dùng nội bộ cho hệ thống của CLB không vướng; điều 5.5 và 7.5 cấm **công bố công khai** plugin/template cùng tính năng với bản thương mại. Không đăng mã lấy từ NocoCRM lên kho công khai. Người triển khai đọc lại điều khoản trước khi chép bất kỳ đoạn nào đáng kể (mặc định: không chép).

---

## 2. Khảo sát NocoCRM upstream

### 2.1 Cấu trúc

| Lớp              | Nội dung (đường dẫn trong upstream)                                                                                                                                                                                                                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Collection       | `crmLeads`, `crmAccounts` (công ty), `crmCompanies`, `crmContacts`, `crmOpportunities`, `crmActivities` rồi `crmTasks`, `crmApprovals`, `crmHistory` (dòng thời gian), `crmComments`, `crmFiles`, `crmSignals`/`crmSignalChecks`, `crmPlans`/`crmPlanRows` (kế hoạch AI), `crmAi*`, `crmWa*` (WhatsApp), `crmSettings` |
| Migration        | 62 tệp `database/main/migrations/2026090…–2026120…`; seed `202610040001_crm_sales_permission_sets.ts`                                                                                                                                                                                                                  |
| Máy chủ          | `server/providers/crm/*` (khoảng 70 tệp: `service.ts`, `lead-pool.ts`, `lead-merge.ts`, `duplicate-check.ts`, `conversion.ts`, `reports.ts`, `dashboard.ts`, `search.ts`, `approvers.ts`, `task-preparation.ts`…), `server/providers/crm-agents/*`, `server/lifecycles/approvals.ts`, `server/routes/*`                |
| Giao diện        | `client/pages/crm-*.tsx` (danh sách, chi tiết, bảng điều khiển, báo cáo, hộp quyết định, trợ lý, thư, WhatsApp), `client/components/crm/*` (hơn 100 thành phần)                                                                                                                                                        |
| Trợ lý AI        | 6 kỹ năng trong `ai/skills/`: `lead-follow-up`, `opportunity-follow-up`, `approval-review`, `task-preparation`, `company-signals`, `form-capture`; cộng "Sales Expert" trò chuyện                                                                                                                                      |
| Plugin dùng      | agents, mail, notification, notification-in-app, scheduler, authorization, table-views, demo-mode…                                                                                                                                                                                                                     |
| Giai đoạn cơ hội | `contact → qualification → validation → proposal → negotiation → contract → won / lost / paused`, kèm xác suất 10%–90%                                                                                                                                                                                                 |
| Trạng thái lead  | `new`, `working`, `nurturing`, `invalid`; kho lead (`lead-pool.ts`) khi chủ lead thả ra hoặc bị thu hồi vì để lâu                                                                                                                                                                                                      |

### 2.2 Phân loại

- **B2B (bỏ):** công ty và hồ sơ công ty (ngành, quy mô, doanh thu, địa lý, LinkedIn), người liên hệ nhiều vai trong cơ hội, số tiền/tiền tệ/dự báo doanh thu, báo giá và hợp đồng (giai đoạn `proposal`–`contract`), tín hiệu công ty (tin tức tài trợ, tuyển dụng, đổi lãnh đạo), nghiên cứu web về công ty, WhatsApp Business, dữ liệu mẫu và chế độ demo.
- **Dùng chung (lấy có chọn lọc):** lead và trạng thái, lý do loại, kho lead, phát hiện trùng, việc cần làm và lịch, bình luận, dòng thời gian, tìm nhanh, báo cáo, hộp quyết định, phê duyệt, thông báo, trợ lý AI.
- **B2C thuần:** NocoCRM upstream không có (nó nhắm doanh nghiệp). Phần B2C nằm ở bản tuỳ biến của Thầy (mục 3.3).

---

## 3. Khảo sát NocoEdu hiện tại

### 3.1 Những gì liên quan tuyển sinh, khách hàng, chăm sóc (đã có)

| Mảng                  | Có sẵn (collection, tệp)                                                                                                                                                                                                                                                                                   |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Khách tiềm năng       | `eduLienHe` (migration `202611140004`, `…110005` nguồn/UTM/đồng ý, `…110013` chuyển đổi và người phụ trách, `…110018` chiến dịch, `…110230` người giới thiệu); 4 trạng thái `moi`, `dang_cham_soc`, `da_chot`, `khong_chot` ở `shared/edu-lien-he-status.ts`; 7 lý do không chốt ở `shared/edu-hoc-thu.ts` |
| Bảng Kanban           | `client/pages/edu/tuyen-sinh.tsx` (Kanban và bảng, đếm theo máy chủ)                                                                                                                                                                                                                                       |
| Cổng tiếp nhận        | `server/edu/tiep-nhan.ts` (D2-03a): chống trùng cùng SĐT trong cùng cơ sở 90 ngày, khoá idempotent, UTM, đồng ý; alias `/edu/crm/lead-sync`                                                                                                                                                                |
| Chăm sóc              | `eduTuongTac` (nhật ký gọi/nhắn/gặp, `POST /tuongTac/ghi`); hàng đợi "Hôm nay" `server/edu/cham-soc-queue.ts` (SLA 24 giờ cho liên hệ mới, liên hệ bị bỏ quên 7 ngày…); `eduLuatNhac` luật nhắc; KPI chăm sóc 8 tuần                                                                                       |
| Học thử và chuyển đổi | `eduHocThu` (hẹn học thử, kết quả, nhận xét ngắn); `/hocVien/taoMoi` kèm `lienHeId` đóng liên hệ `da_chot`; `eduChoXepLop` danh sách chờ xếp lớp                                                                                                                                                           |
| Báo cáo               | phễu tuyển sinh `server/edu/pheu-tuyen-sinh.ts`, `kpi-cham-soc*.ts`, chiến dịch `eduChienDich` (`/marketing`), rời bỏ và quay lại, tái tục `chu-ky-tai-tuc.ts`                                                                                                                                             |
| Việc và thông báo     | `eduViec` (việc cần làm, giao người, hạn); thông báo chỉ có số đếm; web push                                                                                                                                                                                                                               |
| Phản ánh              | `eduPhanAnh` (khiếu nại có SLA); `eduSuKien` (sự kiện, đăng ký có sức chứa)                                                                                                                                                                                                                                |
| Nhập/xuất             | nhập CSV phổ quát, xuất CSV có nhật ký `eduXuatDuLieuNhatKy`, sao lưu `BACKUP_TABLES`                                                                                                                                                                                                                      |
| AI                    | plugin agents bật, 5 công cụ **chỉ đọc** (`server/edu/agent-tools.ts`: tìm học viên, tra cứu lớp, tuyển sinh hạn, cần thu, báo cáo tổng hợp); quyết định 24: chưa cho AI soạn nháp                                                                                                                         |
| Hạ tầng               | plugin mail đã bật nhưng chưa dùng cho tuyển sinh; notification, scheduler, audit, table-views, mcp-server đã bật                                                                                                                                                                                          |

### 3.2 Quy ước phải giữ (rút từ `.agents/rules/edu.md` và kế hoạch 09/12, mục 4.2)

- Bảng `edu*`, cột tiếng Việt không dấu, ngày `YYYY-MM-DD` dạng chuỗi, giờ `HH:mm`; migration chỉ thêm, có `down`, có test up/down/up.
- Bảng nghiệp vụ mới vào `BACKUP_TABLES` (cha trước con) cùng một dòng trong `tests/server/edu-crm-backup.test.ts`, nâng `BACKUP_VERSION` lúc gộp; bảng nhật ký/vận hành vào `BACKUP_EXCLUDED_TABLES` kèm lý do.
- Route: `auth.required()` + `needs()`, `apiValidator`, `describeRoute`, `describeAudit` che SĐT và nội dung tự do; phạm vi theo cột cấu trúc `coSoId` qua `SCOPED_COLLECTIONS`; phân giải policy trước `database.transaction`.
- Dữ liệu trẻ em tối thiểu: không ảnh, trường, địa chỉ; log chỉ có id và mã; thông báo chỉ có số đếm; bảng nhạy cảm vào danh sách chặn MCP.
- Chuỗi giao diện ở `client/locales/edu-copy-*.ts`, đủ vi/en/zh; trang khai báo ở `client/routes.ts` dạng `edu.<id>`; không sửa tại ô với tiền và số buổi.
- Một PR không chạm `server/edu/lark/*`; không gộp PR đụng sổ quỹ, kỳ lương, số buổi trong 29–31/12/2026.

### 3.3 Bản nococrm cũ của Thầy (`D:/code/nococrm`, chỉ đọc)

Đã đọc cấu trúc, lịch sử commit và các tệp tuỳ biến; **không mở** dữ liệu (tệp seed `lark_crm_full.json` hơn 10.000 dòng, cơ sở dữ liệu trong `storage/`). Các tuỳ biến của Thầy (04–23/11/2026):

| Tuỳ biến cũ                                                                                 | Hiện trạng trong NocoEdu                                                                                          |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Lai B2B/B2C: `customerType`, tên và năm sinh học viên, trình cờ trên lead; công ty tuỳ chọn | Đã có theo cách khác: `eduLienHe` đã là cá nhân, con đi qua `eduHocThu`/`eduHocVien`                              |
| Bảng `crmStudents` đồng bộ từ NocoEdu                                                       | **Bỏ**: NocoEdu là chủ dữ liệu học viên (`edu.md`), không nhân bản sang app khác                                  |
| Giai đoạn tuyển sinh cờ vua, lý do mất (học phí cao, xa, trùng lịch, con không thích…)      | Đã có: 7 lý do ở `LY_DO_KHONG_CHOT` (học phí, lịch học, xa, con chưa thích, học nơi khác…)                        |
| Quét tái tục (`renewal-scanner.ts`), cảnh báo nghiêm trọng                                  | Đã có: `chu-ky-tai-tuc.ts`, tín hiệu `sap_het_buoi` trong hàng đợi chăm sóc, báo cáo tái tục                      |
| Thẻ phiếu báo học phí, VietQR, chia sẻ Zalo một chạm                                        | Đã có phần lớn: phiếu báo, `/thanhToan/vietQr`, mẫu tin (`mau-tin`); chia sẻ Zalo vẫn là soạn tay (quyết định 27) |
| Webhook ngân hàng tự đối soát thanh toán                                                    | Chưa có, và kế hoạch 09/12 đã chốt **không** gọi API ngân hàng, Casso hay SePay                                   |
| `edu-handoff`: deal thắng gửi sang tuyển sinh NocoEdu qua `/edu/crm/lead-sync`              | Hết cần khi tuyển sinh làm thẳng trong NocoEdu; alias vẫn giữ                                                     |

---

## 4. Bảng ánh xạ B2C NocoCRM → NocoEdu

Cột "Loại": B2C = đúng khách cá nhân; Chung = dùng được cho cả hai; B2B = chỉ doanh nghiệp. Cột "Quyết định": **Giữ** = NocoEdu đã đủ, không làm; **Lấy** = lấy nguyên ý; **Điều chỉnh** = lấy và đổi cho ngữ cảnh CLB cờ vua; **Bỏ** = không làm. Cột cuối là giai đoạn.

| Mã  | Tính năng NocoCRM                                                               | Loại  | NocoEdu hiện có                                                                                 | Quyết định | Lý do                                                                                                       | GĐ  |
| --- | ------------------------------------------------------------------------------- | ----- | ----------------------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------- | --- |
| M01 | Lead cá nhân và trạng thái `new/working/nurturing/invalid`                      | Chung | Đã có: 4 trạng thái của `eduLienHe`, `ngayNhac` thay "nuôi dưỡng/hẹn lại"                       | Giữ        | Đã đủ; thêm trạng thái chỉ làm lệch cả bảng và báo cáo                                                      | —   |
| M02 | Lý do loại lead / mất cơ hội                                                    | Chung | Đã có: 7 mã `LY_DO_KHONG_CHOT`, báo cáo rời bỏ                                                  | Giữ        | Danh sách đã đúng ngữ cảnh cờ vua                                                                           | —   |
| M03 | Thu lead từ biểu mẫu, nguồn, UTM                                                | Chung | Đã có: cổng tiếp nhận D2-03a, chiến dịch D2-09                                                  | Giữ        | Đã làm kỹ hơn NocoCRM (đồng ý, idempotent)                                                                  | —   |
| M04 | Kho lead: thả, nhận, thu hồi khi lead để lâu                                    | Chung | Một phần: `nguoiPhuTrachId`, hàng đợi báo liên hệ bị bỏ quên 7 ngày                             | Điều chỉnh | Hợp nếu nhiều quản lý cơ sở cùng nhận lead chung; kho theo **cơ sở**, không toàn CLB                        | G5  |
| M05 | Phát hiện trùng và gộp lead                                                     | Chung | Một phần: chống trùng SĐT 90 ngày ở cổng, `/lienHe/trungSo`, gộp trùng phụ huynh                | Bỏ         | Cổng tiếp nhận đã chặn trùng từ đầu; gộp phụ huynh đã có (D2-05); gộp lead riêng không đáng công            | —   |
| M06 | Chuyển lead thành liên hệ + cơ hội + công ty                                    | Chung | Có: `/hocVien/taoMoi` với `lienHeId`, học thử rồi chuyển đang học                               | Giữ        | Phần công ty thuộc B2B; luồng B2C đã có                                                                     | —   |
| M07 | Nghiên cứu lead trên web, LinkedIn, mô tả công ty                               | B2B   | Chưa                                                                                            | Bỏ         | Khách là phụ huynh; tra cứu web về cá nhân vừa vô ích vừa rủi ro riêng tư                                   | —   |
| M08 | Cơ hội có 6 giai đoạn, xác suất, dự báo doanh thu                               | Chung | Một phần: phễu dẫn xuất (liên hệ → hẹn học thử → đến học thử → đăng ký)                         | Điều chỉnh | Không thêm bảng "cơ hội" và không lưu tiền; hiển thị **giai đoạn dẫn xuất** từ dữ liệu sẵn có               | G4  |
| M09 | Bảng Kanban pipeline                                                            | Chung | Đã có: `tuyen-sinh.tsx`                                                                         | Giữ        | Trùng                                                                                                       | —   |
| M10 | Tạm dừng cơ hội, ngày tiếp tục                                                  | Chung | Đã có: `ngayNhac` ("hẹn gọi lại" là một ngày nhắc, không phải trạng thái)                       | Giữ        | Trùng                                                                                                       | —   |
| M11 | Báo cáo: tỉ lệ thắng, lý do mất, thời gian chốt, tải việc từng người            | Chung | Một phần: phễu, KPI chăm sóc 8 tuần, rời bỏ, chiến dịch                                         | Điều chỉnh | Thiếu "số ngày từ liên hệ tới chốt", "tồn đọng theo giai đoạn", "tải việc theo người phụ trách"             | G4  |
| M12 | Số tiền cơ hội, báo giá, hợp đồng, giai đoạn `proposal`–`contract`              | B2B   | Gói học và bảng giá đã nằm ở `eduBangGia`/`eduGoiHoc`                                           | Bỏ         | Học phí là chuyện thu tiền theo gói, đã có luồng riêng và luật tiền chặt                                    | —   |
| M13 | Công việc/hoạt động (gọi, hẹn, họp, demo), lịch công việc                       | Chung | Một phần: `eduViec` chỉ gắn học viên/lớp, **chưa gắn liên hệ tuyển sinh**; lịch học thử tuần có | Điều chỉnh | Thêm `lienHeId` vào việc, tạo việc từ thẻ liên hệ; không dựng bảng hoạt động thứ hai                        | G1  |
| M14 | Bình luận nội bộ và dòng thời gian hợp nhất của một bản ghi                     | Chung | Một phần: nhật ký `eduTuongTac`, hẹn học thử, đổi trạng thái nằm ở nhiều nơi                    | Điều chỉnh | Gộp thành một dòng thời gian trên thẻ liên hệ; bình luận ngắn, **không @nhắc** (đã có việc giao người)      | G2  |
| M15 | Lịch sử thay đổi bản ghi (`crmHistory`)                                         | Chung | Đã có: plugin audit                                                                             | Giữ        | Không dựng nhật ký thứ hai                                                                                  | —   |
| M16 | Đính kèm tệp vào bản ghi                                                        | Chung | Chưa                                                                                            | Bỏ         | Luật dữ liệu trẻ em: tối thiểu, không ảnh/giấy tờ                                                           | —   |
| M17 | Tìm kiếm toàn hệ thống (⌘K / Ctrl+K)                                            | Chung | Chưa (mỗi trang có ô tìm riêng)                                                                 | Điều chỉnh | Tìm liên hệ, phụ huynh, học viên một chỗ, theo đúng phạm vi quyền; kết quả không lộ SĐT đầy đủ              | G3  |
| M18 | Nhập/xuất CSV                                                                   | Chung | Đã có: nhập phổ quát, xuất CSV có nhật ký                                                       | Giữ        | Trùng                                                                                                       | —   |
| M19 | Hộp thông báo, hộp quyết định                                                   | Chung | Đã có: notification-in-app, web push (chỉ số đếm)                                               | Giữ        | Hộp "quyết định AI" đi cùng nhóm AI (M31)                                                                   | —   |
| M20 | Vai trò và quyền theo từng bản ghi                                              | Chung | Đã có: bộ quyền `edu.*`, `SCOPED_COLLECTIONS` theo cơ sở                                        | Giữ        | Hơn hẳn: có phạm vi cơ sở                                                                                   | —   |
| M21 | Email gắn vào lead (Gmail, Microsoft 365, IMAP của từng người)                  | Chung | Plugin mail bật nhưng chưa dùng cho tuyển sinh                                                  | Bỏ         | Phụ huynh Việt Nam liên lạc bằng điện thoại và Zalo; email gần như không có ích                             | —   |
| M22 | WhatsApp Business                                                               | B2B   | Chưa                                                                                            | Bỏ         | Không dùng ở thị trường này; Zalo OA theo quyết định 27 (chưa giao), tách kế hoạch riêng                    | —   |
| M23 | Phê duyệt giảm giá/điều khoản, vòng đời, sơ đồ trạng thái                       | Chung | Chưa có quy trình duyệt ưu đãi học phí                                                          | Điều chỉnh | Chỉ khi Thầy cần duyệt giảm học phí/học bổng/ưu đãi anh–chị–em; đi theo mẫu vòng đời `@nocobase/lifecycle`  | G8  |
| M24 | Trợ lý trò chuyện (Sales Expert)                                                | Chung | Có: 5 công cụ AI chỉ đọc                                                                        | Giữ        | Mở rộng chỉ khi G7 được duyệt                                                                               | —   |
| M25 | Trợ lý theo dõi lead: đọc toàn bộ ngữ cảnh, đề xuất bước kế tiếp                | B2C   | Chưa                                                                                            | Điều chỉnh | "Gợi ý gọi gì, nói gì, hẹn học thử khi nào" cho liên hệ tuyển sinh; chỉ **đề xuất**, người bấm nhận mới ghi | G7  |
| M26 | Trợ lý theo dõi cơ hội                                                          | Chung | Chưa                                                                                            | Bỏ         | Gộp vào M25 vì NocoEdu không có "cơ hội" riêng                                                              | —   |
| M27 | Trợ lý nhập biểu mẫu: dán tin nhắn/email, AI điền sẵn form, người duyệt rồi lưu | B2C   | Chưa                                                                                            | Điều chỉnh | Giá trị cao: phụ huynh nhắn Zalo, nhân viên dán vào để tạo liên hệ; phải ẩn tên con trước khi gửi mô hình   | G7  |
| M28 | Trợ lý chuẩn bị công việc (trước cuộc gọi/cuộc hẹn)                             | Chung | Chưa                                                                                            | Điều chỉnh | Thành "chuẩn bị buổi học thử": tóm tắt lịch sử chăm sóc, câu cần hỏi, điểm cần nói                          | G7  |
| M29 | Trợ lý rà soát phê duyệt                                                        | Chung | Chưa                                                                                            | Bỏ         | Chỉ có nghĩa khi có M23; để mở đường sau                                                                    | —   |
| M30 | Tín hiệu công ty (tin tức, tuyển dụng, đổi lãnh đạo)                            | B2B   | Chưa                                                                                            | Bỏ         | Phụ huynh không phải công ty                                                                                | —   |
| M31 | Hộp quyết định AI, chạy nền, lịch sử từng lần chạy, hướng dẫn nghiệp vụ         | Chung | Chưa                                                                                            | Điều chỉnh | Hạ tầng của nhóm AI; chỉ làm cùng G7                                                                        | G7  |
| M32 | Công ty, ngành, quy mô, doanh thu, địa chỉ, LinkedIn                            | B2B   | Chưa                                                                                            | Bỏ         | Trái ranh giới B2C                                                                                          | —   |
| M33 | Nhiều người liên hệ trong một công ty, vai trò người quyết định                 | B2B   | Phụ huynh – học viên đã có (`eduHocVienPhuHuynh`)                                               | Bỏ         | Quan hệ gia đình đã được mô hình hoá riêng                                                                  | —   |
| M34 | Chế độ demo, dữ liệu mẫu, đăng nhập một chạm                                    | Chung | Có dữ liệu mẫu riêng (`server/edu/sample-data.ts`)                                              | Bỏ         | Không cần                                                                                                   | —   |

**Tổng 34 tính năng:** Giữ (đã có) 11 · Điều chỉnh 11 · Bỏ 12 · Lấy nguyên 0. Không có mục "Lấy nguyên" vì ngữ cảnh và quy ước hai app khác nhau (mục 1).

Phần **tuỳ biến của bản nococrm cũ** (mục 3.3) không phải tính năng cần đưa vào: gần như đã có trong NocoEdu hoặc đã bị loại có chủ đích.

---

## 5. Kế hoạch triển khai theo giai đoạn

Mỗi giai đoạn là **một PR**, nhánh riêng từ `main`, tự đứng được, bỏ được. Thứ tự: G1 → G2 → G3 → G4 → G5 → G6. G1–G4 là bốn bước nhỏ không đụng tiền; G5 (kho lead) và G6 (chuyển dữ liệu) đã được Thầy chốt ngày 16/12/2026 nên làm tiếp sau G4, không chờ câu hỏi nào. G7 và G8 chỉ làm khi Thầy duyệt câu hỏi tương ứng ở mục 6. Các giai đoạn độc lập nhau trừ ghi chú (G5 dùng dòng thời gian của G2 nếu đã có, nhưng không phụ thuộc cứng).

Dấu mốc chung: không gộp hoặc triển khai các PR đụng sổ quỹ, kỳ lương, số buổi, `server/edu/lark/*` trong 29–31/12/2026; không deploy production trong 29–31/12 (đóng băng DUO-80). G1–G4 không đụng các vùng này nên có thể làm trước và sau mốc, nhưng chọn thời điểm deploy ngoài khung đóng băng.

### 5.1 G1 — Việc cần làm gắn vào liên hệ tuyển sinh (M13) · cỡ S

- **Mô hình dữ liệu:** thêm cột `lienHeId` (số nguyên, tuỳ chọn, có index, không khoá ngoại theo kiểu `eduViec` hiện tại chỉ nhớ id) vào `eduViec`. Migration `<YYYYMMDDnnnn>_edu_viec_lien_he` chỉ thêm, có `down`. Xoá liên hệ (`/lienHe/xoa`, `/lienHe/donQuaHan`) phải bỏ liên kết hoặc đóng việc theo cách `CONTACT_DEPENDENTS` đã quy định; kiểm tra khi làm.
- **Quyền:** dùng quyền `edu.viec` hiện có; việc gắn liên hệ chỉ thấy khi người xem thấy liên hệ đó (phạm vi `coSoId` của liên hệ). Không tạo bộ quyền mới.
- **Giao diện:** nút "Tạo việc" trên thẻ liên hệ (Kanban và bảng); danh sách việc hiện tên viết tắt của liên hệ, mở thẻ khi bấm; trang `viec` lọc theo liên hệ. Chuỗi vi/en/zh.
- **Tự động hoá:** không. Thông báo giao việc (`edu.task-assigned`) giữ nguyên, chỉ số đếm.
- **Dữ liệu cũ:** không cần chuyển.
- **Test:** migration up/down/up; route tạo/sửa việc có `lienHeId` (hợp lệ, liên hệ ngoài phạm vi bị từ chối 404, liên hệ không tồn tại); xoá liên hệ không để việc mồ côi; trang (nút và danh sách); cập nhật `tests/server/edu-crm-backup.test.ts` nếu cột đổi dữ liệu sao lưu.
- **Triển khai:** build và gộp theo quy trình hiện hành; sau gộp, lượt deploy thường lệ.
- **Rủi ro:** nội dung việc là chữ tự do có thể chứa tên phụ huynh; giữ luật hiện có: không đưa nội dung vào log, audit, thông báo.
- **Xong khi:** tạo được việc từ thẻ liên hệ, việc hiện ở đúng liên hệ, test xanh, `edu.md` cập nhật một đoạn.

### 5.2 G2 — Dòng thời gian hợp nhất của liên hệ (M14) · cỡ M

- **Mô hình dữ liệu:** đọc gộp từ `eduTuongTac`, `eduHocThu`, `eduViec` (G1) và đổi trạng thái. Hiện việc đổi trạng thái liên hệ chưa có bảng lịch sử riêng (chỉ có audit); thêm bảng nhỏ `eduLienHeLichSu` ghi **chuyển trạng thái** (liên hệ, từ, đến, người, ngày, mã lý do), không có chữ tự do. Bình luận nội bộ ngắn (tối đa 500 ký tự) là **loại dòng của nhật ký chăm sóc hiện có** (`eduTuongTac.loai = ghi_chu`), không dựng bảng bình luận mới; kiểm tra khi làm xem danh sách `loai` có sẵn đủ không.
- **Quyền:** `edu.chamSoc` `view`/`record` đã có; quản lý cơ sở theo phạm vi cơ sở.
- **Giao diện:** ngăn kéo "Dòng thời gian" mở từ thẻ liên hệ, sắp theo thời gian, lọc theo loại; thay nút `CareLogButton` rời rạc bằng một chỗ xem trọn vẹn (giữ nút ghi nhanh).
- **Tự động hoá:** ghi lịch sử trạng thái ngay trong `POST /lienHe/doiTrangThai` cùng giao dịch.
- **Test:** thứ tự và lọc; không lộ nội dung ngoài phạm vi; ghi lịch sử và đổi trạng thái cùng giao dịch (lỗi một nửa thì lùi cả hai); sao lưu và khôi phục có bảng mới (BACKUP_TABLES, cha trước con).
- **Rủi ro:** nội dung nhật ký là dữ liệu cá nhân; dòng thời gian không xuất CSV, không vào MCP (thêm vào danh sách chặn nếu bảng mới nhạy cảm).
- **Xong khi:** một liên hệ cho thấy được toàn bộ lịch sử trên một màn, test xanh.

### 5.3 G3 — Tìm nhanh toàn hệ thống (M17) · cỡ M

- **Mô hình dữ liệu:** không có bảng mới.
- **Quyền:** route `POST /timNhanh` đọc qua chính policy của người gọi, mỗi bảng một lần (liên hệ, phụ huynh, học viên, lớp); kết quả chỉ có loại, mã hoặc tên gọi và cơ sở; **không** trả SĐT. Tìm theo SĐT được phép nhưng kết quả che số (4 số cuối).
- **Giao diện:** hộp thoại ⌘K / Ctrl+K trong khung ứng dụng; chuỗi vi/en/zh; mở thẳng hồ sơ 360 hoặc thẻ liên hệ.
- **Tự động hoá:** không.
- **Test:** người chỉ thấy cơ sở A không thấy kết quả của cơ sở B; vai HLV không thấy liên hệ; giới hạn số kết quả và độ dài từ khoá; tìm theo SĐT không lộ số đầy đủ; không có tên trẻ trong log yêu cầu.
- **Rủi ro:** tìm theo tên trẻ là truy cập dữ liệu trẻ em: chỉ trả về những người xem đã được quyền xem hồ sơ đó (cùng policy với danh sách học viên).
- **Xong khi:** gõ vài ký tự ra đúng kết quả theo quyền, test phạm vi xanh trên cả SQLite và Postgres.

### 5.4 G4 — Phễu và báo cáo tuyển sinh sâu hơn (M08, M11) · cỡ S–M

- **Mô hình dữ liệu:** không có bảng mới. Giai đoạn là **dẫn xuất** từ dữ liệu có sẵn: mới → đã gọi (có nhật ký đi) → đã hẹn học thử → đã đến học thử → đã đăng ký / không chốt. Không lưu tiền, không xác suất.
- **Báo cáo thêm** (vào `/baoCao/xem`, cùng cổng `edu.tuyenSinh` `view`): số ngày trung bình từ liên hệ tới chốt; số liên hệ tồn theo giai đoạn và độ tuổi; tải việc theo người phụ trách; so sánh theo nguồn và chiến dịch (đã có phần chiến dịch, chỉ nối vào).
- **Giao diện:** thêm vào trang báo cáo tuyển sinh hiện có; có nút xuất CSV qua `csvCell` và ghi nhật ký xuất.
- **Test:** hàm thuần có test riêng như `pheu-tuyen-sinh.ts` (đủ ngày biên, múi giờ Việt Nam, liên hệ không có nhật ký, liên hệ đã xoá); phạm vi cơ sở.
- **Rủi ro:** "ngày chốt" phải lấy từ `chuyenDoiLuc`; liên hệ cũ chưa có giá trị này (nhập từ Lark) cần hiển thị "không rõ" thay vì tính sai.
- **Xong khi:** số của báo cáo khớp với bảng Kanban khi cộng tay trên một cơ sở mẫu.

### 5.5 G5 — Kho lead theo cơ sở (M04) · Thầy đã chốt làm (Q2, 16/12/2026) · cỡ M

- **Quyết định:** Thầy chốt ngày 16/12/2026: **cần** kho lead chung theo cơ sở. Làm sau G4, không còn điều kiện.
- **Mô hình dữ liệu:** dùng `eduLienHe.nguoiPhuTrachId` hiện có (rỗng = nằm trong kho). Không bảng mới; có thể thêm cột "thả lúc" để tính ngày nằm kho (migration thêm, có `down`).
- **Quyền:** hành động `nhan` (người phụ trách của cơ sở), `giao` (quản lý cơ sở), grant mới đi qua seed mới theo mẫu `202611110001_edu_hoc_vien_import_grant`.
- **Giao diện:** thẻ lọc "Chưa ai nhận" trên Kanban, nút nhận/giao/thả có lý do.
- **Tự động hoá:** việc thu hồi định kỳ làm thành công tắc, **mặc định tắt**, Thầy bật khi đã thống nhất quy chế (số ngày để lâu); chạy bằng scheduler, giới hạn số lead mỗi lần như upstream (`RECALL_LIMIT = 200`).
- **Test:** hai người cùng nhận một lead chỉ một người thắng (cạnh tranh ghi, idempotent); phạm vi; lead đã chốt hoặc không chốt không vào kho.
- **Rủi ro:** chia lead công bằng là chuyện quy chế của CLB, không phải của phần mềm; vì thế thu hồi tự động để tắt cho tới khi Thầy chốt quy chế. G5 không đụng tiền hay số buổi.
- **Xong khi:** quản lý cơ sở thả, nhận, giao được lead, lead nằm kho hiện ở thẻ lọc đúng cơ sở, hai người nhận cùng lúc chỉ một người thắng, test phạm vi xanh trên SQLite và Postgres.

### 5.6 G6 — Chuyển liên hệ còn mở từ nococrm cũ · Thầy đã chốt làm (Q8, 16/12/2026) · cỡ M

> **Kết quả (16/12/2026): không làm lệnh nhập.** Kiểm kê chỉ đọc trên bản sao: 7 lead đang mở (2 thiếu SĐT, 4 đã là phụ huynh có con ghi danh), 349 cơ hội đều đã thắng, không có cơ hội mở; cả bộ là lô nhập Lark ngày 05/11/2026. Chỉ khoảng 1 lead đáng chuyển nên Thầy chọn tự nhập tay qua form Tuyển sinh và bỏ lệnh `nhap-nococrm`. Phần dưới giữ làm quy trình nếu sau này cần chuyển số lượng lớn.

- **Quyết định:** Thầy chốt ngày 16/12/2026: **có chuyển** các liên hệ còn mở. Làm sau G5. Chạy **thật** trên production chỉ khi Thầy duyệt kết quả thử khô (bước 5 dưới đây).
- **Phạm vi chuyển:** chỉ khách còn đang được chăm sóc: lead đang mở và phụ huynh của cơ hội tuyển sinh chưa chốt, chưa mất. Không chuyển công ty, cơ hội, tiền, tệp đính kèm, lịch sử bình luận. **Không chuyển tên, năm sinh hay trình cờ của con** (luật dữ liệu trẻ em: `eduLienHe` không có cột cho việc đó). Phần chưa kiểm kê: nococrm cũ có bao nhiêu bản ghi như vậy và có phải phần lớn là dữ liệu mẫu hay không; bước 1 trả lời.
- **Mô hình dữ liệu:** không bảng mới. Ghi vào `eduLienHe` hiện có (`hoTen`, `soDienThoai`, `coSoId`, `kenh`, `ngayTao`, `ghiChu` ngắn, `trangThai` = `moi` hoặc `dang_cham_soc`), đặt `nguon = nococrm`, `khoaTiepNhan = nococrm:<mã bản ghi cũ>` làm khoá idempotent (chạy lại không nhân đôi), `chapNhanLienHeLuc` rỗng như alias cũ. Cơ sở đối chiếu theo tên cơ sở NocoEdu; bản ghi không xác định được cơ sở thì **không** đoán, đưa vào tệp "cần người quyết".
- **Công cụ:** hai phần tách nhau.
  1. **Trích:** một script chỉ đọc, chạy trên **bản sao** cơ sở dữ liệu của nococrm cũ (sao chép tệp ra thư mục tạm, không mở trực tiếp bản đang chạy, không sửa `D:/code/nococrm`), xuất CSV chỉ gồm các cột nêu trên. CSV chứa SĐT phụ huynh nên **không commit**, để ngoài repo và xoá sau khi nhập.
  2. **Nhập:** lệnh `pnpm nocobase app edu nhap-nococrm [--dry-run | --commit --user <id>]`, theo mẫu `nap-hoc-phi` và `import-lark` (`cli/commands/edu/`), đi qua cùng logic cổng tiếp nhận (`receiveRegistration`/chuẩn hoá SĐT) để dùng lại luật chống trùng. Mặc định `--dry-run`; `--commit` cần `--user` và cờ xác nhận rõ.
- **Quy trình bắt buộc:**
  1. **Kiểm kê (chỉ đọc):** báo Thầy số lượng theo trạng thái và theo cơ sở: tổng bản ghi, đang mở, thiếu SĐT, thiếu cơ sở, nghi dữ liệu mẫu.
  2. **Thử khô:** in số dòng đọc, số sẽ tạo, số trùng, số bỏ qua kèm mã lý do; **không in tên hay SĐT** (luật `edu.md`: nhập CSV chỉ in số đếm và lý do).
  3. **Đối chiếu số lượng:** đọc = tạo + trùng + bỏ qua + cần người quyết; lệch thì dừng. Sau nhập thật, số liên hệ `nguon = nococrm` phải bằng số "tạo" của thử khô.
  4. **Không trùng liên hệ đã có:** một dòng trùng khi cùng SĐT chuẩn hoá trong cùng cơ sở với một liên hệ còn mở (theo luật 90 ngày của cổng) hoặc với liên hệ đã chuyển đổi/học viên; dòng trùng bỏ qua, **không ghi đè**, ghi lý do. Chạy lần hai phải tạo 0 dòng.
  5. **Duyệt:** Thầy xem bản đếm của thử khô (không có danh sách tên) và nói rõ "đồng ý chạy thật". Không chạy thật khi chưa có câu đó.
  6. **Chạy thật** trong một đợt, sau khi sao lưu JSON (`sao-luu`); ghi lại số liệu vào PR hoặc tệp kết quả; không chạy trong 29–31/12/2026.
- **Quyền:** lệnh chạy bằng CLI của quản trị trên máy chủ; không thêm route HTTP, không thêm quyền mới.
- **Test:** bộ CSV giả (tên "Phụ huynh Mẫu 01"): thử khô không ghi gì; chạy thật tạo đúng số; chạy lại tạo 0 (idempotent); trùng SĐT với liên hệ mở, với học viên, và trùng giữa hai dòng của chính CSV; thiếu SĐT/cơ sở vào tệp cần người quyết; SĐT sai định dạng; đầu ra không chứa tên hay SĐT; `down`/khôi phục từ sao lưu.
- **Triển khai:** gộp mã công cụ trước (không ảnh hưởng người dùng); chạy trên production là một bước **riêng** sau khi Thầy duyệt, theo quy trình VPS hiện hành (sao lưu, chạy lệnh, kiểm số, `healthz`). Kế hoạch này không chạm VPS.
- **Rủi ro:** SĐT phụ huynh trong tệp trung gian (giảm: bản sao, ngoài repo, xoá sau khi nhập); nhập nhầm dữ liệu mẫu thành khách thật (giảm: bước kiểm kê và Thầy duyệt); gọi nhầm người chưa từng đồng ý (giảm: ghi `nguon = nococrm`, `chapNhanLienHeLuc` rỗng, cùng cách đối xử với alias cũ, và nhắc Thầy trước khi nhân viên gọi hàng loạt).
- **Xong khi:** lệnh có test; thử khô và đối chiếu đạt; Thầy duyệt; chạy thật khớp số; chạy lần hai tạo 0; nococrm cũ giữ nguyên không sửa. Việc tắt nococrm cũ là việc Ops riêng (mục O1 của kế hoạch 09/12), không thuộc G6.

### 5.7 G7 — Trợ lý AI cho tuyển sinh (M25, M27, M28, M31) · có điều kiện (Q3, Q4) · cỡ L, chia 3 PR

- **Điều kiện cứng:** quyết định 24 (09/12/2026) ghi "AI soạn nháp: chưa làm". Phải có quyết định mới của Thầy, kèm chọn mô hình và nhà cung cấp, và đồng ý về dữ liệu gửi đi.
- **Nguyên tắc:** AI **chỉ đề xuất**, người bấm nhận mới ghi vào bản ghi (đúng cách NocoCRM làm: "Agents suggest; you decide"). Không gửi tin, không tạo liên hệ, không đổi trạng thái nếu người chưa duyệt. Không gửi tên con, ngày sinh, SĐT đầy đủ tới mô hình bên ngoài: làm sạch trước khi gửi (SĐT thành cụm che, tên con thành "bé").
- **G7a — Nhập liên hệ từ tin nhắn (M27):** ô dán tin nhắn trong form "Thêm liên hệ"; AI điền tên phụ huynh, cơ sở mong muốn, nguồn; người xem và sửa rồi lưu qua `receiveRegistration` hiện có (chống trùng sẵn).
- **G7b — Gợi ý bước kế tiếp (M25):** trên thẻ liên hệ, đọc dòng thời gian (G2) và đề xuất: gọi lại khi nào, nói gì, hẹn học thử, hay xếp "không chốt" với lý do. Kết quả là một thẻ chờ duyệt, không tự chạy.
- **G7c — Chuẩn bị buổi học thử (M28):** tóm tắt cho HLV/quản lý trước buổi học thử.
- **Hạ tầng (M31):** dùng plugin agents sẵn có (đang có 5 công cụ chỉ đọc ở `agent-tools.ts`); thêm công cụ **ghi nháp** chỉ vào một bảng nháp, không ghi thẳng bảng nghiệp vụ; mỗi lần chạy ghi nhật ký (không nội dung, chỉ số lần, mô hình, người, thời gian). Nghiên cứu kỹ năng upstream `ai/skills/lead-follow-up`, `form-capture`, `task-preparation` để lấy ý phương pháp (đọc ngữ cảnh trước, một kết luận kèm lý do, mặc định thận trọng), viết lại bằng tiếng Việt và theo ngữ cảnh phụ huynh/trẻ em.
- **Test:** làm sạch dữ liệu (không còn SĐT/tên con trong yêu cầu gửi đi, kiểm bằng mô hình giả); AI không ghi được bảng nghiệp vụ; hết hạn mức/ lỗi mô hình thì form vẫn dùng bình thường; phạm vi theo cơ sở.
- **Rủi ro:** quyền riêng tư dữ liệu trẻ em và chi phí mô hình; hiệu quả với tiếng Việt chưa đo. Làm G7a trước, đo, rồi mới tới G7b/G7c.

### 5.8 G8 — Phê duyệt ưu đãi học phí (M23) · có điều kiện (Q5) · cỡ L

- **Điều kiện:** Thầy xác nhận cần duyệt giảm học phí, học bổng, ưu đãi anh–chị–em, hoặc ngoại lệ gia hạn (mặc định: không). Hiện NocoEdu có luồng đề nghị thu và gia hạn (`eduDeNghiThu`, `eduYeuCauGiaHan`) nên cần so trước khi làm để không đẻ thêm một quy trình thứ ba.
- **Mô hình:** một bản ghi yêu cầu duyệt với vòng đời `@nocobase/lifecycle` (nháp, chờ duyệt, đã duyệt, bị từ chối, rút lại), người duyệt theo quy tắc cấu hình được; theo quy định của `AGENTS.md` mỗi quy trình có thư mục định nghĩa, sơ đồ chuẩn (`#components/lifecycle-diagram`), tham số và lịch sử thực thi có phân quyền.
- **Tiền:** đây là PR chạm tiền; theo quy ước, chờ Thầy duyệt gộp và không gộp trong 29–31/12.
- **Test:** từng chuyển trạng thái hợp lệ và không hợp lệ; người duyệt đúng quy tắc; đồng thời hai người duyệt; trang lịch sử.

### 5.9 Tiêu chí xong của toàn kế hoạch

- G1–G6 gộp (G6: lệnh chuyển dữ liệu đã có test; chạy thật chỉ khi Thầy duyệt), test xanh trên SQLite và Postgres, `edu.md` cập nhật, sao lưu/khôi phục chạy với bảng mới.
- Một buổi dùng thử với quản lý cơ sở: tạo liên hệ, tạo việc, xem dòng thời gian, tìm nhanh, đọc báo cáo phễu, và Thầy ghi nhận hơn kém so với bản nococrm cũ để phục vụ chấm so sánh cuối tháng.
- G7–G8: hoặc đã làm theo quyết định, hoặc ghi rõ "không làm, theo Q3/Q4/Q5" trong cuối kế hoạch này.

### 5.10 Rủi ro chung

| Mã  | Rủi ro                                                          | Cách giảm                                                                                                       |
| --- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| R1  | Làm trùng thứ NocoEdu đã có                                     | Bảng ánh xạ mục 4; người làm đọc lại `edu.md` mục "Admissions", "Care log", "Care queue" trước khi viết mã      |
| R2  | Rò dữ liệu trẻ em qua tìm kiếm, dòng thời gian, AI              | Policy của người gọi trên mọi đọc; không SĐT đầy đủ; làm sạch trước AI; bảng mới vào danh sách chặn MCP khi cần |
| R3  | Lệch quy ước khi bê ý từ NocoCRM (tiếng Anh, `crm*`)            | Viết lại theo `edu*`; không chép mã (mục 1)                                                                     |
| R4  | Vi phạm đóng băng DUO-80                                        | Không chạm `server/edu/lark/*`; không gộp PR tiền/số buổi trong 29–31/12                                        |
| R5  | Chi phí và chất lượng AI chưa rõ                                | G7a làm riêng và đo trước; có công tắc tắt; hạn mức mô hình                                                     |
| R6  | Bảng mới quên vào sao lưu                                       | Test `edu-crm-backup` bắt buộc; bảng cha trước con                                                              |
| R7  | Mở rộng phạm vi thành CRM thứ hai                               | Mỗi PR đối chiếu bảng mục 4; không thêm trạng thái hay bảng "cơ hội"                                            |
| R8  | Nhập liên hệ cũ tạo trùng hoặc đưa dữ liệu mẫu thành khách thật | G6: kiểm kê, thử khô, đối chiếu số lượng, Thầy duyệt trước khi chạy thật, chạy lại tạo 0                        |

---

## 6. Câu hỏi cần Thầy quyết định

**Cập nhật 16/12/2026:** Thầy đã chốt **Q2 = CÓ** (làm kho lead, G5) và **Q8 = CÓ** (chuyển liên hệ còn mở từ nococrm cũ, G6). Chín câu còn lại giữ đề xuất mặc định.

| Mã  | Câu hỏi                                                                                                                                   | Đề xuất mặc định (nếu Thầy không trả lời)                                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Làm trước G1–G4 (nhỏ, không đụng tiền)?                                                                                                   | **Có.** Làm theo thứ tự G1 → G4                                                                                                                                |
| Q2  | Có cần kho lead chung theo cơ sở (G5)?                                                                                                    | **Đã chốt 16/12/2026: CÓ.** G5 làm sau G4, không còn điều kiện; thu hồi tự động để tắt tới khi chốt quy chế                                                    |
| Q3  | Cho phép gửi nội dung tin nhắn của phụ huynh (đã che SĐT và tên con) tới nhà cung cấp mô hình AI? Đảo quyết định 24 riêng cho tuyển sinh? | **Chưa.** Giữ quyết định 24; chỉ khi Thầy chọn mô hình và nhà cung cấp mới làm G7                                                                              |
| Q4  | Nếu làm AI, bắt đầu với phần nào?                                                                                                         | **G7a** (dán tin nhắn thành liên hệ), đo xong mới tới G7b, G7c                                                                                                 |
| Q5  | Có cần quy trình duyệt giảm học phí, học bổng, ưu đãi (G8)?                                                                               | **Không.** Giữ luồng đề nghị thu và gia hạn hiện có                                                                                                            |
| Q6  | Có cần email theo từng người dùng, gắn vào liên hệ (M21)?                                                                                 | **Không.** Phụ huynh dùng điện thoại và Zalo                                                                                                                   |
| Q7  | Zalo OA (nhắn tự động cho phụ huynh)?                                                                                                     | **Chưa giao** (quyết định 27); làm kế hoạch riêng khi chốt nền tảng                                                                                            |
| Q8  | Có chuyển liên hệ còn mở từ nococrm cũ sang NocoEdu không?                                                                                | **Đã chốt 16/12/2026: CÓ.** G6 (mục 5.6): CSV từ bản sao, thử khô, đối chiếu số lượng, không trùng; chạy thật trên production chỉ khi Thầy duyệt               |
| Q9  | Có lưu "giá trị kỳ vọng" hay dự báo doanh thu tuyển sinh như NocoCRM?                                                                     | **Không.** Báo cáo chỉ đếm người, không lưu tiền, tránh trộn với sổ quỹ                                                                                        |
| Q10 | Giữ nguyên 4 trạng thái liên hệ, hay thêm "nuôi dưỡng" như NocoCRM?                                                                       | **Giữ 4 trạng thái**; "hẹn gọi lại" đã là `ngayNhac`                                                                                                           |
| Q11 | Thời điểm deploy và ủy quyền gộp PR cho kế hoạch này?                                                                                     | G1–G6 gộp khi CI `check` và `postgres` xanh; deploy ngoài 29–31/12; chạy thật G6 trên production chỉ sau khi Thầy duyệt thử khô; G7–G8 luôn chờ Thầy duyệt gộp |

Ủy quyền "tự gộp khi CI xanh" từ 13/12/2026 được ghi cho kế hoạch EduManager; với kế hoạch này Thầy đã cho gộp PR #228 (16/12/2026); các PR triển khai G1–G6 gộp khi CI xanh theo Q11, còn PR của G7–G8 và bước chạy thật G6 vẫn chờ Thầy.

---

## 7. Cách kiểm thử chung

- Node 24: `fnm exec --using=v24.18.0 -- node node_modules/vitest/vitest.mjs run <tệp>`; kiểm kiểu: `fnm exec --using=v24.18.0 -- node node_modules/typescript/bin/tsc -b tsconfig.json tsconfig.server.json --noEmit`. Chỉ chạy kiểm thử theo phạm vi các tệp đã đổi (theo `AGENTS.md`), riêng trang giao diện mới thì chạy `pnpm lint` một lần trước khi bàn giao.
- Test server mới chạm phạm vi dữ liệu thì thêm vào job Postgres trong `ds-check.yml`.
- `pnpm format:check` cục bộ báo nhiều tệp vì CRLF trên Windows; CI mới là nơi kiểm định dạng.
- Mỗi PR báo: lệnh đã chạy, phạm vi, phần chưa kiểm.

---

## Lệnh bàn giao cho phiên triển khai

Thầy dán nguyên khối dưới đây vào phiên mới:

```text
Bạn là phiên triển khai cho NocoEdu (repo covuaduongsinh/nocoedu, thư mục làm việc hiện tại).
Đọc theo thứ tự: CLAUDE.md, AGENTS.md, .agents/rules/edu.md, .agents/rules/plans.md, rồi
docs/plans/2026-12-16-ke-hoach-dua-nococrm-b2c-vao-nocoedu.md (đọc hết, đặc biệt mục 4, 5 và 6).
Trả lời bằng tiếng Việt; code, đường dẫn, tên lệnh giữ tiếng Anh.

Việc cần làm: triển khai các giai đoạn G1, G2, G3, G4, G5, G6 theo đúng thứ tự đó, mỗi giai
đoạn MỘT PR riêng, nhánh riêng từ main mới nhất (git fetch trước). Thầy đã chốt ngày 16/12/2026:
Q2 = có kho lead (G5) và Q8 = có chuyển dữ liệu nococrm cũ (G6), nên G5 và G6 làm tiếp sau G4,
không phải chờ thêm. G7 (trợ lý AI) và G8 (duyệt ưu đãi học phí) chỉ làm khi Thầy đã trả lời
Q3/Q4 và Q5 ở mục 6 trong phiên này; chưa có trả lời thì dừng lại và hỏi.

Riêng G6: mục 5.6 là quy trình bắt buộc. Trích CSV từ BẢN SAO dữ liệu nococrm cũ (không mở bản
đang chạy, không sửa D:/code/nococrm), CSV chứa SĐT nên KHÔNG commit và xoá sau khi nhập. Lệnh nhập
mặc định thử khô, đầu ra chỉ có số đếm và mã lý do, không in tên hay SĐT. Bắt buộc có kiểm kê trước,
thử khô, đối chiếu số lượng (đọc = tạo + trùng + bỏ qua + cần người quyết), chạy lần hai tạo 0,
không ghi đè liên hệ đã có. Mã công cụ được gộp bình thường; CHẠY THẬT trên production chỉ sau khi
Thầy xem số liệu thử khô và nói rõ "đồng ý chạy thật"; không chạy trong 29-31/12/2026.

Quy tắc bắt buộc:
- Không làm trùng thứ NocoEdu đã có (bảng ánh xạ mục 4). Lấy ý từ NocoCRM, không chép mã
  và không đăng mã đó lên nơi công khai (mục 1).
- Đúng quy ước edu* (mục 3.2): migration chỉ thêm có down, BACKUP_TABLES + test sao lưu,
  quyền và phạm vi theo coSoId, dữ liệu trẻ em tối thiểu, chuỗi vi/en/zh, route có auth.required
  + needs + apiValidator + describeRoute.
- Không sửa server/edu/lark/*; không gộp hay deploy PR đụng sổ quỹ, kỳ lương, số buổi trong
  29-31/12/2026. Không động tới VPS/production, không sửa D:/code/nococrm.
- Không dùng git add -A (thư mục docs/plans có tệp chưa theo dõi của Thầy); chỉ add đúng đường dẫn.
- Cập nhật .agents/rules/edu.md khi đổi quy tắc, nối thêm cuối tệp, giữ cả hai khối khi xung đột.

Kiểm thử: chạy theo phạm vi tệp đã đổi, Node 24 qua fnm:
  fnm exec --using=v24.18.0 -- node node_modules/vitest/vitest.mjs run <tệp test>
  fnm exec --using=v24.18.0 -- node node_modules/typescript/bin/tsc -b tsconfig.json tsconfig.server.json --noEmit
Mỗi migration có test up/down/up; test route phủ đủ: đăng nhập, chưa đăng nhập, không đủ quyền,
ngoài phạm vi cơ sở. Trang mới: chạy pnpm lint một lần trước khi bàn giao. Báo lệnh đã chạy,
phạm vi và phần chưa kiểm.

Mở PR: commit message tiếng Anh theo kiểu conventional commits (feat(edu): ..., fix(edu): ...),
kết thúc bằng dòng Co-Authored-By theo hướng dẫn của phiên; mô tả PR nêu mã hạng mục (M13, G1...),
phạm vi, kiểm thử đã chạy, tác động quyền và dữ liệu. PR của G1-G6 gộp được khi CI check và
postgres xanh (Q11); PR của G7-G8 chờ Thầy.

Dừng và hỏi Thầy khi: (1) cần quyết định nghiệp vụ không có trong kế hoạch; (2) PR sắp đụng tiền,
số buổi hoặc server/edu/lark/*; (3) cần gửi dữ liệu ra dịch vụ ngoài (đặc biệt AI); (4) thêm
trạng thái, bảng "cơ hội" hay thứ gì ngoài bảng ánh xạ; (5) CI đỏ mà không xác định được nguyên
nhân; (6) trước khi chạy thật G6 trên production và trước khi gộp mọi PR của G7-G8.
Báo cáo cuối mỗi PR bằng tiếng Việt, ngắn: link PR, những gì đã làm, kiểm thử, việc còn lại.
```
