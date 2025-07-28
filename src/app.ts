import * as dotenv from "dotenv";
import {GraphController} from "@/modules/lang-graph/GraphController";
import {IAIModel} from "@/modules/ai/interfaces/IAIModel";
import ToolsManager from "@/modules/lang-graph/ToolsManager";
import PromptGenerator from "@/modules/lang-graph/PromptGenerator";
import {MemoryExtractor} from "@/modules/memory/MemoryExtractor";
import {MemoryManager} from "@/modules/memory/MemoryManager";
import {initDataSource} from "@/modules/db/AppDataSource";
import {QdrantMemoryStorage} from "@/modules/memory/QdrantMemoryStorage";
import {SummaryService} from "@/modules/db/services/summary/SummaryService";
import {ConversationService} from "@/modules/db/services/conversation/ConversationService";
import {ShortTermMemory} from "@/modules/memory/short/ShortTermMemory";
import {TelegramAdapter} from "@/modules/adapters/telegram/TelegramAdapter";
import {phone_client} from "@/examples/functions/phoneClient";
import {ErrorHandler} from "@/modules/logger/ErrorHandler";
import {UserService} from "@/modules/db/services/user/UserService";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";
import {DomainEvents} from "@/modules/events/DomainEvents";
import {connectOperator} from "@/examples/functions/connectOperator";
import {RabbitMQService} from "@/modules/queue/RabbitMQService";
import {TelegramMessageHandler} from "@/modules/adapters/telegram/TelegramMessageHandler";
import {MessageBuilder} from "@/modules/message/MessageBuilder";
import {MessageBuffer} from "@/modules/message/MessageBuffer";
import {MessageProcessor} from "@/modules/message/MessageProcessor";
import {MessageQueueService} from "@/modules/message/MessageQueueService";
import {MessageConverter} from "@/modules/message/MessageConverter";
import {RabbitMQLoadBalancer} from "@/modules/queue/RabbitMQLoadBalancer";
import {MessageHandler} from "@/modules/message/MessageHandler";
import {AIConfigManager} from "@/modules/config/AIConfigManager";
import {AIProcessor} from "@/modules/lang-graph/AIProcessor";
import {IAdminService} from "@/modules/admin/IAdminService";
import {PlatformEnum} from "@/modules/message/interfaces/IMessage";
import {TelegramAdminService} from "@/modules/admin/TelegramAdminService";
import {AdapterManager} from "@/modules/adapters/AdapterManager";
import {AIMessage} from "@langchain/core/messages";
import {WhatsAppMessageHandler} from "@/modules/adapters/whatsapp/WhatsAppMessageHandler";
import {WhatsAppAdapter} from "@/modules/adapters/whatsapp/WhatsAppAdapter";
import {AIProviderFactory} from "@/modules/ai/AIProviderFactory";
import {EnvConfigManager} from "@/modules/config/EnvConfigManager";
import {UniversalTypingIndicatorManager} from "@/modules/message/UniversalTypingIndicatorManager";
import {TelegramTypingIndicator} from "@/modules/adapters/telegram/TelegramTypingIndicator";
import {WhatsAppTypingIndicator} from "@/modules/adapters/whatsapp/WhatsAppTypingIndicator";

dotenv.config();

function regHandlers(adminService: IAdminService) {
    DomainEvents.subscribe("QRCodeGenerated", qr =>
        adminService.sendQRCode(qr, PlatformEnum.WHATSAPP)
    );
}

async function main() {
    //todo: проверить необходимость всех энвов и конфига
    //todo: вынести все взаимодействия с энвам в конфиг

    const errorHandler = new ErrorHandler();
    errorHandler.setupGlobalErrorHandling();

    await initDataSource();


    const appLogger = LoggerFactory.create("app")
    appLogger.debug("Приложение начало работу");

    const envConfigManager = new EnvConfigManager()

    console.log('envConfigManager:', envConfigManager);
    console.log('typeof envConfigManager:', typeof envConfigManager);
    console.log('envConfigManager.constructor.name:', envConfigManager.constructor.name);
    console.log('Available methods:', Object.getOwnPropertyNames(Object.getPrototypeOf(envConfigManager)));
    console.log('Has getAiToken:', typeof envConfigManager.getAiToken);

    const userService = new UserService();

    //todo: сделать управление админ сервсом в другом месте
    const telegramAdmin = new TelegramAdminService(envConfigManager.getTelegramAdminConfig(), userService);

    LoggerFactory.setAdminService(telegramAdmin)

    const rabbitMq = new RabbitMQService(envConfigManager.getRabbitMQConfig())
    await rabbitMq.connect()

    const messageQueue = new MessageQueueService(rabbitMq)
    const messageConvertor = new MessageConverter()
    const messageProcessor = new MessageProcessor(messageQueue, messageConvertor)
    const messageBuffer = new MessageBuffer(envConfigManager.getMessageBufferConfig(), messageProcessor)


    const messageBuilder = new MessageBuilder()
    const telegramMessageHandler = new TelegramMessageHandler(messageBuffer, messageBuilder)

    const telegramAdapter = new TelegramAdapter(envConfigManager.getTelegramBotToken())

    telegramAdapter.start()
    telegramMessageHandler.setBot(telegramAdapter.bot)
    telegramMessageHandler.setupHandlers()


    //todo: подумать как можно избаватьбся от event-driven
    DomainEvents.subscribe("QRCodeGenerated", qr =>
        telegramAdmin.sendQRCode(qr, PlatformEnum.WHATSAPP)
    );

    const messageBuffer2 = new MessageBuffer(envConfigManager.getMessageBufferConfig(), messageProcessor)
    const whatsappMessageHandler = new WhatsAppMessageHandler(messageBuilder, messageBuffer2)
    const whatsappAdapter = new WhatsAppAdapter(envConfigManager.getWhatsAppAdapterConfig(), whatsappMessageHandler)

    whatsappAdapter.start()


    // PART 2

    const configManager = new AIConfigManager(envConfigManager.getAiConfigPath())
    //todo: слишком много где используется 1 конфиг, поправить
    const aiConfig = configManager.getConfig()

    const provider = aiConfig.model.provider;
    if (!provider) {
        throw new Error("Провайдер AI должен быть указан в конфигурации (model.provider)");
    }

    const aiProviderFactory = new AIProviderFactory()
    if (!aiProviderFactory.isProviderSupported(provider)) {
        throw new Error(`Неподдерживаемый провайдер: ${provider}. Доступные: ${aiProviderFactory.getAvailableProviders().join(', ')}`);
    }

    const aiModel: IAIModel = aiProviderFactory.createModel(provider, envConfigManager.getAiToken(), aiConfig);
    const model = aiModel.getModel();

    const toolsManager = new ToolsManager(aiConfig);
    toolsManager.registerFunctionHandlers({
        phone_client,
        connectOperator
    });

    const conversationService = new ConversationService();
    const summaryService = new SummaryService();

    const shortTermMemory = new ShortTermMemory(conversationService, summaryService);

    const qdrantMemoryStorage = new QdrantMemoryStorage(envConfigManager.getQdrantConfig());

    const aiModelMemory: IAIModel = aiProviderFactory.createModel(provider, envConfigManager.getAiToken(), aiConfig);
    const memoryExtractor = new MemoryExtractor(aiModelMemory.getModel());

    const memoryManager = new MemoryManager(
        aiConfig.memory,
        memoryExtractor,
        qdrantMemoryStorage,
        shortTermMemory,
        model
    );

    const promptGenerator = new PromptGenerator(aiConfig, process.env.MODEL_PROMPT!)
    const controller = new GraphController({
        aiModel: model,
        toolsManager,
        promptGenerator,
        memoryManager,
        memoryConfig: aiConfig.memory
    });


    const aiProcessor = new AIProcessor(controller.getGraphPromise(), memoryManager)

    const adapterManager = new AdapterManager()
    adapterManager.registerAdapter(PlatformEnum.TELEGRAM, telegramAdapter)

    //todo: подумать как можно избаватьбся от event-driven
    DomainEvents.subscribe("OperatorReply", ({user, text}) => {
            adapterManager.sendMessage(user.platform, user.chatId, text)
            memoryManager.saveMessage(
                user.id.toString(),
                user.platform,
                new AIMessage(text)
            );
        }
    );

    DomainEvents.subscribe("QueueMetric", (data) => {
        telegramAdmin.sendStatistics(data)
    });

    const messageHandler = new MessageHandler(aiProcessor, telegramAdmin, userService, memoryManager, adapterManager)

    const loadBalancer = new RabbitMQLoadBalancer(messageHandler, envConfigManager.getLoadBalancerConfig())

    await loadBalancer.start()


    adapterManager.registerAdapter(PlatformEnum.WHATSAPP, whatsappAdapter)


    // const messageBuffer3 = new MessageBuffer(envConfigManager.getMessageBufferConfig(), messageProcessor)
    // const webMessageHandler = new WebMessageHandler(messageBuffer3, messageBuilder)
    // const webApiAdapter = new WebAPIAdapter(
    //     envConfigManager.getWebApiPort(),
    //     envConfigManager.getWebApiToken(),
    //     webMessageHandler
    // )
    //
    // webApiAdapter.start()
    //
    // adapterManager.registerAdapter(PlatformEnum.WEB, webApiAdapter)


    // todo: длбавить чтоыбы стопалось все
    // errorHandler.setManager(messageManager)

    const typingManager = new UniversalTypingIndicatorManager()
    const telegramTyping = new TelegramTypingIndicator(telegramAdapter.bot)
    const whatsappTyping = new WhatsAppTypingIndicator(whatsappAdapter.getClient())

    typingManager.registerIndicator(PlatformEnum.TELEGRAM, telegramTyping);
    typingManager.registerIndicator(PlatformEnum.WHATSAPP, whatsappTyping);

    //todo: почистить миграции
    //todo: использовать messageTypeEnum
    appLogger.debug("Приложение успешно инициализировано");
}

main().catch((error) => {
    const appLogger = LoggerFactory.create("app")
    appLogger.error("Глобальная ошибка, завершение программа", error);
    process.exit(1);
});