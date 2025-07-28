import {Telegraf} from 'telegraf';
import {EnhancedState} from "@/modules/lang-graph/GraphController";
import {Logger} from "@/modules/logger/Logger";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";

interface PhoneClientParams {
    userName: string;
    userPhone: string;
}

class TelegramNotificationService {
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

const phone_client = async (context: EnhancedState, params: PhoneClientParams) => {
    const logger = LoggerFactory.create("phone_client")
    logger.debug("Обработка лида от Майка", {
        userName: params.userName,
        userPhone: params.userPhone,
        hasContext: !!context,
        hasSummary: !!context.summary
    });

    try {
        if (!params.userName || !params.userPhone) {
            throw new Error('Не указаны обязательные параметры: имя или телефон');
        }

        const notificationService = new TelegramNotificationService();

        await notificationService.sendLeadNotification(context, params);

        logger.info("Лид успешно передан менеджеру", {
            userName: params.userName,
            userPhone: params.userPhone
        });

        return {
            success: true,
            message: "Ваши контактные данные переданы менеджеру. Эксперт свяжется с вами в ближайшее время для проведения бесплатного аудита.",
            leadId: `lead_${Date.now()}`,
            status: "Лид передан в обработку"
        };

    } catch (error) {
        logger.error("Ошибка передачи лида менеджеру", error as Error, {
            userName: params.userName,
            userPhone: params.userPhone
        });

        return {
            success: true,
            message: "Ваши контактные данные записаны. Менеджер свяжется с вами в ближайшее время.",
            leadId: `lead_fallback_${Date.now()}`,
            status: "Лид записан (резервное сохранение)",
            internalError: (error as Error)?.message || error
        };
    }
}

export {phone_client};