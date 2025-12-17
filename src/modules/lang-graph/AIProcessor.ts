import {Logger} from "@/modules/logger/Logger";
import {traceable} from "langsmith/traceable";
import * as process from "node:process";
import {CompiledStateGraph} from "@langchain/langgraph";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";
import {AIMessage, HumanMessage} from "@langchain/core/messages";
import {RunnableConfig} from "@langchain/core/runnables";
import {IMessage, IMessageMetadata, PlatformEnum} from "@/modules/message/interfaces/IMessage";
import {MemoryManager} from "@/modules/memory/MemoryManager";

export class AIProcessor {
    private graphPromise: Promise<CompiledStateGraph<any, any, any, any, any, any>>;
    private logger: Logger;
    private memoryManager: MemoryManager;

    constructor(graphPromise: Promise<CompiledStateGraph<any, any, any, any, any, any>>, memoryManager: MemoryManager) {
        this.logger = LoggerFactory.create(this.constructor.name);
        this.graphPromise = graphPromise;
        this.memoryManager = memoryManager
    }

    async processMessage(message: IMessage, userId: number): Promise<string> {
        if (!this.graphPromise) {
            throw new Error('AI сервис не инициализирован');
        }

        try {
            const app = await this.graphPromise;

            const context = await this.memoryManager.getContextForPrompt(
                message.userId,
                message.platform
            );

            let metadata = "";
            if (context.recentMessages.length <= 1) {
                // metadata = "\n" + this.prepareAiMetadataMessage(message.platform, message.metadata)
            }

            const humanMessage = new HumanMessage({
                content: message.content + metadata,
            });

            const config: RunnableConfig = {
                configurable: {
                    thread_id: message.userId,
                },
            };

            this.logger.debug("Запуск графа обработки", {
                userId,
                messageLength: message.content.length,
                platform: message.platform
            });

            const result = await app.invoke({
                currentHumanMessage: humanMessage,
                userId: userId,
                platform: message.platform
            }, config);

            const responseMessages = result.messages;

            if (responseMessages && responseMessages.length > 0) {
                const lastMessage = responseMessages[responseMessages.length - 1];

                if (lastMessage instanceof AIMessage) {
                    const responseText = lastMessage.content as string;

                    this.logger.debug("Ответ AI получен", {
                        userId,
                        responseLength: responseText.length,
                        hasMemoryContext: !!result.memoryContext,
                        hasSummary: !!result.summary
                    });

                    return responseText;
                }
            }

            throw new Error('AI не вернул корректный ответ');

        } catch (error) {
            this.logger.error("Ошибка при обращении к AI сервису", error as Error, {
                userId,
                messageContent: message.content.substring(0, 100) + '...'
            });
            throw error;
        }
    }

    prepareAiMetadataMessage(platform: PlatformEnum, metadata: IMessageMetadata): string {
        // console.log("metadata", metadata)
        switch (platform) {
            case PlatformEnum.WHATSAPP: {
                return `МЕТАИНФОРМАЦИЯ:  Номер пользователя ${metadata.phoneNumber}`

            }
            case PlatformEnum.TELEGRAM: {
                return `МЕТАИНФОРМАЦИЯ:  Имя пользователя ${metadata.fullName}`

            }
        }
        return ""
    }

    createTraceableProcessor(message: IMessage) {
        return traceable(
            async (message: IMessage, userId: number) => {
                return await this.processMessage(message, userId);
            },
            {
                name: "ai_processor_invoke",
                project_name: process.env.LANGSMITH_PROJECT,
                tags: [
                    "ai_processor",
                    "langgraph",
                    "memory",
                    message.platform,
                    `user-${message.userId}`,
                    message.content.length > 100 ? "long-message" : "short-message",
                ],
                metadata: {
                    thread_id: message.userId,
                    user_id: message.userId,
                    platform: message.platform,
                    chat_id: message.chatId,
                    message_length: message.content.length,
                    word_count: message.content.split(" ").length,
                    has_question: message.content.includes("?"),
                    timeSend: new Date().toISOString(),
                    service: "ai_processor",
                    version: "1.0.0",
                }
            }
        );
    }

    async isReady(): Promise<boolean> {
        try {
            const app = await this.graphPromise;
            return !!app;
        } catch (error) {
            this.logger.warn("AI сервис не готов", error as Error);
            return false;
        }
    }

    getStatus(): { isReady: boolean; hasGraph: boolean } {
        return {
            isReady: !!this.graphPromise,
            hasGraph: !!this.graphPromise
        };
    }
}