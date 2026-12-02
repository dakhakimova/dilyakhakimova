/* «Пока закрыто» (решение Дили, 2.12.2026): курсы и игры ещё не готовы, на открытых страницах сайта не должно быть
   ни одной ссылки внутрь них. Один переключатель — список HOLD ниже. Пустой список — всё возвращается как было.

   Как работает (прогон в конце node tools/bake-i18n.js, повторный прогон ничего не меняет):
   - ссылка <a href="/probability/…"> на любой странице вне закрытых разделов становится <a data-held-href="…">:
     без href это не ссылка, а home.css гасит её вид; кнопки .btn и «→»-ссылки .more прячутся целиком;
   - элемент с data-hold-hide="/play/" прячется (hidden), пока раздел закрыт (например, карточка рубрики «Игры»);
   - элемент с data-hold-show="/probability/" виден только пока закрыт (метка «скоро»);
   - элемент с data-hold-card="/probability/" получает класс faded (серая карточка), пока закрыт.
   Шапка (пункт «Игры») и футер (строка «Бесплатные курсы») — в tools/chrome.js по тому же списку.
   Страницы ШАДа /shad/ не трогаем: студенты ходят по прямым ссылкам. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');

const HOLD = ['/probability/', '/signal/', '/ab-basics/', '/play/', '/stats/', '/ab/', '/causal/', '/map/', '/courses/', '/start/', '/trainer/'];
// открыто внутри закрытого: калькуляторы из «Плюшек»
const ALLOW = ['/play/sample-size/', '/play/srm-check/'];

const norm = h => h.split(/[?#]/)[0];
function held(href){
  if (!href || !href.startsWith('/')) return false;
  const p = norm(href), q = p.endsWith('/') ? p : p + '/';
  if (ALLOW.some(a => p.startsWith(a) || q === a)) return false;
  return HOLD.some(h => p.startsWith(h) || q === h);
}

function apply(html){
  // ссылки
  html = html.replace(/<a\b[^>]*>/g, tag => {
    const h = (tag.match(/\shref="([^"]*)"/) || [])[1], d = (tag.match(/\sdata-held-href="([^"]*)"/) || [])[1];
    if (h !== undefined && held(h)) return tag.replace(/\shref="([^"]*)"/, ' data-held-href="$1"');
    if (d !== undefined && !held(d)) return tag.replace(/\sdata-held-href="([^"]*)"/, ' href="$1"');
    return tag;
  });
  // прятать / показывать / серить
  html = html.replace(/<[a-z][a-z0-9]*\b[^>]*\sdata-hold-(hide|show|card)="([^"]*)"[^>]*>/g, (tag, kind, p) => {
    const on = held(p);
    if (kind === 'card'){
      const has = /\sclass="[^"]*\bfaded\b/.test(tag);
      if (on && !has) return /\sclass="/.test(tag) ? tag.replace(/\sclass="/, ' class="faded ') : tag.replace(/>$/, ' class="faded">');
      if (!on && has) return tag.replace(/\bfaded ?/, '').replace(/\sclass=""/, '');
      return tag;
    }
    const hide = kind === 'hide' ? on : !on, has = /\shidden(?=[\s>])/.test(tag);
    if (hide && !has) return tag.replace(/>$/, ' hidden>');
    if (!hide && has) return tag.replace(/\shidden(?=[\s>])/, '');
    return tag;
  });
  return html;
}

function pages(dir = ROOT, out = []){
  for (const e of fs.readdirSync(dir, {withFileTypes: true})){
    if (e.name.startsWith('.') || ['node_modules', 'tools', 'shad', 'fonts', 'img'].includes(e.name) && dir === ROOT) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) pages(f, out);
    else if (e.name.endsWith('.html')) out.push(f);
  }
  return out;
}

function run(){
  let n = 0;
  for (const f of pages()){
    const url = '/' + path.relative(ROOT, f).replace(/index\.html$/, '');
    if (held(url)) continue;   // внутри закрытых разделов ссылки остаются
    const html = fs.readFileSync(f, 'utf8'), res = apply(html);
    if (res !== html){ fs.writeFileSync(f, res); n++; }
  }
  // карта сайта (её заново пишет build-terms.js при каждой сборке): закрытые адреса не отдаём роботам
  const sm = path.join(ROOT, 'sitemap.xml');
  if (fs.existsSync(sm)){
    const x = fs.readFileSync(sm, 'utf8'), y = x.replace(/\s*<url>\s*<loc>https:\/\/dilyakhakimova\.com([^<]*)<\/loc>[\s\S]*?<\/url>/g, (all, u) => held(u) ? '' : all);
    if (y !== x) fs.writeFileSync(sm, y);
  }
  return n;
}

module.exports = {HOLD, ALLOW, held, apply, run};
if (require.main === module) console.log('hold:', run(), 'страниц обновлено');
