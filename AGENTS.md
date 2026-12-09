
# Последняя электричка

Планировщик поездок по области, который считает стыковки транспорта и показывает время выезда.

## Как запустить

```bash
# весь стек: api, web, db, reverse-proxy
cp .env.example .env
docker compose up -d --build

# бэкенд без Docker, каталог backend
python3.12 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload

# проверки бэкенда, как в CI
ruff check .
bandit -r app -ll
pytest -q

# фронтенд, каталог frontend
npm ci
npm run dev
npm run lint
npm test -- --run
npm run build

# контракт и клиент API
python -m app.export_openapi > openapi.json   # каталог backend
npm run gen:api                                # каталог frontend

# e2e на поднятом стеке, перед слиянием
npx playwright test
```

## Структура

- `backend/app/routers/` – роутеры: принимают запрос и вызывают сервис
- `backend/app/services/` – бизнес-логика и правила RULE-XX
- `backend/app/models/` – модели SQLAlchemy по `docs/data-model.md`
- `backend/migrations/` – миграции Alembic
- `frontend/src/api/` – сгенерированный клиент, руками не править
- `frontend/src/theme.ts` – тема MUI из UI-кита `docs/ui-kit.md`
- `docs/` – brd.md, data-model.md, methods/, screens/, scenarios/, adr/, kb/<роль>/
- `specs/` – спецификации задач TASK-<id>.md
- `.gitverse/workflows/` – CI workflow, не трогать

## Стек и версии

- Python 3.12, FastAPI 0.115, SQLAlchemy 2.1, Alembic 1.14, Pydantic 2.14, psycopg 3.3
- PostgreSQL 16 или новее, как в CI GitVerse
- Node 22 LTS, React 19.3.0, TypeScript 5.x, Vite 5.x
- UI-набор: MUI 5.x. Второй не подключать.
- Тесты: pytest 8.x, hypothesis 6.x, vitest 2.x, Playwright 1.48
- Линтеры: ruff 0.8, ESLint 9.x. SAST: bandit 1.8
- Логи: structlog 24.x в JSON
- Аутентификация: JWT, пароли через argon2
- Деплой: ВМ команды, публичный URL, HTTPS через Caddy или Traefik, запуск `docker compose up -d`

## Конвенции

- Бизнес-логика – в `backend/app/services/`, роутеры только принимают запрос и вызывают сервис
- Схема БД меняется только миграцией Alembic: `alembic revision --autogenerate`, затем ручная проверка файла миграции
- Поля JSON называются в camelCase: `revisionId`, `statusChangedOn`
- Изменяющие методы проверяют `revision_id` и отвечают 412 при расхождении
- Тело ошибки одно для всех методов:

  ```json
  {
    "code": "...",
    "message": "...",
    "rule": null,
    "fieldErrors": [],
    "details": {}
  }
  ```

- Коды ошибок только из словаря спецификации метода
- Логирование: structlog, JSON, без персональных данных и секретов
- Контракт API: `openapi.json` выгружается из приложения. Клиент фронтенда генерируется по нему командой `npm run gen:api`, а не пишется на глаз
- Тесты: `backend/tests/`, `frontend/src/**/*.test.tsx`, e2e в `frontend/e2e/`
- Диаграммы в документации – только Mermaid
- Коммиты с ИИ несут трейлер `Assisted-by: <агент>:<модель>`

## Границы

- Не менять схему БД напрямую, только через миграцию Alembic
- Не добавлять зависимости без записи в раздел «Стек и версии»
- Не трогать бизнес-логику на клиенте
- Не менять `frontend/src/api/`: каталог генерируется
- Не подключать второй UI-набор
- Не трогать `.gitverse/workflows/`
- Секреты только через переменные окружения; никогда не вписывать значения в код

## Определение готовности задачи

1. Критерии приёмки из спеки выполнены
2. Тесты на них написаны и проходят
3. ruff, bandit и ESLint чисты
4. Дифф до 400 строк без lock-файлов
5. За границы спеки ничего не изменено
6. Если менялся контракт, `openapi.json` и клиент перегенерированы в том же запросе

## Известные ловушки

Пока не заполнены.

## Чего не делать

- Не переписывать код за пределами задачи. Если считаешь, что нужен рефакторинг соседнего кода — скажи об этом, но не делай
- Не подгонять тест под текущее поведение. Тест не проходит — сообщи
- Не заводить абстракцию ради одного случая
