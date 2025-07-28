import {LoggerFactory} from '@/modules/logger/LoggerFactory';
import {Client} from 'whatsapp-web.js';
import {ITypingIndicator} from "@/modules/message/interfaces/ITypingIndicator";

export class WhatsAppTypingIndicator implements ITypingIndicator {
    private client: Client;
    private logger = LoggerFactory.create(this.constructor.name);
    private typingIntervals = new Map<string, NodeJS.Timeout>();

    constructor(client: Client) {
        this.client = client;
    }

    async start(chatId: string): Promise<void> {
        try {
            // Получаем чат и отправляем состояние "печатает"
            const whatsappId = this.formatWhatsAppId(chatId);
            const chat = await this.client.getChatById(whatsappId);
            await chat.sendStateTyping();

            // Перезапускаем каждые 20 секунд (до того как WhatsApp автоматически остановит)
            const interval = setInterval(async () => {

                try {
                    const chat = await this.client.getChatById(chatId);
                    await chat.sendStateTyping();
                    this.logger.debug(`WhatsApp typing indicator renewed for chat ${chatId}`);
                } catch (error) {
                    this.logger.error(`Ошибка при обновлении индикатора для чата ${chatId}`, error as Error);
                    this.stop(chatId);
                }

            }, 20000); // Каждые 20 секунд

            this.typingIntervals.set(chatId, interval);
            this.logger.debug(`WhatsApp typing indicator started for chat ${chatId}`);
        } catch (error) {
            this.logger.error(`Ошибка при запуске индикатора печати WhatsApp для чата ${chatId}`, error as Error);
            throw error;
        }
    }

    async stop(chatId: string): Promise<void> {
        try {
            // Очищаем интервал
            const interval = this.typingIntervals.get(chatId);
            if (interval) {
                clearInterval(interval);
                this.typingIntervals.delete(chatId);
            }

            // Останавливаем индикатор печати
            const whatsappId = this.formatWhatsAppId(chatId);
            const chat = await this.client.getChatById(whatsappId);
            await chat.clearState();
            this.logger.debug(`WhatsApp typing indicator stopped for chat ${chatId}`);
        } catch (error) {
            this.logger.error(`Ошибка при остановке индикатора печати WhatsApp для чата ${chatId}`, error as Error);
        }
    }

    private formatWhatsAppId(chatId: string): string {
        // Удаляем все не-цифры
        const phoneNumber = chatId.replace(/\D/g, '');

        // Если номер уже в формате WhatsApp (содержит @), возвращаем как есть
        if (chatId.includes('@')) {
            return chatId;
        }

        // Преобразуем номер телефона в формат WhatsApp
        return `${phoneNumber}@c.us`;
    }

}