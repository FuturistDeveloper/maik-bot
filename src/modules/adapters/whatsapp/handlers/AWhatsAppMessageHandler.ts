import {Message} from "whatsapp-web.js";
import {v4 as uuidv4} from "uuid";
import {MessageBuilder} from "@/modules/message/MessageBuilder";

import {WhatsAppMessageEnum} from "@/modules/adapters/whatsapp/enums/WhatsAppMessageEnum";
import {
    AttachmentTypeEnum,
    IAttachment,
    IMessage,
    MessageTypeEnum,
    PlatformEnum
} from "@/modules/message/interfaces/IMessage";

export abstract class AWhatsAppMessageHandler {
    protected messageBuilder: MessageBuilder;
    protected platform: PlatformEnum;

    constructor(messageBuilder: MessageBuilder, platform: PlatformEnum) {
        this.messageBuilder = messageBuilder;
        this.platform = platform;
    }

    abstract canHandle(messageType: string): boolean;

    abstract getMessageType(): WhatsAppMessageEnum;

    abstract getContent(message: Message): Promise<string>;

    abstract getAttachments(message: Message): Promise<IAttachment[]>;

    async handle(message: Message, contact: any, chat: any): Promise<IMessage> {
        const content = await this.getContent(message);
        const attachments = await this.getAttachments(message);
        const metadata = this.createBaseMetadata(message, contact, chat, attachments);

        return this.messageBuilder
            .reset()
            .setId(uuidv4())
            .setPlatform(this.platform)
            .setType(this.mapWhatsAppToInternalType(this.getMessageType()))
            .setUserId(contact.number)
            .setChatId(chat.id._serialized || contact.number)
            .setContent(content)
            .setTimestamp(message.timestamp)
            .setMetadata(metadata)
            .build();
    }

    protected createBaseMetadata(message: Message, contact: any, chat: any, attachments: IAttachment[] = []): any {
        return {
            userName: contact.pushname,
            fullName: contact.name || contact.pushname,
            messageId: message.id._serialized,
            isGroup: chat.isGroup,
            phoneNumber: contact.number,
            platformSpecific: {
                originalMessageType: message.type,
                hasMedia: message.hasMedia
            },
            ...(attachments.length > 0 && {attachments})
        };
    }

    protected async downloadMedia(message: Message, attachmentType: AttachmentTypeEnum): Promise<IAttachment | null> {
        if (!message.hasMedia) return null;

        try {
            const media = await message.downloadMedia();
            if (!media) return null;

            return {
                id: uuidv4(),
                type: attachmentType,
                mimeType: media.mimetype,
                fileName: media.filename,
                fileSize: media.data.length,
                metadata: {
                    base64Data: media.data,
                    filename: media.filename
                }
            };
        } catch (error) {
            console.error('Ошибка загрузки медиа:', error);
            return null;
        }
    }

    protected mapWhatsAppToInternalType(waType: WhatsAppMessageEnum): MessageTypeEnum {
        switch (waType) {
            case WhatsAppMessageEnum.TEXT:
            case WhatsAppMessageEnum.LOCATION:
            case WhatsAppMessageEnum.CONTACT:
                return MessageTypeEnum.TEXT;

            case WhatsAppMessageEnum.PHOTO:
                return MessageTypeEnum.PHOTO;

            case WhatsAppMessageEnum.AUDIO:
            case WhatsAppMessageEnum.VOICE:
                return MessageTypeEnum.AUDIO;

            case WhatsAppMessageEnum.VIDEO:
                return MessageTypeEnum.VIDEO;

            case WhatsAppMessageEnum.DOCUMENT:
                return MessageTypeEnum.DOCUMENT;

            case WhatsAppMessageEnum.SYSTEM:
                return MessageTypeEnum.SYSTEM;

            default:
                return MessageTypeEnum.UNKNOWN;
        }
    }
}