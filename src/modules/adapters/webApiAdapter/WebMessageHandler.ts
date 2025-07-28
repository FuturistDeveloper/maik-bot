import {Response} from 'express';
import {MessageBuilder} from "@/modules/message/MessageBuilder";
import {IMessageBuffer} from "@/modules/message/interfaces/IMessageBuffer";
import {MessageTypeEnum, PlatformEnum} from "@/modules/message/interfaces/IMessage";
import {DomainEvents} from "@/modules/events/DomainEvents";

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
        // Сохраняем response для отправки ответа
        this.pendingResponses.set(userId, res);

        // Создаем сообщение через MessageBuilder
        const message = this.messageBuilder
            .setId(userId)
            .setPlatform(this.platform)
            .setType(MessageTypeEnum.TEXT)
            .setChatId("1")
            .setUserId(userId)
            .setContent(messageText)
            .setTimeSend(new Date())
            .build()

        this.messageBuffer.addMessage(userId, message);
    }

    private setupEventListener(): void {
        DomainEvents.subscribe("ResponseMessage", ({ user, message }) => {
            const res = this.pendingResponses.get(user.id.toString());
            if (res && !res.headersSent) {
                res.json({ message });
                this.pendingResponses.delete(user.id.toString());
            }
        });
    }
}