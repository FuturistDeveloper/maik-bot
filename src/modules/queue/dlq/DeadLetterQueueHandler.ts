import {Channel, ConsumeMessage} from 'amqplib';
import {Logger} from '@/modules/logger/Logger';
import {LoggerFactory} from '@/modules/logger/LoggerFactory';
import {MessageHandler} from "@/modules/message/MessageHandler";
import {IMessage} from "@/modules/message/interfaces/IMessage";

export interface IDLQMessageHandler {
    handleFailedMessage(message: IMessage, errorInfo: any): Promise<void>;
}

export class DeadLetterQueueHandler {
    private channel: Channel;
    private messageHandler: MessageHandler;
    private dlqMessageHandler: IDLQMessageHandler;
    private logger: Logger;
    private queueName: string;
    private isConsuming = false;
    private consumerTag: string | null = null;

    constructor(
        channel: Channel,
        messageHandler: MessageHandler,
        dlqMessageHandler: IDLQMessageHandler,
        queueName: string
    ) {
        this.channel = channel;
        this.messageHandler = messageHandler;
        this.dlqMessageHandler = dlqMessageHandler;
        this.queueName = queueName;
        this.logger = LoggerFactory.create(this.constructor.name);
    }

    async start(): Promise<void> {
        if (this.isConsuming) {
            this.logger.warn('DLQ Handler уже запущен');
            return;
        }

        try {
            await this.channel.prefetch(1);

            const consumeResult = await this.channel.consume(
                this.queueName,
                this.handleDLQMessage.bind(this),
                {
                    noAck: false,
                    consumerTag: `dlq-handler-${Date.now()}`
                }
            );

            this.consumerTag = consumeResult.consumerTag;
            this.isConsuming = true;

            this.logger.info(`DLQ Handler запущен для очереди: ${this.queueName}`);
        } catch (error) {
            this.logger.error('Ошибка запуска DLQ Handler', error as Error);
            throw error;
        }
    }

    async stop(): Promise<void> {
        if (!this.isConsuming || !this.consumerTag) {
            this.logger.warn('DLQ Handler не запущен');
            return;
        }

        try {
            await this.channel.cancel(this.consumerTag);
            this.isConsuming = false;
            this.consumerTag = null;
            this.logger.info(`DLQ Handler остановлен`);
        } catch (error) {
            this.logger.error('Ошибка остановки DLQ Handler', error as Error);
            throw error;
        }
    }

    private async handleDLQMessage(msg: ConsumeMessage | null): Promise<void> {
        if (!msg) {
            this.logger.warn('Получено пустое сообщение из DLQ');
            return;
        }

        const startTime = Date.now();

        try {
            const content = msg.content.toString();
            const errorInfo = {
                originalQueue: msg.properties.headers?.['x-first-death-queue'],
                deathReason: msg.properties.headers?.['x-first-death-reason'],
                deathCount: msg.properties.headers?.['x-death']?.[0]?.count || 1,
                originalTimestamp: msg.properties.timestamp,
                dlqTimestamp: Date.now()
            };

            this.logger.warn(`Обработка сообщения из DLQ`, {
                messageId: msg.properties.messageId,
                deathReason: errorInfo.deathReason,
                deathCount: errorInfo.deathCount,
                originalQueue: errorInfo.originalQueue
            });

            const messageType = msg.properties.headers?.messageType;

            if (messageType === 'batch') {
                await this.processBatchDLQMessage(content, errorInfo);
            } else {
                await this.processSingleDLQMessage(content, errorInfo);
            }

            this.channel.ack(msg);

            const processingTime = Date.now() - startTime;
            this.logger.info(`DLQ сообщение обработано за ${processingTime}ms`, {
                messageId: msg.properties.messageId
            });

        } catch (error) {
            this.logger.error('Ошибка обработки DLQ сообщения', error as Error, {
                messageId: msg.properties.messageId
            });

            // Отклоняем сообщение без реdelivery (чтобы не попало обратно в DLQ)
            this.channel.nack(msg, false, false);
        }
    }

    private async processSingleDLQMessage(content: string, errorInfo: any): Promise<void> {
        try {
            const messageData = JSON.parse(content);
            const message: IMessage = {
                id: messageData.id,
                userId: messageData.userId,
                chatId: messageData.chatId,
                content: messageData.content,
                platform: messageData.platform,
                type: messageData.type,
                timeSend: messageData.timestamp || messageData.timeSend,
                metadata: {
                    ...messageData.metadata,
                    dlqProcessing: true,
                    errorInfo
                }
            };

            await this.dlqMessageHandler.handleFailedMessage(message, errorInfo);
        } catch (error) {
            this.logger.error('Ошибка обработки одиночного DLQ сообщения', error as Error);
            throw error;
        }
    }

    private async processBatchDLQMessage(content: string, errorInfo: any): Promise<void> {
        try {
            const messages = content.split('\n').map(line => JSON.parse(line));

            for (const messageData of messages) {
                const message: IMessage = {
                    id: messageData.id,
                    userId: messageData.userId,
                    chatId: messageData.chatId,
                    content: messageData.content,
                    platform: messageData.platform,
                    type: messageData.type,
                    timeSend: messageData.timestamp || messageData.timeSend,
                    metadata: {
                        ...messageData.metadata,
                        dlqProcessing: true,
                        errorInfo
                    }
                };

                await this.dlqMessageHandler.handleFailedMessage(message, errorInfo);
            }
        } catch (error) {
            this.logger.error('Ошибка обработки batch DLQ сообщений', error as Error);
            throw error;
        }
    }
}
