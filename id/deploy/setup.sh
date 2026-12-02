#!/usr/bin/env bash
# Развёртывание российского сервиса входа id.dilyakhakimova.com в Yandex Cloud — с компьютера Дили.
# Запуск:  bash ~/eduAI-локально/id-deploy/deploy/setup.sh
# Нужно: утилита yc (после `yc init`), node 18+ и npm, ключи в ~/eduAI-локально/_keys/
#   static-key.txt      — 2 строки: идентификатор и секрет статического ключа сервисного аккаунта id-service
#   yandex-oauth.txt    — 2 строки: ClientID и Client secret приложения Яндекс ID
# Скрипт можно запускать повторно: уже созданное он находит и не создаёт заново.
# В конце печатает DNS-запись для сертификата — её добавить в Cloudflare, потом запустить domain.sh.
set -euo pipefail

FOLDER=dilyakhakimova
SA=id-service
KEYS="$HOME/eduAI-локально/_keys"
HERE="$(cd "$(dirname "$0")/.." && pwd)"          # папка с кодом сервиса (core.js, index.js, …)
STATE="$KEYS/id-deploy-state.env"                 # сюда пишем найденные идентификаторы
say(){ printf '\n\033[1m== %s\033[0m\n' "$*"; }
die(){ printf '\n\033[31mОШИБКА: %s\033[0m\n' "$*"; exit 1; }

say "0. Проверки"
command -v yc >/dev/null || die "нет yc. Установи: curl -sSL https://storage.yandexcloud.net/yandexcloud-yc/install.sh | bash, перезапусти терминал, сделай yc init"
command -v node >/dev/null && command -v npm >/dev/null || die "нет node/npm. Установи Node.js 20+ с nodejs.org (кнопка LTS) и запусти снова"
[ -s "$KEYS/static-key.txt" ] || die "нет $KEYS/static-key.txt"
[ -s "$KEYS/yandex-oauth.txt" ] || die "нет $KEYS/yandex-oauth.txt"
AK_ID=$(sed -n 1p "$KEYS/static-key.txt" | tr -d '[:space:]'); AK_SECRET=$(sed -n 2p "$KEYS/static-key.txt" | tr -d '[:space:]')
YA_ID=$(sed -n 1p "$KEYS/yandex-oauth.txt" | tr -d '[:space:]'); YA_SECRET=$(sed -n 2p "$KEYS/yandex-oauth.txt" | tr -d '[:space:]')
[ -n "$AK_ID" ] && [ -n "$AK_SECRET" ] && [ -n "$YA_ID" ] && [ -n "$YA_SECRET" ] || die "в файлах ключей должно быть по 2 непустые строки"
FOLDER_ID=$(yc resource-manager folder get --name "$FOLDER" --format json | node -pe 'JSON.parse(require("fs").readFileSync(0)).id') || die "не нашёл каталог $FOLDER — проверь yc init (облако cloud-dil-khakimova)"
Y="yc --folder-id $FOLDER_ID"
SA_ID=$($Y iam service-account get --name "$SA" --format json | node -pe 'JSON.parse(require("fs").readFileSync(0)).id')
echo "каталог $FOLDER_ID, сервисный аккаунт $SA_ID"
js(){ node -pe "const o=JSON.parse(require('fs').readFileSync(0));$1"; }

say "1. База YDB (serverless) 'id'"
$Y ydb database get id >/dev/null 2>&1 || $Y ydb database create id --serverless --async >/dev/null
for i in $(seq 1 60); do ST=$($Y ydb database get id --format json | js 'o.status'); [ "$ST" = RUNNING ] && break; echo "ждём базу: $ST"; sleep 10; done
DOCAPI=$($Y ydb database get id --format json | js 'o.document_api_endpoint')
echo "Document API: $DOCAPI"

say "2. Таблицы people, logins, codes, sessions (ключ k)"
TMP=$(mktemp -d); ( cd "$TMP" && npm init -y >/dev/null && npm i --silent @aws-sdk/client-dynamodb@3 >/dev/null )
AWS_ACCESS_KEY_ID="$AK_ID" AWS_SECRET_ACCESS_KEY="$AK_SECRET" DOCAPI="$DOCAPI" NODE_PATH="$TMP/node_modules" node -e '
const {DynamoDBClient, CreateTableCommand, ListTablesCommand} = require("@aws-sdk/client-dynamodb");
const c = new DynamoDBClient({region: "ru-central1", endpoint: process.env.DOCAPI});
(async () => {
  const have = new Set((await c.send(new ListTablesCommand({}))).TableNames || []);
  for (const t of ["people", "logins", "codes", "sessions"]) {
    if (have.has(t)) { console.log("есть:", t); continue; }
    await c.send(new CreateTableCommand({TableName: t, AttributeDefinitions: [{AttributeName: "k", AttributeType: "S"}],
      KeySchema: [{AttributeName: "k", KeyType: "HASH"}], BillingMode: "PAY_PER_REQUEST"}));
    console.log("создана:", t);
  }
})().catch(e => { console.error(e.name, e.message); process.exit(1); });'
rm -rf "$TMP"

say "3. Общий секрет сайта и сервиса входа (PASS_SECRET)"
if [ ! -s "$KEYS/pass-secret.txt" ]; then openssl rand -base64 48 | tr -d '\n=+/' | cut -c1-48 > "$KEYS/pass-secret.txt"; echo "создан $KEYS/pass-secret.txt"; else echo "уже есть"; fi
PASS=$(cat "$KEYS/pass-secret.txt")

say "4. Секрет Lockbox 'id-secrets'"
PAYLOAD=$(PASS="$PASS" YA="$YA_SECRET" AK="$AK_ID" AS="$AK_SECRET" node -pe 'JSON.stringify([
  {key: "PASS_SECRET", text_value: process.env.PASS}, {key: "YANDEX_CLIENT_SECRET", text_value: process.env.YA},
  {key: "AWS_ACCESS_KEY_ID", text_value: process.env.AK}, {key: "AWS_SECRET_ACCESS_KEY", text_value: process.env.AS}])')
if $Y lockbox secret get --name id-secrets >/dev/null 2>&1; then
  $Y lockbox secret add-version --name id-secrets --payload "$PAYLOAD" >/dev/null; echo "обновлён"
else $Y lockbox secret create --name id-secrets --payload "$PAYLOAD" >/dev/null; echo "создан"; fi
SEC_ID=$($Y lockbox secret get --name id-secrets --format json | js 'o.id')

say "5. Функция 'id'"
$Y serverless function get --name id >/dev/null 2>&1 || $Y serverless function create --name id >/dev/null
FN_ID=$($Y serverless function get --name id --format json | js 'o.id')
BUILD=$(mktemp -d); cp "$HERE"/{core.js,index.js,store.js,mail.js,package.json} "$BUILD/"
sec(){ echo "environment-variable=$1,id=$SEC_ID,key=$1"; }
$Y serverless function version create --function-name id --runtime nodejs22 --entrypoint index.handler \
  --memory 256m --execution-timeout 15s --source-path "$BUILD" --service-account-id "$SA_ID" \
  --environment "SITE_ORIGIN=https://dilyakhakimova.com,ID_ORIGIN=https://id.dilyakhakimova.com,YDB_DOCAPI_ENDPOINT=$DOCAPI,YANDEX_CLIENT_ID=$YA_ID,POSTBOX_FROM=hello@dilyakhakimova.com" \
  --secret "$(sec PASS_SECRET)" --secret "$(sec YANDEX_CLIENT_SECRET)" --secret "$(sec AWS_ACCESS_KEY_ID)" --secret "$(sec AWS_SECRET_ACCESS_KEY)" >/dev/null
rm -rf "$BUILD"; echo "версия функции выложена"

say "6. API Gateway 'id' — все адреса в функцию"
SPEC=$(mktemp); cat > "$SPEC" <<EOF
openapi: 3.0.0
info: {title: id, version: 1.0.0}
paths:
  /:
    x-yc-apigateway-any-method:
      x-yc-apigateway-integration: {type: cloud_functions, function_id: $FN_ID, service_account_id: $SA_ID}
  /{path+}:
    x-yc-apigateway-any-method:
      parameters: [{name: path, in: path, required: false, schema: {type: string}}]
      x-yc-apigateway-integration: {type: cloud_functions, function_id: $FN_ID, service_account_id: $SA_ID}
EOF
if $Y serverless api-gateway get --name id >/dev/null 2>&1; then $Y serverless api-gateway update --name id --spec "$SPEC" >/dev/null
else $Y serverless api-gateway create --name id --spec "$SPEC" >/dev/null; fi
rm -f "$SPEC"
GW_ID=$($Y serverless api-gateway get --name id --format json | js 'o.id')
GW_HOST=$($Y serverless api-gateway get --name id --format json | js 'o.domain')
echo "шлюз: https://$GW_HOST"
curl -s -o /dev/null -w "проверка шлюза /profile: HTTP %{http_code} (401 — это нормально: никто не вошёл)\n" "https://$GW_HOST/profile" || true

say "7. Сертификат для id.dilyakhakimova.com"
$Y certificate-manager certificate get --name id-domain >/dev/null 2>&1 || $Y certificate-manager certificate request --name id-domain --domains id.dilyakhakimova.com --challenge dns >/dev/null
sleep 5
CERT_ID=$($Y certificate-manager certificate get --name id-domain --format json | js 'o.id')
cat > "$STATE" <<EOF
FOLDER_ID=$FOLDER_ID
SA_ID=$SA_ID
DOCAPI=$DOCAPI
SEC_ID=$SEC_ID
FN_ID=$FN_ID
GW_ID=$GW_ID
GW_HOST=$GW_HOST
CERT_ID=$CERT_ID
EOF
echo; echo "ДОБАВЬ В CLOUDFLARE (dilyakhakimova.com → DNS → Records → Add record), прокси ВЫКЛЮЧЕН (серое облако):"
$Y certificate-manager certificate get --name id-domain --full --format json | js '(o.challenges || []).filter(c => c.dns_challenge).map(c => "  Type " + c.dns_challenge.type + "   Name " + c.dns_challenge.name.replace(/\.?dilyakhakimova\.com\.?$/, "") + "   Content " + c.dns_challenge.value).join("\n") || "  (запись для сертификата ещё не готова — запусти скрипт ещё раз через минуту)"'
echo "  Type CNAME   Name id   Content $GW_HOST   "
say "Готово. Пришли Claude весь вывод (секретов в нём нет). После DNS-записей — bash $(dirname "$0")/domain.sh"
