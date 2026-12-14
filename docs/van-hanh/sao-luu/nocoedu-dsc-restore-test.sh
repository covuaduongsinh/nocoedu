#!/usr/bin/env bash
# Khoi phuc thu ban sao luu NocoEdu moi nhat vao container/mang tam. KHONG dung toi DB va volume that.
set -uo pipefail
umask 077
. /usr/local/lib/dsc-canh-bao.sh
DEST="${DEST:-/srv/backups/nocoedu-dsc}"
PROJ=compose-synthesize-online-firewall-897jlk
COMPOSE_DIR=/etc/dokploy/compose/$PROJ/code
N=nocoedu-rt-net; DBC=nocoedu-rt-db; APPC=nocoedu-rt-app; VOL=nocoedu-rt-storage
W=$(mktemp -d)
exec 9>/var/lock/nocoedu-dsc-restore-test.lock
flock -n 9 || { echo "$(date -Is) dang chay, bo qua"; exit 0; }
don_dep() { docker rm -f $DBC $APPC >/dev/null 2>&1; docker network rm $N >/dev/null 2>&1; docker volume rm $VOL >/dev/null 2>&1; rm -rf "$W"; }
KQ=""
fail() { KQ="THAT BAI: $1"; echo "$(date -Is) $KQ"; echo "$(date -Is) $KQ" > "$DEST/KHOI-PHUC-THU.txt"
  canh_bao khoi-phuc-thu "Khoi phuc thu ban sao luu THAT BAI: $1. Xem /var/log/nocoedu-dsc-restore-test.log"; don_dep; exit 1; }
trap 'don_dep' EXIT
docker rm -f $DBC $APPC >/dev/null 2>&1; docker network rm $N >/dev/null 2>&1; docker volume rm $VOL >/dev/null 2>&1

avail=$(free -m | awk '/^Mem:/{print $7}')
[ "${avail:-0}" -ge 3000 ] || { echo "$(date -Is) RAM kha dung ${avail}MB < 3000, bo qua tuan nay"; exit 0; }

F=$(ls -t "$DEST"/edu_*.tar.gz 2>/dev/null | head -1)
[ -n "$F" ] || fail "khong co ban sao luu nao"
(cd "$DEST" && sha256sum -c "$(basename "$F").sha256" >/dev/null) || fail "sha256 sai: $(basename "$F")"
tar -xzf "$F" -C "$W" ./edu-pg.dump ./storage.tgz || fail "giai nen khong duoc $(basename "$F")"

set -a; . "$COMPOSE_DIR/.env"; set +a
docker network create $N >/dev/null && docker volume create $VOL >/dev/null || fail "khong tao duoc mang/volume tam"
docker run --rm -v $VOL:/s -v "$W:/b:ro" alpine tar xzf /b/storage.tgz -C /s || fail "giai nen storage.tgz"
docker run -d --name $DBC --network $N -e POSTGRES_DB="$DB_DATABASE" -e POSTGRES_USER="$DB_USERNAME" -e POSTGRES_PASSWORD="$DB_PASSWORD" postgres:16-alpine >/dev/null || fail "khong chay duoc postgres tam"
i=0; until docker exec $DBC pg_isready -U "$DB_USERNAME" -d "$DB_DATABASE" >/dev/null 2>&1; do i=$((i+1)); [ $i -gt 60 ] && fail "postgres tam khong len"; sleep 2; done
sleep 3
docker exec -i $DBC pg_restore -U "$DB_USERNAME" -d "$DB_DATABASE" --no-owner --exit-on-error < "$W/edu-pg.dump" >/dev/null 2>"$W/pgr.err" || fail "pg_restore loi: $(head -c 200 "$W/pgr.err")"

q() { docker exec $1 psql -U "$DB_USERNAME" -d "$DB_DATABASE" -Atc "$2" 2>/dev/null; }
for t in edu_hoc_vien edu_thanh_toan edu_goi_hoc edu_diem_danh; do
  real=$(q $PROJ-db-1 "select count(*) from $t"); rest=$(q $DBC "select count(*) from $t")
  [ -n "$real" ] && [ -n "$rest" ] || fail "khong dem duoc bang $t"
  # Ban dem cu hon DB that mot chut; lech qua 2% (hoac 5 dong) la bat thuong.
  diff=$(( real > rest ? real - rest : rest - real )); lim=$(( real / 50 )); [ $lim -ge 5 ] || lim=5
  [ "$diff" -le "$lim" ] || fail "bang $t lech: that=$real khoi phuc=$rest"
  KQ="$KQ $t=$rest/$real"
done

docker run -d --name $APPC --network $N --memory 1200m \
  -e TZ=Asia/Ho_Chi_Minh -e APP_BASE_PATH=/main -e APP_CONFIG_FILE=/app/storage/config.yml \
  -e APP_PUBLIC_ORIGIN=http://localhost -e DB_DIALECT=postgres -e DB_HOST=$DBC -e DB_PORT=5432 \
  -e DB_DATABASE="$DB_DATABASE" -e DB_USERNAME="$DB_USERNAME" -e DB_PASSWORD="$DB_PASSWORD" \
  -e SECRETS_KEYS="$SECRETS_KEYS" -e INITIAL_ADMIN_USERNAME="$INITIAL_ADMIN_USERNAME" -e INITIAL_ADMIN_EMAIL="$INITIAL_ADMIN_EMAIL" \
  -e INITIAL_ADMIN_PASSWORD="$INITIAL_ADMIN_PASSWORD" -e NODE_OPTIONS=--max-old-space-size=1024 \
  -e LARK_APP_ID= -e LARK_APP_SECRET= -e EDU_CRM_WEBHOOK_TOKEN= \
  -v $VOL:/app/storage nocoedu-app:main \
  sh -c '[ -f "$APP_CONFIG_FILE" ] || cp /app/config.example.yml "$APP_CONFIG_FILE"; exec node dist/server/standalone.js' >/dev/null || fail "khong chay duoc app tam"
ok=0; i=0
while [ $i -lt 60 ]; do
  i=$((i+1)); sleep 4
  docker exec $APPC node -e "fetch('http://127.0.0.1:13000/main/api/healthz').then(r=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1 && { ok=1; break; }
  docker ps -q -f name=$APPC | grep -q . || break
done
[ $ok -eq 1 ] || { docker logs $APPC 2>&1 | tail -40 > "$DEST/KHOI-PHUC-THU-log.txt"; false; } || fail "app tam khong len healthz: $(docker logs $APPC 2>&1 | grep -E '\"level\":(50|60)' | head -1 | cut -c1-160)"
errs=$(docker logs $APPC 2>&1 | grep -cE '"level":(50|60)')
[ "$errs" -eq 0 ] || fail "app tam co $errs dong log loi"

echo "$(date -Is) OK ban=$(basename "$F") $KQ healthz=200" | tee "$DEST/KHOI-PHUC-THU.txt"
canh_bao_ok khoi-phuc-thu "Khoi phuc thu da chay lai binh thuong."
