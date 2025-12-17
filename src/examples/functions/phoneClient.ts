import {Telegraf} from 'telegraf';
import {EnhancedState} from "@/modules/lang-graph/GraphController";
import {Logger} from "@/modules/logger/Logger";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";

interface PhoneClientParams {
    userName: string;
    userPhone: string;
}

interface SendApplicationParams {
    clientName: string;
    clientPhone: string;
    industry: string;
    problem: string;
    solution: string;
    clientQuote: string;
    urgencySignal: boolean;
    consentObtained: boolean;
}

interface LogUnmetNeedParams {
    problemDescription: string;
    clientIndustry: string;
}

interface PhoneClientParams {
    userName: string;
    userPhone: string;
}

export class TelegramNotificationService {
    private bot: Telegraf;
    private superGroupChatId: string;
    private topicId?: number;
    private logger: Logger

    constructor() {
        const botToken = process.env.TELEGRAM_BOT_TOKEN;
        const chatId = process.env.TELEGRAM_SUPERGROUP_CHAT_ID;
        this.logger = LoggerFactory.create("app")

        if (!botToken || !chatId) {
            throw new Error('Не настроены параметры Telegram для уведомлений');
        }

        this.bot = new Telegraf(botToken);
        this.superGroupChatId = chatId;
        this.topicId = process.env.TELEGRAM_TOPIC_SEND_LEADS_ID ? parseInt(process.env.TELEGRAM_TOPIC_SEND_LEADS_ID) : undefined;

        // Логируем параметры для отладки (без токена)
        this.logger.debug("Telegram сервис инициализирован", {
            chatId: this.superGroupChatId,
            topicId: this.topicId,
            hasToken: !!botToken
        });
    }

    async sendLeadNotification(context: EnhancedState, params: PhoneClientParams): Promise<void> {
        try {
            // Проверяем доступность бота
            await this.verifyBotAccess();

            let message = this.formatLeadMessage(params, context.platform);

            if (context.summary) {
                message += `\n\n📋 <b>Контекст разговора:</b>\n${this.escapeHtml(context.summary)}`;
            }

            const messageOptions: any = {
                parse_mode: 'HTML',
                disable_web_page_preview: true
            };

            this.logger.debug("Отправка сообщения в Telegram", {
                chatId: this.superGroupChatId,
                topicId: this.topicId,
                messageLength: message.length,
                willSendToTopic: !!this.topicId
            });

            // Добавляем Topic ID если он указан
            if (this.topicId) {
                messageOptions.message_thread_id = this.topicId;
                this.logger.debug(`Сообщение будет отправлено в топик ${this.topicId}`);
            } else {
                this.logger.debug("Сообщение будет отправлено в основной чат (без топика)");
            }

            const result = await this.bot.telegram.sendMessage(
                this.superGroupChatId,
                message,
                messageOptions
            );

            this.logger.info("Сообщение успешно отправлено в Telegram", {
                messageId: result.message_id,
                chatId: result.chat.id,
                topicUsed: !!this.topicId
            });

        } catch (error) {
            if (error instanceof Error) {
                this.logger.error("Ошибка отправки в Telegram", error, {
                    chatId: this.superGroupChatId,
                    topicId: this.topicId,
                    errorMessage: error.message
                });
            }
            throw error;
        }
    }

    async sendApplicationNotification(context: EnhancedState, params: SendApplicationParams): Promise<void> {
        try {
            await this.verifyBotAccess();

            let message = this.formatApplicationMessage(params, context.platform);

            if (context.summary) {
                message += `\n\n📋 <b>Контекст разговора:</b>\n${this.escapeHtml(context.summary)}`;
            }

            const messageOptions: any = {
                parse_mode: 'HTML',
                disable_web_page_preview: true
            };

            this.logger.debug("Отправка заявки в Telegram", {
                chatId: this.superGroupChatId,
                topicId: this.topicId,
                messageLength: message.length,
                urgencySignal: params.urgencySignal
            });

            if (this.topicId) {
                messageOptions.message_thread_id = this.topicId;
            }

            const result = await this.bot.telegram.sendMessage(
                this.superGroupChatId,
                message,
                messageOptions
            );

            this.logger.info("Заявка успешно отправлена в Telegram", {
                messageId: result.message_id,
                chatId: result.chat.id,
                clientName: params.clientName,
                urgencySignal: params.urgencySignal
            });

        } catch (error) {
            if (error instanceof Error) {
                this.logger.error("Ошибка отправки заявки в Telegram", error, {
                    chatId: this.superGroupChatId,
                    topicId: this.topicId,
                    clientName: params.clientName
                });
            }
            throw error;
        }
    }

    async sendUnmetNeedNotification(context: EnhancedState, params: LogUnmetNeedParams): Promise<void> {
        try {
            await this.verifyBotAccess();

            let message = this.formatUnmetNeedMessage(params, context.platform);

            if (context.summary) {
                message += `\n\n📋 <b>Контекст разговора:</b>\n${this.escapeHtml(context.summary)}`;
            }

            const messageOptions: any = {
                parse_mode: 'HTML',
                disable_web_page_preview: true
            };

            this.logger.debug("Отправка логирования неудовлетворенной потребности в Telegram", {
                chatId: this.superGroupChatId,
                topicId: this.topicId,
                messageLength: message.length
            });

            if (this.topicId) {
                messageOptions.message_thread_id = this.topicId;
            }

            const result = await this.bot.telegram.sendMessage(
                this.superGroupChatId,
                message,
                messageOptions
            );

            this.logger.info("Уведомление о неудовлетворенной потребности отправлено в Telegram", {
                messageId: result.message_id,
                chatId: result.chat.id,
                industry: params.clientIndustry
            });

        } catch (error) {
            if (error instanceof Error) {
                this.logger.error("Ошибка отправки уведомления о неудовлетворенной потребности", error, {
                    chatId: this.superGroupChatId,
                    topicId: this.topicId,
                    industry: params.clientIndustry
                });
            }
            throw error;
        }
    }

    private formatApplicationMessage(params: SendApplicationParams, platform: string): string {
        const timeSend = new Date().toLocaleString('ru-RU', {
            timeZone: 'Europe/Moscow',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });

        const urgencyIcon = params.urgencySignal ? '🚨' : '📋';
        const urgencyText = params.urgencySignal ? ' (СРОЧНО!)' : '';

        return `${urgencyIcon} <b>ЗАЯВКА ОТ МАЙКА${urgencyText}</b> ${urgencyIcon}

👤 <b>Клиент:</b> ${this.escapeHtml(params.clientName)}
📞 <b>Телефон:</b> <code>${params.clientPhone}</code>
🏢 <b>Сфера:</b> ${this.escapeHtml(params.industry)}
⚠️ <b>Проблема:</b> ${this.escapeHtml(params.problem)}
💡 <b>Решение:</b> ${this.escapeHtml(params.solution)}
💬 <b>Цитата клиента:</b> "${this.escapeHtml(params.clientQuote)}"
⏰ <b>Время:</b> ${timeSend}
💻 <b>Платформа:</b> ${platform}
${params.urgencySignal ? '🚨 <b>СРОЧНОСТЬ:</b> ВЫСОКАЯ' : ''}

<b>Согласие получено:</b> ${params.consentObtained ? 'ДА' : 'НЕТ'}

🎯 <b>ДЕЙСТВИЕ:</b> Связаться с клиентом для детального обсуждения решения

#заявка #майк ${params.urgencySignal ? '#срочно' : ''} #${params.industry.toLowerCase().replace(/\s+/g, '_')}`;
    }

    private formatUnmetNeedMessage(params: LogUnmetNeedParams, platform: string): string {
        const timeSend = new Date().toLocaleString('ru-RU', {
            timeZone: 'Europe/Moscow',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });

        return `❌ <b>НЕУДОВЛЕТВОРЕННАЯ ПОТРЕБНОСТЬ</b> ❌

🏢 <b>Отрасль:</b> ${this.escapeHtml(params.clientIndustry)}
❓ <b>Проблема:</b> ${this.escapeHtml(params.problemDescription)}
⏰ <b>Время:</b> ${timeSend}
💻 <b>Платформа:</b> ${platform}

📝 <b>ДЕЙСТВИЕ:</b> Рассмотреть возможность расширения компетенций

#неудовлетворенная_потребность #развитие #${params.clientIndustry.toLowerCase().replace(/\s+/g, '_')}`;
    }

    private async verifyBotAccess(): Promise<void> {
        try {
            const botInfo = await this.bot.telegram.getMe();
            this.logger.debug("Бот информация", {
                username: botInfo.username,
                id: botInfo.id
            });

            const chatInfo = await this.bot.telegram.getChat(this.superGroupChatId);
            this.logger.debug("Информация о чате", {
                chatType: chatInfo.type,
                chatTitle: 'title' in chatInfo ? chatInfo.title : 'N/A',
                chatId: this.superGroupChatId
            });

        } catch (error) {
            this.logger.error("Ошибка проверки доступа бота", error as Error);

            throw error;
        }
    }

    private formatLeadMessage(params: PhoneClientParams, platform: string): string {
        const timeSend = new Date().toLocaleString('ru-RU', {
            timeZone: 'Europe/Moscow',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });

        return `🔥 <b>НОВЫЙ ЛИД ОТ МАЙКА</b> 🔥

👤 <b>Имя:</b> ${this.escapeHtml(params.userName)}
📞 <b>Телефон:</b> <code>${params.userPhone}</code>
⏰ <b>Время:</b> ${timeSend}
💬 <b>Платформа:</b> ${platform}

🎯 <b>ДЕЙСТВИЕ:</b> Связаться с клиентом для проведения бесплатного аудита

#новый_лид #телеграм #аудит`;
    }

    private escapeHtml(text: string): string {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
}

interface SendApplicationParams {
    clientName: string;
    clientPhone: string;
    industry: string;
    problem: string;
    solution: string;
    clientQuote: string;
    urgencySignal: boolean;
    consentObtained: boolean;
}
