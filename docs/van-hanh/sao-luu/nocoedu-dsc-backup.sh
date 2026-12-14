#!/usr/bin/env bash
# Sao luu NocoEdu Duong Sinh tren VPS: pg_dump PostgreSQL (compose Dokploy) + SQLite cu neu con -> gdrive-dsc
# Doi 12/11/2026: app da chuyen sang PostgreSQL; truoc do script chi sao luu edu.sqlite cu (dung yen tu 09/11).
set -euo pipefail
umask 077
. /usr/local/lib/dsc-canh-bao.sh
STORAGE_VOLUME="${STORAGE_VOLUME:-compose-synthesize-online-firewall-897jlk_nocoedu-storage}"

DEST="${DEST:-/srv/backups/nocoedu-dsc}"
KEEP_DAYS="${KEEP_DAYS:-14}"
REMOTE="${REMOTE-dsc-drive:NocoEdu-DSC-backups-ma-hoa}"  # REMOTE= (rong) la khong day len Drive
REMOTE_KEEP_DAYS="${REMOTE_KEEP_DAYS:-30}"
MIN_KEEP="${MIN_KEEP:-14}"
PUBKEY="${PUBKEY:-/etc/dsc-sao-luu/khoa-cong-khai-sao-luu.pem}"  # khoa rieng chi co tren may Thay

exec 9>/var/lock/nocoedu-dsc-backup.lock
flock -n 9 || { echo "$(date -Is) dang co luot sao luu khac, bo qua"; exit 0; }

STAMP=$(date +%Y-%m-%d_%H%M)
TMP_DIR=$(mktemp -d)
OUT_DIR=$(mktemp -d)
KEY_FILE=$(mktemp -p /dev/shm)
# Ghi ket qua luot chay vao TRANG-THAI.txt de giam sat doc duoc (08/12/2026).
finish() {
  rc=$?
  rm -rf "$TMP_DIR" "$OUT_DIR"
  rm -f "$KEY_FILE"
  if [ "$rc" -eq 0 ]; then st=OK; canh_bao_ok sao-luu "Sao luu dem da chay lai binh thuong."
  else st="THAT BAI (ma $rc)"; echo "$(date -Is) SAO LUU THAT BAI (ma $rc)"; canh_bao sao-luu "Sao luu dem THAT BAI (ma $rc). Xem /var/log/nocoedu-dsc-backup.log"; fi
  echo "$(date -Is) $st" > "$DEST/TRANG-THAI.txt" || true
}
trap finish EXIT

mkdir -p "$DEST"
chmod 700 "$DEST"

PG_PROJECT="${PG_PROJECT:-compose-synthesize-online-firewall-897jlk}"
PG_USER="${PG_USER:-nocoedu}"
PG_DB="${PG_DB:-nocoedu}"
SQLITE_PATH="/srv/nocoedu-dsc/storage/edu.sqlite"
CONFIG_PATH="/srv/nocoedu-dsc/config.yml"

# PostgreSQL: tim container theo nhan compose de khong phu thuoc ten container.
PG_CONTAINER=$(docker ps --filter "label=com.docker.compose.project=${PG_PROJECT}" --filter "label=com.docker.compose.service=db" --format '{{.Names}}' | head -n1)
[ -n "$PG_CONTAINER" ] || { echo "$(date -Is) LOI: Khong tim thay container PostgreSQL cua ${PG_PROJECT}"; exit 1; }
docker exec "$PG_CONTAINER" pg_dump -U "$PG_USER" -d "$PG_DB" -Fc > "$TMP_DIR/edu-pg.dump"
# Kiem tra file doc duoc va co du lieu bang truoc khi coi la thanh cong.
TABLES=$(docker exec -i "$PG_CONTAINER" pg_restore -l < "$TMP_DIR/edu-pg.dump" | grep -c "TABLE DATA" || true)
[ "$TABLES" -gt 0 ] || { echo "$(date -Is) LOI: pg_dump khong co bang du lieu"; exit 1; }

# SQLite cu (neu con): giu de doi chieu, khong con la nguon chinh.
if [ -f "$SQLITE_PATH" ]; then
  cp "$SQLITE_PATH" "$TMP_DIR/edu.sqlite.legacy"
fi

if [ -f "$CONFIG_PATH" ]; then
  cp "$CONFIG_PATH" "$TMP_DIR/config.yml"
fi

# Volume storage cua app (config.yml, jobs, lark/package*.json); bo logs va lark/node_modules (dung lai duoc).
docker run --rm -v "${STORAGE_VOLUME}:/s:ro" -v "$TMP_DIR:/o" alpine   tar czf /o/storage.tgz -C /s --exclude=./logs --exclude=./lark/node_modules .
[ -s "$TMP_DIR/storage.tgz" ] && tar -tzf "$TMP_DIR/storage.tgz" ./config.yml >/dev/null   || { echo "$(date -Is) LOI: storage.tgz rong hoac thieu config.yml"; exit 1; }

tar -czf "$DEST/.edu_${STAMP}.tar.gz.part" -C "$TMP_DIR" .
mv "$DEST/.edu_${STAMP}.tar.gz.part" "$DEST/edu_${STAMP}.tar.gz"

tar -tzf "$DEST/edu_${STAMP}.tar.gz" > /dev/null

(cd "$DEST" && sha256sum "edu_${STAMP}.tar.gz" > "edu_${STAMP}.tar.gz.sha256")

# Xoa ban cu qua KEEP_DAYS nhung luon giu it nhat MIN_KEEP ban moi nhat.
find "$DEST" -maxdepth 1 -type f -name 'edu_*.tar.gz' | sort | head -n -"$MIN_KEEP" | while read -r f; do
  find "$f" -mtime +"$KEEP_DAYS" -delete
  [ -e "$f" ] || rm -f "$f.sha256"
done

FILE_SIZE=$(du -h "$DEST/edu_${STAMP}.tar.gz" | cut -f1)
echo "$(date -Is) sao luu NocoEdu thanh cong: edu_${STAMP}.tar.gz ($FILE_SIZE, ${TABLES} bang co du lieu)"

if [ -n "$REMOTE" ]; then
  # Chi day ban DA MA HOA (cung cach G2): khoa phien ngau nhien, AES-256-CBC pbkdf2 200k; boc bang RSA-4096 OAEP-SHA256.
  B="$OUT_DIR/b"; ENC="edu_${STAMP}.g2.tar"; mkdir "$B"
  openssl rand -hex 32 | tr -d '\r\n' > "$KEY_FILE"
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$KEY_FILE" -in "$DEST/edu_${STAMP}.tar.gz" -out "$B/du-lieu.tar.gz.enc"
  openssl pkeyutl -encrypt -pubin -inkey "$PUBKEY" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in "$KEY_FILE" -out "$B/khoa-phien.bin.enc"
  # Giai ma nguoc bang khoa phien de chac ban ma hoa doc duoc truoc khi day.
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$KEY_FILE" -in "$B/du-lieu.tar.gz.enc" | cmp - "$DEST/edu_${STAMP}.tar.gz"
  rm -f "$KEY_FILE"
  sha256sum "$DEST/edu_${STAMP}.tar.gz" | awk '{print $1"  du-lieu.tar.gz"}' > "$B/sha256-ban-ro.txt"
  (cd "$B" && sha256sum du-lieu.tar.gz.enc khoa-phien.bin.enc > sha256-ban-ma-hoa.txt)
  tar -cf "$OUT_DIR/$ENC" -C "$B" .
  rm -rf "$B"
  if rclone copy "$OUT_DIR" "$REMOTE" --include "$ENC" --log-level ERROR \
     && rclone check "$OUT_DIR" "$REMOTE" --include "$ENC" --one-way --log-level ERROR; then
    # Chi xoay vong ban ma hoa; khong dung toi tep khac.
    rclone delete "$REMOTE" --include 'edu_*.g2.tar' --min-age "${REMOTE_KEEP_DAYS}d" --log-level ERROR || true
    echo "$(date -Is) da day ban ma hoa ${ENC} len ${REMOTE} (giu ${REMOTE_KEEP_DAYS} ngay)"
  else
    echo "$(date -Is) LOI: khong day duoc len ${REMOTE}; ban sao cuc bo van con o ${DEST}"
    exit 2
  fi
fi
