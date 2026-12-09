# Модель данных: Последняя электричка

Сервис отвечает на вопрос «во сколько надо выйти»: по расписанию электричек и автобусов Ярославля и области он находит самое раннее прибытие и последний безопасный выезд. Модель состоит из десяти таблиц и четырёх перечислений. Ключевая идея: все данные принадлежат **снимку расписаний** (`scheduleSnapshot`), редактор правит черновик и публикует его, пассажир видит только опубликованный снимок. Рейс не хранит длительность: время лежит в `tripStop` отдельно для каждой остановки (BR-01). Номера BT, BR и FR – по документу бизнес-требований.

## История изменений

| Дата | Автор | Изменения |
|---|---|---|
| 04.12.2026 | Алексейчик Илья | Первичная постановка: scheduleSnapshot, stop, route, serviceCalendar, calendarException, trip, tripStop, transferLink, editor, changeLog; перечисления snapshotStatus, transportKind, calendarExceptionKind, changeAction |
| 05.12.2026 | Алексейчик Илья | Все идентификаторы (таблицы, столбцы, типы, ограничения, индексы) переименованы в camelCase по замечаниям ревью; добавлен раздел «Соглашение об именах» |

## Логическая модель

Сущности предметной области и связи между ними. Имена – термины бизнес-требований. Пассажир сущностью не является: он работает без авторизации (NFR-03) и ничего не хранит.

```mermaid
erDiagram
    "Снимок расписаний" ||--o{ Остановка : "содержит"
    "Снимок расписаний" ||--o{ Направление : "содержит"
    "Снимок расписаний" ||--o{ "Календарь хождения" : "содержит"
    "Снимок расписаний" ||--o{ "Запись истории" : "изменяется"
    "Редактор расписаний" ||--o{ "Запись истории" : "вносит"
    Направление ||--o{ Рейс : "обслуживается"
    "Календарь хождения" ||--o{ Рейс : "задаёт дни"
    "Календарь хождения" ||--o{ "Исключение календаря" : "имеет"
    Рейс ||--|{ "Время на остановке" : "проходит через"
    Остановка ||--o{ "Время на остановке" : "принимает"
    Остановка ||--o{ Пересадка : "откуда"
    Остановка ||--o{ Пересадка : "куда"
```

| Сущность | Термин бизнес-требований | Таблица физической модели |
|---|---|---|
| Снимок расписаний | снимок расписаний, версия (BT-04, FR-13) | scheduleSnapshot |
| Остановка | остановка (FR-10) | stop |
| Направление | направление (FR-10) | route |
| Календарь хождения | календарь хождения (BR-04) | serviceCalendar |
| Исключение календаря | исключения (BR-04) | calendarException |
| Рейс | рейс (BR-01) | trip |
| Время на остановке | времена на остановках (FR-10) | tripStop |
| Пересадка | минимальное время пересадки (BT-05, BR-03) | transferLink |
| Редактор расписаний | редактор расписаний (BT-10) | editor |
| Запись истории | история изменений (роль «Редактор расписаний») | changeLog |

Состояние снимка (черновик, опубликован, в архиве) – не отдельная сущность, а колонка `status`. Статус актуальности «актуально / требует проверки / устарело» (FR-14) вообще не хранится: он вычисляется из `publishedAt`, `validTo` и текущей даты.

## Физическая модель

Таблицы PostgreSQL с типами, ключами, CHECK и индексами. Все разделы ниже описывают физическую модель. Технические поля `revisionId`, `createdAt`, `updatedAt` есть у всех таблиц, кроме `changeLog`, и одинаковы везде (у `changeLog` только `createdAt`: запись журнала не редактируется).

## ER-диаграмма

Технические поля на схеме не показаны.

```mermaid
erDiagram
    scheduleSnapshot ||--o{ stop : "snapshotId"
    scheduleSnapshot ||--o{ route : "snapshotId"
    scheduleSnapshot ||--o{ serviceCalendar : "snapshotId"
    scheduleSnapshot ||--o{ changeLog : "snapshotId"
    editor ||--o{ changeLog : "editorId"
    route ||--o{ trip : "routeId"
    serviceCalendar ||--o{ trip : "calendarId"
    serviceCalendar ||--o{ calendarException : "calendarId"
    trip ||--o{ tripStop : "tripId"
    stop ||--o{ tripStop : "stopId"
    stop ||--o{ transferLink : "fromStopId"
    stop ||--o{ transferLink : "toStopId"
    scheduleSnapshot {
        uuid id PK "идентификатор"
        varchar version UK "версия снимка"
        snapshotStatus status "состояние"
        varchar source "источник данных"
        integer defaultTransferMinutes "пересадка по умолчанию, мин"
        date validFrom "начало периода данных"
        date validTo "конец периода данных"
        timestamptz publishedAt "момент публикации (O)"
    }
    stop {
        uuid id PK "идентификатор"
        uuid snapshotId FK "снимок"
        varchar name "название"
        transportKind transportKind "вид транспорта"
    }
    route {
        uuid id PK "идентификатор"
        uuid snapshotId FK "снимок"
        varchar name "название направления"
        transportKind transportKind "вид транспорта"
    }
    serviceCalendar {
        uuid id PK "идентификатор"
        uuid snapshotId FK "снимок"
        varchar name "название"
        boolean mon "понедельник"
        boolean tue "вторник"
        boolean wed "среда"
        boolean thu "четверг"
        boolean fri "пятница"
        boolean sat "суббота"
        boolean sun "воскресенье"
        date startDate "начало действия"
        date endDate "конец действия"
    }
    calendarException {
        uuid id PK "идентификатор"
        uuid calendarId FK "календарь"
        date date "дата исключения"
        calendarExceptionKind kind "ходит или не ходит"
    }
    trip {
        uuid id PK "идентификатор"
        uuid routeId FK "направление"
        uuid calendarId FK "календарь"
        varchar code "номер рейса (O)"
    }
    tripStop {
        uuid tripId PK, FK "рейс"
        integer seq PK "порядок остановки в рейсе"
        uuid stopId FK "остановка"
        integer arrivalMin "прибытие, мин от начала дня"
        integer departureMin "отправление, мин от начала дня"
    }
    transferLink {
        uuid fromStopId PK, FK "откуда"
        uuid toStopId PK, FK "куда"
        integer minMinutes "минимальное время пересадки, мин"
    }
    editor {
        uuid id PK "идентификатор"
        varchar login UK "логин"
        varchar passwordHash "хеш пароля"
    }
    changeLog {
        uuid id PK "идентификатор"
        uuid snapshotId FK "снимок"
        uuid editorId FK "редактор"
        changeAction action "действие"
        varchar entity "тип изменённой записи"
        uuid entityId "идентификатор изменённой записи (O)"
    }
```

## Связи между таблицами

Удаление родительской строки запрещено, пока на неё ссылаются.

| Поле | → Таблица | Смысл связи |
|---|---|---|
| stop.snapshotId | scheduleSnapshot | Остановка принадлежит снимку; вне снимка не существует |
| route.snapshotId | scheduleSnapshot | Направление принадлежит снимку |
| serviceCalendar.snapshotId | scheduleSnapshot | Календарь принадлежит снимку |
| calendarException.calendarId | serviceCalendar | Исключение действует в рамках одного календаря |
| trip.routeId | route | Рейс идёт по направлению |
| trip.calendarId | serviceCalendar | По каким дням ходит рейс |
| tripStop.tripId | trip | Строка времени принадлежит рейсу |
| tripStop.stopId | stop | На какой остановке рейс стоит |
| transferLink.fromStopId | stop | Остановка, с которой пересаживаются |
| transferLink.toStopId | stop | Остановка, на которую пересаживаются |
| changeLog.snapshotId | scheduleSnapshot | В каком снимке сделано изменение |
| changeLog.editorId | editor | Кто сделал изменение |
| changeLog.entityId | без внешнего ключа | Идентификатор изменённой записи любой таблицы; тип записи в `entity`. Запись может быть удалена, а след остаётся |

## DBML

```dbml
Enum snapshotStatus {
  DRAFT     [note: 'черновик, редактируется']
  PUBLISHED [note: 'опубликован, виден пассажиру']
  ARCHIVED  [note: 'заменён более новым']
}

Enum transportKind {
  TRAIN [note: 'электричка']
  BUS   [note: 'автобус']
}

Enum calendarExceptionKind {
  ADDED   [note: 'в эту дату рейс ходит']
  REMOVED [note: 'в эту дату рейс не ходит']
}

Enum changeAction {
  CREATE  [note: 'создание']
  UPDATE  [note: 'изменение']
  DELETE  [note: 'удаление']
  PUBLISH [note: 'публикация снимка']
}

Table scheduleSnapshot {
  id                       uuid            [pk, not null, default: `gen_random_uuid()`, note: 'идентификатор, UUID v4']
  version                  varchar(50)     [not null, note: 'версия снимка, например 2026-12-v1']
  status                   snapshotStatus [not null, default: 'DRAFT', note: 'состояние снимка']
  source                   varchar(200)    [not null, note: 'источник данных: открытый или ручной сбор (BR-09)']
  defaultTransferMinutes integer         [not null, default: 10, note: 'минимальное время пересадки по умолчанию, минуты (BR-03)']
  validFrom               date            [not null, note: 'начало периода, который покрывают данные']
  validTo                 date            [not null, note: 'конец периода, который покрывают данные']
  publishedAt             timestamptz     [note: 'момент публикации']
  revisionId              uuid            [not null, unique, default: `gen_random_uuid()`, note: 'версия записи']
  createdAt               timestamptz     [not null, default: `now()`]
  updatedAt               timestamptz     [not null, default: `now()`]

  Note: 'Снимок расписаний: версия всех данных, которую правит редактор и видит пассажир'

  checks {
    `"validTo" >= "validFrom"` [name: 'ckSnapshotValidPeriod']
    `"defaultTransferMinutes" >= 0` [name: 'ckSnapshotDefaultTransfer']
    `(status = 'DRAFT') = ("publishedAt" IS NULL)` [name: 'ckSnapshotPublishedAtSync']
  }
  indexes {
    version [unique, name: 'uqSnapshotVersion']
  }
}

Table stop {
  id             uuid           [pk, not null, default: `gen_random_uuid()`, note: 'идентификатор, UUID v4']
  snapshotId    uuid           [not null, ref: > scheduleSnapshot.id, note: 'снимок']
  name           varchar(200)   [not null, note: 'название остановки']
  transportKind transportKind [not null, note: 'вид транспорта']
  revisionId    uuid           [not null, unique, default: `gen_random_uuid()`, note: 'версия записи']
  createdAt     timestamptz    [not null, default: `now()`]
  updatedAt     timestamptz    [not null, default: `now()`]

  Note: 'Остановка: станция или автобусная остановка'

  checks {
    `btrim(name) <> ''` [name: 'ckStopNameNotBlank']
  }
  indexes {
    (snapshotId, name, transportKind) [unique, name: 'uqStopSnapshotNameKind']
  }
}

Table route {
  id             uuid           [pk, not null, default: `gen_random_uuid()`, note: 'идентификатор, UUID v4']
  snapshotId    uuid           [not null, ref: > scheduleSnapshot.id, note: 'снимок']
  name           varchar(200)   [not null, note: 'название направления, например Ярославль-Главный — Данилов']
  transportKind transportKind [not null, note: 'вид транспорта']
  revisionId    uuid           [not null, unique, default: `gen_random_uuid()`, note: 'версия записи']
  createdAt     timestamptz    [not null, default: `now()`]
  updatedAt     timestamptz    [not null, default: `now()`]

  Note: 'Направление: маршрут, по которому ходят рейсы'

  checks {
    `btrim(name) <> ''` [name: 'ckRouteNameNotBlank']
  }
  indexes {
    snapshotId [name: 'ixRouteSnapshot']
  }
}

Table serviceCalendar {
  id          uuid         [pk, not null, default: `gen_random_uuid()`, note: 'идентификатор, UUID v4']
  snapshotId uuid         [not null, ref: > scheduleSnapshot.id, note: 'снимок']
  name        varchar(100) [not null, note: 'название, например по будням, ежедневно']
  mon         boolean      [not null, default: false, note: 'ходит по понедельникам']
  tue         boolean      [not null, default: false, note: 'ходит по вторникам']
  wed         boolean      [not null, default: false, note: 'ходит по средам']
  thu         boolean      [not null, default: false, note: 'ходит по четвергам']
  fri         boolean      [not null, default: false, note: 'ходит по пятницам']
  sat         boolean      [not null, default: false, note: 'ходит по субботам']
  sun         boolean      [not null, default: false, note: 'ходит по воскресеньям']
  startDate  date         [not null, note: 'первая дата действия']
  endDate    date         [not null, note: 'последняя дата действия']
  revisionId uuid         [not null, unique, default: `gen_random_uuid()`, note: 'версия записи']
  createdAt  timestamptz  [not null, default: `now()`]
  updatedAt  timestamptz  [not null, default: `now()`]

  Note: 'Календарь хождения: по каким дням недели и в какой период ходят рейсы'

  checks {
    `"endDate" >= "startDate"` [name: 'ckCalendarPeriod']
    `btrim(name) <> ''` [name: 'ckCalendarNameNotBlank']
  }
  indexes {
    snapshotId [name: 'ixCalendarSnapshot']
  }
}

Table calendarException {
  id          uuid                    [pk, not null, default: `gen_random_uuid()`, note: 'идентификатор, UUID v4']
  calendarId uuid                    [not null, ref: > serviceCalendar.id, note: 'календарь']
  date        date                    [not null, note: 'дата исключения']
  kind        calendarExceptionKind [not null, note: 'ходит или не ходит в эту дату']
  revisionId uuid                    [not null, unique, default: `gen_random_uuid()`, note: 'версия записи']
  createdAt  timestamptz             [not null, default: `now()`]
  updatedAt  timestamptz             [not null, default: `now()`]

  Note: 'Исключение календаря: праздники и особые дни (BR-04)'

  indexes {
    (calendarId, date) [unique, name: 'uqCalendarExceptionDate']
  }
}

Table trip {
  id          uuid         [pk, not null, default: `gen_random_uuid()`, note: 'идентификатор, UUID v4']
  routeId    uuid         [not null, ref: > route.id, note: 'направление']
  calendarId uuid         [not null, ref: > serviceCalendar.id, note: 'календарь хождения']
  code        varchar(20)  [note: 'номер рейса, например 6402']
  revisionId uuid         [not null, unique, default: `gen_random_uuid()`, note: 'версия записи']
  createdAt  timestamptz  [not null, default: `now()`]
  updatedAt  timestamptz  [not null, default: `now()`]

  Note: 'Рейс: один выезд по направлению в дни своего календаря. Время хранится в tripStop'

  indexes {
    routeId    [name: 'ixTripRoute']
    calendarId [name: 'ixTripCalendar']
  }
}

Table tripStop {
  tripId       uuid        [not null, ref: > trip.id, note: 'рейс']
  seq           integer     [not null, note: 'порядковый номер остановки в рейсе, с 1']
  stopId       uuid        [not null, ref: > stop.id, note: 'остановка']
  arrivalMin   integer     [not null, note: 'прибытие, минуты от начала дня рейса; 00:30 следующего дня = 1470']
  departureMin integer     [not null, note: 'отправление, минуты от начала дня рейса']
  revisionId   uuid        [not null, unique, default: `gen_random_uuid()`, note: 'версия записи']
  createdAt    timestamptz [not null, default: `now()`]
  updatedAt    timestamptz [not null, default: `now()`]

  Note: 'Время рейса на остановке (BR-01). Из соседних строк строятся участки для поиска маршрута'

  checks {
    `"arrivalMin" <= "departureMin"` [name: 'ckTripStopTimesOrder']
    `seq >= 1` [name: 'ckTripStopSeqPositive']
    `"arrivalMin" >= 0` [name: 'ckTripStopArrivalNonNegative']
  }
  indexes {
    (tripId, seq) [pk, name: 'pkTripStop']
    stopId [name: 'ixTripStopStop']
  }
}

Table transferLink {
  fromStopId uuid        [not null, ref: > stop.id, note: 'остановка, с которой пересаживаются']
  toStopId   uuid        [not null, ref: > stop.id, note: 'остановка, на которую пересаживаются']
  minMinutes  integer     [not null, note: 'минимальное время пересадки, минуты']
  revisionId  uuid        [not null, unique, default: `gen_random_uuid()`, note: 'версия записи']
  createdAt   timestamptz [not null, default: `now()`]
  updatedAt   timestamptz [not null, default: `now()`]

  Note: 'Минимальное время пересадки для конкретной пары остановок (BT-05, BR-03)'

  checks {
    `"minMinutes" >= 0` [name: 'ckTransferMinNonNegative']
    `"fromStopId" <> "toStopId"` [name: 'ckTransferDistinctStops']
  }
  indexes {
    (fromStopId, toStopId) [pk, name: 'pkTransferLink']
  }
}

Table editor {
  id            uuid         [pk, not null, default: `gen_random_uuid()`, note: 'идентификатор, UUID v4']
  login         varchar(100) [not null, note: 'логин редактора']
  passwordHash varchar(255) [not null, note: 'хеш пароля']
  revisionId   uuid         [not null, unique, default: `gen_random_uuid()`, note: 'версия записи']
  createdAt    timestamptz  [not null, default: `now()`]
  updatedAt    timestamptz  [not null, default: `now()`]

  Note: 'Редактор расписаний: единственная роль с авторизацией (NFR-03)'

  checks {
    `btrim(login) <> ''` [name: 'ckEditorLoginNotBlank']
  }
  indexes {
    login [unique, name: 'uqEditorLogin']
  }
}

Table changeLog {
  id          uuid          [pk, not null, default: `gen_random_uuid()`, note: 'идентификатор, UUID v4']
  snapshotId uuid          [not null, ref: > scheduleSnapshot.id, note: 'снимок']
  editorId   uuid          [not null, ref: > editor.id, note: 'редактор']
  action      changeAction [not null, note: 'действие']
  entity      varchar(50)   [not null, note: 'тип изменённой записи, например stop или trip']
  entityId   uuid          [note: 'идентификатор изменённой записи']
  createdAt  timestamptz   [not null, default: `now()`, note: 'момент изменения']

  Note: 'Журнал изменений: редактор видит историю (FR-12)'

  checks {
    `btrim(entity) <> ''` [name: 'ckChangeLogEntityNotBlank']
  }
  indexes {
    (snapshotId, createdAt) [name: 'ixChangeLogSnapshotTime']
    editorId [name: 'ixChangeLogEditor']
  }
}
```

## Таблицы

### scheduleSnapshot (Снимок расписаний)

Версия всех данных. Редактор правит снимок в состоянии DRAFT, после публикации пассажир видит только PUBLISHED (FR-12).

| Поле | Описание |
|---|---|
| version | Версия снимка в виде понятного человеку обозначения. Видна пассажиру вместе с датой обновления (FR-13) |
| status | Состояние. Новый снимок создаётся как DRAFT. Переходы: DRAFT → PUBLISHED, PUBLISHED → ARCHIVED. Обратных переходов нет |
| source | Откуда взяты данные: открытый источник или ручной сбор. Фиксируется по BR-09 |
| defaultTransferMinutes | Минимальное время пересадки там, где для пары остановок нет строки в `transferLink` (BR-03). По умолчанию 10 |
| validFrom, validTo | Период, который покрывают данные. Если запрошенная дата вне периода, пассажир получает предупреждение (BR-08, FR-14) |
| publishedAt | Момент публикации. Пусто у черновика, заполнено у опубликованного и архивного (см. ckSnapshotPublishedAtSync) |

#### Проверочные ограничения (CHECK)

| Ограничение | Правило | Что гарантирует |
|---|---|---|
| ckSnapshotValidPeriod | "validTo" >= "validFrom" | Период данных не перевёрнут |
| ckSnapshotDefaultTransfer | "defaultTransferMinutes" >= 0 | Пересадка не бывает отрицательной |
| ckSnapshotPublishedAtSync | DRAFT ⟺ "publishedAt" IS NULL | Дата публикации есть ровно у тех снимков, которые публиковались |

#### Индексы

| Индекс | Поля | Тип / условие | Что гарантирует |
|---|---|---|---|
| uqSnapshotVersion | (version) | unique | Две версии не получают одно обозначение |

### stop (Остановка)

Станция или автобусная остановка в рамках снимка.

| Поле | Описание |
|---|---|
| name | Название как его видит пассажир при выборе пункта отправления и назначения (FR-01) |
| transportKind | Вид транспорта остановки. Одноимённые станция и остановка автобуса – две разные записи |

#### Проверочные ограничения (CHECK)

| Ограничение | Правило | Что гарантирует |
|---|---|---|
| ckStopNameNotBlank | name не пустая строка | Название заполнено осмысленно |

#### Индексы

| Индекс | Поля | Тип / условие | Что гарантирует |
|---|---|---|---|
| uqStopSnapshotNameKind | (snapshotId, name, transportKind) | unique | В снимке нет двух остановок с одним названием и видом транспорта. Заодно ускоряет выборку остановок снимка |

### route (Направление)

Маршрут, по которому ходят рейсы. Направлений в MVP 5–8 (BT-02).

| Поле | Описание |
|---|---|
| name | Название направления. Для пассажира служит подписью |
| transportKind | Вид транспорта. Рейсы направления используют остановки того же вида (см. правила сервиса) |

#### Проверочные ограничения (CHECK)

| Ограничение | Правило | Что гарантирует |
|---|---|---|
| ckRouteNameNotBlank | name не пустая строка | Название заполнено осмысленно |

#### Индексы

| Индекс | Поля | Тип / условие | Что гарантирует |
|---|---|---|---|
| ixRouteSnapshot | (snapshotId) | обычный | Выборка направлений снимка |

### serviceCalendar (Календарь хождения)

Правило «по каким дням недели и в какой период». «По будням» и «кроме праздников» – разные календари (BR-04).

| Поле | Описание |
|---|---|
| mon … sun | Ходит ли рейс в этот день недели. По умолчанию false: календарь без отмеченных дней не действует |
| startDate, endDate | Период действия календаря. Вне периода рейс не ходит. Когда календарь заканчивается раньше конца снимка, пассажир получает предупреждение (BR-08) |

#### Проверочные ограничения (CHECK)

| Ограничение | Правило | Что гарантирует |
|---|---|---|
| ckCalendarPeriod | "endDate" >= "startDate" | Период действия не перевёрнут |
| ckCalendarNameNotBlank | name не пустая строка | Название заполнено осмысленно |

#### Индексы

| Индекс | Поля | Тип / условие | Что гарантирует |
|---|---|---|---|
| ixCalendarSnapshot | (snapshotId) | обычный | Выборка календарей снимка |

### calendarException (Исключение календаря)

Конкретная дата, в которую календарь работает иначе: праздник, перенесённый выходной.

| Поле | Описание |
|---|---|
| date | Дата исключения. Не обязана попадать в период календаря |
| kind | ADDED – в эту дату рейсы календаря ходят, хотя по дням недели не должны. REMOVED – не ходят, хотя должны. Исключение сильнее дня недели (BR-04) |

#### Проверочные ограничения (CHECK)

Отдельных CHECK нет: поля связаны только внешним ключом и перечислением. Единственное правило, уникальность пары «календарь + дата», выражено индексом.

#### Индексы

| Индекс | Поля | Тип / условие | Что гарантирует |
|---|---|---|---|
| uqCalendarExceptionDate | (calendarId, date) | unique | На одну дату у календаря одно исключение, без противоречия «ходит» и «не ходит» |

### trip (Рейс)

Один выезд по направлению. Сам рейс времени не хранит: оно лежит в `tripStop`, потому что рейс задаётся временем на остановках, а не длительностью (BR-01).

| Поле | Описание |
|---|---|
| code | Номер рейса, например 6402. Пусто, если у перевозчика номера нет. Не уникален: один номер может встречаться в разных календарях |
| calendarId | В какие дни ходит рейс |

#### Проверочные ограничения (CHECK)

Отдельных CHECK нет: у таблицы нет полей с самостоятельными числовыми или логическими правилами. Связность рейса проверяет сервис (см. «Правила, которые держит сервис»).

#### Индексы

| Индекс | Поля | Тип / условие | Что гарантирует |
|---|---|---|---|
| ixTripRoute | (routeId) | обычный | Выборка рейсов направления |
| ixTripCalendar | (calendarId) | обычный | Выборка рейсов календаря, когда нужно проверить дату |

### tripStop (Время рейса на остановке)

Строка говорит, что рейс стоит на остановке с такого-то по такое-то время. Из двух соседних строк (по `seq`) алгоритм поиска берёт участок «отправился с остановки А, приехал на остановку Б».

| Поле | Описание |
|---|---|
| seq | Порядок остановки в рейсе, начиная с 1. Рейс содержит минимум две остановки |
| arrivalMin, departureMin | Минуты от начала дня, в который рейс отправился с первой остановки. Рейс через полночь продолжает счёт: 00:30 следующего дня записывается как 1470, поэтому сравнение времён остаётся обычным сравнением чисел. На конечной остановке отправления нет, поэтому там обычно arrivalMin = departureMin |

#### Проверочные ограничения (CHECK)

| Ограничение | Правило | Что гарантирует |
|---|---|---|
| ckTripStopTimesOrder | "arrivalMin" <= "departureMin" | Рейс не отправляется раньше прибытия на остановку |
| ckTripStopSeqPositive | seq >= 1 | Нумерация остановок начинается с 1 |
| ckTripStopArrivalNonNegative | "arrivalMin" >= 0 | Время не уходит раньше начала дня рейса |

#### Индексы

| Индекс | Поля | Тип / условие | Что гарантирует |
|---|---|---|---|
| pkTripStop | (tripId, seq) | первичный ключ | У рейса не бывает двух остановок с одним порядковым номером |
| ixTripStopStop | (stopId) | обычный | Поиск рейсов, проходящих через остановку |

### transferLink (Пересадка)

Минимальное время пересадки для пары остановок. Нужно, чтобы пересадка быстрее минимальной не предлагалась (BT-05, BR-02).

| Поле | Описание |
|---|---|
| fromStopId, toStopId | Пара направленная: «с А на Б» и «с Б на А» – две разные строки. Если строки нет, берётся `defaultTransferMinutes` снимка (BR-03) |
| minMinutes | Минимальное время пересадки. Пересадка ровно на это время разрешена, на минуту меньше нет (BR-02) |

#### Проверочные ограничения (CHECK)

| Ограничение | Правило | Что гарантирует |
|---|---|---|
| ckTransferMinNonNegative | "minMinutes" >= 0 | Пересадка не бывает отрицательной |
| ckTransferDistinctStops | "fromStopId" <> "toStopId" | Пересадка между остановкой и ею же не задаётся |

#### Индексы

| Индекс | Поля | Тип / условие | Что гарантирует |
|---|---|---|---|
| pkTransferLink | (fromStopId, toStopId) | первичный ключ | Для пары остановок одно значение |

### editor (Редактор расписаний)

Учётная запись редактора. Пассажир работает без авторизации (NFR-03), поэтому для него таблицы нет. Роли администратора в модели нет, потому что нужность этой роли в MVP остаётся открытым вопросом КТ1.

| Поле | Описание |
|---|---|
| login | Логин для входа. Уникален (uqEditorLogin) |
| passwordHash | Хеш пароля. Сам пароль не хранится нигде |

#### Проверочные ограничения (CHECK)

| Ограничение | Правило | Что гарантирует |
|---|---|---|
| ckEditorLoginNotBlank | login не пустая строка | Логин заполнен осмысленно |

#### Индексы

| Индекс | Поля | Тип / условие | Что гарантирует |
|---|---|---|---|
| uqEditorLogin | (login) | unique | Два редактора не получают одинаковый логин |

### changeLog (Журнал изменений)

Кто и что менял в снимке. Строки только добавляются, поэтому у таблицы одно техническое поле `createdAt` и нет `revisionId` и `updatedAt`.

| Поле | Описание |
|---|---|
| action | Что сделал редактор. PUBLISH – публикация снимка целиком |
| entity | Тип изменённой записи: имя таблицы, например stop или trip |
| entityId | Идентификатор изменённой записи. Пусто для PUBLISH. Внешнего ключа нет: запись могла быть удалена, а журнал должен остаться |

#### Проверочные ограничения (CHECK)

| Ограничение | Правило | Что гарантирует |
|---|---|---|
| ckChangeLogEntityNotBlank | entity не пустая строка | Тип записи указан |

#### Индексы

| Индекс | Поля | Тип / условие | Что гарантирует |
|---|---|---|---|
| ixChangeLogSnapshotTime | (snapshotId, createdAt) | обычный | История снимка в хронологическом порядке |
| ixChangeLogEditor | (editorId) | обычный | Выборка действий редактора |

## Правила, которые держит сервис, а не СУБД

CHECK видит только свою строку. Правила, которым нужны соседние строки, прежнее значение или текущая дата, держит сервис. Каждое правило проверяется тестом.

| Правило | Кто держит | Почему не СУБД |
|---|---|---|
| Пассажир видит только снимок PUBLISHED. В каждый момент опубликован не более одного снимка; при публикации прежний переходит в ARCHIVED (FR-12) | Сервис при публикации | Нужно изменить две строки согласованно |
| Редактор правит только снимок DRAFT. Опубликованный не меняется (FR-12) | Сервис при любом изменении | Правило зависит от состояния снимка, а не от значений строки |
| Все записи рейса принадлежат одному снимку: направление, календарь и остановки рейса из того же `snapshotId` | Сервис при сохранении рейса | Связь идёт через несколько таблиц |
| Время вдоль рейса не убывает: `departureMin` строки не больше `arrivalMin` следующей по `seq`. У рейса минимум две остановки, `seq` идёт без пропусков | Сервис при сохранении рейса | CHECK не сравнивает соседние строки |
| Вид транспорта остановок рейса совпадает с видом транспорта направления. Как моделируется участок «добраться до вокзала», решается на КТ1 (открытый вопрос 1) | Сервис при сохранении рейса | Правило зависит от значений в двух таблицах |
| Статус актуальности «актуально / требует проверки / устарело» вычисляется из `publishedAt`, `validTo` и текущей даты. Пороги устаревания определяются на КТ1 (открытый вопрос 3) (FR-14, BR-08) | Сервис при формировании ответа | Зависит от текущей даты, в базе не хранится |
| Минимальное время пересадки пары остановок: строка `transferLink`, а если её нет, `defaultTransferMinutes` снимка. Хранение по узлу или только глобально решается на КТ1 (открытый вопрос 2) (BR-03) | Сервис при поиске | Подстановка значения по умолчанию |
| Рейс ходит в дату, если день недели отмечен в календаре и нет исключения REMOVED, или есть исключение ADDED (BR-04) | Сервис при поиске | Вычисление по дате |
| Правка не сохраняется, если запись после открытия изменил другой редактор: обновление идёт с условием `revisionId` = версии из формы, ноль изменённых строк означает отказ 412 | Сервис | СУБД не знает, какую версию видел редактор |

## Перечисления

### snapshotStatus

| Значение | Описание |
|---|---|
| DRAFT | Черновик. Редактируется, пассажир не видит |
| PUBLISHED | Опубликован. Виден пассажиру, не редактируется |
| ARCHIVED | Заменён более новым опубликованным снимком |

### transportKind

| Значение | Описание |
|---|---|
| TRAIN | Электричка |
| BUS | Автобус |

### calendarExceptionKind

| Значение | Описание |
|---|---|
| ADDED | В эту дату рейсы календаря ходят |
| REMOVED | В эту дату рейсы календаря не ходят |

### changeAction

| Значение | Описание |
|---|---|
| CREATE | Создание записи |
| UPDATE | Изменение записи |
| DELETE | Удаление записи |
| PUBLISH | Публикация снимка |
