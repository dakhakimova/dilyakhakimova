// Рисует карту тропы и неделю как SVG. Один и тот же код работает в мини-приложении
// и в scripts/render-maps.mjs (готовые PNG для чата).
// Пока настоящих картинок нет, рисуются заглушки. Когда картинки появятся, они кладутся
// в public/art (имена как в промте: map.png, week_1..8.png, heroes/<зверь>_<1..5>.png)
// и перечисляются в public/art/manifest.json; координаты полянок — в LAYOUT.

export const W = 1080, H = 1920;
export const STAGE_BY_WEEK = [1, 1, 2, 3, 3, 4, 4, 5];
export const stageNum = (week) => (week > 8 ? 5 : STAGE_BY_WEEK[Math.min(Math.max(week, 1), 8) - 1]);

// Рост зверя: STAGE_COUNT стадий, новая каждые DAYS_PER_STAGE дней с практикой (вторая практика за день не ускоряет).
// Чтобы к финалу зверь был взрослым, у каждой недели есть нижняя граница стадии; верхняя — сколько можно набрать к её концу.
// Картинки: heroes/<зверь>_s01.png … _s16.png; если какой-то нет, берётся ближайшая предыдущая.
export const STAGE_COUNT = 16, DAYS_PER_STAGE = 3;
export function stageRange(week) {
  const w = Math.min(Math.max(week, 1), 8);
  const lo = Math.min(STAGE_COUNT, 1 + Math.floor((w - 1) * (STAGE_COUNT - 2) / 7));
  const hi = Math.min(STAGE_COUNT, Math.max(lo, 1 + Math.floor(7 * w / DAYS_PER_STAGE)));
  return [lo, hi];
}
export function heroStage(practiceDays, week, finished) {
  if (finished || week > 8) return STAGE_COUNT;
  const [lo, hi] = stageRange(week);
  return Math.min(hi, Math.max(lo, 1 + Math.floor((practiceDays || 0) / DAYS_PER_STAGE)));
}
// Заглушка рисует 5 обликов: яйцо, яйцо с трещинами, малыш, подросший, взрослый.
export const looks = (stage) => (stage <= 3 ? 1 : stage <= 5 ? 2 : stage <= 9 ? 3 : stage <= 13 ? 4 : 5);
const stageFile = (art, hero, stage) => {
  for (let s = stage; s >= 1; s--) {
    const f = `heroes/${hero}_s${String(s).padStart(2, '0')}.png`;
    if (has(art, f)) return f;
  }
  return null;
};

// Центры 8 полянок на карте (снизу вверх) и камешков на фоне недели. Подогнать под нарисованные картинки.
export const LAYOUT = {
  glades: [[410, 1747], [680, 1459], [421, 1210], [637, 960], [356, 730], [724, 480], [443, 326], [821, 173]],
  stones: [[150, 1650], [330, 1560], [520, 1620], [700, 1530], [860, 1430], [700, 1300], [520, 1220]],
  weekHero: [430, 1000],
};

const HERO_COLORS = {
  dragon: { body: '#4E9F6E', belly: '#E8C46A', emoji: '🐉', baby: '🐲' },
  cat: { body: '#8FA3B8', belly: '#FFFFFF', emoji: '🐈', baby: '🐱' },
  dog: { body: '#D4A46A', belly: '#FFFFFF', emoji: '🐕', baby: '🐶' },
  tiger: { body: '#E58A3A', belly: '#3B2A1E', emoji: '🐅', baby: '🐯' },
};
const C = { sage: '#9DB89A', cream: '#F7F1E3', blue: '#A9C3D6', gold: '#E9B949', ink: '#4A5248', path: '#EADFC6' };
const ICONS = {
  raisin: '🍇', chocolate: '🍫', toothbrush: '🪥', tea: '🍵', chair: '🪑', walk: '🚶', paws: '🐾', hourglass: '⏳', tv: '📺', cinema: '🎬',
  seeds: '🌱', bicycle: '🚲', gift: '🎁', baskets: '🧺', sunrise: '🌅', card: '📝', main: '☀️', sun: '☀️', moon: '🌙', bs: '⏳',
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const has = (art, f) => art && art.files && art.files.includes(f);
const img = (art, f, x, y, w, h) => `<image href="${esc(art.base + f)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;

// Заглушка героя: яйцо с узором, трещины, потом эмодзи зверя растущего размера.
// stage — 1..STAGE_COUNT.
// scene — { w, d }: картинка дня days/<зверь>_w<неделя>d<день>.png, если нарисована (d 1..6 — дни практики недели, 7 — отдых).
export function heroSvg(hero, stage16, cx, cy, size, art, scene) {
  const sf = scene && scene.d >= 1 ? `days/${hero}_w${scene.w}d${Math.min(scene.d, 7)}.png` : null;
  const file = sf && has(art, sf) ? sf : stageFile(art, hero, stage16);
  if (file) return img(art, file, cx - size / 2, cy - size / 2, size, size);
  const stage = looks(stage16);
  const c = HERO_COLORS[hero] || HERO_COLORS.cat;
  const r = size * 0.32;
  const egg = (cracks) => `
    <ellipse cx="${cx}" cy="${cy + size * 0.42}" rx="${r * 1.2}" ry="${r * 0.25}" fill="#000" opacity=".08"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 1.28}" fill="${C.cream}" stroke="${c.body}" stroke-width="${size * 0.03}"/>
    ${[-0.5, 0, 0.5].map((dy) => `<path d="M${cx - r * 0.8} ${cy + dy * r} q${r * 0.4} ${-r * 0.25} ${r * 0.8} 0 t${r * 0.8} 0" fill="none" stroke="${c.body}" stroke-width="${size * 0.025}" opacity=".7"/>`).join('')}
    ${cracks ? `<path d="M${cx - r * 0.6} ${cy - r * 0.5} l${r * 0.25} ${r * 0.2} l${r * 0.2} ${-r * 0.25} l${r * 0.25} ${r * 0.25} l${r * 0.2} ${-r * 0.2} l${r * 0.3} ${r * 0.2}" fill="none" stroke="${C.ink}" stroke-width="${size * 0.02}"/>
      <ellipse cx="${cx - r * 0.18}" cy="${cy - r * 0.62}" rx="${r * 0.07}" ry="${r * 0.1}" fill="${C.ink}"/>
      <ellipse cx="${cx + r * 0.18}" cy="${cy - r * 0.62}" rx="${r * 0.07}" ry="${r * 0.1}" fill="${C.ink}"/>` : ''}`;
  if (stage === 1) return `<g>${egg(false)}</g>`;
  if (stage === 2) return `<g>${egg(true)}</g>`;
  const scale = { 3: 0.55, 4: 0.75, 5: 0.95 }[stage];
  const shell = stage === 3 ? `<path d="M${cx - r} ${cy + r * 0.3} q${r} ${r * 1.4} ${r * 2} 0 l-${r * 0.3} -${r * 0.25} l-${r * 0.35} ${r * 0.2} l-${r * 0.35} -${r * 0.25} l-${r * 0.35} ${r * 0.25} l-${r * 0.3} -${r * 0.2} z" fill="${C.cream}" stroke="${c.body}" stroke-width="${size * 0.03}"/>` : '';
  const emo = stage === 3 ? c.baby : c.emoji;
  return `<g>
    <ellipse cx="${cx}" cy="${cy + size * 0.42}" rx="${size * 0.35 * scale}" ry="${size * 0.06}" fill="#000" opacity=".08"/>
    <text x="${cx}" y="${cy + size * 0.36 * scale}" font-size="${size * scale}" text-anchor="middle" font-family="Noto Color Emoji, Apple Color Emoji, sans-serif">${emo}</text>
    ${shell}
  </g>`;
}

function mapBackground(art) {
  if (has(art, 'map.png')) return img(art, 'map.png', 0, 0, W, H);
  return `
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#F9DDB1"/><stop offset=".25" stop-color="${C.cream}"/><stop offset="1" stop-color="#DCE8D5"/>
    </linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    <circle cx="${W / 2}" cy="230" r="120" fill="#FBE3A8" opacity=".8"/>
    <path d="M0 420 Q270 300 540 380 T1080 340 V${H} H0Z" fill="#CFE0C8"/>
    <path d="M0 900 Q300 800 600 880 T1080 840 V${H} H0Z" fill="#BFD6B7"/>
    <path d="M0 1400 Q300 1320 640 1400 T1080 1360 V${H} H0Z" fill="#B0CBA6"/>`;
}

// Плавная тропа через точки (Catmull-Rom → кривые Безье). Возвращает path d и функцию точки на отрезке.
function smooth(points) {
  const segs = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i], p1 = points[i], p2 = points[i + 1], p3 = points[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    segs.push([p1, c1, c2, p2]);
  }
  const d = `M${points[0][0]} ${points[0][1]} ` + segs.map(([, a, b, e]) => `C${a[0]} ${a[1]} ${b[0]} ${b[1]} ${e[0]} ${e[1]}`).join(' ');
  const at = (i, t) => {
    const [a, b, c, e] = segs[i], u = 1 - t;
    return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * e[k]);
  };
  return { d, at };
}

function light(x, y, on, r = 16) {
  return on
    ? `<circle cx="${x}" cy="${y}" r="${r * 2.2}" fill="${C.gold}" opacity=".25"/><circle cx="${x}" cy="${y}" r="${r}" fill="${C.gold}" stroke="#fff" stroke-width="4"/>`
    : `<circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="#fff" opacity=".7"/>`;
}

// Вся тропа: 8 полянок, огоньки текущей недели на отрезке к следующей полянке, герой на своей полянке.
// state: { hero, week (1..8, 9 = курс пройден), lights (0..7), weeks?: [{ title, days }] }
export function renderMap(state, art) {
  const g = LAYOUT.glades;
  const top = [Math.min(g[7][0] + 60, W - 60), Math.max(g[7][1] - 220, 40)];
  const { d, at } = smooth([...g, top]);
  const week = state.week;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${mapBackground(art)}`;
  // На нарисованной карте тропа уже есть: рисуем только пунктир поверх.
  if (!has(art, 'map.png')) out += `<path d="${d}" fill="none" stroke="${C.path}" stroke-width="56" stroke-linecap="round" opacity=".95"/>`;
  out += `<path d="${d}" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="2 26" stroke-linecap="round" opacity=".8"/>`;
  // Пройденные отрезки светятся сплошной золотой линией.
  for (let i = 0; i < 8; i++) {
    if (i + 1 < week) {
      const pts = Array.from({ length: 13 }, (_, k) => at(i, k / 12));
      out += `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${C.gold}" stroke-width="14" stroke-linecap="round" opacity=".85"/>`;
    }
  }
  if (week <= 8) {
    for (let k = 0; k < 7; k++) {
      const [x, y] = at(week - 1, 0.26 + k * 0.62 / 6);
      out += light(x, y, k < state.lights);
    }
  }
  g.forEach(([x, y], i) => {
    const n = i + 1;
    const done = n < week, cur = n === week;
    out += `<circle cx="${x}" cy="${y}" r="${cur ? 78 : 62}" fill="${done ? C.sage : cur ? '#FFF6DC' : '#EEE8DA'}" stroke="${done || cur ? C.gold : '#D8CFBD'}" stroke-width="${cur ? 10 : 6}"/>`;
    out += `<text x="${x}" y="${y + 20}" font-size="56" font-weight="700" text-anchor="middle" fill="${done ? '#fff' : C.ink}" font-family="Inter, sans-serif">${done ? '✓' : n}</text>`;
    const title = state.weeks?.[i]?.title;
    if (title) {
      const left = x > W / 2;
      out += `<text x="${left ? x - 100 : x + 100}" y="${y + 14}" font-size="40" text-anchor="${left ? 'end' : 'start'}" fill="${C.ink}" font-family="Inter, sans-serif" font-weight="600">${esc(title)}</text>`;
    }
  });
  // Герой стоит сбоку от своей полянки, со стороны края, чтобы не закрывать огоньки и подпись.
  const stage = state.stage || heroStage(0, week);
  if (week > 8) out += heroSvg(state.hero, STAGE_COUNT, 300, 170, 300, art);
  else {
    const [x, y] = g[week - 1];
    const side = x > W / 2 ? 1 : -1;
    out += heroSvg(state.hero, stage, Math.min(Math.max(x + side * 190, 130), W - 130), y - 70, 250, art, state.scene || { w: week, d: state.lights });
  }
  return out + '</svg>';
}

// Приветствие: все четыре зверя вместе, 1080×1080. Если художник нарисует общую картинку, она лежит в art/welcome.png.
export function renderWelcome(art) {
  const S = 1080;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">`;
  if (has(art, 'welcome.png')) return out + img(art, 'welcome.png', 0, 0, S, S) + '</svg>';
  out += `<defs><linearGradient id="wsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F9DDB1"/><stop offset=".45" stop-color="${C.cream}"/><stop offset="1" stop-color="#DCE8D5"/></linearGradient></defs>
    <rect width="${S}" height="${S}" fill="url(#wsky)"/><circle cx="${S / 2}" cy="150" r="110" fill="#FBE3A8" opacity=".8"/>
    <path d="M0 620 Q270 540 540 600 T1080 570 V${S} H0Z" fill="#CFE0C8"/><path d="M0 860 Q300 800 600 850 T1080 830 V${S} H0Z" fill="#BFD6B7"/>`;
  const names = { dragon: 'Дракон', cat: 'Котик', dog: 'Собачка', tiger: 'Тигр' };
  [['dragon', 290, 380], ['cat', 790, 380], ['dog', 290, 790], ['tiger', 790, 790]].forEach(([h, x, y]) => {
    out += heroSvg(h, STAGE_COUNT, x, y, 300, art);
    out += `<text x="${x}" y="${y + 200}" font-size="52" font-weight="700" text-anchor="middle" fill="${C.ink}" font-family="Inter, sans-serif">${names[h]}</text>`;
  });
  return out + '</svg>';
}

// Неделя крупно: 7 камешков, по одному на день. Сделанный день светится и несёт значок,
// несделанный остаётся просто камешком. Задания недели — значки над тропой.
// state: { hero, week, days: [{ main, bs, today, future }], items: [{ icon, done }] }
export function renderWeek(state, art) {
  const week = Math.min(state.week, 8);
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`;
  if (has(art, `week_${week}.png`)) out += img(art, `week_${week}.png`, 0, 0, W, H);
  else {
    const tint = ['#DCE8D5', '#D3E3C7', '#CFE3E3', '#D5E2EE', '#DADDE3', '#F1E1E3', '#E2E8D0', '#F6E3C5'][week - 1];
    out += `<rect width="${W}" height="${H}" fill="${tint}"/><path d="M0 1150 Q540 1050 1080 1150 V${H} H0Z" fill="#fff" opacity=".35"/>`;
  }
  const s = LAYOUT.stones;
  const { d } = smooth(s);
  out += `<path d="${d}" fill="none" stroke="${C.path}" stroke-width="120" stroke-linecap="round" opacity=".9"/>`;
  s.forEach(([x, y], i) => {
    const day = state.days?.[i] || {};
    const lit = day.main || day.bs > 0;
    const both = day.am && day.pm;
    const E = 'font-family="Noto Color Emoji, Apple Color Emoji, sans-serif"';
    // ☀ утренняя (или единственная) практика, 🌙 вечерняя; обе — камешек теплее и оба значка.
    const mark = day.main
      ? (both ? `<text x="${x - 30}" y="${y + 18}" font-size="48" text-anchor="middle" ${E}>${ICONS.sun}</text><text x="${x + 30}" y="${y + 18}" font-size="48" text-anchor="middle" ${E}>${ICONS.moon}</text>`
        : `<text x="${x}" y="${y + 20}" font-size="56" text-anchor="middle" ${E}>${day.pm ? ICONS.moon : ICONS.sun}</text>`)
      : `<text x="${x}" y="${y + 20}" font-size="56" text-anchor="middle" ${E}>${ICONS.bs}</text>`;
    out += lit
      ? `<ellipse cx="${x}" cy="${y}" rx="${both ? 108 : 96}" ry="${both ? 76 : 66}" fill="${both ? '#F0A24A' : C.gold}" opacity="${both ? 0.45 : 0.3}"/><ellipse cx="${x}" cy="${y}" rx="${both ? 84 : 74}" ry="${both ? 56 : 50}" fill="${both ? '#F4B860' : '#F6D98A'}" stroke="#fff" stroke-width="6"/>
         ${mark}`
      : `<ellipse cx="${x}" cy="${y}" rx="70" ry="46" fill="${day.future ? '#EFEAE0' : '#E0D8C8'}" stroke="${day.today ? C.gold : '#fff'}" stroke-width="${day.today ? 8 : 4}" ${day.today ? 'stroke-dasharray="14 10"' : ''}/>`;
    out += `<text x="${x}" y="${y + 100}" font-size="34" text-anchor="middle" fill="${C.ink}" font-family="Inter, sans-serif" opacity=".7">${i + 1}</text>`;
  });
  (state.items || []).forEach((it, i) => {
    const x = 160 + i * 190, y = 260;
    out += `<circle cx="${x}" cy="${y}" r="70" fill="${it.done ? '#FFF6DC' : '#ffffff'}" opacity="${it.done ? 1 : 0.6}" stroke="${it.done ? C.gold : '#D8CFBD'}" stroke-width="6"/>
      ${has(art, `icons/${it.icon}.png`) ? `<g opacity="${it.done ? 1 : 0.45}">${img(art, `icons/${it.icon}.png`, x - 50, y - 50, 100, 100).replace('.png"', '.png?v=2"')}</g>`
        : `<text x="${x}" y="${y + 24}" font-size="64" text-anchor="middle" opacity="${it.done ? 1 : 0.45}" font-family="Noto Color Emoji, Apple Color Emoji, sans-serif">${ICONS[it.icon] || '•'}</text>`}
      ${it.done ? `<circle cx="${x + 50}" cy="${y - 50}" r="22" fill="${C.sage}"/><text x="${x + 50}" y="${y - 40}" font-size="28" text-anchor="middle" fill="#fff" font-family="Inter">✓</text>` : ''}`;
  });
  const [hx, hy] = LAYOUT.weekHero;
  out += heroSvg(state.hero, state.stage || heroStage(0, state.week), hx, hy, 420, art, state.scene);
  return out + '</svg>';
}

export { ICONS };
