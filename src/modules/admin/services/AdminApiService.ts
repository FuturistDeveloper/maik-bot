import { Repository } from 'typeorm';
import { AppDataSource } from '@/modules/db/AppDataSource';
import { User } from '@/modules/db/entities/User';
import { Conversation } from '@/modules/db/entities/Conversation';
import { Summary } from '@/modules/db/entities/Summary';
import { Logger } from '@/modules/logger/Logger';
import { LoggerFactory } from '@/modules/logger/LoggerFactory';
import { AdapterManager } from '@/modules/adapters/AdapterManager';
import { UserService } from '@/modules/db/services/user/UserService';
import { MemoryManager } from '@/modules/memory/MemoryManager';
import { AIMessage } from '@langchain/core/messages';
import { AdminPanelWebhookService } from './AdminPanelWebhookService';
import {
  BotUser,
  BotDialog,
  BotMessage,
  BotListResponse,
  UsersQueryParams,
  DialogsQueryParams,
  MessagesQueryParams
} from '../interfaces/AdminApiTypes';

export class AdminApiService {
  private logger: Logger;
  private userRepository: Repository<User>;
  private conversationRepository: Repository<Conversation>;
  private summaryRepository: Repository<Summary>;
  private adapterManager?: AdapterManager;
  private userService?: UserService;
  private memoryManager?: MemoryManager;
  private webhookService?: AdminPanelWebhookService;

  constructor(
    adapterManager?: AdapterManager,
    userService?: UserService,
    memoryManager?: MemoryManager,
    webhookService?: AdminPanelWebhookService
  ) {
    this.logger = LoggerFactory.create(this.constructor.name);
    this.userRepository = AppDataSource.getRepository(User);
    this.conversationRepository = AppDataSource.getRepository(Conversation);
    this.summaryRepository = AppDataSource.getRepository(Summary);
    this.adapterManager = adapterManager;
    this.userService = userService;
    this.memoryManager = memoryManager;
    this.webhookService = webhookService;
  }

  async getUsers(params: UsersQueryParams): Promise<BotListResponse<BotUser>> {
    const { limit = 50, offset = 0, query } = params;
    
    const queryBuilder = this.userRepository.createQueryBuilder('user');
    
    if (query) {
      queryBuilder.where(
        '(user.firstName ILIKE :query OR user.lastName ILIKE :query OR user.username ILIKE :query OR user.telegramUsername ILIKE :query)',
        { query: `%${query}%` }
      );
    }
    
    const [users, total] = await queryBuilder
      .orderBy('user.createdAt', 'DESC')
      .limit(limit)
      .offset(offset)
      .getManyAndCount();

    const botUsers: BotUser[] = users.map(user => ({
      id: user.chatId || user.id.toString(),
      platform: user.platform,
      displayName: this.getDisplayName(user),
      username: user.username || user.telegramUsername,
      phone: user.phoneNumber,
      chatId: user.chatId,
      metadata: user.metadata,
      createdAt: user.createdAt.toISOString()
    }));

    return {
      items: botUsers,
      total
    };
  }

  async getDialogs(params: DialogsQueryParams): Promise<BotListResponse<BotDialog>> {
    const { limit = 50, offset = 0, userId } = params;
    
    const queryBuilder = this.conversationRepository.createQueryBuilder('conv');
    
    if (userId) {
      queryBuilder.where('conv.userId = :userId', { userId });
    }
    
    // Группируем по userId для получения уникальных диалогов
    const conversations = await queryBuilder
      .select([
        'conv.userId as userId',
        'MAX(conv.timestamp) as lastMessageAt',
        'COUNT(conv.id) as messageCount'
      ])
      .groupBy('conv.userId')
      .orderBy('MAX(conv.timestamp)', 'DESC')
      .limit(limit)
      .offset(offset)
      .getRawMany();

    const total = await this.conversationRepository
      .createQueryBuilder('conv')
      .select('COUNT(DISTINCT conv.userId)')
      .getRawOne();

    // Получаем информацию о пользователях для диалогов
    // conversations.userId содержит числовой ID пользователя (как строка)
    const numericUserIds = conversations
      .map((conv: any) => parseInt(conv.userid))
      .filter(id => !isNaN(id));
    
    const users = numericUserIds.length > 0 ? await this.userRepository
      .createQueryBuilder('user')
      .where('user.id IN (:...userIds)', { userIds: numericUserIds })
      .getMany() : [];

    const dialogs: BotDialog[] = conversations.map((conv: any) => {
      const numericUserId = parseInt(conv.userid);
      const user = !isNaN(numericUserId) ? users.find(u => u.id === numericUserId) : null;
      const userName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : conv.userid;
      const title = user ? `Dialog with ${userName}` : `Dialog with user ${conv.userid}`;
      
      return {
        id: conv.userid,
        userId: conv.userid,
        conversationId: user?.chatId || conv.userid, // chatId пользователя для вебхуков
        lastMessageAt: conv.lastMessageAt,
        title,
        metadata: {
          messageCount: parseInt(conv.messagecount) || 0
        }
      };
    });

    return {
      items: dialogs,
      total: parseInt(total.count) || 0
    };
  }

  async getDialog(dialogId: string): Promise<BotDialog | null> {
    const lastMessage = await this.conversationRepository
      .createQueryBuilder('conv')
      .where('conv.userId = :dialogId', { dialogId })
      .orderBy('conv.timestamp', 'DESC')
      .getOne();

    if (!lastMessage) {
      return null;
    }

    const messageCount = await this.conversationRepository
      .createQueryBuilder('conv')
      .where('conv.userId = :dialogId', { dialogId })
      .getCount();

    // dialogId может быть числовым ID пользователя (из conversations.userId) или chatId
    // Сначала пробуем найти по числовому ID
    const numericId = parseInt(dialogId);
    let user = !isNaN(numericId) ? await this.userRepository.findOne({
      where: { id: numericId }
    }) : null;
    
    // Если не нашли по числовому ID, пробуем найти по chatId
    if (!user) {
      user = await this.userRepository.findOne({
        where: { chatId: dialogId }
      });
    }

    const userName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : dialogId;
    const title = user ? `Dialog with ${userName}` : `Dialog with user ${dialogId}`;

    return {
      id: dialogId,
      userId: dialogId,
      conversationId: user?.chatId || dialogId, // chatId пользователя для вебхуков
      lastMessageAt: lastMessage.timestamp.toISOString(),
      title,
      metadata: {
        messageCount: messageCount || 0
      }
    };
  }

  async getDialogMessages(dialogId: string, params: MessagesQueryParams): Promise<BotListResponse<BotMessage>> {
    const { limit = 50, beforeId, afterId } = params;
    
    const queryBuilder = this.conversationRepository.createQueryBuilder('conv')
      .where('conv.userId = :dialogId', { dialogId });

    if (beforeId) {
      queryBuilder.andWhere('conv.id < :beforeId', { beforeId: parseInt(beforeId) });
    }
    
    if (afterId) {
      queryBuilder.andWhere('conv.id > :afterId', { afterId: parseInt(afterId) });
    }

    const [conversations, total] = await queryBuilder
      .orderBy('conv.id', 'ASC')
      .limit(limit)
      .getManyAndCount();

    const messages: BotMessage[] = conversations.map(conv => ({
      id: conv.id.toString(),
      dialogId: dialogId,
      userId: conv.userId,
      role: conv.messageType === 'human' ? 'human' : 'ai',
      content: conv.content,
      timestamp: conv.timestamp.toISOString(),
      metadata: conv.metadata
    }));

    return {
      items: messages,
      total
    };
  }

  async getHealth(): Promise<{ status: 'ok' | 'degraded' | 'down'; version?: string; uptimeSec?: number }> {
    try {
      // Проверяем подключение к БД
      await this.userRepository.query('SELECT 1');
      
      return {
        status: 'ok',
        version: '1.0.0',
        uptimeSec: Math.floor(process.uptime())
      };
    } catch (error) {
      this.logger.error('Health check failed', error as Error);
      return {
        status: 'down',
        version: '1.0.0',
        uptimeSec: Math.floor(process.uptime())
      };
    }
  }

  async sendAgentMessage(dialogId: string, text: string): Promise<void> {
    if (!this.adapterManager || !this.userService || !this.memoryManager) {
      throw new Error('AdapterManager, UserService или MemoryManager не инициализированы');
    }

    // dialogId может быть числовым ID пользователя (из conversations.userId) или chatId
    // Сначала пробуем найти по числовому ID
    const numericId = parseInt(dialogId);
    let user = !isNaN(numericId) ? await this.userService.findUser({ id: numericId }) : null;
    
    // Если не нашли по числовому ID, пробуем найти по chatId
    if (!user) {
      user = await this.userService.findUser({ chatId: dialogId });
    }
    
    if (!user) {
      throw new Error(`Пользователь с ID или chatId ${dialogId} не найден`);
    }

    // Отправляем сообщение через адаптер
    await this.adapterManager.sendMessage(user.platform, user.chatId, text);

    // Сохраняем сообщение в память
    await this.memoryManager.saveMessage(
      user.id.toString(),
      user.platform,
      new AIMessage(text)
    );

    // Отправляем вебхук о сообщении от агента (используем chatId для вебхука)
    if (this.webhookService && user.chatId) {
      await this.webhookService.sendAgentMessage(
        user.chatId,
        text,
        new Date()
      ).catch(err => {
        this.logger.warn('Ошибка отправки вебхука о сообщении агента', err);
      });
    }

    this.logger.info('Сообщение от агента отправлено', {
      dialogId,
      userId: user.id,
      chatId: user.chatId,
      platform: user.platform
    });
  }

  private getDisplayName(user: User): string {
    const parts = [user.firstName, user.lastName].filter(Boolean);
    return parts.length > 0 ? parts.join(' ') : user.username || user.telegramUsername || `User ${user.id}`;
  }
}
