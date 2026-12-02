#!/usr/bin/env bash
# Второй шаг: после того как DNS-записи из setup.sh добавлены в Cloudflare —
# ждём выпуска сертификата и привязываем адрес id.dilyakhakimova.com к шлюзу.
set -euo pipefail
KEYS="$HOME/eduAI-локально/_keys"; source "$KEYS/id-deploy-state.env"
Y="yc --folder-id $FOLDER_ID"
js(){ node -pe "const o=JSON.parse(require('fs').readFileSync(0));$1"; }
for i in $(seq 1 60); do
  ST=$($Y certificate-manager certificate get --id "$CERT_ID" --format json | js 'o.status')
  echo "сертификат: $ST"; [ "$ST" = ISSUED ] && break; sleep 20
done
[ "$ST" = ISSUED ] || { echo "Сертификат ещё не выпущен. Проверь DNS-запись для _acme-challenge и запусти снова позже."; exit 1; }
$Y serverless api-gateway add-domain --id "$GW_ID" --domain id.dilyakhakimova.com --certificate-id "$CERT_ID" >/dev/null 2>&1 || echo "(домен, возможно, уже привязан)"
sleep 10
curl -s -o /dev/null -w "https://id.dilyakhakimova.com/profile → HTTP %{http_code} (401 — всё работает)\n" https://id.dilyakhakimova.com/profile || echo "адрес пока не отвечает — DNS может обновляться до 10–15 минут, проверь позже"
echo; echo "Готово. Теперь в Cloudflare Pages (проект сайта) → Settings → Variables and secrets добавить:"
echo "  ID_ORIGIN   = https://id.dilyakhakimova.com   (тип Text)"
echo "  PASS_SECRET = содержимое файла $KEYS/pass-secret.txt   (тип Secret)"
echo "и пересобрать сайт (Deployments → Retry). Пришли Claude этот вывод."
