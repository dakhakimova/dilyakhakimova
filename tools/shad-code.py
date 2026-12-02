#!/usr/bin/env python3
"""Новый код доступа к /shad/stats2026/: печатает код и две строки для functions/shad/stats2026/_middleware.js.
Сам код в репозиторий не кладём — только хэши. Запуск: python3 tools/shad-code.py"""
import secrets, hashlib
A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
c = '-'.join(''.join(secrets.choice(A) for _ in range(4)) for _ in range(3))
h = lambda s: hashlib.sha256(s.encode()).hexdigest()
print('Код:', c)
print(f"const CODE_HASH = '{h(c)}';")
print(f"const TOKEN_HASH = '{h(h('cookie:' + c))}';")
