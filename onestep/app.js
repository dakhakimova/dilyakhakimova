// Курс «Осознанность» на сайте. Данные и действия — у бота One Step (тот же код, что у кнопок в Телеграме).
// Вход — аккаунтом сайта (как в курсах). Запросы идут в функцию сайта /api/onestep/*, она пересылает их боту.
// Личная ссылка из бота (/onestep/#<токен>) нужна один раз: связать аккаунт сайта с человеком в Телеграме.
import { renderMap, renderWeek, heroSvg, heroStage, ICONS } from './render.js?v=20270101zf';

const API = 'https://better-life-bot.d-a-khakimova.workers.dev';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BREATH = [
  'Остановись. Что сейчас происходит: какие мысли, чувства, ощущения в теле? Просто заметь, менять ничего не нужно.',
  'Собери внимание на дыхании, там, где оно ощущается: живот, грудь или ноздри. Отвлеклось внимание, мягко вернись.',
  'Расширь внимание на всё тело целиком: поза, лицо, руки. Побудь так.',
];
const NEED = [['rest', 'Отдохнуть'], ['pleasure', 'Приятное дело'], ['step', 'Маленький шаг'], ['cont', 'Продолжить начатое']];

const BASE = '/api/onestep';
let linkToken = '';
// Ссылка-приглашение: /onestep/?code=XXXXXXXX. Код запоминаем, чтобы он пережил переход на страницу входа.
try {
  const c = new URLSearchParams(location.search).get('code');
  if (c && /^[0-9A-Fa-f]{8}$/.test(c)) { localStorage.setItem('onestep:code', c.toUpperCase()); history.replaceState(null, '', location.pathname + location.hash); }
} catch {}
// Запасной вход: личная ссылка из бота (/onestep/#<токен>) работает и без аккаунта сайта. Токен хранится только в этом браузере.
let token = '';
{
  const h = location.hash.slice(1);
  if (/^[0-9a-f]{48}$/.test(h)) { linkToken = h; history.replaceState(null, '', location.pathname + location.search); }
  try { token = localStorage.getItem('onestep-token') || ''; } catch {}
}

let st = null, art = { base: './art/', files: [] }, mode = '';
// Нарисованный значок icons/<имя>.png, если он есть в manifest.json, иначе эмодзи.
const IC = (name, emoji) => (art.files.includes(`icons/${name}.png`) ? `<img class="ici" src="${art.base}icons/${name}.png?v=2" alt="">` : emoji);
const ICON_FILE = { bs: 'hourglass', main: 'sun', raisin: 'chocolate' }; // ключи, у которых значок общий с другим
const itemIc = (name) => IC(ICON_FILE[name] || name, ICONS[name] || '•');
const SUN = () => IC('sun', '☀️'), MOON = () => IC('moon', '🌙'), MED = () => IC('meditation', '🧘');
let sandbox = false; // ВРЕМЕННО: пробный режим владелицы с перемоткой дней

async function call(path, body = {}) {
  if (token) {
    const r = await fetch(`${API}/api${path.replace(/^\/api/, '')}`, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, sandbox, ...body }) });
    if (r.status === 403) { try { localStorage.removeItem('onestep-token'); } catch {} token = ''; throw new Error('login'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || 'http ' + r.status); e.user = !!j.error; throw e; }
    return j;
  }
  const r = await fetch(BASE + path.replace(/^\/api/, ''), { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sandbox, ...body }) });
  if (r.status === 401) throw new Error('login');
  if (r.status === 503) throw new Error('setup');
  if (r.status === 403) throw new Error('forbidden');
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'http ' + r.status); e.user = !!j.error; throw e; }
  return j;
}
const audioUrl = (id) => (token ? `${API}/api/audio/${id}?t=${token}` : `${BASE}/audio/${id}`);

let acting = false;
// Отметки и «вернуть» меняются на экране сразу, сервер сохраняет в фоне по очереди.
// Если сохранить не вышло, страница берёт настоящее состояние с сервера и говорит об этом.
let queue = Promise.resolve(), inflight = 0;
function applyLocal(action) {
  const [, kind, arg] = action.match(/^mf:(\w+):(.+)$/) || [];
  const it = st.items.find((x) => x.id === arg);
  if (kind === 'item' && it && !it.done) { it.done = true; if (it.freq === 'daily') it.days = (it.days || 0) + 1; }
  if (kind === 'unitem' && it && it.done) { it.done = false; if (it.freq === 'daily') it.days = Math.max(0, (it.days || 1) - 1); }
  if (kind === 'done') { if (st.twice) st['done' + arg] = true; st.doneToday = true; }
  if (kind === 'undo') { if (st.twice) { st['done' + arg] = false; st.doneToday = !!(st.done1 || st.done2); } else st.doneToday = false; }
}
function toast(text, ms = 4000) {
  let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.append(t); }
  t.textContent = text; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, ms);
}
async function act(action, btn) {
  if (/^mf:(done|undo|item|unitem):/.test(action)) {
    if (btn && btn.classList.contains('chk')) { // короткая анимация галочки, потом строка уезжает в «Сделано»
      btn.classList.add('on'); const i = btn.querySelector('i'); if (i) i.textContent = '✓'; btn.disabled = true;
      await new Promise((ok) => setTimeout(ok, 350));
    }
    applyLocal(action); draw(); inflight++;
    queue = queue.then(() => call('/api/act', { action })).then((r) => { if (--inflight === 0) { st = r.state; draw(); } })
      .catch(async () => {
        inflight--; toast('Не сохранилось, попробуй ещё раз.');
        try { st = await call('/state'); } catch { /* останется как есть до следующего обновления */ }
        if (inflight === 0) draw();
      });
    return;
  }
  if (btn) btn.disabled = true;
  try {
    const r = await call('/api/act', { action });
    st = r.state;
    if (r.messages && r.messages[0]) toast(r.messages[0].split('\n')[0], 4000);
    draw();
  } catch {
    if (btn) btn.disabled = false;
    note('Не получилось. Попробуй ещё раз чуть позже.');
  }
}

function note(text) {
  $('note').hidden = !text;
  $('note').innerHTML = esc(text).replace(/\n/g, '<br>');
  if (text) window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('nav button').forEach((x) => x.classList.toggle('on', x === b));
  note(''); // полоса с ошибкой не переезжает на другую вкладку
  const show = b.dataset.tab === 'path' ? ['path', 'week', 'cal'] : [b.dataset.tab];
  ['today', 'path', 'week', 'cal', 'setup'].forEach((id) => { $(id).hidden = !show.includes(id) || (id === 'week' && st.finished); });
  if (b.dataset.tab === 'path' && st && st.started) drawPath();
}));
const openTab = (tab) => { document.querySelector(`nav button[data-tab="${tab}"]`)?.click(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); };

function posePic() {
  const file = `poses/${st.hero}_${st.practice.id}.png`;
  return art.files.includes(file)
    ? `<img class="pose" src="${art.base + file}" alt="">`
    : `<svg class="pose" viewBox="0 0 400 400">${heroSvg(st.hero, st.heroStage || heroStage(0, st.week), 200, 200, 280, art, { w: st.week, d: st.lights })}</svg>`;
}

function drawToday() {
  if (mode === 'breath') return; // во время передышки экран не перерисовываем
  if (st.finished) {
    $('today').innerHTML = `<div class="card"><h2>Восемь недель позади</h2><p>${esc(st.stage)}.</p><p>Передышка остаётся с тобой.</p>
      <div class="btns"><button class="btn" id="bsGo">Передышка</button></div></div>`;
    $('bsGo').addEventListener('click', breathing);
    return;
  }
  const p = st.practice;
  const recMin = st.audio && st.audio.mainDur ? Math.round(st.audio.mainDur / 60) : null;
  let html = '';
  if (st.weekEnd) {
    html += `<div class="card"><h2>Неделя ${st.week} позади</h2><p>Огоньков: ${st.lights}. ${st.week < 8 ? 'Идти к следующей остановке или побыть на этой неделе ещё?' : 'Завершить курс или побыть на этой неделе ещё?'} Оба варианта нормальные.</p>
      <div class="btns"><button class="btn" data-act="mf:next">${st.week < 8 ? 'Дальше' : 'Завершить курс'}</button><button class="btn soft" data-act="mf:stay">Ещё неделю</button></div></div>`;
  }
  const hasBs = st.items.some((i) => i.id === 'bs');
  const list = st.items.filter((i) => i.id !== 'bs');
  const daily = list.filter((i) => i.freq === 'daily' && !i.done), once = list.filter((i) => i.freq !== 'daily' && !i.done), doneItems = list.filter((i) => i.done);
  const itemRow = (i) => `<div class="row ${i.done ? 'done' : ''}"><div class="ic">${i.done ? '✅' : itemIc(i.icon)}</div>
      <div class="t"><b>${esc(i.title)}</b>${i.freq === 'daily' && i.days ? `<span class="freq">дней на этой неделе: ${i.days}</span>` : ''}<small>${esc(i.text)}</small>${st.audio && st.audio.explain && st.audio.explain[i.id] ? player('ex', st.audio.explain[i.id]) : ''}
      <div class="marks">${i.done ? `<span class="chk on"><i>✓</i>Сделано<button class="link" data-act="mf:unitem:${esc(i.id)}">вернуть</button></span>` : `<button class="chk" data-act="mf:item:${esc(i.id)}"><i></i>Отметить</button>`}</div></div></div>`;
  const mainAll = st.twice ? !!(st.done1 && st.done2) : !!st.doneToday;
  const slots = st.twice ? [[1, SUN(), 'утром', st.done1], [2, MOON(), 'вечером', st.done2]] : [[1, '✓', '', st.doneToday]];
  const mainRow = `<div class="row mainrow${st.doneToday ? ' done' : ''}"><div class="ic">${MED()}</div>
    <div class="t"><b>${esc(p.title)}</b><span class="freq">${st.twice ? `${SUN()} утром и ${MOON()} вечером` : 'каждый день'} · ${recMin || p.min} мин</span><small>${esc(p.text)}</small>
    ${st.audio && st.audio.explain && st.audio.explain.main ? player('ex', st.audio.explain.main) : ''}
    ${st.audio && st.audio.main ? `<button class="lrow main" id="medGo">${medLabel(recMin || p.min)}</button>`
      : `<div class="timer" id="timer">${String(p.min).padStart(2, '0')}:00</div><div class="bar"><i id="tbar"></i></div>
    <div class="btns"><button class="mini" id="tGo">Таймер</button></div>`}
    <div class="marks">${slots.filter((x) => !x[3]).map(([n, ic, when]) => `<button class="chk" data-act="mf:done:${n}"><i></i>${st.twice ? `${ic} ${when[0].toUpperCase() + when.slice(1)}` : 'Отметить'}</button>`).join('')}
</div>
    </div></div>`;
  const allDone = mainAll && !daily.length && !once.length;
  // Сделанное: короткие строки, описание по нажатию.
  const doneMarks = slots.filter((x) => x[3]);
  const doneRows = [
    ...doneMarks.map(([n, ic, when]) => ({ ic: st.twice ? ic : MED(), title: st.twice ? `${p.title}, ${when}` : p.title, marks: `<span class="dm"><button class="link" data-act="mf:undo:${st.twice ? n : 1}">вернуть</button></span>`, text: p.text })),
    ...doneItems.map((i) => ({ ic: itemIc(i.icon), title: i.title, marks: `<span class="dm"><button class="link" data-act="mf:unitem:${esc(i.id)}">вернуть</button></span>`, text: i.text, ex: st.audio && st.audio.explain && st.audio.explain[i.id] })),
  ];
  const doneRow = (r) => `<details class="drow"><summary><span class="ic">${r.ic}</span><span class="dt">${esc(r.title)}</span><i class="tick">✓</i>${r.marks}</summary>
    <div class="dmore"><small>${esc(r.text)}</small>${r.ex ? player('ex', r.ex) : ''}</div></details>`;
  const TINTS = ['#F6E7C1', '#DDEBD8', '#F3DCD3', '#DCE6F0', '#EADFF0', '#F0E6D2'];
  const task = (row, k) => `<div class="card task" style="--tint:${TINTS[k % TINTS.length]}">${row}</div>`;
  html += `<div class="grid">
  ${allDone ? `<div class="card allset">${posePic()}<p><b>На сегодня всё.</b> ${esc(st.heroName)} отдыхает рядом. Можно просто побыть в этом дне.</p></div>` : `<div class="herocard">${posePic()}</div>`}
  ${!mainAll || daily.length ? `<h2 class="grp">Каждый день</h2>${mainAll ? '' : task(mainRow, 0)}${daily.map((i, k) => task(itemRow(i), k + 1)).join('')}` : ''}
  ${hasBs ? `<h2 class="grp">Передышка</h2><div class="card"><h2>Передышка на 3 минуты</h2>
    <p>Короткая пауза посреди дня, когда накрыло или просто хочется остановиться. Три шага примерно по минуте: заметить, что сейчас внутри, собрать внимание на дыхании, а потом расширить его на всё тело.</p>
    <p><span class="freq-l">На этой неделе: ${esc(st.items.find((i) => i.id === 'bs').title.replace(/^Передышка/, 'передышка'))}</span></p>
    ${st.audio && st.audio.bs ? player('bs', st.audio.bs) : ''}
    <div class="btns"><button class="btn${st.audio && st.audio.bs ? ' soft' : ''}" id="bsGo">${st.audio && st.audio.bs ? 'Передышка по шагам, без записи' : 'Начать передышку'}</button></div></div>` : ''}
  ${once.length ? `<h2 class="grp">Один раз на этой неделе <small>в любой удобный день</small></h2>${once.map((i, k) => task(itemRow(i), k + 3)).join('')}` : ''}
  ${doneRows.length ? `<details class="card donebox"${openDone ? ' open' : ''}><summary>Сделано: ${doneRows.length}</summary>${doneRows.map(doneRow).join('')}</details>` : ''}
  </div>`;
  $('today').innerHTML = html;
  const db = $('today').querySelector('.donebox'); if (db) db.addEventListener('toggle', () => { openDone = db.open; });
  $('today').querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a === 'mf:skip') return skip();
    act(a, b);
  }));
  if ($('bsGo')) $('bsGo').addEventListener('click', breathing);
  if ($('medGo')) $('medGo').addEventListener('click', openMed);
  $('today').querySelectorAll('[data-play]').forEach(wirePlayer);
  paint();
  $('today').querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => { stopAll(); act(b.dataset.pick); }));
  if ($('tGo')) timer(p.min);
}

// --- Плеер: голос и фон отдельными дорожками. После голоса фон звучит ещё 5 секунд и затихает. ---
const BG_VOL_KEY = 'onestep-bg-vol';
let playing = null;
let openDone = false;
const fmt = (t) => (Number.isFinite(t) ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : '–:––');
const PLAY_LABEL = { main: '▶ Слушать запись', bs: '▶ Слушать запись', ex: '▶ Послушать объяснение' };
function player(kind, id) {
  const a = st.audio;
  if (kind === 'ex') return `<div class="player exp" data-kind="ex" data-id="${id}">
    <button class="lrow" data-play="ex" data-id="${id}"><span class="cir">▶</span><span class="lt">Пояснение</span><span class="ptime rt"></span></button>
    <input class="seek" type="range" min="0" max="1000" step="1" value="0" aria-label="Перемотка" hidden></div>`;
  return `<div class="player${kind === 'ex' ? ' exp' : ''}" data-kind="${kind}" data-id="${id}">
    <div class="ptop"><button class="mini${kind === 'ex' ? '' : ' play'}" data-play="${kind}" data-id="${id}">${PLAY_LABEL[kind]}</button>
    <span class="ptime" hidden>0:00 / –:––</span></div>
    <input class="seek" type="range" min="0" max="1000" step="1" value="0" aria-label="Перемотка" hidden>
  </div>`;
}
// Вид плеера берётся из состояния записи, поэтому переживает перерисовку страницы.
function paint() {
  document.querySelectorAll('.player').forEach((box) => {
    const btn = box.querySelector('[data-play]'), seek = box.querySelector('.seek'), time = box.querySelector('.ptime');
    const p = playing && playing.id === box.dataset.id && playing.kind === box.dataset.kind ? playing : null;
    const ex = box.dataset.kind === 'ex', cir = ex && btn.querySelector('.cir');
    if (!p) { if (ex) { cir.textContent = '▶'; time.textContent = ''; } else { btn.textContent = PLAY_LABEL[box.dataset.kind]; time.hidden = true; } seek.hidden = true; return; }
    const v = p.voice, d = v.duration;
    if (ex) cir.textContent = !p.ended && !v.paused ? '❚❚' : '▶';
    else btn.textContent = p.ended ? '▶ Слушать ещё раз' : v.paused ? '▶ Продолжить' : '❚❚ Пауза';
    seek.hidden = false; time.hidden = false;
    if (!p.dragging) seek.value = d ? Math.round((v.currentTime / d) * 1000) : 0;
    seek.style.setProperty('--p', `${seek.value / 10}%`);
    time.textContent = `${fmt(v.currentTime)} / ${fmt(d)}`;
  });
}
function stopAll() {
  if (!playing) return;
  playing.voice.pause(); if (playing.bg) playing.bg.pause();
  clearInterval(playing.fade); playing = null; paint();
}
function startAudio(kind, id) {
  stopAll();
  const voice = new Audio(audioUrl(id));
  voice.preload = 'auto';
  const withBg = kind !== 'ex' && st.audio.bg !== 'none';
  const bg = withBg ? new Audio(`${API}/bg/${st.audio.bgToday}.mp3`) : null;
  const level = Number(localStorage.getItem(BG_VOL_KEY) ?? 0.6);
  if (bg) { bg.loop = true; bg.volume = level; }
  const p = { voice, bg, id: String(id), kind, fade: null, ended: false, level };
  playing = p;
  ['timeupdate', 'loadedmetadata', 'durationchange', 'play', 'pause'].forEach((e) => voice.addEventListener(e, () => { if (playing === p) paint(); }));
  voice.addEventListener('ended', () => {
    p.ended = true; paint(); if (kind === 'main') medEnded();
    if (!bg) return;
    const start = Date.now();
    p.fade = setInterval(() => {
      const k = 1 - (Date.now() - start) / 5000;
      if (k <= 0 || !p.ended) { clearInterval(p.fade); if (p.ended) bg.pause(); bg.volume = p.level; return; }
      bg.volume = p.level * k;
    }, 100);
  });
  return p;
}
function wirePlayer(btn) {
  const box = btn.closest('.player'), seek = box.querySelector('.seek');
  const vol = box.querySelector('[data-vol]');
  if (vol) vol.addEventListener('input', () => { localStorage.setItem(BG_VOL_KEY, vol.value); if (playing) { playing.level = Number(vol.value); if (playing.bg) playing.bg.volume = playing.level; } });
  btn.addEventListener('click', () => {
    const kind = box.dataset.kind, id = box.dataset.id;
    let p = playing && playing.id === id && playing.kind === kind ? playing : null;
    if (!p) { p = startAudio(kind, id); }
    else if (p.ended) { clearInterval(p.fade); p.ended = false; p.voice.currentTime = 0; if (p.bg) p.bg.volume = p.level; }
    else if (!p.voice.paused) { p.voice.pause(); p.bg?.pause(); paint(); return; }
    p.voice.play().catch(() => {}); p.bg?.play().catch(() => {});
    paint();
  });
  seek.addEventListener('input', () => { if (playing && playing.id === box.dataset.id) { playing.dragging = true; const d = playing.voice.duration; box.querySelector('.ptime').textContent = `${fmt(d * seek.value / 1000)} / ${fmt(d)}`; seek.style.setProperty('--p', `${seek.value / 10}%`); } });
  seek.addEventListener('change', () => {
    const p = playing;
    if (!p || p.id !== box.dataset.id) return;
    p.dragging = false;
    const d = p.voice.duration;
    if (d) { p.voice.currentTime = (seek.value / 1000) * d; if (p.ended && seek.value < 1000) { p.ended = false; clearInterval(p.fade); if (p.bg) p.bg.volume = p.level; } }
    paint();
  });
}

// --- Медитация на весь экран: зверь, название, пауза, дорожка. Отметку человек ставит сам. ---
function medLabel(min) {
  const p = playing && playing.kind === 'main' && playing.id === String(st.audio.main) ? playing : null;
  return p && !p.ended && p.voice.currentTime > 1
    ? `<span class="cir gold">▶</span><b class="lt">Продолжить</b><span class="rt">${fmt(p.voice.currentTime)} из ${fmt(p.voice.duration)}</span>`
    : `<span class="cir gold">▶</span><b class="lt">Медитация</b><span class="rt">${min} мин</span>`;
}
function openMed() {
  const id = String(st.audio.main);
  let box = $('med');
  if (!box) { box = document.createElement('div'); box.id = 'med'; box.className = 'med'; document.body.append(box); }
  box.innerHTML = `<div class="medin"><button class="medx" id="medX" aria-label="Закрыть">✕ Закрыть</button>${posePic()}<h2>${esc(st.practice.title)}</h2>${player('main', id)}<div id="medEnd"></div></div>`;
  box.hidden = false; document.body.style.overflow = 'hidden';
  const btn = box.querySelector('[data-play]');
  wirePlayer(btn);
  const p = playing && playing.kind === 'main' && playing.id === id ? playing : null;
  if (!p || p.voice.paused) btn.click(); else paint();
  if (p && p.ended) medEnded();
  $('medX').onclick = closeMed;
}
function closeMed() {
  if (playing && playing.kind === 'main') { playing.voice.pause(); playing.bg?.pause(); }
  $('med').hidden = true; document.body.style.overflow = '';
  drawToday();
}
function medEnded() {
  const el = $('medEnd'); if (!el || $('med').hidden) return;
  const h = new Date().getHours(), slots = st.twice ? [[1, `${SUN()} Утром`, st.done1], [2, `${MOON()} Вечером`, st.done2]] : [[1, 'Отметить', st.doneToday]];
  const todo = slots.filter((x) => !x[2]);
  if (!todo.length) { el.innerHTML = '<p class="soft-note">Практика на сегодня уже отмечена.</p>'; return; }
  const sug = st.twice ? (h < 15 ? 1 : 2) : 1;
  el.innerHTML = `<p>Запись закончилась. Отметить практику?</p><div class="marks" style="justify-content:center">${todo.map(([n, label]) => `<button class="chk${n === sug ? ' sug' : ''}" data-med="${n}"><i></i>${label}</button>`).join('')}</div>`;
  el.querySelectorAll('[data-med]').forEach((b) => b.addEventListener('click', async () => { await act(`mf:done:${b.dataset.med}`, b); closeMed(); }));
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
    if (b.dataset.why === 'time') return toast('Время напоминания меняется в Настройках.', 4000);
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

// Для картинок стадия зверя — число (heroStage), а не подпись.
const vis = () => ({ ...st, stage: st.heroStage || undefined, scene: { w: st.week, d: st.lights } });
// --- «Мой путь»: тропа змейкой из восьми кругов. Ряды по 4 на компьютере и по 2 на телефоне. ---
const WEEK_IC = ['🌾', '💧', '🌳', '🪨', '🌸', '🏡', '🌿', '🌄'];
let pathSel = null;
function drawPath() {
  const per = innerWidth < 640 ? 2 : 4, cur = st.finished ? 9 : st.week;
  const sel = pathSel || Math.min(cur, 8);
  const rows = [];
  for (let r = 0; r < 8 / per; r++) { const ws = st.weeks.slice(r * per, r * per + per); rows.push(r % 2 ? ws.reverse() : ws); }
  const node = (w) => {
    const state = w.n < cur ? 'done' : w.n === cur ? 'current' : 'next';
    const inner = state === 'current'
      ? `<svg viewBox="0 0 400 400">${heroSvg(st.hero, st.heroStage || heroStage(0, st.week), 200, 200, 330, art)}</svg>`
      : state === 'done' ? `<span class="ic">${IC('flame', '🔥')}</span><b>${w.days || 0}</b>` : `<span class="ic">${IC(`path_${w.n}`, WEEK_IC[w.n - 1])}</span>`;
    return `<button class="stop ${state}${w.n === sel ? ' sel' : ''}" data-w="${w.n}">${state === 'next' ? `<span class="lock" aria-label="закрыта">${IC('lock', '🔒')}</span>` : '<span class="lock"></span>'}<span class="disc">${inner}</span><span class="cap">Неделя ${w.n}<br><b>${esc(w.title)}</b></span></button>`;
  };
  $('path').innerHTML = `<div class="grid"><div class="card trailcard"><div class="trail" style="--per:${per}"><svg class="tline"></svg>
    ${rows.map((r) => `<div class="trow">${r.map(node).join('')}</div>`).join('')}</div>
    <p class="soft-note">${esc(st.heroName)} растёт за дни практики: примерно каждые три дня новая стадия. ${IC('flame', '🔥')} — дни с практикой, ${IC('lock', '🔒')} — недели, которые ещё впереди. Пропуски нигде не отмечаются.</p></div></div>`;
  $('path').querySelectorAll('.stop').forEach((b) => b.addEventListener('click', () => { pathSel = Number(b.dataset.w); drawPath(); drawWeek(); }));
  requestAnimationFrame(() => trailLine(cur));
}
function trailLine(cur) {
  const box = $('path').querySelector('.trail'); if (!box || box.offsetParent === null) return;
  const svg = box.querySelector('.tline'), R = box.getBoundingClientRect();
  const pts = [...box.querySelectorAll('.stop')].map((b) => ({ n: Number(b.dataset.w), r: b.querySelector('.disc').getBoundingClientRect() }))
    .sort((a, b) => a.n - b.n).map((x) => ({ n: x.n, x: x.r.left + x.r.width / 2 - R.left, y: x.r.top + x.r.height / 2 - R.top, rad: x.r.width / 2 }));
  svg.setAttribute('width', R.width); svg.setAttribute('height', R.height);
  let done = '', rest = '';
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    let d;
    if (Math.abs(a.y - b.y) < 2) d = `M${a.x} ${a.y} L${b.x} ${b.y}`;
    else { const side = a.x > R.width / 2 ? 1 : -1, off = a.rad + 26, ex = a.x + side * off; d = `M${a.x} ${a.y} C${ex} ${a.y} ${ex} ${b.y} ${b.x} ${b.y}`; }
    if (b.n <= cur) done += d; else rest += d;
  }
  svg.innerHTML = `<path d="${rest}" class="rest"/><path d="${done}" class="done"/>`;
}
addEventListener('resize', () => { if (st && st.started && !$('path').hidden) drawPath(); });

const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
function drawWeek() {
  if (st.finished) { $('week').innerHTML = ''; return; }
  const sel = pathSel || st.week;
  if (sel !== st.week) {
    const w = st.weeks[sel - 1];
    $('week').innerHTML = `<div class="grid"><div class="card"><h2>Неделя ${sel}. ${esc(w.title)}</h2><p class="soft-note">${w.status === 'done' ? `Пройдена. Дней с практикой: ${w.days || 0}.` : `Откроется после недели ${sel - 1}.`}</p></div></div>`;
    return;
  }
  const days = st.days || [];
  $('week').innerHTML = `<div class="grid"><div class="card"><h2>Неделя ${st.week}. ${esc(st.weeks[st.week - 1].title)}</h2><p>${esc(st.idea)}</p>
    <div class="wdays">${days.map((d) => { const dt = parse(d.date); const mk = dayMarks((st.calendar && st.calendar.days[d.date]) || (d.main ? d : null));
      return `<div class="wday${d.today ? ' today' : ''}${d.future ? ' future' : ''}${warm(mk.length)}"><small>${WD[(dt.getUTCDay() + 6) % 7]}</small><b>${dt.getUTCDate()}</b>${marksHtml(mk, innerWidth < 640 ? 3 : 99)}</div>`; }).join('')}</div>
    <p class="soft-note">День ${st.day} из 7. Огоньков: ${st.lights}.</p></div></div>`;
}

// --- Календарь: настоящие даты, огоньки по числу практик, начала недель подписаны. ---
const MONTHS_G = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const iso = (d) => d.toISOString().slice(0, 10);
const parse = (s) => new Date(s + 'T00:00:00Z');
let calOpen = false;
// Значки всего, что отмечено в этот день: ☀ и 🌙 за медитацию, дальше значки заданий.
const dayMarks = (info) => !info ? [] : [...(info.am ? [SUN()] : []), ...(info.pm ? [MOON()] : []), ...(info.icons || []).map(itemIc)];
const marksHtml = (m, max) => {
  if (!m.length) return '';
  const show = m.length > max ? m.slice(0, max - 1) : m;
  return `<span class="dics">${show.map((x) => `<i>${x}</i>`).join('')}${m.length > show.length ? `<em>+${m.length - show.length}</em>` : ''}</span>`;
};
const warm = (n) => (n >= 5 ? ' l3' : n >= 3 ? ' l2' : n >= 1 ? ' l1' : '');
function drawCal() {
  const c = st.calendar;
  if (!c) { $('cal').innerHTML = ''; return; }
  const starts = Object.fromEntries(c.weeks.map((w) => [w.start, w]));
  const weekAt = (day) => { let cur = null; for (const w of c.weeks) if (w.start <= day) cur = w; return cur; };
  const first = parse(c.first), last = parse(c.today);
  let html = `<details class="card calbox"${calOpen ? ' open' : ''}><summary>Календарь</summary><p><b>Сейчас неделя ${st.week > 8 ? 8 : st.week}.</b> <small>В клетке значки всего, что сделано в этот день.</small></p>`;
  for (let m = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1)); m <= last; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
    html += `<h2 class="month">${MONTHS[m.getUTCMonth()]} ${m.getUTCFullYear()}</h2><div class="cal"><b>Пн</b><b>Вт</b><b>Ср</b><b>Чт</b><b>Пт</b><b>Сб</b><b>Вс</b>`;
    const pad = (m.getUTCDay() + 6) % 7, mStarts = [];
    html += '<i></i>'.repeat(pad);
    for (let d = new Date(m); d.getUTCMonth() === m.getUTCMonth(); d = new Date(d.getTime() + 864e5)) {
      const day = iso(d), info = c.days[day], inCourse = day >= c.first && day <= c.today;
      const w = starts[day];
      const mk = dayMarks(info);
      if (w) mStarts.push(`неделя ${w.week}${w.again ? ' (повтор)' : ''} началась ${d.getUTCDate()} ${MONTHS_G[d.getUTCMonth()]}`);
      html += `<button class="day${w ? ' wstart' : ''}${day === c.today ? ' today' : ''}${inCourse ? '' : ' out'}${warm(mk.length)}" ${inCourse ? `data-day="${day}"` : 'disabled'}>
        <span class="n">${d.getUTCDate()}</span>
        ${marksHtml(mk, innerWidth < 640 ? 3 : 99)}</button>`;
    }
    html += '</div>';
    if (mStarts.length) html += `<p class="wkline"><small>${mStarts.map((x) => x[0].toUpperCase() + x.slice(1)).join('. ')}.</small></p>`;
  }
  html += '<div id="dayInfo"></div></details>';
  $('cal').innerHTML = html;
  $('cal').querySelector('.calbox').addEventListener('toggle', (e) => { calOpen = e.target.open; });
  $('cal').querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
    const day = b.dataset.day, info = c.days[day] || {}, w = weekAt(day);
    const parts = [];
    if (info.am) parts.push(`${SUN()} медитация утром`);
    if (info.pm) parts.push(`${MOON()} медитация вечером`);
    (info.items || []).forEach((t, k) => parts.push(`${(info.icons && info.icons[k] ? itemIc(info.icons[k]) : '•')} ${esc(t)}`));
    if (info.bs) parts.push(`передышек: ${info.bs}`);
    const d = parse(day);
    $('dayInfo').innerHTML = `<div class="row"><div class="t"><b>${d.getUTCDate()} ${MONTHS_G[d.getUTCMonth()]}${w ? ` · неделя ${w.week}${w.again ? ' (ещё раз)' : ''}, ${esc(w.title)}` : ''}</b>
      ${parts.length ? `<ul class="dlist">${parts.map((x) => `<li>${x}</li>`).join('')}</ul>` : '<small>В этот день практики не было, и это нормально.</small>'}${info.note ? `<small>«${esc(info.note)}»</small>` : ''}</div></div>`;
  }));
}

// --- Первая страница: все выборы сразу. Потом это вкладка «Настройки». ---
const TZ = [[60, 'Белград'], [120, 'Кипр'], [120, 'Калининград'], [180, 'Москва'], [240, 'Самара'], [300, 'Екатеринбург'], [360, 'Омск'], [420, 'Новосибирск'], [480, 'Иркутск'], [540, 'Якутск'], [600, 'Владивосток'], [0, 'Лондон'], [60, 'Берлин, Париж'], [-300, 'Нью-Йорк']];
let preview = null;
function stopPreview() { if (preview) { preview.pause(); preview = null; } document.querySelectorAll('[data-prev]').forEach((b) => { b.textContent = '▶'; }); }
let draft = null;
function drawSetup() {
  const s = st.settings || {};
  const pick = { hero: s.hero || 'cat', voice: s.voice || 'arseniy', bg: s.bg || 'surf', hour: s.hour ?? 8, hour2: s.hour2 ?? 'off', tz: s.tz ?? -new Date().getTimezoneOffset() };
  if (!s.seen && !st.started) pick.tz = -new Date().getTimezoneOffset();
  // До старта выбор живёт в черновике: если страница перерисуется, выбранное не сбросится.
  if (!st.started || st.finished) { if (draft) Object.assign(pick, draft); draft = pick; }
  const tzList = TZ.some(([m]) => m === pick.tz) ? TZ : [[pick.tz, `UTC${pick.tz >= 0 ? '+' : ''}${pick.tz / 60}`], ...TZ];
  // Один пункт на смещение может быть у нескольких городов: выбираем город по поясу браузера, иначе первый подходящий.
  let zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
  const byZone = { 'Europe/Belgrade': 'Белград', 'Asia/Nicosia': 'Кипр', 'Europe/Nicosia': 'Кипр', 'Asia/Famagusta': 'Кипр', 'Europe/Kaliningrad': 'Калининград', 'Europe/Berlin': 'Берлин, Париж', 'Europe/Paris': 'Берлин, Париж' };
  let tzSel = tzList.findIndex(([m, n]) => m === pick.tz && n === byZone[zone]);
  if (tzSel < 0) tzSel = tzList.findIndex(([m]) => m === pick.tz);
  const hours = (sel, withOff) => (withOff ? `<option value="off" ${sel === 'off' ? 'selected' : ''}>не напоминать</option>` : '') + Array.from({ length: 18 }, (_, i) => i + 6).map((h) => `<option value="${h}" ${String(sel) === String(h) ? 'selected' : ''}>${h}:00</option>`).join('');
  $('setup').innerHTML = `<div class="card">
    <h2>${st.started ? 'Настройки' : 'Начнём'}</h2>${st.started ? '' : `<p class="soft-note">Всё уже выбрано, можно сразу начать. Поменять можно в любой момент, прогресс сохранится.</p>`}
    <h3>Кто пойдёт с тобой</h3><div class="heroes">${s.heroes.map((h) => `<button class="hero${h.id === pick.hero ? ' on' : ''}" data-hero="${h.id}">
      <svg viewBox="0 0 400 400">${heroSvg(h.id, 16, 200, 200, 300, art)}</svg><span>${esc(h.name)}</span></button>`).join('')}</div>
    <p class="soft-note">Каждый вылупится из яйца и будет расти вместе с тобой.</p>
    <h3>Голос</h3><div class="chips">${s.voices.map((v) => `<span class="pair"><button class="chip${v.id === pick.voice ? ' on' : ''}" data-voice="${v.id}">${esc(v.name)}</button>${s.preview[v.id] ? `<button class="chip prev" data-prev="v:${s.preview[v.id]}" aria-label="Послушать">▶</button>` : ''}</span>`).join('')}</div>
    <h3>Фон за голосом</h3><div class="chips">${s.bgs.map((b) => `<span class="pair"><button class="chip${b.id === pick.bg ? ' on' : ''}" data-bg="${b.id}">${esc(b.name.replace(/^[^\p{L}]+/u, ""))}</button>${['none', 'random'].includes(b.id) ? '' : `<button class="chip prev" data-prev="b:${b.id}" aria-label="Послушать">▶</button>`}</span>`).join('')}</div>
    <label class="vol"><small>Громкость фона</small><input class="seek" id="sVol" type="range" min="0" max="1" step="0.05" value="${localStorage.getItem(BG_VOL_KEY) ?? 0.6}" style="--p:${Number(localStorage.getItem(BG_VOL_KEY) ?? 0.6) * 100}%"></label>
    <h3>Когда напоминать о практике</h3>
    <div class="selects"><label>${SUN()} Утром<select id="sHour">${hours(pick.hour)}</select></label>
      <label>${MOON()} Вечером<select id="sHour2">${hours(pick.hour2, true)}</select></label>
      <label>Часовой пояс<select id="sTz">${tzList.map(([m, n], i) => `<option value="${m}" ${i === tzSel ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>
    <p class="soft-note">В некоторые недели практики две, утром и вечером. Если получилась одна, день засчитан. Вечернее напоминание можно выключить.</p>
    <div class="tgbox">${st.telegram ? '<p class="soft-note">✓ Телеграм подключён: напоминания приходят в One Step.</p><button class="mini soft" id="tgOff">Отключить</button>'
      : '<p class="soft-note">Напоминания присылает бот One Step в Телеграме, со ссылкой сюда.</p><button class="mini" id="tgOn">Получать напоминания в Телеграме</button>'}<p class="hint" id="tgMsg" hidden></p></div>
    <div class="btns"${st.started && !st.finished ? ' style="display:none"' : ''}><button class="btn" id="sGo">${st.started ? 'Сохранить' : 'Начать путь'}</button></div><p class="hint" id="sGoMsg" hidden></p></div>
    ${st.owner && !sandbox ? `<div class="card"><h2>Пригласить</h2><p class="soft-note">Ссылка на одного человека: он откроет её, войдёт, и курс откроется сам.</p>
      <div class="btns"><button class="btn soft" id="sInv">Создать ссылку</button></div><p id="invOut"></p></div>` : ''}
    ${st.started ? `<div class="resetline"><button class="mini soft" id="sReset">Начать сначала</button></div>` : ''}`;
  // После старта каждый выбор сохраняется сразу, без кнопки «Сохранить».
  // Что именно сохранилось — коротко во всплывашке внизу экрана.
  const savedText = (action, el) => {
    const [, k, v] = action.match(/^mf:(\w+):(.+)$/) || [];
    const opt = el.tagName === 'SELECT' ? el.options[el.selectedIndex].textContent.trim() : el.textContent.replace(/^[^\p{L}]+/u, '').trim();
    if (k === 'hero') { const h = (s.heroes || []).find((x) => x.id === v); return `Теперь с тобой ${(h ? h.name : opt).toLowerCase()}`; }
    if (k === 'vo') return `Голос: ${opt}`;
    if (k === 'bg') return `Фон: ${opt.toLowerCase()}`;
    if (k === 'hr') return `Утром напомню в ${opt}`;
    if (k === 'h2') return v === 'off' ? 'Вечером напоминать не буду' : `Вечером напомню в ${opt}`;
    if (k === 'tz') return `Часовой пояс: ${opt}`;
    return 'Сохранено';
  };
  // Выбор виден сразу, сохранение идёт в фоне в общей очереди; ответ сервера применяется, только когда очередь пуста.
  const autosave = (action, el, revert) => {
    if (!st.started || st.finished) return;
    const [, k, v] = action.match(/^mf:(\w+):(.+)$/) || [];
    if (k === 'hero') { const h = (s.heroes || []).find((x) => x.id === v); st.hero = v; if (h) st.heroName = h.name; if (st.settings) st.settings.hero = v; drawOthers(); }
    toast(`✓ ${savedText(action, el)}`, 3000);
    inflight++;
    queue = queue.then(() => call('/api/act', { action })).then((r) => { if (--inflight === 0) { st = r.state; drawOthers(); } })
      .catch(async () => {
        inflight--; if (revert) revert(); toast('Не сохранилось, попробуй ещё раз', 4000);
        try { st = await call('/state'); } catch { /* останется как есть */ }
        if (inflight === 0) drawOthers();
      });
  };
  const toggle = (attr, key, act2) => $('setup').querySelectorAll(`[data-${attr}]`).forEach((b) => b.addEventListener('click', () => {
    const prev = pick[key];
    pick[key] = b.dataset[attr];
    $('setup').querySelectorAll(`[data-${attr}]`).forEach((x) => x.classList.toggle('on', x === b));
    if (prev !== pick[key]) autosave(`${act2}:${pick[key]}`, b, () => { pick[key] = prev; $('setup').querySelectorAll(`[data-${attr}]`).forEach((x) => x.classList.toggle('on', x.dataset[attr] === prev)); });
  }));
  toggle('hero', 'hero', 'mf:hero'); toggle('voice', 'voice', 'mf:vo'); toggle('bg', 'bg', 'mf:bg');
  [['sHour', 'mf:hr'], ['sHour2', 'mf:h2'], ['sTz', 'mf:tz']].forEach(([id, a2]) => {
    const el = $(id); let prev = el.value;
    el.addEventListener('change', () => { const was = prev; prev = el.value; pick[{ sHour: 'hour', sHour2: 'hour2', sTz: 'tz' }[id]] = id === 'sTz' ? Number(el.value) : el.value; autosave(`${a2}:${el.value}`, el, () => { el.value = was; prev = was; }); });
  });
  if ($('sInv')) $('sInv').onclick = async () => {
    try {
      const r = await call('/invite');
      const link = `${location.origin}/onestep/?code=${r.code}`;
      $('invOut').innerHTML = `Ссылка-приглашение:<br><input class="invlink" readonly value="${esc(link)}" onclick="this.select()"><br><button class="btn soft" id="invCopy">Скопировать</button><br><small>Работает один раз. Человек открывает ссылку, входит на сайт, и курс открывается сам. Код, если нужен: <b>${esc(r.code)}</b></small>`;
      $('invCopy').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(link); $('invCopy').textContent = 'Скопировано'; };
    }
    catch { $('invOut').textContent = 'Не получилось создать ссылку.'; }
  };
  if ($('sReset')) $('sReset').onclick = () => {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="mbox" role="dialog" aria-modal="true" aria-labelledby="mT"><button class="mx" aria-label="Закрыть">✕</button>
      <h2 id="mT">Начать сначала?</h2><p>${sandbox ? 'Сбросится пробный путь. Настоящий прогресс останется.' : 'Сбросится весь твой прогресс: дни, огоньки и рост зверя. Вернуть его будет нельзя.'}</p>
      <div class="btns"><button class="btn" id="rNo">Оставить как есть</button><button class="btn soft" id="rYes">Сбросить прогресс</button></div></div>`;
    document.body.append(m);
    const close = () => { m.remove(); document.removeEventListener('keydown', esc1); };
    const esc1 = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc1);
    m.addEventListener('click', (e) => { if (e.target === m) close(); });
    m.querySelector('.mx').onclick = close; m.querySelector('#rNo').onclick = close; m.querySelector('#rNo').focus();
    m.querySelector('#rYes').onclick = async () => {
      try {
        if (sandbox) st = await call('/sandbox', { action: 'reset' });
        else st = (await call('/reset')).state;
        close(); draw.shown = false; note(''); draw(); openTab('setup');
      } catch { m.querySelector('p').textContent = 'Не получилось сбросить. Попробуй ещё раз.'; }
    };
  };
  const tgMsg = (m) => { $('tgMsg').textContent = m; $('tgMsg').hidden = !m; };
  if ($('tgOn')) $('tgOn').onclick = async () => {
    const w = window.open('', '_blank');
    try {
      const r = await call('/tglink');
      if (w) w.location.href = r.url; else location.href = r.url;
      tgMsg('');
      const back = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', back); setTimeout(reload, 800); } };
      document.addEventListener('visibilitychange', back);
    } catch (e) { if (w) w.close(); tgMsg(e.user ? e.message : 'Не получилось открыть Телеграм. Попробуй ещё раз.'); }
  };
  if ($('tgOff')) $('tgOff').onclick = async () => { try { await call('/tgoff'); await reload(); } catch { tgMsg('Не получилось отключить.'); } };
  $('sVol').addEventListener('input', (e) => {
    const v = Number(e.target.value); localStorage.setItem(BG_VOL_KEY, v); e.target.style.setProperty('--p', `${v * 100}%`);
    if (preview && preview.isBg) preview.volume = v;
    if (playing) { playing.level = v; if (playing.bg) playing.bg.volume = v; }
  });
  $('setup').querySelectorAll('[data-prev]').forEach((b) => b.addEventListener('click', () => {
    const was = b.textContent === '■';
    stopPreview(); if (was) return;
    const [k, v] = b.dataset.prev.split(':');
    preview = new Audio(k === 'v' ? audioUrl(v) : `${API}/bg/${v}.mp3`);
    preview.isBg = k === 'b';
    preview.volume = k === 'b' ? Number(localStorage.getItem(BG_VOL_KEY) ?? 0.6) : 1;
    preview.play(); b.textContent = '■';
    setTimeout(() => { if (b.textContent === '■') stopPreview(); }, 20000);
  }));
  $('sGo').addEventListener('click', async () => {
    stopPreview();
    $('sGo').disabled = true; $('sGo').textContent = 'Сохраняю…'; if ($('sGoMsg')) $('sGoMsg').hidden = true;
    const hour = $('sHour').value, tz = $('sTz').value, h2 = $('sHour2').value;
    const steps = [`mf:tz:${tz}`, `mf:vo:${pick.voice}`, `mf:bg:${pick.bg}`];
    if (!st.started || st.finished) steps.push(`mf:hr:${hour}:${pick.hero}`);
    else { if (pick.hero !== s.hero) steps.push(`mf:hero:${pick.hero}`); if (Number(hour) !== s.hour) steps.push(`mf:hr:${hour}`); }
    if (!st.started || st.finished || String(h2) !== String(s.hour2 ?? 'off')) steps.push(`mf:h2:${h2}`);
    steps.push('mf:setup');
    try {
      const r = await call('/api/act', { action: steps.join('|') }); st = r.state;
      draft = null; note(''); draw(); openTab('today');
    } catch (e) {
      const m = e.message === 'login' ? 'Вход на сайте закончился. Обнови страницу и войди ещё раз, выбор сохранится.'
        : e.message === 'setup' ? 'Курс сейчас подключается. Попробуй через минуту.'
        : e.user ? e.message : 'Не получилось сохранить: нет связи с сервером. Попробуй ещё раз через минуту.';
      $('sGo').disabled = false; $('sGo').textContent = st.started ? 'Сохранить' : 'Начать путь';
      const el = $('sGoMsg'); if (el) { el.textContent = m; el.hidden = false; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } else note(m);
    }
  });
}

// ВРЕМЕННО: панель перемотки дней для проверки (видит только владелица).
function drawSandbox() {
  const bar = $('sandbox');
  if (!st.canSandbox && !sandbox) { bar.hidden = true; return; }
  bar.hidden = false;
  if (!sandbox) { bar.innerHTML = '<button class="mini" id="sbOn">🧪 Пробный режим: перемотка дней</button>'; $('sbOn').onclick = async () => { try { await call('/api/sandbox', { action: 'copy' }); } catch { /* останется прежний пробный путь */ } sandbox = true; reload(); }; return; }
  const d = st.sandbox && st.sandbox.today ? st.sandbox.today.split('-').reverse().join('.') : '';
  bar.innerHTML = `<b>🧪 Пробный режим</b> · ${d} · копия твоего прогресса, настоящий не меняется
    <div class="btns"><button class="mini" data-sb="prev">← День назад</button><button class="mini" data-sb="next">Следующий день →</button>
    <select id="sbWeek"><option value="">Перейти к неделе…</option>${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<option value="${n}">Неделя ${n}</option>`).join('')}</select>
    <button class="mini" data-sb="reset">Сначала</button><button class="mini" id="sbOff">Выйти</button></div>`;
  const go = async (a) => { try { st = await call('/api/sandbox', { action: a }); note(''); draw(); } catch { note('Не получилось.'); } };
  bar.querySelectorAll('[data-sb]').forEach((b) => b.addEventListener('click', () => go(b.dataset.sb)));
  $('sbWeek').addEventListener('change', (e) => { if (e.target.value) go(`week:${e.target.value}`); });
  $('sbOff').onclick = () => { sandbox = false; reload(); };
}
async function reload() { try { st = await call('/api/state'); note(''); draw(); } catch { note('Не получилось загрузить.'); } }

function draw() {
  drawSandbox();
  if (st.settings) drawSetup();
  if (!st.started) {
    $('empty').hidden = true; $('nav').hidden = true; $('title').textContent = 'Осознанность'; $('sub').textContent = '8 недель по книге Уильямса и Пенмана';
    ['today', 'path', 'week', 'cal'].forEach((id) => { $(id).hidden = true; }); $('setup').hidden = false;
    return;
  }
  $('nav').hidden = false;
  drawOthers();
}
// Всё, кроме настроек: после сохранения выбора настройки не перерисовываем, чтобы не сбить «Сохранено».
function drawOthers() {
  if (!st.started) return;
  $('title').textContent = st.finished ? 'Курс пройден' : `Неделя ${st.week} из 8 · ${st.weeks[st.week - 1].title}`;
  $('sub').textContent = `${st.heroName}: ${st.stage.toLowerCase()}${st.finished ? '' : ` · огоньков на этой неделе: ${st.lights} из 7`}`;
  drawToday(); drawPath(); drawWeek(); drawCal();
}

// --- Вход ---
// Если человек уже вошёл в сервис входа сайта, а сессии на сайте нет, берём свежий пропуск, как страница кабинета.
async function trySitePass() {
  try {
    const c = await (await fetch('/api/config')).json();
    if (!c || !c.id_origin) return false;
    const pr = await fetch(c.id_origin + '/profile', { credentials: 'include' });
    if (!pr.ok) return false;
    const pass = (await pr.json()).pass;
    if (!pass) return false;
    const r = await fetch('/api/auth/pass', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass }) });
    return r.ok;
  } catch { return false; }
}
// Экран до входа: что за курс, книга, звери, и одно действие — войти или ввести код приглашения.
function intro(action) {
  const heroes = ['dragon', 'cat', 'dog', 'tiger'].map((h) => `<img src="./art/heroes/${h}_s16.png" alt="" loading="lazy">`).join('');
  return `<div class="intro">
    <div class="intro-top"><img class="book" src="./art/book.jpg" alt="Обложка книги «Осознанность» Марка Уильямса и Денни Пенмана">
      <div><h1>Осознанность</h1><p class="lead">Восемь недель по книге Марка Уильямса и Денни Пенмана «Осознанность. Как обрести гармонию в нашем безумном мире».</p></div></div>
    <ul class="what">
      <li><b>Каждый день</b> практика от 8 до 25 минут, с голосом и тихим фоном.</li>
      <li><b>Неделя за неделей</b> тропа из восьми остановок. За каждую практику на ней загорается огонёк.</li>
      <li><b>Твой зверь</b> вылупляется из яйца и растёт, пока ты идёшь.</li>
      <li><b>Без долгов.</b> Пропуск не считается ошибкой, неделю можно повторить.</li>
    </ul>
    <div class="heroes-row">${heroes}</div>
    ${action}
  </div>`;
}
function gate(kind, msg = '', account = '') {
  ['today', 'path', 'week', 'cal', 'setup'].forEach((id) => { $(id).hidden = true; });
  $('nav').hidden = true; document.querySelector('header').hidden = true;
  $('empty').hidden = false;
  if (kind === 'login') {
    try { localStorage.setItem('onestep:back', String(Date.now())); } catch {}
    $('empty').innerHTML = intro(`<div class="act"><a class="btn" href="/account.html?back=onestep">Войти</a>
      <p class="soft-note">Курс открыт только для приглашённых. Войди своим аккаунтом сайта, и страница курса откроется сама.</p></div>`);
    return;
  }
  $('empty').innerHTML = intro(`<div class="act inv"><label for="inv">Код приглашения</label>
    <input id="inv" maxlength="20" placeholder="3FA9C21B" autocomplete="off" spellcheck="false">
    <p class="soft-note" id="invMsg">${esc(msg)}</p></div>`);
  // Курс открывается сам, как только введён полный код (вставка с пробелами и строчными буквами тоже подходит).
  let busy = false;
  const tryCode = async () => {
    const code = $('inv').value.replace(/[^0-9a-f]/gi, '').toUpperCase().slice(0, 8);
    $('inv').value = code;
    if (code.length < 8 || busy) return;
    busy = true; $('invMsg').textContent = 'Открываю…';
    try { await call('/redeem', { code }); boot(); }
    catch (e) { busy = false; $('invMsg').textContent = e.user ? e.message : 'Не получилось. Попробуй ещё раз.'; $('inv').select(); }
  };
  $('inv').addEventListener('input', tryCode);
  $('inv').addEventListener('keydown', (e) => { if (e.key === 'Enter') tryCode(); });
  $('inv').focus();
}
async function boot() {
  $('empty').hidden = true;
  try {
    let r;
    if (linkToken) {
      const t = linkToken; linkToken = '';
      try { await call('/link', { token: t }); }
      catch (e) {
        // Нет аккаунта сайта (или вход не работает): заходим по личной ссылке из бота.
        if (e.message === 'login' || e.message === 'setup') { token = t; try { localStorage.setItem('onestep-token', t); } catch {} }
        else note(e.user ? e.message : '');
      }
    }
    try { r = await call('/state'); }
    catch (e) { if (e.message === 'login' && !token && (await trySitePass())) r = await call('/state'); else throw e; }
    if (r.linked === false || r.invited === false) {
      let saved = ''; try { saved = localStorage.getItem('onestep:code') || ''; } catch {}
      if (saved) {
        try { localStorage.removeItem('onestep:code'); } catch {}
        try { await call('/redeem', { code: saved }); return boot(); }
        catch (e) { return gate('invite', e.user ? e.message : '', r.account); }
      }
      return gate('invite', '', r.account);
    }
    document.querySelector('header').hidden = false;
    try { localStorage.removeItem('onestep:back'); } catch {}
    st = r; draw();
    if (new URLSearchParams(location.search).get('tab') === 'cal') { calOpen = true; drawCal(); openTab('path'); }
  } catch (e) {
    if (e.message === 'login') return gate('login');
    if (e.message === 'setup') { $('sub').textContent = ''; $('empty').hidden = false; $('empty').textContent = 'Курс ещё подключается к сайту. Загляни через несколько минут.'; return; }
    $('sub').textContent = ''; $('empty').hidden = false;
    $('empty').textContent = 'Не получилось загрузить курс. Попробуй обновить страницу чуть позже.';
  }
}
(async () => {
  try { const r = await fetch('./art/manifest.json'); if (r.ok) art.files = (await r.json()).files || []; } catch {}
  boot();
})();
