# Công cụ MausBot gọi NocoEdu (bước 5 của kế hoạch)

Biến môi trường:

| Biến                  | Nghĩa                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `NOCOEDU_URL`         | Địa chỉ API, ví dụ `http://127.0.0.1:13000/main/api` (bản thử). Ngoài `localhost` chỉ nhận `https://nocoedu.dsc.edu.vn`. |
| `NOCOEDU_KEY_FILE`    | Tệp quyền 0600 chứa khóa, nằm ngoài kho mã.                                                                              |
| `NOCOEDU_KEY_EXPIRES` | Ngày khóa hết hạn `YYYY-MM-DD`; nhắc trước 10 ngày.                                                                      |
| `NOCOEDU_STATE_FILE`  | Tệp ghi việc đã nhắc và đã xử lý.                                                                                        |

- `node nocoedu.mjs`: lượt kiểm tra. Không in gì là không có việc. Lỗi hai lượt liên tiếp thì in câu báo COS. Mỗi lượt lấy tối đa 50 việc; chạm mức này thì báo (4 giờ một lần) là có thể còn việc chưa hiện.
- `node nocoedu.mjs da-xu-ly <id>`: chỉ chạy sau khi xử lý xong. Chưa chạy thì 4 giờ sau nhắc lại.
- `node nocoedu.mjs goi edu_bot_xong_viec '{"id":1,"ketQua":"…","idempotencyKey":"<mili giây>.<uuid v4>"}'`

Lịch (COS đặt trên MausBot, sau khi có khóa): 30 phút một lần, 07:00–21:00 giờ Việt Nam. Tuần đầu bản thật không gán `edu_bot_ghi`.
