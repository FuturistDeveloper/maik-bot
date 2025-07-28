import {User} from "@/modules/db/entities/User";
import {IMessage} from "@/modules/message/interfaces/IMessage";
import {ILoadBalancerMetrics} from "@/modules/queue/interfaces/ILoadBalancerMetrics";

type EventHandler<T> = (payload: T) => void;

interface EventMap {
    QRCodeGenerated: string;
    IncomingMessage: IMessage;
    Shutdown: void;
    OperatorReply: {
        user: User,
        text: string
    }
    ConnectOperator: number,
    QueueMetric: ILoadBalancerMetrics
    ReceiveMessage: { user: User, message: IMessage }
    ResponseMessage: { user: User, message: string }
    DLQMessageReceived: any,
    CriticalMessageFailure: any,
}

export class DomainEvents {
    private static handlers: {
        [K in keyof EventMap]?: EventHandler<EventMap[K]>[];
    } = {};

    static subscribe<K extends keyof EventMap>(
        type: K,
        handler: EventHandler<EventMap[K]>
    ) {
        if (!this.handlers[type]) this.handlers[type] = [];
        this.handlers[type]!.push(handler);
    }

    static publish<K extends keyof EventMap>(
        type: K,
        payload: EventMap[K]
    ) {
        (this.handlers[type] || []).forEach(fn => fn(payload));
    }
}