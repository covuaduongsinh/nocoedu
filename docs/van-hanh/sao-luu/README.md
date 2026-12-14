# Sao lưu NocoEdu trên VPS (bản sao các script, 14/12/2026)

Các tệp ở đây là **bản sao để lưu dấu vết**; bản chạy thật nằm trên VPS `217.15.160.118` (`/usr/local/bin/`, `/usr/local/lib/`). Kế hoạch: `docs/plans/2026-12-14-ke-hoach-hoan-thien-sao-luu-nocoedu.md`.

| Script | Lịch (giờ VN) | Việc |
| --- | --- | --- |
| `nocoedu-dsc-backup.sh` | 03:00 hằng đêm | `pg_dump` + volume storage (bỏ `logs`, `lark/node_modules`), mã hóa, đẩy Drive 30 ngày, giữ 14 ngày cục bộ |
| `nocoedu-dsc-restore-test.sh` | CN 04:00 | Khôi phục bản mới nhất vào container/mạng tạm, so số dòng, chờ `healthz` 200; kết quả ở `/srv/backups/nocoedu-dsc/KHOI-PHUC-THU.txt` |
| `nocoedu-dsc-giam-sat.sh` | 08:00 | Báo nếu quá 26 giờ không có bản mới hoặc 9 ngày không khôi phục thử |
| `dsc-canh-bao.sh` | (thư viện) | Gửi Lark qua webhook bot; mỗi loại lỗi tối đa 1 tin/12 giờ, có tin "đã hồi phục" |

**Bật cảnh báo Lark**: tạo bot tùy chỉnh trong nhóm Lark, chép URL webhook vào `/etc/dsc-sao-luu/lark-webhook` (`chmod 600`). Chưa có tệp này thì cảnh báo chỉ ghi vào log, không gửi.

**Thử giải mã bản trên Drive (mỗi quý, ở máy có khóa riêng RSA)**: lấy `edu_<thời điểm>.g2.tar`, giải tar; `khoa-phien.bin.enc` giải bằng RSA-OAEP-SHA256 với khóa riêng ra khóa phiên; `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass file:<khóa phiên> -in du-lieu.tar.gz.enc -out du-lieu.tar.gz`; đối chiếu `sha256-ban-ro.txt`.

**Khôi phục thật**: giải gói; `pg_restore --clean -d nocoedu edu-pg.dump` vào Postgres khi app đã dừng; giải `storage.tgz` vào volume `…_nocoedu-storage`.
