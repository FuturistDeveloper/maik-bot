import {IDLQMessageHandler} from './DeadLetterQueueHandler';
import {IMessage} from "@/modules/message/interfaces/IMessage";
import {LoggerFactory} from '@/modules/logger/LoggerFactory';
import {MessageHandler} from "@/modules/message/MessageHandler";
import {DomainEvents} from '@/modules/events/DomainEvents';

export class DLQMessageHandler implements IDLQMessageHandler {
    private logger = LoggerFactory.create(this.constructor.name);
    private messageHandler: MessageHandler;
    private maxRetryAttempts = 3;
    private dlqProcessedCount = 0;
    private dlqFailedCount = 0;

    constructor(messageHandler: MessageHandler) {
        this.messageHandler = messageHandler;
    }

    async handleFailedMessage(message: IMessage, errorInfo: any): Promise<void> {
        const deathCount = errorInfo.deathCount || 1;

        this.logger.warn(`Обработка неудачного сообщения`, {
            messageId: message.id,
            userId: message.userId,
            platform: message.platform,
            deathCount,
            deathReason: errorInfo.deathReason
        });

        await this.notifyAdmin(message, errorInfo);

        if (deathCount <= this.maxRetryAttempts) {
            try {
                await this.retryProcessing(message, errorInfo);
                this.dlqProcessedCount++;
            } catch (error) {
                this.logger.error(`Повторная обработка не удалась для сообщения ${message.id}`, error as Error);
                this.dlqFailedCount++;
                await this.handlePermanentFailure(message, errorInfo);
            }
        } else {
            await this.handlePermanentFailure(message, errorInfo);
        }
    }

    getDLQProcessedCount(): number {
        return this.dlqProcessedCount;
    }

    getDLQFailedCount(): number {
        return this.dlqFailedCount;
    }

    private async retryProcessing(message: IMessage, errorInfo: any): Promise<void> {
        this.logger.info(`Повторная попытка обработки сообщения ${message.id}`);

        await new Promise(resolve => setTimeout(resolve, 5000));

        await this.messageHandler.handleMessage(message);

        this.logger.info(`Сообщение ${message.id} успешно обработано после попадания в DLQ`);
    }

    private async notifyAdmin(message: IMessage, errorInfo: any): Promise<void> {
        const notification = {
            type: 'dlq_message',
            messageId: message.id,
            userId: message.userId,
            platform: message.platform,
            content: message.content.substring(0, 100), // Первые 100 символов
            errorInfo,
            timestamp: new Date()
        };

        DomainEvents.publish('DLQMessageReceived', notification);
    }

    private async handlePermanentFailure(message: IMessage, errorInfo: any): Promise<void> {

        this.logger.error(`Окончательная неудача обработки сообщения ${message.id}`, {
            // @ts-ignore
            messageId: message.id,
            userId: message.userId,
            platform: message.platform,
            deathCount: errorInfo.deathCount,
            deathReason: errorInfo.deathReason
        });

        const criticalNotification = {
            type: 'critical_message_failure',
            messageId: message.id,
            userId: message.userId,
            platform: message.platform,
            content: message.content,
            errorInfo,
            timestamp: new Date()
        };

        DomainEvents.publish('CriticalMessageFailure', criticalNotification);
    }
}