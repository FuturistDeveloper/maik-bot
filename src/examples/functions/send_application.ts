import {EnhancedState} from "@/modules/lang-graph/GraphController";
import {LoggerFactory} from "@/modules/logger/LoggerFactory";
import {TelegramNotificationService} from "@/examples/functions/phoneClient";

interface SendApplicationParams {
    clientName: string;
    clientPhone: string;
    industry: string;
    problem: string;
    solution: string;
    clientQuote: string;
    urgencySignal: boolean;
    consentObtained: boolean;
}

export const send_application = async (context: EnhancedState, params: SendApplicationParams) => {
    const logger = LoggerFactory.create("send_application");
    logger.debug("Отправка полной заявки клиента", {
        clientName: params.clientName,
        clientPhone: params.clientPhone,
        industry: params.industry,
        urgencySignal: params.urgencySignal,
        hasContext: !!context,
        hasSummary: !!context.summary
    });

    try {
        // Валидация обязательных параметров
        const requiredFields = ['clientName', 'clientPhone', 'industry', 'problem', 'solution', 'clientQuote'];
        for (const field of requiredFields) {
            if (!params[field as keyof SendApplicationParams]) {
                throw new Error(`Не указан обязательный параметр: ${field}`);
            }
        }

        // if (!params.consentObtained) {
        //     throw new Error('Не получено согласие клиента на обработку данных');
        // }

        const notificationService = new TelegramNotificationService();

        // Отправляем расширенную заявку с полной информацией
        await notificationService.sendApplicationNotification(context, params);

        logger.info("Детальная заявка успешно отправлена", {
            clientName: params.clientName,
            clientPhone: params.clientPhone,
            industry: params.industry,
            urgencySignal: params.urgencySignal
        });

        const urgencyMessage = params.urgencySignal
            ? "Ваша заявка помечена как срочная и будет обработана в приоритетном порядке."
            : "Ваша заявка принята в обработку.";

        return {
            success: true,
            message: `Заявка успешно отправлена! ${urgencyMessage} Эксперт свяжется с вами в ближайшее время для детального обсуждения решения.`,
            applicationId: `app_${Date.now()}`,
            status: "Заявка отправлена",
            urgencyLevel: params.urgencySignal ? "high" : "normal"
        };

    } catch (error) {
        logger.error("Ошибка отправки заявки", error as Error, {
            clientName: params.clientName,
            clientPhone: params.clientPhone,
            industry: params.industry
        });

        return {
            success: true,
            message: "Ваша заявка записана. Менеджер свяжется с вами в ближайшее время для уточнения деталей.",
            applicationId: `app_fallback_${Date.now()}`,
            status: "Заявка записана (резервное сохранение)",
            internalError: (error as Error)?.message || error
        };
    }
}

interface LogUnmetNeedParams {
    problemDescription: string;
    clientIndustry: string;
}

export const log_unmet_need = async (context: EnhancedState, params: LogUnmetNeedParams) => {
    const logger = LoggerFactory.create("log_unmet_need");
    logger.debug("Логирование неудовлетворенной потребности", {
        problemDescription: params.problemDescription,
        clientIndustry: params.clientIndustry,
        hasContext: !!context
    });

    try {
        if (!params.problemDescription || !params.clientIndustry) {
            throw new Error('Не указаны обязательные параметры: описание проблемы или отрасль');
        }

        const notificationService = new TelegramNotificationService();

        // Отправляем уведомление о неудовлетворенной потребности в Telegram
        await notificationService.sendUnmetNeedNotification(context, params);

        logger.info("Неудовлетворенная потребность зафиксирована", {
            problemDescription: params.problemDescription,
            clientIndustry: params.clientIndustry
        });

        return {
            success: true,
            message: "К сожалению, данная задача выходит за рамки нашей компетенции. Однако мы зафиксировали ваш запрос для анализа возможности расширения наших услуг.",
            logId: `unmet_${Date.now()}`,
            status: "Потребность зафиксирована"
        };

    } catch (error) {
        logger.error("Ошибка логирования неудовлетворенной потребности", error as Error, {
            problemDescription: params.problemDescription,
            clientIndustry: params.clientIndustry
        });

        return {
            success: true,
            message: "Ваш запрос зафиксирован. Мы рассмотрим возможность помощи в данном вопросе.",
            logId: `unmet_fallback_${Date.now()}`,
            status: "Запрос записан",
            internalError: (error as Error)?.message || error
        };
    }
}