import fs from 'node:fs'; import crypto from 'node:crypto';
const k = JSON.parse(fs.readFileSync(process.env.KEY, 'utf8'));
const now = Math.floor(Date.now()/1000);
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const head = b64({typ:'JWT', alg:'PS256', kid:k.id}), body = b64({aud:'https://iam.api.cloud.yandex.net/iam/v1/tokens', iss:k.service_account_id, iat:now, exp:now+3600});
const sig = crypto.sign('sha256', Buffer.from(head+'.'+body), {key:k.private_key, padding:crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength:32}).toString('base64url');
const r = await fetch('https://iam.api.cloud.yandex.net/iam/v1/tokens', {method:'POST', body: JSON.stringify({jwt: head+'.'+body+'.'+sig})});
const j = await r.json(); if (!j.iamToken) { console.error(JSON.stringify(j)); process.exit(1); }
fs.writeFileSync('/root/ycd/token', j.iamToken, {mode:0o600});
console.log('sa', k.service_account_id);
