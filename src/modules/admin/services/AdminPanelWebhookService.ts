import axios, { AxiosInstance } from 'axios';
import { Logger } from '@/modules/logger/Logger';
import { LoggerFactory } from '@/modules/logger/LoggerFactory';

export interface WebhookMessage {
  type: 'message' | 'agent_message';
  conversationId: string;
  from: 'client' | 'bot' | 'agent' | 'manager';
  text: string;
  timestamp: string; // ISO format
}

export class AdminPanelWebhookService {
  private logger: Logger;
  private httpClient: AxiosInstance;
  private baseUrl: string;
  private projectId: string;
  private botToken: string;

  constructor(baseUrl: string, projectId: string, botToken: string) {
    this.logger = LoggerFactory.create(this.constructor.name);
    this.baseUrl = baseUrl;
    this.projectId = projectId;
    this.botToken = botToken;

    this.httpClient = axios.create({
      baseURL: baseUrl,
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
        'x-bot-admin-token': botToken
      }
    });
  }

  async sendMessage(message: WebhookMessage): Promise<void> {
    try {
      const url = `/integration/webhooks/${this.projectId}/chat`;
      const fullUrl = `${this.baseUrl}${url}`;
      
      this.logger.debug('Отправка вебхука в админ-панель', {
        baseUrl: this.baseUrl,
        projectId: this.projectId,
        url,
        fullUrl,
        conversationId: message.conversationId,
        from: message.from,
        hasToken: !!this.botToken,
        tokenLength: this.botToken?.length || 0
      });

      await this.httpClient.post(url, message);

      this.logger.debug('Вебхук успешно отправлен в админ-панель', {
        conversationId: message.conversationId,
        from: message.from
      });
    } catch (error: any) {
      this.logger.error('Ошибка отправки вебхука в админ-панель', error, {
        baseUrl: this.baseUrl,
        projectId: this.projectId,
        url: `/integration/webhooks/${this.projectId}/chat`,
        conversationId: message.conversationId,
        from: message.from,
        status: error.response?.status,
        statusText: error.response?.statusText,
        responseData: error.response?.data,
        hasToken: !!this.botToken,
        tokenLength: this.botToken?.length || 0
      });
      // Не пробрасываем ошибку, чтобы не прерывать основной поток обработки сообщений
    }
  }

  async sendClientMessage(conversationId: string, text: string, timestamp: Date): Promise<void> {
    const message: WebhookMessage = {
      type: 'message',
      conversationId,
      from: 'client',
      text,
      timestamp: timestamp.toISOString()
    };

    await this.sendMessage(message);
  }

  async sendBotMessage(conversationId: string, text: string, timestamp: Date): Promise<void> {
    const message: WebhookMessage = {
      type: 'message',
      conversationId,
      from: 'bot',
      text,
      timestamp: timestamp.toISOString()
    };

    await this.sendMessage(message);
  }

  async sendAgentMessage(conversationId: string, text: string, timestamp: Date): Promise<void> {
    const message: WebhookMessage = {
      type: 'agent_message',
      conversationId,
      from: 'manager',
      text,
      timestamp: timestamp.toISOString()
    };

    await this.sendMessage(message);
  }
}

