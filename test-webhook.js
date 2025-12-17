// Тестовый скрипт для проверки webhook endpoints
const fetch = require('node-fetch');

const BASE_URL = 'https://api.ew-production.ru'; // Продовский сервер

// Тестовые данные для send_application webhook (реальные данные от агента)
const testSendApplicationWebhook = {
    industry: "IT",
    problem: "проблема с тех поддержкой, много звонков, сотрудники не вывозят",
    clientQuote: "на все говорю да",
    consentObtained: true,
    clientName: "Алексей",
    solution: "ИИ агент",
    urgencySignal: true,
    clientPhone: "79146775291"
};

async function testWebhook(endpoint, data, description) {
    console.log(`\n🧪 Тестируем: ${description}`);
    console.log(`📍 Endpoint: ${endpoint}`);
    console.log(`📦 Данные:`, JSON.stringify(data, null, 2));
    
    const headers = {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer 67515c027b0144c78abac05cffd2e450_d267c5c148'
    };
    
    try {
        const response = await fetch(`${BASE_URL}${endpoint}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(data)
        });

        console.log(`✅ Статус: ${response.status}`);
        
        if (response.ok) {
            const result = await response.text();
            console.log(`📝 Ответ: ${result}`);
        } else {
            const error = await response.text();
            console.log(`❌ Ошибка: ${error}`);
        }
    } catch (error) {
        console.log(`💥 Исключение: ${error.message}`);
    }
}

async function runTests() {
    console.log('🚀 Запуск теста send_application webhook для ElevenLabs');
    console.log(`🌐 Базовый URL: ${BASE_URL}`);
    
    // Тест: Send application webhook
    await testWebhook(
        '/tools/send_application',
        testSendApplicationWebhook,
        'Send application webhook от ElevenLabs'
    );
    
    console.log('\n✨ Тест завершен!');
    console.log('\n📋 Инструкции для настройки в ElevenLabs:');
    console.log('Send application tool:');
    console.log('   Название: send_application');
    console.log('   Описание: Отправка заявки с полной информацией о клиенте и его потребностях');
    console.log(`   URL: ${BASE_URL}/tools/send_application`);
    console.log('   Метод: POST');
    console.log('   Authorization: Bearer 67515c027b0144c78abac05cffd2e450_d267c5c148');
    console.log('   Схема:');
    console.log(JSON.stringify({
        "type": "object",
        "properties": {
            "clientName": {
                "type": "string",
                "description": "Имя клиента"
            },
            "clientPhone": {
                "type": "string",
                "description": "Номер телефона клиента"
            },
            "industry": {
                "type": "string",
                "description": "Сфера деятельности/отрасль клиента"
            },
            "problem": {
                "type": "string",
                "description": "Суть проблемы клиента"
            },
            "solution": {
                "type": "string",
                "description": "Предлагаемое решение/продукт"
            },
            "clientQuote": {
                "type": "string",
                "description": "Прямая цитата клиента о его боли/проблеме"
            },
            "urgencySignal": {
                "type": "boolean",
                "description": "Сигнал срочности (true/false)"
            },
            "consentObtained": {
                "type": "boolean",
                "description": "Получено ли согласие клиента"
            }
        },
        "required": [
            "clientName",
            "clientPhone",
            "industry",
            "problem"
        ]
    }, null, 2));
}

// Запуск тестов
runTests().catch(console.error);
