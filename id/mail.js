// Письма с кодом входа. postboxMail — Yandex Cloud Postbox (API совместим с Amazon SES v2), регион Россия.
// env: POSTBOX_FROM ('Котейка <hello@dilyakhakimova.com>'), AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY (роль postbox.sender).

// kind: 'reg' — подтверждение почты при регистрации, иначе — смена пароля
export function letter(code, kind){
  const reg = kind === 'reg';
  const what = reg ? 'Код подтверждения почты' : 'Код для смены пароля';
  const tail = reg ? 'Он действует 10 минут. Если ты не регистрировался на dilyakhakimova.com, просто удали это письмо.'
                   : 'Он действует 10 минут. Если ты не просил сменить пароль, просто удали это письмо — пароль останется прежним.';
  const subject = `${what}: ${code}`;
  const text = `${what} на dilyakhakimova.com: ${code}\n\n${tail}`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1f2a44">
<p>${what} на dilyakhakimova.com:</p>
<p style="font-size:32px;letter-spacing:6px;font-weight:bold;margin:16px 0">${code}</p>
<p>${tail}</p></div>`;
  return {subject, text, html};
}

export function memoryMail(){
  const sent = [];
  return {sent, async sendCode(to, code, kind){ sent.push({to, code, kind, ...letter(code, kind)}); }};
}

export async function postboxMail(env){
  const {SESv2Client, SendEmailCommand} = await import('@aws-sdk/client-sesv2');
  const ses = new SESv2Client({region: 'ru-central1', endpoint: 'https://postbox.cloud.yandex.net'});
  return {
    async sendCode(to, code, kind){
      const l = letter(code, kind);
      await ses.send(new SendEmailCommand({FromEmailAddress: env.POSTBOX_FROM, Destination: {ToAddresses: [to]},
        Content: {Simple: {Subject: {Data: l.subject, Charset: 'UTF-8'},
          Body: {Text: {Data: l.text, Charset: 'UTF-8'}, Html: {Data: l.html, Charset: 'UTF-8'}}}}}));
    },
  };
}
