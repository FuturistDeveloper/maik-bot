# Настройка Webhook'ов для ElevenLabs

## Обзор

Добавлены два webhook endpoint'а для интеграции с ElevenLabs:

1. **Post-call webhook** (`/webhooks/lead`) - автоматически отправляет лиды после завершения разговора
2. **Server tool webhook** (`/tools/send_lead`) - позволяет агенту отправлять лиды во время диалога

## Переменные окружения

Убедитесь, что в `.env` файле настроены следующие переменные:

```env
# Telegram Bot Token
TELEGRAM_BOT_TOKEN=your_bot_token_here

# Telegram Supergroup Chat ID (ID форумного чата)
TELEGRAM_SUPERGROUP_CHAT_ID=your_chat_id_here

# Telegram Topic ID для отправки лидов (ID топика)
TELEGRAM_TOPIC_SEND_LEADS_ID=your_topic_id_here

# Web API порт (обычно 3000)
WEB_API_PORT=3000
```

## Настройка в ElevenLabs

### 1. Post-call Webhook (Рекомендуется)

1. Зайдите в **Agents → Settings → Webhooks**
2. Добавьте новый webhook:
   - **URL**: `https://your-domain.com/webhooks/lead`
   - **Метод**: `POST`
   - **Событие**: `conversation-ended` или `post-call`
   - **Описание**: `Отправка лидов в Telegram после разговора`

### 2. Server Tool (Webhook Tool) - Опционально

Если хотите, чтобы агент мог отправлять лиды во время диалога:

1. Зайдите в **Agents → Tools → Server Tools**
2. Добавьте новый webhook tool:
   - **Название**: `send_lead_to_telegram`
   - **Описание**: `Отправь квалифицированного лида в Telegram топик`
   - **URL**: `https://your-domain.com/tools/send_lead`
   - **Метод**: `POST`
   - **Схема**:
   ```json
   {
     "type": "object",
     "properties": {
       "name": {"type": "string"},
       "phone": {"type": "string"},
       "email": {"type": "string"},
       "intent": {"type": "string"},
       "notes": {"type": "string"}
     },
     "required": ["intent"]
   }
   ```

3. Добавьте в системные инструкции агента:
   ```
   В конце разговора или как только пользователь явно сообщил контакт и намерение, 
   вызови send_lead_to_telegram с кратким резюме и затем заверши диалог инструментом End Call.
   ```

## Тестирование

Запустите тестовый скрипт для проверки работы webhook'ов:

```bash
node test-webhook.js
```

Убедитесь, что сервер запущен на правильном порту (по умолчанию 3000).

## Формат сообщений в Telegram

Лид будет отправлен в следующем формате:

```
🟢 Новый лид из агента

• Имя: Иван Петров
• Телефон: +7 (999) 123-45-67
• Email: ivan@example.com
• Интент: Консалтинг
• Кратко: Клиент заинтересован в услугах консалтинга, готов к встрече
• Conversation ID: test-conv-123
```

## Логирование

Все webhook запросы логируются. Проверьте логи приложения для отладки:

- Успешные запросы: `INFO` уровень
- Ошибки: `ERROR` уровень с деталями

## Безопасность

- Webhook endpoints не требуют авторизации (пропускаются в authMiddleware)
- Рекомендуется использовать HTTPS в продакшене
- Можно добавить HMAC подпись для дополнительной безопасности

## Устранение неполадок

1. **Лид не отправляется в Telegram**:
   - Проверьте правильность `TELEGRAM_BOT_TOKEN`
   - Убедитесь, что бот добавлен в группу
   - Проверьте `TELEGRAM_SUPERGROUP_CHAT_ID`

2. **Сообщение не попадает в топик**:
   - Проверьте `TELEGRAM_TOPIC_SEND_LEADS_ID`
   - Убедитесь, что ID топика правильный

3. **Webhook не вызывается**:
   - Проверьте URL в настройках ElevenLabs
   - Убедитесь, что сервер доступен извне
   - Проверьте логи приложения

## API Endpoints

### POST /webhooks/lead
Принимает webhook от ElevenLabs после завершения разговора.

**Тело запроса** (пример):
```json
{
  "conversation": {
    "id": "conv-123",
    "user": {
      "name": "Иван Петров",
      "phone": "+7 (999) 123-45-67"
    },
    "summary": "Клиент заинтересован в услугах"
  },
  "analysis": {
    "intent": "Консалтинг"
  }
}
```

### POST /tools/send_lead
Принимает запрос от Server tool во время диалога.

**Тело запроса**:
```json
{
  "name": "Иван Петров",
  "phone": "+7 (999) 123-45-67",
  "email": "ivan@example.com",
  "intent": "Консалтинг",
  "notes": "Готов к встрече"
}
```

**Ответ**:
```json
{
  "success": true,
  "message": "Lead sent to Telegram successfully"
}
```
