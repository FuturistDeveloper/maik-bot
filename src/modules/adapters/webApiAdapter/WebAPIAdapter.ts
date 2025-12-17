import express, {Express, Request, Response} from 'express';
import cors from 'cors';
import {PlatformEnum} from "@/modules/message/interfaces/IMessage";
import {IInputMessageAdapter} from "@/modules/message/interfaces/IInputMessageAdapter";
import {Logger} from "@/modules/logger/Logger";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";
import {WebMessageHandler} from "@/modules/adapters/webApiAdapter/WebMessageHandler";
import {LeadNotificationService, LeadData} from "@/modules/adapters/webApiAdapter/LeadNotificationService";

export class WebAPIAdapter implements IInputMessageAdapter {
    platform: PlatformEnum = PlatformEnum.WEB;
    logger: Logger;
    private app: Express;
    private server: any;
    private leadNotificationService: LeadNotificationService;

    constructor(
        private port: number,
        private authToken: string,
        private webMessageHandler: WebMessageHandler,
    ) {
        this.logger = LoggerFactory.create(this.constructor.name);
        this.app = express();
        this.leadNotificationService = new LeadNotificationService();
        this.setupMiddleware();
        this.setupRoutes();
    }

    onQRCode?(handler: (qr: string) => void): void {
        throw new Error('Method not implemented.');
    }

    start(): Promise<void> {
        this.server = this.app.listen(this.port, () => {
            this.logger.info(`Web API server started on port ${this.port}`);
        });
        return Promise.resolve();
    }

    stop(): Promise<void> {
        if (this.server) {
            this.server.close();
        }
        return Promise.resolve();
    }

    sendMessage(chatId: string, message: string): Promise<void> {
        return Promise.resolve();
    }

    getPlatform(): PlatformEnum {
        return this.platform;
    }

    private setupMiddleware(): void {
        this.app.use(cors({
            origin: '*',
            methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
            allowedHeaders: ['Content-Type', 'Authorization']
        }));
        this.app.use(express.json());

        // this.app.use((req, res, next) => {
        //     this.logger.info(`${req.method} ${req.path}`, {
        //         headers: req.headers,
        //         body: req.body
        //     });
        //     next();
        // });
        this.app.use(this.authMiddleware.bind(this));
    }

    private authMiddleware(req: Request, res: Response, next: any) {
        // Пропускаем OPTIONS запросы для CORS
        if (req.method === 'OPTIONS') {
            return next();
        }

        // Пропускаем webhook endpoint от ElevenLabs
        // if (req.path === '/tools/send_application') {
        //     return next();
        // }

        const token = req.headers.authorization?.replace('Bearer ', '');

        if (!token || token !== this.authToken) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        next();
    }

    private setupRoutes(): void {
        this.app.post('/api/message', async (req: Request, res: Response) => {
            try {
                const { userId, message } = req.body;

                if (!userId || !message) {
                    return res.status(400).json({ error: 'userId and message are required' });
                }

                await this.webMessageHandler.handleMessage(userId, message, res);
            } catch (error) {
                console.error('Error processing message:', error);
                if (!res.headersSent) {
                    res.json({ response: 'Произошла ошибка, пожалуйста позвоните' });
                }
            }
        });

        // Webhook endpoint для функции send_application от ElevenLabs
        this.app.post('/tools/send_application', async (req: Request, res: Response) => {
            try {
                this.logger.info('Получен запрос на отправку заявки через send_application', { body: req.body });

                const { 
                    clientName, 
                    clientPhone, 
                    industry, 
                    problem, 
                    solution, 
                    clientQuote, 
                    urgencySignal, 
                    consentObtained 
                } = req.body;

                // Проверяем обязательные поля
                if (!clientName || !clientPhone || !industry || !problem) {
                    return res.status(400).json({ 
                        error: 'Missing required fields: clientName, clientPhone, industry, problem are required' 
                    });
                }

                // Формируем данные для отправки в Telegram
                const leadData: LeadData = {
                    name: clientName,
                    phone: clientPhone,
                    intent: industry,
                    summary: problem,
                    notes: this.formatApplicationNotes({
                        industry,
                        problem,
                        solution,
                        clientQuote,
                        urgencySignal,
                        consentObtained
                    })
                };

                await this.leadNotificationService.sendLeadToTelegram(leadData);
                res.json({ success: true, message: 'Application sent to Telegram successfully' });
            } catch (error) {
                this.logger.error('Ошибка отправки заявки через send_application', error as Error);
                res.status(500).json({ error: 'Internal server error' });
            }
        });
    }

    private formatApplicationNotes(data: {
        industry: string;
        problem: string;
        solution?: string;
        clientQuote?: string;
        urgencySignal?: boolean;
        consentObtained?: boolean;
    }): string {
        let notes = `Отрасль: ${data.industry}\n`;
        notes += `Проблема: ${data.problem}\n`;
        
        if (data.solution) {
            notes += `Решение: ${data.solution}\n`;
        }
        
        if (data.clientQuote) {
            notes += `Цитата клиента: "${data.clientQuote}"\n`;
        }
        
        if (data.urgencySignal !== undefined) {
            notes += `Срочность: ${data.urgencySignal ? 'Да' : 'Нет'}\n`;
        }
        
        if (data.consentObtained !== undefined) {
            notes += `Согласие получено: ${data.consentObtained ? 'Да' : 'Нет'}`;
        }
        
        return notes;
    }
}