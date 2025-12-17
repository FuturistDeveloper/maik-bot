import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import { Logger } from '@/modules/logger/Logger';
import { LoggerFactory } from '@/modules/logger/LoggerFactory';
import { AdminApiService } from './services/AdminApiService';
import { AIConfigManager } from '@/modules/config/AIConfigManager';
import { EnvConfigManager } from '@/modules/config/EnvConfigManager';
import { AdapterManager } from '@/modules/adapters/AdapterManager';
import { UserService } from '@/modules/db/services/user/UserService';
import { MemoryManager } from '@/modules/memory/MemoryManager';
import { AdminPanelWebhookService } from './services/AdminPanelWebhookService';
import {
  ApiError,
  RestartResponse,
  UsersQueryParams,
  DialogsQueryParams,
  MessagesQueryParams,
  BotConfig
} from './interfaces/AdminApiTypes';

export class AdminApiAdapter {
  private logger: Logger;
  private app: Express;
  private server: any;
  private adminApiService: AdminApiService;
  private aiConfigManager: AIConfigManager;
  private envConfigManager: EnvConfigManager;

  constructor(
    private port: number,
    private authToken: string,
    private aiConfigPath: string,
    adapterManager?: AdapterManager,
    userService?: UserService,
    memoryManager?: MemoryManager,
    webhookService?: AdminPanelWebhookService
  ) {
    this.logger = LoggerFactory.create(this.constructor.name);
    this.app = express();
    this.adminApiService = new AdminApiService(adapterManager, userService, memoryManager, webhookService);
    this.envConfigManager = new EnvConfigManager();
    this.aiConfigManager = new AIConfigManager(aiConfigPath);
    this.setupMiddleware();
    this.setupRoutes();
  }

  start(): Promise<void> {
    this.server = this.app.listen(this.port, () => {
      this.logger.info(`Admin API server started on port ${this.port}`);
    });
    return Promise.resolve();
  }

  stop(): Promise<void> {
    if (this.server) {
      this.server.close();
    }
    return Promise.resolve();
  }

  private setupMiddleware(): void {
    this.app.use(cors({
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-bot-admin-token']
    }));
    this.app.use(express.json({ limit: '10mb' }));

    // Аутентификация для всех /admin/* маршрутов
    this.app.use('/admin', this.authMiddleware.bind(this));
  }

  private authMiddleware(req: Request, res: Response, next: any): void {
    const token = req.headers['x-bot-admin-token'] as string;

    if (!token || token !== this.authToken) {
      const error: ApiError = {
        statusCode: 401,
        message: 'Unauthorized',
        error: 'Invalid or missing admin token'
      };
      res.status(401).json(error);
      return;
    }

    next();
  }

  private setupRoutes(): void {
    // Health check
    this.app.get('/admin/health', async (req: Request, res: Response) => {
      try {
        const health = await this.adminApiService.getHealth();
        res.json(health);
      } catch (error) {
        this.logger.error('Health check error', error as Error);
        const apiError: ApiError = {
          statusCode: 500,
          message: 'Internal server error',
          error: 'Health check failed'
        };
        res.status(500).json(apiError);
      }
    });

    // Users
    this.app.get('/admin/users', async (req: Request, res: Response) => {
      try {
        const params: UsersQueryParams = {
          limit: req.query.limit ? parseInt(req.query.limit as string) : undefined,
          offset: req.query.offset ? parseInt(req.query.offset as string) : undefined,
          query: req.query.query as string
        };

        const result = await this.adminApiService.getUsers(params);
        res.json(result);
      } catch (error) {
        this.logger.error('Get users error', error as Error);
        const apiError: ApiError = {
          statusCode: 500,
          message: 'Internal server error',
          error: 'Failed to fetch users'
        };
        res.status(500).json(apiError);
      }
    });

    // Dialogs
    this.app.get('/admin/dialogs', async (req: Request, res: Response) => {
      try {
        const params: DialogsQueryParams = {
          limit: req.query.limit ? parseInt(req.query.limit as string) : undefined,
          offset: req.query.offset ? parseInt(req.query.offset as string) : undefined,
          userId: req.query.userId as string
        };

        const result = await this.adminApiService.getDialogs(params);
        res.json(result);
      } catch (error) {
        this.logger.error('Get dialogs error', error as Error);
        const apiError: ApiError = {
          statusCode: 500,
          message: 'Internal server error',
          error: 'Failed to fetch dialogs'
        };
        res.status(500).json(apiError);
      }
    });

    // Dialog messages (должен быть ДО /admin/dialogs/:dialogId)
    this.app.get('/admin/dialogs/:dialogId/messages', async (req: Request, res: Response) => {
      try {
        const { dialogId } = req.params;
        const params: MessagesQueryParams = {
          limit: req.query.limit ? parseInt(req.query.limit as string) : undefined,
          beforeId: req.query.beforeId as string,
          afterId: req.query.afterId as string
        };

        const result = await this.adminApiService.getDialogMessages(dialogId, params);
        res.json(result);
      } catch (error) {
        this.logger.error('Get dialog messages error', error as Error);
        const apiError: ApiError = {
          statusCode: 500,
          message: 'Internal server error',
          error: 'Failed to fetch messages'
        };
        res.status(500).json(apiError);
      }
    });

    // Single dialog
    this.app.get('/admin/dialogs/:dialogId', async (req: Request, res: Response) => {
      try {
        const { dialogId } = req.params;
        const dialog = await this.adminApiService.getDialog(dialogId);
        
        if (!dialog) {
          const apiError: ApiError = {
            statusCode: 404,
            message: 'Dialog not found',
            error: 'Dialog not found'
          };
          return res.status(404).json(apiError);
        }

        res.json(dialog);
      } catch (error) {
        this.logger.error('Get dialog error', error as Error);
        const apiError: ApiError = {
          statusCode: 500,
          message: 'Internal server error',
          error: 'Failed to fetch dialog'
        };
        res.status(500).json(apiError);
      }
    });

    // Agent message - POST /admin/dialogs/:dialogId/agent-message
    this.app.post('/admin/dialogs/:dialogId/agent-message', async (req: Request, res: Response) => {
      try {
        const { dialogId } = req.params;
        const { text } = req.body;

        if (!text || typeof text !== 'string') {
          const apiError: ApiError = {
            statusCode: 400,
            message: 'Bad request',
            error: 'Text field is required and must be a string'
          };
          return res.status(400).json(apiError);
        }

        await this.adminApiService.sendAgentMessage(dialogId, text);
        
        res.status(202).json({
          status: 'sent',
          message: 'Agent message sent successfully'
        });
      } catch (error: any) {
        this.logger.error('Send agent message error', error as Error);
        
        if (error.message && error.message.includes('не найден')) {
          const apiError: ApiError = {
            statusCode: 404,
            message: 'Dialog not found',
            error: error.message
          };
          return res.status(404).json(apiError);
        }

        if (error.message && error.message.includes('не инициализированы')) {
          const apiError: ApiError = {
            statusCode: 503,
            message: 'Service unavailable',
            error: error.message
          };
          return res.status(503).json(apiError);
        }

        const apiError: ApiError = {
          statusCode: 500,
          message: 'Internal server error',
          error: 'Failed to send agent message'
        };
        res.status(500).json(apiError);
      }
    });

    // Bot config - GET
    this.app.get('/admin/config', async (req: Request, res: Response) => {
      try {
        const config = this.aiConfigManager.getConfig();
        res.json(config);
      } catch (error) {
        this.logger.error('Get config error', error as Error);
        const apiError: ApiError = {
          statusCode: 500,
          message: 'Internal server error',
          error: 'Failed to fetch config'
        };
        res.status(500).json(apiError);
      }
    });

    // Bot config - PUT
    this.app.put('/admin/config', async (req: Request, res: Response) => {
      try {
        const newConfig: BotConfig = req.body;
        
        // Сохраняем новую конфигурацию
        await this.aiConfigManager.saveConfig(newConfig);
        
        // Возвращаем актуальную конфигурацию
        const updatedConfig = this.aiConfigManager.getConfig();
        res.json(updatedConfig);
      } catch (error) {
        this.logger.error('Update config error', error as Error);
        const apiError: ApiError = {
          statusCode: 500,
          message: 'Internal server error',
          error: 'Failed to update config'
        };
        res.status(500).json(apiError);
      }
    });

    // Restart bot
    this.app.post('/admin/restart', async (req: Request, res: Response) => {
      try {
        this.logger.info('Restart requested via admin API');
        
        const response: RestartResponse = {
          status: 'restarting',
          message: 'Restart requested'
        };
        
        res.json(response);
        
        // Запускаем graceful shutdown через 1 секунду
        setTimeout(() => {
          this.logger.info('Initiating graceful shutdown for restart');
          process.exit(0); // PM2 автоматически перезапустит
        }, 1000);
        
      } catch (error) {
        this.logger.error('Restart error', error as Error);
        const response: RestartResponse = {
          status: 'error',
          message: 'Restart failed'
        };
        res.status(500).json(response);
      }
    });

    // 404 handler for admin routes - должен быть последним
    this.app.use((req: Request, res: Response, next) => {
      if (req.path.startsWith('/admin')) {
        const apiError: ApiError = {
          statusCode: 404,
          message: 'Not found',
          error: 'Admin endpoint not found'
        };
        return res.status(404).json(apiError);
      }
      next();
    });
  }
}
