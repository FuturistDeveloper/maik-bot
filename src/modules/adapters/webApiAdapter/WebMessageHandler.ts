import {Response} from 'express';
import {MessageBuilder} from "@/modules/message/MessageBuilder";
import {IMessageBuffer} from "@/modules/message/interfaces/IMessageBuffer";
import {MessageTypeEnum, PlatformEnum} from "@/modules/message/interfaces/IMessage";
import {DomainEvents} from "@/modules/events/DomainEvents";
import {v4 as uuidv4} from "uuid";

export class WebMessageHandler {
    private pendingResponses: Map<string, Response> = new Map();

    constructor(
        private messageBuffer: IMessageBuffer,
        private messageBuilder: MessageBuilder,
        private platform: PlatformEnum = PlatformEnum.WEB
    ) {
        this.setupEventListener();
    }

    async handleMessage(userId: string, messageText: string, res: Response): Promise<void> {
        console.log("WebMessageHandler.handleMessage called:", { userId, messageText });
        
        // Сохраняем response для отправки ответа
        this.pendingResponses.set(userId, res);
        console.log("Saved pending response for userId:", userId);

        // Создаем сообщение через MessageBuilder
        const message = this.messageBuilder
            .setId(uuidv4())
            .setPlatform(this.platform)
            .setType(MessageTypeEnum.TEXT)
            .setChatId(userId)
            .setUserId(userId)
            .setContent(messageText)
            .setTimeSend(new Date())
            .build()

        console.log("Created message:", message);
        this.messageBuffer.addMessage(userId, message);
        console.log("Added message to buffer for userId:", userId);
    }

    private setupEventListener(): void {
        DomainEvents.subscribe("ResponseMessage", ({ user, message }) => {
            // Для Web API используем userId как ключ, так как chatId = userId
            const res = this.pendingResponses.get(user.chatId);
            console.log("WebMessageHandler received ResponseMessage:", { 
                userId: user.id, 
                chatId: user.chatId, 
                message: message,
                pendingResponses: Array.from(this.pendingResponses.keys())
            });
            
            if (res && !res.headersSent) {
                console.log("Sending response to user:", user.chatId);
                res.json({ message });
                this.pendingResponses.delete(user.chatId);
            } else {
                console.log("No pending response found for user:", user.chatId);
            }
        });
    }
}