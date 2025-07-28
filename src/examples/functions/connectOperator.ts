import {LoggerFactory} from "@/modules/logger/LoggerFactory";
import {EnhancedState} from "@/modules/lang-graph/GraphController";
import {DomainEvents} from "@/modules/events/DomainEvents";

export const connectOperator = (context: EnhancedState, params: { reason: string }) => {
    //todo: добаввить краткую характиристику диалога при коннекте с оператором
    const appLogger = LoggerFactory.create("app")
    appLogger.debug("Запрос на соединение с оператором", params);

    try {
        DomainEvents.publish("ConnectOperator", parseFloat(context.userId))
        return {
            success: true,
            message: "Соединяю вас с оператором",
            details: {
                waitTime: "Ожидаемое время ожидания: 2-3 минуты",
                alternativeContact: "Вы также можете позвонить нам по телефону +7 (495) 123-45-67"
            }
        };
    } catch (error) {
        appLogger.error("Ошибка соединения с оператором", error as Error);
        return {
            success: false,
            error: "Не удалось связаться с оператором",
            alternativeContact: "Пожалуйста, позвоните нам по телефону +7 (495) 123-45-67"
        };
    }
}
