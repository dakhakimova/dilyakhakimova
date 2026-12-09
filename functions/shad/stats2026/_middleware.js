// Курс ШАД 2026 «Прикладная статистика» (/shad/stats2026/): вход по личному одноразовому коду из чат-бота —
// общий модуль functions/_access.js (курс 'shad26'). Занятия 1–3 на dilyakhakimova.com пока скрыты (404).
// legacy() ниже — пока в базе нет таблиц access_codes (миграция 007), раздел открыт всем.
import {gated} from '../../_access.js';

async function hide(ctx, u){
  if (PROD.has(u.hostname) && HIDE.test(u.pathname)){
    const nf = await ctx.env.ASSETS.fetch(new URL('/404.html', u));
    return new Response(nf.body, {status: 404, headers: {'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex'}});
  }
  return null;
}

export const onRequest = gated({course: 'shad26', title: 'ШАД 2026 · Прикладная статистика', before: hide, legacy});

// ---- пока доступа по кодам нет: раздел открыт всем (Диля, 2.12.2026) ----
// Закрытие включается само, когда в базу D1 добавлены таблица кодов и коды (migrations/007-access-codes.sql
// и файл с кодами из tools/access-codes.py): с этого момента без своего кода страницы не открываются ни у кого.
async function legacy(ctx){
  const res = await ctx.next(), out = new Response(res.body, res);
  out.headers.set('x-robots-tag', 'noindex');
  out.headers.set('cache-control', 'no-cache');   // слайды часто обновляются — браузер каждый раз сверяется с сайтом
  return out;
}

const HIDE = /^\/shad\/stats2026\/(0[1-3]|hw1)(\/|$)/;   // 06 открыто 9.12.2026; hw1 (решения ДЗ-1) — только на превью
const PROD = new Set(['dilyakhakimova.com', 'www.dilyakhakimova.com']);
