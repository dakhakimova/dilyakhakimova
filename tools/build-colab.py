#!/usr/bin/env python3
"""Собирает Colab-ноутбук занятия ШАДа из исходников слайдов shad/stats2026/0N/src/*.html.

Что попадает: тексты карточек, формулы (в $…$), таблицы, картинки (ссылкой на GitHub), ячейки кода,
условия задач, пустая ячейка «твоё решение» и под ней ответы и решения. Интерактивы и таблицы с формулами —
скриншотами из colab/img (их снимает tools/colab-shots.js с версии с решениями) плюс ссылка на слайд.
Что не попадает: заметки преподавателю.

Запуск: python3 tools/build-colab.py 4 5
"""
import json, re, sys, os, glob
import nbformat as nbf
from bs4 import BeautifulSoup, NavigableString, Tag

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO_RAW = 'https://raw.githubusercontent.com/dakhakimova/dilyakhakimova/{branch}/'
SITE = 'https://dilyakhakimova.com/'
BRANCH = os.environ.get('COLAB_BRANCH', 'main')
TITLES = {4: 'Занятие 4. Проверка гипотез', 5: 'Занятие 5. Интервалы, MDE и A/B-тесты в индустрии'}

INLINE = {'b', 'strong', 'i', 'em', 'code', 'a', 'span', 'sup', 'sub', 'br', 'small', 'u', 'mark'}
GAME_LINE = '> 🎮 Здесь на слайде интерактивный график — [открыть занятие на сайте]({url}).'
page_url = ''
SKIP_CLASSES = {'sn', 'tnote', 'game', 'controls', 'reveal-bar', 'next-step', 'key', 'chart-t', 'out', 'kicker', 'extra-note', 'src-hide'}


CTX = {'stem': '', 'title': '', 'tidx': {}, 'gidx': {}, 'man': {}, 'base': ''}


def norm(k):
    k = k.replace('\u2060', '').replace('\u2011', '-').replace('\u00ad', '')
    return re.sub(r'[\u00a0\u202f\s]+', ' ', k)


def shot(kind, idx):
    if idx is None:
        return None
    f = CTX['man'].get(norm(f"{CTX['stem']}|{CTX['title']}|{kind}{idx}"))
    return CTX['base'] + 'colab/img/' + f if f else None


def game_md(x):
    img = shot('g', x[1])
    line = f'🎮 Интерактив на слайде — [открыть и покрутить на сайте]({page_url}).'
    return (f'![интерактив]({img})\n\n' if img else '') + line


def index_card(card):
    def ok(e):
        return not any('game' in (a.get('class') or []) or 'tnote' in (a.get('class') or []) for a in e.parents)
    CTX['tidx'] = {id(t): i for i, t in enumerate([t for t in card.find_all('table') if ok(t)])}
    CTX['gidx'] = {id(g): i for i, g in enumerate(card.find_all(class_='game'))}


def is_answer(d):
    cls = d.get('class') or []
    if 'rule-d' in cls:
        return True
    s = d.find('summary')
    return 'sol' in cls and s is not None and re.match(r'\s*(Решение|Ответ)', s.get_text())


def math(t):
    t = re.sub(r'\\\[(.+?)\\\]', lambda m: '\n$$' + m.group(1).strip() + '$$\n', t, flags=re.S)
    t = re.sub(r'\\\((.+?)\\\)', lambda m: '$' + m.group(1).strip() + '$', t, flags=re.S)
    return t


def inline(el, img_base):
    """HTML-фрагмент → markdown в одну строку."""
    out = []
    for ch in el.children:
        if isinstance(ch, NavigableString):
            out.append(re.sub(r'\s+', ' ', str(ch)))
            continue
        if not isinstance(ch, Tag):
            continue
        cls = set(ch.get('class') or [])
        if cls & SKIP_CLASSES or ch.name in ('script', 'canvas', 'button', 'input', 'select', 'textarea'):
            continue
        inner = inline(ch, img_base).strip()
        if ch.name in ('b', 'strong'):
            sep = ''
            nx = ch.next_sibling
            if isinstance(nx, Tag) and nx.name == 'span' and ch.previous_sibling is None or (isinstance(nx, Tag) and nx.name == 'span' and ch.parent.name == 'li'):
                sep = ' — '
            out.append((f'**{inner}**' if inner else '') + sep)
        elif ch.name in ('i', 'em'):
            out.append(f'*{inner}*' if inner else '')
        elif ch.name == 'code':
            out.append('`' + ch.get_text() + '`')
        elif ch.name == 'a':
            href = ch.get('href', '')
            if href.startswith('/'):
                href = SITE + href.lstrip('/')
            out.append(f'[{inner}]({href})' if href else inner)
        elif ch.name == 'br':
            out.append('  \n')
        elif ch.name == 'sup':
            out.append('^' + inner)
        elif ch.name == 'sub':
            out.append('_' + inner)
        elif ch.name == 'img':
            out.append(f"![{ch.get('alt', '')}]({img_base}{ch.get('src', '')})")
        else:
            out.append(inline(ch, img_base))
    return ''.join(out)


def table_md(t, img_base):
    rows = []
    for tr in t.find_all('tr'):
        cells = [re.sub(r'\s*\n\s*', ' ', inline(c, img_base).strip().replace('  \n', '<br>')).replace('|', '\\|') or ' ' for c in tr.find_all(['th', 'td'])]
        rows.append(cells)
    if not rows:
        return ''
    w = max(len(r) for r in rows)
    rows = [r + [' '] * (w - len(r)) for r in rows]
    lines = ['| ' + ' | '.join(rows[0]) + ' |', '|' + '---|' * w]
    lines += ['| ' + ' | '.join(r) + ' |' for r in rows[1:]]
    return '\n'.join(lines)


def blocks(el, img_base, quote=False):
    """Блочное содержимое → список markdown-абзацев; ячейки кода и интерактивы — отдельными маркерами."""
    res = []
    buf = []   # подряд идущие строчные узлы — один абзац

    def flush_inline():
        if buf:
            wrap = BeautifulSoup('<span></span>', 'html.parser').span
            for x in buf:
                wrap.append(x)
            t = math(inline(wrap, img_base).strip())
            if t:
                res.append(('md', t))
            buf.clear()
    for ch in list(el.children):
        if isinstance(ch, NavigableString) or (isinstance(ch, Tag) and ch.name in INLINE and not (set(ch.get('class') or []) & SKIP_CLASSES)):
            buf.append(ch.extract() if isinstance(ch, Tag) else NavigableString(str(ch)))
            continue
        flush_inline()
        if not isinstance(ch, Tag):
            continue
        cls = set(ch.get('class') or [])
        if 'game' in cls:
            res.append(('game', CTX['gidx'].get(id(ch))))
            continue
        if cls & SKIP_CLASSES or ch.name in ('script', 'canvas', 'style'):
            continue
        if ch.name == 'details' and is_answer(ch):
            summ = ch.find('summary')
            title = summ.get_text(' ', strip=True) if summ else 'Ответ'
            title = 'Ответ' if 'ответ' in title.lower() else math(title)
            if summ:
                summ.extract()
            body = ch.find(class_='body') or ch
            res.append(('ans', title, blocks(body, img_base)))
            continue
        if ch.name == 'details':
            summ = ch.find('summary')
            title = math(summ.get_text(' ', strip=True)) if summ else ''
            body = ch.find(class_='body') or ch
            if summ:
                summ.extract()
            sub = blocks(body, img_base)
            if title and any(x[0] != 'md' or x[1].strip() for x in sub):
                res.append(('md', f'**{title}**'))
            res += sub
            continue
        if 'cell' in cls:
            ta = ch.find('textarea')
            if ta:
                code = ta.get_text()
                # файлы ячейки лежат на сайте — в Colab читаем их по ссылке с GitHub
                for fpath in (ch.get('data-files') or '').split():
                    fname = os.path.basename(fpath)
                    url = REPO_RAW.format(branch=BRANCH) + fpath.lstrip('/')
                    code = code.replace(f'"{fname}"', f'"{url}"').replace(f"'{fname}'", f"'{url}'")
                res.append(('code', (ch.get('data-title') or ''), code))
            continue
        if ch.name in ('h1',):
            continue
        if ch.name in ('h2', 'h3', 'h4'):
            lvl = {'h2': '###', 'h3': '####', 'h4': '#####'}[ch.name]
            res.append(('md', lvl + ' ' + math(inline(ch, img_base).strip())))
            continue
        if ch.name == 'figure':
            img = ch.find('img')
            if img:
                res.append(('md', f"![{img.get('alt', '')}]({img_base}{img.get('src', '')})"))
            cap = ch.find('figcaption')
            if cap:
                res.append(('md', '*' + math(inline(cap, img_base).strip()) + '*'))
            if not img:
                res += blocks(ch, img_base)
            continue
        if ch.name == 'img':
            res.append(('md', f"![{ch.get('alt', '')}]({img_base}{ch.get('src', '')})"))
            continue
        if ch.name == 'table':
            img = shot('t', CTX['tidx'].get(id(ch)))
            if img and (ch.find('br') or '\\(' in ch.get_text() or '\\[' in ch.get_text()):
                res.append(('md', f'![таблица]({img})'))
            else:
                res.append(('md', math(table_md(ch, img_base))))
            continue
        if ch.name in ('ul', 'ol'):
            items = []
            for k, li in enumerate(ch.find_all('li', recursive=False), 1):
                mark = f'{k}.' if ch.name == 'ol' else '-'
                sub = blocks(li, img_base)
                pad = ' ' * (len(mark) + 1)
                paras = [x[1] if x[0] == 'md' else game_md(x) for x in sub if x[0] in ('md', 'game')]
                txt = '\n\n'.join(p.strip() for p in paras if p.strip())
                txt = txt.replace('\n', '\n' + pad)
                txt = re.sub(r'\n +\n', '\n\n', txt)
                items.append(f'{mark} {txt}')
                for x in sub:
                    if x[0] == 'ans':
                        res.append(x)
                    if x[0] == 'code':
                        res.append(('md', '\n'.join(items)))
                        items = []
                        res.append(x)
            if items:
                sep = '\n\n' if any('\n' in it for it in items) else '\n'
                res.append(('md', sep.join(items)))
            continue
        if 'chat' in cls:
            lines = []
            for m in ch.find_all(class_='msg'):
                who = m.find(class_='who')
                bub = m.find(class_='bubble')
                name = who.get_text(strip=True) if who else ''
                body = bub or m
                for x in body.select('.who, .ava'):
                    x.extract()
                lines.append(f'**{name}:** ' + math(inline(body, img_base).strip()))
            res.append(('md', '\n\n'.join(lines)))
            continue
        if cls & {'def', 'takeaway', 'story', 'say', 'note', 'rule'} or 'join-fig' in cls or ch.name == 'div':
            sub = blocks(ch, img_base)
            if cls & {'def', 'takeaway', 'story', 'say', 'note'}:
                sub = [('md', '> ' + x[1].replace('\n', '\n> ')) if x[0] == 'md' else x for x in sub]
            res += sub
            continue
        if ch.name == 'p':
            t = math(inline(ch, img_base).strip())
            if t and 'rule-r' in cls:
                t = f'**{t}**'
            if t:
                res.append(('md', t))
            continue
        t = math(inline(ch, img_base).strip())
        if t:
            res.append(('md', t))
    flush_inline()
    return res


def emit_answer(cells, title, sub):
    md = [f'#### ✅ {title}']
    for x in sub:
        if x[0] == 'md':
            md.append(x[1])
        elif x[0] == 'game':
            md.append(game_md(x))
        elif x[0] == 'code':
            cells.append(nbf.v4.new_markdown_cell('\n\n'.join(md)))
            md = []
            cells.append(nbf.v4.new_code_cell(f'# {x[1]}\n' + x[2] if x[1] else x[2]))
        elif x[0] == 'ans':
            md.append(f'**{x[1]}**')
            md += [y[1] for y in x[2] if y[0] == 'md']
    if md:
        cells.append(nbf.v4.new_markdown_cell('\n\n'.join(md)))


def build(n, only=None):
    d = os.path.join(ROOT, f'shad/stats2026/{n:02d}')
    img_base = REPO_RAW.format(branch=BRANCH) + f'shad/stats2026/{n:02d}/'
    site_base = f'https://dilyakhakimova.com/shad/stats2026/{n:02d}/'
    CTX['base'] = img_base
    mf = os.path.join(d, 'colab', 'img', 'manifest.json')
    CTX['man'] = {norm(k): v for k, v in json.load(open(mf)).items()} if os.path.exists(mf) else {}
    nb = nbf.v4.new_notebook()
    cells = nb.cells
    cells.append(nbf.v4.new_markdown_cell(
        f'# {TITLES[n]}\n\nПрикладная статистика для аналитика · ШАД. Ноутбук повторяет интерактивное занятие: '
        f'тексты, формулы, задачи и код. Интерактивные графики — картинкой и ссылкой на слайд: [занятие на сайте]({site_base}).\n\n'
        '**Как работать.** Запускай ячейки сверху вниз (Shift+Enter). После каждой задачи есть пустая ячейка для твоего решения, а под ней — разбор: сначала попробуй сам.'))
    cells.append(nbf.v4.new_code_cell('import numpy as np\nimport pandas as pd\nfrom scipy import stats\nimport matplotlib.pyplot as plt'))
    for f in sorted(glob.glob(os.path.join(d, 'src', '*.html'))):
        name = os.path.basename(f)
        if only and int(name[:2]) not in only:
            continue
        global page_url
        page_url = site_base + name
        raw = open(f, encoding='utf-8').read()
        meta_line, html = raw.split('\n', 1)
        meta = json.loads(meta_line)
        html = html.split('<script>')[0]
        soup = BeautifulSoup(html, 'html.parser')
        cells.append(nbf.v4.new_markdown_cell(f"## {meta.get('h', meta.get('title'))}\n\n*{math(meta.get('lead', ''))}*"))
        CTX['stem'] = name[:-5]
        for card in soup.find_all('section', class_='card'):
            CTX['title'] = card.get('data-title', '')
            index_card(card)
            tag = card.find(class_='step-tag')
            tag_t = tag.get_text(strip=True) if tag else ''
            if tag:
                tag.extract()
            if 'Итог блока' in tag_t:
                tag_t = 'Итог блока'
            parts = blocks(card, img_base)
            md = []
            answers = []
            first = True

            def flush():
                nonlocal md
                txt = '\n\n'.join(x for x in md if x.strip()).strip()
                if txt:
                    cells.append(nbf.v4.new_markdown_cell(txt))
                md = []
            for x in parts:
                if x[0] == 'md':
                    s = x[1]
                    if first and s.startswith('### ') and tag_t:
                        s = s + f'  \n*{tag_t}*'
                    first = False
                    md.append(s)
                elif x[0] == 'code':
                    flush()
                    cells.append(nbf.v4.new_code_cell(f'# {x[1]}\n' + x[2] if x[1] else x[2]))
                elif x[0] == 'game':
                    md.append(game_md(x))
                elif x[0] == 'ans':
                    answers.append(x)
            flush()
            if 'Задача' in tag_t:
                cells.append(nbf.v4.new_code_cell('# Твоё решение\n'))
            for _, t, sub in answers:
                emit_answer(cells, t, sub)
    out_dir = os.path.join(d, 'colab')
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f'lesson-{n:02d}.ipynb')
    nb.metadata['colab'] = {'name': f'lesson-{n:02d}.ipynb', 'provenance': []}
    nb.metadata['kernelspec'] = {'name': 'python3', 'display_name': 'Python 3'}
    nbf.write(nb, out)
    print(out, len(cells), 'ячеек')


# какие блоки реально прошли на занятии (занятие 5 закончили на блоке 5 — 1.12)
DONE = {4: None, 5: None}   # 5: блоки 6–13 перенесены в hold/ (на занятии 1.12 закончили на блоке 5)

if __name__ == '__main__':
    for a in sys.argv[1:] or ['4', '5']:
        build(int(a), DONE.get(int(a)))
