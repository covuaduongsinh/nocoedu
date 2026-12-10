# Kế hoạch học từ Seny, DotB, EasyEdu, EduSpace đưa vào NocoEdu

Mã: PLAN-DSC-EDU-4PM. Ngày lập: 10/12/2026. Trạng thái: Thầy đã duyệt ngày 11/12/2026.

## 1. Mục đích và phạm vi

Lấy những điểm hay mà NocoEdu chưa có và CLB cần, để dùng thật và so sánh trước khi chốt một nền tảng (cuối tháng 3/2027). Không chuyển dữ liệu, không chép mã, giao diện hay văn bản của bốn phần mềm.

Kế hoạch gồm **25 hạng mục, ước lượng 41 PR**, theo hướng vá chỗ sai trước rồi thêm tính năng. Nó nối tiếp `2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md` (gọi là "kế hoạch cũ"); các mã D4-xx, D1-xx là của kế hoạch cũ và không làm lại ở đây.

**Không được thành:** thêm việc nhập liệu mà máy tự suy được; tự gửi tin cho phụ huynh; trừ buổi hay tiền sai; lộ dữ liệu của trẻ.

## 2. Các hướng đã xem

- **Hướng 1: Vá chỗ rò trước, thêm sau, làm liền một mạch** (khoảng 33 PR khi chưa tính mục theo câu trả lời). Được: Số buổi và tiền đúng trước khi phụ huynh và Thầy dựa vào; ưu tiên đúng phần cần cho kỳ lương thử tháng 1; tới cuối tháng 3/2027 có nhiều thứ dùng thật để so nền tảng. Mất: Nhiều PR nhất, phải gộp tuần tự và đi cùng phiên khác; phụ huynh thấy cái mới muộn hơn hướng 3; phí công nhiều hơn nếu cuối cùng không chọn nocoedu.
- **Hướng 2: Chỉ sửa lỗi và an toàn rồi dừng, chờ chốt nền tảng** (khoảng 13 PR khi chưa tính mục theo câu trả lời). Được: Nhanh, ít rủi ro, ít phí công nếu chọn nền tảng khác. Mất: Vẫn bấm tạo buổi tay, tái tục vẫn chìm, khách vẫn rơi; chưa có báo nghỉ nên chưa nên bật trừ vắng không phép; đến tháng 3 thiếu cái để so.
- **Hướng 3: Phụ huynh và giữ chân trước** (khoảng 20 PR khi chưa tính mục theo câu trả lời). Được: Có thể thấy kết quả sớm ở tỷ lệ đóng tiếp và phản hồi phụ huynh. Mất: Tiền sách và phiếu lọt vẫn làm quỹ lệch; quên tạo buổi vẫn làm sai công và sai cả tín hiệu chăm sóc.

**Dùng hướng 1.** Thầy không nêu số hướng, nhưng phần trả lời gồm các mục chỉ hướng 1 có (tự tạo buổi, tin sáng thứ Hai, điểm thưởng), nên kế hoạch lập theo hướng này.

## 3. Quyết định của Thầy (10/12/2026)

| Mã  | Nội dung                              | Quyết định                                                                                                                                       |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q1  | Bảo lưu quá hạn mà chưa báo phụ huynh | Không còn phải quyết gấp: PR #132 đã chạy trên production từ 11/12 và lúc đếm (10/12) chưa có bảo lưu nào. Làm V-13 trước khi có bảo lưu tới hạn |
| Q2  | Ca học                                | Mỗi em một hoặc nhiều ca cố định theo lịch định kỳ; thêm bớt thì phụ huynh báo trước. Làm V-06                                                   |
| Q3  | Lịch, HLV chính, sĩ số                | Linh hoạt, có thể thay đổi. Bật tự tạo buổi sau 01/01/2027                                                                                       |
| Q4  | Thông tin Thầy gửi                    | Bảng thưởng sĩ số, mức thù lao, tiêu đề cột sao kê: trước 10/01/2027. Số dư quỹ: chốt cuối ngày 31/12/2026                                       |
| Q5  | Hạn báo nghỉ có phép                  | Trước giờ học 2 giờ                                                                                                                              |
| Q6  | Trừ buổi vắng không phép              | Từ 01/01/2027, mọi cơ sở                                                                                                                         |
| Q7  | Mốc hỏi tái tục                       | Mọi gói: còn 2 buổi                                                                                                                              |
| Q8  | Nhận xét định kỳ                      | Mỗi tháng một lần. Làm V-17                                                                                                                      |
| Q9  | Dạy ở trường học                      | Chưa dạy. Bỏ V-25                                                                                                                                |
| Q10 | Dẫn giải, trọng tài, ứng lương        | Có cả ba. Làm V-24 (đưa vào bảng lương là lựa chọn của người lập kế hoạch, vì ứng lương phải trừ lại)                                            |
| Q11 | Nhóm Zalo phụ huynh                   | Lập theo cơ sở                                                                                                                                   |
| Q12 | Tin nhắc nội bộ                       | Bật tin 21:00 cho HLV và tin sáng thứ Hai cho Thầy                                                                                               |
| Q13 | Phần tiến bộ trên cổng                | Chưa hiện ở lần mở đầu                                                                                                                           |
| Q14 | Tồn sách                              | Để riêng từng cơ sở, có người ghi nhập xuất. Làm V-23                                                                                            |
| Q15 | Điểm thưởng đổi quà                   | Làm ngay. Làm V-26                                                                                                                               |

Q2 thay quyết định số 20 của kế hoạch cũ. Các quyết định khác của kế hoạch cũ giữ nguyên.

## 4. Luật chạy

1. Theo `AGENTS.md`, `.agents/rules/edu.md` và luật tiền §4.1 của kế hoạch cũ. Mỗi PR nhỏ, từ `main` mới nhất, gộp tuần tự khi CI `check` và `postgres` xanh. Số migration và `BACKUP_VERSION` lấy lúc gộp.
2. Các lỗi nêu ở "Vấn đề" suy ra từ đọc mã `main` 1555776 và PR mở ngày 10/12, **chưa chạy thử**. Viết test tái hiện trước; không tái hiện được thì thu nhỏ hoặc bỏ phần đó và ghi vào PR.
3. Không sửa `server/edu/lark/*`. Việc có thể ảnh hưởng lượt nhập Lark cuối (31/12) thì dừng và hỏi.
4. Không lưu ảnh, trường học, địa chỉ của trẻ; log chỉ có id và mã. HLV không thấy tiền. Đủ vi, en, zh. Không thư viện copyleft.
5. Thầy đã cho bật: tin 21:00, tin sáng thứ Hai, tự tạo buổi (từ 02/01/2027), trừ vắng không phép (từ 01/01/2027). Công tắc khác phải hỏi.
6. Phần đang làm ở phiên khác (PR mở, giai đoạn 5) được ưu tiên; gộp xong mới rebase phần chạm vào.

## 5. Thứ tự

| Đợt                                | Hạng mục theo thứ tự                                                | PR  |
| ---------------------------------- | ------------------------------------------------------------------- | --- |
| Đợt 1: phải xong trước 01/01/2027  | V-13 → V-01 → V-16 → V-05 → V-09 → V-06 → V-03 → V-04 → V-26 → V-07 | 15  |
| Đợt 2: lương, chăm sóc, tuyển sinh | V-02 → V-10 → V-12 → V-15 → V-11 → V-14 → V-17                      | 13  |
| Đợt 3: màn HLV, điều hành, cổng    | V-08 → V-22 → V-24 → V-19 → V-20 → V-21 → V-23 → V-18               | 13  |

- **Đường găng:** V-05 → V-09 phải chạy trên production trước 01/01/2027, vì từ ngày đó vắng không phép bị trừ buổi. Nếu tới 29/12 chưa xong thì báo Thầy ngay để chọn: lùi ngày trừ, hoặc HLV tự chấm có phép theo tin Zalo.
- V-02: PR1 và PR2 xong trước khi khóa kỳ lương tháng 1 (đầu tháng 2/2027), PR3 ngay sau.
- V-18: phần 4 số cuối điện thoại kéo lên làm cùng D4-01, trước khi bật cổng.
- V-16 làm ngay sau PR #145; V-05 ngay sau PR #142.

## 6. Hạng mục

### Đợt 1: phải xong trước 01/01/2027

#### V-13. Bảo lưu: có việc gọi từng em trước khi mất buổi

- **Mức:** cốt lõi; 1 PR; không đụng tiền, số buổi
- **Học từ:** Seny ý 20; DotB ý 4; EduSpace ý 3 (bảo lưu có ngày hẹn quay lại); QĐ17
- **Vấn đề:** Trang chủ đã đếm số em sắp hết bảo lưu trong 14 ngày, nhưng không có việc gọi từng em và không biết ai đã báo phụ huynh. Hàng đợi chăm sóc không đọc em tạm nghỉ. PR #132 (đã chạy trên production) mỗi đêm đưa số buổi của em quá hạn về 0; ngày 10/12 chưa có bảo lưu nào nên chưa em nào bị ảnh hưởng.
- **Quy tắc:**
  - Hiện việc gọi khi còn 14 ngày, mở lại khi còn 7 ngày. 'Đã báo' chỉ tính khi kết quả là liên lạc được hoặc từ chối; tin đã nhắn chỉ tính khi phụ huynh trả lời và nhân viên ghi nhận; gọi không nghe, hẹn lại không tính. Phần đọc kết quả liên lạc làm ngay trong mục này, V-10 dùng lại. Còn 3 ngày mà chưa báo thì nhắc Quản trị. Em đã quá hạn mà chưa xử lý hiện thành một danh sách riêng để gọi trước. Có ngày hẹn quay lại tùy chọn, quá hẹn thì hiện việc. Giữ nguyên QĐ17: không tự nới hạn, không đổi số buổi.
- **Nơi sửa:** server/edu/cham-soc-queue.ts và route của nó (đọc thêm em tam_nghi có bảo lưu và ketQua), hồ sơ bảo lưu, cột ngày hẹn quay lại, edu-reminders.ts
- **Phụ thuộc:** Không chờ V-10. Phải lên production trước khi có bảo lưu đầu tiên tới hạn
- **Công tắc:** Việc trong hàng đợi không cần công tắc. Lịch của PR #132 giữ nguyên; nếu có bảo lưu sắp tới hạn mà mục này chưa xong thì báo Thầy
- **Xong khi:** Em còn 14 ngày hiện trong hàng đợi; gọi không ai nghe thì hôm sau vẫn còn việc; gửi tin chưa có trả lời không tính là đã báo; liên lạc được thì ẩn tới mốc 7 ngày; còn 3 ngày chưa báo thì Quản trị nhận nhắc; số buổi không đổi vì mục này.

#### V-01. Chứng từ quỹ tự sinh chỉ hủy từ nơi gốc, phiếu chi ghi rõ cơ sở chịu chi

- **Mức:** cốt lõi; 1 PR; đụng tiền hoặc số buổi
- **Học từ:** Phát hiện khi đối chiếu phiếu thu hai lớp của EasyEdu (ý 6) và lợi nhuận theo cơ sở của Seny (mục 7.4)
- **Vấn đề:** Đường hủy chứng từ quỹ không kiểm nguồn, nên hủy được dòng do phiếu thu hoặc chi lương sinh ra trong khi phiếu gốc vẫn còn: quỹ lệch với học phí. Phần nhập bù cũng không lọc phiếu thu đã hủy. Khoản chi từ quỹ chung không biết tính cho cơ sở nào.
- **Quy tắc:**
  - Từ chối hủy khi chứng từ có nguồn tự sinh và chỉ đúng chỗ phải hủy; nguồn null hoặc rỗng là nhập tay, vẫn hủy như cũ. Nhập bù chỉ lấy phiếu thu còn hiệu lực. Thêm cột cơ sở chịu chi riêng, không dùng coSoId vì cột đó quyết định ai được xem. Quỹ cơ sở tự điền; quỹ chung bắt chọn một cơ sở hoặc Chung CLB. Có trong CSV.
- **Nơi sửa:** Route /soQuy/huy và /soQuy/ghi, paymentsWithoutReceipt trong server/edu/so-quy.ts, một migration thêm coSoChiuChiId, form sổ quỹ, xuất CSV, test sao lưu
- **Phụ thuộc:** Không. Nên xong trước 01/01/2027. Trước khi V-02 có đường hủy chi, chứng từ lương chỉ báo là chưa hủy được
- **Công tắc:** Không cần công tắc
- **Xong khi:** Test SQLite và Postgres: hủy chứng từ từ phiếu thu bị từ chối kèm chỉ dẫn; chứng từ nhập tay vẫn hủy được; nhập bù bỏ qua phiếu đã hủy; phiếu chi từ quỹ chung thiếu cơ sở chịu chi bị từ chối.

#### V-16. Sửa câu nhận xét gợi ý sai sự thật

- **Mức:** cốt lõi; 1 PR; không đụng tiền, số buổi
- **Học từ:** Phát hiện khi đối chiếu EasyEdu ý 9; QĐ24
- **Vấn đề:** Phần gợi ý viết con cần tập trung hơn khi không có điểm ý thức, khen kiến thức khi không có ghi chú, chê bài tập khi không có buổi nào. Nhãn ghi AI trong khi QĐ24 không dùng AI soạn nhận xét.
- **Quy tắc:**
  - Thiếu dữ liệu thì bỏ câu, không có gì thì để trống. Không viết điểm ý thức, không chép nguyên nhận xét buổi. Đổi nhãn thành Điền từ dữ liệu buổi học. Tải đủ danh sách thay vì dừng ở 100.
- **Nơi sửa:** Route /nhanXet/aiGoiY, màn nhận xét định kỳ, bản dịch vi/en/zh
- **Phụ thuộc:** Ngay sau PR #145 (D4-02), trước khi dùng phát hành nhận xét
- **Công tắc:** Không cần công tắc
- **Xong khi:** Test em không có dữ liệu trả về rỗng; mỗi câu sinh ra đều truy được về một dữ kiện; không còn chữ AI ở màn này.

#### V-05. Sổ điểm danh đúng người

- **Mức:** cốt lõi; 2 PR; đụng tiền hoặc số buổi
- **Học từ:** EasyEdu ý 7 (điểm danh tất cả không đè, số x/y); Seny ý 18 (ghép buổi lẻ)
- **Vấn đề:** Sổ lấy danh sách em đang ở lớp hôm nay và mặc định có mặt, lưu gửi cả danh sách. Mở lại buổi cũ rồi lưu có thể trừ buổi em mới vào lớp; em đã chuyển lớp thì biến mất khỏi sổ cũ. Nút có mặt tất cả đè cả em đã chấm vắng. HLV không thêm được em lớp khác đến học bù.
- **Quy tắc:**
  - PR1: nút đổi thành Có mặt các em còn lại, không đè; buổi đã lưu thì em không có dòng là chưa chấm và không gửi; buổi của ngày trước chưa lưu thì không điền sẵn ai; buổi hôm nay vẫn điền sẵn có mặt, em học thử vẫn mặc định học thử; hiện số đã chấm x/y; tăng phiên bản bản nháp.
  - PR2: máy chủ trả một danh sách chung cho hai màn gồm em của lớp, em học thử, em đã có dòng dù đã chuyển lớp hoặc nghỉ, em được thêm. Nút Thêm em cùng cơ sở chỉ trả tên và cấp, không mở rộng quyền đọc hồ sơ. Em đang bảo lưu trên sổ cũ chỉ đọc. Một bảng đăng ký theo buổi dùng chung cho học bù, đổi ca, báo nghỉ, khóa theo em, lớp, ngày, giờ. Không thêm cột ngày vào lớp.
- **Nơi sửa:** useRoster, register.tsx và server/edu/luu-buoi.ts (PR #142), màn điểm danh cũ, route danh sách mới, bảng eduDangKyBuoi (sao lưu, danh sách chặn MCP)
- **Phụ thuộc:** PR #142
- **Công tắc:** Không cần công tắc
- **Xong khi:** Test: lưu lại buổi cũ không đổi số buổi của em vào lớp sau; em đã chuyển lớp vẫn hiện trên sổ cũ; HLV thêm em học bù cùng cơ sở và lưu được mà không đọc được hồ sơ em đó; em cơ sở khác bị từ chối.

#### V-09. Báo nghỉ trước theo đúng buổi

- **Mức:** cốt lõi; 1 PR; đụng tiền hoặc số buổi
- **Học từ:** EasyEdu ý 8 (xin nghỉ chọn đúng buổi)
- **Vấn đề:** Phụ huynh báo nghỉ qua Zalo nhưng HLV không thấy lúc điểm danh. Khi bật trừ buổi vắng không phép, phân biệt có phép hay không phép sẽ thành chuyện tiền.
- **Quy tắc:**
  - Nhân viên ghi từ tin Zalo, kể cả khi buổi chưa được tạo. Báo đúng hạn thì sổ điền sẵn vắng có phép. Báo muộn thì em để 'chưa chấm' kèm nhãn báo muộn, kể cả ở buổi hôm nay vốn điền sẵn có mặt; nút Có mặt các em còn lại bỏ qua em đó, và HLV phải tự chọn một trạng thái cho em rồi mới lưu được sổ. HLV sửa được mọi giá trị điền sẵn. Không có bước duyệt. Rút được tới khi buổi đã điểm danh. Hạn là 2 giờ trước giờ học (Thầy đã chốt), là một hằng số dùng chung với cổng phụ huynh. Trừ buổi vắng không phép dùng cấu hình sẵn có eduCoSo.truVangKhongPhepTuNgay = 2027-01-01 cho mọi cơ sở; không dùng biến môi trường, không trừ lùi buổi trước ngày đó.
- **Nơi sửa:** Bảng eduDangKyBuoi của V-05, hồ sơ học viên, sổ điểm danh hai màn, kiểm tra khi lưu ở máy chủ
- **Phụ thuộc:** V-05. Phải lên production trước 01/01/2027
- **Công tắc:** Không cần công tắc
- **Xong khi:** Báo đúng hạn hiện vắng có phép; báo muộn hiện chưa chấm, bấm Có mặt các em còn lại vẫn chưa chấm, lưu khi chưa chọn bị nhắc và không trừ buổi; em vẫn đến thì HLV chấm có mặt bình thường; báo cho buổi chưa tạo vẫn khớp khi buổi được tạo. Vắng không phép ngày 31/12/2026 không trừ, ngày 01/01/2027 trừ 1; vắng có phép không trừ.

#### V-06. Em học nhiều ca cố định mỗi tuần

- **Mức:** cốt lõi; 2 PR; đụng tiền hoặc số buổi
- **Học từ:** Phát hiện khi đối chiếu dữ liệu đăng ký ca cũ; liên quan D1-10 và QĐ20
- **Vấn đề:** Bảng ca cũ ở Kim Liên có khoảng 39 lượt đăng ký trên khoảng 28 em, còn nocoedu chỉ giữ một lớp, là lớp của buổi gần nhất. Em có thể thiếu trên sổ của ca kia, và ngày dự kiến hết buổi có thể sai.
- **Quy tắc:**
  - Thêm bảng ca cố định ngoài lớp chính: em, ca lịch của lớp, từ ngày, đến ngày (trống là còn học), ghi chú phụ huynh báo, người ghi. Thêm hoặc bớt ca luôn có ngày hiệu lực từ hôm nay trở đi; bớt ca là đặt ngày kết thúc, không xóa dòng. Sổ điểm danh, phạm vi của HLV, ngày dự kiến hết buổi, sĩ số và báo nghỉ cùng đọc một hàm "em thuộc ca này vào ngày này". Số buổi vẫn là một số dư chung. Mỗi ca thuộc cơ sở của em. Thay quyết định cũ số 20 (không có em học hai lớp).
- **Nơi sửa:** Bảng mới, một hàm dùng chung, record-access của HLV, dự báo hết buổi, danh sách của V-05, hồ sơ học viên; không sửa server/edu/lark/\*
- **Phụ thuộc:** V-05
- **Công tắc:** Không cần công tắc; chưa khai ca thêm thì chạy như cũ
- **Xong khi:** Em học hai ca hiện trên cả hai sổ, mỗi buổi trừ đúng một lần, ngày dự kiến hết tính theo hai buổi mỗi tuần; em một ca không đổi gì.

#### V-03. Phiếu thu đúng ngày nhận tiền, không ghi đôi, không lọt khỏi quỹ mà không ai biết

- **Mức:** cốt lõi; 2 PR; đụng tiền hoặc số buổi
- **Học từ:** DotB ý 9 (giới hạn ngày phiếu thu)
- **Vấn đề:** Ghi nhận thanh toán và thu đợt không có khóa chống trùng, bấm lại khi mạng chậm có thể ra hai phiếu. Tháng quỹ đã khóa hoặc chưa có quỹ phù hợp thì phiếu vẫn lưu nhưng không vào quỹ, không ai được báo. Màn thu luôn gửi ngày hôm nay và điền sẵn cả giá gói dù đã đóng một phần.
- **Quy tắc:**
  - PR1: khóa chống trùng cho ghi nhận và thu đợt; điền sẵn số còn nợ. Ba nhánh vào quỹ, áp cho cả xác nhận đề nghị thu: (a) ngày nhận tiền trước 01/01/2027 thì lưu như nay, không cần quỹ; (b) tháng quỹ đã khóa thì từ chối cả phiếu, không để lại dòng nào; (c) chưa có quỹ phù hợp thì vẫn lưu, trả cờ 'chưa vào quỹ' để màn hình báo ngay, và trang chủ hiện số phiếu đang chờ nhập bù cho Quản trị, Kế toán.
  - PR2: ô ngày nhận tiền, cấm ngày tương lai, lùi tối đa 7 ngày; Quản trị lùi không giới hạn trong tháng còn mở; hiện số buổi đang nợ khi bán gói. Không áp cho nhập Lark và khôi phục.
- **Nơi sửa:** server/routes/edu-hoc-phi.ts (/thanhToan/ghiNhan, /thanhToan/thuDot), server/routes/edu-de-nghi-thu.ts (xác nhận đã thu), recordPaymentReceipt trong so-quy.ts (trả rõ lý do không vào quỹ), server/edu/ban-goi.ts, hộp thu tiền, trang chủ; sửa quy tắc ngày ở .agents/rules/edu.md nếu chạm
- **Phụ thuộc:** V-01; PR #137, #142
- **Công tắc:** Không cần công tắc
- **Xong khi:** Gửi hai lần cùng khóa chỉ ra một phiếu, một chứng từ và một lần cộng buổi; phiếu ngày 31/12/2026 vẫn thu được; thu vào tháng khóa không để lại dòng nào ở cả ba đường thu; chưa có quỹ thì phiếu lưu, màn hình báo, số chờ nhập bù tăng một; phiếu lùi 2 ngày vào quỹ đúng ngày.

#### V-04. Tiền sách thu một lần là vào quỹ

- **Mức:** cốt lõi; 1 PR; đụng tiền hoặc số buổi
- **Học từ:** Seny mục 8; QĐ10 và U1
- **Vấn đề:** Ghi nộp sách chỉ thêm dòng vào bảng nộp sách, tiền không vào quỹ. Đường thu theo đợt đã tách đúng tiền sách nhưng ô chia đợt đang tắt sẵn, chỉ gói 40 bị ép dùng.
- **Quy tắc:**
  - Gói chuẩn có tiền sách mặc định đi đường thu theo đợt. Gói 10 và 20 đóng đủ là một đợt duy nhất; gói 40 giữ luật đợt đầu đúng 3.000.000đ. Nộp sách riêng chỉ dành cho sách mua thêm và gói cũ: có hình thức thu, khóa chống trùng, số phiếu tiền tố riêng, sinh chứng từ quỹ theo ba nhánh của V-03, hủy chỉ Quản trị. Dòng cũ không sinh chứng từ ngược.
- **Nơi sửa:** server/routes/edu-phat-sach.ts (/nopSach/ghi và đường hủy), form bán gói, server/edu/thu-dot.ts và ban-goi.ts dùng lại, so-quy.ts thêm nguồn nop_sach, migration thêm cột cho eduNopSach
- **Phụ thuộc:** V-01, V-03
- **Công tắc:** Không cần công tắc
- **Xong khi:** Bán gói 20 đóng đủ một lần: quỹ nhận đủ học phí và sách, cộng đủ buổi, hồ sơ ghi đã nộp sách; mua thêm sách tạo đúng một chứng từ; không thu trùng tiền sách của cùng gói.

#### V-26. Điểm thưởng đổi quà

- **Mức:** cốt lõi; 2 PR; không đụng tiền, số buổi
- **Học từ:** DotB ý 25; EasyEdu ý 20; EduSpace ý 15. Quy tắc cộng và đổi là thiết kế riêng vì nguồn không nêu đủ
- **Vấn đề:** Thầy yêu cầu làm ngay. nocoedu chưa có sổ điểm, danh mục quà hay chỗ đổi quà.
- **Quy tắc:**
  - PR1, sổ điểm: chỉ thêm dòng, sửa sai bằng dòng đảo có lý do; số điểm là tổng sổ, không lưu riêng. Mức khởi đầu (đề xuất, Quản trị sửa được, chỉ áp cho lần cộng sau): có mặt hoặc học bù +1; làm bài về nhà +1; HLV khen trong buổi +1 đến +3, chọn lý do (tiến bộ, tinh thần đẹp, giúp bạn), tối đa 3 điểm mỗi em mỗi buổi; tham gia giải hoặc sự kiện +5 do quản lý cơ sở ghi. Học thử, buổi tặng, vắng: 0. Không trừ điểm để phạt. Mỗi dòng điểm danh sinh tối đa một lần cho mỗi loại; sửa điểm danh thì tự thêm dòng đảo. Tính từ ngày bật, không cộng lùi. Điểm không hết hạn, giữ nguyên khi bảo lưu.
  - PR2, đổi quà: danh mục quà theo cơ sở gồm tên, số điểm, số còn lại, đang dùng hay ngưng. Quản lý cơ sở đổi cho em: khóa theo em và quà, đủ điểm và còn quà mới cho, có Idempotency-Key, trừ điểm và trừ quà trong một giao dịch. Hủy đổi có lý do thì trả cả hai. Chụp lại tên quà và số điểm lúc đổi. Sửa điểm danh làm điểm xuống âm thì cho phép âm, nhưng không đổi quà được tới khi dương. Điểm không đổi ra tiền, học phí hay buổi học, không chuyển cho em khác. Tiền mua quà ghi sổ quỹ như khoản chi thường. Không làm bảng xếp hạng. Cổng phụ huynh chưa hiện điểm ở lần mở đầu.
- **Nơi sửa:** Bảng mới: sổ điểm, mức điểm, quà, lượt đổi quà (sao lưu, chặn MCP, quyền); gọi từ đường lưu điểm danh chung; tab Điểm thưởng ở hồ sơ học viên; trang danh mục quà; ô khen trên màn HLV
- **Phụ thuộc:** V-05 và PR #142 (một đường lưu điểm danh)
- **Công tắc:** Tắt khi gộp; bật khi Thầy gửi danh mục quà và đồng ý mức điểm
- **Xong khi:** Lưu lại điểm danh hai lần không cộng đôi; đổi có mặt thành vắng thì điểm về đúng; hai người cùng đổi món quà cuối chỉ một người được; hủy đổi trả đủ điểm và quà; số buổi học và sổ quỹ không đổi vì điểm thưởng; HLV cơ sở khác không ghi được.

#### V-07. Tự tạo buổi học mỗi đêm, đồng bộ khi đổi lịch hoặc HLV

- **Mức:** cốt lõi; 2 PR; đụng tiền hoặc số buổi
- **Học từ:** DotB mục 3.3 (tạo lớp sinh lịch)
- **Vấn đề:** Buổi học phải bấm tạo tay từng lớp. Quên bấm thì HLV không có buổi để điểm danh, kéo theo sai công và buổi. Đổi HLV hoặc giờ học thì các buổi đã tạo vẫn giữ thông tin cũ.
- **Quy tắc:**
  - PR1: mỗi đêm tạo cho 14 ngày tới, chỉ từ 01/01/2027, dùng chung hàm với nút tay. Không tạo lại buổi đã hoãn hoặc hủy. Vẫn tạo cả ngày nghỉ, để quy tắc ngày nghỉ hiện có xử lý. Ghi nguồn tạo.
  - PR2: đổi lịch hoặc HLV chỉ sửa buổi tương lai do máy tạo, còn HLV cũ và còn trống. Còn trống nghĩa là không có điểm danh, nội dung buổi, kỹ năng, trợ giảng, học thử đã hẹn và không có dòng nào còn hiệu lực trong bảng đăng ký theo buổi (học bù, đổi ca, báo nghỉ), kể cả dòng ghi trước khi buổi được tạo. Buổi không còn trống thì giữ nguyên, đưa vào danh sách sửa tay. Ngày đã có buổi hoãn hoặc hủy của ca đang đổi thì không tạo buổi mới ở giờ mới, cũng đưa vào danh sách đó; tác vụ đêm phải giữ đúng kết luận này, không tạo lại vào hôm sau. Luôn cho xem trước số buổi đổi và buổi vướng.
  - Lịch, HLV chính và sĩ số thay đổi thường xuyên, nên mỗi lần đổi lịch hoặc HLV phải chọn "áp dụng từ ngày"; chỉ các buổi từ ngày đó mới đổi. Lớp chưa có HLV chính vẫn tạo buổi nhưng hiện ở danh sách cần gán HLV.
- **Nơi sửa:** Hàm của /buoiHoc/taoTheoLich (đang chống trùng theo ngày và giờ bắt đầu), một lịch chạy trong provider, cột nguonTao và mã ca lịch gốc của eduBuoiHoc, route lưu lịch lớp, form lớp học
- **Phụ thuộc:** V-05, V-06; bật sau lượt nhập Lark cuối
- **Công tắc:** Tắt khi gộp. Thầy đã cho bật sau 01/01/2027: bật từ 02/01/2027, sau khi xác nhận lượt nhập Lark cuối đã xong
- **Xong khi:** Chạy hai lần không ra buổi trùng; buổi hủy lúc 17:30 không sinh ra buổi 18:00 cùng ngày sau khi đổi giờ ca, kể cả sau đêm kế tiếp; báo nghỉ và học bù đã ghi không mất khi đổi giờ; đổi HLV không đụng buổi đã điểm danh hoặc có nội dung; công tắc tắt thì không tạo gì.

### Đợt 2: lương, chăm sóc, tuyển sinh

#### V-02. Kỳ lương an toàn: chi được cho mọi người, hủy chi được, kiểm đủ trước khi khóa, mở lại được

- **Mức:** cốt lõi; 3 PR; đụng tiền hoặc số buổi
- **Học từ:** EasyEdu ý 5 (không chốt kỳ khi còn thiếu); lỗi chi người thứ hai phát hiện khi đọc mã
- **Vấn đề:** Chi lương ghi sổ quỹ với nguồn 'luong' và mã nguồn là mã kỳ, trong khi cặp nguồn và mã nguồn là duy nhất, nên người thứ hai cùng kỳ sẽ bị lỗi. Bảng chi lương không có trạng thái hủy và chỉ cho một dòng mỗi người mỗi kỳ, nên không hủy rồi chi lại được. Khóa kỳ chỉ kiểm đã khóa chưa, khóa được cả tháng chưa hết, không có đường mở lại, và khóa rồi thì buổi chưa điểm danh của tháng đó không điểm danh được nữa. Buổi thiếu HLV hoặc người thiếu hồ sơ lặng lẽ rơi khỏi bảng công.
- **Quy tắc:**
  - PR1, chi và hủy chi: viết test chi hai HLV cùng kỳ trước. Migration cho eduChiLuong: thêm trạng thái, lý do, người và lúc hủy, và cột lanChi (dòng cũ là 1); thay khóa duy nhất kỳ + người bằng kỳ + người + lần chi, chạy được trên cả SQLite và Postgres. Giữ soQuyId bắt buộc: trong một giao dịch, ghi sổ quỹ trước với nguồn còn trống, tạo dòng chi lương, rồi cập nhật chứng từ thành nguồn mới 'chi_luong' với mã nguồn là mã dòng chi. Dòng cũ nguồn 'luong' giữ nguyên, không đổi nghĩa. Dưới khóa quỹ chỉ cho một dòng còn hiệu lực mỗi người mỗi kỳ; mỗi lần chi lại là một dòng mới. Hủy chi: chỉ Quản trị, có lý do, hủy luôn chứng từ quỹ; tháng quỹ đã khóa thì từ chối. Mọi chỗ đọc 'đã chi' chỉ lấy dòng còn hiệu lực.
  - PR2, kiểm trước khi khóa: chặn cứng tháng chưa hết; chặn cứng buổi đã qua chưa điểm danh (trừ ngày nghỉ): phải điểm danh, hoãn hoặc hủy; chặn cứng buổi đã điểm danh mà thiếu HLV: phải gán HLV. Chỉ người thiếu hồ sơ hoặc trợ giảng chưa có mức mới được bỏ qua, kèm lý do từ 10 ký tự và được lưu (mức 0 nhập tay là hợp lệ). Buổi không ai đến và HLV mức 0 chỉ cảnh báo. Danh sách có liên kết tới chỗ sửa; máy chủ tính lại trong giao dịch khóa; màn mặc định mở tháng trước.
  - PR3, mở lại kỳ: chỉ Quản trị, có lý do, chỉ khi chưa chi ai hoặc đã hủy hết các lần chi. Giữ dòng kỳ với trạng thái mở lại để không mất lịch sử chi; bỏ đúng các dòng công tự động đã đóng băng, giữ dòng chấm công tay. Khóa lại thì tính và đóng băng lại.
- **Nơi sửa:** server/routes/edu-ky-luong.ts (/kyLuong/chi, /kyLuong/khoa, thêm /kyLuong/huyChi và /kyLuong/moLai), server/edu/cham-cong.ts (closedPeriodOf, liveLinesOf), migration eduChiLuong và eduKyLuong, client ky-luong.tsx, edu-ky-luong.test.ts (cần tiêm được ngày hôm nay vì test đang khóa kỳ 2027-01), test migration, test sao lưu và khôi phục các cột mới
- **Phụ thuộc:** V-01; PR #138. Đếm các dòng chi lương đã có trên production trước khi chạy migration. Hàm 'buổi quên điểm danh' viết ở đây, V-08 dùng lại
- **Công tắc:** Không cần công tắc
- **Xong khi:** Chi cho hai HLV cùng kỳ ra hai chứng từ; hủy rồi chi lại được hai lần liên tiếp; hai yêu cầu chi đồng thời chỉ một thành công; không khóa được tháng hiện tại hoặc tháng còn buổi chưa điểm danh, dù có ghi lý do; thiếu mức thù lao thì khóa được khi có lý do; kỳ còn khoản chi hiệu lực không mở lại được; mở lại, sửa điểm danh, khóa lại ra số đúng; chạy trên cả SQLite và Postgres.

#### V-10. Việc chăm sóc chỉ đóng khi liên lạc thật, một bảng quy tắc ẩn và hiện

- **Mức:** cốt lõi; 2 PR; không đụng tiền, số buổi
- **Học từ:** Seny ý 1 và 3 (ẩn khi đã liên lạc); phần phân biệt gọi hụt là thiết kế riêng
- **Vấn đề:** Mọi lần liên lạc chiều đi đều được coi là xong, kể cả gọi không ai nghe. Khách mới gọi hụt một lần là rời trạng thái mới. Nhà nhiều bé thì xử lý một bé làm mất việc của bé kia. Chưa có giá trị nào nghĩa là 'đã nhắn, chờ trả lời'.
- **Quy tắc:**
  - Thêm kết quả 'da_nhan', dùng cho nút Đã gửi ở V-14. Một bảng duy nhất quyết định việc đóng hay ẩn tới ngày nào; mọi tín hiệu đọc bảng này.
  - Quy tắc chung (khách, vắng, em mới, sau nhận xét, mời quay lại): liên lạc được → đóng, tới khi có mốc mới; không nghe → ẩn hết hôm nay, mai hiện kèm 'đã gọi N lần'; đã nhắn → ẩn 3 ngày; hẹn lại → ẩn tới ngày hẹn rồi hiện lại, bắt buộc có ngày; từ chối → đóng, riêng khách thì phải chọn lý do không chốt.
  - Tái tục (V-12) đè quy tắc chung: liên lạc được mà chưa ghi ý định → hiện lại sau 7 ngày; đã nhắn hoặc đã đánh dấu báo phí → 7 ngày; hẹn lại → ngày hẹn; từ chối → ghi không học tiếp kèm lý do, đóng chu kỳ; không nghe → mai.
  - Bảo lưu (V-13) đè quy tắc chung: liên lạc được hoặc từ chối → đã báo, ẩn tới mốc còn 7 ngày, sau mốc đó thì đóng; đã nhắn → ẩn 3 ngày nhưng CHƯA tính là đã báo, chỉ khi phụ huynh trả lời và nhân viên ghi nhận mới là đã báo; hẹn lại → ngày hẹn, không muộn hơn 1 ngày trước hạn cuối, chưa tính là đã báo; không nghe → mai.
  - Học thử ngày mai (V-15): liên lạc được hoặc đã nhắn → đóng; không nghe → giữ nguyên trong ngày. Phản ánh chỉ đóng khi xử lý phản ánh.
  - Khách mới gọi hụt vẫn là mới. Mỗi em một thẻ gộp các việc, mỗi việc xét theo dòng của nó. Nhà nhiều bé có ô tích xử lý luôn việc của bé kia, mặc định tắt. Dòng do hệ thống hoặc cổng tự ghi không tính là liên lạc. Dòng cũ không có mã bé giữ nghĩa tính cho cả nhà.
- **Nơi sửa:** shared/edu-tuong-tac.ts (kết quả da_nhan), server/edu/cham-soc-queue.ts (QueueTalk thêm ketQua và mã bé, thay isHandled bằng bảng quy tắc, bỏ nhánh riêng của sap_het_buoi), nextContactStatus, kpi-cham-soc.ts (đã nhắn không vào tỷ lệ nghe máy), hộp ghi nhanh, màn hàng đợi
- **Phụ thuộc:** PR #140; V-13 đã làm phần đọc kết quả liên lạc, mục này mở rộng
- **Công tắc:** Không cần công tắc. Ngày đầu hàng đợi sẽ dài hơn vì việc từng bị gọi hụt che sẽ hiện lại; ghi trong ghi chú phát hành
- **Xong khi:** Một test bảng phủ đủ mọi cặp tín hiệu và kết quả ở trên; gọi hụt thì hôm sau việc còn nguyên; hẹn lại hiện đúng ngày hẹn; ghi cho bé A không đóng việc bé B khi ô tích tắt.

#### V-12. Tái tục có kết quả, không chìm sau khi báo

- **Mức:** cốt lõi; 2 PR; không đụng tiền, số buổi
- **Học từ:** Seny ý 2 (chu kỳ gia hạn); DotB ý 1; EasyEdu ý 2 (hai ngưỡng)
- **Vấn đề:** Việc sắp hết buổi biến mất ngay khi đã báo, dù phụ huynh chưa đóng. Không ghi được phụ huynh sẽ đóng, đang cân nhắc hay thôi học, nên không biết mất học viên vì sao.
- **Quy tắc:**
  - Mọi gói hỏi tái tục khi còn 2 buổi (Thầy đã chốt): dùng lại LOW_BALANCE_THRESHOLD, không thêm mốc sớm. Danh sách Cần thu giữ nguyên. Kết quả: sẽ đóng (có ngày), cân nhắc (có hẹn), không học tiếp (có lý do theo danh sách sẵn có). Thời gian ẩn theo dòng Tái tục trong bảng của V-10: đã báo mà chưa đóng thì 7 ngày sau hiện lại; sẽ đóng thì hiện lại khi qua ngày hứa. Gói còn đợt chưa thu là đến hạn đợt 2, không hỏi tái tục. Tính cả buổi đang chờ cộng. Yêu cầu gia hạn từ D4-05 ghi vào cùng chu kỳ; điều kiện gửi yêu cầu ở D4-05 không đổi. Không có ưu đãi ngoài gói.
- **Nơi sửa:** cham-soc-queue.ts, cột mới ở eduTuongTac, hộp ghi nhanh trên thẻ tái tục, shared/edu-ly-do-nghi.ts dùng lại
- **Phụ thuộc:** V-10; phối hợp D4-05
- **Công tắc:** Không cần công tắc
- **Xong khi:** Em đã báo 7 ngày chưa đóng hiện lại; đóng tiền thì chu kỳ tự đóng; gói 40 chưa đóng đợt 2 hiện đúng nhãn đến hạn đợt 2; danh sách Cần thu cho cùng kết quả như trước.

#### V-15. Khách hỏi học không bị rơi

- **Mức:** cốt lõi; 2 PR; không đụng tiền, số buổi
- **Học từ:** DotB ý 12, 13, 14; Seny ý 22
- **Vấn đề:** Nút để sau trên bảng khách chuyển thẳng sang không chốt. Đóng khách từ bảng không hỏi lý do, nên chỉ khách đã học thử mới có lý do trong phễu. Đổi trạng thái lỗi thì màn hình không báo. Ghi danh từ bảng chỉ mang tên, số điện thoại và cơ sở, không mang mã khách, nên khách không tự đóng. Khách đã gọi mà không đặt hẹn thì không hiện lại.
- **Quy tắc:**
  - PR1: một đường đổi trạng thái; đóng khách phải có lý do, dùng lại cột lyDoKhongChot và danh sách lý do của kết quả học thử; Để sau là đặt ngày hẹn; hiện lỗi; ghi danh mang theo mã khách và tự đóng khách trong cùng giao dịch; cảnh báo trùng số điện thoại. Chặn sửa trạng thái trực tiếp phải đi cùng sửa form vì form luôn gửi trạng thái. Khách cũ không có lý do để 'không rõ'.
  - PR2: việc cho khách 7 ngày không liên lạc và không hẹn; nhắc học thử ngày mai, bỏ qua lịch hẹn sinh ra từ chính buổi học thử. Một ô tùy chọn ai giới thiệu, không báo cáo, không thưởng.
- **Nơi sửa:** client/pages/edu/tuyen-sinh.tsx, hoc-vien.tsx, route liên hệ và /hocVien/taoMoi, FIELDS.lienHe (thêm quyền đọc lý do), cham-soc-queue.ts, cột người giới thiệu và PARENT_REFERENCES
- **Phụ thuộc:** V-10, PR #140
- **Công tắc:** Không cần công tắc
- **Xong khi:** Không đóng được khách khi thiếu lý do; lý do đóng từ bảng hiện trong phễu như lý do từ học thử; Để sau giữ khách mở và có ngày hẹn; ghi danh xong khách tự chuyển đã chốt; khách bỏ quên 7 ngày hiện trong hàng đợi.

#### V-11. Vắng liên tiếp và 5 buổi gần nhất

- **Mức:** nên có; 2 PR; không đụng tiền, số buổi
- **Học từ:** Seny ý 3 và 9
- **Vấn đề:** HLV và quản lý cơ sở dùng hằng tuần để biết em nào sắp bỏ. Tín hiệu vắng nhiều hiện lấy ngày mốc là 29 ngày trước nên xử lý một lần có thể che lần vắng mới.
- **Quy tắc:**
  - Một hàm chung, gộp theo ngày, chỉ tính dòng điểm danh thật. Hai ngày học gần nhất đều vắng thì ra việc, vắng thêm thì mở lại. Sửa ngày mốc của vắng nhiều thành ngày vắng mới nhất. Đã quay lại là có mặt 2 ngày sau ít nhất 2 ngày vắng. Lâu không đến là khoảng 21 ngày không có mặt khi cơ sở vẫn học. Vắng từ dữ liệu Lark hiện chấm xám. Ẩn và hiện theo quy tắc chung của V-10. Không đổi cách tính điểm rủi ro.
- **Nơi sửa:** Hàm chung mới trong server/edu, cham-soc-queue.ts, hồ sơ học viên, sổ điểm danh
- **Phụ thuộc:** V-05, V-10
- **Công tắc:** Không cần công tắc
- **Xong khi:** Em vắng 2 ngày liền hiện trong hàng đợi đúng một thẻ; kỳ nghỉ của cơ sở không sinh việc lâu không đến; 5 chấm khớp sổ điểm danh.

#### V-14. Mẫu tin Zalo điền sẵn, gửi xong bấm Đã gửi

- **Mức:** nên có; 1 PR; không đụng tiền, số buổi
- **Học từ:** Seny ý 12; EasyEdu ý 13
- **Vấn đề:** Quản lý cơ sở dùng hằng ngày: hiện phải tự gõ từng tin và quên ghi lại đã nhắn.
- **Quy tắc:**
  - Mẫu viết sẵn trong phần mềm: tái tục hai nấc (tiến bộ trước, học phí sau), vắng, học thử ngày mai, sau học thử, bảo lưu sắp hết, hoãn hoặc hủy buổi. Thiếu dữ liệu thì bỏ câu đó. Không đưa điểm ý thức hay kỹ năng chưa vững. Tóm tắt tiến bộ dưới 2 dữ kiện thì không cho chép. Người gửi tay; bấm Đã gửi mới ghi một dòng kết quả 'da_nhan', rồi ẩn theo bảng của V-10: thường 3 ngày, tái tục 7 ngày, bảo lưu 3 ngày và chưa tính là đã báo. Tin cho nhóm không có tên trẻ và không ghi nhật ký từng em. Trang sửa mẫu để sau.
  - Nhóm Zalo lập theo cơ sở: tin hoãn, hủy buổi và lịch nghỉ có bản gửi nhóm cơ sở, ghi rõ lớp, ngày, giờ. Không làm mẫu tin sau buổi học cho nhóm.
- **Nơi sửa:** Tệp mẫu tin dùng chung, thẻ hàng đợi, hồ sơ học viên, màn hoãn/hủy buổi
- **Phụ thuộc:** V-10, V-12, V-13, V-15
- **Công tắc:** Không cần công tắc vì không tự gửi
- **Xong khi:** Mỗi mẫu có test đủ và thiếu dữ liệu, không ra câu trống hay sai sự thật; chép tin chưa ghi gì, bấm Đã gửi mới ghi đúng một dòng; thời gian ẩn đúng theo từng loại việc.

#### V-17. Soạn nháp nhận xét cả lớp bằng quy tắc, không AI

- **Mức:** nên có; 1 PR; không đụng tiền, số buổi
- **Học từ:** EasyEdu ý 9
- **Vấn đề:** Nếu HLV viết nhận xét định kỳ cho cả lớp thì tạo từng em mất nhiều thời gian.
- **Quy tắc:**
  - Kỳ nhận xét là mỗi tháng một lần. Tạo nháp cho các em chưa có nhận xét trong kỳ, xét theo em và tháng của mọi HLV, không đè bản đã có. HLV sửa, quản lý cơ sở phát hành theo D4-02.
- **Nơi sửa:** Route nhận xét, màn nhận xét theo lớp, dùng hàm của V-16
- **Phụ thuộc:** V-16, PR #145
- **Công tắc:** Không cần công tắc vì chỉ tạo nháp
- **Xong khi:** Bấm hai lần không tạo trùng; bản đã sửa không bị đè; không nháp nào tự phát hành.

### Đợt 3: màn HLV, điều hành, cổng

#### V-08. Màn HLV: buổi quên điểm danh, lịch 14 ngày tới, công từng buổi

- **Mức:** nên có; 2 PR; không đụng tiền, số buổi
- **Học từ:** EasyEdu ý 5 và 11
- **Vấn đề:** HLV dùng hằng tuần. Hiện danh sách chưa điểm danh chỉ so ngày, xếp mới nhất trước và cắt ở 50 dòng, nên buổi cũ bị chìm. HLV không tự xem được buổi nào đã tính công.
- **Quy tắc:**
  - Quên điểm danh là quá giờ kết thúc 120 phút, trừ ngày nghỉ; xếp cũ nhất trước, hiện tổng thật. Một tin lúc 21:00 cho HLV, chỉ có số buổi. Danh sách công theo buổi không hiện tiền, dùng cùng hàm với V-02.
- **Nơi sửa:** edu-bao-cao.ts, màn Hôm nay của PR #142, edu-reminders.ts, hàm tính công
- **Phụ thuộc:** PR #142, V-02; Q12 để bật tin
- **Công tắc:** Tin 21:00 TẮT mặc định, bật theo Q12; phần màn hình không cần công tắc
- **Xong khi:** HLV chỉ thấy buổi của mình; buổi vừa hết 30 phút chưa bị coi là quên; số buổi công khớp bảng lương cùng kỳ.

#### V-22. Cài lên màn hình điện thoại, sửa vỏ trang

- **Mức:** nên có; 1 PR; không đụng tiền, số buổi
- **Học từ:** Hỗ trợ EasyEdu ý 11
- **Vấn đề:** HLV dùng mỗi buổi trên điện thoại. Trang vẫn khai ngôn ngữ tiếng Anh, tiêu đề và mô tả NocoBase, chưa có tệp khai báo để cài lên màn hình.
- **Quy tắc:**
  - Đặt ngôn ngữ vi, tiêu đề, mô tả, biểu tượng và manifest của CLB. Không lưu đệm dữ liệu học viên. Kiểm service worker của thông báo đẩy trước khi sửa (chưa tự kiểm). Không gắn vào trang công khai.
- **Nơi sửa:** index.html, manifest, biểu tượng
- **Phụ thuộc:** PR #142
- **Công tắc:** Không cần công tắc
- **Xong khi:** Cài được trên Android và iPhone, HLV vào được màn Hôm nay; thông báo đẩy vẫn chạy; mất mạng không hiện dữ liệu học viên đã lưu.

#### V-24. Khoản ngoài buổi dạy trong bảng lương

- **Mức:** nên có; 2 PR; đụng tiền hoặc số buổi
- **Học từ:** DotB ý 22 (công ngoài lớp)
- **Vấn đề:** Nếu CLB trả riêng công dẫn giải, trọng tài hoặc cho ứng lương thì bảng lương hiện không có chỗ ghi, phải cộng trừ bên ngoài.
- **Quy tắc:**
  - Loại khoản thêm: dẫn giải, trọng tài, khác (bắt buộc ghi chú). Dòng cộng có loại và ghi chú. Ứng lương là phiếu chi trừ vào kỳ sau, không trừ hai lần; hủy chi lương thì trả lại phần ứng đã trừ. Chỉ thêm khi kỳ còn mở, đóng băng khi khóa. Phần ứng lớn hơn lương kỳ này thì trừ tới 0, phần còn lại chuyển kỳ sau.
- **Nơi sửa:** edu-ky-luong.ts, bảng dòng lương thêm, sổ quỹ
- **Phụ thuộc:** V-01, V-02. Trước khi xong, trả bằng phiếu chi riêng
- **Công tắc:** Không cần công tắc
- **Xong khi:** Tổng chi bằng công dạy cộng khoản thêm trừ ứng; khoản ứng chỉ trừ một lần; kỳ khóa không sửa được. Ứng vượt lương chuyển đúng phần dư.

#### V-19. Đếm quỹ tiền mặt mỗi tuần

- **Mức:** nên có; 1 PR; đụng tiền hoặc số buổi
- **Học từ:** Bổ sung cho EasyEdu ý 6 ở phần tiền mặt
- **Vấn đề:** Quản lý cơ sở dùng mỗi tuần. Hiện không có lúc nào so tiền trong két với sổ, lệch để lâu không tìm được nguyên nhân.
- **Quy tắc:**
  - Nhập số đếm trước rồi mới hiện số sổ. Lệch bắt buộc ghi lý do. Chốt theo chứng từ cuối cùng, trong giao dịch khóa quỹ. Không tự sửa quỹ, không bước xác nhận. Quá 7 ngày chưa đếm thì nhắc ở trang chủ. Chuyển khoản để D1-08.
- **Nơi sửa:** Bảng mới về lần đếm quỹ, so-quy.ts, màn sổ quỹ, trang chủ
- **Phụ thuộc:** V-01, V-03, V-04; số dư đầu quỹ ở Q4
- **Công tắc:** Không cần công tắc
- **Xong khi:** Số sổ không lộ trước khi nhập; lệch không lý do bị từ chối; số dư quỹ không đổi sau khi đếm.

#### V-20. Một trang cho Thầy: so hai cơ sở, việc nhạy cảm, tin sáng thứ Hai

- **Mức:** nên có; 3 PR; không đụng tiền, số buổi
- **Học từ:** DotB ý 21 (một định nghĩa đang học); Seny ý 13 (nhật ký bằng lời nghiệp vụ)
- **Vấn đề:** Thầy dùng hằng tuần. Số liệu nằm rải ở nhiều báo cáo, mỗi nơi hiểu đang học một kiểu; hủy phiếu, sửa điểm danh, bỏ qua cảnh báo lương không có chỗ xem chung.
- **Quy tắc:**
  - PR1: một định nghĩa, mỗi em đúng một nhóm: học thật, ngừng đến, chưa học buổi nào, bảo lưu; thêm danh sách đang học mà chưa có lớp. PR2: bảng so hai cơ sở với kỳ trước, bấm ra báo cáo gốc. PR3: khối việc nhạy cảm chỉ Quản trị (gồm hủy chi lương, mở lại kỳ lương), và tin sáng thứ Hai không có tiền, không có tên. Không chỉ tiêu, không lãi lỗ.
- **Nơi sửa:** server/edu/kpi.ts, edu-bao-cao.ts, trang tổng quan, edu-reminders.ts
- **Phụ thuộc:** PR #136, #138, #141, #144; V-02; V-19 để có số lệch quỹ; Q12 để bật tin
- **Công tắc:** Tin thứ Hai TẮT mặc định, bật theo Q12; trang xem không cần công tắc
- **Xong khi:** Tổng các nhóm bằng tổng học viên thuộc phạm vi; mỗi số khớp báo cáo gốc; vai khác không thấy khối việc nhạy cảm.

#### V-21. Sĩ số tối đa và đang x/y khi xếp lớp, hẹn học thử

- **Mức:** nên có; 1 PR; không đụng tiền, số buổi
- **Học từ:** Seny ý 16
- **Vấn đề:** Quản lý cơ sở dùng hằng tuần khi tư vấn và hẹn học thử, để biết ca nào còn chỗ.
- **Quy tắc:**
  - Trống là không giới hạn. Hiện đang x/y ở ô chọn lớp và hẹn học thử. Đầy thì chỉ cảnh báo, không chặn. Quản lý cơ sở đổi sĩ số tối đa bất cứ lúc nào. x đếm cả em học ca thêm của V-06.
- **Nơi sửa:** Cột sĩ số tối đa của lớp, ô chọn lớp, form học thử
- **Phụ thuộc:** V-06
- **Công tắc:** Không cần công tắc
- **Xong khi:** Số x khớp số em đang học của lớp, không tính học thử và học bù; lớp đầy vẫn xếp được sau cảnh báo.

#### V-23. Tồn sách theo nơi để

- **Mức:** nên có; 1 PR; không đụng tiền, số buổi
- **Học từ:** Seny mục 8, chỉ phần sách
- **Vấn đề:** CLB từng đếm tay 31 đầu sách, đa số còn 0 đến 3 quyển, dễ hết sách lúc cần phát.
- **Quy tắc:**
  - Tồn tách riêng từng cơ sở; phát sách trừ tồn của cơ sở em đang học. Chuyển sách giữa hai cơ sở là một thao tác ghi hai dòng. Thiếu tồn thì cảnh báo, không chặn phát. Chỉ ghi nhập và kiểm kê; phần xuất tự lấy từ phát sách. Không làm tồn quà, không giá vốn.
- **Nơi sửa:** Bảng nhập và kiểm kê sách, màn phát sách
- **Phụ thuộc:** V-04
- **Công tắc:** Không cần công tắc
- **Xong khi:** Phát một quyển thì tồn giảm một, hủy phát thì tăng lại; kiểm kê đặt lại số đúng từ ngày đó.

#### V-18. Bổ sung cổng phụ huynh: bốn số cuối điện thoại và tự báo nghỉ

- **Mức:** nên có; 2 PR; đụng tiền hoặc số buổi
- **Học từ:** Seny ý 4; EasyEdu ý 8
- **Vấn đề:** Phụ huynh và quản lý dùng hằng tuần khi cổng mở. Link cổng bị chuyển tiếp thì người lạ xem được thông tin của trẻ; báo nghỉ vẫn phải nhắn rồi nhân viên gõ lại. Lịch sắp tới đã thuộc D4-03b, không làm lại.
- **Quy tắc:**
  - PR1: khi mở link trên máy chưa có phiên thì nhập 4 số cuối điện thoại; sai 5 lần khóa 15 phút, không tự thu hồi link vì sai số. Thêm cột lần mở gần nhất vào bảng link của D4-01a (bảng đã có số lần mở). So với số đang lưu của đúng phụ huynh gắn với link; mỗi phụ huynh chỉ có một số trong hồ sơ, dùng số khác thì nhờ nhân viên sửa. Số trống hoặc không hợp lệ thì không tạo được link, báo nhân viên bổ sung. Đổi số hoặc gộp phụ huynh thì thu hồi link và phiên cũ. Số dùng chung nhiều nhà vẫn phải rà xong trước khi mở cổng như kế hoạch cũ.
  - PR2: thêm nút báo nghỉ vào khối Lịch sắp tới của D4-03b, ghi cùng bảng và cùng hạn với V-09; quá hạn vẫn gửi được tới giờ học nhưng ghi rõ là báo muộn. Không hiện tiền (QĐ26).
- **Nơi sửa:** Phần cổng và bảng eduLinkPhuHuynh của D4-01a/b, khối lịch của D4-03b, eduDangKyBuoi, hồ sơ phụ huynh
- **Phụ thuộc:** PR1: D4-01a/b, báo sớm phiên đang làm để đi cùng. PR2: D4-03b, V-09
- **Công tắc:** TẮT mặc định theo cờ cổng; phần 4 số phải xong trước khi bật; Thầy duyệt trang (QĐ25)
- **Xong khi:** Không có 4 số thì không trả dữ liệu nào của trẻ; sai 5 lần bị khóa 15 phút; phụ huynh chưa có số hợp lệ không tạo được link; báo nghỉ từ cổng hiện trên sổ như nhân viên ghi; đổi mã em sang con nhà khác ra 404; cờ tắt thì trang không mở.

## 7. Việc của Thầy

| Việc                                                                                                     | Hạn                       |
| -------------------------------------------------------------------------------------------------------- | ------------------------- |
| Báo phụ huynh qua nhóm Zalo từng cơ sở: từ 01/01 vắng không phép bị trừ buổi, báo trước 2 giờ là có phép | Nên trước 25/12/2026      |
| Danh mục quà (tên, số điểm, số lượng từng cơ sở) và xác nhận mức điểm ở V-26                             | Khi muốn bật điểm thưởng  |
| Số dư tiền mặt từng cơ sở và ngân hàng                                                                   | Chốt cuối ngày 31/12/2026 |
| Bảng thưởng sĩ số, mức thù lao HLV và trợ giảng, tiêu đề cột sao kê                                      | Trước 10/01/2027          |
| Đếm sách hiện có ở từng cơ sở                                                                            | Khi V-23 xong             |

## 8. Để người triển khai tự quyết

Tên bảng, cột, route; bố cục màn hình; cách chia tệp và test; lời văn mẫu tin trong khuôn khổ V-14. Ghi lựa chọn vào mô tả PR.

## Phụ lục A. NocoEdu đã có sẵn

- Hàng đợi chăm sóc có trọng số và hạn xử lý, nhật ký liên lạc, phản ánh có hạn
- Phễu tuyển sinh, nguồn khách, chiến dịch, học thử ghép vào buổi; lý do không đăng ký sau học thử đã lưu và hiện trong phễu
- Phân bổ buổi theo gói vào trước dùng trước, theo dõi buổi nợ; gói mới tự bù buổi nợ (DotB ý 2, EduSpace ý 6)
- Thu nhiều đợt, đề nghị thu có mã riêng kèm VietQR, số phiếu thu (Seny ý 15, DotB ý 5, EasyEdu ý 4)
- Báo học phí hàng loạt, đánh dấu đã báo tối đa 100 em một lần (DotB ý 17)
- Giá lấy từ bảng giá và chụp vào gói lúc bán, đổi bảng giá không đổi gói đã bán (DotB ý 20)
- Doanh thu ghi nhận theo buổi và học phí chưa dạy (Seny ý 8)
- Sổ quỹ, khóa tháng, hủy phiếu thu chỉ Quản trị
- Công HLV suy từ buổi đã điểm danh, đóng băng đơn giá khi khóa kỳ; dạy thay từng buổi và trợ giảng (Seny ý 6)
- Hoãn, hủy, ngày nghỉ khai một lần cho toàn CLB hoặc một cơ sở (Seny ý 7, DotB ý 6 và 7); tạo buổi theo lịch bằng nút tay
- Nhật ký sửa điểm danh; phân biệt vắng có phép và không phép, đặt được ngày bắt đầu trừ cho từng cơ sở
- Bảo lưu có hạn, học lại, nghỉ hẳn có lý do, chuyển lớp: mỗi việc một đường riêng
- Trang chủ đếm bảo lưu sắp hết hạn trong 14 ngày và đã quá hạn (V-13 chỉ thêm việc gọi từng em và dấu đã báo)
- Dự báo hết buổi, danh sách cần thu, điểm rủi ro theo gia đình
- Lên cấp, ma trận kỹ năng, bài kiểm tra lên cấp có ngưỡng đạt (EasyEdu ý 19), bài tập về nhà (sau cờ)
- Phát sách và ghi nộp sách (chưa nối quỹ, xem V-04)
- Nhập CSV có xem trước, sao lưu và khôi phục
- Đã có từ phiên khác (lên production 11/12): màn Hôm nay và lưu buổi một lần (#142), phát hành nhận xét (#145, D4-02), tự xử lý bảo lưu hết hạn (#132), báo cáo rời bỏ (#141), phản ánh có nhắc (#136)
- Sẽ có từ phiên khác: cổng phụ huynh nhiều con một link (D4-01a/b), nội dung cổng gồm số buổi, lịch sắp tới và buổi bị dời (D4-03a/b), yêu cầu gia hạn (D4-05), giấy chứng nhận (D4-06), đồng ý trực tuyến (D4-07)
- Đã duyệt trong kế hoạch cũ, chờ Thầy gửi tiêu đề cột sao kê: đối soát chuyển khoản (D1-08a/b). Phần chuyển khoản của EasyEdu ý 6 và hàng chờ không khớp của DotB ý 16 thuộc mục này. Thiết kế D1-08 chưa có quy tắc người thu không tự xác nhận phiếu của mình; nên chuyển ý này cho người làm D1-08, không mở mục mới

## Phụ lục B. Không lấy

| Ý                                                                  | Nguồn                                               | Lý do                                                                                                                                                                     |
| ------------------------------------------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lưu trường phổ thông của học viên                                  | EasyEdu ý 17                                        | Trái quy tắc dữ liệu trẻ em của dự án: không lưu ảnh, trường, địa chỉ. Muốn biết nơi phát tờ rơi hiệu quả thì dùng chiến dịch marketing đã có.                            |
| Khuyến mãi, voucher, giảm giá anh chị em, giảm một lần hay lâu dài | DotB ý 19, EduSpace ý 12, Seny ý 14 (phần giảm giá) | Thầy đã chốt không có ưu đãi ngoài gói (U2, QĐ11).                                                                                                                        |
| Hoàn tiền, ví tiền, giữ tiền thừa cho kỳ sau                       | DotB ý 15, EduSpace ý 5                             | CLB không hoàn tiền (D1-06b đã loại); phần mềm chặn thu quá số còn nợ nên không sinh tiền thừa.                                                                           |
| Quyết toán khi chuyển sang lớp khác giá                            | EduSpace ý 2, DotB ý 15                             | Đã ngoài phạm vi ở mục 2.5; gói tính theo buổi, giá không theo lớp.                                                                                                       |
| Hóa đơn VAT                                                        | Rà chung                                            | Đã ngoài phạm vi ở mục 2.5.                                                                                                                                               |
| Gửi Zalo OA/ZNS, SMS, email tự động và tổng đài                    | Cả bốn phần mềm                                     | QĐ27: Zalo gửi tay. V-14 lo phần soạn nhanh.                                                                                                                              |
| Kho khách thô, chia khách tự động, mức nóng lạnh, hoa hồng tư vấn  | DotB, EasyEdu                                       | Dành cho đội bán hàng; CLB có quản lý cơ sở kiêm tư vấn, không thêm vai (QĐ18), phân việc tự động đã ngoài phạm vi.                                                       |
| Gán người phụ trách từng khách                                     | DotB, EasyEdu                                       | Khách đã chia theo cơ sở. Xét lại khi một cơ sở có từ hai người cùng gọi khách.                                                                                           |
| Sổ quà sinh nhật                                                   | Rà chung                                            | Nhắc sinh nhật đã có; ghi sổ quà là thêm nhập liệu mà không ai dùng hằng tuần.                                                                                            |
| Chuyên cần có trọng số                                             | DotB ý 23                                           | Khó giải thích với phụ huynh; vắng liên tiếp và 5 buổi gần nhất (V-11) đủ để biết ai cần gọi.                                                                             |
| Cảnh báo phụ huynh lâu không mở cổng                               | Khoảng trống của Seny                               | Cổng chưa mở. V-18 đã lưu lần mở gần nhất để xét sau.                                                                                                                     |
| Phụ huynh chấm sao buổi học, khảo sát qua link riêng               | DotB ý 24, EasyEdu ý 18 (chỉ quảng cáo)             | Cần cổng chạy ổn và có người dùng trước; nhân viên đã ghi được điểm hài lòng khi gọi.                                                                                     |
| Một form gộp cho bảo lưu, nghỉ hẳn, chuyển lớp, gỡ nhầm            | DotB ý 3                                            | Từng việc đã có đường riêng với quy tắc riêng; gộp lại phải viết lại phần đụng số buổi mà không thêm khả năng mới.                                                        |
| Tìm HLV dạy thay theo lịch rảnh, cảnh báo trùng giờ                | DotB ý 10, EduSpace mục 7.2                         | Theo tài liệu, hai cơ sở học khác ngày, khoảng 6 buổi mỗi tuần; đổi HLV từng buổi đã có. Xét lại khi có cơ sở thứ ba.                                                     |
| Phân công HLV theo số tuần, nửa ca, đơn xin nghỉ của HLV           | EduSpace ý 7, Seny ý 17                             | Dạy thay từng buổi đủ dùng; đơn trong phần mềm thêm bước mà vẫn phải gọi. Nửa ca hiếm, dùng chấm công tay có lý do.                                                       |
| Hạn khóa sửa điểm danh theo ngày                                   | DotB ý 9                                            | Quyết định 07/12 cho HLV sửa có nhật ký; khóa kỳ lương đã chặn phần đụng công.                                                                                            |
| Quản lý phòng học                                                  | Seny ý 16 (phần phòng), DotB, EduSpace              | Không có dấu hiệu thiếu phòng ở quy mô 7 đến 8 lớp. Sĩ số tối đa ở V-21 là đủ.                                                                                            |
| Chấm công HLV và điểm danh bằng QR                                 | Seny ý 19                                           | Công đã suy từ buổi điểm danh; QR thêm thiết bị và thao tác mà không thêm thông tin.                                                                                      |
| Quyền học bù có hạn dùng, hạn mức vắng, hàng chờ nợ buổi bù        | Seny ý 10 và 11, EasyEdu ý 1 và 3, EduSpace ý 4     | Vắng có phép không trừ buổi, học bù trừ 1 như học thường, nên CLB không nợ buổi bù. V-05 đã cho ghi học bù.                                                               |
| Lên lớp kéo theo cả danh sách, cột số buổi còn lại của lớp         | DotB ý 11                                           | Lớp chạy liên tục, không có ngày kết thúc; các em lên cấp vào lúc khác nhau.                                                                                              |
| Đẩy lịch xuống cuối khóa khi nghỉ                                  | DotB ý 6, EduSpace ý 8                              | Gói tính theo buổi nên buổi nghỉ không mất gì, không có cuối khóa để dời. Nghỉ hàng loạt đã có.                                                                           |
| Nhập học muộn theo nhịp lớp hoặc nhịp riêng                        | EduSpace ý 9                                        | Gói theo buổi: vào lúc nào thì tính từ buổi đó, không cần chọn chế độ.                                                                                                    |
| Lớp trực tuyến, dự giờ, máy tự đề xuất HLV                         | DotB, EasyEdu, EduSpace                             | Lớp trực tuyến và phân việc tự động đã ngoài phạm vi; dự giờ với đội nhỏ thì ghi chú ngoài là đủ.                                                                         |
| Nhắc chứng chỉ HLV hết hạn                                         | EduSpace ý 14 (quảng cáo)                           | Chỉ có ích khi trường học đòi hồ sơ HLV. CLB chưa dạy ở trường (Q9).                                                                                                      |
| Chuyển buổi giữa anh chị em                                        | EduSpace ý 11 (chỉ có tên tính năng)                | Hiếm gặp và đụng cách phân bổ gói; tạm dùng hai lần điều chỉnh tay có lý do.                                                                                              |
| Một mã QR thu gộp cho nhà nhiều con                                | Seny ý 14                                           | Chờ D1-08 chạy và đếm số nhà có hai con đang học. Lưu ý cho người làm D1-08: thiết kế đang để một giao dịch ngân hàng ứng với đúng một phiếu thu, nên chừa đường mở rộng. |
| Lãi lỗ theo lớp và theo cơ sở                                      | EasyEdu ý 12, Seny mục 7.4                          | Đã ngoài phạm vi ở mục 2.5, gói nhập từ Lark lại thiếu giá. V-01 giữ sẵn cơ sở chịu chi nếu sau này cần.                                                                  |
| Tiền đã thu theo chiến dịch, theo nguồn khách                      | EduSpace ý 13                                       | Phải có V-15 nối khách với học viên và vài tháng dữ liệu thì cột này mới có số.                                                                                           |
| Bốn chỉ số HLV theo quý                                            | EasyEdu ý 16 (gợi ý từ blog)                        | Ít HLV, mẫu nhỏ, chưa đủ một quý dữ liệu; dễ thành chấm điểm oan.                                                                                                         |
| Chỉ tiêu tháng cho từng cơ sở                                      | DotB                                                | Cần vài tháng số liệu đáng tin từ V-20 trước khi đặt chỉ tiêu.                                                                                                            |
| Thu tiền xong tự ghi danh vào lớp                                  | DotB ý 18                                           | Đóng tiền không cho biết em vào lớp nào, máy xếp dễ sai. V-20 thêm danh sách em đang học mà chưa có lớp.                                                                  |
| Nhập trực tiếp tệp Excel                                           | Seny ý 23                                           | Đã ngoài phạm vi ở mục 2.5; nhập CSV có xem trước đã đủ.                                                                                                                  |
| Hiện tiến bộ và kỹ năng trên cổng                                  | EasyEdu ý 9 và 10                                   | Đã nằm trong thiết kế D4-03b, đang chờ Thầy xác nhận (T7). Q13 đóng phần này; không mở mục mới.                                                                           |
| Nhận xét chạm nhanh có cấu trúc, nút Đạt từng em                   | EasyEdu ý 9, EduSpace ý 10                          | Đã có 8 nhãn chạm nhanh và PR #142 vừa làm lại màn này; xem lại sau một tháng dùng thật.                                                                                  |
| Danh sách nhắc em sắp lên cấp, chuẩn bị chứng nhận sớm             | Seny ý 21                                           | Trang từng bài kiểm tra đã chỉ ra em đủ điều kiện; D4-06 có danh sách chờ cấp chứng nhận. Chỉ làm thêm nếu thực tế có em bị quên xác nhận.                                |
| Giao bài tập riêng theo nhóm, làm bài trong cổng                   | EasyEdu ý 14                                        | Trang bài tập qua link đã có nhưng đang tắt; chờ bật và dùng thử trước.                                                                                                   |
| Hồ sơ thành tích giải đấu                                          | Rà chung                                            | QĐ21: giải đấu chỉ đăng ký và xuất danh sách; dữ liệu cũ cho thấy CLB ghi một thời gian rồi dừng.                                                                         |
| Bộ sưu tập ván cờ và ảnh của học viên                              | Seny mục 6.2, EasyEdu ý 9 (phần ảnh)                | Không lưu ảnh trẻ; xem ván cờ đã ngoài phạm vi.                                                                                                                           |
| Dạy cờ ở trường, xác nhận hai bên (V-25)                           | EduSpace ý 1                                        | CLB chưa dạy ở trường (Q9)                                                                                                                                                |

## Phụ lục C. Nguồn và giới hạn

| Phần mềm | Đọc từ                                                                             | Giới hạn                                         |
| -------- | ---------------------------------------------------------------------------------- | ------------------------------------------------ |
| Seny     | Mã giao diện công khai (REA phân tích 137/138 tệp, kèm đọc trực tiếp), blog        | Không thấy logic máy chủ                         |
| DotB     | Hai bộ tài liệu hướng dẫn công khai, trang sản phẩm                                | Không công bố công thức lương, doanh thu phân bổ |
| EasyEdu  | Mã web app (REA hết bộ nhớ nên đọc trực tiếp), trang giới thiệu, cửa hàng ứng dụng | Không thấy giao diện quản trị                    |
| EduSpace | Trang tính năng, ba PDF hướng dẫn                                                  | PDF có ảnh năm 2019–2020                         |

Không đăng nhập, không tạo tài khoản, không gọi API của bốn phần mềm.
