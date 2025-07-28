import {Telegraf} from 'telegraf';
import {Logger} from "@/modules/logger/Logger";

import * as QRCode from 'qrcode';
import {ITelegramAdminConfig} from "@/modules/adapters/telegram/interfaces/ITelegramAdminConfig";

import {User} from "@/modules/db/entities/User";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";
import {UserService} from "@/modules/db/services/user/UserService";
import {DomainEvents} from "@/modules/events/DomainEvents";
import {IAdminService} from "@/modules/admin/IAdminService";
import {IMessage} from "@/modules/message/interfaces/IMessage";
import {ILoadBalancerMetrics} from "@/modules/queue/interfaces/ILoadBalancerMetrics";


export interface IErrorLogData {
    message: string;
    error?: Error;
    context?: Record<string, any>;
    service?: string;
    userId?: string;
    platform?: string;
}

export class TelegramAdminService implements IAdminService {
    private bot: Telegraf;
    private logger: Logger;
    private config: ITelegramAdminConfig;
    private userService: UserService

    constructor(config: ITelegramAdminConfig, userService: UserService) {
        this.config = config
        this.logger = LoggerFactory.create(this.constructor.name);
        this.bot = new Telegraf(config.botToken);
        this.userService = userService
        this.setupBotHandlers();

        this.start()
    }

    async start(): Promise<void> {
        try {
            this.bot.launch();
            this.logger.info('Telegram Admin Service запущен');

        } catch (error) {
            this.logger.error('Ошибка запуска Telegram Admin Service:', error as Error);
            throw error;
        }
    }

    async stop(): Promise<void> {
        try {
            this.bot.stop('SIGINT');
            this.logger.info('Telegram Admin Service остановлен');
        } catch (error) {
            this.logger.error('Ошибка остановки Telegram Admin Service:', error as Error);
        }
    }


    async sendStatistics(stats: ILoadBalancerMetrics): Promise<void> {
        try {
            const text =
                `📊 <b>Статистика очереди</b>\n\n` +
                `👥 Всего consumers: ${stats.totalConsumers}\n` +
                `✅ Активных: ${stats.activeConsumers}\n` +
                `📥 Очередь: ${stats.queueSize} сообщений\n` +
                `🚨 DLQ очередь: ${stats.dlqQueueSize || 0} сообщений\n` +
                `♻️ DLQ восстановлено: ${stats.dlqProcessedMessages || 0}\n` +
                `❌ DLQ неудачно: ${stats.dlqFailedMessages || 0}\n` +
                `🕒 Аптайм: ${Math.floor(stats.uptime / 1000)} сек\n` +
                `🔼 Последнее масштабирование: ${stats.lastScaleAction || '—'}\n` +
                `⏱️ Время действия: ${stats.lastScaleTime?.toLocaleString('ru-RU') || '—'}\n`;

            const options: any = {
                parse_mode: 'HTML',
                disable_notification: true,
            };

            if (this.config.telegramStatsTopicId) {
                options.message_thread_id = this.config.telegramStatsTopicId;
            }

            await this.bot.telegram.sendMessage(
                this.config.adminGroupChatId,
                text,
                options
            );

            this.logger.info('Статистика очереди отправлена в админ-группу');
        } catch (error) {
            this.logger.error('Ошибка отправки статистики очереди:', error as Error);
        }
    }

    async sendQRCode(qrCodeText: string, platform: string): Promise<void> {
        try {
            const qrImageBuffer = await this.generateQRCodeImage(qrCodeText);

            const caption =
                `🔗 <b>QR Код для ${platform}</b>\n\n` +
                `📱 Отсканируйте этот код в приложении ${platform}\n` +
                `⏰ Время: ${new Date().toLocaleString('ru-RU')}\n\n` +
                `💡 <i>Код обновляется каждые 60 секунд</i>`;

            const options: any = {
                parse_mode: 'HTML',
                caption: caption
            };

            if (this.config.qrCodeTopicId) {
                options.message_thread_id = this.config.qrCodeTopicId;
            }


            await this.bot.telegram.sendPhoto(
                this.config.adminGroupChatId,
                {source: qrImageBuffer},
                options
            );

            this.logger.info(`QR код для ${platform} отправлен в админ группу как изображение`);

        } catch (error) {
            this.logger.error('Ошибка отправки QR кода:', error as Error);
        }
    }

    createTopicName(user: User): string {
        const namePart = user.telegramUsername
            ? `@${user.telegramUsername}`
            : user.phoneNumber
                ? user.phoneNumber
                : user.id;

        const platformPart = user.platform;

        return `${namePart} | ${platformPart}`;
    }


    async createUserTopic(user: User): Promise<number> {
        try {
            const topicName = this.createTopicName(user)

            const forumTopic = await this.bot.telegram.createForumTopic(
                this.config.adminGroupChatId,
                topicName
            );

            this.logger.info(`Создан топик для пользователя ${user.id} (${user.platform}): ${topicName}`);
            return forumTopic.message_thread_id;

        } catch (error) {
            this.logger.error(`Ошибка создания топика для пользователя ${user.id}-${user.platform}`, error as Error);
            throw error;
        }
    }

    async checkTopicExists(topicId: number): Promise<boolean> {
        try {
            const chat = await this.bot.telegram.getChat(topicId);
            return !!chat;
        } catch (error) {
            return false;
        }
    }

    async sendWelcomeMessage(user: User): Promise<number> {
        const message = this.createUserInfoView(user, true, false)

        const keyboard = {
            inline_keyboard: this.buildModeKeyboard(false, user)
        };

        const sent = await this.bot.telegram.sendMessage(
            this.config.adminGroupChatId,
            message,
            {
                parse_mode: 'HTML',
                message_thread_id: user.adminTelegramTopicId,
                reply_markup: keyboard
            }
        );


        await this.bot.telegram.pinChatMessage(
            this.config.adminGroupChatId,
            sent.message_id,
            {
                // @ts-ignore
                message_thread_id: user.adminTelegramTopicId,
                disable_notification: true,
            }
        );

        return sent.message_id
    }

    async logUserMessage(user: User, message: IMessage): Promise<void> {
        const messageView = this.createUserInfoView(user, false, false, message.content)
        await this.sendMessageToTopic(
            user.adminTelegramTopicId!,
            messageView,
            'Ошибка логирования сообщения пользователя:'
        );
    }

    async logAIResponse(user: User, response: string): Promise<void> {
        const messageView = this.createUserInfoView(user, false, true, response)
        await this.sendMessageToTopic(
            user.adminTelegramTopicId!,
            messageView,
            'Ошибка логирования ответа AI:'
        );
    }

    async sendMessageToTopic(
        topicId: number,
        messageText: string,
        errorContext: string
    ): Promise<void> {
        try {
            await this.bot.telegram.sendMessage(
                this.config.adminGroupChatId,
                messageText,
                {
                    parse_mode: 'HTML',
                    message_thread_id: topicId
                }
            );
        } catch (error) {
            this.logger.error(errorContext, error as Error);
        }
    }

    async logError(errorData: IErrorLogData): Promise<void> {
        try {
            const message = this.formatErrorMessage(errorData);

            const options: any = {
                parse_mode: 'HTML',
                disable_web_page_preview: true
            };
            if (this.config.errorTopicId) {
                options.message_thread_id = this.config.errorTopicId;
            }

            await this.bot.telegram.sendMessage(
                this.config.adminGroupChatId,
                message,
                options
            );

            this.logger.debug('Ошибка отправлена в Telegram', {
                service: errorData.service,
                errorType: errorData.error?.name
            });

        } catch (telegramError) {
            console.error('Не удалось отправить ошибку в Telegram:', telegramError);
        }
    }

    async sendDLQNotification(notification: any): Promise<void> {
        try {
            const text =
                `🔴 <b>Сообщение попало в DLQ</b>\n\n` +
                `📧 <b>ID:</b> ${notification.messageId}\n` +
                `👤 <b>Пользователь:</b> ${notification.userId}\n` +
                `📱 <b>Платформа:</b> ${notification.platform}\n` +
                `💬 <b>Содержимое:</b> ${this.escapeHtml(notification.content)}\n` +
                `⚠️ <b>Причина:</b> ${notification.errorInfo.deathReason || 'Неизвестно'}\n` +
                `🔄 <b>Попытка:</b> ${notification.errorInfo.deathCount || 1}\n` +
                `⏰ <b>Время:</b> ${notification.timestamp.toLocaleString('ru-RU')}\n`;

            const options: any = {
                parse_mode: 'HTML',
                disable_web_page_preview: true
            };

            if (this.config.errorTopicId) {
                options.message_thread_id = this.config.errorTopicId;
            }

            await this.bot.telegram.sendMessage(
                this.config.adminGroupChatId,
                text,
                options
            );

            this.logger.info('DLQ уведомление отправлено в админ-группу');
        } catch (error) {
            this.logger.error('Ошибка отправки DLQ уведомления:', error as Error);
        }
    }

    async sendCriticalFailureAlert(notification: any): Promise<void> {
        try {
            const text =
                `🚨 <b>КРИТИЧЕСКАЯ ОШИБКА</b>\n\n` +
                `❌ <b>Сообщение не может быть обработано</b>\n\n` +
                `📧 <b>ID:</b> ${notification.messageId}\n` +
                `👤 <b>Пользователь:</b> ${notification.userId}\n` +
                `📱 <b>Платформа:</b> ${notification.platform}\n` +
                `💬 <b>Содержимое:</b> ${this.escapeHtml(notification.content.substring(0, 200))}\n` +
                `⚠️ <b>Причина:</b> ${notification.errorInfo.deathReason || 'Неизвестно'}\n` +
                `🔄 <b>Попыток:</b> ${notification.errorInfo.deathCount || 1}\n` +
                `⏰ <b>Время:</b> ${notification.timestamp.toLocaleString('ru-RU')}\n\n` +
                `🔧 <b>Требуется ручное вмешательство!</b>`;

            const options: any = {
                parse_mode: 'HTML',
                disable_web_page_preview: true
            };

            if (this.config.errorTopicId) {
                options.message_thread_id = this.config.errorTopicId;
            }

            await this.bot.telegram.sendMessage(
                this.config.adminGroupChatId,
                text,
                options
            );

            this.logger.error('Критическое уведомление отправлено в админ-группу');
        } catch (error) {
            this.logger.error('Ошибка отправки критического уведомления:', error as Error);
        }
    }

    private createUserInfoView(
        user: User,
        isNew = false,
        isAi = false,
        message?: string
    ): string {
        const lines: string[] = [];

        if (isNew) {
            lines.push(
                `👋 <b>$Новый пользователь</b>`,
                ''
            );

            lines.push(
                `👤 <b>ID:</b> ${user.id}`,
                `📱 <b>Платформа:</b> ${user.platform}`,
                `📞 <b>Телефон:</b> ${user.phoneNumber}`,
                ''
            );

            lines.push(
                `ッ <b>Никнейм:</b> @${user.telegramUsername}`,
                ''
            );

            lines.push(
                `🤖 <b>Режим:</b> ${user.isOperatorHandle ? 'Operator' : 'AI'}`,
                `📅 <b>Создан:</b> ${user.createdAt.toLocaleString('ru-RU')}`,
                ''
            );
        }

        if (isAi && message) {
            lines.push(
                `🧠 Ассистент:\n` +
                `${this.escapeHtml(message)}`
            )

        }

        if (!isAi && message) {
            lines.push(
                `🤩 <b>Сообщение пользователя:</b>`,
                this.escapeHtml(message),
                ''
            );
        }


        return lines.join('\n');
    }

    private async generateQRCodeImage(qrCodeText: string): Promise<Buffer> {
        try {
            const qrOptions = {
                width: this.config.qrCodeSettings?.width || 512,
                margin: this.config.qrCodeSettings?.margin || 2,
                color: this.config.qrCodeSettings?.color || {
                    dark: '#000000',
                    light: '#FFFFFF'
                },
                errorCorrectionLevel: 'M' as const,
                type: 'png' as const
            };

            // Создаем QR код как PNG buffer
            const qrImageBuffer = await QRCode.toBuffer(qrCodeText, qrOptions);

            this.logger.debug('QR код создан как изображение', {
                size: qrImageBuffer.length,
                width: qrOptions.width
            });

            return qrImageBuffer;

        } catch (error) {
            this.logger.error('Ошибка создания QR кода как изображения:', error as Error);
            throw error;
        }
    }

    private setupBotHandlers(): void {
        this.bot.on('callback_query', async (ctx) => {
            try {

                // @ts-ignore
                const data = ctx.callbackQuery.data;

                if (!data) return;

                const [action, mode, id] = data.split(":");

                const isOperatorHandle = mode === "operator"

                await this.userService.updateUser(id, {isOperatorHandle: isOperatorHandle});

                const user = await this.userService.findUser({id: id});
                const msgId = user?.adminTelegramWelcomeMessageId!;

                if (!user) throw new Error(`Пользователя с id ${id} не существует`)
                const keyboard = this.buildModeKeyboard(isOperatorHandle, user);
                await this.bot.telegram.editMessageReplyMarkup(
                    this.config.adminGroupChatId,
                    msgId,
                    undefined,
                    {inline_keyboard: keyboard}
                );


                await this.bot.telegram.sendMessage(
                    this.config.adminGroupChatId,
                    `✅ Режим переключён на ${isOperatorHandle ? '«операторский»' : '«пользовательский»'}!`,
                    {message_thread_id: user?.adminTelegramTopicId}
                );


                await ctx.answerCbQuery();
            } catch (error) {
                this.logger.error('Ошибка обработки callback:', error as Error);
                await ctx.answerCbQuery('Произошла ошибка');
            }
        });
        this.bot.on("message", async (msg) => {
            const threadId = msg.message.message_thread_id;

            if (!threadId || msg.from.is_bot) return;

            const user = await this.userService.findUser({
                adminTelegramTopicId: threadId,
            });

            if (!user) return;


            DomainEvents.publish("OperatorReply", {
                user: user,
                text: msg.text || ""
            });

            DomainEvents.subscribe('DLQMessageReceived', (notification) => {
                this.sendDLQNotification(notification);
            });

            DomainEvents.subscribe('CriticalMessageFailure', (notification) => {
                this.sendCriticalFailureAlert(notification);
            });
        });


        DomainEvents.subscribe("ConnectOperator", async (userId) => {
            //todo: выпилить юзер сервайс
            const user = await this.userService.findUser({id: userId});

            const threadId = this.config.operatorNotificationHelpUserTopicId;
            if (user) {
                await this.userService.setOperatorHandle(userId, true)
                const msgId = user?.adminTelegramWelcomeMessageId!;

                const keyboard = this.buildModeKeyboard(true, user);
                await this.bot.telegram.editMessageReplyMarkup(
                    this.config.adminGroupChatId,
                    msgId,
                    undefined,
                    {inline_keyboard: keyboard}
                );


                const options: any = {}
                if (this.config.qrCodeTopicId) {
                    options.message_thread_id = this.config.qrCodeTopicId;
                }


                const chatIdShort = this.config.adminGroupChatId.toString().replace(/^-100/, '');
                const topicUrl = `https://t.me/c/${chatIdShort}/${user?.adminTelegramTopicId}`;

                await this.bot.telegram.sendMessage(
                    this.config.adminGroupChatId,
                    `Нужна помощь пользователю <a href="${topicUrl}">открыть тему</a>`,
                    {
                        message_thread_id: threadId,
                        parse_mode: 'HTML',
                    }
                );
            } else {
                await this.bot.telegram.sendMessage(
                    this.config.adminGroupChatId,
                    `Пользователя с id ${userId} не существует`,
                    {
                        message_thread_id: threadId,
                        parse_mode: 'HTML',
                    }
                );
            }
        })
    }

    private buildModeKeyboard(isOperatorHandle: boolean, user: User) {
        return [[
            {
                text: `${isOperatorHandle ? "✅ " : ""}👨‍💼 Оператор`,
                callback_data: `mode:operator:${user.id}`
            },
            {
                text: `${!isOperatorHandle ? "✅ " : ""}🤖 Бот`,
                callback_data: `mode:ai:${user.id}`
            }
        ]];
    }

    // Добавьте эти методы в TelegramAdminService

    private escapeHtml(text: string): string {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    private formatErrorMessage(errorData: IErrorLogData): string {
        const timeSend = new Date().toLocaleString('ru-RU');
        const environment = process.env.NODE_ENV || 'unknown';

        let message = `🚨 <b>СИСТЕМНАЯ ОШИБКА</b>\n\n`;

        message += `⏰ <b>Время:</b> ${timeSend}\n`;
        message += `🌐 <b>Окружение:</b> ${environment}\n`;

        if (errorData.service) {
            message += `🔧 <b>Сервис:</b> ${errorData.service}\n`;
        }

        if (errorData.userId && errorData.platform) {
            message += `👤 <b>Пользователь:</b> ${errorData.userId} (${errorData.platform})\n`;
        }
        message += `\n📝 <b>Сообщение:</b>\n${this.escapeHtml(errorData.message)}\n`;

        if (errorData.error) {
            message += `\n❌ <b>Тип:</b> ${this.escapeHtml(errorData.error.name)}\n`;
            message += `💬 <b>Описание:</b> ${this.escapeHtml(errorData.error.message)}\n`;

            // Stack trace (ограничиваем)
            if (errorData.error.stack) {
                const stackLines = errorData.error.stack.split('\n').slice(0, 8);
                const stackTrace = stackLines.join('\n');
                message += `\n📋 <b>Stack Trace:</b>\n<pre>${this.escapeHtml(stackTrace)}</pre>\n`;
            }
        }

        if (errorData.context && Object.keys(errorData.context).length > 0) {
            const filteredContext = errorData.context;
            const contextJson = JSON.stringify(filteredContext, null, 2);
            message += `\n🔍 <b>Контекст:</b>\n<pre>${this.escapeHtml(contextJson)}</pre>\n`;
        }

        message += `\n💻 <b>Система:</b>\n`;
        message += `- Node.js: ${process.version}\n`;
        message += `- Platform: ${process.platform}\n`;
        message += `- Memory: ${Math.round(process.memoryUsage().rss / 1024 / 1024)}MB\n`;
        message += `- Uptime: ${Math.round(process.uptime())}s\n`;

        if (message.length > 4000) {
            message = message.substring(0, 3900) + '\n\n... <i>(сообщение обрезано)</i>';
        }

        return message;
    }
}