import {Logger} from "@/modules/logger/Logger";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";
import {UserService} from "@/modules/db/services/user/UserService";
import {MemoryManager} from "@/modules/memory/MemoryManager";
import {HumanMessage} from "@langchain/core/messages";
import {AIProcessor} from "@/modules/lang-graph/AIProcessor";
import {IAdminService} from "@/modules/admin/IAdminService";
import {IMessage} from "@/modules/message/interfaces/IMessage";
import {AdapterManager} from "@/modules/adapters/AdapterManager";
import {DomainEvents} from "@/modules/events/DomainEvents";
import {AdminPanelWebhookService} from "@/modules/admin/services/AdminPanelWebhookService";

export class MessageHandler {
    private aiProcessor: AIProcessor;
    private adminService: IAdminService;
    private userService: UserService;
    private memoryManager: MemoryManager;
    private adapterManager: AdapterManager;
    private webhookService?: AdminPanelWebhookService;
    private logger: Logger;

    constructor(
        aiProcessor: AIProcessor,
        adminService: IAdminService,
        userService: UserService,
        memoryManager: MemoryManager,
        adapterManager: AdapterManager,
        webhookService?: AdminPanelWebhookService
    ) {
        this.aiProcessor = aiProcessor;
        this.adminService = adminService;
        this.userService = userService;
        this.memoryManager = memoryManager;
        this.adapterManager = adapterManager;
        this.webhookService = webhookService;
        this.logger = LoggerFactory.create(this.constructor.name);
    }

    async handleMessage(message: IMessage): Promise<void> {
        const startTime = Date.now();

        console.log("input message", message);

        try {
            this.logger.debug("Начало обработки сообщения", {
                userId: message.userId,
                platform: message.platform,
                messageLength: message.content.length
            });

            const user = await this.getOrCreateUser(message);

            // Проверяем, не является ли это сообщение эхом сообщения от агента
            // Если в metadata есть флаг isAgentEcho, пропускаем вебхук
            const isAgentEcho = message.metadata?.isAgentEcho === true;
            
            if (!isAgentEcho) {
                await this.adminService.logUserMessage(user, message);

                // Отправляем вебхук о сообщении от клиента
                if (this.webhookService) {
                    await this.webhookService.sendClientMessage(
                        user.chatId,
                        message.content,
                        message.timeSend || new Date()
                    ).catch(err => {
                        this.logger.warn('Ошибка отправки вебхука о сообщении клиента', err);
                    });
                }
            } else {
                this.logger.debug('Пропущено сообщение-эхо от агента', {
                    userId: message.userId,
                    platform: message.platform
                });
                return; // Не обрабатываем эхо сообщения от агента
            }

            if (await this.handleOperatorMode(user, message)) {
                return;
            }

            DomainEvents.publish("ReceiveMessage", {user, message})

            const aiResponse = await this.processWithAI(message, user.id);

            await this.sendResponseToUser(message, aiResponse);

            await this.adminService.logAIResponse(user, aiResponse);
            
            // Отправляем вебхук о сообщении от бота
            if (this.webhookService) {
                await this.webhookService.sendBotMessage(
                    user.chatId,
                    aiResponse,
                    new Date()
                ).catch(err => {
                    this.logger.warn('Ошибка отправки вебхука о сообщении бота', err);
                });
            }
            
            DomainEvents.publish("ResponseMessage", {user, message: aiResponse})
            return;

        } catch (error) {
            const processingTime = Date.now() - startTime;

            this.logger.error("Ошибка обработки сообщения", error as Error, {
                userId: message.userId,
                platform: message.platform,
                processingTime
            });

            throw error;
        }
    }

    private async getOrCreateUser(message: IMessage) {
        const dto = this.userService.createUserDtoFromMessage(message);
        let user = await this.userService.findUser(dto);

        if (!user || !user.adminTelegramTopicId) {
            if (!user) {
                user = await this.userService.createUser(dto);
                this.logger.info("Создан новый пользователь", {
                    userId: user.id,
                    platform: message.platform
                });
            }

            const topicId = await this.adminService.createUserTopic(user);
            user = await this.userService.updateUser(user.id, {
                adminTelegramTopicId: topicId,
            });

            const messageId = await this.adminService.sendWelcomeMessage(user);

            await this.userService.updateUser(user.id, {adminTelegramWelcomeMessageId: messageId});


            this.logger.debug("Настроен топик для пользователя", {
                userId: user.id,
                topicId
            });
        }

        return user;
    }

    private async handleOperatorMode(user: any, message: IMessage): Promise<boolean> {
        if (user.isOperatorHandle && user.adminTelegramTopicId) {
            this.logger.info("Сообщение обрабатывается в режиме оператора", {
                userId: user.id,
                platform: message.platform
            });

            await this.memoryManager.saveMessage(
                user.id,
                user.platform,
                new HumanMessage(message.content)
            );

            // await this.adminService.sendMessageToTopic(
            //     user.adminTelegramTopicId,
            //     message.content,
            //     "ошибка отправки сообщения клиента при работе оператора"
            // );

            return true;
        }

        return false;
    }

    private async processWithAI(message: IMessage, userId: number): Promise<string> {
        const traceableProcessor = this.aiProcessor.createTraceableProcessor(message);

        const response = await traceableProcessor(message, userId);

        this.logger.debug("AI обработка завершена", {
            userId,
            responseLength: response.length
        });

        return response;
    }

    private async notifyAdminMessageReceived(user: any, message: IMessage): Promise<void> {
        try {
            await this.adminService.logUserMessage(user, message);

            this.logger.debug("Админ уведомлен о получении сообщения", {
                userId: user.id,
                messageId: message.id
            });
        } catch (error) {
            this.logger.warn("Ошибка уведомления админа о получении сообщения", error as Error);
        }
    }

    private async sendResponseToUser(originalMessage: IMessage, response: string): Promise<void> {
        try {

            await this.adapterManager.sendMessage(
                originalMessage.platform,
                originalMessage.chatId,
                response,
            );

            this.logger.debug("Ответ отправлен пользователю", {
                platform: originalMessage.platform,
                chatId: originalMessage.chatId,
                responseLength: response.length
            });
        } catch (error) {
            this.logger.error("Ошибка отправки ответа пользователю", error as Error, {
                platform: originalMessage.platform,
                chatId: originalMessage.chatId,
                messageId: originalMessage.id
            });
            throw error;
        }
    }
}