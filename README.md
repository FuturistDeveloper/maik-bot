использую typeORM
postresql
qdrant

to create first migration or after change model
npm run typeorm migration:generate -- src/modules/db/migrations/InitialSchema -d src/modules/db/AppDataSource.ts

принять миграцию
npm run typeorm migration:run -- -d src/modules/db/AppDataSource.ts

откад последней миграции
npm run typeorm migration:revert

AI_API_KEY=
LOG_LEVEL=DEBUG
NODE_ENV=development
APP_VERSION= 0.0.1
AI_CONFIG_PATH=

- логирование - консоль
-

LOG_LEVEL=ERROR
appLogger.info("")
appLogger.warn("")
appLogger.error("")
appLogger.debug("")
const timer = appLogger.time("Приложение начало работу")
timer();

config yml or json
model:
provider: ONLY openai support now
name: model-name
temperature:
maxTokens:

functions:
name: eng name = function name in code
parameters:
type: 'string' | 'number' | 'boolean' | 'object' | 'array';
format: "email" or "phone" or unset - for base validate

# Документация конфигурационного файла (ai-config.yml)

default path - ./ai-config.yaml
Ниже приведена структура конфигурационного файла в формате YAML. В скобках после каждого ключа указан ожидаемый тип
данных (в терминах TypeScript). Комментарии поясняют назначение каждого поля.

---

```yaml
# 1. Настройки модели (model) — определяет, какую LLM и с какими параметрами использовать
model: # object
  provider: openai       # string   — поставщик модели (например, "openai")
  name: gpt-4o-mini      # string   — имя модели (например, "gpt-4o-mini", "gpt-3.5-turbo")
  temperature: 0.3       # number   — степень случайности генерации (от 0 до 1)
  maxTokens: 2000        # number   — максимальное число токенов для генерации (prompt + completion)

# 2. Системный промпт (systemPrompt) — инструкции, которые видит модель как первое сообщение
systemPrompt: |          # string   — многострочный литерал YAML
  Ты — профессиональный AI-ассистент.

  ВАЖНЫЕ ПРАВИЛА:
  1. Ты автоматически получаешь результаты функций, когда они необходимы для ответа
  2. НЕ упоминай пользователю, что ты вызываешь функции — просто используй полученные данные
  3. Давай естественные, дружелюбные ответы на основе полученной информации
  4. Если функция вернула ошибку, предложи альтернативное решение

  Стиль общения:
  - Будь вежливым и дружелюбным
  - Обращайся на "Вы"
  - Используй эмодзи умеренно
  - Отвечай конкретно и по существу

# 3. Дополнительные инструкции (instructions) — параметры работы с контекстом и дополнительные подсказки
instructions: # object
  role: assistant                 # string   — роль, под которой выступает бот (обычно "assistant")
  contextWindow: 30               # number   — сколько последних сообщений хранить и передавать в модель
  customInstructions: # string[] — список кратких инструкций/напоминаний
    - Всегда проверяй результаты функций перед ответом
    - Если услуга не найдена, предложи похожие варианты
    - При ошибках будь готов предложить позвонить в салон

# 4. Описание функций (functions) — все инструменты, которые может вызвать модель
functions: # array of objects
  - name: getCurrentTime          # string   — уникальное имя функции
    description: «Получить текущее время и дату»  # string   — назначение функции
    enabled: true                 # boolean  — флаг, включена ли функция
    parameters: # array of objects  — список параметров, которые принимает функция
      - name: timezone            # string   — название аргумента
        type: string              # string   — тип в терминах TypeScript (string | number | boolean | object | array)
        description: «Часовой пояс»  # string   — пояснение, что именно нужно передать
        required: true            # boolean  — является ли параметр обязательным
        default: Europe/Moscow    # string   — значение по умолчанию (если не указан)
    conditions: # array of objects  — (необязательно) правила, когда модель должна вызывать эту функцию
      - type: keyword             # string   — тип условия (например, поиск ключевого слова)
        value: # string[] — список ключевых слов
          - время
          - времени
          - который час
          - сколько времени
          - текущее время
      - type: keyword
        value:
          - дата
          - число
          - день недели
          - какой сегодня
          - сегодня
    examples: # string[] — примеры пользовательских запросов, триггерящих вызов функции
      - "Который сейчас час?"
      - "Какое сегодня число?"
      - "Подскажите текущее время"

  - name: connectOperator         # string
    description: «Соединить с живым оператором»  # string
    enabled: true                 # boolean
    parameters:
      - name: reason              # string
        type: string              # string
        description: «Причина обращения к оператору»  # string
        required: true            # boolean
    conditions:
      - type: keyword             # string
        value:
          - оператор
          - менеджер
          - администратор
          - человек
          - позовите
          - соедините
          - переведите
          - хочу поговорить
        operator: contains        # string   — операция сравнения (contains | equals и т.д.)
        score: 5                  # number   — вес условия (опционально)
      - type: keyword
        value:
          - жалоба
          - претензия
          - недоволен
          - возмущен
          - скандал
        operator: contains
        score: 10
    examples:
      - "Позовите менеджера"
      - "Хочу пожаловаться на обслуживание"
      - "Соедините меня с человеком"
```

to run
docker-compose up -d

AI_CONFIG_PATH путь до конфига аии, по умолчанию /ai-config.yaml