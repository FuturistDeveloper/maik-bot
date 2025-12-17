import {Telegraf} from 'telegraf';
import {Logger} from "@/modules/logger/Logger";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";
import {IInputMessageAdapter} from "@/modules/message/interfaces/IInputMessageAdapter";

export class TelegramAdapter implements IInputMessageAdapter {
    public readonly platform = 'telegram';
    public logger: Logger;
    bot: Telegraf;
    private isRunning = false;

    constructor(token: string) {
        this.logger = LoggerFactory.create(this.constructor.name);
        this.bot = new Telegraf(token);
        this.setupHandlers();
    }

    async start(): Promise<void> {
        if (this.isRunning) {
            this.logger.info("[start] TelegramAdapter уже запущен");
            return;
        }

        try {
            const promiseBot = this.bot.launch();

            await new Promise(resolve => setTimeout(resolve, 100));

            this.isRunning = true;
            this.logger.info("[start] TelegramAdapter успешно запущен");

            promiseBot.catch((error) => {
                this.logger.error("[launch] Ошибка в процессе polling", error as Error);
                this.isRunning = false;
            });

        } catch (error) {
            this.logger.error("[start] Ошибка запуска TelegramAdapter", error as Error);
            throw error;
        }
    }

    async stop(): Promise<void> {
        if (!this.isRunning) {
            this.logger.debug("[stop] TelegramAdapter не запущен");
            return;
        }

        this.isRunning = false;
        this.bot.stop('SIGINT');
        this.logger.info("[stop] TelegramAdapter успешно остановлен");
    }

    async sendMessage(chatId: string, content: string, options?: any): Promise<void> {
        if (!this.isRunning) {
            this.logger.warn("[sendMessage] Невозможно отправить сообщение, адаптер не запущен");
            return;
        }

        try {
            await this.bot.telegram.sendMessage(chatId, content);
            this.logger.debug(`[sendMessage] Сообщение отправлено в чат ${chatId}`);
        } catch (error) {
            this.logger.error(`[sendMessage] Ошибка отправки сообщения в чат ${chatId}`, error as Error);
        }
    }

    private setupHandlers(): void {

        this.bot.start(async (ctx) => {
            const welcomeMessage = `
🏠Привет, это Майк. Я — ИИ-консультант Futurist AI.

Я помогаю бизнесу находить и автоматизировать процессы, которые отнимают больше всего времени и денег.

Чтобы я мог быть максимально полезен, опишите в двух словах: какая "головная боль" в вашей компании сейчас самая остра`;

            await ctx.reply(welcomeMessage);
            this.logger.info(`[start] Приветственное сообщение отправлено пользователю ${ctx.from?.id}`);
        });

        this.bot.use(async (ctx, next) => {
            const adminGroupId = process.env.TELEGRAM_SUPERGROUP_CHAT_ID;
            if (ctx.message && ctx.chat?.id.toString() === adminGroupId) {
                return; // Не обрабатываем
            }
            await next();
        });

        this.bot.catch((error) => {
            this.logger.error("[bot.catch] Ошибка в боте", error as Error);
        });
    }

}