// Курс «Осознанность» на сайте. Данные и действия — у бота One Step (тот же код, что у кнопок в Телеграме).
// Вход по личной ссылке из бота: /onestep/#<токен>. Токен хранится только в этом браузере.
import { renderMap, renderWeek, heroSvg, stageNum, ICONS } from './render.js';

const API = 'https://better-life-bot.d-a-khakimova.workers.dev';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BREATH = [
  'Остановись. Что сейчас происходит: какие мысли, чувства, ощущения в теле? Просто заметь, менять ничего не нужно.',
  'Собери внимание на дыхании, там, где оно ощущается: живот, грудь или ноздри. Отвлеклось внимание, мягко вернись.',
  'Расширь внимание на всё тело целиком: поза, лицо, руки. Побудь так.',
];
const NEED = [['rest', 'Отдохнуть'], ['pleasure', 'Приятное дело'], ['step', 'Маленький шаг'], ['cont', 'Продолжить начатое']];

let token = '';
try {
  const h = location.hash.slice(1);
  if (/^[0-9a-f]{48}$/.test(h)) { localStorage.setItem('onestep-token', h); history.replaceState(null, '', location.pathname); }
  token = localStorage.getItem('onestep-token') || h;
} catch { token = location.hash.slice(1); }

let st = null, art = { base: './art/', files: [] }, mode = '';

async function call(path, body = {}) {
  const r = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, ...body }) });
  if (r.status === 403) throw new Error('forbidden');
  if (!r.ok) throw new Error('http ' + r.status);
  return r.json();
}

async function act(action) {
  try {
    const r = await call('/api/act', { action });
    st = r.state;
    note(r.messages.join('\n\n'));
    draw();
  } catch { note('Не получилось. Попробуй ещё раз чуть позже.'); }
}

function note(text) {
  $('note').hidden = !text;
  $('note').innerHTML = esc(text).replace(/\n/g, '<br>');
  if (text) window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('nav button').forEach((x) => x.classList.toggle('on', x === b));
  ['today', 'path', 'week'].forEach((id) => { $(id).hidden = id !== b.dataset.tab; });
}));

function posePic() {
  const file = `poses/${st.hero}_${st.practice.id}.png`;
  return art.files.includes(file)
    ? `<img class="pose" src="${art.base + file}" alt="">`
    : `<svg class="pose" viewBox="0 0 400 400">${heroSvg(st.hero, Math.max(stageNum(st.week), 3), 200, 190, 300, art)}</svg>`;
}

function drawToday() {
  if (mode === 'breath') return; // во время передышки экран не перерисовываем
  if (st.finished) {
    $('today').innerHTML = `<div class="card"><h2>Восемь недель позади</h2><p>${esc(st.stage)}.</p><p>Передышка остаётся с тобой.</p>
      <div class="btns"><button class="btn" id="bsGo">Передышка, 3 минуты</button></div></div>`;
    $('bsGo').addEventListener('click', breathing);
    return;
  }
  const p = st.practice;
  const rec = (st.audio || []).find((a) => a.practice === p.id);
  let html = '';
  if (st.weekEnd) {
    html += `<div class="card"><h2>Неделя ${st.week} позади</h2><p>Огоньков: ${st.lights}. ${st.week < 8 ? 'Идти к следующей остановке или побыть на этой неделе ещё?' : 'Завершить курс или побыть на этой неделе ещё?'} Оба варианта нормальные.</p>
      <div class="btns"><button class="btn" data-act="mf:next">${st.week < 8 ? 'Дальше' : 'Завершить курс'}</button><button class="btn soft" data-act="mf:stay">Ещё неделю</button></div></div>`;
  }
  html += `<div class="grid"><div class="card">${posePic()}<h2>${esc(p.title)}</h2>
    <span class="tag">${p.min} мин</span>${p.perDay > 1 ? '<span class="tag">книга советует дважды в день</span>' : ''}
    <p>${esc(p.text)}</p>
    ${rec ? `<audio controls preload="none" src="${API}/api/audio/${rec.id}?t=${token}"></audio>` : ''}
    <div class="timer" id="timer">${String(p.min).padStart(2, '0')}:00</div><div class="bar"><i id="tbar"></i></div>
    <div class="btns"><button class="btn soft" id="tGo">Таймер</button></div>
    <div class="btns">${st.doneToday
      ? '<button class="btn soft" data-act="mf:done:2">Сделать ещё раз</button>'
      : '<button class="btn" data-act="mf:done:1">Сделано</button><button class="btn soft" data-act="mf:skip">Сегодня пропущу</button>'}</div>
    ${st.doneToday ? '<p><b>Сегодня практика уже есть.</b> Огонёк горит на тропе.</p>' : ''}
  </div>
  <div class="card"><h2>Передышка</h2><p>Три шага примерно по минуте. Можно в любой момент.</p>
    <div class="btns"><button class="btn" id="bsGo">Начать передышку</button></div>
    <h2 style="margin-top:20px">Задания недели</h2>
    ${st.items.map((i) => `<div class="row ${i.done ? 'done' : ''}"><div class="ic">${i.done ? '✅' : (ICONS[i.icon] || '•')}</div>
      <div class="t"><b>${esc(i.title)}</b><small>${esc(i.text)}</small></div>
      ${!i.done && !/^bs$/.test(i.id) ? `<button class="mini" data-act="mf:item:${esc(i.id)}">Сделано</button>` : ''}</div>`).join('')}
  </div></div>`;
  $('today').innerHTML = html;
  $('today').querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a === 'mf:skip') return skip();
    act(a);
  }));
  $('bsGo').addEventListener('click', breathing);
  timer(p.min);
}

function timer(min) {
  let left = min * 60, t = null;
  const show = () => {
    $('timer').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
    $('tbar').style.width = `${100 - (left / (min * 60)) * 100}%`;
  };
  $('tGo').addEventListener('click', () => {
    if (t) { clearInterval(t); t = null; $('tGo').textContent = 'Продолжить'; return; }
    $('tGo').textContent = 'Пауза';
    t = setInterval(() => { left = Math.max(0, left - 1); show(); if (!left) { clearInterval(t); t = null; $('tGo').textContent = 'Время вышло'; } }, 1000);
  });
}

async function skip() {
  await act('mf:skip');
  $('note').innerHTML += `<div class="btns"><button class="btn soft" data-why="time">Неудобное время</button>
    <button class="btn soft" data-why="prac">Практика не подходит</button><button class="btn soft" data-why="just">Просто так сложилось</button></div>`;
  $('note').querySelectorAll('[data-why]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.why === 'time') return note('Время напоминания меняется в боте: напиши ему «практика 20», где 20 — удобный час.');
    act(`mf:why:${b.dataset.why}`);
  }));
}

function breathing() {
  mode = 'breath';
  let step = 0, left = 60, t = null;
  const draw1 = () => {
    $('today').innerHTML = `<div class="card"><h2>Передышка · шаг ${step + 1} из 3</h2><p>${esc(BREATH[step])}</p>
      <div class="timer">${left}</div><div class="bar"><i style="width:${100 - left / 0.6}%"></i></div>
      <div class="btns"><button class="btn" id="bNext">${step < 2 ? 'Дальше' : 'Готово'}</button><button class="btn soft" id="bStop">Закончить</button></div></div>`;
    $('bNext').addEventListener('click', next);
    $('bStop').addEventListener('click', () => { clearInterval(t); mode = ''; draw(); });
  };
  const next = async () => {
    clearInterval(t);
    if (step < 2) { step++; left = 60; draw1(); t = setInterval(tick, 1000); return; }
    mode = '';
    await act('bs:4');
    $('note').innerHTML += '<p>Что тебе сейчас нужно?</p><div class="btns">'
      + NEED.map(([k, l]) => `<button class="btn soft" data-need="${k}">${l}</button>`).join('') + '</div>';
    $('note').querySelectorAll('[data-need]').forEach((b) => b.addEventListener('click', () => act(`bs:n:${b.dataset.need}`)));
  };
  const tick = () => { left = Math.max(0, left - 1); const tm = $('today').querySelector('.timer'); if (tm) tm.textContent = left; const bar = $('today').querySelector('.bar i'); if (bar) bar.style.width = `${100 - left / 0.6}%`; };
  draw1();
  t = setInterval(tick, 1000);
}

function drawPath() {
  $('path').innerHTML = `<div class="grid"><div class="pic">${renderMap(st, art)}</div>
    <div class="card"><h2>Восемь остановок</h2>${st.weeks.map((w) => `<div class="row ${w.status === 'done' ? 'done' : ''}">
      <div class="ic">${w.status === 'done' ? '✅' : w.status === 'current' ? '📍' : '○'}</div>
      <div class="t"><b>${w.n}. ${esc(w.title)}</b>${w.days ? `<small>дней с практикой: ${w.days}</small>` : ''}</div></div>`).join('')}
      <p><small>Пропуски нигде не отмечаются. Неделю можно повторить.</small></p></div></div>`;
}

function drawWeek() {
  if (st.finished) { $('week').innerHTML = ''; return; }
  $('week').innerHTML = `<div class="grid"><div class="pic">${renderWeek(st, art)}</div>
    <div class="card"><h2>Неделя ${st.week}. ${esc(st.weeks[st.week - 1].title)}</h2><p>${esc(st.idea)}</p>
    <p>День ${st.day} из 7. Огоньков: ${st.lights}${st.bs ? `, передышек: ${st.bs}` : ''}.</p>
    <p><small>Камешек загорается в день, когда была практика или передышка. Остальные дни остаются просто камешками.</small></p></div></div>`;
}

function draw() {
  if (!st.started) { $('empty').hidden = false; $('empty').textContent = 'Курс пока не начат. Напиши боту One Step «осознанность».'; $('sub').textContent = ''; return; }
  $('nav').hidden = false;
  $('title').textContent = st.finished ? 'Курс пройден' : `Неделя ${st.week} из 8 · ${st.weeks[st.week - 1].title}`;
  $('sub').textContent = `${st.heroName}: ${st.stage.toLowerCase()}${st.finished ? '' : ` · огоньков на этой неделе: ${st.lights} из 7`}`;
  drawToday(); drawPath(); drawWeek();
}

(async () => {
  try { const r = await fetch('./art/manifest.json'); if (r.ok) art.files = (await r.json()).files || []; } catch {}
  if (!token) { $('sub').textContent = ''; $('empty').hidden = false; $('empty').textContent = 'Открой курс по личной ссылке из бота One Step: напиши ему «сайт».'; return; }
  try { st = await call('/api/state'); draw(); } catch (e) {
    $('sub').textContent = '';
    $('empty').hidden = false;
    $('empty').textContent = e.message === 'forbidden'
      ? 'Ссылка больше не работает. Напиши боту «сайт», он пришлёт новую.'
      : 'Не получилось загрузить путь. Попробуй обновить страницу чуть позже.';
  }
})();
