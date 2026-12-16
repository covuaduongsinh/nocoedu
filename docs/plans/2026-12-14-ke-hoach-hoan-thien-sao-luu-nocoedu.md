# Kế hoạch hoàn thiện sao lưu NocoEdu trên VPS (2026-12-14)

Trạng thái: **đã triển khai 14/12/2026** (chờ chủ dự án gắn webhook Lark; xem `docs/van-hanh/sao-luu/README.md`)

## 1. Hiện trạng (đã khảo sát, chỉ đọc)

| Lớp                    | Có gì                                                                                                                                                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trong phần mềm         | `/settings/sao-luu` (chỉ Quản trị): xuất/nhập JSON toàn bộ dữ liệu câu lạc bộ, có chạy thử, ghi trong một giao dịch, có nhật ký. Test bảo đảm bảng mới phải vào danh sách (`edu-backup-guard`).                                          |
| Cron đêm trên VPS      | `0 21 * * *` UTC = 03:00 giờ VN chạy `/usr/local/bin/nocoedu-dsc-backup.sh`: `pg_dump -Fc`, kiểm tra đọc được, giữ 14 ngày cục bộ ở `/srv/backups/nocoedu-dsc`, mã hóa AES-256 + RSA-4096, đẩy lên Drive `dsc-drive:NocoEdu-DSC-backups-ma-hoa` giữ 30 ngày. |
| Kết quả gần đây        | Các đêm 10–13/12 đều thành công, đã đẩy lên Drive (~1,5 MB/bản).                                                                                                                                                                          |
| Khóa giải mã           | Khóa riêng RSA chỉ có trên máy của chủ dự án; VPS chỉ giữ khóa công khai `/etc/dsc-sao-luu/khoa-cong-khai-sao-luu.pem`.                                                                                                                  |

## 2. Ba khoảng trống cần đóng

1. **Storage của app không được sao lưu đều.** Script chỉ chép `config.yml` ở đường dẫn cũ `/srv/nocoedu-dsc/`; volume Docker thật `compose-synthesize-online-firewall-897jlk_nocoedu-storage` (`config.yml`, `lark/`, `jobs/`, `logs/`) chỉ được sao lưu khi triển khai thủ công.
2. **Chưa khôi phục thử theo lịch.** Không có gì chứng minh bản của một đêm bất kỳ khôi phục được.
3. **Chưa có cảnh báo khi thất bại.** Script chỉ ghi `TRANG-THAI.txt` và log; không ai được báo.

## 3. Thiết kế

### 3.1. Sao lưu volume storage (khoảng trống 1)

- Sửa `/usr/local/bin/nocoedu-dsc-backup.sh` (bản cũ lưu thành `…sh.bak-20261214`): thêm bước `tar` volume storage qua container `alpine` (đọc-chỉ, như đã làm lúc triển khai) vào cùng gói `edu_<STAMP>.tar.gz` dưới tên `storage.tgz`; gói vẫn được mã hóa và đẩy lên Drive như cũ.
- Loại `logs/` khỏi tar để gói không phình (log không phải dữ liệu cần khôi phục). Kiểm tra kích thước trước: nếu `jobs/` hay `lark/` lớn bất thường thì báo lại trước khi bật.
- Bỏ nhánh SQLite cũ và `/srv/nocoedu-dsc/config.yml` (đã chết từ khi chuyển sang PostgreSQL ngày 12/11); giữ nếu tệp còn tồn tại thì không hại, nên chỉ ghi chú, không xóa.
- Kiểm chứng: chạy tay một lượt, `tar -tzf` gói thấy `edu-pg.dump` và `storage.tgz`, rclone check qua.

### 3.2. Khôi phục thử hằng tuần (khoảng trống 2)

- Script mới `/usr/local/bin/nocoedu-dsc-restore-test.sh`, cron Chủ nhật 04:00 giờ VN. Làm trên **mạng và container tạm** (mẫu của `thu-migration-*.sh` đã dùng ngày 13/12), tuyệt đối không đụng DB và volume thật:
  1. Lấy bản mới nhất ở `/srv/backups/nocoedu-dsc` (bản cục bộ, chưa mã hóa), kiểm `sha256`.
  2. Dựng Postgres 16 tạm, `pg_restore`, đếm bảng và so số dòng vài bảng chính (`edu_hoc_vien`, `edu_thanh_toan`, `edu_goi_hoc`, `edu_diem_danh`) với DB thật: lệch quá 2% (bản đêm cũ hơn nên cho phép lệch) thì báo lỗi.
  3. Khởi chạy image `nocoedu-app:main` hiện hành vào DB tạm, chờ `healthz` 200 và migration không lỗi (chứng minh bản sao lưu chạy được với mã hiện tại).
  4. Dọn container, mạng, volume tạm dù thành công hay thất bại (`trap`).
  5. Ghi kết quả vào `/srv/backups/nocoedu-dsc/KHOI-PHUC-THU.txt` (thời điểm, bản dùng, số bảng, kết quả).
- Giới hạn bộ nhớ container tạm (`--memory 1200m`) và chạy giờ thấp điểm; không chạy nếu RAM trống dưới 3 GiB.
- Mỗi quý, chủ dự án tự thử giải mã bản trên Drive bằng khóa riêng ở máy mình (VPS không có khóa; kế hoạch này không thay đổi điều đó). Tôi sẽ soạn sẵn lệnh giải mã trong tài liệu vận hành.

### 3.3. Cảnh báo khi thất bại (khoảng trống 3)

- Kênh báo: **cần chủ dự án chọn** (xem mục 5). Mặc định đề xuất: tin nhắn Lark vào nhóm/chat của chủ dự án qua `lark-cli`/webhook bot nếu VPS đã có; nếu chưa có thì email.
- Báo trong ba tình huống: (a) script sao lưu hoặc khôi phục thử thất bại (qua `trap` ở `finish()`); (b) **không có lượt thành công trong 26 giờ** (script giám sát riêng chạy 08:00 giờ VN đọc `TRANG-THAI.txt` và tuổi của tệp mới nhất; bắt cả trường hợp cron không chạy); (c) đẩy Drive thất bại (đã `exit 2` sẵn, chỉ cần báo).
- Chống báo trùng: mỗi loại lỗi báo tối đa một lần mỗi 12 giờ; có tin "đã hồi phục" khi lượt sau thành công.
- Không đưa mật khẩu hay khóa vào nội dung tin; chỉ ghi tên tác vụ, thời điểm, mã lỗi, dòng log cuối.

## 4. Thứ tự làm và rủi ro

| Bước | Việc                                                          | Rủi ro                                         | Hoàn tác                                      |
| ---- | ------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------------- |
| 1    | Sao lưu tay cả hai script/crontab hiện có vào `/root/backups` | Không                                          | —                                             |
| 2    | Sửa script đêm (3.1), chạy tay một lượt, kiểm gói             | Script hỏng làm mất bản đêm đó                 | Khôi phục `…sh.bak-20261214`; bản cũ vẫn còn  |
| 3    | Thêm script khôi phục thử (3.2), chạy tay một lượt            | Tốn RAM/CPU vài phút trên VPS đang chạy app    | Container tạm giới hạn bộ nhớ; `trap` dọn dẹp |
| 4    | Thêm cảnh báo (3.3), thử bằng cách cố ý làm lỗi giả           | Báo nhầm                                       | Gỡ dòng cron                                  |
| 5    | Thêm 3 dòng cron, ghi tài liệu vận hành vào `docs/`           | Không                                          | Xóa dòng cron                                 |

Không động tới: ứng dụng đang chạy, DB thật, volume thật, các cron NocoBase/NocoCRM khác, khóa RSA. Mọi thay đổi nằm ngoài repo (VPS), nên tôi ghi lại bản sao script vào `docs/` để có dấu vết.

## 5. Cần chủ dự án quyết định trước khi làm

1. **Kênh cảnh báo**: Lark, email, hay Telegram? (VPS đã có công cụ nào thì dùng cái đó; tôi sẽ kiểm tra lúc bắt đầu và đề xuất lại nếu khác giả định.)
2. **Lịch khôi phục thử**: hằng tuần Chủ nhật 04:00 có ổn không?
3. **Có đưa `storage` lên Drive không** (mục 3.1): mặc định có, cùng gói mã hóa; nếu thư mục có dữ liệu nhạy cảm hơn dự kiến tôi sẽ báo trước.

## 6. Tiêu chí hoàn tất

- Gói đêm có `edu-pg.dump` và `storage.tgz`, kiểm `tar -t` và `rclone check` đều qua.
- Một lượt khôi phục thử chạy tay báo OK; một lượt cố ý hỏng báo lỗi đúng.
- Cảnh báo thử đến được kênh đã chọn, và tin "hồi phục" cũng đến.
- Hai script cũ và crontab cũ có bản lưu để quay lại.
