import { Logger } from "@/modules/logger/Logger";
import { LoggerFactory } from "@/modules/logger/LoggerFactory";

export interface LeadData {
    name?: string;
    phone?: string;
    email?: string;
    intent?: string;
    summary?: string;
    conversationId?: string;
    notes?: string;
}

export class LeadNotificationService {
    private logger: Logger;
    private botToken: string;
    private chatId: string;
    private topicId?: number;

    constructor() {
        this.logger = LoggerFactory.create("LeadNotificationService");
        
        this.botToken = process.env.TELEGRAM_ADMIN_BOT_TOKEN || "";
        this.chatId = process.env.TELEGRAM_ADMIN_GROUP_ID || "";
        this.topicId = process.env.TELEGRAM_OPERATOR_NOTIFICATION_HELP_USER_TOPIC_ID 
            ? parseInt(process.env.TELEGRAM_OPERATOR_NOTIFICATION_HELP_USER_TOPIC_ID) 
            : undefined;

        if (!this.botToken || !this.chatId) {
            throw new Error('Не настроены параметры Telegram для уведомлений о лидах');
        }

        this.logger.debug("LeadNotificationService инициализирован", {
            chatId: this.chatId,
            topicId: this.topicId,
            hasToken: !!this.botToken
        });
    }

    async sendLeadToTelegram(leadData: LeadData): Promise<void> {
        try {
            const text = this.formatLeadMessage(leadData);
            
            const telegramUrl = `https://api.telegram.org/bot${this.botToken}/sendMessage`;
            const payload: any = {
                chat_id: this.chatId,
                text,
                parse_mode: "Markdown",
                disable_web_page_preview: true,
            };

            // Добавляем topic_id если он настроен
            if (this.topicId) {
                payload.message_thread_id = this.topicId;
            }

            const response = await fetch(telegramUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                const errorText = await response.text();
                const error = new Error(`Telegram API error: ${response.status} - ${errorText}`);
                this.logger.error("Ошибка отправки в Telegram", error, {
                    telegramStatus: response.status,
                    telegramError: errorText,
                    leadData
                });
                throw error;
            }

            this.logger.info("Лид успешно отправлен в Telegram", { leadData });
        } catch (error) {
            this.logger.error("Ошибка при отправке лида в Telegram", error as Error);
            throw error;
        }
    }

    private formatLeadMessage(leadData: LeadData): string {
        const { name, phone, email, intent, summary, conversationId, notes } = leadData;
        
        let message = "🟢 *Новый лид из агента*\n\n";
        
        if (name) {
            message += `• *Имя:* ${name}\n`;
        }
        
        if (phone) {
            message += `• *Телефон:* ${phone}\n`;
        }
        
        if (email) {
            message += `• *Email:* ${email}\n`;
        }
        
        if (intent) {
            message += `• *Интент:* ${intent}\n`;
        }
        
        if (summary) {
            message += `• *Кратко:* ${summary}\n`;
        }
        
        if (notes) {
            message += `• *Заметки:* ${notes}\n`;
        }
        
        if (conversationId) {
            message += `• *Conversation ID:* \`${conversationId}\``;
        }

        return message;
    }
}
