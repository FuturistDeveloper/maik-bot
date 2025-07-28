import express, {Express, Request, Response} from 'express';
import {PlatformEnum} from "@/modules/message/interfaces/IMessage";
import {IInputMessageAdapter} from "@/modules/message/interfaces/IInputMessageAdapter";
import {Logger} from "@/modules/logger/Logger";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";
import {WebMessageHandler} from "@/modules/adapters/webApiAdapter/WebMessageHandler";

export class WebAPIAdapter implements IInputMessageAdapter {
    platform: PlatformEnum = PlatformEnum.WEB;
    logger: Logger;
    private app: Express;
    private server: any;

    constructor(
        private port: number,
        private authToken: string,
        private webMessageHandler: WebMessageHandler,
    ) {
        this.logger = LoggerFactory.create(this.constructor.name);
        this.app = express();
        this.setupMiddleware();
        this.setupRoutes();

    }

    onQRCode?(handler: (qr: string) => void): void {
        throw new Error('Method not implemented.');
    }

    start(): Promise<void> {
       this.server = this.app.listen(this.port, () => {
            console.log(`Web API server started on port ${this.port}`);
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
        this.app.use(express.json());
        this.app.use(this.authMiddleware.bind(this));
    }

    private authMiddleware(req: Request, res: Response, next: any) {
        const token = req.headers.authorization?.replace('Bearer ', '');

        if (!token || token !== this.authToken) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        next();
    }

    private setupRoutes(): void {
        this.app.post('/message', async (req: Request, res: Response) => {
            try {
                const { userId, message } = req.body;

                if (!userId || !message) {
                    return res.status(400).json({ error: 'userId and message are required' });
                }

                const response = await this.webMessageHandler.handleMessage(userId, message, res);

                // if (!res.headersSent) {
                //     res.json({ response: 'Message processed' });
                // }
            } catch (error) {
                console.error('Error processing message:', error);
                if (!res.headersSent) {
                    res.status(500).json({ error: 'Internal server error' });
                }
            }
        });
    }
}