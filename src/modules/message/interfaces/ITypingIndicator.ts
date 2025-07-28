export interface ITypingIndicator {
    start(chatId: string): void;

    stop(chatId: string): void;
}