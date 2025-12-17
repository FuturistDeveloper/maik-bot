# Описание работы эндпоинта `/api/message` и его связь с LangGraph

## Обзор

Эндпоинт `POST /api/message` (значение из `config.apiEndpoint`, сейчас `https://api.ew-production.ru/api/message`) принимает сообщения от клиентов и обрабатывает их через LangGraph для генерации ответов от AI.

## Архитектура потока обработки

```
HTTP Request → WebAPIAdapter → WebMessageHandler → MessageBuffer → MessageProcessor → RabbitMQ → RabbitMQConsumer → MessageHandler → AIProcessor → LangGraph → Response
```

## Детальное описание потока

### 1. HTTP Эндпоинт (`WebAPIAdapter.ts`)

**Файл:** `src/modules/adapters/webApiAdapter/WebAPIAdapter.ts`

**Эндпоинт:** `POST /api/message`

**Порт:** Настраивается через `WEB_API_PORT` (по умолчанию 3000)

**Аутентификация:** 
- Требуется заголовок `Authorization: Bearer <WEB_API_TOKEN>`
- Токен проверяется в `authMiddleware`

**Тело запроса:**
```json
{
  "userId": "string",
  "message": "string"
}
```

**Обработка:**
```typescript
// Строка 94-109
this.app.post('/api/message', async (req: Request, res: Response) => {
    const { userId, message } = req.body;
    
    if (!userId || !message) {
        return res.status(400).json({ error: 'userId and message are required' });
    }
    
    await this.webMessageHandler.handleMessage(userId, message, res);
});
```

### 2. Обработчик Web-сообщений (`WebMessageHandler.ts`)

**Файл:** `src/modules/adapters/webApiAdapter/WebMessageHandler.ts`

**Функции:**
- Создает объект `IMessage` через `MessageBuilder`
- Сохраняет HTTP Response для последующей отправки ответа
- Добавляет сообщение в `MessageBuffer`

**Код:**
```typescript
// Строка 19-40
async handleMessage(userId: string, messageText: string, res: Response): Promise<void> {
    // Сохраняем response для отправки ответа
    this.pendingResponses.set(userId, res);
    
    // Создаем сообщение через MessageBuilder
    const message = this.messageBuilder
        .setId(uuidv4())
        .setPlatform(PlatformEnum.WEB)
        .setType(MessageTypeEnum.TEXT)
        .setChatId(userId)
        .setUserId(userId)
        .setContent(messageText)
        .setTimeSend(new Date())
        .build()
    
    // Добавляем в буфер
    this.messageBuffer.addMessage(userId, message);
}
```

**Подписка на события:**
```typescript
// Строка 42-61
DomainEvents.subscribe("ResponseMessage", ({ user, message }) => {
    const res = this.pendingResponses.get(user.chatId);
    if (res && !res.headersSent) {
        res.json({ message });
        this.pendingResponses.delete(user.chatId);
    }
});
```

### 3. Буфер сообщений (`MessageBuffer.ts`)

**Файл:** `src/modules/message/MessageBuffer.ts`

**Функции:**
- Накапливает сообщения от одного пользователя
- Группирует несколько сообщений в batch (если включено)
- Передает сообщения в `MessageProcessor`

**Логика:**
- Если буфер отключен (`messageBufferEnabled: false`), сообщения обрабатываются сразу
- Если включен, сообщения накапливаются в течение `messageBufferTimeout` миллисекунд
- После таймаута все сообщения пользователя отправляются как batch

### 4. Обработчик сообщений (`MessageProcessor.ts`)

**Файл:** `src/modules/message/MessageProcessor.ts`

**Функции:**
- Конвертирует содержимое сообщения через `MessageConverter`
- Добавляет сообщение в очередь RabbitMQ

**Код:**
```typescript
// Строка 10-18
async processMessage(message: IMessage): Promise<void> {
    const convertedContent = await this.messageConverter.convert(message);
    
    const processedMessage: IMessage = {
        ...message,
        content: convertedContent
    };
    
    await this.messageQueue.add(processedMessage);
}
```

### 5. RabbitMQ Очередь

**Файл:** `src/modules/queue/RabbitMQService.ts`

**Функции:**
- Сообщения сериализуются в JSON и отправляются в очередь
- Поддерживается балансировка нагрузки через `RabbitMQLoadBalancer`
- Несколько consumer'ов могут обрабатывать сообщения параллельно

### 6. Consumer RabbitMQ (`RabbitMQConsumer.ts`)

**Файл:** `src/modules/queue/RabbitMQConsumer.ts`

**Функции:**
- Получает сообщения из очереди RabbitMQ
- Десериализует JSON обратно в объект `IMessage`
- Вызывает `MessageHandler.handleMessage()`

**Код:**
```typescript
// Строка 125-144
private async processSingleMessage(content: string): Promise<void> {
    const messageData = JSON.parse(content);
    const message: IMessage = {
        id: messageData.id,
        userId: messageData.userId,
        chatId: messageData.chatId,
        content: messageData.content,
        platform: messageData.platform,
        type: messageData.type,
        timeSend: messageData.timestamp,
        metadata: messageData.metadata
    };
    
    await this.messageHandler.handleMessage(message);
}
```

### 7. Обработчик сообщений (`MessageHandler.ts`)

**Файл:** `src/modules/message/MessageHandler.ts`

**Основные функции:**
1. Создает или получает пользователя из БД
2. Отправляет вебхук о сообщении клиента
3. Проверяет режим оператора
4. **Вызывает AIProcessor для обработки через LangGraph**
5. Отправляет ответ пользователю
6. Отправляет вебхук о сообщении бота
7. Публикует событие `ResponseMessage`

**Код обработки:**
```typescript
// Строка 39-115
async handleMessage(message: IMessage): Promise<void> {
    // 1. Получаем или создаем пользователя
    const user = await this.getOrCreateUser(message);
    
    // 2. Отправляем вебхук о сообщении клиента
    if (this.webhookService) {
        await this.webhookService.sendClientMessage(...);
    }
    
    // 3. Проверяем режим оператора
    if (await this.handleOperatorMode(user, message)) {
        return;
    }
    
    // 4. Публикуем событие
    DomainEvents.publish("ReceiveMessage", {user, message});
    
    // 5. Обрабатываем через AI (LangGraph)
    const aiResponse = await this.processWithAI(message, user.id);
    
    // 6. Отправляем ответ пользователю
    await this.sendResponseToUser(message, aiResponse);
    
    // 7. Отправляем вебхук о сообщении бота
    if (this.webhookService) {
        await this.webhookService.sendBotMessage(...);
    }
    
    // 8. Публикуем событие для отправки ответа через Web API
    DomainEvents.publish("ResponseMessage", {user, message: aiResponse});
}
```

### 8. AI Processor (`AIProcessor.ts`)

**Файл:** `src/modules/lang-graph/AIProcessor.ts`

**Функции:**
- Получает контекст из памяти (недавние сообщения, релевантные воспоминания)
- Создает `HumanMessage` с содержимым сообщения
- Вызывает LangGraph с конфигурацией `thread_id = userId`
- Извлекает ответ из результата графа

**Код:**
```typescript
// Строка 22-90
async processMessage(message: IMessage, userId: number): Promise<string> {
    const app = await this.graphPromise;
    
    // Получаем контекст из памяти
    const context = await this.memoryManager.getContextForPrompt(
        message.userId,
        message.platform
    );
    
    // Создаем HumanMessage
    const humanMessage = new HumanMessage({
        content: message.content + metadata,
    });
    
    // Конфигурация для LangGraph
    const config: RunnableConfig = {
        configurable: {
            thread_id: message.userId, // Используется для изоляции диалогов
        },
    };
    
    // Вызываем LangGraph
    const result = await app.invoke({
        currentHumanMessage: humanMessage,
        userId: userId,
        platform: message.platform
    }, config);
    
    // Извлекаем ответ
    const responseMessages = result.messages;
    const lastMessage = responseMessages[responseMessages.length - 1];
    return lastMessage.content as string;
}
```

### 9. LangGraph (`GraphController.ts`)

**Файл:** `src/modules/lang-graph/GraphController.ts`

**Структура графа:**

```
START → memory_injection → agent → tools (если нужно) → summarization (если нужно) → END
```

**Узлы графа:**

1. **memory_injection** (строка 118-173):
   - Получает контекст из памяти (недавние сообщения, релевантные воспоминания)
   - Формирует строку контекста для промпта
   - Возвращает `{memoryContext: string}`

2. **agent** (строка 176-215):
   - Получает системный промпт + контекст памяти
   - Вызывает AI модель с сообщениями
   - Сохраняет ответ в память
   - Возвращает `{messages: [AIMessage], shouldSummarize: boolean}`

3. **tools** (строка 217-261):
   - Вызывается, если AI запросил использование инструментов
   - Выполняет функции (например, `send_application`, `connectOperator`)
   - Возвращает результаты в виде `ToolMessage`

4. **summarization** (строка 263-329):
   - Вызывается, если `shouldSummarize = true`
   - Создает краткое резюме диалога
   - Сохраняет резюме в долгосрочную память

**Состояние графа (`EnhancedState`):**
```typescript
{
    messages: BaseMessage[],           // История сообщений
    currentHumanMessage: HumanMessage | null,  // Текущее сообщение пользователя
    userId: string,                   // ID пользователя
    platform: string,                  // Платформа (WEB, TELEGRAM, WHATSAPP)
    summary: string | undefined,      // Резюме диалога
    memoryContext: string,            // Контекст из памяти
    shouldSummarize: boolean          // Нужно ли создавать резюме
}
```

**Инициализация графа:**
```typescript
// Строка 92-329
private async buildAndCompileGraph(): Promise<CompiledStateGraph> {
    // Определяем узлы
    const graph = new StateGraph(EnhancedStateAnnotation)
        .addNode("memory_injection", memoryInjectionNode)
        .addNode("agent", agentNode)
        .addNode("tools", toolNode)
        .addNode("summarization", summarizationNode);
    
    // Определяем связи
    graph.addEdge(START, "memory_injection");
    graph.addEdge("memory_injection", "agent");
    graph.addConditionalEdges("agent", shouldContinue);
    graph.addEdge("tools", "agent");
    graph.addConditionalEdges("summarization", END);
    
    // Компилируем граф
    return graph.compile();
}
```

### 10. Отправка ответа

После получения ответа от LangGraph:

1. **MessageHandler.sendResponseToUser()** (строка 200-222):
   - Отправляет ответ через `AdapterManager`
   - Для Web API это пустая операция (ответ уже отправлен через событие)

2. **WebMessageHandler** получает событие `ResponseMessage`:
   - Находит сохраненный HTTP Response
   - Отправляет JSON ответ: `{ message: "ответ от AI" }`
   - Удаляет Response из `pendingResponses`

## Схема потока данных

```
┌─────────────────┐
│  HTTP Request   │
│ POST /api/message│
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ WebAPIAdapter   │ (аутентификация, валидация)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│WebMessageHandler│ (создание IMessage, сохранение Response)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ MessageBuffer   │ (накопление сообщений, batch)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│MessageProcessor │ (конвертация контента)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│   RabbitMQ      │ (очередь сообщений)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│RabbitMQConsumer │ (получение из очереди)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ MessageHandler  │ (создание пользователя, вебхуки)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  AIProcessor   │ (подготовка контекста)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│   LangGraph     │ (обработка через AI)
│                 │
│ 1. memory_injection
│ 2. agent
│ 3. tools (опционально)
│ 4. summarization (опционально)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  AI Response    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Send to User   │ (через AdapterManager)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ ResponseMessage │ (DomainEvent)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│WebMessageHandler│ (отправка HTTP Response)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  HTTP Response  │ { message: "..." }
└─────────────────┘
```

## Ключевые моменты

1. **Асинхронная обработка**: Сообщения обрабатываются асинхронно через RabbitMQ, что позволяет масштабировать систему
2. **Изоляция диалогов**: Каждый пользователь имеет свой `thread_id` в LangGraph
3. **Контекст памяти**: Перед обработкой загружается контекст из краткосрочной и долгосрочной памяти
4. **Инструменты**: LangGraph может вызывать функции (tools) для выполнения действий
5. **Резюмирование**: При достижении определенного количества сообщений создается резюме диалога
6. **Вебхуки**: Все сообщения отправляются в админ-панель через вебхуки
7. **События**: Используется event-driven архитектура для связи компонентов

## Конфигурация

- **Порт Web API**: `WEB_API_PORT` (по умолчанию 3000)
- **Токен**: `WEB_API_TOKEN` (обязателен для аутентификации)
- **Буфер сообщений**: Настраивается через `MessageBufferConfig`
- **LangGraph**: Настраивается через `GraphController` с AI моделью и инструментами


