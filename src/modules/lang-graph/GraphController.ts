import {Annotation, CompiledStateGraph, END, START, StateGraph} from "@langchain/langgraph";
import {AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage} from "@langchain/core/messages";
import {Logger} from "@/modules/logger/Logger";
import {BaseChatModel} from "@langchain/core/dist/language_models/chat_models";
import ToolsManager from "@/modules/lang-graph/ToolsManager";
import PromptGenerator from "@/modules/lang-graph/PromptGenerator";
import {MemoryManager} from "@/modules/memory/MemoryManager";
import {IMemoryConfig} from "@/modules/memory/interfaces/IMemoryConfig";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";

export const EnhancedStateAnnotation = Annotation.Root({
    messages: Annotation<BaseMessage[]>({
        reducer: (x: BaseMessage[], y: BaseMessage[]) => x.concat(y),
        default: () => [],
    }),

    currentHumanMessage: Annotation<HumanMessage | null>({
        reducer: (x: HumanMessage | null, y: HumanMessage | null) => y || x,
        default: () => null,
    }),

    userId: Annotation<string>({
        reducer: (x: string, y: string) => y || x,
    }),

    platform: Annotation<string>({
        reducer: (x: string, y: string) => y || x,
        default: () => "console",
    }),

    summary: Annotation<string | undefined>({
        reducer: (x: string | undefined, y: string | undefined) => y ?? x,
        default: () => undefined,
    }),

    memoryContext: Annotation<string>({
        reducer: (x: string, y: string) => y || x,
        default: () => "",
    }),

    shouldSummarize: Annotation<boolean>({
        reducer: (x: boolean, y: boolean) => y,
        default: () => false,
    }),
});

export type EnhancedState = typeof EnhancedStateAnnotation.State;

enum AgentNodeEnum {
    memoryExtraction = "memory_extraction",
    memoryInjection = "memory_injection",
    agent = "agent",
    tools = "tools",
    summarization = "summarization"
}

export class GraphController {
    private aiModel: BaseChatModel;
    private graphPromise: Promise<CompiledStateGraph<any, any, any, any, any, any>>;
    private toolsManager: ToolsManager;
    private memoryManager: MemoryManager;
    private memoryConfig: IMemoryConfig;
    private logger: Logger;
    private baseSystemPrompt: string;

    constructor({
                    aiModel,
                    toolsManager,
                    promptGenerator,
                    memoryManager,
                    memoryConfig
                }: {
        aiModel: BaseChatModel,
        toolsManager: ToolsManager,
        promptGenerator: PromptGenerator,
        memoryManager: MemoryManager,
        memoryConfig: IMemoryConfig
    }) {
        this.logger = LoggerFactory.create(this.constructor.name);
        this.aiModel = aiModel;
        this.baseSystemPrompt = promptGenerator.generateEnhancedSystemPrompt();
        this.toolsManager = toolsManager;
        this.memoryManager = memoryManager;
        this.memoryConfig = memoryConfig;
        this.graphPromise = this.buildAndCompileGraph();
    }

    getGraphPromise(): Promise<any> {
        return this.graphPromise;
    }

    private async buildAndCompileGraph(): Promise<CompiledStateGraph<any, any, any, any, any, any>> {
        try {
            const tools = this.toolsManager.getFunctionTools();
            // @ts-ignore
            const model = this.aiModel.bindTools(tools);

            const memoryExtractionNode = async (state: EnhancedState) => {
                try {
                    if (!state.userId) {
                        return;
                    }


                    if (state.currentHumanMessage) {
                        await this.memoryManager.saveMessage(
                            state.userId,
                            state.platform,
                            state.currentHumanMessage
                        );
                    }

                } catch (error) {
                    this.logger.error("Ошибка в memoryExtractionNode", error as Error);
                }
            };

            const memoryInjectionNode = async (state: EnhancedState) => {
                try {
                    const context = await this.memoryManager.getContextForPrompt(
                        state.userId,
                        state.platform
                    );


                    let memoryContext = "";

                    if (context.summary) {
                        memoryContext += `\n# КРАТКАЯ СВОДКА ПРЕДЫДУЩИХ РАЗГОВОРОВ\n${context.summary}\n`;
                    }

                    if (context.relevantMemories.length > 0) {
                        const formattedMemories = await this.memoryManager.formatMemoriesForPrompt(
                            context.relevantMemories
                        );
                        memoryContext += formattedMemories;
                    }

                    this.logger.debug("Контекст памяти подготовлен", {
                        userId: state.userId,
                        hasSummary: !!context.summary,
                        memoriesCount: context.relevantMemories.length,
                        memoryContext
                    });

                    let allMessages: BaseMessage[] = [];

                    if (context.recentMessages && context.recentMessages.length > 0) {
                        const memoryMessages = context.recentMessages.map(message => {
                            return message.messageType === "ai"
                                ? new AIMessage(message.content)
                                : new HumanMessage(message.content);
                        });
                        allMessages = [...memoryMessages];
                    }

                    this.logger.debug("Полная история сообщений подготовлена", {
                        userId: state.userId,
                        hasSummary: !!context.summary,
                        memoriesCount: context.relevantMemories.length,
                        totalMessages: allMessages.length,
                        memoryMessagesCount: context.recentMessages?.length || 0
                    });

                    return {
                        memoryContext,
                        summary: context.summary,
                        messages: allMessages
                    };
                } catch (error) {
                    this.logger.error("Ошибка в memoryInjectionNode", error as Error);
                    return {memoryContext: ""};
                }
            };

            const agentNode = async (state: EnhancedState) => {
                try {

                    const messages = [...state.messages];

                    //todo: вынести как вызов промпта
                    let enhancedSystemPrompt = this.baseSystemPrompt;


                    if (state.memoryContext) {
                        enhancedSystemPrompt += state.memoryContext;
                    }

                    const systemMessage = new SystemMessage(enhancedSystemPrompt)

                    // console.log(2, systemMessage);
                    const response = await model.invoke([systemMessage, ...messages]);

                    const shouldSummarize = this.memoryConfig.summary.enabled &&
                        messages.length >= this.memoryConfig.shortTerm.summaryTrigger;

                    if (response.content) {
                        await this.memoryManager.saveMessage(
                            state.userId,
                            state.platform,
                            new AIMessage(response)
                        );
                    }
                    return {
                        messages: [response],
                        shouldSummarize
                    };
                } catch (error) {
                    this.logger.error("Ошибка в agentNode", error as Error);
                    return {
                        messages: [new AIMessage("Извините, произошла ошибка при обработке запроса.")],
                        shouldSummarize: false
                    };
                }
            };

            const toolNode = async (state: EnhancedState) => {
                const lastMessage = state.messages.at(-1);

                if (!(lastMessage instanceof AIMessage) || !lastMessage.tool_calls?.length) {
                    return {messages: []};
                }

                // this.toolsManager.setCurrentContext(state);

                const tools = this.toolsManager.getFunctionTools();
                const toolMessages = [];

                for (const toolCall of lastMessage.tool_calls) {
                    try {
                        const result = await this.toolsManager.executeFunction(
                            toolCall.name,
                            toolCall.args,
                            state
                        );

                        const toolMessage = new ToolMessage({
                            tool_call_id: toolCall.id || toolCall.name,
                            content: typeof result === "string" ? result : JSON.stringify(result),
                            name: toolCall.name,
                            status: "success"
                        });

                        toolMessages.push(toolMessage);
                    } catch (error) {

                        if (error instanceof Error) {
                            const errorMessage = new ToolMessage({
                                tool_call_id: toolCall.id || toolCall.name,
                                content: `Ошибка выполнения функции: ${error.message}`,
                                name: toolCall.name,
                                status: "error"
                            });

                            toolMessages.push(errorMessage);
                        }
                    }
                }

                return {messages: toolMessages};
            };

            const summarizationNode = async (state: EnhancedState) => {
                try {
                    if (!this.memoryConfig.summary.enabled) {
                        return {shouldSummarize: false};
                    }

                    await this.memoryManager.processConversation(
                        state.userId,
                        state.platform,
                        state.messages
                    );

                    return {shouldSummarize: false};
                } catch (error) {
                    this.logger.error("Ошибка в summarizationNode", error as Error);
                    return {shouldSummarize: false};
                }
            };

            const shouldContinueAfterAgent = (state: EnhancedState) => {
                const lastMessage = state.messages[state.messages.length - 1];

                if (!(lastMessage instanceof AIMessage)) {
                    return END;
                }

                if (lastMessage.tool_calls && lastMessage?.tool_calls?.length > 0) {
                    return AgentNodeEnum.tools;
                }

                if (state.shouldSummarize) {
                    return AgentNodeEnum.summarization;
                }

                return END;
            };

            const workflow = new StateGraph(EnhancedStateAnnotation)
                .addNode(AgentNodeEnum.memoryExtraction, memoryExtractionNode)
                .addNode(AgentNodeEnum.memoryInjection, memoryInjectionNode)
                .addNode(AgentNodeEnum.agent, agentNode)
                .addNode(AgentNodeEnum.tools, toolNode)
                .addNode(AgentNodeEnum.summarization, summarizationNode)

                .addEdge(START, AgentNodeEnum.memoryExtraction)
                .addEdge(AgentNodeEnum.memoryExtraction, AgentNodeEnum.memoryInjection)
                .addEdge(AgentNodeEnum.memoryInjection, AgentNodeEnum.agent)

                .addConditionalEdges(AgentNodeEnum.agent, shouldContinueAfterAgent, {
                    [AgentNodeEnum.tools]: AgentNodeEnum.tools,
                    [AgentNodeEnum.summarization]: AgentNodeEnum.summarization,
                    [END]: END,
                })
                .addConditionalEdges(AgentNodeEnum.tools, () => AgentNodeEnum.agent, {
                    [AgentNodeEnum.agent]: AgentNodeEnum.agent,
                })
                .addConditionalEdges(AgentNodeEnum.summarization, () => END, {
                    [END]: END,
                });

            return workflow.compile();

        } catch (error) {
            this.logger.error("Ошибка при компиляции графа", error as Error);
            throw error;
        }
    }
}