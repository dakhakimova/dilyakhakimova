// Занятия ШАДа 1–3 пока сняты с основного сайта (решение Дили, 2.12.2026): на dilyakhakimova.com — 404,
// на превью (review.dilyakhakimova.pages.dev) открываются как раньше. Вернуть: убрать номер из HIDE или удалить файл.
const HIDE = /^\/shad\/stats2026\/0[1-3](\/|$)/;
const PROD = new Set(['dilyakhakimova.com', 'www.dilyakhakimova.com']);

export async function onRequest(ctx){
  const u = new URL(ctx.request.url);
  if (PROD.has(u.hostname) && HIDE.test(u.pathname)){
    const nf = await ctx.env.ASSETS.fetch(new URL('/404.html', u));
    return new Response(nf.body, {status: 404, headers: {'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex'}});
  }
  return ctx.next();
}
