import {Telegraf} from 'telegraf';
import {LoggerFactory} from '@/modules/logger/LoggerFactory';
import {ChatAction} from 'telegraf/typings/core/types/typegram';
import {ITypingIndicator} from "@/modules/message/interfaces/ITypingIndicator";

export class TelegramTypingIndicator implements ITypingIndicator {
    private bot: Telegraf;
    private logger = LoggerFactory.create(this.constructor.name);
    private typingIntervals = new Map<string, NodeJS.Timeout>();

    constructor(bot: Telegraf) {
        this.bot = bot;
    }

    async start(chatId: string): Promise<void> {
        try {
            const action: ChatAction = 'typing';

            // Отправляем первый индикатор
            await this.bot.telegram.sendChatAction(chatId, action);

            // Перезапускаем каждые 4 секунды
            const interval = setInterval(async () => {

                try {
                    await this.bot.telegram.sendChatAction(chatId, action);
                    this.logger.debug(`Telegram typing indicator renewed for chat ${chatId}`);
                } catch (error) {
                    this.logger.error(`Ошибка при обновлении индикатора для чата ${chatId}`, error as Error);
                    this.stop(chatId);
                }

            }, 4000); // Каждые 4 секунды

            this.typingIntervals.set(chatId, interval);
            this.logger.debug(`Telegram typing indicator started for chat ${chatId}`);
        } catch (error) {
            this.logger.error(`Ошибка при запуске индикатора печати Telegram для чата ${chatId}`, error as Error);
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

            this.logger.debug(`Telegram typing indicator stopped for chat ${chatId}`);
        } catch (error) {
            this.logger.error(`Ошибка при остановке индикатора печати Telegram для чата ${chatId}`, error as Error);
        }
    }
}