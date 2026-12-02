// Письма с кодом входа. postboxMail — Yandex Cloud Postbox (API совместим с Amazon SES v2), регион Россия.
// env: POSTBOX_FROM ('Диля Хакимова <hello@dilyakhakimova.com>'), AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY (роль postbox.sender).

// kind: 'reg' — подтверждение почты при регистрации, иначе — смена пароля
export function letter(code, kind){
  const reg = kind === 'reg';
  const what = reg ? 'Код подтверждения почты' : 'Код для смены пароля';
  const tail = reg ? 'Он действует 10 минут. Если ты не регистрировался на dilyakhakimova.com, просто удали это письмо.'
                   : 'Он действует 10 минут. Если ты не просил сменить пароль, просто удали это письмо — пароль останется прежним.';
  const subject = `${what}: ${code}`;
  const text = `${what} на dilyakhakimova.com: ${code}\n\n${tail}`;
  // картинка — широкая полоса с Котейкой в мешке, 960×240, ~20 КБ (img/mail-banner.jpg) (Диля, 2.12): почтовики показывают её по ссылке
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1f2a44;max-width:480px">
<img src="https://dilyakhakimova.com/img/mail-banner.jpg?v=2" width="480" height="120" alt="Котейка в мешке — Вероятность, статистика и A/B" style="display:block;width:100%;max-width:480px;height:auto;border-radius:12px;margin:0 0 20px">
<p style="margin:0 0 8px">${what} на dilyakhakimova.com:</p>
<p style="font-size:32px;letter-spacing:6px;font-weight:bold;margin:12px 0 16px">${code}</p>
<p style="margin:0 0 24px">${tail}</p>
<p style="margin:0;color:#6b6f7a;font-size:13px">Диля Хакимова · <a href="https://dilyakhakimova.com" style="color:#6b6f7a">dilyakhakimova.com</a></p></div>`;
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
