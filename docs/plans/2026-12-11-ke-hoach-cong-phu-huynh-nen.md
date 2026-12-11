# Kế hoạch: cổng phụ huynh nền, phần máy chủ (D4-01a)

Nguồn: `docs/plans/2026-12-09-ke-hoach-hop-nhat-lopone-va-tinh-hoa.md`, mục "D4-01a, D4-01b" và mục 4. Nhãn gộp `[chờ Thầy]`. Cổng **tắt mặc định**.

## Mục tiêu

Phụ huynh mở một link riêng là xem được con mình, không cần tài khoản. Yêu cầu số một: không gia đình nào xem được dữ liệu của gia đình khác.

## Phạm vi của PR này

- Hai bảng vận hành `eduLinkPhuHuynh`, `eduPhienPhuHuynh` (không vào sao lưu, chặn MCP).
- Route nhân viên `/congPhuHuynh/taoLink`, `/thuHoi`, `/danhSach`; quyền `edu.congPhuHuynh`.
- Route công khai `/congPhuHuynh/moLink`, `/tongQuan`, `/dangXuat`.
- Bộ test tấn công cách ly, chạy trên SQLite và Postgres.

Không có giao diện (D4-01b). Không có nội dung học tập của con (D4-03b). Không có tiền.

## Quyết định khi triển khai

| Việc                            | Chọn                                                                      | Lý do                                                                   |
| ------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Tắt cờ                          | Cả route nhân viên cũng không tồn tại                                     | Theo mẫu BTVN qua link; không tạo được link khi cổng chưa mở            |
| Phiên                           | Không sống lâu hơn link; link bị thu hồi hoặc hết hạn thì phiên chết theo | Thu hồi phải có hiệu lực ngay                                           |
| Phụ huynh có con ở hai cơ sở    | Quản lý một cơ sở không tạo được link, phải nhờ Quản trị                  | Link mở ra mọi con, người tạo link cầm được token                       |
| Gộp trùng phụ huynh             | Thu hồi link và phiên của hồ sơ bị gộp; không chuyển sang hồ sơ giữ       | Link cũ không được còn tác dụng                                         |
| Nhiều phụ huynh trong một phiên | Cột `phuHuynhIds` dạng JSON                                               | Để D4-10 dùng lại; hiện chỉ nhận nguồn `link`                           |
| Giới hạn tần suất               | `server/edu/gioi-han.ts` (bộ nhớ tiến trình)                              | Đang chạy một tiến trình; đây là phanh, ranh giới thật là token 256 bit |

## D4-01b: giao diện và hai sửa bảo mật

| Việc                             | Chọn                                                                                          | Lý do                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Trang phụ huynh                  | `/ph`, ngoài khung ứng dụng; token đọc từ `#` rồi xoá khỏi thanh địa chỉ; không lưu trong máy | Link không nằm lại trong lịch sử trình duyệt                                            |
| Nút nhân viên                    | Ở trang Phụ huynh và tab Phụ huynh của hồ sơ học viên; chỉ hiện khi máy chủ đang mở cổng      | Cờ tắt thì không có gì thay đổi trên màn hình                                           |
| Thiếu `AUTH_TRUSTED_PROXIES`     | Ở production, cổng không mở dù cờ bật; ứng dụng vẫn chạy và ghi một cảnh báo                  | Nếu không, mọi gia đình chung một giới hạn, khoảng 300 lượt là khoá hết                 |
| Gộp trùng phụ huynh              | Thu hồi link và phiên của **cả hai** hồ sơ (thay quyết định ở bảng trên)                      | Gộp nhầm thì phiên đang mở không được thấy con nhà khác                                 |
| Gắn thêm con vào phụ huynh đã có | Phụ huynh đang có link thì link **luôn** bị thu hồi, ai gắn cũng vậy; nhân viên được báo      | Một số điện thoại có thể là của hai gia đình, thấy hết các con không chứng minh được gì |

## D4-03b: trang của một con (`/ph/hoc-vien/:id`)

Chỉ những gì quyết định 26 cho phép: số buổi, lịch, nhận xét tháng đã phát hành. Không có tiền.

| Việc                             | Chọn                                                                         | Lý do                                                    |
| -------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------- |
| Trường trả về                    | Chép từng trường vào `ParentChildPage`; test giữ nguyên danh sách tên trường | Dịch vụ hồ sơ có tiền, SĐT, tên nhân viên, nhận xét buổi |
| Buổi gần đây                     | Ngày, giờ, lớp, có mặt hay vắng; không có tick bài tập về nhà                | Quyết định 26 không nhắc tới                             |
| Lịch sắp tới                     | 28 ngày; buổi hoãn, hủy, nghỉ lễ ghi rõ; không ghi lý do                     | Lý do là ghi chú của nhân viên                           |
| Học viên tạm nghỉ hoặc đã nghỉ   | Không hiện lịch                                                              | Tránh báo phụ huynh đưa con tới lớp                      |
| Khối cần Thầy xác nhận thêm (T7) | **Chưa làm**: % kỹ năng và lộ trình 6 cấp, kết quả kiểm tra, lịch sử lên cấp | Ngoài danh sách quyết định 26                            |

Còn lại để xong D4-03b: 3–5 phụ huynh thử thật xác nhận đọc hiểu được (sau khi cổng được phép bật).

## Trước khi bật cờ (Thầy và Ops)

1. D1-12 rà xong số điện thoại dùng chung. Nếu một hồ sơ phụ huynh đang gắn nhầm con nhà khác thì link sẽ cho xem con đó.
2. Rà liên kết phụ huynh và học viên sau lượt nhập Lark cuối.
3. Trên máy chủ, thêm `AUTH_TRUSTED_PROXIES=<địa chỉ hoặc dải mạng của reverse proxy>` vào `.env` **và** thêm dòng `AUTH_TRUSTED_PROXIES: ${AUTH_TRUSTED_PROXIES:-}` vào mục `environment:` của dịch vụ `app` trong `docker-compose.yml`. Chỉ ghi vào `.env` thì biến không tới được container.
4. Rà soát bảo mật riêng, rồi Thầy duyệt bật `EDU_PARENT_PORTAL` (biến này cũng phải có trong `docker-compose.yml`).
5. Sau khi bật: mở thử một link trên điện thoại, và xem log không còn cảnh báo `parent portal stays closed`.
6. Kiểm **hai máy khác nhau được đếm là hai địa chỉ**: từ máy A (ví dụ điện thoại dùng 4G) mở link sai quá 20 lần trong 10 phút tới khi bị báo "quá nhiều lượt"; ngay lúc đó máy B (mạng khác) mở link thật phải vẫn vào được. Nếu B cũng bị chặn thì `AUTH_TRUSTED_PROXIES` chưa đúng: tắt cờ lại.
7. Sau khi bật, **không chạy lượt nhập Lark nào** mà không thu hồi toàn bộ link ngay sau đó: đường này gắn con vào phụ huynh mà không đi qua chỗ thu hồi link. Lệnh CLI nhập CSV và khôi phục từ tệp sao lưu **đã tự thu hồi** link của phụ huynh được gắn thêm con, và báo số link bị thu hồi; kiểm từng gia đình rồi tạo link mới. Không chạy lệnh CLI nhập CSV trong lúc có người đang tạo link: lệnh là tiến trình riêng, không dùng chung khoá với máy chủ.

## Sửa sau D4-03b: các đường gắn con còn lại

| Việc                       | Chọn                                                                                                                                       | Lý do                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| Khôi phục từ tệp sao lưu   | Trong cùng giao dịch, dưới khoá cổng: thu hồi link của phụ huynh nhận thêm liên kết, kể cả liên kết cũ trỏ tới học viên vừa được khôi phục | Link mở ra mọi con của phụ huynh                   |
| Lệnh CLI nhập CSV          | Thu hồi link của phụ huynh đã có từ trước mà tệp gắn thêm con, trong cùng giao dịch                                                        | Như đường nhập CSV trên màn hình                   |
| Nhập Lark                  | Không sửa; giữ bước thủ công ở mục 7                                                                                                       | Mã nhập Lark đang đóng băng cho đợt chuyển dữ liệu |
| Dải `AUTH_TRUSTED_PROXIES` | IPv4 từ `/8`, IPv6 từ `/7` trở lên mới nhận                                                                                                | `0.0.0.0/1` cùng `128.0.0.0/1` là mọi địa chỉ      |

## D4-05: yêu cầu gia hạn từ phụ huynh

Làm theo mục "D4-05" của kế hoạch hợp nhất. Không có tiền trong cổng.

| Việc                 | Chọn                                                                                             | Lý do                                         |
| -------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| Khi nào được đề nghị | Đúng quy tắc của tab "Cần thu" (`needsCollection`): đang học và còn từ 2 buổi trở xuống          | Không đặt ngưỡng mới                          |
| Chống trùng          | Một yêu cầu mở cho mỗi con (không phải mỗi phụ huynh); kiểm và ghi trong khoá, thêm cột duy nhất | Bố và mẹ bấm cùng lúc cũng chỉ có một         |
| Kết quả xử lý        | "Đã nhận gia hạn" hoặc "Không gia hạn"; chỉ ghi nhận                                             | Gói và thanh toán vẫn tạo ở quầy thu ngân     |
| Cơ sở của yêu cầu    | Phạm vi theo cơ sở hiện tại của học viên (`coSoId` chỉ ghi cơ sở lúc gửi)                        | Con chuyển cơ sở thì quản lý nơi mới trả lời  |
| Màn hình nhân viên   | Tab "Yêu cầu gia hạn" trong trang Học phí, chỉ hiện khi cổng đang mở                             | Cờ tắt thì không có gì thay đổi trên màn hình |
| Thông báo            | Chỉ trong ứng dụng (không web push); mã học viên và tên viết tắt                                 | Tên trẻ không hiện trên màn hình khoá         |
| Phụ huynh gửi lại    | Sau khi được trả lời (đồng ý hay không) phải chờ 14 ngày; trong lúc đó cổng ẩn nút               | Tránh gửi lại ngay vì con vẫn đến hạn         |

## Việc còn lại

- Chưa kiểm trên trình duyệt thật ở 375 px, hai giao diện sáng và tối.
- Đóng PR #42 (quyết định 29) do Thầy hoặc COS làm.

## Xong khi

Bộ test cách ly xanh trên SQLite và Postgres. Tiêu chí "quản lý cơ sở tạo và gửi link không quá 3 chạm" thuộc D4-01b.

## D4-07: đồng ý trực tuyến trong cổng

Làm theo mục "D4-07" của kế hoạch hợp nhất. Không thêm bảng hay cột: dùng `eduDongY`.

| Việc                    | Chọn                                                                                                    | Lý do                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Mục đích hỏi            | Ba mục đang có: quản lý việc học, ảnh và video, tên trong danh sách công khai                           | Không có `cong_khai_ten` (quyết định 28)                    |
| Phiên bản điều khoản    | `dong-y-2026-12` trong `server/edu/dieu-khoan.ts`; chỉ bản tiếng Việt có giá trị pháp lý                | Mỗi dòng đồng ý ghi đúng văn bản đã đọc                     |
| Nhân viên ghi nhận      | `/dongY/ghiNhan` chỉ nhận phiên bản hiện hành                                                           | Cùng một tệp điều khoản. Chưa có màn hình nào gọi route này |
| Con từ 7 tuổi           | Chỉ khi trả lời "đồng ý" trên cổng; chỉ biết năm sinh thì hỏi từ năm con tròn 7; không biết thì vẫn hỏi | Hỏi thừa không hại, hỏi thiếu thì sai                       |
| Đồng ý còn hiệu lực     | Dòng chưa rút mới nhất nói "đồng ý"                                                                     | Một câu "không" nói sau phải thắng câu "có" nói trước       |
| Rút lại trên cổng       | Rút mọi dòng "đồng ý" của con cho mục đó, ai ghi cũng vậy; không xoá dòng                               | Cha hoặc mẹ đều được rút                                    |
| Đồng ý cũ, phiên bản cũ | Vẫn còn hiệu lực tới khi rút                                                                            | Phụ huynh đã đồng ý với văn bản đó                          |

**Thầy cần làm trước khi bật cổng:** đọc và duyệt từng câu trong `server/edu/dieu-khoan.ts`, nên nhờ người am hiểu pháp luật bảo vệ dữ liệu cá nhân xem lại (kế hoạch gốc dẫn Nghị định 13/2023; Luật Bảo vệ dữ liệu cá nhân có hiệu lực từ 01/01/2026, cần kiểm văn bản nào đang áp dụng). Sửa nghĩa câu chữ sau khi đã có người trả lời thì phải đổi `PHIEN_BAN_DONG_Y`.

**Đã duyệt:** ngày 2026-12-11 chủ dự án duyệt câu chữ đồng ý `dong-y-2026-12`. Việc duyệt này không bật cổng phụ huynh.

## Sửa sau khi rà soát D4-07

| Việc                         | Chọn                                                                                     | Lý do                                                             |
| ---------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Nhân viên ghi "không đồng ý" | Rút mọi dòng "đồng ý" trước đó của con cho mục đó, trong cùng giao dịch                  | Rút dòng "không" sau này không được làm dòng "đồng ý" cũ sống lại |
| Rút một dòng "không đồng ý"  | Từ chối (`EDU_CONSENT_NOT_A_YES`); muốn đổi thì ghi câu trả lời mới                      | Như trên                                                          |
| `AUTH_TRUSTED_PROXIES`       | Chỉ nhận `127/8`, `10/8`, `172.16/12`, `192.168/16`, `::1`, `fc00::/7` (thay `/8`, `/7`) | Dải công cộng hoặc `::ffff:0:0/96` là tin cả người lạ             |
| Giới hạn ghi đồng ý          | Thêm 60 lượt mỗi 10 phút cho một phụ huynh (`EDU_PH_RATE_CONSENT_PARENT`)                | Mở lại link là có phiên mới, giới hạn theo phiên không đủ         |
