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

## Trước khi bật cờ (Thầy và Ops)

1. Xong giao diện D4-01b.
2. D1-12 rà xong số điện thoại dùng chung. Nếu một hồ sơ phụ huynh đang gắn nhầm con nhà khác thì link sẽ cho xem con đó.
3. Rà liên kết phụ huynh và học viên sau lượt nhập Lark cuối.
4. Cấu hình `trustedProxies` để giới hạn tần suất đếm đúng địa chỉ khách.
5. Rà soát bảo mật riêng, rồi Thầy duyệt bật `EDU_PARENT_PORTAL`.

## Việc còn lại sau PR này

- Khi gộp hai hồ sơ phụ huynh, phiên đang mở của hồ sơ **được giữ** sẽ thấy thêm con của hồ sơ bị gộp. Đúng nghĩa của gộp, nhưng gộp nhầm sẽ lộ dữ liệu; màn gộp nên nhắc điều này khi làm D4-01b.
- Đóng PR #42 (quyết định 29) do Thầy hoặc COS làm.

## Xong khi

Bộ test cách ly xanh trên SQLite và Postgres. Tiêu chí "quản lý cơ sở tạo và gửi link không quá 3 chạm" thuộc D4-01b.
