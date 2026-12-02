// Развёртывание id.dilyakhakimova.com через REST API Yandex Cloud (без yc). Повторный запуск безопасен.
import fs from 'node:fs'; import crypto from 'node:crypto'; import {execSync} from 'node:child_process';
const K = process.env.KEYS || '/mnt/user-data/uploads/eduAI-локально/_keys', F = 'b1gubt0nkdk3uphklq86', SRC = '/home/claude/review-wt/id';
const ST = '/root/ycd/state.json', state = fs.existsSync(ST) ? JSON.parse(fs.readFileSync(ST, 'utf8')) : {};
const save = () => fs.writeFileSync(ST, JSON.stringify(state, null, 1), {mode: 0o600});
const line = (f, n) => fs.readFileSync(`${K}/${f}`, 'utf8').split(/\r?\n/)[n].trim();
const [AK, AS, YA_ID, YA_SECRET] = [line('static-key.txt', 0), line('static-key.txt', 1), line('yandex-oauth.txt', 0), line('yandex-oauth.txt', 1)];
const SA = JSON.parse(fs.readFileSync(`${K}/authorized_key.json`, 'utf8')).service_account_id;
const T = fs.readFileSync('/root/ycd/token', 'utf8').trim();
async function api(method, url, body){
  const r = await fetch(url, {method, headers: {authorization: 'Bearer ' + T, 'content-type': 'application/json'}, body: body ? JSON.stringify(body) : undefined});
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = {raw: t}; }
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status} ${t.slice(0, 400)}`);
  return j;
}
async function wait(op){
  for (let i = 0; i < 120 && !op.done; i++){ await new Promise(r => setTimeout(r, 5000)); op = await api('GET', 'https://operation.api.cloud.yandex.net/operations/' + op.id); }
  if (op.error) throw new Error('operation: ' + JSON.stringify(op.error)); return op;
}
const step = s => console.log('\n== ' + s);

step('1. YDB serverless «id»');
const DBU = 'https://ydb.api.cloud.yandex.net/ydb/v1/databases';
let db = ((await api('GET', `${DBU}?folderId=${F}`)).databases || []).find(d => d.name === 'id');
if (!db){ const op = await wait(await api('POST', DBU, {folderId: F, name: 'id', serverlessDatabase: {}})); db = op.response; }
for (let i = 0; i < 60 && db.status !== 'RUNNING'; i++){ console.log('база:', db.status); await new Promise(r => setTimeout(r, 10000)); db = await api('GET', `${DBU}/${db.id}`); }
state.db = db.id; state.docapi = db.documentApiEndpoint; save(); console.log('Document API:', state.docapi);

step('2. Таблицы');
const {DynamoDBClient, CreateTableCommand, ListTablesCommand} = await import('/root/ycd/node_modules/@aws-sdk/client-dynamodb/dist-cjs/index.js');
const dd = new DynamoDBClient({region: 'ru-central1', endpoint: state.docapi, credentials: {accessKeyId: AK, secretAccessKey: AS}});
const have = new Set((await dd.send(new ListTablesCommand({}))).TableNames || []);
for (const t of ['people', 'logins', 'codes', 'sessions']){
  if (have.has(t)){ console.log('есть', t); continue; }
  await dd.send(new CreateTableCommand({TableName: t, AttributeDefinitions: [{AttributeName: 'k', AttributeType: 'S'}], KeySchema: [{AttributeName: 'k', KeyType: 'HASH'}], BillingMode: 'PAY_PER_REQUEST'}));
  console.log('создана', t);
}

step('3. PASS_SECRET');
if (!state.pass){ state.pass = crypto.randomBytes(36).toString('base64url'); save(); console.log('создан'); } else console.log('есть');

step('4. Lockbox «id-secrets»');
const LB = 'https://lockbox.api.cloud.yandex.net/lockbox/v1/secrets';
const entries = [['PASS_SECRET', state.pass], ['YANDEX_CLIENT_SECRET', YA_SECRET], ['AWS_ACCESS_KEY_ID', AK], ['AWS_SECRET_ACCESS_KEY', AS]].map(([key, textValue]) => ({key, textValue}));
let sec = ((await api('GET', `${LB}?folderId=${F}`)).secrets || []).find(s => s.name === 'id-secrets');
if (!sec){ sec = (await wait(await api('POST', LB, {folderId: F, name: 'id-secrets', versionPayloadEntries: entries}))).response; console.log('создан'); }
else { await wait(await api('POST', `${LB}/${sec.id}:addVersion`, {payloadEntries: entries})); console.log('новая версия'); }
sec = await api('GET', `${LB}/${sec.id}`); state.secret = sec.id; state.secretVersion = sec.currentVersion.id; save();

step('5. Функция «id»');
const FU = 'https://serverless-functions.api.cloud.yandex.net/functions/v1';
let fn = ((await api('GET', `${FU}/functions?folderId=${F}`)).functions || []).find(x => x.name === 'id-login');
if (!fn) fn = (await wait(await api('POST', `${FU}/functions`, {folderId: F, name: 'id-login', description: 'Вход dilyakhakimova.com: почта, имя, согласие — только здесь'}))).response;
state.fn = fn.id; save();
execSync(`rm -f /root/ycd/id.zip && cd ${SRC} && zip -q /root/ycd/id.zip core.js index.js store.js mail.js package.json`);
const content = fs.readFileSync('/root/ycd/id.zip').toString('base64');
const env = {SITE_ORIGIN: 'https://dilyakhakimova.com', SITE_ORIGINS: 'https://dilyakhakimova.com,https://review.dilyakhakimova.pages.dev',
  ID_ORIGIN: 'https://id.dilyakhakimova.com', YDB_DOCAPI_ENDPOINT: state.docapi, YANDEX_CLIENT_ID: YA_ID, POSTBOX_FROM: 'Диля Хакимова <hello@dilyakhakimova.com>'};
const secrets = ['PASS_SECRET', 'YANDEX_CLIENT_SECRET', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY'].map(k => ({id: state.secret, versionId: state.secretVersion, key: k, environmentVariable: k}));
const ver = await wait(await api('POST', `${FU}/versions`, {functionId: fn.id, runtime: 'nodejs22', entrypoint: 'index.handler',
  resources: {memory: String(256 * 1024 * 1024)}, executionTimeout: '15s', serviceAccountId: SA, content, environment: env, secrets}));
console.log('версия', ver.response && ver.response.id);

step('6. API Gateway «id»');
const GU = 'https://serverless-apigateway.api.cloud.yandex.net/apigateways/v1/apigateways';
const integ = `x-yc-apigateway-integration: {type: cloud_functions, function_id: ${fn.id}, service_account_id: ${SA}}`;
const spec = `openapi: 3.0.0
info: {title: id, version: 1.0.0}
paths:
  /:
    x-yc-apigateway-any-method:
      ${integ}
  /{path+}:
    x-yc-apigateway-any-method:
      parameters: [{name: path, in: path, required: false, schema: {type: string}}]
      ${integ}
`;
let gw = ((await api('GET', `${GU}?folderId=${F}`)).apiGateways || []).find(g => g.name === 'id-login');
if (!gw) gw = (await wait(await api('POST', GU, {folderId: F, name: 'id-login', openapiSpec: spec}))).response;
else await wait(await api('PATCH', `${GU}/${gw.id}`, {updateMask: 'openapiSpec', openapiSpec: spec}));
gw = await api('GET', `${GU}/${gw.id}`); state.gw = gw.id; state.gwHost = gw.domain; save(); console.log('шлюз https://' + gw.domain);

step('7. Сертификат id.dilyakhakimova.com');
const CU = 'https://certificate-manager.api.cloud.yandex.net/certificate-manager/v1/certificates';
let cert = ((await api('GET', `${CU}?folderId=${F}`)).certificates || []).find(c => c.name === 'id-domain');
if (!cert) cert = (await wait(await api('POST', `${CU}/requestNew`, {folderId: F, name: 'id-domain', domains: ['id.dilyakhakimova.com'], challengeType: 'DNS'}))).response;
await new Promise(r => setTimeout(r, 5000));
cert = await api('GET', `${CU}/${cert.id}?view=FULL`); state.cert = cert.id; save();
console.log('статус:', cert.status);
for (const c of cert.challenges || []) if (c.dnsChallenge) console.log('DNS:', c.dnsChallenge.type, c.dnsChallenge.name, '→', c.dnsChallenge.value);
console.log('CNAME id →', state.gwHost);
