export interface IMessage {
    id: string;
    platform: PlatformEnum;
    type: MessageTypeEnum;
    userId: string;
    chatId: string;
    content: string;
    timeSend: Date;
    metadata: IMessageMetadata;
}

export interface IMessageMetadata {
    userName?: string;
    fullName?: string;
    isGroup?: boolean;
    phoneNumber?: string;
    replyToMessageId?: string;
    messageId?: string;
    attachments?: IAttachment[];
    location?: ILocation;
    contact?: IContact;
    platformSpecific?: Record<string, any>;

    [key: string]: any;
}

export interface IAttachment {
    id?: string;
    type: AttachmentTypeEnum;
    url?: string;
    localPath?: string;
    fileId?: string;
    mimeType?: string;
    fileName?: string | null;
    fileSize?: number;
    duration?: number;
    width?: number;
    height?: number;
    metadata?: Record<string, any>;
}

export interface ILocation {
    latitude: number;
    longitude: number;
    address?: string;
    name?: string;
    accuracy?: number;
}

export interface IContact {
    phoneNumber?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    organization?: string;
    vcard?: string;
}

export enum AttachmentTypeEnum {
    IMAGE = "image",
    VIDEO = "video",
    AUDIO = "audio",
    VOICE = "voice",
    DOCUMENT = "document",
    STICKER = "sticker"
}

export enum MessageTypeEnum {
    TEXT = "text",
    PHOTO = "photo",
    VIDEO = "video",
    AUDIO = "audio",
    DOCUMENT = "document",
    SYSTEM = "system",
    UNKNOWN = "unknown"
}

export enum PlatformEnum {
    TELEGRAM = "telegram",
    WHATSAPP = "whatsapp",
    CONSOLE = "console",
    WEB = "web"
}
