#!/usr/bin/env python3
"""Выпустить одноразовые коды доступа к закрытому курсу (functions/_access.js).
python3 tools/access-codes.py shad26 200 ВЫХОД_ДИР
Пишет в ВЫХОД_ДИР: <курс>-codes-<дата>.csv (коды — раздать в боте, по одному студенту) и
<курс>-codes-<дата>.sql (только хэши — вставить в Cloudflare → D1 → Console). Коды в репозиторий не класть."""
import sys, secrets, hashlib, datetime, os
course, n, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'   # без 0/O, 1/I/L
day = datetime.date.today().isoformat(); batch = f'{course}-{day}'
codes = set()
while len(codes) < n: codes.add('-'.join(''.join(secrets.choice(A) for _ in range(4)) for _ in range(3)))
codes = sorted(codes)
h = lambda s: hashlib.sha256(s.encode()).hexdigest()
os.makedirs(out, exist_ok=True)
with open(f'{out}/{course}-codes-{day}.csv', 'w') as f:
    f.write('n,code,link\n')
    for i, c in enumerate(codes, 1): f.write(f'{i},{c},https://dilyakhakimova.com/shad/stats2026/?code={c}\n' if course == 'shad26' else f'{i},{c},\n')
with open(f'{out}/{course}-codes-{day}.sql', 'w') as f:
    f.write(f'-- {n} кодов курса {course}, партия {batch}. Выполнить в Cloudflare → D1 → dilyakhakimova → Console (после migrations/007-access-codes.sql).\n')
    for c in codes: f.write(f"INSERT OR IGNORE INTO access_codes (code_hash, course, batch) VALUES ('{h(c)}', '{course}', '{batch}');\n")
print(n, 'кодов →', out)
