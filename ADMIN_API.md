# Admin API Documentation

## Обзор

Админское API предоставляет доступ к базе данных бота для внешних административных панелей. API реализует RESTful интерфейс с аутентификацией через токен.

## Конфигурация

### Переменные окружения

Добавьте в `.env` файл:

```env
# Админское API
ADMIN_API_PORT=3001
ADMIN_API_TOKEN=your-secret-admin-token-here
```

### Запуск

API автоматически запускается вместе с основным приложением на порту, указанном в `ADMIN_API_PORT` (по умолчанию 3001).

## Аутентификация

Все запросы к админскому API должны содержать заголовок:

```
x-bot-admin-token: your-secret-admin-token-here
```

При отсутствии или неверном токене возвращается ошибка 401.

## Endpoints

### 1. Health Check

**GET** `/admin/health`

Проверка состояния системы.

**Ответ:**
```json
{
  "status": "ok",
  "version": "1.0.0",
  "uptimeSec": 12345
}
```

**Статусы:**
- `ok` - система работает нормально
- `degraded` - система работает с ограничениями
- `down` - система недоступна

### 2. Пользователи

**GET** `/admin/users`

Получение списка пользователей.

**Параметры запроса:**
- `limit` (number, optional) - количество записей (по умолчанию 50)
- `offset` (number, optional) - смещение для пагинации (по умолчанию 0)
- `query` (string, optional) - поиск по имени, фамилии, username

**Ответ:**
```json
{
  "items": [
    {
      "id": "tg:12345",
      "platform": "telegram",
      "displayName": "Иван Петров",
      "username": "ivan_telegram",
      "phone": "+79990000000",
      "chatId": "tg:12345",
      "metadata": {},
      "createdAt": "2025-01-01T00:00:00.000Z"
    }
  ],
  "total": 1
}
```

### 3. Диалоги

**GET** `/admin/dialogs`

Получение списка диалогов.

**Параметры запроса:**
- `limit` (number, optional) - количество записей (по умолчанию 50)
- `offset` (number, optional) - смещение для пагинации (по умолчанию 0)
- `userId` (string, optional) - фильтр по ID пользователя

**Ответ:**
```json
{
  "items": [
    {
      "id": "tg:12345",
      "userId": "tg:12345",
      "lastMessageAt": "2025-01-01T00:00:00.000Z",
      "title": "Dialog with user tg:12345",
      "metadata": {
        "messageCount": 15
      }
    }
  ],
  "total": 1
}
```

**GET** `/admin/dialogs/:dialogId`

Получение информации о конкретном диалоге.

**Ответ:**
```json
{
  "id": "tg:12345",
  "userId": "tg:12345",
  "lastMessageAt": "2025-01-01T00:00:00.000Z",
  "title": "Dialog with user tg:12345",
  "metadata": {
    "messageCount": 15
  }
}
```

### 4. Сообщения диалога

**GET** `/admin/dialogs/:dialogId/messages`

Получение сообщений диалога.

**Параметры запроса:**
- `limit` (number, optional) - количество записей (по умолчанию 50)
- `beforeId` (string, optional) - получить сообщения до указанного ID
- `afterId` (string, optional) - получить сообщения после указанного ID

**Ответ:**
```json
{
  "items": [
    {
      "id": "1",
      "dialogId": "tg:12345",
      "userId": "tg:12345",
      "role": "human",
      "content": "Привет",
      "timestamp": "2025-01-01T00:00:00.000Z",
      "metadata": {}
    },
    {
      "id": "2",
      "dialogId": "tg:12345",
      "userId": "tg:12345",
      "role": "ai",
      "content": "Здравствуйте!",
      "timestamp": "2025-01-01T00:00:01.000Z",
      "metadata": {}
    }
  ],
  "total": 2
}
```

### 5. Конфигурация бота

**GET** `/admin/config`

Получение текущей конфигурации бота.

**Ответ:**
```json
{
  "model": {
    "name": "gpt-4",
    "provider": "openai",
    "temperature": 0.7
  },
  "instructions": {
    "systemPrompt": "Вы - помощник...",
    "contextWindow": 4000
  }
}
```

**PUT** `/admin/config`

Обновление конфигурации бота.

**Тело запроса:**
```json
{
  "model": {
    "name": "gpt-4",
    "provider": "openai",
    "temperature": 0.8
  }
}
```

**Ответ:** Актуальная конфигурация после применения.

### 6. Рестарт бота

**POST** `/admin/restart`

Запрос на перезапуск бота.

**Ответ:**
```json
{
  "status": "restarting",
  "message": "Restart requested"
}
```

**Статусы:**
- `ok` - рестарт выполнен успешно
- `restarting` - рестарт инициирован
- `unsupported` - рестарт не поддерживается
- `error` - ошибка при рестарте

## Обработка ошибок

Все ошибки возвращаются в формате:

```json
{
  "statusCode": 400,
  "message": "Bad Request",
  "error": "Invalid parameters"
}
```

**Коды ошибок:**
- `400` - Неверные параметры запроса
- `401` - Неавторизованный доступ
- `404` - Ресурс не найден
- `500` - Внутренняя ошибка сервера

## Примеры использования

### cURL

```bash
# Health check
curl -H "x-bot-admin-token: your-token" \
     http://localhost:3001/admin/health

# Получение пользователей
curl -H "x-bot-admin-token: your-token" \
     "http://localhost:3001/admin/users?limit=10&offset=0"

# Получение сообщений диалога
curl -H "x-bot-admin-token: your-token" \
     "http://localhost:3001/admin/dialogs/tg:12345/messages?limit=20"

# Рестарт бота
curl -X POST -H "x-bot-admin-token: your-token" \
     http://localhost:3001/admin/restart
```

### JavaScript/TypeScript

```typescript
const API_BASE = 'http://localhost:3001';
const TOKEN = 'your-secret-admin-token-here';

const headers = {
  'x-bot-admin-token': TOKEN,
  'Content-Type': 'application/json'
};

// Получение пользователей
const users = await fetch(`${API_BASE}/admin/users?limit=50`, { headers })
  .then(res => res.json());

// Получение сообщений
const messages = await fetch(`${API_BASE}/admin/dialogs/tg:12345/messages`, { headers })
  .then(res => res.json());

// Рестарт бота
const restart = await fetch(`${API_BASE}/admin/restart`, {
  method: 'POST',
  headers
}).then(res => res.json());
```

## Безопасность

1. **HTTPS**: Рекомендуется использовать HTTPS в продакшене
2. **Токен**: Используйте сложный, случайный токен для `ADMIN_API_TOKEN`
3. **Сеть**: Ограничьте доступ к админскому API только с доверенных IP
4. **Логирование**: Все запросы к админскому API логируются

## Мониторинг

API предоставляет endpoint `/admin/health` для мониторинга состояния системы. Рекомендуется настроить проверку этого endpoint в вашей системе мониторинга.
