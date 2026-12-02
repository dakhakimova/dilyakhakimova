// Закрытые разделы сайта: вход в курс по одноразовому коду (Диля, 2.12.2026).
// Как закрыть раздел: положить в его папку functions/<путь>/_middleware.js из трёх строк —
//   import {gated} from '<относительный путь>/_access.js';
//   export const onRequest = gated({course: 'shad26', title: 'ШАД 2026 · Прикладная статистика', cookiePath: '/shad/stats2026'});
// и выпустить коды курса: python3 tools/access-codes.py shad26 200 (печатает коды и SQL для D1).
//
// Логика: курс «твой», если (1) ты вошёл и курс есть в purchases — купил или ввёл код после входа, или
// (2) этот браузер уже активирован кодом (cookie dk_dev → access_devices). Код одноразовый: после входа он
// привязывается к аккаунту навсегда; без входа — работает максимум на DEVICES браузерах. Когда ученик войдёт,
// активированный браузер переносит курс в его аккаунт. Переслать ссылку бесполезно: у получателя — форма кода.
import {sha256, readCookie, currentUser} from './api/_lib.js';

const DEVICES = 2, DEV = 'dk_dev';
const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.{4})(.{4})$/, '$1-$2-$3');
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

function page(o, u, msg, status){
  const html = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Вход по коду · ${esc(o.title)}</title>
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="stylesheet" href="/fonts/fonts.css"><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/home.css">
<style>.gate{max-width:540px;margin:12vh auto;padding:0 var(--s-5)}.gate form{display:flex;gap:var(--s-3);flex-wrap:wrap;margin-top:var(--s-5)}
.gate input{font:500 20px/1 ui-monospace,Menlo,monospace;letter-spacing:.06em;padding:12px 14px;border:1px solid rgba(36,34,31,.25);border-radius:10px;background:var(--surface);min-width:0;flex:1 1 220px}
.gate .err{color:#B3402A;margin-top:var(--s-3)}.gate .muted{color:var(--text-2);font-size:var(--fs-s);margin-top:var(--s-5)}</style></head><body>
<header class="top wrap"><a class="home-line" href="/">← dilyakhakimova.com</a></header>
<main class="gate"><h1>${esc(o.title)}</h1>
<p>Курс открыт только для студентов. Введи свой код доступа из чат-бота курса — курс станет твоим.</p>
<form method="post" action="${esc(u.pathname)}"><label class="vh" for="code">Код доступа</label>
<input id="code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" required autofocus>
<button class="btn" type="submit">Открыть курс</button></form>
${msg ? `<p class="err" role="alert">${msg}</p>` : ''}
<p class="muted">Код личный и одноразовый: делиться им бесполезно. Без входа на сайт он работает на ${DEVICES} устройствах,
после <a href="/account.html">входа в кабинет</a> — на всех твоих устройствах, и курс появится в «Моих курсах».</p></main></body></html>`;
  return new Response(html, {status, headers: {'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'cache-control': 'no-store'}});
}

async function pass(ctx){
  const res = await ctx.next(), out = new Response(res.body, res);
  out.headers.set('x-robots-tag', 'noindex'); out.headers.set('cache-control', 'private, no-store');
  return out;
}

export function gated(o){
  return async ctx => {
    const {request, env} = ctx, u = new URL(request.url);
    if (o.before){ const r = await o.before(ctx, u); if (r) return r; }
    if (!env.DB) return o.legacy ? o.legacy(ctx) : page(o, u, 'Вход временно не работает. Попробуй позже.', 503);
    const DB = env.DB;
    let user = null;
    try {
      await DB.prepare('SELECT 1 FROM access_codes LIMIT 1').all();
    } catch(e){ return o.legacy ? o.legacy(ctx) : page(o, u, 'Вход временно не работает. Попробуй позже.', 503); }   // таблиц ещё нет (миграция 007)
    try { user = await currentUser(request, env); } catch(e) { user = null; }
    const devTok = readCookie(request, DEV), devHash = devTok ? await sha256(devTok) : null;
    const mine = user && await DB.prepare('SELECT 1 FROM purchases WHERE user_id = ? AND course = ?').bind(user.id, o.course).first();
    if (mine) return pass(ctx);
    const dev = devHash && await DB.prepare('SELECT code_hash FROM access_devices WHERE device_hash = ? AND course = ?').bind(devHash, o.course).first();
    if (dev){
      if (user){   // вошёл на активированном браузере — курс переезжает в аккаунт
        await DB.batch([
          DB.prepare("INSERT OR IGNORE INTO purchases (user_id, course, order_ref) VALUES (?, ?, 'code')").bind(user.id, o.course),
          DB.prepare('UPDATE access_codes SET user_id = COALESCE(user_id, ?) WHERE code_hash = ?').bind(user.id, dev.code_hash)]);
      }
      return pass(ctx);
    }
    // ввод кода: форма или ссылка ?code=
    let code = u.searchParams.get('code');
    if (request.method === 'POST'){ try { code = (await request.formData()).get('code'); } catch(e) {} }
    if (code == null) return page(o, u, '', 401);
    const h = await sha256(norm(code));
    const row = await DB.prepare('SELECT * FROM access_codes WHERE code_hash = ? AND course = ?').bind(h, o.course).first();
    if (!row) return page(o, u, 'Такого кода нет. Проверь его в боте и попробуй ещё раз.', 403);
    u.searchParams.delete('code');
    const back = u.pathname + (u.search || ''), headers = {location: back};
    if (user){
      if (row.user_id && row.user_id !== user.id) return page(o, u, 'Этот код уже использован другим студентом. Если это ошибка — напиши преподавателю.', 403);
      await DB.batch([
        DB.prepare('UPDATE access_codes SET user_id = ?, used_at = COALESCE(used_at, datetime(\'now\')) WHERE code_hash = ?').bind(user.id, h),
        DB.prepare("INSERT OR IGNORE INTO purchases (user_id, course, order_ref) VALUES (?, ?, 'code')").bind(user.id, o.course)]);
      return new Response(null, {status: 303, headers});
    }
    if (row.user_id) return page(o, u, 'Этот код уже привязан к аккаунту. Войди в кабинет — и курс откроется.', 403);
    if (row.devices >= DEVICES) return page(o, u, `Код уже открыт на ${DEVICES} устройствах. Войди в кабинет, чтобы открыть курс здесь.`, 403);
    let tok = devTok;
    if (!tok){ tok = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
      headers['set-cookie'] = `${DEV}=${tok}; Path=/; Max-Age=${400 * 86400}; HttpOnly; Secure; SameSite=Lax`; }
    await DB.batch([
      DB.prepare('INSERT OR IGNORE INTO access_devices (device_hash, course, code_hash) VALUES (?, ?, ?)').bind(await sha256(tok), o.course, h),
      DB.prepare('UPDATE access_codes SET devices = devices + 1, used_at = COALESCE(used_at, datetime(\'now\')) WHERE code_hash = ?').bind(h)]);
    return new Response(null, {status: 303, headers});
  };
}
