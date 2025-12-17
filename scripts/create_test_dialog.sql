-- Создание тестового диалога в базе данных
-- 1 пользователь, 4 сообщения (2 от клиента, 2 от ИИ)

-- Создаем тестового пользователя
INSERT INTO users (
    platform_id,
    platform,
    first_name,
    last_name,
    username,
    telegram_username,
    chat_id,
    is_operator_handle,
    created_at,
    updated_at,
    metadata
) VALUES (
    '123456789',
    'telegram',
    'Иван',
    'Петров',
    'ivan_petrov',
    'ivan_petrov',
    '123456789',
    false,
    NOW(),
    NOW(),
    '{"test_user": true, "source": "manual_insert"}'
);

-- Получаем ID созданного пользователя
-- В PostgreSQL можно использовать RETURNING, но для совместимости используем переменную
-- Создаем диалог из 4 сообщений

-- Сообщение 1: Клиент приветствует
INSERT INTO conversations (
    user_id,
    message_type,
    content,
    timestamp,
    metadata
) VALUES (
    '123456789',
    'human',
    'Привет! Меня зовут Иван, я хочу узнать про ваши услуги по автоматизации бизнеса.',
    NOW() - INTERVAL '10 minutes',
    '{"message_id": "msg_1", "platform": "telegram", "test": true}'
);

-- Сообщение 2: ИИ отвечает
INSERT INTO conversations (
    user_id,
    message_type,
    content,
    timestamp,
    metadata
) VALUES (
    '123456789',
    'ai',
    'Привет, Иван! Рад знакомству. Я Майк из Futurist AI, эксперт по автоматизации бизнес-процессов. Расскажите, какую именно задачу вы хотите автоматизировать?',
    NOW() - INTERVAL '9 minutes',
    '{"message_id": "msg_2", "platform": "telegram", "test": true, "ai_model": "claude-sonnet-4"}'
);

-- Сообщение 3: Клиент уточняет
INSERT INTO conversations (
    user_id,
    message_type,
    content,
    timestamp,
    metadata
) VALUES (
    '123456789',
    'human',
    'У нас интернет-магазин, и менеджеры не справляются с количеством обращений клиентов. Много времени тратится на однотипные вопросы.',
    NOW() - INTERVAL '8 minutes',
    '{"message_id": "msg_3", "platform": "telegram", "test": true}'
);

-- Сообщение 4: ИИ предлагает решение
INSERT INTO conversations (
    user_id,
    message_type,
    content,
    timestamp,
    metadata
) VALUES (
    '123456789',
    'ai',
    'Понял, классическая проблема роста! У нас есть готовое решение - ИИ-ассистент поддержки, который автоматически отвечает на 80% типовых вопросов. Это освободит ваших менеджеров для работы с более сложными задачами. Хотите обсудить детали?',
    NOW() - INTERVAL '7 minutes',
    '{"message_id": "msg_4", "platform": "telegram", "test": true, "ai_model": "claude-sonnet-4", "solution_proposed": "ai_assistant"}'
);

-- Создаем краткое резюме диалога
INSERT INTO summaries (
    user_id,
    summary,
    message_count,
    updated_at
) VALUES (
    '123456789',
    'Клиент Иван Петров интересуется автоматизацией поддержки для интернет-магазина. Проблема: менеджеры не справляются с объемом обращений. Предложено решение: ИИ-ассистент поддержки.',
    4,
    NOW()
);

-- Выводим результат
SELECT 
    u.id as user_id,
    u.first_name,
    u.last_name,
    u.platform,
    COUNT(c.id) as message_count,
    s.summary
FROM users u
LEFT JOIN conversations c ON u.chat_id = c.user_id
LEFT JOIN summaries s ON u.chat_id = s.user_id
WHERE u.chat_id = '123456789'
GROUP BY u.id, u.first_name, u.last_name, u.platform, s.summary;

-- Показываем все сообщения диалога
SELECT 
    c.id,
    c.message_type,
    c.content,
    c.timestamp,
    c.metadata
FROM conversations c
WHERE c.user_id = '123456789'
ORDER BY c.timestamp ASC;


