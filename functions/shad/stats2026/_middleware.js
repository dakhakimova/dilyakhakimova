// Курс ШАД «Прикладная статистика для аналитика» (/shad/stats2026/) — вход по коду из чат-бота (Диля, 2.12.2026).
// Без кода любая страница раздела показывает форму «Введи код доступа». Код можно ввести в форму
// или передать ссылкой: /shad/stats2026/?code=XXXX-XXXX-XXXX — бот присылает такую ссылку, код сохраняется в cookie.
// Сам код в репозитории не хранится: только SHA-256 кода и SHA-256 токена cookie (токен = SHA-256("cookie:" + код)),
// так что подделать вход по этим числам нельзя. Сменить код — новые CODE_HASH и TOKEN_HASH (tools/shad-code.py) или
// переменная SHAD_STATS_CODE в Cloudflare (если задана — главнее).
// Занятия 1–3 на dilyakhakimova.com пока скрыты (404), на превью открываются.
const CODE_HASH = '738b552045fc7eab654c5d70dd728d32d90079c85ac451c998cc5c0f706157cd';
const TOKEN_HASH = '2f62b6f1de6f30b0c3412703b55dde730c58f3a8623409026213ec51856e572c';
const COOKIE = 'shad26';
const UNTIL = new Date('2027-02-01T00:00:00Z');   // после дорешки cookie истекает
const HIDE = /^\/shad\/stats2026\/0[1-3](\/|$)/;
const PROD = new Set(['dilyakhakimova.com', 'www.dilyakhakimova.com']);

const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.{4})(.{4})$/, '$1-$2-$3');

async function hashes(env){
  if (env.SHAD_STATS_CODE){ const c = norm(env.SHAD_STATS_CODE); return {code: await hex(c), token: await hex(await hex('cookie:' + c))}; }
  return {code: CODE_HASH, token: TOKEN_HASH};
}

function gate(u, err){
  const page = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Вход по коду · Прикладная статистика для аналитика · ШАД</title>
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="stylesheet" href="/fonts/fonts.css"><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/home.css">
<style>.gate{max-width:520px;margin:12vh auto;padding:0 var(--s-5)}.gate form{display:flex;gap:var(--s-3);flex-wrap:wrap;margin-top:var(--s-5)}
.gate input{font:500 20px/1 ui-monospace,Menlo,monospace;letter-spacing:.06em;padding:12px 14px;border:1px solid rgba(36,34,31,.25);border-radius:10px;background:var(--surface);min-width:0;flex:1 1 220px}
.gate .err{color:#B3402A;margin-top:var(--s-3)}</style></head><body>
<header class="top wrap"><a class="home-line" href="/">← dilyakhakimova.com</a></header>
<main class="gate"><p class="kicker">ШАД · Прикладная статистика для аналитика</p><h1>Вход по коду</h1>
<p>Материалы курса открыты только для студентов. Код доступа — в чат-боте курса «Кот в мешке».</p>
<form method="post" action="${u.pathname}"><label class="vh" for="code">Код доступа</label>
<input id="code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" required autofocus>
<button class="btn" type="submit">Войти</button></form>
${err ? '<p class="err" role="alert">Код не подошёл. Проверь его в боте и попробуй ещё раз.</p>' : ''}</main></body></html>`;
  return new Response(page, {status: err ? 403 : 401, headers: {'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'cache-control': 'no-store'}});
}

export async function onRequest(ctx){
  const {request, env} = ctx, u = new URL(request.url);
  if (PROD.has(u.hostname) && HIDE.test(u.pathname)){
    const nf = await env.ASSETS.fetch(new URL('/404.html', u));
    return new Response(nf.body, {status: 404, headers: {'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex'}});
  }
  const H = await hashes(env);
  const cookie = (request.headers.get('cookie') || '').split(/;\s*/).find(x => x.startsWith(COOKIE + '='));
  if (cookie && await hex(cookie.slice(COOKIE.length + 1)) === H.token){
    const res = await ctx.next(), out = new Response(res.body, res);
    out.headers.set('x-robots-tag', 'noindex'); out.headers.set('cache-control', 'private, no-store');
    return out;
  }
  // код из формы или из ссылки бота
  let code = u.searchParams.get('code');
  if (request.method === 'POST'){ try { code = (await request.formData()).get('code'); } catch(e) {} }
  if (code != null){
    const c = norm(code);
    if (await hex(c) === H.code){
      u.searchParams.delete('code');
      return new Response(null, {status: 303, headers: {location: u.pathname + (u.search || ''),
        'set-cookie': `${COOKIE}=${await hex('cookie:' + c)}; Path=/shad/stats2026; Expires=${UNTIL.toUTCString()}; HttpOnly; Secure; SameSite=Lax`}});
    }
    return gate(u, true);
  }
  return gate(u, false);
}
