// Курс «Осознанность» (бот One Step): вход тем же аккаунтом сайта, что и в курсах.
// Функция проверяет сессию сайта и пересылает запрос боту, подписав номер ученика (uid) общим ключом ONESTEP_KEY.
// Окружение: ONESTEP_KEY (секрет, общий с ботом), ONESTEP_API (адрес бота, по умолчанию ниже).
import { currentUser, json } from '../_lib.js';

const DEFAULT_API = 'https://better-life-bot.d-a-khakimova.workers.dev';
const enc = new TextEncoder();
async function hmacHex(key, s) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequest({ request, env, params }) {
  if (!env.ONESTEP_KEY) return json({ error: 'not configured' }, 503);
  const user = await currentUser(request, env);
  if (!user) return json({ error: 'login' }, 401);
  const parts = [].concat(params.path || []);
  if (!parts.every((p) => /^[\w-]+$/.test(p))) return json({ error: 'not found' }, 404);
  const path = `/api/site/${parts.join('/')}`;
  const ts = Date.now();
  const sig = await hmacHex(env.ONESTEP_KEY, `${ts}.${user.uid}.${request.method} ${path}`);
  const headers = { 'x-site-uid': user.uid, 'x-site-ts': String(ts), 'x-site-sig': sig };
  if (request.headers.get('range')) headers.range = request.headers.get('range');
  if (request.method === 'POST') headers['content-type'] = 'application/json';
  const r = await fetch((env.ONESTEP_API || DEFAULT_API) + path, {
    method: request.method, headers, body: request.method === 'POST' ? await request.text() : undefined,
  });
  const h = new Headers();
  for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges']) if (r.headers.get(k)) h.set(k, r.headers.get(k));
  h.set('cache-control', 'private, no-store');
  return new Response(r.body, { status: r.status, headers: h });
}
