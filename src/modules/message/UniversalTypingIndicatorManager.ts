import {ITypingIndicator} from '@/modules/message/interfaces/ITypingIndicator';
import {PlatformEnum} from '@/modules/message/interfaces/IMessage';
import {DomainEvents} from '@/modules/events/DomainEvents';
import {LoggerFactory} from '@/modules/logger/LoggerFactory';

export class UniversalTypingIndicatorManager {
    private indicators = new Map<PlatformEnum, ITypingIndicator>();
    private logger = LoggerFactory.create(this.constructor.name);

    constructor() {
        this.subscribeEvents();
    }

    registerIndicator(platform: PlatformEnum, indicator: ITypingIndicator): void {
        this.indicators.set(platform, indicator);
        this.logger.info(`Зарегистрирован индикатор печати для платформы: ${platform}`);
    }

    async start(chatId: string, platform: PlatformEnum): Promise<void> {
        const indicator = this.indicators.get(platform);
        if (!indicator) {
            this.logger.warn(`Индикатор печати не зарегистрирован для платформы: ${platform}`);
            return;
        }

        try {
            await indicator.start(chatId);
            this.logger.debug(`Запущен индикатор печати для чата ${chatId} на платформе ${platform}`);
        } catch (error) {
            this.logger.error(`Ошибка запуска индикатора печати для ${platform}:${chatId}`, error as Error);
        }
    }

    async stop(chatId: string, platform: PlatformEnum): Promise<void> {
        const indicator = this.indicators.get(platform);
        if (!indicator) {
            this.logger.warn(`Индикатор печати не зарегистрирован для платформы: ${platform}`);
            return;
        }

        try {
            await indicator.stop(chatId);
            this.logger.debug(`Остановлен индикатор печати для чата ${chatId} на платформе ${platform}`);
        } catch (error) {
            this.logger.error(`Ошибка остановки индикатора печати для ${platform}:${chatId}`, error as Error);
        }
    }

    private subscribeEvents(): void {
        // Запускаем индикатор при получении сообщения
        DomainEvents.subscribe('ReceiveMessage', ({user}) => {
            // @ts-ignore
            this.start(user.chatId, user.platform);
        });

        DomainEvents.subscribe('ResponseMessage', ({user}) => {
            // @ts-ignore
            this.stop(user.chatId, user.platform);
        });
    }

}