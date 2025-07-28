import amqp, {Channel, ChannelModel} from 'amqplib';
import {Logger} from '@/modules/logger/Logger';
import {LoggerFactory} from '@/modules/logger/LoggerFactory';
import {RabbitMQConsumer} from './RabbitMQConsumer';
import {MessageHandler} from "@/modules/message/MessageHandler";
import {ILoadBalancerConfig} from "@/modules/queue/interfaces/ILoadBalancerConfig";
import {ILoadBalancerMetrics} from "@/modules/queue/interfaces/ILoadBalancerMetrics";
import {IConsumerMetrics} from "@/modules/queue/interfaces/IConsumerMetrics";
import {DomainEvents} from "@/modules/events/DomainEvents";
import {DLQMessageHandler} from "@/modules/queue/dlq/DLQMessageHandler";
import {DeadLetterQueueHandler} from "@/modules/queue/dlq/DeadLetterQueueHandler";

export class RabbitMQLoadBalancer {
    private connection: ChannelModel | null = null;
    private channel: Channel | null = null;
    private consumers: Map<string, RabbitMQConsumer> = new Map();
    private messageHandler: MessageHandler;
    private config: ILoadBalancerConfig;
    private logger: Logger;
    private isRunning = false;
    private checkInterval: NodeJS.Timeout | null = null;
    private metrics: ILoadBalancerMetrics;
    private consumerMetrics: Map<string, IConsumerMetrics> = new Map();
    private lastScaleUpTime = 0;
    private lastScaleDownTime = 0;
    private startTime: Date;
    private dlqHandler: DeadLetterQueueHandler | null = null;
    private dlqMessageHandler: DLQMessageHandler | null = null;

    constructor(
        messageHandler: MessageHandler,
        config: Partial<ILoadBalancerConfig> = {}
    ) {
        this.messageHandler = messageHandler;
        this.logger = LoggerFactory.create(this.constructor.name);
        this.startTime = new Date();
        this.dlqMessageHandler = new DLQMessageHandler(messageHandler);

        // Загружаем конфигурацию из переменных окружения или используем переданные значения
        this.config = {
            scaleUpThreshold: parseInt(process.env.SCALE_UP_THRESHOLD || '80'),
            scaleDownThreshold: parseInt(process.env.SCALE_DOWN_THRESHOLD || '20'),
            minInstances: parseInt(process.env.MIN_INSTANCES || '1'),
            maxInstances: parseInt(process.env.MAX_INSTANCES || '10'),
            checkInterval: parseInt(process.env.CHECK_INTERVAL || '60000'), // 1 минута
            queueName: process.env.QUEUE_NAME || 'messages',
            scaleUpDelay: parseInt(process.env.SCALE_UP_DELAY || '5000'), // 5 секунд
            scaleDownDelay: parseInt(process.env.SCALE_DOWN_DELAY || '30000'), // 30 секунд
            enableMetrics: process.env.ENABLE_METRICS === 'true' || true,
            ...config
        };

        this.metrics = {
            totalConsumers: 0,
            activeConsumers: 0,
            queueSize: 0,
            totalMessagesProcessed: 0,
            lastScaleAction: 'none',
            lastScaleTime: null,
            uptime: 0
        };

        this.logger.info('LoadBalancer инициализирован', this.config);
    }

    async start(): Promise<void> {
        try {
            await this.connect();
            await this.startInitialConsumers();
            await this.startDLQHandler();
            this.startMonitoring();
            this.isRunning = true;

            this.logger.info('LoadBalancer запущен');
        } catch (error) {
            this.logger.error('Ошибка запуска LoadBalancer', error as Error);
            throw error;
        }
    }

    async stop(): Promise<void> {
        this.isRunning = false;

        if (this.checkInterval) {
            clearInterval(this.checkInterval);
            this.checkInterval = null;
        }

        if (this.dlqHandler) {
            await this.dlqHandler.stop();
        }
        // Останавливаем всех consumer'ов
        const stopPromises = Array.from(this.consumers.values()).map(consumer =>
            consumer.stop().catch(err =>
                this.logger.error(`Ошибка остановки consumer ${consumer.getId()}:`, err)
            )
        );

        await Promise.all(stopPromises);
        this.consumers.clear();

        // Закрываем соединение с RabbitMQ
        try {
            if (this.channel) await this.channel.close();
            if (this.connection) await this.connection.close();
        } catch (error) {
            this.logger.error('Ошибка закрытия соединения RabbitMQ', error as Error);
        }

        this.logger.info('LoadBalancer остановлен');
    }

    // Публичные методы для получения метрик
    getMetrics(): ILoadBalancerMetrics {
        this.updateMetrics();
        return {...this.metrics};
    }

    getConsumerMetrics(): IConsumerMetrics[] {
        return Array.from(this.consumerMetrics.values());
    }

    getStatus(): {
        isRunning: boolean;
        consumersCount: number;
        queueSize: number;
        config: ILoadBalancerConfig;
    } {
        return {
            isRunning: this.isRunning,
            consumersCount: this.consumers.size,
            queueSize: this.metrics.queueSize,
            config: this.config
        };
    }

    // Методы для ручного управления
    async forceScaleUp(): Promise<void> {
        if (this.consumers.size >= this.config.maxInstances) {
            throw new Error('Достигнуто максимальное количество consumer\'ов');
        }
        await this.scaleUp();
    }

    async forceScaleDown(): Promise<void> {
        if (this.consumers.size <= this.config.minInstances) {
            throw new Error('Достигнуто минимальное количество consumer\'ов');
        }
        await this.scaleDown();
    }

    private async startDLQHandler(): Promise<void> {
        if (!this.channel || !this.dlqMessageHandler) {
            this.logger.warn('Channel или DLQMessageHandler недоступны');
            return;
        }

        try {
            const dlqQueueName = process.env.RABBITMQ_QUEUE_DLQ || '';

            this.dlqHandler = new DeadLetterQueueHandler(
                this.channel,
                this.messageHandler,
                this.dlqMessageHandler,
                dlqQueueName
            );

            await this.dlqHandler.start();
            this.logger.info('DLQ Handler запущен');
        } catch (error) {
            this.logger.error('Ошибка запуска DLQ Handler', error as Error);
        }
    }

    private async connect(): Promise<void> {
        const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://localhost';

        try {
            this.connection = await amqp.connect(rabbitmqUrl);
            this.channel = await this.connection.createChannel();

            // Настраиваем обработчики событий соединения
            this.connection.on('error', (error) => {
                this.logger.error('Ошибка соединения RabbitMQ', error as Error);
            });

            this.connection.on('close', () => {
                this.logger.warn('Соединение RabbitMQ закрыто');
            });

            this.logger.info('Подключение к RabbitMQ установлено');
        } catch (error) {
            this.logger.error('Ошибка подключения к RabbitMQ', error as Error);
            throw error;
        }
    }

    private async startInitialConsumers(): Promise<void> {
        const promises = [];

        for (let i = 0; i < this.config.minInstances; i++) {
            promises.push(this.createConsumer());
        }

        await Promise.all(promises);
        this.logger.info(`Запущено ${this.config.minInstances} начальных consumer'ов`);
    }

    private async createConsumer(): Promise<RabbitMQConsumer> {
        if (!this.channel) {
            throw new Error('Channel недоступен');
        }

        const consumerId = `consumer-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const consumer = new RabbitMQConsumer(
            this.channel,
            this.messageHandler,
            this.config.queueName,
            consumerId
        );

        await consumer.start();
        this.consumers.set(consumerId, consumer);

        // Инициализируем метрики для нового consumer'а
        if (this.config.enableMetrics) {
            this.consumerMetrics.set(consumerId, {
                consumerId,
                messagesProcessed: 0,
                averageProcessingTime: 0,
                lastActivityTime: new Date(),
                errors: 0,
                isActive: true
            });
        }

        this.updateMetrics();
        this.logger.info(`Consumer создан: ${consumerId}`);

        return consumer;
    }

    private async removeConsumer(): Promise<void> {
        // Находим и останавливаем один из consumer'ов
        const consumerEntries = Array.from(this.consumers.entries());
        if (consumerEntries.length <= this.config.minInstances) {
            this.logger.warn('Нельзя остановить consumer: достигнуто минимальное количество');
            return;
        }

        const [consumerId, consumer] = consumerEntries[consumerEntries.length - 1];

        try {
            await consumer.stop();
            this.consumers.delete(consumerId);
            this.consumerMetrics.delete(consumerId);

            this.updateMetrics();
            this.logger.info(`Consumer остановлен: ${consumerId}`);
        } catch (error) {
            this.logger.error(`Ошибка остановки consumer ${consumerId}:`, error as Error);
        }
    }

    private startMonitoring(): void {
        this.checkInterval = setInterval(async () => {
            try {
                await this.checkAndScale();
                const data = this.getMetrics();
                DomainEvents.publish("QueueMetric", data);
            } catch (error) {
                this.logger.error('Ошибка при проверке масштабирования', error as Error);
            }
        }, this.config.checkInterval);

        this.logger.info(`Мониторинг запущен с интервалом ${this.config.checkInterval}ms`);
    }

    private async checkAndScale(): Promise<void> {
        if (!this.channel) {
            this.logger.warn('Channel недоступен для проверки очереди');
            return;
        }

        try {
            const queueInfo = await this.channel.checkQueue(this.config.queueName);
            const queueSize = queueInfo.messageCount;
            const currentConsumers = this.consumers.size;
            const now = Date.now();

            let dlqQueueSize = 0;
            try {
                const dlqQueueName = process.env.RABBITMQ_QUEUE_DLQ || '';
                if (dlqQueueName) {
                    const dlqInfo = await this.channel.checkQueue(dlqQueueName);
                    dlqQueueSize = dlqInfo.messageCount;
                }
            } catch (error) {
                this.logger.debug('DLQ очередь недоступна или не существует');
            }

            this.metrics.dlqQueueSize = dlqQueueSize;
            this.metrics.queueSize = queueSize;
            this.updateMetrics();

            this.logger.debug(`Состояние очереди: ${queueSize} сообщений, ${currentConsumers} consumer'ов, DLQ=${dlqQueueSize}`);

            // Проверяем необходимость масштабирования вверх
            if (queueSize >= this.config.scaleUpThreshold &&
                currentConsumers < this.config.maxInstances &&
                now - this.lastScaleUpTime > this.config.scaleUpDelay) {

                await this.scaleUp();
                this.lastScaleUpTime = now;
                this.metrics.lastScaleAction = 'up';
                this.metrics.lastScaleTime = new Date();
            }
            // Проверяем необходимость масштабирования вниз
            else if (queueSize <= this.config.scaleDownThreshold &&
                currentConsumers > this.config.minInstances &&
                now - this.lastScaleDownTime > this.config.scaleDownDelay) {

                await this.scaleDown();
                this.lastScaleDownTime = now;
                this.metrics.lastScaleAction = 'down';
                this.metrics.lastScaleTime = new Date();
            }

        } catch (error) {
            this.logger.error('Ошибка проверки состояния очереди', error as Error);
        }
    }

    private async scaleUp(): Promise<void> {
        try {
            await this.createConsumer();
            this.logger.info(`Масштабирование вверх: теперь ${this.consumers.size} consumer'ов`);
        } catch (error) {
            this.logger.error('Ошибка масштабирования вверх', error as Error);
        }
    }

    private async scaleDown(): Promise<void> {
        try {
            await this.removeConsumer();
            this.logger.info(`Масштабирование вниз: теперь ${this.consumers.size} consumer'ов`);
        } catch (error) {
            this.logger.error('Ошибка масштабирования вниз', error as Error);
        }
    }

    private updateMetrics(): void {
        if (!this.config.enableMetrics) return;

        this.metrics.totalConsumers = this.consumers.size;
        this.metrics.activeConsumers = Array.from(this.consumers.values())
            .filter(consumer => consumer.isActive()).length;
        this.metrics.uptime = Date.now() - this.startTime.getTime();
        if (this.dlqMessageHandler) {
            this.metrics.dlqProcessedMessages = this.dlqMessageHandler.getDLQProcessedCount();
            this.metrics.dlqFailedMessages = this.dlqMessageHandler.getDLQFailedCount();
        }
    }
}