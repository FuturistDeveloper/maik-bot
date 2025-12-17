import {ITelegramAdminConfig} from "@/modules/adapters/telegram/interfaces/ITelegramAdminConfig";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";
import {Logger} from "@/modules/logger/Logger";
import {
    DEFAULT_AI_PATH,
    DEFAULT_EMBEDDING_MODEL,
    DEFAULT_MESSAGE_QUEUE_BUFFER_TIMEOUT,
    DEFAULT_QDRANT_COLLECTION_NAME,
    DEFAULT_RABBIT_MQ_DLQ,
    DEFAULT_RABBIT_MQ_RETRY_ATTEMPTS,
    DEFAULT_RABBIT_MQ_RETRY_DELAY
} from "@/modules/config/constants";
import {IRabbitMQConfig} from "@/modules/queue/interfaces/IRabbitMQConfig";
import * as process from "node:process";
import {IMessageBufferConfig} from "@/modules/message/interfaces/IMessageBufferConfig";
import {IWhatsAppAdapterConfig} from "@/modules/adapters/whatsapp/interfaces/IWhatsAppAdapterConfig";
import {ILoadBalancerConfig} from "@/modules/queue/interfaces/ILoadBalancerConfig";
import {IQdrantConfig} from "@/modules/memory/interfaces/IQdrantConfig";

export class EnvConfigManager {

    private logger: Logger;

    constructor() {
        this.logger = LoggerFactory.create(this.constructor.name);
    }

    getAiToken(): string {
        this.validateEnvKeys(["AI_API_KEY"])
        return process.env.AI_API_KEY!
    }

    getTelegramAdminConfig(): ITelegramAdminConfig {
        this.validateEnvKeys([
            "TELEGRAM_ADMIN_BOT_TOKEN",
            "TELEGRAM_ADMIN_GROUP_ID",
            "TELEGRAM_QR_TOPIC_ID",
            "TELEGRAM_ERROR_TOPIC_ID",
            "TELEGRAM_OPERATOR_NOTIFICATION_HELP_USER_TOPIC_ID"
        ])
        return {
            botToken: process.env.TELEGRAM_ADMIN_BOT_TOKEN!,
            adminGroupChatId: process.env.TELEGRAM_ADMIN_GROUP_ID!,
            qrCodeTopicId: parseInt(process.env.TELEGRAM_QR_TOPIC_ID!),
            errorTopicId: parseInt(process.env.TELEGRAM_ERROR_TOPIC_ID!),
            operatorNotificationHelpUserTopicId: parseInt(process.env.TELEGRAM_OPERATOR_NOTIFICATION_HELP_USER_TOPIC_ID!),
            telegramStatsTopicId: parseInt(process.env.TELEGRAM_STATS_TOPIC_ID || "0") || null

        };
    }

    getMessageBufferConfig(): IMessageBufferConfig {
        return {
            messageBufferEnabled: process.env.MESSAGE_BUFFER_ENABLED === 'true',
            messageBufferTimeout: parseInt(process.env.MESSAGE_BUFFER_TIMEOUT || '0') || DEFAULT_MESSAGE_QUEUE_BUFFER_TIMEOUT
        }
    }

    getLoadBalancerConfig(): ILoadBalancerConfig {

        //todo: вынести в энвы
        return {
            scaleUpThreshold: parseInt(process.env.SCALE_UP_THRESHOLD || '80'),
            scaleDownThreshold: parseInt(process.env.SCALE_DOWN_THRESHOLD || '20'),
            minInstances: parseInt(process.env.MIN_INSTANCES || '1'),
            maxInstances: parseInt(process.env.MAX_INSTANCES || '10'),
            checkInterval: parseInt(process.env.CHECK_INTERVAL || '60000'), // 1 минута
            queueName: process.env.RABBITMQ_QUEUE_MESSAGES || 'messages',
            scaleUpDelay: parseInt(process.env.SCALE_UP_DELAY || '5000'), // 5 секунд
            scaleDownDelay: parseInt(process.env.SCALE_DOWN_DELAY || '30000'), // 30 секунд
            enableMetrics: process.env.ENABLE_METRICS === 'true' || true,
        }
    }

    getWhatsAppAdapterConfig(): IWhatsAppAdapterConfig {
        return {
            sessionPath: './whatsapp-session',
            qrCodeInTerminal: true,
            allowedNumbers: [],
        }
    }

    getTelegramBotToken(): string {
        this.validateEnvKeys(["TELEGRAM_BOT_TOKEN"])
        return process.env.TELEGRAM_BOT_TOKEN!
    }

    getWebApiPort(): number {
        this.validateEnvKeys(["WEB_API_PORT"])
        return parseInt(process.env.WEB_API_PORT!);
    }

    getWebApiToken(): string {
        this.validateEnvKeys(["WEB_API_TOKEN"])
        return  process.env.WEB_API_TOKEN!;
    }

    getAdminApiPort(): number {
        return parseInt(process.env.ADMIN_API_PORT || '3001');
    }

    getAdminApiToken(): string {
        this.validateEnvKeys(["ADMIN_API_TOKEN"])
        return process.env.ADMIN_API_TOKEN!;
    }

    getRabbitMQConfig(): IRabbitMQConfig {
        this.validateEnvKeys([
            "RABBITMQ_URL",
            "RABBITMQ_EXCHANGE",
            "RABBITMQ_QUEUE_MESSAGES",
            "RABBITMQ_QUEUE_BATCHES",
        ])

        return {
            url: process.env.RABBITMQ_URL!,
            exchange: process.env.RABBITMQ_EXCHANGE!,
            queues: {
                messages: process.env.RABBITMQ_QUEUE_MESSAGES!,
                messageBatches: process.env.RABBITMQ_QUEUE_BATCHES!,
                deadLetter: process.env.RABBITMQ_QUEUE_DLQ || DEFAULT_RABBIT_MQ_DLQ,
            },
            retryAttempts: parseFloat(process.env.RABBITMQ_RETRY_ATTEMPTS || "0") || DEFAULT_RABBIT_MQ_RETRY_ATTEMPTS,
            retryDelay: parseFloat(process.env.RABBITMQ_RETRY_DELAY || "0") || DEFAULT_RABBIT_MQ_RETRY_DELAY,
        }
    }

    getQdrantConfig(): IQdrantConfig {
        this.validateEnvKeys([
            "AI_API_KEY",
            "QDRANT_URL",
            "QDRANT_API_KEY",
            "OPENAI_API_EMBEDDING_KEY",
        ])
        return {
            openaiApiKey: process.env.OPENAI_API_EMBEDDING_KEY!,
            qdrantUrl: process.env.QDRANT_URL!,
            qdrantApiKey: process.env.QDRANT_API_KEY!,
            embeddingModel: process.env.QDRANT_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL,
            collectionName: process.env.QDRANT_COLLECTION_NAME || DEFAULT_QDRANT_COLLECTION_NAME
        }
    }


    getAiConfigPath(): string {
        return process.env.AI_CONFIG_PATH || DEFAULT_AI_PATH
    }

    getAdminPanelWebhookConfig(): { baseUrl: string; projectId: string; botToken: string } | null {
        const baseUrl = process.env.ADMIN_PANEL_BASE_URL;
        const projectId = process.env.ADMIN_PANEL_PROJECT_ID;
        const botToken = process.env.ADMIN_PANEL_BOT_TOKEN;

        if (!baseUrl || !projectId || !botToken) {
            this.logger.warn('Конфигурация вебхуков админ-панели не установлена. Вебхуки будут отключены.');
            return null;
        }

        return {
            baseUrl,
            projectId,
            botToken
        };
    }

    validateEnvKeys(keys: string[]): void {
        const missing = keys.filter((key) => !process.env[key]);
        if (missing.length > 0) {
            missing.forEach((key) =>
                this.logger.error(`Обязательная переменная окружения ${key} не установлена`)
            );
            process.exit(1);
        }
    }
}