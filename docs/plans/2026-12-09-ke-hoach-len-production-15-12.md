# Kế hoạch lên production thứ Ba 15/12/2026 (chồng sổ quỹ + học phí)

Trạng thái: **chờ thực hiện** (Thầy đã xác nhận ngày 09/12; lên theo lịch cố định thứ Ba).

## 1. Phạm vi

Gộp vào `main` ngày 09/12: #81, #83, #85–#92 (L2-1 … L3-5) cùng các PR GĐ0 (N-01…N-04, L1, D3-01a, D1-12, D1-03a).

Migration mới (chỉ thêm): `202612090001` … `202612090007` (sổ quỹ, khóa tháng, bảng giá, hủy phiếu, đợt thu, đã thu trước, gói 40) và các migration GĐ0 nếu có. Seed quyền mới: `edu.soQuy`, `edu.mySessions`, `edu.goiHocChuyen`. `BACKUP_VERSION` = 2.10.

Sổ quỹ chỉ tự sinh phiếu từ 01/01/2027 → bản này không đổi số liệu hiện có.

## 2. Điều kiện trước khi lên

- Hôm 15/12 không có lượt nhập Lark (DUO-80) đang chạy hoặc dự kiến; nếu có thì lùi sang 22/12.
- CI `main` xanh tại commit sẽ build.
- Thầy xác nhận lại trong ngày (một dòng) trước khi chạy bước 2.

## 3. Các bước (theo `2026-11-19-ke-hoach-cap-nhat-vps-nocoedu.md`)

1. Sao lưu vào `/root/backups/nocoedu-<thời điểm>/`: `pg_dump -Fc`, tar volume storage, tag image đang chạy `nocoedu-app:rollback-20261215`.
2. Thử trước trên bản sao: restore dump vào Postgres tạm, chạy migration bằng image mới, kiểm không lỗi.
3. `docker compose -p compose-synthesize-online-firewall-897jlk build app`, sau đó `up -d app`.
4. Theo dõi log đến khi healthy; xác nhận migration/seed xong, không có dòng `level 50`.
5. Kiểm chứng: `__nocobase_migrations` có đủ migration mới; `GET /main/api/healthz` = 200; đăng nhập bằng tài khoản Admin, kế toán, quản lý cơ sở, HLV; mở Sổ quỹ, Bảng giá, Hôm nay; số học viên/lớp khớp trước khi lên.

## 4. Hoàn tác

1. `docker tag nocoedu-app:rollback-20261215 nocoedu-app:main` rồi `up -d app`.
2. Nếu migration làm hỏng dữ liệu: dừng app, `pg_restore --clean` từ bản dump bước 1, rồi chạy image cũ.

## 5. Việc Thầy cần làm

- T1: nhập số dư quỹ đầu kỳ (tiền mặt, ngân hàng cuối 31/12) trước 08/01.
- Trả lời các câu hỏi mở: trao quà sớm, màu `#F5A623` trên biên nhận, lưu lượt in, KPI "quay lại sau 30 ngày".
