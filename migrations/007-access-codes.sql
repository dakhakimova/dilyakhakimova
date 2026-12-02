-- Закрытые разделы сайта: одноразовые коды доступа к курсу (Диля, 2.12.2026). Модуль — functions/_access.js.
-- Код привязывается к аккаунту (строка в purchases — курс в «Моих курсах»), а пока вход не работает — к браузеру
-- (не больше двух устройств на код). Применить: Cloudflare → D1 → dilyakhakimova → Console, вставить и выполнить.
CREATE TABLE IF NOT EXISTS access_codes (
  code_hash   TEXT PRIMARY KEY,                  -- SHA-256 кода в виде XXXX-XXXX-XXXX; сам код не храним
  course      TEXT NOT NULL,                     -- 'shad26' | 'abm' | …
  batch       TEXT,                              -- партия: 'shad26-2026-12-02'
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  used_at     TEXT,                              -- первый ввод
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,   -- чей стал, если ввели после входа
  devices     INTEGER NOT NULL DEFAULT 0         -- на скольких браузерах введён без входа
);
CREATE TABLE IF NOT EXISTS access_devices (
  device_hash TEXT NOT NULL,                     -- SHA-256 случайного токена из cookie dk_dev
  course      TEXT NOT NULL,
  code_hash   TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (device_hash, course)
);
