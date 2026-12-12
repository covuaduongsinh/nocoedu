# Kế hoạch học từ EduManager đưa vào NocoEdu

Mã: PLAN-DSC-EDU-EM. Ngày lập: 12/12/2026. Trạng thái: Thầy đã chốt 8 ý ngày 12/12/2026; chờ Thầy duyệt bản kế hoạch và trả lời 5 câu ở mục 7.

## 1. Mục đích và phạm vi

Lấy những điểm hay của EduManager (webapp quản lý trung tâm, Thầy đang dùng thử song song để so sánh) mà NocoEdu chưa có và CLB cần, để dùng thật và so sánh trước khi chốt một nền tảng (cuối tháng 3/2027). Không chuyển dữ liệu, không chép mã, giao diện hay văn bản của EduManager. Nó nối tiếp `2026-12-10-ke-hoach-hoc-tu-seny-dotb-easyedu-eduspace.md` (gọi là "kế hoạch 10/12"); các mã V-xx là của kế hoạch đó và không làm lại ở đây.

Thầy chốt 8 ý. Đọc mã `main` (e2913d1, đã gộp tới PR #199) cho thấy: 1 ý đã có đủ (ý 5) và bị bỏ khỏi danh sách làm; 3 ý đã có một phần (ý 1, 4, 7) nên chỉ làm phần thiếu; 1 ý bỏ một nửa vì NocoEdu không có giảm giá (ý 8). Còn lại **9 hạng mục E-01 đến E-09, ước lượng 15 PR** (16 nếu Thầy trả lời "có" ở câu 1).

**Không được thành:** tính lại lương hay số liệu của tháng đã khóa; trừ buổi hay tiền sai; lộ tài khoản ngân hàng hay dữ liệu của trẻ; tự gửi tin hay đẩy thông báo cho phụ huynh.

## 2. Các hướng đã xem

- **Hướng 1: Làm cả 9 hạng mục, chia ba đợt theo mức rủi ro** (khoảng 15 PR). Được: Phần không đụng tiền xong sớm, có cái để so ngay; phần lương làm sau cùng một nền (mốc hiệu lực) nên không phải sửa hai lần; mọi mốc tiền đều nằm ngoài khoảng chốt quỹ. Mất: Nhiều PR, gộp tuần tự; hai ý ngoài lương (E-03, E-09) còn chờ Thầy trả lời.
- **Hướng 2: Chỉ làm phần không đụng tiền và số buổi** (E-01, E-02, E-04, E-07; khoảng 6 PR). Được: Nhanh, gần như không rủi ro, không đụng tuần chốt quỹ. Mất: Bỏ đúng những ý Thầy muốn thử nhất ở EduManager (mức thù lao 3 bậc, phiếu lương, loại nghỉ thứ ba), nên so sánh thiếu phần quan trọng.
- **Hướng 3: Làm lương trước, phần còn lại sau** (E-05, E-06, E-08, E-09; khoảng 7 PR). Được: Trúng kỳ lương thử tháng 1/2027 sớm. Mất: Lương là phần dễ sai nhất mà lại làm khi chưa có ai dùng việc chung hay kiểm trùng lịch; ép Thầy trả lời câu về tài khoản ngân hàng sớm.

**Dùng hướng 1.** Thầy không nêu số hướng; kế hoạch lập theo hướng này vì các ý Thầy chốt trải khắp ba nhóm.

## 3. Quyết định của Thầy (12/12/2026)

| Ý   | Nội dung                                       | Quyết định                                                                                                                                      | Làm ở                           |
| --- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Y1  | Ngày hiệu lực cho lịch lớp, HLV chính, thù lao | Chọn "áp dụng từ ngày…"; số liệu và lương tháng trước không tính lại; chỉ xóa mốc mới nhất                                                      | E-05, E-07 (phần buổi đã có)    |
| Y2  | Thù lao ba bậc                                 | Mức riêng của buổi > mức riêng của lớp > mức trong hồ sơ HLV; có công tắc người dạy thay ăn mức của lớp hay mức hồ sơ của mình                  | E-06                            |
| Y3  | Kiểm trùng lịch                                | Chặn khi xếp dạy thay hoặc học bù mà HLV hoặc học viên trùng giờ; chỉ gợi ý HLV đang rảnh. Thầy chốt lại ý đã loại ở kế hoạch 10/12 (phụ lục C) | E-02                            |
| Y4  | Nghỉ phải chọn bù hay không                    | Lớp nghỉ chọn ngay "có bù" hoặc "không bù (tính 1 buổi)"; thêm loại nghỉ "có phép không bù"                                                     | E-03                            |
| Y5  | Điểm danh theo ngoại lệ                        | Mặc định cả lớp có mặt, HLV chỉ chạm em vắng                                                                                                    | Đã có (V-05), bỏ khỏi danh sách |
| Y6  | Việc cần xử lý, ghi chú nội bộ chung           | Giao người, trạng thái, tự ẩn việc cũ (việc chưa xong hết hạn sau 30 ngày, việc xong ẩn sau 14 ngày)                                            | E-01                            |
| Y7  | Phiếu lương, chốt bổ sung, trả lương VietQR    | Phép tính bằng chữ; chốt bổ sung cho buổi phát sinh sau khi chốt; VietQR vào tài khoản HLV, sổ quỹ tự ghi khoản chi, hủy trả thì xóa khoản chi  | E-08, E-09; phần còn lại có sẵn |
| Y8  | Cờ cảnh báo đối soát                           | Thu vượt học phí, giảm giá lớn hơn học phí, có khoản hoàn hoặc chi dính tới gói                                                                 | E-04                            |

Để đợt sau và không lấy: xem phụ lục B và C.

## 4. Luật chạy

1. Theo `AGENTS.md`, `.agents/rules/edu.md`, `.agents/rules/plans.md` và luật tiền §4.1 của `2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`. Mỗi PR nhỏ, từ `main` mới nhất, gộp tuần tự khi CI `check` và `postgres` xanh. Số migration và `BACKUP_VERSION` lấy lúc gộp, vì phiên khác vẫn đang gộp (hiện có PR #200 mở).
2. Các lỗi và chỗ thiếu nêu ở "Vấn đề" suy ra từ **đọc mã** `main` e2913d1, **chưa chạy thử**. Viết test tái hiện trước; không tái hiện được thì thu nhỏ hoặc bỏ phần đó và ghi vào PR.
3. Không sửa `server/edu/lark/*`. Việc có thể ảnh hưởng lượt nhập Lark cuối (31/12) thì dừng và hỏi.
4. Không lưu ảnh, trường học, địa chỉ của trẻ; log chỉ có id và mã. HLV không thấy tiền. Đủ vi, en, zh. Không thư viện copyleft. Bảng mới nào chứa dữ liệu trẻ, gia đình hay tài khoản ngân hàng thì vào sao lưu và danh sách chặn MCP (`server/edu/mcp-blocklist.ts`) trong cùng PR.
5. **Hạng mục đụng tiền, lương hoặc số buổi (E-03, E-05, E-06, E-09): phiên triển khai dừng và hỏi Thầy trước khi gộp.** Công tắc nào ghi "TẮT khi gộp" chỉ bật khi Thầy bảo.
6. **Khoảng đóng băng:** không gộp PR nào đụng sổ quỹ, kỳ lương hay số dư buổi từ 29/12 đến hết 31/12/2026, để số dư Thầy chốt cuối ngày 31/12 không bị lẫn với thay đổi mã.
7. Không đổi bất kỳ con số nào của tháng lương đã khóa; không sửa chứng từ quỹ đã có.
8. Phần đang làm ở phiên khác (PR mở) được ưu tiên; gộp xong mới rebase phần chạm vào.

## 5. Thứ tự

| Đợt                                     | Hạng mục theo thứ tự      | PR  | Mốc                                                                                                                                             |
| --------------------------------------- | ------------------------- | --- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Đợt 1: không đụng tiền, không đụng buổi | E-04 → E-01 → E-02        | 5   | Bắt đầu sau khi production 15/12 chạy ổn; nên xong trước 29/12                                                                                  |
| Đợt 2: nghỉ và lịch lớp                 | E-03 → E-07               | 3   | E-03 nên xong trước 01/01/2027 để vắng từ đầu năm đã có đủ ba loại; không bắt buộc. Không gộp trong 29–31/12                                    |
| Đợt 3: lương                            | E-05 → E-06 → E-08 → E-09 | 7   | E-05 lên production **trước 10/01/2027**, trước khi Thầy nhập mức thù lao chính thức; cả đợt xong trước khi khóa kỳ lương tháng 1 (đầu 02/2027) |

- **Đường găng:** E-05 → E-06 → E-08 (ba hạng mục dùng chung một cách tính mức). Nếu tới 05/01/2027 E-05 chưa xong thì báo Thầy: hoặc lùi việc nhập mức thù lao, hoặc nhập vào hồ sơ như cũ rồi để E-05 lập mốc đầu từ 01/01/2027.
- **Mốc so với ngày chốt quỹ 31/12/2026:** không hạng mục nào sửa chứng từ quỹ hiện có hay đổi số dư. Chỉ E-09 tạo chứng từ chi mới, qua đường `/kyLuong/chi` đã có từ tháng 1/2027 (quỹ bắt đầu ghi từ 01/01/2027), nên nằm sau ngày chốt.
- **Mốc so với production 15/12:** đợt 1 và đợt 2 chỉ thêm bảng và màn mới, không đổi bảng đang chạy trừ cột nullable; không gộp vào đúng ngày 15/12.
- E-04 làm đầu vì chỉ đọc, nhỏ, và cho Thầy thấy ngay chỗ lệch trước lượt chốt quỹ.

## 6. Hạng mục

### Đợt 1: không đụng tiền, không đụng buổi

#### E-04. Cờ cảnh báo trên trang Đối soát

- **Mức:** nên có; 1 PR; không đụng tiền, số buổi (chỉ đọc)
- **Học từ:** EduManager mục 7 (cờ đối soát tự động trên từng khóa) và điểm đáng học 18; ý Y8
- **Vấn đề:** Trang Đối soát (`/doiSoat/tongQuan`) đã báo em vượt gói buổi, nợ học phí và nợ sách, nhưng không báo chỗ tiền của một gói trông sai. Phiếu thu vào gói qua đường nhập Lark hay điều chỉnh có thể vượt giá gói mà không ai thấy, vì đường thu thường đã chặn thu quá số còn nợ.
- **Quy tắc:**
  - Ba cờ trên từng gói, hiện ở danh sách Đối soát và ở tab Học phí của hồ sơ 360. Máy chỉ đọc và hiện, không tự sửa, không tự xóa.
  - **Thu vượt học phí:** tổng các phiếu thu còn hiệu lực của gói lớn hơn `thanhTien` của gói.
  - **Giá gói bất thường** (thay cho "giảm giá lớn hơn học phí", vì NocoEdu không có giảm giá, Thầy đã chốt không ưu đãi ngoài gói): `thanhTien` khác `soBuoi × donGia`, hoặc bằng 0 hoặc âm. Tái dùng phép kiểm `goiGiaBang0` của `server/edu/du-lieu-thieu.ts`, không viết lại.
  - **Có khoản hoàn hoặc chi dính tới gói:** gói có phiếu thu đã hủy (`da_huy`) hoặc có điều chỉnh âm gắn vào gói. CLB không hoàn tiền (D1-06b), nên mỗi trường hợp là việc cần xem. Giới hạn: chứng từ chi nhập tay trong sổ quỹ không gắn gói nên cờ này không bắt được; ghi giới hạn đó ngay trên màn hình.
  - Đọc qua policy như các nhóm đang có: quản lý cơ sở chỉ thấy gói của cơ sở mình, nhóm nào người xem không được đọc thì vắng mặt chứ không bằng 0.
- **Nơi sửa:** server/routes/edu-doi-soat.ts, server/edu/du-lieu-thieu.ts (dùng lại), client/pages/edu/doi-soat.tsx, hồ sơ 360, bản dịch vi/en/zh
- **Phụ thuộc:** Không
- **Công tắc:** Không cần công tắc
- **Xong khi:** Test cho từng cờ: gói đủ tiền không cờ; thu vượt có cờ; phiếu thu đã hủy có cờ; gói giá 0 có cờ; quản lý cơ sở A không thấy gói cơ sở B; không có ghi dữ liệu nào.

#### E-01. Việc cần xử lý chung của CLB

- **Mức:** nên có; 2 PR; không đụng tiền, số buổi
- **Học từ:** EduManager mục 12 (Việc cần xử lý, hạn 30 ngày và 14 ngày) và điểm đáng học 29; ý Y6
- **Vấn đề:** Việc của CLB hiện chỉ nằm ở các hàng đợi tự sinh (chăm sóc, phản ánh, quên điểm danh). Việc nhập tay kiểu "nhắc cô A gửi bảng thù lao", "gọi nhà B về sách" không có chỗ ghi, không giao được cho ai, nên đi qua Zalo hoặc giấy và rơi mất. Đã đọc mã: không có bảng nào như vậy.
- **Quy tắc:**
  - PR1, bảng và màn hình: bảng `eduViec` gồm nội dung (tối đa 500 ký tự), cơ sở (hoặc chung CLB), người tạo, người được giao (tùy chọn), trạng thái mở hoặc xong, hạn tùy chọn, lúc tạo, lúc xong và người đánh dấu xong. Ô liên kết tùy chọn tới học viên hoặc lớp bằng mã id, tên chỉ hiện khi mở. Nội dung tự do không đi vào log, nhật ký sửa hay thông báo.
  - Tự ẩn khi đọc, không có tác vụ nền: việc mở quá 30 ngày kể từ lúc tạo hiện nhãn "hết hạn xử lý" rồi ẩn khỏi danh sách mặc định; việc xong ẩn sau 14 ngày kể từ lúc xong. Bộ lọc Chưa xong, Đã xong, Tất cả; bộ lọc Tất cả vẫn thấy mọi việc. Không xóa việc; ghi nhầm thì đánh dấu xong kèm lý do ngắn.
  - Ai thấy: người tạo và người được giao; Quản trị thấy tất cả; Quản lý cơ sở thấy việc của cơ sở mình. HLV chỉ thấy việc giao cho mình và tạo được việc cho chính mình. Đề xuất của kế hoạch, chờ Thầy xác nhận ở câu 4.
  - PR2, nối vào nơi người ta đã nhìn: khối "Việc của tôi" và số việc hết hạn ở trang chủ; thông báo trong ứng dụng khi được giao (cùng cơ chế nhắc nội bộ đang có). Không gửi gì cho phụ huynh.
  - Không thay thế hàng đợi chăm sóc và phản ánh; việc tay là một thứ khác.
- **Nơi sửa:** Migration bảng mới; route `/viec/*`; bộ quyền mới trong `database/seed-data/edu-permission-sets.ts` và bản literal trong seed (hai nơi, xem edu.md); sao lưu; danh sách chặn MCP; client/pages/edu/viec.tsx; trang chủ; server/edu/reminders.ts; bản dịch; tên trang trong `client/pages/settings/page-permission-titles.ts`
- **Phụ thuộc:** Không
- **Công tắc:** Không cần công tắc
- **Xong khi:** Việc tạo 31 ngày trước và chưa xong không hiện ở danh sách mặc định nhưng hiện ở Tất cả; việc xong 15 ngày trước ẩn; HLV A không thấy việc giao cho HLV B; Quản lý cơ sở không thấy việc cơ sở khác; nội dung việc không có trong log; bảng có trong sao lưu và danh sách chặn MCP.

#### E-02. Kiểm trùng lịch khi xếp dạy thay và học bù, chỉ gợi ý HLV rảnh

- **Mức:** nên có; 2 PR; không đụng tiền, số buổi (chỉ chặn thao tác)
- **Học từ:** EduManager mục 3 (trùng HLV hoặc học viên chặn cứng) và điểm đáng học 11, 12; ý Y3
- **Vấn đề:** Đã đọc mã các đường xếp người vào buổi: đổi người dạy (`/buoiHoc/doiGiaoVien`), thêm em học bù (`server/routes/edu-danh-sach-buoi.ts`, `server/routes/edu-bao-nghi.ts`), buổi bù khi hoãn buổi, thêm ca cố định cho em. Không đường nào kiểm HLV hay em đang có buổi khác cùng giờ; chỉ việc tạo buổi chống trùng theo lớp, ngày và giờ bắt đầu. Nên một HLV có thể bị xếp dạy hai buổi chồng giờ, một em bị xếp học bù đúng giờ lớp chính của em.
- **Quy tắc:**
  - PR1, một hàm "bận" dùng chung và chặn: HLV bận khi trong ngày đó có buổi chưa hoãn hay hủy mà người đó là `hlvId` hoặc có dòng ở `eduBuoiHocGiaoVien`, giờ chồng nhau (chạm đầu mút không tính trùng). Vì buổi mới chỉ tự tạo từ 02/01/2027, hàm cũng tính lịch tuần của các lớp người đó phụ trách ở ngày chưa có buổi. Em bận khi có buổi của lớp chính, ca thêm hoặc đăng ký học bù hiệu lực chồng giờ. Chặn cứng bằng mã lỗi `EDU_COACH_BUSY` và `EDU_STUDENT_BUSY`, kèm giờ vướng. Áp cho bốn đường nêu ở trên.
  - Quyền đọc không rộng ra: người xếp ở cơ sở A mà HLV bận ở cơ sở B chỉ nhận "đang có buổi khác lúc đó", không thấy tên lớp ở cơ sở B.
  - PR2, gợi ý: ô chọn người dạy thay chỉ liệt kê HLV rảnh đúng giờ buổi, hiện thêm "N HLV không hiện vì đang bận"; màn thêm học bù chỉ gợi ý buổi cùng cơ sở trong 14 ngày không chồng giờ của em. Không có đường vượt chặn.
  - Trùng **phòng** không làm: NocoEdu không có phòng học (phụ lục C).
- **Nơi sửa:** Hàm dùng chung trong server/edu (đọc eduBuoiHoc, eduBuoiHocGiaoVien, eduLopLich, eduCaThem, eduDangKyBuoi); các route nêu trên; ô chọn người dạy thay và màn học bù ở client
- **Phụ thuộc:** Không. Làm sau E-01 chỉ vì thứ tự đợt
- **Công tắc:** Không cần công tắc
- **Xong khi:** Test: dạy thay vào giờ đã có buổi bị từ chối; vào giờ liền kề (hết 17:00, bắt đầu 17:00) được; học bù đúng giờ lớp chính của em bị từ chối; HLV cơ sở khác không lộ tên lớp; danh sách gợi ý không có HLV bận; buổi đã hủy không tính là bận.

### Đợt 2: nghỉ và lịch lớp

#### E-03. Loại nghỉ thứ ba "có phép không bù" và lớp nghỉ chọn ngay bù hay không bù

- **Mức:** cốt lõi; 2 PR (3 nếu Thầy trả lời "có" ở câu 1); đụng tiền hoặc số buổi
- **Học từ:** EduManager mục 2 (ba loại nghỉ, lớp nghỉ chọn cách tính buổi) và điểm đáng học 2, 3; ý Y4
- **Vấn đề:** Điểm danh có 6 trạng thái, trong đó vắng chỉ có `vang_co_phep` (trừ 0, hoặc 1 nếu cơ sở đặt `truBuoiVangCoPhep`) và `vang_khong_phep` (trừ từ ngày cơ sở đặt). Không có trường hợp phụ huynh báo trước hợp lệ nhưng đã thỏa thuận không học bù, buổi vẫn mất. Hoãn hoặc hủy buổi (`/buoiHoc/hoanHuy`) đã có hai nhánh `hoan` và `huy`, nhưng `hoan` không bắt chọn: chọn hoãn xong không đặt buổi bù thì không ai biết còn nợ buổi bù.
- **Quy tắc:**
  - PR1, trạng thái `vang_co_phep_khong_bu`: nhãn "Vắng có phép, không bù". Trừ 1 buổi, bất kể `truBuoiVangCoPhep`; không ghép với học bù (học bù sau đó trừ 1 như thường, không "bù cho" buổi này). Tính là vắng ở mọi báo cáo, chuyên cần, điểm rủi ro, cổng phụ huynh; không cộng điểm thưởng. HLV hoặc quản lý cơ sở chọn trong sổ; báo nghỉ trước của V-09 vẫn điền `vang_co_phep`, người chấm đổi nếu đã thỏa thuận không bù. Bật theo cơ sở bằng một cột ngày bắt đầu như `truVangKhongPhepTuNgay` (trống là tắt, nút ẩn), để Thầy chọn ngày. Bảng đối chiếu `so-du.ts`, `balance.ts`, `phan-bo-goi.ts`, `so-diem-danh.ts`, `diem-thuong.ts`, sao lưu phải cùng đọc trạng thái mới.
  - PR2, lớp nghỉ chọn ngay: màn hoãn hoặc hủy bắt chọn một trong hai. **Có bù** (hoãn): phải đặt buổi bù ngay, hoặc chọn "bù sau" và ghi hạn; buổi hoãn chưa có buổi bù hiện thành danh sách ở trang chủ cơ sở cho tới khi có buổi bù hoặc đổi sang không bù. **Không bù** (hủy): như hiện nay, không trừ buổi của học viên.
  - **Nếu Thầy muốn "không bù (tính 1 buổi)" đúng nghĩa EduManager, tức trừ 1 buổi của mọi học viên trong lớp:** thêm PR3 riêng, chỉ Quản trị, có lý do, xem trước danh sách em bị trừ, ghi sổ buổi từng em kèm Idempotency-Key, hoàn lại được. Mặc định của kế hoạch là không trừ (câu 1), vì lớp nghỉ do CLB thì học viên không mất buổi.
- **Nơi sửa:** server/edu/so-du.ts (ATTENDANCE_STATUSES, ABSENT_STATUSES, quy tắc trừ), server/edu/balance.ts, server/edu/phan-bo-goi.ts, server/edu/so-diem-danh.ts, server/edu/diem-thuong.ts, cột ngày trên eduCoSo, server/routes/edu-buoi-nghi.ts, màn điểm danh và màn hoãn hủy, cổng phụ huynh (nhãn), test sao lưu và khôi phục
- **Phụ thuộc:** V-05, V-09 (đã gộp). PR3 phụ thuộc câu 1
- **Công tắc:** Ngày bật `vang_co_phep_khong_bu` của từng cơ sở để trống khi gộp; Thầy bảo mới đặt. PR2 không cần công tắc
- **Xong khi:** Test: vắng có phép không bù trừ đúng 1 buổi dù `truBuoiVangCoPhep` tắt; học bù sau đó trừ 1 như thường; ngày bật trống thì nút ẩn và máy chủ từ chối trạng thái; báo cáo chuyên cần và điểm rủi ro đếm là vắng; hoãn mà không đặt buổi bù hay "bù sau" bị từ chối; danh sách buổi hoãn chưa bù đúng; số buổi không đổi vì việc chọn hoãn hay hủy.

#### E-07. Nhật ký mốc đổi lịch và HLV chính của lớp

- **Mức:** nên có; 1 PR; không đụng tiền, số buổi
- **Học từ:** EduManager mục 3 (cập nhật lịch theo ngày hiệu lực, xóa kiểu ngăn xếp) và điểm đáng học 9; ý Y1, phần lớp
- **Vấn đề:** Phần "áp dụng từ ngày" cho buổi **đã có**: `/lop/dongBoBuoi` (V-07) đổi giờ hoặc HLV của các buổi tương lai từ một ngày chọn, bắt `tuNgay` không trước hôm nay, không đụng buổi đã điểm danh. Còn thiếu: `eduLop.hlvId` và `eduLopLich` chỉ giữ giá trị hiện tại, nên không biết "từ ngày nào lớp đổi từ ai sang ai", và mốc đặt nhầm không gỡ được. Có thể vẫn sửa thẳng `hlvId` của lớp bằng nút sửa lớp, vòng qua cả ngày hiệu lực.
- **Quy tắc:**
  - Mỗi lần lưu thay đổi lịch hoặc HLV chính ghi một dòng mốc: lớp, loại (lịch hoặc HLV), ngày áp dụng, giá trị trước và sau (id và giờ, không có chữ tự do), người, lúc. Ngày áp dụng bắt buộc chọn, không trước mốc mới nhất cùng loại của lớp đó.
  - Chỉ gỡ được mốc mới nhất của mỗi loại. Gỡ là đổi ngược qua chính đường `/lop/dongBoBuoi`, có xem trước, và chỉ khi các buổi từ ngày áp dụng chưa điểm danh; buổi đã điểm danh giữ nguyên (cùng quy tắc buổi còn trống của V-07).
  - Sửa trực tiếp `hlvId` hoặc lịch của lớp ngoài đường này bị chặn (`checkUpdate`), phải đi qua mốc.
  - **Lương và số liệu các tháng trước không tính lại.** Lương đọc `hlvId` của từng buổi chứ không đọc của lớp; test bắt buộc chứng minh: đổi HLV chính từ ngày D thì lương tháng khóa trước D giữ nguyên. Người triển khai rà trước xem báo cáo hay phạm vi HLV nào đọc `eduLop.hlvId` cho quá khứ, nếu có thì chuyển sang đọc buổi và ghi vào PR.
- **Nơi sửa:** Migration bảng mốc; server/routes/edu-dong-bo-buoi.ts; server/edu/sua-ban-ghi.ts (chặn sửa trực tiếp); client/pages/edu/dong-bo-buoi.tsx và lop-chi-tiet.tsx (lịch sử mốc); sao lưu
- **Phụ thuộc:** V-07 (đã gộp)
- **Công tắc:** Không cần công tắc
- **Xong khi:** Mỗi lần đổi ghi đúng một mốc; gỡ mốc cũ khi đã có mốc mới hơn bị từ chối; gỡ mốc mới nhất đưa buổi chưa điểm danh về như cũ; buổi đã điểm danh không đổi; sửa thẳng `hlvId` bị từ chối; lương tháng đã khóa không đổi sau khi đổi HLV chính.

### Đợt 3: lương

#### E-05. Mức thù lao có ngày hiệu lực

- **Mức:** cốt lõi; 2 PR; đụng tiền hoặc số buổi
- **Học từ:** EduManager mục 5 (lịch sử lương theo mốc, "mốc mới áp dụng từ ngày hiệu lực; các buổi và kỳ trước giữ mức cũ") và điểm đáng học 9; ý Y1, phần thù lao
- **Vấn đề:** `eduHoSoGv.thuLaoMotBuoi` và `thuLaoTroGiang` là một con số. Tháng đang mở được tính lại theo số hiện tại (`workOfMonth` đọc hồ sơ), chỉ tháng đã khóa mới đóng băng đơn giá vào `eduChamCong`. Đổi mức giữa tháng đổi tiền cả tháng, kể cả các buổi đã dạy ở mức cũ.
- **Quy tắc:**
  - PR1, mốc: bảng `eduThuLaoMoc` (HLV, vai trò chính hoặc trợ giảng, ngày áp dụng, số tiền, người ghi, lúc ghi). Mức của một buổi là mốc có ngày áp dụng lớn nhất không sau ngày buổi. Mốc đầu của mỗi người được lập từ mức đang lưu, ngày áp dụng 01/01/2027 (câu 5); `thuLaoMotBuoi` và `thuLaoTroGiang` giữ làm mức hiện hành, cập nhật theo mốc, để chỗ đọc cũ không vỡ. Khóa kỳ vẫn đóng băng đơn giá như nay.
  - PR2, màn hình: nhập mức mới bắt buộc chọn "áp dụng từ ngày"; ngày không trước mốc mới nhất và không nằm trong tháng đã khóa, nên không có cách tính lại tháng đã khóa. Hiện lịch sử mốc; chỉ gỡ mốc mới nhất và chỉ khi nó thuộc tháng chưa khóa. Sửa trực tiếp hai cột trong hồ sơ bị chặn, phải qua đường mốc. Dòng chấm công tay lấy mức hiệu lực vào ngày cuối của tháng đó; người triển khai ghi lựa chọn vào PR.
  - Chưa thêm mốc nào thì mọi con số y như cũ.
- **Nơi sửa:** Migration bảng mốc; server/edu/cham-cong.ts (`workOfMonth`, `liveLinesOf`, `linesToFreeze`); server/edu/kiem-khoa-ky.ts (kiểm "thiếu mức"); server/routes/edu-cham-cong.ts; server/routes/edu-ho-so-gv.ts và edu-giang-day.ts (đường ghi mức); server/edu/sua-ban-ghi.ts và permissions.ts (chặn ghi trực tiếp); client/pages/edu/ho-so-gv.tsx; sao lưu
- **Phụ thuộc:** V-02 (khóa kỳ, mở lại, đã gộp). Phải lên production trước 10/01/2027
- **Công tắc:** Không cần công tắc; chưa có mốc thì chạy như cũ
- **Xong khi:** Test: đổi mức từ ngày 16 thì buổi ngày 1 đến 15 vẫn ở mức cũ; mốc có ngày trong tháng đã khóa bị từ chối; gỡ mốc không phải mới nhất bị từ chối; lương tháng đã khóa giữ nguyên sau khi thêm mốc; tháng chưa có mốc nào cho đúng số cũ; chạy trên cả SQLite và Postgres; sao lưu và khôi phục mang đủ mốc.

#### E-06. Thù lao ba bậc: riêng buổi, riêng lớp, hồ sơ

- **Mức:** cốt lõi; 2 PR; đụng tiền hoặc số buổi
- **Học từ:** EduManager mục 5 (đơn giá áp dụng cho một buổi, công tắc `useClassPayRateForSubstitute`) và điểm đáng học 13; ý Y2
- **Vấn đề:** Chỉ có mức theo hồ sơ HLV (và mức trợ giảng). Lớp nâng cao trả cao hơn, hay một buổi trả đặc biệt, hiện phải sửa bằng dòng chấm công tay. Người dạy thay luôn ăn mức hồ sơ của mình (đúng cho `eduBuoiHoc.hlvId` hiện tại) và không có cách chọn mức của lớp.
- **Quy tắc:**
  - Thứ tự: **mức riêng của buổi > mức riêng của lớp > mức hồ sơ (mốc ở E-05)**. Rỗng là không đặt; số 0 là trả 0 (nhất quán với V-02).
  - PR1, mức riêng của lớp (HLV, lớp, số tiền, có ngày áp dụng như E-05, cùng cách gỡ mốc mới nhất) và mức riêng của buổi (một HLV một buổi, số tiền, lý do từ 5 ký tự, chỉ khi kỳ còn mở). Dòng công ghi thêm bậc đã dùng (`buoi`, `lop`, `hoSo`) để phiếu lương ở E-08 hiện được; đơn giá vẫn đóng băng vào `eduChamCong` khi khóa kỳ. Quyền như `edu.luong`: HLV không thấy tiền.
  - PR2, công tắc người dạy thay: cột trên lớp, mặc định tắt (người dạy thay ăn mức hồ sơ của chính họ, đúng như nay). Bật thì người dạy thay một buổi của lớp ăn mức riêng của lớp, nếu lớp có đặt cho họ hoặc cho vai trò chính. Hiện rõ ở màn lớp và ở dòng công.
- **Nơi sửa:** Migration bảng mức lớp, mức buổi, cột công tắc và cột bậc ở eduChamCong; server/edu/cham-cong.ts; server/routes/edu-cham-cong.ts; màn lớp chi tiết và màn Hồ sơ HLV; permissions.ts (bộ quyền lương); sao lưu; danh sách chặn MCP
- **Phụ thuộc:** E-05
- **Công tắc:** Công tắc người dạy thay TẮT mặc định cho từng lớp; Thầy bảo mới bật
- **Xong khi:** Test chạy cả ba bậc: có mức buổi thì dùng mức buổi; không có thì mức lớp; không có thì mức hồ sơ; mức 0 trả 0 chứ không rơi xuống bậc dưới; công tắc tắt thì người dạy thay ăn mức hồ sơ của mình; bật thì ăn mức lớp; đổi mức lớp từ ngày D không đổi tháng đã khóa; HLV không đọc được mức của người khác.

#### E-08. Phiếu lương ghi phép tính bằng chữ

- **Mức:** nên có; 1 PR; không đụng tiền, số buổi (chỉ hiển thị, không đổi số)
- **Học từ:** EduManager mục 5 (phiếu hiển thị từng dòng công thức) và điểm đáng học 14; ý Y7, phần đầu
- **Vấn đề:** HLV xem công tháng của mình (`/chamCong/cuaToi`, `/hoSoGv/chiTietBuoiDay`) nhưng chỉ thấy tổng và danh sách buổi, không thấy vì sao ra số đó, nên mỗi lần thắc mắc phải hỏi quản lý. Đã đọc mã: công suy từ buổi đã điểm danh nên mọi vế truy được từ dữ liệu buổi.
- **Quy tắc:**
  - Mỗi dòng công của một người ghi một câu: buổi theo lịch của các lớp họ phụ trách − buổi hoãn hoặc hủy − buổi giao người khác dạy + buổi dạy thay nhận được + buổi làm trợ giảng = số buổi tính công, rồi số buổi × mức = tiền, nêu bậc mức đã dùng (E-06). Vế nào bằng 0 thì bỏ. Vế nào không truy được từ dữ liệu (ví dụ buổi bị đổi người mà không còn biết người cũ) thì không viết, và không đoán.
  - Tổng của câu phải bằng số buổi tính công; test bắt buộc kiểm. Nếu không khớp thì không hiện câu, hiện cờ "cần kiểm" cho Quản trị.
  - Phiếu in (xem trước khi chuyển khoản) có số tiền bằng chữ, dùng lại `server/edu/doc-so-tien.ts`. HLV chỉ thấy phiếu của mình; quản lý cơ sở và Quản trị theo quyền hiện có.
  - **Chốt bổ sung:** không làm hạng mục riêng. Buổi phát sinh sau khi chốt được xử lý bằng hai đường đã có: mở lại kỳ (V-02, khi chưa chi ai hoặc đã hủy hết chi) và khoản thêm ở kỳ sau (V-24). Máy còn chặn chốt tháng chưa hết nên không có "buổi chưa kết thúc" như EduManager. Chờ Thầy xác nhận ở câu 3; nếu Thầy vẫn muốn một nút chốt bổ sung cho kỳ đã có người nhận tiền thì mở hạng mục mới.
- **Nơi sửa:** server/edu/cham-cong.ts (thêm bản phân tích từng vế), server/routes/edu-ho-so-gv.ts, edu-cham-cong.ts, màn Công của tôi và màn Kỳ lương, phiếu in, bản dịch vi/en/zh
- **Phụ thuộc:** E-06
- **Công tắc:** Không cần công tắc
- **Xong khi:** Câu phép tính khớp số buổi tính công trong test cho tháng có dạy thay, hoãn, trợ giảng; câu không khớp thì không hiện; tổng tiền trên phiếu bằng bảng lương cùng kỳ; HLV A không xem được phiếu HLV B.

#### E-09. Trả lương bằng VietQR vào tài khoản HLV

- **Mức:** nên có; 2 PR; đụng tiền hoặc số buổi
- **Học từ:** EduManager mục 5 (phiếu chi lương có VietQR theo tài khoản giáo viên, ghi nhận thanh toán tự sinh chi, hủy thì xóa chi) và điểm đáng học 16; ý Y7, phần sau
- **Vấn đề:** Phần sổ quỹ đã có: `/kyLuong/chi` ghi chứng từ chi lương trong cùng giao dịch, `/kyLuong/huyChi` hủy luôn chứng từ (V-02). Còn thiếu: kế toán phải tự gõ số tài khoản của từng HLV khi chuyển khoản, không có mã QR, và không có nơi lưu tài khoản (`eduHoSoGv` không giữ tài khoản ngân hàng theo thiết kế ban đầu).
- **Quy tắc:**
  - PR1, tài khoản nhận lương: bảng riêng `eduTaiKhoanGv` (HLV, mã ngân hàng, số tài khoản, tên chủ tài khoản in hoa không dấu), không đi qua API bản ghi chung, chỉ người có quyền quản lý lương đọc và ghi qua route riêng; giá trị không vào log hay nhật ký sửa (chỉ ghi "đã đổi"); vào sao lưu và danh sách chặn MCP; HLV không đọc được cả của chính mình qua API chung. **Đây là dữ liệu cá nhân của người lớn nên cần Thầy đồng ý ở câu 2 trước khi viết.**
  - PR2, mã QR: ở dòng chi lương của kỳ đã khóa và chưa chi, nút "Mã QR chuyển lương" dựng VietQR động bằng `vietQrUrl` của `server/edu/so-du.ts` (số tiền = số chi, nội dung "LUONG <tên viết tắt> <tháng>", bỏ dấu, tối đa 40 ký tự, không có tên trẻ). Bấm "Đã chuyển" mới gọi `/kyLuong/chi` (giữ Idempotency-Key và khóa quỹ như nay). Máy không tự nhận biết tiền đã chuyển; đối soát ngân hàng thuộc D1-08.
  - Thêm test hồi quy: hủy chi lương xóa chứng từ quỹ và cho chi lại, đây là điều Thầy mong ở EduManager và đã có sẵn.
- **Nơi sửa:** Migration bảng tài khoản; route mới `/hoSoGv/taiKhoan`; server/routes/edu-ky-luong.ts và client/pages/edu/ky-luong.tsx (nút QR); sao lưu; danh sách chặn MCP; permissions.ts
- **Phụ thuộc:** Câu 2 của Thầy; V-02. Không phụ thuộc E-05 đến E-08
- **Công tắc:** Không cần công tắc cho tài khoản; nút QR chỉ hiện khi HLV đã có tài khoản. Không gộp trong 29–31/12/2026
- **Xong khi:** HLV không đọc được tài khoản (kể cả của mình) qua API bản ghi; giá trị tài khoản không có trong log; mã QR đúng số tiền và nội dung; chưa có tài khoản thì không hiện nút; bấm Đã chuyển hai lần chỉ ra một chứng từ; hủy chi rồi chi lại được.

## 7. Việc của Thầy

| Việc                                                                                                                                                                                                                  | Hạn                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Duyệt kế hoạch này và trả lời năm câu bên dưới                                                                                                                                                                        | Trước khi bắt đầu E-03, E-05, E-09 |
| **Câu 1.** Lớp nghỉ chọn "không bù (tính 1 buổi)": có trừ 1 buổi của học viên không? Đề xuất: **không trừ**, giữ hủy buổi như nay (lớp nghỉ do CLB thì em không mất buổi); nếu Thầy muốn trừ thì thêm PR3 ở E-03      | Trước khi viết PR2 của E-03        |
| **Câu 2.** Có lưu số tài khoản ngân hàng của HLV trong NocoEdu không, và ai nhập? Đề xuất: **có**, bảng riêng ở E-09, chỉ Quản trị nhập và xem; nếu không thì bỏ E-09 PR1, PR2 chỉ dựng được mã QR khi kế toán gõ tay | Trước E-09                         |
| **Câu 3.** Bỏ "chốt bổ sung" vì đã có mở lại kỳ và khoản thêm kỳ sau? Đề xuất: **bỏ**, ghi vào phụ lục A; nếu có tình huống thật chưa xử lý được bằng hai đường đó thì Thầy báo để mở hạng mục                        | Trước E-08                         |
| **Câu 4.** Việc cần xử lý: ai tạo, ai thấy? Đề xuất: Quản trị và Quản lý cơ sở tạo và giao; HLV chỉ thấy việc giao cho mình và tạo cho chính mình; Quản lý cơ sở chỉ thấy cơ sở mình                                  | Trước E-01                         |
| **Câu 5.** Mốc đầu của mức thù lao: lấy mức đang có trong hồ sơ làm mốc "từ 01/01/2027", rồi mức chính thức Thầy gửi trước 10/01/2027 nhập thành mốc mới? Đề xuất: **đúng như vậy**                                   | Trước E-05                         |
| Bảng thưởng sĩ số, mức thù lao HLV và trợ giảng (đã hẹn ở kế hoạch 10/12), nhập sau khi E-05 lên production                                                                                                           | Trước 10/01/2027                   |
| Ngày bật "vắng có phép, không bù" cho từng cơ sở                                                                                                                                                                      | Khi E-03 PR1 gộp                   |
| Báo phụ huynh qua nhóm Zalo từng cơ sở khi bật loại nghỉ mới: ba loại nghỉ và cách tính buổi                                                                                                                          | Cùng lúc bật                       |

## 8. Để người triển khai tự quyết

Tên bảng, cột, route; bố cục màn hình; cách chia tệp và test; cách tính mức cho dòng chấm công tay (E-05); lời văn nhãn và thông báo; cách xếp danh sách gợi ý HLV rảnh (E-02). Ghi lựa chọn vào mô tả PR.

## Phụ lục A. NocoEdu đã có sẵn

Đọc từ `main` e2913d1. Các mục lấy từ ý Thầy chốt; mã V-xx là của kế hoạch 10/12.

- **Ý 5, điểm danh theo ngoại lệ: đã có đủ, bỏ khỏi danh sách làm.** V-05 làm nút "Có mặt các em còn lại" (không đè em đã chấm), buổi hôm nay điền sẵn có mặt, em học thử điền sẵn học thử, hiện số đã chấm x/y; màn Hôm nay của PR #142. Khác EduManager có chủ ý: buổi của ngày trước chưa lưu thì không điền sẵn ai (V-05), vì từ 01/01/2027 vắng không phép bị trừ buổi nên không để máy tự coi cả lớp có mặt.
- **Ý 1, áp dụng từ ngày cho buổi: đã có** (V-07 PR2, `/lop/dongBoBuoi` với `tuNgay`, xem trước, không đụng buổi đã điểm danh). Phần thiếu là nhật ký và gỡ mốc (E-07) và mức thù lao (E-05).
- **Ý 4, hoãn hoặc hủy buổi: đã có hai nhánh** `hoan` (có thể kèm buổi bù) và `huy` (không bù, không ai bị trừ), với lý do (L1, `/buoiHoc/hoanHuy`). Phần thiếu là bắt chọn bù hay không và loại vắng thứ ba (E-03).
- **Ý 4, học bù:** đăng ký học bù, báo nghỉ trước theo đúng buổi, em học bù cùng cơ sở thêm vào sổ (V-05, V-09, V-18).
- **Ý 7, kỳ lương:** khóa kỳ có kiểm trước, mở lại kỳ có lý do, chi lương từng người và hủy chi (V-02); chi lương ghi sổ quỹ với nguồn `chi_luong`, hủy chi hủy luôn chứng từ; khoản ngoài buổi dạy và ứng lương (V-24); danh sách công theo buổi (V-08). Nên **"sổ quỹ tự ghi khoản chi, hủy trả thì xóa khoản chi" đã có đủ**; "chốt bổ sung" thay bằng mở lại kỳ và khoản thêm (E-08, chờ câu 3).
- **Ý 7, VietQR:** `vietQrUrl` và biến `EDU_VIETQR_*` đã có cho phiếu thu của CLB; chưa có cho tài khoản HLV (E-09).
- **Ý 8, đối soát:** trang Đối soát có nhóm vượt gói buổi, nợ học phí, nợ sách; báo cáo "dữ liệu cần bổ sung" có gói giá 0. Chưa có ba cờ tiền của E-04.
- **Ý 3, ý 6:** chưa có (đã đọc mã: không đường nào kiểm trùng giờ; không có bảng việc tay).
- Đã có từ kế hoạch 10/12: bảo lưu, tái tục, tạo buổi tự động, phiếu thu đúng ngày, sổ điểm danh đúng người, ca cố định, điểm thưởng, đếm quỹ, tồn sách, cổng phụ huynh bốn số cuối và báo nghỉ, sĩ số tối đa, so hai cơ sở, việc nhạy cảm cho Quản trị.

## Phụ lục B. Để đợt sau

| Ý                                               | Nguồn EduManager                  | Ghi chú                                                                                                                                              |
| ----------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Duyệt đơn xin nghỉ của phụ huynh có hạn xử lý   | Mục 9 (đồng hồ hạn, ba nút Duyệt) | NocoEdu hiện ghi báo nghỉ thẳng, không có bước duyệt (V-09). Thêm duyệt nên làm sau khi cổng chạy thật vài tuần và biết có đơn nào cần từ chối không |
| Bảng tin trên cổng phụ huynh                    | Mục 9 (thông báo phụ huynh)       | Chờ cổng mở. Không có đẩy thông báo; xem phụ lục C                                                                                                   |
| Lương cho nhân viên không dạy (lễ tân, kế toán) | Mục 6                             | CLB chưa trả lương theo ngày công cho nhân viên không dạy trong phần mềm; xét lại khi có người                                                       |
| Báo cáo chuyên cần theo ngưỡng 10, 20, 30%      | Mục 8                             | Đã có vắng liên tiếp (V-11) và điểm rủi ro; thêm ngưỡng sau khi dùng thật vài tháng                                                                  |

## Phụ lục C. Không lấy

| Ý                                                                                                        | Nguồn                                 | Lý do                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mô hình lưu sự kiện (event sourcing)                                                                     | Mục 14                                | Đã loại ở các kế hoạch trước: NocoEdu là bảng quan hệ, mỗi thay đổi đi qua giao dịch và nhật ký; chuyển sang lưu sự kiện là viết lại cả hệ thống. Cần "lịch sử mốc" thì làm bằng bảng mốc (E-05, E-07). |
| Phòng học và cảnh báo trùng phòng                                                                        | Mục 3, 13                             | Đã loại ở kế hoạch 10/12: không có dấu hiệu thiếu phòng ở quy mô 7 đến 8 lớp. E-02 chỉ kiểm HLV và học viên.                                                                                            |
| QR gộp cho nhà nhiều con                                                                                 | Mục 7 (phiếu báo thu gộp nhiều khóa)  | Đã loại ở kế hoạch 10/12: chờ D1-08 và số nhà có hai con đang học. Thiết kế đang để một giao dịch ngân hàng ứng với một phiếu thu.                                                                      |
| Gửi tin hoặc đẩy thông báo thẳng cho phụ huynh                                                           | Mục 9 (thông báo, nhắc thu, nhận xét) | QĐ27: Zalo gửi tay; mẫu tin đã có (V-14). Không có đẩy thông báo cho phụ huynh.                                                                                                                         |
| Tìm HLV dạy thay theo lịch rảnh (đã loại 10/12)                                                          | DotB ý 10, EduSpace 7.2               | Kế hoạch 10/12 loại vì hai cơ sở học khác ngày. **Thầy chốt lại ngày 12/12/2026** nên đã vào E-02; dòng này ở kế hoạch 10/12 không còn hiệu lực.                                                        |
| Giảm giá và khuyến mãi                                                                                   | Mục 7 (giảm giá, phần trăm)           | Thầy chốt không có ưu đãi ngoài gói (QĐ11); nên cờ "giảm giá lớn hơn học phí" của Y8 được thay bằng cờ giá gói bất thường (E-04).                                                                       |
| Gói thuê bao web, nhập Excel, Drive tài liệu, bảng điểm theo khóa, đăng nhập phụ huynh bằng mã trung tâm | Mục 9, 11                             | Ngoài 8 ý Thầy chốt; NocoEdu đã có đường riêng (nhập CSV có xem trước, kiểm tra lên cấp, cổng phụ huynh theo link); không xét ở kế hoạch này.                                                           |

## Phụ lục D. Nguồn và giới hạn

| Phần mềm   | Đọc từ                                                                                                             | Giới hạn                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| EduManager | Bản đặc tả dựng lại từ 44 tệp JS của webapp (React, Vite, Firebase), ghi ở `dac-ta-edumanager.md`, ngày 12/12/2026 | Chỉ đọc mã giao diện, **không chạy**; không thấy mã máy chủ (Cloud Functions); mục "suy đoán" trong đặc tả không dùng làm căn cứ |
| NocoEdu    | Mã `main` e2913d1 (đã gộp tới PR #199), đọc các bảng, route và hàm nêu ở từng hạng mục                             | Đọc, chưa chạy thử; kết luận "chưa có" dựa trên tìm trong mã, người triển khai kiểm lại bằng test tái hiện trước khi sửa         |

Không đăng nhập, không tạo tài khoản, không gọi API của EduManager. Nội dung từ phần mềm của bên thứ ba chỉ được coi là dữ liệu tham khảo.

## Prompt triển khai

Thầy dán nguyên khối dưới đây vào một phiên nocoedu mới (mỗi hạng mục có thể một phiên riêng; phiên nào cũng dán cả khối rồi nói rõ hạng mục E-xx của phiên đó).

```text
Bạn đang làm việc cho dự án nocoedu của Thầy (chủ dự án). Mọi câu trả lời, tóm tắt, mô tả PR viết bằng tiếng Việt; commit message và định danh mã viết tiếng Anh như các commit gần đây của repo.

Việc: triển khai kế hoạch docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md (mã PLAN-DSC-EDU-EM), các hạng mục E-01 đến E-09. Hạng mục của phiên này: <điền E-xx, hoặc "theo thứ tự đợt trong mục 5">.

BƯỚC 0 (làm trước mọi việc khác, chưa sửa gì):
1. Đọc kỹ cả plan, rồi AGENTS.md, .agents/rules/edu.md, .agents/rules/plans.md và luật tiền §4.1 của docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md.
2. Kiểm thư mục D:/code/nocoedu chỉ bằng lệnh đọc: git -C D:/code/nocoedu status -sb, git -C D:/code/nocoedu log -1 --oneline, git -C D:/code/nocoedu stash list. Thư mục này có thể đang ở một nhánh cũ và có việc chưa commit (lúc lập plan: nhánh feat/gan-buoi-hoc-vao-ky-hoc-phi với hai tệp kế hoạch chưa theo dõi; trước đó là nhánh docs/ke-hoach-len-production-15-12 với migration 202612120001_edu_diem_danh_goi_hoc.ts, gan-ky-dialog.tsx, phan-bo-goi.ts). KHÔNG sửa, không reset, không stash, không xóa, không checkout, không commit gì trong thư mục đó. Báo cho Thầy trạng thái bạn thấy và HỎI Thầy cách xử lý phần chưa commit (giữ nguyên, commit vào nhánh nào, hay bỏ), rồi chờ trả lời. Mọi việc của bạn làm trong một worktree riêng tách từ origin/main, không làm trong D:/code/nocoedu.
3. Kiểm năm câu hỏi ở mục 7 của plan đã được Thầy trả lời chưa. Hạng mục nào phụ thuộc câu chưa trả lời (E-03 PR2 với câu 1; E-09 với câu 2; E-08 với câu 3; E-01 với câu 4; E-05 với câu 5) thì HỎI Thầy trước khi viết mã, đừng tự chọn.

CÁCH LÀM:
- Mỗi hạng mục (và mỗi PR trong hạng mục, theo "Quy tắc (chia PR)") là một PR nhỏ, tách từ origin/main mới nhất (git fetch rồi tạo nhánh từ origin/main). Tên nhánh theo repo: feat/e-05-moc-thu-lao, fix/..., docs/... Commit message tiếng Anh dạng feat(edu): <việc> (E-05), thân commit nói vì sao; kết thúc bằng dòng đồng tác giả theo quy định attribution của phiên bạn.
- Test viết trước và tái hiện được chỗ thiếu ở mục "Vấn đề" (các chỗ đó suy ra từ đọc mã, chưa chạy thử); không tái hiện được thì thu nhỏ hoặc bỏ phần đó và ghi vào mô tả PR. Test nằm trong tests/, chạy từng tệp (pnpm exec vitest run tests/server/<tệp>.test.ts), và chạy cả SQLite lẫn Postgres khi có migration. Chỉ chạy kiểm tra trong phạm vi tệp và gói bị đổi, không chạy cả workspace.
- Số migration và BACKUP_VERSION lấy lúc gộp (phiên khác vẫn đang gộp); trước khi gộp, cập nhật nhánh theo main mới nhất rồi chạy lại test liên quan.
- Mở PR bằng gh, mô tả tiếng Việt: mục đích, chia thế nào, "Xong khi" của hạng mục đã đạt chưa, cái gì chưa kiểm được, công tắc nào đang tắt. Cuối thân PR ghi dòng attribution theo quy định của phiên bạn.
- Chờ CI check và postgres xanh rồi mới gộp (gộp bằng merge commit như các PR trước), gộp tuần tự từng PR, không gộp song song hai PR đụng cùng bảng hoặc cùng migration.
- Theo thứ tự đợt ở mục 5: E-04, E-01, E-02; rồi E-03, E-07; rồi E-05, E-06, E-08, E-09. E-06 sau E-05, E-08 sau E-06.

DỪNG VÀ HỎI THẦY:
- Trước khi GỘP bất kỳ PR nào của E-03, E-05, E-06, E-09 (đụng tiền, lương hoặc số buổi): báo link PR, kết quả test, và chờ Thầy nói gộp.
- Không gộp PR nào đụng sổ quỹ, kỳ lương hoặc số dư buổi từ 29/12 đến hết 31/12/2026.
- Mọi công tắc ghi "TẮT khi gộp" giữ tắt; chỉ bật khi Thầy bảo.
- Việc có thể ảnh hưởng lượt nhập Lark cuối (31/12), hoặc cần sửa server/edu/lark/*: dừng và hỏi, không tự sửa.
- Gặp xung đột với PR đang mở của phiên khác (ví dụ PR #200): để PR của phiên khác gộp trước rồi rebase phần của bạn.

QUY TẮC DỮ LIỆU: Không lưu ảnh, trường học, địa chỉ của trẻ; log chỉ có id và mã; HLV không thấy tiền; tài khoản ngân hàng HLV (E-09) không vào log, API bản ghi chung hay MCP; bảng mới có dữ liệu nhạy cảm vào sao lưu và danh sách chặn MCP trong cùng PR; chữ hiển thị đủ vi, en, zh; không thư viện copyleft; không đổi bất kỳ con số nào của tháng lương đã khóa; không gửi tin hay đẩy thông báo cho phụ huynh.

KẾT THÚC mỗi PR: báo Thầy bằng tiếng Việt ngắn: link PR, hạng mục và PR thứ mấy, test nào đã chạy (phạm vi), cái gì chưa kiểm được, bước kế tiếp.
```
