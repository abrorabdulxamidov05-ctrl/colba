#!/usr/bin/env bash
# Colba Target — serverga bir buyruq bilan o'rnatish (Ubuntu / Debian)
# Ishlatish:  sudo bash install.sh
# Tokenlar faqat shu serverdagi .env faylga yoziladi va hech qayerga yuborilmaydi.
set -euo pipefail

REPO="https://github.com/abrorabdulxamidov05-ctrl/colba.git"
BRANCH="${BRANCH:-claude/target-kabinet}"
DIR="/opt/colba"
APP="$DIR/colba-target"

say(){ printf "\n\033[1;36m▶ %s\033[0m\n" "$*"; }
ask(){ local v; read -r -p "$1: " v; echo "$v"; }
ask_secret(){ local v; read -r -s -p "$1: " v; echo >&2; echo "$v"; }

[ "$(id -u)" = 0 ] || { echo "sudo bilan ishga tushiring: sudo bash install.sh"; exit 1; }

say "1/6 Kerakli dasturlar (git, curl, Docker)"
apt-get update -qq && apt-get install -y -qq git curl ca-certificates >/dev/null
if ! command -v docker >/dev/null; then curl -fsSL https://get.docker.com | sh >/dev/null; fi
docker compose version >/dev/null 2>&1 || apt-get install -y -qq docker-compose-plugin >/dev/null

say "2/6 Kodni yuklash"
if [ -d "$DIR/.git" ]; then git -C "$DIR" fetch -q origin "$BRANCH" && git -C "$DIR" checkout -q "$BRANCH" && git -C "$DIR" pull -q origin "$BRANCH";
else git clone -q -b "$BRANCH" "$REPO" "$DIR"; fi
cd "$APP"

say "3/6 Sozlamalar"
if [ -f .env ]; then
  echo ".env allaqachon bor — saqlab qolinadi (qayta sozlash uchun: rm $APP/.env)"
  DOMAIN=$(grep -E '^PUBLIC_URL=' .env | sed -E 's#PUBLIC_URL=https?://##')
else
  echo "Domen — Mini App ochiladigan manzil (masalan target.colba.uz). DNS'da A-yozuv shu server IP'siga qaratilgan bo'lishi kerak."
  echo "Domen bo'lmasa, Enter bosing — vaqtinchalik tekin HTTPS manzil (Cloudflare Tunnel) beriladi."
  DOMAIN=$(ask "Domen")
  BOT_TOKEN=$(ask_secret "Telegram BOT_TOKEN (@BotFather)")
  ADMIN_IDS=$(ask "Sizning Telegram ID (@userinfobot), bir nechta bo'lsa vergul bilan")
  ANTHROPIC=$(ask_secret "ANTHROPIC_API_KEY (ixtiyoriy, Enter — o'tkazib yuborish)")
  umask 077
  cat > .env <<EOF
BOT_TOKEN=$BOT_TOKEN
PUBLIC_URL=${DOMAIN:+https://$DOMAIN}
PORT=8080
ADMIN_IDS=$ADMIN_IDS
ANTHROPIC_API_KEY=$ANTHROPIC
ANTHROPIC_MODEL=claude-sonnet-5-5
META_API_VERSION=v27.0
TZ_NAME=Asia/Tashkent
NODE_ENV=production
EOF
fi

say "4/6 Ishga tushirish (Docker)"
docker compose up -d --build

say "5/6 HTTPS"
if [ -n "${DOMAIN:-}" ]; then
  if ! command -v caddy >/dev/null; then
    apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https gnupg >/dev/null
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -qq && apt-get install -y -qq caddy >/dev/null
  fi
  grep -q "$DOMAIN" /etc/caddy/Caddyfile 2>/dev/null || printf "\n%s {\n  reverse_proxy localhost:8080\n}\n" "$DOMAIN" >> /etc/caddy/Caddyfile
  systemctl reload caddy || systemctl restart caddy
  URL="https://$DOMAIN"
else
  if ! command -v cloudflared >/dev/null; then
    curl -fsSL -o /tmp/cf.deb "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-$(dpkg --print-architecture).deb" && dpkg -i /tmp/cf.deb >/dev/null
  fi
  cat > /etc/systemd/system/colba-tunnel.service <<EOF
[Unit]
Description=Colba Target tunnel
After=network.target
[Service]
ExecStart=/usr/bin/cloudflared tunnel --no-autoupdate --url http://localhost:8080
Restart=always
[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload && systemctl enable --now colba-tunnel >/dev/null 2>&1
  sleep 8
  URL=$(journalctl -u colba-tunnel --no-pager -n 100 | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1 || true)
  if [ -n "$URL" ]; then sed -i "s#^PUBLIC_URL=.*#PUBLIC_URL=$URL#" .env && docker compose up -d >/dev/null; fi
  echo "Diqqat: tekin tunnel manzili server qayta yonganda o'zgaradi. Doimiy ishlash uchun domen ulang."
fi

say "6/6 Tekshiruv"
sleep 3
curl -fsS localhost:8080/health >/dev/null && echo "✓ Server ishlayapti" || { echo "✗ Server javob bermadi:"; docker compose logs --tail 30; exit 1; }
docker compose logs --tail 20 | grep -E "Bot ishga tushdi|BOT_TOKEN" || true

cat <<EOF

✅ Tayyor!
Mini App manzili: ${URL:-?}

Qolgan 3 qadam:
 1) @BotFather → /setmenubutton → botingiz → manzil: ${URL:-PUBLIC_URL}
 2) Botga /start yozing → «Colba Target'ni ochish» → Ko'proq → Sozlamalar:
    Meta token, kabinet ID, AmoCRM subdomen va tokenni kiriting → Saqlash → «Ulanishni tekshirish»
 3) Botni jamoa guruhiga qo'shing va guruhda /link KOD yozing (KOD sozlamalarda)

Yangilash:  sudo bash $APP/install.sh
Loglar:     cd $APP && docker compose logs -f
EOF
