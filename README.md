# LangChain AI People Bot

AI-бот для обработки сообщений через LangGraph с поддержкой Telegram, WhatsApp и Web API.

## 🏗️ Архитектура

### Основные компоненты

- **TypeORM** - ORM для работы с PostgreSQL
- **PostgreSQL** - основная база данных для хранения пользователей и диалогов
- **Qdrant** - векторная база данных для долгосрочной памяти AI
- **RabbitMQ** - очередь сообщений для асинхронной обработки
- **LangGraph** - граф обработки сообщений через AI
- **Express** - Web API для приема сообщений

### Поток обработки сообщений

```
HTTP Request → WebAPIAdapter → WebMessageHandler → MessageBuffer → MessageProcessor → RabbitMQ → RabbitMQConsumer → MessageHandler → AIProcessor → LangGraph → Response
```

**Детальное описание:**

1. **HTTP Эндпоинт** (`/api/message`) - принимает сообщения от клиентов
2. **WebMessageHandler** - создает объект сообщения и сохраняет HTTP Response
3. **MessageBuffer** - накапливает сообщения для batch-обработки (опционально)
4. **MessageProcessor** - конвертирует содержимое сообщения
5. **RabbitMQ** - очередь для асинхронной обработки
6. **RabbitMQConsumer** - получает сообщения из очереди
7. **MessageHandler** - основная логика обработки:
   - Создание/получение пользователя
   - Отправка вебхуков
   - Проверка режима оператора
   - Вызов AI обработки
8. **AIProcessor** - подготовка контекста и вызов LangGraph
9. **LangGraph** - граф обработки:
   - `memory_injection` - загрузка контекста из памяти
   - `agent` - обработка через AI модель
   - `tools` - выполнение функций (если нужно)
   - `summarization` - создание резюме диалога (если нужно)
10. **Response** - отправка ответа пользователю через Web API

Подробное описание работы эндпоинта `/api/message` см. в [API_MESSAGE_ENDPOINT_FLOW.md](./API_MESSAGE_ENDPOINT_FLOW.md)

## 🚀 Быстрый старт

### Требования

- Docker и Docker Compose
- Node.js 18+ (для локальной разработки)
- Переменные окружения (см. раздел "Переменные окружения")

### Запуск через Docker Compose

1. **Создайте файл `.env`** на основе примера:

```bash
# Database
PG_USER=postgres
PG_PASSWORD=your_password
PG_DB=lang_chain_messages
PG_PORT=5432

# AI Configuration
AI_API_KEY=your_openai_or_anthropic_api_key
AI_CONFIG_PATH=/app/ai-config.yaml

# Telegram (опционально)
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
TELEGRAM_ADMIN_BOT_TOKEN=your_admin_bot_token
TELEGRAM_ADMIN_GROUP_ID=your_group_id

# Web API
WEB_API_TOKEN=your_web_api_token
WEB_API_PORT=3000

# Admin API
ADMIN_API_TOKEN=your_admin_api_token
ADMIN_API_PORT=3001

# RabbitMQ
RABBITMQ_USER=admin
RABBITMQ_PASSWORD=password
RABBITMQ_EXCHANGE=messages
RABBITMQ_QUEUE_MESSAGES=messages_queue
RABBITMQ_QUEUE_BATCHES=batches_queue
RABBITMQ_QUEUE_DLQ=failed_messages

# Qdrant
QDRANT_API_KEY=your_qdrant_api_key
QDRANT_EMBEDDING_MODEL=text-embedding-3-small
QDRANT_COLLECTION_NAME=memories
OPENAI_API_EMBEDDING_KEY=your_openai_api_key

# Admin Panel Webhooks (опционально)
ADMIN_PANEL_BASE_URL=https://your-admin-panel.com
ADMIN_PANEL_PROJECT_ID=your_project_id
ADMIN_PANEL_BOT_TOKEN=your_bot_token

# Load Balancer
SCALE_UP_THRESHOLD=10
SCALE_DOWN_THRESHOLD=2
MIN_INSTANCES=1
MAX_INSTANCES=5
CHECK_INTERVAL=5000
SCALE_UP_DELAY=10000
SCALE_DOWN_DELAY=30000

# Message Buffer
MESSAGE_BUFFER_ENABLED=false
MESSAGE_BUFFER_TIMEOUT=5000

# Project Prefix
PROJECT_PREFIX=futurist-bot
```

2. **Запустите миграции** (первый запуск):

```bash
# Запустите только PostgreSQL
docker compose up -d postgres

# Дождитесь готовности БД, затем выполните миграции локально
npm install
npm run migration:run
```

3. **Запустите все сервисы**:

```bash
docker compose up -d --build
```

4. **Проверьте статус**:

```bash
docker compose ps
docker compose logs -f app
```

### Локальная разработка

1. **Установите зависимости**:

```bash
npm install
```

2. **Настройте переменные окружения** в `.env`

3. **Запустите базы данных**:

```bash
docker compose up -d postgres qdrant rabbitmq
```

4. **Выполните миграции**:

```bash
npm run migration:run
```

5. **Запустите приложение**:

```bash
# Development режим
npm run dev

# Production режим
npm run build
npm start
```

## 📋 Переменные окружения

### Обязательные

- `PG_USER` - пользователь PostgreSQL
- `PG_PASSWORD` - пароль PostgreSQL
- `PG_DB` - имя базы данных
- `AI_API_KEY` - API ключ OpenAI или Anthropic
- `WEB_API_TOKEN` - токен для Web API
- `ADMIN_API_TOKEN` - токен для Admin API

### Опциональные

- `TELEGRAM_BOT_TOKEN` - токен Telegram бота
- `TELEGRAM_ADMIN_BOT_TOKEN` - токен админского Telegram бота
- `ENABLE_TELEGRAM_ADAPTER` - включить Telegram адаптер (`true`/`false`)
- `ENABLE_TELEGRAM_ADMIN` - включить Telegram админ бота (`true`/`false`)
- `ENABLE_WHATSAPP_ADAPTER` - включить WhatsApp адаптер (`true`/`false`)
- `LOG_LEVEL` - уровень логирования (`DEBUG`, `INFO`, `WARN`, `ERROR`)
- `NODE_ENV` - окружение (`development`/`production`)

Полный список переменных см. в `docker-compose.yml`

## 🗄️ База данных и миграции

### Создание миграции

```bash
npm run migration:generate -- src/modules/db/migrations/YourMigrationName -d src/modules/db/AppDataSource.ts
```

### Применение миграций

```bash
npm run migration:run
```

### Откат последней миграции

```bash
npm run typeorm migration:revert
```

## 🔌 API Эндпоинты

### Web API (порт 3000, маппинг 3002)

#### `POST /api/message`

Отправка сообщения боту.

**Аутентификация:** `Authorization: Bearer <WEB_API_TOKEN>`

**Тело запроса:**
```json
{
  "userId": "string",
  "message": "string"
}
```

**Ответ:**
```json
{
  "message": "ответ от AI"
}
```

**Пример:**
```bash
curl -X POST http://localhost:3002/api/message \
  -H "Authorization: Bearer your_web_api_token" \
  -H "Content-Type: application/json" \
  -d '{"userId": "user123", "message": "Привет!"}'
```

### Admin API (порт 3001, маппинг 3003)

#### `GET /admin/users`

Получить список пользователей.

**Аутентификация:** `Authorization: Bearer <ADMIN_API_TOKEN>`

#### `GET /admin/dialogs`

Получить список диалогов.

**Аутентификация:** `Authorization: Bearer <ADMIN_API_TOKEN>`

#### `GET /admin/dialogs/:dialogId`

Получить конкретный диалог.

**Аутентификация:** `Authorization: Bearer <ADMIN_API_TOKEN>`

#### `POST /admin/dialogs/:dialogId/agent-message`

Отправить сообщение от агента клиенту.

**Аутентификация:** `Authorization: Bearer <ADMIN_API_TOKEN>`

**Тело запроса:**
```json
{
  "text": "сообщение от агента"
}
```

#### `GET /admin/health`

Проверка здоровья сервиса.

## ⚙️ Конфигурация AI

Конфигурация AI находится в файле `ai-config.yaml` (по умолчанию `./ai-config.yaml`).

### Структура конфигурации

```yaml
# Настройки модели
model:
  provider: openai  # или "anthropic"
  name: gpt-4o-mini
  temperature: 0.3
  maxTokens: 2000

# Системный промпт
systemPrompt: |
  Ты — профессиональный AI-ассистент.
  ...

# Дополнительные инструкции
instructions:
  role: assistant
  contextWindow: 30
  customInstructions:
    - Всегда проверяй результаты функций перед ответом

# Функции (tools)
functions:
  - name: getCurrentTime
    description: "Получить текущее время и дату"
    enabled: true
    parameters:
      - name: timezone
        type: string
        description: "Часовой пояс"
        required: true
        default: Europe/Moscow
    conditions:
      - type: keyword
        value:
          - время
          - дата
    examples:
      - "Который сейчас час?"
```

Подробное описание конфигурации см. в разделе ниже.

## 📝 Конфигурационный файл AI (ai-config.yaml)

### Настройки модели

```yaml
model:
  provider: openai       # Поставщик: "openai" или "anthropic"
  name: gpt-4o-mini       # Имя модели
  temperature: 0.3       # Случайность генерации (0-1)
  maxTokens: 2000        # Максимальное число токенов
```

### Системный промпт

```yaml
systemPrompt: |
  Ты — профессиональный AI-ассистент.
  ВАЖНЫЕ ПРАВИЛА:
  1. Ты автоматически получаешь результаты функций
  2. НЕ упоминай пользователю, что ты вызываешь функции
  3. Давай естественные, дружелюбные ответы
```

### Инструкции

```yaml
instructions:
  role: assistant
  contextWindow: 30              # Количество последних сообщений
  customInstructions:            # Дополнительные инструкции
    - Всегда проверяй результаты функций
    - При ошибках предложи позвонить в салон
```

### Функции (Tools)

```yaml
functions:
  - name: getCurrentTime
    description: "Получить текущее время и дату"
    enabled: true
    parameters:
      - name: timezone
        type: string              # string | number | boolean | object | array
        description: "Часовой пояс"
        required: true
        default: Europe/Moscow
        format: "email" | "phone"  # Опциональная валидация
    conditions:                   # Условия вызова функции
      - type: keyword
        value:
          - время
          - дата
        operator: contains        # contains | equals
        score: 5                  # Вес условия
    examples:                     # Примеры запросов
      - "Который сейчас час?"
```

## 🐳 Docker Compose

### Порты

- **3002** → 3000 (Web API)
- **3003** → 3001 (Admin API)
- **5432** → PostgreSQL (только localhost)
- **6333** → Qdrant (только localhost)
- **5672** → RabbitMQ AMQP (только localhost)
- **15672** → RabbitMQ Management UI (только localhost)

### Управление сервисами

```bash
# Запуск всех сервисов
docker compose up -d

# Остановка всех сервисов
docker compose down

# Пересборка и запуск
docker compose up -d --build

# Просмотр логов
docker compose logs -f app

# Остановка конкретного сервиса
docker compose stop app

# Перезапуск сервиса
docker compose restart app
```

### Включение/отключение адаптеров

В `docker-compose.yml` можно управлять адаптерами:

```yaml
environment:
  ENABLE_TELEGRAM_ADAPTER: "true"   # Включить Telegram
  ENABLE_TELEGRAM_ADMIN: "false"    # Включить Telegram админ бота
  ENABLE_WHATSAPP_ADAPTER: "false"  # Включить WhatsApp
```

## 📊 Логирование

Уровни логирования:
- `DEBUG` - детальная отладочная информация
- `INFO` - информационные сообщения
- `WARN` - предупреждения
- `ERROR` - ошибки

Настройка через переменную `LOG_LEVEL`:

```bash
LOG_LEVEL=DEBUG
```

Использование в коде:

```typescript
appLogger.info("Информационное сообщение");
appLogger.warn("Предупреждение");
appLogger.error("Ошибка");
appLogger.debug("Отладочная информация");

const timer = appLogger.time("Операция");
// ... код ...
timer(); // Завершает таймер и логирует время выполнения
```

## 🔧 Разработка

### Структура проекта

```
src/
├── app.ts                    # Точка входа приложения
├── modules/
│   ├── adapters/            # Адаптеры (Telegram, WhatsApp, Web API)
│   ├── admin/               # Admin API и сервисы
│   ├── ai/                  # AI провайдеры (OpenAI, Anthropic)
│   ├── config/              # Управление конфигурацией
│   ├── db/                  # TypeORM сущности и миграции
│   ├── lang-graph/         # LangGraph граф обработки
│   ├── logger/              # Система логирования
│   ├── memory/              # Управление памятью (Qdrant)
│   ├── message/             # Обработка сообщений
│   └── queue/               # RabbitMQ очереди
└── examples/                # Примеры использования
```

### Скрипты

```bash
# Разработка
npm run dev

# Сборка
npm run build

# Запуск production
npm start

# Миграции
npm run migration:run
npm run migration:generate -- src/modules/db/migrations/Name -d src/modules/db/AppDataSource.ts

# Векторизация данных для Qdrant
npm run vectorize
```

## 📚 Дополнительная документация

- [API_MESSAGE_ENDPOINT_FLOW.md](./API_MESSAGE_ENDPOINT_FLOW.md) - Подробное описание работы эндпоинта `/api/message` и связи с LangGraph

## 🐛 Решение проблем

### База данных не создается

Убедитесь, что миграции выполнены:

```bash
docker compose up -d postgres
npm run migration:run
```

### RabbitMQ не подключается

Проверьте переменные окружения:
- `RABBITMQ_USER`
- `RABBITMQ_PASSWORD`
- `RABBITMQ_URL`

### Qdrant не работает

Проверьте доступность Qdrant:

```bash
curl http://localhost:6333/collections
```

### Telegram бот не отвечает

1. Проверьте `TELEGRAM_BOT_TOKEN`
2. Убедитесь, что `ENABLE_TELEGRAM_ADAPTER: "true"`
3. Проверьте логи: `docker compose logs -f app`

## 📄 Лицензия

ISC
