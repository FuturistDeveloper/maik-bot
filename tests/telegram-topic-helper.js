"use strict";
// import {Telegraf} from 'telegraf';
// import * as dotenv from "dotenv";
//
//
// dotenv.config();
//
// class TelegramTopicHelper {
//     private bot: Telegraf;
//
//     constructor() {
//         const botToken = process.env.TELEGRAM_BOT_TOKEN;
//         if (!botToken) {
//             throw new Error('TELEGRAM_BOT_TOKEN не установлен');
//         }
//
//         this.bot = new Telegraf(botToken);
//         this.setupHandlers();
//     }
//
//     async start() {
//         console.log('🤖 Запуск бота для работы с топиками...');
//         console.log('📝 Инструкция:');
//         console.log('1. Убедитесь, что в группе включены топики (Topics)');
//         console.log('2. Отправьте сообщение в нужный топик');
//         console.log('3. Бот покажет Topic ID в консоли и в чате');
//         console.log('4. Используйте полученный Topic ID в переменной TELEGRAM_TOPIC_ID');
//         console.log('');
//
//         try {
//             const botInfo = await this.bot.telegram.getMe();
//             console.log(`✅ Бот @${botInfo.username} запущен успешно`);
//
//             await this.bot.launch();
//
//             process.once('SIGINT', () => this.bot.stop('SIGINT'));
//             process.once('SIGTERM', () => this.bot.stop('SIGTERM'));
//
//         } catch (error) {
//             console.error('❌ Ошибка запуска бота:', error);
//         }
//     }
//
//     /**
//      * Метод для тестирования отправки в топик
//      */
//     async testTopicMessage(chatId: string, topicId: number, message: string = 'Тестовое сообщение') {
//         try {
//             console.log(`🧪 Тестирование отправки в топик ${topicId}...`);
//
//             const result = await this.bot.telegram.sendMessage(
//                 chatId,
//                 `🧪 **Тест топика**\n\n${message}\n\nTopic ID: \`${topicId}\`\nВремя: ${new Date().toLocaleString()}`,
//                 {
//                     parse_mode: 'Markdown',
//                     message_thread_id: topicId
//                 }
//             );
//
//             console.log('✅ Сообщение успешно отправлено в топик');
//             console.log('Message ID:', result.message_id);
//             return true;
//
//         } catch (error) {
//             console.error('❌ Ошибка отправки в топик:', error.message);
//
//             if (error.message.includes('thread not found')) {
//                 console.log('💡 Возможные причины:');
//                 console.log('- Topic ID указан неверно');
//                 console.log('- Топик был удален');
//                 console.log('- Топик закрыт');
//             }
//
//             return false;
//         }
//     }
//
//     /**
//      * Получение списка топиков (если бот администратор)
//      */
//     async getForumTopics(chatId: string) {
//         try {
//             // Эта функция может не работать для всех ботов
//             console.log('🔍 Попытка получить список топиков...');
//
//             // В Telegram Bot API пока нет прямого метода для получения списка топиков
//             // Можно попробовать через getChat, но это даст ограниченную информацию
//             const chat = await this.bot.telegram.getChat(chatId);
//
//             console.log('Информация о чате:', {
//                 type: chat.type,
//                 title: 'title' in chat ? chat.title : 'N/A',
//                 has_visible_history: 'has_visible_history' in chat ? chat.has_visible_history : undefined
//             });
//
//         } catch (error) {
//             console.error('❌ Ошибка получения топиков:', error.message);
//         }
//     }
//
//     private setupHandlers() {
//         // Обработчик всех сообщений в топиках
//         this.bot.on('message', (ctx) => {
//             const chat = ctx.chat;
//             const message = ctx.message;
//
//             console.log('=== ИНФОРМАЦИЯ О СООБЩЕНИИ ===');
//             console.log('Chat ID:', chat.id);
//             console.log('Chat Type:', chat.type);
//             console.log('Chat Title:', 'title' in chat ? chat.title : 'N/A');
//
//             // Проверяем, есть ли топик
//             if ('message_thread_id' in message && message.message_thread_id) {
//                 console.log('🎯 Topic ID:', message.message_thread_id);
//                 console.log('✅ Сообщение отправлено в топике!');
//
//                 // Отправляем подтверждение в том же топике
//                 ctx.reply(
//                     `✅ Topic ID: \`${message.message_thread_id}\`\nChat ID: \`${chat.id}\``,
//                     {
//                         parse_mode: 'Markdown',
//                         message_thread_id: message.message_thread_id
//                     }
//                 );
//             } else {
//                 console.log('📝 Обычное сообщение (не в топике)');
//                 ctx.reply(
//                     `📝 Обычное сообщение\nChat ID: \`${chat.id}\`\nДля получения Topic ID отправьте сообщение в нужном топике`,
//                     {parse_mode: 'Markdown'}
//                 );
//             }
//
//             console.log('===============================');
//         });
//
//         // Обработчик создания топика
//         this.bot.on('forum_topic_created', (ctx) => {
//             const topic = ctx.message.forum_topic_created;
//             const chat = ctx.chat;
//
//             console.log('=== СОЗДАН НОВЫЙ ТОПИК ===');
//             console.log('Chat ID:', chat.id);
//             console.log('Topic Name:', topic?.name);
//             console.log('Topic ID:', ctx.message.message_thread_id);
//             console.log('==========================');
//         });
//     }
// }
//
// // Использование:
// async function main() {
//     const helper = new TelegramTopicHelper();
//
//     // Проверяем текущие настройки
//     const chatId = process.env.TELEGRAM_SUPERGROUP_CHAT_ID;
//     const topicId = 40;
//
//     if (chatId && topicId) {
//         console.log(`🔍 Проверка текущих настроек:`);
//         console.log(`Chat ID: ${chatId}`);
//         console.log(`Topic ID: ${topicId}`);
//         console.log('');
//
//         // Тестируем отправку
//         await helper.testTopicMessage(chatId, parseInt(topicId));
//         console.log('');
//     }
//
//     // Запуск для интерактивного получения Topic ID
//     await helper.start();
// }
//
// // Запуск только если файл выполняется напрямую
// if (require.main === module) {
//     main().catch(console.error);
// }
//
// export {TelegramTopicHelper};
